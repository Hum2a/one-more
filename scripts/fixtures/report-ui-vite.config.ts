import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Separate optimizer cache: Vitest runs the existing geometry dev-server suite
// concurrently, and sharing Vite's cache can leave browser imports outdated.
export default defineConfig({
  plugins: [react()],
  cacheDir: 'node_modules/.vite-report-ui-fixture',
  optimizeDeps: { include: ['react', 'react-dom/client', 'react/jsx-dev-runtime'] },
})
