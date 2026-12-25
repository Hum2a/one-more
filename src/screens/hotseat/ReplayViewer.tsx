import { useEffect, useMemo, useState } from 'react'
import { buildReplayTimeline, checkReplayCompatibility, replayHotseatMatch, stepIndexForRound, verifyReplay, type ReplayRecord } from '../../multiplayer'

export function ReplayViewer({ replay, onClose }: { replay: ReplayRecord; onClose: () => void }) {
  const compatibility = checkReplayCompatibility(replay)
  const verified = useMemo(() => compatibility.ok ? verifyReplay(replay) : null, [replay, compatibility.ok])
  const timeline = useMemo(() => verified?.ok ? buildReplayTimeline(replay) : [], [replay, verified])
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    if (!playing || step >= timeline.length - 1) return
    const timer = window.setTimeout(() => setStep((current) => current + 1), 1000 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, speed, timeline.length])

  const current = timeline[step]
  const board = useMemo(() => verified?.ok ? replayHotseatMatch(replay.config, replay.actions.slice(0, step)) : null, [replay, step, verified])
  return <section aria-label="Replay viewer" className="rounded-xl border border-white/20 bg-black/90 p-4">
    <h2>Replay viewer</h2>
    {!compatibility.ok ? <p role="alert">{compatibility.notice}</p> : verified && !verified.ok ?
      <p role="alert">Replay integrity check failed: {verified.reason}</p> : <>
        <p aria-live="polite">Step {step} of {timeline.length - 1} · Round {current?.round} · {current?.lastText}</p>
        {board && <div className="hotseat-teams" aria-label="Replay board">
          {(['p1', 'p2'] as const).map((player) => <div key={player}>
            <h3>{player.toUpperCase()} {board.activePlayer === player ? '· Active' : ''}</h3>
            <ul>{board.units[player].map((unit) => <li key={unit.uid}>
              <span>{unit.name}{unit.down ? ' · Down' : ''}</span><span>{unit.hp}/{unit.maxHp} HP</span>
            </li>)}</ul>
          </div>)}
        </div>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setPlaying((value) => !value)}>{playing ? 'Pause' : 'Play'}</button>
          <button type="button" onClick={() => { setPlaying(false); setStep((value) => Math.max(0, value - 1)) }}>Previous action</button>
          <button type="button" onClick={() => { setPlaying(false); setStep((value) => Math.min(timeline.length - 1, value + 1)) }}>Next action</button>
          <label>Speed <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
            <option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
          </select></label>
          <label>Round <select value={current?.round ?? 1} onChange={(event) => { setPlaying(false); setStep(stepIndexForRound(timeline, Number(event.target.value))) }}>
            {[...new Set(timeline.map((item) => item.round))].map((round) => <option key={round} value={round}>{round}</option>)}
          </select></label>
        </div>
      </>}
    <button type="button" onClick={onClose}>Close replay</button>
  </section>
}
