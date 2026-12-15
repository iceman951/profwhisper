<script lang="ts">
  interface Props {
    variant: 'drop' | 'voice'
    class?: string
  }

  let { variant, class: className = '' }: Props = $props()
</script>

{#if variant === 'drop'}
  <!-- Minimalist Braun/Nagra-inspired open-reel tape mechanism -->
  <svg
    class="art art-drop {className}"
    viewBox="0 0 280 112"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- Continuous magnetic tape path -->
    <path
      d="M47 48 V86 C47 91, 51 95, 56 95 H224 C229 95, 233 91, 233 86 V48"
      stroke="var(--art-ink)"
      stroke-width="1.35"
      stroke-linecap="round"
    />

    <!-- Left supply reel (fuller tape pack) -->
    <circle cx="74" cy="48" r="34" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.6" />
    <circle cx="74" cy="48" r="27" fill="var(--surface-2)" stroke="var(--art-line)" stroke-width="1" />
    <circle cx="74" cy="48" r="10" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.4" />
    <line x1="74" y1="38" x2="74" y2="21" stroke="var(--art-ink)" stroke-width="1.4" stroke-linecap="round" />
    <line x1="82.7" y1="53" x2="97.4" y2="61.5" stroke="var(--art-ink)" stroke-width="1.4" stroke-linecap="round" />
    <line x1="65.3" y1="53" x2="50.6" y2="61.5" stroke="var(--art-ink)" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="74" cy="48" r="3.2" fill="var(--art-warm)" />

    <!-- Right take-up reel (lighter pack) -->
    <circle cx="206" cy="48" r="34" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.6" />
    <circle cx="206" cy="48" r="20" fill="var(--surface-2)" stroke="var(--art-line)" stroke-width="1" />
    <circle cx="206" cy="48" r="10" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.4" />
    <line x1="206" y1="38" x2="206" y2="21" stroke="var(--art-ink)" stroke-width="1.4" stroke-linecap="round" />
    <line x1="214.7" y1="53" x2="229.4" y2="61.5" stroke="var(--art-ink)" stroke-width="1.4" stroke-linecap="round" />
    <line x1="197.3" y1="53" x2="182.6" y2="61.5" stroke="var(--art-ink)" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="206" cy="48" r="3" fill="var(--art-ink)" />

    <!-- Tension rollers & pinch capstan -->
    <circle cx="52" cy="86" r="4.5" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.4" />
    <circle cx="96" cy="91" r="3.5" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.3" />
    <circle cx="184" cy="91" r="3.5" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.3" />
    <circle cx="228" cy="86" r="4.5" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.4" />

    <!-- Central magnetic head block -->
    <rect x="125" y="79" width="30" height="16" rx="2" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.4" />
    <line x1="140" y1="82" x2="140" y2="95" stroke="var(--art-warm)" stroke-width="1.5" />
    <circle cx="131" cy="85" r="1.2" fill="var(--art-ink-soft)" />
    <circle cx="149" cy="85" r="1.2" fill="var(--art-ink-soft)" />
  </svg>
{:else}
  <!-- Mathematically plotted Cardioid Polar Pattern: r(θ) = 24 * (1 + cos θ) centered at (78, 66) -->
  <svg
    class="art art-voice {className}"
    viewBox="-8 0 172 132"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- Concentric acoustic dB rings -->
    <circle cx="78" cy="66" r="48" stroke="var(--art-line)" stroke-width="1" />
    <circle cx="78" cy="66" r="36" stroke="var(--art-line)" stroke-width="0.9" stroke-dasharray="2 3" />
    <circle cx="78" cy="66" r="24" stroke="var(--art-line)" stroke-width="0.9" />
    <circle cx="78" cy="66" r="12" stroke="var(--art-line)" stroke-width="0.9" stroke-dasharray="2 3" />

    <!-- Radial angular axes (0°, 45°, 90°, 135°, 180°, ...) -->
    <line x1="78" y1="18" x2="78" y2="114" stroke="var(--art-line)" stroke-width="0.9" />
    <line x1="30" y1="66" x2="126" y2="66" stroke="var(--art-line)" stroke-width="0.9" />
    <line x1="44.1" y1="32.1" x2="111.9" y2="99.9" stroke="var(--art-line)" stroke-width="0.8" opacity="0.65" />
    <line x1="111.9" y1="32.1" x2="44.1" y2="99.9" stroke="var(--art-line)" stroke-width="0.8" opacity="0.65" />

    <!-- Exact Cardioid sensitivity curve -->
    <path
      d="M78 18 L90.2 20.4 L100.4 27.2 L107 37 L109.2 48 L107.2 58.2 L102 66 L95.2 70.6 L88.4 72 L83 71 L79.6 68.8 L78.2 66.8 L78 66 L77.8 66.8 L76.4 68.8 L73 71 L67.6 72 L60.8 70.6 L54 66 L48.8 58.2 L46.8 48 L49 37 L55.6 27.2 L65.8 20.4 Z"
      fill="var(--art-warm-soft)"
      stroke="var(--art-warm)"
      stroke-width="1.65"
      stroke-linejoin="round"
    />

    <!-- Capsule origin & on-axis 0° marker -->
    <circle cx="78" cy="66" r="2.4" fill="var(--art-ink)" />
    <circle cx="78" cy="18" r="2.5" fill="var(--dot-green)" />

    <!-- Polar angle markings -->
    <text x="78" y="11" text-anchor="middle" fill="var(--art-ink-soft)" font-size="8" font-family="ui-monospace, monospace">0°</text>
    <text x="136" y="68.5" text-anchor="start" fill="var(--art-ink-soft)" font-size="8" font-family="ui-monospace, monospace">90°</text>
    <text x="78" y="126" text-anchor="middle" fill="var(--art-ink-soft)" font-size="8" font-family="ui-monospace, monospace">180°</text>
    <text x="20" y="68.5" text-anchor="end" fill="var(--art-ink-soft)" font-size="8" font-family="ui-monospace, monospace">270°</text>
  </svg>
{/if}

<style>
  .art {
    display: block;
    user-select: none;
    pointer-events: none;
  }

  .art-drop {
    width: min(208px, 100%);
    height: auto;
    transition: transform var(--duration-medium) var(--ease-standard);
  }

  .art-voice {
    width: 120px;
    height: auto;
    flex-shrink: 0;
  }
</style>
