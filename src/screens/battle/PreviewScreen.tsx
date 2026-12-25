import { useEffect, useState } from 'react'
import { activeCombatant, type Combatant } from '../../engine'
import { playSfx } from '../../lib/audio'
import { battleArtUrls, preloadImages } from '../../lib/artPreload'
import { HelpButton, KeyHint, useKeyboardUi } from '../../lib/useKeyboard'
import { pointLabel, useFinePointer } from '../../lib/useLayout'
import { ArenaUnit, InspectPanel } from '../../components/combat'
import { useSession } from '../../ui/SessionProvider'

export function PreviewScreen() {
  const { battle, theme, mode, difficulty, inspectUid, setScreen, doAction, toggleInspect, closeInspect } = useSession()
  const kbd = useKeyboardUi()
  const finePointer = useFinePointer()
  const [pageHidden, setPageHidden] = useState(false)
  const [artReady, setArtReady] = useState(false)
  useEffect(() => {
    let active = true
    setArtReady(false)
    if (!battle) return
    void preloadImages(battleArtUrls(battle)).then(() => { if (active) setArtReady(true) })
    return () => { active = false }
  }, [battle?.battleId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])
  if (!battle || !activeCombatant(battle)) return null
  const inspectUnit = inspectUid ? [...battle.party, ...battle.enemies].find((c) => c.uid === inspectUid) : undefined
  const unitClick = (unit: Combatant) => {
    toggleInspect(unit.uid)
    playSfx('select')
  }
  return (
    <main className="app battle preview-screen" data-theme={theme}>
      <header className="battle-head">
        <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu<KeyHint>Esc</KeyHint></button>
        <div className="battle-title"><strong>TEAM PREVIEW</strong><span>{mode} · {difficulty}</span></div>
        <span><HelpButton /></span>
      </header>
      <p className="preview-note">{pointLabel(finePointer)} any unit to inspect. Enemy affinities are hidden until you hit them — or analyze mid-battle.</p>
      <section className={`arena ${pageHidden ? 'paused' : ''}`} aria-label="Enemy team preview" data-kbd-list="">
        <div className="arena-row enemies-row">
          {battle.enemies.map((unit, index) => (
            <ArenaUnit key={unit.uid} unit={unit} active={false} targetable={false} onClick={() => unitClick(unit)} kbd={{ index, current: kbd.current(index) }} />
          ))}
        </div>
        <div className="arena-vs" aria-hidden="true">VS</div>
        <div className="arena-row party-row">
          {battle.party.map((unit, index) => (
            <ArenaUnit key={unit.uid} unit={unit} active={false} targetable={false} onClick={() => unitClick(unit)} kbd={{ index: battle.enemies.length + index, current: kbd.current(battle.enemies.length + index) }} />
          ))}
        </div>
      </section>
      {inspectUnit && (
        <InspectPanel battle={battle} unit={inspectUnit} onClose={closeInspect}
          onAnalyze={() => doAction({ type: 'analyze', targetUid: inspectUnit.uid })} />
      )}
      <button type="button" className="start-button" data-kbd-primary disabled={!artReady} onClick={() => { setScreen('battle'); playSfx('summon') }}>
        {artReady ? 'Begin Battle!' : 'Preparing battle…'}<KeyHint>Enter</KeyHint>
      </button>
      <footer>Unofficial fan project, not affiliated with Atlus.</footer>
    </main>
  )
}
