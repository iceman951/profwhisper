/** Whisper models through transformers.js (downloads, caching and WebGPU/WASM handled by the library). */
import {
  ModelRegistry,
  Tensor,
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
import { collapseLoops, loopChars } from './repetition'
import type { DownloadProgress, Engine } from './types'

const CHUNK_S = 30 // Whisper's native window
const STRIDE_S = 5 // overlap between windows so words on the edge aren't cut
const MAX_PROMPT_TOKENS = 200
// Greedy decoding sometimes locks into a loop ("ก็ก็ก็…"), more so with q4 weights and hard audio.
// Like openai-whisper's fallback, a looping window is decoded again with stricter settings and the
// cleanest attempt wins. n = 10 tokens is long enough not to block normal Thai phrases that recur.
const FALLBACKS = [
  { no_repeat_ngram_size: 10 },
  { no_repeat_ngram_size: 10, do_sample: true, temperature: 0.5 },
]

type WhisperModelInternals = {
  generate: (...args: unknown[]) => Promise<unknown>
  _prepare_generation_config: (config: null, kwargs: Record<string, unknown>) => unknown
  _retrieve_init_tokens: (config: unknown) => number[]
}

export function isWhisperCached(model: WhisperModel, backend: Backend): Promise<boolean> {
  return ModelRegistry.is_pipeline_cached(TASK, model.id, { device: backend, dtype: model.dtype[backend] }).catch(
    () => false,
  )
}

export async function deleteWhisperCache(model: WhisperModel, backend: Backend): Promise<void> {
  await ModelRegistry.clear_pipeline_cache(TASK, model.id, { device: backend, dtype: model.dtype[backend] }).catch(
    () => null,
  )
  if (typeof caches === 'undefined') return
  const cache = await caches.open('transformers-cache').catch(() => null)
  if (!cache) return
  const reqs = await cache.keys()
  await Promise.all(reqs.filter((r) => r.url.includes(`/${model.id}/`)).map((r) => cache.delete(r)))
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
    device: backend,
    transcribe: (audio, language, onProgress, boost) => transcribe(asr, audio, language, onProgress, boost),
    dispose: () => asr.dispose(),
  }
}

/** Number of 30 s windows the pipeline will run (mirrors its chunking loop) — used for the progress bar. */
function countWindows(samples: number): number {
  const window = SAMPLE_RATE * CHUNK_S
  const jump = SAMPLE_RATE * (CHUNK_S - 2 * STRIDE_S)
  return samples <= window ? 1 : Math.ceil((samples - window) / jump) + 1
}

/**
 * Builds `<|startofprev|> <terms...>` decoder prefix tokens so Whisper biases toward custom names/terms,
 * plus `prefixLen` so we can strip the prompt tokens before `_decode_asr` decodes the output.
 */
function buildPrompt(
  asr: AutomaticSpeechRecognitionPipeline,
  language: string | null,
  boost?: string[],
): { prefixLen: number; decoderInputIds: number[] } | null {
  if (!boost?.length) return null
  const tokenizer = asr.tokenizer as WhisperTokenizer
  const startOfPrevId = tokenizer.convert_tokens_to_ids('<|startofprev|>')
  if (
    typeof startOfPrevId !== 'number' ||
    Number.isNaN(startOfPrevId) ||
    startOfPrevId < 0 ||
    startOfPrevId === tokenizer.unk_token_id
  ) {
    return null
  }

  const promptIds = tokenizer.encode(' ' + boost.join(', '), { add_special_tokens: false }).slice(0, MAX_PROMPT_TOKENS)
  if (promptIds.length === 0) return null

  const model = asr.model as unknown as WhisperModelInternals
  const genConfig = model._prepare_generation_config(null, {
    language: language ?? undefined,
    task: 'transcribe',
    return_timestamps: true,
  })
  const baseInit = model._retrieve_init_tokens(genConfig)

  return {
    prefixLen: 1 + promptIds.length,
    decoderInputIds: [startOfPrevId, ...promptIds, ...baseInit],
  }
}

async function transcribe(
  asr: AutomaticSpeechRecognitionPipeline,
  audio: Float32Array,
  language: string | null,
  onProgress: (preview: string, progress: number) => void,
  boost?: string[],
) {
  // Progress = finished 30 s windows / total windows. The pipeline calls model.generate() once per
  // window, so we wrap it to count. (The streamer's on_finalize fires more than once per window.)
  const total = countWindows(audio.length)
  let done = 0
  let preview = ''
  const report = () => onProgress(preview, Math.min(done / total, 1))

  const prompt = buildPrompt(asr, language, boost)

  const tokenizer = asr.tokenizer as WhisperTokenizer & { timestamp_begin: number }
  const textOf = (out: Tensor) =>
    tokenizer.decode(
      (out.tolist()[0] as bigint[]).map(Number).filter((t) => t < tokenizer.timestamp_begin),
      { skip_special_tokens: true },
    )

  const model = asr.model as unknown as WhisperModelInternals
  const generate = model.generate
  model.generate = async (...args) => {
    const start = preview.length
    let best: { out: unknown; loop: number } | null = null
    let retried = false
    for (const extra of [null, ...FALLBACKS]) {
      retried = extra !== null
      if (extra) preview = preview.slice(0, start) // the retry streams its own text
      const call = extra ? [{ ...(args[0] as object), ...extra }, ...args.slice(1)] : args
      let out = await generate.apply(model, call)
      if (!(out instanceof Tensor) || out.dims.length !== 2) {
        best = { out, loop: 0 }
        break
      }
      if (prompt && out.dims[1] > prompt.prefixLen) out = out.slice(null, [prompt.prefixLen, out.dims[1]])
      const loop = loopChars(textOf(out as Tensor))
      if (!best || loop < best.loop) best = { out, loop }
      if (loop === 0) break
    }
    if (retried && best?.out instanceof Tensor) {
      preview = preview.slice(0, start) + collapseLoops(textOf(best.out))
    }
    done++
    report()
    return best?.out
  }

  // Streams text while it's generated so the user sees something right away.
  const streamer = new WhisperTextStreamer(asr.tokenizer as WhisperTokenizer, {
    skip_prompt: true,
    callback_function: (text) => {
      preview += text
      report()
    },
  })

  const options = {
    language: language ?? undefined, // undefined = auto-detect
    task: 'transcribe',
    return_timestamps: true,
    chunk_length_s: CHUNK_S,
    stride_length_s: STRIDE_S,
    streamer,
    ...(prompt ? { decoder_input_ids: prompt.decoderInputIds } : {}),
  }

  const output = await asr(audio, options as Parameters<typeof asr>[1]).finally(() => {
    model.generate = generate
  })

  const segments: Segment[] = (output.chunks ?? []).map((c) => ({
    start: c.timestamp[0],
    end: c.timestamp[1] ?? null,
    text: collapseLoops(c.text),
  }))
  return { text: collapseLoops(output.text), segments }
}
