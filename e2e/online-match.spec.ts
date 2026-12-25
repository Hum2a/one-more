import { test, expect, type Page, type BrowserContext } from 'playwright/test'
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
interface SocketFrame { socketId:string; message?:unknown; closeCode?:number }
interface Room {
  connect(account:string,now:number):{socketId:string;frames:SocketFrame[]}
  receive(id:string,raw:string,now:number):SocketFrame[]
  disconnect(id:string,now:number):void
  serialize():{match:{lifecycle:string;state:{stateVersion:number;activePlayer:'p1'|'p2';winner:'p1'|'p2'|'draw'|null}}}
}
let MatchRoomTransport: {create(config:{seed:number;p1Team:string[];p2Team:string[]},accounts:[string,string],mode:'casual',now:number):Room}


let bundle=''
let css=''
test.beforeAll(async()=>{
  const result=await build({entryPoints:[resolve('e2e/fixtures/onlineMatch.fixture')],bundle:true,write:false,format:'iife',jsx:'automatic',outfile:'online-fixture.js',define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},loader:{'.css':'empty','.fixture':'tsx'},logLevel:'silent'})
  bundle=result.outputFiles[0].text
  css=await readFile(resolve('src/screens/online/online.css'),'utf8')
  const server=await build({entryPoints:[resolve('src/worker/matchRoomTransport.ts')],bundle:true,platform:'node',format:'esm',write:false,logLevel:'silent'})
  const url='data:text/javascript;base64,'+Buffer.from(server.outputFiles[0].text).toString('base64')
  MatchRoomTransport=(await import(url)).MatchRoomTransport
})
function harness(){
  const room=MatchRoomTransport.create({seed:321,p1Team:['joker'],p2Team:['fox']},['browser-a','browser-b'],'casual',Date.now())
  const sockets=new Map<string,Page>(), seats=new Map<string,string>()
  let delay=80,connections=0
  const deliveries=new Set<Promise<unknown>>()
  function send(frames:SocketFrame[]){for(const f of frames){
    const page=sockets.get(f.socketId);if(!page)continue
    const op=new Promise<void>(resolve=>setTimeout(resolve,delay)).then(async()=>{
      if(page.isClosed())return
      await page.evaluate(f=>{(window as unknown as {__fixtureReceive?: (id:string,message?:string,closeCode?:number)=>void}).__fixtureReceive?.(f.socketId,f.message===undefined?undefined:JSON.stringify(f.message),f.closeCode)},f)
    }).catch(()=>{}).finally(()=>deliveries.delete(op));deliveries.add(op)
  }}
  async function prepare(page:Page,account:string){
    page.on('pageerror',error=>console.error('online fixture error:',error.message))
    await page.route('**/online-fixture**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div></body></html>'}))
    await page.exposeFunction('__fixtureConnect',()=>{const result=room.connect(account,Date.now());connections++;sockets.set(result.socketId,page);seats.set(account,result.socketId);send(result.frames);return result.socketId})
    await page.exposeFunction('__fixtureSend',(id:string,raw:string)=>{setTimeout(()=>send(room.receive(id,raw,Date.now())),delay)})
    await page.exposeFunction('__fixtureClose',(id:string)=>room.disconnect(id,Date.now()))
  }
  async function load(page:Page,on=true){await page.goto(`/online-fixture?enabled=${on?'1':'0'}`);await page.addStyleTag({content:css});await page.addScriptTag({content:bundle})}
  return {room,prepare,load,get connections(){return connections},delay(ms:number){delay=ms},disconnect(account:string){const id=seats.get(account);if(id)room.disconnect(id,Date.now())},async drain(){await Promise.all(deliveries)}}
}

test('online entry is disabled without the feature flag (no socket)',async({page})=>{
  const host=harness();await host.prepare(page,'browser-a');await host.load(page,false)
  await expect(page.getByText('Online play is not available for this session.')).toBeVisible()
  expect(host.connections).toBe(0)
})

test('two isolated synthetic browser clients play and reload a real authoritative match under delayed transport',async({browser},info)=>{
  // Exercise one phone and one desktop in the same test; avoid running the full
  // simulated match five times in the general desktop screenshot matrix.
  test.skip(info.project.name!=='phone','phone + desktop paired context')
  const host=harness();const contexts:BrowserContext[]=[]
  try{
    const phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,baseURL:'http://127.0.0.1:4173'})
    const desktop=await browser.newContext({viewport:{width:1366,height:768},baseURL:'http://127.0.0.1:4173'});contexts.push(phone,desktop)
    const a=await phone.newPage(),b=await desktop.newPage();await host.prepare(a,'browser-a');await host.prepare(b,'browser-b')
    await Promise.all([host.load(a),host.load(b)])
    for(const p of [a,b]){await expect(p.getByText('Connection: connected')).toBeVisible();await expect(p.getByRole('region',{name:'Your team'})).toBeVisible();await expect(p.getByText(/Latency: \d+ ms/)).toBeVisible()}
    const widths=await a.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));expect(widths.scroll).toBeLessThanOrEqual(widths.width+1)
    const version=host.room.serialize().match.state.stateVersion
    host.disconnect('browser-a');await expect(b.getByText('Clock paused during reconnection')).toBeVisible({timeout:8000})
    await host.load(a);await expect(a.getByText('Connection: connected')).toBeVisible();expect(host.room.serialize().match.state.stateVersion).toBe(version)
    await expect(b.getByText('Opponent: Connected')).toBeVisible();await expect(b.getByRole('timer')).toContainText('seconds remaining')
    let moves=0
    for(;moves<100;moves++){
      const state=host.room.serialize().match.state;if(state.winner!==null)break
      const page=state.activePlayer==='p1'?a:b
      const target=page.getByRole('region',{name:'Opponent team'}).getByRole('button').first()
      await expect(target).toBeEnabled();await target.click()
      const attack=page.getByRole('button',{name:'Attack',exact:true});await expect(attack).toBeEnabled();await attack.click()
      await expect.poll(()=>host.room.serialize().match.state.stateVersion).toBeGreaterThan(state.stateVersion)
    }
    expect(moves).toBeLessThan(100);expect(host.room.serialize().match.lifecycle).toBe('finished')
    for(const page of [a,b]) await expect(page.getByRole('region',{name:'Match result'})).toBeVisible()
    const winner=host.room.serialize().match.state.winner
    if(winner==='draw'){for(const page of [a,b])await expect(page.getByRole('heading',{name:'Draw'})).toBeVisible()}
    else {await expect((winner==='p1'?a:b).getByRole('heading',{name:'You won'})).toBeVisible();await expect((winner==='p1'?b:a).getByRole('heading',{name:'You lost'})).toBeVisible()}
    await a.getByRole('button',{name:'Request rematch'}).click();await expect(a.locator('body')).toHaveAttribute('data-rematch','requested')
  }finally{await Promise.all(contexts.map(context=>context.close()));await host.drain()}
})

test('forfeit is explicit and resolves only from the server', async({browser},info)=>{
  test.skip(info.project.name!=='phone','paired context only')
  const host=harness();const aContext=await browser.newContext({baseURL:'http://127.0.0.1:4173'});const bContext=await browser.newContext({baseURL:'http://127.0.0.1:4173'})
  try{
    const a=await aContext.newPage(),b=await bContext.newPage();await host.prepare(a,'browser-a');await host.prepare(b,'browser-b');await Promise.all([host.load(a),host.load(b)])
    await expect(a.getByRole('button',{name:'Forfeit',exact:true})).toBeEnabled();await a.getByRole('button',{name:'Forfeit',exact:true}).click()
    expect(host.room.serialize().match.lifecycle).toBe('in-progress')
    await a.getByRole('button',{name:'Cancel',exact:true}).click();expect(host.room.serialize().match.lifecycle).toBe('in-progress')
    await a.getByRole('button',{name:'Forfeit',exact:true}).click();await a.getByRole('button',{name:'Confirm forfeit'}).click()
    await expect(a.getByRole('heading',{name:'You lost'})).toBeVisible();await expect(b.getByRole('heading',{name:'You won'})).toBeVisible()
    expect(host.room.serialize().match.state.winner).toBe('p2')
  }finally{await Promise.all([aContext.close(),bContext.close()]);await host.drain()}
})
