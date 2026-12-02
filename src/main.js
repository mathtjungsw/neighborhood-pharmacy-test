import './style.css';
import './install.js';
import {DRUGS, CASES, CATALOG_DATE, CATALOG_REVIEW} from './catalog.js';
import {CITIES,GOODS,guests,caseFor,quantity,usedSpace,shelfLimit,dateKey,hourKST,emptyDay} from './engine.js';
import {startStorage,snapshot,action,login,logout,choose,downloadBackup,listShops} from './storage.js';
import {getWeather,sky} from './weather.js';

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const tabs={counter:'접수',shelf:'약장',order:'발주',ledger:'장부',guide:'도감',neighbors:'방문'};
const icons={
  counter:'M3 17h18 M5 15a7 7 0 0114 0z M12 6V4 M10 4h4 M5 20h14',
  shelf:'M3 4h18v16H3z M3 12h18 M6 8h3v4 M13 7h4v5 M8 16h4v4 M15 15h3v5',
  order:'M3 7l9-4 9 4v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7 5l10 5',
  ledger:'M5 3h14v18H5z M9 7h6 M9 11h6 M9 15h2',
  guide:'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1z M12 6v14',
  neighbors:'M2 10l5-5 5 5 M4 9v10h6v-7 M13 8l4-4 5 5 M14 10v9h6V9',
};
const labels={consult:'복약 상담',rx:'처방 접수',sale:'매장 판매',inquiry:'처방 문의'};
let state={},s,tab='',city='서울',district='의원 앞',name='',active='',drug='',shipment='',forecast=null,weatherCity='',nextWeather=0,notice='',stamp=0,busy=false,oldShop='';
const answers=new Map();
let visiting=null,visitWeather=null,opening=false,clockPending=false;
let listing=null,listError='',listSequence=0,pageCursors=[''];
let scene,paint=0;
new ResizeObserver(([entry])=>{
  $('.play-layout').style.setProperty('--sheet-height',entry.target.offsetHeight+'px');
}).observe($('#desk'));
const button=(value,label,klass='secondary',extra='')=>'<button type="button" class="'+klass+'" data-act="'+esc(value)+'" '+extra+'>'+label+'</button>';
const row=(title,sub,control='')=>'<div class="row"><div class="row-main"><strong>'+title+'</strong><small>'+sub+'</small></div>'+control+'</div>';
const title=(name,sub='')=>'<div class="desk-head"><h2 class="section-title">'+name+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div>';
const stats=items=>'<div class="stat-grid">'+items.map(([label,val])=>'<div class="stat"><small>'+label+'</small><strong>'+val+'</strong></div>').join('')+'</div>';
const koreanTime=t=>new Date(t).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false});
const wet=()=>forecast && ['비','뇌우'].includes(sky(forecast.code)) && Date.now()-forecast.fetched<10800000;
$('#dock').innerHTML=Object.entries(tabs).map(([k,label])=>button('tab:'+k,
  '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'+label,'tab',
  'aria-controls="desk" '+(k==='neighbors'?'aria-label="방문 · 다른 약국 보기"':''))).join('');
function setView(k='',card=null){
  const previous=tab;
  tab=k;visiting=card;drug='';shipment='';notice='';visitWeather=null;
  $('.sheet-scroll').scrollTop=0;
  if(card)getWeather(card.city).then(w=>{if(visiting===card){visitWeather=w;drawSky();}});
  if(k==='neighbors')readDirectory();
  draw();
  if(previous&&!k&&!card)$('#dock [data-act="tab:'+previous+'"]')?.focus({preventScroll:true});
}
function openTab(k){
  if(!Object.hasOwn(tabs,k))return;
  const method=history.state?.pharmacy===s.id?'replaceState':'pushState';
  history[method]({pharmacy:s.id,tab:k},'');
  setView(k);
}
function closePanel(){
  if(history.state?.pharmacy===s?.id)history.back();
  else setView();
}
window.addEventListener('popstate',e=>{
  const view=e.state;
  if(s&&!state.choice&&view?.pharmacy===s.id)setView(view.tab,view.card);
  else setView();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(tab||visiting)&&!document.querySelector('dialog[open]'))closePanel();
});
async function readDirectory(){
  const seq=++listSequence;listError='';listing=null;
  try{const page=await listShops(pageCursors.at(-1));if(seq===listSequence)listing=page;}
  catch{if(seq===listSequence)listError='약국 목록을 불러올 수 없어요. 인터넷 연결을 확인해 주세요.';}
  if(seq===listSequence&&tab==='neighbors')draw();
}
function queueDraw(){
  if(!paint)paint=requestAnimationFrame(()=>{paint=0;draw();});
}
async function refresh(committed){
  const seq=++stamp;
  try{const next=committed||await snapshot();if(seq!==stamp)return;state=next;s=next.game;
    if(oldShop!==(s?.id||'')){oldShop=s?.id||'';tab='';visiting=null;active='';drug='';answers.clear();notice='';pageCursors=[''];}
    for(const [id,draft] of answers)if(s?.queue?.[id]?.step!==draft.step)answers.delete(id);
    queueDraw();
  }catch{notice='기기 저장소를 열 수 없습니다. 브라우저의 저장 공간을 확인해 주세요.';queueDraw();}
}
function loadWeather(location){
  if(weatherCity===location && Date.now()<nextWeather)return;
  if(weatherCity!==location)forecast=null;
  weatherCity=location;nextWeather=Date.now()+3600000;
  getWeather(location).then(w=>{if(weatherCity!==location)return;forecast=w;nextWeather=Date.now()+(w&&!w.stale?3600000:300000);drawSky();if(tab==='order')draw();});
}
function drawSky(){
  const shop=visiting||s,location=shop?.city||city,area=shop?.district||district;
  $('#district').textContent=(visiting?'방문 중 · ':'')+location+' · '+area;
  $('#place').textContent=shop?.name||'우리 동네 약국';
  const w=visiting?visitWeather:forecast;
  $('#weather').textContent=w?sky(w.code)+' '+w.temp+'° · '+(w.stale?'최근 자료':koreanTime(Date.now())):koreanTime(Date.now())+' · 날씨 확인 중';
  $('#caption').textContent=visiting?dateKey(visiting.opened)+' 개점 · 선반 '+visiting.level+'단계 · 누적 응대 '+visiting.total+'건':s?(notice&&!tab?notice+' · ':'')+'대기 '+guests(s).length+'명 · '+state.status:'개점 준비 중';
  scene?.update({
    queue:visiting?0:s?guests(s).length:2,weatherCode:w?.code||0,
    hour:hourKST(Date.now()),focus:tab,panelOpen:!!tab||!s||!!state.choice,
  });
}
function welcome(){
  const options=(field,values,selected)=>values.map(v=>'<label><input type="radio" name="'+field+'" value="'+v+'" '+(v===selected?'checked':'')+'><span>'+v+'</span></label>').join('');
  return title('약국 개점')+'<form id="opening-form" class="opening-form">'+
    '<label class="field">약국 이름<input id="shop-name" maxlength="20" autocomplete="off" enterkeyhint="done" placeholder="우리동네약국" value="'+esc(name)+'"></label>'+
    '<fieldset class="field"><legend>개점 지역</legend><div class="city-list">'+options('city',Object.keys(CITIES),city)+'</div></fieldset>'+
    '<fieldset class="field"><legend>상권</legend><div class="city-list areas">'+options('district',['의원 앞','주택가'],district)+'</div></fieldset></form>'+
    '<small>Google 계정으로 저장하면 다른 플레이어가 약국 이름과 영업 현황을 볼 수 있어요.</small>';
}
function guideCard(k){
  const d=DRUGS[k];if(!d)return '';
  return title(esc(d.name),esc(d.type)+' · '+esc(d.form))+
  '<div class="list">'+[['주성분',d.ingredient],['단위당 함량',d.strength],['대표 효능',d.use],['확인할 점',d.caution],['보관',d.storage]].map(([l,v])=>row(l,esc(v))).join('')+'</div>'+
  '<p><a class="source" href="'+esc(d.source)+'" target="_blank" rel="noopener">식약처 품목 '+esc(d.code)+' 원문 ↗</a></p><small>'+CATALOG_DATE+' · '+CATALOG_REVIEW+'</small>';
}
function drawGuestList(line){
  const list=$('#guest-list');
  for(const item of [...list.children])if(!s.queue[item.dataset.guest])item.remove();
  line.forEach((guest,index)=>{
    let item=list.children[index];
    if(item?.dataset.guest!==guest.id){
      item=[...list.children].find(b=>b.dataset.guest===guest.id)||document.createElement('button');
      item.type='button';item.className='choice';item.dataset.guest=guest.id;item.dataset.act='guest:'+guest.id;
      list.insertBefore(item,list.children[index]||null);
    }
    const label=(index+1)+'번 '+(guest.replyAt>Date.now()?'회신 대기':labels[caseFor(guest).kind]);
    if(item.textContent!==label)item.textContent=label;
    item.setAttribute('aria-pressed',String(guest.id===active));
  });
}
function counter(){
  const all=guests(s);if(!s.queue[active])active=all[0]?.id;
  drawGuestList(all);
  const g=s.queue[active];if(!g)return title('접수대','다음 손님을 기다리고 있어요.');
  const c=caseFor(g),step=c.steps[g.step],wait=g.replyAt>Date.now(),d=GOODS[c.drug];
  const draft=answers.get(g.id);
  $('#sheet-label').textContent=(all.findIndex(q=>q.id===g.id)+1)+'번 '+labels[c.kind]+(step?' · 질문 '+(g.step+1)+'/'+c.steps.length:'');
  $('#consult-footer').hidden=wait;
  $('#consult-submit').disabled=busy||(!!step&&draft?.value==null);
  $('#consult-submit').textContent=step?'답변 확인':c.kind==='consult'?'상담 마치기':d.name+' 건네기';
  $('#consult-feedback').textContent=draft?.retry?'다른 답을 골라 다시 확인해 주세요.':'';
  const learning=c.id===CASES[0].id?['tylenol','geborin']:[c.drug];
  const details=learning.filter(k=>DRUGS[k]).map(k=>{const v=DRUGS[k];return '<details class="label-card"><summary>'+esc(v.name)+' 라벨 보기</summary><p>'+esc(v.ingredient)+' · '+esc(v.strength)+'</p><p>'+esc(v.form)+' · '+esc(v.caution)+'</p><p>'+esc(v.storage)+'</p></details>';}).join('');
  return title(esc(c.name),esc(c.question))+details+
    (draft?.note?'<p class="notice">'+esc(draft.note)+'</p>':'')+
    (wait?'<div class="notice">의원에 문의했어요. '+koreanTime(g.replyAt)+' 회신 예정 · 기다리는 동안 다른 손님을 받을 수 있어요.</div>':step?
    '<form id="consult-form" data-guest="'+esc(g.id)+'" data-step="'+g.step+'"><fieldset class="field"><legend>'+esc(step.prompt)+'</legend><div class="options">'+step.options.map((opt,i)=>'<label class="option"><input type="radio" name="answer" value="'+i+'" required><span>'+esc(opt)+'</span></label>').join('')+'</div></fieldset></form>':
    '<form id="consult-form" data-guest="'+esc(g.id)+'" data-step="'+g.step+'"><p>'+esc(c.guide)+'</p></form>');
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
function neighbors(){
  const heading=title('다른 약국 보기','약국을 골라 매장을 방문해 보세요.');
  if(listError)return heading+'<p>'+listError+'</p>'+button('reloadList','다시 불러오기');
  if(!listing)return heading+'<p role="status">방문할 약국을 찾고 있어요…</p>';
  const cards=listing.shops.filter(([owner])=>owner!==state.user?.uid);
  return heading+(cards.length?'<div class="list">'+cards.map(([owner,card])=>row(esc(card.name),
    esc(card.city)+' · '+esc(card.district)+' · 선반 '+card.level+'단계',button('visit:'+owner,'방문하기'))).join('')+'</div>':
    '<p>아직 방문할 다른 약국이 없어요. 다른 플레이어가 Google 계정으로 약국을 저장하면 여기에 표시돼요.</p>')+
    '<div class="choice-row">'+(pageCursors.length>1?button('prevList','이전 목록'):'')+(listing.next?button('nextList','다음 목록'):'')+'</div>';
}
function draw(){
  if(paint){cancelAnimationFrame(paint);paint=0;}
  loadWeather(s?.city||city);drawSky();
  const setup=!s&&!state.choice,locked=setup||!!state.choice;
  $('#guest-list').hidden=locked||tab!=='counter';
  $('#consult-footer').hidden=true;
  $('.play-layout').classList.toggle('welcome',locked);
  $('#desk').hidden=!locked&&!tab;
  $('#dock').hidden=locked||!!visiting;
  $('#visit-actions').hidden=!visiting||locked;
  $('#sheet-bar').hidden=locked||!tab;
  $('#sheet-label').textContent=tabs[tab]||'';
  for(const item of $('#dock').children)item.setAttribute('aria-expanded',String(item.dataset.act==='tab:'+tab));
  $('#open-footer').hidden=!setup;
  $('#open-shop').disabled=!state.ready||opening;
  $('#open-shop').textContent=opening?'약국을 여는 중…':state.ready?'약국 개점하기':'저장한 약국 확인 중…';
  $('#account').textContent=state.user?'내 계정':'Google 로그인';
  $('#status').textContent=notice||(setup&&state.user&&!state.ready?state.status:'');
  let html;
  if(state.choice)html=title('이어갈 약국 선택','선택 전 진행은 기기에 복구 사본으로 보관해요.')+
    [ ['local','이 기기',state.choice.local],['cloud','계정',state.choice.cloud.game] ].map(([k,l,g])=>button('choose:'+k,l+' · '+esc(g.name)+' · '+esc(g.city)+' · '+dateKey(g.updated)+' '+koreanTime(g.updated),'secondary')).join('');
  else if(!s){if($('#opening-form'))return;html=welcome();}
  else html=tab?({counter,shelf:inventory,order:ordering,ledger,guide,neighbors}[tab])():'';
  const content=$('#content');
  if(content.dataset.mark!==html){
    const formFocus=document.activeElement?.id==='shop-name',pos=formFocus?$('#shop-name').selectionStart:0;
    const openLabels=[...content.querySelectorAll('details[open] summary')].map(x=>x.textContent);
    content.innerHTML=html;content.dataset.mark=html;
    for(const summary of content.querySelectorAll('summary'))if(openLabels.includes(summary.textContent))summary.parentElement.open=true;
    if(formFocus&&$('#shop-name')){$('#shop-name').focus({preventScroll:true});$('#shop-name').setSelectionRange(pos,pos);}
  }
  if(!locked&&tab==='counter'){
    const picked=answers.get(active)?.value;
    for(const radio of document.querySelectorAll('#consult-form input'))radio.checked=Number(radio.value)===picked;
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
  const [op,arg]=key.split(':');
  if(op==='close')return closePanel();
  if(op==='tab'&&s&&!visiting&&!state.choice)return tab===arg?closePanel():openTab(arg);
  if(op==='directory'&&visiting)return openTab('neighbors');
  if(op==='home'&&visiting)return closePanel();
  if(op==='visit'&&tab==='neighbors'){
    const card=listing?.shops.find(([owner])=>owner===arg&&owner!==state.user?.uid)?.[1];
    if(card){history.replaceState({pharmacy:s.id,card,tab:''},'');setView('',card);}
    return;
  }
  if(['nextList','prevList','reloadList'].includes(op)&&tab==='neighbors'){
    if(op==='nextList'&&listing?.next)pageCursors.push(listing.next);
    if(op==='prevList'&&pageCursors.length>1)pageCursors.pop();
    $('.sheet-scroll').scrollTop=0;readDirectory();return draw();
  }
  if(visiting&&!['login','logout','backup','choose'].includes(op))return;
  if(op==='guest'&&tab==='counter'&&s?.queue[arg]){active=arg;notice='';return draw();}
  if(busy)return;
  if(op==='drug')drug=arg;if(op==='guideList')drug='';if(op==='inspect')shipment=arg;
  notice='';
  if(['drug','guideList','inspect'].includes(op))return draw();
  busy=true;
  try{
    if(op==='login'){const p=login();$('#account-dialog').close();await p;}
    else if(op==='logout'){await logout();$('#account-dialog').close();}
    else if(op==='backup')await downloadBackup();
    else if(op==='choose')await choose(arg);
    else if(op==='open'){
      opening=true;draw();
      await action('open',{name:name.trim()||'우리동네약국',city,district});
      notice='개점했어요. 접수에서 첫 손님을 만나세요.';
    }
    else if(op==='answer'){
      const g=s.queue[active],step=caseFor(g).steps[g.step],value=Number(arg);
      if(value!==step.answer){
        answers.set(g.id,{step:g.step,value,retry:true,note:step.why});
        return;
      }
      $('#consult-submit').disabled=true;
      await action('answer',{guest:g.id,step:g.step,answer:value});
      answers.set(g.id,{step:g.step+1,note:step.why});
    }else if(op==='finish'){
      $('#consult-submit').disabled=true;
      await action('finish',{guest:active,wet:wet()});
      notice='손님 응대를 마쳤어요.';
    }
    else if(op==='order'){await action('order',{drug:arg,qty:3});notice='3개를 발주했어요.';}
    else if(op==='receive'){await action('receive',{order:shipment,place:arg});shipment='';notice='입고를 완료했어요.';}
    else if(op==='slot')await action('slot',{drug:arg});
    else if(op==='recall'||op==='clearLot')await action(op,{lot:arg});
    else if(op==='upgrade')await action('upgrade',{level:s.level});
  }catch(e){notice=String(e.code||'').startsWith('auth/')?({'auth/popup-closed-by-user':'로그인 창이 닫혔어요. 다시 로그인할 수 있어요.','auth/popup-blocked':'팝업을 허용한 뒤 다시 눌러 주세요.'}[e.code]||'Google 로그인에 실패했어요. '+e.code):e.message;}
  finally{busy=false;opening=false;draw();}
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(el)clicked(el.dataset.act);});
$('#account').onclick=()=>state.user?accountDialog():clicked('login');
document.addEventListener('input',e=>{if(e.target.id==='shop-name')name=e.target.value;});
document.addEventListener('change',e=>{
  if(e.target.form?.id==='consult-form'){
    const form=e.target.form,g=s?.queue[active];
    if(form.dataset.guest!==active||Number(form.dataset.step)!==g?.step)return;
    const previous=answers.get(active);
    answers.set(active,{step:g.step,value:Number(e.target.value),note:previous?.note});
    $('#consult-feedback').textContent='';
    $('#consult-submit').disabled=busy;
    return;
  }
  if(e.target.form?.id!=='opening-form')return;
  if(e.target.name==='city')city=e.target.value;
  if(e.target.name==='district')district=e.target.value;
  draw();
});
document.addEventListener('submit',e=>{
  if(e.target.id==='consult-form'){
    e.preventDefault();
    const form=e.target,g=s?.queue[active];
    if(!g||busy||tab!=='counter'||state.choice||form.dataset.guest!==g.id||Number(form.dataset.step)!==g.step)return;
    const selected=new FormData(form).get('answer');
    if(!caseFor(g).steps[g.step])clicked('finish');
    else if(selected!==null)clicked('answer:'+selected);
    return;
  }
  if(e.target.id!=='opening-form')return;
  e.preventDefault();
  if(!state.ready||opening)return;
  name=$('#shop-name').value;
  clicked('open');
});
startStorage(refresh);draw();
requestAnimationFrame(()=>setTimeout(async()=>{
  try{
    const {mountScene}=await import('./scene.js');
    scene=mountScene($('#scene'),{onPick(k,guestIndex){
      if(!s||state.choice||visiting)return;
      if(guestIndex!=null)active=guests(s)[guestIndex]?.id||active;
      openTab(k);
    }});
    drawSky();
  }catch{ /* The store image and game menus remain usable without the 3D renderer. */ }
},0));
if(import.meta.env.PROD && 'serviceWorker' in navigator){
  const workers=navigator.serviceWorker;
  const build=document.querySelector('meta[name="pharmacy-release"]')?.content;
  const updateButton=$('#new-release');
  const askVersion=()=>workers.controller?.postMessage('pharmacy-release');
  workers.addEventListener('message',event=>{
    if(event.source!==workers.controller||!event.data?.release||event.data.release===build)return;
    if(state.ready&&!s&&!busy&&!name&&city==='서울'&&district==='의원 앞')location.reload();
    else updateButton.hidden=false;
  });
  updateButton.onclick=()=>{if(!busy)location.reload();};
  workers.addEventListener('controllerchange',askVersion);
  askVersion();
  window.addEventListener('load',async()=>{
    try{
      const registration=await workers.register('./sw.js',{updateViaCache:'none'});
      let lastCheck=0;
      function checkUpdate(){
        if(document.hidden||!navigator.onLine||Date.now()-lastCheck<60000)return;
        lastCheck=Date.now();
        registration.update().catch(()=>{});
        askVersion();
      }
      checkUpdate();
      document.addEventListener('visibilitychange',checkUpdate);
      window.addEventListener('online',checkUpdate);
    }catch{ /* The game also runs when offline installation is unavailable. */ }
  });
}
setInterval(async()=>{
  if(document.hidden||busy||clockPending)return;
  if(s&&!state.choice&&(s.day!==dateKey(Date.now())||(s.nextGuest<=Date.now()&&guests(s).length<4))){
    clockPending=true;try{await action('clock',{wet:wet()});}catch(e){notice=e.message;}finally{clockPending=false;}
  }
  if(s && (tab==='counter'||tab==='order'))draw();else{loadWeather(s?.city||city);drawSky();}
},3000);

