'use strict';
(() => {
  const {Inventory:I,dist,charms}=Fog;
  Object.assign(Fog.Journey.prototype,{
    hiveSafe(o,e=this.weather()){
      const s=this.s;
      if(e.night>.36||e.rain>.23||e.season==='寒冬')return true;
      return [this.world.fire,...s.structures].some(a=>a.kind==='fire'&&s.nodes[a.id]?.fuel>0&&dist(a,o)<226);
    },
    canUnlock(o){
      if(!o||o.kind!=='crate'||dist(this.s.player,o)>o.reach+1)return '靠近木箱再试';
      if(this.s.kept[o.charm])return '已经带走了这件遗珍';
      if(o.charm==='shell'&&!this.weather().low)return '涨潮了，等水退去再来';
      return I.missing(this.s.bag,charms[o.charm].cost);
    },
    unlock(o){
      const s=this.s,why=this.canUnlock(o);
      if(why){this.note(why,'warn','crate');return false;}
      const c=charms[o.charm];
      if(!I.pay(s.bag,c.cost))return false;
      s.kept[o.charm]=true;
      s.charm=o.charm;s.started=true;
      this.log('在'+c.place+'找到了'+c.name+'。'+c.info,o.charm);
      this.note('佩戴了'+c.name+'，可在火边更换','repair',o.charm);
      this.emit('pulse',o);this.emit('save');return true;
    },
    wearCharm(key){
      const s=this.s;
      if(!s.kept[key])return false;
      if(!this.weather().heat)return this.note('在点燃的篝火旁更换遗珍','info','fire');
      s.charm=key;this.emit('save');
      this.note('换上了'+charms[key].name,'pickup',key);return true;
    },
    seasonal(e){
      const s=this.s;
      const warnings=[
        ['prairie',e.zone==='prairie','采麦割棉，修好磨坊就能乘气球回营','wheat'],
        ['summit',e.zone==='summit','冻雾侵蚀心神，风镜可以遮住寒气','frostflower'],
        ['bloom',e.zone==='bloom','树下有琥珀，留意野猪低头冲撞','peach'],
        ['ember',e.zone==='ember','热灰会加速饥饿，戴风镜或等雨天','basalt'],
        ['high',e.tidal,'涨潮了，海水漫过了鞋面','rain'],
        ['mud',e.mud,'小心泥沼，绕过它能走得更快','bog'],
        ['winter',e.season==='寒冬','寒冬已至，野外食物再生变慢','snow'],
        ['summer',e.season==='长夏','长夏来了，食物更容易变质','sun']
      ];
      for(const [key,on,tip,icon] of warnings){
        if(on&&!s.seen[key]){
          s.seen[key]=1;this.note(tip,'warn',icon);this.log(tip+'。',icon);
        }
      }
    }
  });
})();
