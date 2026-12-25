import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { EVENT_SHOTS, SHOTS, advanceShot, cinematicPose, idleShot } from './cinematics'
import { unitPosition, type SceneUnit } from './presentation'

describe('cinematic camera', () => {
  it('defines major event priorities and gives non-action events no shot', () => {
    expect(EVENT_SHOTS['all-out']).toBe('freeze')
    expect(EVENT_SHOTS.baton).toBe('whip-pan')
    expect(EVENT_SHOTS.showtime).toBe('duo')
    expect(EVENT_SHOTS.crit).toBe('hero')
    expect(EVENT_SHOTS.heal).toBeNull()
  })
  it('supports speed changes, skip, hit-stop and repeat renders', () => {
    const input = { key: 1, kind: 'crit', speed: 1, reducedMotion: false, hitStop: false }
    const start = advanceShot(idleShot(), input, 0)
    const elapsed = advanceShot(start, input, 100)
    expect(advanceShot(elapsed, { ...input, hitStop: true }, 100)).toEqual(elapsed)
    expect(advanceShot(elapsed, { ...input, speed: 4 }, 100).elapsed).toBe(500)
    expect(advanceShot(elapsed, { ...input, speed: Infinity }, 1)).toEqual(idleShot())
    expect(advanceShot(elapsed, { ...input, key: undefined }, 1)).toEqual(idleShot())
    expect(advanceShot(start, { ...input, key: 2, kind: 'damage' }, 100)).toEqual({ ...start, elapsed: 100 })
    expect(advanceShot(start, { ...input, key: 2, kind: 'all-out' }, 1).kind).toBe('freeze')
    expect(advanceShot(elapsed, input, 850).kind).toBeNull()
  })
  it('starts the Showtime shot on the pair and transitions smoothly toward actual victims', () => {
    const units = [
      { uid: 'p0', side: 'party', index: 0, count: 4 },
      { uid: 'p1', side: 'party', index: 1, count: 4 },
      { uid: 'e3', side: 'enemy', index: 3, count: 4 },
    ] as SceneUnit[]
    const early = { kind: 'duo' as const, elapsed: 270, key: 1 }
    const late = { ...early, elapsed: 630 }
    const start = cinematicPose(16 / 9, units, ['e3'], early, false, ['p0', 'p1'])
    const finish = cinematicPose(16 / 9, units, ['e3'], late, false, ['p0', 'p1'])
    expect(start.target[0]).toBeLessThan(0)
    expect(finish.target[0]).toBeGreaterThan(0)
    expect(cinematicPose(16 / 9, units, ['e3'], early, true, ['p0', 'p1'])).toEqual(cinematicPose(16 / 9, units, ['e3'], late, true, ['p0', 'p1']))
  })
  it('frames all unit bounds across shots and viewports', () => {
    const units = ['party', 'enemy'].flatMap((side) => Array.from({ length: side === 'party' ? 4 : 5 }, (_, index) => ({
      uid: side + index, side, index, count: side === 'party' ? 4 : 5,
    } as SceneUnit)))
    for (const aspect of [0.35, 0.46, 1, 16 / 9, 3.5]) {
      for (const [kind, shot] of Object.entries(SHOTS)) {
        for (const reduced of [false, true]) {
          const clock = { kind: kind as keyof typeof SHOTS, elapsed: shot.duration / 2, key: 1 }
          const pose = cinematicPose(aspect, units, ['party0', 'enemy0'], clock, reduced)
          expect(cinematicPose(aspect, units, ['party0', 'enemy0'], clock, reduced)).toEqual(pose)
          const camera = new PerspectiveCamera(pose.fov, aspect, 0.1, 100)
          camera.position.set(...pose.position)
          camera.lookAt(...pose.target)
          camera.updateMatrixWorld()
          for (const unit of units) {
            const [x, y, z] = unitPosition(unit)
            for (const dx of [-0.9, 0.9]) for (const dy of [-0.85, 0.85]) for (const dz of [-0.5, 0.5]) {
              const p = new Vector3(x + dx, y + dy, z + dz).project(camera)
              expect(Math.abs(p.x)).toBeLessThanOrEqual(0.94)
              expect(Math.abs(p.y)).toBeLessThanOrEqual(0.94)
            }
          }
        }
      }
    }
  })
})
