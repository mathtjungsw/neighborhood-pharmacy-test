import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join, extname, resolve} from 'node:path';
import {chromium} from '@playwright/test';

// Serve consecutive real builds at one origin so Chrome retains the installed worker and saves.
const [oldBuild, newBuild='dist', mode='update']=process.argv.slice(2);
if(!oldBuild)throw Error('Pass the dist directory of the three-city release as the first argument.');
let build=resolve(oldBuild);
const scope='/neighborhood-pharmacy-test/';
const types={'.js':'application/javascript','.html':'text/html','.css':'text/css','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.glb':'model/gltf-binary'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=path.slice(scope.length)||'index.html';
  if(!path.startsWith(scope)||file.includes('..')){res.writeHead(404).end();return;}
  try{
    const body=await readFile(join(build,file));
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'public, max-age=600'}).end(body);
  }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const site='http://127.0.0.1:'+server.address().port+scope;
try{
  for(const existingShop of mode==='stuck'?[false]:[false,true]){
    build=resolve(oldBuild);
    const ctx=await chromium.launchPersistentContext('',{channel:'chrome',args:['--disable-webgl','--disable-os-integration-for-testing']});
    const tab=ctx.pages()[0],cdp=await ctx.newCDPSession(tab);
    let installed=false;
    try{
      await tab.goto(site);
      await tab.waitForFunction(()=>!!navigator.serviceWorker.controller);
      const old=tab.locator('[data-act^="city:"]');
      assert.deepEqual(await old.allTextContents(),['서울','부산','제주']);
      if(existingShop){
        await tab.getByPlaceholder('우리동네약국').fill('이전버전 제주약국');
        await old.filter({hasText:'제주'}).click();
        await tab.getByRole('button',{name:'약국 개점하기'}).click();
        await tab.getByRole('heading',{name:'이전버전 제주약국'}).waitFor();
      }
      await cdp.send('PWA.install',{manifestId:site,installUrlOrBundleUrl:site});
      installed=true;
      await cdp.send('PWA.changeAppUserSettings',{manifestId:site,displayMode:'standalone'});
      const opened=ctx.waitForEvent('page');
      await cdp.send('PWA.launch',{manifestId:site});
      const app=await opened;
      await app.waitForFunction(()=>!!navigator.serviceWorker.controller && matchMedia('(display-mode: standalone)').matches);
      build=resolve(newBuild);
      await tab.reload({waitUntil:'domcontentloaded'});
      if(mode==='stuck'){
        await tab.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
        await tab.waitForFunction(async()=>!!(await navigator.serviceWorker.ready).waiting);
        assert.deepEqual(await old.allTextContents(),['서울','부산','제주']);
        assert.deepEqual(await app.locator('[data-act^="city:"]').allTextContents(),['서울','부산','제주']);
        console.log('Reproduced three old cities after reload with newer release waiting.');
        continue;
      }
      for(const page of [tab,app]){
        await page.waitForSelector('#dock',{state:'attached'});
        if(existingShop){
          await page.getByRole('heading',{name:'이전버전 제주약국'}).waitFor();
          assert.match(await page.locator('#district').innerText(),/제주/);
        }else{
          const regions=page.getByRole('group',{name:'개점 지역'}).getByRole('radio');
          await regions.first().waitFor();
          assert.deepEqual(await regions.evaluateAll(items=>items.map(i=>i.value)),['서울','거제','양산','통영','창원']);
        }
      }
      const shopName=existingShop?'이전버전 제주약국':'업데이트 거제약국';
      if(!existingShop){
        await app.getByPlaceholder('우리동네약국').fill(shopName);
        await app.getByRole('radio',{name:'거제',exact:true}).check();
        await app.getByRole('button',{name:'약국 개점하기'}).click();
        await app.getByRole('heading',{name:shopName}).waitFor();
      }
      await ctx.setOffline(true);
      await app.reload({waitUntil:'domcontentloaded'});
      await app.getByRole('heading',{name:shopName}).waitFor();
      console.log('Upgraded open tab and installed app; resumed offline:',shopName);
    }finally{
      try{if(installed)await cdp.send('PWA.uninstall',{manifestId:site});}
      finally{await ctx.close();}
    }
  }
}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
