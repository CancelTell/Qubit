import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {registry} from './logic.mjs'
import {withInternships, projection} from './examples.mjs'

test('Примеры стажировок отделены от выгрузки и уступают место открытым позициям',()=>{
  const jobs=[{id:'one',section:'jobs'}]
  const result=withInternships(jobs)
  const examples=result.filter(j=>j.section==='internships')
  assert.equal(examples.length,6)
  assert.equal(new Set(examples.map(j=>j.id)).size,6)
  assert.equal(new Set(examples.map(j=>j.format)).size,3)
  assert.ok(examples.every(j=>j.example && !j.url && j.source==='Учебный пример' && j.hours>0 && j.desc && j.nice && j.region==='Омск'))
  assert.deepEqual(withInternships(result),result)
  assert.equal(jobs.length,1)
  const real={section:'internships',id:'trud-123',source:'Работа России'}
  assert.deepEqual(withInternships([...jobs,real]),[...jobs,real])
})

test('Условные связи стабильны, доступны в обе стороны и не меняют исходный календарь',()=>{
  const events=JSON.parse(readFileSync(new URL('data/plan.json',import.meta.url)))
  const list=registry(readFileSync(new URL('data/registry.csv',import.meta.url))).list
  const weights=[15,25,10,15,15,10,10]
  const before=structuredClone(events)
  const sample=projection(list,events,weights)
  assert.equal(sample.day,'2028-12-31')
  assert.deepEqual(projection(list,events,weights),sample)
  assert.deepEqual(before,events)
  assert.equal(Object.keys(sample.links).length,17)
  assert.ok(sample.companies.filter(c=>c.score>0).length>=10)
  for(const [id,ids] of Object.entries(sample.links)){
    assert.equal(new Set(ids).size,ids.length)
    for(const inn of ids){
      const company=sample.companies.find(c=>c.inn===inn)
      assert.ok(company && company.v[0]===Object.values(sample.links).filter(v=>v.includes(inn)).length,id)
    }
  }
  assert.equal(projection(list,[],weights),null)
  assert.equal(projection(list,[{...events[0],source:'Модератор'}],weights),null)
  events[0].ids=[list[0].inn]
  assert.equal(projection(list,events,weights),null)
})
