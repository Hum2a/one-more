import { describe, expect, it } from 'vitest'
import { applyAction, choosePartyAction, performEnemyTurn, serialize } from '../engine'
import { completePalaceBattle, normalizePalaceSession, resolvePalaceRoom, startPalace, startPalaceBattle, syncPalaceBattle } from './palaceSession'
import { currentPalaceNode } from './campaign'
import { exportSave, importSave, freshDocument, withLiveState } from '../lib/save'

function simulate(seed:number) {
  let session=startPalace(seed,['joker','skull','panther','mona'],'normal')
  let steps=0
  while (session.run.phase==='active' && steps++<20) {
    const node=currentPalaceNode(session.run)!
    if (node.kind==='safe-room') {session=resolvePalaceRoom(session,'rest');continue}
    if (node.kind==='treasure') {session=resolvePalaceRoom(session,'treasure');continue}
    session=startPalaceBattle(session)
    let battle=session.battle!
    for(let i=0;i<500&&!['won','lost','escaped'].includes(battle.phase);i++){
      if(battle.phase==='enemy') battle=performEnemyTurn(battle).state
      else {
        const action=choosePartyAction(battle)
        if(!action)throw new Error('policy stuck')
        battle=applyAction(battle,action).state
      }
    }
    if(battle.pendingLearn)battle=applyAction(battle,{type:'learn-skill'}).state
    session=completePalaceBattle(syncPalaceBattle(session,battle))
  }
  return session
}
describe('Palace playable progression',()=>{
  it('resumes exact mid-battle state through full save export/import',()=>{
    const initial=startPalaceBattle(startPalace(42,['joker','skull','panther','mona'],'normal'))
    const doc=freshDocument()
    const save=withLiveState(doc,{...doc.progress,palace:initial},doc.settings)
    const loaded=importSave(exportSave(save)).progress.palace
    expect(loaded).toBeTruthy()
    expect(serialize(loaded!.battle!)).toEqual(serialize(initial.battle!))
    expect(startPalaceBattle(loaded!)).toEqual(loaded)
    expect(normalizePalaceSession({ ...initial,run:{...initial.run,contentVersion:'old'}})).toBeUndefined()
  })
  it('runs actual full Normal difficulty battles and is deterministic',()=>{
    const results=Array.from({length:100},(_,i)=>simulate(i+1))
    expect(results.every(s=>s.run.phase==='lost'||s.run.phase==='won')).toBe(true)
    console.log('Palace Normal 100-seed wins:', results.filter(s=>s.run.phase==='won').length)
    expect(results.some(s=>s.run.phase==='won')).toBe(true)
    expect(simulate(1)).toEqual(results[0])
  })
})
