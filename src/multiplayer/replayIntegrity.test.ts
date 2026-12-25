import { describe, expect, it } from 'vitest'
import { decodeReplay, verifyReplay, recordHotseatReplay, MAX_REPLAY_ACTIONS } from './replay'

const sample = () => recordHotseatReplay({ seed: 12, p1Team: ['joker'], p2Team: ['fox'] }, [{ type: 'ready' }, { type: 'forfeit' }], 123)

describe('untrusted replay file validation', () => {
  it('accepts deterministic valid records and refuses fake winners', () => {
    const replay = sample()
    expect(verifyReplay(replay).ok).toBe(true)
    expect(verifyReplay({ ...replay, winner: replay.winner === 'p1' ? 'p2' : 'p1' })).toMatchObject({ ok: false, reason: 'Result metadata mismatch' })
  })
  it('rejects nested malformed actions, excessive actions, unknown fields and invalid config', () => {
    const replay = sample()
    for (const value of [
      { ...replay, actions: [null] },
      { ...replay, actions: [{ type: 'ready', asset: 'data:image/png;base64,AAAA' }] },
      { ...replay, actions: Array.from({ length: MAX_REPLAY_ACTIONS + 1 }, () => ({ type: 'ready' })) },
      { ...replay, config: { ...replay.config, maxRounds: Infinity } },
      { ...replay, config: { ...replay.config, p1Team: ['joker', 'joker'] } },
      { ...replay, attachment: 'fake' },
    ]) {
      expect(decodeReplay(JSON.stringify(value))).toMatchObject({ ok: false })
    }
  })
  it('requires ordered initial/final checkpoints, verifies round and version', () => {
    const replay = sample()
    expect(decodeReplay(JSON.stringify({ ...replay, checkpoints: [] })).ok).toBe(false)
    expect(decodeReplay(JSON.stringify({ ...replay, checkpoints: [...replay.checkpoints].reverse() })).ok).toBe(false)
    expect(verifyReplay({ ...replay, checkpoints: replay.checkpoints.map((cp) => ({ ...cp, round: 2 })) }).ok).toBe(false)
  })
  it('does not treat ignored inputs after completion as valid, or simulate other content versions', () => {
    const replay = recordHotseatReplay({ seed: 12, p1Team: ['joker'], p2Team: ['fox'] }, [{ type: 'forfeit' }, { type: 'ready' }], 123)
    expect(verifyReplay(replay)).toMatchObject({ ok: false, reason: 'Illegal or redundant action' })
    expect(verifyReplay({ ...sample(), contentVersion: 'older' })).toMatchObject({ ok: false, reason: expect.stringContaining('Recorded on content') })
  })
})
