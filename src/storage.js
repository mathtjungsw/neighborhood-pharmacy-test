import { openDB } from 'idb';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, connectAuthEmulator } from 'firebase/auth';
import config from './firebase-public.json';
import { apply, normalize, createShop, WEATHER_LOCATIONS } from './engine.js';

const emulate = import.meta.env.DEV && location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('emulator');
const project=emulate?{...config,projectId:'demo-pharmacy',apiKey:'demo-key',databaseURL:'https://demo-pharmacy-default-rtdb.firebaseio.com'}:config;
const app=initializeApp(project),auth=getAuth(app);
if(emulate)connectAuthEmulator(auth,'http://127.0.0.1:9599',{disableWarnings:true});
const db=openDB('dongne-pharmacy-'+project.projectId,1,{upgrade(d){d.createObjectStore('saves');}});
const empty=()=>({device:'d'+crypto.randomUUID(),seq:0,rev:0,base:null,current:null,pending:[]});
let owner='guest',user=null,ready=false,working=false,timer,notify=()=>{},message='',choice=null;
let checkedAccount=null,lastCheck=0,scheduledAt=Infinity,syncAgain=false;
let serial=Promise.resolve();
const ordered=fn=>{const next=serial.then(fn);serial=next.catch(()=>{});return next;};
async function mutate(key,fn){
  const d=await db,tx=d.transaction('saves','readwrite'),store=tx.store;
  const record=await store.get(key)||empty();
  const value=fn(record);
  await store.put(record,key);await tx.done;return value;
}
const read=async key=>(await db).get('saves',key);
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('dongne-'+project.projectId):null;
const changed=record=>{notify(record?describe(record):undefined);channel?.postMessage(owner);};
channel?.addEventListener('message',e=>{if(e.data===owner)notify();});
function schedule(delay=650){
  if(!user)return;
  const due=Date.now()+delay;
  if(due>=scheduledAt)return;
  clearTimeout(timer);
  scheduledAt=due;
  timer=setTimeout(()=>{
    scheduledAt=Infinity;
    if(working)syncAgain=true;
    else sync();
  },delay);
}
function databaseURL(path){
  const origin=emulate?'http://127.0.0.1:9500':project.databaseURL;
  const url=new URL(path+'.json',origin);
  if(emulate)url.searchParams.set('ns','demo-pharmacy-default-rtdb');
  return url;
}
async function request(key,path,patch){
  const identity=auth.currentUser;
  if(identity?.uid!==key)throw Error('로그인 상태가 변경되었습니다.');
  const url=databaseURL(path);
  url.searchParams.set('auth',await identity.getIdToken());
  if(patch)url.searchParams.set('print','silent');
  const res=await fetch(url,{method:patch?'PATCH':'GET',cache:'no-store',signal:AbortSignal.timeout(8000),
    headers:patch?{'Content-Type':'application/json'}:{},body:patch?JSON.stringify(patch):undefined});
  if(!res.ok)throw Error('저장 서버 응답 '+res.status);
  return patch?null:res.json();
}
const cloud=(key,field='',patch)=>request(key,'/players/'+encodeURIComponent(key)+field,patch);
function publicCard({name,city,district,level,total,opened}){
  return {name,city,district,level,total,opened};
}
async function commit(key,patch,card){
  if(!card)return cloud(key,'',patch);
  const updates=Object.fromEntries(Object.entries(patch).map(([path,value])=>['players/'+key+'/'+path,value]));
  updates['shops/'+key]=card;
  await request(key,'/',updates);
}
const directoryPages=new Map(),directoryRequests=new Map();
export async function listShops(cursor=''){
  const cached=directoryPages.get(cursor);
  if(cached&&Date.now()-cached.time<60000)return cached.page;
  if(directoryRequests.has(cursor))return directoryRequests.get(cursor);
  const task=(async()=>{
    const url=databaseURL('/shops');
    url.searchParams.set('orderBy',JSON.stringify('$key'));
    url.searchParams.set('limitToFirst','13');
    if(cursor)url.searchParams.set('startAt',JSON.stringify(cursor));
    const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error('방문 목록을 불러올 수 없어요.');
    const cards=Object.entries(await response.json()||{}).sort(([a],[b])=>a<b?-1:a>b?1:0);
    const page={shops:cards.slice(0,12),next:cards[12]?.[0]||''};
    if(directoryPages.size>=8)directoryPages.delete(directoryPages.keys().next().value);
    directoryPages.set(cursor,{time:Date.now(),page});
    return page;
  })();
  directoryRequests.set(cursor,task);
  try{return await task;}finally{directoryRequests.delete(cursor);}
}
function delta(prev,next,path,patch){
  if(JSON.stringify(prev)===JSON.stringify(next))return;
  if(prev && next && typeof prev==='object'&&typeof next==='object'){
    for(const k of new Set([...Object.keys(prev),...Object.keys(next)]))delta(prev[k],next[k],path+'/'+k,patch);
  }else patch[path]=next??null;
}
function reapply(base,operations){
  let state=base;
  const failed=[];
  for(const entry of operations){
    try{
      if(entry.action.type==='adopt'){if(state && state.id!==entry.action.state.id)throw Error('서로 다른 약국입니다.');if(!state)state=entry.action.state;}
      else if(!state&&entry.action.type==='open')state=createShop(entry.action,entry.action.at,entry.action.id,WEATHER_LOCATIONS);
      else state=apply(state,entry.action);
    }catch(e){failed.push(e.message);}
  }return {state,failed};
}
async function sync(){
  if(!user||!ready||!navigator.onLine||choice||working)return;
  const key=owner;
  working=true;notify();
  try{
    const record=await read(key)||empty();
    let head;
    if(record.base){
      const rev=await cloud(key,'/rev')||0;
      head=rev===record.rev?{rev,game:record.base,seqs:record.seqs||{},listing:record.listing}:rev?await cloud(key):null;
    }else{
      head=await cloud(key);
    }
    if(key!==owner)return;
    lastCheck=Date.now();
    if(head?.listing===1&&head.rev===record.rev&&!record.pending.length&&!record.candidate){
      checkedAccount=key;message='계정 저장 완료';return;
    }
    if(head?.game)head.game=normalize(head.game);
    const importingGuest=!record.base && record.pending.some(e=>e.action.type==='adopt') && !head?.seqs?.[record.device];
    if(head?.game && record.current && (head.game.id!==record.current.id || (importingGuest && head.game.updated!==record.current.updated))){
      choice={key,cloud:head,local:record.current};message='두 약국 중 이어갈 곳을 골라 주세요.';return;
    }
    const seen=head?.seqs?.[record.device]||0;
    const pending=record.pending.filter(e=>e.seq>seen);
    const {state,failed}=reapply(head?.game||null,pending);
    if(state&&(pending.length||head?.listing!==1)){
      const patch={rev:(head?.rev||0)+1},seqs={...head?.seqs};
      if(pending.length){seqs[record.device]=pending.at(-1).seq;patch['seqs/'+record.device]=seqs[record.device];}
      const card=publicCard(state);
      const publish=head?.listing!==1||JSON.stringify(card)!==JSON.stringify(publicCard(head.game));
      if(head?.listing!==1)patch.listing=1;
      delta(head?.game,state,'game',patch);
      await commit(key,patch,publish?card:null);
      head={rev:patch.rev,game:state,seqs,listing:1};
    }
    if(head){
      await mutate(key,r=>{
        if(r.rev>head.rev)return;
        if(failed.length){r.backup=r.current;r.warning=failed[0];}
        r.base=head.game;r.rev=head.rev;r.seqs=head.seqs;r.listing=head.listing;
        r.pending=r.pending.filter(e=>e.seq>(head.seqs?.[r.device]||0));
        r.current=reapply(head.game,r.pending).state;
      });
    }
    checkedAccount=key;
    const latest=await read(key);
    if(key===owner && latest?.candidate && head?.game && !latest.pending.length){
      choice={key,cloud:head,local:latest.candidate};message='이 기기의 게스트 약국과 계정 진행 중 이어갈 곳을 고르세요.';
    }else if(latest?.pending.length)schedule(150);
    message=failed.length?'겹친 작업 보류 · '+failed[0]:'계정 저장 완료';
  }catch(e){message=navigator.onLine?'기기에 저장됨 · 서버 동기화 재시도 중':'오프라인 · 기기에 저장됨';schedule(12000);}
  finally{
    working=false;changed();
    if(syncAgain||key!==owner)schedule(50);
    syncAgain=false;
  }
}
export function startStorage(listener){
  notify=listener;
  onAuthStateChanged(auth,account=>ordered(async()=>{
    ready=false;user=account;owner=account?.uid||'guest';choice=null;message='';checkedAccount=null;
    if(account){
      const old=await read(owner),guest=await read('guest');
      const guestTag=guest?.current && guest.current.id+'_'+guest.current.updated;
      if(guestTag && old?.guestTag!==guestTag){
        await mutate(owner,r=>{
          if(!r.current){r.current=guest.current;r.pending.push({seq:++r.seq,action:{type:'adopt',state:guest.current}});}
          else if(r.current.id!==guest.current.id||guest.current.updated!==r.current.updated)r.candidate=guest.current;
          r.guestTag=guestTag;
        });
      }
    }
    ready=true;changed();if(account)schedule(10);
  }).catch(e=>{message='기기 저장소를 열 수 없습니다. '+e.message;notify();}));
  window.addEventListener('online',()=>schedule(10));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastCheck>30000)schedule(50);});
  setInterval(()=>{if(user&&!document.hidden&&!working&&Date.now()-lastCheck>=300000)schedule(100);},300000);
}
function describe(record,key=owner){
  return {game:record?.current||null,user,ready:ready&&(!user||checkedAccount===key),choice,hasBackup:!!record?.backup,warning:record?.warning,
    status:!user?'이 기기에 저장':!record?.current&&checkedAccount!==key?
      (navigator.onLine?(message||'계정에 저장한 약국을 확인하고 있어요.'):'인터넷에 연결하면 계정 약국을 확인할 수 있어요.'):
      working?'계정 동기화 중':record?.pending.length?(navigator.onLine?'기기에 저장됨 · 동기화 대기':'오프라인 · 기기에 저장됨'):(message||'계정 연결됨')};
}
export async function snapshot(){
  const key=owner,record=await read(key);
  return key===owner?describe(record,key):snapshot();
}
export function action(type,data={}){
  return ordered(async()=>{
    if(!ready||choice||(type==='open'&&user&&checkedAccount!==owner))throw Error('기존 약국을 확인하고 있어요. 잠시 후 다시 시도해 주세요.');
    const key=owner;
    const record=await mutate(key,r=>{
      const a={...data,type,id:'a'+crypto.randomUUID(),at:Date.now(),shop:r.current?.id||null};
      r.current=apply(r.current,a);if(user)r.pending.push({seq:++r.seq,action:a});
      return r;
    });
    changed(record);schedule();
  });
}
export function choose(which){
  return ordered(async()=>{
    if(!choice||choice.key!==owner)return;
    const c=choice,head=await cloud(owner);
    if(!head||c.cloud.rev!==head.rev){choice=null;await sync();throw Error('다른 기기의 저장이 변경되었습니다. 다시 골라 주세요.');}
    if(which==='local'){
      const nextRev=head.rev+1;
      await commit(owner,{game:c.local,rev:nextRev,seqs:null,listing:1},publicCard(c.local));
      await mutate(owner,r=>{delete r.candidate;r.backup=head.game;r.base=c.local;r.current=c.local;r.rev=nextRev;r.pending=[];r.seqs={};r.listing=1;r.warning='선택 전 계정 약국 사본을 보관했습니다.';});
    }else{
      await mutate(owner,r=>{r.backup=c.local;delete r.candidate;r.base=normalize(head.game);r.current=r.base;r.rev=head.rev;r.pending=[];r.seqs=head.seqs||{};r.listing=head.listing;r.warning='이 기기의 이전 약국 사본을 보관했습니다.';});
    }
    choice=null;checkedAccount=owner;message='계정 저장 완료';changed();schedule();
  });
}
export async function downloadBackup(){
  const r=await read(owner);if(!r?.backup)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(r.backup,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='동네약국-복구사본.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export const login=()=>signInWithPopup(auth,new GoogleAuthProvider());
export const logout=async()=>{await ordered(sync);await signOut(auth);};

