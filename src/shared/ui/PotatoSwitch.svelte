<script lang="ts">
  import { flushSync } from 'svelte'
  import { potato, setPotato } from '$shared/potato.svelte'

  let button: HTMLButtonElement
  let switching = false
  /** Set on the first press, so the potato pops when it changes but not when the page loads. */
  let pressed = $state(false)

  /** Matches index.html's font link: what the normal look needs before it's shown. */
  const WEB_FONT = ['400', '500', '600', '700'].map((w) => `${w} 1em "IBM Plex Sans Thai"`)

  function centerOf(el: HTMLElement): [number, number] {
    const box = el.getBoundingClientRect()
    return [box.left + box.width / 2, box.top + box.height / 2]
  }

  /**
   * Switch with the potato look growing out of the potato in a circle, and shrinking back into it when switching off.
   * Browsers without view transitions, or set to reduce motion, switch at once.
   */
  async function toggle() {
    if (switching) return
    const on = !potato.on
    // Both change in one update, so only the new potato pops (the old one is replaced, not animated).
    const flip = () => {
      pressed = true
      setPotato(on)
    }
    if (!('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      flip()
      return
    }
    switching = true
    const root = document.documentElement
    try {
      // Leaving potato mode brings back the web font: give it a moment to arrive so the text doesn't jump after the reveal.
      if (!on) {
        await Promise.race([
          Promise.all(WEB_FONT.map((f) => document.fonts.load(f, 'กA'))).catch(() => {}),
          new Promise((r) => setTimeout(r, 350)),
        ])
      }

      // The circle is centred on the potato that was pressed (it sits at the same spot in both looks).
      const [x, y] = centerOf(button)
      root.classList.toggle('potato-leaving', !on)
      const transition = document.startViewTransition(() => flushSync(flip))
      await transition.ready
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
      const circles = [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`]
      const reveal = root.animate(
        { clipPath: on ? circles : circles.reverse() },
        {
          duration: on ? 650 : 550,
          easing: 'cubic-bezier(0.45, 0, 0.25, 1)',
          // Hold the last circle until the transition is torn down: without it, the frame after the animation shows the
          // whole old picture again (a one-frame flash when switching off).
          fill: 'forwards',
          pseudoElement: on ? '::view-transition-new(root)' : '::view-transition-old(root)',
        },
      )
      await transition.finished
      reveal.cancel() // the pictures are gone by now; drop the held circle
    } catch {
      // The browser skipped the animation (e.g. the tab was hidden): the switch itself still happened.
    } finally {
      root.classList.remove('potato-leaving')
      switching = false
    }
  }
</script>

<!-- One floating potato at the bottom right: a faint outline when off, a golden potato when on. It pops when pressed,
     and the new look grows out of it. -->
<button
  bind:this={button}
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
