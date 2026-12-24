/**
 * Expanding-window matchmaking queue for casual & ranked PvP (MP 10 / #107).
 * Zero React or DOM dependencies.
 */

export interface QueueEntry {
  playerId: string
  rating: number
  joinedAtMs: number
  mode: 'casual' | 'ranked'
}

export interface MatchPair {
  p1: QueueEntry
  p2: QueueEntry
  ratingDiff: number
}

export function allowedRatingRange(waitMs: number, baseRange = 100, expandPer10s = 75, maxRange = 600): number {
  const steps = Math.max(0, Math.floor(waitMs / 10_000))
  return Math.min(maxRange, baseRange + steps * expandPer10s)
}

export function enqueuePlayer(queue: QueueEntry[], entry: QueueEntry): QueueEntry[] {
  const filtered = queue.filter((q) => q.playerId !== entry.playerId)
  return [...filtered, entry]
}

export function dequeuePlayer(queue: QueueEntry[], playerId: string): QueueEntry[] {
  return queue.filter((q) => q.playerId !== playerId)
}

export function findMatches(queue: QueueEntry[], nowMs: number): { matches: MatchPair[]; remaining: QueueEntry[] } {
  const remaining = [...queue].sort((a, b) => a.joinedAtMs - b.joinedAtMs)
  const matched = new Set<string>()
  const matches: MatchPair[] = []

  for (let i = 0; i < remaining.length; i++) {
    const a = remaining[i]!
    if (matched.has(a.playerId)) continue
    const rangeA = allowedRatingRange(Math.max(0, nowMs - a.joinedAtMs))

    let bestIdx = -1
    let bestDiff = Infinity
    for (let j = i + 1; j < remaining.length; j++) {
      const b = remaining[j]!
      if (matched.has(b.playerId) || b.mode !== a.mode) continue
      const diff = Math.abs(a.rating - b.rating)
      const rangeB = allowedRatingRange(Math.max(0, nowMs - b.joinedAtMs))
      if (diff <= Math.max(rangeA, rangeB) && diff < bestDiff) {
        bestDiff = diff
        bestIdx = j
      }
    }

    if (bestIdx !== -1) {
      const b = remaining[bestIdx]!
      matched.add(a.playerId)
      matched.add(b.playerId)
      matches.push({ p1: a, p2: b, ratingDiff: bestDiff })
    }
  }

  return {
    matches,
    remaining: remaining.filter((q) => !matched.has(q.playerId)),
  }
}
