/**
 * Elo rating calculation, rank tiers, and season soft-reset (MP 11 / #108).
 * Zero React or DOM dependencies.
 */

export type RankTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legend'

export const DEFAULT_RATING = 1200

export function rankTierFor(rating: number): RankTier {
  if (rating >= 2000) return 'legend'
  if (rating >= 1750) return 'diamond'
  if (rating >= 1500) return 'platinum'
  if (rating >= 1300) return 'gold'
  if (rating >= 1100) return 'silver'
  return 'bronze'
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400))
}

export function updateElo(
  ratingA: number,
  ratingB: number,
  outcome: 'a' | 'b' | 'draw',
  kFactor = 32,
): { ratingA: number; ratingB: number; deltaA: number; deltaB: number } {
  const scoreA = outcome === 'a' ? 1 : outcome === 'b' ? 0 : 0.5
  const scoreB = 1 - scoreA
  const expA = expectedScore(ratingA, ratingB)
  const expB = 1 - expA
  const deltaA = Math.round(kFactor * (scoreA - expA))
  const deltaB = Math.round(kFactor * (scoreB - expB))
  return {
    ratingA: Math.max(100, ratingA + deltaA),
    ratingB: Math.max(100, ratingB + deltaB),
    deltaA,
    deltaB,
  }
}

export function softResetRating(rating: number, anchor = DEFAULT_RATING, retain = 0.5): number {
  return Math.round(anchor + (rating - anchor) * retain)
}
