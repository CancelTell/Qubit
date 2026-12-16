import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
const file=new URL('data/catalog.json',import.meta.url)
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
   const desc=clean(x.duty||x.desc), required=clean(x.requirement?.qualification)
   const url=fixture?null:new URL(x.vac_url)
   if(!title||!org||!region||url&&(!['trudvsem.ru','www.trudvsem.ru'].includes(url.hostname)||url.username||url.password||url.port||!['http:','https:'].includes(url.protocol)))throw Error()
   if(url)url.protocol='https:'
   const skill=fixture?clean(x.skill):required.match(/\b(SQL|JavaScript|Python|Java)\b/i)?.[0]||'Уточните у работодателя'
   const item={id,title,org,region,desc:[desc,required].join(' ').trim(),skill,nice:clean(x.nice),
     section:/стаж[её]р|стажиров/i.test(title)?'internships':'jobs',
     format:/удал[её]н|дистанцион/i.test(x.schedule)?'Удалённо':'Не указан',
     experience:Number.isInteger(x.requirement?.experience)?x.requirement.experience:null,
     source:fixture?'Учебная выгрузка':'Работа России',url:url?.href||'',
     published:clean(x['creation-date'])||'нет даты',checked:new Date().toISOString().slice(0,10),
     archived:x.archived===true}
   index.set(id,item);seen.add(id)
  }catch{errors.push(i+1)}
 }
 const items=[...index.values()]
 return {items,errors,duplicates,processed:seen.size}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const fixture=process.argv.includes('--fixture')
 let rows
 if(fixture)rows=JSON.parse(fs.readFileSync(new URL('data/fixture.json',import.meta.url)))
 else{
   const r=await fetch('https://opendata.trudvsem.ru/api/v1/vacancies/region/5500000000000?text=SQL&limit=100',{signal:AbortSignal.timeout(15000),redirect:'error'})
   if(!r.ok)throw Error('Источник недоступен. Каталог сохранён.')
   rows=(await r.json()).results.vacancies
 }
 if(!Array.isArray(rows))throw Error('Неверный формат')
 const {items,...report}=merge(fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):[],rows,fixture)
 const tmp=new URL('data/catalog.tmp',import.meta.url)
 fs.writeFileSync(tmp,JSON.stringify(items))
 fs.renameSync(tmp,file)
 const active=items.filter(x=>!x.archived)
 console.log({fixture,...report,active:active.length,SQL:active.filter(x=>x.skill==='SQL').length})
 if(report.errors.length)process.exitCode=1
}
