'use strict';
// The four relay stations each keep their own small, serializable puzzle.
// Steps are validated here in both the solo simulation and the room process.
(() => {
  const {random}=Fog;
  const names={prairie:'顺风轮',summit:'九星图',bloom:'花房配对',ember:'调炉水'};
  function toggle(bits,n){
    if(n<0||n>8)return bits;
    let value=bits^(1<<n);
    if(n%3)value^=1<<(n-1);
    if(n%3<2)value^=1<<(n+1);
    if(n>=3)value^=1<<(n-3);
    if(n<6)value^=1<<(n+3);
    return value;
  }
  // The 3 × 3 board is small enough for a precomputed table of solutions.
  const hints=new Map([[511,-1]]);
  for(let mask=1;mask<=511;mask++){
    let bits=511,first=-1;
    for(let j=0;j<9;j++)if(mask&(1<<j)){
      bits=toggle(bits,j);
      if(first<0)first=j;
    }
    hints.set(bits,first);
  }
  function shuffle(seed,items){
    const r=random(seed);
    for(let n=items.length-1;n;n--){
      const i=r.int(0,n);
      [items[n],items[i]]=[items[i],items[n]];
    }
    return items;
  }
  function initial(key,seed){
    if(key==='summit'){
      let stars=511;
      for(const n of shuffle(seed+1581,[0,1,2,3,4,5,6,7,8]).slice(0,3+seed%3))stars=toggle(stars,n);
      return {stars};
    }
    if(key==='bloom'){
      const icons=['peach','flower','frostflower','berry'];
      return {tiles:shuffle(seed+133,icons.concat(icons)),up:[],paired:[]};
    }
    if(key==='ember')return {large:0,small:0};
    const i=Object.keys(Fog.posts).indexOf(key);
    return {wheels:[(seed+i)%3+1,(i+2)%4,1+i%3]};
  }
  function turn(key,trial,n){
    if(!Number.isInteger(n)||n<0||n>8)return false;
    switch(key){
      case 'prairie':
        if(n>2)return false;
        for(let i=n;i<Math.min(n+2,3);i++)trial.wheels[i]=(trial.wheels[i]+1)%4;
        return trial.wheels.every(v=>!v);
      case 'summit':
        trial.stars=toggle(trial.stars,n);
        return trial.stars===511;
      case 'bloom':{
        if(n>=8||trial.paired.includes(n))return false;
        if(trial.up.length===2)trial.up=[];
        if(trial.up.includes(n))return false;
        trial.up.push(n);
        if(trial.up.length===2&&trial.tiles[trial.up[0]]===trial.tiles[trial.up[1]]){
          trial.paired.push(...trial.up);trial.up=[];
        }
        return trial.paired.length===8;
      }
      case 'ember':{
        let {large,small}=trial;
        const move=n===2?Math.min(large,3-small):Math.min(small,5-large);
        if(n===0)large=5;
        if(n===1)small=3;
        if(n===2){large-=move;small+=move;}
        if(n===3){large+=move;small-=move;}
        if(n===4)large=0;
        if(n===5)small=0;
        trial.large=large;trial.small=small;
        return large===4;
      }
      default:return false;
    }
  }
  Fog.Trials={names,initial,turn,nextStar:bits=>hints.get(bits)};
})();
