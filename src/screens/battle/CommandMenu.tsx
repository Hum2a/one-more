import { canGuard, canUseItem } from '../../engine/difficulty'
import { useEffect, useRef } from 'react'
import { CONSUMABLES, ELEMENT_LABEL, SKILLS } from '../../game/data'
import { availableShowtimes, escapeChance, living, skillCosts } from '../../engine'
import { playSfx } from '../../lib/audio'
import { COMMAND_HINT } from '../../lib/keyboard'
import { KeyHint, useKeyboardUi } from '../../lib/useKeyboard'
import { pointLabel, useFinePointer } from '../../lib/useLayout'
import { ELEMENT_ICON } from '../../components/combat'
import { useSession } from '../../ui/SessionProvider'

export function CommandMenu({ playerTurn }: { playerTurn: boolean }) {
  const {
    battle, menu, pending, confirm, lastByActor, prefs, setMenu, setPending, doAction, requestAction,
    goBack, confirmYes, confirmNo, rememberChoice,
  } = useSession()
  const kbd = useKeyboardUi()
  const finePointer = useFinePointer()
  if (!battle) return null
  const active = [...battle.party, ...battle.enemies].find((c) => c.uid === battle.activeUid)
  if (!active) return null
  const stock = active.defId === 'joker' && active.personaStock ? active.personaStock : []
  const skills = active.skills.filter((skillId) => SKILLS[skillId].kind !== 'passive')
  const mark = (index: number) => (kbd.current(index) ? 'true' as const : undefined)
  const sectionRef = useRef<HTMLElement | null>(null)
  const prevMenu = useRef(menu)
  const remembered = lastByActor[active.defId]
  useEffect(() => {
    const prev = prevMenu.current
    prevMenu.current = menu
    if (prev === menu) return
    if (menu !== 'main') {
      const rememberedId = menu === 'skills' ? remembered?.skillId : menu === 'items' ? remembered?.itemId : null
      const rememberedBtn = rememberedId
        ? sectionRef.current?.querySelector<HTMLButtonElement>(`[data-choice-id="${rememberedId}"]:not(:disabled)`)
        : null
      const first = sectionRef.current?.querySelector<HTMLButtonElement>('[data-kbd-item]:not(:disabled)')
      ;(rememberedBtn ?? first)?.focus()
    } else if (!pending) {
      const opener = prev === 'skills' ? 'persona' : prev === 'items' ? 'item' : prev === 'baton' ? 'baton' : null
      if (opener) sectionRef.current?.querySelector<HTMLButtonElement>(`[data-kbd-command="${opener}"]`)?.focus()
    }
  }, [menu, pending, remembered?.itemId, remembered?.skillId])

  const targeting = pending != null
  const showMain = menu === 'main' && !targeting && !confirm
  const showSkills = menu === 'skills' && !targeting && !confirm
  const showItems = menu === 'items' && !targeting && !confirm
  const showBaton = menu === 'baton' && !targeting && !confirm

  return (
    <section ref={sectionRef} className="commands" aria-label="Commands">
      <p className="active-line">
        {playerTurn
          ? <><strong style={{ color: active.accent }}>{active.name}</strong>{battle.pendingOneMore ? ' — One More! Act again or pass the baton.' : ' — your move.'}{pending ? ' Choose a target.' : ''}</>
          : <><strong style={{ color: active.accent }}>{active.name}</strong> is moving…</>}
      </p>

      {confirm && (
        <div className="confirm-panel" role="dialog" aria-modal="true" aria-labelledby="confirm-title" data-kbd-layer="confirm" data-kbd-list="">
          <h3 id="confirm-title">{confirm.title}</h3>
          <p>{confirm.body}</p>
          <div className="command-row">
            <button type="button" className="command primary" data-kbd-item data-kbd-index={0} onClick={() => confirmYes()}>Confirm<KeyHint>Enter</KeyHint></button>
            <button type="button" className="command" data-kbd-cancel onClick={() => confirmNo()}>← Back<KeyHint>Esc</KeyHint></button>
          </div>
        </div>
      )}

      {showMain && (
        <div className="command-grid" data-kbd-list={pending ? undefined : ''}>
          <button type="button" className="command" disabled={!playerTurn} data-kbd-item data-kbd-index={0} data-kbd-current={mark(0)} aria-current={mark(0)} data-kbd-command="attack" aria-keyshortcuts={prefs.keybindings['attack']} onClick={() => { setPending({ action: 'attack', side: 'enemy' }); playSfx('select') }}>Attack<KeyHint>{COMMAND_HINT.attack}</KeyHint></button>
          <button type="button" className="command" disabled={!playerTurn || active.ammo <= 0} data-kbd-item data-kbd-index={1} data-kbd-current={mark(1)} aria-current={mark(1)} data-kbd-command="gun" aria-keyshortcuts={prefs.keybindings['gun']} onClick={() => { setPending({ action: 'gun', side: 'enemy' }); playSfx('select') }}>Gun ◎{active.ammo}<KeyHint>{COMMAND_HINT.gun}</KeyHint></button>
          <button type="button" className="command" disabled={!playerTurn || active.ammo <= 0 || battle.downShotUsed} data-kbd-item data-kbd-index={2} data-kbd-current={mark(2)} aria-current={mark(2)} data-kbd-command="down-shot" aria-keyshortcuts={prefs.keybindings['down-shot']} onClick={() => { setPending({ action: 'down-shot', side: 'enemy' }); playSfx('select') }}>Down Shot<KeyHint>{COMMAND_HINT['down-shot']}</KeyHint></button>
          <button type="button" className="command primary" disabled={!playerTurn} data-kbd-item data-kbd-index={3} data-kbd-current={mark(3)} aria-current={mark(3)} data-kbd-command="persona" aria-keyshortcuts={prefs.keybindings['persona']} onClick={() => setMenu('skills', true)}>Persona<KeyHint>{COMMAND_HINT.persona}</KeyHint></button>
          <button type="button" className="command" disabled={!playerTurn || !canUseItem(battle)} data-kbd-item data-kbd-index={4} data-kbd-current={mark(4)} aria-current={mark(4)} data-kbd-command="item" aria-keyshortcuts={prefs.keybindings['item']} onClick={() => setMenu('items', true)}>Item<KeyHint>{COMMAND_HINT.item}</KeyHint></button>
          <button type="button" className="command" disabled={!playerTurn || !canGuard(battle)} data-kbd-item data-kbd-index={5} data-kbd-current={mark(5)} aria-current={mark(5)} data-kbd-command="guard" aria-keyshortcuts={prefs.keybindings['guard']} onClick={() => doAction({ type: 'guard' })}>Guard<KeyHint>{COMMAND_HINT.guard}</KeyHint></button>
          <button type="button" className="command baton-btn" disabled={!playerTurn || !battle.pendingOneMore} data-kbd-item data-kbd-index={6} data-kbd-current={mark(6)} aria-current={mark(6)} data-kbd-command="baton" aria-keyshortcuts={prefs.keybindings['baton']} onClick={() => setMenu('baton', true)}>
            Baton Pass{battle.batonRank > 0 ? ` (Rank ${battle.batonRank})` : ''}<KeyHint>{COMMAND_HINT.baton}</KeyHint>
          </button>
          <button type="button" className="command" disabled={!playerTurn || escapeChance(battle) <= 0} data-kbd-item data-kbd-index={7} data-kbd-current={mark(7)} aria-current={mark(7)} data-kbd-command="escape" aria-keyshortcuts={prefs.keybindings['escape']} onClick={() => requestAction({ type: 'escape' })}>
            Escape{escapeChance(battle) > 0 ? ` ${Math.round(escapeChance(battle) * 100)}%` : ''}<KeyHint>{COMMAND_HINT.escape}</KeyHint>
          </button>
          {availableShowtimes(battle).map((pair, index) => <button key={pair.id} type="button" className="command primary" disabled={!playerTurn} data-kbd-item data-kbd-index={8 + index} data-kbd-current={mark(8 + index)} onClick={() => doAction({ type: 'showtime', pairId: pair.id })}>Showtime · {pair.title}</button>)}
        </div>
      )}

      {showSkills && (
        <div className="skill-list" data-kbd-list="">
          {stock.length > 0 && (
            <div className="persona-stock" aria-label="Joker Persona stock">
              <p className="hint-line">Wild Card — switch Persona once per turn{battle.switchedUid === active.uid ? ' (already switched)' : ''}:</p>
              <div className="stock-grid">
                {stock.map((persona, index) => (
                  <button key={persona.id} type="button" className={`stock-card ${active.activePersonaId === persona.id ? 'selected' : ''}`}
                    disabled={!playerTurn || battle.switchedUid === active.uid || active.activePersonaId === persona.id}
                    aria-pressed={active.activePersonaId === persona.id}
                    data-kbd-item data-kbd-index={index} data-kbd-current={mark(index)} aria-current={mark(index)}
                    onClick={() => { doAction({ type: 'switch', personaId: persona.id }); setMenu('skills') }}>
                    <strong style={{ color: persona.accent }}>{persona.glyph} {persona.name}</strong>
                    <span>{persona.role}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {skills.map((skillId, index) => {
            const skill = SKILLS[skillId]
            const costs = skillCosts(active, skill, battle.batonRank)
            const hpCost = costs.hp
            const forgot = active.status?.kind === 'forget'
            const unaffordable = forgot || active.sp < costs.sp || (hpCost > 0 && active.hp <= hpCost)
            const weakHint = skill.element ? living(battle.enemies).some((e) => e.discovered[skill.element!] === 'weak' && !e.down) : false
            const last = prefs.rememberLastAction && remembered?.skillId === skillId
            return (
              <button
                key={skillId} type="button" className={`skill-row${last ? ' last-choice' : ''}${weakHint && prefs.recommendWeak ? ' recommended' : ''}`} disabled={!playerTurn || unaffordable}
                data-choice-id={skillId}
                data-kbd-item data-kbd-index={stock.length + index} data-kbd-current={mark(stock.length + index)} aria-current={mark(stock.length + index)}
                onClick={() => {
                  rememberChoice(active.defId, { skillId })
                  if (skill.target === 'allEnemies' || skill.target === 'allAllies' || skill.target === 'self') {
                    doAction({ type: 'skill', skillId })
                  } else {
                    setPending({ action: 'skill', skillId, side: skill.target === 'ally' ? 'party' : 'enemy', reviveOnly: skill.kind === 'revive' })
                  }
                }}
              >
                <span className="skill-name">{skill.element ? `${ELEMENT_ICON[skill.element]} ` : ''}{skill.name}{weakHint ? <em className="weak-hint"> WEAK!</em> : ''}{last ? <em className="last-hint"> LAST</em> : ''}</span>
                <span className="skill-meta">
                  {skill.element ? ELEMENT_LABEL[skill.element] : skill.kind} · {costs.sp > 0 ? `${costs.sp} SP` : hpCost ? `${hpCost} HP` : 'Free'}
                  {skill.target.startsWith('all') ? ' · All' : ''}{skill.hits ? ` · ${skill.hits[0]}–${skill.hits[1]} hits` : ''}{skill.kind === 'instant' ? ' · Instant kill' : ''}
                </span>
                <span className="skill-blurb">{skill.blurb}</span>
              </button>
            )
          })}
          <button type="button" className="command" data-kbd-item data-kbd-index={stock.length + skills.length} data-kbd-current={mark(stock.length + skills.length)} aria-current={mark(stock.length + skills.length)} data-kbd-cancel onClick={() => goBack()}>← Back<KeyHint>Esc</KeyHint></button>
        </div>
      )}

      {showItems && (
        <div className="skill-list" data-kbd-list="">
          {CONSUMABLES.map((item, index) => (
            <button
              key={item.id} type="button" className={`skill-row${prefs.rememberLastAction && remembered?.itemId === item.id ? ' last-choice' : ''}`} disabled={!playerTurn || !canUseItem(battle, !item.reload) || (battle.items[item.id] ?? 0) <= 0}
              data-choice-id={item.id}
              data-kbd-item data-kbd-index={index} data-kbd-current={mark(index)} aria-current={mark(index)}
              onClick={() => {
                rememberChoice(active.defId, { itemId: item.id })
                setPending({ action: 'item', itemId: item.id, side: 'party', reviveOnly: item.id === 'revival-bead' })
              }}
            >
              <span className="skill-name">{item.name} ×{battle.items[item.id] ?? 0}</span>
              <span className="skill-blurb">{item.blurb}</span>
            </button>
          ))}
          <button type="button" className="command" data-kbd-item data-kbd-index={CONSUMABLES.length} data-kbd-current={mark(CONSUMABLES.length)} aria-current={mark(CONSUMABLES.length)} data-kbd-cancel onClick={() => goBack()}>← Back<KeyHint>Esc</KeyHint></button>
        </div>
      )}

      {showBaton && (
        <div className="command-row">
          <p className="hint-line">{pointLabel(finePointer)} an ally who hasn’t acted to pass the baton.{kbd.showHints ? ' ← → choose, Enter passes.' : ''}</p>
          <button type="button" className="command" data-kbd-cancel onClick={() => goBack()}>← Back<KeyHint>Esc</KeyHint></button>
        </div>
      )}
      {targeting && !confirm && (
        <div className="command-row">
          <p className="hint-line">Choose a target. Esc, right-click, or Back undoes this command.</p>
          <button type="button" className="command cancel" data-kbd-cancel aria-label="Cancel target" onClick={() => goBack()}>← Back<KeyHint>Esc</KeyHint></button>
        </div>
      )}
    </section>
  )
}
