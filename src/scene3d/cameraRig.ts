/** Deterministic default framing for the fixed battle formation. */
export interface CameraPose {
  fov: number
  distance: number
  height: number
  targetY: number
}

export function cameraPose(aspect: number, maxColumns = 5): CameraPose {
  const safeAspect = Math.max(0.35, Math.min(4, aspect))
  const fov = 46
  const halfVertical = (fov * Math.PI) / 360
  const halfHorizontal = Math.atan(Math.tan(halfVertical) * safeAspect)
  const radius = Math.max(2.4, (Math.min(5, maxColumns) - 1) * 0.83 + 0.7)
  const distance = Math.max(6.5, radius / Math.tan(halfHorizontal) + 2.5)
  return { fov, distance, height: Math.min(3.6, distance * 0.3), targetY: 0 }
}
