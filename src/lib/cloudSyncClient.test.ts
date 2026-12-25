import { describe, expect, it } from 'vitest'
import { CloudSyncClient, type CloudIdentity, type CloudSyncTransport, type SyncCheckpoint, type SyncLocal } from './cloudSyncClient'
import { freshDocument } from './save'
import { type SyncSave } from './cloudSync'
import { syncAccountSave, type CloudSaveRow, type CloudSaveStore, type CloudSyncResult } from '../worker/cloudSyncStore'

class SyntheticStore implements CloudSaveStore {
  readonly rows = new Map<string, CloudSaveRow>()
  async read(id: string) { return structuredClone(this.rows.get(id) ?? null) }
  async compareAndSwapActiveAccount(id: string, revision: number | null, doc: SyncSave) {
    const before = this.rows.get(id)?.revision ?? null
    if (before !== revision) return 'stale' as const
    this.rows.set(id, { revision: (revision ?? 0) + 1, document: structuredClone(doc) }); return 'saved' as const
  }
  async deleteWithAccount(id: string) { this.rows.delete(id) }
}
function device(server = new SyntheticStore()) {
  let identity: CloudIdentity | null = { accountId: 'a', displayName: 'Synthetic A', guest: false }
  let checkpoint: SyncCheckpoint | null = null
  const local: SyncLocal = { document: freshDocument(), safeToSync: true, online: true }
  let writes = 0; let applies = 0
  const transport: CloudSyncTransport = { async getSession() { return identity }, async sync(req, expected) { writes++; if (identity?.accountId !== expected) throw Error('account changed'); return syncAccountSave(server, expected, req) } }
  const client = new CloudSyncClient({ transport, store: { async load() { return checkpoint }, async write(data) { checkpoint = structuredClone(data) } }, local: () => local,
    apply(doc) { applies++; local.document = doc; return true }, notify: () => {}, now: () => 1000 })
  return { server, local, client, transport, changeIdentity(next: CloudIdentity | null) { identity = next }, get writes() { return writes }, get applies() { return applies }, get checkpoint() { return checkpoint } }
}

describe('authenticated offline sync client', () => {
  it('defaults off, only sends after explicit opt-in and never stores a token', async () => {
    const d = device(); await d.client.start(); expect(d.client.status.status).toBe('disabled'); expect(d.writes).toBe(0)
    await d.client.enable(); expect(d.client.status.status).toBe('synced'); expect(d.client.status.lastSyncedAt).toBe(1000); expect(d.writes).toBe(1)
    expect(d.checkpoint?.accountId).toBe('a'); expect(JSON.stringify(d.checkpoint)).not.toMatch(/token|bearer/i)
    d.changeIdentity({ accountId: 'b', displayName: 'Synthetic B', guest: false }); await d.client.tick()
    expect(d.client.status.enabled).toBe(false); expect(d.checkpoint).toBeNull(); expect(d.server.rows.has('b')).toBe(false)
    d.changeIdentity(null); await d.client.tick(); expect(d.client.status.status).toBe('signed-out')
  })
  it('restores opt-in only for the verified account; guest sessions never upload', async () => {
    const d = device(); await d.client.start(); await d.client.enable()
    const saved = d.checkpoint; expect(saved).not.toBeNull()
    const newDoc = freshDocument(); newDoc.progress.wave = 4
    let local = newDoc; let persisted = saved
    const restored = new CloudSyncClient({ transport: d.transport, store: { async load() { return persisted }, async write(row) { persisted = row } }, local: () => ({ document: local, online: true, safeToSync: true }), apply(doc) { local = doc; return true }, notify: () => {} })
    await restored.start(); expect(restored.status.enabled).toBe(true); expect(restored.status.status).toBe('synced'); expect(local.progress.wave).toBe(4)
    d.changeIdentity({ accountId: 'a', guest: true, displayName: 'Guest' }); await restored.tick()
    expect(restored.status.enabled).toBe(false); expect(restored.status.status).toBe('signed-out'); expect(persisted).toBeNull()
    const writes = d.writes; await restored.enable(); expect(d.writes).toBe(writes)
  })
  it('lets a previously opted-in user turn consent off while offline after reload', async () => {
    const d = device(); await d.client.start(); await d.client.enable(); let checkpoint = d.checkpoint
    const client = new CloudSyncClient({ transport: d.transport, store: { async load() { return checkpoint }, async write(next) { checkpoint = next } }, local: () => ({ document: freshDocument(), online: false, safeToSync: true }), apply: () => { throw Error('must not apply') }, notify: () => {} })
    const writes = d.writes; await client.start(); expect(client.status.status).toBe('offline'); expect(client.status.enabled).toBe(true)
    await client.disable(); expect(checkpoint).toBeNull(); expect(client.status.enabled).toBe(false); expect(d.writes).toBe(writes)
  })
  it('converges separate devices after offline edits, keeping diagnostics local and never syncing mid-battle', async () => {
    const first = device(); const second = device(first.server)
    await first.client.start(); await first.client.enable()
    second.local.document!.settings.telemetryOptIn = true
    // An existing identical cloud snapshot means the second opt-in can acknowledge it.
    await second.client.start(); await second.client.enable()
    expect(second.client.status.status).toBe('synced')
    first.local.online = false; first.local.document!.settings.musicOn = true; const count = first.writes
    await first.client.tick(); expect(first.writes).toBe(count); expect(first.client.status.status).toBe('offline')
    second.local.safeToSync = false; second.local.document!.progress.wave = 8
    const before = second.writes; await second.client.tick(); expect(second.writes).toBe(before); expect(second.client.status.status).toBe('waiting')
    first.local.online = true; await first.client.tick(); second.local.safeToSync = true; await second.client.tick(); await first.client.tick()
    expect(first.local.document!.settings.musicOn).toBe(true); expect(first.local.document!.progress.wave).toBe(8)
    expect(second.local.document!.settings.musicOn).toBe(true); expect(second.local.document!.progress.wave).toBe(8)
    expect(second.local.document!.settings.telemetryOptIn).toBe(true)
  })
  it('prompts for conflicts without replacing local progress until explicitly resolved', async () => {
    const first = device(); const second = device(first.server)
    await first.client.start(); await first.client.enable(); await second.client.start(); await second.client.enable()
    first.local.document!.progress.wallet.yen = 100; second.local.document!.progress.wallet.yen = 200
    await first.client.tick(); await second.client.tick(); expect(second.client.status.status).toBe('conflict')
    expect(second.client.status.conflictPaths).toContain('progress.wallet'); expect(second.local.document!.progress.wallet.yen).toBe(200)
    await second.client.tick('keep-cloud'); expect(second.local.document!.progress.wallet.yen).toBe(100); expect(second.client.status.status).toBe('synced')
  })
  it('does not apply an in-flight response after disabling or changing local state', async () => {
    const d = device(); await d.client.start(); await d.client.enable()
    const original = d.transport.sync; let resolve!: (result: CloudSyncResult) => void; let entered!: () => void
    const started = new Promise<void>(r => { entered = r })
    d.transport.sync = async () => { entered(); return new Promise(r => { resolve = r }) }
    const previous = d.applies; const pending = d.client.tick(); await started; await d.client.disable()
    resolve({ status: 'saved', row: d.server.rows.get('a')! }); await pending
    expect(d.applies).toBe(previous); expect(d.client.status.enabled).toBe(false); expect(d.checkpoint).toBeNull()
    d.transport.sync = original
    await d.client.enable(); expect(d.client.status.status).toBe('synced')
    let unblock!: (result: CloudSyncResult) => void; let invoked!: () => void
    const reached = new Promise<void>(r => { invoked = r })
    d.transport.sync = async () => { invoked(); return new Promise(r => { unblock = r }) }
    const inflight = d.client.tick(); await reached; d.local.document!.progress.wave = 12; d.local.safeToSync = false
    unblock({ status: 'saved', row: d.server.rows.get('a')! }); await inflight
    expect(d.local.document!.progress.wave).toBe(12); expect(d.client.status.status).toBe('waiting')
  })
  it('handles cloud account removal without recreating it automatically', async () => {
    const d = device(); await d.client.start(); await d.client.enable(); await d.server.deleteWithAccount('a')
    await d.client.tick(); expect(d.client.status.enabled).toBe(false); expect(d.server.rows.has('a')).toBe(false)
  })
})
