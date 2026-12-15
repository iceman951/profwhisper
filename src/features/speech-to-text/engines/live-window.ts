/**
 * VAD-gated incremental streaming wrapper for stateless window models (FastConformer CTC & RNN-T).
 * Buffers active speech with a 300 ms pre-roll, periodically decodes a single-flight draft preview,
 * and commits finalized segments at speech pauses (~850 ms) or quiet cuts on long utterances.
 */
import type { Backend } from '$shared/device'
import { SAMPLE_RATE } from '../audio'
import { quietCut } from '../long-audio'
import type { Segment } from '../protocol'
import type { LiveStream, LiveStreamUpdate } from './types'

const PRE_ROLL_SAMPLES = Math.round(0.3 * SAMPLE_RATE)
const MIN_SPEECH_SAMPLES = Math.round(0.35 * SAMPLE_RATE)
const MIN_DRAFT_SAMPLES = Math.round(0.5 * SAMPLE_RATE)
const PAUSE_COMMIT_SAMPLES = Math.round(0.85 * SAMPLE_RATE)
const PAUSE_KEEP_TAIL_SAMPLES = Math.round(0.2 * SAMPLE_RATE)
const MAX_UTTERANCE_SAMPLES = 16 * SAMPLE_RATE
const CUT_FROM_SAMPLES = 12 * SAMPLE_RATE

interface PendingCommit {
  samples: Float32Array
  offsetSeconds: number
  reusableDraft: Segment[] | null
}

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

function rmsOf(samples: Float32Array): number {
  if (samples.length === 0) return 0
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / samples.length)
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
  let totalSamples = 0
  let noiseFloor = 0.008

  let preRoll = new Float32Array(0)
  let inSpeech = false
  let utterance = new Float32Array(0)
  let utteranceStartSample = 0
  let utteranceSpeechSamples = 0
  let silenceSamples = 0

  let committedSegments: Segment[] = []
  let committedText = ''

  let lastDraftAt = 0
  let lastDraftSpeechSamples = 0
  let lastDraftSegments: Segment[] | null = null
  let lastDraftText = ''

  const pendingCommits: PendingCommit[] = []
  let activePump: Promise<void> | null = null
  let draftTimer: ReturnType<typeof setTimeout> | null = null
  let streamError: unknown = null

  const resetUtterance = () => {
    inSpeech = false
    utterance = new Float32Array(0)
    utteranceSpeechSamples = 0
    silenceSamples = 0
    lastDraftSpeechSamples = 0
    lastDraftSegments = null
    lastDraftText = ''
  }

  const clearTimer = () => {
    if (draftTimer !== null) {
      clearTimeout(draftTimer)
      draftTimer = null
    }
  }

  const schedulePump = (): Promise<void> => {
    if (activePump) return activePump
    clearTimer()
    activePump = (async () => {
      try {
        while (!closed) {
          if (pendingCommits.length > 0) {
            const item = pendingCommits.shift()!
            const segs = item.reusableDraft ?? (await decode(item.samples, item.offsetSeconds))
            if (closed) return
            if (segs.length > 0) {
              committedSegments.push(...segs)
              committedText = joinSegmentTexts(committedSegments)
            }
            onUpdate({
              text: committedText,
              segments: committedSegments.slice(),
              draft: inSpeech ? lastDraftText : '',
              device,
            })
            continue
          }

          if (inSpeech && utterance.length >= MIN_DRAFT_SAMPLES && utteranceSpeechSamples > lastDraftSpeechSamples) {
            const elapsed = performance.now() - lastDraftAt
            if (elapsed < draftIntervalMs) {
              const wait = Math.max(20, Math.ceil(draftIntervalMs - elapsed))
              draftTimer = setTimeout(() => {
                draftTimer = null
                void schedulePump()
              }, wait)
              break
            }

            const snap = utterance.slice()
            const offsetSeconds = utteranceStartSample / SAMPLE_RATE
            const speechCount = utteranceSpeechSamples
            lastDraftAt = performance.now()

            const segs = await decode(snap, offsetSeconds)
            if (closed) return

            if (inSpeech && utteranceStartSample / SAMPLE_RATE === offsetSeconds) {
              lastDraftSegments = segs
              lastDraftSpeechSamples = speechCount
              lastDraftText = joinSegmentTexts(segs)
              onUpdate({
                text: committedText,
                segments: committedSegments.slice(),
                draft: lastDraftText,
                device,
              })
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

      const chunkStart = totalSamples
      totalSamples += samples.length
      const rms = rmsOf(samples)
      const isSpeech = rms > Math.max(0.012, noiseFloor * 2.6)

      if (!inSpeech) {
        if (!isSpeech) {
          noiseFloor = Math.min(0.04, Math.max(0.004, noiseFloor * 0.92 + rms * 0.08))
          const combined = concatSamples(preRoll, samples)
          preRoll =
            combined.length > PRE_ROLL_SAMPLES ? combined.slice(combined.length - PRE_ROLL_SAMPLES) : combined
          return
        }

        inSpeech = true
        utteranceStartSample = Math.max(0, chunkStart - preRoll.length)
        utterance = concatSamples(preRoll, samples)
        preRoll = new Float32Array(0)
        utteranceSpeechSamples = samples.length
        silenceSamples = 0
        lastDraftSpeechSamples = 0
        lastDraftSegments = null
        lastDraftText = ''
      } else {
        utterance = concatSamples(utterance, samples)
        if (isSpeech) {
          silenceSamples = 0
          utteranceSpeechSamples += samples.length
        } else {
          silenceSamples += samples.length
          if (silenceSamples >= PAUSE_COMMIT_SAMPLES) {
            const trim = Math.max(0, silenceSamples - PAUSE_KEEP_TAIL_SAMPLES)
            const end = Math.max(0, utterance.length - trim)
            if (utteranceSpeechSamples >= MIN_SPEECH_SAMPLES && end >= MIN_SPEECH_SAMPLES) {
              pendingCommits.push({
                samples: utterance.slice(0, end),
                offsetSeconds: utteranceStartSample / SAMPLE_RATE,
                reusableDraft: lastDraftSpeechSamples === utteranceSpeechSamples ? lastDraftSegments : null,
              })
            }
            resetUtterance()
            void schedulePump()
            return
          }
        }

        if (utterance.length >= MAX_UTTERANCE_SAMPLES) {
          const cut = quietCut(utterance, Math.min(CUT_FROM_SAMPLES, utterance.length))
          if (cut >= MIN_SPEECH_SAMPLES) {
            pendingCommits.push({
              samples: utterance.slice(0, cut),
              offsetSeconds: utteranceStartSample / SAMPLE_RATE,
              reusableDraft: null,
            })
          }
          const tail = utterance.slice(cut)
          utteranceStartSample += cut
          utterance = tail
          utteranceSpeechSamples = tail.length
          silenceSamples = 0
          lastDraftSpeechSamples = 0
          lastDraftSegments = null
          lastDraftText = ''
        }
      }

      void schedulePump()
    },

    async finish(): Promise<LiveStreamUpdate> {
      clearTimer()
      if (activePump) await activePump
      if (streamError) throw streamError

      if (!closed && inSpeech && utterance.length >= Math.round(0.25 * SAMPLE_RATE)) {
        pendingCommits.push({
          samples: utterance.slice(),
          offsetSeconds: utteranceStartSample / SAMPLE_RATE,
          reusableDraft: lastDraftSpeechSamples === utteranceSpeechSamples ? lastDraftSegments : null,
        })
        resetUtterance()
      }

      await schedulePump()
      if (streamError) throw streamError

      closed = true
      preRoll = new Float32Array(0)
      utterance = new Float32Array(0)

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
      pendingCommits.length = 0
      preRoll = new Float32Array(0)
      utterance = new Float32Array(0)
      committedSegments = []
    },
  }
}
