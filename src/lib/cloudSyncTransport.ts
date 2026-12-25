import { validCloudRow, type CloudIdentity, type CloudSyncTransport } from './cloudSyncClient'
import type { CloudSyncResult } from '../worker/cloudSyncStore'

/** Staged HTTP adapter. Requires explicit approved same-origin endpoint paths;
 * no route defaults and no bearer access. Server must use an HttpOnly session
 * and validate Origin/CSRF and expectedAccountId against its authenticated ID. */
export function createCookieCloudSyncTransport(config: { origin: string; sessionPath: string; syncPath: string; fetcher?: typeof fetch }): CloudSyncTransport {
  const origin = new URL(config.origin)
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.origin !== config.origin) throw new Error('HTTPS origin required')
  if (typeof location !== 'undefined' && origin.origin !== location.origin) throw new Error('Configured origin must match the current browser origin')
  const endpoint = (path: string) => {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Same-origin endpoint required')
    const url = new URL(path, origin)
    if (url.origin !== origin.origin || url.username || url.password || url.hash) throw new Error('Same-origin endpoint required')
    return url.href
  }
  const session = endpoint(config.sessionPath); const sync = endpoint(config.syncPath)
  const fetcher = config.fetcher ?? fetch
  const request = (url: string, signal: AbortSignal, body?: unknown) => fetcher(url, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store', signal,
    headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  return {
    async getSession(signal) {
      const response = await request(session, signal)
      if (response.status === 401 || response.status === 403) return null
      if (!response.ok) throw new Error('Session unavailable')
      const json = await response.json() as CloudIdentity
      if (!json || typeof json.accountId !== 'string' || !json.accountId || typeof json.displayName !== 'string' || typeof json.guest !== 'boolean') throw new Error('Invalid session response')
      return { accountId: json.accountId, displayName: json.displayName, guest: json.guest }
    },
    async sync(payload, expectedAccountId, signal) {
      const response = await request(sync, signal, { ...payload, expectedAccountId })
      if (!response.ok && response.status !== 409 && response.status !== 410) throw new Error('Cloud sync unavailable')
      const result = await response.json() as CloudSyncResult
      if (result?.status === 'account-deleted') return { status: 'account-deleted' }
      if (result?.status === 'saved' && validCloudRow(result.row)) return { status: 'saved', row: result.row }
      if (result?.status === 'stale' && (result.current === null || validCloudRow(result.current))) return { status: 'stale', current: result.current }
      if (result?.status === 'conflict' && validCloudRow(result.current) && validCloudRow({ revision: 1, document: result.merged }) && Array.isArray(result.conflicts) && result.conflicts.length < 500 && result.conflicts.every(entry => typeof entry?.path === 'string' && entry.path.length < 200)) return { status: 'conflict', current: result.current, merged: result.merged, conflicts: result.conflicts.map(({ path }) => ({ path })) }
      throw new Error('Invalid cloud sync response')
    },
  }
}
