import { ELEMENT_LABEL, SHADOWS } from '../../game/data'
import { AFFINITY_MARK, BESTIARY_ELEMENTS, speciesName } from '../../lib/bestiary'
import { ELEMENT_ICON } from '../../components/combat'
import { HomeBackdrop } from '../../components/combat'
import { KeyHint } from '../../lib/useKeyboard'
import { useSession } from '../../ui/SessionProvider'

export function BestiaryScreen() {
  const { theme, setScreen, bestiary, forgetSpecies, forgetBestiary } = useSession()
  const known = SHADOWS.filter((shadow) => bestiary[shadow.id])
  return (
    <main className="app meta" data-theme={theme}>
      <HomeBackdrop />
      <header className="hero">
        <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu<KeyHint>Esc</KeyHint></button>
        <p className="kicker">Memory</p>
        <h1>BESTIARY</h1>
        <p className="tagline">Affinities you have already seen. Unknowns stay ??? until a hit or Analyze.</p>
      </header>
      <p className="save-note">{known.length} of {SHADOWS.length} shadows recorded. Works offline on this device.</p>
      {known.length > 0 && (
        <button type="button" className="ghost-btn" onClick={() => forgetBestiary()}>Forget all</button>
      )}
      <section className="bestiary-list">
        {known.length === 0 && <p className="save-note">No charts yet. Hit a weakness or Analyze during a fight.</p>}
        {known.map((shadow) => {
          const memory = bestiary[shadow.id]
          return (
            <article key={shadow.id} className="codex-card">
              <div className="bestiary-head">
                <h2>{speciesName(shadow.id)}</h2>
                <button type="button" className="ghost-btn" onClick={() => forgetSpecies(shadow.id)}>Forget</button>
              </div>
              <div className="affinity-grid" aria-label={`${shadow.name} affinities`}>
                {BESTIARY_ELEMENTS.map((element) => {
                  const knownAff = memory[element]
                  const mark = knownAff ? AFFINITY_MARK[knownAff] : null
                  return (
                    <span key={element} className={`affinity-cell aff-${knownAff ?? 'unknown'}`}>
                      <strong>{ELEMENT_ICON[element]} {ELEMENT_LABEL[element]}</strong>
                      <em>{mark ? `${mark.letter} ${mark.word}` : '???'}</em>
                    </span>
                  )
                })}
              </div>
            </article>
          )
        })}
      </section>
      <footer>Unofficial fan project, not affiliated with Atlus.</footer>
    </main>
  )
}
