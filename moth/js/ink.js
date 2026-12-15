'use strict';
Fog.Ink=(()=>{
  const {Art,clamp,tau}=Fog;
  const {paint,icon}=Art;
  const $=id=>document.getElementById(id);
  const serif='"Songti SC","STSong","Noto Serif CJK SC","SimSun",serif';
  const sans='"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
  const two=n=>String(Math.floor(n)).padStart(2,'0');
  const clock=h=>{const n=Math.floor(h*60+1e-7)%1440;return two(n/60)+':'+two(n%60);};
  const timeLeft=n=>n>=60?Math.floor(n/60)+' 分 '+Math.floor(n%60)+' 秒':Math.ceil(n)+' 秒';
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function art(name,css=''){
    return '<canvas class="art '+css+'" data-art="'+name+'" aria-hidden="true"></canvas>';
  }
  function draw(c,name=c.dataset.art){
    if(c.painted===name)return;
    c.painted=name;c.dataset.art=name;
    const f=Art.sprites.get(name);
    const w=['plaque','scroll','crest'].includes(name)?f.w:148;
    c.width=w;c.height=w/f.ratio;
    const g=c.getContext('2d');g.imageSmoothingQuality='high';
    paint(g,name,0,0,c.width,c.height);
  }
  function trim(parent=document){
    for(const c of parent.querySelectorAll('canvas[data-art]'))draw(c);
  }
  function prepare(c){
    const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.setTransform(2,0,0,2,0,0);
    g.imageSmoothingQuality='high';g.lineJoin='round';g.textBaseline='middle';return g;
  }
  function letter(g,msg,x,y,size,color='#fff2c8',family=sans,align='center'){
    g.font='800 '+size+'px '+family;g.textAlign=align;g.fillStyle=color;
    g.lineWidth=3;g.strokeStyle='#200f08';g.strokeText(msg,x,y);g.fillText(msg,x,y);
  }
  function shape(g,points,fill,edge=null,line=1){
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
    if(fill){g.fillStyle=fill;g.fill();}
    if(edge){g.strokeStyle=edge;g.lineWidth=line;g.stroke();}
  }
  function disc(g,x,y,r,color){
    g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=color;g.fill();
  }
  function drawVitals(c,s){
    const g=prepare(c),compact=innerWidth<610||innerHeight<530;
    // Leather ribbons with two ink outlines and a narrow hammered brass rim.
    const rows=[
      ['hp','heart','#fb7770','#ce3b35','#92201d',18,201],
      ['food','bread','#ffe683','#e7a232','#9d541b',48,185],
      ['spirit','eye','#a1f2df','#4caaa6','#286670',78,168],
      ['heat','thermometer','#ffc98b','#e57538','#ad3d22',108,147]
    ];
    for(let i=0;i<rows.length;i++){
      const [k,iconName,light,base,dark,y,w]=rows[i],x=i===3?70:92;
      const v=s[k],end=x+w;
      shape(g,[[x-39,y-13],[end-19,y-13.5],[end-9,y-11],[end+1,y],[end-10,y+12],[x-34,y+13]],'#28180f','#190e0a',4);
      shape(g,[[x-18,y-12],[end-14,y-12],[end-3,y],[end-13,y+11],[x-19,y+11]],'#372016','#d09b51',1.3);
      shape(g,[[x+16,y-8],[end-12,y-8],[end-7,y],[end-13,y+8],[x+16,y+8]],'#1e120e','#784422',1);
      const gap=w-27-(compact?51:42);
      if(v>0){
        const grad=g.createLinearGradient(0,y-8,0,y+8);
        grad.addColorStop(0,light);grad.addColorStop(.23,base);grad.addColorStop(.7,base);grad.addColorStop(1,dark);
        const r=x+20+gap*v/100;
        shape(g,[[x+17,y-7.5],[r,y-7],[r+2,y],[r-2,y+7],[x+17,y+7.5]],grad);
        g.fillStyle=light;g.fillRect(x+19,y-5,Math.max(1,r-x-23),1.05);
      }
      g.fillStyle='#2e140d85';
      for(let j=1;j<4;j++)g.fillRect(x+19+gap*j/4,y-7,1.2,14);
      disc(g,x+5,y,17,'#25160d');disc(g,x+5,y,15.6,'#b68446');disc(g,x+5,y,14,'#341f16');
      icon(g,iconName,x+5,y,compact?30:26);
      letter(g,Math.ceil(v),end-(compact?34:30),y+.5,compact?21:16,v<25?'#ff9e88':'#fff0c8');
    }
    const x=48,y=53,r=45;
    disc(g,x,y,r-3,'#251305');
    g.save();g.beginPath();g.arc(x,y,r-6,0,tau);g.clip();
    const grad=g.createRadialGradient(x,y+6,4,x,y,51);
    grad.addColorStop(0,'#fae7a1');grad.addColorStop(1,'#a97139');
    g.fillStyle=grad;g.fillRect(0,0,112,112);
    const face=Fog.costume(s.look,'face');
    const h=s.look===2?169:160,w=Art.sprites.get(face).ratio*h;
    paint(g,face,x-w/2-(s.look===2?6:0),s.look===2?-1:10,w,h);
    g.restore();
    paint(g,'frame',x-r-3,y-r-3,2*r+6,2*r+6);
    icon(g,'crest',47,101,55);
    if(s.wet>1){
      shape(g,[[10,126],[69,126],[77,133],[69,140],[10,140]],'#281912','#ac8244');
      icon(g,'rain',17,131,19);letter(g,Math.ceil(s.wet)+'%',50,133,13,'#a5edff');
    }
  }
  function drawSky(c,e){
    const g=prepare(c),compact=innerWidth<610||innerHeight<530;
    g.save();g.translate(88,79);
    disc(g,0,0,74,'#221309');
    const start=Math.PI/2;
    for(const [a,b,c] of [[0,5,'#30465e'],[5,7,'#d38146'],[7,17,'#ebc464'],[17,19,'#bb6836'],[19,24,'#30465e']]){
      g.beginPath();g.moveTo(0,0);g.arc(0,0,68,start+a*tau/24,start+b*tau/24);
      g.fillStyle=c;g.fill();
    }
    for(let i=0;i<48;i++){
      g.rotate(tau/48);
      g.fillStyle='#210f09dc';g.fillRect(-.86,-68,1.72,i%2===0?12:7);
    }
    icon(g,'medal',0,0,102);
    icon(g,'frame',0,0,156);
    const phase=start+(e.hour/24)*tau;
    g.save();g.rotate(phase);
    shape(g,[[44,-4],[77,0],[44,4]],'#fff7bc','#3f180b',1.5);g.restore();
    const x=62*Math.cos(phase),y=62*Math.sin(phase);
    disc(g,x,y,16,'#422612');disc(g,x,y,14,'#ffe397');disc(g,x,y,13,'#342218');
    icon(g,e.night>.59?'moon':'sun',x,y,24);
    letter(g,e.season,0,-27,compact?17:15,'#e8b964',serif);
    letter(g,'第 '+e.day+' 天',0,-2,21,'#ffedbb',serif);
    letter(g,clock(e.hour),0,23,compact?19:16,'#ffedbb','Georgia,serif');
    g.restore();
    {const y=166;
    shape(g,[[23,y],[34,y-14],[142,y-14],[153,y],[143,y+14],[33,y+14]],'#2d1b10ed','#1a0c03',4);
    shape(g,[[24,y],[34,y-13],[142,y-13],[152,y],[142,y+13],[34,y+13]],null,'#ce9d5c',1.5);
    icon(g,e.rain>.16?(e.snow?'snow':'rain'):e.night>.62?'moon':'sun',42,y,24);
    letter(g,e.temp+'°C',78,y+1,compact?18:16,e.temp<0?'#8ae5fb':'#fff2c3');
    letter(g,e.low?'退潮':'涨潮',123,y+1,compact?17:14,'#ebd2a4',serif);}
  }
  return {$,serif,sans,two,clock,timeLeft,escape,art,draw,trim,letter,shape,disc,drawSky,drawVitals};
})();
