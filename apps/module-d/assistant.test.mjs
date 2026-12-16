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
test('Только владелец может вызывать Sol. Другие роли не доходят до процесса',async()=>{
 let calls=0
 const api=createProvider({AI_PROVIDER:'codex',AI_ENABLED:'true'},async data=>{
   calls++
   assert.deepEqual(data,{message:'SQL'})
   return ' Пример SQL '
 })
 for(const user of [null,{role:'student',login:'admin'},{role:'admin',login:'other'},{role:'partner',login:'partner'}]){
   await assert.rejects(api.answer(user,{message:'SQL'}),/disabled/)
 }
 assert.equal(calls,0)
 assert.equal(await api.answer({role:'admin',login:'admin'},{message:'SQL'}),'Пример SQL')
 assert.equal(calls,1)
 assert.equal(api.status,'verified')
})
test('Контекст ограничен полями поиска и тремя идентификаторами',()=>{
 const context=engine.context({type:'event',filters:{audience:'студ',token:'hidden',period:'yesterday',hours:130},
   offset:-2,last:Array(30).fill({type:'event',id:'7',password:'no'}),user:'not allowed'})
 assert.deepEqual(context,{type:'event',filters:{audience:'студ'},offset:0,last:Array(3).fill({type:'event',id:'7'})})
 assert.deepEqual(engine.context({type:'__proto__'}),{})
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

test('В пустой подборке стажировок доступен переход к вакансиям',()=>{
 const result=engine.turn('Найди стажировку',{}, {...state,jobs:[]})
 assert.equal(result.cards.length,0)
 assert.equal(result.actions[0].target,'jobs')
})
