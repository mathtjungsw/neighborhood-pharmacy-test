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
const runtime=await readFile(new URL('./worker-runtime.js',import.meta.url),'utf8');
const assets=await files(),hash=createHash('sha256').update(runtime);
for(const file of assets)hash.update(await readFile(join(root,file)));
const version=hash.digest('hex').slice(0,16);
const index=join(root,'index.html');
const html=(await readFile(index,'utf8')).replace('</head>','<meta name="pharmacy-release" content="'+version+'"></head>');
await writeFile(index,html);
const release={version,assets:assets.filter(path=>path!=='index.html'),html};
const worker='const release = '+JSON.stringify(release)+';\n'+runtime;
await writeFile(join(root,'sw.js'),worker);
console.log('Offline game files:',assets.length,'version:',version);
