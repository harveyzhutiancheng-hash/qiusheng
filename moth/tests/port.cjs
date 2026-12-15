'use strict';
// A reproducible artist's preview. Only the recipe materials and the camera
// position are supplied. Every building still goes through game placement.
function port(F,g){
  const center={x:-4888,y:-145},s=g.s,sites={};
  const local=(x,y)=>({x:center.x+x,y:center.y+y});
  const stand=(x,y)=>{
    const at=local(x,y);
    if(g.blocked(at.x,at.y))throw Error('blocked standing spot '+x+','+y);
    Object.assign(s.player,at);g.env=g.weather();g.reveal();
  };
  function fund(cost){
    for(const [k,n] of Object.entries(cost))if(g.qty(k)<n)F.Inventory.add(s.bag,k,n-g.qty(k));
  }
  const recipe=key=>fund(F.recipes.find(r=>r.id===key).cost);
  function make(key,x,y){
    recipe(key);const xy=local(x,y);
    const why=g.placement(key,xy);
    if(why||!g.build(key,xy))throw Error(key+' '+x+','+y+' '+why);
    sites[key]=s.structures.at(-1);
  }
  for(const w of F.Sea.works){fund(w.cost);g.seaOrder('work',w.id);}
  stand(0,0);
  recipe('saw');g.craft('saw');
  for(const tree of g.world.objects.filter(o=>o.kind==='birch'&&F.dist(o,center)<580)){
    Object.assign(s.player,g.landing(tree));g.interact(tree);g.runJob(F.harvest.birch[2]+.01);
  }
  stand(0,0);
  make('lighthouse',-337,-112);
  make('kitchen',-104,-127);
  make('bench',150,-10);
  make('depot',143,-140);
  make('paddock',-319,98);
  make('archway',-139,211);
  stand(48,87);
  make('conservatory',351,-98);
  make('fire',44,161);
  make('well',232,139);
  make('bed',352,64);
  stand(0,0);
  Object.assign(s.player,g.landing(sites.paddock));
  for(const animal of ['fox','fox','hound','yak']){
    fund(F.Village.pets[animal].cost);
    if(!g.villageOrder('adopt',animal))throw Error('failed to adopt '+animal);
  }
  g.villageOrder('follow','hound');
  fund({berry:2,fiber:2});g.villageOrder('breed','fox');
  stand(0,0);s.look=3;s.player.facing='down';
  g.env=g.weather();g.reveal();return sites;
}
if(typeof module!=='undefined')module.exports=port;
