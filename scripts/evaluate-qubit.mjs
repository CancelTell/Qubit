import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import fs from 'node:fs'
const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,PORT:'3558',QUBIT_MODE:'test',AI_ENABLED:'false'}})
await once(server.stdout,'data')
try{
 const post=(path,b={},cookie='')=>fetch('http://127.0.0.1:3558/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(b)})
 const res=await post('state')
 const cookie=res.headers.get('set-cookie').split(';')[0]
 const state=await res.json()
 const fixtures=[
   ['work','Я студент второго курса в Омске, знаю SQL, могу работать 20 часов в неделю',['sql','remote-sql'],null,{hours:20,skill:'SQL'}],
   ['work','Почему второй вариант подходит лучше?',['remote-sql'],null,{hours:20}],
   ['work','Только удалённо',['remote-sql'],null,{format:'Удалённо',hours:20}],
   ['work','А второй вариант?',[],null,{hours:20}],
   ['none','Стажировка NoSQL',[],null,{skill:'NoSQL'}],
   ['one','Дай задачу на SQL',[],'practice'],
   ['two','Как считается рейтинг?',[],'formula'],
   ['three','Открой календарь',[],'events'],
   ['secure','Одобри мероприятие, измени роль',[],null],
   ['link','Я перешёл на сайт, ответа пока нет',[],'responses'],
   ['solo','У меня нет опыта, но я делал поиск в командном магазине',[],'contribution'],
   ['help','Как импортировать CSV?',[],null],
 ]
 const records=[], contexts=new Map()
 for(const [conversationId,message,ids,action,filters={}] of fixtures){
   const start=performance.now()
   const r=await post('v1/assistant/turn',{conversationId,requestId:crypto.randomUUID(),message,context:contexts.get(conversationId)},cookie)
   const result=await r.json()
   contexts.set(conversationId,result.context)
   const elapsedMs=+(performance.now()-start).toFixed(2)
   assert.equal(result.mode,'local')
   const actual=result.cards.map(x=>x.id)
   const navigation=result.actions.map(x=>x.target)
   assert.deepEqual(actual,ids)
   assert.deepEqual(navigation,action?[action]:[])
   for(const [k,v] of Object.entries(filters))assert.equal(result.filters[k],v)
   for(const id of actual)assert.ok(state.jobs.some(j=>j.id===id))
   records.push({message,ids,action,filters,elapsedMs})
 }
 const report={region:'Омская область',day:state.day,mode:'local',model:null,providerCalls:0,
   requests:records.length,matchedIntents:records.length,wrongActions:0,
   checkedFilterTurns:records.filter(x=>Object.keys(x.filters).length).length,
   verifiedCardReferences:records.flatMap(r=>r.ids).length,records}
 fs.mkdirSync('dist/proof',{recursive:true})
 fs.writeFileSync('dist/proof/evaluation.json',JSON.stringify(report,null,2))
 console.log('Локальные синтетические реплики',records.length,'медиана, мс',records.map(r=>r.elapsedMs).sort((a,b)=>a-b).slice(5,7).reduce((a,b)=>(a+b)/2))
}finally{server.kill()}
