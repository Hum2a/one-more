import type { SceneUnit } from './presentation'

/** Shared gate for canvas rays and the existing accessible DOM unit controls.
 * Never select through an occluding non-targetable unit. */
export function pickTarget(units: readonly SceneUnit[], hitUid?: string): string | null {
  if (!hitUid) return null
  return units.some((unit) => unit.uid === hitUid && unit.targetable) ? hitUid : null
}
