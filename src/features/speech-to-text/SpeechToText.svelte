<script lang="ts">
  import { formatBytes, formatDuration } from '$shared/format'
  import { potato } from '$shared/potato.svelte'
  import EditorialArt from '$shared/ui/EditorialArt.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import { isVideoFile } from './audio'
  import { parseTerms } from './boostPresets'
  import AudioPlayer from './components/AudioPlayer.svelte'
  import BoostInput from './components/BoostInput.svelte'
  import ModelCredits from './components/ModelCredits.svelte'
  import ModelPicker from './components/ModelPicker.svelte'
  import StudioArtCanvas from './components/StudioArtCanvas.svelte'
  import TranscriptView from './components/TranscriptView.svelte'
  import VoiceVisualizer from './components/VoiceVisualizer.svelte'
  import { LANGUAGES } from './languages'
  import { onMicDevicesChange } from './microphone'
  import { DEFAULT_MODEL_ID, HF_OWNER, POTATO_MAX_MB, supportsBoost } from './models'
  import { isLongFile, SpeechToText } from './stt.svelte'

  const stt = new SpeechToText()
  // Potato mode (top bar) offers fewer models: move off one it doesn't offer, once nothing is running.
  $effect(() => stt.keepOfferedModel())
  $effect(() => {
    void stt.refreshMicrophones()
    return onMicDevicesChange(() => void stt.refreshMicrophones())
  })

  let file = $state<File | null>(null)
  let duration = $state(NaN)
  let language = $state<string | null>('th')
  let fileBoostRaw = $state('')
  let voiceBoostRaw = $state('')
  let dragging = $state(false)
  let fileInput: HTMLInputElement

  const backend = $derived(stt.backend ?? 'wasm')
  const selectedModel = $derived(stt.selectedModel)
  const selectedCached = $derived(stt.cachedModelIds.includes(selectedModel.id))
  const isWhisper = $derived(stt.mode === 'file' && selectedModel?.engine === 'whisper')
  const canBoost = $derived(selectedModel ? supportsBoost(selectedModel) : true)
  const fileBoostTerms = $derived(parseTerms(fileBoostRaw))
  const voiceBoostTerms = $derived(parseTerms(voiceBoostRaw))

  const processing = $derived(stt.phase === 'decoding' || stt.phase === 'transcribing')
  const listening = $derived(stt.phase === 'listening')
  const finalizing = $derived(stt.phase === 'finalizing')
  const downloading = $derived(stt.phase === 'downloading')
  const hasDownloadBytes = $derived(stt.download.total > 0)
  const dlPct = $derived(hasDownloadBytes ? Math.min(100, Math.round((stt.download.loaded / stt.download.total) * 100)) : 0)
  const dlFinalizing = $derived(hasDownloadBytes && stt.download.loaded >= stt.download.total)

  const video = $derived(file !== null && isVideoFile(file))
  const long = $derived(file !== null && isLongFile(duration, file.size))
  // Whisper-family models decode token by token: fine for a lecture clip, very slow for hours of audio without a GPU.
  const slowForThis = $derived(
    stt.mode === 'file' && selectedModel?.engine === 'whisper' && (long || duration > 30 * 60),
  )
  const cpuWarnForHybrid = $derived(
    stt.mode === 'voice' && stt.backend === 'wasm' && selectedModel.runtimeHint === 'hybrid-gpu',
  )
  const gpuInfoForCtc = $derived(
    stt.mode === 'voice' && stt.backend === 'webgpu' && selectedModel.runtimeHint === 'cpu-only',
  )

  const activeDeviceLabel = $derived(
    stt.activeDevice === 'webgpu' ? 'WebGPU' : stt.activeDevice === 'wasm' ? 'CPU (WASM)' : null,
  )
  const activeMicLabel = $derived(
    stt.micDeviceId
      ? (stt.micDevices.find((d) => d.id === stt.micDeviceId)?.label ?? 'ค่าเริ่มต้นของระบบ')
      : (stt.micDefaultLabel ?? 'ค่าเริ่มต้นของระบบ'),
  )

  const hasVoiceText = $derived(
    stt.resultMode === 'voice' && (stt.text.trim().length > 0 || stt.segments.length > 0),
  )
  const hasOutput = $derived(
    stt.resultMode === stt.mode &&
      (hasVoiceText ||
        stt.phase === 'decoding' ||
        stt.phase === 'transcribing' ||
        stt.phase === 'listening' ||
        stt.phase === 'finalizing' ||
        stt.phase === 'done'),
  )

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

<div class="page">
  <input
    bind:this={fileInput}
    type="file"
    accept="audio/*,video/*"
    hidden
    onchange={(e) => pick(e.currentTarget.files)}
  />

  <section
    class="console"
    aria-label={stt.mode === 'voice' ? 'พูดจากไมโครโฟน (Voice to Text)' : 'แปลงเสียงพูดเป็นข้อความ'}
  >
    <!-- Band 1: Top Acoustic Monitor -->
    <div class="console-monitor">
      {#if stt.mode === 'file' && file}
        <div
          class="monitor-file"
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
                <Icon name={video ? 'volume' : 'file-audio'} size={19} strokeWidth={1.8} />
              </span>
              <div class="file-meta">
                <strong class="file-name">{file.name}</strong>
                <span class="file-size">
                  {Number.isFinite(duration)
                    ? `${formatBytes(file.size)} · ${formatDuration(duration)}`
                    : formatBytes(file.size)}
                  {#if video}
                    <span class="audio-only-pill" title="ไฟล์วิดีโอนี้เล่นและถอดเฉพาะเสียง">
                      <Icon name="volume" size={11} />
                      <span>เฉพาะเสียง</span>
                    </span>
                  {/if}
                </span>
              </div>
            </div>
            <button
              type="button"
              data-size="sm"
              title="เปลี่ยนไฟล์"
              disabled={stt.busy}
              onclick={() => fileInput.click()}
            >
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
      {:else if stt.mode === 'voice' && (listening || finalizing)}
        <div class="monitor-voice-live">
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
        </div>
      {:else if stt.mode === 'voice' && hasOutput}
        <div class="monitor-voice-bar">
          <div class="voice-bar-left">
            <span class="mic-badge-sm" aria-hidden="true">
              <Icon name="mic" size={16} strokeWidth={1.9} />
            </span>
            <div class="voice-bar-copy">
              <strong>ไมโครโฟน</strong>
              <span class="stream-badge-sm">
                <Icon name={selectedModel.nativeStreaming ? 'bolt' : 'waveform'} size={11} />
                <span>{selectedModel.nativeStreaming ? 'สตรีมสด ~640 ms' : 'แบ่งช่วงอัตโนมัติ'}</span>
              </span>
            </div>
          </div>

          {#if stt.micSupported}
            <div class="mic-controls">
              <select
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
          {/if}
        </div>
      {:else}
        <div class="monitor-canvas-wrap">
          <StudioArtCanvas
            mode={stt.mode}
            active={false}
            level={stt.micLevel}
            levels={stt.levels}
            banner
          />
          <div class="monitor-overlay">
            <div class="monitor-title-badge">
              <h1>แปลงเสียงพูดเป็นข้อความ</h1>
              <p class="monitor-sub">โมเดลภาษาไทยแบบเปิด บนเบราว์เซอร์</p>
            </div>
            <span class="monitor-status-pill">
              <span class="plate-dot" aria-hidden="true"></span>
              <span>16 kHz · {stt.modelReady ? 'พร้อมใช้' : 'ออฟไลน์'}</span>
            </span>
          </div>
        </div>
      {/if}
    </div>

    <!-- Band 2: Middle Tactile Instrument Rail -->
    <div class="console-rail">
      <div class="mode-pill" role="tablist" aria-label="โหมดการถอดเสียง">
        <button
          type="button"
          role="tab"
          aria-selected={stt.mode === 'file'}
          class="mode-btn"
          class:active={stt.mode === 'file'}
          disabled={stt.busy}
          onclick={() => stt.setMode('file')}
        >
          <Icon name="file-audio" size={15} />
          <span>ไฟล์เสียง</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={stt.mode === 'voice'}
          class="mode-btn"
          class:active={stt.mode === 'voice'}
          disabled={stt.busy}
          onclick={() => stt.setMode('voice')}
        >
          <Icon name="mic" size={15} />
          <span>ไมค์สด</span>
        </button>
      </div>

      <ModelPicker {stt} compact />

      <div class="rail-actions">
        {#if isWhisper}
          <select class="rail-lang" aria-label="ภาษาในไฟล์" bind:value={language} disabled={stt.busy}>
            {#each LANGUAGES as lang (lang.code)}
              <option value={lang.code}>{lang.label}</option>
            {/each}
          </select>
        {/if}

        {#if stt.mode === 'file'}
          <button
            type="button"
            class="rail-cta"
            data-variant="primary"
            disabled={!file || stt.busy}
            onclick={() => file && stt.transcribe(file, language, canBoost ? fileBoostTerms : [])}
          >
            {#if downloading}
              <span class="spinner" aria-hidden="true"></span>
              <span>{dlFinalizing ? 'กำลังเตรียม…' : 'กำลังโหลด…'}</span>
            {:else if processing}
              <span class="spinner" aria-hidden="true"></span>
              <span>กำลังถอด…</span>
            {:else}
              <Icon name="waveform" size={16} strokeWidth={2.1} />
              <span>ถอดเสียง</span>
            {/if}
          </button>
        {:else if downloading}
          <button type="button" class="rail-cta" data-variant="primary" disabled>
            <span class="spinner" aria-hidden="true"></span>
            <span>{dlFinalizing ? 'กำลังเตรียม…' : 'กำลังโหลด…'}</span>
          </button>
        {:else if finalizing}
          <button type="button" class="rail-cta" data-variant="primary" disabled>
            <span class="spinner" aria-hidden="true"></span>
            <span>กำลังสรุป…</span>
          </button>
        {:else if listening}
          <button type="button" class="rail-cta" data-variant="primary" onclick={() => stt.stopListening()}>
            <Icon name="stop" size={15} />
            <span>หยุด</span>
          </button>
        {:else if !selectedCached}
          <button
            type="button"
            class="rail-cta"
            data-variant="primary"
            disabled={stt.busy}
            onclick={() => stt.downloadModel(selectedModel.id)}
          >
            <Icon name="download" size={15} />
            <span>ดาวน์โหลด</span>
          </button>
        {:else if !stt.modelReady}
          <button type="button" class="rail-cta" data-variant="primary" disabled>
            <span class="spinner" aria-hidden="true"></span>
            <span>กำลังเตรียม…</span>
          </button>
        {:else}
          <button
            type="button"
            class="rail-cta"
            data-variant="primary"
            disabled={stt.busy}
            onclick={() => stt.startListening(canBoost ? voiceBoostTerms : [])}
          >
            <Icon name="mic" size={16} strokeWidth={2} />
            <span>{hasVoiceText ? 'พูดต่อ' : 'เริ่มพูด'}</span>
          </button>
        {/if}
      </div>
    </div>

    <!-- Band 3: Download / Potato / Slim Boost / Notice Sub-Strips -->
    {#if downloading}
      <div class="console-dl-strip" role="status" aria-live="polite">
        <div class="dl-top">
          <span>
            <strong>{selectedModel.name}</strong> ·
            {#if dlFinalizing}
              กำลังโหลดโมเดลเข้าหน่วยความจำ…
            {:else if hasDownloadBytes}
              {formatBytes(stt.download.loaded)} / {formatBytes(stt.download.total)}
            {:else if selectedCached}
              กำลังเตรียมโมเดล…
            {:else}
              กำลังเชื่อมต่อเพื่อดาวน์โหลด (~{selectedModel.sizeMB[backend]} MB)…
            {/if}
          </span>
          <span class="dl-pct tabular">{hasDownloadBytes ? `${dlPct}%` : '…'}</span>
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

    {#if potato.on}
      <p class="console-potato-note">
        {#if stt.mode === 'voice'}
          โหมด potato · Paxa (57 MB) สำหรับ CPU
        {:else}
          โหมด potato · เฉพาะโมเดลเบา (≤ {POTATO_MAX_MB} MB)
        {/if}
      </p>
    {/if}

    {#if canBoost}
      <div class="console-boost-strip">
        {#if stt.mode === 'voice'}
          <BoostInput bind:raw={voiceBoostRaw} disabled={stt.busy} compact />
        {:else}
          <BoostInput bind:raw={fileBoostRaw} disabled={stt.busy} compact />
        {/if}
      </div>
    {/if}

    {#if stt.error}
      <div class="console-notice error" role="alert">
        <Icon name="alert" size={16} />
        <span>{stt.error}</span>
      </div>
    {/if}

    {#if slowForThis && selectedModel}
      <div class="console-notice warn" role="status">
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

    {#if cpuWarnForHybrid}
      <div class="console-notice warn" role="status">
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
      <div
        class="console-notice info"
        role="status"
        title="ONNX Runtime WebGPU ยังไม่รองรับโอเปอเรชันบางตัวของโมเดลนี้ จึงรันบน CPU แทน"
      >
        <Icon name="cpu" size={15} />
        <span><strong>{selectedModel.name}</strong> รันบน CPU (WASM)</span>
      </div>
    {/if}

    <!-- Band 4: Full-Width Bottom Tray or Manuscript Stage -->
    <div class="console-stage">
      {#if hasOutput}
        <div class="result-head">
          <h2>ผลลัพธ์</h2>
          {#if stt.phase === 'listening'}
            <span class="pill">
              <span class="dot" aria-hidden="true"></span>
              <span>กำลังฟัง…</span>
            </span>
          {:else if stt.phase === 'finalizing'}
            <span class="pill" data-variant="neutral">กำลังสรุป…</span>
          {:else if stt.phase === 'done' && stt.stopped}
            <span class="pill" data-variant="neutral">หยุดแล้ว</span>
          {:else if stt.phase === 'done' || hasVoiceText}
            <span class="pill">
              <span class="dot" aria-hidden="true"></span>
              <span>เสร็จแล้ว</span>
            </span>
          {:else}
            <span class="pill" data-variant="neutral">กำลังแปลง…</span>
          {/if}
        </div>
        <TranscriptView {stt} />
      {:else if stt.mode === 'file'}
        {#if !file}
          <button
            type="button"
            class="drop-tray"
            class:dragging
            title="รองรับไฟล์เสียงและวิดีโอ (วิดีโอเล่นเฉพาะเสียง)"
            disabled={stt.busy}
            onclick={() => fileInput.click()}
            ondragover={onDragOver}
            ondragleave={() => (dragging = false)}
            ondrop={onDrop}
          >
            <EditorialArt variant="drop" />
            <div class="drop-copy">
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
              <span class="drop-privacy">
                <Icon name="lock" size={12} />
                <span>ประมวลผลในเครื่อง 100%</span>
              </span>
            </div>
          </button>
        {:else}
          <div class="ready-strip">
            <span class="ready-item">
              <Icon name="lock" size={13} />
              <span>ในเครื่อง 100% · ส่งออก .txt .srt .vtt</span>
            </span>
            <span class="ready-hint">กด "ถอดเสียง" บนแถบด้านบนเพื่อเริ่ม</span>
          </div>
        {/if}
      {:else}
        <div class="voice-tray">
          <div class="voice-tray-info">
            <EditorialArt variant="voice" class="voice-art" />
            <div class="voice-tray-copy">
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
              <span class="voice-privacy">
                <Icon name="lock" size={12} />
                <span>ในเครื่อง 100%</span>
              </span>
            </div>
          </div>

          {#if stt.micSupported}
            <div class="voice-tray-mic">
              <label class="mic-device-label" for="mic-device-select">
                <Icon name="mic" size={13} />
                <span>อุปกรณ์ไมค์</span>
              </label>
              <div class="mic-controls">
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
        </div>
      {/if}
    </div>
  </section>

  <ModelCredits />
</div>

<style>
  .page {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }

  .console {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    border-radius: 20px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    box-shadow: var(--shadow-card);
    overflow: hidden;
  }

  /* Band 1: Top Acoustic Monitor */
  .console-monitor {
    background: var(--art-paper);
    border-bottom: 1px solid var(--border);
    min-width: 0;
  }

  .monitor-canvas-wrap {
    position: relative;
    width: 100%;
    overflow: hidden;
  }

  .monitor-overlay {
    position: absolute;
    inset: 18px 20px auto;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    pointer-events: none;
    z-index: 2;
  }

  .monitor-title-badge {
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  .monitor-title-badge h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.2rem;
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1.2;
    color: var(--text);
  }

  .monitor-sub {
    margin: 4px 0 0;
    font-size: 0.8rem;
    color: var(--muted);
    line-height: 1.35;
  }

  .monitor-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 12px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: color-mix(in srgb, var(--surface) 90%, transparent);
    font-size: 0.76rem;
    font-weight: 500;
    color: var(--text-2);
    backdrop-filter: blur(6px);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .plate-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--dot-green);
  }

  /* File Monitor (Band 1 when file chosen) */
  .monitor-file {
    background: var(--surface);
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .monitor-file.dragging {
    outline: 2px dashed var(--accent);
    outline-offset: -6px;
  }

  .file-main {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 14px 20px;
  }

  .file-info {
    display: flex;
    align-items: center;
    gap: 11px;
    min-width: 0;
    flex: 1 1 220px;
  }

  .file-icon {
    width: 40px;
    height: 40px;
    border-radius: 11px;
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
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--text);
    overflow-wrap: anywhere;
  }

  .file-size {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 0.78rem;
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

  .file-foot {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 9px 20px;
    background: var(--surface-2);
    border-top: 1px solid var(--border);
    font-size: 0.8rem;
    line-height: 1.5;
    color: var(--text-2);
  }

  .file-foot :global(.icon) {
    flex-shrink: 0;
    margin-top: 2px;
    color: var(--muted);
  }

  /* Voice Live Monitor (Band 1 during listening/finalizing) */
  .monitor-voice-live {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    padding: 14px 20px;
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
    font-size: 0.9rem;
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

  /* Compact Voice Selector Strip (Band 1 when voice output exists & idle) */
  .monitor-voice-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px 16px;
    flex-wrap: wrap;
    padding: 12px 20px;
    min-width: 0;
  }

  .voice-bar-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .mic-badge-sm {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
  }

  .voice-bar-copy {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 0.88rem;
  }

  .stream-badge-sm {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface);
    font-size: 0.73rem;
    color: var(--text-2);
  }

  /* Band 2: Middle Tactile Instrument Rail */
  .console-rail {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 12px 20px;
    background: var(--surface-2);
    border-bottom: 1px solid var(--border);
    min-width: 0;
  }

  .mode-pill {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface);
    flex-shrink: 0;
  }

  .mode-btn {
    height: 30px;
    padding: 0 13px;
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--text-2);
    font-size: var(--font-size-sm);
    font-weight: 500;
  }

  .mode-btn:hover:not(:disabled) {
    background: var(--surface-2);
    color: var(--text);
  }

  .mode-btn.active,
  .mode-btn.active:hover:not(:disabled) {
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }

  .rail-actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
    min-width: 0;
  }

  .rail-lang {
    width: auto;
    height: 38px;
    padding: 0 32px 0 13px;
    font-size: var(--font-size-sm);
    background-position: right 10px center;
  }

  .rail-cta {
    height: 38px;
    padding: 0 18px;
    font-size: var(--font-size-sm);
    font-weight: 600;
  }

  .spinner {
    width: 14px;
    height: 14px;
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

  /* Band 3: Download / Potato / Boost / Notice Sub-Strips */
  .console-dl-strip {
    display: grid;
    gap: 6px;
    padding: 10px 20px 12px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
  }

  .dl-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 0.78rem;
    color: var(--text-2);
  }

  .dl-pct {
    font-weight: 700;
    color: var(--text);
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

  .console-potato-note {
    margin: 0;
    padding: 6px 20px;
    border-bottom: 1px solid var(--border);
    font-size: var(--font-size-sm);
    color: var(--muted);
  }

  .console-boost-strip {
    padding: 11px 20px;
    background: var(--art-paper);
    border-bottom: 1px solid var(--border);
  }

  .console-notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 10px 20px;
    border-bottom: 1px solid var(--border);
    font-size: 0.83rem;
    line-height: 1.5;
  }

  .console-notice.error {
    justify-content: flex-start;
    background: var(--danger-bg);
    color: var(--danger);
    font-weight: 500;
  }

  .console-notice.warn {
    background: var(--warning-bg);
    color: var(--warning);
  }

  .console-notice.info {
    justify-content: flex-start;
    background: var(--surface-2);
    color: var(--text-2);
  }

  .warn-copy {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .warn-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .quick-switch {
    height: 28px;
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

  /* Band 4: Full-Width Bottom Tray or Manuscript Stage */
  .console-stage {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
    min-width: 0;
    padding: 20px;
    background: var(--surface);
  }

  .result-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .result-head h2 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.1rem;
    font-weight: 600;
    color: var(--text);
  }

  .drop-tray {
    width: 100%;
    height: auto;
    white-space: normal;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 32px;
    flex-wrap: wrap;
    padding: 28px 24px;
    border: 1px dashed var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--art-paper);
    color: var(--text);
    text-align: left;
    font-weight: 400;
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard),
      box-shadow var(--duration-fast) var(--ease-standard);
  }

  .drop-tray:hover:not(:disabled),
  .drop-tray.dragging {
    border-color: var(--accent);
    background: var(--surface);
    box-shadow: var(--shadow-xs);
  }

  .drop-tray:hover:not(:disabled) :global(.art-drop) {
    transform: translateY(-2px);
  }

  .drop-copy {
    display: grid;
    gap: 8px;
    justify-items: start;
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

  .drop-privacy,
  .voice-privacy {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.78rem;
    color: var(--muted);
  }

  .ready-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
    flex-wrap: wrap;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    background: var(--art-paper);
    border: 1px solid var(--border);
    font-size: 0.82rem;
    color: var(--muted);
  }

  .ready-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--text-2);
  }

  .voice-tray {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px 22px;
    flex-wrap: wrap;
    padding: 16px 18px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--art-paper);
    min-width: 0;
  }

  .voice-tray-info {
    display: flex;
    align-items: center;
    gap: 16px;
    min-width: 0;
  }

  .voice-tray-copy {
    display: grid;
    gap: 6px;
    justify-items: start;
    min-width: 0;
  }

  .mic-title {
    font-size: 0.96rem;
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

  .voice-tray-mic {
    display: grid;
    gap: 6px;
    flex: 1 1 250px;
    max-width: 340px;
    min-width: 0;
  }

  .mic-device-label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.78rem;
    font-weight: 500;
    color: var(--text-2);
  }

  .mic-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1 1 210px;
    min-width: 0;
    max-width: 100%;
  }

  .mic-select {
    flex: 1 1 auto;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    height: var(--size-element-sm);
    padding: 0 34px 0 13px;
    background-position: right 10px center;
    font-size: var(--font-size-sm);
    overflow: hidden;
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

  @media (max-width: 640px) {
    .monitor-overlay {
      inset: 14px 16px auto;
      flex-direction: column;
      gap: 6px;
    }

    .console-rail {
      padding: 10px 14px;
    }

    .console-boost-strip,
    .console-dl-strip,
    .console-notice {
      padding-left: 14px;
      padding-right: 14px;
    }

    .rail-actions {
      width: 100%;
    }

    .rail-lang {
      flex: 1 1 130px;
      width: auto;
    }

    .rail-cta {
      flex: 1 1 auto;
    }

    .console-stage {
      padding: 16px 14px;
    }

    .drop-tray {
      flex-direction: column;
      gap: 14px;
      text-align: center;
      padding: 20px 16px;
    }

    .drop-copy {
      justify-items: center;
    }

    .voice-tray {
      flex-direction: column;
      align-items: stretch;
    }

    .voice-tray-mic {
      max-width: none;
    }
  }

  @media (max-width: 520px) {
    .voice-tray :global(.voice-art) {
      display: none;
    }
  }

  /* Potato mode: classic single-window XP console with blue title bar, glossy buttons, and green chunk meters. */
  :global(html.potato) .page {
    gap: 14px;
  }

  :global(html.potato) .console {
    background: var(--surface);
    border: 2px solid var(--xp-frame);
    border-top: 0;
    border-radius: 8px 8px 0 0;
  }

  :global(html.potato) .console::before {
    content: attr(aria-label);
    display: block;
    margin: 0;
    padding: 5px 10px;
    border-radius: 8px 8px 0 0;
    background: var(--xp-title);
    color: #ffffff;
    font: var(--xp-title-font);
  }

  :global(html.potato) .console-monitor {
    background: var(--surface);
    border-bottom-color: var(--xp-groupbox);
  }

  :global(html.potato) .monitor-overlay {
    position: static;
    padding: 10px 12px 6px;
    pointer-events: auto;
  }

  :global(html.potato) .monitor-title-badge {
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  :global(html.potato) .monitor-title-badge h1 {
    font: 700 var(--font-size-2xl) 'Trebuchet MS', Tahoma, 'Noto Sans Thai', sans-serif;
    letter-spacing: 0;
    color: #0c2d6b;
  }

  :global(html.potato) .monitor-sub {
    color: var(--text);
  }

  :global(html.potato) .monitor-status-pill,
  :global(html.potato) .spinner,
  :global(html.potato) .drop-tray :global(.art),
  :global(html.potato) .voice-tray :global(.voice-art) {
    display: none;
  }

  :global(html.potato) .console-rail,
  :global(html.potato) .console-boost-strip,
  :global(html.potato) .console-dl-strip,
  :global(html.potato) .console-stage {
    background: var(--surface);
    border-bottom-color: var(--xp-groupbox);
  }

  :global(html.potato) .mode-pill {
    gap: 4px;
    padding: 0;
    border: 0;
    background: transparent;
  }

  :global(html.potato) .mode-btn,
  :global(html.potato) .mode-btn:hover:not(:disabled) {
    height: 28px;
    padding: 0 12px;
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    color: #000000;
    font-weight: 400;
  }

  :global(html.potato) .mode-btn:hover:not(:disabled) {
    box-shadow: var(--xp-hover) !important;
  }

  :global(html.potato) .mode-btn.active,
  :global(html.potato) .mode-btn.active:hover:not(:disabled) {
    border-color: var(--xp-button-edge);
    background: var(--xp-select);
    color: #ffffff;
    font-weight: 700;
    box-shadow: none !important;
  }

  :global(html.potato) .rail-lang {
    height: var(--size-element-md);
    padding: 0 26px 0 8px;
    border-radius: 0;
  }

  :global(html.potato) .rail-cta {
    height: var(--size-element-md);
  }

  :global(html.potato) .monitor-file,
  :global(html.potato) .drop-tray,
  :global(html.potato) .drop-tray:hover:not(:disabled),
  :global(html.potato) .voice-tray,
  :global(html.potato) .ready-strip {
    background: #ffffff;
    border-color: var(--xp-field);
    border-radius: 0;
  }

  :global(html.potato) .drop-tray {
    border: 1px solid var(--xp-field);
    padding: 18px 16px;
  }

  :global(html.potato) .drop-tray.dragging,
  :global(html.potato) .monitor-file.dragging {
    outline: 2px dashed var(--xp-select);
    outline-offset: -6px;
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
  :global(html.potato) .file-icon.is-video,
  :global(html.potato) .mic-badge-sm {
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

  :global(html.potato) .console-notice.warn,
  :global(html.potato) .console-notice.error {
    background: #ffffe1;
    border-bottom-color: #000000;
    color: #000000;
  }

  :global(html.potato) .console-notice.info {
    background: var(--surface);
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

  :global(html.potato) .result-head {
    justify-content: flex-end;
  }

  :global(html.potato) .result-head h2 {
    display: none;
  }
</style>
