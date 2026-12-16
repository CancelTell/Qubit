import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  createMarketReview,
  openMarketAudit,
  skillFrequency,
} from '../src/analytics/market/audit.ts'
import { fixtureAdapter, openImportedCatalog } from '../src/catalog/import.ts'

const scope = {
  region: 'Омская область',
  role: 'database' as const,
  from: '2026-12-01',
  to: '2026-12-31',
}
const observedAt = '2026-12-15T12:00:00.000Z'

test('SQL обязателен в 2 из 3; повторы, закрытые и чужая выборка не меняют долю', async (t) => {
  const store = openImportedCatalog(':memory:')
  t.after(() => store.close())
  await store.sync(fixtureAdapter)
  const rows = store.active()
  const row = rows[0]
  assert.ok(row)
  const report = skillFrequency(
    [
      ...rows,
      row,
      { ...row, id: 'closed', status: 'closed' },
      { ...row, id: 'uncertain', status: 'unconfirmed' },
      { ...row, id: 'other-region', region: 'Томская область' },
      { ...row, id: 'old', checkedOn: '2026-11-30' },
    ],
    scope,
    ' sql ',
    observedAt,
  )
  assert.deepEqual(report, {
    scope,
    skill: 'sql',
    required: 2,
    denominator: 3,
    share: 2 / 3,
    observedAt,
  })
  assert.equal(
    skillFrequency(rows, { ...scope, region: 'Другой регион' }, 'SQL', observedAt).share,
    null,
  )
})

test('К1 и К7: сохраняется дата, выборка, карточки и независимая сверка; фикстуры не считаются результатом пилота', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'qubit-market-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'audit.sqlite')
  const store = openImportedCatalog(':memory:')
  t.after(() => store.close())
  await store.sync(fixtureAdapter)
  const plan = createMarketReview(store.active(), scope, observedAt)
  const reviews = plan.sample.map((id, i) => ({
    id,
    link: true,
    current: i !== 0,
    experience: true,
    skills: true,
  }))
  const audit = openMarketAudit(file)
  const partial = audit.record(plan, reviews.slice(0, 1))
  assert.equal(partial.k7.checked, 1)
  assert.equal(partial.k7.accuracy, null)
  const result = audit.record(plan, reviews)
  assert.equal(result.observedAt, observedAt)
  assert.equal(result.k7.denominator, 3)
  assert.equal(result.k7.checked, 3)
  assert.equal(result.k7.accuracy, 2 / 3)
  assert.equal(result.k1.demoCompanies, 5)
  assert.equal(result.k1.demoSources, 1)
  assert.equal(result.k1.pilotResult, null)
  assert.throws(() => audit.record(plan, [...reviews, ...reviews]), /Повтор/)
  audit.close()

  const reopened = openMarketAudit(file)
  t.after(() => reopened.close())
  assert.deepEqual(reopened.list(), [partial, result])
})

test('при большом каталоге план выбирает 20 уникальных карточек; пустой отчёт не равен 0%', async (t) => {
  const store = openImportedCatalog(':memory:')
  t.after(() => store.close())
  await store.sync(fixtureAdapter)
  const row = store.active()[0]
  assert.ok(row)
  const many = Array.from({ length: 30 }, (_, i) => ({
    ...row,
    role: 'database' as const,
    id: String(i),
  }))
  const plan = createMarketReview(many, scope, observedAt)
  assert.equal(plan.catalogSize, 30)
  assert.equal(new Set(plan.sample).size, 20)
  const empty = createMarketReview([], scope, observedAt)
  const audit = openMarketAudit(':memory:')
  t.after(() => audit.close())
  assert.equal(audit.record(empty, []).k7.accuracy, null)
  assert.throws(
    () =>
      audit.record(plan, [
        { id: 'unknown', link: true, current: true, experience: true, skills: true },
      ]),
    /выборку/,
  )
})
