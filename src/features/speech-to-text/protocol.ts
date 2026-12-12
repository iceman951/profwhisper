import type { Backend } from '$shared/device'

/** One timed piece of the transcript (seconds). `end` can be null for the very last chunk. */
export interface Segment {
  start: number
  end: number | null
  text: string
}

/** Messages the page sends to the worker. */
export type WorkerRequest =
  | { type: 'check-cache'; modelIds: string[] }
  | { type: 'load'; modelId: string }
  | { type: 'delete-cache'; modelId: string }
  | { type: 'transcribe'; audio: Float32Array; language: string | null; boost?: string[] }

/** Messages the worker sends back. */
export type WorkerResponse =
  | { type: 'backend'; backend: Backend }
  | { type: 'cached'; modelIds: string[] }
  | { type: 'download'; loaded: number; total: number }
  | { type: 'ready'; modelId: string }
  | { type: 'deleted'; modelId: string }
  | { type: 'partial'; text: string; progress: number }
  | { type: 'result'; text: string; segments: Segment[] }
  | { type: 'error'; message: string }
