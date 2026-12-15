'use strict';
Fog.Inventory=(()=>{
  const {items,itemName}=Fog;
  const create=()=>({counts:{},batches:{}});
  const qty=(bag,key)=>bag.counts[key]||0;
  const mass=bag=>Object.entries(bag.counts).reduce((v,[id,n])=>v+n*items[id].weight,0);
  const room=(bag,item,capacity)=>{
    const w=items[item].weight;
    return w?Math.max(0,Math.floor((capacity-mass(bag)+1e-5)/w)):Infinity;
  };
  const missing=(bag,materials)=>{
    for(const [k,v] of Object.entries(materials)){
      const n=v-qty(bag,k);
      if(n>0)return '还缺 '+n+' 份'+itemName(k);
    }
    return '';
  };
  function add(bag,key,n=1,fresh=items[key].life){
    if(n<=0)return;
    bag.counts[key]=qty(bag,key)+n;
    if(items[key].life){
      const list=bag.batches[key]??=[];
      if(list.length&&Math.abs(list[list.length-1].life-fresh)<.05)list[list.length-1].n+=n;
      else {list.push({n,life:fresh});list.sort((a,b)=>a.life-b.life);}
    }
  }
  function move(src,dst,key,n=1){
    if(!Number.isInteger(n)||n<=0||qty(src,key)<n)return false;
    src.counts[key]-=n;
    if(!src.counts[key]) delete src.counts[key];
    const list=src.batches[key];
    if(list){
      while(n>0){
        const batch=list[0],used=Math.min(batch.n,n);
        if(dst)add(dst,key,used,batch.life);
        batch.n-=used;n-=used;
        if(!batch.n)list.shift();
      }
      if(!list.length)delete src.batches[key];
    }else if(dst)add(dst,key,n);
    return true;
  }
  function pay(bag,cost){
    if(missing(bag,cost))return false;
    for(const [k,n] of Object.entries(cost))move(bag,null,k,n);
    return true;
  }
  function decay(bag,seconds){
    let spoiled=0;
    for(const id in bag.batches){
      const list=bag.batches[id];
      for(const stack of list)stack.life-=seconds;
      while(list.length&&list[0].life<=0){
        const n=list[0].n;
        spoiled+=n;move(bag,null,id,n);
      }
    }
    if(spoiled)add(bag,'rot',spoiled);
    return spoiled;
  }
  function remaining(bag,id){
    const batch=bag.batches[id]?.[0];
    return batch?batch.life/items[id].life:null;
  }
  return {create,qty,add,mass,room,pay,move,missing,decay,remaining};
})();
