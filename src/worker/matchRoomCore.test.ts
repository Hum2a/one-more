import { describe, expect, it } from 'vitest'
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import { CLOSE_CODE_VERSION_MISMATCH, MAX_MESSAGE_BYTES, PROTOCOL_VERSION } from '../protocol'
import { MatchRoomCore } from './matchRoomCore'

const config = {
  seed: 2026,
  p1Team: ['joker', 'skull'],
  p2Team: ['fox', 'queen'],
}

const hello = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    type: 'hello',
    protocolVersion: PROTOCOL_VERSION,
    contentVersion: CONTENT_VERSION,
    contentHash: CONTENT_HASH,
    ...overrides,
  })

describe('MatchRoomCore authoritative server (MP 07 / #104)', () => {
  it('rejects actions before both players are ready without changing state', () => {
    const room = MatchRoomCore.create(config, 1000)
    room.handleMessage('p1', hello(), 1000)
    const before = room.getStateHash()
    const result = room.handleMessage('p1', JSON.stringify({ type: 'forfeit', clientActionId: 'early' }), 1001)
    expect(result[0]?.message).toMatchObject({ type: 'error', code: 'ILLEGAL_ACTION' })
    expect(room.getLifecycle()).toBe('ready-check')
    expect(room.getStateHash()).toBe(before)
  })

  it('completes handshake and rejects version/content mismatches with 4409', () => {
    const room = MatchRoomCore.create(config, 1000)
    const badProto = room.handleMessage('p1', hello({ protocolVersion: 99 }), 1000)
    expect(badProto[0]).toMatchObject({ closeCode: CLOSE_CODE_VERSION_MISMATCH, message: { type: 'reject', code: 'PROTOCOL_MISMATCH' } })

    const badHash = room.handleMessage('p1', hello({ contentHash: 'deadbeef' }), 1000)
    expect(badHash[0]).toMatchObject({ closeCode: CLOSE_CODE_VERSION_MISMATCH, message: { type: 'reject', code: 'CONTENT_MISMATCH' } })

    const w1 = room.handleMessage('p1', hello(), 1000)
    const w2 = room.handleMessage('p2', hello(), 1000)
    expect(w1[0]?.message.type).toBe('welcome')
    expect(w2[0]?.message.type).toBe('welcome')
    expect(room.getLifecycle()).toBe('in-progress')
  })

  it('rejects malformed, oversized, stale, and out-of-turn messages without mutating state', () => {
    const room = MatchRoomCore.create(config, 1000)
    room.handleMessage('p1', hello(), 1000)
    room.handleMessage('p2', hello(), 1000)
    const initialHash = room.getStateHash()

    const huge = JSON.stringify({ type: 'forfeit', clientActionId: 'x'.repeat(MAX_MESSAGE_BYTES) })
    expect(room.handleMessage('p1', huge)[0]?.message).toMatchObject({ type: 'error', code: 'PAYLOAD_TOO_LARGE' })
    expect(room.handleMessage('p1', '{bad')[0]?.message).toMatchObject({ type: 'error', code: 'INVALID_MESSAGE' })

    const active = room.serialize().state.activePlayer
    const waiting = active === 'p1' ? 'p2' : 'p1'
    const version = room.serialize().state.stateVersion
    const outOfTurn = room.handleMessage(
      waiting,
      JSON.stringify({ type: 'action', clientActionId: 'a1', expectedVersion: version, action: { type: 'guard' } }),
    )
    expect(outOfTurn[0]?.message).toMatchObject({ type: 'error', code: 'NOT_YOUR_TURN' })

    const stale = room.handleMessage(
      active,
      JSON.stringify({ type: 'action', clientActionId: 'a2', expectedVersion: version + 5, action: { type: 'guard' } }),
    )
    expect(stale[0]?.message).toMatchObject({ type: 'error', code: 'STALE_VERSION' })
    expect(room.getStateHash()).toBe(initialHash)
  })

  it('deduplicates repeated clientActionId and survives DO eviction via serialize/restore', () => {
    const room = MatchRoomCore.create(config, 1000)
    room.handleMessage('p1', hello(), 1000)
    room.handleMessage('p2', hello(), 1000)
    const active = room.serialize().state.activePlayer
    const version = room.serialize().state.stateVersion

    const cmd = JSON.stringify({ type: 'action', clientActionId: 'idemp-1', expectedVersion: version, action: { type: 'guard' } })
    room.handleMessage(active, cmd, 2000)
    const hashAfterFirst = room.getStateHash()

    // Retry same clientActionId: must not advance state.
    room.handleMessage(active, cmd, 2500)
    expect(room.getStateHash()).toBe(hashAfterFirst)

    // Simulate DO eviction and restore from storage.
    const restored = MatchRoomCore.restore(JSON.parse(JSON.stringify(room.serialize())))
    expect(restored.getStateHash()).toBe(hashAfterFirst)
    expect(restored.getCheckpoint()).toMatchObject({ type: 'checkpoint', stateHash: hashAfterFirst })

    // Timeout alarm works cleanly on restored room.
    restored.handleTimeoutAlarm(50_000)
    expect(restored.getStateHash()).not.toBe(hashAfterFirst)
  })

  it('scopes action IDs per player and ignores early timeout alarms', () => {
    const room = MatchRoomCore.create(config, 1000)
    room.handleMessage('p1', hello(), 1000)
    room.handleMessage('p2', hello(), 1000)
    const before = room.getStateHash()
    expect(room.handleTimeoutAlarm(1001)).toEqual([])
    expect(room.getStateHash()).toBe(before)

    const first = room.serialize().state.activePlayer
    const second = first === 'p1' ? 'p2' : 'p1'
    const guard = (version: number) => JSON.stringify({ type: 'action', clientActionId: 'shared-id', expectedVersion: version, action: { type: 'guard' } })
    room.handleMessage(first, guard(room.serialize().state.stateVersion), 2000)
    const afterFirst = room.getStateHash()
    room.handleMessage(second, guard(room.serialize().state.stateVersion), 3000)
    expect(room.getStateHash()).not.toBe(afterFirst)
    expect(room.serialize().processedActionIds).toEqual([`${first}:shared-id`, `${second}:shared-id`])
  })

  it('finishes a match cleanly on forfeit with matching final hashes for both viewers', () => {
    const room = MatchRoomCore.create(config, 1000)
    room.handleMessage('p1', hello(), 1000)
    room.handleMessage('p2', hello(), 1000)
    const out = room.handleMessage('p1', JSON.stringify({ type: 'forfeit', clientActionId: 'ff-1' }), 3000)
    expect(room.getLifecycle()).toBe('finished')
    expect(out).toHaveLength(2)
    expect(out[0]?.message).toMatchObject({ type: 'snapshot', stateHash: room.getStateHash() })
    expect(out[1]?.message).toMatchObject({ type: 'snapshot', stateHash: room.getStateHash() })
  })
})
