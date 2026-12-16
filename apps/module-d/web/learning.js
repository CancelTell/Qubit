// The catalogue, calendar and portfolio use the same examples. None enter a user profile automatically.
const learning = (() => {
  const team = (key) => S.learning?.employers.find((org) => org.team === key)
  const meeting = (key) => S.learning?.events.find((event) => event.team === key)
  const jobs = () => S.learning?.jobs || []
  const pay = (j) => (j.pay ? j.pay.toLocaleString('ru-RU') + ' ₽ в месяц до вычета налогов' : '')
  function jobDetails(j) {
    if (!j.example || !j.screening) return ''
    return (
      '<div class="role-brief"><strong>' +
      esc(pay(j)) +
      '</strong><p>' +
      esc(j.schedule) +
      '</p><b>Результат работы</b><p>' +
      esc(j.result) +
      '</p><b>На отборе</b><p>' +
      esc(j.screening) +
      '</p></div>'
    )
  }
  function related(j) {
    if (!j.example || !team(j.team)) return ''
    return (
      '<div class="example-links">' +
      btn('employer:' + j.team, 'О команде') +
      btn('meeting:' + j.team, 'Встреча · ' + fmt(meeting(j.team).start), '', 'events', fmt(meeting(j.team).start)) +
      '</div>'
    )
  }
  function positions(key) {
    return jobs()
      .filter((j) => j.team === key)
      .map((j) =>
        career.row(
          'position:' + j.id,
          j.title,
          (j.section === 'jobs' ? 'Вакансия' : 'Стажировка') +
            ' · ' +
            j.format +
            ' · ' +
            j.hours +
            ' ч/нед.',
        ),
      )
      .join('')
  }
  function meetingRow(e) {
    return career.row(
      'meeting:' + e.team,
      e.title,
      fmt(e.start) + ' · ' + e.time + ' · ' + e.place + ' · ' + e.org + ' · Учебная встреча',
    )
  }
  function employers() {
    const paint = () => {
      const rows = S.learning.employers.filter((t) =>
        has([t.name, t.field, t.skill, t.about], query),
      )
      $('#ranking').innerHTML =
        rows
          .map((t) => career.row('employer:' + t.team, t.name, t.field + ' · ' + t.skill))
          .join('') || '<p>По этому запросу нет учебных команд.</p>'
    }
    $('#find').placeholder = 'Команда, направление или навык'
    $('#find').oninput = (e) => {
      query = e.target.value
      paint()
    }
    paint()
  }
  function profile(key) {
    const t = team(key)
    pop(
      t.name,
      '<small>Учебная компания · Омск · ' +
        esc(t.field) +
        '</small><p>' +
        esc(t.about) +
        '</p>' +
        '<h3>Встреча с командой</h3>' +
        meetingRow(meeting(key)) +
        '<h3>Учебные позиции</h3>' +
        positions(key),
    )
  }
  function workshop(key) {
    const e = meeting(key)
    pop(
      e.title,
      '<small>Учебный пример · ' +
        esc(e.kind) +
        '</small><strong>' +
        fmt(e.start) +
        ' · ' +
        e.time +
        ' по Омску</strong>' +
        '<div>' +
        esc(e.place) +
        '</div><p>' +
        esc(e.desc) +
        '</p><small>' +
        esc(e.aud) +
        '</small>' +
        career.row('employer:' + key, e.org, 'О команде и её задачах') +
        '<h3>Попробовать себя</h3>' +
        positions(key),
    )
  }
  const projects = [
    {
      team: 'data',
      project: 'Задержки доставки по складам',
      role: 'Аналитик студенческой команды',
      problem:
        'После импорта из двух филиалов число заказов выросло с 840 до 872. Некоторые накладные загрузились повторно.',
      work: 'Я сгруппировал накладные по складу и номеру заказа, нашёл 32 повторные строки и сверил итог с отчётами обоих филиалов.',
      proof:
        'Добавьте в тестовую таблицу одинаковые номера для разных складов и повторите одну строку. В отчёте должны остаться два разных заказа.',
      fragment:
        'SELECT depot_id, order_no, COUNT(*) AS copies\nFROM deliveries\nGROUP BY depot_id, order_no\nHAVING COUNT(*) > 1;',
    },
    {
      team: 'front',
      project: 'Запись на консультацию',
      role: 'Фронтенд-разработчик',
      problem: 'При медленном соединении двойное нажатие Enter создавало две записи на одно время.',
      work: 'Я перенёс отправку в обработчик формы, добавил признак выполняющегося запроса и сохранил введённые данные при ошибке.',
      proof:
        'Включите замедление сети. Два нажатия Enter должны создать один запрос. После ошибки поля остаются заполненными, повтор доступен.',
      fragment:
        'if (pending) return\npending = true\ntry {\n  await bookSlot(formData)\n} finally {\n  pending = false\n}',
    },
    {
      team: 'qa',
      project: 'Проверка календаря сеансов',
      role: 'Тестировщик',
      problem: 'На мобильном экране фестиваль исчезал из выдачи в последний день.',
      work: 'Я проверила пять дат для одного фестиваля, сравнила результат на телефоне и компьютере и описала шаги воспроизведения для разработчика.',
      proof:
        'Создайте тестовый сеанс с 30 апреля по 2 мая. Проверьте каждый день отдельно, затем диапазон на границе месяца.',
      fragment:
        '29 апреля — нет в выдаче\n30 апреля — виден\n1 мая — виден\n2 мая — виден\n3 мая — нет в выдаче',
    },
  ]
  function portfolio(index = 0) {
    const project = projects[index]
    const job = jobs().find((j) => j.team === project.team && j.section === 'internships')
    pop(
      'Образцы портфолио',
      '<div class="example-links">' +
        projects
          .map((p, i) => btn('portfolioSample:' + i, team(p.team).skill, index === i ? 'dark' : ''))
          .join('') +
        '</div><small>Вымышленный проект · ' +
        esc(project.role) +
        '</small><h3>' +
        esc(project.project) +
        '</h3>' +
        '<p>' +
        esc(project.problem) +
        '</p><b>Личный вклад</b><p>' +
        esc(project.work) +
        '</p>' +
        '<pre>' +
        esc(project.fragment) +
        '</pre><b>Как проверить</b><p>' +
        esc(project.proof) +
        '</p>' +
        '<div class="example-links">' +
        btn('train:' + job.id, 'Сделать свою работу', 'dark', 'practice', 'К практике') +
        btn('position:' + job.id, 'К стажировке') +
        '</div>',
    )
  }
  document.addEventListener('click', (e) => {
    const action = e.target.closest('[data-a]')?.dataset.a
    if (!action) return
    const [kind, key] = action.split(':')
    if (kind === 'employer') profile(key)
    if (kind === 'meeting') workshop(key)
    if (kind === 'portfolioSample') portfolio(Number(key))
  })
  return { jobs, jobDetails, related, meetingRow, employers }
})()
