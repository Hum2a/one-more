import { describe, expect, it } from 'vitest'
import { EFFECTS, MAX_PARTICLES, allOutPhase, effectCount, effectFor, effectPoints } from './vfx'

describe('3D effects', () => {
  it('gives each element a distinct finite geometric effect with bounded quality tiers', () => {
    const shapes = new Set<string>()
    for (const effect of Object.values(EFFECTS)) {
      const points = effectPoints(effect, 0.5, false)
      expect(points.every(Number.isFinite)).toBe(true)
      expect(points.length).toBe(effectCount(effect, false) * 3)
      expect(points.length).toBeLessThanOrEqual(MAX_PARTICLES * 3)
      expect(effectPoints(effect, 0.5, true).length).toBeLessThanOrEqual(24)
      shapes.add(points.join(','))
    }
    expect(shapes.size).toBe(Object.keys(EFFECTS).length)
    expect(effectFor('unrecognised', false)).toBeUndefined()
    expect(effectFor('fire', true)).toBe(EFFECTS['all-out'])
  })
  it('sequences freeze, brawl, then finisher', () => {
    expect([0, 0.3, 0.9].map(allOutPhase)).toEqual(['freeze', 'brawl', 'finisher'])
  })
})
