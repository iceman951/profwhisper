<script lang="ts">
  import Icon from '$shared/ui/Icon.svelte'
  import { LEADERBOARD_URL, STT_MODELS, VOICE_MODELS } from '../models'

  interface CreatorGroup {
    name: string
    models: { id: string; name: string; url: string; license: string }[]
  }

  // Group models by creator across both catalogs (deduplicated by model id).
  const creators: CreatorGroup[] = (() => {
    const map = new Map<string, CreatorGroup>()
    const seenIds = new Set<string>()
    for (const m of [...STT_MODELS, ...VOICE_MODELS]) {
      if (seenIds.has(m.id)) continue
      seenIds.add(m.id)
      const entry = { id: m.id, name: m.name, url: m.credit.url, license: m.credit.license }
      const existing = map.get(m.credit.name)
      if (existing) {
        existing.models.push(entry)
      } else {
        map.set(m.credit.name, {
          name: m.credit.name,
          models: [entry],
        })
      }
    }
    return [...map.values()]
  })()
</script>

<aside class="credits" aria-label="ขอบคุณผู้สร้างโมเดล">
  <div class="credits-head">
    <span class="credits-label">ขอบคุณผู้สร้างโมเดลโอเพนซอร์ส</span>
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
          {#each creator.models as model, i (model.id)}
            {#if i > 0}<span class="sep" aria-hidden="true">·</span>{/if}
            <a
              href={model.url}
              target="_blank"
              rel="noopener noreferrer"
              title="{model.name} โดย {creator.name} · {model.license}"
            >{model.name}</a>
          {/each}
        </dd>
      </div>
    {/each}
  </dl>
</aside>

<style>
  .credits {
    margin-top: 8px;
    padding: 14px 4px 0;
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
    grid-template-columns: minmax(180px, 230px) 1fr;
    align-items: baseline;
    gap: 4px 16px;
    padding: 5px 0;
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

  @media (max-width: 540px) {
    .credit-row {
      grid-template-columns: 1fr;
      gap: 2px;
      padding: 7px 0;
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
</style>
