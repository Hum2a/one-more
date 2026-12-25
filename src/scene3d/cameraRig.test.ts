import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { cameraPose } from './cameraRig'
import { unitPosition, type SceneUnit } from './presentation'

describe('default battle camera', () => {
  it('frames one to five enemies and four allies at phone through ultrawide aspects', () => {
    for (const aspect of [390 / 844, 430 / 600, 1, 16 / 9, 3440 / 1440]) {
      for (let count = 1; count <= 5; count++) {
        const pose = cameraPose(aspect, count)
        const camera = new PerspectiveCamera(pose.fov, aspect, 0.1, 100)
        camera.position.set(0, pose.height, pose.distance)
        camera.lookAt(0, pose.targetY, 0)
        camera.updateMatrixWorld()
        for (const side of ['party', 'enemy'] as const) {
          const columns = side === 'party' ? 4 : count
          for (let index = 0; index < columns; index++) {
            const [x, y, z] = unitPosition({ side, index, count: columns } as SceneUnit)
            for (const top of [-0.7, 0.7]) {
              const projected = new Vector3(x, y + top, z).project(camera)
              expect(Math.abs(projected.x)).toBeLessThan(0.93)
              expect(Math.abs(projected.y)).toBeLessThan(0.93)
            }
          }
        }
      }
    }
  })
})
