import { describe, expect, it } from 'vitest'
import { detectQuality, qualityFromQuery, resolveQuality, QUALITY_BUDGETS, updateAutoQuality, type AutoQualityState } from './quality'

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

describe('adaptive quality hysteresis', () => {
  const slow = { frames: 40, slowFrames: 20 }
  const good = { frames: 60, slowFrames: 1 }
  it('downgrades after three sustained slow windows but never on a single spike', () => {
    const initial: AutoQualityState = { tier: 'high', slowWindows: 0, goodWindows: 0 }
    const once = updateAutoQuality(initial, 'high', slow)
    expect(once.tier).toBe('high')
    expect(updateAutoQuality(once, 'high', good).slowWindows).toBe(0)
    const twice = updateAutoQuality(once, 'high', slow)
    expect(updateAutoQuality(twice, 'high', slow).tier).toBe('medium')
  })
  it('only upgrades after eight good windows and never exceeds device ceiling', () => {
    let state: AutoQualityState = { tier: 'low', slowWindows: 0, goodWindows: 0 }
    for (let i = 0; i < 7; i++) state = updateAutoQuality(state, 'medium', good)
    expect(state.tier).toBe('low')
    state = updateAutoQuality(state, 'medium', good)
    expect(state.tier).toBe('medium')
    for (let i = 0; i < 12; i++) state = updateAutoQuality(state, 'medium', good)
    expect(state.tier).toBe('medium')
  })
  it('immediately clamps new conservative capability hints and ignores undersampled windows', () => {
    expect(detectQuality({ batteryConstrained: true, hardwareConcurrency: 16 })).toBe('low')
    expect(detectQuality({ gpuConstrained: true, deviceMemory: 16 })).toBe('low')
    const initial: AutoQualityState = { tier: 'high', slowWindows: 2, goodWindows: 0 }
    expect(updateAutoQuality(initial, 'high', { frames: 1, slowFrames: 1 }).slowWindows).toBe(0)
    expect(updateAutoQuality(initial, 'low', good).tier).toBe('low')
  })
})
