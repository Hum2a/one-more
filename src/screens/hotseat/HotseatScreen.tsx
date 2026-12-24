import { useEffect, useState } from 'react'
import {
  HOTSEAT_TURN_SECONDS,
  applyHotseatAction,
  createHotseatMatch,
  hashHotseatState,
  redactHotseatFor,
  type HotseatState,
} from '../../multiplayer'

const DEFAULT_P1 = ['joker', 'skull', 'panther', 'mona']
const DEFAULT_P2 = ['fox', 'queen', 'noir', 'crow']

export interface HotseatScreenProps {
  onExit: () => void
  initialSeed?: number
}

/**
 * Local hot-seat PvP screen (MP 04 / #101).
 * Works completely offline, uses a strict pass-the-device privacy gate between
 * every turn, and supports keyboard and touch controls (>= 44px targets).
 */
export function HotseatScreen({ onExit, initialSeed = 1337 }: HotseatScreenProps) {
  const [seed, setSeed] = useState(initialSeed)
  const [state, setState] = useState<HotseatState>(() =>
    createHotseatMatch({ seed: initialSeed, p1Team: DEFAULT_P1, p2Team: DEFAULT_P2 }),
  )
  const [secondsLeft, setSecondsLeft] = useState(HOTSEAT_TURN_SECONDS)

  const view = redactHotseatFor(state, state.activePlayer)
  const actor = view.selfUnits.find((u) => u.hp > 0)
  const firstTarget = view.opponentUnits.find((u) => u.hp > 0)

  useEffect(() => {
    setSecondsLeft(view.turnSeconds)
  }, [state.stateVersion, state.activePlayer, view.turnSeconds])

  useEffect(() => {
    if (state.winner !== null || state.handedOff) return
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setState((curr) => applyHotseatAction(curr, { type: 'timeout' }))
          return view.turnSeconds
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [state.winner, state.handedOff, state.stateVersion, view.turnSeconds])

  const startRematch = () => {
    const nextSeed = (seed + 1) >>> 0
    setSeed(nextSeed)
    setState(createHotseatMatch({ seed: nextSeed, p1Team: DEFAULT_P1, p2Team: DEFAULT_P2 }))
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-4 p-4 text-white">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/20 bg-black/70 p-3">
        <div>
          <h1 className="text-lg font-bold tracking-wide">Hot-Seat PvP</h1>
          <p className="text-xs text-white/70">
            Round {view.round} / {view.maxRounds} · Active: {view.activePlayer.toUpperCase()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!state.handedOff && state.winner === null && (
            <span aria-live="polite" className="rounded bg-white/10 px-3 py-1.5 font-mono text-sm">
              {secondsLeft}s
            </span>
          )}
          <button
            type="button"
            onClick={onExit}
            className="min-h-11 rounded-md border border-white/30 px-4 text-sm font-semibold transition-colors hover:bg-white/10"
          >
            Exit
          </button>
        </div>
      </header>

      {state.winner !== null ? (
        <section
          aria-live="assertive"
          className="flex flex-col items-center gap-4 rounded-xl border border-white/20 bg-black/80 p-8 text-center"
        >
          <h2 className="text-2xl font-bold">
            {state.winner === 'draw' ? 'Draw' : `${state.winner.toUpperCase()} wins`}
          </h2>
          <p className="text-sm text-white/80">Reason: {state.reason}</p>
          <p className="font-mono text-xs text-white/60">
            Seed {view.replaySeed} · Hash {hashHotseatState(state)}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={startRematch}
              className="min-h-11 rounded-md bg-white px-5 text-sm font-bold text-black transition-opacity hover:opacity-90"
            >
              Rematch
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-11 rounded-md border border-white/30 px-5 text-sm font-semibold transition-colors hover:bg-white/10"
            >
              Back
            </button>
          </div>
        </section>
      ) : state.handedOff ? (
        <section
          aria-label="Pass device privacy screen"
          className="flex flex-col items-center gap-4 rounded-xl border border-white/20 bg-black/90 p-10 text-center"
        >
          <h2 className="text-2xl font-bold">Pass to {view.activePlayer.toUpperCase()}</h2>
          <p className="max-w-sm text-sm text-white/75">
            Hidden affinities and turn details are concealed until {view.activePlayer.toUpperCase()} confirms ready.
          </p>
          <button
            type="button"
            autoFocus
            onClick={() => setState((curr) => applyHotseatAction(curr, { type: 'ready' }))}
            className="min-h-11 rounded-md bg-white px-6 text-sm font-bold text-black transition-opacity hover:opacity-90"
          >
            {view.activePlayer.toUpperCase()} Ready
          </button>
        </section>
      ) : (
        <section className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-white/20 bg-black/70 p-3">
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wider">Your team ({view.activePlayer.toUpperCase()})</h2>
              <ul className="flex flex-col gap-2">
                {view.selfUnits.map((u) => (
                  <li key={u.uid} className="flex items-center justify-between rounded bg-white/5 px-3 py-2 text-sm">
                    <span>
                      {u.name} {u.down ? '· Down' : u.guarding ? '· Guard' : ''}
                    </span>
                    <span className="font-mono text-xs">
                      {u.hp}/{u.maxHp}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-white/20 bg-black/70 p-3">
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wider">Opponent</h2>
              <ul className="flex flex-col gap-2">
                {view.opponentUnits.map((u) => (
                  <li key={u.uid} className="flex items-center justify-between rounded bg-white/5 px-3 py-2 text-sm">
                    <span>
                      {u.name} {u.down ? '· Down' : u.guarding ? '· Guard' : ''}
                    </span>
                    <span className="font-mono text-xs">
                      {u.hp}/{u.maxHp}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {view.lastLog && (
            <p aria-live="polite" className="rounded-md bg-white/10 px-3 py-2 text-sm">
              {view.lastLog}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!actor || !firstTarget}
              onClick={() =>
                actor &&
                firstTarget &&
                setState((curr) => applyHotseatAction(curr, { type: 'attack', actorUid: actor.uid, targetUid: firstTarget.uid }))
              }
              className="min-h-11 rounded-md bg-white px-5 text-sm font-bold text-black transition-opacity disabled:opacity-40"
            >
              Attack {firstTarget?.name ?? ''}
            </button>
            <button
              type="button"
              disabled={!actor}
              onClick={() => actor && setState((curr) => applyHotseatAction(curr, { type: 'guard', actorUid: actor.uid }))}
              className="min-h-11 rounded-md border border-white/30 px-5 text-sm font-semibold transition-colors hover:bg-white/10 disabled:opacity-40"
            >
              Guard
            </button>
            {view.canAllOut && (
              <button
                type="button"
                onClick={() => setState((curr) => applyHotseatAction(curr, { type: 'all-out' }))}
                className="min-h-11 rounded-md bg-red-600 px-5 text-sm font-bold text-white transition-colors hover:bg-red-500"
              >
                All-Out Attack
              </button>
            )}
            <button
              type="button"
              onClick={() => setState((curr) => applyHotseatAction(curr, { type: 'forfeit' }))}
              className="min-h-11 rounded-md border border-red-400/50 px-5 text-sm font-semibold text-red-200 transition-colors hover:bg-red-500/20"
            >
              Forfeit
            </button>
          </div>
        </section>
      )}
    </main>
  )
}
