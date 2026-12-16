'use strict';
(() => {
  const {Art,Ink,Hud,Journey,Scene,Island,clamp,dist,items,gear,Inventory}=Fog;
  const {$}=Ink;
  const audio=window.SnowAudio;
  const SAVE='fogbell:2',WINTER='fogbell:winter:2',PREF='fogbell:prefs';
  function load(key){
    try{return JSON.parse(localStorage.getItem(key));}catch{return null;}
  }
  function write(key,value){
    try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
  }
  const seed=()=>Math.floor(Math.random()*2000000000)+16;
  const controls={
    KeyB:'bag',KeyC:'craft',KeyJ:'journal',KeyM:'map',KeyV:'audio',KeyP:'pause',KeyH:'help',
    KeyL:'lamp',KeyF:'pulse',KeyE:'interact',Space:'interact',Escape:'pause',KeyX:'camp',
    KeyQ:'eat',KeyT:'team',KeyG:'homestead',KeyR:'rotate',KeyN:'harbor',KeyK:'talents',KeyZ:'talent'
  };
  class Play {
    constructor(){
      this.prefs={zoom:1,audio:true,...load(PREF)};
      this.key=new Set();this.pad={x:0,y:0};this.pointer=null;this.hover=null;
      this.panel=null;this.placing=null;this.ghost=null;this.scene=null;
      this.failedSave=false;this.temporary=new Map();
      this.hud=new Hud(this);
      this.pages=new Fog.Panels(this);
      this.net=new Fog.Coop(this);
      this.setAudio(this.prefs.audio,false);
      this.start(this.getSlot(this.prefs.mode));
      this.bind();this.net.entry();
      this.render(0);
      this.clock=performance.now();
      this.loop=this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }
    getSlot(mode){
      const key=mode==='winter'?WINTER:SAVE;
      const s=this.temporary.has(key)?JSON.parse(this.temporary.get(key)):load(key);
      return s?.version===2&&Number.isInteger(s.seed)&&s.player&&s.bag?s:null;
    }
    get otherMode(){return this.game.hard?'island':'winter';}
    switchMode(){
      this.save();
      this.prefs.mode=this.otherMode;
      write(PREF,this.prefs);
      this.start(this.getSlot(this.prefs.mode));
      this.save();
      if(!this.panel){
        this.hud.toast(this.game.hard?'寒潮挑战 · 风雪会在午后到来':'深秋启程 · 新的岛屿','info',this.game.hard?'snow':'leaf');
      }
    }
    start(s=null){
      this.clearInput();this.cancelBuild();this.close(false);
      this.hud.reset();
      this.game=new Journey(s?.seed??seed(),s,(type,v)=>this.handle(type,v),this.prefs.mode);
      this.scene=new Scene($('world'),this.game.world);
      this.scene.zoom=this.prefs.zoom;this.resize();
      this.hover=null;
      if(!this.game.active)this.open(s.dead?'loss':'win');
      else if(s?.started)this.open('resume');
    }
    setAudio(on,save=true){
      audio.setEnabled(on);this.prefs.audio=on;
      $('island').classList.toggle('muted',!on);
      document.querySelector('[data-act="audio"]').setAttribute('aria-pressed',String(on));
      if(save)write(PREF,this.prefs);
    }
    save(){
      if(this.net.active)return true;
      const key=this.game.hard?WINTER:SAVE;
      const ok=write(key,this.game.s);
      // File viewers and private tabs can refuse local storage. Keep both
      // voyages independent even then, for the lifetime of this document.
      if(ok)this.temporary.delete(key);
      else this.temporary.set(key,JSON.stringify(this.game.s));
      if(!ok&&!this.failedSave){
        this.failedSave=true;
        this.hud.toast('本机存档不可用，进度只能保留到页面关闭或刷新','warn','book');
      }
      return ok;
    }
    refresh(){
      this.game.env=this.game.weather();this.hud.update(true);
    }
    handle(type,v){
      switch(type){
        case 'note':this.hud.toast(v.msg,v.kind,v.icon);audio.play(v.kind);break;
        case 'sound':audio.play(v);break;
        case 'ouch':audio.play('hurt');break;
        case 'save':this.save();break;
        case 'place':this.beginBuild(v);break;
        case 'end':
          this.save();audio.play(v==='loss'?'lose':'win');this.open(v);break;
        case 'panel':this.open(v.panel,v.focus);break;
        case 'close':this.close();break;
        case 'pulse':case 'float':case 'dust':this.scene.emit(type,v);break;
        case 'dawn':audio.play('dawn');this.hud.toast('第 '+v.day+' 天  ·  '+v.season,'info','sun');break;
        case 'zone':if(innerWidth<681)this.hud.toast(Island.landmarks[v].name,'info','map');break;
      }
    }
    open(kind,focus){
      if(!this.game.active&&!['loss','win','restart','challenge','team','leave'].includes(kind))return;
      if(this.game.s.down&&!['down','leave'].includes(kind))return;
      this.clearInput();
      this.hud.tipOff();
      this.hover=null;
      this.panel=kind;$('hud').inert=true;
      this.pages.show(kind,focus);this.net.menu();
      if(this.game.s.started)this.save();
      if(kind!=='win'&&kind!=='loss')audio.play('open');
      this.dirty=true;
    }
    close(store=true){
      this.panel=null;this.hover=null;this.net.menu();
      $('shade').hidden=true;$('hud').inert=false;
      $('panel').replaceChildren();
      const last=$('notices').lastElementChild;
      if(last&&performance.now()-last.sent<110)$('toastStack').append(last);
      $('notices').replaceChildren();
      this.dirty=true;
      if(store&&this.game){this.refresh();this.save();}
    }
    resize(){
      this.scene.resize();this.scene.camera(this.game.s.player.x,this.game.s.player.y);
      this.hud.layout();this.hud.update(true);
      this.dirty=true;
      if(this.panel==='map')this.pages.chart?.repaint();
      if(this.panel==='harbor')Fog.Helm.drawChart(this.pages);
    }
    zoom(z){
      this.prefs.zoom=this.scene.zoom=clamp(z,.78,1.38);
      write(PREF,this.prefs);this.resize();
    }
    beginBuild(id){
      this.close();
      this.placing=id;this.pinned=false;this.side=false;
      const p=this.game.s.player;
      let spot=null;
      const scene=this.scene;
      for(let r=134;r<432&&!spot;r+=14){
        const steps=Math.ceil(r*Fog.tau/26);
        for(let a=0;a<steps;a++){
          const theta=a*Fog.tau/steps;
          const pos={x:Math.round(p.x+r*Math.cos(theta)),y:Math.round(p.y+r*Fog.depth*Math.sin(theta))};
          const b=scene.project(pos.x,pos.y);
          if(b.x<46||b.x>scene.w-46||b.y<85||b.y>scene.h-59)continue;
          if(!this.game.placement(id,pos)){spot=pos;break;}
        }
      }
      this.aim(spot||p);
      this.hud.update(true);
    }
    aim(pos){
      if(!this.placing)return;
      const o=this.game.blueprint(this.placing,{x:pos.x,y:pos.y,side:this.side});
      this.ghost={id:this.placing,x:o.x,y:o.y,side:!!o.side,why:this.game.placement(this.placing,o)};
    }
    afterBuild(id){
      if(this.game.isModule(id)&&!this.game.reason(id)&&this.ghost){
        const {x,y,side}=this.ghost;
        const step=side?{x,y:y+83}:{x:x+112,y};
        this.aim(step);this.pinned=true;
      }else this.cancelBuild();
      this.refresh();
    }
    cancelBuild(){this.placing=null;this.ghost=null;this.pinned=false;}
    act(action,key){
      const g=this.game,s=g.s;
      if(Fog.Helm.handle(this,action,key))return;
      if(action==='homestead'){if(!this.panel)this.open('craft','floor');return;}
      if(action==='rotate'){
        if(this.placing&&this.ghost&&['fence','gate'].includes(this.placing)){
          this.side=!this.side;
          this.aim({x:this.ghost.x+(this.side?56:-56),y:this.ghost.y+(this.side?-41.5:41.5)});
          this.pinned=true;this.hud.update(true);
        }
        return;
      }
      if(this.net.handle(action,key))return;
      if(action==='audio'){this.setAudio(!this.prefs.audio);audio.play('click');if(this.panel)this.pages.render();return;}
      if(this.panel){
        const modal=['bag','craft','map','journal','camp','help'];
        if(action==='close'||action==='pause'||modal.includes(action)&&this.panel===action){
          if(!this.game.active){
            if(['restart','challenge','team','leave'].includes(this.panel))this.open(s.dead?'loss':'win');
            return;
          }
          if(this.panel==='restart'||this.panel==='challenge')return this.open('pause');
          this.close();return;
        }
        if(modal.includes(action))return this.open(action,key);
        this.pages.act(action,key);return;
      }
      if(s.sleep){if(action==='wake'||action==='interact')g.wake();else if(action==='pause')this.open('pause');return;}
      if(this.placing){
        if(action==='pause'||action==='cancelBuild')return this.cancelBuild();
        if(action==='build'||action==='interact'){
          if(this.ghost&&g.build(this.placing,this.ghost))this.afterBuild(this.placing);this.refresh();return;
        }
        this.cancelBuild();
      }
      switch(action){
        case 'pause':case 'help':case 'bag':case 'craft':case 'journal':case 'map':
        case 'camp':case 'health':case 'weather':this.open(action,key);return;
        case 'stopWalk':g.halt();break;
        case 'lamp':g.light();break;
        case 'pulse':g.burst();break;
        case 'interact':
          if(!s.job&&this.hud.near&&g.live(this.hud.near)&&dist(s.player,this.hud.near)<=this.hud.near.reach)g.interact(this.hud.near);
          else g.action();
          break;
        case 'eat':{
          const k=Object.keys(s.bag.counts).filter(i=>items[i].effects?.food>0).sort((a,b)=>(s.bag.batches[a]?.[0]?.life??Infinity)-(s.bag.batches[b]?.[0]?.life??Infinity))[0];
          if(k)g.use(k);else g.note('没有可以直接吃的食物','warn','bread');break;
        }
        case 'quick':
          if(!key)return;
          if(items[key]?.effects||['resin','oil','wood','glimmer','fish','recall','lanternbrew'].includes(key))g.use(key);
          else this.open('bag',key);break;
      }
      this.refresh();
    }
    hit(point,touch=false){
      const a=this.scene.items;
      if(!a)return;
      const g=this.game;
      let best=null,score=Infinity;
      for(let i=a.length-1;i>=0;i--){
        const copy=a[i];
        if(copy.id==null||!g.live(copy))continue;
        const o=g.object(copy.id);
        if(!o)continue;
        const dx=Math.abs(point.x-o.x),dy=point.y-o.y;
        const f=Art.sprites.get(o.sprite||o.kind);
        const h=o.h;
        // A tap on the upper canopy or outer branches should reach the
        // ground or a resource behind them. Keep the trunk easy to select.
        const tree=Island.trunks.has(o.kind)&&h>150;
        if(tree&&dy< -h*.54)continue;
        const half=tree?o.rx*1.15:f?f.ratio*h*.44:49;
        const extra=touch?14/this.scene.scale:7;
        if(dx>Math.max(23,half)+extra||dy>h*(1-o.pivot)+extra||dy< -h*o.pivot-extra)continue;
        const nx=dx/(half+extra),ny=Math.abs(dy+h*(o.pivot-.5))/(h*.56+extra);
        const d=nx*nx+ny*ny;
        if(d>1.25)continue;
        const rate=d+(h>243?.15:0)+(dy< -114?.17:0);
        if(rate<score){score=rate;best=o;}
      }
      return best;
    }
    target(x,y,touch,click){
      if(this.panel||this.game.s.sleep)return;
      if(this.game.mariner())return Fog.Ocean.target(this,x,y,click);
      const pos=this.scene.unproject(x,y);
      if(this.placing){
        if(click||(!this.pinned&&!touch))this.aim(pos);
        if(click)this.pinned=true;
        this.hud.update(true);return;
      }
      const o=this.hit(pos,touch);
      if(click){
        if(this.net.active){
          if(this.game.s.job?.kind==='fish')this.net.send('catch');
          else this.net.send('go',{point:pos,id:o?.id});
        }else if(this.game.s.job?.kind==='fish')this.game.catchFish();
        else this.game.go(pos,o);
        this.hover=null;this.hud.tipOff();this.refresh();
      }else if(!touch){
        this.hover=o?.id;
        $('world').style.cursor=o?'pointer':'default';
        if(o)this.hud.tip(x,y,this.game.label(o),this.game.hint(o));else this.hud.tipOff();
      }
    }
    bind(){
      window.addEventListener('resize',()=>this.resize());
      window.addEventListener('pagehide',()=>{if(this.game.s.started)this.save();});
      const pause=()=>{
        this.clearInput();
        if(this.game.s.started&&!this.panel&&this.game.active){this.open('resume');this.save();}
      };
      document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
      window.addEventListener('blur',pause);
      window.addEventListener('contextmenu',e=>{if(!$('panel').contains(e.target))e.preventDefault();});
      window.addEventListener('keydown',e=>{
        if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
        if(e.target.tagName==='INPUT'){
          if(e.code==='Escape'){e.target.blur();this.act('close');}
          if(e.code==='Enter'&&this.panel==='team'&&!this.net.active)this.act($('codeInput').value?'joinTeam':'createTeam');
          return;
        }
        const code=e.code;
        if(code==='Tab')return;
        if(code==='Enter'&&document.activeElement?.tagName==='BUTTON')return;
        if(!controls[code]&&!/^(Key[WASD]|Shift|Arrow|Digit|Equal|Minus|Enter)/.test(code))return;
        e.preventDefault();if(e.repeat)return;
        audio.unlock();this.hud.tipOff();this.hover=null;
        if(controls[code])return this.act(controls[code]);
        if(code==='Enter'&&this.placing)return this.act('build');
        if(this.panel)return;
        if(code==='Equal'||code==='Minus')return this.zoom(this.prefs.zoom+(code==='Equal'?.1:-.1));
        if(code.startsWith('Digit'))return this.act('quick',this.hud.keys[Number(e.key)-1]);
        this.key.add(code);
      });
      window.addEventListener('keyup',e=>this.key.delete(e.code));
      document.addEventListener('pointerdown',()=>audio.unlock(),true);
      $('island').addEventListener('click',e=>{
        if(e.target===$('shade'))return this.act('close');
        const b=e.target.closest('button[data-act]');
        if(!b||b.disabled||this.panel&&!$('panel').contains(b)&&b.dataset.act!=='leaveTeam')return;
        if(e.detail)b.blur();
        this.hud.tipOff();
        this.act(b.dataset.act,b.dataset.id);
      });
      $('hud').addEventListener('pointermove',e=>{
        if(e.pointerType==='mouse')this.hud.controlTip(e.target.closest('[data-act]'),e.clientX,e.clientY);
      });
      $('hud').addEventListener('pointerleave',()=>this.hud.tipOff());
      const c=$('world');
      c.addEventListener('pointermove',e=>{
        if(e.pointerType==='mouse'||this.placing)this.target(e.clientX,e.clientY,e.pointerType!=='mouse',false);
      });
      c.addEventListener('pointerleave',()=>{this.hud.tipOff();this.hover=null;});
      c.addEventListener('pointerdown',e=>{
        if(e.button===2){if(this.game.mariner())return this.act('stopWalk');if(this.placing)this.cancelBuild();else if(this.net.active)this.net.send('stop');else{this.game.halt();this.game.clearJob();}return;}
        if(e.button===0)this.target(e.clientX,e.clientY,e.pointerType!=='mouse',true);
      });
      c.addEventListener('wheel',e=>{
        e.preventDefault();if(!this.panel&&!this.placing)this.zoom(this.prefs.zoom-clamp(e.deltaY/570,-.105,.105));
      },{passive:false});
      const pad=$('pad');
      const steer=e=>{
        if(e.pointerId!==this.pointer)return;
        const r=pad.getBoundingClientRect(),x=e.clientX-r.x-r.width*.5,y=e.clientY-r.y-r.height*.5;
        const max=r.width*.3,d=Math.hypot(x,y);
        // Enter the sprint ring before the thumb leaves the pad. Leave it
        // farther in so small movements at the edge do not toggle sprint.
        const sprint=d>r.width*(this.pad.sprint?.36:.41);
        this.pad=d<max*.09?{x:0,y:0}:{x:x/Math.max(d,max),y:y/Math.max(d,max),sprint};
        pad.classList.toggle('sprinting',sprint);
        $('stick').style.transform='translate('+max*this.pad.x+'px,'+max*this.pad.y+'px)';
      };
      pad.onpointerdown=e=>{this.pointer=e.pointerId;pad.setPointerCapture(e.pointerId);steer(e);};
      pad.onpointermove=steer;
      pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(e.pointerId===this.pointer)this.clearStick();};
    }
    clearStick(){
      this.pointer=null;this.pad={x:0,y:0};$('stick').style.transform='';
      $('pad').classList.remove('sprinting');
    }
    clearInput(){this.key.clear();this.clearStick();}
    drive(){
      if(this.pointer!==null)return this.pad;
      const k=this.key,held=(a,b)=>Number(k.has(a)||k.has(b));
      return {x:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),y:held('KeyS','ArrowDown')-held('KeyW','ArrowUp'),sprint:held('ShiftLeft','ShiftRight')};
    }
    render(dt){
      if(this.game.mariner())Fog.Ocean.draw(this,dt);
      else{
        this.scene.seaFrame=null;
        this.scene.draw(this.game.s,this.game.env,dt,{people:this.net.others().filter(a=>!a.area),self:this.net.active?this.net.people[this.net.seat]:null,
          hover:this.hover,target:this.game.goal,ghost:this.ghost,openChest:this.panel==='chest'?this.pages.focus:null});
      }
      this.hud.update();this.dirty=false;
    }
    loop(now){
      const dt=clamp((now-this.clock)/1000,0,.14);this.clock=now;
      const g=this.game;
      if(!document.hidden){
        if(this.net.active)this.net.update(dt,this.panel?{x:0,y:0}:this.drive());
        if(!this.panel){
          const drive=this.drive();
          if(!this.net.active&&dt>0){
            // At 30 fps a 33.4 ms frame used to end with an almost empty
            // tick, switching the moving character back to the idle pose.
            const steps=Math.ceil(dt*30);
            for(let i=0;i<steps&&!this.panel;i++)g.tick(dt/steps,drive);
          }
          if(this.placing&&this.ghost)this.aim(this.ghost);
          this.render(dt);
        }else if(this.dirty)this.render(0);
        const e=g.env;
        const sailor=g.mariner(),boat=g.s.sea.ship;
        audio.update({night:e.night,wind:e.wind,fire:sailor?0:clamp(1-e.fireD/390),
          surf:sailor?.area==='sea'?.42+Math.hypot(boat.vx,boat.vy)/475:sailor?.51:0,
          walking:(sailor||g.s.player).walking,paused:!!this.panel});
      }
      requestAnimationFrame(this.loop);
    }
  }
  async function boot(){
    try{
      const messages=['守灯人正在渡海','给营地添一把柴','把驿站标在地图上','等一场流星雨'];
      await Art.load(u=>{
        document.querySelector('.intro i').style.width=u*100+'%';
        document.querySelector('.intro p').textContent=messages[Math.min(3,Math.floor(u*4))]+'　'+Math.round(u*100)+'%';
      });
      Fog.play=new Play();
      $('hud').hidden=false;$('loading').hidden=true;window.READY=true;
    }catch(err){
      console.error(err);
      document.querySelector('.intro p').textContent='岛屿加载失败，请刷新重试。';
    }
  }
  boot();
})();
