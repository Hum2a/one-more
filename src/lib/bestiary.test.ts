import { describe, expect, it } from 'vitest'
import { applyBestiary, forgetSpecies, harvestBestiary, mergeBestiary, normalizeBestiary } from './bestiary'
import type { Combatant } from '../engine'

function enemy(partial: Partial<Combatant> & { defId: string }): Combatant {
  return {
    uid: partial.uid ?? 'e0',
    defId: partial.defId,
    name: 'Shadow',
    role: 'x',
    side: 'enemy',
    maxHp: 10, hp: 10, maxSp: 10, sp: 10,
    stats: { st: 1, ma: 1, en: 1, ag: 1, lu: 1 },
    affinities: {},
    skills: [],
    accent: '#fff',
    glyph: '●',
    down: false,
    guarding: false,
    buffs: { atk: { stage: 0, turns: 0 }, def: { stage: 0, turns: 0 }, agi: { stage: 0, turns: 0 } },
    tier: 1,
    passives: [],
    ammo: 0,
    maxAmmo: 0,
    gunPower: 0,
    level: 1,
    xp: 0,
    discovered: partial.discovered ?? {},
    bonusSkills: [],
  }
}

describe('bestiary merge', () => {
  it('keeps the first discovery and ignores later contradictions', () => {
    const first = mergeBestiary({}, { slime: { fire: 'weak' } })
    const second = mergeBestiary(first, { slime: { fire: 'resist', ice: 'null' } })
    expect(second.slime).toEqual({ fire: 'weak', ice: 'null' })
  })

  it('drops invalid ids and affinities', () => {
    expect(normalizeBestiary({ nope: { fire: 'weak' }, slime: { fire: 'hot', ice: 'weak' } })).toEqual({
      slime: { ice: 'weak' },
    })
    expect(normalizeBestiary(null)).toEqual({})
  })

  it('harvests from combatants and seeds a new encounter', () => {
    const harvested = harvestBestiary([enemy({ defId: 'slime', discovered: { fire: 'weak', wind: 'neutral' } })])
    expect(harvested.slime).toEqual({ fire: 'weak', wind: 'neutral' })
    const seeded = applyBestiary([enemy({ defId: 'slime', discovered: {} })], harvested)
    expect(seeded[0].discovered.fire).toBe('weak')
    expect(seeded[0].discovered.elec).toBeUndefined()
  })

  it('forgets one species without touching others', () => {
    const book = { slime: { fire: 'weak' as const }, 'jack-frost': { ice: 'drain' as const } }
    expect(forgetSpecies(book, 'slime')['jack-frost']?.ice).toBe('drain')
    expect(forgetSpecies(book, 'slime').slime).toBeUndefined()
  })
})
