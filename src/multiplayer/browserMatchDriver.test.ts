import { afterEach, describe, expect, it, vi } from 'vitest'
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import { MatchRoomTransport, type SocketFrame } from '../worker/matchRoomTransport'
import { BrowserMatchDriver, type MatchSocket } from './browserMatchDriver'
import { publicBoardHash, readOnlineBoard } from './onlineBoard'
import type { ServerMessage } from '../protocol'

class FakeSocket implements MatchSocket {
  readyState=0
  onopen: ((event:Event)=>void)|null=null
  onmessage: ((event:MessageEvent)=>void)|null=null
  onclose: ((event:CloseEvent)=>void)|null=null
  onerror: ((event:Event)=>void)|null=null
  readonly id: string
  private readonly sendRaw: (raw:string)=>void
  private readonly disconnect: ()=>void
  constructor(id:string,send:(raw:string)=>void,disconnect:()=>void){this.id=id;this.sendRaw=send;this.disconnect=disconnect}
  open(){this.readyState=1;this.onopen?.({} as Event)}
  receive(msg:ServerMessage){if(this.readyState===1)this.onmessage?.({data:JSON.stringify(msg)} as MessageEvent)}
  send(raw:string){if(this.readyState!==1)throw new Error('closed');this.sendRaw(raw)}
  close(code=1000){if(this.readyState===3)return;this.readyState=3;this.disconnect();this.onclose?.({code} as CloseEvent)}
}
const advance = (ms:number)=>vi.advanceTimersByTimeAsync(ms)
function harness(mode:'casual'|'ranked'='casual',lag=20){
  const room=MatchRoomTransport.create({seed:123,p1Team:['joker'],p2Team:['fox']},['test-a','test-b'],mode,Date.now())
  const sockets=new Map<string,FakeSocket>(), active=new Map<string,FakeSocket>(), attempts=new Map<string,number>()
  const sent: {account:string;type:string}[]=[]
  let corrupt=false, drop=false, freeze=false, reject=false
  let stale:ServerMessage|undefined
  function frames(values:SocketFrame[]){for(const frame of values){
    const socket=sockets.get(frame.socketId);if(!socket)continue
    if(frame.closeCode)setTimeout(()=>socket.close(frame.closeCode),lag)
    if(!frame.message)continue
    const message=structuredClone(frame.message)
    if(freeze)continue
    if(drop&&message.type==='snapshot'){drop=false;continue}
    if(corrupt&&message.type==='snapshot'){corrupt=false;const view=message.snapshot.payload.view as {selfUnits:{hp:number}[]};if(view.selfUnits[0])view.selfUnits[0].hp=Math.max(0,view.selfUnits[0].hp-1)}
    if(reject&&message.type==='welcome'){reject=false;message.contentHash='wrong'}
    if(message.type==='snapshot'&&!stale)stale=structuredClone(message)
    setTimeout(()=>socket.receive(message),lag)
  }}
  function create(account:string){attempts.set(account,(attempts.get(account)??0)+1);const opened=room.connect(account,Date.now());const socket=new FakeSocket(opened.socketId,raw=>{sent.push({account,type:JSON.parse(raw).type});setTimeout(()=>frames(room.receive(opened.socketId,raw,Date.now())),lag)},()=>room.disconnect(opened.socketId,Date.now()));sockets.set(socket.id,socket);active.set(account,socket);frames(opened.frames);setTimeout(()=>socket.open(),lag);return socket}
  const driver=(account:string)=>new BrowserMatchDriver({createSocket:()=>create(account),contentVersion:CONTENT_VERSION,contentHash:CONTENT_HASH})
  return {room,driver,sent,attempts,active,corruptNext(){corrupt=true},dropNext(){drop=true},silence(){freeze=true},resume(){freeze=false},rejectNext(){reject=true},stale(){return stale},deliver(account:string,msg:ServerMessage){active.get(account)?.receive(msg)}}
}
afterEach(()=>vi.useRealTimers())

describe('injected browser match lifecycle',()=>{
  it('plays a two-client match through delayed real transport, never optimistic and identical terminal hashes',async()=>{
    vi.useFakeTimers({now:1000})
    const h=harness('casual',100), a=h.driver('test-a'), b=h.driver('test-b');a.start();b.start();await advance(650)
    expect(a.getState().status).toBe('connected');expect(b.getState().status).toBe('connected')
    expect(a.getState().latencyMs).toBe(200)
    let actions=0
    for(;actions<100;actions++){
      const state=h.room.serialize().match.state;if(state.winner!==null)break
      const player=state.activePlayer, driver=player==='p1'?a:b
      const view=readOnlineBoard(driver.getState().snapshot);expect(view?.viewer).toBe(player)
      const before=driver.getState().snapshot?.stateVersion
      expect(driver.action({type:'attack',targetUid:view!.opponentUnits.find(unit=>unit.hp>0)!.uid})).toBe(true)
      expect(driver.getState().snapshot?.stateVersion).toBe(before)
      expect(driver.action({type:'guard'})).toBe(false)
      await advance(300)
      expect(driver.getState().pending).toBe(false)
    }
    expect(actions).toBeLessThan(100)
    expect(a.getState().snapshot?.phase).toBe('won');expect(b.getState().snapshot?.phase).toBe('won')
    expect(a.getState().snapshot?.stateHash).toBe(b.getState().snapshot?.stateHash)
    a.stop();b.stop();expect(vi.getTimerCount()).toBe(0)
  })
  it('resumes after closing/reloading with unchanged state and exposes paused casual clock',async()=>{
    vi.useFakeTimers({now:1000});const h=harness(),a=h.driver('test-a'),b=h.driver('test-b');a.start();b.start();await advance(300)
    const prior=a.getState().snapshot;expect(prior).not.toBeNull();a.stop();await advance(2200)
    expect(readOnlineBoard(b.getState().snapshot)).toMatchObject({peerConnected:false,paused:true})
    expect(b.getState().snapshot?.timerDeadlineMs).toBeUndefined()
    const replacement=h.driver('test-a');replacement.start();await advance(300)
    expect(replacement.getState().snapshot?.stateHash).toBe(prior?.stateHash)
    expect(replacement.getState().snapshot?.stateVersion).toBe(prior?.stateVersion)
    expect(readOnlineBoard(b.getState().snapshot)).toMatchObject({peerConnected:true,paused:false})
    expect(b.getState().snapshot?.timerDeadlineMs).toBeGreaterThan(prior!.timerDeadlineMs!)
    replacement.stop();b.stop()
  })
  it('rejects tampered HP, reorders stale snapshots, recovers a dropped action confirmation without replaying it',async()=>{
    vi.useFakeTimers({now:1000});const h=harness(),a=h.driver('test-a'),b=h.driver('test-b');a.start();b.start();await advance(300)
    const driver=h.room.serialize().match.state.activePlayer==='p1'?a:b
    const account=driver===a?'test-a':'test-b'
    const prior=driver.getState().snapshot!.stateVersion
    h.corruptNext();h.dropNext();expect(driver.action({type:'guard'})).toBe(true);await advance(2300)
    expect(driver.getState().snapshot!.stateVersion).toBeGreaterThan(prior)
    const confirmed=driver.getState().snapshot!;const board=readOnlineBoard(confirmed)!
    expect(publicBoardHash(confirmed,board)).toBe(confirmed.stateHash)
    const stale=h.stale();if(stale)h.deliver(account,stale)
    const other=driver===a?b:a
    const wrongSeat=other.getState().snapshot!
    h.deliver(account,{type:'snapshot',stateVersion:wrongSeat.stateVersion,stateHash:wrongSeat.stateHash,snapshot:wrongSeat})
    expect(readOnlineBoard(driver.getState().snapshot)?.viewer).toBe(board.viewer)

    expect(driver.getState().snapshot?.stateHash).toBe(confirmed.stateHash)
    expect(h.sent.filter(row=>row.account===account&&row.type==='action')).toHaveLength(1)
    a.stop();b.stop()
  })
  it('heartbeat backoff reconnects, and duplicate-tab takeover is terminal instead of fighting the new tab',async()=>{
    vi.useFakeTimers({now:1000});const h=harness('ranked'),a=h.driver('test-a'),b=h.driver('test-b');a.start();b.start();await advance(300)
    h.silence();await advance(9000);expect(a.getState().status).not.toBe('connected');h.resume();a.resume();b.resume();await advance(3500)
    expect(a.getState().status).toBe('connected')
    const newTab=h.driver('test-a');newTab.start();await advance(300)
    expect(a.getState().status).toBe('rejected');const count=h.attempts.get('test-a');await advance(6000);expect(h.attempts.get('test-a')).toBe(count)
    expect(newTab.getState().status).toBe('connected');a.stop();newTab.stop();b.stop()
  })
  it('reproducible seeded chaos samples preserve version/hash and do not duplicate intents',async()=>{
    vi.useFakeTimers({now:1000})
    let seed=1234;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/0x100000000}
    for(let batch=0;batch<8;batch++){
      const h=harness('ranked',20+Math.floor(rand()*90)),a=h.driver('test-a'),b=h.driver('test-b');a.start();b.start();await advance(500)
      let moves=0
      for(;moves<8;moves++){
        const state=h.room.serialize().match.state;if(state.winner!==null)break
        const driver=state.activePlayer==='p1'?a:b
        const account=driver===a?'test-a':'test-b'
        const fault=rand();if(fault<.4)h.dropNext();else if(fault<.7)h.corruptNext()
        const prior=driver.getState().snapshot!.stateVersion
        expect(driver.action({type:'guard'})).toBe(true);await advance(2500)
        expect(driver.getState().pending).toBe(false)
        expect(driver.getState().snapshot!.stateVersion).toBeGreaterThanOrEqual(prior)
        const stale=h.stale();if(stale)h.deliver(account,stale)
        expect(driver.getState().snapshot!.stateVersion).toBeGreaterThanOrEqual(prior)
      }
      expect(h.sent.filter(row=>row.type==='action')).toHaveLength(moves)
      a.stop();b.stop()
    }
  })
  it('treats a version rejection as terminal and sanitizes redacted board display fields',async()=>{
    vi.useFakeTimers({now:1000});const h=harness();h.rejectNext();const a=h.driver('test-a');a.start();await advance(300);expect(a.getState().status).toBe('rejected');await advance(10000);expect(h.attempts.get('test-a')).toBe(1);a.stop()
    expect(readOnlineBoard({stateVersion:1,round:1,phase:'player',activeUid:'p1',stateHash:'x',payload:{view:{viewer:'p1',selfUnits:[{name:'fake',accountId:'secret'}]}}})).toBeNull()
  })
})
