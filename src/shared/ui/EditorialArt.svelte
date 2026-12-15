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
  <!-- Minimalist Braun-inspired studio condenser desktop microphone with acoustic arcs -->
  <svg
    class="art art-voice {className}"
    viewBox="0 0 132 112"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- Symmetrical acoustic reception arcs -->
    <path d="M24 13 A23 23 0 0 0 24 45" stroke="var(--art-line)" stroke-width="1.35" stroke-linecap="round" />
    <path d="M34 19 A14 14 0 0 0 34 39" stroke="var(--art-warm)" stroke-width="1.5" stroke-linecap="round" opacity="0.88" />
    <path d="M98 19 A14 14 0 0 1 98 39" stroke="var(--art-warm)" stroke-width="1.5" stroke-linecap="round" opacity="0.88" />
    <path d="M108 13 A23 23 0 0 1 108 45" stroke="var(--art-line)" stroke-width="1.35" stroke-linecap="round" />

    <!-- Studio condenser capsule -->
    <rect x="50" y="14" width="32" height="52" rx="16" fill="var(--surface)" />
    <path d="M50 39 V30 A16 16 0 0 1 82 30 V39 Z" fill="var(--surface-2)" />
    <line x1="57" y1="22" x2="75" y2="22" stroke="var(--art-ink)" stroke-width="1.3" stroke-linecap="round" />
    <line x1="54.5" y1="27.5" x2="77.5" y2="27.5" stroke="var(--art-ink)" stroke-width="1.3" stroke-linecap="round" />
    <line x1="54.5" y1="33" x2="77.5" y2="33" stroke="var(--art-ink)" stroke-width="1.3" stroke-linecap="round" />
    <line x1="50" y1="39" x2="82" y2="39" stroke="var(--art-ink)" stroke-width="1.4" />
    <circle cx="66" cy="51" r="2.8" fill="var(--art-warm)" />
    <line x1="62" y1="58" x2="70" y2="58" stroke="var(--art-line)" stroke-width="1.3" stroke-linecap="round" />
    <rect x="50" y="14" width="32" height="52" rx="16" stroke="var(--art-ink)" stroke-width="1.6" />

    <!-- Suspension yoke & thumbscrew pivots -->
    <line x1="42" y1="45" x2="50" y2="45" stroke="var(--art-ink)" stroke-width="1.5" />
    <line x1="82" y1="45" x2="90" y2="45" stroke="var(--art-ink)" stroke-width="1.5" />
    <path d="M42 45 V50 A24 24 0 0 0 90 50 V45" stroke="var(--art-ink)" stroke-width="1.6" stroke-linecap="round" />
    <circle cx="42" cy="45" r="3.2" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.4" />
    <circle cx="90" cy="45" r="3.2" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.4" />

    <!-- Stand stem & architectural desk base -->
    <line x1="66" y1="74" x2="66" y2="91.5" stroke="var(--art-ink)" stroke-width="1.8" />
    <rect x="61.5" y="72.5" width="9" height="4.5" rx="1.5" fill="var(--surface)" stroke="var(--art-ink)" stroke-width="1.3" />
    <path d="M40 96 C40 93.2, 42.2 91.5, 45 91.5 H87 C89.8 91.5, 92 93.2, 92 96 V98.5 H40 Z" fill="var(--surface-2)" stroke="var(--art-ink)" stroke-width="1.5" stroke-linejoin="round" />
    <line x1="32" y1="98.5" x2="100" y2="98.5" stroke="var(--art-line)" stroke-width="1" stroke-linecap="round" />
  </svg>
{/if}

<style>
  .art {
    display: block;
    user-select: none;
    pointer-events: none;
  }

  .art-drop {
    width: min(176px, 100%);
    height: auto;
    transition: transform var(--duration-medium) var(--ease-standard);
  }

  .art-voice {
    width: 96px;
    height: auto;
    flex-shrink: 0;
  }
</style>
