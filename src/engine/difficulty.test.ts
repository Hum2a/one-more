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
