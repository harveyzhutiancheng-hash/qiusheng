"""Browser rendering fixtures for advanced maritime encounters and village sites.
The world is deliberately staged here. voyage.py covers unmodified live play.
"""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
shots=Path(sys.argv[1]) if len(sys.argv)>1 else None
if shots:
    shots.mkdir(parents=True,exist_ok=True)
errors=[]


def capture(name):
    page.evaluate("""async()=>{
      await new Promise(done=>requestAnimationFrame(done));
      if(app.dirty)app.render(0);
      if(app.panel){
        const body=document.querySelector('#panel .body');
        if(body.scrollWidth>body.clientWidth+5)throw Error('panel exceeds viewport '+app.panel);
      }
      if(app.scene.w!==innerWidth||app.scene.h!==innerHeight)throw Error('camera not ready');
      await Promise.all(document.getAnimations().filter(a=>a.effect.target.id==='panel').map(a=>a.finished));
    }""")
    assert not errors,errors[:3]
    if shots:
        page.screenshot(path=shots/(name+'.jpg'),quality=94)


with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':1440,'height':900})
    page.set_default_timeout(6500)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.add_init_script("""const raf=requestAnimationFrame.bind(window);
      requestAnimationFrame=fn=>fn.name==='bound loop'?(window.gameFrame=fn,1):raf(fn);""")
    page.goto((root/'index.html').as_uri())
    page.wait_for_function('window.READY',timeout=25000)
    page.add_script_tag(content=(root/'tests/port.cjs').read_text())
    page.evaluate("""()=>{
      const app=window.app=Fog.play;
      app.start(new Fog.Journey(13957).s);
      const g=window.g=app.game,s=window.s=g.s;
      window.sites=port(Fog,g);
      window.renderNow=()=>{
        app.close(false);app.hud.reset();app.resize();g.env=g.weather();
        app.render(.04);app.render(.04);
        document.querySelector('#toastStack').replaceChildren();
      };
      window.near=o=>{Object.assign(s.player,g.landing(o));g.env=g.weather();};
      app.scene.t=2.4;renderNow();
      if(Fog.Village.level(s)!==3||s.pet!=='hound'||s.pasture.brood.until!==54)throw Error('village perks');
    }""")
    capture('port')
    page.evaluate("near(sites.paddock);g.interact(sites.paddock)")
    capture('pasture')
    page.locator('[data-act="follow"][data-id="yak"]').click()
    assert page.evaluate('s.pet==="yak"&&g.capacity===54')
    page.evaluate("""()=>{
      app.close(false);g.villageOrder('follow','fox');
      for(let j=0;j<12;j++){g.tick(.05,{x:1,y:1});app.render(.05);}
      if(!app.scene.followers.has('self'))throw Error('missing companion');
      s.time+=55;g.villageStep(.05);
      if(s.pasture.brood||s.pasture.counts.fox!==3)throw Error('missing cub');
      near(sites.conservatory);Fog.Inventory.add(s.bag,'seed');Fog.Inventory.add(s.bag,'water');
      g.interact(sites.conservatory);s.time+=81;
      renderNow();
    }""")
    capture('crops')
    page.evaluate('g.interact(sites.conservatory);near(sites.depot);g.interact(sites.depot)')
    assert '180' in page.locator('#panel').inner_text()
    capture('depot')
    page.evaluate("app.close(false);near(sites.kitchen);g.interact(sites.kitchen)")
    assert page.evaluate("app.pages.detail==='chowder'")
    capture('kitchen')
    page.evaluate("app.close(false);near(sites.archway);g.interact(sites.archway)")
    assert '日轮港' in page.locator('#panel').inner_text()
    capture('village')
    page.evaluate("app.close(false);Object.assign(s.player,{x:-4888,y:-145});s.time=14*Fog.hour;s.sea.beacon=s.time+20;renderNow()")
    capture('lights')
    for hazard in ['beetle','eclipse','tempest','flood']:
        page.evaluate("""kind=>{
          if(kind==='flood')near(g.world.boat);
          s.time=5;s.peril={key:kind,ends:45,next:49,count:0,bolt:13.78,warned:true};
          renderNow();
        }""",hazard)
        capture(hazard)
    print('six village buildings, three animated companions, growth, settlement levels and hazards rendered')
    page.evaluate("""()=>{
      s.peril={key:'',ends:0,next:300,count:0,warned:false};s.time=0;
      near(sites.lighthouse);g.interact(sites.lighthouse);
      if(app.panel!=='harbor')throw Error('lighthouse action');
      app.close(false);g.seaOrder('board');
      const sea=s.sea;window.sea=sea;
      window.landAt=id=>{
        const q=Fog.Sea.mapOf(g).pts.find(q=>q.id===id);
        if(g.mariner()?.area!=='sea')throw Error('not aboard');
        Object.assign(sea.ship,{x:q.x-89,y:q.y+80});
        if(!g.seaOrder('act',id))throw Error('landing '+id);
        renderNow();
      };
      window.back=()=>{
        const a=g.mariner();
        Object.assign(a,{x:0,y:157});
        if(!g.seaOrder('act','exit'))throw Error('exit ');
        renderNow();
      };
      landAt('wreck');
    }""")
    capture('shipwreck')
    page.evaluate("s.time=Fog.hour*2.65;renderNow()")
    capture('rising-tide')
    page.evaluate("back();s.time=41;landAt('ice');g.challengeSea('ice');s.time+=2.2;renderNow()")
    capture('ice')
    page.evaluate("""()=>{
      back();landAt('wood');g.challengeSea('wood');s.time+=2.4;renderNow();
    }""")
    capture('forest')
    page.evaluate("""()=>{
      back();s.time=Fog.hour*9.8;sea.seals={ice:true,reef:true,wood:true};
      landAt('deep');sea.battle.turn=1;g.warnSea();
      sea.ship.x-=186;sea.ship.y+=73;s.time+=3.4;renderNow();
    }""")
    capture('deep')
    page.evaluate("sea.battle.light=s.time+1.2;renderNow()")
    capture('gold')
    page.set_viewport_size({'width':390,'height':844})
    page.evaluate("renderNow()")
    capture('deep-portrait')
    page.set_viewport_size({'width':812,'height':375})
    page.evaluate("renderNow()")
    capture('deep-landscape')
    page.evaluate("app.open('harbor')")
    capture('chart-landscape')
    page.set_viewport_size({'width':568,'height':320})
    page.evaluate("app.pages.render(true)")
    capture('chart-small')
    print('low tide, rising water, three guardians and their warnings rendered at desktop and touch sizes')
    assert not errors,errors[:5]
    browser.close()
