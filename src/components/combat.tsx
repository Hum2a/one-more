import { perkValues } from '../engine/bonds'
import { memo, useEffect, useRef, useState } from 'react'
import { AILMENT_LABEL, AILMENT_RULES, ELEMENT_LABEL, SKILLS, type BuffStat, type Element } from '../game/data'
import { effectiveAffinity, type BattleState, type Combatant } from '../engine'
import { AFFINITY_MARK, isKnownAffinity } from '../lib/bestiary'
import { pointLabel, useFinePointer } from '../lib/useLayout'
import { resolveUiArt } from '../lib/p5Art'
import { PersonaApparition, ShadowSprite, ThiefSprite } from './Sprites'
import type { Anim, Popup } from '../ui/types'

export const ELEMENT_ICON: Record<Element, string> = {
  phys: '⚔', gun: '◎', fire: '♨', ice: '❄', elec: 'ϟ', wind: '≋', psy: '◉', nuke: '☢', bless: '✚', curse: '☾', almighty: '✦',
}

function buffArrows(stage: number): string {
  const mark = stage > 0 ? '▲' : '▼'
  return mark.repeat(Math.abs(stage))
}

export function unitTags(unit: Combatant): string[] {
  const buffs = (['atk', 'def', 'agi'] as const).filter((k) => unit.buffs[k].stage !== 0)
    .map((k) => `${k === 'atk' ? 'ATK' : k === 'def' ? 'DEF' : 'AGI'}${buffArrows(unit.buffs[k].stage)} ${unit.buffs[k].turns}t`)
  return [
    ...(unit.down && unit.hp > 0 ? ['DOWN'] : []),
    ...(unit.guarding ? ['GUARD'] : []),
    ...(unit.charge ? [unit.charge === 'phys' ? 'CHARGE' : 'CONCENTRATE'] : []),
    ...(unit.barrier ? [unit.barrier === 'phys' ? 'TETRAKARN' : 'MAKARAKARN'] : []),
    ...(unit.fled ? ['LEFT'] : []),
    ...(unit.status ? [`${AILMENT_LABEL[unit.status.kind].toUpperCase()} ${unit.status.turns}t`] : []),
    ...buffs,
  ]
}

function inspectBuffLine(unit: Combatant): string | null {
  const parts = (['atk', 'def', 'agi'] as BuffStat[]).filter((stat) => unit.buffs[stat].stage !== 0)
    .map((stat) => `${stat.toUpperCase()} ${unit.buffs[stat].stage > 0 ? '+' : ''}${unit.buffs[stat].stage} (${unit.buffs[stat].turns} turns)`)
  return parts.length ? parts.join(' · ') : null
}

function ArtFrame({ src, className, imgClass }: { src: string | null; className: string; imgClass: string }) {
  const [show, setShow] = useState(!!src)
  useEffect(() => { setShow(!!src) }, [src])
  if (!src || !show) return null
  return (
    <div className={className} aria-hidden="true">
      <img className={imgClass} src={src} alt="" draggable={false} onError={() => setShow(false)} />
    </div>
  )
}

export const ArenaBackdrop = memo(function ArenaBackdrop({ alternate = false }: { alternate?: boolean }) {
  const src = (alternate ? resolveUiArt('titleBg') : null) ?? resolveUiArt('battleBg')
  const [show, setShow] = useState(!!src)
  useEffect(() => { setShow(!!src) }, [src])
  if (!src || !show) return null
  return (
    <img
      className="arena-bg"
      src={src}
      alt=""
      draggable={false}
      loading="lazy"
      decoding="async"
      fetchPriority="low"
      onError={() => setShow(false)}
    />
  )
})

export function HomeBackdrop() {
  const src = resolveUiArt('titleBg') ?? resolveUiArt('menuBg')
  const [show, setShow] = useState(!!src)
  useEffect(() => { setShow(!!src) }, [src])
  if (!src || !show) return null
  return (
    <div className="home-art" aria-hidden="true">
      <img className="home-art-img" src={src} alt="" draggable={false} onError={() => setShow(false)} />
      <div className="home-art-veil" />
    </div>
  )
}

export function VictoryArt() {
  return <ArtFrame src={resolveUiArt('victory')} className="victory-art" imgClass="victory-art-img" />
}

export const Bar = memo(function Bar({ value, max, kind }: { value: number; max: number; kind: 'hp' | 'sp' }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div className={`bar ${kind}`} aria-label={`${kind.toUpperCase()} ${value} of ${max}`}>
      <div className="bar-fill" style={{ transform: `scaleX(${pct / 100})` }} />
      <span>{value}</span>
    </div>
  )
})

function knownEnemyAffinities(unit: Combatant): [Element, string][] {
  if (unit.side !== 'enemy') return []
  return (Object.keys(ELEMENT_LABEL) as Element[])
    .filter((element) => unit.discovered[element])
    .map((element) => [element, String(unit.discovered[element])])
}

export interface ArenaUnitProps {
  unit: Combatant
  active: boolean
  targetable: boolean
  recommended?: boolean
  onClick?: () => void
  onSelect?: (unit: Combatant) => void
  popup?: Popup
  anim?: Anim | null
  kbd?: { index: number; current: boolean } | null
}

/** Compare only visible inputs, including keyboard position, preserving fresh callbacks. */
export function arenaUnitPropsEqual(a: ArenaUnitProps, b: ArenaUnitProps): boolean {
  return a.unit === b.unit && a.active === b.active && a.targetable === b.targetable
    && a.recommended === b.recommended && a.onClick === b.onClick && a.onSelect === b.onSelect
    && a.popup === b.popup && a.anim === b.anim
    && a.kbd?.index === b.kbd?.index && a.kbd?.current === b.kbd?.current
}

export function unitAnimation(anim: Anim | null, uid: string): Anim | null {
  return anim && (anim.actorUid === uid || anim.participantUids?.includes(uid) || anim.targetUids.includes(uid)) ? anim : null
}

export const ArenaUnit = memo(function ArenaUnit({ unit, active, targetable, recommended, onClick, onSelect, popup, anim, kbd }: ArenaUnitProps) {
  const activate = onSelect ? () => onSelect(unit) : onClick
  const finePointer = useFinePointer()
  const isActor = anim?.actorUid === unit.uid || !!anim?.participantUids?.includes(unit.uid)
  const isTarget = !!anim?.targetUids.includes(unit.uid)
  const showApparition = isActor && unit.side === 'party' && !!unit.persona && ['skill', 'switch', 'charge'].includes(anim?.kind ?? '')
  const inspects = !!activate && !targetable
  const known = knownEnemyAffinities(unit)
  const action = !activate ? '' : targetable ? ' Select to target.' : ` ${pointLabel(finePointer)} to inspect.`
  const classes = [
    'arena-unit', unit.side, active ? 'active' : '', unit.down ? 'down' : '', unit.hp <= 0 ? 'dead' : '',
    unit.fled ? 'fled' : '', targetable ? 'targetable' : '', inspects ? 'inspectable' : '',
    isActor ? 'lunging' : '', isTarget ? 'hit' : '', unit.boss ? 'boss' : '',
    recommended ? 'recommended' : '',
  ].join(' ')
  return (
    <button
      type="button" className={classes} onClick={activate} disabled={!activate}
      data-unit-uid={unit.uid}
      data-kbd-item={kbd ? '' : undefined}
      data-kbd-index={kbd?.index}
      data-kbd-current={kbd?.current ? 'true' : undefined}
      aria-current={kbd?.current ? 'true' : undefined}
    >
      <span className="sr-only">{`HP ${unit.hp} of ${unit.maxHp}${unit.side === 'party' ? `, SP ${unit.sp} of ${unit.maxSp}` : ''}${unit.down ? ', knocked down' : ''}.${action}`}</span>
      {known.length > 0 && (
        <span className="affinity-tip" aria-hidden="true">
          {known.map(([element, affinity]) => {
            const mark = isKnownAffinity(affinity) ? AFFINITY_MARK[affinity] : { letter: '?', word: affinity }
            return (
              <span key={element} className={`tip-aff aff-${affinity}`} title={mark.word}>
                <span className="aff-letter" aria-hidden="true">{mark.letter}</span>
                {ELEMENT_ICON[element]} {mark.word}
              </span>
            )
          })}
        </span>
      )}
      {popup && <span key={popup.key} className="popup">{popup.label}</span>}
      <span className="sprite-wrap">
        {showApparition && <span className="apparition"><PersonaApparition name={unit.persona!} /></span>}
        {isTarget && anim?.element && <span key={anim.key} className={`fx fx-${anim.element}`} aria-hidden="true">{ELEMENT_ICON[anim.element]}</span>}
        <span className="sprite-bob">
          {unit.side === 'party'
            ? <ThiefSprite defId={unit.defId} />
            : <ShadowSprite defId={unit.defId} />}
        </span>
        {unit.guarding && <span className="guard-shield" aria-hidden="true">⛨</span>}
        {unit.barrier && <span className="barrier-ring" aria-hidden="true" />}
      </span>
      <span className="plate">
        <span className="c-name">{unit.name}{unit.persona ? <em> · {unit.persona}</em> : ''}</span>
        <Bar value={unit.hp} max={unit.maxHp} kind="hp" />
        {unit.side === 'party' && <Bar value={unit.sp} max={unit.maxSp} kind="sp" />}
        <span className="c-tags">
          {unitTags(unit).map((tag) => <em key={tag} className={`tag ${tag === 'DOWN' ? 'down-tag' : ''}`}>{tag}</em>)}
          {unit.side === 'party' && <em className="tag ammo-tag">◎ {unit.ammo}</em>}
        </span>
      </span>
    </button>
  )
}, arenaUnitPropsEqual)

export function InspectPanel({ battle, unit, onClose, onAnalyze }: {
  battle: BattleState; unit: Combatant; onClose: () => void; onAnalyze: () => void
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus()
    return () => { if (trigger?.isConnected) trigger.focus() }
  }, [])
  const elements = Object.keys(ELEMENT_LABEL) as Element[]
  return (
    <section className="inspect" role="dialog" aria-modal="true" data-kbd-layer="inspect" aria-label={`${unit.name} details`}>
      <div className="inspect-head">
        <div className="inspect-sprite">
          {unit.side === 'party'
            ? <ThiefSprite defId={unit.defId} variant="portrait" />
            : <ShadowSprite defId={unit.defId} />}
        </div>
        <div>
          <h3>{unit.name}{unit.persona ? ` — ${unit.persona}` : ''}</h3>
          <p>{unit.role}{unit.personality ? ` · ${unit.personality}` : ''}</p>
          <p>Lv {unit.level} · HP {unit.hp}/{unit.maxHp} · SP {unit.sp}/{unit.maxSp}{unit.side === 'party' ? ` · Ammo ${unit.ammo}/${unit.maxAmmo}` : ''}</p>
          <p>St {unit.stats.st} · Ma {unit.stats.ma} · En {unit.stats.en} · Ag {unit.stats.ag} · Lu {unit.stats.lu}</p>
          {unit.loadout && Object.values(unit.loadout).some(Boolean) && (
            <p>Gear: {Object.values(unit.loadout).filter(Boolean).join(' · ')}</p>
          )}
          {unit.status && (
            <p>
              Ailment: {AILMENT_LABEL[unit.status.kind]} ({unit.status.turns} turns left)
              <span aria-hidden="true" style={{ color: AILMENT_RULES[unit.status.kind].tint }}> ●</span>
            </p>
          )}
          {inspectBuffLine(unit) && <p>Buffs: {inspectBuffLine(unit)}</p>}
          {unitTags(unit).length > 0 && <p>{unitTags(unit).join(' · ')}</p>}
        </div>
        <button ref={closeRef} type="button" className="ghost-btn" onClick={onClose} aria-label="Close details">✕</button>
      </div>
      <div className="affinity-grid" aria-label="Affinities">
        {elements.map((element) => {
          const known = unit.side === 'party' ? (effectiveAffinity(battle, unit, element) ?? 'neutral') : unit.discovered[element]
          return (
            <span key={element} className={`affinity-cell aff-${known ?? 'unknown'}`}>
              <strong>{ELEMENT_ICON[element]} {ELEMENT_LABEL[element]}</strong>
              <em>{known && isKnownAffinity(known) ? `${AFFINITY_MARK[known].letter} ${AFFINITY_MARK[known].word}` : known ? String(known).toUpperCase() : '???'}</em>
            </span>
          )
        })}
      </div>
      {unit.side === 'enemy' && (
        <button type="button" className="command analyze-btn" onClick={onAnalyze}>Analyze (Futaba) — reveal affinities</button>
      )}
      {unit.side === 'party' && !!battle.bondRanks?.[unit.defId] && <p className="inspect-skills"><strong>Bond rank {battle.bondRanks[unit.defId]}:</strong> {perkValues(battle.bondRanks[unit.defId]).labels.filter((label) => unit.defId === 'joker' || !label.startsWith('Wild Card')).join(' · ') || 'No battle perks unlocked yet.'}</p>}
      <p className="inspect-skills"><strong>Skills:</strong> {unit.skills.map((id) => SKILLS[id]?.name ?? id).join(' · ')}</p>
      {unit.passives.length > 0 && <p className="inspect-skills"><strong>Passives:</strong> {unit.passives.map((id) => SKILLS[id]?.name ?? id).join(' · ')}</p>}
      {unit.defId === 'joker' && unit.personaStock && (
        <p className="inspect-skills"><strong>Persona stock:</strong> {unit.personaStock.map((persona) => persona.name).join(' · ')}</p>
      )}
    </section>
  )
}
