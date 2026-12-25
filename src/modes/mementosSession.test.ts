import {describe,it,expect} from 'vitest'
import {applyAction,choosePartyAction,performEnemyTurn,serialize} from '../engine'
import {advanceMementosDepth,currentMementosNode,enterMementosBattle,finishMementosBattle,freshMementosMeta,normalizeMementosSession,recordMementosMeta,restMementos,startMementos,syncMementosBattle} from './mementosSession'
import {generateMementosFloor,MEMENTOS_MUTATORS,MEMENTOS_RELICS} from './mementos'
import {freshDocument,withLiveState,exportSave,importSave} from '../lib/save'
const team=['joker','skull','panther','mona']
function simulate(seed:number){
  let s=startMementos(seed,team,'normal',freshMementosMeta())
  for(let n=0;n<30&&s.run.phase==='active';n++){
    const node=currentMementosNode(s)
    if(!node){const floor=generateMementosFloor(s.run.seed,s.run.depth);s=advanceMementosDepth(s,floor.relicChoices[0],s.run.depth===5);continue}
    if(node.kind==='safe-room'){s=restMementos(s);continue}
    s=enterMementosBattle(s);let battle=s.battle!
    for(let i=0;i<500&&!['won','lost','escaped'].includes(battle.phase);i++){
      if(battle.phase==='enemy')battle=performEnemyTurn(battle).state
      else {const action=choosePartyAction(battle);if(!action)throw Error('policy stuck');battle=applyAction(battle,action).state}
    }
    if(battle.pendingLearn)battle=applyAction(battle,{type:'learn-skill'}).state
    s=finishMementosBattle(syncMementosBattle(s,battle))
  }
  return s
}
describe('playable Mementos',()=>{
  it('wins or loses real seeded Normal runs through a boss; validates generated mutators and boons',()=>{
    const results=Array.from({length:30},(_,i)=>simulate(i+1))
    console.log('Depth 5 Normal exit wins:',results.filter(s=>s.run.phase==='won').length+'/30')
    expect(results.some(s=>s.run.phase==='won')).toBe(true)
    expect(results.some(s=>s.run.phase==='lost')).toBe(true)
    expect(results.every(s=>s.run.phase!=='active')).toBe(true)
    expect(simulate(1)).toEqual(results[0])
    for(let seed=0;seed<25;seed++)for(let depth=1;depth<=20;depth++){
      const floor=generateMementosFloor(seed,depth)
      expect(MEMENTOS_MUTATORS.some(m=>m.id===floor.mutatorId)).toBe(true)
      expect(floor.relicChoices.every(id=>MEMENTOS_RELICS.some(r=>r.id===id))).toBe(true)
    }
    const winner=results.find(s=>s.run.phase==='won')!
    expect(recordMementosMeta(freshMementosMeta(),winner)).toMatchObject({bestDepth:5,starterSupply:true,starterPersona:true,clears:1})
  })
  it('restores exact current battle and reserves through a save roundtrip',()=>{
    const s=enterMementosBattle(startMementos(3,team,'normal',freshMementosMeta()))
    const doc=freshDocument();const imported=importSave(exportSave(withLiveState(doc,{...doc.progress,mementos:s},doc.settings)))
    expect(serialize(imported.progress.mementos!.battle!)).toEqual(serialize(s.battle!))
    expect(imported.progress.mementos!.reserved).toEqual(s.reserved)
    expect(normalizeMementosSession({...s,run:{...s.run,contentVersion:'old'}})).toBeUndefined()
  })
})

it('gates an unlocked starter Persona and grants it only inside the run',()=>{
  const locked=enterMementosBattle(startMementos(5,team,'normal',freshMementosMeta(),'slime'))
  expect(locked.battle!.party.find(p=>p.defId==='joker')?.activePersonaId).toBe('arsene')
  const unlocked=enterMementosBattle(startMementos(5,team,'normal',{bestDepth:5,clears:1,starterSupply:true,starterPersona:true,title:false},'slime'))
  expect(unlocked.battle!.party.find(p=>p.defId==='joker')?.activePersonaId).toBe('slime')
})
