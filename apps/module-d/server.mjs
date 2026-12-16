import {file as catalogPath,syncJobs} from './catalog.mjs'
import {verify} from './practice.mjs'
import {withInternships,projection,learningSet} from './examples.mjs'
import './web/settings.js'
const confirmations=new Map()
import {assistant,diagnostic} from './turn.mjs'
import http from 'node:http'
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scryptSync } from 'node:crypto'
import { registry, rank, parse, today, iso } from './logic.mjs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const port = Number(process.env.PORT || 3131)
let host
const mode=process.env.QUBIT_MODE||'local'
const hosted=mode==='production'
if(!['test','local','production'].includes(mode))throw Error('QUBIT_MODE')
const trainingData=hosted?null:await import('./samples.mjs')
const useSamples=mode==='test'||(!hosted&&process.env.QUBIT_FIXTURES==='1')
const origin=process.env.PUBLIC_API_URL
const adminPassword=process.env.QUBIT_ADMIN_PASSWORD
if(hosted&&(!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)||(!process.env.DATABASE_URL&&!process.env.QUBIT_DATA?.startsWith('/'))||!adminPassword||adminPassword.length<16||adminPassword.includes('Qubit12-')||process.env.DEBUG))throw Error('Проверьте конфигурацию production')
const cookiePath = process.env.QUBIT_COOKIE_PATH || '/'
if (!/^\/(?:[a-z0-9_-]+\/)*$/i.test(cookiePath)) throw Error('QUBIT_COOKIE_PATH')
const cookieFlags = '; HttpOnly; SameSite=Strict; Path=' + cookiePath + (hosted ? '; Secure' : '')
const storage=hosted&&process.env.DATABASE_URL?await (await import('./postgres.mjs')).connect():null
const db = storage?null: new DatabaseSync(process.env.QUBIT_DATA || (mode==='test'?':memory:':'data/qubit.sqlite'))
db?.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, body TEXT)')
const get = storage?.get || (() => JSON.parse(db.prepare('select body from state where id=1').get()?.body || 'null'))
const save = storage?.save || ((s) => db.prepare('insert or replace into state values(1,?)').run(JSON.stringify(s)))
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
const assignable = [...roles, 'student']
if (!get())
  save({
    users: hosted?[account('admin',adminPassword,'admin')]:roles.map((r) => account(r, 'Qubit12-' + r, r)),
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
    const file = process.env.QUBIT_REGISTRY || 'data/registry.csv',
      stat = fs.statSync(file),
      sig = stat.mtimeMs + '-' + stat.size
    if (!force && !warning && sig === signature) return
    const data = registry(fs.readFileSync(file)),
      s = get()
    s.reg = { ...data, time: new Date().toISOString() }
    log(s, 'Обновлён реестр. Организаций ' + data.list.length)
    save(s)
    signature = sig
    warning = ''
  } catch (e) {
    warning =
      'Ошибка чтения registry.csv (' +
      new Date().toLocaleTimeString('ru-RU', { hour12: false }) +
      '): ' +
      (e.code || e.message) +
      '. Сохранена последняя корректная выборка.'
  }
}
if(hosted && (get().demo || get().users.some(x=>x.key===hash('Qubit12-'+x.login,x.salt))))throw Error('Учебные данные запрещены')
refresh()
await storage?.flush()
if (!get().reg) throw Error(warning)
setInterval(refresh, Number(process.env.QUBIT_REFRESH_MS || 30000)).unref()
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
    const day=today()
    const companies = rank(list, pub, w, day)
    return {
      user,
      hosted,
      day,
      learning: learningSet(day),
      jobs: (s.demo || useSamples) && trainingData ? trainingData.samples : withInternships(catalog()),
      projection: s.demo ? null : projection(list,pub,w),
      ai: diagnostic(),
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
            activeSessions: [...sessions.values()].filter(session => session.role).length,
            requests: s.requests,
            log: s.log,
          }
        : {}),
    }
  }
  if(path==='v1/sql')return {passed:verify(b.solution)}
  if(['v1/profile','v1/preview','v1/confirm'].includes(path)){
    if(!user||'owner' in b)fail('Нет прав',403)
    const account=s.users.find(u=>u.login===user.login)
    const field=s.demo?'labProfile':'profile'
    const profile=account[field]||{version:0}
    if(path==='v1/profile')return profile
    if(path==='v1/preview'){
      if(profile.version!==b.version)fail('Версия изменилась. Сначала загрузите свежие данные',409)
      check(['settings','portfolio','delete'].includes(b.operation),'Недопустимая операция')
      if(b.operation==='portfolio')check(Array.isArray(b.value)&&b.value.length<=100&&JSON.stringify(b.value).length<=100000&&b.value.every(x=>typeof x?.project==='string'&&Number.isInteger(x.version)),'Проверьте работы')
      const ticket=token()
      confirmations.set(sid,{ticket,field,version:b.version,operation:b.operation,value:b.operation==='settings'?globalThis.QubitSettings.normalize(b.value):b.value,until:Date.now()+60000})
      return {ticket}
    }
    const proposed=confirmations.get(sid)
    if(!proposed||proposed.ticket!==b.ticket||proposed.until<Date.now()||field!==proposed.field)fail('Подтверждение устарело',403)
    confirmations.delete(sid)
    if(proposed.version!==profile.version)fail('Конфликт версий',409)
    account[field]={...(proposed.operation==='delete'?{}:{...profile,[proposed.operation]:proposed.value}),version:profile.version+1}
    save(s)
    return account[field]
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
  if(path==='v1/revoke'){
    if(!user)fail('Нет прав',403)
    for(const [id,x] of sessions)if(x.login===user.login)sessions.delete(id)
    return {cookie:''}
  }
  if (path === 'logout') {
    confirmations.delete(sid)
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
      (!hosted||pass.length>=12&&!pass.startsWith('Qubit12-')) && assignable.includes(b.role) && pass.length >= 8 && pass.length <= 128,
      hosted?'Пароль от 12 до 128 символов. Учебные пароли запрещены':'Пароль от 8 до 128 символов. Выберите роль',
    )
    s.users.push(account(login, pass, b.role))
    s.requests = s.requests.filter((x) => x !== login)
  } else if (path === 'drop-request') {
    guard('admin')
    check(login && s.requests.includes(login), 'Заявка не найдена')
    s.requests = s.requests.filter((x) => x !== login)
  } else if (path === 'mode') {
    guard('admin')
    if(hosted)fail('Учебный режим отключён',403)
    s.demo = !s.demo
    if (s.demo && !s.training.length)
      s.training = [...s.events.filter((e) => e.source === 'План области'), ...trainingData.seed(s)]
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
function catalog(){
  try{return JSON.parse(fs.readFileSync(catalogPath,'utf8')).filter(x=>!x.archived&&(!hosted||x.source==='Работа России'))}catch{return []}
}
if(hosted && process.env.QUBIT_SYNC_JOBS==='1'){
  async function updateCatalog(){
    let next=86400000
    try { await syncJobs() }
    catch { console.warn('Каталог недоступен, повтор через 30 минут'); next=1800000 }
    setTimeout(updateCatalog,next).unref()
  }
  void updateCatalog()
}
const authHits=new Map()
setInterval(()=>{
 for(const [k,v] of confirmations)if(v.until<Date.now())confirmations.delete(k)
 authHits.clear()
},60000).unref()
const server = http
  .createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    try {
      const native=hosted&&!!req.headers.origin&&req.headers.origin!==origin&&
        (process.env.ALLOWED_ORIGINS||'').split(',').includes(req.headers.origin)
      if(native){
        res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
        res.setHeader('Vary','Origin')
        res.setHeader('Access-Control-Allow-Methods','POST')
        res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization')
        res.setHeader('Access-Control-Expose-Headers','X-Qubit-Session')
        if(req.method==='OPTIONS'){res.statusCode=204;return res.end()}
      }
      if (
        hosted ? (req.headers.host!==new URL(origin).host||!native&&req.headers.origin&&req.headers.origin!==origin) :
        req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host)
      )
        fail('Локальный доступ', 403)
      if(['/health','/ready'].includes(req.url)){
        if(req.url==='/ready')await storage?.ping()
        res.setHeader('Content-Type','application/json')
        return res.end(JSON.stringify({status:'ok',ai:diagnostic(),mode}))
      }
      if (req.url.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
          fail('Требуется JSON')
        const cap=req.url==='/api/v1/assistant/turn'?1812000:req.url.startsWith('/api/v1/assistant/')?8192:2000000
        let body = ''
        req.setEncoding('utf8')
        for await (const part of req) {
          body += part
          if (body.length > cap) fail('Превышен размер запроса',413)
        }
        pruneSessions()
        const path=req.url.slice(5), b=JSON.parse(body)
        check(b&&typeof b==='object'&&!Array.isArray(b),'Ожидается объект JSON')
        let sid=native?req.headers.authorization?.match(/^Bearer ([a-f0-9]{48})$/)?.[1]:req.headers.cookie?.match(/(?:^|; )qd=(\w+)/)?.[1]
        let user=sessions.get(sid)
        if(!user||user.expires<=Date.now()){user=null;sid=null}
        if(!sid&&path==='state'){
          if(sessions.size>10000)fail('Слишком много сеансов',429)
          sid=token()
          sessions.set(sid,{expires:Date.now()+28800000})
          if(native)res.setHeader('X-Qubit-Session',sid)
          else res.setHeader('Set-Cookie','qd='+sid+cookieFlags)
        }
        if(!user?.role)user=null
        if(hosted&&['login','register'].includes(path)){
          const key=hosted&&process.env.QUBIT_PROXY==='1' ? req.headers['x-real-ip'] || req.socket.remoteAddress : req.socket.remoteAddress
          authHits.set(key,(authHits.get(key)||0)+1)
          if(authHits.get(key)>20)fail('Повторите через минуту',429)
        }
        let result
        if(path.startsWith('v1/assistant/')){
          const client=new AbortController()
          res.once('close',()=>{if(!res.writableEnded)client.abort()})
          result=await assistant(path.slice(13),b,sid,()=>api('state',null,sid,{}),undefined,client.signal)
        }else result=api(path,user,sid,b)
        await storage?.flush()
        if ('cookie' in result) {
          if(native)res.setHeader('X-Qubit-Session',result.cookie)
          else res.setHeader('Set-Cookie', 'qd=' + result.cookie + cookieFlags)
          delete result.cookie
        }
        res.end(JSON.stringify(result))
      } else {
        const file = req.url.split('?')[0].slice(1) || 'index.html'
        // Production serves these optional, versioned static assets directly via nginx.
        if(!hosted && ['voice-008.js','voice-ru-022.tar.gz','voice-license.txt'].includes(file)){
          const path='../../dist/voice/'+file
          if(!fs.existsSync(path))fail('Не установлены файлы распознавания',404)
          res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.txt')?'text/plain':'application/gzip')
          res.setHeader('Content-Length',fs.statSync(path).size)
          const stream=fs.createReadStream(path)
          res.once('close',()=>stream.destroy())
          stream.on('error',()=>res.destroy()).pipe(res)
          return
        }
        const pdfFile=['pdf-view.js','pdf-worker.js'].includes(file)&&!fs.existsSync('web/'+file)
        const asset=pdfFile?'../../node_modules/pdfjs-dist/build/'+(file==='pdf-view.js'?'pdf.min.mjs':'pdf.worker.min.mjs'):'web/'+file
        if (
          !/^(?:turn\/)?[\w-]+\.(html|css|js|png|webp)$/.test(file) ||
          !fs.existsSync(asset)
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
        res.end(fs.readFileSync(asset))
      }
    } catch (e) {
      res.statusCode = Number.isInteger(e.code) ? e.code : 400
      const requestId=crypto.randomUUID()
      if(!Number.isInteger(e.code))console.warn(JSON.stringify({requestId,status:res.statusCode}))
      res.end(JSON.stringify({error:Number.isInteger(e.code)?e.message:'Ошибка запроса',requestId}))
    }
  })
  .listen(port, hosted&&process.env.CONTAINER==='1'?'0.0.0.0':'127.0.0.1', () => {
    host = '127.0.0.1:' + server.address().port
    console.log('Qubit   http://' + host)
  })
