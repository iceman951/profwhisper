<script lang="ts">
  import { formatDuration } from '$shared/format'
  import EditorialArt from '$shared/ui/EditorialArt.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import { parseTerms } from '../boostPresets'
  import { onMicDevicesChange } from '../microphone'
  import { HF_OWNER, supportsBoost } from '../models'
  import type { SpeechToText } from '../stt.svelte'
  import BoostInput from './BoostInput.svelte'
  import ModelPicker from './ModelPicker.svelte'
  import VoiceVisualizer from './VoiceVisualizer.svelte'

  let { stt }: { stt: SpeechToText } = $props()

  let boostRaw = $state('')

  const selectedModel = $derived(stt.selectedModel)
  const selectedCached = $derived(stt.cachedModelIds.includes(selectedModel.id))
  const canBoost = $derived(supportsBoost(selectedModel))
  const boostTerms = $derived(parseTerms(boostRaw))
  const listening = $derived(stt.phase === 'listening')
  const finalizing = $derived(stt.phase === 'finalizing')
  const downloading = $derived(stt.phase === 'downloading')
  const dlFinalizing = $derived(stt.download.total > 0 && stt.download.loaded >= stt.download.total)
  const activeDeviceLabel = $derived(
    stt.activeDevice === 'webgpu' ? 'WebGPU' : stt.activeDevice === 'wasm' ? 'CPU (WASM)' : null,
  )
  const cpuWarnForHybrid = $derived(stt.backend === 'wasm' && selectedModel.runtimeHint === 'hybrid-gpu')
  const gpuInfoForCtc = $derived(stt.backend === 'webgpu' && selectedModel.runtimeHint === 'cpu-only')
  const hasVoiceResult = $derived(
    stt.resultMode === 'voice' && (stt.text.trim().length > 0 || stt.segments.length > 0),
  )
  const activeMicLabel = $derived(
    stt.micDeviceId
      ? (stt.micDevices.find((d) => d.id === stt.micDeviceId)?.label ?? 'ค่าเริ่มต้นของระบบ')
      : (stt.micDefaultLabel ?? 'ค่าเริ่มต้นของระบบ'),
  )

  $effect(() => {
    void stt.refreshMicrophones()
    return onMicDevicesChange(() => void stt.refreshMicrophones())
  })
</script>

<div class="mic-panel" class:active={listening || finalizing}>
  {#if listening || finalizing}
    <div class="mic-active-head">
      <div class="mic-status">
        <span class="live-dot" class:pulsing={listening} aria-hidden="true"></span>
        <div class="mic-status-text">
          <strong>{listening ? 'กำลังฟัง' : 'กำลังสรุป…'}</strong>
          <span class="mic-active-device">{activeMicLabel}</span>
        </div>
      </div>
      <div class="mic-badges">
        {#if activeDeviceLabel}
          <span class="pill" data-variant="neutral">{activeDeviceLabel}</span>
        {/if}
        <span class="elapsed tabular">{formatDuration(stt.liveElapsedMs / 1000)}</span>
      </div>
    </div>

    <VoiceVisualizer level={stt.micLevel} active={listening} {finalizing} />
  {:else}
    <div class="mic-idle">
      <div class="mic-idle-main">
        <span class="mic-badge">
          <Icon name="mic" size={20} strokeWidth={1.9} />
        </span>
        <div class="mic-copy">
          <strong class="mic-title">ไมโครโฟน</strong>
          <span
            class="stream-badge"
            title={selectedModel.nativeStreaming
              ? 'สตรีมสดแท้ ~640 ms ข้อความขึ้นต่อเนื่องระหว่างพูด'
              : 'ถอดเสียงสดแบบแบ่งช่วงอัตโนมัติ หยุดพูดสักครู่เพื่อยืนยันข้อความ'}
          >
            <Icon name={selectedModel.nativeStreaming ? 'bolt' : 'waveform'} size={12} />
            <span>{selectedModel.nativeStreaming ? 'สตรีมสด ~640 ms' : 'แบ่งช่วงอัตโนมัติ'}</span>
          </span>
        </div>
      </div>
      <EditorialArt variant="voice" class="mic-art" />
    </div>

    {#if stt.micSupported}
      <div class="mic-device-row">
        <label class="mic-device-label" for="mic-device-select" title="อุปกรณ์ไมค์">
          <Icon name="mic" size={14} />
        </label>
        <div class="mic-device-controls">
          <select
            id="mic-device-select"
            class="mic-select"
            aria-label="อุปกรณ์ไมค์"
            value={stt.micDeviceId}
            disabled={stt.busy || stt.micLoadingDevices}
            onchange={(e) => stt.selectMicDevice(e.currentTarget.value)}
          >
            <option value="">
              {stt.micDefaultLabel ? `ค่าเริ่มต้น (${stt.micDefaultLabel})` : 'ค่าเริ่มต้นของระบบ'}
            </option>
            {#each stt.micDevices as dev (dev.id)}
              <option value={dev.id}>{dev.label}</option>
            {/each}
          </select>

          {#if stt.micNeedsPermission}
            <button
              type="button"
              class="mic-unlock-btn"
              data-size="sm"
              disabled={stt.busy || stt.micLoadingDevices}
              onclick={() => stt.unlockMicrophones()}
            >
              <span>{stt.micLoadingDevices ? 'กำลังโหลด…' : 'อนุญาตไมค์'}</span>
            </button>
          {:else}
            <button
              type="button"
              class="mic-refresh-btn"
              data-size="sm"
              title="รีเฟรชรายชื่อไมโครโฟน"
              aria-label="รีเฟรชรายชื่อไมโครโฟน"
              disabled={stt.busy || stt.micLoadingDevices}
              onclick={() => stt.refreshMicrophones()}
            >
              <Icon name="refresh" size={14} />
            </button>
          {/if}
        </div>
      </div>
    {/if}
  {/if}
</div>

{#if cpuWarnForHybrid}
  <div class="notice warn" role="status">
    <div class="warn-copy">
      <Icon name="alert" size={15} />
      <span>
        ไม่มี WebGPU · <strong>{selectedModel.name}</strong> อาจช้าบน CPU
      </span>
    </div>
    <div class="warn-actions">
      <button
        type="button"
        class="quick-switch"
        disabled={stt.busy}
        onclick={() => stt.selectModel('paxalabs/paxa-poopeyasr-50m')}
      >
        Paxa (57 MB)
      </button>
      <button
        type="button"
        class="quick-switch"
        disabled={stt.busy}
        onclick={() => stt.selectModel(`${HF_OWNER}/visai-openspeech-ctc-web`)}
      >
        VISAI (170 MB)
      </button>
    </div>
  </div>
{:else if gpuInfoForCtc}
  <div class="notice info" role="status" title="ONNX Runtime WebGPU ยังไม่รองรับโอเปอเรชันบางตัวของโมเดลนี้ จึงรันบน CPU แทน">
    <Icon name="cpu" size={15} />
    <span><strong>{selectedModel.name}</strong> รันบน CPU (WASM)</span>
  </div>
{/if}

{#if canBoost}
  <BoostInput bind:raw={boostRaw} disabled={stt.busy} />
{/if}

<ModelPicker {stt} />

<div class="action-bar">
  <p class="privacy inline" title="เสียงจากไมค์ประมวลผลในเครื่องนี้ทั้งหมด">
    <Icon name="lock" size={13} />
    <span>ในเครื่อง</span>
  </p>

  {#if downloading}
    <button type="button" data-variant="primary" data-size="lg" disabled>
      <span class="spinner" aria-hidden="true"></span>
      <span>{dlFinalizing ? 'กำลังเตรียม…' : 'กำลังดาวน์โหลด…'}</span>
    </button>
  {:else if finalizing}
    <button type="button" data-variant="primary" data-size="lg" disabled>
      <span class="spinner" aria-hidden="true"></span>
      <span>กำลังสรุป…</span>
    </button>
  {:else if listening}
    <button type="button" data-variant="primary" data-size="lg" onclick={() => stt.stopListening()}>
      <Icon name="stop" size={16} />
      <span>หยุด</span>
    </button>
  {:else if !selectedCached}
    <button
      type="button"
      data-variant="primary"
      data-size="lg"
      disabled={stt.busy}
      onclick={() => stt.downloadModel(selectedModel.id)}
    >
      <Icon name="download" size={16} />
      <span>ดาวน์โหลด</span>
    </button>
  {:else if !stt.modelReady}
    <button type="button" data-variant="primary" data-size="lg" disabled>
      <span class="spinner" aria-hidden="true"></span>
      <span>กำลังเตรียมโมเดล…</span>
    </button>
  {:else}
    <button
      type="button"
      data-variant="primary"
      data-size="lg"
      disabled={stt.busy}
      onclick={() => stt.startListening(canBoost ? boostTerms : [])}
    >
      <Icon name="mic" size={17} strokeWidth={2} />
      <span>{hasVoiceResult ? 'พูดต่อ' : 'เริ่มพูด'}</span>
    </button>
  {/if}
</div>

<style>
  .mic-panel {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    gap: 10px;
    padding: 14px 16px;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    border: 1px solid var(--border);
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard);
  }

  .mic-panel.active {
    background: var(--surface);
    border-color: var(--border-strong);
    box-shadow: var(--shadow-xs);
  }

  .mic-idle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .mic-idle-main {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .mic-badge {
    width: 42px;
    height: 42px;
    border-radius: 12px;
    background: var(--art-paper);
    border: 1px solid var(--border);
    color: var(--text);
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
  }

  .mic-copy {
    display: grid;
    gap: 5px;
    justify-items: start;
    min-width: 0;
  }

  .mic-title {
    font-size: 0.94rem;
    font-weight: 600;
    color: var(--text);
  }

  .stream-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 9px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface);
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-2);
  }

  .mic-active-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .mic-status {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.92rem;
    color: var(--text);
    min-width: 0;
  }

  .mic-status-text {
    display: grid;
    gap: 1px;
    min-width: 0;
  }

  .mic-active-device {
    font-size: 0.78rem;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mic-device-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px 14px;
    flex-wrap: wrap;
    min-width: 0;
    padding-top: 10px;
    border-top: 1px solid var(--border);
  }

  .mic-device-label {
    display: inline-flex;
    align-items: center;
    color: var(--text-2);
  }

  .mic-device-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1 1 180px;
    min-width: 0;
    max-width: 100%;
  }

  .mic-select {
    flex: 1 1 auto;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    overflow: hidden;
    height: var(--size-element-sm);
    padding: 0 34px 0 14px;
    background-position: right 11px center;
    font-size: var(--font-size-sm);
    text-overflow: ellipsis;
  }

  .mic-unlock-btn {
    flex-shrink: 0;
  }

  .mic-refresh-btn {
    width: var(--size-element-sm);
    padding: 0;
    flex-shrink: 0;
  }

  .live-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--dot-green);
    flex-shrink: 0;
  }

  .live-dot.pulsing {
    box-shadow: 0 0 0 3px var(--success-bg);
    animation: mic-pulse 1.2s ease-in-out infinite;
  }

  @keyframes mic-pulse {
    0%,
    100% {
      transform: scale(0.9);
      opacity: 0.7;
    }
    50% {
      transform: scale(1.15);
      opacity: 1;
    }
  }

  .mic-badges {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .elapsed {
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--text-2);
  }

  .notice {
    display: grid;
    gap: 10px;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    font-size: 0.84rem;
    line-height: 1.55;
  }

  .notice.warn {
    background: var(--warning-bg);
    border: 1px solid var(--warning-border);
    color: var(--warning);
  }

  .notice.info {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--text-2);
  }

  .notice.info :global(.icon) {
    flex-shrink: 0;
    margin-top: 3px;
    color: var(--muted);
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

  @media (max-width: 600px) {
    .mic-idle :global(.mic-art) {
      display: none;
    }

    .mic-device-row {
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }

    .mic-device-controls {
      flex: 0 0 auto;
      width: 100%;
    }
  }

  /* Potato mode: flat white panel, XP meter chunks, yellow balloon warnings. */
  :global(html.potato) .mic-panel {
    background: #ffffff;
    border: 1px solid var(--xp-field);
    border-radius: 0;
  }

  :global(html.potato) .mic-idle :global(.mic-art) {
    display: none;
  }

  :global(html.potato) .mic-badge {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    border-color: var(--border);
    background: var(--surface);
  }

  :global(html.potato) .mic-select {
    height: var(--size-element-sm);
    padding: 0 26px 0 8px;
    border-radius: 0;
  }

  :global(html.potato) .mic-refresh-btn {
    width: var(--size-element-sm);
    height: var(--size-element-sm);
    padding: 0;
  }

  :global(html.potato) .spinner {
    display: none;
  }

  :global(html.potato) .notice.warn {
    border-color: #000000;
    border-radius: 7px;
  }

  :global(html.potato) .notice.info {
    background: var(--surface);
    border-color: var(--xp-groupbox);
    border-radius: 4px;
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
</style>
