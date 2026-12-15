import type { Backend } from '$shared/device'

/** One timed piece of the transcript (seconds). `end` can be null for the very last chunk. */
export interface Segment {
  start: number
  end: number | null
  text: string
}

/**
 * Messages the page sends to the worker.
 * `stop` is a shared flag (1 = stop) the page can flip while the worker is busy; null where SharedArrayBuffer isn't available.
 */
export type WorkerRequest =
  | { type: 'check-cache'; modelIds: string[] }
  | { type: 'load'; modelId: string }
  | { type: 'delete-cache'; modelId: string }
  /** Short recordings: the page already decoded the whole file. `startAt` (s) carries on a stopped run; `boost` = words to favour. */
  | { type: 'transcribe'; audio: Float32Array; startAt: number; language: string | null; boost?: string[]; stop: Int32Array | null }
  /** Long recordings: the worker decodes and transcribes a few minutes at a time. */
  | { type: 'transcribe-file'; file: File; startAt: number; language: string | null; boost?: string[]; stop: Int32Array | null }
  /** Live microphone streaming: start, feed 16 kHz mono PCM chunks, stop & finalize, or cancel. */
  | { type: 'live-start'; boost?: string[] }
  | { type: 'live-chunk'; samples: Float32Array }
  | { type: 'live-stop' }
  | { type: 'live-cancel' }

/** Messages the worker sends back. */
export type WorkerResponse =
  | { type: 'backend'; backend: Backend }
  | { type: 'cached'; modelIds: string[] }
  | { type: 'download'; loaded: number; total: number }
  | { type: 'ready'; modelId: string; device: Backend }
  | { type: 'deleted'; modelId: string }
  /** The audio is ready and this long (seconds); sections follow. */
  | { type: 'duration'; seconds: number }
  /** Long recordings: loudness of each second from `start` (seconds), sent as each section is read. */
  | { type: 'levels'; start: number; values: number[] }
  /** `text` previews the section being worked on; `progress` (0..1) covers the whole file. */
  | { type: 'partial'; text: string; progress: number }
  /** One finished section, times already relative to the start of the file. */
  | { type: 'section'; text: string; segments: Segment[]; end: number }
  /** The whole transcript. `stopped` = the user stopped early and this is what was done by then. */
  | { type: 'result'; text: string; segments: Segment[]; stopped: boolean }
  /** Live microphone streaming updates and final result. */
  | { type: 'live-update'; text: string; segments: Segment[]; draft: string; device?: Backend }
  | { type: 'live-done'; text: string; segments: Segment[]; device?: Backend }
  | { type: 'error'; message: string }
