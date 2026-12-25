import { canonicalize } from '../lib/save'
import { mergeSyncSaves, projectSyncSave, type SyncChoice, type SyncSave, type SyncConflict } from '../lib/cloudSync'

export interface CloudSaveRow { revision: number; document: SyncSave }
export const MAX_SYNC_BYTES = 128 * 1024

/** Implementations MUST atomically verify account existence, compare revision,
 * and write. Never recreate a deleted account or write on account ID alone.
 * The trusted auth service supplies accountId; it is not accepted from JSON.
 */
export interface CloudSaveStore {
  read(accountId: string): Promise<CloudSaveRow | null>
  compareAndSwapActiveAccount(accountId: string, expectedRevision: number | null, document: SyncSave): Promise<'saved' | 'stale' | 'account-deleted'>
  deleteWithAccount(accountId: string): Promise<void>
}
export type CloudSyncResult =
  | { status: 'saved'; row: CloudSaveRow }
  | { status: 'conflict'; current: CloudSaveRow; conflicts: SyncConflict[]; merged: SyncSave }
  | { status: 'stale'; current: CloudSaveRow | null }
  | { status: 'account-deleted' }

export interface CloudSyncRequest {
  /** Baseline last acknowledged to this device (null on initial upload). */
  baseline: CloudSaveRow | null
  local: SyncSave
  /** Explicit conflict choice tied to the server revision displayed to user. */
  resolution?: { revision: number; choice: SyncChoice }
}

function enforceSize(value: unknown): void {
  if (new TextEncoder().encode(canonicalize(value)).byteLength > MAX_SYNC_BYTES) throw new Error('Cloud save exceeds 128 KiB.')
}

/** Transport adapter must validate the request body cap before JSON parsing and
 * authenticate/authorize the account in the same request. Offline retry is safe:
 * once applied, a repeated identical upload returns the existing revision.
 */
export async function syncAccountSave(store: CloudSaveStore, verifiedAccountId: string, request: CloudSyncRequest): Promise<CloudSyncResult> {
  if (!verifiedAccountId) throw new Error('Verified account required.')
  enforceSize(request)
  const local = projectSyncSave(request.local)
  const current = await store.read(verifiedAccountId)
  if (!current) {
    // A previously synced client must never recreate a cleared cloud document.
    if (request.baseline) return { status: 'stale', current: null }
    const status = await store.compareAndSwapActiveAccount(verifiedAccountId, null, local)
    if (status === 'saved') return { status, row: { revision: 1, document: local } }
    if (status === 'account-deleted') return { status }
    return { status: 'stale', current: await store.read(verifiedAccountId) }
  }
  if (canonicalize(local) === canonicalize(current.document)) return { status: 'saved', row: current }
  if (request.baseline && request.baseline.revision > current.revision) return { status: 'stale', current }
  if (request.resolution && request.resolution.revision !== current.revision) return { status: 'stale', current }
  if (!request.baseline) {
    if (!request.resolution) return { status: 'conflict', current, conflicts: [{ path: 'initial-import' }], merged: local }
    if (request.resolution.choice === 'keep-cloud') return { status: 'saved', row: current }
  }
  const merged = request.baseline ? mergeSyncSaves(request.baseline.document, local, current.document, request.resolution?.choice) : { document: local, conflicts: [] }
  if (merged.conflicts.length && !request.resolution) return { status: 'conflict', current, conflicts: merged.conflicts, merged: merged.document }
  enforceSize(merged.document)
  if (canonicalize(merged.document) === canonicalize(current.document)) return { status: 'saved', row: current }
  const status = await store.compareAndSwapActiveAccount(verifiedAccountId, current.revision, merged.document)
  if (status === 'saved') return { status, row: { revision: current.revision + 1, document: merged.document } }
  if (status === 'account-deleted') return { status }
  return { status: 'stale', current: await store.read(verifiedAccountId) }
}
