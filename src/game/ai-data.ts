import type { Element } from './data'

/** Data-driven enemy behaviour. The default table matches the pre-framework AI exactly. */
export interface AiBehaviour {
  id: string
  /** Heal an ally below this HP ratio. */
  healHpRatio: number
  healChance: number
  supportEarlyRounds: number
  supportChance: number
  barrierEarlyRounds: number
  barrierChance: number
  /** Charge skills are considered after this round number. */
  chargeAfterRound: number
  chargeChance: number
  weaknessHunt: { story: number; easy: number; normal: number; hard: number; merciless: number }
  randomSkillChance: number
}

export const DEFAULT_AI: AiBehaviour = {
  id: 'default',
  healHpRatio: 0.4,
  healChance: 0.6,
  supportEarlyRounds: 2,
  supportChance: 0.3,
  barrierEarlyRounds: 2,
  barrierChance: 0.25,
  chargeAfterRound: 1,
  chargeChance: 0.22,
  weaknessHunt: { story: 0.1, easy: 0.25, normal: 0.55, hard: 0.8, merciless: 0.95 },
  randomSkillChance: 0.85,
}

export const AI_BY_SHADOW: Record<string, AiBehaviour> = {
  'gilded-automaton': { ...DEFAULT_AI, id: 'gilded-automaton', healChance: 0.35, chargeChance: 0.35 },
  'pale-oracle': { ...DEFAULT_AI, id: 'pale-oracle', supportChance: 0.45, barrierChance: 0.4 },
}

export function aiFor(defId: string): AiBehaviour {
  return AI_BY_SHADOW[defId] ?? DEFAULT_AI
}

export interface BossSummon {
  hpRatio: number
  unitId: string
}

export interface BossTelegraph {
  skillId: string
  followUpSkillId: string
  roundEvery: number
  chance: number
  text: string
}

export interface BossScript {
  shadowId: string
  telegraph?: BossTelegraph
  summons: BossSummon[]
  summonText?: string
  enrageHpRatio?: number
  enrageText?: string
  weaknessRotation?: Element[]
  weaknessShiftText?: string
}

export const BOSS_SCRIPTS: Record<string, BossScript> = {
  satanael: {
    shadowId: 'satanael',
    telegraph: {
      skillId: 'concentrate',
      followUpSkillId: 'megidolaon',
      roundEvery: 3,
      chance: 0.75,
      text: 'Satanael is gathering power — guard through the next blast!',
    },
    summons: [
      { hpRatio: 0.66, unitId: 'slime' },
      { hpRatio: 0.33, unitId: 'jack-frost' },
    ],
    summonText: 'Satanael calls another rebel — {name} takes the field!',
    enrageHpRatio: 0.3,
    enrageText: 'Satanael’s rebellion peaks — attack rises!',
  },
  satan: {
    shadowId: 'satan',
    summons: [],
    weaknessRotation: ['fire', 'ice', 'elec', 'wind', 'psy', 'nuke'],
    weaknessShiftText: 'Satan’s aura shifts…',
  },
  'gilded-automaton': {
    shadowId: 'gilded-automaton',
    telegraph: {
      skillId: 'charge',
      followUpSkillId: 'deathbound',
      roundEvery: 2,
      chance: 0.8,
      text: 'The automaton winds a killing strike — guard or it will crush the line!',
    },
    summons: [{ hpRatio: 0.5, unitId: 'slime' }],
    summonText: 'The automaton deploys a scrap drone — {name} joins the fight!',
    enrageHpRatio: 0.25,
    enrageText: 'The automaton’s core overheats — attack rises!',
  },
  'pale-oracle': {
    shadowId: 'pale-oracle',
    telegraph: {
      skillId: 'concentrate',
      followUpSkillId: 'megidola',
      roundEvery: 4,
      chance: 0.7,
      text: 'The oracle traces a ruinous sigil — the next blast will not miss!',
    },
    summons: [{ hpRatio: 0.4, unitId: 'mothman' }],
    summonText: 'The oracle unseals a familiar — {name} answers!',
    weaknessRotation: ['bless', 'curse', 'psy', 'nuke', 'fire', 'ice'],
    weaknessShiftText: 'The oracle’s veil turns…',
    enrageHpRatio: 0.2,
    enrageText: 'The oracle’s patience ends — attack rises!',
  },
}
