/// <reference lib="webworker" />
/**
 * Runs speech models off the main thread so the UI never freezes.
 * Talks to the page only through the typed messages in ./protocol.ts; each model family lives in engines/.
 */
import { detectBackend, type Backend } from '$shared/device'
import { deleteOnnxCache, isOnnxCached, loadCtc, loadRnnt } from './engines/onnx-web'
import { deletePaxaCache, isPaxaCached, loadPaxa } from './engines/paxa'
import type { Engine } from './engines/types'
import { deleteWhisperCache, isWhisperCached, loadWhisper } from './engines/whisper'
import { findModel } from './models'
import type { WorkerRequest, WorkerResponse } from './protocol'

let backendPromise: Promise<Backend> | null = null
let current: { modelId: string; engine: Engine } | null = null

const post = (msg: WorkerResponse) => self.postMessage(msg)

function getBackend(): Promise<Backend> {
  backendPromise ??= detectBackend().then((backend) => {
    post({ type: 'backend', backend })
    return backend
  })
  return backendPromise
}

async function checkCache(modelIds: string[]) {
  const backend = await getBackend()
  const cached: string[] = []
  for (const id of modelIds) {
    const model = findModel(id)
    if (!model) continue
    const ok =
      model.engine === 'whisper'
        ? await isWhisperCached(model, backend)
        : model.engine === 'paxa'
          ? await isPaxaCached()
          : await isOnnxCached(model)
    if (ok) cached.push(id)
  }
  post({ type: 'cached', modelIds: cached })
}

async function load(modelId: string) {
  if (current?.modelId === modelId) return post({ type: 'ready', modelId })
  const model = findModel(modelId)
  if (!model) throw new Error(`ไม่รู้จักโมเดล ${modelId}`)

  const backend = await getBackend()
  await current?.engine.dispose() // free GPU/WASM memory of the previous model
  current = null

  const onDownload = (loaded: number, total: number) => post({ type: 'download', loaded, total })
  const engine =
    model.engine === 'whisper'
      ? await loadWhisper(model, backend, onDownload)
      : model.engine === 'ctc'
        ? await loadCtc(model, backend, onDownload)
        : model.engine === 'paxa'
          ? await loadPaxa(backend, onDownload)
          : await loadRnnt(model, backend, onDownload)

  current = { modelId, engine }
  post({ type: 'ready', modelId })
}

async function deleteCache(modelId: string) {
  const model = findModel(modelId)
  if (!model) return
  const backend = await getBackend()
  if (current?.modelId === modelId) {
    await current.engine.dispose()
    current = null
  }
  if (model.engine === 'whisper') await deleteWhisperCache(model, backend)
  else if (model.engine === 'paxa') await deletePaxaCache()
  else await deleteOnnxCache(model)
  post({ type: 'deleted', modelId })
}

async function transcribe(audio: Float32Array, language: string | null, boost?: string[]) {
  if (!current) throw new Error('ยังไม่ได้โหลดโมเดล')
  const result = await current.engine.transcribe(
    audio,
    language,
    (text, progress) => post({ type: 'partial', text, progress }),
    boost,
  )
  post({ type: 'result', ...result })
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.type === 'check-cache') await checkCache(msg.modelIds)
    else if (msg.type === 'load') await load(msg.modelId)
    else if (msg.type === 'delete-cache') await deleteCache(msg.modelId)
    else if (msg.type === 'transcribe') await transcribe(msg.audio, msg.language, msg.boost)
  } catch (err) {
    console.error(err)
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
