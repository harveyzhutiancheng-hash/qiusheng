'use strict';
// A field chart made from the geography of this save. Coastlines, rivers,
// paths and bridges stay visible. The keeper sketches supplies as they travel.
Fog.Chart=(()=>{
  const {Art,Ink,Island,dist,clamp,tau,random,hash,noise}=Fog;
  const {$,art,serif,sans}=Ink;
  const W=940,H=638,ox=W/2,oy=H/2;
  const project=(x,y)=>({x:ox+x*.068,y:oy+y*.057});
  const world=(x,y)=>({x:(x-ox)/.068,y:(y-oy)/.057});
  const colors={prairie:'#dcb65d',bloom:'#d98e94',summit:'#879eba',ember:'#aa6350',home:'#c3b66e',orchard:'#cd844c',ridge:'#b3bba8',fen:'#80a37c',pines:'#738b64',cove:'#ceb66c'};
  const glyphs={prairie:'mill',summit:'observatory',bloom:'glasshouse',ember:'kiln',home:'tent',orchard:'stag',ridge:'arch',fen:'glimmer',pines:'pine',cove:'boat'};
  function dot(g,x,y,r,fill,outline=null){
    Ink.disc(g,x,y,r,fill);
    if(outline){g.strokeStyle=outline;g.lineWidth=2;g.stroke();}
  }
  function paintLand(g,game){
    const r=random(game.s.seed);
    const base=Art.canvas(W,H),b=base.getContext('2d'),pixels=b.createImageData(W,H);
    const arr=pixels.data;
    for(let v=0,i=0;v<H;v++){
      for(let u=0;u<W;u++){
        const {x,y}=world(u,v),edge=Island.bank(x,y);
        const q=hash(u,v,game.s.seed),f=noise(x/215,y/175,44);
        const inner=edge+(q-.5)*8;
        let color,light;
        if(inner>22){
          const zone=Island.biome(x+88*(f-.5),y+85*(f-.5));
          color=colors[zone];
          light=(q-.5)*18+(f-.5)*35+13;
        }else if(inner>0){
          color='#6a4829';light=q*41;
        }else if(inner>-21){
          color='#ebd28c';light=q*19;
        }else{
          color='#5b9891';light=(q-.5)*22+24*clamp((inner+237)/205)+(f-.5)*25;
        }
        const rgb=parseInt(color.slice(1),16);
        arr[i++]=(rgb>>16)+light;arr[i++]=((rgb>>8)&255)+light;
        arr[i++]=(rgb&255)+light;arr[i++]=248;
      }
    }
    b.putImageData(pixels,0,0);
    g.drawImage(base,0,0);
    g.save();
    g.globalCompositeOperation='multiply';g.globalAlpha=.21;
    g.drawImage(Art.images.ground,0,0,W,H);g.restore();
    for(let i=0;i<1400;i++){
      const x=r.range(0,W),y=r.range(0,H),w=world(x,y);
      if(Island.bank(w.x,w.y)<-70){
        g.strokeStyle=i%2?'#eff2cf6b':'#26515057';g.lineWidth=r.range(.65,1.6);g.beginPath();g.moveTo(x,y);
        g.quadraticCurveTo(x+3,y-3,x+5,y);g.quadraticCurveTo(x+8,y-2,x+10,y);g.stroke();
      }
    }
    g.fillStyle='#533e28b0';
    for(let i=0;i<game.world.trail.length;i+=3){
      const t=game.world.trail[i],p=project(t.x,t.y);
      dot(g,p.x,p.y,1.4,'#694726ac');
    }
    for(const y of Island.bridges){
      const p=project(Island.river(y),y);
      Art.paint(g,'bridge',p.x-15,p.y-6,30,13);
    }
    for(const o of game.world.objects){
      if(!(Island.trees.includes(o.kind)||o.kind==='boulder')||r()>.73)continue;
      const a=project(o.x,o.y);
      g.globalAlpha=.38;
      Art.pin(g,o.kind,a.x,a.y,o.kind==='boulder'?9:r.range(15,24),o.flip,.91);
    }
    g.globalAlpha=1;
    for(let i=0;i<18;i++){
      const x=r.int(45,897),y=r.int(13,614);
      if(!Island.water(world(x,y).x,world(x,y).y,0))continue;
      g.fillStyle='#dec392';g.globalAlpha=r.range(.08,.3);g.beginPath();g.ellipse(x,y,5,2,0,0,tau);g.fill();
    }
    g.globalAlpha=1;
    Art.icon(g,'compass',73,85,96);
    Ink.letter(g,'北',73,21,18,'#ffedc4',serif);
    g.strokeStyle='#453116be';g.lineWidth=2;g.strokeRect(4,4,W-8,H-8);g.strokeRect(9,9,W-18,H-18);
  }
  class Chart{
    constructor(app,c){
      this.app=app;this.c=c;this.c.width=W;this.c.height=H;
      if(!app.chartBase||app.chartBase.seed!==app.game.s.seed){
        const base=Art.canvas(W,H);
        paintLand(base.getContext('2d'),app.game);
        app.chartBase={seed:app.game.s.seed,base};
      }
      this.base=app.chartBase.base;
      this.repaint();
      c.onclick=e=>{
        const bounds=c.getBoundingClientRect(),x=(e.clientX-bounds.x)/bounds.width*W,y=(e.clientY-bounds.y)/bounds.height*H;
        const p=world(x,y),g=this.app.game;
        let pin=null;
        let nearestStar=clamp(13*W/bounds.width,16,32);
        for(const stone of g.s.starfall?.stones||[]){
          const a=project(stone.x,stone.y),d=Math.hypot(a.x-x,a.y-y);
          if(d<nearestStar){pin={x:stone.x,y:stone.y,name:'坠星'};nearestStar=d;}
        }
        // The cartographer's lettering is part of each touch target too.
        if(!pin)for(const [name,l] of Object.entries(Island.landmarks)){
          const q=project(l.x,l.y),touch=clamp(18*W/bounds.width,30,62);
          const dx=x-q.x+(name==='home'?24:0),dy=y-q.y+(name==='home'?12:0);
          if(Math.abs(dx)<touch&&dy> -touch&&dy<touch+35){pin={...l};break;}
        }
        if(!pin){
          let nearest=178;
          for(const o of g.s.structures){
            const d=dist(p,o);if(d<nearest){nearest=d;pin={x:o.x,y:o.y,name:Fog.itemName(o.kind)};}
          }
        }
        if(!pin&&Island.water(p.x,p.y,0))return g.note('把标记放在陆地上吧','info','map');
        g.s.marker=pin||{x:Math.round(p.x),y:Math.round(p.y),name:'路标'};
        this.repaint();g.emit('save');
      };
    }
    repaint(){
      const g=this.c.getContext('2d'),game=this.app.game,s=game.s;
      g.drawImage(this.base,0,0);
      // Light pencil fog lifts one patch at a time. It does not hide geography.
      const mask=Art.canvas(W,H),m=mask.getContext('2d');
      m.fillStyle='#ecce8d80';m.fillRect(0,0,W,H);
      m.globalCompositeOperation='destination-out';
      for(const code of Object.keys(s.trail)){
        const n=Number(code),v=Math.round(n/100),u=n-v*100;
        const p=project((u+.5)*154,(v+.5)*154);
        const d=m.createRadialGradient(p.x,p.y,8,p.x,p.y,32);
        d.addColorStop(0,'#000');d.addColorStop(1,'#0000');m.fillStyle=d;m.fillRect(p.x-32,p.y-32,64,64);
      }
      g.drawImage(mask,0,0);
      for(const o of [...game.world.objects,...s.structures]){
        if(!o.built&&(!['shoal','glowcap','outcrop','saltpan','hive','crate','hollow','root','loose','bramble','drift','reeds','grass','wheat','frostflower','peachtree','cotton','ore','basalt','amber'].includes(o.kind)||
          !s.trail[Math.floor(o.x/154)+Math.floor(o.y/154)*100]||!game.live(o)))continue;
        const a=project(o.x,o.y);
        Art.icon(g,o.kind==='shoal'?'fish':o.kind,a.x,a.y,o.built?21:12);
      }
      for(const [name,o] of Object.entries(Island.landmarks)){
        const a=project(o.x,o.y),isHome=name==='home';
        if(isHome){a.x-=24;a.y-=12;}
        const reached=s.visited[name],size=name==='ridge'||name==='home'?36:44;
        Art.icon(g,glyphs[name],a.x,a.y,size);
        const px=a.x+(isHome?-17:0),py=a.y+size*.5+11;
        const label=isHome?'营地':o.name;
        g.lineJoin='round';g.textBaseline='middle';g.lineWidth=5;
        g.font='900 '+(innerWidth<=680?28:21)+'px '+serif;g.textAlign='center';g.strokeStyle='#f5dd9e';g.strokeText(label,px,py);
        g.fillStyle=reached?'#382017':'#6e4228';g.fillText(label,px,py);
        if(s.posts?.[name]?.lit||s.quests[Fog.quest.find(q=>q.zone===name)?.id]){
          dot(g,a.x+22,a.y-12,11,'#4f663f','#ebe199');Ink.letter(g,'✓',a.x+22,a.y-12,14);
        }
      }
      for(const stone of s.starfall?.stones||[]){
        const b=project(stone.x,stone.y);
        dot(g,b.x,b.y,17,'#293042','#fff1b8');
        Art.icon(g,'shard',b.x,b.y,27);
      }
      const count=document.getElementById('fallCount');
      if(count){
        count.hidden=!s.starfall?.stones.length;
        if(!count.hidden)count.textContent='标记最近的坠星 · 剩 '+s.starfall.stones.length;
      }
      const p=project(s.player.x,s.player.y);
      for(const a of this.app.net?.others()||[]){
        const u=project(a.player.x,a.player.y);
        dot(g,u.x,u.y,12,a.down?'#b4332c':Fog.teamColors[a.look],'#43261b');
        Ink.letter(g,String(a.seat+1),u.x,u.y,17,'white',sans);
      }
      const signal=this.app.net?.signal;
      if(signal&&signal.until>s.time){
        const u=project(signal.x,signal.y);
        Art.icon(g,'flag',u.x,u.y-17,41);
      }
      if(s.marker){
        const a=project(s.marker.x,s.marker.y);
        g.save();g.strokeStyle='#762416';g.lineWidth=2.9;g.setLineDash([6,7]);g.beginPath();g.moveTo(p.x,p.y);g.lineTo(a.x,a.y);g.stroke();g.restore();
        Ink.shape(g,[[a.x,a.y],[a.x-6,a.y-20],[a.x+6,a.y-20]],'#a82c17','#4a2410',1.8);
        dot(g,a.x,a.y-24,11,'#bf3e2a','#5a2312');dot(g,a.x-3,a.y-28,3.6,'#ffdea6');
      }
      dot(g,p.x,p.y,15,'#f9d683','#4a200f');dot(g,p.x,p.y,10,'#b23c26','#f8eac9');
      const title=$('pinTitle');
      if(title)title.textContent=s.marker?s.marker.name+' · '+Fog.bearing(s.player,s.marker)+'方 '+Math.round(dist(s.player,s.marker)/10)+' 米':'轻点地图标记位置';
      const go=$('toPin');if(go)go.disabled=!s.marker;
      const unpin=$('erasePin');
      if(unpin)unpin.hidden=!s.marker;
    }
  }
  return Chart;
})();
