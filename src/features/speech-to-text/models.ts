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

interface BaseModel {
  /** Hugging Face repo id; also the model's key in the app. */
  id: string
  name: string
  description: string
  /** Download size in MB per backend. */
  sizeMB: Record<Backend, number>
  /** Shown as a "แนะนำ" badge. */
  recommended?: boolean
  /** Weighted CER (%) on the Thai ASR Leaderboard (thai-asr-leaderboard.visai.ai, offline, Isan ignored). */
  cer: number
  /** Original authors, for the credit line (required by CC BY-SA and friends). */
  credit: { name: string; url: string; license: string }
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

export const STT_MODELS: SttModel[] = [
  {
    engine: 'ctc',
    id: `${HF_OWNER}/visai-openspeech-ctc-web`,
    name: 'VISAI OpenSpeech',
    description: 'โมเดลไทย 337M เล็ก เร็วมาก และแม่น เหมาะเป็นตัวเริ่มต้น',
    cer: 15.5,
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
    description: 'Whisper large-v3-turbo ฝึกภาษาไทย (809M) แม่นที่สุด แต่ไฟล์ใหญ่และช้าบน CPU ควรใช้กับ WebGPU',
    cer: 14.0,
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
    description: 'FastConformer-RNNT ไทย/อังกฤษ (618M) ต่อยอดจาก Pathumma แม่นอันดับสอง และเร็ว',
    cer: 14.8,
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
    description: 'จิ๋วแต่แม่น (50M) ไฟล์ 57MB เร็วมากแม้ใช้ CPU มีเวลาของทุกคำ',
    cer: 16.2,
    sizeMB: { wasm: 57, webgpu: 57 },
    credit: { name: 'Paxa PoopeyASR by Paxa Labs', url: 'https://paxalabs.com/models/paxa-poopeyasr', license: 'CC BY-SA 4.0' },
  },
  {
    engine: 'rnnt',
    id: `${HF_OWNER}/pathumma-asr-rnnt-0.6b-web`,
    name: 'Pathumma ASR RNNT 0.6B',
    description: 'โมเดลไทย/อังกฤษจาก NECTEC (600M) ทนเสียงรบกวน เร็วแม้ใช้ CPU',
    cer: 16.6,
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
    description: 'รุ่นเล็กของ Pathumma (114M) โหลดไวกว่ามาก',
    cer: 19.1,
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
    description: 'เล็กที่สุด (33M) สำหรับเครื่องสเปกต่ำ โหลดเร็วมาก',
    cer: 20.6,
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
    id: `${HF_OWNER}/typhoon-whisper-turbo-ONNX`,
    name: 'Typhoon Whisper Turbo',
    description: 'Whisper large-v3-turbo ฝึกภาษาไทยโดย SCB 10X (809M) ใส่เว้นวรรคอ่านง่าย ควรใช้กับ WebGPU',
    cer: 22.2,
    sizeMB: { wasm: 800, webgpu: 800 },
    dtype: { wasm: Q4, webgpu: Q4 },
    credit: { name: 'Typhoon (SCB 10X)', url: 'https://huggingface.co/typhoon-ai/typhoon-whisper-turbo', license: 'MIT' },
  },
  {
    engine: 'whisper',
    id: `${HF_OWNER}/lomasub-open-ONNX`,
    name: 'Lomasub-open',
    description: 'Whisper small ฝึกภาษาไทย (166M) เด่นเรื่องเสียงจากทีวีและวิดีโอ',
    cer: 22.6,
    sizeMB: { wasm: 280, webgpu: 280 },
    dtype: { wasm: Q4, webgpu: Q4 },
    credit: { name: 'Loma Sub', url: 'https://huggingface.co/lomasub/lomasub-open', license: 'Apache-2.0' },
  },
]

/** Shown first with the "แนะนำ" badge, and loaded on start once it has been downloaded. */
export const DEFAULT_MODEL_ID = STT_MODELS[0].id

export const findModel = (id: string): SttModel | undefined => STT_MODELS.find((m) => m.id === id)

export const supportsBoost = (m: SttModel): boolean => m.engine !== 'ctc'

export const TASK = 'automatic-speech-recognition'
