import { bondRank, wildcardSlots } from '../../engine/bonds'
import { VelvetRoomPanel } from './VelvetRoomPanel'
import { useState } from 'react'
import { ELEMENT_LABEL, SKILLS } from '../../game/data'
import { P5ArtImage } from '../../components/P5ArtImage'
import { HomeBackdrop } from '../../components/combat'
import { COMPENDIUM_IDS, compendiumCompletion, compendiumEntry, recallCost, canRecall } from '../../lib/compendium'
import { resolvePersonaArt } from '../../lib/p5Art'
import { useSession } from '../../ui/SessionProvider'

export function CompendiumScreen() {
  const { theme, setScreen, compendium, seenPersonas, recruited, wallet, personaXp, bonds, recallPersona } = useSession()
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [ownedOnly, setOwnedOnly] = useState(false)
  const [velvet, setVelvet] = useState(false)
  const stock = ['arsene', ...recruited.filter((card) => card.ownerDefId === 'joker').map((card) => card.shadowId)]
  const completion = compendiumCompletion(compendium)
  const query = filter.trim().toLocaleLowerCase()
  const entries = COMPENDIUM_IDS.map((id) => compendiumEntry(id, compendium, stock)).filter((entry) => entry !== null)
    .filter((entry) => (!ownedOnly || entry.owned) && (!query || [entry.persona.name, entry.persona.role, entry.arcana ?? '',
      ...Object.keys(entry.persona.affinities), ...entry.persona.skills.map((id) => SKILLS[id]?.name ?? id)]
      .some((value) => value.toLocaleLowerCase().includes(query))))
  const detail = selected ? compendiumEntry(selected, compendium, stock) : null

  return <main className="app meta" data-theme={theme}>
    <HomeBackdrop />
    <header className="hero">
      <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu</button>
      <p className="kicker">Persona record</p>
      <h1>COMPENDIUM</h1>
      <p className="tagline">{completion.owned} of {completion.total} entries recruited. Stock {stock.length}/{wildcardSlots(bondRank(bonds?.joker ?? 0))}.</p>
    </header>
    <button type="button" className="ghost-btn" aria-pressed={velvet} onClick={() => setVelvet(!velvet)}>{velvet ? 'Return to Compendium' : 'Velvet Room'}</button>
    {velvet ? <VelvetRoomPanel /> : <>
    <label className="codex-search">Filter by name, arcana, affinity or skill
      <input value={filter} onChange={(event) => setFilter(event.target.value)} type="search" />
    </label>
    <label className="setting-check"><input type="checkbox" checked={ownedOnly} onChange={(event) => setOwnedOnly(event.target.checked)} /> Owned only</label>
    <div className="compendium-layout">
      <section className="codex-list" aria-label="Persona entries">
        {entries.length === 0 && <p className="save-note">No matching entries.</p>}
        {entries.map(({ persona, owned, inStock }) => <button key={persona.id} type="button" className="codex-card compendium-choice" aria-pressed={selected === persona.id} onClick={() => setSelected(persona.id)}>
          <strong>{owned || seenPersonas.includes(persona.id) ? persona.name : '???'}</strong><span>{owned ? persona.role : seenPersonas.includes(persona.id) ? 'Seen' : 'Unregistered'} · {inStock ? 'In stock' : owned ? 'Stored' : 'Not owned'}</span>
        </button>)}
      </section>
      <section className="codex-card compendium-detail" aria-label="Persona details">
        {!detail && <p>Select an entry to inspect it.</p>}
        {detail && <>
          <h2>{detail.owned || seenPersonas.includes(detail.persona.id) ? detail.persona.name : 'Unknown Persona'}</h2>
          {detail.owned && <>
            <P5ArtImage src={resolvePersonaArt(detail.persona.name)} alt={detail.persona.name} className="compendium-art" />
            <p>{detail.arcana} · {detail.persona.role} · {detail.source}</p>
            <p>Stats: {Object.entries(detail.persona.stats).map(([key, value]) => `${key.toUpperCase()} ${value}`).join(' · ')}</p>
            <p>Affinities: {Object.entries(detail.persona.affinities).map(([key, value]) => `${ELEMENT_LABEL[key as keyof typeof ELEMENT_LABEL]} ${value}`).join(' · ') || 'None'}</p>
            <p>Skills: {(personaXp[detail.persona.id]?.skills ?? detail.persona.skills).map((id) => SKILLS[id]?.name ?? id).join(' · ')}</p>
            {recallCost(detail.persona.id) !== null && <button type="button" className="ghost-btn" disabled={!canRecall(detail.persona.id, compendium, recruited, wallet.yen, bondRank(bonds?.joker ?? 0))} onClick={() => recallPersona(detail.persona.id)}>
              {detail.inStock ? 'In stock' : `Recall for ¥${(recallCost(detail.persona.id) ?? 0).toLocaleString()}`}
            </button>}
          </>}
          {!detail.owned && <p>Recruit this Persona during a Hold Up to record it.</p>}
        </>}
      </section>
    </div>
    </>}
    <footer>Unofficial fan project, not affiliated with Atlus.</footer>
  </main>
}
