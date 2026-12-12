<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'

  let {
    step,
    title,
    status = 'active',
    hint,
    disabled = false,
    children,
  }: {
    step: number
    title: string
    status?: 'active' | 'done' | 'locked'
    hint?: string
    disabled?: boolean
    children: Snippet
  } = $props()
</script>

<section class="card" data-status={status} inert={disabled}>
  <div class="card-head">
    <h2>
      <span class="step">
        {#if status === 'done'}
          <Icon name="check" size={13} strokeWidth={2.4} />
        {:else}
          {step}
        {/if}
      </span>
      <span>{title}</span>
    </h2>
    {#if hint}
      <span class="pill" data-variant="neutral">{hint}</span>
    {:else if status === 'done'}
      <span class="pill">
        <span class="dot" aria-hidden="true"></span>
        <span>พร้อมใช้งาน</span>
      </span>
    {/if}
  </div>
  {@render children()}
</section>

<style>
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-card);
    padding: 24px 26px;
    display: grid;
    gap: 16px;
    transition: opacity var(--duration-medium) var(--ease-standard);
  }

  .card[data-status='locked'] {
    opacity: 0.65;
    box-shadow: none;
  }

  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  h2 {
    margin: 0;
    font-size: var(--font-size-base);
    font-weight: 600;
    color: var(--text);
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .step {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 0.78rem;
    font-weight: 600;
    flex-shrink: 0;
  }

  [data-status='done'] .step {
    background: var(--success-bg);
    color: var(--success);
    border: 1px solid var(--success-border);
  }

  [data-status='locked'] .step {
    background: var(--surface-2);
    color: var(--muted);
    border: 1px solid var(--border);
  }

  @media (max-width: 600px) {
    .card {
      padding: 20px 18px;
      gap: 14px;
    }
  }
</style>
