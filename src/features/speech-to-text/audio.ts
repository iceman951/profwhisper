/** Whisper expects 16 kHz mono PCM. */
export const SAMPLE_RATE = 16_000

/**
 * Decode any audio/video file the browser understands (mp3, m4a, wav, ogg, webm, mp4...)
 * into 16 kHz mono samples. Runs on the main thread because AudioContext isn't available in workers.
 */
export async function decodeAudioFile(file: File): Promise<Float32Array> {
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE })
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer())
    return toMono(buffer)
  } finally {
    void ctx.close()
  }
}

function toMono(buffer: AudioBuffer): Float32Array {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0)
  const out = new Float32Array(buffer.length)
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < data.length; i++) out[i] += data[i]
  }
  for (let i = 0; i < out.length; i++) out[i] /= buffer.numberOfChannels
  return out
}
