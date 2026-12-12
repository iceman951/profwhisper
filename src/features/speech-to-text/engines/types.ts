import type { Segment } from '../protocol'

/** One loaded model, whatever runtime runs it. The worker only talks to this interface. */
export interface Engine {
  /** `onProgress(previewText, 0..1)` is called while transcribing. */
  transcribe(
    audio: Float32Array,
    language: string | null,
    onProgress: (preview: string, progress: number) => void,
    boost?: string[],
  ): Promise<{ text: string; segments: Segment[] }>
  dispose(): Promise<void>
}

export type DownloadProgress = (loaded: number, total: number) => void
