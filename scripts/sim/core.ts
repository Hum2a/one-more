import { SKILLS } from '../../src/game/data.ts'
import { activeCombatant, applyAction, createBattle, performEnemyTurn, skillCosts, type Action, type BattleEvent, type BattleState } from '../../src/engine/index.ts'
import type { Aggregate, BattleResult, BattleSpec, PartyPolicy, Tuning } from './types.ts'

/** Deterministic 32-bit mix of a base seed and a battle index. */
export function battleSeed(base: number, index: number): number {
  let h = (base ^ 0x9e3779b9) >>> 0
  h = Math.imul(h ^ (index + 1), 0x85ebca6b) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35) >>> 0
  h ^= h >>> 16
  return h >>> 0
}

/** Small seeded stream for policies (separate from the engine RNG so it cannot change battle outcomes). */
export function policyRng(seed: number): () => number {
  let s = (seed ^ 0xa5a5a5a5) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function applyTuning(state: BattleState, tuning: Tuning): void {
  for (const e of state.enemies) {
    e.maxHp = Math.max(1, Math.round(e.maxHp * tuning.enemyHpScale))
    e.hp = e.maxHp
    e.stats.st = Math.round(e.stats.st * tuning.enemyStatScale)
    e.stats.ma = Math.round(e.stats.ma * tuning.enemyStatScale)
  }
  for (const p of state.party) {
    p.maxHp = Math.max(1, Math.round(p.maxHp * tuning.partyHpScale))
    p.hp = p.maxHp
    p.stats.st = Math.round(p.stats.st * tuning.partyStatScale)
    p.stats.ma = Math.round(p.stats.ma * tuning.partyStatScale)
  }
}

const LANDED = new Set(['damage', 'weak', 'crit', 'resist', 'technical', 'null', 'drain', 'repel'])

function actionKey(action: Action): string {
  switch (action.type) {
    case 'skill': return `skill:${action.skillId}`
    case 'item': return `item:${action.itemId}`
    case 'negotiate': return `negotiate:${action.demand}`
    default: return action.type
  }
}

export function runBattle(spec: BattleSpec, policy: PartyPolicy): BattleResult {
  const result: BattleResult = {
    outcome: 'timeout', rounds: 0, partyTurns: 0, damageTaken: 0, spUsed: 0, weakHits: 0, landedHits: 0,
    allOuts: 0, oneMores: 0, yen: 0, picks: {},
  }
  try {
    let state = createBattle({ partyIds: spec.partyIds, enemyIds: spec.enemyIds, seed: spec.seed, difficulty: spec.tuning.difficulty, bondRanks: spec.bondRanks })
    applyTuning(state, spec.tuning)
    const rand = policyRng(spec.seed)
    const tally = (events: BattleEvent[]) => {
      for (const e of events) {
        if (e.actorUid?.startsWith('party-') && LANDED.has(e.kind)) {
          result.landedHits++
          if (e.kind === 'weak') result.weakHits++
        }
      }
    }
    for (let step = 0; step < spec.maxSteps; step++) {
      if (state.phase === 'won' || state.phase === 'lost' || state.phase === 'escaped') break
      const before = state.party.map((c) => c.hp)
      let events: BattleEvent[]
      if (state.phase === 'enemy') {
        const turn = performEnemyTurn(state)
        state = turn.state
        events = turn.events
      } else {
        const action = policy.choose(state, rand)
        if (action.type === 'skill') {
          const skill = SKILLS[action.skillId]
          if (skill) result.spUsed += skillCosts(activeCombatant(state), skill).sp
        }
        result.picks[actionKey(action)] = (result.picks[actionKey(action)] ?? 0) + 1
        const turn = applyAction(state, action)
        state = turn.state
        events = turn.events
      }
      tally(events)
      state.party.forEach((c, i) => { result.damageTaken += Math.max(0, before[i] - c.hp) })
    }
    result.outcome = state.phase === 'won' || state.phase === 'lost' || state.phase === 'escaped' ? state.phase : 'timeout'
    result.rounds = state.round
    result.partyTurns = state.stats.turnsTaken
    result.allOuts = state.stats.allOuts
    result.oneMores = state.stats.oneMores
    result.yen = state.stats.yenEarned
  } catch (error) {
    result.outcome = 'error'
    result.error = error instanceof Error ? error.message : String(error)
  }
  return result
}

export function emptyAggregate(): Aggregate {
  return {
    battles: 0, won: 0, lost: 0, escaped: 0, timeout: 0, errors: 0, sumRounds: 0, sumPartyTurns: 0, sumDamageTaken: 0,
    sumSpUsed: 0, weakHits: 0, landedHits: 0, sumAllOuts: 0, battlesWithAllOut: 0, sumOneMores: 0, sumYen: 0, picks: {},
  }
}

export function addResult(agg: Aggregate, r: BattleResult): void {
  agg.battles++
  if (r.outcome === 'won') agg.won++
  else if (r.outcome === 'lost') agg.lost++
  else if (r.outcome === 'escaped') agg.escaped++
  else if (r.outcome === 'timeout') agg.timeout++
  else { agg.errors++; agg.firstError ??= r.error }
  agg.sumRounds += r.rounds
  agg.sumPartyTurns += r.partyTurns
  agg.sumDamageTaken += r.damageTaken
  agg.sumSpUsed += r.spUsed
  agg.weakHits += r.weakHits
  agg.landedHits += r.landedHits
  agg.sumAllOuts += r.allOuts
  if (r.allOuts > 0) agg.battlesWithAllOut++
  agg.sumOneMores += r.oneMores
  agg.sumYen += r.yen
  for (const [key, count] of Object.entries(r.picks)) agg.picks[key] = (agg.picks[key] ?? 0) + count
}

export function mergeAggregate(into: Aggregate, from: Aggregate): void {
  for (const key of Object.keys(from) as (keyof Aggregate)[]) {
    if (key === 'picks') {
      for (const [k, v] of Object.entries(from.picks)) into.picks[k] = (into.picks[k] ?? 0) + v
    } else if (key === 'firstError') {
      into.firstError ??= from.firstError
    } else {
      (into[key] as number) += from[key] as number
    }
  }
}

/** Run battles [from, to) for one cell. Pure given its inputs, so it is safe on any thread. */
export function runChunk(base: Omit<BattleSpec, 'seed'>, baseSeed: number, from: number, to: number, policy: PartyPolicy): Aggregate {
  const agg = emptyAggregate()
  for (let i = from; i < to; i++) addResult(agg, runBattle({ ...base, seed: battleSeed(baseSeed, i) }, policy))
  return agg
}
