import './web/settings.js'
import {assistant, revokeTurns} from './turn.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'

const turn = (name,provider,options={},body={},signal) => assistant('turn',{
  conversationId:'conversation',requestId:'same',allowAI:true,message:name,...body
},name,()=>({jobs:[],companies:[],events:[]}),provider,signal,options)

test('Десять посетителей и два приоритетных сеанса. Один исполнитель и честный порядок внутри группы',async()=>{
  const order=[],status=new Map(),resolvers=[]
  let running=0,maximum=0
  const provider={status:'configured',answer:async data=>{
    maximum=Math.max(maximum,++running)
    order.push(data.message)
    assert.ok(!('login' in data || 'priority' in data))
    await new Promise(resolve=>resolvers.push(resolve))
    running--
    return data.message
  }}
  const names=Array.from({length:10},(_,i)=>'visitor'+i).concat(['ownerA','ownerB'])
  const tasks=names.map((name,i)=>{
    const history=[]
    status.set(name,history)
    return turn(name,provider,{priority:i>=10,onPosition:n=>history.push(n)})
  })
  await tick()
  assert.deepEqual(order,['visitor0'])
  assert.deepEqual(status.get('visitor1'),[1,2,3])
  assert.equal(status.get('visitor9').at(-1),11)
  assert.equal(status.get('ownerA').at(-1),1)
  for(const name of [names[0],...names.slice(-2),...names.slice(1,-2)]){
    assert.equal(order.at(-1),name)
    assert.equal(status.get(name).at(-1),0)
    resolvers.shift()()
    await tick()
  }
  assert.equal(maximum,1)
  assert.deepEqual((await Promise.all(tasks)).map(x=>x.text),names)
})

test('Отключение, отмена и выход снимают ожидающих без запуска модели. Остальные получают новый номер',async()=>{
  const answers=[],positions=[]
  const provider={status:'configured',answer:()=>new Promise(r=>answers.push(r))}
  const first=turn('active',provider)
  const controller=new AbortController()
  const gone=turn('gone',provider,{}, {},controller.signal)
  const cancel=turn('cancel',provider)
  const logout=turn('logout',provider)
  const last=turn('last',provider,{onPosition:n=>positions.push(n)})
  const rejected=Promise.all([gone,cancel,logout].map(p=>assert.rejects(p,{code:409})))
  controller.abort()
  await assistant('cancel',{requestId:'same'},'cancel')
  revokeTurns('logout')
  await rejected
  assert.deepEqual(positions,[4,3,2,1])
  answers.shift()('A')
  await first
  await tick()
  assert.equal(positions.at(-1),0)
  assert.equal(answers.length,1)
  answers.shift()('B')
  assert.equal((await last).text,'B')
})

test('Клиент не может назначить себе приоритет',async()=>{
  for(const patch of [{priority:true},{login:'qubit'},{user:'qubit'}]){
    await assert.rejects(turn('forged',{status:'configured',answer:assert.fail},{},patch),{code:400})
  }
})
