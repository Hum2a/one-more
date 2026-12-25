import { describe, expect, it } from 'vitest'
import { activeCombatant, applyAction, buyItem, chooseEnemyAction, createBattle, defaultWallet, effectiveAffinity, escapeChance, living, negotiationChance, normalizeWallet, performEnemyTurn, skillCosts, type BattleState } from './index'
import { PARTY, SHADOWS, SKILLS } from '../game/data'

const party = ['joker', 'skull', 'panther', 'mona']

function battle(enemyIds = ['cendrillon'], seed = 42): BattleState {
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
    expect(SHADOWS.filter((s) => s.boss).map((s) => s.id).sort()).toEqual(['satan', 'satanael'])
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
    const a = battle(['slime'], 7)
    const b = battle(['slime'], 7)
    const ra = applyAction(a, { type: 'skill', skillId: 'eiha', targetUid: a.enemies[0].uid })
    const rb = applyAction(b, { type: 'skill', skillId: 'eiha', targetUid: b.enemies[0].uid })
    expect(ra.state.enemies[0].hp).toBe(rb.state.enemies[0].hp)
    expect(ra.state.battleId).toBe(rb.state.battleId)
    expect(ra.events.map((e) => e.text)).toEqual(rb.events.map((e) => e.text))
  })

  it('weakness knocks down and grants One More', () => {
    // Cendrillon is weak to Curse; Joker's Eiha should down it (try seeds until it lands).
    for (let seed = 1; seed < 60; seed++) {
      const state = battle(['cendrillon', 'slime'], seed)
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
    const state = battle(['cendrillon', 'slime'], 3)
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
    const state = battle(['cendrillon'], 5)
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
      const open = battle(['cendrillon', 'slime'], seed)
      const guarded = battle(['cendrillon', 'slime'], seed)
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
    // Cendrillon nullifies Bless; Lucy drains Fire.
    const s1 = battle(['cendrillon', 'slime'], 11)
    s1.activeUid = s1.party[0].uid
    const r1 = applyAction(s1, { type: 'skill', skillId: 'kouha', targetUid: s1.enemies[0].uid })
    if (!r1.events.some((e) => e.kind === 'miss')) {
      expect(r1.state.enemies[0].hp).toBe(r1.state.enemies[0].maxHp)
    }
    for (let seed = 1; seed < 60; seed++) {
      const s2 = battle(['lucy', 'slime'], seed)
      s2.enemies[0].hp = 100
      const r2 = applyAction(s2, { type: 'skill', skillId: 'agi', targetUid: s2.enemies[0].uid })
      if (r2.events.some((e) => e.kind === 'miss')) continue
      expect(r2.state.enemies[0].hp).toBeGreaterThan(100)
      return
    }
    throw new Error('Agi never landed in 60 seeds')
  })

  it('buffs raise a stat stage and debuffs lower it', () => {
    const state = battle(['slime'], 9)
    const { state: next } = applyAction(state, { type: 'skill', skillId: 'tarukaja', targetUid: state.party[1].uid })
    expect(next.party[1].buffs.atk.stage).toBe(1)
    expect(next.party[1].buffs.atk.turns).toBe(3)
  })

  it('technical damage knocks down an ailmented target', () => {
    for (let seed = 1; seed < 80; seed++) {
      const state = battle(['slime', 'diego'], seed)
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
    const state = battle(['slime'], 13)
    state.party[1].hp = 50
    const { state: next } = applyAction(state, { type: 'item', itemId: 'medicine', targetUid: state.party[1].uid })
    expect(next.party[1].hp).toBe(170)
    expect(next.items.medicine).toBe(2)
  })

  it('enemy AI seeks weaknesses on hard', () => {
    let weaknessPicks = 0
    for (let seed = 1; seed <= 40; seed++) {
      const state = createBattle({ partyIds: party, enemyIds: ['diego'], difficulty: 'hard', seed })
      // Diego knows Bufu/Bufula; Panther is weak to Ice.
      const action = chooseEnemyAction(state, state.enemies[0])
      if (action.type === 'skill' && (action.skillId === 'bufu' || action.skillId === 'bufula')) {
        const target = state.party.find((p) => p.uid === action.targetUid)
        if (target?.defId === 'panther') weaknessPicks++
      }
    }
    expect(weaknessPicks).toBeGreaterThan(10)
  })

  it('enemy turns run and hand control back', () => {
    const state = createBattle({ partyIds: party, enemyIds: ['slime'], seed: 21 })
    state.activeUid = state.enemies[0].uid
    state.phase = 'enemy'
    state.queue = [state.enemies[0].uid, ...state.party.map((p) => p.uid)]
    state.queueIndex = 0
    const { state: next, events } = performEnemyTurn(state)
    expect(events.length).toBeGreaterThan(0)
    expect(['player', 'enemy', 'won', 'lost']).toContain(next.phase)
  })

  it('difficulty scales enemy HP', () => {
    const easy = createBattle({ partyIds: party, enemyIds: ['slime'], difficulty: 'easy' })
    const hard = createBattle({ partyIds: party, enemyIds: ['slime'], difficulty: 'hard' })
    expect(hard.enemies[0].maxHp).toBeGreaterThan(easy.enemies[0].maxHp)
  })

  it('full battles terminate under a simple greedy policy', () => {
    for (const [enemyIds, seed] of [[['cendrillon', 'slime', 'diego'], 101], [['black-frost', 'quetzalcoatl', 'cendrillon'], 202], [['satan'], 303]] as [string[], number][]) {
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
    const state = createBattle({ partyIds: party, enemyIds: ['satan'], seed: 31 })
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
    const timid = battle(['slime'], 1)
    const irritable = battle(['mothman'], 1)
    expect(negotiationChance(timid, timid.enemies[0], 'money')).toBeGreaterThan(negotiationChance(irritable, irritable.enemies[0], 'money'))
    expect(negotiationChance(timid, timid.enemies[0], 'money')).toBeGreaterThan(negotiationChance(timid, timid.enemies[0], 'recruit'))
  })

  it('successful money negotiation pays yen and the shadow leaves', () => {
    for (let seed = 1; seed < 80; seed++) {
      const state = battle(['slime', 'diego'], seed)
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
      const state = battle(['mothman', 'slime'], seed)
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

  it('recruiting adds the shadow to Joker Persona stock for the run', () => {
    for (let seed = 1; seed < 100; seed++) {
      const state = battle(['celestine', 'slime'], seed)
      state.phase = 'holdup'
      state.enemies.forEach((enemy) => { enemy.down = true })
      const { state: next, events } = applyAction(state, { type: 'negotiate', demand: 'recruit', targetUid: state.enemies[0].uid })
      if (!events.some((e) => e.text.includes('Persona stock'))) continue
      expect(next.recruited).toHaveLength(1)
      expect(next.party[0].personaStock?.some((persona) => persona.id === 'celestine')).toBe(true)
      const carried = createBattle({ partyIds: party, enemyIds: ['cendrillon'], seed: 5, recruited: next.recruited })
      expect(carried.party[0].personaStock?.some((persona) => persona.id === 'celestine')).toBe(true)
      return
    }
    throw new Error('Recruit never succeeded')
  })

  it('charge and concentrate multiply the next matching attack and are consumed', () => {
    for (let seed = 1; seed < 80; seed++) {
      const plain = battle(['slime'], seed)
      const charged = battle(['slime'], seed)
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
      const state = battle(['slime', 'diego'], seed)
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

  it('Satanael summons rebels and enrages at low HP', () => {
    for (let seed = 1; seed < 80; seed++) {
      const state = battle(['satanael'], seed)
      state.enemies[0].hp = 900
      const { state: next, events } = applyAction(state, { type: 'skill', skillId: 'kouha', targetUid: state.enemies[0].uid })
      if (events.some((e) => e.kind === 'miss')) continue
      expect(events.some((e) => e.kind === 'summon')).toBe(true)
      expect(next.enemies).toHaveLength(2)
      const low = battle(['satanael'], seed)
      low.enemies[0].hp = 350
      const enraged = applyAction(low, { type: 'skill', skillId: 'kouha', targetUid: low.enemies[0].uid })
      if (!enraged.events.some((e) => e.kind === 'miss')) {
        expect(enraged.state.enemies[0].enraged).toBe(true)
        expect(enraged.state.enemies[0].buffs.atk.stage).toBe(1)
      }
      return
    }
    throw new Error('Satanael test attack never landed')
  })
})

describe('persona 5 mechanics completion', () => {
  it('Joker Wild Card switches Persona once per turn without consuming it', () => {
    const state = battle(['slime'], 42)
    expect(state.party[0].personaStock?.map((persona) => persona.id)).toEqual(['arsene'])
    expect(applyAction(state, { type: 'switch', personaId: 'mothman' }).state.party[0].persona).not.toBe('Mothman')
    const stocked = createBattle({ partyIds: party, enemyIds: ['slime'], seed: 42, recruited: [{ shadowId: 'mothman', shadowName: 'Mothman', skillId: 'zionga', ownerDefId: 'joker' }] })
    stocked.activeUid = stocked.party[0].uid
    stocked.phase = 'player'
    const switched = applyAction(stocked, { type: 'switch', personaId: 'mothman' })
    expect(switched.state.party[0].persona).toBe('Mothman')
    expect(switched.state.party[0].skills).toContain('zionga')
    expect(switched.state.party[0].affinities).toEqual(stocked.party[0].personaStock?.find((persona) => persona.id === 'mothman')?.affinities)
    expect(switched.state.phase).toBe('player')
    expect(activeCombatant(switched.state).uid).toBe(switched.state.party[0].uid)
    const again = applyAction(switched.state, { type: 'switch', personaId: 'loki' })
    expect(again.state.party[0].persona).toBe('Mothman')
    // Non-Joker cannot switch.
    const skullTurn = battle(['slime'], 42)
    skullTurn.activeUid = skullTurn.party[1].uid
    expect(applyAction(skullTurn, { type: 'switch', personaId: 'mothman' }).state.party[1].persona).toBe('Captain Kidd')
  })

  it('guns consume limited ammo and Down Shot guarantees knockdown once', () => {
    for (let seed = 1; seed < 40; seed++) {
      const state = battle(['slime', 'diego'], seed)
      const ammo = state.party[0].ammo
      const shot = applyAction(state, { type: 'gun', targetUid: state.enemies[0].uid })
      expect(shot.state.party[0].ammo).toBe(ammo - 1)
      const down = battle(['slime', 'diego'], seed)
      const result = applyAction(down, { type: 'down-shot', targetUid: down.enemies[0].uid })
      expect(result.state.enemies[0].down).toBe(true)
      expect(result.state.downShotUsed).toBe(true)
      expect(result.state.pendingOneMore).toBe(true)
      return
    }
  })

  it('instant kill respects null and can defeat a weak target', () => {
    let killed = false
    for (let seed = 1; seed < 120 && !killed; seed++) {
      const state = battle(['cendrillon', 'slime'], seed)
      state.party[0].skills = [...state.party[0].skills, 'mudoon']
      const { state: next, events } = applyAction(state, { type: 'skill', skillId: 'mudoon', targetUid: state.enemies[0].uid })
      if (events.some((e) => e.kind === 'instant')) { expect(next.enemies[0].hp).toBe(0); killed = true }
    }
    expect(killed).toBe(true)
    const nulled = battle(['cendrillon'], 3)
    nulled.party[0].skills = [...nulled.party[0].skills, 'hamaon']
    const result = applyAction(nulled, { type: 'skill', skillId: 'hamaon', targetUid: nulled.enemies[0].uid })
    expect(result.state.enemies[0].hp).toBe(result.state.enemies[0].maxHp)
    expect(result.events.some((e) => e.kind === 'null')).toBe(true)
  })

  it('almighty ignores affinities and barriers', () => {
    for (let seed = 1; seed < 60; seed++) {
      const state = battle(['fafnir', 'slime'], seed)
      state.enemies[0].barrier = 'magic'
      state.party[0].skills = [...state.party[0].skills, 'megidola']
      const { state: next, events } = applyAction(state, { type: 'skill', skillId: 'megidola', targetUid: state.enemies[0].uid })
      if (events.some((e) => e.kind === 'miss')) continue
      expect(next.enemies[0].hp).toBeLessThan(next.enemies[0].maxHp)
      expect(next.enemies[0].barrier).toBe('magic')
      return
    }
    throw new Error('Megidola never landed')
  })

  it('tetrakarn and makarakarn reflect one matching hit', () => {
    for (let seed = 1; seed < 60; seed++) {
      const state = battle(['slime', 'diego'], seed)
      state.enemies[0].barrier = 'phys'
      const hp = state.party[0].hp
      const { state: next, events } = applyAction(state, { type: 'attack', targetUid: state.enemies[0].uid })
      if (events.some((e) => e.kind === 'miss')) continue
      expect(events.some((e) => e.kind === 'barrier')).toBe(true)
      expect(next.enemies[0].hp).toBe(next.enemies[0].maxHp)
      expect(next.enemies[0].barrier).toBeUndefined()
      expect(next.party[0].hp).toBeLessThan(hp)
      return
    }
    throw new Error('Attack never landed')
  })

  it('ailments hijack actions: rage attacks, brainwash turns, confuse can waste the turn', () => {
    const rage = battle(['slime', 'diego'], 8)
    rage.party[0].status = { kind: 'rage', turns: 3 }
    const rageResult = applyAction(rage, { type: 'guard' })
    expect(rageResult.events.some((e) => e.text.includes('enraged'))).toBe(true)
    const brain = battle(['slime', 'diego'], 8)
    brain.party[0].status = { kind: 'brainwash', turns: 3 }
    expect(applyAction(brain, { type: 'guard' }).events.some((e) => e.text.includes('brainwashed'))).toBe(true)
    let wasted = false
    for (let seed = 1; seed < 60 && !wasted; seed++) {
      const confused = battle(['slime', 'diego'], seed)
      confused.party[0].status = { kind: 'confuse', turns: 3 }
      const result = applyAction(confused, { type: 'guard' })
      if (result.events.some((e) => e.text.includes('throws') || e.text.includes('does nothing'))) wasted = true
    }
    expect(wasted).toBe(true)
  })

  it('sleep skips turns and despair drains SP then claims the victim', () => {
    let slept = false
    for (let seed = 1; seed < 60 && !slept; seed++) {
      const state = createBattle({ partyIds: party, enemyIds: ['slime'], seed })
      state.queue = [state.enemies[0].uid, state.party[0].uid]
      state.queueIndex = 0
      state.enemies[0].status = { kind: 'sleep', turns: 3 }
      // Advance into the enemy turn via a party guard at queue head instead:
      state.queue = [state.party[0].uid, state.enemies[0].uid, state.party[1].uid]
      state.activeUid = state.party[0].uid
      state.phase = 'player'
      const { state: next, events } = applyAction(state, { type: 'guard' })
      if (events.some((e) => e.text.includes('fast asleep'))) { slept = true; expect(next.activeUid).toBe(next.party[1].uid) }
    }
    expect(slept).toBe(true)
    const despair = createBattle({ partyIds: party, enemyIds: ['slime', 'diego'], seed: 4 })
    despair.queue = [despair.party[0].uid, despair.enemies[0].uid, despair.party[1].uid]
    despair.queueIndex = 0
    despair.activeUid = despair.party[0].uid
    despair.phase = 'player'
    despair.enemies[0].status = { kind: 'despair', turns: 1 }
    const spBefore = despair.enemies[0].sp
    const { state: next, events } = applyAction(despair, { type: 'guard' })
    expect(events.some((e) => e.text.includes('Despair claims'))).toBe(true)
    expect(next.enemies[0].hp).toBe(0)
    expect(spBefore).toBeGreaterThan(0)
  })

  it('fear can make a shadow flee', () => {
    let fled = false
    for (let seed = 1; seed < 80 && !fled; seed++) {
      const state = createBattle({ partyIds: party, enemyIds: ['slime', 'diego'], seed })
      state.queue = [state.party[0].uid, state.enemies[0].uid, state.party[1].uid]
      state.queueIndex = 0
      state.activeUid = state.party[0].uid
      state.phase = 'player'
      state.enemies[0].status = { kind: 'fear', turns: 3 }
      const { state: next } = applyAction(state, { type: 'guard' })
      if (next.enemies[0].fled) fled = true
    }
    expect(fled).toBe(true)
  })

  it('passives: resist overrides weakness, dodge evades, counter answers, masters halve costs', () => {
    const state = battle(['slime'], 5)
    state.enemies[0].affinities.fire = 'weak'
    state.enemies[0].passives = ['resist-fire']
    expect(effectiveAffinity(state, state.enemies[0], 'fire')).toBe('resist')
    state.enemies[0].passives = ['null-psy']
    expect(effectiveAffinity(state, state.enemies[0], 'psy')).toBe('null')
    let dodged = false
    for (let seed = 1; seed < 80 && !dodged; seed++) {
      const s = battle(['slime', 'diego'], seed)
      s.enemies[0].passives = ['dodge-fire']
      const plain = battle(['slime', 'diego'], seed)
      const a = applyAction(plain, { type: 'skill', skillId: 'agi', targetUid: plain.enemies[0].uid })
      const b = applyAction(s, { type: 'skill', skillId: 'agi', targetUid: s.enemies[0].uid })
      if (!a.events.some((e) => e.kind === 'miss') && b.events.some((e) => e.kind === 'miss')) dodged = true
    }
    expect(dodged).toBe(true)
    let countered = false
    for (let seed = 1; seed < 120 && !countered; seed++) {
      const s = battle(['valjean', 'diego'], seed)
      const { events } = applyAction(s, { type: 'attack', targetUid: s.enemies[0].uid })
      if (events.some((e) => e.kind === 'counter')) countered = true
    }
    expect(countered).toBe(true)
    const master = battle(['slime'], 5)
    master.party[0].passives = ['arms-master', 'spell-master']
    expect(skillCosts(master.party[0], SKILLS.cleave).hp).toBeLessThan(skillCosts({ ...master.party[0], passives: [] }, SKILLS.cleave).hp)
    expect(skillCosts(master.party[0], SKILLS.eiga).sp).toBe(4)
  })

  it('accuracy responds to agility buffs and ailments', () => {
    let buffHelped = false
    for (let seed = 1; seed < 120 && !buffHelped; seed++) {
      const plain = battle(['necronomicon', 'diego'], seed)
      const buffed = battle(['necronomicon', 'diego'], seed)
      buffed.party[0].buffs.agi = { stage: 1, turns: 3 }
      buffed.enemies[0].buffs.agi = { stage: -1, turns: 3 }
      const a = applyAction(plain, { type: 'attack', targetUid: plain.enemies[0].uid })
      const b = applyAction(buffed, { type: 'attack', targetUid: buffed.enemies[0].uid })
      if (a.events.some((e) => e.kind === 'miss') && !b.events.some((e) => e.kind === 'miss')) buffHelped = true
    }
    expect(buffHelped).toBe(true)
  })

  it('escape is chance-based and impossible against bosses', () => {
    expect(escapeChance(battle(['satan'], 1))).toBe(0)
    let escaped = false
    for (let seed = 1; seed < 60 && !escaped; seed++) {
      const state = battle(['cendrillon'], seed)
      const { state: next } = applyAction(state, { type: 'escape' })
      if (next.phase === 'escaped') escaped = true
    }
    expect(escaped).toBe(true)
    const boss = battle(['satan'], 1)
    expect(applyAction(boss, { type: 'escape' }).state.phase).toBe('player')
  })

  it('affinities are discovered by hitting and revealed by analysis', () => {
    for (let seed = 1; seed < 60; seed++) {
      const state = battle(['cendrillon', 'slime'], seed)
      expect(state.enemies[0].discovered.curse).toBeUndefined()
      const { state: next, events } = applyAction(state, { type: 'skill', skillId: 'eiha', targetUid: state.enemies[0].uid })
      if (events.some((e) => e.kind === 'miss')) continue
      expect(next.enemies[0].discovered.curse).toBe('weak')
      const analyzed = applyAction(next, { type: 'analyze', targetUid: next.enemies[1].uid })
      expect(analyzed.state.enemies[1].discovered.fire).toBe('weak')
      expect(analyzed.state.enemies[1].discovered.elec).toBe('neutral')
      return
    }
    throw new Error('Eiha never landed')
  })

  it('technical matrix covers burn and dizzy follow-ups', () => {
    for (let seed = 1; seed < 80; seed++) {
      const state = battle(['mothman', 'diego'], seed)
      state.enemies[0].status = { kind: 'burn', turns: 3 }
      state.activeUid = state.party[3].uid
      state.phase = 'player'
      const { events } = applyAction(state, { type: 'skill', skillId: 'garu', targetUid: state.enemies[0].uid })
      if (events.some((e) => e.kind === 'miss')) continue
      expect(events.some((e) => e.kind === 'technical')).toBe(true)
      return
    }
    throw new Error('Garu never landed')
  })
})
