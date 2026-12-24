export type {
  Affinity, Ailment, BuffStat, ChargeKind, Element, ItemDef, PersonaDef, Personality, Skill, Stats, TargetKind, UnitDef,
} from './schema'

export {
  BOSS_IDS, CONTENT, CONTENT_HASH, CONTENT_VERSION, ITEMS, JOKER_PERSONAS, PARTY, PARTY_BY_ID, PERSONA_BY_ID,
  QUICK_SHADOW_POOL, SHADOW_BY_ID, SHADOWS, SKILLS, WAVE_TIERS,
} from './registry'

import type { Ailment, Element, Personality } from './schema'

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

export const AILMENT_ELEMENT: Record<Ailment, Element> = {
  burn: 'fire', shock: 'elec', freeze: 'ice', dizzy: 'psy', sleep: 'psy', confuse: 'psy',
  fear: 'curse', despair: 'curse', rage: 'phys', brainwash: 'psy',
}
export const TECHNICAL_AGAINST: Record<Ailment, Element[]> = {
  burn: ['wind', 'nuke'],
  shock: ['phys', 'gun'],
  freeze: ['phys', 'gun'],
  dizzy: ['psy'],
  sleep: ['psy'],
  confuse: ['psy'],
  fear: ['psy'],
  despair: ['psy'],
  rage: ['psy'],
  brainwash: ['psy'],
}
export const AILMENT_LABEL: Record<Ailment, string> = {
  burn: 'Burn', shock: 'Shock', freeze: 'Freeze', dizzy: 'Dizzy', sleep: 'Sleep',
  confuse: 'Confuse', fear: 'Fear', despair: 'Despair', rage: 'Rage', brainwash: 'Brainwash',
}
