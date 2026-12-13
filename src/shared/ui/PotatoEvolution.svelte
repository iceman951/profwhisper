<script lang="ts">
  import { onDestroy, onMount } from 'svelte'

  export type EvolutionDirection = 'evolve' | 'devolve'

  interface Props {
    /** 'evolve': potato -> normal (0→1→2→3). 'devolve': normal -> potato (3→2→1→0). */
    direction: EvolutionDirection
    /** Called when the background should begin smoothly cross-fading to the target mode. */
    onSwap: (immediate?: boolean) => void
    /** Called right as the overlay begins fading out so the page un-blurs in lockstep. */
    onExitStart?: () => void
    /** Called once the full animation finishes (or is skipped by click / Escape). */
    onDone: () => void
  }

  let { direction, onSwap, onExitStart, onDone }: Props = $props()

  const STAGES = [
    { id: 'potato', label: 'มันฝรั่ง' },
    { id: 'battery', label: 'แบตมันฝรั่ง' },
    { id: 'xp', label: 'คอมยุค XP' },
    { id: 'super', label: 'เครื่องแรง AI' },
  ] as const


  /** Each card's own tilt while it waits on the ring, so the ring looks scattered rather than drilled. */
  const RING_TILT = [-9, 7, -6, 10]

  type Phase = 'intro' | 'morph' | 'climax' | 'reveal' | 'exit'

  const seq = $derived(direction === 'evolve' ? [0, 1, 2, 3] : [3, 2, 1, 0])

  let stepIndex = $state(0)
  let morphing = $state(false)
  let bloom = $state(false)
  let fallbackVeil = $state(false)
  let pulseKey = $state(0)
  let phase = $state<Phase>('intro')
  let swapped = false
  let finished = false
  const timers: ReturnType<typeof setTimeout>[] = []

  const stageIndex = $derived(seq[stepIndex])
  const supportsViewTransition = typeof document !== 'undefined' && 'startViewTransition' in document

  function later(ms: number, fn: () => void) {
    const id = setTimeout(fn, ms)
    timers.push(id)
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id)
    timers.length = 0
  }

  function commitSwap(immediate = false) {
    if (swapped) return
    swapped = true
    onSwap(immediate)
  }

  function finish() {
    if (finished) return
    finished = true
    clearTimers()
    commitSwap(true)
    onDone()
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      finish()
    }
  }

  onMount(() => {
    stepIndex = 0
    phase = 'intro'

    // Step 0 -> 1: gentle soft dissolve & glow
    later(280, () => {
      phase = 'morph'
      morphing = true
    })
    later(400, () => {
      stepIndex = 1
      pulseKey += 1
    })
    later(490, () => {
      morphing = false
    })

    // Step 1 -> 2: smooth transition
    later(730, () => {
      morphing = true
    })
    later(850, () => {
      stepIndex = 2
      pulseKey += 1
    })
    later(940, () => {
      morphing = false
    })

    // Step 2 -> 3: calm climax swell + smooth 620ms background cross-dissolve behind the card
    later(1060, () => {
      phase = 'climax'
      morphing = true
      bloom = true
      if (supportsViewTransition) {
        commitSwap()
      } else {
        fallbackVeil = true
      }
    })
    later(1260, () => {
      stepIndex = 3
      if (!supportsViewTransition) {
        commitSwap()
      }
      pulseKey += 1
    })

    // Gentle reveal of final form while background finishes dissolving smoothly
    later(1380, () => {
      morphing = false
      phase = 'reveal'
      fallbackVeil = false
    })
    later(1580, () => {
      bloom = false
    })

    // Smooth fade out + un-blur in lockstep to reveal the new theme
    later(1900, () => {
      phase = 'exit'
      onExitStart?.()
    })
    later(2180, () => {
      finish()
    })
  })

  onDestroy(() => {
    clearTimers()
  })

  // No text on screen (Ice): the headline is only announced to screen readers.
  const headline = $derived(
    phase === 'reveal' || phase === 'exit' ? 'สำเร็จ!' : direction === 'evolve' ? 'วิวัฒนาการ…' : 'ย้อนวิวัฒนาการ…',
  )
</script>

<svelte:window onkeydown={handleKeydown} />

<!-- Each stage is a card. The current one sits big and sharp in the middle; the others circle it on a ring, small,
     tilted and soft. Every step the ring turns a quarter and the next card spirals in to the middle; at the end the ring
     is pulled into the last card, which then dissolves into the new look. -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="evo-overlay"
  class:evolve={direction === 'evolve'}
  class:devolve={direction === 'devolve'}
  class:climax={phase === 'climax'}
  class:reveal={phase === 'reveal'}
  class:exit={phase === 'exit'}
  class:fallback-veil={fallbackVeil}
  class:xp={stageIndex < 3}
  data-stage={stageIndex}
  data-potato-evo=""
  role="status"
  aria-live="polite"
  aria-label={headline}
  onclick={finish}
>
  <div class="evo-panel">
    <div class="evo-bloom" class:active={bloom} aria-hidden="true"></div>

    <div class="evo-deck" class:morphing aria-hidden="true">
      {#each STAGES as st, idx (st.id)}
        {@const pos = seq.indexOf(idx)}
        {@const offset = pos - stepIndex}
        {@const angle = offset * 90}
        <article
          class="art-card"
          class:front={offset === 0}
          class:hero={offset === 0 && phase === 'reveal'}
          data-stage={idx}
          data-offset={offset}
          style="--d: {pos}; --a: {angle}deg; --b: {offset === 0 ? 0 : -angle + RING_TILT[idx]}deg"
        >
          <div class="art-cover">
            <div class="art-streaks"></div>
            {#if idx === 0}
              <!-- STAGE 0: Raw organic form (potato) — lumpy blob, uneven layers -->
              <svg viewBox="0 0 220 220" class="stage-svg abs-0" aria-hidden="true">
                <path
                  class="abs-fill-soft"
                  d="M66 136 C56 104, 80 72, 118 70 C150 68, 172 90, 172 118 C172 148, 146 168, 112 168 C86 168, 72 156, 66 136 Z"
                  transform="translate(8 6)"
                />
                <path
                  class="abs-fill abs-line"
                  d="M54 124 C46 90, 74 60, 112 60 C146 60, 168 82, 168 110 C168 142, 144 162, 110 162 C80 162, 60 150, 54 124 Z"
                />
                <circle class="abs-dot" cx="88" cy="96" r="4" />
                <circle class="abs-dot" cx="134" cy="128" r="3" />
                <circle class="abs-dot" cx="104" cy="138" r="2.4" />
              </svg>
            {:else if idx === 1}
              <!-- STAGE 1: Charged form (battery) — smoother blob with a glowing core -->
              <svg viewBox="0 0 220 220" class="stage-svg abs-1" aria-hidden="true">
                <path
                  class="abs-fill abs-line"
                  d="M52 116 C48 84, 76 58, 112 58 C144 58, 168 80, 168 110 C168 140, 144 162, 110 162 C78 162, 55 144, 52 116 Z"
                />
                <circle class="abs-ring-dash" cx="110" cy="110" r="32" />
                <circle class="abs-core" cx="110" cy="110" r="14" />
                <path class="abs-spark" d="M30 104 L40 110 L30 116" />
                <path class="abs-spark" d="M190 104 L180 110 L190 116" />
                <path class="abs-spark" d="M104 34 L110 24 L116 34" />
              </svg>
            {:else if idx === 2}
              <!-- STAGE 2: Structured form (retro PC) — rigid frame, pixel grid -->
              <svg viewBox="0 0 220 220" class="stage-svg abs-2" aria-hidden="true">
                <rect class="abs-fill abs-line" x="52" y="52" width="116" height="116" rx="14" />
                {#each [0, 1, 2] as row (row)}
                  {#each [0, 1, 2] as col (col)}
                    <rect
                      class="abs-pixel"
                      x={70 + col * 28}
                      y={70 + row * 28}
                      width="24"
                      height="24"
                      rx="4"
                      style="opacity: {[0.9, 0.35, 0.6, 0.2, 0.75, 0.45, 0.55, 0.15, 0.85][row * 3 + col]}"
                    />
                  {/each}
                {/each}
                <line class="abs-line" x1="80" y1="186" x2="140" y2="186" />
              </svg>
            {:else}
              <!-- STAGE 3: Refined form (AI) — perfect orb, orbits, a clean wave -->
              <svg viewBox="0 0 220 220" class="stage-svg abs-3" aria-hidden="true">
                <defs>
                  <radialGradient id="pe-orb-grad" cx="38%" cy="34%" r="72%">
                    <stop offset="0%" stop-color="var(--evo-glow)" stop-opacity="0.55" />
                    <stop offset="100%" stop-color="var(--evo-glow)" stop-opacity="0.08" />
                  </radialGradient>
                </defs>
                <g class="abs-orbit">
                  <ellipse class="abs-orbit-line" cx="110" cy="110" rx="88" ry="30" transform="rotate(-24 110 110)" />
                  <circle class="abs-core" cx="190" cy="74" r="5" />
                </g>
                <g class="abs-orbit abs-orbit-rev">
                  <ellipse class="abs-orbit-line" cx="110" cy="110" rx="86" ry="24" transform="rotate(32 110 110)" />
                </g>
                <circle class="abs-line" cx="110" cy="110" r="56" fill="url(#pe-orb-grad)" />
                <path
                  class="abs-wave"
                  d="M64 110 C76 110, 80 88, 92 88 C104 88, 106 132, 118 132 C130 132, 134 98, 144 98 C150 98, 152 110, 156 110"
                />
              </svg>
            {/if}
          </div>
        </article>
      {/each}
    </div>

  </div>
</div>
<style>
  .evo-overlay {
    /* Panel palette. Defaults are the normal (modern) look, worn by the AI stage. */
    --evo-glow: #22c55e;
    --evo-panel-bg: #f7f7f9;
    --evo-panel-border: rgba(24, 24, 27, 0.08);
    --evo-ink: #18181b;
    --evo-ink-soft: #52525b;
    /* A soft spring (about 8% overshoot): cards glide, slightly pass their spot and settle. */
    --evo-spring: linear(0, 0.024, 0.085, 0.173, 0.276, 0.387, 0.498, 0.604, 0.702, 0.789, 0.864, 0.927, 0.978, 1.017, 1.046, 1.065, 1.077, 1.083, 1.083, 1.08, 1.074, 1.066, 1.057, 1.047, 1.038, 1.03, 1.022, 1.015, 1.009, 1.004, 1, 0.997, 0.995, 0.994, 0.993, 0.993, 0.994, 0.995, 0.997, 0.999, 1);

    position: fixed;
    inset: 0;
    z-index: 9999;
    view-transition-name: potato-evo;
    display: grid;
    place-items: center;
    padding: 20px;
    background: rgba(15, 20, 28, 0.14);
    cursor: pointer;
    user-select: none;
    transition: background-color 420ms ease;
    animation: evo-fade-in 240ms ease-out both;
  }

  .evo-overlay.fallback-veil {
    background: rgba(15, 20, 28, 0.86);
  }

  @media (prefers-color-scheme: dark) {
    .evo-overlay {
      --evo-glow: #4ade80;
      --evo-panel-bg: #0e0e11;
      --evo-panel-border: rgba(255, 255, 255, 0.09);
      --evo-ink: #f4f4f5;
      --evo-ink-soft: #a1a1aa;
      background: rgba(0, 0, 0, 0.45);
    }
  }

  /*
   * Colors follow the stage, not the direction: potato, battery and XP stages wear potato mode's palette (pale XP
   * desktop, XP blue, XP green), the AI stage wears the normal palette. Both ways start in the mode being left and end
   * in the mode being entered. Potato mode is always light, so the XP stages stay light in dark mode too.
   */
  .evo-overlay.xp {
    --evo-panel-bg: #dde4ee;
    --evo-panel-border: rgba(127, 157, 185, 0.7);
    --evo-ink: #1b1b1b;
    --evo-ink-soft: #4b4b4b;
    background: rgba(18, 28, 44, 0.18);
  }

  .evo-overlay[data-stage='0'],
  .evo-overlay[data-stage='1'] {
    --evo-glow: #316ac5;
  }

  .evo-overlay[data-stage='2'] {
    --evo-glow: #21a121;
  }

  .evo-overlay.exit {
    animation: evo-fade-out 280ms ease-out forwards;
  }

  /* No panel and no text: just the fanned cards over the blurred page. */
  .evo-panel {
    position: relative;
    width: min(92vw, 460px);
    color: var(--evo-ink);
    transition: color 420ms ease;
    animation: panel-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  .evo-bloom {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(
      circle at 50% 40%,
      color-mix(in srgb, var(--evo-glow) 24%, transparent) 0%,
      color-mix(in srgb, var(--evo-glow) 6%, transparent) 42%,
      transparent 70%
    );
    opacity: 0;
    transition: opacity 260ms ease;
  }

  .evo-bloom.active {
    opacity: 1;
  }

  /* ---------- The deck ---------- */
  .evo-deck {
    position: relative;
    height: 380px;
    /* The whole deck hovers gently while it plays */
    animation: deck-float 2.4s ease-in-out infinite alternate;
  }

  .art-card {
    /* Each card wears its own era. XP-era cards: beige window with a blue title strip. */
    --c1: #316ac5;
    --c2: #9cc2f5;
    --card-bg: #ece9d8;
    --cover-bg: #f7f6f0;
    --card-border: #aca899;
    --evo-text: #1b1b1b;
    --evo-glow: var(--c1);

    position: absolute;
    left: 50%;
    top: 50%;
    width: 212px;
    border-radius: 8px;
    border: 1px solid var(--card-border);
    background: var(--card-bg);
    color: var(--evo-text);
    overflow: hidden;
    box-shadow:
      0 1px 2px rgba(0, 0, 0, 0.06),
      0 14px 34px rgba(0, 0, 0, 0.14);
    transform: translate(-50%, -50%);
    transition:
      transform 760ms var(--evo-spring),
      scale 620ms var(--evo-spring),
      translate 620ms var(--evo-spring),
      opacity 420ms ease,
      filter 420ms ease,
      box-shadow 520ms ease;
    will-change: transform, opacity, filter;
    animation: card-in 760ms var(--evo-spring) backwards;
    animation-delay: calc(var(--d) * 70ms);
  }

  .art-card::before {
    content: '';
    position: absolute;
    inset: 0 0 auto;
    z-index: 2;
    height: 5px;
    background: linear-gradient(180deg, #4c9bff 0%, #0558ea 50%, #0446c4 100%);
  }

  .art-card[data-stage='1'] {
    --c2: #21a121;
  }

  .art-card[data-stage='2'] {
    --c1: #21a121;
    --c2: #8fe48c;
  }

  /* The modern card: white, rounder, no title strip */
  .art-card[data-stage='3'] {
    --c1: #22c55e;
    --c2: #86efac;
    --card-bg: #ffffff;
    --cover-bg: #fafafa;
    --card-border: rgba(24, 24, 27, 0.08);
    --evo-text: #18181b;
    border-radius: 18px;
  }

  .art-card[data-stage='3']::before {
    display: none;
  }

  @media (prefers-color-scheme: dark) {
    .art-card[data-stage='3'] {
      --c1: #4ade80;
      --c2: #166534;
      --card-bg: #131316;
      --cover-bg: #1a1a1f;
      --card-border: rgba(255, 255, 255, 0.1);
      --evo-text: #f4f4f5;
    }
  }

  /* The ring. The transform keeps the same list of steps in every state, so moving between states turns the angle
     and shrinks the radius: a card on its way to the middle travels along an arc (a spiral), not a straight line. */
  .art-card[data-offset] {
    --r: 150px;
    --s: 0.56;
    z-index: 5;
    opacity: 0.86;
    filter: blur(1.5px);
    transform: translate(-50%, -50%) rotate(var(--a)) translateY(calc(var(--r) * -1)) rotate(var(--b)) scale(var(--s));
  }

  .art-card[data-offset='0'] {
    --r: 0px;
    --s: 1;
    z-index: 10;
    opacity: 1;
    filter: none;
    /* The card in front gets a deeper shadow, tinted with its own era's color */
    box-shadow:
      0 2px 4px rgba(0, 0, 0, 0.06),
      0 26px 50px -14px color-mix(in srgb, var(--c1) 50%, rgba(0, 0, 0, 0.4));
  }

  /* Last stage: the ring is pulled into the middle card */
  .reveal .art-card:not(.front),
  .exit .art-card:not(.front) {
    --r: 0px;
    --s: 0.4;
    opacity: 0;
  }

  /* Between stages the front card softens for a beat, then sharpens as the next one lands */
  .evo-deck.morphing .art-card.front {
    filter: blur(3px);
    scale: 0.94;
  }

  /* Leaving: the last card grows a little and dissolves into a blur, as the new look comes through */
  .exit .art-card.front {
    opacity: 0;
    scale: 1.12;
    filter: blur(10px);
    transition:
      opacity 280ms ease-in,
      scale 320ms cubic-bezier(0.4, 0, 1, 1),
      filter 280ms ease-in;
  }

  .climax .art-card.front {
    box-shadow:
      0 2px 4px rgba(0, 0, 0, 0.06),
      0 26px 50px -14px color-mix(in srgb, var(--c1) 50%, rgba(0, 0, 0, 0.4)),
      0 0 0 4px color-mix(in srgb, var(--c1) 22%, transparent);
  }

  .art-cover {
    position: relative;
    height: 148px;
    display: grid;
    place-items: center;
    background: var(--cover-bg);
    overflow: hidden;
  }

  /* Blurred vertical light streaks, like a gradient banner */
  .art-streaks {
    position: absolute;
    inset: -12%;
    background: repeating-linear-gradient(
      90deg,
      color-mix(in srgb, var(--c1) 75%, transparent) 0 5%,
      transparent 5% 8%,
      color-mix(in srgb, var(--c2) 70%, transparent) 8% 12%,
      transparent 12% 17%
    );
    filter: blur(7px);
    mask-image: radial-gradient(ellipse 62% 74% at 50% 52%, #000 18%, transparent 74%);
    opacity: 0.5;
    animation: streak-drift 5s ease-in-out infinite alternate;
  }

  .art-cover .stage-svg {
    position: relative;
    width: 124px;
    height: 124px;
  }

  .art-card.hero .stage-svg {
    animation: sprite-hero 420ms cubic-bezier(0.22, 1.25, 0.36, 1) both;
  }

  .stage-svg {
    display: block;
    overflow: visible;
  }

  /* Abstract stage language: one outline color + one glow accent, shapes go organic → geometric → perfect */
  .abs-line {
    fill: none;
    stroke: var(--evo-text);
    stroke-opacity: 0.82;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .abs-fill {
    fill: color-mix(in srgb, var(--evo-glow) 20%, transparent);
  }

  .abs-fill-soft {
    fill: color-mix(in srgb, var(--evo-glow) 12%, transparent);
  }

  .abs-dot {
    fill: var(--evo-text);
    opacity: 0.32;
  }

  .abs-core {
    fill: var(--evo-glow);
    filter: drop-shadow(0 0 6px color-mix(in srgb, var(--evo-glow) 70%, transparent));
  }

  .abs-ring-dash {
    fill: none;
    stroke: var(--evo-glow);
    stroke-width: 2;
    stroke-dasharray: 4 7;
    stroke-linecap: round;
    transform-origin: 110px 110px;
    animation: evo-spin-cw 6s linear infinite;
  }

  .abs-spark {
    fill: none;
    stroke: var(--evo-glow);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .abs-pixel {
    fill: var(--evo-glow);
  }

  .abs-orbit {
    transform-origin: 110px 110px;
    animation: evo-spin-cw 9s linear infinite;
  }

  .abs-orbit-rev {
    animation-name: evo-spin-ccw;
    animation-duration: 12s;
  }

  .abs-orbit-line {
    fill: none;
    stroke: var(--evo-text);
    stroke-opacity: 0.28;
    stroke-width: 1.5;
  }

  .abs-wave {
    fill: none;
    stroke: var(--evo-glow);
    stroke-width: 3.5;
    stroke-linecap: round;
    filter: drop-shadow(0 0 4px color-mix(in srgb, var(--evo-glow) 60%, transparent));
  }

  @media (prefers-reduced-motion: reduce) {
    .abs-ring-dash,
    .abs-orbit {
      animation: none;
    }
  }

  @keyframes evo-fade-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes evo-fade-out {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }

  @keyframes panel-enter {
    from {
      opacity: 0;
      transform: scale(0.96) translateY(8px);
    }
    to {
      opacity: 1;
      transform: scale(1) translateY(0);
    }
  }

  /* Cards rise in and sharpen from a blur, one after another */
  @keyframes card-in {
    from {
      opacity: 0;
      filter: blur(14px);
      translate: 0 40px;
      scale: 0.88;
    }
  }

  @keyframes deck-float {
    from {
      translate: 0 3px;
    }
    to {
      translate: 0 -5px;
    }
  }

  @keyframes streak-drift {
    from {
      transform: translateX(-4%);
    }
    to {
      transform: translateX(4%);
    }
  }

  @keyframes evo-spin-cw {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes evo-spin-ccw {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(-360deg);
    }
  }

  @keyframes sprite-hero {
    0% {
      transform: scale(0.86);
    }
    65% {
      transform: scale(1.07);
    }
    100% {
      transform: scale(1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .art-streaks,
    .evo-deck {
      animation: none;
    }
  }

  @media (max-width: 520px) {
    .evo-deck {
      height: 320px;
    }

    .art-card[data-offset] {
      --r: 122px;
    }

    .art-card[data-offset='0'] {
      --r: 0px;
    }

    .art-card {
      width: 184px;
    }

    .art-cover {
      height: 124px;
    }

    .art-cover .stage-svg {
      width: 104px;
      height: 104px;
    }
  }
</style>
