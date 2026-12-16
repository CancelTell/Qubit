// Two fresh visitors, no owner credentials. Each successful run uses two Sol turns.
import assert from 'node:assert/strict'

function visitor(){
  let cookie=''
  return async (path,body={})=>{
    const response=await fetch('https://dimamoora.ru/cubit/api/'+path,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(55000),
      headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)
    })
    const value=response.headers.get('set-cookie')
    if(value)cookie=value.split(';')[0]
    return response
  }
}
const a=visitor(),b=visitor()
const turn=(post,message,screen='home')=>post('v1/assistant/turn',{
  conversationId:'presentation',requestId:'same',message,screen,allowAI:true
})
for(const post of [a,b]){
  const guest=await (await post('state')).json()
  assert.ok(['configured','verified'].includes(guest.ai))
  assert.ok(!guest.user && !guest.users && !guest.log)
  assert.equal((await post('v1/profile')).status,403)
}
try{
  const [answer,practice]=await Promise.all([
    turn(a,'Объясни в одном предложении, что такое SQL.'),
    turn(b,'Сначала хочу изучить тестирование, затем SQL.','practice')
  ])
  assert.equal(answer.status,200)
  assert.equal(practice.status,200)
  const result=await answer.json(),plan=await practice.json()
  assert.equal(result.mode,'ai')
  assert.match(result.text,/SQL|данны|запрос/i)
  assert.ok(!/cookie|auth\.json|bearer|session_id|@openai/i.test(JSON.stringify([result,plan])))
  assert.equal(plan.mode,'ai')
  assert.deepEqual(plan.topics,['qa','sql'])
  console.log('Два гостевых сеанса одновременно получили ответ и план от Sol. Профиль закрыт.')
}finally{
  await Promise.all([a('logout'),b('logout')])
}
