/**
 * Disconnect grace-window and reconnection state tracker (MP 12 / #109).
 * Zero React or DOM dependencies.
 */
import type { PlayerId } from './hotseat'

export const DEFAULT_GRACE_MS = 15_000

export type DisconnectTracker = Record<PlayerId, number | null>

export function createDisconnectTracker(): DisconnectTracker {
  return { p1: null, p2: null }
}

export function markDisconnected(tracker: DisconnectTracker, player: PlayerId, nowMs: number): DisconnectTracker {
  return { ...tracker, [player]: tracker[player] ?? nowMs }
}

export function markReconnected(tracker: DisconnectTracker, player: PlayerId): DisconnectTracker {
  return { ...tracker, [player]: null }
}

export function isGraceExpired(
  tracker: DisconnectTracker,
  player: PlayerId,
  nowMs: number,
  graceMs = DEFAULT_GRACE_MS,
): boolean {
  const since = tracker[player]
  return since !== null && nowMs - since >= graceMs
}
