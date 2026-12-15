import { PERSONALITY_LABEL } from '../../game/data'
import { demandYen, living, negotiationChance, type DemandKind } from '../../engine'
import { useSession } from '../../ui/SessionProvider'

export function HoldupPanel() {
  const { battle, negotiateTargetUid, setNegotiateTargetUid, doAction } = useSession()
  if (!battle) return null
  const negotiable = living(battle.enemies).filter((enemy) => !enemy.boss)
  const target = negotiable.find((enemy) => enemy.uid === negotiateTargetUid) ?? negotiable[0]
  return (
    <section className="holdup-panel" aria-label="Hold up">
      <h2>HOLD UP!</h2>
      <p>Every shadow is down. Finish them — or negotiate.</p>
      <div className="command-row">
        <button type="button" className="command primary" onClick={() => doAction({ type: 'all-out' })}>All-Out Attack!</button>
        <button type="button" className="command" onClick={() => doAction({ type: 'spare' })}>Let them up</button>
      </div>
      {target ? (
        <div className="negotiate-box">
          <div className="negotiate-targets" role="group" aria-label="Negotiation target">
            {negotiable.map((enemy) => (
              <button key={enemy.uid} type="button" className={enemy.uid === target.uid ? 'selected' : ''} aria-pressed={enemy.uid === target.uid} onClick={() => setNegotiateTargetUid(enemy.uid)}>
                {enemy.name} · {enemy.personality}
              </button>
            ))}
          </div>
          <p>{target.personality ? PERSONALITY_LABEL[target.personality] : ''}. Success means {target.name} leaves; refusal lets every shadow up with free turns.</p>
          <div className="negotiate-grid">
            {([
              ['money', `Demand ¥${demandYen(battle, target).toLocaleString()}`],
              ['item', 'Demand an item'],
              ['recruit', 'Recruit Persona card'],
            ] as [DemandKind, string][]).map(([demand, label]) => (
              <button key={demand} type="button" className="command" onClick={() => doAction({ type: 'negotiate', demand, targetUid: target.uid })}>
                {label}<span>{Math.round(negotiationChance(battle, target, demand) * 100)}%</span>
              </button>
            ))}
          </div>
          <p className="hint-line">Recruiting teaches Joker (or the active thief if Joker is absent) one of {target.name}’s skills for this run.</p>
        </div>
      ) : <p className="hint-line">Bosses do not bargain.</p>}
    </section>
  )
}
