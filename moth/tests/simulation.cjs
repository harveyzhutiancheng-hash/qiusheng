'use strict';
// Run with node moth/tests/simulation.cjs. No browser or external modules.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
for (const name of 'core island path catalog inventory journey actions camp wildlife bell secrets trials frontier starfall maritime village'.split(' ')) {
  const file = path.join(__dirname, '..', 'js', name + '.js');
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
}
const { Inventory: I, Island, Journey, dist, day, hour } = Fog;
let passed=0;
function test(name,fn) {
  fn();passed++;
  console.log('ok',name);
}
function tick(g,seconds,drive){
  for(let i=0;i<Math.ceil(seconds*30);i++)g.tick(1/30,drive);
}
function invariants(g){
  const s=g.s;
  assert(!g.blocked(s.player.x,s.player.y),'player is in a blocked cell');
  assert(I.mass(s.bag)<=g.capacity+.00001);
  for(const prop of ['hp','food','heat','spirit','wet'])assert(s[prop]>=0&&s[prop]<=100,prop);
  for(const [key,n] of Object.entries(s.bag.counts)){
    assert(Number.isInteger(n)&&n>0,key);
    if(Fog.items[key].life){
      assert.equal(s.bag.batches[key].reduce((v,o)=>v+o.n,0),n);
      assert(s.bag.batches[key].every(o=>o.life>0));
    }
  }
}
function closest(g,kind){
  const p=g.s.player;
  return g.world.objects.filter(o=>o.kind===kind&&g.live(o)).sort((a,b)=>dist(p,a)-dist(p,b))[0];
}
function arrive(g,o,interact=true){
  const s=g.s;
  if(typeof o==='string')o=closest(g,o);
  assert(o,'object exists');
  g.go(o,interact?o:null);
  for(let guard=0;g.route.length&&guard<2400;guard++){
    g.tick(1/30);assert(!g.blocked(s.player.x,s.player.y));
  }
  assert.equal(g.route.length,0);
  assert(!s.dead,s.dead);
  assert(dist(o,s.player)<(interact?o.reach+1:27),'unreachable '+(o.kind||o.name));
  invariants(g);
  return o;
}
function collect(g,o){
  o=arrive(g,o);
  if(g.s.job?.kind==='fish'){tick(g,1.08);g.action();}
  if(g.s.job)tick(g,g.s.job.left+.04);
  if(Fog.harvest[o.kind])assert(!g.live(o),'did not gather '+o.kind);
  return o;
}
function make(g,id){
  assert.equal(g.reason(id),'',id);
  assert(g.craft(id),id);
  invariants(g);
}
function build(g,id){
  const p=g.s.player;
  make(g,id);
  for(let r=150;r<432;r+=24)for(let v=0;v<6.28;v+=.38){
    const pos={x:p.x+r*Math.cos(v),y:p.y+r*.78*Math.sin(v)};
    if(!g.placement(id,pos)){
      assert(g.build(id,pos));return g.s.structures.at(-1);
    }
  }
  throw new Error('no possible placement '+id);
}

test('idle start, first action and interrupted harvest',()=>{
  const g=new Journey(13957),s=g.s;
  tick(g,90);assert.equal(s.time,0);assert.equal(s.hp,100);
  assert.equal(g.nearest(),g.world.fire);g.action();
  assert.equal(s.nodes[1].fuel,102);assert.equal(g.qty('wood'),1);
  const o=arrive(g,'drift');
  assert(s.job);
  tick(g,.2,{x:1,y:0});
  assert(!s.job&&g.live(o));assert.equal(g.qty('wood'),1);
  collect(g,o);assert.equal(g.qty('wood'),4);
  assert.notEqual(o.id,closest(g,'drift').id);
});
test('walking, route following and sprinting share the same ground speed and terrain rules',()=>{
  const g=new Journey(13957),s=g.s,p=s.player;
  const right={x:1,y:0},speed=g.walkSpeed(right);
  assert.equal(speed,216);
  const reset=()=>{g.halt();Object.assign(p,{x:0,y:0,travel:0});};
  g.move(.5,right);assert(Math.abs(p.x-speed/2)<.01);
  reset();g.move(.5,{x:.5,y:0});assert(Math.abs(p.x-speed/4)<.01);
  reset();g.move(.5,{...right,sprint:true});assert(Math.abs(p.x-1.4*speed/2)<.01);
  reset();g.go({x:410,y:0});g.move(.5,{x:0,y:0});assert(Math.abs(p.x-speed/2)<.01);
  reset();g.move(.3,{x:-1,y:1});assert(Math.abs(p.travel-.3*speed)<.01);
  const bog=g.world.objects.find(o=>o.kind==='bog'&&Island.biome(o.x,o.y)==='fen');
  reset();Object.assign(p,{x:bog.x,y:bog.y});
  g.env=g.weather();assert(g.env.mud);assert.equal(g.walkSpeed(right),speed*.6);
  // Sprint straight at the unbridged river. Stop on the bank, with no
  // walking animation or extra sprint cost after hitting the water.
  reset();g.env=g.weather();
  g.move(3,{...right,sprint:true});
  const x=p.x,food=s.food;
  assert(x>500&&x<Island.river(0)&&!g.blocked(x,p.y));
  g.move(.1,{...right,sprint:true});
  assert(!p.walking);assert.equal(p.x,x);assert.equal(s.food,food);
});
test('a held direction steers around solid trunks, including centred hits at different tick rates',()=>{
  const g=new Journey(13957),p=g.s.player;
  const pine=g.world.objects.find(o=>o.kind==='pine'&&o.x===-768&&o.y===-51);
  assert(g.blocked(pine.x,pine.y));assert(!g.blocked(pine.x+pine.rx*.8,pine.y));
  Object.assign(p,{x:pine.x-117,y:pine.y});
  for(let i=0;i<45;i++){
    g.move(1/30,{x:1,y:0});
    assert(p.walking&&!g.blocked(p.x,p.y));
  }
  assert(p.x>pine.x+130);
  // The server rounds to hundredths. The predicted copy can start on
  // either side of the same centreline by a small fraction of a pixel.
  const spruce=g.world.objects.find(o=>o.kind==='spruce'&&o.x===476&&o.y===157);
  let landing;
  for(const [rate,error] of [[20,0],[30,-.001],[60,.001],[120,-.001]]){
    Object.assign(p,{x:spruce.x+error,y:283});
    for(let i=0;i<rate*1.5;i++){
      g.move(1/rate,{x:0,y:-1});
      assert(p.walking&&!g.blocked(p.x,p.y));
    }
    assert(p.y<60);
    if(landing)assert(dist(p,landing)<2,'prediction disagreed with the server at '+rate+' Hz');
    else landing={...p};
  }
});
test('wood, bedding and food survive JSON roundtrip, including the next random roll',()=>{
  const g=new Journey(8722),s=g.s;
  collect(g,'root');collect(g,'grass');tick(g,5);
  const copy=JSON.parse(JSON.stringify(s));
  const saved=new Journey(s.seed,copy);
  assert.deepEqual(g.world.objects,saved.world.objects);
  assert.deepEqual(s.bag,saved.s.bag);
  assert.deepEqual(s.nodes,saved.s.nodes);
  assert.equal(g.random(),saved.random());
  tick(g,5);tick(saved,5);assert.equal(s.time,copy.time);
  assert.deepEqual(s.animals,copy.animals);invariants(saved);
});
test('dated food batches never borrow freshness from later harvests',()=>{
  const a=I.create(),b=I.create();
  I.add(a,'berry',3,5);I.add(a,'berry',4,120);
  I.move(a,b,'berry',4);assert.equal(I.qty(a,'berry'),3);
  assert.equal(I.decay(b,7),3);assert.equal(I.qty(b,'berry'),1);
  assert.equal(I.qty(b,'rot'),3);assert.equal(b.batches.berry[0].life,113);
  assert.equal(I.pay(a,{berry:3,wood:1}),false);assert.equal(I.qty(a,'berry'),3);
  assert(!I.move(a,null,'berry',0));assert(!I.move(a,null,'berry',4));
});
test('weight overflow is recoverable and containers preserve food',()=>{
  const g=new Journey(3),s=g.s,o=g.world.chest;
  arrive(g,o);const b=s.nodes[o.id].store,before=s.bag.batches.berry[0].life;
  g.transfer(o,'berry',true,true);g.ageFood(12);
  assert.equal(b.batches.berry[0].life,before-6);
  g.transfer(o,'berry',false,true);assert.equal(g.qty('berry'),3);
  g.add('wood',30);assert.equal(s.drops.length,1);invariants(g);
  const amount=I.qty(s.drops[0].bag,'wood');
  g.transfer(o,'wood',true,true);g.recover(s.drops[0]);
  assert.equal(g.qty('wood'),amount);assert(!s.drops.length);
  g.add('chime',1);g.transfer(o,'chime',true,true);g.drop('chime',1);
  assert.equal(g.qty('chime'),1);
});
test('failed fishing can be retried without consuming the net',()=>{
  const g=new Journey(119);
  g.s.equip.net=2;
  const o=arrive(g,'shoal');g.action();
  assert(!g.s.job);assert.equal(g.qty('fish'),0);assert.equal(g.s.equip.net,2);
  collect(g,o);assert.equal(g.qty('fish'),2);assert.equal(g.s.equip.net,1);
  assert(!g.live(o));g.s.time+=day;assert(g.live(o));
});
test('workbench, travel equipment, cooking, planting, drying, storage and dismantling',()=>{
  const g=new Journey(13957),s=g.s;
  assert(g.reason('coat'));g.add('wood',6);g.add('rope',3);g.add('stone',6);
  const bench=build(g,'bench');
  assert(g.station('bench'));assert(g.placement('bench',bench));
  g.add('fiber',6);g.add('flower',2);make(g,'coat');
  assert(s.equip.coat);assert(g.reason('coat'));
  g.add('wood',3);g.add('rope',1);
  const pot=build(g,'pot');arrive(g,pot);
  g.add('carrot',1);g.add('mushroom',1);make(g,'soup');
  g.use('soup');assert.equal(s.food,100);
  arrive(g,bench);g.add('seed',1);g.add('rot',2);
  const bed=build(g,'bed');
  assert.equal(g.node(bed).crop,0);arrive(g,bed);assert(g.cultivate(bed,'rot'));assert(g.node(bed).crop>=56);
  g.campTick(60,{rain:.8,wind:.5,snow:false,season:'春汛'});
  g.interact(bed);assert.equal(g.qty('carrot'),4);
  g.interact(bed);assert(g.cultivate(bed,'carrot'));assert.equal(g.node(bed).crop,0);
  g.add('rope',2);g.add('wood',4);
  const rack=build(g,'rack');g.add('fish',2);arrive(g,rack);
  assert.equal(g.node(rack).dry.length,2);
  const left=g.node(rack).dry[0];g.campTick(30,{rain:1,wind:1});
  assert.equal(g.node(rack).dry[0],left);assert(!g.dismantle(rack));
  g.campTick(72,{rain:0,wind:0});g.interact(rack);g.interact(rack);
  assert.equal(g.qty('dried'),2);assert(g.dismantle(rack));
  invariants(g);
});
test('sleep is time-limited, costs food and can be interrupted by dying embers',()=>{
  const g=new Journey(236);arrive(g,g.world.tent);
  const food=g.s.food,t=g.s.time;assert(g.sleep(3));tick(g,1.33);
  assert(!g.s.sleep);assert(Math.abs(g.s.time-t-3*hour)<.1);
  assert(Math.abs(g.s.food-food+12)<.1);
  assert(!g.sleep(3));g.s.lastRest=0;g.node(g.world.fire).fuel=22.51;
  assert(g.sleep(3));tick(g,1.33);
  assert(!g.s.sleep);assert.equal(g.node(g.world.fire).fuel,0);
});
test('seasons, tide, bogs, cold and lamp charms have distinct effects',()=>{
  const g=new Journey(17),s=g.s;
  assert.deepEqual([1,4,8,11,13].map(d=>g.season(d)),['深秋','寒冬','春汛','长夏','深秋']);
  const a=closest(g,'saltpan');
  g.s.player.x=a.x;g.s.player.y=a.y;
  assert(g.live(a));s.time=4*hour;g.env=g.weather();
  assert(!g.live(a));assert(g.env.tidal);
  g.metabolism(1,g.env);assert(s.wet>0);s.wet=0;
  s.charm='shell';g.metabolism(1,g.env);assert.equal(s.wet,0);
  const mud=g.world.objects.find(a=>a.kind==='bog');
  s.player.x=mud.x;s.player.y=mud.y;assert(g.weather().mud);
  s.charm='damselfly';assert.equal(g.costOfPulse,8);g.burst();assert.equal(s.equip.lamp,44);
  s.time=day*3;g.env=g.weather();assert.equal(g.env.season,'寒冬');
  const was=s.heat;g.metabolism(4,g.env);assert(s.heat<was);
});
test('bees, keepsake costs, returning to fire, companion and moth blessings',()=>{
  const g=new Journey(731),s=g.s;
  const fox=s.animals.find(o=>o.kind==='fox');
  arrive(g,fox);assert.equal(fox.guards,3);assert.equal(g.qty('berry'),1);
  const h=arrive(g,'hive');assert(!s.job);
  g.interact(h,true);tick(g,1.6);assert.equal(g.qty('honey'),2);assert.equal(s.hp,88);
  const crate=g.world.keepsakes.emberwing;
  arrive(g,crate);assert(!g.unlock(crate));g.add('resin',2);assert(g.unlock(crate));
  assert(!g.unlock(crate));assert.equal(s.charm,'emberwing');
  s.kept.shell=true;assert(!g.wearCharm('shell'));
  arrive(g,g.world.fire);assert(g.wearCharm('shell'));
  s.time=100;g.env=g.weather();
  const mushroom=closest(g,'glowcap');
  const p=g.pathTo(mushroom,95).at(-1);Object.assign(s.player,p,{walking:false});
  const fuel=s.equip.lamp;g.moths(3.2,g.weather());assert.equal(s.equip.lamp,fuel+26);
  g.moths(3.2,g.weather());assert.equal(s.equip.lamp,fuel+26);
});
test('timing and material gates never consume an unsuccessful offering',()=>{
  const g=new Journey(277),s=g.s;
  arrive(g,g.world.arch);g.add('crystal',3);g.add('glimmer',2);g.light();
  assert(!g.offer(g.world.arch));assert.equal(g.qty('crystal'),3);
  s.time=13*hour;g.env=g.weather();assert(g.offer(g.world.arch));
  assert(!g.offer(g.world.arch));assert.equal(g.questsDone,1);
  assert.equal(g.qty('lens'),1);assert.equal(g.qty('crystal'),0);
  assert(!g.beginRitual());
});
test('failed vigil keeps tokens and has a retry cooldown',()=>{
  const g=new Journey(87),s=g.s;
  for(const q of Fog.quest){s.quests[q.id]=true;g.add(q.id,1);}
  g.node(g.world.fire).fuel=112;arrive(g,g.world.bell);
  assert(g.beginRitual());g.node(g.world.fire).fuel=0;
  tick(g,20.1);assert(!s.ritual);assert(s.ritualWait>s.time);
  assert.equal(g.questsDone,3);assert(!g.beginRitual());assert(g.active);
});
test('idle after starting can kill, end state cannot keep draining',()=>{
  const g=new Journey(13957);
  g.s.started=true;tick(g,day*4);
  assert(g.s.dead&&!g.active);
  const t=g.s.time;tick(g,5);assert.equal(g.s.time,t);
});
test('seeded journeys can navigate all landmarks, crossings and caches',()=>{
  const seeds=[25,71,13957,156684,312323,777,9634,98000,9999,777777777];
  for(const seed of seeds){
    const g=new Journey(seed),w=g.world;
    for(const o of [w.tent,w.bell,w.chest,w.arch,w.boat,...Object.values(w.keepsakes),...w.objects.filter(o=>o.kind==='saltpan')]){
      assert(g.pathTo(o,o.reach*.83),'seed '+seed+' blocked at '+o.kind+' '+o.id);
    }
    for(const mark of Object.values(Island.landmarks)){
      g.s.marker={...mark};assert(g.travelToMarker(),seed+' '+mark.name);g.halt();
    }
    for(const y of Island.bridges)assert(!g.blocked(Island.river(y),y));
  }
});

test('complete voyage from a new save with only normal actions and the default starter kit',()=>{
  const events=[];
  // No changing clocks, positions, inventory, weather, stats or rewards here.
  const g=new Journey(13957,null,(type,value)=>{if(type==='end')events.push(value);});
  const {s,world:w}=g;
  const home=()=>arrive(g,Island.landmarks.home,false);
  for(const k of ['grass','root','loose','drift','grass','grass'])collect(g,k);
  arrive(g,w.chest);g.transfer(w.chest,'rope',false);
  for(const k of ['rope','net','rope','rope'])make(g,k);
  const rack=build(g,'rack');
  collect(g,'shoal');arrive(g,rack);
  for(const k of ['loose','drift','grass'])collect(g,k);
  make(g,'saw');collect(g,'pine');collect(g,'glowcap');
  const stag=s.animals.find(o=>o.kind==='stag');
  arrive(g,stag);assert(g.offer(stag));
  for(const k of ['loose','drift','bramble'])collect(g,k);
  home();arrive(g,w.fire);for(let i=0;i<3;i++)g.feedFire(w.fire);
  make(g,'hot');make(g,'pick');g.use('resin');g.use('berry');g.use('berry');
  const crystal=w.objects.filter(o=>o.kind==='outcrop'&&o.y< -1920).sort((a,b)=>dist(a,w.arch)-dist(b,w.arch))[0];
  if(g.env.hour<17)tick(g,(17-g.env.hour)*hour);
  g.light();collect(g,crystal);arrive(g,w.arch);
  if(g.env.hour<19)tick(g,(19.1-g.env.hour)*hour);
  assert(g.offer(w.arch));home();g.light();
  // A quicker trip can bring us home before the full 72 dry seconds.
  for(let i=0;i<120&&g.node(rack).dry.some(n=>n>0);i++)tick(g,.5);
  arrive(g,rack);arrive(g,rack);assert.equal(g.qty('dried'),2);
  if(!g.env.low||g.env.hour>20){
    if(g.env.hour>15)tick(g,(24-g.env.hour+5.1)*hour);
    else if(g.env.hour<5)tick(g,(5.15-g.env.hour)*hour);
  }
  if(g.env.night>.5)g.light();
  arrive(g,w.boat);assert(g.offer(w.boat));
  if(s.lantern)g.light();
  for(const k of ['drift','grass','bramble'])collect(g,k);
  home();
  for(const k of ['drift','grass','pine'])collect(g,k);
  for(let i=0;i<4&&g.qty('berry');i++)g.use('berry');
  arrive(g,w.fire);
  for(let guard=0;g.qty('wood')&&g.node(w.fire).fuel<168&&guard<8;guard++)g.feedFire(w.fire);
  g.use('resin');if(!s.hot)make(g,'hot');
  arrive(g,w.bell);assert(g.beginRitual());
  for(let j=0;j<3;j++){
    arrive(g,w.fire);
    for(let guard=0;!s.ritual.ready&&guard<100;guard++){
      tick(g,.3);
      if(s.animals.some(a=>a.siphon>s.time)&&s.pulse===0&&s.equip.lamp>=12)g.burst();
      assert(s.ritual&&g.active,'vigil was interrupted');
    }
    assert(s.ritual.ready);
    arrive(g,w.bell);
  }
  assert(s.won);assert.equal(g.questsDone,3);
  assert.deepEqual(events,['win']);
  assert(!g.active);assert(g.stay());assert(g.active);
  const before=g.s.time;tick(g,3);assert(g.s.time>before);
  invariants(g);
});
test('winter challenge through day three using camp cooking, a coat, sleep and real tide windows',()=>{
  const g=new Journey(13957,null,()=>{},'winter'),{s,world:w}=g;
  assert.equal(g.env.season,'寒冬');
  assert.equal(g.qty('berry'),1);
  const home=()=>arrive(g,Island.landmarks.home,false);
  const gather=(...list)=>list.forEach(k=>collect(g,k));
  const cook=(...list)=>list.forEach(k=>make(g,k));
  const use=(...list)=>list.forEach(k=>g.use(k));
  const until=h=>tick(g,(h-g.env.hour+24)%24*hour);
  function feed(n){
    arrive(g,w.fire);
    for(let i=1;i<n;i++)g.feedFire(w.fire);
  }
  function rest(){
    arrive(g,w.tent);
    assert(g.sleep(6));
    tick(g,2.7);
    assert(!s.sleep);invariants(g);
  }
  gather('drift','grass','loose','grass','drift','grass','loose','herb');
  arrive(g,w.chest);g.transfer(w.chest,'rope',false);home();
  const bench=build(g,'bench');
  cook('rope','rope','coat');
  gather('grass','loose');make(g,'saw');gather('pine','bramble','root','cap');home();
  feed(3);use('berry','berry','berry');make(g,'pick');
  gather('boulder','fir','glowcap','grass');arrive(g,bench);
  make(g,'rope');const pot=build(g,'pot');
  arrive(g,pot);cook('soup','soup');feed(2);make(g,'hot');
  use('resin');g.light();
  const crystal=w.objects.filter(o=>o.kind==='outcrop'&&o.y< -1920)
    .sort((a,b)=>dist(a,w.arch)-dist(b,w.arch))[0];
  collect(g,crystal);arrive(g,w.arch);
  if(g.env.hour<19&&g.env.hour>6)until(19.1);
  assert(g.offer(w.arch));use('soup');g.burst();home();g.light();
  gather('pine','grass','grass','bramble','root','herb');feed(3);rest();
  const stag=s.animals.find(o=>o.kind==='stag');
  if(g.env.hour<6)until(6.04);
  arrive(g,stag);assert(g.offer(stag));
  gather('grass','drift','bramble','root','hive');home();
  cook('rope','rope','rope','rope','net');const rack=build(g,'rack');
  collect(g,'shoal');arrive(g,rack);
  use('soup');feed(1);gather('pine','spruce','boulder','grass');feed(5);
  arrive(g,pot);cook('jam','jam');use('resin','resin','resin');feed(2);
  rest();home();until(1.9);
  arrive(g,rack);arrive(g,rack);assert.equal(g.qty('dried'),2);
  make(g,'hot');g.light();arrive(g,w.boat);
  if(g.env.hour<5)until(5.1);
  assert(g.offer(w.boat));
  gather('saltpan','wreck');use('jam');g.burst();home();if(s.lantern)g.light();
  gather('fir','spruce','grass');feed(7);
  use('resin','resin','jam');arrive(g,w.bell);assert(g.beginRitual());
  for(let j=0;j<3;j++){
    arrive(g,w.fire);
    for(let i=0;!s.ritual.ready&&i<100;i++){
      tick(g,.3);
      if(s.animals.some(a=>a.siphon>s.time)&&!s.pulse&&s.equip.lamp>=g.costOfPulse)g.burst();
      assert(s.ritual&&g.active);
    }
    arrive(g,w.bell);
  }
  assert(s.won);assert.equal(s.finished.day,3);invariants(g);
});

console.log(passed+' simulation checks passed');
