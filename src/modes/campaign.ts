import { CONTENT_VERSION, WAVE_TIERS } from '../game/data'
import { randomEnemyTeam } from '../engine'

export type PalaceNode =
  | { kind: 'encounter'; enemyIds: string[] }
  | { kind: 'safe-room' }
  | { kind: 'treasure'; itemId: string; count: number }
  | { kind: 'boss'; enemyIds: string[] }

export interface PalaceFloor { title: string; scene: string; nodes: PalaceNode[] }

/** Original short scenes and existing content ids. Encounter draws use only the run seed. */
export const FIRST_PALACE = [
  { title: 'Entrance', scene: 'A narrow gate opens onto a silent hall.', pool: 0, count: 2, treasure: 'medicine' },
  { title: 'Gallery', scene: 'Empty frames lean against the walls.', pool: 1, count: 2, treasure: 'snuff-soul' },
  { title: 'Atrium', scene: 'Footsteps echo beneath a glass ceiling.', pool: 2, count: 3, treasure: 'medicine' },
  { title: 'Upper Walk', scene: 'The stairwell bends toward a locked door.', pool: 2, count: 3, treasure: 'revival-bead' },
  { title: 'Vault', scene: 'A quiet machine guards the final chamber.', pool: 0, count: 2, treasure: 'snuff-soul' },
] as const

export interface PalaceRun {
  schemaVersion: 1
  contentVersion: string
  seed: number
  floors: PalaceFloor[]
  floorIndex: number
  nodeIndex: number
  phase: 'active' | 'won' | 'lost'
  /** HP and SP carry into the next encounter; absent entries start at full health. */
  carry: Record<string, { hp: number; sp: number }>
  items: Record<string, number>
}

export function createPalaceRun(seed: number): PalaceRun {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Seed must be a uint32.')
  const floors = FIRST_PALACE.map((floor, index): PalaceFloor => {
    const pool = WAVE_TIERS[Math.min(floor.pool, WAVE_TIERS.length - 1)]
    if (!pool?.length) throw new Error('Campaign encounter pool is empty.')
    const encounter: PalaceNode = { kind: 'encounter', enemyIds: randomEnemyTeam((seed + index * 7919) >>> 0, floor.count, pool) }
    return {
      title: floor.title,
      scene: floor.scene,
      nodes: index === FIRST_PALACE.length - 1
        ? [{ kind: 'safe-room' }, { kind: 'treasure', itemId: floor.treasure, count: 1 }, { kind: 'boss', enemyIds: ['gilded-automaton'] }]
        : [encounter, { kind: 'treasure', itemId: floor.treasure, count: 1 }, { kind: 'safe-room' }],
    }
  })
  return { schemaVersion: 1, contentVersion: CONTENT_VERSION, seed, floors, floorIndex: 0, nodeIndex: 0, phase: 'active', carry: {}, items: {} }
}

export function currentPalaceNode(run: PalaceRun): PalaceNode | null {
  return run.phase === 'active' ? run.floors[run.floorIndex]?.nodes[run.nodeIndex] ?? null : null
}

/** Advance only after the current room is completed; battle loss ends the run. */
export function advancePalaceRun(run: PalaceRun, result: { won?: boolean; carry?: PalaceRun['carry']; items?: PalaceRun['items'] } = {}): PalaceRun {
  const node = currentPalaceNode(run)
  if (!node) throw new Error('No active Palace room.')
  const battle = node.kind === 'encounter' || node.kind === 'boss'
  if (battle && result.won === undefined) throw new Error('Battle outcome is required.')
  if (battle && !result.won) return { ...run, phase: 'lost' }
  const items = { ...(result.items ?? run.items) }
  if (node.kind === 'treasure') items[node.itemId] = (items[node.itemId] ?? 0) + node.count
  const nextFloor = run.nodeIndex + 1 >= run.floors[run.floorIndex].nodes.length
  const floorIndex = run.floorIndex + (nextFloor ? 1 : 0)
  return {
    ...run, items, carry: structuredClone(result.carry ?? run.carry),
    floorIndex, nodeIndex: nextFloor ? 0 : run.nodeIndex + 1,
    phase: floorIndex >= run.floors.length ? 'won' : 'active',
  }
}
