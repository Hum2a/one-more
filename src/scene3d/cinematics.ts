import { PerspectiveCamera, Vector3 } from 'three'
import { cameraPose } from './cameraRig'
import { unitPosition, type SceneUnit } from './presentation'

export type ShotKind = 'orbit' | 'push-in' | 'whip-pan' | 'over-shoulder' | 'hero' | 'freeze' | 'duo'
type Shot = { duration: number; priority: number; x: number; height: number; zoom: number }
export const SHOTS: Record<ShotKind, Shot> = {
  orbit: { duration: 780, priority: 1, x: 1.1, height: 0.25, zoom: 0.9 },
  'push-in': { duration: 820, priority: 3, x: 0.1, height: -0.35, zoom: 0.82 },
  'whip-pan': { duration: 620, priority: 2, x: -1.2, height: 0.1, zoom: 0.9 },
  'over-shoulder': { duration: 720, priority: 1, x: 1.45, height: 0.5, zoom: 0.95 },
  hero: { duration: 850, priority: 4, x: 0.55, height: -0.75, zoom: 0.85 },
  duo: { duration: 900, priority: 5, x: 1.15, height: -0.3, zoom: 0.86 },
  freeze: { duration: 900, priority: 5, x: 0, height: -0.5, zoom: 0.85 },
}
export const EVENT_SHOTS: Record<string, ShotKind | null> = {
  damage: 'over-shoulder', gun: 'over-shoulder', weak: 'push-in', technical: 'push-in', crit: 'hero',
  baton: 'whip-pan', showtime: 'duo', 'all-out': 'freeze', switch: 'orbit', summon: 'orbit', charge: 'hero',
  heal: null, miss: null, resist: null, null: null, drain: null, repel: null, down: 'push-in',
  'one-more': null, holdup: null, buff: null, status: null, guard: null, item: null, info: null,
  win: null, lose: null, negotiate: null, escape: null, instant: 'hero', barrier: null,
  counter: 'over-shoulder', telegraph: null, 'level-up': null, learn: null,
}

export function shotForEvent(kind?: string): ShotKind | null {
  return kind ? EVENT_SHOTS[kind] ?? null : null
}

export interface CinematicInput {
  key?: number
  kind?: string
  speed: number
  reducedMotion: boolean
  hitStop: boolean
}
export interface ShotClock {
  key?: number
  kind: ShotKind | null
  elapsed: number
}
export const idleShot = (): ShotClock => ({ kind: null, elapsed: 0 })

/** New event keys start once; prevents unrelated React renders restarting a shot.
 * A lower priority event may not interrupt the first 100 ms of a stronger shot. */
export function advanceShot(clock: ShotClock, input: CinematicInput, deltaMs: number): ShotClock {
  if (input.key === undefined || input.speed === Infinity) return idleShot()
  const kind = shotForEvent(input.kind)
  if (clock.key !== input.key) {
    if (clock.kind && kind && clock.elapsed < 100 && SHOTS[kind].priority < SHOTS[clock.kind].priority) {
      return { ...clock, elapsed: clock.elapsed + (input.hitStop ? 0 : Math.max(0, deltaMs) * input.speed) }
    }
    return { key: input.key, kind, elapsed: 0 }
  }
  if (!clock.kind) return clock
  const elapsed = clock.elapsed + (input.hitStop ? 0 : Math.max(0, deltaMs) * input.speed)
  return elapsed >= SHOTS[clock.kind].duration
    ? { key: clock.key, kind: null, elapsed }
    : { ...clock, elapsed }
}

type Position = [number, number, number]
export interface CinematicPose { position: Position; target: Position; fov: number }
const camera = new PerspectiveCamera()

/** Camera keyframes are deterministic. Pull back as far as needed for all actor
 * bounds, including wide billboard planes, at the actual rendered aspect. */
export function cinematicPose(aspect: number, units: SceneUnit[], targets: string[], clock: ShotClock, reducedMotion: boolean, participantUids: string[] = []): CinematicPose {
  const base = cameraPose(aspect)
  const result: CinematicPose = { position: [0, base.height, base.distance], target: [0, base.targetY, 0], fov: base.fov }
  if (!clock.kind) return result
  const shot = SHOTS[clock.kind]
  const t = clock.elapsed / shot.duration
  const strength = reducedMotion ? 0.2 : Math.sin(Math.PI * Math.min(1, t)) ** 2
  const focus = units.filter((u) => targets.includes(u.uid))
  const centroidX = (members: SceneUnit[]) => members.length ? members.reduce((sum, u) => sum + unitPosition(u)[0], 0) / members.length : 0
  const pair = clock.kind === 'duo' ? units.filter((u) => participantUids.includes(u.uid)) : []
  const focusMix = reducedMotion ? 0.5 : Math.max(0, Math.min(1, (t - 0.3) / 0.4))
  const easedMix = focusMix * focusMix * (3 - 2 * focusMix)
  const center = pair.length ? centroidX(pair) * (1 - easedMix) + centroidX(focus) * easedMix : centroidX(focus)
  result.target[0] = center * strength * 0.3
  result.position[0] = shot.x * strength * (clock.kind === 'duo' && !reducedMotion ? 1 - 2 * easedMix : 1) + result.target[0]
  result.position[1] += shot.height * strength
  result.position[2] *= 1 - (1 - shot.zoom) * strength
  camera.aspect = aspect
  camera.fov = base.fov
  camera.updateProjectionMatrix()
  for (let step = 0; step < 70; step++) {
    camera.position.set(...result.position)
    camera.lookAt(...result.target)
    camera.updateMatrixWorld()
    // Test bounding sphere corners rather than just unit centers.
    const visible = units.every((u) => {
      const [x, y, z] = unitPosition(u)
      return [-0.9, 0.9].every((dx) => [-0.85, 0.85].every((dy) => [-0.5, 0.5].every((dz) => {
        const p = new Vector3(x + dx, y + dy, z + dz).project(camera)
        return Math.abs(p.x) <= 0.94 && Math.abs(p.y) <= 0.94 && p.z > -1 && p.z < 1
      })))
    })
    if (visible) break
    result.position[2] += 0.5
  }
  return result
}
