import { createHash } from 'node:crypto'
import { today } from './logic.mjs'

// Only public listings are read. Never follow user-supplied links or application forms.
const headers={'User-Agent':'Qubit/1.0 (https://dimamoora.ru/cubit/)'}
async function readPage(url,request){
  const res=await request(url,{headers,redirect:'error',signal:AbortSignal.timeout(14000)})
  if(!res.ok||!res.body)throw Error('Источник недоступен')
  const bytes=[]
  let size=0
  for await(const chunk of res.body){
    size+=chunk.length
    if(size>6000000)throw Error('Слишком большая страница')
    bytes.push(chunk)
  }
  return Buffer.concat(bytes).toString('utf8')
}
const entities={amp:'&',lt:'<',gt:'>',nbsp:' ',quot:'"',apos:"'",ndash:'–',mdash:'—',laquo:'«',raquo:'»'}
const text=v=>typeof v!=='string'?'':v.replace(/<[^>]*>/g,' ')
  .replace(/&([a-z]+|#\d+);/gi,(s,e)=>e[0]==='#'&&Number(e.slice(1))<=65535?String.fromCharCode(Number(e.slice(1))):entities[e]??s)
  .replace(/\s+/g,' ').trim().slice(0,800)
const titles=rows=>(rows||[]).map(r=>text(r.title)).filter(Boolean)
function internship(job){
  return {section:'internships',format:'Не указан',region:'Место не указано',experience:null,checked:today(),...job}
}
export async function fromHabr(request=fetch){
  const items=new Map()
  for(let page=1;;page++){
    const url=new URL('https://career.habr.com/vacancies?qid=1')
    if(page>1)url.searchParams.set('page',page)
    const html=await readPage(url,request)
    const scripts=html.matchAll(/<script\b[^>]*data-ssr-state="true"[^>]*>([\s\S]*?)<\/script>/gi)
    let listings
    for(const [,body] of scripts){
      const state=JSON.parse(body)
      if(state.vacancies?.list){listings=state.vacancies;break}
    }
    const {list,meta}=listings||{}
    if(!Array.isArray(list)||meta?.currentPage!==page||!Number.isInteger(meta.totalPages)||
       meta.totalPages<0||meta.totalPages>100||(!list.length&&meta.totalResults!==0))
      throw Error('Неполная выдача Хабр Карьеры')
    for(const x of list){
      if(x.archived||x.hidden||!/\bIntern\b|стаж[её]р/i.test(x.salaryQualification?.title))continue
      if(!Number.isSafeInteger(x.id)||x.href!=='/vacancies/'+x.id)continue
      const title=text(x.title),org=text(x.company?.title)
      if(!title||!org)continue
      const skills=titles(x.skills),areas=titles(x.divisions),cities=titles(x.locations)
      const skill=skills.find(v=>title.toLowerCase().includes(v.toLowerCase()))||
        skills.find(v=>/^(SQL|JavaScript|Python|Тестирование|Java|PHP|C#)$/i.test(v))||skills[0]||areas[0]
      const schedule=x.employment==='full_time'?'Полный рабочий день':
        x.employment==='part_time'?'Неполный рабочий день':undefined
      const salary=text(x.salary?.formatted)
      const date=text(x.publishedDate?.date).slice(0,10)
      const item=internship({id:'habr-'+x.id,title,org,source:'Хабр Карьера',
        url:url.origin+x.href,region:cities.join(', ')||(x.remoteWork?'Удалённо':'Место не указано'),
        format:x.remoteWork?'Удалённо':/гибрид/i.test(title)?'Гибрид':'Не указан',
        skill:skill||'Уточните у работодателя',skills,
        desc:[areas.join(', '),skills.join(' · ')].filter(Boolean).join('. ')||'Условия указаны в объявлении.',
        ...(salary?{salary}:{}),
        ...(schedule?{schedule}:{}),...(/^\d{4}-\d{2}-\d{2}$/.test(date)?{published:date}:{})})
      items.set(item.id,item)
    }
    if(list.some(x=>!x.archived&&!x.hidden)&&!items.size)throw Error('Не удалось разобрать позиции')
    if(page>=meta.totalPages)break
  }
  return [...items.values()]
}

export async function fromYandex(request=fetch){
  const url=new URL('https://yandex.ru/yaintern/internship')
  const html=await readPage(url,request)
  const cards=html.split(/<div\s+class="card-wrapper"\s*>/i).slice(1)
  if(!cards.some(c=>/\brecruitment_(open|closed)\b/.test(c)))throw Error('Нет статусов набора')
  const items=new Map()
  for(const block of cards){
    if(!/\brecruitment_open\b/.test(block))continue
    const name=text(block.match(/<h4 class="card-heading[^"]*">([\s\S]*?)<\/h4>/i)?.[1])
    const desc=text(block.match(/<p class="description[^"]*">([\s\S]*?)<\/p>/i)?.[1])
    const link=block.match(/href="(?:https:\/\/yandex\.ru)?(\/yaintern\/[a-z0-9_-]+)"/i)?.[1]
    // Some tracks only link to the public application form. Use the programme page in that case.
    if(!name||!desc||(!link&&!block.includes('href="https://forms.yandex.ru/')))continue
    const id='ya-'+createHash('sha256').update(link||name).digest('hex').slice(0,16)
    items.set(id,internship({id,title:'Стажировка · '+name,org:'Яндекс',source:'Young&&Yandex',
      desc,skill:/тестирован/i.test(name)?'Тестирование':name,
      region:'Города указаны в программе',url:link?url.origin+link:url.href}))
  }
  if(!items.size&&cards.some(c=>/\brecruitment_open\b/.test(c)))throw Error('Не удалось разобрать набор')
  return [...items.values()]
}
