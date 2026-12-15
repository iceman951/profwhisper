import type { Backend } from '$shared/device'
import type { Segment } from '../protocol'

export interface LiveStreamUpdate {
  text: string
  segments: Segment[]
  draft: string
  device?: Backend
}

export interface LiveStream {
  feed(samples: Float32Array): void
  finish(): Promise<LiveStreamUpdate>
  close(): void
}

/** One loaded model, whatever runtime runs it. The worker only talks to this interface. */
export interface Engine {
  readonly device: Backend
  /** `onProgress(previewText, 0..1)` is called while transcribing. */
  transcribe(
    audio: Float32Array,
    language: string | null,
    onProgress: (preview: string, progress: number) => void,
    boost?: string[],
  ): Promise<{ text: string; segments: Segment[] }>
  /** Optional live microphone stream interface (not supported by Whisper models). */
  createStream?(
    onUpdate: (update: LiveStreamUpdate) => void,
    boost?: string[],
    onError?: (err: unknown) => void,
  ): LiveStream
  dispose(): Promise<void>
}

export type DownloadProgress = (loaded: number, total: number) => void
