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
const submit = (text, icon='check') =>
  '<button type="submit" class="dark">' + QubitIcons.leading(icon) + '<span>' + esc(text) + '</span></button>'
const field = (key, label, value = '', type = 'text', extra = '') => {
  const input = '<label>' + label + '<input name="' + key + '" type="' + type +
    '" value="' + esc(value) + '" ' + extra + '></label>'
  if (type !== 'date' || !HTMLElement.prototype.showPopover) return input
  return '<div class="date-field">' + input +
    '<button type="button" class="bare calendar-open" aria-label="Выбрать дату · ' + label +
    '" aria-haspopup="dialog" aria-expanded="false">' +
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">' +
    '<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7.5 3v4m9-4v4M3 10h18"/></svg></button></div>'
}
const fmt = (d) => d.split('-').reverse().join('.'),
  dates = (e) => fmt(e.start) + (e.end === e.start ? '' : ' – ' + fmt(e.end))
const roles = { student:'Студент', admin: 'Администратор', moderator: 'Модератор', partner: 'Партнёр' }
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
  sub = 'users',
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
async function call(path,b={},signal){
  let r,v
  try{
    if(QubitBuild.snapshot&&!QubitBuild.api)throw Error('offline')
    r=await fetch((QubitBuild.api||'.')+'/api/'+path,{
      method:'POST',credentials:QubitBuild.api?'omit':'same-origin',redirect:'error',
      signal:signal||AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json',...(nativeSession?{Authorization:'Bearer '+nativeSession}:{})},
      body:JSON.stringify(path.startsWith('v1/')?b:{demo:S?.demo,...b})
    })
    if(!r.headers.get('Content-Type')?.includes('application/json'))throw Error('offline')
    v=await r.json()
  }catch{
    if(path==='state'){
      const cached=QubitBuild.snapshot&&!QubitBuild.api ? QubitBuild.snapshot : JSON.parse(localStorage.getItem(cacheKey)||'null')||QubitBuild.snapshot
      if(cached)return structuredClone(cached)
    }
    throw Error('Нет соединения с сервером Qubit. Доступен гостевой режим.')
  }
  if(!r.ok)throw Object.assign(Error(v.error||'Ошибка запроса'),{status:r.status})
  if(QubitBuild.api&&r.headers.has('X-Qubit-Session'))nativeSession=r.headers.get('X-Qubit-Session')
  if(path==='logout')nativeSession=''
  if(path==='state'&&!v.demo){
    const {events,companies,jobs,day,weights,projection,learning}=v
    try{localStorage.setItem(cacheKey,JSON.stringify({events,companies,jobs,day,weights,projection,learning,demo:false,cached:day}))}catch{}
  }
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
      sub='users'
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
    '"><h1>' +
    (reg ? 'Регистрация' : 'Вход') +
    '</h1>' +
    (reg
      ? '<p>Оставьте логин. Администратор создаст аккаунт и передаст вам данные для входа.</p>'
      : '') +
    '<input aria-label="Логин" name="login" autocomplete="username" required placeholder="Логин или почта">' +
    (reg
      ? ''
      : '<input aria-label="Пароль" type="password" autocomplete="current-password" name="password" placeholder="Пароль" required>') +
    '<div class="err" role="alert"></div>' +
    submit(reg ? 'Отправить заявку' : 'Войти', reg ? 'send' : 'login') +
    btn(reg ? 'login' : 'register', reg ? 'Уже есть аккаунт? Войти' : 'Регистрация', 'bare', null) +
    btn('guest', 'Попробовать без входа', 'bare') +
    '</form></div>'
  entry.mount()
  QubitMotion.appear($('.login'))
  if (S.cached) {
    $('.login h1').textContent = 'Qubit'
    $('.login').querySelectorAll('input,button:not([data-a=guest])').forEach(el => el.remove())
    $('.login [data-a=guest]').className = 'dark'
    $('.login [data-a=guest]').textContent = 'Начать'
  }
}
const welcome = entry.play
function show(next = tab) {
  if(next!=='home'){ChatInputs.cancel();studio.close()}
  modal.close()
  navigationId++
  agentId++
  stopTurn()
  const changed = tab !== next
  if(changed||!S.learning)learningView=false
  tab = next
  const identity = JSON.stringify([S.user?.login, S.user?.role, S.demo, !!S.cached, ['verified','configured'].includes(S.ai)])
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
  $('.hero').hidden = tab !== 'home'
  if (tab==='home') {
    const action=$('#practiceShortcut')
    const resume=!!career.read().plan
    const label=resume?'Продолжить практику':'Начать практику'
    action.setAttribute('aria-label',label)
    action.innerHTML=QubitIcons.leading('practice')+buttonLabel(label,resume?'Продолжить':'')
  }
  const face = $('.hero qubit-agent')
  if (face.getAttribute('state') === 'thinking') face.setAttribute('state', 'listening')
  face.toggleAttribute('inactive',tab!=='home')
  $('#body').replaceChildren()
  if (career.tabs.includes(tab)) career.render(tab)
  else if (tab !== 'home') ({ events, companies, work })[tab]()
  if(changed && !$('div.flight') && !history.state?.qubit && tab!=='home')history.pushState({qubit:true},'')
  if (changed) {
    QubitMotion.appear(tab === 'home' ? $('.hero') : $('#body'), 9)
    scrollTo(0, 0)
  }
}
const sections = {
  jobs: 'Вакансии',
  internships: 'Стажировки',
  portfolio: 'Портфолио',
  practice: 'Практика',
  events: 'События',
  companies: 'Компании',
}
function sectionButton(key) {
  const shortName=sections[key]
  return '<button type="button" data-a="'+key+'" title="'+labels[key]+'" aria-label="'+labels[key]+'">'+
    QubitIcons.svg(key,22)+
    '<span data-short="'+shortName+'">'+labels[key]+'</span></button>'
}
function mountShell() {
  studio.close()
  ChatInputs.cancel()
  studio.detach()
  studio.mount()
  app.innerHTML =
    (S.demo ? '<div class="flag">Учебный режим. Связи компаний с событиями вымышлены.</div>' : '') +
    '<header><button class="logo" title="На главную" aria-label="Кубит, на главную" data-a="home"><qubit-agent state="listening" aria-hidden="true"></qubit-agent></button><nav aria-label="Разделы">' +
    Object.keys(sections).map(sectionButton).join('') +
    '</nav><div class="actions">' +
    '<button type="button" class="gear theme-toggle" data-a="theme" aria-label="Тёмная тема" aria-pressed="false">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    '<path class="moon" d="M20.7 14.2A9 9 0 0 1 9.8 3.3a8.9 8.9 0 1 0 10.9 10.9Z"/>' +
    '<g class="sun"><circle cx="12" cy="12" r="4.25"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42"/></g></svg></button>' +
    '<button type="button" class="gear" data-a="settings" title="Настройки" aria-label="Настройки"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M9.6 3.2 10.1 2h3.8l.5 1.2.4 1.3 1.8 1 2.5-.5 1.9 3.3-1.7 2v3.4l1.7 2-1.9 3.3-2.5-.5-1.8 1-.9 2.5h-3.8l-.9-2.5-1.8-1-2.5.5L3 15.7l1.7-2v-3.4L3 8.3 4.9 5l2.5.5 1.8-1Z"/><circle cx="12" cy="12" r="3.5"/></svg></button>' +
    (S.user
      ? (S.user.role==='student' ? btn('portfolio','Мои работы') : btn('work', roles[S.user.role])) + btn('exit', 'Выйти', 'bare')
      : S.cached ? '' : btn('login', 'Войти')) +
    '</div></header><div id="body"></div>'
  home()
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
  QubitIcons.svg('external',17,'row-arrow')+'</button>'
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
const solAvailable=()=>!S.cached && ['configured','verified'].includes(S.ai)
function home() {
  QubitChat.mount(S)
  const sol=solAvailable()
  const prompt=sol?'Спросить Sol':'Поиск по каталогу'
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
    '</svg><button class="logo companion" data-a="focusChat" aria-label="'+prompt+'"><qubit-agent state="listening"></qubit-agent></button><h1>С чего начнём?</h1>' +
    '<div id="answer" role="log" aria-label="'+(sol?'История диалога':'Результаты поиска')+'"></div>' +
    '<div class="composer">'+studio.launcher()+'<form id="ask" class="ask"><textarea rows="1" name="q" maxlength="500" aria-label="'+prompt+'" placeholder="'+prompt+'" required></textarea>' +
    (sol?ChatInputs.mic():'')+
    '<button type="submit" aria-label="'+prompt+'" class="dark">'+
    (sol?'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.7 3.6 18 20.1c-.3 1.2-1 1.4-2 .8l-5.7-4.2-2.7 2.6.4-4.6L18.3 5.8c.5-.5-.1-.7-.7-.3L5.1 13.4 1.3 12c-1.2-.4-1.2-1.1.1-1.6l18.7-7.3c.9-.4 1.8-.2 1.6.5Z"/></svg>':
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>')+'</button></form></div>' +
    '<div class="sol">'+(sol?QubitChat.launcher():'')+preferences.filterButton()+
    (sol?'<span class="sol-name">Sol<span class="sol-provider"> · Codex CLI</span></span><button class="bare" data-a="solInfo">Что получит OpenAI?</button>':btn('resetDialog','Сбросить поиск','bare'))+'</div>'+
    '<div class="line start-actions"><button type="button" class="dark" data-a="practice" id="practiceShortcut"></button>' +
    btn('suggest', S.jobs.some(j=>j.section==='internships')?'Найти стажировку':'Найти вакансии','','search') +
    btn('suggest', 'События для студентов', '', 'events') +
    '</div></section>')
  if(sol)renderDialog()
}
function renderDialog(){
  memory=solAvailable()?QubitChat.context():{}
  QubitChat.label()
  const log=$('#answer')
  log.replaceChildren()
  $('.hero').classList.toggle('chatting',QubitChat.history().length>0)
  for(const entry of QubitChat.history()){
    const item=document.createElement('article')
    item.className='turn'
    const cards=Array.isArray(entry.cards)?entry.cards.filter(c=>typeof c?.id==='string'&&/^[\w-]{1,90}$/.test(c.id)):[]
    item.innerHTML='<p class="question">'+esc(entry.question)+'</p><small>Sol</small>'+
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
  if(!background){
    studio.close()
    if(tab!=='home')show('home')
    else if(modal.open)QubitMotion.dismiss(modal)
  }
  studio.detach()
  clearQuestion()
  QubitMotion.layout('.hero .companion, .hero .ask, .hero .sol',renderDialog)
  $('.hero qubit-agent').setAttribute('state','listening')
}
function resetDialog(){
  if(solAvailable())return QubitChat.create()
  memory={}
  $('#answer').replaceChildren()
  $('.hero').classList.remove('chatting')
  clearQuestion()
  $('.hero qubit-agent').setAttribute('state','listening')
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
function pop(title, html) {
  ChatInputs.stopRecording()
  const previous = QubitMotion.beforeOpen(modal)
  modal.innerHTML =
    '<div class="stack"><div class="dialog-head"><h2 id="dialog-title">' +
    esc(title) +
    '</h2><button type="button" class="dialog-close" data-a="close" aria-label="Закрыть">' +
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>' +
    '</button></div>' +
    html +
    '<div class="err" role="alert"></div></div>'
  if (!modal.open) modal.showModal()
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
  if (role === 'admin') {
    html =
      '<div class="line">' +
      Object.entries({
        users: 'Пользователи',
        registry: 'Реестр',
        rating: 'Рейтинг',
        log: 'История',
      })
        .map(([k, t]) => btn('sub:' + k, t, sub === k ? 'dark' : ''))
        .join('') +
      '</div>'
    if (sub === 'users')
      html +=
        '<div class="split"><div class="stack box"><h2>Учётные записи</h2>' +
        S.users
          .map(
            (u) =>
              '<div class="between">' + esc(u.login) + '<small>' + roles[u.role] + '</small></div>',
          )
          .join('') +
        '<h3>Заявки на регистрацию</h3>' +
        (S.requests
          .map(
            (v, i) =>
              '<div class="between">' +
              btn('request:' + i, v + ' / оформить') +
              '<button type="button" class="bare" data-drop-request="' +
              esc(v) +
              '">Снять</button></div>',
          )
          .join('') || '<p>Новых заявок нет</p>') +
        '</div><form class="stack box" id="create"><h2>Новый пользователь</h2>' +
        field('login', 'Логин', '', 'text', 'required') +
        field('password', S.hosted?'Пароль от 12 символов':'Пароль от 8 символов', '', 'password', S.hosted?'required minlength="12"':'required minlength="8"') +
        '<label>Роль<select name="role"><option value="partner">Партнёр</option><option value="moderator">Модератор</option><option value="admin">Администратор</option><option value="student">Студент</option></select></label>' +
        submit('Создать аккаунт','plus') +
        '</form></div>'
    if (sub === 'registry')
      html +=
        '<div class="box stack"><h2>Федеральный реестр</h2><p>Всего строк в файле ' +
        S.reg.total +
        '<br>Действуют с префиксом 55 · ' +
        (S.reg.active55 ?? S.companies.length + S.reg.bad) +
        '<br>Уникальных корректных ИНН · ' +
        S.companies.length +
        '<br>Повторов ИНН · ' +
        (S.reg.duplicates ?? 0) +
        '<br>Исключено при проверке · ' +
        S.reg.bad +
        '<br>Обновлено ' +
        new Date(S.reg.time).toLocaleString('ru') +
        '</p>' +
        (S.reg.excluded?.length
          ? '<div class="qb-rank-excluded"><h3>Исключённые записи (без автоисправления)</h3>' +
            S.reg.excluded
              .map(
                (x) =>
                  '<p><b>' +
                  esc(x.inn || '—') +
                  '</b> · ' +
                  esc(x.name || 'Без названия') +
                  '<br><small>' +
                  esc(x.reason) +
                  '</small></p>',
              )
              .join('') +
            '</div>'
          : '') +
        '<p>Сервер проверяет файл реестра каждые 30 секунд. При ошибке остаётся последняя корректная выборка.</p>' +
        (S.warning ? '<div class="qb-rank-warn" role="alert">' + esc(S.warning) + '</div>' : '') +
        btn('refresh', 'Проверить сейчас', 'dark') +
        '</div>' + (S.hosted ? '' : '<div class="box stack"><h2>Учебная демонстрация</h2><p>Показывает вымышленные события на базе реестра. Данные событий и веса независимы. Переключение действует для всех пользователей.</p>' +
        btn('mode', S.demo ? 'Вернуться к исходному плану' : 'Включить учебный режим') +
        '</div>')
    if (sub === 'rating')
      html +=
        '<form id="weights" class="stack box"><h2>Веса показателей</h2>' +
        names
          .map(
            (n, i) =>
              '<label>' +
              n +
              ', <b>' +
              S.weights[i] +
              '%</b><input type="range" min="0" max="100" step="1" value="' +
              S.weights[i] +
              '"></label>',
          )
          .join('') +
        '<div class="between"><b id="sum">Сумма 100%</b><div class="line">' +
        '<button type="button" id="reset-weights">Исходные (15/25/10/15/15/10/10)</button>' +
        submit('Сохранить и пересчитать') +
        '</div></div><div id="weight-preview" class="qb-rank-preview"></div></form>'
    if (sub === 'log') html += S.log.map((x) => '<p>' + esc(x) + '</p>').join('')
  } else if (role === 'partner') {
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
  if ($('#weights')) {
    const defaultWeights = [15, 25, 10, 15, 15, 10, 10]
    const renderPreview = () => {
      const inputs = Array.from(document.querySelectorAll('#weights [type=range]'))
      const vals = inputs.map((x) => {
        x.previousElementSibling.textContent = x.value + '%'
        return +x.value
      })
      const sum = vals.reduce((a, b) => a + b, 0)
      const sumEl = $('#sum')
      sumEl.textContent = 'Сумма ' + sum + '%'
      sumEl.className = sum === 100 ? '' : 'qb-rank-bad'
      const box = $('#weight-preview')
      if (!box) return
      if (sum !== 100) {
        box.innerHTML = '<small>Для сохранения сумма семи весов должна быть равна 100%.</small>'
        return
      }
      const maxReal = vals.map((_, i) => Math.max(0, ...S.companies.map((c) => c.v[i])))
      const sim = S.companies
        .map((c) => ({
          ...c,
          nextScore: +c.v
            .reduce((s, n, i) => s + (maxReal[i] ? (vals[i] * n) / maxReal[i] : 0), 0)
            .toFixed(4),
        }))
        .sort((a, b) => b.nextScore - a.nextScore || b.v[1] - a.v[1] || a.inn.localeCompare(b.inn))
        .map((c, i) => ({ ...c, nextPos: i + 1 }))
      box.innerHTML =
        '<h3>Сравнение ТОП-10 до сохранения</h3><div class="scroll"><table><thead><tr><th>Место</th><th>Компания</th><th>Было</th><th>Станет</th></tr></thead><tbody>' +
        sim
          .slice(0, 10)
          .map(
            (c) =>
              '<tr><td>' +
              c.pos +
              ' → <b>' +
              c.nextPos +
              '</b></td><td>' +
              esc(short(c)) +
              '</td><td>' +
              c.score.toFixed(2) +
              '</td><td><b>' +
              c.nextScore.toFixed(2) +
              '</b></td></tr>',
          )
          .join('') +
        '</tbody></table></div>'
    }
    $('#weights').oninput = renderPreview
    $('#reset-weights').onclick = () => {
      document.querySelectorAll('#weights [type=range]').forEach((x, i) => {
        x.value = String(defaultWeights[i])
      })
      renderPreview()
    }
    renderPreview()
  }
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
  if (role === 'admin' && sub === 'users')
    document.querySelectorAll('[data-drop-request]').forEach((el) => {
      el.onclick = async () => {
        const targetLogin = el.dataset.dropRequest
        if (!await confirmAction('Снять заявку?', 'Заявка «' + targetLogin + '» будет снята. Существующие аккаунты сохранятся.', 'Снять заявку'))
          return
        try {
          await update('drop-request', { login: targetLogin }, 'Заявка снята')
        } catch (err) {
          error(err)
        }
      }
    })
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
const destinations = [
  [/ваканс/, 'jobs'], [/стажиров/, 'internships'], [/портфоли/, 'portfolio'],
  [/практик/, 'practice'], [/отклик/, 'responses'], [/календар|мероприят|событи/, 'events'],
  [/рейтинг|компани/, 'companies'],
]
let memory={}, pendingTurn
const labels={jobs:'Вакансии',internships:'Стажировки',portfolio:'Портфолио',practice:'Практика',responses:'Мои отклики',events:'Мероприятия',companies:'Компании',formula:'Разобрать формулу',more:'Показать ещё',contribution:'Описать личный вклад',settings:'Настройки'}
function stopTurn(){
  if(!pendingTurn)return
  const {requestId,controller}=pendingTurn
  const thinking=$('#answer .thinking')
  if(thinking){thinking.textContent='Запрос отменён.';thinking.className=''}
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
  if(/начать заново|начнем заново/.test(t)){resetDialog();return}
  if (/^(составь|построй|подбери|создай|собери).*(план практики|практику|план обучения|маршрут)/.test(t) ||
      /^(хочу (научиться|освоить|изучить|потренироваться)|научи меня|дай задание по)/.test(t)) {
    clearQuestion()
    await QubitMotion.swap(()=>career.path.fromGoal(q))
    return
  }
  const id=++agentId, log=$('#answer'), face=$('.hero qubit-agent')
  const sol=solAvailable()
  const turn=document.createElement('article')
  turn.className='turn'
  const attachment=retry||studio.take()
  const question='<p class="question">'+(attachment?'<small>'+(attachment.image?'Снимок':'Фрагмент текста')+'</small>':'')+esc(q)+'</p>'
  QubitMotion.layout('.hero .companion, .hero .ask, .hero .sol', () => {
    if(!sol)log.replaceChildren()
    log.append(turn)
    $('.hero').classList.add('chatting')
    clearQuestion()
  })
  const requestId=crypto.randomUUID()
  if(preferences.command(t)){
    turn.remove()
    if(!log.childElementCount)$('.hero').classList.remove('chatting')
    face.setAttribute('state','listening')
    return
  }
  const route=/^(пожалуйста,? )?(открой|перейди|переведи|покажи раздел|переключи)/.test(t)&&destinations.find(([rx])=>rx.test(t))
  if(route){
    turn.remove()
    if(!log.childElementCount)$('.hero').classList.remove('chatting')
    if(route[1]==='events')grid=t.includes('календар')
    face.setAttribute('state','listening')
    await QubitMotion.swap(() => { if (id===agentId) openSection(route[1]) })
    return
  }
  $('#ask textarea').focus({preventScroll:true})
  const prefs=preferences.read()
  if(!sol){
    const results=QubitSearch.find(q,memory,{...S,jobs:career.all(),companies:ranked(),prefs})
    turn.innerHTML='<small>Поиск по каталогу · '+esc(q)+'</small>'+renderResult(results)
    face.setAttribute('state',results.emotion)
    log.scrollTop=0
    return
  }
  const controller=new AbortController()
  pendingTurn={controller,requestId}
  face.setAttribute('state','thinking')
  turn.innerHTML=question+'<p class="thinking">Sol подбирает ответ…</p>'
  log.scrollTop=turn.offsetTop
  try{
    const r=await call('v1/assistant/turn',{conversationId:QubitChat.id(),requestId,message:q,...attachment,context:QubitChat.context(),recent:QubitChat.recent(),
      screen:'home',locale:'ru-RU',preferences:{skill:prefs.skill,hours:prefs.hours,region:prefs.region,short:prefs.short},allowAI:true},
      AbortSignal.any([controller.signal,AbortSignal.timeout(50000)]))
    if(id!==agentId||!turn.isConnected)return
    if(r.requestId!==requestId)throw Error('requestId')
    if(r.mode!=='ai'||!r.text?.trim())throw Error('Sol')
    memory=QubitSearch.context(r.context)
    turn.innerHTML=question+'<small>Sol</small>'+renderResult(r)
    const answer=turn.querySelector('small + p')
    answer.className='note'
    await studio.reply(turn,requestId,r.tool)
    if(id!==agentId||!turn.isConnected)return
    QubitMotion.appear(answer,3)
    QubitChat.save(memory,q,r,requestId,prefs)
    face.setAttribute('state',r.emotion)
    log.scrollTop=turn.offsetTop
  }catch(err){
    if(controller.signal.aborted||id!==agentId||!turn.isConnected)return
    turn.innerHTML=question+'<p role="status">'+solError(err)+'</p>'+btn('retrySol','Повторить')
    turn.querySelector('[data-a=retrySol]').onclick=()=>{turn.remove();ask(q,attachment)}
    face.setAttribute('state','unsure')
  }finally{
    if(pendingTurn?.requestId===requestId)pendingTurn=null
  }
}
function solError(err){
  if(err.status===429)return 'Много вопросов к Sol. Повторите через минуту.'
  if(err.status===403)return 'Сеанс завершён. Обновите страницу и повторите вопрос.'
  if(err.status===400)return 'Запрос отклонён. Проверьте текст и не указывайте пароли.'
  return 'Sol не ответил. Повторите запрос позже.'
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
        if ($('.login [data-a=guest]:disabled')) break
        await call('login', b)
        await load()
        await welcome()
        break
      case 'register':
        await call('register', b)
        await QubitMotion.swap(() => gate())
        notice('Заявка передана администратору')
        break
      case 'ask':
        if (b.q.trim() || studio.attached())
          ask(b.q.trim() || 'Определи, что это за материал. Распознай его содержание и кратко выдели главное.')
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
      case 'weights':
        await update(
          'weights',
          { values: Array.from(f.querySelectorAll('input'), (x) => +x.value) },
          'Рейтинг пересчитан',
        )
        break
      case 'create':
        await update('create', b, 'Аккаунт создан')
        break
    }
  } catch (err) {
    error(err)
    if (f.getAttribute('id') === 'login') f.elements.password.focus()
  } finally {
    if (button) button.disabled = false
  }
})
document.addEventListener('click', async (e) => {
  const target = e.target.closest('[data-a]')
  if (!target || target.disabled) return
  const [a, k] = target.dataset.a.split(':')
  try {
    switch (a) {
      case 'theme': await preferences.toggleTheme(target);break
      case 'settings': preferences.open();break
      case 'solInfo':
        pop('Спросить Sol','<p>При отправке OpenAI получит снимок, текст документа или выбранный фрагмент. Аудио распознаётся на устройстве. Проверьте расшифровку перед отправкой. Исходные файлы и запись остаются в браузере. OpenAI получит текущий вопрос, фильтры, найденные карточки и до трёх предыдущих вопросов с ответами Sol. Не указывайте пароли и личные данные.</p><p>Чаты сохраняются в этом браузере. В ответах учитывается только выбранный чат. Через 30 минут бездействия Кубит перестаёт получать предыдущие сообщения. История остаётся в разделе «Чаты».</p>')
        break
      case 'resetUI': preferences.reset();break
      case 'jobFilters': preferences.openFilters();break
      case 'undoUI': preferences.restore();break
      case 'memory':preferences.personal();break
      case 'chats':QubitChat.manager();break
      case 'newChat':QubitChat.create();break
      case 'chatopen':case 'chatrename':case 'chatdelete':await QubitChat.action(a,k);break
      case 'resetDialog':resetDialog();modal.close();show('home');notice('Поиск сброшен');break
      case 'forget':preferences.forget();break
      case 'cloud':case 'pushWorks':case 'pushUI':case 'pullUI':case 'deleteCloud':await preferences.cloud(a);break
      case 'focusChat':
        $('#ask textarea').focus()
        if (!preferences.read().pause && QubitMotion.enabled() && !target.getAnimations().length)
          target.animate([{ transform: 'scale(1)' }, { transform: 'scale(.95)' }, { transform: 'scale(1)' }],
            { duration: 260, easing: 'ease-out' })
        break
      case 'home':
        studio.close()
        navigationId++
        if (tab !== 'home') await QubitMotion.swap(() => show('home'))
        $('#ask textarea').focus({ preventScroll: true })
        if (!preferences.read().pause && QubitMotion.enabled()) {
          const image = $('header .logo qubit-agent')
          if (image.getAnimations().length) break
          image.setAttribute('state','happy')
          image.animate(
            ['none', 'rotate(-3deg) scale(1.015)', 'rotate(2deg)', 'rotate(-0.7deg)', 'none']
              .map(transform => ({ transform, easing: 'ease-in-out' })),
            720,
          )
        }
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
        notice('')
        const request = ++navigationId
        await load(request)
        if (request === navigationId) await QubitMotion.swap(() => {
          if (request === navigationId) openSection(a)
        })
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
      case 'sub':
        notice('')
        sub = k
        await QubitMotion.swap(() => show())
        break
      case 'request':
        $('#create [name=login]').value = S.requests[k]
        $('#create [name=password]').focus()
        break
      case 'mode':
        await update('mode', {}, 'Режим изменён')
        break
      case 'refresh':
        S = await call('refresh')
        show()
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
function goBack(){
 if(app.inert)return
 if(modal.open)QubitMotion.dismiss(modal)
 else if($('#studio'))studio.close()
 else if($('header')&&tab!=='home')show('home')
}
addEventListener('popstate',goBack)
window.Capacitor?.Plugins.App?.addListener('backButton',()=>{if(tab==='home'&&!modal.open&&!$('#studio'))window.Capacitor.Plugins.App.minimizeApp();else goBack()})
addEventListener('DOMContentLoaded',()=>load()
  .then(() => (S.user ? show(preferences.read().start) : gate()))
  .catch(error))

if(!QubitBuild.native&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
addEventListener('offline',()=>notice('Нет сети. Доступны локальные данные.'))
addEventListener('online',()=>notice('Сеть восстановлена. Откройте раздел для обновления.'))
