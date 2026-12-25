import { activeCombatant, canReceiveBaton, living, skillCosts, type Action, type BattleState, type Combatant } from '../engine'
import { AILMENT_RULES, CONSUMABLES, SKILLS } from '../game/data'
import type { RaidCommand } from '../raid/contracts'

const option = (label: string, action: Action) => ({ label, action })
const targeted = (units: Combatant[], build: (uid: string) => Action) => units.map((unit) => option(unit.name, build(unit.uid)))

/** Server-owned legal choices, derived from the same battle state as action validation.
 * No RNG, secret attributes, account identities, or private state is exposed. */
export function raidCommands(state: BattleState): RaidCommand[] {
  const actor = activeCombatant(state)
  if (actor.side !== 'party' || actor.hp <= 0 || actor.fled || !['player', 'holdup'].includes(state.phase)) return []
  if (state.phase === 'holdup') return [
    { id: 'all-out', label: 'All-Out Attack', options: [option('All enemies', { type: 'all-out' })] },
    { id: 'spare', label: 'Spare', options: [option('Continue battle', { type: 'spare' })] },
  ]
  const foes = living(state.enemies), allies = living(state.party)
  const fallen = state.party.filter((unit) => unit.hp <= 0 && !unit.fled)
  const rows: RaidCommand[] = [
    { id: 'attack', label: 'Attack', options: targeted(foes, (targetUid) => ({ type: 'attack', targetUid })) },
    { id: 'guard', label: 'Guard', options: [option('Self', { type: 'guard' })] },
    { id: 'analyze', label: 'Analyze', options: targeted(foes, (targetUid) => ({ type: 'analyze', targetUid })) },
  ]
  if (actor.ammo > 0) {
    rows.push({ id: 'gun', label: 'Gun', cost: '1 ammo', options: targeted(foes, (targetUid) => ({ type: 'gun', targetUid })) })
    if (!state.downShotUsed) rows.push({ id: 'down-shot', label: 'Down Shot', cost: '1 ammo', options: targeted(foes, (targetUid) => ({ type: 'down-shot', targetUid })) })
  }
  if (state.pendingOneMore) rows.push({
    id: 'baton', label: 'Baton Pass', options: targeted(state.party.filter((u) => canReceiveBaton(state, actor, u)), (targetUid) => ({ type: 'baton', targetUid })),
  })
  if (!actor.status || !AILMENT_RULES[actor.status.kind].blocksSkills) {
    for (const skillId of new Set(actor.skills)) {
      const skill = SKILLS[skillId]
      if (!skill || skill.kind === 'passive') continue
      const cost = skillCosts(actor, skill, state.batonRank)
      if (cost.hp >= actor.hp || cost.sp > actor.sp) continue
      const action = (targetUid: string): Action => ({ type: 'skill', skillId, targetUid })
      const options = skill.target === 'enemy' ? targeted(foes, action)
        : skill.target === 'ally' ? targeted(skill.kind === 'revive' ? fallen : allies, action)
          : [option(skill.target === 'allEnemies' ? 'All enemies' : skill.target === 'allAllies' ? 'All allies' : 'Self', { type: 'skill', skillId })]
      rows.push({ id: 'skill-' + skillId, label: skill.name,
        cost: [cost.hp ? cost.hp + ' HP' : '', cost.sp ? cost.sp + ' SP' : ''].filter(Boolean).join(' + '), options })
    }
  }
  for (const item of CONSUMABLES) {
    if ((state.items[item.id] ?? 0) < 1) continue
    rows.push({ id: 'item-' + item.id, label: item.name, cost: (state.items[item.id] ?? 0) + ' left',
      options: targeted(item.revive ? fallen : allies, (targetUid) => ({ type: 'item', itemId: item.id, targetUid })) })
  }
  if (actor.defId === 'joker' && state.switchedUid !== actor.uid) for (const persona of actor.personaStock ?? []) {
    if (persona.id !== actor.activePersonaId) rows.push({ id: 'switch-' + persona.id, label: 'Switch to ' + persona.name, options: [option('Self', { type: 'switch', personaId: persona.id })] })
  }
  return rows.filter((row) => row.options.length > 0)
}

function actionIdentity(action: Action): string {
  const sorted = Object.entries(action).filter(([, value]) => value !== undefined).sort(([a], [b]) => a.localeCompare(b))
  return JSON.stringify(sorted)
}

/** Input already passed strict protocol shape validation. Match the exact current
 * owner command and target before the engine can spend a turn or resource. */
export function raidActionAvailable(state: BattleState, action: Action): boolean {
  const key = actionIdentity(action)
  return raidCommands(state).some((row) => row.options.some((choice) => actionIdentity(choice.action) === key))
}
