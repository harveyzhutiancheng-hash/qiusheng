'use strict';
(() => {
  const {Scene,Island,Art,clamp,dist,random,tau}=Fog;
  const seeds=random(20260);
  const particles=Array.from({length:760},()=>({x:seeds(),y:seeds(),z:seeds(),p:seeds()*tau}));
  const mod=(v,n)=>((v%n)+n)%n;
  const glows=new Map();
  function glow(g,x,y,r,color,amount){
    if(!glows.has(color)){
      const c=Art.canvas(96,96),b=c.getContext('2d');
      const f=b.createRadialGradient(48,48,0,48,48,48);
      f.addColorStop(0,color+'ff');f.addColorStop(.35,color+'88');f.addColorStop(1,color+'00');
      b.fillStyle=f;b.fillRect(0,0,96,96);glows.set(color,c);
    }
    const before=g.globalAlpha;
    g.globalAlpha=before*clamp(amount);
    g.drawImage(glows.get(color),x-r,y-r,2*r,2*r);g.globalAlpha=before;
  }
  Object.assign(Scene.prototype,{
    emit(kind,o){
      if(kind==='pulse')this.pulses.push({at:this.t,x:o.x,y:o.y-35});
      if(kind==='float')this.floats.push({at:this.t,...o});
      if(kind==='dust'||kind==='float')this.dust.push({at:this.t,x:o.x,y:o.y});
    },
    steps(g,s){
      const p=s.player,t=this.t;
      if(p.walking&&p.travel>this.lastStep+31){
        this.lastStep=p.travel;
        const u=p.facing==='left'||p.facing==='right';
        const offset=Math.floor(p.travel/32)%2?8:-8;
        this.tracks.push({x:p.x+(u?0:offset),y:p.y+(u?offset:0),at:t,angle:u?.14:1.41});
      }
      this.tracks=this.tracks.filter(a=>t-a.at<3.2);
      for(const a of this.tracks){
        const u=(t-a.at)/3.2;
        g.fillStyle='rgba(49,34,27,'+(.38*(1-u))+')';
        g.beginPath();g.ellipse(a.x,a.y,7.2,3.65,a.angle,0,tau);g.fill();
        if(u<.12){
          for(let i=0;i<4;i++)glow(g,a.x+(i%2?1:-1)*u*i*31,a.y-u*(146+i*17),5+u*82,'#f1dea6',.41-u*3);
        }
      }
    },
    spirits(g,s,e,items){
      const t=this.t,p=s.player;
      for(const o of items){
        if(o.kind==='shade'){
          const h=o.h,dir=o.flip?-1:1;
          g.save();
          g.globalCompositeOperation='screen';
          const x=o.x+dir*h*.37,y=o.y-h*(o.walking?.48:.59);
          glow(g,x,y,35,'#6ccfff',.47);
          if(e.night>.32){
            g.globalAlpha=o.fear>s.time?.15:.53;
            const k=o.walking?'shade'+Math.floor(o.travel/29)%4:'shade';
            const f=o.walking?Art.sprites.get(k).h/Art.sprites.get('shade1').h*.82:1;
            Art.pin(g,k,o.x,o.y-(k==='shade0'?10:0),o.h*f,o.flip,o.walking?.96:o.pivot);
          }
          if(o.siphon>s.time){
            for(let j=0;j<13;j++){
              const a=particles[j],u=(t*.87+a.y)%1;
              const from=o.raider&&s.siege?s.structures.find(v=>v.id===s.siege.id)||this.island.fire:this.island.fire;
              glow(g,from.x+(x-from.x)*u+Math.sin(a.p+u*7)*10,from.y-43+(y-from.y+43)*u,12,'#ffb843',.83);
            }
          }
          g.restore();
        }
        const spores=o.kind==='glowcap'&&e.night>.31;
        const altar=o.kind==='bell'&&(s.ritual?.ready||s.won);
        if(spores||altar||o.kind==='fire'&&o.status?.fuel>0){
          const cx=o.x,cy=o.y-(spores?48:altar?131:100),n=spores?4:altar?6:2;
          for(let i=0;i<n;i++){
            const a=particles[35+i],ang=t*(.57+a.z*.95)+a.p;
            const x=cx+Math.sin(ang)*(45+61*a.x),y=cy+Math.cos(ang*1.4)*33+10*Math.sin(t*4+a.p);
            glow(g,x,y,17,spores?'#44ffe5':'#ffcf6e',.72);
            Art.pin(g,'moth'+(Math.floor(t*12+a.p)%4),x,y,spores?18:13,false,.48);
          }
        }
      }
      if(e.night<.7&&e.rain<.2&&(t+31)%37<6){
        const u=((t+31)%37)/6;
        const x=this.x+u*(this.width+240)-120,y=this.y+this.height*(.36-.21*u)+21*Math.sin(t*2);
        Art.pin(g,'raven'+Math.floor(t*8)%4,x,y,114,false,.56);
      }
      if(s.spirit<32){
        for(let i=0;i<9;i++){
          const a=particles[i+77],ang=a.p+t*.09;
          const x=p.x+Math.cos(ang)*this.width*.42,y=p.y+Math.sin(ang)*this.height*.42;
          g.save();g.globalAlpha=clamp((32-s.spirit)/32)*(.53+.42*Math.cos(t+a.p));g.fillStyle='#ffe595';
          for(const dx of [-7,7]){
            g.beginPath();g.ellipse(x+dx,y,3,6,.25*Math.sign(dx),0,tau);g.fill();
          }
          g.restore();
        }
      }
    },
    floodwater(g){
      const {x,y,width:w,height:h,t}=this;
      const size=23,left=Math.floor(x/230)*230-size,top=Math.floor(y/230)*230-size;
      const cols=Math.ceil(w/size)+13,rows=Math.ceil(h/size)+13;
      const key=[left,top,cols,rows].join();
      if(this.flood?.key!==key){
        // Rebuild only on crossing a tile. Use the same distance-to-water
        // function as exposure, leaving the planks drawn above the water.
        const layer=Art.canvas(cols,rows),c=layer.getContext('2d');
        const data=c.createImageData(cols,rows),dots=[];
        for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
          const px=left+i*size,py=top+j*size,n=Island.bank(px,py);
          if(n< -16||n>348)continue;
          const k=(j*cols+i)*4;
          const foam=clamp((n-284)/42);
          data.data[k]=31+127*foam;data.data[k+1]=109+107*foam;
          data.data[k+2]=118+79*foam;
          data.data[k+3]=(156-62*foam)*clamp((348-n)/18);
          if((i*7+j*13)%11===0)dots.push({x:px,y:py,phase:i*4+j*11});
        }
        c.putImageData(data,0,0);this.flood={key,layer,dots};
      }
      g.save();g.drawImage(this.flood.layer,left-size/2,top-size/2,cols*size,rows*size);
      g.strokeStyle='#e0f6d580';g.lineWidth=1.8;g.beginPath();
      for(const a of this.flood.dots){
        const px=a.x+8*Math.sin(a.phase+t),py=a.y+6*Math.sin(t*1.4+a.phase);
        g.moveTo(px-15,py);g.quadraticCurveTo(px-8,py-4,px,py);g.quadraticCurveTo(px+8,py+3,px+16,py);
      }
      g.stroke();g.restore();
    },
    groundWeather(g,s,e){
      const {t,x,y,width:w,height:h}=this;
      if(e.season!=='深秋'){
        g.save();
        if(e.season==='寒冬'){
          g.fillStyle='#bfdaecd1';g.globalCompositeOperation='screen';g.globalAlpha=.59;
          g.fillRect(x,y,w,h);
          g.globalCompositeOperation='source-over';g.fillStyle='#cbdbff';g.globalAlpha=.19;
        }else{
          g.fillStyle=e.season==='春汛'?'#7eb548':'#ffbb4f';g.globalCompositeOperation='soft-light';g.globalAlpha=.48;
        }
        g.fillRect(x,y,w,h);g.restore();
      }
      if(s.peril.key==='flood')this.floodwater(g);
      if(x+w<2020||y>2070||y+h<512)return;
      // The scalloped high-water mark follows the same curve as the beach.
      const start=Math.max(545,Math.floor(y/10)*10-18),end=Math.min(2040,y+h+15);
      const gap=e.low?1:147;
      const line=(yy,k)=>Island.bay(yy)-gap+k+Math.sin(yy/27+t*1.92)*6+Math.sin(yy/11+t*2.13)*3;
      if(!e.low){
        g.beginPath();g.moveTo(3920,start);
        for(let yy=start;yy<=end;yy+=6)g.lineTo(line(yy,0),yy);
        for(let yy=end;yy>=start;yy-=6)g.lineTo(Island.bay(yy)+38,yy);
        g.closePath();g.fillStyle='#2c8384bf';g.fill();
      }
      for(let k=0;k<4;k++){
        g.beginPath();
        for(let yy=start;yy<=end;yy+=5){
          const xx=line(yy,k*6+12)-Math.sin(k+t+yy*.16)*4;
          if(yy===start)g.moveTo(xx,yy);else g.lineTo(xx,yy);
        }
        g.strokeStyle=['#fff3c7bb','#8edec8a9','#d5ebd39b','#bbd9c664'][k];g.lineWidth=2.4;g.stroke();
      }
    },
    thunder(g,s,x,y,w,h){
      if(s.peril.key!=='tempest'||s.peril.bolt-s.time<8.46)return;
      const intensity=clamp((s.peril.bolt-s.time-8.46)/.54);
      g.save();g.globalAlpha=intensity*.28;g.fillStyle='#e3f1ff';g.fillRect(x,y,w,h);
      g.globalAlpha=intensity*.72;g.lineWidth=3;g.strokeStyle='#fcf9ff';
      g.shadowColor='#b5e5ff';g.shadowBlur=12;g.beginPath();
      const px=x+w*(.18+.62*particles[Math.floor(s.peril.bolt)%320].x);
      g.moveTo(px,y);
      for(let i=1;i<11;i++)g.lineTo(px+Math.sin(i*618+s.peril.bolt)*27+23*i,y+i*h*.038);
      g.stroke();g.restore();
    },
    precipitation(g,s,e){
      if(e.rain<=.01&&e.season!=='寒冬'&&e.zone!=='ridge'&&e.zone!=='summit')return;
      const {t,x,y,width:w,height:h}=this;
      const amount=(e.rain||.105)*clamp(w*h/1810,255,760),snow=e.snow;
      const gust=1+Math.sin(t*1.5)*.12+Math.cos(t*4)*.04;
      g.save();
      g.fillStyle='#f4ffff';g.lineCap='round';g.strokeStyle='#d0e8ec';
      for(let layer=0;layer<3;layer++){
        const z=(layer+1)/3;
        g.lineWidth=.7+z*.87;
        g.globalAlpha=(snow?.48:.36)*(.42+z);
        g.beginPath();
        for(let i=layer;i<amount;i+=3){
          const a=particles[i],speed=.57+z*.62+a.z*.23;
          const vx=(snow?163:281)*speed,vy=(snow?128:628)*speed;
          const start=x-64+mod(a.x*w+t*vx+Math.cos(t*1.75+a.p)*(snow?34:9)-x*.72,w+128);
          const v=y-76+mod(a.y*h+t*vy-y*.78,h+152);
          if(snow){
            const r=1+z*a.z*3;
            g.moveTo(start+r,v);
            g.arc(start,v,r,0,tau);
          }else{
            g.moveTo(start,v);g.lineTo(start+vx*.036*gust,v+vy*.036);
          }
        }
        if(snow)g.fill();else g.stroke();
      }
      if(!snow){
        g.beginPath();
        for(let i=0;i<amount/6;i++){
          const q=particles[i],progress=(t*2.5+q.z)%1;
          if(progress>.48)continue;
          const u=x+mod(q.x*w-x,w),v=y+mod(q.y*h-y,h);
          g.moveTo(u-5,v-9*progress);g.lineTo(u,v);g.lineTo(u+4,v-12*progress);
        }
        g.lineWidth=1.4;g.globalAlpha=.29;g.stroke();
      }
      g.restore();
    },
    effects(g,s,opt){
      const t=this.t;
      for(const list of [this.pulses,this.dust,this.floats]){
        while(list.length&&t-list[0].at>1.65)list.shift();
      }
      for(const a of this.pulses){
        const u=clamp((t-a.at)/.86);
        if(u>=1)continue;
        const r=(1-(1-u)**2)*490;
        g.save();g.translate(a.x,a.y);g.scale(1,.78);g.globalCompositeOperation='screen';
        glow(g,0,0,r+70,'#ffd669',.71*(1-u));g.globalAlpha=(1-u)**2;
        for(let i=0;i<2;i++){
          g.beginPath();g.arc(0,0,r*(1-.19*i),0,tau);g.strokeStyle='#ffec8a';g.lineWidth=8-i*5;g.stroke();
        }
        g.restore();
      }
      for(const a of this.dust){
        const u=clamp((t-a.at)/.69);
        if(u>=1)continue;
        for(let i=0;i<16;i++){
          const p=particles[i+285];
          glow(g,a.x+Math.cos(p.p)*u*84,a.y-Math.sin(u*Math.PI)*(19+65*p.z)+Math.sin(p.p)*u*52,5+p.y*15,'#ffdea0',.82*(1-u));
        }
      }
      for(const a of this.floats){
        const u=(t-a.at)/1.59;
        g.save();g.translate(a.x,a.y-45-Math.sin(u*1.45)*67);
        const zoom=clamp(1/this.scale,.95,1.79);g.scale(zoom,zoom);
        g.globalAlpha=clamp((1-u)*5);g.font='bold 16px system-ui';g.textAlign='center';
        g.textBaseline='middle';g.lineJoin='round';
        const w=g.measureText(a.msg).width;
        Art.icon(g,a.key,-w*.5-16,0,26);
        g.strokeStyle='#28180e';g.lineWidth=5;g.strokeText(a.msg,2,0);
        g.fillStyle='#fff1b5';g.fillText(a.msg,2,0);g.restore();
      }
      if(opt.ghost){
        const {x,y,id,why,side}=opt.ghost,o=Island.at(id,x,y);
        o.side=side;
        const module=id==='floor'||Fog.isWall(o);
        if(module){
          g.save();g.strokeStyle='#fff4ba7a';g.lineWidth=1.5;g.setLineDash([6,6]);
          const i=Math.round(s.player.x/112),j=Math.round(s.player.y/83);
          for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)g.strokeRect((a+i)*112-56,(b+j)*83-41.5,112,83);
          g.restore();
        }
        g.save();g.beginPath();g.ellipse(x,y,o.rx+18,o.ry+16,0,0,tau);
        g.strokeStyle=why?'#f44933':'#e6ff9d';g.lineWidth=4;
        g.fillStyle=why?'#f4493377':'#90ce6377';g.fill();g.stroke();
        g.globalAlpha=.74;g.shadowBlur=18;g.shadowColor=g.strokeStyle;
        if(module)Fog.moduleArt(g,o);else Art.pin(g,id,x,y,o.h,false,o.pivot);g.restore();
      }
    }
  });
})();
