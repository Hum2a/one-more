/** Serializable WebSocket-room transport policy (#104/#109/#110).
 * Only the server auth adapter may call connect with a verified accountId.
 * Persist the returned state before delivering frames; use server-controlled
 * socket attachment IDs, never a client-provided identity.
 */
import { MatchRoomCore, type PersistedMatchRoom, type OutboundEnvelope } from './matchRoomCore'
import type { HotseatConfig, PlayerId } from '../multiplayer/hotseat'
import { MAX_MESSAGE_BYTES, parseClientMessage, type ServerMessage } from '../protocol'
const GRACE_MS = 15_000
const TOKEN_CAPACITY = 10
const REFILL_PER_MS = 0.005
interface Seat {
  accountId: string
  socketId?: string
  handshaken: boolean
  disconnectedAtMs?: number
  tokens: number
  refilledAtMs: number
}
export interface TransportState {
  match: PersistedMatchRoom
  seats: Record<PlayerId, Seat>
  mode: 'casual' | 'ranked'
  pausedAtMs?: number
}
export interface SocketFrame { socketId: string; message?: ServerMessage; closeCode?: number }
const players = ['p1', 'p2'] as const
const active = (state: TransportState) => state.match.lifecycle === 'in-progress'
const terminal = (state: TransportState) => state.match.lifecycle === 'finished' || state.match.lifecycle === 'abandoned'
export class MatchRoomTransport {
  private readonly state: TransportState
  constructor(state: TransportState) { this.state = structuredClone(state) }
  static create(config: HotseatConfig, accountIds: [string, string], mode: 'casual' | 'ranked', nowMs: number): MatchRoomTransport {
    if (accountIds[0] === accountIds[1] || !accountIds[0] || !accountIds[1]) throw new Error('Invalid seat identities')
    const seat = (accountId: string): Seat => ({ accountId, handshaken: false, disconnectedAtMs: nowMs, tokens: TOKEN_CAPACITY, refilledAtMs: nowMs })
    return new MatchRoomTransport({ match: MatchRoomCore.create(config, nowMs).serialize(), seats: { p1: seat(accountIds[0]), p2: seat(accountIds[1]) }, mode })
  }
  serialize(): TransportState { return structuredClone(this.state) }
  private playerForSocket(socketId: string): PlayerId | undefined { return players.find((p) => this.state.seats[p].socketId === socketId) }
  private output(envelopes: OutboundEnvelope[]): SocketFrame[] {
    const result: SocketFrame[] = []
    for (const envelope of envelopes) {
      for (const player of players) {
        if (envelope.target !== 'all' && envelope.target !== player) continue
        const seat = this.state.seats[player]
        if (!seat.socketId || (!seat.handshaken && envelope.message.type !== 'welcome' && envelope.message.type !== 'reject' && envelope.message.type !== 'error')) continue
        let message = envelope.message
        if (message.type === 'welcome' || message.type === 'snapshot' || message.type === 'events') {
          const peer = this.state.seats[player === 'p1' ? 'p2' : 'p1']
          const paused = this.state.pausedAtMs !== undefined
          const snapshot = { ...message.snapshot, payload: { ...message.snapshot.payload, connection: { peerConnected: peer.handshaken, paused } } }
          // A paused casual deadline must never appear to be actively counting down.
          if (paused) { delete snapshot.timerDeadlineMs; message = { ...message, snapshot }; delete message.timerDeadlineMs }
          else message = { ...message, snapshot }
        }
        result.push({ socketId: seat.socketId, message, ...(envelope.closeCode ? { closeCode: envelope.closeCode } : {}) })
      }
    }
    return result
  }
  connect(accountId: string, nowMs: number): { socketId: string; frames: SocketFrame[] } {
    const player = players.find((p) => this.state.seats[p].accountId === accountId)
    if (!player) throw new Error('Unauthorized room')
    const seat = this.state.seats[player]
    const previous = seat.socketId
    const frames = this.alarm(nowMs)
    if (terminal(this.state) && this.state.match.lifecycle === 'abandoned') throw new Error('Room abandoned')
    seat.socketId = crypto.randomUUID()
    seat.handshaken = false
    // Presence is restored only after a valid protocol/content hello.
    if (active(this.state)) seat.disconnectedAtMs ??= nowMs
    if (active(this.state) && this.state.mode === 'casual') this.state.pausedAtMs ??= nowMs
    return { socketId: seat.socketId, frames: [...frames, ...(previous ? [{ socketId: previous, closeCode: 4401 }] : [])] }
  }
  disconnect(socketId: string, nowMs: number): void {
    const player = this.playerForSocket(socketId)
    if (!player) return // stale socket closing after takeover cannot evict successor
    const seat = this.state.seats[player]
    delete seat.socketId
    seat.handshaken = false
    if (terminal(this.state)) return
    seat.disconnectedAtMs ??= nowMs
    if (active(this.state) && this.state.mode === 'casual') this.state.pausedAtMs ??= nowMs
  }
  nextAlarmMs(): number | undefined {
    if (terminal(this.state)) return undefined
    const deadlines = players.flatMap((p) => this.state.seats[p].disconnectedAtMs === undefined ? [] : [this.state.seats[p].disconnectedAtMs! + GRACE_MS])
    if (active(this.state) && this.state.pausedAtMs === undefined && this.state.match.timerDeadlineMs !== undefined) deadlines.push(this.state.match.timerDeadlineMs)
    return deadlines.length ? Math.min(...deadlines) : undefined
  }
  alarm(nowMs: number): SocketFrame[] {
    if (terminal(this.state)) return []
    const expired = players.filter((p) => this.state.seats[p].disconnectedAtMs !== undefined && nowMs >= this.state.seats[p].disconnectedAtMs! + GRACE_MS)
    if (expired.length) {
      // No winner if both sides disconnected, or before match ready.
      if (expired.length === 2 || !active(this.state)) {
        this.state.match.lifecycle = 'abandoned'
        this.state.match.timerDeadlineMs = undefined
        return players.flatMap((p) => this.state.seats[p].socketId ? [{ socketId: this.state.seats[p].socketId!, closeCode: 4408 }] : [])
      }
      const room = MatchRoomCore.restore(this.state.match)
      const result = room.applyAuthoritativeAction(expired[0]!, { type: 'forfeit' }, '__server-disconnect-grace-expired', this.state.match.state.stateVersion, nowMs)
      this.state.match = room.serialize()
      return this.output(result)
    }
    if (this.state.pausedAtMs !== undefined) return []
    const room = MatchRoomCore.restore(this.state.match)
    const result = room.handleTimeoutAlarm(nowMs)
    this.state.match = room.serialize()
    return this.output(result)
  }
  receive(socketId: string, raw: string, nowMs: number): SocketFrame[] {
    const player = this.playerForSocket(socketId)
    if (!player) return []
    const frames = this.alarm(nowMs)
    const seat = this.state.seats[player]
    if (this.state.match.lifecycle === 'abandoned') return frames
    const elapsed = Math.max(0, nowMs - seat.refilledAtMs)
    seat.tokens = Math.min(TOKEN_CAPACITY, seat.tokens + elapsed * REFILL_PER_MS)
    seat.refilledAtMs = Math.max(seat.refilledAtMs, nowMs)
    if (seat.tokens < 1) return [...frames, { socketId, message: { type: 'error', code: 'RATE_LIMITED', message: 'Too many messages' } }]
    seat.tokens--
    if (raw.length > MAX_MESSAGE_BYTES) return [...frames, { socketId, message: { type: 'error', code: 'PAYLOAD_TOO_LARGE', message: 'Message too large' } }]
    const parsed = parseClientMessage(raw)
    if (!parsed.ok) return [...frames, { socketId, message: { type: 'error', code: parsed.code, message: parsed.message } }]
    if (!seat.handshaken && parsed.value.type !== 'hello') return [...frames, { socketId, message: { type: 'error', code: 'ILLEGAL_ACTION', message: 'Handshake required' } }]
    if (this.state.pausedAtMs !== undefined && parsed.value.type === 'action') return [...frames, { socketId, message: { type: 'error', code: 'ILLEGAL_ACTION', message: 'Waiting for reconnect' } }]
    if ((parsed.value.type === 'action' || parsed.value.type === 'forfeit') && parsed.value.clientActionId.startsWith('__server-')) {
      return [...frames, { socketId, message: { type: 'error', code: 'INVALID_MESSAGE', message: 'Reserved action ID' } }]
    }
    const room = MatchRoomCore.restore(this.state.match)
    let out = room.handleMessage(player, raw, nowMs)
    this.state.match = room.serialize()
    if (parsed.value.type === 'hello' && out.some((frame) => frame.message.type === 'welcome')) {
      seat.handshaken = true
      delete seat.disconnectedAtMs
      if (active(this.state) && this.state.pausedAtMs !== undefined && players.every((p) => this.state.seats[p].handshaken)) {
        const pausedDuration = Math.max(0, nowMs - this.state.pausedAtMs)
        if (this.state.match.timerDeadlineMs !== undefined) this.state.match.timerDeadlineMs += pausedDuration
        delete this.state.pausedAtMs
        // Send fresh paused-adjusted snapshot to both clients.
        const resumed = MatchRoomCore.restore(this.state.match)
        out = [...out, ...players.flatMap((p) => resumed.handleMessage(p, JSON.stringify({ type: 'resync', lastStateVersion: this.state.match.state.stateVersion }), nowMs))]
      }
    }
    return [...frames, ...this.output(out)]
  }
}
