import { describe, expect, it, vi } from 'vitest'
import worker, { createWorkerHandler } from './index'
import { freshDocument } from '../lib/save'
import { projectSyncSave, type SyncSave } from '../lib/cloudSync'
import { type CloudSaveRow, type CloudSaveStore } from './cloudSyncStore'
import { routeCloudSyncRequest, SESSION_PATH, CLOUD_SYNC_PATH, SESSION_COOKIE } from './cloudSyncGateway'
const origin = 'https://one-more.local.test'
const aToken = 'a'.repeat(64), bToken = 'b'.repeat(64), guestToken = 'c'.repeat(64)
function fixture() {
  const rows = new Map<string, CloudSaveRow>()
  const active = new Set(['a', 'b'])
  const store: CloudSaveStore = {
    async read(id) { return structuredClone(rows.get(id) ?? null) },
    async compareAndSwapActiveAccount(id, revision, document: SyncSave) {
      if (!active.has(id)) return 'account-deleted'
      if ((rows.get(id)?.revision ?? null) !== revision) return 'stale'
      rows.set(id, { revision: (revision ?? 0) + 1, document: structuredClone(document) })
      return 'saved'
    },
    async deleteWithAccount(id) { active.delete(id); rows.delete(id) },
  }
  const authenticate = vi.fn(async (token: unknown) => {
    if (token === aToken) return { accountId: 'a', displayName: 'Alice', guest: false }
    if (token === bToken) return { accountId: 'b', displayName: 'Bob', guest: false }
    if (token === guestToken) return { accountId: 'guest', displayName: 'Guest', guest: true }
    throw new Error('expired/revoked')
  })
  return { rows, authenticate, store, services: { enabled: true, authenticate, store } }
}
const data = (accountId = 'a') => ({ expectedAccountId: accountId, baseline: null, local: projectSyncSave(freshDocument()) })
const get = (token = aToken) => new Request(origin + SESSION_PATH, { headers: { Cookie: SESSION_COOKIE + '=' + token } })
const post = (body: unknown, token = aToken, requestOrigin = origin) => new Request(origin + CLOUD_SYNC_PATH, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Origin: requestOrigin, Cookie: SESSION_COOKIE + '=' + token } })
describe('disabled authenticated cloud-save request adapter', () => {
  it('defaults disabled and never touches auth/storage, unrelated routes remain untouched', async () => {
    const f = fixture()
    expect((await routeCloudSyncRequest(get(), { ...f.services, enabled: false }))?.status).toBe(404)
    expect((await routeCloudSyncRequest(post(data())))?.status).toBe(404)
    expect(await routeCloudSyncRequest(new Request(origin + '/assets/app.js'), f.services)).toBeNull()
    expect(f.authenticate).not.toHaveBeenCalled()
    expect(f.rows.size).toBe(0)
    const assets = { ASSETS: { fetch: vi.fn(async () => new Response('asset')) } }
    expect((await worker.fetch(get(), assets)).status).toBe(404)
    expect(assets.ASSETS.fetch).not.toHaveBeenCalled()
    const injected = await createWorkerHandler(f.services).fetch(get(), assets)
    expect(await injected.json()).toEqual({ accountId: 'a', displayName: 'Alice', guest: false })
  })
  it('reads whitelisted principal only, rejects malformed/expired and duplicate cookies', async () => {
    const f = fixture()
    const session = await routeCloudSyncRequest(get(), f.services)
    expect(session?.headers.get('cache-control')).toBe('no-store')
    expect(await session?.json()).toEqual({ accountId: 'a', displayName: 'Alice', guest: false })
    expect((await routeCloudSyncRequest(get('bad'), f.services))?.status).toBe(401)
    const duplicate = new Request(origin + SESSION_PATH, { headers: { Cookie: SESSION_COOKIE + '=' + aToken + '; ' + SESSION_COOKIE + '=' + bToken } })
    expect((await routeCloudSyncRequest(duplicate, f.services))?.status).toBe(401)
  })
  it('rejects CSRF, guest, account-switch races and unknown body fields before writes', async () => {
    const f = fixture()
    expect((await routeCloudSyncRequest(post(data(), aToken, 'https://not-owner.test'), f.services))?.status).toBe(403)
    expect((await routeCloudSyncRequest(post(data('guest'), guestToken), f.services))?.status).toBe(403)
    expect((await routeCloudSyncRequest(post(data('b')), f.services))?.status).toBe(409)
    expect((await routeCloudSyncRequest(post({ ...data(), accountId: 'b' }), f.services))?.status).toBe(400)
    expect(f.rows.size).toBe(0)
    f.authenticate.mockResolvedValueOnce({ accountId: 'a', displayName: 'Alice', guest: false }).mockResolvedValueOnce({ accountId: 'b', displayName: 'Bob', guest: false })
    expect((await routeCloudSyncRequest(post(data()), f.services))?.status).toBe(409)
    expect(f.rows.size).toBe(0)
  })
  it('enforces request stream byte cap and an actual two-device sync isolated by verified principal', async () => {
    const f = fixture()
    const oversized = await routeCloudSyncRequest(post({ ...data(), filler: '😀'.repeat(40_000) }), f.services)
    expect(oversized?.status).toBe(413)
    const first = await routeCloudSyncRequest(post(data()), f.services)
    const result = await first?.json()
    expect(result).toMatchObject({ status: 'saved', row: { revision: 1 } })
    const local = structuredClone(result.row.document)
    local.progress.wave = 5
    const second = await routeCloudSyncRequest(post({ expectedAccountId: 'a', baseline: result.row, local }), f.services)
    expect(await second?.json()).toMatchObject({ status: 'saved', row: { revision: 2, document: { progress: { wave: 5 } } } })
    expect(f.rows.has('b')).toBe(false)
    expect((await routeCloudSyncRequest(post(data('a'), bToken), f.services))?.status).toBe(409)
    await f.store.deleteWithAccount('a')
    const late = await routeCloudSyncRequest(post(data()), f.services)
    expect(await late?.json()).toEqual({ status: 'account-deleted' })
    expect(f.rows.has('a')).toBe(false)
  })
})
