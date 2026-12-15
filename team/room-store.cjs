'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomInt}=require('node:crypto');
const {Room}=require('./engine.cjs');

const IDLE_MS=15*60*1000;
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const validCode=code=>typeof code==='string'&&/^[2-9A-HJ-NP-Z]{6}$/.test(code);

// Only live worlds need the simulation loop. A sleeping world normally costs
// one code and one deadline, never a reference to the island or its sockets.
class RoomStore{
  constructor(dir,clock={now:Date.now,setTimeout,clearTimeout}){
    this.dir=dir;this.clock=clock;
    this.rooms=new Map();
    this.idle=new Map();
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    // A final snapshot is written on disconnect. Its mtime survives restarts
    // and also works for existing worlds without changing the save format.
    for(const file of fs.readdirSync(dir,{withFileTypes:true})){
      const id=file.name.slice(0,6);
      if(!file.isFile()||!validCode(id)||this.idle.has(id))continue;
      if(file.name!==id+'.json'&&file.name!==id+'.json.new')continue;
      const target=this.file(id);
      const stat=fs.statSync(target,{throwIfNoEntry:false})||fs.statSync(target+'.new',{throwIfNoEntry:false});
      if(stat)this.schedule(id,Math.min(stat.mtimeMs,this.clock.now())+IDLE_MS);
    }
  }
  file(code){return path.join(this.dir,code+'.json');}
  freshCode(){
    let id;
    do{id=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');}
    while(this.rooms.has(id)||this.idle.has(id)||fs.existsSync(this.file(id)));
    return id;
  }
  save(room){
    try{
      const target=this.file(room.code);
      fs.writeFileSync(target+'.new',JSON.stringify(room.dump()),{mode:0o600});
      fs.renameSync(target+'.new',target);return true;
    }catch(e){
      console.error('World write failed',e.code);
      room.all('note',{msg:'服务器存档暂不可用，请稍后再离开',kind:'warn',icon:'book'});
      return false;
    }
  }
  cancel(code){
    const pending=this.idle.get(code);
    if(!pending)return;
    this.clock.clearTimeout(pending.timer);
    this.idle.delete(code);
  }
  schedule(code,until){
    this.cancel(code);
    const pending={until};
    this.idle.set(code,pending);
    const check=()=>{
      if(this.idle.get(code)!==pending)return;
      const left=until-this.clock.now();
      if(left>0){
        pending.timer=this.clock.setTimeout(check,Math.ceil(left));
        pending.timer.unref();
        return;
      }
      this.expire(code);
    };
    check();
  }
  expire(code){
    if(this.rooms.get(code)?.active().length)return this.cancel(code);
    this.rooms.delete(code);
    this.cancel(code);
    try{
      fs.rmSync(this.file(code),{force:true});
      fs.rmSync(this.file(code)+'.new',{force:true});
    }catch(e){
      // A temporary filesystem failure must not reopen an expired room.
      console.error('World cleanup failed',e.code);
      const timer=this.clock.setTimeout(()=>this.expire(code),30000);
      timer.unref();
      this.idle.set(code,{until:0,timer});
    }
  }
  read(code){
    if(!validCode(code))return null;
    const pending=this.idle.get(code);
    // A join can reach the event loop just ahead of an overdue timer.
    if(pending&&this.clock.now()>=pending.until){
      if(pending.until)this.expire(code);
      return null;
    }
    if(this.rooms.has(code))return this.rooms.get(code);
    if(!pending||!fs.existsSync(this.file(code)))return null;
    const data=JSON.parse(fs.readFileSync(this.file(code),'utf8'));
    return data.v===1?new Room(code,data.s.mode,data):null;
  }
  activate(room){
    // Only a successful join cancels expiration. A bad token, a full room
    // or a stale socket from another tab must not extend the deadline.
    this.cancel(room.code);
    this.rooms.set(room.code,room);
    this.save(room);
  }
  disconnect(member,ws){
    if(member.link!==ws)return;
    const room=member.room;
    room.leave(member,ws);
    const until=this.clock.now()+IDLE_MS;
    const saved=this.save(room);
    if(room.active().length)return;
    // If the final write failed, retain this bounded slot until expiry so
    // returning players can still recover the latest progress.
    if(saved)this.rooms.delete(room.code);
    this.schedule(room.code,until);
  }
  suspend(code){
    // The simulation failed. Keep only the last good checkpoint.
    this.rooms.delete(code);
    this.schedule(code,this.clock.now()+IDLE_MS);
  }
}

module.exports={RoomStore,validCode,IDLE_MS};
