import { CONTENT_VERSION, CONTENT_HASH, PARTY, QUICK_SHADOW_POOL, CONSUMABLES, SKILLS, ITEM_BY_ID } from '../game/data'
import { applyAction, createBattle, hashState, activeCombatant, canReceiveBaton, performEnemyTurn, randomEnemyTeam, type BattleState, type Action, type Difficulty } from '../engine'
import { availableShowtimes } from '../engine/showtime'
import { sha256Hex } from '../engine/serialize'
import {canGuard,canUseItem,type DifficultyRules } from '../engine/difficulty'

export const CHALLENGE_DEFINITIONS = [
  {kind:'daily',title:'Daily challenge',difficulty:'normal',rooms:1,rules:{modifiers:['no-guard']}},
  {kind:'weekly',title:'Weekly challenge',difficulty:'hard',rooms:1,rules:{modifiers:['no-items']}},
  {kind:'rush',title:'Boss rush',difficulty:'story',rooms:3,rules:{modifiers:[],escape:'disabled'}},
] as const
export type ChallengeKind=typeof CHALLENGE_DEFINITIONS[number]['kind']
export interface ChallengeDefinition { id:string; kind:ChallengeKind; date:string; seed:number; difficulty:Difficulty; rules:DifficultyRules; team:string[]; encounters:string[][]; contentVersion:string; contentHash:string }
export interface ChallengeStep { action?:Action; enemy?:true }
export interface ChallengeSession { definition:ChallengeDefinition; index:number; battle:BattleState; steps:ChallengeStep[][]; turns:number; phase:'active'|'won'|'lost' }
export interface ChallengeResult { challengeId:string; turns:number; stages:number; finalHash:string }
export type ChallengeBests=Record<string,ChallengeResult>
const MAX_STEPS=1500

/** UTC date and content identity only; no local timezone or account input. */
export function utcChallengeDate(date:string,kind:ChallengeKind):string{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Expected UTC YYYY-MM-DD')
  const parsed=new Date(date+'T00:00:00Z')
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)throw Error('Invalid UTC date')
  if(kind==='weekly'||kind==='rush')parsed.setUTCDate(parsed.getUTCDate()-((parsed.getUTCDay()+6)%7))
  return parsed.toISOString().slice(0,10)
}
export function defineChallenge(date:string,kind:ChallengeKind):ChallengeDefinition{
  const template=CHALLENGE_DEFINITIONS.find(d=>d.kind===kind)
  if(!template)throw Error('Unknown challenge')
  const key=utcChallengeDate(date,kind)
  const digest=sha256Hex(CONTENT_VERSION+':'+CONTENT_HASH+':'+kind+':'+key)
  const seed=parseInt(digest.slice(0,8),16)>>>0
  const team=randomEnemyTeam(seed,4,PARTY.map(p=>p.id))
  // Roster generator allows repeats when a pool is small; build a distinct deterministic roster.
  const remaining=PARTY.map(p=>p.id).filter(id=>!team.includes(id))
  const unique=[...new Set(team)]
  const roster=[...unique,...remaining].slice(0,4)
  const encounters=kind==='rush'?[['gilded-automaton'],['satan'],['satanael']]:[randomEnemyTeam(seed^0x9142,(kind==='weekly'?4:3),QUICK_SHADOW_POOL)]
  return {id:kind+':'+key+':'+digest.slice(0,12),kind,date:key,seed,difficulty:template.difficulty,rules:{...template.rules,modifiers:[...template.rules.modifiers]},team:kind==='rush'?['joker','skull','panther','mona']:roster,encounters,contentVersion:CONTENT_VERSION,contentHash:CONTENT_HASH}
}
function newBattle(d:ChallengeDefinition,index:number,previous?:BattleState):BattleState{
  const carry=previous?Object.fromEntries(previous.party.map(p=>[p.defId,{hp:Math.min(p.maxHp,Math.max(0,p.hp)+Math.ceil(p.maxHp*.40)),sp:Math.min(p.maxSp,p.sp+Math.ceil(p.maxSp*.45))}])):undefined
  return createBattle({id:d.id+'-'+index,partyIds:d.team,enemyIds:d.encounters[index],difficulty:d.difficulty,difficultyRules:d.rules,seed:(d.seed+index*7919)>>>0,carry,allowFallenCarry:true,personaXp:previous?structuredClone(previous.personaXp):undefined,thiefXp:previous?structuredClone(previous.thiefXp):undefined,compendium:previous?[...previous.compendium]:undefined,items:previous?.items??Object.fromEntries(CONSUMABLES.map(i=>[i.id,i.stock]))})
}
export function startChallenge(definition:ChallengeDefinition):ChallengeSession {
  return {definition,index:0,battle:newBattle(definition,0),steps:[[]],turns:0,phase:'active'}
}
export function legalChallengeAction(state:BattleState,action:Action):boolean {
  if(!action||typeof action!=='object')return false
  if(action.type==='learn-skill')return !!state.pendingLearn&&(action.forgetSkillId===undefined||typeof action.forgetSkillId==='string')
  if(state.phase==='holdup')return action.type==='all-out'||action.type==='spare'||(action.type==='negotiate'&&['money','item','recruit','group','talk'].includes(action.demand)&&state.enemies.some(e=>e.uid===action.targetUid&&e.hp>0&&!e.fled&&!e.boss))
  if(state.phase!=='player')return false
  const actor=activeCombatant(state)
  const target='targetUid'in action?[...state.party,...state.enemies].find(t=>t.uid===action.targetUid):undefined
  const enemy=!!target&&target.side==='enemy'&&target.hp>0&&!target.fled
  const ally=!!target&&target.side==='party'&&!target.fled
  switch(action.type){
    case 'attack':case 'analyze':return enemy
    case 'gun':return enemy&&actor.ammo>0
    case 'down-shot':return enemy&&actor.ammo>0&&!state.downShotUsed
    case 'showtime':return availableShowtimes(state).some(row=>row.id===action.pairId)
    case 'guard':return canGuard(state)
    case 'escape':return state.difficultyRules?.escape!=='disabled'&&!state.enemies.some(e=>e.boss)
    case 'baton':return !!state.pendingOneMore&&canReceiveBaton(state,actor,target)
    case 'switch':return !!actor.personaStock?.some(p=>p.id===action.personaId)&&state.switchedUid!==actor.uid&&actor.activePersonaId!==action.personaId
    case 'item':{const item=ITEM_BY_ID[action.itemId];return !!item&&ally&&canUseItem(state,!item.reload)&&(state.items[action.itemId]??0)>0&&((item.revive&&target!.hp<=0)||(!item.revive&&target!.hp>0))}
    case 'skill':{
      const skill=SKILLS[action.skillId]
      if(!skill||!actor.skills.includes(action.skillId))return false
      if(skill.target==='enemy')return enemy
      if(skill.target==='ally')return ally&&(skill.kind==='revive'?target!.hp<=0:target!.hp>0)
      return !action.targetUid||action.targetUid===actor.uid
    }
    default:return false
  }
}
export function stepChallenge(s:ChallengeSession,step:ChallengeStep):ChallengeSession{
  if(s.phase!=='active'||s.steps.reduce((n,b)=>n+b.length,0)>=MAX_STEPS)return s
  const previous=s.battle
  if(step.enemy===true ? previous.phase!=='enemy'||step.action!==undefined : !step.action||!legalChallengeAction(previous,step.action)) return s
  const result=step.enemy===true?performEnemyTurn(previous):applyAction(previous,step.action!)
  if(hashState(previous)===hashState(result.state)&&result.events.length===0)return s
  const steps=s.steps.map((log,i)=>i===s.index?[...log,structuredClone(step)]:log)
  const turns=s.turns+Math.max(0,result.state.stats.turnsTaken-previous.stats.turnsTaken)
  if(result.state.phase==='lost'||result.state.phase==='escaped')return {...s,battle:result.state,steps,turns,phase:'lost'}
  if(result.state.phase==='won'&&!result.state.pendingLearn){
    if(s.index===s.definition.encounters.length-1)return {...s,battle:result.state,steps,turns,phase:'won'}
    return {...s,index:s.index+1,battle:newBattle(s.definition,s.index+1,result.state),steps:[...steps,[]],turns}
  }
  return {...s,battle:result.state,steps,turns}
}
export function challengeResult(session:ChallengeSession):ChallengeResult|null{
  return session.phase==='won'?{challengeId:session.definition.id,turns:session.turns,stages:session.definition.encounters.length,finalHash:hashState(session.battle)}:null
}
export function saveChallengeBest(bests:ChallengeBests,session:ChallengeSession):ChallengeBests{
  const next=challengeResult(session)
  if(!next||bests[next.challengeId]&&bests[next.challengeId].turns<=next.turns)return bests
  return Object.fromEntries(Object.entries({...bests,[next.challengeId]:next}).slice(-100))
}
/** Verifier for a future authenticated server route. Never trust a submitted score, roster, seed or definition. */
export function verifyChallengeLog(date:string,kind:ChallengeKind,steps:unknown):ChallengeResult|null{
  try{
    if(!Array.isArray(steps)||steps.length<1||steps.length>3||!steps.every(list=>Array.isArray(list))||steps.flat().length>MAX_STEPS)return null
    let state=startChallenge(defineChallenge(date,kind))
    for(let i=0;i<steps.length;i++){
      if(state.index!==i||state.phase!=='active')return null
      for(const step of steps[i]){
        if(state.index!==i||state.phase!=='active'||!step||typeof step!=='object')return null
        const next=stepChallenge(state,step)
        if(next===state)return null
        state=next
      }
    }
    return challengeResult(state)
  }catch{return null}
}
export function normalizeChallengeBests(value:unknown):ChallengeBests{
  if(!value||typeof value!=='object')return {}
  return Object.fromEntries(Object.entries(value).filter(([key,v])=>v&&typeof v==='object'&&key===v.challengeId&&/^(daily|weekly|rush):\d{4}-\d{2}-\d{2}:[a-f0-9]{12}$/.test(key)&&Number.isInteger(v.turns)&&v.turns>=0&&v.turns<=MAX_STEPS&&Number.isInteger(v.stages)&&v.stages>=1&&v.stages<=3&&typeof v.finalHash==='string'&&/^[a-f0-9]{64}$/.test(v.finalHash)).slice(-100))
}
