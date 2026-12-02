import { CASES, DRUGS } from './catalog.js';

export const CITIES = {
  서울:[37.5665,126.978], 거제:[34.8825,128.62666], 양산:[35.34199,129.03358],
  통영:[34.84957,128.4278], 창원:[35.22806,128.6811],
};
export const WEATHER_LOCATIONS = {...CITIES,부산:[35.1796,129.0756],제주:[33.4996,126.5312]};
export const GOODS = {...DRUGS, pouch:{name:'방수 소지품 파우치',cost:900,price:1800}};
export const DAY = 86400000;
export const dateKey = time => new Date(time + 9*3600000).toISOString().slice(0,10);
export const hourKST = time => new Date(time + 9*3600000).getUTCHours();
export const guests = s => Object.values(s.queue || {}).sort((a,b)=>a.n-b.n);
export const byCase = id => CASES.find(c=>c.id===id);
export const batches = (s,drug,time) => Object.entries(s.lots || {}).filter(([,b])=>b.drug===drug && b.qty>0 && !b.held && b.expires>time).sort((a,b)=>a[1].expires-b[1].expires);
export const quantity = (s,drug,time) => batches(s,drug,time).reduce((n,[,b])=>n+b.qty,0);
export const emptyDay = () => ({income:0,cost:0,expense:0,served:0,receivable:0});
const shelfLimit = s=>s.level*30+50;
export const usedSpace = s=>Object.values(s.lots||{}).reduce((a,b)=>a+b.qty,0)+Object.values(s.orders||{}).reduce((a,b)=>a+b.qty,0);
export {shelfLimit};

function newGuest(s,t,wet=false) {
  const n=++s.lastGuest;
  const hour=hourKST(t);
  const rush=s.district==='의원 앞' && hour>=9 && hour<18;
  let index=(n-1)%CASES.length;
  // Every other cycle preserves the full catalogue; busy periods add repeat visits.
  if(n>CASES.length && Math.floor((n-1)/CASES.length)%2===1 && n%3===0) index=rush?1:0;
  const id='g'+n;
  s.queue[id]={id,n,caseId:wet && n%8===0?'rain-shop':CASES[index].id,step:0};
  s.nextGuest=t+(rush?14000:s.district==='주택가' && hour>=17?18000:23000);
}
export function createShop({name,city,district},t,id,locations=CITIES){
  const label=String(name||'').trim().slice(0,20);
  if(!label||!Object.hasOwn(locations,city)||!['의원 앞','주택가'].includes(district))throw Error('약국 이름과 지역, 상권을 확인해 주세요.');
  const s={schema:1,id,name:label,city,district,opened:t,updated:t,cash:60000,level:1,lastGuest:0,nextGuest:t,day:dateKey(t),lots:{},orders:{},queue:{},days:{},learned:{},slots:{},total:0,recall:'start-geborin-b'};
  for(const drug of Object.keys(GOODS))s.lots['start-'+drug]={drug,qty:5,expires:t+30*DAY,held:false};
  s.lots[s.recall]={drug:'geborin',qty:1,expires:t+45*DAY,held:false};
  s.days[s.day]=emptyDay();newGuest(s,t);return s;
}
export function normalize(s){
  if(!s||s.schema!==1||!s.id)throw Error('저장 형식을 확인해 주세요. 기존 기록을 보관했습니다.');
  const result=structuredClone(s);
  for(const k of ['lots','orders','queue','days','learned','slots'])result[k]??={};
  return result;
}
export const rainCase={id:'rain-shop',kind:'sale',drug:'pouch',name:'우산을 든 단골',question:'비가 와서요. 가방에 넣을 방수 파우치 하나 주세요.',steps:[{prompt:'손님이 찾는 생활용품을 골라 주세요.',options:['방수 소지품 파우치','약 보관함'],answer:0,why:'생활용품 한 개를 계산대에 준비했어요.'}],guide:'손님이 요청한 물건을 확인했어요.'};
export const caseFor = guest=>guest.caseId==='rain-shop'?rainCase:byCase(guest.caseId);
function assert(ok,msg){if(!ok)throw Error(msg);}
export function apply(s0,a){
  const t=a.at;
  if(a.type==='open'){assert(!s0,'이미 개점한 약국이 있습니다.');return createShop(a,t,a.id);}
  const s=normalize(s0);
  assert(a.shop===s.id,'다른 약국에서 기록된 작업입니다.');
  const today=dateKey(Math.max(s.updated,t));
  if(s.day!==today){
    for(const v of Object.values(s.days)){s.cash+=v.receivable;v.receivable=0;}
    s.day=today;s.days[today]??=emptyDay();
    for(const key of Object.keys(s.days).sort().slice(0,-31))delete s.days[key];
  }
  const day=s.days[s.day];
  switch(a.type){
    case 'clock':
      if(t>=s.nextGuest && guests(s).length<4)newGuest(s,t,Boolean(a.wet));
      break;
    case 'answer': {
      const g=s.queue[a.guest];assert(g && g.step===a.step,'이미 다른 곳에서 처리한 상담입니다.');
      const c=caseFor(g),step=c.steps[g.step];
      assert(!g.replyAt||t>=g.replyAt,'의원 회신을 기다리는 중입니다.');
      assert(step && step.answer===a.answer,'라벨을 다시 확인해 주세요.');
      g.step++;
      if(c.kind==='inquiry'&&g.step===1)g.replyAt=t+20000;
      break;
    }
    case 'finish':{
      const g=s.queue[a.guest];assert(g,'이미 응대를 마친 손님입니다.');
      const c=caseFor(g);assert(g.step===c.steps.length,'손님에게 설명을 먼저 마쳐 주세요.');
      if(c.kind!=='consult'){
        const item=GOODS[c.drug],batch=batches(s,c.drug,t)[0];
        assert(batch,'재고가 부족합니다. 발주하거나 다른 손님을 먼저 받아 주세요.');
        if(--batch[1].qty===0)delete s.lots[batch[0]];
        const insurance=['rx','inquiry'].includes(c.kind)?Math.round(item.price*.6):0;
        day.income+=item.price;day.cost+=item.cost;day.receivable+=insurance;s.cash+=item.price-insurance;
      }
      day.served++;s.total++;s.learned[c.id]=(s.learned[c.id]||0)+1;
      delete s.queue[a.guest];if(!guests(s).length)newGuest(s,t,a.wet);break;
    }
    case 'order':{
      const item=GOODS[a.drug],qty=Number(a.qty);
      assert(item && [1,3,5].includes(qty),'발주 수량을 확인해 주세요.');
      assert(usedSpace(s)+qty<=shelfLimit(s),'선반 공간이 부족합니다.');
      assert(s.cash>=qty*item.cost,'발주에 필요한 현금이 부족합니다.');
      assert(!s.orders[a.id]&&!s.lots[a.id],'이미 처리한 주문입니다.');
      s.cash-=qty*item.cost;s.orders[a.id]={drug:a.drug,qty,due:t+600000};break;
    }
    case 'receive':{
      const o=s.orders[a.order];assert(o&&o.due<=t,'입고할 배송 상자를 확인해 주세요.');
      assert(a.place===(o.drug==='lamisil'?'외용 선반':o.drug==='pouch'?'생활용품 선반':'의약품 선반'),'상자 라벨과 보관 위치를 확인해 주세요.');
      s.lots[a.order]={drug:o.drug,qty:o.qty,expires:o.due+30*DAY,held:false};delete s.orders[a.order];break;
    }
    case 'recall':
      assert(a.lot===s.recall && s.lots[a.lot] && !s.lots[a.lot].held,'공고의 제조번호를 다시 확인해 주세요.');
      s.lots[a.lot].held=true;s.recall='done';break;
    case 'clearLot':{
      const b=s.lots[a.lot];assert(b&&(b.held||b.expires<=t),'격리·기한 경과 재고만 정리할 수 있어요.');
      day.expense+=b.qty*GOODS[b.drug].cost;delete s.lots[a.lot];break;
    }
    case 'upgrade':
      assert(s.level===a.level && s.cash>=12000 && s.level<8,'선반 확장 조건을 확인해 주세요.');
      s.level++;s.cash-=12000;day.expense+=12000;break;
    case 'slot':
      assert(DRUGS[a.drug],'등록할 품목을 확인해 주세요.');s.slots[a.drug]=!s.slots[a.drug];break;
    default:throw Error('알 수 없는 작업입니다.');
  }
  s.updated=Math.max(s.updated,t);return s;
}

