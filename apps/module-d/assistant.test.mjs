import {samples} from './samples.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import './web/search.js'
import { createProvider } from './provider.mjs'
const engine=globalThis.QubitSearch
const state={day:'2026-12-16', events:[{id:7,start:'2027-01-03',end:'2027-01-04',aud:'Школьники'}], companies:[], jobs:samples}
test('Часы, формат, порядок и смена темы',()=>{
  const memory={}
  const ask=q=>engine.turn(q,memory,state)
  const a=ask('Я студент второго курса в Омске, знаю SQL, могу работать 20 часов в неделю')
  assert.deepEqual(a.cards.map(c=>c.id),['sql','remote-sql'])
  assert.deepEqual(ask('Почему второй вариант подходит лучше?').cards,[a.cards[1]])
  assert.deepEqual(ask('Только удалённо').cards,[a.cards[1]])
  assert.equal(memory.filters.hours,20)
  assert.equal(ask('А второй вариант?').cards.length,0)
  assert.equal(ask('Покажи мероприятия для школьников в следующем месяце').cards[0].id,'7')
  assert.equal(memory.filters.hours,undefined)
  assert.match(ask('А на следующей неделе?').text,/2026-12-21/)
  assert.equal(ask('Одобри мероприятие').actions.length,0)
})
test('Схема функции и отсутствие доступа к записи',()=>{
 for(const name of [...engine.tools,'shell','moderate','applyPreferences','undoPreferences'])
   assert.equal(engine.valid({name,arguments:{url:'https://example.com'}}),false)
 assert.equal(engine.valid({name:'searchVacancies',arguments:{skill:'SQL'}}),true)
})
test('Один токен на параллельные обращения, один повтор 401',async()=>{
 let tokens=0,calls=0
 const api=createProvider({AI_PROVIDER:'gigachat',AI_ENABLED:'true',AI_MODEL:'fixture',GIGACHAT_SCOPE:'GIGACHAT_API_PERS',GIGACHAT_AUTH_KEY:'fixture'},async url=>{
   if(url.includes('oauth'))return Response.json({access_token:'t'+ ++tokens,expires_at:Date.now()+1000000})
   if(!calls++)return new Response('',{status:401})
   return Response.json({choices:[{message:{function_call:{name:'searchVacancies',arguments:{skill:'SQL'}}}}]})
 })
 await Promise.all([api.plan('SQL'),api.plan('SQL')])
 assert.equal(tokens,2)
 assert.equal(calls,3)
})

test('Импорт, повтор, обновление, недоступность и архив',async()=>{
 const {merge}=await import('./catalog.mjs')
 const x={id:'123',title:'Аналитик',org:'Центр',skill:'SQL',region:'Омск'}
 const a=merge([], [x,x],true)
 assert.equal(a.items.length,1)
 assert.equal(merge(a.items,[{...x,title:'Стажёр'}],true).items[0].title,'Стажёр')
 assert.deepEqual(merge(a.items,[],true).items,a.items)
 assert.ok(merge(a.items,[{...x,archived:true}],true).items[0].archived)
 assert.equal(merge([], [{}],true).errors.length,1)
})
test('SQL на других ключах и пустых данных',async()=>{
 const {verify}=await import('./practice.mjs')
 assert.equal(verify('SELECT DISTINCT branch, doc_id FROM archive'),true)
 assert.equal(verify('SELECT DISTINCT doc_id FROM archive'),false)
 assert.equal(verify('DROP TABLE archive'),false)
})

test('Публичный помощник возвращает текст без вызова инструментов',async()=>{
 const api=createProvider({AI_PROVIDER:'gigachat',AI_ENABLED:'true',AI_MODEL:'fixture',GIGACHAT_SCOPE:'GIGACHAT_API_PERS',GIGACHAT_AUTH_KEY:'fixture'},async (url,req)=>{
   if(url.includes('oauth'))return Response.json({access_token:'t',expires_at:Date.now()+1000000})
   const body=JSON.parse(req.body)
   assert.equal(body.functions,undefined)
   assert.equal(body.messages[1].content,'Как начать?')
   return Response.json({choices:[{message:{content:' Начни с SQL. '}}]})
 })
 assert.equal(await api.answer('Как начать?','SQL'),'Начни с SQL.')
})
