import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// The library drags in its own 27 MB copy of the runtime, which nothing loads: see tools/ort.mjs.
const oneRuntime = { name: 'one-runtime', generateBundle(_: unknown, b: Record<string, unknown>) { for (const f of Object.keys(b)) if (/ort-wasm.*\.wasm$/.test(f)) delete b[f] } }

export default defineConfig({
  plugins: [react(), oneRuntime],
  worker: { format: 'es', plugins: () => [oneRuntime] },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
  build: { chunkSizeWarningLimit: 1500 },
})
