import type { BattleEvent } from '../engine'
import type { BattleSpeed } from './battleSpeed'

export const JUICE_STORAGE_KEY = 'one-more:juice'
/** Hard cap so impact flashes cannot strobe faster than 3 Hz. */
export const FLASH_MAX_PER_SEC = 3
export const FLASH_WINDOW_MS = 1000

export interface JuiceSettings {
  enabled: boolean
  shake: boolean
  hitStop: boolean
  flash: boolean
  haptics: boolean
  /** 0–1 multiplier applied to shake / hit-stop / flash strength. */
  intensity: number
}

export const defaultJuiceSettings = (): JuiceSettings => ({
  enabled: true,
  shake: true,
  hitStop: true,
  flash: true,
  haptics: true,
  intensity: 1,
})

export function clamp01(value: number, fallback = 1): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(1, Math.max(0, value))
}

export function normalizeJuiceSettings(value: unknown): JuiceSettings {
  const fallback = defaultJuiceSettings()
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Partial<JuiceSettings>
  return {
    enabled: raw.enabled !== false,
    shake: raw.shake !== false,
    hitStop: raw.hitStop !== false,
    flash: raw.flash !== false,
    haptics: raw.haptics !== false,
    intensity: clamp01(typeof raw.intensity === 'number' ? raw.intensity : fallback.intensity),
  }
}

export function readJuiceSettings(): JuiceSettings {
  try {
    return normalizeJuiceSettings(JSON.parse(localStorage.getItem(JUICE_STORAGE_KEY) ?? 'null'))
  } catch {
    return defaultJuiceSettings()
  }
}

export function writeJuiceSettings(settings: JuiceSettings): void {
  try { localStorage.setItem(JUICE_STORAGE_KEY, JSON.stringify(normalizeJuiceSettings(settings))) } catch { /* private mode */ }
}

export interface JuiceProfile {
  shake: number
  hitStopMs: number
  flashes: number
  vibrate: number[]
}

export const JUICE_PROFILES = {
  weak: { shake: 0.7, hitStopMs: 70, flashes: 1, vibrate: [16, 24, 16] },
  crit: { shake: 1, hitStopMs: 110, flashes: 2, vibrate: [24, 18, 40] },
  down: { shake: 0.85, hitStopMs: 90, flashes: 1, vibrate: [28, 30, 28] },
  'all-out': { shake: 1, hitStopMs: 140, flashes: 2, vibrate: [40, 24, 40, 24, 70] },
  boss: { shake: 0.9, hitStopMs: 100, flashes: 1, vibrate: [22, 20, 36] },
} as const satisfies Record<string, JuiceProfile>

export type JuiceKind = keyof typeof JUICE_PROFILES

export function prefersReducedMotion(media?: { matches: boolean } | null): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.motion === 'reduce') return true
  if (media) return media.matches
  if (typeof matchMedia !== 'function') return false
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

export interface JuiceContext {
  speed: BattleSpeed
  settings: JuiceSettings
  reducedMotion: boolean
  bossHit: boolean
}

export function juiceKindFromEvents(events: BattleEvent[], bossHit: boolean): JuiceKind | null {
  const kinds = new Set(events.map((event) => event.kind))
  if (kinds.has('all-out')) return 'all-out'
  if (kinds.has('crit')) return 'crit'
  if (kinds.has('weak') || kinds.has('technical')) return 'weak'
  if (kinds.has('down')) return 'down'
  if (bossHit && (kinds.has('damage') || kinds.has('gun'))) return 'boss'
  return null
}

export interface JuicePlan {
  kind: JuiceKind
  shake: boolean
  hitStopMs: number
  flashes: number
  vibrate: number[]
}

/**
 * Resolve a juice plan. Instant speed disables hit-stop and shake.
 * Reduced motion disables every visual/haptic channel.
 */
export function planJuice(kind: JuiceKind | null, ctx: JuiceContext): JuicePlan | null {
  if (!kind) return null
  if (!ctx.settings.enabled || ctx.reducedMotion) return null
  const profile = JUICE_PROFILES[kind]
  const scale = ctx.settings.intensity
  const instant = ctx.speed === 'instant'
  const shake = !instant && ctx.settings.shake && profile.shake * scale > 0
  const hitStopMs = !instant && ctx.settings.hitStop ? Math.round(profile.hitStopMs * scale) : 0
  const flashes = ctx.settings.flash ? Math.min(profile.flashes, FLASH_MAX_PER_SEC) : 0
  const vibrate = ctx.settings.haptics ? profile.vibrate.map((ms) => Math.max(1, Math.round(ms * scale))) : []
  if (!shake && hitStopMs <= 0 && flashes <= 0 && vibrate.length === 0) return null
  return { kind, shake, hitStopMs, flashes, vibrate }
}

/** Drop flashes that would exceed FLASH_MAX_PER_SEC in the trailing window. */
export function allowFlash(historyMs: number[], nowMs: number, windowMs = FLASH_WINDOW_MS, max = FLASH_MAX_PER_SEC): boolean {
  const recent = historyMs.filter((stamp) => nowMs - stamp < windowMs)
  return recent.length < max
}

export function recordFlash(historyMs: number[], nowMs: number, windowMs = FLASH_WINDOW_MS): number[] {
  return [...historyMs.filter((stamp) => nowMs - stamp < windowMs), nowMs]
}

export function vibrateIfAllowed(pattern: number[], vibrateFn?: (pattern: number[]) => boolean): boolean {
  if (!pattern.length) return false
  if (vibrateFn) return vibrateFn(pattern)
  if (typeof navigator === 'undefined') return false
  let played = false
  try {
    for (const pad of navigator.getGamepads?.() ?? []) {
      const actuator = (pad as (Gamepad & { vibrationActuator?: { playEffect: (kind: string, options: { duration: number; strongMagnitude: number; weakMagnitude: number }) => Promise<unknown> } }) | null)?.vibrationActuator
      if (!actuator) continue
      void actuator.playEffect('dual-rumble', { duration: Math.min(500, pattern.reduce((sum, ms) => sum + ms, 0)), strongMagnitude: 0.55, weakMagnitude: 0.35 }).catch(() => {})
      played = true
    }
  } catch { /* disconnected controller */ }
  try { return (typeof navigator.vibrate === 'function' && navigator.vibrate(pattern)) || played } catch { return played }
}
