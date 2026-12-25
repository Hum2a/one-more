import { completePalaceBattle, normalizePalaceSession, purchasePalaceItem, resolvePalaceRoom, selectPalacePersona, startPalace, startPalaceBattle, syncPalaceBattle, type PalaceSession } from '../modes/palaceSession'
import { awardBond, bondRank, bondRanks, normalizeBonds, type BondAward, type BondState, type BondRankEvent } from '../engine/bonds'
import { QUICK_SHADOW_POOL, SHADOW_BY_ID, WAVE_TIERS } from '../game/data'
import { executeFusion, retirePersona, type FusionRequest } from '../engine/fusion'
import { recallCost, canRecall } from '../lib/compendium'
import { DEFAULT_AUTO_CONFIG, autoStopReason, choosePartyAction, type AutoConfig, type AutoStopReason } from '../engine'
import { applyAction, buyItem, createBattle, equipItem, normalizeWallet, performEnemyTurn, randomEnemyTeam, sellItem, unequipItem, type Action, type BattleEvent, type BattleState, type Difficulty, type Wallet } from '../engine'
import type { EquipSlot } from '../game/data'
import type { PersonaProgress, ThiefProgress } from '../engine/types'
import { applyBestiary, emptyBestiary, forgetSpecies, harvestBestiary, mergeBestiary, type Bestiary } from '../lib/bestiary'
import { TUTORIAL_ENEMIES, TUTORIAL_PARTY, TUTORIAL_SEED, tipForEvents, type TipId } from '../lib/codex'
import { defaultPrefs, normalizePrefs, type GamePrefs } from '../lib/prefs'
import { loadTheme, type ThemeId } from '../lib/theme'
import type { SaveProgress, SaveSettings } from '../lib/save'
import { readSpeeds, type BattleSpeed, type SpeedByMode } from '../lib/battleSpeed'
import { recordStep, startRecord, type BattleRecord, type BattleSetup } from '../lib/battleLog'
import { canGoBack, confirmCopy, emptyMenu, goBack as popMenu, pushMenu, remember, resetMenu, riskyKind, type ConfirmPrompt } from '../lib/menuStack'
import type { Menu, Mode, Pending, Screen } from './types'

export { WAVE_TIERS } from '../game/data'

export interface AutoState {
  enabled: boolean
  config: AutoConfig
  /** Round auto was switched on, for the round limit. */
  startRound: number
  /** Why auto last stopped. Cleared when it starts again. */
  stopped: AutoStopReason | 'manual' | 'no-action' | null
}

export function initialAuto(): AutoState {
  return { enabled: false, config: { ...DEFAULT_AUTO_CONFIG }, startRound: 1, stopped: null }
}

export interface SessionState {
  screen: Screen
  palace?: PalaceSession
  bonds?: BondState
  bondEvents?: BondRankEvent[]
  mode: Mode
  difficulty: Difficulty
  team: string[]
  battle: BattleState | null
  wave: number
  menu: Menu
  pending: Pending | null
  confirm: ConfirmPrompt | null
  lastByActor: Record<string, { skillId?: string; itemId?: string }>
  muted: boolean
  musicOn: boolean
  telemetryOptIn: boolean
  bossId: 'satan' | 'satanael'
  theme: ThemeId
  wallet: Wallet
  personaXp: Record<string, PersonaProgress>
  thiefXp: Record<string, ThiefProgress>
  compendium: string[]
  seenPersonas: string[]
  recruited: BattleState['recruited']
  negotiateTargetUid: string | null
  shareNote: string
  inspectUid: string | null
  /** Battle speed per mode. Presentation only. */
  speeds: SpeedByMode
  /** Structured log, setup and steps for the current battle. Null before one starts. */
  record: BattleRecord | null
  auto: AutoState
  prefs: GamePrefs
  bestiary: Bestiary
  tutorialActive: boolean
  activeTip: TipId | null
}

export type SessionAction =
  | {type:'start-palace'; seed:number}
  | {type:'open-palace'}
  | {type:'palace-enter'}
  | {type:'palace-room'; choice:'rest'|'press'|'treasure'}
  | {type:'palace-persona'; personaId:string}
  | {type:'palace-buy'; itemId:string}
  | {type:'palace-complete'}
  | { type: 'set-screen'; screen: Screen }
  | { type: 'set-mode'; mode: Mode }
  | { type: 'set-difficulty'; difficulty: Difficulty }
  | { type: 'toggle-team'; id: string }
  | { type: 'set-boss'; bossId: 'satan' | 'satanael' }
  | { type: 'set-theme'; theme: ThemeId }
  | { type: 'set-muted'; muted: boolean }
  | { type: 'set-music'; musicOn: boolean }
  | { type: 'set-telemetry'; telemetryOptIn: boolean }
  | { type: 'set-speed'; speed: BattleSpeed; mode?: Mode }
  | { type: 'auto-start' }
  | { type: 'auto-stop'; reason: AutoState['stopped'] }
  | { type: 'auto-config'; config: Partial<AutoConfig> }
  | { type: 'auto-step' }
  | { type: 'set-menu'; menu: Menu; clearPending?: boolean }
  | { type: 'set-pending'; pending: Pending | null }
  | { type: 'go-back' }
  | { type: 'request-action'; action: Action }
  | { type: 'confirm-yes' }
  | { type: 'confirm-no' }
  | { type: 'remember'; actorId: string; skillId?: string; itemId?: string }
  | { type: 'toggle-inspect'; uid: string }
  | { type: 'close-inspect' }
  | { type: 'set-negotiate-target'; uid: string }
  | { type: 'set-share-note'; note: string }
  | { type: 'buy'; itemId: string }
  | { type: 'sell'; itemId: string }
  | { type: 'equip'; ownerId: string; itemId: string }
  | { type: 'unequip'; ownerId: string; slot: EquipSlot }
  | { type: 'sync-items'; items: Record<string, number> }
  | { type: 'credit-yen'; delta: number }
  | { type: 'recall-persona'; shadowId: string }
  | { type: 'fuse-personas'; request: FusionRequest }
  | { type: 'retire-persona'; id: string }
  | { type: 'start-battle'; seed: number; mode: Mode; wave: number; carry?: Record<string, { hp: number; sp: number }>; recruited?: BattleState['recruited']; preview?: boolean }
  | { type: 'start-seeded'; seed: number; partyIds: string[] }
  | { type: 'start-tutorial' }
  | { type: 'end-tutorial' }
  | { type: 'apply'; action: Action }
  | { type: 'enemy-turn' }
  | { type: 'hydrate'; progress: SaveProgress; settings: SaveSettings; bestiary?: Bestiary }
  | { type: 'set-prefs'; prefs: Partial<GamePrefs> }
  | { type: 'set-bestiary'; bestiary: Bestiary }
  | { type: 'forget-species'; defId: string }
  | { type: 'forget-bestiary' }
  | { type: 'dismiss-tip' }
  | { type: 'reset-tips' }

export interface ReduceResult {
  state: SessionState
  events: BattleEvent[]
}

function readMuted(): boolean {
  try { return localStorage.getItem('one-more:muted') === '1' } catch { return false }
}

function readWallet(): Wallet {
  try { return normalizeWallet(JSON.parse(localStorage.getItem('one-more:wallet') ?? 'null')) } catch { return normalizeWallet(null) }
}

export function initialSession(): SessionState {
  return {
    screen: 'home',
    mode: 'quick',
    difficulty: 'normal',
    team: ['joker', 'skull', 'panther', 'mona'],
    battle: null,
    wave: 1,
    menu: 'main',
    pending: null,
    confirm: null,
    lastByActor: {},
    muted: readMuted(),
    musicOn: false,
    telemetryOptIn: false,
    bossId: 'satan',
    theme: loadTheme(),
    wallet: readWallet(),
    personaXp: {},
    thiefXp: {},
    compendium: [],
    seenPersonas: [],
    recruited: [],
    negotiateTargetUid: null,
    shareNote: '',
    inspectUid: null,
    speeds: readSpeeds(),
    record: null,
    auto: initialAuto(),
    prefs: defaultPrefs(),
    bestiary: emptyBestiary(),
    tutorialActive: false,
    activeTip: null,
  }
}

function machineOf(state: SessionState) {
  return {
    stack: state.menu === 'main' ? (['main'] as Menu[]) : (['main', state.menu] as Menu[]),
    pending: state.pending,
    confirm: state.confirm,
    lastByActor: state.lastByActor,
  }
}

function withMachine(state: SessionState, machine: ReturnType<typeof machineOf>): SessionState {
  return {
    ...state,
    menu: machine.stack[machine.stack.length - 1] ?? 'main',
    pending: machine.pending,
    confirm: machine.confirm,
    lastByActor: machine.lastByActor,
  }
}

function seedBattle(battle: BattleState, bestiary: Bestiary): BattleState {
  return { ...battle, enemies: applyBestiary(battle.enemies, bestiary) }
}

function afterEvents(state: SessionState, events: BattleEvent[]): SessionState {
  if (!state.battle) return state
  const bestiary = mergeBestiary(state.bestiary, harvestBestiary(state.battle.enemies))
  const kinds = events.map((event) => event.kind)
  const tip = tipForEvents(kinds)
  const unseen = tip && !state.prefs.tipsSeen.includes(tip)
  return {
    ...state,
    bestiary, palace: state.palace && state.mode==='palace' ? syncPalaceBattle(state.palace,state.battle) : state.palace,
    activeTip: unseen ? tip : state.activeTip,
  }
}

function commitAction(state: SessionState, action: Action): ReduceResult {
  if (!state.battle) return { state, events: [] }
  const { state: battle, events } = applyAction(state.battle, action)
  const record = state.record ? recordStep(state.record, { kind: 'action', action }, events, state.battle.round) : null
  const cleared = withMachine({ ...state, battle, record }, resetMenu(machineOf(state)))
  return { state: afterEvents(cleared, events), events }
}

function enemyIdsFor(state: SessionState, mode: Mode, wave: number, seed: number): string[] {
  if (mode === 'boss') return [state.bossId]
  if (mode === 'waves') {
    const tier = WAVE_TIERS[Math.min(WAVE_TIERS.length - 1, wave - 1)]
    return randomEnemyTeam(seed, Math.min(4, 2 + Math.floor(wave / 2)), tier)
  }
  return randomEnemyTeam(seed, 3, QUICK_SHADOW_POOL)
}

function palaceBondProgress(state: SessionState, before: PalaceSession, after: PalaceSession, wonBattle: boolean) {
  if (before === after) return {}
  const reasons: BondAward[] = []
  if (wonBattle) reasons.push('encounter')
  if (after.run.floorIndex > before.run.floorIndex) reasons.push('floor')
  if (before.run.phase !== 'won' && after.run.phase === 'won') reasons.push('palace')
  if (!reasons.length) return {}
  let bonds = state.bonds ?? {}
  const bondEvents: BondRankEvent[] = []
  for (const reason of reasons) {
    const awarded = awardBond(bonds, before.team, reason)
    bonds = awarded.bonds; bondEvents.push(...awarded.events)
  }
  return { bonds, bondEvents }
}

export function sessionReducer(state: SessionState, action: SessionAction): ReduceResult {
  switch (action.type) {
    case 'start-palace': {
      if (!state.team.length) return {state,events:[]}
      return {state:{...state,palace:startPalace(action.seed,state.team,state.difficulty),bondEvents:[],battle:null,screen:'palace',mode:'palace',record:null},events:[]}
    }
    case 'open-palace':
      return {state:{...state,screen:'palace',mode:'palace',battle:null,record:null},events:[]}
    case 'palace-enter': {
      if(!state.palace)return {state,events:[]}
      const palace=startPalaceBattle(state.palace,bondRanks(state.bonds ?? {}))
      if(!palace.battle)return {state,events:[]}
      return {state:{...withMachine(state,emptyMenu()),palace,battle:palace.battle,screen:'battle',mode:'palace',wave:palace.run.floorIndex+1,record:null,auto:initialAuto()},events:[]}
    }
    case 'palace-room': {
      if (!state.palace) return {state,events:[]}
      const palace = resolvePalaceRoom(state.palace,action.choice)
      return {state:{...state,palace,...palaceBondProgress(state,state.palace,palace,false)},events:[]}
    }
    case 'palace-persona':
      return {state:{...state,palace:state.palace?selectPalacePersona(state.palace,action.personaId):undefined},events:[]}
    case 'palace-buy':
      return {state:{...state,palace:state.palace?purchasePalaceItem(state.palace,action.itemId):undefined},events:[]}
    case 'palace-complete': {
      if (!state.palace) return {state,events:[]}
      const palace = completePalaceBattle(state.palace)
      if (palace === state.palace) return {state,events:[]}
      return {state:{...state,palace,...palaceBondProgress(state,state.palace,palace,state.palace.battle?.phase === 'won'),battle:null,record:null,screen:'palace',auto:initialAuto()},events:[]}
    }
    case 'set-screen':
      return { state: { ...state, screen: action.screen, mode: action.screen==='home'&&state.mode==='palace'?'quick':state.mode, auto: action.screen === 'battle' ? state.auto : { ...state.auto, enabled: false } }, events: [] }
    case 'set-prefs':
      return { state: { ...state, prefs: normalizePrefs({ ...state.prefs, ...action.prefs }) }, events: [] }
    case 'set-bestiary':
      return { state: { ...state, bestiary: action.bestiary }, events: [] }
    case 'forget-species':
      return { state: { ...state, bestiary: forgetSpecies(state.bestiary, action.defId) }, events: [] }
    case 'forget-bestiary':
      return { state: { ...state, bestiary: emptyBestiary() }, events: [] }
    case 'dismiss-tip': {
      if (!state.activeTip) return { state, events: [] }
      const tipsSeen = state.prefs.tipsSeen.includes(state.activeTip)
        ? state.prefs.tipsSeen
        : [...state.prefs.tipsSeen, state.activeTip]
      return { state: { ...state, activeTip: null, prefs: { ...state.prefs, tipsSeen } }, events: [] }
    }
    case 'reset-tips':
      return { state: { ...state, prefs: { ...state.prefs, tipsSeen: [], tutorialDone: false }, activeTip: null }, events: [] }
    case 'end-tutorial':
      return { state: { ...state, tutorialActive: false, prefs: { ...state.prefs, tutorialDone: true } }, events: [] }
    case 'auto-config':
      return { state: { ...state, auto: { ...state.auto, config: { ...state.auto.config, ...action.config } } }, events: [] }
    case 'auto-start': {
      if (!state.battle || state.screen !== 'battle') return { state, events: [] }
      const auto: AutoState = { ...state.auto, enabled: true, startRound: state.battle.round, stopped: null }
      const reason = autoStopReason(state.battle, auto.config, auto.startRound)
      return { state: { ...state, auto: reason ? { ...auto, enabled: false, stopped: reason } : auto }, events: [] }
    }
    case 'auto-stop':
      if (!state.auto.enabled) return { state, events: [] }
      return { state: { ...state, auto: { ...state.auto, enabled: false, stopped: action.reason } }, events: [] }
    case 'auto-step': {
      if (!state.auto.enabled || !state.battle) return { state, events: [] }
      const reason = autoStopReason(state.battle, state.auto.config, state.auto.startRound)
      if (reason) return { state: { ...state, auto: { ...state.auto, enabled: false, stopped: reason } }, events: [] }
      const move = choosePartyAction(state.battle)
      if (!move) {
        // Enemy turns are driven elsewhere; only a party phase with no move is a dead end.
        if (state.battle.phase === 'enemy') return { state, events: [] }
        return { state: { ...state, auto: { ...state.auto, enabled: false, stopped: 'no-action' } }, events: [] }
      }
      return sessionReducer(state, { type: 'apply', action: move })
    }
    case 'set-mode':
      return { state: { ...state, mode: action.mode }, events: [] }
    case 'set-difficulty':
      return { state: { ...state, difficulty: action.difficulty }, events: [] }
    case 'toggle-team': {
      const team = state.team.includes(action.id)
        ? state.team.filter((t) => t !== action.id)
        : state.team.length < 4 ? [...state.team, action.id] : state.team
      return { state: { ...state, team }, events: [] }
    }
    case 'set-boss':
      return { state: { ...state, bossId: action.bossId }, events: [] }
    case 'set-theme':
      return { state: { ...state, theme: action.theme }, events: [] }
    case 'set-muted':
      return { state: { ...state, muted: action.muted }, events: [] }
    case 'set-music':
      return { state: { ...state, musicOn: action.musicOn }, events: [] }
    case 'set-telemetry':
      return { state: { ...state, telemetryOptIn: action.telemetryOptIn }, events: [] }
    case 'set-speed': {
      const mode = action.mode ?? state.mode
      if (state.speeds[mode] === action.speed) return { state, events: [] }
      return { state: { ...state, speeds: { ...state.speeds, [mode]: action.speed } }, events: [] }
    }
    case 'set-menu': {
      const next = action.menu === 'main' ? resetMenu(machineOf(state)) : pushMenu(machineOf(state), action.menu)
      const machine = action.clearPending ? { ...next, pending: null, confirm: null } : next
      return { state: withMachine(state, machine), events: [] }
    }
    case 'set-pending':
      return { state: { ...state, pending: action.pending, confirm: null }, events: [] }
    case 'go-back': {
      if (!canGoBack(machineOf(state)) && (state.screen === 'settings' || state.screen === 'codex' || state.screen === 'bestiary' || state.screen === 'palace' || state.screen === 'compendium')) {
        return { state: { ...state, screen: 'home' }, events: [] }
      }
      return { state: withMachine(state, popMenu(machineOf(state))), events: [] }
    }
    case 'remember':
      return { state: withMachine(state, remember(machineOf(state), action.actorId, { skillId: action.skillId, itemId: action.itemId })), events: [] }
    case 'request-action': {
      const kind = riskyKind(action.action)
      if (kind && state.prefs.confirmActions) {
        const copy = confirmCopy(kind)
        return { state: { ...state, confirm: { ...copy, action: action.action } }, events: [] }
      }
      return sessionReducer(state, { type: 'apply', action: action.action })
    }
    case 'confirm-yes': {
      if (!state.confirm) return { state, events: [] }
      const queued = state.confirm.action
      return sessionReducer({ ...state, confirm: null }, { type: 'apply', action: queued })
    }
    case 'confirm-no':
      return { state: { ...state, confirm: null }, events: [] }
    case 'toggle-inspect':
      return { state: { ...state, inspectUid: state.inspectUid === action.uid ? null : action.uid }, events: [] }
    case 'close-inspect':
      return { state: { ...state, inspectUid: null }, events: [] }
    case 'set-negotiate-target':
      return { state: { ...state, negotiateTargetUid: action.uid }, events: [] }
    case 'set-share-note':
      return { state: { ...state, shareNote: action.note }, events: [] }
    case 'buy':
      return { state: { ...state, wallet: buyItem(state.wallet, action.itemId, state.wave) }, events: [] }
    case 'sell':
      return { state: { ...state, wallet: sellItem(state.wallet, action.itemId) }, events: [] }
    case 'equip':
      return { state: { ...state, wallet: equipItem(state.wallet, action.ownerId, action.itemId) }, events: [] }
    case 'unequip':
      return { state: { ...state, wallet: unequipItem(state.wallet, action.ownerId, action.slot) }, events: [] }
    case 'sync-items':
      if (JSON.stringify(state.wallet.items) === JSON.stringify(action.items)) return { state, events: [] }
      return { state: { ...state, wallet: { ...state.wallet, items: { ...action.items } } }, events: [] }
    case 'credit-yen':
      return { state: { ...state, wallet: { ...state.wallet, yen: state.wallet.yen + action.delta } }, events: [] }
    case 'fuse-personas':
    case 'retire-persona': {
      if (state.screen !== 'compendium') return { state, events: [] }
      const input = { recruited: state.recruited, compendium: state.compendium, personaXp: state.personaXp, jokerLevel: state.thiefXp.joker?.level ?? 1 }
      const next = action.type === 'fuse-personas' ? executeFusion(input, action.request).state : retirePersona(input, action.id)
      return { state: next === input ? state : { ...state, recruited: next.recruited, compendium: next.compendium, personaXp: next.personaXp }, events: [] }
    }
    case 'recall-persona': {
      const shadow = SHADOW_BY_ID[action.shadowId]
      const cost = shadow ? recallCost(shadow.id) : null
      if (!shadow || cost === null || !canRecall(shadow.id, state.compendium, state.recruited, state.wallet.yen, bondRank(state.bonds?.joker ?? 0)) || state.screen === 'battle' || state.screen === 'preview') return { state, events: [] }
      const card = { shadowId: shadow.id, shadowName: shadow.name, skillId: shadow.skills[0], ownerDefId: 'joker' }
      return { state: { ...state, wallet: { ...state.wallet, yen: state.wallet.yen - cost }, recruited: [...state.recruited.filter((entry) => entry.shadowId !== shadow.id), card] }, events: [] }
    }
    case 'start-battle': {
      const enemyIds = enemyIdsFor(state, action.mode, action.wave, action.seed)
      const setup: BattleSetup = {
        seed: action.seed, partyIds: [...state.team], enemyIds, difficulty: state.difficulty,
        items: { ...state.wallet.items }, carry: action.carry, recruited: action.recruited ?? state.recruited, bondRanks: bondRanks(state.bonds ?? {}),
      }
      const battle = createBattle({
        partyIds: state.team,
        enemyIds,
        difficulty: state.difficulty,
        seed: action.seed,
        carry: action.carry,
        items: state.wallet.items,
        recruited: action.recruited ?? state.recruited,
        loadouts: state.wallet.loadouts,
        personaXp: state.personaXp,
        thiefXp: state.thiefXp,
        compendium: state.compendium,
        bondRanks: setup.bondRanks,
      })
      const seeded = seedBattle(battle, state.bestiary)
      return {
        state: {
          ...state,
          battle: seeded,
          seenPersonas: [...new Set([...state.seenPersonas, ...seeded.enemies.map((enemy) => enemy.defId)])],
          record: startRecord(setup, seeded),
          auto: { ...state.auto, enabled: false, stopped: null },
          wave: action.wave,
          menu: 'main',
          pending: null,
          confirm: null,
          inspectUid: null,
          tutorialActive: false,
          screen: action.preview ? 'preview' : 'battle',
        },
        events: [],
      }
    }
    case 'start-tutorial': {
      const partyIds = [...TUTORIAL_PARTY]
      const enemyIds = [...TUTORIAL_ENEMIES]
      const setup: BattleSetup = {
        seed: TUTORIAL_SEED, partyIds, enemyIds, difficulty: 'easy', items: { ...state.wallet.items },
      }
      const battle = seedBattle(createBattle({
        partyIds, enemyIds, difficulty: 'easy', seed: TUTORIAL_SEED, items: state.wallet.items,
      }), state.bestiary)
      return {
        state: {
          ...withMachine(state, emptyMenu()),
          team: partyIds,
          mode: 'quick',
          difficulty: 'easy',
          battle,
          seenPersonas: [...new Set([...state.seenPersonas, ...battle.enemies.map((enemy) => enemy.defId)])],
          record: startRecord(setup, battle),
          auto: { ...state.auto, enabled: false, stopped: null },
          wave: 1,
          inspectUid: null,
          tutorialActive: true,
          screen: 'battle',
        },
        events: [],
      }
    }
    case 'start-seeded': {
      const enemyIds = randomEnemyTeam(action.seed, 3, QUICK_SHADOW_POOL)
      const setup: BattleSetup = { seed: action.seed, partyIds: [...action.partyIds], enemyIds, difficulty: 'normal' }
      const battle = seedBattle(createBattle({
        partyIds: action.partyIds,
        enemyIds,
        difficulty: 'normal',
        seed: action.seed,
      }), state.bestiary)
      return {
        state: {
          ...state,
          team: action.partyIds,
          mode: 'quick',
          difficulty: 'normal',
          muted: true,
          battle,
          seenPersonas: [...new Set([...state.seenPersonas, ...battle.enemies.map((enemy) => enemy.defId)])],
          record: startRecord(setup, battle),
          auto: { ...state.auto, enabled: false, stopped: null },
          wave: 1,
          menu: 'main',
          pending: null,
          confirm: null,
          inspectUid: null,
          screen: 'battle',
        },
        events: [],
      }
    }
    case 'apply': {
      const result = commitAction(state, action.action)
      if (!result.state.battle || result.state.mode === 'palace') return result
      return {
        state: {
          ...result.state,
          personaXp: result.state.battle.personaXp,
          thiefXp: result.state.battle.thiefXp,
          compendium: result.state.battle.compendium,
          seenPersonas: [...new Set([...result.state.seenPersonas, ...result.state.battle.enemies.map((enemy) => enemy.defId)])],
          recruited: result.state.battle.recruited,
        },
        events: result.events,
      }
    }
    case 'enemy-turn': {
      if (!state.battle || state.battle.phase !== 'enemy') return { state, events: [] }
      const { state: battle, events } = performEnemyTurn(state.battle)
      const record = state.record ? recordStep(state.record, { kind: 'enemy-turn' }, events, state.battle.round) : null
      return { state: afterEvents({ ...state, battle, record, personaXp: state.mode==='palace'?state.personaXp:battle.personaXp, thiefXp: state.mode==='palace'?state.thiefXp:battle.thiefXp, compendium: state.mode==='palace'?state.compendium:battle.compendium, seenPersonas: [...new Set([...state.seenPersonas, ...battle.enemies.map((enemy) => enemy.defId)])], recruited: state.mode==='palace'?state.recruited:battle.recruited }, events), events }
    }
    case 'hydrate': {
      const settings = action.settings
      return {
        state: {
          ...state,
          wallet: action.progress.wallet, palace: normalizePalaceSession(action.progress.palace), bonds: action.progress.bonds ? normalizeBonds(action.progress.bonds) : undefined, bondEvents: [],
          team: action.progress.team,
          mode: action.progress.mode,
          difficulty: action.progress.difficulty,
          bossId: action.progress.bossId,
          wave: action.progress.wave,
          personaXp: action.progress.personaXp ?? {},
          thiefXp: action.progress.thiefXp ?? {},
          compendium: action.progress.compendium ?? [],
          seenPersonas: action.progress.seenPersonas ?? [],
          recruited: action.progress.recruited ?? [],
          theme: settings.theme,
          muted: settings.muted,
          musicOn: settings.musicOn,
          telemetryOptIn: settings.telemetryOptIn,
          prefs: normalizePrefs(settings),
          bestiary: action.bestiary ?? state.bestiary,
        },
        events: [],
      }
    }
    default:
      return { state, events: [] }
  }
}
