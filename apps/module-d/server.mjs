import http from 'node:http'
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scryptSync } from 'node:crypto'
import { registry, rank, parse, today, iso } from './logic.mjs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const port = Number(process.env.PORT || 3131),
  host = '127.0.0.1:' + port
const db = new DatabaseSync(process.env.QUBIT_DATA || 'data/qubit.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, body TEXT)')
const get = () => JSON.parse(db.prepare('select body from state where id=1').get()?.body || 'null')
const save = (s) => db.prepare('insert or replace into state values(1,?)').run(JSON.stringify(s))
const token = () => randomBytes(24).toString('hex')
const hash = (p, s) => scryptSync(p, s, 32).toString('hex')
const account = (login, password, role) => {
  const salt = token()
  return { login, salt, key: hash(password, salt), role }
}
const log = (s, msg) => {
  s.log.unshift(new Date().toISOString() + ' ' + msg)
  s.log = s.log.slice(0, 100)
}
const weights = [15, 25, 10, 15, 15, 10, 10]
const roles = ['admin', 'partner', 'moderator']
if (!get())
  save({
    users: roles.map((r) => account(r, 'Qubit12-' + r, r)),
    requests: [],
    log: [],
    events: JSON.parse(fs.readFileSync('data/plan.json')),
    demo: false,
    weights,
    training: [],
    trainingWeights: weights,
  })
let signature = '',
  warning = ''
function refresh(force = false) {
  try {
    const file = 'data/registry.csv',
      stat = fs.statSync(file),
      sig = stat.mtimeMs + '-' + stat.size
    if (!force && sig === signature) return
    const data = registry(fs.readFileSync(file)),
      s = get()
    s.reg = { ...data, time: new Date().toISOString() }
    log(s, 'Обновлён реестр. Организаций ' + data.list.length)
    save(s)
    signature = sig
    warning = ''
  } catch (e) {
    warning = 'Ошибка чтения registry.csv. ' + (e.code || e.message)
  }
}
refresh()
if (!get().reg) throw Error(warning)
setInterval(refresh, 30000).unref()
const sessions = new Map()
const fail = (msg, code = 400) => {
  throw Object.assign(Error(msg), { code })
}
const check = (ok, msg) => {
  if (!ok) fail(msg)
}
const sessionTtl = Math.max(50, Number(process.env.QUBIT_SESSION_MS || 28800000))
function pruneSessions(now = Date.now()) {
  for (const [id, item] of sessions) if (item.expires <= now) sessions.delete(id)
}
setInterval(pruneSessions, Math.min(sessionTtl, 60000)).unref()
function seed(s) {
  const a = []
  for (let i = 0; i < 11; i++) {
    const c = s.reg.list[i]
    for (let j = 0; j < (i === 10 ? 1 : 2); j++) {
      const day = iso(Date.now() + 21600000 - (i * 2 + 2 + j * 42) * 86400000)
      a.push({
        id: 100 + i * 2 + j,
        no: String(100 + i * 2 + j),
        title:
          ['SQL и анализ данных', 'Веб-разработка', 'Основы Python', 'Дизайн интерфейсов'][i % 4] +
          ' · ' +
          (j ? 'Практикум' : 'Встреча') +
          ' ' +
          (i + 1),
        aud: j ? 'Студенты' : 'Школьники',
        desc: 'Учебный пример для проверки рейтинга. Событие и участие компании вымышлены.',
        org: c.name,
        ids: [c.inn],
        start: day,
        end: day,
        kind: j ? 'Практикум' : 'Встреча',
        status: 'published',
        source: 'Демо',
      })
    }
  }
  return a
}
const columns = ['title', 'start', 'end', 'aud', 'desc', 'org', 'inn', 'kind', 'no']
function clean(x, s) {
  const v = {}
  for (const k of columns) {
    v[k] = String(x[k] ?? '').trim()
    check(v[k].length <= (k === 'desc' ? 4000 : 600), 'Слишком длинное поле ' + k)
    check(v[k] || ['inn', 'no'].includes(k), 'Заполните поле ' + k)
  }
  for (const d of [v.start, v.end])
    check(
      /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && iso(d) === d,
      'Проверьте даты',
    )
  check(v.start <= v.end, 'Дата окончания раньше начала')
  v.ids = [...new Set(v.inn.split(/[,| ]+/).filter(Boolean))]
  for (const id of v.ids)
    check(
      s.reg.list.some((c) => c.inn === id),
      'Нет действующей компании с ИНН ' + id,
    )
  delete v.inn
  return v
}
function api(path, user, sid, b) {
  if (path === 'refresh') {
    if (user?.role !== 'admin') fail('Нет прав', 403)
    refresh(true)
  }
  const s = get(),
    role = user?.role,
    events = s.demo ? s.training : s.events,
    w = s.demo ? s.trainingWeights : s.weights
  const pub = events.filter((e) => e.status === 'published')
  if (path === 'state' || path === 'refresh') {
    const { list, ...reg } = s.reg
    const companies = rank(list, pub, w)
    return {
      user,
      day: today(),
      events: pub.map(({ owner, ...e }) => e),
      companies,
      weights: w,
      demo: s.demo,
      ...(role === 'moderator' ? { queue: events.filter((e) => e.status !== 'published') } : {}),
      ...(role === 'partner' ? { mine: events.filter((e) => e.owner === user.login) } : {}),
      ...(role === 'admin'
        ? {
            reg,
            warning,
            users: s.users.map(({ login, role }) => ({ login, role })),
            activeSessions: sessions.size,
            requests: s.requests,
            log: s.log,
          }
        : {}),
    }
  }
  const login = String(b.login || '')
      .trim()
      .toLowerCase(),
    pass = String(b.password || '')
  const u = s.users.find((a) => a.login === login)
  if (path === 'login') {
    check(u && pass.length <= 128 && u.key === hash(pass, u.salt), 'Проверьте логин и пароль')
    pruneSessions()
    sessions.delete(sid)
    const id = token()
    sessions.set(id, { login, role: u.role, expires: Date.now() + sessionTtl })
    return { cookie: id }
  }
  if (path === 'logout') {
    sessions.delete(sid)
    return { cookie: '' }
  }
  const guard = (needed) => {
    if (needed !== role) fail('Нет прав для этого действия', 403)
  }
  if (path === 'register' || path === 'create') {
    if (path === 'create') guard('admin')
    check(/^[а-яёa-z0-9._@+-]{3,72}$/i.test(login) && !u, 'Логин занят или некорректен')
    if (path === 'register') {
      check(!s.requests.includes(login), 'Заявка уже ожидает рассмотрения')
      s.requests.push(login)
      save(s)
      return {}
    }
    check(
      roles.includes(b.role) && pass.length >= 8 && pass.length <= 128,
      'Пароль от 8 до 128 символов. Выберите роль',
    )
    s.users.push(account(login, pass, b.role))
    s.requests = s.requests.filter((x) => x !== login)
  } else if (path === 'drop-request') {
    guard('admin')
    check(login && s.requests.includes(login), 'Заявка не найдена')
    s.requests = s.requests.filter((x) => x !== login)
  } else if (path === 'mode') {
    guard('admin')
    s.demo = !s.demo
    if (s.demo && !s.training.length)
      s.training = [...s.events.filter((e) => e.source === 'План области'), ...seed(s)]
  } else if (path === 'weights') {
    guard('admin')
    check(
      Array.isArray(b.values) &&
        b.values.length === 7 &&
        b.values.every((x) => Number.isInteger(x) && x >= 0) &&
        b.values.reduce((a, x) => a + x, 0) === 100,
      'Сумма весов должна быть равна 100',
    )
    s[s.demo ? 'trainingWeights' : 'weights'] = b.values
  } else if (['import', 'preview', 'edit', 'reject'].includes(path)) {
    const partner = ['import', 'preview'].includes(path)
    guard(partner ? 'partner' : 'moderator')
    check(b.demo === s.demo, 'Режим изменился. Обновите страницу')
    const old = partner ? null : events.find((e) => e.id === b.id)
    if (path === 'reject') {
      check(old?.status === 'waiting' && b.reason?.trim(), 'Укажите причину для ожидающей заявки')
      old.status = 'rejected'
      old.reason = b.reason.slice(0, 500)
    } else {
      let items = [b]
      if (partner) {
        const [head, ...rows] = parse(b.text)
        check(
          head?.join(';') === columns.join(';') && rows.length && rows.length <= 300,
          'Нужен шаблон Qubit с 1–300 строками',
        )
        items = rows.map((row, i) => {
          check(row.length === columns.length, 'Неверное число полей в строке ' + (i + 2))
          return Object.fromEntries(columns.map((k, j) => [k, row[j]]))
        })
      }
      if (!partner && b.id) check(old && old.status !== 'rejected', 'Заявка недоступна')
      const preview = []
      for (const item of items) {
        const v = clean(item, s)
        check(
          !events.some(
            (e) =>
              e !== old &&
              e.status !== 'rejected' &&
              e.title.toLowerCase() === v.title.toLowerCase() &&
              e.start === v.start &&
              e.org.toLowerCase() === v.org.toLowerCase(),
          ),
          'Такое событие уже есть',
        )
        if (!partner && old) {
          if (old.start !== v.start || old.end !== v.end) delete old.period
          Object.assign(old, v, { status: 'published' })
        } else {
          const id = Math.max(0, ...events.map((e) => e.id)) + 1
          const event = {
            ...v,
            id,
            no: v.no || String(id),
            owner: user.login,
            status: partner ? 'waiting' : 'published',
            source: partner ? 'Импорт' : 'Модератор',
          }
          events.push(event)
          preview.push(event)
        }
      }
      if (path === 'preview') return { preview }
    }
  } else fail('Неизвестный запрос', 404)
  log(s, user.login + ' / ' + path + ' ' + (login || b.id || '') + (s.demo ? ' (демо)' : ''))
  save(s)
  return {}
}
http
  .createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    try {
      if (
        req.headers.host !== host ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)
      )
        fail('Локальный доступ', 403)
      if (req.url.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
          fail('Требуется JSON')
        let body = ''
        req.setEncoding('utf8')
        for await (const part of req) {
          body += part
          if (body.length > 2000000) fail('Файл слишком большой')
        }
        pruneSessions()
        const sid = req.headers.cookie?.match(/(?:^|; )qd=(\w+)/)?.[1],
          user = sessions.get(sid)
        const result = api(
          req.url.slice(5),
          user || null,
          sid,
          JSON.parse(body),
        )
        if ('cookie' in result) {
          res.setHeader('Set-Cookie', 'qd=' + result.cookie + '; HttpOnly; SameSite=Strict; Path=/')
          delete result.cookie
        }
        res.end(JSON.stringify(result))
      } else {
        const file = req.url === '/' ? 'index.html' : req.url.slice(1)
        if (
          !/^(?:turn\/)?[\w-]+\.(html|css|js|png|webp)$/.test(file) ||
          !fs.existsSync('web/' + file)
        )
          fail('Не найдено', 404)
        res.setHeader(
          'Content-Type',
          {
            js: 'text/javascript',
            html: 'text/html',
            css: 'text/css',
            png: 'image/png',
            webp: 'image/webp',
          }[file.split('.').pop()],
        )
        res.end(fs.readFileSync('web/' + file))
      }
    } catch (e) {
      res.statusCode = Number.isInteger(e.code) ? e.code : 400
      res.end(JSON.stringify({ error: e.message }))
    }
  })
  .listen(port, '127.0.0.1', () => console.log('Qubit   http://' + host))
