import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {readFile} from 'node:fs/promises';
import {createShop} from '../src/engine.js';
const env=await initializeTestEnvironment({projectId:'demo-pharmacy-rules',database:{host:'127.0.0.1',port:9500,rules:await readFile(new URL('../database.rules.json',import.meta.url),'utf8')}});
try{
  const mine=env.authenticatedContext('operator-a').database().ref('players/operator-a');
  const other=env.authenticatedContext('operator-b').database().ref('players/operator-a');
  const guest=env.unauthenticatedContext().database().ref('players/operator-a');
  const game=createShop({name:'규칙검사',city:'부산',district:'주택가'},Date.now(),'sample');
  await env.clearDatabase();
  await assertSucceeds(mine.set({game,rev:1}));await assertSucceeds(mine.once('value'));
  await assertFails(guest.once('value'));await assertFails(other.once('value'));await assertFails(other.update({rev:2}));
  await assertSucceeds(mine.update({rev:2,'game/cash':4000}));
  await assertFails(mine.update({rev:2,'game/cash':5000}));await assertFails(mine.update({rev:3,'game/cash':-1}));
  await assertFails(mine.update({rev:3,'game/schema':42}));await assertFails(mine.remove());
  console.log('Account isolation, revision conflicts, balance, schema and delete assertions passed.');
}finally{await env.cleanup();}

