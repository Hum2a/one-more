/** Browser transport lifecycle for the pure MatchClient. Socket creation must
 * be injected by the authenticated host; no endpoint, tokens or credentials
 * are persisted or guessed here. */
import type { Action, BattleEvent } from '../engine/types'
import { MatchClient, reconnectDelayMs, type ConnectionStatus } from './client'
import { parseServerMessage, type RedactedSnapshot } from '../protocol'
import { publicBoardHash, readOnlineBoard } from './onlineBoard'

export interface MatchSocket {
  readonly readyState: number
  send(raw: string): void
  close(code?: number): void
  onopen: ((event: Event) => void) | null
  onmessage: ((event: MessageEvent) => void) | null
  onclose: ((event: CloseEvent) => void) | null
  onerror: ((event: Event) => void) | null
}
export interface MatchClock {
  now(): number
  setTimeout(callback: () => void, delayMs: number): ReturnType<typeof setTimeout>
  clearTimeout(timer: ReturnType<typeof setTimeout>): void
}
export interface MatchDriverState {
  status: ConnectionStatus
  snapshot: RedactedSnapshot | null
  latencyMs: number | null
  serverClockOffsetMs: number
  pending: boolean
  message: string | null
  events: readonly BattleEvent[]
}
export interface MatchDriverOptions {
  createSocket(): MatchSocket
  contentVersion: string
  contentHash: string
  clock?: MatchClock
  onChange?(state: MatchDriverState): void
  /** Feed only accepted, newly-versioned server events into the host timeline. */
  onEventBatch?(events: readonly BattleEvent[]): void
  heartbeatMs?: number
  timeoutMs?: number
}
const defaultClock: MatchClock = { now: () => Date.now(), setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (timer) => clearTimeout(timer) }
const ONLINE = 1
const MAX_RECONNECT_ATTEMPTS = 8
export const initialMatchDriverState = (): MatchDriverState => ({ status: 'idle', snapshot: null, latencyMs: null, serverClockOffsetMs: 0, pending: false, message: null, events: [] })
const terminal = (status: ConnectionStatus) => status === 'closed' || status === 'rejected'
const complete = (snapshot: RedactedSnapshot | null) => snapshot && ['won', 'lost', 'escaped'].includes(snapshot.phase)

export class BrowserMatchDriver {
  private readonly options: MatchDriverOptions
  private readonly clock: MatchClock
  private readonly client: MatchClient
  private socket: MatchSocket | null = null
  private reconnectTimer?: ReturnType<typeof setTimeout>
  private heartbeatTimer?: ReturnType<typeof setTimeout>
  private state = initialMatchDriverState()
  private active = false
  private attempt = 0
  private lastHeard = 0
  private pingSentAt: number | null = null
  private pendingVersion?: number
  private pendingSince?: number
  private rejected = false
  private lastResyncAt = -Infinity
  private viewer?: 'p1' | 'p2'

  constructor(options: MatchDriverOptions) {
    this.options = options
    this.clock = options.clock ?? defaultClock
    this.client = new MatchClient({ contentVersion: options.contentVersion, contentHash: options.contentHash,
      now: () => this.clock.now(), send: raw => {
        if (!this.socket || this.socket.readyState !== ONLINE) throw new Error('Socket unavailable')
        this.socket.send(raw)
      }, onStatus: status => this.patch({ status }),
      onSnapshot: snapshot => {
        if (this.pendingVersion !== undefined && (snapshot.stateVersion > this.pendingVersion || complete(snapshot))) this.clearPending()
        this.patch({ snapshot, message: null })
      }, onError: (code, message) => this.patch({ message: `${code}: ${message}` }),
      onReject: (_, reason) => { this.rejected = true; this.patch({ message: reason }); this.finish('rejected') },
      onDesync: () => this.patch({ message: 'State mismatch; asking server for a fresh snapshot.' }),
    })
  }
  getState(): MatchDriverState { return this.state }
  private patch(update: Partial<MatchDriverState>) { this.state = { ...this.state, ...update }; this.options.onChange?.(this.state) }
  private clearPending() { this.pendingVersion = undefined; this.pendingSince = undefined; this.patch({ pending: false }) }
  private stopTimers() {
    if (this.reconnectTimer !== undefined) this.clock.clearTimeout(this.reconnectTimer)
    if (this.heartbeatTimer !== undefined) this.clock.clearTimeout(this.heartbeatTimer)
    this.reconnectTimer = undefined; this.heartbeatTimer = undefined
  }
  private detach(close = true) {
    const socket = this.socket
    this.socket = null
    if (!socket) return
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null
    if (close) { try { socket.close(1000) } catch { /* already closed */ } }
  }
  start(): void {
    if (this.active || this.rejected || terminal(this.state.status)) return
    this.active = true; this.connect()
  }
  stop(): void { this.finish('closed') }
  private finish(status: 'closed' | 'rejected') {
    this.active = false; this.stopTimers(); this.detach(); this.clearPending(); this.client.close(); this.patch({ status, latencyMs: null })
  }
  private connect(): void {
    if (!this.active) return
    this.patch({ status: this.attempt ? 'reconnecting' : 'connecting', latencyMs: null })
    let socket: MatchSocket
    try { socket = this.options.createSocket() } catch { this.scheduleReconnect('Unable to open match socket.'); return }
    this.socket = socket; this.lastHeard = this.clock.now(); this.pingSentAt = null; this.lastResyncAt = -Infinity
    const current = () => this.active && this.socket === socket
    socket.onopen = () => {
      if (!current()) return
      try { this.client.handleOpen() } catch { this.scheduleReconnect('Handshake could not be sent.'); }
    }
    socket.onmessage = event => {
      if (!current()) return
      if (typeof event.data !== 'string') { this.patch({ message: 'Unsupported server frame.' }); return }
      const beforeVersion = this.client.getStateVersion()
      try {
        const frame = parseServerMessage(event.data)
        if (frame.ok && (frame.value.type === 'welcome' || frame.value.type === 'snapshot' || frame.value.type === 'events')) {
          const f = frame.value, snapshot = f.snapshot
          if (f.stateVersion < beforeVersion) return
          const board = readOnlineBoard(snapshot)
          if (!board || (this.viewer !== undefined && board.viewer !== this.viewer) || snapshot.stateHash !== f.stateHash || snapshot.stateVersion !== f.stateVersion || (!board.winner && publicBoardHash(snapshot, board) !== snapshot.stateHash)) {
            this.patch({ message: 'Public state mismatch. Requesting authoritative resync.' })
            if (this.state.status === 'connected') this.requestResync()
            else this.scheduleReconnect('Handshake snapshot invalid. Reconnecting…')
            return
          }
        }
        const parsed = this.client.handleMessage(event.data)
        if (!parsed || !current()) return
        this.lastHeard = this.clock.now()
        if (parsed.type === 'error') { this.clearPending(); if (parsed.code === 'STALE_VERSION') this.requestResync() }
        if (parsed.type === 'welcome') { this.viewer = readOnlineBoard(parsed.snapshot)?.viewer; this.attempt = 0; this.patch({ message: null }); this.ping() }
        if (parsed.type === 'pong' && this.pingSentAt !== null && parsed.sentAtMs === this.pingSentAt) {
          const elapsed = Math.max(0, this.clock.now() - parsed.sentAtMs)
          const offset = parsed.serverTimeMs - (parsed.sentAtMs + elapsed / 2)
          this.pingSentAt = null; this.patch({ latencyMs: elapsed, serverClockOffsetMs: offset })
        }
        if (parsed.type === 'events' && parsed.stateVersion > beforeVersion) {
          this.patch({ events: [...this.state.events, ...parsed.events].slice(-16) }); this.options.onEventBatch?.(parsed.events)
        }
      } catch { this.scheduleReconnect('Connection interrupted; refreshing authoritative state.') }
    }
    socket.onerror = () => { if (current()) this.patch({ message: 'Connection interrupted; waiting for close or heartbeat timeout.' }) }
    socket.onclose = event => {
      if (!current()) return
      // A duplicate-tab takeover or a protocol/auth denial is terminal; do not
      // fight the newer connection by reconnecting the displaced socket.
      if (event.code >= 4400 && event.code < 4500) { this.rejected = true; this.patch({ message: event.code === 4401 ? 'This match was opened by another session.' : 'Match access or version rejected.' }); this.finish('rejected'); return }
      this.scheduleReconnect('Disconnected. Reconnecting…')
    }
    this.armHeartbeat()
  }
  private scheduleReconnect(message: string) {
    if (!this.active) return
    this.stopTimers(); this.detach(); this.clearPending(); this.pingSentAt = null; this.client.handleClose(); this.patch({ message, latencyMs: null })
    if (this.attempt >= MAX_RECONNECT_ATTEMPTS || complete(this.state.snapshot)) { this.finish('closed'); return }
    const delay = reconnectDelayMs(this.attempt++, 500, 4000)
    this.reconnectTimer = this.clock.setTimeout(() => { this.reconnectTimer = undefined; this.connect() }, delay)
  }
  private armHeartbeat() {
    if (!this.active) return
    this.heartbeatTimer = this.clock.setTimeout(() => {
      this.heartbeatTimer = undefined
      if (!this.active) return
      const now = this.clock.now(), timeout = this.options.timeoutMs ?? 6500
      if (now - this.lastHeard > timeout || (this.pingSentAt !== null && now - this.pingSentAt > timeout)) { this.scheduleReconnect('Heartbeat timed out. Reconnecting…'); return }
      if (this.state.status === 'connected') {
        if (this.pendingSince !== undefined && now - this.pendingSince >= 4000) {
          // Never resend an uncertain action. A reconnect is an authoritative refresh.
          this.scheduleReconnect('Action confirmation delayed. Refreshing match state…'); return
        }
        this.ping(); this.requestResync()
      }
      this.armHeartbeat()
    }, this.options.heartbeatMs ?? 2000)
  }
  private ping() {
    if (this.pingSentAt !== null || this.state.status !== 'connected') return
    try { this.pingSentAt = this.clock.now(); this.client.sendPing() } catch { this.scheduleReconnect('Heartbeat interrupted.') }
  }
  requestResync() {
    if (this.state.status !== 'connected' || this.clock.now() - this.lastResyncAt < 1000) return
    this.lastResyncAt = this.clock.now()
    try { this.client.sendResync() } catch { this.scheduleReconnect('Resync interrupted.') }
  }
  /** Invoked on browser foreground/network recovery; no speculative action retry. */
  resume(): void {
    if (!this.active) return
    if (this.state.status === 'connected' && this.clock.now() - this.lastHeard < (this.options.timeoutMs ?? 6500)) { this.requestResync(); return }
    this.stopTimers(); this.detach(); this.clearPending(); this.client.handleClose(); this.connect()
  }
  private intent(send: () => void): boolean {
    if (!this.active || this.state.status !== 'connected' || this.state.pending || !this.state.snapshot || complete(this.state.snapshot)) return false
    this.pendingVersion = this.state.snapshot.stateVersion; this.pendingSince = this.clock.now(); this.patch({ pending: true })
    try { send(); return true } catch { this.scheduleReconnect('Action could not be sent. Refreshing state…'); return false }
  }
  action(action: Action): boolean {
    const board = readOnlineBoard(this.state.snapshot), deadline = this.state.snapshot?.timerDeadlineMs
    if (!board || board.handedOff || board.paused || board.viewer !== board.activePlayer || deadline === undefined || this.clock.now() + this.state.serverClockOffsetMs >= deadline) return false
    if (action.type === 'attack') { if (!board.opponentUnits.some(unit => unit.uid === action.targetUid && unit.hp > 0)) return false }
    else if (action.type === 'all-out') { if (!board.canAllOut) return false }
    else if (action.type !== 'guard') return false
    return this.intent(() => { this.client.sendAction(action) })
  }
  forfeit(): boolean { return this.intent(() => { this.client.sendForfeit() }) }
}
