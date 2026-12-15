'use strict';
const fs=require('node:fs');
const path=require('node:path');
const esbuild=require('esbuild');

const root=path.resolve(__dirname,'..');
const dist=path.join(root,'dist');
const publicDir=path.join(dist,'public');
const from=(...parts)=>path.join(root,...parts);

fs.rmSync(dist,{recursive:true,force:true});
fs.mkdirSync(publicDir,{recursive:true});

for(const file of ['index.html','audio.js']){
  fs.copyFileSync(from(file),path.join(publicDir,file));
}
fs.mkdirSync(path.join(publicDir,'moth'),{recursive:true});
for(const file of ['index.html','style.css','journal.css','frontier.css']){
  fs.copyFileSync(from('moth',file),path.join(publicDir,'moth',file));
}
fs.cpSync(from('moth','js'),path.join(publicDir,'moth','js'),{recursive:true});
fs.cpSync(from('deploy','webp'),path.join(publicDir,'deploy','webp'),{recursive:true});

esbuild.buildSync({
  entryPoints:[from('team','server.cjs')],
  outfile:path.join(dist,'boot.js'),
  bundle:true,
  platform:'node',
  format:'cjs',
  target:'node20',
  external:['bufferutil','utf-8-validate'],
  logLevel:'info'
});
