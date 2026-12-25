import { describe, expect, it } from 'vitest'
import type { BattleEvent } from '../engine'
import { animFromEvents, presentationLeadMs } from './battleFx'

const kinds: BattleEvent['kind'][] = [
  'damage', 'heal', 'miss', 'weak', 'crit', 'resist', 'null', 'drain', 'repel', 'down',
  'one-more', 'baton', 'holdup', 'all-out', 'buff', 'status', 'guard', 'item', 'info',
  'win', 'lose', 'technical', 'negotiate', 'charge', 'summon', 'switch', 'escape',
  'instant', 'barrier', 'counter', 'gun', 'telegraph', 'level-up', 'learn',
]

describe('action relative presentation', () => {
  it.each(kinds)('%s has deterministic lead and reduced-motion behaviour', (kind) => {
    const events: BattleEvent[] = [{ kind, actorUid: 'actor', targetUid: 'target', text: 'event' }]
    const motion = animFromEvents(events, () => 1)
    expect(presentationLeadMs(events, false)).toBe(motion ? 90 : 0)
    expect(presentationLeadMs(events, true)).toBe(0)
  })
  it('does not delay a text-only event without an actor', () => {
    expect(presentationLeadMs([{ kind: 'damage', text: 'event' }], false)).toBe(0)
  })
})
