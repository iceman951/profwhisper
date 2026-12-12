<script lang="ts">
  import { formatBytes } from '$shared/format'
  import Icon from '$shared/ui/Icon.svelte'
  import ProgressBar from '$shared/ui/ProgressBar.svelte'
  import { findModel, STT_MODELS } from '../models'
  import type { SpeechToText } from '../stt.svelte'

  let { stt }: { stt: SpeechToText } = $props()

  const backend = $derived(stt.backend ?? 'wasm')
  const downloading = $derived(stt.phase === 'downloading')
  const selectedModel = $derived(stt.modelId ? findModel(stt.modelId) : undefined)
</script>

<div class="models" role="radiogroup" aria-label="เลือกโมเดล">
  {#each STT_MODELS as model (model.id)}
    {@const selected = stt.modelId === model.id}
    {@const cached = stt.cachedModelIds.includes(model.id)}
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      class="model"
      class:selected
      disabled={stt.busy && !selected}
      onclick={() => stt.selectModel(model.id)}
    >
      <div class="head">
        <div class="title-wrap">
          <span class="radio" class:checked={selected} aria-hidden="true"></span>
          <strong class="name">{model.name}</strong>
          {#if model.recommended}
            <span class="pill rec" data-variant="inverse">แนะนำ</span>
          {/if}
        </div>
      </div>

      <p class="desc">{model.description}</p>

      <div class="meta">
        <span class="pill" data-variant="neutral" title="อัตราตัวอักษรผิดบน Thai ASR Leaderboard (ยิ่งน้อยยิ่งแม่น)">
          ผิด {model.cer.toFixed(1)}%
        </span>
        {#if cached}
          <span class="pill">
            <span class="dot" aria-hidden="true"></span>
            <span>ดาวน์โหลดแล้ว</span>
          </span>
        {:else}
          <span class="pill" data-variant="neutral">
            <Icon name="download" size={13} strokeWidth={2} />
            <span>~{model.sizeMB[backend]} MB</span>
          </span>
        {/if}
      </div>
    </button>
  {/each}
</div>

{#if downloading}
  <div class="status-box">
    <div class="status-head">
      <span class="status-label">
        {stt.download.total ? 'กำลังดาวน์โหลดโมเดล' : 'กำลังเตรียมโมเดล…'}
      </span>
      {#if stt.download.total}
        <span class="status-bytes">
          {formatBytes(stt.download.loaded)} / {formatBytes(stt.download.total)}
        </span>
      {/if}
    </div>
    <ProgressBar
      value={stt.download.total ? stt.download.loaded / stt.download.total : null}
      label="กำลังดาวน์โหลดโมเดล"
    />
  </div>
{:else if stt.modelReady}
  <p class="ready-line">
    <span class="dot" aria-hidden="true"></span>
    <span>โมเดลพร้อมแล้ว — เก็บไว้ในเบราว์เซอร์ ครั้งหน้าไม่ต้องดาวน์โหลดอีก</span>
  </p>
{:else}
  <p class="helper">ดาวน์โหลดครั้งแรกครั้งเดียว หลังจากนั้นเบราว์เซอร์จะจำไว้ให้อัตโนมัติ</p>
{/if}

{#if selectedModel}
  <p class="credit">
    โมเดลโดย <a href={selectedModel.credit.url} target="_blank" rel="noreferrer">{selectedModel.credit.name}</a>
    · สัญญาอนุญาต {selectedModel.credit.license}
  </p>
{/if}

<style>
  .models {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .model {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    gap: 10px;
    height: auto;
    white-space: normal;
    padding: 18px;
    border-radius: var(--radius-md);
    border: 1.5px solid var(--border);
    background: var(--surface);
    color: var(--text);
    text-align: left;
    font-weight: 400;
    box-shadow: none;
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard),
      box-shadow var(--duration-fast) var(--ease-standard);
  }

  .model:hover:not(:disabled) {
    background: var(--surface);
    border-color: var(--border-strong);
    box-shadow: var(--shadow-hover);
  }

  .model.selected {
    border-color: var(--accent);
    background: var(--surface-2);
    box-shadow: var(--shadow-xs);
  }

  .model.selected:hover:not(:disabled) {
    background: var(--surface-2);
    border-color: var(--accent);
  }

  .model:disabled {
    cursor: not-allowed;
    opacity: 0.52;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .radio {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 1.5px solid var(--border-strong);
    background: var(--surface);
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
    transition: border-color var(--duration-fast) var(--ease-standard);
  }

  .radio.checked {
    border-color: var(--accent);
  }

  .radio.checked::after {
    content: '';
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--accent);
  }

  .name {
    font-size: 0.98rem;
    font-weight: 600;
    color: var(--text);
  }

  .rec {
    height: 20px;
    padding: 0 8px;
    font-size: var(--font-size-xs);
    font-weight: 600;
  }

  .desc {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.5;
    color: var(--muted);
  }

  .meta {
    margin-top: auto;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    justify-content: flex-start;
  }

  .status-box {
    display: grid;
    gap: 8px;
    padding: 12px 14px;
    border-radius: var(--radius-sm);
    background: var(--surface-2);
    border: 1px solid var(--border);
  }

  .status-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.84rem;
  }

  .status-label {
    color: var(--text-2);
    font-weight: 500;
  }

  .status-bytes {
    color: var(--text);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .ready-line {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.84rem;
    color: var(--text-2);
  }

  .credit {
    margin: 0;
    font-size: var(--font-size-sm);
    color: var(--muted);
  }

  .credit a {
    color: var(--text-2);
    text-underline-offset: 2px;
  }

  .helper {
    margin: 0;
    font-size: 0.84rem;
    color: var(--muted);
  }

  @media (max-width: 600px) {
    .models {
      grid-template-columns: 1fr;
    }
  }
</style>
