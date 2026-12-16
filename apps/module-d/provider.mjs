import fs from 'node:fs'
import './web/search.js'
const system=fs.readFileSync(new URL('system-v1.txt',import.meta.url),'utf8')+
  '. Выбери одну функцию. Например, «стажировка SQL» → searchVacancies, «как считают рейтинг» → explainRanking. Не передавай URL или права.'
const {functions,valid}=globalThis.QubitSearch
export function createProvider(env=process.env,request=fetch){
  const {AI_PROVIDER,AI_MODEL,GIGACHAT_SCOPE:scope,GIGACHAT_AUTH_KEY:key}=env
  const status=env.AI_ENABLED!=='true'?'disabled':
    AI_PROVIDER==='gigachat'&&AI_MODEL&&key&&/^GIGACHAT_API_(PERS|B2B|CORP)$/.test(scope)?'configured':'missing'
  let token,refresh,success=false
  async function authorize(){
    const r=await request('https://ngw.devices.sberbank.ru:9443/api/v2/oauth',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
      headers:{Authorization:'Basic '+key,RqUID:crypto.randomUUID(),Accept:'application/json'},
      body:new URLSearchParams({scope})
    })
    if(!r.ok)throw Error('oauth')
    const data=await r.json()
    if(typeof data.access_token!=='string'||!data.access_token||!(data.expires_at>Date.now()))throw Error('token')
    return token=data
  }
  async function plan(message,signal=AbortSignal.timeout(9000),filters={}){
    if(status!=='configured')throw Error(status)
    for(let i=0;i<2;i++){
      if(!token||token.expires_at<Date.now()+60000)await(refresh??=authorize().finally(()=>refresh=null))
      signal.throwIfAborted()
      const current=token
      const r=await request('https://api.giga.chat/v1/chat/completions',{
        method:'POST',redirect:'error',signal,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+current.access_token},
        body:JSON.stringify({model:AI_MODEL,messages:[{role:'system',content:system+' Фильтры '+JSON.stringify(filters).slice(0,400)},
          {role:'user',content:message.slice(0,500)}],functions,function_call:'auto',max_tokens:160})
      })
      if(r.status===401&&!i){if(token===current)token=null;continue}
      if(!r.ok)throw Error('http-'+r.status)
      const data=await r.json()
      const raw=data.choices?.[0]?.message?.function_call
      if(!raw || typeof raw!=='object' || Array.isArray(raw)) throw Error('invalid-tool')
      const {id, ...call}=raw
      if(id!==undefined && (typeof id!=='string'||id.length>128))throw Error('invalid-tool')
      if(!valid(call))throw Error('invalid-tool')
      success=true
      return {call,model:AI_MODEL,tokens:Number(data.usage?.total_tokens)||null}
    }
  }
  return {plan,get status(){return success?'verified':status}}
}
