/** Browser side of CTC models: download + cache the files from the Hub, then run engines/ctc.ts on onnxruntime-web. */
// Same module transformers.js imports, so Vite bundles one copy of ONNX Runtime.
import * as ort from 'onnxruntime-web/webgpu'
import type { Backend } from '$shared/device'
import type { CtcModel } from '../models'
import { transcribe, type CtcVocab, type SessionLike } from './ctc'
import type { DownloadProgress, Engine } from './types'

const CACHE = 'profwhisper-models'

const hubUrl = (model: CtcModel, path: string) => `https://huggingface.co/${model.id}/resolve/main/${path}`

/** Load the ORT WASM runtime from jsDelivr (it's too big for Cloudflare Pages); transformers.js does the same. */
function ensureWasmPaths() {
  if (!ort.env.wasm.wasmPaths) {
    ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`
  }
}

export async function isCtcCached(model: CtcModel): Promise<boolean> {
  if (typeof caches === 'undefined') return false
  const cache = await caches.open(CACHE)
  const hits = await Promise.all([model.onnx, model.vocab].map((p) => cache.match(hubUrl(model, p))))
  return hits.every(Boolean)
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

export async function loadCtc(model: CtcModel, backend: Backend, onDownload: DownloadProgress): Promise<Engine> {
  ensureWasmPaths()
  const [vocabBytes, graph] = await fetchAll([hubUrl(model, model.vocab), hubUrl(model, model.onnx)], onDownload)
  const vocab: CtcVocab = JSON.parse(new TextDecoder().decode(vocabBytes))
  const session = await ort.InferenceSession.create(graph, {
    executionProviders: backend === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'],
  })

  return {
    async transcribe(audio, _language, onProgress) {
      const segs = await transcribe(ort, session as unknown as SessionLike, vocab, audio, (done, total, sofar) =>
        onProgress(sofar.map((s) => s.text).join(' '), done / total),
      )
      return { text: segs.map((s) => s.text).join(' '), segments: segs }
    },
    dispose: () => session.release(),
  }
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
