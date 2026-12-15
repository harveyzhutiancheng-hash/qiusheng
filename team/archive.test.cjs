'use strict';
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync,statSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {gunzipSync}=require('node:zlib');
const {Room,F}=require('./engine.cjs');
const {RoomStore,IDLE_MS}=require('./room-store.cjs');
const {Archive,LIMIT}=require('./archive.cjs');
const wire=()=>({close(code){this.closed=code;}});
const copy=x=>JSON.parse(JSON.stringify(x));
let checks=0;
function check(name,run){
  const dir=mkdtempSync(join(tmpdir(),'fogbell-archive-'));
  try{run(dir);checks++;console.log('ok',name);}
  finally{rmSync(dir,{recursive:true,force:true});}
}
check('pre-expedition solo and team saves migrate without mutating a second character',()=>{
  const original=new Room('TEST22','winter');
  const a=original.enter(wire(),'阿棠'),b=original.enter(wire(),'青禾');
  F.Inventory.add(b.member.game.s.bag,'wood',7);
  original.s.time=F.day*10;
  const old=copy(original.dump());
  for(const k of ['sea','pasture','peril'])delete old.s[k];
  for(const m of old.members)for(const k of ['sailor','skills','skillAt','pet','petAt','tailwind'])delete m.data[k];
  const solo=new F.Journey(old.s.seed,copy({...old.s,...old.members[1].data}));
  assert.equal(solo.qty('wood'),8);assert.equal(solo.s.sea.stage,0);
  assert(solo.s.peril.next>solo.s.time+25,'old saves get time to prepare before new hazards');
  const upgraded=new Room('TEST22','winter',old);
  assert.equal(upgraded.enter(wire(),'',a.token,true).member.seat,0);
  assert.equal(upgraded.enter(wire(),'',b.token,true).member.game.qty('wood'),8);
  const [one,two]=upgraded.members.map(m=>m.game);
  one.gainSkill(6);assert.equal(two.s.skills[0].xp,0);
  assert.equal(one.s.sea,two.s.sea);assert.equal(one.s.pasture,two.s.pasture);
  assert.equal(one.s.sailor===two.s.sailor,false);assert(!('skills' in upgraded.s));
  const restored=new Room('TEST22','winter',copy(upgraded.dump()));
  assert.equal(restored.members[0].game.s.skills[0].xp,6);
  assert.deepEqual(restored.s.sea,upgraded.s.sea);
});
check('signed export omits reconnect secrets, survives restart and restores the exporting seat',dir=>{
  const r=new Room('TEST23');
  const tickets=['阿棠','小满','青禾','阿砚'].map(n=>r.enter(wire(),n));
  const m=tickets[2].member,g=m.game,s=g.s;
  s.sea.stage=3;assert(g.seaOrder('board'));s.sea.cargo.sap=2;
  g.gainSkill(12);g.villageOrder('path','0');
  s.pasture.counts.fox=3;s.pet='fox';s.peril.count=5;
  const before=copy(r.dump()),service=new Archive(dir),file=service.pack(m);
  const plain=gunzipSync(Buffer.from(file.split('.')[1],'base64url')).toString('utf8');
  assert(!plain.includes('"hash"'));assert(!plain.includes('"code"'));
  for(const t of tickets)assert(!plain.includes(t.token)&&!plain.includes(t.member.hash));
  assert(file.length>1024&&file.length<=LIMIT);assert.equal(statSync(service.path).mode&0o777,0o600);
  const saved=new Archive(dir).unpack(file);
  assert.equal(saved.seat,2);
  const other=new Room('TEST24',saved.room.s.mode,saved.room);
  const fresh=other.restore(wire(),saved.seat);
  assert.equal(fresh.member.seat,2);
  assert.equal(fresh.member.game.s.skills[2].path,0);
  assert.equal(fresh.member.game.s.pet,'fox');
  assert.equal(fresh.member.game.mariner().area,'sea');
  assert.equal(other.s.sea.cargo.sap,2);assert.equal(other.s.peril.count,5);
  assert.equal(other.active().length,1);
  for(const t of tickets)assert(other.enter(wire(),'',t.token,true).error);
  const friend=other.enter(wire(),'青禾');
  assert.equal(friend.member.seat,2);assert.notEqual(friend.token,fresh.token);
  const fourth=other.enter(wire(),'阿砚');assert.equal(fourth.member.seat,3);
  other.s.sea.cargo.sap++;assert.deepEqual(copy(r.dump()),before);
});
check('malformed, modified, oversized and foreign files fail before restoring any world',dir=>{
  const r=new Room('TEST25'),m=r.enter(wire(),'青禾').member;
  const service=new Archive(dir),file=service.pack(m),[head,body,sig]=file.split('.');
  const changed=(body[0]==='K'?'A':'K')+body.slice(1);
  for(const invalid of ['',file.slice(3),file.slice(0,-1),file+'.extra',head+'.'+changed+'.'+sig,
    head+'.'+body+'.'+sig.replace(/./,'!'),'x'.repeat(LIMIT+1)])assert.throws(()=>service.unpack(invalid));
  const foreign=mkdtempSync(join(dir,'other-')),second=new Archive(foreign);
  assert.throws(()=>second.unpack(file));assert(!existsSync(second.path));
  second.pack(m);assert.throws(()=>second.unpack(file));
});
check('offline deadline deletes only the former room; the downloaded archive still starts a new one',dir=>{
  let now=1700000000000;
  const clock={now:()=>now,setTimeout:()=>({unref(){}}),clearTimeout(){}};
  const store=new RoomStore(dir,clock),archive=new Archive(dir);
  const r=new Room('TEST26'),m=r.enter(wire(),'船长').member;
  r.s.sea.stage=3;m.game.seaOrder('board');r.s.sea.seals.reef=true;
  store.activate(r);const save=archive.pack(m);store.disconnect(m,m.link);
  assert.equal(store.rooms.size,0);
  now+=IDLE_MS-1;assert(store.read(r.code));
  now++;assert.equal(store.read(r.code),null);
  assert(!existsSync(store.file(r.code)));assert(existsSync(archive.path));
  const data=new Archive(dir).unpack(save);
  const restored=new Room('TEST27',data.room.s.mode,data.room);
  const joined=restored.restore(wire(),data.seat);store.activate(restored);
  assert.equal(joined.member.name,'船长');assert.equal(restored.s.sea.seals.reef,true);
  assert.equal(store.read(r.code),null);assert.equal(store.rooms.size,1);
});
console.log(checks+' archive checks passed');
