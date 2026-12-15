/**
 * Pure helpers for the performance report. The browser harness and the
 * unit tests share this so the JSON shape stays stable.
 */

export const REPORT_SCHEMA_VERSION = 1

/** Product budgets. The harness records numbers; it does not fail on them. */
export const BUDGETS = {
  /** Mid-range phone, 2D battle. 60 fps means a p95 frame at or under this. */
  frameTimeP95Ms: 16.7,
  /** Pointer down to the following paint. */
  inputToPaintP95Ms: 100,
  /** Largest Contentful Paint, lab navigation of the scripted battle. */
  lcpMs: 2500,
  /** Cumulative Layout Shift. */
  cls: 0.1,
  /** Gzipped production JS (keyless build). First-load size budget. */
  firstLoadJsGzipBytes: 200 * 1024,
}

export function round(value, digits = 1) {
  if (value == null || Number.isNaN(value)) return null
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export function summarize(samples) {
  const values = samples.filter((n) => Number.isFinite(n)).slice().sort((a, b) => a - b)
  if (values.length === 0) {
    return { count: 0, min: null, max: null, mean: null, p95: null }
  }
  const sum = values.reduce((total, value) => total + value, 0)
  const p95Index = Math.min(values.length - 1, Math.max(0, Math.ceil(values.length * 0.95) - 1))
  return {
    count: values.length,
    min: round(values[0]),
    max: round(values[values.length - 1]),
    mean: round(sum / values.length),
    p95: round(values[p95Index]),
  }
}

export function fpsFromFrameTimes(frameTimeMs) {
  if (!frameTimeMs?.mean) return null
  return round(1000 / frameTimeMs.mean, 1)
}

/**
 * @param {object} measured
 * @returns {Record<string, boolean | null>}
 */
export function compareToBudgets(measured) {
  const under = (value, limit) => (value == null ? null : value <= limit)
  return {
    frameTimeP95Ms: under(measured.frameTimeP95Ms, BUDGETS.frameTimeP95Ms),
    inputToPaintP95Ms: under(measured.inputToPaintP95Ms, BUDGETS.inputToPaintP95Ms),
    lcpMs: under(measured.lcpMs, BUDGETS.lcpMs),
    cls: under(measured.cls, BUDGETS.cls),
    firstLoadJsGzipBytes: under(measured.firstLoadJsGzipBytes, BUDGETS.firstLoadJsGzipBytes),
  }
}
