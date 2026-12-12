/**
 * The page's single source of truth for speech-to-text.
 * Components read these $state fields and call the methods; only this file talks to the worker.
 */
import type { Backend } from '$shared/device'
import { decodeAudioFile, SAMPLE_RATE } from './audio'
import { DEFAULT_MODEL_ID, findModel, STT_MODELS } from './models'
import type { Segment, WorkerRequest, WorkerResponse } from './protocol'

export type Phase = 'idle' | 'downloading' | 'ready' | 'decoding' | 'transcribing' | 'done' | 'error'

const STORAGE_KEY = 'profwhisper.model'

function loadSavedModelId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && findModel(saved)) return saved
  } catch {
    // Ignore storage errors (private mode / disabled storage).
  }
  return DEFAULT_MODEL_ID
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

  modelId = $state<string>(loadSavedModelId())
  loadedModelId = $state<string | null>(null)
  deletingModelId = $state<string | null>(null)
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

  text = $state('')
  segments = $state<Segment[]>([])

  /** True once the currently selected model is loaded in memory and ready to transcribe. */
  modelReady = $derived(this.loadedModelId === this.modelId && this.phase !== 'downloading')
  busy = $derived(
    this.phase === 'downloading' ||
      this.phase === 'decoding' ||
      this.phase === 'transcribing' ||
      this.deletingModelId !== null,
  )

  #worker: Worker
  #startedAt = 0
  #pending: { file: File; language: string | null; boost: string[] } | null = null

  constructor() {
    this.#worker = new Worker(new URL('./stt.worker.ts', import.meta.url), { type: 'module' })
    this.#worker.onmessage = (e: MessageEvent<WorkerResponse>) => this.#handle(e.data)
    this.#send({ type: 'check-cache', modelIds: STT_MODELS.map((m) => m.id) })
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

  async #runTranscribe(file: File, language: string | null, boost: string[]) {
    this.text = ''
    this.segments = []
    this.previewText = ''
    this.progress = 0
    this.phase = 'decoding'
    try {
      const audio = await decodeAudioFile(file)
      this.duration = audio.length / SAMPLE_RATE
      this.phase = 'transcribing'
      this.#startedAt = performance.now()
      // Transfer (not copy) the samples to the worker.
      this.#send({ type: 'transcribe', audio, language, ...(boost.length ? { boost } : {}) }, [audio.buffer])
    } catch {
      this.#fail('เปิดไฟล์เสียงนี้ไม่ได้ ลองไฟล์ .mp3, .m4a, .wav หรือ .webm')
    }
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
      case 'partial':
        this.previewText = msg.text
        this.progress = msg.progress
        this.elapsedMs = performance.now() - this.#startedAt
        break
      case 'result':
        this.text = msg.text
        this.segments = msg.segments
        this.progress = 1
        this.elapsedMs = performance.now() - this.#startedAt
        this.phase = 'done'
        break
      case 'error':
        this.#fail(msg.message)
        break
    }
  }

  #fail(message: string) {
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
