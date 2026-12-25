import {defineChallenge,startChallenge,stepChallenge,type ChallengeSession,type ChallengeKind} from './challenges'
/** Restore only by replay, so local import cannot silently change the shared team/seed. */
export function normalizeChallengeSession(value:unknown):ChallengeSession|undefined{
  if(!value||typeof value!=='object')return undefined
  const raw=value as ChallengeSession
  try{
    if(!raw.definition||!Array.isArray(raw.steps)||raw.steps.length>3||!raw.steps.every(Array.isArray)||raw.steps.flat().length>1500)return undefined
    let session=startChallenge(defineChallenge(raw.definition.date,raw.definition.kind as ChallengeKind))
    if(session.definition.id!==raw.definition.id)return undefined
    for(let i=0;i<raw.steps.length;i++)for(const step of raw.steps[i]){
      if(session.index!==i||session.phase!=='active')return undefined
      const next=stepChallenge(session,step)
      if(next===session)return undefined
      session=next
    }
    return session
  }catch{return undefined}
}
