import { defineConfig } from 'playwright/test'

/**
 * Desktop 10 e2e. Always run against the keyless empty-frame build
 * (`npm run test:e2e` builds with --allow-missing first), so committed
 * snapshot baselines contain no licensed art — only neutral frames.
 * Never regenerate snapshots from a build that pulled licensed art.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: {
    // 0.10: baselines are generated on a dev machine and CI renders with
    // different system fonts (~7% of pixels shift). Still catches a
    // broken column/grid, which moves far more than that.
    toHaveScreenshot: { maxDiffPixelRatio: 0.1, animations: 'disabled' },
  },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    reducedMotion: 'reduce',
    colorScheme: 'dark',
  },
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort --host 127.0.0.1 --bypass-lock',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: 'tablet', use: { viewport: { width: 1024, height: 768 } } },
    { name: 'desktop', use: { viewport: { width: 1366, height: 768 } } },
    { name: 'desktop-large', use: { viewport: { width: 1920, height: 1080 } } },
    { name: 'ultrawide', use: { viewport: { width: 3440, height: 1440 } } },
  ],
})
