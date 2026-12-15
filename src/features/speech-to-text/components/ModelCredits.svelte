<script lang="ts">
  import Icon from '$shared/ui/Icon.svelte'
  import { LEADERBOARD_URL, STT_MODELS, VOICE_MODELS } from '../models'

  interface CreatorGroup {
    name: string
    models: { key: string; name: string; url: string; license: string }[]
    licenses: string[]
  }

  // Group all file & voice models by creator, deduplicating only identical id+name pairs.
  const creators: CreatorGroup[] = (() => {
    const map = new Map<string, CreatorGroup>()
    const seenKeys = new Set<string>()
    for (const m of [...STT_MODELS, ...VOICE_MODELS]) {
      const key = `${m.id}:${m.name}`
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      const entry = { key, name: m.name, url: m.credit.url, license: m.credit.license }
      const existing = map.get(m.credit.name)
      if (existing) {
        existing.models.push(entry)
        if (!existing.licenses.includes(m.credit.license)) existing.licenses.push(m.credit.license)
      } else {
        map.set(m.credit.name, {
          name: m.credit.name,
          models: [entry],
          licenses: [m.credit.license],
        })
      }
    }
    return [...map.values()]
  })()
</script>

<aside class="credits" aria-label="ขอบคุณผู้สร้างโมเดล">
  <div class="credits-head">
    <span class="credits-label">
      <Icon name="heart" size={13} />
      <span>เครดิตโมเดล</span>
    </span>
    <a
      class="leaderboard-link"
      href={LEADERBOARD_URL}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Icon name="trophy" size={12} />
      <span>Thai ASR Leaderboard</span>
      <Icon name="external-link" size={11} />
    </a>
  </div>

  <dl class="credits-table">
    {#each creators as creator (creator.name)}
      <div class="credit-row">
        <dt class="creator-name">{creator.name}</dt>
        <dd class="creator-models">
          {#each creator.models as model, i (model.key)}
            {#if i > 0}<span class="sep" aria-hidden="true">·</span>{/if}
            <a
              href={model.url}
              target="_blank"
              rel="noopener noreferrer"
              title="{model.name} โดย {creator.name} · {model.license}"
            >{model.name}</a>
          {/each}
        </dd>
        <dd class="creator-licenses">{creator.licenses.join(' · ')}</dd>
      </div>
    {/each}
  </dl>
</aside>

<style>
  .credits {
    margin-top: 8px;
    padding: 14px 0 0;
    border-top: 1px solid var(--border);
    display: grid;
    gap: 10px;
    font-size: 0.78rem;
    color: var(--muted);
  }

  .credits-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .credits-label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-weight: 500;
    color: var(--text-2);
  }

  .leaderboard-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--text-2);
    font-weight: 500;
    text-decoration: none;
    transition: color var(--duration-fast) var(--ease-standard);
  }

  .leaderboard-link:hover {
    color: var(--text);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .credits-table {
    margin: 0;
    display: grid;
  }

  .credit-row {
    display: grid;
    grid-template-columns: minmax(180px, 220px) 1fr auto;
    align-items: baseline;
    gap: 4px 16px;
    padding: 6px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--border) 65%, transparent);
  }

  .credit-row:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }

  .creator-name {
    color: var(--text-2);
    font-weight: 500;
    line-height: 1.45;
  }

  .creator-models {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 7px;
    line-height: 1.45;
  }

  .sep {
    opacity: 0.45;
    user-select: none;
  }

  .creator-models a {
    color: var(--muted);
    text-decoration: none;
    transition: color var(--duration-fast) var(--ease-standard);
  }

  .creator-models a:hover {
    color: var(--text);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .creator-licenses {
    margin: 0;
    font-size: 0.72rem;
    color: var(--muted);
    opacity: 0.85;
    white-space: nowrap;
    text-align: right;
    line-height: 1.45;
  }

  @media (max-width: 640px) {
    .credit-row {
      grid-template-columns: 1fr;
      gap: 2px;
      padding: 8px 0;
    }

    .creator-licenses {
      text-align: left;
      white-space: normal;
      font-size: 0.72rem;
      opacity: 0.78;
    }
  }

  :global(html.potato) .credits {
    border-top-color: var(--xp-groupbox);
    font-size: 12px;
  }

  :global(html.potato) .credit-row {
    border-bottom-color: var(--xp-groupbox);
  }

  :global(html.potato) .leaderboard-link,
  :global(html.potato) .creator-models a {
    color: #0b4fc4;
    text-decoration: underline;
  }

  :global(html.potato) .creator-licenses {
    opacity: 1;
    color: var(--muted);
    font-size: 11px;
  }
</style>
