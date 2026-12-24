import { CODEX_ENTRIES, TUTORIAL_STEPS, tutorialStepIndex } from '../../lib/codex'
import { useSession } from '../../ui/SessionProvider'

export function TutorialCoach() {
  const { battle, endTutorial, setScreen } = useSession()
  if (!battle) return null
  const kinds = battle.log.join(' ').includes('Hold Up') ? ['holdup'] : []
  if (battle.stats.oneMores > 0) kinds.push('one-more')
  const step = TUTORIAL_STEPS[tutorialStepIndex(
    [
      ...kinds,
      ...(battle.enemies.some((enemy) => Object.values(enemy.discovered).includes('weak')) ? ['weak'] : []),
    ],
    battle.phase,
    battle.pendingOneMore,
  )]
  return (
    <aside className="coach" role="region" aria-label="Tutorial">
      <p className="kicker">Guided battle</p>
      <h2>{step.title}</h2>
      <p>{step.body}</p>
      <div className="command-row">
        <button type="button" className="ghost-btn" onClick={() => { endTutorial(); setScreen('home') }}>Skip tutorial</button>
        {battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'escaped' ? (
          <button type="button" className="command primary" onClick={() => { endTutorial(); setScreen('home') }}>Done</button>
        ) : null}
      </div>
    </aside>
  )
}

export function TipToast() {
  const { activeTip, dismissTip } = useSession()
  if (!activeTip) return null
  const entry = CODEX_ENTRIES.find((item) => item.id === activeTip)
  if (!entry) return null
  return (
    <aside className="tip-toast" role="status">
      <strong>{entry.title}</strong>
      <p>{entry.body}</p>
      <button type="button" className="ghost-btn" onClick={dismissTip}>Got it</button>
    </aside>
  )
}
