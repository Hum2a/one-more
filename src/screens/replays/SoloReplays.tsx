import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArenaBackdrop, ArenaUnit } from '../../components/combat'
import { animFromEvents, popupsFromEvents } from '../../ui/battleFx'
import { parseSoloReplay, replaySolo, SOLO_REPLAY_MAX_BYTES, type SoloReplay } from '../../lib/soloReplay'
import { addSoloReplay, downloadSoloReplay, readSoloLibrary, type SoloLibraryEntry } from '../../lib/soloReplayLibrary'
import './soloReplay.css'

function useReplayGamepad(actions: { toggle(): void; next(): void; previous(): void; close(): void }) {
  const latest = useRef(actions)
  latest.current = actions
  useEffect(() => {
    let frame = 0
    let held: boolean[] = []
    const tick = () => {
      const pad = typeof navigator.getGamepads === 'function' ? Array.from(navigator.getGamepads()).find(Boolean) : undefined
      const pressed = [0, 4, 5, 1].map((index) => Boolean(pad?.buttons[index]?.pressed))
      if (document.hasFocus()) {
        if (pressed[0] && !held[0]) latest.current.toggle()
        if (pressed[1] && !held[1]) latest.current.previous()
        if (pressed[2] && !held[2]) latest.current.next()
        if (pressed[3] && !held[3]) latest.current.close()
      }
      held = pressed
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
}

function SoloReplayViewer({ replay, close }: { replay: SoloReplay; close: () => void }) {
  const result = useMemo(() => replaySolo(replay), [replay])
  const frames = result.ok ? result.frames : []
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [eventsVisible, setEventsVisible] = useState(true)
  const move = (delta: number) => { setPlaying(false); setStep((i) => Math.max(0, Math.min(frames.length - 1, i + delta))) }
  const toggle = () => {
    if (!frames.length) return
    if (step >= frames.length - 1) { setStep(0); setPlaying(true) } else setPlaying((on) => !on)
  }
  useReplayGamepad({ toggle, next: () => move(1), previous: () => move(-1), close })
  useEffect(() => {
    if (!playing) return
    if (step >= frames.length - 1) { setPlaying(false); return }
    const timer = window.setTimeout(() => setStep((i) => i + 1), 1000 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, speed, step, frames.length])
  const current = frames[step]
  let key = step * 100
  const anim = current && eventsVisible ? animFromEvents(current.events, () => ++key) : null
  const popups = current && eventsVisible ? popupsFromEvents(current.events, () => ++key) : {}
  const rounds = [...new Set(frames.map((frame) => frame.battle.round))]
  return <section aria-label="Solo replay viewer" onKeyDown={(event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1) }
  }}>
    <header className="solo-replay-toolbar">
      <h3>Solo replay viewer</h3><button type="button" onClick={close}>Back to saved replays</button>
    </header>
    {!result.ok && <p role="alert">{result.notice}</p>}
    {current && <>
      <p role="status">Step {step} of {frames.length - 1} · Round {current.battle.round} · {current.battle.phase}</p>
      <section className="arena solo-replay-arena" aria-label="Replay battle arena" style={{ '--fx-scale': 1 / speed } as CSSProperties}>
        <ArenaBackdrop />
        <div className="arena-row enemies-row">
          {current.battle.enemies.map((unit) => <ArenaUnit key={unit.uid} unit={unit} active={unit.uid === current.battle.activeUid} targetable={false} anim={anim} popup={popups[unit.uid]} />)}
        </div>
        <div className="arena-row party-row">
          {current.battle.party.map((unit) => <ArenaUnit key={unit.uid} unit={unit} active={unit.uid === current.battle.activeUid} targetable={false} anim={anim} popup={popups[unit.uid]} />)}
        </div>
      </section>
      <div className="solo-replay-toolbar" aria-label="Replay controls">
        <button type="button" onClick={toggle}>{playing ? 'Pause replay' : 'Play replay'}</button>
        <button type="button" disabled={step === 0} onClick={() => move(-1)}>Previous action</button>
        <button type="button" disabled={step === frames.length - 1} onClick={() => move(1)}>Next action</button>
        <label>Playback speed <select aria-label="Playback speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 2, 4].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
        </select></label>
        <label>Jump to round <select aria-label="Jump to round" value={current.battle.round} onChange={(e) => {
          setPlaying(false); setStep(frames.findIndex((frame) => frame.battle.round === Number(e.target.value)))
        }}>{rounds.map((round) => <option key={round} value={round}>{round}</option>)}</select></label>
        <label>Action timeline <input aria-label="Action timeline" type="range" min={0} max={frames.length - 1} value={step} onChange={(e) => { setPlaying(false); setStep(Number(e.target.value)) }} /></label>
        <button type="button" aria-pressed={eventsVisible} onClick={() => setEventsVisible((on) => !on)}>Effects {eventsVisible ? 'on' : 'off'}</button>
      </div>
      <p>2D camera · Keyboard ←/→ steps · Gamepad A play, LB/RB steps, B back</p>
      <div className="solo-replay-log" aria-label="Recorded events">{current.events.length ? current.events.map((event, i) => <p key={i}>{event.text}</p>) : <p>{current.battle.log.at(-1)}</p>}</div>
    </>}
  </section>
}

export function SoloReplaysButton({ className = 'ghost-btn' }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const [library, setLibrary] = useState<SoloLibraryEntry[]>([])
  const [selected, setSelected] = useState<SoloReplay | null>(null)
  const [notice, setNotice] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const reload = () => { try { setLibrary(readSoloLibrary(localStorage)) } catch { setLibrary([]) } }
  const close = () => { setSelected(null); setOpen(false); trigger.current?.focus() }
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [open])
  const importReplay = async (file?: File) => {
    if (!file) return
    if (file.size > SOLO_REPLAY_MAX_BYTES) { setNotice('Replay file exceeds size limit.'); return }
    try {
      const parsed = parseSoloReplay(await file.text())
      if (!parsed.ok) { setNotice(parsed.notice); return }
      const result = replaySolo(parsed.replay)
      if (!result.ok) { setNotice(result.notice); return }
      if (!addSoloReplay(localStorage, parsed.replay)) { setNotice('Replay verified but could not be saved.'); setSelected(parsed.replay); return }
      reload(); setNotice('Replay imported.')
    } catch { setNotice('Replay could not be read.') }
  }
  return <>
    <button ref={trigger} type="button" className={className} onClick={() => { reload(); setNotice(''); setOpen(true) }}>Solo replays</button>
    {open && <dialog ref={dialog} className="solo-replay-dialog" aria-label="Solo replays" aria-modal="true" onCancel={(event) => { event.preventDefault(); if (selected) setSelected(null); else close() }}>
      <header className="solo-replay-toolbar"><h2>Solo replays</h2><button type="button" autoFocus onClick={close}>Close replays</button></header>
      {selected ? <SoloReplayViewer key={selected.result.stateHash} replay={selected} close={() => setSelected(null)} /> : <>
        <p>The last verified local battles. Replays use only deterministic actions and settings, not embedded art or audio.</p>
        <label>Import solo replay <input aria-label="Import solo replay" type="file" accept="application/json,.json" onChange={(event) => { void importReplay(event.target.files?.[0]); event.target.value = '' }} /></label>
        {notice && <p role="status">{notice}</p>}
        {!library.length && <p>No saved solo replays yet.</p>}
        {library.map((entry, index) => <div className="solo-replay-toolbar solo-replay-record" key={entry.recordedAtMs + '-' + index}>
          {entry.replay ? <button type="button" onClick={() => { setSelected(entry.replay!) }}>Watch solo battle {index + 1} · {entry.replay.result.phase} · {entry.replay.steps.length} actions</button> : <p role="status">{entry.notice}</p>}
          <button type="button" onClick={() => downloadSoloReplay(entry.raw, entry.recordedAtMs)}>Download solo replay {index + 1}</button>
        </div>)}
      </>}
    </dialog>}
  </>
}
