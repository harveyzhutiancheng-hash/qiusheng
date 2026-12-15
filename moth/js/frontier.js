'use strict';
// All simulation below runs unchanged in a solo game and on the room authority.
(() => {
  const {Island,Inventory:I,dist,depth,tau,clamp,itemName,day}=Fog;
  const posts={
    prairie:{kind:'mill',cost:{wheat:3,wood:2},info:'磨坊转动，所有人的步速提高 12%。',gift:'loaf'},
    summit:{kind:'observatory',cost:{frostflower:2,ore:2},info:'重校星图，提灯持续耗油减少 30%。',gift:'tonic'},
    bloom:{kind:'glasshouse',cost:{peach:3,amber:2},info:'温室复苏，全岛菜畦生长加快 40%。',gift:'pie'},
    ember:{kind:'kiln',cost:{basalt:2,coal:2},info:'窑火复燃，所有篝火节省 24% 的燃料。',gift:'stew'}
  };
  const runes=['sun','moon','moth','snow'];
  const isWall=o=>o.kind==='gate'||o.kind==='fence';
  const inside=(a,b,margin=0)=>Math.abs(a.x-b.x)<b.rx+margin&&Math.abs(a.y-b.y)<b.ry+margin*.78;
  const home=Island.landmarks.home;
  Object.assign(Fog,{posts,runes,isWall});
  Object.assign(Fog.Journey.prototype,{
    frontierInit(){
      const s=this.s;
      s.starfall??=null;s.nights??=0;
      s.posts??={};s.honors??=0;s.siegeWait??=0;s.siege??=null;
      for(const key of Object.keys(posts)){
        const a=s.posts[key]??={given:{},lit:false,claimed:0};
        a.trial??=Fog.Trials.initial(key,s.seed);
      }
      if(!s.frontier){
        s.frontier=1;
        for(const [zone,l] of Object.entries(Island.landmarks)){
          if(!posts[zone])continue;
          for(const [dx,dy] of [[-630,366],[578,-375],[311,600]]){
            const x=l.x+dx,y=l.y+dy;
            if(this.blocked(x,y))continue;
            s.animals.push({...Island.at('boar',x,y),id:s.nextId++,homeX:x,homeY:y,travel:0,until:0,flip:false,ready:0});
          }
        }
      }
    },
    fellows(){return this.neighbors?.()||[];},
    isModule(id){return id==='floor'||id==='fence'||id==='gate';},
    blueprint(id,pos){
      const o=Island.at(id,Math.round(pos.x),Math.round(pos.y));
      if(!this.isModule(id))return o;
      const wall=isWall(o);
      o.side=!!(wall&&pos.side);
      const dx=o.side?56:0,dy=wall&&!o.side?41.5:0;
      o.x=Math.round((pos.x-dx)/112)*112+dx;
      o.y=Math.round((pos.y-dy)/83)*83+dy;
      if(wall){o.rx=o.side?13:59;o.ry=o.side?44:12;}
      return o;
    },
    modulePlacement(o){
      const s=this.s;
      if(Island.bank(o.x,o.y)<60||Island.tide(o.x,o.y))return '水边不能铺设';
      if(isWall(o)&&[s.player,...this.fellows()].some(a=>inside(a,o,16)))return '有人站在这里';
      if(this.world.index.each(o.x,o.y,220,170,a=>!!a.rx&&
          Math.abs(o.x-a.x)<a.rx+(o.rx||44)&&Math.abs(o.y-a.y)<a.ry+(o.ry||29)))return '这里的树石或建筑挡住了位置';
      for(const a of s.structures){
        if(o.kind==='floor'||a.kind==='floor'){
          if(o.kind===a.kind&&o.x===a.x&&o.y===a.y)return '这里已经铺过地板';
        }else if(isWall(a)){
          if(a.x===o.x&&a.y===o.y)return '这里已经立了围栏或院门';
        }else if(Math.abs(o.x-a.x)<a.rx+o.rx&&Math.abs(o.y-a.y)<a.ry+o.ry)return '太靠近其他建筑';
      }
      return this.reason(o.kind);
    },
    siteBlocks(o,x,y){
      if(!o.rx)return false;
      if(isWall(o)){
        const state=this.s.nodes[o.id];
        return !state?.open&&!state?.broken&&inside({x,y},o);
      }
      return ((x-o.x)/o.rx)**2+((y-o.y)/o.ry)**2<1;
    },
    initSite(o,n){
      if(isWall(o)){n.strength=100;n.open=false;}
      if(o.kind==='tower'){n.charge=6;n.next=0;}
      if(o.kind==='well'||o.kind==='apiary'){n.stock=o.kind==='well'?2:0;n.progress=0;}
      if(o.kind==='hutch')n.feed=75;
    },
    irrigated(o){return this.s.structures.some(a=>a.kind==='well'&&dist(o,a)<360);},
    collectSite(o){
      const s=this.s;
      if(!o||this.object(o.id)!==o||dist(o,s.player)>o.reach+1)return;
      const n=this.node(o),k=o.kind;
      if(isWall(o)){
        if(n.broken||k==='fence'){
          if(n.strength>=99.9)return this.note('围栏完好，能挡住野猪和来袭的影兽','info','fence');
          if([s.player,...this.fellows()].some(p=>inside(p,o,4)))return this.note('有人站在缺口，先让开一点','warn');
          if(!I.pay(s.bag,{wood:1}))return this.note('修复需要一份木柴','warn','wood');
          n.strength=100;n.broken=false;
          this.note('修复完成','craft',k);
        }else{
          if(n.open&&[s.player,...this.fellows()].some(p=>inside(p,o,4)))return this.note('有人站在门口','warn');
          n.open=!n.open;this.emit('sound','open');
        }
      }else if(k==='tower'){
        if(n.charge>=6)return this.note('哨塔已蓄满 6 次驱雾波','info',k);
        if(!I.pay(s.bag,{resin:1}))return this.note('用一份松脂为哨塔充能','info','resin');
        n.charge=6;this.note('哨塔已充满','craft',k);
      }else if(k==='well'||k==='apiary'){
        const well=k==='well',key=well?'water':'honey';
        if(!n.stock)return this.note(!well&&this.env.rain>.2?'下雨了，蜜蜂在休息':'还需 '+Math.ceil((well?30:100)-n.progress)+' 秒','info',k);
        this.add(key,n.stock);this.note(itemName(key)+' +'+n.stock,'pickup',key);n.stock=0;
      }else if(k==='hutch'){
        if(n.feed>0)return this.note('兔子正在收集窝里的绒棉，还需 '+Math.ceil(n.feed)+' 秒','info','hare');
        if(n.feed===0){
          this.add('cotton',3);this.add('rot',2);n.feed=null;
          this.note('绒棉 +3 · 腐殖土 +2，再喂一次可以继续养','pickup','cotton');
        }else if(I.pay(s.bag,{wheat:1})||I.pay(s.bag,{carrot:1})){
          n.feed=75;this.note('兔子吃饱了，75 秒后再来','eat','hare');
        }else return this.note('带一根胡萝卜或一份麦穗来','info','wheat');
      }else return;
      s.started=true;this.emit('save');
    },
    house(o,mode){
      const s=this.s;
      if(o?.kind!=='cabin'||dist(o,s.player)>o.reach+1)return;
      if(mode==='home'){
        s.refuge=s.refuge===o.id?null:o.id;
        this.note(s.refuge?'已设为归宿':'已恢复营地归宿','repair','cabin');
      }else{
        if(s.siege||s.ritual)return this.note('先守住营地','warn');
        if(s.food<16||s.restUntil>s.time)return this.note(s.food<16?'先吃点东西':'歇过了，稍后再来','warn');
        s.restUntil=s.time+48;
        this.adjust({food:-12,hp:22,heat:48,spirit:26,wet:-60});
        this.note('在屋里烤了会儿火，生命 +22','repair','cabin');
      }
      s.started=true;this.emit('save');
    },
    homesteadTick(dt,env){
      const s=this.s;
      for(const o of s.structures){
        const n=this.node(o);
        if(o.kind==='hutch'&&n.feed>0)n.feed=Math.max(0,n.feed-dt);
        if(o.kind==='well'||o.kind==='apiary'){
          const well=o.kind==='well',span=well?30:100;
          if(n.stock>=(well?4:3)||(!well&&env.rain>.2))continue;
          const nearHouse=!well&&s.structures.some(a=>a.kind==='cabin'&&dist(a,o)<417);
          n.progress+=dt*(nearHouse?2:1);
          if(n.progress>=span){n.stock++;n.progress-=span;}
        }
        if(o.kind==='tower'&&n.charge&&n.next<=s.time&&this.repel(o,336,6)){
          n.charge--;n.next=s.time+7;this.emit('pulse',o);this.emit('sound','pulse');
        }
      }
      if(s.siege)this.siegeTick(dt);
      if(Number.isFinite(env.phase))this.nightTick(env);
    },
    missingPost(key){
      const post=posts[key],a=this.s.posts[key];
      return Object.fromEntries(Object.entries(post.cost).map(([k,n])=>[k,n-(a.given[k]||0)]).filter(([,n])=>n>0));
    },
    tune(key,op){
      const s=this.s,o=this.world.outposts[key];
      if(!o||dist(s.player,o)>o.reach+1||!Object.hasOwn(posts,key))return;
      const spec=posts[key],a=s.posts[key];
      if(a.lit){
        if(op!=='gift'||a.claimed===this.env.day)return;
        a.claimed=this.env.day;this.add(spec.gift,2);
        this.note('取到'+itemName(spec.gift)+' ×2','pickup',spec.gift);
      }else if(op==='pay'){
        let n=0;
        for(const [id,need] of Object.entries(this.missingPost(key))){
          const q=Math.min(need,this.qty(id));
          if(q&&I.move(s.bag,null,id,q)){a.given[id]=(a.given[id]||0)+q;n+=q;}
        }
        this.note(n?'投入了 '+n+' 份物资':'还没带来相应的材料',n?'craft':'info',o.kind);
      }else if(!Object.keys(this.missingPost(key)).length){
        if(op==='reset'){a.trial=Fog.Trials.initial(key,s.seed);this.emit('save');return;}
        if(!Number.isInteger(op)||op<0||op>8)return;
        this.emit('sound','click');
        if(Fog.Trials.turn(key,a.trial,op)){
          a.lit=true;
          this.announce(itemName(o.kind)+'亮起来了，热气球已通航','balloon');
          this.log('修复了'+itemName(o.kind)+'。'+spec.info,o.kind);
          this.emit('pulse',o);
          if(this.postCount()===4)this.announce('四座驿站连通了！以后搭乘气球不再消耗灯火。','balloon');
        }
      }else return;
      s.started=true;this.emit('save');
    },
    postCount(){return Object.values(this.s.posts).filter(a=>a.lit).length;},
    port(){
      const p=this.s.player;
      if(dist(p,home)<410)return 'home';
      for(const [z,o] of Object.entries(this.world.outposts))if(this.s.posts[z].lit&&dist(p,o)<357)return z;
      return null;
    },
    landing(target){
      for(let radius=0;radius<=660;radius+=28){
        for(let i=0;i<(radius?24:1);i++){
          const x=target.x+Math.cos(i*tau/24)*radius,y=target.y+Math.sin(i*tau/24)*radius*depth;
          if(!this.blocked(x,y)&&!this.blocked(x-10,y)&&!this.blocked(x+10,y))return {x,y};
        }
      }
    },
    fly(dest){
      const s=this.s,port=this.port(),cost=this.postCount()===4?0:8;
      if(!port||!this.postCount()||dest===port||(dest!=='home'&&!s.posts[dest]?.lit))return false;
      if(s.siege||s.ritual)return this.note('先守住营地再启程','warn');
      if(s.equip.lamp<cost)return this.note('气球需要 8 点灯火','warn','lamp');
      const target=Island.landmarks[dest],arrival=this.landing(target);
      if(!arrival)return this.note('着陆点被挡住了','warn');
      this.halt();this.clearJob();
      s.equip.lamp-=cost;if(!s.equip.lamp)s.lantern=false;
      Object.assign(s.player,arrival);s.marker=null;s.started=true;
      s.flight=s.time+2.6;this.env=this.weather();this.reveal();
      this.note('热气球抵达'+target.name,'repair','balloon');
      this.emit('save');return true;
    },
    announce(msg,icon){
      if(this.team)this.team.announce(msg,icon);
      else this.note(msg,'repair',icon);
    },
    siegeReason(o){
      const s=this.s;
      if(o?.kind!=='flag'||dist(o,s.player)>o.reach+1)return '靠近营旗再试';
      if(s.ritual||s.siege)return '已有挑战正在进行';
      if(Fog.Sea.hasCrew(this))return '等船上的伙伴归航再开始守营';
      if(s.siegeWait>s.time)return '休整 '+Math.ceil(s.siegeWait-s.time)+' 秒后再试';
      if(![this.world.fire,...s.structures].some(f=>f.kind==='fire'&&dist(o,f)<465&&s.nodes[f.id].fuel>=42))return '46 米内需要一处至少有 42 秒燃料的篝火';
      return '';
    },
    defend(o){
      const s=this.s,why=this.siegeReason(o);
      if(why){this.note(why,'warn');return false;}
      const f=[this.world.fire,...s.structures].find(f=>f.kind==='fire'&&dist(o,f)<465&&s.nodes[f.id].fuel>=42);
      s.siege={id:o.id,fire:f.id,hp:100,wave:0,next:3,age:0};
      s.started=true;this.announce('守营开始！保护营旗，别让篝火熄灭','flag');
      this.emit('save');return true;
    },
    mendFlag(o){
      const s=this.s,b=s.siege;
      if(!b||b.id!==o.id||dist(o,s.player)>o.reach+2)return;
      if(b.hp>=100)return this.note('营旗完好，用闪光驱赶影兽','info','lamp');
      if(!I.pay(s.bag,{wood:1}))return this.note('修复营旗需要 1 份木柴','warn','wood');
      b.hp=Math.min(100,b.hp+38);this.note('营旗耐久 '+Math.ceil(b.hp),'repair','flag');
    },
    siegeTick(dt){
      const s=this.s,b=s.siege,o=this.object(b.id);
      b.age+=dt;
      const wave=s.animals.filter(a=>a.raider&&!a.gone);
      if(!s.nodes[b.fire]?.fuel)b.hp-=dt*7;
      if(!wave.length&&b.next===null)b.next=b.age+5;
      const won=b.wave===3&&!wave.length;
      if(b.hp<=0||won){
        s.animals=s.animals.filter(a=>!a.raider);
        s.siegeWait=s.time+(won?90:35);s.siege=null;
        if(won&&b.hp>0){
          s.honors++;
          for(const g of this.team?.games()||[this]){
            g.add('honor',1);g.add('ingot',1);g.add('tonic',1);
          }
          this.log('守住了三波蚀灯兽。全队得到守夜勋章。','honor');
          this.announce('守营成功！每人获得勋章、铁锭和回春露','honor');
        }else this.announce('营旗倒下了。休整 35 秒后可以再战。','flag');
        this.emit('save');return;
      }
      if(b.next!==null&&b.age>=b.next){
        b.wave++;b.next=null;
        const n=b.wave+1+Math.min(3,this.fellows().length),offset=this.random()*tau;
        for(let i=0;i<n;i++){
          const r=offset+tau*i/n,rad=582+i*29;
          const a={...Island.at('shade',o.x+Math.cos(r)*rad,o.y+Math.sin(r)*rad*depth),travel:0,
            id:s.nextId++,fear:0,raider:true,born:s.time,contact:0,walking:true,flip:false};
          if(b.wave===3&&!i){a.elite=true;a.h*=1.45;}
          s.animals.push(a);
        }
        this.announce('第 '+b.wave+' 波 · '+n+' 只影兽从浓雾里扑来','shade');
        this.emit('sound','howl');
      }
      for(const a of wave){
        if(a.fear>s.time){a.gone=true;continue;}
        const d=Math.max(1,dist(a,o)),speed=(a.elite?70:66+11*b.wave)*dt;
        const x=a.x+(o.x-a.x)*speed/d,y=a.y+(o.y-a.y)*speed/d;
        const wall=s.structures.find(v=>isWall(v)&&this.siteBlocks(v,x,y));
        a.flip=o.x<a.x;a.walking=false;
        if(wall){
          const n=s.nodes[wall.id];n.strength=Math.max(0,n.strength-dt*(a.elite?19:11));
          if(!n.strength)n.broken=true;
        }else if(d>66){
          a.walking=true;a.travel+=speed;a.x=x;a.y=y;
        }else{
          a.siphon=s.time+.2;
          b.hp-=dt*(a.elite?10:5);
        }
      }
    },
    boar(a,dt,env){
      const s=this.s,p=s.player,t=s.time,d=dist(a,p);
      a.walking=false;
      if(a.fear>t||s.down){a.rush=null;return;}
      if(a.rush){
        if(t<a.rush.start)return;
        const nx=a.x+a.rush.dx*dt,ny=a.y+a.rush.dy*dt;
        if(d<81||t>a.rush.end||this.blocked(nx,ny)){
          if(d<81&&s.pain<=0&&!env.heat&&!env.lodge){this.hurt(14,'野猪冲撞');this.adjust({spirit:-6});}
          a.rush=null;a.ready=t+6;
        }else{a.x=nx;a.y=ny;a.travel+=dt*345;a.walking=true;}
      }else if(t>=a.ready&&d<386&&!env.heat&&!env.lodge){
        const v=347/Math.max(d,1);
        a.flip=a.x>p.x;
        a.rush={dx:(p.x-a.x)*v,dy:(p.y-a.y)*v,start:t+1.36,end:t+2.73};
        this.note('野猪低头了，往两侧闪开或按闪光！','warning','boar');
      }
    }
  });
})();
