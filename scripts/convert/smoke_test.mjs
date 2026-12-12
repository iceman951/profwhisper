// Transcribe a 16 kHz mono float32 raw file with the converted ONNX model, the same way the app does.
// Usage: node smoke_test.mjs <models-root> <model-name> <audio.f32> [dtype=q4] [language=th]
import { readFileSync } from 'node:fs'
import { env, pipeline } from '@huggingface/transformers'

const [root, name, audioPath, dtype = 'q4', language = 'th'] = process.argv.slice(2)
env.allowRemoteModels = false
env.localModelPath = root

const buf = readFileSync(audioPath)
const audio = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4)

const t0 = performance.now()
const asr = await pipeline('automatic-speech-recognition', name, {
  device: 'cpu',
  dtype: { encoder_model: dtype, decoder_model_merged: dtype },
})
const t1 = performance.now()
const out = await asr(audio, { language, task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 })
const t2 = performance.now()

console.log(JSON.stringify({ dtype, loadMs: Math.round(t1 - t0), inferMs: Math.round(t2 - t1), audioS: audio.length / 16000, text: out.text, chunks: out.chunks }, null, 2))
if (!out.text?.trim()) {
  console.error('Empty transcript')
  process.exit(1)
}
