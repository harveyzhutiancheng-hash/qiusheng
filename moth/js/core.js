'use strict';
// Shared, dependency-free simulation helpers. World coordinates are projected
// onto the ground. The camera never affects collisions, time or random rolls.
const Fog = (() => {
  const tau=Math.PI*2, depth=.78;
  const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  const dist=(a,b)=>Math.hypot(b.x-a.x,(b.y-a.y)/depth);
  const lerp=(a,b,t)=>a+(b-a)*t;
  const smooth=t=>t*t*(3-2*t);
  const cut=(a,b,v)=>smooth(clamp((v-a)/(b-a)));
  function random(seed) {
    let v=seed>>>0;
    function next(){
      v=v+0x6D2B79F5|0;
      let t=Math.imul(v^v>>>15,1|v);
      t^=t+Math.imul(t^t>>>7,61|t);
      return ((t^t>>>14)>>>0)/4294967296;
    }
    next.pick=a=>a[Math.floor(next()*a.length)];
    next.range=(a,b)=>a+next()*(b-a);
    next.int=(a,b)=>Math.floor(next.range(a,b+1));
    return next;
  }
  function hash(x,y,seed){
    let v=(Math.imul(x,2246822519)^Math.imul(y,3266489917)^seed)>>>0;
    v=Math.imul(v^v>>>16,0x45d9f3b);
    v=Math.imul(v^v>>>16,0x45d9f3b);
    return ((v^v>>>16)>>>0)/4294967296;
  }
  function noise(x,y,seed=0){
    const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
    return lerp(lerp(hash(a,b,seed),hash(a+1,b,seed),u),lerp(hash(a,b+1,seed),hash(a+1,b+1,seed),u),v);
  }
  const direction=(x,y)=>Math.abs(x)<Math.abs(y)*.67?(y<0?'up':'down'):(x<0?'left':'right');
  const bearing=(a,b)=>['东','东南','南','西南','西','西北','北','东北'][(Math.round(Math.atan2((b.y-a.y)/depth,b.x-a.x)*8/tau)+8)%8];
  class SpatialIndex {
    constructor(size=200){this.size=size;this.cells=new Map();}
    put(o){
      const key=Math.floor(o.x/this.size)+Math.floor(o.y/this.size)*256;
      if(!this.cells.has(key))this.cells.set(key,[]);
      this.cells.get(key).push(o);
    }
    each(x,y,rx,ry,cb){
      const X=Math.floor((x+rx)/this.size),Y=Math.floor((y+ry)/this.size);
      for(let j=Math.floor((y-ry)/this.size);j<=Y;j++){
        for(let i=Math.floor((x-rx)/this.size);i<=X;i++){
          const bin=this.cells.get(i+j*256);
          if(!bin)continue;
          for(const o of bin)if(Math.abs(x-o.x)<=rx&&Math.abs(y-o.y)<=ry && cb(o))return true;
        }
      }
      return false;
    }
    list(x,y,w,h){
      const items=[];this.each(x,y,w,h,o=>{items.push(o);});return items;
    }
  }
  return {tau,depth,clamp,dist,lerp,smooth,cut,random,hash,noise,direction,bearing,SpatialIndex};
})();
