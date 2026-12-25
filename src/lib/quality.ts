import type { QualityTier } from './prefs'

export type ResolvedQuality = 'low' | 'medium' | 'high'
export interface QualityCapabilities {
  deviceMemory?: number
  hardwareConcurrency?: number
  reducedMotion?: boolean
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
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
}

export function qualityFromQuery(search: string): QualityTier | null {
  const value = new URLSearchParams(search).get('quality')
  return value === 'auto' || value === 'low' || value === 'medium' || value === 'high' ? value : null
}
