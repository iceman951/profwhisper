/**
 * Browser side of models that run straight on onnxruntime-web (CTC and RNN-T): download + cache the files from the Hub,
 * then hand them to engines/ctc.ts or engines/rnnt.ts.
 */
// Same module transformers.js imports, so Vite bundles one copy of ONNX Runtime.
import * as ort from 'onnxruntime-web/webgpu'
import type { Backend } from '$shared/device'
import { SAMPLE_RATE } from '../audio'
import { onnxFiles, type CtcModel, type OnnxModel, type RnntModel } from '../models'
import { transcribe as transcribeCtc, transcribeWindow, type CtcSegment, type CtcVocab, type SessionLike } from './ctc'
import { createWindowedStream } from './live-window'
import { buildBoostTrie, decodeWindow, toSegments, transcribe as transcribeRnnt, type RnntVocab } from './rnnt'
import type { DownloadProgress, Engine, LiveStreamUpdate } from './types'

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

function engine(
  device: Backend,
  run: Transcribe,
  sessions: ort.InferenceSession[],
  createStream?: Engine['createStream'],
): Engine {
  return {
    device,
    async transcribe(audio, _language, onProgress, boost) {
      const segs = await run(
        audio,
        (done, total, sofar) => onProgress(sofar.map((s) => s.text).join(' '), done / total),
        boost,
      )
      return { text: segs.map((s) => s.text).join(' '), segments: segs }
    },
    ...(createStream ? { createStream } : {}),
    dispose: async () => {
      await Promise.all(sessions.map((s) => s.release()))
    },
  }
}

const providers = (backend: Backend) => (backend === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'])
const asSession = (s: ort.InferenceSession) => s as unknown as SessionLike
const parse = <T>(bytes: Uint8Array): T => JSON.parse(new TextDecoder().decode(bytes))

/** Fixed audio tensor lengths for WebGPU live streaming so ORT reuses compiled pipelines/buffers. */
const WEBGPU_LIVE_BUCKETS = [2, 4, 6, 8, 10].map((s) => s * SAMPLE_RATE)

function webgpuBucketSamples(len: number): number {
  for (const b of WEBGPU_LIVE_BUCKETS) if (len <= b) return b
  const step = 2 * SAMPLE_RATE
  return Math.ceil(len / step) * step
}

function makeProbeAudio(length = SAMPLE_RATE): Float32Array {
  const out = new Float32Array(length)
  for (let i = 0; i < out.length; i++) out[i] = Math.sin(i * 0.1) * 0.01
  return out
}

export async function loadCtc(model: CtcModel, backend: Backend, onDownload: DownloadProgress): Promise<Engine> {
  ensureWasmPaths()
  const [vocabBytes, graph] = await fetchAll(onnxFiles(model).map((p) => hubUrl(model, p)), onDownload)
  const vocab = parse<CtcVocab>(vocabBytes)
  const { session, device } = await ctcSession(graph, vocab, backend)
  const s = asSession(session)
  return engine(
    device,
    (audio, cb) => transcribeCtc(ort, s, vocab, audio, cb),
    [session],
    (onUpdate: (update: LiveStreamUpdate) => void, _boost?: string[], onError?: (err: unknown) => void) =>
      createWindowedStream({
        decode: (samples, offset) => transcribeWindow(ort, s, vocab, samples, offset),
        device,
        draftIntervalMs: device === 'webgpu' ? 500 : 1100,
        onUpdate,
        onError,
      }),
  )
}

/**
 * VISAI's graph uses MultiHeadAttention with a key_padding_mask, which ONNX Runtime's WebGPU backend doesn't implement
 * yet. That only shows on the first run (loading works), so try one second of silence on WebGPU and fall back to WASM.
 */
async function ctcSession(
  graph: Uint8Array,
  vocab: CtcVocab,
  backend: Backend,
): Promise<{ session: ort.InferenceSession; device: Backend }> {
  if (backend === 'webgpu') {
    try {
      const gpu = await ort.InferenceSession.create(graph, { executionProviders: providers(backend) })
      try {
        await transcribeWindow(ort, asSession(gpu), vocab, makeProbeAudio(), 0)
        return { session: gpu, device: 'webgpu' }
      } catch (e) {
        console.warn('This CTC model does not run on WebGPU; using WASM.', e)
        await gpu.release()
      }
    } catch (e) {
      console.warn('Failed to initialize CTC session on WebGPU; using WASM.', e)
    }
  }
  return { session: await ort.InferenceSession.create(graph, { executionProviders: ['wasm'] }), device: 'wasm' }
}

export async function loadRnnt(model: RnntModel, backend: Backend, onDownload: DownloadProgress): Promise<Engine> {
  ensureWasmPaths()
  const [vocabBytes, enc, dec, join] = await fetchAll(onnxFiles(model).map((p) => hubUrl(model, p)), onDownload)
  const vocab = parse<RnntVocab>(vocabBytes)
  // The encoder is the heavy part (GPU if we have one). Decoder + joiner run once per token on tiny inputs,
  // where a GPU round trip costs more than the math, so they stay on WASM.
  let encoder: ort.InferenceSession | null = null
  let device: Backend = 'wasm'
  if (backend === 'webgpu') {
    try {
      const gpu = await ort.InferenceSession.create(enc, { executionProviders: providers(backend) })
      try {
        const probeLen = WEBGPU_LIVE_BUCKETS[0]
        const probe = await gpu.run({
          audio: new ort.Tensor('float32', makeProbeAudio(probeLen), [1, probeLen]),
          audio_lens: new ort.Tensor('int64', BigInt64Array.from([BigInt(probeLen)]), [1]),
        })
        const frames = Number((probe.enc_lens?.data as ArrayLike<number | bigint> | undefined)?.[0] ?? 0)
        const out = probe.enc?.data as Float32Array | undefined
        if (!out || frames <= 0 || out.length === 0) {
          throw new Error('WebGPU encoder probe produced empty output')
        }
        let maxVal = 0
        for (let i = 0; i < out.length; i++) {
          const v = out[i]
          if (!Number.isFinite(v)) throw new Error('WebGPU encoder probe produced non-finite output')
          const a = v < 0 ? -v : v
          if (a > maxVal) maxVal = a
        }
        if (maxVal < 1e-6) {
          throw new Error('WebGPU encoder probe produced all-zero output')
        }
        encoder = gpu
        device = 'webgpu'
      } catch (e) {
        console.warn('RNN-T encoder failed WebGPU probe; falling back to WASM.', e)
        await gpu.release().catch(() => {})
      }
    } catch (e) {
      console.warn('Failed to initialize RNN-T encoder on WebGPU; falling back to WASM.', e)
    }
  }
  if (!encoder) {
    encoder = await ort.InferenceSession.create(enc, { executionProviders: ['wasm'] })
  }
  const decoder = await ort.InferenceSession.create(dec, { executionProviders: ['wasm'] })
  const joiner = await ort.InferenceSession.create(join, { executionProviders: ['wasm'] })
  const sessions = { encoder: asSession(encoder), decoder: asSession(decoder), joiner: asSession(joiner) }
  return engine(
    device,
    (audio, cb, boost) => transcribeRnnt(ort, sessions, vocab, audio, cb, boost),
    [encoder, decoder, joiner],
    (onUpdate: (update: LiveStreamUpdate) => void, boost?: string[], onError?: (err: unknown) => void) => {
      const boostTrie = buildBoostTrie(boost, vocab)
      return createWindowedStream({
        decode: async (samples, offset) => {
          const padTo = device === 'webgpu' ? webgpuBucketSamples(samples.length) : undefined
          return toSegments(await decodeWindow(ort, sessions, vocab, samples, boostTrie, padTo), offset, vocab)
        },
        device,
        draftIntervalMs: device === 'webgpu' ? 450 : 1600,
        onUpdate,
        onError,
      })
    },
  )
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
