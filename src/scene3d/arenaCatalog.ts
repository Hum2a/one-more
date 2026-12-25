import type { SceneArena } from './presentation'

export interface ArenaVariant extends SceneArena { name: string }
type Prop = SceneArena['props'][number]
const panel = (x: number, z: number, color: string, width = 1.4, height = 1.5): Prop => ({ kind: 'panel', x, z, color, width, height })
const pillar = (x: number, z: number, color: string, width = 0.45, height = 3): Prop => ({ kind: 'pillar', x, z, color, width, height })
const mirrored = (props: Prop[]): Prop[] => props.flatMap((prop) => [prop, { ...prop, x: -prop.x }])
const stage = (id: string, name: string, sky: string, ground: string, glow: string, props: Prop[]): ArenaVariant => ({
  id, name, sky, ground, fog: { color: sky, near: 8, far: 28 }, light: { color: glow, intensity: 1.8 }, props,
})

/** Original abstract stages. Keep visual-only definitions out of replay content hashes. */
export const ARENA_VARIANTS = [
  stage('void', 'Flat void', '#17161e', '#332e40', '#c2bcdb', []),
  stage('gilded-castle', 'Gilded hall', '#221516', '#66472e', '#ffe0a0', mirrored([pillar(4.3, -3.4, '#cdac5d', 0.7, 4), pillar(3.1, 2.5, '#936735', 0.6, 3), panel(2.3, -4, '#ae8a45')])),
  stage('neon-casino', 'Neon casino', '#1f122f', '#612354', '#ff82c8', mirrored([panel(4.2, -2.5, '#ae3184', 0.4, 3.5), panel(4.2, 2.5, '#3cc2ce', 0.4, 2.5), pillar(2.2, -4, '#f5ac46', 0.6, 1.5)])),
  stage('metro-tunnel', 'Transit tunnel', '#17202a', '#38424d', '#9ec7e2', mirrored([panel(4.6, -2, '#546477', 0.4, 3.8), panel(4.6, 2, '#354a5f', 0.4, 3.8), pillar(3.3, -4, '#dba44d', 0.35, 2)])),
  stage('museum', 'Museum atrium', '#202126', '#5a5651', '#dce3e7', mirrored([panel(4.1, -3.8, '#a8b3b8', 0.85, 3.2), pillar(4.2, 1.8, '#dbd0c0', 1, 1), panel(2.1, -4.3, '#a97169', 1.5, 2)])),
  stage('vault', 'Bank vault', '#122a27', '#315a4d', '#a5edce', mirrored([panel(4.1, -3.5, '#8fa69a', 0.4, 3.6), panel(4.1, 1.8, '#657e70', 0.4, 2.3), pillar(2.5, -3.9, '#d4ad62', 0.8, 2.9)])),
  stage('pyramid', 'Sandstone steps', '#5e3529', '#a46f40', '#ffe4aa', mirrored([panel(4.4, -3.8, '#dfb571', 1.4, 3.7), panel(3.1, -3.8, '#c99a62', 1.4, 2.5), panel(1.8, -3.8, '#ac8156', 1.4, 1.3)])),
  stage('space-station', 'Orbital station', '#0c172c', '#233f55', '#90c7fd', mirrored([panel(4.4, -3.1, '#16799b', 0.4, 3), pillar(4.4, 0.8, '#a4ccdf', 0.45, 4), panel(2.4, -4.3, '#216985', 1.65, 0.6)])),
  stage('cruise', 'Cruise deck', '#223b49', '#5b594b', '#ffe2ae', mirrored([panel(4.3, -3.6, '#d1c6a9', 0.4, 0.9), panel(4.3, 0.3, '#d1c6a9', 0.4, 0.9), pillar(3.3, -4, '#a8c2cd', 0.3, 3.6)])),
  stage('mementos-depths', 'Subterranean depths', '#210e1b', '#3d252e', '#ed6e8b', mirrored([pillar(4.4, -3.1, '#78334e', 0.8, 4.2), pillar(3.0, -4, '#8d405d', 0.6, 3.4), panel(4.2, 2.2, '#ae4662', 0.6, 3)])),
  stage('velvet', 'Velvet chamber', '#101733', '#304270', '#90aaff', mirrored([pillar(4, -3.5, '#6a81c9', 0.5, 3.7), panel(3.1, -4.1, '#213d97', 1.2, 2.8), panel(4.2, 2.5, '#b1bdd9', 0.4, 0.8)])),
  stage('satan-altar', 'Obsidian altar', '#211b27', '#4b404b', '#f2aaa3', mirrored([pillar(4.3, -3.5, '#68464f', 0.9, 4), panel(2.8, -4, '#a6565d', 1.5, 2.2)])),
  stage('satan-enraged', 'Crimson altar', '#412021', '#542324', '#ff754c', mirrored([pillar(4.3, -3.5, '#b85d48', 0.9, 4), panel(2.8, -4, '#e59b72', 1.5, 2.2)])),
  stage('satanael-sky', 'Lunar overlook', '#111c31', '#395365', '#91d9ed', mirrored([pillar(4.4, -3.7, '#5b869a', 0.45, 3.8), panel(3.3, -4.4, '#80b5ca', 1.5, 1.2)])),
  stage('satanael-enraged', 'Twilight overlook', '#32234d', '#453855', '#e5a0f5', mirrored([pillar(4.4, -3.7, '#9875af', 0.45, 3.8), panel(3.3, -4.4, '#ca9fc5', 1.5, 1.2)])),
  stage('automaton-core', 'Clockwork vault', '#25241a', '#51503a', '#ebd38b', mirrored([pillar(4.1, -3.6, '#cda85b', 0.8, 3.7), panel(3.0, -4.2, '#81703f', 1.5, 1.9)])),
  stage('automaton-overheat', 'Clockwork vault — overheat', '#3a211d', '#62402a', '#ff995a', mirrored([pillar(4.1, -3.6, '#d98342', 0.8, 3.7), panel(3.0, -4.2, '#b25c3e', 1.5, 1.9)])),
  stage('oracle-chamber', 'Crystal chamber', '#222139', '#434460', '#c0cbff', mirrored([pillar(4.4, -3.2, '#a4a5d6', 0.6, 3.5), panel(3.1, -4.2, '#777aa9', 1.3, 2.1)])),
  stage('oracle-enraged', 'Crystal chamber — fractured', '#352037', '#5b3c59', '#f3a8dc', mirrored([pillar(4.4, -3.2, '#d69fcd', 0.6, 3.5), panel(3.1, -4.2, '#ad639c', 1.3, 2.1)])),
  stage('winter-deck', 'Winter deck event', '#2c3e58', '#7896a6', '#daf6ff', mirrored([panel(4.3, -3.6, '#e2eef3', 0.4, 0.9), pillar(3.3, -4, '#acdeee', 0.3, 3.6)])),
] satisfies ArenaVariant[]

const BY_ID = Object.fromEntries(ARENA_VARIANTS.map((arena) => [arena.id, arena]))
const PALACE_STAGES = ['gilded-castle', 'museum', 'vault', 'pyramid', 'space-station', 'neon-casino', 'cruise']
const BOSS_STAGES: Record<string, [string, string]> = {
  satan: ['satan-altar', 'satan-enraged'], satanael: ['satanael-sky', 'satanael-enraged'],
  'gilded-automaton': ['automaton-core', 'automaton-overheat'], 'pale-oracle': ['oracle-chamber', 'oracle-enraged'],
}
const CAMPAIGN_STAGES = ['gilded-castle', 'museum', 'gilded-castle', 'museum', 'vault']
export interface ArenaContext { mode: string; floor: number; bossId?: string; enraged?: boolean; override?: string; low: boolean }
export interface EncounterArenaInput {
  mode: string
  wave: number
  palaceFloorIndex?: number
  mementosDepth?: number
  enemies: readonly { defId: string; boss?: boolean; enraged?: boolean }[]
  override?: string
  low: boolean
}

/** Use the active room and actual battle roster, never a stale menu boss selection.
 * This structural adapter stays independent of the engine and mode stores. */
export function encounterArenaContext(input: EncounterArenaInput): ArenaContext {
  const boss = input.enemies.find((unit) => unit.boss && Object.hasOwn(BOSS_STAGES, unit.defId))
  const finiteFloor = (floor: number | undefined, fallback: number) => Number.isFinite(floor) && floor! >= 1 ? Math.floor(floor!) : fallback
  const floor = input.mode === 'palace'
    ? finiteFloor(input.palaceFloorIndex === undefined ? undefined : input.palaceFloorIndex + 1, finiteFloor(input.wave, 1))
    : input.mode === 'mementos'
      ? finiteFloor(input.mementosDepth, finiteFloor(input.wave, 1))
      : finiteFloor(input.wave, 1)
  return { mode: input.mode, floor, bossId: boss?.defId, enraged: boss?.enraged, override: input.override, low: input.low }
}

export function selectArena(fallback: SceneArena, context: ArenaContext): SceneArena {
  let id = context.override
  if (!id) {
    const boss = context.bossId ? BOSS_STAGES[context.bossId] : undefined
    if (boss) id = boss[context.enraged ? 1 : 0]
    else if (context.mode === 'palace' || context.mode === 'campaign') id = CAMPAIGN_STAGES[Math.max(0, Math.min(CAMPAIGN_STAGES.length - 1, Math.floor(context.floor - 1)))]
    else if (context.mode === 'waves') id = PALACE_STAGES[Math.max(0, Math.floor(context.floor - 1)) % PALACE_STAGES.length]
    else if (context.mode === 'mementos') id = context.floor >= 4 ? 'mementos-depths' : 'metro-tunnel'
  }
  const result = (id ? BY_ID[id] : undefined) ?? fallback
  // ID changes on tier swaps so renderer disposes old props and recreates flat variant.
  return context.low ? { ...result, id: result.id + '-low', props: [] } : result
}
