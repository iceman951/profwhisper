<script lang="ts">
  interface Props {
    variant: 'hero' | 'drop'
    class?: string
  }

  let { variant, class: className = '' }: Props = $props()
</script>

{#if variant === 'hero'}
  <svg
    class="art art-hero {className}"
    viewBox="0 0 280 180"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- Studio ambient arc -->
    <path
      d="M84 44 C108 26, 136 28, 154 44"
      stroke="var(--border-strong)"
      stroke-width="1.2"
      stroke-linecap="round"
      stroke-dasharray="3 4"
    />

    <!-- Minimalist condenser microphone on left -->
    <g>
      <!-- Mic capsule -->
      <rect
        x="42"
        y="46"
        width="32"
        height="54"
        rx="16"
        fill="var(--surface)"
        stroke="var(--text)"
        stroke-width="2"
      />
      <!-- Capsule acoustic grille lines -->
      <line x1="49" y1="62" x2="67" y2="62" stroke="var(--border-strong)" stroke-width="1.5" stroke-linecap="round" />
      <line x1="49" y1="69" x2="67" y2="69" stroke="var(--border-strong)" stroke-width="1.5" stroke-linecap="round" />
      <line x1="49" y1="76" x2="67" y2="76" stroke="var(--border-strong)" stroke-width="1.5" stroke-linecap="round" />

      <!-- Studio emerald live indicator dot -->
      <circle cx="58" cy="54" r="2.6" fill="var(--dot-green)" />

      <!-- U-shaped mount & desk stand -->
      <path
        d="M33 82 V88 C33 102, 44 113, 58 113 C72 113, 83 102, 83 88 V82"
        stroke="var(--text)"
        stroke-width="2"
        stroke-linecap="round"
      />
      <line x1="58" y1="113" x2="58" y2="132" stroke="var(--text)" stroke-width="2" stroke-linecap="round" />
      <line x1="42" y1="132" x2="74" y2="132" stroke="var(--text)" stroke-width="2.2" stroke-linecap="round" />
    </g>

    <!-- Smooth waveform ribbons flowing from mic to transcript lines -->
    <g>
      <path
        d="M94 86 C110 86, 114 64, 128 64 C142 64, 146 106, 160 106 C174 106, 178 78, 190 78"
        stroke="var(--text)"
        stroke-width="2"
        stroke-linecap="round"
      />
      <path
        d="M96 92 C112 92, 118 76, 132 76 C146 76, 150 96, 164 96 C176 96, 180 86, 190 86"
        stroke="var(--muted)"
        stroke-width="1.5"
        stroke-linecap="round"
      />
      <path
        d="M98 98 C114 98, 122 86, 136 86 C148 86, 154 90, 168 90"
        stroke="var(--border-strong)"
        stroke-width="1.25"
        stroke-linecap="round"
      />
    </g>

    <!-- Structured transcript bars on right -->
    <g>
      <rect x="200" y="54" width="54" height="68" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.4" />
      <rect x="210" y="67" width="34" height="5" rx="2.5" fill="var(--text)" />
      <rect x="210" y="79" width="26" height="5" rx="2.5" fill="var(--text-2)" />
      <rect x="210" y="91" width="30" height="5" rx="2.5" fill="var(--muted)" opacity="0.65" />
      <rect x="210" y="103" width="18" height="5" rx="2.5" fill="var(--dot-green)" opacity="0.85" />
    </g>
  </svg>
{:else}
  <svg
    class="art art-drop {className}"
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- Soft elevated studio tray -->
    <rect
      x="14"
      y="20"
      width="92"
      height="80"
      rx="20"
      fill="var(--surface)"
      stroke="var(--border-strong)"
      stroke-width="1.6"
    />
    <!-- Subtle inner slot -->
    <rect
      x="26"
      y="72"
      width="68"
      height="14"
      rx="7"
      fill="var(--surface-2)"
      stroke="var(--border)"
      stroke-width="1.2"
    />
    <!-- Tiny green local-ready indicator -->
    <circle cx="88" cy="34" r="3" fill="var(--dot-green)" />

    <!-- Hovering audio disc + waveform ribbon -->
    <circle
      cx="60"
      cy="51"
      r="20"
      fill="var(--surface-2)"
      stroke="var(--text)"
      stroke-width="1.8"
    />
    <path
      d="M46 51 C50 51, 51 43, 55 43 C59 43, 60 59, 64 59 C68 59, 69 51, 74 51"
      stroke="var(--text)"
      stroke-width="2"
      stroke-linecap="round"
    />
  </svg>
{/if}

<style>
  .art {
    display: block;
    user-select: none;
    pointer-events: none;
  }

  .art-hero {
    width: 100%;
    height: auto;
  }

  .art-drop {
    width: 80px;
    height: 80px;
  }
</style>
