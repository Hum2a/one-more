/**
 * Pure online PvP client connection manager (MP 08 / #105).
 * Handles handshake, heartbeat RTT, exponential backoff, idempotent actions,
 * and automatic resync on checkpoint hash mismatch.
 * Zero React or DOM dependencies.
 */
import type { Action } from '../engine/types'
import {
  PROTOCOL_VERSION,
  parseServerMessage,
  type ClientMessage,
  type RedactedSnapshot,
  type ServerMessage,
} from '../protocol'

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'handshaking'
  | 'connected'
  | 'reconnecting'
  | 'rejected'
  | 'closed'

export interface MatchClientOptions {
  contentVersion: string
  contentHash: string
  send: (raw: string) => void
  onStatus?: (status: ConnectionStatus) => void
  onSnapshot?: (snapshot: RedactedSnapshot) => void
  onError?: (code: string, message: string) => void
  onReject?: (code: string, reason: string) => void
  onDesync?: (expectedHash: string, serverHash: string, stateVersion: number) => void
  onRtt?: (rttMs: number) => void
  now?: () => number
}

export function reconnectDelayMs(attempt: number, baseMs = 500, maxMs = 15_000): number {
  const safeAttempt = Math.max(0, Math.floor(attempt))
  return Math.min(maxMs, baseMs * 2 ** safeAttempt)
}

export class MatchClient {
  private status: ConnectionStatus = 'idle'
  private stateVersion = 0
  private stateHash = ''
  private actionSeq = 0
  private readonly actionNamespace = crypto.randomUUID()
  private lastRttMs: number | null = null
  private resumeToken?: string
  private readonly options: MatchClientOptions
  private readonly now: () => number

  constructor(options: MatchClientOptions) {
    this.options = options
    this.now = options.now ?? (() => Date.now())
  }

  getStatus(): ConnectionStatus {
    return this.status
  }

  getStateVersion(): number {
    return this.stateVersion
  }

  getStateHash(): string {
    return this.stateHash
  }

  getLastRttMs(): number | null {
    return this.lastRttMs
  }

  setResumeToken(token: string | undefined): void {
    this.resumeToken = token
  }

  private setStatus(next: ConnectionStatus): void {
    this.status = next
    this.options.onStatus?.(next)
  }

  private transmit(msg: ClientMessage): void {
    this.options.send(JSON.stringify(msg))
  }

  /** Call when the underlying WebSocket opens. Sends the versioned `hello` handshake. */
  handleOpen(): void {
    this.setStatus('handshaking')
    this.transmit({
      type: 'hello',
      protocolVersion: PROTOCOL_VERSION,
      contentVersion: this.options.contentVersion,
      contentHash: this.options.contentHash,
      lastStateVersion: this.stateVersion,
      ...(this.resumeToken ? { resumeToken: this.resumeToken } : {}),
    })
  }

  handleClose(): void {
    if (this.status === 'rejected' || this.status === 'closed') return
    this.setStatus('reconnecting')
  }

  close(): void {
    this.setStatus('closed')
  }

  sendPing(): void {
    this.transmit({ type: 'ping', sentAtMs: this.now() })
  }

  sendResync(): void {
    this.transmit({ type: 'resync', lastStateVersion: this.stateVersion })
  }

  sendAction(action: Action): string {
    if (this.status !== 'connected') throw new Error('Match is not connected')
    this.actionSeq += 1
    const clientActionId = `cli-${this.actionNamespace}-${this.actionSeq}`
    this.transmit({
      type: 'action',
      clientActionId,
      expectedVersion: this.stateVersion,
      action,
    })
    return clientActionId
  }

  sendForfeit(): string {
    if (this.status !== 'connected') throw new Error('Match is not connected')
    this.actionSeq += 1
    const clientActionId = `forfeit-${this.actionNamespace}-${this.actionSeq}`
    this.transmit({ type: 'forfeit', clientActionId })
    return clientActionId
  }

  /** Handles a raw JSON message received from the MatchRoom server. */
  handleMessage(raw: string): ServerMessage | null {
    const parsed = parseServerMessage(raw)
    if (!parsed.ok) {
      this.options.onError?.(parsed.code, parsed.message)
      return null
    }
    const msg = parsed.value
    if (this.status === 'closed' || this.status === 'rejected') return null
    if (msg.type === 'welcome' || msg.type === 'snapshot' || msg.type === 'events') {
      // Reordered/replayed network frames must not roll back a newer view.
      if (msg.stateVersion < this.stateVersion) return null
      // Validate the envelope and nested snapshot agree before rendering.
      if (msg.snapshot.stateVersion !== msg.stateVersion || msg.snapshot.stateHash !== msg.stateHash) {
        this.options.onDesync?.(msg.stateHash, msg.snapshot.stateHash, msg.stateVersion)
        this.sendResync()
        return null
      }
      if (msg.type !== 'welcome' && this.status !== 'connected') return null
      if (msg.type === 'welcome' && (msg.protocolVersion !== PROTOCOL_VERSION || msg.contentVersion !== this.options.contentVersion || msg.contentHash !== this.options.contentHash)) {
        this.setStatus('rejected')
        this.options.onReject?.('CONTENT_MISMATCH', 'Server version failed handshake validation')
        return null
      }
    }
    switch (msg.type) {
      case 'welcome':
        this.stateVersion = msg.stateVersion
        this.stateHash = msg.stateHash
        this.setStatus('connected')
        this.options.onSnapshot?.(msg.snapshot)
        break
      case 'reject':
        this.setStatus('rejected')
        this.options.onReject?.(msg.code, msg.reason)
        break
      case 'snapshot':
      case 'events':
        this.stateVersion = msg.stateVersion
        this.stateHash = msg.stateHash
        this.options.onSnapshot?.(msg.snapshot)
        break
      case 'checkpoint':
        if (this.stateHash && msg.stateVersion === this.stateVersion && msg.stateHash !== this.stateHash) {
          this.options.onDesync?.(this.stateHash, msg.stateHash, msg.stateVersion)
          this.sendResync()
        }
        break
      case 'pong': {
        const rtt = Math.max(0, this.now() - msg.sentAtMs)
        this.lastRttMs = rtt
        this.options.onRtt?.(rtt)
        break
      }
      case 'error':
        this.options.onError?.(msg.code, msg.message)
        break
    }
    return msg
  }
}
