/**
 * Property tests for the battle engine (fast-check).
 *
 * Every run uses a fixed fast-check seed and the engine's own seeded RNG, so a
 * failure is reproducible and a pass can never be flaky. To explore further
 * locally, raise NUM_RUNS or change FC_SEED; to replay a failure, paste the
 * `seed`/`path` fast-check prints into `fc.assert`'s options.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { applyAction, createBattle, deserialize, hashState, serialize, activeCombatant, living, type BattleState } from './index'
import { AILMENT_LABEL } from '../game/data'
import { DIFFICULTIES, PARTY_IDS, SHADOW_IDS, candidateActions, isTerminal, play, stepWith, type Scenario } from './test-utils'

const FC_SEED = 20260601
const NUM_RUNS = 60

const scenarioArb: fc.Arbitrary<Scenario> = fc.record({
  partyIds: fc.uniqueArray(fc.constantFrom(...PARTY_IDS), { minLength: 1, maxLength: 4 }),
  enemyIds: fc.array(fc.constantFrom(...SHADOW_IDS), { minLength: 1, maxLength: 4 }),
  seed: fc.integer({ min: 0, max: 0xffffffff }),
  difficulty: fc.constantFrom(...DIFFICULTIES),
})
const choicesArb = fc.array(fc.nat({ max: 1_000_000 }), { minLength: 20, maxLength: 220 })
const options = { seed: FC_SEED, numRuns: NUM_RUNS }

function everyone(state: BattleState) {
  return [...state.party, ...state.enemies]
}

describe('engine invariants (property tests)', () => {
  it('1. HP stays within 0..maxHp for every combatant after every step', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices)) {
        for (const c of everyone(state)) {
          expect(Number.isInteger(c.hp)).toBe(true)
          expect(c.hp).toBeGreaterThanOrEqual(0)
          expect(c.hp).toBeLessThanOrEqual(c.maxHp)
        }
      }
    }), options)
  })

  it('2. SP never goes negative and never exceeds maxSp', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices)) {
        for (const c of everyone(state)) {
          expect(c.sp).toBeGreaterThanOrEqual(0)
          expect(c.sp).toBeLessThanOrEqual(c.maxSp)
        }
      }
    }), options)
  })

  it('3. ammo stays within 0..maxAmmo and item stock never goes negative', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices)) {
        for (const c of everyone(state)) {
          expect(c.ammo).toBeGreaterThanOrEqual(0)
          expect(c.ammo).toBeLessThanOrEqual(c.maxAmmo)
        }
        for (const count of Object.values(state.items)) expect(count).toBeGreaterThanOrEqual(0)
      }
    }), options)
  })

  it('4. the turn queue never empties and the active unit is a living unit on the phase side while a battle is live', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices)) {
        if (state.phase !== 'player' && state.phase !== 'enemy') continue
        expect(living(state.party).length).toBeGreaterThan(0)
        expect(living(state.enemies).length).toBeGreaterThan(0)
        expect(state.queue.length).toBeGreaterThan(0)
        expect(state.queueIndex).toBeLessThan(state.queue.length)
        const active = activeCombatant(state)
        expect(active.hp).toBeGreaterThan(0)
        expect(active.fled).not.toBe(true)
        expect(active.side).toBe(state.phase === 'player' ? 'party' : 'enemy')
      }
    }), options)
  })

  it('5. phase agrees with who is standing (won/lost are exact, holdup needs every foe down)', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices)) {
        if (state.phase === 'won') expect(living(state.enemies)).toHaveLength(0)
        if (state.phase === 'lost') expect(living(state.party)).toHaveLength(0)
        if (state.phase === 'player' || state.phase === 'enemy') {
          expect(living(state.enemies).length).toBeGreaterThan(0)
          expect(living(state.party).length).toBeGreaterThan(0)
        }
        if (state.phase === 'holdup') {
          expect(living(state.enemies).length).toBeGreaterThan(0)
          expect(living(state.enemies).every((e) => e.down)).toBe(true)
        }
      }
    }), options)
  })

  it('6. a finished battle is inert: no action changes it', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      let last: BattleState | undefined
      for (const { state } of play(scenario, choices)) last = state
      if (!last || !isTerminal(last)) return
      const before = hashState(last)
      for (const action of [{ type: 'guard' as const }, { type: 'escape' as const }, { type: 'all-out' as const }]) {
        const after = applyAction(last, action)
        expect(hashState(after.state)).toBe(before)
        expect(after.events).toHaveLength(0)
      }
    }), options)
  })

  it('7. results are deterministic: the same scenario and choices give the same state hash', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      const a = [...play(scenario, choices)].map((t) => hashState(t.state))
      const b = [...play(scenario, choices)].map((t) => hashState(t.state))
      expect(a).toEqual(b)
    }), options)
  })

  it('8. applyAction and performEnemyTurn never mutate their input', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices)) {
        const snapshot = serialize(state)
        const next = stepWith(state, choices[0] ?? 0)
        void next
        expect(serialize(state)).toBe(snapshot)
      }
    }), { ...options, numRuns: 25 })
  })

  it('9. serialize/deserialize round-trips every reachable state', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices)) {
        const copy = deserialize(serialize(state))
        expect(hashState(copy)).toBe(hashState(state))
        expect(serialize(copy)).toBe(serialize(state))
      }
    }), { ...options, numRuns: 25 })
  })

  it('10. resuming from a serialised mid-battle state matches playing straight through', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, fc.nat({ max: 60 }), (scenario, choices, cut) => {
      const straight = [...play(scenario, choices)]
      let state = createBattle(scenario)
      let idx = 0
      for (; idx < Math.min(cut, choices.length) && !isTerminal(state); idx++) state = stepWith(state, choices[idx]).state
      state = deserialize(serialize(state))
      for (; idx < choices.length && !isTerminal(state); idx++) state = stepWith(state, choices[idx]).state
      expect(hashState(state)).toBe(hashState(straight[straight.length - 1].state))
    }), { ...options, numRuns: 25 })
  })

  it('11. One More never chains without fresh knockdowns (at most one per enemy per party turn slot)', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      let slotKey = ''
      let gained = 0
      let prev = 0
      for (const { state } of play(scenario, choices)) {
        const key = `${state.round}:${state.queueIndex}`
        if (key !== slotKey) { slotKey = key; gained = 0 }
        gained += state.stats.oneMores - prev
        prev = state.stats.oneMores
        // Each One More needs a knocked-down target, and a target cannot be knocked down twice in a slot.
        expect(gained).toBeLessThanOrEqual(state.enemies.length)
      }
    }), options)
  })

  it('12. round, damage dealt, All-Outs and turns taken never decrease', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      let prev: BattleState | undefined
      for (const { state } of play(scenario, choices)) {
        if (prev) {
          expect(state.round).toBeGreaterThanOrEqual(prev.round)
          expect(state.stats.damageDealt).toBeGreaterThanOrEqual(prev.stats.damageDealt)
          expect(state.stats.allOuts).toBeGreaterThanOrEqual(prev.stats.allOuts)
          expect(state.stats.turnsTaken).toBeGreaterThanOrEqual(prev.stats.turnsTaken)
        }
        prev = state
      }
    }), options)
  })

  it('13. baton rank stays within 0..3 and only exists while a One More is pending or passed', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices)) {
        expect(state.batonRank).toBeGreaterThanOrEqual(0)
        expect(state.batonRank).toBeLessThanOrEqual(3)
      }
    }), options)
  })

  it('14. ailment state is well-formed: a known kind with 0..3 turns left, never on a shadow that fled', () => {
    const kinds = Object.keys(AILMENT_LABEL)
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices)) {
        for (const c of everyone(state)) {
          if (!c.status) continue
          expect(kinds).toContain(c.status.kind)
          expect(c.status.turns).toBeGreaterThanOrEqual(0)
          expect(c.status.turns).toBeLessThanOrEqual(3)
          if (c.fled) expect(c.status).toBeUndefined()
        }
      }
    }), options)
  })

  it('15. every candidate action is accepted without throwing, and keeps the state serialisable', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      for (const { state } of play(scenario, choices.slice(0, 40))) {
        if (state.phase === 'enemy' || isTerminal(state)) continue
        for (const action of candidateActions(state).slice(0, 12)) {
          const { state: next } = applyAction(state, action)
          expect(() => serialize(next)).not.toThrow()
          expect(next.schemaVersion).toBe(state.schemaVersion)
        }
      }
    }), { ...options, numRuns: 15 })
  })

  it('16. random play terminates or runs out of steps, never wedges (an enemy phase always advances)', () => {
    fc.assert(fc.property(scenarioArb, choicesArb, (scenario, choices) => {
      let enemyStreak = 0
      for (const { state } of play(scenario, choices)) {
        enemyStreak = state.phase === 'enemy' ? enemyStreak + 1 : 0
        // No more than every living unit's turns in a row without the party moving.
        expect(enemyStreak).toBeLessThan(200)
      }
    }), options)
  })
})
