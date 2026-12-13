<script lang="ts">
  import { flushSync, onDestroy } from 'svelte'
  import { potato, setPotato } from '$shared/potato.svelte'
  import PotatoEvolution, { type EvolutionDirection } from './PotatoEvolution.svelte'

  /** Set on the first press, so the potato pops when it changes but not when the page loads. */
  let pressed = $state(false)
  let evolving = $state<{ direction: EvolutionDirection; targetOn: boolean } | null>(null)
  let activeTransition: ViewTransition | null = null
  let blurRaf = 0

  /** Matches index.html's font link: what the normal look needs before it's shown. */
  const WEB_FONT = ['400', '500', '600', '700'].map((w) => `${w} 1em "IBM Plex Sans Thai"`)

  function clearBlurClasses() {
    if (blurRaf) {
      cancelAnimationFrame(blurRaf)
      blurRaf = 0
    }
    const root = document.documentElement
    root.classList.remove('potato-blurred', 'potato-blur-transition')
  }

  /**
   * Switch with a potato evolution animation:
   * - potato -> normal: forward evolution (potato -> potato battery -> XP CRT -> modern AI)
   * - normal -> potato: reverse evolution (modern AI -> XP CRT -> potato battery -> potato)
   * Users with prefers-reduced-motion switch immediately without animation.
   */
  function toggle() {
    if (evolving) return
    const targetOn = !potato.on
    const flip = () => {
      pressed = true
      setPotato(targetOn)
    }

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      flip()
      return
    }

    // Leaving potato mode brings back the web font: start loading it right away so it's ready before the cross-fade.
    if (!targetOn && 'fonts' in document) {
      void Promise.all(WEB_FONT.map((f) => document.fonts.load(f, 'กA'))).catch(() => {})
    }

    const root = document.documentElement
    root.classList.add('potato-blur-transition')
    evolving = {
      direction: targetOn ? 'devolve' : 'evolve',
      targetOn,
    }

    // Blur the background smoothly starting on the next paint frame.
    blurRaf = requestAnimationFrame(() => {
      blurRaf = requestAnimationFrame(() => {
        blurRaf = 0
        if (evolving) root.classList.add('potato-blurred')
      })
    })
  }

  function handleSwap(immediate = false) {
    if (!evolving) return
    const { targetOn } = evolving
    const commit = () =>
      flushSync(() => {
        pressed = true
        setPotato(targetOn)
      })

    if (!immediate && 'startViewTransition' in document) {
      try {
        const vt = document.startViewTransition(commit)
        activeTransition = vt
        void vt.finished
          .catch(() => {})
          .finally(() => {
            if (activeTransition === vt) activeTransition = null
          })
        return
      } catch {
        // Fallback to direct swap if view transitions are unavailable in this frame.
      }
    }
    commit()
  }

  function handleExitStart() {
    // Un-blur the background in lockstep with the evolution card fading out.
    document.documentElement.classList.remove('potato-blurred')
  }

  function handleDone() {
    if (activeTransition) {
      try {
        activeTransition.skipTransition()
      } catch {
        // Already finished.
      }
      activeTransition = null
    }
    clearBlurClasses()
    evolving = null
  }

  onDestroy(() => {
    clearBlurClasses()
  })
</script>

<!-- One floating potato at the bottom right: a faint outline when off, a golden potato when on. -->
<button
  type="button"
  class="potato-switch"
  class:on={potato.on}
  role="switch"
  aria-checked={potato.on}
  aria-label="โหมดเครื่องสเปกต่ำ (potato)"
  title={potato.on
    ? 'โหมด potato เปิดอยู่: แสดงเฉพาะโมเดลเล็กที่ถอดบน CPU ได้ดี (กดเพื่อปิด)'
    : 'โหมด potato สำหรับเครื่องช้าหรือแรมน้อย: แสดงเฉพาะโมเดลเล็กที่ถอดบน CPU ได้ดี (กดเพื่อเปิด)'}
  onclick={toggle}
>
  <span class="spud-wrap" aria-hidden="true">
    {#key potato.on}
      <svg class="spud-icon" class:pop={pressed} viewBox="0 0 24 24" width="30" height="30">
        <path
          class="spud"
          d="M2.6 12.9c-.6-3.6 2.2-6.7 5.9-7.5 2.5-.5 4.1.3 6.3.1 3.3-.3 6.3 1.7 6.5 5 .2 2.8-1.1 4.6-2.9 6-2.3 1.8-5.6 2.8-8.9 2.2-3.6-.5-6.4-2.5-6.9-5.8Z"
        />
        <ellipse class="shine" cx="8.6" cy="8.9" rx="2.4" ry="1" transform="rotate(-18 8.6 8.9)" />
        <circle class="eye" cx="7.6" cy="11.4" r="0.95" />
        <circle class="eye" cx="13.2" cy="9.4" r="0.85" />
        <circle class="eye" cx="17.2" cy="12.8" r="0.85" />
        <circle class="eye" cx="10.8" cy="15.6" r="0.95" />
      </svg>
    {/key}
  </span>
</button>

{#if evolving}
  <PotatoEvolution
    direction={evolving.direction}
    onSwap={handleSwap}
    onExitStart={handleExitStart}
    onDone={handleDone}
  />
{/if}

<style>
  /* Floats at the same spot in both looks (html has a stable scrollbar gutter), so it stays under the pointer. */
  .potato-switch {
    position: fixed;
    right: max(20px, env(safe-area-inset-right));
    bottom: max(20px, env(safe-area-inset-bottom));
    z-index: 30;
    width: 52px;
    height: 52px;
    padding: 0;
    border-radius: 50%;
    color: var(--muted);
    box-shadow: var(--shadow-hover);
  }

  .potato-switch:hover:not(:disabled) {
    box-shadow: var(--shadow-hover);
  }

  .spud-wrap {
    display: grid;
    place-items: center;
  }

  .potato-switch:hover .spud-wrap {
    animation: wobble 520ms ease-in-out;
  }

  /* Off: a faint outline. */
  .spud {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linejoin: round;
  }

  .eye {
    fill: currentColor;
  }

  .shine {
    display: none;
    fill: #ffffff;
    opacity: 0.55;
  }

  /* On: a golden potato. */
  .on .spud {
    fill: #ebbd6c;
    stroke: #7a4a1d;
  }

  .on .eye {
    fill: #7a4a1d;
  }

  .on .shine {
    display: inline;
  }

  .pop {
    transform-origin: 50% 55%;
    animation: pop 460ms ease-out;
  }

  /* Potato mode: a round XP button (flat, no drop shadow; the orange ring on hover). The pop stays: it's the
     switch's whole point, and it's one small transform. */
  :global(html.potato) .potato-switch,
  :global(html.potato) .potato-switch:hover:not(:disabled),
  :global(html.potato) .potato-switch:active:not(:disabled) {
    width: 52px;
    height: 52px;
    padding: 0;
    border: 1px solid var(--xp-button-edge);
    border-radius: 50%;
    background: var(--xp-button);
    color: #5d6b82;
  }

  :global(html.potato) .potato-switch {
    box-shadow: none !important;
  }

  :global(html.potato) .potato-switch:active:not(:disabled) {
    background: var(--xp-button-down);
  }

  :global(html.potato) .spud-icon.pop {
    animation: pop 460ms ease-out !important;
  }

  @keyframes pop {
    0% {
      transform: scale(0.55) rotate(-20deg);
    }
    55% {
      transform: scale(1.18) rotate(8deg);
    }
    100% {
      transform: scale(1) rotate(0deg);
    }
  }

  @keyframes wobble {
    0%,
    100% {
      transform: rotate(0deg);
    }
    25% {
      transform: rotate(-12deg);
    }
    60% {
      transform: rotate(9deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pop,
    .potato-switch:hover .spud-wrap,
    :global(html.potato) .spud-icon.pop {
      animation: none !important;
    }
  }
</style>
