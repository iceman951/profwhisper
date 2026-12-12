/**
 * Long recordings (up to many hours): decode a few minutes at a time with ffmpeg.wasm, reading straight
 * from the File on disk, so memory stays flat however long the recording is.
 * (Decoding 6 h in one go would need 1.4 GB just for the 16 kHz samples, and far more inside the browser's decoder.)
 *
 * Worker-only. The ffmpeg core (~32 MB, too big for Cloudflare Pages) is fetched from jsDelivr the first time
 * a long file comes in, then the browser caches it. Only short files skip it: the browser decodes those itself.
 */
import { SAMPLE_RATE } from './audio'

const CORE_VERSION = '0.12.10'
const CORE_URL = `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VERSION}/dist/esm/ffmpeg-core.js`

/** The parts of the Emscripten module we use. */
interface FFmpegCore {
  FS: {
    mkdir(path: string): void
    mount(type: unknown, opts: unknown, path: string): void
    unmount(path: string): void
    readFile(path: string): Uint8Array
    unlink(path: string): void
    analyzePath(path: string): { exists: boolean }
    filesystems: { WORKERFS: unknown }
  }
  exec(...args: string[]): number
  ffprobe(...args: string[]): number
  reset(): void
  setLogger(fn: (log: { type: string; message: string }) => void): void
}

let corePromise: Promise<FFmpegCore> | null = null

function loadCore(): Promise<FFmpegCore> {
  corePromise ??= import(/* @vite-ignore */ CORE_URL)
    .then((mod: { default: () => Promise<FFmpegCore> }) => mod.default())
    .catch((err) => {
      corePromise = null // let the next file try again
      console.error(err)
      throw new Error('โหลดตัวอ่านไฟล์เสียงยาวไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง')
    })
  return corePromise
}

const DIR = '/input'
const INPUT = `${DIR}/audio`
const PART_DIR = '/part'
const PART = `${PART_DIR}/audio`
const OUTPUT = '/section.f32'
const INDEX = '/index.csv'

/**
 * Bare streams (no index in the file): ffmpeg can only reach a time by reading everything before it,
 * which makes late sections slow and memory hungry. For these we build a small time -> byte index once,
 * then hand ffmpeg the file from just before each section.
 */
const UNINDEXED = new Set(['mp3', 'aac'])
/** Start that much early, so the decoder is warmed up (MP3 frames borrow bits from earlier frames). */
const WARMUP_S = 1

/** Every ~1 s of a bare stream: where its packets start in the file. */
interface ByteIndex {
  format: string
  times: number[]
  positions: number[]
  /** Time of the last packet: a better length than the header's guess for bare streams. */
  end: number
  /** Where the file's timeline starts (MP3 encoder delay); a slice starts at 0 instead. */
  startTime: number
}

export class LongAudio {
  private constructor(
    private core: FFmpegCore,
    private file: File,
    private logs: string[],
    /** Seconds. */
    readonly duration: number,
    private index: ByteIndex | null,
  ) {}

  /** Mount the file (no copy: ffmpeg reads slices of it on demand) and find its length. */
  static async open(file: File): Promise<LongAudio> {
    const core = await loadCore()
    const logs: string[] = []
    core.setLogger(({ message }) => {
      logs.push(message)
      if (logs.length > 200) logs.splice(0, 100)
    })
    mount(core, DIR, file)

    const { duration, format, startTime } = probe(core, logs)
    if (!(duration > 0)) {
      core.FS.unmount(DIR)
      throw new Error('เปิดไฟล์เสียงนี้ไม่ได้ ลองไฟล์ .mp3, .m4a, .wav หรือ .webm')
    }
    const index = UNINDEXED.has(format) ? buildIndex(core, format, startTime) : null
    return new LongAudio(core, file, logs, index?.end ?? duration, index)
  }

  /** 16 kHz mono samples of [start, start + seconds). Shorter at the end of the file. */
  read(start: number, seconds: number): Float32Array {
    const { core, index } = this
    let input = INPUT
    let seek = start
    let format: string[] = []
    // Bare stream: start from the indexed packet just before the section instead of the top of the file.
    const i = index ? lastAtOrBefore(index.times, start - WARMUP_S) : -1
    if (index && i > 0) {
      mount(core, PART_DIR, this.file.slice(index.positions[i]))
      input = PART
      seek = start - index.times[i] + index.startTime
      format = ['-f', index.format]
    }
    this.logs.length = 0
    const rc = run(core, () =>
      core.exec(
        '-v', 'error',
        '-ss', seek.toFixed(3),
        '-t', seconds.toFixed(3),
        ...format,
        '-i', input,
        '-vn', '-ac', '1', '-ar', String(SAMPLE_RATE),
        '-f', 'f32le', OUTPUT,
      ),
    )
    if (rc !== 0) {
      console.error(this.logs.join('\n'))
      throw new Error('อ่านไฟล์เสียงช่วงนี้ไม่ได้ ไฟล์อาจเสีย')
    }
    const bytes = core.FS.readFile(OUTPUT)
    core.FS.unlink(OUTPUT)
    return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 2)
  }

  close() {
    for (const dir of [DIR, PART_DIR]) {
      try {
        this.core.FS.unmount(dir)
      } catch {
        /* not mounted */
      }
    }
  }
}

/** Show `blob` to ffmpeg as <dir>/audio. Nothing is copied: ffmpeg reads slices of it on demand. */
function mount(core: FFmpegCore, dir: string, blob: Blob) {
  if (core.FS.analyzePath(dir).exists) {
    try {
      core.FS.unmount(dir)
    } catch {
      /* a plain directory */
    }
  } else core.FS.mkdir(dir)
  core.FS.mount(core.FS.filesystems.WORKERFS, { blobs: [{ name: 'audio', data: blob }] }, dir)
}

/** Index of the last element <= value (times are ascending), or -1. */
function lastAtOrBefore(times: number[], value: number): number {
  let lo = 0
  let hi = times.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= value) {
      found = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return found
}

/** One pass over the packets (no decoding): keep the byte position of one packet per second. */
function buildIndex(core: FFmpegCore, format: string, startTime: number): ByteIndex | null {
  run(core, () =>
    core.ffprobe('-v', 'error', '-select_streams', 'a:0', '-show_entries', 'packet=pts_time,pos', '-of', 'csv=p=0', '-o', INDEX, INPUT),
  )
  if (!core.FS.analyzePath(INDEX).exists) return null
  const csv = new TextDecoder().decode(core.FS.readFile(INDEX))
  core.FS.unlink(INDEX)
  const times: number[] = []
  const positions: number[] = []
  let next = 0
  let end = 0
  for (let at = 0; at < csv.length; ) {
    let eol = csv.indexOf('\n', at)
    if (eol < 0) eol = csv.length
    const [t, pos] = csv.slice(at, eol).split(',')
    const time = Number(t)
    if (Number.isFinite(time)) end = Math.max(end, time)
    if (time >= next && pos && Number.isFinite(time)) {
      times.push(time)
      positions.push(Number(pos))
      next = time + 1
    }
    at = eol + 1
  }
  return times.length > 1 ? { format, times, positions, end: end - startTime, startTime } : null
}

function run(core: FFmpegCore, fn: () => number): number {
  try {
    return fn()
  } finally {
    core.reset()
  }
}

/**
 * Length in seconds and container format. The length comes from the header, or from reading the whole file
 * without decoding when the header has none (e.g. browser-recorded .webm).
 */
function probe(core: FFmpegCore, logs: string[]): { duration: number; format: string; startTime: number } {
  logs.length = 0
  run(core, () =>
    core.ffprobe('-v', 'error', '-show_entries', 'format=duration,format_name,start_time', '-of', 'default=nw=1', INPUT),
  )
  const field = (name: string) => logs.find((l) => l.startsWith(`${name}=`))?.slice(name.length + 1) ?? ''
  const format = field('format_name')
  const startTime = Number(field('start_time')) || 0
  const fromHeader = Number(field('duration'))
  if (fromHeader > 0) return { duration: fromHeader, format, startTime }

  logs.length = 0
  run(core, () => core.exec('-i', INPUT, '-vn', '-c', 'copy', '-f', 'null', '-'))
  const times = logs.join('\n').match(/time=\s*(\d+):(\d+):(\d+(?:\.\d+)?)/g) ?? []
  const last = times.at(-1)?.match(/(\d+):(\d+):(\d+(?:\.\d+)?)/)
  return { duration: last ? Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]) : NaN, format, startTime }
}

/**
 * Where to end a section: the quietest 0.1 s inside [from, samples.length), so a cut doesn't split a word.
 * Returns a sample index.
 */
export function quietCut(samples: Float32Array, from: number): number {
  const win = SAMPLE_RATE / 10
  let best = samples.length
  let bestEnergy = Infinity
  for (let i = from; i + win <= samples.length; i += win / 2) {
    let e = 0
    for (let j = i; j < i + win; j++) e += samples[j] * samples[j]
    if (e < bestEnergy) {
      bestEnergy = e
      best = i + win / 2
    }
  }
  return best
}
