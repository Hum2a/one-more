/** Conservative RGBA8 + mip chain estimate for the keyless renderer's stills. */
export const TEXTURE_BUDGET_BYTES = 64 * 1024 * 1024
export function textureBytes(width?: number, height?: number): number {
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) return Infinity
  return Math.ceil(width * height * 4 * 4 / 3)
}
export function fitsTextureBudget(bytes: number, next: number): boolean {
  return Number.isFinite(bytes) && Number.isFinite(next) && bytes >= 0 && next >= 0 && bytes + next <= TEXTURE_BUDGET_BYTES
}
