import { describe, expect, it } from 'vitest'
import { ARENA_VARIANTS, encounterArenaContext, selectArena } from './arenaCatalog'

describe('original arena catalogue', () => {
  const fallback = ARENA_VARIANTS[0]
  it('has unique stage ids and conservative original prop budgets', () => {
    expect(new Set(ARENA_VARIANTS.map((arena) => arena.id)).size).toBe(ARENA_VARIANTS.length)
    for (const arena of ARENA_VARIANTS) {
      // 14 base draws (ground, nine units, particles, apparition, instanced contact shadows and post) plus box and edge per prop.
      expect(14 + 2 * arena.props.length).toBeLessThanOrEqual(30)
      expect(arena.fog.far).toBeGreaterThan(arena.fog.near)
      for (const prop of arena.props) {
        expect(Math.abs(prop.x)).toBeLessThanOrEqual(5)
        expect(Math.abs(prop.z)).toBeLessThanOrEqual(5)
        expect(prop.width).toBeGreaterThan(0)
        expect(prop.height).toBeGreaterThan(0)
      }
    }
  })
  it('uses actual active enemies and mode coordinates, not stale wave/menu selection', () => {
    const input = { mode: 'palace', wave: 99, palaceFloorIndex: 4, enemies: [{ defId: 'slime' }], low: false }
    const context = encounterArenaContext(input)
    expect(context).toMatchObject({ floor: 5, bossId: undefined })
    expect(selectArena(fallback, context).id).toBe('vault')
    const boss = encounterArenaContext({ ...input, enemies: [{ defId: 'gilded-automaton', boss: true, enraged: true }, { defId: 'slime' }] })
    expect(selectArena(fallback, boss).id).toBe('automaton-overheat')
    expect(selectArena(fallback, encounterArenaContext({ ...input, mode: 'quick', enemies: [{ defId: 'satan', boss: false }] })).id).toBe(fallback.id)
    expect(selectArena(fallback, encounterArenaContext({ ...input, mode: 'mementos', mementosDepth: 4 })).id).toBe('mementos-depths')
  })
  it('selects campaign floors, Mementos depths and boss phase variants; Low is flat', () => {
    expect(selectArena(fallback, { mode: 'palace', floor: 2, low: false }).id).toBe('museum')
    expect(selectArena(fallback, { mode: 'mementos', floor: 4, low: false }).id).toBe('mementos-depths')
    expect(selectArena(fallback, { mode: 'boss', floor: 1, bossId: 'satan', enraged: true, low: false }).id).toBe('satan-enraged')
    expect(selectArena(fallback, { mode: 'boss', floor: 1, bossId: 'satanael', low: false }).id).toBe('satanael-sky')
    expect(selectArena(fallback, { mode: 'quick', floor: 1, low: true, override: 'velvet' })).toMatchObject({ id: 'velvet-low', props: [] })
  })
})
