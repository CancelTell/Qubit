import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

async function startServer(t, extraEnv = {}) {
  const tmp = fs.mkdtempSync(join(tmpdir(), 'qubit-acc-'))
  const port = 39000 + Math.floor(Math.random() * 10000)
  const dbPath = join(tmp, 'test.sqlite')
  const spawnProc = () => {
    const p = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
      env: { ...process.env, PORT: String(port), QUBIT_DATA: dbPath, ...extraEnv },
    })
    return p
  }
  let proc = spawnProc()
  await once(proc.stdout, 'data')
  const stop = async () => {
    if (proc && !proc.killed && proc.exitCode === null) {
      proc.kill()
      await once(proc, 'exit')
    }
  }
  t.after(async () => {
    await stop()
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
    assert.equal(res.status, expected, path + ' -> ' + JSON.stringify(out))
    if (res.headers.has('set-cookie')) cookies[role] = res.headers.get('set-cookie').split(';')[0]
    return out
  }
  const restart = async () => {
    await stop()
    proc = spawnProc()
    await once(proc.stdout, 'data')
  }
  return { req, cookies, restart, dbPath }
}

test('Регистрация по заявке, дубликат в разном регистре, создание аккаунта и снятие ошибочной заявки', async (t) => {
  const { req } = await startServer(t)
  await req('guest', 'register', { login: 'Candidate_One' }, 200)
  await req('guest', 'login', { login: 'candidate_one', password: 'Password123' }, 400)
  await req('guest', 'register', { login: 'candidate_one' }, 400)
  await req('guest', 'register', { login: 'CANDIDATE_ONE' }, 400)
  await req('guest', 'register', { login: 'Mistake_User' }, 200)

  for (const role of ['admin', 'partner', 'moderator'])
    await req(role, 'login', { login: role, password: 'Qubit12-' + role })

  const before = await req('admin', 'state')
  assert.deepEqual(before.requests, ['candidate_one', 'mistake_user'])

  for (const role of ['guest', 'partner', 'moderator'])
    await req(role, 'drop-request', { login: 'mistake_user' }, 403)

  await req('admin', 'drop-request', { login: 'MISTAKE_USER' }, 200)
  const afterDrop = await req('admin', 'state')
  assert.deepEqual(afterDrop.requests, ['candidate_one'])
  assert.equal(afterDrop.users.length, 3)

  await req(
    'admin',
    'create',
    { login: 'candidate_one', password: 'Password123', role: 'partner' },
    200,
  )
  const afterCreate = await req('admin', 'state')
  assert.deepEqual(afterCreate.requests, [])
  assert.equal(
    afterCreate.users.some((u) => u.login === 'candidate_one' && u.role === 'partner'),
    true,
  )

  await req('guest', 'register', { login: 'CANDIDATE_ONE' }, 400)
  await req('admin', 'drop-request', { login: 'candidate_one' }, 400)
  await req('newPartner', 'login', { login: 'Candidate_One', password: 'Password123' }, 200)
  const newState = await req('newPartner', 'state')
  assert.equal(newState.user.login, 'candidate_one')
  assert.equal(newState.user.role, 'partner')
})

test('Матрица прав ролей, отказ 403 и неизменность записей при запрещённых действиях', async (t) => {
  const { req } = await startServer(t)
  await req('guest', 'register', { login: 'pending_user' }, 200)
  for (const role of ['admin', 'partner', 'moderator'])
    await req(role, 'login', { login: role, password: 'Qubit12-' + role })

  const guestState = await req('guest', 'state')
  assert.equal(guestState.user, null)
  assert.equal(guestState.events.length, 17)
  assert.equal(guestState.companies.length, 127)
  assert.equal(guestState.queue, undefined)
  assert.equal(guestState.mine, undefined)
  assert.equal(guestState.users, undefined)
  assert.equal(guestState.requests, undefined)
  assert.equal(guestState.reg, undefined)
  assert.equal(guestState.log, undefined)

  const partnerState0 = await req('partner', 'state')
  assert.ok(Array.isArray(partnerState0.mine))
  assert.equal(partnerState0.queue, undefined)
  assert.equal(partnerState0.users, undefined)

  const modState0 = await req('moderator', 'state')
  assert.ok(Array.isArray(modState0.queue))
  assert.equal(modState0.mine, undefined)
  assert.equal(modState0.users, undefined)

  const csvText =
    'title;start;end;aud;desc;org;inn;kind;no\nТест Прав;2026-05-01;2026-05-02;Студенты;Описание;Центр;;Интенсив;901'
  for (const role of ['guest', 'moderator', 'admin']) {
    await req(role, 'preview', { text: csvText, demo: false }, 403)
    await req(role, 'import', { text: csvText, demo: false }, 403)
  }
  assert.equal((await req('moderator', 'state')).queue.length, 0)
  assert.equal((await req('guest', 'state')).events.length, 17)

  await req('partner', 'import', { text: csvText, demo: false }, 200)
  const queued = (await req('moderator', 'state')).queue[0]
  assert.ok(queued)
  assert.equal((await req('guest', 'state')).events.length, 17)

  const editPayload = {
    demo: false,
    id: queued.id,
    title: queued.title,
    start: queued.start,
    end: queued.end,
    aud: queued.aud,
    desc: queued.desc,
    org: queued.org,
    inn: '',
    kind: queued.kind,
    no: queued.no,
  }
  for (const role of ['guest', 'partner', 'admin']) {
    await req(role, 'edit', editPayload, 403)
    await req(role, 'reject', { demo: false, id: queued.id, reason: 'Причина' }, 403)
  }
  assert.equal((await req('moderator', 'state')).queue[0].status, 'waiting')
  assert.equal((await req('guest', 'state')).events.length, 17)

  const adminBefore = await req('admin', 'state')
  for (const role of ['guest', 'partner', 'moderator']) {
    await req(
      role,
      'create',
      { login: 'blocked_user', password: 'Password123', role: 'partner' },
      403,
    )
    await req(role, 'create', {}, 403)
    await req(role, 'drop-request', { login: 'pending_user' }, 403)
    await req(role, 'weights', { values: [100, 0, 0, 0, 0, 0, 0] }, 403)
    await req(role, 'mode', {}, 403)
    await req(role, 'refresh', {}, 403)
  }
  const adminAfter = await req('admin', 'state')
  assert.deepEqual(adminAfter.users, adminBefore.users)
  assert.deepEqual(adminAfter.requests, ['pending_user'])
  assert.deepEqual(adminAfter.weights, adminBefore.weights)
  assert.equal(adminAfter.demo, false)

  await req('moderator', 'edit', editPayload, 200)
  assert.equal((await req('guest', 'state')).events.length, 18)
  assert.equal((await req('moderator', 'state')).queue.length, 0)
})

test('Выход, истечение сессии с очисткой памяти и повторный вход', async (t) => {
  const { req, cookies } = await startServer(t, { QUBIT_SESSION_MS: '250' })
  await req('partner', 'login', { login: 'partner', password: 'Qubit12-partner' }, 200)
  const active = await req('partner', 'state')
  assert.equal(active.user.login, 'partner')

  await new Promise((resolve) => setTimeout(resolve, 350))
  const expired = await req('partner', 'state')
  assert.equal(expired.user, null)
  await req('partner', 'import', { text: '', demo: false }, 403)

  await req('admin', 'login', { login: 'admin', password: 'Qubit12-admin' }, 200)
  const adminAfterPrune = await req('admin', 'state')
  assert.equal(adminAfterPrune.activeSessions, 1)

  await req('partner', 'login', { login: 'partner', password: 'Qubit12-partner' }, 200)
  const reentered = await req('partner', 'state')
  assert.equal(reentered.user.login, 'partner')
  assert.equal((await req('admin', 'state')).activeSessions, 2)

  const staleCookie = cookies.partner
  await req('partner', 'logout', {}, 200)
  assert.equal((await req('partner', 'state')).user, null)
  cookies.partner = staleCookie
  assert.equal((await req('partner', 'state')).user, null)
  await req('partner', 'import', { text: '', demo: false }, 403)
  assert.equal((await req('admin', 'state')).activeSessions, 1)
})

test('Изоляция заявок второго партнёра, отсутствие секретов в ответах и две параллельные сессии', async (t) => {
  const { req } = await startServer(t)
  for (const role of ['admin', 'partner', 'moderator'])
    await req(role, 'login', { login: role, password: 'Qubit12-' + role }, 200)

  await req(
    'admin',
    'create',
    { login: 'partner_two', password: 'PartnerTwo123', role: 'partner' },
    200,
  )
  await req('partnerTwo', 'login', { login: 'partner_two', password: 'PartnerTwo123' }, 200)

  const csvOne =
    'title;start;end;aud;desc;org;inn;kind;no\nСобытие Партнёра 1;2026-06-01;2026-06-02;Студенты;Текст;Орг 1;;Встреча;701'
  const csvTwo =
    'title;start;end;aud;desc;org;inn;kind;no\nСобытие Партнёра 2;2026-06-03;2026-06-04;Студенты;Текст;Орг 2;;Встреча;702'
  await req('partner', 'import', { text: csvOne, demo: false }, 200)
  await req('partnerTwo', 'import', { text: csvTwo, demo: false }, 200)

  const p1 = await req('partner', 'state')
  const p2 = await req('partnerTwo', 'state')
  assert.deepEqual(
    p1.mine.map((e) => e.title),
    ['Событие Партнёра 1'],
  )
  assert.deepEqual(
    p2.mine.map((e) => e.title),
    ['Событие Партнёра 2'],
  )

  const mod = await req('moderator', 'state')
  const adm = await req('admin', 'state')
  const gst = await req('guest', 'state')
  assert.equal(mod.user.role, 'moderator')
  assert.equal(p1.user.role, 'partner')
  assert.equal(adm.activeSessions, 4)

  await req('partner', 'logout', {}, 200)
  assert.equal((await req('partner', 'state')).user, null)
  assert.equal((await req('moderator', 'state')).user.role, 'moderator')
  assert.equal((await req('partnerTwo', 'state')).user.role, 'partner')

  for (const payload of [gst, p1, p2, mod, adm]) {
    const raw = JSON.stringify(payload)
    assert.equal(raw.includes('"salt"'), false)
    assert.equal(raw.includes('"key"'), false)
    assert.equal(raw.includes('"password"'), false)
    assert.equal(raw.includes('Qubit12-'), false)
    assert.equal(raw.includes('PartnerTwo123'), false)
  }
})

test('Запуск с чистой БД, сохранность аккаунта после перезапуска, сброс сессии и 17 событий без удвоения', async (t) => {
  const { req, restart, dbPath } = await startServer(t)
  assert.equal(fs.existsSync(dbPath), true)
  const beforeGuest = await req('guest', 'state')
  assert.equal(beforeGuest.events.length, 17)
  assert.equal(beforeGuest.companies.length, 127)

  await req('admin', 'login', { login: 'admin', password: 'Qubit12-admin' }, 200)
  assert.equal((await req('admin', 'state')).users.length, 3)

  await req(
    'admin',
    'create',
    { login: 'saved_mod', password: 'SavedMod123', role: 'moderator' },
    200,
  )
  await req('savedMod', 'login', { login: 'saved_mod', password: 'SavedMod123' }, 200)
  assert.equal((await req('savedMod', 'state')).user.role, 'moderator')
  assert.equal((await req('admin', 'state')).users.length, 4)

  await restart()

  const afterGuest = await req('guest', 'state')
  assert.equal(afterGuest.events.length, 17)
  assert.equal(afterGuest.companies.length, 127)

  assert.equal((await req('admin', 'state')).user, null)
  assert.equal((await req('savedMod', 'state')).user, null)
  await req('admin', 'mode', {}, 403)
  await req('savedMod', 'edit', {}, 403)

  await req('savedMod', 'login', { login: 'saved_mod', password: 'SavedMod123' }, 200)
  const modAfter = await req('savedMod', 'state')
  assert.equal(modAfter.user.login, 'saved_mod')
  assert.equal(modAfter.user.role, 'moderator')

  await req('admin', 'login', { login: 'admin', password: 'Qubit12-admin' }, 200)
  const adminAfter = await req('admin', 'state')
  assert.equal(adminAfter.users.length, 4)
  assert.equal(
    adminAfter.users.some((u) => u.login === 'saved_mod' && u.role === 'moderator'),
    true,
  )
})
