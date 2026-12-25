import { SHOWTIMES } from '../game/showtime-data'
import { PARTY_BY_ID } from '../game/data'
import { fnv1a } from '../game/hash'
import { pushLog } from './log'
import { activeCombatant, living } from './selectors'
import type { BattleEvent, BattleState } from './types'

export function validateShowtimes(): string[] {
  const seen = new Set<string>()
  const errors: string[] = []
  for (const row of SHOWTIMES) {
    if (seen.has(row.id) || new Set(row.members).size !== 2 || row.members.some((id) => !Object.hasOwn(PARTY_BY_ID, id))) errors.push(`invalid Showtime pair ${row.id}`)
    if (!(row.chance > 0 && row.chance <= 1 && row.power > 0 && row.uses > 0 && row.lowHp > 0 && row.lowHp < 1 && row.bonusPerRank >= 0)) errors.push(`invalid Showtime rules ${row.id}`)
    seen.add(row.id)
  }
  return errors
}

/** Stable seeded draw, not a mutable RNG call: multiple UI reads cannot reroll. */
export function showtimeRoll(state: BattleState, id: string): number {
  return parseInt(fnv1a(`${state.battleId}/${state.rngState}/${state.round}/${state.activeUid}/${state.stats.turnsTaken}/${id}`), 16) / 0x100000000
}

export function availableShowtimes(state: BattleState) {
  if (state.phase !== 'player' || !living(state.enemies).length) return []
  const actor = activeCombatant(state)
  if (!actor || actor.side !== 'party') return []
  return SHOWTIMES.filter((row) => {
    if (!row.members.some((id) => id === actor.defId) || (state.showtimeUses?.[row.id] ?? 0) >= row.uses) return false
    const pair = row.members.map((id) => state.party.find((unit) => unit.defId === id))
    if (pair.some((unit) => !unit || unit.hp <= 0 || unit.fled || unit.down || unit.status)) return false
    if (state.batonRank < row.batonRank && !pair.some((unit) => !!unit && unit.hp / unit.maxHp <= row.lowHp)) return false
    const rank = Math.max(0, Math.min(10, ...row.members.map((id) => state.bondRanks?.[id] ?? 0)))
    return showtimeRoll(state, row.id) < Math.min(0.65, row.chance + rank * row.bonusPerRank)
  })
}

/** Mutates only the engine's cloned state when an available cost-free pair attack is selected. */
export function executeShowtime(state: BattleState, events: BattleEvent[], id: string): boolean {
  const row = availableShowtimes(state).find((entry) => entry.id === id)
  if (!row) return false
  const pair = row.members.map((member) => state.party.find((unit) => unit.defId === member)!)
  const participantUids = pair.map((unit) => unit.uid)
  state.showtimeUses = { ...state.showtimeUses, [id]: (state.showtimeUses?.[id] ?? 0) + 1 }
  pushLog(state, events, { kind: 'showtime', text: `${pair.map((unit) => unit.name).join(' & ')} — ${row.title}!`, actorUid: state.activeUid, participantUids })
  for (const enemy of living(state.enemies)) {
    const amount = Math.max(1, Math.round(row.power * (0.8 + pair.reduce((total, unit) => total + unit.stats.st + unit.stats.ma, 0) / 180) * 50 / (50 + enemy.stats.en)))
    const dealt = Math.min(enemy.hp, amount)
    enemy.hp -= dealt
    state.stats.damageDealt += dealt
    pushLog(state, events, { kind: 'damage', text: `${enemy.name} takes ${dealt} from the Showtime.`, targetUid: enemy.uid, actorUid: state.activeUid, participantUids, amount: dealt })
  }
  return true
}
