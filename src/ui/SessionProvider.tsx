import { PERSONA_BY_ID } from '../game/data'
import type { FusionRequest } from '../engine/fusion'
import { observeAutoQuality, qualityFromQuery } from '../lib/quality'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { applyAudioSettings, getAudioSettings, installAudioUnlock, playSfx, setAudioTheme, setMuted, startMusic, stopMusic, subscribeAudioSettings, syncMusic } from '../lib/audio'
import { emptyBestiary } from '../lib/bestiary'
import { type GamePrefs } from '../lib/prefs'
import {
  clearSlot, exportSave, freshDocument, importSave, loadGame, openSaveAdapter, stampAutosave, withLiveState, writeSave, writeSlot,
  type SaveAdapter, type SaveDocument, type SaveProgress, type SaveSettings,
} from '../lib/save'
import { hashState, type Action, type AutoConfig, type BattleState } from '../engine'
import { configureTelemetry, recordEvent, setDebugContext } from '../lib/telemetry'
import { CONTENT_VERSION, type EquipSlot } from '../game/data'
import { applyTeamEquipment } from '../lib/teamPresets'
import { parseTeamCode, type TeamCode } from '../lib/teamCode'
import { nextSpeed, writeSpeeds, type BattleSpeed } from '../lib/battleSpeed'
import { initialSession, sessionReducer, enemyIdsFor, type SessionState } from './sessionReducer'
import type { Mode, Pending } from './types'
import { nextWaveArtUrls, preloadImages } from '../lib/artPreload'
import { useBattleFx } from './useBattleFx'
import { captureSoloReplay } from '../lib/soloReplayLibrary'
import { isFlagOn } from '../lib/flags'

function packSettings(state: SessionState): SaveSettings {
  return {
    theme: state.theme,
    muted: state.muted,
    musicOn: state.musicOn,
    audio: getAudioSettings(),
    telemetryOptIn: state.telemetryOptIn,
    ...state.prefs,
  }
}

type StartBattle = (
  nextMode: Mode,
  nextWave: number,
  carry?: Record<string, { hp: number; sp: number }>,
  recruited?: BattleState['recruited'],
  preview?: boolean,
) => void

interface SessionApi extends SessionState {
  popups: ReturnType<typeof useBattleFx>['popups']
  banner: string | null
  anim: ReturnType<typeof useBattleFx>['anim']
  juice: ReturnType<typeof useBattleFx>['juice']
  /** Battle speed for the current mode. */
  speed: BattleSpeed
  setSpeed: (speed: BattleSpeed) => void
  cycleSpeed: () => void
  /** Finish the running effects now; during an enemy turn, also play that turn. */
  skipFx: () => void
  startAuto: () => void
  /** Take over: stops auto at once. */
  stopAuto: () => void
  setAutoConfig: (config: Partial<AutoConfig>) => void
  startChallenge:(kind:import('../modes/challenges').ChallengeKind)=>void
  openChallenge:()=>void
  resumeChallenge:()=>void
  startMementos: (persona?:string) => void
  openMementos:()=>void
  mementosEnter:()=>void
  mementosComplete:()=>void
  mementosRest:()=>void
  mementosBuy:(itemId:string)=>void
  mementosDepth:(relicId:import('../modes/mementos').MementosRelicId,exit?:boolean)=>void
  startPalace: () => void
  openPalace: () => void
  palaceEnter: () => void
  palaceRoom: (choice:'rest'|'press'|'treasure') => void
  palacePersona: (personaId:string) => void
  palaceBuy: (itemId:string) => void
  palaceComplete: () => void
  nextWaveArtReady: boolean
  startBattle: StartBattle
  doAction: (action: Action) => void
  buy: (itemId: string) => void
  sell: (itemId: string) => void
  equip: (ownerId: string, itemId: string) => void
  unequip: (ownerId: string, slot: EquipSlot) => void
  recallPersona: (shadowId: string) => void
  fusePersonas: (request: FusionRequest) => void
  retirePersona: (id: string) => void
  toggleTeam: (id: string) => void
  setJokerLoadout: (jokerPersonaId?: string, jokerStockIds?: string[], jokerSkillIds?: string[]) => void
  applyTeamCode: (code: TeamCode) => string | null
  saveTeamPreset: (name: string, code: TeamCode) => void
  deleteTeamPreset: (name: string) => void
  setMode: (mode: Mode) => void
  setDifficultyRules: (rules: SessionState['difficultyRules']) => void
  setDifficulty: (difficulty: SessionState['difficulty']) => void
  setBossId: (bossId: SessionState['bossId']) => void
  setTheme: (theme: SessionState['theme']) => void
  setMutedUi: (muted: boolean) => void
  toggleMusic: () => void
  setTelemetryOptIn: (optIn: boolean) => void
  setMenu: (menu: SessionState['menu'], clearPending?: boolean) => void
  setPending: (pending: Pending | null) => void
  goBack: () => void
  requestAction: (action: Action) => void
  confirmYes: () => void
  confirmNo: () => void
  rememberChoice: (actorId: string, choice: { skillId?: string; itemId?: string }) => void
  toggleInspect: (uid: string) => void
  closeInspect: () => void
  setNegotiateTargetUid: (uid: string) => void
  setShareNote: (note: string) => void
  setProfileTitle: (title?: import('../lib/achievements').AchievementId) => void
  setProfileAccent: (accent?: 'violet') => void
  setProfileBackdrop: (backdrop?: 'title') => void
  dismissAchievements: () => void
  setScreen: (screen: SessionState['screen']) => void
  setPrefs: (prefs: Partial<GamePrefs>) => void
  forgetSpecies: (defId: string) => void
  forgetBestiary: () => void
  dismissTip: () => void
  resetTips: () => void
  startTutorial: () => void
  endTutorial: () => void
  resetSaveData: () => void
  saveDoc: SaveDocument | null
  saveReady: boolean
  saveNotice: string
  setSaveNotice: (notice: string) => void
  markAutosave: () => void
  saveSlot: (index: number) => void
  loadSlot: (index: number) => void
  deleteSlot: (index: number) => void
  downloadSave: () => void
  importSaveText: (text: string) => string | null
  getSyncDocument: () => SaveDocument | null
  applySyncedSave: (document: SaveDocument) => boolean
}

const SessionContext = createContext<SessionApi | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(initialSession)
  const stateRef = useRef(state)
  const wavePrep = useRef<{ battleId: string; wave: number; seed: number } | null>(null)
  const [preparedFor, setPreparedFor] = useState<string | null>(null)
  const creditedRef = useRef<{ battleId: string; yen: number }>({ battleId: '', yen: 0 })
  const telemetryBattleRef = useRef('')
  const telemetryFinishedRef = useRef('')
  const adapterRef = useRef<SaveAdapter | null>(null)
  const writeChain = useRef(Promise.resolve())
  const wonStamp = useRef('')
  const [saveDoc, setSaveDoc] = useState<SaveDocument | null>(null)
  const [saveReady, setSaveReady] = useState(false)
  const [saveNotice, setSaveNotice] = useState('')
  const [autosaveAt, setAutosaveAt] = useState(0)
  const [audioTick, setAudioTick] = useState(0)
  const getSpeed = useCallback((): BattleSpeed => stateRef.current.speeds[stateRef.current.mode], [])
  const getBattle = useCallback(() => stateRef.current.battle, [])
  const getEffectsOn = useCallback(() => stateRef.current.prefs.effectsOn, [])
  const { popups, banner, anim, juice, showEvents, clearAnim, skip: clearFx, scheduleTurn, setPlaybackSpeed } = useBattleFx(getSpeed, getBattle, getEffectsOn)

  const dispatch = useCallback((action: Parameters<typeof sessionReducer>[1]) => {
    const previous = stateRef.current
    const next = sessionReducer(previous, action)
    // Capture completed runs, or an intentional exit/new battle, without
    // changing results or saving over another account's cloud data.
    const leaving = next.state.record !== previous.record && ['start-battle', 'start-seeded', 'start-tutorial'].includes(action.type)
      || next.state.screen === 'home' && previous.screen !== 'home'
    if (isFlagOn('multiplayer') && leaving && previous.record && previous.battle && previous.record.steps.length) {
      try { captureSoloReplay(localStorage, previous.record, previous.battle) } catch { /* offline storage unavailable */ }
    }
    if (isFlagOn('multiplayer') && next.state.record !== previous.record && next.state.record && next.state.battle && ['won', 'lost', 'escaped'].includes(next.state.battle.phase)) {
      try { captureSoloReplay(localStorage, next.state.record, next.state.battle) } catch { /* offline storage unavailable */ }
    }
    stateRef.current = next.state
    setState(next.state)
    if (action.type === 'start-battle') clearAnim()
    if (next.events.length) showEvents(next.events)
  }, [showEvents, clearAnim])

  useEffect(() => {
    if (!saveReady) return
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') dispatch({ type: 'profile-time', seconds: 15 })
    }, 15000)
    return () => clearInterval(timer)
  }, [saveReady, dispatch])
  useEffect(() => { document.documentElement.dataset.profileAccent = state.profile.accent ?? '' }, [state.profile.accent])
  useEffect(() => { setMuted(state.muted) }, [state.muted])
  useEffect(() => { writeSpeeds(state.speeds); setPlaybackSpeed(state.speeds[state.mode]) }, [state.speeds, state.mode, setPlaybackSpeed])
  useEffect(() => {
    document.documentElement.dataset.textSize = state.prefs.textSize
    document.documentElement.dataset.motion = state.prefs.motion
    document.documentElement.dataset.contrast = state.prefs.highContrast ? 'high' : 'normal'
    document.documentElement.dataset.readingFont = state.prefs.readingFont ? 'on' : 'off'
    document.documentElement.dataset.colourPalette = state.prefs.colourPalette
    document.documentElement.dataset.fx = state.prefs.effectsOn ? 'on' : 'off'
  }, [state.prefs.textSize, state.prefs.motion, state.prefs.highContrast, state.prefs.readingFont, state.prefs.colourPalette, state.prefs.effectsOn])
  useEffect(() => {
    const choice = qualityFromQuery(window.location.search) ?? state.prefs.quality
    const apply = (tier: string) => { document.documentElement.dataset.quality = tier }
    if (choice !== 'auto') { apply(choice); return }
    return observeAutoQuality(apply, state.screen === 'battle')
  }, [state.prefs.quality, state.prefs.motion, state.screen])
  useEffect(() => installAudioUnlock(), [])
  useEffect(() => subscribeAudioSettings(() => setAudioTick((tick) => tick + 1)), [])
  useEffect(() => {
    setAudioTheme(state.theme)
    document.documentElement.dataset.theme = state.theme
    if (stateRef.current.musicOn) { stopMusic(); startMusic() }
  }, [state.theme])
  useEffect(() => { if (state.musicOn) startMusic(); else stopMusic() }, [state.musicOn])
  useEffect(() => {
    syncMusic({ screen: state.screen === 'shop' ? state.shopReturn : state.screen, mode: state.mode, battle: state.battle })
  }, [state.screen, state.shopReturn, state.mode, state.battle, state.musicOn])
  useEffect(() => () => stopMusic(), [])
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('perf') != null) return
    let cancel = false
    void (async () => {
      const adapter = await openSaveAdapter()
      if (cancel) return
      adapterRef.current = adapter
      const legacy = typeof localStorage === 'undefined' ? null : localStorage
      const result = await loadGame(adapter, legacy)
      if (cancel) return
      applyAudioSettings(result.document.settings.audio)
      configureTelemetry({ optedIn: result.document.settings.telemetryOptIn })
      dispatch({ type: 'hydrate', progress: result.document.progress, settings: result.document.settings, bestiary: result.document.bestiary })
      recordEvent({ name: 'session_boot' })
      setSaveDoc(result.document)
      setSaveNotice(result.notice)
      setSaveReady(true)
    })()
    return () => { cancel = true }
  }, [dispatch])
  useEffect(() => {
    const battle = state.battle
    if (battle?.phase === 'won' && state.mode === 'waves' && wonStamp.current !== battle.battleId) {
      wonStamp.current = battle.battleId
      setAutosaveAt(Date.now())
    }
  }, [state.battle, state.mode])
  useEffect(() => {
    if (!saveReady) return
    const adapter = adapterRef.current
    if (!adapter) return
    const progress: SaveProgress = {
      profile: state.profile, bonds:state.bonds, seenPersonas:state.seenPersonas, recruited:state.recruited, palace: state.palace,mementos:state.mementos,mementosMeta:state.mementosMeta,challenge:state.challenge,challengeBests:state.challengeBests, wallet: state.wallet, team: state.team, mode: state.mode, difficulty: state.difficulty, difficultyRules: state.difficultyRules, bossId: state.bossId, wave: state.wave,
      personaXp: state.personaXp, thiefXp: state.thiefXp, compendium: state.compendium, teamPresets: state.teamPresets, jokerPersonaId: state.jokerPersonaId, jokerStockIds: state.jokerStockIds, jokerSkillIds: state.jokerSkillIds,
    }
    const settings = packSettings(state)
    setSaveDoc((current) => {
      if (!current) return current
      let next = withLiveState(current, progress, settings, state.bestiary)
      if (autosaveAt > 0 && next.autosave?.savedAt !== autosaveAt) next = stampAutosave(next, autosaveAt)
      if (exportSave(next) === exportSave(current)) return current
      return next
    })
  }, [saveReady, state.wallet, state.team, state.teamPresets, state.jokerPersonaId, state.jokerStockIds, state.jokerSkillIds, state.palace,state.bonds,state.seenPersonas,state.recruited,state.mementos,state.mementosMeta,state.challenge,state.challengeBests,state.mode, state.difficulty, state.difficultyRules, state.bossId, state.wave, state.personaXp, state.thiefXp, state.compendium, state.profile, state.theme, state.muted, state.musicOn, state.telemetryOptIn, state.prefs, state.bestiary, autosaveAt, audioTick])
  useEffect(() => {
    const adapter = adapterRef.current
    if (!saveReady || !saveDoc || !adapter) return
    const doc = saveDoc
    writeChain.current = writeChain.current.then(() => writeSave(adapter, doc))
  }, [saveReady, saveDoc])

  // `?perf=<seed>` starts one seeded quick battle for the headless harness.
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('perf')
    if (raw == null) return
    const seed = Number(raw)
    if (!Number.isInteger(seed) || seed < 0) return
    dispatch({ type: 'start-seeded', seed, partyIds: ['joker', 'skull', 'panther', 'mona'] })
  }, [dispatch])

  useEffect(() => {
    const battle = state.battle
    if (!battle || battle.phase !== 'enemy' || state.screen !== 'battle') return
    return scheduleTurn('enemy-turn', 1250, () => dispatch({ type: 'enemy-turn' }))
  }, [state.battle, state.speeds, state.mode, state.screen, dispatch, scheduleTurn])

  // Auto-battle: one party move per tick. Enemy turns keep their own timer above.
  useEffect(() => {
    const battle = state.battle
    if (!state.auto.enabled || !battle || state.screen !== 'battle') return
    if (battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'escaped') {
      dispatch({ type: 'auto-stop', reason: 'ended' })
      return
    }
    if (battle.phase !== 'player' && battle.phase !== 'holdup') return
    return scheduleTurn('auto-step', 700, () => dispatch({ type: 'auto-step' }))
  }, [state.battle, state.auto.enabled, state.screen, state.speeds, state.mode, dispatch, scheduleTurn])

  useEffect(() => {
    const battle = state.battle
    if (!battle || (state.mode==='palace'||state.mode==='mementos'||state.mode==='challenge')) return
    dispatch({ type: 'sync-items', items: battle.items })
  }, [state.battle?.items, dispatch]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const battle = state.battle
    if (!battle || (state.mode==='palace'||state.mode==='mementos'||state.mode==='challenge')) return
    if (creditedRef.current.battleId !== battle.battleId) creditedRef.current = { battleId: battle.battleId, yen: 0 }
    const delta = battle.stats.yenEarned - creditedRef.current.yen
    if (delta > 0) {
      creditedRef.current.yen = battle.stats.yenEarned
      dispatch({ type: 'credit-yen', delta })
    }
  }, [state.battle, dispatch])

  useEffect(() => {
    const record = state.record
    const battle = state.battle
    if (!record || !battle) {
      setDebugContext({ battle: null })
      return
    }
    setDebugContext({
      battle: {
        seed: record.setup.seed,
        partyIds: record.setup.partyIds,
        enemyIds: record.setup.enemyIds,
        difficulty: record.setup.difficulty,
        steps: record.steps,
        stateHash: hashState(battle),
        contentVersion: battle.contentVersion || CONTENT_VERSION,
      },
    })
    if (telemetryBattleRef.current !== battle.battleId) {
      telemetryBattleRef.current = battle.battleId
      telemetryFinishedRef.current = ''
      recordEvent({ name: 'battle_started', mode: state.mode, difficulty: state.difficulty })
    }
    if (
      (battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'escaped')
      && telemetryFinishedRef.current !== battle.battleId
    ) {
      telemetryFinishedRef.current = battle.battleId
      recordEvent({
        name: 'battle_finished',
        mode: state.mode,
        difficulty: state.difficulty,
        outcome: battle.phase,
      })
    }
  }, [state.battle, state.record, state.mode, state.difficulty])

  // Choose the actual next wave's seed once, while playing the current wave.
  // The same seed is consumed on Next Wave; never prefetch an arbitrary roster.
  const currentBattleId = state.battle?.battleId
  useEffect(() => {
    if (state.mode !== 'waves' || state.screen !== 'battle' || !currentBattleId) return
    const current = stateRef.current
    let prep = wavePrep.current
    if (!prep || prep.battleId !== currentBattleId || prep.wave !== state.wave + 1) {
      prep = { battleId: currentBattleId, wave: state.wave + 1, seed: Math.floor(Math.random() * 2 ** 31) }
      wavePrep.current = prep
    }
    let active = true
    const selectedId = prep.battleId
    void preloadImages(nextWaveArtUrls(enemyIdsFor(current, 'waves', prep.wave, prep.seed)), undefined, 1, true)
      .then(() => { if (active) setPreparedFor(selectedId) })
    return () => { active = false }
  }, [currentBattleId, state.mode, state.screen, state.wave])

  const startBattle = useCallback<StartBattle>((nextMode, nextWave, carry, recruited, preview = false) => {
    const prep = wavePrep.current
    const usePrepared = nextMode === 'waves' && prep && prep.battleId === stateRef.current.battle?.battleId && prep.wave === nextWave
    dispatch({
      type: 'start-battle',
      mode: nextMode,
      wave: nextWave,
      seed: usePrepared ? prep.seed : Math.floor(Math.random() * 2 ** 31),
      carry,
      recruited,
      preview,
    })
  }, [dispatch])

  const skipFx = useCallback(() => {
    clearFx()
    if (stateRef.current.battle?.phase === 'enemy') dispatch({ type: 'enemy-turn' })
    clearFx()
  }, [dispatch, clearFx])

  const doAction = useCallback((action: Action) => {
    if (stateRef.current.auto.enabled) dispatch({ type: 'auto-stop', reason: 'manual' })
    dispatch({ type: 'apply', action })
  }, [dispatch])
  const requestAction = useCallback((action: Action) => {
    if (stateRef.current.auto.enabled) dispatch({ type: 'auto-stop', reason: 'manual' })
    dispatch({ type: 'request-action', action })
  }, [dispatch])
  const toggleInspect = useCallback((uid: string) => dispatch({ type: 'toggle-inspect', uid }), [dispatch])

  const api = useMemo<SessionApi>(() => ({
    ...state,
    popups,
    banner,
    anim,
    juice,
    speed: state.speeds[state.mode],
    setSpeed: (speed) => dispatch({ type: 'set-speed', speed }),
    cycleSpeed: () => dispatch({ type: 'set-speed', speed: nextSpeed(stateRef.current.speeds[stateRef.current.mode]) }),
    skipFx,
    startBattle,
    startChallenge:(kind)=>dispatch({type:'start-challenge',kind,date:new Date().toISOString().slice(0,10)}),
    openChallenge:()=>dispatch({type:'open-challenge'}),
    resumeChallenge:()=>dispatch({type:'resume-challenge'}),
    startMementos:(persona)=>dispatch({type:'start-mementos',seed:Date.now()>>>0,persona}),
    openMementos:()=>dispatch({type:'open-mementos'}),
    mementosEnter:()=>dispatch({type:'mementos-enter'}),
    mementosComplete:()=>{dispatch({type:'mementos-complete'});const run=stateRef.current.mementos?.run;if(run?.phase==='lost')recordEvent({name:'mementos_depth',depth:run.depth,outcome:'lost'})},
    mementosRest:()=>dispatch({type:'mementos-rest'}),
    mementosBuy:(itemId)=>dispatch({type:'mementos-buy',itemId}),
    mementosDepth:(relicId,exit)=>{const old=stateRef.current.mementos?.run.deepestCleared??0;dispatch({type:'mementos-depth',relicId,exit});const run=stateRef.current.mementos?.run;if(run&&run.deepestCleared>old)recordEvent({name:'mementos_depth',depth:run.deepestCleared,outcome:run.phase})},
    startPalace: () => dispatch({type:'start-palace',seed:Date.now()>>>0}),
    openPalace: () => dispatch({type:'open-palace'}),
    palaceEnter: () => dispatch({type:'palace-enter'}),
    palaceRoom: (choice) => dispatch({type:'palace-room',choice}),
    palacePersona: (personaId) => dispatch({type:'palace-persona',personaId}),
    palaceBuy: (itemId) => dispatch({type:'palace-buy',itemId}),
    palaceComplete: () => dispatch({type:'palace-complete'}),
    nextWaveArtReady: state.mode !== 'waves' || preparedFor === currentBattleId,
    doAction,
    requestAction,
    goBack: () => dispatch({ type: 'go-back' }),
    confirmYes: () => dispatch({ type: 'confirm-yes' }),
    confirmNo: () => dispatch({ type: 'confirm-no' }),
    rememberChoice: (actorId, choice) => dispatch({ type: 'remember', actorId, ...choice }),
    setPrefs: (prefs) => dispatch({ type: 'set-prefs', prefs }),
    forgetSpecies: (defId) => dispatch({ type: 'forget-species', defId }),
    forgetBestiary: () => dispatch({ type: 'forget-bestiary' }),
    dismissTip: () => dispatch({ type: 'dismiss-tip' }),
    resetTips: () => dispatch({ type: 'reset-tips' }),
    startTutorial: () => dispatch({ type: 'start-tutorial' }),
    endTutorial: () => dispatch({ type: 'end-tutorial' }),
    resetSaveData: () => {
      const fresh = freshDocument()
      applyAudioSettings(fresh.settings.audio)
      configureTelemetry({ optedIn: fresh.settings.telemetryOptIn })
      setSaveDoc(fresh)
      dispatch({ type: 'hydrate', progress: fresh.progress, settings: fresh.settings, bestiary: emptyBestiary() })
      dispatch({ type: 'set-theme', theme: fresh.settings.theme })
      dispatch({ type: 'set-muted', muted: false })
      dispatch({ type: 'set-music', musicOn: false })
      dispatch({ type: 'set-screen', screen: 'home' })
      setSaveNotice('Save data reset.')
    },
    startAuto: () => dispatch({ type: 'auto-start' }),
    stopAuto: () => dispatch({ type: 'auto-stop', reason: 'manual' }),
    setAutoConfig: (config) => dispatch({ type: 'auto-config', config }),
    buy: (itemId) => { setAutosaveAt(Date.now()); dispatch({ type: 'buy', itemId }); playSfx('select') },
    sell: (itemId) => { setAutosaveAt(Date.now()); dispatch({ type: 'sell', itemId }); playSfx('select') },
    equip: (ownerId, itemId) => { setAutosaveAt(Date.now()); dispatch({ type: 'equip', ownerId, itemId }); playSfx('select') },
    unequip: (ownerId, slot) => { setAutosaveAt(Date.now()); dispatch({ type: 'unequip', ownerId, slot }); playSfx('select') },
    toggleTeam: (id) => { playSfx('select'); dispatch({ type: 'toggle-team', id }) },
    setJokerLoadout: (jokerPersonaId, jokerStockIds, jokerSkillIds) => dispatch({type:'set-joker-loadout', jokerPersonaId, jokerStockIds, jokerSkillIds}),
    applyTeamCode: (code) => {
      try {
        const safe = parseTeamCode(JSON.stringify(code))
        const owned = new Set(['arsene',...stateRef.current.recruited.filter(card=>card.ownerDefId==='joker').map(card=>card.shadowId)])
        if((safe.jokerPersonaId&&!owned.has(safe.jokerPersonaId))||safe.jokerStockIds?.some(id=>!owned.has(id)))return 'This team uses a Persona not in your stock. Recruit or recall it first.'
        const skills = safe.jokerPersonaId ? stateRef.current.personaXp[safe.jokerPersonaId]?.skills ?? PERSONA_BY_ID[safe.jokerPersonaId]?.skills ?? [] : []
        if (safe.jokerSkillIds?.some(id => !skills.includes(id))) return 'This team uses a skill you have not learned.'
        const wallet = applyTeamEquipment(stateRef.current.wallet, safe)
        dispatch({ type: 'set-team-and-wallet', team: safe.team, wallet, jokerPersonaId: safe.jokerPersonaId, jokerStockIds: safe.jokerStockIds, jokerSkillIds: safe.jokerSkillIds })
        return null
      } catch (error) { return error instanceof Error ? error.message : 'Could not apply team.' }
    },
    saveTeamPreset: (name, code) => dispatch({ type: 'save-team-preset', preset: { name, code } }),
    deleteTeamPreset: (name) => dispatch({ type: 'delete-team-preset', name }),
    setMode: (mode) => dispatch({ type: 'set-mode', mode }),
    setDifficultyRules: (rules) => dispatch({ type: 'set-difficulty-rules', rules }),
    setDifficulty: (difficulty) => dispatch({ type: 'set-difficulty', difficulty }),
    setBossId: (bossId) => dispatch({ type: 'set-boss', bossId }),
    setTheme: (theme) => dispatch({ type: 'set-theme', theme }),
    setMutedUi: (muted) => dispatch({ type: 'set-muted', muted }),
    toggleMusic: () => dispatch({ type: 'set-music', musicOn: !stateRef.current.musicOn }),
    setTelemetryOptIn: (optIn) => {
      configureTelemetry({ optedIn: optIn })
      dispatch({ type: 'set-telemetry', telemetryOptIn: optIn })
    },
    setMenu: (menu, clearPending) => dispatch({ type: 'set-menu', menu, clearPending }),
    setPending: (pending) => dispatch({ type: 'set-pending', pending }),
    toggleInspect,
    closeInspect: () => dispatch({ type: 'close-inspect' }),
    setNegotiateTargetUid: (uid) => dispatch({ type: 'set-negotiate-target', uid }),
    setShareNote: (note) => dispatch({ type: 'set-share-note', note }),
    setProfileTitle: (title) => dispatch({ type: 'profile-title', title }),
    setProfileAccent: (accent) => dispatch({ type: 'profile-accent', accent }),
    setProfileBackdrop: (backdrop) => dispatch({ type: 'profile-backdrop', backdrop }),
    dismissAchievements: () => dispatch({ type: 'dismiss-achievements' }),
    setScreen: (screen) => dispatch({ type: 'set-screen', screen }),
    recallPersona: (shadowId) => dispatch({ type: 'recall-persona', shadowId }),
    fusePersonas: (request) => dispatch({ type: 'fuse-personas', request }),
    retirePersona: (id) => dispatch({ type: 'retire-persona', id }),
    saveDoc,
    saveReady,
    saveNotice,
    setSaveNotice,
    markAutosave: () => setAutosaveAt(Date.now()),
    saveSlot: (index) => {
      const progress: SaveProgress = {
        profile: stateRef.current.profile, bonds: stateRef.current.bonds, seenPersonas: stateRef.current.seenPersonas, recruited: stateRef.current.recruited, palace: stateRef.current.palace,mementos:stateRef.current.mementos,mementosMeta:stateRef.current.mementosMeta,challenge:stateRef.current.challenge,challengeBests:stateRef.current.challengeBests, wallet: stateRef.current.wallet, team: stateRef.current.team, mode: stateRef.current.mode,
        difficulty: stateRef.current.difficulty, difficultyRules: stateRef.current.difficultyRules, bossId: stateRef.current.bossId, wave: stateRef.current.wave,
        personaXp: stateRef.current.personaXp, thiefXp: stateRef.current.thiefXp, compendium: stateRef.current.compendium, teamPresets: stateRef.current.teamPresets, jokerPersonaId: stateRef.current.jokerPersonaId, jokerStockIds: stateRef.current.jokerStockIds, jokerSkillIds: stateRef.current.jokerSkillIds,
      }
      const settings = packSettings(stateRef.current)
      setSaveDoc((current) => (current ? writeSlot(withLiveState(current, progress, settings, stateRef.current.bestiary), index, Date.now()) : current))
      setSaveNotice(`Saved slot ${index + 1}.`)
      playSfx('select')
    },
    loadSlot: (index) => {
      const slot = saveDoc?.slots[index]
      if (!slot) return
      dispatch({ type: 'hydrate', progress: slot.progress, settings: packSettings(stateRef.current), bestiary: saveDoc?.bestiary })
      setSaveNotice(`Loaded slot ${index + 1}.`)
      playSfx('select')
    },
    deleteSlot: (index) => {
      setSaveDoc((current) => (current ? clearSlot(current, index) : current))
      setSaveNotice(`Deleted slot ${index + 1}.`)
      playSfx('select')
    },
    downloadSave: () => {
      if (!saveDoc) return
      const url = URL.createObjectURL(new Blob([exportSave(saveDoc)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'one-more-save.json'
      link.click()
      URL.revokeObjectURL(url)
    },
    getSyncDocument: () => {
      if (!saveReady || !saveDoc) return null
      const live = stateRef.current
      const progress: SaveProgress = { wallet: live.wallet, team: live.team, mode: live.mode, difficulty: live.difficulty, bossId: live.bossId, wave: live.wave, personaXp: live.personaXp, thiefXp: live.thiefXp, compendium: live.compendium }
      const next = withLiveState(saveDoc, progress, packSettings(live), live.bestiary)
      return autosaveAt > 0 && next.autosave?.savedAt !== autosaveAt ? stampAutosave(next, autosaveAt) : next
    },
    applySyncedSave: (document) => {
      if (!saveReady || ['battle', 'preview', 'hotseat', 'lobby', 'online', 'raid'].includes(stateRef.current.screen)) return false
      setAutosaveAt(0)
      applyAudioSettings(document.settings.audio)
      configureTelemetry({ optedIn: document.settings.telemetryOptIn })
      setSaveDoc(document)
      dispatch({ type: 'hydrate', progress: document.progress, settings: document.settings, bestiary: document.bestiary })
      return true
    },
    importSaveText: (text) => {
      try {
        const imported = importSave(text)
        applyAudioSettings(imported.settings.audio)
        configureTelemetry({ optedIn: imported.settings.telemetryOptIn })
        setSaveDoc(imported)
        dispatch({ type: 'hydrate', progress: imported.progress, settings: imported.settings, bestiary: imported.bestiary })
        setSaveNotice('Save imported.')
        return null
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not import that file.'
        setSaveNotice(message)
        return message
      }
    },
  }), [state, popups, banner, anim, juice, skipFx, startBattle, preparedFor, currentBattleId, dispatch, doAction, requestAction, toggleInspect, saveDoc, saveReady, saveNotice, autosaveAt])

  return <SessionContext.Provider value={api}>{children}</SessionContext.Provider>
}

export function useSession(): SessionApi {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside SessionProvider')
  return value
}
