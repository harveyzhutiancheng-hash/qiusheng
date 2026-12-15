'use strict';
Fog.Panels=(()=>{
  const {Ink,Art,Island,Inventory:I,items,gear,labels,itemName,siteNames,recipes,quest,trades,costText,effectText,dist,day,hour,clamp}=Fog;
  const {$,art,trim,clock,escape,timeLeft}=Ink;
  const {slot,meterMass}=Fog.Hud;
  const titles={harbor:'日轮号',talents:'旅人专长',village:'港湾村落',pasture:'伙伴牧场',landfall:'归航手记',evacuate:'离开航程',garden:'照料菜畦',team:'守灯人小队',leave:'离开小队',down:'等待救援',cabin:'林间小屋',flag:'守营挑战',post:'天际驿站',craft:'制作',bag:'行囊',map:'雾钟岛',journal:'守灯人手记',camp:'我的营地',health:'身体状况',
    weather:'天色与潮汐',crate:'遗珍箱',hive:'野蜂巢',chest:'储物箱',tent:'歇脚',bell:'雾钟',pause:'旅途暂停',help:'荒野生存',
    resume:'欢迎回来',win:'长夜将尽',loss:'灯火已熄',restart:'新的旅程',challenge:'切换旅程'};
  const icons={hp:'heart',food:'bread',heat:'thermometer',spirit:'eye',wet:'rain'};
  const source={
    shard:'夜里在地图上标记坠星，天亮之前赶去拾取',starfruit:'将星晶种进菜畦，或在天亮前收齐坠星',
    wheat:'风铃原割金色麦穗',peach:'在桃云谷摘云桃',frostflower:'星落台的蓝色花丛',basalt:'地质锤开采烬石滩的红纹岩石',cotton:'风铃原采集或在兔舍收取',ore:'在星落台用地质锤采黑铁矿',amber:'在桃云谷寻找金黄色晶簇',coal:'在烬石滩锯焦木',water:'在水井里打水',plank:'靠近工作台，用两份木柴加工',ingot:'在熔炉边用矿石和焦炭冶炼',cloth:'在织机边用绒棉织成',
    salt:'退潮时在潮骨湾浅滩拾取',honey:'在铜叶谷的空心树桩取蜜，夜晚或雨中更安全',
    wood:'拾取枯枝，或用手锯锯树',fiber:'割干草或采芦苇',stone:'捡碎石，或用地质锤采石',flower:'采集野生月白花',
    carrot:'拔野胡萝卜或在菜畦收获',berry:'在莓丛里采集',mushroom:'在林下找棕色蘑菇',fish:'做一张捞鱼网，到鱼群旁收网',
    crystal:'用地质锤开采霜石岭的蓝色晶簇',glimmer:'在黑杉林或雾苇泽采夜光菇',rope:'用两份干草搓绳',
    seed:'拔胡萝卜能得到种子',rot:'食物过期后变成腐殖土',dried:'在晾晒架上挂鱼，晴天等 72 秒',
    resin:'用手锯锯松树',oil:'夜光菇和松脂各一份'
  };
  const button=(label,action,key='',cls='',disabled=false)=>'<button class="paperButton '+cls+'" data-act="'+action+'" data-id="'+key+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
  const primary=(label,act,key='',disabled=false)=>button(label,act,key,'primary',disabled);
  const row=(...buttons)=>'<div class="buttonRow">'+buttons.join('')+'</div>';
  const note=msg=>'<p class="aside">'+msg+'</p>';
  const section=(h,p)=>'<div class="extract"><strong>'+h+'</strong><p>'+p+'</p></div>';
  const mainArt=(k,cls='')=>'<div class="specimen '+cls+'">'+art(k)+'</div>';
  function ingredients(game,cost){
    return '<div class="ingredients">'+Object.entries(cost).map(([key,n])=>{
      const q=game.qty(key);
      return '<button data-act="material" data-id="'+key+'" class="'+(q<n?'lacking':'')+'">'+art(key)+'<span>'+itemName(key)+' <b>'+q+'/'+n+'</b></span></button>';
    }).join('')+'</div>';
  }
  function tabs(list,current,act='tab'){
    return '<div class="tabs">'+list.map(k=>button(k,act,k,k===current?'active':'')).join('')+'</div>';
  }
  function listItem(selected,key,title,hint,act,status=''){
    return '<button class="listItem '+(selected?'selected':'')+'" data-act="'+act+'" data-id="'+key+'">'+art(key)+
      '<div><b>'+title+'</b><small>'+hint+'</small></div>'+status+'</button>';
  }
  function describePlace(o,s){
    const n=s.nodes[o.id];
    if(o.kind==='conservatory')return n.ready?(n.ready<=s.time?'已成熟':Math.ceil(n.ready-s.time)+' 秒'):'等待播种';
    if(n.stock!=null)return '已储备 '+n.stock+' 份';
    if(n.charge!=null)return '剩余 '+n.charge+' 次';
    if(n.strength!=null)return n.broken?'待修复':n.open?'敞开':'耐久 '+Math.ceil(n.strength);
    if(o.kind==='hutch')return n.feed===null?'等待投喂':n.feed===0?'可收获':Math.ceil(n.feed)+' 秒';
    if(n.fuel!=null)return Math.ceil(n.fuel)+' 秒燃料';
    if(n.dry)return n.dry.length?n.dry.some(a=>!a)?'可收获':'还需 '+Math.ceil(Math.min(...n.dry))+' 秒':'还没挂鱼';
    if(o.kind==='bed')return n.crop==null?'未播种':itemName(n.plant||'carrot')+' '+Math.floor(clamp(n.crop/140)*100)+'%';
    if(n.store)return meterMass(n.store)+' / '+Fog.volume(o);
    return '可用';
  }
  function sketchPaper(c){
    const w=Math.ceil(c.clientWidth*1.6),h=Math.ceil(c.clientHeight*1.6);
    if(!w||!h||c.width===w&&c.height===h)return;
    c.width=w;c.height=h;
    const g=c.getContext('2d'),r=Fog.random(819);
    const f=Art.sprites.get('scroll');
    g.beginPath();g.moveTo(7,12);
    for(let x=11;x<w-8;x+=r.int(4,18))g.lineTo(x,r.range(2,9));
    for(let y=7;y<h-6;y+=r.int(4,18))g.lineTo(w-r.range(2,9),y);
    for(let x=w-12;x>6;x-=r.int(4,18))g.lineTo(x,h-r.range(2,9));
    for(let y=h-7;y>7;y-=r.int(4,18))g.lineTo(r.range(2,9),y);
    g.closePath();g.fillStyle='#efd69c';g.fill();g.strokeStyle='#3d210f';g.lineWidth=5;g.stroke();g.clip();
    g.drawImage(f.img,(f.x+70)*f.sx,(f.y+66)*f.sy,(f.w-133)*f.sx,(f.h-132)*f.sy,0,0,w,h);
    g.fillStyle='#f7dfaa55';g.fillRect(0,0,w,h);
    const vignette=g.createRadialGradient(w/2,h/2,h*.16,w/2,h/2,Math.hypot(w,h)/2);
    vignette.addColorStop(0,'#ffedcc2e');vignette.addColorStop(.7,'#baa65b05');vignette.addColorStop(1,'#59240591');
    g.fillStyle=vignette;g.fillRect(0,0,w,h);
    for(let k=0;k<65;k++){
      g.strokeStyle='rgba(94,46,11,'+(.063-k*.001)+')';g.lineWidth=1.5;g.strokeRect(k,k,w-k*2,h-k*2);
    }
    g.strokeStyle='#743b18b3';g.lineWidth=2;g.strokeRect(18,18,w-36,h-36);g.lineWidth=1;g.strokeRect(23,23,w-46,h-46);
    for(const x of [19,w-19])for(const y of [19,h-19]){
      g.save();g.translate(x,y);g.rotate(Math.PI/4);
      g.fillStyle='#693b19';g.fillRect(-7,-7,14,14);g.fillStyle='#dca64e';g.fillRect(-4,-4,8,8);g.restore();
    }
  }
  class Panels{
    constructor(app){
      this.app=app;this.chart=null;this.el=$('panel');
      this.observer=new ResizeObserver(()=>{const c=$('page');if(c)sketchPaper(c);});
      this.observer.observe(this.el);
    }
    get game(){return this.app.game;}
    get s(){return this.game.s;}
    show(kind,focus){
      this.kind=kind;this.focus=focus;this.detail='';this.confirm=false;this.tab='';
      const s=this.s;
      if(kind==='craft'){
        const r=recipes.find(o=>o.id===focus)||recipes[0];
        this.detail=r.id;this.tab=r.group;
      }else if(kind==='bag'){
        this.tab='物资';this.detail=focus||Object.keys(s.bag.counts)[0];
      }else if(kind==='journal'){
        this.tab='雾钟';s.read=s.journal[0]?.msg;
        this.detail=quest.find(q=>!s.quests[q.id])?.id||'chime';
      }else if(kind==='camp'){
        this.focus=focus??this.game.world.fire.id;
      }else if(kind==='help')this.tab='入门';
      this.render(true);
    }
    render(first=false){
      const k=this.kind;
      const g=this.game,s=g.s;
      const el=this.el,scroll=el.querySelector('.body')?.scrollTop||0;
      const sub=el.querySelector('.picker')?.scrollTop||0;
      const name=this.app.net.active&&k==='pause'?'小队旅途':trades[k]?.name||titles[k];
      const body=Fog.Helm.pages[k]?Fog.Helm.pages[k](this):trades[k]?this.offer():this[k]();
      const close=['loss','win','down'].includes(k)?'':'<button class="exit" aria-label="关闭" data-act="close">'+art('medal')+'<span>×</span></button>';
      el.className=k+(trades[k]?' exchange':'');
      el.innerHTML='<canvas id="page" aria-hidden="true"></canvas><header>'+art('plaque')+'<h2 id="panelTitle">'+name+'</h2></header>'+close+
        '<div class="body">'+body+'</div>';
      trim(el);$('shade').hidden=false;
      sketchPaper($('page'));
      if(k==='harbor')Fog.Helm.drawChart(this);
      if(k==='map')this.chart=new Fog.Chart(this.app,$('chart'));
      if(!first){
        el.querySelector('.body').scrollTop=scroll;
        if(el.querySelector('.picker'))el.querySelector('.picker').scrollTop=sub;
      }
      if(first&&k==='craft')el.querySelector('.selected')?.scrollIntoView({block:'nearest'});
    }
    craft(){
      const g=this.game,s=this.s;
      const r=recipes.find(o=>o.id===this.detail),why=g.reason(r.id);
      const list=recipes.filter(a=>a.group===this.tab);
      const canBuild=r.group==='营地'||r.group==='家园';
      const pick=list.map(a=>{
        const why=g.reason(a.id),status=s.equip[a.id]?(gear[a.id][1]?'剩 '+s.equip[a.id]+' 次':'已穿戴'):why||'可以制作';
        return listItem(a.id===r.id,a.id,a.title,status,'select',why?'':'<i class="dot"></i>');
      }).join('');
      return tabs(['随身','营地','家园','穿戴','烹饪'],this.tab)+
        '<div class="columns"><div class="picker">'+pick+'</div><article class="details">'+
        mainArt(r.id)+'<h3>'+r.title+'</h3><p>'+r.desc+'</p>'+ingredients(g,r.cost)+
        (r.need?note('需要'+Fog.stations[r.need]):'')+
        (why?note(why):'')+row(primary(canBuild?'选择位置':'制作', 'make',r.id,!!why))+
        '</article></div>'+row(button('打开行囊','bag'),button('我的营地','camp'));
    }
    bag(){
      const g=this.game,s=g.s;
      const tabbar=tabs(['物资','装备','遗珍'],this.tab);
      if(this.tab==='遗珍'){
        const id=Fog.charms[this.detail]?this.detail:(s.charm||'emberwing'),c=Fog.charms[id],worn=s.charm===id,collected=s.kept[id];
        const list=Object.entries(Fog.charms).map(([key,o])=>listItem(key===id,key,o.name,s.charm===key?'佩戴中':s.kept[key]?'已收集':o.place,'select')).join('');
        return tabbar+'<div class="columns"><div class="picker">'+list+'</div><article class="details">'+mainArt(id)+
          '<h3>'+c.name+'</h3><p>'+c.info+'</p>'+(collected?note('靠近火光可以更换，仅一件生效。'):ingredients(g,c.cost))+
          row(collected?primary(worn?'已佩戴':'佩戴','charm',id,worn||!g.weather().heat):primary('标记'+c.place+'的遗珍箱','markSite',g.world.keepsakes[id].id))+
          '</article></div>'+row(button('打开地图','map'));
      }
      const isEquip=this.tab==='装备';
      const available=isEquip?Object.keys(s.equip):Object.keys(s.bag.counts);
      const key=available.includes(this.detail)?this.detail:available[0];
      const grid=available.map(k=>{
        if(isEquip)return '<button class="slot '+(key===k?'selected':'')+'" data-act="select" data-id="'+k+'">'+art('slot')+art(k)+'<b>'+(gear[k][1]?Math.ceil(s.equip[k]):'✓')+'</b></button>';
        return slot(s.bag,k,'','select',key===k?'selected':'');
      }).join('');
      let detail='<p>行囊空了。</p>';
      if(key&&isEquip){
        const [name,max,desc]=gear[key];
        detail=mainArt(key)+'<h3>'+name+'</h3><p>'+desc+'</p>'+note(max?(key==='lamp'?'灯火 ':'可用次数 ')+Math.ceil(s.equip[key])+' / '+max:'已穿戴，持续生效')+
          (key==='lamp'&&!g.mariner()?row(primary(s.lantern?'熄灯':'点亮','use',key)):note('与目标互动时会自动使用'));
      }else if(key){
        this.detail=key;
        const it=items[key],q=g.qty(key),text=effectText(key);
        const verb=g.mariner()&&!it.effects&&!['lanternbrew','glimmer','resin','oil'].includes(key)?'':({lanternbrew:'加满提灯',recall:'立刻回营',water:'喝水',kit:'急救',tonic:'服用',wood:'添柴',glimmer:'加灯油',resin:'加灯油',oil:'加灯油',flower:'闻花',fish:'烤鱼',dressing:'包扎',tea:'喝茶'})[key]||(it.effects?'吃一份':'');
        const life=s.bag.batches[key]?.[0].life/(g.env.season==='长夏'?1.55:g.env.season==='寒冬'?.7:1);
        detail=mainArt(key)+'<h3>'+it.name+' ×'+q+'</h3><p>'+it.info+'</p>'+
          (life?note('按当前天气，约 '+timeLeft(life)+' 后变质'):'')+
          (text?'<p class="effect">'+text+'</p>':'')+
          row(verb?primary(verb,'use',key):'',g.mariner()?'':it.weight?button('放下 1 份','drop',key):button('查看线索','journal'))+
          (it.weight&&this.app.net.active?row(...this.app.net.others().filter(a=>!a.down&&a.area===(g.mariner()?.area||'')&&dist(g.mariner()||s.player,s.sea.crew[a.seat]||a.player)<=220).map(a=>button('递给'+escape(a.name),'give',a.seat,'small'))):'')+
          (it.weight?row(button(s.shortcuts?.includes(key)?'取消置顶':'置顶到快捷栏','favorite',key,'text')):'');
      }
      return tabbar+
        '<div class="columns"><div class="picker"><div class="weight">'+art('pack')+'负重 '+meterMass(s.bag)+' / '+g.capacity+'</div><div class="grid">'+grid+'</div>'+
        note(isEquip?'随身工具会自动使用。':'绿线代表新鲜度。常用物品可以置顶到快捷栏。')+'</div><article class="details">'+detail+'</article></div>'+
        row(button('去制作','craft'),button('我的营地','camp'));
    }
    camp(){
      const g=this.game,s=g.s;
      const all=[g.world.fire,g.world.chest,...s.structures];
      const o=all.find(a=>a.id===this.focus)||all[0];
      const far=dist(s.player,o)>o.reach;
      const list=all.map(a=>'<button class="listItem '+(a===o?'selected':'')+'" data-act="site" data-id="'+a.id+'">'+
        art(a.kind)+'<div><b>'+itemName(a.kind)+'</b><small>'+describePlace(a,s)+' · '+Math.round(dist(s.player,a)/10)+' 米</small></div></button>').join('');
      const desc=recipes.find(r=>r.id===o.kind)?.desc;
      return '<div class="columns"><div class="picker">'+list+'</div><article class="details">'+
        mainArt(o.kind)+'<h3>'+itemName(o.kind)+'</h3><p>'+desc+'</p>'+note(describePlace(o,s))+
        row(far||o.kind==='floor'?primary('标记地点','markSite',o.id):primary(g.label(o),'visit',o.id))+
        (o.built&&!far?row(button(this.confirm?'确认拆除':'拆除','remove',o.id,this.confirm?'danger':'')):'')+
        (this.confirm?note('拆除后只返还部分材料。'):'')+'</article></div>'+row(button('营地制作','craft','bench'),primary('港湾村落','village'),button('岛屿地图','map'));
    }
    garden(){
      const g=this.game,o=g.object(this.focus);
      if(!o)return note('菜畦已经拆除了。');
      const n=g.node(o),name=n.plant||'carrot';
      if(n.crop==null)return '<p class="preface">选一份种苗 · 成熟后全队都能收取</p><div class="seedpots">'+Object.entries(Fog.crops).map(([key,c])=>{
        const have=g.qty(c.input);
        return '<button data-act="garden" data-id="'+key+'" '+(!have?'disabled':'')+'>'+art(key)+
          '<strong>'+itemName(key)+'</strong><small>'+itemName(c.input)+' '+have+'/1</small><small>约 '+c.span+' 秒</small></button>';
      }).join('')+'</div>'+note('雨天、水井和花房能缩短生长时间。下雨时记得回来收菜。');
      const full=n.crop>=140;
      return mainArt(name)+'<h3>'+itemName(name)+' · '+Math.floor(clamp(n.crop/140)*100)+'%</h3>'+
        '<p>收获后获得 '+costText(Fog.crops[name].yield)+'</p>'+
        note((g.irrigated(o)?'水井浇灌中 · 加快 60%':'附近建水井可自动浇灌')+(this.s.posts.bloom.lit?' · 花房加快 40%':''))+
        (full?row(primary('收获','garden','pick')):row(button(n.watered?'已浇水':'浇水 +25%','garden','water','',n.watered||!g.qty('water')),button('施肥 +40%','garden','rot','',!g.qty('rot')))+
        note('清泉水 ×'+g.qty('water')+' · 腐殖土 ×'+g.qty('rot')+'。每一茬只可手动浇水一次。'));
    }
    chest(){
      const o=this.game.object(this.focus),store=this.game.node(o).store;
      const part=(bag,label,cap,act)=>'<article><div class="weight">'+label+'　'+meterMass(bag)+' / '+cap+'</div><div class="grid">'+
        (Object.keys(bag.counts).filter(k=>items[k].weight).map(k=>slot(bag,k,'',act)).join('')||'<p>空空如也</p>')+'</div></article>';
      const cold=o.kind==='icebox';
      return note(cold?'星霜冰柜 · 食物保鲜时间为平时的十倍。':'点选物品来回搬运。箱中食物保鲜时间翻倍。')+
        '<div class="columns">'+part(this.s.bag,'行囊',this.game.capacity,'deposit')+part(store,cold?'冰柜':'木箱',Fog.volume(o),'withdraw')+'</div>'+
        row(button(this.all?'整组转移':'逐个转移','stack'),primary('收好','close'));
    }
    hive(){
      return mainArt('hive','tall')+'<h3>嗡嗡声越来越响</h3><p>现在伸手会被蜇，损失 12 点生命。等夜幕降临、天气转雨，或在蜂巢附近点起篝火，就能安全取蜜。</p>'+
        row(primary('晚点再来','close'),button('冒险取蜜','takeHoney','','danger'));
    }
    crate(){
      const g=this.game,o=g.object(this.focus),k=o.charm,c=Fog.charms[k];
      const done=this.s.kept[k],why=g.canUnlock(o);
      return mainArt(k,'tall')+'<h3>'+c.name+'</h3><p>'+c.info+'</p>'+
        (done?note('已收集。可在行囊的遗珍页查看。'):ingredients(g,c.cost)+(why?note(why):note('打开后会自动佩戴，只能同时使用一件遗珍。')))+
        row(done?primary('收好','close'):primary('解开封印','unlock','',!!why));
    }
    tent(){
      const s=this.s,f=Math.ceil(s.nodes[this.game.world.fire.id].fuel);
      return mainArt('tent')+'<h3>风从帐篷外吹过</h3><p>休息能恢复生命、体温和心神，每小时消耗 4 点饱食。营地的火若熄灭，你会提前醒来。</p>'+
        note('当前 '+clock(this.game.env.hour)+'　饱食 '+Math.ceil(s.food)+'　燃料 '+f+' 秒')+
        (s.lastRest>s.time?note('再过 '+timeLeft(s.lastRest-s.time)+' 才能入睡'):'')+
        row(primary('小睡 3 小时','sleep','3'),primary('安睡 6 小时','sleep','6'));
    }
    offer(){
      const t=trades[this.kind],g=this.game,o=g.object(this.focus);
      const done=this.s.quests[t.token],reason=g.offerReason(o);
      return mainArt(done?t.token:this.kind,'tall')+'<h3>'+itemName(t.token)+'</h3><p>'+(done?t.done:t.flavor)+'</p>'+
        (done?row(primary('收好','close')):ingredients(g,t.cost)+(reason?note(reason):'')+
        row(primary(t.verb,'offer','',!!reason),button('手记','journal')));
    }
    bell(){
      const s=this.s,g=this.game,n=g.questsDone,r=g.readyReason();
      if(s.won)return mainArt('crest')+'<h3>迷雾已经散去</h3><p>你在第 '+s.finished.day+' 天找回了雾钟的声音。只要愿意，你可以继续在岛上生活。</p>'+row(primary('继续旅途','close'));
      return mainArt('bell')+'<h3>'+(n===3?'白灾将至':'失声的雾钟')+'</h3><p>'+(n===3?
        '守住营地篝火，依次蓄力 12、16、20 秒。每蓄满一次，回钟楼敲钟。影兽会窃取火种，建议添满火、备好干草和灯油。':
        '钟架上留下三个缺口。集齐鹿角铃、潮汐轮和极光镜，才能让海上的船听见你。')+'</p>'+
        '<div class="tokens">'+quest.map(q=>'<div class="'+(s.quests[q.id]?'found':'missing')+'">'+art(q.id)+q.name+'</div>').join('')+'</div>'+
        (r?note(r):'')+row(n===3?primary('迎接白灾','begin','',!!r):primary('打开手记','journal'),button('再准备一下','close'));
    }
    map(){
      const choices=Object.entries(Island.landmarks).map(([id,l])=>button(id==='home'?'营地':l.name,'landmark',id)).join('');
      return '<div class="mapFrame"><canvas id="chart" aria-label="岛屿地图，点按标记目标"></canvas></div>'+
        '<div class="mapLegend"><span>朱点是你，走过的地方会记下物资。</span><b id="pinTitle"></b></div>'+
        '<div class="destinations">'+choices+'</div>'+
        '<button id="fallCount" class="paperButton small" data-act="nearStar" hidden></button>'+
        this.flightButtons()+
        row(this.app.net.active?button('呼叫队友','signal','0'):button('标记营地','markHome','','onlyWide'),'<button class="paperButton" data-act="erase" id="erasePin">清除标记</button>','<button class="paperButton primary" data-act="travel" id="toPin">沿路前往</button>');
    }
    journal(){
      const g=this.game,s=g.s;
      const tabbar=tabs(['雾钟','远征','足迹','指南'],this.tab);
      if(this.tab==='远征')return tabbar+this.expedition();
      if(this.tab==='足迹'){
        const history=s.journal.map(j=>'<div class="entry">'+art(j.icon)+'<div><small>第 '+j.day+' 天 · '+j.hour+' 时</small><p>'+escape(j.msg)+'</p></div></div>').join('');
        return tabbar+'<div class="entries">'+history+'<div class="entry">'+art('moth')+'<div><small>第 1 天 · 8 时</small><p>我从帐篷里醒来。海雾遮住了航线，岛心的铜钟已经好久没响过了。</p></div></div></div>';
      }
      if(this.tab==='指南')return tabbar+this.guide();
      const q=quest.find(a=>a.id===this.detail)||quest[0];
      const trade=Object.values(trades).find(t=>t.token===q.id);
      const list=quest.map(a=>listItem(a===q,a.id,a.name,s.quests[a.id]?'已取得':Island.landmarks[a.zone].name+' · '+a.when,'select',s.quests[a.id]?'<i class="dot"></i>':'')).join('');
      const desc=s.won?'海雾已经散去。你选择留在岛上。':g.questsDone===3?'信物齐了。回营地点满火种，准备迎接白灾。':'找回三件信物，修复营地里的雾钟，给海上的船引路。';
      return tabbar+'<p class="preface">'+desc+'</p><div class="columns"><div class="picker">'+list+'</div><article class="details">'+
        mainArt(q.id)+'<h3>'+q.name+'</h3><p>'+q.info+'</p>'+(s.quests[q.id]?note('已取得'):ingredients(g,trade.cost))+
        row(primary('标记'+Island.landmarks[q.zone].name,'mark',q.zone))+'</article></div>'+
        row(button('生存指南','help'),button('岛屿地图','map'));
    }
    guide(){
      return '<div class="entries guide">'+
        section('先过第一夜','点地面走路，点枯枝、草丛和碎石就会走近采集。入夜前给营地篝火添两份木柴。火堆熄灭后，重新生火还要一份干草。')+
        section('搭起营地','用手锯锯树拿木柴和松脂，用地质锤采石。制作草绳，搭工作台，再在工作台旁做炖锅、披风、山行靴和背包。')+
        section('别把路上的东西都吃了','胡萝卜、山莓和月白花都要留给白鹿。炖锅用一根胡萝卜和一朵松林菇就能做大餐。木箱能让食物保鲜更久，过期食物可以肥田。')+
        section('围出一方小院','按 G 打开家园。地板和围栏会自动对齐，按 R 或点旋转可转向。围栏受损后用木柴修补，关上院门才挡得住野猪。')+
        section('让营地自己产出','水井加速附近的菜畦。兔舍用麦子或胡萝卜换绒棉和肥料。蜂箱在小屋附近更快产蜜，哨塔会自动驱雾。')+
        section('群岛远征','手记切到远征，前往四座驿站。交材料后，分别校正风轮、点亮星图、配对花果和调炉水，解锁航线与营地加成。回营地或驿站附近，从地图搭乘气球。')+
        section('三波守营','搭营旗，备好篝火和灯油。影兽会咬坏围栏，靠近营旗时用木头修补。三波全部挡下就能获得勋章和材料。')+
        section('出海找潮印','按 N 打开航海。在初始营地或潮骨湾修船坞、钉船身、升风帆。初始木箱有草绳。用海图选目的地，或自己掌舵。E 互动，F 调帆、寻路或聚光，R 修船。登岛后到南边的救生圈回船。')+
        section('抢在涨潮之前','沉钟号每天有两次开舱机会。先转动西南角绞盘，再取宝箱。涨潮前走到南边的救生圈，把战利品送进货舱。')+
        section('三种守护者','看到树根或触腕的红圈就跑开，遇到白峰巨人则进金圈取暖。成功避开冲击后，趁守护者泛金时聚光。有船员在岸上时，帆船会原地等候。')+
        section('专长与伙伴','采集、建造、登岛获取阅历。按 K 选专长，按 Z 施展。家园可建造牧场，驯养伙伴、照料幼崽。小队面板可以把进度导出到本机。')+
        section('和朋友一起','按 T 组队。向朋友发房间码或邀请链接。进房后共用营地、资源、信物和地图。用行囊递东西，靠近倒下的朋友按互动救人。所有在线队员都打开菜单时才会暂停。全员连续离线 15 分钟，房间和小队进度会被清除。')+
        section('捞鱼与晾晒','拿到捞鱼网后点河里的鱼群，在鱼漂进入金色区域时再互动。把两条银鳟挂上晾晒架，晴天要等 72 秒，雨雪天暂停计时。')+
        section('黑暗里有眼睛','火光能保护你。黑暗会损耗心神，影兽会靠近。提灯的闪光一次消耗 12 点灯火，能把它们逼退。松脂和夜光菇可以直接补充灯火。')+
        section('灯蛾和狐狸','不摘夜光菇，在夜里熄灯站在它旁边三秒，灯蛾会送来灯火。喂给红狐一条银鳟或两枚山莓，能换来一天的陪伴。')+
        section('活过寒冬','普通旅途第 4 天入冬，寒潮挑战从冬天开始。下雨会淋湿，体温随后下降。火边能烘干衣服。制作暖手石和绒衬披风，再动身去霜石岭。')+
        section('潮水和遗珍','潮退后海湾会露出海盐，涨潮会打湿你的鞋。去黑杉林、雾苇泽和潮骨湾找遗珍箱。打开行囊的遗珍页可以标记箱子。每次只能佩戴一件，回到火边更换。')+
        section('最后的钟声','集齐三件信物，回营地把火添满。白灾来时要在钟楼和篝火之间往返，防止影兽偷火。钟声蓄满时触碰雾钟，一共敲三次。')+
        '</div>';
    }
    wardrobe(teaming=false){
      const n=this.app.net,s=this.s,g=this.game;
      const selected=teaming?n.preferred:s.look;
      const locked=teaming?n.busy:!g.canSwitch();
      return '<div class="wardrobe" role="group" aria-label="选择角色">'+Fog.cast.map((c,i)=>
        '<button data-act="'+(teaming?'chooseLook':'look')+'" data-id="'+i+'" aria-pressed="'+(i===selected)+'" style="--role:'+c.color+'" '+(locked?'disabled':'')+'>'+
        art(c.key+'stand')+'<span>'+c.name+'</span></button>').join('')+'</div>'+
        '<p class="roleNote">'+(selected==null?'新队员可以自选角色，归队时沿用原角色。':Fog.cast[selected].skill+
        (locked&&!teaming?' · 到营地或小屋旁换人':''))+'</p>';
    }
    health(){
      const s=this.s,e=this.game.env;
      const bars=Object.entries(icons).map(([key,img])=>'<div class="condition">'+art(img)+'<strong>'+labels[key]+'</strong>'+
        '<div><i class="'+key+'" style="width:'+s[key]+'%"></i></div><b>'+Math.ceil(s[key])+'</b></div>').join('');
      return this.wardrobe()+'<div class="conditions">'+bars+'</div>'+
      note((e.place|| (e.heat?'火边取暖中':e.sheltered?'帐篷遮雨':e.bright?'有光照明':'身在野外'))+'　'+e.temp+'°C'+(s.hot?'　暖手石还剩 '+timeLeft(s.hot):''))+
      '<p>饱食或体温耗尽时会受伤。黑暗消耗心神，潮湿加重失温。吃饱、心情平静时靠近篝火，可以慢慢恢复生命。</p>'+
      row(button('天色','weather'),primary('旅人专长','talents'),button('查看行囊','bag'));
    }
    weather(){
      const e=this.game.env;
      const next={深秋:[3,'寒冬'],寒冬:[7,'春汛'],春汛:[10,'长夏'],长夏:[12,'深秋']}[e.season];
      const forecast=e.rain>.15?'等风停再去赶路，淋湿了先烤火。':e.forecast>0?'约 '+timeLeft(e.forecast)+' 后会有'+(e.snow?'风雪。':'阵雨。'):'今天余下的时间天气平稳。';
      return mainArt(e.rain>.16?e.snow?'snow':'rain':e.night>.59?'moon':'sun')+
        '<h3>'+e.season+' · 第 '+e.day+' 天　'+clock(e.hour)+'</h3>'+
        '<p>'+(e.place||Island.landmarks[e.zone].name)+'，'+e.event+'，'+e.temp+'°C。'+forecast+'</p>'+
        Fog.Helm.forecast(this.s)+
        section('风向笔记','再过 '+(next[0]-this.game.yearIndex(e.day))+' 天进入'+next[1]+'。霜石岭上比营地冷得多，夜里出发要带好灯和暖手石。')+
        section('海边，正在'+(e.low?'退潮':'涨潮'),'每天 05–11 时和 17–23 时退潮，能和潮骨湾的渡鸦交易。')+
        row(button('身体状况','health'),primary('查看地图','map'));
    }
    help(){
      return tabs(['入门','操作'],this.tab)+(this.tab==='入门'?this.guide():
        '<div class="entries guide">'+
        section('鼠标或触屏','点地面移动，点目标自动靠近互动。地图上标点后可沿路前往，途中随时可以停下或转向。摇杆推到外圈可以疾跑。制作建筑后点选位置，再确认搭建。滚轮可缩放。')+
        section('移动','WASD 或方向键走路，按住 Shift 疾跑。移动会打断采集。右键取消行走和搭建。')+
        section('与世界互动','E 或空格互动，L 开关提灯，F 闪光驱散，Q 吃保鲜期最短的食物。数字键 1–8 使用快捷物品。')+
        section('航海与专长','N 打开海图，选中目的地再点航行。E 靠岸、拾取或回船。F 在航行时调帆，在岛上寻路，在金光亮起时聚光反击。R 补船，K 选择专长，Z 施展主动技能。')+
        section('营地和地图','B 行囊，C 制作，X 营地，M 地图，J 手记。单人打开面板会暂停。')+
        section('暂停','Esc 或 P 暂停，H 打开指南，V 切换声音，减号与加号调整远近。单人存档留在本机，小队由服务器保存。')+'</div>');
    }
    team(){
      const n=this.app.net;
      if(!n.active){
        const input=(id,label,value,max,hint)=>'<label>'+label+'<input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" id="'+id+'" maxlength="'+max+'" placeholder="'+hint+'" value="'+escape(value)+'"></label>';
        return this.wardrobe(true)+'<p class="partyMode">最多 4 人 · '+(this.game.hard?'寒潮挑战':'普通旅途')+'</p>'+
          '<div class="teamForm">'+input('nickname','你的名字',n.nickname,10,'归队填原昵称，新玩家可留空')+
          row(primary(n.busy?'正在登岛…':'创建新小队','createTeam','',n.busy))+
          '<div class="rule">或加入朋友的小队</div>'+input('codeInput','房间码',n.invite,10,'朋友发来的 6 位码')+
          row(button('加入小队','joinTeam','',n.invite?'primary':'',n.busy),n.recent?button('归队 '+escape(n.recent),'returnTeam','','',n.busy):'')+'</div>'+
          (n.error?'<p class="netError">'+escape(n.error)+'</p>':'')+
          row(button('导入小队存档 · 新建房间','restoreRoom','','small',n.busy))+
          note('同一房间用原昵称可接回角色和行囊，原窗口会下线。只把链接给信任的朋友。全员离线满 15 分钟后清除小队进度。');
      }
      const s=this.s;
      const roster=n.people.map(a=>{
        const self=a.seat===n.seat,d=Math.round(dist(a.player,s.player)/10);
        const label=!a.online?'离线':a.down?'等待救援':a.area?(Fog.Sea.places[a.area]?.name||'日轮号'):Island.landmarks[Island.biome(a.player.x,a.player.y)].name;
        const aid=a.down&&d<17&&!this.game.mariner();
        return '<div class="teammate'+(!a.online?' away':'')+'"><b style="background:'+Fog.teamColors[a.look]+'">'+(a.seat+1)+'</b>'+
          '<div><strong>'+escape(a.name)+(self?' · 你':'')+'</strong><small>'+Fog.cast[a.look].name+' · '+label+(a.online&&!self&&!a.area&&!this.game.mariner()?' · '+d+' 米':'')+'</small></div>'+
          '<span>'+art('heart')+a.hp+'</span>'+(self?'':a.online?(a.area||this.game.mariner()?button('海图','harbor','','small'):button(aid?'救援':'定位',aid?'rescue':'toFriend',a.seat,'small')):'')+'</div>';
      }).join('');
      return '<div class="invite"><div><small>房间码 · '+n.people.filter(a=>a.online).length+'/4 在线</small><strong>'+n.code+'</strong></div>'+primary('复制邀请链接','copyTeam')+'</div>'+
        '<input id="inviteUrl" readonly hidden value="'+escape(n.link)+'">'+
        '<div class="roster">'+roster+'</div>'+
        '<div class="signals">'+Fog.shouts.slice(0,8).map((message,index)=>button(message,'signal',String(index))).join('')+'</div>'+
        (n.signal?row(button('定位 '+escape(n.signal.name)+' 的集结点','toSignal')):'')+
        note((n.unstored?'浏览器无法保存，请记住房间码和昵称。':'换设备用原昵称归队。')+'知道房间码和昵称就能接手角色，请只邀请信任的朋友。全员离线满 15 分钟后解散。')+
        row(primary('继续旅途','close'),button('导出存档','archive'),button('离开小队','teamMenu','','text'))+
        note('导出的文件含全队进度。导入时会生成新的房间码，原房间仍按 15 分钟规则解散。');
    }
    leave(){
      return mainArt('tent')+'<h3>回到单人旅途？</h3>'+note('队友可以继续玩。全员离线满 15 分钟后，房间和小队进度会被清除。期间有人归队就会取消倒计时。')+
        row(button('留下','teamBack'),button('导出存档','archive'),primary('回到单人','leaveTeam'));
    }
    down(){
      const s=this.s,b=s.down;if(!b)return '';
      const remaining=Math.max(0,Math.ceil(b.until-s.time));
      return mainArt('asleep')+'<h3>'+escape(b.cause)+' · 等待救援</h3>'+
        '<p>让队友靠近你，按互动扶你起来。'+remaining+' 秒后会自动回到归宿，部分物资会留在这里。</p>'+
        row(primary('呼叫救援','signal','8'),button('自行回营','selfHome','','',remaining>39))+
        row(button('退出小队','teamMenu','','text'));
    }
    expedition(){
      const g=this.game;
      const hunt=this.s.starfall?.stones.length;
      return '<p class="preface">点亮四座驿站 · '+g.postCount()+' / 4</p><div class="outposts">'+Object.entries(Fog.posts).map(([key,o])=>{
        const a=this.s.posts[key];
        return '<button data-act="postMap" data-id="'+key+'">'+art(o.kind)+'<div><strong>'+Island.landmarks[key].name+' · '+itemName(o.kind)+'</strong><p>'+o.info+'</p><small>'+
          (a.lit?'已通航':costText(g.missingPost(key))||'待完成'+Fog.Trials.names[key])+'　›</small></div></button>';
      }).join('')+'</div>'+note('点地标查看路线。各站的用料都能在当地找到，队友可以分批交付。四站修好后免费飞行。')+
      '<div class="meteorQuest">'+art('meteor')+'<div><strong>流星夜 · 已完成 '+this.s.nights+' 次</strong><p>18 时至次日 6 时，循地图拾取坠星，每颗掉落两枚星晶。收齐后，队员各得归航坠和两枚灯星果。</p></div></div>'+
      row(button('家园建造','craft','floor'),hunt?primary('标记最近的坠星','nearStar'):button('查看地图','map'));
    }
    flightButtons(){
      const g=this.game,port=g.port();
      if(!port||!g.postCount())return '';
      const choices=['home',...Object.keys(Fog.posts).filter(k=>this.s.posts[k].lit)].filter(k=>k!==port);
      return '<div class="flights">'+art('balloon')+'<span>'+(g.postCount()===4?'免费':'灯火 −8')+'</span>'+
        choices.map(k=>button(k==='home'?'飞回营地':'飞往'+Island.landmarks[k].name,'fly',k,'small')).join('')+'</div>';
    }
    trial(key,t){
      const reset=button('重置','tune','reset','small');
      const heading='<h3>'+Fog.Trials.names[key]+'</h3>';
      if(key==='prairie')return heading+
        '<p>让三只风轮对准太阳。转动一只，右边紧邻的一只也会跟着转。</p>'+
        '<div class="runes">'+t.wheels.map((v,i)=>'<button data-act="tune" data-id="'+i+'" aria-label="转动第'+(i+1)+'只风轮" class="'+(v===0?'locked':'')+'">'+art('medal')+art(Fog.runes[v])+'</button>').join('')+'</div>'+
        note('太阳 → 月亮 → 灯蛾 → 雪花 → 太阳　从左边开始');
      if(key==='summit'){
        const hint=Fog.Trials.nextStar(t.stars);
        return heading+'<p>点亮全部九颗星。每按一颗，上下左右的邻星也会跟着明暗交替。</p>'+
          '<div class="stars">'+Array.from({length:9},(_,i)=>{
            const on=t.stars&(1<<i);
            return '<button data-act="tune" data-id="'+i+'" aria-label="第'+(i+1)+'颗星" aria-pressed="'+!!on+'">'+art(on?'sun':'moon')+'</button>';
          }).join('')+'</div>'+row(button('提示','trialHint',String(hint),'small'),reset);
      }
      if(key==='bloom'){
        return heading+'<p>找出四对相同的花果。翻错一对后，下一次翻牌时合上。</p>'+
          '<div class="pairs">'+t.tiles.map((icon,i)=>{
            const paired=t.paired.includes(i),open=paired||t.up.includes(i);
            return '<button data-act="tune" data-id="'+i+'" aria-label="花牌 '+(i+1)+'" class="'+(open?'opened':'')+'" '+(paired?'disabled':'')+'>'+art(open?icon:'leaf')+'</button>';
          }).join('')+'</div>'+note('已配对 '+t.paired.length/2+' / 4');
      }
      const {large,small}=t;
      const gauge=(q,capacity,name)=>'<div><b>'+name+' · '+q+' / '+capacity+'</b><div class="gauge">'+Array.from({length:capacity},(_,i)=>'<i class="'+(i<q?'water':'')+'"></i>').join('')+'</div></div>';
      return heading+'<p>把大罐的水调到正好 4 格，冷却窑炉。倾倒时，水流到一罐空或另一罐满为止。</p>'+
        '<div class="jugs">'+gauge(large,5,'大罐')+gauge(small,3,'小罐')+'</div>'+
        '<div class="pour">'+['装满大罐','装满小罐','大罐 → 小罐','小罐 → 大罐','倒空大罐','倒空小罐'].map((v,i)=>
          button(v,'tune',String(i),'small',[large===5,small===3,!large||small===3,!small||large===5,!large,!small][i])).join('')+'</div>'+
        note('先把大罐装满，给空的小罐倒水，看看大罐里还剩多少。');
    }
    post(){
      const o=this.game.object(this.focus),key=o.zone,s=this.s,a=s.posts[key],g=this.game,spec=Fog.posts[key],need=g.missingPost(key);
      let content='';
      if(a.lit){
        const done=a.claimed===this.game.env.day;
        content=note('驿站已通航。每天可以领取两份'+itemName(spec.gift)+'，全队共享。')+
          row(primary(done?'今日已领':'领取补给','tune','gift',done))+this.flightButtons();
      }else if(Object.keys(need).length){
        content=note('交付修复材料 · 可分次投入，队友也能贡献')+ingredients(g,need)+
          row(primary('交出已有物资','tune','pay',!Object.keys(need).some(k=>g.qty(k))));
      }else{
        content=this.trial(key,a.trial);
      }
      return (a.lit||Object.keys(need).length?mainArt(o.kind)+'<h3>'+itemName(o.kind)+'</h3><p>'+spec.info+'</p>':'')+content+row(button('远征手记','expedition'));
    }
    flag(){
      const why=this.game.siegeReason(this.game.object(this.focus));
      return mainArt('flag')+'<h3>守住三波影兽</h3><p>围栏能拖住它们，哨塔会自动驱雾。用闪光赶跑靠近的影兽，带木柴修补营旗。篝火熄灭后营旗会持续受损。</p>'+
        note('胜利后每人获得守夜勋章、铁锭和回春露。失败后可重试。')+
        (why?note(why):'')+row(primary('开始守营','defend','',!!why),button('再准备一下','close'));
    }
    cabin(){
      const s=this.s;
      return mainArt('cabin','tall')+'<h3>炉火还暖着</h3><p>消耗 12 点饱食，恢复 22 生命、48 体温和 26 心神，烘干衣物。小屋旁的蜂箱也会加快酿蜜。</p>'+
        row(primary(s.restUntil>s.time?'歇脚冷却中':'围炉休息','house','rest',s.restUntil>s.time),
        this.app.net.active?button(s.refuge===this.focus?'取消归宿':'设为归宿','house','home'):'');
    }
    pause(){
      const e=this.game.env;
      if(this.app.net.active)return mainArt('friends')+'<h3>小队 · '+this.app.net.code+'</h3>'+
        note('小队共用时间。所有在线成员打开菜单后，时钟才会暂停。')+
        row(primary('继续旅途','close'),button('查看小队','team'))+
        row(button('生存指南','help'),button(this.app.prefs.audio?'声音已开':'声音已关','audio'))+
        '<div class="zoom">'+button('−','zoom','-1')+'<span>视野 '+Math.round(this.app.prefs.zoom*100)+'%</span>'+button('＋','zoom','1')+'</div>'+
        row(button('回到单人旅途','teamMenu','','text'));
      return mainArt('crest')+'<h3>'+(this.game.hard?'寒潮挑战':'雾钟岛')+'</h3>'+
        note(e.season+' · 第 '+e.day+' 天 · '+clock(e.hour)+' · '+Island.landmarks[e.zone].name)+
        row(primary('继续旅途','close'),button('好友组队','team'))+row(button('生存指南','help'),button(this.app.prefs.audio?'声音已开':'声音已关','audio'))+
        '<div class="zoom">'+button('−','zoom','-1')+'<span>视野 '+Math.round(this.app.prefs.zoom*100)+'%</span>'+button('＋','zoom','1')+'</div>'+
        row(button(this.game.hard?'返回普通旅途':'寒潮挑战','challenge'),button('重新开始','restart','','text'))+
        note(this.app.failedSave?'存档不可用，请勿关闭页面。':'自动保存在当前浏览器');
    }
    resume(){return this.pause();}
    challenge(){
      const normal=this.game.hard,saved=this.app.getSlot(this.app.otherMode);
      const title=normal?'普通旅途':'寒潮挑战';
      const text=normal?'从深秋开始。你可以在初雪前收获食物，置办抵御寒冷的衣物。':'抵达时已入冬。只带一枚山莓，灯油余量 36 点。午后风雪来袭，天黑更早，影兽更多，饱食消耗加快两成。';
      const status=!saved?'尚未启程':saved.dead?'上次旅途已经结束':saved.won&&!saved.endless?'雾钟已经敲响':'第 '+(1+Math.floor((saved.time/hour+2)/24))+' 天';
      return mainArt(normal?'leaf':'snow')+'<h3>'+title+'</h3><p>'+text+'</p>'+
        note(this.app.failedSave?'本次打开期间保留两段进度，刷新会丢失。':'两段旅程独立保存，随时可以从暂停菜单切换。')+note(title+' · '+status)+
        row(button('取消','close'),primary(saved?.started?'查看旅程':'开始旅程','switch'));
    }
    restart(){
      return mainArt('compass')+'<h3>出发去另一座岛？</h3><p>会生成新的森林和物资分布。仅覆盖当前'+(this.game.hard?'寒潮挑战':'普通旅途')+'的进度。</p>'+
        row(button('返回','close'),button('重新开始','new','','danger'));
    }
    results(win){
      const s=this.s,e=this.game.env;
      const tips={惊动蜂群:'取蜜前可以在蜂巢附近点一簇篝火，或等到天黑再去。',失温:'上山前在火边做暖手石。打湿的衣服也会夺走体温。',饥饿:'记得在箱中留点食物。两条新鲜的银鳟，烤熟后就能填饱肚子。',
        影兽侵袭:'守在篝火附近，或用提灯闪光把影兽驱散。红狐也会保护你。',心神耗尽:'夜里让提灯亮着，闻花、喝茶也能安定心神。'};
      return mainArt(win?'bell':'asleep','tall')+'<h3>'+(win?'第三声钟，穿透了海雾':'第 '+e.day+' 天 · '+s.dead)+'</h3>'+
        '<p>'+(win?'山谷、海湾和雪岭的声音合在了一起。远处的船亮起了灯。你终于可以离开，也可以留在这座岛上。':tips[s.dead]||'旅途告一段落。')+'</p>'+
        '<div class="tally">'+[['信物',this.game.questsDone+'/3'],['采集',s.stats.gather],['搭建',s.stats.built],['驱散',s.stats.driven]].map(([k,v])=>'<span><b>'+v+'</b>'+k+'</span>').join('')+'</div>'+
        (this.app.net.active?row(primary('全队留下继续生存','stay'),button('回到单人','leaveTeam')):row(win?primary('留下继续生存','stay'):'',button('新的旅程','restart','',win?'':'primary'))+row(button(this.game.hard?'返回普通旅途':'寒潮挑战','challenge','','text'),button('好友组队','team')));
    }
    win(){return this.results(true);}
    loss(){return this.results(false);}
    act(act,key){
      const g=this.game,s=this.s,app=this.app,focus=g.object(this.focus);
      switch(act){
        case 'garden':if(g.cultivate(focus,key))app.close();return;
        case 'nearStar':{
          const stones=s.starfall?.stones;
          if(!stones?.length)return;
          const o=stones.reduce((a,b)=>dist(a,s.player)<dist(b,s.player)?a:b);
          s.marker={name:'坠星',x:o.x,y:o.y};
          if(this.kind==='map')this.chart.repaint();else app.open('map');return;
        }
        case 'look':g.changeLook(Number(key));break;
        case 'house':g.house(focus,key);break;
        case 'defend':if(g.defend(focus))app.close();return;
        case 'trialHint':{
          const h=Number(key);
          const b=this.el.querySelector('.stars button[data-id="'+h+'"]');if(b)b.classList.add('hinted');
          return;
        }
        case 'tune':g.tune(focus.zone,/^[0-8]$/.test(key)?Number(key):key);break;
        case 'fly':if(g.fly(key))app.close();return;
        case 'postMap':{
          const zone=Island.landmarks[key];s.marker={...zone};app.open('map');return;
        }
        case 'expedition':app.open('journal');this.tab='远征';this.render(true);return;
        case 'select':this.detail=key;break;
        case 'tab':
          this.tab=key;
          if(this.kind==='craft')this.detail=recipes.find(a=>a.group===key).id;
          if(this.kind==='bag')this.detail='';
          this.render(true);return;
        case 'site':this.focus=Number(key);this.confirm=false;break;
        case 'visit':app.close();g.interact(g.object(Number(key)));return;
        case 'takeHoney':app.close();g.interact(focus,true);return;
        case 'unlock':if(g.unlock(focus))app.close();return;
        case 'charm':g.wearCharm(key);break;
        case 'markSite':{
          const a=g.object(Number(key));s.marker={name:itemName(a.charm||a.kind),x:a.x,y:a.y};app.close();return;
        }
        case 'remove':
          if(this.confirm){if(g.dismantle(focus))this.focus=g.world.fire.id;this.confirm=false;}
          else this.confirm=true;break;
        case 'material':
          g.note(source[key]||items[key].info,'info',key);return;
        case 'make':
          g.craft(key);if(!app.panel)return;break;
        case 'use':g.use(key);break;
        case 'drop':g.drop(key,1);break;
        case 'favorite':{
          const pins=s.shortcuts||[];
          s.shortcuts=pins.includes(key)?pins.filter(k=>k!==key):[key,...pins].slice(0,8);
          break;
        }
        case 'stack':this.all=!this.all;break;
        case 'deposit':case 'withdraw':g.transfer(focus,key,act==='deposit',this.all);break;
        case 'sleep':if(g.sleep(Number(key)))app.close();return;
        case 'offer':if(g.offer(focus))app.close();return;
        case 'begin':if(g.beginRitual())app.close();return;
        case 'mark':s.marker={...Island.landmarks[key]};app.close();g.note('已标记'+s.marker.name,'pickup','map');return;
        case 'landmark':case 'markHome':s.marker={...Island.landmarks[key||'home']};this.chart.repaint();app.save();return;
        case 'travel':if(g.travelToMarker())app.close();return;
        case 'erase':s.marker=null;this.chart.repaint();app.save();return;
        case 'switch':app.switchMode();return;
        case 'challenge':case 'health':case 'weather':case 'restart':app.open(act);return;
        case 'stay':g.stay();app.close();return;
        case 'new':app.start();app.save();return;
        case 'zoom':app.zoom(app.prefs.zoom+Number(key)*.1);break;
        default:return;
      }
      app.refresh();app.save();this.render();
    }
  }
  return Panels;
})();
