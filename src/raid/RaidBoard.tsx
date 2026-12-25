import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { RaidCommand, RaidController, RaidOption, RaidUnit } from './contracts'
import './raidBoard.css'

const finished = (phase: string, abandoned: boolean) => abandoned || ['won', 'lost', 'escaped'].includes(phase)
function Health({ unit }: { unit: RaidUnit }) {
  return <div className="raid-health">
    <label>{unit.name} HP <meter min={0} max={Math.max(1, unit.maxHp)} value={unit.hp} /></label>
    <span>{unit.hp} / {unit.maxHp} HP · {unit.sp} / {unit.maxSp} SP</span>
  </div>
}

/** Standalone injected board. No live routing, provider, account IDs, or reward
 * operations are reachable from this component; 2D is always the default. */
export function RaidBoard({ controller }: { controller: RaidController }) {
  const { view, events } = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
  const [now, setNow] = useState(controller.now)
  const [selected, setSelected] = useState<{ version: number; id: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const sequence = useRef(0)
  const pending = useRef(false)
  useEffect(() => {
    setNow(controller.now())
    const timer = window.setInterval(() => setNow(controller.now()), 250)
    return () => window.clearInterval(timer)
  }, [controller])

  const active = [...view.party, ...view.enemies].find((unit) => unit.uid === view.activeUid)
  const current = view.controllers.find((slot) => slot.uid === view.activeUid)
  const you = view.controllers.find((slot) => slot.you)
  const ended = finished(view.phase, view.abandoned)
  const seconds = view.deadlineMs === undefined ? 0 : Math.max(0, Math.ceil((view.deadlineMs - now) / 1000))
  const actionable = view.canAct && !ended && seconds > 0 && !busy
  // A stale selection can never survive a server version or owner change.
  const command = selected?.version === view.version && actionable
    ? view.commands.find((row) => row.id === selected.id) : undefined
  const status = view.abandoned ? 'Raid abandoned'
    : view.phase === 'won' ? 'Raid won'
      : view.phase === 'lost' ? 'Raid lost'
        : view.phase === 'escaped' ? 'Raid ended'
          : view.phase === 'enemy' ? 'Enemy turn'
            : current?.ai ? 'AI substitute turn'
              : view.canAct ? 'Your turn' : 'Waiting for teammate'

  const send = async (choice: RaidOption) => {
    if (!actionable || pending.current) return
    const expectedVersion = view.version
    // No client-supplied actor or account ID; the injected connection owns that.
    const actionId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'raid-' + prefix + '-' + (++sequence.current) + '-' + Math.trunc(controller.now())
    pending.current = true
    setBusy(true)
    setNotice('')
    setSelected(null)
    try {
      const result = await controller.submit({ expectedVersion, actionId, action: choice.action })
      if (!result.accepted) setNotice('Action rejected. The board has refreshed; choose a current command.')
    } catch {
      setNotice('Could not reach the raid authority. Wait for the latest state before retrying.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const pickCommand = (row: RaidCommand) => {
    if (!actionable) return
    setNotice('')
    setSelected({ version: view.version, id: row.id })
  }

  return <main className="raid-board" aria-label="Co-operative raid">
    <header className="raid-board-head">
      <div><p className="raid-kicker">Co-op raid · 2D board</p><h1>Boss raid</h1></div>
      <div className="raid-round">
        <span>Round {view.round}</span>
        <span role="timer" aria-label="Turn time remaining">{ended ? 'Ended' : seconds + 's'}</span>
      </div>
    </header>
    <p role="status" className="raid-status" data-raid-status={status}>
      <strong>{status}</strong>{!ended && active ? ' · ' + active.name : ''}{view.pendingOneMore && !ended ? ' · One More!' : ''}
    </p>
    <section aria-label="Raid bosses" className="raid-enemies">
      <h2>Enemies</h2>
      <ul className="raid-grid">
        {view.enemies.filter((u) => !u.fled).map((unit) => <li key={unit.uid} className="raid-card" data-active={unit.uid === view.activeUid}>
          <div className="raid-unit-title"><strong>{unit.name}</strong>{unit.boss && <span className="raid-badge">Boss</span>}</div>
          <Health unit={unit} />
          <span>{unit.hp <= 0 ? 'Defeated' : unit.down ? 'Down' : unit.guarding ? 'Guarding' : 'Standing'}</span>
          {Object.entries(unit.discovered).length > 0 && <small>Known affinities: {Object.entries(unit.discovered).map(([element, affinity]) => element + ' ' + affinity).join(' · ')}</small>}
        </li>)}
      </ul>
    </section>
    <section aria-label="Party controllers">
      <h2>Party · {view.party.length} players</h2>
      <ul className="raid-grid">
        {view.party.map((unit, index) => {
          const slot = view.controllers.find((item) => item.uid === unit.uid)
          return <li key={unit.uid} className="raid-card" data-active={unit.uid === view.activeUid}>
            <div className="raid-unit-title"><strong>{unit.name}</strong><span className="raid-badge">{slot?.ai ? 'AI substitute' : slot?.you ? 'You' : 'Player ' + (index + 1)}</span></div>
            <Health unit={unit} />
            <small>{unit.hp <= 0 ? 'Fallen' : unit.down ? 'Down' : unit.guarding ? 'Guarding' : unit.ammo + ' ammo'}</small>
          </li>
        })}
      </ul>
    </section>
    <section aria-label="Raid commands" className="raid-actions">
      <h2>Commands{you ? ' · ' + view.party.find((unit) => unit.uid === you.uid)?.name : ''}</h2>
      {!ended && <p>{actionable ? 'Choose a command, then confirm the target.' : busy ? 'Sending action…' : 'Waiting for the current owner or AI.'}</p>}
      <div className="raid-command-list">
        {view.commands.map((row) => <button key={row.id} type="button" disabled={!actionable} aria-pressed={command?.id === row.id}
          onClick={() => pickCommand(row)}>{row.label}{row.cost ? <small>{row.cost}</small> : null}</button>)}
      </div>
      {command && <fieldset className="raid-targets" aria-label={'Target for ' + command.label}>
        <legend>{command.label} · choose target</legend>
        {command.options.map((choice, index) => <button key={index} type="button" onClick={() => void send(choice)} disabled={!actionable}>{choice.label}</button>)}
        <button type="button" onClick={() => setSelected(null)}>Cancel</button>
      </fieldset>}
      {notice && <p role="alert">{notice}</p>}
    </section>
    <section aria-label="Recent raid events" className="raid-events">
      <h2>Battle events</h2>
      <ol>{events.slice(-12).map((event, index) => <li key={index}>{event.text}</li>)}</ol>
    </section>
  </main>
}
