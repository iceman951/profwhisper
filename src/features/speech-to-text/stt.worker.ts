/// <reference lib="webworker" />
/**
 * Runs speech models off the main thread so the UI never freezes.
 * Talks to the page only through the typed messages in ./protocol.ts; each model family lives in engines/.
 */
import { detectBackend, type Backend } from '$shared/device'
import { deleteOnnxCache, isOnnxCached, loadCtc, loadRnnt } from './engines/onnx-web'
import { deletePaxaCache, isPaxaCached, loadPaxa } from './engines/paxa'
import type { Engine } from './engines/types'
import { deleteWhisperCache, isWhisperCached, loadWhisper } from './engines/whisper'
import { levelsPerSecond, SAMPLE_RATE } from './audio'
import { LongAudio, quietCut } from './long-audio'
import { findModel } from './models'
import type { Segment, WorkerRequest, WorkerResponse } from './protocol'

/** Long files are transcribed in sections of about this many seconds (cut at the quietest spot in the next SEARCH_S). */
const SECTION_S = 300
const SEARCH_S = 20

let backendPromise: Promise<Backend> | null = null
let current: { modelId: string; engine: Engine } | null = null

const post = (msg: WorkerResponse) => self.postMessage(msg)

function getBackend(): Promise<Backend> {
  backendPromise ??= detectBackend().then((backend) => {
    post({ type: 'backend', backend })
    return backend
  })
  return backendPromise
}

async function checkCache(modelIds: string[]) {
  const backend = await getBackend()
  const cached: string[] = []
  for (const id of modelIds) {
    const model = findModel(id)
    if (!model) continue
    const ok =
      model.engine === 'whisper'
        ? await isWhisperCached(model, backend)
        : model.engine === 'paxa'
          ? await isPaxaCached()
          : await isOnnxCached(model)
    if (ok) cached.push(id)
  }
  post({ type: 'cached', modelIds: cached })
}

async function load(modelId: string) {
  if (current?.modelId === modelId) return post({ type: 'ready', modelId })
  const model = findModel(modelId)
  if (!model) throw new Error(`ไม่รู้จักโมเดล ${modelId}`)

  const backend = await getBackend()
  await current?.engine.dispose() // free GPU/WASM memory of the previous model
  current = null

  const onDownload = (loaded: number, total: number) => post({ type: 'download', loaded, total })
  const engine =
    model.engine === 'whisper'
      ? await loadWhisper(model, backend, onDownload)
      : model.engine === 'ctc'
        ? await loadCtc(model, backend, onDownload)
        : model.engine === 'paxa'
          ? await loadPaxa(backend, onDownload)
          : await loadRnnt(model, backend, onDownload)

  current = { modelId, engine }
  post({ type: 'ready', modelId })
}

async function deleteCache(modelId: string) {
  const model = findModel(modelId)
  if (!model) return
  const backend = await getBackend()
  if (current?.modelId === modelId) {
    await current.engine.dispose()
    current = null
  }
  if (model.engine === 'whisper') await deleteWhisperCache(model, backend)
  else if (model.engine === 'paxa') await deletePaxaCache()
  else await deleteOnnxCache(model)
  post({ type: 'deleted', modelId })
}

/** Thrown from a progress callback to abandon the current run when the user presses stop. */
class Stopped extends Error {}

const isStopped = (stop: Int32Array | null) => stop !== null && Atomics.load(stop, 0) === 1

async function transcribe(audio: Float32Array, language: string | null, boost: string[] | undefined, stop: Int32Array | null) {
  if (!current) throw new Error('ยังไม่ได้โหลดโมเดล')
  let preview = ''
  try {
    const result = await current.engine.transcribe(
      audio,
      language,
      (text, progress) => {
        if (isStopped(stop)) throw new Stopped()
        preview = text
        post({ type: 'partial', text, progress })
      },
      boost,
    )
    post({ type: 'result', ...result, stopped: false })
  } catch (err) {
    if (!(err instanceof Stopped)) throw err
    post({ type: 'result', text: preview, segments: [], stopped: true })
  }
}

/** Long recordings: decode + transcribe one section at a time, so memory stays the same for 10 minutes or 6 hours. */
async function transcribeFile(file: File, language: string | null, boost: string[] | undefined, stop: Int32Array | null) {
  if (!current) throw new Error('ยังไม่ได้โหลดโมเดล')
  const { engine } = current
  const audio = await LongAudio.open(file)
  const { duration } = audio
  post({ type: 'duration', seconds: duration })

  const texts: string[] = []
  const segments: Segment[] = []
  try {
    for (let start = 0; start < duration - 0.05 && !isStopped(stop); ) {
      const samples = audio.read(start, SECTION_S + SEARCH_S)
      if (samples.length < SAMPLE_RATE / 10) break
      const last = start + SECTION_S + SEARCH_S >= duration - 0.05
      const cut = last ? samples.length : quietCut(samples, SECTION_S * SAMPLE_RATE)
      const length = cut / SAMPLE_RATE
      post({ type: 'levels', start, values: levelsPerSecond(samples.subarray(0, cut)) })

      const result = await engine.transcribe(
        samples.subarray(0, cut),
        language,
        (text, progress) => {
          if (isStopped(stop)) throw new Stopped()
          post({ type: 'partial', text, progress: Math.min((start + progress * length) / duration, 1) })
        },
        boost,
      )
      const shifted = result.segments.map((s) => ({
        start: s.start + start,
        end: (s.end ?? length) + start,
        text: s.text,
      }))
      const text = result.text.trim()
      if (text) texts.push(text)
      segments.push(...shifted)
      start += length
      post({ type: 'section', text, segments: shifted, end: start })
      if (last) break
    }
  } catch (err) {
    if (!(err instanceof Stopped)) throw err
  } finally {
    audio.close()
  }
  post({ type: 'result', text: texts.join('\n'), segments, stopped: isStopped(stop) })
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.type === 'check-cache') await checkCache(msg.modelIds)
    else if (msg.type === 'load') await load(msg.modelId)
    else if (msg.type === 'delete-cache') await deleteCache(msg.modelId)
    else if (msg.type === 'transcribe') await transcribe(msg.audio, msg.language, msg.boost, msg.stop)
    else if (msg.type === 'transcribe-file') await transcribeFile(msg.file, msg.language, msg.boost, msg.stop)
  } catch (err) {
    console.error(err)
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
