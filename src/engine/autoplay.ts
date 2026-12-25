import { canUseItem } from './difficulty'
import { SKILLS, type Element, type Skill } from '../game/data'
import { skillCosts } from './skills'
import { activeCombatant, living } from './selectors'
import type { Action, BattleState, Combatant } from './types'

/**
 * Hands-off party policy for auto-battle. Pure: it reads the state and returns
 * an action, never touches the rng, and never mutates its input, so the balance
 * tooling and tests can call it on any state.
 *
 * It only uses what the party has discovered about a shadow. It never
 * negotiates and never switches Personas; those stay with the player.
 */

export interface AutoConfig {
  /** Stop while a boss is on the field. */
  stopOnBoss: boolean
  /** Stop when any living party member is below this share of max HP. Null turns it off. */
  lowHpFraction: number | null
  /** Stop when any living party member has an ailment. */
  stopOnAilment: boolean
  /** Stop at a Hold Up where a shadow could still be recruited. */
  stopOnRecruit: boolean
  /** Stop after this many rounds from when auto started. Null turns it off. */
  roundLimit: number | null
}

export const DEFAULT_AUTO_CONFIG: AutoConfig = {
  stopOnBoss: true,
  lowHpFraction: 0.25,
  stopOnAilment: false,
  stopOnRecruit: false,
  roundLimit: 30,
}

export type AutoStopReason = 'ended' | 'boss' | 'low-hp' | 'ailment' | 'recruit' | 'round-limit'

export const AUTO_STOP_LABEL: Record<AutoStopReason | 'manual' | 'no-action', string> = {
  ended: 'The battle is over.',
  boss: 'A boss is on the field.',
  'low-hp': 'A party member is low on HP.',
  ailment: 'A party member has an ailment.',
  recruit: 'A shadow can be recruited.',
  'round-limit': 'The round limit was reached.',
  manual: 'You took over.',
  'no-action': 'Auto has no safe move here.',
}

const HEAL_BELOW = 0.4
const MEDICINE_BELOW = 0.35
const BLOCKED = new Set(['resist', 'null', 'repel', 'drain'])

/** Why auto must not act now, or null when it may. Checked before every auto move. */
export function autoStopReason(state: BattleState, config: AutoConfig, startRound: number): AutoStopReason | null {
  if (state.phase === 'won' || state.phase === 'lost' || state.phase === 'escaped') return 'ended'
  const party = living(state.party)
  if (config.stopOnBoss && living(state.enemies).some((enemy) => enemy.boss)) return 'boss'
  if (config.lowHpFraction != null && party.some((member) => member.hp / member.maxHp < config.lowHpFraction!)) return 'low-hp'
  if (config.stopOnAilment && party.some((member) => member.status)) return 'ailment'
  if (config.stopOnRecruit && state.phase === 'holdup' && recruitable(state).length > 0) return 'recruit'
  if (config.roundLimit != null && state.round - startRound >= config.roundLimit) return 'round-limit'
  return null
}

/** Living, non-boss shadows that are not already a Persona card. */
export function recruitable(state: BattleState): Combatant[] {
  return living(state.enemies).filter((enemy) => !enemy.boss && !state.recruited.some((card) => card.shadowId === enemy.defId))
}

function affordable(actor: Combatant, skill: Skill, batonRank = 0): boolean {
  const cost = skillCosts(actor, skill, batonRank)
  return actor.hp > cost.hp && actor.sp >= cost.sp
}

function ratio(unit: Combatant): number {
  return unit.hp / unit.maxHp
}

function blockedBy(target: Combatant, element: Element): boolean {
  const known = target.discovered[element]
  return known != null && BLOCKED.has(known)
}

function skillsOf(actor: Combatant): Skill[] {
  return actor.skills.map((id) => SKILLS[id]).filter((skill): skill is Skill => Boolean(skill) && skill.kind !== 'passive')
}

/** The move auto makes for the active party member, or null when it is not a party decision. */
export function choosePartyAction(state: BattleState): Action | null {
  if (state.phase === 'holdup') return { type: 'all-out' }
  if (state.phase !== 'player') return null
  const actor = activeCombatant(state)
  if (actor.side !== 'party' || actor.hp <= 0) return null
  const foes = living(state.enemies)
  if (foes.length === 0) return null
  const skills = skillsOf(actor)

  const fallen = state.party.filter((member) => member.hp <= 0 && !member.fled)
  if (fallen.length > 0) {
    const revive = skills.find((skill) => skill.kind === 'revive' && affordable(actor, skill, state.batonRank))
    if (revive) return { type: 'skill', skillId: revive.id, targetUid: fallen[0].uid }
    if (canUseItem(state, true) && (state.items['revival-bead'] ?? 0) > 0) return { type: 'item', itemId: 'revival-bead', targetUid: fallen[0].uid }
  }

  const hurt = living(state.party).filter((member) => ratio(member) < HEAL_BELOW).sort((a, b) => ratio(a) - ratio(b))
  if (hurt.length > 0) {
    const heal = skills.find((skill) => skill.kind === 'heal' && affordable(actor, skill, state.batonRank))
    if (heal) return heal.target === 'allAllies' ? { type: 'skill', skillId: heal.id } : { type: 'skill', skillId: heal.id, targetUid: hurt[0].uid }
    if (canUseItem(state, true) && ratio(hurt[0]) < MEDICINE_BELOW && (state.items.medicine ?? 0) > 0) return { type: 'item', itemId: 'medicine', targetUid: hurt[0].uid }
  }

  const standing = foes.filter((foe) => !foe.down)
  const pool = (standing.length > 0 ? standing : foes).slice().sort((a, b) => ratio(a) - ratio(b))
  const attacks = skills
    .filter((skill) => skill.kind === 'damage' && skill.element && affordable(actor, skill, state.batonRank) && (skill.target === 'enemy' || skill.target === 'allEnemies'))
    .sort((a, b) => b.power * (b.hits?.[1] ?? 1) - a.power * (a.hits?.[1] ?? 1))
  const cast = (skill: Skill, target: Combatant): Action => (
    skill.target === 'allEnemies' ? { type: 'skill', skillId: skill.id } : { type: 'skill', skillId: skill.id, targetUid: target.uid }
  )

  // Weakness hunting: only weaknesses the party has already discovered.
  for (const target of pool) {
    const hit = attacks.find((skill) => target.discovered[skill.element!] === 'weak')
    if (hit) return cast(hit, target)
  }

  const target = pool[0]
  const spareSp = actor.sp >= actor.maxSp * 0.35
  if (spareSp) {
    // Probe unknown elements first, strongest first, and skip anything known to be blocked.
    const open = attacks.filter((skill) => !blockedBy(target, skill.element!))
    const probe = open.find((skill) => target.discovered[skill.element!] == null) ?? open[0]
    if (probe) return cast(probe, target)
  }
  if (blockedBy(target, 'phys') && actor.ammo > 0 && !blockedBy(target, 'gun')) return { type: 'gun', targetUid: target.uid }
  return { type: 'attack', targetUid: target.uid }
}
