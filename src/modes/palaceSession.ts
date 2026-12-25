import { CONSUMABLES, CONTENT_VERSION, PARTY_BY_ID, PERSONA_BY_ID } from '../game/data'
import { buyItem, createBattle, deserialize, defaultWallet, serialize, switchPersona, type BattleState, type Difficulty, type Wallet } from '../engine'
import { startRound } from '../engine/turn'
import { advancePalaceRun, createPalaceRun, currentPalaceNode, type PalaceRun } from './campaign'

export interface PalaceSession {
  run: PalaceRun
  team: string[]
  difficulty: Difficulty
  yen: number
  alert: number
  encountersWon: number
  battle?: BattleState
  recruited: BattleState['recruited']
  personaId?: string
}
export function startPalace(seed: number, team: string[], difficulty: Difficulty): PalaceSession {
  const roster = [...new Set(team)].filter(id=>Object.hasOwn(PARTY_BY_ID,id)).slice(0,4)
  if (!roster.length) throw new Error('A party is required.')
  const run = createPalaceRun(seed)
  run.items = Object.fromEntries(CONSUMABLES.map(item=>[item.id,defaultWallet().items[item.id]??0]))
  return {run, team:roster, difficulty, yen: 1500, alert:0, encountersWon:0, recruited:[]}
}
export function palaceBattleId(session: PalaceSession): string {
  return 'palace-' + session.run.seed + '-' + session.run.floorIndex + '-' + session.run.nodeIndex
}
export function startPalaceBattle(session: PalaceSession, ranks?: Record<string, number>): PalaceSession {
  if (session.battle) return session
  const node = currentPalaceNode(session.run)
  if (!node || (node.kind !== 'encounter' && node.kind !== 'boss')) return session
  const items = Object.fromEntries(CONSUMABLES.map(item=>[item.id,session.run.items[item.id]??0]))
  const battle = createBattle({ partyIds:session.team, enemyIds:node.kind==='encounter' && session.alert>=60 && node.enemyIds.length<4 ? [...node.enemyIds,node.enemyIds[0]] : node.enemyIds, difficulty:session.difficulty, seed:(session.run.seed + session.run.floorIndex*7919 + session.run.nodeIndex)>>>0, carry:session.run.carry, allowFallenCarry:true, items, recruited:session.recruited, bondRanks:ranks, id:palaceBattleId(session) })
  const joker=battle.party.find(p=>p.defId==='joker')
  if(session.personaId&&joker&&switchPersona(battle,[],joker,session.personaId)) {
    battle.switchedUid=undefined
    startRound(battle,[])
  }
  return {...session,battle}
}
export function syncPalaceBattle(session: PalaceSession, battle: BattleState): PalaceSession {
  return session.battle?.battleId === battle.battleId ? {...session,battle} : session
}
export function completePalaceBattle(session: PalaceSession): PalaceSession {
  const battle = session.battle
  if (!battle || !['won','lost','escaped'].includes(battle.phase) || battle.pendingLearn) return session
  const won = battle.phase === 'won'
  const carry = Object.fromEntries(battle.party.map(p=>[p.defId,{hp:p.hp,sp:p.sp}]))
  const run = advancePalaceRun(session.run,{won,carry,items:battle.items})
  return { ...session, run, battle:undefined, recruited:battle.recruited, yen:session.yen + (won ? battle.stats.yenEarned : 0), encountersWon:session.encountersWon + (won?1:0), alert:Math.min(100,session.alert+Math.min(25,battle.round*3)) }
}
export function resolvePalaceRoom(session: PalaceSession, choice:'rest'|'press'|'treasure'): PalaceSession {
  const node = currentPalaceNode(session.run)
  if (!node || (node.kind !== 'safe-room' && node.kind !== 'treasure')) return session
  if (node.kind === 'treasure') return choice === 'treasure' ? {...session,run:advancePalaceRun(session.run)} : session
  if (choice === 'treasure') return session
  if (choice === 'rest') {
    const caps = createBattle({partyIds:session.team, enemyIds:['slime'], seed:session.run.seed}).party
    const carry = Object.fromEntries(caps.map(p=>[p.defId,{hp:Math.min(p.maxHp,(session.run.carry[p.defId]?.hp??p.maxHp)+Math.ceil(p.maxHp*.5)),sp:Math.min(p.maxSp,(session.run.carry[p.defId]?.sp??p.maxSp)+Math.ceil(p.maxSp*.45))}]))
    return {...session,alert:Math.min(100,session.alert+8),run:advancePalaceRun(session.run,{carry})}
  }
  return {...session,alert:Math.max(0,session.alert-15),run:advancePalaceRun(session.run)}
}
export function selectPalacePersona(session:PalaceSession,personaId:string):PalaceSession {
  if(currentPalaceNode(session.run)?.kind!=='safe-room'||!session.team.includes('joker')||(!Object.hasOwn(PERSONA_BY_ID,personaId)||personaId!=='arsene'&&!session.recruited.some(card=>card.shadowId===personaId&&card.ownerDefId==='joker')))return session
  return {...session,personaId}
}
export function purchasePalaceItem(session: PalaceSession, itemId:string): PalaceSession {
  if (currentPalaceNode(session.run)?.kind !== 'safe-room' || !CONSUMABLES.some(i=>i.id===itemId)) return session
  const wallet:Wallet = {yen:session.yen,items:session.run.items,loadouts:{}}
  const next=buyItem(wallet,itemId, session.run.floorIndex+1)
  return {...session,yen:next.yen,run:{...session.run,items:next.items}}
}
export function normalizePalaceSession(value:unknown):PalaceSession|undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw=value as PalaceSession
  try {
    if (raw.run?.contentVersion!==CONTENT_VERSION || raw.run.schemaVersion!==1 || !Array.isArray(raw.team)) return undefined
    const base=startPalace(raw.run.seed, raw.team, raw.difficulty)
    if (!['story','easy','normal','hard','merciless'].includes(raw.difficulty)) return undefined
    if (!Number.isInteger(raw.run.floorIndex)||raw.run.floorIndex<0||raw.run.floorIndex>base.run.floors.length ||
      !['active','won','lost'].includes(raw.run.phase) || !Number.isInteger(raw.run.nodeIndex)||raw.run.nodeIndex<0) return undefined
    if(raw.run.phase==='active'&&!base.run.floors[raw.run.floorIndex]?.nodes[raw.run.nodeIndex])return undefined
    const count=(v:unknown,max=1000000)=>typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(0,Math.floor(v))):0
    base.run={...base.run,floorIndex:raw.run.floorIndex,nodeIndex:raw.run.nodeIndex,phase:raw.run.phase,
      carry:Object.fromEntries(base.team.filter(id=>raw.run.carry?.[id]).map(id=>[id,{hp:count(raw.run.carry[id].hp),sp:count(raw.run.carry[id].sp)}])),
      items:Object.fromEntries(CONSUMABLES.map(i=>[i.id,count(raw.run.items?.[i.id],999)]))}
    base.yen=count(raw.yen);base.alert=count(raw.alert,100);base.encountersWon=count(raw.encountersWon,5)
    if (Array.isArray(raw.recruited)) base.recruited=raw.recruited.filter(c=>c && typeof c.shadowId==='string'&&typeof c.skillId==='string')
    if(raw.battle && base.run.phase==='active') {
      const b=deserialize(serialize(raw.battle))
      const node=currentPalaceNode(base.run)
      if(b.contentVersion!==CONTENT_VERSION||b.battleId!==palaceBattleId(base)||!node||!('enemyIds' in node)||b.party.map(p=>p.defId).join(',')!==base.team.join(',')) return undefined
      base.battle=b
    }
    if(raw.personaId&&PERSONA_BY_ID[raw.personaId])base.personaId=raw.personaId
    return base
  } catch{return undefined}
}
