<script lang="ts">
  /** value: 0..1, or null for an indeterminate (animated) bar. */
  let { value, label = '' }: { value: number | null; label?: string } = $props()
</script>

<div
  class="track"
  role="progressbar"
  aria-label={label}
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={value === null ? undefined : Math.round(value * 100)}
>
  <div
    class="fill"
    class:indeterminate={value === null}
    style:width={value === null ? '35%' : `${value * 100}%`}
  ></div>
</div>

<style>
  .track {
    height: 4px;
    border-radius: var(--radius-pill);
    background: var(--surface-3);
    overflow: hidden;
  }

  .fill {
    height: 100%;
    border-radius: inherit;
    background: var(--accent);
    transition: width var(--duration-medium) var(--ease-standard);
  }

  .indeterminate {
    animation: slide 1.2s var(--ease-standard) infinite;
  }

  @keyframes slide {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(300%);
    }
  }
</style>
