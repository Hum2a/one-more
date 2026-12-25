import type { QualityTier } from './prefs'
import { prefersReducedMotion } from './juice'

export type ResolvedQuality = 'low' | 'medium' | 'high'
export interface QualityCapabilities {
  deviceMemory?: number
  hardwareConcurrency?: number
  reducedMotion?: boolean
  gpuConstrained?: boolean
  batteryConstrained?: boolean
}

export interface QualityBudget {
  particleScale: number
  dprCap: number
  shadows: boolean
  blur: boolean
  postEffects: boolean
}

/** Shared budget contract for 2D effects and future 3D renderers. */
export const QUALITY_BUDGETS: Record<ResolvedQuality, QualityBudget> = {
  low: { particleScale: 0.35, dprCap: 1, shadows: false, blur: false, postEffects: false },
  medium: { particleScale: 0.7, dprCap: 1.5, shadows: true, blur: false, postEffects: false },
  high: { particleScale: 1, dprCap: 2, shadows: true, blur: true, postEffects: true },
}

export function detectQuality(capabilities: QualityCapabilities): ResolvedQuality {
  if (capabilities.batteryConstrained || capabilities.gpuConstrained) return 'low'
  if (capabilities.deviceMemory !== undefined && capabilities.deviceMemory <= 2) return 'low'
  if (capabilities.hardwareConcurrency !== undefined && capabilities.hardwareConcurrency <= 2) return 'low'
  if (capabilities.reducedMotion) return 'medium'
  if (capabilities.deviceMemory !== undefined && capabilities.deviceMemory >= 8 &&
      capabilities.hardwareConcurrency !== undefined && capabilities.hardwareConcurrency >= 8) return 'high'
  return 'medium'
}

export function resolveQuality(choice: QualityTier, capabilities: QualityCapabilities): ResolvedQuality {
  return choice === 'auto' ? detectQuality(capabilities) : choice
}

export function browserQualityCapabilities(): QualityCapabilities {
  const navigatorWithMemory = navigator as Navigator & { deviceMemory?: number }
  return {
    deviceMemory: navigatorWithMemory.deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency,
    reducedMotion: prefersReducedMotion(),
  }
}

export function qualityFromQuery(search: string): QualityTier | null {
  const value = new URLSearchParams(search).get('quality')
  return value === 'auto' || value === 'low' || value === 'medium' || value === 'high' ? value : null
}


const TIERS = ['low', 'medium', 'high'] as const
export interface QualityWindow { frames: number; slowFrames: number }
export interface AutoQualityState {
  tier: ResolvedQuality
  slowWindows: number
  goodWindows: number
}
export function updateAutoQuality(
  current: AutoQualityState, ceiling: ResolvedQuality, sample: QualityWindow,
): AutoQualityState {
  let tier = Math.min(TIERS.indexOf(current.tier), TIERS.indexOf(ceiling))
  if (tier !== TIERS.indexOf(current.tier)) return { tier: TIERS[tier], slowWindows: 0, goodWindows: 0 }
  if (sample.frames < 15) return { ...current, slowWindows: 0, goodWindows: 0 }
  const ratio = sample.slowFrames / sample.frames
  const slowWindows = ratio >= 0.25 ? current.slowWindows + 1 : 0
  const goodWindows = ratio <= 0.05 ? current.goodWindows + 1 : 0
  if (slowWindows >= 3 && tier > 0) {
    tier--
    return { tier: TIERS[tier], slowWindows: 0, goodWindows: 0 }
  }
  if (goodWindows >= 8 && tier < TIERS.indexOf(ceiling)) {
    tier++
    return { tier: TIERS[tier], slowWindows: 0, goodWindows: 0 }
  }
  return { tier: TIERS[tier], slowWindows, goodWindows }
}

interface BatteryHint extends EventTarget {
  level: number
  charging: boolean
}

/** Local-only hints; no GPU strings, adapter IDs, battery levels or metrics are stored/sent. */
export function observeAutoQuality(
  onTier: (tier: ResolvedQuality) => void,
  sampleBattleFrames: boolean,
): () => void {
  let live = true
  let raf = 0
  let battery: BatteryHint | undefined
  const base = browserQualityCapabilities()
  // Request a context only when entering auto; decline software/major-caveat contexts.
  // Release immediately; the game renderer owns the real context.
  const canvas = document.createElement('canvas')
  try {
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    base.gpuConstrained = !gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { /* absent/disabled API: stick to CPU and memory hints */ }
  let ceiling = detectQuality(base)
  let state: AutoQualityState = { tier: ceiling, slowWindows: 0, goodWindows: 0 }
  onTier(state.tier)
  let started = 0
  let previous = 0
  let frames = 0
  let slowFrames = 0
  const reset = () => {
    started = 0; previous = 0; frames = 0; slowFrames = 0
    state = { ...state, slowWindows: 0, goodWindows: 0 }
  }
  const updateBattery = () => {
    if (!live || !battery) return
    ceiling = detectQuality({ ...base, batteryConstrained: !battery.charging && battery.level <= 0.15 })
    // Clamp weak-device/battery hints immediately; recover gradually through good frame windows.
    if (TIERS.indexOf(state.tier) > TIERS.indexOf(ceiling)) {
      state = { tier: ceiling, slowWindows: 0, goodWindows: 0 }
      onTier(state.tier)
    }
  }
  const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryHint> }
  nav.getBattery?.().then((hint) => {
    if (!live) return
    battery = hint
    hint.addEventListener('levelchange', updateBattery)
    hint.addEventListener('chargingchange', updateBattery)
    updateBattery()
  }).catch(() => { /* optional browser permission/API */ })
  const tick = (now: number) => {
    if (!live) return
    if (document.hidden) { reset(); raf = requestAnimationFrame(tick); return }
    if (!started) { started = now; previous = now }
    else {
      const elapsed = now - previous
      previous = now
      if (elapsed > 0) { frames++; if (elapsed > 22) slowFrames++ }
      if (now - started >= 1000) {
        const next = updateAutoQuality(state, ceiling, { frames, slowFrames })
        if (next.tier !== state.tier) onTier(next.tier)
        state = next
        started = now; frames = 0; slowFrames = 0
      }
    }
    raf = requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange', reset)
  if (sampleBattleFrames) raf = requestAnimationFrame(tick)
  return () => {
    live = false
    cancelAnimationFrame(raf)
    document.removeEventListener('visibilitychange', reset)
    battery?.removeEventListener('levelchange', updateBattery)
    battery?.removeEventListener('chargingchange', updateBattery)
  }
}
