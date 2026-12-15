/**
 * The page's single source of truth for speech-to-text (File & Voice modes).
 * Components read these $state fields and call the methods; only this file talks to the worker.
 */
import type { Backend } from '$shared/device'
import { potato } from '$shared/potato.svelte'
import { decodeAudioFile, levelsPerSecond, probeDuration, SAMPLE_RATE } from './audio'
import {
  listMicrophones,
  requestMicrophoneList,
  startMicrophone,
  type MicDevice,
  type MicDeviceList,
  type MicSession,
} from './microphone'
import {
  ALL_MODEL_IDS,
  DEFAULT_MODEL_ID,
  DEFAULT_VOICE_MODEL_ID,
  POTATO_MODELS,
  POTATO_VOICE_MODELS,
  STT_MODELS,
  VOICE_MODELS,
} from './models'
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

export type Mode = 'file' | 'voice'
export type Phase =
  | 'idle'
  | 'downloading'
  | 'ready'
  | 'decoding'
  | 'transcribing'
  | 'listening'
  | 'finalizing'
  | 'done'
  | 'error'

const STORAGE_KEYS: Record<Mode, string> = {
  file: 'profwhisper.model',
  voice: 'profwhisper.voiceModel',
}
const MIC_STORAGE_KEY = 'profwhisper.micDevice'

function loadSavedMicId(): string {
  try {
    return localStorage.getItem(MIC_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

function saveMicId(deviceId: string) {
  try {
    if (deviceId) localStorage.setItem(MIC_STORAGE_KEY, deviceId)
    else localStorage.removeItem(MIC_STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

function initialMode(): Mode {
  try {
    return typeof location !== 'undefined' && location.hash === '#voice' ? 'voice' : 'file'
  } catch {
    return 'file'
  }
}

function offeredFor(mode: Mode, isPotato: boolean) {
  if (mode === 'voice') return isPotato ? POTATO_VOICE_MODELS : VOICE_MODELS
  return isPotato ? POTATO_MODELS : STT_MODELS
}

function defaultFor(mode: Mode, isPotato: boolean): string {
  if (mode === 'voice') return isPotato ? POTATO_VOICE_MODELS[0].id : DEFAULT_VOICE_MODEL_ID
  return isPotato ? POTATO_MODELS[0].id : DEFAULT_MODEL_ID
}

function loadSavedModelId(mode: Mode, isPotato: boolean): string {
  const offered = offeredFor(mode, isPotato)
  try {
    const saved = localStorage.getItem(STORAGE_KEYS[mode])
    if (saved && offered.some((m) => m.id === saved)) return saved
  } catch {
    // Ignore storage errors (private mode / disabled storage).
  }
  return defaultFor(mode, isPotato)
}

function saveModelId(mode: Mode, modelId: string) {
  try {
    localStorage.setItem(STORAGE_KEYS[mode], modelId)
  } catch {
    // Ignore storage errors.
  }
}

export class SpeechToText {
  backend = $state<Backend | null>(null)
  cachedModelIds = $state<string[]>([])

  mode = $state<Mode>(initialMode())
  #fileModelId = $state<string>(loadSavedModelId('file', potato.on))
  #voiceModelId = $state<string>(loadSavedModelId('voice', potato.on))

  /** Full catalog for the active mode (all 8 file models, or the 4 voice streaming models). */
  catalog = $derived(this.mode === 'voice' ? VOICE_MODELS : STT_MODELS)
  /** The models the picker offers (potato mode offers only small models that run well on CPU). */
  models = $derived(
    this.mode === 'voice'
      ? potato.on
        ? POTATO_VOICE_MODELS
        : VOICE_MODELS
      : potato.on
        ? POTATO_MODELS
        : STT_MODELS,
  )
  modelId = $derived(this.mode === 'voice' ? this.#voiceModelId : this.#fileModelId)
  selectedModel = $derived(this.catalog.find((m) => m.id === this.modelId) ?? this.models[0])

  loadedModelId = $state<string | null>(null)
  activeDevice = $state<Backend | null>(null)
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

  /** Which mode produced the current result card, so file and voice views stay distinct. */
  resultMode = $state<Mode | null>(null)
  /** Smoothed 0..1 microphone input level while listening. */
  micLevel = $state(0)
  /** Live session elapsed time in ms. */
  liveElapsedMs = $state(0)
  /** Available audio input devices and selected microphone deviceId ('' = system default). */
  micDevices = $state<MicDevice[]>([])
  micDefaultLabel = $state<string | null>(null)
  micNeedsPermission = $state(false)
  micSupported = $state(true)
  micDeviceId = $state<string>(loadSavedMicId())
  micLoadingDevices = $state(false)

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
      this.phase === 'listening' ||
      this.phase === 'finalizing' ||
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
  #mic: MicSession | null = null
  #liveStartedAt = 0
  #liveTimer: ReturnType<typeof setInterval> | null = null
  #voiceBaseText = ''
  #voiceBaseSegments: Segment[] = []
  #voiceBaseDurationMs = 0

  constructor() {
    this.#worker = new Worker(new URL('./stt.worker.ts', import.meta.url), { type: 'module' })
    this.#worker.onmessage = (e: MessageEvent<WorkerResponse>) => this.#handle(e.data)
    this.#send({ type: 'check-cache', modelIds: ALL_MODEL_IDS })
    // The browser drops a wake lock when the tab is hidden; take it again when the user comes back.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.busy) void this.#keepAwake()
    })
  }

  /** Can the current run be stopped early (keeping what's done)? */
  get canStop() {
    return this.#stop !== null
  }

  #setActiveModelId(modelId: string) {
    if (this.mode === 'voice') this.#voiceModelId = modelId
    else this.#fileModelId = modelId
    saveModelId(this.mode, modelId)
  }

  setMode(next: Mode) {
    if (this.busy || next === this.mode) return
    this.mode = next
    this.error = null
    try {
      const target = next === 'voice' ? '#voice' : `${location.pathname}${location.search}`
      history.replaceState(null, '', target)
    } catch {
      // Ignore history errors in restricted frames.
    }

    const offered = this.models
    if (!offered.some((m) => m.id === this.modelId)) {
      this.#setActiveModelId(offered[0].id)
    }

    if (this.loadedModelId === this.modelId) {
      this.phase =
        this.resultMode === next && (this.text.trim().length > 0 || this.segments.length > 0) ? 'done' : 'ready'
    } else if (this.cachedModelIds.includes(this.modelId)) {
      this.#loadModel(this.modelId)
    } else {
      this.phase = 'idle'
    }
  }

  selectModel(modelId: string) {
    if (this.busy || modelId === this.modelId) return
    this.#setActiveModelId(modelId)
    this.error = null
    if (this.loadedModelId === modelId) {
      this.phase = 'ready'
    } else if (this.cachedModelIds.includes(modelId)) {
      this.#loadModel(modelId)
    } else {
      this.phase = 'idle'
    }
  }

  /** After potato mode is switched on: move to its first model if the selected one isn't offered (once idle). */
  keepOfferedModel() {
    if (!this.busy && !this.models.some((m) => m.id === this.modelId)) this.selectModel(this.models[0].id)
  }

  downloadModel(modelId: string) {
    if (this.busy) return
    this.#setActiveModelId(modelId)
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
    this.resultMode = 'file'
    if (startAt === 0) {
      this.#voiceBaseText = ''
      this.#voiceBaseSegments = []
      this.#voiceBaseDurationMs = 0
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

  /** Start live microphone voice-to-text streaming, appending to any existing voice transcript. */
  async startListening(boost: string[] = []) {
    if (this.busy || !this.modelReady || this.mode !== 'voice') return
    this.error = null
    const continuing = this.resultMode === 'voice' && (this.text.trim().length > 0 || this.segments.length > 0)
    const baseText = continuing ? this.text.trim() : ''
    const baseSegments = continuing ? this.segments.slice() : []
    const baseDurationMs = continuing ? Math.max(0, Math.round(this.duration * 1000)) : 0

    try {
      const mic = await startMicrophone({
        deviceId: this.micDeviceId || undefined,
        onSamples: (samples, rms) => {
          if (this.phase !== 'listening') return
          const db = rms > 1e-5 ? 20 * Math.log10(rms) : -100
          const level = Math.min(1, Math.max(0, (db + 58) / 52))
          this.micLevel = Math.max(level, this.micLevel * 0.6)
          this.#send({ type: 'live-chunk', samples }, [samples.buffer])
        },
        onEnded: (message) => {
          this.error = message
          void this.stopListening()
        },
      })
      this.#mic = mic
      void this.refreshMicrophones()
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err)
      this.phase = this.modelReady ? 'ready' : 'idle'
      return
    }

    this.#voiceBaseText = baseText
    this.#voiceBaseSegments = baseSegments
    this.#voiceBaseDurationMs = baseDurationMs
    this.text = baseText
    this.segments = baseSegments
    this.previewText = ''
    this.stopped = false
    this.sectioned = false
    this.doneSeconds = 0
    this.duration = baseDurationMs / 1000
    this.elapsedMs = baseDurationMs
    this.liveElapsedMs = baseDurationMs
    this.micLevel = 0
    this.resultMode = 'voice'
    this.phase = 'listening'
    this.#liveStartedAt = performance.now()
    this.#stopLiveTimer()
    this.#liveTimer = setInterval(() => {
      if (this.phase === 'listening') {
        this.liveElapsedMs = this.#voiceBaseDurationMs + (performance.now() - this.#liveStartedAt)
        this.micLevel *= 0.85
      }
    }, 150)

    void this.#keepAwake()
    const boostField = boost.length ? { boost } : {}
    this.#send({ type: 'live-start', ...boostField })
  }

  /** Stop microphone capture, flush trailing audio, and finalize the live transcript. */
  async stopListening() {
    if (this.phase !== 'listening') return
    this.phase = 'finalizing'
    this.#stopLiveTimer()
    this.liveElapsedMs = this.#voiceBaseDurationMs + (performance.now() - this.#liveStartedAt)
    this.micLevel = 0
    await this.#stopMicOnly()
    this.#send({ type: 'live-stop' })
  }

  selectMicDevice(deviceId: string) {
    if (this.busy) return
    this.micDeviceId = deviceId
    saveMicId(deviceId)
  }

  #applyMicList(list: MicDeviceList) {
    this.micDevices = list.devices
    this.micDefaultLabel = list.defaultLabel
    this.micNeedsPermission = list.needsPermission
    this.micSupported = list.supported
    if (!list.needsPermission && this.micDeviceId && !list.devices.some((d) => d.id === this.micDeviceId)) {
      this.micDeviceId = ''
      saveMicId('')
    }
  }

  async refreshMicrophones() {
    this.#applyMicList(await listMicrophones())
  }

  async unlockMicrophones() {
    if (this.busy || this.micLoadingDevices) return
    this.micLoadingDevices = true
    this.error = null
    try {
      this.#applyMicList(await requestMicrophoneList())
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err)
    } finally {
      this.micLoadingDevices = false
    }
  }

  clearResult() {
    if (this.busy) return
    this.#voiceBaseText = ''
    this.#voiceBaseSegments = []
    this.#voiceBaseDurationMs = 0
    this.text = ''
    this.segments = []
    this.previewText = ''
    this.stopped = false
    this.duration = 0
    this.elapsedMs = 0
    this.liveElapsedMs = 0
    this.resultMode = null
    this.phase = this.modelReady ? 'ready' : 'idle'
  }

  #stopLiveTimer() {
    if (this.#liveTimer !== null) {
      clearInterval(this.#liveTimer)
      this.#liveTimer = null
    }
  }

  async #stopMicOnly() {
    const mic = this.#mic
    this.#mic = null
    if (mic) await mic.stop().catch(() => {})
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
        this.activeDevice = msg.device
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
          this.activeDevice = null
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
      case 'live-update':
        this.text = mergeVoiceText(this.#voiceBaseText, msg.text)
        this.segments = [...this.#voiceBaseSegments, ...shiftSegments(msg.segments, this.#voiceBaseDurationMs / 1000)]
        this.previewText = msg.draft
        if (msg.device) this.activeDevice = msg.device
        break
      case 'live-done':
        this.#stopLiveTimer()
        this.#release()
        this.micLevel = 0
        this.text = mergeVoiceText(this.#voiceBaseText, msg.text)
        this.segments = [...this.#voiceBaseSegments, ...shiftSegments(msg.segments, this.#voiceBaseDurationMs / 1000)]
        this.#voiceBaseText = ''
        this.#voiceBaseSegments = []
        this.#voiceBaseDurationMs = 0
        this.previewText = ''
        this.duration = this.liveElapsedMs / 1000
        this.elapsedMs = this.liveElapsedMs
        if (msg.device) this.activeDevice = msg.device
        this.phase = 'done'
        break
      case 'error':
        this.#fail(msg.message)
        break
    }
  }

  #fail(message: string) {
    const wasLive = this.phase === 'listening' || this.phase === 'finalizing'
    this.#stopLiveTimer()
    void this.#stopMicOnly()
    this.micLevel = 0
    if (wasLive) this.#send({ type: 'live-cancel' })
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

function mergeVoiceText(base: string, next: string): string {
  const a = base.trim()
  const b = next.trim()
  if (!a) return b
  if (!b) return a
  return `${a} ${b}`
}

function shiftSegments(segments: Segment[], offsetSec: number): Segment[] {
  if (offsetSec <= 0) return segments
  return segments.map((s) => ({
    ...s,
    start: s.start + offsetSec,
    end: s.end !== null ? s.end + offsetSec : null,
  }))
}
