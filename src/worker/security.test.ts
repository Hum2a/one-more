import { describe, expect, it } from 'vitest'
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import { PROTOCOL_VERSION } from '../protocol'
import { MatchRoomCore } from './matchRoomCore'
import { createRateLimiter, findHiddenDataLeaks } from './rateLimit'

const config = {
  seed: 9999,
  p1Team: ['joker', 'skull'],
  p2Team: ['fox', 'queen'],
}

const hello = () =>
  JSON.stringify({
    type: 'hello',
    protocolVersion: PROTOCOL_VERSION,
    contentVersion: CONTENT_VERSION,
    contentHash: CONTENT_HASH,
  })

describe('MP 13 anti-cheat, rate limiting & redaction audit (#110)', () => {
  it('enforces token-bucket rate limits with refill over time', () => {
    const limiter = createRateLimiter({ capacity: 3, refillPerSecond: 2 })
    expect(limiter.allow(0)).toBe(true)
    expect(limiter.allow(0)).toBe(true)
    expect(limiter.allow(0)).toBe(true)
    expect(limiter.allow(0)).toBe(false)
    expect(limiter.remaining(0)).toBe(0)
    expect(limiter.allow(500)).toBe(true)
  })

  it('prevents tampered client payloads from altering authoritative outcomes', () => {
    const room = MatchRoomCore.create(config, 1000)
    room.handleMessage('p1', hello(), 1000)
    room.handleMessage('p2', hello(), 1000)
    const before = room.getStateHash()

    const tampered = JSON.stringify({
      type: 'action',
      clientActionId: 'evil-1',
      expectedVersion: room.serialize().state.stateVersion,
      action: { type: 'guard', hp: 999999, winner: 'p1' },
    })
    const res = room.handleMessage('p1', tampered, 2000)
    expect(res[0]?.message).toMatchObject({ type: 'error', code: 'INVALID_MESSAGE' })
    expect(room.getStateHash()).toBe(before)
  })

  it('passes redaction audit with zero hidden fields leaked in live snapshots', () => {
    const room = MatchRoomCore.create(config, 1000)
    const w1 = room.handleMessage('p1', hello(), 1000)
    const w2 = room.handleMessage('p2', hello(), 1000)
    expect(findHiddenDataLeaks(w1)).toEqual([])
    expect(findHiddenDataLeaks(w2)).toEqual([])
  })
})
