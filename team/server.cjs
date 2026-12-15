'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {RoomStore,validCode}=require('./room-store.cjs');
const {WebSocketServer,WebSocket}=require('ws');
const {Room}=require('./engine.cjs');

const root=path.resolve(__dirname,'..');
const webRoot=process.env.FOG_PUBLIC||(fs.existsSync(path.join(__dirname,'public'))?path.join(__dirname,'public'):root);
const saveDir=process.env.FOG_WORLDS||path.join(__dirname,'worlds');
const port=Number(process.env.PORT||process.env.FOG_PORT||(webRoot!==root?3000:8786));
const host=process.env.FOG_HOST||(webRoot!==root?'0.0.0.0':'127.0.0.1');
const useWebp=process.env.FOG_WEBP==='1'||webRoot!==root;
const localOrigins=[port,8765,8786].flatMap(n=>['http://127.0.0.1:'+n,'http://localhost:'+n]);
const serveFiles=!process.env.FOG_ORIGIN;
function originAllowed(req){
  const origin=req.headers.origin;
  if(process.env.FOG_ORIGIN)return origin===process.env.FOG_ORIGIN;
  if(localOrigins.includes(origin))return true;
  try{
    const parsed=new URL(origin);
    const hosts=[req.headers.host,req.headers['x-forwarded-host']].filter(Boolean)
      .flatMap(value=>String(value).split(',').map(item=>item.trim()));
    return ['http:','https:'].includes(parsed.protocol)&&hosts.includes(parsed.host);
  }catch{return false;}
}
const store=new RoomStore(saveDir);
const rooms=store.rooms,rates=new Map();
function accept(key,max,ms){
  const t=Date.now();
  if(!rates.has(key)||t-rates.get(key).start>=ms)rates.set(key,{start:t,n:0});
  return ++rates.get(key).n<=max;
}
function reject(res,n){res.writeHead(n,{'Content-Type':'text/plain'});res.end(String(n));}
const server=http.createServer((req,res)=>{
  const url=(req.url||'/').split('?')[0];
  if(req.method!=='GET'&&req.method!=='HEAD')return reject(res,405);
  if(url==='/health'){
    res.writeHead(200,{'Content-Type':'text/plain'});return res.end('fogbell/1');
  }
  if(!serveFiles)return reject(res,404);
  if(['/','/qiusheng','/qiusheng/','/qiusheng/moth','/moth/'].includes(url)){
    res.writeHead(302,{Location:'/qiusheng/moth/'});return res.end();
  }
  const asset=url.match(/^\/qiusheng\/(audio\.js|moth\/(?:index\.html|style\.css|journal\.css|frontier\.css|js\/[a-z]+\.js)?)$/);
  const art=url.match(/^\/qiusheng\/moth\/art\/((?:(?:entry|normal)\/)?[a-z]+)\.(png|webp)$/);
  if(!asset&&!art)return reject(res,404);
  let file,type;
  if(art){
    const name=art[1];
    if(useWebp){file=path.join(webRoot,'deploy/webp',name+'.webp');type='image/webp';}
    else{
      if(art[2]==='webp'||name.includes('/'))return reject(res,404);
      file=path.join(webRoot,'moth/art',name+'.png');type='image/png';
    }
  }else{
    file=path.join(webRoot,asset[1]==='moth/'?'moth/index.html':asset[1]);
    type={'.js':'application/javascript','.html':'text/html; charset=utf-8','.css':'text/css'}[path.extname(file)];
  }
  fs.stat(file,(err,stat)=>{
    if(err||!stat.isFile())return reject(res,404);
    res.writeHead(200,{'Content-Type':type,'Content-Length':stat.size,'Cache-Control':art?'public,max-age=604800':'no-cache'});
    if(req.method==='HEAD')res.end();
    else fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  });
});
const wss=new WebSocketServer({noServer:true,maxPayload:1200,perMessageDeflate:{serverNoContextTakeover:true,clientNoContextTakeover:true,threshold:640,zlibDeflateOptions:{level:2,memLevel:6}}});
server.on('upgrade',(req,socket,head)=>{
  socket.on('error',()=>socket.destroy());
  const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',')[0].trim();
  if(!originAllowed(req)||req.url!=='/qiusheng/team'||wss.clients.size>=112||!accept('conn:'+ip,55,60000)){
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;
  }
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,ip));
});
function send(ws,data){
  if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));
}
function refuse(ws,reason,kind){
  send(ws,{type:'error',reason,kind});ws.close(4003,'refused');
}
wss.on('connection',(ws,ip)=>{
  ws.alive=true;
  ws.on('pong',()=>ws.alive=true);
  let member=null,quota=50,last=Date.now();
  const start=setTimeout(()=>{if(!member)ws.close(4000,'idle');},12000);
  ws.on('error',()=>ws.terminate());
  ws.on('close',()=>{
    clearTimeout(start);
    if(member)store.disconnect(member,ws);
  });
  ws.on('message',(raw,binary)=>{
    const now=Date.now();
    quota=Math.min(55,quota+(now-last)*.038)-1;last=now;
    if(binary||quota<0){ws.close(4001,'limit');return;}
    let m;
    try{m=JSON.parse(raw.toString());}catch{return refuse(ws,'消息无法识别');}
    if(!m||typeof m!=='object'||Array.isArray(m))return;
    if(m.op==='ping'){if(Number.isFinite(m.t))send(ws,{type:'pong',t:m.t});return;}
    try{
      if(!member){
        if(m.op!=='hello'||m.v!==1)return refuse(ws,'版本已更新，请刷新页面');
        const create=m.action==='create';
        if(!create&&!validCode(m.code))return refuse(ws,'请核对 6 位房间码');
        if(create&&!accept('create:'+ip,12,600000))return refuse(ws,'创建得太频繁，先回已有的小队吧');
        if(rooms.size>=32&&(create||!rooms.has(m.code)))return refuse(ws,'岛上的船都满了，稍后再来');
        const code=create?store.freshCode():m.code;
        const room=create?new Room(code,m.mode==='winter'?'winter':'island'):store.read(code);
        if(!room)return refuse(ws,'房间不存在或已解散。全员离线满 15 分钟后，房间和进度会被清除。','roomGone');
        const token=typeof m.token==='string'&&m.token.length===32?m.token:null;
        const joined=room.enter(ws,m.name,token,m.action==='resume',m.look);
        if(joined.error)return refuse(ws,joined.error);
        member=joined.member;store.activate(room);
        clearTimeout(start);
        send(ws,{type:'welcome',v:1,code,seat:member.seat,token:joined.token,frame:member.frame()});
        return;
      }
      if(member.link!==ws)return;
      member.command(m,now);
    }catch(e){
      console.error('Room request error',e.name,e.stack?.split('\n')[1]);
      refuse(ws,'小队暂时无法响应，请重新进入');
    }
  });
});
let tick=0;
function step(){
  tick++;
  const now=Date.now();
  for(const [id,room] of rooms){
    const online=room.active();
    if(!online.length)continue;
    try{
      room.tick(.05,now);
      if(tick%2===0)for(const a of online){
        const ws=a.link;
        if(ws.bufferedAmount>192*1024){ws.terminate();continue;}
        if(ws.bufferedAmount<12*1024)send(ws,a.frame());
      }
      if(tick%180===0)store.save(room);
    }catch(e){
      console.error('Room stopped',e.name,e.stack?.split('\n')[1]);
      for(const a of online){const link=a.link;a.link=null;refuse(link,'已暂停小队，请重新连接');}
      store.suspend(id);
    }
  }
}
const timer=setInterval(step,50);
setInterval(()=>{
  for(const ws of wss.clients){
    if(!ws.alive)ws.terminate();else{ws.alive=false;ws.ping();}
  }
},16000).unref();
setInterval(()=>{
  const now=Date.now();
  for(const [key,v] of rates)if(now-v.start>600000)rates.delete(key);
},60000).unref();
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{
  clearInterval(timer);
  for(const room of rooms.values())if(room.active().length)store.save(room);
  for(const ws of wss.clients)ws.close(1012,'restart');
  server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),1600).unref();
});
server.listen(port,host,()=>console.log('Fogbell listening on '+host+':'+port));
