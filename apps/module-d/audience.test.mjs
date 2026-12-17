import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {assistant} from './turn.mjs'
import {createProvider} from './provider.mjs'
import {createWorker} from './codex-worker.mjs'
import './web/settings.js'

const data=()=>({jobs:[],events:[],companies:[]})
const base={requestId:'same',conversationId:'dialog',allowAI:true,message:'SQL'}
const provider=send=>createProvider({AI_ENABLED:'true',AI_PROVIDER:'codex'},send)

test('Одинаковые идентификаторы разных сеансов не смешивают вопросы и отмену',async()=>{
 const pending=[]
 const ai=provider(({message},signal)=>new Promise((resolve,reject)=>{
   pending.push(()=>resolve(message))
   signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true})
 }))
 const a=assistant('turn',base,'one',data,ai)
 const b=assistant('turn',{...base,message:'JS'},'two',data,ai)
 assert.equal(pending.length,1)
 await assistant('cancel',{requestId:'same'},'one',data,ai)
 await assert.rejects(a,{code:409})
 assert.equal(pending.length,2)
 pending[1]()
 assert.equal((await b).text,'JS')
})

test('Ограничение общее для посетителей и подбора практики',async()=>{
 const ai=provider(async ({screen})=>screen==='practice'?'{"topics":["qa"]}':'Ответ')
 const old=process.env.AI_USER_LIMIT
 // Isolate rate accounting from the other test in this file.
 try{
   process.env.AI_USER_LIMIT='2'
   const {assistant:limited}=await import('./turn.mjs?audience')
   const send=i=>limited('turn',{...base,screen:i%2?'practice':'home'},'visitor'+i,data,ai)
   assert.equal((await send(1)).mode,'ai')
   assert.equal((await send(2)).mode,'ai')
   await assert.rejects(send(3),{code:429})
 }finally{
   if(old===undefined)delete process.env.AI_USER_LIMIT
   else process.env.AI_USER_LIMIT=old
 }
})

test('Общий процесс обрабатывает два одновременных запроса по очереди',async t=>{
 const jobs=[]
 let started
 const ready=new Promise(r=>{started=r})
 const server=createWorker((prompt,res,done)=>{
   jobs.push({prompt,finish(text){res.end(text);done()}})
   started()
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>server.close())
 const send=message=>fetch('http://127.0.0.1:'+server.address().port+'/answer',{
   method:'POST',body:JSON.stringify({message}),signal:AbortSignal.timeout(4000)
 }).then(async r=>({code:r.status,text:await r.text()}))
 const a=send('first')
 await ready
 const secondRequest=once(server,'request')
 const b=send('second')
 const [req]=await secondRequest
 await once(req,'end')
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(jobs.length,1)
 jobs[0].finish('one')
 assert.equal(jobs.length,2)
 assert.match(jobs[0].prompt,/"emotion"/)
 assert.ok(jobs[1].prompt.includes('second')&&!jobs[1].prompt.includes('first'))
 jobs[1].finish('two')
 assert.deepEqual(await a,{code:200,text:'one'})
 assert.deepEqual(await b,{code:200,text:'two'})
})
