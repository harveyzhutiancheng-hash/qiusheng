'use strict';
/* The tide line, bridges, campsite and trails are authored. Resource clusters,
   stands of trees and shoreline detail vary with the saved island seed. */
Fog.Island=(()=>{
  const {dist,random,noise,clamp,SpatialIndex,depth,tau}=Fog;
  const landmarks={
    home:{x:0,y:0,name:'守灯人营地'},
    orchard:{x:-2470,y:-850,name:'铜叶谷'},
    ridge:{x:15,y:-2160,name:'霜石岭'},
    cove:{x:2300,y:1400,name:'潮骨湾'},
    fen:{x:2100,y:-1165,name:'雾苇泽'},
    pines:{x:-1700,y:1490,name:'黑杉林'},
    prairie:{x:-4860,y:-340,name:'风铃原'},
    summit:{x:-160,y:-3910,name:'星落台'},
    bloom:{x:4570,y:-1190,name:'桃云谷'},
    ember:{x:-410,y:3930,name:'烬石滩'},
  };
  const aspects={
    // height, collision radius, footprint depth, ground pivot, interaction reach
    pine:[420,51,36,.91,128],fir:[410,46,32,.92,125],maple:[355,57,34,.91,140],
    birch:[358,43,31,.92,116],spruce:[255,37,27,.92,104],snag:[323,49,30,.92,112],
    boulder:[145,76,44,.83,145],outcrop:[175,78,45,.84,152],stump:[77,34,21,.85,98],
    tent:[240,112,59,.82,188],fire:[92,57,38,.59,144],sign:[128,30,19,.9,114],
    bell:[283,97,45,.88,176],boat:[283,119,61,.82,188],arch:[310,131,64,.9,206],
    bench:[162,72,38,.86,142],chest:[82,50,29,.83,119],rack:[175,79,38,.86,144],
    pot:[124,51,32,.82,130],bed:[97,56,31,.71,131],beacon:[199,49,28,.87,129],
    grass:[89,0,0,.91,105],reeds:[110,0,0,.89,106],bramble:[112,0,0,.9,111],
    drift:[82,0,0,.78,103],loose:[58,0,0,.75,94],cap:[49,0,0,.84,92],herb:[53,0,0,.89,92],
    glowcap:[60,0,0,.85,94],root:[70,0,0,.83,94],shoal:[57,0,0,.75,145],
    parcel:[55,0,0,.84,95],stag:[192,0,0,.96,135],raven:[65,0,0,.95,115],
    saltpan:[76,0,0,.74,105],wreck:[218,99,50,.78,174],buoy:[132,29,18,.88,109],
    crate:[105,44,24,.8,120],hive:[147,46,28,.92,113],bog:[134,0,0,.55,0],hollow:[91,36,20,.82,110],
    mill:[333,98,46,.92,195],observatory:[300,111,58,.91,200],glasshouse:[251,128,53,.88,207],kiln:[245,109,61,.88,195],
    wheat:[93,0,0,.92,103],frostflower:[76,0,0,.85,98],peachtree:[356,48,31,.92,143],basalt:[108,46,32,.85,119],cinder:[343,43,32,.92,137],
    meteor:[113,0,0,.84,123],startree:[297,73,42,.9,181],icebox:[119,59,33,.83,127],
    cabin:[263,120,62,.9,202],well:[159,63,35,.87,141],apiary:[135,44,28,.89,124],hutch:[143,65,34,.85,144],
    fence:[89,61,18,.89,114],gate:[96,61,18,.88,114],floor:[83,0,0,.5,90],flag:[177,22,17,.91,108],
    smelter:[170,66,37,.9,147],loom:[152,62,39,.89,146],tower:[263,66,42,.92,167],
    cotton:[103,0,0,.9,105],ore:[113,51,31,.84,119],amber:[89,34,26,.89,112],boar:[102,0,0,.92,120],
    kitchen:[229,106,53,.89,173],depot:[230,109,57,.88,184],conservatory:[208,92,45,.85,166],
    paddock:[208,99,51,.89,169],lighthouse:[330,82,43,.88,170],archway:[238,0,0,.91,165],
    fox:[76,0,0,.95,117],hare:[48,0,0,.96,103],shade:[132,0,0,.93,145]
  };
  const trees=['pine','fir','spruce','birch','snag','maple'];
  const trunks=new Set([...trees,'peachtree','cinder','stump']);
  const waterholes=[[-2210,1090,255,174],[-1500,-1860,223,160],[1910,-820,320,266],[2700,-520,201,186],[2030,-1570,186,129]];
  const oldBridges=[-1530,-290,1290],bridges=[...oldBridges,-3560,3610];
  const lobes=[
    ['prairie',-4620,-255,1920,1900],['summit',-120,-3650,2310,1580],
    ['bloom',4300,-1250,2050,1720],['ember',-250,3640,2420,1610]
  ];
  const extraPools=[[-5200,561,335,255],[-4155,-950,240,177],[-1330,-3530,338,240],
    [3710,-661,375,226],[5340,-1780,321,272],[-1640,4200,301,193],[310,3290,256,165]];
  const river=y=> 961+Math.sin(y*.0023-.8)*260+Math.sin(y*.005-1)*113+Math.sin(y*.0106+1)*47;
  const span=y=>133+Math.sin(y*.0034+1.4)*30+Math.sin(y*.0102)*18+Math.sin(y*.025-2)*8;
  const bridgeAt=y=>bridges.some(v=>Math.abs(v-y)<68);
  // The eastern shore curves inland. High tide washes over a shallow strip
  // of beach, but never changes collision underneath a standing player.
  const bay=y=>{
    const v=(y-1425)/900;
    if(Math.abs(v)>=1)return 4400;
    return 3580-1280*Math.sqrt(1-v*v)+26*Math.sin((y-1400)/54)+14*Math.cos((y-1400)/25);
  };
  const tide=(x,y)=>y>596&&y<2020&&x>2020&&bay(y)-x<145;
  const coreShore=(x,y)=>{
    const d=Math.hypot(x/3640,y/2750);
    const land=(1-d)*3000+97*Math.sin(x/237+y/181)+51*Math.sin(y/79-x/108)+27*Math.sin((x+y)/38)+7*Math.sin(y/15-x/27);
    return x>1750&&y>500?Math.min(land,bay(y)-x):land;
  };
  function extension(x,y,which=false){
    if(x< -2650)return which?'prairie':lobes[0];
    if(x>2190)return which?'bloom':lobes[2];
    const i=y<0?1:3;
    return which?lobes[i][0]:lobes[i];
  }
  function shore(x,y){
    const d=coreShore(x,y);
    if(Math.abs(y)<1980&&x> -2590&&x<2150||d>521)return d;
    let e=-10000;
    for(const [,cx,cy,rx,ry] of lobes){
      if(Math.abs(x-cx)>rx+480||Math.abs(y-cy)>ry+480)continue;
      e=Math.max(e,(1-Math.hypot((x-cx)/rx,(y-cy)/ry))*ry);
    }
    if(e< -360)return d;
    return Math.max(d,e+91*Math.sin(x/207-y/219)+36*Math.sin(y/87+x/74)+19*Math.cos(x/41-y/23));
  }
  const lake=(x,y,pools=waterholes)=>{
    let min=1e5;
    for(const [u,v,rx,ry] of pools) {
      if(Math.abs(x-u)>rx+220||Math.abs(y-v)>ry+220)continue;
      const d=(Math.hypot((x-u)/rx,(y-v)/ry)-1)*ry+13*Math.sin(x/60+y/29)+8*Math.sin(y/21-x/27);
      if(d<min)min=d;
    }
    return min;
  };
  function coreBank(x,y){return Math.min(coreShore(x,y),lake(x,y),Math.abs(x-river(y))-span(y));}
  function bank(x,y) {
    return Math.min(shore(x,y),lake(x,y),lake(x,y,extraPools),Math.abs(x-river(y))-span(y));
  }
  function water(x,y,margin=0){
    if(Math.abs(x-river(y))<span(y)+margin&&!bridgeAt(y))return true;
    return lake(x,y)<margin||lake(x,y,extraPools)<margin||shore(x,y)<margin;
  }
  function coreBiome(x,y){
    if(y< -1500+100*Math.sin(x/333) && x<1830)return 'ridge';
    if(x>river(y))return y>540+Math.sin(x/270)*170?'cove':'fen';
    if(x< -1160+Math.sin(y/230)*170&&y<470)return 'orchard';
    if(y>895+110*Math.cos(x/260)||x< -1750)return 'pines';
    return 'home';
  }
  function biome(x,y){
    if((x< -2650||x>2190||Math.abs(y)>1910)&&coreShore(x,y)<14){
      if(x< -2650||x>2190&&y<540||Math.abs(y)>1980)return extension(x,y,true);
    }
    return coreBiome(x,y);
  }
  function at(kind,x,y,scale=1){
    const [h,rx,ry,pivot,reach]=aspects[kind];
    return {kind,x,y,h:Math.round(h*scale),rx:rx*scale,ry:ry*scale,pivot,reach:Math.max(reach,reach*scale*.96)};
  }
  function routes(lines=[
      [[-180,-35],[-420,-118],[-790,-152],[-1020,-240],[-1230,-523],[-1804,-725],[-2470,-850]],
      [[-50,-80],[-155,-439],[-119,-865],[-281,-1110],[-235,-1470],[114,-1790],[0,-2160]],
      [[26,50],[294,-25],[395,-124],[474,-290],[1260,-290],[1390,-390],[1520,-747],[1660,-1190],[2040,-1270]],
      [[-20,90],[-180,430],[-505,660],[-900,760],[-1320,1015],[-1700,1490]],
      [[715,-295],[646,377],[632,718],[580,1032],[490,1290],[1535,1290],[1940,1160],[2300,1400]],
      [[157,-1530],[1278,-1530],[1480,-1360],[1510,-1190]]
    ]){
    const trail=[];
    for(const line of lines){
      for(let i=1;i<line.length;i++){
        const [x,y]=line[i-1],[X,Y]=line[i],len=Math.hypot(X-x,Y-y);
        for(let j=0;j<len;j+=16){
          const u=j/len,wiggle=Math.sin(u*Math.PI)*(Math.sin(j/68)*15+Math.sin(j/27)*5);
          trail.push({x:x+(X-x)*u-(Y-y)/len*wiggle,y:y+(Y-y)*u+(X-x)/len*wiggle,rad:39});
        }
      }
    }
    return trail;
  }
  class Island{
    constructor(seed){
      this.seed=seed;
      this.objects=[];this.index=new SpatialIndex();
      this.trail=routes();this.paths=new SpatialIndex();
      for(const p of this.trail)this.paths.put(p);
      // Preserve the complete original random stream and node IDs for v2 saves.
      this.legacy=true;this.populate();this.legacy=false;
      this.coreSize=this.objects.length;this.extend();
    }
    place(kind,x,y,scale=1,options={}){
      const obj={...at(kind,Math.round(x),Math.round(y),scale),...options,id:this.objects.length};
      this.objects.push(obj);this.index.put(obj);return obj;
    }
    onTrail(x,y,r=52){return this.paths.each(x,y,r,r,p=>Math.hypot(x-p.x,y-p.y)<r);}
    obstacleAt(x,y){
      // Walk against the trunk. Keep the original footprints for generation,
      // construction clearance and the object IDs referenced by old saves.
      let hit=null;
      this.index.each(x,y,170,120,o=>{
        if(!o.rx||Math.abs(x-o.x)>=o.rx||Math.abs(y-o.y)>=o.ry)return false;
        const scale=trunks.has(o.kind)?.66:1;
        if(((x-o.x)/o.rx)**2+((y-o.y)/o.ry)**2>=scale*scale)return false;
        hit=o;return true;
      });
      return hit;
    }
    blocked(x,y){return water(x,y,13)||!!this.obstacleAt(x,y);}
    open(x,y,r=90){
      return (this.legacy?coreBank(x,y):bank(x,y))>r+5&&!this.index.each(x,y,r+160,r+120,o=>
        Math.hypot(x-o.x,(y-o.y)/depth)<r+Math.max(o.rx||0,o.h*.22,25));
    }
    populate(){
      const bank=coreBank,biome=coreBiome,bridges=oldBridges;
      const r=random(this.seed);
      const put=(kind,x,y,k=1,opt={})=>this.place(kind,x,y,k,{flip:r()<.5,...opt});
      const stage=(kind,x,y,opt={})=>put(kind,x,y,1,{flip:false,...opt});
      this.tent=stage('tent',-218,-50);
      this.fire=stage('fire',115,61);
      this.bell=stage('bell',231,-239);
      this.sign=stage('sign',-46,-175);
      this.chest=stage('chest',-359,-8);
      this.arch=stage('arch',15,-2160);
      this.boat=stage('boat',2300,1400,{flip:true});
      stage('sign',-1220,-460);stage('sign',1591,1252);stage('sign',-620,838);
      stage('sign',-378,-1095);stage('sign',1230,-435);
      const grove=[
        ['pine',-768,-51,1.12],['fir',-602,-204,1.04],['spruce',-487,-207,.9],
        ['maple',-310,-367,1.22],['birch',61,-490,1.04],['pine',394,-326,1.06],['fir',523,-172,.95],
        ['spruce',476,157,1.21],['pine',576,514,1.25],['spruce',314,570,.92],
        ['birch',-504,338,.88],['pine',-687,242,1.09],['fir',-398,635,1.21],['spruce',-275,624,1.01],
        ['maple',-815,533,1.03],['snag',-787,-362,.96],['pine',-667,-488,1.04],
        ['boulder',-515,33,1],['boulder',396,-202,.82],['stump',-218,219,1.09],
        ['bramble',-383,131,1.14],['cap',-295,128,.95],['herb',-431,50,.96],['grass',-482,-96,.88],
        ['grass',-138,-221,.74],['drift',-31,213,1.08],['grass',168,259,.92],['loose',290,139,1.05],
        ['herb',340,147,.88],['bramble',399,24,1.13],['grass',331,-120,.93],['root',70,-219,.96],
        ['cap',-521,205,1.28],['loose',-111,329,.8],['bramble',-567,-340,1.18],
        ['grass',-354,294,1.16],['drift',-620,60,1.19],['reeds',531,89,1.17],
        ['grass',-680,-152,.88],['cap',-286,-221,1],['loose',-246,-312,.87],['drift',-72,-496,1.07],
        ['root',-660,339,1],['glowcap',-654,145,.97],['drift',363,326,.86],['herb',-178,452,.93]
      ];
      for(const [kind,x,y,k] of grove)if(bank(x,y)>20)put(kind,x,y,k);
      // Every island has a reliable supply of each specialist resource.
      for(const [kind,x,y] of [
        ['outcrop',-313,-2010],['outcrop',411,-2318],['outcrop',-526,-1738],
        ['glowcap',1826,-484],['glowcap',2260,-676],['glowcap',-1560,1248],
        ['reeds',1450,-763],['pine',-1808,1270],['fir',-1864,1372],
        ['maple',-2770,-1056],['birch',-2110,-1200],['bramble',-2138,-685],
        ['bramble',-2350,-1080],['root',-2234,-832],['root',-2640,-792],
        ['grass',-2294,-438],['cap',-1944,1617],['boulder',-325,-1454],
        ['drift',1254,-164],['loose',1172,-117],['grass',1423,-47]
      ])if(bank(x,y)>70)put(kind,x,y,r.range(.9,1.15));
      this.keepsakes={};
      for(const [id,kind,x,y] of [
        ['emberwing','crate',-1697,1576],
        ['damselfly','crate',2070,-1258],
        ['shell','crate',bay(1538)-77,1538]
      ])this.keepsakes[id]=stage(kind,x,y,{charm:id});
      for(const [kind,x,y,k] of [
        ['wreck',bay(1058)-93,1058,1],['buoy',bay(1292)-102,1292,1],
        ['buoy',bay(1668)-55,1668,.92],['boulder',2070,1130,1.08],
        ['pine',1912,1427,.92],['spruce',2080,1830,1.21],
        ['hive',-2030,-510,1.04],['hive',-2503,-1095,.94],['hive',-2961,21,1.1],
        ['hive',-1211,930,.97],['hive',-1773,1886,.88],['hive',-842,-444,.96],
        ['bog',1570,-577,1.23],['bog',1866,-1230,1.37],['bog',2268,-1097,1.2],
        ['hollow',2330,-1331,1.22],['hollow',1640,-992,1.04],['hollow',-1510,1581,1.15],
        ['hollow',-956,1330,1]
      ])if(bank(x,y)>23)put(kind,x,y,k);
      for(const y of [826,966,1187,1229,1605,1802])put('saltpan',bay(y)-r.int(39,77),y,r.range(.79,1.08));
      const forest={
        home:['spruce','birch','fir','pine','pine','pine','snag','maple','boulder'],
        ridge:['boulder','boulder','fir','outcrop','snag','fir','boulder','pine','spruce'],
        fen:['fir','snag','snag','birch','boulder','snag','spruce'],
        cove:['pine','birch','boulder','spruce','boulder','snag','maple'],
        orchard:['maple','maple','maple','maple','birch','birch','boulder','snag','pine'],
        pines:['pine','pine','fir','pine','fir','spruce','snag','boulder']
      };
      for(let i=0;i<5600;i++){
        const x=r.int(-3600,3600),y=r.int(-2750,2750);
        if(Math.abs(x)<805&&Math.abs(y)<601)continue;
        const zone=biome(x,y),kind=r.pick(forest[zone]);
        if(this.onTrail(x,y,114)||!this.open(x,y,120)||dist({x,y},landmarks.orchard)<245)continue;
        if([landmarks.orchard,this.boat,this.arch,...Object.values(this.keepsakes)].some(o=>Math.abs(x-o.x)<183&&y>o.y&&y-o.y<393))continue;
        if(zone==='cove'&&bay(y)-x<230)continue;
        if(noise(x/389,y/412,this.seed)<.34&&r()<.84)continue;
        if(zone==='cove'&&r()<.42)continue;
        put(kind,x,y,r.range(.77,1.22));
      }
      const patches={
        home:['grass','grass','bramble','drift','herb','loose','root','cap','drift'],
        orchard:['bramble','bramble','root','cap','cap','root','grass','herb','drift'],
        pines:['cap','drift','loose','glowcap','cap','herb','glowcap','drift','grass','hollow'],
        ridge:['loose','loose','herb','drift','grass','cap','grass'],
        cove:['drift','drift','reeds','grass','loose','grass','root','herb'],
        fen:['glowcap','reeds','glowcap','herb','cap','drift','reeds','bramble','bog','hollow']
      };
      for(let i=0;i<1940;i++){
        const x=r.int(-3600,3600),y=r.int(-2710,2710);
        if(Math.abs(x)<735&&Math.abs(y)<521||!this.open(x,y,65))continue;
        if(this.onTrail(x,y,40))continue;
        if(y>600&&bay(y)-x<157)continue;
        const kind=bank(x,y)<100?'reeds':r.pick(patches[biome(x,y)]);
        put(kind,x,y,r.range(.76,1.21));
      }
      for(let y=-2070;y<2210;y+=248){
        for(const sign of [-1,1]){
          const Y=y+(sign===-1?2:128);
          if(bridges.some(v=>Math.abs(v-Y)<125))continue;
          put('shoal',river(Y)+sign*(span(Y)-37),Y,.96);
        }
      }
      for(const [x,y,rx,ry] of waterholes){
        for(const t of [0,2.2,4.5])put('shoal',x+(rx-40)*Math.cos(t),y+(ry-40)*Math.sin(t));
      }
    }
    extend(){
      const lines=[
        [[-2470,-850],[-3110,-572],[-3850,-252],[-4530,-135],[-4860,-340]],
        [[15,-2160],[-318,-2670],[-57,-3096],[-333,-3610],[-160,-3910]],
        [[2100,-1165],[2517,-953],[3040,-1280],[3560,-1396],[4240,-1330],[4570,-1190]],
        [[-505,660],[-149,1350],[0,1902],[-369,2382],[-60,2902],[-282,3510],[-410,3930]],
        [[-333,-3610],[400,-3560],[1636,-3560]],[[-282,3510],[617,3610],[1857,3610]]
      ];
      for(const p of routes(lines)){this.trail.push(p);this.paths.put(p);}
      const r=random(this.seed^0x37BE659);
      this.outposts={};
      const types=[
        ['mill','wheat',['maple','birch','birch','snag','boulder'],['wheat','wheat','grass','herb','root','drift','cap','hive']],
        ['observatory','frostflower',['pine','fir','outcrop','spruce','boulder'],['frostflower','frostflower','glowcap','loose','drift','grass']],
        ['glasshouse','peachtree',['peachtree','peachtree','willow','birch','peachtree','maple'],['cap','grass','bramble','herb','root','glowcap','hive','hollow']],
        ['kiln','basalt',['cinder','snag','cinder','boulder','cinder'],['basalt','basalt','loose','drift','hollow','glowcap','grass']]
      ];
      for(const [i,[zone,cx,cy,rx,ry]] of lobes.entries()){
        const [kind,rare,trees,patch]=types[i],l=landmarks[zone];
        this.outposts[zone]=this.place(kind,l.x,l.y-113,1,{zone});
        for(const [k,dx,dy] of [[rare,-261,19],[rare,273,-90],[rare,320,187],['drift',68,189],['grass',155,176],['loose',-181,151],['sign',-233,-215]]){
          const x=l.x+dx,y=l.y+dy;
          if(bank(x,y)>86)this.place(k,x,y,1,{flip:dx<0});
        }
        const ore=['cotton','ore','amber','cinder'][i];
        for(const [dx,dy] of [[1,-415],[-439,127],[439,-100]]){
          if(bank(l.x+dx,l.y+dy)>88)this.place(ore,l.x+dx,l.y+dy,1);
        }
        patch.push(ore,ore,ore);
        for(let t=0;t<2160;t++){
          const x=r.int(cx-rx,cx+rx),y=r.int(cy-ry,cy+ry);
          const tall=t<1200,space=tall?120:62;
          if(coreShore(x,y)>-space||biome(x,y)!==zone||this.onTrail(x,y,tall?119:49)||!this.open(x,y,space))continue;
          if(Math.abs(x-l.x)<455&&Math.abs(y-l.y)<420)continue;
          if(tall&&noise(x/438,y/487,this.seed)<(i===0?.55:.32)&&r()<.87)continue;
          const plant=r.pick(tall?trees:patch);
          this.place(plant==='willow'?'fir':plant,x,y,r.range(.76,1.22),{flip:r()<.5});
        }
      }
      for(const [x,y,rx,ry] of extraPools)for(const t of [0,2.2,4.5])
        this.place('shoal',x+(rx-39)*Math.cos(t),y+(ry-39)*Math.sin(t));
    }
  }
  return Object.assign(Island,{aspects,landmarks,trees,trunks,lobes,coreShore,waterholes,bridges,river,span,bridgeAt,shore,lake,bank,water,biome,at,bay,tide});
})();
