import type { BattleState, Combatant } from '../../engine'
import type { Menu, Pending } from '../../ui/types'

export function isTargetable(battle: BattleState, menu: Menu, pending: Pending | null, active: Combatant | null, unit: Combatant): boolean {
  if (battle.phase !== 'player') return false
  if (menu === 'baton') return unit.side === 'party' && unit.hp > 0 && unit.uid !== active?.uid && !battle.actedUids.includes(unit.uid)
  if (!pending || unit.side !== pending.side) return false
  if (pending.reviveOnly) return unit.hp <= 0
  return unit.hp > 0
}
