<script lang="ts">
  /**
   * 2D progress view while a file is transcribed: the recording's waveform, with a play head at the spot
   * the model is listening to. Bars behind the head are done (dark), bars ahead are waiting (light),
   * bars around the head move to show work is happening, and parts of a long file not read yet shimmer.
   * Plain canvas 2D, monochrome from the theme's CSS variables; calm when the user prefers reduced motion.
   * Potato mode draws a plain bar of blocks instead (no canvas, nothing runs between updates).
   */
  import { formatDuration } from '$shared/format'
  import { potato } from '$shared/potato.svelte'
  import type { SpeechToText } from '../stt.svelte'

  let { stt }: { stt: SpeechToText } = $props()

  const HEIGHT = 72
  const BAR = 3
  const STEP = 5 // bar + gap, px

  let canvas = $state<HTMLCanvasElement>()
  let width = $state(0)
  // The head eases toward the real progress so it glides instead of jumping when a window finishes.
  let shown = $state(0)

  const target = $derived(stt.phase === 'transcribing' ? stt.progress : 0)
  const count = $derived(Math.max(24, Math.floor(width / STEP)))

  /** Loudness per bar (NaN = not read yet), stretched to 0.2..1 so quiet and busy stretches stand apart. */
  const bars = $derived.by(() => {
    const { levels, duration } = stt
    const out = new Float32Array(count).fill(NaN)
    if (!levels.length || !(duration > 0)) return out
    for (let i = 0; i < count; i++) {
      const from = Math.floor((i / count) * levels.length)
      const to = Math.max(from + 1, Math.floor(((i + 1) / count) * levels.length))
      let sum = 0
      let n = 0
      for (let s = from; s < to && s < levels.length; s++) {
        if (!Number.isNaN(levels[s])) {
          sum += levels[s]
          n++
        }
      }
      if (n) out[i] = Math.sqrt(sum / n)
    }
    let lo = Infinity
    let hi = 0
    for (const v of out) {
      if (Number.isNaN(v)) continue
      lo = Math.min(lo, v)
      hi = Math.max(hi, v)
    }
    for (let i = 0; i < count; i++) {
      if (!Number.isNaN(out[i])) out[i] = hi > lo ? 0.2 + (0.8 * (out[i] - lo)) / (hi - lo) : 0.6
    }
    return out
  })

  $effect(() => {
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    let colors = { done: '#18181b', todo: '#d1d5db' }
    let frame = 0
    let last = performance.now()
    let raf = 0

    const readColors = () => {
      const css = getComputedStyle(canvas!)
      colors = {
        done: css.getPropertyValue('--text').trim() || colors.done,
        todo: css.getPropertyValue('--border-strong').trim() || colors.todo,
      }
    }

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      if (frame++ % 30 === 0) readColors()
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      shown = reduce.matches ? target : shown + (target - shown) * Math.min(1, dt * 3)

      const dpr = devicePixelRatio || 1
      const w = width
      if (canvas!.width !== Math.round(w * dpr)) {
        canvas!.width = Math.round(w * dpr)
        canvas!.height = Math.round(HEIGHT * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, HEIGHT)

      const t = reduce.matches ? 0 : now / 1000
      const mid = HEIGHT / 2
      const step = w / count
      const headX = shown * w
      const working = stt.phase === 'transcribing'

      // Soft sweep just behind the head.
      if (working && headX > 0) {
        const grad = ctx.createLinearGradient(headX - 48, 0, headX, 0)
        grad.addColorStop(0, 'transparent')
        grad.addColorStop(1, colors.todo)
        ctx.globalAlpha = 0.35
        ctx.fillStyle = grad
        ctx.fillRect(Math.max(0, headX - 48), 0, Math.min(48, headX), HEIGHT)
        ctx.globalAlpha = 1
      }

      for (let i = 0; i < count; i++) {
        const cx = i * step + step / 2
        const level = bars[i]
        if (Number.isNaN(level)) {
          // Not read yet: a dot that shimmers in a slow travelling wave.
          ctx.globalAlpha = 0.45 + 0.35 * Math.sin(t * 3 - i * 0.35)
          ctx.fillStyle = colors.todo
          ctx.beginPath()
          ctx.roundRect(cx - BAR / 2, mid - 2, BAR, 4, 1.5)
          ctx.fill()
          ctx.globalAlpha = 1
          continue
        }
        let h = Math.max(4, level * (HEIGHT - 14))
        const near = working && Math.abs(cx - headX) < step * 5
        if (near) h *= 0.75 + 0.25 * Math.abs(Math.sin(t * 8 + i * 1.7))
        ctx.fillStyle = cx <= headX || near ? colors.done : colors.todo
        ctx.globalAlpha = near && cx > headX ? 0.55 : 1
        ctx.beginPath()
        ctx.roundRect(cx - BAR / 2, mid - h / 2, BAR, h, 1.5)
        ctx.fill()
        ctx.globalAlpha = 1
      }

      // The play head.
      if (working) {
        const x = Math.min(Math.max(headX, 1), w - 1)
        ctx.fillStyle = colors.done
        ctx.fillRect(x - 1, 4, 2, HEIGHT - 8)
        const pulse = 3 + (reduce.matches ? 0 : Math.sin(t * 5))
        ctx.beginPath()
        ctx.arc(x, 4, pulse, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  })
</script>

<div
  class="wave"
  role="progressbar"
  aria-label="กำลังแปลงเสียง"
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={stt.phase === 'transcribing' ? Math.round(stt.progress * 100) : undefined}
>
  {#if potato.on}
    <div class="blocks"><div class="blocks-fill" style:width="{Math.round(target * 100)}%"></div></div>
  {:else}
    <div bind:clientWidth={width}>
      <canvas bind:this={canvas} style:height="{HEIGHT}px"></canvas>
    </div>
  {/if}
  <div class="times">
    <span>
      {stt.phase === 'transcribing' && stt.duration > 0
        ? `กำลังฟังช่วง ${formatDuration((potato.on ? target : shown) * stt.duration)}`
        : 'กำลังเตรียมเสียง…'}
    </span>
    {#if stt.duration > 0}<span>{formatDuration(stt.duration)}</span>{/if}
  </div>
</div>

<style>
  .wave {
    display: grid;
    gap: 6px;
    padding: 12px 14px 10px;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    border: 1px solid var(--border);
  }

  canvas {
    display: block;
    width: 100%;
  }

  .times {
    display: flex;
    justify-content: space-between;
    font-size: 0.76rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  :global(html.potato) .wave {
    padding: 0;
    border: 0;
    background: transparent;
  }

  .blocks {
    height: 22px;
    padding: 2px;
    background: #ffffff;
    border: 2px solid;
    border-color: var(--bevel-in);
  }

  .blocks-fill {
    height: 100%;
    background: repeating-linear-gradient(90deg, #000080 0 10px, transparent 10px 12px);
  }
</style>
