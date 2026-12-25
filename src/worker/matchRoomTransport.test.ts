import { describe, expect, it } from 'vitest'
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import { PROTOCOL_VERSION } from '../protocol'
import { MatchRoomTransport } from './matchRoomTransport'
import { findHiddenDataLeaks } from './rateLimit'
const cfg = { seed: 1234567, p1Team: ['joker'], p2Team: ['fox'] }
const hello = JSON.stringify({ type: 'hello', protocolVersion: PROTOCOL_VERSION, contentVersion: CONTENT_VERSION, contentHash: CONTENT_HASH })
function ready(mode: 'casual' | 'ranked' = 'casual', at = 1000) {
  const room = MatchRoomTransport.create(cfg, ['a', 'b'], mode, at)
  const a = room.connect('a', at).socketId, b = room.connect('b', at).socketId
  room.receive(a, hello, at)
  room.receive(b, hello, at)
  return { room, a, b }
}
describe('persistent room socket lifecycle', () => {
  it('authenticates seat, requires hello, and prevents stale socket takeover or double action', () => {
    const { room, a, b } = ready()
    expect(() => room.connect('outsider', 1001)).toThrow('Unauthorized')
    const replacement = room.connect('a', 1001)
    expect(replacement.frames).toContainEqual({ socketId: a, closeCode: 4401 })
    room.disconnect(a, 1002)
    expect(room.receive(a, hello, 1002)).toEqual([])
    expect(room.receive(replacement.socketId, JSON.stringify({ type: 'forfeit', clientActionId: 'forfeit' }), 1003)).toContainEqual(expect.objectContaining({ message: expect.objectContaining({ message: 'Handshake required' }) }))
    room.receive(replacement.socketId, hello, 1004)
    const state = room.serialize()
    const active = state.match.state.activePlayer === 'p1' ? replacement.socketId : b
    const raw = JSON.stringify({ type: 'action', clientActionId: 'guard-1', expectedVersion: state.match.state.stateVersion, action: { type: 'guard' } })
    room.receive(active, raw, 2000)
    const recorded = room.serialize().match
    room.receive(active, raw, 2001)
    expect(room.serialize().match).toEqual(recorded)
  })
  it('restores across eviction and pauses casual timer with timely resume but never ranked timer', () => {
    const sample = ready()
    const original = sample.room.serialize().match.timerDeadlineMs!
    sample.room.disconnect(sample.a, 2000)
    expect(sample.room.nextAlarmMs()).toBe(17000)
    const restored = new MatchRoomTransport(sample.room.serialize())
    const id = restored.connect('a', 6000).socketId
    const resumed = restored.receive(id, hello, 7000)
    expect(resumed.some((f) => f.message?.type === 'snapshot')).toBe(true)
    expect(restored.serialize().match.timerDeadlineMs).toBe(original + 5000)
    expect(restored.serialize().pausedAtMs).toBeUndefined()
    const ranked = ready('ranked')
    ranked.room.disconnect(ranked.a, 2000)
    expect(ranked.room.serialize().pausedAtMs).toBeUndefined()
    expect(ranked.room.serialize().match.timerDeadlineMs).toBe(original)
  })
  it('forfeits the disconnected seat after grace and persists rate limiting over reconnect', () => {
    const { room, a, b } = ready('ranked')
    for (let i = 0; i < 10; i++) room.receive(b, JSON.stringify({ type: 'ping', sentAtMs: 1000 }), 1000)
    const replacement = room.connect('b', 1000).socketId
    expect(room.receive(replacement, hello, 1000)).toContainEqual(expect.objectContaining({ message: expect.objectContaining({ code: 'RATE_LIMITED' }) }))
    room.receive(replacement, hello, 1500)
    room.disconnect(a, 1500)
    room.alarm(16500)
    expect(room.serialize().match.state.winner).toBe('p2')
    expect(room.serialize().match.lifecycle).toBe('finished')
  })
  it('scripts two connected players to real match completion with identical terminal hashes', () => {
    const { room, a, b } = ready()
    let terminalFrames: ReturnType<typeof room.receive> = []
    for (let i = 0; i < 120; i++) {
      const state = room.serialize().match.state
      if (state.winner !== null) break
      const player = state.activePlayer, foe = player === 'p1' ? 'p2' : 'p1'
      const target = state.units[foe].find((u) => u.hp > 0)!
      terminalFrames = room.receive(player === 'p1' ? a : b, JSON.stringify({ type: 'action', clientActionId: 'attack-' + i, expectedVersion: state.stateVersion, action: { type: 'attack', targetUid: target.uid } }), 2000 + i * 1000)
      if (room.serialize().match.state.winner === null) expect(findHiddenDataLeaks(terminalFrames)).toEqual([])
    }
    expect(room.serialize().match.lifecycle).toBe('finished')
    const final = terminalFrames.filter((f) => f.message?.type === 'snapshot')
    expect(final).toHaveLength(2)
    expect(final[0]?.message).toMatchObject({ stateHash: expect.any(String) })
    const second = final[1]!.message!
    expect(second.type).toBe('snapshot')
    if (second.type !== 'snapshot') throw new Error('Expected terminal snapshot')
    expect(final[0]?.message).toMatchObject({ stateHash: second.stateHash })
  })
})

describe('room transport in-process scale smoke', () => {
  it('handles 500 live match instances, serializes and restores each with bounded state', () => {
    const rooms = Array.from({ length: 500 }, () => ready('casual'))
    const samples: number[] = []
    let maxBytes = 0
    for (const { room, a, b } of rooms) {
      const start = performance.now()
      const state = room.serialize().match.state
      room.receive(state.activePlayer === 'p1' ? a : b,
        JSON.stringify({ type: 'action', clientActionId: 'scale-guard', action: { type: 'guard' }, expectedVersion: state.stateVersion }), 2000)
      const raw = JSON.stringify(room.serialize())
      maxBytes = Math.max(maxBytes, new TextEncoder().encode(raw).length)
      const restored = new MatchRoomTransport(JSON.parse(raw))
      expect(restored.serialize().match.state.stateVersion).toBeGreaterThan(state.stateVersion)
      samples.push(performance.now() - start)
    }
    samples.sort((x, y) => x - y)
    console.info('in-process room smoke (not network/Cloudflare):', { instances: rooms.length, p95Ms: samples[Math.ceil(samples.length * 0.95) - 1], maxBytes })
    expect(rooms).toHaveLength(500)
    expect(maxBytes).toBeLessThan(30 * 1024)
  })
})
