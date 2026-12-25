import type {
  Affinity, Ailment, BuffStat, ChargeKind, Element, EquipSlot, PersonaDef, Personality, Stats,
} from '../game/data'
import type { ShadowMood } from '../game/talk'

export type Side = 'party' | 'enemy'
import type { DifficultyRules } from './difficulty'

export type Difficulty = 'story' | 'easy' | 'normal' | 'hard' | 'merciless'
export type DemandKind = 'money' | 'item' | 'recruit' | 'group' | 'talk'
export type Phase = 'player' | 'enemy' | 'holdup' | 'won' | 'lost' | 'escaped'

export type EquipmentLoadout = Partial<Record<EquipSlot, string>>

export interface PersonaProgress {
  id: string
  level: number
  xp: number
  skills: string[]
}

export interface ThiefProgress {
  id: string
  level: number
  xp: number
}

export interface NegotiationRecord {
  attempts: number
  successes: number
}

export interface PendingLearn {
  ownerUid: string
  personaId: string
  skillId: string
  skillName: string
}

export interface Combatant {
  uid: string
  defId: string
  name: string
  persona?: string
  role: string
  side: Side
  maxHp: number
  hp: number
  maxSp: number
  sp: number
  stats: Stats
  affinities: Partial<Record<Element, Affinity>>
  skills: string[]
  accent: string
  glyph: string
  down: boolean
  guarding: boolean
  buffs: Record<BuffStat, { stage: number; turns: number }>
  status?: { kind: Ailment; turns: number }
  boss?: boolean
  personality?: Personality
  tier: number
  fled?: boolean
  charge?: ChargeKind
  enraged?: boolean
  summonedAdds?: number
  chargingBossAttack?: boolean
  passives: string[]
  ammo: number
  maxAmmo: number
  gunPower: number
  barrier?: 'phys' | 'magic'
  discovered: Partial<Record<Element, Affinity | 'neutral'>>
  personaStock?: PersonaDef[]
  activePersonaId?: string
  personaAccent?: string
  personaGlyph?: string
  bonusSkills: string[]
  loadout?: EquipmentLoadout
  level: number
  xp: number
}

export interface BattleEvent {
  kind: 'damage' | 'heal' | 'miss' | 'weak' | 'crit' | 'resist' | 'null' | 'drain' | 'repel' | 'down' | 'one-more' | 'baton' | 'holdup' | 'all-out' | 'showtime' | 'buff' | 'status' | 'guard' | 'item' | 'info' | 'win' | 'lose' | 'technical' | 'negotiate' | 'charge' | 'summon' | 'switch' | 'escape' | 'instant' | 'barrier' | 'counter' | 'gun' | 'telegraph' | 'level-up' | 'learn'
  text: string
  targetUid?: string
  amount?: number
  actorUid?: string
  element?: Element
  skillId?: string
  /** Battle round when the event happened. Stamped by the engine. */
  round?: number
  rank?: number
  fromUid?: string
  participantUids?: string[]
  stat?: BuffStat
  stage?: number
  turns?: number
  ailment?: Ailment
}

/** Bump when BattleState's shape changes in a way old JSON cannot be read. */
export const SCHEMA_VERSION = 1

export interface BattleState {
  schemaVersion: number
  contentVersion: string
  party: Combatant[]
  enemies: Combatant[]
  round: number
  queue: string[]
  queueIndex: number
  activeUid: string
  phase: Phase
  pendingOneMore: boolean
  batonRank: number
  /** Party uids who have already passed in this One More chain. */
  batonChain: string[]
  actedUids: string[]
  items: Record<string, number>
  difficulty: Difficulty
  difficultyRules?: DifficultyRules
  healingItemsUsed?: number
  desperationUids?: string[]
  rngState: number
  log: string[]
  stats: { damageDealt: number; allOuts: number; turnsTaken: number; oneMores: number; yenEarned: number; negotiationsWon: number }
  bossWeakness?: Element
  battleId: string
  recruited: { shadowId: string; shadowName: string; skillId: string; ownerDefId: string }[]
  victoryYenAwarded?: boolean
  downShotUsed: boolean
  switchedUid?: string
  negotiationHistory: Record<string, NegotiationRecord>
  moods: Record<string, ShadowMood>
  talkBonus: Record<string, number>
  pendingTalkUid?: string
  compendium: string[]
  personaXp: Record<string, PersonaProgress>
  thiefXp: Record<string, ThiefProgress>
  xpAwarded?: boolean
  pendingLearn?: PendingLearn
  /** Optional additive fields preserve pre-Showtime replay shape with no use. */
  showtimeUses?: Record<string, number>
  bondRanks?: Record<string, number>
}

export type Action =
  | { type: 'attack'; targetUid: string }
  | { type: 'gun'; targetUid: string }
  | { type: 'skill'; skillId: string; targetUid?: string }
  | { type: 'item'; itemId: string; targetUid: string }
  | { type: 'guard' }
  | { type: 'baton'; targetUid: string }
  | { type: 'all-out' }
  | { type: 'showtime'; pairId: string }
  | { type: 'spare' }
  | { type: 'negotiate'; demand: DemandKind; targetUid: string; answerId?: string }
  | { type: 'learn-skill'; forgetSkillId?: string }
  | { type: 'switch'; personaId: string }
  | { type: 'escape' }
  | { type: 'analyze'; targetUid: string }
  | { type: 'down-shot'; targetUid: string }


export interface HitResult { downed: boolean; crit: boolean; weak: boolean; technical: boolean; amount: number }
export interface DamageOptions { counter?: boolean; guaranteedDown?: boolean }

export interface CreateOptions {
  partyIds: string[]
  enemyIds: string[]
  difficulty?: Difficulty
  difficultyRules?: DifficultyRules
  seed?: number
  carry?: Record<string, { hp: number; sp: number }>
  allowFallenCarry?: boolean
  items?: Record<string, number>
  recruited?: BattleState['recruited']
  loadouts?: Record<string, EquipmentLoadout>
  jokerPersonaId?: string
  jokerStockIds?: string[]
  jokerSkillIds?: string[]
  personaXp?: Record<string, PersonaProgress>
  thiefXp?: Record<string, ThiefProgress>
  compendium?: string[]
  bondRanks?: Record<string, number>
  /** When set, this string is the battle id. Otherwise the id is derived from the seed and roster. */
  id?: string
}
