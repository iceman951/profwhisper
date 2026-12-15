<script lang="ts">
  import type { Backend } from '$shared/device'
  import { formatBytes } from '$shared/format'
  import { potato } from '$shared/potato.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import { LEADERBOARD_URL, POTATO_MAX_MB, type SttModel } from '../models'
  import type { SpeechToText } from '../stt.svelte'

  interface Props {
    stt: SpeechToText
    compact?: boolean
  }

  let { stt, compact = false }: Props = $props()
  let open = $state(false)
  let filter = $state<'all' | 'cached'>('all')
  let confirmDeleteId = $state<string | null>(null)
  let dialog: HTMLDialogElement
  let confirmTimer: ReturnType<typeof setTimeout> | null = null

  const backend = $derived(stt.backend ?? 'wasm')
  const downloading = $derived(stt.phase === 'downloading')
  const selectedModel = $derived(stt.selectedModel)
  const selectedCached = $derived(stt.cachedModelIds.includes(selectedModel.id))
  const selectedReady = $derived(stt.modelReady)
  const cachedModels = $derived(stt.models.filter((m) => stt.cachedModelIds.includes(m.id)))
  const cachedTotalMB = $derived(cachedModels.reduce((sum, m) => sum + m.sizeMB[backend], 0))
  const hasDownloadBytes = $derived(stt.download.total > 0)
  const dlPct = $derived(hasDownloadBytes ? Math.min(100, Math.round((stt.download.loaded / stt.download.total) * 100)) : 0)
  const dlFinalizing = $derived(hasDownloadBytes && stt.download.loaded >= stt.download.total)
  const dlSummary = $derived(
    dlFinalizing
      ? 'ดาวน์โหลดครบแล้ว · กำลังเตรียมโมเดล…'
      : hasDownloadBytes
        ? `กำลังดาวน์โหลด · ${formatBytes(stt.download.loaded)} / ${formatBytes(stt.download.total)}`
        : selectedCached
          ? 'กำลังโหลดโมเดลเข้าหน่วยความจำ…'
          : 'กำลังเชื่อมต่อเพื่อดาวน์โหลด…',
  )
  const CER_TITLE = $derived(
    stt.mode === 'voice'
      ? 'อัตราตัวอักษรผิด (CER) จาก Thai ASR Leaderboard โหมด Streaming ยิ่งน้อยยิ่งแม่น'
      : 'อัตราตัวอักษรผิด (CER) จาก Thai ASR Leaderboard แบบ Offline ไม่รวมชุดภาษาอีสาน ยิ่งน้อยยิ่งแม่น',
  )
  const visibleModels = $derived(filter === 'cached' && cachedModels.length > 0 ? cachedModels : stt.models)

  function runtimeLabel(m: SttModel, b: Backend): string | null {
    if (m.runtimeHint === 'cpu-only') return 'CPU (WASM)'
    if (m.runtimeHint === 'hybrid-gpu') return b === 'webgpu' ? 'แนะนำ WebGPU' : 'CPU (ช้า)'
    if (m.runtimeHint === 'webgpu-or-cpu') return 'WebGPU / CPU'
    return null
  }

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

{#if compact}
  <div class="rail-picker">
    <button
      type="button"
      class="rail-model-btn"
      class:ready={selectedReady}
      aria-label="เปลี่ยนโมเดล"
      aria-haspopup="dialog"
      aria-expanded={open}
      title="{selectedModel.name} · ~{selectedModel.sizeMB[backend]} MB · ผิด {selectedModel.cer.toFixed(1)}%"
      onclick={openModal}
    >
      <span
        class="status-dot"
        class:ready={selectedReady}
        class:cached={selectedCached && !selectedReady && !downloading}
        class:loading={downloading}
        aria-hidden="true"
      ></span>
      <span class="rail-model-name">{selectedModel.name}</span>
      <span class="rail-model-meta">~{selectedModel.sizeMB[backend]} MB</span>
      <Icon name="chevron-down" size={14} />
    </button>

    {#if !selectedCached && !downloading && stt.mode === 'file'}
      <button
        type="button"
        class="rail-dl-btn"
        disabled={stt.busy}
        title="ดาวน์โหลดโมเดล {selectedModel.name} เก็บไว้ในเครื่อง"
        aria-label="ดาวน์โหลดโมเดล"
        onclick={() => stt.downloadModel(selectedModel.id)}
      >
        <Icon name="download" size={14} />
      </button>
    {/if}
  </div>
{:else}
<div class="picker">
  <div class="picker-head">
    <span class="field-label">
      <Icon name="cpu" size={14} />
      <span>โมเดล</span>
    </span>
    {#if cachedModels.length > 0}
      <span class="cache-summary" title="โหลดไว้แล้วในเครื่อง">
        {cachedModels.length}/{stt.models.length} · {cachedTotalMB.toLocaleString()} MB
      </span>
    {/if}
  </div>

  <!-- Closed inline combobox bar: distinctly crisp white on the workspace surface -->
  <div
    class="model-bar"
    class:ready={selectedReady}
    class:busy={stt.busy}
  >
    <div class="bar-main">
      <div class="bar-left">
        <span
          class="status-dot"
          class:ready={selectedReady}
          class:cached={selectedCached && !selectedReady && !downloading}
          class:loading={downloading}
          aria-hidden="true"
        ></span>
        <div class="bar-info">
          <div class="bar-title-line">
            <span class="bar-name">{selectedModel.name}</span>
            {#if selectedModel.recommended}
              <span class="badge-chip">แนะนำ</span>
            {/if}
            {#if selectedModel.nativeStreaming}
              <span class="tag-chip">สตรีมสดแท้</span>
            {/if}
          </div>
          <span class="bar-meta">
            {#if downloading}
              {dlFinalizing ? 'กำลังเตรียม' : selectedCached ? 'กำลังโหลด' : 'กำลังดาวน์โหลด'}
            {:else if selectedReady}
              {stt.activeDevice === 'webgpu' ? 'WebGPU' : 'CPU'}
            {:else if selectedCached}
              โหลดแล้ว
            {:else}
              ยังไม่โหลด
            {/if}
            · ~{selectedModel.sizeMB[backend]} MB · <span title={CER_TITLE}>ผิด {selectedModel.cer.toFixed(1)}%</span>
          </span>
        </div>
      </div>

      <div class="bar-actions">
        {#if !selectedCached && !downloading}
          <button
            type="button"
            class="bar-btn download"
            disabled={stt.busy}
            onclick={() => stt.downloadModel(selectedModel.id)}
          >
            <Icon name="download" size={14} />
            <span>ดาวน์โหลด</span>
          </button>
        {/if}

        <button
          type="button"
          class="bar-btn trigger"
          aria-label="เปลี่ยนโมเดล"
          aria-haspopup="dialog"
          aria-expanded={open}
          onclick={openModal}
        >
          <span>เปลี่ยน</span>
          <Icon name="chevron-down" size={15} />
        </button>
      </div>
    </div>

    {#if downloading}
      <div class="bar-progress" role="status" aria-live="polite">
        <div class="dl-top">
          <span>
            {#if dlFinalizing}
              กำลังโหลดโมเดลเข้าหน่วยความจำ…
            {:else if hasDownloadBytes}
              {formatBytes(stt.download.loaded)} / {formatBytes(stt.download.total)}
            {:else if selectedCached}
              กำลังเตรียมโมเดล…
            {:else}
              ขนาดโดยประมาณ ~{selectedModel.sizeMB[backend]} MB
            {/if}
          </span>
          <span class="dl-pct">{hasDownloadBytes ? `${dlPct}%` : '…'}</span>
        </div>
        <div class="dl-track">
          <div
            class="dl-fill"
            class:indeterminate={!hasDownloadBytes}
            style:width={hasDownloadBytes ? `${dlPct}%` : undefined}
          ></div>
        </div>
      </div>
    {/if}
  </div>

  {#if potato.on}
    <p class="potato-note">
      {#if stt.mode === 'voice'}
        โหมด potato · Paxa (57 MB) สำหรับ CPU
      {:else}
        โหมด potato · เฉพาะโมเดลเบา (≤ {POTATO_MAX_MB} MB)
      {/if}
    </p>
  {/if}
</div>
{/if}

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
          {backend === 'webgpu' ? 'WebGPU' : 'CPU / WASM'} · {cachedModels.length}/{stt.models.length} โมเดล
          <span aria-hidden="true">·</span>
          <a class="leaderboard-inline" href={LEADERBOARD_URL} target="_blank" rel="noopener noreferrer">
            <span>Thai ASR Leaderboard</span>
            <Icon name="external-link" size={11} />
          </a>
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

    {#if downloading}
      <div class="dl-bar" role="status" aria-live="polite">
        <div class="dl-top">
          <span>{selectedModel.name} · {dlSummary}</span>
          <span class="dl-pct">{hasDownloadBytes ? `${dlPct}%` : '…'}</span>
        </div>
        <div class="dl-track">
          <div
            class="dl-fill"
            class:indeterminate={!hasDownloadBytes}
            style:width={hasDownloadBytes ? `${dlPct}%` : undefined}
          ></div>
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
        {@const rt = runtimeLabel(m, backend)}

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
                {#if m.nativeStreaming}
                  <span class="tag-chip">สตรีมสดแท้</span>
                {/if}
                {#if active}
                  <span class="selected-tag">ที่เลือก</span>
                {/if}
              </span>
              <span class="row-note">{m.description}</span>
            </span>
          </button>

          <div class="row-meta">
            {#if rt}
              <span class="metric-chip">{rt}</span>
            {/if}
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
                title={confirming ? 'กดอีกครั้งเพื่อถอนการติดตั้งโมเดลออกจากเครื่อง' : 'ถอนการติดตั้งโมเดลที่โหลดไว้'}
                onclick={(e) => requestDelete(e, m.id)}
              >
                <Icon name="uninstall" size={15} />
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
                <span>{downloading && active ? 'กำลังโหลด…' : 'โหลด'}</span>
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
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    gap: 8px;
  }

  .rail-picker {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
  }

  .rail-model-btn {
    height: 38px;
    padding: 0 12px 0 13px;
    gap: 8px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--text);
    font-size: var(--font-size-sm);
    font-weight: 600;
    min-width: 0;
    max-width: 100%;
    box-shadow: var(--shadow-xs);
  }

  .rail-model-btn:hover:not(:disabled) {
    border-color: var(--text);
    background: var(--surface);
  }

  .rail-model-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 220px;
  }

  .rail-model-meta {
    font-size: 0.74rem;
    font-weight: 500;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }

  .rail-dl-btn {
    width: 38px;
    height: 38px;
    padding: 0;
    border-radius: var(--radius-pill);
    border: 1px solid var(--accent);
    background: var(--accent);
    color: var(--on-accent);
    flex-shrink: 0;
  }

  .rail-dl-btn:hover:not(:disabled) {
    background: var(--accent-hover);
    border-color: var(--accent-hover);
  }

  .picker-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .field-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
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
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-strong);
    background: var(--surface);
    box-shadow: var(--shadow-xs);
    overflow: hidden;
    transition: border-color var(--duration-fast) var(--ease-standard), box-shadow var(--duration-fast) var(--ease-standard);
  }

  .bar-main {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 14px;
  }

  .bar-progress {
    display: grid;
    gap: 6px;
    padding: 9px 14px 11px;
    background: var(--surface-2);
    border-top: 1px solid var(--border);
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

  .status-dot.loading {
    background: var(--accent);
    animation: dot-pulse 1.1s ease-in-out infinite;
  }

  @keyframes dot-pulse {
    0%,
    100% {
      opacity: 0.35;
      transform: scale(0.85);
    }
    50% {
      opacity: 1;
      transform: scale(1.1);
    }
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

  .leaderboard-inline {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: var(--text-2);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .leaderboard-inline:hover {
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
    position: relative;
    height: 5px;
    border-radius: var(--radius-pill);
    background: var(--border);
    overflow: hidden;
  }

  .dl-fill {
    height: 100%;
    border-radius: var(--radius-pill);
    background: var(--accent);
    transition: width 160ms ease;
  }

  .dl-fill.indeterminate {
    width: 38%;
    animation: dl-slide 1.2s ease-in-out infinite;
  }

  @keyframes dl-slide {
    0% {
      transform: translateX(-110%);
    }
    100% {
      transform: translateX(300%);
    }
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

  .selected-tag,
  .tag-chip {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-2);
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border-strong);
    background: var(--surface);
  }

  .tag-chip {
    border-color: var(--border);
    background: var(--surface-2);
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

  @media (max-width: 640px) {
    .rail-model-meta {
      display: none;
    }

    .rail-model-name {
      max-width: 180px;
    }
  }

  @media (max-width: 600px) {
    .bar-main {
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

  /* Potato mode: a beige window with a blue title bar and a red close button, tabs with an orange top edge, a white
     list box where the chosen row gets a pale blue tint and a blue edge, plain-text details, green progress chunks. */
  :global(html.potato) .model-bar,
  :global(html.potato) .model-bar.ready,
  :global(html.potato) .model-bar:hover:not(.busy) {
    background: #ffffff;
    border: 1px solid var(--xp-field);
    border-radius: 0;
  }

  :global(html.potato) .rail-model-btn,
  :global(html.potato) .rail-model-btn:hover:not(:disabled),
  :global(html.potato) .rail-dl-btn,
  :global(html.potato) .rail-dl-btn:hover:not(:disabled) {
    height: 28px;
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    color: #000000;
    font-weight: 400;
  }

  :global(html.potato) .rail-dl-btn {
    width: 28px;
  }

  :global(html.potato) .rail-model-btn:hover:not(:disabled),
  :global(html.potato) .rail-dl-btn:hover:not(:disabled) {
    box-shadow: var(--xp-hover) !important;
  }

  :global(html.potato) .rail-dl-btn:disabled {
    border-color: var(--xp-button-off-edge);
    background: var(--xp-button-off);
    color: var(--text-disabled);
  }

  :global(html.potato) .bar-btn,
  :global(html.potato) .bar-btn:hover:not(:disabled),
  :global(html.potato) .bar-btn.download,
  :global(html.potato) .bar-btn.download:hover:not(:disabled),
  :global(html.potato) .row-action,
  :global(html.potato) .row-action.dl,
  :global(html.potato) .row-action.dl:hover:not(:disabled),
  :global(html.potato) .row-action.danger,
  :global(html.potato) .row-action.danger:hover:not(:disabled),
  :global(html.potato) .row-action.danger.confirming {
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    color: #000000;
    font-weight: 400;
  }

  :global(html.potato) .bar-btn.download:not(:disabled) {
    box-shadow: var(--xp-default) !important;
  }

  :global(html.potato) .bar-btn:hover:not(:disabled),
  :global(html.potato) .row-action:hover:not(:disabled) {
    box-shadow: var(--xp-hover) !important;
  }

  :global(html.potato) .bar-btn:disabled,
  :global(html.potato) .row-action:disabled {
    border-color: var(--xp-button-off-edge);
    background: var(--xp-button-off);
    color: var(--text-disabled);
  }

  :global(html.potato) .row-action.danger.confirming {
    color: var(--danger);
    font-weight: 700;
  }

  :global(html.potato) .badge-chip {
    border-radius: 3px;
    background: #fff1b8;
    color: #4d3800;
  }

  /* Row details as plain text: fewer boxes. The chosen row already shows its radio and tint. */
  :global(html.potato) .metric-chip,
  :global(html.potato) .state-chip,
  :global(html.potato) .state-chip.cached {
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--muted);
    font-weight: 400;
  }

  :global(html.potato) .state-chip.cached {
    color: var(--success);
  }

  :global(html.potato) .selected-tag {
    display: none;
  }

  :global(html.potato) .tag-chip {
    border-radius: 3px;
    border-color: var(--border);
    background: var(--surface);
    color: var(--text);
    font-weight: 400;
  }

  :global(html.potato) .model-dialog {
    border: 2px solid var(--xp-frame);
    border-top: 0;
    border-radius: 8px 8px 0 0;
    background: var(--surface);
  }

  /* A little wider than the windows on the page, so its edges don't sit just inside theirs (phones keep the sheet). */
  @media (min-width: 601px) {
    :global(html.potato) .model-dialog {
      width: min(760px, calc(100vw - 24px));
    }
  }

  :global(html.potato) .dialog-header {
    align-items: center;
    padding: 4px 5px 4px 10px;
    border-bottom: 0;
    background: var(--xp-title);
  }

  :global(html.potato) .dialog-header h2 {
    font: var(--xp-title-font);
    letter-spacing: 0;
    color: #ffffff;
  }

  :global(html.potato) .dialog-sub {
    color: #dce8ff;
  }

  :global(html.potato) .leaderboard-inline,
  :global(html.potato) .leaderboard-inline:hover {
    color: #ffffff;
  }

  :global(html.potato) .close-btn,
  :global(html.potato) .close-btn:hover {
    width: 22px;
    height: 22px;
    min-height: 0;
    padding: 0;
    border: 1px solid #ffffff;
    border-radius: 3px;
    background: linear-gradient(180deg, #f3a58f 0%, #e35a32 28%, #d84626 70%, #c13a1b 100%);
    color: #ffffff;
  }

  :global(html.potato) .close-btn:hover {
    background: linear-gradient(180deg, #f7bca9 0%, #ec7049 28%, #e1562f 70%, #cc4322 100%);
    box-shadow: none !important;
  }

  :global(html.potato) .dialog-toolbar,
  :global(html.potato) .dl-bar,
  :global(html.potato) .bar-progress,
  :global(html.potato) .dialog-footer {
    background: var(--surface);
    border-color: var(--border);
  }

  :global(html.potato) .dialog-toolbar {
    align-items: flex-end;
    padding-bottom: 0;
    border-bottom: 0;
  }

  :global(html.potato) .storage-pill {
    padding-bottom: 6px;
    color: #000000;
  }

  /* Tabs: rounded top, the chosen one white with an orange edge. */
  :global(html.potato) .filter-tabs {
    gap: 2px;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  :global(html.potato) .tab,
  :global(html.potato) .tab:hover:not(:disabled) {
    min-height: 26px;
    border: 1px solid #919b9c;
    border-bottom: 0;
    border-radius: 3px 3px 0 0;
    background: linear-gradient(180deg, #ffffff 0%, #f5f4ee 50%, #e5e3d8 100%);
    color: #000000;
    font-weight: 400;
  }

  :global(html.potato) .tab:hover:not(:disabled),
  :global(html.potato) .tab.active {
    border-top-color: #e68b2c;
    box-shadow: inset 0 2px #ffc83c !important;
  }

  :global(html.potato) .tab.active {
    background: #ffffff;
    color: #000000;
  }

  :global(html.potato) .dialog-list {
    margin: 0 10px;
    background: #ffffff;
    border: 1px solid var(--xp-field);
  }

  :global(html.potato) .model-row {
    border-bottom-color: #efeee8;
  }

  :global(html.potato) .model-row:hover {
    background: #f3f6fc;
  }

  :global(html.potato) .model-row.active {
    background: #e4edfb;
    box-shadow: inset 3px 0 var(--xp-select) !important;
  }

  :global(html.potato) .row-main,
  :global(html.potato) .row-main:hover:not(:disabled),
  :global(html.potato) .row-main:active:not(:disabled) {
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none !important;
    color: inherit;
  }

  /* Option button: a white circle with a green dot when chosen. */
  :global(html.potato) .radio-dot {
    width: 13px;
    height: 13px;
    margin-top: 3px;
    border: 1px solid #1c5180;
    background: linear-gradient(135deg, #dcdcd7 0%, #ffffff 100%);
  }

  :global(html.potato) .radio-dot.checked {
    border-color: #1c5180;
    background:
      radial-gradient(circle at 45% 45%, #a4ee9f 0 1px, #2cb829 2.5px, #1b8e18 3.5px, transparent 4px),
      linear-gradient(135deg, #dcdcd7 0%, #ffffff 100%);
  }

  :global(html.potato) .dl-track {
    height: 16px;
    padding: 1px;
    border: 1px solid #686868;
    border-radius: 3px;
    background: #ffffff;
  }

  :global(html.potato) .dl-fill {
    border-radius: 1px;
    background: var(--xp-chunks);
  }
</style>
