import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { clearChunkReloadGuard } from './lib/chunkReload'
import { recordError } from './lib/telemetry'
import './styles.css'

try {
  clearChunkReloadGuard(sessionStorage)
} catch {
  // Private mode can throw when storage is read. The reload guard already no-ops then.
}

window.addEventListener('error', (event) => {
  recordError(event.error ?? event.message)
})
window.addEventListener('unhandledrejection', (event) => {
  recordError(event.reason)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

if (import.meta.env.DEV) {
  void import('./lib/perfOverlay').then((mod) => mod.mountPerfOverlay())
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined)
  })
}
