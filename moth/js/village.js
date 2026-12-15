'use strict';
(()=>{
  const {Journey,Island,Inventory:I,dist,clamp,itemName,random,day}=Fog;
  const roles=[
    {active:'篝火回声',desc:'让身边的伙伴回暖 32 点，点亮提灯。',recipe:'lanternbrew',branch:['余烬 · 灯火额外恢复 25','守望 · 范围扩大，驱散影兽']},
    {active:'山野回春',desc:'为身边的伙伴恢复 20 点生命。',recipe:'salve',branch:['生息 · 额外恢复 18 点生命','调养 · 恢复 18 点饱食']},
    {active:'星幕庇护',desc:'恢复 24 点心神，免伤 6 秒。',recipe:'starvial',branch:['长夜 · 庇护延长到 12 秒','望潮 · 修复船身 18 点']},
    {active:'乘风而行',desc:'步行和航行加速 25%，持续 14 秒。',recipe:'windcake',branch:['长风 · 效果延长到 25 秒','领航 · 额外获得 2 份船材']}
  ];
  const pets={
    fox:{name:'红狐',cost:{berry:2},info:'每 60 秒在林地翻出一份宝物。'},
    hound:{name:'猎犬',cost:{wood:1,berry:2},info:'附近有影兽或野猪就吠叫预警，偶尔替你赶跑影兽。'},
    yak:{name:'牦牛',cost:{fiber:3,carrot:1},info:'驮运物资，随行时负重上限增加 24。'}
  };
  const disasters={
    flood:{name:'洪水',hint:'离开岸边，铺木地板保持干燥。'},
    tempest:{name:'雷暴',hint:'回到小屋、帐篷或灯塔旁，躲开闪电。'},
    beetle:{name:'虫灾',hint:'普通菜畦停止生长。暖棚或猎犬能护住作物。'},
    eclipse:{name:'极夜',hint:'天光消失了，点灯或留在火边。'}
  };
  const buildings=['kitchen','depot','conservatory','paddock','lighthouse','archway'];
  function init(s){
    s.pasture??={counts:{},brood:null};
    s.skills??=roles.map(()=>({xp:0,path:-1}));
    s.skillAt??=0;s.pet??='';s.petAt??=0;s.tailwind??=0;
    s.peril??={key:'',next:Math.max(s.time+26,day*3+25),ends:0,count:0,warned:false};
  }
  // Every four events contain each hazard once, without consuming wildlife RNG.
  function forecast(s){
    const keys=Object.keys(disasters),round=Math.floor(s.peril.count/keys.length);
    const rand=random(s.seed^Math.imul(round+1,0x9e3779b1));
    for(let i=keys.length-1;i>0;i--){
      const j=rand.int(0,i);[keys[i],keys[j]]=[keys[j],keys[i]];
    }
    return keys[s.peril.count%keys.length];
  }
  const level=s=>{
    const n=new Set(s.structures.filter(o=>buildings.includes(o.kind)||o.kind==='cabin').map(o=>o.kind)).size;
    return n>=5&&s.sea.stage>=3?3:n>=3?2:n>=1?1:0;
  };
  const villageNames=['营火地','小聚落','守灯村','日轮港'];
  Object.assign(Fog,{Village:{init,roles,pets,disasters,buildings,forecast,level,villageNames}});
  Object.assign(Journey.prototype,{
    gainSkill(n){
      const s=this.s,x=s.skills[s.look],xp=x.xp;
      x.xp=Math.min(30,x.xp+n);
      if(xp<4&&x.xp>=4)this.note('领悟了「'+roles[s.look].active+'」 · 点头像或按 Z','repair','seamap');
      if(xp<10&&x.xp>=10)this.note('点头像选择专长，解锁独家配方','repair',roles[s.look].recipe);
    },
    useSkill(){
      const s=this.s,b=s.skills[s.look],a=this.mariner(),sea=s.sea,r=roles[s.look];
      if(b.xp<4)return this.note('采集或建造，积累 4 点阅历','info','book');
      if(s.skillAt>s.time)return this.note('还需休整 '+Math.ceil(s.skillAt-s.time)+' 秒','info','sun');
      s.skillAt=s.time+42;s.started=true;
      const friends=this.team?this.team.games():[this];
      for(const g of friends){
        const q=g.s,other=g.mariner();
        if(q.down||!!other!==!!a||a&&other.area!==a.area)continue;
        if(!a&&dist(q.player,s.player)>(s.look===0&&b.path===1?820:410))continue;
        if(s.look===0){
          g.adjust({heat:32});
          q.equip.lamp=Math.min(100,q.equip.lamp+(b.path===0?40:15));
          if(!a){q.lantern=true;if(b.path===1)g.repel(q.player,542,8);}
        }
        if(s.look===1)g.adjust({hp:b.path===0?38:20,food:b.path===1?18:0});
        if(s.look===2){
          g.adjust({spirit:24});
          const until=s.time+(b.path===0?12:6);
          q.grace=Math.max(q.grace||0,until);
          if(other)other.shield=until;
        }
        if(s.look===3)q.tailwind=s.time+(b.path===0?25:14);
        g.note(r.active+' · '+Fog.cast[s.look].name,'pulse',r.recipe);
        if(!other)g.emit('pulse',q.player);
      }
      if(s.look===2&&b.path===1&&sea.stage===3)sea.ship.hp=Math.min(Fog.Sea.maxHull(sea),sea.ship.hp+18);
      if(s.look===3&&b.path===1&&sea.stage===3)sea.ship.spares=Math.min(8,sea.ship.spares+2);
      this.emit('save');return true;
    },
    petCommand(key,id){
      const s=this.s,p=s.pasture,stock=p.counts;
      if(this.mariner()||!this.station('paddock',270))return this.note('先在家园搭建牧场，靠近后照料伙伴','info','paddock');
      if(key==='leavepet'){
        if(I.mass(s.bag)>this.capacity-(s.pet==='yak'?24:0))return this.note('行囊太重，先把东西存起来','warn','yak');
        s.pet='';
      }else{
        if(!Object.hasOwn(pets,id))return;
        const pet=pets[id],count=stock[id]||0;
        if(key==='adopt'){
          if(count+(p.brood?.id===id?1:0)>=6)return this.note('同类最多照料六只','info',id);
          if(!I.pay(s.bag,pet.cost))return this.note(I.missing(s.bag,pet.cost),'warn',id);
          stock[id]=count+1;
          this.announce(pet.name+'来到牧场了',id);
        }else if(key==='breed'){
          if(p.brood||count<2||count>=6)return this.note('同类需要两只，牧场同时只能照料一窝','warn',id);
          if(!I.pay(s.bag,{fiber:2,berry:2}))return this.note('需要两份干草和两枚山莓','warn','berry');
          const seconds=level(s)>=2?54:72;
          p.brood={id,until:s.time+seconds};this.announce('正在照顾'+pet.name+'幼崽 · '+seconds+' 秒后长大',id);
        }else if(key==='follow'){
          if(s.pet===id)return;
          if(s.pet==='yak'&&I.mass(s.bag)>this.capacity-24)return this.note('行囊太重，先把东西存起来','warn','yak');
          const assigned=this.team?this.team.room.members.filter(m=>m.game.s.pet===id).length:0;
          if(count<=assigned)return this.note('伙伴已经出发了，先驯养一只新的','warn',id);
          s.pet=id;s.petAt=s.time+(id==='fox'?60:0);this.note(pet.name+'跟上来了','open',id);
        }else return;
      }
      s.started=true;this.emit('save');return true;
    },
    villageOrder(key,id){
      const s=this.s;
      if(s.down||s.sleep||!this.active)return;
      if(key==='talent')return this.useSkill();
      if(key==='path'){
        const b=s.skills[s.look];
        if(b.xp<10||b.path!==-1||!['0','1'].includes(id))return;
        b.path=Number(id);
        this.note('专长生效 · 解锁'+itemName(roles[s.look].recipe),'craft',roles[s.look].recipe);this.emit('save');return true;
      }
      if(['adopt','follow','breed','leavepet'].includes(key))return this.petCommand(key,id);
      if(this.mariner())return;
      if(key==='grow'){
        const o=this.object(Number(id));
        if(o?.kind!=='conservatory'||dist(o,s.player)>o.reach+1)return;
        const n=this.node(o);
        if(n.ready&&n.ready<=s.time){
          delete n.ready;this.add('berry',4);this.add('carrot',3);this.add('wheat',2);this.gainSkill(2);
          this.note('暖棚丰收 · 山莓、胡萝卜和麦子','pickup','conservatory');
        }else if(!n.ready){
          if(!I.pay(s.bag,{water:1,seed:1}))return this.note('暖棚需要一份泉水和菜种','info','seed');
          n.ready=s.time+80;this.note('已播种，80 秒后再来','repair','seed');
        }else return this.note('再等 '+Math.ceil(n.ready-s.time)+' 秒','info','seed');
        s.started=true;this.emit('save');return true;
      }
    },
    companionStep(){
      const s=this.s;
      if(!s.pet||s.time<s.petAt||s.down)return;
      if(s.pet==='fox'){
        const key=['amber','resin','mushroom','pearl','flower'][Math.floor(this.random()*5)];
        this.add(key,1);this.note('红狐挖到了'+itemName(key),'pickup',key);s.petAt=s.time+60;
      }else if(s.pet==='hound'){
        const danger=s.animals.find(a=>['shade','boar'].includes(a.kind)&&!a.gone&&dist(s.player,a)<630);
        if(danger){
          this.note('猎犬示警 · '+itemName(danger.kind)+'在附近','warning','hound');
          if(danger.kind==='shade')this.repel(s.player,530,5);
          s.petAt=s.time+14;
        }
      }
    },
    villageStep(dt){
      const s=this.s,p=s.pasture,e=s.peril;
      if(p.brood&&p.brood.until<=s.time){
        const k=p.brood.id;p.counts[k]++;p.brood=null;
        this.announce(pets[k].name+'幼崽已经长大了',k);
      }
      if(e.key&&s.time>=e.ends){
        this.announce(disasters[e.key].name+'结束了','sun');
        e.key='';e.warned=false;e.count++;e.next=s.time+day*random(s.seed+e.count).range(.92,1.6);
      }
      if(!e.key&&s.time>=e.next-25&&!e.warned){
        e.warned=true;const k=forecast(s);this.announce('气象预警 · '+disasters[k].name+'将至',k);
      }
      if(!e.key&&s.time>=e.next&&!s.siege&&!s.ritual){
        e.key=forecast(s);e.ends=s.time+44;e.bolt=s.time+9;
        this.announce(disasters[e.key].name+' · '+disasters[e.key].hint,e.key);
        this.log('群岛遭遇了'+disasters[e.key].name+'。',e.key);
      }
      if(e.key==='tempest'&&e.bolt<=s.time){
        e.bolt=s.time+9;
        for(const g of this.team?this.team.games():[this]){
          g.emit('sound','thunder');
          if(g.mariner()||g.s.down||g.env.sheltered||g.station('lighthouse',310))continue;
          g.adjust({heat:-7,spirit:-8});g.s.pain=.65;g.note('雷声震得耳朵发麻，快找掩护','warning','tempest');
        }
      }
    }
  });
})();
