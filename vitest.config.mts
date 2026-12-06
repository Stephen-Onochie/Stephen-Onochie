import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// The quick-add parser reads the device clock; pin it so tests match the
// site's Eastern day wherever they run.
process.env.TZ = 'America/New_York'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  test: { include: ['lib/**/*.test.ts'], environment: 'node' },
})
