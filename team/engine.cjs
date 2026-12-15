'use strict';
// One authoritative clock per island. Only inputs cross the trust boundary.
// No source from the clients is ever evaluated.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {randomInt,randomBytes,createHash}=require('node:crypto');
const sharedDir=fs.existsSync(path.join(__dirname,'public/moth/js'))?path.join(__dirname,'public/moth/js'):path.join(__dirname,'../moth/js');
for(const name of 'core island path catalog inventory journey actions camp wildlife bell secrets trials frontier starfall maritime village'.split(' ')){
  const filename=path.join(sharedDir,name+'.js');
  vm.runInThisContext(fs.readFileSync(filename,'utf8'),{filename});
}
const F=vm.runInThisContext('Fog');
const {Island,Journey,Inventory:I,items,itemName,recipes,dist,clamp,day}=F;
const common='seed version mode time started rng nodes structures drops animals nextId raidAt crowsAt alertUntil journal trail visited quests ritual ritualWait endless won finished siege siegeWait honors posts frontier starfall nights sea pasture peril'.split(' ');
const fresh=()=>({x:0,y:0,sprint:false});
const num=x=>typeof x==='number'&&Number.isFinite(x);
const point=p=>p&&num(p.x)&&num(p.y)&&Math.abs(p.x)<6900&&Math.abs(p.y)<5500;
const qr=q=>Math.round(q*100)/100;
const tokenHash=token=>createHash('sha256').update(token).digest('hex');
const cleanName=name=>Array.from(String(name||'').normalize('NFKC').replace(/[^\p{L}\p{N}_·-]/gu,'')).slice(0,10).join('');
const phrases=['来我这里','我缺食物','需要木柴','一起回营','这里有物资','小心影兽','准备守营','谢谢你','需要救援'];
const toOther=['float','dust','pulse'];
const getPersonal=s=>Object.fromEntries(Object.entries(s).filter(([k])=>!common.includes(k)));
const snapshot=(s)=>JSON.parse(JSON.stringify(s,(_,v)=>num(v)?qr(v):v));
function changeSet(previous,next){
  const changes=[];
  function walk(a,b,idx){
    if(a===b)return;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b)||
       (Array.isArray(a)&&a.length!==b.length)){
      changes.push([idx,b]);return;
    }
    for(const k of Object.keys(a))if(!Object.hasOwn(b,k))changes.push([idx.concat(k)]);
    for(const k of Object.keys(b))walk(a[k],b[k],idx.concat(k));
  }
  walk(previous,next,[]);return changes;
}

class Member{
  constructor(room,seat,name,hash,data){
    this.room=room;this.seat=seat;this.name=name;this.hash=hash;
    this.drive=fresh();this.ack=0;this.events=[];this.link=null;this.menu=true;
    const g=this.game=new Journey(room.s.seed,data?{...room.s,...data}:null,(k,v)=>this.event(k,v),room.s.mode,room.world);
    for(const key of common){
      Object.defineProperty(g.s,key,{
        get(){return room.s[key];},set(v){room.s[key]=v;},enumerable:true,configurable:true
      });
    }
    g.team=this;
    g.neighbors=()=>this.room.active().filter(a=>a!==this&&!a.game.mariner()).map(a=>({...a.game.s.player,lantern:a.game.s.lantern,starling:a.game.s.equip.starling}));
    g.rescueStep=dt=>this.rescue(dt);
    if(!data){
      const spot=g.landing([{x:0,y:0},{x:-103,y:100},{x:108,y:-57},{x:-96,y:-102}][seat]);
      if(spot)Object.assign(g.s.player,spot);
    }
    g.s.job=null;
    g.env=g.weather();g.reveal();
  }
  profile(){
    const s=this.game.s,p=s.player;
    return {seat:this.seat,name:this.name,look:s.look,online:!!this.link,menu:this.menu,area:this.game.mariner()?.area||'',pet:s.pet,hp:Math.ceil(s.hp),food:Math.ceil(s.food),
      player:{x:qr(p.x),y:qr(p.y),walking:p.walking,facing:p.facing,travel:Math.round(p.travel)},
      down:s.down?Math.ceil(s.down.until):0,lantern:s.lantern,starling:!!s.equip.starling,job:s.job?{kind:s.job.kind,left:qr(s.job.left),span:s.job.span}:null,
      sleep:!!s.sleep,flash:qr(s.flash),pain:qr(s.pain),speech:this.speech};
  }
  event(kind,v){
    if(kind==='save'||kind==='fishOff')return;
    if(toOther.includes(kind)){
      const detail={x:v.x,y:v.y};
      if(kind==='float')Object.assign(detail,{key:v.key,msg:v.msg});
      for(const a of this.room.active())if(dist(a.game.s.player,v)<1570)a.enqueue(kind,detail);
    }else if(kind==='end'&&v==='win')this.room.all('end',v);
    else this.enqueue(kind,v);
  }
  enqueue(k,v){
    if(!this.link)return;
    if(this.events.length>45)this.events.shift();
    this.events.push([k,v]);
  }
  announce(msg,icon){this.room.all('note',{msg,icon,kind:'repair'});}
  games(){return this.room.active().map(a=>a.game);}
  closest(a){
    const live=this.games().filter(g=>!g.s.down&&!g.mariner());
    if(a.kind==='fox'&&a.fed>this.room.s.time){
      const owner=live.find(g=>g.team.seat===a.owner);
      if(owner)return owner;
    }
    return live.reduce((b,g)=>!b||dist(g.s.player,a)<dist(b.s.player,a)?g:b,null);
  }
  down(cause){
    const g=this.game,s=g.s;
    if(s.down)return;
    g.halt();g.clearJob();this.stop();s.lantern=false;s.sleep=null;
    s.down={cause,until:s.time+45};this.menu=false;
    this.announce(this.name+'倒下了！靠近后按互动救援。','kit');
    this.room.ping(this,s.player,8);
  }
  revive(other){
    const g=this.game,s=g.s;
    if(!other?.link||!other.game.s.down||other===this)return;
    if(dist(s.player,other.game.s.player)>175)return g.note('再靠近一点才能救援','warn','kit');
    this.stop();g.halt();g.clearJob();
    s.job={kind:'revive',id:-1,seat:other.seat,left:2.4,span:2.4};
  }
  rescue(dt){
    const g=this.game,s=g.s,t=this.room.members[s.job.seat],other=t?.game.s;
    if(!t?.link||!other.down||dist(s.player,other.player)>181){g.clearJob();return;}
    s.job.left-=dt;if(s.job.left>0)return;
    g.clearJob();
    const kit=I.move(s.bag,null,'kit'),bandage=!kit&&I.move(s.bag,null,'dressing');
    Object.assign(other,{hp:kit?88:bandage?62:35,food:Math.max(kit?70:35,other.food),heat:Math.max(54,other.heat),
      spirit:Math.max(60,other.spirit),down:null,grace:s.time+8});
    this.announce(this.name+'扶起了'+t.name+(kit?' · 急救包':bandage?' · 绷带':''),'heart');
    g.emit('pulse',other.player);
  }
  respawn(){
    const g=this.game,s=g.s;
    if(!s.down)return;
    const home=g.object(s.refuge);
    const spot=g.landing(home?.kind==='cabin'?home:Island.landmarks.home);
    if(!spot)return;
    const leave=Object.keys(s.bag.counts).filter(k=>items[k].weight>0).slice(0,4);
    for(const k of leave)g.drop(k,Math.ceil(g.qty(k)/2));
    Object.assign(s.player,spot);Object.assign(s,{hp:52,food:46,heat:63,spirit:60,wet:0,grace:s.time+12,down:null});
    g.env=g.weather();g.reveal();
    this.announce(this.name+'回到了归宿，部分物资留在原地。','tent');
  }
  rest(dt){
    const g=this.game,s=g.s;
    const step=Math.min(s.sleep.remaining,dt*3);
    s.sleep.remaining-=step;
    g.adjust({hp:step*.49,spirit:step*.73,heat:step*1.25,wet:-step*2,food:-step*4/F.hour});
    if(s.sleep.remaining<=0||!s.nodes[g.world.fire.id].fuel||s.ritual||s.siege)g.wake();
  }
  stop(){this.drive=fresh();this.until=0;}
  give(other,key){
    const g=this.game;
    if(!other?.link||other===this||other.game.s.down||other.game.mariner()?.area!==g.mariner()?.area||
      dist(g.mariner()||g.s.player,other.game.mariner()||other.game.s.player)>220)
      return g.note('靠近队友才能递东西','warn');
    if(!Object.hasOwn(items,key)||!items[key].weight||!g.qty(key))return;
    if(!I.room(other.game.s.bag,key,other.game.capacity))return g.note('对方的行囊装不下了','warn');
    if(I.move(g.s.bag,other.game.s.bag,key)){
      g.note('递给'+other.name+'一份'+itemName(key),'pickup',key);
      other.game.note(this.name+'递来一份'+itemName(key),'pickup',key);
    }
  }
  frame(batch=this.room.broadcastView()){
    const s=this.game.s;
    const visible=s.animals.filter(a=>dist(s.player,a)<1910||a.kind==='stag');
    const personal=snapshot({...getPersonal(s),animals:visible});
    const {shared,people,changes}=batch,prev=this.prev;
    this.prev={shared,personal};
    const frame={type:'frame',ack:this.ack,goal:this.game.goal,events:this.events.splice(0),signal:this.room.signal,people};
    if(!prev)frame.state={...shared,...personal};
    else{
      // A slow socket can skip a broadcast. Compare against the last frame
      // that member actually received, not simply the previous room tick.
      if(!changes.has(prev.shared))changes.set(prev.shared,changeSet(prev.shared,shared));
      frame.diff=changes.get(prev.shared).concat(changeSet(prev.personal,personal));
    }
    return frame;
  }
  command(m,now){
    const g=this.game,s=g.s,room=this.room;
    if(!m||typeof m!=='object'||typeof m.op!=='string')return;
    const op=m.op,idx=Number.isInteger(m.id)?m.id:-1;
    const key=typeof m.key==='string'&&/^[a-z]{1,18}$/.test(m.key)?m.key:'';
    const o=g.object(idx);
    if(op==='menu'){
      this.menu=!!m.open;
      if(this.menu){this.stop();g.halt();}
      return;
    }
    if(op==='signal'&&Number.isInteger(m.n)&&phrases[m.n]&&!(this.sayAt>now)){
      this.sayAt=now+1000;room.ping(this,point(m.point)?m.point:s.player,m.n);return;
    }
    if(op==='home'&&s.down&&s.down.until-s.time<=39)return this.respawn();
    if(s.down)return;
    if(op==='stay'&&s.won&&!s.endless){
      g.stay();room.all('continued');return;
    }
    if(!g.active)return;
    if(op==='wake')return g.wake();
    if(s.sleep)return;
    if(op==='drive'){
      if(!num(m.x)||!num(m.y)||!Number.isSafeInteger(m.seq)||m.seq<this.ack)return;
      this.ack=m.seq;
      this.drive={x:clamp(m.x,-1,1),y:clamp(m.y,-1,1),sprint:!!m.sprint};
      if(this.drive.x||this.drive.y){this.menu=false;s.started=true;}
      this.until=now+920;return;
    }
    if(op==='sea'||op==='village'){
      const arg=typeof m.arg==='string'&&/^[a-z0-9]{0,18}$/.test(m.arg)?m.arg:'';
      if(op==='village')return g.villageOrder(key,arg);
      if(key==='go'&&!point(m.point))return;
      if(key==='go'||key==='act'||key==='board'||key==='route')this.stop();
      return g.seaOrder(key,arg,m.point?.x,m.point?.y);
    }
    if(g.mariner()&&!['use','give'].includes(op))return;
    if(op==='go'||op==='travel'){
      if(!point(m.point)||this.pathAt>now)return;
      this.pathAt=now+220;
      if(op==='go'&&idx>=0&&(!o||!g.live(o)||dist(o,s.player)>2050))return;
      this.stop();this.menu=false;
      if(op==='go')return g.go(m.point,o);
      const nm=Object.values(Island.landmarks).find(l=>dist(l,m.point)<4)?.name||'路标';
      s.marker={x:m.point.x,y:m.point.y,name:nm};
      if(g.travelToMarker())this.enqueue('close');
      return;
    }
    switch(op){
      case 'look':g.changeLook(m.look);break;
      case 'stop':g.halt();g.clearJob();this.stop();break;
      case 'action':{
        const down=room.active().find(t=>!t.game.mariner()&&t.game.s.down&&dist(t.game.s.player,s.player)<175);
        if(down&&!s.job)return this.revive(down);
        if(s.job||!o)return g.action();
        if(g.live(o))g.interact(o);
        break;
      }
      case 'visit':if(o&&g.live(o))g.interact(o,!!m.confirm&&o.kind==='hive');break;
      case 'catch':g.catchFish();break;
      case 'lamp':g.light();break;
      case 'pulse':g.burst();break;
      case 'use':if(Object.hasOwn(items,key)||key==='lamp')g.use(key);break;
      case 'drop':if(Object.hasOwn(items,key)&&items[key].weight)g.drop(key,1);break;
      case 'transfer':if(F.storage(o)&&Object.hasOwn(items,key))g.transfer(o,key,!!m.inward,!!m.all);break;
      case 'garden':if(o?.kind==='bed'&&g.cultivate(o,key))this.enqueue('close');break;
      case 'craft':if(recipes.some(a=>a.id===key))g.craft(key);break;
      case 'build':
        if(point(m.point)&&g.build(key,{x:m.point.x,y:m.point.y,side:m.point.side===true}))this.enqueue('built',key);
        break;
      case 'remove':if(o?.built&&g.dismantle(o))this.enqueue('removed',idx);break;
      case 'offer':if(o&&Object.hasOwn(F.trades,o.kind)&&g.offer(o))this.enqueue('close');break;
      case 'begin':if(g.beginRitual())this.enqueue('close');break;
      case 'unlock':if(o?.kind==='crate'&&g.unlock(o))this.enqueue('close');break;
      case 'charm':if(Object.hasOwn(F.charms,key))g.wearCharm(key);break;
      case 'sleep':if(g.sleep(m.hours))this.enqueue('close');break;
      case 'house':if(o?.kind==='cabin')g.house(o,key);break;
      case 'tune':if(Object.hasOwn(F.posts,key))g.tune(key,m.step);break;
      case 'defend':if(o?.kind==='flag'&&g.defend(o))this.enqueue('close');break;
      case 'fly':if(Object.hasOwn(Island.landmarks,key)&&g.fly(key))this.enqueue('close');break;
      case 'give':this.give(room.members[idx],key);break;
      case 'rescue':this.revive(room.members[idx]);break;
      default:return;
    }
  }
}

class Room{
  constructor(code,mode='island',data=null){
    this.code=code;this.members=[];this.signal=null;
    const seed=data?.s.seed??randomInt(16,1999999999);
    this.world=new Island(seed);
    if(data){
      const upgraded={...data.s};
      F.Sea.init(upgraded);F.Village.init(upgraded);
      this.s=Object.fromEntries(common.map(k=>[k,upgraded[k]]));
      for(const a of data.members)this.members.push(new Member(this,a.seat,a.name,a.hash,a.data));
    }else{
      const init=new Journey(seed,null,()=>{},mode,this.world);
      this.s=Object.fromEntries(common.map(k=>[k,init.s[k]]));
    }
  }
  restore(link,seat){
    // Only reached for a locally signed snapshot. No credential from the
    // source room can resume a member of the newly created room.
    const token=randomBytes(24).toString('base64url');
    for(const member of this.members)member.hash=tokenHash(member.seat===seat?token:randomBytes(24));
    return this.enter(link,'',token,true);
  }
  enter(link,name,token,onlyResume=false,look=null){
    const id=token&&tokenHash(token);
    const known=id&&this.members.find(v=>v.hash===id);
    const nickname=cleanName(name);
    let a=known;
    // Automatic reconnects can only resume their own current token. In
    // particular an older tab must not seize a seat back after a handoff.
    if(onlyResume){
      if(!known)return {error:'归队凭证已失效，请填写原昵称和房间码重新加入'};
    }else if(nickname){
      const matches=this.members.filter(v=>v.name===nickname);
      if(matches.length&&!matches.includes(known)&&nickname!==String(name).normalize('NFKC').trim())
        return {error:'请完整输入角色显示的昵称，不能用特殊符号或超长名称认领角色'};
      if(matches.length>1&&!matches.includes(known))
        return {error:'旧房间里有同名队员，请用原来的浏览器归队'};
      a=matches.includes(known)?known:matches[0];
      if(a&&a!==known){
        token=randomBytes(24).toString('base64url');
        a.hash=tokenHash(token);
      }
    }
    if(!a){
      if(this.members.length>=4)return {error:'四个位置都有人了，请用原昵称归队'};
      token=randomBytes(24).toString('base64url');
      const seat=this.members.length;
      let label=nickname;
      for(let n=seat+1;!label;n++){
        const candidate='守灯人'+n;
        if(!this.members.some(v=>v.name===candidate))label=candidate;
      }
      a=new Member(this,seat,label,tokenHash(token));
      const used=new Set(this.members.map(b=>b.game.s.look));
      a.game.s.look=Number.isInteger(look)&&F.cast[look]?look:F.cast.findIndex((_,i)=>!used.has(i));
      this.members.push(a);
    }
    const prior=a.link;
    a.link=link;a.prev=null;a.menu=false;a.ack=0;a.stop();a.game.halt();a.game.clearJob();a.events=[];
    if(prior&&prior!==link)prior.close(4002,'replaced');
    this.all('note',{msg:a.name+'到达营地 · '+this.active().length+'/4',kind:'open',icon:'friends'});
    return {member:a,token};
  }
  leave(a,link){
    if(a.link!==link)return;
    a.link=null;a.prev=null;a.stop();a.game.halt();a.game.clearJob();a.game.s.sleep=null;
    this.all('note',{msg:a.name+'暂时离开了',kind:'info',icon:'friends'});
  }
  active(){return this.members.filter(a=>a.link);}
  broadcastView(){
    // Copy the ship, buildings and world once per broadcast. Visibility,
    // inventory, controls and individual events still belong to each member.
    return {shared:snapshot({...this.s,animals:undefined}),people:this.members.map(a=>a.profile()),changes:new Map()};
  }
  all(kind,data){for(const a of this.active())a.enqueue(kind,data);}
  ping(a,p,n){
    const s=this.s;
    a.speech={msg:phrases[n],until:s.time+5};
    this.signal={x:Math.round(p.x),y:Math.round(p.y),seat:a.seat,msg:phrases[n],until:s.time+32,name:a.name};
    this.all('note',{msg:a.name+' · '+phrases[n],kind:'pickup',icon:'flag'});
  }
  dump(){return {v:1,s:this.s,members:this.members.map(a=>({name:a.name,seat:a.seat,hash:a.hash,data:getPersonal(a.game.s)}))};}
  tick(dt,now=Date.now()){
    const online=this.active(),s=this.s;
    if(!online.length||!s.started||s.won&&!s.endless||online.every(a=>a.menu&&!a.game.s.down))return;
    s.time+=dt;
    const land=online.filter(a=>!a.game.mariner());
    const live=land.filter(a=>!a.game.s.down);
    const lead=(live.length?live:online).reduce((a,b)=>dist(a.game.s.player,this.world.fire)<dist(b.game.s.player,this.world.fire)?a:b);
    const primary=lead.game;
    for(const a of online){
      const g=a.game;
      if(g.s.down&&g.s.down.until<=s.time)a.respawn();
      if(a.until&&a.until<now)a.stop();
      g.tick(dt,a.drive);
    }
    const env=primary.weather();
    primary.campTick(dt,env);
    const focus=live.length&&!s.ritual?live[Math.floor(s.time/12)%live.length].game:primary;
    if(land.length)focus.wildlife(dt,focus.weather());
    if(s.ritual)primary.bellTick(dt,env);
    if(Math.floor(s.time)>Math.floor(s.time-dt)){
      const delta=env.season==='长夏'?1.55:env.season==='寒冬'?.7:1;
      for(const o of [this.world.chest,...s.structures])if(F.storage(o))I.decay(s.nodes[o.id].store,delta*(o.kind==='icebox'?.1:.5));
      for(const o of s.drops)if(I.decay(o.bag,delta))o.sprite='rot';
    }
    if(this.signal?.until<=s.time)this.signal=null;
    for(const a of online)if(a.speech?.until<=s.time)a.speech=null;
  }
}
module.exports={Room,F,cleanName,phrases};
