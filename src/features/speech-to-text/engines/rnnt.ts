/**
 * Runtime for transducer models (RNN-T and TDT) exported by scripts/convert/nemo_to_web.py (Pathumma, Pruksa,
 * OpenThai Edge ...): three ONNX graphs (encoder, decoder, joiner) and greedy decoding here.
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
  /** TDT only: frames to skip for each duration logit (the joiner's last `durations.length` outputs). */
  durations?: number[]
}

export interface RnntSessions {
  encoder: SessionLike
  decoder: SessionLike
  joiner: SessionLike
}

export interface TrieNode {
  children: Map<number, TrieNode>
}

const SR = 16_000
const SEGMENT_GAP_S = 0.8
const BYTE_PIECE = /^<0x([0-9A-Fa-f]{2})>$/

export function detokenize(ids: number[], vocab: RnntVocab): string {
  const bytes: number[] = []
  const enc = new TextEncoder()
  for (const id of ids) {
    const piece = vocab.pieces[id]
    if (piece === undefined || (/^<.*>$/.test(piece) && !BYTE_PIECE.test(piece))) continue
    const m = BYTE_PIECE.exec(piece)
    if (m) bytes.push(parseInt(m[1], 16))
    else for (const b of enc.encode(piece.replaceAll('▁', ' '))) bytes.push(b)
  }
  return new TextDecoder().decode(new Uint8Array(bytes)).trim()
}

function tokenizeTerm(text: string, pieceToId: Map<string, number>): number[] {
  const ids: number[] = []
  const enc = new TextEncoder()
  let i = 0
  while (i < text.length) {
    let matchedId = -1
    let matchedLen = 0
    const maxLen = Math.min(24, text.length - i)
    for (let len = maxLen; len >= 1; len--) {
      const id = pieceToId.get(text.slice(i, i + len))
      if (id !== undefined) {
        matchedId = id
        matchedLen = len
        break
      }
    }
    if (matchedId >= 0) {
      ids.push(matchedId)
      i += matchedLen
    } else {
      const cp = text.codePointAt(i)!
      const ch = String.fromCodePoint(cp)
      for (const b of enc.encode(ch)) {
        const hex = `<0x${b.toString(16).toUpperCase().padStart(2, '0')}>`
        const id = pieceToId.get(hex)
        if (id !== undefined) ids.push(id)
      }
      i += ch.length
    }
  }
  return ids
}

function insertTrie(root: TrieNode, ids: number[]) {
  let cur = root
  for (const id of ids) {
    let next = cur.children.get(id)
    if (!next) {
      next = { children: new Map() }
      cur.children.set(id, next)
    }
    cur = next
  }
}

export function buildBoostTrie(terms: string[] | undefined, vocab: RnntVocab): TrieNode | null {
  if (!terms?.length) return null
  const pieceToId = new Map<string, number>()
  for (let id = 0; id < vocab.pieces.length; id++) {
    const piece = vocab.pieces[id]
    if (!piece || (/^<.*>$/.test(piece) && !BYTE_PIECE.test(piece))) continue
    if (!pieceToId.has(piece)) pieceToId.set(piece, id)
  }
  const root: TrieNode = { children: new Map() }
  for (const raw of terms) {
    const clean = raw.trim()
    if (!clean) continue
    const sp = clean.replace(/\s+/g, '▁')
    const withSpace = sp.startsWith('▁') ? sp : `▁${sp}`
    const withoutSpace = sp.replace(/^▁+/, '')
    const idsWithSpace = tokenizeTerm(withSpace, pieceToId)
    if (idsWithSpace.length) insertTrie(root, idsWithSpace)
    if (withoutSpace && withoutSpace !== withSpace) {
      const idsNoSpace = tokenizeTerm(withoutSpace, pieceToId)
      if (idsNoSpace.length) insertTrie(root, idsNoSpace)
    }
  }
  return root.children.size > 0 ? root : null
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
  boostTrie?: TrieNode | null,
  padToSamples?: number,
): Promise<{ id: number; frame: number }[]> {
  let input = samples
  if (padToSamples && padToSamples > samples.length) {
    input = new Float32Array(padToSamples)
    input.set(samples, 0)
  }
  const enc = await s.encoder.run({
    audio: new ort.Tensor('float32', input, [1, input.length]),
    audio_lens: new ort.Tensor('int64', BigInt64Array.from([BigInt(samples.length)]), [1]),
  })
  const frames = Math.min(Number((enc.enc_lens.data as ArrayLike<number | bigint>)[0]), enc.enc.dims[1])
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
  const durations = vocab.durations ?? []
  const D = durations.length

  let active: TrieNode[] = boostTrie ? [boostTrie] : []
  const saved: [number, number][] = []
  const bestDelta = new Map<number, number>()

  // RNN-T is the TDT loop with "skip 0 frames after a token, 1 after blank".
  let t = 0
  while (t < frames) {
    let symbols = 0
    let again = true
    while (again && symbols < vocab.maxSymbols && t < frames) {
      const encT = new ort.Tensor('float32', encData.subarray(t * J, (t + 1) * J), [1, J])
      const { logits } = await s.joiner.run({ enc: encT, dec: pred.dec })
      const l = logits.data as Float32Array
      const tokenLogits = D ? l.subarray(0, l.length - D) : l

      if (boostTrie) {
        let maxLogit = -Infinity
        for (let i = 0; i < tokenLogits.length; i++) if (tokenLogits[i] > maxLogit) maxLogit = tokenLogits[i]
        const blankLogit = tokenLogits[vocab.blank]
        bestDelta.clear()
        for (let a = 0; a < active.length; a++) {
          const node = active[a]
          const isRoot = node === boostTrie
          for (const id of node.children.keys()) {
            if (id >= tokenLogits.length || id === vocab.blank) continue
            const v = tokenLogits[id]
            if (isRoot) {
              if (v > blankLogit - 2.0 && v > maxLogit - 2.0) {
                const prev = bestDelta.get(id) ?? 0
                if (1.2 > prev) bestDelta.set(id, 1.2)
              }
            } else if (v > maxLogit - 3.5) {
              const prev = bestDelta.get(id) ?? 0
              if (2.2 > prev) bestDelta.set(id, 2.2)
            }
          }
        }
        for (const [id, delta] of bestDelta) {
          saved.push([id, tokenLogits[id]])
          tokenLogits[id] += delta
        }
      }

      const k = argmax(tokenLogits)

      if (saved.length) {
        for (let i = 0; i < saved.length; i++) tokenLogits[saved[i][0]] = saved[i][1]
        saved.length = 0
      }

      let skip = D ? durations[argmax(l.subarray(l.length - D))] : k === vocab.blank ? 1 : 0
      if (k !== vocab.blank) {
        tokens.push({ id: k, frame: t })
        h = pred.h_out
        c = pred.c_out
        pred = await step(k, h, c)
        if (boostTrie) {
          const nextActive: TrieNode[] = [boostTrie]
          for (let a = 0; a < active.length; a++) {
            const child = active[a].children.get(k)
            if (child && !nextActive.includes(child)) nextActive.push(child)
          }
          active = nextActive
        }
      } else if (skip === 0) {
        skip = 1
      }
      symbols++
      t += skip
      again = skip === 0
    }
    if (again && symbols >= vocab.maxSymbols) t++
  }
  return tokens
}

export function toSegments(tokens: { id: number; frame: number }[], offset: number, vocab: RnntVocab): CtcSegment[] {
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
  boost?: string[],
): Promise<CtcSegment[]> {
  const boostTrie = buildBoostTrie(boost, vocab)
  const wins = windows(audio)
  const all: CtcSegment[] = []
  for (let i = 0; i < wins.length; i++) {
    const [a, b] = wins[i]
    const tokens = await decodeWindow(ort, s, vocab, audio.slice(a, b), boostTrie)
    all.push(...toSegments(tokens, a / SR, vocab))
    onWindow?.(i + 1, wins.length, all)
  }
  return all
}
