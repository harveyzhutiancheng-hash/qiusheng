'use strict';
// Fixture for the real placement and drawing code. Grant only the ingredients
// for each recipe. All foundations must be legal; none are injected into state.
function village(F,g){
  const p=g.s.player,ox=-4888,oy=-145;
  const place=(dx,dy)=>({x:ox+dx,y:oy+dy});
  const built={};
  const stand=(dx=0,dy=0)=>{
    const at=place(dx,dy);
    if(g.blocked(at.x,at.y))throw Error('Blocked player '+dx+','+dy);
    Object.assign(p,at);g.env=g.weather();g.reveal();
  };
  const supply=kind=>{
    for(const [k,n] of Object.entries(F.recipes.find(a=>a.id===kind).cost))
      if(g.qty(k)<n)F.Inventory.add(g.s.bag,k,n-g.qty(k));
  };
  const make=(kind,dx,dy,side=false)=>{
    supply(kind);
    const pt={...place(dx,dy),side};
    const why=g.placement(kind,pt);
    if(!g.build(kind,pt))throw Error('Invalid '+kind+' at '+dx+', '+dy+' : '+why);
    const obj=g.s.structures.at(-1);built[kind]=obj;return obj;
  };
  stand();
  // Clear both foreground birch trees using the actual gathering action.
  supply('saw');g.craft('saw');
  for(const o of g.world.objects.filter(o=>o.kind==='birch'&&Math.hypot(o.x-ox,o.y-oy)<500)){
    Object.assign(p,g.landing(o));g.env=g.weather();g.interact(o);g.runJob(F.harvest.birch[2]+.01);
    if(g.live(o))throw Error('Birch still standing');
  }
  stand();
  make('bench',12,-128);
  make('cabin',-273,-117);
  make('bed',-286,98);
  make('bed',-129,98);
  make('startree',254,-115);
  make('fire',116,38);
  make('well',-54,188);
  make('hutch',-352,193);
  make('apiary',-298,-6);
  stand(210,-6);
  make('tower',465,-103);
  make('icebox',351,27);
  stand(0,108);
  const a=make('gate',76,266);
  for(const k of [-1,-2,-3,-4])make('fence',a.x-ox+k*112,a.y-oy);
  stand(0,0);
  for(const dy of [-1,0,1,2])make('floor',48,dy*83);
  stand();
  g.s.look=1;g.s.player.facing='down';
  g.s.started=true;g.s.equip.starling=1;
  g.env=g.weather();g.reveal();
  for(const site of g.s.structures.filter(o=>o.kind==='bed')){
    const spot=g.landing(site);Object.assign(p,spot);g.env=g.weather();
    F.Inventory.add(g.s.bag,'rot',3);for(let j=0;j<3;j++)g.cultivate(site,'rot');
    g.cultivate(site,'pick');
    const crop=site===built.bed?'wheat':'starfruit';
    F.Inventory.add(g.s.bag,F.crops[crop].input);g.cultivate(site,crop);
    F.Inventory.add(g.s.bag,'rot',3);for(let j=0;j<3;j++)g.cultivate(site,'rot');
  }
  stand();
  return built;
}
if(typeof module!=='undefined')module.exports=village;
