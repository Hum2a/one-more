/** Browser-side spectator contract. The injected adapter is already bound to a
 * trusted authenticated identity; no method accepts an acting account ID. */
import { DEFAULT_SPECTATOR_DELAY_MS, type TimestampedFrame } from './spectator'
import { decodeReplay, verifyReplay, type ReplayRecord } from './replay'
import type { FinishedReplaySummary } from '../worker/spectatorArchive'

export interface SpectatorBrowserAdapter {
  listFinished(signal: AbortSignal): Promise<FinishedReplaySummary[]>
  watch(matchId: string, signal: AbortSignal): Promise<TimestampedFrame | null>
  readReplay(shareId: string, signal: AbortSignal): Promise<ReplayRecord | null>
}
export const SPECTATOR_REFRESH_MS = 2_000
export { DEFAULT_SPECTATOR_DELAY_MS }
export type { FinishedReplaySummary }

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const only = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((k) => keys.includes(k))
const integer = (value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
const identifier = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_.:-]{1,128}$/.test(value)
function validUnit(value: unknown): boolean {
  return record(value) && only(value, ['uid', 'name', 'hp', 'maxHp', 'down']) && identifier(value.uid)
    && typeof value.name === 'string' && value.name.length > 0 && value.name.length <= 128
    && integer(value.maxHp, 1, 1000000) && integer(value.hp, 0, value.maxHp) && typeof value.down === 'boolean'
}
export function decodeSpectatorFrame(value: unknown): TimestampedFrame | null {
  if (!record(value) || !only(value, ['recordedAtMs', 'stateVersion', 'round', 'activePlayer', 'winner', 'units'])
    || !integer(value.recordedAtMs) || !integer(value.stateVersion) || !integer(value.round, 1, 1000)
    || !['p1', 'p2'].includes(String(value.activePlayer))
    || (value.winner !== null && !['p1', 'p2', 'draw'].includes(String(value.winner)))
    || !record(value.units) || !only(value.units, ['p1', 'p2'])
    || !['p1', 'p2'].every((p) => Array.isArray((value.units as Record<string, unknown>)[p]) &&
      ((value.units as Record<string, unknown>)[p] as unknown[]).length <= 4 &&
      ((value.units as Record<string, unknown>)[p] as unknown[]).every(validUnit))) return null
  return structuredClone(value) as unknown as TimestampedFrame
}
export function decodeFinishedList(value: unknown): FinishedReplaySummary[] {
  if (!Array.isArray(value) || value.length > 100) return []
  const entries = value.filter((item): item is FinishedReplaySummary => record(item)
    && only(item, ['shareId', 'finishedAtMs', 'expiresAtMs', 'winner', 'actions'])
    && identifier(item.shareId) && integer(item.finishedAtMs) && integer(item.expiresAtMs, item.finishedAtMs + 1)
    && ['p1', 'p2', 'draw'].includes(String(item.winner)) && integer(item.actions, 1, 500))
  return structuredClone(entries)
}
/** Reverify deterministic asset-free replay even from authenticated service. */
export function decodeFinishedReplay(value: unknown): ReplayRecord | null {
  try {
    const replay = decodeReplay(JSON.stringify(value))
    if (!replay.ok || !replay.replay.winner || !verifyReplay(replay.replay).ok) return null
    return replay.replay
  } catch { return null }
}
