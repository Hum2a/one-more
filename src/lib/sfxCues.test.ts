import { describe, expect, it } from 'vitest'
import type { BattleEvent } from '../engine'
import { BATTLE_EVENT_KINDS, EVENT_CUES, cueCooldownMs, cuesForEvents, primaryCueForEvents } from './sfxCues'

describe('sfx cue table', () => {
  it('defines a cue or an explicit silent entry for every engine event kind', () => {
    expect(BATTLE_EVENT_KINDS).toHaveLength(32)
    for (const kind of BATTLE_EVENT_KINDS) {
      expect(EVENT_CUES[kind], kind).toBeTruthy()
      expect(EVENT_CUES[kind].cue === 'silent' || EVENT_CUES[kind].cue.startsWith('sfx.')).toBe(true)
    }
    expect(EVENT_CUES.info.cue).toBe('silent')
    expect(EVENT_CUES['one-more'].cue).toBe('silent')
    expect(EVENT_CUES.null.cue).toBe('silent')
  })

  it('prefers a win sting and rate-limits multi-hit gain', () => {
    const events: BattleEvent[] = [
      { kind: 'damage', text: 'hit', amount: 1, element: 'fire' },
      { kind: 'damage', text: 'hit', amount: 1, element: 'fire' },
      { kind: 'damage', text: 'hit', amount: 1, element: 'fire' },
      { kind: 'win', text: 'win' },
    ]
    expect(primaryCueForEvents(events)).toBe('sfx.win')
    const hits = cuesForEvents(events.filter((event) => event.kind === 'damage'), () => 0.5)
    const primary = hits.filter((cue) => cue.id === 'sfx.hit')
    expect(primary).toHaveLength(3)
    expect(primary[0].gain).toBeGreaterThan(primary[2].gain)
    expect(primary[2].gain).toBeGreaterThanOrEqual(0.28)
    expect(hits.some((cue) => cue.id === 'sfx.elem.fire')).toBe(true)
    expect(cueCooldownMs('sfx.hit')).toBeGreaterThan(0)
  })
})
