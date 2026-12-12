// Run the app's CTC engine (src/features/speech-to-text/engines/ctc.ts) with onnxruntime-node, and report CER.
// Usage: node --experimental-strip-types test_ctc.mts <out-dir> <onnx-file> <audio.f32> [reference text]
import { readFileSync } from 'node:fs'
import * as ort from 'onnxruntime-node'
import { transcribe, type CtcVocab } from '../../src/features/speech-to-text/engines/ctc.ts'

const [dir, file, audioPath, ref] = process.argv.slice(2)
const vocab: CtcVocab = JSON.parse(readFileSync(`${dir}/vocab.json`, 'utf8'))
const buf = readFileSync(audioPath)
const audio = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4)

const t0 = performance.now()
const session = await ort.InferenceSession.create(`${dir}/onnx/${file}`)
const t1 = performance.now()
const segs = await transcribe(ort, session, vocab, audio)
const t2 = performance.now()
const text = segs.map((s) => s.text).join(' ')

/** Character error rate, ignoring spaces (Thai has no word spaces). */
function cer(hyp: string, refText: string): number {
  const a = [...hyp.replace(/\s+/g, '')]
  const b = [...refText.replace(/\s+/g, '')]
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return b.length ? prev[b.length] / b.length : 0
}

console.log(JSON.stringify({ file, loadMs: Math.round(t1 - t0), inferMs: Math.round(t2 - t1), audioS: audio.length / 16000, text, cer: ref ? +cer(text, ref).toFixed(4) : undefined, segments: segs }, null, 2))
if (!text.trim()) process.exit(1)
