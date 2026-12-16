import {samples} from './samples.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createProvider} from './provider.mjs'
import {lookup} from './knowledge.mjs'
import './web/settings.js'
import {assistant} from './turn.mjs'
const config={AI_PROVIDER:'gigachat',AI_ENABLED:'true',AI_MODEL:'fixture',GIGACHAT_SCOPE:'GIGACHAT_API_PERS',GIGACHAT_AUTH_KEY:'fixture'}
test('Отключение, нет параметров, 429, 5xx, JSON, инструмент и таймаут',async()=>{
 assert.equal(createProvider({}).status,'disabled')
 assert.equal(createProvider({AI_ENABLED:'true'}).status,'missing')
 for(const response of [new Response('',{status:429}),new Response('',{status:503}),new Response('!'),Response.json({choices:[{message:{function_call:{name:'delete',arguments:{}}}}]}),null]){
   const provider=createProvider(config,async(url,{signal})=>{
     if(url.includes('oauth'))return Response.json({access_token:'t',expires_at:Date.now()+1000000})
     if(response)return response
     return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))
   })
   const c=new AbortController()
   const timer=setTimeout(()=>c.abort(),40)
   await assert.rejects(provider.plan('SQL',c.signal))
   clearTimeout(timer)
   assert.equal(provider.status,'configured')
 }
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
test('Служебный id GigaChat не попадает в команду, лишние аргументы запрещены', async () => {
  const call = { id: crypto.randomUUID(), name: 'searchVacancies', arguments: { skill: 'SQL' } }
  const provider = createProvider(config, async url => url.includes('oauth')
    ? Response.json({ access_token: 'fixture', expires_at: Date.now() + 120000 })
    : Response.json({ choices: [{ message: { function_call: call } }] }))
  assert.deepEqual((await provider.plan('SQL')).call, {name: call.name, arguments: call.arguments})
  call.arguments.role = 'admin'
  await assert.rejects(provider.plan('SQL'), /invalid-tool/)
})
