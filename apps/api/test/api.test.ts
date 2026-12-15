import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { compare } from '../src/matching/compare.ts'

const app = createApp(':memory:')
after(() => app.close())
const url = '/api/v1/matches'
const sample = { skill: ' sql ', contribution: 'Нашёл дубли', check: 'Сверил номера' }
const post = (payload: object) => app.inject({ method: 'POST', url, payload })
test('доступность сервера', async () => {
  assert.deepEqual((await app.inject('/health')).json(), { status: 'ok' })
})
test('учебный каталог повторно загружается без дублей', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'qubit-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (let run = 0; run < 2; run++) {
    const local = createApp(join(dir, 'catalog.sqlite'))
    try {
      const res = await local.inject('/api/v1/vacancies')
      assert.equal(res.statusCode, 200)
      assert.equal(res.json().source, 'demo')
      assert.deepEqual(
        res.json().items.map((v: { id: string }) => v.id),
        ['demo-sql', 'demo-test', 'demo-web'],
      )
    } finally {
      await local.close()
    }
  }
})
test('пожелание Docker не блокирует подготовку отклика', async () => {
  const res = await post({ vacancyId: 'demo-sql', examples: [sample] })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), {
    source: 'demo',
    vacancyId: 'demo-sql',
    required: [{ skill: 'SQL', exampleIndex: 0 }],
    desired: [{ skill: 'Docker', exampleIndex: null }],
    next: { action: 'review_examples', skill: null },
  })
})
test('пустой профиль получает следующий шаг', async () => {
  const res = await post({ vacancyId: 'demo-web', examples: [] })
  assert.deepEqual(res.json().next, { action: 'add_example', skill: 'TypeScript' })
})
test('SQL не совпадает с NoSQL, повторный пример не меняет первый', () => {
  const result = compare({ required: ['SQL'], desired: [] }, [
    { ...sample, skill: 'NoSQL' },
    sample,
    sample,
  ])
  assert.equal(result.required[0]?.exampleIndex, 1)
})
test('неизвестная позиция', async () => {
  const res = await post({ vacancyId: 'missing', examples: [] })
  assert.equal(res.statusCode, 404)
  assert.equal(res.json().code, 'VACANCY_NOT_FOUND')
})
test('отклоняем лишние поля, пустые строки и неверный тип без отражения данных', async () => {
  for (const examples of [
    [{ ...sample, skill: ' ' }],
    [{ ...sample, skill: 42 }],
    [{ ...sample, email: 'private' }],
    Array(21).fill(sample),
    null,
  ]) {
    const res = await post({ vacancyId: 'demo-sql', examples })
    assert.equal(res.statusCode, 400)
    assert.deepEqual(res.json(), { code: 'INVALID_INPUT' })
  }
})
test('ограничиваем размер тела', async () => {
  assert.equal((await post({ value: 'x'.repeat(33000) })).statusCode, 413)
})
