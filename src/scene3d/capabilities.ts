/** Conservative opt-in gate. A missing or weak WebGL2 device keeps the DOM arena. */
export function supportsScene3D(
  makeCanvas: () => Pick<HTMLCanvasElement, 'getContext'>,
  deviceMemory?: number,
): boolean {
  if (deviceMemory !== undefined && deviceMemory <= 2) return false
  try {
    const gl = makeCanvas().getContext('webgl2')
    if (!gl) return false
    ;(gl as WebGL2RenderingContext).getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

let cached: boolean | undefined
export function canUseScene3D(): boolean {
  if (cached === undefined) {
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    cached = supportsScene3D(() => document.createElement('canvas'), memory)
  }
  return cached
}
