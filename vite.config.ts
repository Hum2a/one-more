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
  plugins: [react()],
  base: basePath(),
  test: {
    // Playwright specs under e2e/ run via `npm run test:e2e`, not Vitest.
    exclude: ['**/node_modules/**', 'e2e/**'],
  },
})
