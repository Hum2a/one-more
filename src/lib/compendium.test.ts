import { describe, expect, it } from 'vitest'
import { COMPENDIUM_IDS, compendiumCompletion, compendiumEntry, normalizeCompendium, recallCost } from './compendium'

describe('compendium registry', () => {
  it('keeps only unique entries backed by validated Persona data', () => {
    expect(normalizeCompendium(['slime', 'slime', 'missing', 7, 'arsene'])).toEqual(['slime', 'arsene'])
  })

  it('counts owned entries once and exposes stock and recruitment source', () => {
    expect(compendiumCompletion(['slime', 'slime', 'missing'])).toEqual({ owned: 2, total: COMPENDIUM_IDS.length })
    expect(compendiumEntry('slime', ['slime'], [])).toMatchObject({ owned: true, inStock: false, source: 'Negotiation' })
    expect(compendiumEntry('celestine', ['celestine'], [])).toMatchObject({ owned: true, source: 'Negotiation' })
    expect(compendiumEntry('arsene', [], ['arsene'])).toMatchObject({ owned: true, inStock: true, source: 'Initial stock' })
    expect(compendiumEntry('unknown', [], [])).toBeNull()
  })

  it('derives a stable fee from validated Persona data', () => {
    expect(recallCost('slime')).toBe(1200)
    expect(recallCost('unknown')).toBeNull()
  })
})

describe('arcana and stock rules', () => {
  it('assigns every registered Persona a recognized arcana and excludes bosses', () => {
    expect(COMPENDIUM_IDS.every((id) => !!compendiumEntry(id, [], [])?.arcana)).toBe(true)
    expect(COMPENDIUM_IDS).not.toContain('satan')
  })
})
