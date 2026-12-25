export type {
  Affinity, Ailment, BuffStat, ChargeKind, EffectCondition, Element, PersonaDef, Personality, Skill, SkillEffect, Stats, TargetKind, UnitDef,
} from './schema'

export {
  ARENAS, BOSS_IDS, CONTENT, CONTENT_HASH, ITEMS as BASE_ITEMS, JOKER_PERSONAS, PARTY, PARTY_BY_ID, PERSONA_BY_ID,
  QUICK_SHADOW_POOL, SHADOW_BY_ID, SHADOWS, SKILLS, WAVE_TIERS,
} from './registry'
export const CONTENT_VERSION = 'sim-2'

import { SHADOW_BY_ID } from './registry'
import type { Ailment, Element, Personality, Stats, UnitDef } from './schema'

/** How a buff/debuff stack is stored on a combatant. Stages are capped at ±BUFF_STAGE_CAP. */
export const BUFF_STAGE_CAP = 2
export const BUFF_DURATION = 3

export const ELEMENT_LABEL: Record<Element, string> = {
  phys: 'Physical', gun: 'Gun', fire: 'Fire', ice: 'Ice', elec: 'Electric', wind: 'Wind',
  psy: 'Psychic', nuke: 'Nuclear', bless: 'Bless', curse: 'Curse', almighty: 'Almighty',
}

export const PERSONALITY_LABEL: Record<Personality, string> = {
  timid: 'Timid — folds easily, especially for yen',
  gloomy: 'Gloomy — responds better to items and recruiting',
  upbeat: 'Upbeat — cheerful and comparatively generous',
  irritable: 'Irritable — likely to refuse and lash out',
}

export type EquipSlot = 'melee' | 'gun' | 'armour' | 'accessory'
export type ItemCategory = 'consumable' | EquipSlot | 'ammo'

export interface ItemDef {
  id: string
  name: string
  blurb: string
  stock: number
  price: number
  category: ItemCategory
  stackLimit: number
  slot?: EquipSlot
  stats?: Partial<Stats>
  hp?: number
  sp?: number
  passives?: string[]
  ammo?: number
  gunPower?: number
  healHp?: number
  healSp?: number
  fullHeal?: boolean
  revive?: boolean
  cure?: boolean
  reload?: number
  unlockWave?: number
  sell?: number
}

const consumable = (id: string, name: string, blurb: string, stock: number, price: number, extra: Partial<ItemDef> = {}): ItemDef => ({
  id, name, blurb, stock, price, category: 'consumable', stackLimit: 12, sell: Math.round(price * 0.4), ...extra,
})
const gear = (id: string, name: string, slot: EquipSlot, blurb: string, price: number, extra: Partial<ItemDef> = {}): ItemDef => ({
  id, name, blurb, stock: 0, price, category: slot, slot, stackLimit: 1, sell: Math.round(price * 0.5), ...extra,
})

export const ITEMS: ItemDef[] = [
  consumable('medicine', 'Medicine', 'Restores 120 HP to an ally.', 3, 700, { healHp: 120 }),
  consumable('snuff-soul', 'Snuff Soul', 'Restores 50 SP to an ally.', 2, 1200, { healSp: 50 }),
  consumable('revival-bead', 'Revival Bead', 'Revives a fallen ally at half HP.', 1, 3000, { revive: true }),
  consumable('amrita-soda', 'Amrita Soda', 'Clears a status ailment from an ally.', 1, 800, { cure: true }),
  consumable('life-ointment', 'Life Ointment', 'Fully restores HP to an ally.', 0, 1800, { fullHeal: true }),
  consumable('soul-food', 'Soul Food', 'Restores 100 SP to an ally.', 0, 2400, { healSp: 100 }),
  { id: 'ammo-clip', name: 'Ammo Clip', blurb: 'Reloads 6 gun rounds for one ally.', stock: 1, price: 400, category: 'ammo', stackLimit: 20, reload: 6, sell: 160 },
  gear('rebel-knife', 'Rebel Knife', 'melee', 'A light blade. +4 Strength.', 1800, { stats: { st: 4 }, unlockWave: 1 }),
  gear('heavy-pipe', 'Heavy Pipe', 'melee', 'A crude pipe. +8 Strength, −2 Agility.', 3200, { stats: { st: 8, ag: -2 }, unlockWave: 2 }),
  gear('starter-pistol', 'Starter Pistol', 'gun', 'A compact pistol. +6 gun power, +2 ammo.', 2200, { gunPower: 6, ammo: 2 }),
  gear('riot-handgun', 'Riot Handgun', 'gun', 'A heavier frame. +14 gun power, +4 ammo.', 4800, { gunPower: 14, ammo: 4, unlockWave: 3 }),
  gear('school-blazer', 'School Blazer', 'armour', 'Padded lining. +40 HP, +2 Endurance.', 2400, { hp: 40, stats: { en: 2 } }),
  gear('metaverse-coat', 'Metaverse Coat', 'armour', 'Heavy coat. +90 HP, Resist Phys.', 5600, { hp: 90, stats: { en: 4 }, passives: ['counter'], unlockWave: 3 }),
  gear('lucky-charm', 'Lucky Charm', 'accessory', 'A cheap charm. +4 Luck.', 1600, { stats: { lu: 4 } }),
  gear('spell-ring', 'Spell Ring', 'accessory', 'A ring that eases spells. Spell Master.', 4200, { passives: ['spell-master'], stats: { ma: 3 }, unlockWave: 2 }),
]

export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((item) => [item.id, item]))
export const CONSUMABLES = ITEMS.filter((item) => item.category === 'consumable' || item.category === 'ammo')
export const EQUIPMENT = ITEMS.filter((item) => item.slot)

/** Data-only example bosses. Not part of the licensed-art Shadow roster. */
export const EXAMPLE_BOSSES: UnitDef[] = [
  {
    id: 'gilded-automaton', name: 'Gilded Automaton', role: 'Boss — scrapwork tyrant',
    hp: 980, sp: 220, stats: { st: 40, ma: 22, en: 38, ag: 24, lu: 20 },
    affinities: { phys: 'resist', gun: 'weak', elec: 'weak' },
    skills: ['bash', 'sledgehammer', 'deathbound', 'charge', 'tarukaja'],
    accent: '#c9a227', glyph: '⚙', personality: 'irritable', tier: 6, boss: true, passives: ['counter'],
  },
  {
    id: 'pale-oracle', name: 'Pale Oracle', role: 'Boss — shifting veil',
    hp: 1100, sp: 340, stats: { st: 24, ma: 42, en: 30, ag: 32, lu: 36 },
    affinities: { bless: 'resist', curse: 'resist', nuke: 'weak' },
    skills: ['kouha', 'eiha', 'megidola', 'concentrate', 'makarakarn', 'sukunda'],
    accent: '#d1c4e9', glyph: '◇', personality: 'gloomy', tier: 6, boss: true, passives: ['angelic-grace'],
  },
]
export const EXAMPLE_BOSS_BY_ID = Object.fromEntries(EXAMPLE_BOSSES.map((u) => [u.id, u]))
export const UNIT_BY_ID: Record<string, UnitDef> = { ...SHADOW_BY_ID, ...EXAMPLE_BOSS_BY_ID }

export interface AilmentRule {
  label: string
  /** Matching element for riders and inspect tint. */
  element: Element
  technical: Element[]
  duration: number
  icon: string
  tint: string
  /** Patra / Me Patra clear this. Amrita always does. */
  patraCures: boolean
  removedByHit?: boolean
  skipChance?: number
  accPenalty?: number
  accBonusVs?: number
  damageDealtMod?: number
  damageTakenMod?: number
  blocksSkills?: boolean
  forceAction?: 'attack-foe' | 'attack-anyone' | 'confuse'
  tick?: 'burn' | 'despair'
  resistPassive?: string
  nullPassive?: string
}

export const AILMENT_RULES: Record<Ailment, AilmentRule> = {
  burn: { label: 'Burn', element: 'fire', technical: ['wind', 'nuke'], duration: 3, icon: 'burn', tint: '#ff6b35', patraCures: true, tick: 'burn', damageDealtMod: 1, resistPassive: 'resist-burn' },
  shock: { label: 'Shock', element: 'elec', technical: ['phys', 'gun'], duration: 3, icon: 'shock', tint: '#ffd60a', patraCures: true, skipChance: 0.45, accBonusVs: 15 },
  freeze: { label: 'Freeze', element: 'ice', technical: ['phys', 'gun'], duration: 3, icon: 'freeze', tint: '#9be7ff', patraCures: true, skipChance: 0.45, accBonusVs: 15 },
  dizzy: { label: 'Dizzy', element: 'psy', technical: ['psy'], duration: 3, icon: 'dizzy', tint: '#c77dff', patraCures: true, accPenalty: 20, accBonusVs: 15 },
  forget: { label: 'Forget', element: 'psy', technical: ['psy'], duration: 3, icon: 'forget', tint: '#90a4ae', patraCures: true, blocksSkills: true },
  sleep: { label: 'Sleep', element: 'psy', technical: ['psy'], duration: 3, icon: 'sleep', tint: '#7e57c2', patraCures: true, skipChance: 0.55, accBonusVs: 15, removedByHit: true, nullPassive: 'null-sleep' },
  confuse: { label: 'Confuse', element: 'psy', technical: ['psy'], duration: 3, icon: 'confuse', tint: '#ff8a80', patraCures: true, accPenalty: 15, forceAction: 'confuse' },
  fear: { label: 'Fear', element: 'curse', technical: ['psy'], duration: 3, icon: 'fear', tint: '#37474f', patraCures: true, accPenalty: 10, skipChance: 0.4 },
  despair: { label: 'Despair', element: 'curse', technical: ['psy'], duration: 3, icon: 'despair', tint: '#5e35b1', patraCures: true, tick: 'despair' },
  rage: { label: 'Rage', element: 'phys', technical: ['psy'], duration: 3, icon: 'rage', tint: '#e60012', patraCures: true, accPenalty: 15, damageDealtMod: 1.4, damageTakenMod: 1.25, forceAction: 'attack-foe' },
  brainwash: { label: 'Brainwash', element: 'psy', technical: ['psy'], duration: 3, icon: 'brainwash', tint: '#35c4ff', patraCures: true, accPenalty: 15, forceAction: 'attack-anyone' },
  hunger: { label: 'Hunger', element: 'fire', technical: ['fire'], duration: 3, icon: 'hunger', tint: '#bf360c', patraCures: false, accPenalty: 25, damageDealtMod: 0.65 },
}

export const AILMENT_ELEMENT: Record<Ailment, Element> = Object.fromEntries(
  (Object.keys(AILMENT_RULES) as Ailment[]).map((kind) => [kind, AILMENT_RULES[kind].element]),
) as Record<Ailment, Element>

export const TECHNICAL_AGAINST: Record<Ailment, Element[]> = Object.fromEntries(
  (Object.keys(AILMENT_RULES) as Ailment[]).map((kind) => [kind, AILMENT_RULES[kind].technical]),
) as Record<Ailment, Element[]>

export const AILMENT_LABEL: Record<Ailment, string> = Object.fromEntries(
  (Object.keys(AILMENT_RULES) as Ailment[]).map((kind) => [kind, AILMENT_RULES[kind].label]),
) as Record<Ailment, string>
