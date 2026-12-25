import type { RankTier } from './ranked'

/** A read-only consumer contract. Authenticated transport owns identity and scope;
 * the browser never supplies a player ID, result, rating or reward grant. */
export type LeaderboardScope = 'global' | 'friends'
export type RankedRewardId = 'first-ranked-victory' | 'season-gold'
export const RANKED_REWARDS: readonly { id: RankedRewardId; title: string; description: string; kind: 'title' | 'theme' }[] = [
  { id: 'first-ranked-victory', title: 'Ranked victor', description: 'Win a verified competitive match.', kind: 'title' },
  { id: 'season-gold', title: 'Gold season', description: 'Finish a completed season at Gold or higher with at least one win.', kind: 'theme' },
]
export interface RankedRecord {
  rating: number
  tier: RankTier
  played: number
  wins: number
  losses: number
  draws: number
}
export interface LeaderboardRow extends RankedRecord {
  position: number
  displayName: string
  isViewer: boolean
}
export interface RankedView {
  season: { id: string; closed: boolean }
  scope: LeaderboardScope
  rows: LeaderboardRow[]
  ownRecord: RankedRecord | null
  rewards: RankedRewardId[]
}
export interface RankedClient {
  readLeaderboard(input: { scope: LeaderboardScope; seasonId?: string }, signal: AbortSignal): Promise<RankedView>
}
