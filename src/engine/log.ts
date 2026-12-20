import type { BattleEvent, BattleState } from './types'

export function pushLog(state: BattleState, events: BattleEvent[], event: BattleEvent) {
  events.push({ ...event, round: state.round })
  state.log = [...state.log.slice(-39), event.text]
}
