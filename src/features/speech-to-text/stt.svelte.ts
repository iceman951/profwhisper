/**
 * The page's single source of truth for speech-to-text.
 * Components read these $state fields and call the methods; only this file talks to the worker.
 */
import type { Backend } from '$shared/device'
import { decodeAudioFile, probeDuration, SAMPLE_RATE } from './audio'
import { DEFAULT_MODEL_ID, STT_MODELS } from './models'
import type { Segment, WorkerRequest, WorkerResponse } from './protocol'

/**
 * Longer than this (seconds), the file is decoded and transcribed a few minutes at a time inside the worker
 * (ffmpeg.wasm, flat memory). Shorter files are decoded whole by the browser, which is quicker to start.
 */
export const LONG_AUDIO_S = 20 * 60
/** Files of unknown length up to this size are tried whole first. */
const SMALL_FILE_BYTES = 50e6

/** Will this file be worked on section by section? `duration` from probeDuration(). */
export function isLongFile(duration: number, size: number): boolean {
  return Number.isFinite(duration) ? duration > LONG_AUDIO_S : size > SMALL_FILE_BYTES
}

export type Phase = 'idle' | 'downloading' | 'ready' | 'decoding' | 'transcribing' | 'done' | 'error'

export class SpeechToText {
  backend = $state<Backend | null>(null)
  cachedModelIds = $state<string[]>([])

  modelId = $state<string | null>(null)
  phase = $state<Phase>('idle')
  error = $state<string | null>(null)

  /** Model download progress, bytes. */
  download = $state({ loaded: 0, total: 0 })

  file = $state<File | null>(null)
  duration = $state(0)
  /** 0..1 while transcribing. */
  progress = $state(0)
  previewText = $state('')
  elapsedMs = $state(0)

  /** True while (or after) a long file is worked on section by section. */
  sectioned = $state(false)
  /** Seconds of audio finished so far (long files). */
  doneSeconds = $state(0)
  /** The user pressed stop: the transcript covers only the start of the file. */
  stopped = $state(false)
  /** Stop was pressed; waiting for the worker to hand back what it has. */
  stopping = $state(false)

  text = $state('')
  segments = $state<Segment[]>([])

  /** Estimated seconds left, once there's enough progress to guess. */
  etaSeconds = $derived(
    this.phase === 'transcribing' && this.progress > 0.01 && this.elapsedMs > 5000
      ? ((this.elapsedMs / 1000) * (1 - this.progress)) / this.progress
      : null,
  )

  /** True once the selected model is in memory and can transcribe. */
  modelReady = $derived(this.phase !== 'idle' && this.phase !== 'downloading' && this.modelId !== null)
  busy = $derived(this.phase === 'downloading' || this.phase === 'decoding' || this.phase === 'transcribing')

  #worker: Worker
  #startedAt = 0
  /** Shared stop flag the worker checks while it runs (needs cross-origin isolation, which _headers sets). */
  #stop = typeof SharedArrayBuffer !== 'undefined' && crossOriginIsolated ? new Int32Array(new SharedArrayBuffer(4)) : null
  #wakeLock: WakeLockSentinel | null = null

  constructor() {
    this.#worker = new Worker(new URL('./stt.worker.ts', import.meta.url), { type: 'module' })
    this.#worker.onmessage = (e: MessageEvent<WorkerResponse>) => this.#handle(e.data)
    this.#send({ type: 'check-cache', modelIds: STT_MODELS.map((m) => m.id) })
    // The browser drops a wake lock when the tab is hidden; take it again when the user comes back.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.busy) void this.#keepAwake()
    })
  }

  /** Can the current run be stopped early (keeping what's done)? */
  get canStop() {
    return this.#stop !== null
  }

  selectModel(modelId: string) {
    if (this.busy || modelId === this.modelId) return
    this.modelId = modelId
    this.error = null
    this.download = { loaded: 0, total: 0 }
    this.phase = 'downloading'
    this.#send({ type: 'load', modelId })
  }

  async transcribe(file: File, language: string | null) {
    if (!this.modelReady || this.busy) return
    this.file = file
    this.error = null
    this.text = ''
    this.segments = []
    this.previewText = ''
    this.progress = 0
    this.elapsedMs = 0
    this.doneSeconds = 0
    this.stopped = false
    this.stopping = false
    this.sectioned = false
    this.phase = 'decoding'
    if (this.#stop) Atomics.store(this.#stop, 0, 0)
    void this.#keepAwake()

    const duration = await probeDuration(file)
    if (!isLongFile(duration, file.size)) {
      try {
        const audio = await decodeAudioFile(file)
        this.duration = audio.length / SAMPLE_RATE
        this.#started()
        // Transfer (not copy) the samples to the worker.
        this.#send({ type: 'transcribe', audio, language, stop: this.#stop }, [audio.buffer])
        return
      } catch {
        // The browser can't decode it (or ran out of memory): let ffmpeg try, a section at a time.
      }
    }
    this.sectioned = true
    if (Number.isFinite(duration)) this.duration = duration
    this.#send({ type: 'transcribe-file', file, language, stop: this.#stop })
  }

  /** Stop early. The worker finishes the step it is on and hands back what's transcribed so far. */
  stop() {
    if (!this.#stop || !this.busy) return
    Atomics.store(this.#stop, 0, 1)
    this.stopping = true
  }

  #started() {
    this.phase = 'transcribing'
    this.#startedAt = performance.now()
  }

  /** Keep the screen (and so the tab) awake during long runs. Best effort. */
  async #keepAwake() {
    if (this.#wakeLock || !('wakeLock' in navigator)) return
    try {
      const lock = await navigator.wakeLock.request('screen')
      if (!this.busy) return void lock.release()
      lock.addEventListener('release', () => {
        if (this.#wakeLock === lock) this.#wakeLock = null
      })
      this.#wakeLock = lock
    } catch {
      /* not allowed right now: the run still works, the screen may just sleep */
    }
  }

  #release() {
    void this.#wakeLock?.release()
    this.#wakeLock = null
  }

  #handle(msg: WorkerResponse) {
    switch (msg.type) {
      case 'backend':
        this.backend = msg.backend
        break
      case 'cached':
        this.cachedModelIds = msg.modelIds
        // Pick the default model for the user, but only when it costs no download.
        if (this.modelId === null && msg.modelIds.includes(DEFAULT_MODEL_ID)) this.selectModel(DEFAULT_MODEL_ID)
        break
      case 'download':
        this.download = { loaded: msg.loaded, total: msg.total }
        break
      case 'ready':
        this.phase = 'ready'
        if (!this.cachedModelIds.includes(msg.modelId)) this.cachedModelIds = [...this.cachedModelIds, msg.modelId]
        break
      case 'duration':
        this.duration = msg.seconds
        this.#started()
        break
      case 'partial':
        this.previewText = msg.text
        this.progress = msg.progress
        this.elapsedMs = performance.now() - this.#startedAt
        break
      case 'section':
        // Show finished sections right away; the final 'result' replaces them with the same thing.
        if (msg.text) this.text = this.text ? `${this.text}\n${msg.text}` : msg.text
        this.segments.push(...msg.segments)
        this.doneSeconds = msg.end
        this.previewText = ''
        this.progress = Math.min(msg.end / this.duration, 1)
        this.elapsedMs = performance.now() - this.#startedAt
        break
      case 'result':
        this.text = msg.text
        this.segments = msg.segments
        this.stopped = msg.stopped
        this.stopping = false
        if (!msg.stopped) {
          this.progress = 1
          this.doneSeconds = this.duration
        }
        this.elapsedMs = performance.now() - this.#startedAt
        this.phase = 'done'
        this.#release()
        break
      case 'error':
        this.#fail(msg.message)
        break
    }
  }

  #fail(message: string) {
    this.#release()
    this.stopping = false
    // A failed download leaves no usable model; a failed transcription keeps the model loaded.
    if (this.phase === 'downloading') {
      this.modelId = null
      if (/fetch|network/i.test(message)) message = 'ดาวน์โหลดโมเดลไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองเลือกโมเดลอีกครั้ง'
    }
    this.error = message
    this.phase = this.modelId ? 'error' : 'idle'
  }

  #send(msg: WorkerRequest, transfer: Transferable[] = []) {
    this.#worker.postMessage(msg, transfer)
  }
}
