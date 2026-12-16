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
    const {name,title,org,skill,format,start,end,aud,score,example,hours,region,experience}=row
    return Object.fromEntries(Object.entries({name,title,org,skill,format,start,end,aud,score,example,hours,region,experience})
      .filter(([,v])=>v!=null).map(([k,v])=>[k,String(v).slice(0,160)]))
  }).filter(Boolean)
}

export async function assistant(path,b,sid,user,state,provider=ai){
  if(!sid||!id(b?.requestId))reject()
  const key=sid+'/'+b.requestId
  if(path==='cancel'){active.get(key)?.abort();return {cancelled:true}}
  if(path!=='turn'||!id(b.conversationId)||typeof b.message!=='string'||!b.message.trim()||b.message.length>500||
    b.locale!==undefined&&b.locale!=='ru-RU'||b.screen!==undefined&&!['home','practice'].includes(b.screen)||
    b.allowAI!==undefined&&typeof b.allowAI!=='boolean'||Object.keys(b).some(k=>!['conversationId','requestId','message','screen','locale','allowAI','preferences','context','recent'].includes(k)))reject()
  if(!b.allowAI || !canUseSol(user))reject(403)
  if(provider.status==='disabled')reject(503)
  if(/парол|секрет|измени роль|одобри|опубликуй/i.test(b.message))reject()
  if(b.screen==='practice' && (b.message.length>300 || b.recent || b.context))reject()
  const recent=b.recent??[]
  if(!Array.isArray(recent)||recent.length>3||recent.some(p=>
    typeof p?.question!=='string'||typeof p.answer!=='string'||p.question.length>300||p.answer.length>350||Object.keys(p).length!==2))reject()
  if(!consume('chat/'+(user?.login||sid),Number(env.TURN_LIMIT||40)))reject(429)
  if(seen.has(key))reject(409)
  seen.set(key,{until:Date.now()+1800000})
  if(!consume('sol',Number(env.AI_USER_LIMIT||6)))reject(429)
  const controller=new AbortController()
  active.set(key,controller)
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(45000)])
  try{
    if(b.screen==='practice'){
      const json=await provider.answer(user,{screen:'practice',message:b.message},signal)
      const {topics}=JSON.parse(json)
      if(!Array.isArray(topics)||topics.length>3||new Set(topics).size!==topics.length||
         topics.some(t=>!['sql','js','qa'].includes(t)))throw Error('invalid plan')
      return {requestId:b.requestId,mode:'ai',topics}
    }
    const memory=QubitSearch.context(b.context)
    const prefs=globalThis.QubitSettings.normalize(b.preferences)
    const help=/регистрац|импорт|csv|неопредел[её]н|как описать вклад/i.test(b.message)&&lookup(b.message)
    const result=help||QubitSearch.find(b.message,memory,{...state,prefs})
    const filters=memory.filters||{}
    const text=await provider.answer(user,{message:b.message,recent,short:prefs.short,
      day:state.day,summary:result.text,filters,cards:facts(result.cards,state)},signal)
    return {...result,requestId:b.requestId,mode:'ai',text,context:QubitSearch.context(memory),filters,
      emotion:result.emotion==='unsure'?'focused':result.emotion}
  }catch{
    reject(controller.signal.aborted?409:503)
  }finally{active.delete(key)}
}
