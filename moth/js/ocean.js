'use strict';
Fog.Ocean=(()=>{
  const {Art,Ink,Sea,tau,clamp,random,noise,dist}=Fog;
  const {pin,icon}=Art;
  const rand=random(3907);
  const glints=Array.from({length:380},()=>({x:rand()*1400,y:rand()*790,s:rand.range(5,35),d:rand()*tau}));
  const ring=(g,x,y,w,h)=>{
    g.beginPath();g.ellipse(x,y,w,h,0,0,tau);
  };
  const glow=(g,x,y,r,c,opacity=.6)=>{
    g.save();g.translate(x,y);g.scale(1,.74);
    const a=g.createRadialGradient(0,0,0,0,0,r);a.addColorStop(0,c);a.addColorStop(1,c+'00');
    g.globalAlpha*=opacity;g.fillStyle=a;g.fillRect(-r,-r,2*r,2*r);g.restore();
  };
  const caches={};
  function waterTile(){
    if(caches.water)return caches.water;
    const tile=Art.canvas(950,620),g=tile.getContext('2d');
    const data=g.createImageData(tile.width,tile.height),a=data.data,r=random(30324);
    // Blend the far edge of each octave into its start, so the paper grain
    // scrolls along with the coast without a seam.
    for(let i=0;i<a.length;i+=4){
      const x=i/4%950,y=Math.floor(i/3800),u=x/950,v=y/620;
      const n=(scale)=>{
        const at=(i,j)=>noise(i*scale,j*scale*1.84,817);
        return ((1-u)*at(x,y)+u*at(x-950,y))*(1-v)+((1-u)*at(x,y-620)+u*at(x-950,y-620))*v;
      };
      const z=n(.006)*.64+n(.022)*.25+n(.082)*.11;
      const d=r.range(-6,6);
      a[i]=16+24*z+d;a[i+1]=63+99*z+d;a[i+2]=83+77*z+d;a[i+3]=255;
    }
    g.putImageData(data,0,0);g.globalCompositeOperation='overlay';g.globalAlpha=.37;
    g.drawImage(Art.images.ground,0,0,950,620);
    return caches.water=tile;
  }
  function water(g,x,y,w,h,t,env){
    const tile=waterTile();
    for(let i=Math.floor(x/tile.width)*tile.width;i<x+w;i+=tile.width)
      for(let j=Math.floor(y/tile.height)*tile.height;j<y+h;j+=tile.height)g.drawImage(tile,i,j,tile.width+.8,tile.height+.8);
    const grad=g.createLinearGradient(x,y,x+w,y+h);
    grad.addColorStop(0,'#1645509d');grad.addColorStop(.5,'#70cfc02a');grad.addColorStop(1,'#103851b5');
    g.fillStyle=grad;g.fillRect(x,y,w,h);
    g.lineCap='round';
    for(const p of glints){
      let px=p.x+Math.cos(t*.52+p.d)*12,py=p.y+2*Math.sin(t*1.2+p.d);
      px+=Math.floor((x-px)/1400)*1400;py+=Math.floor((y-py)/790)*790;
      const u=Math.sin(t*1.2+p.d+p.y);
      for(let i=px;i<x+w+48;i+=1400)for(let j=py;j<y+h+6;j+=790){
        if(i<x-48||j<y-5)continue;
        g.beginPath();g.moveTo(i-p.s,j);g.quadraticCurveTo(i-p.s*.6,j+4*u,i,j-2);
        g.quadraticCurveTo(i+p.s*.5,j-4*u,i+p.s,j+1);
        g.strokeStyle=u>.85?'#cefacc84':u<0?'#092c3d4f':'#8addd444';
        g.lineWidth=u>.9?2.5:1.35;g.stroke();
        if(u>.88){g.fillStyle='#fffaced9';g.fillRect(i+4,j+3,p.s*.27,1.7);}
      }
    }
    if(env.rain>.12){
      g.strokeStyle='#d5eeef59';g.lineWidth=1.7;g.beginPath();
      for(let i=0;i<145*env.rain;i++){
        const a=glints[i],rx=x+((a.x*45+t*123)%w),ry=y+((a.y*38+t*643)%h);
        g.moveTo(rx,ry);g.lineTo(rx+3,ry+15);
      }
      g.stroke();
    }
  }
  function surf(g,x,y,r,t,active=false){
    glow(g,x,y,r*1.8,'#71e3c8',.55);
    for(let i=0;i<3;i++){
      const u=(t*.34+i/3)%1;
      g.save();g.translate(x,y);g.scale(1,.4);g.setLineDash([12,4,38,5,19,3,24]);
      g.globalAlpha=(1-u)*.75;g.lineWidth=(1-u)*4+1;
      g.lineDashOffset=t*8;g.strokeStyle=active?'#ffdc83':'#d3fce7';
      ring(g,0,0,r*(.74+u*.51),r*(.74+u*.51));g.stroke();g.restore();
    }
  }
  function plaque(g,text,x,y,scale,active=false,color){
    g.save();g.translate(x,y);g.scale(1/scale,1/scale);
    const font=innerWidth<650||innerHeight<485?12:15;
    g.font='800 '+font+'px '+Ink.serif;g.textAlign='center';g.textBaseline='middle';
    const w=g.measureText(text).width/2+11,h=font*.84;
    g.lineJoin='round';g.lineWidth=1.2;g.fillStyle=color||(active?'#763816ee':'#142c36e8');
    g.strokeStyle=active?'#ffe09b':'#e1c58e';
    g.beginPath();g.moveTo(-w+5,-h);g.lineTo(w-5,-h);g.lineTo(w,0);g.lineTo(w-5,h);g.lineTo(4,h);
    g.lineTo(0,h+4);g.lineTo(-4,h);g.lineTo(-w+5,h);g.lineTo(-w,0);g.closePath();g.fill();g.stroke();
    g.fillStyle='#fff2cc';g.fillText(text,0,1);g.restore();
  }
  // Keep the button label, its pointer hit area, and the reservation for
  // crew names together. HUD rectangles use CSS pixels, not world units.
  function mapLabel(g,f,o,x,y,offset,active){
    const k=f.k,px=(x-f.x)*k,py=(y-f.y)*k;
    const font=innerWidth<650||innerHeight<485?12:15;
    g.font='800 '+font+'px '+Ink.serif;
    const half=g.measureText(o.name).width*.5+12,h=font*.85+2;
    const exit=o.id==='exit',over=exit?py+43*k+h:py-offset*k;
    const d=half+Math.max(39,offset*.44)*k+6;
    const clash=(a,b)=>a.l-2<b.r&&a.r+2>b.l&&a.t-2<b.b&&a.b+2>b.t;
    for(const [cx,cy] of [[px,over],[px+d,py-16*k],[px-d,py-16*k],[px,py+31*k+h],[px-d,py+8],[px+d,py+8]]){
      const box={l:cx-half,r:cx+half,t:cy-h,b:cy+h+3};
      if(box.l<5||box.t<5||box.r>innerWidth-5||box.b>innerHeight-5||
        f.blocked.some(b=>clash(b,box))||f.labels.some(b=>clash(b,box)))continue;
      const wx=f.x+cx/k,wy=f.y+cy/k;
      plaque(g,o.name,wx,wy,k,active);
      f.labels.push({...box,id:o.id,name:o.name});
      return;
    }
  }
  function shoreGround(key,seed){
    const tile=key+':'+seed;
    if(caches.land?.key===tile)return caches.land.image;
    const image=Art.canvas(1100,850),g=image.getContext('2d'),r=random((key.charCodeAt(0)*431+key.length)^seed);
    g.translate(550,425);
    const wreck=key==='wreck',ice=key==='ice',forest=key==='wood';
    const outline=new Path2D(),phase=r()*tau;
    for(let i=0;i<=120;i++){
      const a=tau*i/120,t=1+.044*Math.sin(a*6+phase)+Math.sin(a*11+phase)*.031+r()*.022;
      const px=398*t*Math.cos(a),py=282*t*Math.sin(a);
      if(i===0)outline.moveTo(px,py);else outline.lineTo(px,py);
    }
    outline.closePath();
    for(const [size,c] of [[59,'#56bfa88e'],[30,'#8ee1c9af'],[12,'#e9efd6bb'],[5,'#fff9d4']]){
      g.lineWidth=size;g.strokeStyle=c;g.stroke(outline);
    }
    g.save();g.clip(outline);
    g.fillStyle=ice?'#a7ccd3':forest?'#bab36a':'#ebc983';g.fillRect(-512,-378,1024,756);
    g.globalCompositeOperation='multiply';g.globalAlpha=.54;
    g.drawImage(Art.images.ground,-500,-410,1000,820);
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    const fill=g.createRadialGradient(-40,-65,28,0,0,310);
    fill.addColorStop(0,ice?'#e0eeed':forest?'#98a75488':'#ffe4ab88');
    fill.addColorStop(1,ice?'#8cbbcf55':forest?'#3a644e58':'#a3733944');
    g.fillStyle=fill;g.fillRect(-500,-380,1000,760);
    if(wreck){
      for(let j=-3;j<=3;j++)for(let i=-4;i<4;i++)Art.paint(g,'floor',i*117+(j%2?52:0),j*87-45,119,90);
      g.fillStyle='#2a18144a';g.fillRect(-470,-310,940,620);
      for(const x of [-90,90]){
        g.strokeStyle='#361d15a8';g.lineWidth=8;g.beginPath();g.moveTo(x,-300);g.lineTo(x,300);g.stroke();
      }
    }
    for(let i=0;i<1450;i++){
      const x=r.range(-430,430),y=r.range(-310,304);
      g.fillStyle=r.pick(['#5e492449','#fff7db80','#39291955','#86785251']);
      ring(g,x,y,r.range(.8,3.2),r.range(.3,1.5));g.fill();
    }
    if(!wreck)for(let i=0;i<160;i++){
      const a=r.range(0,tau),radius=r.range(.29,.96);
      const x=Math.cos(a)*370*radius,y=Math.sin(a)*253*radius;
      if(y>80&&Math.abs(x)<89)continue;
      if(forest&&i%4===0||!forest&&i%8===0){
        const flora=forest?['fern','leaflitter','grass','cap']:ice?['loose','frostflower']:['shell','loose','reeds'];
        pin(g,r.pick(flora),x,y,r.range(14,36),r()<.5,.88);
      }else{
        g.strokeStyle=ice?'#ebffffb5':forest?'#39402185':'#985e316e';
        g.lineWidth=r.range(.76,1.7);g.beginPath();
        if(forest){
          for(let j=0;j<3;j++){
            g.moveTo(x+j*2,y);g.quadraticCurveTo(x+j*3,y-4,x+8*j-7,y-r.range(5,12));
          }
        }else{
          const d=r.range(3,10);g.moveTo(x-d,y);g.lineTo(x,y-1.3);g.lineTo(x+d,y+1);
        }
        g.stroke();
      }
    }
    g.restore();
    const decor=ice?['icestone','icesnag','icepine','icefir','frostflower','icestump']:forest?
      ['pine','fir','hollow','fern','grass','stump','birch','glowcap']:wreck?['bareRack','openChest','drift','loose','rope']:['coral','saltpine','tidestone','reeds','drift','shell','loose','fern'];
    const edge=[];
    const scatter=wreck?19:ice?37:forest?49:41;
    for(let i=0;i<scatter;i++){
      const a=tau*(i+r.range(-.35,.35))/scatter,rho=r.range(.89,1.04),x=381*rho*Math.cos(a),y=265*rho*Math.sin(a);
      if(y>180&&Math.abs(x)<100)continue;
      let sprite=r.pick(decor);
      if(sprite===edge.at(-1)?.sprite)sprite=decor[(decor.indexOf(sprite)+2)%decor.length];
      const tall=['icepine','fir','pine','icefir','birch','saltpine'].includes(sprite);
      const h=(tall?222:['shell','rope','glowcap'].includes(sprite)?41:87)*r.range(.58,1.13)*(y>60?.55:1);
      edge.push({sprite,x,y,h});
    }
    edge.sort((a,b)=>a.y-b.y);
    for(const a of edge){
      glow(g,a.x,a.y,a.h*.51,'#332618',.6);pin(g,a.sprite,a.x,a.y,a.h,r()<.5,.89);
    }
    if(wreck)pin(g,'shipwreck',8,-160,237,false,.89);
    caches.land={key:tile,image};return image;
  }
  function danger(g,duel,t,now){
    const p=clamp(1-(duel.at-now)/4.5),gold=duel.id==='ice';
    for(const m of duel.marks){
      const radius=duel.id==='deep'?146:108;
      g.save();g.translate(m.x,m.y);g.scale(1,.78);g.rotate(t*.32);
      g.lineWidth=3;g.fillStyle=gold?'#ffc42873':'#84102965';g.strokeStyle=gold?'#fff497':'#ff9272';
      ring(g,0,0,radius,radius);g.fill();g.stroke();
      g.fillStyle=gold?'#fff59a71':'#ff48216c';ring(g,0,0,radius*p,radius*p);g.fill();
      g.setLineDash([8,6]);g.strokeStyle=gold?'#fffbc5':'#ffe2b2';
      ring(g,0,0,radius-7,radius-7);g.stroke();g.restore();
      if(duel.id==='deep'&&p>.51)pin(g,'tentacle',m.x,m.y+20,(p-.5)*258,false,.84);
      else if(duel.id==='ice')icon(g,'flame',m.x,m.y,46);
      else if(duel.id==='wood'&&p>.62)pin(g,'stump',m.x,m.y+22,90*p,false,.71);
    }
  }
  function monster(g,b,x,y,s,t,size){
    const spec=Sea.enemies[b.id],lift=Math.sin(t*2.35)*6;
    const lit=b.light>s.time,hurt=b.flash>s.time;
    g.save();g.translate(x,y+lift);
    if(hurt)g.translate(9*Math.sin(t*65),0);
    glow(g,0,-size*.42,size*.87,lit?'#ffd648':'#271f52',.72);
    if(lit){g.shadowColor='#ffea88';g.shadowBlur=19;}
    pin(g,spec.art,0,0,size,false,.93);g.restore();
    if(lit)for(let i=0;i<14;i++){
      const u=(i/14+t*.56)%1;
      Ink.disc(g,x+Math.sin(i*16+t)*size*.46,y-u*size,2.2+u*2,'#fff1a8');
    }
  }
  function hull(g,b,p,t,s,crew,k){
    const pace=clamp(Math.hypot(b.vx,b.vy)/202);
    g.save();g.translate(p.x,p.y);
    g.save();g.rotate(Math.atan2(b.vy,b.vx));
    if(pace>.04)for(let i=0;i<40;i++){
      const u=(t*.94+i*.672)%1,x=-(63+u*182)*pace,side=i%2?1:-1;
      const y=side*(18+u*44+Math.cos(i)*11)*pace;
      g.fillStyle='rgba(225,252,232,'+(.65*(1-u))+')';ring(g,x,y,7+i%6,1+3*u);g.fill();
    }
    g.restore();
    surf(g,0,0,119,t);g.rotate(.032*Math.cos(t*2)+b.vy*.00025);
    const heave=4*Math.sin(t*2.8);
    glow(g,0,6,121,'#0b2e39',.91);
    const art=pace>.02||!Object.values(s.sea.crew).some(a=>a.area!=='sea')?'sloop':'hull';
    pin(g,art,0,heave+8,181,b.face<0,.93);
    const onboard=crew.filter(q=>q.a.area==='sea');
    onboard.forEach(({person},i)=>{
      const x=(i-(onboard.length-1)/2)*27;
      pin(g,Fog.costume(person.look,'stand'),x,heave-25,51,b.face<0,.94);
    });
    glow(g,b.face*82,heave-42,59,'#ffad35',.95);
    g.restore();
    if(onboard.length>1)plaque(g,'♢  '+onboard.map(v=>v.person.name).map(n=>n.slice(0,4)).join(' · '),p.x,p.y+55,k);
  }
  function ocean(app,g,frame,crew){
    const game=app.game,s=game.s,sea=s.sea,b=sea.ship,{k,t,p}=frame;
    const chart=Sea.mapOf(game),foe=sea.battle?.id==='deep'?sea.battle:null;
    for(const rock of chart.rocks){
      if(Math.abs(rock.x-p.x)*k>innerWidth/2+120||Math.abs(rock.y-p.y)*k>innerHeight/2+120)continue;
      const {x,y}=rock;surf(g,x,y,62,t);
      if(rock.art==='whirlpool'){
        g.save();g.translate(x,y);g.scale(1,.72);g.rotate(-t*.82);
        icon(g,rock.art,0,0,159);g.restore();
      }else pin(g,rock.art,x,y+7,92,false,.72);
    }
    const goal=b.goal;
    if(goal){
      g.lineWidth=3;g.setLineDash([9,10]);g.lineDashOffset=-t*42;g.strokeStyle='#ffea8c';
      g.beginPath();g.moveTo(p.x,p.y);g.lineTo(goal.x,goal.y);g.stroke();g.setLineDash([]);
      ring(g,goal.x,goal.y,28,14);g.stroke();
    }
    for(const o of chart.pts){
      if(foe&&o.id==='deep')continue;
      if(Math.abs(o.x-p.x)*k>innerWidth/2+206||Math.abs(o.y-p.y)*k>innerHeight/2+334)continue;
      const here=o.id===game.closestPort()?.id,x=o.x-(o.id==='port'?116:0),y=o.y-57;
      const selected=here||goal?.id===o.id;
      if(o.id==='deep'){
        surf(g,x,y,212,t);
        if(!sea.done)pin(g,'tentacle',x,y+6*Math.cos(1.7*t),186,false,.85);
        else pin(g,'treasure',x,y,90,false,.84);
      }else{
        surf(g,x,y-10,165,t,selected);
        const h=o.id==='port'?211:o.id==='wreck'?182:231;
        pin(g,o.art,x,y,h,false,.88);
        if(o.id==='port'){
          pin(g,'lighthouse',x-89,y-62,189,false,.96);
          if(sea.beacon>s.time){
            g.save();g.translate(x-102,y-216);g.rotate(.53*Math.sin(t*.6));g.fillStyle='#fff58835';
            g.beginPath();g.moveTo(0,0);g.lineTo(680,-53);g.lineTo(680,53);g.fill();g.restore();
            glow(g,x-100,y-216,137,'#ffda55',1);
          }
        }
      }
      frame.hit.push({x,y:y-65,r:152,id:o.id,name:o.name});
      mapLabel(g,frame,{...o,name:(sea.seals[o.id]?'✓ ':'')+o.name},x,y,o.id==='port'?255:221,selected);
    }
    if(foe){
      // The monster swims along the horizon. Only tentacles occupy the
      // collision plane, so the ship and every danger circle can stay in view.
      const h=innerHeight,w=innerWidth,short=h<520&&w>h;
      const gate=chart.pts.find(o=>o.id==='deep');
      const top=frame.stormBottom+10;
      const base=h*(short?.454:.435);
      const height=Math.min((base-top)/.95,308*k,w*.41);
      const room=Math.max(0,w*.5-Math.max(70,w*.19)-height*.67);
      const dx=clamp((gate.x-p.x)*k*.62+Math.sin(t*.62)*16,-room,room);
      const mx=p.x+dx/k,my=frame.y+base/k;
      if(height>14){
        surf(g,mx,my,height*.58/k,t);
        monster(g,foe,mx,my,s,t,height/k);
        frame.boss={x:(mx-frame.x)*k,top:base-height*.93-6*k,bottom:base+height*.07};
      }
      danger(g,foe,t,s.time);
    }
    hull(g,b,p,t,s,crew,k);
    if(b.boost>s.time)glow(g,p.x,p.y-78,157,'#fedf62',.23);
  }
  function land(app,g,f,crew){
    const ga=app.game,s=ga.s,sea=s.sea,a=ga.mariner(),key=a.area,{p,k,t}=f;
    const duel=sea.battle?.id===key?sea.battle:null;
    const party=crew.filter(q=>q.a.area===key).sort((v,w)=>v.a.y-w.a.y);
    f.people=party.map(({a,person})=>({...person,player:person.seat===Sea.seat(ga)?p:a}));
    for(const q of f.people){
      const x=(q.player.x-f.x)*k,y=(q.player.y-f.y)*k;
      f.blocked.push({l:x-33*k,r:x+33*k,t:y-100*k,b:y+3*k});
    }
    for(let i=0;i<5;i++)surf(g,Math.cos(t*.5+i)*4,Math.sin(t*.47+i)*3,344+i*6,t+i);
    g.drawImage(shoreGround(key,s.seed+sea.round*7417),-550,-425);
    if(key==='wreck'){
      const tide=Sea.tide(s);
      const h=clamp((20-tide.seconds)/19);
      const fill=g.createLinearGradient(0,210-h*350,0,270);fill.addColorStop(0,'#439da900');fill.addColorStop(1,'#0b627cc9');
      g.fillStyle=fill;ring(g,0,0,392,275);g.fill();
    }
    if(duel){
      danger(g,duel,t,s.time);
      monster(g,duel,0,-86,s,t,213);
    }
    for(const o of Sea.shoreNodes(sea,key)){
      const near=ga.nearbySea()?.id===o.id;
      const h=({rune:111,lifering:65,peachtree:123})[o.art]||76;
      const y=o.y+Math.sin(t*2.3+o.x)*2;
      glow(g,o.x,y,74,near?'#ffef74':'#6e381c',.6);
      g.lineWidth=2;g.setLineDash([5,5]);g.strokeStyle=near?'#fff9ca':'#ffec9891';g.lineDashOffset=-t*19;
      ring(g,o.x,y+1,52,24);g.stroke();g.setLineDash([]);
      pin(g,o.art,o.x,y,h,false,o.art==='lifering'?.5:.81);
      f.hit.push({x:o.x,y:o.y-h*.28,r:h*.61+23,id:o.id,name:o.name});
      if(!duel||near)mapLabel(g,f,o,o.x,o.y,h+12,near);
    }
    if(a.goal){g.lineWidth=2;g.strokeStyle='#ffe688';ring(g,a.goal.x,a.goal.y,18,10);g.stroke();}
    for(const entry of party){
      const {a:actor,person}=entry;
      const pos=person.seat===Sea.seat(ga)?p:actor;
      g.save();g.translate(pos.x,pos.y);g.scale(.73,.73);
      glow(g,0,0,63,'#382209',.72);
      Fog.renderTraveler(g,{look:person.look,player:{...actor,x:0,y:0},pain:0},t);g.restore();
      if(actor.shield>s.time)glow(g,pos.x,pos.y-41,104,'#a8dfeb',.62);
    }
  }
  function draw(app,dt){
    const view=app.scene,g=view.g,t=view.t+=dt;
    const game=app.game,s=game.s,a=game.mariner(),sea=s.sea,sailing=a.area==='sea';
    const k=clamp(Math.min(view.w/(sailing?850:790),view.h/(sailing?710:695))*view.zoom,.33,1.69);
    const raw=sailing?sea.ship:a,old=view.seaFrame;
    const p={x:raw.x,y:raw.y};
    if(old&&old.area===a.area&&dt&&dist(old.p,raw)<130&&app.net.active){
      const u=Math.min(1,dt*16);
      p.x=old.p.x+(raw.x-old.p.x)*u;p.y=old.p.y+(raw.y-old.p.y)*u;
    }
    const w=view.w/k,h=view.h/k;
    const battle=sailing&&sea.battle?.id==='deep';
    const track=battle?(view.h<520?.636:view.h>view.w?.625:.69):.58;
    const x=(sailing?p.x:p.x*.18)-w*.5,y=(sailing?p.y:p.y*.14)-h*(sailing?track:.535);
    const dimensions=[view.w,view.h,sailing].join(':');
    const reserved=old?.dimensions===dimensions&&old.ready?old.reserved:
      ['shelf','crewDock','sky','switches','vitals','pad','cargo','storm','tools'].map(id=>{
        const b=$(id).getBoundingClientRect();
        return {l:b.left,r:b.right,t:b.top,b:b.bottom};
      }).filter(b=>b.r>b.l);
    const f=view.seaFrame={x,y,t,k,p,hit:[],labels:[],reserved,blocked:reserved.slice(),dimensions,
      ready:$('island').classList.contains('sailing'),area:a.area};
    f.stormBottom=old?.dimensions===dimensions&&old.ready?old.stormBottom:$('storm').getBoundingClientRect().bottom;
    if(sailing)f.blocked.push({l:view.w*.5-95*k,r:view.w*.5+95*k,t:view.h*track-174*k,b:view.h*track+69});
    const people=app.net.active?app.net.people.filter(v=>v.online):[{seat:0,name:'',look:s.look}];
    const crew=people.filter(v=>sea.crew[v.seat]).map(person=>({person,a:sea.crew[person.seat]}));
    const r=k*view.pixel;
    g.setTransform(r,0,0,r,-x*r,-y*r);
    g.imageSmoothingQuality='high';
    water(g,x-2,y-2,w+4,h+4,t,game.env);
    if(sailing)ocean(app,g,f,crew);else land(app,g,f,crew);
    if(!sailing&&(a.area==='wood'||a.area==='ice')){
      const snowy=a.area==='ice';
      for(let i=0;i<66;i++){
        const q=glints[i],px=(q.x+t*(snowy?55:9))%999-500,py=(q.y+t*(snowy?95:17))%671-372;
        if(snowy){
          g.fillStyle='#eefcffac';ring(g,px,py,1+q.d*.41,1+q.d*.41);g.fill();
        }else if(i%3===0){
          glow(g,px,py+Math.sin(q.d+t)*32,7+3*Math.cos(q.d+t*3),'#fff378',.84);
        }
      }
    }
    g.setTransform(view.pixel,0,0,view.pixel,0,0);
    const tone=g.createRadialGradient(view.w*.5,view.h*.52,view.h*.14,view.w*.5,view.h*.52,Math.hypot(view.w,view.h)*.55);
    tone.addColorStop(0,'#00264200');tone.addColorStop(1,'#00142292');
    g.fillStyle=tone;g.fillRect(0,0,view.w,view.h);
    if(game.env.night>.01){
      g.save();g.globalAlpha=game.env.night*.35;g.fillStyle='#151138';g.fillRect(0,0,view.w,view.h);g.restore();
      glow(g,(p.x-x)*k,(p.y-y)*k-30,140,'#ffb63f',.22*game.env.night);
    }
    view.thunder(g,s,0,0,view.w,view.h);
    if(a.hurt>s.time||sea.ship.bump>s.time+2.18){
      g.fillStyle='#c4221944';g.fillRect(0,0,view.w,view.h);
    }
    if(!sailing&&f.people.length>1){
      const self=f.people.find(person=>person.seat===Sea.seat(game));
      view.crewNames(g,s,{self,people:f.people.filter(person=>person!==self),shore:f});
    }else view.nameplates=[];
    if(sailing&&sea.ship.goal){
      const q=sea.ship.goal,dx=q.x-p.x,dy=q.y-p.y;
      const u=Math.min(1,(view.w*.5-69)/Math.max(.1,Math.abs(dx*k)),(view.h*.36-49)/Math.max(.1,Math.abs(dy*k)));
      if(u<1&&q.id){
        const tx=(p.x-x+u*dx)*k,ty=(p.y-y+u*dy)*k;
        plaque(g,Sea.places[q.id].name+' '+Math.ceil(Math.hypot(dx,dy)/10)+'m',tx,ty,1,true);
      }
    }
  }
  function target(app,x,y,click){
    const f=app.scene.seaFrame;
    if(!f)return;
    const pos={x:f.x+x/f.k,y:f.y+y/f.k};
    const d=o=>Math.hypot(o.x-pos.x,o.y-pos.y);
    const hit=f.labels.find(o=>x>=o.l&&x<=o.r&&y>=o.t&&y<=o.b)||
      f.hit.filter(o=>d(o)<o.r).sort((a,b)=>d(a)-d(b))[0];
    if(click){
      if(hit&&app.game.nearbySea()?.id===hit.id)Fog.Helm.order(app,'sea','act',hit.id);
      else Fog.Helm.order(app,'sea','go',hit?.id||'',pos);
      app.hud.tipOff();
    }else{
      $('world').style.cursor=hit?'pointer':'crosshair';
      if(hit)app.hud.tip(x,y,hit.name,'点击靠近或互动');else app.hud.tipOff();
    }
  }
  const $=Ink.$;
  return {draw,target};
})();
