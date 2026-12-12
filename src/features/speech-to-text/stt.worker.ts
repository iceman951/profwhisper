/// <reference lib="webworker" />
/**
 * Runs Whisper off the main thread so the UI never freezes.
 * Talks to the page only through the typed messages in ./protocol.ts.
 */
import {
  ModelRegistry,
  WhisperTextStreamer,
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
  type ProgressInfo,
  type WhisperTokenizer,
} from '@huggingface/transformers'
import { detectBackend, type Backend } from '$shared/device'
import { DTYPES, TASK } from './models'
import { SAMPLE_RATE } from './audio'
import type { Segment, WorkerRequest, WorkerResponse } from './protocol'

const CHUNK_S = 30 // Whisper's native window
const STRIDE_S = 5 // overlap between windows so words on the edge aren't cut

let backendPromise: Promise<Backend> | null = null
let current: { modelId: string; asr: AutomaticSpeechRecognitionPipeline } | null = null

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
    const ok = await ModelRegistry.is_pipeline_cached(TASK, id, { device: backend, dtype: DTYPES[backend] }).catch(
      () => false,
    )
    if (ok) cached.push(id)
  }
  post({ type: 'cached', modelIds: cached })
}

async function load(modelId: string) {
  if (current?.modelId === modelId) return post({ type: 'ready', modelId })

  const backend = await getBackend()
  await current?.asr.dispose() // free GPU/WASM memory of the previous model
  current = null

  const asr = (await pipeline(TASK, modelId, {
    device: backend,
    dtype: DTYPES[backend],
    progress_callback: (p: ProgressInfo) => {
      if (p.status === 'progress_total') post({ type: 'download', loaded: p.loaded, total: p.total })
    },
  })) as AutomaticSpeechRecognitionPipeline

  current = { modelId, asr }
  post({ type: 'ready', modelId })
}

/** Number of 30 s windows the pipeline will run (mirrors its chunking loop) — used for the progress bar. */
function countWindows(samples: number): number {
  const window = SAMPLE_RATE * CHUNK_S
  const jump = SAMPLE_RATE * (CHUNK_S - 2 * STRIDE_S)
  return samples <= window ? 1 : Math.ceil((samples - window) / jump) + 1
}

async function transcribe(audio: Float32Array, language: string | null) {
  if (!current) throw new Error('ยังไม่ได้โหลดโมเดล')
  const { asr } = current

  // Progress = finished 30 s windows / total windows. The pipeline calls model.generate() once per
  // window, so we wrap it to count. (The streamer's on_finalize fires more than once per window.)
  const total = countWindows(audio.length)
  let done = 0
  let preview = ''
  const report = () => post({ type: 'partial', text: preview, progress: Math.min(done / total, 1) })

  const model = asr.model as { generate: (...args: unknown[]) => Promise<unknown> }
  const generate = model.generate
  model.generate = async (...args) => {
    const out = await generate.apply(model, args)
    done++
    report()
    return out
  }

  // Streams text while it's generated so the user sees something right away.
  const streamer = new WhisperTextStreamer(asr.tokenizer as WhisperTokenizer, {
    callback_function: (text) => {
      preview += text
      report()
    },
  })

  const output = await asr(audio, {
    language: language ?? undefined, // undefined = auto-detect
    task: 'transcribe',
    return_timestamps: true,
    chunk_length_s: CHUNK_S,
    stride_length_s: STRIDE_S,
    streamer,
  }).finally(() => {
    model.generate = generate
  })

  const segments: Segment[] = (output.chunks ?? []).map((c) => ({
    start: c.timestamp[0],
    end: c.timestamp[1] ?? null,
    text: c.text,
  }))
  post({ type: 'result', text: output.text, segments })
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.type === 'check-cache') await checkCache(msg.modelIds)
    else if (msg.type === 'load') await load(msg.modelId)
    else if (msg.type === 'transcribe') await transcribe(msg.audio, msg.language)
  } catch (err) {
    console.error(err)
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
