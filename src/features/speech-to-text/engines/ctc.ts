/**
 * Runtime for CTC speech models exported as one ONNX graph: raw 16 kHz audio in, per-frame argmax token ids out
 * (the mel front end and the argmax live inside the graph). Used for VISAI OpenSpeech (Flash / CTC mode).
 *
 * Self-contained on purpose (no imports, only erasable TypeScript): CI runs this exact file with
 * `node --experimental-strip-types` against onnxruntime-node to check it matches the reference Python runtime.
 */

export interface CtcVocab {
  /** SentencePiece piece for every id ("▁word", "<0xE0>", "<|th|>" ...). */
  pieces: string[]
  /** Ids below this that are >= 512 are timestamp tokens (dropped). */
  text0: number
  blank: number
  /** Seconds per encoder frame (hop 10 ms x subsampling 8 = 0.08). */
  frameSeconds: number
}

export interface CtcSegment {
  start: number
  end: number
  text: string
}

/** The slice of onnxruntime-web / onnxruntime-node this file needs. */
export interface OrtLike {
  Tensor: new (type: string, data: Float32Array | BigInt64Array, dims: number[]) => unknown
}
export interface SessionLike {
  run(feeds: Record<string, unknown>): Promise<Record<string, { data: unknown; dims: readonly number[] }>>
}

const SR = 16_000
const MAX_WINDOW_S = 30
const MIN_WINDOW_S = 20
/** A silence longer than this between tokens starts a new subtitle segment. */
const SEGMENT_GAP_S = 0.8

// ---------------------------------------------------------------- windowing (cut long audio at pauses)

/** Energy in dB of each 10 ms frame. */
function frameDb(x: Float32Array, hop: number): Float32Array {
  const n = Math.floor(x.length / hop)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let e = 0
    for (let j = i * hop; j < (i + 1) * hop; j++) e += x[j] * x[j]
    out[i] = 10 * Math.log10(e / hop + 1e-10)
  }
  return out
}

/**
 * Frame index inside `seg` at the centre of its longest quiet run (frames at or below the 20th percentile,
 * at least 200 ms), else at the quietest 100 ms. Same rule as the VISAI server's audio.py.
 */
function cutOffset(seg: Float32Array, minRunFrames = 20): number {
  if (seg.length === 0) return 0
  const sorted = Float32Array.from(seg).sort()
  const thr = sorted[Math.min(sorted.length - 1, Math.floor(0.2 * (sorted.length - 1)))]
  let bestLen = 0
  let bestMid = -1
  let run = 0
  for (let i = 0; i < seg.length; i++) {
    run = seg[i] <= thr ? run + 1 : 0
    if (run > bestLen) {
      bestLen = run
      bestMid = i - Math.floor(run / 2)
    }
  }
  if (bestMid >= 0 && bestLen >= minRunFrames) return bestMid
  // Fallback: quietest 100 ms (moving average over 10 frames).
  let best = 0
  let bestVal = Infinity
  for (let i = 0; i < seg.length; i++) {
    let s = 0
    let c = 0
    for (let j = Math.max(0, i - 5); j < Math.min(seg.length, i + 5); j++) {
      s += seg[j]
      c++
    }
    if (s / c < bestVal) {
      bestVal = s / c
      best = i
    }
  }
  return best
}

/** [start, end) sample ranges covering the audio, each at most 30 s, cut at pauses between 20 and 30 s. */
export function windows(audio: Float32Array): [number, number][] {
  const hop = SR / 100
  const out: [number, number][] = []
  let start = 0
  while (audio.length - start > MAX_WINDOW_S * SR) {
    const lo = start + MIN_WINDOW_S * SR
    const hi = start + MAX_WINDOW_S * SR
    const db = frameDb(audio.subarray(lo, hi), hop)
    const end = lo + cutOffset(db) * hop
    out.push([start, end])
    start = end
  }
  if (audio.length > start) out.push([start, audio.length])
  return out
}

// ---------------------------------------------------------------- decoding

/** Collapse repeats and drop blanks; keeps the frame where each token starts. */
export function ctcCollapse(ids: ArrayLike<number | bigint>, frames: number, blank: number): { id: number; frame: number }[] {
  const out: { id: number; frame: number }[] = []
  let prev = -1
  for (let t = 0; t < frames; t++) {
    const id = Number(ids[t])
    if (id !== prev && id !== blank) out.push({ id, frame: t })
    prev = id
  }
  return out
}

const BYTE_PIECE = /^<0x([0-9A-Fa-f]{2})>$/

/** SentencePiece decoding with byte fallback; drops special and timestamp ids (the model's own rule). */
export function detokenize(ids: number[], vocab: CtcVocab): string {
  const bytes: number[] = []
  const enc = new TextEncoder()
  for (const id of ids) {
    if (id < 256 || (id >= 512 && id < vocab.text0)) continue
    const piece = vocab.pieces[id]
    if (piece === undefined) continue
    const m = BYTE_PIECE.exec(piece)
    if (m) bytes.push(parseInt(m[1], 16))
    else for (const b of enc.encode(piece.replaceAll('▁', ' '))) bytes.push(b)
  }
  return new TextDecoder().decode(new Uint8Array(bytes)).replace(/^ /, '')
}

/** Group tokens into subtitle segments, splitting at long gaps. */
function toSegments(tokens: { id: number; frame: number }[], offset: number, vocab: CtcVocab): CtcSegment[] {
  const segs: CtcSegment[] = []
  let cur: { id: number; frame: number }[] = []
  const flush = () => {
    if (cur.length === 0) return
    const text = detokenize(cur.map((t) => t.id), vocab).trim()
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
    if (last && (t.frame - last.frame) * vocab.frameSeconds > SEGMENT_GAP_S) flush()
    cur.push(t)
  }
  flush()
  return segs
}

/** Transcribe one window (<= 30 s). */
export async function transcribeWindow(
  ort: OrtLike,
  session: SessionLike,
  vocab: CtcVocab,
  samples: Float32Array,
  offsetSeconds: number,
): Promise<CtcSegment[]> {
  const out = await session.run({
    audio: new ort.Tensor('float32', samples, [1, samples.length]),
    audio_lens: new ort.Tensor('int64', BigInt64Array.from([BigInt(samples.length)]), [1]),
  })
  const frames = Number((out.enc_lens.data as ArrayLike<number | bigint>)[0])
  const ids = out.ctc_ids.data as ArrayLike<number | bigint>
  return toSegments(ctcCollapse(ids, frames, vocab.blank), offsetSeconds, vocab)
}

/** Transcribe audio of any length. `onWindow` reports progress after each window. */
export async function transcribe(
  ort: OrtLike,
  session: SessionLike,
  vocab: CtcVocab,
  audio: Float32Array,
  onWindow?: (done: number, total: number, segments: CtcSegment[]) => void,
): Promise<CtcSegment[]> {
  const wins = windows(audio)
  const all: CtcSegment[] = []
  for (let i = 0; i < wins.length; i++) {
    const [a, b] = wins[i]
    all.push(...(await transcribeWindow(ort, session, vocab, audio.slice(a, b), a / SR)))
    onWindow?.(i + 1, wins.length, all)
  }
  return all
}
