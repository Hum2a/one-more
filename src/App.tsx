import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ELEMENT_LABEL, ITEMS, PARTY, SHADOWS, SKILLS } from './game/data'
import {
  activeCombatant, applyAction, createBattle, living, performEnemyTurn, randomEnemyTeam,
  type Action, type BattleEvent, type BattleState, type Combatant, type Difficulty,
} from './game/engine'
import { playSfx, setMuted, startMusic, stopMusic, type Sfx } from './lib/audio'

type Mode = 'quick' | 'waves' | 'boss'
type Menu = 'main' | 'skills' | 'items' | 'baton'
interface Pending { action: 'attack' | 'gun' | 'skill' | 'item'; skillId?: string; itemId?: string; side: 'party' | 'enemy'; reviveOnly?: boolean }
interface Popup { amount?: number; label: string; key: number }

const SHADOW_POOL = SHADOWS.filter((s) => s.id !== 'reaper').map((s) => s.id)
const WAVE_TIERS: string[][] = [
  ['pixie', 'jack-o-lantern', 'bicorn', 'silky'],
  ['bicorn', 'silky', 'berith', 'pixie', 'jack-o-lantern'],
  ['berith', 'eligor', 'archangel', 'nue', 'silky'],
  ['eligor', 'archangel', 'nue', 'rakshasa', 'succubus'],
  ['rakshasa', 'succubus', 'nue', 'archangel', 'eligor'],
]

function sfxForEvents(events: BattleEvent[]) {
  const kinds = new Set(events.map((e) => e.kind))
  const pick: Sfx | null = kinds.has('win') ? 'win' : kinds.has('lose') ? 'lose' : kinds.has('all-out') ? 'all-out'
    : kinds.has('crit') ? 'crit' : kinds.has('weak') || kinds.has('technical') ? 'weak' : kinds.has('heal') ? 'heal'
    : kinds.has('buff') ? 'buff' : kinds.has('down') ? 'down' : kinds.has('damage') ? 'hit' : kinds.has('miss') ? 'miss' : null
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
        {unit.status && <em className="tag status-tag">{unit.status.kind.toUpperCase()}</em>}
        {buffs.map((b) => <em key={b} className="tag">{b}</em>)}
      </span>
      {unit.side === 'enemy' && weak.length > 0 && <span className="c-weak">Weak: {weak.join(' · ')}</span>}
    </button>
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
  const popupKey = useRef(0)

  useEffect(() => { setMuted(mutedUi); localStorage.setItem('one-more:muted', mutedUi ? '1' : '0') }, [mutedUi])
  useEffect(() => { if (musicOn) startMusic(); else stopMusic() }, [musicOn])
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
    const big = events.find((e) => ['one-more', 'baton', 'holdup', 'all-out'].includes(e.kind))
    if (big) {
      setBanner(big.kind === 'one-more' ? 'ONE MORE!' : big.kind === 'baton' ? 'BATON PASS!' : big.kind === 'holdup' ? 'HOLD UP!' : 'ALL-OUT ATTACK!')
      window.setTimeout(() => setBanner(null), 1400)
    }
  }, [])

  const startBattle = useCallback((nextMode: Mode, nextWave: number, carry?: Record<string, { hp: number; sp: number }>) => {
    const seed = Math.floor(Math.random() * 2 ** 31)
    let enemyIds: string[]
    if (nextMode === 'boss') enemyIds = ['reaper']
    else if (nextMode === 'waves') {
      const tier = WAVE_TIERS[Math.min(WAVE_TIERS.length - 1, nextWave - 1)]
      enemyIds = randomEnemyTeam(seed, Math.min(4, 2 + Math.floor(nextWave / 2)), tier)
    } else enemyIds = randomEnemyTeam(seed, 3, SHADOW_POOL)
    setBattle(createBattle({ partyIds: team, enemyIds, difficulty, seed, carry }))
    setWave(nextWave)
    setMenu('main')
    setPending(null)
    setScreen('battle')
  }, [team, difficulty])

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
    startBattle('waves', wave + 1, carry)
  }

  if (screen === 'home') {
    return (
      <main className="app home">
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
              ['boss', 'Boss: The Reaper', 'One beefy shadow whose weakness keeps shifting.'],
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
          <p>Weakness hits and criticals knock shadows down and grant <strong>One More</strong> — act again, or <strong>Baton Pass</strong> to an ally for bonus power and SP. Down every shadow for a <strong>Hold Up</strong> and an <strong>All-Out Attack</strong>. Guard halves damage and blocks knockdown. Burn, shock, freeze and dizzy set up <strong>Technical</strong> hits. Buffs and debuffs last three turns.</p>
        </section>
        <footer>Unofficial fan project, not affiliated with Atlus. Original presentation and synthesized audio; names and game facts belong to their owners.</footer>
      </main>
    )
  }

  if (!battle || !active) return null
  const playerTurn = battle.phase === 'player'
  const ended = battle.phase === 'won' || battle.phase === 'lost'

  return (
    <main className="app battle">
      <header className="battle-head">
        <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu</button>
        <div className="battle-title">
          <strong>{mode === 'boss' ? 'BOSS' : mode === 'waves' ? `WAVE ${wave}` : 'QUICK BATTLE'}</strong>
          <span>Round {battle.round} · {difficulty}</span>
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

      {battle.phase === 'holdup' && (
        <section className="holdup-panel" aria-label="Hold up">
          <h2>HOLD UP!</h2>
          <p>Every shadow is down. Finish them?</p>
          <div className="command-row">
            <button type="button" className="command primary" onClick={() => doAction({ type: 'all-out' })}>All-Out Attack!</button>
            <button type="button" className="command" onClick={() => doAction({ type: 'spare' })}>Let them up</button>
          </div>
        </section>
      )}

      {ended && (
        <section className="results" aria-label="Results">
          <h2>{battle.phase === 'won' ? 'VICTORY' : 'DEFEAT'}</h2>
          <dl>
            <div><dt>Rounds</dt><dd>{battle.round}</dd></div>
            <div><dt>Damage dealt</dt><dd>{battle.stats.damageDealt}</dd></div>
            <div><dt>One Mores</dt><dd>{battle.stats.oneMores}</dd></div>
            <div><dt>All-Out Attacks</dt><dd>{battle.stats.allOuts}</dd></div>
            {mode === 'waves' && <div><dt>Wave reached</dt><dd>{wave}</dd></div>}
          </dl>
          <div className="command-row">
            {battle.phase === 'won' && mode === 'waves' && <button type="button" className="command primary" onClick={nextWave}>Wave {wave + 1} →</button>}
            <button type="button" className="command primary" onClick={() => startBattle(mode, mode === 'waves' ? 1 : wave)}>Rematch</button>
            <button type="button" className="command" onClick={() => setScreen('home')}>Menu</button>
          </div>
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
                      {skill.target.startsWith('all') ? ' · All' : ''}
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
