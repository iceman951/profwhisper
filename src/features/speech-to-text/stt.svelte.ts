/**
 * The page's single source of truth for speech-to-text.
 * Components read these $state fields and call the methods; only this file talks to the worker.
 */
import type { Backend } from '$shared/device'
import { potato } from '$shared/potato.svelte'
import { decodeAudioFile, levelsPerSecond, probeDuration, SAMPLE_RATE } from './audio'
import { DEFAULT_MODEL_ID, POTATO_MODELS, STT_MODELS } from './models'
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

const STORAGE_KEY = 'profwhisper.model'
function loadSavedModelId(potato: boolean): string {
  const offered = potato ? POTATO_MODELS : STT_MODELS
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && offered.some((m) => m.id === saved)) return saved
  } catch {
    // Ignore storage errors (private mode / disabled storage).
  }
  return potato ? POTATO_MODELS[0].id : DEFAULT_MODEL_ID
}

function saveModelId(modelId: string) {
  try {
    localStorage.setItem(STORAGE_KEY, modelId)
  } catch {
    // Ignore storage errors.
  }
}

export class SpeechToText {
  backend = $state<Backend | null>(null)
  cachedModelIds = $state<string[]>([])

  /** The models the picker offers (potato mode, switched in the top bar: only small ones that run well on CPU). */
  models = $derived(potato.on ? POTATO_MODELS : STT_MODELS)
  modelId = $state<string>(loadSavedModelId(potato.on))
  loadedModelId = $state<string | null>(null)
  deletingModelId = $state<string | null>(null)
  phase = $state<Phase>('idle')
  error = $state<string | null>(null)

  /** Model download progress, bytes. */
  download = $state({ loaded: 0, total: 0 })

  file = $state<File | null>(null)
  /** The file now chosen in the upload box (may differ from `file`, the one transcribed). */
  picked = $state.raw<File | null>(null)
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

  /** Loudness of each second of the file (NaN = not read yet), for the progress waveform. */
  levels = $state.raw<number[]>([])

  text = $state('')
  segments = $state<Segment[]>([])

  /** Where this run started (0..1) and the time already spent before it, so a resumed run's estimate stays right. */
  #progressBase = $state(0)
  #elapsedBefore = $state(0)

  /** Estimated seconds left, once there's enough progress to guess. */
  etaSeconds = $derived(
    this.phase === 'transcribing' && this.progress - this.#progressBase > 0.01 && this.elapsedMs - this.#elapsedBefore > 5000
      ? (((this.elapsedMs - this.#elapsedBefore) / 1000) * (1 - this.progress)) / (this.progress - this.#progressBase)
      : null,
  )

  /** True once the currently selected model is loaded in memory and ready to transcribe. */
  modelReady = $derived(this.loadedModelId === this.modelId && this.phase !== 'downloading')
  busy = $derived(
    this.phase === 'downloading' ||
      this.phase === 'decoding' ||
      this.phase === 'transcribing' ||
      this.deletingModelId !== null,
  )

  /** Another file was chosen after the last run, so a stopped run can't be carried on. */
  otherFilePicked = $derived(this.picked !== null && this.file !== null && !sameFile(this.picked, this.file))
  /** A stopped run of the current file can carry on from where it stopped. */
  canResume = $derived(
    this.phase === 'done' && this.stopped && this.file !== null && this.modelReady && !this.otherFilePicked,
  )

  #worker: Worker
  #startedAt = 0
  #pending: { file: File; language: string | null; boost: string[] } | null = null
  /** Settings of the last run, for carrying on after a stop. */
  #last: { language: string | null; boost: string[] } = { language: null, boost: [] }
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
    saveModelId(modelId)
    this.error = null
    if (this.cachedModelIds.includes(modelId)) {
      this.#loadModel(modelId)
    } else {
      this.phase = this.loadedModelId === modelId ? 'ready' : 'idle'
    }
  }

  /** After potato mode is switched on: move to its first model if the selected one isn't offered (once idle). */
  keepOfferedModel() {
    if (!this.busy && !this.models.some((m) => m.id === this.modelId)) this.selectModel(this.models[0].id)
  }

  downloadModel(modelId: string) {
    if (this.busy) return
    this.modelId = modelId
    saveModelId(modelId)
    this.#loadModel(modelId)
  }

  deleteModel(modelId: string) {
    if (this.busy || !this.cachedModelIds.includes(modelId)) return
    this.error = null
    this.deletingModelId = modelId
    this.#send({ type: 'delete-cache', modelId })
  }

  async transcribe(file: File, language: string | null, boost: string[] = []) {
    if (this.busy) return
    this.file = file
    this.error = null
    if (!this.modelReady) {
      this.#pending = { file, language, boost }
      this.#loadModel(this.modelId)
      return
    }
    await this.#runTranscribe(file, language, boost)
  }

  #loadModel(modelId: string) {
    this.error = null
    this.download = { loaded: 0, total: 0 }
    this.phase = 'downloading'
    this.#send({ type: 'load', modelId })
  }

  /** Carry on a stopped run from the last finished section, adding to the transcript so far. */
  async resume() {
    if (!this.canResume || !this.file) return
    await this.#runTranscribe(this.file, this.#last.language, this.#last.boost, this.doneSeconds)
  }

  async #runTranscribe(file: File, language: string | null, boost: string[], startAt = 0) {
    this.#last = { language, boost }
    if (startAt === 0) {
      this.text = ''
      this.segments = []
      this.progress = 0
      this.elapsedMs = 0
      this.doneSeconds = 0
      this.sectioned = false
      this.levels = []
    }
    this.#progressBase = this.duration > 0 ? startAt / this.duration : 0
    this.#elapsedBefore = this.elapsedMs
    this.previewText = ''
    this.stopped = false
    this.stopping = false
    this.phase = 'decoding'
    if (this.#stop) Atomics.store(this.#stop, 0, 0)
    void this.#keepAwake()
    const boostField = boost.length ? { boost } : {}

    const duration = await probeDuration(file)
    if (!isLongFile(duration, file.size)) {
      try {
        const audio = await decodeAudioFile(file)
        this.duration = audio.length / SAMPLE_RATE
        // The loudness per second only feeds the waveform, which potato mode doesn't draw.
        if (!potato.on && !this.levels.length) this.levels = levelsPerSecond(audio)
        this.#started()
        // Transfer (not copy) the samples to the worker.
        this.#send({ type: 'transcribe', audio, startAt, language, ...boostField, stop: this.#stop }, [audio.buffer])
        return
      } catch {
        // The browser can't decode it (or ran out of memory): let ffmpeg try, a section at a time.
      }
    }
    this.sectioned = true
    if (Number.isFinite(duration)) this.duration = duration
    this.#send({ type: 'transcribe-file', file, startAt, language, ...boostField, stop: this.#stop })
  }

  /** Stop early. The worker finishes the step it is on and hands back what's transcribed so far. */
  stop() {
    if (!this.#stop || !this.busy) return
    Atomics.store(this.#stop, 0, 1)
    this.stopping = true
  }

  #started() {
    if (this.phase === 'transcribing') return
    this.phase = 'transcribing'
    // Time already spent on earlier runs of this file counts too.
    this.#startedAt = performance.now() - this.#elapsedBefore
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
        // Auto-load the user's preferred/default model only when it is already cached.
        if (this.loadedModelId === null && msg.modelIds.includes(this.modelId)) {
          this.#loadModel(this.modelId)
        }
        break
      case 'download':
        this.download = { loaded: msg.loaded, total: msg.total }
        break
      case 'ready':
        this.loadedModelId = msg.modelId
        if (!this.cachedModelIds.includes(msg.modelId)) this.cachedModelIds = [...this.cachedModelIds, msg.modelId]
        if (this.#pending) {
          const job = this.#pending
          this.#pending = null
          void this.#runTranscribe(job.file, job.language, job.boost)
        } else {
          this.phase = 'ready'
        }
        break
      case 'deleted':
        this.deletingModelId = null
        this.cachedModelIds = this.cachedModelIds.filter((id) => id !== msg.modelId)
        if (this.loadedModelId === msg.modelId) {
          this.loadedModelId = null
          if (this.phase === 'ready') this.phase = 'idle'
        }
        break
      case 'duration':
        this.duration = msg.seconds
        if (!this.levels.length) this.levels = new Array<number>(Math.ceil(msg.seconds)).fill(NaN)
        this.#progressBase = this.doneSeconds / msg.seconds
        this.#started()
        break
      case 'levels': {
        if (potato.on) break
        const levels = this.levels.slice()
        const from = Math.round(msg.start)
        msg.values.forEach((v, i) => (levels[from + i] = v))
        this.levels = levels
        break
      }
      case 'partial':
        this.previewText = msg.text
        this.progress = msg.progress
        this.elapsedMs = performance.now() - this.#startedAt
        break
      case 'section':
        // Finished sections build the transcript; on a resumed run they add to what was there.
        if (msg.text) this.text = this.text ? `${this.text}\n${msg.text}` : msg.text
        this.segments.push(...msg.segments)
        this.doneSeconds = msg.end
        this.previewText = ''
        this.progress = Math.min(msg.end / this.duration, 1)
        this.elapsedMs = performance.now() - this.#startedAt
        break
      case 'result':
        // The transcript was already built from 'section' messages (this run's result covers only this run).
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
    this.#pending = null
    this.deletingModelId = null
    if (this.phase === 'downloading' && /fetch|network/i.test(message)) {
      message = 'ดาวน์โหลดโมเดลไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง'
    }
    this.error = message
    this.phase = this.loadedModelId ? 'error' : 'idle'
  }

  #send(msg: WorkerRequest, transfer: Transferable[] = []) {
    this.#worker.postMessage(msg, transfer)
  }
}

/** Same file picked again (a new File object for the same bytes on disk). */
function sameFile(a: File, b: File) {
  return a === b || (a.name === b.name && a.size === b.size && a.lastModified === b.lastModified)
}
