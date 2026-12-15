"""Exercise the expedition with real input and an isolated local server.
Usage: python moth/tests/voyage.py http://127.0.0.1:8786/qiusheng/moth/ [shots]
Use a temporary FOG_WORLDS. The two test rooms follow the normal expiry rules.
"""
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from party import (URL, errors, stage, verify, spawn, interact, panel, close_panel, snap)


def world_click(p, expr):
    pt=p.evaluate("""()=>{const a=Fog.play, g=a.game, o="""+expr+""";
      return a.scene.project(o.x,o.y-o.h*.27)}""")
    p.mouse.click(pt['x'],pt['y'])


def harbor(p):
    if p.evaluate("Fog.play.panel!=='harbor'"):
        close_panel(p)
        interact(p,'#embark')
    verify(p,"Fog.play.panel==='harbor' && document.querySelector('#seachart').width>600")


def sail(p, cmd):
    panel(p,'seaOrder',cmd)


def route(p, dest):
    harbor(p)
    panel(p,'seaPick',dest)
    sail(p,'route.'+dest)
    verify(p,"!Fog.play.panel")
    verify(p,"Fog.play.game.closestPort()?.id==='"+dest+"' && !Fog.play.game.s.sea.ship.goal",24000)


def sea_click(p, key):
    verify(p,"Fog.play.scene.seaFrame?.hit.some(o=>o.id==='"+key+"')")
    pt=p.evaluate("""id=>{const f=Fog.play.scene.seaFrame, o=f.hit.find(v=>v.id===id);
      return {x:(o.x-f.x)*f.k,y:(o.y-f.y)*f.k}}""",key)
    if p.evaluate("navigator.maxTouchPoints>0"):
        p.touchscreen.tap(pt['x'],pt['y'])
    else:
        p.mouse.click(pt['x'],pt['y'])


def evade(p, area, turn):
    # Read the telegraph, then use only mouse/keyboard to reach safety.
    if area=='wood':
        right=turn%2==0
        key='d' if right else 'a'
        p.keyboard.down(key)
        verify(p,"Fog.play.game.mariner().x"+(">166" if right else "<-166"))
        p.keyboard.up(key)
    elif area=='ice':
        hit=p.evaluate("""()=>{
          const app=Fog.play,b=app.game.s.sea.battle,f=app.scene.seaFrame;
          const q=b.marks[0];
          return {x:(q.x-f.x)*f.k,y:(q.y-f.y)*f.k};
        }""")
        p.mouse.click(hit['x'],hit['y'])
        verify(p,"Fog.dist(Fog.play.game.mariner(),Fog.play.game.s.sea.battle.marks[0])<100")
    else:
        # Auto-sailing stops at the near edge of the port. This can be on
        # either side of the trench depending on the archipelago seed.
        up=p.evaluate("Fog.play.game.s.sea.battle.marks[0].y>=Fog.Sea.mapOf(Fog.play.game).pts[5].y")
        key='w' if up else 's'
        p.keyboard.down(key)
        verify(p,"Fog.play.game.s.sea.ship.y-Fog.Sea.mapOf(Fog.play.game).pts[5].y"+("<-170" if up else ">170"))
        p.keyboard.up(key)


def counter(p,area,n,partner=None):
    for i in range(n):
        verify(p,"Fog.play.game.s.sea.battle?.turn==="+str(i))
        evade(p,area,i)
        verify(p,"Fog.play.game.s.sea.battle.light>Fog.play.game.s.time",13500)
        if i==0:
            snap(p,'glow-'+area)
        if partner is not None and i%2==1:
            verify(partner,"Fog.play.game.s.sea.battle.light>Fog.play.game.s.time")
            interact(partner,'#sweep')
        else:
            p.keyboard.press('f')
        verify(p,"(Fog.play.game.s.sea.battle?.hp??0)==="+str(n-i-1))


def solo(browser):
    p=spawn(browser,0,URL)
    p.keyboard.press('n')
    harbor(p)
    snap(p,'dock')
    panel(p,'village')
    snap(p,'village')
    panel(p,'pasture')
    snap(p,'pasture')
    close_panel(p)
    world_click(p,"g.world.objects.find(o=>o.kind==='drift'&&o.x===-31)")
    verify(p,"Fog.play.game.qty('wood')===5")
    world_click(p,"g.world.chest")
    verify(p,"Fog.play.panel==='chest'")
    panel(p,'withdraw','rope')
    verify(p,"Fog.play.game.qty('rope')===1")
    harbor(p)
    for i,work in enumerate(['dock','hull','sloop']):
        sail(p,'work.'+work)
        verify(p,"Fog.play.game.s.sea.stage==="+str(i+1))
    snap(p,'chart')
    sail(p,'board')
    verify(p,"Fog.play.scene.seaFrame?.area==='sea'")
    snap(p,'launch')
    route(p,'reef')
    p.keyboard.press('e')
    verify(p,"Fog.play.scene.seaFrame?.area==='reef'")
    snap(p,'reef')
    sea_click(p,'reef0')
    verify(p,"Fog.play.game.s.sea.loot.reef0")
    sea_click(p,'reef2')
    verify(p,"Fog.play.game.s.sea.seals.reef")
    p.keyboard.press('k')
    verify(p,"Fog.play.panel==='talents'")
    snap(p,'skills')
    panel(p,'trait','1')
    verify(p,"Fog.play.game.s.skills[0].path===1")
    panel(p,'talent')
    verify(p,"!Fog.play.panel && Fog.play.game.s.skillAt>Fog.play.game.s.time")
    p.reload(wait_until='domcontentloaded')
    p.wait_for_function("window.READY",timeout=90000)
    verify(p,"Fog.play.panel==='resume' && Fog.play.game.mariner()?.area==='reef'")
    close_panel(p)
    sea_click(p,'exit')
    verify(p,"Fog.play.game.mariner()?.area==='sea'")
    route(p,'wood')
    interact(p,'#touchAction')
    verify(p,"Fog.play.scene.seaFrame?.area==='wood'")
    sea_click(p,'wood2')
    verify(p,"Fog.play.game.s.sea.battle?.id==='wood'")
    snap(p,'treant')
    counter(p,'wood',3)
    sea_click(p,'exit')
    verify(p,"Fog.play.game.mariner()?.area==='sea'")
    route(p,'ice')
    p.keyboard.press('e')
    verify(p,"Fog.play.scene.seaFrame?.area==='ice'")
    sea_click(p,'ice2')
    verify(p,"Fog.play.game.s.sea.battle?.id==='ice'")
    counter(p,'ice',3)
    sea_click(p,'exit')
    verify(p,"Fog.play.game.mariner()?.area==='sea'")
    verify(p,"Fog.Sea.countSeals(Fog.play.game.s.sea)===3")
    route(p,'deep')
    p.keyboard.press('e')
    verify(p,"Fog.play.game.s.sea.battle?.id==='deep'")
    counter(p,'deep',5)
    verify(p,"Fog.play.game.s.sea.done&&Fog.play.game.s.sea.cargo.abyss===1")
    route(p,'port')
    p.keyboard.press('e')
    verify(p,"Fog.play.panel==='landfall' && !Fog.play.game.mariner()")
    verify(p,"Fog.play.game.s.nodes[Fog.play.game.world.chest.id].store.counts.pearl===7&&Fog.play.game.s.nodes[Fog.play.game.world.chest.id].store.counts.abyss===1")
    snap(p,'home')
    close_panel(p)
    verify(p,"!document.querySelector('#island').classList.contains('sailing') && !document.querySelector('#badges').hidden")
    assert not errors, errors[:3]
    stage('solo: harvest, shipyard, travel, touch, talents, reload at sea, defeat all three guardians, unload')
    p.close()


def team_voyage(browser):
    a=spawn(browser,0,URL)
    interact(a,'#crew')
    a.fill('#nickname','阿棠')
    panel(a,'createTeam')
    verify(a,"Fog.play.net.connected && !!document.querySelector('.invite')")
    link=a.evaluate('Fog.play.net.link')
    seed=a.evaluate('Fog.play.game.s.seed')
    team=[a]
    for number, nick in enumerate(['青禾','小满','阿砚'],1):
        p=spawn(browser,number,link)
        p.fill('#nickname',nick)
        panel(p,'joinTeam')
        verify(p,"Fog.play.net.connected&&!!Fog.play.net.code")
        team.append(p)
    b,c,d=team[1:]
    for p in team:
        verify(p,"Fog.play.net.people.filter(v=>v.online).length===4")
    harbor(a)
    sail(a,'work.dock')
    verify(b,"Fog.play.game.s.sea.stage===1")
    harbor(b)
    sail(b,'work.hull')
    verify(a,"Fog.play.game.s.sea.stage===2")
    close_panel(a)
    world_click(a,'g.world.chest')
    verify(a,"Fog.play.panel==='chest'")
    panel(a,'withdraw','rope')
    verify(a,"Fog.play.game.qty('rope')===1")
    harbor(a)
    sail(a,'work.sloop')
    for p in team:
        verify(p,"Fog.play.game.s.sea.stage===3")
        harbor(p)
        p.wait_for_timeout(275)
        if p==c:
            snap(p,'mobile-chart')
        if p==d:
            snap(p,'landscape-chart')
        sail(p,'board')
        verify(p,"Fog.play.game.mariner()?.area==='sea' && !Fog.play.panel")
    verify(a,"Object.keys(Fog.play.game.s.sea.crew).length===4")
    stage('expedition: four independent clients on one ship, materials shared across players')
    a.wait_for_timeout(3500)
    snap(a,'sailing')
    snap(c,'mobile-sailing')
    snap(d,'landscape-sailing')
    interact(c,'#sweep')
    verify(a,"Fog.play.game.s.sea.ship.boost>Fog.play.game.s.time")
    route(a,'reef')
    for p in team:
        verify(p,"Fog.play.game.closestPort()?.id==='reef'")
        interact(p,'#touchAction')
        verify(p,"Fog.play.scene.seaFrame?.area==='reef'")
    verify(a,"Object.values(Fog.play.game.s.sea.crew).every(x=>x.area==='reef')")
    for p in team:
        verify(p,"Fog.play.scene.nameplates.length===4")
        assert p.evaluate("""()=>{
          const scene=Fog.play.scene,tags=scene.nameplates;
          const hit=(a,b)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t;
          return tags.every(t=>tags.every(b=>!hit(t.rect,b.body)&&(t===b||!hit(t.rect,b.rect)))&&
              scene.reserved.every(b=>!hit(t.rect,b)));
        }"""),'name overlaps a portrait or control after landing'
    a.wait_for_timeout(2500)
    snap(a,'party-reef')
    snap(c,'mobile-reef')
    snap(d,'landscape-reef')
    sea_click(c,'reef0')
    verify(b,"Fog.play.game.s.sea.loot.reef0")
    sea_click(d,'reef2')
    for p in team:
        verify(p,"Fog.play.game.s.sea.seals.reef && Fog.play.game.s.sea.cargo.pearl===1")
        sea_click(p,'exit')
        verify(p,"Fog.play.game.mariner()?.area==='sea'")
    stage('two touch devices collected a shared seal, all players returned to the ship')
    a.close()
    verify(b,"Fog.play.game.s.sea.ship.helm===1 && !Fog.play.net.people[0].online")
    harbor(c)
    sail(c,'helm')
    verify(d,"Fog.play.game.s.sea.ship.helm===2")
    stage('automatic handover on disconnect and explicit handover to another crew member')
    interact(b,'#crew')
    with TemporaryDirectory() as tmp:
        save=Path(tmp)/'sailing.fogbell'
        with b.expect_download() as download:
            panel(b,'archive')
        download.value.save_as(save)
        data=save.read_bytes()
        assert data.startswith(b'FOGBELL1.') and len(data)>1024
        broken=Path(tmp)/'broken.fogbell'
        broken.write_bytes(data[:-1]+(b'a' if data[-1:]!=b'a' else b'b'))
        fresh=spawn(browser,4,URL)
        interact(fresh,'#crew')
        for file in [broken,save]:
            with fresh.expect_file_chooser() as picker:
                panel(fresh,'restoreRoom')
            picker.value.set_files(file)
            if file==broken:
                verify(fresh,"!Fog.play.net.active&&!Fog.play.net.busy&&Fog.play.net.error.includes('校验存档')")
        verify(fresh,"Fog.play.net.connected&&Fog.play.net.seat===1&&Fog.play.net.people.length===4")
        verify(fresh,"Fog.play.game.s.seed==="+str(seed)+"&&Fog.play.game.s.sea.seals.reef&&Fog.play.game.s.sea.cargo.pearl===1")
        assert fresh.evaluate("Fog.play.net.link")!=link
    restored=spawn(browser,0,fresh.evaluate('Fog.play.net.link'))
    restored.fill('#nickname','阿棠')
    panel(restored,'joinTeam')
    verify(restored,"Fog.play.net.connected&&Fog.play.net.seat===0&&Fog.play.game.mariner()?.area==='sea'&&Fog.play.game.qty('wood')===0")
    stage('signed download, corrupted file rejected, fresh room, two clean browsers rejoined at sea')
    close_panel(fresh)
    verify(restored,"[0,1].includes(Fog.play.game.s.sea.ship.helm)")
    if restored.evaluate("Fog.play.game.s.sea.ship.helm!==0"):
        harbor(restored)
        sail(restored,'helm')
    verify(restored,"Fog.play.game.s.sea.ship.helm===0")
    route(restored,'wood')
    for player in [restored,fresh]:
        verify(player,"Fog.play.game.closestPort()?.id==='wood'")
        interact(player,'#touchAction')
        verify(player,"Fog.play.scene.seaFrame?.area==='wood'")
    sea_click(restored,'wood2')
    verify(fresh,"Fog.play.game.s.sea.battle?.id==='wood'")
    counter(restored,'wood',3,fresh)
    verify(fresh,"Fog.play.game.s.sea.seals.wood&&Fog.play.game.s.sea.cargo.sap===2")
    verify(c,"!Fog.play.game.s.sea.seals.wood")
    stage('restored teammates alternated boss counters without changing the original room')
    fresh.close()
    restored.close()
    close_panel(b)
    route(c,'port')
    interact(c,'#touchAction')
    for p in (b,c,d):
        verify(p,"Fog.play.panel==='landfall' && !Fog.play.game.mariner()")
        verify(p,"Fog.play.game.s.nodes[Fog.play.game.world.chest.id].store.counts.pearl===1")
        p.close()
    assert not errors,errors[:5]
    stage('original party returned to port; shared cargo was credited once')


if __name__=='__main__':
    assert urlsplit(URL).hostname in ['127.0.0.1','localhost']
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True)
        try:
            if 'party-only' not in sys.argv:
                solo(browser)
            if 'solo-only' not in sys.argv:
                team_voyage(browser)
        finally:
            if errors:
                print('browser errors',errors[:5])
            browser.close()
