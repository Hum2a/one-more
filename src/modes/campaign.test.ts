import { describe, expect, it } from 'vitest'
import { advancePalaceRun, createPalaceRun, currentPalaceNode } from './campaign'

describe('first Palace run data', () => {
  it('draws the same five-floor plan from the same seed', () => {
    expect(createPalaceRun(42)).toEqual(createPalaceRun(42))
    expect(createPalaceRun(42).floors).toHaveLength(5)
    expect(createPalaceRun(42).floors).not.toEqual(createPalaceRun(43).floors)
  })

  it('can resume a serialized run and reach the boss', () => {
    let run = createPalaceRun(42)
    while (run.phase === 'active') {
      const node = currentPalaceNode(run)!
      run = advancePalaceRun(JSON.parse(JSON.stringify(run)), { won: true, carry: { joker: { hp: 50, sp: 20 } } })
      if (node.kind === 'treasure') expect(run.items[node.itemId]).toBeGreaterThan(0)
    }
    expect(run.phase).toBe('won')
    expect(run.carry.joker).toEqual({ hp: 50, sp: 20 })
  })

  it('ends a run on battle loss', () => {
    expect(advancePalaceRun(createPalaceRun(1), { won: false }).phase).toBe('lost')
  })
})
