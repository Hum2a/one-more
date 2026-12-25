import { applyCloudSave, projectSyncSave, type SyncChoice } from './cloudSync'
import { canonicalize, type SaveDocument } from './save'
import type { CloudSaveRow, CloudSyncRequest, CloudSyncResult } from '../worker/cloudSyncStore'

export interface CloudIdentity { accountId: string; displayName: string; guest: boolean }
/** Implementation must use a verified account session; never persist credentials.
 * expectedAccountId is an anti-race precondition, NOT authentication/authority.
 */
export interface CloudSyncTransport {
  getSession(signal: AbortSignal): Promise<CloudIdentity | null>
  sync(request: CloudSyncRequest, expectedAccountId: string, signal: AbortSignal): Promise<CloudSyncResult>
}
export interface SyncCheckpoint { accountId: string; baseline: CloudSaveRow | null; lastSyncedAt: number | null }
export interface CheckpointStore { load(): Promise<SyncCheckpoint | null>; write(checkpoint: SyncCheckpoint | null): Promise<void> }
export interface SyncLocal { document: SaveDocument | null; safeToSync: boolean; online: boolean }
export type SyncStatus = 'unavailable' | 'signed-out' | 'disabled' | 'offline' | 'waiting' | 'syncing' | 'synced' | 'conflict' | 'error'
export interface SyncView { status: SyncStatus; identity: CloudIdentity | null; enabled: boolean; lastSyncedAt: number | null; conflictPaths: string[]; message: string }
export const EMPTY_SYNC_VIEW: SyncView = { status: 'unavailable', identity: null, enabled: false, lastSyncedAt: null, conflictPaths: [], message: 'Cloud sync is unavailable until account services are connected. Local saves still work.' }

/** Reject malformed server snapshots, including unknown fields and injected data;
 * the adapter only returns canonical projected save content, never credentials. */
export function validCloudRow(value: unknown): value is CloudSaveRow {
  if (!value || typeof value !== 'object') return false
  const row = value as CloudSaveRow
  if (!Number.isSafeInteger(row.revision) || row.revision < 1 || !row.document || typeof row.document !== 'object') return false
  try { return canonicalize(row.document) === canonicalize(projectSyncSave(row.document)) } catch { return false }
}

/** Lifecycle controller; no fetch URLs, timers, token storage or global accounts.
 * Caller wakes it after a local save, reconnect, focus, or user action. */
export class CloudSyncClient {
  private view: SyncView = EMPTY_SYNC_VIEW
  private checkpoint: SyncCheckpoint | null = null
  private conflict: { row: CloudSaveRow; snapshot: string } | null = null
  private epoch = 0
  private busy = false
  private abort: AbortController | null = null
  private writeChain = Promise.resolve()
  private active = true
  readonly transport: CloudSyncTransport
  readonly store: CheckpointStore
  readonly local: () => SyncLocal
  readonly apply: (document: SaveDocument) => boolean
  readonly notify: (view: SyncView) => void
  readonly now: () => number

  constructor(options: { transport: CloudSyncTransport; store: CheckpointStore; local: () => SyncLocal; apply: (document: SaveDocument) => boolean; notify: (view: SyncView) => void; now?: () => number }) {
    this.transport = options.transport; this.store = options.store; this.local = options.local; this.apply = options.apply; this.notify = options.notify; this.now = options.now ?? Date.now
  }
  get status(): SyncView { return this.view }
  private update(patch: Partial<SyncView>) { if (!this.active) return; this.view = { ...this.view, ...patch }; this.notify(this.view) }
  private persist() { const value = this.checkpoint; this.writeChain = this.writeChain.catch(() => {}).then(() => this.store.write(value)); return this.writeChain }
  private invalidate() { this.epoch++; this.abort?.abort(); this.busy = false; this.conflict = null }
  async start() {
    const epoch = this.epoch
    try {
      const value = await this.store.load()
      if (!this.active || epoch !== this.epoch) return
      this.checkpoint = value && typeof value.accountId === 'string' && value.accountId && (value.lastSyncedAt === null || (Number.isFinite(value.lastSyncedAt) && value.lastSyncedAt >= 0 && value.lastSyncedAt <= 8.64e15)) && (value.baseline === null || validCloudRow(value.baseline)) ? value : null
    } catch { /* checkpoint unavailable; opt in afresh */ }
    if (this.active && this.checkpoint) this.update({ enabled: true, status: 'waiting', lastSyncedAt: this.checkpoint.lastSyncedAt, message: 'Checking saved cloud sync consent against the current session.' })
    if (this.active) await this.tick()
  }
  async disable() {
    this.invalidate(); this.checkpoint = null
    this.update({ enabled: false, status: this.view.identity ? 'disabled' : 'signed-out', conflictPaths: [], lastSyncedAt: null, message: 'Cloud sync is off. The local save is unchanged.' })
    try { await this.persist() } catch { this.update({ message: 'Cloud sync is off for this session; local preference storage could not be updated.' }) }
  }
  async enable() {
    if (!this.view.identity || this.view.identity.guest || !this.active || !this.local().online) return
    const identity = this.view.identity
    this.invalidate(); this.checkpoint = { accountId: identity.accountId, baseline: null, lastSyncedAt: null }
    this.update({ status: 'waiting', enabled: true, conflictPaths: [], lastSyncedAt: null, message: 'Cloud sync enabled for this account. Checking the cloud copy.' })
    try { await this.persist() } catch { await this.disable(); return }
    await this.tick()
  }
  dispose() { this.active = false; this.invalidate() }

  async tick(choice?: SyncChoice) {
    if (!this.active || this.busy) return
    if (!this.local().online) { this.update({ status: 'offline', message: 'Offline. Progress is saved locally; sync will retry when connected.' }); return }
    this.busy = true
    const epoch = this.epoch
    const abort = new AbortController(); this.abort = abort
    const current = () => this.active && this.epoch === epoch && !abort.signal.aborted
    try {
      const identity = await this.transport.getSession(abort.signal)
      if (!current()) return
      if (!identity || identity.guest || (this.checkpoint && identity.accountId !== this.checkpoint.accountId)) {
        this.checkpoint = null; this.conflict = null; await this.persist()
        if (!current()) return
        this.update({ identity, enabled: false, lastSyncedAt: null, conflictPaths: [], status: identity && !identity.guest ? 'disabled' : 'signed-out', message: identity?.guest ? 'Upgrade your guest account before enabling cloud sync.' : identity ? 'Cloud sync is off for this account. Enable it explicitly to share this local save.' : 'Sign in to enable cloud sync. Your local save is unchanged.' }); return
      }
      if (!this.checkpoint) { this.update({ identity, enabled: false, status: 'disabled', message: 'Cloud sync is off. Enable to share your local progress with this account.' }); return }
      this.update({ identity, enabled: true, lastSyncedAt: this.checkpoint.lastSyncedAt })
      const local = this.local()
      if (!local.safeToSync || !local.document) { this.update({ status: 'waiting', message: 'Waiting until the battle ends and local save is ready.' }); return }
      const snapshot = canonicalize(projectSyncSave(local.document))
      if (this.conflict && !choice && this.conflict.snapshot === snapshot) { this.update({ status: 'conflict', message: 'Local and cloud progress differ. Choose which conflicting changes to keep.' }); return }
      if (this.conflict && this.conflict.snapshot !== snapshot) { this.conflict = null; this.update({ conflictPaths: [] }) }
      if (choice && (!this.conflict || this.conflict.snapshot !== snapshot)) {
        this.conflict = null; this.update({ conflictPaths: [] }); choice = undefined
      }
      this.update({ status: 'syncing', message: 'Syncing save…' })
      const result = await this.transport.sync({ baseline: this.checkpoint.baseline, local: projectSyncSave(local.document), ...(choice && this.conflict ? { resolution: { revision: this.conflict.row.revision, choice } } : {}) }, identity.accountId, abort.signal)
      if (!current()) return
      // Never accept responses after account change, disable, or entering battle;
      // retain old baseline so the next safe attempt merges against current cloud.
      const latest = this.local()
      if (!latest.safeToSync || !latest.document || canonicalize(projectSyncSave(latest.document)) !== snapshot) { this.conflict = null; this.update({ status: 'waiting', conflictPaths: [], message: 'Local progress changed during sync. Will retry safely.' }); return }
      if (result.status === 'account-deleted') { await this.disable(); return }
      if (result.status === 'conflict' || (result.status === 'stale' && result.current)) {
        const row = result.current
        if (!validCloudRow(row)) throw new Error('Invalid cloud response')
        this.conflict = { row, snapshot }; this.update({ status: 'conflict', conflictPaths: result.status === 'conflict' ? result.conflicts.map((entry) => entry.path) : ['cloud revision changed'], message: 'Local and cloud progress differ. Choose which conflicting changes to keep.' }); return
      }
      if (result.status === 'stale') { await this.disable(); this.update({ message: 'Cloud copy was removed. Sync is off; your local save is unchanged.' }); return }
      if (result.status !== 'saved' || !validCloudRow(result.row)) throw new Error('Invalid cloud response')
      // A session refresh before applying prevents old account results after a cookie swap.
      const confirmed = await this.transport.getSession(abort.signal)
      if (!current()) return
      if (!confirmed || confirmed.accountId !== identity.accountId || confirmed.guest) { await this.disable(); this.update({ identity: confirmed, status: confirmed && !confirmed.guest ? 'disabled' : 'signed-out' }); return }
      const afterAuth = this.local()
      if (!afterAuth.safeToSync || !afterAuth.document || canonicalize(projectSyncSave(afterAuth.document)) !== snapshot || !this.apply(applyCloudSave(afterAuth.document, result.row.document))) { this.update({ status: 'waiting', message: 'Local progress changed during sync. Will retry safely.' }); return }
      this.checkpoint = { accountId: identity.accountId, baseline: result.row, lastSyncedAt: this.now() }; this.conflict = null
      await this.persist(); if (!current()) return
      this.update({ status: 'synced', lastSyncedAt: this.checkpoint.lastSyncedAt, conflictPaths: [], message: 'Saved to cloud.' })
    } catch { if (current()) this.update({ status: this.local().online ? 'error' : 'offline', message: 'Cloud sync unavailable. Local progress is safe; retry when connected.' }) }
    finally { if (current()) { this.busy = false; this.abort = null } }
  }
}
