export type {
  Affinity, Ailment, BuffStat, ChargeKind, EffectCondition, Element, ItemDef, PersonaDef, Personality, Skill, SkillEffect, Stats, TargetKind, UnitDef,
} from './schema'

export {
  BOSS_IDS, CONTENT, CONTENT_HASH, CONTENT_VERSION, ITEMS, JOKER_PERSONAS, PARTY, PARTY_BY_ID, PERSONA_BY_ID,
  QUICK_SHADOW_POOL, SHADOW_BY_ID, SHADOWS, SKILLS, WAVE_TIERS,
} from './registry'

import type { Ailment, Element, Personality } from './schema'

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
