import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AILMENT_LABEL, ELEMENT_LABEL, ITEMS, PARTY, PERSONALITY_LABEL, SHADOWS, SKILLS, type Element } from './game/data'
import {
  activeCombatant, applyAction, buyItem, createBattle, demandYen, effectiveAffinity, escapeChance, living, negotiationChance, normalizeWallet,
  performEnemyTurn, randomEnemyTeam, skillCosts,
  type Action, type BattleEvent, type BattleState, type Combatant, type DemandKind, type Difficulty, type Wallet,
} from './engine'
import { playSfx, setAudioTheme, setMuted, startMusic, stopMusic, type Sfx } from './lib/audio'
import { loadTheme, saveTheme, THEMES, type ThemeId } from './lib/theme'
import { shareResultCard } from './lib/shareCard'
import { PersonaApparition, ShadowSprite, ThiefSprite } from './components/Sprites'
import { resolveAllOutArt, resolveUiArt } from './lib/p5Art'

type Mode = 'quick' | 'waves' | 'boss'
type Menu = 'main' | 'skills' | 'items' | 'baton'
interface Pending { action: 'attack' | 'gun' | 'down-shot' | 'skill' | 'item'; skillId?: string; itemId?: string; side: 'party' | 'enemy'; reviveOnly?: boolean }
interface Anim { actorUid?: string; targetUids: string[]; element?: Element; kind: string; key: number }
interface Popup { amount?: number; label: string; key: number }

const SHADOW_POOL = SHADOWS.filter((s) => !s.boss).map((s) => s.id)
const WAVE_TIERS: string[][] = [
  ['slime', 'jack-frost', 'mothman', 'diego'],
  ['mothman', 'diego', 'black-frost', 'jack-frost', 'lucy', 'slime', 'pandora'],
  ['black-frost', 'quetzalcoatl', 'cendrillon', 'gorokichi', 'necronomicon', 'celestine', 'ella'],
  ['quetzalcoatl', 'cendrillon', 'gorokichi', 'valjean', 'lucy', 'fafnir', 'celestine'],
  ['valjean', 'lucy', 'gorokichi', 'cendrillon', 'quetzalcoatl', 'hereward', 'fafnir'],
]

function sfxForEvents(events: BattleEvent[]) {
  const kinds = new Set(events.map((e) => e.kind))
  const pick: Sfx | null = kinds.has('win') ? 'win' : kinds.has('lose') ? 'lose' : kinds.has('all-out') ? 'all-out'
    : kinds.has('instant') ? 'instant' : kinds.has('gun') ? 'gun' : kinds.has('switch') ? 'switch' : kinds.has('escape') ? 'escape'
    : kinds.has('crit') ? 'crit' : kinds.has('weak') || kinds.has('technical') ? 'weak' : kinds.has('heal') ? 'heal'
    : kinds.has('negotiate') ? 'heal' : kinds.has('summon') ? 'summon' : kinds.has('charge') ? 'buff' : kinds.has('buff') || kinds.has('barrier') || kinds.has('counter') ? 'buff' : kinds.has('down') ? 'down' : kinds.has('damage') ? 'hit' : kinds.has('miss') ? 'miss' : null
  if (pick) playSfx(pick)
}

function ArenaBackdrop() {
  const src = resolveUiArt('battleBg')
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
}

function HomeBackdrop() {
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

function VictoryArt() {
  const src = resolveUiArt('victory')
  const [show, setShow] = useState(!!src)
  useEffect(() => { setShow(!!src) }, [src])
  if (!src || !show) return null
  return (
    <div className="victory-art" aria-hidden="true">
      <img className="victory-art-img" src={src} alt="" draggable={false} onError={() => setShow(false)} />
    </div>
  )
}

function Bar({ value, max, kind }: { value: number; max: number; kind: 'hp' | 'sp' }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div className={`bar ${kind}`} aria-label={`${kind.toUpperCase()} ${value} of ${max}`}>
      <div className="bar-fill" style={{ width: `${pct}%` }} />
      <span>{value}</span>
    </div>
  )
}

const ELEMENT_ICON: Record<Element, string> = {
  phys: '⚔', gun: '◎', fire: '♨', ice: '❄', elec: 'ϟ', wind: '≋', psy: '◉', nuke: '☢', bless: '✚', curse: '☾', almighty: '✦',
}

function unitTags(unit: Combatant): string[] {
  const buffs = (['atk', 'def', 'agi'] as const).filter((k) => unit.buffs[k].stage !== 0)
    .map((k) => `${k === 'atk' ? 'ATK' : k === 'def' ? 'DEF' : 'AGI'}${unit.buffs[k].stage > 0 ? '▲' : '▼'}`)
  return [
    ...(unit.down && unit.hp > 0 ? ['DOWN'] : []),
    ...(unit.guarding ? ['GUARD'] : []),
    ...(unit.charge ? [unit.charge === 'phys' ? 'CHARGE' : 'CONCENTRATE'] : []),
    ...(unit.barrier ? [unit.barrier === 'phys' ? 'TETRAKARN' : 'MAKARAKARN'] : []),
    ...(unit.fled ? ['LEFT'] : []),
    ...(unit.status ? [AILMENT_LABEL[unit.status.kind].toUpperCase()] : []),
    ...buffs,
  ]
}

function ArenaUnit({ unit, active, targetable, onClick, popup, anim }: {
  unit: Combatant; active: boolean; targetable: boolean; onClick?: () => void; popup?: Popup; anim?: Anim | null
}) {
  const isActor = anim?.actorUid === unit.uid
  const isTarget = !!anim?.targetUids.includes(unit.uid)
  const showApparition = isActor && unit.side === 'party' && !!unit.persona && ['skill', 'switch', 'charge'].includes(anim?.kind ?? '')
  const classes = [
    'arena-unit', unit.side, active ? 'active' : '', unit.down ? 'down' : '', unit.hp <= 0 ? 'dead' : '',
    unit.fled ? 'fled' : '', targetable ? 'targetable' : '', isActor ? 'lunging' : '', isTarget ? 'hit' : '',
    unit.boss ? 'boss' : '',
  ].join(' ')
  return (
    <button
      type="button" className={classes} onClick={onClick}
      aria-label={`${unit.name}${unit.persona ? ` with ${unit.persona}` : ''}, HP ${unit.hp} of ${unit.maxHp}${unit.down ? ', knocked down' : ''}. Tap to inspect.`}
    >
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
}

function InspectPanel({ battle, unit, onClose, onAnalyze }: {
  battle: BattleState; unit: Combatant; onClose: () => void; onAnalyze: () => void
}) {
  const elements = Object.keys(ELEMENT_LABEL) as Element[]
  return (
    <section className="inspect" aria-label={`${unit.name} details`}>
      <div className="inspect-head">
        <div className="inspect-sprite">
          {unit.side === 'party'
            ? <ThiefSprite defId={unit.defId} variant="portrait" />
            : <ShadowSprite defId={unit.defId} />}
        </div>
        <div>
          <h3>{unit.name}{unit.persona ? ` — ${unit.persona}` : ''}</h3>
          <p>{unit.role}{unit.personality ? ` · ${unit.personality}` : ''}</p>
          <p>HP {unit.hp}/{unit.maxHp} · SP {unit.sp}/{unit.maxSp}{unit.side === 'party' ? ` · Ammo ${unit.ammo}/${unit.maxAmmo}` : ''}</p>
          <p>St {unit.stats.st} · Ma {unit.stats.ma} · En {unit.stats.en} · Ag {unit.stats.ag} · Lu {unit.stats.lu}</p>
          {unitTags(unit).length > 0 && <p>{unitTags(unit).join(' · ')}</p>}
        </div>
        <button type="button" className="ghost-btn" onClick={onClose} aria-label="Close details">✕</button>
      </div>
      <div className="affinity-grid" aria-label="Affinities">
        {elements.map((element) => {
          const known = unit.side === 'party' ? (effectiveAffinity(battle, unit, element) ?? 'neutral') : unit.discovered[element]
          return (
            <span key={element} className={`affinity-cell aff-${known ?? 'unknown'}`}>
              <strong>{ELEMENT_ICON[element]} {ELEMENT_LABEL[element]}</strong>
              <em>{known ? known.toUpperCase() : '???'}</em>
            </span>
          )
        })}
      </div>
      {unit.side === 'enemy' && (
        <button type="button" className="command analyze-btn" onClick={onAnalyze}>Analyze (Futaba) — reveal affinities</button>
      )}
      <p className="inspect-skills"><strong>Skills:</strong> {unit.skills.map((id) => SKILLS[id]?.name ?? id).join(' · ')}</p>
      {unit.passives.length > 0 && <p className="inspect-skills"><strong>Passives:</strong> {unit.passives.map((id) => SKILLS[id]?.name ?? id).join(' · ')}</p>}
      {unit.defId === 'joker' && unit.personaStock && (
        <p className="inspect-skills"><strong>Persona stock:</strong> {unit.personaStock.map((persona) => persona.name).join(' · ')}</p>
      )}
    </section>
  )
}

function Shop({ wallet, onBuy }: { wallet: Wallet; onBuy: (itemId: string) => void }) {
  return (
    <section className="shop" aria-label="Item shop">
      <h2>Item Shop <span className="hint">¥{wallet.yen.toLocaleString()}</span></h2>
      <div className="shop-grid">
        {ITEMS.map((item) => (
          <button key={item.id} type="button" className="shop-item" disabled={wallet.yen < item.price} onClick={() => onBuy(item.id)}>
            <strong>{item.name} ×{wallet.items[item.id] ?? 0}</strong>
            <span>{item.blurb}</span>
            <em>¥{item.price.toLocaleString()}</em>
          </button>
        ))}
      </div>
    </section>
  )
}

export default function App() {
  const [screen, setScreen] = useState<'home' | 'preview' | 'battle'>('home')
  const [mode, setMode] = useState<Mode>('quick')
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [team, setTeam] = useState<string[]>(['joker', 'skull', 'panther', 'mona'])
  const [battle, setBattle] = useState<BattleState | null>(null)
  const [wave, setWave] = useState(1)
  const [menu, setMenu] = useState<Menu>('main')
  const [pending, setPending] = useState<Pending | null>(null)
  const [popups, setPopups] = useState<Record<string, Popup>>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [mutedUi, setMutedUi] = useState(() => localStorage.getItem('one-more:muted') === '1')
  const [musicOn, setMusicOn] = useState(false)
  const [bossId, setBossId] = useState<'satan' | 'satanael'>('satan')
  const [theme, setTheme] = useState<ThemeId>(() => loadTheme())
  const [wallet, setWallet] = useState<Wallet>(() => {
    try { return normalizeWallet(JSON.parse(localStorage.getItem('one-more:wallet') ?? 'null')) } catch { return normalizeWallet(null) }
  })
  const [negotiateTargetUid, setNegotiateTargetUid] = useState<string | null>(null)
  const [shareNote, setShareNote] = useState('')
  const [anim, setAnim] = useState<Anim | null>(null)
  const [inspectUid, setInspectUid] = useState<string | null>(null)
  const [pageHidden, setPageHidden] = useState(false)
  const logRef = useRef<HTMLElement | null>(null)
  const animKey = useRef(0)
  const creditedRef = useRef<{ battleId: string; yen: number }>({ battleId: '', yen: 0 })
  const popupKey = useRef(0)

  useEffect(() => { setMuted(mutedUi); localStorage.setItem('one-more:muted', mutedUi ? '1' : '0') }, [mutedUi])
  useEffect(() => {
    setAudioTheme(theme)
    saveTheme(theme)
    document.documentElement.dataset.theme = theme
    if (musicOn) { stopMusic(); startMusic() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme])
  useEffect(() => { if (musicOn) startMusic(); else stopMusic() }, [musicOn])
  useEffect(() => { try { localStorage.setItem('one-more:wallet', JSON.stringify(wallet)) } catch { /* ignore */ } }, [wallet])
  useEffect(() => () => stopMusic(), [])
  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // `?perf=<seed>` starts one seeded quick battle for the headless harness.
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('perf')
    if (raw == null) return
    const seed = Number(raw)
    if (!Number.isInteger(seed) || seed < 0) return
    const partyIds = ['joker', 'skull', 'panther', 'mona']
    setMutedUi(true)
    setMode('quick')
    setDifficulty('normal')
    setTeam(partyIds)
    setBattle(createBattle({
      partyIds,
      enemyIds: randomEnemyTeam(seed, 3, SHADOW_POOL),
      difficulty: 'normal',
      seed,
    }))
    setWave(1)
    setMenu('main')
    setScreen('battle')
  }, [])
  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [battle?.log.length])

  const showEvents = useCallback((events: BattleEvent[]) => {
    sfxForEvents(events)
    const next: Record<string, Popup> = {}
    for (const e of events) {
      if (!e.targetUid) continue
      if (e.kind === 'damage' || e.kind === 'weak' || e.kind === 'crit' || e.kind === 'technical' || e.kind === 'resist' || e.kind === 'repel') {
        next[e.targetUid] = { amount: e.amount, label: `${e.kind === 'weak' ? 'WEAK ' : e.kind === 'crit' ? 'CRITICAL ' : e.kind === 'technical' ? 'TECHNICAL ' : ''}${e.amount ?? ''}`, key: ++popupKey.current }
      } else if (e.kind === 'heal' || e.kind === 'drain') {
        next[e.targetUid] = { amount: e.amount, label: `+${e.amount ?? ''}`, key: ++popupKey.current }
      } else if (e.kind === 'miss' || e.kind === 'null') {
        next[e.targetUid] = { label: e.kind === 'miss' ? 'MISS' : 'NULL', key: ++popupKey.current }
      } else if (e.kind === 'instant') {
        next[e.targetUid] = { label: 'INSTANT KILL!', key: ++popupKey.current }
      } else if (e.kind === 'status') {
        next[e.targetUid] = { label: e.text.includes('afflicted') ? e.text.split('afflicted with ')[1]?.replace('!', '').toUpperCase() ?? 'STATUS' : 'STATUS', key: ++popupKey.current }
      }
    }
    if (Object.keys(next).length) {
      setPopups(next)
      window.setTimeout(() => setPopups({}), 1300)
    }
    const mainEvent = events.find((e) => e.actorUid && ['damage', 'weak', 'crit', 'technical', 'resist', 'heal', 'buff', 'status', 'instant', 'barrier', 'counter', 'gun', 'switch', 'charge', 'all-out'].includes(e.kind))
    if (mainEvent) {
      const targets = [...new Set(events.filter((e) => e.targetUid && e.targetUid !== mainEvent.actorUid).map((e) => e.targetUid!))]
      setAnim({
        actorUid: mainEvent.actorUid, targetUids: targets, element: mainEvent.element,
        kind: mainEvent.skillId ? 'skill' : mainEvent.kind, key: ++animKey.current,
      })
      window.setTimeout(() => setAnim(null), 950)
    }
    const big = events.find((e) => ['one-more', 'baton', 'holdup', 'all-out', 'negotiate', 'charge', 'summon'].includes(e.kind))
    if (big) {
      setBanner(big.kind === 'one-more' ? 'ONE MORE!' : big.kind === 'baton' ? 'BATON PASS!' : big.kind === 'holdup' ? 'HOLD UP!' : big.kind === 'negotiate' ? 'NEGOTIATION!' : big.kind === 'charge' ? 'CHARGED!' : big.kind === 'summon' ? 'REINFORCEMENTS!' : 'ALL-OUT ATTACK!')
      window.setTimeout(() => setBanner(null), 1400)
    }
  }, [])

  const startBattle = useCallback((nextMode: Mode, nextWave: number, carry?: Record<string, { hp: number; sp: number }>, recruited: BattleState['recruited'] = [], preview = false) => {
    const seed = Math.floor(Math.random() * 2 ** 31)
    let enemyIds: string[]
    if (nextMode === 'boss') enemyIds = [bossId]
    else if (nextMode === 'waves') {
      const tier = WAVE_TIERS[Math.min(WAVE_TIERS.length - 1, nextWave - 1)]
      enemyIds = randomEnemyTeam(seed, Math.min(4, 2 + Math.floor(nextWave / 2)), tier)
    } else enemyIds = randomEnemyTeam(seed, 3, SHADOW_POOL)
    setBattle(createBattle({ partyIds: team, enemyIds, difficulty, seed, carry, items: wallet.items, recruited }))
    setWave(nextWave)
    setMenu('main')
    setPending(null)
    setInspectUid(null)
    setAnim(null)
    setScreen(preview ? 'preview' : 'battle')
  }, [team, difficulty, bossId, wallet.items])

  const doAction = useCallback((action: Action) => {
    setBattle((current) => {
      if (!current) return current
      const { state, events } = applyAction(current, action)
      showEvents(events)
      return state
    })
    setMenu('main')
    setPending(null)
  }, [showEvents])

  // Enemy turns play out automatically with a beat between them.
  useEffect(() => {
    if (!battle || battle.phase !== 'enemy') return
    const timer = window.setTimeout(() => {
      setBattle((current) => {
        if (!current || current.phase !== 'enemy') return current
        const { state, events } = performEnemyTurn(current)
        showEvents(events)
        return state
      })
    }, 1250)
    return () => window.clearTimeout(timer)
  }, [battle, showEvents])

  useEffect(() => {
    if (!battle) return
    setWallet((current) => JSON.stringify(current.items) === JSON.stringify(battle.items) ? current : { ...current, items: { ...battle.items } })
  }, [battle?.items]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!battle) return
    if (creditedRef.current.battleId !== battle.battleId) creditedRef.current = { battleId: battle.battleId, yen: 0 }
    const delta = battle.stats.yenEarned - creditedRef.current.yen
    if (delta > 0) {
      creditedRef.current.yen = battle.stats.yenEarned
      setWallet((current) => ({ ...current, yen: current.yen + delta }))
    }
  }, [battle])

  const buy = useCallback((itemId: string) => {
    setWallet((current) => buyItem(current, itemId))
    playSfx('select')
  }, [])

  const active = battle ? activeCombatant(battle) : null
  const turnOrder = useMemo(() => {
    if (!battle) return []
    return battle.queue.slice(battle.queueIndex).map((uid) => [...battle.party, ...battle.enemies].find((c) => c.uid === uid)).filter(Boolean) as Combatant[]
  }, [battle])

  const toggleTeam = (id: string) => {
    playSfx('select')
    setTeam((current) => current.includes(id) ? current.filter((t) => t !== id) : current.length < 4 ? [...current, id] : current)
  }

  const pickTarget = (unit: Combatant) => {
    if (!pending) return
    if (pending.action === 'attack') doAction({ type: 'attack', targetUid: unit.uid })
    else if (pending.action === 'gun') doAction({ type: 'gun', targetUid: unit.uid })
    else if (pending.action === 'down-shot') doAction({ type: 'down-shot', targetUid: unit.uid })
    else if (pending.action === 'skill' && pending.skillId) doAction({ type: 'skill', skillId: pending.skillId, targetUid: unit.uid })
    else if (pending.action === 'item' && pending.itemId) doAction({ type: 'item', itemId: pending.itemId, targetUid: unit.uid })
  }

  const isTargetable = (unit: Combatant) => {
    if (!battle || battle.phase !== 'player') return false
    if (menu === 'baton') return unit.side === 'party' && unit.hp > 0 && unit.uid !== active?.uid && !battle.actedUids.includes(unit.uid)
    if (!pending || unit.side !== pending.side) return false
    if (pending.reviveOnly) return unit.hp <= 0
    return unit.hp > 0
  }

  const nextWave = () => {
    if (!battle) return
    const carry = Object.fromEntries(battle.party.map((p) => [p.defId, {
      hp: Math.min(p.maxHp, Math.max(1, p.hp) + Math.round(p.maxHp * 0.35)),
      sp: Math.min(p.maxSp, p.sp + Math.round(p.maxSp * 0.25)),
    }]))
    startBattle('waves', wave + 1, carry, battle.recruited)
  }

  if (screen === 'home') {
    return (
      <main className="app home" data-theme={theme}>
        <HomeBackdrop />
        <header className="hero">
          <p className="kicker">Unofficial fan battle simulator</p>
          <h1>ONE<br />MORE!</h1>
          <p className="tagline">Hit the weakness. Pass the baton.<br />Finish with an All-Out Attack.</p>
        </header>

        <section aria-label="Mode">
          <h2>Mode</h2>
          <div className="mode-grid">
            {([
              ['quick', 'Quick Battle', 'A random team of three shadows.'],
              ['waves', 'Wave Mode', 'Escalating teams; HP/SP carry over with a breather between waves.'],
              ['boss', 'Boss Fight', 'Satan’s shifting weakness, or Satanael’s summoned rebels.'],
            ] as [Mode, string, string][]).map(([id, name, blurb]) => (
              <button key={id} type="button" className={`mode-card ${mode === id ? 'selected' : ''}`} onClick={() => { setMode(id); playSfx('select') }} aria-pressed={mode === id}>
                <strong>{name}</strong><span>{blurb}</span>
              </button>
            ))}
          </div>
          <div className="difficulty" role="group" aria-label="Difficulty">
            {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
              <button key={d} type="button" className={difficulty === d ? 'selected' : ''} onClick={() => setDifficulty(d)} aria-pressed={difficulty === d}>
                {d[0].toUpperCase() + d.slice(1)}
              </button>
            ))}
          </div>
        </section>

        {mode === 'boss' && (
          <section aria-label="Boss select">
            <h2>Boss</h2>
            <div className="mode-grid">
              <button type="button" className={`mode-card ${bossId === 'satan' ? 'selected' : ''}`} aria-pressed={bossId === 'satan'} onClick={() => setBossId('satan')}>
                <strong>Satan</strong><span>Weakness rotates every round. Megido and Deathbound.</span>
              </button>
              <button type="button" className={`mode-card ${bossId === 'satanael' ? 'selected' : ''}`} aria-pressed={bossId === 'satanael'} onClick={() => setBossId('satanael')}>
                <strong>Satanael</strong><span>Summons rebels, charges a huge blast, and enrages when hurt.</span>
              </button>
            </div>
          </section>
        )}

        <section aria-label="Theme">
          <h2>Theme</h2>
          <div className="theme-grid">
            {THEMES.map((entry) => (
              <button key={entry.id} type="button" className={`theme-card ${theme === entry.id ? 'selected' : ''}`} aria-pressed={theme === entry.id} onClick={() => { setTheme(entry.id); playSfx('select') }}>
                <strong>{entry.mark} {entry.name}</strong><span>{entry.blurb}</span>
              </button>
            ))}
          </div>
        </section>

        <Shop wallet={wallet} onBuy={buy} />

        <section aria-label="Team select">
          <h2>Phantom Thieves <span className="hint">pick 4 ({team.length}/4)</span></h2>
          <div className="team-grid">
            {PARTY.map((unit) => {
              const weak = Object.entries(unit.affinities).filter(([, v]) => v === 'weak').map(([k]) => ELEMENT_LABEL[k as keyof typeof ELEMENT_LABEL])
              return (
                <button key={unit.id} type="button" className={`team-card ${team.includes(unit.id) ? 'selected' : ''}`} onClick={() => toggleTeam(unit.id)} aria-pressed={team.includes(unit.id)}>
                  <span className="team-sprite" aria-hidden="true"><ThiefSprite defId={unit.id} variant="portrait" /></span>
                  <strong>{unit.name}</strong>
                  <span>{unit.persona} · {unit.role}</span>
                  <span className="c-weak">Weak: {weak.join(' · ') || '—'}</span>
                </button>
              )
            })}
          </div>
        </section>

        <button type="button" className="start-button" disabled={team.length !== 4} onClick={() => startBattle(mode, 1, undefined, [], true)}>
          {team.length === 4 ? 'Take Your Time — Fight!' : `Pick ${4 - team.length} more`}
        </button>

        <section className="howto">
          <h2>How it works</h2>
          <p>Units fight on screen in the arena — tap any sprite to inspect stats, skills and affinities (enemy affinities reveal as you hit them, or use Analyze). Joker is a Wild Card: switch his Persona once per turn from the Persona menu. Guns use limited ammo; Down Shot guarantees one knockdown per battle. Weakness hits and criticals knock shadows down and grant <strong>One More</strong> — act again, or <strong>Baton Pass</strong> to an ally for bonus power and SP. Down every shadow for a <strong>Hold Up</strong> and an <strong>All-Out Attack</strong>. Guard halves damage and blocks knockdown. Burn, shock, freeze and dizzy set up <strong>Technical</strong> hits. Buffs and debuffs last three turns. In a Hold Up you can also <strong>negotiate</strong>: demand yen or an item, or recruit a shadow as a Persona card that teaches Joker a skill for the run — personalities matter, and refusal gives the shadows free turns. Battles earn yen for the item shop.</p>
        </section>
        <footer>Unofficial fan project, not affiliated with Atlus. Original presentation and synthesized audio; names and game facts belong to their owners.</footer>
      </main>
    )
  }

  if (!battle || !active) return null
  const playerTurn = battle.phase === 'player'
  const ended = battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'escaped'
  const inspectUnit = inspectUid ? [...battle.party, ...battle.enemies].find((c) => c.uid === inspectUid) : undefined
  const unitClick = (unit: Combatant) => {
    if (menu === 'baton' && isTargetable(unit)) { doAction({ type: 'baton', targetUid: unit.uid }); return }
    if (pending && isTargetable(unit)) { pickTarget(unit); return }
    setInspectUid((current) => current === unit.uid ? null : unit.uid)
    playSfx('select')
  }

  if (screen === 'preview') {
    return (
      <main className="app battle preview-screen" data-theme={theme}>
        <header className="battle-head">
          <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu</button>
          <div className="battle-title"><strong>TEAM PREVIEW</strong><span>{mode} · {difficulty}</span></div>
          <span />
        </header>
        <p className="preview-note">Tap any unit to inspect. Enemy affinities are hidden until you hit them — or analyze mid-battle.</p>
        <section className={`arena ${pageHidden ? 'paused' : ''}`} aria-label="Enemy team preview">
          <div className="arena-row enemies-row">
            {battle.enemies.map((unit) => (
              <ArenaUnit key={unit.uid} unit={unit} active={false} targetable={false} onClick={() => unitClick(unit)} />
            ))}
          </div>
          <div className="arena-vs" aria-hidden="true">VS</div>
          <div className="arena-row party-row">
            {battle.party.map((unit) => (
              <ArenaUnit key={unit.uid} unit={unit} active={false} targetable={false} onClick={() => unitClick(unit)} />
            ))}
          </div>
        </section>
        {inspectUnit && (
          <InspectPanel battle={battle} unit={inspectUnit} onClose={() => setInspectUid(null)}
            onAnalyze={() => doAction({ type: 'analyze', targetUid: inspectUnit.uid })} />
        )}
        <button type="button" className="start-button" onClick={() => { setScreen('battle'); playSfx('summon') }}>
          Begin Battle!
        </button>
        <footer>Unofficial fan project, not affiliated with Atlus.</footer>
      </main>
    )
  }

  return (
    <main className="app battle" data-theme={theme} data-phase={battle.phase}>
      <header className="battle-head">
        <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu</button>
        <div className="battle-title">
          <strong>{mode === 'boss' ? (bossId === 'satanael' ? 'BOSS: SATANAEL' : 'BOSS: SATAN') : mode === 'waves' ? `WAVE ${wave}` : 'QUICK BATTLE'}</strong>
          <span>Round {battle.round} · {difficulty} · ¥{wallet.yen.toLocaleString()}</span>
        </div>
        <div className="head-toggles">
          <button type="button" className="ghost-btn" aria-pressed={musicOn} onClick={() => setMusicOn((v) => !v)}>{musicOn ? '♪ On' : '♪ Off'}</button>
          <button type="button" className="ghost-btn" aria-pressed={mutedUi} onClick={() => setMutedUi((v) => !v)}>{mutedUi ? 'Muted' : 'Sound'}</button>
        </div>
      </header>

      <div className="turn-order" aria-label="Turn order">
        {turnOrder.slice(0, 8).map((unit, i) => (
          <span key={`${unit.uid}-${i}`} className={`turn-chip ${unit.side} ${i === 0 ? 'now' : ''}`} style={{ borderColor: unit.accent }}>{unit.name}</span>
        ))}
      </div>

      {banner && <div className="banner" role="status">{banner}</div>}
      {battle.bossWeakness && battle.phase !== 'won' && (
        <p className="boss-note">Satan’s aura: weak to <strong>{ELEMENT_LABEL[battle.bossWeakness]}</strong> this round.</p>
      )}
      {battle.enemies.some((e) => e.defId === 'satanael' && e.hp > 0) && battle.phase !== 'won' && (
        <p className="boss-note">Satanael summons rebels at ⅔ and ⅓ HP, charges a blast every third round, and enrages below 30%.</p>
      )}

      {anim?.kind === 'all-out' && (() => {
        const allOutSrc = resolveAllOutArt(battle.party.map((member) => member.defId))
        return allOutSrc ? (
          <div className="all-out-art" aria-hidden="true">
            <img className="all-out-art-img" src={allOutSrc} alt="" draggable={false} />
          </div>
        ) : null
      })()}

      <section className={`arena ${pageHidden ? 'paused' : ''} ${battle.phase === 'holdup' ? 'holdup-pose' : ''} ${anim?.kind === 'all-out' ? 'all-out-rush' : ''} ${anim && ['weak', 'crit'].includes(anim.kind) ? 'shake' : ''}`} aria-label="Battle arena">
        <ArenaBackdrop />
        <div className="arena-row enemies-row">
          {battle.enemies.map((unit) => (
            <ArenaUnit key={unit.uid} unit={unit} active={unit.uid === active.uid && !ended} targetable={isTargetable(unit)} onClick={() => unitClick(unit)} popup={popups[unit.uid]} anim={anim} />
          ))}
        </div>
        <div className="arena-row party-row">
          {battle.party.map((unit) => (
            <ArenaUnit key={unit.uid} unit={unit} active={unit.uid === active.uid && !ended} targetable={isTargetable(unit)} onClick={() => unitClick(unit)} popup={popups[unit.uid]} anim={anim} />
          ))}
        </div>
      </section>

      {inspectUnit && (
        <InspectPanel battle={battle} unit={inspectUnit} onClose={() => setInspectUid(null)}
          onAnalyze={() => doAction({ type: 'analyze', targetUid: inspectUnit.uid })} />
      )}

      {battle.phase === 'holdup' && (() => {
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
      })()}

      {ended && (
        <section className="results" aria-label="Results">
          {battle.phase === 'won' && <VictoryArt />}
          <h2>{battle.phase === 'won' ? 'VICTORY' : battle.phase === 'escaped' ? 'ESCAPED' : 'DEFEAT'}</h2>
          <dl>
            <div><dt>Rounds</dt><dd>{battle.round}</dd></div>
            <div><dt>Damage dealt</dt><dd>{battle.stats.damageDealt}</dd></div>
            <div><dt>One Mores</dt><dd>{battle.stats.oneMores}</dd></div>
            <div><dt>All-Out Attacks</dt><dd>{battle.stats.allOuts}</dd></div>
            {mode === 'waves' && <div><dt>Wave reached</dt><dd>{wave}</dd></div>}
            <div><dt>Yen earned</dt><dd>¥{battle.stats.yenEarned.toLocaleString()}</dd></div>
          </dl>
          <div className="command-row">
            {battle.phase === 'won' && mode === 'waves' && <button type="button" className="command primary" onClick={nextWave}>Wave {wave + 1} →</button>}
            <button type="button" className="command primary" onClick={() => startBattle(mode, mode === 'waves' ? 1 : wave)}>Rematch</button>
            <button type="button" className="command" onClick={() => setScreen('home')}>Menu</button>
            <button type="button" className="command" onClick={async () => {
              try {
                const result = await shareResultCard({
                  outcome: battle.phase === 'won' ? 'VICTORY' : battle.phase === 'escaped' ? 'ESCAPED' : 'DEFEAT',
                  modeLabel: mode === 'boss' ? `Boss: ${bossId === 'satanael' ? 'Satanael' : 'Satan'}` : mode === 'waves' ? `Wave ${wave}` : 'Quick Battle',
                  party: battle.party.map((member) => member.name),
                  rounds: battle.round, damage: battle.stats.damageDealt, oneMores: battle.stats.oneMores,
                  allOuts: battle.stats.allOuts, yenEarned: battle.stats.yenEarned, theme,
                })
                setShareNote(result === 'shared' ? 'Result card shared.' : result === 'downloaded' ? 'Result card downloaded.' : '')
              } catch { setShareNote('Could not create the result card on this device.') }
            }}>Share result card</button>
          </div>
          {shareNote && <p className="hint-line" role="status">{shareNote}</p>}
          <Shop wallet={wallet} onBuy={buy} />
        </section>
      )}

      {!ended && battle.phase !== 'holdup' && (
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
              <button type="button" className="command primary" disabled={!playerTurn} onClick={() => { setMenu('skills'); setPending(null) }}>Persona</button>
              <button type="button" className="command" disabled={!playerTurn} onClick={() => { setMenu('items'); setPending(null) }}>Item</button>
              <button type="button" className="command" disabled={!playerTurn} onClick={() => doAction({ type: 'guard' })}>Guard</button>
              <button type="button" className="command baton-btn" disabled={!playerTurn || !battle.pendingOneMore} onClick={() => { setMenu('baton'); setPending(null) }}>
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
              <p className="hint-line">Tap an ally who hasn’t acted to pass the baton.</p>
              <button type="button" className="command" onClick={() => setMenu('main')}>← Back</button>
            </div>
          )}
          {pending && <button type="button" className="command cancel" onClick={() => setPending(null)}>Cancel target</button>}
        </section>
      )}

      <section className="log" aria-label="Battle log" ref={logRef}>
        {battle.log.map((line, i) => <p key={`${i}-${line}`}>{line}</p>)}
      </section>
      <footer>Unofficial fan project, not affiliated with Atlus.</footer>
      <span className="sr-only">{living(battle.enemies).length} shadows remain.</span>
    </main>
  )
}
