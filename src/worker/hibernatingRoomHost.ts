/** Unbound adapter for a SQLite-backed Durable Object's storage and hibernation
 * WebSocket APIs. No namespace, migration, public URL or credential is created.
 * Cloudflare runtime contract:
 * https://developers.cloudflare.com/durable-objects/best-practices/websockets/
 * https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/
 */
import { MatchRoomTransport, type SocketFrame, type TransportState } from './matchRoomTransport'
import type { HotseatConfig } from '../multiplayer/hotseat'

/** SQLite-backed storage supports async transactions and direct storage calls
 * within the callback. The snapshot and next alarm commit together. */
export interface RoomStorage {
  transaction<T>(fn: () => Promise<T>): Promise<T>
  get<T>(key: string): Promise<T | undefined>
  put<T>(key: string, value: T): Promise<void>
  setAlarm(time: number): Promise<void>
  deleteAlarm(): Promise<void>
}
export interface HibernationSocket {
  serializeAttachment(value: unknown): void
  deserializeAttachment(): unknown
  send(value: string): void
  close(code?: number): void
}
export interface RoomContext {
  storage: RoomStorage
  acceptWebSocket(socket: HibernationSocket): void
  getWebSockets(): HibernationSocket[]
}
export interface VerifiedRoomAccess {
  enabled: boolean
  /** Verify the HTTPS cookie, membership, expiry/revocation and room scope;
   * never infer identity from a raw request header or URL parameter. */
  authenticate(request: Request): Promise<{ accountId: string; grantId: string; expiresAtMs: number }>
  /** Re-check an opaque server-side grant ID on each inbound message. */
  stillAuthorized(accountId: string, grantId: string): Promise<boolean>
}
interface Pair { client: HibernationSocket; server: HibernationSocket }
interface Attachment { socketId: string; accountId: string; grantId: string; expiresAtMs: number }
const STORAGE_KEY = 'match-room/v1'
function attachmentOf(socket: HibernationSocket): Attachment | null {
  try {
    const value = socket.deserializeAttachment() as Partial<Attachment> | null
    return value && typeof value.socketId === 'string' && typeof value.accountId === 'string' && typeof value.grantId === 'string' &&
      typeof value.expiresAtMs === 'number' && Number.isSafeInteger(value.expiresAtMs) ? value as Attachment : null
  } catch { return null }
}
const idOf = (socket: HibernationSocket) => attachmentOf(socket)?.socketId ?? null
export class HibernatingRoomHost {
  private readonly ctx: RoomContext
  private readonly access: VerifiedRoomAccess
  private readonly now: () => number
  // Serial per incarnation. Durable Objects can hibernate only while no work
  // is pending; cross-incarnation state lives in durable transactions.
  private queue: Promise<unknown> = Promise.resolve()
  constructor(ctx: RoomContext, access: VerifiedRoomAccess = { enabled: false, async authenticate() { throw new Error('Disabled') }, async stillAuthorized() { return false } }, now: () => number = Date.now) {
    this.ctx = ctx; this.access = access; this.now = now
  }
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.queue.then(fn)
    this.queue = result.catch(() => undefined)
    return result
  }
  /** Internal trusted creation only, never a public request handler. */
  initialize(config: HotseatConfig, accountIds: [string, string], mode: 'casual' | 'ranked'): Promise<void> {
    if (!this.access.enabled) return Promise.reject(new Error('Room host disabled'))
    return this.serial(() => this.ctx.storage.transaction(async () => {
      if (await this.ctx.storage.get<TransportState>(STORAGE_KEY)) throw new Error('Room already initialized')
      const room = MatchRoomTransport.create(config, accountIds, mode, this.now())
      await this.persist(room)
    }))
  }
  private async persist(room: MatchRoomTransport): Promise<void> {
    const next = room.nextAlarmMs()
    // No network I/O in transaction. Persist state and alarm before delivering
    // to sockets. If storage fails, no new gameplay frame may escape.
    await Promise.all([this.ctx.storage.put(STORAGE_KEY, room.serialize()),
      next === undefined ? this.ctx.storage.deleteAlarm() : this.ctx.storage.setAlarm(next)])
  }
  private mutate<T>(change: (room: MatchRoomTransport) => T): Promise<T> {
    return this.ctx.storage.transaction(async () => {
      const state = await this.ctx.storage.get<TransportState>(STORAGE_KEY)
      if (!state) throw new Error('Room unavailable')
      const room = new MatchRoomTransport(state)
      const result = change(room)
      await this.persist(room)
      return result
    })
  }
  private async deliver(frames: SocketFrame[]): Promise<void> {
    const sockets = this.ctx.getWebSockets()
    for (const frame of frames) {
      const socket = sockets.find((candidate) => idOf(candidate) === frame.socketId)
      if (!socket) continue
      const attachment = attachmentOf(socket)
      if (frame.message && (!attachment || attachment.expiresAtMs <= this.now() ||
        !await this.access.stillAuthorized(attachment.accountId, attachment.grantId).catch(() => false))) {
        await this.mutate((room) => room.disconnect(frame.socketId, this.now()))
        socket.close(4401)
        continue
      }
      try {
        if (frame.message) socket.send(JSON.stringify(frame.message))
        if (frame.closeCode) socket.close(frame.closeCode)
      } catch {
        // Closed sockets are recovered by close callback/grace, not logs.
      }
    }
  }
  /** Caller wraps successful client socket in Cloudflare Response status 101.
   * Pair factory executes only after authentication and durable admission.
   */
  async accept(request: Request, createPair: () => Pair): Promise<{ status: 101; client: HibernationSocket } | { status: 400 | 403 | 404 }> {
    if (!this.access.enabled) return { status: 404 }
    const url = new URL(request.url)
    if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return { status: 400 }
    if (url.protocol !== 'https:' || request.headers.get('Origin') !== url.origin) return { status: 403 }
    let principal: Awaited<ReturnType<VerifiedRoomAccess['authenticate']>>
    try { principal = await this.access.authenticate(request) } catch { return { status: 403 } }
    if (!principal.accountId || !principal.grantId || principal.expiresAtMs <= this.now() || !Number.isSafeInteger(principal.expiresAtMs)) return { status: 403 }
    return this.serial(async () => {
      let connection: ReturnType<MatchRoomTransport['connect']>
      try { connection = await this.mutate((room) => room.connect(principal.accountId, this.now())) } catch { return { status: 403 as const } }
      let pair: Pair
      try {
        pair = createPair()
        this.ctx.acceptWebSocket(pair.server)
        pair.server.serializeAttachment({ socketId: connection.socketId, accountId: principal.accountId, grantId: principal.grantId, expiresAtMs: principal.expiresAtMs })
      } catch (error) {
        await this.mutate((room) => room.disconnect(connection.socketId, this.now()))
        throw error
      }
      await this.deliver(connection.frames)
      return { status: 101 as const, client: pair.client }
    })
  }
  webSocketMessage(socket: HibernationSocket, raw: string | ArrayBuffer): Promise<void> {
    return this.serial(async () => {
      if (!this.access.enabled) { socket.close(1008); return }
      const attachment = attachmentOf(socket)
      if (!attachment) { socket.close(1008); return }
      const id = attachment.socketId
      if (attachment.expiresAtMs <= this.now() || !await this.access.stillAuthorized(attachment.accountId, attachment.grantId).catch(() => false)) {
        await this.mutate((room) => room.disconnect(id, this.now()))
        socket.close(4401)
        return
      }
      if (typeof raw !== 'string') {
        await this.mutate((room) => room.disconnect(id, this.now()))
        socket.close(1003)
        return
      }
      const frames = await this.mutate((room) => room.receive(id, raw, this.now()))
      await this.deliver(frames)
    })
  }
  webSocketClose(socket: HibernationSocket, code: number): Promise<void> {
    return this.serial(async () => {
      const id = idOf(socket)
      if (id && this.access.enabled) await this.mutate((room) => room.disconnect(id, this.now()))
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) socket.close(code)
      else socket.close()
    })
  }
  webSocketError(socket: HibernationSocket): Promise<void> { return this.webSocketClose(socket, 1011) }
  alarm(): Promise<void> {
    return this.serial(async () => {
      if (!this.access.enabled) return
      await this.deliver(await this.mutate((room) => room.alarm(this.now())))
    })
  }
}
