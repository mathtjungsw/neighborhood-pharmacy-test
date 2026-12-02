import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const root='dist';
async function files(dir=''){
  const entries=await readdir(join(root,dir),{withFileTypes:true});
  const result=[];
  for(const e of entries){const name=dir?dir+'/'+e.name:e.name;
    if(e.isDirectory())result.push(...await files(name));else if(name!=='sw.js')result.push(name);}
  return result.sort();
}
const assets=await files(),hash=createHash('sha256');
for(const file of assets)hash.update(await readFile(join(root,file)));
const version=hash.digest('hex').slice(0,16);
const worker=`const prefix='dongne-pharmacy-'+new URL(self.registration.scope).pathname+'-';
const cacheName=prefix+'${version}';
const paths=${JSON.stringify(assets)}.map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(paths))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const request=new URL(e.request.url);
  if(!request.href.startsWith(self.registration.scope))return;
  const file=e.request.mode==='navigate'?new URL('index.html',self.registration.scope).href:request.href;
  if(paths.includes(file))e.respondWith(caches.open(cacheName).then(async c=>await c.match(file)||fetch(e.request)));
});`;
await writeFile(join(root,'sw.js'),worker);
console.log('Offline game files:',assets.length,'version:',version);
