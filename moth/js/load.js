'use strict';
// Keep script order deterministic under file: and small HTTP preview servers.
(async () => {
  const files=[
    '../audio.js','js/core.js','js/atlas.js','js/island.js','js/path.js',
    'js/catalog.js','js/inventory.js','js/journey.js','js/actions.js','js/camp.js',
    'js/wildlife.js','js/bell.js','js/secrets.js','js/trials.js','js/frontier.js','js/starfall.js','js/maritime.js','js/village.js','js/terrain.js','js/scene.js','js/particles.js',
    'js/ink.js','js/helm.js','js/ocean.js','js/chart.js','js/hud.js','js/panels.js','js/coop.js','js/play.js'
  ];
  function script(src){
    return new Promise((resolve,reject)=>{
      const el=document.createElement('script');
      el.src=src;el.onload=resolve;el.onerror=()=>{el.remove();reject(new Error(src));};
      document.body.append(el);
    });
  }
  for(const src of files){
    try{await script(src);}
    catch{
      try{await script(src);}
      catch{document.querySelector('.intro p').textContent='文件载入失败，请刷新重试。';return;}
    }
  }
})();
