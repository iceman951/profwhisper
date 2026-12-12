<script lang="ts">
  import Card from '$shared/ui/Card.svelte'
  import Icon from '$shared/ui/Icon.svelte'
  import AudioInput from './components/AudioInput.svelte'
  import ModelPicker from './components/ModelPicker.svelte'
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

  <Card step={1} title="เลือกโมเดล" status={stt.modelReady ? 'done' : 'active'}>
    <ModelPicker {stt} />
  </Card>

  <Card
    step={2}
    title="อัปโหลดไฟล์เสียง"
    disabled={!stt.modelReady}
    status={!stt.modelReady ? 'locked' : stt.phase === 'done' ? 'done' : 'active'}
    hint={!stt.modelReady ? 'เลือกโมเดลก่อน' : undefined}
  >
    <AudioInput {stt} />
  </Card>

  <Card
    step={3}
    title="ผลลัพธ์"
    disabled={!hasOutput}
    status={stt.phase === 'done' ? 'done' : hasOutput ? 'active' : 'locked'}
    hint={!hasOutput ? 'รอเริ่มแปลงเสียง' : undefined}
  >
    <TranscriptView {stt} />
  </Card>
</div>

<style>
  .page {
    display: grid;
    gap: 18px;
  }

  .hero {
    text-align: center;
    padding: 16px 0 18px;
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
</style>
