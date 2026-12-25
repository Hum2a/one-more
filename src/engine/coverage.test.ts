import { describe, expect, it } from 'vitest'
import { applyLoadout, compareGear, equippedItems, itemOf } from './equipment'
import { applySavedProgress, awardBattleXp, resolveLearn } from './xp'
import { createBattle } from './create'
import { PARTY, SHADOWS } from '../game/data'

describe('coverage: equipment edge cases', () => {
  it('handles undefined loadouts, missing candidates, and stat comparisons', () => {
    expect(itemOf(undefined)).toBeUndefined()
    expect(equippedItems(undefined)).toEqual([])
    expect(compareGear(undefined, 'does-not-exist')).toEqual([])
    const diff = compareGear('rebel-knife', 'heavy-pipe')
    expect(diff.some((row) => row.stat === 'st' && row.delta === 4)).toBe(true)
    const ammoDiff = compareGear('starter-pistol', 'riot-handgun')
    expect(ammoDiff.some((row) => row.stat === 'ammo' && row.delta === 2)).toBe(true)
  })

  it('applies undefined loadout as a no-op and keeps existing passives', () => {
    const state = createBattle({ party: PARTY, enemies: [SHADOWS[0]!], seed: 7 })
    const unit = state.party[0]!
    expect(applyLoadout(unit, undefined)).toBe(unit)
    unit.maxHp = 0
    unit.maxSp = 0
    applyLoadout(unit, { accessory: 'spell-ring', armour: 'metaverse-coat' })
    expect(unit.passives).toContain('spell-master')
    expect(unit.passives).toContain('counter')
    applyLoadout(unit, { accessory: 'spell-ring' })
    expect(unit.passives.filter((p) => p === 'spell-master')).toHaveLength(1)
  })
})

describe('coverage: xp and learn edge cases', () => {
  it('handles resolveLearn branches for missing pending, missing owner, bad forget id, free slot, and skip', () => {
    const state = createBattle({ party: PARTY, enemies: [SHADOWS[0]!], seed: 11 })
    const events: Parameters<typeof resolveLearn>[1] = []
    expect(resolveLearn(state, events)).toBe(false)

    state.pendingLearn = { ownerUid: 'ghost', personaId: 'none', skillId: 'agi', skillName: 'Agi' }
    expect(resolveLearn(state, events)).toBe(true)
    expect(state.pendingLearn).toBeUndefined()

    const skull = state.party[1]!
    skull.skills = ['lunge', 'zio', 'tarukaja']
    state.pendingLearn = { ownerUid: skull.uid, personaId: skull.defId, skillId: 'agi', skillName: 'Agi' }
    expect(resolveLearn(state, events, 'not-known')).toBe(false)
    expect(resolveLearn(state, events)).toBe(true)
    expect(skull.skills).toContain('agi')

    skull.skills = ['lunge', 'zio', 'tarukaja', 'cleave', 'bash', 'bufu', 'garu', 'agi']
    state.pendingLearn = { ownerUid: skull.uid, personaId: skull.defId, skillId: 'kouha', skillName: 'Kouha' }
    expect(resolveLearn(state, events)).toBe(true)
    expect(events.some((e) => e.text.includes('slip away'))).toBe(true)
  })

  it('applies saved progress and skips duplicate XP awards', () => {
    const state = createBattle({
      party: PARTY,
      enemies: [SHADOWS[0]!],
      seed: 13,
      thiefXp: { skull: { id: 'skull', level: 3, xp: 20 } },
    })
    applySavedProgress(state)
    expect(state.party[1]!.level).toBe(3)
    const events: Parameters<typeof awardBattleXp>[1] = []
    awardBattleXp(state, events)
    expect(state.xpAwarded).toBe(false)
    state.phase = 'won'
    state.enemies[0]!.fled = true
    awardBattleXp(state, events)
    expect(state.xpAwarded).toBe(true)
    awardBattleXp(state, events)
    expect(events).toHaveLength(0)
  })
})