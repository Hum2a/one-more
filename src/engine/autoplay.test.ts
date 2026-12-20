import { describe, expect, it } from 'vitest'
import {
  AUTO_STOP_LABEL, DEFAULT_AUTO_CONFIG, applyAction, autoStopReason, choosePartyAction, createBattle, performEnemyTurn, randomEnemyTeam,
  type AutoConfig, type BattleState,
} from './index'
import { SHADOWS, SKILLS } from '../game/data'

const party = ['joker', 'skull', 'panther', 'mona']
const pool = SHADOWS.filter((s) => !s.boss).map((s) => s.id)
const none: AutoConfig = { stopOnBoss: false, lowHpFraction: null, stopOnAilment: false, stopOnRecruit: false, roundLimit: null }

/** Run auto until the battle ends or a stop condition fires. */
function runAuto(start: BattleState, config: AutoConfig, maxSteps = 400) {
  let state = start
  const startRound = state.round
  const actions: string[] = []
  for (let i = 0; i < maxSteps; i++) {
    if (state.phase === 'enemy') { state = performEnemyTurn(state).state; continue }
    const reason = autoStopReason(state, config, startRound)
    if (reason) return { state, reason, actions }
    const action = choosePartyAction(state)
    if (!action) return { state, reason: 'no-action' as const, actions }
    actions.push(action.type)
    state = applyAction(state, action).state
  }
  return { state, reason: 'steps' as const, actions }
}

function standard(seed: number, difficulty: 'normal' | 'easy' | 'hard' = 'normal'): BattleState {
  return createBattle({ partyIds: party, enemyIds: randomEnemyTeam(seed, 3, pool), seed, difficulty })
}

describe('auto-battle policy', () => {
  it('is pure: same state, same action, input untouched', () => {
    const state = standard(7)
    const before = structuredClone(state)
    const a = choosePartyAction(state)
    const b = choosePartyAction(state)
    expect(a).toEqual(b)
    expect(state).toEqual(before)
  })

  it('clears standard Normal encounters hands-off', () => {
    const results = Array.from({ length: 12 }, (_, i) => runAuto(standard(i + 1), none))
    const wins = results.filter((r) => r.state.phase === 'won').length
    expect(results.every((r) => r.reason === 'ended')).toBe(true)
    expect(wins).toBeGreaterThanOrEqual(10)
  })

  it('never negotiates or switches Personas, and takes the All-Out Attack', () => {
    const used = new Set(Array.from({ length: 12 }, (_, i) => runAuto(standard(i + 1), none)).flatMap((r) => r.actions))
    expect(used.has('negotiate')).toBe(false)
    expect(used.has('switch')).toBe(false)
    expect(used.has('all-out')).toBe(true)
  })

  it('heals a badly hurt ally before attacking', () => {
    const state = standard(3)
    state.activeUid = state.party[0].uid
    state.phase = 'player'
    const hurt = state.party[1]
    hurt.hp = Math.floor(hurt.maxHp * 0.2)
    const action = choosePartyAction(state)
    expect(action && (action.type === 'item' || action.type === 'skill')).toBe(true)
    if (action?.type === 'item') expect(action).toEqual({ type: 'item', itemId: 'medicine', targetUid: hurt.uid })
  })

  it('goes for a discovered weakness', () => {
    const state = standard(5)
    state.activeUid = state.party[0].uid
    state.phase = 'player'
    const target = state.enemies[1]
    const element = state.party[0].skills.map((id) => SKILLS[id]).find((skill) => skill.kind === 'damage' && skill.element && skill.target === 'enemy' && skill.spCost <= state.party[0].sp)!.element!
    target.discovered[element] = 'weak'
    const action = choosePartyAction(state)
    expect(action?.type).toBe('skill')
    if (action?.type === 'skill') expect(action.targetUid ?? target.uid).toBe(target.uid)
  })

  it('returns nothing during the enemy phase', () => {
    const state = standard(2)
    state.phase = 'enemy'
    expect(choosePartyAction(state)).toBeNull()
  })
})

describe('auto-battle stop conditions', () => {
  const base = () => {
    const state = standard(4)
    state.phase = 'player'
    return state
  }

  it('boss encounter', () => {
    const state = createBattle({ partyIds: party, enemyIds: ['satan'], seed: 1 })
    expect(autoStopReason(state, { ...none, stopOnBoss: true }, 1)).toBe('boss')
    expect(autoStopReason(state, none, 1)).toBeNull()
  })

  it('low HP', () => {
    const state = base()
    expect(autoStopReason(state, { ...none, lowHpFraction: 0.5 }, 1)).toBeNull()
    state.party[2].hp = Math.floor(state.party[2].maxHp * 0.3)
    expect(autoStopReason(state, { ...none, lowHpFraction: 0.5 }, 1)).toBe('low-hp')
    expect(autoStopReason(state, { ...none, lowHpFraction: 0.2 }, 1)).toBeNull()
    state.party[2].hp = 0
    expect(autoStopReason(state, { ...none, lowHpFraction: 0.5 }, 1)).toBeNull()
  })

  it('ailment', () => {
    const state = base()
    expect(autoStopReason(state, { ...none, stopOnAilment: true }, 1)).toBeNull()
    state.party[0].status = { kind: 'burn', turns: 2 }
    expect(autoStopReason(state, { ...none, stopOnAilment: true }, 1)).toBe('ailment')
    expect(autoStopReason(state, none, 1)).toBeNull()
  })

  it('recruitment opportunity only at a Hold Up', () => {
    const state = base()
    const config = { ...none, stopOnRecruit: true }
    expect(autoStopReason(state, config, 1)).toBeNull()
    state.phase = 'holdup'
    expect(autoStopReason(state, config, 1)).toBe('recruit')
    for (const enemy of state.enemies) state.recruited.push({ shadowId: enemy.defId, shadowName: enemy.name, skillId: 'x', ownerDefId: 'joker' })
    expect(autoStopReason(state, config, 1)).toBeNull()
  })

  it('round limit counts from where auto started', () => {
    const state = base()
    state.round = 6
    expect(autoStopReason(state, { ...none, roundLimit: 3 }, 4)).toBeNull()
    expect(autoStopReason(state, { ...none, roundLimit: 3 }, 3)).toBe('round-limit')
    expect(runAuto(standard(9), { ...none, roundLimit: 1 }).reason).toBe('round-limit')
  })

  it('ended battles never auto-run, and every reason has a label', () => {
    const state = base()
    state.phase = 'won'
    expect(autoStopReason(state, DEFAULT_AUTO_CONFIG, 1)).toBe('ended')
    for (const reason of ['ended', 'boss', 'low-hp', 'ailment', 'recruit', 'round-limit', 'manual', 'no-action'] as const) {
      expect(AUTO_STOP_LABEL[reason].length).toBeGreaterThan(0)
    }
  })
})
