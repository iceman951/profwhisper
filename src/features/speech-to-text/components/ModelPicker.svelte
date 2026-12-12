<script lang="ts">
  import { potato } from '$shared/potato.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import { findModel, POTATO_MAX_MB } from '../models'
  import type { SpeechToText } from '../stt.svelte'

  interface Props {
    stt: SpeechToText
  }

  let { stt }: Props = $props()
  let open = $state(false)
  let filter = $state<'all' | 'cached'>('all')
  let confirmDeleteId = $state<string | null>(null)
  let dialog: HTMLDialogElement
  let confirmTimer: ReturnType<typeof setTimeout> | null = null

  const backend = $derived(stt.backend ?? 'wasm')
  const downloading = $derived(stt.phase === 'downloading')
  const selectedModel = $derived(findModel(stt.modelId) ?? stt.models[0])
  const selectedCached = $derived(stt.cachedModelIds.includes(selectedModel.id))
  const selectedReady = $derived(stt.modelReady)
  const cachedModels = $derived(stt.models.filter((m) => stt.cachedModelIds.includes(m.id)))
  const cachedTotalMB = $derived(cachedModels.reduce((sum, m) => sum + m.sizeMB[backend], 0))
  const dlPct = $derived(stt.download.total > 0 ? Math.round((stt.download.loaded / stt.download.total) * 100) : 0)
  const CER_TITLE = 'อัตราตัวอักษรผิด (CER) จาก Thai ASR Leaderboard แบบ Offline ไม่รวมชุดภาษาอีสาน ยิ่งน้อยยิ่งแม่น'
  const visibleModels = $derived(filter === 'cached' && cachedModels.length > 0 ? cachedModels : stt.models)

  function clearConfirm() {
    confirmDeleteId = null
    if (confirmTimer) {
      clearTimeout(confirmTimer)
      confirmTimer = null
    }
  }

  function requestDelete(e: MouseEvent, id: string) {
    e.stopPropagation()
    if (confirmDeleteId === id) {
      clearConfirm()
      void stt.deleteModel(id)
      return
    }
    clearConfirm()
    confirmDeleteId = id
    confirmTimer = setTimeout(() => {
      confirmDeleteId = null
      confirmTimer = null
    }, 3500)
  }

  function openModal() {
    clearConfirm()
    open = true
    if (dialog && !dialog.open) {
      dialog.showModal()
    }
  }

  function closeModal() {
    clearConfirm()
    open = false
    if (dialog && dialog.open) {
      dialog.close()
    }
  }

  function handleDialogClick(e: MouseEvent) {
    if (e.target === dialog) {
      closeModal()
    }
  }

  function handleSelect(id: string) {
    stt.selectModel(id)
    clearConfirm()
    closeModal()
  }
</script>

<div class="picker">
  <div class="picker-head">
    <span class="field-label">โมเดลถอดเสียง</span>
    {#if cachedModels.length > 0}
      <span class="cache-summary">
        โหลดไว้แล้ว {cachedModels.length}/{stt.models.length} · {cachedTotalMB.toLocaleString()} MB
      </span>
    {/if}
  </div>

  <!-- Closed inline combobox bar: distinctly crisp white on the workspace surface -->
  <div
    class="model-bar"
    class:ready={selectedReady}
    class:busy={stt.busy}
  >
    <div class="bar-left">
      <span
        class="status-dot"
        class:ready={selectedReady}
        class:cached={selectedCached && !selectedReady}
        aria-hidden="true"
      ></span>
      <div class="bar-info">
        <div class="bar-title-line">
          <span class="bar-name">{selectedModel.name}</span>
          {#if selectedModel.recommended}
            <span class="badge-chip">แนะนำ</span>
          {/if}
        </div>
        <span class="bar-meta">
          {#if selectedReady}
            พร้อมใช้งาน
          {:else if selectedCached}
            โหลดไว้แล้วในเครื่อง
          {:else}
            ยังไม่โหลด
          {/if}
          · ~{selectedModel.sizeMB[backend]} MB · <span title={CER_TITLE}>ผิด {selectedModel.cer.toFixed(1)}%</span>
        </span>
      </div>
    </div>

    <div class="bar-actions">
      {#if !selectedCached}
        <button
          type="button"
          class="bar-btn download"
          disabled={stt.busy || downloading}
          onclick={() => stt.downloadModel(selectedModel.id)}
        >
          <Icon name="download" size={14} />
          <span>ดาวน์โหลด</span>
        </button>
      {/if}

      <button
        type="button"
        class="bar-btn trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onclick={openModal}
      >
        <span>เปลี่ยนโมเดล</span>
        <Icon name="chevron-down" size={15} />
      </button>
    </div>
  </div>

  {#if potato.on}
    <p class="potato-note">
      โหมด potato เปิดอยู่ · แสดงเฉพาะ {stt.models.length} โมเดลเล็ก (ไม่เกิน {POTATO_MAX_MB} MB) ที่ถอดบน CPU ได้ดี
    </p>
  {/if}
</div>

<!-- Elevated modal / bottom sheet for choosing, downloading, and deleting models -->
<dialog
  bind:this={dialog}
  class="model-dialog"
  aria-label="เลือกโมเดลถอดเสียง"
  onclick={handleDialogClick}
  onclose={() => {
    open = false
    clearConfirm()
  }}
>
  <div class="dialog-shell">
    <header class="dialog-header">
      <div class="dialog-title-group">
        <h2>เลือกโมเดลถอดเสียง</h2>
        <p class="dialog-sub">
          ทำงานบนเบราว์เซอร์ทั้งหมด ({backend === 'webgpu' ? 'WebGPU' : 'CPU / WASM'}) · โหลดแล้ว {cachedModels.length}/{stt.models.length} โมเดล
        </p>
      </div>
      <button
        type="button"
        class="close-btn"
        aria-label="ปิดหน้าต่าง"
        onclick={closeModal}
      >
        <Icon name="x" size={16} />
      </button>
    </header>

    <div class="dialog-toolbar">
      <div class="filter-tabs" role="tablist" aria-label="ตัวกรองโมเดล">
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'all'}
          class="tab"
          class:active={filter === 'all'}
          onclick={() => (filter = 'all')}
        >
          {potato.on ? 'potato' : 'ทั้งหมด'} ({stt.models.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'cached'}
          class="tab"
          class:active={filter === 'cached'}
          disabled={cachedModels.length === 0}
          onclick={() => (filter = 'cached')}
        >
          โหลดแล้ว ({cachedModels.length})
        </button>
      </div>

      {#if cachedModels.length > 0}
        <span class="storage-pill">ใช้พื้นที่ ~{cachedTotalMB.toLocaleString()} MB</span>
      {/if}
    </div>

    {#if downloading && stt.download}
      <div class="dl-bar" role="status">
        <div class="dl-top">
          <span>
            กำลังดาวน์โหลด {selectedModel.name}
          </span>
          <span class="dl-pct">{dlPct}%</span>
        </div>
        <div class="dl-track">
          <div class="dl-fill" style:width="{dlPct}%"></div>
        </div>
      </div>
    {/if}

    <div class="dialog-list" role="radiogroup" aria-label="รายการโมเดล">
      {#each visibleModels as m (m.id)}
        {@const active = stt.modelId === m.id}
        {@const cached = stt.cachedModelIds.includes(m.id)}
        {@const loaded = stt.loadedModelId === m.id}
        {@const deleting = stt.deletingModelId === m.id}
        {@const confirming = confirmDeleteId === m.id}
        {@const size = m.sizeMB[backend]}

        <div class="model-row" class:active>
          <button
            type="button"
            class="row-main"
            role="radio"
            aria-checked={active}
            disabled={stt.busy}
            onclick={() => handleSelect(m.id)}
          >
            <span class="radio-dot" class:checked={active} aria-hidden="true"></span>
            <span class="row-copy">
              <span class="row-head">
                <span class="row-name">{m.name}</span>
                {#if m.recommended}
                  <span class="badge-chip">แนะนำ</span>
                {/if}
                {#if active}
                  <span class="selected-tag">ที่เลือก</span>
                {/if}
              </span>
              <span class="row-note">{m.description}</span>
            </span>
          </button>

          <div class="row-meta">
            <span class="metric-chip" title={CER_TITLE}>ผิด {m.cer.toFixed(1)}%</span>

            {#if loaded}
              <span class="state-chip cached" title="พร้อมใช้ในหน่วยความจำ">
                <span class="chip-dot"></span>
                <span>พร้อมใช้ · ~{size} MB</span>
              </span>
            {:else if cached}
              <span class="state-chip cached" title="บันทึกไว้ในแคชเบราว์เซอร์แล้ว">
                <span class="chip-dot"></span>
                <span>โหลดแล้ว · ~{size} MB</span>
              </span>
            {:else}
              <span class="state-chip" title="ขนาดไฟล์โดยประมาณ">
                <span>~{size} MB</span>
              </span>
            {/if}

            {#if cached}
              <button
                type="button"
                class="row-action danger"
                class:confirming
                disabled={stt.busy || deleting}
                title={confirming ? 'กดอีกครั้งเพื่อลบไฟล์โมเดลออกจากเครื่อง' : 'ลบไฟล์โมเดลที่โหลดไว้'}
                onclick={(e) => requestDelete(e, m.id)}
              >
                <Icon name="trash" size={14} />
                {#if deleting}
                  <span>กำลังลบ...</span>
                {:else if confirming}
                  <span>ยืนยันลบ</span>
                {/if}
              </button>
            {:else}
              <button
                type="button"
                class="row-action dl"
                disabled={stt.busy || downloading}
                title="ดาวน์โหลดโมเดลนี้เก็บไว้ในเครื่อง"
                onclick={(e) => {
                  e.stopPropagation()
                  stt.downloadModel(m.id)
                }}
              >
                <Icon name="download" size={14} />
                <span>{downloading && active ? `${dlPct}%` : 'โหลด'}</span>
              </button>
            {/if}
          </div>
        </div>
      {/each}
    </div>

    <footer class="dialog-footer">
      <div class="credit-info">
        {#if selectedModel.credit}
          <span>โมเดลโดย</span>
          <a href={selectedModel.credit.url} target="_blank" rel="noopener noreferrer">
            {selectedModel.credit.name}
          </a>
          <span aria-hidden="true">·</span>
          <span>{selectedModel.credit.license}</span>
        {:else}
          <span>ข้อมูลแคชจะถูกเก็บไว้เฉพาะในเบราว์เซอร์ของคุณ</span>
        {/if}
      </div>

      <button type="button" data-variant="primary" data-size="sm" onclick={closeModal}>
        เสร็จสิ้น
      </button>
    </footer>
  </div>
</dialog>

<style>
  .potato-note {
    margin: 8px 0 0;
    font-size: var(--font-size-sm);
    color: var(--muted);
  }

  .picker {
    display: grid;
    gap: 8px;
  }

  .picker-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .field-label {
    font-size: var(--font-size-body);
    font-weight: 600;
    color: var(--text);
  }

  .cache-summary {
    font-size: var(--font-size-caption);
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  /* Inline combobox trigger bar */
  .model-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-strong);
    background: var(--surface);
    box-shadow: var(--shadow-xs);
    transition: border-color var(--duration-fast) var(--ease-standard), box-shadow var(--duration-fast) var(--ease-standard);
  }

  .model-bar:hover:not(.busy) {
    border-color: var(--text);
  }

  .model-bar.ready {
    border-color: var(--border-strong);
  }

  .bar-left {
    display: flex;
    align-items: center;
    gap: 11px;
    min-width: 0;
    flex: 1;
  }

  .status-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--border-strong);
  }

  .status-dot.ready {
    background: var(--dot-green);
    box-shadow: 0 0 0 3px var(--success-bg);
  }

  .status-dot.cached {
    background: var(--dot-green);
  }

  .bar-info {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .bar-title-line {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }

  .bar-name {
    font-size: 14.5px;
    font-weight: 650;
    color: var(--text);
    line-height: 1.3;
  }

  .bar-meta {
    font-size: var(--font-size-caption);
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
    line-height: 1.35;
  }

  .bar-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .bar-btn {
    min-height: 34px;
    padding: 0 12px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-caption);
    font-weight: 600;
    gap: 6px;
    border: 1px solid var(--border-strong);
    background: var(--surface-2);
    color: var(--text);
  }

  .bar-btn:hover:not(:disabled) {
    background: var(--surface-3);
    border-color: var(--text);
  }

  .bar-btn.download {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }

  .bar-btn.download:hover:not(:disabled) {
    background: var(--accent-hover);
    border-color: var(--accent-hover);
  }

  .badge-chip {
    display: inline-flex;
    align-items: center;
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    background: var(--accent);
    color: var(--on-accent);
    font-size: 11px;
    font-weight: 600;
    line-height: 1.5;
  }

  /* Native modal dialog */
  .model-dialog {
    margin: auto;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    background: var(--surface);
    color: var(--text);
    width: min(680px, calc(100vw - 24px));
    max-height: min(82vh, 720px);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.18), 0 4px 16px rgba(0, 0, 0, 0.08);
    overflow: hidden;
  }

  .model-dialog::backdrop {
    background: rgba(15, 15, 20, 0.45);
    backdrop-filter: blur(4px);
  }

  .dialog-shell {
    display: flex;
    flex-direction: column;
    max-height: min(82vh, 720px);
  }

  .dialog-header {
    flex-shrink: 0;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 18px 20px 14px;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }

  .dialog-title-group {
    display: grid;
    gap: 3px;
  }

  .dialog-header h2 {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
    letter-spacing: -0.015em;
    color: var(--text);
  }

  .dialog-sub {
    margin: 0;
    font-size: var(--font-size-caption);
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .close-btn {
    width: 34px;
    height: 34px;
    padding: 0;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text-2);
    flex-shrink: 0;
  }

  .close-btn:hover {
    background: var(--surface-3);
    color: var(--text);
  }

  .dialog-toolbar {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 20px;
    background: var(--surface-2);
    border-bottom: 1px solid var(--border);
    flex-wrap: wrap;
  }

  .filter-tabs {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px;
    border-radius: var(--radius-pill);
    background: var(--surface);
    border: 1px solid var(--border);
  }

  .tab {
    min-height: 28px;
    padding: 0 11px;
    border-radius: var(--radius-pill);
    border: 0;
    background: transparent;
    color: var(--text-2);
    font-size: var(--font-size-caption);
    font-weight: 500;
  }

  .tab:hover:not(:disabled) {
    color: var(--text);
  }

  .tab.active {
    background: var(--accent);
    color: var(--on-accent);
  }

  .storage-pill {
    font-size: var(--font-size-caption);
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }

  .dl-bar {
    flex-shrink: 0;
    display: grid;
    gap: 6px;
    padding: 10px 20px;
    background: var(--surface-2);
    border-bottom: 1px solid var(--border);
  }

  .dl-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: var(--font-size-caption);
    color: var(--text-2);
  }

  .dl-pct {
    font-weight: 700;
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }

  .dl-track {
    height: 4px;
    border-radius: var(--radius-pill);
    background: var(--border);
    overflow: hidden;
  }

  .dl-fill {
    height: 100%;
    background: var(--accent);
    transition: width 160ms ease;
  }

  /* Flat hairline-divided list */
  .dialog-list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--surface);
  }

  .model-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 0 20px 0 0;
    border-bottom: 1px solid var(--border);
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .model-row:last-child {
    border-bottom: 0;
  }

  .model-row:hover {
    background: var(--surface-2);
  }

  .model-row.active {
    background: var(--accent-soft);
    box-shadow: inset 3px 0 0 var(--accent);
  }

  .row-main {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    flex: 1;
    min-width: 0;
    padding: 14px 12px 14px 20px;
    /* It's a <button>: undo the global fixed pill height and no-wrap so the description sits inside the row. */
    height: auto;
    white-space: normal;
    border: 0;
    border-radius: 0;
    background: transparent;
    text-align: left;
    justify-content: flex-start;
    font-weight: 400;
  }

  .row-main:hover:not(:disabled) {
    background: transparent;
  }

  .radio-dot {
    width: 17px;
    height: 17px;
    border-radius: 50%;
    border: 1.7px solid var(--border-strong);
    margin-top: 2px;
    flex-shrink: 0;
    background: var(--surface);
    position: relative;
  }

  .radio-dot.checked {
    border-color: var(--accent);
    background: var(--accent);
    box-shadow: inset 0 0 0 3.5px var(--surface);
  }

  .row-copy {
    display: grid;
    gap: 3px;
    min-width: 0;
  }

  .row-head {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }

  .row-name {
    font-size: 14px;
    font-weight: 650;
    color: var(--text);
  }

  .selected-tag {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-2);
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border-strong);
    background: var(--surface);
  }

  .row-note {
    font-size: var(--font-size-caption);
    color: var(--text-2);
    line-height: 1.45;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .row-meta {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-shrink: 0;
  }

  .metric-chip,
  .state-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: var(--radius-pill);
    font-size: 12px;
    font-weight: 500;
    color: var(--text-2);
    background: var(--surface-2);
    border: 1px solid var(--border);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .state-chip.cached {
    color: var(--success);
    background: var(--success-bg);
    border-color: transparent;
    font-weight: 600;
  }

  .chip-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--dot-green);
  }

  .row-action {
    min-height: 30px;
    padding: 0 10px;
    border-radius: var(--radius-pill);
    font-size: 12px;
    font-weight: 600;
    gap: 5px;
    flex-shrink: 0;
  }

  .row-action.dl {
    background: var(--surface);
    border: 1px solid var(--border-strong);
    color: var(--text);
  }

  .row-action.dl:hover:not(:disabled) {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }

  .row-action.danger {
    padding: 0 8px;
    background: transparent;
    border: 1px solid transparent;
    color: var(--muted);
  }

  .row-action.danger:hover:not(:disabled) {
    color: var(--danger);
    background: var(--danger-bg);
    border-color: var(--danger-border);
  }

  .row-action.danger.confirming {
    padding: 0 10px;
    background: var(--danger);
    border-color: var(--danger);
    color: var(--on-accent);
  }

  .dialog-footer {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 20px;
    border-top: 1px solid var(--border);
    background: var(--surface-2);
    flex-wrap: wrap;
  }

  .credit-info {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 12px;
    color: var(--muted);
  }

  .credit-info a {
    color: var(--text-2);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .credit-info a:hover {
    color: var(--text);
  }

  @media (max-width: 600px) {
    .model-bar {
      flex-direction: column;
      align-items: stretch;
    }

    .bar-actions {
      justify-content: flex-end;
    }

    .model-dialog {
      margin: auto auto 0;
      width: 100vw;
      max-width: 100vw;
      max-height: 86vh;
      border-radius: var(--radius-xl) var(--radius-xl) 0 0;
      border-bottom: 0;
    }

    .dialog-shell {
      max-height: 86vh;
    }

    .model-row {
      flex-direction: column;
      align-items: stretch;
      padding: 0;
    }

    .row-main {
      padding: 13px 16px 6px;
    }

    .row-meta {
      padding: 0 16px 13px 45px;
      flex-wrap: wrap;
    }
  }

  /* Potato mode: a grey window with a navy title bar, a white list box, navy highlight on the chosen row. */
  :global(html.potato) .model-bar,
  :global(html.potato) .model-bar.ready,
  :global(html.potato) .model-bar:hover:not(.busy) {
    background: #ffffff;
    border: 2px solid;
    border-color: var(--bevel-in);
  }

  :global(html.potato) .bar-btn,
  :global(html.potato) .bar-btn:hover:not(:disabled),
  :global(html.potato) .bar-btn.download,
  :global(html.potato) .bar-btn.download:hover:not(:disabled),
  :global(html.potato) .close-btn,
  :global(html.potato) .close-btn:hover,
  :global(html.potato) .row-action,
  :global(html.potato) .row-action.dl,
  :global(html.potato) .row-action.dl:hover:not(:disabled),
  :global(html.potato) .row-action.danger,
  :global(html.potato) .row-action.danger:hover:not(:disabled),
  :global(html.potato) .tab,
  :global(html.potato) .tab:hover:not(:disabled) {
    border: 2px solid;
    border-color: var(--bevel-out);
    background: #c0c0c0;
    color: #000000;
    font-weight: 400;
  }

  :global(html.potato) .bar-btn:disabled,
  :global(html.potato) .row-action:disabled,
  :global(html.potato) .tab:disabled {
    color: #808080;
  }

  :global(html.potato) .row-action.danger.confirming {
    border-color: var(--bevel-out);
    background: #c0c0c0;
    color: #a00000;
    font-weight: 700;
  }

  :global(html.potato) .tab.active {
    border-color: var(--bevel-in);
    background: #dfdfdf;
    color: #000000;
  }

  :global(html.potato) .filter-tabs {
    padding: 0;
    border: 0;
    background: transparent;
  }

  :global(html.potato) .badge-chip {
    background: #000080;
    color: #ffffff;
  }

  :global(html.potato) .selected-tag,
  :global(html.potato) .metric-chip,
  :global(html.potato) .state-chip,
  :global(html.potato) .state-chip.cached {
    background: transparent;
    border: 1px solid #808080;
    color: #000000;
    font-weight: 400;
  }

  :global(html.potato) .model-dialog {
    border: 2px solid;
    border-color: var(--bevel-out);
    background: #c0c0c0;
  }

  :global(html.potato) .dialog-header {
    align-items: center;
    padding: 3px 4px 3px 8px;
    border-bottom: 0;
    background: #000080;
  }

  :global(html.potato) .dialog-header h2 {
    font-size: var(--font-size-md);
    letter-spacing: 0;
    color: #ffffff;
  }

  :global(html.potato) .dialog-sub {
    color: #ffffff;
  }

  :global(html.potato) .close-btn {
    width: 24px;
    height: 22px;
    min-height: 0;
    padding: 0;
  }

  :global(html.potato) .dialog-toolbar,
  :global(html.potato) .dialog-footer {
    background: #c0c0c0;
    border-color: #808080;
  }

  :global(html.potato) .dialog-list {
    margin: 0 10px;
    background: #ffffff;
    border: 2px solid;
    border-color: var(--bevel-in);
  }

  :global(html.potato) .model-row:hover {
    background: transparent;
  }

  :global(html.potato) .model-row.active {
    background: #000080;
  }

  :global(html.potato) .model-row.active .row-name,
  :global(html.potato) .model-row.active .row-note,
  :global(html.potato) .model-row.active .row-main,
  :global(html.potato) .model-row.active .metric-chip,
  :global(html.potato) .model-row.active .state-chip,
  :global(html.potato) .model-row.active .selected-tag {
    color: #ffffff;
    border-color: #ffffff;
  }

  :global(html.potato) .model-row.active .badge-chip {
    border: 1px solid #ffffff;
  }

  :global(html.potato) .row-main,
  :global(html.potato) .row-main:hover:not(:disabled),
  :global(html.potato) .row-main:active:not(:disabled) {
    border: 0;
    background: transparent;
    color: inherit;
  }

  :global(html.potato) .radio-dot {
    border: 2px solid;
    border-color: #808080 #c0c0c0 #c0c0c0 #808080;
    background: #ffffff;
  }

  :global(html.potato) .radio-dot.checked {
    background: radial-gradient(circle, #000000 0 3px, #ffffff 3.5px);
  }

  :global(html.potato) .dl-track {
    height: 16px;
    background: #ffffff;
    border: 2px solid;
    border-color: var(--bevel-in);
  }

  :global(html.potato) .dl-fill {
    background: repeating-linear-gradient(90deg, #000080 0 8px, transparent 8px 10px);
  }
</style>
