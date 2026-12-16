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
function csvRecords(text) {
  check(typeof text === 'string', 'Выберите файл CSV по шаблону Qubit')
  const records = []
  let start = 0,
    line = 1,
    recordLine = 1,
    quoted = false
  const append = (end) => {
    if (quoted) fail(`Строка ${recordLine}: закройте кавычки поля, а внутренние кавычки удвойте`)
    const [row] = parse(text.slice(start, end))
    if (!row) return
    check(records.length <= 300, `Строка ${recordLine}: разделите файл на части по 300 мероприятий`)
    records.push({ row, line: recordLine })
  }
  // Отслеживаем физические строки, а поля разбирает общий CSV-парсер.
  for (const { 0: separator, index } of text.matchAll(/""|"|\n/g)) {
    if (separator === '"') quoted = !quoted
    if (separator !== '\n') continue
    line++
    if (quoted) continue
    append(index)
    start = index + 1
    recordLine = line
  }
  append(text.length)
  return records
}
function clean(x, s, line) {
  const v = {}
  const field = (k) => (line ? `Строка ${line}, поле ${k}: ` : `Поле ${k}: `)
  for (const k of columns) {
    v[k] = String(x[k] ?? '').trim()
    const limit = k === 'desc' ? 4000 : 600
    check(v[k].length <= limit, field(k) + `сократите текст до ${limit} символов`)
    check(v[k] || ['inn', 'no'].includes(k), field(k) + 'заполните обязательное значение')
  }
  for (const k of ['start', 'end']) {
    const d = v[k]
    check(
      /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && iso(d) === d,
      field(k) + 'укажите существующую дату в формате ГГГГ-ММ-ДД',
    )
  }
  check(v.start <= v.end, field('end') + 'укажите дату окончания не раньше даты начала')
  v.ids = [...new Set(v.inn.split(/[,| ]+/).filter(Boolean))]
  for (const id of v.ids)
    check(
      s.reg.list.some((c) => c.inn === id),
      field('inn') + `сверьте ИНН ${id} с реестром или оставьте поле пустым, если связи нет`,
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
    sessions.delete(sid)
    const id = token()
    sessions.set(id, { login, role: u.role, expires: Date.now() + 28800000 })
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
    check(/^[а-яёa-z0-9._@+-]{3,72}$/i.test(login) && !u, 'Логин занят или некорректен')
    if (path === 'register') {
      check(!s.requests.includes(login), 'Заявка уже ожидает рассмотрения')
      s.requests.push(login)
      save(s)
      return {}
    }
    guard('admin')
    check(
      roles.includes(b.role) && pass.length >= 8 && pass.length <= 128,
      'Пароль от 8 до 128 символов. Выберите роль',
    )
    s.users.push(account(login, pass, b.role))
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
      const reason = typeof b.reason === 'string' ? b.reason.trim() : ''
      check(old?.status === 'waiting' && reason, 'Укажите причину для ожидающей заявки')
      old.status = 'rejected'
      old.reason = reason.slice(0, 500)
    } else {
      let items = [{ item: b }]
      if (partner) {
        const [head, ...rows] = csvRecords(b.text)
        check(
          head?.row.length === columns.length && columns.every((key, i) => head.row[i] === key),
          `Строка ${head?.line ?? 1}: восстановите заголовок из шаблона Qubit (${columns.join(';')})`,
        )
        check(rows.length, 'Добавьте под заголовком хотя бы одно мероприятие')
        items = rows.map(({ row, line }) => {
          check(row.length === columns.length, `Строка ${line}: нужно 9 полей. Заключите текст с «;» в кавычки`)
          return { item: Object.fromEntries(columns.map((k, j) => [k, row[j]])), line }
        })
      }
      if (!partner && b.id) check(old && old.status !== 'rejected', 'Заявка недоступна')
      const preview = []
      for (const { item, line } of items) {
        const v = clean(item, s, line)
        check(
          !events.some(
            (e) =>
              e !== old &&
              e.status !== 'rejected' &&
              e.title.toLowerCase() === v.title.toLowerCase() &&
              e.start === v.start &&
              e.org.toLowerCase() === v.org.toLowerCase(),
          ),
          (line ? `Строка ${line}, поля title, start, org: ` : '') +
            'Повтор события. Уберите запись с тем же названием, датой начала и ответственным',
        )
        if (!partner && old) {
          if (old.period && (old.start !== v.start || old.end !== v.end)) old.datesEdited = true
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
          if (path === 'preview') preview.push({ ...event, line })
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
        const sid = req.headers.cookie?.match(/(?:^|; )qd=(\w+)/)?.[1],
          user = sessions.get(sid)
        const result = api(
          req.url.slice(5),
          user?.expires > Date.now() ? user : null,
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
