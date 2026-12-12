<script lang="ts">
  import Icon from '$shared/ui/Icon.svelte'
  import AudioInput from './components/AudioInput.svelte'
  import TranscriptView from './components/TranscriptView.svelte'
  import { SpeechToText } from './stt.svelte'

  const stt = new SpeechToText()

  const hasOutput = $derived(
    stt.phase === 'decoding' || stt.phase === 'transcribing' || stt.phase === 'done',
  )
</script>

<div class="page">
  <header class="hero">
    <h1>แปลงเสียงพูดเป็นข้อความ</h1>
    <p class="subtitle">ถอดเสียงภาษาไทยด้วยโมเดลแบบเปิดที่ดีที่สุด บนเบราว์เซอร์ของคุณเอง</p>
    <p class="trust-line">ฟรี ไม่ต้องสมัคร · ไม่ส่งไฟล์ออกนอกเครื่อง · ส่งออก .txt / .srt / .vtt</p>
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
        {#if stt.phase === 'done'}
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
    text-align: center;
    padding: 12px 0 10px;
    display: grid;
    gap: 8px;
    justify-items: center;
    text-wrap: balance;
  }

  .hero h1 {
    margin: 0;
    font-size: clamp(var(--font-size-2xl), 4.2vw, var(--font-size-4xl));
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.2;
    color: var(--text);
  }

  .subtitle {
    margin: 0;
    font-size: var(--font-size-base);
    color: var(--muted);
  }

  .trust-line {
    margin: 4px 0 0;
    font-size: var(--font-size-sm);
    color: var(--muted);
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
</style>
