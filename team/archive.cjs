'use strict';
// Downloadable save files contain no room codes or live credentials. The
// signature lets a server trust its own saves, never arbitrary uploaded state.
const {createHmac,randomBytes,timingSafeEqual}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const fs=require('node:fs'),path=require('node:path');
const LIMIT=192*1024,RAW_LIMIT=1024*1024;
const prefix='FOGBELL1';
class Archive{
  constructor(dir){this.path=path.join(dir,'.fogbell-archive.key');}
  key(create){
    if(!this.secret){
      if(create&&!fs.existsSync(this.path)){
        fs.writeFileSync(this.path,randomBytes(32),{mode:0o600,flag:'wx'});
      }
      const key=fs.readFileSync(this.path);
      if(key.length!==32)throw Error('Invalid signing key');
      this.secret=key;
    }
    return this.secret;
  }
  tag(body,create=false){
    return createHmac('sha256',this.key(create)).update(prefix+'.'+body).digest('base64url');
  }
  pack(member){
    const room=member.room.dump();
    for(const m of room.members)delete m.hash;
    const raw=Buffer.from(JSON.stringify({room,seat:member.seat}));
    if(raw.length>RAW_LIMIT)throw Error('Save too large');
    const body=gzipSync(raw,{level:4}).toString('base64url');
    const file=[prefix,body,this.tag(body,true)].join('.');
    if(file.length>LIMIT)throw Error('Archive too large');
    return file;
  }
  unpack(file){
    if(file.length>LIMIT)throw Error('Archive too large');
    const [version,body,tag,...extra]=file.split('.');
    if(version!==prefix||!body||tag?.length!==43||extra.length||!/^[\w-]+$/.test(body)||!/^[\w-]+$/.test(tag)||
      !timingSafeEqual(Buffer.from(tag),Buffer.from(this.tag(body))))throw Error('Invalid signature');
    const data=JSON.parse(gunzipSync(Buffer.from(body,'base64url'),{maxOutputLength:RAW_LIMIT}).toString('utf8'));
    if(data.room?.v!==1||!Number.isInteger(data.seat)||!data.room.members[data.seat])throw Error('Unsupported save');
    return data;
  }
}
module.exports={Archive,LIMIT};
