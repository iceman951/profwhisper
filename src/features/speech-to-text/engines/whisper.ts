/** Whisper models through transformers.js (downloads, caching and WebGPU/WASM handled by the library). */
import {
  ModelRegistry,
  WhisperTextStreamer,
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
  type ProgressInfo,
  type WhisperTokenizer,
} from '@huggingface/transformers'
import type { Backend } from '$shared/device'
import { SAMPLE_RATE } from '../audio'
import { TASK, type WhisperModel } from '../models'
import type { Segment } from '../protocol'
import type { DownloadProgress, Engine } from './types'

const CHUNK_S = 30 // Whisper's native window
const STRIDE_S = 5 // overlap between windows so words on the edge aren't cut

export function isWhisperCached(model: WhisperModel, backend: Backend): Promise<boolean> {
  return ModelRegistry.is_pipeline_cached(TASK, model.id, { device: backend, dtype: model.dtype[backend] }).catch(
    () => false,
  )
}

export async function loadWhisper(model: WhisperModel, backend: Backend, onDownload: DownloadProgress): Promise<Engine> {
  const asr = (await pipeline(TASK, model.id, {
    device: backend,
    dtype: model.dtype[backend],
    progress_callback: (p: ProgressInfo) => {
      if (p.status === 'progress_total') onDownload(p.loaded, p.total)
    },
  })) as AutomaticSpeechRecognitionPipeline

  return {
    transcribe: (audio, language, onProgress) => transcribe(asr, audio, language, onProgress),
    dispose: () => asr.dispose(),
  }
}

/** Number of 30 s windows the pipeline will run (mirrors its chunking loop) — used for the progress bar. */
function countWindows(samples: number): number {
  const window = SAMPLE_RATE * CHUNK_S
  const jump = SAMPLE_RATE * (CHUNK_S - 2 * STRIDE_S)
  return samples <= window ? 1 : Math.ceil((samples - window) / jump) + 1
}

async function transcribe(
  asr: AutomaticSpeechRecognitionPipeline,
  audio: Float32Array,
  language: string | null,
  onProgress: (preview: string, progress: number) => void,
) {
  // Progress = finished 30 s windows / total windows. The pipeline calls model.generate() once per
  // window, so we wrap it to count. (The streamer's on_finalize fires more than once per window.)
  const total = countWindows(audio.length)
  let done = 0
  let preview = ''
  const report = () => onProgress(preview, Math.min(done / total, 1))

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
  return { text: output.text, segments }
}
