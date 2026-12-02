import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const origin=process.env.PHARMACY_DEV_URL||'http://127.0.0.1:4377';
if(new URL(origin).hostname!=='127.0.0.1')throw Error('에뮬레이터 주소를 사용하세요.');
const browser=await chromium.launch({channel:process.env.PHARMACY_BROWSER||'chrome',args:['--disable-webgl']});
const email='pharmacy-'+Date.now()+'@example.test';
const shopName='저장검증'+Date.now();
async function loginGoogle(page,context,create){
  await context.route('https://unpkg.com/material-components-web*/**',route=>route.abort());
  const popup=context.waitForEvent('page');
  await page.getByRole('button',{name:'Google 로그인',exact:true}).click();
  const w=await popup;
  await w.waitForLoadState('domcontentloaded');
  if(create){
    await w.getByRole('button',{name:/Add new account/}).click();
    await w.getByRole('button',{name:/Auto-generate user information/}).click();
    await w.locator('input[type=email],input[name=email],#email-input').first().fill(email);
    await w.getByRole('button',{name:/Sign in with Google.com/}).click();
  }else await w.getByText(email,{exact:false}).first().click();
  try { await page.getByRole('button',{name:'내 계정',exact:true}).waitFor(); }
  catch(err){console.error('로그인 상태:',await page.locator('#status').textContent(),await page.locator('#caption').textContent(),'팝업 닫힘:',w.isClosed());throw err;}
}
async function synced(p){await p.locator('#caption').filter({hasText:'계정 저장 완료'}).waitFor({state:'attached',timeout:40000});}
try{
  const a=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await a.newPage();
  p.on('pageerror',e=>console.error('page error:',e.message));
  await p.goto(origin+'/?emulator',{waitUntil:'domcontentloaded'});await p.getByPlaceholder('우리동네약국').fill(shopName);
  await p.getByLabel('거제',{exact:true}).check();
  await p.getByRole('button',{name:'약국 개점하기'}).click();
  await p.locator('[data-act="tab:counter"]').click();
  await p.getByRole('radio',{name:'아세트아미노펜'}).tap();await p.getByRole('button',{name:'답변 확인'}).tap();await p.getByText('게보린정 성분표에서도', {exact:false}).first().waitFor();
  await loginGoogle(p,a,true);await synced(p);
  const b=await browser.newContext({viewport:{width:360,height:640}}),q=await b.newPage();
  let releaseLookup;
  const lookup=new Promise(resolve=>{releaseLookup=resolve;});
  await q.route(/\/players\/[^/]+\.json\?/,async route=>{await lookup;await route.continue();},{times:1});
  await q.goto(origin+'/?emulator',{waitUntil:'domcontentloaded'});await loginGoogle(q,b,false);
  assert.ok(await q.getByRole('button',{name:'저장한 약국 확인 중…'}).isDisabled());
  releaseLookup();
  await q.getByRole('heading',{name:shopName}).waitFor();await synced(q);
  let releaseSync;
  const syncGate=new Promise(resolve=>{releaseSync=resolve;});
  await q.route('**/rev.json?**',async route=>{await syncGate;await route.continue();},{times:1});
  await q.locator('[data-act="tab:counter"]').click();
  await q.getByRole('radio',{name:'아세트아미노펜'}).check();await q.getByRole('button',{name:'답변 확인'}).click();
  await q.locator('#caption').filter({hasText:'계정 동기화 중'}).waitFor({state:'attached'});
  await q.getByRole('button',{name:'상담 마치기'}).click();
  await q.locator('[data-act="tab:ledger"]').click();await q.getByText('1건',{exact:true}).first().waitFor();
  releaseSync();
  await synced(q);
  await a.setOffline(true);
  await p.locator('[data-act="tab:order"]').click();
  for(let i=0;i<5;i++){await p.locator('[data-act="order:pouch"]').click();await p.waitForTimeout(130);}
  await p.close();await a.setOffline(false);
  const again=await a.newPage();await again.goto(origin+'/?emulator',{waitUntil:'domcontentloaded'});await synced(again);
  await again.locator('[data-act="tab:order"]').click();
  await again.getByText(/재고 5개 · 주문 중 15개/).waitFor();
  await again.locator('[data-act="tab:ledger"]').click();await again.getByText('1건',{exact:true}).first().waitFor();
  assert(await again.getByRole('button',{name:'내 계정',exact:true}).isVisible());
  const visitor=await browser.newPage({viewport:{width:360,height:640}});
  const requests=[];
  visitor.on('request',r=>{if(r.url().includes('127.0.0.1:9500/'))requests.push(new URL(r.url()));});
  await visitor.goto(origin+'/?emulator');await visitor.getByPlaceholder('우리동네약국').fill('방문자약국');
  await visitor.getByLabel('양산',{exact:true}).check();await visitor.getByRole('button',{name:'약국 개점하기'}).click();
  await visitor.getByRole('button',{name:/다른 약국 보기/}).click();
  await visitor.locator('.list').waitFor();
  const entry=visitor.locator('.row').filter({hasText:shopName});
  while(!(await entry.count())&&await visitor.getByRole('button',{name:'다음 목록'}).isVisible()){
    await visitor.getByRole('button',{name:'다음 목록'}).click();await visitor.locator('.list').waitFor();
  }
  await entry.getByRole('button',{name:'방문하기'}).click();
  await visitor.getByRole('heading',{name:shopName}).waitFor();
  const pagesRead=requests.length;
  assert.match(await visitor.locator('#district').innerText(),/방문 중 · 거제/);
  assert.match(await visitor.locator('#caption').innerText(),/누적 응대 1건/);
  assert.ok(await visitor.locator('#dock').isHidden());
  await visitor.getByRole('button',{name:'약국 목록'}).click();
  await entry.getByRole('button',{name:'방문하기'}).click();await visitor.getByRole('button',{name:'내 약국으로'}).click();
  await visitor.getByRole('heading',{name:'방문자약국'}).waitFor();
  assert.ok(pagesRead>0&&requests.length===pagesRead);
  assert.ok(requests.every(u=>u.pathname==='/shops.json'&&u.searchParams.get('limitToFirst')==='13'));
  console.log('Google login, two-device resume, offline merge and cached read-only visits passed.');
}finally{await browser.close();}

