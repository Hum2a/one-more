import { describe, expect, it, vi } from 'vitest'
import { supportsScene3D } from './capabilities'

describe('3D capability gate', () => {
  it('falls back on low memory and missing or failing WebGL2', () => {
    const getContext = vi.fn(() => ({ getExtension: () => null }))
    const canvas = () => ({ getContext }) as unknown as HTMLCanvasElement
    expect(supportsScene3D(canvas, 2)).toBe(false)
    expect(getContext).not.toHaveBeenCalled()
    expect(supportsScene3D(() => ({ getContext: () => null }) as unknown as HTMLCanvasElement, 4)).toBe(false)
    expect(supportsScene3D(() => { throw new Error('no GPU') }, 4)).toBe(false)
    expect(supportsScene3D(canvas, 4)).toBe(true)
  })
})
