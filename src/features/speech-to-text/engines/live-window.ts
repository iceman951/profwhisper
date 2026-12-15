/**
 * Model-driven rolling window wrapper for stateless FastConformer CTC & RNN-T models.
 * Continuously buffers microphone audio without a hard RMS gate (so quiet condenser mics work),
 * decodes single-flight drafts as audio arrives, and commits segments when the model's own
 * timestamps or trailing energy drop show a pause, or when a long utterance reaches a quiet cut.
 */
import type { Backend } from '$shared/device'
import { SAMPLE_RATE } from '../audio'
import { quietCut } from '../long-audio'
import type { Segment } from '../protocol'
import type { LiveStream, LiveStreamUpdate } from './types'

const PRE_ROLL_SAMPLES = Math.round(0.35 * SAMPLE_RATE)
const MIN_DRAFT_SAMPLES = Math.round(0.6 * SAMPLE_RATE)
const MIN_NEW_SAMPLES = Math.round(0.25 * SAMPLE_RATE)
const TRAILING_PAUSE_S = 0.7
const TAIL_SILENCE_SAMPLES = Math.round(0.7 * SAMPLE_RATE)
const PAUSE_PAD_S = 0.2
const EMPTY_TRIM_SAMPLES = Math.round(2.0 * SAMPLE_RATE)
const EMPTY_KEEP_SAMPLES = Math.round(0.6 * SAMPLE_RATE)
const MAX_WINDOW_SAMPLES = 10 * SAMPLE_RATE
const CUT_FROM_SAMPLES = Math.round(6.5 * SAMPLE_RATE)
const SILENCE_PEAK = 1e-4

function concatSamples(a: Float32Array, b: Float32Array): Float32Array {
  if (a.length === 0) return b
  if (b.length === 0) return a
  const out = new Float32Array(a.length + b.length)
  out.set(a, 0)
  out.set(b, a.length)
  return out
}

function joinSegmentTexts(segments: Segment[]): string {
  return segments
    .map((s) => s.text.trim())
    .filter(Boolean)
    .join(' ')
    .trim()
}

function maxAbs(samples: Float32Array): number {
  let peak = 0
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i]
    if (v > peak) peak = v
    else if (-v > peak) peak = -v
  }
  return peak
}

function rmsRange(samples: Float32Array, start: number, end: number): number {
  const len = end - start
  if (len <= 0) return 0
  let sum = 0
  for (let i = start; i < end; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / len)
}

function peakChunkRms(samples: Float32Array): number {
  const step = Math.round(0.1 * SAMPLE_RATE)
  let peak = 0
  for (let i = 0; i < samples.length; i += step) {
    const rms = rmsRange(samples, i, Math.min(i + step, samples.length))
    if (rms > peak) peak = rms
  }
  return peak
}

function tailRms(samples: Float32Array, tailSamples: number): number {
  const start = Math.max(0, samples.length - tailSamples)
  return rmsRange(samples, start, samples.length)
}

export function createWindowedStream(opts: {
  decode: (samples: Float32Array, offsetSeconds: number) => Promise<Segment[]>
  device: Backend
  draftIntervalMs: number
  onUpdate: (update: LiveStreamUpdate) => void
  onError?: (err: unknown) => void
}): LiveStream {
  const { decode, device, draftIntervalMs, onUpdate, onError } = opts

  let closed = false
  let windowBuf = new Float32Array(0)
  let windowStartSample = 0
  let totalSamples = 0
  let lastDecodedTotal = 0

  let committedSegments: Segment[] = []
  let committedText = ''

  let lastDraftAt = 0
  let nextCooldownMs = 0
  let lastDraftSnapLen = 0
  let lastDraftSegments: Segment[] | null = null
  let lastDraftText = ''

  let activePump: Promise<void> | null = null
  let draftTimer: ReturnType<typeof setTimeout> | null = null
  let streamError: unknown = null

  const clearTimer = () => {
    if (draftTimer !== null) {
      clearTimeout(draftTimer)
      draftTimer = null
    }
  }

  const clearDraft = () => {
    lastDraftSnapLen = 0
    lastDraftSegments = null
    lastDraftText = ''
  }

  const schedulePump = (): Promise<void> => {
    if (activePump) return activePump
    clearTimer()
    activePump = (async () => {
      try {
        while (!closed) {
          if (windowBuf.length >= MAX_WINDOW_SAMPLES) {
            const cut = quietCut(windowBuf, Math.min(CUT_FROM_SAMPLES, windowBuf.length))
            const slice = windowBuf.slice(0, cut)
            const offset = windowStartSample / SAMPLE_RATE
            windowBuf = windowBuf.slice(cut)
            windowStartSample += cut
            lastDecodedTotal = windowStartSample

            const prevDraft = lastDraftText
            clearDraft()

            if (slice.length > 0 && maxAbs(slice) >= SILENCE_PEAK) {
              const segs = await decode(slice, offset)
              if (closed) return
              if (segs.length > 0) {
                committedSegments.push(...segs)
                committedText = joinSegmentTexts(committedSegments)
              }
              onUpdate({
                text: committedText,
                segments: committedSegments.slice(),
                draft: '',
                device,
              })
            } else if (prevDraft) {
              onUpdate({
                text: committedText,
                segments: committedSegments.slice(),
                draft: '',
                device,
              })
            }
            continue
          }

          if (windowBuf.length >= MIN_DRAFT_SAMPLES && totalSamples - lastDecodedTotal >= MIN_NEW_SAMPLES) {
            const elapsed = performance.now() - lastDraftAt
            if (elapsed < nextCooldownMs) {
              const wait = Math.max(20, Math.ceil(nextCooldownMs - elapsed))
              draftTimer = setTimeout(() => {
                draftTimer = null
                void schedulePump()
              }, wait)
              break
            }

            const snap = windowBuf.slice()
            const offset = windowStartSample / SAMPLE_RATE
            const snapLen = snap.length
            const snapTotal = totalSamples
            lastDecodedTotal = snapTotal

            if (maxAbs(snap) < SILENCE_PEAK) {
              lastDraftAt = performance.now()
              nextCooldownMs = draftIntervalMs
              if (snapLen >= EMPTY_TRIM_SAMPLES) {
                const trim = snapLen - EMPTY_KEEP_SAMPLES
                windowBuf = windowBuf.slice(trim)
                windowStartSample += trim
                const prevDraft = lastDraftText
                clearDraft()
                if (prevDraft) {
                  onUpdate({
                    text: committedText,
                    segments: committedSegments.slice(),
                    draft: '',
                    device,
                  })
                }
              }
              continue
            }

            const startedAt = performance.now()
            const segs = await decode(snap, offset)
            if (closed) return
            const decodeMs = performance.now() - startedAt
            lastDraftAt = performance.now()
            nextCooldownMs =
              device === 'wasm'
                ? Math.max(250, draftIntervalMs - decodeMs)
                : Math.max(50, draftIntervalMs - decodeMs)

            const snapEndSec = offset + snapLen / SAMPLE_RATE
            const lastSeg = segs[segs.length - 1]
            const lastEnd = lastSeg ? (lastSeg.end ?? snapEndSec) : snapEndSec
            const peak = peakChunkRms(snap)
            const tail = tailRms(snap, TAIL_SILENCE_SAMPLES)
            const quietTail = snapLen >= Math.round(1.4 * SAMPLE_RATE) && peak > 0.002 && tail < peak * 0.18

            if (segs.length > 0 && (snapEndSec - lastEnd >= TRAILING_PAUSE_S || quietTail)) {
              committedSegments.push(...segs)
              committedText = joinSegmentTexts(committedSegments)
              const trim = Math.min(
                snapLen,
                Math.max(Math.round((lastEnd + PAUSE_PAD_S - offset) * SAMPLE_RATE), snapLen - PRE_ROLL_SAMPLES),
              )
              windowBuf = windowBuf.slice(trim)
              windowStartSample += trim
              clearDraft()
              onUpdate({
                text: committedText,
                segments: committedSegments.slice(),
                draft: '',
                device,
              })
            } else if (segs.length === 0 && snapLen >= EMPTY_TRIM_SAMPLES) {
              const trim = snapLen - EMPTY_KEEP_SAMPLES
              windowBuf = windowBuf.slice(trim)
              windowStartSample += trim
              const prevDraft = lastDraftText
              clearDraft()
              if (prevDraft) {
                onUpdate({
                  text: committedText,
                  segments: committedSegments.slice(),
                  draft: '',
                  device,
                })
              }
            } else {
              const nextDraft = joinSegmentTexts(segs)
              lastDraftSegments = segs
              lastDraftSnapLen = snapLen
              if (nextDraft !== lastDraftText) {
                lastDraftText = nextDraft
                onUpdate({
                  text: committedText,
                  segments: committedSegments.slice(),
                  draft: nextDraft,
                  device,
                })
              }
            }
            continue
          }

          break
        }
      } catch (err) {
        streamError = err
        closed = true
        clearTimer()
        onError?.(err)
      } finally {
        activePump = null
      }
    })()
    return activePump
  }

  return {
    feed(samples: Float32Array) {
      if (closed || samples.length === 0) return
      windowBuf = concatSamples(windowBuf, samples)
      totalSamples += samples.length
      void schedulePump()
    },

    async finish(): Promise<LiveStreamUpdate> {
      clearTimer()
      if (activePump) await activePump
      if (streamError) throw streamError

      if (!closed && windowBuf.length >= Math.round(0.25 * SAMPLE_RATE) && maxAbs(windowBuf) >= SILENCE_PEAK) {
        const segs =
          windowBuf.length === lastDraftSnapLen && lastDraftSegments !== null
            ? lastDraftSegments
            : await decode(windowBuf.slice(), windowStartSample / SAMPLE_RATE)
        if (segs.length > 0) {
          committedSegments.push(...segs)
          committedText = joinSegmentTexts(committedSegments)
        }
      }

      closed = true
      windowBuf = new Float32Array(0)
      clearDraft()

      return {
        text: committedText,
        segments: committedSegments.slice(),
        draft: '',
        device,
      }
    },

    close() {
      closed = true
      clearTimer()
      windowBuf = new Float32Array(0)
      committedSegments = []
      clearDraft()
    },
  }
}
