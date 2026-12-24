import { describe, expect, it } from 'vitest'
import {
  MAX_SAVED_REPLAYS,
  appendToReplayLibrary,
  applyHotseatAction,
  buildReplayTimeline,
  checkReplayCompatibility,
  createHotseatMatch,
  decodeReplay,
  encodeReplay,
  recordHotseatReplay,
  stepIndexForRound,
  verifyReplay,
  type HotseatAction,
} from './index'
import replaySource from './replay.ts?raw'

function playSampleActions(seed: number): { config: { seed: number; p1Team: string[]; p2Team: string[] }; actions: HotseatAction[] } {
  const config = { seed, p1Team: ['joker', 'skull'], p2Team: ['fox'] }
  const actions: HotseatAction[] = []
  let state = createHotseatMatch(config)
  let guard = 0
  while (state.winner === null && guard < 100) {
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
  return { config, actions }
}

describe('replays: record, verify, compatibility, timeline (MP 05 / #102)', () => {
  it('records, encodes, decodes, and deterministically verifies a battle replay', () => {
    const { config, actions } = playSampleActions(77)
    const replay = recordHotseatReplay(config, actions, 1700000000000, 3)
    const encoded = encodeReplay(replay)
    expect(encoded).not.toMatch(/data:image|base64|\.png|\.mp3/i)

    const decoded = decodeReplay(encoded)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return

    const verified = verifyReplay(decoded.replay)
    expect(verified.ok).toBe(true)
    if (verified.ok) {
      expect(verified.finalState.winner).toBe(replay.winner)
    }
  })

  it('detects tampered checkpoint hashes and malformed JSON', () => {
    const { config, actions } = playSampleActions(78)
    const replay = recordHotseatReplay(config, actions, 1700000000000, 2)
    const tampered = { ...replay, finalHash: '00000000' }
    expect(verifyReplay(tampered).ok).toBe(false)
    expect(decodeReplay('{not json')).toMatchObject({ ok: false })
  })

  it('reports compatibility notices across content versions and format versions', () => {
    const { config, actions } = playSampleActions(79)
    const replay = recordHotseatReplay(config, actions, 1700000000000)
    expect(checkReplayCompatibility(replay)).toEqual({ ok: true })
    expect(checkReplayCompatibility(replay, 'sim-old', 'oldhash')).toMatchObject({
      ok: false,
      code: 'CONTENT_MISMATCH',
    })
    expect(checkReplayCompatibility({ ...replay, formatVersion: 99 })).toMatchObject({
      ok: false,
      code: 'FORMAT_MISMATCH',
    })
  })

  it('keeps only the latest N replays and supports timeline jump-to-round', () => {
    const { config, actions } = playSampleActions(80)
    const base = recordHotseatReplay(config, actions, 1000)
    let lib: ReturnType<typeof appendToReplayLibrary> = []
    for (let i = 0; i < MAX_SAVED_REPLAYS + 5; i++) {
      lib = appendToReplayLibrary(lib, { ...base, recordedAtMs: 1000 + i })
    }
    expect(lib).toHaveLength(MAX_SAVED_REPLAYS)
    expect(lib[0]!.recordedAtMs).toBe(1000 + MAX_SAVED_REPLAYS + 4)

    const timeline = buildReplayTimeline(base)
    expect(timeline.length).toBe(actions.length + 1)
    expect(stepIndexForRound(timeline, 1)).toBe(0)
  })

  it('has zero React or DOM dependencies', () => {
    expect(replaySource).not.toMatch(/from\s+['"]react/)
    expect(replaySource).not.toMatch(/\b(window|document|localStorage)\b/)
  })
})
