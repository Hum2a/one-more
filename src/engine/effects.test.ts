import { describe, expect, it } from 'vitest'
import { AILMENT_RULES, BUFF_STAGE_CAP, SKILLS, TECHNICAL_AGAINST, type Ailment, type Skill } from '../game/data'
import { tickBuffs } from './buffs'
import {
  applyAction, applyBuff, canReceiveBaton, cleanseBuffs, compileEffects, createBattle, skillCosts,
  type BattleState,
} from './index'

const party = ['joker', 'skull', 'panther', 'mona']

function battle(enemyIds = ['slime', 'diego'], seed = 42): BattleState {
  const state = createBattle({ partyIds: party, enemyIds, seed })
  state.activeUid = state.party[0].uid
  state.phase = 'player'
  state.queue = [state.party[0].uid, ...state.enemies.map((e) => e.uid), ...state.party.slice(1).map((p) => p.uid)]
  state.queueIndex = 0
  return state
}

describe('composable skill effects', () => {
  it('compiles every catalogue skill into primitives', () => {
    for (const skill of Object.values(SKILLS)) {
      if (skill.kind === 'passive') {
        expect(compileEffects(skill)).toEqual([])
        continue
      }
      expect(compileEffects(skill).length).toBeGreaterThan(0)
    }
  })

  it('a data-only drain skill deals damage and heals the caster', () => {
    const drain: Skill = {
      id: 'life-drain', name: 'Life Drain', kind: 'damage', element: 'curse', power: 70, spCost: 8,
      accuracy: 100, target: 'enemy', blurb: '',
      effects: [
        { type: 'damage', element: 'curse', power: 70 },
        { type: 'heal', fromDamage: 1 },
      ],
    }
    SKILLS['life-drain'] = drain
    try {
      let landed: { hp: number; foe: number; max: number } | undefined
      for (let seed = 1; seed <= 40; seed++) {
        const state = battle(['diego', 'slime'], seed)
        state.party[0].skills.push('life-drain')
        state.party[0].sp = 99
        state.party[0].hp = 40
        const { state: next, events } = applyAction(state, { type: 'skill', skillId: 'life-drain', targetUid: state.enemies[0].uid })
        if (events.some((e) => e.kind === 'miss' || e.kind === 'null' || e.kind === 'repel')) continue
        landed = { hp: next.party[0].hp, foe: next.enemies[0].hp, max: state.enemies[0].maxHp }
        expect(events.some((e) => e.kind === 'heal' && /drains/.test(e.text))).toBe(true)
        break
      }
      expect(landed).toBeDefined()
      expect(landed!.hp).toBeGreaterThan(40)
      expect(landed!.foe).toBeLessThan(landed!.max)
    } finally {
      delete SKILLS['life-drain']
    }
  })

  it('a data-only combined kaja raises three stats', () => {
    SKILLS['heat-riser'] = {
      id: 'heat-riser', name: 'Heat Riser', kind: 'buff', power: 0, spCost: 8, accuracy: 100, target: 'ally', blurb: '',
      effects: [
        { type: 'buff', stat: 'atk', delta: 1 },
        { type: 'buff', stat: 'def', delta: 1 },
        { type: 'buff', stat: 'agi', delta: 1 },
      ],
    }
    try {
      const state = battle()
      state.party[0].skills.push('heat-riser')
      state.party[0].sp = 40
      const { state: next } = applyAction(state, { type: 'skill', skillId: 'heat-riser', targetUid: state.party[1].uid })
      expect(next.party[1].buffs.atk.stage).toBe(1)
      expect(next.party[1].buffs.def.stage).toBe(1)
      expect(next.party[1].buffs.agi.stage).toBe(1)
    } finally {
      delete SKILLS['heat-riser']
    }
  })

  it('conditional ailment branch fires only while the target is afflicted', () => {
    SKILLS['mercy'] = {
      id: 'mercy', name: 'Mercy', kind: 'heal', power: 0, spCost: 3, accuracy: 100, target: 'enemy', blurb: '',
      effects: [{ type: 'if', when: { if: 'ailment', ailment: 'burn' }, do: [{ type: 'heal', power: 80 }] }],
    }
    try {
      const burned = battle()
      burned.party[0].skills.push('mercy')
      burned.party[0].sp = 40
      burned.enemies[0].hp = 20
      burned.enemies[0].status = { kind: 'burn', turns: 2 }
      const healed = applyAction(burned, { type: 'skill', skillId: 'mercy', targetUid: burned.enemies[0].uid }).state.enemies[0].hp
      const clear = battle()
      clear.party[0].skills.push('mercy')
      clear.party[0].sp = 40
      clear.enemies[0].hp = 20
      const same = applyAction(clear, { type: 'skill', skillId: 'mercy', targetUid: clear.enemies[0].uid }).state.enemies[0].hp
      expect(healed).toBeGreaterThan(20)
      expect(same).toBe(20)
    } finally {
      delete SKILLS['mercy']
    }
  })

  it('sp drain and restore primitives move SP', () => {
    SKILLS['siphon'] = {
      id: 'siphon', name: 'Siphon', kind: 'status', power: 0, spCost: 4, accuracy: 100, target: 'enemy', blurb: '',
      effects: [{ type: 'sp', amount: -12 }],
    }
    SKILLS['inspire'] = {
      id: 'inspire', name: 'Inspire', kind: 'heal', power: 0, spCost: 4, accuracy: 100, target: 'ally', blurb: '',
      effects: [{ type: 'sp', amount: 15 }],
    }
    try {
      const drain = battle()
      drain.party[0].skills.push('siphon')
      drain.party[0].sp = 40
      const lost = applyAction(drain, { type: 'skill', skillId: 'siphon', targetUid: drain.enemies[0].uid }).state.enemies[0].sp
      expect(lost).toBe(drain.enemies[0].sp - 12)
      const inspire = battle()
      inspire.party[0].skills.push('inspire')
      inspire.party[0].sp = 40
      inspire.party[1].sp = 0
      expect(applyAction(inspire, { type: 'skill', skillId: 'inspire', targetUid: inspire.party[1].uid }).state.party[1].sp).toBe(15)
    } finally {
      delete SKILLS['siphon']
      delete SKILLS['inspire']
    }
  })

  it('conditional hpBelow heals only when the target is wounded', () => {
    SKILLS['emergency'] = {
      id: 'emergency', name: 'Emergency', kind: 'heal', power: 90, spCost: 4, accuracy: 100, target: 'ally', blurb: '',
      effects: [{ type: 'if', when: { if: 'hpBelow', ratio: 0.5 }, do: [{ type: 'heal', power: 90 }] }],
    }
    try {
      const low = battle()
      low.party[0].skills.push('emergency')
      low.party[0].sp = 40
      low.party[1].hp = Math.round(low.party[1].maxHp * 0.2)
      const healed = applyAction(low, { type: 'skill', skillId: 'emergency', targetUid: low.party[1].uid }).state.party[1].hp
      const full = battle()
      full.party[0].skills.push('emergency')
      full.party[0].sp = 40
      const untouched = applyAction(full, { type: 'skill', skillId: 'emergency', targetUid: full.party[1].uid }).state.party[1].hp
      expect(healed).toBeGreaterThan(Math.round(low.party[1].maxHp * 0.2))
      expect(untouched).toBe(full.party[1].maxHp)
    } finally {
      delete SKILLS['emergency']
    }
  })
})

describe('buff stacking, caps, expiry and cleanse', () => {
  it('stacks to the cap, refreshes duration, and will not go past ±2', () => {
    const state = battle()
    applyBuff(state.party[1], 'atk', 1)
    expect(state.party[1].buffs.atk).toEqual({ stage: 1, turns: 3 })
    applyBuff(state.party[1], 'atk', 1)
    expect(state.party[1].buffs.atk.stage).toBe(BUFF_STAGE_CAP)
    applyBuff(state.party[1], 'atk', 1)
    expect(state.party[1].buffs.atk.stage).toBe(BUFF_STAGE_CAP)
    expect(state.party[1].buffs.atk.turns).toBe(3)
    applyBuff(state.party[1], 'atk', -1)
    expect(state.party[1].buffs.atk.stage).toBe(1)
  })

  it('Tarukaja twice reaches +2; a third cast stays capped', () => {
    let state = battle()
    state.party[0].sp = 99
    state = applyAction(state, { type: 'skill', skillId: 'tarukaja', targetUid: state.party[1].uid }).state
    state.activeUid = state.party[0].uid
    state.phase = 'player'
    state = applyAction(state, { type: 'skill', skillId: 'tarukaja', targetUid: state.party[1].uid }).state
    expect(state.party[1].buffs.atk.stage).toBe(2)
    state.activeUid = state.party[0].uid
    state.phase = 'player'
    state.party[0].sp = 99
    state = applyAction(state, { type: 'skill', skillId: 'tarukaja', targetUid: state.party[1].uid }).state
    expect(state.party[1].buffs.atk.stage).toBe(2)
  })

  it('Dekaja strips boosts, Dekunda clears drops, Charge and barriers stay', () => {
    const state = battle()
    state.party[0].skills.push('dekaja', 'dekunda')
    state.party[0].sp = 99
    state.enemies[0].buffs.atk = { stage: 2, turns: 3 }
    state.enemies[0].charge = 'phys'
    state.enemies[0].barrier = 'phys'
    state.party[1].buffs.def = { stage: -2, turns: 3 }
    state.party[1].charge = 'magic'
    expect(applyAction(state, { type: 'skill', skillId: 'dekaja', targetUid: state.enemies[0].uid }).state.enemies[0]).toMatchObject({
      buffs: { atk: { stage: 0, turns: 0 } }, charge: 'phys', barrier: 'phys',
    })
    expect(applyAction(state, { type: 'skill', skillId: 'dekunda', targetUid: state.party[1].uid }).state.party[1]).toMatchObject({
      buffs: { def: { stage: 0, turns: 0 } }, charge: 'magic',
    })
  })

  it('single-target cleanse of all stages zeros every stat', () => {
    const unit = battle().party[1]
    applyBuff(unit, 'atk', 2)
    applyBuff(unit, 'agi', -1)
    cleanseBuffs(unit, 'all')
    expect(unit.buffs.atk.stage).toBe(0)
    expect(unit.buffs.agi.stage).toBe(0)
  })

  it('buffs expire after three round ticks', () => {
    const state = battle(['slime'], 4)
    applyBuff(state.party[0], 'atk', 1)
    tickBuffs(state)
    expect(state.party[0].buffs.atk).toEqual({ stage: 1, turns: 2 })
    tickBuffs(state)
    tickBuffs(state)
    expect(state.party[0].buffs.atk).toEqual({ stage: 0, turns: 0 })
  })
})

describe('ailment parity extras', () => {
  it('the technical matrix covers every ailment/element pair in data', () => {
    for (const [kind, rule] of Object.entries(AILMENT_RULES)) {
      expect(TECHNICAL_AGAINST[kind as Ailment]).toEqual(rule.technical)
      expect(rule.technical.length).toBeGreaterThan(0)
    }
  })

  it('Forget blocks skills and wastes the turn', () => {
    const state = battle()
    state.party[0].status = { kind: 'forget', turns: 3 }
    const { state: next, events } = applyAction(state, { type: 'skill', skillId: 'eiha', targetUid: state.enemies[0].uid })
    expect(events.some((e) => /forgotten/.test(e.text))).toBe(true)
    expect(next.party[0].sp).toBe(state.party[0].sp)
    expect(next.activeUid).not.toBe(state.party[0].uid)
  })

  it('Hunger is not cured by Patra but is cured by Amrita Drop', () => {
    const patra = battle()
    patra.party[0].skills.push('patra')
    patra.party[0].sp = 40
    patra.party[1].status = { kind: 'hunger', turns: 3 }
    expect(applyAction(patra, { type: 'skill', skillId: 'patra', targetUid: patra.party[1].uid }).state.party[1].status?.kind).toBe('hunger')
    const amrita = battle()
    amrita.party[0].skills.push('amrita-drop')
    amrita.party[0].sp = 40
    amrita.party[1].status = { kind: 'hunger', turns: 3 }
    expect(applyAction(amrita, { type: 'skill', skillId: 'amrita-drop', targetUid: amrita.party[1].uid }).state.party[1].status).toBeUndefined()
  })

  it('Null Sleep and Null Ailment refuse application', () => {
    const sleep = battle()
    sleep.party[0].skills.push('dormina')
    sleep.party[0].sp = 40
    sleep.party[0].stats.lu = 99
    sleep.enemies[0].passives.push('null-sleep')
    expect(applyAction(sleep, { type: 'skill', skillId: 'dormina', targetUid: sleep.enemies[0].uid }).state.enemies[0].status).toBeUndefined()
    const wall = battle()
    wall.party[0].skills.push('taunt')
    wall.party[0].sp = 40
    wall.party[0].stats.lu = 99
    wall.enemies[0].passives.push('null-ailment')
    expect(applyAction(wall, { type: 'skill', skillId: 'taunt', targetUid: wall.enemies[0].uid }).state.enemies[0].status).toBeUndefined()
  })

  it('already afflicted units do not stack a second ailment', () => {
    const state = battle()
    state.party[0].skills.push('dormina')
    state.party[0].sp = 40
    state.enemies[0].status = { kind: 'burn', turns: 2 }
    const next = applyAction(state, { type: 'skill', skillId: 'dormina', targetUid: state.enemies[0].uid }).state
    expect(next.enemies[0].status?.kind).toBe('burn')
  })

  it('Me Patra clears the party except Hunger', () => {
    const state = battle()
    state.party[0].skills.push('me-patra')
    state.party[0].sp = 40
    state.party[1].status = { kind: 'burn', turns: 3 }
    state.party[2].status = { kind: 'hunger', turns: 3 }
    const { state: next } = applyAction(state, { type: 'skill', skillId: 'me-patra' })
    expect(next.party[1].status).toBeUndefined()
    expect(next.party[2].status?.kind).toBe('hunger')
  })
})

describe('Baton Pass and All-Out depth', () => {
  it('rejects a downed or skip-locked ally', () => {
    const state = battle()
    state.pendingOneMore = true
    state.party[1].down = true
    expect(canReceiveBaton(state, state.party[0], state.party[1])).toBe(false)
    expect(applyAction(state, { type: 'baton', targetUid: state.party[1].uid }).events).toHaveLength(0)
    state.party[1].down = false
    state.party[1].status = { kind: 'sleep', turns: 2 }
    expect(canReceiveBaton(state, state.party[0], state.party[1])).toBe(false)
  })

  it('records the chain, restores SP, and discounts the next skill', () => {
    const state = battle()
    state.pendingOneMore = true
    state.party[1].sp = 0
    const { state: next, events } = applyAction(state, { type: 'baton', targetUid: state.party[1].uid })
    expect(next.batonRank).toBe(1)
    expect(next.batonChain).toEqual([state.party[0].uid])
    expect(next.party[1].sp).toBe(10)
    expect(events[0]).toMatchObject({ kind: 'baton', rank: 1, fromUid: state.party[0].uid, targetUid: state.party[1].uid })
    const full = skillCosts(next.party[1], SKILLS.eiga, 0).sp
    const discounted = skillCosts(next.party[1], SKILLS.eiga, 1).sp
    expect(discounted).toBeLessThan(full)
  })

  it('Baton ranks boost healing', () => {
    const plain = battle()
    plain.party[0].skills.push('dia')
    plain.party[0].sp = 40
    plain.party[1].hp = 10
    const a = applyAction(plain, { type: 'skill', skillId: 'dia', targetUid: plain.party[1].uid }).state.party[1].hp
    const ranked = battle()
    ranked.party[0].skills.push('dia')
    ranked.party[0].sp = 40
    ranked.party[1].hp = 10
    ranked.batonRank = 3
    const b = applyAction(ranked, { type: 'skill', skillId: 'dia', targetUid: ranked.party[1].uid }).state.party[1].hp
    expect(b).toBeGreaterThan(a)
  })

  it('dizzy and hunger allies may still take the baton', () => {
    const state = battle()
    state.pendingOneMore = true
    state.party[1].status = { kind: 'dizzy', turns: 2 }
    expect(canReceiveBaton(state, state.party[0], state.party[1])).toBe(true)
    state.party[2].status = { kind: 'hunger', turns: 2 }
    expect(canReceiveBaton(state, state.party[0], state.party[2])).toBe(true)
  })

  it('a last-member All-Out still fires and lists that one participant', () => {
    const state = battle(['slime', 'diego'], 9)
    state.phase = 'holdup'
    for (const member of state.party.slice(1)) member.hp = 0
    const { events, state: next } = applyAction(state, { type: 'all-out' })
    const cutins = events.filter((e) => e.kind === 'all-out' && e.actorUid)
    expect(cutins).toHaveLength(1)
    expect(events[0].participantUids).toEqual([state.party[0].uid])
    expect(next.stats.allOuts).toBe(1)
  })

  it('All-Out damage grows with the number of standing thieves', () => {
    const damage = (keep: number, seed: number) => {
      const state = battle(['slime', 'diego', 'mothman'], seed)
      state.phase = 'holdup'
      state.enemies.forEach((e) => { e.down = true })
      for (const member of state.party.slice(keep)) member.hp = 0
      const { events } = applyAction(state, { type: 'all-out' })
      return events.filter((e) => e.kind === 'damage').reduce((sum, e) => sum + (e.amount ?? 0), 0)
    }
    expect(damage(4, 11)).toBeGreaterThan(damage(1, 11))
  })
})
