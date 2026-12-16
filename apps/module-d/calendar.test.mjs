import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const columns = 'title;start;end;aud;desc;org;inn;kind;no'
const csv = (...rows) => [columns, ...rows].join('\r\n')

test('План, диагностика CSV, атомарный импорт и решения модератора', { timeout: 15000 }, async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'qubit-calendar-'))
  const port = 35000 + (process.pid % 20000)
  const server = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
    env: { ...process.env, PORT: port, QUBIT_DATA: join(tmp, 'calendar.sqlite') },
  })
  const exited = once(server, 'exit')
  t.after(async () => {
    server.kill()
    await exited
    rmSync(tmp, { recursive: true, force: true })
  })
  await Promise.race([
    once(server.stdout, 'data'),
    exited.then(([code]) => assert.fail(`Сервер завершился с кодом ${code}`)),
  ])

  const cookies = new Map()
  async function request(role, action, body = {}, status = 200) {
    const response = await fetch(`http://127.0.0.1:${port}/api/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie: cookies.get(role) ?? '' },
      body: JSON.stringify({ demo: false, ...body }),
    })
    const result = await response.json()
    assert.equal(response.status, status, JSON.stringify(result).slice(0, 300))
    const cookie = response.headers.get('set-cookie')
    if (cookie) cookies.set(role, cookie.split(';')[0])
    return result
  }

  const before = await request('guest', 'state')
  const plan = JSON.parse(readFileSync(new URL('./data/plan.json', import.meta.url), 'utf8'))
  assert.equal(plan.length, 17)
  assert.deepEqual(before.events, plan)
  assert.equal(plan[1].period, 'В течение месяца')
  assert.deepEqual([plan[2].start, plan[2].end], ['2027-09-01', '2028-08-31'])

  for (const role of ['partner', 'moderator']) {
    await request(role, 'login', { login: role, password: `Qubit12-${role}` })
  }
  const { inn } = before.companies[0]
  const row = (title, start = before.day, company = inn) =>
    `${title};${start};${before.day};Студенты;"Разбор; пример ""А""\r\nПродолжение";Учебный центр;${company};Практикум;901`
  const approved = row('Учебное событие А')
  const rejected = row('Учебное событие Б')

  const { preview } = await request('partner', 'preview', { text: csv(approved) })
  assert.equal(preview[0].line, 2)
  assert.equal(preview[0].desc, 'Разбор; пример "А"\r\nПродолжение')
  assert.deepEqual((await request('partner', 'state')).mine, [])
  assert.deepEqual((await request('moderator', 'state')).queue, [])

  const diagnose = async (action, text, message) => {
    assert.match((await request('partner', action, { text }, 400)).error, message)
  }
  await diagnose('preview', csv(row('Дата', '2026-02-30')), /Строка 2.*поле start.*ГГГГ-ММ-ДД/)
  await diagnose('preview', csv(row('ИНН', before.day, '0000000000')), /Строка 2.*поле inn.*реестр/)
  await diagnose('preview', csv('Короткая;запись'), /Строка 2.*9 полей/)
  await diagnose('preview', csv('"Оборванная'), /Строка 2.*кавычки/i)
  await diagnose('preview', csv(approved, approved), /Строка 4.*Повтор/i)
  await diagnose('import', csv(approved, '', row('Дата', '2026-02-30')), /Строка 5.*поле start/)
  assert.deepEqual((await request('partner', 'state')).mine, [])

  await request('partner', 'import', { text: csv(approved, rejected) })
  assert.deepEqual((await request('guest', 'state')).events, before.events)
  assert.deepEqual((await request('guest', 'state')).companies, before.companies)
  const { queue } = await request('moderator', 'state')
  const [yes, no] = queue
  await request('moderator', 'reject', { id: no.id, reason: '  Уточнить описание  ' })
  assert.equal((await request('partner', 'state')).mine.find(({ id }) => id === no.id).reason, 'Уточнить описание')
  assert.deepEqual((await request('guest', 'state')).companies, before.companies)
  await request('moderator', 'edit', { ...yes, inn })
  const published = await request('guest', 'state')
  assert.equal(published.events.find(({ id }) => id === yes.id).status, 'published')
  assert.equal(published.events.some(({ id }) => id === no.id), false)
  assert.equal(published.companies.find((company) => company.inn === inn).v[0], before.companies[0].v[0] + 1)

  const manual = { ...yes, id: 0, title: 'Переход между годами', start: '2027-12-30', end: '2028-01-02', inn: '' }
  await request('moderator', 'edit', manual)
  const created = (await request('guest', 'state')).events.find((event) => event.title === manual.title)
  assert.deepEqual([created.start, created.end], [manual.start, manual.end])
  await request('moderator', 'edit', { ...manual, id: created.id, end: '2028-01-03' })
  const edited = (await request('guest', 'state')).events.find(({ id }) => id === created.id)
  assert.equal(edited.end, '2028-01-03')

  const planned = plan[1]
  await request('moderator', 'edit', { ...planned, end: '2027-09-29' })
  const adjusted = (await request('guest', 'state')).events.find(({ id }) => id === planned.id)
  assert.equal(adjusted.end, '2027-09-29')
  assert.equal(adjusted.period, 'В течение месяца')
  assert.equal(adjusted.datesEdited, true)
})
