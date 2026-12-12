<script lang="ts">
  import { detectBackend, type Backend } from '$shared/device'
  import Icon from '$shared/ui/Icon.svelte'
  import PotatoSwitch from '$shared/ui/PotatoSwitch.svelte'
  import SpeechToText from '$features/speech-to-text/SpeechToText.svelte'

  let backend = $state<Backend | null>(null)
  detectBackend().then((b) => (backend = b))
</script>

<div class="shell">
  <header class="topbar">
    <nav class="topbar-inner" aria-label="หลัก">
      <a class="brand" href="/">
        <Icon name="waveform" size={20} strokeWidth={2.2} />
        <span class="brand-name">ProfWhisper</span>
      </a>

      <div class="topbar-actions">
        <PotatoSwitch />
        {#if backend}
        <span
          class="pill engine"
          title={backend === 'webgpu'
            ? 'ใช้การ์ดจอประมวลผล (เร็วกว่า)'
            : 'เบราว์เซอร์นี้ไม่รองรับ WebGPU จึงใช้ CPU (ช้ากว่า)'}
        >
          <span class="dot" data-variant={backend === 'webgpu' ? undefined : 'neutral'} aria-hidden="true"></span>
          <span>{backend === 'webgpu' ? 'WebGPU' : 'CPU (WASM)'}</span>
        </span>
        {/if}
      </div>
    </nav>
  </header>

  <main>
    <!-- Only one feature for now. When there are more, swap this for a tiny hash router. -->
    <SpeechToText />
  </main>

  <footer>
    <div class="footer-inner">
      โมเดลทำงานในเบราว์เซอร์ทั้งหมด · Powered by
      <a href="https://huggingface.co/docs/transformers.js" target="_blank" rel="noreferrer">transformers.js</a>
    </div>
  </footer>
</div>

<style>
  .shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    height: 68px;
    background: color-mix(in srgb, var(--bg) 86%, transparent);
    /* Only the plain property: the build adds the -webkit- copy (writing both made it drop this one). */
    backdrop-filter: blur(10px);
  }

  .topbar-inner {
    width: 100%;
    max-width: 780px;
    height: 100%;
    margin: 0 auto;
    padding: 0 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    text-decoration: none;
    color: var(--text);
  }

  .brand-name {
    font-weight: 600;
    font-size: 1.05rem;
    letter-spacing: -0.02em;
    color: var(--text);
  }

  .topbar-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .engine {
    height: var(--size-element-sm);
    padding: 0 14px;
    box-shadow: var(--shadow-xs);
  }

  main {
    flex: 1;
    width: 100%;
    max-width: 740px;
    margin: 0 auto;
    padding: 24px 20px 64px;
  }

  footer {
    border-top: 1px solid var(--border);
  }

  .footer-inner {
    max-width: 740px;
    margin: 0 auto;
    padding: 20px;
    text-align: center;
    font-size: 0.8rem;
    color: var(--muted);
  }

  footer a {
    color: var(--text-2);
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  footer a:hover {
    color: var(--text);
  }

  /* Potato mode: a plain grey bar, no see-through blur. */
  :global(html.potato) .topbar {
    height: 44px;
    background: #c0c0c0;
    border-bottom: 2px solid;
    border-color: var(--bevel-out);
  }

  :global(html.potato) .brand-name {
    font-weight: 700;
    letter-spacing: 0;
  }

  :global(html.potato) footer {
    border-top: 0;
  }

  :global(html.potato) .footer-inner,
  :global(html.potato) footer a,
  :global(html.potato) footer a:hover {
    color: #ffffff;
  }

  @media (max-width: 600px) {
    .topbar-inner,
    main {
      padding-left: 16px;
      padding-right: 16px;
    }
  }
</style>
