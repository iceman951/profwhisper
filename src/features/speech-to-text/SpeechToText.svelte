<script lang="ts">
  import EditorialArt from '$shared/ui/EditorialArt.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import AudioInput from './components/AudioInput.svelte'
  import TranscriptView from './components/TranscriptView.svelte'
  import { SpeechToText } from './stt.svelte'

  const stt = new SpeechToText()
  // Potato mode (top bar) offers fewer models: move off one it doesn't offer, once nothing is running.
  $effect(() => stt.keepOfferedModel())

  const hasOutput = $derived(
    stt.phase === 'decoding' || stt.phase === 'transcribing' || stt.phase === 'done',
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

  <section class="card" aria-label="ตั้งค่าและอัปโหลดไฟล์เสียง">
    <AudioInput {stt} />
  </section>

  {#if hasOutput}
    <section class="card" aria-label="ผลลัพธ์">
      <div class="result-head">
        <h2>ผลลัพธ์</h2>
        {#if stt.phase === 'done' && stt.stopped}
          <span class="pill" data-variant="neutral">หยุดแล้ว</span>
        {:else if stt.phase === 'done'}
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

  /* Potato mode: no illustration; cards become grey windows with a navy title bar (their aria-label). */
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
    font-size: var(--font-size-2xl);
    font-weight: 700;
    letter-spacing: 0;
  }

  :global(html.potato) .hero h1,
  :global(html.potato) .subtitle,
  :global(html.potato) .trust-line {
    color: #ffffff;
  }

  :global(html.potato) .card {
    gap: 12px;
    padding: 0 12px 12px;
    background: #c0c0c0;
    border: 2px solid;
    border-color: var(--bevel-out);
  }

  :global(html.potato) .card::before {
    content: attr(aria-label);
    margin: 0 -12px;
    padding: 3px 8px;
    background: #000080;
    color: #ffffff;
    font-weight: 700;
  }

  :global(html.potato) .result-head {
    justify-content: flex-end;
  }

  :global(html.potato) .result-head h2 {
    display: none;
  }

  :global(html.potato) .error {
    background: #ffffff;
    border: 2px solid;
    border-color: var(--bevel-out);
    color: #000000;
  }
</style>
