import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const origin=process.env.PHARMACY_DEV_URL||'http://127.0.0.1:4377';
if(new URL(origin).hostname!=='127.0.0.1')throw Error('에뮬레이터 주소를 사용하세요.');
const browser=await chromium.launch({channel:process.env.PHARMACY_BROWSER||'chrome',args:['--disable-gpu']});
const email='pharmacy-'+Date.now()+'@example.test';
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
  catch(err){console.error('로그인 상태:',await page.locator('#status').innerText(),'팝업 닫힘:',w.isClosed());throw err;}
}
async function synced(p){await p.locator('#caption').filter({hasText:'계정 저장 완료'}).waitFor({timeout:40000});}
try{
  const a=await browser.newContext({viewport:{width:390,height:844}}),p=await a.newPage();
  p.on('pageerror',e=>console.error('page error:',e.message));
  await p.goto(origin+'/?emulator',{waitUntil:'domcontentloaded'});await p.getByPlaceholder('우리동네약국').fill('저장검증약국');
  await p.getByRole('button',{name:'약국 개점하기'}).click();
  await p.locator('[data-act="answer:0"]').click();await p.getByText('게보린정 성분표에서도', {exact:false}).first().waitFor();
  await loginGoogle(p,a,true);await synced(p);
  const b=await browser.newContext({viewport:{width:360,height:640}}),q=await b.newPage();
  await q.goto(origin+'/?emulator',{waitUntil:'domcontentloaded'});await loginGoogle(q,b,false);
  await q.getByRole('heading',{name:'저장검증약국'}).waitFor();await synced(q);
  await q.locator('[data-act="answer:2"]').click();await q.locator('[data-act="finish"]').click();
  await q.locator('[data-act="tab:ledger"]').click();await q.getByText('1건',{exact:true}).first().waitFor();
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
  console.log('Google emulator popup, two-device resume, offline 5 orders, restart and merge passed.');
}finally{await browser.close();}

