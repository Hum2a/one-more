import { describe, expect, it } from 'vitest'
import { choosePartyAction, hashState, type Action } from '../engine'
import { RaidRoom, RAID_TURN_MS } from './raidRoom'

const members = [{ accountId: 'a', partyId: 'joker' }, { accountId: 'b', partyId: 'skull' }, { accountId: 'c', partyId: 'panther' }, { accountId: 'd', partyId: 'mona' }]
const config = { members, bossId: 'gilded-automaton', seed: 47, difficulty: 'easy' as const }
function simulation(disconnected = true) {
  const raid = RaidRoom.create(config, 0)
  if (disconnected) raid.setConnected('d', false)
  const acted = new Set<string>()
  let aiEvents = 0
  for (let step = 0; step < 500; step++) {
    aiEvents += raid.advance(step * 100).length
    const before = raid.serialize()
    if (['won', 'lost', 'escaped'].includes(before.state.phase) || before.abandoned) return { raid, acted, aiEvents }
    const slot = before.slots.find((s) => s.uid === before.state.activeUid && s.connected)!
    expect(slot).toBeDefined()
    const action = choosePartyAction(before.state) ?? { type: 'guard' }
    const result = raid.act(slot.accountId, before.version, 'action-' + step, action, step * 100)
    if (!result.accepted) {
      expect(raid.act(slot.accountId, before.version, 'guard-' + step, { type: 'guard' }, step * 100).accepted).toBe(true)
    }
    acted.add(slot.accountId)
  }
  throw new Error('Raid did not complete under deterministic simulation')
}

describe('co-op raid ownership on the deterministic real engine', () => {
  it('completes repeatable four-player raid with AI replacing disconnected slot', () => {
    const first = simulation()
    const second = simulation()
    expect(first.raid.serialize().state.phase).toBe('won')
    expect(first.acted).toEqual(new Set(['a', 'b', 'c']))
    expect(first.aiEvents).toBeGreaterThan(0)
    expect(hashState(first.raid.serialize().state)).toBe(hashState(second.raid.serialize().state))
    expect(JSON.stringify(first.raid.view('a'))).not.toMatch(/rngState|battleId|affinities/)
  })
  it('completes a raid with all four independently owned human slots', () => {
    const run = simulation(false)
    expect(run.raid.serialize().state.phase).toBe('won')
    expect(run.acted).toEqual(new Set(['a', 'b', 'c', 'd']))
  })
  it('validates member ownership, stale actions and duplicate retries', () => {
    const raid = RaidRoom.create(config, 0)
    raid.advance(0)
    const before = raid.serialize()
    const actor = before.slots.find((s) => s.uid === before.state.activeUid)!
    const other = before.slots.find((s) => s.uid !== before.state.activeUid)!
    expect(() => raid.view('outsider')).toThrow('unavailable')
    expect(raid.act(other.accountId, before.version, 'bad', { type: 'guard' }, 1).accepted).toBe(false)
    expect(raid.act(actor.accountId, before.version + 1, 'bad', { type: 'guard' }, 1).accepted).toBe(false)
    expect(raid.act(actor.accountId, before.version, 'tamper', { type: 'guard', hp: 10000 }, 1).accepted).toBe(false)
    expect(raid.serialize().version).toBe(before.version)
    expect(raid.act(actor.accountId, before.version, 'good', { type: 'guard' }, 1).accepted).toBe(true)
    const next = raid.serialize()
    expect(raid.act(actor.accountId, before.version, 'good', { type: 'guard' }, 2)).toEqual({ accepted: true, events: [] })
    expect(raid.serialize()).toEqual(next)
  })
  it('hands Baton Pass ownership to another human and lets timed-out owner use AI', () => {
    const initial = RaidRoom.create(config, 0).serialize()
    // A trusted persisted checkpoint with an earned One More, as after an
    // engine weakness hit; verifies actual baton action and controller transfer.
    initial.state.phase = 'player'
    initial.state.activeUid = initial.state.party[0]!.uid
    initial.state.pendingOneMore = true
    initial.state.batonChain = []
    initial.state.actedUids = []
    const raid = new RaidRoom(initial)
    const action: Action = { type: 'baton', targetUid: initial.state.party[1]!.uid }
    const result = raid.act('a', 0, 'baton', action, 2)
    expect(result.accepted).toBe(true)
    expect(raid.view('b').canAct).toBe(true)
    expect(raid.view('a').canAct).toBe(false)
    const before = raid.serialize()
    expect(raid.act('b', before.version, 'late', { type: 'guard' }, RAID_TURN_MS + 2).accepted).toBe(false)
    raid.advance(RAID_TURN_MS + 2)
    expect(raid.serialize().version).toBeGreaterThan(before.version)
  })
  it('scales boss HP and rejects duplicate or invalid party/raid identities', () => {
    expect(RaidRoom.create(config, 0).serialize().state.enemies[0]!.maxHp).toBeGreaterThan(RaidRoom.create({ ...config, members: members.slice(0, 2) }, 0).serialize().state.enemies[0]!.maxHp)
    expect(() => RaidRoom.create({ ...config, members: [members[0]!, members[0]!] }, 0)).toThrow('Invalid raid')
    expect(() => RaidRoom.create({ ...config, bossId: 'missing' }, 0)).toThrow('Invalid raid')
  })
})
