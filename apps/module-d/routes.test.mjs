import test from 'node:test'
import assert from 'node:assert/strict'
import './web/settings.js'
import {assistant} from './turn.mjs'
import './web/routes.js'

const {direct,parse}=QubitRoutes
test('Кубит различает переход, соседнее окно и вопрос',()=>{
  for(const [request,id] of [
    ['Кубит, открой вкладку «Стажировки», пожалуйста','internships'],
    ['Перейди в мои отклики','responses'],
    ['Перейди к моим откликам','responses'],
    ['Открой календарь мероприятий','calendar'],
    ['Покажи вакансии рядом','beside.jobs'],
    ['Открой формулу рейтинга компаний','formula'],
    ['Открой второе окно','window.2'],
    ['Открой в соседнем окне редактор резюме','beside.resume'],
    ['Открой портфолио рядом','beside.portfolio'],
    ['В портфолио открой добавление проекта','newProject'],
    ['Покажи раздел мероприятий','events'],
    ['Открой вторую вакансию','job.2'],
    ['Переключись на следующее окно','nextWindow'],
    ['Вернись назад','back'],
  ]) assert.equal(direct(request),id,request)
  assert.equal(direct('Открой вторую карточку','internships'),'internship.2')
  assert.equal(direct('Открой первую','jobs'),'job.1')
  assert.equal(direct('Открой фильтры','events'),'eventFilters')
  assert.equal(direct('Открой вторую карточку'),undefined)
  assert.equal(direct('Перейди к вакансии номер 2'),'job.2')
  assert.equal(direct('Открой портфолио, пожалуйста, рядом'),'beside.portfolio')
  for(const q of ['Как открыть резюме?', 'Не открывай портфолио','Открой https://example.org','Покажи вакансии по SQL','Сравни две стажировки'])
    assert.equal(direct(q),undefined,q)
  for(const id of ['delete','exit','sent','http://example.org','__proto__','constructor','job.0','beside.settings','window.7',{}])
    assert.equal(parse(id),undefined)
})
const state=()=>({jobs:[],events:[],companies:[]})
async function run(message,navigation,other={}){
  return assistant('turn',{conversationId:'nav',requestId:'nav',allowAI:true,screen:'home',message,...other},crypto.randomUUID(),state,{
    status:'configured',answer:async()=>JSON.stringify({text:'Переход в раздел',emotion:'focused',showCards:false,navigation})
  })
}
test('Действие модели ограничено запросом и списком разрешённых экранов',async()=>{
  const q='Мне бы попасть туда, где можно собрать резюме'
  const result=await run(q,'resume')
  assert.equal(result.navigation,'resume')
  assert.equal((await run('Хочу открыть вкладку, где можно составить резюме','resume')).navigation,'resume')
  assert.deepEqual(result.cards,[])
  assert.deepEqual(result.actions,[])
  for(const [message,target,patch] of [[q,'delete'],['Как составить резюме?','resume'],['Не открывай вакансии','jobs'],[q,'resume',{excerpt:'текст'}]])
    assert.equal((await run(message,target,patch)).navigation,undefined)
})
