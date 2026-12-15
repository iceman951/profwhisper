<script lang="ts">
  /**
   * Precision studio oscilloscope & peak-envelope visualizer for live microphone capture:
   * - Architectural dB graticule lines
   * - Fine rolling amplitude stems with warm-ink transient peak ticks
   * - Single clean harmonic waveform trace responding to microphone level
   * - Potato mode renders a plain XP segmented progress bar (zero canvas/RAF).
   */
  import { potato } from '$shared/potato.svelte'

  interface Props {
    level: number
    active: boolean
    finalizing?: boolean
  }

  let { level, active, finalizing = false }: Props = $props()

  const HEIGHT = 86
  const HISTORY_LEN = 64
  const meterPct = $derived(active ? Math.max(4, Math.round(level * 100)) : 0)

  let canvas = $state<HTMLCanvasElement>()
  let width = $state(0)
  let currentLevel = 0
  let isActive = false
  let isFinalizing = false

  $effect(() => {
    currentLevel = level
    isActive = active
    isFinalizing = finalizing
  })

  $effect(() => {
    if (potato.on || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const history = new Float32Array(HISTORY_LEN)
    let smoothed = 0
    let lastSampleAt = 0
    let frame = 0
    let raf = 0

    let colors = {
      ink: '#1b1a17',
      soft: '#6e6a61',
      line: '#d7d2c6',
      warm: '#a84e2c',
      dot: '#22c55e',
    }

    const readColors = () => {
      const css = getComputedStyle(canvas!)
      colors = {
        ink: css.getPropertyValue('--art-ink').trim() || colors.ink,
        soft: css.getPropertyValue('--art-ink-soft').trim() || colors.soft,
        line: css.getPropertyValue('--art-line').trim() || colors.line,
        warm: css.getPropertyValue('--art-warm').trim() || colors.warm,
        dot: css.getPropertyValue('--dot-green').trim() || colors.dot,
      }
    }

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      if (frame++ % 30 === 0) readColors()

      const w = width
      if (w <= 0) return

      const dpr = devicePixelRatio || 1
      const targetW = Math.round(w * dpr)
      const targetH = Math.round(HEIGHT * dpr)
      if (canvas!.width !== targetW || canvas!.height !== targetH) {
        canvas!.width = targetW
        canvas!.height = targetH
      }

      const targetLevel = isActive ? Math.max(0.05, currentLevel) : isFinalizing ? 0.1 : 0
      smoothed += (targetLevel - smoothed) * (reduce.matches ? 0.4 : 0.18)

      if (now - lastSampleAt >= 70) {
        lastSampleAt = now
        history.copyWithin(0, 1)
        history[HISTORY_LEN - 1] = smoothed
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, HEIGHT)

      const mid = HEIGHT / 2
      const t = reduce.matches ? 0 : now / 1000

      // Oscilloscope graticule lines
      ctx.save()
      ctx.strokeStyle = colors.line
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, mid)
      ctx.lineTo(w, mid)
      for (const offset of [-22, 22]) {
        ctx.moveTo(0, mid + offset)
        ctx.lineTo(w, mid + offset)
      }
      for (let g = 1; g < 4; g++) {
        const gx = Math.round((w * g) / 4) + 0.5
        ctx.moveTo(gx, 6)
        ctx.lineTo(gx, HEIGHT - 6)
      }
      ctx.globalAlpha = 0.55
      ctx.stroke()
      ctx.restore()

      // Rolling hairline amplitude stems + peak caps
      const stepX = w / HISTORY_LEN
      const stemW = 1.6
      for (let i = 0; i < HISTORY_LEN; i++) {
        const v = history[i]
        const cx = i * stepX + stepX / 2
        const recency = i / (HISTORY_LEN - 1)
        const halfH = Math.max(2, v * (mid - 8))
        ctx.save()
        ctx.fillStyle = colors.ink
        ctx.globalAlpha = 0.14 + recency * 0.42
        ctx.fillRect(cx - stemW / 2, mid - halfH, stemW, halfH * 2)
        if (v > 0.28) {
          ctx.fillStyle = colors.warm
          ctx.globalAlpha = 0.45 + recency * 0.45
          ctx.fillRect(cx - stemW / 2, mid - halfH - 2, stemW, 2)
        }
        ctx.restore()
      }

      // Single crisp live oscilloscope trace
      ctx.save()
      ctx.strokeStyle = colors.ink
      ctx.lineWidth = 1.4
      ctx.globalAlpha = 0.88
      ctx.beginPath()
      const amp = isFinalizing ? 5 : 2.5 + smoothed * 24
      for (let x = 0; x <= w; x += 3) {
        const norm = x / Math.max(1, w)
        const env = Math.sin(norm * Math.PI)
        const carrier = Math.sin(norm * Math.PI * 5 - t * 5.2) * 0.72 + Math.sin(norm * Math.PI * 11 - t * 3.1) * 0.28
        const y = mid + carrier * amp * env
        if (x === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
      ctx.restore()

      // Live signal pin
      ctx.save()
      ctx.fillStyle = isActive ? colors.dot : colors.warm
      ctx.beginPath()
      ctx.arc(w - 5, mid, 2.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  })
</script>

{#if potato.on}
  <div class="xp-meter" aria-hidden="true">
    <div class="xp-meter-fill" style:width="{meterPct}%"></div>
  </div>
{:else}
  <div class="viz-stage" aria-hidden="true">
    <div class="viz-canvas-wrap" bind:clientWidth={width}>
      <canvas bind:this={canvas} style:height="{HEIGHT}px"></canvas>
    </div>
    <div class="viz-scale">
      <span>-48 dB</span>
      <span class="viz-tag">{finalizing ? 'กำลังสรุปเสียงช่วงท้าย' : 'กำลังรับสัญญาณเสียง'}</span>
      <span>0 dB</span>
    </div>
  </div>
{/if}

<style>
  .viz-stage {
    display: grid;
    gap: 4px;
    padding: 10px 12px 8px;
    border-radius: var(--radius-md);
    background: var(--art-paper);
    border: 1px solid var(--border);
  }

  .viz-canvas-wrap {
    width: 100%;
    overflow: hidden;
  }

  canvas {
    display: block;
    width: 100%;
  }

  .viz-scale {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.72rem;
    color: var(--art-ink-soft);
    font-variant-numeric: tabular-nums;
  }

  .viz-tag {
    font-weight: 500;
  }

  .xp-meter {
    height: 14px;
    padding: 1px;
    border: 1px solid #686868;
    border-radius: 3px;
    background: #ffffff;
  }

  .xp-meter-fill {
    height: 100%;
    border-radius: 1px;
    background: var(--xp-chunks);
  }
</style>
