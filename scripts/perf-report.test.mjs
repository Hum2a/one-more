import { describe, expect, it } from 'vitest'
import { BUDGETS, compareToBudgets, fpsFromFrameTimes, round, summarize } from './perf-report.mjs'

describe('perf report helpers', () => {
  it('summarizes an empty sample as nulls', () => {
    expect(summarize([])).toEqual({ count: 0, min: null, max: null, mean: null, p95: null })
  })

  it('reports min, mean, max and p95 for a seeded series', () => {
    const summary = summarize([10, 20, 30, 40, 100])
    expect(summary.count).toBe(5)
    expect(summary.min).toBe(10)
    expect(summary.max).toBe(100)
    expect(summary.mean).toBe(40)
    expect(summary.p95).toBe(100)
  })

  it('derives fps from the mean frame time', () => {
    expect(fpsFromFrameTimes({ mean: 16.7 })).toBe(round(1000 / 16.7, 1))
    expect(fpsFromFrameTimes({ mean: null })).toBeNull()
  })

  it('compares measurements to the documented budgets without throwing', () => {
    const verdict = compareToBudgets({
      frameTimeP95Ms: BUDGETS.frameTimeP95Ms,
      inputToPaintP95Ms: BUDGETS.inputToPaintP95Ms + 1,
      lcpMs: null,
      cls: 0,
      firstLoadJsGzipBytes: 1024,
    })
    expect(verdict.frameTimeP95Ms).toBe(true)
    expect(verdict.inputToPaintP95Ms).toBe(false)
    expect(verdict.lcpMs).toBeNull()
    expect(verdict.cls).toBe(true)
    expect(verdict.firstLoadJsGzipBytes).toBe(true)
  })
})
