import fs from 'node:fs'
import {dirname} from 'node:path'
import {requireRoom,dataReserve} from './storage.mjs'
import {fromHabr,fromYandex} from './internships.mjs'
import {learningSet} from './examples.mjs'
import {today} from './logic.mjs'
import {pathToFileURL} from 'node:url'
export const file=process.env.QUBIT_CATALOG||new URL('data/catalog.json',import.meta.url)
const clean=v=>String(v||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,1000)
export function merge(previous,rows,fixture=false){
 const index=new Map(previous.map(x=>[x.id,x])),errors=[],seen=new Set()
 let duplicates=0
 for(const [i,row] of rows.entries()){
  try{
   const x=fixture?row:row.vacancy
   if(!/^[a-zA-Z0-9_-]{1,80}$/.test(x.id||''))throw Error()
   const id=(fixture?'sample-':'trud-')+x.id
   if(seen.has(id)){duplicates++;continue}
   const title=clean(x.title||x['job-name']), org=clean(fixture?x.org:x.company?.name)
   const region=clean(fixture?x.region:x.region?.name)
   const desc=clean(x.duty||x.desc), required=clean(x.requirements || x.requirement?.qualification)
   const url=fixture?null:new URL(x.vac_url)
   if(!title||!org||!region||url&&(!['trudvsem.ru','www.trudvsem.ru'].includes(url.hostname)||url.username||url.password||url.port||!['http:','https:'].includes(url.protocol)))throw Error()
   if(url)url.protocol='https:'
   const skill=fixture?clean(x.skill):['SQL','JavaScript','Python','Java','1С','PHP','C#','DevOps','Linux','Тестирование'].find(v=>new RegExp('(?:^|[^a-z])'+v+'(?:$|[^a-z])','i').test(title+' '+required))||'Уточните у работодателя'
   const item={id,title,org,region,desc:[desc,required].join(' ').trim(),skill,nice:clean(x.nice),
     section:/стаж[её]р|стажиров/i.test(title+' '+(x.employment||''))?'internships':'jobs',
     format:/удал[её]н|дистанцион/i.test(x.schedule)?'Удалённо':'Не указан',
     experience:Number.isInteger(x.requirement?.experience)?x.requirement.experience:null,
     source:fixture?'Учебная выгрузка':'Работа России',url:url?.href||'',
     published:clean(x['creation-date']).slice(0,10)||'нет даты',checked:new Date().toISOString().slice(0,10),
     archived:x.archived===true}
   if(fixture){
     Object.assign(item,{example:true,format:x.format||item.format,experience:x.experience??null,
       hours:x.hours,team:x.team,pay:x.pay,schedule:x.schedule,result:x.result,screening:x.screening})
     if(['internships','jobs'].includes(x.section))item.section=x.section
     delete item.published
   }
   index.set(id,item);seen.add(id)
  }catch{errors.push(i+1)}
 }
 const items=[...index.values()]
 return {items,errors,duplicates,processed:seen.size}
}
export async function regionalJobs(fixture=false,request=fetch){
  let rows=[]
  if(fixture){
    if(process.env.QUBIT_MODE==='production')throw Error('Рабочая база')
    rows=learningSet(today()).jobs
  }else{
    for(const text of ['SQL','программист','тестировщик','стажер','стажёр','стажировка']){
      const url=new URL('https://opendata.trudvsem.ru/api/v1/vacancies/region/5500000000000')
      for(let offset=0;;offset++){
        url.search=new URLSearchParams({text,limit:100,offset})
        const r=await request(url,{signal:AbortSignal.timeout(45000),redirect:'error'})
        if(!r.ok)throw Error('Источник недоступен')
        const data=await r.json()
        const batch=data.results?.vacancies
        const total=data.meta?.total, limit=data.meta?.limit??100
        if(!Array.isArray(batch)&&total!==0)throw Error('Неверный формат')
        for(const row of batch||[]){
          const v=row.vacancy
          if(v?.region?.region_code!=='5500000000000')continue
          if(!/программ|разработ|информационн.{1,4} технолог|тестиров|системн.{1,4} админ|аналитик|\bIT\b|\bSQL\b|\bPython\b|\bJavaScript\b/i.test([v['job-name'],v.category?.specialisation,v.requirements].join(' ')))continue
          rows.push(row)
        }
        if(total==null || (offset+1)*limit>=total)break
        if(!batch?.length || !Number.isInteger(limit) || limit<1 || offset>=99)throw Error('Неполная выдача')
      }
    }
  }
  const {items,...report}=merge([],rows,fixture)
  if(report.errors.length||!items.length)throw Error('Неполная выгрузка. Сохранена предыдущая версия')
  return items.filter(j=>!j.archived)
}
export function writeCatalog(target,items){
  const tmp=target instanceof URL?new URL('catalog.tmp',target):target+'.tmp'
  const json=JSON.stringify(items)
  if(process.env.QUBIT_MODE==='production')requireRoom(target instanceof URL?new URL('.',target):dirname(target),Buffer.byteLength(json),dataReserve)
  fs.writeFileSync(tmp,json,{mode:0o600})
  fs.renameSync(tmp,target)
}
export async function syncJobs(fixture=false,request=fetch,target=file){
  const items=await regionalJobs(fixture,request)
  writeCatalog(target,items)
  return items
}
const providers={'Работа России':()=>regionalJobs(), 'Хабр Карьера':fromHabr, 'Young&&Yandex':fromYandex}
export function createCatalog({target=file,now=Date.now,sources=providers,publicOnly=true}={}){
  let items=[]
  try{
    const rows=JSON.parse(fs.readFileSync(target,'utf8'))
    items=rows.filter(j=>!j.archived && (!publicOnly||Object.hasOwn(sources,j.source)))
  }catch(err){
    if(err.code!=='ENOENT')console.warn('Каталог не прочитан')
  }
  let checkedAt=null,revision=0
  const pending=new Map(), started=new Map(),failed=new Set()
  const regional='Работа России'
  const status=()=>({running:[...pending.keys()].some(k=>k!==regional),checkedAt,failed:[...failed],revision})
  const rank=j=>/омск/i.test(j.region)?0:j.format==='Удалённо'?1:2
  function refresh(manual=false){
    const tasks=Object.entries(sources).map(([name,read])=>{
      // The regional API is shared with vacancies and runs on its own daily schedule.
      if(manual&&name===regional)return
      if(pending.has(name))return pending.get(name)
      if(now()-(started.get(name)??-Infinity)<120000)return
      started.set(name,now())
      const task=Promise.resolve().then(()=>read()).then(batch=>{
        const combined=[...items.filter(j=>j.source!==name),...batch]
        const next=[...new Map(combined.map(j=>[j.id,j])).values()]
        next.sort((a,b)=>rank(a)-rank(b)||(b.published||'').localeCompare(a.published||'')||a.id.localeCompare(b.id))
        writeCatalog(target,next)
        items=next
        if(name!==regional)checkedAt=new Date(now()).toISOString()
        failed.delete(name)
        revision++
      }).catch(()=>{
        failed.add(name)
        console.warn('Не обновлён источник',name)
      }).finally(()=>pending.delete(name))
      pending.set(name,task)
      return task
    })
    return Promise.all(tasks)
  }
  return {items:()=>items,refresh,status}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.includes('--fixture'))await syncJobs(true)
  else{
    const catalog=createCatalog()
    await catalog.refresh()
    console.log('Вакансии и стажировки',catalog.items().length,catalog.status())
    if(catalog.status().failed.length)process.exitCode=1
  }
}
