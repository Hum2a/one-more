import { describe, expect, it } from 'vitest'
import { detectQuality, qualityFromQuery, resolveQuality, QUALITY_BUDGETS } from './quality'

describe('quality tiers', () => {
  it('uses conservative defaults and low device hints', () => {
    expect(detectQuality({})).toBe('medium')
    expect(detectQuality({ deviceMemory: 2, hardwareConcurrency: 8 })).toBe('low')
    expect(detectQuality({ deviceMemory: 8, hardwareConcurrency: 8 })).toBe('high')
  })
  it('lets manual choices override automatic detection', () => {
    expect(resolveQuality('high', { deviceMemory: 1 })).toBe('high')
    expect(resolveQuality('auto', { deviceMemory: 1 })).toBe('low')
    expect(qualityFromQuery('?quality=low')).toBe('low')
    expect(qualityFromQuery('?quality=invalid')).toBeNull()
  })
  it('exposes descending renderer budgets', () => {
    expect(QUALITY_BUDGETS.low.dprCap).toBeLessThan(QUALITY_BUDGETS.medium.dprCap)
    expect(QUALITY_BUDGETS.medium.dprCap).toBeLessThan(QUALITY_BUDGETS.high.dprCap)
  })
})
