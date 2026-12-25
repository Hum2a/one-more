import { shareResultCard } from '../../lib/shareCard'
import { KeyHint } from '../../lib/useKeyboard'
import { VictoryArt } from '../../components/combat'
import { useSession } from '../../ui/SessionProvider'
import { Shop } from '../shop/Shop'
import { isFlagOn } from '../../lib/flags'
import { SoloReplaysButton } from '../replays/SoloReplays'

export function ResultsPanel() {
  const { palaceComplete, mementosComplete,openChallenge,battle, mode, wave, bossId, theme, wallet, buy, sell, equip, unequip, team, startBattle, setScreen, shareNote, setShareNote, markAutosave, doAction, nextWaveArtReady } = useSession()
  if (!battle) return null
  const nextWave = () => {
    markAutosave()
    const carry = Object.fromEntries(battle.party.map((p) => [p.defId, {
      hp: Math.min(p.maxHp, Math.max(1, p.hp) + Math.round(p.maxHp * 0.35)),
      sp: Math.min(p.maxSp, p.sp + Math.round(p.maxSp * 0.25)),
    }]))
    startBattle('waves', wave + 1, carry, battle.recruited)
  }
  return (
    <section className="results" aria-label="Results">
      {battle.phase === 'won' && <VictoryArt />}
      <h2>{battle.phase === 'won' ? 'VICTORY' : battle.phase === 'escaped' ? 'ESCAPED' : 'DEFEAT'}</h2>
      <dl>
        <div><dt>Rounds</dt><dd>{battle.round}</dd></div>
        <div><dt>Damage dealt</dt><dd>{battle.stats.damageDealt}</dd></div>
        <div><dt>One Mores</dt><dd>{battle.stats.oneMores}</dd></div>
        <div><dt>All-Out Attacks</dt><dd>{battle.stats.allOuts}</dd></div>
        {mode === 'waves' && <div><dt>Wave reached</dt><dd>{wave}</dd></div>}
        <div><dt>Yen earned</dt><dd>¥{battle.stats.yenEarned.toLocaleString()}</dd></div>
        {battle.party[0] && <div><dt>{battle.party[0].name} Lv</dt><dd>{battle.thiefXp[battle.party[0].defId]?.level ?? battle.party[0].level}</dd></div>}
      </dl>
      {battle.pendingLearn && (
        <div className="learn-box" data-kbd-list="">
          <p>{battle.pendingLearn.skillName} is ready. Pick a skill to forget, or skip.</p>
          {(battle.personaXp[battle.pendingLearn.personaId]?.skills ?? []).map((skillId) => (
            <button key={skillId} type="button" className="command" data-kbd-item onClick={() => doAction({ type: 'learn-skill', forgetSkillId: skillId })}>Forget {skillId}</button>
          ))}
          <button type="button" className="command" data-kbd-item onClick={() => doAction({ type: 'learn-skill' })}>Skip</button>
        </div>
      )}
      <div className="command-row">
        {battle.phase === 'won' && mode === 'waves' && <button type="button" className="command primary" data-kbd-primary disabled={!nextWaveArtReady} onClick={nextWave}>{nextWaveArtReady ? `Wave ${wave + 1} →` : 'Preparing next wave…'}<KeyHint>Enter</KeyHint></button>}
        {mode==='challenge'? <button type="button" className="command primary" data-kbd-primary onClick={openChallenge}>Challenge results<KeyHint>Enter</KeyHint></button>:mode==='mementos' ? <button type="button" className="command primary" disabled={!!battle.pendingLearn} data-kbd-primary onClick={mementosComplete}>Return to depth map<KeyHint>Enter</KeyHint></button> : mode==='palace' ? <button type="button" className="command primary" disabled={!!battle.pendingLearn} data-kbd-primary onClick={palaceComplete}>Return to Palace map<KeyHint>Enter</KeyHint></button> : <button type="button" className="command primary" data-kbd-primary={battle.phase === 'won' && mode === 'waves' ? undefined : ''} onClick={() => startBattle(mode, mode === 'waves' ? 1 : wave)}>Rematch{battle.phase === 'won' && mode === 'waves' ? null : <KeyHint>Enter</KeyHint>}</button>}
        {mode !== 'palace' && mode !== 'mementos' && mode !== 'challenge' && <button type="button" className="command" onClick={() => setScreen('shop')}>Shop</button>}
        <button type="button" className="command" onClick={() => setScreen('home')}>Menu<KeyHint>Esc</KeyHint></button>
        <button type="button" className="command" onClick={async () => {
          try {
            const result = await shareResultCard({
              outcome: battle.phase === 'won' ? 'VICTORY' : battle.phase === 'escaped' ? 'ESCAPED' : 'DEFEAT',
              modeLabel: mode === 'boss' ? `Boss: ${bossId === 'satanael' ? 'Satanael' : 'Satan'}` : mode === 'waves' ? `Wave ${wave}` : 'Quick Battle',
              party: battle.party.map((member) => member.name),
              rounds: battle.round, damage: battle.stats.damageDealt, oneMores: battle.stats.oneMores,
              allOuts: battle.stats.allOuts, yenEarned: battle.stats.yenEarned, theme,
            })
            setShareNote(result === 'shared' ? 'Result card shared.' : result === 'downloaded' ? 'Result card downloaded.' : '')
          } catch { setShareNote('Could not create the result card on this device.') }
        }}>Share result card</button>
      </div>
      {isFlagOn('multiplayer') && <SoloReplaysButton className="command" />}
      {shareNote && <p className="hint-line" role="status">{shareNote}</p>}
      {mode!=='palace' && mode!=='mementos' && mode!=='challenge' && <Shop wallet={wallet} wave={wave} team={team} onBuy={buy} onSell={sell} onEquip={equip} onUnequip={unequip} />}
    </section>
  )
}
