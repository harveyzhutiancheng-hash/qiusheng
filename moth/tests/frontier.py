"""Exercise the real crafting, field guide, relay and planting menus with fixtures.
The browser runs the local game in an empty profile. Time is held for screenshots.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys

ROOT=Path(__file__).resolve().parents[1]
SHOTS=Path(sys.argv[1]) if len(sys.argv)>1 else None
if SHOTS:
    SHOTS.mkdir(exist_ok=True,parents=True)
errors=[]
def press(action, key=None):
    suffix='' if key is None else f'[data-id="{key}"]'
    p.locator(f'#panel [data-act="{action}"]'+suffix).first.click()

def snap(name):
    # The simulation loop is paused. Wait out any queued browser resize before
    # reading the canvas so a new blank backing surface cannot enter the proof.
    p.evaluate("()=>new Promise(done=>requestAnimationFrame(done))")
    p.evaluate("()=>{if(app.dirty)app.render(0)}")
    check("!app.dirty&&app.scene.w===innerWidth&&app.scene.h===innerHeight")
    if SHOTS:
        p.screenshot(path=SHOTS/(name+'.jpg'),quality=96)

def check(expr):
    assert p.evaluate(expr),(expr,errors[:4])

def bounds():
    assert p.evaluate("""()=>{let q=document.querySelector('#panel .body');
        return q.scrollWidth-q.clientWidth<7&&q.getBoundingClientRect().top>0}""")

with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    p=b.new_page(viewport={'width':1440,'height':900})
    p.set_default_timeout(4000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("""const raf=requestAnimationFrame.bind(window);
      requestAnimationFrame=fn=>fn.name==='bound loop'?(window.frame=fn,1):raf(fn);""")
    p.goto((ROOT/'index.html').as_uri())
    p.wait_for_function("window.READY",timeout=18000)
    p.add_script_tag(content=(ROOT/'tests/village.cjs').read_text())
    p.evaluate("""()=>{
      const app=window.app=Fog.play;
      window.resetIsland=()=>{
        app.start(new Fog.Journey(13957).s);window.g=app.game;window.s=g.s;
        window.near=o=>{Object.assign(s.player,g.landing(o));g.env=g.weather();g.reveal();};
        window.fund=cost=>Object.entries(cost).forEach(([k,n])=>Fog.Inventory.add(s.bag,k,n));
      };
      window.paintNow=()=>{
        app.close(false);app.hud.reset();app.resize();g.env=g.weather();
        for(let j=0;j<44;j++)app.render(.035);
        document.querySelector('#toastStack').replaceChildren();
      };
      resetIsland();window.built=village(Fog,g);paintNow();
    }""")
    snap('homestead')
    check('s.structures.length===20&&s.structures.filter(o=>o.kind==="bed").every(o=>s.nodes[o.id].crop>=140)')
    p.evaluate("""()=>{s.time=13.4*Fog.hour; g.env=g.weather();g.nightTick(g.env);paintNow();}""")
    snap('lanterns')
    p.evaluate("""()=>{app.open('map')}""")
    press('nearStar')
    check("s.marker?.name==='坠星'")
    snap('star-chart')
    p.evaluate("""()=>{const o=s.starfall.stones.find(a=>a.x===s.marker.x);near(o);s.player.x-=81;
       if(g.blocked(s.player.x,s.player.y))near(o);s.lantern=true;paintNow()}""")
    snap('meteor')
    p.evaluate("""()=>{near(built.bed);g.interact(built.bed);g.interact(built.bed);fund({shard:1,rot:2,water:1});app.pages.render();}""")
    check("app.panel==='garden'")
    bounds()
    snap('garden')
    press('garden','starfruit')
    check("s.nodes[built.bed.id].plant==='starfruit'&&s.nodes[built.bed.id].crop===0")
    for feed in ['water','rot','rot']:
        p.evaluate("g.interact(built.bed)")
        press('garden',feed)
    check('s.nodes[built.bed.id].crop===140')
    p.evaluate("g.interact(built.bed)")
    check("s.nodes[built.bed.id].crop===null&&g.qty('starfruit')>=4")
    p.evaluate("""()=>{near(built.icebox);g.interact(built.icebox)}""")
    press('deposit','starfruit')
    check('s.nodes[built.icebox.id].store.counts.starfruit===1')
    press('withdraw','starfruit')
    press('close')
    print('rendered 20 legal buildings, growing, watering, harvest, cold storage and night map passed',flush=True)
    p.evaluate("""()=>{resetIsland();app.open('health')}""")
    for i in [1,2,3,0]:
        press('look',i)
        check(f's.look==={i}')
    press('close')
    p.keyboard.press('g')
    press('select','fence')
    press('make','fence')
    check('app.placing==="fence" && !app.ghost.why')
    anchor=p.evaluate('[app.ghost.x,app.ghost.y]')
    p.keyboard.press('r')
    check('app.ghost.side')
    p.keyboard.press('r')
    assert anchor==p.evaluate('[app.ghost.x,app.ghost.y]')
    p.keyboard.press('Enter')
    check('s.structures.length===1 && g.qty("wood")===1')
    p.keyboard.press('Escape')
    print('four characters, G, double rotation, fence placement and continuous building passed',flush=True)
    p.evaluate("""()=>{
      resetIsland();fund(Fog.recipes.find(a=>a.id==='flag').cost);
      if(!g.build('flag',{x:190,y:-47}))throw Error('flag placement');
      window.flag=s.structures.at(-1);near(flag);g.interact(flag);
    }""")
    check("app.panel==='flag'")
    press('defend')
    check("!!s.siege")
    p.evaluate("""()=>{for(let j=0;j<129;j++)g.tick(.05);paintNow()}""")
    check("s.siege.wave===1&&s.animals.filter(a=>a.raider).length===2")
    snap('siege')
    print('camp defense launched from a freshly placed banner',flush=True)
    p.evaluate("resetIsland()")
    for zone in ['prairie','summit','bloom','ember']:
        p.set_viewport_size({'width':1440,'height':900})
        p.evaluate("""zone=>{const target=window.post=g.world.outposts[zone];
            window.state=s.posts[zone]; Object.assign(s.player,Fog.Island.landmarks[zone]);s.started=true;
            g.reveal();fund(Fog.posts[zone].cost);paintNow();}""",zone)
        snap(zone)
        p.evaluate("g.interact(post)")
        check("app.panel==='post'")
        press('tune','pay')
        check('!Object.keys(g.missingPost(post.zone)).length')
        p.set_viewport_size({'width':375,'height':750})
        bounds()
        snap('trial-'+zone)
        if zone=='prairie':
            for i in range(3):
                for _ in range(3):
                    if not p.evaluate(f'state.trial.wheels[{i}]'):
                        break
                    press('tune',i)
        elif zone=='summit':
            while not p.evaluate('state.lit'):
                press('trialHint')
                p.locator('#panel .hinted').click()
        elif zone=='bloom':
            seq=p.evaluate("Array.from(new Set(state.trial.tiles)).flatMap(k=>[state.trial.tiles.indexOf(k),state.trial.tiles.lastIndexOf(k)])")
            for i in seq:
                press('tune',i)
        else:
            for i in [0,2,5,2,0,2]:
                press('tune',i)
        check('state.lit')
        bounds()
        press('tune','gift')
        check('state.claimed===g.env.day')
        press('fly','home')
        check("!app.panel&&g.port()==='home'")
        print(zone,'station repaired, calibrated and used for return flight',flush=True)
    p.set_viewport_size({'width':1366,'height':768})
    p.evaluate("""()=>{paintNow();app.open('journal');app.act('tab','远征')}""")
    bounds()
    snap('voyage')
    p.evaluate("""()=>{app.open('map')}""")
    snap('routes')
    assert not errors,errors[:5]
    b.close()
    print('frontier browser checks passed')
