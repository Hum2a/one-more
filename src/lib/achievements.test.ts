import { describe, expect, it } from 'vitest'
import { createBattle } from '../engine'
import { evaluateAchievements, freshAchievementTracker, startAchievementBattle } from './achievements'

const setup = () => createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime'], seed: 4 })

describe('achievement evaluation', () => {
  it('unlocks once, from battle state and events', () => {
    const battle = setup()
    battle.stats.oneMores = 5
    const first = evaluateAchievements(freshAchievementTracker(), battle, [{ kind: 'win', text: 'Victory!' }])
    expect(first.newlyUnlocked).toEqual(['five-one-mores', 'first-win', 'untouched'])
    expect(evaluateAchievements(first.tracker, battle, [{ kind: 'win', text: 'Victory!' }]).newlyUnlocked).toEqual([])
  })

  it('tracks HP damage across event batches', () => {
    const battle = setup()
    const damaged = evaluateAchievements(freshAchievementTracker(), battle, [{ kind: 'damage', text: 'Hit', targetUid: battle.party[0].uid, amount: 1 }])
    expect(evaluateAchievements(damaged.tracker, battle, [{ kind: 'win', text: 'Victory!' }]).newlyUnlocked).toEqual(['first-win'])
  })

  it('counts only new recruits in repeated snapshots', () => {
    const battle = setup()
    const started = startAchievementBattle(freshAchievementTracker(), battle)
    battle.recruited = Array.from({ length: 20 }, (_, i) => ({ shadowId: `test-${i}`, shadowName: 'Test', skillId: 'bash', ownerDefId: 'joker' }))
    const first = evaluateAchievements(started, battle, [])
    expect(first.newlyUnlocked).toEqual(['recruit-twenty'])
    expect(evaluateAchievements(first.tracker, battle, []).tracker.recruits).toBe(20)
  })
})
