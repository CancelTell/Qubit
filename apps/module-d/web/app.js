const $ = (q) => document.querySelector(q),
  app = $('#app'),
  modal = $('dialog')
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const btn = (a, t, c = '') =>
  '<button type="button" class="' + c + '" data-a="' + a + '">' + esc(t) + '</button>'
const submit = (t) => '<button class="dark">' + t + '</button>'
const field = (key, label, value = '', type = 'text', extra = '') =>
  '<label>' +
  label +
  '<input name="' +
  key +
  '" type="' +
  type +
  '" value="' +
  esc(value) +
  '" ' +
  extra +
  '></label>'
const fmt = (d) => d.split('-').reverse().join('.'),
  dates = (e) => fmt(e.start) + (e.end === e.start ? '' : ' – ' + fmt(e.end))
const roles = { admin: 'Администратор', moderator: 'Модератор', partner: 'Партнёр' }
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
  $('#toast').textContent = t
  timer = setTimeout(() => ($('#toast').textContent = ''), 4000)
}
async function call(path, b = {}) {
  const r = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ demo: S?.demo, ...b }),
  })
  const v = await r.json()
  if (!r.ok) throw Error(v.error)
  return v
}
async function load(request) {
  const snapshot = await call('state')
  if (request !== undefined && request !== navigationId) return
  S = snapshot
  if (S.demo) for (const event of S.events) event.title = event.title.replaceAll(' · ', ', ')
  S.events.sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id)
}
const company = (id) => S.companies.find((c) => c.inn === id)
const topEvent = (e) => e.ids.some((id) => company(id)?.pos <= 10)
function gate(reg = false) {
  navigationId++
  agentId++
  QubitAssistant.cancel()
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
    submit(reg ? 'Отправить заявку' : 'Войти') +
    btn(reg ? 'login' : 'register', reg ? 'Уже есть аккаунт? Войти' : 'Регистрация', 'bare') +
    btn('guest', 'Продолжить без входа', 'bare') +
    '</form></div>'
  entry.mount()
}
const welcome = entry.play
function show(next = tab) {
  modal.close()
  navigationId++
  agentId++
  QubitAssistant.cancel()
  const changed = tab !== next
  tab = next
  const identity = JSON.stringify([S.user?.login, S.user?.role, S.demo])
  if (!$('header') || app.dataset.identity !== identity) {
    app.dataset.identity = identity
    mountShell()
  }
  for (const button of $('header').querySelectorAll('[data-a]')) {
    if (button.dataset.a !== 'home') button.classList.toggle('dark', button.dataset.a === tab)
    if (button.dataset.a === tab) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
  $('.hero').hidden = tab !== 'home'
  const face = $('.hero qubit-agent')
  if (face.getAttribute('state') === 'thinking') face.setAttribute('state', 'listening')
  $('#body').replaceChildren()
  if (career.tabs.includes(tab)) career.render(tab)
  else if (tab !== 'home') ({ events, companies, work })[tab]()
  if (changed && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const panel = tab === 'home' ? $('.hero') : $('#body')
    panel.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }],
      { duration: 190, easing: 'cubic-bezier(.23,1,.32,1)' })
  }
  scrollTo(0, 0)
}
function mountShell() {
  app.innerHTML =
    (S.demo ? '<div class="flag">Учебный режим. Связи компаний с событиями вымышлены.</div>' : '') +
    '<header><button class="logo" title="На главную" data-a="home"><img src="' +
    entry.logo +
    '" alt="Кубит, на главную"></button><nav>' +
    btn('jobs', 'Вакансии') +
    btn('internships', 'Стажировки') +
    btn('portfolio', 'Портфолио') +
    btn('practice', 'Практика') +
    btn('events', 'Мероприятия') +
    btn('companies', 'Компании') +
    '</nav><div class="actions">' +
    (S.user
      ? btn('work', roles[S.user.role]) + btn('exit', 'Выйти', 'bare')
      : btn('login', 'Войти')) +
    '</div></header><div id="body"></div>'
  home()
}
const eventRow = (e) =>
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
  (topEvent(e) ? '<i class="tag">Особо рекомендуем</i>' : '') +
  '↗</button>'
const coRow = (c) =>
  '<button class="row" data-a="co:' +
  c.inn +
  '"><b class="num">' +
  String(c.pos).padStart(2, '0') +
  '</b><span>' +
  esc(short(c)) +
  '<small>' +
  c.v[0] +
  ' мероприятий</small></span>' +
  c.score.toFixed(1) +
  '</button>'
function home() {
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
    '</svg><button class="logo companion" data-a="focusChat" aria-label="Задать вопрос Кубиту"><qubit-agent state="listening"></qubit-agent></button><h1>С чего начнём?</h1>' +
    '<div id="answer" role="log" aria-label="История диалога"></div>' +
    '<form id="ask" class="ask"><input name="q" maxlength="500" aria-label="Запрос Кубиту" placeholder="Спроси Кубита" required>' +
    '<div class="between"><small>Омская область</small><button aria-label="Отправить" class="dark">↑</button></div></form>' +
    '<div class="line">' +
    btn('suggest', 'Найти стажировку') +
    btn('suggest', 'События для студентов') +
    btn('suggest', 'Как считают рейтинг?') +
    '</div></section>')
}
modal.addEventListener('close', () => {
  if (!modal.open) QubitAssistant.cancel()
})
function pop(title, html) {
  QubitAssistant.cancel()
  modal.innerHTML =
    '<div class="stack"><div class="between"><h2>' +
    esc(title) +
    '</h2>' +
    btn('close', 'Закрыть', 'bare') +
    '</div>' +
    html +
    '<div class="err" role="alert"></div></div>'
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
const low = (v) => String(v ?? '').toLowerCase().replaceAll('ё', 'е')
const has = (a, b) => low(a).includes(low(b || '').trim())
function match(e) {
  return (
    ['title', 'no', 'org', 'kind', 'aud', 'desc', 'period'].every((k) => has(e[k], form[k])) &&
    has([e.no, e.title, e.org, e.desc, e.aud, e.period, e.kind, e.ids, dates(e)], form.q) &&
    (!form.from || e.end >= form.from) &&
    (!form.to || e.start <= form.to) &&
    (!form.top || topEvent(e))
  )
}
function events() {
  const list = S.events.filter(match)
  const idx = list.findIndex((e) => e.start >= S.day)
  const lastEnd = list.reduce((last, e) => (e.end > last ? e.end : last), '')
  const nearestDay = list[idx]?.start || (lastEnd > S.day ? S.day : lastEnd)
  const i = (k, t, ty) => field(k, t, form[k], ty)
  $('#body').innerHTML =
    '<main class="stack qb-calendar"><div class="between"><h1>Мероприятия</h1><div class="line">' +
    btn('list', 'Список', grid ? '' : 'dark') +
    btn('month', 'Календарь', grid ? 'dark' : '') +
    '</div></div><form id="filter" class="stack"><div class="filters">' +
    i('q', 'Поиск по всем полям') +
    i('from', 'С даты', 'date') +
    i('to', 'По дату', 'date') +
    submit('Найти') +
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
    '<label>Рекомендации<select name="top"><option value="">Все</option><option value="1" ' +
    (form.top ? 'selected' : '') +
    '>Только ТОП-10</option></select></label></div></details><div class="between"><small>Найдено событий, ' +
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
        btn('prev', '←') +
        '<h2>' +
        d.toLocaleDateString('ru', { month: 'long', year: 'numeric', timeZone: 'UTC' }) +
        '</h2>' +
        btn('next', '→') +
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
    S.companies.length +
    ' действующих организаций, Омская область, ' +
    fmt(S.day) +
    '</p><input id="find" placeholder="Название компании или ИНН" aria-label="Найти компанию" value="' +
    esc(query) +
    '"><div id="ranking"></div></main>'
  const paint = () => {
    $('#ranking').innerHTML =
      '<div class="scroll"><table><thead><tr><th>Место</th><th>Компания</th><th>События</th><th>За год</th><th>Дни</th><th>Балл</th></tr></thead><tbody>' +
      S.companies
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
  if (!S.user) return show('home')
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
        (S.requests.map((v, i) => btn('request:' + i, v + ' / оформить')).join('') ||
          '<p>Новых заявок нет</p>') +
        '</div><form class="stack box" id="create"><h2>Новый пользователь</h2>' +
        field('login', 'Логин', '', 'text', 'required') +
        field('password', 'Пароль от 8 символов', '', 'password', 'required minlength="8"') +
        '<label>Роль<select name="role"><option value="partner">Партнёр</option><option value="moderator">Модератор</option><option value="admin">Администратор</option></select></label>' +
        submit('Создать аккаунт') +
        '</form></div>'
    if (sub === 'registry')
      html +=
        '<div class="box stack"><h2>Федеральный реестр</h2><p>Всего строк в файле ' +
        S.reg.total +
        '<br>Действуют в регионе ' +
        S.companies.length +
        '<br>На проверке из-за ИНН ' +
        S.reg.bad +
        '<br>Обновлено ' +
        new Date(S.reg.time).toLocaleString('ru') +
        '</p><p>Замените data/registry.csv в папке приложения. Сервер проверяет файл каждые 30 секунд. Если структура нарушена, остаётся последняя успешная версия.</p><b>' +
        esc(S.warning) +
        '</b>' +
        btn('refresh', 'Проверить сейчас', 'dark') +
        '</div><div class="box stack"><h2>Учебная демонстрация</h2><p>Показывает вымышленные события на базе реестра. Данные событий и веса независимы. Переключение действует для всех пользователей.</p>' +
        btn('mode', S.demo ? 'Вернуться к исходному плану' : 'Включить учебный режим') +
        '</div>'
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
        '<div class="between"><b id="sum">Сумма 100%</b>' +
        submit('Сохранить и пересчитать') +
        '</div></form>'
    if (sub === 'log') html += S.log.map((x) => '<p>' + esc(x) + '</p>').join('')
  } else if (role === 'partner') {
    html =
      '<div class="box stack"><h2>Загрузка мероприятий</h2><p>CSV в UTF-8 или Windows-1251. Разделитель «;». Даты в формате ГГГГ-ММ-ДД. Несколько ИНН разделите запятыми. Если связи с компанией нет, оставьте inn пустым.</p><div>' +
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
    btn('work', 'Обновить') +
    '</div>' +
    html +
    '</main>'
  if ($('#weights'))
    $('#weights').oninput = () => {
      let sum = 0
      document.querySelectorAll('[type=range]').forEach((x) => {
        x.previousElementSibling.textContent = x.value + '%'
        sum += +x.value
      })
      $('#sum').textContent = 'Сумма ' + sum + '%'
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
    'Учебное событие для проверки рейтинга',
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
          row.map((x) => '"' + x.replaceAll('"', '""') + '"').join(';'),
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
function ask(q) {
  navigationId++
  const id = ++agentId
  const log = $('#answer')
  const face = $('.hero qubit-agent')
  $('.hero').classList.add('chatting')
  $('#ask input').value = ''
  const turn = document.createElement('article')
  turn.className = 'turn'
  turn.innerHTML = '<p class="question">' + esc(q) + '</p>'
  log.append(turn)
  const t = low(q)
  // Carry only the local search category into a short follow-up.
  const followup = /^(а |только |есть )?(удаленно|в офисе|гибрид|sql|javascript|python)[?.! ]*$/.test(t)
  if (!followup) log.dataset.topic = t.match(/стажиров|ваканс/)?.[0] || ''
  const route = /^(пожалуйста,? )?(открой|перейди|переведи|покажи раздел|переключи)/.test(t)
    && destinations.find(([pattern]) => pattern.test(t))
  if (route) {
    const label = route[1] === 'responses' ? 'Мои отклики' : $('nav [data-a=' + route[1] + ']').textContent
    turn.insertAdjacentHTML('beforeend', btn(route[1], label + ' ↗'))
    log.scrollTop = log.scrollHeight
    if (route[1] === 'events') grid = t.includes('календар')
    openSection(route[1])
    return
  }
  $('#ask input').focus({ preventScroll: true })
  const { message, result, state } = answer(followup && log.dataset.topic ? log.dataset.topic + ' ' + t : t)
  turn.insertAdjacentHTML('beforeend', '<p>' + message + '</p>' + result)
  log.scrollTop = turn.offsetTop
  scrollTo(0, 0)
  const waiting = setTimeout(() => {
    if (id === agentId && turn.isConnected) face.setAttribute('state', 'thinking')
  }, 350)
  QubitAssistant.explain(q).then(text => {
    clearTimeout(waiting)
    if (id !== agentId || !turn.isConnected) return
    if (text) {
      const note = turn.querySelector('p + p')
      note.textContent = text
      note.className = 'note'
    }
    face.setAttribute('state', text ? 'focused' : state)
  })
}
function answer(t) {
  if (/^(привет|здравствуй(те)?|что (ты )?умеешь|помощь)[!?. ]*$/.test(t))
    return { message: 'Могу найти стажировку, подобрать события или открыть раздел. Попробуй «Открой портфолио».', state: 'surprised', result: '' }
  if (/^спасибо[!?. ]*$/.test(t)) return { message: 'Рад помочь!', state: 'happy', result: '' }
  const positions = career.assist(t)
  if (positions) return positions
  const aud = /школь|школ|класс/.test(t)
      ? /школь|школ|кл\.|общеобразоват/
      : /студ|стажер/.test(t)
        ? /студ|поо|вуз/
        : /взрос|специалист/.test(t)
          ? /взрос|специалист/
          : /./
  let topic = t.match(
    /python|sql|кибер|тестир|программи|интеллект|стажиров|дизайн|веб|квант|алгоритм|анализ данн|\d{10}/,
  )?.[0]
  let future = /ближа|предсто/.test(t),
    monthWanted = /следующ.*месяц/.test(t),
    date = new Date(S.day.slice(0, 7) + '-01')
  if (monthWanted) date.setUTCMonth(date.getUTCMonth() + 1)
  const m = date.toISOString().slice(0, 7)
  let found = S.events.filter(
    (e) =>
      aud.test(low(e.aud)) &&
      (!topic || has([e.title, e.desc, e.kind, e.ids], topic)) &&
      (!future || e.end >= S.day) &&
      (!/месяц/.test(t) || (e.start.slice(0, 7) <= m && e.end.slice(0, 7) >= m)),
  )
  let co = /компани|топ|рейтинг|организац/.test(t)
  let result = ''
  if (/как|формул|почему/.test(t) && /рейтинг|балл/.test(t))
    result = btn('formula', 'Разобрать формулу')
  else if (co) {
    let rows = S.companies.map((c) => [c, found.filter((e) => e.ids.includes(c.inn)).length])
    if (aud.source !== '.' || topic || monthWanted || future || /месяц/.test(t))
      rows = rows.filter((x) => x[1]).sort((a, b) => b[1] - a[1])
    if (topic && /^\d{10}$/.test(topic))
      rows = S.companies.filter((c) => c.inn === topic).map((c) => [c, 0])
    result = rows
      .slice(0, 5)
      .map(([c]) => coRow(c))
      .join('')
  } else {
    if (!topic && aud.source === '.' && !future && !/календар|мероприят|событи|месяц/.test(t))
      found = found.filter((e) => has([e.title, e.org, e.desc], t))
    result = found.slice(0, 5).map(eventRow).join('')
    if (!result)
      result = S.companies
        .filter((c) => has(c.name + c.inn, t))
        .slice(0, 5)
        .map(coRow)
        .join('')
  }
  if (!result) return {
    message: 'Ничего не нашёл. Укажи навык, например SQL, или напиши «Открой вакансии».',
    state: 'unsure', result: '',
  }
  if (result.includes('data-a="formula"')) return {
    message: 'Балл зависит от числа событий, их длительности и охвата. Веса показателей можно посмотреть в формуле.',
    state: 'focused', result,
  }
  return { message: 'Вот что нашлось по запросу.', state: 'happy', result }
}
async function update(action, data = {}, note = 'Сохранено') {
  await call(action, data)
  await load()
  show()
  notice(note)
}
function error(e) {
  let out = modal.open ? $('dialog .err') : $('.login .err')
  if (out) out.textContent = e.message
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
        gate()
        notice('Заявка передана администратору')
        break
      case 'ask':
        if (b.q.trim()) ask(b.q.trim())
        break
      case 'filter':
        if (b.from && b.to && b.from > b.to) throw Error('Проверьте границы периода')
        form = { ...b, expanded: $('details').open }
        month = null
        show()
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
      case 'focusChat':
        $('#ask input').focus()
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !target.getAnimations().length)
          target.animate([{ transform: 'scale(1)' }, { transform: 'scale(.95)' }, { transform: 'scale(1)' }],
            { duration: 260, easing: 'ease-out' })
        break
      case 'home':
        navigationId++
        if (tab !== 'home') show('home')
        $('#ask input').focus({ preventScroll: true })
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          const image = $('header .logo img')
          if (image.getAnimations().length) break
          image.animate(
            ['none', 'rotate(-3deg) scale(1.015)', 'rotate(2deg)', 'rotate(-0.7deg)', 'none']
              .map(transform => ({ transform, easing: 'ease-in-out' })),
            720,
          )
        }
        break
      case 'close':
        modal.close()
        break
      case 'register':
      case 'login':
        gate(a === 'register')
        break
      case 'guest':
        if ($('.login .dark:disabled')) return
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
        gate()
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
        if (request === navigationId) openSection(a)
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
            x.ids
              .filter(company)
              .map((v) => coRow(company(v)))
              .join('') +
            (topEvent(x) ? '<div>Особо рекомендуем, организатор в ТОП-10</div>' : '') +
            (S.user?.role === 'moderator' ? btn('edit:' + k, 'Изменить') : ''),
        )
        break
      }
      case 'co': {
        const c = company(k)
        pop(
          'Место ' + c.pos + ', ' + c.score.toFixed(2) + ' балла',
          '<h3>' +
            esc(c.name) +
            '</h3><p>ИНН ' +
            k +
            ', Действует, ' +
            esc(c.date) +
            '</p>' +
            names
              .map(
                (n, i) =>
                  '<div class="between">' +
                  n +
                  '<b>' +
                  c.v[i] +
                  ' из ' +
                  Math.max(...S.companies.map((z) => z.v[i])) +
                  ', вес ' +
                  S.weights[i] +
                  '%</b></div>',
              )
              .join('') +
            btn('formula', 'Формула рейтинга') +
            '<h3>Мероприятия</h3>' +
            (S.events
              .filter((x) => x.ids.includes(k))
              .map(eventRow)
              .join('') || '<p>Пока нет опубликованных событий.</p>'),
        )
        break
      }
      case 'formula':
        pop(
          'Расчёт рейтинга',
          '<p>Каждый показатель делим на максимум среди действующих компаний и умножаем на вес. Если максимум равен нулю, вклад равен нулю. Складываем семь результатов.</p>' +
            names
              .map(
                (n, i) =>
                  '<div class="between">' +
                  n +
                  '<b>' +
                  S.weights[i] +
                  '%, максимум ' +
                  Math.max(...S.companies.map((c) => c.v[i])) +
                  '</b></div>',
              )
              .join('') +
            '<p>Учитываем опубликованные события до сегодняшнего дня включительно. За год берём пересечения с последними 12 месяцами, включая дни на границах. При равенстве выше компания с большим числом событий за год, затем с меньшим ИНН.</p>',
        )
        break
      case 'day': {
        const selected = S.events.filter((v) => match(v) && v.start <= k && v.end >= k)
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
        show()
        break
      case 'nearest':
        month = null
        events()
        $('[data-a="nearest"]').focus()
        break
      case 'next':
      case 'prev': {
        let d = new Date(month + '-01')
        d.setUTCMonth(d.getUTCMonth() + (a === 'next' ? 1 : -1))
        month = d.toISOString().slice(0, 7)
        events()
        break
      }
      case 'reset':
        form = {}
        month = null
        show()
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
            submit('Отклонить') +
            '</form>',
        )
        break
      case 'sub':
        notice('')
        sub = k
        show()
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
      case 'suggest':
        ask(target.textContent)
        break
    }
  } catch (err) {
    error(err)
  }
})
load()
  .then(() => (S.user ? show() : gate()))
  .catch(error)
