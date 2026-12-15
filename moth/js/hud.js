'use strict';
Fog.Hud=(()=>{
  const {Ink,Inventory:I,Island,dist,clamp,itemName,items,gear,harvest,stages}=Fog;
  const {$,art,draw,trim,escape}=Ink;
  const meterMass=bag=>(Math.round(I.mass(bag)*10)/10).toFixed(1);
  const value=(el,next)=>{if(el.textContent!==String(next))el.textContent=next;};
  const hints={health:'查看状态与当前效果',weather:'天色、气温与潮汐',journal:'追踪雾钟信物  J'};
  const countSlots=()=>{
    const wide=window.innerWidth,h=window.innerHeight;
    if(h<=540&&wide>h)return clamp(Math.floor((wide-242)/Math.min(50,Math.max(39,wide*.064)))-1,4,8);
    return wide<372?5:wide<=680?6:8;
  };
  function freshness(bag,key){
    const left=I.remaining(bag,key);
    if(left==null)return '';
    return '<div class="fresh"><i class="'+(left<.25?'warn':'')+'" style="width:'+Math.ceil(left*100)+'%"></i></div>';
  }
  function slot(bag,key,i='',act='quick',extra=''){
    const num=i!==''?'<small>'+i+'</small>':'';
    const name=key?itemName(key):'空位';
    return '<button aria-label="'+name+'" class="slot '+(key?'':'empty ')+extra+'" data-act="'+act+'" data-id="'+(key||'')+'" '+(key?'':'disabled')+'>'+
      art('slot')+(key?art(key)+num+'<b>'+I.qty(bag,key)+'</b>'+freshness(bag,key):num)+'</button>';
  }
  function flags(g){
    const s=g.s,e=g.env,out=[];
    if(s.peril.key||s.peril.warned){
      const k=s.peril.key||Fog.Village.forecast(s);
      out.push([k,(s.peril.key?'':'将至 · ')+Fog.Village.disasters[k].name]);
    }
    if(s.pet)out.push([s.pet,'']);
    if(s.honors)out.push(['honor',s.honors]);
    if(e.lodge)out.push(['cabin','']);
    if(e.friendly)out.push(['friends','']);
    if(s.charm)out.push([s.charm,'']);
    if(s.hot>0)out.push(['hot',Math.ceil(s.hot)+'s']);
    if(e.heat)out.push(['flame',Math.ceil(s.nodes[e.fire.id].fuel)+'s']);
    if(e.protect)out.push(['beacon','守夜']);
    if(s.animals.some(a=>a.kind==='fox'&&a.fed>s.time))out.push(['fox','同行']);
    return out;
  }
  class Hud{
    constructor(app){
      this.app=app;
      trim($('hud'));this.cache={};this.layout();this.lastTick=0;
      this.reset();
    }
    reset(){
      this.cache={};this.keys=[];this.wasSailing=null;
      for(const k of ['toastStack','notices'])$(k).replaceChildren();
      this.tipOff();
    }
    layout(){this.n=countSlots();delete this.cache.stats;delete this.cache.sky;}
    changed(key,v){
      if(this.cache[key]===v)return false;
      this.cache[key]=v;return true;
    }
    bar(game){
      const s=game.s;
      const pinned=(s.shortcuts||[]).filter(k=>game.qty(k)).slice(0,this.n);
      if(this.changed('pinned',pinned.join(',')+'/'+this.n)){
        const defaults=['berry','wood','fiber','stone','flower','dressing'];
        this.keys=pinned.concat(defaults.filter(k=>!pinned.includes(k))).slice(0,this.n);
      }
      for(let i=0;i<this.n;i++)if(!game.qty(this.keys[i]))this.keys[i]=null;
      const next=Object.keys(s.bag.counts).filter(id=>items[id].weight&&!this.keys.includes(id));
      for(let i=0;i<this.n;i++)if(!this.keys[i]&&next.length)this.keys[i]=next.shift();
      const state=Array.from({length:this.n},(_,i)=>this.keys[i]);
      const key=state.map(k=>k+':'+game.qty(k)+':'+Math.ceil(I.remaining(s.bag,k)*100)).join('|')+'/'+pinned.length;
      if(this.changed('slots',key)){
        $('slots').innerHTML=state.map((id,i)=>slot(s.bag,id,i+1,'quick',i<pinned.length?'favorite':'')).join('');
        trim($('slots'));
      }
      value($('mass'),Math.ceil(I.mass(s.bag))+'/'+game.capacity);
      value($('fuel'),Math.ceil(s.equip.lamp));
      $('torch').classList.toggle('on',s.lantern);
      $('sweep').classList.toggle('off',s.pulse>0||s.equip.lamp<game.costOfPulse);
      value($('sweep').querySelector('span'),s.pulse>0?Math.ceil(s.pulse)+'s':'闪光');
    }
    status(game){
      const s=game.s,e=game.env;
      const stats=['hp','food','spirit','heat','wet','look'].map(k=>Math.ceil(s[k])).join('|');
      if(this.changed('stats',stats)){
        Ink.drawVitals($('vitals').firstElementChild,s);
        $('vitals').setAttribute('aria-label','生命 '+Math.ceil(s.hp)+' 饱食 '+Math.ceil(s.food)+' 心神 '+Math.ceil(s.spirit)+' 体温 '+Math.ceil(s.heat));
      }
      if(this.changed('sky',[e.day,Ink.clock(e.hour),e.temp,e.event].join('-'))){
        Ink.drawSky($('sky').firstElementChild,e);
        $('sky').setAttribute('aria-label',e.season+' 第 '+e.day+' 天 '+Ink.clock(e.hour)+' '+e.temp+' 度');
      }
      if(this.changed('zone',e.zone))value($('zone'),Island.landmarks[e.zone].name);
      const badge=flags(game).map(([a,t])=>'<span>'+art(a)+t+'</span>').join('');
      if(this.changed('badge',badge)){$('badges').innerHTML=badge;trim($('badges'));}
      $('unread').hidden=!s.journal.length||s.read===s.journal[0].msg;
      value($('goal'),s.starfall?.stones.length?'坠星 '+(s.starfall.total-s.starfall.stones.length)+' / '+s.starfall.total+' · 清晨消散':(game.hard?'寒潮 · ':'')+(s.won?'无尽旅途':game.questsDone<3?'雾钟信物  '+game.questsDone+' / 3':'回营地唤醒雾钟'));
      $('region').hidden=!!(s.ritual||s.siege);
      $('storm').hidden=!(s.ritual||s.siege);
      if(s.siege){
        const b=s.siege,fire=s.nodes[b.fire],num=s.animals.filter(a=>a.raider&&!a.gone).length;
        value($('storm').querySelector('strong'),b.next!=null?'第 '+(b.wave+1)+' 波 · '+Math.max(0,Math.ceil(b.next-b.age))+' 秒后':'守营 '+b.wave+'/3 · 影兽 '+num);
        value($('storm').querySelector('small'),'营旗 '+Math.ceil(b.hp)+'　火种 '+Math.ceil(fire.fuel)+' 秒'+(!fire.fuel?' · 快生火':''));
        $('storm').querySelector('meter').value=clamp(b.hp/100);
      }
      if(s.ritual){
        const r=s.ritual,fire=s.nodes[game.world.fire.id];
        const title=r.out?(fire.fuel?'回到营地':'重燃篝火')+' · '+Math.ceil(20-r.out)+' 秒':r.ready?'回到钟楼 · 敲响雾钟':'白灾 · 再守 '+Math.ceil(stages[r.rings]-r.elapsed)+' 秒';
        value($('storm').querySelector('strong'),title);
        value($('storm').querySelector('small'),'钟声  '+r.rings+'/3　火种  '+Math.ceil(fire.fuel)+' 秒');
        $('storm').querySelector('meter').value=clamp(r.elapsed/stages[r.rings]);
      }
    }
    prompts(game){
      const s=game.s,j=s.job,placing=this.app.placing;
      const near=this.app.hover!=null?game.object(this.app.hover):null;
      const o=game.live(near)&&dist(near,s.player)<=near.reach?near:game.nearest();
      const rescue=this.app.net.active&&this.app.net.nearestDown();
      this.near=o;
      $('tutorial').hidden=!!(s.started||placing||j);
      $('journey').hidden=!game.goal?.routeName;
      if(game.goal?.routeName)value($('journey'),'正前往'+game.goal.routeName+'　·　停下');
      $('interact').hidden=!(s.started&&(o||rescue)&&!j&&!placing&&!s.sleep&&!game.goal&&!s.player.walking);
      $('progress').hidden=!['harvest','revive'].includes(j?.kind)&&!s.listening;
      if(!$('progress').hidden)$('progress').firstElementChild.style.width=(s.listening?s.listening.elapsed/3:1-j.left/j.span)*100+'%';
      const fishing=j?.kind==='fish';
      $('fishBar').hidden=!fishing;
      if(fishing)$('fishBar').querySelector('b').style.left=j.phase*50+'%';
      if(o||rescue)value($('interact').querySelector('span'),rescue?'救援 '+rescue.name:game.label(o));
      const key=rescue?'kit':fishing?'net':o?.kind==='shoal'?'fish':o?.kind==='fire'&&s.nodes[o.id]?.fuel?'flame':o?.sprite||o?.kind||'crest';
      const msg=fishing?'收网':o?game.label(o):'互动';
      const short={paddock:'牧场',lighthouse:'航海',archway:'村落',kitchen:'烹饪',depot:'仓库',conservatory:'暖棚',meteor:'拾星',icebox:'冰柜',startree:'星灯',bed:'菜畦',mill:'磨坊',glasshouse:'花房',observatory:'观星',kiln:'地窑',flag:s.siege?'稳固':'守营',fence:'维修',tower:'充能',boar:'驱赶',hutch:'照料',hive:'取蜜',parcel:'拾取',shade:'驱散',fox:o?.fed>s.time?'红狐':'喂食',boat:'交易',hare:'喂食',bell:s.ritual?.ready?'敲钟':'雾钟',arch:'研磨',stag:'供果'};
      value($('touchAction').querySelector('span'),rescue?'救援':(o&&short[o.kind])||msg);
      draw($('touchIcon'),key);
      $('nap').hidden=!s.sleep;
      if(s.sleep)value($('nap').querySelector('strong'),'休憩中　'+Ink.clock(game.env.hour));
      $('buildBar').hidden=!placing;
      $('cargo').hidden=!!placing;$('tools').hidden=!!placing;
      if(placing){
        $('rotate').hidden=!['gate','fence'].includes(placing);
        const ghost=this.app.ghost;
        value($('buildHint'),ghost?.why||(this.app.pinned?'位置已选定，可重新点选':'点选空地放置'+itemName(placing)));
        $('buildBar').querySelector('[data-act="build"]').disabled=!ghost||!!ghost.why;
      }
    }
    waypoint(g){
      const s=g.s,el=$('waypoint');
      const pin=s.ritual?(s.ritual.ready?{...g.world.bell,name:'雾钟'}:{...g.world.fire,name:'营火'}):s.marker;
      const scene=this.app.scene;
      el.hidden=!pin||dist(pin,s.player)<208||!!g.goal?.routeName;
      if(el.hidden)return;
      const p=scene.project(pin.x,pin.y);
      const dx=p.x-scene.w/2,dy=p.y-scene.h*.55;
      const u=Math.min(1,(scene.w/2-72)/Math.max(1,Math.abs(dx)),(scene.h*.41-68)/Math.max(1,Math.abs(dy)));
      el.style.left=scene.w/2+u*dx+'px';el.style.top=scene.h*.55+u*dy+'px';
      el.firstElementChild.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
      value(el.lastElementChild,pin.name+' '+Math.round(dist(s.player,pin)/10)+'m');
    }
    update(force=false){
      const g=this.app.game,t=this.app.scene.t;
      const sailing=!!g.mariner(),change=sailing!==this.wasSailing;
      if(change)this.app.scene.reserveKey=null;
      if(force||change||t-this.lastTick>.09||t<this.lastTick){
        this.lastTick=t;this.status(g);this.bar(g);
      }
      if(sailing){
        this.near=null;
        if(change){
          for(const id of ['buildBar','progress','journey','fishBar','nap'])$(id).hidden=true;
          $('tools').hidden=false;$('cargo').hidden=false;
        }
        Fog.Helm.status(this.app);
      }else{
        if(change)Fog.Helm.status(this.app);
        this.prompts(g);this.waypoint(g);
      }
      this.wasSailing=sailing;
    }
    toast(msg,kind,icon){
      const target=$(this.app.panel?'notices':'toastStack');
      const cap=this.app.panel||window.innerWidth<=680?1:2;
      const last=target.lastElementChild;
      if(last?.dataset.msg===msg)return;
      while(target.childElementCount>=cap)target.firstElementChild.remove();
      const el=document.createElement('div');
      el.className='toast '+kind;el.dataset.msg=msg;el.sent=performance.now();
      el.innerHTML=(icon&&Fog.Art.sprites.has(icon)?art(icon):'')+escape(msg);trim(el);
      target.appendChild(el);
      const life=clamp(msg.length*116,1920,5300);
      setTimeout(()=>{el.classList.add('vanish');setTimeout(()=>el.remove(),350);},life);
    }
    tipOff(){$('tooltip').hidden=true;}
    tip(x,y,title,sub){
      const el=$('tooltip');
      if(!title||this.app.panel||this.app.placing||window.innerWidth<=900){el.hidden=true;return;}
      const body=escape(title)+(sub?'<small>'+escape(sub)+'</small>':'');
      if(this.changed('tip',body))el.innerHTML=body;
      el.hidden=false;
      el.style.left=clamp(x+14,9,innerWidth-el.offsetWidth-8)+'px';
      el.style.top=(y+el.offsetHeight+25>innerHeight?y-16-el.offsetHeight:y+18)+'px';
    }
    controlTip(el,x,y){
      if(!el)return this.tipOff();
      const k=el.dataset.id,act=el.dataset.act;
      if(k&&act==='quick'){
        const effect=Fog.effectText(k);
        this.tip(x,y,itemName(k)+' ×'+this.app.game.qty(k),effect||items[k].info);
      }else this.tip(x,y,act==='pulse'&&!this.wasSailing?'闪光驱散影兽，消耗 '+this.app.game.costOfPulse+' 点灯火  F':el.dataset.tip||hints[act]);
    }
  }
  return Object.assign(Hud,{slot,freshness,meterMass});
})();
