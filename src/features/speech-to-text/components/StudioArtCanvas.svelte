<script lang="ts">
  /**
   * Archival acoustic topographic relief print rendered on Canvas 2D:
   * - 26 hidden-line contour ridgelines inspired by classic acoustic/pulsar relief prints
   * - Reacts smoothly to live microphone energy (voice mode) or decoded audio loudness (file mode)
   * - Supports gentle pointer resonance across the print and stops RAF in prefers-reduced-motion or Potato mode
   */
  import { potato } from '$shared/potato.svelte'

  interface Props {
    mode: 'file' | 'voice'
    active?: boolean
    level?: number
    levels?: number[]
    banner?: boolean
  }

  let { mode, active = false, level = 0, levels = [], banner = false }: Props = $props()

  interface Cluster {
    c: number
    w: number
    h: number
    phase: number
  }

  const ROWS = 22
  const SAMPLES = 96

  // Deterministic organic vocal-ridge clusters per contour row (no random flicker across frames).
  const rowClusters: Cluster[][] = Array.from({ length: ROWS }, (_, r) => {
    const hash = (k: number) => {
      const s = Math.sin((r + 1) * 12.9898 + (k + 1) * 78.233) * 43758.5453
      return s - Math.floor(s)
    }
    const count = 2 + (r % 3)
    const clusters: Cluster[] = []
    for (let i = 0; i < count; i++) {
      clusters.push({
        c: 0.2 + hash(i * 3) * 0.6,
        w: 0.032 + hash(i * 3 + 1) * 0.055,
        h: 0.42 + hash(i * 3 + 2) * 0.65,
        phase: hash(i * 5 + 7) * Math.PI * 2,
      })
    }
    return clusters
  })

  let canvas = $state<HTMLCanvasElement>()
  let width = $state(0)
  let height = $state(0)

  let currentMode: 'file' | 'voice' = 'file'
  let isActive = false
  let isBanner = false
  let targetMic = 0
  let currentLevels: number[] = []
  let targetPointerX = 0.5
  let targetPointerY = 0.5
  let targetPointerStrength = 0

  $effect(() => {
    currentMode = mode
    isActive = active
    isBanner = banner
    targetMic = level
    currentLevels = levels
  })

  function onPointerMove(e: PointerEvent) {
    const el = e.currentTarget as HTMLElement
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    targetPointerX = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    targetPointerY = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
    targetPointerStrength = 1
  }

  function onPointerLeave() {
    targetPointerStrength = 0
  }

  $effect(() => {
    if (potato.on || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let raf = 0
    let smoothedMic = 0
    let px = 0.5
    let py = 0.5
    let pStrength = 0

    let colors = {
      paper: '#faf8f2',
      ink: '#1b1a17',
      soft: '#6e6a61',
      line: '#d7d2c6',
      warm: '#a84e2c',
    }

    const readColors = () => {
      const css = getComputedStyle(canvas!)
      colors = {
        paper: css.getPropertyValue('--art-paper').trim() || colors.paper,
        ink: css.getPropertyValue('--art-ink').trim() || colors.ink,
        soft: css.getPropertyValue('--art-ink-soft').trim() || colors.soft,
        line: css.getPropertyValue('--art-line').trim() || colors.line,
        warm: css.getPropertyValue('--art-warm').trim() || colors.warm,
      }
    }

    const sampleLoudnessProfile = (u: number): number => {
      if (!currentLevels.length) return 0
      const idx = Math.min(currentLevels.length - 1, Math.max(0, Math.floor(u * currentLevels.length)))
      const val = currentLevels[idx]
      return Number.isFinite(val) ? Math.min(1, val * 2.2) : 0
    }

    const renderFrame = (now: number) => {
      if (frame++ % 45 === 0) readColors()
      const w = width
      const h = height
      if (w <= 0 || h <= 0) return

      const dpr = devicePixelRatio || 1
      const tw = Math.round(w * dpr)
      const th = Math.round(h * dpr)
      if (canvas!.width !== tw || canvas!.height !== th) {
        canvas!.width = tw
        canvas!.height = th
      }

      const desiredMic = isActive && currentMode === 'voice' ? Math.max(0.08, targetMic) : 0
      smoothedMic += (desiredMic - smoothedMic) * (reduce.matches ? 1 : 0.14)
      px += (targetPointerX - px) * 0.12
      py += (targetPointerY - py) * 0.12
      pStrength += (targetPointerStrength - pStrength) * 0.1

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = colors.paper
      ctx.fillRect(0, 0, w, h)

      const t = reduce.matches ? 0.6 : now / 1000
      const rows = isBanner ? 11 : ROWS
      const padX = isBanner ? Math.max(20, w * 0.04) : Math.max(18, w * 0.06)
      const topY = isBanner ? h * 0.42 : h * 0.2
      const botY = isBanner ? h * 0.89 : h * 0.86
      const drawW = w - padX * 2
      const rowStep = (botY - topY) / (rows - 1)
      const maxLift = isBanner ? Math.min(34, h * 0.25) : Math.min(28, h * 0.18)
      const focalRows = isBanner ? new Set([6, 7]) : new Set([13, 14, 15])

      let inkGrad: CanvasGradient | null = null
      let warmGrad: CanvasGradient | null = null
      if (isBanner) {
        inkGrad = ctx.createLinearGradient(padX, 0, padX + drawW, 0)
        inkGrad.addColorStop(0, 'transparent')
        inkGrad.addColorStop(0.09, colors.ink)
        inkGrad.addColorStop(0.91, colors.ink)
        inkGrad.addColorStop(1, 'transparent')

        warmGrad = ctx.createLinearGradient(padX, 0, padX + drawW, 0)
        warmGrad.addColorStop(0, 'transparent')
        warmGrad.addColorStop(0.09, colors.warm)
        warmGrad.addColorStop(0.91, colors.warm)
        warmGrad.addColorStop(1, 'transparent')
      }

      const ys = new Float32Array(SAMPLES + 1)

      for (let r = 0; r < rows; r++) {
        const vNorm = r / (rows - 1)
        const baseY = topY + r * rowStep
        const clusters = rowClusters[r]
        const rowBias = Math.sin(vNorm * Math.PI)

        for (let i = 0; i <= SAMPLES; i++) {
          const u = i / SAMPLES
          const edgeEnv = Math.pow(Math.sin(u * Math.PI), 1.55)

          let ridge = 0
          for (let c = 0; c < clusters.length; c++) {
            const cl = clusters[c]
            const shift = currentMode === 'voice' ? Math.sin(t * 0.7 + cl.phase) * 0.045 : Math.sin(t * 0.25 + cl.phase) * 0.015
            const dist = (u - (cl.c + shift)) / cl.w
            ridge += cl.h * Math.exp(-dist * dist)
          }

          if (currentMode === 'file') {
            const fileVal = sampleLoudnessProfile(u)
            const shimmer = isActive ? Math.sin(u * 26 - t * 2.2 + r * 0.4) * 0.08 : 0
            ridge = ridge * (0.62 + fileVal * 0.85 + shimmer) * (0.45 + 0.55 * rowBias)
          } else {
            const centerDist = (u - 0.5) / 0.18
            const centerCrest = Math.exp(-centerDist * centerDist) * (0.35 + smoothedMic * 1.45)
            const wave = Math.sin(u * 22 - t * (isActive ? 3.2 : 0.7) + r * 0.55) * (0.06 + smoothedMic * 0.22)
            ridge = (ridge * (0.42 + smoothedMic * 0.7) + centerCrest + wave) * (0.4 + 0.6 * rowBias)
          }

          if (pStrength > 0.01) {
            const dx = (u - px) / 0.14
            const dy = (vNorm - py) / 0.22
            const cursorBump = Math.exp(-(dx * dx + dy * dy))
            ridge += cursorBump * 0.65 * pStrength
          }

          const fineRipple = Math.sin(u * 58 + r * 1.9 + t * (isActive ? 1.8 : 0.35)) * 0.045
          const lift = Math.max(0, ridge + fineRipple) * edgeEnv * maxLift
          ys[i] = baseY - lift
        }

        // Hidden-line occlusion fill so foreground curves cover ridges behind them
        ctx.beginPath()
        ctx.moveTo(padX, baseY + rowStep * 2.2)
        for (let i = 0; i <= SAMPLES; i++) {
          ctx.lineTo(padX + (i / SAMPLES) * drawW, ys[i])
        }
        ctx.lineTo(padX + drawW, baseY + rowStep * 2.2)
        ctx.closePath()
        ctx.fillStyle = colors.paper
        ctx.fill()

        // Crisp contour ink stroke
        ctx.beginPath()
        for (let i = 0; i <= SAMPLES; i++) {
          const x = padX + (i / SAMPLES) * drawW
          if (i === 0) ctx.moveTo(x, ys[i])
          else ctx.lineTo(x, ys[i])
        }
        const isWarm = focalRows.has(r)
        ctx.strokeStyle = isBanner ? (isWarm ? warmGrad! : inkGrad!) : isWarm ? colors.warm : colors.ink
        ctx.lineWidth = isWarm ? 1.3 : 0.8 + vNorm * 0.35
        ctx.globalAlpha = isWarm ? 0.82 : isBanner ? 0.16 + vNorm * 0.56 : 0.25 + vNorm * 0.62
        ctx.stroke()
        ctx.globalAlpha = 1
      }

      // Whisper-quiet archival print border & registration crosshairs (omitted in banner mode)
      if (!isBanner) {
        ctx.save()
        ctx.strokeStyle = colors.line
        ctx.lineWidth = 1
        ctx.globalAlpha = 0.7
        ctx.strokeRect(10.5, 10.5, Math.max(0, w - 21), Math.max(0, h - 21))
        ctx.strokeStyle = colors.soft
        ctx.globalAlpha = 0.35
        ctx.beginPath()
        ctx.moveTo(16, 20)
        ctx.lineTo(24, 20)
        ctx.moveTo(20, 16)
        ctx.lineTo(20, 24)
        ctx.moveTo(w - 24, h - 20)
        ctx.lineTo(w - 16, h - 20)
        ctx.moveTo(w - 20, h - 24)
        ctx.lineTo(w - 20, h - 16)
        ctx.stroke()
        ctx.restore()
      }
    }

    const tick = (now: number) => {
      renderFrame(now)
      if (!reduce.matches) {
        raf = requestAnimationFrame(tick)
      }
    }

    if (reduce.matches) {
      currentMode = mode
      currentLevels = levels
      if (width > 0 && height > 0) renderFrame(performance.now())
    } else {
      raf = requestAnimationFrame(tick)
    }

    return () => cancelAnimationFrame(raf)
  })
</script>

{#if !potato.on}
  <div
    class="print-canvas"
    class:banner
    bind:clientWidth={width}
    bind:clientHeight={height}
    onpointermove={onPointerMove}
    onpointerleave={onPointerLeave}
    aria-hidden="true"
  >
    <canvas bind:this={canvas}></canvas>
    <div class="paper-grain"></div>
  </div>
{/if}

<style>
  .print-canvas {
    position: relative;
    width: 100%;
    aspect-ratio: 2 / 1;
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--art-paper);
    border: 1px solid var(--art-line);
    cursor: crosshair;
  }

  .print-canvas.banner {
    aspect-ratio: auto;
    height: 184px;
    border-radius: 0;
    border: 0;
  }

  @media (max-width: 600px) {
    .print-canvas.banner {
      height: 152px;
    }
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }

  .paper-grain {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0.045;
    mix-blend-mode: multiply;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.9'/%3E%3C/svg%3E");
  }

  @media (prefers-color-scheme: dark) {
    .paper-grain {
      opacity: 0.035;
      mix-blend-mode: screen;
    }
  }
</style>
