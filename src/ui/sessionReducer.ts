import { SHADOWS } from '../game/data'
import { DEFAULT_AUTO_CONFIG, autoStopReason, choosePartyAction, type AutoConfig, type AutoStopReason } from '../engine'
import { applyAction, buyItem, createBattle, equipItem, normalizeWallet, performEnemyTurn, randomEnemyTeam, sellItem, unequipItem, type Action, type BattleEvent, type BattleState, type Difficulty, type Wallet } from '../engine'
import type { EquipSlot } from '../game/data'
import type { PersonaProgress, ThiefProgress } from '../engine/types'
import { loadTheme, type ThemeId } from '../lib/theme'
import type { SaveProgress, SaveSettings } from '../lib/save'
import { readSpeeds, type BattleSpeed, type SpeedByMode } from '../lib/battleSpeed'
import { recordStep, startRecord, type BattleRecord, type BattleSetup } from '../lib/battleLog'
import type { Menu, Mode, Pending, Screen } from './types'

const SHADOW_POOL = SHADOWS.filter((s) => !s.boss).map((s) => s.id)

export const WAVE_TIERS: string[][] = [
  ['slime', 'jack-frost', 'mothman', 'diego'],
  ['mothman', 'diego', 'black-frost', 'jack-frost', 'lucy', 'slime', 'pandora'],
  ['black-frost', 'quetzalcoatl', 'cendrillon', 'gorokichi', 'necronomicon', 'celestine', 'ella'],
  ['quetzalcoatl', 'cendrillon', 'gorokichi', 'valjean', 'lucy', 'fafnir', 'celestine'],
  ['valjean', 'lucy', 'gorokichi', 'cendrillon', 'quetzalcoatl', 'hereward', 'fafnir'],
]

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
  mode: Mode
  difficulty: Difficulty
  team: string[]
  battle: BattleState | null
  wave: number
  menu: Menu
  pending: Pending | null
  muted: boolean
  musicOn: boolean
  bossId: 'satan' | 'satanael'
  theme: ThemeId
  wallet: Wallet
  personaXp: Record<string, PersonaProgress>
  thiefXp: Record<string, ThiefProgress>
  compendium: string[]
  negotiateTargetUid: string | null
  shareNote: string
  inspectUid: string | null
  /** Battle speed per mode. Presentation only. */
  speeds: SpeedByMode
  /** Structured log, setup and steps for the current battle. Null before one starts. */
  record: BattleRecord | null
  auto: AutoState
}

export type SessionAction =
  | { type: 'set-screen'; screen: Screen }
  | { type: 'set-mode'; mode: Mode }
  | { type: 'set-difficulty'; difficulty: Difficulty }
  | { type: 'toggle-team'; id: string }
  | { type: 'set-boss'; bossId: 'satan' | 'satanael' }
  | { type: 'set-theme'; theme: ThemeId }
  | { type: 'set-muted'; muted: boolean }
  | { type: 'set-music'; musicOn: boolean }
  | { type: 'set-speed'; speed: BattleSpeed; mode?: Mode }
  | { type: 'auto-start' }
  | { type: 'auto-stop'; reason: AutoState['stopped'] }
  | { type: 'auto-config'; config: Partial<AutoConfig> }
  | { type: 'auto-step' }
  | { type: 'set-menu'; menu: Menu; clearPending?: boolean }
  | { type: 'set-pending'; pending: Pending | null }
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
  | { type: 'start-battle'; seed: number; mode: Mode; wave: number; carry?: Record<string, { hp: number; sp: number }>; recruited?: BattleState['recruited']; preview?: boolean }
  | { type: 'start-seeded'; seed: number; partyIds: string[] }
  | { type: 'apply'; action: Action }
  | { type: 'enemy-turn' }
  | { type: 'hydrate'; progress: SaveProgress; settings: SaveSettings }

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
    muted: readMuted(),
    musicOn: false,
    bossId: 'satan',
    theme: loadTheme(),
    wallet: readWallet(),
    personaXp: {},
    thiefXp: {},
    compendium: [],
    negotiateTargetUid: null,
    shareNote: '',
    inspectUid: null,
    speeds: readSpeeds(),
    record: null,
    auto: initialAuto(),
  }
}

function enemyIdsFor(state: SessionState, mode: Mode, wave: number, seed: number): string[] {
  if (mode === 'boss') return [state.bossId]
  if (mode === 'waves') {
    const tier = WAVE_TIERS[Math.min(WAVE_TIERS.length - 1, wave - 1)]
    return randomEnemyTeam(seed, Math.min(4, 2 + Math.floor(wave / 2)), tier)
  }
  return randomEnemyTeam(seed, 3, SHADOW_POOL)
}

export function sessionReducer(state: SessionState, action: SessionAction): ReduceResult {
  switch (action.type) {
    case 'set-screen':
      return { state: { ...state, screen: action.screen, auto: action.screen === 'battle' ? state.auto : { ...state.auto, enabled: false } }, events: [] }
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
    case 'set-speed': {
      const mode = action.mode ?? state.mode
      if (state.speeds[mode] === action.speed) return { state, events: [] }
      return { state: { ...state, speeds: { ...state.speeds, [mode]: action.speed } }, events: [] }
    }
    case 'set-menu':
      return { state: { ...state, menu: action.menu, pending: action.clearPending ? null : state.pending }, events: [] }
    case 'set-pending':
      return { state: { ...state, pending: action.pending }, events: [] }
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
    case 'start-battle': {
      const enemyIds = enemyIdsFor(state, action.mode, action.wave, action.seed)
      const setup: BattleSetup = {
        seed: action.seed, partyIds: [...state.team], enemyIds, difficulty: state.difficulty,
        items: { ...state.wallet.items }, carry: action.carry, recruited: action.recruited ?? [],
      }
      const battle = createBattle({
        partyIds: state.team,
        enemyIds,
        difficulty: state.difficulty,
        seed: action.seed,
        carry: action.carry,
        items: state.wallet.items,
        recruited: action.recruited ?? [],
        loadouts: state.wallet.loadouts,
        personaXp: state.personaXp,
        thiefXp: state.thiefXp,
        compendium: state.compendium,
      })
      return {
        state: {
          ...state,
          battle,
          record: startRecord(setup, battle),
          auto: { ...state.auto, enabled: false, stopped: null },
          wave: action.wave,
          menu: 'main',
          pending: null,
          inspectUid: null,
          screen: action.preview ? 'preview' : 'battle',
        },
        events: [],
      }
    }
    case 'start-seeded': {
      const enemyIds = randomEnemyTeam(action.seed, 3, SHADOW_POOL)
      const setup: BattleSetup = { seed: action.seed, partyIds: [...action.partyIds], enemyIds, difficulty: 'normal' }
      const battle = createBattle({
        partyIds: action.partyIds,
        enemyIds,
        difficulty: 'normal',
        seed: action.seed,
      })
      return {
        state: {
          ...state,
          team: action.partyIds,
          mode: 'quick',
          difficulty: 'normal',
          muted: true,
          battle,
          record: startRecord(setup, battle),
          auto: { ...state.auto, enabled: false, stopped: null },
          wave: 1,
          menu: 'main',
          pending: null,
          inspectUid: null,
          screen: 'battle',
        },
        events: [],
      }
    }
    case 'apply': {
      if (!state.battle) return { state, events: [] }
      const { state: battle, events } = applyAction(state.battle, action.action)
      const record = state.record ? recordStep(state.record, { kind: 'action', action: action.action }, events, state.battle.round) : null
      return { state: { ...state, battle, record, menu: 'main', pending: null, personaXp: battle.personaXp, thiefXp: battle.thiefXp, compendium: battle.compendium }, events }
    }
    case 'enemy-turn': {
      if (!state.battle || state.battle.phase !== 'enemy') return { state, events: [] }
      const { state: battle, events } = performEnemyTurn(state.battle)
      const record = state.record ? recordStep(state.record, { kind: 'enemy-turn' }, events, state.battle.round) : null
      return { state: { ...state, battle, record, personaXp: battle.personaXp, thiefXp: battle.thiefXp, compendium: battle.compendium }, events }
    }
    case 'hydrate':
      return {
        state: {
          ...state,
          wallet: action.progress.wallet,
          team: action.progress.team,
          mode: action.progress.mode,
          difficulty: action.progress.difficulty,
          bossId: action.progress.bossId,
          wave: action.progress.wave,
          personaXp: action.progress.personaXp ?? {},
          thiefXp: action.progress.thiefXp ?? {},
          compendium: action.progress.compendium ?? [],
          theme: action.settings.theme,
          muted: action.settings.muted,
          musicOn: action.settings.musicOn,
        },
        events: [],
      }
    default:
      return { state, events: [] }
  }
}
