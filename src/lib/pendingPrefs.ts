import { defaultPrefs, normalizePrefs, type GamePrefs } from './prefs'

/** A small synchronous journal protects confirmed preference edits across an
 * immediate reload before the asynchronous IndexedDB save transaction settles.
 * Only explicit preference fields are recorded, never progress, auth or tokens. */
export const PENDING_PREFS_KEY = 'one-more:pending-prefs-v1'
type PrefStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const KEYS = Object.keys(defaultPrefs()) as (keyof GamePrefs)[]
function read(storage: PrefStorage | null): Record<string, unknown> {
  try {
    const text = storage?.getItem(PENDING_PREFS_KEY)
    if (!text || text.length > 16_384) return {}
    const raw: unknown = JSON.parse(text)
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
    return Object.fromEntries(KEYS.filter(key => Object.hasOwn(raw, key)).map(key => [key, (raw as Record<string, unknown>)[key]]))
  } catch { return {} }
}
function browserStorage(): PrefStorage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}
export function journalPrefs(patch: Partial<GamePrefs>, normalized: GamePrefs, storage = browserStorage()): void {
  const pending = { ...read(storage), ...Object.fromEntries(KEYS.filter(key => Object.hasOwn(patch, key)).map(key => [key, normalized[key]])) }
  try { storage?.setItem(PENDING_PREFS_KEY, JSON.stringify(pending)) } catch { /* private storage unavailable */ }
}
export function recoverPrefs(base: GamePrefs, storage = browserStorage()): GamePrefs {
  return normalizePrefs({ ...base, ...read(storage) })
}
/** A completed earlier write must not erase edits made while it was pending. */
export function settlePrefs(persisted: GamePrefs, storage = browserStorage()): void {
  const pending = read(storage)
  if (KEYS.every(key => !Object.hasOwn(pending, key) || JSON.stringify(pending[key]) === JSON.stringify(persisted[key]))) clearPendingPrefs(storage)
}
export function clearPendingPrefs(storage = browserStorage()): void {
  try { storage?.removeItem(PENDING_PREFS_KEY) } catch { /* private storage unavailable */ }
}
