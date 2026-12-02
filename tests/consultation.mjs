import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const site=process.argv[2]||'http://127.0.0.1:4377/?emulator';
const browser=await chromium.launch({channel:'chrome',args:['--disable-webgl']});
try{
  const page=await browser.newPage({viewport:{width:384,height:843},hasTouch:true,isMobile:true});
  const cdp=await page.context().newCDPSession(page);
  const start=Date.now(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.clock.setFixedTime(start);
  await page.goto(site,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'약국 개점하기'}).tap();
  await page.getByRole('button',{name:'접수',exact:true}).tap();
  const submit=page.getByRole('button',{name:'답변 확인'});
  assert.ok(await submit.isDisabled());
  const wrong=page.getByRole('radio',{name:'세티리진염산염'});
  await wrong.scrollIntoViewIfNeeded();
  const rect=await wrong.boundingBox();
  const node=await wrong.elementHandle();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
  await page.clock.setFixedTime(start+60000);
  await page.getByRole('button',{name:'2번 처방 접수'}).waitFor();
  assert.ok(await node.evaluate(el=>el.isConnected));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>!!document.querySelector('#consult-form :checked'));
  assert.ok(await wrong.isChecked());
  await submit.tap();
  await page.getByText('다른 답을 골라 다시 확인해 주세요.').waitFor();
  assert.ok(await wrong.isChecked());

  for(const n of [3,4]){
    await page.clock.setFixedTime(start+n*60000);
    await page.locator('[data-act="guest:g'+n+'"]').waitFor();
  }
  await page.getByRole('button',{name:'4번 복약 상담'}).tap();
  await page.getByRole('heading',{name:'화원 직원 유진'}).waitFor();
  assert.ok(await submit.isDisabled());
  await page.getByRole('radio',{name:'알레르기비염'}).tap();
  await page.getByRole('button',{name:'1번 복약 상담'}).tap();
  assert.ok(await wrong.isChecked());
  await page.getByRole('radio',{name:'아세트아미노펜'}).tap();await submit.tap();
  await page.getByText('게보린정 성분표에서도 같은 성분을 짚어 주세요.').waitFor();
  assert.ok(await submit.isDisabled());
  await page.locator('.option').filter({hasText:'아세트아미노펜'}).tap();await submit.tap();
  await page.getByRole('button',{name:'상담 마치기'}).tap();
  await page.getByRole('button',{name:'1번 처방 접수'}).waitFor();
  await page.locator('[data-act="guest:g4"]').tap();
  assert.ok(await page.getByRole('radio',{name:'알레르기비염'}).isChecked());
  await submit.tap();await page.getByRole('radio',{name:'졸음'}).tap();await submit.tap();
  await page.getByRole('button',{name:'상담 마치기'}).tap();
  await page.getByRole('button',{name:'장부',exact:true}).tap();
  await page.locator('.stat').filter({hasText:'누적 응대'}).getByText('2건').waitFor();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'장부',exact:true}).tap();
  await page.locator('.stat').filter({hasText:'누적 응대'}).getByText('2건').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Mobile touch across queue update, wrong answer, two consultations, guest switching and saved ledger passed.');
}finally{await browser.close();}
