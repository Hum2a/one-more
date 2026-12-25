import { describe, expect, it } from 'vitest'
import { awardBond, bondFollowUp, bondRank, bondRanks, normalizeBonds, perkValues, validateBonds } from './bonds'
import { BOND_THRESHOLDS } from '../game/bond-data'

describe('bond rank rules', () => {
  it('validates thresholds, perks and text cards', () => expect(validateBonds()).toEqual([]))
  it('normalizes invalid imported XP safely and derives rank from XP', () => {
    expect(normalizeBonds({ joker: 1000, mona: 12.5, unknown: 30, skull: -2, fox: NaN, queen: Infinity })).toEqual({ joker: 880, mona: 12 })
    expect(bondRanks({ joker: 880, mona: 12 })).toEqual({ joker: 10, mona: 0 })
    for (let i = 0; i < BOND_THRESHOLDS.length; i++) expect(bondRank(BOND_THRESHOLDS[i])).toBe(i)
  })
  it('emits one original card per attained rank without duplicating party entries', () => {
    const prior = { joker: 15 }
    const result = awardBond(prior, ['joker', 'joker', 'mona', 'invalid'], 'palace')
    expect(result.bonds).toEqual({ joker: 45, mona: 30 })
    expect(result.events.map((event) => [event.thiefId, event.rank])).toEqual([['joker', 1], ['mona', 1]])
    expect(prior).toEqual({ joker: 15 })
    expect(awardBond({ joker: 880 }, ['joker'], 'palace').events).toEqual([])
  })
  it('exposes deterministic incremental perks and explicit roll boundary', () => {
    expect(perkValues(0)).toMatchObject({ batonMultiplier: 1, followUpChance: 0, guardMultiplier: 1, openingSp: 0, extraWildcardSlots: 0, labels: [] })
    expect(perkValues(10)).toMatchObject({ batonMultiplier: 1.05, followUpChance: 0.1, guardMultiplier: 0.9, openingSp: 2, extraWildcardSlots: 1 })
    expect(bondFollowUp(2, 0)).toBe(false)
    expect(bondFollowUp(3, 0.099)).toBe(true)
    expect(bondFollowUp(3, 0.1)).toBe(false)
  })
})
