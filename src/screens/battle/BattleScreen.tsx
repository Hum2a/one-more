import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ARENAS, ELEMENT_LABEL, SKILLS } from '../../game/data'
import { activeCombatant, bossScriptOf, living, type Combatant } from '../../engine'
import { playSfx } from '../../lib/audio'
import { rendererName } from '../../lib/flags'
import { prefersReducedMotion, readJuiceSettings, writeJuiceSettings } from '../../lib/juice'
import { resolveAllOutArt, resolvePersonaArt, resolvePartySprite, resolveShadowArt } from '../../lib/p5Art'
import { HelpButton, KeyHint, useKeyboardUi } from '../../lib/useKeyboard'
import { ArenaBackdrop, ArenaUnit, Bar, InspectPanel, unitAnimation } from '../../components/combat'
import { useSession } from '../../ui/SessionProvider'
import { cssScale, speedFactor } from '../../lib/battleSpeed'
import { useLayout } from '../../lib/useLayout'
import { BattleLog } from './BattleLog'
import { HoldupPanel } from './HoldupPanel'
import { SkipButton, SpeedControl } from './SpeedControl'
import { AutoControls, AutoHud } from './AutoControls'
import { CommandMenu } from './CommandMenu'
import { isTargetable } from './targeting'
import type { ScenePresentation } from '../../scene3d/presentation'
import { ARENA_VARIANTS, encounterArenaContext, selectArena } from '../../scene3d/arenaCatalog'
import { canUseScene3D } from '../../scene3d/capabilities'
import { ResultsPanel } from '../results/ResultsPanel'
import { TipToast, TutorialCoach } from '../meta/TutorialCoach'

const BattleScene3D = lazy(() => import('../../scene3d/BattleScene3D'))

export function BattleScreen() {
  const session = useSession()
  const kbd = useKeyboardUi()
  const { profile, battle, theme, mode, wave, difficulty, palace, mementos, bossId, wallet, muted, speed, setMutedUi, musicOn, toggleMusic, banner, anim, juice, popups, pending, menu, inspectUid, setScreen, doAction, requestAction, toggleInspect, closeInspect, goBack, prefs } = session
  const [pageHidden, setPageHidden] = useState(false)
  const [juiceOn, setJuiceOn] = useState(() => readJuiceSettings().enabled)
  const [logOpen, setLogOpen] = useState(false)
  const [arenaPreview, setArenaPreview] = useState('')
  const showArenaGallery = import.meta.env.DEV && new URLSearchParams(window.location.search).has('arenaGallery')
  const layout = useLayout()
  const sideLog = layout === 'desktop' || layout === 'wide'
  const logRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])
  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [battle?.log.length])

  const active = battle ? activeCombatant(battle) : null
  const turnOrder = useMemo(() => {
    if (!battle) return []
    return battle.queue.slice(battle.queueIndex).map((uid) => [...battle.party, ...battle.enemies].find((c) => c.uid === uid)).filter(Boolean) as Combatant[]
  }, [battle])

  const unitClick = useCallback((unit: Combatant) => {
    if (!battle || !active) return
    const canTarget = isTargetable(battle, menu, pending, active, unit)
    if (menu === 'baton' && canTarget) { doAction({ type: 'baton', targetUid: unit.uid }); return }
    if (pending && canTarget) {
      if (pending.action === 'attack') doAction({ type: 'attack', targetUid: unit.uid })
      else if (pending.action === 'gun') doAction({ type: 'gun', targetUid: unit.uid })
      else if (pending.action === 'down-shot') requestAction({ type: 'down-shot', targetUid: unit.uid })
      else if (pending.action === 'skill' && pending.skillId) doAction({ type: 'skill', skillId: pending.skillId, targetUid: unit.uid })
      else if (pending.action === 'item' && pending.itemId) requestAction({ type: 'item', itemId: pending.itemId, targetUid: unit.uid })
      return
    }
    toggleInspect(unit.uid)
    playSfx('select')
  }, [battle, active, menu, pending, doAction, requestAction, toggleInspect])

  if (!battle || !active) return null
  const playerTurn = battle.phase === 'player'
  const ended = battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'escaped'
  const inspectUnit = inspectUid ? [...battle.party, ...battle.enemies].find((c) => c.uid === inspectUid) : undefined
  const targetable = (unit: Combatant) => isTargetable(battle, menu, pending, active, unit)
  const pendingElement = pending?.action === 'skill' && pending.skillId
    ? SKILLS[pending.skillId]?.element
    : pending?.action === 'gun' || pending?.action === 'down-shot'
      ? 'gun' as const
      : pending?.action === 'attack' ? 'phys' as const : undefined
  const recommended = (unit: Combatant) => Boolean(prefs.recommendWeak && pendingElement && unit.discovered[pendingElement] === 'weak')
  const keyboardList = Boolean(pending) || menu === 'baton'
  const kbdIndexByUid = new Map<string, number>()
  if (keyboardList) {
    let cursor = 0
    for (const unit of [...battle.enemies, ...battle.party]) {
      if (targetable(unit)) kbdIndexByUid.set(unit.uid, cursor++)
    }
  }
  const arenaDef = ARENAS.find((item) => item.theme === theme) ?? ARENAS[0]
  const presentation: ScenePresentation = {
    arena: selectArena({ id: arenaDef.id, ...arenaDef.scene3d }, encounterArenaContext({
      mode, wave, palaceFloorIndex: palace?.run.floorIndex, mementosDepth: mementos?.run.depth, enemies: battle.enemies,
      override: showArenaGallery ? arenaPreview : undefined, low: prefs.quality === 'low',
    })),
    effectsOn: prefs.effectsOn,
    units: [...battle.enemies, ...battle.party].map((unit, index) => ({
      uid: unit.uid,
      side: unit.side,
      index: unit.side === 'enemy' ? index : index - battle.enemies.length,
      count: unit.side === 'enemy' ? battle.enemies.length : battle.party.length,
      alive: unit.hp > 0 && !unit.fled,
      down: unit.down,
      active: unit.uid === active.uid,
      targetable: targetable(unit),
      accent: unit.accent,
      artUrl: unit.side === 'party' ? resolvePartySprite(unit.defId) : resolveShadowArt(unit.defId),
    })),
    actorUid: anim?.actorUid,
    participantUids: anim?.participantUids,
    targetUids: anim?.targetUids ?? [],
    animationKey: anim?.key,
    animationKind: anim?.impact ?? anim?.kind,
    animationSpeed: speedFactor(speed),
    reducedMotion: prefersReducedMotion() || !prefs.effectsOn,
    hitStop: juice.hitStop,
    effectElement: anim?.element,
    summonArt: anim?.kind === 'skill' ? resolvePersonaArt([...battle.party, ...battle.enemies].find((u) => u.uid === anim.actorUid)?.persona) : null,
    lowQuality: prefs.quality === 'low',
  }

  const toolsEl = (!ended || !sideLog) ? (
    <div className="battle-tools">
      {!ended && <SpeedControl />}
      {!ended && (
        <button type="button" className="ghost-btn" aria-pressed={juiceOn} onClick={() => {
          const next = { ...readJuiceSettings(), enabled: !juiceOn }
          writeJuiceSettings(next)
          setJuiceOn(next.enabled)
          playSfx('select')
        }}>{juiceOn ? 'Juice On' : 'Juice Off'}</button>
      )}
      {!ended && <SkipButton />}
      {!ended && <AutoControls />}
      {!sideLog && <button type="button" className="ghost-btn" aria-expanded={logOpen} onClick={() => setLogOpen((open) => !open)}>Log</button>}
    </div>
  ) : null

  return (
    <main
      className="app battle"
      data-theme={theme}
      data-phase={battle.phase}
      data-speed={speed}
      data-fx={prefs.effectsOn ? 'on' : 'off'}
      style={{ '--fx-scale': cssScale(speed) } as CSSProperties}
      onContextMenu={(event) => {
        event.preventDefault()
        goBack()
      }}
    >
      <header className="battle-head">
        <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu</button>
        <div className="battle-title">
          <strong>{mode === 'boss' ? (bossId === 'satanael' ? 'BOSS: SATANAEL' : 'BOSS: SATAN') : mode === 'waves' ? `WAVE ${wave}` : mode==='palace' ? `PALACE FLOOR ${wave}`  : mode==='mementos'? `MEMENTOS DEPTH ${wave}` : mode==='challenge'?`CHALLENGE STAGE ${wave}`:'QUICK BATTLE'}</strong>
          <span>Round {battle.round} · {difficulty} · ¥{wallet.yen.toLocaleString()}</span>
        </div>
        {sideLog && toolsEl}
        {sideLog && !ended && <AutoHud />}
        <div className="head-toggles">
          <button type="button" className="ghost-btn" aria-pressed={musicOn} onClick={toggleMusic}>{musicOn ? '♪ On' : '♪ Off'}</button>
          <button type="button" className="ghost-btn" aria-pressed={muted} onClick={() => setMutedUi(!muted)}>{muted ? 'Muted' : 'Sound'}{!ended && <KeyHint>M</KeyHint>}</button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              const target = living(battle.enemies)[0] ?? battle.enemies[0]
              if (target) toggleInspect(target.uid)
            }}
          >
            Analysis
          </button>
          <HelpButton />
        </div>
      </header>

      {!sideLog && toolsEl}
      {!sideLog && !ended && <AutoHud />}

      {banner && <div className="banner" role="status">{banner}</div>}
      {anim?.kind === 'all-out' && (() => {
        const allOutSrc = resolveAllOutArt(battle.party.map((member) => member.defId))
        return allOutSrc ? (
          <div className="all-out-art" aria-hidden="true">
            <img className="all-out-art-img" src={allOutSrc} alt="" draggable={false} />
          </div>
        ) : null
      })()}

      {/* Wrappers are display:contents below 1024px, so phone and tablet keep this order. */}
      <div className="battle-stage">
        <div className="turn-order" aria-label="Turn order" tabIndex={0}>
          {turnOrder.slice(0, 8).map((unit, i) => (
            <span key={`${unit.uid}-${i}`} className={`turn-chip ${unit.side} ${i === 0 ? 'now' : ''}`} style={{ borderColor: unit.accent }}>{unit.name}</span>
          ))}
        </div>
        {battle.bossWeakness && battle.phase !== 'won' && (
          <p className="boss-note">Boss aura: weak to <strong>{ELEMENT_LABEL[battle.bossWeakness]}</strong> this round.</p>
        )}
        {battle.phase !== 'won' && battle.enemies.filter((e) => e.hp > 0).map((enemy) => {
          const script = bossScriptOf(enemy)
          if (!script?.telegraph) return null
          return <p key={enemy.uid} className="boss-note">{script.telegraph.text}</p>
        })}
        {showArenaGallery && <label>3D arena gallery <select value={arenaPreview} onChange={(event) => setArenaPreview(event.target.value)}>
          <option value="">Encounter default</option>
          {ARENA_VARIANTS.map((arena) => <option key={arena.id} value={arena.id}>{arena.name}</option>)}
        </select></label>}
        <section className={`arena ${pageHidden ? 'paused' : ''} ${battle.phase === 'holdup' ? 'holdup-pose' : ''} ${anim?.kind === 'all-out' ? 'all-out-rush' : ''} ${juice.shake || (anim && ['weak', 'crit'].includes(anim.impact ?? anim.kind)) ? 'shake' : ''} ${juice.hitStop ? 'hit-stop' : ''} ${juice.flash ? 'flash' : ''}`} aria-label="Battle arena" data-kbd-list={keyboardList ? '' : undefined}>
          {rendererName() === '3d' && canUseScene3D() && <Suspense fallback={null}><BattleScene3D presentation={presentation} onPick={(uid) => {
            const unit = [...battle.enemies, ...battle.party].find((candidate) => candidate.uid === uid)
            if (unit) unitClick(unit)
          }} /></Suspense>}
          <ArenaBackdrop alternate={profile.backdrop === 'title'} />
          <div className="arena-row enemies-row">
            {battle.enemies.map((unit) => {
              const kbdIndex = kbdIndexByUid.get(unit.uid)
              return <ArenaUnit key={unit.uid} unit={unit} active={unit.uid === active.uid && !ended} targetable={targetable(unit)} recommended={recommended(unit)} onSelect={unitClick} popup={popups[unit.uid]} anim={unitAnimation(anim, unit.uid)} kbd={kbdIndex == null ? null : { index: kbdIndex, current: kbd.current(kbdIndex) }} />
            })}
          </div>
          <div className="arena-row party-row">
            {battle.party.map((unit) => {
              const kbdIndex = kbdIndexByUid.get(unit.uid)
              return <ArenaUnit key={unit.uid} unit={unit} active={unit.uid === active.uid && !ended} targetable={targetable(unit)} recommended={recommended(unit)} onSelect={unitClick} popup={popups[unit.uid]} anim={unitAnimation(anim, unit.uid)} kbd={kbdIndex == null ? null : { index: kbdIndex, current: kbd.current(kbdIndex) }} />
            })}
          </div>
        </section>
      </div>

      <div className="battle-rail">
        <aside className="party-status" aria-label="Party status">
          {battle.party.map((unit) => (
            <div key={unit.uid} className={`party-status-card${unit.uid === active.uid && !ended ? ' active' : ''}${unit.hp <= 0 ? ' dead' : ''}${unit.down ? ' down' : ''}`}>
              <span className="c-name">{unit.name}{unit.down ? <em className="tag down-tag">DOWN</em> : ''}</span>
              {unit.persona && <span className="party-status-persona">{unit.persona}</span>}
              <Bar value={unit.hp} max={unit.maxHp} kind="hp" />
              <Bar value={unit.sp} max={unit.maxSp} kind="sp" />
            </div>
          ))}
        </aside>
        {inspectUnit && (
          <InspectPanel battle={battle} unit={inspectUnit} onClose={closeInspect}
            onAnalyze={() => doAction({ type: 'analyze', targetUid: inspectUnit.uid })} />
        )}
      </div>

      <div className="battle-actions">
        {battle.phase === 'holdup' && <HoldupPanel />}
        {ended && <ResultsPanel />}
        {!ended && battle.phase !== 'holdup' && <CommandMenu playerTurn={playerTurn} />}
      </div>

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {ended ? (battle.phase === 'won' ? 'Victory.' : battle.phase === 'escaped' ? 'Escaped.' : 'Defeat.')
          : battle.phase === 'holdup' ? 'Hold Up. Choose an All-Out Attack, negotiate, or spare them.'
          : battle.pendingOneMore ? `One More. ${active.name} acts again, or pass the baton.`
          : playerTurn ? `${active.name}'s turn.` : `${active.name} is moving.`}
      </p>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="battle-announcement">
        {battle.log.slice(-4).join(' ')}
      </p>
      {sideLog ? <BattleLog variant="panel" /> : (
        <section className="log" aria-label="Recent log" tabIndex={0} ref={logRef}>
          {battle.log.map((line, i) => <p key={`${i}-${line}`}>{line}</p>)}
        </section>
      )}
      {!sideLog && logOpen && <BattleLog variant="sheet" onClose={() => setLogOpen(false)} />}
      <footer>Unofficial fan project, not affiliated with Atlus.</footer>
      <span className="sr-only">{living(battle.enemies).length} shadows remain.</span>
      <TipToast />
      {session.tutorialActive && <TutorialCoach />}
    </main>
  )
}
