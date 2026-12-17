import {createCatalog} from './catalog.mjs'
import {verify} from './practice.mjs'
import {projection,learningSet} from './examples.mjs'
import './web/settings.js'
const confirmations=new Map()
import {dirname} from 'node:path'
import {readBody,requireRoom,dataReserve,MiB} from './storage.mjs'
import {assistant,diagnostic,revokeTurns} from './turn.mjs'
import http from 'node:http'
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { sqliteUsers } from './users.mjs'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { registry, rank, parse, today, iso } from './logic.mjs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const browserAssets=JSON.parse(fs.readFileSync("browser-assets.json","utf8"))
const port = Number(process.env.PORT || 3131)
let host
const mode=process.env.QUBIT_MODE||'local'
const hosted=mode==='production'
if(!['test','local','production'].includes(mode))throw Error('QUBIT_MODE')
const trainingData=hosted?null:await import('./samples.mjs')
const useSamples=mode==='test'||(!hosted&&process.env.QUBIT_FIXTURES==='1')
const origin=process.env.PUBLIC_API_URL
if(hosted&&(!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)||(!process.env.DATABASE_URL&&!process.env.QUBIT_DATA?.startsWith('/'))||process.env.DEBUG))throw Error('Проверьте конфигурацию production')
const cookiePath = process.env.QUBIT_COOKIE_PATH || '/'
if (!/^\/(?:[a-z0-9_-]+\/)*$/i.test(cookiePath)) throw Error('QUBIT_COOKIE_PATH')
const cookieFlags = '; HttpOnly; SameSite=Strict; Path=' + cookiePath + (hosted ? '; Secure' : '')
const storage=hosted&&process.env.DATABASE_URL?await (await import('./postgres.mjs')).connect():null
const dataDir=hosted&&!storage?dirname(process.env.QUBIT_DATA):null
const checkWrite=bytes=>{if(dataDir)requireRoom(dataDir,bytes,dataReserve)}
const db = storage?null: new DatabaseSync(process.env.QUBIT_DATA || (mode==='test'?':memory:':'data/qubit.sqlite'))
db?.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, body TEXT)')
const get = storage?.get || (() => JSON.parse(db.prepare('select body from state where id=1').get()?.body || 'null'))
const save = storage?.save || ((s) => {
  const json=JSON.stringify(s)
  checkWrite(2*Buffer.byteLength(json)+MiB)
  db.prepare('insert or replace into state values(1,?)').run(json)
})
const token = () => randomBytes(24).toString('hex')
const hash = (p, s) => scryptSync(p, s, 32).toString('hex')
function matches(user, password) {
  const key = Buffer.from(user.key, 'hex')
  return key.length === 32 && timingSafeEqual(key, scryptSync(password, user.salt, 32))
}
const account = (login, password, role) => {
  const salt = token()
  return { login, salt, key: hash(password, salt), role }
}
const log = (s, msg) => {
  s.log.unshift(new Date().toISOString() + ' ' + msg)
  s.log = s.log.slice(0, 100)
}
const weights = [15, 25, 10, 15, 15, 10, 10]
const staff = ['partner','moderator']
const signInRoles = new Set(['student',...staff])
const users = storage?.users || sqliteUsers(db)
if (!get()) {
  if (!hosted && users.empty()) {
    for (const role of staff) users.add(account(role, 'Qubit12-' + role, role))
  }
  save({
    ...(storage ? {users: []} : {}),
    log: [],
    events: JSON.parse(fs.readFileSync('data/plan.json')),
    demo: false,
    weights,
    training: [],
    trainingWeights: weights,
  })
}
let signature = '',
  warning = ''
function refresh() {
  try {
    const file = process.env.QUBIT_REGISTRY || 'data/registry.csv',
      stat = fs.statSync(file),
      sig = stat.mtimeMs + '-' + stat.size
    if (!warning && sig === signature) return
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
if (hosted) {
  if (get().demo) throw Error('Учебные данные запрещены')
  for (const user of users.credentials())
    if (matches(user, 'Qubit12-' + user.login)) throw Error('Учебные данные запрещены')
}
refresh()
await storage?.flush()
if (!get().reg) throw Error(warning)
setInterval(refresh, Number(process.env.QUBIT_REFRESH_MS || 30000)).unref()
const sessions = new Map()
const dummy={salt:token(),key:'0'.repeat(64)}
function forget(id){
  if(!id)return
  revokeTurns(id)
  confirmations.delete(id)
  sessions.delete(id)
}
const fail = (msg, code = 400) => {
  throw Object.assign(Error(msg), { code })
}
const check = (ok, msg) => {
  if (!ok) fail(msg)
}
const sessionTtl = Math.max(50, Number(process.env.QUBIT_SESSION_MS || 28800000))
function pruneSessions(now = Date.now()) {
  for (const [id, item] of sessions) if (item.expires <= now) forget(id)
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
  // These retired operations must not be inherited by another role.
  if (['refresh','create','drop-request','mode','weights'].includes(path)) fail('Нет прав',403)
  const s = get(),
    role = user?.role,
    events = s.demo ? s.training : s.events,
    w = s.demo ? s.trainingWeights : s.weights
  const pub = events.filter((e) => e.status === 'published')
  if (path === 'state') {
    const { list } = s.reg
    const day=today()
    const companies = rank(list, pub, w, day)
    return {
      user:user?{login:user.login,role:user.role}:null,
      hosted,
      day,
      learning: learningSet(day),
      jobs: (s.demo || useSamples) && trainingData ? trainingData.samples : catalog.items(),
      jobSync: canRefresh && !s.demo ? catalog.status() : undefined,
      projection: s.demo ? null : projection(list,pub,w),
      ai: hosted && diagnostic()!=='disabled'?'configured':diagnostic(),
      events: pub.map(({ owner, ...e }) => e),
      companies,
      weights: w,
      demo: s.demo,
      ...(role === 'moderator' ? { queue: events.filter((e) => e.status !== 'published') } : {}),
      ...(role === 'partner' ? { mine: events.filter((e) => e.owner === user.login) } : {}),
    }
  }
  if(path==='v1/internships'){
    if(!sid||!canRefresh||s.demo)fail('Обновление недоступно',403)
    check(typeof b.refresh==='boolean'&&Object.keys(b).length===1,'Передайте признак обновления')
    if(b.refresh)void catalog.refresh(true)
    return {jobs:catalog.items(),jobSync:catalog.status()}
  }
  if(path==='v1/sql')return {passed:verify(b.solution)}
  if(['v1/profile','v1/preview','v1/confirm'].includes(path)){
    if(!user||'owner' in b)fail('Нет прав',403)
    const field=s.demo?'labProfile':'profile'
    const profile=users.profile(user.login,field)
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
    const updated={...(proposed.operation==='delete'?{}:{...profile,[proposed.operation]:proposed.value}),version:profile.version+1}
    checkWrite(MiB+Buffer.byteLength(JSON.stringify(updated))*2)
    users.saveProfile(user.login,field,updated)
    return updated
  }
  const login = typeof b.login==='string'?b.login.trim().toLowerCase():'',
    pass = typeof b.password==='string'?b.password:''
  if (path === 'login' || path === 'register') {
    check(typeof b.login==='string' && typeof b.password==='string' && pass.length<=128 && login.length<=72,'Проверьте логин и пароль')
    const u = users.find(login)
    let member = u
    if (path === 'register') {
      check(!Object.hasOwn(b,'role'), 'Регистрация доступна только для студента')
      check(/^[а-яёa-z0-9._@+-]{3,72}$/i.test(login) && !['admin','qubit'].includes(login) && !u, 'Логин занят или некорректен')
      check(typeof b.password==='string' && pass.trim().length>=12 && pass.length<=128 && !pass.startsWith('Qubit12-'),
        'Пароль от 12 до 128 символов. Учебные пароли запрещены')
      member = account(login,pass,'student')
      checkWrite(MiB)
      users.add(member)
      if (s.requests?.includes(login)) {
        const updated=get()
        updated.requests=updated.requests.filter(x=>x!==login)
        save(updated)
      }
    } else {
      const valid=matches(u||dummy,pass)
      check(valid && u && signInRoles.has(u.role) && login!=='admin' &&
        (login!=='qubit'||u.role==='student'),
        'Проверьте логин и пароль')
    }
    pruneSessions()
    forget(sid)
    const id = token()
    sessions.set(id, { login, role: member.role, expires: Date.now() + sessionTtl })
    return { cookie: id }
  }
  if(path==='v1/revoke'){
    if(!user)fail('Нет прав',403)
    for(const [id,x] of sessions)if(x.login===user.login)forget(id)
    return {cookie:''}
  }
  if (path === 'logout') {
    forget(sid)
    return { cookie: '' }
  }
  const guard = (needed) => {
    if (needed !== role) fail('Нет прав для этого действия', 403)
  }
  if (['import', 'preview', 'edit', 'reject'].includes(path)) {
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
const catalog=createCatalog({publicOnly:hosted})
const canRefresh=!useSamples && (process.env.QUBIT_SYNC_JOBS==='1'||(!hosted&&process.env.QUBIT_SYNC_JOBS!=='0'))
if(canRefresh&&process.env.QUBIT_SYNC_JOBS==='1'){
  async function updateCatalog(){
    await catalog.refresh()
    const {failed}=catalog.status()
    setTimeout(updateCatalog,failed.length?1800000:86400000).unref()
  }
  void updateCatalog()
}
const hits=new Map()
function limit(key,cap,ms=60000){
  const now=Date.now()
  let bucket=hits.get(key)
  if(!bucket||bucket.until<=now){
    if(hits.size>=20000)fail('Слишком много запросов',429)
    hits.set(key,bucket={count:0,until:now+ms})
  }
  if(++bucket.count>cap)fail('Слишком много запросов. Попробуйте позже.',429)
}
function streamTurns(res){
  let timer
  function send(data){
    if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(data)+'\n')
  }
  function onPosition(position){
    if(res.destroyed)return
    if(!res.headersSent){
      res.setHeader('Content-Type','application/x-ndjson; charset=utf-8')
      res.setHeader('X-Accel-Buffering','no')
      res.setHeader('Cache-Control','no-store, no-transform')
      res.flushHeaders()
      timer=setInterval(()=>send({ping:true}),12000)
      timer.unref()
      res.once('close',()=>clearInterval(timer))
    }
    send({position})
  }
  return onPosition
}
setInterval(()=>{
 for(const [k,v] of confirmations)if(v.until<Date.now())confirmations.delete(k)
 for(const [k,v] of hits)if(v.until<=Date.now())hits.delete(k)
},60000).unref()
const server = http
  .createServer({headersTimeout:10000,requestTimeout:30000,maxHeaderSize:16384},async (req, res) => {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Frame-Options','DENY')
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
        if(!['GET','HEAD'].includes(req.method))fail('Метод недоступен',405)
        if(req.url==='/ready')await storage?.ping()
        res.setHeader('Content-Type','application/json')
        return res.end(JSON.stringify(hosted?{status:'ok'}:{status:'ok',ai:diagnostic(),mode}))
      }
      if (req.url.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
          fail('Требуется JSON')
        if(req.headers['content-encoding'])fail('Сжатие тела запроса недоступно',415)
        if(hosted&&!native&&req.headers['sec-fetch-site']==='cross-site')fail('Нет прав',403)
        const path=req.url.slice(5)
        const ip=hosted&&process.env.QUBIT_PROXY==='1'?req.headers['x-real-ip']||req.socket.remoteAddress:req.socket.remoteAddress
        if(hosted){
          limit('all/'+ip,480)
          if(path==='register')limit('register/'+ip,12)
          if(path==='login')limit('login/'+ip,36)
          if(path==='state')limit('state/'+ip,180)
        }
        pruneSessions()
        let sid=native?req.headers.authorization?.match(/^Bearer ([a-f0-9]{48})$/)?.[1]:req.headers.cookie?.match(/(?:^|; )qd=(\w+)/)?.[1]
        let user=sessions.get(sid)
        if(!user||user.expires<=Date.now()){user=null;sid=null}
        if(hosted&&sessions.size>=10000&&!sid&&['state','register','login'].includes(path))fail('Слишком много сеансов',429)
        if(path.startsWith('v1/assistant/')&&!sid)fail('Нет доступа',403)
        const b=await readBody(req,path,dataDir)
        check(b&&typeof b==='object'&&!Array.isArray(b),'Ожидается объект JSON')
        if(sid&&(!sessions.has(sid)||user.expires<=Date.now()))fail('Сеанс завершён',403)
        if(path==='state'&&sid)res.setHeader('X-Qubit-Returning','1')
        if(!sid&&path==='state'){
          if(sessions.size>10000)fail('Слишком много сеансов',429)
          sid=token()
          sessions.set(sid,{expires:Date.now()+28800000})
          if(native)res.setHeader('X-Qubit-Session',sid)
          else res.setHeader('Set-Cookie','qd='+sid+cookieFlags)
        }
        if(!user?.role)user=null
        const authKey=hosted&&path==='login'&&typeof b.login==='string'?'attempt/'+ip+'/'+b.login.trim().toLowerCase().slice(0,72):null
        if(authKey)limit(authKey,7,300000)
        let result
        if(path.startsWith('v1/assistant/')){
          const client=new AbortController()
          res.once('close',()=>{if(!res.writableEnded)client.abort()})
          const stream=req.headers.accept==='application/x-ndjson'&&path==='v1/assistant/turn'
          if(res.destroyed)return
          result=await assistant(path.slice(13),b,sid,()=>api('state',null,sid,{}),undefined,client.signal,{
            priority:user?.role==='student'&&user.login==='qubit',
            onPosition:stream?streamTurns(res):undefined
          })
          if(stream)return res.end(JSON.stringify({result})+'\n')
        }else result=api(path,user,sid,b)
        if(authKey)hits.delete(authKey)
        await storage?.flush()
        if ('cookie' in result) {
          if(native)res.setHeader('X-Qubit-Session',result.cookie)
          else res.setHeader('Set-Cookie', 'qd=' + result.cookie + cookieFlags + (result.cookie?'':'; Max-Age=0'))
          delete result.cookie
        }
        res.end(JSON.stringify(result))
      } else {
        if(!['GET','HEAD'].includes(req.method))fail('Метод недоступен',405)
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
        const vendor = Object.hasOwn(browserAssets,file)
        const asset = vendor && !fs.existsSync('web/'+file) ? '../../node_modules/'+browserAssets[file] : 'web/'+file
        if (
          (!vendor && !/^(?:turn\/)?[\w-]+\.(html|css|js|png|webp)$/.test(file)) ||
          !fs.existsSync(asset)
        )
          fail('Не найдено', 404)
        res.setHeader(
          'Content-Type',
          {
            js: 'text/javascript',
            html: 'text/html',
            css: 'text/css',
            ttf: 'font/ttf',
            txt: 'text/plain',
            png: 'image/png',
            webp: 'image/webp',
          }[file.split('.').pop()],
        )
        res.end(fs.readFileSync(asset))
      }
    } catch (e) {
      if(res.destroyed)return
      if(!req.complete){res.shouldKeepAlive=false;req.resume()}
      const status=Number.isInteger(e.code)&&e.code>=400&&e.code<600?e.code:400
      const requestId=crypto.randomUUID()
      const error=status===507?'Недостаточно места для обработки. Попробуйте позже.':
        Number.isInteger(e.code)&&e.code===status?e.message:'Ошибка запроса'
      if(res.headersSent)return res.end(JSON.stringify({error,status,requestId})+'\n')
      res.statusCode=status
      res.setHeader('Content-Type','application/json; charset=utf-8')
      res.end(JSON.stringify({error,requestId}))
    }
  })
  .listen(port, hosted&&process.env.CONTAINER==='1'?'0.0.0.0':'127.0.0.1', () => {
    host = '127.0.0.1:' + server.address().port
    console.log('Qubit   http://' + host)
  })
