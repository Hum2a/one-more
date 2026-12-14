import type { BattleState } from './types'

export function rng(state: BattleState): number {
  // mulberry32 — small, deterministic, good enough for a simulator.
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0
  let t = state.rngState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function randomOf<T>(state: BattleState, list: T[]): T {
  return list[Math.floor(rng(state) * list.length)]
}

export function randomEnemyTeam(seed: number, size: number, pool: string[]): string[] {
  let s = seed >>> 0
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  return Array.from({ length: size }, () => pool[Math.floor(next() * pool.length)])
}
