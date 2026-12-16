import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { syncJobs } from './catalog.mjs'

test('Региональная выгрузка исключает повторы и сохраняет последний снимок при сбое', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'qubit-jobs-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  const target = join(dir, 'vacancies.json')
  const row = {
    id: 'test-1', company: {name: 'Архив'}, 'job-name': 'Стажёр SQL',
    region: {region_code: '5500000000000', name: 'Омская область'},
    vac_url: 'http://trudvsem.ru/vacancy/test-1', duty: '<p>Задача</p>',
  }
  const reply = async () => Response.json({results: {vacancies: [
    {vacancy: row}, {vacancy: {...row, id: 'other', region: {region_code:'12'}}}
  ]}})
  const items = await syncJobs(false, reply, target)
  assert.equal(items.length, 1)
  assert.equal(items[0].section, 'internships')
  assert.equal(items[0].url, 'https://trudvsem.ru/vacancy/test-1')
  assert.equal(items[0].desc, 'Задача')
  const before = readFileSync(target, 'utf8')
  await assert.rejects(syncJobs(false, async () => new Response(null, {status: 503}), target))
  row.vac_url = 'https://example.org/'
  await assert.rejects(syncJobs(false, reply, target))
  assert.equal(readFileSync(target, 'utf8'), before)
  row.vac_url = 'https://trudvsem.ru/vacancy/test-1'
  row['job-name'] = 'Программист SQL'
  await syncJobs(false, reply, target)
  assert.equal(JSON.parse(readFileSync(target))[0].section, 'jobs')
})

test('При поиске стажировок читаются все страницы омской выдачи, включая последнюю', async t=>{
  const dir=mkdtempSync(join(tmpdir(),'qubit-pages-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const seen=[]
  const request=async url=>{
    if(url.searchParams.get('text')!=='стажёр')return Response.json({meta:{total:0},results:{}})
    const page=Number(url.searchParams.get('offset'))
    seen.push(page)
    const vacancy={id:String(page),company:{name:'Центр'},'job-name':'Стажёр SQL '+page,
      region:{region_code:'5500000000000',name:'Омская область'},vac_url:'https://trudvsem.ru/vacancy/'+page}
    return Response.json({meta:{limit:1,total:2},results:{vacancies:[{vacancy}]}})
  }
  const jobs=await syncJobs(false,request,join(dir,'jobs.json'))
  assert.deepEqual(seen,[0,1])
  assert.equal(jobs.length,2)
})
