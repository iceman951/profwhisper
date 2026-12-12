import type { Backend } from '$shared/device'

/**
 * Speech-to-text models the user can pick.
 * Keep this list short on purpose: add a model = add one entry here.
 *
 * Files are ONNX exports hosted on Hugging Face (onnx-community/*), downloaded straight
 * from the Hub by the browser and cached in Cache Storage, so they never touch our hosting
 * (Cloudflare Pages caps files at 25 MB).
 */
export interface SttModel {
  id: string
  name: string
  description: string
  /** Download size in MB per backend (measured Dec 2026, incl. tokenizer/config files). */
  sizeMB: Record<Backend, number>
  /** Shown as a "แนะนำ" badge. */
  recommended?: boolean
}

/**
 * Precision per backend.
 * - WASM (CPU): 8-bit quantized = smallest download, fast on CPU.
 * - WebGPU: fp32 encoder + 4-bit decoder. Benchmarked on whisper-base (60 s English clip):
 *   fp32+q4 3.6 s, fp16+fp16 3.4 s (but bigger and needs shader-f16), fp32+q8 9.9 s, q8+q8 15.4 s.
 */
export const DTYPES = {
  wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' },
  webgpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
} as const satisfies Record<Backend, Record<string, string>>

export const STT_MODELS: SttModel[] = [
  {
    id: 'onnx-community/whisper-tiny',
    name: 'Whisper Tiny',
    description: 'เล็กและเร็วที่สุด เหมาะกับภาษาอังกฤษเสียงชัด ๆ (ภาษาไทยยังไม่ค่อยแม่น)',
    sizeMB: { wasm: 44, webgpu: 122 },
  },
  {
    id: 'onnx-community/whisper-base',
    name: 'Whisper Base',
    description: 'แม่นกว่า Tiny ชัดเจน แนะนำสำหรับภาษาไทย',
    sizeMB: { wasm: 80, webgpu: 209 },
    recommended: true,
  },
]

export const TASK = 'automatic-speech-recognition'
