import { describe, expect, it } from 'vitest'
import { createBattle, normalizeWallet } from '../engine'
import { SHADOW_BY_ID } from '../game/data'
import { defaultAudioSettings } from '../lib/audioSettings'
import { emptyBestiary } from '../lib/bestiary'
import { TUTORIAL_ENEMIES, TUTORIAL_SEED } from '../lib/codex'
import { defaultPrefs } from '../lib/prefs'
import { defaultSettings } from '../lib/save'
import { initialAuto, initialSession, sessionReducer, type SessionState } from './sessionReducer'
import { animFromEvents, bannerFromEvents, popupsFromEvents, sfxForEvents } from './battleFx'
import type { BattleEvent } from '../engine'

function session(partial: Partial<SessionState> = {}): SessionState {
  return {
    profile: initialSession().profile, achievementNotices: [],
    screen: 'home',
    shopReturn: 'home',
    mode: 'quick',
    difficulty: 'normal',
    team: ['joker', 'skull', 'panther', 'mona'],
    teamPresets: [],
    battle: null,
    wave: 1,
    menu: 'skills',
    pending: { action: 'attack', side: 'enemy' },
    confirm: null,
    lastByActor: {},
    muted: false,
    musicOn: false,
    telemetryOptIn: false,
    bossId: 'satan',
    theme: 'persona-5',
    wallet: normalizeWallet({ yen: 5000, items: { medicine: 1 } }),
    personaXp: {},
    thiefXp: {},
    compendium: [],
    seenPersonas: [],
    recruited: [],
    negotiateTargetUid: null,
    shareNote: '',
    inspectUid: 'x',
    speeds: { quick: '1x', waves: '1x', boss: '1x', palace: '1x', mementos: '1x', challenge: '1x' },
    record: null,
    auto: initialAuto(),
    prefs: defaultPrefs(),
    bestiary: emptyBestiary(),
    tutorialActive: false,
    activeTip: null,
    ...partial,
  }
}

describe('session reducer', () => {
  it('recalls only owned entries when there is room and enough yen', () => {
    const owned = session({ compendium: ['slime'] })
    const recalled = sessionReducer(owned, { type: 'recall-persona', shadowId: 'slime' }).state
    expect(recalled.recruited.map((card) => card.shadowId)).toEqual(['slime'])
    expect(recalled.wallet.yen).toBe(3800)
    expect(sessionReducer(recalled, { type: 'recall-persona', shadowId: 'slime' }).state).toBe(recalled)
    expect(sessionReducer(owned, { type: 'recall-persona', shadowId: 'jack-frost' }).state).toBe(owned)
    expect(sessionReducer(session({ ...owned, wallet: normalizeWallet({ yen: 0 }) }), { type: 'recall-persona', shadowId: 'slime' }).state.wallet.yen).toBe(0)
  })
  it('counts Arsene towards the eight-slot limit, not cards lent to other thieves', () => {
    const ids = ['slime', 'jack-frost', 'mothman', 'diego', 'black-frost', 'lucy', 'cendrillon']
    const recruited = ids.map((id) => ({ shadowId: id, shadowName: SHADOW_BY_ID[id].name, skillId: SHADOW_BY_ID[id].skills[0], ownerDefId: 'joker' }))
    const full = session({ compendium: ['quetzalcoatl'], recruited, wallet: normalizeWallet({ yen: 99999 }) })
    expect(sessionReducer(full, { type: 'recall-persona', shadowId: 'quetzalcoatl' }).state).toBe(full)
    const withLentCard = session({ ...full, recruited: recruited.map((card, index) => index === 0 ? { ...card, ownerDefId: 'skull' } : card) })
    const recalled = sessionReducer(withLentCard, { type: 'recall-persona', shadowId: 'quetzalcoatl' }).state
    expect(recalled.recruited.filter((card) => card.ownerDefId === 'joker')).toHaveLength(7)
    expect(recalled.recruited.find((card) => card.shadowId === 'slime')?.ownerDefId).toBe('skull')
  })
  it('records encountered Persona species and carries recalled stock into battle', () => {
    const owned = session({ compendium: ['slime'], seenPersonas: [] })
    const recalled = sessionReducer(owned, { type: 'recall-persona', shadowId: 'slime' }).state
    const started = sessionReducer(recalled, { type: 'start-battle', seed: 42, mode: 'quick', wave: 1 }).state
    expect(started.battle?.party[0].personaStock?.some((persona) => persona.id === 'slime')).toBe(true)
    expect(started.seenPersonas).toContain(started.battle?.enemies[0].defId)
  })
  it('fuses only from the Velvet Room and persists the preview skill list into the next fight', () => {
    const ids = ['slime', 'jack-frost']
    const recruited = ids.map((id) => ({ shadowId: id, shadowName: SHADOW_BY_ID[id].name, skillId: SHADOW_BY_ID[id].skills[0], ownerDefId: 'joker' }))
    const state = session({ screen: 'compendium', recruited, compendium: ids, thiefXp: { joker: { id: 'joker', level: 99, xp: 0 } } })
    const action = { type: 'fuse-personas' as const, request: { first: 'slime', second: 'jack-frost', inherit: [] } }
    expect(sessionReducer({ ...state, screen: 'battle' }, action).state.recruited).toEqual(recruited)
    const fused = sessionReducer(state, action).state
    expect(fused.recruited.map((card) => card.shadowId)).toEqual(['black-frost'])
    const started = sessionReducer(fused, { type: 'start-battle', seed: 42, mode: 'quick', wave: 1 }).state
    expect(started.battle?.party.find((member) => member.defId === 'joker')?.personaStock?.find((persona) => persona.id === 'black-frost')?.skills).toEqual(fused.personaXp['black-frost'].skills)
    const retired = sessionReducer(fused, { type: 'retire-persona', id: 'black-frost' }).state
    expect(retired.recruited).toHaveLength(0)
    expect(retired.compendium).toContain('black-frost')
  })
  it('caps the party at four thieves', () => {
    const full = session()
    expect(sessionReducer(full, { type: 'toggle-team', id: 'fox' }).state.team).toEqual(full.team)
    const dropped = sessionReducer(full, { type: 'toggle-team', id: 'mona' }).state
    expect(dropped.team).not.toContain('mona')
    expect(sessionReducer(dropped, { type: 'toggle-team', id: 'fox' }).state.team).toContain('fox')
  })

  it('hydrates wallet, party and settings without touching the screen', () => {
    const next = sessionReducer(session({ screen: 'battle' }), {
      type: 'hydrate',
      progress: {
        wallet: normalizeWallet({ yen: 8800, items: { medicine: 7 } }),
        team: ['joker', 'skull', 'panther', 'fox'],
        mode: 'waves',
        difficulty: 'hard',
        bossId: 'satanael',
        wave: 3,
        personaXp: {},
        thiefXp: {},
        compendium: [],
        teamPresets: [],
        seenPersonas: [],
        recruited: [],
      },
      settings: { ...defaultSettings(), theme: 'persona-4', muted: true, musicOn: true, audio: defaultAudioSettings(), telemetryOptIn: true },
    }).state
    expect(next.screen).toBe('battle')
    expect(next.wallet.yen).toBe(8800)
    expect(next.team).toContain('fox')
    expect(next.mode).toBe('waves')
    expect(next.wave).toBe(3)
    expect(next.theme).toBe('persona-4')
    expect(next.muted).toBe(true)
    expect(next.telemetryOptIn).toBe(true)
  })

  it('buys an item only when the wallet can pay', () => {
    const bought = sessionReducer(session(), { type: 'buy', itemId: 'medicine' }).state.wallet
    expect(bought.yen).toBe(4300)
    expect(bought.items.medicine).toBe(2)
    const broke = sessionReducer(session({ wallet: normalizeWallet({ yen: 0 }) }), { type: 'buy', itemId: 'medicine' }).state.wallet
    expect(broke.yen).toBe(0)
  })

  it('starts a preview battle and clears targeting', () => {
    const next = sessionReducer(session(), { type: 'start-battle', seed: 42, mode: 'boss', wave: 1, preview: true }).state
    expect(next.screen).toBe('preview')
    expect(next.menu).toBe('main')
    expect(next.pending).toBeNull()
    expect(next.inspectUid).toBeNull()
    expect(next.battle?.enemies.map((enemy) => enemy.defId)).toEqual(['satan'])
    expect(next.battle?.party).toHaveLength(4)
  })

  it('applies an action, returns engine events, and resets the command menu', () => {
    const battle = createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime'], seed: 42 })
    const result = sessionReducer(session({ battle, screen: 'battle' }), { type: 'apply', action: { type: 'guard' } })
    expect(result.state.menu).toBe('main')
    expect(result.state.pending).toBeNull()
    expect(result.state.battle).not.toBe(battle)
    expect(result.events.length).toBeGreaterThan(0)
  })

  it('ignores an enemy step during the player phase', () => {
    const battle = createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime'], seed: 42 })
    const result = sessionReducer(session({ battle }), { type: 'enemy-turn' })
    expect(result.state.battle).toBe(battle)
    expect(result.events).toEqual([])
  })

  it('starts the seeded perf battle muted on the default party', () => {
    const next = sessionReducer(session({ muted: false, screen: 'home' }), {
      type: 'start-seeded', seed: 42, partyIds: ['joker', 'skull', 'panther', 'mona'],
    }).state
    const again = sessionReducer(session({ muted: false, screen: 'home' }), {
      type: 'start-seeded', seed: 42, partyIds: ['joker', 'skull', 'panther', 'mona'],
    }).state
    expect(next.screen).toBe('battle')
    expect(next.mode).toBe('quick')
    expect(next.muted).toBe(true)
    expect(next.battle?.enemies.map((enemy) => enemy.defId)).toEqual(again.battle?.enemies.map((enemy) => enemy.defId))
  })

  it('credits yen without replacing the battle', () => {
    const before = session()
    const next = sessionReducer(before, { type: 'credit-yen', delta: 120 }).state
    expect(next.wallet.yen).toBe(before.wallet.yen + 120)
    expect(next.battle).toBeNull()
  })
})

describe('battle fx bookkeeping', () => {
  const events: BattleEvent[] = [
    { kind: 'weak', text: 'weak', actorUid: 'a', targetUid: 'b', amount: 40, element: 'fire', skillId: 'agi' },
    { kind: 'one-more', text: 'one more', actorUid: 'a' },
  ]

  it('maps damage popups, the lunge and the banner', () => {
    let key = 0
    const popups = popupsFromEvents(events, () => ++key)
    expect(popups.b.label).toBe('WEAK 40')
    const anim = animFromEvents(events, () => 7)
    expect(anim).toMatchObject({ actorUid: 'a', targetUids: ['b'], element: 'fire', kind: 'skill', impact: 'weak', key: 7 })
    expect(bannerFromEvents(events)).toBe('ONE MORE!')
    expect(sfxForEvents(events)).toBe('weak')
  })

  it('prefers a win sting over a hit', () => {
    expect(sfxForEvents([{ kind: 'damage', text: 'hit', amount: 1 }, { kind: 'win', text: 'win' }])).toBe('win')
  })
})

describe('initial session', () => {
  it('builds a home session when storage is unavailable', () => {
    const state = initialSession()
    expect(state.screen).toBe('home')
    expect(state.team).toHaveLength(4)
    expect(state.wallet.yen).toBeGreaterThan(0)
  })
})

describe('battle speed', () => {
  it('sets speed for the current mode only', () => {
    const next = sessionReducer(session({ mode: 'boss' }), { type: 'set-speed', speed: '4x' }).state
    expect(next.speeds).toEqual({ quick: '1x', waves: '1x', boss: '4x', palace: '1x', mementos: '1x', challenge: '1x' })
    const other = sessionReducer(next, { type: 'set-speed', speed: 'instant', mode: 'waves' }).state
    expect(other.speeds).toEqual({ quick: '1x', waves: 'instant', boss: '4x', palace: '1x', mementos: '1x', challenge: '1x' })
  })

  it('keeps the same state object when the speed does not change', () => {
    const before = session()
    expect(sessionReducer(before, { type: 'set-speed', speed: '1x' }).state).toBe(before)
  })

  it('never changes engine outcomes', () => {
    const start = createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime', 'jack-frost'], seed: 7, id: 'fixed' })
    const run = (speed: '1x' | 'instant') => {
      let state = session({ battle: start, screen: 'battle', speeds: { quick: speed, waves: '1x', boss: '1x', palace: '1x', mementos: '1x', challenge: '1x' } })
      const events: BattleEvent[] = []
      for (let i = 0; i < 12 && state.battle && !['won', 'lost'].includes(state.battle.phase); i++) {
        const battle = state.battle
        const step = battle.phase === 'enemy'
          ? sessionReducer(state, { type: 'enemy-turn' })
          : sessionReducer(state, { type: 'apply', action: { type: 'attack', targetUid: battle.enemies.find((e) => e.hp > 0)!.uid } })
        state = step.state
        events.push(...step.events)
      }
      return { battle: state.battle, events }
    }
    const slow = run('1x')
    const instant = run('instant')
    expect(instant.battle).toEqual(slow.battle)
    expect(instant.events).toEqual(slow.events)
    expect(slow.events.length).toBeGreaterThan(0)
  })
})

describe('structured log record', () => {
  it('starts a record with the setup and records each step', () => {
    const started = sessionReducer(session(), { type: 'start-battle', seed: 42, mode: 'quick', wave: 1 }).state
    expect(started.record?.setup).toMatchObject({ seed: 42, partyIds: started.team, difficulty: 'normal' })
    expect(started.record?.steps).toEqual([])
    expect(started.record?.entries.map((e) => e.text)).toEqual(started.battle?.log)
    const target = started.battle!.enemies[0].uid
    const step = sessionReducer(started, { type: 'apply', action: { type: 'attack', targetUid: target } })
    expect(step.state.record?.steps).toEqual([{ kind: 'action', action: { type: 'attack', targetUid: target } }])
    expect(step.state.record!.entries).toHaveLength(started.record!.entries.length + step.events.length)
  })
})

describe('auto-battle in the session', () => {
  const started = () => sessionReducer(session(), { type: 'start-battle', seed: 11, mode: 'quick', wave: 1 }).state
  const onBattle = () => ({ ...started(), screen: 'battle' as const })

  it('starts, plays a party move per step, and can be interrupted at once', () => {
    const state = onBattle()
    const on = sessionReducer(state, { type: 'auto-start' }).state
    expect(on.auto.enabled).toBe(true)
    expect(on.auto.stopped).toBeNull()
    const stepped = sessionReducer(on, { type: 'auto-step' })
    expect(stepped.events.length).toBeGreaterThan(0)
    expect(stepped.state.record!.steps).toHaveLength(1)
    const off = sessionReducer(stepped.state, { type: 'auto-stop', reason: 'manual' }).state
    expect(off.auto).toMatchObject({ enabled: false, stopped: 'manual' })
    const after = sessionReducer(off, { type: 'auto-step' })
    expect(after.state).toBe(off)
    expect(after.events).toEqual([])
  })

  it('refuses to start and says why when a stop condition already holds', () => {
    const state = onBattle()
    state.battle!.party[1].hp = 1
    const next = sessionReducer(state, { type: 'auto-start' }).state
    expect(next.auto).toMatchObject({ enabled: false, stopped: 'low-hp' })
  })

  it('stops itself at a boss and never negotiates at a Hold Up', () => {
    const boss = sessionReducer(onBattle(), { type: 'start-battle', seed: 1, mode: 'boss', wave: 1 }).state
    const bossOn = sessionReducer({ ...boss, screen: 'battle' }, { type: 'auto-start' }).state
    expect(bossOn.auto.stopped).toBe('boss')

    let state = sessionReducer(onBattle(), { type: 'auto-config', config: { lowHpFraction: null, roundLimit: null } }).state
    state = sessionReducer(state, { type: 'auto-start' }).state
    const kinds = new Set<string>()
    for (let i = 0; i < 300 && state.auto.enabled; i++) {
      if (state.battle!.phase === 'enemy') { state = sessionReducer(state, { type: 'enemy-turn' }).state; continue }
      const before = state.record!.steps.length
      state = sessionReducer(state, { type: 'auto-step' }).state
      for (const step of state.record!.steps.slice(before)) if (step.kind === 'action') kinds.add(step.action.type)
    }
    expect(kinds.has('negotiate')).toBe(false)
    expect(['won', 'lost']).toContain(state.battle!.phase)
  })

  it('stops auto when leaving the battle screen and when a new battle starts', () => {
    const on = sessionReducer(onBattle(), { type: 'auto-start' }).state
    expect(sessionReducer(on, { type: 'set-screen', screen: 'home' }).state.auto.enabled).toBe(false)
    expect(sessionReducer(on, { type: 'start-battle', seed: 3, mode: 'quick', wave: 1 }).state.auto.enabled).toBe(false)
  })

  it('merges settings into the config', () => {
    const next = sessionReducer(session(), { type: 'auto-config', config: { stopOnAilment: true, roundLimit: 5 } }).state
    expect(next.auto.config).toMatchObject({ stopOnAilment: true, roundLimit: 5, stopOnBoss: true })
  })
})

describe('menu back-stack in the session', () => {
  it('returns from targeting to the skill list, then to main', () => {
    let state = session({ menu: 'skills', pending: { action: 'skill', skillId: 'agi', side: 'enemy' } })
    state = sessionReducer(state, { type: 'go-back' }).state
    expect(state.pending).toBeNull()
    expect(state.menu).toBe('skills')
    state = sessionReducer(state, { type: 'go-back' }).state
    expect(state.menu).toBe('main')
  })

  it('queues a confirm for escape when the setting is on', () => {
    const on = sessionReducer(session({ menu: 'main', pending: null, prefs: { ...defaultPrefs(), confirmActions: true } }), {
      type: 'request-action', action: { type: 'escape' },
    }).state
    expect(on.confirm?.action).toEqual({ type: 'escape' })
    const off = sessionReducer(session({ menu: 'main', pending: null, prefs: { ...defaultPrefs(), confirmActions: false }, battle: createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime'], seed: 1 }) }), {
      type: 'request-action', action: { type: 'escape' },
    })
    expect(off.state.confirm).toBeNull()
    expect(off.events.length).toBeGreaterThan(0)
  })
})

describe('bestiary and tutorial in the session', () => {
  it('seeds known affinities onto a new fight and harvests after Analyze', () => {
    const started = sessionReducer(session({ bestiary: { slime: { fire: 'weak' } } }), { type: 'start-tutorial' }).state
    const slime = started.battle!.enemies.find((enemy) => enemy.defId === 'slime')!
    expect(slime.discovered.fire).toBe('weak')
    const analyzed = sessionReducer(started, { type: 'apply', action: { type: 'analyze', targetUid: slime.uid } }).state
    expect(analyzed.bestiary.slime?.fire).toBe('weak')
    expect(analyzed.bestiary.slime?.elec).toBe('neutral')
  })

  it('starts the guided battle on the documented seed', () => {
    const next = sessionReducer(session(), { type: 'start-tutorial' }).state
    expect(next.tutorialActive).toBe(true)
    expect(next.screen).toBe('battle')
    expect(next.battle?.enemies.map((enemy) => enemy.defId)).toEqual([...TUTORIAL_ENEMIES])
    expect(next.record?.setup.seed).toBe(TUTORIAL_SEED)
    const done = sessionReducer(next, { type: 'end-tutorial' }).state
    expect(done.tutorialActive).toBe(false)
    expect(done.prefs.tutorialDone).toBe(true)
  })

  it('records a tip once and can reset it', () => {
    const battle = createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime'], seed: 3 })
    battle.enemies[0].discovered.fire = 'weak'
    const applied = sessionReducer(session({ battle, screen: 'battle', menu: 'main', pending: null }), {
      type: 'apply', action: { type: 'skill', skillId: 'agi', targetUid: battle.enemies[0].uid },
    }).state
    expect(applied.bestiary.slime?.fire).toBe('weak')
    const dismissed = sessionReducer(applied, { type: 'dismiss-tip' }).state
    expect(dismissed.activeTip).toBeNull()
    const reset = sessionReducer(dismissed, { type: 'reset-tips' }).state
    expect(reset.prefs.tipsSeen).toEqual([])
  })
})

it('presents Showtime events as neutral text instead of All-Out art', () => {
  const events: BattleEvent[] = [{ kind: 'showtime', text: 'Skull & Panther — Crossfire!', actorUid: 'a', participantUids: ['a', 'b'] }]
  expect(bannerFromEvents(events)).toBe('SKULL & PANTHER — CROSSFIRE!')
  expect(animFromEvents(events, () => 1)?.kind).toBe('showtime')
  expect(sfxForEvents(events)).toBeNull()
})

it('awards Palace encounter bond XP once, persists the next battle ranks and rank cards', () => {
  let state=session({bonds:{joker:15}})
  state=sessionReducer(state,{type:'start-palace',seed:42}).state
  state=sessionReducer(state,{type:'palace-enter'}).state
  state.palace!.battle!.phase='won'
  const after=sessionReducer(state,{type:'palace-complete'}).state
  expect(after.bonds?.joker).toBe(25)
  expect(after.bondEvents).toMatchObject([{thiefId:'joker',rank:1}])
  expect(sessionReducer(after,{type:'palace-complete'}).state.bonds).toEqual(after.bonds)
  const next=sessionReducer(after,{type:'start-battle',seed:42,mode:'quick',wave:1}).state
  expect(next.battle?.bondRanks?.joker).toBe(1)
})

it('allows the max bond rank extra stock slot in the Compendium and carries it into a new battle', () => {
  const ids=['slime','jack-frost','mothman','diego','black-frost','lucy','cendrillon']
  const recruited=ids.map(id=>({shadowId:id,shadowName:SHADOW_BY_ID[id].name,skillId:SHADOW_BY_ID[id].skills[0],ownerDefId:'joker'}))
  const state=session({screen:'compendium',compendium:[...ids,'quetzalcoatl'],recruited,bonds:{joker:880},wallet:normalizeWallet({yen:99999})})
  const recalled=sessionReducer(state,{type:'recall-persona',shadowId:'quetzalcoatl'}).state
  expect(recalled.recruited).toHaveLength(8)
  const started=sessionReducer(recalled,{type:'start-battle',seed:42,mode:'quick',wave:1}).state
  expect(started.battle?.party[0].personaStock).toHaveLength(9)
})

describe('shop screen navigation', () => {
  it('returns to the opening home screen without changing the wallet', () => {
    const start = initialSession()
    const shop = sessionReducer(start, { type: 'set-screen', screen: 'shop' }).state
    expect(shop.screen).toBe('shop')
    const back = sessionReducer(shop, { type: 'go-back' }).state
    expect(back.screen).toBe('home')
    expect(back.wallet).toBe(start.wallet)
  })
  it('opens from results and rejects shop navigation during an active turn', () => {
    const active = session({ screen: 'battle', battle: createBattle({ partyIds: ['joker'], enemyIds: ['slime'], seed: 42 }) })
    expect(sessionReducer(active, { type: 'set-screen', screen: 'shop' }).state).toBe(active)
    const results = session({ ...active, battle: { ...active.battle!, phase: 'won' } })
    const shop = sessionReducer(results, { type: 'set-screen', screen: 'shop' }).state
    expect(shop.screen).toBe('shop')
    const back = sessionReducer(shop, { type: 'go-back' }).state
    expect(back.screen).toBe('battle')
    expect(back.battle).toBe(results.battle)
  })
})
