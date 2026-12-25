import { CONSUMABLES, CONTENT_VERSION, PARTY_BY_ID, PERSONA_BY_ID, SHADOW_BY_ID } from '../game/data'
import { buyItem, createBattle, defaultWallet, deserialize, serialize, switchPersona, type BattleState, type Difficulty } from '../engine'
import { startRound } from '../engine/turn'
import { createMementosRun, finishMementosFloor, generateMementosFloor, MEMENTOS_MUTATORS, MEMENTOS_RELICS, type MementosRun, type MementosRelicId } from './mementos'
import type { PalaceRun } from './campaign'

export interface MementosSession {
  run: MementosRun
  nodeIndex:number
  team:string[]
  difficulty:Difficulty
  carry:PalaceRun['carry']
  items:PalaceRun['items']
  yen:number
  battle?:BattleState
  /** Items withheld by thin air are restored after consuming exposed stock. */
  reserved?:Record<string,number>
  reclaimedDepth:number
  firstPersona?:string
  recruited?:BattleState['recruited']
}
export interface MementosMeta { bestDepth:number; clears:number; starterSupply:boolean; starterPersona:boolean; title:boolean }
export const freshMementosMeta=():MementosMeta=>({bestDepth:0,clears:0,starterSupply:false,starterPersona:false,title:false})
export function normalizeMementosMeta(value:unknown):MementosMeta {
  if(!value||typeof value!=='object')return freshMementosMeta()
  const raw=value as Partial<MementosMeta>
  const bestDepth=count(raw.bestDepth,100000)
  return {bestDepth,clears:count(raw.clears,100000),starterSupply:bestDepth>=3,starterPersona:bestDepth>=5,title:bestDepth>=10}
}
const count=(v:unknown,max=1000000)=>typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(0,Math.floor(v))):0
export function startMementos(seed:number,team:string[],difficulty:Difficulty,meta:MementosMeta,personaId?:string):MementosSession{
  const roster=[...new Set(team)].filter(id=>Object.hasOwn(PARTY_BY_ID,id)).slice(0,4)
  if(!roster.length)throw new Error('A party is required')
  const items=Object.fromEntries(CONSUMABLES.map(i=>[i.id,defaultWallet().items[i.id]??0]))
  if(meta.starterSupply)items.medicine=(items.medicine??0)+1
  return {run:createMementosRun(seed),nodeIndex:0,team:roster,difficulty,carry:{},items,yen:1500,reclaimedDepth:0,...(meta.starterPersona&&personaId&&Object.hasOwn(PERSONA_BY_ID,personaId)?{firstPersona:personaId}:{})}
}
export function currentMementosNode(session:MementosSession){return session.run.phase==='active'?generateMementosFloor(session.run.seed,session.run.depth).nodes[session.nodeIndex]??null:null}
export const mementosBattleId=(s:MementosSession)=>'mementos-'+s.run.seed+'-'+s.run.depth+'-'+s.nodeIndex
export function enterMementosBattle(session:MementosSession):MementosSession{
  if(session.battle)return session
  const node=currentMementosNode(session)
  if(!node||!('enemyIds'in node))return session
  const floor=generateMementosFloor(session.run.seed,session.run.depth)
  const items={...session.items},reserved:Record<string,number>={}
  if(floor.mutatorId==='thin-air')for(const item of CONSUMABLES)if(!item.reload){reserved[item.id]=Math.max(0,(items[item.id]??0)-1);items[item.id]=Math.min(1,items[item.id]??0)}
  const starter=session.firstPersona&&session.firstPersona!=='arsene'?SHADOW_BY_ID[session.firstPersona]:undefined
  const initialStock=session.recruited??(starter?[{shadowId:starter.id,shadowName:starter.name,skillId:starter.skills[0],ownerDefId:'joker'}]:[])
  const battle=createBattle({recruited:initialStock,partyIds:session.team,enemyIds:node.enemyIds,seed:(session.run.seed+Math.imul(session.run.depth,7919)+session.nodeIndex)>>>0,difficulty:session.difficulty,items,carry:session.carry,allowFallenCarry:true,id:mementosBattleId(session)})
  const depthScale=Math.min(3,1+Math.max(0,session.run.depth-10)*.035)
  if(depthScale>1)for(const enemy of battle.enemies){enemy.maxHp=Math.round(enemy.maxHp*depthScale);enemy.hp=enemy.maxHp;enemy.stats.st=Math.ceil(enemy.stats.st*depthScale);enemy.stats.ma=Math.ceil(enemy.stats.ma*depthScale)}
  if(floor.mutatorId==='watchful')for(const enemy of battle.enemies){enemy.stats.st=Math.ceil(enemy.stats.st*1.15);enemy.stats.ma=Math.ceil(enemy.stats.ma*1.15)}
  const joker=battle.party.find(p=>p.defId==='joker')
  if(session.firstPersona&&joker&&switchPersona(battle,[],joker,session.firstPersona)){battle.switchedUid=undefined;startRound(battle,[])}
  return {...session,battle,reserved}
}
export function syncMementosBattle(session:MementosSession,battle:BattleState){return session.battle?.battleId===battle.battleId?{...session,battle}:session}
export function finishMementosBattle(session:MementosSession):MementosSession {
  const battle=session.battle
  if(!battle||!['won','lost','escaped'].includes(battle.phase)||battle.pendingLearn)return session
  if(battle.phase!=='won')return {...session,battle:undefined,reserved:undefined,run:finishMementosFloor(session.run,{won:false})}
  const floor=generateMementosFloor(session.run.seed,session.run.depth)
  const reward=MEMENTOS_MUTATORS.find(m=>m.id===floor.mutatorId)!.rewardMultiplier
  const items=Object.fromEntries(CONSUMABLES.map(i=>[i.id,(battle.items[i.id]??0)+(session.reserved?.[i.id]??0)]))
  return {...session,battle:undefined,reserved:undefined,recruited:battle.recruited,nodeIndex:session.nodeIndex+1,carry:Object.fromEntries(battle.party.map(p=>[p.defId,{hp:p.hp,sp:p.sp}])),items,yen:session.yen+Math.round(battle.stats.yenEarned*reward)}
}
export function restMementos(session:MementosSession):MementosSession{
  if(currentMementosNode(session)?.kind!=='safe-room')return session
  const floor=generateMementosFloor(session.run.seed,session.run.depth)
  const caps=createBattle({partyIds:session.team,enemyIds:['slime'],seed:session.run.seed}).party
  const fraction=(floor.mutatorId==='short-rest' ? .2 : .45)+(session.run.relics.includes('second-wind') ? .15 : 0)
  return {...session,nodeIndex:session.nodeIndex+1,carry:Object.fromEntries(caps.map(p=>[p.defId,{hp:Math.min(p.maxHp,(session.carry[p.defId]?.hp??p.maxHp)+Math.ceil(p.maxHp*fraction)),sp:Math.min(p.maxSp,(session.carry[p.defId]?.sp??p.maxSp)+Math.ceil(p.maxSp*fraction))}]))}
}
export function buyMementosItem(session:MementosSession,id:string):MementosSession{
  if(currentMementosNode(session)?.kind!=='safe-room'||!CONSUMABLES.some(i=>i.id===id))return session
  const wallet=buyItem({yen:session.yen,items:session.items,loadouts:{}},id,session.run.depth)
  return {...session,yen:wallet.yen,items:wallet.items}
}
export function advanceMementosDepth(session:MementosSession,relicId:MementosRelicId,exit=false):MementosSession{
  if(session.run.phase!=='active'||currentMementosNode(session)||session.battle)return session
  const run=finishMementosFloor(session.run,{won:true,relicId,exit})
  const items={...session.items}
  if(!exit && run.relics.includes('spare-rations'))items.medicine=Math.min(CONSUMABLES.find(i=>i.id==='medicine')?.stackLimit??99,(items.medicine??0)+1)
  return {...session,run,nodeIndex:0,items}
}
export function recordMementosMeta(meta:MementosMeta,session:MementosSession):MementosMeta{
  const depth=Math.max(meta.bestDepth,session.run.deepestCleared)
  return normalizeMementosMeta({...meta,bestDepth:depth,clears:meta.clears+(session.run.phase==='won'&&session.reclaimedDepth<session.run.deepestCleared?1:0)})
}
export function normalizeMementosSession(value:unknown):MementosSession|undefined{
  if(!value||typeof value!=='object')return undefined
  const raw=value as MementosSession
  try{
    if(raw.run?.schemaVersion!==1||raw.run.contentVersion!==CONTENT_VERSION||!['active','won','lost'].includes(raw.run.phase)||!Number.isInteger(raw.run.depth)||raw.run.depth<1||raw.run.depth>100000||!Array.isArray(raw.team)||!['story','easy','normal','hard','merciless'].includes(raw.difficulty))return undefined
    const base=startMementos(raw.run.seed,raw.team,raw.difficulty,freshMementosMeta())
    const floor=generateMementosFloor(raw.run.seed,raw.run.depth)
    if(!Number.isInteger(raw.nodeIndex)||raw.nodeIndex<0||raw.nodeIndex>floor.nodes.length)return undefined
    base.run={...base.run,depth:raw.run.depth,phase:raw.run.phase,relics:Array.isArray(raw.run.relics)?raw.run.relics.filter(id=>MEMENTOS_RELICS.some(r=>r.id===id)):[],deepestCleared:count(raw.run.deepestCleared,raw.run.depth)}
    base.nodeIndex=raw.nodeIndex;base.yen=count(raw.yen);base.reclaimedDepth=count(raw.reclaimedDepth,raw.run.depth)
    base.items=Object.fromEntries(CONSUMABLES.map(i=>[i.id,count(raw.items?.[i.id],999)]))
    base.carry=Object.fromEntries(base.team.filter(id=>raw.carry?.[id]).map(id=>[id,{hp:count(raw.carry[id].hp),sp:count(raw.carry[id].sp)}]))
    if(raw.firstPersona&&Object.hasOwn(PERSONA_BY_ID,raw.firstPersona))base.firstPersona=raw.firstPersona
    if(Array.isArray(raw.recruited))base.recruited=raw.recruited.filter(card=>card&&SHADOW_BY_ID[card.shadowId]&&!SHADOW_BY_ID[card.shadowId].boss&&typeof card.skillId==='string')
    if(raw.battle && base.run.phase==='active'){
      const battle=deserialize(serialize(raw.battle))
      if(battle.contentVersion!==CONTENT_VERSION||battle.battleId!==mementosBattleId(base)||battle.party.map(p=>p.defId).join()!==base.team.join())return undefined
      base.battle=battle;base.reserved=Object.fromEntries(Object.entries(raw.reserved??{}).filter(([id])=>CONSUMABLES.some(i=>i.id===id)).map(([id,v])=>[id,count(v,999)]))
    }
    return base
  }catch{return undefined}
}
