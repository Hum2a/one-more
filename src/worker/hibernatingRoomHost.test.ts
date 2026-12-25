import { describe, expect, it, vi } from 'vitest'
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import { HibernatingRoomHost, type HibernationSocket, type RoomStorage, type RoomContext } from './hibernatingRoomHost'
import type { TransportState } from './matchRoomTransport'
class Socket implements HibernationSocket {
  attachment: unknown
  frames: string[] = []
  closed: (number | undefined)[] = []
  serializeAttachment(value: unknown) { this.attachment = structuredClone(value) }
  deserializeAttachment() { return structuredClone(this.attachment) }
  send(value: string) { this.frames.push(value) }
  close(code?: number) { this.closed.push(code) }
}
class MemoryStorage implements RoomStorage {
  state?: TransportState
  alarm?: number
  failNext = false
  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    const old = structuredClone(this.state), alarm = this.alarm
    try { return await fn() } catch (error) { this.state = old; this.alarm = alarm; throw error }
  }
  async get<T>(): Promise<T | undefined> { return structuredClone(this.state) as T | undefined }
  async put<T>(_: string, value: T) { if (this.failNext) { this.failNext = false; throw new Error('synthetic storage failure') }; this.state = structuredClone(value) as TransportState }
  async setAlarm(time: number) { this.alarm = time }
  async deleteAlarm() { this.alarm = undefined }
}
const cfg = { seed: 88, p1Team: ['joker'], p2Team: ['fox'] }
const origin = 'https://one-more.test'
const hello = JSON.stringify({ type: 'hello', protocolVersion: 1, contentVersion: CONTENT_VERSION, contentHash: CONTENT_HASH })
const request = (actor: string, requestOrigin = origin) => new Request(origin + '/room', { headers: { Upgrade: 'websocket', Origin: requestOrigin, Cookie: 'fixture=' + actor } })
function fixture() {
  const storage = new MemoryStorage()
  const sockets: Socket[] = []
  let now = 1000
  const revoked = new Set<string>()
  const ctx: RoomContext = { storage, acceptWebSocket(socket) { sockets.push(socket as Socket) }, getWebSockets() { return sockets } }
  const access = {
    enabled: true,
    authenticate: vi.fn(async (req: Request) => {
      const accountId = req.headers.get('Cookie')?.slice('fixture='.length) ?? ''
      if (!['a', 'b', 'outsider'].includes(accountId)) throw new Error('invalid')
      return { accountId, grantId: 'proof-' + accountId, expiresAtMs: 200000 }
    }),
    async stillAuthorized(accountId: string) { return !revoked.has(accountId) },
  }
  const makeHost = () => new HibernatingRoomHost(ctx, access, () => now)
  const pair = () => ({ client: new Socket(), server: new Socket() })
  return { storage, sockets, ctx, access, makeHost, pair, revoked, setNow(ms: number) { now = ms } }
}
describe('unbound room host persistence + hibernation adapter', () => {
  it('defaults disabled, checks upgrade origin + trusted membership before pair creation', async () => {
    const f = fixture(), disabled = new HibernatingRoomHost(f.ctx), factory = vi.fn(f.pair)
    expect(await disabled.accept(request('a'), factory)).toEqual({ status: 404 })
    await expect(disabled.initialize(cfg, ['a', 'b'], 'casual')).rejects.toThrow('disabled')
    const host = f.makeHost()
    await host.initialize(cfg, ['a', 'b'], 'casual')
    expect(await host.accept(request('a', 'https://untrusted.test'), factory)).toEqual({ status: 403 })
    expect(await host.accept(request('outsider'), factory)).toEqual({ status: 403 })
    expect(factory).not.toHaveBeenCalled()
    expect(f.sockets).toHaveLength(0)
  })
  it('persists before outbound delivery and restores attachment/authority after hibernation', async () => {
    const f = fixture()
    let host = f.makeHost()
    await host.initialize(cfg, ['a', 'b'], 'ranked')
    expect((await host.accept(request('a'), f.pair)).status).toBe(101)
    expect((await host.accept(request('b'), f.pair)).status).toBe(101)
    const [a, b] = f.sockets
    await host.webSocketMessage(a!, hello)
    // Recreate the host: the durable storage and server-controlled attachments survive.
    host = f.makeHost()
    await host.webSocketMessage(b!, hello)
    expect(f.storage.state?.match.lifecycle).toBe('in-progress')
    expect(f.storage.alarm).toBe(46000)
    const initial = structuredClone(f.storage.state)
    const active = f.storage.state?.match.state.activePlayer === 'p1' ? a! : b!
    const raw = JSON.stringify({ type: 'action', clientActionId: 'once', action: { type: 'guard' }, expectedVersion: initial?.match.state.stateVersion })
    const beforeFrames = active.frames.length
    f.storage.failNext = true
    await expect(host.webSocketMessage(active, raw)).rejects.toThrow('storage failure')
    expect(f.storage.state).toEqual(initial)
    expect(active.frames.length).toBe(beforeFrames)
    await host.webSocketMessage(active, raw)
    expect(f.storage.state?.match.state.stateVersion).toBeGreaterThan(initial!.match.state.stateVersion)
    expect(active.frames.length).toBeGreaterThan(beforeFrames)
  })
  it('abandons a not-ready match after grace without a false winner', async () => {
    const f = fixture(), host = f.makeHost()
    await host.initialize(cfg, ['a', 'b'], 'casual')
    expect(f.storage.alarm).toBe(16000)
    await host.accept(request('a'), f.pair)
    await host.webSocketMessage(f.sockets[0]!, hello)
    f.setNow(16000)
    await f.makeHost().alarm()
    expect(f.storage.state?.match.lifecycle).toBe('abandoned')
    expect(f.storage.state?.match.state.winner).toBeNull()
    expect(f.storage.alarm).toBeUndefined()
  })
  it('fails closed before sending state to a revoked opponent', async () => {
    const f = fixture(), host = f.makeHost()
    await host.initialize(cfg, ['a', 'b'], 'ranked')
    await host.accept(request('a'), f.pair)
    await host.accept(request('b'), f.pair)
    const [a, b] = f.sockets
    await host.webSocketMessage(a!, hello)
    await host.webSocketMessage(b!, hello)
    const player = f.storage.state?.match.state.activePlayer
    const active = player === 'p1' ? a! : b!
    const revoked = active === a ? b! : a!
    f.revoked.add(active === a ? 'b' : 'a')
    const before = revoked.frames.length
    await host.webSocketMessage(active, JSON.stringify({ type: 'action', action: { type: 'guard' }, clientActionId: 'one', expectedVersion: f.storage.state?.match.state.stateVersion }))
    expect(revoked.frames.length).toBe(before)
    expect(revoked.closed).toContain(4401)
  })
  it('rejects revoked inbound and outbound sockets, persists disconnect alarm and forfeits from alarm', async () => {
    const f = fixture(), host = f.makeHost()
    await host.initialize(cfg, ['a', 'b'], 'ranked')
    await host.accept(request('a'), f.pair)
    await host.accept(request('b'), f.pair)
    const [a, b] = f.sockets
    await host.webSocketMessage(a!, hello)
    await host.webSocketMessage(b!, hello)
    f.revoked.add('a')
    f.setNow(2000)
    await host.webSocketMessage(a!, JSON.stringify({ type: 'forfeit', clientActionId: 'not-authorized' }))
    expect(a?.closed).toContain(4401)
    const terminal = f.storage.state?.match.state.winner
    expect(terminal).toBeNull()
    expect(f.storage.alarm).toBe(17000)
    f.setNow(17000)
    await f.makeHost().alarm()
    expect(f.storage.state?.match.state.winner).toBe('p2')
    expect(b!.frames.at(-1)).toContain('"winner":"p2"')
  })
})
