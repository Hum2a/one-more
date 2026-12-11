import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ELEMENT_LABEL, ITEMS, PARTY, PERSONALITY_LABEL, SHADOWS, SKILLS } from './game/data'
import {
  activeCombatant, applyAction, buyItem, createBattle, demandYen, living, negotiationChance, normalizeWallet,
  performEnemyTurn, randomEnemyTeam,
  type Action, type BattleEvent, type BattleState, type Combatant, type DemandKind, type Difficulty, type Wallet,
} from './game/engine'
import { playSfx, setAudioTheme, setMuted, startMusic, stopMusic, type Sfx } from './lib/audio'
import { loadTheme, saveTheme, THEMES, type ThemeId } from './lib/theme'
import { shareResultCard } from './lib/shareCard'

type Mode = 'quick' | 'waves' | 'boss'
type Menu = 'main' | 'skills' | 'items' | 'baton'
interface Pending { action: 'attack' | 'gun' | 'skill' | 'item'; skillId?: string; itemId?: string; side: 'party' | 'enemy'; reviveOnly?: boolean }
interface Popup { amount?: number; label: string; key: number }

const SHADOW_POOL = SHADOWS.filter((s) => !s.boss).map((s) => s.id)
const WAVE_TIERS: string[][] = [
  ['pixie', 'jack-o-lantern', 'bicorn', 'silky'],
  ['bicorn', 'silky', 'berith', 'jack-frost', 'pyro-jack', 'kelpie', 'obariyon'],
  ['berith', 'eligor', 'archangel', 'nue', 'cait-sith', 'high-pixie', 'kelpie'],
  ['eligor', 'archangel', 'nue', 'rakshasa', 'succubus', 'shiki-ouji', 'high-pixie'],
  ['rakshasa', 'succubus', 'nue', 'archangel', 'eligor', 'kin-ki', 'shiki-ouji'],
]

function sfxForEvents(events: BattleEvent[]) {
  const kinds = new Set(events.map((e) => e.kind))
  const pick: Sfx | null = kinds.has('win') ? 'win' : kinds.has('lose') ? 'lose' : kinds.has('all-out') ? 'all-out'
    : kinds.has('crit') ? 'crit' : kinds.has('weak') || kinds.has('technical') ? 'weak' : kinds.has('heal') ? 'heal'
    : kinds.has('negotiate') ? 'heal' : kinds.has('charge') || kinds.has('summon') ? 'buff' : kinds.has('buff') ? 'buff' : kinds.has('down') ? 'down' : kinds.has('damage') ? 'hit' : kinds.has('miss') ? 'miss' : null
  if (pick) playSfx(pick)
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

function CombatantCard({ unit, active, targetable, onClick, popup }: {
  unit: Combatant; active: boolean; targetable: boolean; onClick?: () => void; popup?: Popup
}) {
  const weak = Object.entries(unit.affinities).filter(([, v]) => v === 'weak').map(([k]) => ELEMENT_LABEL[k as keyof typeof ELEMENT_LABEL])
  const buffs = (['atk', 'def', 'agi'] as const).filter((k) => unit.buffs[k].stage !== 0)
    .map((k) => `${k === 'atk' ? 'ATK' : k === 'def' ? 'DEF' : 'AGI'}${unit.buffs[k].stage > 0 ? '▲' : '▼'}`)
  return (
    <button
      type="button"
      className={`combatant ${unit.side} ${active ? 'active' : ''} ${unit.down ? 'down' : ''} ${unit.hp <= 0 ? 'dead' : ''} ${targetable ? 'targetable' : ''}`}
      onClick={onClick}
      disabled={!targetable}
      aria-label={`${unit.name}${unit.persona ? ` with ${unit.persona}` : ''}, HP ${unit.hp} of ${unit.maxHp}${unit.down ? ', knocked down' : ''}`}
    >
      {popup && <span key={popup.key} className="popup">{popup.label}</span>}
      <span className="silhouette" style={{ background: unit.accent }} aria-hidden="true">
        <span className="glyph">{unit.glyph}</span>
      </span>
      <span className="c-name">{unit.name}</span>
      {unit.persona && <span className="c-persona">{unit.persona}</span>}
      <Bar value={unit.hp} max={unit.maxHp} kind="hp" />
      {unit.side === 'party' && <Bar value={unit.sp} max={unit.maxSp} kind="sp" />}
      <span className="c-tags">
        {unit.down && unit.hp > 0 && <em className="tag down-tag">DOWN</em>}
        {unit.guarding && <em className="tag">GUARD</em>}
        {unit.charge && <em className="tag charge-tag">{unit.charge === 'phys' ? 'CHARGE' : 'CONCENTRATE'}</em>}
        {unit.fled && <em className="tag">LEFT</em>}
        {unit.status && <em className="tag status-tag">{unit.status.kind.toUpperCase()}</em>}
        {buffs.map((b) => <em key={b} className="tag">{b}</em>)}
      </span>
      {unit.side === 'enemy' && weak.length > 0 && <span className="c-weak">Weak: {weak.join(' · ')}</span>}
      {unit.side === 'enemy' && unit.personality && <span className="c-personality">{unit.personality}</span>}
    </button>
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
  const [screen, setScreen] = useState<'home' | 'battle'>('home')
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
  const [bossId, setBossId] = useState<'reaper' | 'alice'>('reaper')
  const [theme, setTheme] = useState<ThemeId>(() => loadTheme())
  const [wallet, setWallet] = useState<Wallet>(() => {
    try { return normalizeWallet(JSON.parse(localStorage.getItem('one-more:wallet') ?? 'null')) } catch { return normalizeWallet(null) }
  })
  const [negotiateTargetUid, setNegotiateTargetUid] = useState<string | null>(null)
  const [shareNote, setShareNote] = useState('')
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
      }
    }
    if (Object.keys(next).length) {
      setPopups(next)
      window.setTimeout(() => setPopups({}), 1300)
    }
    const big = events.find((e) => ['one-more', 'baton', 'holdup', 'all-out', 'negotiate', 'charge', 'summon'].includes(e.kind))
    if (big) {
      setBanner(big.kind === 'one-more' ? 'ONE MORE!' : big.kind === 'baton' ? 'BATON PASS!' : big.kind === 'holdup' ? 'HOLD UP!' : big.kind === 'negotiate' ? 'NEGOTIATION!' : big.kind === 'charge' ? 'CHARGED!' : big.kind === 'summon' ? 'REINFORCEMENTS!' : 'ALL-OUT ATTACK!')
      window.setTimeout(() => setBanner(null), 1400)
    }
  }, [])

  const startBattle = useCallback((nextMode: Mode, nextWave: number, carry?: Record<string, { hp: number; sp: number }>, recruited: BattleState['recruited'] = []) => {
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
    setScreen('battle')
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
    }, 1000)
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
              ['boss', 'Boss Fight', 'The Reaper’s shifting weakness, or Alice’s tea-party reinforcements.'],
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
              <button type="button" className={`mode-card ${bossId === 'reaper' ? 'selected' : ''}`} aria-pressed={bossId === 'reaper'} onClick={() => setBossId('reaper')}>
                <strong>The Reaper</strong><span>Weakness rotates every round. Megido and Deathbound.</span>
              </button>
              <button type="button" className={`mode-card ${bossId === 'alice' ? 'selected' : ''}`} aria-pressed={bossId === 'alice'} onClick={() => setBossId('alice')}>
                <strong>Alice</strong><span>Summons guests, charges a huge blast, and enrages when hurt.</span>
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
                  <span className="silhouette small" style={{ background: unit.accent }} aria-hidden="true"><span className="glyph">{unit.glyph}</span></span>
                  <strong>{unit.name}</strong>
                  <span>{unit.persona} · {unit.role}</span>
                  <span className="c-weak">Weak: {weak.join(' · ') || '—'}</span>
                </button>
              )
            })}
          </div>
        </section>

        <button type="button" className="start-button" disabled={team.length !== 4} onClick={() => startBattle(mode, 1)}>
          {team.length === 4 ? 'Take Your Time — Fight!' : `Pick ${4 - team.length} more`}
        </button>

        <section className="howto">
          <h2>How it works</h2>
          <p>Weakness hits and criticals knock shadows down and grant <strong>One More</strong> — act again, or <strong>Baton Pass</strong> to an ally for bonus power and SP. Down every shadow for a <strong>Hold Up</strong> and an <strong>All-Out Attack</strong>. Guard halves damage and blocks knockdown. Burn, shock, freeze and dizzy set up <strong>Technical</strong> hits. Buffs and debuffs last three turns. In a Hold Up you can also <strong>negotiate</strong>: demand yen or an item, or recruit a shadow as a Persona card that teaches Joker a skill for the run — personalities matter, and refusal gives the shadows free turns. Battles earn yen for the item shop.</p>
        </section>
        <footer>Unofficial fan project, not affiliated with Atlus. Original presentation and synthesized audio; names and game facts belong to their owners.</footer>
      </main>
    )
  }

  if (!battle || !active) return null
  const playerTurn = battle.phase === 'player'
  const ended = battle.phase === 'won' || battle.phase === 'lost'

  return (
    <main className="app battle" data-theme={theme}>
      <header className="battle-head">
        <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu</button>
        <div className="battle-title">
          <strong>{mode === 'boss' ? (bossId === 'alice' ? 'BOSS: ALICE' : 'BOSS: THE REAPER') : mode === 'waves' ? `WAVE ${wave}` : 'QUICK BATTLE'}</strong>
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
        <p className="boss-note">The Reaper’s aura: weak to <strong>{ELEMENT_LABEL[battle.bossWeakness]}</strong> this round.</p>
      )}
      {battle.enemies.some((e) => e.defId === 'alice' && e.hp > 0) && battle.phase !== 'won' && (
        <p className="boss-note">Alice summons guests at ⅔ and ⅓ HP, charges a blast every third round, and enrages below 30%.</p>
      )}

      <section className="enemies" aria-label="Shadows">
        {battle.enemies.map((unit) => (
          <CombatantCard key={unit.uid} unit={unit} active={unit.uid === active.uid && !ended} targetable={isTargetable(unit)} onClick={() => pickTarget(unit)} popup={popups[unit.uid]} />
        ))}
      </section>

      <section className="party" aria-label="Party">
        {battle.party.map((unit) => (
          <CombatantCard
            key={unit.uid} unit={unit} active={unit.uid === active.uid && !ended} targetable={isTargetable(unit)}
            onClick={() => menu === 'baton' ? doAction({ type: 'baton', targetUid: unit.uid }) : pickTarget(unit)}
            popup={popups[unit.uid]}
          />
        ))}
      </section>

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
          <h2>{battle.phase === 'won' ? 'VICTORY' : 'DEFEAT'}</h2>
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
                  outcome: battle.phase === 'won' ? 'VICTORY' : 'DEFEAT',
                  modeLabel: mode === 'boss' ? `Boss: ${bossId === 'alice' ? 'Alice' : 'The Reaper'}` : mode === 'waves' ? `Wave ${wave}` : 'Quick Battle',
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
              <button type="button" className="command" disabled={!playerTurn} onClick={() => { setPending({ action: 'gun', side: 'enemy' }); playSfx('select') }}>Gun</button>
              <button type="button" className="command primary" disabled={!playerTurn} onClick={() => { setMenu('skills'); setPending(null) }}>Persona</button>
              <button type="button" className="command" disabled={!playerTurn} onClick={() => { setMenu('items'); setPending(null) }}>Item</button>
              <button type="button" className="command" disabled={!playerTurn} onClick={() => doAction({ type: 'guard' })}>Guard</button>
              <button type="button" className="command baton-btn" disabled={!playerTurn || !battle.pendingOneMore} onClick={() => { setMenu('baton'); setPending(null) }}>
                Baton Pass{battle.batonRank > 0 ? ` (Rank ${battle.batonRank})` : ''}
              </button>
            </div>
          )}

          {menu === 'skills' && (
            <div className="skill-list">
              {active.skills.map((skillId) => {
                const skill = SKILLS[skillId]
                const hpCost = skill.hpCostPct ? Math.max(1, Math.round(active.maxHp * skill.hpCostPct / 100)) : 0
                const unaffordable = active.sp < skill.spCost || (hpCost > 0 && active.hp <= hpCost)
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
                    <span className="skill-name">{skill.name}</span>
                    <span className="skill-meta">
                      {skill.element ? ELEMENT_LABEL[skill.element] : skill.kind} · {skill.spCost > 0 ? `${skill.spCost} SP` : hpCost ? `${hpCost} HP` : 'Free'}
                      {skill.target.startsWith('all') ? ' · All' : ''}{skill.hits ? ` · ${skill.hits[0]}–${skill.hits[1]} hits` : ''}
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

      <section className="log" aria-label="Battle log">
        {battle.log.slice(-6).map((line, i) => <p key={`${i}-${line}`}>{line}</p>)}
      </section>
      <footer>Unofficial fan project, not affiliated with Atlus.</footer>
      <span className="sr-only">{living(battle.enemies).length} shadows remain.</span>
    </main>
  )
}
