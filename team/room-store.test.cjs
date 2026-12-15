'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {RoomStore,IDLE_MS}=require('./room-store.cjs');
const {Room}=require('./engine.cjs');

// Simulate wall time only. Advancing a paused game's island clock must
// neither consume nor reset the real 15-minute window.
function makeClock(){
  let time=Date.now();
  const jobs=new Set();
  return {
    now:()=>time,
    setTimeout(fn,ms){
      const timer={fn,at:time+ms,unref(){}};
      jobs.add(timer);return timer;
    },
    clearTimeout(timer){jobs.delete(timer);},
    advance(ms,fire=true){
      time+=ms;
      if(fire)for(const job of [...jobs])if(time>=job.at){jobs.delete(job);job.fn();}
    }
  };
}
const id='CAMP22';
const socket=()=>({close(n){this.closed=n;}});
function enter(store,room,name,token=null,resume=false,look=null){
  const ws=socket(),joined=room.enter(ws,name,token,resume,look);
  assert(!joined.error,joined.error);
  store.activate(room);
  return {...joined,ws};
}
let count=0;
function test(title,fn){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fogbell-room-test-'));
  try{
    const clock=makeClock(),store=new RoomStore(dir,clock);
    fn({dir,clock,store,room:new Room(id),file:store.file(id)});
    console.log('ok',title);count++;
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}

test('only the last disconnect starts expiry and releases the simulation slot',({clock,store,room,file})=>{
  assert.equal(IDLE_MS,900000);
  const a=enter(store,room,'星星'),b=enter(store,room,'小满');
  b.member.menu=true;
  store.disconnect(a.member,a.ws);
  clock.advance(2*IDLE_MS);
  assert.equal(store.read(id),room);assert.equal(store.idle.size,0);
  assert.equal(room.active().length,1);
  store.disconnect(b.member,b.ws);
  assert.equal(store.rooms.size,0);assert.equal(store.idle.size,1);
  fs.writeFileSync(file+'.new','partial');
  clock.advance(IDLE_MS-1);assert(fs.existsSync(file));
  clock.advance(1);
  assert(!fs.existsSync(file));assert(!fs.existsSync(file+'.new'));
  assert.equal(store.read(id),null);assert.equal(store.idle.size,0);
});

test('return by nickname preserves progress after eviction and resets the deadline',({clock,store,room,file})=>{
  const a=enter(store,room,'小满',null,false,2);
  const g=a.member.game;
  assert(g.build('floor',{x:0,y:0}));
  g.s.player.x=72;g.s.hp=61;
  const originalTime=room.s.time;
  store.disconnect(a.member,a.ws);
  const old=store.idle.get(id).timer;
  clock.advance(IDLE_MS-1);
  const copy=store.read(id);assert.notEqual(copy,room);
  const b=enter(store,copy,'小满',null,false,3);
  assert.equal(copy.s.seed,room.s.seed);assert.equal(copy.s.time,originalTime);
  assert.equal(copy.members.length,1);assert.equal(b.member.seat,0);
  assert.equal(b.member.game.s.hp,61);assert.equal(b.member.game.s.look,2);
  assert.equal(b.member.game.s.player.x,72);assert.equal(b.member.game.qty('wood'),1);
  assert.equal(copy.s.structures.length,1);assert.equal(copy.s.structures[0].owner,0);
  assert.notEqual(a.token,b.token);
  assert(copy.enter(socket(),'小满',a.token,true).error);
  old.fn();clock.advance(IDLE_MS);assert.equal(store.read(id),copy);
  store.disconnect(b.member,b.ws);
  old.fn();clock.advance(IDLE_MS-1);assert(fs.existsSync(file));
  clock.advance(1);assert(!fs.existsSync(file));
});

test('invalid resume and full-room failures never revive a sleeping world',({clock,store,room,file})=>{
  const group=['小满','阿棠','青禾','阿砚'].map(n=>enter(store,room,n));
  for(const a of group)store.disconnect(a.member,a.ws);
  clock.advance(800000);
  assert(store.read(id).enter(socket(),'青禾','0'.repeat(32),true).error);
  assert(store.read(id).enter(socket(),'访客').error);
  assert.equal(store.rooms.size,0);
  clock.advance(100000,false); // the event loop has not dispatched its timer yet
  assert.equal(store.read(id),null);assert(!fs.existsSync(file));
});

test('a replaced connection cannot evict its successor, even at four seats',({clock,store,room})=>{
  const party=['A','B','C','D'].map(n=>enter(store,room,n));
  const old=party[2],next=enter(store,room,'C',party[0].token);
  assert.equal(old.ws.closed,4002);
  assert.equal(next.member,old.member);assert.equal(room.members.length,4);
  assert.notEqual(party[0].ws.closed,4002);
  for(const p of party)store.disconnect(p.member,p.ws);
  clock.advance(2*IDLE_MS);assert.equal(store.rooms.get(id),room);
  assert.equal(room.active().length,1);assert.equal(next.member.link,next.ws);
  assert.equal(room.enter(socket(),'A',next.token,true).member,next.member);
  assert.equal(next.member.name,'C');
});

test('restart keeps only the remaining time and ignores unrelated files',({dir,clock,store,room,file})=>{
  const a=enter(store,room,'守灯人1');
  store.disconnect(a.member,a.ws);
  const old=store.file('TEST22');
  fs.copyFileSync(file,old);
  const future=store.file('TEST33');
  fs.copyFileSync(file,future);
  fs.writeFileSync(path.join(dir,'notes.json'),'keep');
  fs.writeFileSync(store.file('TEAM22')+'.new','incomplete');
  const last=Math.floor(clock.now()/1000)-890;
  fs.utimesSync(file,last,last);fs.utimesSync(old,last-120,last-120);
  fs.utimesSync(future,last+86400,last+86400);
  fs.utimesSync(store.file('TEAM22')+'.new',last-120,last-120);
  const restored=new RoomStore(dir,clock);
  assert(!fs.existsSync(old));assert(!fs.existsSync(store.file('TEAM22')+'.new'));
  assert(restored.read(id));clock.advance(8000);assert(fs.existsSync(file));
  clock.advance(2001);assert.equal(restored.read(id),null);assert(!fs.existsSync(file));
  assert.equal(fs.readFileSync(path.join(dir,'notes.json'),'utf8'),'keep');
  assert(fs.existsSync(future));clock.advance(IDLE_MS-10001);assert(!fs.existsSync(future));
});

test('blank names remain unique and ambiguous legacy names require the existing token',({store,room})=>{
  const a=enter(store,room,'守灯人2');
  const b=enter(store,room,'');
  assert.notEqual(a.member.name,b.member.name);
  assert(room.enter(socket(),'守灯人2!').error);
  b.member.name=a.member.name;
  assert(room.enter(socket(),'守灯人2').error);
  assert.equal(room.enter(socket(),'守灯人2',a.token,true).member,a.member);
  const other=new Room('CAMP33');
  assert.notEqual(other.enter(socket(),'守灯人2').member,a.member);
});
console.log(count+' room lifecycle checks passed');
