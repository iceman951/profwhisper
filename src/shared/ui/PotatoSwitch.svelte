<script lang="ts">
  import { potato, setPotato } from '$shared/potato.svelte'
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
  onclick={() => setPotato(!potato.on)}
>
  <span class="track" aria-hidden="true">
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

  /* Potato mode: a sunken track. The roll stays: it's the switch's whole point, and it's one small transform. */
  :global(html.potato) .track {
    background: #ffffff;
    border: 2px solid;
    border-color: var(--bevel-in);
  }

  :global(html.potato) .on .track {
    background: var(--accent);
  }

  :global(html.potato) .knob {
    top: 0;
    left: 0;
    transition: transform 420ms cubic-bezier(0.34, 1.4, 0.64, 1) !important;
  }

  :global(html.potato) .on .knob {
    transform: translateX(24px) rotate(360deg);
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
