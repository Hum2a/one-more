import { describe, expect, it } from 'vitest'
import { animFromEvents } from './battleFx'
import { shotForEvent } from '../scene3d/cinematics'
import type { BattleEvent } from '../engine'

describe('Showtime presentation bridge', () => {
  it('preserves the pair independently of damage targets and selects the dedicated cinematic shot', () => {
    const events: BattleEvent[] = [
      { kind: 'showtime', text: 'Duo!', actorUid: 'p0', participantUids: ['p0', 'p1'] },
      { kind: 'damage', text: 'Hit', actorUid: 'p0', targetUid: 'e0', participantUids: ['p0', 'p1'], amount: 20 },
      { kind: 'damage', text: 'Hit', actorUid: 'p0', targetUid: 'e1', participantUids: ['p0', 'p1'], amount: 20 },
    ]
    const anim = animFromEvents(events, () => 7)
    expect(anim).toMatchObject({ kind: 'showtime', impact: 'showtime', key: 7, actorUid: 'p0', participantUids: ['p0', 'p1'], targetUids: ['e0', 'e1'] })
    expect(shotForEvent(anim?.impact)).toBe('duo')
  })
})
