import { DatabaseSync } from 'node:sqlite'
import { sqliteUsers } from './users.mjs'
import { randomBytes, scryptSync } from 'node:crypto'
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
  let port
  const ready = async p => {
    const [msg] = await Promise.race([once(p.stdout,'data'),once(p,'exit').then(()=>assert.fail('Сервер не запустился'))])
    port = Number(String(msg).trim().split(':').at(-1))
  }
  const dbPath = join(tmp, 'test.sqlite')
  const spawnProc = () => {
    const p = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
      env: { ...process.env, PORT: '0', QUBIT_DATA: dbPath, ...extraEnv },
    })
    return p
  }
  let proc = spawnProc()
  await ready(proc)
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
  const restart = async (beforeStart) => {
    await stop()
    beforeStart?.(dbPath)
    proc = spawnProc()
    await ready(proc)
  }
  return { req, cookies, restart, dbPath }
}

// Only tests provision additional privileged/legacy records, directly in their own temporary DB.
function addFixture(path,login,role) {
  const db=new DatabaseSync(path)
  try {
    db.prepare("INSERT INTO users(login,role,salt,key) SELECT ?,?,salt,key FROM users WHERE role='partner' LIMIT 1").run(login,role)
  } finally {db.close()}
}

test('Гостю доступна только самостоятельная регистрация студента. Старая роль недоступна',async t=>{
  const {req,dbPath}=await startServer(t)
  const login='Candidate_One',password='StudentPass123'
  await req('guest','register',{login},400)
  await req('guest','register',{login,password:'short'},400)
  for(const role of ['admin','partner','moderator']){
    await req('guest','register',{login,password,role},400)
  }
  await req('guest','register',{login:'admin',password},400)
  await req('guest','register',{login:'QUBIT',password},400)
  await req('guest','register',{login,password})
  const state=await req('guest','state')
  assert.equal(state.user.login,'candidate_one')
  assert.equal(state.user.role,'student')
  assert.equal(state.users,undefined)
  await req('other','register',{login:'CANDIDATE_ONE',password},400)
  await req('guest','logout')
  await req('guest','login',{login,password})
  assert.equal((await req('guest','state')).user.role,'student')
  await req('old','login',{login:'admin',password:'Qubit12-admin'},400)
  addFixture(dbPath,'former-owner','admin')
  await req('old','login',{login:'former-owner',password:'Qubit12-partner'},400)
  assert.equal((await req('old','state')).user,null)
})

test('Матрица прав ролей, отказ 403 и неизменность записей при запрещённых действиях', async (t) => {
  const { req } = await startServer(t)
  await req('student', 'register', { login: 'student', password: 'StudentPass123' })
  for (const role of ['partner', 'moderator'])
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
  for (const role of ['guest', 'moderator', 'student']) {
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
  for (const role of ['guest', 'partner', 'student']) {
    await req(role, 'edit', editPayload, 403)
    await req(role, 'reject', { demo: false, id: queued.id, reason: 'Причина' }, 403)
  }
  assert.equal((await req('moderator', 'state')).queue[0].status, 'waiting')
  assert.equal((await req('guest', 'state')).events.length, 17)

  for (const role of ['guest', 'partner', 'moderator', 'student']) {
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
  const after = await req('guest', 'state')
  assert.equal(after.users, undefined)
  assert.equal(after.requests, undefined)
  assert.deepEqual(after.weights, guestState.weights)
  assert.equal(after.demo, false)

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

  assert.equal((await req('guest', 'state')).activeSessions, undefined)

  await req('partner', 'login', { login: 'partner', password: 'Qubit12-partner' }, 200)
  const reentered = await req('partner', 'state')
  assert.equal(reentered.user.login, 'partner')

  const staleCookie = cookies.partner
  await req('partner', 'logout', {}, 200)
  assert.equal((await req('partner', 'state')).user, null)
  cookies.partner = staleCookie
  assert.equal((await req('partner', 'state')).user, null)
  await req('partner', 'import', { text: '', demo: false }, 403)
})

test('Изоляция заявок второго партнёра, отсутствие секретов в ответах и две параллельные сессии', async (t) => {
  const { req, dbPath } = await startServer(t)
  for (const role of ['partner', 'moderator'])
    await req(role, 'login', { login: role, password: 'Qubit12-' + role }, 200)

  addFixture(dbPath,'partner_two','partner')
  await req('partnerTwo', 'login', { login: 'partner_two', password: 'Qubit12-partner' }, 200)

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
  const gst = await req('guest', 'state')
  assert.equal(mod.user.role, 'moderator')
  assert.equal(p1.user.role, 'partner')
  assert.equal(mod.activeSessions, undefined)

  await req('partner', 'logout', {}, 200)
  assert.equal((await req('partner', 'state')).user, null)
  assert.equal((await req('moderator', 'state')).user.role, 'moderator')
  assert.equal((await req('partnerTwo', 'state')).user.role, 'partner')

  for (const payload of [gst, p1, p2, mod]) {
    const raw = JSON.stringify(payload)
    assert.equal(raw.includes('"salt"'), false)
    assert.equal(raw.includes('"key"'), false)
    assert.equal(raw.includes('"password"'), false)
    assert.equal(raw.includes('Qubit12-'), false)
  }
})

test('Запуск с чистой БД, сохранность аккаунта после перезапуска, сброс сессии и 17 событий без удвоения', async (t) => {
  const { req, restart, dbPath } = await startServer(t)
  assert.equal(fs.existsSync(dbPath), true)
  const beforeGuest = await req('guest', 'state')
  assert.equal(beforeGuest.events.length, 17)
  assert.equal(beforeGuest.companies.length, 127)

  const credentials = { login: 'saved_student', password: 'StudentPass123' }
  await req('student', 'register', credentials)
  assert.equal((await req('student', 'state')).user.role, 'student')
  await restart()
  const afterGuest = await req('guest', 'state')
  assert.equal(afterGuest.events.length, 17)
  assert.equal(afterGuest.companies.length, 127)
  assert.equal((await req('student', 'state')).user, null)
  await req('student', 'mode', {}, 403)
  await req('student', 'login', credentials)
  const student = await req('student', 'state')
  assert.equal(student.user.login, 'saved_student')
  assert.equal(student.user.role, 'student')
  await req('student', 'edit', {}, 403)
})


test('Общая база пользователей · профиль между устройствами, отдельные сеансы и перезапуск',async t=>{
  const {req,dbPath,restart}=await startServer(t)
  const login='Test_User',password=randomBytes(16).toString('hex')
  await req('laptop','register',{login,password})
  const db=new DatabaseSync(dbPath,{readOnly:true})
  try{
    const user=db.prepare('SELECT * FROM users WHERE login=?').get('test_user')
    assert.equal(user.role,'student')
    assert.equal(user.key,scryptSync(password,user.salt,32).toString('hex'))
    assert.ok(!JSON.stringify(user).includes(password))
    assert.equal(JSON.parse(db.prepare('SELECT body FROM state WHERE id=1').get().body).users,undefined)
  }finally{db.close()}
  await req('phone','login',{login:' TEST_USER ',password})
  const data={operation:'portfolio',value:[{project:'Календарь',version:1}],version:0}
  const draft=await req('phone','v1/preview',data)
  const ticket=await req('laptop','v1/preview',data)
  await req('laptop','v1/confirm',ticket)
  await req('phone','v1/confirm',draft,409)
  await req('laptop','logout')
  assert.deepEqual((await req('phone','v1/profile')).portfolio,data.value)
  await req('other','register',{login:'other',password})
  assert.deepEqual(await req('other','v1/profile'),{version:0})
  await restart()
  await req('phone','v1/profile',{},403)
  await req('phone','login',{login,password})
  assert.deepEqual(await req('phone','v1/profile'),{version:1,portfolio:data.value})
})

test('Перенос старых аккаунтов один раз, зарезервированный логин без служебных прав',async t=>{
  const {req,restart}=await startServer(t)
  const password=randomBytes(16).toString('hex'),salt=randomBytes(24).toString('hex')
  const key=scryptSync(password,salt,32).toString('hex')
  const legacy={login:'original',role:'student',salt,key,profile:{version:4},labProfile:{version:7}}
  await restart(path=>{
    const db=new DatabaseSync(path)
    try{
      const data=JSON.parse(db.prepare('SELECT body FROM state WHERE id=1').get().body)
      data.users=[legacy,{login:'admin',role:'admin',salt,key}]
      db.exec('DROP TABLE IF EXISTS users')
      db.prepare('UPDATE state SET body=? WHERE id=1').run(JSON.stringify(data))
    }finally{db.close()}
  })
  await req('old','login',{login:'admin',password},400)
  await req('original','login',{login:'original',password})
  assert.equal((await req('original','v1/profile')).version,4)
  const demoPassword=randomBytes(3).toString('hex')
  await restart(path=>{
    const db=new DatabaseSync(path)
    try{
      assert.equal(db.prepare('SELECT count(*) AS n FROM users').get().n,2)
      assert.equal(JSON.parse(db.prepare("SELECT labProfile FROM users WHERE login='original'").get().labProfile).version,7)
      db.prepare("UPDATE users SET login='qubit',role='student', key=? WHERE login='admin'").run(scryptSync(demoPassword,salt,32).toString('hex'))
    }finally{db.close()}
  })
  await req('blocked','register',{login:'Admin',password},400)
  await req('blocked','login',{login:'admin',password},400)
  await req('blocked','login',{login:'admin',password:demoPassword},400)
  await req('blocked','register',{login:'Qubit',password},400)
  await req('demo','login',{login:'qubit',password:demoPassword})
  const {user}=await req('demo','state')
  assert.equal(user.role,'student')
  assert.deepEqual(user,{login:'qubit',role:'student'})
  for(const path of ['create','edit','import','weights'])await req('demo',path,{},403)
})

test('Ошибка переноса не удаляет исходные записи и не оставляет частичную таблицу',()=>{
  const db=new DatabaseSync(':memory:')
  try{
    db.exec('CREATE TABLE state (id INTEGER PRIMARY KEY, body TEXT)')
    const entry={login:'duplicate',role:'student',salt:'salt',key:'key'}
    const body=JSON.stringify({users:[entry,entry]})
    db.prepare('INSERT INTO state VALUES(1,?)').run(body)
    assert.throws(()=>sqliteUsers(db),/UNIQUE/)
    assert.equal(db.prepare('SELECT body FROM state').get().body,body)
    assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name='users'").get(),undefined)
  }finally{db.close()}
})
