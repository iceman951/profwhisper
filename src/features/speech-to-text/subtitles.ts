import type { Segment } from './protocol'

/** Plain text, one segment per line. */
export function toTxt(segments: Segment[], fallbackText: string): string {
  if (segments.length === 0) return fallbackText.trim() + '\n'
  return segments.map((s) => s.text.trim()).filter(Boolean).join('\n') + '\n'
}

/** SubRip subtitles (.srt) — opens in VLC, YouTube, Premiere, CapCut, etc. */
export function toSrt(segments: Segment[], duration: number): string {
  return (
    segments
      .map((s, i) => {
        const end = s.end ?? duration
        return `${i + 1}\n${timestamp(s.start, ',')} --> ${timestamp(end, ',')}\n${s.text.trim()}\n`
      })
      .join('\n')
  )
}

/** WebVTT subtitles (.vtt) — for <video> on the web. */
export function toVtt(segments: Segment[], duration: number): string {
  const cues = segments
    .map((s) => `${timestamp(s.start, '.')} --> ${timestamp(s.end ?? duration, '.')}\n${s.text.trim()}\n`)
    .join('\n')
  return `WEBVTT\n\n${cues}`
}

/** 3.5 -> "00:00:03,500" */
export function timestamp(seconds: number, msSeparator: ',' | '.'): string {
  const ms = Math.max(0, Math.round(seconds * 1000))
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  const s = Math.floor((ms % 60_000) / 1000)
  const pad = (n: number, len = 2) => String(n).padStart(len, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)}${msSeparator}${pad(ms % 1000, 3)}`
}
