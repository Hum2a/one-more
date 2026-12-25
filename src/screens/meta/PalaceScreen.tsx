import { bondRank, perkValues } from '../../engine/bonds'
import { CONSUMABLES, JOKER_PERSONAS, PARTY_BY_ID } from '../../game/data'
import { currentPalaceNode } from '../../modes/campaign'
import { useSession } from '../../ui/SessionProvider'
import { HomeBackdrop } from '../../components/combat'

export function PalaceScreen() {
  const { palace,bonds,bondEvents,theme,team,difficulty,startPalace,palaceEnter,palaceRoom,palaceBuy,palacePersona,setScreen }=useSession()
  const floor=palace?.run.floors[palace.run.floorIndex]
  const node=palace?currentPalaceNode(palace.run):null
  return <main className="app meta" data-theme={theme}><HomeBackdrop/><header className="hero">
    <button type="button" className="ghost-btn" onClick={()=>{setScreen('home')}}>← Menu</button><p className="kicker">Single player</p><h1>PALACE</h1><p>Five floors, limited supplies, a final guardian.</p>
    </header>
    <section className="codex-card" aria-label="Party bonds"><h2>Party bonds</h2>
      {(palace?.team ?? team).map(id=>{const rank=bondRank(bonds?.[id]??0);return <p key={id}>{PARTY_BY_ID[id]?.name??id}: Rank {rank} · {perkValues(rank).labels.filter(label=>id==='joker'||!label.startsWith('Wild Card')).join(' · ')||'No perks yet'}</p>})}
      {bondEvents?.map(event=><p role="status" key={`${event.thiefId}-${event.rank}`}>{PARTY_BY_ID[event.thiefId]?.name} · Rank {event.rank}: {event.text}</p>)}
    </section>
    {!palace || palace.run.phase!=='active' ? <section className="codex-card">
      {palace && <><h2>{palace.run.phase==='won'?'Palace conquered':'Run ended'}</h2><p>{palace.encountersWon} encounters won · {palace.alert}% alert · ¥{palace.yen} remaining</p></>}
      <p>Selected team: {team.join(', ')} · {difficulty}. Starting supplies are fixed for each run.</p>
      <button type="button" className="start-button" data-kbd-primary disabled={!team.length} onClick={startPalace}>Begin Palace</button>
    </section> : <section className="codex-card">
      <h2>Floor {palace.run.floorIndex+1}: {floor?.title}</h2><p>{floor?.scene}</p>
      <p>Room {palace.run.nodeIndex+1} / {floor?.nodes.length} · Alert {palace.alert}% · ¥{palace.yen}</p>
      <p>Seed {palace.run.seed} · {palace.difficulty} · Automatically saved on this device.</p>
      <ul>{palace.team.map(id=><li key={id}>{id}: {palace.run.carry[id] ? `${palace.run.carry[id].hp} HP / ${palace.run.carry[id].sp} SP` : 'Full health'}</li>)}</ul>
      {(node?.kind==='encounter'||node?.kind==='boss') && <button type="button" className="start-button" data-kbd-primary onClick={palaceEnter}>{palace.battle?'Resume battle':node.kind==='boss'?'Challenge guardian':'Enter encounter'}</button>}
      {node?.kind==='treasure' && <button type="button" className="start-button" data-kbd-primary onClick={()=>palaceRoom('treasure')}>Claim {node.itemId} ×{node.count}</button>}
      {node?.kind==='safe-room' && <>
        <h3>Safe room</h3><p>Rest heals 50% HP and 45% SP but raises alert. At 60% alert, regular groups gain an extra enemy. Press on to reduce alert. Supplies have limited stock and use run yen only.</p>
        {palace.team.includes('joker')&&<label>Next encounter Persona <select value={palace.personaId??'arsene'} onChange={e=>palacePersona(e.target.value)}>{JOKER_PERSONAS.filter(p=>p.id==='arsene'||palace.recruited.some(c=>c.shadowId===p.id&&c.ownerDefId==='joker')).map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>}
        {CONSUMABLES.map(item=><button type="button" className="ghost-btn" key={item.id} onClick={()=>palaceBuy(item.id)}>Buy {item.name} (owned {palace.run.items[item.id]??0})</button>)}
        <button type="button" className="start-button" onClick={()=>palaceRoom('rest')}>Rest and continue</button>
        <button type="button" className="ghost-btn" onClick={()=>palaceRoom('press')}>Press on</button>
      </>}
    </section>}
  </main>
}
