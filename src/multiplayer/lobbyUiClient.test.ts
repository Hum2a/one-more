import { describe, expect, it } from 'vitest'
import { LobbyRegistry, LOBBY_TTL_MS, PRESENCE_TTL_MS } from '../worker/lobbyRegistry'
import { MatchmakingLobby, BOT_FALLBACK_MS, QUEUE_HEARTBEAT_TTL_MS } from '../worker/matchmakingLobby'
import { DISABLED_LOBBY_VIEW, PlayerLobbyClient, projectPlayerSnapshot, type LobbyCommand, type PlayerIdentity, type PlayerLobbySnapshot, type PlayerLobbyTransport } from './lobbyUiClient'
const teamA = ['joker','skull','panther','mona'], teamB = ['queen','fox','noir','crow']

/** Synthetic server transparently exercises the actual domain; these are not
 * live account or room endpoints, and match receipts are test-only. */
function fixture() {
  const rooms = new LobbyRegistry(), matcher = new MatchmakingLobby()
  const roomCodes = new Map<string,string>(), receipts = new Map<string,PlayerLobbySnapshot['match']>()
  let now = 1
  const blocked = (a:string,b:string) => rooms.socialFor(a,now).blockedByMe.includes(b)
  function snapshot(actor:string): PlayerLobbySnapshot {
    let room = null
    try { if (roomCodes.has(actor)) room = rooms.view(actor, roomCodes.get(actor)!, now) } catch { roomCodes.delete(actor) }
    return { room, social:rooms.socialFor(actor,now), queue:matcher.statusFor(actor,now), match:receipts.get(actor) ?? null }
  }
  function player(accountId:string) {
    let identity: PlayerIdentity | null = { accountId, displayName: `Synthetic ${accountId}`, guest:false }; let writes = 0; let reads = 0
    const transport: PlayerLobbyTransport = {
      async getSession() { return identity }, async read(expected) { reads++; if (identity?.accountId !== expected) throw Error('account changed'); return snapshot(expected) },
      async command(cmd, expected) {
        if (identity?.accountId !== expected || identity.guest) throw Error('account changed')
        writes++; const actor=identity.accountId
        switch(cmd.type) {
          case 'create-room': roomCodes.set(actor,rooms.createRoom(actor,now).code); break
          case 'join-room': rooms.join(actor,cmd.code,now); roomCodes.set(actor,cmd.code); break
          case 'leave-room': rooms.leave(actor,cmd.code,now); roomCodes.delete(actor); break
          case 'lock-team': rooms.lockTeam(actor,cmd.code,cmd.team,now); break
          case 'ready': rooms.ready(actor,cmd.code,cmd.ready,now); break
          case 'spectators': rooms.toggleSpectators(actor,cmd.code,cmd.allowed,now); break
          case 'kick': rooms.kick(actor,cmd.code,cmd.target,now); roomCodes.delete(cmd.target); break
          case 'start-room': { const match=rooms.start(actor,cmd.code,now); for (const participant of [match.p1Id,match.p2Id]) receipts.set(participant,{matchId:'synthetic-room',opponentLabel:'Human opponent'}); break }
          case 'request-friend': rooms.requestFriend(actor,cmd.target); break
          case 'accept-friend': rooms.acceptFriend(actor,cmd.target); break
          case 'block': rooms.block(actor,cmd.target); break
          case 'unblock': rooms.unblock(actor,cmd.target); break
          case 'presence': rooms.heartbeat(actor,now,cmd.visible); break
          case 'queue': matcher.enqueue({ accountId:actor, rating:1000, mode:cmd.mode, ruleset:'v1', contentHash:'synthetic-version', region:cmd.region, acceptsBot:cmd.acceptsBot },now); break
          case 'cancel-queue': matcher.cancel(actor,now); break
          case 'accept-offer': { const match=matcher.accept(actor,cmd.offerId,now,blocked); if (match) for (const participant of match.players) receipts.set(participant,{matchId:match.id,opponentLabel:match.botOpponent?'AI opponent':'Human opponent'}); break }
          case 'heartbeat': matcher.heartbeat(actor,now); rooms.heartbeat(actor,now,rooms.socialFor(actor,now).presenceVisible); break
        }
        matcher.tick(now,blocked); return snapshot(actor)
      }
    }
    const client = new PlayerLobbyClient(transport, () => {})
    return { client, transport, switchTo(next:PlayerIdentity|null){identity=next}, get reads(){return reads}, get writes(){return writes} }
  }
  return { rooms, matcher, player, advance(ms:number){now+=ms;matcher.tick(now,blocked)}, snapshot }
}
const perform = (player:ReturnType<ReturnType<typeof fixture>['player']>, command:LobbyCommand) => player.client.perform(command)

describe('disabled-by-default authenticated player lobby client', () => {
  it('has no transport or synthetic live data without explicit injection', async () => {
    const client = new PlayerLobbyClient(undefined,()=>{ throw Error('no notification') })
    expect(client.state).toEqual(DISABLED_LOBBY_VIEW); await client.refresh(); await client.perform({type:'create-room'}); expect(client.state.snapshot).toBeNull()
  })
  it('joins from a distinct synthetic device, locks teams and starts only when confirmed', async () => {
    const f=fixture(), a=f.player('a'), b=f.player('b'); await a.client.refresh(); await b.client.refresh()
    await perform(a,{type:'create-room'}); const code=a.client.state.snapshot!.room!.code
    await perform(b,{type:'join-room',code}); await perform(a,{type:'lock-team',code,team:teamA}); await perform(b,{type:'lock-team',code,team:teamB})
    expect(b.client.state.snapshot!.room!.members.find(m=>m.accountId==='a')?.ownTeam).toBeUndefined()
    await perform(a,{type:'ready',code,ready:true}); await perform(b,{type:'ready',code,ready:true}); await a.client.refresh()
    expect(a.client.state.snapshot!.match).toBeNull(); await perform(a,{type:'spectators',code,allowed:true}); await perform(a,{type:'start-room',code})
    expect(a.client.state.snapshot!.match?.opponentLabel).toBe('Human opponent'); await b.client.refresh(); expect(b.client.state.snapshot!.match?.matchId).toBe('synthetic-room')
  })
  it('blocks room joins and friend requests; scopes requests, block list and hidden presence', async () => {
    const f=fixture(), a=f.player('a'), b=f.player('b'), c=f.player('c'); await a.client.refresh(); await b.client.refresh(); await c.client.refresh()
    await perform(a,{type:'request-friend',target:'b'}); await b.client.refresh(); expect(b.client.state.snapshot!.social.incomingRequests).toEqual(['a']); expect(c.client.state.snapshot!.social.incomingRequests).toEqual([])
    await perform(b,{type:'accept-friend',target:'a'}); await perform(b,{type:'presence',visible:true}); await a.client.refresh(); expect(a.client.state.snapshot!.social.friends[0]?.online).toBe(true)
    await perform(b,{type:'presence',visible:false}); await a.client.refresh(); expect(a.client.state.snapshot!.social.friends[0]?.online).toBe(false)
    await perform(b,{type:'presence',visible:true}); f.advance(PRESENCE_TTL_MS); await a.client.refresh(); expect(a.client.state.snapshot!.social.friends[0]?.online).toBe(false)
    await perform(a,{type:'block',target:'b'}); expect(a.client.state.snapshot!.social.blockedByMe).toEqual(['b']); await b.client.refresh(); expect(b.client.state.snapshot!.social.blockedByMe).toEqual([])
    await perform(b,{type:'create-room'}); const code=b.client.state.snapshot!.room!.code; await perform(a,{type:'join-room',code}); expect(a.client.state.status).toBe('error'); expect(a.client.state.snapshot).toBeNull()
    await a.client.refresh(); await perform(a,{type:'unblock',target:'b'}); await perform(a,{type:'join-room',code}); expect(a.client.state.snapshot!.room?.code).toBe(code)
  })
  it('reports an expired room without revealing a private registry', async () => {
    const f=fixture(), a=f.player('a'), b=f.player('b'); await a.client.refresh(); await b.client.refresh(); await perform(a,{type:'create-room'}); const room=a.client.state.snapshot!.room!
    f.advance(LOBBY_TTL_MS); await perform(b,{type:'join-room',code:room.code}); expect(b.client.state.message).toMatch(/unavailable or expired/); expect(b.client.state.snapshot).toBeNull()
  })
  it('matches compatible players, requires both accepts, supports penalty-free decline and no fake receipt', async () => {
    const f=fixture(), a=f.player('a'), b=f.player('b'); await a.client.refresh(); await b.client.refresh()
    const queue={type:'queue',mode:'casual',region:'eu',acceptsBot:false} as const
    await perform(a,queue); expect(a.client.state.snapshot?.queue.kind).toBe('queued'); await perform(b,queue); await a.client.refresh(); const offer=a.client.state.snapshot?.queue
    expect(offer?.kind).toBe('offer'); if (offer?.kind !== 'offer') throw Error('fixture')
    await perform(a,{type:'accept-offer',offerId:offer.offer.id}); expect(a.client.state.snapshot?.match).toBeNull()
    await perform(b,{type:'cancel-queue'}); await a.client.refresh(); expect(a.client.state.snapshot?.queue.kind).toBe('queued')
    await perform(b,queue); await a.client.refresh(); const next=a.client.state.snapshot?.queue; if (next?.kind!=='offer') throw Error('fixture')
    await perform(a,{type:'accept-offer',offerId:next.offer.id}); await perform(b,{type:'accept-offer',offerId:next.offer.id}); expect(b.client.state.snapshot?.match?.opponentLabel).toBe('Human opponent')
  })
  it('expires disconnected queue entries and labels actual opted-in bot offers, not inferred ones', async () => {
    const f=fixture(), a=f.player('a'); await a.client.refresh(); await perform(a,{type:'queue',mode:'casual',region:'eu',acceptsBot:false})
    f.advance(QUEUE_HEARTBEAT_TTL_MS); await a.client.refresh(); expect(a.client.state.snapshot?.queue.kind).toBe('idle')
    await perform(a,{type:'queue',mode:'casual',region:'eu',acceptsBot:true}); f.advance(30_000); await perform(a,{type:'heartbeat'}); f.advance(BOT_FALLBACK_MS-30_000); await a.client.refresh()
    const bot=a.client.state.snapshot?.queue; expect(bot?.kind).toBe('offer'); if (bot?.kind==='offer') expect(bot.offer.opponentLabel).toBe('AI opponent'); expect(a.client.state.snapshot?.match).toBeNull()
  })
  it('drops stale account commands and private state when switching sessions, offline, or guest', async () => {
    const f=fixture(), a=f.player('a'); await a.client.refresh(); await perform(a,{type:'create-room'}); const writes=a.writes
    a.switchTo({accountId:'b',displayName:'B',guest:false}); await perform(a,{type:'create-room'}); expect(a.writes).toBe(writes); expect(a.client.state.snapshot).toBeNull()
    await a.client.refresh(); expect(a.client.state.identity?.accountId).toBe('b'); expect(a.client.state.snapshot?.room).toBeNull()
    await a.client.refresh(false); expect(a.client.state.status).toBe('offline'); expect(a.client.state.snapshot).toBeNull()
    a.switchTo({accountId:'b',displayName:'B',guest:true}); await a.client.refresh(); expect(a.client.state.status).toBe('signed-out'); expect(a.client.state.snapshot).toBeNull()
  })
  it('ignores delayed private room responses after disconnect or disposal', async () => {
    const f=fixture(), a=f.player('a'); await a.client.refresh(); await perform(a,{type:'create-room'})
    const roomSnapshot=f.snapshot('a'); let entered!:()=>void, resolve!:(snapshot:PlayerLobbySnapshot)=>void
    const called=new Promise<void>(r=>{entered=r})
    a.transport.read=async()=>{entered();return new Promise(r=>{resolve=r})}
    const pending=a.client.refresh(); await called; await a.client.refresh(false); resolve(roomSnapshot); await pending
    expect(a.client.state.status).toBe('offline'); expect(a.client.state.snapshot).toBeNull()
    a.client.dispose(); await a.client.refresh(); expect(a.client.state.snapshot).toBeNull()
  })
  it('removes unexpected opponent teams and rejects mismatched offer labels', async () => {
    const f=fixture(), a=f.player('a'), b=f.player('b'); await a.client.refresh(); await b.client.refresh(); await perform(a,{type:'create-room'}); const code=a.client.state.snapshot!.room!.code; await perform(b,{type:'join-room',code})
    const untrusted=f.snapshot('b'); untrusted.room!.members[0]!.ownTeam=teamA
    expect(projectPlayerSnapshot(untrusted,'b').room!.members[0]!.ownTeam).toBeUndefined()
    untrusted.queue={kind:'offer',offer:{id:'offer',expiresAtMs:10,botOpponent:true,opponentLabel:'Human opponent',ready:false}}
    expect(()=>projectPlayerSnapshot(untrusted,'b')).toThrow(/Invalid ready/)
  })
})
