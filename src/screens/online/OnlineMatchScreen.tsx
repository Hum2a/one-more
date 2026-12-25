import { useEffect, useRef, useState } from 'react'
import type { Action } from '../../engine/types'
import { CONTENT_HASH, CONTENT_VERSION } from '../../game/data'
import { isFlagOn } from '../../lib/flags'
import { BrowserMatchDriver, initialMatchDriverState, type MatchSocket } from '../../multiplayer/browserMatchDriver'
import { readOnlineBoard, type OnlineUnit } from '../../multiplayer/onlineBoard'
import './online.css'

export interface OnlineMatchScreenProps {
  /** Real host must supply a verified, authenticated factory. No URL or token is inferred. */
  createSocket?: () => MatchSocket
  enabled?: boolean
  onExit(): void
  onRematch?: () => void | Promise<void>
}
function Units({ units, title, select, selected, disabled }: { units: OnlineUnit[]; title: string; select?: (id: string) => void; selected?: string; disabled?: boolean }) {
  return <section className="online-team" aria-label={title}><h2>{title}</h2><ul>{units.map(unit => <li key={unit.uid}>
    {select ? <button type="button" className="online-unit" disabled={disabled || unit.hp === 0} aria-pressed={selected === unit.uid} onClick={() => select(unit.uid)}>
      <strong>{unit.name}</strong><span>{unit.hp}/{unit.maxHp} HP{unit.down ? ' · Down' : ''}{unit.guarding ? ' · Guarding' : ''}</span>
    </button> : <div className="online-unit"><strong>{unit.name}</strong><span>{unit.hp}/{unit.maxHp} HP{unit.down ? ' · Down' : ''}{unit.guarding ? ' · Guarding' : ''}</span></div>}
    <progress aria-label={`${unit.name} health`} value={unit.hp} max={unit.maxHp}/>
  </li>)}</ul></section>
}

/** Opt-in presentation; only mount with an authenticated injected socket. */
export function OnlineMatchScreen({ createSocket, enabled = isFlagOn('multiplayer'), onExit, onRematch }: OnlineMatchScreenProps) {
  const driver = useRef<BrowserMatchDriver | null>(null)
  const [state, setState] = useState(initialMatchDriverState)
  const [now, setNow] = useState(Date.now)
  const [target, setTarget] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [retry, setRetry] = useState(0)
  const [rematchRequested, setRematchRequested] = useState(false)
  const [rematchError, setRematchError] = useState('')
  const board = readOnlineBoard(state.snapshot)
  useEffect(() => {
    if (!enabled || !createSocket) return
    const next = new BrowserMatchDriver({ createSocket, contentVersion: CONTENT_VERSION, contentHash: CONTENT_HASH, onChange: setState })
    driver.current = next; setState(initialMatchDriverState()); setTarget(''); setConfirm(false)
    next.start()
    const handleOnline = () => next.resume()
    const handleVisibility = () => { if (document.visibilityState === 'visible') next.resume() }
    window.addEventListener('online', handleOnline); document.addEventListener('visibilitychange', handleVisibility)
    const tick = window.setInterval(() => setNow(Date.now()), 250)
    return () => { window.removeEventListener('online', handleOnline); document.removeEventListener('visibilitychange', handleVisibility); window.clearInterval(tick); next.stop(); if (driver.current === next) driver.current = null }
  }, [createSocket, enabled, retry])
  const deadline = state.snapshot?.timerDeadlineMs
  const seconds = deadline === undefined ? null : Math.max(0, Math.ceil((deadline - now - state.serverClockOffsetMs) / 1000))
  const mine = !!board && board.activePlayer === board.viewer
  const stale = state.status !== 'connected'
  const canAct = !!(board && mine && !board.handedOff && !board.paused && !board.winner && !stale && !state.pending && deadline !== undefined && seconds !== 0)
  const selected = board?.opponentUnits.find(unit => unit.uid === target && unit.hp > 0)
  const exit = () => { driver.current?.stop(); onExit() }
  const requestRematch = async () => { if (!onRematch || rematchRequested) return; setRematchRequested(true); setRematchError(''); try { await onRematch() } catch { setRematchRequested(false); setRematchError('Rematch request failed. Try again.') } }
  const action = (intent: Action) => { if (canAct && driver.current?.action(intent)) setTarget('') }
  if (!enabled || !createSocket) return <main className="online-match"><h1>Online matches</h1><p>Online play is not available for this session.</p><button type="button" onClick={onExit}>Back</button></main>
  return <main className="online-match">
    <header><h1>Online match</h1><button type="button" onClick={exit}>Exit</button></header>
    <section className="online-status" aria-label="Connection status"><p role="status">Connection: <strong>{state.status}</strong>{state.pending ? ' · Confirming action' : ''}</p><p>Latency: {state.latencyMs === null ? 'Awaiting heartbeat' : `${state.latencyMs} ms`}</p>
      {board?.peerConnected !== null && board && <p>Opponent: {board.peerConnected ? 'Connected' : 'Waiting to reconnect'}</p>}
      {state.message && <p role="alert">{state.message}</p>}
      {state.status === 'closed' && !board?.winner && <button type="button" onClick={() => setRetry(r => r + 1)}>Reconnect</button>}
      {stale && board && <p>Showing the last confirmed state. Commands are disabled until the server reconnects.</p>}
    </section>
    {board ? <>
      <p>Round {board.round}/{board.maxRounds} · {board.viewer.toUpperCase()} · {mine ? 'Your turn' : 'Opponent turn'}</p>
      <p role="timer" aria-label="Server turn timer">{board.paused ? 'Clock paused during reconnection' : stale || seconds === null ? 'Awaiting server clock' : `${seconds} seconds remaining (server estimate)`}</p>
      <p>Time bank: {Math.ceil(board.timeBankMs / 1000)}s · State version {state.snapshot?.stateVersion}</p>
      {board.winner ? <section className="online-result" aria-label="Match result"><h2>{board.winner === 'draw' ? 'Draw' : board.winner === board.viewer ? 'You won' : 'You lost'}</h2><p>Result: {board.reason ?? 'Confirmed by server'}</p><button type="button" disabled={!onRematch || rematchRequested} onClick={() => { void requestRematch() }}>{rematchRequested ? 'Rematch requested' : 'Request rematch'}</button>{rematchError && <p role="alert">{rematchError}</p>}{!onRematch && <p>A new room must be provided by the authenticated host.</p>}</section> : board.handedOff ? <p>Waiting for both players to be ready.</p> : <div className="online-board">
        <Units units={board.selfUnits} title="Your team"/><Units units={board.opponentUnits} title="Opponent team" select={setTarget} selected={target} disabled={!canAct}/>
        <section className="online-command" aria-label="Online commands"><button type="button" disabled={!canAct || !selected} onClick={() => selected && action({ type: 'attack', targetUid: selected.uid })}>Attack</button><button type="button" disabled={!canAct} onClick={() => action({ type: 'guard' })}>Guard</button>{board.canAllOut && <button type="button" disabled={!canAct} onClick={() => action({ type: 'all-out' })}>All-Out</button>}</section>
      </div>}
      {!board.winner && <section className="online-command" aria-label="Forfeit match">{confirm ? <><p>Forfeit this match? This submits the loss to the server.</p><button type="button" disabled={stale || state.pending} onClick={() => { driver.current?.forfeit(); setConfirm(false) }}>Confirm forfeit</button><button type="button" onClick={() => setConfirm(false)}>Cancel</button></> : <button type="button" disabled={stale || state.pending || board.handedOff} onClick={() => setConfirm(true)}>Forfeit</button>}</section>}
      <section className="online-log" aria-label="Authoritative battle events" aria-live="polite"><h2>Battle events</h2>{state.events.length ? <ol>{state.events.map((event, index) => <li key={`${event.kind}-${index}`}>{event.text}</li>)}</ol> : <p>{board.lastLog ?? 'Waiting for battle events.'}</p>}</section>
    </> : <p>{state.snapshot ? 'Server board data could not be verified. Commands remain disabled.' : 'Waiting for a confirmed match snapshot.'}</p>}
  </main>
}
