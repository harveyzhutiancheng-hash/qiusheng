'use strict';
// All menu commands use the same verbs as the room server. Only selections
// (route preview, tabs and keyboard shortcuts) are local to a browser.
Fog.Helm=(()=>{
  const {Ink,Art,Sea,Village:V,items,itemName,Inventory:I}=Fog;
  const {$,art,escape}=Ink;
  const btn=(text,act,id='',style='',disabled=false)=>'<button class="paperButton '+style+'" data-act="'+act+'" data-id="'+id+'" '+(disabled?'disabled':'')+'>'+text+'</button>';
  const row=(...html)=>'<div class="buttonRow">'+html.join('')+'</div>';
  const note=t=>'<p class="aside">'+t+'</p>';
  const specimen=(key,title,sub)=>'<div class="logbook">'+art(key)+'<div><h3>'+title+'</h3><p>'+sub+'</p></div></div>';
  const value=(el,v)=>{if(el.textContent!==String(v))el.textContent=v;};
  const timer=n=>Math.max(0,Math.ceil(n));
  const trade=(g,items,paid={})=>'<div class="hcost">'+Object.entries(items).map(([id,n])=>{
    const need=n-(paid[id]||0),own=g.qty(id);
    return '<span class="'+(own>=need?'enough':'short')+'">'+art(id)+itemName(id)+' '+(need?own+'/'+need:'已交')+'</span>';
  }).join('')+'</div>';
  const seaBtn=(text,id,off=false,style='primary')=>btn(text,'seaOrder',id,style,off);
  const forecast=s=>{
    const e=s.peril,k=e.key||V.forecast(s),a=V.disasters[k];
    return '<div class="forecast">'+art(k)+'<div><b>'+(e.key?a.name+' · 剩 '+timer(e.ends-s.time)+' 秒':e.warned?'预警 · '+timer(e.next-s.time)+' 秒后'+a.name:'下一场异象 · '+a.name)+'</b><p>'+a.hint+'</p></div></div>';
  };
  const portFooter=()=>row(btn('村落','village','','small'),btn('旅人专长','talents','','small'),btn('牧场','pasture','','small'));
  const titleFor=(s,id)=>id==='deep'&&s.sea.done?'雾散':s.sea.seals[id]?'已得潮印':id==='deep'?'潮印 '+Sea.countSeals(s.sea)+'/3':id==='wreck'?Sea.tide(s).low?'舱门已开':'待退潮':'';
  const pages={
    harbor(p){
      const g=p.game,s=p.s,sea=s.sea,a=g.mariner(),n=p.app.net,b=sea.ship,w=Sea.works[sea.stage];
      const land=!a,waiting=Object.keys(sea.crew).length>0,owner=b.helm===Sea.seat(g);
      const tide=Sea.tide(s);
      const banner='<div class="logRibbon"><b>'+(w?'雾钟船坞':land?'雾钟港 · 第 '+(sea.round+1)+' 片海域':a.area==='sea'?(owner?'你在掌舵':'同船伙伴'):Sea.places[a.area].name)+'</b><small>'+tide.seconds+' 秒后'+(tide.low?'涨潮':'退潮')+'</small></div>';
      const chart='<canvas id="seachart" aria-label="航海图，选择一座岛屿"></canvas>';
      const layout=content=>'<div class="chartDesk">'+banner+chart+'</div><div class="shipOrders">'+content+'</div>';
      if(w){
        const can=Object.entries(w.cost).some(([k,v])=>g.qty(k)&&v>(sea.paid[k]||0));
        return layout('<div class="shipwright">'+
          Sea.works.map((work,i)=>'<div class="'+(i===sea.stage?'current':i<sea.stage?'finished':'')+'">'+art(work.id)+
            '<b>'+(i<sea.stage?'✓ ':'')+work.name+'</b></div>').join('<i>›</i>')+'</div>'+
          trade(g,w.cost,sea.paid)+
          row(seaBtn('交材料 · '+w.name,'work.'+w.id,!can||!g.byPort()),btn('搓草绳','craft','rope'))+
          note(g.byPort()?'篝火南边捡木柴，西边木箱里有草绳。队友可以接着补材料。':'先到守灯人营地或潮骨湾造船。')+portFooter());
      }
      const dest=Sea.places[p.detail]?p.detail:sea.done?'port':['reef','wood','ice'].find(k=>!sea.seals[k])||'deep';
      const locked=dest==='deep'&&Sea.countSeals(sea)<3;
      const tag=titleFor(s,dest);
      const dests='<div class="chartStops">'+Object.entries(Sea.places).map(([id,t])=>
        btn((sea.seals[id]?'✓ ':'')+t.name,'seaPick',id,'small '+(dest===id?'active':''))).join('')+'</div>';
      const target=Sea.places[dest];
      const find=sea.finds[dest];
      const bonus=find&&!sea.loot[find.id]?'<small>'+art(find.art)+find.hint+'</small>':'';
      const summary='<p class="seaSummary"><strong>'+target.name+'</strong>　'+(tag?tag+' · ':'')+target.hint+bonus+'</p>';
      if(land){
        return layout(dests+summary+row(seaBtn(waiting?'登船归队':'登上日轮号','board',!g.byPort()||!!s.ritual||!!s.siege),
          seaBtn(sea.beacon>s.time?'灯亮 '+timer(sea.beacon-s.time)+' 秒':'点灯 · 木柴 ×1','light',!g.byPort()||sea.beacon>s.time||!g.qty('wood'),''),
          sea.done&&!waiting?seaBtn('驶向新群岛','reroll',!g.byPort(),''):'')+
          note(!g.byPort()?'从营地、潮骨湾或灯塔旁登船。':s.ritual||s.siege?'先守住营地再出发。':'留守营地也可以点灯，替船员修船、抵挡触腕。')+portFooter());
      }
      const captain=n.people.find(m=>m.seat===b.helm);
      const near=g.closestPort();
      let control='';
      if(a.area==='sea'){
        control=owner?seaBtn(near?.id===dest?(dest==='port'?'卸货回营':dest==='deep'?'唤醒渊主':'靠岸探索'):'驶向'+target.name,
          (near?.id===dest?'act.':'route.')+dest,locked||!!(near?.id===dest&&dest==='deep'&&sea.done)):
          seaBtn('接过船舵','helm',b.handOver>s.time);
      }else control=seaBtn('走回救生圈','go.exit');
      return layout(dests+summary+row(control,btn('回到旅途','close'))+
        note('舵手 '+escape(captain?.name||'你')+' · 船身 '+Math.ceil(b.hp)+'/'+Sea.maxHull(sea)+' · 船材 '+b.spares+' · 潮印 '+Sea.countSeals(sea)+'/3')+
        note('货舱 · '+Sea.cargoText(sea.cargo))+(Object.keys(a.pouch).length?note('待带出 · '+Sea.cargoText(a.pouch)):'')+
        note('点海面或用方向键掌舵，E 互动，F 调帆、寻路或聚光，R 补船。到南边的救生圈回船。')+
        row(btn('旅人专长','talents','','small'),btn('请求救援','evacuate','','text')));
    },
    evacuate(){
      return specimen('lifering','乘救生艇回去？','你会失温并被淋湿。船上还有队友就由他们继续航行。最后一名在线船员撤离会丢失货舱物资，已获得的潮印保留。')+
        row(btn('继续航程','close','','primary'),seaBtn('撤离','retreat',false,'danger'));
    },
    landfall(p){
      const sea=p.s.sea,r=sea.last;
      return specimen(r?.lost?'lifering':sea.done?'abyss':'sloop',r?.lost?'救生艇靠岸了':sea.done?'海雾散尽，日轮归来':'日轮号平安靠岸',
        r?.lost?'船匠已修好帆船。潮印还在，货舱中的物资随浪漂走了。':'物资已卸到初始营地的木箱。装不下的放在木箱旁。')+
        '<div class="catchGrid">'+Object.entries(r?.goods||{}).map(([k,n])=>'<div>'+art(k)+itemName(k)+' ×'+n+'</div>').join('')+'</div>'+
        note('潮印 '+Sea.countSeals(sea)+'/3　·　驱散渊海之主 '+sea.wins+' 次')+
        note('累计掌舵 '+Math.floor(p.s.sailor.miles)+' 米 · 登岛 '+p.s.sailor.landings+' 次 · 获救 '+p.s.sailor.rescues+' 次')+
        row(btn('回到营地','close','','primary'),btn('海图','harbor'),btn('建设村落','village'));
    },
    talents(p){
      const s=p.s,k=s.look,role=V.roles[k],b=s.skills[k],ready=timer(s.skillAt-s.time);
      return specimen(Fog.costume(k,'stand'),Fog.cast[k].name+' · '+b.xp+' 点阅历',Fog.cast[k].skill)+
        '<div class="skillPath"><div class="skillRoot">'+art(role.recipe)+'<b>'+role.active+'</b><small>'+role.desc+'</small></div>'+
        '<div class="skillSplit">'+role.branch.map((branch,i)=>{
          const [name,desc]=branch.split(' · ');
          return '<button data-act="trait" data-id="'+i+'" class="'+(b.path===i?'chosen':'')+'" '+(b.xp<10||b.path!==-1?'disabled':'')+'><b>'+(b.path===i?'✓ ':'')+name+'</b><small>'+desc+'</small></button>';
        }).join('')+'</div></div>'+
        note(b.xp<4?'采集、建造或探索海岛能获得阅历。4 点学会主动技能，10 点可选专长。':
          b.path<0?'10 点阅历可选一项专长。选择后固定，并解锁'+itemName(role.recipe)+'。':'已经掌握专属配方 · '+itemName(role.recipe))+
        row(btn(ready?'休整 '+ready+' 秒':'施展 · '+role.active,'talent','','primary',b.xp<4||!!ready),
        b.path!==-1&&!p.game.mariner()?btn('制作'+itemName(role.recipe),'craft',role.recipe):btn('返回','close'))+
        note('按 Z 快速施展。队友共享效果，冷却 42 秒。每个角色单独积累阅历。');
    },
    village(p){
      const s=p.s,lv=V.level(s);
      return specimen('archway',V.villageNames[lv]+' · '+s.structures.length+' 座建筑',
        ['搭建小屋或一座港湾建筑，点起聚落的第一盏灯。','集齐三种港湾建筑或小屋，建立守灯村。','幼崽长得快了。建齐五种港湾建筑或小屋，修好帆船，升为日轮港。','日轮港落成。新航程自带 5 份船材，幼崽 54 秒长大。'][lv])+
        '<div class="villagePlans">'+V.buildings.map(k=>'<button data-act="craft" data-id="'+k+'">'+art(k)+'<div><b>'+
          itemName(k)+'</b><small>'+(s.structures.some(o=>o.kind===k)?'已建 · ':'')+Fog.costText(Fog.recipes.find(r=>r.id===k).cost)+'</small></div></button>').join('')+'</div>'+
        forecast(s)+row(btn('伙伴牧场','pasture'),btn('航海','harbor','','primary'),btn('营地','camp'));
    },
    pasture(p){
      const g=p.game,s=p.s,n=s.pasture,can=!!g.station('paddock',270);
      return note(!can?'建造牧场并走近它，就能照料伙伴。':n.brood?V.pets[n.brood.id].name+'幼崽 · 还需 '+timer(n.brood.until-s.time)+' 秒':'同类满两只，可用干草 ×2、野山莓 ×2 繁育幼崽。')+
        Object.entries(V.pets).map(([id,pet])=>{
          const count=n.counts[id]||0;
          return '<div class="animalLine">'+specimen(id,pet.name+' ×'+count,pet.info)+row(
            btn('驯养 · '+Fog.costText(pet.cost),'adopt',id,'small',!can||!!I.missing(s.bag,pet.cost)||count>=6),
            btn(s.pet===id?'休息':'随行',s.pet===id?'leavepet':'follow',id,'small primary',!can||!count),
            btn('繁育','breed',id,'small',!can||count<2||!!n.brood||count>=6))+'</div>';
        }).join('')+row(btn('搭建牧场','craft','paddock'),btn('回到旅途','close'));
    }
  };
  function drawChart(p){
    const el=$('seachart');if(!el)return;
    const s=p.s,sea=s.sea,chart=Sea.mapOf(p.game),g=el.getContext('2d');
    const wide=el.clientWidth>=485,W=wide?1152:780,H=wide?408:416;
    el.width=W;el.height=H;
    const u=x=>77+(W-169)*(x+60)/2660,v=y=>H*.49+(H-162)*y/1600;
    const active=p.detail||(!sea.stage?'reef':sea.done?'port':['reef','wood','ice'].find(k=>!sea.seals[k])||'deep');
    const stops=chart.pts.map((q,i)=>({...q,x:u(q.x),y:v(q.y),i}));
    const tint=g.createLinearGradient(0,0,W,H);
    tint.addColorStop(0,'#315958');tint.addColorStop(.48,'#397876');tint.addColorStop(1,'#203d4c');
    g.fillStyle=tint;g.fillRect(0,0,W,H);
    g.globalAlpha=.29;g.globalCompositeOperation='overlay';g.drawImage(Art.images.ground,0,0,W,H);
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    g.strokeStyle='#f4d79027';g.lineWidth=1.5;
    for(let x=0;x<W;x+=55){g.beginPath();g.moveTo(x,0);g.lineTo(x,H);g.stroke();}
    for(let y=0;y<H;y+=55){g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();}
    const rand=Fog.random(893);
    for(let i=0;i<170;i++){
      const x=W*rand(),y=H*rand();
      g.strokeStyle=i%2?'#cbf3cf40':'#1138425c';g.beginPath();
      g.moveTo(x,y);g.quadraticCurveTo(x+8,y-7,x+16,y);g.quadraticCurveTo(x+24,y-7,x+32,y);g.stroke();
    }
    g.strokeStyle='#ffdd97c9';g.setLineDash([6,10]);g.lineWidth=3;
    for(const [i,j] of [[0,4],[0,1],[4,2],[1,2],[1,3],[2,5],[3,5]]){
      const a=stops[i],b=stops[j];g.beginPath();g.moveTo(a.x,a.y);g.quadraticCurveTo((a.x+b.x)/2+35,(a.y+b.y)/2+33,b.x,b.y);g.stroke();
    }
    g.setLineDash([]);Art.icon(g,'compassrose',57,56,78);
    for(const o of stops){
      const pick=active===o.id,r=pick?69:57;
      g.fillStyle=pick?'#fbb34143':'#1c373642';g.strokeStyle=pick?'#ffe29c':'#badac13d';g.lineWidth=pick?3:1;
      g.beginPath();g.ellipse(o.x,o.y+11,r,r*.58,0,0,Math.PI*2);g.fill();g.stroke();
      Art.icon(g,o.art,o.x,o.y-18,2*r);
      g.font='900 '+(wide?27:29)+'px '+Ink.serif;g.textAlign='center';
      g.strokeStyle='#1d2928';g.lineWidth=8;g.lineJoin='round';
      const t=(sea.seals[o.id]?'✓ ':'')+o.name;
      g.strokeText(t,o.x,o.y+59);g.fillStyle=pick?'#ffdd75':'#fff0c9';g.fillText(t,o.x,o.y+59);
    }
    if(Object.keys(sea.crew).length){
      const b=sea.ship,x=Fog.clamp(u(b.x),21,W-22),y=Fog.clamp(v(b.y),23,H-19);
      g.strokeStyle='#722c14';g.lineWidth=5;g.fillStyle='#ffd582';
      g.beginPath();g.arc(x,y,11,0,Math.PI*2);g.fill();g.stroke();
    }
    g.lineWidth=3;g.strokeStyle='#cfaa66';g.strokeRect(7,7,W-14,H-14);
    el.onclick=ev=>{
      const r=el.getBoundingClientRect(),x=(ev.clientX-r.left)*W/r.width,y=(ev.clientY-r.top)*H/r.height;
      const nearest=stops.sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y))[0];
      if(Math.hypot(x-nearest.x,y-nearest.y)<100){p.detail=nearest.id;p.render();}
    };
  }
  function order(app,type,key,arg='',point){
    if(app.net.active){
      app.net.send(type,{key,arg,point});return;
    }
    const g=app.game;
    if(type==='sea')g.seaOrder(key,arg,point?.x,point?.y);
    else g.villageOrder(key,arg);
    app.refresh();app.save();app.dirty=true;
    if(app.panel)app.pages.render();
  }
  function handle(app,action,id=''){
    const g=app.game,a=g.mariner(),sea=g.s.sea;
    if(!g.active||g.s.down||g.s.sleep)return false;
    if(action==='seaPick'){app.pages.detail=id;app.pages.render();return true;}
    if(action==='seaOrder'){
      const [cmd,arg='']=id.split('.');
      if(cmd==='go'){
        app.close();order(app,'sea','go',arg,{x:0,y:0});return true;
      }
      if(cmd==='act')app.close();
      order(app,'sea',cmd,arg);return true;
    }
    if(action==='talent'){
      if(app.panel==='talents')app.close();
      order(app,'village','talent');return true;
    }
    if(['trait','adopt','follow','breed','leavepet'].includes(action)){
      order(app,'village',action==='trait'?'path':action,id);return true;
    }
    if(['harbor','talents','village','pasture','evacuate'].includes(action)){
      if(app.panel===action)app.close();
      else{if(app.placing)app.cancelBuild();app.open(action);}
      return true;
    }
    if(!a)return false;
    if(['map','craft','homestead','travel','camp','toSignal','mark','markSite'].includes(action)){
      app.open('harbor');return true;
    }
    if(['drop','new','switch','look','place'].includes(action)){g.note('回到营地再操作','info','dock');return true;}
    if(!app.panel){
      if(action==='interact'){
        const o=g.nearbySea();
        if(a.area==='sea'&&(!o||o.id==='port'&&sea.ship.helm!==Sea.seat(g)))app.open('harbor');
        else order(app,'sea','act',o?.id||'');
        return true;
      }
      if(action==='lamp'||action==='rotate'){
        if(a.area==='sea')order(app,'sea','fix');else order(app,'village','talent');
        return true;
      }
      if(action==='stopWalk'||action==='pulse'){
        order(app,'sea',action==='pulse'?'pulse':'stop');return true;
      }
      if(action==='quick'&&id&&!items[id]?.effects&&!['glimmer','resin','oil','lanternbrew'].includes(id)){app.open('bag',id);return true;}
    }
    return false;
  }
  function status(app){
    const g=app.game,s=g.s,a=g.mariner(),sea=s.sea,b=sea.ship,duel=sea.battle;
    $('island').classList.toggle('sailing',!!a);
    const map=$('shelf').querySelector('[data-act="map"],[data-act="talents"]');
    const switchTo=a?'talents':'map';
    if(map.dataset.act!==switchTo){
      map.dataset.act=switchTo;map.dataset.tip=a?'旅人专长  K':'岛屿地图  M';
      map.setAttribute('aria-label',a?'旅人专长':'地图');
      value(map.querySelector('span'),a?'专长':'地图');
      value(map.querySelector('kbd'),a?'K':'M');
      Ink.draw(map.querySelectorAll('canvas')[1],a?'honor':'map');
      Ink.draw($('embark').querySelectorAll('canvas')[1],a?'seamap':'sloop');
      value($('embark').querySelector('span'),a?'海图':'航海');
      $('embark').dataset.tip=a?'船员和海图  N':'修船与航海  N';
      $('embark').setAttribute('aria-label',a?'海图':'航海');
    }
    const tool=(el,name,key)=>{
      if(el.getAttribute('aria-label')!==name){
        el.setAttribute('aria-label',name);el.dataset.tip=name+'  '+key;
        value(el.querySelector('kbd'),key);
      }
    };
    if(!a){
      $('badges').hidden=false;$('sweep').classList.remove('gold');
      $('touchAction').setAttribute('aria-label','互动');
      tool($('torch'),'开关提灯','L');tool($('sweep'),'提灯闪光','F');
      Ink.draw($('torch').querySelectorAll('canvas')[1],'lamp');Ink.draw($('sweep').querySelectorAll('canvas')[1],'moth');
      return;
    }
    const sailing=a.area==='sea',shore=!sailing,anchor=g.nearbySea(),atHelm=b.helm===Sea.seat(g);
    const target=sailing?b.goal?.id:null;
    const foe=duel?.id==='deep'?sailing:duel?.id===a.area;
    const tide=Sea.tide(s),wreck=a.area==='wreck',hot=foe&&duel.light>s.time;
    const wait=(sailing||foe)&&a.cool>s.time;
    const warning=sailing&&Object.entries(sea.crew).some(([i,c])=>c.area!=='sea'&&(!app.net.active||app.net.people[i]?.online));
    const name=foe?Sea.enemies[duel.id].name:shore?Sea.places[a.area].name:target?'前往'+Sea.places[target].name:anchor?.name||'雾钟海';
    const progress=foe?duel.hp+'/'+duel.max+(sailing?' · 船 '+Math.ceil(b.hp):''):shore&&wreck?tide.seconds+' 秒后涨潮':shore?'潮印 '+Sea.countSeals(sea)+'/3':'船身 '+Math.ceil(b.hp)+'/'+Sea.maxHull(sea);
    const meter=$('storm');$('region').hidden=true;meter.hidden=false;
    value(meter.querySelector('strong'),name+' · '+progress);
    const touch=navigator.maxTouchPoints||innerWidth<901;
    const prompt=foe?(hot?(touch?'金光已亮 · 点聚光！':'金光已亮 · 按 F 聚光！'):(duel.id==='ice'?'躲进金色暖区':'离开红色预兆')+' · '+timer(duel.at-s.time)+' 秒'):
      wreck?(!sea.loot.wreck0?'先转西南绞盘，打开舱门':tide.seconds<9?'快到南边救生圈！':'取宝后到南边救生圈撤离'):
      shore?(sea.seals[a.area]?'潮印到手 · 南侧回船':a.area==='reef'&&!sea.loot.reef0?'先采红珊瑚，再触碰石碑':a.area==='reef'?'带着潮珠去触碰石碑':'触碰石碑，唤醒守护者'):
      warning?'停船 · 等待岸上伙伴':!atHelm?(touch?'队友掌舵 · 你可以调帆或补船':'队友掌舵 · F 调帆，R 修船'):
      target?'点海面或移动可改变航向':anchor&&anchor.id!=='port'?(touch?'点右下角互动 · 海图可选航线':'按 E 互动 · N 查看海图'):
      (touch?'打开海图选航线 · 调帆加速':'打开海图选航线 · F 调帆');
    value(meter.querySelector('small'),prompt);
    meter.querySelector('meter').value=foe?duel.hp/duel.max:wreck?tide.seconds/45:b.hp/Sea.maxHull(sea);
    $('tutorial').hidden=true;$('waypoint').hidden=true;$('interact').hidden=true;$('badges').hidden=true;
    const label=sailing?anchor?.id==='port'?(atHelm?'回港':'海图'):anchor?.id==='deep'?'唤醒':anchor?'登岛':'海图':anchor?.name||'互动';
    const light=sailing?'repairbox':V.roles[s.look].recipe;
    tool($('torch'),sailing?'修补船身':V.roles[s.look].active,sailing?'R':'Z');
    tool($('sweep'),foe?'金光亮起时聚光':sailing?'调帆加速':'走向下一个目标','F');
    Ink.draw($('torch').querySelectorAll('canvas')[1],light);
    Ink.draw($('sweep').querySelectorAll('canvas')[1],foe?'lamp':sailing?'sail':'seamap');
    $('sweep').classList.toggle('off',!!wait||!!foe&&!hot);
    $('sweep').classList.toggle('gold',!!hot);
    value($('fuel'),sailing?'补船 '+b.spares:s.skillAt>s.time?timer(s.skillAt-s.time)+'秒':'施展');
    value($('sweep').querySelector('span'),wait?timer(a.cool-s.time)+'秒':foe?'聚光':sailing?'调帆':'寻路');
    value($('touchAction').querySelector('span'),label);
    Ink.draw($('touchIcon'),label==='海图'?'seamap':anchor?.art||'compassrose');
    $('touchAction').setAttribute('aria-label',label);
  }
  return {pages,forecast,drawChart,handle,order,status};
})();
