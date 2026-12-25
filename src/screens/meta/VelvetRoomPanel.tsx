import { useState } from 'react'
import { SKILLS } from '../../game/data'
import { previewFusion, suggestFusion, type FusionRequest } from '../../engine/fusion'
import { P5ArtImage } from '../../components/P5ArtImage'
import { resolvePersonaArt } from '../../lib/p5Art'
import { useSession } from '../../ui/SessionProvider'

/** Native inputs/buttons remain operable with keyboard or touch. */
export function VelvetRoomPanel() {
  const { recruited, compendium, personaXp, thiefXp, fusePersonas, retirePersona } = useSession()
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const [inherit, setInherit] = useState<string[]>([])
  const [confirm, setConfirm] = useState(false)
  const [retire, setRetire] = useState('')
  const [notice, setNotice] = useState('')
  const stock = recruited.filter((card) => card.ownerDefId === 'joker')
  const input = { recruited, compendium, personaXp, jokerLevel: thiefXp.joker?.level ?? 1 }
  const request = { first, second, inherit }
  const base = previewFusion(input, { ...request, inherit: [] })
  const preview = previewFusion(input, request)
  function select(next: FusionRequest) {
    setFirst(next.first); setSecond(next.second); setInherit(next.inherit); setConfirm(false); setRetire(''); setNotice('')
  }
  const suggestion = suggestFusion(input)
  return <section className="codex-card velvet-panel" aria-label="Velvet Room">
    <h2>Velvet Room</h2>
    <p>Combine two stored Personas. Their entries and previously learned skills remain recorded; the new result starts with the skills shown in its preview. Arsène is permanent.</p>
    <p>Joker level {input.jokerLevel}</p>
    <button className="ghost-btn" type="button" disabled={!suggestion} onClick={() => suggestion && select(suggestion)}>Suggest a fusion</button>
    <label className="setting-row">First Persona
      <select value={first} onChange={(e) => select({ first: e.target.value, second, inherit: [] })}>
        <option value="">Choose</option>{stock.filter((card) => card.shadowId !== second).map((card) => <option key={card.shadowId} value={card.shadowId}>{card.shadowName}</option>)}
      </select>
    </label>
    <label className="setting-row">Second Persona
      <select value={second} onChange={(e) => select({ first, second: e.target.value, inherit: [] })}>
        <option value="">Choose</option>{stock.filter((card) => card.shadowId !== first).map((card) => <option key={card.shadowId} value={card.shadowId}>{card.shadowName}</option>)}
      </select>
    </label>
    {base.ok ? <>
      <h3>{base.name} · Level {base.level}{base.special ? ' · Special' : ''}</h3>
      <P5ArtImage src={resolvePersonaArt(base.name)} alt={base.name} className="compendium-art" />
      <fieldset><legend>Inherited skills ({inherit.length}/{base.slots})</legend>
        {base.inheritable.map((id) => <label className="setting-check" key={id}><input type="checkbox" checked={inherit.includes(id)} disabled={!inherit.includes(id) && inherit.length >= base.slots} onChange={(e) => { setInherit(e.target.checked ? [...inherit, id] : inherit.filter((skill) => id !== skill)); setConfirm(false) }} />{SKILLS[id].name}</label>)}
      </fieldset>
      {preview.ok && <p>Result skills: {preview.skills.map((id) => SKILLS[id].name).join(' · ')}</p>}
      {!confirm ? <button className="ghost-btn" type="button" disabled={!preview.ok} onClick={() => setConfirm(true)}>Fuse these Personas</button> : <div className="confirm-panel">
        <p>Consume both selected stock cards and create {base.name}?</p>
        <button className="ghost-btn" type="button" disabled={!preview.ok} onClick={() => { if (preview.ok) { fusePersonas(request); select({ first: '', second: '', inherit: [] }); setNotice(`${preview.name} joined your stock.`) } }}>Confirm fusion</button>
        <button className="ghost-btn" type="button" onClick={() => setConfirm(false)}>Cancel</button>
      </div>}
    </> : <p role="status">{base.reason}</p>}
    <h3>Retire stock</h3>
    <p>Free a slot without losing the registry entry. Re-call a retired Persona from the Compendium for its normal fee.</p>
    {stock.map((card) => <div key={card.shadowId} className="setting-row"><span>{card.shadowName}</span>{retire === card.shadowId ? <>
      <button className="ghost-btn" type="button" onClick={() => { retirePersona(card.shadowId); select({ first: '', second: '', inherit: [] }); setNotice(`${card.shadowName} retired.`) }}>Confirm retire</button>
      <button className="ghost-btn" type="button" onClick={() => setRetire('')}>Cancel</button>
    </> : <button className="ghost-btn" type="button" onClick={() => { setConfirm(false); setRetire(card.shadowId) }}>Retire {card.shadowName}</button>}</div>)}
    <p role="status">{notice}</p>
  </section>
}
