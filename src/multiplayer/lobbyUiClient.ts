import { PARTY_BY_ID } from '../game/data'
import type { LobbyView, SocialView } from '../worker/lobbyRegistry'
import type { QueueView } from '../worker/matchmakingLobby'

export interface PlayerIdentity { accountId: string; displayName: string; guest: boolean }
export interface MatchReceipt { matchId: string; opponentLabel: 'Human opponent' | 'AI opponent' }
export interface PlayerLobbySnapshot { room: LobbyView | null; social: SocialView; queue: QueueView; match: MatchReceipt | null }
export type LobbyCommand =
  | { type: 'create-room' }
  | { type: 'join-room'; code: string }
  | { type: 'lock-team'; code: string; team: string[] }
  | { type: 'ready'; code: string; ready: boolean }
  | { type: 'spectators'; code: string; allowed: boolean }
  | { type: 'start-room' | 'leave-room'; code: string }
  | { type: 'kick'; code: string; target: string }
  | { type: 'request-friend' | 'accept-friend' | 'block' | 'unblock'; target: string }
  | { type: 'presence'; visible: boolean }
  | { type: 'queue'; mode: 'casual'; acceptsBot: boolean; region: string }
  | { type: 'accept-offer'; offerId: string }
  | { type: 'cancel-queue' | 'heartbeat' }

/** The injected server adapter authenticates each operation; expectedAccountId
 * is a stale-session precondition only. It never supplies actor authority. Server
 * owns queue rating/ruleset/content version and atomic match creation. */
export interface PlayerLobbyTransport {
  getSession(signal: AbortSignal): Promise<PlayerIdentity | null>
  read(expectedAccountId: string, signal: AbortSignal): Promise<PlayerLobbySnapshot>
  command(command: LobbyCommand, expectedAccountId: string, signal: AbortSignal): Promise<PlayerLobbySnapshot>
}
export type LobbyUiStatus = 'unavailable' | 'checking' | 'signed-out' | 'connected' | 'working' | 'offline' | 'error'
export interface PlayerLobbyView { status: LobbyUiStatus; identity: PlayerIdentity | null; snapshot: PlayerLobbySnapshot | null; message: string }
export const DISABLED_LOBBY_VIEW: PlayerLobbyView = { status: 'unavailable', identity: null, snapshot: null, message: 'Online multiplayer is unavailable until the account and lobby services are connected.' }
const date = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 8.64e15
const id = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value)
export const validRoomCode = (code: string) => /^[a-f0-9]{32}$/.test(code)
export const validLobbyTeam = (team: string[]) => team.length === 4 && new Set(team).size === 4 && team.every(value => Object.hasOwn(PARTY_BY_ID, value))
const ids = (input: unknown): input is string[] => Array.isArray(input) && input.length <= 100 && input.every(id)

/** Whitelist authenticated player projections only; never expose other teams,
 * hidden presence details, raw queue ratings, storage or credentials. */
export function projectPlayerSnapshot(value: PlayerLobbySnapshot, actor: string): PlayerLobbySnapshot {
  if (!value || !id(actor) || !value.social || !value.queue) throw Error('Invalid lobby response')
  const social = value.social
  if (!Array.isArray(social.friends) || social.friends.length > 100 || !social.friends.every(f => id(f?.accountId) && typeof f.online === 'boolean') || !ids(social.incomingRequests) || !ids(social.outgoingRequests) || !ids(social.blockedByMe) || typeof social.presenceVisible !== 'boolean') throw Error('Invalid social response')
  const room = value.room
  if (room !== null && (!room || !validRoomCode(room.code) || !id(room.ownerId) || !date(room.expiresAtMs) || typeof room.spectatorAllowed !== 'boolean' || typeof room.started !== 'boolean' || !Array.isArray(room.members) || room.members.length < 1 || room.members.length > 2 || !room.members.some(m => m.accountId === actor) || !room.members.some(m => m.accountId === room.ownerId) || !room.members.every(m => id(m.accountId) && typeof m.ready === 'boolean' && (m.accountId !== actor || m.ownTeam === undefined || (Array.isArray(m.ownTeam) && validLobbyTeam(m.ownTeam)))))) throw Error('Invalid room response')
  const queue = value.queue
  if (queue.kind === 'queued') { if (!date(queue.joinedAtMs) || !['casual','ranked'].includes(queue.mode)) throw Error('Invalid queue response') }
  else if (queue.kind === 'offer') { const offer = queue.offer; if (!offer || !id(offer.id) || !date(offer.expiresAtMs) || typeof offer.botOpponent !== 'boolean' || typeof offer.ready !== 'boolean' || offer.opponentLabel !== (offer.botOpponent ? 'AI opponent' : 'Human opponent')) throw Error('Invalid ready offer') }
  else if (queue.kind !== 'idle') throw Error('Invalid queue response')
  const match = value.match
  if (match !== null && (!match || !id(match.matchId) || !['Human opponent','AI opponent'].includes(match.opponentLabel))) throw Error('Invalid match receipt')
  return { room: room ? { code: room.code, ownerId: room.ownerId, expiresAtMs: room.expiresAtMs, spectatorAllowed: room.spectatorAllowed, started: room.started, members: room.members.map(m => ({ accountId: m.accountId, ready: m.ready, ...(m.accountId === actor && m.ownTeam ? { ownTeam: [...m.ownTeam] } : {}) })) } : null,
    social: { friends: social.friends.map(({accountId,online}) => ({accountId,online})), incomingRequests: [...social.incomingRequests], outgoingRequests: [...social.outgoingRequests], blockedByMe: [...social.blockedByMe], presenceVisible: social.presenceVisible },
    queue: queue.kind === 'queued' ? { kind: 'queued', joinedAtMs: queue.joinedAtMs, mode: queue.mode } : queue.kind === 'offer' ? { kind: 'offer', offer: { id: queue.offer.id, expiresAtMs: queue.offer.expiresAtMs, botOpponent: queue.offer.botOpponent, opponentLabel: queue.offer.opponentLabel, ready: queue.offer.ready } } : { kind: 'idle' },
    match: match ? { matchId: match.matchId, opponentLabel: match.opponentLabel } : null }
}

/** Serializes player actions, clears private state on session change and never
 * treats an offer or local timer as a confirmed match. No transport = no calls. */
export class PlayerLobbyClient {
  private view: PlayerLobbyView = DISABLED_LOBBY_VIEW
  private abort: AbortController | null = null
  private active = true
  readonly transport: PlayerLobbyTransport | undefined
  readonly notify: (view: PlayerLobbyView) => void
  constructor(transport: PlayerLobbyTransport | undefined, notify: (view: PlayerLobbyView) => void) { this.transport = transport; this.notify = notify }
  get state() { return this.view }
  private update(next: PlayerLobbyView) { if (!this.active) return; this.view = next; this.notify(next) }
  dispose() { this.active = false; this.abort?.abort(); this.abort = null }
  async refresh(online = true) { return this.run(undefined, online) }
  async perform(command: LobbyCommand, online = true) { return this.run(command, online) }
  private async run(command: LobbyCommand | undefined, online: boolean) {
    if (!this.transport || !this.active) return
    if (!online) { this.abort?.abort(); this.abort = null; this.update({ status: 'offline', identity: null, snapshot: null, message: 'Offline. Reconnect to verify current lobby or queue status.' }); return }
    if (this.abort) return
    const expected = this.view.identity?.accountId
    const abort = new AbortController(); this.abort = abort
    const current = () => this.active && !abort.signal.aborted
    this.update({ ...this.view, snapshot: null, status: command ? 'working' : 'checking', message: command ? 'Waiting for server confirmation…' : 'Checking account and multiplayer status…' })
    try {
      const session = await this.transport.getSession(abort.signal)
      if (!current()) return
      if (!session || session.guest || !id(session.accountId) || typeof session.displayName !== 'string') {
        this.update({ status: 'signed-out', identity: null, snapshot: null, message: 'Sign in with a full account to use online multiplayer.' }); return
      }
      const identity = { accountId: session.accountId, displayName: session.displayName, guest: session.guest }
      // A command queued under a former account must never be executed as another.
      if (command && expected !== identity.accountId) {
        this.update({ status: 'signed-out', identity: null, snapshot: null, message: 'Account changed. Refresh before continuing.' }); return
      }
      const raw = command ? await this.transport.command(command, identity.accountId, abort.signal) : await this.transport.read(identity.accountId, abort.signal)
      if (!current()) return
      const verified = await this.transport.getSession(abort.signal)
      if (!current()) return
      if (!verified || verified.guest || verified.accountId !== identity.accountId) { this.update({ status: 'signed-out', identity: null, snapshot: null, message: 'Account changed. Refresh before continuing.' }); return }
      const snapshot = projectPlayerSnapshot(raw, identity.accountId)
      this.update({ status: 'connected', identity, snapshot, message: 'Connected to the verified multiplayer service.' })
    } catch {
      if (current()) this.update({ status: 'error', identity: null, snapshot: null, message: 'Request could not be confirmed. The room or ready check may be unavailable or expired. Refresh before retrying.' })
    } finally { if (this.abort === abort) this.abort = null }
  }
}
