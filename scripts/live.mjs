// Tests the private assistant on the configured production site only.
import assert from 'node:assert/strict'
const password=process.env.QUBIT_ADMIN_PASSWORD
if(!password)throw Error('Для проверки нужен QUBIT_ADMIN_PASSWORD в окружении')
let cookie=''
async function post(path,body={}) {
  const response=await fetch('https://dimamoora.ru/cubit/api/'+path,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(55000),
    headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)
  })
  const value=response.headers.get('set-cookie')
  if(value)cookie=value.split(';')[0]
  return response
}
const query=()=>post('v1/assistant/turn',{conversationId:crypto.randomUUID(),requestId:crypto.randomUUID(),message:'Объясни в одном предложении, что такое SQL.',allowAI:true})
const guest=await post('state')
assert.equal((await guest.json()).ai,'disabled')
assert.equal((await query()).status,403)
assert.equal((await post('login',{login:'admin',password})).status,200)
try{
  const result=await (await query()).json()
  assert.equal(result.mode,'ai')
  assert.match(result.text,/SQL|данны|запрос/i)
  assert.doesNotMatch(JSON.stringify(result),/cookie|auth\.json|bearer|session_id|@openai/i)
  const plan=await (await post('v1/assistant/turn',{conversationId:crypto.randomUUID(),requestId:crypto.randomUUID(),
    message:'Сначала хочу изучить тестирование, затем SQL.',screen:'practice',allowAI:true})).json()
  assert.equal(plan.mode,'ai')
  assert.deepEqual(plan.topics,['qa','sql'])
  console.log('Гостю отказано. Получены ответ и план практики от Sol через API Qubit.')
}finally{
  assert.equal((await post('logout')).status,200)
}
