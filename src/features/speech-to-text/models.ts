import type { DataType } from '@huggingface/transformers'
import type { Backend } from '$shared/device'

/**
 * Speech-to-text models the user can pick. Add a model = add one entry here.
 *
 * Files are downloaded straight from the Hugging Face Hub by the browser and cached in Cache Storage,
 * so they never touch our hosting (Cloudflare Pages caps files at 25 MB).
 * Models that don't ship browser-ready files are converted by the workflows in .github/workflows
 * and published under HF_OWNER.
 */

/** Hugging Face account that hosts our converted copies (see scripts/convert). */
export const HF_OWNER = 'reclusive908'

/** Source of the weighted Thai CER scores shown for each model. */
export const LEADERBOARD_URL = 'https://thai-asr-leaderboard.visai.ai/'

interface BaseModel {
  /** Hugging Face repo id; also the model's key in the app. */
  id: string
  name: string
  description: string
  /** Download size in MB per backend. */
  sizeMB: Record<Backend, number>
  /** Shown as a "แนะนำ" badge. */
  recommended?: boolean
  /** Weighted CER (%) on the Thai ASR Leaderboard (thai-asr-leaderboard.visai.ai, offline, Isan ignored; read 2026-12-12 with the page switches "Offline" + "Ignore Isan"). */
  cer: number
  /** Original authors, for the credit line (required by CC BY-SA and friends). */
  credit: { name: string; url: string; license: string }
  /** Where the model actually runs, for UI badges and CPU warnings. */
  runtimeHint?: 'webgpu-or-cpu' | 'hybrid-gpu' | 'cpu-only'
  /** True when the model maintains native streaming state across audio chunks. */
  nativeStreaming?: boolean
}

/** Whisper-architecture models, run by transformers.js. */
export interface WhisperModel extends BaseModel {
  engine: 'whisper'
  dtype: Record<Backend, Record<string, DataType>>
}

/** Single-graph CTC models (raw audio in, token ids out), run by engines/ctc.ts on onnxruntime-web. */
export interface CtcModel extends BaseModel {
  engine: 'ctc'
  /** Path of the ONNX graph inside the repo. */
  onnx: string
  /** Path of vocab.json (SentencePiece pieces + decoding constants). */
  vocab: string
}

/** RNN-Transducer models (encoder + decoder + joiner graphs), run by engines/rnnt.ts on onnxruntime-web. */
export interface RnntModel extends BaseModel {
  engine: 'rnnt'
  encoder: string
  decoder: string
  joiner: string
  vocab: string
}

/** Paxa PoopeyASR, run by its own engine (@paxalabs/poopeyasr), weights from Paxa's server. */
export interface PaxaModel extends BaseModel {
  engine: 'paxa'
}

export type SttModel = WhisperModel | CtcModel | RnntModel | PaxaModel
/** Models run directly on onnxruntime-web (not transformers.js). */
export type OnnxModel = CtcModel | RnntModel

/** Every file an ONNX model needs, vocab first. */
export const onnxFiles = (m: OnnxModel): string[] =>
  m.engine === 'ctc' ? [m.vocab, m.onnx] : [m.vocab, m.encoder, m.decoder, m.joiner]

/** Big models: 4-bit weights everywhere (runs on WebGPU and WASM, ~4x smaller than fp32). */
const Q4: Record<string, DataType> = { encoder_model: 'q4', decoder_model_merged: 'q4' }

const MODELS: SttModel[] = [
  {
    engine: 'ctc',
    id: `${HF_OWNER}/visai-openspeech-ctc-web`,
    name: 'VISAI OpenSpeech',
    description: 'โมเดล CTC ภาษาไทย (337M) จาก VISAI AI',
    cer: 16.8,
    sizeMB: { wasm: 170, webgpu: 170 },
    onnx: 'onnx/encoder_ctc_q4.onnx',
    vocab: 'vocab.json',
    recommended: true,
    credit: {
      name: 'VISAI AI',
      url: 'https://huggingface.co/VISAI-AI/visai-openspeech-offline-flash-preview',
      license: 'CC BY-SA 4.0',
    },
  },
  {
    engine: 'whisper',
    id: `${HF_OWNER}/OpenThai2.1-ASR-Offline-ONNX`,
    name: 'OpenThai2.1 ASR Offline',
    description: 'Whisper large-v3-turbo ฝึกภาษาไทย (809M) บน CPU ใช้เวลานาน ควรใช้กับ WebGPU',
    cer: 14.9,
    sizeMB: { wasm: 800, webgpu: 800 },
    dtype: { wasm: Q4, webgpu: Q4 },
    credit: {
      name: 'iApp Technology (OpenThai)',
      url: 'https://huggingface.co/iapp/OpenThai2.1-ASR-Offline-20261212',
      license: 'OpenThai Community License 1.1',
    },
  },
  {
    engine: 'rnnt',
    id: `${HF_OWNER}/pruksa-v3-web`,
    name: 'Genius-Tree Pruksa v3.0',
    description: 'FastConformer-RNNT ไทย/อังกฤษ (618M) ต่อยอดจาก Pathumma',
    cer: 16.1,
    sizeMB: { wasm: 465, webgpu: 465 },
    encoder: 'onnx/encoder_q4.onnx',
    decoder: 'onnx/decoder.onnx',
    joiner: 'onnx/joiner.onnx',
    vocab: 'vocab.json',
    credit: { name: 'Genius-Tree', url: 'https://huggingface.co/geniustree/pruksa', license: 'CC BY-SA 4.0' },
  },
  {
    engine: 'paxa',
    id: 'paxalabs/paxa-poopeyasr-50m',
    name: 'Paxa PoopeyASR',
    description: 'โมเดลภาษาไทย (50M) ให้เวลาของแต่ละคำ',
    cer: 17.4,
    sizeMB: { wasm: 57, webgpu: 57 },
    credit: { name: 'Paxa PoopeyASR by Paxa Labs', url: 'https://paxalabs.com/models/paxa-poopeyasr', license: 'CC BY-SA 4.0' },
  },
  {
    engine: 'rnnt',
    id: `${HF_OWNER}/pathumma-asr-rnnt-0.6b-web`,
    name: 'Pathumma ASR RNNT 0.6B',
    description: 'FastConformer-RNNT ไทย/อังกฤษ (600M) จาก NECTEC',
    cer: 17.7,
    sizeMB: { wasm: 465, webgpu: 465 },
    encoder: 'onnx/encoder_q4.onnx',
    decoder: 'onnx/decoder.onnx',
    joiner: 'onnx/joiner.onnx',
    vocab: 'vocab.json',
    credit: { name: 'NECTEC (Pathumma)', url: 'https://huggingface.co/nectec/Pathumma-asr-rnnt-0.6b', license: 'CC BY 4.0' },
  },
  {
    engine: 'rnnt',
    id: `${HF_OWNER}/pathumma-stt-fastconformer-rnnt-large-web`,
    name: 'Pathumma STT Large',
    description: 'FastConformer-RNNT รุ่นเล็กของ Pathumma (114M)',
    cer: 20.1,
    sizeMB: { wasm: 171, webgpu: 171 },
    encoder: 'onnx/encoder_q8.onnx',
    decoder: 'onnx/decoder.onnx',
    joiner: 'onnx/joiner.onnx',
    vocab: 'vocab.json',
    credit: {
      name: 'NECTEC (Pathumma)',
      url: 'https://huggingface.co/nectec/Pathumma-stt-th-fastconformer-rnnt-large',
      license: 'CC BY 4.0',
    },
  },
  {
    engine: 'rnnt',
    id: `${HF_OWNER}/OpenThai2.1-ASR-Edge-web`,
    name: 'OpenThai2.1 ASR Edge',
    description: 'FastConformer รุ่นเล็กของ OpenThai2.1 (33M)',
    cer: 21.9,
    sizeMB: { wasm: 68, webgpu: 68 },
    encoder: 'onnx/encoder_q8.onnx',
    decoder: 'onnx/decoder.onnx',
    joiner: 'onnx/joiner.onnx',
    vocab: 'vocab.json',
    credit: {
      name: 'iApp Technology (OpenThai)',
      url: 'https://huggingface.co/iapp/OpenThai2.1-ASR-Edge-20261205',
      license: 'OpenThai Community License 1.1',
    },
  },
  {
    engine: 'whisper',
    id: `${HF_OWNER}/lomasub-open-ONNX`,
    name: 'Lomasub-open',
    description: 'Whisper small ฝึกภาษาไทย (166M) จาก Loma Sub',
    cer: 24.1,
    sizeMB: { wasm: 280, webgpu: 280 },
    dtype: { wasm: Q4, webgpu: Q4 },
    credit: { name: 'Loma Sub', url: 'https://huggingface.co/lomasub/lomasub-open', license: 'Apache-2.0' },
  },
]

/** In the order they are listed: lowest error (CER) first, so the most accurate model is on top. */
export const STT_MODELS: SttModel[] = [...MODELS].sort((a, b) => a.cer - b.cer)

/**
 * The "แนะนำ" model, picked on first visit and loaded on start once it has been downloaded. Not the most accurate one
 * (that's an 800 MB Whisper, slow on CPU), but the best trade: small, quick on any device and close in accuracy.
 */
export const DEFAULT_MODEL_ID = (STT_MODELS.find((m) => m.recommended) ?? STT_MODELS[0]).id

/** Largest download (MB) offered in potato mode. */
export const POTATO_MAX_MB = 200
/**
 * Potato mode, for slow or low-memory devices: the 3 best-ranked models that are small and quick on CPU.
 * Whisper models are left out (they decode token by token, slow without a GPU).
 */
export const POTATO_MODELS: SttModel[] = STT_MODELS.filter((m) => m.engine !== 'whisper' && m.sizeMB.wasm <= POTATO_MAX_MB)
  .sort((a, b) => a.cer - b.cer)
  .slice(0, 3)

/**
 * The 4 streaming-capable models offered in Voice-to-Text (microphone) mode,
 * sorted by Thai ASR Leaderboard streaming CER (lowest error first).
 */
export const VOICE_MODELS: SttModel[] = [
  {
    engine: 'rnnt',
    id: `${HF_OWNER}/pruksa-v3-web`,
    name: 'Genius-Tree Pruksa v3.0 (streaming)',
    description: 'FastConformer-RNNT ไทย/อังกฤษ (618M) แม่นยำสูง แนะนำใช้กับ WebGPU',
    cer: 15.4,
    sizeMB: { wasm: 465, webgpu: 465 },
    runtimeHint: 'hybrid-gpu',
    encoder: 'onnx/encoder_q4.onnx',
    decoder: 'onnx/decoder.onnx',
    joiner: 'onnx/joiner.onnx',
    vocab: 'vocab.json',
    credit: { name: 'Genius-Tree', url: 'https://huggingface.co/geniustree/pruksa', license: 'CC BY-SA 4.0' },
  },
  {
    engine: 'paxa',
    id: 'paxalabs/paxa-poopeyasr-50m',
    name: 'Paxa PoopeyASR (streaming)',
    description: 'สตรีมสดแท้ (50M) เบา เร็ว หน่วงต่ำ ใช้ได้ทั้ง WebGPU และ CPU',
    cer: 17.0,
    sizeMB: { wasm: 57, webgpu: 57 },
    recommended: true,
    nativeStreaming: true,
    runtimeHint: 'webgpu-or-cpu',
    credit: { name: 'Paxa PoopeyASR by Paxa Labs', url: 'https://paxalabs.com/models/paxa-poopeyasr', license: 'CC BY-SA 4.0' },
  },
  {
    engine: 'rnnt',
    id: `${HF_OWNER}/pathumma-asr-0.6b-web`,
    name: 'Pathumma ASR Streaming 0.6B',
    description: 'FastConformer-RNNT Streaming ไทย/อังกฤษ (600M) จาก NECTEC แนะนำใช้กับ WebGPU',
    cer: 17.7,
    sizeMB: { wasm: 465, webgpu: 465 },
    runtimeHint: 'hybrid-gpu',
    encoder: 'onnx/encoder_q4.onnx',
    decoder: 'onnx/decoder.onnx',
    joiner: 'onnx/joiner.onnx',
    vocab: 'vocab.json',
    credit: {
      name: 'NECTEC (Pathumma)',
      url: 'https://huggingface.co/nectec/Pathumma-asr-streaming-th-0.6b',
      license: 'NVIDIA Open Model License',
    },
  },
  {
    engine: 'ctc',
    id: `${HF_OWNER}/visai-openspeech-ctc-web`,
    name: 'VISAI OpenSpeech Streaming',
    description: 'โมเดล CTC ภาษาไทย (337M) จาก VISAI AI รันบน CPU (WASM)',
    cer: 18.7,
    sizeMB: { wasm: 170, webgpu: 170 },
    runtimeHint: 'cpu-only',
    onnx: 'onnx/encoder_ctc_q4.onnx',
    vocab: 'vocab.json',
    credit: {
      name: 'VISAI AI',
      url: 'https://huggingface.co/VISAI-AI/visai-openspeech-streaming-flash-preview',
      license: 'CC BY-SA 4.0',
    },
  },
]

export const DEFAULT_VOICE_MODEL_ID = (VOICE_MODELS.find((m) => m.recommended) ?? VOICE_MODELS[0]).id

/**
 * In Potato mode, Voice-to-Text keeps only Paxa PoopeyASR (57 MB, 50M): the sole model among the 4
 * with true stateful chunk streaming small enough to keep up with live speech on weak CPUs.
 */
export const POTATO_VOICE_MODELS: SttModel[] = VOICE_MODELS.filter((m) => m.engine === 'paxa')

/** Deduplicated list of every model id across both File and Voice modes (for worker cache checks). */
export const ALL_MODEL_IDS: string[] = [...new Set([...STT_MODELS, ...VOICE_MODELS].map((m) => m.id))]

export function findModel(id: string, mode?: 'file' | 'voice'): SttModel | undefined {
  if (mode === 'voice') return VOICE_MODELS.find((m) => m.id === id)
  if (mode === 'file') return STT_MODELS.find((m) => m.id === id)
  return STT_MODELS.find((m) => m.id === id) ?? VOICE_MODELS.find((m) => m.id === id)
}

/**
 * Real term boosting only exists in the RNN-T and Paxa decoders. Whisper can only take terms as a text
 * prompt, and the Thai fine-tunes were never trained with one: on real lectures a preset-sized prompt
 * made OpenThai return nothing or loop on the terms ("EPS EPS…"), and even 15 terms dropped speech.
 */
export const supportsBoost = (m: SttModel): boolean => m.engine === 'rnnt' || m.engine === 'paxa'

export const TASK = 'automatic-speech-recognition'
