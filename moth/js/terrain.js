'use strict';
Fog.Terrain=(()=>{
  const {noise,random,hash,lerp,clamp,cut,tau,Island,Art}=Fog;
  const {bank,river,span,biome}=Island;
  const palette={
    home:[[116,139,89],[206,182,113],[151,112,82]],
    orchard:[[156,114,65],[225,159,80],[170,111,66]],
    ridge:[[134,164,181],[227,232,226],[129,142,151]],
    cove:[[144,153,99],[220,192,131],[185,146,98]],
    pines:[[71,110,84],[153,158,94],[125,107,70]],
    prairie:[[168,149,65],[237,205,114],[164,118,68]],
    summit:[[97,141,185],[198,207,235],[122,126,163]],
    bloom:[[113,137,91],[229,167,156],[168,124,107]],
    ember:[[86,68,64],[166,106,74],[128,75,58]],
    fen:[[83,128,104],[149,167,104],[111,112,77]]
  };
  const mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
  const tileSize=768,step=4;
  function pen(g,x,y,X,Y,color,w=1){
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);
    g.strokeStyle=color;g.lineWidth=w;g.stroke();
  }
  function oval(g,x,y,u,v,color){
    g.beginPath();g.ellipse(x,y,u,v,0,0,tau);g.fillStyle=color;g.fill();
  }
  function crossBridge(g,y){
    const x=river(y),half=span(y)+114;
    oval(g,x+15,y+25,half,80,'#17201e70');
    Art.paint(g,'bridge',x-half,y-104,half*2,190);
  }
  // Paint the tide line at quarter resolution. All coordinates, including
  // vegetation scatter and irregular trail edges, are world-space continuous.
  function* makeTile(world,i,j){
    const x0=i*tileSize,y0=j*tileSize,dim=tileSize/step;
    const c=Art.canvas(tileSize,tileSize),g=c.getContext('2d');
    const base=Art.canvas(dim+2,dim+2),ctx=base.getContext('2d');
    const raster=ctx.createImageData(base.width,base.height),bytes=raster.data;
    const trail=new Float32Array(base.width**2).fill(130);
    world.paths.each(x0+384,y0+384,475,475,p=>{
      const dx=(p.x-x0)/step+1,dy=(p.y-y0)/step+1;
      for(let v=Math.max(0,Math.floor(dy-16));v<=Math.min(dim+1,dy+16);v++){
        for(let u=Math.max(0,Math.floor(dx-22));u<=Math.min(dim+1,dx+22);u++){
          const n=u+v*base.width;
          trail[n]=Math.min(trail[n],Math.sqrt((u-dx)**2+1.9*(v-dy)**2)*step);
        }
      }
    });
    let offset=0;
    for(let v=0;v<base.height;v++) {
      if(v%5===0)yield;
      const y=y0+(v-.5)*step;
      for(let u=0;u<base.width;u++) {
        const x=x0+(u-.5)*step;
        const broad=noise(x/272,y/203,9685),fine=noise(x/32,y/23,87);
        const grass=noise(x/91,y/59,312),grit=hash(Math.floor(x/step),Math.floor(y/step),14);
        const edge=bank(x,y)+(fine-.5)*15+(grit-.5)*4;
        let color,value;
        if(edge<0){
          const f=cut(-172,-7,edge+24*(grass-.5));
          color=mix([28,74,86],[87,154,148],f);
          if(edge> -16)color=mix(color,[224,231,187],.7*cut(-16,-5,edge));
          if(edge> -4)color=[39,51,44];
          value=(fine-.45)*12+(grit-.5)*9;
        }else{
          const type=biome(x+(fine-.5)*30+(broad-.5)*137,y+(grass-.5)*46+(broad-.5)*103);
          const [green,yellow,dirt]=palette[type];
          const amount=clamp((broad*.74+grass*.22+fine*.14-.27)*1.86);
          color=mix(green,yellow,amount);
          if(type==='ember'&&grass>.64&&fine>.48)color=mix(color,[249,130,44],(fine-.48)*1.15);
          if(type==='cove'){
            const beach=1-cut(110,571,Island.bay(y)-x+(grass-.5)*166);
            color=mix(color,[223+8*grass,189+15*fine,128+8*grass],beach);
          }
          const wear=trail[offset/4]+(fine-.5)*26+(grass-.5)*33;
          const radial=Math.hypot((x+28)/348,(y+20)/194);
          const yard=(1-cut(.42,1.25,radial+(grass-.55)*.44))*.89;
          const circle=1-cut(.68,1.02,Math.hypot((x-115)/158,(y-60)/91)+(fine-.5)*.25);
          const clearing=Math.max(yard,circle,(1-cut(25,60,wear))*.78);
          if(clearing){
            color=mix(color,mix(dirt,type==='ridge'?[188,201,200]:[219,186,131],clamp(.55+fine*.46-circle*.54)),clearing);
          }
          if(edge<62)color=mix(color,[184,162,106],.7*(1-cut(11,62,edge)));
          if(edge<18)color=mix([67,54,41],[139,107,68],edge/18);
          value=(fine-.45)*18+(grit-.5)*12+(grass-.5)*12;
        }
        bytes[offset++]=color[0]+value;bytes[offset++]=color[1]+value;bytes[offset++]=color[2]+value;bytes[offset++]=255;
      }
    }
    ctx.putImageData(raster,0,0);
    g.drawImage(base,1,1,dim,dim,0,0,tileSize,tileSize);
    g.save();
    // Reflect alternate texture tiles to keep identical painted edges.
    if(i&1){g.translate(tileSize,0);g.scale(-1,1);}
    if(j&1){g.translate(0,tileSize);g.scale(1,-1);}
    g.globalCompositeOperation='luminosity';g.globalAlpha=.35;
    g.drawImage(Art.images.ground,0,0,tileSize,tileSize);
    g.globalCompositeOperation='multiply';g.globalAlpha=.19;
    g.drawImage(Art.images.ground,0,0,tileSize,tileSize);
    g.restore();
    g.translate(-x0,-y0);
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
      const r=random((a+52)*97431+(b+47)*12764);
      for(let k=0;k<510;k++){
        if(k%128===0)yield;
        const x=(a+r())*tileSize,y=(b+r())*tileSize,seed=r.int(1,1e8);
        if(x<x0-76||y<y0-76||x>x0+tileSize+76||y>y0+tileSize+76)continue;
        const pick=random(seed),coast=bank(x,y);
        if(Math.abs(coast)<25&&Math.abs(y)>2&&pick()<.7){
          const color=coast<0?'#f2edd0b0':'#46301abf';
          pen(g,x-1,y-2,x+pick.range(2,10),y+pick.range(-4,1),color,1.7);
        }
        if(coast<0){
          if(pick()<.5)continue;
          const u=pick.range(6,36);
          pen(g,x,y,x+u,y+pick.range(-1,1),pick.pick(['#d0f6df63','#23485b64','#e9cc8f5c']),pick.range(.8,2));
          if(pick()<.3)pen(g,x-6,y+4,x+u*.44,y+4,'#203f4a80');
        }else{
          const type=biome(x,y);
          const beach=type==='cove'&&Island.bay(y)-x<333;
          const worn=beach||type==='summit'||type==='ridge'||world.onTrail(x,y,45)||Math.hypot(x/315,y/154)<1;
          const p=pick();
          if(p<.31||coast<19||worn&&(beach||type==='ridge')&&p<.87){
            for(let l=0;l<pick.int(1,4);l++){
              const xx=x+pick.range(-13,14),yy=y+pick.range(-8,7),w=pick.range(1,4)*(coast<21?2:1);
              oval(g,xx,yy,w,w*.58,'#452f2399');
              oval(g,xx-w*.08,yy-1,w*.82,w*.46,type==='ridge'?pick.pick(['#dde3df','#959fa5','#bdd1cc']):pick.pick(['#e7c980','#af9871','#84745d']));
            }
          }else if(p<.69&&!worn){
            const height=pick.range(6,19);
            const color=pick.pick(['#3a412bcb','#535931ab','#55462a91','#495539b0']);
            for(let u=-2;u<=2;u++){
              const h=height*pick.range(.38,1.1);
              pen(g,x+u*1.9,y,x+u*(3.8+h*.079)+pick.range(-3,3),y-h,color,pick.range(.7,1.45));
              pen(g,x+u*2+1,y-1,x+u*4+1,y-h*.78,'#ead57c98',pick.range(.5,1.7));
            }
          }else if(p<.78){
            const angle=pick.range(0,tau),h=pick.range(4,10);
            g.save();g.translate(x,y);g.rotate(angle);
            oval(g,0,0,h,h*.43,'#674121aa');oval(g,-1,-1,h*.88,h*.41,type==='bloom'?pick.pick(['#fcabab','#ffe0da','#d47787']):type==='ember'?'#f47629':pick.pick(['#a95723','#e7ab45','#d98831','#e8bb55','#80823a']));
            pen(g,-h-3,0,h*.6,-1,'#764621b5');g.restore();
          }else if(p>.97&&!worn){
            const sprite=pick.pick(['fern','leaflitter','fern','fern']);
            Art.pin(g,sprite,x,y,pick.range(22,53),pick()>.5,.94);
          }else{
            for(let l=0;l<6;l++){
              const xx=x+5*l,yy=y+pick.range(-3,4);
              pen(g,xx,yy,xx+6,yy-pick.range(2,10),pick()<.5?'#362b242e':'#f6ee9654',.9);
            }
          }
        }
      }
    }
    for(let sign of [-1,1]){
      for(let n=0;n<6;n++) {
        g.lineJoin='round';
        for(let yy=y0-15;yy<y0+tileSize+16;yy+=4){
          const xx=river(yy)+sign*(span(yy)-6+n*3.8+noise(yy/22,n*41,42)*6-3);
          if(yy===y0-15){g.beginPath();g.moveTo(xx,yy);}else g.lineTo(xx,yy);
        }
        g.strokeStyle=['#fafad7bf','#3a3325b0','#332b1ad9','#49301f9d','#67452492','#f6cc7e90'][n];
        g.lineWidth=n<4?2.3:1.6;g.stroke();
      }
    }
    for(const y of Island.bridges)if(y>=y0-180&&y<=y0+tileSize+180)crossBridge(g,y);
    return c;
  }
  class Terrain{
    constructor(world){this.world=world;this.tiles=new Map();this.pending=null;}
    tile(i,j,deadline=Infinity){
      const key=j*256+i;
      let tile=this.tiles.get(key);
      if(tile)this.tiles.delete(key);
      else{
        if(this.pending?.key!==key)this.pending={key,work:makeTile(this.world,i,j)};
        do{
          const part=this.pending.work.next();
          if(part.done){tile=part.value;this.pending=null;break;}
        }while(performance.now()<deadline);
        if(!tile)return null;
      }
      this.tiles.set(key,tile);
      return tile;
    }
    draw(g,left,top,width,height){
      const right=left+width,bottom=top+height;
      const i0=Math.floor(left/tileSize),i1=Math.floor(right/tileSize);
      const j0=Math.floor(top/tileSize),j1=Math.floor(bottom/tileSize);
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        g.drawImage(this.tile(i,j),i*tileSize,j*tileSize,tileSize+.45,tileSize+.45);
      }
      // Paint the nearest approaching tile a few rows per frame. Never
      // discard work-in-progress when two edges are equally close.
      let job=this.pending,nearest=286;
      if(!job){
        for(let j=j0-1;j<=j1+1;j++)for(let i=i0-1;i<=i1+1;i++){
          if(this.tiles.has(j*256+i))continue;
          const d=Math.hypot(Math.max(0,i*tileSize-right,left-(i+1)*tileSize),
            Math.max(0,j*tileSize-bottom,top-(j+1)*tileSize));
          if(d<nearest){nearest=d;job={key:j*256+i};}
        }
      }
      if(job){
        const j=Math.round(job.key/256);
        this.tile(job.key-j*256,j,performance.now()+1.75);
      }
      const limit=Math.max(18,(i1-i0+3)*(j1-j0+3));
      while(this.tiles.size>limit)this.tiles.delete(this.tiles.keys().next().value);
    }
  }
  return Terrain;
})();
