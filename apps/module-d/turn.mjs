import './web/search.js'
import {lookup} from './knowledge.mjs'
import {createProvider,canUseSol} from './provider.mjs'
const ai=createProvider(), active=new Map(), seen=new Map(), limits=new Map()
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
  for(const store of [seen,limits])for(const [k,v] of store)if(v.until<Date.now())store.delete(k)
},60000).unref()
export const diagnostic=()=>ai.status
export const availability=user=>canUseSol(user)?ai.status:'disabled'

function facts(cards,state){
  const sources={vacancy:state.jobs,company:state.companies,event:state.events}
  return cards.map(c=>{
    const row=sources[c.type].find(x=>String(x.inn||x.id)===c.id)
    if(!row)return null
    const {name,title,org,skill,format,start,end,aud,score}=row
    return Object.fromEntries(Object.entries({name,title,org,skill,format,start,end,aud,score})
      .filter(([,v])=>v!=null).map(([k,v])=>[k,String(v).slice(0,160)]))
  }).filter(Boolean)
}

export async function assistant(path,b,sid,user,state){
  if(!sid||!id(b?.requestId))reject()
  const key=sid+'/'+b.requestId
  if(path==='cancel'){active.get(key)?.abort();return {cancelled:true}}
  if(path!=='turn'||!id(b.conversationId)||typeof b.message!=='string'||!b.message.trim()||b.message.length>500||
    b.locale!==undefined&&b.locale!=='ru-RU'||b.screen!==undefined&&b.screen!=='home'||
    b.allowAI!==undefined&&typeof b.allowAI!=='boolean'||Object.keys(b).some(k=>!['conversationId','requestId','message','screen','locale','allowAI','preferences','context','recent'].includes(k)))reject()
  if(b.allowAI&&!canUseSol(user))reject(403)
  const recent=b.recent??[]
  if(!Array.isArray(recent)||recent.length>3||recent.length&&!b.allowAI||recent.some(p=>
    typeof p?.question!=='string'||typeof p.answer!=='string'||p.question.length>300||p.answer.length>350||Object.keys(p).length!==2))reject()
  if(!consume('chat/'+(user?.login||sid),Number(env.TURN_LIMIT||40)))reject(429)
  if(seen.has(key))reject(409)
  seen.set(key,{until:Date.now()+1800000})
  const memory=QubitSearch.context(b.context)
  state.prefs=globalThis.QubitSettings.normalize(b.preferences)
  const help=/регистрац|импорт|csv|неопредел[её]н|как описать вклад/i.test(b.message)&&lookup(b.message)
  const result=help||QubitSearch.turn(b.message,memory,state)
  const out={...result,requestId:b.requestId,mode:'local',context:QubitSearch.context(memory),filters:memory.filters||{}}
  if(!b.allowAI||ai.status==='disabled'||/парол|секрет|измени роль|одобри|опубликуй|начать заново/i.test(b.message))return out
  if(!consume('sol',Number(env.AI_USER_LIMIT||6)))reject(429)
  const controller=new AbortController()
  active.set(key,controller)
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(45000)])
  try{
    out.text=await ai.answer(user,{message:b.message,recent,short:state.prefs.short,
      day:state.day,summary:result.text,filters:out.filters,cards:facts(result.cards,state)},signal)
    out.mode='ai'
    if(out.emotion==='unsure')out.emotion='focused'
  }catch{
    if(controller.signal.aborted)reject(409)
  }finally{active.delete(key)}
  return out
}
