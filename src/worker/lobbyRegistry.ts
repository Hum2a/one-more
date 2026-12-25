/**
 * Private multiplayer lobby and social policy domain (#106).
 * Not a public endpoint: actor IDs must come from verified AccountService
 * authentication. Persist mutations under an atomic DO/storage adapter.
 */
import { PARTY_BY_ID } from '../game/data'

export const LOBBY_TTL_MS = 30 * 60_000
export const PRESENCE_TTL_MS = 90_000
const MAX_RELATIONSHIPS = 100
const MAX_LOBBIES = 1000

interface Member { accountId: string; team?: string[]; ready: boolean }
interface Room {
  code: string
  ownerId: string
  members: Member[]
  kicked: string[]
  spectatorAllowed: boolean
  expiresAtMs: number
  started: boolean
}
interface FriendRequest { from: string; to: string }
interface Presence { accountId: string; visible: boolean; lastSeenAtMs: number }
export interface LobbyState {
  rooms: Room[]
  blocks: FriendRequest[]
  requests: FriendRequest[]
  friends: FriendRequest[]
  presence: Presence[]
}
export interface LobbyView {
  code: string
  ownerId: string
  expiresAtMs: number
  spectatorAllowed: boolean
  started: boolean
  members: { accountId: string; ready: boolean; ownTeam?: string[] }[]
}
export interface SocialView {
  friends: { accountId: string; online: boolean }[]
  incomingRequests: string[]
  outgoingRequests: string[]
  blockedByMe: string[]
  presenceVisible: boolean
}
export const emptyLobbyState = (): LobbyState => ({ rooms: [], blocks: [], requests: [], friends: [], presence: [] })
const pair = (item: FriendRequest, a: string, b: string) => (item.from === a && item.to === b) || (item.from === b && item.to === a)
const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
function validTeam(team: readonly string[]): boolean {
  return team.length === 4 && new Set(team).size === 4 && team.every((id) => Object.hasOwn(PARTY_BY_ID, id))
}
export class LobbyRegistry {
  private readonly data: LobbyState
  constructor(data: LobbyState = emptyLobbyState()) {
    this.data = structuredClone(data)
  }
  /** Server-owned persistence: never expose raw codes, blocked list or teams. */
  serialize(): LobbyState { return structuredClone(this.data) }
  private blocked(a: string, b: string) { return this.data.blocks.some((item) => pair(item, a, b)) }
  private getRoom(code: string, nowMs: number): Room {
    const room = this.data.rooms.find((item) => item.code === code && item.expiresAtMs > nowMs)
    if (!room) throw new Error('Room unavailable or expired')
    return room
  }
  private member(room: Room, actor: string): Member {
    const found = room.members.find((member) => member.accountId === actor)
    if (!found) throw new Error('Room unavailable or expired')
    return found
  }
  private requireOwner(room: Room, actor: string) {
    if (room.ownerId !== actor) throw new Error('Room unavailable or expired')
    if (room.started) throw new Error('Match already started')
  }
  private relationshipCount(actor: string): number {
    return [...this.data.friends, ...this.data.requests, ...this.data.blocks].filter((item) => item.from === actor || item.to === actor).length
  }
  prune(nowMs: number): void {
    this.data.rooms = this.data.rooms.filter((r) => r.expiresAtMs > nowMs)
    this.data.presence = this.data.presence.filter((p) => p.lastSeenAtMs + PRESENCE_TTL_MS > nowMs)
  }
  createRoom(actor: string, nowMs: number): LobbyView {
    this.prune(nowMs)
    if (this.data.rooms.some((r) => r.members.some((m) => m.accountId === actor) && !r.started)) throw new Error('Already in a lobby')
    if (this.data.rooms.length >= MAX_LOBBIES) throw new Error('Lobby capacity reached')
    const code = makeCode()
    const room: Room = { code, ownerId: actor, members: [{ accountId: actor, ready: false }], kicked: [], spectatorAllowed: false, expiresAtMs: nowMs + LOBBY_TTL_MS, started: false }
    this.data.rooms.push(room)
    return this.view(actor, code, nowMs)
  }
  join(actor: string, code: string, nowMs: number): LobbyView {
    const room = this.getRoom(code, nowMs)
    if (room.members.some((m) => m.accountId === actor)) return this.view(actor, code, nowMs)
    if (room.started || room.members.length >= 2 || room.kicked.includes(actor) ||
      room.members.some((m) => this.blocked(m.accountId, actor)) ||
      this.data.rooms.some((r) => r.expiresAtMs > nowMs && !r.started && r.members.some((m) => m.accountId === actor))) throw new Error('Room unavailable or expired')
    room.members.push({ accountId: actor, ready: false })
    return this.view(actor, code, nowMs)
  }
  view(actor: string, code: string, nowMs: number): LobbyView {
    const room = this.getRoom(code, nowMs)
    this.member(room, actor)
    return {
      code, ownerId: room.ownerId, expiresAtMs: room.expiresAtMs, spectatorAllowed: room.spectatorAllowed, started: room.started,
      members: room.members.map((m) => ({ accountId: m.accountId, ready: m.ready,
        ...(m.accountId === actor && m.team ? { ownTeam: [...m.team] } : {}) })),
    }
  }
  lockTeam(actor: string, code: string, team: string[], nowMs: number): LobbyView {
    const room = this.getRoom(code, nowMs)
    if (room.started || !validTeam(team)) throw new Error('Invalid team or match started')
    const member = this.member(room, actor)
    member.team = [...team]
    member.ready = false
    return this.view(actor, code, nowMs)
  }
  ready(actor: string, code: string, ready: boolean, nowMs: number): LobbyView {
    const room = this.getRoom(code, nowMs)
    const member = this.member(room, actor)
    if (room.started || !member.team) throw new Error('Lock a team before ready')
    member.ready = ready
    return this.view(actor, code, nowMs)
  }
  toggleSpectators(actor: string, code: string, allowed: boolean, nowMs: number): LobbyView {
    const room = this.getRoom(code, nowMs)
    this.requireOwner(room, actor)
    room.spectatorAllowed = allowed
    return this.view(actor, code, nowMs)
  }
  /** Match creation must atomically consume this server-only result. */
  start(actor: string, code: string, nowMs: number): { p1Id: string; p2Id: string; p1Team: string[]; p2Team: string[]; spectatorAllowed: boolean } {
    const room = this.getRoom(code, nowMs)
    this.requireOwner(room, actor)
    const [p1, p2] = room.members
    if (!p1?.team || !p2?.team || !p1.ready || !p2.ready || this.blocked(p1.accountId, p2.accountId)) throw new Error('Both players must be ready')
    room.started = true
    return { p1Id: p1.accountId, p2Id: p2.accountId, p1Team: [...p1.team], p2Team: [...p2.team], spectatorAllowed: room.spectatorAllowed }
  }
  leave(actor: string, code: string, nowMs: number): void {
    const room = this.getRoom(code, nowMs)
    this.member(room, actor)
    if (room.started) throw new Error('Match already started')
    if (actor === room.ownerId) this.data.rooms = this.data.rooms.filter((r) => r !== room)
    else room.members = room.members.filter((m) => m.accountId !== actor)
  }
  kick(actor: string, code: string, player: string, nowMs: number): void {
    const room = this.getRoom(code, nowMs)
    this.requireOwner(room, actor)
    if (actor === player || !room.members.some((m) => m.accountId === player)) throw new Error('Invalid member')
    room.members = room.members.filter((m) => m.accountId !== player)
    room.kicked.push(player)
    if (room.kicked.length >= MAX_RELATIONSHIPS) this.data.rooms = this.data.rooms.filter((r) => r !== room)
  }
  requestFriend(actor: string, target: string): void {
    if (actor === target || this.blocked(actor, target) || this.relationshipCount(actor) >= MAX_RELATIONSHIPS ||
      this.relationshipCount(target) >= MAX_RELATIONSHIPS) throw new Error('Friend request unavailable')
    if (this.data.friends.some((item) => pair(item, actor, target))) return
    if (!this.data.requests.some((item) => pair(item, actor, target))) this.data.requests.push({ from: actor, to: target })
  }
  acceptFriend(actor: string, from: string): void {
    if (this.blocked(actor, from) || !this.data.requests.some((r) => r.from === from && r.to === actor)) throw new Error('Friend request unavailable')
    this.data.requests = this.data.requests.filter((r) => !pair(r, actor, from))
    this.data.friends.push({ from, to: actor })
  }
  block(actor: string, target: string): void {
    if (actor === target) throw new Error('Invalid member')
    if (!this.data.blocks.some((r) => r.from === actor && r.to === target)) {
      if (this.data.blocks.filter((r) => r.from === actor).length >= MAX_RELATIONSHIPS) throw new Error('Block list limit reached')
      this.data.blocks.push({ from: actor, to: target })
    }
    this.data.requests = this.data.requests.filter((r) => !pair(r, actor, target))
    this.data.friends = this.data.friends.filter((r) => !pair(r, actor, target))
    // Close a shared pending lobby, regardless of which party owns it.
    this.data.rooms = this.data.rooms.filter((r) => r.started || !(r.members.some((m) => m.accountId === actor) && r.members.some((m) => m.accountId === target)))
  }
  /** Only the authenticated actor's relationship projection, never raw registry state. */
  socialFor(actor: string, nowMs: number): SocialView {
    return {
      friends: this.friendsFor(actor, nowMs),
      incomingRequests: this.data.requests.filter(r => r.to === actor).map(r => r.from),
      outgoingRequests: this.data.requests.filter(r => r.from === actor).map(r => r.to),
      blockedByMe: this.data.blocks.filter(r => r.from === actor).map(r => r.to),
      presenceVisible: this.data.presence.some(p => p.accountId === actor && p.visible && p.lastSeenAtMs + PRESENCE_TTL_MS > nowMs),
    }
  }
  unblock(actor: string, target: string): void {
    this.data.blocks = this.data.blocks.filter(r => !(r.from === actor && r.to === target))
  }
  /** Account-deletion integration must invoke this in the coordinated cascade. */
  deleteAccount(actor: string): void {
    this.data.rooms = this.data.rooms.filter((r) => r.ownerId !== actor && !r.members.some((m) => m.accountId === actor))
    this.data.blocks = this.data.blocks.filter((r) => r.from !== actor && r.to !== actor)
    this.data.requests = this.data.requests.filter((r) => r.from !== actor && r.to !== actor)
    this.data.friends = this.data.friends.filter((r) => r.from !== actor && r.to !== actor)
    this.data.presence = this.data.presence.filter((p) => p.accountId !== actor)
  }
  heartbeat(actor: string, nowMs: number, visible: boolean): void {
    this.data.presence = this.data.presence.filter((p) => p.accountId !== actor)
    this.data.presence.push({ accountId: actor, visible, lastSeenAtMs: nowMs })
  }
  friendsFor(actor: string, nowMs: number): { accountId: string; online: boolean }[] {
    return this.data.friends.filter((r) => r.from === actor || r.to === actor).map((r) => {
      const accountId = r.from === actor ? r.to : r.from
      const presence = this.data.presence.find((p) => p.accountId === accountId)
      return { accountId, online: Boolean(presence?.visible && presence.lastSeenAtMs + PRESENCE_TTL_MS > nowMs) }
    })
  }
}
