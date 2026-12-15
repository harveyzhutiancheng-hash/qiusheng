'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {F}=require('../../team/engine.cjs');
const village=require('./village.cjs');
const {Journey,Inventory:I,Island,dist,day,hour}=F;
let total=0;
function test(title,body){body();console.log('ok',title);total++;}
function advance(g,t){for(let i=0;i<Math.round(20*t);i++)g.tick(.05);}
function near(g,o){Object.assign(g.s.player,g.landing(o));assert(dist(o,g.s.player)<o.reach);g.env=g.weather();}
function fund(g,id){const spec=F.recipes.find(r=>r.id===id);for(const[k,n]of Object.entries(spec.cost))if(g.qty(k)<n)I.add(g.s.bag,k,n-g.qty(k));}
function erect(g,id,pos){fund(g,id);assert(g.build(id,pos),id+' · '+g.placement(id,pos));return g.s.structures.at(-1);}
test('original seed IDs stable, old saves migrate once and the new world has over twice the land',()=>{
  const gold=[
    [1,728,'4de45671b1c08e387f8c59ba05da642d5abf71d113b0e611ca2bfc6f6d64ff4b'],
    [99,772,'b41e4eff296445ccb54c9464ee2089793bbd9321cf2746c8464d51525d4a41cd'],
    [13957,762,'48d0376880b79d67e38eeb54ca13873d2221ad63423b1ddbb04918abbe282bea'],
    [893644,788,'3c0c05ccf1f28bcdf7b7bd676ee59dcd6afe3e5c8669f455b10d724ff8072602']
  ];
  for(const [seed,n,digest] of gold){
    const w=new Island(seed);
    assert.equal(w.coreSize,n);
    assert.equal(createHash('sha256').update(JSON.stringify(w.objects.slice(0,n))).digest('hex'),digest);
  }
  const old=new Journey(13957).s;
  for(const k of ['frontier','honors','posts','nights','starfall','look'])delete old[k];
  old.animals=old.animals.filter(o=>o.kind!=='boar');old.nodes[36]={until:386.25};
  const migrated=new Journey(13957,old);
  assert(!migrated.live(migrated.world.objects[36]));assert.equal(migrated.s.look,0);
  const copy=new Journey(13957,JSON.parse(JSON.stringify(migrated.s)));
  assert.equal(copy.s.animals.length,migrated.s.animals.length);
  assert.equal(Object.keys(copy.s.posts).length,4);
  let land=0;
  for(let x=-7000;x<=7000;x+=20)for(let y=-6000;y<=6000;y+=20)if(!Island.water(x,y,13))land++;
  assert(land>69472*2.2);assert.equal(Object.keys(Island.landmarks).length,10);
  console.log('sampled dry land',land,'vs 69472, ratio',(land/69472).toFixed(3));
});
test('all four outposts have reachable raw materials and hazardous wildlife',()=>{
  const fields={prairie:['wheat','cotton','drift'],summit:['frostflower','ore'],bloom:['peachtree','amber'],ember:['basalt','cinder']};
  for(const seed of [1,1003,13957,371,99,971116,89151]){
    const g=new Journey(seed);
    for(const [name,kinds] of Object.entries(fields)){
      const spot=Island.landmarks[name];
      assert.equal(Island.biome(spot.x,spot.y),name);
      assert(dist(spot,g.world.outposts[name])<g.world.outposts[name].reach);
      Object.assign(g.s.player,spot);g.env=g.weather();
      assert(!g.blocked(spot.x,spot.y));
      for(const k of kinds){
        const options=g.world.index.list(spot.x,spot.y,720,700).filter(o=>o.kind===k);
        assert(options.some(o=>g.pathTo(o,o.reach*.83)),name+' missing accessible '+k+' for '+seed);
        const o=options[0];near(g,o);
        const [,y,span,,tool]=F.harvest[k],key=Object.keys(y)[0],before=g.qty(key);
        if(tool)g.s.equip[tool]=10;
        g.s.bag=I.create();g.interact(o);
        assert.equal(g.s.job.kind,'harvest');g.runJob(span+.01);assert(g.qty(key)>=y[key]);assert(!g.live(o));
      }
    }
    assert(g.s.animals.some(a=>a.kind==='boar'));
  }
});
test('all garden cultivars, maturity, wells, a 20-piece settlement and cold storage',()=>{
  const g=new Journey(13957),b=village(F,g),s=g.s;
  assert.equal(s.structures.length,20);assert(g.irrigated(b.bed));
  const bed=b.bed;near(g,bed);
  for(const [key,c] of Object.entries(F.crops)){
    s.bag=I.create();assert(g.cultivate(bed,'pick'));
    s.bag=I.create();assert(!g.cultivate(bed,key));I.add(s.bag,c.input);
    assert(g.cultivate(bed,key));assert(!g.cultivate(bed,key));
    I.add(s.bag,'water',2);assert(g.cultivate(bed,'water'));assert(!g.cultivate(bed,'water'));
    assert.equal(g.qty('water'),1);
    for(let t=0;t<c.span;t++)g.campTick(1,{wind:0,rain:0,season:'深秋'});
    assert(g.node(bed).crop>=140);
  }
  s.bag=I.create();near(g,b.icebox);I.add(s.bag,'berry',3,70);
  g.transfer(b.icebox,'berry',true,true);assert.equal(g.qty('berry'),0);
  g.ageFood(60);assert.equal(g.node(b.icebox).store.batches.berry[0].life,64);
  assert(!g.dismantle(b.icebox));g.transfer(b.icebox,'berry',false,true);assert.equal(g.qty('berry'),3);
  near(g,b.hutch);g.collectSite(b.hutch);assert.equal(g.qty('cotton'),3);assert.equal(g.qty('rot'),2);
  I.add(s.bag,'carrot');g.collectSite(b.hutch);assert.equal(g.node(b.hutch).feed,75);
  near(g,b.apiary);g.collectSite(b.apiary);assert.equal(g.qty('honey'),3);
  near(g,b.well);g.collectSite(b.well);assert.equal(g.qty('water'),4);
  near(g,b.cabin);s.hp=30;s.food=61;g.house(b.cabin,'rest');assert.equal(s.hp,52);assert.equal(s.food,49);
  g.house(b.cabin,'rest');assert.equal(s.food,49);
  near(g,b.startree);const before=s.spirit=45;advance(g,1);assert(s.spirit>before);
});
test('cabins fit the original camp, dismantling restores covered resources without resetting their timers',()=>{
  const g=new Journey(13957),s=g.s;
  erect(g,'bench',{x:60,y:-120});
  const o=g.world.objects.find(v=>v.kind==='drift'&&v.x===-31);g.node(o).until=165.7;
  const cabin=erect(g,'cabin',{x:-31,y:213});
  assert.equal(g.node(o).covered,cabin.id);assert(!g.live(o));
  near(g,cabin);assert(g.dismantle(cabin));assert(!g.node(o).covered);assert.equal(g.node(o).until,165.7);
  assert(!g.live(o));s.time=177;assert(g.live(o));
});
test('sideways gates, closed collisions, opening, obstruction, fence repair and paved speed',()=>{
  const g=new Journey(104),s=g.s;
  const gate=erect(g,'gate',{x:169,y:-83,side:true});
  assert(gate.side);assert(g.blocked(gate.x,gate.y));near(g,gate);
  g.collectSite(gate);assert(!g.blocked(gate.x,gate.y));
  Object.assign(s.player,{x:gate.x,y:gate.y});g.collectSite(gate);assert(g.node(gate).open);
  Object.assign(s.player,{x:gate.x+35,y:gate.y});g.collectSite(gate);assert(!g.node(gate).open);
  Object.assign(g.node(gate),{strength:0,broken:true});
  assert(!g.blocked(gate.x,gate.y));I.add(s.bag,'wood');g.collectSite(gate);assert.equal(g.node(gate).strength,100);
  const road=erect(g,'floor',{x:0,y:0});Object.assign(s.player,{x:road.x,y:road.y});g.env=g.weather();assert(g.env.road);
  g.move(.1,{x:1,y:0});assert(s.player.x>23);
});
test('solo wave victory, safe failure and a telegraphed boar rush',()=>{
  for(const win of [true,false]){
    const g=new Journey(13957),s=g.s,flag=erect(g,'flag',{x:190,y:-47});near(g,flag);assert(g.defend(flag));
    let shots=0;
    for(let i=0;i<1500&&s.siege;i++){
      g.tick(.05);
      const foes=s.animals.filter(a=>a.raider&&!a.gone);
      if(win&&foes.length&&!s.pulse&&foes.every(a=>dist(a,s.player)<455)){g.burst();shots++;}
    }
    assert(!s.siege);assert.equal(s.honors,Number(win));assert(!g.defend(flag));
    if(win){assert.equal(shots,3);assert.equal(g.qty('tonic'),1);}
    assert(!s.animals.some(a=>a.raider));
  }
  const g=new Journey(13957),s=g.s,a=s.animals.find(o=>o.kind==='boar');
  Object.assign(s.player,{x:a.x+32,y:a.y});g.env=g.weather();g.boar(a,.05,g.env);
  assert(a.rush);assert.equal(s.hp,100);s.time+=1.4;g.boar(a,.05,g.env);assert.equal(s.hp,86);
  s.time+=6.1;g.boar(a,.05,g.env);assert(a.rush);g.burst();assert(!a.rush&&a.fear>s.time);
});
test('nightly marks have a real path, disappear by dawn, and cannot be picked twice',()=>{
  const g=new Journey(5127);const s=g.s;
  for(let i=0;i<8;i++){
    s.time=day*i+10*hour;g.env=g.weather();g.nightTick(g.env);
    assert.equal(s.starfall.stones.length,3);
    for(const o of s.starfall.stones)assert(g.pathTo(o,o.reach*.78),'route to '+o.x+','+o.y);
    const o=s.starfall.stones[0];near(g,o);assert(g.gatherStar(o));assert(!g.gatherStar(o));
    assert.equal(g.qty('shard'),2*(i+1));
    s.time+=12*hour;g.nightTick(g.weather());assert.equal(s.starfall,null);
  }
});
console.log(total+' expansion checks passed');
