/**
 * Test-only helpers: a seeded "fuzz" driver that plays legal-ish actions from
 * a list of integer choices. No randomness lives here: the choices come from
 * fast-check (seeded) or from literals, so runs are reproducible.
 */
import { CONSUMABLES, PARTY, SHADOWS, SKILLS } from '../game/data'
import { activeCombatant, applyAction, canReceiveBaton, createBattle, living, performEnemyTurn } from './index'
import type { Action, BattleEvent, BattleState, CreateOptions, Difficulty } from './index'

export const PARTY_IDS = PARTY.map((p) => p.id)
export const SHADOW_IDS = SHADOWS.map((s) => s.id)
export const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard']

export interface Scenario extends CreateOptions {
  partyIds: string[]
  enemyIds: string[]
  seed: number
  difficulty: Difficulty
}

/** Build the list of actions a human could plausibly try right now. */
export function candidateActions(state: BattleState): Action[] {
  const actor = activeCombatant(state)
  const foes = living(state.enemies)
  const allies = living(state.party)
  const out: Action[] = []
  if (state.phase === 'holdup') {
    out.push({ type: 'all-out' }, { type: 'spare' })
    for (const foe of foes) for (const demand of ['money', 'item', 'recruit', 'group', 'talk'] as const) out.push({ type: 'negotiate', demand, targetUid: foe.uid })
    return out
  }
  if (state.phase !== 'player') return out
  for (const foe of foes) {
    out.push({ type: 'attack', targetUid: foe.uid }, { type: 'gun', targetUid: foe.uid }, { type: 'analyze', targetUid: foe.uid }, { type: 'down-shot', targetUid: foe.uid })
  }
  for (const id of actor.skills) {
    const skill = SKILLS[id]
    if (!skill || skill.kind === 'passive') continue
    if (skill.target === 'enemy') for (const foe of foes) out.push({ type: 'skill', skillId: id, targetUid: foe.uid })
    else if (skill.target === 'ally') for (const ally of state.party) out.push({ type: 'skill', skillId: id, targetUid: ally.uid })
    else out.push({ type: 'skill', skillId: id, targetUid: actor.uid })
  }
  out.push({ type: 'guard' }, { type: 'escape' })
  for (const item of CONSUMABLES) for (const ally of state.party) out.push({ type: 'item', itemId: item.id, targetUid: ally.uid })
  if (state.pendingLearn) out.push({ type: 'learn-skill' }, { type: 'learn-skill', forgetSkillId: state.pendingLearn.skillId })
  if (state.pendingOneMore) for (const ally of allies) {
    if (canReceiveBaton(state, actor, ally)) out.push({ type: 'baton', targetUid: ally.uid })
  }
  for (const persona of actor.personaStock ?? []) out.push({ type: 'switch', personaId: persona.id })
  return out
}

export function startScenario(s: Scenario): BattleState {
  return createBattle(s)
}

/** One step: enemy turn, or the party action selected by `choice`. Returns events. */
export function stepWith(state: BattleState, choice: number): { state: BattleState; events: BattleEvent[]; action?: Action } {
  if (state.phase === 'enemy') return performEnemyTurn(state)
  const options = candidateActions(state)
  if (options.length === 0) return { state, events: [] }
  const action = options[choice % options.length]
  return { ...applyAction(state, action), action }
}

export function isTerminal(state: BattleState): boolean {
  return state.phase === 'won' || state.phase === 'lost' || state.phase === 'escaped'
}

export interface Trace { state: BattleState; events: BattleEvent[]; action?: Action }

/** Play the choices in order, yielding after every step (including the initial state). */
export function* play(scenario: Scenario, choices: number[]): Generator<Trace> {
  let state = startScenario(scenario)
  yield { state, events: [] }
  for (const choice of choices) {
    if (isTerminal(state)) return
    const step = stepWith(state, choice)
    state = step.state
    yield { state, events: step.events, action: step.action }
  }
}
