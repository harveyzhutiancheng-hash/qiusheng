'use strict';
(() => {
  const {Island,Inventory:I,harvest,itemName,gear,siteNames,findPath,clamp,dist,depth,direction,day}=Fog;
  const names={
    kitchen:'开火',depot:'仓库',conservatory:'照料暖棚',paddock:'照料伙伴',lighthouse:'看海图',archway:'村落',
    meteor:'拾取坠星',icebox:'打开冰柜',startree:'星灯树',mill:'查看磨坊',observatory:'观星台',glasshouse:'查看花房',kiln:'查看地火窑',
    cabin:'进小屋',well:'打水',hutch:'照料兔舍',apiary:'收蜂蜜',fence:'修围栏',gate:'开门',flag:'守营挑战',tower:'补充松脂',loom:'织布',smelter:'冶炼',boar:'驱赶野猪',
    crate:'查看遗珍',buoy:'查看潮位',sign:'看路牌',tent:'进帐篷',bell:'查看雾钟',pot:'炖煮',rack:'晾晒',bed:'照料菜畦',chest:'打开木箱',
    bench:'使用工作台',beacon:'添灯油',boat:'与渡鸦交易',arch:'研磨极光镜',fox:'喂食',hare:'喂胡萝卜',
    stag:'献上供果',parcel:'拾回物资',shade:'闪光驱散'
  };
  const reachable=o=>o&&o.kind!=='raven';
  Object.assign(Fog.Journey.prototype,{
    halt(){this.route=[];this.goal=null;this.s.player.walking=false;},
    clearJob(){
      const s=this.s;
      if(s.job?.kind==='fish')this.emit('fishOff');
      s.job=null;
    },
    blocked(x,y){
      if(this.world.blocked(x,y))return true;
      return this.s.structures.some(o=>this.siteBlocks(o,x,y));
    },
    live(o){
      return !!(reachable(o)&&!o.gone&&!this.s.nodes[o.id]?.covered&&!(o.kind==='saltpan'&&!this.env.low)&&!(this.s.nodes[o.id]?.until>this.s.time)&&(names[o.kind]||harvest[o.kind]||o.kind==='fire'));
    },
    label(o){
      if(!o)return '互动';
      const s=this.s,state=s.nodes[o.id];
      if(o.zone&&s.posts[o.zone]?.lit)return '乘热气球';
      if(o.kind==='gate')return state.broken?'修院门':state.open?'关门':'开门';
      if(o.kind==='flag'&&s.siege)return '稳固营旗';
      if(o.kind==='hive'&&!this.hiveSafe(o,this.env))return '取蜂蜜 · 有蜂群';
      if(o.kind==='fox'&&o.fed>this.s.time)return '查看红狐';
      if(o.kind==='fire')return state?.fuel>0?'添柴':'生火';
      if(o.kind==='bed')return state?.crop>=140?'收获':state?.crop!=null?'照料菜畦':'播种';
      if(o.kind==='rack'&&state?.dry?.some(v=>v<=0))return '收鱼干';
      if(o.kind==='bell'&&s.ritual)return s.ritual.ready?'敲响雾钟':'守护火种';
      if(o.kind==='bell'&&this.questsDone===3&&!s.won)return '唤醒雾钟';
      if(o.kind==='parcel')return '拾取'+itemName(o.sprite);
      if(harvest[o.kind])return harvest[o.kind][0];
      return names[o.kind]||siteNames[o.kind]||'查看';
    },
    hint(o){
      if(!o)return '';
      const d=harvest[o.kind],node=this.s.nodes[o.id];
      if(d){
        if(o.kind==='hive'&&!this.hiveSafe(o,this.env))return '蜂群活跃，可能损失 12 点生命';
        const tool=d[4];
        if(tool&&!this.s.equip[tool])return '需要'+itemName(tool);
        return Object.entries(d[1]).map(([k,q])=>itemName(k)+' ×'+q).join(' · ');
      }
      if(o.kind==='fire')return node?.fuel?'剩余燃料 '+Math.ceil(node.fuel)+' 秒':'木柴 ×1 · 干草 ×1';
      if(o.kind==='beacon')return '剩余 '+Math.ceil(node.fuel)+' 秒';
      if(o.kind==='rack'&&node?.dry?.length)return node.dry.some(n=>n<=0)?'鱼干已做好':Math.ceil(Math.min(...node.dry))+' 秒后风干';
      if(o.kind==='bed')return node?.crop==null?'选择要种的作物':itemName(node.plant||'carrot')+' · '+Math.floor(clamp(node.crop/140)*100)+'%';
      if(o.kind==='meteor')return '星晶 ×2 · 清晨 6 时消失';
      if(o.kind==='bell')return '雾钟信物 '+this.questsDone+' / 3';
      return '';
    },
    nearest(){
      const s=this.s,p=s.player;
      let best=null,score=Infinity;
      const compare=o=>{
        if(!this.live(o))return;
        const d=dist(p,o);
        if(d>o.reach)return;
        const facing=direction(o.x-p.x,o.y-p.y)===p.facing;
        let rating=d/Math.max(60,o.reach)-(facing?.17:0);
        if(o.kind==='shade')rating-=1;
        if(o.kind==='fence'&&s.nodes[o.id]?.strength>=99)rating+=1.5;
        if(o.kind==='bell'&&s.ritual?.ready)rating-=1;
        if(harvest[o.kind]?.[4]&&!s.equip[harvest[o.kind][4]])rating+=.22;
        if(rating<score){best=o;score=rating;}
      };
      this.world.index.each(p.x,p.y,250,215,compare);
      s.starfall?.stones.forEach(compare);
      s.structures.forEach(compare);s.drops.forEach(compare);s.animals.forEach(compare);
      return best;
    },
    pathTo(target,radius=0){
      const p=this.s.player;
      const result=findPath({x:p.x,y:p.y/depth},{x:target.x,y:target.y/depth},(x,y)=>this.blocked(x,y*depth),radius);
      if(!result)return null;
      return result.map(q=>({x:q.x,y:q.y*depth}));
    },
    travelToMarker(){
      const s=this.s,p=s.player,m=s.marker;
      if(!m)return false;
      if(dist(m,p)<122){this.note('已经到了标记附近','info','map');s.marker=null;return true;}
      const target=this.world.index.list(m.x,m.y,24,24).find(a=>a.rx&&dist(m,a)<26)||
        s.structures.find(a=>dist(m,a)<26);
      const r=target?target.reach*.84:46;
      const route=this.pathTo(m,r);
      if(route&&!route.length){this.note('已经到了标记附近','info','map');s.marker=null;return true;}
      if(!route){
        this.note('路标在障碍物里，往空地挪一点吧','warn','map');
        return false;
      }
      this.halt();this.clearJob();s.started=true;
      this.route=route;this.goal={x:m.x,y:m.y,routeName:m.name};
      return true;
    },
    go(point,o=null){
      const s=this.s,p=s.player;
      if(!this.active)return;
      if(s.job?.kind==='fish'&&o&&s.job.id===o.id)return this.catchFish();
      this.halt();this.clearJob();
      if(o&&!this.live(o))return;
      if(o&&dist(o,p)<=o.reach)return this.interact(o);
      const pos=o||point;
      if(!o&&Island.water(pos.x,pos.y,0))return this.note('河面很急，要从桥上过','info','map');
      const route=this.pathTo(pos,o?o.reach*.83:26);
      if(!route)return this.note('这里被挡住了，换条路吧','info');
      if(!route.length)return;
      this.route=route;this.goal={x:pos.x,y:pos.y,id:o?.id};
      s.started=true;
    },
    walkSpeed(drive){
      const s=this.s;
      return 216*(s.tailwind>s.time?1.25:1)*(s.look===3?1.1:1)*(s.posts.prairie.lit?1.12:1)*
        (this.env.road?1.35:1)*(this.env.mud?.6:1)*(s.equip.boots?1.18:1)*
        (s.heat<15?.77:1)*(s.food<10?.8:1)*(drive.sprint?1.4:1);
    },
    // One movement solver for keyboard, analog stick and network prediction.
    // Only the supplied position changes, so prediction never consumes
    // food, cancels a job or modifies the authoritative snapshot.
    steer(p,drive,distance){
      const len=Math.hypot(drive.x,drive.y);
      if(len<=.09||distance<=0)return;
      const stride=distance*Math.min(len,1),steps=Math.ceil(stride/3),step=stride/steps;
      const dx=drive.x/len*step,dy=drive.y/len*step*depth;
      for(let i=0;i<steps;i++){
        const x=p.x+dx,y=p.y+dy;
        if(!this.blocked(x,y)){p.x=x;p.y=y;continue;}
        const o=this.world.obstacleAt(x,y);
        if(o){
          // Compute the ellipse tangent in ground coordinates. Even a
          // head-on approach can follow the rim without stepping inside.
          const nx=(p.x-o.x)/(o.rx*o.rx),ny=(p.y-o.y)*depth/(o.ry*o.ry);
          // Measure which side of the approach line we are on. The offset
          // is independent of frame length. Resolve a near-centred hit the
          // same way after the server rounds positions to two decimals.
          const offset=drive.y*(p.x-o.x)-drive.x*(p.y-o.y)/depth;
          const side=offset<-.5*len?-1:1;
          const travel=side*step*.94/(Math.hypot(nx,ny)||1);
          const tx=p.x-ny*travel,ty=p.y+nx*travel*depth;
          if(!this.blocked(tx,ty)){p.x=tx;p.y=ty;continue;}
        }
        // Shorelines and constructed walls still stop a head-on approach.
        if(dx&&!this.blocked(x,p.y))p.x=x;
        else if(dy&&!this.blocked(p.x,y))p.y=y;
        else break;
      }
    },
    move(dt,drive){
      const s=this.s,p=s.player,speed=this.walkSpeed(drive);
      const before={x:p.x,y:p.y};
      let arrived=null;
      if(Math.hypot(drive.x,drive.y)>.09){
        this.halt();this.clearJob();
        this.steer(p,drive,dt*speed);
      }else if(this.route.length){
        let remaining=dt*speed;
        while(this.route.length&&remaining>0){
          const to=this.route[0],d=dist(p,to);
          const u=d>0?Math.min(remaining/d,1):1;
          const nx=p.x+u*(to.x-p.x),ny=p.y+u*(to.y-p.y);
          if(this.blocked(nx,ny)){this.halt();break;}
          p.x=nx;p.y=ny;
          if(u===1)this.route.shift();
          remaining-=d;
        }
        if(!this.route.length){
          arrived=this.goal;this.goal=null;
          if(arrived?.routeName){
            s.marker=null;this.note('已到达'+arrived.routeName+'附近','pickup','map');
          }
        }
      }
      const d=dist(p,before);
      p.walking=d>.02;
      if(p.walking){
        p.travel+=d;
        p.facing=direction(p.x-before.x,(p.y-before.y)/depth);
        if(drive.sprint)s.food=Math.max(0,s.food-dt*.45);
      }
      if(arrived?.id!==undefined){
        const o=this.object(arrived.id);
        if(this.live(o))this.interact(o);
      }
    },
    action(){
      const s=this.s;
      if(s.job?.kind==='fish')return this.catchFish();
      if(s.job)return;
      this.halt();
      const o=this.nearest();
      if(o)this.interact(o);
      else this.note('靠近后互动，或直接点选目标','info');
    },
    interact(o,confirmed=false){
      const s=this.s;
      if(!this.live(o))return;
      if(dist(s.player,o)>o.reach+1)return this.note('它跑远了','info');
      this.halt();this.clearJob();
      s.player.facing=o.x>=s.player.x?'right':'left';
      const kind=o.kind,d=harvest[kind];
      if(kind==='hive'&&!confirmed&&!this.hiveSafe(o)){
        this.emit('panel',{panel:'hive',focus:o.id});return;
      }
      if(d){
        if(d[4]&&!s.equip[d[4]]){
          this.note('需要'+itemName(d[4])+'，可以在随身制作里找到','info',d[4]);
          this.emit('panel',{panel:'craft',focus:d[4]});return;
        }
        s.started=true;
        if(kind==='shoal'){
          s.job={kind:'fish',id:o.id,left:6.4,span:6.4,phase:0};
          this.emit('sound','splash');return;
        }
        s.job={kind:'harvest',id:o.id,left:d[2],span:d[2]};
        this.emit('sound',d[4]||'rustle');return;
      }
      switch(kind){
        case 'kitchen':this.emit('panel',{panel:'craft',focus:'chowder'});break;
        case 'depot':this.emit('panel',{panel:'chest',focus:o.id});break;
        case 'conservatory':this.villageOrder('grow',String(o.id));break;
        case 'paddock':this.emit('panel',{panel:'pasture',focus:o.id});break;
        case 'lighthouse':this.emit('panel',{panel:'harbor'});break;
        case 'archway':this.emit('panel',{panel:'village'});break;
        case 'fire':this.feedFire(o);break;
        case 'boar':this.burst();break;
        case 'startree':this.note('星灯树 · 树下能持续恢复生命和心神','repair','startree');break;
        case 'icebox':this.emit('panel',{panel:'chest',focus:o.id});break;
        case 'meteor':s.started=true;s.job={kind:'harvest',id:o.id,left:1.6,span:1.6};this.emit('sound','rustle');break;
        case 'smelter':case 'loom':this.emit('panel',{panel:'craft',focus:kind==='loom'?'cloth':'ingot'});break;
        case 'mill':case 'observatory':case 'kiln':case 'glasshouse':this.emit('panel',{panel:'post',focus:o.id});break;
        case 'well':case 'hutch':case 'apiary':case 'gate':case 'fence':case 'tower':this.collectSite(o);break;
        case 'flag':if(s.siege)this.mendFlag(o);else this.emit('panel',{panel:'flag',focus:o.id});break;
        case 'buoy':this.emit('panel',{panel:'weather'});break;
        case 'sign':this.emit('panel',{panel:'map'});break;
        case 'bench':this.emit('panel',{panel:'craft',focus:'coat'});break;
        case 'pot':this.emit('panel',{panel:'craft',focus:'soup'});break;
        case 'shade':this.burst();break;
        case 'beacon':case 'rack':case 'bed':this.tend(o);break;
        case 'parcel':this.recover(o);break;
        case 'fox':case 'hare':this.befriend(o);break;
        case 'bell':if(s.ritual){this.ring();break;}
        // fall through: the quiet bell opens its own repair panel.
        default:this.emit('panel',{panel:kind,focus:o.id});
      }
    },
    recover(o){
      const key=o.sprite,n=Math.min(I.qty(o.bag,key),I.room(this.s.bag,key,this.capacity));
      if(!n)return this.note('行囊装不下了','warn','pack');
      I.move(o.bag,this.s.bag,key,n);
      if(!I.qty(o.bag,key))this.s.drops=this.s.drops.filter(a=>a!==o);
      this.note(itemName(key)+' +'+n,'pickup',key);
      this.emit('save');
    },
    wear(tool){
      const s=this.s;
      if(!s.equip[tool])return;
      s.equip[tool]--;
      if(!s.equip[tool]){delete s.equip[tool];this.note(itemName(tool)+'已用坏，记得补做','warn',tool);}
    },
    runJob(dt){
      const s=this.s,j=s.job,o=this.object(j.id);
      if(j.kind==='revive')return this.rescueStep(dt);
      if(!o||dist(s.player,o)>o.reach+3||!this.live(o)){this.clearJob();return;}
      j.left-=dt;
      if(j.kind==='fish'){
        j.phase=(j.span-j.left)*.92%2;
        if(j.left<=0){this.clearJob();this.note('鱼游开了，再试一次','warn','net');}
      }else if(j.left<=0){
        this.clearJob();
        if(o.kind==='meteor')this.gatherStar(o);else this.harvest(o);
      }
    },
    catchFish(){
      const j=this.s.job;
      if(!j||j.kind!=='fish')return;
      const o=this.object(j.id);this.clearJob();
      if(!o||!this.live(o)||dist(this.s.player,o)>o.reach+4)return;
      if(Math.abs(j.phase-1)>(this.team?.4:.235)){
        this.note('没捞到，等鱼漂游进金色区域再收网','warn','fish');this.emit('sound','splash');return;
      }
      this.s.stats.fish+=this.s.charm==='shell'?4:2;this.harvest(o);
    },
    harvest(o){
      const s=this.s,[,yielding,,delay,tool]=harvest[o.kind];
      if(!this.live(o)||tool&&!s.equip[tool])return;
      const state=this.node(o),first=Object.keys(yielding)[0],result=[];
      if(o.kind==='hive'&&!this.hiveSafe(o)){
        this.hurt(12,'惊动蜂群');
        if(!this.active)return;
        this.note('惊动了蜂群，生命 −12','hurt','bee');
      }
      for(const [key,base] of Object.entries(yielding)){
        const extra=s.look===1&&['flower','berry','carrot','mushroom','wheat','cotton','frostflower','peach','fiber'].includes(key)&&key===first;
        const n=o.kind==='shoal'&&s.charm==='shell'?base*2:base+Number(extra);
        result.push(itemName(key)+' +'+n);this.add(key,n);s.stats.gather+=n;
      }
      this.gainSkill(1);
      state.until=s.time+day*delay*(this.env.season==='寒冬'&&['bramble','root','cap','herb','hive'].includes(o.kind)?2:1);
      this.emit('float',{x:o.x,y:o.y-46,key:first,msg:result.join('   ')});
      this.emit('sound','pickup');
      if(tool)this.wear(tool);
      if(!s.seen[o.kind]){
        s.seen[o.kind]=1;
        const find={glowcap:'夜光菇可以补充灯火，留两朵研磨极光镜。',root:'胡萝卜能吸引白鹿。带上山莓和月白花去铜叶谷。',outcrop:'雾晶找到了。天黑后，带着提灯来霜石门。',shoal:'在晾晒架上风干两条鱼，去潮骨湾和渡鸦交换。'};
        if(find[o.kind]){this.note(find[o.kind],'info',first);this.log(find[o.kind],first);}
      }
      this.emit('save');
    }
  });
})();
