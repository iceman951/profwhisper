<script lang="ts">
  import { formatBytes } from '$shared/format'
  import Icon from '$shared/ui/Icon.svelte'
  import ProgressBar from '$shared/ui/ProgressBar.svelte'
  import { findModel, STT_MODELS } from '../models'
  import type { SpeechToText } from '../stt.svelte'

  let { stt }: { stt: SpeechToText } = $props()

  let open = $state(false)
  let filter = $state<'all' | 'cached'>('all')
  let confirmDeleteId = $state<string | null>(null)
  let confirmTimer: ReturnType<typeof setTimeout> | null = null

  const backend = $derived(stt.backend ?? 'wasm')
  const downloading = $derived(stt.phase === 'downloading')
  const selectedModel = $derived(findModel(stt.modelId) ?? STT_MODELS[0])
  const selectedCached = $derived(stt.cachedModelIds.includes(selectedModel.id))
  const selectedReady = $derived(stt.modelReady)
  const cachedModels = $derived(STT_MODELS.filter((m) => stt.cachedModelIds.includes(m.id)))
  const cachedTotalMB = $derived(cachedModels.reduce((sum, m) => sum + m.sizeMB[backend], 0))
  const visibleModels = $derived(filter === 'cached' && cachedModels.length > 0 ? cachedModels : STT_MODELS)

  function clearConfirm() {
    if (confirmTimer) {
      clearTimeout(confirmTimer)
      confirmTimer = null
    }
    confirmDeleteId = null
  }

  function requestDelete(modelId: string) {
    if (confirmDeleteId === modelId) {
      clearConfirm()
      stt.deleteModel(modelId)
      return
    }
    clearConfirm()
    confirmDeleteId = modelId
    confirmTimer = setTimeout(clearConfirm, 3500)
  }

  function toggleOpen() {
    open = !open
    if (!open) clearConfirm()
  }
</script>

<div class="picker">
  <div class="model-bar">
    <div class="bar-info">
      <span
        class="dot"
        data-variant={selectedReady || selectedCached ? undefined : 'neutral'}
        aria-hidden="true"
      ></span>
      <div class="bar-text">
        <div class="bar-title">
          <strong class="bar-name">{selectedModel.name}</strong>
          {#if selectedModel.recommended}
            <span class="pill rec" data-variant="inverse">แนะนำ</span>
          {/if}
        </div>
        <span class="bar-sub">
          {#if selectedReady}
            โหลดแล้ว (พร้อมใช้) · ~{selectedModel.sizeMB[backend]} MB · ผิด {selectedModel.cer.toFixed(1)}%
          {:else if selectedCached}
            โหลดแล้ว · ~{selectedModel.sizeMB[backend]} MB · ผิด {selectedModel.cer.toFixed(1)}%
          {:else}
            ยังไม่โหลด · ~{selectedModel.sizeMB[backend]} MB · ผิด {selectedModel.cer.toFixed(1)}%
          {/if}
        </span>
      </div>
    </div>

    <div class="bar-actions">
      {#if !selectedCached && !downloading}
        <button
          type="button"
          data-variant="primary"
          data-size="sm"
          disabled={stt.busy}
          onclick={() => {
            clearConfirm()
            stt.downloadModel(selectedModel.id)
          }}
        >
          <Icon name="download" size={13} strokeWidth={2.1} />
          <span>ดาวน์โหลด</span>
        </button>
      {/if}

      <button
        type="button"
        data-size="sm"
        disabled={stt.busy}
        aria-expanded={open}
        onclick={toggleOpen}
      >
        <span>{open ? 'ปิด' : 'เปลี่ยนโมเดล'}</span>
        <span class="chev" class:open aria-hidden="true">
          <Icon name="chevron-down" size={14} />
        </span>
      </button>
    </div>
  </div>

  {#if downloading}
    <div class="status-box">
      <div class="status-head">
        <span class="status-label">
          {stt.download.total ? `กำลังดาวน์โหลด ${selectedModel.name}` : `กำลังเตรียม ${selectedModel.name}…`}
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
  {/if}

  {#if open}
    <div class="drawer">
      <div class="drawer-head">
        <span class="cache-summary">
          {#if cachedModels.length > 0}
            <span class="dot" aria-hidden="true"></span>
            <span>โหลดไว้แล้ว {cachedModels.length}/{STT_MODELS.length} โมเดล (~{cachedTotalMB} MB)</span>
          {:else}
            <span>ยังไม่ได้โหลดโมเดลไว้ในเครื่อง ({STT_MODELS.length} โมเดล)</span>
          {/if}
        </span>

        {#if cachedModels.length > 0}
          <div class="filters" role="group" aria-label="กรองรายการโมเดล">
            <button
              type="button"
              class="filter-btn"
              aria-pressed={filter === 'all'}
              onclick={() => (filter = 'all')}
            >
              ทั้งหมด
            </button>
            <button
              type="button"
              class="filter-btn"
              aria-pressed={filter === 'cached'}
              onclick={() => (filter = 'cached')}
            >
              โหลดแล้ว ({cachedModels.length})
            </button>
          </div>
        {/if}
      </div>

      <div class="model-list" role="radiogroup" aria-label="เลือกโมเดล">
        {#each visibleModels as model (model.id)}
          {@const selected = stt.modelId === model.id}
          {@const cached = stt.cachedModelIds.includes(model.id)}
          {@const loaded = stt.loadedModelId === model.id}
          {@const deleting = stt.deletingModelId === model.id}
          {@const confirming = confirmDeleteId === model.id}
          <div class="model-row" class:selected>
            <button
              type="button"
              role="radio"
              aria-checked={selected}
              class="row-select"
              disabled={stt.busy && !selected}
              onclick={() => {
                clearConfirm()
                stt.selectModel(model.id)
                open = false
              }}
            >
              <div class="row-left">
                <span class="radio" class:checked={selected} aria-hidden="true"></span>
                <div class="row-text">
                  <div class="row-title">
                    <strong class="row-name">{model.name}</strong>
                    {#if model.recommended}
                      <span class="pill rec" data-variant="inverse">แนะนำ</span>
                    {/if}
                  </div>
                  <span class="row-desc">{model.description}</span>
                </div>
              </div>

              <div class="row-pills">
                <span class="pill" data-variant="neutral" title="อัตราตัวอักษรผิดบน Thai ASR Leaderboard (ยิ่งน้อยยิ่งแม่น)">
                  ผิด {model.cer.toFixed(1)}%
                </span>
                {#if cached}
                  <span class="pill cached">
                    <span class="dot" aria-hidden="true"></span>
                    <span>{loaded ? 'พร้อมใช้' : 'โหลดแล้ว'} · ~{model.sizeMB[backend]} MB</span>
                  </span>
                {:else}
                  <span class="pill" data-variant="neutral">
                    ~{model.sizeMB[backend]} MB
                  </span>
                {/if}
              </div>
            </button>

            {#if cached}
              <button
                type="button"
                class="delete-btn"
                class:confirming
                disabled={stt.busy}
                title={deleting
                  ? 'กำลังลบ…'
                  : confirming
                    ? 'คลิกอีกครั้งเพื่อยืนยันการลบ'
                    : `ลบ ${model.name} ออกจากเครื่อง`}
                aria-label={deleting
                  ? `กำลังลบ ${model.name}`
                  : confirming
                    ? `ยืนยันลบ ${model.name}`
                    : `ลบ ${model.name} ออกจากเครื่อง`}
                onclick={() => requestDelete(model.id)}
              >
                {#if deleting}
                  <span>กำลังลบ…</span>
                {:else if confirming}
                  <Icon name="trash" size={13} strokeWidth={2} />
                  <span>ยืนยันลบ?</span>
                {:else}
                  <Icon name="trash" size={14} strokeWidth={1.8} />
                {/if}
              </button>
            {:else}
              <button
                type="button"
                class="download-btn"
                disabled={stt.busy}
                title={`ดาวน์โหลด ${model.name} (~${model.sizeMB[backend]} MB)`}
                aria-label={`ดาวน์โหลด ${model.name} (~${model.sizeMB[backend]} MB)`}
                onclick={() => {
                  clearConfirm()
                  stt.downloadModel(model.id)
                }}
              >
                {#if downloading && selected}
                  <span>กำลังโหลด…</span>
                {:else}
                  <Icon name="download" size={13} strokeWidth={2} />
                  <span>โหลด</span>
                {/if}
              </button>
            {/if}
          </div>
        {/each}
      </div>

      <p class="credit">
        โมเดลโดย <a href={selectedModel.credit.url} target="_blank" rel="noreferrer">{selectedModel.credit.name}</a>
        · สัญญาอนุญาต {selectedModel.credit.license}
      </p>
    </div>
  {/if}
</div>

<style>
  .picker {
    display: grid;
    gap: 10px;
  }

  .model-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    border: 1px solid var(--border);
  }

  .bar-info {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .bar-text {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .bar-title {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }

  .bar-name {
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--text);
  }

  .bar-sub {
    font-size: 0.8rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .bar-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .chev {
    display: inline-flex;
    transition: transform var(--duration-fast) var(--ease-standard);
  }

  .chev.open {
    transform: rotate(180deg);
  }

  .rec {
    height: 20px;
    padding: 0 8px;
    font-size: var(--font-size-xs);
    font-weight: 600;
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

  .drawer {
    display: grid;
    gap: 8px;
    padding: 10px;
    border-radius: var(--radius-md);
    border: 1px solid var(--border);
    background: var(--surface-2);
  }

  .drawer-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 2px 4px;
  }

  .cache-summary {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }

  .filters {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .filter-btn {
    height: var(--size-element-xs);
    padding: 0 10px;
    font-size: var(--font-size-xs);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .filter-btn[aria-pressed='true'] {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }

  .filter-btn[aria-pressed='true']:hover {
    background: var(--accent-hover);
    border-color: var(--accent-hover);
  }

  .model-list {
    max-height: 400px;
    overflow: auto;
    display: grid;
    gap: 6px;
  }

  .model-row {
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    background: var(--surface);
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      box-shadow var(--duration-fast) var(--ease-standard);
  }

  .model-row:hover {
    border-color: var(--border-strong);
  }

  .model-row.selected {
    border-color: var(--accent);
    box-shadow: var(--shadow-xs);
  }

  .row-select {
    flex: 1;
    min-width: 0;
    height: auto;
    white-space: normal;
    border: none;
    border-radius: var(--radius-sm);
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    color: var(--text);
    text-align: left;
    font-weight: 400;
  }

  .row-select:hover:not(:disabled) {
    background: transparent;
  }

  .row-select:focus-visible {
    outline-offset: -2px;
  }

  .row-left {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    min-width: 0;
  }

  .radio {
    margin-top: 3px;
    width: 16px;
    height: 16px;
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
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent);
  }

  .row-text {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .row-title {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }

  .row-name {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text);
  }

  .row-desc {
    font-size: 0.8rem;
    line-height: 1.45;
    color: var(--muted);
  }

  .row-pills {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .pill.cached {
    background: var(--success-bg);
    border-color: var(--success-border);
    color: var(--success);
  }

  .delete-btn {
    flex-shrink: 0;
    height: var(--size-element-xs);
    min-width: var(--size-element-xs);
    padding: 0 7px;
    margin-right: 10px;
    border-color: var(--border);
    background: var(--surface-2);
    color: var(--muted);
    font-size: var(--font-size-xs);
  }

  .delete-btn:hover:not(:disabled) {
    background: var(--danger-bg);
    border-color: var(--danger-border);
    color: var(--danger);
  }

  .delete-btn.confirming {
    padding: 0 10px;
    background: var(--danger-bg);
    border-color: var(--danger-border);
    color: var(--danger);
    font-weight: 600;
  }

  .download-btn {
    flex-shrink: 0;
    height: var(--size-element-xs);
    padding: 0 10px;
    margin-right: 10px;
    border-color: var(--border-strong);
    background: var(--surface);
    color: var(--text);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .download-btn:hover:not(:disabled) {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }

  .credit {
    margin: 2px 4px 2px;
    font-size: var(--font-size-xs);
    color: var(--muted);
  }

  .credit a {
    color: var(--text-2);
    text-underline-offset: 2px;
  }

  @media (max-width: 600px) {
    .row-select {
      flex-direction: column;
      align-items: flex-start;
    }

    .row-pills {
      padding-left: 26px;
      flex-wrap: wrap;
    }
  }
</style>
