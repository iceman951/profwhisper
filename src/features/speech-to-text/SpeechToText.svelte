<script lang="ts">
  import EditorialArt from '$shared/ui/EditorialArt.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import AudioInput from './components/AudioInput.svelte'
  import ModelCredits from './components/ModelCredits.svelte'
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
      <h1>แปลงเสียงพูดเป็นข้อความ</h1>
      <p class="subtitle">ถอดเสียงภาษาไทยด้วยโมเดลแบบเปิด บนเบราว์เซอร์ของคุณเอง</p>
      <p class="trust-line">ไฟล์ไม่ถูกส่งออกนอกเครื่อง · ส่งออก .txt / .srt / .vtt</p>
    </div>

    <div class="hero-art" aria-hidden="true">
      <EditorialArt variant="hero" />
    </div>
  </header>

  {#if stt.error}
    <div class="error" role="alert">
      <Icon name="alert" size={18} />
      <span>{stt.error}</span>
    </div>
  {/if}

  <div class="mode-tabs" role="tablist" aria-label="โหมดการถอดเสียง">
    <button
      type="button"
      role="tab"
      aria-selected={stt.mode === 'file'}
      class="mode-tab"
      class:active={stt.mode === 'file'}
      disabled={stt.busy}
      onclick={() => stt.setMode('file')}
    >
      <Icon name="file-audio" size={16} />
      <span>ไฟล์เสียง / วิดีโอ</span>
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
      <Icon name="mic" size={16} />
      <span>พูดจากไมโครโฟน</span>
    </button>
  </div>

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
    <section class="card" aria-label="ผลลัพธ์">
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

  <ModelCredits />
</div>

<style>
  .page {
    display: grid;
    gap: 18px;
  }

  .hero {
    display: grid;
    grid-template-columns: 1fr 240px;
    align-items: center;
    gap: 28px;
    padding: 8px 0 6px;
  }

  .hero-copy {
    display: grid;
    gap: 8px;
    text-align: left;
    text-wrap: balance;
  }

  .hero h1 {
    margin: 0;
    font-size: clamp(var(--font-size-2xl), 3.8vw, var(--font-size-4xl));
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.18;
    color: var(--text);
  }

  .subtitle {
    margin: 0;
    font-size: var(--font-size-base);
    color: var(--text-2);
    line-height: 1.5;
  }

  .trust-line {
    margin: 2px 0 0;
    font-size: var(--font-size-sm);
    color: var(--muted);
  }

  .hero-art {
    border-radius: var(--radius-lg);
    border: 1px solid var(--border);
    background: var(--surface);
    padding: 10px;
    box-shadow: var(--shadow-xs);
  }

  @media (max-width: 640px) {
    .hero {
      grid-template-columns: 1fr;
      gap: 14px;
      padding: 6px 0 2px;
    }

    .hero-copy {
      text-align: center;
      justify-items: center;
    }

    .hero-art {
      max-width: 240px;
      margin: 0 auto;
    }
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

  .mode-tabs {
    display: inline-grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
    padding: 4px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface);
    box-shadow: var(--shadow-xs);
    justify-self: start;
  }

  .mode-tab {
    height: var(--size-element-sm);
    padding: 0 16px;
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--text-2);
    font-size: var(--font-size-sm);
    font-weight: 500;
  }

  .mode-tab:hover:not(:disabled) {
    background: var(--surface-2);
    color: var(--text);
  }

  .mode-tab.active,
  .mode-tab.active:hover:not(:disabled) {
    background: var(--accent);
    color: var(--on-accent);
  }

  @media (max-width: 520px) {
    .mode-tabs {
      display: grid;
      width: 100%;
    }
  }

  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-card);
    padding: 24px 26px;
    display: grid;
    gap: 16px;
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
    font-size: var(--font-size-base);
    font-weight: 600;
    color: var(--text);
  }

  @media (max-width: 600px) {
    .card {
      padding: 20px 18px;
      gap: 14px;
    }
  }

  /* Potato mode: no illustration; cards become beige windows with a blue frame and a title bar (their aria-label). */
  :global(html.potato) .hero {
    grid-template-columns: 1fr;
    padding: 0;
  }

  :global(html.potato) .hero-art {
    display: none;
  }

  :global(html.potato) .hero-copy {
    gap: 4px;
    text-wrap: wrap;
  }

  :global(html.potato) .hero h1 {
    font: 700 var(--font-size-2xl) 'Trebuchet MS', Tahoma, 'Noto Sans Thai', sans-serif;
    letter-spacing: 0;
    color: #0c2d6b;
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

  :global(html.potato) .mode-tabs {
    display: inline-flex;
    gap: 4px;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  :global(html.potato) .mode-tab,
  :global(html.potato) .mode-tab:hover:not(:disabled) {
    height: 28px;
    padding: 0 12px;
    border: 1px solid var(--xp-button-edge);
    border-radius: 3px;
    background: var(--xp-button);
    color: #000000;
    font-weight: 400;
  }

  :global(html.potato) .mode-tab:hover:not(:disabled) {
    box-shadow: var(--xp-hover) !important;
  }

  :global(html.potato) .mode-tab.active,
  :global(html.potato) .mode-tab.active:hover:not(:disabled) {
    border-color: var(--xp-button-edge);
    background: var(--xp-select);
    color: #ffffff;
    font-weight: 700;
    box-shadow: none !important;
  }
</style>
