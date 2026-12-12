/** Where inference runs. WebGPU is much faster; WASM (CPU) works everywhere. */
export type Backend = 'webgpu' | 'wasm'

/** Works in both the main thread and Web Workers. */
export async function detectBackend(): Promise<Backend> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown | null> } }).gpu
  if (!gpu) return 'wasm'
  try {
    return (await gpu.requestAdapter()) ? 'webgpu' : 'wasm'
  } catch {
    return 'wasm'
  }
}
