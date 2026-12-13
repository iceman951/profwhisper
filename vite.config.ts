import { readFileSync } from 'node:fs'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, type Plugin } from 'vite'

// Same isolation headers as public/_headers, so dev behaves like production.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

/**
 * onnxruntime-web references its ~27 MB .wasm file, so Vite copies it into dist/.
 * Cloudflare Pages rejects files over 25 MB, and transformers.js loads the runtime from
 * jsDelivr (then caches it) anyway, so drop the copy from the build output.
 */
function dropOnnxWasm(): Plugin {
  return {
    name: 'drop-onnx-wasm',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const file of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(file)) delete bundle[file]
    },
  }
}

// Shown next to the name in the top bar; bump "version" in package.json to change it.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte(), dropOnnxWasm()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: { $shared: '/src/shared', $features: '/src/features' },
  },
  worker: { format: 'es', plugins: () => [dropOnnxWasm()] },
  // transformers.js ships its own pre-bundled build; letting Vite re-bundle it breaks the ONNX runtime loader.
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
})
