/**
 * Cross-browser 16 kHz mono live microphone capture.
 * Uses an AudioWorklet with a self-contained Kaiser-windowed sinc resampler so Firefox, Chrome, Edge,
 * and Safari all capture cleanly at the device's native sample rate before downsampling to 16 kHz.
 */

export interface MicSession {
  stop(): Promise<void>
}

export interface MicDevice {
  id: string
  label: string
}

export interface MicDeviceList {
  devices: MicDevice[]
  defaultLabel: string | null
  needsPermission: boolean
  supported: boolean
}

function cleanDefaultLabel(label: string): string {
  return label.replace(/^(Default|Communications)\s*-\s*/i, '').trim()
}

/** List available audio input devices without prompting for permission. */
export async function listMicrophones(): Promise<MicDeviceList> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return { devices: [], defaultLabel: null, needsPermission: false, supported: false }
  }
  try {
    const all = await navigator.mediaDevices.enumerateDevices()
    const inputs = all.filter((d) => d.kind === 'audioinput')
    const hasLabels = inputs.some((d) => Boolean(d.label))
    if (!hasLabels) {
      return { devices: [], defaultLabel: null, needsPermission: true, supported: true }
    }

    let defaultLabel: string | null = null
    const seen = new Set<string>()
    const devices: MicDevice[] = []

    for (const d of inputs) {
      if (d.deviceId === 'default') {
        if (d.label) defaultLabel = cleanDefaultLabel(d.label)
        continue
      }
      if (!d.deviceId || d.deviceId === 'communications' || seen.has(d.deviceId)) continue
      seen.add(d.deviceId)
      devices.push({
        id: d.deviceId,
        label: d.label || `ไมโครโฟน ${devices.length + 1}`,
      })
    }

    return { devices, defaultLabel, needsPermission: false, supported: true }
  } catch {
    return { devices: [], defaultLabel: null, needsPermission: true, supported: true }
  }
}

/** Briefly request mic permission so the browser exposes real microphone labels, then release immediately. */
export async function requestMicrophoneList(): Promise<MicDeviceList> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับการรับเสียงจากไมโครโฟน')
  }
  let stream: MediaStream | null = null
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (err) {
    throw mapMicError(err)
  } finally {
    stream?.getTracks().forEach((t) => t.stop())
  }
  return listMicrophones()
}

/** Subscribe to microphone plug/unplug events. Returns an unsubscribe function. */
export function onMicDevicesChange(cb: () => void): () => void {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) return () => {}
  navigator.mediaDevices.addEventListener('devicechange', cb)
  return () => navigator.mediaDevices.removeEventListener('devicechange', cb)
}

/**
 * Self-contained resampler serialized into the AudioWorklet Blob.
 * Must stay dependency-free because it executes inside AudioWorkletGlobalScope.
 */
function createResamplerSource(): string {
  function resampler(rate: number, emit: (sample: number) => void) {
    const step = rate / 16000
    const cut = Math.min(7600, 0.475 * rate) / rate
    const half = Math.ceil(16 / cut)
    const RES = 128
    const i0 = (x: number) => {
      let s = 1
      let t = 1
      for (let k = 1; k < 32; k++) {
        t *= (x / (2 * k)) ** 2
        s += t
      }
      return s
    }
    const kernel = new Float32Array(half * RES + 2)
    for (let i = 0; i < half * RES; i++) {
      const x = i / RES
      const sinc = x ? Math.sin(2 * Math.PI * cut * x) / (Math.PI * x) : 2 * cut
      kernel[i] = (sinc * i0(8 * Math.sqrt(1 - (x / half) ** 2))) / i0(8)
    }

    const held = new Float32Array(2 * half + 4096)
    let len = 0
    let base = 0
    let made = 0

    return (x: Float32Array) => {
      for (let i = 0; i < x.length; ) {
        const take = Math.min(x.length - i, held.length - len)
        held.set(x.subarray(i, i + take), len)
        len += take
        i += take
        for (let t = made * step; t + half < base + len; t = ++made * step) {
          let s = 0
          for (let k = Math.max(base, Math.ceil(t - half)); k <= t + half; k++) {
            const d = Math.abs(t - k) * RES
            const j = d | 0
            s += held[k - base] * (kernel[j] + (d - j) * (kernel[j + 1] - kernel[j]))
          }
          emit(s)
        }
        const drop = Math.min(len, Math.max(0, Math.ceil(made * step - half) - base))
        held.copyWithin(0, drop, len)
        len -= drop
        base += drop
      }
    }
  }

  return `const resampler = ${resampler.toString()};
registerProcessor("profwhisper-mic", class extends AudioWorkletProcessor {
  constructor() {
    super();
    let out = new Float32Array(1600);
    let n = 0;
    this.push = resampler(sampleRate, (v) => {
      out[n++] = v;
      if (n < out.length) return;
      this.port.postMessage(out, [out.buffer]);
      out = new Float32Array(1600);
      n = 0;
    });
    this.port.onmessage = () => {
      if (n > 0) this.port.postMessage(out.slice(0, n));
      this.port.postMessage(null);
      n = 0;
    };
  }
  process([input]) {
    if (input && input.length && input[0].length) this.push(input[0]);
    return true;
  }
});`
}

function rmsOf(samples: Float32Array): number {
  if (samples.length === 0) return 0
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / samples.length)
}

function mapMicError(err: unknown): Error {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return new Error('ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กรุณาอนุญาตการเข้าถึงไมค์ในเบราว์เซอร์แล้วลองอีกครั้ง')
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return new Error('ไม่พบไมโครโฟนในเครื่องนี้ กรุณาเชื่อมต่อไมค์แล้วลองใหม่')
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return new Error('เปิดไมโครโฟนไม่ได้ อาจมีแอปอื่นกำลังใช้งานไมค์อยู่')
    }
  }
  return err instanceof Error ? err : new Error(String(err))
}

export async function startMicrophone(opts: {
  deviceId?: string
  onSamples: (samples: Float32Array, rms: number) => void
  onEnded?: (message: string) => void
}): Promise<MicSession> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับการรับเสียงจากไมโครโฟน')
  }

  // Construct AudioContext inside the user gesture before async awaits so Safari/Chrome don't lock it suspended.
  const context = new AudioContext()
  let stream: MediaStream | null = null
  let source: MediaStreamAudioSourceNode | null = null
  let node: AudioWorkletNode | null = null
  let stopped = false

  const baseAudio: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  }

  try {
    if (opts.deviceId) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { ...baseAudio, deviceId: { exact: opts.deviceId } },
        })
      } catch (err) {
        // Selected device was unplugged or unavailable: fall back cleanly to system default.
        if (err instanceof DOMException && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: baseAudio })
        } else {
          throw err
        }
      }
    } else {
      stream = await navigator.mediaDevices.getUserMedia({ audio: baseAudio })
    }

    const blobUrl = URL.createObjectURL(new Blob([createResamplerSource()], { type: 'text/javascript' }))
    try {
      await context.audioWorklet.addModule(blobUrl)
    } finally {
      URL.revokeObjectURL(blobUrl)
    }

    source = context.createMediaStreamSource(stream)
    node = new AudioWorkletNode(context, 'profwhisper-mic', {
      numberOfOutputs: 0,
      channelCount: 1,
      channelCountMode: 'explicit',
    })

    let flushed: (() => void) | null = null
    node.port.onmessage = ({ data }: MessageEvent<Float32Array | null>) => {
      if (data === null) {
        flushed?.()
        flushed = null
      } else if (data.length > 0 && !stopped) {
        opts.onSamples(data, rmsOf(data))
      }
    }

    const onTrackEnded = () => {
      if (!stopped) opts.onEnded?.('การเชื่อมต่อไมโครโฟนถูกตัดระหว่างบันทึก')
    }
    for (const track of stream.getAudioTracks()) {
      track.addEventListener('ended', onTrackEnded)
    }

    source.connect(node)
    if (context.state === 'suspended') {
      await context.resume()
    }

    return {
      async stop() {
        if (stopped) return
        stopped = true
        try {
          source?.disconnect()
          if (node && context.state === 'running') {
            await new Promise<void>((resolve) => {
              const timer = setTimeout(() => {
                flushed = null
                resolve()
              }, 400)
              flushed = () => {
                clearTimeout(timer)
                resolve()
              }
              node!.port.postMessage(0)
            })
          }
        } finally {
          node?.disconnect()
          stream?.getTracks().forEach((t) => t.stop())
          await context.close().catch(() => {})
        }
      },
    }
  } catch (err) {
    stream?.getTracks().forEach((t) => t.stop())
    await context.close().catch(() => {})
    throw mapMicError(err)
  }
}
