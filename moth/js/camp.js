'use strict';
(() => {
  const {Island,Inventory:I,dist,items,itemName,gear,recipes,stations,clamp,hour}=Fog;
  const recipeFor=id=>recipes.find(r=>r.id===id);
  Object.assign(Fog.Journey.prototype,{
    station(kind,reach=266){
      const s=this.s,p=s.player;
      let near=null,distance=reach;
      for(const o of [this.world.fire,...s.structures]){
        if(o.kind!==kind&&!(kind==='pot'&&o.kind==='kitchen'))continue;
        const d=dist(p,o);
        if(d<distance){near=o;distance=d;}
      }
      return near;
    },
    reason(id){
      const s=this.s,r=recipeFor(id);
      if(!r)return '没有这种配方';
      if(this.mariner())return '回港后才能制作';
      const role=Fog.Village.roles.findIndex(o=>o.recipe===id);
      if(role>=0&&(s.look!==role||s.skills[role].path<0))return Fog.cast[role].name+'选择专长后解锁';
      if(r.need==='fire'&&!this.weather().heat)return '需要靠近燃烧的篝火';
      if(r.need&&r.need!=='fire'&&!this.station(r.need))return '需要靠近'+stations[r.need];
      if(gear[id]&&s.equip[id])return gear[id][1]?'工具仍可使用':'已经穿戴';
      if(id==='hot'&&s.hot>0)return '暖手石还有余温';
      return I.missing(s.bag,r.cost);
    },
    craft(id){
      const s=this.s,r=recipeFor(id),why=this.reason(id);
      if(why){this.note(why,'warn',id);return false;}
      if(r.group==='营地'||r.group==='家园'){
        this.halt();this.clearJob();this.emit('place',id);return true;
      }
      if(!I.pay(s.bag,r.cost))return false;
      if(gear[id])s.equip[id]=gear[id][1]||1;
      else if(id==='hot')s.hot=100;
      else this.add(id,r.count);
      this.note('制成了'+r.title+(gear[id]?.[1]?'  ·  可用 '+gear[id][1]+' 次':''),'craft',id);
      s.started=true;this.emit('save');return true;
    },
    softGround(o){
      return !o.rx&&!!Fog.harvest[o.kind]&&!['shoal','saltpan'].includes(o.kind);
    },
    placement(id,pos){
      const s=this.s,p=s.player,obj=this.blueprint(id,pos);
      if(s.structures.length>=240)return '岛上已有 240 座建筑，请先整理营地';
      if(!Number.isFinite(obj.x+obj.y))return '请选择空地';
      if(dist(obj,p)>432)return '离得太远了，靠近些再搭建';
      if(this.isModule(id))return this.modulePlacement(obj);
      if([p,...this.fellows()].some(a=>dist(obj,a)<obj.rx+35))return '给守灯人留条路';
      if(Island.tide(obj.x,obj.y)||Island.bank(obj.x,obj.y)<obj.rx+24)return '岸边地基不稳';
      const tooNear=o=>{
        if(o.kind==='floor'||this.softGround(o))return false;
        if(this.isModule(o.kind))return Math.abs(o.x-obj.x)<o.rx+obj.rx+3&&Math.abs(o.y-obj.y)<o.ry+obj.ry+3;
        // Test the two actual footprints instead of the canopy widths.
        // Tall cabins can share a lane with crops in front or fences behind.
        return ((o.x-obj.x)/(obj.rx+(o.rx||28)+18))**2+
          ((o.y-obj.y)/(obj.ry+(o.ry||21)+16))**2<1;
      };
      if(this.world.index.each(obj.x,obj.y,375,308,tooNear)||s.structures.some(tooNear))return '这里有东西挡着';
      return this.reason(id);
    },
    build(id,pos){
      const s=this.s,r=recipeFor(id);
      if(!r||!['营地','家园'].includes(r.group))return false;
      const why=this.placement(id,pos);
      if(why){this.note(why,'warn');return false;}
      if(!I.pay(s.bag,r.cost))return false;
      const o={...this.blueprint(id,pos),id:s.nextId++,built:true};
      if(this.team)o.owner=this.team.seat;
      const state=this.node(o);
      if(!this.isModule(id)){
        // Cover grass and loose branches while this foundation exists. Never
        // reset their original cooldown or grant items for building on them.
        this.world.index.each(o.x,o.y,188,120,a=>{
          if(this.softGround(a)&&!s.nodes[a.id]?.covered&&
            ((o.x-a.x)/(o.rx+10))**2+((o.y-a.y)/(o.ry+8))**2<1){
            this.node(a).covered=o.id;(state.under??=[]).push(a.id);
          }
        });
      }
      if(id==='fire')state.fuel=58;
      this.initSite(o,state);
      if(id==='beacon')state.fuel=202;
      if(id==='rack')state.dry=[];
      if(id==='bed'){state.crop=0;state.plant='carrot';}
      if(Fog.storage(o))state.store=I.create();
      s.started=true;s.structures.push(o);s.stats.built++;this.gainSkill(2);
      this.note(r.title+'搭好了','craft',id);
      this.log('在'+Island.landmarks[this.env.zone].name+'搭起了'+r.title+'。',id);
      this.emit('dust',o);this.emit('save');return true;
    },
    dismantle(o){
      if(!o?.built||dist(o,this.s.player)>o.reach+1||this.object(o.id)!==o)return false;
      if(this.s.siege?.id===o.id||this.s.siege?.fire===o.id)return this.note('守营中，先别拆这里','warn');
      if(this.team&&o.owner!==this.team.seat&&this.team.seat!==0)return this.note('只有建造者或队长可以拆除','warn');
      const s=this.s,node=this.node(o);
      if(o.kind==='paddock'&&s.pasture.brood)return this.note('幼崽还在牧场里，先别拆','warn');
      if(node.store&&I.mass(node.store)>0||node.dry?.length)return this.note('先把里面的东西取出来','warn');
      const r=recipeFor(o.kind);
      for(const id of node.under||[])if(s.nodes[id]?.covered===o.id)delete s.nodes[id].covered;
      s.structures=s.structures.filter(a=>a!==o);delete s.nodes[o.id];
      for(const [k,n] of Object.entries(r.cost))if(n>=2)this.add(k,Math.floor(n/2));
      this.note('拆除了'+r.title+'，收回部分材料','pickup',o.kind);
      this.emit('dust',o);this.emit('save');return true;
    },
    feedFire(o){
      const s=this.s,node=this.node(o),lit=node.fuel>0;
      if(o.kind!=='fire'||dist(o,s.player)>171)return this.note('离火堆太远了','warn','wood');
      if(node.fuel>170)return this.note('火焰很旺，暂时不用添了','info','flame');
      if(!I.pay(s.bag,lit?{wood:1}:{wood:1,fiber:1})){
        return this.note(lit?'需要 1 份木柴':'生火需要 1 份木柴和 1 份干草','warn','wood');
      }
      node.fuel=Math.min(188,(node.fuel||0)+(lit?29:38));
      s.started=true;
      this.note((lit?'添了木柴':'火堆点着了')+'  ·  燃料 '+Math.ceil(node.fuel)+' 秒','fire','flame');
      this.emit('save');
    },
    tend(o){
      const s=this.s,st=this.node(o);
      if(o.kind==='rack'){
        const i=st.dry.findIndex(n=>n<=0);
        if(i>=0){
          st.dry.splice(i,1);this.add('dried',1);this.note('收下了风干鱼','pickup','dried');
        }else{
          if(st.dry.length>=2||!this.qty('fish')){
            if(!st.dry.length)return this.note('从河里捞些银鳟来晾晒吧','info','net');
            return this.note(this.env.rain>.16?'下雨了，等雨停再晒吧':'还要晾 '+Math.ceil(Math.min(...st.dry))+' 秒','info','rack');
          }
          const n=Math.min(2-st.dry.length,this.qty('fish'));
          I.pay(s.bag,{fish:n});
          for(let i=0;i<n;i++)st.dry.push(72);
          this.note('挂起 '+n+' 条银鳟，晴天需晾晒 72 秒','pickup','fish');
        }
      }
      if(o.kind==='bed'){
        if(st.crop>=140)return this.cultivate(o,'pick');
        this.emit('panel',{panel:'garden',focus:o.id});return;
      }
      if(o.kind==='beacon'){
        if(st.fuel>155)return this.note('守夜灯还能燃烧 '+Math.ceil(st.fuel)+' 秒','info','lamp');
        if(!I.pay(s.bag,{oil:1}))return this.note('需要一瓶灯蛾油','warn','oil');
        st.fuel+=155;this.note('守夜灯重新加满了','fire','lamp');
      }
      s.started=true;this.emit('save');
    },
    transfer(o,key,inward,all=false){
      const s=this.s;
      if(!Fog.storage(o)||this.object(o.id)!==o||dist(s.player,o)>o.reach+.5)return;
      const storage=this.node(o).store;
      const [from,to]=inward?[s.bag,storage]:[storage,s.bag];
      if(!items[key]||items[key].weight<=0)return this.note('雾钟信物不会占负重，随身携带就好','info',key);
      const n=Math.min(all?I.qty(from,key):1,I.room(to,key,inward?Fog.volume(o):this.capacity));
      if(!n)return this.note(inward?'箱子放满了':'行囊放满了','warn',key);
      if(I.move(from,to,key,n)){this.emit('sound','pickup');this.emit('save');}
    },
    ageFood(dt,onlyBag=false){
      dt*=this.env.season==='长夏'?1.55:this.env.season==='寒冬'?.7:1;
      const s=this.s,n=I.decay(s.bag,dt);
      if(n){s.stats.spoiled+=n;this.note(n+' 份食物变质了，可给菜畦施肥','warn','rot');}
      if(onlyBag)return;
      for(const o of [this.world.chest,...s.structures]){
        if(Fog.storage(o))I.decay(this.node(o).store,dt*(o.kind==='icebox'?.1:.5));
      }
      for(const o of s.drops)if(I.decay(o.bag,dt))o.sprite='rot';
    },
    campTick(dt,env){
      this.homesteadTick(dt,env);
      this.seaWorld(dt);this.villageStep(dt);
      const s=this.s;
      for(const o of [this.world.fire,...s.structures]){
        const node=this.node(o);
        if(node.fuel>0){
          const rate=o.kind==='fire'?(1+env.rain*.65+env.wind*.16)*(s.posts.ember.lit?.76:1):1;
          node.fuel=Math.max(0,node.fuel-dt*rate);
          if(node.fuel===0&&dist(s.player,o)<421)this.note(o.kind==='fire'?'篝火熄灭了，重新生火需要干草':'守夜灯熄灭了','warn',o.kind);
        }
        if(node.dry&&env.rain<=.16){
          for(let i=0;i<node.dry.length;i++){
            if(node.dry[i]<=0)continue;
            node.dry[i]=Math.max(0,node.dry[i]-dt);
            if(!node.dry[i]&&node.dry.indexOf(0)===i)this.note('晾晒架上的鱼干好了','pickup','dried');
          }
        }
        if(node.crop!=null&&node.crop<140){
          if(s.peril.key==='beetle'&&!s.structures.some(q=>q.kind==='conservatory'&&dist(o,q)<380)&&
            !(this.team?this.team.games():[this]).some(g=>!g.mariner()&&g.s.pet==='hound'&&dist(g.s.player,o)<420))continue;
          node.crop+=dt*(140/Fog.crops[node.plant||'carrot'].span)*(this.irrigated(o)?1.6:1)*(s.posts.bloom.lit?1.4:1)*(env.rain>.15&&!env.snow?1.65:env.season==='寒冬'?.6:1);
          if(node.crop>=140)this.note(itemName(node.plant||'carrot')+'可以收获了','pickup',node.plant||'carrot');
        }
      }
    },
    sleep(hours){
      const s=this.s;
      if(![3,6].includes(hours)||dist(s.player,this.world.tent)>this.world.tent.reach+1)return false;
      if(s.ritual||s.siege)return this.note('风暴未散，先守住营地','warn');
      if(s.food<5+hours*4)return this.note('饿得睡不着，先吃点东西','warn','bread');
      const fire=this.node(this.world.fire);
      if(fire.fuel<=hour*hours)return this.note('先添柴，至少备好 '+Math.ceil(hour*hours)+' 秒燃料','warn','wood');
      if(s.lastRest>s.time)return this.note('刚醒来，再活动一会儿吧','info');
      this.halt();this.clearJob();s.started=true;s.lantern=false;
      s.sleep={remaining:hours*hour,total:hours*hour};
      this.emit('sound','open');
      return true;
    },
    nap(dt){
      const s=this.s,z=s.sleep;
      if(!z)return;
      this.sleeping=true;
      const span=Math.min(z.remaining,dt*17);
      const before=this.env.day;
      for(let passed=0;passed<span;){
        const step=Math.min(.32,span-passed);passed+=step;
        s.time+=step;z.remaining-=step;
        this.env=this.weather();this.campTick(step,this.env);
        this.adjust({hp:step*.49,spirit:step*.73,heat:step*1.25,wet:-step*2,food:-step*4/hour});
        for(const key of ['hot','flash','pulse','pain'])s[key]=Math.max(0,s[key]-step);
        if(Math.floor(s.time)>Math.floor(s.time-step))this.ageFood(1);
        if(this.node(this.world.fire).fuel<=0)break;
      }
      this.sleeping=false;
      if(this.env.day!==before)this.log('睡梦中，天亮了。','sun');
      if(z.remaining<.001||this.node(this.world.fire).fuel<=0)this.wake();
    },
    wake(){
      const s=this.s;
      if(!s.sleep)return;
      s.lastRest=s.time+27;s.sleep=null;
      this.note(this.node(this.world.fire).fuel?'在帐篷里睡了一觉，精神好多了':'冷风把你吹醒了，添点柴吧','open','tent');
      this.emit('save');
    }
  });
})();
