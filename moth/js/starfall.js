'use strict';
// A short expedition between sundown and dawn. The island owns the stones,
// while every keeper can take part in gathering them.
(() => {
  const {Island,Inventory:I,random,dist,tau,depth,hour,itemName,costText}=Fog;
  const crops={
    carrot:{input:'seed',span:140,yield:{carrot:4,seed:2}},
    wheat:{input:'wheat',span:104,yield:{wheat:5,fiber:2}},
    berry:{input:'berry',span:123,yield:{berry:6}},
    cotton:{input:'cotton',span:148,yield:{cotton:5}},
    frostflower:{input:'frostflower',span:175,yield:{frostflower:4}},
    starfruit:{input:'shard',span:190,yield:{starfruit:4}}
  };
  const storage=o=>o?.kind==='chest'||o?.kind==='icebox'||o?.kind==='depot';
  const volume=o=>o?.kind==='depot'?180:o?.kind==='icebox'?75:45;
  Fog.crops=crops;Fog.storage=storage;Fog.volume=volume;
  Object.assign(Fog.Journey.prototype,{
    cultivate(o,key){
      const s=this.s;
      if(o?.kind!=='bed'||this.object(o.id)!==o||dist(s.player,o)>o.reach+2)return false;
      const n=this.node(o),plant=n.plant||'carrot',spec=crops[plant];
      if(n.crop==null){
        if(!Object.hasOwn(crops,key))return false;
        const need=crops[key].input;
        if(!I.move(s.bag,null,need))return this.note('还缺一份'+itemName(need),'warn',need);
        n.crop=0;n.plant=key;n.watered=false;
        this.note('种下了'+itemName(key)+'，雨水会加快生长','pickup',key);
      }else if(n.crop>=140){
        if(key!=='pick')return false;
        for(const [id,count] of Object.entries(spec.yield))this.add(id,count);
        this.note('收获'+costText(spec.yield),'pickup',plant);
        n.crop=null;n.plant=null;n.watered=false;
      }else{
        if(key!=='water'&&key!=='rot')return false;
        if(key==='water'&&n.watered)return this.note('这一茬已经浇过水了','info','water');
        if(!I.move(s.bag,null,key))return this.note('还缺一份'+itemName(key),'warn',key);
        const water=key==='water',gain=water?35:56;
        if(water)n.watered=true;
        n.crop=Math.min(140,n.crop+gain);
        this.note(n.crop>=140?'菜畦可以收获了':(water?'浇水成功 · 生长 +25%':'施肥成功 · 生长 +40%'),'craft',key);
      }
      s.started=true;this.emit('save');return true;
    },
    nightTick(env){
      const s=this.s;
      if(env.phase<12){
        if(s.starfall){
          if(s.starfall.stones.length)this.announce('天亮了，没收走的坠星已经化成了露水','sun');
          s.starfall=null;
        }
        return;
      }
      if(s.starfall?.day===env.day)return;
      const rnd=random(s.seed+env.day*9841),stones=[];
      const many=this.team?this.team.games().length:1;
      const count=many+2,offset=rnd()*tau;
      for(let i=0;i<count;i++){
        const region=i<2?Island.landmarks.home:
          Object.values(Island.landmarks)[1+((s.seed+env.day*3+i-2)%9)];
        for(let tries=0;tries<160;tries++){
          // A sector can fall entirely over the eastern bay. Widen the
          // search around that same landmark before trying the next region.
          const ang=tries<10?offset+tau*i/count+rnd.range(-.7,.7):rnd()*tau;
          const d=i<2?rnd.range(811,1610):rnd.range(340,tries<60?720:1130);
          const x=Math.round(region.x+Math.cos(ang)*d),y=Math.round(region.y+Math.sin(ang)*d*depth);
          const at={x,y};
          if(Island.bank(x,y)<95||this.blocked(x,y)||this.world.index.each(x,y,128,90,v=>dist(v,at)<(v.rx||10)+50)
            ||s.structures.some(v=>dist(v,at)<(v.rx||30)+61)||stones.some(v=>dist(v,at)<470))continue;
          // Islands have no disconnected land. Avoid a full route search on
          // every night tick, especially when a player has walled off a hut.
          if([0,1,2,3].every(q=>this.blocked(x+68*Math.cos(q*tau/4),y+52*Math.sin(q*tau/4))))continue;
          stones.push({...Island.at('meteor',x,y),id:s.nextId++});break;
        }
      }
      s.starfall={day:env.day,until:s.time+(24-env.phase)*hour,stones,total:stones.length};
      if(!stones.length)return;
      this.announce('流星雨！地图上有 '+stones.length+' 颗坠星，天亮前去拾取','shard');
      this.log('入夜，金色流星划过天际。在地图上找坠星，清晨六时前收齐有额外赠礼。','shard');
    },
    gatherStar(o){
      const s=this.s,event=s.starfall;
      if(!event||!event.stones.includes(o)||dist(o,s.player)>o.reach+3||event.until<=s.time)return false;
      event.stones=event.stones.filter(q=>q!==o);
      s.stats.gather+=2;this.add('shard',2);
      this.emit('pulse',o);this.emit('float',{x:o.x,y:o.y-38,key:'shard',msg:'星晶 +2'});
      if(!event.stones.length){
        s.nights=(s.nights||0)+1;
        for(const g of this.team?.games()||[this]){g.add('recall',1);g.add('starfruit',2);}
        this.announce('收齐了今夜的坠星！每人获得归航坠和两枚灯星果','recall');
        this.log('我们收齐了第 '+event.day+' 夜的坠星。','shard');
      }else this.announce('带回星晶 · 还剩 '+event.stones.length+' 颗坠星','shard');
      this.emit('save');return true;
    },
    returnHome(){
      const s=this.s;
      if(s.siege||s.ritual||s.down)return this.note('现在无法使用归航坠','warn','recall');
      const cabin=this.object(s.refuge),home=cabin?.kind==='cabin'?cabin:Island.landmarks.home;
      if(dist(home,s.player)<244)return this.note('你已经在归宿旁了','info','tent');
      const spot=this.landing(home);
      if(!spot||!I.move(s.bag,null,'recall'))return false;
      this.emit('pulse',{...s.player});this.halt();this.clearJob();s.marker=null;
      Object.assign(s.player,spot);s.started=true;this.env=this.weather();this.reveal();
      this.emit('pulse',{...s.player});this.note('归航坠把你送回了'+(home===cabin?'小屋':'营地'),'repair','recall');
      this.emit('save');return true;
    }
  });
})();
