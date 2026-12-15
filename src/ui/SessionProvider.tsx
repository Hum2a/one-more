import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { playSfx, setAudioTheme, setMuted, startMusic, stopMusic } from '../lib/audio'
import { saveTheme } from '../lib/theme'
import type { Action, BattleState } from '../engine'
import { initialSession, sessionReducer, type SessionState } from './sessionReducer'
import type { Mode, Pending } from './types'
import { useBattleFx } from './useBattleFx'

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
  startBattle: StartBattle
  doAction: (action: Action) => void
  buy: (itemId: string) => void
  toggleTeam: (id: string) => void
  setMode: (mode: Mode) => void
  setDifficulty: (difficulty: SessionState['difficulty']) => void
  setBossId: (bossId: SessionState['bossId']) => void
  setTheme: (theme: SessionState['theme']) => void
  setMutedUi: (muted: boolean) => void
  toggleMusic: () => void
  setMenu: (menu: SessionState['menu'], clearPending?: boolean) => void
  setPending: (pending: Pending | null) => void
  toggleInspect: (uid: string) => void
  closeInspect: () => void
  setNegotiateTargetUid: (uid: string) => void
  setShareNote: (note: string) => void
  setScreen: (screen: SessionState['screen']) => void
}

const SessionContext = createContext<SessionApi | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(initialSession)
  const stateRef = useRef(state)
  const creditedRef = useRef<{ battleId: string; yen: number }>({ battleId: '', yen: 0 })
  const { popups, banner, anim, showEvents, clearAnim } = useBattleFx()

  const dispatch = useCallback((action: Parameters<typeof sessionReducer>[1]) => {
    const next = sessionReducer(stateRef.current, action)
    stateRef.current = next.state
    setState(next.state)
    if (action.type === 'start-battle') clearAnim()
    if (next.events.length) showEvents(next.events)
  }, [showEvents, clearAnim])

  useEffect(() => { setMuted(state.muted); localStorage.setItem('one-more:muted', state.muted ? '1' : '0') }, [state.muted])
  useEffect(() => {
    setAudioTheme(state.theme)
    saveTheme(state.theme)
    document.documentElement.dataset.theme = state.theme
    if (stateRef.current.musicOn) { stopMusic(); startMusic() }
  }, [state.theme])
  useEffect(() => { if (state.musicOn) startMusic(); else stopMusic() }, [state.musicOn])
  useEffect(() => { try { localStorage.setItem('one-more:wallet', JSON.stringify(state.wallet)) } catch { /* ignore */ } }, [state.wallet])
  useEffect(() => () => stopMusic(), [])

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
    if (!battle || battle.phase !== 'enemy') return
    const timer = window.setTimeout(() => dispatch({ type: 'enemy-turn' }), 1250)
    return () => window.clearTimeout(timer)
  }, [state.battle, dispatch])

  useEffect(() => {
    const battle = state.battle
    if (!battle) return
    dispatch({ type: 'sync-items', items: battle.items })
  }, [state.battle?.items, dispatch]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const battle = state.battle
    if (!battle) return
    if (creditedRef.current.battleId !== battle.battleId) creditedRef.current = { battleId: battle.battleId, yen: 0 }
    const delta = battle.stats.yenEarned - creditedRef.current.yen
    if (delta > 0) {
      creditedRef.current.yen = battle.stats.yenEarned
      dispatch({ type: 'credit-yen', delta })
    }
  }, [state.battle, dispatch])

  const startBattle = useCallback<StartBattle>((nextMode, nextWave, carry, recruited = [], preview = false) => {
    dispatch({
      type: 'start-battle',
      mode: nextMode,
      wave: nextWave,
      seed: Math.floor(Math.random() * 2 ** 31),
      carry,
      recruited,
      preview,
    })
  }, [dispatch])

  const api = useMemo<SessionApi>(() => ({
    ...state,
    popups,
    banner,
    anim,
    startBattle,
    doAction: (action) => dispatch({ type: 'apply', action }),
    buy: (itemId) => { dispatch({ type: 'buy', itemId }); playSfx('select') },
    toggleTeam: (id) => { playSfx('select'); dispatch({ type: 'toggle-team', id }) },
    setMode: (mode) => dispatch({ type: 'set-mode', mode }),
    setDifficulty: (difficulty) => dispatch({ type: 'set-difficulty', difficulty }),
    setBossId: (bossId) => dispatch({ type: 'set-boss', bossId }),
    setTheme: (theme) => dispatch({ type: 'set-theme', theme }),
    setMutedUi: (muted) => dispatch({ type: 'set-muted', muted }),
    toggleMusic: () => dispatch({ type: 'set-music', musicOn: !stateRef.current.musicOn }),
    setMenu: (menu, clearPending) => dispatch({ type: 'set-menu', menu, clearPending }),
    setPending: (pending) => dispatch({ type: 'set-pending', pending }),
    toggleInspect: (uid) => dispatch({ type: 'toggle-inspect', uid }),
    closeInspect: () => dispatch({ type: 'close-inspect' }),
    setNegotiateTargetUid: (uid) => dispatch({ type: 'set-negotiate-target', uid }),
    setShareNote: (note) => dispatch({ type: 'set-share-note', note }),
    setScreen: (screen) => dispatch({ type: 'set-screen', screen }),
  }), [state, popups, banner, anim, startBattle, dispatch])

  return <SessionContext.Provider value={api}>{children}</SessionContext.Provider>
}

export function useSession(): SessionApi {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside SessionProvider')
  return value
}
