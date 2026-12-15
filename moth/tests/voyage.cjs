'use strict';
// Headless gameplay, using the same Journey and Room implementation as the
// browser and WebSocket host. No timer sleeps or live rooms needed.
const assert=require('node:assert/strict');
const {F,Room}=require('../../team/engine.cjs');
const {Sea,Village,Journey,Inventory:I,dist,hour,day}=F;
let tests=0;
function test(name,fn){fn();console.log('ok',name);tests++;}
function fund(g,goods){for(const [k,n] of Object.entries(goods))if(g.qty(k)<n)I.add(g.s.bag,k,n-g.qty(k));}
function near(g,o){
  const p=g.landing(o);assert(p&&dist(p,o)<=o.reach,'no approach to '+o.kind);
  Object.assign(g.s.player,p);g.env=g.weather();
}
function build(g,id){
  fund(g,F.recipes.find(r=>r.id===id).cost);
  const p=g.s.player;
  for(let i=0;i<42;i++)for(let j=0;j<48;j++){
    const q={x:p.x+i*10*Math.cos(j*F.tau/48),y:p.y+i*10*F.depth*Math.sin(j*F.tau/48)};
    if(!g.placement(id,q)&&g.build(id,q))return g.s.structures.at(-1);
  }
  assert.fail('cannot build '+id+' '+g.reason(id));
}
function tick(g,n){for(let i=0;i<Math.ceil(n*20);i++)g.tick(.05);}
function until(g,ready,timeout=25){
  for(let t=0;t<timeout*20;t++){
    if(ready())return;
    g.tick(.05);
  }
  assert(ready(),'timed out: '+String(ready));
}
function launch(g){
  for(const {id,cost} of Sea.works){
    fund(g,cost);assert(g.seaOrder('work',id));
  }
  assert(g.seaOrder('board'));
}
function route(g,id){
  const sea=g.s.sea;
  assert(g.seaOrder('route',id));
  until(g,()=>!sea.ship.goal);
  assert.equal(g.closestPort()?.id,id);
}
function pick(g,id){
  const a=g.mariner();
  assert(Sea.shoreNodes(g.s.sea,a.area).some(n=>n.id===id),id+' missing');
  assert(g.seaOrder('go',id,0,0));
  until(g,()=>!a.goal,5);
}
function duel(g,id){
  const s=g.s,sea=s.sea,b=sea.battle;
  assert.equal(b.id,id);assert.equal(b.max,Sea.enemies[id].hp+Math.min(2,sea.round));
  const hp=s.hp;
  for(let remaining=b.max;remaining>0;remaining--){
    const turn=b.turn;
    g.seaOrder('pulse');assert.equal(b.hp,remaining,'cannot counter early');
    if(id==='ice'){
      const p=b.marks[0];g.seaOrder('go','',p.x,p.y);
    }else if(id==='wood'){
      g.seaOrder('go','',turn%2?205:-205,92);
    }else{
      const p=Sea.mapOf(g).pts.find(q=>q.id==='deep');
      // The alternate telegraph adds a second circle horizontally.
      g.seaOrder('go','',p.x,p.y+(turn%2?235:-235));
    }
    until(g,()=>b.turn!==turn,6);
    assert(b.light>s.time);
    assert.equal(s.hp,hp,'the marked attack should have missed');
    g.seaOrder('pulse');assert.equal(b.hp,remaining-1);
    if(b.hp){g.seaOrder('pulse');assert.equal(b.hp,remaining-1,'only one hit per window');}
    if(id==='deep'&&sea.ship.hp<95)g.seaOrder('fix');
  }
  assert.equal(sea.battle,null);
}
test('winter boat: fractional contributions, wrong step, chest rope, port and ship-only actions',()=>{
  const g=new Journey(21,null,()=>{},'winter'),s=g.s;
  g.seaOrder('board');assert(!g.mariner());
  g.seaOrder('work','hull');assert.equal(g.qty('wood'),1);
  g.seaOrder('work','dock');assert.deepEqual(s.sea.paid,{wood:1});
  assert.equal(g.qty('wood'),0);assert.equal(s.sea.stage,0);
  fund(g,{wood:3});g.seaOrder('work','dock');assert.equal(s.sea.stage,1);
  assert.equal(s.peril.next,day*1.25);
  g.seaOrder('work','hull');g.seaOrder('work','sloop');assert.deepEqual(s.sea.paid,{fiber:1});
  near(g,g.world.chest);g.transfer(g.world.chest,'rope',false);
  assert(g.seaOrder('work','sloop'));assert.equal(s.sea.stage,3);
  Object.assign(s.player,F.Island.landmarks.prairie);g.seaOrder('board');assert(!g.mariner());
  near(g,g.world.boat);assert(g.seaOrder('board'));assert.match(g.reason('rope'),/回港/);
  const before={...s.player};fund(g,{recall:1});g.use('recall');assert.deepEqual(s.player,before);
  assert(!g.changeLook(2));assert.equal(g.qty('recall'),1);
  g.seaOrder('go','',Infinity,0);assert.equal(s.sea.ship.goal,null);
  g.seaOrder('go','',65000,-65000);assert.deepEqual(s.sea.ship.goal,{x:2870,y:-1120});
  g.seaOrder('stop');assert.equal(s.sea.ship.goal,null);
});
test('complete sailing route: three seals, three guardians, full cargo settlement and next archipelago',()=>{
  const g=new Journey(272),s=g.s,sea=s.sea;
  launch(g);
  const first=Sea.mapOf(g);
  route(g,'deep');g.seaOrder('act','deep');assert.equal(sea.battle,null);
  route(g,'reef');g.seaOrder('act','reef');
  pick(g,'reef2');assert(!sea.seals.reef);
  pick(g,'reef0');pick(g,'reef1');pick(g,'reef2');assert(sea.seals.reef);
  assert.equal(sea.cargo.pearl,1);assert.equal(sea.cargo.fish,2);
  pick(g,'exit');
  for(const id of ['wood','ice']){
    route(g,id);g.seaOrder('act',id);pick(g,id+'2');
    duel(g,id);assert(sea.seals[id]);
    pick(g,'exit');
  }
  assert.equal(Sea.countSeals(sea),3);assert.equal(Sea.maxHull(sea),125);
  route(g,'deep');g.seaOrder('act','deep');
  duel(g,'deep');assert(sea.done);assert.equal(sea.wins,1);assert.equal(sea.cargo.abyss,1);
  assert.equal(Sea.maxHull(sea),140);
  route(g,'port');g.seaOrder('act','port');
  assert(!g.mariner());assert(!sea.last.lost);
  const chest=g.node(g.world.chest).store;
  for(const [k,n] of Object.entries(sea.last.goods))assert.equal(I.qty(chest,k),n,k);
  assert.equal(I.qty(chest,'pearl'),7);assert.equal(I.qty(chest,'abyss'),1);
  assert(g.seaOrder('reroll'));assert.equal(sea.round,1);
  assert.notDeepEqual(Sea.mapOf(g),first);assert.deepEqual(sea.loot,{});assert.equal(Sea.countSeals(sea),0);
  assert.equal(sea.ship.hp,115);assert(!sea.done);assert.equal(sea.wins,1);
});
test('standing still does not unlock a counter; shields, repair and shared escape work',()=>{
  const g=new Journey(352);launch(g);
  const s=g.s,sea=s.sea;
  route(g,'wood');g.seaOrder('act','wood');pick(g,'wood2');
  const b=sea.battle;
  const hp=s.hp;tick(g,4.6);assert.equal(s.hp,hp-16);assert.equal(b.light,0);
  g.seaOrder('pulse');assert.equal(b.hp,b.max);
  g.mariner().shield=s.time+5;tick(g,4.6);assert.equal(s.hp,hp-16);assert(b.light>s.time);
  g.seaOrder('pulse');assert.equal(b.hp,b.max-1);
  pick(g,'exit');assert(!sea.battle);
  sea.seals={reef:true,wood:true,ice:true};route(g,'deep');g.seaOrder('act','deep');
  const hull=sea.ship.hp;tick(g,4.6);assert.equal(sea.ship.hp,hull-24);assert.equal(sea.battle.light,0);
  assert(g.seaOrder('fix'));assert.equal(sea.ship.hp,Math.min(hull+10,Sea.maxHull(sea)));
});
test('optional island encounters rotate and cannot pay twice',()=>{
  const g=new Journey(601);launch(g);
  const s=g.s,sea=s.sea,finds=sea.finds;
  assert.equal(new Set(Object.values(finds).map(q=>q.art)).size,3);
  for(const [id,find] of Object.entries(finds)){
    route(g,id);g.seaOrder('act',id);
    const spare=sea.ship.spares;const fruit=g.qty('berry');s.hp=50;
    pick(g,find.id);
    assert(sea.loot[find.id]);assert(!Sea.shoreNodes(sea,id).some(v=>v.id===find.id));
    if(find.art==='fox')assert.equal(g.qty('berry'),fruit-1);
    if(find.art==='well')assert.equal(s.hp,76);
    if(find.art==='openCrate')assert.equal(sea.ship.spares,spare+2);
    const cargo={...sea.cargo};g.seaOrder('act',find.id);assert.deepEqual(sea.cargo,cargo);
    pick(g,'exit');
  }
});
test('low-tide wreck requires capstan, stashes only rescued treasure and evicts at high tide',()=>{
  const g=new Journey(89),s=g.s,sea=s.sea;
  launch(g);
  assert.deepEqual(Sea.tide(s),{low:true,seconds:23});
  route(g,'wreck');assert(g.seaOrder('act','wreck'));
  pick(g,'wreck1');assert(!sea.loot.wreck1);
  pick(g,'wreck0');pick(g,'wreck1');assert.equal(g.mariner().pouch.pearl,2);
  assert(!sea.cargo.pearl);pick(g,'exit');assert.equal(sea.cargo.pearl,2);
  g.seaOrder('act','wreck');pick(g,'wreck2');assert.equal(g.mariner().pouch.pearl,3);
  until(g,()=>!Sea.tide(s).low);
  assert.equal(g.mariner().area,'sea');assert.deepEqual(g.mariner().pouch,{});
  assert.equal(sea.cargo.pearl,2);g.seaOrder('act','wreck');assert.equal(g.mariner().area,'sea');
  for(const h of [1,4.9,5,10.99,11,16.99,17,22.99,23]){
    s.time=(h+16)*hour;
    assert.equal(Sea.tide(s).low,g.weather().low);
    assert(Sea.tide(s).seconds>=1&&Sea.tide(s).seconds<=45);
  }
});
test('ship damage, repair cooldown, beacon, sinking and overflow parcels are bounded',()=>{
  const g=new Journey(430),s=g.s,sea=s.sea;
  launch(g);const b=sea.ship;
  b.hp=11;g.seaOrder('fix');g.seaOrder('fix');assert.equal(b.hp,45);assert.equal(b.spares,2);
  tick(g,3.25);g.seaOrder('fix');assert.equal(b.hp,79);assert.equal(b.spares,1);
  sea.seals.reef=true;sea.cargo.pearl=3;b.hp=0;tick(g,.1);
  assert(sea.last.lost);assert(!g.mariner());assert(sea.seals.reef);assert.deepEqual(sea.cargo,{});
  fund(g,{wood:2});g.seaOrder('light');assert.equal(g.qty('wood'),1);assert(sea.beacon>s.time);
  assert(g.seaOrder('board'));const chest=g.node(g.world.chest).store;
  I.add(chest,'wood',I.room(chest,'wood',F.volume(g.world.chest)));
  sea.cargo.sap=9;g.seaOrder('act','port');
  const extras=s.drops.reduce((n,a)=>n+I.qty(a.bag,'sap'),0);
  assert.equal(I.qty(chest,'sap')+extras,9);assert(extras>0);
});
test('seeded charts reproduce exactly, leave clear approaches and cycle all four hazards',()=>{
  const first=Sea.chart(29);
  for(let seed=30;seed<110;seed++){
    const chart=Sea.chart(seed);
    assert.equal(chart.pts.length,6);assert.equal(chart.rocks.length,14);
    for(const rock of chart.rocks)assert(!chart.pts.some(q=>dist(rock,q)<320));
    const disasters=Array.from({length:4},(_,count)=>Village.forecast({seed,peril:{count}}));
    assert.equal(new Set(disasters).size,4);
  }
  assert.deepEqual(Sea.chart(29),first);
});
test('each character learns a distinct active and exactly one permanent path and recipe per look',()=>{
  const g=new Journey(114),s=g.s;
  for(let k=0;k<4;k++){
    assert(g.changeLook(k));const {recipe}=Village.roles[k];
    const spec=F.recipes.find(r=>r.id===recipe);
    fund(g,spec.cost);g.gainSkill(3);
    assert.match(g.reason(recipe),/专长/);assert(!g.villageOrder('talent'));
    g.gainSkill(1);s.hp=30;s.heat=50;s.spirit=27;
    assert(g.villageOrder('talent'));assert(!g.villageOrder('talent'));
    assert.equal(s.skillAt,s.time+42);
    assert([s.heat===82,s.hp===50,s.spirit===51,s.tailwind===s.time+14][k]);
    assert(!g.villageOrder('path','0'));g.gainSkill(6);
    assert(g.villageOrder('path',String(k%2)));assert(!g.villageOrder('path',String(1-k%2)));
    assert(g.craft(recipe));assert.equal(g.qty(recipe),1);
    s.time+=43;
  }
  const next=new Journey(s.seed,JSON.parse(JSON.stringify(s)));
  assert.deepEqual(next.s.skills.map(q=>q.path),[0,1,0,1]);
  assert.match(next.reason('lanternbrew'),/守灯人/);
  next.s.equip.lamp=3;next.use('lanternbrew');assert.equal(next.s.equip.lamp,100);
});
test('six port buildings use real placement, storage, double meals, crops, settlement perks and recovery',()=>{
  const g=new Journey(831),s=g.s;
  for(const {id,cost} of Sea.works){fund(g,cost);assert(g.seaOrder('work',id));}
  assert.equal(Village.level(s),0);
  const kitchen=build(g,'kitchen');near(g,kitchen);
  assert.equal(Village.level(s),1);assert.equal(g.station('pot'),kitchen);
  fund(g,{fish:1,salt:1,water:1});assert(g.craft('chowder'));assert.equal(g.qty('chowder'),2);
  const bench=build(g,'bench');near(g,bench);
  const depot=build(g,'depot');near(g,depot);assert.equal(F.volume(depot),180);
  g.transfer(depot,'chowder',true,true);assert.equal(g.qty('chowder'),0);
  assert.equal(I.qty(g.node(depot).store,'chowder'),2);assert(!g.dismantle(depot));
  const greenhouse=build(g,'conservatory');near(g,greenhouse);assert.equal(Village.level(s),2);
  fund(g,{water:1,seed:1});assert(g.villageOrder('grow',String(greenhouse.id)));
  assert(!g.villageOrder('grow',String(greenhouse.id)));
  const n=g.qty('carrot');s.time+=81;g.interact(greenhouse);assert.equal(g.qty('carrot'),n+3);
  const stable=build(g,'paddock');near(g,stable);
  const tower=build(g,'lighthouse');near(g,tower);
  assert.equal(Village.level(s),3);
  fund(g,{wood:1});g.seaOrder('light');assert.equal(s.sea.beacon,s.time+210);
  assert(g.seaOrder('board'));assert.equal(s.sea.ship.spares,5);g.seaOrder('act','port');
  const gate=build(g,'archway');near(g,gate);s.hp=55;s.food=55;
  g.metabolism(1,g.weather());assert(s.hp>55);
});
test('pet ownership, breeding limit, foraging, warning and safe removal of a loaded pack animal',()=>{
  const g=new Journey(97),s=g.s;
  assert(!g.villageOrder('adopt','fox'));const o=build(g,'paddock');near(g,o);
  for(let i=0;i<5;i++){fund(g,{berry:2});assert(g.villageOrder('adopt','fox'));}
  fund(g,{berry:2,fiber:2});assert(g.villageOrder('breed','fox'));
  fund(g,{berry:2});assert(!g.villageOrder('adopt','fox'),'reserve the last place for the baby');
  assert(!g.dismantle(o));assert(g.villageOrder('follow','fox'));
  s.time+=60;const mass=I.mass(s.bag);g.companionStep();assert(I.mass(s.bag)>mass);
  g.villageStep(.05);assert.equal(s.pasture.counts.fox,5);
  s.time+=12;g.villageStep(.05);assert.equal(s.pasture.counts.fox,6);assert.equal(s.pasture.brood,null);
  fund(g,Village.pets.hound.cost);assert(g.villageOrder('adopt','hound'));
  assert(g.villageOrder('follow','hound'));s.animals.push({kind:'boar',x:o.x,y:o.y});
  g.companionStep();assert.equal(s.petAt,s.time+14);
  fund(g,Village.pets.yak.cost);assert(g.villageOrder('adopt','yak'));assert(g.villageOrder('follow','yak'));
  assert.equal(g.capacity,54);I.add(s.bag,'wood',I.room(s.bag,'wood',54));
  assert(!g.villageOrder('leavepet'));assert(!g.villageOrder('follow','fox'));
  assert.equal(s.pet,'yak');I.move(s.bag,null,'wood',g.qty('wood'));assert(g.villageOrder('leavepet'));
  assert.equal(g.capacity,30);
});
test('weather warns before landfall, changes survival and crops, and respects shelter and wardens',()=>{
  const g=new Journey(391),s=g.s,e=s.peril;
  assert(e.next>=3*day);const hazard=Village.forecast(s);s.time=e.next-25;g.villageStep(.05);
  assert(e.warned);assert.equal(e.key,'');s.time+=25;s.siege={};g.villageStep(.05);assert(!e.key);
  s.siege=null;g.villageStep(.05);assert.equal(e.key,hazard);
  s.time+=44;g.villageStep(.05);assert.equal(e.key,'');assert.equal(e.count,1);
  e.ends=s.time+44;e.key='eclipse';assert.equal(g.weather().night,1);
  e.key='tempest';assert.equal(g.weather().rain,1);
  near(g,g.world.tent);e.bolt=s.time;const hp=s.heat;g.villageStep(.05);assert.equal(s.heat,hp);
  Object.assign(s.player,{x:0,y:0});g.env=g.weather();e.bolt=s.time;g.villageStep(.05);assert.equal(s.heat,hp-7);
  e.key='flood';const edge=g.world.objects.find(o=>F.Island.bank(o.x,o.y)<300);
  assert(edge);Object.assign(s.player,{x:edge.x,y:edge.y});assert(g.weather().tidal);
  s.structures.push({kind:'floor',x:edge.x,y:edge.y});assert(!g.weather().tidal);
  s.structures.pop();Object.assign(s.player,{x:0,y:0});g.env=g.weather();
  near(g,build(g,'bench'));
  const bed=build(g,'bed');near(g,bed);e.key='beetle';e.ends=s.time+100;
  g.campTick(1,g.weather());assert.equal(g.node(bed).crop,0);
  s.pet='hound';g.campTick(1,g.weather());assert(g.node(bed).crop>0);
});
test('server shares a single ship and combat clock; offline crew cannot trap the camp',()=>{
  const room=new Room('PORT22'),enter=name=>room.enter({close(){}},name).member;
  const [a,b,c,d]=['陆','风','雪','雨'].map(enter);
  const act=(member,key,arg='')=>member.command({op:'sea',key,arg},Date.now());
  const tick=()=>room.tick(.05);
  const s=room.s,sea=s.sea;
  act(a,'work','dock');act(b,'work','hull');act(c,'work','hull');
  assert.equal(c.game.qty('wood'),2,'stale stage does not consume wood');
  near(c.game,room.world.chest);c.game.transfer(room.world.chest,'rope',false);
  act(c,'work','sloop');act(a,'board');act(b,'board');act(c,'board');
  assert.equal(Sea.activeCrew(a.game).length,3);
  assert.match(d.game.readyReason(),/远航/);
  b.game.s.hp=30;d.game.s.hp=30;b.game.gainSkill(5);b.game.villageOrder('talent');
  assert.equal(b.game.s.hp,50);assert.equal(d.game.s.hp,30);
  const berries=d.game.qty('berry');d.give(a,'berry');assert.equal(d.game.qty('berry'),berries);
  b.give(a,'berry');assert.equal(b.game.qty('berry'),2);
  act(b,'route','ice');assert.equal(sea.ship.goal,null,'only captain can navigate');
  act(a,'route','ice');assert.equal(sea.ship.goal.id,'ice');
  tick();assert.equal(s.time,.05);assert(sea.ship.x>0&&sea.ship.x<5);
  room.leave(a,a.link);tick();assert.equal(sea.ship.helm,1);assert.equal(sea.ship.goal,null);
  act(c,'helm');assert.equal(sea.ship.helm,2);
  const wood=Sea.mapOf(b.game).pts.find(q=>q.id==='wood');
  Object.assign(sea.ship,{x:wood.x,y:wood.y});act(b,'act','wood');
  act(c,'route','reef');assert.equal(sea.ship.goal,null,'wait for a friend ashore');
  room.leave(b,b.link);tick();assert.equal(sea.crew[1].area,'sea');
  act(c,'route','reef');assert.equal(sea.ship.goal.id,'reef');
  room.leave(c,c.link);tick();assert.doesNotMatch(d.game.readyReason(),/远航/);
  assert.equal(enter('雨'),d);
});
test('ship broadcasts share world data without leaking bags, even after one socket skips a frame',()=>{
  const room=new Room('PORT23'),states=new Map();
  const members=['海','星','鱼','风'].map(name=>room.enter({close(){}},name).member);
  room.s.sea.stage=3;
  const copy=value=>JSON.parse(JSON.stringify(value));
  const check=(m,batch)=>{
    const frame=copy(m.frame(batch)),s=m.game.s;
    if(frame.state)states.set(m,frame.state);
    else for(const [keys,value] of frame.diff){
      const parent=keys.slice(0,-1).reduce((obj,key)=>obj[key],states.get(m));
      if(value===undefined)delete parent[keys.at(-1)];
      else parent[keys.at(-1)]=value;
    }
    const animals=s.animals.filter(a=>dist(s.player,a)<1910||a.kind==='stag');
    const expected=JSON.parse(JSON.stringify({...s,animals},(_,v)=>Number.isFinite(v)?Math.round(v*100)/100:v));
    assert.deepEqual(states.get(m),expected);
    assert.equal(frame.people.length,4);
    assert(!JSON.stringify(frame).includes(m.hash));
  };
  for(const [i,m] of members.entries()){
    I.add(m.game.s.bag,'sap',i+1);
    if(i<3)m.game.seaOrder('board');
    else Object.assign(m.game.s.player,{x:2100,y:-900});
    check(m);
  }
  members[0].game.seaOrder('route','wood');
  for(let n=0;n<8;n++){
    room.tick(.05);
    if(n===3)members[1].give(members[2],'sap');
    if(n===4)room.s.sea.cargo.pearl=3;
    if(n===5)delete room.s.sea.cargo.pearl;
    const batch=room.broadcastView();
    for(const [i,m] of members.entries())if(i!==1||n<3||n>=6)check(m,batch);
    if(n===2)assert.equal(batch.changes.size,1);
    if(n===6)assert.equal(batch.changes.size,2);
  }
  assert.equal(states.get(members[1]).bag.counts.sap,1);
  assert.equal(states.get(members[2]).bag.counts.sap,4);
});
console.log(tests+' maritime checks passed');
