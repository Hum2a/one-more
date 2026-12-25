import type { BattleState } from '../engine'

export type MusicScreen = 'home' | 'preview' | 'battle' | 'settings' | 'codex' | 'bestiary' | 'palace' | 'mementos' | 'challenge' | 'profile' | 'compendium' | 'hotseat' | 'lobby' | 'online' | 'raid' | 'shop'
export type MusicMode = 'quick' | 'waves' | 'boss' | 'palace' | 'mementos' | 'challenge'

/** Adaptive music states. Missing package tracks are silence, not a substitute. */
export const MUSIC_STATES = ['title', 'battle', 'advantage', 'danger', 'boss', 'victory', 'results'] as const
export type MusicState = (typeof MUSIC_STATES)[number]
export const MUSIC_LAYERS = ['rhythm', 'bass', 'lead'] as const
export type MusicLayer = (typeof MUSIC_LAYERS)[number]

/** Default tempo used to snap crossfades when a package track has no BPM metadata. */
export const MUSIC_BPM = 132
export const CROSSFADE_BEATS = 2
export const DANGER_HP_RATIO = 0.3

export type MusicIntensity = 0 | 1 | 2

export interface MusicWorld {
  screen: MusicScreen
  mode: MusicMode
  battle: BattleState | null
}

export function beatMs(bpm: number = MUSIC_BPM): number {
  return 60000 / Math.max(1, bpm)
}

/** Next beat-aligned time at or after `nowMs`. */
export function nextBeatAt(nowMs: number, bpm: number = MUSIC_BPM, originMs = 0): number {
  const step = beatMs(bpm)
  const elapsed = Math.max(0, nowMs - originMs)
  const beats = Math.ceil(elapsed / step - 1e-9)
  return originMs + beats * step
}

export function crossfadeMs(bpm: number = MUSIC_BPM): number {
  return beatMs(bpm) * CROSSFADE_BEATS
}

export function partyHpRatio(battle: BattleState): number {
  let hp = 0
  let max = 0
  for (const unit of battle.party) {
    hp += Math.max(0, unit.hp)
    max += Math.max(0, unit.maxHp)
  }
  if (max <= 0) return 1
  return hp / max
}

export function downedEnemyCount(battle: BattleState): number {
  return battle.enemies.filter((unit) => unit.hp > 0 && unit.down).length
}

export function musicIntensity(battle: BattleState | null): MusicIntensity {
  if (!battle) return 0
  const downs = downedEnemyCount(battle)
  if (downs >= 2 || battle.phase === 'holdup' || battle.pendingOneMore) return 2
  if (downs >= 1 || battle.batonRank > 0) return 1
  return 0
}

export function layersForIntensity(intensity: MusicIntensity): MusicLayer[] {
  if (intensity >= 2) return ['rhythm', 'bass', 'lead']
  if (intensity >= 1) return ['rhythm', 'bass']
  return ['rhythm']
}

export function musicStateFromWorld(world: MusicWorld): MusicState {
  const { screen, mode, battle } = world
  if (screen === 'preview') return 'results'
  if (screen !== 'battle' || !battle) return 'title'
  if (battle.phase === 'won') return 'victory'
  if (battle.phase === 'lost' || battle.phase === 'escaped') return 'results'
  if (mode === 'boss') return 'boss'
  if (partyHpRatio(battle) <= DANGER_HP_RATIO) return 'danger'
  if (battle.phase === 'holdup' || downedEnemyCount(battle) >= 2) return 'advantage'
  return 'battle'
}

export function musicCueIds(state: MusicState, intensity: MusicIntensity): string[] {
  const layers = layersForIntensity(intensity).map((layer) => `music.${state}.${layer}`)
  return [...layers, `music.${state}`]
}

export interface MusicTransition {
  from: MusicState
  to: MusicState
  atMs: number
  fadeMs: number
}

export function planTransition(
  from: MusicState,
  to: MusicState,
  nowMs: number,
  bpm: number = MUSIC_BPM,
  originMs = 0,
): MusicTransition {
  const atMs = from === to ? nowMs : nextBeatAt(nowMs, bpm, originMs)
  return { from, to, atMs, fadeMs: from === to ? 0 : crossfadeMs(bpm) }
}
