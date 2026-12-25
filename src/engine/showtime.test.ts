import { describe, expect, it } from 'vitest'
import { applyAction, createBattle, hashState, serialize, deserialize } from './index'
import { availableShowtimes, validateShowtimes } from './showtime'
import { SHOWTIMES } from '../game/showtime-data'

function setup(seed: number, pair: (typeof SHOWTIMES)[number] = SHOWTIMES[0]) {
  const battle = createBattle({ partyIds: [...pair.members, 'joker', 'queen'], enemyIds: ['satan'], seed })
  battle.activeUid = battle.party[0].uid
  battle.phase = 'player'
  battle.batonRank = 2
  return battle
}

describe('Showtime duo finishers', () => {
  it('ships and validates two neutral-card pairs with seeded probability', () => {
    expect(validateShowtimes()).toEqual([])
    expect(SHOWTIMES).toHaveLength(2)
    const rates = SHOWTIMES.map((pair) => {
      let hits = 0
      for (let seed = 1; seed <= 400; seed++) {
        const state = setup(seed, pair)
        const before = hashState(state)
        const available = availableShowtimes(state)
        expect(availableShowtimes(state)).toEqual(available)
        expect(hashState(state)).toBe(before)
        if (available.length) hits++
      }
      return hits / 400
    })
    for (let i = 0; i < rates.length; i++) expect(Math.abs(rates[i] - SHOWTIMES[i].chance)).toBeLessThan(0.08)
  })
  it('cost-free execution is deterministic, emits log/2D banner, remains serialized, and cannot be repeated', () => {
    const state = Array.from({ length: 100 }, (_, i) => setup(i + 1)).find((battle) => availableShowtimes(battle).length)!
    expect(state).toBeTruthy()
    const action = { type: 'showtime' as const, pairId: 'skull-panther' }
    const next = applyAction(state, action)
    expect(next.events.some((event) => event.kind === 'showtime' && event.participantUids?.length === 2)).toBe(true)
    expect(next.events.some((event) => event.kind === 'damage')).toBe(true)
    expect(next.state.showtimeUses).toEqual({ 'skull-panther': 1 })
    expect(next.state.party.map((member) => member.sp)).toEqual(state.party.map((member) => member.sp))
    expect(applyAction(deserialize(serialize(state)), action)).toEqual(next)
    expect(deserialize(serialize(next.state)).showtimeUses).toEqual(next.state.showtimeUses)
    const reset = { ...next.state, phase: 'player' as const, activeUid: state.activeUid, batonRank: 2 }
    expect(availableShowtimes(reset)).toEqual([])
    expect(hashState(applyAction(reset, action).state)).toBe(hashState(reset))
  })
  it('requires a qualifying pair state, conscious participants and active player turn', () => {
    const state = Array.from({ length: 100 }, (_, i) => setup(i + 1)).find((battle) => availableShowtimes(battle).length)!
    expect(availableShowtimes({ ...state, batonRank: 0 })).toEqual([])
    const down = structuredClone(state); down.party[1].down = true
    expect(availableShowtimes(down)).toEqual([])
    const afflicted = structuredClone(state); afflicted.party[1].status = { kind: 'sleep', turns: 2 }
    expect(availableShowtimes(afflicted)).toEqual([])
    expect(availableShowtimes({ ...state, phase: 'enemy' })).toEqual([])
  })
})
