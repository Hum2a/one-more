import { AUTO_STOP_LABEL } from '../../engine'
import { playSfx } from '../../lib/audio'
import { KeyHint } from '../../lib/useKeyboard'
import { useSession } from '../../ui/SessionProvider'

/** Auto toggle plus its settings. The HUD with Take over is `AutoHud`. */
export function AutoControls() {
  const { auto, startAuto, stopAuto, setAutoConfig } = useSession()
  const { config } = auto
  return (
    <div className="auto-controls">
      <button
        type="button"
        className="ghost-btn"
        aria-pressed={auto.enabled}
        aria-keyshortcuts="T"
        onClick={() => { playSfx('select'); if (auto.enabled) stopAuto(); else startAuto() }}
      >
        Auto<KeyHint>T</KeyHint>
      </button>
      <details className="auto-config">
        <summary>Auto stops</summary>
        <div className="auto-config-body">
          <label><input type="checkbox" checked={config.stopOnBoss} onChange={(event) => setAutoConfig({ stopOnBoss: event.target.checked })} /> Boss encounter</label>
          <label><input type="checkbox" checked={config.stopOnAilment} onChange={(event) => setAutoConfig({ stopOnAilment: event.target.checked })} /> Party ailment</label>
          <label><input type="checkbox" checked={config.stopOnRecruit} onChange={(event) => setAutoConfig({ stopOnRecruit: event.target.checked })} /> Recruit chance at Hold Up</label>
          <label>
            <input type="checkbox" checked={config.lowHpFraction != null} onChange={(event) => setAutoConfig({ lowHpFraction: event.target.checked ? 0.25 : null })} /> Low HP below
            <input
              type="number" min={5} max={90} step={5} aria-label="Low HP percent"
              disabled={config.lowHpFraction == null}
              value={Math.round((config.lowHpFraction ?? 0.25) * 100)}
              onChange={(event) => { const pct = Number(event.target.value); if (Number.isFinite(pct)) setAutoConfig({ lowHpFraction: Math.min(0.9, Math.max(0.05, pct / 100)) }) }}
            /> %
          </label>
          <label>
            <input type="checkbox" checked={config.roundLimit != null} onChange={(event) => setAutoConfig({ roundLimit: event.target.checked ? 30 : null })} /> Round limit
            <input
              type="number" min={1} max={99} step={1} aria-label="Round limit"
              disabled={config.roundLimit == null}
              value={config.roundLimit ?? 30}
              onChange={(event) => { const rounds = Math.floor(Number(event.target.value)); if (Number.isFinite(rounds) && rounds >= 1) setAutoConfig({ roundLimit: Math.min(99, rounds) }) }}
            />
          </label>
        </div>
      </details>
    </div>
  )
}

/** Always visible while auto runs, so Take over is one tap or one key away. */
export function AutoHud() {
  const { auto, battle, stopAuto } = useSession()
  const ended = battle ? battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'escaped' : true
  if (auto.enabled) {
    return (
      <div className="auto-hud on" role="status" aria-live="polite">
        <strong>AUTO BATTLE</strong>
        <span>The party is playing itself.</span>
        <button type="button" className="ghost-btn take-over" aria-keyshortcuts="T" onClick={stopAuto}>Take over<KeyHint>T</KeyHint></button>
      </div>
    )
  }
  if (auto.stopped && auto.stopped !== 'ended' && !ended) {
    return (
      <div className="auto-hud stopped" role="status" aria-live="polite">
        <strong>AUTO STOPPED</strong>
        <span>{AUTO_STOP_LABEL[auto.stopped]}</span>
      </div>
    )
  }
  return null
}
