/** Server-owned matchmaking lifecycle (#107); persistence + account auth are
 * supplied by the eventual Durable Object adapter. Never trust client rating. */
import { allowedRatingRange } from '../multiplayer/matchmaking'
export const QUEUE_HEARTBEAT_TTL_MS = 45_000
export const READY_CHECK_MS = 20_000
export const BOT_FALLBACK_MS = 60_000
const REGION_WIDEN_MS = 30_000
const MAX_QUEUE = 1000

export interface QueueIntent {
  accountId: string
  rating: number
  mode: 'casual' | 'ranked'
  ruleset: string
  contentHash: string
  region: string
  acceptsBot: boolean
}
interface Entry extends QueueIntent { joinedAtMs: number; heartbeatAtMs: number }
interface Offer {
  id: string
  players: Entry[]
  ready: string[]
  expiresAtMs: number
  botOpponent: boolean
}
export interface MatchmakerState { queue: Entry[]; offers: Offer[] }
export interface MatchOfferView { id: string; expiresAtMs: number; botOpponent: boolean; opponentLabel: 'Human opponent' | 'AI opponent'; ready: boolean }
export type QueueView = { kind: 'idle' } | { kind: 'queued'; joinedAtMs: number; mode: 'casual' | 'ranked' } | { kind: 'offer'; offer: MatchOfferView }
const copy = <T>(value: T) => structuredClone(value)
const compatible = (a: Entry, b: Entry, nowMs: number): boolean => {
  const waitA = nowMs - a.joinedAtMs, waitB = nowMs - b.joinedAtMs
  return a.mode === b.mode && a.ruleset === b.ruleset && a.contentHash === b.contentHash &&
    (a.region === b.region || Math.min(waitA, waitB) >= REGION_WIDEN_MS) &&
    Math.abs(a.rating - b.rating) <= Math.min(allowedRatingRange(waitA), allowedRatingRange(waitB))
}
export class MatchmakingLobby {
  private readonly state: MatchmakerState
  constructor(state: MatchmakerState = { queue: [], offers: [] }) { this.state = copy(state) }
  serialize(): MatchmakerState { return copy(this.state) }
  private currentOffer(accountId: string): Offer | undefined { return this.state.offers.find((o) => o.players.some((p) => p.accountId === accountId)) }
  tick(nowMs: number, blocked: (a: string, b: string) => boolean): void {
    // Expired proposals only requeue players who explicitly accepted and are still online.
    for (const offer of this.state.offers.filter((o) => o.expiresAtMs <= nowMs)) {
      this.state.queue.push(...offer.players.filter((p) => offer.ready.includes(p.accountId) && nowMs - p.heartbeatAtMs < QUEUE_HEARTBEAT_TTL_MS))
    }
    this.state.offers = this.state.offers.filter((o) => o.expiresAtMs > nowMs)
    this.state.queue = this.state.queue.filter((p) => nowMs - p.heartbeatAtMs < QUEUE_HEARTBEAT_TTL_MS).sort((a, b) => a.joinedAtMs - b.joinedAtMs || a.accountId.localeCompare(b.accountId))
    const consumed = new Set<string>()
    for (const a of this.state.queue) {
      if (consumed.has(a.accountId)) continue
      const peer = this.state.queue.filter((b) => b.accountId !== a.accountId && !consumed.has(b.accountId) &&
        compatible(a, b, nowMs) && !blocked(a.accountId, b.accountId) && !blocked(b.accountId, a.accountId))
        .sort((l, r) => Math.abs(l.rating - a.rating) - Math.abs(r.rating - a.rating) || l.joinedAtMs - r.joinedAtMs)[0]
      const bot = !peer && a.mode === 'casual' && a.acceptsBot && nowMs - a.joinedAtMs >= BOT_FALLBACK_MS
      if (!peer && !bot) continue
      const players = peer ? [a, peer] : [a]
      for (const p of players) consumed.add(p.accountId)
      this.state.offers.push({ id: crypto.randomUUID(), players: copy(players), ready: [], expiresAtMs: nowMs + READY_CHECK_MS, botOpponent: bot })
    }
    this.state.queue = this.state.queue.filter((p) => !consumed.has(p.accountId))
  }
  enqueue(intent: QueueIntent, nowMs: number): void {
    if (this.currentOffer(intent.accountId)) throw new Error('Ready check pending')
    if (!Number.isInteger(intent.rating) || intent.rating < 100 || intent.rating > 10000 ||
      ![intent.ruleset, intent.contentHash, intent.region].every((v) => /^[a-zA-Z0-9_-]{1,64}$/.test(v)) ||
      !['casual', 'ranked'].includes(intent.mode)) throw new Error('Invalid queue entry')
    if (!this.state.queue.some((q) => q.accountId === intent.accountId) && this.state.queue.length + this.state.offers.length * 2 >= MAX_QUEUE) throw new Error('Queue capacity reached')
    this.state.queue = this.state.queue.filter((q) => q.accountId !== intent.accountId)
    this.state.queue.push({ ...intent, joinedAtMs: nowMs, heartbeatAtMs: nowMs })
  }
  heartbeat(accountId: string, nowMs: number): void {
    const player = this.state.queue.find((q) => q.accountId === accountId) ?? this.currentOffer(accountId)?.players.find((q) => q.accountId === accountId)
    if (player) player.heartbeatAtMs = nowMs
  }
  view(accountId: string, nowMs: number): MatchOfferView | null {
    const offer = this.currentOffer(accountId)
    if (!offer || offer.expiresAtMs <= nowMs) return null
    return { id: offer.id, expiresAtMs: offer.expiresAtMs, botOpponent: offer.botOpponent, opponentLabel: offer.botOpponent ? 'AI opponent' : 'Human opponent', ready: offer.ready.includes(accountId) }
  }
  /** Scoped status, not the raw queue or other players' ratings/identity. */
  statusFor(accountId: string, nowMs: number): QueueView {
    const offer = this.view(accountId, nowMs)
    if (offer) return { kind: 'offer', offer }
    const entry = this.state.queue.find(q => q.accountId === accountId && nowMs - q.heartbeatAtMs < QUEUE_HEARTBEAT_TTL_MS)
    return entry ? { kind: 'queued', joinedAtMs: entry.joinedAtMs, mode: entry.mode } : { kind: 'idle' }
  }
  /** Consume a ready match once, from the authenticated caller; server adapter
   * must atomically create the match and persist consumption. */
  accept(accountId: string, offerId: string, nowMs: number, blocked: (a: string, b: string) => boolean): { id: string; players: string[]; mode: 'casual' | 'ranked'; botOpponent: boolean; ruleset: string; contentHash: string; waitMs: number[] } | null {
    const offer = this.currentOffer(accountId)
    if (!offer || offer.id !== offerId || offer.expiresAtMs <= nowMs || offer.players.some((p) => nowMs - p.heartbeatAtMs >= QUEUE_HEARTBEAT_TTL_MS)) throw new Error('Ready check expired')
    if (offer.players.length === 2 && (blocked(offer.players[0]!.accountId, offer.players[1]!.accountId) || blocked(offer.players[1]!.accountId, offer.players[0]!.accountId))) throw new Error('Match unavailable')
    if (!offer.ready.includes(accountId)) offer.ready.push(accountId)
    if (offer.ready.length !== offer.players.length) return null
    this.state.offers = this.state.offers.filter((o) => o !== offer)
    return { id: offer.id, players: offer.players.map((p) => p.accountId), mode: offer.players[0]!.mode, botOpponent: offer.botOpponent, ruleset: offer.players[0]!.ruleset, contentHash: offer.players[0]!.contentHash, waitMs: offer.players.map((p) => nowMs - p.joinedAtMs) }
  }
  cancel(accountId: string, nowMs: number): void {
    this.state.queue = this.state.queue.filter((q) => q.accountId !== accountId)
    const offer = this.currentOffer(accountId)
    if (!offer) return
    this.state.offers = this.state.offers.filter((o) => o !== offer)
    this.state.queue.push(...offer.players.filter((p) => p.accountId !== accountId && nowMs - p.heartbeatAtMs < QUEUE_HEARTBEAT_TTL_MS))
  }
}
