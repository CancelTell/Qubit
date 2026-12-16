import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { blind, evaluate, outcomes, type Participant } from '../src/analytics/pilot.ts'
import { createApp } from '../src/app.ts'
import { recommend, training, uniqueNumbers } from '../src/practice/sql.ts'

test('От вакансии к проверке без ответа компании, два владельца и отзыв доступа', async (t) => {
  const app = createApp(':memory:', { anna: 'alpha-123456', ivan: 'bravo-123456' })
  t.after(() => app.close())
  const logs: string[] = []
  for (const name of ['info', 'debug', 'warn', 'error', 'trace', 'fatal'] as const) {
    t.mock.method(app.log, name, (...args: unknown[]) => {
      logs.push(JSON.stringify(args))
    })
  }
  const invoke = async (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    cookie = '',
    payload?: object,
  ) =>
    app.inject({
      method,
      url: `/api/v1/${path}`,
      headers: { cookie },
      ...(payload ? { payload } : {}),
    })
  const login = async (login: string, password: string) => {
    const response = await invoke('POST', 'session', '', { login, password })
    assert.equal(response.statusCode, 200)
    assert.doesNotMatch(response.body, /password|alpha-|bravo-/)
    return String(response.headers['set-cookie']).split(';')[0] as string
  }
  assert.equal((await invoke('GET', 'portfolio')).statusCode, 401)
  assert.equal(
    (await invoke('POST', 'session', '', { login: 'anna', password: 'incorrect' })).statusCode,
    401,
  )
  const anna = await login('anna', 'alpha-123456'),
    ivan = await login('ivan', 'bravo-123456')
  const work = {
    project: 'Архив',
    skill: 'SQL',
    contribution: 'Нашла повторы',
    check: 'Проверить 12 строк',
    share: true,
  }
  const vacancyId = (await invoke('GET', 'vacancies')).json().items[0].id
  assert.equal(
    (await invoke('POST', 'portfolio', ivan, { ...work, owner: 'anna' })).statusCode,
    400,
  )
  const { id } = (await invoke('POST', 'portfolio', anna, work)).json()
  assert.ok(id)
  assert.deepEqual((await invoke('GET', 'portfolio', ivan)).json(), [])
  for (const method of ['GET', 'PUT', 'DELETE'] as const) {
    assert.equal(
      (await invoke(method, `portfolio/${id}`, ivan, method === 'PUT' ? work : undefined))
        .statusCode,
      404,
    )
  }
  const draft = await invoke('POST', 'drafts', anna, { vacancyId, selected: [id] })
  assert.equal(draft.statusCode, 200, draft.body)
  const path = `drafts/${draft.json().id}`
  assert.equal(draft.json().match.desired[0].exampleIndex, null)
  assert.equal(draft.json().match.required[0].exampleIndex, 0)
  assert.equal((await invoke('GET', path, ivan)).statusCode, 404)
  await invoke('PUT', `portfolio/${id}`, anna, { ...work, share: false, project: 'Версия 2' })
  assert.equal(
    (await invoke('POST', 'drafts', anna, { vacancyId, selected: [id] })).statusCode,
    403,
  )
  await invoke('DELETE', `portfolio/${id}`, anna)
  assert.equal(
    (await invoke('POST', 'drafts', anna, { vacancyId, selected: [id] })).statusCode,
    404,
  )
  assert.equal((await invoke('GET', path, anna)).json().examples[0].project, 'Архив')
  const event = (kind: string) => invoke('POST', `${path}/events`, anna, { kind })
  assert.equal((await event('opened')).json().sent, false)
  assert.equal((await event('invited')).statusCode, 409)
  assert.equal((await event('sent')).json().sent, true)
  const task = (await invoke('POST', 'practice', anna, { vacancyId })).json()
  assert.equal(task.basis, 'requirement')
  assert.ok(task.control)
  assert.ok(!('answer' in task.control))
  assert.equal((await invoke('GET', path, anna)).json().outcome, 'unknown')
  assert.equal((await invoke('DELETE', 'session', anna)).statusCode, 200)
  assert.equal((await invoke('GET', path, anna)).statusCode, 401)
  assert.equal((await invoke('GET', path, await login('anna', 'alpha-123456'))).json().sent, true)
  assert.doesNotMatch(logs.join(' '), /alpha-123456|bravo-123456|incorrect|qubit=|cookie|password/i)
})

test('Упражнение и отзыв', () => {
  assert.equal(recommend('TypeScript', 'Проверь SQL на дублях').skill, 'SQL')
  assert.notEqual(recommend('SQL', 'Сверьте номер').task, recommend('SQL').task)
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE documents (number TEXT, title TEXT)')
    const insert = db.prepare('INSERT INTO documents VALUES (?,?)')
    for (const row of training) insert.run(row.number, row.title)
    const result = db.prepare('SELECT DISTINCT number FROM documents ORDER BY number').all()
    assert.deepEqual(
      result.map((x) => x.number),
      uniqueNumbers(training).sort(),
    )
    assert.equal(
      db
        .prepare(
          'SELECT count(*) AS n FROM documents WHERE number IN (SELECT number FROM documents GROUP BY number HAVING count(*)>1)',
        )
        .get()?.n,
      4,
    )
  } finally {
    db.close()
  }
  assert.equal(training.length, 12)
  assert.equal(uniqueNumbers(training).length, 10)
  assert.notEqual(new Set(training.map((x) => x.title)).size, 10)
  assert.equal(recommend('SQL', 'Сверьте номер').feedback, 'Сверьте номер')
  assert.equal(recommend('SQL', 'Сверьте номер').basis, 'feedback')
})

test('Слепая проверка и отдельный учёт пропусков, приглашений и выхода', () => {
  const rows: Participant[] = Array.from({ length: 100 }, (_, i) => ({
    code: `p${i}`,
    group: i < 50 ? 'qubit' : 'control',
    direction: 'SQL',
    task: 'archive-2',
    work: { contribution: 'Вклад', check: 'Сверка', project: 'Архив' },
    advice: i % 50 < 40 ? 'useful' : 'missing',
    review:
      i % 50 < (i < 50 ? 30 : 25)
        ? { correct: true, help: false, explanation: 'Два поля' }
        : i % 50 === 40
          ? { correct: true, help: true, explanation: 'Ключ' }
          : null,
    solution: 'SELECT ...',
    events: [],
  }))
  const first = rows[0]
  const next = rows[1]
  const control = rows[50]
  assert.ok(first && next && control)
  assert.deepEqual(Object.keys(blind(rows)[0] ?? {}).sort(), [
    'code',
    'direction',
    'explanation',
    'solution',
    'task',
  ])
  const result = evaluate(rows)
  assert.equal(result.qubit.k8, 30)
  assert.equal(result.control.k8, 25)
  assert.equal(result.deltaPP, 10)
  assert.equal(result.qubit.missing, 19)
  assert.equal(result.control.total, 50)
  assert.equal(result.qubit.k2, 50)
  assert.equal(result.qubit.k5, 40)
  assert.throws(() => evaluate([...rows, first]))
  assert.throws(() => evaluate([...rows.slice(1), { ...first, task: 'other' }]))
  first.events = ['invited', 'invited', 'job', 'job', 'internship'].map((kind) => ({
    kind,
    training: false,
  }))
  next.events = [
    { kind: 'invited', training: true },
    { kind: 'sent', training: false },
  ]
  control.events = [{ kind: 'rejected', training: false }]
  first.timing = { minutes: 9, checked: true }
  next.timing = { minutes: 13, checked: true }
  control.timing = { minutes: 16, checked: true }
  const { qubit: q, control: b } = outcomes(rows)
  assert.deepEqual(
    [q.k3, q.k6, q.job, q.internship, q.unknown, q.rejected, b.rejected],
    [1, 1, 1, 1, 1, 0, 1],
  )
  assert.deepEqual([q.median, b.median, q.checked, q.submitted, q.coverage], [11, 16, 2, 2, 1])
  next.timing.checked = false
  assert.equal(outcomes(rows).qubit.median, null)
  assert.equal(outcomes(rows).control.median, null)
  assert.equal(outcomes(rows).qubit.coverage, 0.5)
})
