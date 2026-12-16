import test from 'node:test'
import assert from 'node:assert/strict'
import { rank, registry, parse } from './logic.mjs'
import fs from 'node:fs'
test('127 компаний и одна неполная запись', () => {
  const r = registry(fs.readFileSync(new URL('./data/registry.csv', import.meta.url)))
  assert.equal(r.list.length, 127)
  assert.equal(r.bad, 1)
})
test('CSV', () =>
  assert.deepEqual(parse('a;b\r\n"c;d";"e""f"'), [
    ['a', 'b'],
    ['c;d', 'e"f'],
  ]))
test('Граница года, будущее и модерация', () => {
  const a = {
    ids: ['55'],
    start: '2025-12-15',
    end: '2025-12-18',
    aud: 'дети',
    kind: 'урок',
    status: 'published',
  }
  const result = rank(
    [{ inn: '55' }],
    [a, { ...a, start: '2027-01-01' }, { ...a, status: 'waiting' }],
    [1, 1, 1, 1, 1, 1, 1],
    '2026-12-16',
  )
  assert.deepEqual(result[0].v, [1, 1, 4, 2, 1, 1, 1])
  assert.equal(result[0].score, 100)
})
