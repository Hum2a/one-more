import { describe, expect, it } from 'vitest'
import { CODEX_ENTRIES, TUTORIAL_ENEMIES, TUTORIAL_SEED, searchCodex, tipForEvents, tutorialStepIndex } from './codex'
import { createBattle } from '../engine'

describe('codex and tutorial', () => {
  it('filters original entries by title, tag and body', () => {
    const hits = searchCodex('baton')
    expect(hits.some((entry) => entry.id === 'baton-pass')).toBe(true)
    expect(searchCodex('xyzzy-not-a-rule')).toEqual([])
    expect(searchCodex('').length).toBe(CODEX_ENTRIES.length)
  })

  it('maps first-seen mechanics to one tip each', () => {
    expect(tipForEvents(['weak', 'damage'])).toBe('weakness')
    expect(tipForEvents(['holdup'])).toBe('hold-up')
    expect(tipForEvents(['negotiate', 'holdup'])).toBe('negotiate')
    expect(tipForEvents(['damage'])).toBeNull()
  })

  it('uses a fixed tutorial seed and enemy list', () => {
    const a = createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: [...TUTORIAL_ENEMIES], seed: TUTORIAL_SEED, difficulty: 'easy' })
    const b = createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: [...TUTORIAL_ENEMIES], seed: TUTORIAL_SEED, difficulty: 'easy' })
    expect(a.enemies.map((enemy) => enemy.defId)).toEqual(['slime', 'jack-frost', 'mothman'])
    expect(b.battleId).toBe(a.battleId)
    expect(tutorialStepIndex([], 'player', false)).toBe(1)
    expect(tutorialStepIndex(['weak'], 'player', false)).toBe(2)
    expect(tutorialStepIndex(['one-more'], 'player', true)).toBe(3)
  })
})
