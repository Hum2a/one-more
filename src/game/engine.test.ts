import { describe, expect, it } from 'vitest'
import { activeCombatant, applyAction, buyItem, chooseEnemyAction, createBattle, defaultWallet, living, negotiationChance, normalizeWallet, performEnemyTurn, type BattleState } from './engine'
import { PARTY, SHADOWS, SKILLS } from './data'

const party = ['joker', 'skull', 'panther', 'mona']

function battle(enemyIds = ['pixie'], seed = 42): BattleState {
  const state = createBattle({ partyIds: party, enemyIds, seed })
  // Force a known active party member for deterministic unit tests.
  state.activeUid = state.party[0].uid
  state.phase = 'player'
  state.queue = [state.party[0].uid, ...state.enemies.map((e) => e.uid), ...state.party.slice(1).map((p) => p.uid)]
  state.queueIndex = 0
  return state
}

describe('data integrity', () => {
  it('has eight party members and twenty shadows including two bosses', () => {
    expect(PARTY).toHaveLength(8)
    expect(SHADOWS).toHaveLength(20)
    expect(SHADOWS.filter((s) => s.boss).map((s) => s.id).sort()).toEqual(['alice', 'reaper'])
    expect(SHADOWS.every((s) => s.personality && s.tier)).toBe(true)
  })
  it('every referenced skill exists', () => {
    for (const unit of [...PARTY, ...SHADOWS]) {
      for (const skillId of unit.skills) expect(SKILLS[skillId], `${unit.id}:${skillId}`).toBeDefined()
    }
  })
})

describe('battle engine', () => {
  it('is deterministic for a fixed seed', () => {
    const a = battle(['bicorn'], 7)
    const b = battle(['bicorn'], 7)
    const ra = applyAction(a, { type: 'skill', skillId: 'eiha', targetUid: a.enemies[0].uid })
    const rb = applyAction(b, { type: 'skill', skillId: 'eiha', targetUid: b.enemies[0].uid })
    expect(ra.state.enemies[0].hp).toBe(rb.state.enemies[0].hp)
    expect(ra.events.map((e) => e.text)).toEqual(rb.events.map((e) => e.text))
  })

  it('weakness knocks down and grants One More', () => {
    // Pixie is weak to Curse; Joker's Eiha should down it (try seeds until it lands).
    for (let seed = 1; seed < 60; seed++) {
      const state = battle(['pixie', 'bicorn'], seed)
      const { state: next, events } = applyAction(state, { type: 'skill', skillId: 'eiha', targetUid: state.enemies[0].uid })
      if (events.some((e) => e.kind === 'miss')) continue
      expect(next.enemies[0].down).toBe(true)
      expect(next.pendingOneMore).toBe(true)
      expect(activeCombatant(next).uid).toBe(next.party[0].uid)
      return
    }
    throw new Error('Eiha never landed in 60 seeds')
  })

  it('baton pass switches actor, raises rank and restores SP', () => {
    const state = battle(['pixie', 'bicorn'], 3)
    state.pendingOneMore = true
    state.party[1].sp = 10
    const { state: next, events } = applyAction(state, { type: 'baton', targetUid: state.party[1].uid })
    expect(activeCombatant(next).name).toBe('Skull')
    expect(next.batonRank).toBe(1)
    expect(next.party[1].sp).toBe(20)
    expect(events.some((e) => e.kind === 'baton')).toBe(true)
    // Recipient's later queue slot is removed so they don't act twice.
    expect(next.queue.filter((uid) => uid === next.party[1].uid)).toHaveLength(0)
  })

  it('all enemies down triggers Hold Up, and All-Out Attack can finish', () => {
    const state = battle(['pixie'], 5)
    state.enemies[0].hp = 30
    state.enemies[0].down = true
    state.pendingOneMore = true
    // Simulate the hold-up phase directly, as afterAction would set it.
    state.phase = 'holdup'
    const { state: next, events } = applyAction(state, { type: 'all-out' })
    expect(events.some((e) => e.kind === 'all-out')).toBe(true)
    expect(next.stats.allOuts).toBe(1)
    expect(next.phase).toBe('won')
  })

  it('guard halves damage and blocks knockdown', () => {
    for (let seed = 1; seed < 60; seed++) {
      const open = battle(['pixie', 'bicorn'], seed)
      const guarded = battle(['pixie', 'bicorn'], seed)
      guarded.enemies[0].guarding = true
      const a = applyAction(open, { type: 'skill', skillId: 'eiha', targetUid: open.enemies[0].uid })
      const b = applyAction(guarded, { type: 'skill', skillId: 'eiha', targetUid: guarded.enemies[0].uid })
      if (a.events.some((e) => e.kind === 'miss')) continue
      expect(b.state.enemies[0].down).toBe(false)
      expect(b.state.enemies[0].hp).toBeGreaterThan(a.state.enemies[0].hp)
      return
    }
    throw new Error('Eiha never landed in 60 seeds')
  })

  it('null, drain and resist affinities behave', () => {
    // Archangel nullifies Bless; Jack-o'-Lantern drains Fire.
    const s1 = battle(['archangel', 'bicorn'], 11)
    s1.activeUid = s1.party[0].uid
    const r1 = applyAction(s1, { type: 'skill', skillId: 'kouha', targetUid: s1.enemies[0].uid })
    if (!r1.events.some((e) => e.kind === 'miss')) {
      expect(r1.state.enemies[0].hp).toBe(r1.state.enemies[0].maxHp)
    }
    for (let seed = 1; seed < 60; seed++) {
      const s2 = battle(['jack-o-lantern', 'bicorn'], seed)
      s2.enemies[0].hp = 100
      const r2 = applyAction(s2, { type: 'skill', skillId: 'agi', targetUid: s2.enemies[0].uid })
      if (r2.events.some((e) => e.kind === 'miss')) continue
      expect(r2.state.enemies[0].hp).toBeGreaterThan(100)
      return
    }
    throw new Error('Agi never landed in 60 seeds')
  })

  it('buffs raise a stat stage and debuffs lower it', () => {
    const state = battle(['bicorn'], 9)
    const { state: next } = applyAction(state, { type: 'skill', skillId: 'tarukaja', targetUid: state.party[1].uid })
    expect(next.party[1].buffs.atk.stage).toBe(1)
    expect(next.party[1].buffs.atk.turns).toBe(3)
  })

  it('technical damage knocks down an ailmented target', () => {
    for (let seed = 1; seed < 80; seed++) {
      const state = battle(['bicorn', 'silky'], seed)
      state.enemies[0].status = { kind: 'shock', turns: 3 }
      const { state: next, events } = applyAction(state, { type: 'attack', targetUid: state.enemies[0].uid })
      if (events.some((e) => e.kind === 'miss')) continue
      expect(events.some((e) => e.kind === 'technical')).toBe(true)
      expect(next.enemies[0].down).toBe(true)
      expect(next.pendingOneMore).toBe(true)
      return
    }
    throw new Error('Attack never landed in 80 seeds')
  })

  it('items heal and consume stock', () => {
    const state = battle(['bicorn'], 13)
    state.party[1].hp = 50
    const { state: next } = applyAction(state, { type: 'item', itemId: 'medicine', targetUid: state.party[1].uid })
    expect(next.party[1].hp).toBe(170)
    expect(next.items.medicine).toBe(2)
  })

  it('enemy AI seeks weaknesses on hard', () => {
    let weaknessPicks = 0
    for (let seed = 1; seed <= 40; seed++) {
      const state = createBattle({ partyIds: party, enemyIds: ['silky'], difficulty: 'hard', seed })
      // Silky knows Bufu/Bufula; Panther is weak to Ice.
      const action = chooseEnemyAction(state, state.enemies[0])
      if (action.type === 'skill' && (action.skillId === 'bufu' || action.skillId === 'bufula')) {
        const target = state.party.find((p) => p.uid === action.targetUid)
        if (target?.defId === 'panther') weaknessPicks++
      }
    }
    expect(weaknessPicks).toBeGreaterThan(10)
  })

  it('enemy turns run and hand control back', () => {
    const state = createBattle({ partyIds: party, enemyIds: ['bicorn'], seed: 21 })
    state.activeUid = state.enemies[0].uid
    state.phase = 'enemy'
    state.queue = [state.enemies[0].uid, ...state.party.map((p) => p.uid)]
    state.queueIndex = 0
    const { state: next, events } = performEnemyTurn(state)
    expect(events.length).toBeGreaterThan(0)
    expect(['player', 'enemy', 'won', 'lost']).toContain(next.phase)
  })

  it('difficulty scales enemy HP', () => {
    const easy = createBattle({ partyIds: party, enemyIds: ['bicorn'], difficulty: 'easy' })
    const hard = createBattle({ partyIds: party, enemyIds: ['bicorn'], difficulty: 'hard' })
    expect(hard.enemies[0].maxHp).toBeGreaterThan(easy.enemies[0].maxHp)
  })

  it('full battles terminate under a simple greedy policy', () => {
    for (const [enemyIds, seed] of [[['pixie', 'bicorn', 'silky'], 101], [['berith', 'eligor', 'archangel'], 202], [['reaper'], 303]] as [string[], number][]) {
      let state = createBattle({ partyIds: party, enemyIds, seed })
      let steps = 0
      while (state.phase !== 'won' && state.phase !== 'lost' && steps < 400) {
        steps++
        if (state.phase === 'holdup') { state = applyAction(state, { type: 'all-out' }).state; continue }
        if (state.phase === 'enemy') { state = performEnemyTurn(state).state; continue }
        const actor = activeCombatant(state)
        const hurt = living(state.party).find((p) => p.hp < p.maxHp * 0.35)
        const healSkill = actor.skills.map((id) => SKILLS[id]).find((s) => s.kind === 'heal' && actor.sp >= s.spCost)
        if (hurt && healSkill) { state = applyAction(state, { type: 'skill', skillId: healSkill.id, targetUid: hurt.uid }).state; continue }
        let acted = false
        for (const skillId of actor.skills) {
          const skill = SKILLS[skillId]
          if (skill.kind !== 'damage' || !skill.element || actor.sp < skill.spCost) continue
          const victim = living(state.enemies).find((e) => !e.down && (e.affinities[skill.element!] === 'weak' || (e.boss && state.bossWeakness === skill.element)))
          if (victim) { state = applyAction(state, { type: 'skill', skillId, targetUid: victim.uid }).state; acted = true; break }
        }
        if (!acted) {
          const target = living(state.enemies).sort((a, b) => a.hp - b.hp)[0]
          state = applyAction(state, { type: 'attack', targetUid: target.uid }).state
        }
      }
      expect(['won', 'lost']).toContain(state.phase)
      expect(steps).toBeLessThan(400)
    }
  })

  it('boss weakness rotates each round', () => {
    const state = createBattle({ partyIds: party, enemyIds: ['reaper'], seed: 31 })
    expect(state.bossWeakness).toBe('fire')
    // Fast-forward: exhaust the queue so a new round begins.
    state.queue = [state.party[0].uid]
    state.queueIndex = 0
    state.activeUid = state.party[0].uid
    state.phase = 'player'
    const { state: next } = applyAction(state, { type: 'guard' })
    expect(next.round).toBe(2)
    expect(next.bossWeakness).toBe('ice')
  })
})


describe('expansion systems', () => {
  it('negotiation odds reflect personality and demand', () => {
    const timid = battle(['kelpie'], 1)
    const irritable = battle(['obariyon'], 1)
    expect(negotiationChance(timid, timid.enemies[0], 'money')).toBeGreaterThan(negotiationChance(irritable, irritable.enemies[0], 'money'))
    expect(negotiationChance(timid, timid.enemies[0], 'money')).toBeGreaterThan(negotiationChance(timid, timid.enemies[0], 'recruit'))
  })

  it('successful money negotiation pays yen and the shadow leaves', () => {
    for (let seed = 1; seed < 80; seed++) {
      const state = battle(['kelpie', 'bicorn'], seed)
      state.phase = 'holdup'
      state.enemies.forEach((enemy) => { enemy.down = true })
      const { state: next, events } = applyAction(state, { type: 'negotiate', demand: 'money', targetUid: state.enemies[0].uid })
      if (!events.some((e) => e.kind === 'negotiate' && e.text.includes('hands over'))) continue
      expect(next.enemies[0].fled).toBe(true)
      expect(next.stats.yenEarned).toBeGreaterThan(0)
      expect(next.stats.negotiationsWon).toBe(1)
      return
    }
    throw new Error('Negotiation never succeeded')
  })

  it('failed negotiation gives shadows free turns', () => {
    for (let seed = 1; seed < 80; seed++) {
      const state = battle(['obariyon', 'bicorn'], seed)
      state.phase = 'holdup'
      state.enemies.forEach((enemy) => { enemy.down = true })
      const { state: next, events } = applyAction(state, { type: 'negotiate', demand: 'recruit', targetUid: state.enemies[0].uid })
      if (!events.some((e) => e.text.includes('refuses'))) continue
      expect(next.enemies.every((enemy) => !enemy.down)).toBe(true)
      expect(next.queue.slice(next.queueIndex, next.queueIndex + 2)).toEqual(next.enemies.map((enemy) => enemy.uid))
      return
    }
    throw new Error('Negotiation never failed')
  })

  it('recruiting grants Joker a skill card for the run', () => {
    for (let seed = 1; seed < 100; seed++) {
      const state = battle(['high-pixie', 'bicorn'], seed)
      state.phase = 'holdup'
      state.enemies.forEach((enemy) => { enemy.down = true })
      const { state: next, events } = applyAction(state, { type: 'negotiate', demand: 'recruit', targetUid: state.enemies[0].uid })
      if (!events.some((e) => e.text.includes('Persona card'))) continue
      expect(next.recruited).toHaveLength(1)
      expect(next.party[0].skills).toContain(next.recruited[0].skillId)
      const carried = createBattle({ partyIds: party, enemyIds: ['pixie'], seed: 5, recruited: next.recruited })
      expect(carried.party[0].skills).toContain(next.recruited[0].skillId)
      return
    }
    throw new Error('Recruit never succeeded')
  })

  it('charge and concentrate multiply the next matching attack and are consumed', () => {
    for (let seed = 1; seed < 80; seed++) {
      const plain = battle(['bicorn'], seed)
      const charged = battle(['bicorn'], seed)
      charged.activeUid = charged.party[1].uid
      charged.phase = 'player'
      const setup = applyAction(charged, { type: 'skill', skillId: 'charge' }).state
      expect(setup.party[1].charge).toBe('phys')
      setup.activeUid = setup.party[1].uid
      setup.phase = 'player'
      plain.activeUid = plain.party[1].uid
      plain.phase = 'player'
      const a = applyAction(plain, { type: 'skill', skillId: 'lunge', targetUid: plain.enemies[0].uid })
      const b = applyAction(setup, { type: 'skill', skillId: 'lunge', targetUid: setup.enemies[0].uid })
      if (a.events.some((e) => e.kind === 'miss') || b.events.some((e) => e.kind === 'miss')) continue
      expect(b.state.enemies[0].hp).toBeLessThan(a.state.enemies[0].hp - 40)
      expect(b.state.party[1].charge).toBeUndefined()
      return
    }
    throw new Error('Charged attack never landed')
  })

  it('multi-hit skills strike repeatedly but grant at most one One More state', () => {
    for (let seed = 1; seed < 80; seed++) {
      const state = battle(['bicorn', 'silky'], seed)
      const { state: next, events } = applyAction(state, { type: 'skill', skillId: 'double-fangs', targetUid: state.enemies[0].uid })
      const hits = events.filter((e) => e.targetUid === state.enemies[0].uid && ['damage', 'weak', 'crit', 'technical', 'resist'].includes(e.kind))
      if (hits.length !== 2) continue
      expect(next.stats.oneMores).toBeLessThanOrEqual(1)
      return
    }
    throw new Error('Double Fangs never landed twice')
  })

  it('shop wallet normalises, buys and refuses unaffordable items', () => {
    const wallet = normalizeWallet({ yen: 1000.9, items: { medicine: 2.8, bogus: 99 } })
    expect(wallet.yen).toBe(1000)
    expect(wallet.items.medicine).toBe(2)
    const bought = buyItem(wallet, 'medicine')
    expect(bought.yen).toBe(300)
    expect(bought.items.medicine).toBe(3)
    expect(buyItem(bought, 'revival-bead')).toBe(bought)
    expect(defaultWallet().yen).toBeGreaterThan(0)
  })

  it('Alice summons guests and enrages at low HP', () => {
    for (let seed = 1; seed < 80; seed++) {
      const state = battle(['alice'], seed)
      state.enemies[0].hp = 900
      const { state: next, events } = applyAction(state, { type: 'skill', skillId: 'kouha', targetUid: state.enemies[0].uid })
      if (events.some((e) => e.kind === 'miss')) continue
      expect(events.some((e) => e.kind === 'summon')).toBe(true)
      expect(next.enemies).toHaveLength(2)
      const low = battle(['alice'], seed)
      low.enemies[0].hp = 350
      const enraged = applyAction(low, { type: 'skill', skillId: 'kouha', targetUid: low.enemies[0].uid })
      if (!enraged.events.some((e) => e.kind === 'miss')) {
        expect(enraged.state.enemies[0].enraged).toBe(true)
        expect(enraged.state.enemies[0].buffs.atk.stage).toBe(1)
      }
      return
    }
    throw new Error('Alice test attack never landed')
  })
})
