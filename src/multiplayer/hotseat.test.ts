import { describe, expect, it } from 'vitest'
import {
  HOTSEAT_ONE_MORE_CAP,
  applyHotseatAction,
  createHotseatMatch,
  hashHotseatState,
  redactHotseatFor,
  replayHotseatMatch,
  type HotseatAction,
} from './index'
import hotseatSource from './hotseat.ts?raw'
import indexSource from './index.ts?raw'

const baseConfig = {
  seed: 1337,
  p1Team: ['joker', 'skull', 'panther', 'mona'],
  p2Team: ['fox', 'queen', 'noir', 'crow'],
}

describe('local hot-seat PvP (MP 04 / #101)', () => {
  it('validates team size and uniqueness', () => {
    expect(() => createHotseatMatch({ ...baseConfig, p1Team: [] })).toThrow()
    expect(() => createHotseatMatch({ ...baseConfig, p1Team: ['joker', 'joker'] })).toThrow()
    expect(() => createHotseatMatch({ ...baseConfig, p2Team: ['unknown'] })).toThrow()
  })

  it('hides all board state during pass-the-device handoff and redacts opponent affinities', () => {
    const initial = createHotseatMatch(baseConfig)
    expect(initial.handedOff).toBe(true)
    const hidden = redactHotseatFor(initial, initial.activePlayer)
    expect(hidden.selfUnits).toEqual([])
    expect(hidden.opponentUnits).toEqual([])
    expect(hidden.replaySeed).toBeUndefined()

    const started = applyHotseatAction(initial, { type: 'ready' })
    const live = redactHotseatFor(started, started.activePlayer)
    expect(live.selfUnits).toHaveLength(4)
    expect(live.opponentUnits).toHaveLength(4)
    for (const foe of live.opponentUnits) {
      expect(foe.affinities).toBeUndefined()
      expect(foe.knownAffinities).toEqual({})
    }
    expect(live.replaySeed).toBeUndefined()
  })

  it('plays a match to KO completion with deterministic replay hash (#29)', () => {
    const actions: HotseatAction[] = []
    let state = createHotseatMatch({ seed: 42, p1Team: ['joker', 'skull'], p2Team: ['fox'] })
    let guard = 0
    while (state.winner === null && guard < 120) {
      guard++
      if (state.handedOff) {
        actions.push({ type: 'ready' })
        state = applyHotseatAction(state, { type: 'ready' })
        continue
      }
      const actor = state.units[state.activePlayer].find((u) => u.hp > 0)!
      const foeSide = state.activePlayer === 'p1' ? 'p2' : 'p1'
      const target = state.units[foeSide].find((u) => u.hp > 0)!
      const act: HotseatAction = { type: 'attack', actorUid: actor.uid, targetUid: target.uid }
      actions.push(act)
      state = applyHotseatAction(state, act)
    }
    expect(state.winner).not.toBeNull()
    expect(state.reason).toBe('ko')
    expect(state.oneMoreUsed).toBeLessThanOrEqual(HOTSEAT_ONE_MORE_CAP)

    const replayed = replayHotseatMatch({ seed: 42, p1Team: ['joker', 'skull'], p2Team: ['fox'] }, actions)
    expect(hashHotseatState(replayed)).toBe(hashHotseatState(state))
    expect(redactHotseatFor(state, 'p1').replaySeed).toBe(42)
  })

  it('forfeits after two consecutive timeouts and supports explicit forfeit', () => {
    const s0 = createHotseatMatch(baseConfig)
    const first = s0.activePlayer
    const s1 = applyHotseatAction(s0, { type: 'timeout' })
    expect(s1.winner).toBeNull()
    expect(s1.handedOff).toBe(true)
    const s2 = applyHotseatAction(s1, { type: 'ready' })
    const s3 = applyHotseatAction(s2, { type: 'guard', actorUid: s2.units[s2.activePlayer][0]!.uid })
    const s4 = applyHotseatAction(s3, { type: 'timeout' })
    expect(s4.winner).toBe(first === 'p1' ? 'p2' : 'p1')
    expect(s4.reason).toBe('afk')

    const f0 = createHotseatMatch(baseConfig)
    const f1 = applyHotseatAction(f0, { type: 'forfeit' })
    expect(f1.reason).toBe('forfeit')
    expect(f1.winner).toBe(f0.activePlayer === 'p1' ? 'p2' : 'p1')
  })

  it('keeps zero React or DOM dependencies', () => {
    for (const source of [hotseatSource, indexSource]) {
      expect(source).not.toMatch(/from\s+['"]react/)
      expect(source).not.toMatch(/\b(window|document|localStorage)\b/)
    }
  })
})
