<script lang="ts">
  import { flushSync } from 'svelte'
  import { potato, setPotato } from '$shared/potato.svelte'

  let track: HTMLElement
  let switching = false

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
    if (!('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPotato(on)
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

      // The circle is centred on the potato that was pressed (the switch sits in about the same place in both looks).
      const [x, y] = centerOf(track)
      root.classList.toggle('potato-leaving', !on)
      const transition = document.startViewTransition(() => flushSync(() => setPotato(on)))
      await transition.ready
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
      const circles = [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`]
      root.animate(
        { clipPath: on ? circles : circles.reverse() },
        {
          duration: on ? 650 : 550,
          easing: 'cubic-bezier(0.45, 0, 0.25, 1)',
          pseudoElement: on ? '::view-transition-new(root)' : '::view-transition-old(root)',
        },
      )
      await transition.finished
    } catch {
      // The browser skipped the animation (e.g. the tab was hidden): the switch itself still happened.
    } finally {
      root.classList.remove('potato-leaving')
      switching = false
    }
  }
</script>

<button
  type="button"
  class="potato-switch"
  class:on={potato.on}
  role="switch"
  aria-checked={potato.on}
  aria-label="โหมดเครื่องสเปกต่ำ (potato)"
  title={potato.on
    ? 'โหมด potato เปิดอยู่: แสดงเฉพาะโมเดลเล็กที่ถอดบน CPU ได้ดี'
    : 'โหมด potato สำหรับเครื่องช้าหรือแรมน้อย: แสดงเฉพาะโมเดลเล็กที่ถอดบน CPU ได้ดี'}
  onclick={toggle}
>
  <span class="track" aria-hidden="true" bind:this={track}>
    <span class="knob">
      <svg viewBox="0 0 24 24" width="24" height="24">
        <path
          class="spud"
          d="M2.6 12.9c-.6-3.6 2.2-6.7 5.9-7.5 2.5-.5 4.1.3 6.3.1 3.3-.3 6.3 1.7 6.5 5 .2 2.8-1.1 4.6-2.9 6-2.3 1.8-5.6 2.8-8.9 2.2-3.6-.5-6.4-2.5-6.9-5.8Z"
        />
        <circle cx="7.6" cy="10.4" r="0.95" />
        <circle cx="13.2" cy="8.6" r="0.85" />
        <circle cx="17.2" cy="12.6" r="0.85" />
        <circle cx="10.8" cy="15.2" r="0.95" />
      </svg>
    </span>
  </span>
  <span class="label">potato</span>
</button>

<style>
  .potato-switch {
    height: var(--size-element-sm);
    padding: 0 12px 0 3px;
    gap: 8px;
    font-size: var(--font-size-sm);
    color: var(--muted);
    box-shadow: var(--shadow-xs);
  }

  .potato-switch.on {
    color: var(--text);
  }

  .track {
    position: relative;
    width: 52px;
    height: 28px;
    border-radius: var(--radius-pill);
    background: var(--surface-3);
    transition: background-color var(--duration-fast) var(--ease-standard);
    flex-shrink: 0;
  }

  .on .track {
    background: var(--accent);
  }

  .knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    color: var(--text);
    /* The potato rolls across as it switches. */
    transition: transform 420ms cubic-bezier(0.34, 1.4, 0.64, 1);
  }

  .on .knob {
    transform: translateX(24px) rotate(360deg);
  }

  .spud {
    fill: var(--surface);
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linejoin: round;
  }

  .knob circle {
    fill: currentColor;
  }

  .potato-switch:hover .knob svg {
    animation: wobble 520ms ease-in-out;
  }

  .label {
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  /* Potato mode: sits in the taskbar tray (white label, no button face); a white track that turns green when on.
     The roll stays: it's the switch's whole point, and it's one small transform. */
  :global(html.potato) .potato-switch,
  :global(html.potato) .potato-switch:hover:not(:disabled),
  :global(html.potato) .potato-switch:active:not(:disabled) {
    height: 32px;
    align-self: center;
    padding: 0 12px 0 3px;
    border: 1px solid transparent;
    border-radius: 3px;
    background: transparent;
    box-shadow: none !important;
    color: #ffffff;
  }

  :global(html.potato) .potato-switch:hover:not(:disabled) {
    border-color: rgba(255, 255, 255, 0.45);
    background: rgba(255, 255, 255, 0.14);
  }

  :global(html.potato) .potato-switch:focus-visible {
    outline-color: #ffffff;
  }

  :global(html.potato) .track {
    border: 1px solid #0b3a8c;
    background: #ffffff;
  }

  :global(html.potato) .on .track {
    background: linear-gradient(180deg, #9be898 0%, #3cc439 40%, #22a91f 75%, #4fc84c 100%);
  }

  :global(html.potato) .knob {
    top: 1px;
    left: 1px;
    color: #000000;
    transition: transform 420ms cubic-bezier(0.34, 1.4, 0.64, 1) !important;
  }

  :global(html.potato) .on .knob {
    transform: translateX(24px) rotate(360deg);
  }

  :global(html.potato) .spud {
    fill: #f1dcae;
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

  @media (max-width: 480px) {
    .label {
      display: none;
    }

    .potato-switch {
      padding: 0 3px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .knob {
      transition: none;
    }

    .on .knob {
      transform: translateX(24px);
    }

    .potato-switch:hover .knob svg {
      animation: none;
    }
  }
</style>
