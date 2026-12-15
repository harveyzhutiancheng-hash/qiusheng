'use strict';
// Usage: node deploy/check.cjs https://game.example.com
// Creates one throwaway test island. Never log an invite code or return token.
const assert=require('node:assert/strict');
const path=require('node:path');
const {createRequire}=require('node:module');
const WS=createRequire(path.join(__dirname,'../team/package.json'))('ws');
const input=process.argv[2]||'http://127.0.0.1:8786';
const url=new URL(input);
const base=url.origin;
const remote=url.protocol==='https:';
const compressed=remote||process.env.FOG_WEBP==='1';
assert.ok(remote||url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname),'Use HTTPS for a public site');
assert(!url.username&&!url.password&&!url.search&&!url.hash,'Use an origin without credentials or an invitation');
const open=new Set();
async function get(route,status=200,mime=''){
  const r=await fetch(base+route,{signal:AbortSignal.timeout(30000)});
  assert.equal(r.status,status,route+' returned '+r.status);
  if(mime)assert.ok(r.headers.get('content-type')?.includes(mime),route+' has the wrong MIME type');
  return r;
}
async function web(){
  const page=await get('/qiusheng/',200,'text/html');
  assert.equal(new URL(page.url).pathname,'/qiusheng/moth/');
  assert.match(await page.text(),/id="travelers"/);
  for(const [name,mime] of [['audio.js','javascript'],...['coop','maritime','village','ocean','helm'].map(name=>['moth/js/'+name+'.js','javascript']),['moth/frontier.css','text/css']]){
    const response=await get('/qiusheng/'+name,200,mime);await response.body.cancel();
  }
  const art=compressed?['entry/keeper.webp','normal/lune.webp','camp.png','mariners.png','entry/harbor.webp','normal/tidegoods.webp','archipelago.png']:
    ['keeper.png','mariners.png','harbor.png','archipelago.png','tidegoods.png'];
  for(const image of art){
    const r=await get('/qiusheng/moth/art/'+image,200,compressed?'image/webp':'image/png');
    const data=Buffer.from(await r.arrayBuffer());
    assert.ok(data.length>1000);
    assert.equal(compressed?data.toString('ascii',8,12):data.toString('ascii',1,4),compressed?'WEBP':'PNG');
  }
  for(const p of ['team/server.cjs','team/archive.cjs','worlds/.fogbell-archive.key','moth/tests/party.py','moth/art/maritime-prompts.json','moth/art/prompts.json','.git/HEAD','worlds/']){
    const r=await get('/qiusheng/'+p,404);await r.body.cancel();
  }
  console.log('OK: entry, scripts, styles, artwork and directory restrictions');
}
function join(action,seat,room={}){
  return new Promise((resolve,reject)=>{
    const socket=new WS(base.replace(/^http/,'ws')+'/qiusheng/team',{origin:base,handshakeTimeout:15000});
    open.add(socket);
    const timeout=setTimeout(()=>{socket.terminate();reject(Error('Room handshake timed out'));},25000);
    let settled=false;
    function fail(err){
      clearTimeout(timeout);
      if(!settled)reject(err);
    }
    socket.on('error',fail);
    socket.on('close',()=>{open.delete(socket);fail(Error('Socket closed before welcome'));});
    socket.once('open',()=>socket.send(JSON.stringify({
      v:1,op:'hello',action,code:room.code,token:room.token,name:'试航'+(seat+1)
    })));
    socket.once('message',raw=>{
      try{
        const data=JSON.parse(raw);
        if(data.type!=='welcome')throw Error(data.reason||'No welcome');
        assert.equal(data.seat,seat);
        assert.equal(data.frame.people[seat].online,true);
        clearTimeout(timeout);settled=true;
        resolve({socket,seed:data.frame.state.seed,code:data.code,token:data.token});
      }catch(err){fail(err);}
    });
  });
}
(async()=>{
  try{
    await web();
    const host=await join('create',0);
    const guest=await join('join',1,{code:host.code});
    assert.equal(host.seed,guest.seed);
    guest.socket.close();
    const back=await join('resume',1,guest);
    assert.equal(host.seed,back.seed);
    console.log('OK: created a room, joined from a second connection, restored the same island and seat');
  }finally{
    for(const client of open)client.close();
  }
})().catch(e=>{console.error('Check failed:',e.message);process.exitCode=1;});
