<script lang="ts">
  import { baseName, downloadText } from '$shared/download'
  import { formatDuration } from '$shared/format'
  import { potato } from '$shared/potato.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import { timestamp, toSrt, toTxt, toVtt } from '../subtitles'
  import type { SpeechToText } from '../stt.svelte'
  import ProgressWave from './ProgressWave.svelte'

  let { stt }: { stt: SpeechToText } = $props()

  let showTimestamps = $state(false)
  let copied = $state(false)

  const name = $derived(
    stt.resultMode === 'voice' ? 'voice-transcript' : baseName(stt.file?.name ?? 'transcript'),
  )
  const covered = $derived(stt.stopped ? stt.doneSeconds : stt.duration)
  const speed = $derived(stt.resultMode !== 'voice' && stt.elapsedMs > 0 ? covered / (stt.elapsedMs / 1000) : 0)
  const isLive = $derived(stt.phase === 'listening' || stt.phase === 'finalizing')
  const showFinished = $derived(
    stt.phase === 'done' ||
      (stt.resultMode === 'voice' && !isLive && (stt.text.trim().length > 0 || stt.segments.length > 0)),
  )
  const deviceLabel = $derived(
    stt.activeDevice === 'webgpu' ? 'WebGPU' : stt.activeDevice === 'wasm' ? 'CPU (WASM)' : null,
  )

  // Live view: the end of what's finished, then the section being worked on. Only the tail, so a 6-hour transcript stays cheap to redraw
  // (a shorter tail in potato mode).
  const live = $derived.by(() => {
    const tail = potato.on ? 800 : 3000
    const done = stt.text.length > tail ? `…${stt.text.slice(-tail)}` : stt.text
    return [done, stt.previewText].filter(Boolean).join('\n')
  })
  let liveBox = $state<HTMLElement>()
  $effect(() => {
    void live
    if (liveBox) liveBox.scrollTop = liveBox.scrollHeight
  })
  let voiceBox = $state<HTMLElement>()
  $effect(() => {
    void stt.text
    void stt.previewText
    if (voiceBox) voiceBox.scrollTop = voiceBox.scrollHeight
  })

  function formatEta(seconds: number): string {
    const min = Math.ceil(seconds / 60)
    if (min <= 1) return 'ไม่ถึง 1 นาที'
    if (min < 60) return `${min} นาที`
    const h = Math.floor(min / 60)
    return min % 60 ? `${h} ชม. ${min % 60} นาที` : `${h} ชม.`
  }

  async function copy() {
    await navigator.clipboard.writeText(toTxt(stt.segments, stt.text))
    copied = true
    setTimeout(() => (copied = false), 1500)
  }
</script>

{#if stt.phase === 'decoding' || stt.phase === 'transcribing'}
  <div class="progress-wrap">
    <div class="progress-head">
      <span class="progress-label">
        {#if stt.phase === 'decoding'}
          {stt.sectioned ? 'กำลังเปิดไฟล์…' : 'กำลังอ่านไฟล์…'}
        {:else}
          {formatDuration(stt.duration)}
          {#if stt.etaSeconds !== null}{` · ~${formatEta(stt.etaSeconds)}`}{/if}
        {/if}
      </span>
      {#if stt.phase === 'transcribing'}
        <span class="progress-pct">{Math.round(stt.progress * 100)}%</span>
      {/if}
    </div>
    <ProgressWave {stt} />
    {#if stt.sectioned || stt.canStop}
      <div class="progress-foot">
        <span class="progress-note">
          {#if stt.sectioned && stt.phase === 'transcribing'}
            ถอดเสร็จแล้ว {formatDuration(stt.doneSeconds)} · เปิดแท็บนี้ไว้จนเสร็จ
          {/if}
        </span>
        {#if stt.canStop}
          <button type="button" data-size="sm" title="หยุดและเก็บส่วนที่ถอดแล้ว" disabled={stt.stopping} onclick={() => stt.stop()}>
            <Icon name="stop" size={13} />
            <span>{stt.stopping ? 'กำลังหยุด…' : 'หยุด'}</span>
          </button>
        {/if}
      </div>
    {/if}
  </div>

  {#if live}
    <div class="preview-box">
      <span class="preview-label">ข้อความที่ถอดได้ (อัปเดตต่อเนื่อง)</span>
      <p class="preview-text" bind:this={liveBox}>{live}</p>
    </div>
  {/if}
{:else if isLive}
  <div class="live-transcript" bind:this={voiceBox} aria-live="polite">
    {#if stt.text || stt.previewText}
      <p class="live-lines">
        {#if stt.text}
          <span class="live-committed">{stt.text}</span>
        {/if}
        {#if stt.previewText}
          <span class="live-draft">{stt.text ? ` ${stt.previewText}` : stt.previewText}</span>
        {/if}
        {#if stt.phase === 'listening'}
          <span class="live-caret" aria-hidden="true"></span>
        {/if}
      </p>
    {:else}
      <p
        class="live-placeholder"
        title={stt.selectedModel.nativeStreaming
          ? 'พูดได้เลย ข้อความจะขึ้นต่อเนื่อง'
          : 'พูดได้เลย ข้อความจะทยอยขึ้นและยืนยันเมื่อเว้นจังหวะ'}
      >
        <Icon name={stt.selectedModel.nativeStreaming ? 'mic' : 'waveform'} size={15} />
        <span>พูดได้เลย…</span>
      </p>
    {/if}
  </div>
{:else if showFinished}
  <div class="metrics" aria-label="สรุปผลการแปลง">
    {#if stt.resultMode !== 'voice' && stt.stopped}
      <span class="pill" title="หยุดก่อนจบ">
        <Icon name="stop" size={13} />
        <span>{`${formatDuration(stt.doneSeconds)} / ${formatDuration(stt.duration)}`}</span>
      </span>
    {/if}
    {#if stt.resultMode !== 'voice'}
      <span class="pill" title="เวลาที่ใช้">
        <Icon name="clock" size={13} />
        <span>{formatDuration(stt.elapsedMs / 1000)}</span>
      </span>
    {/if}
    <span class="pill" title="ความยาวเสียง">
      <Icon name="waveform" size={13} />
      <span>{formatDuration(stt.duration)}</span>
    </span>
    {#if stt.resultMode === 'voice' && deviceLabel}
      <span class="pill" data-variant="neutral">
        <span>{deviceLabel}</span>
      </span>
    {/if}
    {#if speed >= 1}
      <span class="pill" title="ความเร็วเทียบเวลาจริง">
        <span class="dot" aria-hidden="true"></span>
        <span>{speed.toFixed(1)}x</span>
      </span>
    {/if}
  </div>

  {#if stt.resultMode !== 'voice' && stt.stopped}
    <div class="resume-bar">
      <span>
        {stt.otherFilePicked
          ? `เลือกไฟล์ใหม่แล้ว · ทำต่อได้เมื่อเลือก ${stt.file?.name ?? 'ไฟล์เดิม'} อีกครั้ง`
          : stt.doneSeconds > 0
            ? `ยังเหลือเสียงอีก ${formatDuration(Math.max(stt.duration - stt.doneSeconds, 0))} ที่ยังไม่ได้ถอด`
            : 'ยังไม่มีช่วงที่ถอดเสร็จ'}
      </span>
      <button type="button" data-size="sm" data-variant="primary" disabled={!stt.canResume} onclick={() => stt.resume()}>
        <Icon name="play" size={13} />
        <span>{`ทำต่อจาก ${formatDuration(stt.doneSeconds)}`}</span>
      </button>
    </div>
  {/if}

  <div class="toolbar">
    <label class="switch" title="แสดงเวลากำกับแต่ละประโยค">
      <input type="checkbox" role="switch" bind:checked={showTimestamps} />
      <span class="slider" aria-hidden="true"></span>
      <Icon name="clock" size={13} />
      <span>เวลา</span>
    </label>

    <div class="toolbar-actions">
      {#if stt.resultMode === 'voice'}
        <button type="button" data-size="sm" title="ล้างข้อความ" disabled={stt.busy} onclick={() => stt.clearResult()}>
          <Icon name="trash" size={14} />
          <span>ล้าง</span>
        </button>
      {/if}
      <button type="button" data-size="sm" title="คัดลอกข้อความ" data-variant={copied ? 'success' : undefined} onclick={copy}>
        <Icon name={copied ? 'check' : 'copy'} size={15} />
        <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
      </button>
    </div>
  </div>

  <div class="transcript">
    {#if stt.segments.length === 0}
      <p>{stt.text.trim() || '(ไม่พบเสียงพูด)'}</p>
    {:else}
      {#each stt.segments as seg, i (i)}
        <p>
          {#if showTimestamps}
            <span class="time">{timestamp(seg.start, '.').slice(0, 8)}</span>
          {/if}
          <span>{seg.text.trim()}</span>
        </p>
      {/each}
    {/if}
  </div>

  <div class="actions">
    <button
      type="button"
      data-variant="primary"
      title="ดาวน์โหลดข้อความ .txt"
      onclick={() => downloadText(`${name}.txt`, toTxt(stt.segments, stt.text))}
    >
      <Icon name="download" size={15} />
      <span>.txt</span>
    </button>
    <button
      type="button"
      title="ดาวน์โหลดซับไตเติล .srt"
      disabled={stt.segments.length === 0}
      onclick={() => downloadText(`${name}.srt`, toSrt(stt.segments, stt.duration), 'application/x-subrip')}
    >
      <Icon name="download" size={15} />
      <span>.srt</span>
    </button>
    <button
      type="button"
      title="ดาวน์โหลดซับไตเติล .vtt"
      disabled={stt.segments.length === 0}
      onclick={() => downloadText(`${name}.vtt`, toVtt(stt.segments, stt.duration), 'text/vtt')}
    >
      <Icon name="download" size={15} />
      <span>.vtt</span>
    </button>
  </div>
{:else}
  <p class="empty">ผลลัพธ์จะแสดงที่นี่หลังจากเริ่มแปลงเสียง</p>
{/if}

<style>
  .progress-wrap {
    display: grid;
    gap: 8px;
  }

  .progress-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 0.86rem;
  }

  .progress-label {
    color: var(--text-2);
    font-weight: 500;
  }

  .progress-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .progress-note {
    font-size: 0.8rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .progress-pct {
    color: var(--text);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .preview-box {
    display: grid;
    gap: 6px;
    padding: 14px 16px;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    border: 1px solid var(--border);
  }

  .preview-label {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--muted);
  }

  .preview-text {
    margin: 0;
    color: var(--text-2);
    font-size: 0.9rem;
    white-space: pre-wrap;
    max-height: 200px;
    overflow: auto;
    line-height: 1.65;
  }

  .metrics {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .resume-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 10px 14px;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 0.86rem;
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }

  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .toolbar-actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .switch {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 9px;
    font-size: 0.88rem;
    font-weight: 500;
    color: var(--text-2);
    cursor: pointer;
    user-select: none;
  }

  .switch input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
    margin: 0;
  }

  .slider {
    position: relative;
    width: 36px;
    height: 20px;
    border-radius: var(--radius-pill);
    background: var(--border-strong);
    transition: background-color var(--duration-fast) var(--ease-standard);
    flex-shrink: 0;
  }

  .slider::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
    transition: transform var(--duration-fast) var(--ease-standard), background-color var(--duration-fast) var(--ease-standard);
  }

  .switch input:checked + .slider {
    background: var(--accent);
  }

  .switch input:checked + .slider::after {
    background: var(--on-accent);
    transform: translateX(16px);
  }

  .switch input:focus-visible + .slider {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .transcript {
    max-height: 440px;
    overflow: auto;
    padding: 18px 20px;
    border-radius: var(--radius-md);
    background: var(--art-paper);
    border: 1px solid var(--border);
    box-shadow: var(--rim);
    line-height: 1.85;
    font-size: 0.96rem;
    color: var(--text);
  }

  .live-transcript {
    max-height: 380px;
    min-height: 140px;
    overflow: auto;
    padding: 18px 20px;
    border-radius: var(--radius-md);
    background: var(--art-paper);
    border: 1px solid var(--border);
    box-shadow: var(--rim);
    line-height: 1.85;
    font-size: 0.99rem;
    color: var(--text);
  }

  .live-lines {
    margin: 0;
    white-space: pre-wrap;
  }

  .live-committed {
    color: var(--text);
  }

  .live-draft {
    color: var(--muted);
  }

  .live-caret {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 5px;
    border-radius: 50%;
    background: var(--dot-green);
    vertical-align: middle;
  }

  .live-placeholder {
    margin: 0;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    color: var(--muted);
    font-size: 0.9rem;
  }

  .transcript p {
    margin: 0 0 8px;
  }

  .transcript p:last-child {
    margin-bottom: 0;
  }

  .time {
    display: inline-block;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.78rem;
    font-weight: 500;
    color: var(--text-2);
    background: var(--surface);
    border: 1px solid var(--border);
    padding: 1px 7px;
    border-radius: var(--radius-inner);
    margin-right: 8px;
    font-variant-numeric: tabular-nums;
  }

  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    padding-top: 14px;
    border-top: 1px solid var(--border);
  }

  .actions button {
    height: var(--size-element-sm);
    padding: 0 14px;
    font-size: var(--font-size-sm);
  }

  @media (max-width: 600px) {
    .actions button {
      flex: 1 1 100%;
    }
  }

  .empty {
    margin: 0;
    font-size: 0.88rem;
    color: var(--muted);
  }

  /* Potato mode: group boxes with a thin rounded edge, white text boxes, a checkbox with a green tick for the switch,
     off-screen lines not laid out. */
  :global(html.potato) .preview-box,
  :global(html.potato) .resume-bar {
    background: transparent;
    border: 1px solid var(--xp-groupbox);
    border-radius: 4px;
  }

  :global(html.potato) .preview-text,
  :global(html.potato) .transcript,
  :global(html.potato) .live-transcript {
    background: #ffffff;
    color: #000000;
    border: 1px solid var(--xp-field);
    border-radius: 0;
  }

  :global(html.potato) .preview-text {
    padding: 4px 6px;
  }

  :global(html.potato) .transcript {
    line-height: 1.5;
  }

  :global(html.potato) .transcript p {
    content-visibility: auto;
    contain-intrinsic-size: auto 1.5em;
  }

  :global(html.potato) .time {
    background: transparent;
    border-color: var(--border);
    border-radius: 0;
  }

  :global(html.potato) .slider,
  :global(html.potato) .switch input:checked + .slider {
    width: 14px;
    height: 14px;
    border: 1px solid #1c5180;
    border-radius: 0;
    background: linear-gradient(135deg, #dcdcd7 0%, #ffffff 100%);
  }

  :global(html.potato) .slider::after {
    content: none;
  }

  :global(html.potato) .switch input:checked + .slider::after {
    content: '';
    top: 1px;
    left: 4px;
    width: 4px;
    height: 8px;
    border: solid #21a121;
    border-width: 0 2px 2px 0;
    border-radius: 0;
    background: none;
    transform: rotate(45deg);
  }

  :global(html.potato) .switch input:focus-visible + .slider {
    outline: 1px dotted #000000;
    outline-offset: 2px;
  }

  :global(html.potato) .actions button {
    height: var(--size-element-md);
    padding: 0 12px;
    font-size: inherit;
  }
</style>
