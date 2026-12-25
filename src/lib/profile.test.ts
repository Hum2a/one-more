import { describe, expect, it } from 'vitest'
import { createBattle, applyAction } from '../engine'
import { beginProfileBattle, consumeProfile, freshProfile, normalizeProfile } from './profile'
import { exportSave, freshDocument, importSave, withLiveState } from './save'

describe('offline profile', () => {
  it('records an actual deterministic win and persists its achievements with the save', () => {
    const battle = createBattle({ partyIds: ['joker','skull','panther','mona'], enemyIds: ['slime'], seed: 4 })
    const previous = beginProfileBattle(freshProfile(), battle)
    battle.enemies[0].hp = 1
    battle.enemies[0].down = true
    battle.phase = 'holdup'
    const result = applyAction(battle, { type: 'all-out' })
    expect(result.state.phase).toBe('won')
    const next = consumeProfile(previous, result.state, result.events, 'quick')
    expect(next.profile.wins).toBe(1)
    expect(next.newlyUnlocked).toContain('first-win')
    expect(next.newlyUnlocked).toContain('untouched')
    expect(consumeProfile(next.profile, result.state, result.events, 'quick').profile.wins).toBe(1)
    const doc = freshDocument()
    const stored = withLiveState(doc, { ...doc.progress, profile: next.profile }, doc.settings)
    const roundTrip = importSave(exportSave(stored)).progress.profile
    expect(roundTrip?.wins).toBe(1)
    expect(roundTrip?.tracker.unlocked).toContain('untouched')
  })
  it('rejects unknown and locked cosmetics on imported saves', () => {
    expect(normalizeProfile({ title: 'untouched', backdrop: 'title', tracker: { unlocked: ['bogus'] } })).not.toHaveProperty('title')
    expect(normalizeProfile({ title: 'untouched', backdrop: 'title', tracker: { unlocked: ['bogus'] } })).not.toHaveProperty('backdrop')
    const allowed = normalizeProfile({ title: 'untouched', backdrop: 'title', tracker: { unlocked: ['untouched'] } })
    expect(allowed.title).toBe('untouched')
    expect(allowed.backdrop).toBe('title')
  })
})
