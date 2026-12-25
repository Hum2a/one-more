/**
 * Scenario tests: one focused case per mechanic. Anything probabilistic scans
 * a bounded range of engine seeds and asserts on the first seed that reaches
 * the case, so the outcome is fixed for a given engine and never flaky.
 *
 * Coverage map (issue #31): every Action variant ("Action variants"), every
 * ailment ("Ailments"), plus Baton Pass, Hold Up / All-Out, negotiation,
 * barriers and instant kill.
 */
import { describe, expect, it } from 'vitest'
import { AILMENT_LABEL, CONSUMABLES, type Ailment } from '../game/data'
import {
  activeCombatant, applyAction, chooseEnemyAction, createBattle, deserialize, hashState, performEnemyTurn,
  randomEnemyTeam, serialize, SCHEMA_VERSION, type Action, type BattleEvent, type BattleState,
} from './index'
import { SHADOW_IDS } from './test-utils'

const party = ['joker', 'skull', 'panther', 'mona']

/** A battle whose first party member is the active unit with a known queue. */
function battle(enemyIds: string[] = ['slime', 'diego'], seed = 42, partyIds = party): BattleState {
  const state = createBattle({ partyIds, enemyIds, seed })
  state.activeUid = state.party[0].uid
  state.phase = 'player'
  state.queue = [state.party[0].uid, ...state.enemies.map((e) => e.uid), ...state.party.slice(1).map((p) => p.uid)]
  state.queueIndex = 0
  state.actedUids = []
  return state
}

/** Run `make` for seeds 1..limit and return the first result whose predicate holds. */
function scan<T>(limit: number, make: (seed: number) => T, ok: (value: T) => boolean): T {
  for (let seed = 1; seed <= limit; seed++) {
    const value = make(seed)
    if (ok(value)) return value
  }
  throw new Error(`no seed in 1..${limit} reached the scenario`)
}

const kinds = (events: BattleEvent[]) => events.map((e) => e.kind)
const text = (events: BattleEvent[]) => events.map((e) => e.text).join(' | ')
function holdup(enemyIds: string[], seed: number): BattleState {
  const state = battle(enemyIds, seed)
  state.phase = 'holdup'
  state.enemies.forEach((e) => { e.down = true })
  return state
}
const atk = (s: BattleState): Action => ({ type: 'attack', targetUid: s.enemies[0].uid })

describe('Action variants', () => {
  it('attack: deals physical damage and logs the hit', () => {
    const r = scan(40, (seed) => { const s = battle(['slime'], seed); return applyAction(s, atk(s)) }, (x) => !kinds(x.events).includes('miss'))
    expect(r.state.enemies[0].hp).toBeLessThan(r.state.enemies[0].maxHp)
    expect(r.state.stats.damageDealt).toBeGreaterThan(0)
  })

  it('skill: pays SP, and refuses when SP is short or the skill is unknown', () => {
    const state = battle(['slime'])
    const { state: next } = applyAction(state, { type: 'skill', skillId: 'eiha', targetUid: state.enemies[0].uid })
    expect(next.party[0].sp).toBeLessThan(state.party[0].sp)
    state.party[0].sp = 0
    const broke = applyAction(state, { type: 'skill', skillId: 'eiha', targetUid: state.enemies[0].uid })
    expect(text(broke.events)).toMatch(/can't pay/)
    expect(broke.state.enemies[0].hp).toBe(state.enemies[0].hp)
    expect(applyAction(state, { type: 'skill', skillId: 'no-such-skill', targetUid: state.enemies[0].uid }).events).toHaveLength(0)
  })

  it('gun: spends ammo, and an empty magazine does nothing', () => {
    const state = battle(['slime'])
    const shot = applyAction(state, { type: 'gun', targetUid: state.enemies[0].uid })
    expect(shot.state.party[0].ammo).toBe(state.party[0].ammo - 1)
    state.party[0].ammo = 0
    const dry = applyAction(state, { type: 'gun', targetUid: state.enemies[0].uid })
    expect(text(dry.events)).toMatch(/out of ammo/)
    expect(dry.state.party[0].ammo).toBe(0)
  })

  it('down-shot: once per battle, and needs ammo', () => {
    const state = battle(['slime', 'diego'])
    expect(applyAction(state, { type: 'down-shot', targetUid: state.enemies[0].uid }).state.downShotUsed).toBe(true)
    const used = battle(['slime', 'diego'])
    used.downShotUsed = true
    expect(text(applyAction(used, { type: 'down-shot', targetUid: used.enemies[0].uid }).events)).toMatch(/already been used/)
    const empty = battle(['slime', 'diego'])
    empty.party[0].ammo = 0
    expect(text(applyAction(empty, { type: 'down-shot', targetUid: empty.enemies[0].uid }).events)).toMatch(/out of ammo/)
  })

  it('guard: sets guarding, restores 5 SP and ends the turn', () => {
    const state = battle()
    state.party[0].sp = 10
    const { state: next } = applyAction(state, { type: 'guard' })
    expect(next.party[0].guarding).toBe(true)
    expect(next.party[0].sp).toBe(15)
    expect(activeCombatant(next).uid).not.toBe(state.party[0].uid)
  })

  it('analyze: reveals affinities without costing the turn', () => {
    const state = battle(['slime'])
    const { state: next, events } = applyAction(state, { type: 'analyze', targetUid: state.enemies[0].uid })
    expect(next.enemies[0].discovered.fire).toBe('weak')
    expect(text(events)).toMatch(/weak to/)
    expect(activeCombatant(next).uid).toBe(state.party[0].uid)
    expect(next.stats.turnsTaken).toBe(0)
    expect(applyAction(state, { type: 'analyze', targetUid: state.party[1].uid }).events).toHaveLength(0)
  })

  it.each(CONSUMABLES.map((i) => i.id))('item: %s is consumed and takes effect', (itemId) => {
    const state = battle()
    state.items[itemId] = 2
    const target = state.party[1]
    target.hp = Math.max(1, Math.floor(target.maxHp / 4))
    target.sp = 0
    target.status = { kind: 'burn', turns: 2 }
    const hpBefore = target.hp
    if (itemId === 'revival-bead') { target.hp = 0; target.down = true }
    if (itemId === 'ammo-clip') target.ammo = 0
    const { state: next } = applyAction(state, { type: 'item', itemId, targetUid: target.uid })
    expect(next.items[itemId]).toBe(1)
    const after = next.party[1]
    if (itemId === 'medicine' || itemId === 'life-ointment') expect(after.hp).toBeGreaterThan(hpBefore)
    if (itemId === 'snuff-soul' || itemId === 'soul-food') expect(after.sp).toBeGreaterThan(0)
    if (itemId === 'revival-bead') expect(after.hp).toBe(Math.round(after.maxHp / 2))
    if (itemId === 'amrita-soda') expect(after.status).toBeUndefined()
    if (itemId === 'life-ointment') expect(after.hp).toBe(after.maxHp)
    if (itemId === 'ammo-clip') expect(after.ammo).toBeGreaterThan(0)
  })

  it('item: with no stock, or an unknown target, nothing happens', () => {
    const state = battle()
    state.items.medicine = 0
    expect(applyAction(state, { type: 'item', itemId: 'medicine', targetUid: state.party[0].uid }).events).toHaveLength(0)
    state.items.medicine = 1
    expect(applyAction(state, { type: 'item', itemId: 'medicine', targetUid: 'nobody' }).state.items.medicine).toBe(1)
  })

  it('switch: only Joker can swap Persona, and not to the active one or an unknown one', () => {
    const state = battle()
    expect(applyAction(state, { type: 'switch', personaId: state.party[0].activePersonaId ?? 'arsene' }).events).toHaveLength(0)
    expect(applyAction(state, { type: 'switch', personaId: 'mothman' }).events).toHaveLength(0)
    state.party[0].personaStock?.push({ id: 'mothman', name: 'Mothman', role: 'Electric', stats: { ...state.party[0].stats }, affinities: {}, skills: ['zionga'], passives: [], accent: '#fff', glyph: '*' })
    expect(applyAction(state, { type: 'switch', personaId: 'mothman' }).state.party[0].persona).toBe('Mothman')
    expect(applyAction(state, { type: 'switch', personaId: 'not-a-persona' }).events).toHaveLength(0)
  })

  it('escape: succeeds or fails by chance; bosses never allow it', () => {
    const win = scan(80, (seed) => applyAction(battle(['slime'], seed), { type: 'escape' }), (r) => r.state.phase === 'escaped')
    expect(text(win.events)).toMatch(/slips away/)
    const fail = scan(80, (seed) => applyAction(battle(['slime'], seed), { type: 'escape' }), (r) => r.state.phase !== 'escaped')
    expect(text(fail.events)).toMatch(/escape/i)
    const boss = applyAction(battle(['satan'], 3), { type: 'escape' })
    expect(boss.state.phase).toBe('player')
    expect(boss.state.stats.turnsTaken).toBe(0)
    expect(text(boss.events)).toMatch(/boss/)
  })

  it('baton: needs a pending One More and a fresh living ally', () => {
    const state = battle(['slime'])
    expect(applyAction(state, { type: 'baton', targetUid: state.party[1].uid }).events).toHaveLength(0)
    state.pendingOneMore = true
    expect(applyAction(state, { type: 'baton', targetUid: state.enemies[0].uid }).events).toHaveLength(0)
    expect(applyAction(state, { type: 'baton', targetUid: state.party[0].uid }).events).toHaveLength(0)
    state.party[1].hp = 0
    expect(applyAction(state, { type: 'baton', targetUid: state.party[1].uid }).events).toHaveLength(0)
    state.party[1].hp = 50
    state.actedUids = [state.party[1].uid]
    expect(applyAction(state, { type: 'baton', targetUid: state.party[1].uid }).events).toHaveLength(0)
    state.actedUids = []
    state.party[1].down = true
    expect(applyAction(state, { type: 'baton', targetUid: state.party[1].uid }).events).toHaveLength(0)
  })

  it('actions in the wrong phase are ignored', () => {
    const state = battle()
    expect(applyAction(state, { type: 'all-out' }).events).toHaveLength(0)
    expect(applyAction(state, { type: 'spare' }).events).toHaveLength(0)
    expect(applyAction(state, { type: 'negotiate', demand: 'money', targetUid: state.enemies[0].uid }).events).toHaveLength(0)
    state.phase = 'enemy'
    expect(applyAction(state, atk(state)).events).toHaveLength(0)
  })
})

describe('Baton Pass', () => {
  it('rank climbs to a cap of 3 and each pass restores SP', () => {
    let state = battle(['slime'], 3)
    for (const next of [1, 2, 3]) {
      state.pendingOneMore = true
      state.party[next].sp = 0
      state = applyAction(state, { type: 'baton', targetUid: state.party[next].uid }).state
      expect(state.party[next].sp).toBe(Math.min(state.party[next].maxSp, 10 * next))
    }
    expect(state.batonRank).toBe(3)
    state.pendingOneMore = true
    state.actedUids = state.actedUids.filter((uid) => uid !== state.party[0].uid)
    state = applyAction(state, { type: 'baton', targetUid: state.party[0].uid }).state
    expect(state.batonRank).toBe(3)
  })

  it('rank boosts damage', () => {
    let higher = 0
    for (let seed = 1; seed <= 20; seed++) {
      const a = battle(['slime'], seed)
      const b = battle(['slime'], seed)
      b.batonRank = 3
      const ra = applyAction(a, atk(a))
      const rb = applyAction(b, atk(b))
      if (ra.state.enemies[0].hp > rb.state.enemies[0].hp) higher++
      expect(rb.state.enemies[0].hp).toBeLessThanOrEqual(ra.state.enemies[0].hp)
    }
    expect(higher).toBeGreaterThan(0)
  })
})

describe('Hold Up and All-Out Attack', () => {
  it('knocking down every shadow enters Hold Up', () => {
    const r = scan(120, (seed) => {
      const s = battle(['cendrillon'], seed)
      return applyAction(s, { type: 'skill', skillId: 'eiha', targetUid: s.enemies[0].uid })
    }, (x) => x.state.phase === 'holdup')
    expect(kinds(r.events)).toContain('holdup')
    expect(r.state.enemies.every((e) => e.down)).toBe(true)
  })

  it('All-Out hits every living shadow, then enemies stand again if any survive', () => {
    const state = holdup(['slime', 'diego', 'jack-frost'], 9)
    const { state: next, events } = applyAction(state, { type: 'all-out' })
    expect(events.filter((e) => e.kind === 'damage')).toHaveLength(3)
    expect(next.stats.allOuts).toBe(1)
    expect(next.enemies.every((e) => !e.down)).toBe(true)
    expect(next.phase).toBe('enemy')
  })

  it('Spare lets the shadows get up with no damage', () => {
    const { state: next, events } = applyAction(holdup(['slime', 'diego'], 9), { type: 'spare' })
    expect(text(events)).toMatch(/scramble up/)
    expect(next.enemies.every((e) => e.hp === e.maxHp && !e.down)).toBe(true)
  })
})

describe('Negotiation', () => {
  const ask = (demand: 'money' | 'item' | 'recruit', setup: (s: BattleState) => void = () => {}) => (seed: number) => {
    const state = holdup(['slime', 'diego'], seed)
    setup(state)
    return applyAction(state, { type: 'negotiate', demand, targetUid: 'enemy-slime-0' })
  }

  it('money pays yen; item grants stock; recruit adds a card', () => {
    const money = scan(120, ask('money'), (r) => /hands over/.test(text(r.events)))
    expect(money.state.stats.yenEarned).toBeGreaterThan(0)
    expect(money.state.enemies[0].fled).toBe(true)
    const before = Object.values(holdup(['slime'], 1).items).reduce((a, b) => a + b, 0)
    const item = scan(120, ask('item'), (r) => /gives up/.test(text(r.events)))
    expect(Object.values(item.state.items).reduce((a, b) => a + b, 0)).toBe(before + 1)
    const recruit = scan(150, ask('recruit'), (r) => r.state.recruited.length > 0)
    expect(recruit.state.recruited[0].shadowId).toBe('slime')
  })

  it('recruiting the same shadow twice pays yen instead', () => {
    const r = scan(200, ask('recruit', (s) => { s.recruited.push({ shadowId: 'slime', shadowName: 'Slime', skillId: 'eiha', ownerDefId: 'joker' }) }), (x) => /already lent/.test(text(x.events)))
    expect(r.state.stats.yenEarned).toBeGreaterThan(0)
  })

  it('recruit without Joker teaches the skill to another party member', () => {
    const r = scan(200, ask('recruit', (s) => {
      s.party = s.party.filter((c) => c.defId !== 'joker')
      s.activeUid = s.party[0].uid
      s.queue = [s.party[0].uid]
    }), (x) => /becomes a Persona card/.test(text(x.events)))
    expect(r.state.party[0].bonusSkills).toHaveLength(1)
  })

  it('refusal angers irritable shadows and gives every shadow a free turn', () => {
    const r = scan(120, ask('recruit', (s) => { s.enemies[0].personality = 'irritable' }), (x) => /refuses/.test(text(x.events)))
    expect(r.state.enemies[0].buffs.atk.stage).toBe(1)
    expect(r.state.enemies.every((e) => !e.down)).toBe(true)
  })

  it('bosses, fled shadows and unknown targets cannot be negotiated with', () => {
    const boss = holdup(['satan'], 4)
    expect(applyAction(boss, { type: 'negotiate', demand: 'money', targetUid: boss.enemies[0].uid }).events).toHaveLength(0)
    const gone = holdup(['slime', 'diego'], 4)
    gone.enemies[0].fled = true
    expect(applyAction(gone, { type: 'negotiate', demand: 'money', targetUid: gone.enemies[0].uid }).events).toHaveLength(0)
    expect(applyAction(gone, { type: 'negotiate', demand: 'money', targetUid: 'nobody' }).events).toHaveLength(0)
  })
})

describe('Ailments', () => {
  const ailments = Object.keys(AILMENT_LABEL) as Ailment[]

  /** Ending the party turn ticks the afflicted enemy queued next. */
  function afflictedEnemy(kind: Ailment, seed: number): BattleState {
    const state = battle(['slime', 'diego'], seed)
    state.enemies[0].status = { kind, turns: 3 }
    return state
  }

  it('the data defines the twelve ailments covered below', () => {
    expect([...ailments].sort()).toEqual([
      'brainwash', 'burn', 'confuse', 'despair', 'dizzy', 'fear', 'forget', 'freeze', 'hunger', 'rage', 'shock', 'sleep',
    ])
  })

  it('burn: ticks damage on the afflicted unit’s turn but never kills', () => {
    const state = afflictedEnemy('burn', 5)
    state.enemies[0].hp = 3
    const { state: next, events } = applyAction(state, { type: 'guard' })
    expect(text(events)).toMatch(/burned/)
    expect(next.enemies[0].hp).toBe(1)
  })

  it.each(['shock', 'freeze'] as Ailment[])('%s: sometimes costs the turn, and counts down', (kind) => {
    const skipped = scan(80, (s) => applyAction(afflictedEnemy(kind, s), { type: 'guard' }), (r) => /can't move/.test(text(r.events)))
    expect(skipped.state.enemies[0].status?.turns).toBe(2)
  })

  it('dizzy: lowers the afflicted attacker’s accuracy', () => {
    let dizzy = 0
    let clear = 0
    for (let seed = 1; seed <= 200; seed++) {
      const a = battle(['slime'], seed)
      a.party[0].status = { kind: 'dizzy', turns: 3 }
      const b = battle(['slime'], seed)
      if (kinds(applyAction(a, atk(a)).events).includes('miss')) dizzy++
      if (kinds(applyAction(b, atk(b)).events).includes('miss')) clear++
    }
    expect(dizzy).toBeGreaterThan(clear)
  })

  it('sleep: skips turns, wakes on its own, and is cured by a hit', () => {
    const slept = scan(80, (s) => applyAction(afflictedEnemy('sleep', s), { type: 'guard' }), (r) => /fast asleep/.test(text(r.events)))
    expect(slept.state.enemies[0].status?.kind).toBe('sleep')
    const woke = scan(80, (s) => applyAction(afflictedEnemy('sleep', s), { type: 'guard' }), (r) => /wakes up/.test(text(r.events)))
    expect(woke.state.enemies[0].status).toBeUndefined()
    const hit = scan(60, (s) => { const st = afflictedEnemy('sleep', s); return applyAction(st, atk(st)) }, (r) => /wakes up/.test(text(r.events)))
    expect(hit.state.enemies[0].status).toBeUndefined()
  })

  it('confuse: wastes yen, dithers, or lashes out', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 200; seed++) {
      const state = battle(['slime', 'diego'], seed)
      state.phase = 'enemy'
      state.activeUid = state.enemies[0].uid
      state.queue = [state.enemies[0].uid, state.party[0].uid]
      state.queueIndex = 0
      state.enemies[0].status = { kind: 'confuse', turns: 3 }
      const t = text(performEnemyTurn(state).events)
      if (/throws ¥/.test(t)) seen.add('yen')
      else if (/does nothing/.test(t)) seen.add('idle')
      else if (/confused and attacks/.test(t)) seen.add('attack')
    }
    expect([...seen].sort()).toEqual(['attack', 'idle', 'yen'])
    const lost = scan(100, (s) => {
      const st = battle(['slime'], s)
      st.stats.yenEarned = 5000
      st.party[0].status = { kind: 'confuse', turns: 3 }
      return applyAction(st, atk(st))
    }, (r) => /throws away/.test(text(r.events)))
    expect(lost.state.stats.yenEarned).toBeLessThan(5000)
  })

  it('fear: can send a shadow running, or freeze it in place', () => {
    const fled = scan(100, (s) => applyAction(afflictedEnemy('fear', s), { type: 'guard' }), (r) => /flees in fear/.test(text(r.events)))
    expect(fled.state.enemies[0].fled).toBe(true)
    const frozen = scan(100, (s) => applyAction(afflictedEnemy('fear', s), { type: 'guard' }), (r) => /too afraid/.test(text(r.events)))
    expect(frozen.state.enemies[0].fled).not.toBe(true)
  })

  it('despair: drains SP each turn and claims the victim on the last one', () => {
    const state = afflictedEnemy('despair', 6)
    const before = state.enemies[0].sp
    const { state: next, events } = applyAction(state, { type: 'guard' })
    expect(text(events)).toMatch(/despair and loses/)
    expect(next.enemies[0].sp).toBeLessThan(before)
    const last = afflictedEnemy('despair', 6)
    last.enemies[0].status = { kind: 'despair', turns: 1 }
    expect(applyAction(last, { type: 'guard' }).state.enemies[0].hp).toBe(0)
  })

  it('rage: forces a basic attack', () => {
    const state = battle(['slime', 'diego'], 2)
    state.party[0].status = { kind: 'rage', turns: 3 }
    expect(text(applyAction(state, { type: 'guard' }).events)).toMatch(/enraged and lashes out/)
  })

  it('brainwash: can turn the unit on its own side', () => {
    const turned = scan(120, (s) => {
      const state = battle(['slime', 'diego'], s)
      state.party[0].status = { kind: 'brainwash', turns: 3 }
      return applyAction(state, atk(state))
    }, (r) => r.events.some((e) => /brainwashed/.test(e.text) && r.state.party.some((p) => p.uid === e.targetUid)))
    expect(kinds(turned.events)).toContain('status')
  })

  it.each([
    ['dormina', 'sleep'], ['pulina', 'confuse'], ['evil-touch', 'fear'], ['ghastly-wail', 'despair'],
    ['taunt', 'rage'], ['brain-jack', 'brainwash'], ['makajama', 'forget'], ['famish', 'hunger'],
  ] as [string, Ailment][])('%s can inflict %s on a shadow', (skillId, kind) => {
    const hit = scan(160, (s) => {
      const state = battle(['slime', 'diego'], s)
      state.party[0].skills.push(skillId)
      state.party[0].sp = 200
      state.party[0].stats.lu = 99
      return applyAction(state, { type: 'skill', skillId, targetUid: state.enemies[0].uid })
    }, (r) => r.state.enemies[0].status?.kind === kind)
    expect(hit.state.enemies[0].status?.turns).toBeGreaterThan(0)
  })

  it('elemental hits can leave burn, shock or freeze as a rider', () => {
    const got = new Set<string>()
    for (const skillId of ['agi', 'zio', 'bufu']) {
      for (let seed = 1; seed <= 200; seed++) {
        const state = battle(['diego'], seed)
        state.party[0].skills.push(skillId)
        state.party[0].sp = 200
        const r = applyAction(state, { type: 'skill', skillId, targetUid: state.enemies[0].uid })
        if (r.state.enemies[0].status) { got.add(r.state.enemies[0].status.kind); break }
      }
    }
    expect([...got].sort()).toEqual(['burn', 'freeze', 'shock'])
  })

  it('patra and amrita-drop cure ailments', () => {
    for (const skillId of ['patra', 'amrita-drop']) {
      const state = battle()
      state.party[0].skills.push(skillId)
      state.party[0].sp = 100
      state.party[1].status = { kind: 'burn', turns: 3 }
      expect(applyAction(state, { type: 'skill', skillId, targetUid: state.party[1].uid }).state.party[1].status).toBeUndefined()
    }
  })

  it('technical: a fitting hit on an ailmented target knocks it down', () => {
    const t = scan(80, (s) => {
      const state = battle(['diego', 'slime'], s)
      state.enemies[0].status = { kind: 'shock', turns: 3 }
      return applyAction(state, atk(state))
    }, (r) => kinds(r.events).includes('technical') || /TECHNICAL/.test(text(r.events)))
    expect(t.state.enemies[0].down).toBe(true)
  })
})

describe('Barriers', () => {
  it.each([
    ['tetrakarn', 'phys'], ['makarakarn', 'magic'],
  ] as ['tetrakarn' | 'makarakarn', 'phys' | 'magic'][])('%s raises a %s barrier that reflects one hit then falls', (skillId, kind) => {
    const cast = battle(['slime', 'diego'], 4)
    cast.party[0].skills.push(skillId)
    cast.party[0].sp = 100
    expect(applyAction(cast, { type: 'skill', skillId, targetUid: cast.party[1].uid }).state.party[1].barrier).toBe(kind)
    const reflected = scan(60, (s) => {
      const st = battle(['slime', 'diego'], s)
      st.enemies[0].barrier = kind
      const action: Action = kind === 'phys' ? atk(st) : { type: 'skill', skillId: 'eiha', targetUid: st.enemies[0].uid }
      return applyAction(st, action)
    }, (r) => kinds(r.events).includes('barrier'))
    expect(reflected.state.enemies[0].barrier).toBeUndefined()
    expect(reflected.state.enemies[0].hp).toBe(reflected.state.enemies[0].maxHp)
  })

  it('Almighty damage passes straight through a barrier', () => {
    const r = scan(60, (s) => {
      const st = battle(['fafnir', 'slime'], s)
      st.enemies[0].barrier = 'magic'
      st.party[0].skills.push('megidola')
      return applyAction(st, { type: 'skill', skillId: 'megidola', targetUid: st.enemies[0].uid })
    }, (x) => !kinds(x.events).includes('miss'))
    expect(r.state.enemies[0].barrier).toBe('magic')
    expect(r.state.enemies[0].hp).toBeLessThan(r.state.enemies[0].maxHp)
  })
})

describe('Instant kill', () => {
  it('can kill a weak target and can fail on another', () => {
    const killed = scan(150, (s) => {
      const st = battle(['cendrillon', 'slime'], s)
      st.party[0].skills.push('mudoon'); st.party[0].sp = 100
      return applyAction(st, { type: 'skill', skillId: 'mudoon', targetUid: st.enemies[0].uid })
    }, (r) => kinds(r.events).includes('instant'))
    expect(killed.state.enemies[0].hp).toBe(0)
    const failed = scan(150, (s) => {
      const st = battle(['slime', 'diego'], s)
      st.party[0].skills.push('mudo'); st.party[0].sp = 100
      return applyAction(st, { type: 'skill', skillId: 'mudo', targetUid: st.enemies[0].uid })
    }, (r) => /fails to claim/.test(text(r.events)))
    expect(failed.state.enemies[0].hp).toBeGreaterThan(0)
  })

  it('a repelling target can defeat the caster, or the caster shakes it off', () => {
    const cast = (skillId: string) => (s: number) => {
      const st = battle(['slime', 'diego'], s)
      st.enemies[0].affinities.curse = 'repel'
      st.party[0].skills.push(skillId); st.party[0].sp = 100
      return applyAction(st, { type: 'skill', skillId, targetUid: st.enemies[0].uid })
    }
    expect(scan(200, cast('mudoon'), (x) => /instantly defeated/.test(text(x.events))).state.party[0].hp).toBe(0)
    expect(scan(200, cast('mudo'), (x) => /shakes it off/.test(text(x.events))).state.party[0].hp).toBeGreaterThan(0)
  })

  it('immune targets are untouched, and bosses are far harder to kill', () => {
    const st = battle(['cendrillon'], 3)
    st.party[0].skills.push('hamaon')
    const r = applyAction(st, { type: 'skill', skillId: 'hamaon', targetUid: st.enemies[0].uid })
    expect(kinds(r.events)).toContain('null')
    expect(r.state.enemies[0].hp).toBe(r.state.enemies[0].maxHp)
    let kills = 0
    for (let seed = 1; seed <= 60; seed++) {
      const b = battle(['satan'], seed)
      b.party[0].skills.push('mudoon'); b.party[0].sp = 100
      if (applyAction(b, { type: 'skill', skillId: 'mudoon', targetUid: b.enemies[0].uid }).state.enemies[0].hp === 0) kills++
    }
    expect(kills).toBeLessThan(30)
  })

  it('area instant kill (Mamudo) rolls against every foe', () => {
    const r = scan(200, (s) => {
      const st = battle(['slime', 'diego', 'jack-frost'], s)
      st.party[0].skills.push('mamudo'); st.party[0].sp = 100
      return applyAction(st, { type: 'skill', skillId: 'mamudo' })
    }, (x) => x.state.enemies.filter((e) => e.hp === 0).length >= 2)
    expect(r.state.enemies.filter((e) => e.hp === 0).length).toBeGreaterThanOrEqual(2)
  })
})

describe('Support skills', () => {
  it('Recarm revives a fallen ally at half HP and ignores living ones', () => {
    const state = battle()
    state.party[0].skills.push('recarm'); state.party[0].sp = 100
    state.party[1].hp = 0
    expect(applyAction(state, { type: 'skill', skillId: 'recarm', targetUid: state.party[1].uid }).state.party[1].hp).toBe(Math.round(state.party[1].maxHp / 2))
    expect(applyAction(state, { type: 'skill', skillId: 'recarm', targetUid: state.party[2].uid }).state.party[2].hp).toBe(state.party[2].hp)
  })

  it('Dekaja strips boosts and Dekunda clears drops', () => {
    const state = battle()
    state.party[0].skills.push('dekaja', 'dekunda'); state.party[0].sp = 100
    state.enemies[0].buffs.atk = { stage: 1, turns: 3 }
    state.party[1].buffs.def = { stage: -1, turns: 3 }
    expect(applyAction(state, { type: 'skill', skillId: 'dekaja', targetUid: state.enemies[0].uid }).state.enemies[0].buffs.atk.stage).toBe(0)
    expect(applyAction(state, { type: 'skill', skillId: 'dekunda', targetUid: state.party[1].uid }).state.party[1].buffs.def.stage).toBe(0)
  })
})

describe('Boss AI, create options and serialisation', () => {
  it('Satanael fires Megidolaon after charging, and can choose to concentrate', () => {
    const state = createBattle({ partyIds: party, enemyIds: ['satanael'], seed: 11 })
    state.enemies[0].chargingBossAttack = true
    expect(chooseEnemyAction(state, state.enemies[0])).toEqual({ type: 'skill', skillId: 'megidolaon' })
    const saw = scan(80, (seed) => {
      const s = createBattle({ partyIds: party, enemyIds: ['satanael'], seed })
      s.round = 3
      return chooseEnemyAction(s, s.enemies[0])
    }, (a) => a.type === 'skill' && a.skillId === 'concentrate')
    expect(saw.type).toBe('skill')
  })

  it('every shadow takes an enemy turn on every difficulty without error', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      for (const id of SHADOW_IDS) {
        let state = createBattle({ partyIds: party, enemyIds: [id], seed: 9, difficulty })
        for (let i = 0; i < 5 && state.phase === 'enemy'; i++) state = performEnemyTurn(state).state
        expect(['player', 'enemy', 'won', 'lost']).toContain(state.phase)
      }
    }
  })

  it('performEnemyTurn is a no-op outside the enemy phase', () => {
    expect(performEnemyTurn(battle()).events).toHaveLength(0)
  })

  it('carry-over HP/SP is clamped and a custom id is honoured', () => {
    const state = createBattle({ partyIds: party, enemyIds: ['slime'], seed: 1, id: 'custom', carry: { joker: { hp: 99999, sp: -5 }, skull: { hp: 7, sp: 3 } } })
    expect(state.battleId).toBe('custom')
    expect(state.party[0].hp).toBe(state.party[0].maxHp)
    expect(state.party[0].sp).toBe(0)
    expect(state.party[1].hp).toBe(7)
  })

  it('recruited cards are replayed onto a fresh battle', () => {
    const state = createBattle({
      partyIds: party, enemyIds: ['slime'], seed: 1,
      recruited: [{ shadowId: 'jack-frost', shadowName: 'Jack Frost', skillId: 'bufu', ownerDefId: 'joker' }, { shadowId: 'slime', shadowName: 'Slime', skillId: 'eiha', ownerDefId: 'skull' }],
    })
    expect(state.recruited).toHaveLength(2)
    expect(state.party[0].personaStock?.some((p) => p.id === 'jack-frost')).toBe(true)
  })

  it('randomEnemyTeam is a pure function of its seed', () => {
    expect(randomEnemyTeam(5, 4, SHADOW_IDS)).toEqual(randomEnemyTeam(5, 4, SHADOW_IDS))
    expect(randomEnemyTeam(5, 4, SHADOW_IDS)).toHaveLength(4)
  })

  it('deserialize rejects non-objects, wrong schema versions and missing fields', () => {
    const base = createBattle({ partyIds: party, enemyIds: ['slime'], seed: 3 })
    expect(() => deserialize('[]')).toThrow(/not an object/)
    expect(() => deserialize('null')).toThrow(/not an object/)
    expect(() => deserialize(JSON.stringify({ ...base, schemaVersion: SCHEMA_VERSION + 1 }))).toThrow(/schemaVersion/)
    expect(() => deserialize(JSON.stringify({ schemaVersion: SCHEMA_VERSION }))).toThrow(/missing required/)
  })

  it('the state hash changes when anything changes', () => {
    const a = createBattle({ partyIds: party, enemyIds: ['slime'], seed: 3 })
    const b = structuredClone(a)
    b.party[0].hp -= 1
    expect(hashState(a)).not.toBe(hashState(b))
    expect(serialize(a)).toBe(serialize(deserialize(serialize(a))))
  })
})
