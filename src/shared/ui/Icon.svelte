<script lang="ts">
  export type IconName =
    | 'waveform'
    | 'bolt'
    | 'cpu'
    | 'check'
    | 'check-circle'
    | 'download'
    | 'upload'
    | 'file-audio'
    | 'lock'
    | 'shield-check'
    | 'alert'
    | 'copy'
    | 'clock'
    | 'refresh'
    | 'stop'
    | 'play'
    | 'chevron-down'
    | 'trash'
    | 'x'

  let {
    name,
    size = 16,
    strokeWidth = 1.8,
  }: {
    name: IconName
    size?: number
    strokeWidth?: number
  } = $props()
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={strokeWidth}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  class="icon"
>
  {#if name === 'waveform'}
    <path d="M5 10v4m4.5-8v12m5-14v16m4.5-10v4" />
  {:else if name === 'bolt'}
    <path d="M13 2 4 14h7l-1 8 10-12h-7l0-8Z" />
  {:else if name === 'cpu'}
    <rect x="6" y="6" width="12" height="12" rx="2" />
    <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" />
    <path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4" />
  {:else if name === 'check'}
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  {:else if name === 'check-circle'}
    <circle cx="12" cy="12" r="9.5" />
    <path d="m8.5 12.2 2.4 2.4 4.8-5" />
  {:else if name === 'download'}
    <path d="M12 4v11m0 0-4-4m4 4 4-4M4 17.5v1.5A1.5 1.5 0 0 0 5.5 20.5h13a1.5 1.5 0 0 0 1.5-1.5v-1.5" />
  {:else if name === 'upload'}
    <path d="M12 15V4m0 0-4 4m4-4 4 4M4 17.5v1.5A1.5 1.5 0 0 0 5.5 20.5h13a1.5 1.5 0 0 0 1.5-1.5v-1.5" />
  {:else if name === 'file-audio'}
    <path d="M14 2.5H7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5L14 2.5Z" />
    <path d="M14 2.5v5h5" />
    <path d="M9 14v2m3-4v5m3-3v2" />
  {:else if name === 'lock'}
    <rect x="4.5" y="11" width="15" height="10" rx="2" />
    <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
  {:else if name === 'shield-check'}
    <path d="M12 2.5 4.5 5.5v6c0 4.8 3.2 8.7 7.5 10 4.3-1.3 7.5-5.2 7.5-10v-6L12 2.5Z" />
    <path d="m9 12.2 2.1 2.1 4-4.3" />
  {:else if name === 'alert'}
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 7.5v5.5m0 3.2h.01" />
  {:else if name === 'copy'}
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1" />
  {:else if name === 'clock'}
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 7v5l3.5 2" />
  {:else if name === 'play'}
    <path d="M8 5.5v13l10.5-6.5L8 5.5Z" />
  {:else if name === 'stop'}
    <rect x="6" y="6" width="12" height="12" rx="2" />
  {:else if name === 'refresh'}
    <path d="M20 11a8 8 0 0 0-14.5-3.2M4 4v4.5h4.5" />
    <path d="M4 13a8 8 0 0 0 14.5 3.2M20 20v-4.5h-4.5" />
  {:else if name === 'chevron-down'}
    <path d="m6 9 6 6 6-6" />
  {:else if name === 'trash'}
    <path d="M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M10 11v6m4-6v6" />
  {:else if name === 'x'}
    <path d="M18 6 6 18M6 6l12 12" />
  {/if}
</svg>

<style>
  .icon {
    flex-shrink: 0;
    display: inline-block;
    vertical-align: middle;
  }
</style>
