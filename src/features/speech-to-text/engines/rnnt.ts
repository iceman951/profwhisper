/**
 * Runtime for RNN-Transducer models exported by scripts/convert/pathumma_to_web.py (Pathumma ASR):
 * three ONNX graphs (encoder, decoder, joiner) and greedy decoding here.
 *
 * Only erasable TypeScript, so CI runs this exact file with `node --experimental-strip-types` on onnxruntime-node.
 */
import { windows, type CtcSegment, type OrtLike, type SessionLike } from './ctc.ts'

export interface RnntVocab {
  /** SentencePiece piece for every id; id `blank` (== pieces.length) is the blank. */
  pieces: string[]
  blank: number
  /** Seconds per encoder frame. */
  frameSeconds: number
  /** Prediction network LSTM shape: state tensors are [predLayers, 1, predHidden]. */
  predLayers: number
  predHidden: number
  /** Most tokens emitted on one encoder frame. */
  maxSymbols: number
}

export interface RnntSessions {
  encoder: SessionLike
  decoder: SessionLike
  joiner: SessionLike
}

const SR = 16_000
const SEGMENT_GAP_S = 0.8
const BYTE_PIECE = /^<0x([0-9A-Fa-f]{2})>$/

export function detokenize(ids: number[], vocab: RnntVocab): string {
  const bytes: number[] = []
  const enc = new TextEncoder()
  for (const id of ids) {
    const piece = vocab.pieces[id]
    if (piece === undefined || /^<.*>$/.test(piece) && !BYTE_PIECE.test(piece)) continue
    const m = BYTE_PIECE.exec(piece)
    if (m) bytes.push(parseInt(m[1], 16))
    else for (const b of enc.encode(piece.replaceAll('▁', ' '))) bytes.push(b)
  }
  return new TextDecoder().decode(new Uint8Array(bytes)).trim()
}

function argmax(x: ArrayLike<number>): number {
  let best = 0
  for (let i = 1; i < x.length; i++) if (x[i] > x[best]) best = i
  return best
}

type Out = { data: unknown; dims: readonly number[] }

/** Greedy RNN-T decoding of one window (<= 30 s). Returns tokens with the encoder frame they were emitted on. */
export async function decodeWindow(
  ort: OrtLike,
  s: RnntSessions,
  vocab: RnntVocab,
  samples: Float32Array,
): Promise<{ id: number; frame: number }[]> {
  const enc = await s.encoder.run({
    audio: new ort.Tensor('float32', samples, [1, samples.length]),
    audio_lens: new ort.Tensor('int64', BigInt64Array.from([BigInt(samples.length)]), [1]),
  })
  const frames = Number((enc.enc_lens.data as ArrayLike<number | bigint>)[0])
  const encData = enc.enc.data as Float32Array
  const J = enc.enc.dims[2]

  const stateDims = [vocab.predLayers, 1, vocab.predHidden]
  const zeros = new Float32Array(vocab.predLayers * vocab.predHidden)
  const step = (token: number, h: unknown, c: unknown) =>
    s.decoder.run({ token: new ort.Tensor('int64', BigInt64Array.from([BigInt(token)]), [1, 1]), h, c })

  let h: unknown = new ort.Tensor('float32', zeros, stateDims)
  let c: unknown = new ort.Tensor('float32', zeros.slice(), stateDims)
  let pred: Record<string, Out> = await step(vocab.blank, h, c)
  const tokens: { id: number; frame: number }[] = []

  for (let t = 0; t < frames; t++) {
    const encT = new ort.Tensor('float32', encData.subarray(t * J, (t + 1) * J), [1, J])
    for (let n = 0; n < vocab.maxSymbols; n++) {
      const { logits } = await s.joiner.run({ enc: encT, dec: pred.dec })
      const k = argmax(logits.data as Float32Array)
      if (k === vocab.blank) break
      tokens.push({ id: k, frame: t })
      h = pred.h_out
      c = pred.c_out
      pred = await step(k, h, c)
    }
  }
  return tokens
}

function toSegments(tokens: { id: number; frame: number }[], offset: number, vocab: RnntVocab): CtcSegment[] {
  const segs: CtcSegment[] = []
  let cur: { id: number; frame: number }[] = []
  const flush = () => {
    const text = detokenize(cur.map((t) => t.id), vocab)
    if (text) {
      segs.push({
        start: offset + cur[0].frame * vocab.frameSeconds,
        end: offset + (cur[cur.length - 1].frame + 1) * vocab.frameSeconds,
        text,
      })
    }
    cur = []
  }
  for (const t of tokens) {
    const last = cur[cur.length - 1]
    // Start a new segment at a long pause, but only on a word boundary so words aren't split.
    if (last && (t.frame - last.frame) * vocab.frameSeconds > SEGMENT_GAP_S && vocab.pieces[t.id]?.startsWith('▁')) flush()
    cur.push(t)
  }
  flush()
  return segs
}

/** Transcribe audio of any length (cut into <= 30 s windows at pauses). */
export async function transcribe(
  ort: OrtLike,
  s: RnntSessions,
  vocab: RnntVocab,
  audio: Float32Array,
  onWindow?: (done: number, total: number, segments: CtcSegment[]) => void,
): Promise<CtcSegment[]> {
  const wins = windows(audio)
  const all: CtcSegment[] = []
  for (let i = 0; i < wins.length; i++) {
    const [a, b] = wins[i]
    const tokens = await decodeWindow(ort, s, vocab, audio.slice(a, b))
    all.push(...toSegments(tokens, a / SR, vocab))
    onWindow?.(i + 1, wins.length, all)
  }
  return all
}
