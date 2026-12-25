import { useEffect, useState } from 'react'
import { RANKED_REWARDS, type LeaderboardScope, type RankedClient, type RankedView } from '../../multiplayer/rankedClient'
import './rankedLeaderboard.css'

/** Displays server-authoritative rewards separately from the editable local save.
 * No transport, identity, polling or award requests exist until one is injected. */
export function RankedLeaderboard({ client }: { client?: RankedClient }) {
  return client ? <ConnectedRankedLeaderboard client={client} /> : <section className="codex-card" aria-label="Ranked leaderboard"><h2>Ranked leaderboard</h2><p>Online rankings are unavailable.</p></section>
}
function ConnectedRankedLeaderboard({ client }: { client: RankedClient }) {
  const [scope, setScope] = useState<LeaderboardScope>('global')
  const [refresh, setRefresh] = useState(0)
  const [response, setResponse] = useState<{ client: RankedClient; scope: LeaderboardScope; refresh: number; view?: RankedView; error?: boolean } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => client.readLeaderboard({ scope }, controller.signal)).then(view => {
      if (!controller.signal.aborted) setResponse({ client, scope, refresh, view })
    }, () => { if (!controller.signal.aborted) setResponse({ client, scope, refresh, error: true }) })
    return () => controller.abort()
  }, [client, scope, refresh])
  const current = response?.client === client && response.scope === scope && response.refresh === refresh ? response : null
  return <section className="codex-card ranked-leaderboard" aria-label="Ranked leaderboard">
    <h2>Ranked leaderboard</h2>
    <p>Only verified competitive results count. Ranked rewards are account-based, separate from local achievements.</p>
    <div className="ranked-controls"><button type="button" className="ghost-btn" aria-pressed={scope === 'global'} onClick={() => setScope('global')}>Global</button><button type="button" className="ghost-btn" aria-pressed={scope === 'friends'} onClick={() => setScope('friends')}>Friends</button><button type="button" className="ghost-btn" onClick={() => setRefresh(n => n + 1)}>Refresh</button></div>
    {current?.error ? <p role="alert">Rankings could not be loaded. Refresh to retry.</p> : !current?.view ? <p role="status">Loading rankings…</p> : <RankedStandingView view={current.view} />}
  </section>
}
export function RankedStandingView({ view }: { view: RankedView }) {
  return <><h3>Season {view.season.id} · {view.season.closed ? 'Complete' : 'Active'}</h3><p>{view.ownRecord ? `Your rating: ${view.ownRecord.rating} · ${view.ownRecord.tier} · ${view.ownRecord.wins} wins` : 'No verified matches in this season yet.'}</p>
    {view.rows.length ? <div className="ranked-table-scroll" tabIndex={0} aria-label="Rankings table"><table><caption>{view.scope === 'global' ? 'Global rankings' : 'Friends rankings'}</caption><thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Rating</th><th scope="col">Tier</th><th scope="col">W–L–D</th></tr></thead><tbody>{view.rows.map(row => <tr key={row.position}><td>{row.position}</td><th scope="row">{row.displayName}{row.isViewer ? ' (you)' : ''}</th><td>{row.rating}</td><td>{row.tier}</td><td>{row.wins}–{row.losses}–{row.draws}</td></tr>)}</tbody></table></div> : <p>No eligible players to display.</p>}
    <h3>Ranked achievements and rewards</h3><ul>{RANKED_REWARDS.map(reward => <li key={reward.id}><strong>{reward.title} · {view.rewards.includes(reward.id) ? 'Unlocked' : 'Locked'}</strong><p>{reward.description} ({reward.kind})</p></li>)}</ul></>
}
