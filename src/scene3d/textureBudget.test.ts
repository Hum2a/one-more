import { describe, expect, it } from 'vitest'
import { TEXTURE_BUDGET_BYTES, fitsTextureBudget, textureBytes } from './textureBudget'
describe('3D texture memory policy', () => {
  it('accounts for RGBA8 and mips and rejects excess or invalid images', () => {
    expect(textureBytes(1024, 1024)).toBe(5592406)
    expect(fitsTextureBudget(TEXTURE_BUDGET_BYTES - 1, 1)).toBe(true)
    expect(fitsTextureBudget(TEXTURE_BUDGET_BYTES, 1)).toBe(false)
    expect(fitsTextureBudget(0, textureBytes(16000, 16000))).toBe(false)
    expect(fitsTextureBudget(0, textureBytes(undefined, 100))).toBe(false)
  })
})
