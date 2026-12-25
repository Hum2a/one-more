import { describe, expect, it } from 'vitest'
import { startPalace, startPalaceBattle } from '../modes/palaceSession'
import { enterMementosBattle, freshMementosMeta, startMementos } from '../modes/mementosSession'
import { generateMementosFloor } from '../modes/mementos'
import { ARENA_VARIANTS, encounterArenaContext, selectArena } from '../scene3d/arenaCatalog'

describe('real mode sessions to 3D presentation', () => {
  const fallback = ARENA_VARIANTS[0]
  it('uses the live Palace room and maps a campaign boss separately from other floors', () => {
    const session = startPalace(42, ['joker'], 'normal')
    const first = startPalaceBattle(session)
    expect(first.battle).toBeDefined()
    const stage = selectArena(fallback, encounterArenaContext({ mode: 'palace', wave: 99, palaceFloorIndex: first.run.floorIndex, enemies: first.battle!.enemies, low: false }))
    expect(stage.id).toBe('gilded-castle')
    const boss = startPalaceBattle({ ...session, run: { ...session.run, floorIndex: 4, nodeIndex: 2 } })
    expect(boss.battle?.enemies[0].defId).toBe('gilded-automaton')
    const ctx = encounterArenaContext({ mode: 'palace', wave: 99, palaceFloorIndex: boss.run.floorIndex, enemies: boss.battle!.enemies, low: false })
    expect(selectArena(fallback, ctx).id).toBe('automaton-core')
  })
  it('uses the real Mementos run depth and the boss encounter, including Low fallback', () => {
    const session = startMementos(42, ['joker'], 'normal', freshMementosMeta())
    const deeper = enterMementosBattle({ ...session, run: { ...session.run, depth: 4 } })
    expect(deeper.battle).toBeDefined()
    const stage = selectArena(fallback, encounterArenaContext({ mode: 'mementos', wave: 1, mementosDepth: deeper.run.depth, enemies: deeper.battle!.enemies, low: false }))
    expect(stage.id).toBe('mementos-depths')
    const nodeIndex = generateMementosFloor(42, 5).nodes.findIndex((node) => node.kind === 'boss')
    expect(nodeIndex).toBeGreaterThan(-1)
    const boss = enterMementosBattle({ ...session, run: { ...session.run, depth: 5 }, nodeIndex })
    expect(boss.battle?.enemies[0].defId).toBe('gilded-automaton')
    const ctx = encounterArenaContext({ mode: 'mementos', wave: 1, mementosDepth: boss.run.depth, enemies: boss.battle!.enemies.map((unit) => ({ ...unit, enraged: true })), low: true })
    expect(selectArena(fallback, ctx)).toMatchObject({ id: 'automaton-overheat-low', props: [] })
  })
})
