import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves the app at /one-more/. The Worker on
// one-more.humza.website serves a separate build at /. Each workflow sets
// BASE_PATH. An unset value matches the Pages project path so `npm run build`
// stays a Pages build.
function basePath(): string {
  const fromEnv = process.env.BASE_PATH?.trim()
  const base = fromEnv && fromEnv.length > 0 ? fromEnv : '/one-more/'
  return base.endsWith('/') ? base : `${base}/`
}

export default defineConfig({
  plugins: [react()],
  base: basePath(),
})
