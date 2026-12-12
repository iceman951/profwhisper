/**
 * Browser side of models that run straight on onnxruntime-web (CTC and RNN-T): download + cache the files from the Hub,
 * then hand them to engines/ctc.ts or engines/rnnt.ts.
 */
// Same module transformers.js imports, so Vite bundles one copy of ONNX Runtime.
import * as ort from 'onnxruntime-web/webgpu'
import type { Backend } from '$shared/device'
import { onnxFiles, type CtcModel, type OnnxModel, type RnntModel } from '../models'
import { transcribe as transcribeCtc, transcribeWindow, type CtcSegment, type CtcVocab, type SessionLike } from './ctc'
import { transcribe as transcribeRnnt, type RnntVocab } from './rnnt'
import type { DownloadProgress, Engine } from './types'

const CACHE = 'profwhisper-models'

const hubUrl = (model: OnnxModel, path: string) => `https://huggingface.co/${model.id}/resolve/main/${path}`

/** Load the ORT WASM runtime from jsDelivr (it's too big for Cloudflare Pages); transformers.js does the same. */
function ensureWasmPaths() {
  if (!ort.env.wasm.wasmPaths) {
    ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`
  }
}

export async function isOnnxCached(model: OnnxModel): Promise<boolean> {
  if (typeof caches === 'undefined') return false
  const cache = await caches.open(CACHE)
  const hits = await Promise.all(onnxFiles(model).map((p) => cache.match(hubUrl(model, p))))
  return hits.every(Boolean)
}

export async function deleteOnnxCache(model: OnnxModel): Promise<void> {
  if (typeof caches === 'undefined') return
  const cache = await caches.open(CACHE)
  await Promise.all(onnxFiles(model).map((p) => cache.delete(hubUrl(model, p))))
  const reqs = await cache.keys()
  await Promise.all(reqs.filter((r) => r.url.includes(`/${model.id}/`)).map((r) => cache.delete(r)))
}

/** Fetch files (from Cache Storage when possible), reporting combined byte progress. */
async function fetchAll(urls: string[], onDownload: DownloadProgress): Promise<Uint8Array[]> {
  const cache = typeof caches !== 'undefined' ? await caches.open(CACHE) : null
  const loaded = new Array<number>(urls.length).fill(0)
  const totals = new Array<number>(urls.length).fill(0)
  const report = () => onDownload(sum(loaded), sum(totals))

  return Promise.all(
    urls.map(async (url, i) => {
      const hit = await cache?.match(url)
      if (hit) {
        const bytes = new Uint8Array(await hit.arrayBuffer())
        loaded[i] = totals[i] = bytes.byteLength
        report()
        return bytes
      }
      const res = await fetch(url)
      if (!res.ok || !res.body) throw new Error(`ดาวน์โหลดไม่สำเร็จ (${res.status}) ${url}`)
      totals[i] = Number(res.headers.get('content-length')) || 0
      const chunks: Uint8Array[] = []
      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        loaded[i] += value.byteLength
        report()
      }
      const bytes = concat(chunks, loaded[i])
      await cache?.put(url, new Response(bytes.buffer as ArrayBuffer, { headers: { 'content-type': 'application/octet-stream' } }))
      return bytes
    }),
  )
}

type Transcribe = (
  audio: Float32Array,
  onWindow: (done: number, total: number, segs: CtcSegment[]) => void,
  boost?: string[],
) => Promise<CtcSegment[]>

function engine(run: Transcribe, sessions: ort.InferenceSession[]): Engine {
  return {
    async transcribe(audio, _language, onProgress, boost) {
      const segs = await run(
        audio,
        (done, total, sofar) => onProgress(sofar.map((s) => s.text).join(' '), done / total),
        boost,
      )
      return { text: segs.map((s) => s.text).join(' '), segments: segs }
    },
    dispose: async () => {
      await Promise.all(sessions.map((s) => s.release()))
    },
  }
}

const providers = (backend: Backend) => (backend === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'])
const asSession = (s: ort.InferenceSession) => s as unknown as SessionLike
const parse = <T>(bytes: Uint8Array): T => JSON.parse(new TextDecoder().decode(bytes))

export async function loadCtc(model: CtcModel, backend: Backend, onDownload: DownloadProgress): Promise<Engine> {
  ensureWasmPaths()
  const [vocabBytes, graph] = await fetchAll(onnxFiles(model).map((p) => hubUrl(model, p)), onDownload)
  const vocab = parse<CtcVocab>(vocabBytes)
  const session = await ctcSession(graph, vocab, backend)
  return engine((audio, cb) => transcribeCtc(ort, asSession(session), vocab, audio, cb), [session])
}

/**
 * VISAI's graph uses MultiHeadAttention with a key_padding_mask, which ONNX Runtime's WebGPU backend doesn't implement
 * yet. That only shows on the first run (loading works), so try one second of silence on WebGPU and fall back to WASM.
 */
async function ctcSession(graph: Uint8Array, vocab: CtcVocab, backend: Backend): Promise<ort.InferenceSession> {
  if (backend === 'webgpu') {
    const gpu = await ort.InferenceSession.create(graph, { executionProviders: providers(backend) })
    try {
      await transcribeWindow(ort, asSession(gpu), vocab, new Float32Array(16_000), 0)
      return gpu
    } catch (e) {
      console.warn('This CTC model does not run on WebGPU; using WASM.', e)
      await gpu.release()
    }
  }
  return ort.InferenceSession.create(graph, { executionProviders: ['wasm'] })
}

export async function loadRnnt(model: RnntModel, backend: Backend, onDownload: DownloadProgress): Promise<Engine> {
  ensureWasmPaths()
  const [vocabBytes, enc, dec, join] = await fetchAll(onnxFiles(model).map((p) => hubUrl(model, p)), onDownload)
  const vocab = parse<RnntVocab>(vocabBytes)
  // The encoder is the heavy part (GPU if we have one). Decoder + joiner run once per token on tiny inputs,
  // where a GPU round trip costs more than the math, so they stay on WASM.
  const encoder = await ort.InferenceSession.create(enc, { executionProviders: providers(backend) })
  const decoder = await ort.InferenceSession.create(dec, { executionProviders: ['wasm'] })
  const joiner = await ort.InferenceSession.create(join, { executionProviders: ['wasm'] })
  const sessions = { encoder: asSession(encoder), decoder: asSession(decoder), joiner: asSession(joiner) }
  return engine((audio, cb, boost) => transcribeRnnt(ort, sessions, vocab, audio, cb, boost), [encoder, decoder, joiner])
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

function concat(chunks: Uint8Array[], size: number): Uint8Array {
  const out = new Uint8Array(size)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.byteLength
  }
  return out
}
