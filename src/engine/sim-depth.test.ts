import { describe, expect, it } from 'vitest'
import { EXAMPLE_BOSSES, ITEM_BY_ID } from '../game/data'
import { BOSS_SCRIPTS } from '../game/ai-data'
import { TALK_PROMPTS, REACTION_BRANCHES } from '../game/talk'
import { MAX_PERSONA_SKILLS, xpToNext } from '../game/growth'
import { validateContent } from '../game/validate'
import {
  applyAction, awardBattleXp, battleXpFor, buyItem, compareGear, createBattle, defaultWallet, equipItem, hashState,
  moodOf, negotiationChance, negotiationTables, normalizeWallet, performEnemyTurn, sellItem, shopStock, unequipItem,
  xpToNext as engineXpToNext,
} from './index'
import type { BattleEvent, BattleState } from './types'

const party = ['joker', 'skull', 'panther', 'mona']

function battle(enemyIds: string[], seed = 7, extra: Partial<Parameters<typeof createBattle>[0]> = {}): BattleState {
  const state = createBattle({ partyIds: party, enemyIds, seed, ...extra })
  state.activeUid = state.party[0].uid
  state.phase = 'player'
  state.queue = [state.party[0].uid, ...state.enemies.map((e) => e.uid)]
  state.queueIndex = 0
  return state
}

describe('content validation', () => {
  it('accepts the shipped tables', () => {
    expect(validateContent()).toEqual([])
  })
  it('ships two data-only example bosses with scripts', () => {
    expect(EXAMPLE_BOSSES.map((unit) => unit.id).sort()).toEqual(['gilded-automaton', 'pale-oracle'])
    expect(BOSS_SCRIPTS['gilded-automaton'].summons.length).toBeGreaterThan(0)
    expect(BOSS_SCRIPTS['pale-oracle'].weaknessRotation?.length).toBeGreaterThan(0)
  })
  it('gives every personality four talk answers and four reaction branches', () => {
    for (const personality of ['timid', 'gloomy', 'upbeat', 'irritable'] as const) {
      expect(TALK_PROMPTS[personality].answers).toHaveLength(4)
      expect(Object.keys(REACTION_BRANCHES[personality])).toHaveLength(4)
    }
  })
})

describe('enemy AI and bosses', () => {
  it('keeps Satan’s rotating weakness and Satanael summons from data', () => {
    const satan = createBattle({ partyIds: party, enemyIds: ['satan'], seed: 31 })
    expect(satan.bossWeakness).toBe('fire')
    satan.queue = [satan.party[0].uid]
    satan.queueIndex = 0
    satan.activeUid = satan.party[0].uid
    satan.phase = 'player'
    const next = applyAction(satan, { type: 'guard' }).state
    expect(next.round).toBe(2)
    expect(next.bossWeakness).toBe('ice')

    const satanael = battle(['satanael'], 4)
    satanael.enemies[0].hp = 900
    const hit = applyAction(satanael, { type: 'skill', skillId: 'kouha', targetUid: satanael.enemies[0].uid })
    if (!hit.events.some((e) => e.kind === 'miss')) {
      expect(hit.events.some((e) => e.kind === 'summon')).toBe(true)
    }
  })

  it('plays the gilded automaton telegraph as an event the UI can render', () => {
    const state = createBattle({ partyIds: party, enemyIds: ['gilded-automaton'], seed: 2 })
    expect(state.enemies[0].boss).toBe(true)
    state.phase = 'enemy'
    state.round = 2
    state.queue = [state.enemies[0].uid]
    state.queueIndex = 0
    state.activeUid = state.enemies[0].uid
    state.enemies[0].chargingBossAttack = false
    state.enemies[0].sp = state.enemies[0].maxSp
    let found = false
    for (let seed = 0; seed < 40; seed++) {
      const attempt = structuredClone(state)
      attempt.rngState = seed >>> 0
      const turn = performEnemyTurn(attempt)
      if (turn.events.some((e) => e.kind === 'telegraph')) {
        expect(turn.events[0]?.text).toMatch(/automaton/)
        found = true
        break
      }
    }
    expect(found).toBe(true)
  })

  it('is deterministic for the same seed', () => {
    const a = createBattle({ partyIds: party, enemyIds: ['gilded-automaton', 'pale-oracle'], seed: 99 })
    const b = createBattle({ partyIds: party, enemyIds: ['gilded-automaton', 'pale-oracle'], seed: 99 })
    expect(hashState(a)).toBe(hashState(b))
  })
})

describe('items and equipment', () => {
  it('equipping and unequipping changes stats and passives', () => {
    const wallet = defaultWallet()
    wallet.yen = 20000
    const bought = buyItem(wallet, 'spell-ring', 2)
    expect(bought.items['spell-ring']).toBe(1)
    const worn = equipItem(bought, 'joker', 'spell-ring')
    expect(worn.loadouts.joker.accessory).toBe('spell-ring')
    expect(worn.items['spell-ring']).toBe(0)
    const withGear = createBattle({ partyIds: party, enemyIds: ['slime'], seed: 1, loadouts: worn.loadouts })
    const bare = createBattle({ partyIds: party, enemyIds: ['slime'], seed: 1 })
    expect(withGear.party[0].passives).toContain('spell-master')
    expect(withGear.party[0].stats.ma).toBeGreaterThan(bare.party[0].stats.ma)
    const off = unequipItem(worn, 'joker', 'accessory')
    expect(off.loadouts.joker.accessory).toBeUndefined()
    expect(off.items['spell-ring']).toBe(1)
    const deltas = compareGear(undefined, 'rebel-knife')
    expect(deltas.some((row) => row.stat === 'st' && row.delta === 4)).toBe(true)
  })

  it('migrates a wallet-only payload into loadouts', () => {
    const wallet = normalizeWallet({ yen: 8800, items: { medicine: 7 } })
    expect(wallet.loadouts).toEqual({})
    expect(wallet.items.medicine).toBe(7)
    expect(wallet.items['ammo-clip']).toBeGreaterThanOrEqual(0)
  })

  it('sells stock and reloads ammo in battle', () => {
    const wallet = defaultWallet()
    wallet.items.medicine = 2
    const sold = sellItem(wallet, 'medicine')
    expect(sold.items.medicine).toBe(1)
    expect(sold.yen).toBeGreaterThan(wallet.yen)
    const state = battle(['slime'])
    state.items['ammo-clip'] = 1
    const before = state.party[0].ammo
    state.party[0].ammo = Math.max(0, before - 3)
    const next = applyAction(state, { type: 'item', itemId: 'ammo-clip', targetUid: state.party[0].uid })
    expect(next.state.party[0].ammo).toBeGreaterThan(state.party[0].ammo)
    expect(ITEM_BY_ID['ammo-clip'].category).toBe('ammo')
  })
})

describe('Hold Up depth', () => {
  it('exposes outcome tables to tests and the sim', () => {
    const tables = negotiationTables()
    expect(tables.base.timid.money).toBeGreaterThan(tables.base.irritable.money)
    expect(tables.prompts.upbeat.answers).toHaveLength(4)
  })

  it('talk answers shift mood, and recruitment writes a compendium entry', () => {
    const state = battle(['slime', 'diego'], 3)
    state.phase = 'holdup'
    state.enemies.forEach((enemy) => { enemy.down = true })
    const asked = applyAction(state, { type: 'negotiate', demand: 'talk', targetUid: state.enemies[0].uid })
    expect(asked.state.pendingTalkUid).toBe(state.enemies[0].uid)
    const answered = applyAction(asked.state, { type: 'negotiate', demand: 'talk', targetUid: state.enemies[0].uid, answerId: 'gentle' })
    expect(answered.state.moods[state.enemies[0].uid]).toBe('afraid')
    for (let seed = 1; seed < 80; seed++) {
      const hold = battle(['celestine'], seed)
      hold.phase = 'holdup'
      hold.enemies.forEach((enemy) => { enemy.down = true })
      const result = applyAction(hold, { type: 'negotiate', demand: 'recruit', targetUid: hold.enemies[0].uid })
      if (!result.events.some((e) => e.text.includes('Persona stock'))) continue
      expect(result.state.compendium).toContain('celestine')
      return
    }
    throw new Error('recruit never succeeded')
  })

  it('remembers successful demands so the same shadow is harder to farm', () => {
    const state = battle(['slime'], 1)
    state.negotiationHistory.slime = { attempts: 4, successes: 3 }
    expect(negotiationChance(state, state.enemies[0], 'money')).toBeLessThan(negotiationChance(battle(['slime'], 1), battle(['slime'], 1).enemies[0], 'money'))
  })
})

describe('Persona XP and skill learning', () => {
  it('awards deterministic XP on victory under the same seed', () => {
    const play = (seed: number) => {
      const state = battle(['slime'], seed)
      state.enemies[0].hp = 1
      return applyAction(state, { type: 'attack', targetUid: state.enemies[0].uid })
    }
    const a = play(11)
    const b = play(11)
    if (a.state.phase === 'won') {
      expect(a.state.thiefXp.joker.xp).toBe(b.state.thiefXp.joker.xp)
      expect(a.state.thiefXp.joker.level).toBe(b.state.thiefXp.joker.level)
    }
    expect(xpToNext(1)).toBeGreaterThan(0)
  })

  it('offers replace and skip when a skill would overflow', () => {
    const full = Array.from({ length: MAX_PERSONA_SKILLS }, (_, i) => (i === 0 ? 'eiha' : 'cleave'))
    const state = battle(['slime'], 1, { personaXp: { arsene: { id: 'arsene', level: 1, xp: 0, skills: [...full] } } })
    state.pendingLearn = { ownerUid: state.party[0].uid, personaId: 'arsene', skillId: 'eigaon', skillName: 'Eigaon' }
    const skipped = applyAction(state, { type: 'learn-skill' })
    expect(skipped.state.pendingLearn).toBeUndefined()
    expect(skipped.state.personaXp.arsene.skills).not.toContain('eigaon')
    const replaced = applyAction(state, { type: 'learn-skill', forgetSkillId: 'cleave' })
    expect(replaced.state.personaXp.arsene.skills).toContain('eigaon')
    expect(replaced.state.personaXp.arsene.skills.filter((id) => id === 'cleave').length).toBeLessThan(MAX_PERSONA_SKILLS)
    const room = battle(['slime'], 1, { personaXp: { arsene: { id: 'arsene', level: 1, xp: 0, skills: ['eiha'] } } })
    room.pendingLearn = { ownerUid: room.party[0].uid, personaId: 'arsene', skillId: 'eigaon', skillName: 'Eigaon' }
    const learned = applyAction(room, { type: 'learn-skill' })
    expect(learned.state.personaXp.arsene.skills).toContain('eigaon')
  })

  it('carries XP into a new battle and awards it in boss mode', () => {
    const first = battle(['slime'], 8)
    first.enemies[0].hp = 1
    const won = applyAction(first, { type: 'attack', targetUid: first.enemies[0].uid }).state
    const carried = createBattle({
      partyIds: party, enemyIds: ['satan'], seed: 2,
      thiefXp: won.thiefXp, personaXp: won.personaXp, compendium: won.compendium,
    })
    expect(carried.thiefXp.joker.xp).toBe(won.thiefXp.joker.xp)
    const boss = battle(['satan'], 5)
    boss.enemies[0].hp = 1
    const bossWin = applyAction(boss, { type: 'attack', targetUid: boss.enemies[0].uid })
    if (bossWin.state.phase === 'won') expect(bossWin.state.thiefXp.joker.xp).toBeGreaterThan(0)
  })

  it('levels up under the same seed and awards more XP on bosses', () => {
    expect(battleXpFor(6, true, 'hard')).toBeGreaterThan(battleXpFor(1, false, 'easy'))
    expect(engineXpToNext(2)).toBe(xpToNext(2))
    const state = battle(['slime'], 4)
    state.phase = 'won'
    state.xpAwarded = false
    state.thiefXp.joker = { id: 'joker', level: 1, xp: 0 }
    state.personaXp.arsene = { id: 'arsene', level: 1, xp: 0, skills: ['eiha', 'cleave'] }
    const events: BattleEvent[] = []
    awardBattleXp(state, events)
    expect(state.xpAwarded).toBe(true)
    awardBattleXp(state, events)
    expect(state.thiefXp.joker.xp).toBeGreaterThanOrEqual(0)
    const stacked = battle(['slime'], 4)
    stacked.phase = 'won'
    stacked.xpAwarded = false
    stacked.thiefXp.joker = { id: 'joker', level: 1, xp: 10_000 }
    stacked.personaXp.arsene = { id: 'arsene', level: 1, xp: 10_000, skills: ['eiha'] }
    const more: BattleEvent[] = []
    awardBattleXp(stacked, more)
    expect(stacked.thiefXp.joker.level).toBeGreaterThan(1)
    expect(more.some((e) => e.kind === 'level-up')).toBe(true)
  })
})

describe('wallet and negotiation edges', () => {
  it('covers shop stock, buy/equip refusals and loadout normalisation', () => {
    expect(shopStock(1).some((item) => item.id === 'riot-handgun')).toBe(false)
    expect(shopStock(3).some((item) => item.id === 'riot-handgun')).toBe(true)
    const wallet = defaultWallet()
    wallet.yen = 10
    expect(buyItem(wallet, 'spell-ring', 2)).toEqual(wallet)
    expect(buyItem(wallet, 'nope')).toEqual(wallet)
    expect(buyItem({ ...wallet, yen: 99999 }, 'spell-ring', 1).items['spell-ring'] ?? 0).toBe(0)
    const rich = { ...defaultWallet(), yen: 99999, items: { ...defaultWallet().items, medicine: 12 } }
    expect(buyItem(rich, 'medicine').items.medicine).toBe(12)
    expect(equipItem(wallet, 'joker', 'medicine')).toEqual(wallet)
    expect(unequipItem(wallet, 'joker', 'melee')).toEqual(wallet)
    const parsed = normalizeWallet({
      yen: 40,
      items: { medicine: 2 },
      loadouts: { joker: { melee: 'rebel-knife', gun: 'nope', armour: 3 }, skip: 'x' },
    })
    expect(parsed.loadouts.joker.melee).toBe('rebel-knife')
    expect(parsed.loadouts.joker.gun).toBeUndefined()
    expect(sellItem(wallet, 'missing')).toEqual(wallet)
    const coat = compareGear('school-blazer', 'metaverse-coat')
    expect(coat.some((row) => row.stat === 'hp')).toBe(true)
    expect(compareGear('starter-pistol', 'riot-handgun').some((row) => row.stat === 'ammo' || row.stat === 'gunPower')).toBe(true)
    expect(compareGear('lucky-charm', 'unknown-id')).toEqual([])
    const geared = createBattle({
      partyIds: party, enemyIds: ['slime'], seed: 1,
      loadouts: { joker: { melee: 'heavy-pipe', gun: 'starter-pistol', armour: 'school-blazer', accessory: 'lucky-charm' } },
    })
    expect(geared.party[0].maxHp).toBeGreaterThan(createBattle({ partyIds: party, enemyIds: ['slime'], seed: 1 }).party[0].maxHp)
    expect(geared.party[0].maxAmmo).toBeGreaterThan(0)
    expect(geared.party[0].stats.lu).toBeGreaterThan(1)
  })

  it('covers mood, talk chance, boss refusal and group yen', () => {
    const state = battle(['slime'], 1)
    expect(negotiationChance(state, state.enemies[0], 'talk')).toBe(1)
    state.enemies[0].boss = true
    expect(negotiationChance(state, state.enemies[0], 'money')).toBe(0)
    state.enemies[0].boss = false
    state.enemies[0].status = { kind: 'fear', turns: 2 }
    expect(moodOf(state, state.enemies[0])).toBe('afraid')
    state.enemies[0].status = { kind: 'rage', turns: 2 }
    expect(moodOf(state, state.enemies[0])).toBe('angry')
    state.difficulty = 'hard'
    state.negotiationHistory.slime = { attempts: 3, successes: 0 }
    expect(negotiationChance(state, state.enemies[0], 'item')).toBeGreaterThan(0)
    const pale = battle(['pale-oracle'], 2)
    pale.queue = [pale.party[0].uid]
    pale.queueIndex = 0
    pale.activeUid = pale.party[0].uid
    pale.phase = 'player'
    const rotated = applyAction(pale, { type: 'guard' }).state
    expect(rotated.bossWeakness).not.toBe(pale.bossWeakness)
  })
})
