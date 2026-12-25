import { describe, expect, it } from 'vitest'
import { MatchmakingLobby, BOT_FALLBACK_MS, QUEUE_HEARTBEAT_TTL_MS } from './matchmakingLobby'
import { RankedLedger, type RankedResult, type RankedState, type RankedStore } from './rankedLedger'
const noBlocks = () => false
const player = (accountId: string, extras = {}) => ({ accountId, rating: 1200, mode: 'casual' as const, ruleset: 'standard', contentHash: 'abcd1234', region: 'eu', acceptsBot: false, ...extras })
describe('matchmaking lifecycle', () => {
  it('pairs matching rules and versions, not blocked players, consumes ready checks once', () => {
    const queue = new MatchmakingLobby()
    queue.enqueue(player('a'), 0)
    queue.enqueue(player('wrong-version', { contentHash: 'efgh1234' }), 0)
    queue.enqueue(player('blocked'), 0)
    queue.enqueue(player('b'), 0)
    queue.tick(1000, (a, b) => a === 'a' && b === 'blocked')
    const offer = queue.view('a', 1000)!
    expect(offer).toMatchObject({ opponentLabel: 'Human opponent', botOpponent: false })
    expect(queue.view('b', 1000)?.id).toBe(offer.id)
    expect(queue.view('wrong-version', 1000)).toBeNull()
    expect(queue.accept('a', offer.id, 1001, noBlocks)).toBeNull()
    expect(queue.accept('b', offer.id, 1002, noBlocks)).toMatchObject({ players: ['a', 'b'], botOpponent: false })
    expect(() => queue.accept('b', offer.id, 1003, noBlocks)).toThrow('expired')
  })
  it('cleans disconnected players and requeues the other after penalty-free decline', () => {
    const queue = new MatchmakingLobby()
    queue.enqueue(player('a'), 0)
    queue.enqueue(player('b'), 0)
    queue.tick(1, noBlocks)
    queue.cancel('b', 2)
    expect(queue.serialize().queue.map((q) => q.accountId)).toEqual(['a'])
    queue.tick(QUEUE_HEARTBEAT_TTL_MS, noBlocks)
    expect(queue.serialize().queue).toEqual([])
  })
  it('offers clearly labelled AI only to opted-in casual players, never ranked', () => {
    const queue = new MatchmakingLobby()
    queue.enqueue(player('a', { acceptsBot: true }), 0)
    queue.enqueue(player('ranked', { acceptsBot: true, mode: 'ranked' }), 0)
    queue.heartbeat('a', BOT_FALLBACK_MS)
    queue.heartbeat('ranked', BOT_FALLBACK_MS)
    queue.tick(BOT_FALLBACK_MS, noBlocks)
    const offer = queue.view('a', BOT_FALLBACK_MS)!
    expect(offer).toMatchObject({ botOpponent: true, opponentLabel: 'AI opponent' })
    expect(queue.view('ranked', BOT_FALLBACK_MS)).toBeNull()
    expect(queue.accept('a', offer.id, BOT_FALLBACK_MS + 1, noBlocks)).toMatchObject({ players: ['a'], mode: 'casual', botOpponent: true })
  })
})

describe('verified ranked rewards', () => {
  it('rejects client claims, deduplicates trusted results, and rolls seasons once', async () => {
    const state: RankedState = { seasons: [] }
    let pending = Promise.resolve()
    const store: RankedStore = {
      transact(fn) {
        const result = pending.then(() => {
          const clone = structuredClone(state)
          const value = fn(clone)
          Object.assign(state, clone)
          return value
        })
        pending = result.then(() => {}, () => {})
        return result
      },
    }
    const result: RankedResult = { matchId: 'match-1', season: 's1', players: ['a', 'b'], outcome: 'a', finishedAtMs: 10 }
    const ledger = new RankedLedger(store, { async verifyFinishedMatch(proof) { return proof === 'server-proof' ? result : null } })
    expect(await ledger.rollover('s1', 0)).toBe(true)
    await expect(ledger.award(result)).rejects.toThrow('Invalid ranked result')
    const awards = await Promise.all([ledger.award('server-proof'), ledger.award('server-proof')])
    expect(awards.filter((r) => r.applied)).toHaveLength(1)
    expect(awards[0]).toMatchObject({ ratingA: 1216, ratingB: 1184 })
    expect(await ledger.leaderboard('s1', (id) => id === 'b')).toEqual([expect.objectContaining({ accountId: 'b', losses: 1 })])
    expect(await ledger.rollover('s2', 100)).toBe(true)
    expect(await ledger.rollover('s2', 100)).toBe(false)
    expect(state.seasons[1]?.standings.map(({ rating, played }) => [rating, played])).toEqual([[1208, 0], [1192, 0]])
    expect(await ledger.award('server-proof')).toEqual({ applied: false })
  })
})
