import {describe,it,expect} from 'vitest'
import {choosePartyAction} from '../engine'
import {defineChallenge,startChallenge,stepChallenge,verifyChallengeLog,challengeResult,saveChallengeBest,utcChallengeDate,legalChallengeAction} from './challenges'
import {normalizeChallengeSession} from './challengeSession'

function play(date:string,kind:'daily'|'weekly'|'rush'){
  let s=startChallenge(defineChallenge(date,kind))
  for(let i=0;i<1000&&s.phase==='active';i++){
    const b=s.battle
    const action=b.pendingLearn?{type:'learn-skill' as const}:choosePartyAction(b)
    const next=b.phase==='enemy'?stepChallenge(s,{enemy:true}):action?stepChallenge(s,{action}):s
    if(next===s)throw Error('Illegal policy action on '+b.phase+': '+JSON.stringify(action))
    s=next
  }
  return s
}
describe('shared UTC challenge definitions',()=>{
  it('is same for the date/content, weekly date rollover and fixed teams',()=>{
    expect(defineChallenge('2026-12-25','daily')).toEqual(defineChallenge('2026-12-25','daily'))
    expect(defineChallenge('2026-12-25','weekly')).toEqual(defineChallenge('2026-12-21','weekly'))
    expect(utcChallengeDate('2026-12-27','weekly')).toBe('2026-12-21')
    expect(utcChallengeDate('2026-12-28','weekly')).toBe('2026-12-28')
    expect(()=>utcChallengeDate('2026-02-30','daily')).toThrow()
    expect(new Set(defineChallenge('2026-12-25','daily').team).size).toBe(4)
    expect(defineChallenge('2026-12-25','rush').encounters).toHaveLength(3)
  })
  it('replays actual daily wins and rejects modified or illegal submissions',()=>{
    const played=play('2026-12-25','daily')
    expect(played.phase).toBe('won')
    expect(verifyChallengeLog('2026-12-25','daily',played.steps)).toEqual(challengeResult(played))
    expect(verifyChallengeLog('2026-12-26','daily',played.steps)).toBeNull()
    expect(verifyChallengeLog('2026-12-25','daily',[...played.steps,[]])).toBeNull()
    expect(verifyChallengeLog('2026-12-25','daily',[[{action:{type:'guard'}},...played.steps[0]]])).toBeNull()
    expect(normalizeChallengeSession(played)).toEqual(played)
    expect(saveChallengeBest({},played)[played.definition.id]).toEqual(challengeResult(played))
    const b=startChallenge(defineChallenge('2026-12-25','daily')).battle
    expect(legalChallengeAction(b,{type:'skill',skillId:'not-a-skill'})).toBe(false)
  })
})

it('runs real weekly and chained boss rush encounters with bounded replay logs',()=>{
  const weekly=play('2026-12-25','weekly')
  expect(['won','lost']).toContain(weekly.phase)
  const rush=play('2026-12-25','rush')
  const rushes=Array.from({length:8},(_,i)=>play(new Date(Date.UTC(2026,10,2+i*7)).toISOString().slice(0,10),'rush'))
  console.log('Rush outcomes:',rushes.map(r=>r.phase+':'+(r.index+1)).join(','))
  expect(['won','lost']).toContain(rush.phase)
  expect(rushes.some(r=>r.phase==='won')).toBe(true)
  expect(rushes.some(r=>r.phase==='lost')).toBe(true)
  const winner=rushes.find(r=>r.phase==='won')!
  expect(verifyChallengeLog(winner.definition.date,'rush',winner.steps)).toEqual(challengeResult(winner))
  expect(rush.steps.length).toBe(rush.index+1)
  console.log('Weekly:',weekly.phase,'rush:',rush.phase,'stage:',rush.index+1,'turns:',rush.turns)
  if(rush.phase==='won')expect(verifyChallengeLog('2026-12-25','rush',rush.steps)).toEqual(challengeResult(rush))
})
