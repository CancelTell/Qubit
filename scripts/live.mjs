import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createProvider} from '../apps/module-d/provider.mjs'
const ai=createProvider()
if(ai.status!=='configured'){
 console.error('GigaChat: '+ai.status+'. Живой запрос не выполнен.')
 process.exitCode=2
}else{
 const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,QUBIT_MODE:'test',QUBIT_DATA:':memory:',PORT:'3548'}})
 server.stderr.pipe(process.stderr)
 try{
   await once(server.stdout,'data')
   server.stdout.pipe(process.stdout)
   const post=(path,b={},cookie='')=>fetch('http://127.0.0.1:3548/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(b)})
   const state=await post('state')
   const res=await post('v1/assistant/turn',{conversationId:crypto.randomUUID(),requestId:crypto.randomUUID(),message:'Найди стажировку SQL в Омске',allowAI:true},state.headers.get('set-cookie').split(';')[0])
   const data=await res.json()
   assert.equal(data.mode,'ai')
   assert.equal(data.tool,'searchVacancies')
   assert.ok(data.cards.some(c=>c.id==='sql'))
   console.log('Подтверждена учебная позиция sql')
 }finally{server.kill()}
}
