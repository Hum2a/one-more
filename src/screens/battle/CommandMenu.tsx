import { ELEMENT_LABEL, ITEMS, SKILLS } from '../../game/data'
import { escapeChance, living, skillCosts } from '../../engine'
import { playSfx } from '../../lib/audio'
import { pointLabel, useFinePointer } from '../../lib/useLayout'
import { ELEMENT_ICON } from '../../components/combat'
import { useSession } from '../../ui/SessionProvider'

export function CommandMenu({ playerTurn }: { playerTurn: boolean }) {
  const { battle, menu, pending, setMenu, setPending, doAction } = useSession()
  const finePointer = useFinePointer()
  if (!battle) return null
  const active = [...battle.party, ...battle.enemies].find((c) => c.uid === battle.activeUid)
  if (!active) return null
  return (
    <section className="commands" aria-label="Commands">
      <p className="active-line">
        {playerTurn
          ? <><strong style={{ color: active.accent }}>{active.name}</strong>{battle.pendingOneMore ? ' — One More! Act again or pass the baton.' : ' — your move.'}{pending ? ' Choose a target.' : ''}</>
          : <><strong style={{ color: active.accent }}>{active.name}</strong> is moving…</>}
      </p>

      {menu === 'main' && (
        <div className="command-grid">
          <button type="button" className="command" disabled={!playerTurn} onClick={() => { setPending({ action: 'attack', side: 'enemy' }); playSfx('select') }}>Attack</button>
          <button type="button" className="command" disabled={!playerTurn || active.ammo <= 0} onClick={() => { setPending({ action: 'gun', side: 'enemy' }); playSfx('select') }}>Gun ◎{active.ammo}</button>
          <button type="button" className="command" disabled={!playerTurn || active.ammo <= 0 || battle.downShotUsed} onClick={() => { setPending({ action: 'down-shot', side: 'enemy' }); playSfx('select') }}>Down Shot</button>
          <button type="button" className="command primary" disabled={!playerTurn} onClick={() => setMenu('skills', true)}>Persona</button>
          <button type="button" className="command" disabled={!playerTurn} onClick={() => setMenu('items', true)}>Item</button>
          <button type="button" className="command" disabled={!playerTurn} onClick={() => doAction({ type: 'guard' })}>Guard</button>
          <button type="button" className="command baton-btn" disabled={!playerTurn || !battle.pendingOneMore} onClick={() => setMenu('baton', true)}>
            Baton Pass{battle.batonRank > 0 ? ` (Rank ${battle.batonRank})` : ''}
          </button>
          <button type="button" className="command" disabled={!playerTurn || escapeChance(battle) <= 0} onClick={() => doAction({ type: 'escape' })}>
            Escape{escapeChance(battle) > 0 ? ` ${Math.round(escapeChance(battle) * 100)}%` : ''}
          </button>
        </div>
      )}

      {menu === 'skills' && (
        <div className="skill-list">
          {active.defId === 'joker' && active.personaStock && (
            <div className="persona-stock" aria-label="Joker Persona stock">
              <p className="hint-line">Wild Card — switch Persona once per turn{battle.switchedUid === active.uid ? ' (already switched)' : ''}:</p>
              <div className="stock-grid">
                {active.personaStock.map((persona) => (
                  <button key={persona.id} type="button" className={`stock-card ${active.activePersonaId === persona.id ? 'selected' : ''}`}
                    disabled={!playerTurn || battle.switchedUid === active.uid || active.activePersonaId === persona.id}
                    aria-pressed={active.activePersonaId === persona.id}
                    onClick={() => { doAction({ type: 'switch', personaId: persona.id }); setMenu('skills') }}>
                    <strong style={{ color: persona.accent }}>{persona.glyph} {persona.name}</strong>
                    <span>{persona.role}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {active.skills.filter((skillId) => SKILLS[skillId].kind !== 'passive').map((skillId) => {
            const skill = SKILLS[skillId]
            const costs = skillCosts(active, skill)
            const hpCost = costs.hp
            const unaffordable = active.sp < costs.sp || (hpCost > 0 && active.hp <= hpCost)
            const weakHint = skill.element ? living(battle.enemies).some((e) => e.discovered[skill.element!] === 'weak' && !e.down) : false
            return (
              <button
                key={skillId} type="button" className="skill-row" disabled={!playerTurn || unaffordable}
                onClick={() => {
                  if (skill.target === 'allEnemies' || skill.target === 'allAllies' || skill.target === 'self') {
                    doAction({ type: 'skill', skillId })
                  } else {
                    setPending({ action: 'skill', skillId, side: skill.target === 'ally' ? 'party' : 'enemy', reviveOnly: skill.kind === 'revive' })
                    setMenu('main')
                  }
                }}
              >
                <span className="skill-name">{skill.element ? `${ELEMENT_ICON[skill.element]} ` : ''}{skill.name}{weakHint ? <em className="weak-hint"> WEAK!</em> : ''}</span>
                <span className="skill-meta">
                  {skill.element ? ELEMENT_LABEL[skill.element] : skill.kind} · {costs.sp > 0 ? `${costs.sp} SP` : hpCost ? `${hpCost} HP` : 'Free'}
                  {skill.target.startsWith('all') ? ' · All' : ''}{skill.hits ? ` · ${skill.hits[0]}–${skill.hits[1]} hits` : ''}{skill.kind === 'instant' ? ' · Instant kill' : ''}
                </span>
                <span className="skill-blurb">{skill.blurb}</span>
              </button>
            )
          })}
          <button type="button" className="command" onClick={() => setMenu('main')}>← Back</button>
        </div>
      )}

      {menu === 'items' && (
        <div className="skill-list">
          {ITEMS.map((item) => (
            <button
              key={item.id} type="button" className="skill-row" disabled={!playerTurn || (battle.items[item.id] ?? 0) <= 0}
              onClick={() => { setPending({ action: 'item', itemId: item.id, side: 'party', reviveOnly: item.id === 'revival-bead' }); setMenu('main') }}
            >
              <span className="skill-name">{item.name} ×{battle.items[item.id] ?? 0}</span>
              <span className="skill-blurb">{item.blurb}</span>
            </button>
          ))}
          <button type="button" className="command" onClick={() => setMenu('main')}>← Back</button>
        </div>
      )}

      {menu === 'baton' && (
        <div className="command-row">
          <p className="hint-line">{pointLabel(finePointer)} an ally who hasn’t acted to pass the baton.</p>
          <button type="button" className="command" onClick={() => setMenu('main')}>← Back</button>
        </div>
      )}
      {pending && <button type="button" className="command cancel" onClick={() => setPending(null)}>Cancel target</button>}
    </section>
  )
}
