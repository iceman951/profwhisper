<script lang="ts">
  import { formatBytes, formatDuration } from '$shared/format'
  import EditorialArt from '$shared/ui/EditorialArt.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import { isVideoFile } from '../audio'
  import { parseTerms } from '../boostPresets'
  import { LANGUAGES } from '../languages'
  import { DEFAULT_MODEL_ID, supportsBoost } from '../models'
  import { isLongFile, type SpeechToText } from '../stt.svelte'
  import AudioPlayer from './AudioPlayer.svelte'
  import BoostInput from './BoostInput.svelte'
  import ModelPicker from './ModelPicker.svelte'

  let { stt }: { stt: SpeechToText } = $props()

  let file = $state<File | null>(null)
  let language = $state<string | null>('th')
  let boostRaw = $state('')
  let dragging = $state(false)
  let input: HTMLInputElement

  const processing = $derived(stt.phase === 'decoding' || stt.phase === 'transcribing')
  const boostTerms = $derived(parseTerms(boostRaw))
  const selectedModel = $derived(stt.selectedModel)
  const isWhisper = $derived(selectedModel?.engine === 'whisper')
  const canBoost = $derived(selectedModel ? supportsBoost(selectedModel) : true)
  const dlFinalizing = $derived(stt.download.total > 0 && stt.download.loaded >= stt.download.total)

  /** Length of the picked file in seconds (NaN until known / when the browser can't tell). */
  let duration = $state(NaN)
  const video = $derived(file !== null && isVideoFile(file))
  const long = $derived(file !== null && isLongFile(duration, file.size))
  // Whisper-family models decode token by token: fine for a lecture clip, very slow for hours of audio without a GPU.
  const slowForThis = $derived(selectedModel?.engine === 'whisper' && (long || duration > 30 * 60))

  function pick(files: FileList | null | undefined) {
    const f = files?.[0]
    if (!f) return
    file = f
    stt.picked = f
    duration = NaN
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    dragging = false
    if (!stt.busy) pick(e.dataTransfer?.files)
  }

  function onDragOver(e: DragEvent) {
    e.preventDefault()
    if (!stt.busy) dragging = true
  }
</script>

{#if file}
  <div
    class="file-card"
    class:dragging
    role="region"
    aria-label="ไฟล์เสียงที่เลือก"
    ondragover={onDragOver}
    ondragleave={() => (dragging = false)}
    ondrop={onDrop}
  >
    <div class="file-main">
      <div class="file-info">
        <span class="file-icon" class:is-video={video}>
          <Icon name={video ? 'volume' : 'file-audio'} size={20} strokeWidth={1.8} />
        </span>
        <div class="file-meta">
          <strong class="file-name">{file.name}</strong>
          <span class="file-size">
            {Number.isFinite(duration) ? `${formatBytes(file.size)} · ${formatDuration(duration)}` : formatBytes(file.size)}
            {#if video}
              <span class="audio-only-pill" title="ไฟล์วิดีโอนี้เล่นและถอดเฉพาะเสียง">
                <Icon name="volume" size={11} />
                <span>เฉพาะเสียง</span>
              </span>
            {/if}
          </span>
        </div>
      </div>
      <button type="button" data-size="sm" title="เปลี่ยนไฟล์" disabled={stt.busy} onclick={() => input.click()}>
        <Icon name="refresh" size={14} />
        <span>เปลี่ยน</span>
      </button>
    </div>

    <AudioPlayer {file} onDuration={(d) => (duration = d)} />

    {#if long}
      <div class="file-foot">
        <Icon name="clock" size={14} />
        <span>ไฟล์ยาว · แบ่งถอดทีละช่วง (หยุดแล้วทำต่อได้)</span>
      </div>
    {/if}
  </div>
{:else}
  <button
    type="button"
    class="drop"
    class:dragging
    title="รองรับไฟล์เสียงและวิดีโอ (วิดีโอเล่นเฉพาะเสียง)"
    disabled={stt.busy}
    onclick={() => input.click()}
    ondragover={onDragOver}
    ondragleave={() => (dragging = false)}
    ondrop={onDrop}
  >
    <EditorialArt variant="drop" />
    <span class="drop-title">
      <Icon name="upload" size={16} />
      <span>วางหรือเลือกไฟล์</span>
    </span>
    <span class="format-chips" aria-label="รองรับไฟล์เสียงและวิดีโอ">
      <span>MP3</span>
      <span>M4A</span>
      <span>WAV</span>
      <span>OGG</span>
      <span>WEBM</span>
      <span>MP4</span>
    </span>
  </button>
{/if}

{#if slowForThis && selectedModel}
  <div class="notice warn" role="status">
    <div class="warn-copy">
      <Icon name="alert" size={15} />
      <span>
        <strong>{selectedModel.name}</strong> อาจช้ากับไฟล์ยาว{stt.backend === 'wasm' ? ' (CPU)' : ''}
      </span>
    </div>
    <div class="warn-actions">
      <button
        type="button"
        class="quick-switch"
        disabled={stt.busy}
        onclick={() => stt.selectModel(DEFAULT_MODEL_ID)}
      >
        VISAI
      </button>
      <button
        type="button"
        class="quick-switch"
        disabled={stt.busy}
        onclick={() => stt.selectModel('paxalabs/paxa-poopeyasr-50m')}
      >
        Paxa (57 MB)
      </button>
    </div>
  </div>
{/if}

<input bind:this={input} type="file" accept="audio/*,video/*" hidden onchange={(e) => pick(e.currentTarget.files)} />

<!-- Only for models that can use it. What was typed is kept while another model is picked. -->
{#if canBoost}
  <BoostInput bind:raw={boostRaw} disabled={stt.busy} />
{/if}

<ModelPicker {stt} />

<div class="action-bar">
  {#if isWhisper}
    <label class="lang-field">
      <span class="lang-label">
        <Icon name="globe" size={14} />
        <span>ภาษา</span>
      </span>
      <select aria-label="ภาษาในไฟล์" bind:value={language} disabled={stt.busy}>
        {#each LANGUAGES as lang (lang.code)}
          <option value={lang.code}>{lang.label}</option>
        {/each}
      </select>
    </label>
  {:else}
    <p class="privacy inline" title="ไฟล์เสียงไม่ถูกส่งไปที่ไหน ทุกอย่างประมวลผลในเครื่องคุณ">
      <Icon name="lock" size={13} />
      <span>ในเครื่อง</span>
    </p>
  {/if}

  <button
    type="button"
    data-variant="primary"
    data-size="lg"
    disabled={!file || stt.busy}
    onclick={() => file && stt.transcribe(file, language, canBoost ? boostTerms : [])}
  >
    {#if stt.phase === 'downloading'}
      <span class="spinner" aria-hidden="true"></span>
      <span>{dlFinalizing ? 'กำลังเตรียม…' : 'กำลังดาวน์โหลด…'}</span>
    {:else if processing}
      <span class="spinner" aria-hidden="true"></span>
      <span>กำลังถอดเสียง…</span>
    {:else}
      <Icon name="waveform" size={17} strokeWidth={2.1} />
      <span>ถอดเสียง</span>
    {/if}
  </button>
</div>

<style>
  .drop {
    position: relative;
    width: 100%;
    height: auto;
    white-space: normal;
    display: grid;
    gap: 10px;
    place-items: center;
    padding: 22px 20px;
    border: 1px dashed var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--art-paper);
    color: var(--text);
    text-align: center;
    font-weight: 400;
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard),
      box-shadow var(--duration-fast) var(--ease-standard);
  }

  .drop::before,
  .drop::after {
    content: '';
    position: absolute;
    width: 12px;
    height: 12px;
    pointer-events: none;
    border-color: var(--art-ink-soft);
    opacity: 0.45;
  }

  .drop::before {
    top: 10px;
    left: 10px;
    border-top: 1px solid;
    border-left: 1px solid;
  }

  .drop::after {
    right: 10px;
    bottom: 10px;
    border-right: 1px solid;
    border-bottom: 1px solid;
  }

  .drop:hover:not(:disabled),
  .drop.dragging {
    border-color: var(--accent);
    background: var(--surface);
    box-shadow: var(--shadow-xs);
  }

  .drop:hover:not(:disabled) :global(.art-drop) {
    transform: translateY(-3px);
  }

  .drop-title {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-family: var(--font-display);
    font-size: 1.02rem;
    font-weight: 600;
    color: var(--text);
  }

  .format-chips {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }

  .format-chips span {
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.03em;
  }

  .file-card {
    border-radius: var(--radius-md);
    background: var(--surface);
    border: 1px solid var(--border-strong);
    box-shadow: var(--shadow-xs);
    overflow: hidden;
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard);
  }

  .file-card.dragging {
    border-style: dashed;
    border-color: var(--accent);
  }

  .file-main {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 14px 16px;
  }

  .file-foot {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 16px;
    background: var(--surface-2);
    border-top: 1px solid var(--border);
    font-size: 0.81rem;
    line-height: 1.55;
    color: var(--text-2);
  }

  .file-foot :global(.icon) {
    flex-shrink: 0;
    margin-top: 2px;
    color: var(--muted);
  }

  .file-info {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    flex: 1 1 220px;
  }

  .file-icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: var(--art-paper);
    border: 1px solid var(--border);
    color: var(--text);
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
  }

  .file-icon.is-video {
    background: var(--art-warm-soft);
    border-color: color-mix(in srgb, var(--art-warm) 35%, var(--border));
    color: var(--art-warm);
  }

  .file-meta {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .file-name {
    font-size: 0.925rem;
    font-weight: 600;
    color: var(--text);
    overflow-wrap: anywhere;
  }

  .file-size {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 0.8rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .audio-only-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text-2);
    font-size: 0.72rem;
    font-weight: 500;
  }

  .action-bar {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 4px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
  }

  .lang-field {
    display: grid;
    gap: 6px;
    font-size: 0.84rem;
    font-weight: 500;
    color: var(--text-2);
  }

  .lang-label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .lang-field select {
    min-width: 195px;
  }

  .spinner {
    width: 15px;
    height: 15px;
    border-radius: 50%;
    border: 2px solid color-mix(in srgb, currentColor 28%, transparent);
    border-top-color: currentColor;
    animation: spin var(--duration-slow) linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .notice.warn {
    display: grid;
    gap: 10px;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    background: var(--warning-bg);
    border: 1px solid var(--warning-border);
    color: var(--warning);
    font-size: 0.84rem;
    line-height: 1.55;
  }

  .warn-copy {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }

  .warn-copy :global(.icon) {
    flex-shrink: 0;
    margin-top: 3px;
  }

  .warn-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    padding-left: 23px;
  }

  .quick-switch {
    min-height: 30px;
    padding: 0 11px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--warning-border);
    background: var(--surface);
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
  }

  .quick-switch:hover:not(:disabled) {
    border-color: var(--warning);
    background: var(--surface-2);
  }

  .privacy {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.82rem;
    color: var(--muted);
  }

  .privacy.inline {
    align-self: center;
  }

  @media (max-width: 600px) {
    .lang-field {
      width: 100%;
    }
  }

  /* Potato mode: white boxes with thin blue-grey edges, glossy buttons, no illustration or spinner. */
  :global(html.potato) .drop,
  :global(html.potato) .drop:hover:not(:disabled),
  :global(html.potato) .file-card {
    background: #ffffff;
    border: 1px solid var(--xp-field);
    border-radius: 0;
  }

  :global(html.potato) .drop,
  :global(html.potato) .drop:hover:not(:disabled) {
    padding: 20px 16px;
    gap: 8px;
  }

  :global(html.potato) .drop::before,
  :global(html.potato) .drop::after {
    content: none;
  }

  :global(html.potato) .drop.dragging,
  :global(html.potato) .file-card.dragging {
    outline: 2px dashed var(--xp-select);
    outline-offset: -6px;
  }

  :global(html.potato) .drop :global(.art),
  :global(html.potato) .spinner {
    display: none;
  }

  :global(html.potato) .drop-title {
    font-family: inherit;
    font-size: 0.96rem;
    font-weight: 700;
  }

  :global(html.potato) .format-chips span {
    padding: 0 2px;
    border-color: transparent;
    background: transparent;
    color: var(--muted);
    letter-spacing: 0;
  }

  :global(html.potato) .file-icon,
  :global(html.potato) .file-icon.is-video {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    border-color: var(--border);
    background: var(--surface);
    color: var(--text);
  }

  :global(html.potato) .file-foot {
    background: var(--surface);
    border-top-color: var(--border);
    color: #000000;
  }

  :global(html.potato) .quick-switch {
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    font-weight: 400;
  }

  :global(html.potato) .quick-switch:hover:not(:disabled) {
    border-color: var(--xp-button-edge);
    background: var(--xp-button);
    box-shadow: var(--xp-hover) !important;
  }

  :global(html.potato) .quick-switch:disabled {
    border-color: var(--xp-button-off-edge);
    background: var(--xp-button-off);
  }

  /* Warnings: a yellow balloon tip. */
  :global(html.potato) .notice.warn {
    border-color: #000000;
    border-radius: 7px;
  }
</style>
