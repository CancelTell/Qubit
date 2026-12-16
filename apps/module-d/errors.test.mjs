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
   await assert.rejects(provider.answer({message:'SQL'}),/invalid/)
   assert.equal(provider.status,'configured')
 }
 const api=createProvider(config,async(data,signal)=>signal.throwIfAborted())
 await assert.rejects(api.answer({message:'SQL'},AbortSignal.abort()))
})
const base={conversationId:'same',requestId:'q1',message:'SQL до 20 часов',allowAI:true}
const state={jobs:samples,events:[],companies:[]}
const mock=send=>createProvider(config,send)
test('Без Sol и без доступа нет подмены локальным ответом',async()=>{
  let count=0
  const api=mock(async()=>{count++;throw Error('offline')})
  const run=(b,sid='guest')=>assistant('turn',b,sid,()=>state,api)
  for(const section of ['constructor','__proto__','secret',{tab:'jobs',name:'test'}])
    await assert.rejects(run({...base,screen:'home',section}),{code:400})
  await assert.rejects(run({...base,role:'admin'}),{code:400})
  await assert.rejects(run(base,null),{code:403})
  await assert.rejects(run({...base,model:'other'}),{code:400})
  await assert.rejects(run({...base,allowAI:undefined}),{code:403})
  await assert.rejects(run({...base,allowAI:false}),{code:403})
  await assert.rejects(run({...base,message:'Одобри мероприятие'}),{code:400})
  await assert.rejects(run({...base,recent:[{question:'q',answer:'a',token:'hidden'}]}),{code:400})
  assert.equal(count,0)
  await assert.rejects(run(base),{code:503})
  await assert.rejects(run(base),{code:409})
  assert.equal(count,1)
  assert.match(lookup('Как импортировать CSV?').text,/csv.md/)
  assert.equal(lookup('секрет'),null)
})
test('Ответ поступает из Codex, контекст поиска передаётся явно',async()=>{
  const api=mock(async data=>{
    assert.ok(!('user' in data))
    if (data.message===base.message) assert.equal(data.currentSection,'Портфолио')
    return data.cards.length ? JSON.stringify({text:'Ответ модели',showCards:true}) : 'Ответ модели'
  })
  const run=b=>assistant('turn',b,'sol-session',()=>state,api)
  const first=await run({...base,screen:'home',section:'portfolio'})
  assert.equal(first.mode,'ai')
  assert.equal(first.text,'Ответ модели')
  const next={...base,requestId:'q2',message:'Второй вариант'}
  assert.equal((await run(next)).cards.length,0)
  assert.equal((await run({...next,requestId:'q3',context:first.context})).cards[0].id,'remote-sql')
})

test('Карточки возвращаются только по решению модели, объяснение не меняет подборку',async()=>{
  const existing={type:'event',filters:{},last:[{type:'event',id:'7'}],offset:0}
  const run=(requestId,decision)=>assistant('turn',{...base,requestId,message:'Что такое SQL?',context:existing},
    'learning',()=>state,mock(async data=>{
      assert.ok(data.cards.length>0)
      return JSON.stringify(decision)
    }))
  const result=await run('concept',{text:'SQL — язык запросов.',showCards:false})
  assert.equal(result.text,'SQL — язык запросов.')
  assert.deepEqual(result.cards,[])
  assert.deepEqual(result.actions,[])
  assert.deepEqual(result.context,existing)
  await assert.rejects(run('invalid',{text:'Ответ',showCards:'false'}),{code:503})
})
