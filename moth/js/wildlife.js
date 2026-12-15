'use strict';
(() => {
  const {Island,Inventory:I,clamp,dist,depth,tau,day,random}=Fog;
  function creature(s,kind,x,y,flip=false){
    const a={...Island.at(kind,x,y),id:s.nextId++,homeX:x,homeY:y,travel:0,flip,walking:false,until:0};
    s.animals.push(a);return a;
  }
  // Animals pick very short routes. Spirits are able to slip through trees.
  function stride(game,a,goal,pace,dt,ghost=false){
    const d=dist(a,goal);
    if(d<3)return false;
    const step=Math.min(pace*dt,d);
    const vx=(goal.x-a.x)*step/d,vy=(goal.y-a.y)*step/d;
    for(const side of [0,1,-1]){
      const nx=a.x+(side?(.49*vx+.87*side*vy/depth):vx);
      const ny=a.y+(side?(.49*vy-.87*side*vx*depth):vy);
      if(!ghost&&game.blocked(nx,ny))continue;
      a.walking=true;a.travel+=step;
      if(Math.abs(nx-a.x)>.08)a.flip=nx<a.x;
      a.x=nx;a.y=ny;return true;
    }
    return false;
  }
  function away(o,from,amount=300){
    const d=Math.max(dist(from,o),.01);
    return {x:o.x+(o.x-from.x)*amount/d,y:o.y+(o.y-from.y)*amount/d};
  }
  Object.assign(Fog.Journey.prototype,{
    createAnimals(s){
      const r=random(s.seed+2736);
      creature(s,'fox',295,-39,true).until=5;
      creature(s,'hare',-99,114).until=3;
      const deer=Island.landmarks.orchard;
      creature(s,'stag',deer.x,deer.y).until=5;
      for(const [name,place] of Object.entries(Island.landmarks)){
        if(name==='home')continue;
        for(let i=0;i<4;i++){
          for(let trial=0;trial<28;trial++){
            const x=place.x+r.int(-760,711),y=place.y+r.int(-610,682);
            if(this.world.blocked(x,y)||dist(place,{x,y})<200)continue;
            creature(s,i===2?'fox':'hare',x,y,r()>.5).until=r.range(1,11);
            break;
          }
        }
      }
    },
    befriend(o){
      const s=this.s;
      if(dist(s.player,o)>o.reach+1)return;
      if(o.fed>s.time){
        this.note(o.kind==='fox'?'小狐狸跟着你，还能赶走影兽 '+o.guards+' 次':'小家伙已经吃饱了','info',o.kind);return;
      }
      if(o.kind==='fox'){
        if(!I.pay(s.bag,{fish:1})&&!I.pay(s.bag,{berry:2}))return this.note('红狐想吃一条银鳟，或两枚山莓','info','fox');
        o.fed=s.time+day;o.owner=this.team?.seat;o.guards=3;o.goal=null;o.returnAt=s.time+3;
        this.note('红狐会陪你一天，帮你赶跑影兽三次','pickup','fox');
        this.log('红狐吃饱了，一路跟在我身后。','fox');
      }else{
        if(!I.pay(s.bag,{carrot:1}))return this.note('身上没有胡萝卜','info','hare');
        o.fed=s.time+day;
        this.add('flower',2);this.add('seed',2);this.adjust({spirit:9});
        this.note('野兔刨出了月白花 ×2、菜种 ×2，心神 +9','pickup','hare');
      }
      s.started=true;this.emit('save');
    },
    roam(a,dt,e){
      const s=this.s,p=s.player,t=s.time,d=dist(p,a);
      a.walking=false;
      const stag=a.kind==='stag';
      if(stag){
        a.gone=e.hour<6||e.hour>=18;
        if(a.gone)return;
      }
      if(a.kind==='fox'&&a.fed>t){
        if(a.guards&&d<369){
          const threat=s.animals.find(b=>b.kind==='shade'&&b.fear<t&&dist(p,b)<220);
          if(threat){
            a.guards--;threat.fear=t+7;
            threat.source={x:p.x,y:p.y};s.stats.driven++;
            this.emit('dust',threat);
            this.note('红狐赶跑了影兽，还能帮忙 '+a.guards+' 次','pickup','fox');
          }
        }
        if(d>499&&t>a.returnAt){
          for(let k=0;k<8;k++){
            const x=p.x+140*Math.cos(k*.79),y=p.y+98*Math.sin(k*.79);
            if(!this.blocked(x,y)){a.x=x;a.y=y;break;}
          }
          a.returnAt=t+3;
        }else if(d>126)stride(this,a,p,clamp(d*1.28,95,282),dt);
        else a.flip=p.x<a.x;
        return;
      }
      if(d>1100)return;
      if(stag&&d<245||this.goal?.id===a.id){
        a.goal=null;a.flip=p.x<a.x;a.until=t+1;return;
      }
      if(a.kind==='hare'&&d<82&&p.walking&&a.fed<=t){
        a.goal=away(a,p,134);a.until=t+1.05;
      }
      if(a.until<=t){
        const angle=this.random()*tau,r=stag?75:193;
        a.goal={x:a.homeX+r*Math.cos(angle),y:a.homeY+r*depth*Math.sin(angle)};
        a.until=t+3+this.random()*6;
      }
      if(a.goal){
        const speed=stag?47:a.kind==='fox'?74:115;
        if(!stride(this,a,a.goal,speed,dt))a.goal=null;
      }
    },
    repel(source,radius,seconds){
      const s=this.s;let n=0;
      for(const a of s.animals){
        if(!['shade','boar'].includes(a.kind)||a.gone||dist(a,source)>radius||a.fear>this.s.time)continue;
        if(a.kind==='boar'){a.fear=this.s.time+seconds;a.rush=null;n++;continue;}
        if(a.fear<=s.time)n++;
        a.fear=s.time+seconds;
        a.source={x:source.x,y:source.y};
      }
      s.stats.driven+=n;return n;
    },
    haunt(dt,e){
      const s=this.s,t=s.time,p=s.player,storm=s.ritual;
      const active=storm||e.night>.73||s.spirit<17;
      const flames=[this.world.fire,...s.structures].filter(o=>o.kind==='startree'||s.nodes[o.id]?.fuel>0);
      const count=s.animals.filter(a=>a.kind==='shade').length;
      const limit=storm?2+storm.rings:1+Number(e.day>1)+Number(s.spirit<40)+Number(e.day>6)+Number(this.hard);
      if(active&&count<limit&&s.raidAt<=t){
        const angle=this.random()*tau,d=storm?610:580;
        const focus=storm?this.world.fire:p;
        const a=creature(s,'shade',focus.x+Math.cos(angle)*d,focus.y+Math.sin(angle)*d*depth);
        a.born=t;a.fear=0;a.contact=t+1;a.siphon=0;
        a.thief=!!(storm&&storm.spawned++%3!==2);
        s.raidAt=t+(storm?5.2:10+this.random()*8);
        if(!s.seen.shade){
          this.note('影兽循着气味来了，回到火边或用提灯闪光','warning','shade');
          s.seen.shade=1;this.log('雾里有一双眼睛。篝火和提灯的闪光能逼退影兽。','shade');
        }
        this.emit('sound','howl');
      }
      for(const a of s.animals){
        if(a.kind!=='shade'||a.raider)continue;
        const actor=this.team?.closest(a)||this;
        const p=actor.s.player,e=actor.env;
        const d=dist(a,p);
        a.walking=false;
        if(!active||d>1390||t-a.born>65){
          a.gone=true;continue;
        }
        if(a.fear>t){
          stride(this,a,away(a,a.source),204,dt,true);
          if(a.fear-t<2||d>815)a.gone=true;
          continue;
        }
        const thief=storm&&a.thief;
        let fear=null;
        for(const f of flames){
          if(thief&&f===this.world.fire)continue;
          const range=f.kind==='beacon'?345:f.kind==='startree'?260:244;
          if(dist(f,a)<range){fear=f;break;}
        }
        if(fear){
          a.fear=t+(fear.kind==='beacon'?8:3.3);
          a.source={x:fear.x,y:fear.y};s.stats.driven++;continue;
        }
        const target=thief?this.world.fire:p;
        const pace=(this.hard?102:88)+Math.min(37,3*e.day)+(s.spirit<35?31:0);
        if(thief&&dist(a,target)<89){
          const fuel=this.node(target);
          fuel.fuel=Math.max(0,fuel.fuel-3.8*dt);
          a.siphon=t+.2;
          if(storm.warned<t){
            this.note('影兽在偷火！靠近它，用闪光驱散','hurt','flame');
            storm.warned=t+7;
          }
          if(fuel.fuel===0)a.thief=false;
        }else if(!thief&&d<=84){
          if(t>=a.contact){
            if(!e.heat&&!e.protect&&!e.lodge&&actor.s.pain===0){
              actor.hurt(actor.s.lantern?7:13,'影兽侵袭');actor.adjust({spirit:-8});
            }
            a.contact=t+3;
            a.fear=t+1.2;a.source={x:p.x,y:p.y};
          }
        }else stride(this,a,target,pace*(actor.s.lantern&&!thief&&d<241?.61:1),dt,true);
      }
      s.animals=s.animals.filter(a=>!a.gone||a.kind!=='shade');
    },
    // Leave a luminous mushroom growing to build a repeatable source of oil.
    moths(dt,e){
      const s=this.s,p=s.player;
      if(e.night<.62||s.equip.lamp>88){s.listening=null;return;}
      let target;
      this.world.index.each(p.x,p.y,158,132,o=>{
        if(o.kind==='glowcap'&&this.live(o)&&dist(p,o)<150&&s.nodes[o.id]?.blessing!==e.day){
          target=o;return true;
        }
      });
      if(!target){s.listening=null;return;}
      if(!s.seen.moths){
        this.note('灯蛾在菇丛边。熄灯静候三秒，它们会为你添油','info','moth');
        this.log('夜里在没摘的夜光菇旁熄灯静候三秒，灯蛾会送来 26 点灯火。','moth');
        s.seen.moths=1;
      }
      if(s.lantern||s.job||p.walking){s.listening=null;return;}
      if(s.listening?.id!==target.id)s.listening={id:target.id,elapsed:0};
      s.listening.elapsed+=dt;
      if(s.listening.elapsed>=3){
        s.equip.lamp=Math.min(100,s.equip.lamp+26);
        this.node(target).blessing=e.day;s.listening=null;
        this.adjust({spirit:10});
        this.note('灯蛾的赠礼  ·  灯火 +26，心神 +10','repair','moth');
        this.emit('pulse',p);this.emit('save');
      }
    },
    wildlife(dt,env){
      this.haunt(dt,env);
      for(const a of this.s.animals){
        if(a.kind==='shade')continue;
        const actor=this.team?.closest(a)||this;
        if(a.kind==='boar')actor.boar(a,dt,actor.env);
        else actor.roam(a,dt,actor.env);
      }
      if(!this.team)this.moths(dt,env);
    }
  });
})();
