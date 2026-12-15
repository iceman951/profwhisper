<script lang="ts">
  import Icon from '$shared/ui/Icon.svelte'
  import { BOOST_PRESETS, parseTerms, type BoostPreset } from '../boostPresets'

  interface Props {
    raw: string
    disabled?: boolean
    compact?: boolean
  }

  let { raw = $bindable(''), disabled = false, compact = false }: Props = $props()

  const boostTerms = $derived(parseTerms(raw))
  const boostTermSet = $derived(new Set(boostTerms))

  function isPresetActive(preset: BoostPreset): boolean {
    return preset.terms.every((t) => boostTermSet.has(t))
  }

  function togglePreset(preset: BoostPreset) {
    if (isPresetActive(preset)) {
      const remove = new Set(preset.terms)
      raw = boostTerms.filter((t) => !remove.has(t)).join(', ')
    } else {
      const merged = [...boostTerms]
      for (const t of preset.terms) {
        if (!boostTermSet.has(t)) merged.push(t)
      }
      raw = merged.join(', ')
    }
  }
</script>

<div class="boost-wrap" class:compact>
  {#if compact}
    <label class="boost-label" for="boost-terms-input" title="ชื่อและคำเฉพาะที่ต้องการให้จำได้แม่นขึ้น">
      <Icon name="tag" size={13} />
      <span>คำเฉพาะ</span>
    </label>

    <input
      id="boost-terms-input"
      type="text"
      bind:value={raw}
      placeholder="คำเฉพาะ คั่นด้วย ,"
      {disabled}
      autocomplete="off"
      spellcheck="false"
    />

    {#if boostTerms.length > 0}
      <span class="boost-meta">
        <span class="boost-count">{boostTerms.length} คำ</span>
        <button
          type="button"
          class="boost-clear"
          {disabled}
          onclick={() => (raw = '')}
        >
          ล้าง
        </button>
      </span>
    {/if}

    <div class="preset-row" role="group" aria-label="ชุดคำเฉพาะสำเร็จรูป">
      {#each BOOST_PRESETS as preset (preset.id)}
        {@const active = isPresetActive(preset)}
        <button
          type="button"
          class="preset-chip"
          class:active
          aria-pressed={active}
          {disabled}
          title="ชุดคำ{preset.label} ({preset.terms.length} คำ): {preset.terms.slice(0, 6).join(', ')}…"
          onclick={() => togglePreset(preset)}
        >
          {#if active}
            <Icon name="check" size={12} strokeWidth={2.4} />
          {/if}
          <span>{preset.label}</span>
          <span class="preset-count">{preset.terms.length}</span>
        </button>
      {/each}
    </div>
  {:else}
    <div class="boost-head">
      <label class="boost-label" for="boost-terms-input" title="ชื่อและคำเฉพาะที่ต้องการให้จำได้แม่นขึ้น">
        <Icon name="tag" size={13} />
        <span>คำเฉพาะ</span>
      </label>
      {#if boostTerms.length > 0}
        <span class="boost-meta">
          <span class="boost-count">{boostTerms.length} คำ</span>
          <button
            type="button"
            class="boost-clear"
            {disabled}
            onclick={() => (raw = '')}
          >
            ล้าง
          </button>
        </span>
      {/if}
    </div>

    <input
      id="boost-terms-input"
      type="text"
      bind:value={raw}
      placeholder="คำเฉพาะ คั่นด้วย ,"
      {disabled}
      autocomplete="off"
      spellcheck="false"
    />

    <div class="preset-row" role="group" aria-label="ชุดคำเฉพาะสำเร็จรูป">
      {#each BOOST_PRESETS as preset (preset.id)}
        {@const active = isPresetActive(preset)}
        <button
          type="button"
          class="preset-chip"
          class:active
          aria-pressed={active}
          {disabled}
          title="ชุดคำ{preset.label} ({preset.terms.length} คำ): {preset.terms.slice(0, 6).join(', ')}…"
          onclick={() => togglePreset(preset)}
        >
          {#if active}
            <Icon name="check" size={12} strokeWidth={2.4} />
          {/if}
          <span>{preset.label}</span>
          <span class="preset-count">{preset.terms.length}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .boost-wrap {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    gap: 8px;
  }

  .boost-wrap.compact {
    display: flex;
    align-items: center;
    gap: 8px 10px;
    flex-wrap: wrap;
  }

  .boost-wrap.compact .boost-label {
    flex-shrink: 0;
    font-size: 0.8rem;
  }

  .boost-wrap.compact input[type='text'] {
    flex: 1 1 170px;
    min-width: 0;
    height: 34px;
    padding: 0 12px;
    border-radius: var(--radius-sm);
    font-size: var(--font-size-sm);
  }

  .boost-wrap.compact .boost-meta,
  .boost-wrap.compact .preset-row {
    flex-shrink: 0;
  }

  .boost-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  .boost-label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.84rem;
    font-weight: 500;
    color: var(--text-2);
  }

  .boost-meta {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .boost-count {
    font-size: 0.78rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .boost-clear {
    height: auto;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--muted);
    font-size: 0.78rem;
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .boost-clear:hover:not(:disabled) {
    background: transparent;
    color: var(--text);
  }

  .preset-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .preset-chip {
    height: 26px;
    padding: 0 10px;
    gap: 4px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text-2);
    font-size: 0.78rem;
    font-weight: 500;
  }

  .preset-chip:hover:not(:disabled) {
    border-color: var(--border-strong);
    background: var(--surface-3);
    color: var(--text);
  }

  .preset-chip.active {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
  }

  .preset-chip.active:hover:not(:disabled) {
    border-color: var(--accent-hover);
    background: var(--accent-hover);
    color: var(--on-accent);
  }

  .preset-count {
    font-size: 0.72rem;
    opacity: 0.65;
    font-variant-numeric: tabular-nums;
  }

  :global(html.potato) .boost-wrap.compact input[type='text'] {
    height: 26px;
    border-radius: 0;
    padding: 0 8px;
  }

  :global(html.potato) .boost-clear,
  :global(html.potato) .boost-clear:hover:not(:disabled) {
    border: 0;
    background: transparent;
    box-shadow: none !important;
    color: #0b4fc4;
  }

  :global(html.potato) .preset-chip,
  :global(html.potato) .preset-chip:hover:not(:disabled) {
    height: 24px;
    padding: 0 9px;
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    color: #000000;
    font-weight: 400;
  }

  :global(html.potato) .preset-chip:hover:not(:disabled) {
    box-shadow: var(--xp-hover) !important;
  }

  :global(html.potato) .preset-chip.active,
  :global(html.potato) .preset-chip.active:hover:not(:disabled) {
    border-color: var(--xp-button-edge);
    background: var(--xp-select);
    color: #ffffff;
  }
</style>
