import { describe, expect, it } from 'vitest'
import { COMPENDIUM_IDS, compendiumCompletion, compendiumEntry, normalizeCompendium, recallCost } from './compendium'

describe('compendium registry', () => {
  it('keeps only unique entries backed by validated Persona data', () => {
    expect(normalizeCompendium(['slime', 'slime', 'missing', 7, 'arsene'])).toEqual(['slime', 'arsene'])
  })

  it('counts owned entries once and exposes stock and recruitment source', () => {
    expect(compendiumCompletion(['slime', 'slime', 'missing'])).toEqual({ owned: 1, total: COMPENDIUM_IDS.length })
    expect(compendiumEntry('slime', ['slime'], [])).toMatchObject({ owned: true, inStock: false, source: 'Negotiation' })
    expect(compendiumEntry('unknown', [], [])).toBeNull()
  })

  it('derives a stable fee from validated Persona data', () => {
    expect(recallCost('slime')).toBe(1400)
    expect(recallCost('unknown')).toBeNull()
  })
})
