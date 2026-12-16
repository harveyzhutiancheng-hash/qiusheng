'use strict';
Fog.Scene=(()=>{
  const {Island,Art,clamp,random,tau,dist}=Fog;
  const {pin,sprites,canvas}=Art;
  const shadows=new Map();
  const seeds=random(987);
  const particles=Array.from({length:560},()=>({a:seeds(),b:seeds(),z:seeds(),phase:seeds()*tau}));
  const lightCache=new Map();
  function aura(g,x,y,rx,ry,color,alpha=1){
    if(alpha<=0)return;
    if(!lightCache.has(color)){
      const c=canvas(320,320),cx=c.getContext('2d');
      const gradient=cx.createRadialGradient(160,160,0,160,160,160);
      for(const [k,v] of [[0,'ff'],[.18,'cf'],[.4,'78'],[.7,'22'],[1,'00']])gradient.addColorStop(k,color+v);
      cx.fillStyle=gradient;cx.fillRect(0,0,320,320);lightCache.set(color,c);
    }
    const prev=g.globalAlpha;
    g.globalAlpha=prev*clamp(alpha);
    g.drawImage(lightCache.get(color),x-rx,y-ry,rx*2,ry*2);
    g.globalAlpha=prev;
  }
  function groundShadow(g,o,factor,angle){
    const {x,y,h,kind,pivot}=o;
    const sprite=o.sprite||kind;
    const f=sprites.get(sprite);if(!f)return;
    if(!shadows.has(sprite)){
      const c=canvas(160*f.ratio,160),b=c.getContext('2d');
      Art.paint(b,sprite,0,0,c.width,c.height);
      b.globalCompositeOperation='source-in';b.fillStyle='#291f23';b.fillRect(0,0,c.width,c.height);
      shadows.set(sprite,c);
    }
    const w=h*f.ratio, tall=Island.trees.includes(kind);
    g.save();g.translate(x,y);
    g.transform(o.flip?-1:1,0,-angle,-.29,0,0);
    g.globalAlpha=factor*(tall?.205:.27);
    g.drawImage(shadows.get(sprite),-w/2,-h*pivot,w,h);
    g.restore();
    aura(g,x,y,w*(tall?.45:.76),w*(tall?.18:.3),'#2e221b',tall?.56:.69);
  }
  function flame(g,x,y,r,t){
    g.save();g.translate(x,y);g.scale(r,r);g.lineJoin='round';
    aura(g,0,0,121,70,'#fd6a0b',.7);
    aura(g,0,-36,91,112,'#ffb228',.6);
    const frame='fl'+Math.floor(t*9)%8;
    pin(g,frame,0,9,100/sprites.get(frame).ratio,false,.98);
    g.globalCompositeOperation='lighter';
    aura(g,0,-17,48,59,'#ffcc63',.55);
    for(let i=0;i<27;i++){
      const p=particles[i],u=(t*(.45+p.b*.5)+p.a)%1;
      const xx=Math.sin(6*u+p.phase)*21+u*u*29,yy=-24-u*(62+p.z*102);
      g.globalAlpha=(1-u)*.95;
      g.fillStyle=i%2?'#ff970d':'#ffd940';
      g.beginPath();g.ellipse(xx,yy,.7+p.z,1+p.z*2,p.a,0,tau);g.fill();
    }
    g.restore();
  }
  function smoke(g,x,y,t,alpha=.36){
    for(let i=0;i<10;i++){
      const p=particles[i],u=(i/10+t*.28)%1;
      aura(g,x+u*u*70+17*Math.sin(p.phase+u*7),y-u*159,18+u*49,24+u*54,'#fdf2da',alpha*(1-u)*Math.sin(u*3.1));
    }
  }
  const snowArt={pine:'icepine',fir:'icefir',spruce:'icefir',snag:'icesnag',birch:'icebirch',maple:'icebirch',boulder:'icestone',stump:'icestump'};
  function localSprite(o,season){
    if(!snowArt[o.kind])return null;
    const zone=Island.biome(o.x,o.y);
    if(zone==='summit'||zone==='ridge'||season==='寒冬')return snowArt[o.kind];
    if(zone==='cove'){
      if(o.kind==='boulder')return 'tidestone';
      if(['pine','fir','spruce'].includes(o.kind))return 'saltpine';
    }
    if(zone==='fen'&&['snag','fir','birch'].includes(o.kind)&&o.id%3!==1)return 'willow';
    return null;
  }
  function siteSprite(o,open){
    const n=o.status;
    if(o.kind==='gate'&&n?.open)o.sprite='gateOpen';
    if(o.kind==='chest'&&o.id===open){o.sprite='openChest';o.h*=1.21;}
    if(o.kind==='rack')o.sprite='bareRack';
    if(o.kind==='bed'&&n?.crop>=140&&n.plant&&n.plant!=='carrot')o.sprite='emptyBed';
    if(o.kind==='bed'&&!(n?.crop>=140))o.sprite=n?.crop!=null&&n.crop>30?'sprouts':'emptyBed';
    if(o.kind==='beacon'&&!(n?.fuel>0))o.sprite='darkBeacon';
    return o;
  }
  function moduleArt(g,o){
    const {x,y,kind,side,status}=o;
    g.save();
    if(kind==='floor')Art.paint(g,'floor',x-58,y-44,116,88);
    else if(side){
      const open=status?.open||status?.broken;
      for(const dy of [-40,40]){
        g.fillStyle='#3a1c12';g.fillRect(x-9,y+dy-59,18,62);
        g.fillStyle='#ad6930';g.fillRect(x-6,y+dy-55,12,54);
        g.fillStyle='#653316';g.fillRect(x+2,y+dy-55,4,54);
        g.fillStyle='#efc078';g.beginPath();g.ellipse(x,y+dy-58,9,5,0,0,Math.PI*2);g.fill();
        g.lineWidth=2;g.strokeStyle='#412315';g.stroke();
      }
      if(!open)for(let j=0;j<2;j++){
        g.fillStyle='#362215';g.fillRect(x-5,y-51-j*26,10,74);
        g.fillStyle=kind==='gate'?'#d89533':'#935830';g.fillRect(x-3,y-49-j*26,6,71);
        g.fillStyle='#f7bc64';g.fillRect(x-3,y-49-j*26,2,71);
      }
      if(kind==='gate')Art.icon(g,'chime',x,y-55,25);
    }else{
      const k=status?.open?'gateOpen':kind,h=status?.broken?28:kind==='gate'?77:69;
      Art.pin(g,k,x,y+6,h,false,.92,124);
    }
    if(status?.strength<99){
      g.fillStyle='#2e110c';g.fillRect(x-34,y-87,68,9);
      g.fillStyle=status.strength>48?'#ffc866':'#f05b35';g.fillRect(x-32,y-85,64*status.strength/100,5);
    }
    g.restore();
  }
  Fog.moduleArt=moduleArt;
  function renderBody(g,s,t){
    const p=s.player;
    let key={left:'side',right:'side',up:'back',down:'face'}[p.facing]||'face';
    let h=139,flip=p.facing==='left',offset=0,dx=0;
    if(s.job){
      const progress=1-s.job.left/s.job.span;
      if(progress>.13&&progress<.9){
        key='reach';h=112;dx=12*(flip?-1:1);
        offset=Math.sin(progress*Math.PI*6)*2;
      }
    }else if(p.walking){
      const k=Math.floor(p.travel/26)%4;
      key=(p.facing==='up'?'rear':p.facing==='down'?'front':'run')+k;
      offset=k%2?0:-3;
    }else offset=1.1*Math.sin(t*2.7);
    if(s.sleep||s.down){key='asleep';h=92;}
    g.save();
    if(s.pain>0&&Math.cos(s.pain*26)<0)g.globalAlpha=.58;
    pin(g,Fog.costume(s.look,key),p.x+dx,p.y+offset,h,flip,.962);
    if(s.equip?.starling||s.starling){
      const u=p.x+(flip?66:-66)+Math.sin(t*2.9)*10,v=p.y-83+Math.sin(t*4.2)*9;
      aura(g,u,v,56,53,'#ffd861',.7);
      pin(g,'starling',u,v,39,flip,.48);
    }
    if(s.lantern){
      const x=p.x+(flip?-37:37),y=p.y-36+offset;
      pin(g,'lamp',x,y,43,false,.39);
      g.globalCompositeOperation='screen';aura(g,x,y+4,54,54,'#ffb229',.95);
    }
    g.restore();
  }
  Fog.renderTraveler=renderBody;
  class Scene{
    constructor(c,island){
      this.c=c;this.g=c.getContext('2d',{alpha:false,desynchronized:false});
      this.island=island;this.terrain=new Fog.Terrain(island);
      this.dark=canvas(1,1);
      this.followers=new Map();this.t=0;this.focus=null;this.zoom=1;this.floats=[];this.tracks=[];this.pulses=[];this.dust=[];this.lastStep=0;
      this.resize();
    }
    resize(){
      const {clientWidth:w,clientHeight:h}=this.c;
      this.w=w;this.h=h;
      const pixel=this.pixel=Math.min(devicePixelRatio||1,1.8,Math.sqrt(3800000/(w*h)));
      this.c.width=Math.round(w*pixel);this.c.height=Math.round(h*pixel);
      this.scale=(w<h?Math.min(w/730,h/1100):Math.min(w/1380,h/820))*this.zoom;
      this.scale=clamp(this.scale,Math.min(w/640,.44),2.25);
      this.width=w/this.scale;this.height=h/this.scale;
      this.dark.width=Math.round(w*.62);this.dark.height=Math.round(h*.62);
    }
    camera(x,y){
      this.x=x-this.width*.5;this.y=y-this.height*.55;
    }
    project(x,y){return {x:(x-this.x)*this.scale,y:(y-this.y)*this.scale};}
    unproject(x,y){return {x:x/this.scale+this.x,y:y/this.scale+this.y};}
    draw(s,env,dt,opt={}){
      const g=this.g,t=this.t+=dt,p=s.player;
      this.camera(p.x,p.y);
      const {width:w,height:h,x,y,scale,pixel}=this;
      const k=scale*pixel;
      g.setTransform(k,0,0,k,-x*k,-y*k);
      g.imageSmoothingQuality='medium';
      this.terrain.draw(g,x,y,w,h);
      this.groundWeather(g,s,env);
      this.ripples(g);
      for(const a of s.structures)if(a.kind==='floor'&&Math.abs(a.x-p.x)<w*.5+130&&Math.abs(a.y-p.y)<h*.65+130)moduleArt(g,a);
      this.steps(g,s);
      const nearby=this.island.index.list(p.x,p.y+162,w*.5+315,h*.7+382);
      const items=[],shoals=[];
      if(s.sea.stage){
        const {x:u,y:v}=this.island.boat;
        if(Math.abs(u-p.x)<w/2+370&&Math.abs(v-p.y)<h*.6+372){
          items.push({kind:'dock',x:u+195,y:v+141,h:213,pivot:.82});
          if(s.sea.stage>1&&!Object.keys(s.sea.crew).length){
            items.push({kind:s.sea.stage===3?'sloop':'hull',x:u+316,y:v+202+Math.sin(t*2)*3,h:174,pivot:.9});
          }
        }
      }
      for(const person of [s,...(opt.people||[])]){
        if(!person.pet)continue;
        const lead=person.player,id=person===s?'self':person.seat;
        const size=person.pet==='yak'?104:person.pet==='fox'?58:70;
        const dx=lead.facing==='left'?83:-83;
        let trail=this.followers.get(id);
        if(!trail||dist(lead,trail)>365){
          trail={x:lead.x+dx,y:lead.y+9};this.followers.set(id,trail);
        }
        const lag=Math.min(1,dt*6),moving=lead.walking||dist(lead,trail)>118;
        trail.x+=(lead.x+dx-trail.x)*lag;trail.y+=(lead.y+12-trail.y)*lag;
        const stride=moving?Math.abs(Math.sin(t*12))*5:0;
        const sprite=moving&&person.pet==='fox'?'fox'+(Math.floor(t*10)%4):person.pet;
        items.push({kind:person.pet,sprite,x:trail.x,y:trail.y-stride,h:size,pivot:.95,flip:trail.x>lead.x,companion:true});
      }
      const signs=this.island.objects.slice(0,12);
      for(const a of signs)if((a.kind==='sign'&&a.id===this.island.sign.id||a.kind==='boat')&&Math.abs(a.x-p.x)<w/2+152&&Math.abs(a.y-p.y)<h*.6+227){
        const bird=Island.at('raven',a.x+(a.kind==='sign'?-3:49),a.y-(a.kind==='sign'?109:200));
        if(a.kind==='sign')bird.h=57;
        bird.z=a.y+1;bird.flip=a.kind==='boat';
        items.push(bird);
      }
      for(const o of nearby){
        const status=s.nodes[o.id],used=status?.until>s.time;
        if(status?.covered)continue;
        const oCopy={...o,status,sprite:localSprite(o,env.season)};
        if(o.kind==='saltpan'&&!env.low)continue;
        if(o.kind==='crate'&&s.kept[o.charm])oCopy.sprite='openCrate';
        if(o.kind==='bog'){pin(g,'bog',o.x,o.y,o.h,o.flip,o.pivot);continue;}
        if(used){
          if(o.kind==='cinder'){oCopy.h=72;oCopy.sprite='stump';}
          else if(o.kind==='peachtree')oCopy.sprite='birch';
          else
          if(Island.trees.includes(o.kind)||o.kind==='hive') {oCopy.h=78;oCopy.sprite=localSprite({...o,kind:'stump'},env.season)||'stump';oCopy.pivot=.86;}
          else if(o.kind==='bramble')oCopy.sprite='bare';
          else if(o.kind==='wreck'){oCopy.h=105;oCopy.sprite='drift';}
          else if(o.kind==='boulder'||o.kind==='outcrop'){oCopy.h=62;oCopy.sprite='loose';}
          else if(o.kind==='grass'||o.kind==='reeds') {oCopy.sprite='leaflitter';oCopy.h=36;}
          else continue;
        }
        if(o.kind==='shoal'){this.fish(g,o);shoals.push(o);continue;}
        if(o.y+o.h*(1-o.pivot)<y-100||o.y-o.h*o.pivot>y+h)continue;
        items.push(siteSprite(oCopy,opt.openChest));
      }
      for(const a of [...s.structures,...s.animals,...s.drops,...(s.starfall?.stones||[])]){
        if(a.kind==='floor'||a.gone||Math.abs(a.x-p.x)>w/2+280||Math.abs(a.y-p.y)>h*.6+317)continue;
        items.push(siteSprite({...a,status:s.nodes[a.id]},opt.openChest));
      }
      for(const a of opt.people||[])if(Math.abs(a.player.x-p.x)<w*.5+145&&Math.abs(a.player.y-p.y)<h*.62+160)
        items.push({x:a.player.x,y:a.player.y,kind:'face',h:139,pivot:.96,ally:a});
      for(const o of items)if(o.kind==='boar'&&o.rush&&s.time<o.rush.start){
        g.save();g.translate(o.x,o.y);g.rotate(Math.atan2(o.rush.dy,o.rush.dx));
        g.fillStyle='#cc301546';g.strokeStyle='#ffb575';g.lineWidth=2;
        g.beginPath();g.moveTo(0,-29);g.lineTo(389,-36);g.lineTo(450,0);g.lineTo(389,36);g.lineTo(0,29);g.closePath();g.fill();g.stroke();g.restore();
      }
      const angle=Math.cos((env.hour-6)/12*Math.PI)*.62;
      for(const o of items)groundShadow(g,o,1-.61*env.night,angle);
      groundShadow(g,{x:p.x,y:p.y,h:132,pivot:.966,kind:'face',flip:p.facing==='left'},.89,angle);
      if(opt.target){
        const tar=opt.target;
        g.save();g.translate(tar.x,tar.y);g.scale(1,.61);
        g.lineWidth=3;g.strokeStyle='#54311bcc';g.beginPath();g.arc(0,0,22,0,tau);g.stroke();
        g.lineWidth=2.4;g.setLineDash([8,4]);g.lineDashOffset=-t*25;
        g.strokeStyle='#ffe89c';g.beginPath();g.arc(0,0,24,0,tau);g.stroke();g.restore();
      }
      items.push(p);
      items.sort((a,b)=>(a.z??a.y)-(b.z??b.y));
      this.items=[...shoals,...items];
      const lights=[];
      for(const o of items){
        if(o===p){renderBody(g,s,t);continue;}
        if(o.ally){
          const a=o.ally;
          renderBody(g,a,t);
          if(a.starling)lights.push({x:o.x,y:o.y-62,r:177,hot:true});
          if(a.lantern||a.flash>0)lights.push({x:o.x,y:o.y-46,r:a.flash?533:325,hot:true});
          continue;
        }
        this.object(g,o,s,env,opt,lights);
      }
      this.lighting(g,s,env,lights);
      this.spirits(g,s,env,items);
      this.atmosphere(g,s,env);
      this.effects(g,s,opt);
      if(s.flight>s.time){
        const f=1-(s.flight-s.time)/2.6;
        Art.pin(g,'balloon',p.x+129+171*f,p.y-22-f*f*999,321+f*124,false,.98);
      }
      g.setTransform(pixel,0,0,pixel,0,0);
      this.crewNames(g,s,opt);
    }
    // Place labels in CSS pixels so a small screen never pushes the text down
    // onto a hood. Reserve the silhouettes of the whole group before drawing.
    crewNames(g,s,opt){
      const placed=this.nameplates=[];
      if(!opt.self)return;
      const shore=opt.shore,scale=shore?shore.k*.73:this.scale,narrow=this.w<690||this.h<450;
      const font=narrow?11:12.5,h=narrow?19:22,gap=8;
      const reserveKey=[this.w,this.h,!!opt.ghost,!!shore].join('|');
      if(!this.reserved||this.reserveKey!==reserveKey){
        this.reserveKey=reserveKey;
        this.reserved=['shelf','crewDock','sky','switches','vitals','pad','cargo',shore?'storm':'region','tools'].map(id=>{
          const b=document.getElementById(id).getBoundingClientRect();
          return {l:b.x,r:b.right,t:b.y,b:b.bottom};
        }).filter(a=>a.l!==a.r&&a.b!==a.t);
      }
      const reserved=this.reserved;
      const players=[opt.self,...opt.people].map(a=>{
        const body=shore?a:a===opt.self?s:a;
        const p=shore?{x:(a.player.x-shore.x)*shore.k,y:(a.player.y-shore.y)*shore.k}:this.project(body.player.x,body.player.y);
        const reaching=body.job&&body.job.left/body.job.span>.1&&body.job.left/body.job.span<.87;
        const size=(body.down||body.sleep?92:reaching?112:139)*scale;
        const hw=(body.down||body.sleep?58:reaching?62:42)*scale;
        return {a,x:p.x,y:p.y,hw,top:p.y-size*.965,
          box:{l:p.x-hw,r:p.x+hw,t:p.y-size*.965-2,b:p.y+3*scale}};
      }).filter(v=>v.x>=0&&v.x<=this.w&&v.y>0&&v.top<this.h);
      players.sort((a,b)=>a.top-b.top||a.a.seat-b.a.seat);
      const overlap=(q,b,pad=3)=>Math.max(0,Math.min(q.r,b.r+pad)-Math.max(q.l,b.l-pad))*
        Math.max(0,Math.min(q.b,b.b+pad)-Math.max(q.t,b.t-pad));
      g.save();g.font='bold '+font+'px '+Fog.Ink.sans;g.textBaseline='middle';g.textAlign='center';
      for(const v of players){
        const {a,x,y,top,hw}=v;
        let nickname=Array.from(a.name);
        if(narrow&&nickname.length>6)nickname=[...nickname.slice(0,5),'…'];
        const tag=(a.seat+1)+' · '+(a.down?'救援 '+Math.max(0,Math.ceil(a.down-s.time))+'s':nickname.join(''));
        const phrase=a.speech?.until>s.time?a.speech.msg:'';
        const w=Math.ceil(Math.max(g.measureText(tag).width,g.measureText(phrase).width)+(narrow?11:15));
        const bh=h+(phrase?17:0),mid=top+(y-top)*.38;
        let best;
        function candidate(px,py,score,edgeW,edgeH){
          const cx=clamp(px,w/2+3,edgeW-w/2-3),cy=clamp(py,bh/2+3,edgeH-bh/2-3);
          const rect={l:cx-w/2,r:cx+w/2,t:cy-bh/2,b:cy+bh/2};
          score+=Math.abs(cx-px)*.5+Math.abs(cy-py);
          for(const b of players)score+=overlap(rect,b.box)*12;
          for(const b of placed)score+=overlap(rect,b.rect,6)*15;
          for(const b of reserved)score+=overlap(rect,b,4)*5;
          if(shore)for(const b of shore.labels)score+=overlap(rect,b,3)*4;
          if(!best||score<best.score)best={score,cx,cy,rect};
        }
        const add=(cx,cy,score)=>candidate(cx,cy,score,this.w,this.h);
        const above=top-gap-bh*.5,below=y+gap+bh*.5+3*scale;
        add(x,above,0);add(x,below,24);
        for(const d of [-1,1]){
          add(x+d*4,above,5);add(x+d*9,above,8);add(x+d*w*.29,above,13);add(x+d*w*.29,below,35);
          add(x+d*(hw+gap+w*.5),mid,38);
          add(x+d*(hw+gap+w*.5),mid+bh+5,49);
          add(x+d*w*.66,above,41);add(x+d*w*.66,below,47);
        }
        for(const dy of [bh+6,2*bh+12]){
          add(x,above-dy,45+dy);add(x,below+dy,53+dy);
        }
        for(const d of [-1,1]){
          for(const f of [1,1.6]){
            add(x+d*w*f,above,67*f);add(x+d*w*f,below,70*f);
          }
        }
        if(best.score>225){
          for(let row=-4;row<=3;row++)for(let col=-2;col<=2;col++){
            add(x+col*(w+5)*.65,mid+row*(bh+5),107+Math.abs(row)*17+Math.abs(col)*8);
          }
        }
        const {cx,cy,rect}=best,fill=a.down?'#922b24':Fog.teamColors[a.look];
        let tipX,tipY,baseX,baseY;
        if(rect.b<=top||rect.t>=y){
          const dir=cy<top?1:-1;
          baseX=clamp(x,rect.l+9,rect.r-9);baseY=cy+dir*bh*.5;
          tipX=x;tipY=dir>0?top-1:y+3*scale+1;
        }else{
          const dir=cx<x?1:-1;
          baseX=cx+dir*w*.5;baseY=clamp(mid,rect.t+6,rect.b-6);
          tipX=x-dir*hw;tipY=mid;
        }
        const angle=Math.atan2(tipY-baseY,tipX-baseX);
        const len=Math.hypot(tipX-baseX,tipY-baseY);
        const dx=Math.cos(angle),dy=Math.sin(angle);
        if(len>13){
          g.beginPath();g.moveTo(baseX,baseY);g.lineTo(tipX,tipY);
          g.strokeStyle='#321c18';g.lineWidth=3;g.stroke();
          g.strokeStyle='#ffde93';g.lineWidth=1.45;g.stroke();
        }
        const nx=baseX+dx*Math.min(len,8),ny=baseY+dy*Math.min(len,8);
        g.fillStyle=fill;g.strokeStyle='#fadd99';g.lineWidth=1.35;
        g.beginPath();g.moveTo(baseX-dy*5,baseY+dx*5);
        g.lineTo(nx,ny);g.lineTo(baseX+dy*5,baseY-dx*5);g.stroke();g.fill();
        g.beginPath();g.roundRect(rect.l,rect.t,w,bh,7);g.fill();g.stroke();
        g.fillStyle='#fff7dd';g.shadowColor='#230e07';g.shadowBlur=2;g.shadowOffsetY=1;
        g.fillText(tag,cx,rect.b-h/2+.5);
        if(phrase){g.fillStyle='#ffeb92';g.fillText(phrase,cx,rect.t+10);}
        g.shadowBlur=g.shadowOffsetY=0;g.shadowColor='transparent';
        placed.push({seat:a.seat,rect,body:v.box,tag});
      }
      g.restore();
    }
    object(g,o,s,env,opt,lights){
      const {x,y,kind,h,flip,pivot}=o,t=this.t,p=s.player;
      if(Fog.isWall(o)){moduleArt(g,o);return;}
      const key=o.sprite||kind,f=sprites.get(key);
      const canopy=Island.trunks.has(kind)&&h>150;
      const behind=v=>y>v.y&&y-v.y<(kind==='fire'?113:h*pivot+1)&&Math.abs(x-v.x)<h*f.ratio*.41+33;
      const front=behind(p);
      g.save();
      if(h>72&&front)g.globalAlpha=canopy?.16:.31;
      else if(canopy&&opt.people?.some(a=>behind(a.player)))g.globalAlpha=.32;
      if(opt.hover===o.id&&o.id!==undefined){
        g.shadowColor='#ffe176';g.shadowBlur=10;g.shadowOffsetX=0;g.shadowOffsetY=0;
      }
      if(o.kind==='boar'){
        g.translate(x,y);
        if(o.rush&&s.time<o.rush.start)g.rotate((o.flip?-1:1)*.24);
        pin(g,'boar',0,o.walking?-Math.abs(Math.sin(o.travel/22))*8:0,h,o.flip,.94);
      }else if(o.travel!==undefined&&o.walking){
        const index=Math.floor(o.travel/(kind==='stag'?37:kind==='hare'?19:29))%4;
        const step=kind+index;
        const movingHeight=h*sprites.get(step).h/sprites.get(kind+'1').h*(kind==='shade'?.82:1);
        pin(g,step,x,y-(index?0:kind==='stag'?13:10),movingHeight,flip,.96);
      }else pin(g,key,x,y,h,flip,pivot);
      g.restore();
      if(kind==='meteor'||kind==='startree'){
        const tree=kind==='startree',v=y-h*(tree?.49:.5);
        lights.push({x,y:v,r:tree?398:278,hot:true});
        g.save();g.globalCompositeOperation='screen';
        aura(g,x,v,h*.83,h*.91,'#ffa936',.28+Math.sin(t*2.1)*.1);
        for(let i=0;i<21;i++){
          const a=particles[i],f=(a.b+t*(.21+.22*a.z))%1;
          const px=x+(a.a-.5)*h*1.23+Math.sin(a.phase+t*1.8)*17,py=y-h*(f*1.46);
          aura(g,px,py,3+4*a.z,7+4*a.z,i%3?'#ffda71':'#b6ffca',Math.sin(f*Math.PI)*.92);
        }
        g.restore();
      }
      if(kind==='conservatory'&&o.status?.ready){
        const grown=o.status.ready<=s.time;
        if(grown||opt.hover===o.id){
          const v=y-h*pivot-16+Math.sin(t*3)*3;
          aura(g,x,v,48,44,grown?'#ffda6e':'#7ddfc5',.75);
          Art.icon(g,grown?'wheat':'sprouts',x,v,41);
        }
      }
      if(kind==='paddock'){
        const animals=Object.entries(s.pasture.counts).filter(([,count])=>count);
        for(const [i,[animal]] of animals.entries()){
          const u=x+(i-1)*44+Math.cos(t*.81+i)*5,v=y-25+Math.sin(t*1.26+i)*2;
          pin(g,animal,u,v,animal==='yak'?59:41,i===0,.93);
          if(animal===s.pasture.brood?.id)pin(g,animal,u+18,v+12,24,true,.94);
        }
      }
      if(kind==='bed'&&s.peril.key==='beetle'&&o.status?.crop!=null&&o.status.crop<140){
        const safe=s.structures.some(q=>q.kind==='conservatory'&&dist(o,q)<380)||
          [s,...(opt.people||[])].some(q=>q.pet==='hound'&&dist(o,q.player)<420);
        if(safe)aura(g,x,y-30,86,46,'#afe575',.42);
        else for(let i=0;i<4;i++){
          const u=x+Math.sin(t*1.81+i*7.21)*63,v=y-33+Math.cos(t*3+i*13)*23;
          pin(g,'beetle',u,v,18,Math.cos(t+i)<0,.6);
        }
      }
      if(kind==='bed'&&o.status?.plant&&o.status.plant!=='carrot'&&o.status.crop>=140){
        const plant=o.status.plant,fruit=plant==='starfruit',sprite=fruit?'starcrop':plant==='berry'?'bramble':plant;
        if(fruit)lights.push({x,y:y-32,r:118,hot:true});
        for(const dx of [-27,22])Art.pin(g,sprite,x+dx,y-12+(dx>0?9:0),fruit?71:53,dx>0,.9);
      }
      if(o.zone&&s.posts[o.zone]?.lit){
        lights.push({x,y:y-h*.6,r:345,hot:true});
        Art.icon(g,'balloon',x,y-h-45+Math.sin(t)*6,81);
      }
      if(o.zone&&!s.posts[o.zone]?.lit){
        Art.icon(g,'cog',x,y-h-17+Math.sin(t*3)*5,40);
      }
      if(kind==='cabin'||kind==='smelter'||kind==='kiln'){
        smoke(g,x+h*.13,y-h*.8,t,.26);lights.push({x,y:y-h*.36,r:181,hot:true});
      }
      if(o.status?.stock>0||o.status?.feed===0||kind==='flag'&&s.siege?.id===o.id){
        const id=kind==='well'?'water':kind==='hutch'?'cotton':kind==='flag'?'honor':'honey';
        Art.icon(g,id,x,y-h-11+Math.sin(t*3)*4,36);
      }
      if(kind==='lighthouse'||kind==='dock'&&s.sea.beacon> s.time){
        const v=y-h*(kind==='lighthouse'?.76:.6),hot=s.sea.beacon>s.time;
        aura(g,x,v,hot?113:55,hot?94:54,'#ffd46a',.79);
        lights.push({x,y:v,r:hot?535:264,hot:true});
      }
      if(kind==='tower'&&o.status?.charge)lights.push({x,y:y-h*.72,r:246,hot:true});
      if(kind==='rack'&&o.status?.dry?.length){
        let i=0;
        for(const left of o.status.dry){
          g.save();g.translate(x-24+i*45,y-h*.58);
          g.rotate(.07*Math.cos(t*2.1+i));
          if(left===0)Art.pin(g,'dried',0,0,h*.44,false,.16);
          else{
            g.rotate(Math.PI*.5);Art.pin(g,'fish',h*.16,0,h*.22,false,.53);
          }
          g.restore();i++;
        }
      }
      if(o.status?.dry?.some(a=>a===0)||o.status?.crop>=140){
        const sprite=kind==='bed'?o.status.plant||'carrot':'dried';
        const ay=y-h*pivot-21+3*Math.sin(t*3);
        aura(g,x,ay,38,38,'#ffdd6e',.8);
        Art.icon(g,sprite,x,ay,39);
      }
      if(kind==='hive'&&!o.sprite&&env.rain<=.23&&env.night<=.36&&env.season!=='寒冬'){
        for(let j=0;j<4;j++){
          const phase=t*(1.43+j*.21)+j*1.5,off=Math.sin(phase);
          Art.pin(g,'bee',x+off*87,y-83+Math.cos(phase*1.73)*48,15,Math.cos(phase)<0,.51);
        }
      }
      if(kind==='crate'&&!s.kept[o.charm]){
        const y0=y-h*.55;
        lights.push({x,y:y0,r:148,hot:true});
        for(let i=0;i<5;i++){
          const q=particles[i+156],u=(t*.41+q.a)%1;
          aura(g,x+Math.sin(q.phase+t)*49,y0-u*86,9,9,'#ffc431',1-u);
        }
      }
      if(o.fed>s.time&&kind==='fox'){
        Art.icon(g,'heart',x,y-h-9+Math.sin(t*3)*4,16);
      }
      if(kind==='fire'&&o.status?.fuel>0){
        const r=clamp(o.status.fuel/27,.48,1);
        g.save();if(front)g.globalAlpha=.37;smoke(g,x,y-65,t);flame(g,x,y-13,r,t);g.restore();
        lights.push({x,y:y-22,r:405*r,hot:true});
      }
      if(kind==='tent'){
        const a=x+(.385*h)*(flip?-1:1),b=y-.28*h;
        g.save();g.globalCompositeOperation='screen';
        aura(g,a,b,53,53,'#ff9523',.83);g.restore();
        lights.push({x:a,y:b,r:162,hot:true});
      }
      if(kind==='pot')smoke(g,x,y-h*.56,t);
      if(!o.sprite&&(kind==='glowcap'||kind==='outcrop'||kind==='arch')){
        g.save();g.globalCompositeOperation='screen';
        aura(g,x,y-h*.34,h*.86,h*.62,'#61fff2',.17+.15*env.night+.05*Math.cos(t*2+x));g.restore();
        lights.push({x,y:y-h*.33,r:1.09*h,cold:true});
      }
      if(kind==='beacon'&&o.status?.fuel>0){
        lights.push({x,y:y-h*.56,r:440,hot:true});
        g.save();g.globalCompositeOperation='screen';aura(g,x,y-h*.56,110,110,'#ffa915',.89);g.restore();
      }
      if(kind==='bell'&&(s.ritual?.ready||s.won)){
        lights.push({x,y:y-h*.5,r:303,hot:true});
        aura(g,x,y-h*.51,97,110,'#ffd270',.3+.25*Math.cos(t*5));
      }
    }
    fish(g,o){
      const t=this.t;
      for(let i=0;i<3;i++){
        const ang=t*.9+i*tau/3+o.id;
        const xx=o.x+Math.cos(ang)*33,yy=o.y+Math.sin(ang)*19;
        g.save();g.translate(xx,yy);g.scale(1,.74);g.rotate(ang-1.15);
        g.globalAlpha=.84;pin(g,'fish',0,0,30,false,.5);g.restore();
      }
      for(let i=0;i<2;i++){
        const q=(t*.53+i*.5)%1;
        g.beginPath();g.ellipse(o.x-4,o.y+2,12+q*44,6+q*18,0,0,tau);
        g.lineWidth=1.7;g.strokeStyle='rgba(218,255,229,'+(.73*(1-q))+')';g.stroke();
      }
    }
    ripples(g){
      const t=this.t;
      for(let i=0;i<300;i++){
        const q=particles[i];
        const x=this.x+q.a*this.width,y=this.y+q.z*this.height;
        if(Island.bank(x,y)>-19||Island.bridgeAt(y))continue;
        const u=Math.sin(q.phase+t*1.75);
        if(u>0){
          g.fillStyle='rgba(255,246,207,'+u*.65+')';g.fillRect(x+u*7,y,u*20+2,1.42);
        }
      }
    }
    lighting(g,s,env,lights){
      const {width:w,height:h,x,y,t}=this;
      const {night=0,rain=0}=env;
      const dusk=4*night*(1-night);
      if(dusk>.01){g.fillStyle='rgba(186,78,39,'+dusk*.21+')';g.fillRect(x-2,y-2,w+4,h+4);}
      if(rain>0){g.fillStyle='rgba(61,84,91,'+.24*rain+')';g.fillRect(x-2,y-2,w+4,h+4);}
      if(night>0){
        if(s.flash>0)lights.push({x:s.player.x,y:s.player.y-60,r:730*s.flash**.43,hot:true});
        const b=this.dark.getContext('2d');
        b.setTransform(this.dark.width/w,0,0,this.dark.height/h,0,0);
        b.globalCompositeOperation='source-over';b.globalAlpha=1;
        b.fillStyle='#060f25';b.fillRect(0,0,w,h);
        b.globalCompositeOperation='destination-out';
        if(s.equip.starling)lights.push({x:s.player.x,y:s.player.y-62,r:177,hot:true});
        if(s.lantern)lights.push({x:s.player.x,y:s.player.y-36,r:325,hot:true});
        lights.push({x:s.player.x,y:s.player.y-55,r:192,soft:true});
        for(let l of lights){
          const cx=l.x-x,cy=l.y-y,rx=l.r*(l.hot?1+.018*Math.sin(t*7)+.013*Math.sin(t*11):1);
          const grad=b.createRadialGradient(cx,cy,0,cx,cy,rx);
          grad.addColorStop(0,'#000');grad.addColorStop(.39,'#000000dc');grad.addColorStop(.69,'#00000051');grad.addColorStop(1,'#00000000');
          b.globalAlpha=l.soft?.49:l.cold?.66:.98;
          b.fillStyle=grad;b.fillRect(cx-rx,cy-rx,rx*2,rx*2);
        }
        g.globalAlpha=night*.827;g.drawImage(this.dark,x-1,y-1,w+2,h+2);g.globalAlpha=1;
      }
      g.save();g.globalCompositeOperation='screen';
      for(const a of lights){
        if(a.hot)aura(g,a.x,a.y,a.r*.78,a.r*.59,'#ff7d24',.28*night+.16+.03*Math.sin(t*13));
        if(a.cold)aura(g,a.x,a.y,a.r,a.r,'#3ce3df',.32*night);
      }
      g.restore();
    }
    atmosphere(g,s,env){
      const {x,y,width:w,height:h,t}=this;
      const mod=(v,max)=>((v%max)+max)%max;
      const n=clamp(w*h/8900,75,260)*(1-.87*env.rain);
      for(let i=0;i<n;i++){
        const a=particles[i];
        const u=x-15+mod(a.a*w+t*(9+a.z*16)+Math.sin(a.phase+t*.76)*21-x*.83,w+30);
        const v=y-15+mod(a.b*h+t*(11+a.z*23)+Math.cos(a.phase+t)*10-y*.81,h+30);
        if(i%5===0&&env.zone==='bloom'){
          g.save();g.translate(u+Math.sin(a.phase+t*2)*21,v);g.rotate(t*2+a.phase);
          g.fillStyle=i%3?'#ffc8d6eb':'#ffeddbdb';g.beginPath();g.ellipse(0,0,5,2.7,0,0,tau);g.fill();g.restore();
        }else if(env.zone==='ember'){
          const ay=y+h-mod(t*(21+a.z*44)+a.b*h,h);aura(g,u,ay,4+a.z*7,5+a.z*8,'#ff7c25',.73);
        }else if(i%9===0&&env.season==='深秋'&&env.zone!=='ridge'&&env.zone!=='cove'){
          g.save();g.translate(u,v);g.rotate(t*1.4+a.phase);
          g.fillStyle=a.a<.4?'#a44823cc':'#e9a245d9';
          g.beginPath();g.ellipse(0,0,6,2*Math.abs(Math.sin(t+a.phase))+.15,0,0,tau);g.fill();g.restore();
        }else{
          const e=.46+.43*Math.sin(t*1.6+a.phase);
          g.fillStyle='rgba(255,239,165,'+e+')';g.beginPath();g.arc(u,v,a.z*1.8+.5,0,tau);g.fill();
        }
      }
      if(s.starfall?.stones.length){
        g.save();g.globalCompositeOperation='lighter';
        for(let i=0;i<5;i++){
          const a=particles[87+i],u=(t*.3+i*.2)%1;
          if(u>.23)continue;
          const step=u/.23,px=x+w*(a.a*.8+.11)+step*230,py=y+h*a.b*.47+step*173;
          const grad=g.createLinearGradient(px-160,py-116,px,py);
          grad.addColorStop(0,'#ffe78600');grad.addColorStop(1,'#ffe190e8');
          g.globalAlpha=Math.sin(step*Math.PI);g.strokeStyle=grad;g.lineWidth=2.7;
          g.beginPath();g.moveTo(px-160,py-116);g.lineTo(px,py);g.stroke();
          aura(g,px,py,19,19,'#fffba1',.95);
        }
        g.restore();
      }
      this.precipitation(g,s,env);this.thunder(g,s,x,y,w,h);
      g.save();g.translate(x+w/2,y+h/2);g.scale(w,h);
      const grad=g.createRadialGradient(0,0,.21,0,0,.7);
      grad.addColorStop(0,'#22150800');grad.addColorStop(.61,'#26150e1a');grad.addColorStop(1,s.pain>.68?'#921406c9':s.heat<18?'#acdbecde':s.spirit<21?'#3a1244fa':'#150f0dad');
      g.fillStyle=grad;g.fillRect(-.51,-.51,1.02,1.02);g.restore();
    }
  }
  return Scene;
})();
