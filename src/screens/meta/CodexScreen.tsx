import { useMemo, useState } from 'react'
import { searchCodex } from '../../lib/codex'
import { useSession } from '../../ui/SessionProvider'
import { HomeBackdrop } from '../../components/combat'
import { KeyHint } from '../../lib/useKeyboard'

export function CodexScreen() {
  const { theme, setScreen } = useSession()
  const [query, setQuery] = useState('')
  const hits = useMemo(() => searchCodex(query), [query])
  return (
    <main className="app meta" data-theme={theme}>
      <HomeBackdrop />
      <header className="hero">
        <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu<KeyHint>Esc</KeyHint></button>
        <p className="kicker">Rules</p>
        <h1>CODEX</h1>
        <p className="tagline">Short notes on how this fan simulator plays. Original text only.</p>
      </header>
      <label className="codex-search">
        Search
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="One More, Baton Pass, Hold Up…"
          autoComplete="off"
        />
      </label>
      <section className="codex-list" aria-live="polite">
        {hits.length === 0 && <p className="save-note">No entries match that search.</p>}
        {hits.map((entry) => (
          <article key={entry.id} className="codex-card">
            <h2>{entry.title}</h2>
            <p className="codex-tags">{entry.tags.join(' · ')}</p>
            <p>{entry.body}</p>
          </article>
        ))}
      </section>
      <footer>Unofficial fan project, not affiliated with Atlus.</footer>
    </main>
  )
}
