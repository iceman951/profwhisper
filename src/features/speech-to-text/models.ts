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

export type SttModel = WhisperModel | CtcModel | RnntModel
/** Models run directly on onnxruntime-web (not transformers.js). */
export type OnnxModel = CtcModel | RnntModel

/** Every file an ONNX model needs, vocab first. */
export const onnxFiles = (m: OnnxModel): string[] =>
  m.engine === 'ctc' ? [m.vocab, m.onnx] : [m.vocab, m.encoder, m.decoder, m.joiner]

/**
 * Whisper precision per backend (tiny/base).
 * - WASM (CPU): 8-bit quantized = smallest download, fast on CPU.
 * - WebGPU: fp32 encoder + 4-bit decoder. Benchmarked on whisper-base (60 s English clip):
 *   fp32+q4 3.6 s, fp16+fp16 3.4 s (but bigger and needs shader-f16), fp32+q8 9.9 s, q8+q8 15.4 s.
 */
const WHISPER_SMALL_DTYPES: Record<Backend, Record<string, DataType>> = {
  wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' },
  webgpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
}

/** Big models: 4-bit weights everywhere (runs on WebGPU and WASM, ~4x smaller than fp32). */
const Q4: Record<string, DataType> = { encoder_model: 'q4', decoder_model_merged: 'q4' }

export const STT_MODELS: SttModel[] = [
  {
    engine: 'ctc',
    id: `${HF_OWNER}/visai-openspeech-ctc-web`,
    name: 'VISAI OpenSpeech',
    description: 'โมเดลไทยโดยเฉพาะ (337M) เร็วมากเพราะถอดแบบ CTC ไม่ต้องเดาทีละคำ',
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
    id: 'onnx-community/whisper-tiny',
    name: 'Whisper Tiny',
    description: 'เล็กและเร็วที่สุด เหมาะกับภาษาอังกฤษเสียงชัด ๆ (ภาษาไทยยังไม่ค่อยแม่น)',
    sizeMB: { wasm: 44, webgpu: 122 },
    dtype: WHISPER_SMALL_DTYPES,
    credit: { name: 'OpenAI Whisper', url: 'https://huggingface.co/openai/whisper-tiny', license: 'Apache-2.0' },
  },
  {
    engine: 'whisper',
    id: 'onnx-community/whisper-base',
    name: 'Whisper Base',
    description: 'แม่นกว่า Tiny ชัดเจน ภาษาไทยพออ่านได้',
    sizeMB: { wasm: 80, webgpu: 209 },
    dtype: WHISPER_SMALL_DTYPES,
    credit: { name: 'OpenAI Whisper', url: 'https://huggingface.co/openai/whisper-base', license: 'Apache-2.0' },
  },
  {
    engine: 'rnnt',
    id: `${HF_OWNER}/pathumma-asr-0.6b-web`,
    name: 'Pathumma ASR',
    description: 'โมเดลไทยจาก NECTEC (600M) แบบ RNN-T เร็วมาก แม้ใช้ CPU และไม่หลอนคำซ้ำแบบ Whisper',
    sizeMB: { wasm: 465, webgpu: 465 },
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
    engine: 'whisper',
    id: `${HF_OWNER}/typhoon-whisper-turbo-ONNX`,
    name: 'Typhoon Whisper Turbo',
    description: 'Whisper large-v3-turbo ที่ฝึกภาษาไทยโดย SCB 10X (809M) แม่นใกล้ OpenThai ใส่เว้นวรรคอ่านง่าย ควรใช้กับ WebGPU',
    sizeMB: { wasm: 800, webgpu: 800 },
    dtype: { wasm: Q4, webgpu: Q4 },
    credit: {
      name: 'Typhoon (SCB 10X)',
      url: 'https://huggingface.co/typhoon-ai/typhoon-whisper-turbo',
      license: 'MIT',
    },
  },
  {
    engine: 'whisper',
    id: `${HF_OWNER}/OpenThai2.1-ASR-Offline-ONNX`,
    name: 'OpenThai2.1 ASR',
    description: 'Whisper large-v3-turbo ที่ฝึกภาษาไทยเพิ่ม (809M) แม่นที่สุด แต่ไฟล์ใหญ่ ควรใช้กับ WebGPU',
    sizeMB: { wasm: 800, webgpu: 800 },
    dtype: { wasm: Q4, webgpu: Q4 },
    credit: {
      name: 'iApp Technology (OpenThai)',
      url: 'https://huggingface.co/iapp/OpenThai2.1-ASR-Offline-20261212',
      license: 'OpenThai Community License 1.1',
    },
  },
]

/** Shown first with the "แนะนำ" badge, and loaded on start once it has been downloaded. */
export const DEFAULT_MODEL_ID = STT_MODELS[0].id

export const findModel = (id: string): SttModel | undefined => STT_MODELS.find((m) => m.id === id)

export const TASK = 'automatic-speech-recognition'
