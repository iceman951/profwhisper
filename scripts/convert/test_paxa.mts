// Run Paxa PoopeyASR the way the app does (its JS engine, weights from Paxa's server) on a clip, and report CER.
// Usage: node --experimental-strip-types test_paxa.mts <audio.f32> [reference text]
import { readFileSync } from 'node:fs'
import { Engine } from '@paxalabs/poopeyasr/engine'
import { fetchModel } from '@paxalabs/poopeyasr/fetch'

const [audioPath, ref] = process.argv.slice(2)
const buf = readFileSync(audioPath)
const audio = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4)

const t0 = performance.now()
const { config, file } = await fetchModel()
const engine = await Engine.create(config, file, 'cpu')
const t1 = performance.now()
const result = await engine.transcribe(audio)
const t2 = performance.now()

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

console.log(JSON.stringify({ loadMs: Math.round(t1 - t0), inferMs: Math.round(t2 - t1), audioS: audio.length / 16000, text: result.text, cer: ref ? +cer(result.text, ref).toFixed(4) : undefined, words: result.words.slice(0, 8) }, null, 2))
if (!result.text.trim()) process.exit(1)
