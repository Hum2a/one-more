import { describe, expect, it } from 'vitest'
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import { PROTOCOL_VERSION } from '../protocol'
import { MatchRoomCore } from './matchRoomCore'

const config = { seed: 987654321, p1Team: ['joker'], p2Team: ['skull'] }
const hello = JSON.stringify({ type: 'hello', protocolVersion: PROTOCOL_VERSION, contentHash: CONTENT_HASH, contentVersion: CONTENT_VERSION })

function readyRoom() {
  const room = MatchRoomCore.create(config, 1000)
  room.handleMessage('p1', hello, 1000)
  room.handleMessage('p2', hello, 1001)
  return room
}

describe('online match integrity', () => {
  it('never transmits the seed-derived ID or the full live checkpoint', () => {
    const room = readyRoom()
    const result = room.handleMessage('p1', hello, 1002)
    expect(JSON.stringify(result)).not.toContain(String(config.seed))
    expect(result[0]?.message).toMatchObject({ stateHash: room.getStateHash() })
    expect(room.getStateHash()).not.toBe(room.getAuthoritativeHash())
    expect(room.getStateHash()).toBe(MatchRoomCore.restore(room.serialize()).getStateHash())
  })
  it('wakes the first player upon second player readiness and opens both views', () => {
    const room = MatchRoomCore.create(config, 1000)
    const first = room.handleMessage('p1', hello, 1000)
    expect(first[0]?.message).not.toHaveProperty('timerDeadlineMs')
    const second = room.handleMessage('p2', hello, 2000)
    expect(second).toContainEqual(expect.objectContaining({ target: 'p1', message: expect.objectContaining({ type: 'snapshot', timerDeadlineMs: 47000 }) }))
    const active = room.serialize().state.activePlayer
    const result = room.handleMessage(active, JSON.stringify({ type: 'action', action: { type: 'guard' }, clientActionId: 'guard-1', expectedVersion: room.serialize().state.stateVersion }), 3000)
    expect(result).toHaveLength(2)
    for (const item of result) {
      expect(item.message).toMatchObject({ snapshot: { payload: { view: { handedOff: false, selfUnits: [expect.any(Object)], opponentUnits: [expect.any(Object)] } } } })
    }
  })
  it('an inactive sender forfeits themselves, not the active opponent', () => {
    const room = readyRoom()
    const active = room.serialize().state.activePlayer
    const inactive = active === 'p1' ? 'p2' : 'p1'
    room.handleMessage(inactive, JSON.stringify({ type: 'forfeit', clientActionId: 'give-up' }), 2000)
    expect(room.serialize().state.winner).toBe(active)
    expect(room.serialize().state.reason).toBe('forfeit')
  })
  it('server clock wins a race against a late command even before alarm delivery', () => {
    const room = readyRoom()
    const active = room.serialize().state.activePlayer
    const next = room.handleMessage(active, JSON.stringify({ type: 'action', action: { type: 'guard' }, clientActionId: 'late-guard', expectedVersion: room.serialize().state.stateVersion }), 46001)
    expect(next.length).toBeGreaterThan(0)
    expect(room.serialize().state.consecutiveTimeouts[active]).toBe(1)
    expect(room.serialize().processedActionIds).not.toContain(active + ':late-guard')
  })
})
