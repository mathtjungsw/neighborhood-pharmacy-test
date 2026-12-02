import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {CITIES} from '../src/engine.js';

const url=process.argv[2]||'http://127.0.0.1:4377/?emulator';
const sizes=[[360,640],[390,844],[844,390],[1280,800],[320,568]];
const browser=await chromium.launch({channel:'chrome',args:['--disable-webgl']});
try{
  for(const [index,city] of Object.keys(CITIES).entries()){
    const [width,height]=sizes[index];
    const context=await browser.newContext({viewport:{width,height},hasTouch:true,serviceWorkers:'block'});
    const page=await context.newPage(),calls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://api.open-meteo.com/**',async route=>{
      calls.push(new URL(route.request().url()).searchParams);
      await route.fulfill({json:{current:{weather_code:0,temperature_2m:13},daily:{precipitation_probability_max:[0,20]}}});
    });
    await page.goto(url,{waitUntil:'domcontentloaded'});
    const choices=page.getByRole('group',{name:'개점 지역'}).getByRole('radio');
    await choices.first().waitFor();
    assert.deepEqual(await choices.evaluateAll(inputs=>inputs.map(i=>i.value)),Object.keys(CITIES));
    await page.getByRole('radio',{name:city,exact:true}).check();
    await page.getByPlaceholder('우리동네약국').fill(city+'점검약국');
    const open=page.getByRole('button',{name:'약국 개점하기'});
    const bounds=await open.boundingBox();
    assert.ok(bounds.y>=0&&bounds.y+bounds.height<=height+1);
    await open.tap();await page.getByRole('heading',{name:city+'점검약국'}).waitFor();
    await page.locator('#weather').filter({hasText:'13°'}).waitFor();
    assert.ok(calls.some(p=>p.get('latitude')===String(CITIES[city][0])&&p.get('longitude')===String(CITIES[city][1])));
    const stage=await page.locator('#scene').boundingBox();
    assert.deepEqual(stage,{x:0,y:0,width,height});
    assert.ok(await page.locator('#desk').isHidden());
    for(const key of ['counter','shelf','order','ledger','guide']){
      const tab=page.locator('[data-act="tab:'+key+'"]');
      await tab.tap();await page.locator('#desk').waitFor();
      assert.equal(await tab.getAttribute('aria-expanded'),'true');
      const nav=await page.locator('#dock').boundingBox(),desk=await page.locator('#desk').boundingBox();
      assert.ok(nav.y+nav.height<=height+1&&desk.y+desk.height<=nav.y+1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.getByRole('button',{name:'메뉴 닫기'}).tap();await page.locator('#desk').waitFor({state:'hidden'});
    await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:city+'점검약국'}).waitFor();
    assert.match(await page.locator('#district').innerText(),new RegExp(city));
    assert.deepEqual(errors,[]);await context.close();
    console.log(city,width+'×'+height,'opening, weather, dock and resume passed');
  }
}finally{await browser.close();}
