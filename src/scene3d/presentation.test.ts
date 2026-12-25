import { describe, expect, it } from 'vitest'
import { unitPosition, type SceneUnit } from './presentation'

describe('3D presentation formation', () => {
  it('centres one to five units on each side without overlap', () => {
    for (let count = 1; count <= 5; count++) {
      const xs = Array.from({ length: count }, (_, index) => unitPosition({ side: 'enemy', index, count } as SceneUnit)[0])
      expect(xs.reduce((a, b) => a + b, 0)).toBeCloseTo(0)
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(1)
    }
  })
})
