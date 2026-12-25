/** Plain presentation data passed from the React battle screen to the renderer. */
export interface SceneUnit {
  uid: string
  side: 'party' | 'enemy'
  index: number
  count: number
  alive: boolean
  down: boolean
  active: boolean
  targetable: boolean
  accent: string
  artUrl: string | null
}

export interface SceneArena {
  id: string
  sky: string
  ground: string
  fog: { color: string; near: number; far: number }
  light: { color: string; intensity: number }
  props: { kind: 'pillar' | 'panel'; x: number; z: number; color: string; width?: number; height?: number }[]
}

export interface ScenePresentation {
  arena: SceneArena
  effectsOn: boolean
  units: SceneUnit[]
  actorUid?: string
  participantUids?: string[]
  targetUids: string[]
  animationKey?: number
  animationKind?: string
  animationSpeed?: number
  reducedMotion?: boolean
  hitStop?: boolean
  effectElement?: string
  summonArt?: string | null
  lowQuality?: boolean
}

export function unitPosition(unit: SceneUnit): [number, number, number] {
  const spread = Math.min(1.65, 4.8 / Math.max(1, unit.count - 1))
  const x = (unit.index - (unit.count - 1) / 2) * spread
  return [x, 0, unit.side === 'party' ? 1.2 : -1.3]
}
