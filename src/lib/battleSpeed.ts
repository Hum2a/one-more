import type { Mode } from '../ui/types'

/** How fast battle presentation plays. The engine never reads this. */
export type BattleSpeed = '1x' | '2x' | '4x' | 'instant'

export const BATTLE_SPEEDS: readonly BattleSpeed[] = ['1x', '2x', '4x', 'instant']
export const SPEED_LABEL: Record<BattleSpeed, string> = { '1x': '1x', '2x': '2x', '4x': '4x', instant: 'Instant' }
export const SPEED_STORAGE_KEY = 'one-more:battle-speed'

const MODES: readonly Mode[] = ['quick', 'waves', 'boss', 'palace', 'mementos', 'challenge']

export type SpeedByMode = Record<Mode, BattleSpeed>

export function defaultSpeeds(): SpeedByMode {
  return { quick: '1x', waves: '1x', boss: '1x', palace: '1x', mementos: '1x', challenge: '1x' }
}

export function isBattleSpeed(value: unknown): value is BattleSpeed {
  return typeof value === 'string' && (BATTLE_SPEEDS as readonly string[]).includes(value)
}

export function normalizeSpeeds(value: unknown): SpeedByMode {
  const next = defaultSpeeds()
  if (!value || typeof value !== 'object') return next
  const raw = value as Record<string, unknown>
  for (const mode of MODES) if (isBattleSpeed(raw[mode])) next[mode] = raw[mode]
  return next
}

/** Time multiplier for presentation delays. Instant collapses them to zero. */
export function speedFactor(speed: BattleSpeed): number {
  if (speed === '2x') return 2
  if (speed === '4x') return 4
  if (speed === 'instant') return Infinity
  return 1
}

/** Scale a presentation delay in ms. Instant gives 0. */
export function scaleMs(ms: number, speed: BattleSpeed): number {
  const factor = speedFactor(speed)
  return factor === Infinity ? 0 : Math.round(ms / factor)
}

/** Value for the `--fx-scale` CSS variable that multiplies animation durations. */
export function cssScale(speed: BattleSpeed): number {
  const factor = speedFactor(speed)
  return factor === Infinity ? 0.01 : 1 / factor
}

export function nextSpeed(speed: BattleSpeed): BattleSpeed {
  return BATTLE_SPEEDS[(BATTLE_SPEEDS.indexOf(speed) + 1) % BATTLE_SPEEDS.length]
}

export function readSpeeds(): SpeedByMode {
  try { return normalizeSpeeds(JSON.parse(localStorage.getItem(SPEED_STORAGE_KEY) ?? 'null')) } catch { return defaultSpeeds() }
}

export function writeSpeeds(speeds: SpeedByMode): void {
  try { localStorage.setItem(SPEED_STORAGE_KEY, JSON.stringify(speeds)) } catch { /* private mode or full */ }
}
