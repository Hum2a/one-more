import { ACHIEVEMENTS } from '../../lib/achievements'
import { PERSONA_BY_ID } from '../../game/data'
import { HomeBackdrop } from '../../components/combat'
import { useSession } from '../../ui/SessionProvider'
import { resolveUiArt } from '../../lib/p5Art'
import { KeyHint } from '../../lib/useKeyboard'
import './profile.css'
import { RankedLeaderboard } from '../multiplayer/RankedLeaderboard'
import type { RankedClient } from '../../multiplayer/rankedClient'

export function ProfileScreen({ rankedClient }: { rankedClient?: RankedClient } = {}) {
  const { theme, profile, compendium, setScreen, setProfileTitle, setProfileBackdrop, setProfileAccent } = useSession()
  const favourite = Object.entries(profile.personaUses).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0]
  const title = ACHIEVEMENTS.find(a => a.id === profile.title)
  const alternateArt = resolveUiArt('titleBg')
  const known = new Set(compendium.filter(id => PERSONA_BY_ID[id]))
  return (
    <main className="app meta" data-theme={theme}>
      <HomeBackdrop />
      <header className="hero">
        <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu<KeyHint>Esc</KeyHint></button>
        <p className="kicker">Local profile</p>
        <h1>YOUR RECORD</h1>
        <p>{title?.title ?? 'New recruit'}</p>
      </header>
      <p>Progress stays on this device and is included in save exports. No account required.</p>
      <section className="codex-card" aria-label="Career records">
        <h2>Career records</h2>
        <dl className="profile-records">
          <dt>Victories</dt><dd>{profile.wins}</dd>
          <dt>Defeats</dt><dd>{profile.losses}</dd>
          <dt>Escapes</dt><dd>{profile.escapes}</dd>
          <dt>Recruited</dt><dd>{profile.tracker.recruits}</dd>
          <dt>Play time (approx.)</dt><dd>{Math.floor(profile.playedSeconds / 3600)}h {Math.floor(profile.playedSeconds % 3600 / 60)}m</dd>
          <dt>Most-used Persona</dt><dd>{favourite ? PERSONA_BY_ID[favourite]?.name ?? favourite : 'Not yet recorded'}</dd>
          <dt>Compendium</dt><dd>{known.size} / {Object.keys(PERSONA_BY_ID).length}</dd>
          {['quick', 'waves', 'boss','palace','mementos','challenge'].map(mode => <div key={mode} className="profile-mode"><dt>{mode} wins</dt><dd>{profile.modeWins[mode] ?? 0}</dd></div>)}
        </dl>
      </section>
      <section aria-label="Achievement gallery">
        <h2>Achievements · {profile.tracker.unlocked.length}/{ACHIEVEMENTS.length}</h2>
        {ACHIEVEMENTS.map(entry => {
          const unlocked = profile.tracker.unlocked.includes(entry.id)
          return <article className="codex-card" key={entry.id}><h3>{entry.title} · {unlocked ? 'Unlocked' : 'Locked'}</h3><p>{entry.description}</p><button type="button" className="ghost-btn" disabled={!unlocked} aria-pressed={profile.title === entry.id} onClick={() => setProfileTitle(profile.title === entry.id ? undefined : entry.id)}>{profile.title === entry.id ? 'Clear title' : 'Equip title'}</button></article>
        })}
      </section>
      <section className="codex-card" aria-label="Unlockable theme">
        <h2>Theme accents</h2>
        <p>Earn Extra Turns to unlock the Violet accent for the Persona 5 theme.</p>
        <button type="button" className="ghost-btn" aria-pressed={!profile.accent} onClick={() => setProfileAccent(undefined)}>Classic</button>
        <button type="button" className="ghost-btn" aria-pressed={profile.accent === 'violet'} disabled={!profile.tracker.unlocked.includes('five-one-mores')} onClick={() => setProfileAccent('violet')}>Violet</button>
      </section>
      <section className="codex-card" aria-label="Unlockable battle backdrops">
        <h2>Battle backdrops</h2>
        <p>Earn Untouched to unlock the alternative backdrop. Art is available only from the licensed package.</p>
        <button type="button" className="ghost-btn" aria-pressed={!profile.backdrop} onClick={() => setProfileBackdrop(undefined)}>Default backdrop</button>
        <button type="button" className="ghost-btn" aria-pressed={profile.backdrop === 'title'} disabled={!alternateArt || !profile.tracker.unlocked.includes('untouched')} onClick={() => setProfileBackdrop('title')}>Alternative backdrop{!alternateArt ? ' (art unavailable)' : ''}</button>
      </section>
      {rankedClient && <RankedLeaderboard client={rankedClient} />}
    </main>
  )
}

export function AchievementNotices() {
  const { achievementNotices, dismissAchievements } = useSession()
  if (!achievementNotices.length) return null
  return <aside className="profile-unlock-toast" role="status"><strong>Achievement unlocked</strong>{achievementNotices.map(id=><p key={id}>{ACHIEVEMENTS.find(a=>a.id===id)?.title}</p>)}<button type="button" className="ghost-btn" onClick={dismissAchievements}>Dismiss</button></aside>
}
