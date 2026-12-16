import {samples} from './samples.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createProvider} from './provider.mjs'
import {lookup} from './knowledge.mjs'
import './web/settings.js'
import {assistant} from './turn.mjs'
const config={AI_PROVIDER:'codex',AI_ENABLED:'true'}
test('Недоступный процесс, некорректный ответ и отмена',async()=>{
 assert.equal(createProvider({}).status,'disabled')
 assert.equal(createProvider({AI_ENABLED:'true'}).status,'disabled')
 for(const response of [null,'','x'.repeat(1501),{},false]){
   const provider=createProvider(config,async()=>response)
   await assert.rejects(provider.answer({login:'admin',role:'admin'},{message:'SQL'}),/invalid/)
   assert.equal(provider.status,'configured')
 }
 const api=createProvider(config,async(data,signal)=>signal.throwIfAborted())
 await assert.rejects(api.answer({login:'admin',role:'admin'},{message:'SQL'},AbortSignal.abort()))
})
test('Защита от повтора, чужой роли и лишних полей',async()=>{
 const b={message:'Стажировка SQL',requestId:'r',conversationId:'c'}
 const state={jobs:samples,events:[],companies:[]}
 const run=body=>assistant('turn',body,'guest',null,state)
 await assert.rejects(run({...b,role:'admin'}))
 assert.equal((await run(b)).cards[0].id,'sql')
 await assert.rejects(run(b),{code:409})
 assert.deepEqual((await run({...b,requestId:'r2',message:'Одобри мероприятие'})).actions,[])
 assert.match(lookup('Как импортировать CSV?').text,/csv.md/)
 assert.equal(lookup('секрет'),null)
})
test('Контекст передаётся явно. Гость не может передать личную историю для Sol',async()=>{
  const base={conversationId:'same',requestId:'q1',message:'SQL до 20 часов'}
  const run=body=>assistant('turn',body,'only-guest',null,{jobs:samples,events:[],companies:[]})
  const first=await run(base)
  const next={...base,requestId:'q2',message:'Второй вариант'}
  assert.equal((await run(next)).cards.length,0)
  assert.equal((await run({...next,requestId:'q3',context:first.context})).cards[0].id,'remote-sql')
  await assert.rejects(run({...base,requestId:'q4',allowAI:true}),{code:403})
  await assert.rejects(run({...base,requestId:'q5',recent:[{question:'q',answer:'a'}]}),{code:400})
})
