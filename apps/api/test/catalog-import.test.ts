import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createApp } from '../src/app.ts'
import { fixtureAdapter, openImportedCatalog } from '../src/catalog/import.ts'

test('повтор сохраняет один снимок, повторы ID и записи не в выдаче исключены', async (t) => {
  const store = openImportedCatalog(':memory:')
  t.after(() => store.close())
  const rows = await fixtureAdapter()
  const [active, closed, uncertain] = rows
  assert.ok(active && closed && uncertain)
  const records = [
    active,
    active,
    { ...closed, status: 'closed' as const },
    { ...uncertain, status: 'unconfirmed' as const },
  ]
  const first = await store.sync(() => records)
  const second = await store.sync(() => [...records].reverse())
  assert.equal(first.status, 'ok')
  assert.equal(first.version, second.version)
  assert.equal(first.received, 4)
  assert.equal(first.unique, 3)
  assert.equal(store.active().length, 1)
  assert.equal(store.journal().length, 2)
  assert.equal(store.snapshot().length, 3)
})

test('сбой скрывает неподтверждённое, хранит снимок после открытия и повтор восстанавливает выдачу', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'qubit-import-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'catalog.sqlite')
  const store = openImportedCatalog(file)
  const first = await store.sync(fixtureAdapter)
  const failed = await store.sync(() => {
    throw new Error('недоступно')
  })
  assert.equal(failed.status, 'failed')
  store.close()
  const reopened = openImportedCatalog(file)
  t.after(() => reopened.close())
  assert.equal(reopened.active().length, 0)
  assert.equal(reopened.snapshot().length, 5)
  assert.equal((await reopened.sync(fixtureAdapter)).version, first.version)
  assert.equal(reopened.active().length, 5)

  const app = createApp(join(dir, 'demo.sqlite'))
  t.after(() => app.close())
  const demo = await app.inject('/api/v1/vacancies')
  assert.equal(demo.json().source, 'demo')
  assert.equal(demo.json().items.length, 3)
})

test('изменённый снимок получает новую версию, конфликт дублей сохраняет прежнюю', async (t) => {
  const store = openImportedCatalog(':memory:')
  t.after(() => store.close())
  const rows = await fixtureAdapter()
  const first = await store.sync(() => rows)
  const row = rows[0]
  assert.ok(row)
  const changed = await store.sync(() => [{ ...row, status: 'closed' }])
  assert.notEqual(changed.version, first.version)
  assert.equal(store.snapshot(first.version).length, 5)
  assert.equal(store.active().length, 0)
  const failed = await store.sync(() => [row, { ...row, status: 'closed' }])
  assert.equal(failed.status, 'failed')
  assert.equal(failed.version, changed.version)
  assert.equal(store.snapshot().length, 1)
})
