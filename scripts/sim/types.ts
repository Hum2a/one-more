import type { Action, BattleState, Difficulty } from '../../src/engine/index.ts'

/** A party policy picks the next party action. It must not touch `state`. */
export interface PartyPolicy {
  readonly name: string
  /** `rand` is a seeded 0..1 stream owned by the simulator (never the engine RNG). */
  choose(state: BattleState, rand: () => number): Action
}

/** Per-battle setup overrides, applied after `createBattle`. 1 means "unchanged". */
export interface Tuning {
  difficulty: Difficulty
  /** Multiplies enemy max HP (on top of the difficulty scale). */
  enemyHpScale: number
  /** Multiplies enemy St and Ma, which scales the damage they deal. */
  enemyStatScale: number
  /** Multiplies party max HP. */
  partyHpScale: number
  /** Multiplies party St and Ma. */
  partyStatScale: number
}

export const TUNING_KEYS = ['difficulty', 'enemyHpScale', 'enemyStatScale', 'partyHpScale', 'partyStatScale'] as const
export type TuningKey = (typeof TUNING_KEYS)[number]

export const DEFAULT_TUNING: Tuning = { difficulty: 'normal', enemyHpScale: 1, enemyStatScale: 1, partyHpScale: 1, partyStatScale: 1 }

export interface Encounter { name: string; enemyIds: string[] }

export interface BattleSpec {
  partyIds: string[]
  enemyIds: string[]
  seed: number
  tuning: Tuning
  maxSteps: number
  bondRanks?: Record<string, number>
}

export type Outcome = 'won' | 'lost' | 'escaped' | 'timeout' | 'error'

export interface BattleResult {
  outcome: Outcome
  rounds: number
  partyTurns: number
  damageTaken: number
  spUsed: number
  weakHits: number
  landedHits: number
  allOuts: number
  oneMores: number
  yen: number
  picks: Record<string, number>
  error?: string
}

/** Integer-only sums so merging in any order (any worker count) is exact. */
export interface Aggregate {
  battles: number
  won: number
  lost: number
  escaped: number
  timeout: number
  errors: number
  sumRounds: number
  sumPartyTurns: number
  sumDamageTaken: number
  sumSpUsed: number
  weakHits: number
  landedHits: number
  sumAllOuts: number
  battlesWithAllOut: number
  sumOneMores: number
  sumYen: number
  picks: Record<string, number>
  firstError?: string
}
