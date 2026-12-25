/** Competitive rating ledger (#108). The caller must be a trusted match
 * server adapter, not a browser. Store mutations atomically with a unique
 * result ID and season ID constraint in the eventual persistent adapter. */
import { type LeaderboardScope, type RankedRecord, type RankedRewardId, type RankedView } from '../multiplayer/rankedClient'
import { DEFAULT_RATING, rankTierFor, softResetRating, updateElo } from '../multiplayer/ranked'

interface Standing { accountId: string; rating: number; played: number; wins: number; losses: number; draws: number }
export interface RankedResult { matchId: string; season: string; players: [string, string]; outcome: 'a' | 'b' | 'draw'; finishedAtMs: number }
export interface RankedVerifier { verifyFinishedMatch(proof: unknown): Promise<RankedResult | null> }
interface Season { id: string; startedAtMs: number; closedAtMs?: number; standings: Standing[]; results: RankedResult[] }
export interface RankedState { seasons: Season[] }
export interface RankedStore { transact<T>(fn: (data: RankedState) => T): Promise<T> }

function activeSeason(data: RankedState): Season {
  const season = data.seasons.find((s) => s.closedAtMs === undefined)
  if (!season) throw new Error('Ranked season unavailable')
  return season
}
function findStanding(season: Season, id: string): Standing {
  let found = season.standings.find((s) => s.accountId === id)
  if (!found) {
    found = { accountId: id, rating: DEFAULT_RATING, played: 0, wins: 0, losses: 0, draws: 0 }
    season.standings.push(found)
  }
  return found
}
export class RankedLedger {
  private readonly store: RankedStore
  private readonly verifier: RankedVerifier
  constructor(store: RankedStore, verifier: RankedVerifier) { this.store = store; this.verifier = verifier }
  /** Only a verified, final, human ranked result can be supplied by verifier.
   * Verification includes content/ruleset, match authenticity, and ban status. */
  async award(proof: unknown): Promise<{ applied: boolean; ratingA?: number; ratingB?: number }> {
    const result = await this.verifier.verifyFinishedMatch(proof)
    if (!result || !/^[a-zA-Z0-9_-]{1,128}$/.test(result.matchId) || !/^[a-zA-Z0-9_-]{1,64}$/.test(result.season) ||
      result.players.length !== 2 || result.players[0] === result.players[1] || !['a', 'b', 'draw'].includes(result.outcome) ||
      !Number.isSafeInteger(result.finishedAtMs)) throw new Error('Invalid ranked result')
    return this.store.transact((data) => {
      const existing = data.seasons.flatMap((s) => s.results).find((r) => r.matchId === result.matchId)
      if (existing) {
        if (JSON.stringify(existing) !== JSON.stringify(result)) throw new Error('Result conflict')
        return { applied: false }
      }
      const season = activeSeason(data)
      if (season.id !== result.season || result.finishedAtMs < season.startedAtMs) throw new Error('Result outside active season')
      const a = findStanding(season, result.players[0]), b = findStanding(season, result.players[1])
      const next = updateElo(a.rating, b.rating, result.outcome)
      a.rating = next.ratingA; b.rating = next.ratingB
      a.played++; b.played++
      if (result.outcome === 'a') { a.wins++; b.losses++ }
      else if (result.outcome === 'b') { b.wins++; a.losses++ }
      else { a.draws++; b.draws++ }
      season.results.push(structuredClone(result))
      return { applied: true, ratingA: a.rating, ratingB: b.rating }
    })
  }
  /** Owner-scheduled server action; never expose to a player route. Retry safe. */
  async rollover(nextId: string, atMs: number): Promise<boolean> {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(nextId) || !Number.isSafeInteger(atMs)) throw new Error('Invalid season')
    return this.store.transact((data) => {
      if (data.seasons.some((s) => s.id === nextId)) return false
      const previous = data.seasons.find((s) => s.closedAtMs === undefined)
      if (previous && atMs <= previous.startedAtMs) throw new Error('Invalid season time')
      if (previous) previous.closedAtMs = atMs
      data.seasons.push({ id: nextId, startedAtMs: atMs, results: [],
        standings: previous?.standings.map((s) => ({ accountId: s.accountId, rating: softResetRating(s.rating), played: 0, wins: 0, losses: 0, draws: 0 })) ?? [],
      })
      return true
    })
  }
  /** Atomic read of the authoritative standings and derived cosmetics. Repeated
   * reads/duplicate results/rollover retries cannot duplicate reward grants. */
  async readView(access: RankedReadAccess, scope: LeaderboardScope, seasonId?: string): Promise<RankedView> {
    if (!access.accountId || !['global', 'friends'].includes(scope)) throw new Error('Invalid ranked access')
    return this.store.transact((data) => {
      const season = seasonId === undefined ? activeSeason(data) : data.seasons.find(s => s.id === seasonId)
      if (!season) throw new Error('Ranked season unavailable')
      const rewards: RankedRewardId[] = []
      if (data.seasons.some(s => s.results.some(r => r.outcome !== 'draw' && r.players[r.outcome === 'a' ? 0 : 1] === access.accountId))) rewards.push('first-ranked-victory')
      if (data.seasons.some(s => s.closedAtMs !== undefined && s.standings.some(row => row.accountId === access.accountId && row.wins > 0 && row.rating >= 1300))) rewards.push('season-gold')
      const record = (s: Standing): RankedRecord => ({ rating: s.rating, tier: rankTierFor(s.rating), played: s.played, wins: s.wins, losses: s.losses, draws: s.draws })
      const own = season.standings.find(s => s.accountId === access.accountId && s.played > 0)
      const rows = season.standings.filter(s => s.played > 0 && access.canShow(s.accountId, scope))
        .sort((a, b) => b.rating - a.rating || a.accountId.localeCompare(b.accountId))
        .flatMap(s => {
          const name = access.displayName(s.accountId)?.trim()
          return name ? [{ ...record(s), displayName: name.slice(0, 80), isViewer: s.accountId === access.accountId }] : []
        }).slice(0, 100).map((row, index) => ({ ...row, position: index + 1 }))
      return { season: { id: season.id, closed: season.closedAtMs !== undefined }, scope, rows, ownRecord: own ? record(own) : null, rewards }
    })
  }
  async leaderboard(seasonId: string, allowed: (accountId: string) => boolean, limit = 100): Promise<(Standing & { tier: ReturnType<typeof rankTierFor> })[]> {
    return this.store.transact((data) => {
      const season = data.seasons.find((s) => s.id === seasonId)
      if (!season) return []
      return season.standings.filter((s) => allowed(s.accountId) && s.played > 0)
        .sort((a, b) => b.rating - a.rating || a.accountId.localeCompare(b.accountId))
        .slice(0, Math.min(100, Math.max(0, limit))).map((s) => ({ ...s, tier: rankTierFor(s.rating) }))
    })
  }
}

/** Trusted server-side access context; never deserialize one from the request.
 * `canShow` enforces public opt-in, blocks, and (for friends) accepted friendship.
 * `displayName` must return a public account label, never an internal ID. */
export interface RankedReadAccess {
  accountId: string
  canShow(accountId: string, scope: LeaderboardScope): boolean
  displayName(accountId: string): string | undefined
}
