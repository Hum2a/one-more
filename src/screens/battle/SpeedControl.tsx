import { BATTLE_SPEEDS, SPEED_LABEL } from '../../lib/battleSpeed'
import { playSfx } from '../../lib/audio'
import { KeyHint } from '../../lib/useKeyboard'
import { useSession } from '../../ui/SessionProvider'

/** Speed selector for the current mode. Presentation only; outcomes never change. */
export function SpeedControl({ label = 'Battle speed' }: { label?: string }) {
  const { speed, setSpeed, mode } = useSession()
  return (
    <div className="speed-control" role="group" aria-label={`${label} for ${mode === 'quick' ? 'quick battles' : mode === 'waves' ? 'wave mode' : 'boss fights'}`}>
      {BATTLE_SPEEDS.map((option) => (
        <button
          key={option}
          type="button"
          className={speed === option ? 'selected' : ''}
          aria-pressed={speed === option}
          aria-label={`${label} ${option === 'instant' ? 'instant' : option}`}
          onClick={() => { setSpeed(option); playSfx('select') }}
        >
          {SPEED_LABEL[option]}
        </button>
      ))}
    </div>
  )
}

/** Fast-forward to the end of the current effect or enemy turn. K does the same, and holding K keeps skipping. */
export function SkipButton() {
  const { anim, banner, battle, skipFx } = useSession()
  const busy = anim != null || banner != null || battle?.phase === 'enemy'
  return (
    <button type="button" className="ghost-btn skip-btn" disabled={!busy} aria-label="Skip animation" aria-keyshortcuts="K" onClick={skipFx}>
      Skip<KeyHint>K</KeyHint>
    </button>
  )
}
