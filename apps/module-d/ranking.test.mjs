import { DatabaseSync } from 'node:sqlite'
import { seed } from './samples.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rank, registry } from './logic.mjs'

test('Отбор действующих омских организаций из исходного реестра', () => {
  const result = registry(fs.readFileSync(new URL('./data/registry.csv', import.meta.url)))
  assert.equal(result.total, 32479)
  assert.equal(result.active55, 128)
  assert.equal(result.list.length, 127)
  assert.equal(result.duplicates, 0)
  assert.equal(result.bad, 1)
  assert.equal(result.excluded.length, 1)
  assert.equal(result.excluded[0].inn, '554003133')
  assert.match(result.excluded[0].reason, /Неполный ИНН \(9 цифр вместо 10\)/)
  assert.equal(
    result.list.some((c) => c.inn === '554003133' || c.inn === '0554003133'),
    false,
  )
})

test('Синтетический отбор: дубль ИНН, иной регион, аннулированная запись и неполный ИНН', () => {
  const csv = [
    'INN;Name_Organization;Status;Date_Decision',
    '5504087176;ООО Тест Один;Действует;16.04.2014',
    '5504087176;ООО Тест Один Дубль;Действует;16.04.2014',
    '7707083893;ПАО Иной Регион;Действует;01.01.2020',
    '5504158130;ООО Аннулированная;Аннулирована;05.06.2019',
    '554003133;ООО Неполный ИНН;Действует;12.04.2022',
    '5504087170;ООО Неверная Контрольная;Действует;12.04.2022',
    '5506187793;;Действует;18.02.2021',
  ].join('\r\n')
  const result = registry(Buffer.from(csv, 'utf8'))
  assert.equal(result.total, 7)
  assert.equal(result.active55, 5)
  assert.equal(result.list.length, 1)
  assert.equal(result.list[0].inn, '5504087176')
  assert.equal(result.duplicates, 1)
  assert.equal(result.bad, 3)
  assert.deepEqual(
    result.excluded.map((x) => [x.inn, x.reason]),
    [
      ['554003133', 'Неполный ИНН (9 цифр вместо 10)'],
      ['5504087170', 'Неверная контрольная цифра ИНН'],
      ['5506187793', 'Отсутствует наименование организации'],
    ],
  )
})

test('Автообновление реестра и сохранение выборки при ошибке', async (t) => {
  const tmp = fs.mkdtempSync(join(tmpdir(), 'qubit-reg-'))
  const regPath = join(tmp, 'registry.csv')
  const dbPath = join(tmp, 'test.sqlite')
  let port = 0
  const header = 'INN;Name_Organization;Status;Date_Decision'
  const r1 = '5504087176;ООО Тест Один;Действует;16.04.2014'
  const r2 = '5504158130;ООО Тест Два;Действует;05.06.2019'
  const r3 = '5506187793;ООО Тест Три;Действует;18.02.2021'
  const r4 = '5528200624;ООО Тест Четыре;Действует;30.04.2014'
  fs.writeFileSync(regPath, [header, r1, r2].join('\r\n'), 'utf8')
  const p = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
    env: {
      ...process.env,
      PORT: String(port),
      QUBIT_DATA: dbPath,
      QUBIT_REGISTRY: regPath,
      QUBIT_REFRESH_MS: '200',
    },
  })
  const exited = once(p, 'exit')
  const [message] = await Promise.race([once(p.stdout, 'data'), exited.then(() => assert.fail('Сервер не запустился'))])
  port = Number(String(message).trim().split(':').at(-1))
  t.after(async () => {
    p.kill()
    await exited
    fs.rmSync(tmp, { recursive: true, force: true })
  })
  let cookie = ''
  const req = async (path, data = {}) => {
    const res = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
      method: 'POST',
      headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const out = await res.json()
    assert.equal(res.status, 200, JSON.stringify(out))
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    return out
  }
  const snapshot = async () => {
    const state = await req('state')
    assert.equal(state.reg, undefined)
    assert.equal(state.warning, undefined)
    const db = new DatabaseSync(dbPath)
    try {
      const data = JSON.parse(db.prepare('SELECT body FROM state WHERE id=1').get().body)
      return { size:state.companies.length, time:data.reg.time }
    } finally { db.close() }
  }
  const update = async rows => {
    fs.writeFileSync(regPath, rows.join('\r\n'), 'utf8')
    await new Promise(resolve=>setTimeout(resolve,450))
    return snapshot()
  }
  const first = await snapshot()
  assert.equal(first.size,2)
  const second = await update([header,r1,r2,r3])
  assert.equal(second.size,3)
  assert.notEqual(second.time,first.time)
  const third = await update([header,r1,r2,r3,r4])
  assert.equal(third.size,4)
  assert.notEqual(third.time,second.time)
  assert.deepEqual(await update(['WRONG_COL;OTHER','1;2']),third)
  const restored = await update([header,r1,r2,r3,r4])
  assert.equal(restored.size,4)
  assert.notEqual(restored.time,third.time)
})

test('Вклад 7,5 и проверка семи слагаемых балла', () => {
  const weights = [15, 25, 10, 15, 15, 10, 10]
  const companies = [
    { inn: '5504087176', name: 'Компания А', date: '16.04.2014' },
    { inn: '5504158130', name: 'Компания Б', date: '05.06.2019' },
  ]
  const events = [
    { ids: ['5504087176'], start: '2026-01-10', end: '2026-01-11', aud: 'Школьники', kind: 'Урок', status: 'published' },
    { ids: ['5504087176'], start: '2026-02-10', end: '2026-02-11', aud: 'Студенты', kind: 'Практикум', status: 'published' },
    { ids: ['5504087176'], start: '2026-03-10', end: '2026-03-11', aud: 'Специалисты', kind: 'Интенсив', status: 'published' },
    { ids: ['5504087176'], start: '2026-04-10', end: '2026-04-11', aud: 'Учителя', kind: 'Форум', status: 'published' },
    { ids: ['5504158130'], start: '2026-05-01', end: '2026-05-02', aud: 'Школьники', kind: 'Урок', status: 'published' },
    { ids: ['5504158130'], start: '2026-06-01', end: '2026-06-02', aud: 'Студенты', kind: 'Практикум', status: 'published' },
  ]
  const ranked = rank(companies, events, weights, '2026-12-16')
  const a = ranked.find((c) => c.inn === '5504087176')
  const b = ranked.find((c) => c.inn === '5504158130')
  assert.deepEqual(a.v, [4, 4, 8, 8, 4, 4, 4])
  assert.equal(a.score, 100)
  assert.deepEqual(b.v, [2, 2, 4, 4, 2, 2, 2])
  assert.deepEqual(b.parts, [7.5, 12.5, 5, 7.5, 7.5, 5, 5])
  assert.equal(b.score, 50)
  assert.equal(
    b.parts.reduce((s, x) => s + x, 0),
    b.score,
  )
})

test('Нулевой максимум, переход года, включительные дни, будущее, отклонение и равные баллы', () => {
  const weights = [15, 25, 10, 15, 15, 10, 10]
  const empty = rank(
    [
      { inn: '5504158130', name: 'Б', date: '01.01.2020' },
      { inn: '5504087176', name: 'А', date: '01.01.2020' },
    ],
    [],
    weights,
    '2026-12-16',
  )
  assert.equal(empty[0].inn, '5504087176')
  assert.equal(empty[0].score, 0)
  assert.deepEqual(empty[0].parts, [0, 0, 0, 0, 0, 0, 0])

  const border = rank(
    [{ inn: '5504087176', name: 'А', date: '01.01.2020' }],
    [
      { ids: ['5504087176'], start: '2025-12-15', end: '2025-12-18', aud: 'Школьники', kind: 'Урок', status: 'published' },
      { ids: ['5504087176'], start: '2026-12-16', end: '2026-12-16', aud: 'Школьники', kind: 'Урок', status: 'published' },
      { ids: ['5504087176'], start: '2026-12-17', end: '2026-12-19', aud: 'Студенты', kind: 'Интенсив', status: 'published' },
      { ids: ['5504087176'], start: '2026-05-01', end: '2026-05-03', aud: 'Специалисты', kind: 'Форум', status: 'rejected' },
      { ids: ['5504087176'], start: '2026-05-05', end: '2026-05-06', aud: 'Учителя', kind: 'Лекция', status: 'waiting' },
    ],
    weights,
    '2026-12-16',
  )
  assert.deepEqual(border[0].v, [2, 2, 5, 3, 1, 1, 2])

  const tie = rank(
    [
      { inn: '5504158130', name: 'Событие в этом году', date: '01.01.2020' },
      { inn: '5504087176', name: 'Событие два года назад', date: '01.01.2020' },
    ],
    [
      { ids: ['5504087176'], start: '2024-01-10', end: '2024-01-10', aud: 'Школьники', kind: 'Урок', status: 'published' },
      { ids: ['5504158130'], start: '2026-01-10', end: '2026-01-10', aud: 'Школьники', kind: 'Урок', status: 'published' },
    ],
    [100, 0, 0, 0, 0, 0, 0],
    '2026-12-16',
  )
  assert.equal(tie[0].score, tie[1].score)
  assert.equal(tie[0].inn, '5504158130')
})

test('Пользователь не может менять веса рейтинга', async (t) => {
  const tmp = fs.mkdtempSync(join(tmpdir(), 'qubit-w-'))
  let port = 0
  const p = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
    env: { ...process.env, PORT: String(port), QUBIT_DATA: join(tmp, 'test.sqlite') },
  })
  const exited = once(p, 'exit')
  const [message] = await Promise.race([once(p.stdout, 'data'), exited.then(() => assert.fail('Сервер не запустился'))])
  port = Number(String(message).trim().split(':').at(-1))
  t.after(async () => {
    p.kill()
    await exited
    fs.rmSync(tmp, { recursive: true, force: true })
  })
  let cookie = ''
  const req = async (path, data = {}, expected = 200) => {
    const res = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
      method: 'POST',
      headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const out = await res.json()
    assert.equal(res.status, expected, JSON.stringify(out))
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    return out
  }
  await req('weights', { values: [14, 25, 10, 15, 15, 10, 10] }, 403)
  await req('weights', { values: [16, 25, 10, 15, 15, 10, 10] }, 403)
  await req('weights', { values: [-5, 30, 15, 15, 15, 15, 15] }, 403)
  await req('weights', { values: [20, 20, 10, 15, 15, 10, 10] }, 403)
  const s = await req('state')
  assert.deepEqual(s.weights, [15, 25, 10, 15, 15, 10, 10])
})

test('Изменение ТОП-10 и рекомендации после публикации в учебном режиме', async (t) => {
  const tmp = fs.mkdtempSync(join(tmpdir(), 'qubit-top-'))
  let port = 0
  const p = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
    env: { ...process.env, PORT: String(port), QUBIT_DATA: join(tmp, 'test.sqlite') },
  })
  const exited = once(p, 'exit')
  const [message] = await Promise.race([once(p.stdout, 'data'), exited.then(() => assert.fail('Сервер не запустился'))])
  port = Number(String(message).trim().split(':').at(-1))
  t.after(async () => {
    p.kill()
    await exited
    fs.rmSync(tmp, { recursive: true, force: true })
  })
  const cookies = {}
  const req = async (role, path, data = {}, expected = 200) => {
    const res = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
      method: 'POST',
      headers: { cookie: cookies[role] || '', 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const out = await res.json()
    assert.equal(res.status, expected, JSON.stringify(out))
    if (res.headers.has('set-cookie')) cookies[role] = res.headers.get('set-cookie').split(';')[0]
    return out
  }
  const isTopEvent = (state, event) =>
    event.ids.some((id) => state.companies.find((c) => c.inn === id)?.pos <= 10)

  const base = await req('guest', 'state')
  assert.equal(base.demo, false)
  assert.equal(
    base.events.every((e) => e.ids.length === 0),
    true,
  )
  assert.equal(
    base.companies.every((c) => c.score === 0),
    true,
  )

  for (const role of ['partner', 'moderator'])
    await req(role, 'login', { login: role, password: 'Qubit12-' + role })

  const setTraining = demo => {
    const db = new DatabaseSync(join(tmp,'test.sqlite'))
    try {
      const data = JSON.parse(db.prepare('SELECT body FROM state WHERE id=1').get().body)
      data.demo = demo
      if (demo) data.training = [...data.events.filter(e=>e.source==='План области'), ...seed(data)]
      db.prepare('UPDATE state SET body=? WHERE id=1').run(JSON.stringify(data))
    } finally { db.close() }
  }
  setTraining(true)
  const before = await req('guest', 'state')
  assert.equal(before.demo, true)
  const c10Before = before.companies[9]
  const c11Before = before.companies[10]
  assert.equal(c10Before.pos, 10)
  assert.equal(c11Before.pos, 11)
  const ev10Before = before.events.find((e) => e.ids.includes(c10Before.inn))
  const ev11Before = before.events.find((e) => e.ids.includes(c11Before.inn))
  assert.equal(isTopEvent(before, ev10Before), true)
  assert.equal(isTopEvent(before, ev11Before), false)

  const end = new Date(before.day)
  const start = new Date(+end - 6 * 86400000).toISOString().slice(0, 10)
  const row = [
    'Лаборатория данных',
    start,
    before.day,
    'Студенты, Специалисты',
    'Учебное событие для проверки рейтинга',
    c11Before.name,
    c11Before.inn,
    'Интенсив',
    '801',
  ]
  const text =
    'title;start;end;aud;desc;org;inn;kind;no\r\n' +
    row.map((x) => '"' + x.replaceAll('"', '""') + '"').join(';')
  await req('partner', 'import', { text, demo: true })

  const pending = await req('guest', 'state')
  assert.equal(pending.companies.find((c) => c.inn === c11Before.inn).pos, 11)
  assert.equal(pending.companies.find((c) => c.inn === c11Before.inn).score, c11Before.score)
  assert.equal(pending.companies.find((c) => c.inn === c10Before.inn).pos, 10)
  assert.equal(
    pending.events.some((e) => e.title === 'Лаборатория данных'),
    false,
  )

  const modState = await req('moderator', 'state')
  const queued = modState.queue.find((e) => e.title === 'Лаборатория данных')
  assert.ok(queued)
  await req('moderator', 'edit', {
    demo: true,
    id: queued.id,
    title: queued.title,
    start: queued.start,
    end: queued.end,
    aud: queued.aud,
    desc: queued.desc,
    org: queued.org,
    inn: queued.ids.join(','),
    kind: queued.kind,
    no: queued.no,
  })

  const after = await req('guest', 'state')
  const c11After = after.companies.find((c) => c.inn === c11Before.inn)
  const c10After = after.companies.find((c) => c.inn === c10Before.inn)
  assert.equal(c11After.pos <= 10, true)
  assert.equal(c11After.score > c11Before.score, true)
  assert.equal(c10After.pos, 11)
  const publishedLab = after.events.find((e) => e.title === 'Лаборатория данных')
  const ev10After = after.events.find((e) => e.id === ev10Before.id)
  assert.ok(publishedLab)
  assert.equal(isTopEvent(after, publishedLab), true)
  assert.equal(isTopEvent(after, ev10After), false)

  setTraining(false)
  const restored = await req('guest', 'state')
  assert.equal(restored.demo, false)
  assert.equal(
    restored.events.every((e) => e.ids.length === 0),
    true,
  )
  assert.equal(
    restored.companies.every((c) => c.score === 0),
    true,
  )
})
