/**
 * Content schemas. Validation is a small typed checker rather than Zod so the
 * battle engine and the production bundle stay free of extra runtime deps.
 * See docs/adr/0001-content-validation.md.
 */

export type Element = 'phys' | 'gun' | 'fire' | 'ice' | 'elec' | 'wind' | 'psy' | 'nuke' | 'bless' | 'curse' | 'almighty'
export type Affinity = 'weak' | 'resist' | 'null' | 'drain' | 'repel'
export type Ailment = 'burn' | 'shock' | 'freeze' | 'dizzy' | 'forget' | 'sleep' | 'confuse' | 'fear' | 'despair' | 'rage' | 'brainwash' | 'hunger'
export type BuffStat = 'atk' | 'def' | 'agi'
export type TargetKind = 'enemy' | 'allEnemies' | 'ally' | 'allAllies' | 'self'
export type Personality = 'timid' | 'gloomy' | 'upbeat' | 'irritable'
export type ChargeKind = 'phys' | 'magic'
export type SkillKind = 'damage' | 'heal' | 'buff' | 'debuff' | 'status' | 'revive' | 'charge' | 'instant' | 'barrier' | 'passive'
export type ThemeId = 'persona-5' | 'persona-3' | 'persona-4'

export const ELEMENTS: readonly Element[] = ['phys', 'gun', 'fire', 'ice', 'elec', 'wind', 'psy', 'nuke', 'bless', 'curse', 'almighty']
export const AFFINITIES: readonly Affinity[] = ['weak', 'resist', 'null', 'drain', 'repel']
export const AILMENTS: readonly Ailment[] = ['burn', 'shock', 'freeze', 'dizzy', 'forget', 'sleep', 'confuse', 'fear', 'despair', 'rage', 'brainwash', 'hunger']
export const BUFF_STATS: readonly BuffStat[] = ['atk', 'def', 'agi']
export const TARGETS: readonly TargetKind[] = ['enemy', 'allEnemies', 'ally', 'allAllies', 'self']
export const PERSONALITIES: readonly Personality[] = ['timid', 'gloomy', 'upbeat', 'irritable']
export const CHARGE_KINDS: readonly ChargeKind[] = ['phys', 'magic']
export const SKILL_KINDS: readonly SkillKind[] = ['damage', 'heal', 'buff', 'debuff', 'status', 'revive', 'charge', 'instant', 'barrier', 'passive']
export const THEME_IDS: readonly ThemeId[] = ['persona-5', 'persona-3', 'persona-4']

export interface Stats { st: number; ma: number; en: number; ag: number; lu: number }

export type EffectCondition =
  | { if: 'weak'; element?: Element }
  | { if: 'ailment'; ailment?: Ailment }
  | { if: 'hpBelow'; ratio: number }

/** Data-driven skill primitives. The engine compiles legacy `kind` fields when `effects` is omitted. */
export type SkillEffect =
  | { type: 'damage'; element?: Element; power?: number; hits?: [number, number]; critBonus?: number; ailment?: Ailment; ailmentChance?: number }
  | { type: 'heal'; power?: number; fromDamage?: number }
  | { type: 'revive'; ratio?: number }
  | { type: 'ailment'; ailment: Ailment; chance?: number }
  | { type: 'cureAilment'; ailments?: Ailment[] }
  | { type: 'buff'; stat: BuffStat; delta: number; turns?: number }
  | { type: 'cleanse'; of: 'buffs' | 'debuffs' | 'all' }
  | { type: 'sp'; amount: number }
  | { type: 'charge'; chargeKind: ChargeKind }
  | { type: 'barrier'; barrierKind: 'phys' | 'magic' }
  | { type: 'instant'; element?: Element; chance?: number }
  | { type: 'if'; when: EffectCondition; do: SkillEffect[]; else?: SkillEffect[] }

export interface Skill {
  id: string
  name: string
  kind: SkillKind
  element?: Element
  power: number
  spCost: number
  hpCostPct?: number
  accuracy: number
  target: TargetKind
  critBonus?: number
  ailment?: Ailment
  ailmentChance?: number
  buffStat?: BuffStat
  hits?: [number, number]
  chargeKind?: ChargeKind
  instantChance?: number
  barrierKind?: 'phys' | 'magic'
  passive?: string
  blurb: string
  effects?: SkillEffect[]
}

export interface UnitDef {
  id: string
  name: string
  persona?: string
  role: string
  hp: number
  sp: number
  stats: Stats
  affinities: Partial<Record<Element, Affinity>>
  skills: string[]
  accent: string
  glyph: string
  personality?: Personality
  tier?: number
  boss?: boolean
  passives?: string[]
  ammo?: number
  gunPower?: number
}

export interface PersonaDef {
  id: string
  name: string
  role: string
  stats: Stats
  affinities: Partial<Record<Element, Affinity>>
  skills: string[]
  passives: string[]
  accent: string
  glyph: string
}

export interface ItemDef { id: string; name: string; blurb: string; stock: number; price: number }

export interface Encounters {
  quickPool: string[]
  waveTiers: string[][]
  bosses: string[]
}

export interface ArenaSceneDef {
  sky: string
  ground: string
  fog: { color: string; near: number; far: number }
  light: { color: string; intensity: number }
  props: { kind: 'pillar' | 'panel'; x: number; z: number; color: string }[]
}

export interface ArenaDef {
  scene3d: ArenaSceneDef
  id: string
  theme: ThemeId
  name: string
}

export interface ContentFiles {
  skills: unknown
  party: unknown
  shadows: unknown
  personas: unknown
  items: unknown
  encounters: unknown
  arenas: unknown
}

export interface ContentBundle {
  skills: Skill[]
  party: UnitDef[]
  shadows: UnitDef[]
  personas: PersonaDef[]
  items: ItemDef[]
  encounters: Encounters
  arenas: ArenaDef[]
}

export class ContentError extends Error {
  readonly file: string
  readonly field: string
  constructor(file: string, field: string, message: string) {
    super(`${file}:${field}: ${message}`)
    this.name = 'ContentError'
    this.file = file
    this.field = field
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function fail(file: string, field: string, message: string): never {
  throw new ContentError(file, field, message)
}

function asArray(file: string, field: string, value: unknown): unknown[] {
  if (!Array.isArray(value)) fail(file, field, 'expected an array')
  return value
}

function str(file: string, field: string, value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) fail(file, field, 'expected a non-empty string')
  return value
}

function num(file: string, field: string, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(file, field, 'expected a finite number')
  return value
}

function optNum(file: string, field: string, value: unknown): number | undefined {
  if (value === undefined) return undefined
  return num(file, field, value)
}

function bool(file: string, field: string, value: unknown): boolean {
  if (typeof value !== 'boolean') fail(file, field, 'expected a boolean')
  return value
}

function oneOf<T extends string>(file: string, field: string, value: unknown, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    fail(file, field, `expected one of ${allowed.join(', ')}`)
  }
  return value as T
}

function id(file: string, field: string, value: unknown): string {
  const text = str(file, field, value)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(text)) fail(file, field, 'ids must be kebab-case')
  return text
}

function parseStats(file: string, field: string, value: unknown): Stats {
  if (!isObject(value)) fail(file, field, 'expected an object')
  const keys = ['st', 'ma', 'en', 'ag', 'lu'] as const
  const stats = {} as Stats
  for (const key of keys) stats[key] = num(file, `${field}.${key}`, value[key])
  return stats
}

function parseAffinities(file: string, field: string, value: unknown): Partial<Record<Element, Affinity>> {
  if (value === undefined) return {}
  if (!isObject(value)) fail(file, field, 'expected an object')
  const out: Partial<Record<Element, Affinity>> = {}
  for (const [key, affinity] of Object.entries(value)) {
    if (!ELEMENTS.includes(key as Element)) fail(file, `${field}.${key}`, 'unknown element')
    out[key as Element] = oneOf(file, `${field}.${key}`, affinity, AFFINITIES)
  }
  return out
}

function parseHits(file: string, field: string, value: unknown): [number, number] | undefined {
  if (value === undefined) return undefined
  const list = asArray(file, field, value)
  if (list.length !== 2) fail(file, field, 'expected [min, max]')
  const min = num(file, `${field}[0]`, list[0])
  const max = num(file, `${field}[1]`, list[1])
  if (min < 1 || max < min) fail(file, field, 'hit range must be min >= 1 and max >= min')
  return [min, max]
}

export function parseSkill(file: string, field: string, value: unknown): Skill {
  if (!isObject(value)) fail(file, field, 'expected an object')
  const skill: Skill = {
    id: id(file, `${field}.id`, value.id),
    name: str(file, `${field}.name`, value.name),
    kind: oneOf(file, `${field}.kind`, value.kind, SKILL_KINDS),
    power: num(file, `${field}.power`, value.power),
    spCost: num(file, `${field}.spCost`, value.spCost),
    accuracy: num(file, `${field}.accuracy`, value.accuracy),
    target: oneOf(file, `${field}.target`, value.target, TARGETS),
    blurb: str(file, `${field}.blurb`, value.blurb),
  }
  if (value.element !== undefined) skill.element = oneOf(file, `${field}.element`, value.element, ELEMENTS)
  const hpCostPct = optNum(file, `${field}.hpCostPct`, value.hpCostPct)
  if (hpCostPct !== undefined) skill.hpCostPct = hpCostPct
  const critBonus = optNum(file, `${field}.critBonus`, value.critBonus)
  if (critBonus !== undefined) skill.critBonus = critBonus
  if (value.ailment !== undefined) skill.ailment = oneOf(file, `${field}.ailment`, value.ailment, AILMENTS)
  const ailmentChance = optNum(file, `${field}.ailmentChance`, value.ailmentChance)
  if (ailmentChance !== undefined) skill.ailmentChance = ailmentChance
  if (value.buffStat !== undefined) skill.buffStat = oneOf(file, `${field}.buffStat`, value.buffStat, BUFF_STATS)
  const hits = parseHits(file, `${field}.hits`, value.hits)
  if (hits) skill.hits = hits
  if (value.chargeKind !== undefined) skill.chargeKind = oneOf(file, `${field}.chargeKind`, value.chargeKind, CHARGE_KINDS)
  const instantChance = optNum(file, `${field}.instantChance`, value.instantChance)
  if (instantChance !== undefined) skill.instantChance = instantChance
  if (value.barrierKind !== undefined) skill.barrierKind = oneOf(file, `${field}.barrierKind`, value.barrierKind, ['phys', 'magic'] as const)
  if (value.passive !== undefined) skill.passive = str(file, `${field}.passive`, value.passive)
  if (value.effects !== undefined) skill.effects = parseEffects(file, `${field}.effects`, value.effects)
  return skill
}

const EFFECT_TYPES = ['damage', 'heal', 'revive', 'ailment', 'cureAilment', 'buff', 'cleanse', 'sp', 'charge', 'barrier', 'instant', 'if'] as const
const CLEANSE_OF = ['buffs', 'debuffs', 'all'] as const
const CONDITION_IFS = ['weak', 'ailment', 'hpBelow'] as const

function parseEffects(file: string, field: string, value: unknown): SkillEffect[] {
  return asArray(file, field, value).map((entry, i) => parseSkillEffect(file, `${field}[${i}]`, entry))
}

function parseSkillEffect(file: string, field: string, value: unknown): SkillEffect {
  if (!isObject(value)) fail(file, field, 'expected an object')
  const type = oneOf(file, `${field}.type`, value.type, EFFECT_TYPES)
  if (type === 'damage') {
    const effect: SkillEffect = { type }
    if (value.element !== undefined) effect.element = oneOf(file, `${field}.element`, value.element, ELEMENTS)
    const power = optNum(file, `${field}.power`, value.power)
    if (power !== undefined) effect.power = power
    const hits = parseHits(file, `${field}.hits`, value.hits)
    if (hits) effect.hits = hits
    const critBonus = optNum(file, `${field}.critBonus`, value.critBonus)
    if (critBonus !== undefined) effect.critBonus = critBonus
    if (value.ailment !== undefined) effect.ailment = oneOf(file, `${field}.ailment`, value.ailment, AILMENTS)
    const ailmentChance = optNum(file, `${field}.ailmentChance`, value.ailmentChance)
    if (ailmentChance !== undefined) effect.ailmentChance = ailmentChance
    return effect
  }
  if (type === 'heal') {
    const effect: SkillEffect = { type }
    const power = optNum(file, `${field}.power`, value.power)
    if (power !== undefined) effect.power = power
    const fromDamage = optNum(file, `${field}.fromDamage`, value.fromDamage)
    if (fromDamage !== undefined) effect.fromDamage = fromDamage
    return effect
  }
  if (type === 'revive') {
    const effect: SkillEffect = { type }
    const ratio = optNum(file, `${field}.ratio`, value.ratio)
    if (ratio !== undefined) effect.ratio = ratio
    return effect
  }
  if (type === 'ailment') {
    const effect: SkillEffect = { type, ailment: oneOf(file, `${field}.ailment`, value.ailment, AILMENTS) }
    const chance = optNum(file, `${field}.chance`, value.chance)
    if (chance !== undefined) effect.chance = chance
    return effect
  }
  if (type === 'cureAilment') {
    const effect: SkillEffect = { type }
    if (value.ailments !== undefined) {
      effect.ailments = asArray(file, `${field}.ailments`, value.ailments).map((entry, i) => (
        oneOf(file, `${field}.ailments[${i}]`, entry, AILMENTS)
      ))
    }
    return effect
  }
  if (type === 'buff') {
    const effect: SkillEffect = {
      type,
      stat: oneOf(file, `${field}.stat`, value.stat, BUFF_STATS),
      delta: num(file, `${field}.delta`, value.delta),
    }
    const turns = optNum(file, `${field}.turns`, value.turns)
    if (turns !== undefined) effect.turns = turns
    return effect
  }
  if (type === 'cleanse') {
    return { type, of: oneOf(file, `${field}.of`, value.of, CLEANSE_OF) }
  }
  if (type === 'sp') {
    return { type, amount: num(file, `${field}.amount`, value.amount) }
  }
  if (type === 'charge') {
    return { type, chargeKind: oneOf(file, `${field}.chargeKind`, value.chargeKind, CHARGE_KINDS) }
  }
  if (type === 'barrier') {
    return { type, barrierKind: oneOf(file, `${field}.barrierKind`, value.barrierKind, ['phys', 'magic'] as const) }
  }
  if (type === 'instant') {
    const effect: SkillEffect = { type }
    if (value.element !== undefined) effect.element = oneOf(file, `${field}.element`, value.element, ELEMENTS)
    const chance = optNum(file, `${field}.chance`, value.chance)
    if (chance !== undefined) effect.chance = chance
    return effect
  }
  const whenValue = value.when
  if (!isObject(whenValue)) fail(file, `${field}.when`, 'expected an object')
  const condIf = oneOf(file, `${field}.when.if`, whenValue.if, CONDITION_IFS)
  let when: EffectCondition
  if (condIf === 'hpBelow') {
    when = { if: 'hpBelow', ratio: num(file, `${field}.when.ratio`, whenValue.ratio) }
  } else if (condIf === 'weak') {
    when = { if: 'weak' }
    if (whenValue.element !== undefined) when.element = oneOf(file, `${field}.when.element`, whenValue.element, ELEMENTS)
  } else {
    when = { if: 'ailment' }
    if (whenValue.ailment !== undefined) when.ailment = oneOf(file, `${field}.when.ailment`, whenValue.ailment, AILMENTS)
  }
  const effect: SkillEffect = {
    type: 'if',
    when,
    do: parseEffects(file, `${field}.do`, value.do),
  }
  if (value.else !== undefined) effect.else = parseEffects(file, `${field}.else`, value.else)
  return effect
}

function parseStringList(file: string, field: string, value: unknown): string[] {
  return asArray(file, field, value).map((entry, i) => str(file, `${field}[${i}]`, entry))
}

export function parseUnit(file: string, field: string, value: unknown): UnitDef {
  if (!isObject(value)) fail(file, field, 'expected an object')
  const unit: UnitDef = {
    id: id(file, `${field}.id`, value.id),
    name: str(file, `${field}.name`, value.name),
    role: str(file, `${field}.role`, value.role),
    hp: num(file, `${field}.hp`, value.hp),
    sp: num(file, `${field}.sp`, value.sp),
    stats: parseStats(file, `${field}.stats`, value.stats),
    affinities: parseAffinities(file, `${field}.affinities`, value.affinities),
    skills: parseStringList(file, `${field}.skills`, value.skills),
    accent: str(file, `${field}.accent`, value.accent),
    glyph: str(file, `${field}.glyph`, value.glyph),
  }
  if (value.persona !== undefined) unit.persona = str(file, `${field}.persona`, value.persona)
  if (value.personality !== undefined) unit.personality = oneOf(file, `${field}.personality`, value.personality, PERSONALITIES)
  const tier = optNum(file, `${field}.tier`, value.tier)
  if (tier !== undefined) unit.tier = tier
  if (value.boss !== undefined) unit.boss = bool(file, `${field}.boss`, value.boss)
  if (value.passives !== undefined) unit.passives = parseStringList(file, `${field}.passives`, value.passives)
  const ammo = optNum(file, `${field}.ammo`, value.ammo)
  if (ammo !== undefined) unit.ammo = ammo
  const gunPower = optNum(file, `${field}.gunPower`, value.gunPower)
  if (gunPower !== undefined) unit.gunPower = gunPower
  return unit
}

export function parsePersona(file: string, field: string, value: unknown): PersonaDef {
  if (!isObject(value)) fail(file, field, 'expected an object')
  return {
    id: id(file, `${field}.id`, value.id),
    name: str(file, `${field}.name`, value.name),
    role: str(file, `${field}.role`, value.role),
    stats: parseStats(file, `${field}.stats`, value.stats),
    affinities: parseAffinities(file, `${field}.affinities`, value.affinities),
    skills: parseStringList(file, `${field}.skills`, value.skills),
    passives: parseStringList(file, `${field}.passives`, value.passives),
    accent: str(file, `${field}.accent`, value.accent),
    glyph: str(file, `${field}.glyph`, value.glyph),
  }
}

export function parseItem(file: string, field: string, value: unknown): ItemDef {
  if (!isObject(value)) fail(file, field, 'expected an object')
  return {
    id: id(file, `${field}.id`, value.id),
    name: str(file, `${field}.name`, value.name),
    blurb: str(file, `${field}.blurb`, value.blurb),
    stock: num(file, `${field}.stock`, value.stock),
    price: num(file, `${field}.price`, value.price),
  }
}

export function parseEncounters(file: string, value: unknown): Encounters {
  if (!isObject(value)) fail(file, '', 'expected an object')
  const waveTiers = asArray(file, 'waveTiers', value.waveTiers).map((tier, i) => (
    asArray(file, `waveTiers[${i}]`, tier).map((idValue, j) => str(file, `waveTiers[${i}][${j}]`, idValue))
  ))
  return {
    quickPool: parseStringList(file, 'quickPool', value.quickPool),
    waveTiers,
    bosses: parseStringList(file, 'bosses', value.bosses),
  }
}

function color(file: string, field: string, value: unknown): string {
  const text = str(file, field, value)
  if (!/^#[0-9a-fA-F]{6}$/.test(text)) fail(file, field, 'expected a six-digit hex colour')
  return text
}

export function parseArena(file: string, field: string, value: unknown): ArenaDef {
  if (!isObject(value)) fail(file, field, 'expected an object')
  if (!isObject(value.scene3d)) fail(file, `${field}.scene3d`, 'expected an object')
  const visual = value.scene3d
  if (!isObject(visual.fog)) fail(file, `${field}.scene3d.fog`, 'expected an object')
  if (!isObject(visual.light)) fail(file, `${field}.scene3d.light`, 'expected an object')
  const near = num(file, `${field}.scene3d.fog.near`, visual.fog.near)
  const far = num(file, `${field}.scene3d.fog.far`, visual.fog.far)
  if (near < 0 || far <= near) fail(file, `${field}.scene3d.fog`, 'fog range must be positive and increasing')
  const intensity = num(file, `${field}.scene3d.light.intensity`, visual.light.intensity)
  if (intensity < 0 || intensity > 5) fail(file, `${field}.scene3d.light.intensity`, 'light intensity must be 0–5')
  const props = asArray(file, `${field}.scene3d.props`, visual.props)
  if (props.length > 24) fail(file, `${field}.scene3d.props`, 'maximum 24 props')
  return {
    id: id(file, `${field}.id`, value.id),
    theme: oneOf(file, `${field}.theme`, value.theme, THEME_IDS),
    name: str(file, `${field}.name`, value.name),
    scene3d: {
      sky: color(file, `${field}.scene3d.sky`, visual.sky),
      ground: color(file, `${field}.scene3d.ground`, visual.ground),
      fog: { color: color(file, `${field}.scene3d.fog.color`, visual.fog.color), near, far },
      light: { color: color(file, `${field}.scene3d.light.color`, visual.light.color), intensity },
      props: props.map((prop, i) => {
        const path = `${field}.scene3d.props[${i}]`
        if (!isObject(prop)) fail(file, path, 'expected an object')
        const x = num(file, `${path}.x`, prop.x)
        const z = num(file, `${path}.z`, prop.z)
        if (Math.abs(x) > 20 || Math.abs(z) > 20) fail(file, path, 'prop must be within 20 units of centre')
        return { kind: oneOf(file, `${path}.kind`, prop.kind, ['pillar', 'panel'] as const), x, z, color: color(file, `${path}.color`, prop.color) }
      }),
    },
  }
}

function uniqueIds(file: string, rows: { id: string }[]) {
  const seen = new Set<string>()
  for (const [i, row] of rows.entries()) {
    if (seen.has(row.id)) fail(file, `[${i}].id`, `duplicate id "${row.id}"`)
    seen.add(row.id)
  }
}

export interface ArtIndex {
  slots: ReadonlySet<string>
  personaNameToSlot: Readonly<Record<string, string | null | undefined>>
}

function requireSlot(file: string, field: string, slot: string, art: ArtIndex) {
  if (!art.slots.has(slot)) fail(file, field, `art slot "${slot}" is not in the generated index`)
}

function requirePersonaArt(file: string, field: string, name: string, art: ArtIndex) {
  if (!Object.prototype.hasOwnProperty.call(art.personaNameToSlot, name)) {
    fail(file, field, `no art mapping for persona "${name}"`)
  }
}

export function loadContent(files: ContentFiles, art: ArtIndex): ContentBundle {
  const skills = asArray('skills.json', '', files.skills).map((row, i) => parseSkill('skills.json', `[${i}]`, row))
  uniqueIds('skills.json', skills)
  const skillById = new Map(skills.map((skill) => [skill.id, skill]))

  const party = asArray('party.json', '', files.party).map((row, i) => parseUnit('party.json', `[${i}]`, row))
  uniqueIds('party.json', party)
  const shadows = asArray('shadows.json', '', files.shadows).map((row, i) => parseUnit('shadows.json', `[${i}]`, row))
  uniqueIds('shadows.json', shadows)
  const personas = asArray('personas.json', '', files.personas).map((row, i) => parsePersona('personas.json', `[${i}]`, row))
  uniqueIds('personas.json', personas)
  const items = asArray('items.json', '', files.items).map((row, i) => parseItem('items.json', `[${i}]`, row))
  uniqueIds('items.json', items)
  const encounters = parseEncounters('encounters.json', files.encounters)
  const arenas = asArray('arenas.json', '', files.arenas).map((row, i) => parseArena('arenas.json', `[${i}]`, row))
  uniqueIds('arenas.json', arenas)

  const checkSkillRefs = (file: string, field: string, ids: string[]) => {
    for (const [i, skillId] of ids.entries()) {
      if (!skillById.has(skillId)) fail(file, `${field}[${i}]`, `unknown skill "${skillId}"`)
    }
  }
  const checkPassives = (file: string, field: string, ids: string[] | undefined) => {
    if (!ids) return
    for (const [i, skillId] of ids.entries()) {
      const skill = skillById.get(skillId)
      if (!skill) fail(file, `${field}[${i}]`, `unknown skill "${skillId}"`)
      if (skill.kind !== 'passive') fail(file, `${field}[${i}]`, `"${skillId}" is not a passive skill`)
    }
  }

  for (const [i, unit] of party.entries()) {
    checkSkillRefs('party.json', `[${i}].skills`, unit.skills)
    checkPassives('party.json', `[${i}].passives`, unit.passives)
    requireSlot('party.json', `[${i}].id`, `party.${unit.id}.sprite`, art)
    requireSlot('party.json', `[${i}].id`, `party.${unit.id}.portrait`, art)
    requireSlot('party.json', `[${i}].id`, `party.${unit.id}.allOut`, art)
    if (unit.persona) requirePersonaArt('party.json', `[${i}].persona`, unit.persona, art)
  }
  const shadowIds = new Set(shadows.map((unit) => unit.id))
  for (const [i, unit] of shadows.entries()) {
    checkSkillRefs('shadows.json', `[${i}].skills`, unit.skills)
    checkPassives('shadows.json', `[${i}].passives`, unit.passives)
    requireSlot('shadows.json', `[${i}].id`, `shadow.${unit.id}`, art)
  }
  for (const [i, persona] of personas.entries()) {
    checkSkillRefs('personas.json', `[${i}].skills`, persona.skills)
    checkPassives('personas.json', `[${i}].passives`, persona.passives)
    requirePersonaArt('personas.json', `[${i}].name`, persona.name, art)
  }
  const checkEncounterIds = (file: string, field: string, ids: string[]) => {
    for (const [i, shadowId] of ids.entries()) {
      if (!shadowIds.has(shadowId)) fail(file, `${field}[${i}]`, `unknown shadow "${shadowId}"`)
    }
  }
  checkEncounterIds('encounters.json', 'quickPool', encounters.quickPool)
  for (const [i, tier] of encounters.waveTiers.entries()) checkEncounterIds('encounters.json', `waveTiers[${i}]`, tier)
  checkEncounterIds('encounters.json', 'bosses', encounters.bosses)
  for (const [i, bossId] of encounters.bosses.entries()) {
    const boss = shadows.find((unit) => unit.id === bossId)
    if (!boss?.boss) fail('encounters.json', `bosses[${i}]`, `"${bossId}" must have boss: true`)
  }
  const themes = new Set<string>()
  for (const [i, arena] of arenas.entries()) {
    if (themes.has(arena.theme)) fail('arenas.json', `[${i}].theme`, `duplicate theme "${arena.theme}"`)
    themes.add(arena.theme)
  }
  for (const theme of THEME_IDS) {
    if (!themes.has(theme)) fail('arenas.json', 'theme', `missing arena for theme "${theme}"`)
  }

  return { skills, party, shadows, personas, items, encounters, arenas }
}
