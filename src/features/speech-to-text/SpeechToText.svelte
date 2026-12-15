<script lang="ts">
  import Icon from '$shared/ui/Icon.svelte'
  import AudioInput from './components/AudioInput.svelte'
  import ModelCredits from './components/ModelCredits.svelte'
  import StudioArtCanvas from './components/StudioArtCanvas.svelte'
  import TranscriptView from './components/TranscriptView.svelte'
  import VoiceInput from './components/VoiceInput.svelte'
  import { SpeechToText } from './stt.svelte'

  const stt = new SpeechToText()
  // Potato mode (top bar) offers fewer models: move off one it doesn't offer, once nothing is running.
  $effect(() => stt.keepOfferedModel())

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
</script>

<div class="page">
  <header class="hero">
    <div class="hero-copy">
      <h1>
        แปลงเสียงพูด<br />
        เป็นข้อความ
      </h1>

      <p class="subtitle">
        ถอดเสียงภาษาไทยและอังกฤษด้วยโมเดลแบบเปิด ทำงานบนเครื่องของคุณทั้งหมด ไม่ส่งไฟล์ออกนอกเบราว์เซอร์
      </p>

      <div class="hero-meta" aria-label="คุณสมบัติหลัก">
        <span>ประมวลผลในเครื่อง 100%</span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>WebGPU / WASM</span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>ส่งออก .txt / .srt / .vtt</span>
      </div>
    </div>

    <figure class="hero-frame">
      <StudioArtCanvas
        mode={stt.mode}
        active={stt.phase === 'listening' || stt.phase === 'transcribing'}
        level={stt.micLevel}
        levels={stt.levels}
      />
      <figcaption class="plate-caption">
        <span>
          {stt.mode === 'voice' ? 'รับเสียงจากไมค์ · 16 kHz' : 'ไฟล์เสียงและวิดีโอ · 16 kHz'}
        </span>
        <span class="plate-status">
          <span
            class="plate-dot"
            class:live={stt.phase === 'listening' || stt.phase === 'transcribing'}
            aria-hidden="true"
          ></span>
          <span>
            {stt.phase === 'listening'
              ? 'กำลังรับเสียงสด'
              : stt.phase === 'transcribing'
                ? 'กำลังถอดเสียง'
                : stt.modelReady
                  ? 'โมเดลพร้อมใช้'
                  : 'ประมวลผลออฟไลน์'}
          </span>
        </span>
      </figcaption>
    </figure>
  </header>

  {#if stt.error}
    <div class="error" role="alert">
      <Icon name="alert" size={18} />
      <span>{stt.error}</span>
    </div>
  {/if}

  <div class="mode-switcher" role="tablist" aria-label="โหมดการถอดเสียง">
    <button
      type="button"
      role="tab"
      aria-selected={stt.mode === 'file'}
      class="mode-tab"
      class:active={stt.mode === 'file'}
      disabled={stt.busy}
      onclick={() => stt.setMode('file')}
    >
      <span class="mode-emblem" aria-hidden="true">
        <Icon name="file-audio" size={18} />
      </span>
      <span class="mode-tab-copy">
        <span class="mode-title">ไฟล์เสียง / วิดีโอ</span>
        <span class="mode-caption">ถอดไฟล์ยาวหลายชั่วโมง · เล่นเฉพาะเสียงได้</span>
      </span>
      <span class="mode-dot" aria-hidden="true"></span>
    </button>

    <button
      type="button"
      role="tab"
      aria-selected={stt.mode === 'voice'}
      class="mode-tab"
      class:active={stt.mode === 'voice'}
      disabled={stt.busy}
      onclick={() => stt.setMode('voice')}
    >
      <span class="mode-emblem" aria-hidden="true">
        <Icon name="mic" size={18} />
      </span>
      <span class="mode-tab-copy">
        <span class="mode-title">พูดจากไมโครโฟน</span>
        <span class="mode-caption">สตรีมสดเรียลไทม์ · เลือกไมค์และพูดต่อเนื่อง</span>
      </span>
      <span class="mode-dot" aria-hidden="true"></span>
    </button>
  </div>

  <div class="workspace" class:split={hasOutput}>
    <section
      class="card"
      aria-label={stt.mode === 'voice' ? 'พูดจากไมโครโฟน (Voice to Text)' : 'ตั้งค่าและอัปโหลดไฟล์เสียง'}
    >
      {#if stt.mode === 'voice'}
        <VoiceInput {stt} />
      {:else}
        <AudioInput {stt} />
      {/if}
    </section>

    {#if hasOutput}
      <section class="card result-card" aria-label="ผลลัพธ์">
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
      </section>
    {/if}
  </div>

  <ModelCredits />
</div>

<style>
  .page {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }

  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    align-items: center;
    gap: 36px;
    padding: 10px 0 4px;
  }

  .hero-copy {
    display: grid;
    gap: 14px;
    text-align: left;
  }

  .hero h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(2.1rem, 4.4vw, 3.05rem);
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1.18;
    color: var(--text);
  }

  .subtitle {
    margin: 0;
    max-width: 44ch;
    font-size: var(--font-size-base);
    color: var(--text-2);
    line-height: 1.65;
  }

  .hero-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    margin-top: 2px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    font-size: 0.8rem;
    color: var(--muted);
  }

  .meta-sep {
    opacity: 0.45;
  }

  .hero-frame {
    margin: 0;
    display: grid;
    gap: 10px;
    padding: 12px 12px 11px;
    border-radius: var(--radius-xl);
    border: 1px solid var(--border);
    background: var(--surface);
    box-shadow: var(--shadow-card);
  }

  .plate-caption {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 0 4px;
    font-size: 0.75rem;
    color: var(--muted);
  }

  .plate-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: inherit;
  }

  .plate-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--dot-green);
  }

  .plate-dot.live {
    box-shadow: 0 0 0 3px var(--success-bg);
  }

  .error {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 16px;
    border-radius: var(--radius-md);
    background: var(--danger-bg);
    border: 1px solid var(--danger-border);
    color: var(--danger);
    font-size: 0.9rem;
    font-weight: 500;
  }

  .mode-switcher {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    width: 100%;
  }

  .mode-tab {
    position: relative;
    height: auto;
    min-height: 70px;
    padding: 12px 16px;
    border-radius: var(--radius-lg);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 12px;
    text-align: left;
    white-space: normal;
    box-shadow: var(--shadow-xs);
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard),
      box-shadow var(--duration-fast) var(--ease-standard),
      transform var(--duration-fast) var(--ease-standard);
  }

  .mode-tab:hover:not(:disabled) {
    border-color: var(--border-strong);
    background: var(--art-paper);
    box-shadow: var(--shadow-card);
  }

  .mode-tab.active,
  .mode-tab.active:hover:not(:disabled) {
    border-color: var(--accent);
    background: var(--surface);
    box-shadow: var(--shadow-card);
  }

  .mode-emblem {
    width: 40px;
    height: 40px;
    border-radius: 11px;
    border: 1px solid var(--border);
    background: var(--art-paper);
    color: var(--text-2);
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      border-color var(--duration-fast) var(--ease-standard),
      color var(--duration-fast) var(--ease-standard);
  }

  .mode-tab.active .mode-emblem {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
  }

  .mode-tab-copy {
    display: grid;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }

  .mode-title {
    font-size: 0.94rem;
    font-weight: 600;
    color: var(--text);
    line-height: 1.3;
  }

  .mode-caption {
    font-size: 0.77rem;
    font-weight: 400;
    color: var(--muted);
    line-height: 1.4;
  }

  .mode-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--border-strong);
    flex-shrink: 0;
  }

  .mode-tab.active .mode-dot {
    background: var(--art-warm);
  }

  .workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
    width: 100%;
  }

  .workspace.split {
    grid-template-columns: minmax(0, 1.03fr) minmax(0, 0.97fr);
    align-items: stretch;
  }

  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-card);
    padding: 24px 26px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 16px;
    min-width: 0;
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

  @media (max-width: 920px) {
    .workspace.split {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 780px) {
    .hero {
      grid-template-columns: 1fr;
      gap: 20px;
      padding: 4px 0 2px;
    }

    .hero-copy {
      justify-items: center;
      text-align: center;
    }

    .hero-meta {
      justify-content: center;
    }

    .hero-frame {
      max-width: 440px;
      width: 100%;
      margin: 0 auto;
    }
  }

  @media (max-width: 600px) {
    .mode-switcher {
      grid-template-columns: 1fr;
      gap: 8px;
    }

    .card {
      padding: 20px 18px;
      gap: 14px;
    }
  }

  /* Potato mode: no illustration; classic single-column XP windows with blue title bars. */
  :global(html.potato) .page {
    gap: 18px;
  }

  :global(html.potato) .hero {
    grid-template-columns: 1fr;
    padding: 0;
    gap: 10px;
  }

  :global(html.potato) .hero-frame,
  :global(html.potato) .hero-meta {
    display: none;
  }

  :global(html.potato) .hero-copy {
    gap: 4px;
    text-align: left;
    justify-items: start;
  }

  :global(html.potato) .hero h1 {
    font: 700 var(--font-size-2xl) 'Trebuchet MS', Tahoma, 'Noto Sans Thai', sans-serif;
    letter-spacing: 0;
    color: #0c2d6b;
  }

  :global(html.potato) .subtitle {
    max-width: none;
    line-height: 1.45;
  }

  :global(html.potato) .workspace,
  :global(html.potato) .workspace.split {
    max-width: none;
    grid-template-columns: 1fr;
    gap: 18px;
  }

  :global(html.potato) .card {
    gap: 12px;
    padding: 0 12px 12px;
    background: var(--surface);
    border: 2px solid var(--xp-frame);
    border-top: 0;
    border-radius: 8px 8px 0 0;
  }

  :global(html.potato) .card::before {
    content: attr(aria-label);
    margin: 0 -14px;
    padding: 5px 10px;
    border-radius: 8px 8px 0 0;
    background: var(--xp-title);
    color: #ffffff;
    font: var(--xp-title-font);
  }

  :global(html.potato) .result-head {
    justify-content: flex-end;
  }

  :global(html.potato) .result-head h2 {
    display: none;
  }

  /* Errors read like a yellow balloon tip. */
  :global(html.potato) .error {
    background: #ffffe1;
    border: 1px solid #000000;
    border-radius: 7px;
    color: #000000;
  }

  :global(html.potato) .mode-switcher {
    display: inline-flex;
    flex-wrap: wrap;
    max-width: none;
    gap: 4px;
    margin: 0;
  }

  :global(html.potato) .mode-emblem,
  :global(html.potato) .mode-caption,
  :global(html.potato) .mode-dot {
    display: none;
  }

  :global(html.potato) .mode-tab,
  :global(html.potato) .mode-tab:hover:not(:disabled) {
    height: 28px;
    min-height: 0;
    padding: 0 12px;
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    color: #000000;
    font-weight: 400;
    white-space: nowrap;
  }

  :global(html.potato) .mode-tab:hover:not(:disabled) {
    box-shadow: var(--xp-hover) !important;
  }

  :global(html.potato) .mode-tab.active,
  :global(html.potato) .mode-tab.active:hover:not(:disabled) {
    border-color: var(--xp-button-edge);
    background: var(--xp-select);
    color: #ffffff;
    box-shadow: none !important;
  }

  :global(html.potato) .mode-title {
    font-size: inherit;
    font-weight: inherit;
    color: inherit;
  }

  :global(html.potato) .mode-tab.active .mode-title {
    font-weight: 700;
  }
</style>
