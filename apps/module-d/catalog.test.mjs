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
