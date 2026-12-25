import {useState} from 'react'
import {CONSUMABLES,JOKER_PERSONAS,SHADOW_BY_ID} from '../../game/data'
import {generateMementosFloor,MEMENTOS_MUTATORS,MEMENTOS_RELICS} from '../../modes/mementos'
import {currentMementosNode,freshMementosMeta} from '../../modes/mementosSession'
import {useSession} from '../../ui/SessionProvider'
import {HomeBackdrop} from '../../components/combat'
export function MementosScreen(){
  const {mementos,mementosMeta,theme,startMementos,mementosEnter,mementosRest,mementosBuy,mementosDepth,setScreen,team}=useSession()
  const meta=mementosMeta??freshMementosMeta()
  const [persona,setPersona]=useState('arsene')
  const floor=mementos?generateMementosFloor(mementos.run.seed,mementos.run.depth):null
  const node=mementos?currentMementosNode(mementos):null
  const mutator=MEMENTOS_MUTATORS.find(m=>m.id===floor?.mutatorId)
  return <main className="app meta" data-theme={theme}><HomeBackdrop/><header className="hero"><button type="button" className="ghost-btn" onClick={()=>setScreen('home')}>← Menu</button><p className="kicker">Endless roguelike</p><h1>MEMENTOS</h1><p>Descend as far as you dare. Exit after each fifth-floor guardian or risk everything for a deeper record.</p></header>
    <section className="codex-card"><h2>Records</h2><p>Best depth {meta.bestDepth} · successful exits {meta.clears}</p><p>Depth 3: extra starting medicine {meta.starterSupply?'✓':'🔒'}. Depth 5: choose starting Persona {meta.starterPersona?'✓':'🔒'}. Depth 10: Deep Diver title {meta.title?'✓':'🔒'}.</p></section>
    {!mementos||mementos.run.phase!=='active'?<section className="codex-card">{mementos&&<h2>{mementos.run.phase==='won'?'Successful exit':'Run lost'} · Depth {mementos.run.deepestCleared}</h2>}{meta.starterPersona&&<label>Starting Persona <select value={persona} onChange={e=>setPersona(e.target.value)}>{JOKER_PERSONAS.filter(p=>p.id==='arsene'||SHADOW_BY_ID[p.id]&&!SHADOW_BY_ID[p.id].boss).map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>}<button className="start-button" type="button" disabled={!team.length} onClick={()=>startMementos(persona)}>Start new descent</button></section>:<section className="codex-card"><h2>Depth {mementos.run.depth}</h2><p>Room {Math.min(mementos.nodeIndex+1,floor!.nodes.length)}/{floor!.nodes.length} · ¥{mementos.yen} · Seed {mementos.run.seed}</p><p><strong>{mutator?.title}</strong> — {mutator?.description} (+{Math.round(((mutator?.rewardMultiplier??1)-1)*100)}% yen)</p><p>Relics: {mementos.run.relics.map(id=>MEMENTOS_RELICS.find(r=>r.id===id)?.title).join(', ')||'None'}</p>
      {mementos.run.relics.includes('clear-sight')&&<p>Next depth: {generateMementosFloor(mementos.run.seed,mementos.run.depth+1).nodes.map(n=>n.kind).join(' → ')}</p>}
      {node&&'enemyIds'in node&&<button className="start-button" type="button" onClick={mementosEnter}>{mementos.battle?'Resume battle':node.kind==='boss'?'Challenge guardian':'Enter encounter'}</button>}
      {node?.kind==='safe-room'&&<><h3>Rest or shop</h3>{CONSUMABLES.map(i=><button className="ghost-btn" type="button" key={i.id} onClick={()=>mementosBuy(i.id)}>Buy {i.name} (owned {mementos.items[i.id]??0})</button>)}<button className="start-button" type="button" onClick={mementosRest}>Rest and continue</button></>}
      {!node&&<><h3>Choose your boon</h3>{floor!.relicChoices.map(id=><article key={id}><strong>{MEMENTOS_RELICS.find(r=>r.id===id)?.title}</strong><p>{MEMENTOS_RELICS.find(r=>r.id===id)?.description}</p><button type="button" className="ghost-btn" onClick={()=>mementosDepth(id)}>Take and descend</button>{mementos.run.depth%5===0&&<button type="button" className="ghost-btn" onClick={()=>mementosDepth(id,true)}>Take and exit</button>}</article>)}</>}
    </section>}</main>
}
