import './web/settings.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assistant} from './turn.mjs'
import {validAudio,voiceProtocol} from './audio.mjs'
import {createWorker} from './codex-worker.mjs'
import {once} from 'node:events'

function sound(frames=8000){
  const b=Buffer.alloc(44+frames*2)
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8)
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
  b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34)
  b.write('data',36);b.writeUInt32LE(b.length-44,40)
  for(let i=44;i<b.length;i+=2)b.writeInt16LE(1024*Math.sin(i/8),i)
  return b.toString('base64')
}
const audio=sound()
test('Голосом отправляется ровно одна звуковая дорожка до 90 секунд',()=>{
  assert.ok(validAudio(audio))
  assert.ok(validAudio(sound(16000*90)))
  for(const value of [sound(16000*90+1),sound(300),audio+'=',audio.slice(0,-4),null,{},'https://example.org/a.wav']){
    assert.ok(!validAudio(value))
  }
  for(const offset of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
    const b=Buffer.from(audio,'base64')
    b[offset]^=1
    assert.ok(!validAudio(b.toString('base64')))
  }
})

test('Обычная очередь передаёт звук и необязательную подпись, исключает другие вложения',async()=>{
  const statuses=[],calls=[]
  const provider={status:'configured',answer:async body=>{
    calls.push(body)
    return JSON.stringify({text:'Начните с портфолио.',emotion:'happy',search:''})
  }}
  const ask=(patch={})=>assistant('turn',{conversationId:'abc',requestId:'q'+calls.length,
    screen:'home',allowAI:true,message:'',audio,...patch},'studentVoice',()=>({jobs:[],companies:[],events:[]}),
    provider,undefined,{onPosition:n=>statuses.push(n)})
  for(const p of [{audio:'bad'},{screen:'practice'},{image:'x'},{excerpt:'текст'},{audio:undefined}]){
    await assert.rejects(ask(p),{code:400})
  }
  for(const message of ['','Оцени мою речь']){
    const result=await ask({message})
    assert.equal(result.text,'Начните с портфолио.')
    assert.ok(!JSON.stringify(result).includes(audio))
    assert.equal(calls.at(-1).message,message)
    assert.equal(calls.at(-1).audio,audio)
    assert.equal(calls.at(-1).screen,'voice')
  }
  assert.deepEqual(statuses,[0,0])
})

test('Запись отделена от инструкций и передаётся как audio в одноразовую сессию Astra',async t=>{
  let job
  const server=createWorker((prompt,res,done,image,clip)=>{
    job={prompt,image,clip}
    res.end('ok')
    done()
  }).listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await once(server,'listening')
  const call=patch=>fetch('http://127.0.0.1:'+server.address().port+'/answer',{
    method:'POST',body:JSON.stringify({screen:'voice',message:'Вопрос',audio,...patch})
  })
  for(const patch of [{audio:'x'},{screen:'review'},{excerpt:'abc'},{audio:undefined}]){
    assert.equal((await call(patch)).status,400)
  }
  assert.equal((await call({})).status,200)
  assert.equal(job.clip,audio)
  assert.ok(!job.prompt.includes(audio))
  assert.equal(job.prompt.includes('Вопрос'),true)
  const sent=[]
  const rpc=voiceProtocol(job.prompt,audio,m=>sent.push(m))
  assert.equal(sent[0].method,'initialize')
  rpc({id:1,result:{}})
  assert.equal(sent.at(-1).params.ephemeral,true)
  assert.equal(sent.at(-1).params.sandbox,'read-only')
  rpc({id:2,result:{thread:{id:'local'},model:'gpt-6.3-astra'}})
  const {input}=sent.at(-1).params
  assert.deepEqual(input[1],{type:'audio',url:'data:audio/wav;base64,'+audio})
  assert.throws(()=>rpc({method:'item/commandExecution/requestApproval',id:10}))
  rpc({method:'item/completed',params:{item:{type:'agentMessage',text:'{"text":"ok"}'}}})
  assert.equal(rpc({method:'turn/completed',params:{turn:{status:'completed'}}}),'{"text":"ok"}')
})
