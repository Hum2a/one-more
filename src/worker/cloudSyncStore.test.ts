import { describe, expect, it } from 'vitest'
import { freshDocument } from '../lib/save'
import { projectSyncSave, type SyncSave } from '../lib/cloudSync'
import { syncAccountSave, type CloudSaveRow, type CloudSaveStore } from './cloudSyncStore'

class MemoryStore implements CloudSaveStore {
  readonly active = new Set(['a','b'])
  private rows = new Map<string, CloudSaveRow>()
  async read(id: string) { return structuredClone(this.rows.get(id) ?? null) }
  async compareAndSwapActiveAccount(id: string, revision: number | null, document: SyncSave) {
    if (!this.active.has(id)) return 'account-deleted' as const
    const previous = this.rows.get(id)
    if ((previous?.revision ?? null) !== revision) return 'stale' as const
    this.rows.set(id, { revision: (revision ?? 0) + 1, document: structuredClone(document) })
    return 'saved' as const
  }
  async deleteWithAccount(id: string) { this.active.delete(id); this.rows.delete(id) }
}
const fresh = () => projectSyncSave(freshDocument())

describe('account-scoped cloud sync core', () => {
  it('converges two devices after offline edits and rejects stale conflict decisions', async () => {
    const store = new MemoryStore(); const initial = await syncAccountSave(store,'a',{ baseline: null, local: fresh() })
    expect(initial.status).toBe('saved'); if (initial.status !== 'saved') throw new Error('fixture')
    const base = initial.row; const phone = structuredClone(base.document); const desktop = structuredClone(base.document)
    phone.settings.musicOn = true; desktop.progress.wave = 5
    expect((await syncAccountSave(store,'a',{ baseline: base, local: phone })).status).toBe('saved')
    const merged = await syncAccountSave(store,'a',{ baseline: base, local: desktop })
    expect(merged.status).toBe('saved'); if (merged.status !== 'saved') throw new Error('fixture')
    expect(merged.row.document.settings.musicOn).toBe(true); expect(merged.row.document.progress.wave).toBe(5)
    expect(await syncAccountSave(store,'a',{ baseline: merged.row, local: merged.row.document })).toEqual(merged)
    const diverged = structuredClone(base.document); diverged.progress.wave = 9
    const collision = await syncAccountSave(store,'a',{ baseline: base, local: diverged })
    expect(collision.status).toBe('conflict')
    expect((await syncAccountSave(store,'a',{ baseline: base, local: diverged, resolution: { revision: 1, choice: 'keep-local' } })).status).toBe('stale')
    const resolved = await syncAccountSave(store,'a',{ baseline: base, local: diverged, resolution: { revision: merged.row.revision, choice: 'keep-cloud' } })
    expect(resolved).toEqual(merged)
  })
  it('isolates users and prevents delayed offline upload restoring deleted data', async () => {
    const store = new MemoryStore(); const local = fresh(); local.progress.wave = 3
    const created = await syncAccountSave(store,'a',{ baseline: null, local })
    expect(created.status).toBe('saved'); if (created.status !== 'saved') throw new Error('fixture')
    expect(await store.read('b')).toBeNull()
    const conflict = await syncAccountSave(store,'a',{ baseline: null, local: fresh() })
    expect(conflict.status).toBe('conflict')
    await store.deleteWithAccount('a'); expect(await store.read('a')).toBeNull()
    expect((await syncAccountSave(store,'a',{ baseline: created.row, local })).status).toBe('stale')
    expect((await syncAccountSave(store,'a',{ baseline: null, local })).status).toBe('account-deleted')
    expect(await store.read('a')).toBeNull()
    expect((await syncAccountSave(store,'b',{ baseline: null, local: fresh() })).status).toBe('saved')
  })
  it('rejects oversized payloads before storage', async () => {
    const store = new MemoryStore(); const local = fresh()
    local.progress.compendium = ['x'.repeat(140 * 1024)]
    await expect(syncAccountSave(store,'a',{ baseline: null, local })).rejects.toThrow(/128 KiB/)
    expect(await store.read('a')).toBeNull()
  })
})
