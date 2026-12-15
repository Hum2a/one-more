/**
 * Dev-only HUD. `main.tsx` loads this module only when `import.meta.env.DEV`
 * is true, so the production bundle does not include it.
 *
 * The marker `one-more-perf-overlay` is how the production build check
 * confirms the module was stripped.
 */

const MARKER = 'one-more-perf-overlay'

interface Sample {
  fps: number
  frameMs: number
  longTasks: number
  longTaskMs: number
  heapMb: number | null
  inputMs: number | null
}

function heapMb(): number | null {
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
  if (!memory) return null
  return memory.usedJSHeapSize / (1024 * 1024)
}

export function mountPerfOverlay(): void {
  if (document.getElementById(MARKER)) return

  const style = document.createElement('style')
  style.textContent = `
    #${MARKER} {
      position: fixed;
      left: 8px;
      bottom: 8px;
      z-index: 80;
      margin: 0;
      padding: 6px 8px;
      max-width: 220px;
      font: 11px/1.35 ui-monospace, monospace;
      color: #f4f1ea;
      background: rgba(12, 8, 10, 0.82);
      border: 1px solid rgba(230, 0, 18, 0.85);
      pointer-events: none;
      white-space: pre;
    }
  `
  document.head.append(style)

  const panel = document.createElement('pre')
  panel.id = MARKER
  panel.setAttribute('aria-hidden', 'true')
  document.body.append(panel)

  let frames = 0
  let windowStart = performance.now()
  let last = windowStart
  let latestFrame = 0
  let longTasks = 0
  let longTaskMs = 0
  let inputMs: number | null = null

  try {
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        longTasks += 1
        longTaskMs += entry.duration
      }
    })
    observer.observe({ type: 'longtask', buffered: true })
  } catch {
    /* Long Task API is Chromium-only. */
  }

  const onPointer = () => {
    const started = performance.now()
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        inputMs = performance.now() - started
      })
    })
  }
  window.addEventListener('pointerdown', onPointer, true)

  const paint = (now: number) => {
    frames += 1
    latestFrame = now - last
    last = now
    if (now - windowStart >= 500) {
      const elapsed = (now - windowStart) / 1000
      const sample: Sample = {
        fps: frames / elapsed,
        frameMs: latestFrame,
        longTasks,
        longTaskMs,
        heapMb: heapMb(),
        inputMs,
      }
      panel.textContent = [
        'PERF  dev only',
        `fps ${sample.fps.toFixed(0)}   frame ${sample.frameMs.toFixed(1)} ms`,
        `long tasks ${sample.longTasks}  ${sample.longTaskMs.toFixed(0)} ms`,
        `heap ${sample.heapMb == null ? 'n/a' : `${sample.heapMb.toFixed(1)} MB`}`,
        `input→paint ${sample.inputMs == null ? '—' : `${sample.inputMs.toFixed(0)} ms`}`,
      ].join('\n')
      frames = 0
      windowStart = now
    }
    requestAnimationFrame(paint)
  }
  requestAnimationFrame(paint)
}
