'use strict';
(() => {
  const {Island,Inventory:I,dist,itemName}=Fog;
  const trades={
    stag:{token:'chime',name:'铜叶谷的白鹿',verb:'献上供果',cost:{berry:2,carrot:2,flower:1},
      flavor:'白鹿低下角，呼出的雾气里浮着一枚小铜铃。它闻到了果实的甜味。',done:'白鹿已经把鹿角铃赠给了你。'},
    boat:{token:'cog',name:'掌潮的渡鸦',verb:'换取潮汐轮',cost:{dried:2},
      flavor:'“两条鱼，晒透的。海水退下去，我就把齿轮叼上来。”',done:'渡鸦吃饱了。怀里的轮齿跟着海水咔哒作响。'},
    arch:{token:'lens',name:'霜石门',verb:'研磨极光镜',cost:{crystal:3,glimmer:2},
      flavor:'石槽里刻着一行小字。夜幕降临时，用 15 点灯火引出雾晶中的星光。',done:'石门中央留下了一个圆形的凹槽。极光已收进镜中。'}
  };
  const stages=[12,16,20];
  Object.assign(Fog,{trades,stages});
  Object.assign(Fog.Journey.prototype,{
    offerReason(o){
      const s=this.s,trade=trades[o?.kind],e=this.weather();
      if(!trade||o.gone||dist(s.player,o)>o.reach+1)return '靠近了再试试';
      if(s.quests[trade.token])return '信物已取得';
      if(o.kind==='stag'&&(e.hour<6||e.hour>=18))return '白鹿只在白天停留';
      if(o.kind==='boat'&&!e.low)return '等到退潮，05–11 或 17–23 时';
      if(o.kind==='arch'){
        if(e.hour>=5&&e.hour<19)return '等到夜深，19 时至次日 5 时';
        if(!s.lantern)return '先点亮提灯';
        if(s.equip.lamp<15)return '还需要 15 点灯火';
      }
      return I.missing(s.bag,trade.cost);
    },
    offer(o){
      const why=this.offerReason(o);
      if(why){this.note(why,'warn');return false;}
      const s=this.s,t=trades[o.kind],id=t.token;
      if(!I.pay(s.bag,t.cost))return false;
      if(id==='lens'){
        s.equip.lamp-=15;if(s.equip.lamp<=0)s.lantern=false;
      }
      this.add(id,1);
      this.adjust({spirit:15});s.quests[id]=true;
      this.log('得到了'+itemName(id)+'。'+t.done,id);
      this.note('获得'+itemName(id)+'  ·  雾钟信物 '+this.questsDone+'/3','repair',id);
      if(this.questsDone===3){
        s.marker={x:this.world.bell.x,y:this.world.bell.y,name:'雾钟'};
        this.log('三件信物齐了。回营地，添满篝火，准备唤醒雾钟。','bell');
      }
      s.started=true;
      this.emit('pulse',o);this.emit('save');return true;
    },
    readyReason(){
      const s=this.s,e=this.world.bell;
      if(s.won)return '雾钟已苏醒';
      if(s.siege)return '先完成守营挑战';
      if(Fog.Sea.hasCrew(this))return '还有队友在远航，请先回港';
      if(s.ritual)return '白灾已经来临';
      if(dist(s.player,e)>e.reach+1)return '先回到雾钟旁';
      if(this.questsDone<3)return '还缺 '+(3-this.questsDone)+' 件信物';
      if(s.ritualWait>s.time)return '雾钟还需冷却 '+Math.ceil(s.ritualWait-s.time)+' 秒';
      if(this.node(this.world.fire).fuel<72)return '请先把营地篝火添到 72 秒以上';
      return '';
    },
    beginRitual(){
      const why=this.readyReason();
      if(why){this.note(why,'warn','bell');return false;}
      const s=this.s;
      s.started=true;s.raidAt=s.time+3;
      s.ritual={elapsed:0,rings:0,ready:false,warned:0,out:0,spawned:0};
      this.halt();this.clearJob();s.marker=null;
      this.log('白灾降临。我要守住营地的火，亲手敲响三次雾钟。','snow');
      this.note('白灾来了，留心篝火！钟声蓄满后去敲钟','warning','snow');
      this.emit('save');return true;
    },
    ring(){
      const s=this.s,b=this.world.bell,r=s.ritual;
      if(!r||dist(s.player,b)>b.reach+1)return false;
      if(!this.node(this.world.fire).fuel)return this.note('先重燃营地篝火','warn','fire');
      if(!r.ready)return this.note('再守住火种 '+Math.ceil(stages[r.rings]-r.elapsed)+' 秒','info','bell');
      r.rings++;
      this.repel(b,740,9);
      this.emit('pulse',b);this.emit('sound','bell');
      this.adjust({spirit:15,heat:12});
      if(r.rings>=3){
        s.won=true;s.ritual=null;s.raidAt=s.time+24;
        s.animals=s.animals.filter(a=>a.kind!=='shade');
        s.finished={day:this.env.day,time:s.time};
        this.log('第三声钟响，海雾退去，远方的船亮起了灯。','bell');
        this.env=this.weather();
        this.halt();this.emit('save');this.emit('end','win');
      }else{
        r.ready=false;r.elapsed=0;
        this.note('第 '+r.rings+' 声钟响，远处还有脚步声','repair','bell');
        this.emit('save');
      }
      return true;
    },
    bellTick(dt,e){
      const s=this.s,r=s.ritual;
      const lit=this.node(this.world.fire).fuel>0;
      if(!lit||dist(s.player,this.world.fire)>920){
        if(!r.out)this.note(lit?'别离营地太远，快回去守火！':'火熄了！20 秒内重新生火','warning','fire');
        r.out+=dt;
        if(r.out>=20){
          s.ritual=null;s.ritualWait=s.time+30;
          this.repel(s.player,1600,7);s.raidAt=s.time+12;
          this.note('风雪吞没了钟声。信物还在，30 秒后可再试','hurt','bell');
          this.emit('save');
        }
        return;
      }
      r.out=0;
      if(!r.ready&&((r.elapsed+=dt)>=stages[r.rings])){
        r.ready=true;
        this.note('雾钟在颤动！快去钟楼敲钟','repair','bell');
        this.emit('pulse',this.world.bell);
      }
    },
    stay(){
      if(!this.s.won||this.s.dead)return false;
      this.s.endless=true;this.s.marker=null;
      this.log('我决定留在岛上，再守一季灯火。','moth');this.emit('save');return true;
    }
  });
})();
