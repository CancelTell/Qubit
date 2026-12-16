import {lookup} from './knowledge.mjs'
import {createProvider} from './provider.mjs'
const ai=createProvider(), conversations=new Map(), active=new Map(), seen=new Map(), limits=new Map()
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v)
const reject=(code=400)=>{throw Object.assign(Error('Запрос отклонён'),{code})}
const env=process.env
function consume(key,max){
  const now=Date.now(), a=limits.get(key)
  if(!a||now>a.until)limits.set(key,{count:1,until:now+60000})
  else if(++a.count>max)return false
  return true
}
setInterval(()=>{
  for(const store of [seen,conversations,limits])for(const [k,v] of store)if(v.until<Date.now())store.delete(k)
},60000).unref()
export const diagnostic=()=>ai.status
export async function assistant(path,b,sid,user,state){
  if(!sid||!id(b?.requestId))reject()
  const key=sid+'/'+b.requestId
  if(path==='cancel'){active.get(key)?.abort();return {cancelled:true}}
  if(path!=='turn'||!id(b.conversationId)||typeof b.message!=='string'||!b.message.trim()||b.message.length>500||
    b.locale!==undefined&&b.locale!=='ru-RU'||b.screen!==undefined&&b.screen!=='home'||
    b.allowAI!==undefined&&typeof b.allowAI!=='boolean'||Object.keys(b).some(k=>!['conversationId','requestId','message','screen','locale','allowAI','preferences'].includes(k)))reject()
  const owner=user?.login||sid
  if(!consume('chat/'+owner,Number(env.TURN_LIMIT||40)))reject(429)
  if(seen.has(key))reject(409)
  seen.set(key,{until:Date.now()+1800000})
  const session=sid+'/'+state.demo+'/'+b.conversationId
  const previous=conversations.get(session)
  previous?.controller.abort()
  const controller=new AbortController(), memory=structuredClone(previous?.memory||{})
  const record={controller,memory,until:Date.now()+1800000}
  conversations.set(session,record)
  active.set(key,controller)
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(Number(env.AI_TIMEOUT_MS||8500))])
  let plan
  const started=Date.now()
  try{
    if(b.allowAI&&['configured','verified'].includes(ai.status)&&consume('ai/'+owner,Number(env.AI_USER_LIMIT||6))&&consume('project',Number(env.AI_PROJECT_LIMIT||30))){
      try{plan=await ai.plan(b.message,signal,memory.filters)}
      catch(e){console.warn(JSON.stringify({requestId:b.requestId,reason:/^(http-\d+|invalid-tool|oauth)$/.test(e.message)?e.message:'unavailable'}))}
    }
    if(controller.signal.aborted)reject(409)
    state.prefs=globalThis.QubitSettings.normalize(b.preferences)
    const help=/регистрац|импорт|csv|неопредел[её]н|как описать вклад/i.test(b.message)&&lookup(b.message)
    const result=help||globalThis.QubitSearch.turn(b.message,memory,state,plan?.call)
    if(!Array.isArray(result.cards)||result.cards.length>3||typeof result.text!=='string'||!['listening','thinking','happy','unsure','focused','surprised'].includes(result.emotion))reject(500)
    if(plan)console.log(JSON.stringify({requestId:b.requestId,provider:'gigachat',model:plan.model,tool:plan.call.name,tokens:plan.tokens,ms:Date.now()-started}))
    return {...result,requestId:b.requestId,mode:plan?'ai':'local',filters:memory.filters||{},tool:plan?.call.name}
  }finally{active.delete(key)}
}
