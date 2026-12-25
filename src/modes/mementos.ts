import { CONTENT_VERSION, WAVE_TIERS } from '../game/data'
import { randomEnemyTeam } from '../engine'
import type { PalaceNode } from './campaign'

export const MEMENTOS_MUTATORS = [
  { id: 'thin-air', title: 'Thin air', description: 'Only one of each recovery item is available per encounter.', rewardMultiplier: 1.25 },
  { id: 'watchful', title: 'Watchful shadows', description: 'Enemy Strength and Magic rise by 15%.', rewardMultiplier: 1.2 },
  { id: 'short-rest', title: 'Short rest', description: 'Rest recovery drops from 45% to 20%.', rewardMultiplier: 1.15 },
] as const

export const MEMENTOS_RELICS = [
  { id: 'spare-rations', title: 'Spare rations', description: 'Begin the next floor with a medicine.' },
  { id: 'second-wind', title: 'Second wind', description: 'Recover some HP at the next rest room.' },
  { id: 'clear-sight', title: 'Clear sight', description: 'Reveal the next floor plan early.' },
] as const

export type MementosMutatorId = (typeof MEMENTOS_MUTATORS)[number]['id']
export type MementosRelicId = (typeof MEMENTOS_RELICS)[number]['id']

export interface MementosFloor {
  depth: number
  nodes: PalaceNode[]
  mutatorId: MementosMutatorId
  relicChoices: [MementosRelicId, MementosRelicId]
}

export interface MementosRun {
  schemaVersion: 1
  contentVersion: string
  seed: number
  depth: number
  phase: 'active' | 'lost' | 'won'
  relics: MementosRelicId[]
  deepestCleared: number
}

function draw(seed: number, depth: number, salt: number, size: number): number {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Seed must be a uint32.')
  if (!Number.isInteger(depth) || depth < 1) throw new Error('Depth must be positive.')
  return Number(randomEnemyTeam((seed ^ Math.imul(depth, 0x9e3779b1) ^ salt) >>> 0, 1, Array.from({ length: size }, (_, i) => String(i)))[0])
}

export function generateMementosFloor(seed: number, depth: number): MementosFloor {
  const tier = WAVE_TIERS[Math.min(Math.floor((depth - 1) / 3), WAVE_TIERS.length - 1)]
  if (!tier?.length) throw new Error('Mementos encounter pool is empty.')
  const elite = depth % 3 === 0
  const boss = depth % 5 === 0
  const enemies = randomEnemyTeam((seed + Math.imul(depth, 104729)) >>> 0, elite ? 3 : 2, tier)
  const nodes: PalaceNode[] = [
    { kind: 'encounter', enemyIds: enemies },
    ...(elite ? [{ kind: 'encounter' as const, enemyIds: randomEnemyTeam((seed + Math.imul(depth, 65537)) >>> 0, 3, tier) }] : []),
    { kind: 'safe-room' },
    ...(boss ? [{ kind: 'boss' as const, enemyIds: ['gilded-automaton'] }] : []),
  ]
  const relicIndex = draw(seed, depth, 17, MEMENTOS_RELICS.length)
  return {
    depth, nodes,
    mutatorId: MEMENTOS_MUTATORS[draw(seed, depth, 31, MEMENTOS_MUTATORS.length)].id,
    relicChoices: [MEMENTOS_RELICS[relicIndex].id, MEMENTOS_RELICS[(relicIndex + 1) % MEMENTOS_RELICS.length].id],
  }
}

export function createMementosRun(seed: number): MementosRun {
  generateMementosFloor(seed, 1)
  return { schemaVersion: 1, contentVersion: CONTENT_VERSION, seed, depth: 1, phase: 'active', relics: [], deepestCleared: 0 }
}

/** Every fifth floor can be exited as a win, or continued for a deeper record. */
export function finishMementosFloor(run: MementosRun, choice: { won: boolean; relicId?: MementosRelicId; exit?: boolean }): MementosRun {
  if (run.phase !== 'active') throw new Error('Run is already finished.')
  if (!choice.won) return { ...run, phase: 'lost' }
  const floor = generateMementosFloor(run.seed, run.depth)
  if (choice.relicId && !floor.relicChoices.includes(choice.relicId)) throw new Error('Relic was not offered.')
  if (choice.exit && run.depth % 5 !== 0) throw new Error('Exit opens after a boss floor.')
  return {
    ...run, depth: run.depth + (choice.exit ? 0 : 1), deepestCleared: run.depth,
    phase: choice.exit ? 'won' : 'active',
    relics: choice.relicId ? [...run.relics, choice.relicId] : [...run.relics],
  }
}
