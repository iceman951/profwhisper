<script lang="ts">
  import { baseName, downloadText } from '$shared/download'
  import { formatDuration } from '$shared/format'
  import Icon from '$shared/ui/Icon.svelte'
  import ProgressBar from '$shared/ui/ProgressBar.svelte'
  import { timestamp, toSrt, toTxt, toVtt } from '../subtitles'
  import type { SpeechToText } from '../stt.svelte'

  let { stt }: { stt: SpeechToText } = $props()

  let showTimestamps = $state(false)
  let copied = $state(false)

  const name = $derived(baseName(stt.file?.name ?? 'transcript'))
  const speed = $derived(stt.elapsedMs > 0 ? stt.duration / (stt.elapsedMs / 1000) : 0)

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
          กำลังอ่านไฟล์เสียง…
        {:else}
          กำลังแปลงเสียง · ความยาว {formatDuration(stt.duration)}
        {/if}
      </span>
      {#if stt.phase === 'transcribing'}
        <span class="progress-pct">{Math.round(stt.progress * 100)}%</span>
      {/if}
    </div>
    <ProgressBar value={stt.phase === 'decoding' ? null : stt.progress} label="กำลังแปลงเสียง" />
  </div>

  {#if stt.previewText}
    <div class="preview-box">
      <span class="preview-label">ตัวอย่างข้อความแบบเรียลไทม์</span>
      <p class="preview-text">{stt.previewText}</p>
    </div>
  {/if}
{:else if stt.phase === 'done'}
  <div class="metrics" aria-label="สรุปผลการแปลง">
    <span class="pill">
      <Icon name="clock" size={13} />
      <span>เสร็จใน {formatDuration(stt.elapsedMs / 1000)}</span>
    </span>
    <span class="pill">
      <Icon name="waveform" size={13} />
      <span>เสียงยาว {formatDuration(stt.duration)}</span>
    </span>
    {#if speed >= 1}
      <span class="pill">
        <span class="dot" aria-hidden="true"></span>
        <span>เร็วกว่าเวลาจริง {speed.toFixed(1)}x</span>
      </span>
    {/if}
  </div>

  <div class="toolbar">
    <label class="switch">
      <input type="checkbox" role="switch" bind:checked={showTimestamps} />
      <span class="slider" aria-hidden="true"></span>
      <span>แสดงเวลา</span>
    </label>

    <button type="button" data-size="sm" data-variant={copied ? 'success' : undefined} onclick={copy}>
      <Icon name={copied ? 'check' : 'copy'} size={15} />
      <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอกข้อความ'}</span>
    </button>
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
      onclick={() => downloadText(`${name}.txt`, toTxt(stt.segments, stt.text))}
    >
      <Icon name="download" size={15} />
      <span>ดาวน์โหลด .txt</span>
    </button>
    <button
      type="button"
      disabled={stt.segments.length === 0}
      onclick={() => downloadText(`${name}.srt`, toSrt(stt.segments, stt.duration), 'application/x-subrip')}
    >
      <Icon name="download" size={15} />
      <span>ซับไตเติล .srt</span>
    </button>
    <button
      type="button"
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

  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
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
    max-height: 420px;
    overflow: auto;
    padding: 16px 18px;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    border: 1px solid var(--border);
    line-height: 1.75;
    font-size: 0.95rem;
    color: var(--text);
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
</style>
