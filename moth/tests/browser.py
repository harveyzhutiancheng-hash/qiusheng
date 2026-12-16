"""Exercise the actual controls with Playwright and local Chrome. No build."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else (Path(__file__).resolve().parents[1] / "index.html").as_uri()
errors = []
# A deterministic island and controlled RAF delta. Native Playwright clicks,
# keys and touch events drive the page. No access to a regular browser profile.
CLOCK = """
const firstRandom=Math.random;
Math.random=()=>{Math.random=firstRandom;return (13957-15.99)/2000000000;};
const requestFrame=window.requestAnimationFrame.bind(window);
window.requestAnimationFrame=fn=>{
 if(fn.name==='bound loop'){window.gameFrame=fn;return 1;}
 return requestFrame(fn);
};
window.advance=(seconds=.05)=>{
 const a=Fog.play;
 for(let i=0;i<Math.ceil(seconds*20);i++)gameFrame(a.clock+50);
};
"""
MONITOR = """
window.app=Fog.play;
window.g=app.game;
window.s=g.s;
window.w=g.world;
window.view=app.scene;
window.project=(o)=>view.project(o.x,o.y-o.h*.25);
window.target=(k,n=0)=>[...w.objects,...s.structures].filter(o=>o.kind===k&&g.live(o))
 .sort((a,b)=>Fog.dist(a,s.player)-Fog.dist(b,s.player))[n];
window.blocked=()=>g.blocked(s.player.x,s.player.y);
window.current=()=>JSON.parse(localStorage.getItem('fogbell:2'));
advance();
"""


def page(browser, size=(1380, 820), touch=False):
    p = browser.new_page(viewport=dict(zip(('width', 'height'), size)), has_touch=touch, is_mobile=touch)
    p.set_default_timeout(4500)
    p.on('pageerror', lambda err: errors.append(str(err)))
    p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    p.on('requestfailed', lambda req: errors.append(req.url + ' ' + str(req.failure)))
    p.add_init_script(CLOCK)
    p.goto(URL)
    p.wait_for_function("window.READY", timeout=10000)
    p.evaluate(MONITOR)
    return p


def act(p, command, key=None):
    selector = f'button[data-act="{command}"]'
    if key is not None:
        selector += f'[data-id="{key}"]'
    el = p.locator(('#panel ' if p.evaluate("!!app.panel") else '#hud ') + selector).first
    if p.evaluate('navigator.maxTouchPoints>0'):
        el.tap()
    else:
        el.click()


def check(p, exp):
    assert p.evaluate(exp), (exp, p.evaluate("""()=>({pos:s.player,time:s.time,
        panel:app.panel,job:s.job?.kind,goal:g.goal?.id,bag:s.bag.counts,
        msg:document.querySelector('#toastStack').textContent,errors:document.querySelector('#notices').textContent})"""))


def target(p, kind, index=0, settle=3):
    pos = p.evaluate("""([k,n])=>{
      const o=target(k,n);
      if(!o)throw Error('missing '+k);
      const r=project(o);
      if(r.x<0||r.y<0||r.x>innerWidth||r.y>innerHeight)throw Error(k+' outside view');
      return r;
    }""", [kind, index])
    if p.evaluate('navigator.maxTouchPoints>0'):
        p.touchscreen.tap(pos['x'], pos['y'])
    else:
        p.mouse.click(pos['x'], pos['y'])
    p.evaluate('n=>advance(n)',settle)
    check(p, '!blocked()')


def basics(browser):
    p=page(browser)
    check(p, 's.seed===13957&&s.time===0&&!app.panel')
    p.evaluate('advance(1)')
    check(p,'s.time===0')
    p.keyboard.press('e')
    check(p, "g.qty('wood')===1&&s.nodes[1].fuel===102")
    p.keyboard.down('d')
    p.evaluate('advance(.34)')
    p.keyboard.up('d')
    check(p,'s.player.x>40&&!blocked()')
    p.keyboard.press('l')
    p.evaluate('advance(.25)')
    check(p,'s.lantern&&s.equip.lamp<52')
    p.keyboard.press('f')
    check(p,'s.flash>0&&s.pulse===6')
    p.keyboard.press('l')
    target(p,'grass')
    check(p, "g.qty('fiber')>=4")
    target(p,'drift')
    check(p, "g.qty('wood')===4")
    p.keyboard.press('c')
    check(p, "app.panel==='craft'")
    t=p.evaluate('s.time')
    p.evaluate('advance(2)')
    assert p.evaluate('s.time')==t
    act(p,'make','rope')
    check(p, "g.qty('rope')===1&&g.qty('fiber')===2")
    act(p,'tab','营地')
    act(p,'select','chest')
    act(p,'make','chest')
    check(p, "app.placing==='chest'&&!app.panel&&!app.ghost.why")
    p.keyboard.press('Enter')
    p.evaluate('advance(.1)')
    check(p,"s.structures.length===1&&s.structures[0].kind==='chest'&&g.qty('wood')===1")
    target(p,'chest')
    check(p,"app.panel==='chest'")
    act(p,'deposit','berry')
    check(p,"g.qty('berry')===2")
    act(p,'withdraw','berry')
    check(p,"g.qty('berry')===3")
    act(p,'close')
    p.keyboard.press('b')
    act(p,'select','berry')
    act(p,'use','berry')
    check(p,"g.qty('berry')===2")
    act(p,'select','dressing')
    act(p,'favorite','dressing')
    check(p,"app.hud.keys[0]==='dressing'&&current().shortcuts[0]==='dressing'")
    act(p,'tab','装备')
    act(p,'select','lamp')
    act(p,'tab','遗珍')
    act(p,'select','damselfly')
    p.locator('#panel [data-act=markSite]').click()
    check(p,"s.marker.name==='月蜓坠饰'")
    p.keyboard.press('m')
    act(p,'travel')
    p.evaluate('advance(.55)')
    check(p,'!!g.goal?.routeName&&s.player.walking')
    act(p,'stopWalk')
    check(p,'!g.route.length')
    p.keyboard.press('j')
    act(p,'select','cog')
    act(p,'mark','cove')
    check(p,"s.marker.name==='潮骨湾'")
    p.keyboard.press('Escape')
    check(p,"app.panel==='pause'&&current().marker.name==='潮骨湾'")
    before=p.evaluate("current()")
    p.reload()
    p.wait_for_function('window.READY',timeout=10000)
    p.evaluate(MONITOR)
    check(p,"app.panel==='resume'&&s.structures.length===1")
    assert p.evaluate("s.time")==before['time']
    check(p,"app.hud.keys[0]==='dressing'")
    act(p,'close')
    p.evaluate('advance(.2)')
    check(p,'!app.panel&&!blocked()')
    p.keyboard.press('v')
    check(p,'!app.prefs.audio')
    p.keyboard.press('p')
    act(p,'restart')
    act(p,'new')
    check(p,"!app.panel&&!app.game.s.started&&app.game.s.structures.length===0&&current().time===0")
    p.close()
    print('keyboard, mouse, gathering, construction, chest, map, save and restart passed',flush=True)


def forest_walk(browser):
    p=page(browser)
    # The upper branches cover this patch of ground in the starting grove.
    pos=p.evaluate('view.project(476,-64)')
    p.mouse.click(pos['x'],pos['y'])
    check(p,"g.goal && g.goal.id===undefined && !app.panel")
    p.evaluate('advance(3.4)')
    check(p,"!g.goal && !app.panel && Math.abs(s.player.x-476)<2 && Math.abs(s.player.y+64)<2")
    p.keyboard.down('s')
    for delta in [33.3,33.4,33.3,33.4,33.3,33.4]:
        p.evaluate("ms=>gameFrame(app.clock+ms)",delta)
        check(p,'s.player.walking && !blocked()')
    p.evaluate('advance(1.65)')
    p.keyboard.up('s')
    check(p,'s.player.y>200 && !blocked()')
    pos=p.evaluate("project(w.objects.find(o=>o.kind==='spruce'&&o.x===476&&o.y===157))")
    p.mouse.click(pos['x'],pos['y'])
    p.evaluate('advance(.6)')
    check(p,"app.panel==='craft' && app.pages.detail==='saw'")
    p.close()
    print('canopy taps, walking around a trunk and selecting the tree passed',flush=True)


def touch_scene(browser):
    p=page(browser,(375,812),True)
    target(p,'root')
    check(p,"g.qty('carrot')===2")
    act(p,'bag')
    act(p,'select','carrot')
    act(p,'use','carrot')
    check(p,"g.qty('carrot')===1")
    act(p,'close')
    act(p,'journal')
    act(p,'tab','指南')
    act(p,'close')
    act(p,'map')
    box=p.locator('#chart').bounding_box()
    # Copper Valley on the enlarged 940 × 638 chart
    p.touchscreen.tap(box['x']+box['width']*(.5-2470*.068/940),
                      box['y']+box['height']*(.5-850*.057/638))
    check(p,"s.marker.name==='铜叶谷'")
    act(p,'erase')
    act(p,'landmark','home')
    act(p,'travel')
    p.evaluate("advance(2.8)")
    check(p,'!app.panel&&!g.goal&&!blocked()')
    pad=p.locator('#pad').bounding_box()
    start=p.evaluate('s.player.x')
    session=p.context.new_cdp_session(p)
    pos={'x':pad['x']+pad['width']*.85,'y':pad['y']+pad['height']/2,'id':1}
    session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pos]})
    check(p,"!app.drive().sprint")
    for fraction,expected in [(.94,True),(.88,True),(.82,False),(.95,True)]:
        pos['x']=pad['x']+pad['width']*fraction
        session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[pos]})
        assert p.evaluate("!!app.drive().sprint")==expected
        assert p.evaluate("document.querySelector('#pad').classList.contains('sprinting')")==expected
    p.evaluate('advance(.4)')
    session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    p.evaluate('advance(.1)')
    assert p.evaluate("s.player.x")>start+24
    check(p,"!s.player.walking && !document.querySelector('#pad').classList.contains('sprinting')")
    act(p,'lamp')
    act(p,'pulse')
    check(p,"s.lantern&&s.pulse===6")
    act(p,'pause')
    before=p.evaluate("s.time")
    p.set_viewport_size({'width':812,'height':375})
    p.evaluate("advance(.9)")
    assert p.evaluate('s.time')==before
    act(p,'close')
    act(p,'craft')
    act(p,'tab','烹饪')
    act(p,'select','jam')
    check(p,"app.pages.detail==='jam'")
    act(p,'close')
    p.close()
    print('touch tap, joystick, item use, travel, orientation, recipe detail passed',flush=True)


def independent_modes(browser):
    p=page(browser,(1190,730))
    p.keyboard.press('e')
    p.evaluate("advance(1.35)")
    p.keyboard.press('Escape')
    before=p.evaluate('current()')
    act(p,'challenge')
    act(p,'switch')
    check(p,"app.game.hard && app.game.env.season==='寒冬' && !app.game.s.started")
    check(p,"app.game.qty('berry')===1 && app.game.s.equip.lamp===36")
    p.keyboard.press('e')
    p.evaluate('advance(.45)')
    p.keyboard.press('Escape')
    hard=p.evaluate("JSON.parse(localStorage['fogbell:winter:2'])")
    assert hard['time']>0
    assert before==p.evaluate('current()')
    p.reload()
    p.wait_for_function("window.READY",timeout=10000)
    p.evaluate(MONITOR)
    check(p,"app.panel==='resume' && g.hard && g.qty('wood')===0")
    act(p,'challenge')
    act(p,'switch')
    check(p,"app.panel==='resume' && !app.game.hard")
    assert p.evaluate('app.game.s.time')==before['time']
    act(p,'close')
    # Time alone is sufficient for a loss. No changes to HP or inventory.
    p.evaluate("()=>{let g=app.game;for(let i=0;g.active&&i<18000;i++)g.tick(1/30);advance()}")
    check(p,"app.panel==='loss'&&current().dead.length>0")
    p.keyboard.press('Escape')
    check(p,"app.panel==='loss'")
    act(p,'restart')
    act(p,'new')
    check(p,"app.game.active && !app.game.s.dead && app.game.s.time===0")
    assert hard['seed']==p.evaluate("JSON.parse(localStorage['fogbell:winter:2']).seed")
    p.close()
    print('independent saves, winter reload, loss, restart and save isolation passed',flush=True)


def restricted_storage(browser):
    p=page(browser,(375,812),True)
    p.evaluate('''()=>{
      Storage.prototype.setItem=()=>{throw new DOMException("blocked","SecurityError")};
    }''')
    act(p,'interact')
    p.evaluate('advance(.3)')
    check(p,"app.failedSave&&app.game.qty('wood')===1")
    act(p,'pause')
    act(p,'challenge')
    act(p,'switch')
    check(p,"app.game.hard&&!app.panel")
    act(p,'pause')
    act(p,'challenge')
    act(p,'switch')
    check(p,"!app.game.hard && app.panel==='resume' && app.game.qty('wood')===1")
    p.close()
    print('storage unavailable, in-memory mode switching passed',flush=True)


def voyage(browser):
    p=page(browser)
    # Travel with the live pathfinder and step only the simulation clock
    # for long walks. All dialogue, fishing, crafting and ending choices
    # still use the actual UI. No grants or teleports.
    p.evaluate("""()=>{
      window.step=(span)=>{
        for(let i=0;i<Math.ceil(span*30)&&!app.panel;i++)g.tick(1/30);
        app.render(.05);app.refresh();
      };
      window.goTo=(kind)=>{
        if(app.panel)throw new Error('unexpected panel '+app.panel);
        let o=kind==='stag'?s.animals.find(o=>o.kind==='stag'):kind==='home'?
         Fog.Island.landmarks.home:kind==='outcrop'?w.objects.filter(o=>o.kind===kind&&o.y< -1920)
         .sort((a,b)=>Fog.dist(a,w.arch)-Fog.dist(b,w.arch))[0]:target(kind);
        if(!o)throw new Error('missing target '+kind);
        g.go(o,kind==='home'?null:o);
        for(let i=0;i<2400&&g.route.length&&!app.panel;i++)g.tick(1/30);
        if(s.job?.kind==='harvest')step(s.job.left+.04);
        if(Fog.dist(o,s.player)>(o.reach||26)+1)throw Error('did not arrive at '+kind);
        if(s.dead)throw Error(s.dead);
        app.render(.05);app.refresh();
      }
    }""")

    def visit(*kinds):
        for k in kinds:
            p.evaluate("k=>goTo(k)",k)

    def make(*keys):
        p.keyboard.press('c')
        for k in keys:
            act(p,'select',k)
            act(p,'make',k)
        act(p,'close')

    def offer():
        act(p,'offer')
        check(p,'!app.panel')

    visit('grass','root','loose','drift','grass','grass','chest')
    act(p,'withdraw','rope')
    act(p,'close')
    make('rope','net','rope','rope')
    p.keyboard.press('c')
    act(p,'tab','营地')
    act(p,'select','rack')
    act(p,'make','rack')
    check(p,"app.placing==='rack'")
    point=p.evaluate('app.scene.project(app.ghost.x,app.ghost.y)')
    p.mouse.click(point['x'],point['y'])
    p.mouse.move(698,727,steps=3)
    check(p,"app.pinned && !app.ghost.why")
    act(p,'build')
    check(p,"s.structures.length===1 && !app.placing")
    visit('shoal')
    check(p,"s.job.kind==='fish'")
    p.evaluate("step(1.08)")
    p.locator('#fishBar').click()
    check(p,"g.qty('fish')===2")
    visit('rack','loose','drift','grass')
    make('saw')
    visit('pine','glowcap','stag')
    offer()
    check(p,'s.quests.chime')
    visit('loose','drift','bramble','home','fire')
    for _ in range(3):p.keyboard.press('e')
    make('hot','pick')
    p.keyboard.press('b')
    for k in ['resin','berry','berry']:
        act(p,'select',k)
        act(p,'use',k)
    act(p,'close')
    p.evaluate("step(Math.max(0,(17-g.env.hour)*Fog.hour))")
    p.keyboard.press('l')
    visit('outcrop','arch')
    if p.evaluate("g.env.hour<19"):
        act(p,'close')
        p.evaluate("step((19.1-g.env.hour)*Fog.hour)")
        visit('arch')
    offer()
    check(p,'s.quests.lens')
    visit('home')
    p.keyboard.press('l')
    p.evaluate("""()=>{
      const rack=g.node(target('rack'));
      for(let i=0;i<120&&rack.dry.some(n=>n>0);i++)step(.5);
    }""")
    visit('rack','rack')
    check(p,"g.qty('dried')===2")
    p.evaluate("""()=>{
      if(!g.env.low||g.env.hour>20){
        if(g.env.hour>15)step((24-g.env.hour+5.1)*Fog.hour);
        else if(g.env.hour<5)step((5.15-g.env.hour)*Fog.hour);
      }
    }""")
    if p.evaluate("g.env.night>.5"):p.keyboard.press('l')
    visit('boat')
    offer()
    if p.evaluate('s.lantern'):p.keyboard.press('l')
    visit('drift','grass','bramble','home','drift','grass','pine')
    p.keyboard.press('b')
    for _ in range(4):
        if p.evaluate("g.qty('berry')"):
            act(p,'select','berry')
            act(p,'use','berry')
    act(p,'select','resin')
    act(p,'use','resin')
    act(p,'close')
    visit('fire')
    for _ in range(8):
        if p.evaluate("g.qty('wood')&&g.node(w.fire).fuel<168"):
            p.keyboard.press('e')
    if not p.evaluate('s.hot'):make('hot')
    visit('bell')
    act(p,'begin')
    for _ in range(3):
        visit('fire')
        for _ in range(23):
            p.evaluate("step(1)")
            check(p,'s.ritual&&g.active')
            if p.evaluate("s.animals.some(a=>a.siphon>s.time)&&s.pulse===0&&s.equip.lamp>=12"):
                p.keyboard.press('f')
            if p.evaluate("s.ritual.ready"):break
        check(p,'s.ritual.ready')
        visit('bell')
    check(p,"s.won && !g.active && app.panel==='win'")
    act(p,'stay')
    p.evaluate('advance(.2)')
    check(p,'s.endless&&g.active&&current().endless')
    p.close()
    print('browser voyage, timed fishing, all three offerings, three rings and endless mode passed',flush=True)


with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    try:
        basics(b)
        forest_walk(b)
        touch_scene(b)
        independent_modes(b)
        restricted_storage(b)
        voyage(b)
        assert not errors,errors
    finally:
        if errors:print('Errors',errors[:5])
        b.close()
