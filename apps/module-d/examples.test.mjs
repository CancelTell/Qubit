import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { registry } from './logic.mjs'
import { withInternships, projection } from './examples.mjs'

test('Примеры стажировок отделены от выгрузки и уступают место открытым позициям', () => {
  const jobs = [{ id: 'one', section: 'jobs' }]
  const result = withInternships(jobs)
  const examples = result.filter((j) => j.section === 'internships')
  assert.equal(examples.length, 6)
  assert.equal(new Set(examples.map((j) => j.id)).size, 6)
  assert.equal(new Set(examples.map((j) => j.format)).size, 3)
  assert.ok(
    examples.every(
      (j) =>
        j.example &&
        !j.url &&
        j.source === 'Учебный пример' &&
        j.hours > 0 &&
        j.desc &&
        j.nice &&
        j.region === 'Омск',
    ),
  )
  assert.deepEqual(withInternships(result), result)
  assert.equal(jobs.length, 1)
  const real = { section: 'internships', id: 'trud-123', source: 'Работа России' }
  assert.deepEqual(withInternships([...jobs, real]), [...jobs, real])
})

test('Условные связи стабильны, доступны в обе стороны и не меняют исходный календарь', () => {
  const events = JSON.parse(readFileSync(new URL('data/plan.json', import.meta.url)))
  const list = registry(readFileSync(new URL('data/registry.csv', import.meta.url))).list
  const weights = [15, 25, 10, 15, 15, 10, 10]
  const before = structuredClone(events)
  const sample = projection(list, events, weights)
  assert.equal(sample.day, '2028-12-31')
  assert.deepEqual(projection(list, events, weights), sample)
  assert.deepEqual(before, events)
  assert.equal(Object.keys(sample.links).length, 17)
  const series = events.filter((e) => /урок цифры/i.test(e.title))
  assert.ok(series.length > 1)
  assert.equal(new Set(series.map((e) => sample.links[e.id][0])).size, 1)
  assert.ok(Object.values(sample.links).some((ids) => ids.length === 1))
  assert.ok(sample.companies.filter((c) => c.score > 0).length >= 10)
  for (const [id, ids] of Object.entries(sample.links)) {
    assert.equal(new Set(ids).size, ids.length)
    for (const inn of ids) {
      const company = sample.companies.find((c) => c.inn === inn)
      assert.ok(
        company &&
          company.v[0] === Object.values(sample.links).filter((v) => v.includes(inn)).length,
        id,
      )
    }
  }
  assert.equal(projection(list, [], weights), null)
  assert.equal(projection(list, [{ ...events[0], source: 'Модератор' }], weights), null)
  events[0].ids = [list[0].inn]
  assert.equal(projection(list, events, weights), null)
})

test('Учебный набор связывает обе позиции с командой и ближайшим занятием без заявок и ИНН', async () => {
  const { learningSet } = await import('./examples.mjs')
  for (const day of ['2026-12-17', '2026-12-31', '2028-02-29']) {
    const data = learningSet(day)
    assert.deepEqual(learningSet(day), data)
    assert.equal(data.employers.length, 6)
    assert.equal(data.jobs.length, 12)
    assert.equal(new Set(data.jobs.map((j) => j.id)).size, 12)
    assert.equal(new Set(data.events.map((e) => e.id)).size, 6)
    for (const employer of data.employers) {
      const jobs = data.jobs.filter((j) => j.team === employer.team)
      assert.deepEqual(jobs.map((j) => j.section).sort(), ['internships', 'jobs'])
      assert.equal(jobs[0].skill, jobs[1].skill)
      assert.ok(
        jobs.every(
          (j) =>
            j.example &&
            !j.url &&
            j.org === employer.name &&
            j.pay &&
            j.screening &&
            j.schedule &&
            j.result,
        ),
      )
      const event = data.events.find((e) => e.team === employer.team)
      assert.ok(
        event.example && event.start > day && event.end === event.start && !event.ids.length,
      )
      assert.ok(event.time && event.place && event.org === employer.name)
      assert.ok(![0, 6].includes(new Date(event.start).getUTCDay()))
      assert.doesNotMatch(event.start, /-(12-31|01-0[1-8])$/)
    }
  }
})
test('Учебная выгрузка сохраняет график, опыт и направление, не выпускает ссылок на площадку', async () => {
  const { merge } = await import('./catalog.mjs')
  const { learningSet } = await import('./examples.mjs')
  const { jobs } = learningSet('2026-12-17')
  const imported = merge([], jobs, true)
  assert.deepEqual(imported.errors, [])
  assert.equal(imported.items.length, jobs.length)
  imported.items.forEach((v, i) => {
    const original = jobs[i]
    assert.equal(v.example, true)
    assert.equal(v.hours, original.hours)
    assert.equal(v.format, original.format)
    assert.equal(v.experience, original.experience)
    assert.equal(v.section, original.section)
    assert.equal(v.team, original.team)
    assert.equal(v.url, '')
  })
})

test('Поиск по учебным данным возвращает открываемые карточки и сохраняет контекст', async () => {
  await import('./web/search.js')
  const { learningSet } = await import('./examples.mjs')
  const day = '2026-12-17'
  const state = { day, learning: learningSet(day), events: [], companies: [], jobs: [] }
  const engine = globalThis.QubitSearch
  const memory = {}
  const ask = (q) => engine.find(q, memory, state)
  assert.deepEqual(
    ask('Учебные вакансии SQL').cards.map((c) => c.id),
    ['example-data-job', 'example-bi-job'],
  )
  assert.ok(engine.context(memory).filters.educational)
  assert.equal(ask('второй вариант').cards[0].id, 'example-bi-job')
  assert.equal(ask('Только удалённо').cards[0].id, 'example-bi-job')
  assert.deepEqual(
    ask('Учебные встречи SQL')
      .cards.map((c) => c.id)
      .sort(),
    ['meet-bi', 'meet-data'],
  )
  assert.equal(ask('Учебные компании').cards[0].id, 'team-data')
  assert.equal(ask('Вакансии SQL').cards.length, 0)
})
