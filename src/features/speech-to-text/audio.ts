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

const VIDEO_EXT = /\.(mp4|mov|m4v|mkv|avi|wmv|flv|mpeg|mpg|3gp|ogv|ts|m2ts)$/i

/** True when the file is a video container (by MIME type, or extension when the OS leaves type empty). */
export function isVideoFile(file: File): boolean {
  if (file.type.startsWith('video/')) return true
  if (file.type.startsWith('audio/')) return false
  return VIDEO_EXT.test(file.name)
}

/**
 * Length of a recording in seconds, read from its header by the browser's media element (no decoding).
 * NaN when the browser can't tell (unknown format) and Infinity when the header has no length (some .webm recordings).
 */
export function probeDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const media = document.createElement(isVideoFile(file) ? 'video' : 'audio')
    const done = (seconds: number) => {
      clearTimeout(timer)
      media.onloadedmetadata = media.onerror = null
      media.removeAttribute('src')
      media.load()
      URL.revokeObjectURL(url)
      resolve(seconds)
    }
    const timer = setTimeout(() => done(NaN), 10_000)
    media.preload = 'metadata'
    media.onloadedmetadata = () => done(media.duration)
    media.onerror = () => done(NaN)
    media.src = url
  })
}

/** Loudness (RMS) of each second of audio, for drawing a waveform overview. */
export function levelsPerSecond(samples: Float32Array): number[] {
  const out: number[] = []
  for (let i = 0; i < samples.length; i += SAMPLE_RATE) {
    const end = Math.min(i + SAMPLE_RATE, samples.length)
    let sum = 0
    for (let j = i; j < end; j++) sum += samples[j] * samples[j]
    out.push(Math.sqrt(sum / Math.max(end - i, 1)))
  }
  return out
}
