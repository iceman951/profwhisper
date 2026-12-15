/**
 * Paxa PoopeyASR through its own JavaScript engine (@paxalabs/poopeyasr): hand-written WebGPU / WASM SIMD kernels,
 * weights downloaded from Paxa's server and kept in Cache Storage. Only the engine and fetch entry points are used,
 * so the package doesn't start a second worker.
 */
import { Engine as PaxaEngine } from '@paxalabs/poopeyasr/engine'
import { fetchModel, MODEL_URL } from '@paxalabs/poopeyasr/fetch'
import type { Backend } from '$shared/device'
import type { Segment } from '../protocol'
import type { DownloadProgress, Engine, LiveStream, LiveStreamUpdate } from './types'

const CACHE = 'paxa-poopeyasr' // the package's Cache Storage name
const WEIGHTS = `${MODEL_URL}model.int8.safetensors`

export async function isPaxaCached(): Promise<boolean> {
  if (typeof caches === 'undefined') return false
  const cache = await caches.open(CACHE).catch(() => null)
  return Boolean(await cache?.match(WEIGHTS))
}

export async function deletePaxaCache(): Promise<void> {
  if (typeof caches === 'undefined') return
  await caches.delete(CACHE)
}

/** Thai words join without spaces; Latin words (English, numbers) keep one between them. */
function joinWords(words: string[]): string {
  let out = ''
  for (const w of words) out += out && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(w) ? ` ${w}` : w
  return out.trim()
}

/** Subtitle-sized segments from word times: break at a pause, or before a line gets too long. */
function toSegments(words: { start: number; end: number; text: string }[]): Segment[] {
  const segs: Segment[] = []
  let cur: typeof words = []
  const flush = () => {
    if (cur.length) segs.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: joinWords(cur.map((w) => w.text)) })
    cur = []
  }
  for (const w of words) {
    const last = cur[cur.length - 1]
    const len = cur.reduce((n, x) => n + x.text.length, 0)
    if (last && (w.start - last.end > 0.6 || len + w.text.length > 40 || w.end - cur[0].start > 6)) flush()
    cur.push(w)
  }
  flush()
  return segs
}

function concatChunks(chunks: Float32Array[]): Float32Array {
  if (chunks.length === 1) return chunks[0]
  let total = 0
  for (const c of chunks) total += c.length
  const out = new Float32Array(total)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}

export async function loadPaxa(backend: Backend, onDownload: DownloadProgress): Promise<Engine> {
  const { config, file } = await fetchModel(MODEL_URL, onDownload)
  const engine = await PaxaEngine.create(config, file, backend === 'webgpu' ? undefined : 'cpu')
  const currentDevice = (): Backend => (engine.device === 'webgpu' ? 'webgpu' : 'wasm')

  return {
    get device() {
      return currentDevice()
    },
    async transcribe(audio, _language, onProgress, boost) {
      const opts: NonNullable<Parameters<typeof engine.transcribe>[1]> & { boost?: string[] } = {
        onProgress: (done, total) => onProgress('', done / total),
      }
      if (boost?.length) opts.boost = boost
      const result = await engine.transcribe(audio, opts)
      return { text: result.text, segments: toSegments(result.words) }
    },
    createStream(
      onUpdate: (update: LiveStreamUpdate) => void,
      boost?: string[],
      onError?: (err: unknown) => void,
    ): LiveStream {
      const stream = engine.stream(boost?.length ? { boost } : undefined)
      const pending: Float32Array[] = []
      let pumping: Promise<void> | null = null
      let closed = false
      let streamError: unknown = null
      let lastText = ''
      let lastSegments: Segment[] = []

      const pump = (): Promise<void> => {
        if (pumping) return pumping
        pumping = (async () => {
          try {
            while (!closed && pending.length > 0) {
              const batch = concatChunks(pending.splice(0, pending.length))
              const res = await stream.feed(batch)
              if (closed) return
              const nextText = res.text.trim()
              if (nextText !== lastText) {
                lastText = nextText
                lastSegments = toSegments(res.words)
                onUpdate({
                  text: nextText,
                  segments: lastSegments,
                  draft: '',
                  device: currentDevice(),
                })
              }
            }
          } catch (err) {
            streamError = err
            closed = true
            pending.length = 0
            stream.close()
            onError?.(err)
          } finally {
            pumping = null
          }
        })()
        return pumping
      }

      return {
        feed(samples: Float32Array) {
          if (closed || samples.length === 0) return
          pending.push(samples)
          void pump()
        },
        async finish() {
          if (pumping) await pumping
          if (streamError) throw streamError
          if (closed) {
            return { text: lastText, segments: lastSegments, draft: '', device: currentDevice() }
          }
          if (pending.length > 0) {
            await pump()
            if (streamError) throw streamError
          }
          const final = await stream.finish()
          closed = true
          return {
            text: final.text.trim(),
            segments: toSegments(final.words),
            draft: '',
            device: currentDevice(),
          }
        },
        close() {
          closed = true
          pending.length = 0
          stream.close()
        },
      }
    },
    dispose: async () => engine.dispose(),
  }
}
