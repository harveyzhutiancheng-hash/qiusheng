"""Check the live HUD and parchment layout in a range of browser sizes."""
from pathlib import Path
from playwright.sync_api import sync_playwright

SIZES = [(1366, 768), (1280, 720), (940, 680), (834, 1100), (768, 800),
         (667, 375), (568, 320), (812, 375), (390, 844), (430, 920),
         (375, 667), (320, 568), (344, 882), (1024, 537), (640, 430)]
CHECK = """()=>{
  const a=Fog.play, g=a.game, s=g.s, el=document.getElementById('panel');
  const errors=[];
  a.close();
  const names=['vitals','sky','region','shelf','tools','cargo','switches','tutorial','pad','badges','crewDock'];
  const seen=[];
  for(const name of names){
    const r=document.getElementById(name).getBoundingClientRect();
    if(!r.width||!r.height)continue;
    if(r.x< -1||r.y< -1||r.right>innerWidth+1||r.bottom>innerHeight+1)errors.push(name+' off screen');
    for(const [other,q] of seen){
      const dx=Math.min(r.right,q.right)-Math.max(r.left,q.left);
      const dy=Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top);
      if(dx>3&&dy>3)errors.push(name+' overlaps '+other);
    }
    seen.push([name,r]);
  }
  const states={map:0,craft:'saw',bag:'berry',camp:1,journal:null,help:null,
    harbor:null,talents:null,village:null,pasture:null,landfall:null,evacuate:null,
    health:null,weather:null,tent:0,chest:4,boat:6,arch:5,
    hive:g.world.objects.find(o=>o.kind==='hive').id,crate:g.world.keepsakes.shell.id,
    stag:s.animals.find(o=>o.kind==='stag').id,bell:2,pause:null,challenge:null,restart:null,team:null,leave:null,expedition:null,post:g.world.outposts.prairie.id,cabin:null};
  for(const [k,v] of Object.entries(states)){
    a.open(k,v);
    const body=el.querySelector('.body'),r=el.getBoundingClientRect();
    if(body.scrollWidth-body.clientWidth>6||r.top<13||r.bottom>innerHeight+3)
      errors.push(k+' exceeds bounds');
    for(const btn of el.querySelectorAll('button:not([hidden])')){
      if(btn.offsetWidth&&btn.scrollWidth>btn.clientWidth+6)
        errors.push(k+' overflows button '+btn.innerText);
    }
  }
  a.open('craft','floor');
  if(!el.querySelector('[data-act="make"][data-id="floor"]')||el.querySelector('.body').scrollWidth>el.clientWidth+6)errors.push('floor recipe');
  a.close();
  // Recreate both the old crowded camp from the screenshot and the new
  // arrival pattern. Exercise the same renderer the socket uses, offscreen.
  const scene=a.scene,ctx=document.createElement('canvas').getContext('2d');
  const poses=[
    [[0,0],[-103,100],[108,-57],[-96,-102]],
    [[0,0],[-108,51],[100,-78],[-73,-76]],
    [[0,0],[0,0],[0,0],[0,0]]
  ];
  const clash=(a,b)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t;
  for(const [i,pose] of poses.entries()){
    const [self,...people]=pose.map(([x,y],seat)=>({
      seat,name:['阿棠','青禾','小满','阿砚'][seat],look:seat,player:{x:s.player.x+x,y:s.player.y+y}
    }));
    scene.crewNames(ctx,s,{self,people});
    const tags=scene.nameplates;
    if(tags.length!==4)errors.push('missing names '+i);
    for(const tag of tags){
      const r=tag.rect;
      if(r.l<0||r.t<0||r.b>innerHeight||r.r>innerWidth)errors.push('label outside viewport '+i);
      if(tags.some(b=>(b!==tag&&clash(r,b.rect))||clash(r,b.body)))errors.push('label on a player '+i);
      if(scene.reserved.some(b=>clash(r,b)))errors.push('label touches HUD '+i);
    }
  }
  // The sea overlay uses a different camera, action cluster and tide banner.
  const original=JSON.stringify(s);
  const checkChart=stage=>{
    a.open('harbor');
    const paper=el.querySelector('.body'), frame=paper.getBoundingClientRect();
    const btn=paper.querySelector('[data-act=seaOrder]');
    const chart=paper.querySelector('#seachart')?.getBoundingClientRect();
    if(paper.scrollWidth>paper.clientWidth+4||!btn||!chart)errors.push('harbor overflow '+stage);
    else if(innerHeight<=540&&innerWidth>=530&&innerWidth>innerHeight){
      const box=btn.getBoundingClientRect();
      if(box.bottom>frame.bottom+1||chart.bottom>frame.bottom+1||chart.right>box.left)
        errors.push('chart and primary action should fit together '+stage+' '+Math.round(box.bottom-frame.bottom));
    }
    a.close();
  };
  checkChart('shipyard');
  s.sea.stage=3;checkChart('boarding');g.seaOrder('board');checkChart('sailing');
  for(const area of ['sea','reef','wood','ice','wreck']){
    const crew=s.sea.crew;
    for(let i=0;i<4;i++){
      crew[i]={...crew[0],area,x:(i%2?1:-1)*(i<2?41:115),y:i<2?62:117};
    }
    const net={active:true,people:['阿棠','青禾','小满','阿砚'].map((name,seat)=>({name,seat,look:seat,online:true}))};
    a.hud.update(true);
    Fog.Ocean.draw({game:g,scene,net},0);
    const f=scene.seaFrame;
    const hud=f.reserved;
    const hit=(q,r)=>Math.min(q.r,r.r)-Math.max(q.l,r.l)>3&&Math.min(q.b,r.b)-Math.max(q.t,r.t)>3;
    if(area==='sea'){
      for(const [i,b] of hud.entries()){
        if(b.l< -1||b.t< -1||b.r>innerWidth+1||b.b>innerHeight+1)errors.push('marine HUD off screen '+i);
        for(const [j,v] of hud.entries())if(j<i&&hit(v,b))errors.push('marine HUD overlap '+i+' vs '+j+' by '+
          Math.ceil(Math.min(b.r,v.r)-Math.max(b.l,v.l))+'x'+Math.ceil(Math.min(b.b,v.b)-Math.max(b.t,v.t)));
      }
      if(document.querySelector('#storm small').scrollWidth>document.querySelector('#storm small').clientWidth+4)errors.push('marine prompt clipped');
      g.challengeSea('deep');
      a.hud.update(true);Fog.Ocean.draw({game:g,scene,net},0);
      const boss=scene.seaFrame.boss;
      if(!boss||boss.top<document.querySelector('#storm').getBoundingClientRect().bottom||
         boss.bottom>=innerHeight*.62||boss.x<0||boss.x>innerWidth)errors.push('sea boss covered or clipped');
      s.sea.battle=null;
    }else{
      if(scene.nameplates.length!==4)errors.push(area+' missing crew');
      for(const t of scene.nameplates){
        if(scene.nameplates.some(b=>hit(t.rect,b.body)||(b!==t&&hit(t.rect,b.rect)))||hud.some(b=>hit(t.rect,b)))
          errors.push(area+' crowded names');
      }
      if(f.labels.some(t=>hud.some(b=>hit(t,b))))errors.push(area+' HUD covers item');
    }
    if(area==='wood'||area==='ice'){
      g.challengeSea(area);s.sea.battle.light=s.time+2;
      a.hud.update(true);Fog.Ocean.draw({game:g,scene,net},0);s.sea.battle=null;
    }
  }
  Object.assign(s,JSON.parse(original));g.env=g.weather();a.render(0);
  return errors;
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True)
    p = browser.new_page()
    problems = []
    p.on('pageerror', lambda e: problems.append(str(e)))
    p.goto((Path(__file__).resolve().parents[1] / "index.html").as_uri())
    p.wait_for_function('window.READY', timeout=10000)
    for w, h in SIZES:
        p.set_viewport_size({'width': w, 'height': h})
        p.wait_for_function('()=>Fog.play.scene.w===innerWidth && Fog.play.scene.h===innerHeight')
        layout_errors = p.evaluate(CHECK)
        if layout_errors:
            problems.append(((w, h), layout_errors))
    browser.close()
    assert not problems, problems
    print(f'{len(SIZES)} viewports passed HUD, panel and crowded nameplate checks')
