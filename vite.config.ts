import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The Worker on one-more.humza.website serves the app at /. BASE_PATH can
// override the prefix; an unset value builds for the site root.
function basePath(): string {
  const fromEnv = process.env.BASE_PATH?.trim()
  const base = fromEnv && fromEnv.length > 0 ? fromEnv : '/'
  return base.endsWith('/') ? base : `${base}/`
}

export default defineConfig({
  plugins: [react(), {
    name: 'version-p5-runtime-cache',
    closeBundle() {
      const index = readFileSync('src/game/p5AssetIndex.generated.ts')
      const hash = createHash('sha256').update(index).digest('hex').slice(0, 12)
      const sw = readFileSync('dist/sw.js', 'utf8')
      writeFileSync('dist/sw.js', sw.replace('__P5_INDEX_HASH__', hash))
    },
  }],
  base: basePath(),
  test: {
    // Playwright specs under e2e/ run via `npm run test:e2e`, not Vitest.
    exclude: ['**/node_modules/**', 'e2e/**'],
    // Only `npm run test:coverage` (and CI) collects coverage; plain `npm run test` stays fast.
    // The gate covers the pure engine only. UI is out of scope (see docs/testing.md).
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts'],
      exclude: ['src/engine/**/*.test.ts', 'src/engine/test-utils.ts'],
      reporter: ['text-summary', 'text', 'json-summary', 'lcov'],
      reportsDirectory: 'coverage',
      // Ratchet: measured 99.3% lines / 98.3% statements / 95.0% branches / 98.0% functions
      // when this gate landed. Floors sit a little below so unrelated refactors do not trip
      // them, but dropping a mechanic's tests will. Raise them when coverage rises; never lower
      // them to land a change.
      thresholds: { lines: 95, statements: 95, functions: 95, branches: 90 },
    },
  },
})
