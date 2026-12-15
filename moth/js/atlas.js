'use strict';
Fog.Art=(()=>{
  const files={
    mariners:['sloop hull dock lighthouse kraken tentacle shipwreck reefrock compassrose',[[15,4,390,392],[434,4,382,392],[843,8,406,396],[42,408,296,430],[367,411,517,427],[914,425,302,413],[26,847,378,398],[405,863,430,374],[855,850,380,393]]],
    archipelago:['redkey greenkey bluekey treant yeti whirlpool coral rune treasure',[[16,4,374,393],[429,9,390,384],[851,17,391,376],[4,419,398,395],[431,415,391,402],[837,445,414,337],[15,847,391,381],[456,835,317,391],[842,853,381,370]]],
    harbor:['kitchen depot conservatory paddock hound yak archway lifering capstan',[[11,11,395,378],[415,8,423,369],[842,6,405,380],[4,409,419,366],[439,421,370,349],[831,418,409,350],[8,796,416,444],[425,800,383,449],[821,806,423,416]]],
    tidegoods:['pearl sap iceheart abyss lanternbrew salve starvial windcake chowder repairbox seamap sail tempest flood beetle eclipse',[[9,18,286,277],[372,7,229,297],[642,14,283,287],[962,20,272,280],[35,315,238,307],[317,331,301,279],[691,320,231,298],[946,340,298,263],[6,655,305,261],[317,636,297,289],[629,653,307,266],[949,628,293,301],[1,943,312,286],[319,944,304,293],[631,963,303,265],[942,946,311,292]]],
    keeper:['stand face side back reach asleep',[[125,5,298,495],[607,8,317,496],[1115,5,278,495],[111,518,299,498],[537,570,456,415],[1079,565,369,426]]],
    walk:['run0 run1 run2 run3 front0 front1 front2 front3 rear0 rear1 rear2 rear3',[[100,5,208,334],[467,6,177,333],[810,6,205,333],[1163,6,174,333],[113,366,178,341],[462,366,176,333],[810,366,175,341],[1158,366,175,338],[111,729,185,343],[465,729,173,342],[808,729,178,343],[1158,729,175,343]]],
    pines:['pine fir maple birch snag spruce',[[37,9,427,483],[538,4,408,484],[995,14,525,476],[38,510,424,500],[546,510,427,500],[1060,511,421,494]]],
    camp:['tent fire sign bell bench pot',[[10,5,498,477],[543,96,449,324],[1126,6,380,477],[36,487,438,532],[517,492,502,527],[1039,494,471,512]]],
    forage:['bramble grass drift boulder cap herb',[[12,17,491,467],[521,15,496,476],[1035,19,498,448],[8,542,490,453],[527,545,484,451],[1033,525,495,472]]],
    buildings:['chest rack bed beacon boat arch',[[35,93,433,352],[510,5,489,475],[1037,31,470,435],[45,476,420,545],[496,514,506,484],[1021,503,508,499]]],
    details:['stump fern reeds bare loose glowcap leaflitter root outcrop',[[9,50,408,368],[422,34,423,395],[865,14,375,402],[8,444,410,363],[436,507,374,275],[872,437,350,373],[24,845,362,363],[404,816,434,418],[850,825,384,403]]],
    fauna:['stag fox hare shade raven moth',[[35,1,439,497],[532,63,472,417],[1134,72,321,393],[10,539,493,467],[534,572,461,417],[1028,587,504,371]]],
    supplies:['wood fiber stone resin berry mushroom carrot fish flower glimmer crystal rope soup roast dried dressing',[[7,27,304,272],[332,5,290,308],[645,57,278,225],[950,5,297,308],[4,321,307,294],[320,331,305,284],[635,318,302,304],[943,346,309,237],[5,635,300,298],[331,637,276,296],[644,634,278,290],[950,659,299,274],[8,942,295,307],[316,994,310,238],[718,942,111,309],[947,982,300,261]]],
    gear:['saw pick net lamp coat pack slicker oil seed rot tea hot mat chime cog lens',[[14,34,308,274],[360,3,267,308],[632,1,312,308],[996,3,208,307],[1,312,312,312],[318,314,300,305],[632,311,304,313],[1009,319,232,304],[4,625,308,309],[314,643,308,275],[632,627,296,306],[946,678,305,221],[7,960,306,283],[314,939,301,296],[630,945,302,299],[949,939,283,301]]],
    emblems:['heart bread eye thermometer map book craft sun moon rain snow flame compass cherries leaf boots',[[14,34,305,280],[322,37,308,258],[642,38,306,233],[1026,6,146,307],[9,326,302,290],[321,319,284,311],[632,326,300,289],[934,316,318,309],[9,634,282,284],[307,638,320,285],[647,630,279,293],[952,630,291,296],[1,930,305,308],[322,942,288,284],[641,941,269,295],[914,950,333,281]]],
    decor:['frame medal slot crest scroll plaque',[[33,17,459,476],[547,37,434,435],[1058,45,443,415],[11,635,506,304],[535,615,458,295],[1016,657,514,201]]],
    steps:['stag0 stag1 stag2 stag3 fox0 fox1 fox2 fox3 hare0 hare1 hare2 hare3 shade0 shade1 shade2 shade3',[[30,22,284,266],[365,22,254,273],[690,22,233,273],[1012,21,225,272],[21,349,299,202],[330,349,291,231],[645,359,282,215],[957,345,279,230],[26,651,297,208],[375,662,240,218],[692,668,227,205],[1001,628,229,265],[11,977,325,203],[340,984,286,207],[663,992,251,198],[952,981,282,215]]],
    sky:['raven0 raven1 raven2 raven3 moth0 moth1 moth2 moth3',[[0,0,444,444],[444,0,443,444],[887,0,443,444],[1330,0,444,444],[4,504,435,305],[489,505,352,322],[1018,504,184,324],[1395,506,315,321]]],
    crossing:['bridge',[[21,175,1734,512]]],
    fireloop:['fl0 fl1 fl2 fl3 fl4 fl5 fl6 fl7',[[37,49,370,380],[478,12,371,417],[917,2,370,427],[1366,2,371,427],[37,447,368,427],[477,457,370,417],[916,485,371,389],[1368,520,370,354]]],
    frost:['icepine icefir icebirch icestone icestump icesnag',[[42,7,414,500],[526,11,476,489],[1055,14,444,486],[10,533,485,470],[521,637,484,314],[1033,524,489,488]]],
    wilder:['saltpine tidestone wreck saltpan crate buoy willow bog hollow',[[17,11,404,409],[424,66,388,352],[831,72,417,329],[8,473,391,335],[432,453,392,354],[920,422,269,410],[12,841,392,400],[419,872,390,322],[817,894,428,283]]],
    secrets:['salt honey hive jam saltfish bee emberwing damselfly shell',[[23,57,355,359],[434,33,354,395],[796,6,446,433],[21,443,363,346],[392,457,490,351],[913,456,329,304],[20,805,333,420],[353,814,516,421],[872,783,368,455]]],
    states:['openChest bareRack emptyBed darkBeacon sprouts openCrate',[[33,6,445,458],[508,5,491,478],[1034,25,475,444],[44,472,426,550],[510,513,477,457],[1032,528,471,444]]],
    frontier:['mill observatory glasshouse kiln balloon friends',[[41,3,422,500],[534,3,463,497],[1030,2,493,500],[11,515,494,504],[575,510,354,514],[1007,564,525,411]]],
    meadow:['wheat frostflower peach basalt peachtree cinder loaf tonic goggles',[[9,15,402,394],[441,13,367,390],[861,25,372,366],[6,448,402,361],[413,419,419,402],[849,419,400,410],[2,850,412,367],[456,839,320,399],[829,893,420,307]]],
    homestead:['cabin well apiary fence gate gateOpen floor hutch flag',[[8,10,401,455],[441,23,368,444],[863,5,367,457],[0,510,422,250],[428,493,394,268],[823,508,431,257],[14,830,358,384],[409,801,423,436],[886,786,327,461]]],
    craftlands:['cotton ore amber water coal plank ingot cloth pie stew kit honor smelter loom tower boar',[[2,18,308,292],[320,21,303,279],[635,0,302,304],[984,8,234,304],[2,335,308,271],[315,337,311,283],[632,342,309,272],[945,336,309,282],[4,648,308,276],[319,618,304,314],[630,629,313,300],[988,625,225,313],[0,939,312,315],[315,943,309,311],[659,934,246,320],[929,960,325,280]]],
    sprig:['sprig_stand sprig_face sprig_side sprig_back sprig_reach sprig_asleep',[[124,4,272,504],[602,6,286,501],[1123,8,285,493],[126,514,276,505],[557,552,415,443],[1096,543,352,459]]],
    sprigwalk:['sprig_run0 sprig_run1 sprig_run2 sprig_run3 sprig_front0 sprig_front1 sprig_front2 sprig_front3 sprig_rear0 sprig_rear1 sprig_rear2 sprig_rear3',[[73,7,229,332],[439,8,187,339],[755,8,236,333],[1129,7,186,344],[98,368,178,334],[441,368,183,332],[785,367,181,342],[1135,368,183,332],[111,724,190,352],[462,724,177,350],[797,724,188,353],[1146,724,190,348]]],
    lune:['lune_stand lune_face lune_side lune_back lune_reach lune_asleep',[[94,2,337,502],[590,5,334,501],[1077,4,355,500],[112,521,315,497],[543,535,440,457],[1090,552,371,445]]],
    lunewalk:['lune_run0 lune_run1 lune_run2 lune_run3 lune_front0 lune_front1 lune_front2 lune_front3 lune_rear0 lune_rear1 lune_rear2 lune_rear3',[[77,0,252,342],[448,1,240,344],[808,1,241,342],[1173,1,239,343],[81,361,226,351],[446,362,224,343],[804,363,227,350],[1168,363,225,337],[92,727,204,340],[455,729,200,337],[818,727,200,336],[1179,729,200,335]]],
    finch:['finch_stand finch_face finch_side finch_back finch_reach finch_asleep',[[131,12,257,494],[614,11,283,496],[1143,15,256,489],[111,523,282,492],[541,580,422,420],[1081,565,354,443]]],
    finchwalk:['finch_run0 finch_run1 finch_run2 finch_run3 finch_front0 finch_front1 finch_front2 finch_front3 finch_rear0 finch_rear1 finch_rear2 finch_rear3',[[75,7,233,329],[455,8,183,325],[782,9,240,328],[1166,10,182,325],[105,360,175,346],[458,361,177,332],[808,361,183,346],[1166,362,178,333],[101,725,181,346],[463,727,173,344],[809,727,180,346],[1167,728,174,344]]],
    starfall:['meteor shard starfruit starcrop recall starpie startree starling icebox',[[25,43,393,303],[467,33,327,317],[855,21,357,318],[25,395,370,366],[430,395,398,361],[835,400,404,358],[10,787,424,451],[437,849,377,300],[842,808,384,412]]],
    ground:['ground',[[0,0,1254,1254]]],
  };
  const sprites=new Map(),images={};
  const path=new URL('../art/',document.currentScript.src);
  function canvas(width,height){
    const c=document.createElement('canvas');
    c.width=Math.ceil(width);c.height=Math.ceil(height);return c;
  }
  // The public host has a small first-pass rendition of each sheet. Start
  // playing as soon as those arrive, then upgrade visible art in the background.
  // The original PNGs still work from file: and the local server.
  const sizes={};
  for(const k of 'buildings camp decor fauna finch forage frontier frost keeper lune pines sprig states'.split(' '))sizes[k]=[1536,1024];
  for(const k of 'mariners archipelago harbor tidegoods craftlands details emblems gear ground homestead meadow secrets starfall steps supplies wilder'.split(' '))sizes[k]=[1254,1254];
  for(const k of 'crossing fireloop sky'.split(' '))sizes[k]=[1774,887];
  for(const k of 'finchwalk lunewalk sprigwalk walk'.split(' '))sizes[k]=[1448,1086];
  const progressive=path.protocol==='https:'&&path.pathname==='/qiusheng/moth/art/';
  const requested=new Set(),queue=[];
  const priority=['pines','camp','keeper','frost','frontier','buildings','sprig','lune','finch','homestead','forage','details','craftlands','starfall','meadow','fauna','walk'];
  const rank=name=>{const i=priority.indexOf(name);return i<0?99:i;};
  let busy=0,playing=false;
  async function sheet(file,tier='',retry=false){
    const img=new Image();
    img.decoding='async';img.fetchPriority=playing?'low':'auto';
    img.src=new URL((tier?tier+'/'+file+'.webp':file+'.png')+(retry?'?retry=1':''),path).href;
    await img.decode();
    const [keys,rects]=files[file],[W,H]=sizes[file];
    images[file]=img;
    const sx=img.naturalWidth/W,sy=img.naturalHeight/H;
    keys.split(' ').forEach((key,i)=>{
      const [x,y,w,h]=rects[i];
      sprites.set(key,{x,y,w,h,img,ratio:w/h,sx,sy,preview:tier==='entry'?file:null});
    });
  }
  function upgrade(){
    if(busy>=2||!queue.length||!playing||document.hidden)return;
    const file=queue.shift();busy++;
    const full=innerWidth>=1050&&['pines','camp','frost','buildings','homestead','frontier','mariners','archipelago','harbor'].includes(file);
    sheet(file,full?'':'normal').then(()=>{
      const app=Fog.play;
      if(app){
        app.dirty=true;
        if(file==='emblems'||file==='keeper'||file==='decor'||file==='supplies')app.hud.layout();
        for(const c of document.querySelectorAll('canvas[data-art]'))if(sprites.get(c.dataset.art)?.img===images[file]){
          c.painted='';Fog.Ink.draw(c);
        }
      }
    }).catch(()=>{/* The cached first-pass sheet stays playable. */}).finally(()=>{busy--;upgrade();});
  }
  function request(file){
    if(!file||requested.has(file)||navigator.connection?.saveData)return;
    requested.add(file);queue.push(file);queue.sort((a,b)=>rank(a)-rank(b));
    if(playing)upgrade();
  }
  async function load(progress){
    const first=['keeper','sprig','lune','finch'];
    const names=[...first,...Object.keys(files).filter(k=>!first.includes(k))];
    const c=document.getElementById('travelers'),b=c?.getContext('2d');
    if(b)b.imageSmoothingQuality='high';
    let total=0;
    async function worker(){
      while(names.length){
        const file=names.shift();
        try{await sheet(file,progressive?'entry':'');}
        catch{await sheet(file,'',true);}
        if(b&&first.includes(file)){
          const i=first.indexOf(file),f=sprites.get(i?file+'_face':'face');
          const h=[236,215,249,225][i],w=h*f.ratio;
          b.drawImage(f.img,f.x*f.sx,f.y*f.sy,f.w*f.sx,f.h*f.sy,97+i*168-w/2,267-h,w,h);
        }
        if(progress)progress(++total/Object.keys(files).length);
      }
    }
    await Promise.all(Array.from({length:progressive?7:4},worker));
    if(progressive){
      document.addEventListener('visibilitychange',()=>{upgrade();upgrade();});
      setTimeout(()=>{playing=true;upgrade();upgrade();},70);
    }
  }
  function paint(g,key,x,y,width,height){
    const f=sprites.get(key);
    if(!f)throw Error('Missing sprite '+key);
    if(f.preview){
      const ratio=g.canvas.id==='world'?Math.min(2,(Fog.play?.scene.scale||1)*devicePixelRatio):1;
      if(Math.abs(height)*ratio>f.h*f.sy*.94||Math.abs(width)*ratio>f.w*f.sx*.94||key==='scroll')request(f.preview);
    }
    g.drawImage(f.img,f.x*f.sx,f.y*f.sy,f.w*f.sx,f.h*f.sy,x,y,width,height);
  }
  function icon(g,key,x,y,size){
    const f=sprites.get(key),w=Math.min(size,size*f.ratio),h=w/f.ratio;
    paint(g,key,x-w/2,y-h/2,w,h);
  }
  function pin(g,key,x,y,h,mirror=false,base=1,width){
    const f=sprites.get(key),w=width||f.ratio*h;
    if(mirror){g.save();g.translate(x,0);g.scale(-1,1);x=0;}
    paint(g,key,x-w/2,y-h*base,w,h);
    if(mirror)g.restore();
  }
  return {load,paint,pin,icon,canvas,images,sprites};
})();
