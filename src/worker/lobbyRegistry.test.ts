import { describe, expect, it } from 'vitest'
import { LobbyRegistry, LOBBY_TTL_MS, PRESENCE_TTL_MS } from './lobbyRegistry'
const teamA = ['joker', 'skull', 'panther', 'mona']
const teamB = ['queen', 'fox', 'noir', 'crow']
describe('authenticated private lobby lifecycle', () => {
  it('joins by unguessable room code, masks opponent team and locks only ready teams', () => {
    const host = 'account-a', guest = 'account-b'
    let lobby = new LobbyRegistry()
    const code = lobby.createRoom(host, 10).code
    expect(code).toMatch(/^[0-9a-f]{32}$/)
    lobby = new LobbyRegistry(lobby.serialize()) // fresh worker
    expect(lobby.join(guest, code, 11).members).toHaveLength(2)
    expect(() => lobby.view('outsider', code, 11)).toThrow('unavailable')
    expect(() => lobby.lockTeam(host, code, ['joker', 'joker', 'queen', 'fox'], 12)).toThrow('Invalid team')
    lobby.lockTeam(host, code, teamA, 12)
    lobby.lockTeam(guest, code, teamB, 12)
    expect(JSON.stringify(lobby.view(guest, code, 13))).not.toContain('joker')
    lobby.ready(host, code, true, 13)
    expect(() => lobby.start(host, code, 13)).toThrow('Both players')
    lobby.ready(guest, code, true, 13)
    expect(() => lobby.start(guest, code, 13)).toThrow('unavailable')
    expect(lobby.start(host, code, 14)).toMatchObject({ p1Id: host, p2Id: guest, p1Team: teamA, p2Team: teamB, spectatorAllowed: false })
    expect(() => lobby.start(host, code, 15)).toThrow('already started')
  })
  it('invalidates ready status on team change and expired/kicked rooms reject joins', () => {
    const lobby = new LobbyRegistry()
    const code = lobby.createRoom('a', 0).code
    lobby.join('b', code, 1)
    lobby.lockTeam('a', code, teamA, 2)
    lobby.ready('a', code, true, 3)
    expect(lobby.lockTeam('a', code, teamB, 4).members[0]?.ready).toBe(false)
    lobby.kick('a', code, 'b', 5)
    expect(() => lobby.join('b', code, 6)).toThrow('unavailable')
    expect(() => lobby.join('c', code, LOBBY_TTL_MS)).toThrow('expired')
  })
  it('enforces bidirectional block policy for room joins and friend requests', () => {
    const lobby = new LobbyRegistry()
    lobby.block('a', 'b')
    const code = lobby.createRoom('b', 0).code
    expect(() => lobby.join('a', code, 1)).toThrow('unavailable')
    expect(() => lobby.requestFriend('b', 'a')).toThrow('unavailable')
    lobby.join('c', code, 1)
    lobby.block('c', 'b')
    expect(() => lobby.view('b', code, 2)).toThrow('unavailable')
  })
  it('requires recipient acceptance and keeps hidden or expired presence private', () => {
    const lobby = new LobbyRegistry()
    lobby.requestFriend('a', 'b')
    expect(() => lobby.acceptFriend('a', 'b')).toThrow('unavailable')
    lobby.acceptFriend('b', 'a')
    lobby.heartbeat('b', 1, true)
    expect(lobby.friendsFor('a', 2)).toEqual([{ accountId: 'b', online: true }])
    expect(lobby.friendsFor('stranger', 2)).toEqual([])
    expect(lobby.friendsFor('a', PRESENCE_TTL_MS + 1)).toEqual([{ accountId: 'b', online: false }])
    lobby.heartbeat('b', 5, false)
    expect(lobby.friendsFor('a', 6)).toEqual([{ accountId: 'b', online: false }])
    lobby.block('b', 'a')
    expect(lobby.friendsFor('a', 6)).toEqual([])
  })
})
