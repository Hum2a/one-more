import { PERSONALITY_LABEL } from '../../game/data'
import { TALK_PROMPTS } from '../../game/talk'
import { demandYen, groupYen, living, moodOf, negotiationChance, type DemandKind } from '../../engine'
import { KeyHint, useKeyboardUi } from '../../lib/useKeyboard'
import { useSession } from '../../ui/SessionProvider'

export function HoldupPanel() {
  const { battle, negotiateTargetUid, setNegotiateTargetUid, doAction } = useSession()
  const kbd = useKeyboardUi()
  if (!battle) return null
  const negotiable = living(battle.enemies).filter((enemy) => !enemy.boss)
  const target = negotiable.find((enemy) => enemy.uid === negotiateTargetUid) ?? negotiable[0]
  const mark = (index: number) => (kbd.current(index) ? 'true' as const : undefined)
  const talking = target && battle.pendingTalkUid === target.uid
  const prompt = target ? TALK_PROMPTS[target.personality ?? 'gloomy'] : null
  return (
    <section className="holdup-panel" aria-label="Hold up">
      <h2>HOLD UP!</h2>
      <p>Every shadow is down. Finish them — or negotiate.</p>
      <div className="command-row">
        <button type="button" className="command primary" data-kbd-command="all-out" onClick={() => doAction({ type: 'all-out' })}>All-Out Attack!<KeyHint>A</KeyHint></button>
        <button type="button" className="command" data-kbd-command="spare" onClick={() => doAction({ type: 'spare' })}>Let them up<KeyHint>S</KeyHint></button>
      </div>
      {target ? (
        <div className="negotiate-box" data-kbd-list="">
          <div className="negotiate-targets" role="group" aria-label="Negotiation target">
            {negotiable.map((enemy, index) => (
              <button key={enemy.uid} type="button" className={enemy.uid === target.uid ? 'selected' : ''} aria-pressed={enemy.uid === target.uid} data-kbd-item data-kbd-index={index} data-kbd-current={mark(index)} aria-current={mark(index)} data-unit-uid={enemy.uid} onClick={() => setNegotiateTargetUid(enemy.uid)}>
                {enemy.name} · {enemy.personality} · {moodOf(battle, enemy)}
              </button>
            ))}
          </div>
          <p>{target.personality ? PERSONALITY_LABEL[target.personality] : ''}. Mood: {moodOf(battle, target)}. Success means {target.name} leaves; refusal lets every shadow up with free turns.</p>
          {talking && prompt ? (
            <div className="negotiate-grid talk-grid">
              {prompt.answers.map((answer, index) => (
                <button key={answer.id} type="button" className="command" data-kbd-item data-kbd-index={negotiable.length + index} data-kbd-current={mark(negotiable.length + index)} aria-current={mark(negotiable.length + index)} onClick={() => doAction({ type: 'negotiate', demand: 'talk', targetUid: target.uid, answerId: answer.id })}>
                  {answer.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="negotiate-grid">
              {([
                ['money', `Demand ¥${demandYen(battle, target).toLocaleString()}`],
                ['item', 'Demand an item'],
                ['recruit', 'Persuade to join'],
                ['group', `Group demand ¥${groupYen(battle).toLocaleString()}`],
                ['talk', 'Ask a question'],
              ] as [DemandKind, string][]).map(([demand, label], index) => (
                <button key={demand} type="button" className="command" data-kbd-item data-kbd-index={negotiable.length + index} data-kbd-current={mark(negotiable.length + index)} aria-current={mark(negotiable.length + index)} onClick={() => doAction({ type: 'negotiate', demand, targetUid: target.uid })}>
                  {label}<span>{Math.round(negotiationChance(battle, target, demand) * 100)}%</span>
                </button>
              ))}
            </div>
          )}
          <p className="hint-line">Recruiting writes a compendium entry and teaches Joker (or the active thief if Joker is absent) one of {target.name}’s skills for this run.</p>
        </div>
      ) : <p className="hint-line">Bosses do not bargain.</p>}
    </section>
  )
}
