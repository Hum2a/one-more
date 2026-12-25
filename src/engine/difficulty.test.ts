import { describe, expect, it } from 'vitest'
import { createBattle } from './create'

describe('difficulty presets', () => {
  it('scales the same encounter while keeping its chosen preset in state and id', () => {
    const levels = ['story', 'easy', 'normal', 'hard', 'merciless'] as const
    const states = levels.map((difficulty) => createBattle({
      partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['satan'], difficulty, seed: 42,
    }))
    const hp = states.map((state) => state.enemies[0].maxHp)
    expect(hp).toEqual(hp.toSorted((a, b) => a - b))
    expect(new Set(states.map((state) => state.battleId)).size).toBe(5)
    expect(states.map((state) => state.difficulty)).toEqual(levels)
  })
})

import { applyAction } from './actions'
import { canGuard, canUseItem, normalizeDifficultyRules, rewardMultiplier } from './difficulty'
import { afterAction, escapeChance, startRound } from './turn'
import { serialize, deserialize } from './serialize'

describe('custom rules', () => {
  const setup = { partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime'], seed: 42 }
  it('normalizes, snapshots, serializes and distinguishes explicit custom rules', () => {
    const rules = normalizeDifficultyRules({ enemyScale: 20, aggression: -1, healingLimit: 2.9, escape: 'disabled', modifiers: ['no-guard', 'no-guard', 'bogus', 'no-items'] })!
    expect(rules).toEqual({ enemyScale: 2, aggression: 0, healingLimit: 2, escape: 'disabled', modifiers: ['no-items', 'no-guard'] })
    const standard = createBattle(setup)
    const custom = createBattle({ ...setup, difficultyRules: rules })
    expect(custom.enemies[0].maxHp).toBe(standard.enemies[0].maxHp * 2)
    expect(custom.battleId).not.toBe(standard.battleId)
    expect(deserialize(serialize(custom)).difficultyRules).toEqual(rules)
    expect(canUseItem(custom)).toBe(false)
    expect(canGuard(custom)).toBe(false)
    expect(escapeChance(custom)).toBe(0)
    expect(rewardMultiplier(rules)).toBeCloseTo(1.25 * 1.15)
  })
  it('rejects illicit guard/items without consuming a turn', () => {
    const state = createBattle({ ...setup, difficultyRules: { modifiers: ['no-guard', 'no-items'] } })
    state.phase = 'player'
    state.activeUid = state.party[0].uid
    expect(applyAction(state, { type: 'guard' }).state).toEqual(state)
    expect(applyAction(state, { type: 'item', itemId: 'medicine', targetUid: state.party[0].uid }).state).toEqual(state)
  })
  it('enforces the healing cap without blocking reloads', () => {
    const state = createBattle({ ...setup, difficultyRules: { modifiers: [], healingLimit: 0 } })
    expect(canUseItem(state, true)).toBe(false)
    expect(canUseItem(state, false)).toBe(true)
  })
  it('grants at most one desperation action per enemy each round', () => {
    const state = createBattle({ ...setup, difficultyRules: { modifiers: ['desperation'] } })
    const enemy = state.enemies[0]
    enemy.hp = Math.floor(enemy.maxHp / 2)
    state.activeUid = enemy.uid
    state.phase = 'enemy'
    const queueIndex = state.queueIndex
    afterAction(state, [], enemy, false)
    expect(state.queueIndex).toBe(queueIndex)
    expect(state.desperationUids).toEqual([enemy.uid])
    afterAction(state, [], enemy, false)
    expect(state.queueIndex).not.toBe(queueIndex)
    startRound(state, [])
    expect(state.desperationUids).toEqual([])
  })
})
