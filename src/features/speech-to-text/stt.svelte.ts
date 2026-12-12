/**
 * The page's single source of truth for speech-to-text.
 * Components read these $state fields and call the methods; only this file talks to the worker.
 */
import type { Backend } from '$shared/device'
import { decodeAudioFile, SAMPLE_RATE } from './audio'
import { DEFAULT_MODEL_ID, STT_MODELS } from './models'
import type { Segment, WorkerRequest, WorkerResponse } from './protocol'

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

  text = $state('')
  segments = $state<Segment[]>([])

  /** True once the selected model is in memory and can transcribe. */
  modelReady = $derived(this.phase !== 'idle' && this.phase !== 'downloading' && this.modelId !== null)
  busy = $derived(this.phase === 'downloading' || this.phase === 'decoding' || this.phase === 'transcribing')

  #worker: Worker
  #startedAt = 0

  constructor() {
    this.#worker = new Worker(new URL('./stt.worker.ts', import.meta.url), { type: 'module' })
    this.#worker.onmessage = (e: MessageEvent<WorkerResponse>) => this.#handle(e.data)
    this.#send({ type: 'check-cache', modelIds: STT_MODELS.map((m) => m.id) })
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
    this.phase = 'decoding'
    try {
      const audio = await decodeAudioFile(file)
      this.duration = audio.length / SAMPLE_RATE
      this.phase = 'transcribing'
      this.#startedAt = performance.now()
      // Transfer (not copy) the samples to the worker.
      this.#send({ type: 'transcribe', audio, language }, [audio.buffer])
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
