/// <reference lib="webworker" />
/**
 * Runs speech models off the main thread so the UI never freezes.
 * Talks to the page only through the typed messages in ./protocol.ts; each model family lives in engines/.
 */
import { detectBackend, type Backend } from '$shared/device'
import { deleteOnnxCache, isOnnxCached, loadCtc, loadRnnt } from './engines/onnx-web'
import { deletePaxaCache, isPaxaCached, loadPaxa } from './engines/paxa'
import type { Engine, LiveStream } from './engines/types'
import { deleteWhisperCache, isWhisperCached, loadWhisper } from './engines/whisper'
import { levelsPerSecond, SAMPLE_RATE } from './audio'
import { LongAudio, quietCut } from './long-audio'
import { findModel, supportsBoost } from './models'
import type { Segment, WorkerRequest, WorkerResponse } from './protocol'

/**
 * Audio is transcribed in sections of SECTION_S..SECTION_S + SEARCH_S seconds, cut at the quietest spot.
 * <= 30 s keeps each section to one window for every engine (Whisper, CTC and RNN-T all work in 30 s windows),
 * and makes stop / carry on lose at most one section.
 */
const SECTION_S = 25
const SEARCH_S = 5
/** Long files are decoded from disk this many seconds at a time. */
const FILE_BLOCK_S = 300

let backendPromise: Promise<Backend> | null = null
let current: { modelId: string; engine: Engine } | null = null
let live: LiveStream | null = null

const post = (msg: WorkerResponse) => self.postMessage(msg)

function closeLive() {
  live?.close()
  live = null
}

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
  closeLive()
  if (current?.modelId === modelId) return post({ type: 'ready', modelId, device: current.engine.device })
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
  post({ type: 'ready', modelId, device: engine.device })
}

async function deleteCache(modelId: string) {
  closeLive()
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

/** Where a run's audio comes from: already decoded in memory (short files) or read from disk (long files). */
interface AudioSource {
  duration: number
  /** 16 kHz mono samples of [start, start + seconds), shorter at the end. */
  read(start: number, seconds: number): Float32Array
  close(): void
}

function memorySource(audio: Float32Array): AudioSource {
  return {
    duration: audio.length / SAMPLE_RATE,
    read: (start, seconds) =>
      audio.subarray(Math.round(start * SAMPLE_RATE), Math.round((start + seconds) * SAMPLE_RATE)),
    close() {},
  }
}

/** Long files: ffmpeg decodes FILE_BLOCK_S at a time; sections are served from that block. */
async function fileSource(file: File): Promise<AudioSource> {
  const audio = await LongAudio.open(file)
  let block: Float32Array = new Float32Array(0)
  let blockStart = 0
  return {
    duration: audio.duration,
    read(start, seconds) {
      const from = Math.round((start - blockStart) * SAMPLE_RATE)
      const to = from + Math.round(seconds * SAMPLE_RATE)
      const blockEnd = blockStart + block.length / SAMPLE_RATE
      const fits = from >= 0 && (to <= block.length || blockEnd >= audio.duration - 0.05)
      if (!fits) {
        blockStart = start
        block = audio.read(start, Math.max(FILE_BLOCK_S, seconds))
        post({ type: 'levels', start, values: levelsPerSecond(block) })
        return block.subarray(0, Math.round(seconds * SAMPLE_RATE))
      }
      return block.subarray(from, Math.min(to, block.length))
    },
    close: () => audio.close(),
  }
}

/**
 * Transcribe from `startAt` (seconds) to the end in short sections cut at quiet spots. Each finished section is
 * posted right away, so stopping keeps everything up to the last section (with times), and a later run can carry on
 * from where this one stopped.
 */
async function transcribeSections(
  source: AudioSource,
  startAt: number,
  language: string | null,
  boost: string[] | undefined,
  stop: Int32Array | null,
) {
  if (!current) throw new Error('ยังไม่ได้โหลดโมเดล')
  const { engine } = current
  const model = findModel(current.modelId)
  if (model && !supportsBoost(model)) boost = undefined // e.g. a resume after switching to a model without boost
  const { duration } = source
  post({ type: 'duration', seconds: duration })

  const texts: string[] = []
  const segments: Segment[] = []
  try {
    for (let start = startAt; start < duration - 0.05 && !isStopped(stop); ) {
      const samples = source.read(start, SECTION_S + SEARCH_S)
      if (samples.length < SAMPLE_RATE / 10) break
      const last = start + SECTION_S + SEARCH_S >= duration - 0.05
      const cut = last ? samples.length : quietCut(samples, SECTION_S * SAMPLE_RATE)
      const length = cut / SAMPLE_RATE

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
      // Engines that give no timings still get one timed line per section, so subtitles always work.
      const text = result.text.trim()
      if (!shifted.length && text) shifted.push({ start, end: start + length, text })
      if (text) texts.push(text)
      segments.push(...shifted)
      start += length
      post({ type: 'section', text, segments: shifted, end: start })
      if (last) break
    }
  } catch (err) {
    if (!(err instanceof Stopped)) throw err
  } finally {
    source.close()
  }
  post({ type: 'result', text: texts.join('\n'), segments, stopped: isStopped(stop) })
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.type === 'check-cache') await checkCache(msg.modelIds)
    else if (msg.type === 'load') await load(msg.modelId)
    else if (msg.type === 'delete-cache') await deleteCache(msg.modelId)
    else if (msg.type === 'transcribe')
      await transcribeSections(memorySource(msg.audio), msg.startAt, msg.language, msg.boost, msg.stop)
    else if (msg.type === 'transcribe-file')
      await transcribeSections(await fileSource(msg.file), msg.startAt, msg.language, msg.boost, msg.stop)
    else if (msg.type === 'live-start') {
      if (!current) throw new Error('ยังไม่ได้โหลดโมเดล')
      if (!current.engine.createStream) throw new Error('โมเดลนี้ไม่รองรับการถอดเสียงสด')
      closeLive()
      live = current.engine.createStream(
        (u) => post({ type: 'live-update', ...u }),
        msg.boost,
        (err) => {
          closeLive()
          console.error(err)
          post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
        },
      )
    } else if (msg.type === 'live-chunk') {
      live?.feed(msg.samples)
    } else if (msg.type === 'live-stop') {
      if (!live) {
        post({ type: 'live-done', text: '', segments: [], device: current?.engine.device })
      } else {
        const active = live
        live = null
        const final = await active.finish()
        post({ type: 'live-done', text: final.text, segments: final.segments, device: final.device })
      }
    } else if (msg.type === 'live-cancel') {
      closeLive()
    }
  } catch (err) {
    closeLive()
    console.error(err)
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
