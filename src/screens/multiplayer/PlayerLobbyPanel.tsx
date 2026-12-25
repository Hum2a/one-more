import { useEffect, useRef, useState } from 'react'
import { PARTY } from '../../game/data'
import './playerLobby.css'
import { DISABLED_LOBBY_VIEW, PlayerLobbyClient, validLobbyTeam, validRoomCode, type LobbyCommand, type PlayerLobbyTransport, type PlayerLobbyView } from '../../multiplayer/lobbyUiClient'

const playerId = (value: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(value)

/** Standalone player entry. No transport is connected by default, and this
 * component does not introduce a route, a share link or an online match runtime. */
export function PlayerLobbyPanel({ transport }: { transport?: PlayerLobbyTransport }) {
  const [view, setView] = useState<PlayerLobbyView>(DISABLED_LOBBY_VIEW)
  const client = useRef<PlayerLobbyClient | null>(null)
  const lastTeamKey = useRef<string | null>(null)
  const [roomCode, setRoomCode] = useState('')
  const [target, setTarget] = useState('')
  const [team, setTeam] = useState<string[]>(['joker', 'skull', 'panther', 'mona'])
  const [acceptsBot, setAcceptsBot] = useState(false)
  const [region, setRegion] = useState('auto')
  useEffect(() => {
    const next = new PlayerLobbyClient(transport, setView); client.current = next
    setView(next.state)
    if (!transport) return () => { next.dispose(); client.current = null }
    const refresh = () => { void next.refresh(navigator.onLine) }
    const beat = () => {
      const snapshot = next.state.snapshot
      if (navigator.onLine && next.state.status === 'connected' && snapshot && (snapshot.social.presenceVisible || snapshot.queue.kind !== 'idle')) void next.perform({ type: 'heartbeat' })
      else refresh()
    }
    refresh(); window.addEventListener('online', refresh); window.addEventListener('offline', refresh); window.addEventListener('focus', refresh)
    const timer = window.setInterval(beat, 15_000)
    return () => { next.dispose(); client.current = null; clearInterval(timer); window.removeEventListener('online', refresh); window.removeEventListener('offline', refresh); window.removeEventListener('focus', refresh) }
  }, [transport])
  const actor = view.identity?.accountId
  const snap = view.snapshot, room = snap?.room, queue = snap?.queue, social = snap?.social
  const own = room?.members.find(m => m.accountId === actor)
  const owner = room?.ownerId === actor
  const ready = view.status === 'connected' && Boolean(snap && actor)
  const busy = view.status === 'working' || view.status === 'checking'
  const send = (command: LobbyCommand) => { if (ready) void client.current?.perform(command, navigator.onLine) }
  // A previously hidden account's typed fields must not be carried to a new user.
  useEffect(() => { lastTeamKey.current = null; setRoomCode(''); setTarget(''); setAcceptsBot(false); setTeam(['joker', 'skull', 'panther', 'mona']) }, [actor])
  useEffect(() => {
    if (!room || !own?.ownTeam) return
    const key = `${room.code}:${own.ownTeam.join('|')}`
    if (lastTeamKey.current !== key) { lastTeamKey.current = key; setTeam(own.ownTeam) }
  }, [room?.code, own?.ownTeam?.join('|')])
  return (
    <main className="app meta player-lobby" aria-labelledby="player-lobby-title">
      <header className="hero"><p className="kicker">Online play</p><h1 id="player-lobby-title">Multiplayer</h1></header>
      <p role="status" aria-live="polite">{view.message}</p>
      {ready && view.identity && <p className="save-note">Signed in as {view.identity.displayName}</p>}
      <div className="command-row"><button type="button" className="ghost-btn" disabled={!transport || busy} onClick={() => { void client.current?.refresh(navigator.onLine) }}>Refresh online status</button></div>
      <section aria-labelledby="private-lobby-heading">
        <h2 id="private-lobby-heading">Private room</h2>
        {!room ? <>
          <p className="save-note">Create a private room or enter a room code supplied by someone you know. Codes expire; no public directory.</p>
          <div className="command-row"><button type="button" className="command" disabled={!ready || (queue !== undefined && queue.kind !== 'idle')} onClick={() => send({ type: 'create-room' })}>Create room</button></div>
          <form onSubmit={event => { event.preventDefault(); if (validRoomCode(roomCode)) send({ type:'join-room', code: roomCode }) }}>
            <label className="setting-row">Room code<input type="text" value={roomCode} maxLength={32} autoComplete="off" spellCheck={false} disabled={!ready} onChange={event => setRoomCode(event.target.value.trim().toLowerCase())} /></label>
            <button type="submit" className="command" disabled={!ready || !validRoomCode(roomCode) || (queue !== undefined && queue.kind !== 'idle')}>Join room</button>
          </form>
        </> : <>
          <p className="save-note">Room code (share privately): <code className="lobby-code">{room.code}</code></p>
          <p>Expires <time dateTime={new Date(room.expiresAtMs).toISOString()}>{new Date(room.expiresAtMs).toLocaleTimeString()}</time></p>
          <ul>{room.members.map(member => <li key={member.accountId}>{member.accountId === actor ? 'You' : 'Other player'}{member.accountId === room.ownerId ? ' (host)' : ''}: {member.ready ? 'Ready' : 'Not ready'} {owner && member.accountId !== actor && !room.started && <button type="button" className="ghost-btn" disabled={!ready} onClick={() => send({ type: 'kick', code: room.code, target: member.accountId })}>Remove player</button>}</li>)}</ul>
          {!room.started && <>
            <fieldset disabled={!ready}><legend>Lock your four-person team</legend>
              {PARTY.map(person => <label key={person.id} className="setting-check"><input type="checkbox" checked={team.includes(person.id)} disabled={!team.includes(person.id) && team.length >= 4} onChange={event => setTeam(old => event.target.checked ? [...old, person.id] : old.filter(id => id !== person.id))} />{person.name}</label>)}
              <button type="button" className="command" disabled={!validLobbyTeam(team)} onClick={() => send({ type: 'lock-team', code: room.code, team })}>Lock team ({team.length}/4)</button>
            </fieldset>
            <div className="command-row">
              <button type="button" className="command" disabled={!ready || !own?.ownTeam || team.join('|') !== own.ownTeam.join('|')} onClick={() => send({ type: 'ready', code: room.code, ready: !own?.ready })}>{own?.ready ? 'Not ready' : 'Ready'}</button>
              <button type="button" className="ghost-btn" disabled={!ready} onClick={() => send({ type: 'leave-room', code: room.code })}>Leave room</button>
              {owner && <button type="button" className="command" disabled={!ready || room.members.length !== 2 || !room.members.every(m => m.ready)} onClick={() => send({ type:'start-room', code: room.code })}>Start match</button>}
            </div>
            {owner && <label className="setting-check"><input type="checkbox" checked={room.spectatorAllowed} disabled={!ready} onChange={event => send({ type:'spectators', code:room.code, allowed:event.target.checked })} />Allow spectators</label>}
          </>}
          {room.started && <p>Room started. Wait for verified match confirmation.</p>}
        </>}
      </section>
      <section aria-labelledby="social-heading">
        <h2 id="social-heading">Friends & privacy</h2>
        <label className="setting-check"><input type="checkbox" checked={social?.presenceVisible ?? false} disabled={!ready} onChange={event => send({ type:'presence', visible:event.target.checked })} />Show my online presence to friends</label>
        <label className="setting-row">Player account code<input type="text" value={target} maxLength={128} spellCheck={false} autoComplete="off" disabled={!ready} onChange={event => setTarget(event.target.value.trim())} /></label>
        <div className="command-row"><button type="button" className="command" disabled={!ready || !playerId(target) || target === actor} onClick={() => send({ type: 'request-friend', target })}>Send friend request</button><button type="button" className="ghost-btn" disabled={!ready || !playerId(target) || target === actor} onClick={() => send({type:'block', target})}>Block player</button></div>
        {social && <>
          <h3>Friends</h3>{social.friends.length ? <ul>{social.friends.map(friend => <li key={friend.accountId}>{friend.accountId}: {friend.online ? 'Showing online' : 'Presence unavailable'}</li>)}</ul> : <p>No friends in the verified list.</p>}
          <h3>Incoming requests</h3>{social.incomingRequests.length ? <ul>{social.incomingRequests.map(account => <li key={account}>{account} <button type="button" className="ghost-btn" disabled={!ready} onClick={() => send({type:'accept-friend', target:account})}>Accept request</button></li>)}</ul> : <p>No pending requests.</p>}
          <h3>Sent requests</h3>{social.outgoingRequests.length ? <ul>{social.outgoingRequests.map(account => <li key={account}>{account}</li>)}</ul> : <p>No sent requests.</p>}
          <h3>Blocked players</h3>{social.blockedByMe.length ? <ul>{social.blockedByMe.map(account => <li key={account}>{account} <button type="button" className="ghost-btn" disabled={!ready} onClick={() => send({type:'unblock',target:account})}>Unblock</button></li>)}</ul> : <p>No blocked players.</p>}
        </>}
      </section>
      <section aria-labelledby="queue-heading">
        <h2 id="queue-heading">Casual matchmaking</h2>
        {(!queue || queue.kind === 'idle') && <>
          <label className="setting-row">Region hint<select disabled={!ready} value={region} onChange={event => setRegion(event.target.value)}><option value="auto">Automatic</option><option value="eu">Europe</option><option value="na">North America</option><option value="asia">Asia</option></select></label>
          <label className="setting-check"><input type="checkbox" disabled={!ready} checked={acceptsBot} onChange={event => setAcceptsBot(event.target.checked)} />Allow a clearly labelled AI opponent if the queue is empty</label>
          <button type="button" className="command" disabled={!ready || Boolean(room) || Boolean(snap?.match)} onClick={() => send({type:'queue',mode:'casual',region,acceptsBot})}>Find opponent</button>
        </>}
        {queue?.kind === 'queued' && <><p>Searching for a compatible opponent. Queue status confirmed by server.</p><button type="button" className="ghost-btn" disabled={!ready} onClick={() => send({type:'cancel-queue'})}>Cancel search</button></>}
        {queue?.kind === 'offer' && <>
          <p>{queue.offer.opponentLabel} ready check. Expires <time dateTime={new Date(queue.offer.expiresAtMs).toISOString()}>{new Date(queue.offer.expiresAtMs).toLocaleTimeString()}</time>.</p>
          <div className="command-row"><button type="button" className="command" disabled={!ready || queue.offer.ready} onClick={() => send({type:'accept-offer', offerId:queue.offer.id})}>{queue.offer.ready ? 'Accepted – waiting' : 'Accept match'}</button><button type="button" className="ghost-btn" disabled={!ready} onClick={() => send({type:'cancel-queue'})}>Decline without penalty</button></div>
        </>}
        {snap?.match && <p>Match confirmed by server: {snap.match.opponentLabel}. The online battle runtime must be connected to begin play.</p>}
      </section>
    </main>
  )
}
