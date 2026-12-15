'use strict';
// Shore and ocean share a clock and a ship. Only this module advances a voyage,
// both for local games and for the authoritative room simulation.
(()=>{
  const {Journey,Island,Inventory:I,random,clamp,day,hour,dist,itemName}=Fog;
  const works=[
    {id:'dock',name:'修船坞',cost:{wood:2}},
    {id:'hull',name:'钉船身',cost:{wood:2}},
    {id:'sloop',name:'升风帆',cost:{rope:1,fiber:1}}
  ];
  const places={
    port:{name:'雾钟港',art:'dock',hint:'修整船只，卸货回营'},
    reef:{name:'绯珊屿',art:'redkey',hint:'采集珊瑚，听见第一声潮歌'},
    wood:{name:'苔冠岛',art:'greenkey',hint:'循萤火唤醒古灵，躲开树根'},
    ice:{name:'极昼湾',art:'bluekey',hint:'点亮暖炉，挡住巨人的寒风'},
    wreck:{name:'沉钟号',art:'shipwreck',hint:'趁退潮下舱，涨潮前返回甲板'},
    deep:{name:'回声海沟',art:'kraken',hint:'集齐三枚潮印，驱散渊海之主'}
  };
  const enemies={
    wood:{name:'苔冠古灵',art:'treant',gift:'sap',hp:3},
    ice:{name:'白峰巨人',art:'yeti',gift:'iceheart',hp:3},
    deep:{name:'渊海之主',art:'kraken',gift:'abyss',hp:5}
  };
  const table={
    reef:[['coral','摘珊瑚',-177,12,{pearl:1,berry:3}],['saltpan','捧海盐',164,40,{salt:3,fish:2}],['rune','唤醒潮印',12,-112]],
    wood:[['hollow','采树髓',160,15,{sap:1,wood:4}],['peachtree','摘云桃',-164,-8,{peach:3,amber:1}],['rune','唤醒古灵',0,-120]],
    ice:[['outcrop','取蓝晶',-163,-5,{crystal:2,ore:2}],['frostflower','采霜花',173,20,{frostflower:3,glimmer:2}],['rune','唤醒巨人',0,-118]],
    wreck:[['capstan','绞起舱门',-178,45],['treasure','收起银匣',-158,-95,{pearl:2,ingot:1}],['treasure','收起金匣',171,-66,{pearl:3,shard:2,oil:1}],['crate','取船材',180,70,{plank:3,rope:2}]]
  };
  // One optional encounter per island. Their locations and supplies are
  // determined when an archipelago is made, not when a client taps a sprite.
  function encounters(seed,round){
    const rand=random(seed^Math.imul(round+1,0x6a09e667));
    const options=[
      {art:'fox',name:'救助红狐',yielded:{pearl:2,amber:1},hint:'用一枚山莓救助受困的红狐'},
      {art:'well',name:'饮山泉',yielded:{water:2},hint:'找到山泉，让岸上的伙伴恢复生命和体温'},
      {art:'openCrate',name:'找船材',yielded:{plank:1,rope:1},hint:'从旧木箱捡起两份修船材料'}
    ];
    return Object.fromEntries(['reef','wood','ice'].map(key=>{
      const [find]=options.splice(rand.int(0,options.length-1),1);
      return [key,{...find,id:key+'3',x:(rand()>.5?1:-1)*rand.int(210,238),y:rand.int(-121,-94),extra:true}];
    }));
  }
  // A new expedition re-rolls geography without shifting the mainland's RNG.
  const charts=new Map();
  function chart(seed,round=0){
    const id=seed+':'+round;
    if(charts.has(id))return charts.get(id);
    const rand=random(seed^(0x27d4eb2d*(round+1)));
    const pts=[],add=(id,x,y,spread=0)=>{
      const p={id,x:Math.round(x+rand.range(-spread,spread)),y:Math.round(y+rand.range(-spread,spread)),...places[id]};
      pts.push(p);return p;
    };
    const flip=rand()>.5?1:-1;
    add('port',0,0);
    add('reef',660,flip*385,110);
    add('wood',1340,-flip*620,144);
    add('ice',1900,flip*560,118);
    add('wreck',545,-flip*525,107);
    add('deep',2500,-flip*228,114);
    const rocks=[];
    for(let i=0;i<100&&rocks.length<14;i++){
      const q={x:rand.int(-45,2600),y:rand.int(-985,985),art:rocks.length%3===1?'whirlpool':'reefrock'};
      if(!pts.some(a=>dist(a,q)<320)&&!rocks.some(a=>dist(a,q)<255))rocks.push(q);
    }
    const data={pts,rocks};
    if(charts.size>=48)charts.delete(charts.keys().next().value);
    charts.set(id,data);return data;
  }
  const vessel=()=>({x:0,y:0,vx:0,vy:0,goal:null,hp:100,spares:3, helm:null,face:1,boost:0,ready:0,bump:0});
  function init(s){
    s.sea??={stage:0,paid:{},round:0,ship:vessel(),crew:{},cargo:{},loot:{},seals:{},wins:0,
      done:false,battle:null,beacon:0,last:null};
    s.sea.finds??=encounters(s.seed,s.sea.round);
    s.sailor??={miles:0,landings:0,rescues:0};
  }
  const hold=(cargo,items)=>{
    for(const [key,n] of Object.entries(items))cargo[key]=(cargo[key]||0)+n;
  };
  function cargoText(cargo){
    return Object.entries(cargo).map(([k,n])=>itemName(k)+' ×'+n).join('、')||'货舱还是空的';
  }
  function tide(s){
    const h=(s.time/hour+8)%24;
    return {low:h>=5&&h<11||h>=17&&h<23,seconds:Math.ceil(((h<5?5:h<11?11:h<17?17:h<23?23:29)-h)*hour)};
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function shoreNodes(sea,key){
    const items=table[key].map(([art,name,x,y,yielded],i)=>({art,name,x,y,yielded,id:key+i}))
      .filter(q=>!sea.loot[q.id]&&!(q.art==='rune'&&(sea.seals[key]||sea.battle)));
    const find=sea.finds[key];
    if(find&&!sea.battle&&!sea.loot[find.id])items.push(find);
    items.push({art:'lifering',name:key==='wreck'?'撤回甲板':'回到船上',x:0,y:157,id:'exit'});
    return items;
  }
  const seat=g=>g.team?.seat??g.localSeat??0;
  const online=g=>g.team?g.team.room.active().map(a=>a.game):[g];
  const activeCrew=g=>online(g).filter(a=>a.s.sea.crew[seat(a)]&&!a.s.down);
  const hasCrew=g=>g.onlineSailors?g.onlineSailors():activeCrew(g).length>0;
  const countSeals=sea=>+!!sea.seals.reef+ +!!sea.seals.wood+ +!!sea.seals.ice;
  const mapOf=g=>chart(g.s.seed,g.s.sea.round);
  const maxHull=sea=>100+(sea.seals.ice?25:0)+(sea.wins?15:0);
  function moveBack(a){Object.assign(a,{area:'sea',x:0,y:0,goal:null,walking:false,pouch:{}});}
  function close(g){g.emit('close');g.emit('save');}
  function endRun(g,lost=false){
    const s=g.s,sea=s.sea,all=g.team?g.team.room.members.map(m=>m.game):[g];
    const news=lost?'渔船救回了大家，货舱里的物资漂走了':'靠岸卸货 · '+cargoText(sea.cargo);
    const manifest=Object.entries(sea.cargo);
    const party=all.filter(p=>sea.crew[seat(p)]);
    // All loot goes to the shared starter chest, then waterproof parcels.
    const storage=s.nodes[g.world.chest.id].store;
    if(!lost)for(const [k,n] of manifest){
      const fit=Math.min(n,I.room(storage,k,Fog.volume(g.world.chest)));
      I.add(storage,k,fit);
      if(fit<n){
        const bag=I.create();I.add(bag,k,n-fit);
        s.drops.push({...Island.at('parcel',-301,90),id:s.nextId++,bag,sprite:k,at:s.time});
      }
    }
    sea.last={lost,goods:lost?{}:{...sea.cargo},day:g.weather().day};
    sea.crew={};sea.cargo={};sea.battle=null;sea.ship=vessel();
    sea.ship.hp=maxHull(sea);
    for(const a of party){
      a.halt();a.clearJob();a.team?.stop();
      if(lost){a.s.sailor.rescues++;a.adjust({wet:30,heat:-15,spirit:-9});}
      a.s.grace=a.s.time+8;
      a.env=a.weather();
      a.emit('panel',{panel:'landfall'});
    }
    g.announce(lost?news:'平安归航，物资已送到营地木箱',lost?'lifering':'treasure');
    g.log(news,lost?'lifering':'sloop');g.emit('save');
  }
  Object.assign(Fog,{Sea:{init,works,places,enemies,chart,mapOf,tide,shoreNodes,cargoText,seat,activeCrew,hasCrew,countSeals,maxHull}});
  Object.assign(Journey.prototype,{
    mariner(){return this.s.sea.crew[seat(this)];},
    byPort(){
      const p=this.s.player;
      return dist(p,Island.landmarks.home)<555||dist(p,this.world.boat)<540||!!this.station('lighthouse',298);
    },
    closestPort(){
      const ship=this.s.sea.ship;
      return mapOf(this).pts.find(p=>distance(p,ship)<158);
    },
    shipWork(expected){
      const s=this.s,sea=s.sea,w=works[sea.stage];
      if(!w||w.id!==expected||this.mariner()||!this.byPort())return this.note('请在守灯人营地或潮骨湾造船','warn','dock');
      let paid=false;
      for(const [key,n] of Object.entries(w.cost)){
        const q=Math.min(n-(sea.paid[key]||0),this.qty(key));
        if(q&&I.move(s.bag,null,key,q)){
          sea.paid[key]=(sea.paid[key]||0)+q;paid=true;
        }
      }
      if(!paid)return this.note('先带上欠缺的材料，再来一起造船','warn',w.id);
      s.started=true;
      if(Object.entries(w.cost).every(([k,n])=>sea.paid[k]===n)){
        sea.stage++;sea.paid={};s.stats.built++;
        if(sea.stage===1&&!s.peril.count&&!s.peril.key&&!s.peril.warned){
          s.peril.next=Math.min(s.peril.next,Math.max(day*1.25,s.time+26));
        }
        this.announce(sea.stage===3?'日轮号下水！打开航海就能登船':w.name+'完成',w.id);
        this.log(w.name+'完成。',w.id);this.gainSkill(2);
      }else this.note('已经交给船匠，队友也能补材料','craft',w.id);
      this.emit('save');return true;
    },
    board(){
      const s=this.s,sea=s.sea;
      if(sea.stage!==3||this.mariner()||!this.byPort())return this.note('先修好帆船，再从营地、潮骨湾或灯塔旁上船','warn','dock');
      if(s.siege||s.ritual||s.down||s.sleep||!this.active)return this.note('现在无法离营','warn','flag');
      this.halt();this.clearJob();this.team?.stop();s.lantern=false;s.started=true;
      const first=!Object.keys(sea.crew).length;
      if(first&&Fog.Village.level(s)>=3)sea.ship.spares=Math.max(5,sea.ship.spares);
      const a=sea.crew[seat(this)]={cool:0,shield:0,hurt:0,facing:'up',travel:0};
      moveBack(a);
      if(sea.ship.helm==null)sea.ship.helm=seat(this);
      close(this);this.note(sea.ship.helm===seat(this)?'你来掌舵 · 点海岛或打开海图选航线':'登上日轮号 · 帮忙调帆、修船或登岛','splash','sloop');
      return true;
    },
    voyageTarget(x,y,id=''){
      if(!Number.isFinite(x)||!Number.isFinite(y))return;
      const a=this.mariner(),sea=this.s.sea,ship=sea.ship;
      if(!a)return;
      if(a.area==='sea'){
        if(ship.helm!==seat(this))return this.note('让舵手选航线，或打开海图接舵','info','compassrose');
        if(activeCrew(this).some(p=>p.mariner().area!=='sea'))return this.note('还有伙伴没回船，先等一等','warn','friends');
        const dest=mapOf(this).pts.find(p=>p.id===id);
        ship.goal=dest?{x:dest.x,y:dest.y,id:dest.id}:{x:clamp(x,-310,2870),y:clamp(y,-1120,1120)};
      }else{
        const o=shoreNodes(sea,a.area).find(q=>q.id===id);
        const p=o||{x,y},ratio=Math.max(1,Math.hypot(p.x/310,p.y/218));
        a.goal={x:p.x/ratio,y:p.y/ratio,id:o?.id};
      }
      return true;
    },
    nearbySea(){
      const a=this.mariner(),sea=this.s.sea;
      if(!a)return;
      if(a.area==='sea'){
        const port=this.closestPort(),target=sea.ship.goal?.id;
        return !target||target===port?.id?port:undefined;
      }
      return shoreNodes(sea,a.area).filter(o=>dist(a,o)<100).sort((v,w)=>dist(v,a)-dist(w,a))[0];
    },
    seaAction(expected){
      const s=this.s,a=this.mariner(),sea=s.sea,b=sea.ship;
      if(!a)return;
      const obj=this.nearbySea();
      if(expected&&expected!==obj?.id)return;
      if(!obj)return this.note(a.area==='sea'?'靠近岛屿再下船，海图能指引航线':'走到发光物件旁互动，救生圈在南边','info','compassrose');
      if(a.area==='sea'){
        if(obj.id==='port'){
          if(sea.battle||activeCrew(this).some(p=>p.mariner().area!=='sea'))return;
          if(b.helm!==seat(this))return this.note('由舵手确认卸货回营','warn','dock');
          endRun(this);return true;
        }
        if(obj.id==='deep'){
          if(sea.done)return this.note('海雾已散，回港后可以寻找下一片海域','repair','abyss');
          if(countSeals(sea)<3)return this.note('还需要三座岛上的潮印 · '+countSeals(sea)+'/3','warn','rune');
          if(!sea.battle)this.challengeSea('deep');
          return true;
        }
        if(sea.battle?.id==='deep')return;
        if(obj.id==='wreck'&&(!tide(s).low||tide(s).seconds<5))return this.note('涨潮时船舱会被淹没，请在退潮后尽早进入','warn','shipwreck');
        b.goal=null;b.vx=b.vy=0;
        const row=seat(this);
        Object.assign(a,{area:obj.id,x:(row%2?1:-1)*(row<2?41:115),y:row<2?62:117,goal:null,walking:false,facing:'up'});
        s.sailor.landings++;
        this.note(obj.id==='wreck'?'涨潮前到南边救生圈撤回，才能带走宝藏':'登上'+obj.name+' · 触碰石碑，收集潮印','open',obj.art);
        this.emit('save');return true;
      }
      const key=a.area;
      if(obj.id==='exit'){
        hold(sea.cargo,a.pouch);moveBack(a);
        if(!activeCrew(this).some(g=>g.mariner().area===key))sea.battle=null;
        this.emit('sound','splash');this.emit('save');return true;
      }
      if(obj.art==='rune'){
        if(sea.seals[key]||sea.battle)return;
        if(key==='reef'){
          if(!sea.loot.reef0)return this.note('先在西边珊瑚丛里找一颗海珠','info','coral');
          this.earnSeal(key);
        }else this.challengeSea(key);
        return true;
      }
      if(sea.loot[obj.id])return;
      if(obj.art==='treasure'&&!sea.loot.wreck0)return this.note('先转动西南角的绞盘，打开舱门','info','capstan');
      if(obj.extra){
        if(obj.art==='fox'&&!I.move(s.bag,null,'berry'))return this.note('带一枚山莓来救助它','info','berry');
        if(obj.art==='well')for(const g of activeCrew(this)){
          if(g.mariner().area===key)g.adjust({hp:26,heat:26});
        }
        if(obj.art==='openCrate')b.spares=Math.min(8,b.spares+2);
        this.announce(obj.art==='fox'?'红狐脱险了！它留下了两颗潮珠和琥珀':obj.art==='well'?'山泉回暖，岛上伙伴恢复了生命和体温':'找到了备用船材，修补次数 +2',obj.art);
      }
      sea.loot[obj.id]=true;
      if(obj.yielded){
        hold(key==='wreck'?a.pouch:sea.cargo,obj.yielded);
        if(key==='wreck'&&obj.id==='wreck3')b.spares=Math.min(8,b.spares+2);
      }
      this.gainSkill(1);this.note(obj.yielded?cargoText(obj.yielded):'舱门打开了，两只宝箱可以取了','pickup',obj.art);
      this.emit('save');return true;
    },
    challengeSea(key){
      const b=enemies[key],s=this.s;
      const hp=b.hp+Math.min(2,s.sea.round);
      s.sea.battle={id:key,hp,max:hp,turn:0,at:s.time+4.5,marks:[],safe:0,light:0,flash:0};
      s.sea.ship.goal=null;
      for(const g of activeCrew(this))g.mariner().cool=0;
      this.warnSea();this.announce(b.name+'苏醒了，留意地面的预兆',b.art);
    },
    earnSeal(key){
      const s=this.s,sea=s.sea,b=enemies[key];
      sea.battle=null;
      if(key==='deep'){
        sea.done=true;sea.wins++;sea.ship.hp=Math.min(maxHull(sea),sea.ship.hp+30);
      }else{
        sea.seals[key]=true;
        if(key==='ice')sea.ship.hp=Math.min(maxHull(sea),sea.ship.hp+25);
      }
      if(b)hold(sea.cargo,{[b.gift]:key==='deep'?1:2,pearl:2});
      const msg=key==='deep'?'渊海退潮！获得海螺，回港可开启新航程':places[key].name+' · 获得潮印 '+countSeals(sea)+'/3';
      this.log(msg,b?.gift||'pearl');this.announce(msg,b?.gift||'pearl');
      for(const g of activeCrew(this)){g.gainSkill(4);g.adjust({spirit:15});}
      this.emit('save');
    },
    warnSea(){
      const s=this.s,sea=s.sea,b=sea.battle;
      const mark=p=>({x:p.x,y:p.y});
      if(b.id==='deep'){
        const p=sea.ship;
        b.marks=[mark(p)];
        if(b.turn%2)b.marks.push({x:p.x>2480?p.x-190:p.x+190,y:p.y+30});
      }else if(b.id==='wood'){
        b.marks=activeCrew(this).map(p=>p.mariner()).filter(a=>a.area==='wood').map(mark);
        if(b.turn>0)b.marks.push({x:0,y:0});
      }else{
        b.safe=b.turn%2?1:-1;b.marks=[{x:142*b.safe,y:14}];
      }
    },
    seaPulse(){
      const s=this.s,sea=s.sea,b=sea.battle,a=this.mariner();
      if(!a||(a.area==='sea'||b)&&a.cool>s.time)return;
      if(!b){
        if(a.area==='sea'){
          sea.ship.boost=s.time+5;a.cool=s.time+9;
          this.note('帆已吃满风 · 加速 5 秒','splash','sail');
        }else{
          const nodes=shoreNodes(sea,a.area);
          const next=nodes.find(q=>q.id!=='exit'&&(q.art!=='fox'||this.qty('berry')))||nodes.at(-1);
          this.voyageTarget(next.x,next.y,next.id);
        }
        return;
      }
      if(a.area!==(b.id==='deep'?'sea':b.id))return;
      if(b.light<=s.time)return this.note('先避开冲击，等潮印泛金再聚光','warn','lamp');
      a.cool=s.time+2.8;b.light=0;b.flash=s.time+.55;
      b.hp--;this.emit('sound','pulse');
      if(!b.hp)this.earnSeal(b.id);
      else this.announce('潮光命中 · 还需 '+b.hp+' 次','lamp');
    },
    seaBattleStep(){
      const s=this.s,sea=s.sea,b=sea.battle;
      if(!b||s.time<b.at)return;
      const group=activeCrew(this).filter(g=>g.mariner().area===(b.id==='deep'?'sea':b.id));
      if(!group.length){sea.battle=null;return;}
      const struck=p=>b.marks.some(q=>dist(q,p)<(b.id==='deep'?146:108));
      // The crew earns one shared counter if someone reaches safety.
      // A shield protects the traveller and keeps the counter available.
      let counter=false;
      if(b.id==='deep'){
        if(struck(sea.ship)){
          for(const g of group)g.mariner().hurt=s.time+.64;
          sea.ship.hp-=sea.beacon>s.time?13:24;this.announce('触腕撞上船身 · 调整航向或修补','tentacle');
        }else counter=true;
      }else for(const g of group){
        const a=g.mariner(),hit=b.id==='ice'?!struck(a):struck(a);
        if(!hit||a.shield>s.time)counter=true;
        if(hit){
          a.hurt=s.time+.68;
          if(a.shield<=s.time){
            g.adjust({hp:-16,heat:b.id==='ice'?-12:0});
            if(g.s.hp<=0){g.s.hp=15;moveBack(a);g.note('被救回甲板，先吃点东西恢复生命','hurt','lifering');}
            else g.note(b.id==='ice'?'寒风扑面，下次躲进金圈':'树根缠住了你，离开红圈','hurt','heart');
          }
        }
      }
      b.turn++;b.at=s.time+(b.id==='deep'?4.85:4.45);b.light=counter?s.time+2.55:0;
      this.warnSea();
      for(const g of group)g.emit('sound',counter?'counter':'warning');
    },
    repairShip(){
      const s=this.s,sea=s.sea,b=sea.ship;
      if(this.mariner()?.area!=='sea'||b.ready>s.time)return;
      if(b.hp>=maxHull(sea))return this.note('船身完好','info','hull');
      if(b.spares)b.spares--;
      else if(!I.move(s.bag,null,'wood'))return this.note('船材不足，再带一份木柴','warn','wood');
      b.hp=Math.min(maxHull(sea),b.hp+34);b.ready=s.time+3.2;
      this.announce('修好船身 · 耐久 '+Math.ceil(b.hp),'repairbox');return true;
    },
    seaOrder(key,id,x,y){
      const s=this.s,sea=s.sea,a=this.mariner(),b=sea.ship;
      if(!this.active||s.sleep||s.down)return;
      if(!a){
        if(key==='work')return this.shipWork(id);
        if(key==='board')return this.board();
        if(key==='light'&&this.byPort()&&sea.stage===3&&sea.beacon<=s.time){
          if(!I.move(s.bag,null,'wood'))return this.note('点亮信号灯需要一份木柴','warn','wood');
          const improved=!!this.station('lighthouse',298);
          sea.beacon=s.time+(improved?210:100);
          b.hp=Math.min(maxHull(sea),b.hp+(improved?40:15));
          this.announce('海岸信号灯亮起，船身修复，触腕伤害降低','lighthouse');this.emit('save');return true;
        }
        if(key==='reroll'&&this.byPort()&&sea.done&&!Object.keys(sea.crew).length){
          sea.round++;sea.done=false;sea.loot={};sea.seals={};sea.last=null;b.hp=maxHull(sea);
          sea.finds=encounters(s.seed,sea.round);
          this.announce('海风转向 · 第 '+(sea.round+1)+' 片群岛出现了','seamap');this.emit('save');return true;
        }
        return;
      }
      switch(key){
        case 'go':return this.voyageTarget(x,y,id);
        case 'route':
          if(a.area!=='sea'||!Object.hasOwn(places,id))return;
          if(this.voyageTarget(0,0,id)){close(this);return true;}break;
        case 'helm':
          if(a.area!=='sea'||b.handOver>s.time)return;
          b.helm=seat(this);b.handOver=s.time+4;b.goal=null;
          this.announce((this.team?.name||'你')+'接过了船舵','compassrose');close(this);return true;
        case 'act':return this.seaAction(id);
        case 'pulse':return this.seaPulse();
        case 'fix':return this.repairShip();
        case 'stop':if(a.area!=='sea')a.goal=null;else if(b.helm===seat(this))b.goal=null;break;
        case 'retreat':
          if(activeCrew(this).length<=1){endRun(this,true);return true;}
          delete sea.crew[seat(this)];s.grace=s.time+8;s.sailor.rescues++;
          this.adjust({wet:20,heat:-10});this.team?.stop();close(this);
          this.announce((this.team?.name||'旅人')+'乘救生艇返回了营地','lifering');return true;
      }
    },
    sailMotion(dt,drive){
      const s=this.s,sea=s.sea,a=this.mariner(),b=sea.ship;
      if(!a)return;
      const sailing=a.area==='sea';
      if(sailing&&(b.helm!==seat(this)||activeCrew(this).some(g=>g.mariner().area!=='sea')))return;
      const p=sailing?b:a,goal=p.goal;
      let x=drive.x,y=drive.y;
      if(x||y)p.goal=null;
      else if(goal){
        x=goal.x-p.x;y=goal.y-p.y;
        if(Math.hypot(x,y)<(sailing&&goal.id?119:!sailing&&goal.id?48:10)){
          p.goal=null;x=y=0;
          if(sailing&&goal.id)this.note(places[goal.id].name+'到了 · 互动靠岸','open',places[goal.id].art);
          if(!sailing&&goal.id){a.walking=false;this.seaAction(goal.id);return;}
        }
      }
      const length=Math.hypot(x,y)||1;
      const speed=(sailing?(b.boost>s.time?300:188)*(1+Math.cos(s.time*.091)*.08):drive.sprint?258:195)*
        (s.look===3?1.1:1)*(s.tailwind>s.time?1.25:1);
      const dx=x/length*speed,dy=y/length*speed;
      if(sailing){
        const k=1-Math.exp(-dt*(x||y?6:14));
        b.vx+=(dx-b.vx)*k;b.vy+=(dy-b.vy)*k;
        b.x=clamp(b.x+dt*b.vx,-310,2870);b.y=clamp(b.y+dt*b.vy,-1120,1120);
        if(Math.abs(b.vx)>15)b.face=Math.sign(b.vx);
        s.sailor.miles+=Math.hypot(b.vx,b.vy)*dt/10;
        for(const q of mapOf(this).rocks){
          if(distance(q,b)>(q.art==='whirlpool'?85:63)||b.bump>s.time)continue;
          b.bump=s.time+2.6;b.hp-=q.art==='whirlpool'?8:12;
          b.vx*=.38;b.vy*=.38;
          this.announce(q.art==='whirlpool'?'涡流卷起了船帆':'船底擦过暗礁，注意船身耐久',q.art);
        }
      }else{
        a.walking=!!(x||y);
        if(a.walking){
          a.x+=dx*dt;a.y+=dy*dt;
          const n=Math.max(1,Math.hypot(a.x/316,a.y/224));
          a.x/=n;a.y/=n;a.travel+=speed*dt;a.facing=Fog.direction(x,y);
        }
      }
    },
    seaWorld(dt){
      const s=this.s,sea=s.sea;
      if(!Object.keys(sea.crew).length)return;
      const group=activeCrew(this),b=sea.ship;
      if(!group.length){
        // The mainland may still be ticking while the ship is empty.
        if(!tide(s).low)for(const a of Object.values(sea.crew))if(a.area==='wreck')moveBack(a);
        if(sea.battle)sea.battle=null;
        return;
      }
      if(!group.some(g=>seat(g)===b.helm)){
        b.helm=seat(group[0]);b.goal=null;b.vx=b.vy=0;
        this.announce((group[0].team?.name||'你')+'自动接过了船舵','compassrose');
      }
      const shore=group.filter(g=>g.mariner().area!=='sea');
      const tideUp=!tide(s).low;
      for(const [idx,a] of Object.entries(sea.crew)){
        if(a.area==='wreck'&&tideUp){
          moveBack(a);
          group.find(g=>seat(g)===Number(idx))?.note('海水涌入！你被冲回船上，未带出的宝物遗失','warn','flood');
        }else if(a.area!=='sea'&&!shore.some(g=>g.mariner().area===a.area)){
          moveBack(a);
        }
      }
      if(sea.battle&&sea.battle.id!=='deep'&& !shore.some(g=>g.mariner().area===sea.battle.id))sea.battle=null;
      this.seaBattleStep();
      if(sea.battle?.id==='deep'&&distance(mapOf(this).pts[5],b)>650){
        sea.battle=null;this.announce('离开海沟，渊海之主潜回深处','kraken');
      }
      if(b.hp<=0)endRun(this,true);
    },
    atSeaTick(dt,drive){
      const s=this.s,sea=s.sea,a=this.mariner();
      this.sailMotion(dt,drive);
      if(!this.mariner())return;
      this.env=this.weather();
      const e=this.env;
      const chill=a.area==='ice'&&!s.equip.coat?-.56:e.rain>.2?-.18:.12;
      this.adjust({food:-dt*(this.hard?.35:.23),heat:dt*chill,
        wet:dt*(e.rain>.2&&!e.snow?(s.equip.slicker?.09:.45):-.35),
        spirit:dt*(e.night>.55&&!e.bright?(s.look===2?-.05:-.1):.1)});
      if(s.food===0||s.heat===0){
        s.hp=Math.max(1,s.hp-dt*1.3);
        if(s.hp<=1){s.hp=12;this.seaOrder('retreat');return;}
      }
      if(!this.team)this.campTick(dt,e);
      if(Math.floor(s.time)!==Math.floor(s.time-dt)){
        this.ageFood(1,!!this.team);if(++this.cool%4===0)this.emit('save');
      }
    }
  });
})();
