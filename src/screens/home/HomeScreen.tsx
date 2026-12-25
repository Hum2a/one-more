import { CHALLENGE_MODIFIERS, rewardMultiplier } from '../../engine/difficulty'
import { lazy, Suspense, useState } from 'react'
import { ELEMENT_LABEL, PARTY, JOKER_PERSONAS, SKILLS } from '../../game/data'
import type { Difficulty } from '../../engine'
import { playSfx } from '../../lib/audio'
import { HelpButton, KeyHint } from '../../lib/useKeyboard'
import { pointLabel, useFinePointer } from '../../lib/useLayout'
import { THEMES } from '../../lib/theme'
import { ThiefSprite } from '../../components/Sprites'
import { HomeBackdrop } from '../../components/combat'
import { useSession } from '../../ui/SessionProvider'
import type { Mode } from '../../ui/types'
import { Shop } from '../shop/Shop'
import { SpeedControl } from '../battle/SpeedControl'
import { SaveSlots } from './SaveSlots'
import { InstallButton } from './InstallButton'
import { encodeTeamCode, parseTeamCode } from '../../lib/teamCode'
import { MAX_TEAM_PRESETS } from '../../lib/teamPresets'
import { isFlagOn } from '../../lib/flags'
import { SoloReplaysButton } from '../replays/SoloReplays'
import type { SpectatorBrowserAdapter } from '../../multiplayer/spectatorClient'

const SpectatorBrowser = lazy(() => import('../replays/SpectatorBrowser').then((module) => ({ default: module.SpectatorBrowser })))

export function HomeScreen({ spectator, liveMatchId, hasLobby, hasOnline, hasRaid }: { spectator?: SpectatorBrowserAdapter; liveMatchId?: string; hasLobby?: boolean; hasOnline?: boolean; hasRaid?: boolean } = {}) {
  const {
    theme, setTheme, mode, setMode, difficulty, setDifficulty, difficultyRules, setDifficultyRules, bossId, setBossId, wallet, buy, sell, equip, unequip, team, toggleTeam, applyTeamCode, teamPresets, jokerPersonaId, jokerStockIds, jokerSkillIds, personaXp, recruited, setJokerLoadout, saveTeamPreset, deleteTeamPreset, startBattle, wave,
    setScreen, startTutorial, prefs, openPalace, openMementos, openChallenge,
  } = useSession()
  const finePointer = useFinePointer()
  const ownedPersonas = JOKER_PERSONAS.filter(p=>p.id==='arsene'||recruited.some(card=>card.ownerDefId==='joker'&&card.shadowId===p.id))
  const [teamCode, setTeamCode] = useState('')
  const [teamCodeMessage, setTeamCodeMessage] = useState('')
  const [presetName, setPresetName] = useState('')

  function currentTeamCode() {
    const loadouts = Object.fromEntries(team.filter((id) => wallet.loadouts[id]).map((id) => [id, wallet.loadouts[id]]))
    return parseTeamCode(encodeTeamCode(team, loadouts, team.includes('joker') ? jokerPersonaId : undefined, team.includes('joker') ? jokerStockIds : undefined, team.includes('joker') ? jokerSkillIds : undefined))
  }

  function importTeam() {
    try {
      const code = parseTeamCode(teamCode)
      const error = applyTeamCode(code)
      setTeamCodeMessage(error ?? 'Team imported. Owned equipment has been assigned.')
    } catch (error) { setTeamCodeMessage(error instanceof Error ? error.message : 'Invalid team code.') }
  }

  return (
    <main className="app home" data-theme={theme}>
      <HomeBackdrop />
      <header className="hero">
        <p className="kicker">Unofficial fan battle simulator</p>
        <h1>ONE<br />MORE!</h1>
        <p className="tagline">Hit the weakness. Pass the baton.<br />Finish with an All-Out Attack.</p>
        <HelpButton />
        <nav className="home-nav" aria-label="Game pages">
          <button type="button" className="ghost-btn" onClick={() => setScreen('shop')}>Shop</button>
          <button type="button" className="ghost-btn" onClick={() => setScreen('settings')}>Settings</button>
          <button type="button" className="ghost-btn" onClick={() => setScreen('codex')}>Codex</button>
          <button type="button" className="ghost-btn" onClick={() => setScreen('bestiary')}>Bestiary</button>
          <button type="button" className="ghost-btn" onClick={openPalace}>Palace campaign</button>
          <button type="button" className="ghost-btn" onClick={openMementos}>Mementos</button>
          <button type="button" className="ghost-btn" onClick={openChallenge}>Challenges</button>
          <button type="button" className="ghost-btn" onClick={() => setScreen('profile')}>Profile</button>
          <button type="button" className="ghost-btn" onClick={() => setScreen('compendium')}>Compendium</button>
          <button type="button" className="ghost-btn" onClick={() => startTutorial()}>{prefs.tutorialDone ? 'Guided battle' : 'First battle'}</button>
          {hasLobby && <button type="button" className="ghost-btn" onClick={() => setScreen('lobby')}>Multiplayer lobby</button>}
          {hasOnline && <button type="button" className="ghost-btn" onClick={() => setScreen('online')}>Online match</button>}
          {hasRaid && <button type="button" className="ghost-btn" onClick={() => setScreen('raid')}>Co-op raid</button>}
          {isFlagOn('multiplayer') && <SoloReplaysButton />}
          {isFlagOn('multiplayer') && spectator && <Suspense fallback={<span role="status">Loading spectator library…</span>}><SpectatorBrowser adapter={spectator} liveMatchId={liveMatchId} /></Suspense>}
          {isFlagOn('multiplayer') && <button type="button" className="ghost-btn" onClick={() => setScreen('hotseat')}>Local PvP</button>}
        </nav>
        <InstallButton />
      </header>

      <section className="home-mode" aria-label="Mode">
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
          {(['story', 'easy', 'normal', 'hard', 'merciless'] as Difficulty[]).map((d) => (
            <button key={d} type="button" className={difficulty === d ? 'selected' : ''} onClick={() => setDifficulty(d)} aria-pressed={difficulty === d}>
              {d[0].toUpperCase() + d.slice(1)}
            </button>
          ))}
        </div>
        <details>
          <summary>Custom difficulty and challenge modifiers</summary>
          <label><input type="checkbox" checked={difficultyRules?.enemyScale !== undefined} onChange={e => setDifficultyRules({ ...difficultyRules, modifiers: difficultyRules?.modifiers ?? [], enemyScale: e.target.checked ? 1 : undefined })} /> Override preset enemy strength</label>
          {difficultyRules?.enemyScale !== undefined && <label>Enemy strength: {difficultyRules.enemyScale.toFixed(2)}× <input type="range" min="0.5" max="2" step="0.05" value={difficultyRules.enemyScale} onChange={e => setDifficultyRules({ ...difficultyRules, enemyScale: Number(e.target.value) })} /></label>}
          <label><input type="checkbox" checked={difficultyRules?.aggression !== undefined} onChange={e => setDifficultyRules({ ...difficultyRules, modifiers: difficultyRules?.modifiers ?? [], aggression: e.target.checked ? 0.5 : undefined })} /> Override enemy weakness seeking</label>
          {difficultyRules?.aggression !== undefined && <label>Weakness seeking: {Math.round(difficultyRules.aggression * 100)}% <input type="range" min="0" max="1" step="0.05" value={difficultyRules.aggression} onChange={e => setDifficultyRules({ ...difficultyRules, aggression: Number(e.target.value) })} /></label>}
          <label><input type="checkbox" checked={difficultyRules?.healingLimit !== undefined} onChange={e => setDifficultyRules({ ...difficultyRules, modifiers: difficultyRules?.modifiers ?? [], healingLimit: e.target.checked ? 3 : undefined })} /> Limit recovery items per encounter</label>
          {difficultyRules?.healingLimit !== undefined && <label>Recovery items: {difficultyRules.healingLimit} <input type="range" min="0" max="10" value={difficultyRules.healingLimit} onChange={e => setDifficultyRules({ ...difficultyRules, healingLimit: Number(e.target.value) })} /></label>}
          <label><input type="checkbox" checked={difficultyRules?.escape === 'disabled'} onChange={e => setDifficultyRules({ ...difficultyRules, modifiers: difficultyRules?.modifiers ?? [], escape: e.target.checked ? 'disabled' : undefined })} /> Disable escape</label>
          {CHALLENGE_MODIFIERS.map(m => <label key={m.id}><input type="checkbox" checked={difficultyRules?.modifiers.includes(m.id) ?? false} onChange={e => setDifficultyRules({ ...difficultyRules, modifiers: e.target.checked ? [...difficultyRules?.modifiers ?? [], m.id] : (difficultyRules?.modifiers ?? []).filter(id => id !== m.id) })} /> {m.label} — {m.detail} (+{Math.round((m.reward - 1) * 100)}% rewards)</label>)}
          <p>Victory rewards ×{rewardMultiplier(difficultyRules).toFixed(2)}</p>
          <button type="button" onClick={() => setDifficultyRules(undefined)}>Reset custom rules</button>
        </details>
        <h3 className="speed-heading">Battle speed</h3>
        <SpeedControl label="Settings: battle speed" />
      </section>

      {mode === 'boss' && (
        <section className="home-boss" aria-label="Boss select">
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

      <section className="home-theme" aria-label="Theme">
        <h2>Theme</h2>
        <div className="theme-grid">
          {THEMES.map((entry) => (
            <button key={entry.id} type="button" className={`theme-card ${theme === entry.id ? 'selected' : ''}`} aria-pressed={theme === entry.id} onClick={() => { setTheme(entry.id); playSfx('select') }}>
              <strong>{entry.mark} {entry.name}</strong><span>{entry.blurb}</span>
            </button>
          ))}
        </div>
      </section>

      <Shop wallet={wallet} wave={wave} team={team} onBuy={buy} onSell={sell} onEquip={equip} onUnequip={unequip} />

      <SaveSlots />

      <section className="home-team" aria-label="Team select">
        <h2>Phantom Thieves <span className="hint">pick 1–4 ({team.length}/4)</span></h2>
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

      <section className="home-team-code" aria-label="Team code">
        <h2>Team presets and code</h2>
        {team.includes('joker') && <fieldset><legend>Wild Card loadout</legend>
          <label htmlFor="opening-persona">Starting Persona</label>
          <select id="opening-persona" value={jokerPersonaId ?? (jokerStockIds?.[0] ?? 'arsene')} onChange={e => setJokerLoadout(e.target.value, jokerStockIds)}>
            {ownedPersonas.filter(p => !jokerStockIds || jokerStockIds.includes(p.id)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <p>Select the available starting stock (at least one Persona). Skills follow your learned Persona progress.</p>
          {ownedPersonas.map(p => {
            const stock = jokerStockIds ?? ownedPersonas.map(v => v.id)
            return <label key={p.id} style={{display:'block'}}><input type="checkbox" checked={stock.includes(p.id)} disabled={stock.length===1 && stock.includes(p.id)} onChange={e => {
              const next = e.target.checked ? [...stock,p.id] : stock.filter(id=>id!==p.id)
              setJokerLoadout(jokerPersonaId && next.includes(jokerPersonaId) ? jokerPersonaId : next[0], next)
            }} /> {p.name} — {p.skills.join(', ')}</label>
          })}
          {(() => {
            const current = jokerPersonaId ?? jokerStockIds?.[0] ?? 'arsene'
            const learned = personaXp[current]?.skills ?? JOKER_PERSONAS.find(p => p.id === current)?.skills ?? []
            const selected = jokerSkillIds?.filter(id=>learned.includes(id)) ?? learned
            return <fieldset><legend>Opening Persona skills</legend>{learned.map(id=><label key={id} style={{display:'block'}}><input type="checkbox" checked={selected.includes(id)} disabled={selected.length===1 && selected.includes(id)} onChange={e=>{
              const next = e.target.checked ? [...selected,id] : selected.filter(v=>v!==id)
              setJokerLoadout(current,jokerStockIds,next)
            }}/>{SKILLS[id]?.name ?? id}</label>)}<button type="button" className="ghost-btn" onClick={()=>setJokerLoadout(current,jokerStockIds)}>Use all learned skills</button></fieldset>
          })()}
          <button type="button" className="ghost-btn" onClick={() => setJokerLoadout(undefined,undefined)}>Reset stock</button>
        </fieldset>}
        <p>Codes contain roster and equipment IDs only. Import requires you to own the equipment.</p>
        <label htmlFor="team-code">Code</label>
        <textarea id="team-code" value={teamCode} onChange={(event) => setTeamCode(event.target.value)} rows={3} />
        <div>
          <button type="button" className="ghost-btn" disabled={team.length === 0} onClick={() => { setTeamCode(JSON.stringify(currentTeamCode())); setTeamCodeMessage('Team code ready to copy.') }}>Create code</button>
          <button type="button" className="ghost-btn" onClick={importTeam}>Import code</button>
        </div>
        <label htmlFor="preset-name">Preset name</label>
        <input id="preset-name" maxLength={32} value={presetName} onChange={(event) => setPresetName(event.target.value)} />
        <button type="button" className="ghost-btn" disabled={team.length === 0 || !presetName.trim() || (teamPresets.length >= MAX_TEAM_PRESETS && !teamPresets.some((preset) => preset.name === presetName.trim()))} onClick={() => { saveTeamPreset(presetName.trim(), currentTeamCode()); setTeamCodeMessage('Preset saved with your game data.') }}>Save preset</button>
        <ul>
          {teamPresets.map((preset) => <li key={preset.name}>
            <span>{preset.name}</span>{' '}
            <button type="button" className="ghost-btn" onClick={() => setTeamCodeMessage(applyTeamCode(preset.code) ?? `Loaded ${preset.name}.`)}>Load</button>{' '}
            <button type="button" className="ghost-btn" onClick={() => deleteTeamPreset(preset.name)}>Delete</button>
          </li>)}
        </ul>
        <p role="status">{teamCodeMessage}</p>
      </section>

      <button type="button" className="start-button" data-kbd-primary disabled={team.length === 0} onClick={() => startBattle(mode, 1, undefined, undefined, true)}>
        {team.length > 0 ? <>Take Your Time — Fight!<KeyHint>Enter</KeyHint></> : 'Pick at least one'}
      </button>

      <section className="howto">
        <h2>How it works</h2>
        <p>Units fight on screen in the arena — {pointLabel(finePointer, false)} any sprite to inspect stats, skills and affinities (enemy affinities reveal as you hit them, or use Analyze). Joker is a Wild Card: switch his Persona once per turn from the Persona menu. Guns use limited ammo; Down Shot guarantees one knockdown per battle. Weakness hits and criticals knock shadows down and grant <strong>One More</strong> — act again, or <strong>Baton Pass</strong> to an ally (ranks 1–3 raise damage and healing, discount SP, and restore SP). Down every shadow for a <strong>Hold Up</strong> and an <strong>All-Out Attack</strong> that scales with how many thieves are standing. Guard halves damage and blocks knockdown. Burn, shock, freeze, dizzy, forget, sleep, confuse, fear, despair, rage, brainwash and hunger each have their own rules and <strong>Technical</strong> follow-ups. Buffs and debuffs stack to ±2 stages for three turns; Dekaja/Dekunda strip boosts or drops. In a Hold Up you can also <strong>negotiate</strong>: demand yen or an item, or recruit a shadow as a Persona card that teaches Joker a skill for the run — personalities matter, and refusal gives the shadows free turns. Battles earn yen for the item shop.{finePointer ? ' On desktop, hover previews affinities and every command has a keyboard shortcut — press ? for the list.' : ''}</p>
      </section>
      <footer>Unofficial fan project, not affiliated with Atlus. Original presentation; audio plays only from the licensed package. Names and game facts belong to their owners.</footer>
    </main>
  )
}
