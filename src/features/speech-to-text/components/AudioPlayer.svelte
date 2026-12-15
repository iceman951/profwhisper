<script lang="ts">
  import { untrack } from 'svelte'
  import { formatDuration } from '$shared/format'
  import Icon from '$shared/ui/Icon.svelte'
  import { isVideoFile } from '../audio'

  interface Props {
    file: File
    onDuration?: (seconds: number) => void
  }

  let { file, onDuration }: Props = $props()

  const RATES = [1, 1.25, 1.5, 2] as const

  let media = $state<HTMLMediaElement | null>(null)
  let objectUrl = $state('')
  let useVideoFallback = $state(false)
  let pendingAutoPlay = $state(false)
  let unplayable = $state(false)

  let playing = $state(false)
  let currentTime = $state(0)
  let duration = $state(NaN)
  let muted = $state(false)
  let rateIndex = $state(0)

  let scrubbing = $state(false)
  let scrubTime = $state<number | null>(null)

  const rate = $derived(RATES[rateIndex])
  const video = $derived(isVideoFile(file))
  const hasDuration = $derived(Number.isFinite(duration) && duration > 0)
  const canSeek = $derived(hasDuration && !unplayable)
  const displayTime = $derived(scrubbing && scrubTime !== null ? scrubTime : currentTime)

  const elapsedLabel = $derived.by(() => {
    const t = Math.max(0, displayTime)
    if (!hasDuration) return formatDuration(Math.floor(t))
    const totalRounded = Math.round(duration)
    const sec = t >= duration - 0.05 ? totalRounded : Math.min(Math.floor(t), totalRounded)
    return formatDuration(sec)
  })

  const durationLabel = $derived(hasDuration ? formatDuration(duration) : '--:--')
  const pct = $derived(canSeek ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0)

  const playLabel = $derived(playing ? 'หยุดชั่วคราว' : video ? 'เล่นเฉพาะเสียง' : 'เล่นไฟล์เสียง')

  // Create and revoke the object URL for the active File (streams from disk without reading into RAM).
  $effect(() => {
    const target = file
    const url = URL.createObjectURL(target)

    objectUrl = url
    useVideoFallback = false
    pendingAutoPlay = false
    unplayable = false
    playing = false
    currentTime = 0
    duration = NaN
    scrubbing = false
    scrubTime = null

    return () => {
      const el = untrack(() => media)
      if (el) {
        el.pause()
        el.removeAttribute('src')
        el.load()
      }
      URL.revokeObjectURL(url)
    }
  })

  // Keep muted, playbackRate, and video-specific PiP suppression synced to the active element.
  $effect(() => {
    const el = media
    if (!el) return
    el.muted = muted
    el.playbackRate = rate
    if (el instanceof HTMLVideoElement) {
      el.disablePictureInPicture = true
    }
  })

  function isCurrentMedia(el: HTMLMediaElement): boolean {
    return Boolean(objectUrl) && el.getAttribute('src') === objectUrl
  }

  function handleLoadedMetadata(el: HTMLMediaElement) {
    if (!isCurrentMedia(el)) return
    el.muted = muted
    el.playbackRate = rate
    reportDuration(el)
    if (pendingAutoPlay) {
      pendingAutoPlay = false
      void startPlay(el)
    }
  }

  function reportDuration(el: HTMLMediaElement) {
    if (!isCurrentMedia(el)) return
    const d = el.duration
    if (Number.isFinite(d) && d > 0) {
      duration = d
      onDuration?.(d)
    }
  }

  function fallbackOrFail(autoPlay: boolean) {
    if (!useVideoFallback && !file.type.startsWith('audio/')) {
      pendingAutoPlay = autoPlay
      useVideoFallback = true
      return
    }
    pendingAutoPlay = false
    playing = false
    unplayable = true
  }

  async function startPlay(el: HTMLMediaElement) {
    try {
      await el.play()
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (err instanceof DOMException && err.name === 'NotSupportedError') {
        fallbackOrFail(true)
        return
      }
      playing = false
    }
  }

  function togglePlay() {
    if (!media || unplayable) return
    if (media.paused) {
      void startPlay(media)
    } else {
      media.pause()
    }
  }

  function seekTo(seconds: number) {
    if (!media || !canSeek) return
    const clamped = Math.min(Math.max(0, seconds), duration)
    media.currentTime = clamped
    currentTime = clamped
  }

  function onScrubStart() {
    if (!canSeek) return
    scrubbing = true
  }

  function onScrubInput(e: Event & { currentTarget: HTMLInputElement }) {
    const next = e.currentTarget.valueAsNumber
    if (!Number.isFinite(next)) return
    if (scrubbing) {
      scrubTime = next
    } else {
      seekTo(next)
    }
  }

  function commitScrub(e: Event & { currentTarget: HTMLInputElement }) {
    const next = e.currentTarget.valueAsNumber
    if (scrubbing && Number.isFinite(next)) {
      seekTo(next)
    }
    scrubbing = false
    scrubTime = null
  }

  function cancelScrub() {
    scrubbing = false
    scrubTime = null
  }

  function cycleRate() {
    rateIndex = (rateIndex + 1) % RATES.length
  }
</script>

{#if objectUrl}
  {#if useVideoFallback}
    <video
      bind:this={media}
      class="hidden-media"
      preload="metadata"
      src={objectUrl}
      playsinline
      hidden
      aria-hidden="true"
      onloadedmetadata={(e) => handleLoadedMetadata(e.currentTarget)}
      ondurationchange={(e) => reportDuration(e.currentTarget)}
      ontimeupdate={(e) => {
        if (!scrubbing && isCurrentMedia(e.currentTarget)) currentTime = e.currentTarget.currentTime
      }}
      onplay={() => (playing = true)}
      onpause={() => (playing = false)}
      onended={(e) => {
        playing = false
        if (hasDuration && isCurrentMedia(e.currentTarget)) currentTime = duration
      }}
      onerror={(e) => {
        if (isCurrentMedia(e.currentTarget)) fallbackOrFail(false)
      }}
    ></video>
  {:else}
    <audio
      bind:this={media}
      preload="metadata"
      src={objectUrl}
      hidden
      aria-hidden="true"
      onloadedmetadata={(e) => handleLoadedMetadata(e.currentTarget)}
      ondurationchange={(e) => reportDuration(e.currentTarget)}
      ontimeupdate={(e) => {
        if (!scrubbing && isCurrentMedia(e.currentTarget)) currentTime = e.currentTarget.currentTime
      }}
      onplay={() => (playing = true)}
      onpause={() => (playing = false)}
      onended={(e) => {
        playing = false
        if (hasDuration && isCurrentMedia(e.currentTarget)) currentTime = duration
      }}
      onerror={(e) => {
        if (isCurrentMedia(e.currentTarget)) fallbackOrFail(false)
      }}
    ></audio>
  {/if}
{/if}

<div class="player" class:unplayable role="group" aria-label="ตัวเล่นเสียง">
  {#if unplayable}
    <div class="unplayable-msg" role="status">
      <Icon name="alert" size={14} />
      <span>เบราว์เซอร์เล่นไฟล์รูปแบบนี้ไม่ได้ (ยังถอดเสียงได้ตามปกติ)</span>
    </div>
  {:else}
    <button
      type="button"
      class="play-btn"
      aria-label={playLabel}
      title={playLabel}
      onclick={togglePlay}
    >
      <span class="play-icon" class:is-play={!playing}>
        <Icon name={playing ? 'pause' : 'play'} size={15} strokeWidth={2} />
      </span>
    </button>

    <span class="time cur tabular">{elapsedLabel}</span>

    <input
      type="range"
      class="seek"
      aria-label="ตำแหน่งเวลาเสียง"
      min={0}
      max={canSeek ? duration : 0}
      step={canSeek && duration > 120 ? 1 : 0.1}
      value={canSeek ? Math.min(displayTime, duration) : 0}
      disabled={!canSeek}
      style:--pct="{pct}%"
      onpointerdown={onScrubStart}
      oninput={onScrubInput}
      onchange={commitScrub}
      onpointerup={commitScrub}
      onpointercancel={cancelScrub}
      onblur={cancelScrub}
    />

    <span class="time dur tabular">{durationLabel}</span>

    <button
      type="button"
      class="rate-btn tabular"
      aria-label="ความเร็วในการเล่น {rate} เท่า"
      title="เปลี่ยนความเร็วในการเล่น"
      onclick={cycleRate}
    >
      {rate}×
    </button>

    <button
      type="button"
      class="mute-btn"
      aria-label={muted ? 'เปิดเสียง' : 'ปิดเสียง'}
      aria-pressed={muted}
      title={muted ? 'เปิดเสียง' : 'ปิดเสียง'}
      onclick={() => (muted = !muted)}
    >
      <Icon name={muted ? 'volume-off' : 'volume'} size={15} strokeWidth={1.9} />
    </button>
  {/if}
</div>

<style>
  .hidden-media {
    display: none !important;
    width: 0;
    height: 0;
  }

  .player {
    display: grid;
    grid-template-columns: auto auto 1fr auto auto auto;
    grid-template-areas: 'play cur seek dur rate mute';
    align-items: center;
    gap: 8px 10px;
    padding: 10px 20px;
    border-top: 1px solid var(--border);
    background: var(--surface);
  }

  .unplayable-msg {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.81rem;
    color: var(--muted);
    line-height: 1.45;
  }

  .play-btn {
    grid-area: play;
    width: 34px;
    height: 34px;
    padding: 0;
    border-radius: var(--radius-pill);
    border: 1px solid var(--accent);
    background: var(--accent);
    color: var(--on-accent);
    box-shadow: var(--shadow-xs);
    flex-shrink: 0;
  }

  .play-btn:hover:not(:disabled) {
    background: var(--accent-hover);
    border-color: var(--accent-hover);
  }

  .play-icon {
    display: inline-grid;
    place-items: center;
  }

  .play-icon.is-play {
    padding-left: 1px;
  }

  .time {
    font-size: 0.78rem;
    font-weight: 500;
    color: var(--muted);
    white-space: nowrap;
  }

  .time.cur {
    grid-area: cur;
    color: var(--text-2);
  }

  .time.dur {
    grid-area: dur;
  }

  .seek {
    grid-area: seek;
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    min-width: 0;
    height: 24px;
    margin: 0;
    padding: 0;
    background: transparent;
    cursor: pointer;
  }

  .seek:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .seek::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: var(--radius-pill);
    background: linear-gradient(to right, var(--accent) var(--pct, 0%), var(--border) var(--pct, 0%));
  }

  .seek::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 12px;
    height: 12px;
    margin-top: -4px;
    border-radius: 50%;
    background: var(--accent);
    border: 2px solid var(--surface);
    box-shadow: 0 0 0 1px var(--border-strong);
    transition: transform var(--duration-fast) var(--ease-standard);
  }

  .seek:hover:not(:disabled)::-webkit-slider-thumb {
    transform: scale(1.15);
  }

  .seek::-moz-range-track {
    height: 4px;
    border-radius: var(--radius-pill);
    background: var(--border);
  }

  .seek::-moz-range-progress {
    height: 4px;
    border-radius: var(--radius-pill);
    background: var(--accent);
  }

  .seek::-moz-range-thumb {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--accent);
    border: 2px solid var(--surface);
    box-shadow: 0 0 0 1px var(--border-strong);
    transition: transform var(--duration-fast) var(--ease-standard);
  }

  .seek:hover:not(:disabled)::-moz-range-thumb {
    transform: scale(1.15);
  }

  .rate-btn {
    grid-area: rate;
    height: 28px;
    min-width: 42px;
    padding: 0 9px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text-2);
    font-size: 0.76rem;
    font-weight: 600;
  }

  .rate-btn:hover:not(:disabled) {
    border-color: var(--border-strong);
    background: var(--surface-3);
    color: var(--text);
  }

  .mute-btn {
    grid-area: mute;
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: var(--radius-pill);
    border: 1px solid transparent;
    background: transparent;
    color: var(--text-2);
  }

  .mute-btn:hover:not(:disabled) {
    border-color: var(--border);
    background: var(--surface-2);
    color: var(--text);
  }

  @media (max-width: 520px) {
    .player {
      grid-template-columns: auto auto auto 1fr auto auto;
      grid-template-areas:
        'play cur dur . rate mute'
        'seek seek seek seek seek seek';
      gap: 6px 8px;
    }

    .time.dur::before {
      content: '/ ';
      color: var(--muted);
    }
  }

  /* Potato mode: flat XP toolbar strip, explicit button sizing/padding, square slider groove and thumb. */
  :global(html.potato) .player {
    background: var(--surface);
    border-top-color: var(--border);
    padding: 8px 12px;
  }

  :global(html.potato) .play-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    color: #000000;
  }

  :global(html.potato) .rate-btn {
    height: 24px;
    min-width: 38px;
    padding: 0 7px;
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    color: #000000;
    font-weight: 400;
  }

  :global(html.potato) .mute-btn {
    width: 26px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    color: #000000;
  }

  :global(html.potato) .play-btn:hover:not(:disabled),
  :global(html.potato) .rate-btn:hover:not(:disabled),
  :global(html.potato) .mute-btn:hover:not(:disabled) {
    background: var(--xp-button);
    box-shadow: var(--xp-hover) !important;
  }

  :global(html.potato) .play-btn:active:not(:disabled),
  :global(html.potato) .rate-btn:active:not(:disabled),
  :global(html.potato) .mute-btn:active:not(:disabled) {
    background: var(--xp-button-down);
    box-shadow: none !important;
  }

  :global(html.potato) .seek:focus-visible {
    outline: 1px dotted #000000;
    outline-offset: 2px;
  }

  :global(html.potato) .seek::-webkit-slider-runnable-track {
    height: 4px;
    border: 1px solid #919b9c;
    border-radius: 0;
    background: linear-gradient(to right, var(--accent) var(--pct, 0%), #ffffff var(--pct, 0%));
  }

  :global(html.potato) .seek::-webkit-slider-thumb {
    width: 10px;
    height: 16px;
    margin-top: -7px;
    border-radius: 2px;
    border: 1px solid var(--xp-button-edge);
    background: var(--xp-button);
    box-shadow: none;
  }

  :global(html.potato) .seek:hover:not(:disabled)::-webkit-slider-thumb {
    transform: none;
  }

  :global(html.potato) .seek::-moz-range-track {
    height: 4px;
    border: 1px solid #919b9c;
    border-radius: 0;
    background: #ffffff;
  }

  :global(html.potato) .seek::-moz-range-progress {
    height: 4px;
    border-radius: 0;
    background: var(--accent);
  }

  :global(html.potato) .seek::-moz-range-thumb {
    width: 10px;
    height: 16px;
    border-radius: 2px;
    border: 1px solid var(--xp-button-edge);
    background: var(--xp-button);
    box-shadow: none;
  }

  :global(html.potato) .seek:hover:not(:disabled)::-moz-range-thumb {
    transform: none;
  }
</style>
