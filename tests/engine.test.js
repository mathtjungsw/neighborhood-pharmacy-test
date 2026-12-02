import test from 'node:test';
import assert from 'node:assert/strict';
import {createShop,apply,guests,caseFor,quantity,dateKey,DAY,CITIES,WEATHER_LOCATIONS} from '../src/engine.js';
import {CASES,DRUGS} from '../src/catalog.js';
const start=Date.parse('2026-12-02T14:50:00Z');
function open(){return createShop({name:'검증약국',city:'서울',district:'의원 앞'},start,'test-shop');}
test('개점 지역 다섯 곳과 이전 약국의 영업·날씨',()=>{
  assert.deepEqual(Object.keys(CITIES),['서울','거제','양산','통영','창원']);
  for(const city of Object.keys(CITIES))assert.equal(createShop({name:'약국',city,district:'주택가'},start,'new').city,city);
  for(const city of ['부산','제주']){
    const shop={...open(),city};
    assert.throws(()=>createShop(shop,start,'new'));
    assert.equal(go(shop,'clock',start+60000).city,city);
    assert.ok(WEATHER_LOCATIONS[city].every(Number.isFinite));
  }
});
function go(s,type,at,data={}){return apply(s,{type,at,shop:s.id,id:'atest',...data});}
function serve(s,g,t){
  const c=caseFor(g);
  for(let i=0;i<c.steps.length;i++)s=go(s,'answer',t+i*21000,{guest:g.id,step:i,answer:c.steps[i].answer});
  return go(s,'finish',t+60000,{guest:g.id});
}
test('10가지 영업 사례와 7개 실제 품목, 30분과 자정을 지나는 연속 영업',()=>{
  let s=open();
  assert.equal(CASES.length,10);assert.equal(Object.keys(DRUGS).length,7);
  for(let i=0;i<12;i++){
    const t=start+i*180000;
    s=go(s,'clock',t);const g=guests(s)[0];s=serve(s,g,t);
    assert.throws(()=>go(s,'finish',t+61000,{guest:g.id}));
  }
  assert.equal(s.total,12);assert.ok(guests(s).length);assert.ok(s.days[dateKey(start+1800000)]);
  assert.ok(Object.keys(s.learned).length>=10);
});
test('제조번호별 격리, 기한 만료, 발주와 입고 중복 방지',()=>{
  let s=open();assert.throws(()=>go(s,'recall',start,{lot:'start-geborin'}));
  s=go(s,'recall',start,{lot:'start-geborin-b'});assert.equal(quantity(s,'geborin',start),5);
  s=go(s,'order',start,{drug:'geborin',qty:3});assert.equal(s.cash,60000-DRUGS.geborin.cost*3);
  assert.throws(()=>go(s,'receive',start,{order:'atest',place:'의약품 선반'}));
  s=go(s,'receive',start+600000,{order:'atest',place:'의약품 선반'});
  assert.equal(quantity(s,'geborin',start+600000),8);assert.throws(()=>go(s,'receive',start+600001,{order:'atest',place:'의약품 선반'}));
  assert.equal(quantity(s,'geborin',start+50*DAY),0);
});
test('정산금은 자정을 넘어 한 번만 반영',()=>{
  let s=open();s=serve(s,guests(s)[0],start);s=serve(s,guests(s)[0],start+90000);
  const v=s.days[dateKey(start)],cash=s.cash;assert.ok(v.receivable>0);
  s=go(s,'clock',start+DAY);assert.equal(s.cash,cash+v.receivable);
  s=go(s,'clock',start+DAY+100);assert.equal(s.cash,cash+v.receivable);
});
