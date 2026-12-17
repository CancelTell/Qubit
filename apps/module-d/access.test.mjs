import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
test('Права, импорт, повтор, отклонение и сохранность после перезапуска', async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'qubit-'))
  let port
  const run = async () => {
    const p = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
      env: { ...process.env, PORT: '0', AI_PROVIDER:'codex', AI_ENABLED:'true', QUBIT_DATA: join(tmp, 'test.sqlite') },
    })
    const [ready] = await Promise.race([
      once(p.stdout,'data'),
      once(p,'exit').then(()=>assert.fail('Сервер завершился до открытия порта')),
    ])
    port=Number(String(ready).trim().split(':').at(-1))
    return p
  }
  let p = await run()
  t.after(async () => {
    p.kill()
    await once(p, 'exit')
    rmSync(tmp, { recursive: true, force: true })
  })
  const cookies = {}
  const req = async (role, path, data = {}, code = 200) => {
    const r = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
      method: 'POST',
      headers: { cookie: cookies[role] || '', 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const out = await r.json()
    assert.equal(r.status, code, JSON.stringify(out).slice(0, 100))
    if (r.headers.has('set-cookie')) cookies[role] = r.headers.get('set-cookie').split(';')[0]
    return out
  }
  await req('guest','login',{login:'guest',password:'Ж'.repeat(4300)},413)
  const s = await req('guest', 'state')
  assert.equal(s.events.length, 17)
  assert.equal(s.users, undefined)
  assert.equal(s.ai,'configured')
  assert.equal(s.reg,undefined)
  await req('guest','v1/profile',{},403)
  for (const role of ['partner', 'moderator'])
    await req(role, 'login', { login: role, password: 'Qubit12-' + role })
  await req('student','register',{login:'student',password:'StudentPass123'})
  await req('student','login',{login:'student',password:'StudentPass123'})
  for (const role of ['partner','moderator','student']) assert.equal((await req(role,'state')).ai,s.ai)
  for (const role of ['moderator', 'guest','student']) await req(role, 'import', {}, 403)
  await req('partner', 'edit', {}, 403)
  await req('guest', 'weights', {}, 403)
  await req('student', 'weights', { values: [1] }, 403)
  await req('student', 'weights', { values: [100, 0, 0, 0, 0, 0, 0] }, 403)
  const text =
    'title;start;end;aud;desc;org;inn;kind;no\nПрактика;2025-01-01;2025-01-02;Студенты;Код;Тест;;Лекция;123'
  await req('partner', 'import', { text, demo: false })
  await req('partner', 'import', { text, demo: false }, 400)
  assert.equal((await req('guest', 'state')).events.length, 17)
  const id = (await req('moderator', 'state')).queue[0].id
  await req('moderator', 'reject', { demo: false, id, reason: 'Проверить даты' })
  assert.equal((await req('partner', 'state')).mine[0].status, 'rejected')
  p.kill()
  await once(p, 'exit')
  p = await run()
  assert.deepEqual((await req('guest', 'state')).weights, s.weights)
  await req('student', 'mode', {}, 403)
})
