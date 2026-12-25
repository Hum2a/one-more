/**
 * Per-socket token-bucket rate limiter and hidden-information leak auditor (MP 13 / #110).
 * Zero React or DOM dependencies.
 */

export interface RateLimiterOptions {
  capacity?: number
  refillPerSecond?: number
}

export interface RateLimiter {
  allow: (nowMs?: number) => boolean
  remaining: (nowMs?: number) => number
}

export function createRateLimiter(options: RateLimiterOptions = {}): RateLimiter {
  const capacity = Math.max(1, options.capacity ?? 10)
  const refillPerSecond = Math.max(0.1, options.refillPerSecond ?? 5)
  let tokens = capacity
  let lastMs: number | null = null

  const refill = (nowMs: number) => {
    if (lastMs === null) {
      lastMs = nowMs
      return
    }
    const elapsedSec = Math.max(0, (nowMs - lastMs) / 1000)
    tokens = Math.min(capacity, tokens + elapsedSec * refillPerSecond)
    lastMs = nowMs
  }

  return {
    allow(nowMs = Date.now()) {
      refill(nowMs)
      if (tokens < 1) return false
      tokens -= 1
      return true
    },
    remaining(nowMs = Date.now()) {
      refill(nowMs)
      return Math.floor(tokens)
    },
  }
}

/**
 * Walks an outbound live server message payload and reports any forbidden secret
 * fields (internal RNG state, live replaySeed, or opponent raw affinities).
 */
export function findHiddenDataLeaks(payload: unknown): string[] {
  const leaks: string[] = []
  const visit = (node: unknown, path: string, insideOpponentUnits: boolean) => {
    if (typeof node !== 'object' || node === null) return
    if (Array.isArray(node)) {
      node.forEach((item, idx) => visit(item, `${path}[${idx}]`, insideOpponentUnits))
      return
    }
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      const nextPath = path ? `${path}.${key}` : key
      if (key === 'rngState' || key === 'replaySeed') {
        leaks.push(nextPath)
      }
      if (insideOpponentUnits && key === 'affinities') {
        leaks.push(nextPath)
      }
      visit(value, nextPath, insideOpponentUnits || key === 'opponentUnits')
    }
  }
  visit(payload, '', false)
  return leaks
}
