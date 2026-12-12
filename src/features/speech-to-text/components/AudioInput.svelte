<script lang="ts">
  import { formatBytes, formatDuration } from '$shared/format'
  import Icon from '$shared/ui/Icon.svelte'
  import { probeDuration } from '../audio'
  import { LANGUAGES } from '../languages'
  import { findModel, supportsBoost } from '../models'
  import { isLongFile, type SpeechToText } from '../stt.svelte'
  import ModelPicker from './ModelPicker.svelte'

  let { stt }: { stt: SpeechToText } = $props()

  let file = $state<File | null>(null)
  let language = $state<string | null>('th')
  let boostRaw = $state('')
  let dragging = $state(false)
  let input: HTMLInputElement

  const processing = $derived(stt.phase === 'decoding' || stt.phase === 'transcribing')
  const boostTerms = $derived(parseTerms(boostRaw))
  const selectedModel = $derived(findModel(stt.modelId))
  const isWhisper = $derived(selectedModel?.engine === 'whisper')
  const canBoost = $derived(selectedModel ? supportsBoost(selectedModel) : true)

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
  const long = $derived(file !== null && isLongFile(duration, file.size))
  const model = $derived(stt.modelId ? findModel(stt.modelId) : undefined)
  // Whisper-family models decode token by token: fine for a lecture clip, very slow for hours of audio without a GPU.
  const slowForThis = $derived(model?.engine === 'whisper' && (long || duration > 30 * 60))

  function pick(files: FileList | null | undefined) {
    const f = files?.[0]
    if (!f) return
    file = f
    duration = NaN
    void probeDuration(f).then((d) => {
      if (file === f) duration = d
    })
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
    <div class="file-info">
      <span class="file-icon">
        <Icon name="file-audio" size={20} strokeWidth={1.8} />
      </span>
      <div class="file-meta">
        <strong class="file-name">{file.name}</strong>
        <span class="file-size">
          {Number.isFinite(duration) ? `${formatBytes(file.size)} · ยาว ${formatDuration(duration)}` : formatBytes(file.size)}
        </span>
      </div>
    </div>
    <button type="button" data-size="sm" disabled={stt.busy} onclick={() => input.click()}>
      <Icon name="refresh" size={14} />
      <span>เปลี่ยนไฟล์</span>
    </button>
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
    <span class="drop-icon">
      <Icon name="upload" size={19} strokeWidth={1.9} />
    </span>
    <span class="drop-title">ลากไฟล์เสียงมาวาง หรือคลิกเพื่อเลือกไฟล์</span>
    <span class="drop-hint">รองรับ MP3, M4A, WAV, OGG, WEBM และวิดีโอ MP4</span>
  </button>
{/if}

{#if long}
  <p class="notice">
    <Icon name="clock" size={14} />
    <span>
      ไฟล์ยาว ระบบจะอ่านและถอดทีละช่วงราว 5 นาที ข้อความจะทยอยขึ้นระหว่างทาง
      และกดหยุดได้ทุกเมื่อโดยเก็บส่วนที่ถอดแล้ว เปิดแท็บนี้ไว้จนเสร็จ
    </span>
  </p>
{/if}

{#if slowForThis && model}
  <p class="notice warn" role="status">
    <Icon name="alert" size={14} />
    <span>
      {model.name} เป็นโมเดลใหญ่ ถอดไฟล์ยาวได้ช้า{stt.backend === 'wasm'
        ? ' และเครื่องนี้ไม่มี WebGPU จึงอาจใช้เวลานานกว่าความยาวไฟล์'
        : ''} แนะนำ VISAI หรือ Paxa PoopeyASR ที่เร็วกว่ามาก
    </span>
  </p>
{/if}

<input bind:this={input} type="file" accept="audio/*,video/*" hidden onchange={(e) => pick(e.currentTarget.files)} />

<div class="boost-wrap">
  <label class="boost-field">
    <span class="boost-head">
      <span>ชื่อและคำเฉพาะที่ต้องการให้จำได้แม่นขึ้น</span>
      {#if canBoost && boostTerms.length > 0}
        <span class="boost-count">{boostTerms.length} คำ</span>
      {/if}
    </span>
    <input
      type="text"
      bind:value={boostRaw}
      placeholder="ไม่บังคับ คั่นแต่ละคำด้วยจุลภาค"
      disabled={stt.busy}
      autocomplete="off"
      spellcheck="false"
    />
  </label>
  {#if !canBoost}
    <small class="boost-note">โมเดลนี้ยังไม่รองรับคำเฉพาะ · รองรับใน Paxa, Whisper และ RNN-T</small>
  {/if}
</div>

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
      <span>ประมวลผลในเครื่องคุณ 100%</span>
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
      <span>กำลังดาวน์โหลดโมเดล…</span>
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
    gap: 6px;
    place-items: center;
    padding: 32px 20px;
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

  .drop-icon {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-xs);
    color: var(--text);
    display: inline-grid;
    place-items: center;
    margin-bottom: 4px;
  }

  .drop-title {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--text);
  }

  .drop-hint {
    font-size: 0.83rem;
    color: var(--muted);
  }

  .file-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 14px 16px;
    border-radius: var(--radius-md);
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-xs);
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard);
  }

  .file-card.dragging {
    border-style: dashed;
    border-color: var(--accent);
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
    gap: 6px;
  }

  .boost-field {
    display: grid;
    gap: 6px;
    font-size: 0.84rem;
    font-weight: 500;
    color: var(--text-2);
  }

  .boost-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  .boost-count {
    font-size: 0.78rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .boost-note {
    font-size: 0.8rem;
    color: var(--muted);
  }

  .action-bar {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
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

  .notice {
    margin: 0;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 14px;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 0.84rem;
    line-height: 1.6;
    color: var(--text-2);
  }

  .notice :global(.icon) {
    flex-shrink: 0;
    margin-top: 3px;
  }

  .notice.warn {
    border-color: var(--border-strong);
    color: var(--text);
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
</style>
