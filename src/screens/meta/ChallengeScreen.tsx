import {CHALLENGE_DEFINITIONS,defineChallenge,challengeResult} from '../../modes/challenges'
import {CHALLENGE_MODIFIERS} from '../../engine/difficulty'
import {useSession} from '../../ui/SessionProvider'
import {HomeBackdrop} from '../../components/combat'
import {shareResultCard} from '../../lib/shareCard'
import {useState} from 'react'
export function ChallengeScreen(){
  const {theme,challenge,challengeBests,startChallenge,resumeChallenge,setScreen}=useSession()
  const [notice,setNotice]=useState('')
  const date=new Date().toISOString().slice(0,10)
  const result=challenge?challengeResult(challenge):null
  return <main className="app meta" data-theme={theme}><HomeBackdrop/><header className="hero"><button type="button" className="ghost-btn" onClick={()=>setScreen('home')}>← Menu</button><h1>CHALLENGES</h1><p>Same UTC date and content version means the same team and encounters for everyone. Play offline and export your verified replay for future sync.</p></header>
    {challenge?.phase==='active'&&<section className="codex-card"><h2>In progress</h2><p>{challenge.definition.id} · stage {challenge.index+1}</p><button type="button" className="start-button" onClick={resumeChallenge}>Resume challenge</button></section>}
    {challenge&&challenge.phase!=='active'&&<section className="codex-card"><h2>{challenge.phase==='won'?'Challenge won':'Challenge lost'}</h2><p>{challenge.turns} turns · stage {challenge.index+1}</p>
      {result&&<><button type="button" className="ghost-btn" onClick={async()=>{try{await shareResultCard({outcome:'VICTORY',modeLabel:challenge.definition.kind+' challenge',party:challenge.definition.team,rounds:challenge.turns,damage:challenge.battle.stats.damageDealt,oneMores:challenge.battle.stats.oneMores,allOuts:challenge.battle.stats.allOuts,yenEarned:challenge.battle.stats.yenEarned,theme});setNotice('Result card prepared.')}catch{setNotice('Could not share result.')}}}>Share result card</button>
      <button type="button" className="ghost-btn" onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({date:challenge.definition.date,kind:challenge.definition.kind,steps:challenge.steps})],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='one-more-challenge.json';a.click();URL.revokeObjectURL(url)}}>Export replay</button></>}
      <p role="status">{notice}</p></section>}
    {CHALLENGE_DEFINITIONS.map(t=>{const d=defineChallenge(date,t.kind);const best=challengeBests?.[d.id];return <article className="codex-card" key={t.kind}><h2>{t.title}</h2><p>{d.date} UTC · {d.difficulty} · {d.encounters.length} stage(s)</p><p>Fixed team: {d.team.join(', ')}</p><p>{d.rules.modifiers.map(id=>CHALLENGE_MODIFIERS.find(m=>m.id===id)?.detail).join(' ')||'Limited recovery between bosses.'}</p><p>Personal best: {best?best.turns+' turns':'Not set'}</p><button type="button" className="start-button" disabled={challenge?.phase==='active'} onClick={()=>startChallenge(t.kind)}>Play</button></article>})}
    <p>Online rankings are not enabled. Results are local; server validation requires an account and verified replay.</p>
  </main>
}
