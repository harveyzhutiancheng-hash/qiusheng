'use strict';
Fog.Journey=(()=>{
  const {Island,Inventory:I,day,hour,cut,clamp,dist,random,itemName}=Fog;
  class Journey {
    constructor(seed,saved=null,onEvent=()=>{},mode="island",world=null){
      this.world=world||new Island(seed);
      this.emit=onEvent;
      this.s=saved||this.initial(seed,mode);
      this.s.mode??="island";
      this.s.kept??={};
      if(!Number.isInteger(this.s.look)||!Fog.cast[this.s.look])this.s.look=0;
      Fog.Sea.init(this.s);Fog.Village.init(this.s);
      this.frontierInit();
      this.halt();
      this.s.player.walking=false;
      this.cool=0;
      this.sleeping=false;
      this.lastBiome=Island.biome(this.s.player.x,this.s.player.y);
      this.env=this.weather();
      this.reveal();
    }
    initial(seed,mode){
      const hard=mode==="winter";
      const bag=I.create();
      const kit=hard?{wood:1,fiber:1,berry:1,stone:1}:{wood:2,fiber:1,stone:1,berry:3,flower:1,dressing:1};
      for(const [k,n] of Object.entries(kit))I.add(bag,k,n);
      const home=I.create();
      I.add(home,'rope',1);
      const s={version:2,mode,seed,rng:seed>>>0,started:false,time:0,
        player:{x:0,y:0,facing:'down',walking:false,travel:0},
        hp:100,food:hard?62:81,heat:hard?67:82,spirit:hard?79:93,wet:0,pain:0,hot:0,
        bag,equip:{lamp:hard?36:52},lantern:false,pulse:0,flash:0,
        nodes:{[this.world.fire.id]:{fuel:hard?51:73},[this.world.chest.id]:{store:home}},
        structures:[],drops:[],animals:[],nextId:10000,raidAt:0,crowsAt:0,alertUntil:0,
        journal:[],marker:null,trail:{},visited:{home:true},seen:{},quests:{},
        stats:{gather:0,built:0,fish:0,driven:0,spoiled:0,ate:0},
        ritual:null,ritualWait:0,endless:false,won:false,dead:'',job:null
      };
      this.createAnimals(s);return s;
    }
    random(){
      this.s.rng=(Math.imul(this.s.rng,1664525)+1013904223)>>>0;
      return this.s.rng/4294967296;
    }
    note(msg,kind='info',icon=null){
      if(!this.sleeping||kind==='hurt')this.emit('note',{msg,kind,icon});
    }
    log(msg,icon='book'){
      const s=this.s,e=this.weather();
      // Each player ticks at dawn, but the party shares one log.
      const hour=Math.floor(e.hour);
      if(this.team&&s.journal.some(q=>q.day===e.day&&q.hour===hour&&q.msg===msg))return;
      s.journal.unshift({day:e.day,hour,msg,icon});
      if(s.journal.length>32)s.journal.pop();
    }
    qty(key){return I.qty(this.s.bag,key);}
    get hard(){return this.s.mode==='winter';}
    get capacity(){return (this.s.equip.pack?52:30)+(this.s.pet==='yak'?24:0);}
    get costOfPulse(){return this.s.charm==='damselfly'?8:12;}
    canSwitch(){
      const s=this.s;
      return !this.mariner()&&!s.down&&!s.siege&&!s.ritual&&!s.sleep&&
        (dist(s.player,Island.landmarks.home)<410||!!this.station('cabin',230));
    }
    changeLook(n){
      if(!Number.isInteger(n)||!Object.hasOwn(Fog.cast,n))return false;
      if(!this.canSwitch())return this.note('回到营地或小屋旁再更换角色','info','tent');
      if(this.s.look===n)return true;
      this.s.look=n;
      this.note('现在是'+Fog.cast[n].name+' · '+Fog.cast[n].skill,'open',Fog.costume(n,'stand'));
      this.emit('save');return true;
    }
    get active(){return !this.s.dead&&(!this.s.won||this.s.endless);}
    get questsDone(){return Fog.quest.filter(q=>this.s.quests[q.id]).length;}
    object(id){
      return this.world.objects[id]||this.s.structures.find(o=>o.id===id)||
        this.s.animals.find(o=>o.id===id)||this.s.drops.find(o=>o.id===id)||this.s.starfall?.stones.find(o=>o.id===id);
    }
    node(o){return this.s.nodes[o.id]??={};}
    add(key,n,life){
      const bag=this.s.bag,can=Math.min(n,I.room(bag,key,this.capacity));
      if(can)I.add(bag,key,can,life);
      if(n>can){
        const pack=I.create();I.add(pack,key,n-can,life);
        this.dropBag(pack,key);
        this.note('行囊已满，'+itemName(key)+'放在脚边','warn',key);
      }
      return can;
    }
    dropBag(bag,key){
      const s=this.s,p=s.player;
      const obj={...Island.at('parcel',p.x,p.y+13),id:s.nextId++,bag,sprite:key,at:s.time};
      s.drops.push(obj);
    }
    drop(key,n){
      if(!this.qty(key)||Fog.quest.some(q=>q.id===key))return;
      const bag=I.create();
      if(I.move(this.s.bag,bag,key,n)){
        this.dropBag(bag,key);this.note('放下了'+itemName(key)+' ×'+n,'info',key);
      }
    }
    adjust(changes){
      for(const [id,d] of Object.entries(changes))this.s[id]=clamp(this.s[id]+d,0,100);
    }
    use(key){
      const s=this.s,m=Fog.items[key];
      if(key==='lamp')return this.mariner()?undefined:this.light();
      if(!m||!this.qty(key))return this.note('背包里没有'+itemName(key),'warn',key);
      if(key==='lanternbrew'){
        if(s.equip.lamp>=100)return this.note('提灯已满','info','lamp');
        I.move(s.bag,null,key);s.equip.lamp=100;this.note('提灯已加满','fire','lamp');this.emit('save');return;
      }
      if(this.mariner()&&!m.effects&&!['oil','resin','glimmer'].includes(key))return this.note('回到营地后再使用','info',key);
      if(key==='recall')return this.returnHome();
      if(m.effects){
        if(!Object.entries(m.effects).some(([k,v])=>v>0&&s[k]<99.5))return this.note('还用不上，先收好','info',key);
        I.move(s.bag,null,key);this.adjust(m.effects);s.stats.ate++;
        if(s.charm==='emberwing'&&m.effects.food)this.adjust({heat:8});
        this.note(itemName(key)+'  ·  '+Fog.effectText(key),'eat',key);
      }else if(['resin','oil','glimmer'].includes(key)){
        if(s.equip.lamp>95)return this.note('灯油快满了','info','lamp');
        I.move(s.bag,null,key);
        s.equip.lamp=clamp(s.equip.lamp+({resin:24,oil:72,glimmer:12})[key],0,100);
        this.note('补充灯油  ·  '+Math.floor(s.equip.lamp)+'/100','fire','lamp');
      }else if(key==='wood'){
        const fire=this.station('fire',160);
        if(!fire)return this.note('靠近篝火再添柴','warn','wood');
        return this.feedFire(fire);
      }else if(key==='fish'){
        return this.craft('roast');
      }else return this.note(m.info,'info',key);
      s.started=true;this.emit('save');
    }
    light(){
      const s=this.s;
      if(!s.lantern&&s.equip.lamp<1)return this.note('灯油不足，用松脂、夜光菇或灯蛾油补充','warn','lamp');
      s.lantern=!s.lantern;s.started=true;
      this.note(s.lantern?'提灯亮起，长夜中可用闪光驱散影兽':'熄灭提灯','click','lamp');
    }
    burst(){
      const s=this.s;
      if(s.pulse>0)return this.note('再等 '+Math.ceil(s.pulse)+' 秒，灯芯还烫','warn','lamp');
      if(s.equip.lamp<this.costOfPulse)return this.note('闪光需要 '+this.costOfPulse+' 点灯火','warn','lamp');
      s.equip.lamp-=this.costOfPulse;s.flash=.81;s.pulse=6;s.started=true;
      const n=this.repel(s.player,s.look===0?562:468,8);
      this.note(n?'闪光驱散了 '+n+' 只影兽':'灯光划破了雾气','pulse','lamp');
      this.emit('pulse',{x:s.player.x,y:s.player.y});
    }
    yearIndex(d){return (d-1+(this.hard?3:0))%12;}
    season(dayNumber){
      const n=this.yearIndex(dayNumber);
      return n<3?'深秋':n<7?'寒冬':n<10?'春汛':'长夏';
    }
    weather(){
      const s=this.s,p=s.player;
      const hours=s.time/hour+8,h=hours%24,d=1+Math.floor((hours-6)/24),season=this.season(d);
      const zone=Island.biome(p.x,p.y);
      const early=(season==='寒冬'?1:season==='长夏'?-.85:0)+(this.hard?.9:0);
      const peril=s.peril.key;
      const night=Math.max(peril==='eclipse'?1:s.ritual?.64:0,1-cut(4.9+early,7.6+early,h),cut(16.6-early,19.7-early,h));
      const low=(h>=5&&h<11)||(h>=17&&h<23);
      const phase=(hours-6)%24;
      const front=random(d*5471+s.seed);
      const start=d===1?(this.hard?7:14):d===2?3:front.range(1.2,7.8);
      const span=d===1?(this.hard?6:2.7):d===2?6.5:front.range(4,11);
      const strength=d===1?(this.hard?.93:.5):season==='深秋'?.84:season==='长夏'?.5:1;
      const rain=s.ritual||peril==='tempest'?1:strength*cut(start,start+.55,phase)*(1-cut(start+span-.6,start+span,phase));
      const at=this.mariner();
      const snow=season==='寒冬'||(at?at.area==='ice':zone==='ridge'||zone==='summit')||!!s.ritual;
      const wind=s.ritual?1:clamp(.09+.17*night+rain*.58+Number(!at&&(zone==='ridge'||zone==='summit'||zone==='prairie'))*.31);
      const temp=Math.round(({深秋:10,寒冬:-7,春汛:13,长夏:22})[season]-night*16-rain*(snow?11:5)-
        (at?(at.area==='ice'?20:0):({ridge:17,pines:4,fen:2,summit:21,ember:-14,bloom:-3,prairie:2}[zone]||0))-(s.ritual?9:0));
      const forecast=phase<start?Math.ceil((start-phase)*hour):0;
      const event=s.ritual?'白灾':peril?Fog.Village.disasters[peril].name:rain>.18?(snow?'风雪':'阵雨'):night>.65?'夜雾':'晴';
      if(at)return {hour:h,day:d,phase,season,night,low,temp,zone,rain,snow,wind,forecast,event,fireD:Infinity,
        place:Fog.Sea.places[at.area]?.name||'雾钟海',bright:s.sea.beacon>s.time,sheltered:false,heat:false};
      let fire=null,fireD=Infinity,protect=null,sheltered=false;
      for(const o of [this.world.fire,...s.structures]){
        const dd=dist(o,p);
        if(dd>320||!(s.nodes[o.id]?.fuel>0))continue;
        if(o.kind==='fire'&&dd<fireD){fire=o;fireD=dd;}
        if(o.kind==='beacon'&&dd<=300)protect=o;
      }
      if(dist(this.world.tent,p)<145)sheltered=true;
      const road=s.structures.some(o=>o.kind==='floor'&&Math.abs(o.x-p.x)<=56&&Math.abs(o.y-p.y)<=42);
      const lodge=this.station('cabin',209),forge=this.station('smelter',171);
      if(lodge)sheltered=true;
      const heat=fireD<=221;
      const tree=this.station('startree',260);
      const friendly=this.fellows().some(a=>a.lantern&&dist(p,a)<245||a.starling&&dist(p,a)<170);
      const bright=heat||protect!==null||s.lantern||s.flash>0||friendly||!!lodge||!!forge||!!s.equip.starling||!!tree;
      const tidal=!road&&(!low&&Island.tide(p.x,p.y)||peril==='flood'&&Island.bank(p.x,p.y)<340);
      const mud=zone==='fen'&&this.world.index.each(p.x,p.y,185,136,o=>o.kind==='bog'&&
        ((p.x-o.x)/(o.h*.58))**2+((p.y-o.y)/(o.h*.39))**2<1);
      return {hour:h,day:d,phase,season,night,low,tidal,mud,temp,zone,rain,snow,wind,fire,fireD,heat,protect,sheltered,bright,forecast,lodge,forge,road,friendly,tree,event};
    }
    reveal(){
      const s=this.s,p=s.player,u=Math.floor(p.x/154),v=Math.floor(p.y/154);
      if(s.mapX===u&&s.mapY===v)return;
      s.mapX=u;s.mapY=v;
      for(let dx=-3;dx<=3;dx++)for(let dy=-2;dy<=2;dy++)
        if(dx*dx+dy*dy<10)s.trail[u+dx+(v+dy)*100]=true;
      for(const [key,place] of Object.entries(Island.landmarks))if(dist(place,p)<495&&!s.visited[key]){
        s.visited[key]=true;this.log('第一次抵达'+place.name,'map');
      }
      if(!this.goal?.routeName&&s.marker&&dist(p,s.marker)<180){s.marker=null;this.note('已到达标记地点','pickup','map');}
    }
    hurt(amount,cause){
      const s=this.s;
      if(!this.active||s.down||s.grace>s.time||amount<=0)return;
      s.hp=Math.max(0,s.hp-amount);
      if(s.pain<=0){s.pain=1.12;this.emit('ouch',cause);}
      if(s.hp<=0){
        if(this.team){this.team.down(cause);return;}
        s.dead=cause;this.halt();this.clearJob();this.log('旅途止于'+Island.landmarks[this.env.zone].name+'。','heart');
        this.emit('end','loss');
      }
    }
    metabolism(dt,env){
      const s=this.s;
      const {rain,snow,heat,night,temp,sheltered,bright,mud,tidal}=env;
      const wasFood=s.food,wasHeat=s.heat,wasSpirit=s.spirit;
      const soaked=(s.charm==='shell'?0:tidal?6:mud?9:0);
      const rate=rain*(snow?.85:2.8)*(s.equip.slicker?.18:1)+soaked;
      const dry=heat?5.6:sheltered?1:rain>.12?0:.46;
      s.wet=clamp(s.wet+((sheltered?0:rate)-dry)*dt,0,100);
      const cold=clamp(.16-temp*.059,0,2.7)+s.wet*.011;
      const defense=(s.hot>0?.35:1)*(s.equip.coat?.48:1)*(s.charm==='emberwing'?.68:1);
      const job=s.job?.kind==='harvest';
      const tired=night*(s.look===2?.5:1)*(bright?.013:.94)+s.wet*.0018+(env.zone==='fen'?.11:0)+(mud?.24:0);
      this.adjust({
        food:-dt*(this.hard?1.2:1)*(.307+(s.player.walking?.134:0)+(job?.075:0)+(s.heat<18?.112:0)),
        heat:dt*(heat?5.2:env.lodge||env.forge?2.5:temp>6&&s.wet<18?.25:-cold*defense),
        spirit:dt*((heat?.18:env.protect?.12:night<.1?.04:0)-tired)
      });
      if(env.tree||this.station('archway',266))this.adjust({hp:.23*dt,spirit:.58*dt});
      if(heat&&s.food>75&&s.spirit>68&&s.heat>55)s.hp=Math.min(100,s.hp+dt*.28);
      if(s.down)return;
      if(env.zone==='ember'&&!s.equip.goggles&&rain<.15&&!sheltered)s.food=Math.max(0,s.food-dt*.23);
      if(env.zone==='summit'&&!s.equip.goggles&&!heat&&!sheltered)s.spirit=Math.max(0,s.spirit-dt*.43);
      if(s.lantern){
        s.equip.lamp=Math.max(0,s.equip.lamp-dt*(.58+env.wind*.2)*(s.posts.summit.lit?.7:1)*(1-.05*Math.min(3,s.honors))*(s.charm==='damselfly'?.55:1));
        if(!s.equip.lamp){s.lantern=false;this.note('提灯熄灭了','hurt','lamp');}
      }
      if(wasFood>24&&s.food<=24)this.note('肚子在响，该找些吃的了','warn','bread');
      if(wasHeat>24&&s.heat<=24)this.note('再不取暖就要失温了','warn','thermometer');
      if(wasSpirit>32&&s.spirit<=32)this.note('夜雾追上来了，闻花、喝茶或回火边','warn','eye');
      if(s.heat<=0)this.hurt(2.35*dt,'失温');
      if(s.food<=0)this.hurt(1.65*dt,'饥饿');
      if(s.spirit<=0&&!bright)this.hurt(.7*dt,'心神耗尽');
    }
    tick(dt,drive={x:0,y:0}){
      if(!this.active)return;
      const s=this.s;
      if(s.sleep&&!this.team){this.nap(dt);return;}
      if(drive.x||drive.y)s.started=true;
      if(!s.started)return;
      const prev=this.env;
      if(!this.team)s.time+=dt;
      for(const k of ['hot','pulse','flash','pain'])s[k]=Math.max(0,s[k]-dt);
      if(s.down)return;
      if(this.mariner()){this.atSeaTick(dt,drive);return;}
      if(s.sleep&&this.team){this.team.rest(dt);this.env=this.weather();return;}
      this.move(dt,drive);
      if(s.job)this.runJob(dt);
      this.env=this.weather();
      const env=this.env;
      if(!this.team)this.campTick(dt,env);
      this.metabolism(dt,env);
      if(!this.active)return;
      if(!this.team)this.wildlife(dt,env);
      else this.moths(dt,env);
      if(!this.team&&s.ritual&&this.active)this.bellTick(dt,env);
      this.reveal();
      if(env.zone!==this.lastBiome){
        this.lastBiome=env.zone;this.emit('zone',env.zone);
      }
      if(prev.day!==env.day){
        this.log('天亮了。现在是'+env.season+'。','sun');
        this.emit('dawn',{day:env.day,season:env.season});
      }else if(!s.ritual&&prev.night<.12&&env.night>=.12)this.note('天快黑了。添柴，或带上提灯','warning','moon');
      else if(prev.rain<.16&&env.rain>=.16&&!s.ritual)this.note(env.snow?'风雪来临，体温流失加快':'下雨了，记得烘干衣物','warning',env.snow?'snow':'rain');
      if(Math.floor(s.time)!==Math.floor(s.time-dt)){
        if(!s.seen.story&&s.time>7&&!s.quests.chime){
          s.seen.story=1;
          this.note('手记里夹着一张纸条，记下了白鹿出没的地方','info','book');
          this.log('沿着西北方向的土路去铜叶谷，白鹿在那里等我。','stag');
        }
        this.companionStep();
        this.cool++;
        this.seasonal(env);this.ageFood(1,!!this.team);
        if(this.cool%4===0)this.emit('save');
      }
    }
  }
  return Journey;
})();
