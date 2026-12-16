import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fromHabr, fromYandex } from './internships.mjs'
import { createCatalog } from './catalog.mjs'

const page=(list,currentPage=1,totalPages=1)=>new Response(
  '<script type="application/json" data-ssr-state="true">'+
  JSON.stringify({vacancies:{list,meta:{currentPage,totalPages}}})+'</script>')
const role=id=>({id,href:'/vacancies/'+id,title:'Стажёр Java '+id,company:{title:'Команда'},
  employment:'part_time',remoteWork:true,publishedDate:{date:'2026-11-18T10:00:00+03:00'},
  salaryQualification:{title:'Стажёр (Intern)'},locations:null,skills:[{title:'SQL'}],divisions:[]})
const card=(name,status,href)=>'<div class="card-wrapper"><div class="recruitment recruitment_'+status+'"></div>'+
  '<h4 class="card-heading">'+name+'</h4><p class="description">Учебные&nbsp;данные</p><a href="'+href+'"></a></div>'
test('Все страницы уровня Intern, без повторов, закрытых и посторонних ссылок',async()=>{
  const items=await fromHabr(async url=>{
    assert.equal(url.searchParams.get('qid'),'1')
    if(url.searchParams.get('page')==='2')return page([role(1),role(2)],2,2)
    return page([role(1),{...role(3),archived:true},{...role(4),href:'https://example.org/'},
      {...role(5),salaryQualification:{title:'Middle'}}],1,2)
  })
  assert.deepEqual(items.map(x=>x.id),['habr-1','habr-2'])
  assert.ok(items.every(j=>j.section==='internships'&&j.format==='Удалённо'&&!j.example))
  assert.equal(items[0].published,'2026-11-18')
  assert.equal(items[0].url,'https://career.habr.com/vacancies/1')
  await assert.rejects(fromHabr(async ()=>page([role(1)],1,2)))
})
test('В программах Яндекса учитывается только открытый набор',async()=>{
  const html=card('Бэкенд','open','https://yandex.ru/yaintern/backend')+
    card('ML','closed','https://yandex.ru/yaintern/ml')+
    card('Тест','open','https://example.org/yaintern/other')
  const rows=await fromYandex(async()=>new Response(html))
  assert.equal(rows.length,1)
  assert.equal(rows[0].url,'https://yandex.ru/yaintern/backend')
  assert.match(rows[0].desc,/Учебные данные/)
  await assert.rejects(fromYandex(async()=>new Response('<html>Ошибка</html>')))
  assert.deepEqual(await fromYandex(async()=>new Response(card('ML','closed','https://yandex.ru/yaintern/ml'))),[])
})
test('Общий запуск, пауза между обновлениями и сохранение последней версии каждого источника',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'qubit-feed-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const target=join(dir,'public.json')
  let now=1000000, calls=0
  const catalog=createCatalog({target,now:()=>now, sources:{
    a:async()=>{if(++calls===2)throw Error('offline');return [{source:'a',id:'a',section:'internships'}]},
    b:async()=>calls===1?[{source:'b',id:'b',section:'internships'}]:[]}})
  const run=catalog.refresh()
  assert.equal(catalog.status().running,true)
  await Promise.all([run,catalog.refresh()])
  await catalog.refresh()
  assert.equal(calls,1)
  assert.equal(catalog.items().length,2)
  now+=180000
  await catalog.refresh()
  assert.deepEqual(catalog.status().failed,['a'])
  assert.equal(catalog.status().running,false)
  assert.deepEqual(JSON.parse(readFileSync(target)).map(j=>j.id),['a'])
})
