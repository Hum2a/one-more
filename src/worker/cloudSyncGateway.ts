/** Disabled default: authenticated cloud save HTTP adapter (#64/#103).
 * Inject trusted server services only. No live secret, route binding or provider.
 */
import { MAX_SYNC_BYTES, syncAccountSave, type CloudSaveStore, type CloudSyncRequest } from './cloudSyncStore'
export const SESSION_PATH = '/api/multiplayer/session'
export const CLOUD_SYNC_PATH = '/api/multiplayer/cloud-save'
export const SESSION_COOKIE = '__Host-one-more-session'
interface VerifiedPrincipal { accountId: string; displayName: string; guest: boolean }
export interface CloudSyncGateway {
  enabled: boolean
  authenticate(token: unknown): Promise<VerifiedPrincipal>
  store: CloudSaveStore
}
const json = (status: number, value: unknown) => new Response(JSON.stringify(value), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'Cookie' },
})
export const isCloudSyncPath = (path: string) => path === SESSION_PATH || path === CLOUD_SYNC_PATH
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const only = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((key) => keys.includes(key))
const revision = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1
function validSave(value: unknown): boolean {
  return record(value) && only(value, ['settings', 'progress', 'slots', 'autosave', 'bestiary']) &&
    record(value.settings) && record(value.progress) && Array.isArray(value.slots) &&
    (value.autosave === null || record(value.autosave)) && record(value.bestiary)
}
function validRequest(value: unknown): value is CloudSyncRequest & { expectedAccountId: string } {
  if (!record(value) || !only(value, ['baseline', 'local', 'resolution', 'expectedAccountId']) || typeof value.expectedAccountId !== 'string' ||
    value.expectedAccountId.length < 1 || value.expectedAccountId.length > 128 || !validSave(value.local)) return false
  if (value.baseline !== null && (!record(value.baseline) || !only(value.baseline, ['revision', 'document']) || !revision(value.baseline.revision) || !validSave(value.baseline.document))) return false
  if (value.resolution !== undefined && (!record(value.resolution) || !only(value.resolution, ['revision', 'choice']) || !revision(value.resolution.revision) ||
    !['merge', 'keep-local', 'keep-cloud'].includes(String(value.resolution.choice)) || typeof value.resolution.choice !== 'string')) return false
  return true
}
function sessionToken(request: Request): string | null {
  const matches = (request.headers.get('Cookie') ?? '').split(';').map((part) => part.trim()).filter((part) => part.startsWith(SESSION_COOKIE + '='))
  if (matches.length !== 1) return null
  const token = matches[0]!.slice(SESSION_COOKIE.length + 1)
  return /^[a-f0-9]{64}$/.test(token) ? token : null
}
async function readLimitedJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  const length = request.headers.get('Content-Length')
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_SYNC_BYTES)) return { ok: false, status: 413 }
  if (!request.body) return { ok: false, status: 400 }
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let chars = '', bytes = 0
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > MAX_SYNC_BYTES) { await reader.cancel(); return { ok: false, status: 413 } }
      chars += decoder.decode(chunk.value, { stream: true })
    }
    chars += decoder.decode()
    return { ok: true, value: JSON.parse(chars) }
  } catch {
    return { ok: false, status: 400 }
  } finally {
    reader.releaseLock()
  }
}
/** Returns null for unrelated paths so the existing asset router is untouched. */
export async function routeCloudSyncRequest(request: Request, services?: CloudSyncGateway): Promise<Response | null> {
  const url = new URL(request.url)
  if (!isCloudSyncPath(url.pathname)) return null
  if (!services?.enabled) return json(404, { error: 'Not found' })
  if (url.protocol !== 'https:' || (request.headers.get('Sec-Fetch-Site') === 'cross-site')) return json(403, { error: 'Forbidden' })
  if ((url.pathname === SESSION_PATH && request.method !== 'GET') || (url.pathname === CLOUD_SYNC_PATH && request.method !== 'POST')) return json(405, { error: 'Method not allowed' })
  if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) return json(403, { error: 'Forbidden' })
  const token = sessionToken(request)
  if (!token) return json(401, { error: 'Sign-in required' })
  let principal: VerifiedPrincipal
  try {
    principal = await services.authenticate(token)
  } catch {
    return json(401, { error: 'Sign-in required' })
  }
  if (!principal?.accountId) return json(401, { error: 'Sign-in required' })
  // Whitelist fields, never return token/identity-proof details.
  if (url.pathname === SESSION_PATH) return json(200, { accountId: principal.accountId, displayName: principal.displayName, guest: principal.guest })
  if (principal.guest) return json(403, { error: 'Full account required' })
  if (request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return json(415, { error: 'JSON required' })
  const parsed = await readLimitedJson(request)
  if (!parsed.ok) return json(parsed.status, { error: parsed.status === 413 ? 'Request too large' : 'Invalid JSON' })
  if (!validRequest(parsed.value)) return json(400, { error: 'Invalid sync request' })
  const { expectedAccountId, ...sync } = parsed.value
  if (expectedAccountId !== principal.accountId) return json(409, { error: 'Account changed' })
  // Revalidate after streaming; the request ID is only an anti-race
  // precondition. Store CAS must also require the still-active account.
  let current: VerifiedPrincipal
  try { current = await services.authenticate(token) } catch { return json(401, { error: 'Sign-in required' }) }
  if (current.accountId !== principal.accountId || current.guest) return json(409, { error: 'Account changed' })
  try {
    const result = await syncAccountSave(services.store, principal.accountId, sync)
    return json(200, result)
  } catch {
    return json(503, { error: 'Cloud save unavailable' })
  }
}
