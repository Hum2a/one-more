import { describe, expect, it } from 'vitest'
import { FLASH_MAX_PER_SEC, allowFlash, juiceKindFromEvents, normalizeJuiceSettings, planJuice, recordFlash } from './juice'
import type { BattleEvent } from '../engine'

describe('juice', () => {
  it('maps impact events and respects reduced motion, instant speed, and the toggle', () => {
    const events: BattleEvent[] = [{ kind: 'weak', text: 'weak', amount: 10 }]
    expect(juiceKindFromEvents(events, false)).toBe('weak')
    expect(juiceKindFromEvents([{ kind: 'all-out', text: 'aoa' }], false)).toBe('all-out')
    expect(juiceKindFromEvents([{ kind: 'damage', text: 'hit' }], true)).toBe('boss')
    const settings = normalizeJuiceSettings({ intensity: 2, enabled: true })
    expect(settings.intensity).toBe(1)
    expect(planJuice('crit', { speed: '1x', settings, reducedMotion: true, bossHit: false })).toBeNull()
    const instant = planJuice('crit', { speed: 'instant', settings, reducedMotion: false, bossHit: false })
    expect(instant?.shake).toBe(false)
    expect(instant?.hitStopMs).toBe(0)
    const off = planJuice('weak', { speed: '1x', settings: { ...settings, enabled: false }, reducedMotion: false, bossHit: false })
    expect(off).toBeNull()
    const live = planJuice('weak', { speed: '1x', settings, reducedMotion: false, bossHit: false })
    expect(live?.shake).toBe(true)
    expect(live?.hitStopMs).toBeGreaterThan(0)
  })

  it('caps flash rate at 3 Hz', () => {
    let history: number[] = []
    expect(FLASH_MAX_PER_SEC).toBe(3)
    history = recordFlash(history, 0)
    history = recordFlash(history, 100)
    history = recordFlash(history, 200)
    expect(allowFlash(history, 250)).toBe(false)
    expect(allowFlash(history, 1100)).toBe(true)
  })
})
