<script lang="ts">
  import { formatBytes, formatDuration } from '$shared/format'
  import EditorialArt from '$shared/ui/EditorialArt.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import { isVideoFile } from '../audio'
  import { BOOST_PRESETS, type BoostPreset } from '../boostPresets'
  import { LANGUAGES } from '../languages'
  import { DEFAULT_MODEL_ID, findModel, supportsBoost } from '../models'
  import { isLongFile, type SpeechToText } from '../stt.svelte'
  import AudioPlayer from './AudioPlayer.svelte'
  import ModelPicker from './ModelPicker.svelte'

  let { stt }: { stt: SpeechToText } = $props()

  let file = $state<File | null>(null)
  let language = $state<string | null>('th')
  let boostRaw = $state('')
  let dragging = $state(false)
  let input: HTMLInputElement

  const processing = $derived(stt.phase === 'decoding' || stt.phase === 'transcribing')
  const boostTerms = $derived(parseTerms(boostRaw))
  const boostTermSet = $derived(new Set(boostTerms))
  const selectedModel = $derived(findModel(stt.modelId))
  const isWhisper = $derived(selectedModel?.engine === 'whisper')
  const canBoost = $derived(selectedModel ? supportsBoost(selectedModel) : true)
  const dlFinalizing = $derived(stt.download.total > 0 && stt.download.loaded >= stt.download.total)

  function isPresetActive(preset: BoostPreset): boolean {
    return preset.terms.every((t) => boostTermSet.has(t))
  }

  function togglePreset(preset: BoostPreset) {
    if (isPresetActive(preset)) {
      const remove = new Set(preset.terms)
      boostRaw = boostTerms.filter((t) => !remove.has(t)).join(', ')
    } else {
      const merged = [...boostTerms]
      for (const t of preset.terms) {
        if (!boostTermSet.has(t)) merged.push(t)
      }
      boostRaw = merged.join(', ')
    }
  }

  function parseTerms(raw: string): string[] {
    const seen = new Set<string>()
    const out: string[] = []
    for (const part of raw.split(/[,،、\n]+/)) {
      const term = part.trim()
      if (term && !seen.has(term)) {
        seen.add(term)
        out.push(term)
      }
    }
    return out
  }

  /** Length of the picked file in seconds (NaN until known / when the browser can't tell). */
  let duration = $state(NaN)
  const video = $derived(file !== null && isVideoFile(file))
  const long = $derived(file !== null && isLongFile(duration, file.size))
  const model = $derived(stt.modelId ? findModel(stt.modelId) : undefined)
  // Whisper-family models decode token by token: fine for a lecture clip, very slow for hours of audio without a GPU.
  const slowForThis = $derived(model?.engine === 'whisper' && (long || duration > 30 * 60))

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
        <span class="file-icon">
          <Icon name="file-audio" size={20} strokeWidth={1.8} />
        </span>
        <div class="file-meta">
          <strong class="file-name">{file.name}</strong>
          <span class="file-size">
            {Number.isFinite(duration) ? `${formatBytes(file.size)} · ยาว ${formatDuration(duration)}` : formatBytes(file.size)}{video ? ' · วิดีโอ (เล่นเฉพาะเสียง)' : ''}
          </span>
        </div>
      </div>
      <button type="button" data-size="sm" disabled={stt.busy} onclick={() => input.click()}>
        <Icon name="refresh" size={14} />
        <span>เปลี่ยนไฟล์</span>
      </button>
    </div>

    <AudioPlayer {file} onDuration={(d) => (duration = d)} />

    {#if long}
      <div class="file-foot">
        <Icon name="clock" size={14} />
        <span>
          ไฟล์ยาว ระบบจะแบ่งถอดทีละช่วงราว 5 นาทีและทยอยแสดงผลระหว่างทาง กดหยุดได้ทุกเมื่อ เปิดแท็บนี้ไว้จนเสร็จ
        </span>
      </div>
    {/if}
  </div>
{:else}
  <button
    type="button"
    class="drop"
    class:dragging
    disabled={stt.busy}
    onclick={() => input.click()}
    ondragover={onDragOver}
    ondragleave={() => (dragging = false)}
    ondrop={onDrop}
  >
    <EditorialArt variant="drop" />
    <span class="drop-title">ลากไฟล์เสียงมาวาง หรือคลิกเพื่อเลือกไฟล์</span>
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

{#if slowForThis && model}
  <div class="notice warn" role="status">
    <div class="warn-copy">
      <Icon name="alert" size={15} />
      <span>
        <strong>{model.name}</strong> เป็นโมเดลขนาดใหญ่ จึงถอดไฟล์ยาวได้ช้า{stt.backend === 'wasm'
          ? ' และเครื่องนี้ไม่มี WebGPU จึงอาจใช้เวลานานกว่าความยาวไฟล์'
          : ''}
      </span>
    </div>
    <div class="warn-actions">
      <button
        type="button"
        class="quick-switch"
        disabled={stt.busy}
        onclick={() => stt.selectModel(DEFAULT_MODEL_ID)}
      >
        สลับไป VISAI
      </button>
      <button
        type="button"
        class="quick-switch"
        disabled={stt.busy}
        onclick={() => stt.selectModel('paxalabs/paxa-poopeyasr-50m')}
      >
        สลับไป Paxa (57 MB)
      </button>
    </div>
  </div>
{/if}

<input bind:this={input} type="file" accept="audio/*,video/*" hidden onchange={(e) => pick(e.currentTarget.files)} />

<!-- Only for models that can use it. What was typed is kept while another model is picked. -->
{#if canBoost}
  <div class="boost-wrap">
    <div class="boost-head">
      <label class="boost-label" for="boost-terms-input">ชื่อและคำเฉพาะที่ต้องการให้จำได้แม่นขึ้น</label>
      {#if boostTerms.length > 0}
        <span class="boost-meta">
          <span class="boost-count">{boostTerms.length} คำ</span>
          <button
            type="button"
            class="boost-clear"
            disabled={stt.busy}
            onclick={() => (boostRaw = '')}
          >
            ล้าง
          </button>
        </span>
      {/if}
    </div>

    <input
      id="boost-terms-input"
      type="text"
      bind:value={boostRaw}
      placeholder="ไม่บังคับ คั่นแต่ละคำด้วยจุลภาค"
      disabled={stt.busy}
      autocomplete="off"
      spellcheck="false"
    />

    <div class="preset-row" role="group" aria-label="ชุดคำเฉพาะสำเร็จรูป">
      <span class="preset-label">ชุดคำสำเร็จรูป:</span>
      {#each BOOST_PRESETS as preset (preset.id)}
        {@const active = isPresetActive(preset)}
        <button
          type="button"
          class="preset-chip"
          class:active
          aria-pressed={active}
          disabled={stt.busy}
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
  </div>
{/if}

<ModelPicker {stt} />

<div class="action-bar">
  {#if isWhisper}
    <label class="lang-field">
      <span>ภาษาในไฟล์</span>
      <select bind:value={language} disabled={stt.busy}>
        {#each LANGUAGES as lang (lang.code)}
          <option value={lang.code}>{lang.label}</option>
        {/each}
      </select>
    </label>
  {:else}
    <p class="privacy inline">
      <Icon name="lock" size={13} />
      <span>ประมวลผลในเครื่องนี้</span>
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
      <span>{dlFinalizing ? 'กำลังเตรียมโมเดล…' : 'กำลังดาวน์โหลดโมเดล…'}</span>
    {:else if processing}
      <span class="spinner" aria-hidden="true"></span>
      <span>กำลังแปลง…</span>
    {:else}
      <Icon name="waveform" size={17} strokeWidth={2.1} />
      <span>แปลงเป็นข้อความ</span>
    {/if}
  </button>
</div>

{#if isWhisper}
  <p class="privacy">
    <Icon name="lock" size={13} />
    <span>ไฟล์เสียงไม่ถูกส่งไปที่ไหน ทุกอย่างประมวลผลในเครื่องคุณ</span>
  </p>
{/if}

<style>
  .drop {
    width: 100%;
    height: auto;
    white-space: normal;
    display: grid;
    gap: 10px;
    place-items: center;
    padding: 28px 20px;
    border: 1.5px dashed var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--surface-2);
    color: var(--text);
    text-align: center;
    font-weight: 400;
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard);
  }

  .drop:hover:not(:disabled),
  .drop.dragging {
    border-color: var(--accent);
    background: var(--surface);
  }

  .drop-title {
    font-size: 0.96rem;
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
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--text);
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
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
    font-size: 0.8rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .boost-wrap {
    display: grid;
    gap: 8px;
  }

  .boost-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  .boost-label {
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

  .preset-label {
    font-size: 0.78rem;
    color: var(--muted);
    margin-right: 2px;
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
    font-weight: 700;
  }

  :global(html.potato) .format-chips span {
    padding: 0 2px;
    border-color: transparent;
    background: transparent;
    color: var(--muted);
    letter-spacing: 0;
  }

  :global(html.potato) .file-icon {
    border-color: var(--border);
    background: var(--surface);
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
