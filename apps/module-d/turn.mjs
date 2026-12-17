import './web/routes.js'
import {find} from './retrieval.mjs'
import {snapshot,wantsMaterial,parseMaterial} from './materials.mjs'
import {validAudio} from './audio.mjs'
import {lookup} from './knowledge.mjs'
import {createProvider} from './provider.mjs'
const ai=createProvider(), active=new Map(), seen=new Map(), limits=new Map()
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v)
const reject=(code=400)=>{throw Object.assign(Error('Запрос отклонён'),{code})}
const sections={jobs:'Вакансии',internships:'Стажировки',portfolio:'Портфолио',practice:'Практика',
  responses:'Мои отклики',events:'Мероприятия',companies:'Компании',work:'Кабинет'}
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

// The web process owns the single admission queue for every assistant screen.
// Position 0 is running. Positive positions count only the waiting requests.
const waiting=[]
let busy=false
function notify(job,n){
  if(job.last===n)return
  job.last=n
  if(!job.signal.aborted)job.onPosition?.(n)
}
function updatePositions(){waiting.forEach((job,i)=>notify(job,i+1))}
function release(){
  const job=waiting.shift()
  if(!job){busy=false;return}
  job.signal.removeEventListener('abort',job.cancel)
  notify(job,0)
  job.resolve()
  updatePositions()
}
function enter(signal,priority,onPosition){
  signal.throwIfAborted()
  const job={signal,priority,onPosition}
  if(!busy){
    notify(job,0)
    busy=true
    return null
  }
  // Leave one slot available for the reserved account even at capacity.
  if(waiting.length>=(priority?16:15))reject(429)
  return new Promise((resolve,fail)=>{
    job.resolve=resolve
    job.cancel=()=>{
      const i=waiting.indexOf(job)
      if(i<0)return
      waiting.splice(i,1)
      updatePositions()
      fail(signal.reason)
    }
    signal.addEventListener('abort',job.cancel,{once:true})
    const firstOrdinary=priority?waiting.findIndex(entry=>!entry.priority):-1
    waiting.splice(firstOrdinary<0?waiting.length:firstOrdinary,0,job)
    updatePositions()
  })
}
export function revokeTurns(sid){
  if(!sid)return
  for(const [key,ctrl] of active)if(key.startsWith(sid+'/'))ctrl.abort()
}

const reactions=new Set(['focused','unsure','surprised','happy'])
function parseReply(raw,fallback='focused',withCards=false){
  const body=raw.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i,'$1')
  // During a rolling update an older worker can still return a plain answer.
  const reply=withCards||body.startsWith('{')?JSON.parse(body):{text:body}
  if(typeof reply?.text!=='string'||!reply.text.trim()||
     (withCards&&typeof reply.showCards!=='boolean'))throw Error('invalid reply')
  const {emotion=fallback}=reply
  return {text:reply.text.trim(),emotion:reactions.has(emotion)?emotion:'focused',showCards:reply.showCards,navigation:reply.navigation,search:reply.search}
}

function facts(cards,state){
  const sources={vacancy:state.jobs,company:state.companies,event:state.events}
  const training={vacancy:state.learning?.jobs,company:state.learning?.employers,event:state.learning?.events}
  return cards.map(c=>{
    const row=sources[c.type].find(x=>String(x.inn||x.id)===c.id)||training[c.type]?.find(x=>x.id===c.id)
    if(!row)return null
    const {name,title,org,skill,skills,salary,format,start,end,aud,score,example,hours,region,experience,pay,schedule,time,place,field,screening}=row
    return Object.fromEntries(Object.entries({name,title,org,skill,skills,salary,format,start,end,aud,score,example,hours,region,experience,pay,schedule,time,place,field,screening})
      .filter(([,v])=>v!=null).map(([k,v])=>[k,String(v).slice(0,160)]))
  }).filter(Boolean)
}

// A browser session owns cancellation and rate accounting, never the Codex credentials.
export async function assistant(path,b,sid,publicState,provider=ai,clientSignal,{priority=false,onPosition}={}){
  if(!sid)reject(403)
  if(!id(b?.requestId))reject()
  const key=sid+'/'+b.requestId
  if(path==='cancel'){active.get(key)?.abort();return {cancelled:true}}
  if(path!=='turn'||!id(b.conversationId)||typeof b.message!=='string'||(!b.message.trim()&&!b.audio)||b.message.length>500||
    b.locale!==undefined&&b.locale!=='ru-RU'||b.screen!==undefined&&!['home','practice'].includes(b.screen)||
    b.allowAI!==undefined&&typeof b.allowAI!=='boolean'||Object.keys(b).some(k=>!['conversationId','requestId','message','screen','section','locale','allowAI','preferences','context','recent','image','excerpt','audio'].includes(k)))reject()
  if(b.section!==undefined&&(b.screen!=='home'||typeof b.section!=='string'||!Object.hasOwn(sections,b.section)))reject()
  const currentSection=b.section?sections[b.section]:undefined
  if(b.allowAI!==true)reject(403)
  if(provider.status==='disabled')reject(503)
  if(/парол|секрет|измени роль|одобри|опубликуй/i.test(b.message))reject()
  if(b.screen==='practice' && (b.message.length>300 || b.recent || b.context))reject()
  if(b.audio!==undefined&&(b.screen!=='home'||b.image!==undefined||b.excerpt!==undefined||!validAudio(b.audio)))reject()
  if(b.image!==undefined&&(b.screen!=='home'||!snapshot(b.image)))reject()
  if(b.excerpt!==undefined&&(b.screen!=='home'||b.image||typeof b.excerpt!=='string'||!b.excerpt.trim()||b.excerpt.length>24000))reject()
  if(JSON.stringify({...b,image:undefined,excerpt:undefined,audio:undefined}).length>8192)reject(413)
  const recent=b.recent??[]
  if(!Array.isArray(recent)||recent.length>3||recent.some(p=>
    typeof p?.question!=='string'||typeof p.answer!=='string'||p.question.length>300||p.answer.length>350||Object.keys(p).length!==2))reject()
  if(seen.has(key))reject(409)
  if([...active.keys()].filter(k=>k.startsWith(sid+'/')).length>=2)reject(429)
  if(!consume('chat/'+sid,Number(env.TURN_LIMIT||12)))reject(429)
  if(!consume(priority?'priority':'assistant',priority?12:Number(env.AI_USER_LIMIT||36)))reject(429)
  const controller=new AbortController()
  const lifetime=AbortSignal.any([controller.signal,clientSignal].filter(Boolean))
  if(lifetime.aborted)reject(409)
  const admission=enter(AbortSignal.any([lifetime,AbortSignal.timeout(720000)]),priority,onPosition)
  active.set(key,controller)
  seen.set(key,{until:Date.now()+1800000})
  let acquired=false
  try{
    if(admission)await admission
    acquired=true
    lifetime.throwIfAborted()
    const signal=AbortSignal.any([lifetime,AbortSignal.timeout(45000)])
    if(b.screen==='practice'){
      const json=await provider.answer({screen:'practice',message:b.message},signal)
      const {topics}=JSON.parse(json)
      if(!Array.isArray(topics)||topics.length>3||new Set(topics).size!==topics.length||
         topics.some(t=>!['sql','js','qa'].includes(t)))throw Error('invalid plan')
      return {requestId:b.requestId,mode:'ai',topics}
    }
    const memory=QubitSearch.context(b.context)
    const prefs=globalThis.QubitSettings.normalize(b.preferences)
    if(b.audio){
      const raw=await provider.answer({screen:'voice',message:b.message,audio:b.audio,recent,currentSection},signal)
      const {text,emotion,search:query}=parseReply(raw)
      const result=typeof query==='string'&&query.trim()&&query.length<=300
        ?find(query,memory,{...publicState(),prefs}):null
      return {requestId:b.requestId,mode:'ai',text,emotion,cards:result?.cards||[],actions:[],context:QubitSearch.context(memory)}
    }
    // A generic request to open a tab is navigation. Named tools like a
    // PDF reader can still be created if there isn't an existing local tab.
    const material=wantsMaterial(QubitRoutes.requested(b.message)
      ? b.message.replace(/вкладк[а-я]*/gi,'') : b.message)
    if(material||b.image||b.excerpt){
      const raw=await provider.answer({screen:material?'material':'review',message:b.message,recent,currentSection,
        image:b.image,excerpt:b.excerpt},signal)
      const tool=material?parseMaterial(raw):undefined
      const {text,emotion}=tool?{text:'Готово. Открыл вкладку «'+tool.title+'».',emotion:'happy'}:parseReply(raw)
      return {requestId:b.requestId,mode:'ai',text,tool,cards:[],actions:[],emotion,context:memory}
    }
    const state=publicState()
    const help=/регистрац|импорт|csv|неопредел[её]н|как описать вклад/i.test(b.message)&&lookup(b.message)
    const result=help||find(b.message,memory,{...state,prefs})
    const filters=memory.filters||{}
    const raw=await provider.answer({message:b.message,recent,currentSection,short:prefs.short,
      day:state.day,summary:result.text,filters,cards:facts(result.cards,state)},signal)
    const {text,emotion,showCards,navigation}=parseReply(raw,result.emotion,result.cards.length>0)
    if(b.screen==='home'&&QubitRoutes.requested(b.message)&&QubitRoutes.parse(navigation)){
      return {requestId:b.requestId,mode:'ai',text,emotion,navigation,context:QubitSearch.context(b.context),
        cards:[],actions:[],requiresConfirmation:false}
    }
    if(result.cards.length&&!showCards){
      // A learning question can contain a skill name. Keep the last intentional search intact.
      const context=QubitSearch.context(b.context)
      return {requestId:b.requestId,mode:'ai',text,context,filters:context.filters||{},
        cards:[],actions:[],emotion,requiresConfirmation:false}
    }
    return {...result,requestId:b.requestId,mode:'ai',text,emotion,context:QubitSearch.context(memory),filters}
  }catch(error){
    reject(lifetime.aborted?409:error?.code===507?507:503)
  }finally{
    active.delete(key)
    if(acquired)release()
  }
}
