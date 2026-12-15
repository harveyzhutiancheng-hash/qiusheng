"""Four separate browser profiles, live WebSockets, native clicks, taps and keys.
Usage: python moth/tests/party.py [http://127.0.0.1:8786/qiusheng/moth/] [screenshot_folder]
No save, inventory, game clock or WebSocket is mocked.
"""
import sys
from pathlib import Path
from time import monotonic
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8786/qiusheng/moth/'
shots = Path(sys.argv[2]) if len(sys.argv) > 2 else None
if shots:
    shots.mkdir(parents=True, exist_ok=True)
errors = []
start = monotonic()
def stage(msg):
    print(f'{monotonic()-start:6.1f}s {msg}', flush=True)

def verify(p, test, timeout=9000):
    try:
        p.wait_for_function('()=>!!(' + test + ')', timeout=timeout)
    except Exception as e:
        status = p.evaluate("""()=>{const a=Fog.play,g=a.game,n=a.net;
          return {panel:a.panel,connected:n.connected,people:n.people.length,server:n.error,
          hp:g.s.hp,t:g.s.time,goal:g.goal,player:g.s.player,bag:g.s.bag.counts,
          count:g.s.structures.length,job:g.s.job,placing:a.placing,ghost:a.ghost,notices:document.querySelector('#notices').textContent}}""")
        if shots:
            p.screenshot(path=shots/'failed.jpg',quality=90)
        raise AssertionError((test, status, errors[:3])) from e

def spawn(browser, number, url):
    touch = number in [2, 3]
    size = [(1440,900),(1120,740),(390,844),(812,375),(760,690)][number]
    p = browser.new_page(viewport=dict(zip(('width','height'),size)),is_mobile=touch,has_touch=touch)
    p.set_default_timeout(8500)
    p.on('pageerror', lambda e: errors.append((number, str(e))))
    p.on('console', lambda e: errors.append((number,e.text)) if e.type=='error' else None)
    p.goto(url, timeout=240000,wait_until='domcontentloaded')
    p.wait_for_function("window.READY",timeout=300000)
    stage('client '+str(number+1)+' ready')
    return p

def interact(p, selector):
    btn = p.locator(selector).first
    if p.evaluate('navigator.maxTouchPoints>0'):
        btn.tap()
    else:
        btn.click()

def panel(p, action, key=None):
    suffix = '' if key is None else f'[data-id="{key}"]'
    interact(p, f'#panel button[data-act="{action}"]'+suffix)

def close_panel(p):
    if p.evaluate("!!Fog.play.panel"):
        interact(p,'#panel .exit')
        verify(p,'!Fog.play.panel')

def snap(p, name):
    if shots:
        p.screenshot(path=shots/(name+'.jpg'),quality=95)

def qty(p):
    return p.evaluate("Fog.play.game.qty('wood')")

def test(browser):
    a=spawn(browser,0,URL)
    single=a.evaluate("Fog.play.game.s.seed")
    interact(a,'#crew')
    a.fill('#nickname','阿棠')
    panel(a,'createTeam')
    verify(a,"Fog.play.net.connected && !!document.querySelector('.invite')")
    link=a.evaluate('Fog.play.net.link')
    code=a.evaluate('Fog.play.net.code')
    assert link.endswith('#team='+code) and len(code)==6
    seed=a.evaluate('Fog.play.game.s.seed')
    players=[a]
    for i in range(1,5):
        p=spawn(browser,i,URL if i==1 else link)
        if i==1:
            interact(p,'#crew')
            p.fill('#codeInput',code.lower())
        else:
            assert p.input_value('#codeInput')==code
        p.fill('#nickname',['','青禾','小满','阿砚','访客'][i])
        panel(p,'joinTeam')
        if i==4:
            verify(p, "Fog.play.net.error.includes('四个位置') && !Fog.play.net.active")
            p.close()
            continue
        verify(p,f"Fog.play.net.connected && Fog.play.net.seat==={i} && Fog.play.game.s.seed==={seed}")
        players.append(p)
    for p in players:
        verify(p,"Fog.play.net.people.filter(a=>a.online).length===4 && document.querySelector('#crewLabel').textContent==='4/4'")
    stage('four connected, two touch layouts, link and code entry, fifth rejected')
    b,c,d=players[1:]
    assert a.locator('.teammate').count()==4
    close_panel(a)
    a.wait_for_timeout(2850)
    for p in players:
        verify(p,"Fog.play.net.people.map(q=>q.look).join(',')==='0,1,2,3'")
        verify(p,"Fog.play.scene.nameplates.length===4")
        assert p.evaluate("""()=>{
          const scene=Fog.play.scene, tags=scene.nameplates;
          const clash=(a,b)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t;
          return tags.every(a=>a.tag===(a.seat+1)+' · '+['阿棠','青禾','小满','阿砚'][a.seat]
            &&tags.every(b=>!clash(a.rect,b.body)&&(a===b||!clash(a.rect,b.rect)))
            &&scene.reserved.every(b=>!clash(a.rect,b)));
        }"""),'incorrect player, portrait or HUD overlap'
    stage('all four illustrated characters and correctly anchored labels confirmed on each device')
    snap(a,'party')
    snap(c,'touch')
    snap(d,'landscape')
    # Pass one item, retaining four separate inventories.
    interact(a,'#cargo [data-act="bag"]')
    panel(a,'select','wood')
    panel(a,'give','1')
    verify(a,"Fog.play.game.qty('wood')===1")
    verify(b,"Fog.play.game.qty('wood')===3")
    close_panel(a)
    assert sum(qty(p) for p in players)==8
    stage('server-authoritative teammate transfer')
    # Two live players click the same branch pile just south of the fire.
    for p in (a,b):
        pt=p.evaluate("""()=>{const a=Fog.play,o=a.game.world.objects.find(o=>o.kind==='drift'&&o.x===-31);
          return a.scene.project(o.x,o.y-o.h*.27)}""")
        p.mouse.click(pt['x'],pt['y'])
    for p in players:
        verify(p,"!Fog.play.game.live(Fog.play.game.world.objects.find(o=>o.kind==='drift'&&o.x===-31))")
    assert sum(qty(p) for p in players)==11
    stage('one harvest across two clicks, depletion replicated')
    # Use the actual G / build menu and the default legal grid placement.
    interact(b,'#crewDock [data-id="floor"]')
    panel(b,'make','floor')
    verify(b,"Fog.play.placing==='floor'&&!Fog.play.ghost.why")
    interact(b,'#buildBar [data-act="build"]')
    for p in players:
        verify(p,"Fog.play.game.s.structures.length===1 && Fog.play.game.s.structures[0].owner===1")
    assert sum(qty(p) for p in players)==10
    if b.evaluate("!!Fog.play.placing"):
        interact(b,'#buildBar [data-act="cancelBuild"]')
    before=qty(b)
    assert len(set(p.evaluate('JSON.stringify(Fog.play.game.s.structures)') for p in players))==1
    stage('shared floor, coordinates, cost and builder replicated')
    interact(d,'#crew')
    panel(d,'signal','6')
    verify(a,"Fog.play.net.signal?.seat===3&&Fog.play.net.signal?.msg==='准备守营'")
    interact(c,'#torch')
    verify(a,"Fog.play.net.people[2].lantern")
    x=b.evaluate('Fog.play.game.s.player.x')
    b.keyboard.down('a')
    verify(a,f"Fog.play.net.people[1].player.x < {x-28}")
    b.keyboard.up('a')
    verify(a,"!Fog.play.net.people[1].player.walking")
    stage('mobile signal, lantern, motion and stop replicated')
    for p in players:
        interact(p,'#crew')
    verify(a,'Fog.play.net.people.every(a=>a.menu)')
    a.wait_for_timeout(250)
    t=a.evaluate('Fog.play.game.s.time')
    a.wait_for_timeout(420)
    assert a.evaluate('Fog.play.game.s.time')==t
    close_panel(d)
    verify(a,f"Fog.play.game.s.time>{t}+.2")
    stage('all menus pause, one player resumes')
    # Refresh and reconnect with original seat and personal inventory.
    b.reload(wait_until='domcontentloaded',timeout=240000)
    b.wait_for_function("window.READY",timeout=300000)
    verify(b,"Fog.play.net.connected && Fog.play.net.seat===1 && Fog.play.game.s.structures.length===1")
    assert qty(b)==before
    b.evaluate("Fog.play.net.ws.close(4000,'test')")
    verify(b,"!Fog.play.net.connected")
    verify(b,"Fog.play.net.connected&&Fog.play.net.seat===1&&Fog.play.game.s.structures.length===1",18000)
    assert qty(b)==before
    stage('refresh and forced WebSocket disconnect restored the same member')
    panel(a,'teamMenu')
    panel(a,'leaveTeam')
    verify(a,f"!Fog.play.net.active&&Fog.play.game.s.seed==={single}&&!Fog.play.game.s.structures.length")
    assert qty(a)==2
    verify(b,'!Fog.play.net.people[0].online && Fog.play.net.people.filter(p=>p.online).length===3')
    interact(a,'#crew')
    panel(a,'returnTeam')
    verify(a,f"Fog.play.net.connected&&Fog.play.net.seat===0&&Fog.play.game.s.seed==={seed}&&Fog.play.game.s.structures.length===1")
    stage('solo untouched, leave and return to room passed')
    # A new browser has the link and name but no access to the previous profile.
    # The earlier owner moved and paid for a floor, so the recovered character
    # must match more than just the name.
    previous=b.evaluate("""()=>{
      const s=Fog.play.net.auth;
      return [s.player.x,s.player.y,s.look,s.bag.counts.wood,s.stats.built];
    }""")
    assert previous[2]==1 and previous[3]==before and previous[4]==1
    def claim():
        fresh=spawn(browser,4,link)
        assert not fresh.evaluate("Fog.play.net.recent")
        fresh.fill('#nickname','青禾')
        panel(fresh,'chooseLook','3')
        panel(fresh,'joinTeam')
        verify(fresh,f"Fog.play.net.connected&&Fog.play.net.seat===1&&Fog.play.game.s.seed==={seed}")
        verify(fresh,"Fog.play.net.people.length===4&&Fog.play.game.s.structures[0]?.owner===1")
        assert fresh.evaluate("""()=>{
          const s=Fog.play.net.auth;
          return [s.player.x,s.player.y,s.look,s.bag.counts.wood,s.stats.built];
        }""")==previous
        return fresh
    other=claim()
    verify(b,"!Fog.play.net.connected&&Fog.play.net.blocked")
    verify(other,"Fog.play.net.people.filter(a=>a.online).length===4")
    b.reload(wait_until='domcontentloaded',timeout=240000)
    b.wait_for_function("window.READY",timeout=300000)
    verify(b,"!Fog.play.net.active&&Fog.play.net.error.includes('归队凭证')")
    verify(other,"Fog.play.net.connected&&Fog.play.net.seat===1")
    stage('same name took over a full room, exact player state restored, stale reconnect safely refused')
    for p in [*players,other]:
        p.close()
    again=claim()
    verify(again,"Fog.play.net.people.filter(a=>a.online).length===1")
    stage('after everyone disconnected a clean browser recovered the same character and world')
    again.close()
    assert not errors, errors[:6]
    stage('party browser tests passed')

if __name__=='__main__':
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(channel='chrome',headless=True)
        try:
            test(browser)
        finally:
            browser.close()
