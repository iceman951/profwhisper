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
    | 'pause'
    | 'volume'
    | 'volume-off'
    | 'mic'
    | 'chevron-down'
    | 'tag'
    | 'globe'
    | 'trash'
    | 'uninstall'
    | 'github'
    | 'external-link'
    | 'trophy'
    | 'heart'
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
  {:else if name === 'pause'}
    <rect x="6.5" y="5" width="3.5" height="14" rx="1" />
    <rect x="14" y="5" width="3.5" height="14" rx="1" />
  {:else if name === 'volume'}
    <path d="M11 5 6 9H3v6h3l5 4V5Z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M18.5 5.5a9 9 0 0 1 0 13" />
  {:else if name === 'volume-off'}
    <path d="M11 5 6 9H3v6h3l5 4V5Z" />
    <path d="m16 9.5 5 5m0-5-5 5" />
  {:else if name === 'mic'}
    <rect x="9" y="2.5" width="6" height="11.5" rx="3" />
    <path d="M5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4.5M8.5 21.5h7" />
  {:else if name === 'stop'}
    <rect x="6" y="6" width="12" height="12" rx="2" />
  {:else if name === 'refresh'}
    <path d="M20 11a8 8 0 0 0-14.5-3.2M4 4v4.5h4.5" />
    <path d="M4 13a8 8 0 0 0 14.5 3.2M20 20v-4.5h-4.5" />
  {:else if name === 'chevron-down'}
    <path d="m6 9 6 6 6-6" />
  {:else if name === 'tag'}
    <path d="M12.6 3H5a2 2 0 0 0-2 2v7.6a2 2 0 0 0 .6 1.4l6.4 6.4a2 2 0 0 0 2.8 0l7.6-7.6a2 2 0 0 0 0-2.8L14 3.6a2 2 0 0 0-1.4-.6Z" />
    <circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
  {:else if name === 'globe'}
    <circle cx="12" cy="12" r="9.5" />
    <path d="M2.5 12h19M12 2.5a14.5 14.5 0 0 1 0 19M12 2.5a14.5 14.5 0 0 0 0 19" />
  {:else if name === 'trash'}
    <path d="M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M10 11v6m4-6v6" />
  {:else if name === 'uninstall'}
    <path d="M20.5 10.5V8a2 2 0 0 0-1-1.73l-6.5-3.75a2 2 0 0 0-2 0L4.5 6.27A2 2 0 0 0 3.5 8v8a2 2 0 0 0 1 1.73l6.5 3.75a2 2 0 0 0 2 0l1.5-.87" />
    <path d="M3.8 7 12 11.7 20.2 7M12 21.7V11.7" />
    <path d="m16 15 5 5m0-5-5 5" />
  {:else if name === 'github'}
    <path
      fill="currentColor"
      stroke="none"
      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
    />
  {:else if name === 'external-link'}
    <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  {:else if name === 'trophy'}
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6m12 5h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16m-10-7.34V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22m7-7.34V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  {:else if name === 'heart'}
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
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
