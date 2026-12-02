import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {readFile} from 'node:fs/promises';
import {createShop} from '../src/engine.js';
const env=await initializeTestEnvironment({projectId:'demo-pharmacy-rules',database:{host:'127.0.0.1',port:9500,rules:await readFile(new URL('../database.rules.json',import.meta.url),'utf8')}});
try{
  const mine=env.authenticatedContext('operator-a').database().ref('players/operator-a');
  const other=env.authenticatedContext('operator-b').database().ref('players/operator-a');
  const guest=env.unauthenticatedContext().database().ref('players/operator-a');
  const game=createShop({name:'규칙검사',city:'창원',district:'주택가'},Date.now(),'sample');
  await env.clearDatabase();
  await assertSucceeds(mine.set({game,rev:1}));await assertSucceeds(mine.once('value'));
  await assertFails(guest.once('value'));await assertFails(other.once('value'));await assertFails(other.update({rev:2}));
  await assertSucceeds(mine.update({rev:2,'game/cash':4000}));
  await assertFails(mine.update({rev:2,'game/cash':5000}));await assertFails(mine.update({rev:3,'game/cash':-1}));
  await assertFails(mine.update({rev:3,'game/schema':42}));await assertFails(mine.remove());
  const root=mine.root,shops=guest.root.child('shops');
  let rev=2;
  for(const city of ['서울','거제','양산','통영','창원','부산','제주']){
    const card={name:game.name,city,district:game.district,opened:game.opened,level:1,total:0};
    await assertSucceeds(root.update({'players/operator-a/rev':++rev,'players/operator-a/game/city':city,'players/operator-a/listing':1,'shops/operator-a':card}));
  }
  await assertSucceeds(shops.orderByKey().limitToFirst(13).once('value'));
  await assertFails(shops.once('value'));await assertFails(shops.orderByKey().limitToFirst(14).once('value'));
  await assertFails(other.root.child('shops/operator-a/total').set(1));
  await assertFails(root.child('shops/operator-a').update({cash:4000}));
  await assertFails(root.child('shops/operator-a/total').set(2));
  await assertFails(mine.update({rev:rev+1,'game/city':'미등록'}));
  console.log('New and legacy cities, private saves, public projections, bounded lists and owner-only changes passed.');
}finally{await env.cleanup();}

