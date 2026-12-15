'use strict';
(() => {
  const {Journey,Scene,Ink,dist,clamp,items}=Fog;
  const {$}=Ink;
  Fog.teamColors=Fog.cast.map(c=>c.color);
  Fog.shouts=['来我这里','我缺食物','需要木柴','一起回营','这里有物资','小心影兽','准备守营','谢谢你','需要救援'];
  function get(k){try{return localStorage.getItem('moth.crew.'+k)||'';}catch{return '';}}
  function put(k,v){try{localStorage.setItem('moth.crew.'+k,v);return true;}catch{return false;}}
  function forget(k){try{localStorage.removeItem('moth.crew.'+k);}catch{}}
  // A default name from an earlier island could claim a stranger's seat.
  const suggestedName=name=>/^守灯人\d+$/.test(name)?'':name;
  const clean=raw=>String(raw||'').trim().toUpperCase().replace(/[\s-]/g,'');
  const invitation=()=>clean(location.hash.match(/^#team=([2-9a-z]{6})$/i)?.[1]);
  function apply(root,changes){
    for(const [keys,val] of changes){
      if(!keys.length||keys.some(k=>['__proto__','constructor','prototype'].includes(k)))continue;
      let o=root;
      for(let i=0;i<keys.length-1;i++)o=o[keys[i]];
      const last=keys[keys.length-1];
      if(val===undefined)delete o[last];else o[last]=val;
    }
  }
  const zoneName=a=>Fog.Island.landmarks[Fog.Island.biome(a.player.x,a.player.y)].name;
  class Coop{
    constructor(app){
      this.app=app;this.code='';this.people=[];this.seat=0;this.ws=null;
      this.connected=false;this.busy=false;this.retries=0;this.error='';
      this.preferred=null;this.nickname=suggestedName(get('name'));this.recent=get('recent');this.invite=invitation();
      this.memory={};this.clock=0;
      window.addEventListener('hashchange',()=>{
        if(this.active||!invitation())return;
        this.invite=invitation();app.open('team');
      });
      window.addEventListener('pagehide',()=>{this.interrupt();});
      window.addEventListener('pageshow',()=>{if(this.active&&!this.connected)this.reconnect();});
      window.addEventListener('online',()=>{if(this.active&&!this.connected)this.reconnect();});
      this.timer=setInterval(()=>{
        if(!this.connected)return;
        if(performance.now()-this.lastFrame>9800){this.interrupt();this.reconnect();return;}
        this.send('ping',{t:performance.now()});
      },3200);
    }
    entry(){
      if(this.invite){
        let resume=false;
        try{resume=sessionStorage.getItem('moth.active')===this.invite&&!!get(this.invite);}catch{}
        this.app.open('team');
        if(resume)this.connect('resume',this.invite);
      }
    }
    get active(){return !!this.code;}
    get link(){return location.origin+location.pathname+'#team='+this.code;}
    others(){return this.people.filter(a=>a.online&&a.seat!==this.seat);}
    nearestDown(){
      if(this.app.game.mariner())return;
      return this.others().find(a=>!a.area&&a.down&&dist(a.player,this.app.game.s.player)<172);
    }
    interrupt(){
      clearTimeout(this.retry);clearTimeout(this.connectTimeout);
      const socket=this.ws;this.ws=null;socket?.close();this.connected=this.busy=false;
    }
    reconnect(){
      if(!this.active||this.connected||this.busy||this.blocked)return;
      clearTimeout(this.retry);this.connect('resume',this.code);
    }
    forgetRoom(code){
      // Only the server can confirm expiry. A network error or full room is
      // not a reason to discard a valid seat, including one in another tab.
      delete this.memory[code];forget(code);
      if(this.recent===code)this.recent='';
      if(get('recent')===code)forget('recent');
      try{if(sessionStorage.getItem('moth.active')===code)sessionStorage.removeItem('moth.active');}catch{}
      if(invitation()===code){
        try{history.replaceState(null,'',location.pathname+location.search);}catch{}
      }
    }
    async copy(){
      try{await navigator.clipboard.writeText(this.link);this.app.hud.toast('邀请链接已复制，发给朋友就能加入','pickup','friends');}
      catch{const input=$('inviteUrl');if(input){input.hidden=false;input.focus();input.select();}}
    }
    exportRoom(){
      if(!this.connected)return;
      this.send('export');
    }
    async loadRoom(){
      if(this.busy||this.active)return;
      const input=document.createElement('input');
      input.type='file';input.accept='.fogbell,application/octet-stream';
      input.onchange=async()=>{
        const f=input.files[0];
        if(!f||this.busy||this.active)return;
        try{
          if(f.size>192*1024||f.size<100)throw Error();
          const body=new Uint8Array(await f.arrayBuffer());
          if(this.busy||this.active||this.app.panel!=='team')return;
          if(new TextDecoder().decode(body.slice(0,9))!=='FOGBELL1.')throw Error();
          this.connect('restore','',body);
        }catch{this.error='请选择从小队里导出的 .fogbell 存档';this.redraw();}
      };
      input.click();
    }
    download(m){
      if(m.error||!m.body)return this.app.hud.toast(m.error||'导出失败','warn','book');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([m.body],{type:'application/octet-stream'}));
      a.download='雾钟岛-第'+this.app.game.env.day+'天-'+Date.now()+'.fogbell';
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      this.app.hud.toast('存档已生成，请保存下载的 .fogbell 文件','repair','book');
    }
    connect(action,code='',upload=null){
      if(this.busy||this.connected)return;
      const app=this.app;
      if(location.protocol==='file:'){
        this.error='离线文件仅支持单人模式，请从游戏网址开启小队。';this.redraw();return;
      }
      if(action!=='create'&&action!=='restore'&&!/^[2-9A-HJ-NP-Z]{6}$/.test(code)){
        this.error='请输入朋友给你的 6 位房间码';this.redraw();return;
      }
      this.busy=true;this.error='';this.redraw();
      const local=['127.0.0.1','localhost'].includes(location.hostname)&&location.port==='8765';
      const addr=(location.protocol==='https:'?'wss://':'ws://')+(local?location.hostname+':8786':location.host)+'/qiusheng/team';
      const ws=this.ws=new WebSocket(addr);
      this.connectTimeout=setTimeout(()=>{if(ws===this.ws&&!this.connected)ws.close();},14500);
      ws.onopen=()=>{
        if(ws===this.ws)ws.send(JSON.stringify({op:'hello',v:1,action,code,mode:app.game.s.mode,
          name:this.nickname,look:this.preferred,bytes:upload?.length,token:this.memory[code]||get(code)}));
      };
      ws.onmessage=({data})=>{
        if(ws!==this.ws)return;
        const m=JSON.parse(data);
        if(m.type==='archive'){this.download(m);return;}
        if(m.type==='upload'&&upload){
          for(let i=0;i<upload.length;i+=1024)ws.send(upload.subarray(i,i+1024));
          upload=null;return;
        }
        if(m.type==='error'){
          if(m.kind==='roomGone'&&code){
            this.forgetRoom(code);
            if(action==='resume')this.invite='';
            if(this.active){this.leave();app.open('team');}
          }
          this.error=m.reason;this.blocked=true;this.redraw();return;
        }
        if(m.type==='pong'){this.latency=performance.now()-m.t;return;}
        if(m.type==='welcome'){
          clearTimeout(this.connectTimeout);
          this.busy=false;this.connected=true;this.retries=0;this.blocked=false;
          this.welcome(m,action);return;
        }
        if(m.type==='frame')this.frame(m);
      };
      ws.onclose=e=>{
        if(ws!==this.ws)return;
        clearTimeout(this.connectTimeout);this.ws=null;this.connected=this.busy=false;
        if(e.code===4002){this.error='这个角色已在其他窗口或设备登录';this.blocked=true;}
        if(this.active&&!this.blocked){
          app.clearInput();this.error='信号中断，正在重新连接…';
          this.retry=setTimeout(()=>this.reconnect(),Math.min(8000,600*1.7**this.retries++));
        }else if(!this.error)this.error='暂时连不上小队，请检查网络后重试';
        this.redraw();
      };
    }
    welcome(m,action){
      const app=this.app,back=!!this.code;
      if(!back){
        app.save();this.solo=app.game.s;
      }
      this.code=this.recent=m.code;this.seat=m.seat;this.memory[m.code]=m.token;
      this.nickname=suggestedName(m.frame.people[m.seat].name);
      this.unstored=!put(m.code,m.token);put('name',this.nickname);put('recent',m.code);
      try{sessionStorage.setItem('moth.active',this.code);
        history.replaceState(null,'','#team='+this.code);}catch{}
      app.clearInput();app.cancelBuild();app.close(false);app.hud.reset();
      this.seq=0;this.history=[];this.sent={x:0,y:0};this.lastDrive=0;
      this.latency=250;this.sentMenu=null;this.error='';this.stamp='';this.signal=null;
      const state=m.frame.state;
      this.auth=state;
      const g=app.game=new Journey(state.seed,JSON.parse(JSON.stringify(state)),(k,v)=>app.handle(k,v),state.mode);
      g.localSeat=this.seat;
      g.onlineSailors=()=>this.people.some(a=>a.online&&a.area);
      g.neighbors=()=>this.others().filter(a=>!a.area).map(a=>({...a.player,lantern:a.lantern,starling:a.starling}));
      app.scene=new Scene($('world'),g.world);app.scene.zoom=app.prefs.zoom;
      app.hover=null;app.resize();
      this.frame(m.frame,true);app.render(0);
      if(!g.active)app.open('win');
      else if(g.s.down)app.open('down');
      else if(action==='create'||action==='restore')app.open('team');
      else if(back)app.hud.toast('已重新连接，旅途继续','repair','friends');
      else app.hud.toast('已加入小队 · '+this.code,'open','friends');
      this.menu();
      this.send('ping',{t:performance.now()});
    }
    leave(){
      this.interrupt();this.blocked=false;this.error='';this.invite='';
      if(!this.active)return;
      this.code='';this.people=[];this.signal=null;this.seat=0;this.auth=null;
      try{sessionStorage.removeItem('moth.active');history.replaceState(null,'',location.pathname+location.search);}catch{}
      this.app.start(this.solo);this.solo=null;this.redraw();
    }
    send(op,body={}){
      if(!this.connected||this.ws?.readyState!==1)return;
      this.ws.send(JSON.stringify({...body,op}));
    }
    menu(){
      if(!this.connected)return;
      const on=!!this.app.panel&&this.app.panel!=='down';
      if(on===this.sentMenu)return;
      this.sentMenu=on;
      this.send('menu',{open:on});
      if(on){this.sent={x:0,y:0};this.history=[];}
    }
    frame(m,first=false){
      const app=this.app,g=app.game,was=g.s;
      this.lastFrame=performance.now();
      if(m.diff)apply(this.auth,m.diff);
      const prev=this.people;
      this.people=m.people;
      for(const a of this.people){
        const old=prev[a.seat];
        if(old?.online&&a.online&&dist(old.player,a.player)<156){
          a.to=a.player;a.player={...a.player,x:old.player.x,y:old.player.y,travel:old.player.travel};
        }
      }
      this.signal=m.signal;
      const self=this.auth.player;
      const s=g.s={...this.auth,player:{...self},marker:was.marker,shortcuts:was.shortcuts,read:was.read};
      if(was.marker&&dist(s.player,was.marker)<174)s.marker=null;
      if(!first&&dist(self,was.player)<162){
        s.player.x=was.player.x;s.player.y=was.player.y;
        if(self.walking&&was.player.walking)s.player.travel=was.player.travel;
      }
      this.history=this.history.filter(a=>a.seq>m.ack);
      this.target={...self};this.ack=m.ack;
      if(!first&&s.job?.kind==='fish')s.job={...s.job};
      g.goal=m.goal;g.env=g.weather();
      if(s.down&&!was.down){app.cancelBuild();app.open('down');}
      if(!s.down&&was.down&&app.panel==='down')app.close(false);
      if(['chest','garden','flag','cabin'].includes(app.panel)&&!g.object(app.pages.focus))app.close(false);
      for(const [k,v] of m.events){
        if(k==='close'){if(!s.down)app.close(false);}
        else if(k==='continued'){app.close(false);}
        else if(k==='built'){if(app.placing===v)app.afterBuild(v);}
        else if(k==='removed'){app.pages.focus=g.world.fire.id;app.pages.confirm=false;}
        else if(k!=='save')app.handle(k,v);
      }
      if(app.panel&&!first){
        if(app.panel==='map'){
          if(!this.mapAt||this.lastFrame-this.mapAt>510){this.mapAt=this.lastFrame;app.pages.chart.repaint();}
        }else if(app.panel!=='help'){
          const helmPanel=['harbor','village','talents','pasture','weather','team','health','landfall'].includes(app.panel);
          const stamp=JSON.stringify([helmPanel?[s.sea.stage,s.sea.paid,s.sea.ship.helm,s.sea.seals,s.sea.done,s.sea.round,s.sea.cargo,Object.keys(s.sea.crew),s.sea.beacon,s.skills,s.pet,s.pasture,s.skillAt,s.peril.key,Math.floor(s.time)]:0,s.look,s.bag.counts,{...s.equip,lamp:Math.ceil(s.equip.lamp)},s.posts,s.quests,s.structures.length,
            app.panel==='team'?m.people.map(a=>[a.online,a.name,a.look,a.down,Math.ceil(a.hp/10),a.area||zoneName(a)]):0,
            s.nodes[app.pages.focus]?.store?.counts,s.nodes[app.pages.focus]?.plant,s.starfall?.stones.length,s.refuge,s.siege?.wave,!!s.ritual,s.won,
            ['pause','down','tent','weather','health','camp','flag','team','post','garden'].includes(app.panel)?Math.floor(s.time):0]);
          if(this.stamp!==stamp){this.stamp=stamp;app.pages.render();}
        }
      }
      this.menu();this.redraw(false);
    }
    redraw(panel=true){
      const app=this.app,el=$('connection');
      el.hidden=!this.active||this.connected;
      if(!el.hidden)el.firstElementChild.textContent=this.error||'连接中…';
      $('crewLabel').textContent=this.active?this.people.filter(a=>a.online).length+'/4':'组队';
      if(panel&&app.panel==='team')app.pages.render();
      app.dirty=true;
    }
    update(dt,drive){
      if(!this.connected)return;
      const app=this.app,g=app.game,s=g.s,p=s.player,now=performance.now();
      const moving=!!(drive.x||drive.y);
      if(!app.panel&&!s.down&&!s.sleep&&
        ((moving&&now-this.lastDrive>185)||(now-this.lastDrive>42&&
          (Math.abs(drive.x-this.sent.x)>.015||Math.abs(drive.y-this.sent.y)>.015||!!drive.sprint!==!!this.sent.sprint)))){
        const cmd={x:drive.x,y:drive.y,sprint:!!drive.sprint,seq:++this.seq};
        this.send('drive',cmd);this.sent=cmd;this.lastDrive=now;
        this.history.push({...cmd,at:now});
      }
      const base=this.target;
      if(!base)return;
      const live=!g.mariner()&&moving&&!app.panel&&!s.sleep&&!s.down;
      if(live){
        const len=Math.max(1,Math.hypot(drive.x,drive.y)),speed=174*(s.tailwind>s.time?1.25:1)*(s.look===3?1.1:1)*(drive.sprint?1.4:1)*
          (s.posts.prairie.lit?1.12:1)*(s.equip.boots?1.18:1)*(g.env.road?1.35:1)*(g.env.mud?.43:1)*(s.heat<15?.77:1)*(s.food<10?.8:1);
        const lead=Math.min(.43,(this.latency+now-this.lastFrame)/1000);
        const dx=drive.x*speed/len,dy=drive.y*speed/len*Fog.depth;
        const x=p.x+dt*dx,y=p.y+dt*dy;
        if(!g.blocked(x,y)){p.x=x;p.y=y;}
        p.walking=true;p.facing=Fog.direction(dx,dy/Fog.depth);p.travel+=speed*dt;
        const ahead=base.walking?lead:Math.min(lead,.1);
        const nx=p.x+(base.x+dx*ahead-p.x)*Math.min(1,dt*5),ny=p.y+(base.y+dy*ahead-p.y)*Math.min(1,dt*5);
        if(!g.blocked(nx,ny)){p.x=nx;p.y=ny;}
      }else if(!this.history.length||now-this.lastDrive>420){
        const u=1-Math.exp(-dt*19);
        p.x+=(base.x-p.x)*u;p.y+=(base.y-p.y)*u;p.travel+=(base.travel-p.travel)*u;
      }
      if(s.job?.kind==='fish')s.job.phase=(this.auth.job.phase+Math.min(450,now-this.lastFrame)*.00092)%2;
      for(const a of this.people){
        if(!a.to)continue;
        for(const key of ['x','y','travel'])a.player[key]+=(a.to[key]-a.player[key])*(1-Math.exp(-dt*18));
      }
      if(now-this.lastFrame>5800){this.interrupt();this.reconnect();}
    }
    handle(action,key){
      const a=this.app,p=a.pages,g=a.game,s=g.s;
      if(action==='archive'){this.exportRoom();return true;}
      if(action==='restoreRoom'){this.loadRoom();return true;}
      if(action==='team'){
        if(a.panel==='team'){if(!this.active)this.interrupt();if(g.active)a.close();else a.open(s.dead?'loss':'win');}
        else a.open('team');
        return true;
      }
      if(action==='chooseLook'&&!this.active){
        this.nickname=$('nickname')?.value||'';this.invite=$('codeInput')?.value||'';
        this.preferred=this.preferred===Number(key)?null:Number(key);
        this.redraw();return true;
      }
      if(action==='look'&&this.active){this.send('look',{look:Number(key)});return true;}
      if(['createTeam','joinTeam','returnTeam'].includes(action)){
        const code=action==='returnTeam'?this.recent:clean($('codeInput')?.value);
        this.nickname=$('nickname')?.value.trim()||'';
        this.invite=code;this.blocked=false;
        this.connect(action==='createTeam'?'create':action==='returnTeam'?'resume':'join',code);
        return true;
      }
      if(['pause','close'].includes(action)&&this.busy&&!this.active)this.interrupt();
      if(!this.active)return false;
      const id=p.focus;
      if(s.down&&['close','pause'].includes(action)){
        if(a.panel!=='down')a.open('down');
        return true;
      }
      if(action==='leaveTeam'){this.leave();return true;}
      if(action==='copyTeam'){this.copy();return true;}
      if(action==='teamBack'){a.open(s.down?'down':'team');return true;}
      if(action==='teamMenu'){a.open('leave');return true;}
      if(action==='signal'){
        this.send('signal',{n:Number(key),point:a.panel==='map'?s.marker:null});
        if(!s.down)a.close();return true;
      }
      if(action==='toSignal'||action==='toFriend'){
        const other=this.people[Number(key)];
        const point=action==='toSignal'?this.signal:other?.player;
        if(!point)return true;
        s.marker={x:point.x,y:point.y,name:action==='toSignal'?'集结点':other.name};a.open('map');return true;
      }
      if(action==='selfHome'){this.send('home');return true;}
      if(action==='give'){this.send('give',{id:Number(key),key:p.detail});return true;}
      if(action==='rescue'){this.send('rescue',{id:Number(key)});a.close();return true;}
      if(action==='switch'||action==='new'||action==='restart'||action==='challenge')return true;
      if(a.panel){
        if(action==='remove'&&!p.confirm)return false;
        if(['use','drop','charm','offer','begin','unlock','stay','remove','fly','defend','garden'].includes(action)){
          this.send(action,{key,id});return true;
        }
        if(action==='house'){this.send('house',{key,id});return true;}
        if(action==='tune'){
          this.send('tune',{key:g.object(id).zone,step:/^[0-8]$/.test(key)?Number(key):key});return true;
        }
        if(action==='sleep'){this.send('sleep',{hours:Number(key)});return true;}
        if(action==='make'){
          const recipe=Fog.recipes.find(r=>r.id===key);
          if(recipe&&['营地','家园'].includes(recipe.group)){this.send('stop');a.beginBuild(key);}
          else this.send('craft',{key});
          return true;
        }
        if(action==='takeHoney'||action==='visit'){
          a.close();this.send('visit',{id:action==='visit'?Number(key):id,confirm:action==='takeHoney'});return true;
        }
        if(action==='travel'){if(s.marker)this.send('travel',{point:s.marker});return true;}
        if(action==='deposit'||action==='withdraw'){
          this.send('transfer',{id,key,inward:action==='deposit',all:!!p.all});return true;
        }
        return false;
      }
      if(a.placing&&['build','interact'].includes(action)){
        if(a.ghost&&!a.ghost.why)this.send('build',{key:a.placing,point:a.ghost});
        return true;
      }
      if(['lamp','pulse','wake'].includes(action)){this.send(action);return true;}
      if(action==='stopWalk'){this.send('stop');return true;}
      if(action==='interact'){this.send(s.sleep?'wake':'action',{id:a.hud.near?.id});return true;}
      if(action==='eat')key=Object.keys(s.bag.counts).filter(k=>items[k].effects?.food>0)
          .sort((u,v)=>(s.bag.batches[u]?.[0]?.life??Infinity)-(s.bag.batches[v]?.[0]?.life??Infinity))[0];
      if(action==='eat'||action==='quick'&&(items[key]?.effects||['wood','oil','glimmer','resin','fish','recall','lanternbrew'].includes(key))){
        if(key)this.send('use',{key});else g.note('没有可以直接吃的食物','warn','bread');return true;
      }
      return false;
    }
  }
  Fog.Coop=Coop;
})();
