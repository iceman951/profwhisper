<script lang="ts">
  import { detectBackend, type Backend } from '$shared/device'
  import Icon from '$shared/ui/Icon.svelte'
  import PotatoSwitch from '$shared/ui/PotatoSwitch.svelte'
  import SpeechToText from '$features/speech-to-text/SpeechToText.svelte'

  const REPO_URL = 'https://github.com/iceman951/profwhisper'

  let backend = $state<Backend | null>(null)
  detectBackend().then((b) => (backend = b))
</script>

<div class="shell">
  <header class="topbar">
    <nav class="topbar-inner" aria-label="หลัก">
      <a class="brand" href="/">
        <span class="brand-mark" aria-hidden="true">
          <Icon name="waveform" size={17} strokeWidth={2.2} />
        </span>
        <span class="brand-name">ProfWhisper</span>
        <span class="version" title="เวอร์ชัน {__APP_VERSION__}">v{__APP_VERSION__}</span>
      </a>

      <div class="topbar-actions">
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

        <a
          class="repo-link"
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="เปิดซอร์สโค้ดบน GitHub"
          title="ดูซอร์สโค้ด ProfWhisper บน GitHub"
        >
          <Icon name="github" size={18} />
        </a>
      </div>
    </nav>
  </header>

  <main>
    <!-- Only one feature for now. When there are more, swap this for a tiny hash router. -->
    <SpeechToText />
  </main>

  <!-- Floats at the bottom right, outside the header: the header's blur would pin a fixed child to the header. -->
  <PotatoSwitch />

  <footer>
    <div class="footer-inner">
      <span>ProfWhisper · Local Thai ASR Studio</span>
      <span class="footer-sep" aria-hidden="true">·</span>
      <span>ประมวลผลในเบราว์เซอร์ทั้งหมด</span>
      <span class="footer-sep" aria-hidden="true">·</span>
      <span>
        โอเพนซอร์สบน
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
      </span>
      <span class="footer-sep" aria-hidden="true">·</span>
      <span>
        Powered by
        <a href="https://huggingface.co/docs/transformers.js" target="_blank" rel="noopener noreferrer">transformers.js</a>
      </span>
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
    border-bottom: 1px solid color-mix(in srgb, var(--border) 75%, transparent);
    /* Only the plain property: the build adds the -webkit- copy (writing both made it drop this one). */
    backdrop-filter: blur(10px);
  }

  .topbar-inner {
    width: 100%;
    max-width: 980px;
    height: 100%;
    margin: 0 auto;
    padding: 0 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    color: var(--text);
  }

  .brand-mark {
    display: inline-grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 9px;
    background: var(--accent);
    color: var(--on-accent);
    box-shadow: var(--shadow-xs);
    flex-shrink: 0;
  }

  .brand-name {
    font-weight: 600;
    font-size: 1.05rem;
    letter-spacing: -0.02em;
    color: var(--text);
  }

  .version {
    align-self: center;
    padding: 2px 7px;
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    color: var(--muted);
    font-size: var(--font-size-xs);
    font-weight: 500;
    line-height: 1.2;
    letter-spacing: 0.01em;
    font-variant-numeric: tabular-nums;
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

  .repo-link {
    display: inline-grid;
    place-items: center;
    width: var(--size-element-sm);
    height: var(--size-element-sm);
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-2);
    box-shadow: var(--shadow-xs);
    text-decoration: none;
    transition:
      color var(--duration-fast) var(--ease-standard),
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard);
  }

  .repo-link:hover {
    color: var(--text);
    border-color: var(--border-strong);
    background: var(--surface-2);
  }

  main {
    flex: 1;
    width: 100%;
    max-width: 980px;
    margin: 0 auto;
    padding: 28px 24px 68px;
  }

  footer {
    border-top: 1px solid var(--border);
    background: color-mix(in srgb, var(--bg) 70%, var(--surface));
  }

  .footer-inner {
    max-width: 980px;
    margin: 0 auto;
    padding: 20px 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 4px 8px;
    text-align: center;
    font-size: 0.8rem;
    color: var(--muted);
  }

  .footer-sep {
    opacity: 0.5;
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

  /* Potato mode: a 30px XP-style taskbar (no see-through blur): the name on a green start button that runs into the
     left edge, the engine in a lighter tray that runs into the right edge. */
  :global(html.potato) .topbar {
    height: 30px;
    overflow: hidden;
    border-bottom: 0;
    background: linear-gradient(180deg, #3c86f0 0%, #2560d8 9%, #2156d2 50%, #235bd8 86%, #1940a6 100%);
  }

  :global(html.potato) .topbar-inner {
    max-width: 740px;
    padding: 0 20px;
    align-items: stretch;
  }

  :global(html.potato) main {
    max-width: 740px;
    padding: 24px 20px 64px;
  }

  :global(html.potato) .footer-inner {
    max-width: 740px;
    padding: 20px;
  }

  :global(html.potato) .brand,
  :global(html.potato) .topbar-actions {
    position: relative;
  }

  :global(html.potato) .brand::before,
  :global(html.potato) .topbar-actions::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    width: 100vw;
    background: inherit;
  }

  :global(html.potato) .brand {
    gap: 6px;
    padding: 0 18px 0 2px;
    border-radius: 0 14px 14px 0;
    background: linear-gradient(180deg, #5cb557 0%, #3d9a39 12%, #368f33 50%, #2f882c 85%, #1f6c1d 100%);
    color: #ffffff;
  }

  :global(html.potato) .brand-mark {
    width: auto;
    height: auto;
    border-radius: 0;
    background: transparent;
    color: #ffffff;
    box-shadow: none;
  }

  :global(html.potato) .brand :global(svg) {
    width: 16px;
    height: 16px;
  }

  :global(html.potato) .brand::before {
    right: 50%;
    z-index: -1;
  }

  :global(html.potato) .brand-name {
    font: italic 700 14px 'Trebuchet MS', Tahoma, sans-serif;
    letter-spacing: 0;
    color: #ffffff;
  }

  :global(html.potato) .version {
    padding: 0;
    border: 0;
    color: rgba(255, 255, 255, 0.78);
    font: 11px Tahoma, Verdana, sans-serif;
  }

  :global(html.potato) .topbar-actions {
    padding-left: 10px;
    border-left: 1px solid #0f3fa8;
    background: linear-gradient(180deg, #1b8ff0 0%, #14a2ef 10%, #0e8ae6 50%, #0f97ee 86%, #0b62cf 100%);
  }

  :global(html.potato) .topbar-actions::after {
    left: 100%;
  }

  :global(html.potato) .engine {
    height: auto;
    min-height: 0;
    padding: 0 4px;
    border: 0;
    background: transparent;
    color: #ffffff;
    font-size: 12px;
  }

  :global(html.potato) .engine .dot[data-variant='neutral'] {
    background: #cfdcf3;
  }

  :global(html.potato) .repo-link,
  :global(html.potato) .repo-link:hover {
    width: 26px;
    height: 24px;
    border: 0;
    border-radius: 3px;
    background: transparent;
    color: #ffffff;
  }

  :global(html.potato) .repo-link:hover {
    background: rgba(255, 255, 255, 0.16);
  }

  :global(html.potato) footer {
    border-top: 0;
    background: transparent;
  }

  /* Where the floating potato reaches the centred column, leave room under the footer so it can scroll clear of it. */
  @media (max-width: 900px) {
    .footer-inner {
      padding-bottom: 88px;
    }
  }

  @media (max-width: 600px) {
    .topbar-inner,
    main {
      padding-left: 16px;
      padding-right: 16px;
    }
  }
</style>
