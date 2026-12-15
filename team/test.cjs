'use strict';
const assert=require('node:assert/strict');
const {Room,F}=require('./engine.cjs');
const {Inventory:I,dist,hour}=F;
let tests=0;
function test(name,fn){fn();console.log('ok',name);tests++;}
const wire=()=>({close(code){this.closed=code;}});
function party(n=4,mode='island'){
  const room=new Room('DEMO22',mode);
  const tickets=[];
  for(let i=0;i<n;i++)tickets.push(room.enter(wire(),'队员'+i));
  return {room,tickets,m:room.members,gs:room.members.map(a=>a.game)};
}
function near(g,o){
  const q=g.landing(o);assert(q&&dist(q,o)<=o.reach,'must be in range for '+o.kind);
  Object.assign(g.s.player,q);g.env=g.weather();
}
function step(room,t){
  for(let i=0;i<Math.round(t*20);i++)room.tick(.05);
}
function make(g,kind,opts={}){
  const r=F.recipes.find(a=>a.id===kind);
  for(const [k,n] of Object.entries(r.cost))if(g.qty(k)<n)I.add(g.s.bag,k,n-g.qty(k));
  const p=g.s.player;
  for(let off=0;off<411;off+=13){
    for(let k=0;k<48;k++){
      const q={x:p.x+off*Math.cos(k*F.tau/48),y:p.y+off*F.depth*Math.sin(k*F.tau/48),...opts};
      if(!g.placement(kind,q)&&g.build(kind,q))return g.s.structures.at(-1);
    }
  }
  assert.fail(kind+' cannot be built · '+g.reason(kind));
}
function cmd(m,op,body={}){m.command({op,...body},Date.now());}
function solve(room,zone){
  const players=room.members,post=room.world.outposts[zone],state=room.s.posts[zone];
  for(const a of players)near(a.game,post);
  let ii=0;
  const turn=step=>cmd(players[ii++%players.length],'tune',{key:zone,step});
  const before=JSON.stringify(state);
  turn(0);assert.equal(JSON.stringify(state),before,'locked puzzle');
  let actor=0;
  for(const [k,n] of Object.entries(F.posts[zone].cost)){
    const a=players[actor++%players.length];
    I.add(a.game.s.bag,k,n);cmd(a,'tune',{key:zone,step:'pay'});
  }
  const t=state.trial;
  if(zone==='prairie'){
    for(let i=0;i<3;i++)for(let j=0;j<3&&t.wheels[i];j++)turn(i);
  }else if(zone==='summit'){
    for(let i=0;i<10&&!state.lit;i++)turn(F.Trials.nextStar(t.stars));
  }else if(zone==='bloom'){
    for(const icon of new Set(t.tiles)){turn(t.tiles.indexOf(icon));turn(t.tiles.lastIndexOf(icon));}
  }else for(const n of [0,2,5,2,0,2])turn(n);
  assert(state.lit,zone+' must be lit');
}
test('seats, defaults, explicit avatars, room limit, off-site changes and session takeover',()=>{
  const {room:r,tickets,m}=party();
  assert.deepEqual(m.map(a=>a.game.s.look),[0,1,2,3]);
  assert.equal(r.active().length,4);assert.match(r.enter(wire(),'访客').error,/四个/);
  const old=m[2].link;
  const back=r.enter(wire(),'小满',tickets[2].token,true);
  assert.equal(old.closed,4002);assert.equal(back.member,m[2]);
  r.leave(m[2],old);assert(m[2].link);
  assert(r.enter(wire(),'陌生人','0'.repeat(32),true).error);
  cmd(m[2],'look',{look:3});assert.equal(m[2].game.s.look,3);
  near(m[2].game,r.world.outposts.prairie);cmd(m[2],'look',{look:0});assert.equal(m[2].game.s.look,3);
  assert(!JSON.stringify(r.dump()).includes(tickets[2].token));
  assert(!JSON.stringify(m[0].frame()).includes(m[0].hash));
  const fresh=new Room('DEMO33');
  assert.equal(fresh.enter(wire(),'雪星',null,false,2).member.game.s.look,2);
  assert.equal(fresh.enter(wire(),'<新队员>').member.name,'新队员');
});
test('one authoritative time and crop clock, recipe payment, wall ownership and pause',()=>{
  const {room:r,m,gs}=party();
  const a=gs[0],b=gs[1],c=gs[2],w=make(a,'well');
  near(a,w);a.collectSite(w);assert.equal(a.qty('water'),2);
  step(r,7);assert(Math.abs(r.s.time-7)<.001);assert(Math.abs(b.node(w).progress-7)<.001);
  for(const x of m)cmd(x,'menu',{open:true});
  step(r,4);assert(Math.abs(r.s.time-7)<.001);
  cmd(m[3],'menu',{open:false});step(r,23.1);assert.equal(b.node(w).stock,1);
  assert.equal(r.s.journal.filter(q=>q.msg.includes('白鹿在那里')).length,1);
  const floor=make(b,'floor');assert.equal(floor.owner,1);
  near(c,floor);cmd(m[2],'remove',{id:floor.id});assert(c.object(floor.id));
  const prev=c.qty('wood');cmd(m[2],'build',{key:'floor',point:{x:floor.x,y:floor.y}});
  assert.equal(c.qty('wood'),prev);assert.equal(r.s.structures.length,2);
  near(a,floor);cmd(m[0],'remove',{id:floor.id});assert(!c.object(floor.id));
});
test('simultaneous harvest, fresh-food transfer and shared chest are atomic',()=>{
  const {room:r,m,gs}=party(),[a,b]=gs;
  const o=a.world.objects.find(o=>o.kind==='drift'&&o.x===-31);
  near(a,o);near(b,o);
  cmd(m[0],'visit',{id:o.id});cmd(m[1],'visit',{id:o.id});step(r,1);
  assert.equal(a.qty('wood')+b.qty('wood'),7);assert(!b.live(o));
  I.add(a.s.bag,'fish',1,9.4);cmd(m[0],'give',{id:1,key:'fish'});
  assert.equal(b.s.bag.batches.fish[0].life,9.4);assert(!a.qty('fish'));
  const box=r.world.chest;
  near(a,box);near(b,box);
  cmd(m[1],'transfer',{id:box.id,key:'fish',inward:true});assert.equal(I.qty(a.node(box).store,'fish'),1);
  for(const x of m)cmd(x,'transfer',{id:box.id,key:'fish',inward:false});
  assert.equal(gs.reduce((q,g)=>q+g.qty('fish'),0),1);
  assert.equal(I.qty(b.node(box).store,'fish'),0);
  near(a,r.world.outposts.summit);cmd(m[0],'give',{id:1,key:'fish'});assert.equal(b.qty('fish'),0);
});
test('downed assist, interrupted rescue, first aid, grace period and fallback',()=>{
  const {room:r,m,gs}=party(2);const [a,b]=gs;
  r.s.started=true;a.hurt(200,'失温');assert(a.s.down&&!a.s.dead);
  cmd(m[1],'rescue',{id:0});assert.equal(b.s.job.kind,'revive');
  step(r,1);cmd(m[1],'stop');step(r,2);assert(a.s.down);
  I.add(b.s.bag,'kit');cmd(m[1],'action');step(r,2.5);
  assert.equal(a.s.down,null);assert.equal(b.qty('kit'),0);assert(a.s.hp>=88);
  a.hurt(200,'饥饿');assert(!a.s.down);
  step(r,9);near(a,r.world.outposts.prairie);a.hurt(200,'饥饿');
  cmd(m[0],'home');assert(a.s.down);
  step(r,6.2);cmd(m[0],'home');assert(!a.s.down&&dist(a.s.player,r.world.fire)<390);
  assert(a.s.drops.length&&a.s.drops.every(d=>dist(d,r.world.outposts.prairie)<320));
  step(r,13);a.hurt(200,'雾气');step(r,45.2);assert(!a.s.down&&a.s.hp>0);
});
test('four cooperative puzzles, contribution cost, shared gift limit and flight',()=>{
  const {room:r,m,gs}=party();const [a,b]=gs;
  for(const zone of Object.keys(F.posts)){
    solve(r,zone);
    const gift=F.posts[zone].gift;
    for(const x of m)cmd(x,'tune',{key:zone,step:'gift'});
    assert.equal(gs.reduce((q,g)=>q+g.qty(gift),0),2);
    const old=a.s.equip.lamp;cmd(m[0],'fly',{key:'home'});
    assert.equal(a.port(),'home');assert.equal(b.port(),zone);assert.equal(old-a.s.equip.lamp,a.postCount()===4?0:8);
  }
  assert.equal(b.postCount(),4);
  const raw=JSON.stringify(r.dump()),loaded=JSON.parse(raw);
  const restart=new Room(r.code,'island',loaded);
  assert.equal(restart.members[3].game.postCount(),4);
  assert.equal(restart.active().length,0);
});
test('six falling stars in a full party, shared depletion, team rewards and return',()=>{
  const {room:r,gs,m}=party();r.s.started=true;r.s.time=hour*10;step(r,.1);
  const night=r.s.starfall;assert.equal(night.total,6);
  while(night.stones.length){
    const o=night.stones[0];
    for(const x of m){near(x.game,o);cmd(x,'visit',{id:o.id});}
    const before=night.stones.length;step(r,1.8);assert.equal(night.stones.length,before-1);
  }
  assert.equal(gs.reduce((n,g)=>n+g.qty('shard'),0),12);
  for(const g of gs){assert.equal(g.qty('recall'),1);assert.equal(g.qty('starfruit'),2);}
  near(gs[1],r.world.outposts.summit);cmd(m[1],'use',{key:'recall'});
  assert.equal(gs[1].port(),'home');assert.equal(gs[1].qty('recall'),0);
  r.s.time=hour*22;step(r,.1);assert.equal(r.s.starfall,null);
});
test('all four players can survive three waves with shared outcomes',()=>{
  const {room:r,gs,m}=party();const a=gs[0],flag=make(a,'flag');
  for(const g of gs)near(g,flag);
  cmd(m[0],'defend',{id:flag.id});
  assert(r.s.siege);let waves=0,total=0;
  for(let i=0;i<1600&&r.s.siege;i++){
    step(r,.05);
    const foes=r.s.animals.filter(v=>v.raider&&!v.gone);
    if(foes.length&&foes.every(v=>dist(v,a.s.player)<440&&!(v.fear>r.s.time))){
      const actor=m[waves%4];total+=foes.length;
      cmd(actor,'pulse');waves++;
    }
  }
  assert.equal(waves,3);assert.equal(total,18);assert(!r.s.siege);
  for(const g of gs)assert.equal(g.qty('honor'),1);
  assert(!a.defend(flag),'cooldown');
});
test('persistent world resume, winter gear and no ticking while empty',()=>{
  const {room:r,m,tickets}=party(2,'winter');
  cmd(m[1],'drive',{seq:1,x:0,y:1});step(r,.25);cmd(m[1],'stop');make(m[1].game,'floor');
  for(const a of m)r.leave(a,a.link);
  const raw=JSON.stringify(r.dump());step(r,1);assert.equal(JSON.stringify(r.dump()),raw);
  const copy=new Room(r.code,'island',JSON.parse(raw)),a=copy.enter(wire(),'',tickets[1].token,true).member;
  assert(a.game.hard);assert.equal(a.seat,1);assert.equal(copy.s.seed,r.s.seed);assert.equal(copy.s.structures.length,1);
  assert.equal(a.game.s.player.y,m[1].game.s.player.y);assert.equal(a.game.qty('wood'),0);
  assert(a.frame().state);assert(a.frame().diff);
});
console.log(tests+' room simulation checks passed');
require('./room-store.test.cjs');
