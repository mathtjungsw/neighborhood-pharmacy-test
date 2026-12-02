import './style.css';
import './install.js';
import {mountScene} from './scene.js';
import {DRUGS, CASES, CATALOG_DATE, CATALOG_REVIEW} from './catalog.js';
import {CITIES,GOODS,guests,caseFor,quantity,usedSpace,shelfLimit,dateKey,hourKST,emptyDay} from './engine.js';
import {startStorage,snapshot,action,login,logout,choose,downloadBackup} from './storage.js';
import {getWeather,sky} from './weather.js';

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const tabs={counter:'접수',shelf:'약장',order:'발주',ledger:'장부',guide:'도감'};
const labels={consult:'복약 상담',rx:'처방 접수',sale:'매장 판매',inquiry:'처방 문의'};
let state={},s,tab='counter',city='서울',district='의원 앞',name='',active='',drug='',shipment='',forecast=null,weatherCity='',nextWeather=0,notice='',stamp=0,busy=false,wrong='',selectedLot='',oldShop='',picked=null;
const scene=mountScene($('#scene'),{onPick(k){if(s){focusStation(k);selectTab(k);}}});
function focusStation(k){
  picked=k;
  if(k&&!history.state?.pharmacyFocus)history.pushState({pharmacyFocus:true},'');
}
window.addEventListener('popstate',()=>{picked=null;drawSky();});
$('#overview').onclick=()=>{if(history.state?.pharmacyFocus)history.back();else{picked=null;drawSky();}};
const button=(value,label,klass='secondary',extra='')=>'<button type="button" class="'+klass+'" data-act="'+esc(value)+'" '+extra+'>'+label+'</button>';
const row=(title,sub,control='')=>'<div class="row"><div class="row-main"><strong>'+title+'</strong><small>'+sub+'</small></div>'+control+'</div>';
const title=(name,sub='')=>'<div class="desk-head"><h2 class="section-title">'+name+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div>';
const stats=items=>'<div class="stat-grid">'+items.map(([label,val])=>'<div class="stat"><small>'+label+'</small><strong>'+val+'</strong></div>').join('')+'</div>';
const koreanTime=t=>new Date(t).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false});
const wet=()=>forecast && ['비','뇌우'].includes(sky(forecast.code)) && Date.now()-forecast.fetched<10800000;
function selectTab(k){tab=k;drug='';shipment='';wrong='';notice='';draw();}
async function refresh(){
  const seq=++stamp;
  try{const next=await snapshot();if(seq!==stamp)return;state=next;s=next.game;
    if(oldShop!==(s?.id||'')){oldShop=s?.id||'';tab='counter';active='';drug='';wrong='';}
    draw();
  }catch{notice='기기 저장소를 열 수 없습니다. 브라우저의 저장 공간을 확인해 주세요.';draw();}
}
function loadWeather(location){
  if(weatherCity===location && Date.now()<nextWeather)return;
  if(weatherCity!==location)forecast=null;
  weatherCity=location;nextWeather=Date.now()+3600000;
  getWeather(location).then(w=>{if(weatherCity!==location)return;forecast=w;nextWeather=Date.now()+(w&&!w.stale?3600000:300000);drawSky();if(tab==='order')draw();});
}
function drawSky(){
  const location=s?.city||city,area=s?.district||district;
  $('#district').textContent=location+' · '+area;
  $('#place').textContent=s?.name||'우리 동네 약국';
  const w=forecast;
  $('#weather').textContent=w?sky(w.code)+' '+w.temp+'° · '+(w.stale?'최근 자료':koreanTime(Date.now())):koreanTime(Date.now())+' · 날씨 확인 중';
  $('#caption').textContent=s?'대기 '+guests(s).length+'명 · '+state.status:'개점 준비 중';
  $('#overview').hidden=!s||!picked;
  scene.update({queue:s?guests(s).length:2,weatherCode:w?.code||0,hour:hourKST(Date.now()),focus:s?(picked||null):null});
}
function welcome(){
  return title('약국 문을 열어요','동네와 자리를 고르고 첫 손님을 맞아보세요.')+
  '<label class="field">약국 이름<input id="shop-name" maxlength="20" autocomplete="off" placeholder="우리동네약국" value="'+esc(name)+'"></label>'+
  '<div class="field">지역<div class="choice-row">'+Object.keys(CITIES).map(c=>button('city:'+c,c,'choice '+(city===c?'selected':''),'aria-pressed="'+(city===c)+'"')).join('')+'</div></div>'+
  '<div class="field">상권<div class="choice-row">'+['의원 앞','주택가'].map(d=>button('area:'+d,d,'choice '+(district===d?'selected':''),'aria-pressed="'+(district===d)+'"')).join('')+'</div></div>'+
  '<p class="hint">'+(district==='의원 앞'?'낮에 처방전을 가져오는 손님이 자주 찾아와요.':'저녁에 상담을 받으러 오는 단골이 자주 찾아와요.')+'</p>'+
  button('open','약국 개점하기','primary',state.ready?'':'disabled')+
  (!state.user?button('login','Google로 로그인하고 이어하기','ghost'):'')+
  '<small>게임 속 처방과 거래는 가상입니다. 약 정보는 식약처 허가자료를 바탕으로 합니다.</small>';
}
function guideCard(k){
  const d=DRUGS[k];if(!d)return '';
  return title(esc(d.name),esc(d.type)+' · '+esc(d.form))+
  '<div class="list">'+[['주성분',d.ingredient],['단위당 함량',d.strength],['대표 효능',d.use],['확인할 점',d.caution],['보관',d.storage]].map(([l,v])=>row(l,esc(v))).join('')+'</div>'+
  '<p><a class="source" href="'+esc(d.source)+'" target="_blank" rel="noopener">식약처 품목 '+esc(d.code)+' 원문 ↗</a></p><small>'+CATALOG_DATE+' · '+CATALOG_REVIEW+'</small>';
}
function counter(){
  const all=guests(s);if(!all.find(g=>g.id===active))active=all[0]?.id;
  const g=s.queue[active];if(!g)return title('접수대','다음 손님을 기다리고 있어요.');
  const c=caseFor(g),step=c.steps[g.step],wait=g.replyAt>Date.now(),d=GOODS[c.drug];
  const buttons='<div class="choice-row">'+all.map((q,i)=>button('guest:'+q.id,(i+1)+'번 '+(q.replyAt>Date.now()?'회신 대기':labels[caseFor(q).kind]),'choice '+(q.id===active?'selected':''))).join('')+'</div>';
  const learning=c.id===CASES[0].id?['tylenol','geborin']:[c.drug];
  const details=learning.filter(k=>DRUGS[k]).map(k=>{const v=DRUGS[k];return '<details class="label-card"><summary>'+esc(v.name)+' 라벨 보기</summary><p>'+esc(v.ingredient)+' · '+esc(v.strength)+'</p><p>'+esc(v.form)+' · '+esc(v.caution)+'</p><p>'+esc(v.storage)+'</p></details>';}).join('');
  return buttons+title(esc(c.name),esc(c.question))+details+
    (wrong?'<p class="notice" role="status">'+esc(wrong)+'</p>':'')+
    (wait?'<div class="notice">의원에 문의했어요. '+koreanTime(g.replyAt)+' 회신 예정 · 기다리는 동안 다른 손님을 받을 수 있어요.</div>':step?
    '<div class="field">'+esc(step.prompt)+'</div><div class="options">'+step.options.map((opt,i)=>button('answer:'+i,esc(opt),'option')).join('')+'</div>':
    '<p>'+esc(c.guide)+'</p>'+button('finish',c.kind==='consult'?'상담 마치기':esc(d.name)+' 건네기','primary'));
}
function inventory(){
  const entries=Object.keys(GOODS).sort((a,b)=>Number(!!s.slots[b])-Number(!!s.slots[a]));
  return title('약장','먼저 기한이 오는 입고분부터 사용해요.')+stats([['보관·입고 예정',usedSpace(s)+' / '+shelfLimit(s)],['선반',s.level+'단계']])+
    '<div class="list">'+entries.map(k=>row(esc(GOODS[k].name),quantity(s,k,Date.now())+'개'+(s.slots[k]?' · 지정 칸':''),DRUGS[k]?button('slot:'+k,s.slots[k]?'지정 해제':'칸 지정','ghost'):'')).join('')+'</div>'+
    button('upgrade','선반 확장 · '+money(12000),'secondary',s.level>=8?'disabled':'')+
    title('입고분 검수',s.recall!=='done'?'가상 회수 훈련 · 제조번호 '+esc(s.recall)+'를 찾아 격리하세요.':'가상 회수 훈련을 완료했어요.')+
    '<div class="list">'+Object.entries(s.lots).sort((a,b)=>a[1].expires-b[1].expires).map(([id,l])=>row(esc(GOODS[l.drug].name)+' · '+l.qty+'개',esc(id)+'<br>사용기한 '+dateKey(l.expires),l.held||l.expires<=Date.now()?button('clearLot:'+id,'재고 정리','ghost'):s.recall!=='done'?button('recall:'+id,'격리','ghost'):'')).join('')+'</div>';
}
function ordering(){
  return title('발주와 입고','발주하면 현실 시간 10분 뒤에 배송돼요.')+
    '<small>'+esc(s.city)+' · '+(forecast?.rain!=null?'내일 강수 확률 '+forecast.rain+'%':'내일 예보 확인 중')+' · <a class="source" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></small>'+
    '<div class="list">'+Object.entries(s.orders).map(([id,o])=>row(esc(GOODS[o.drug].name)+' '+o.qty+'개',koreanTime(o.due)+' 도착 예정',o.due<=Date.now()?button('inspect:'+id,'상자 열기'):'배송 중')).join('')+'</div>'+
    (shipment&&s.orders[shipment]?'<div class="field">입고할 선반 선택<div class="choice-row">'+['의약품 선반','외용 선반','생활용품 선반'].map(v=>button('receive:'+v,v,'choice')).join('')+'</div></div>':'')+
    '<div class="list">'+Object.entries(GOODS).map(([k,d])=>row(esc(d.name),'재고 '+quantity(s,k,Date.now())+'개 · 주문 중 '+Object.values(s.orders).filter(o=>o.drug===k).reduce((n,o)=>n+o.qty,0)+'개 · 단가 '+money(d.cost),button('order:'+k,'3개 발주','secondary'))).join('')+'</div>';
}
function ledger(){
  const v=s.days[dateKey(Date.now())]||emptyDay();
  return title('영업 장부',dateKey(Date.now())+' · 게임 속 가상 금액')+stats([['발주 가능 현금',money(s.cash)],['오늘 매출',money(v.income)],['판매 원가',money(v.cost)],['운영비·재고 손실',money(v.expense)],['오늘 이익',money(v.income-v.cost-v.expense)],['받을 정산금',money(v.receivable)],['오늘 응대',v.served+'건'],['누적 응대',s.total+'건']])+
  '<small>처방 정산금은 한국 시각으로 날짜가 바뀐 뒤 첫 영업 활동 때 현금에 반영돼요.</small>';
}
function guide(){
  if(drug)return button('guideList','목록으로','ghost')+guideCard(drug);
  return title('약 도감','허가자료로 확인하는 7개 품목')+'<div class="list">'+Object.entries(DRUGS).map(([k,d])=>row(esc(d.name),esc(d.group)+' · '+(CASES.some(c=>c.drug===k&&s.learned[c.id])?'학습함':'살펴보기'),button('drug:'+k,'열기','ghost'))).join('')+'</div>';
}
function draw(){
  loadWeather(s?.city||city);drawSky();
  $('.play-layout').classList.toggle('welcome',!s);
  $('#account').textContent=state.user?'내 계정':'Google 로그인';
  $('#status').textContent=notice||'';
  let html;
  if(state.choice)html=title('이어갈 약국 선택','선택 전 진행은 기기에 복구 사본으로 보관해요.')+
    [ ['local','이 기기',state.choice.local],['cloud','계정',state.choice.cloud.game] ].map(([k,l,g])=>button('choose:'+k,l+' · '+esc(g.name)+' · '+esc(g.city)+' · '+dateKey(g.updated)+' '+koreanTime(g.updated),'secondary')).join('');
  else if(!s)html=welcome();
  else html='<nav class="navtabs" aria-label="약국 업무">'+Object.entries(tabs).map(([k,label])=>button('tab:'+k,label,'tab '+(tab===k?'selected':''),'aria-pressed="'+(tab===k)+'"')).join('')+'</nav>'+({counter,shelf:inventory,order:ordering,ledger,guide}[tab])();
  const formFocus=document.activeElement?.id==='shop-name',pos=formFocus?$('#shop-name').selectionStart:0;
  const openLabels=[...$('#content').querySelectorAll('details[open] summary')].map(x=>x.textContent);
  if($('#content').dataset.mark!==html){$('#content').innerHTML=html;$('#content').dataset.mark=html;
    for(const summary of $('#content').querySelectorAll('summary'))if(openLabels.includes(summary.textContent))summary.parentElement.open=true;
    if(formFocus&&$('#shop-name')){$('#shop-name').focus({preventScroll:true});$('#shop-name').setSelectionRange(pos,pos);}
  }
}
function accountDialog(){
  $('#account-content').innerHTML=title(state.user?'내 계정':'게임 저장',state.user?esc(state.user.displayName||'Google 계정'):'Google 계정으로 다른 기기에서도 약국을 이어갈 수 있어요.')+
  '<p>'+esc(state.status)+'</p>'+(state.warning?'<p>'+esc(state.warning)+'</p>':'')+
  (state.hasBackup?button('backup','복구 사본 내려받기'):'')+
  (state.user?button('logout','로그아웃','secondary'):button('login','Google 로그인','primary'));
  if(!$('#account-dialog').open)$('#account-dialog').showModal();
}
async function clicked(key){
  const [op,arg]=key.split(':');if(busy)return;
  if(op==='tab'){focusStation(['counter','shelf','order'].includes(arg)?arg:null);return selectTab(arg);}
  if(op==='city')city=arg;if(op==='area')district=arg;
  if(op==='guest'){active=arg;wrong='';}if(op==='drug')drug=arg;if(op==='guideList')drug='';if(op==='inspect')shipment=arg;
  notice='';
  if(['city','area','guest','drug','guideList','inspect'].includes(op))return draw();
  busy=true;
  try{
    if(op==='login'){const p=login();$('#account-dialog').close();await p;}
    else if(op==='logout'){await logout();$('#account-dialog').close();}
    else if(op==='backup')await downloadBackup();
    else if(op==='choose')await choose(arg);
    else if(op==='open')await action('open',{name:name.trim()||'우리동네약국',city,district});
    else if(op==='answer'){
      const g=s.queue[active],step=caseFor(g).steps[g.step];
      if(Number(arg)!==step.answer){wrong='라벨을 다시 살펴보세요. '+step.why;return;}
      await action('answer',{guest:g.id,step:g.step,answer:Number(arg)});wrong=step.why;
    }else if(op==='finish'){await action('finish',{guest:active,wet:wet()});wrong='';notice='손님 응대를 마쳤어요.';}
    else if(op==='order'){await action('order',{drug:arg,qty:3});notice='3개를 발주했어요.';}
    else if(op==='receive'){await action('receive',{order:shipment,place:arg});shipment='';notice='입고를 완료했어요.';}
    else if(op==='slot')await action('slot',{drug:arg});
    else if(op==='recall'||op==='clearLot')await action(op,{lot:arg});
    else if(op==='upgrade')await action('upgrade',{level:s.level});
  }catch(e){notice=String(e.code||'').startsWith('auth/')?({'auth/popup-closed-by-user':'로그인 창이 닫혔어요. 다시 로그인할 수 있어요.','auth/popup-blocked':'팝업을 허용한 뒤 다시 눌러 주세요.'}[e.code]||'Google 로그인에 실패했어요. '+e.code):e.message;}
  finally{busy=false;await refresh();}
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(el)clicked(el.dataset.act);});
$('#account').onclick=()=>state.user?accountDialog():clicked('login');
document.addEventListener('input',e=>{if(e.target.id==='shop-name')name=e.target.value;});
startStorage(refresh);draw();
if(import.meta.env.PROD && 'serviceWorker' in navigator){
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
}
setInterval(async()=>{
  if(document.hidden||busy)return;
  if(s&&!state.choice&&(s.day!==dateKey(Date.now())||(s.nextGuest<=Date.now()&&guests(s).length<4))){
    busy=true;try{await action('clock',{wet:wet()});}catch(e){notice=e.message;}finally{busy=false;}
  }
  if(s && (tab==='counter'||tab==='order'))draw();else{loadWeather(s?.city||city);drawSky();}
},3000);

