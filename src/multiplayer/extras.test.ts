import { describe, expect, it } from 'vitest'
import { findHiddenDataLeaks } from '../worker/rateLimit'
import {
  DEFAULT_GRACE_MS,
  DEFAULT_SPECTATOR_DELAY_MS,
  allowedRatingRange,
  captureSpectatorFrame,
  createDisconnectTracker,
  createHotseatMatch,
  dequeuePlayer,
  enqueuePlayer,
  findMatches,
  isGraceExpired,
  markDisconnected,
  markReconnected,
  rankTierFor,
  selectSpectatorFrame,
  softResetRating,
  updateElo,
} from './index'

describe('MP 10/11/12/14 core modules (#107, #108, #109, #111)', () => {
  it('matches players with expanding rating window (MP 10 / #107)', () => {
    let q = enqueuePlayer([], { playerId: 'a', rating: 1200, joinedAtMs: 0, mode: 'ranked' })
    q = enqueuePlayer(q, { playerId: 'b', rating: 1450, joinedAtMs: 0, mode: 'ranked' })
    q = enqueuePlayer(q, { playerId: 'c', rating: 1210, joinedAtMs: 0, mode: 'casual' })

    expect(findMatches(q, 0).matches).toHaveLength(0)
    expect(allowedRatingRange(30_000)).toBeGreaterThan(250)
    const late = findMatches(q, 30_000)
    expect(late.matches).toHaveLength(1)
    expect(late.matches[0]?.p1.playerId).toBe('a')
    expect(late.matches[0]?.p2.playerId).toBe('b')
    expect(dequeuePlayer(late.remaining, 'c')).toHaveLength(0)
  })

  it('updates Elo ratings, tiers, and season soft resets (MP 11 / #108)', () => {
    const win = updateElo(1200, 1200, 'a')
    expect(win.deltaA).toBe(16)
    expect(win.deltaB).toBe(-16)
    const draw = updateElo(1200, 1200, 'draw')
    expect(draw.deltaA).toBe(0)
    expect(rankTierFor(2050)).toBe('legend')
    expect(rankTierFor(1050)).toBe('bronze')
    expect(softResetRating(1600)).toBe(1400)
  })

  it('tracks disconnect grace window and reconnects cleanly (MP 12 / #109)', () => {
    let t = createDisconnectTracker()
    t = markDisconnected(t, 'p1', 1000)
    expect(isGraceExpired(t, 'p1', 1000 + DEFAULT_GRACE_MS - 1)).toBe(false)
    expect(isGraceExpired(t, 'p1', 1000 + DEFAULT_GRACE_MS)).toBe(true)
    t = markReconnected(t, 'p1')
    expect(isGraceExpired(t, 'p1', 999_999)).toBe(false)
  })

  it('delays spectator frames and strips all secrets (MP 14 / #111)', () => {
    const s = createHotseatMatch({ seed: 101, p1Team: ['joker'], p2Team: ['fox'] })
    const f1 = captureSpectatorFrame(s, 0)
    const f2 = captureSpectatorFrame(s, 20_000)
    expect(findHiddenDataLeaks(f1)).toEqual([])
    expect(selectSpectatorFrame([f1, f2], 10_000, DEFAULT_SPECTATOR_DELAY_MS)).toBeNull()
    expect(selectSpectatorFrame([f1, f2], 35_000, DEFAULT_SPECTATOR_DELAY_MS)).toEqual(f1)
    expect(selectSpectatorFrame([f1, f2], 60_000, DEFAULT_SPECTATOR_DELAY_MS)).toEqual(f2)
  })
})
