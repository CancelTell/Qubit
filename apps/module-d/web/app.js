const $ = (q) => document.querySelector(q),
  app = $('#app'),
  modal = $('dialog')
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const buttonLabel = (text, short) => short
  ? '<span class="wide-label">' + esc(text) + '</span><span class="short-label">' + esc(short) + '</span>'
  : esc(text)
const btn = (a, t, c = '', icon = QubitIcons.forAction(a), short = '') =>
  '<button type="button" class="' + c + '" data-a="' + a + '"' +
  (short ? ' aria-label="' + esc(t) + '" title="' + esc(t) + '"' : '') + '>' +
  (c === 'row' ? '' : QubitIcons.leading(icon)) + buttonLabel(t, short) + '</button>'
const externalLink = (href, label, short = '') =>
  '<a class="qb-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(label) + '">' +
  buttonLabel(label,short) + QubitIcons.svg('external',18,'link-arrow') + '</a>'
const submit = (text, icon='check') =>
  '<button type="submit" class="dark">' + QubitIcons.leading(icon) + '<span>' + esc(text) + '</span></button>'
const field = (key, label, value = '', type = 'text', extra = '') => {
  const input = '<label>' + label + '<input name="' + key + '" type="' + type +
    '" value="' + esc(value) + '" ' + extra + '></label>'
  if (type !== 'date' || !HTMLElement.prototype.showPopover) return input
  return '<div class="date-field">' + input +
    '<button type="button" class="bare calendar-open" aria-label="Выбрать дату · ' + label +
    '" aria-haspopup="dialog" aria-expanded="false">' +
    QubitIcons.svg('events',18)+'</button></div>'
}
const fmt = (d) => d.split('-').reverse().join('.'),
  dates = (e) => fmt(e.start) + (e.end === e.start ? '' : ' – ' + fmt(e.end))
const roles = { student:'Студент', moderator: 'Модератор', partner: 'Партнёр' }
const names = [
  'Всего событий',
  'События за год',
  'Дни мероприятий',
  'Дни за год',
  'Целевые аудитории',
  'Типы событий',
  'Месяцы активности за год',
]
const short = (c) =>
  c.name
    .replace(/общество с ограниченной ответственностью/gi, 'ООО')
    .replace(/акционерное общество/gi, 'АО')
let S,
  tab = 'home',
  form = {},
  grid = false,
  month,
  query = '',
  mode = 'login',
  fileText = '',
  timer,
  navigationId = 0,
  agentId = 0
function notice(t) {
  clearTimeout(timer)
  const toast = $('#toast')
  toast.getAnimations().forEach(a => a.cancel())
  toast.textContent = t
  if (!t) return
  if (QubitMotion.enabled()) toast.animate([{opacity:0,translate:'0 6px'},{opacity:1,translate:'none'}],{duration:180})
  timer = setTimeout(async () => {
    if (QubitMotion.enabled()) {
      try { await toast.animate({opacity:[1,0]},{duration:160}).finished } catch { return }
    }
    toast.textContent = ''
  }, 4000)
}
let nativeSession=''
const cacheKey='qubit-public-v1/'+QubitBuild.api
function cachePublicState(v){
  const {events,companies,jobs,day,weights,projection,learning,jobSync}=v
  try{localStorage.setItem(cacheKey,JSON.stringify({events,companies,jobs,day,weights,projection,learning,jobSync:jobSync&&{...jobSync,running:false},demo:false,cached:day}))}catch{}
}
// The queue is live UI only. Only a complete reply can enter chat history.
const turnTimeout=800000
async function readTurnStream(response,position){
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let buffer=''
  try{
    while(true){
      const {value,done}=await reader.read()
      buffer+=decoder.decode(value,{stream:!done})
      let cut
      while((cut=buffer.indexOf('\n'))>=0){
        const line=buffer.slice(0,cut)
        buffer=buffer.slice(cut+1)
        if(!line)continue
        const packet=JSON.parse(line)
        if(packet.result)return packet.result
        if(packet.error)throw Object.assign(Error(packet.error),{status:packet.status})
        if(Number.isInteger(packet.position)&&packet.position>=0)position?.(packet.position)
      }
      if(done||buffer.length>100000)throw Error('Неполный ответ')
    }
  }finally{reader.releaseLock()}
}
function queueText(n,working='Кубит готовит ответ…'){
  return n>0?'Место в очереди · '+n:working
}
async function call(path,b={},signal,position){
  let r,v
  try{
    if(QubitBuild.snapshot&&!QubitBuild.api)throw Error('offline')
    r=await fetch((QubitBuild.api||'.')+'/api/'+path,{
      method:'POST',credentials:QubitBuild.api?'omit':'same-origin',redirect:'error',
      signal:signal||AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json',...(path==='v1/assistant/turn'?{Accept:'application/x-ndjson'}:{}),...(nativeSession?{Authorization:'Bearer '+nativeSession}:{})},
      body:JSON.stringify(path.startsWith('v1/')?b:{demo:S?.demo,...b})
    })
    const mime=r.headers.get('Content-Type')||''
    if(r.ok&&path==='v1/assistant/turn'&&mime.includes('application/x-ndjson'))return await readTurnStream(r,position)
    if(r.status===413)throw Object.assign(Error('Слишком большой файл. Уменьшите размер.'),{status:413})
    if(!mime.includes('application/json'))throw Error('offline')
    v=await r.json()
  }catch(err){
    if(err.status)throw err
    if(path==='state'){
      const cached=QubitBuild.snapshot&&!QubitBuild.api ? QubitBuild.snapshot : JSON.parse(localStorage.getItem(cacheKey)||'null')||QubitBuild.snapshot
      if(cached)return structuredClone(cached)
    }
    throw Error('Нет соединения с сервером Qubit. Доступен гостевой режим.')
  }
  if(!r.ok)throw Object.assign(Error(v.error||'Ошибка запроса'),{status:r.status})
  if(QubitBuild.api&&r.headers.has('X-Qubit-Session'))nativeSession=r.headers.get('X-Qubit-Session')
  if(path==='logout')nativeSession=''
  if(path==='state')Desk.visit(r)
  if(path==='state'&&!v.demo)cachePublicState(v)
  return v
}
async function load(request) {
  const snapshot = await call('state')
  if (request !== undefined && request !== navigationId) return
  if(!snapshot.jobs)snapshot.jobs=[]
  if(S?.user && snapshot.cached)notice('Нет сети. Доступны открытые разделы.')
  if(S&&(S.user?.login!==snapshot.user?.login||S.demo!==snapshot.demo)){
    if(S.user&&S.user.login!==snapshot.user?.login){
      career.clear()
      modal.close()
      fileText=''
    }
    stopTurn()
    agentId++
    memory={}
  }
  S = snapshot
  preferences.paint()
  if (S.demo) for (const event of S.events) event.title = event.title.replaceAll(' · ', ', ')
  S.events.sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id)
}
// The public illustration never supplies IDs to the moderator form.
let showProjection=true, learningView=false
const calendarEvents=()=>learningView&&tab==='events'?S.learning.events:S.events
const projection=()=>showProjection ? S.projection : null
const ranked=()=>projection()?.companies || S.companies
const eventIds=e=>projection()?.links[e.id] || e.ids
const company = (id) => ranked().find((c) => c.inn === id)
const topEvent = (e) => eventIds(e).some((id) => company(id)?.pos <= 10)
const illustrativeNote=()=>projection()
  ? '<p class="sample-note">Пример на '+fmt(S.projection.day)+'. ИНН выбраны случайно. Встречи одного цикла объединяет общий организатор. Участие компаний в мероприятиях не подтверждено.</p>' : ''
function ratingChoice(key,label,shortLabel,selected){
  return '<button type="button" class="'+(selected?'dark':'')+'" data-a="rating:'+key+'" aria-label="'+label+'">'+
    '<span>'+label+'</span><span aria-hidden="true">'+shortLabel+'</span></button>'
}
function ratingSwitch(){
  if(!S.projection&&!S.learning)return ''
  return '<div class="line rank-switch" aria-label="Источник данных">'+
    (S.projection?ratingChoice('preview','Пример рейтинга','Рейтинг',!learningView&&showProjection):'')+
    ratingChoice('actual','На сегодня','Сегодня',!learningView&&(!showProjection||!S.projection))+
    (S.learning?ratingChoice('learning',tab==='events'?'Учебные встречи':'Учебные компании','Учебные',learningView):'')+'</div>'+
    (learningView?'<p class="sample-note">Вымышленные команды и встречи для тренировки. Они не влияют на рейтинг. Откройте карточку, чтобы перейти к заданию или стажировке.</p>':illustrativeNote())
}
function gate(reg = false) {
  trail.clear()
  Desk.reset()
  ChatInputs.cancel()
  studio.detach()
  studio.close()
  modal.close()
  navigationId++
  agentId++
  stopTurn()
  mode = reg ? 'register' : 'login'
  app.innerHTML =
    '<div class="gate"><form class="login" id="' +
    mode +
    '" aria-label="' + (reg ? 'Регистрация' : 'Вход в Qubit') + '">' +
    (reg
      ? '<h1>Регистрация</h1>'
      : '<hgroup><h1>Qubit</h1><p>Платформа для поиска стажировок и&nbsp;первой работы в&nbsp;ИТ</p></hgroup>') +
    '<input aria-label="Логин" name="login" autocomplete="username" minlength="3" maxlength="72" required placeholder="Логин или почта">' +
    (reg
      ? '<input aria-label="Пароль" type="password" autocomplete="new-password" name="password" placeholder="Пароль от 12 символов" minlength="12" maxlength="128" required>'
      : '<input aria-label="Пароль" type="password" autocomplete="current-password" name="password" placeholder="Пароль" required>') +
    '<div class="err" role="alert"></div>' +
    submit(reg ? 'Создать аккаунт' : 'Войти', reg ? 'plus' : 'login') +
    btn(reg ? 'login' : 'register', reg ? 'Уже есть аккаунт? Войти' : 'Регистрация', 'bare', null) +
    btn('guest', 'Попробовать без входа', 'bare') +
    '</form></div>'
  entry.mount()
  QubitMotion.appear($('.login'))
  if (S.cached) {
    $('.login').querySelectorAll('input,button:not([data-a=guest])').forEach(el => el.remove())
    $('.login [data-a=guest]').className = 'dark'
    $('.login [data-a=guest]').textContent = 'Начать'
  }
}
const welcome = entry.play
function sectionScroller() {
  const body = $('#body')
  return getComputedStyle(body).overflowY === 'visible' ? document.scrollingElement : body
}
function show(next = tab) {
  const identity = JSON.stringify([S.user?.login, S.user?.role, S.demo, !!S.cached])
  trail.enter(next,app.dataset.identity!==identity)
  if (next==='home'||app.dataset.identity!==identity) Desk.reset()
  const paired=Desk.pinned()
  if(next!=='home'&&!paired){ChatInputs.cancel();studio.close()}
  modal.close()
  navigationId++
  if (!paired) {
    agentId++
    stopTurn()
  }
  const changed = tab !== next
  if(changed||!S.learning)learningView=false
  if(changed && tab==='practice') $('header qubit-agent')?.setAttribute('state','listening')
  tab = next
  if (!$('header') || app.dataset.identity !== identity) {
    app.dataset.identity = identity
    mountShell()
    preferences.paint()
  }
  for (const button of $('header').querySelectorAll('[data-a]')) {
    if (button.dataset.a !== 'home' && button.dataset.a !== 'theme') button.classList.toggle('dark', button.dataset.a === tab)
    if (button.dataset.a === tab) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
  $('.hero').hidden = tab !== 'home' && !paired
  if (tab==='home') {
    const action=$('#practiceShortcut')
    const resume=!!career.read().plan
    const label=resume?'Продолжить практику':'Начать практику'
    action.setAttribute('aria-label',label)
    action.innerHTML=QubitIcons.leading('practice')+buttonLabel(label,resume?'Продолжить':'')
  }
  const face = $('.hero qubit-agent')
  if (!paired && face.getAttribute('state') === 'thinking') face.setAttribute('state', 'listening')
  face.toggleAttribute('inactive',tab!=='home'&&!paired)
  $('#body').replaceChildren()
  if (career.tabs.includes(tab)) career.render(tab)
  else if (tab !== 'home') {
    const render = { events, companies, work }[tab]
    render()
    trail.placeBack()
  }
  Desk.shown(next)
  if (changed) {
    const scroller = sectionScroller()
    // Mobile sections already fade in. Moving the scroll container also moves its scrollbar.
    if (tab === 'home') QubitMotion.appear($('.hero'), 9)
    else if (scroller === document.scrollingElement || Desk.active()) QubitMotion.appear($('#body'), 9)
    scroller.scrollTop = 0
  }
}
const sections = {
  jobs: 'Вакансии',
  internships: 'Стажировки',
  responses: 'Отклики',
  portfolio: 'Портфолио',
  practice: 'Практика',
  events: 'События',
  companies: 'Компании',
}
function sectionButton(key) {
  const shortName=sections[key]
  return '<button type="button" data-a="'+key+'" title="'+labels[key]+'" aria-label="'+labels[key]+'">'+
    QubitIcons.svg(QubitIcons.forAction(key),22)+
    '<span data-short="'+shortName+'">'+labels[key]+'</span></button>'
}
function mountShell() {
  studio.close()
  ChatInputs.cancel()
  studio.detach()
  studio.mount()
  app.innerHTML =
    (S.demo ? '<div class="flag">Учебный режим. Связи компаний с событиями вымышлены.</div>' : '') +
    '<header><button type="button" class="logo" aria-label="Новый чат с Кубитом" data-a="home">'+
    '<qubit-agent state="listening" aria-hidden="true"></qubit-agent>'+QubitIcons.svg('compose',21)+'</button><nav aria-label="Разделы">' +
    Object.keys(sections).map(sectionButton).join('') +
    '</nav><div class="actions">' +
    '<button type="button" class="gear theme-toggle" data-a="theme" aria-label="Тёмная тема" aria-pressed="false">' +
    QubitIcons.svg('theme')+'</button>' +
    '<button type="button" class="gear" data-a="settings" title="Настройки" aria-label="Настройки">'+
    QubitIcons.svg('settings')+'</button>' +
    (S.user
      ? (S.user.role==='student' ? '' : btn('work', roles[S.user.role])) + btn('exit', 'Выйти', 'bare')
      : S.cached ? '' : btn('login', 'Войти')) +
    '</div></header><div id="body"></div>'
  home()
  Desk.mount()
}
const eventRow = (e) => e.team?learning.meetingRow(e):
  '<button class="row" data-a="event:' +
  e.id +
  '"><b class="num">' +
  fmt(e.start).slice(0, 5) +
  '</b><span>' +
  esc(e.title) +
  '<small>' +
  esc(e.aud) +
  ', ' +
  e.start.slice(0, 4) +
  '</small></span>' +
  (topEvent(e) ? '<i class="tag">'+(projection()?'Пример ТОП-10':'Особо рекомендуем')+'</i>' : '') +
  QubitIcons.svg('next',17,'row-arrow')+'</button>'
const coRow = (c) =>
  '<button class="row" data-a="co:' +
  c.inn +
  '"><b class="num">' +
  String(c.pos).padStart(2, '0') +
  '</b><span>' +
  esc(short(c)) +
  '<small>' +
  c.v[0] +
  ' мероприятий'+(projection()?' · Пример рейтинга':'')+'</small></span>' +
  c.score.toFixed(1) +
  '</button>'
function home() {
  if(!Desk.child)QubitChat.mount(S)
  const prompt='Спросить Кубит'
  let wave = ''
  for (let j = 0; j < 39; j++)
    wave +=
      '<path d="M -35 ' +
      (73 + j * 4.8) +
      ' C 225 ' +
      (277 - j * 6.6) +
      ' 290 ' +
      (65 + j * 7.7) +
      ' 525 ' +
      (329 + j * 2.7) +
      ' M 913 ' +
      (337 + j * 2) +
      ' C 1110 ' +
      (291 - j * 7.6) +
      ' 1230 ' +
      (-125 + j * 12.6) +
      ' 1480 ' +
      (196 - j * 3.1) +
      '"/>'
  $('#body').insertAdjacentHTML('beforebegin',
    '<section class="hero" aria-label="Кубит"><svg aria-hidden="true" viewBox="0 0 1440 340" preserveAspectRatio="none" fill="none" stroke="#cacaca" stroke-width=".75">' +
    wave +
    '</svg><button class="logo companion" data-a="startChat" title="Новый чат с Кубитом" aria-label="Новый чат с Кубитом"><qubit-agent state="listening" aria-hidden="true"></qubit-agent></button><h1>С чего начнём?</h1>' +
    '<div id="answer" role="log" aria-label="История диалога"></div>' +
    '<div class="composer">'+studio.launcher()+'<form id="ask" class="ask"><textarea rows="1" name="q" maxlength="500" aria-label="'+prompt+'" placeholder="'+prompt+'" required></textarea>' +
    ChatInputs.mic()+
    '<button type="submit" aria-label="'+prompt+'" class="dark">'+
    QubitIcons.svg('send',24)+'</button></form></div>' +
    '<div class="chat-tools">'+QubitChat.launcher()+preferences.filterButton()+'</div>'+
    '<div class="line start-actions"><button type="button" class="dark" data-a="practice" id="practiceShortcut"></button>' +
    btn('suggest', S.jobs.some(j=>j.section==='internships')?'Найти стажировку':'Найти вакансии','','search') +
    btn('suggest', 'События для студентов', '', 'events') +
    '</div></section>')
  if(!Desk.child)renderDialog()
}
function renderDialog(){
  memory=QubitChat.context()
  QubitChat.label()
  const log=$('#answer')
  log.replaceChildren()
  $('.hero').classList.toggle('chatting',QubitChat.history().length>0)
  for(const entry of QubitChat.history()){
    const item=document.createElement('article')
    item.className='turn'
    const cards=Array.isArray(entry.cards)?entry.cards.filter(c=>typeof c?.id==='string'&&/^[\w-]{1,90}$/.test(c.id)):[]
    item.innerHTML='<p class="question">'+esc(entry.question)+'</p>'+QubitChat.author(entry.emotion)+
      renderResult({text:entry.answer,cards,actions:[]})
    item.querySelector('small + p').className='note'
    log.append(item)
    studio.reply(item,entry.requestId)
  }
  if(log.childElementCount)requestAnimationFrame(()=>{log.scrollTop=log.scrollHeight})
}
function switchChat(background=false){
  ChatInputs.cancel()
  agentId++
  stopTurn()
  const refresh=()=>{
    if(!background){
      Desk.prepareChat()
      studio.close()
      if(tab!=='home'&&!Desk.pinned())show('home')
    }
    studio.detach()
    clearQuestion()
    QubitMotion.layout('.hero .companion, .hero .ask, .hero .chat-tools',renderDialog)
    $('.hero qubit-agent').setAttribute('state','listening')
  }
  if(background)return refresh()
  return QubitMotion.after(modal,()=>QubitMotion.swap(refresh))
}
// The dialog also receives clicks on its backdrop. Ignore padding and drags
// that start inside a form and end outside the window.
function onBackdrop(event) {
  if (event.target !== modal) return false
  const {left, right, top, bottom} = modal.getBoundingClientRect()
  return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom
}
let pressedBackdrop = false
modal.addEventListener('wheel', event => {
  if (modal.dataset.moving) event.preventDefault()
}, {passive:false})
modal.addEventListener('pointerdown', event => {
  pressedBackdrop = event.isPrimary && event.button === 0 && onBackdrop(event)
})
modal.addEventListener('click', event => {
  if (pressedBackdrop && onBackdrop(event)) QubitMotion.dismiss(modal)
  pressedBackdrop = false
})

modal.addEventListener('cancel', event => {
  if (event.defaultPrevented) return
  event.preventDefault()
  QubitMotion.dismiss(modal)
})
// Keep focus and scrollIntoView targets below the header as its title wraps.
const dialogHeader = new ResizeObserver(([{target}]) => {
  if (!target.offsetHeight) return
  modal.style.setProperty('--head-height',target.offsetHeight+'px')
  const title = target.querySelector('h2')
  if (title.scrollHeight > title.clientHeight + 1) title.title = title.textContent
  else title.removeAttribute('title')
})
function pop(title, html) {
  ChatInputs.stopRecording()
  const previous = QubitMotion.beforeOpen(modal)
  modal.innerHTML =
    '<div class="stack"><div class="dialog-head"><h2 id="dialog-title">' +
    esc(title) +
    '</h2><button type="button" class="dialog-close" data-a="close" aria-label="Закрыть">' +
    QubitIcons.svg('close') +
    '</button></div>' +
    html +
    '<div class="err" role="alert"></div></div>'
  if (!modal.open) modal.showModal()
  dialogHeader.disconnect()
  dialogHeader.observe(modal.querySelector('.dialog-head'))
  if (!nativeTextSizing) modal.querySelectorAll('textarea').forEach(fitTextarea)
  modal.scrollTop = 0
  QubitMotion.opened(modal,previous)
}
function confirmAction(title, message, action) {
  return new Promise(resolve => {
    pop(title, '<div class="confirm-text">' + esc(message) +
      '</div><div class="line">' + btn('close','Отмена') +
      '<button class="dark" type="button" id="confirmAction">' + esc(action) + '</button></div>')
    let accepted = false
    modal.addEventListener('close', () => resolve(accepted), {once:true})
    $('#confirmAction').onclick = () => {
      accepted = true
      QubitMotion.dismiss(modal)
    }
  })
}
const low = (v) => String(v ?? '').toLowerCase().replaceAll('ё', 'е')
const has = (a, b) => low(a).includes(low(b || '').trim())
function match(e) {
  return (
    ['title', 'no', 'org', 'kind', 'aud', 'desc', 'period'].every((k) => has(e[k], form[k])) &&
    has([e.no, e.title, e.org, e.desc, e.aud, e.period, e.kind, e.place, e.time, eventIds(e), dates(e)], form.q) &&
    (!form.from || e.end >= form.from) &&
    (!form.to || e.start <= form.to) &&
    (!form.top || topEvent(e))
  )
}
function events() {
  const matching = calendarEvents().filter(match)
  const past = matching.filter(e => e.end < S.day)
  const ongoing = matching.filter(e => e.start < S.day && e.end >= S.day)
  const list = [...past, ...matching.filter(e => e.start === S.day), ...ongoing,
    ...matching.filter(e => e.start > S.day)]
  const idx = past.length === list.length ? -1 : past.length
  const lastEnd = list.reduce((last, e) => (e.end > last ? e.end : last), '')
  const nearestDay = ongoing.length ? S.day : list[idx]?.start || lastEnd
  const i = (k, t, ty) => field(k, t, form[k], ty)
  $('#body').innerHTML =
    '<main class="stack qb-calendar"><div class="between"><h1>Мероприятия</h1><div class="line">' +
    btn('list', 'Список', grid ? '' : 'dark') +
    btn('month', 'Календарь', grid ? 'dark' : '') +
    '</div></div>'+ratingSwitch()+'<form id="filter" class="stack"><div class="filters">' +
    i('q', 'Поиск по всем полям') +
    i('from', 'С даты', 'date') +
    i('to', 'По дату', 'date') +
    submit('Найти','search') +
    '</div><details ' +
    (form.expanded ? 'open' : '') +
    '><summary>Все фильтры</summary><div class="split">' +
    Object.entries({
      no: 'Номер',
      title: 'Название',
      period: 'Сроки из плана',
      aud: 'Участники',
      desc: 'Описание',
      org: 'Ответственные',
      kind: 'Тип',
    })
      .map(([k, t]) => i(k, t))
      .join('') +
    (learningView?'':'<label>Рекомендации<select name="top"><option value="">Все</option><option value="1" ' +
    (form.top ? 'selected' : '') +
    '>Только ТОП-10</option></select></label>')+'</div></details><div class="between"><small>Найдено событий, ' +
    list.length +
    '</small>' +
    btn('reset', 'Сбросить фильтры', 'bare') +
    '</div></form><div id="results"></div></main>'
  const out = $('#results')
  if (!grid) {
    const rows = (arr) => arr.map(eventRow).join('')
    out.innerHTML =
      (idx > 0
        ? '<details><summary>Ранее начавшиеся ' +
          idx +
          '</summary>' +
          rows(list.slice(0, idx)) +
          '</details>'
        : '') +
      rows(list.slice(Math.max(idx, 0))) +
      (list.length ? '' : '<p>Совпадений нет. Измените период или запрос.</p>')
  } else {
    month = month || (nearestDay || S.day).slice(0, 7)
    let d = new Date(month + '-01'),
      html =
        '<div class="between go">' +
        '<button type="button" data-a="prev" aria-label="Предыдущий месяц">'+QubitIcons.svg('prev')+'</button>' +
        '<h2>' +
        d.toLocaleDateString('ru', { month: 'long', year: 'numeric', timeZone: 'UTC' }) +
        '</h2>' +
        '<button type="button" data-a="next" aria-label="Следующий месяц">'+QubitIcons.svg('next')+'</button>' +
        '</div><div class="grid">' +
        ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((x) => '<small>' + x + '</small>').join('') +
        '<div></div>'.repeat((d.getUTCDay() + 6) % 7)
    for (
      let n = 1;
      n <= new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      n++
    ) {
      const day = month + '-' + String(n).padStart(2, '0'),
        arr = list.filter((e) => e.start <= day && e.end >= day)
      html +=
        '<button class="day ' +
        (day === nearestDay ? 'active' : arr.length ? '' : 'empty') +
        '" data-a="day:' +
        day +
        '">' +
        n +
        '<small>' +
        (arr.length ? arr.length + ', ' + esc(arr[0].title) : '') +
        '</small></button>'
    }
    out.innerHTML =
      (list.length
        ? '<div class="calendar-tools">' + btn('nearest', 'К ближайшему', 'bare') + '</div>'
        : '<p>Совпадений нет. Измените период или запрос.</p>') +
      html + '</div>'
  }
}
function companies() {
  $('#body').innerHTML =
    '<main class="stack"><div class="between"><h1>Компании региона</h1>' +
    btn('formula', 'Как считается рейтинг') +
    '</div><p>' +
    (learningView?S.learning.employers.length+' учебных команд, Омск, ':S.companies.length+' действующих организаций, Омская область, ') +
    fmt(S.day) +
    '</p>' + ratingSwitch() +
    (learningView||ranked()[0]?.score
      ? ''
      : '<p class="qb-rank-note">Пока нет учтённых мероприятий: при равных нулевых баллах порядок и первая десятка определены техническим правилом по возрастанию ИНН.</p>') +
    '<input id="find" placeholder="Название компании или ИНН" aria-label="Найти компанию" value="' +
    esc(query) +
    '"><div id="ranking"></div></main>'
  if(learningView)return learning.employers()
  const paint = () => {
    $('#ranking').innerHTML =
      '<div class="scroll"><table><thead><tr><th>Место</th><th>Компания</th><th>События</th><th>За год</th><th>Дни</th><th>Балл</th></tr></thead><tbody>' +
      ranked()
        .filter((c) => has(c.name + c.inn + short(c), query))
        .map(
          (c) =>
            '<tr data-a="co:' +
            c.inn +
            '"><td class="rank">' +
            c.pos +
            '</td><td>' +
            btn('co:' + c.inn, short(c), 'bare') +
            ' ' +
            (c.pos <= 10 ? '<span class="tag">ТОП-10</span>' : '') +
            '<br><small>ИНН ' +
            c.inn +
            '</small></td><td>' +
            c.v[0] +
            '</td><td>' +
            c.v[1] +
            '</td><td>' +
            c.v[2] +
            '</td><td><strong>' +
            c.score.toFixed(2) +
            '</strong></td></tr>',
        )
        .join('') +
      '</tbody></table></div>'
  }
  $('#find').oninput = (e) => {
    query = e.target.value
    paint()
  }
  paint()
}
function work() {
  if (!S.user || S.user.role==='student') return show('home')
  const role = S.user.role
  let html = ''
  if (role === 'partner') {
    html =
      '<div class="box stack"><h2>Загрузка мероприятий</h2><p>Скачайте шаблон и добавьте строки под заголовком. Поля start и end задайте в формате ГГГГ-ММ-ДД. CSV в UTF-8 или Windows-1251. Разделитель «;». Несколько ИНН разделите запятыми. Если связи с компанией нет, оставьте inn пустым.</p><div>' +
      btn('template', 'Скачать шаблон') +
      '</div><input id="upload" type="file" accept=".csv" aria-label="CSV"><div id="preview" class="stack" aria-live="polite"></div></div><h2>Мои загрузки</h2>' +
      (S.mine
        .map(
          (e) =>
            '<div class="box">' +
            esc(e.title) +
            ', ' +
            { published: 'Опубликовано', waiting: 'На рассмотрении', rejected: 'Отклонено' }[
              e.status
            ] +
            '<p>' +
            esc(e.reason) +
            '</p></div>',
        )
        .join('') || '<p>Вы ещё не загружали мероприятия.</p>')
  } else {
    html =
      '<div class="between"><h2>На рассмотрении</h2>' +
      btn('new', 'Создать мероприятие', 'dark') +
      '</div>' +
      (S.queue
        .filter((e) => e.status === 'waiting')
        .map((e) => btn('edit:' + e.id, e.title + ', ' + dates(e), 'row'))
        .join('') || '<p>Очередь пуста</p>') +
      '<h2>Опубликовано</h2>' +
      S.events.map((e) => btn('edit:' + e.id, e.title + ', ' + dates(e), 'row')).join('')
  }
  $('#body').innerHTML =
    '<main class="stack"><div class="between"><h1>' +
    roles[role] +
    '</h1>' +
    btn('work', 'Обновить', '', 'rotate') +
    '</div>' +
    html +
    '</main>'
  const input = $('#upload')
  if (input) {
    fileText = ''
    input.onchange = async () => {
      const p = $('#preview')
      const file = input.files[0]
      const current = () => input.isConnected && input.files[0] === file
      fileText = ''
      p.textContent = file ? 'Проверяем CSV…' : ''
      if (!file) return
      try {
        if (file.size > 1900000) throw Error('Разделите CSV на файлы размером до 1,9 МБ')
        const data = await file.arrayBuffer()
        let text
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(data)
        } catch {
          text = new TextDecoder('windows-1251').decode(data)
        }
        if (!current()) return
        const { preview } = await call('preview', { text })
        if (!current()) return
        fileText = text
        p.innerHTML =
          '<h3>Предпросмотр · ' + preview.length + '</h3>' +
          preview
            .map(
              (x) =>
                '<div class="stack"><small>Строка ' +
                esc(x.line) +
                ' · № ' +
                esc(x.no) +
                ' · ' +
                esc(x.kind) +
                '</small><b>' +
                esc(x.title) +
                '</b><p>' +
                dates(x) +
                ', ' +
                esc(x.org) +
                (x.ids.length ? ', ИНН ' + esc(x.ids.join(', ')) : '') +
                '</p><p>' +
                esc(x.aud) +
                ', ' +
                esc(x.desc) +
                '</p></div>',
            )
            .join('') + btn('import', 'Отправить на модерацию', 'dark')
      } catch (err) {
        if (current()) p.textContent = err.message
      }
    }
  }
}
function edit(e = {}) {
  pop(
    e.id ? 'Карточка мероприятия' : 'Новое мероприятие',
    '<form id="edit" class="stack"><input type="hidden" name="id" value="' +
      (e.id || 0) +
      '">' +
      field('title', 'Название', e.title) +
      '<div class="split">' +
      field('no', 'Номер', e.no) +
      field('kind', 'Тип', e.kind) +
      field('start', 'Начало', e.start, 'date') +
      field('end', 'Окончание', e.end, 'date') +
      '</div>' +
      field('aud', 'Участники через запятую', e.aud) +
      '<label>Описание<textarea name="desc">' +
      esc(e.desc) +
      '</textarea></label>' +
      field('org', 'Ответственные за реализацию', e.org) +
      field('inn', 'ИНН из реестра через запятую, если есть', e.ids?.join(',')) +
      '<div class="line">' +
      submit(e.status === 'published' ? 'Сохранить изменения' : 'Одобрить и опубликовать') +
      (e.status === 'waiting' ? btn('reject:' + e.id, 'Отклонить') : '') +
      '</div></form>',
  )
}
function template() {
  const c = S.companies[10] || S.companies[0],
    end = new Date(S.day),
    start = new Date(+end - 6 * 86400000).toISOString().slice(0, 10)
  const row = [
    'Лаборатория данных',
    start,
    S.day,
    'Студенты, Специалисты',
    'За неделю команды разберут выгрузку обезличенных заказов, проверят дубли и соберут отчёт о задержках. В последний день каждая группа покажет запрос и объяснит, как проверяла результат.',
    S.demo ? c.name : 'Учебный центр',
    S.demo ? c.inn : '',
    'Интенсив',
    '801',
  ]
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(
      [
        '\ufefftitle;start;end;aud;desc;org;inn;kind;no\r\n' +
          (S.demo ? row.map((x) => '"' + x.replaceAll('"', '""') + '"').join(';') : ''),
      ],
      { type: 'text/csv' },
    ),
  )
  a.download = 'Qubit-template.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
function openSection(section) {
  if (section === 'events') {
    form = {}
    month = null
  }
  if (section === 'companies') query = ''
  show(section)
}
// Resolve requests inside the destination document, after its own list has
// rendered. A numbered item always follows that pane's current filters and sort.
function visitScreen({section,view,index=0}) {
  if (modal.open) return notice('Сначала закрой открытое окно.')
  if (tab!==section || (section==='portfolio' && $('.cv-editor') && !['resume','importCV'].includes(view))) {
    openSection(section)
  }
  if (!view) return
  if (view==='resume' || view==='importCV') {
    if (!$('.cv-editor')) Resume.open(Portfolio.selected(), view==='importCV')
    else if (view==='importCV') $('.cv-editor [data-pf=import]').click()
    return
  }
  if (view==='projects') {
    $('.pf-heading')?.scrollIntoView({block:'start',behavior:QubitMotion.enabled()?'smooth':'instant'})
    return
  }
  if (section==='events') {
    const calendar=view==='calendar'||view==='nextMonth'||view==='prevMonth'
    if (grid!==calendar) {grid=calendar;events()}
    if (view==='eventFilters') {
      $('#filter details').open=true
      $('#filter [name=q]').focus()
      return
    }
    if (view==='eventList'||view==='calendar') return
  }
  const controls={
    newProject:'[data-a=addWork]',project:'.pf-open',
    job:'#options .choice',internship:'#options .choice',
    manualJob:'[data-a=manual]',manualInternship:'[data-a=manual]',
    exampleJobs:'[data-a="source:examples"]',exampleInternships:'[data-a="source:examples"]',
    company:'#ranking button[data-a^="co:"],button[data-a^="employer:"]',
    draft:'.response-card [data-a^="draft:"]',
    event:'button[data-a^="event:"],button[data-a^="meeting:"]',
    nextMonth:'[data-a=next]',prevMonth:'[data-a=prev]',
    formula:'[data-a=formula]',exampleRank:'[data-a="rating:preview"]',actualRank:'[data-a="rating:actual"]',
  }
  const matches=$('#body').querySelectorAll(controls[view])
  const target=Array.from(matches).filter(el=>!el.closest('details:not([open])'))[index]
  if (!target) return notice('Такого пункта в текущем списке нет. Проверь фильтры или номер.')
  target.click()
}
function navigateFromChat(id) {
  const route=QubitRoutes.parse(id)
  if (!route || modal.open) return
  $('#ask textarea')?.blur()
  if (route.section) return Desk.visitScreen(route)
  switch(route.tool){
    case 'menu': return studio.sidebar()
    case 'settings': return preferences.open()
    case 'filters': return preferences.openFilters()
    case 'tabs': return studio.arrange()
    case 'chats': return QubitChat.manager()
    case 'tools': return studio.tools()
    case 'windows': return Desk.menu()
    case 'nextMonth': case 'prevMonth':
      return Desk.visitScreen({section:'events',view:route.tool})
    case 'back':
      if ($('#studio')) return QubitMotion.swap(studio.close)
      return Desk.previousView()
    default: return Desk.chooseWindow(route)
  }
}
let memory={}, pendingTurn
const labels={jobs:'Вакансии',internships:'Стажировки',portfolio:'Портфолио',practice:'Практика',responses:'Мои отклики',events:'Мероприятия',companies:'Компании',formula:'Разобрать формулу',more:'Показать ещё',contribution:'Описать личный вклад',settings:'Настройки'}
function stopTurn(){
  if(!pendingTurn)return
  const {requestId,controller}=pendingTurn
  const thinking=$('#answer .thinking')
  if(thinking){thinking.textContent='Запрос отменён.';thinking.className='';QubitMotion.refresh(thinking)}
  controller.abort()
  pendingTurn=null
  call('v1/assistant/cancel',{requestId}).catch(()=>{})
}
function renderResult(r){
  return '<p>'+esc(r.text)+'</p>'+r.cards.map(c=>{
    if(c.type==='vacancy'){
      const x=career.get(c.id)
      return x?career.row('position:'+x.id,x.title,x.org+' · '+x.skill+' · '+QubitSearch.conditions(x)+' · '+(x.source||'Ваша запись')):''
    }
    const team=S.learning?.employers.find(x=>x.id===c.id)
    if(c.type==='company'&&team)return career.row('employer:'+team.team,team.name,team.field+' · Учебная компания')
    const e=S.events.find(x=>String(x.id)===c.id)||S.learning?.events.find(x=>x.id===c.id)
    if(c.type==='event'&&e)return eventRow(e)
    if(c.type==='company'&&company(c.id))return coRow(company(c.id))
    return ''
  }).join('')+r.actions.map(a=>{
    if(a.target==='draft'){
      const x=memory.last?.[0]
      return x&&career.get(x.id)?btn('draft:'+x.id,'Подготовить письмо','','draw'):''
    }
    return Object.hasOwn(labels,a.target)?btn(a.target,labels[a.target]):''
  }).join('')
}
const nativeTextSizing = CSS.supports('field-sizing: content')
function fitTextarea(box) {
  if (nativeTextSizing || !box.clientWidth) return
  // Measure wrapped lines without a scrollbar. CSS still supplies the minimum
  // height in forms and the four-line limit in chat.
  const top = modal.scrollTop
  box.style.height = 'auto'
  box.style.overflowY = 'hidden'
  box.style.height = box.scrollHeight + (box.offsetHeight - box.clientHeight) + 'px'
  box.style.overflowY = ''
  modal.scrollTop = top
}
if (!nativeTextSizing) {
  const reflow = () => document.querySelectorAll('textarea').forEach(fitTextarea)
  window.addEventListener('resize', reflow)
  document.fonts.ready.then(reflow)
}
function clearQuestion() {
  const box = $('#ask textarea')
  box.value = ''
  box.style.height = ''
}
document.addEventListener('input', e => {
  if (!e.target.matches('textarea')) return
  fitTextarea(e.target)
  if (e.target.matches('#ask textarea') && !pendingTurn)
    $('.hero qubit-agent').setAttribute('state',e.target.value.trim()?'focused':'listening')
})
document.addEventListener('keydown', e => {
  if (e.target.matches('#ask textarea') && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    e.target.form.requestSubmit()
  }
})
async function ask(q,retry){
  if(ChatInputs.busy())return
  navigationId++
  stopTurn()
  const t=retry||studio.attached()?'':low(q)
  if(studio.reopen(t)){clearQuestion();return}
  if(/начать заново|начнем заново/.test(t)){clearQuestion();return QubitChat.create()}
  if (/^(составь|построй|подбери|создай|собери).*(план практики|практику|план обучения|маршрут)/.test(t) ||
      /^(хочу (научиться|освоить|изучить|потренироваться)|научи меня|дай задание по)/.test(t)) {
    clearQuestion()
    await QubitMotion.swap(()=>career.path.fromGoal(q))
    return
  }
  const startView=Desk.context(), startNavigation=navigationId
  const id=++agentId, log=$('#answer'), face=$('.hero qubit-agent')
  const route=t&&QubitRoutes.direct(t,startView)
  if(route){
    clearQuestion()
    face.setAttribute('state','listening')
    return navigateFromChat(route)
  }
  if(preferences.command(t)){
    clearQuestion()
    face.setAttribute('state','listening')
    return
  }
  const turn=document.createElement('article')
  turn.className='turn'
  const attachment=retry||studio.take()
  const voice=attachment?.audio?VoiceInput.label(attachment.audio):''
  const question='<p class="question">'+(attachment?'<small>'+(voice||(attachment.image?'Снимок':'Фрагмент текста'))+'</small>':'')+esc(q)+'</p>'
  QubitMotion.layout('.hero .companion, .hero .ask, .hero .chat-tools', () => {
    log.append(turn)
    $('.hero').classList.add('chatting')
    clearQuestion()
  })
  const requestId=crypto.randomUUID()
  $('#ask textarea').focus({preventScroll:true})
  const prefs=preferences.read()
  const controller=new AbortController()
  pendingTurn={controller,requestId}
  face.setAttribute('state','thinking')
  turn.innerHTML=question+'<p class="thinking" role="status" aria-live="polite">Кубит готовит ответ…</p>'
  log.scrollTop=turn.offsetTop
  try{
    const r=await call('v1/assistant/turn',{conversationId:QubitChat.id(),requestId,message:q,...attachment,context:QubitChat.context(),recent:QubitChat.recent(),
      screen:'home',section:Desk.context(),locale:'ru-RU',preferences:{skill:prefs.skill,hours:prefs.hours,region:prefs.region,short:prefs.short},allowAI:true},
      AbortSignal.any([controller.signal,AbortSignal.timeout(turnTimeout)]),n=>{
        const pending=turn.querySelector('.thinking')
        if(pending&&turn.isConnected&&pendingTurn?.requestId===requestId)pending.textContent=queueText(n)
      })
    if(id!==agentId||!turn.isConnected)return
    if(r.requestId!==requestId)throw Error('requestId')
    if(r.mode!=='ai'||!r.text?.trim())throw Error('Invalid AI response')
    memory=QubitSearch.context(r.context)
    face.react(r.emotion)
    turn.innerHTML=question+QubitChat.author(r.emotion)+renderResult(r)
    const answer=turn.querySelector('small + p')
    answer.className='note'
    await studio.reply(turn,requestId,r.tool)
    if(id!==agentId||!turn.isConnected)return
    QubitMotion.appear(answer,3)
    QubitChat.save(memory,voice?[voice,q].filter(Boolean).join(' · '):q,r,requestId,prefs)
    log.scrollTop=turn.offsetTop
    // A delayed reply cannot move a user who has since switched windows or chats.
    if (!attachment && QubitRoutes.requested(q) && QubitRoutes.parse(r.navigation) &&
        startNavigation===navigationId && startView===Desk.context() && !modal.open) {
      pendingTurn=null
      await navigateFromChat(r.navigation)
    }
  }catch(err){
    if(controller.signal.aborted||id!==agentId||!turn.isConnected)return
    turn.innerHTML=question+'<p role="status">'+aiError(err)+'</p>'+btn('retryAI','Повторить')
    turn.querySelector('[data-a=retryAI]').onclick=()=>{turn.remove();ask(q,attachment)}
    face.react('unsure')
  }finally{
    if(pendingTurn?.requestId===requestId)pendingTurn=null
  }
}
function aiError(err){
  if(!navigator.onLine || (QubitBuild.snapshot&&!QubitBuild.api))return 'Для ответа Кубита нужно подключение к сервису ИИ. Проверьте соединение и повторите вопрос.'
  if(err.status===507)return 'Сейчас недостаточно места для обработки. Попробуйте позже.'
  if(err.status===413)return 'Вложение слишком большое. Выберите меньший фрагмент.'
  if(err.status===429)return 'Слишком много вопросов. Повторите через минуту.'
  if(err.status===403)return 'Сеанс завершён. Обновите страницу и повторите вопрос.'
  if(err.status===400)return 'Запрос отклонён. Проверьте текст и не указывайте пароли.'
  return 'Кубит временно недоступен. Попробуйте ещё раз позже.'
}
async function update(action, data = {}, note = 'Сохранено') {
  await call(action, data)
  await load()
  await QubitMotion.swap(() => show())
  notice(note)
}
function error(e) {
  let out = modal.open ? $('dialog .err') : $('.login .err')
  if (out) {
    out.textContent = e.message
    QubitMotion.appear(out,3)
  }
  else notice(e.message)
}
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.target,
    b = Object.fromEntries(new FormData(f)),
    button = e.submitter
  if (button) button.disabled = true
  try {
    switch (f.getAttribute('id')) {
      case 'login':
      case 'register':
        if ($('.login [data-a=guest]:disabled')) break
        await call(f.id, b)
        await load()
        await welcome()
        break
      case 'ask':
        if (b.q.trim() || studio.attached())
          ask(b.q.trim() || (studio.voiceAttached() ? '' : 'Определи, что это за материал. Распознай его содержание и кратко выдели главное.'))
        break
      case 'filter':
        if (b.from && b.to && b.from > b.to) throw Error('Проверьте границы периода')
        form = { ...b, expanded: $('details').open }
        month = null
        await QubitMotion.swap(() => show())
        break
      case 'edit':
        await update('edit', { ...b, id: +b.id }, 'Изменения опубликованы')
        break
      case 'reject':
        await update('reject', { ...b, id: +b.id }, 'Заявка отклонена')
        break
    }
  } catch (err) {
    error(err)
    if (f.id === 'login' || f.id === 'register') f.elements.password.focus()
  } finally {
    if (button) button.disabled = false
  }
})
// A second tap on the toolbar belongs to the requested section. Showing
// a modal on the previous screen would let show() close it as soon as state arrives.
let pendingSection
function openToolbarMenu(open) {
  if (pendingSection?.id === navigationId) pendingSection.menu = open
  else open()
}
async function selectSection(key) {
  const step = pendingSection = {id: ++navigationId}
  try {
    await load(step.id)
    if (step.id !== navigationId) return
    await QubitMotion.swap(() => {
      if (step.id !== navigationId) return
      openSection(key)
      step.menu?.()
    })
  } finally {
    if (pendingSection === step) pendingSection = null
  }
}
document.addEventListener('click', async (e) => {
  const target = e.target.closest('[data-a]')
  if (!target || target.disabled) return
  const [a, k] = target.dataset.a.split(':')
  try {
    switch (a) {
      case 'sectionBack': trail.back();break
      case 'windows': openToolbarMenu(Desk.menu);break
      case 'theme': await preferences.toggleTheme(target);break
      case 'settings': openToolbarMenu(preferences.open);break
      case 'resetUI': preferences.reset();break
      case 'jobFilters': preferences.openFilters();break
      case 'undoUI': preferences.restore();break
      case 'memory':preferences.personal();break
      case 'chats':QubitChat.manager();break
      case 'newChat':await QubitChat.create();break
      case 'chatopen':case 'chatrename':case 'chatdelete':await QubitChat.action(a,k);break
      case 'forget':preferences.forget();break
      case 'cloud':case 'pushWorks':case 'pushUI':case 'pullUI':case 'deleteCloud':await preferences.cloud(a);break
      case 'startChat':
      case 'home':
        navigationId++
        await QubitChat.create({silent:tab!=='home' || !!QubitChat.history().length})
        break
      case 'close':
        QubitMotion.dismiss(modal)
        break
      case 'register':
      case 'login':
        await QubitMotion.swap(() => gate(a === 'register'))
        break
      case 'guest':
        if (target.disabled || $('.login .dark:disabled')) return
        target.disabled = true
        try {
          await load()
          await welcome()
        } finally {
          target.disabled = false
        }
        break
      case 'exit':
        await call('logout')
        await load()
        await QubitMotion.swap(() => gate())
        break
      case 'jobs':
      case 'internships':
      case 'portfolio':
      case 'practice':
      case 'responses':
      case 'events':
      case 'companies':
      case 'work':
        if(target.closest('header,.hero')&&Desk.navigate(a))break
        notice('')
        await selectSection(a)
        break
      case 'rating':
        if (tab!=='events' && tab!=='companies') break
        if(learningView!==(k==='learning')){form={};month=null;query=''}
        learningView=k==='learning'&&!!S.learning
        if(!learningView)showProjection=k==='preview'
        await QubitMotion.swap(()=>show())
        break
      case 'event': {
        const x = S.events.find((v) => v.id === +k)
        pop(
          'Мероприятие',
          '<small>№ ' +
            esc(x.no) +
            ', ' +
            esc(x.kind) +
            ', ' +
            esc(x.source) +
            '</small><h3>' +
            esc(x.title) +
            '</h3>' +
            (x.period ? '<small>Срок по плану · ' + esc(x.period) + '</small>' : '') +
            '<b>' +
            (x.datesEdited ? 'Уточнённые даты · ' : x.period && !/^\d/.test(x.period) ? 'Расчётные даты · ' : '') +
            dates(x) +
            '</b>' +
            '<p>' +
            esc(x.desc) +
            '</p><div>Участники<p>' +
            esc(x.aud) +
            '</p></div><div>Ответственные<p>' +
            esc(x.org) +
            '</p></div>' +
            (projection()?.links[x.id]?illustrativeNote():'') +
            eventIds(x)
              .filter(company)
              .map((v) => coRow(company(v)))
              .join('') +
            (topEvent(x) && !projection() ? '<div>Особо рекомендуем, организатор в ТОП-10</div>' : '') +
            (S.user?.role === 'moderator' ? btn('edit:' + k, 'Изменить') : ''),
        )
        break
      }
      case 'co': {
        const c = company(k)
        const maxVals = names.map((_, i) => Math.max(0, ...ranked().map((z) => z.v[i])))
        const parts =
          c.parts ||
          c.v.map((n, i) => (maxVals[i] ? +((S.weights[i] * n) / maxVals[i]).toFixed(4) : 0))
        pop(
          'Место ' + c.pos + ', ' + c.score.toFixed(2) + ' балла',
          illustrativeNote()+'<h3>' +
            esc(c.name) +
            '</h3><p>ИНН ' +
            k +
            ', Действует, ' +
            esc(c.date) +
            '</p><div class="qb-rank-parts">' +
            names
              .map(
                (n, i) =>
                  '<div class="between"><span>' +
                  n +
                  '<br><small>' +
                  c.v[i] +
                  ' из ' +
                  maxVals[i] +
                  ', вес ' +
                  S.weights[i] +
                  '%</small></span><b>+' +
                  parts[i].toFixed(2) +
                  ' б.</b></div>',
              )
              .join('') +
            '<div class="between qb-rank-total"><span>Итого (сумма 7 вкладов)</span><b>' +
            c.score.toFixed(2) +
            ' б.</b></div></div>' +
            btn('formula', 'Формула рейтинга') +
            '<h3>Мероприятия</h3>' +
            (S.events
              .filter((x) => eventIds(x).includes(k))
              .map(eventRow)
              .join('') || '<p>Пока нет опубликованных событий.</p>'),
        )
        break
      }
      case 'formula':
        pop(
          'Расчёт рейтинга',
          illustrativeNote()+'<p>Каждый показатель делим на максимум среди действующих компаний и умножаем на вес. Если максимум равен нулю, вклад равен нулю. Складываем семь результатов. Пример: 2 события при максимуме 4 и весе 15% дают 15 × 2 / 4 = 7,50 балла.</p>' +
            names
              .map(
                (n, i) =>
                  '<div class="between">' +
                  n +
                  '<b>' +
                  S.weights[i] +
                  '%, максимум ' +
                  Math.max(0, ...ranked().map((c) => c.v[i])) +
                  '</b></div>',
              )
              .join('') +
            '<p>Учитываем опубликованные события по '+fmt(projection()?.day || S.day)+' включительно. Дни считаются включительно. За год берём пересечения с последними 12 месяцами, включая дни на границах. При равенстве выше компания с большим числом событий за год, затем с меньшим ИНН.</p>',
        )
        break
      case 'day': {
        const selected = calendarEvents().filter((v) => match(v) && v.start <= k && v.end >= k)
        pop(
          fmt(k),
          selected.length
            ? '<small>Найдено событий · ' + selected.length + '</small>' + selected.map(eventRow).join('')
            : '<p>Нет мероприятий.</p>',
        )
        break
      }
      case 'list':
      case 'month':
        grid = a === 'month'
        await QubitMotion.swap(() => show())
        break
      case 'nearest':
        month = null
        await QubitMotion.swap(events)
        const nearest = $('.day.active') || $('[data-a="nearest"]')
        nearest.focus({preventScroll:true})
        nearest.scrollIntoView({block:'center',behavior:QubitMotion.enabled()?'smooth':'instant'})
        break
      case 'next':
      case 'prev': {
        let d = new Date(month + '-01')
        d.setUTCMonth(d.getUTCMonth() + (a === 'next' ? 1 : -1))
        month = d.toISOString().slice(0, 7)
        await QubitMotion.swap(events)
        break
      }
      case 'reset':
        form = {}
        month = null
        await QubitMotion.swap(() => show())
        break
      case 'new':
        edit()
        break
      case 'edit':
        edit([...S.events, ...S.queue].find((v) => v.id === +k))
        break
      case 'reject':
        pop(
          'Отклонить заявку',
          '<form class="stack" id="reject"><input type="hidden" name="id" value="' +
            k +
            '">' +
            field('reason', 'Причина', '', 'text', 'required') +
            submit('Отклонить','close') +
            '</form>',
        )
        break
      case 'template':
        template()
        break
      case 'import':
        target.disabled = true
        try {
          await update('import', { text: fileText }, 'Отправлено на модерацию')
        } finally {
          target.disabled = false
        }
        break
      case 'contribution': career.workForm(); break
      case 'more': ask('Покажи остальные'); break
      case 'suggest':
        ask(target.textContent)
        break
    }
  } catch (err) {
    error(err)
  }
})
// Every pane owns its route snapshots. Only opaque positions go into browser history.
const trail = (() => {
  let visits=[], index=-1, session, restoring=false
  const marker=()=>({qubit:session,step:index})
  const previous=()=>visits[index-1]
  function clear(){
    visits=[]
    index=-1
    session=crypto.randomUUID()
  }
  function capture(){
    const visit=visits[index]
    if(!visit||!$('#body'))return
    visit.scroll=sectionScroller().scrollTop
    visit.settings=preferences.draft()
    if(visit.settings)visit.settingsScroll=modal.scrollTop
    visit.resume=!!$('.cv-editor')
    visit.document=tab==='home'?studio.current():undefined
    if(tab==='jobs'||tab==='internships')visit.filters=career.filters()
    if(tab==='events'||tab==='companies')visit.catalog={form,grid,month,query,learningView,showProjection}
    if(tab==='practice')visit.practice=career.path.snapshot()
  }
  function enter(next,reset){
    if(restoring)return
    if(reset)clear()
    if(index<0){
      visits.push({page:Desk.child?next:'home'})
      index=0
      if(!Desk.child){
        history.scrollRestoration='manual'
        history.replaceState(marker(),'')
      }
    }else if(visits[index].page!==next)capture()
    if(visits[index].page===next)return
    index++
    visits.splice(index,visits.length,{page:next})
    if(!Desk.child)history.pushState(marker(),'')
  }
  function render(visit){
    restoring=true
    try{
      if(visit.filters)career.restoreFilters(visit.filters)
      if(visit.catalog)({form,grid,month,query,showProjection}=visit.catalog)
      show(visit.page)
      if(visit.catalog?.learningView&&S.learning){
        learningView=true
        show()
      }
      if(visit.resume)Resume.open(Portfolio.selected())
      if(visit.practice)career.path.restore(visit.practice)
      if(visit.document)studio.restore(visit.document)
      sectionScroller().scrollTop=visit.scroll||0
      if(visit.settings){
        preferences.open(visit.settings)
        modal.scrollTop=visit.settingsScroll
      }
    }finally{restoring=false}
  }
  function restore(step){
    navigationId++
    return QubitMotion.swap(()=>{
      if(!visits[step])return
      capture()
      index=step
      render(visits[index])
    })
  }
  // When the primary pane closes, keep the promoted pane's source and scroll position.
  function transfer(){
    capture()
    return structuredClone(visits.slice(Math.max(0,index-1),index+1))
  }
  function adopt(entries){
    visits.splice(index,visits.length,...entries)
    if(entries.length>1){
      index++
      history.pushState(marker(),'')
    }
    render(visits[index])
  }
  const hasReturn=()=>tab==='responses'||(previous()?.page==='responses'&&tab!=='home')
  function placeBack(){
    const source=previous()
    if(!hasReturn())return
    const main=$('#body main')
    if(!main)return
    const names={jobs:'К вакансиям',internships:'К стажировкам',portfolio:'В портфолио',
      practice:'К практике',events:'К мероприятиям',companies:'К компаниям',home:'К Кубиту',
      responses:'К откликам',work:'В кабинет'}
    const label=source?.settings?'К настройкам':source?.resume?'К резюме':source?.document?'К документу':
      names[source?.page]||(Desk.child?'Закрыть окно':'К Кубиту')
    main.insertAdjacentHTML('afterbegin',btn('sectionBack',label,'section-back','back'))
  }
  function back(){
    if(!previous())return Desk.child?Desk.closeSection():QubitMotion.swap(()=>show('home'))
    if(Desk.child)return restore(index-1)
    if(history.state?.qubit===session&&history.state.step===index)return history.back()
    return restore(index-1)
  }
  function pop(event){
    if(!$('header')||app.inert)return
    const state=event.state
    if(state?.qubit!==session||!visits[state.step])return
    if(state.step<index&&closeLayer()){
      history.pushState(marker(),'')
      return
    }
    return restore(state.step)
  }
  function previousView(){
    if (modal.open) return QubitMotion.dismiss(modal)
    if ($('.cv-editor')) return $('.cv-editor [data-pf=back]').click()
    const source=previous()?.page
    if (!source || (!Desk.child && (source==='home'||Desk.inPane(source)))) {
      return notice('В этом окне нет предыдущей страницы.')
    }
    return restore(index-1)
  }
  return {enter,clear,previousView,placeBack,back,pop,transfer,adopt,hasReturn,source:()=>previous()?.page}
})()
function closeLayer(){
  if(modal.open)QubitMotion.dismiss(modal)
  else if($('#studio')&&tab==='home')QubitMotion.swap(studio.close)
  else if($('.cv-editor'))$('.cv-editor [data-pf=back]').click()
  else if(Desk.active()&&Desk.back())return true
  else return false
  return true
}
function goBack(){
  if(!app.inert&&!closeLayer())trail.back()
}
addEventListener('popstate',trail.pop)
window.Capacitor?.Plugins.App?.addListener('backButton',()=>{if(tab==='home'&&!modal.open&&!$('#studio'))window.Capacitor.Plugins.App.minimizeApp();else goBack()})
addEventListener('DOMContentLoaded',()=>{
  if(Desk.child)return Desk.boot()
  if(!QubitBuild.native&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
  load().then(() => (S.user ? show(preferences.read().start) : gate())).catch(error)
})
addEventListener('offline',()=>notice('Нет сети. Доступны локальные данные.'))
addEventListener('online',()=>notice('Сеть восстановлена. Откройте раздел для обновления.'))
