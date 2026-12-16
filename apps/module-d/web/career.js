// Private, tab-local learning samples. No portfolio is sent to the event registry.
const career = (() => {
  const tabs = ['jobs', 'internships', 'portfolio', 'practice', 'responses']
  const catalog = [
    [
      'sql',
      'Стажёр по базам данных',
      'Слой',
      'SQL',
      'Docker',
      'Гибрид',
      'Найти повторы в электронном архиве и объяснить выбор ключа.',
    ],
    [
      'web',
      'Стажёр по веб-разработке',
      'Орбита',
      'JavaScript',
      'Git',
      'Удалённо',
      'Собрать форму, которая не создаёт дубликатов при повторном нажатии.',
    ],
    [
      'qa',
      'Стажёр по тестированию',
      'Точка',
      'Тестирование',
      'SQL',
      'В офисе',
      'Проверить фильтры календаря, в том числе события на границе месяца.',
    ],
    [
      'analyst',
      'Младший аналитик',
      'Слой',
      'SQL',
      'Python',
      'Гибрид',
      'Проверить выгрузку и составить отчёт по уникальным документам.',
    ],
    [
      'frontend',
      'Начинающий веб-разработчик',
      'Орбита',
      'JavaScript',
      'CSS',
      'Удалённо',
      'Реализовать форму записи и обработать повторную отправку.',
    ],
    [
      'tester',
      'Младший тестировщик',
      'Точка',
      'Тестирование',
      'Git',
      'В офисе',
      'Подготовить контрольные примеры для календаря мероприятий.',
    ],
  ].map(([id, title, org, skill, nice, format, desc], i) => ({
    id,
    title,
    org,
    skill,
    nice,
    format,
    desc,
    section: i < 3 ? 'internships' : 'jobs',
  }))
  const key = () => 'qubit-career-v1/' + (S.user?.login ? 'account/' + S.user.login : 'guest')
  const read = () =>
    JSON.parse(
      sessionStorage.getItem(key()) || '{"works":[],"manual":[],"drafts":{},"attempts":[]}',
    )
  const save = (data) => sessionStorage.setItem(key(), JSON.stringify(data))
  const all = () => [...read().manual, ...catalog]
  const get = (id) => all().find((j) => j.id === id)
  const example = (skill) => read().works.find((w) => low(w.skill) === low(skill))
  const fieldText = (name, label, value = '', required = true) =>
    '<label>' +
    label +
    '<textarea name="' +
    name +
    '" maxlength="2500" ' +
    (required ? 'required' : '') +
    '>' +
    esc(value) +
    '</textarea></label>'
  const send = (t) => '<button type="submit" class="dark">' + t + '</button>'
  const row = (a, title, note) =>
    '<button type="button" class="row" data-a="' +
    a +
    '"><span>' +
    esc(title) +
    '<small>' +
    esc(note) +
    '</small></span>↗</button>'
  const wrap = (title, actions, body) => {
    $('#body').innerHTML =
      '<main class="stack career"><div class="between"><h1>' +
      title +
      '</h1><div class="line">' +
      actions +
      '</div></div>' +
      body +
      '</main>'
  }
  const link = (j) => row('position:' + j.id, j.title, j.org + ', ' + j.skill + ', ' + j.format)
  let current,
    search = '',
    format = '',
    topic = 0
  function positions(section) {
    const list = all().filter((j) => j.section === section)
    wrap(
      section === 'jobs' ? 'Вакансии' : 'Стажировки',
      btn('manual', 'Ввести требования вручную') + btn('responses', 'Мои отклики'),
      '<div class="jobFilters"><input id="jobSearch" aria-label="Поиск позиций" placeholder="Должность, компания или навык" value="' +
        esc(search) +
        '"><select id="format" aria-label="Формат работы"><option value="">Любой формат</option><option>В офисе</option><option>Удалённо</option><option>Гибрид</option></select><small class="criteria"><span>Омск</span><span>Без опыта</span></small></div><div class="careerColumns"><div id="options"></div><div id="position"></div></div>',
    )
    const draw = () => {
      const items = list.filter(
        (j) =>
          has([j.title, j.org, j.skill, j.nice, j.desc], search) &&
          (!format || j.format === format),
      )
      const j = items.find((j) => j.id === current) || items[0]
      $('#options').innerHTML =
        items
          .map(
            (x) =>
              '<button class="choice ' +
              (x === j ? 'selected' : '') +
              '" data-a="position:' +
              x.id +
              '"><small>' +
              esc(x.org) +
              ', Омск</small><h3>' +
              esc(x.title) +
              '</h3><small>' +
              esc(x.format) +
              ', ' +
              esc(x.skill) +
              '</small></button>',
          )
          .join('') || '<p>Подходящих позиций нет. Измените условия поиска.</p>'
      if (!j) {
        $('#position').innerHTML = ''
        return
      }
      current = j.id
      const w = example(j.skill)
      $('#position').innerHTML =
        '<article class="box stack"><small>' +
        esc(j.org) +
        ', ' +
        (j.url ? 'Ваш источник' : 'Учебный пример') +
        '</small><h2>' +
        esc(j.title) +
        '</h2><p>' +
        esc(j.desc) +
        '</p><div class="between"><strong>' +
        esc(j.skill) +
        '</strong><small>Обязательно</small></div>' +
        (j.nice
          ? '<div class="between"><strong>' +
            esc(j.nice) +
            '</strong><small>Желательно, ' +
            (example(j.nice) ? 'есть пример' : 'нет примера') +
            '</small></div>'
          : '') +
        '<div class="evidence">' +
        (w
          ? '<strong>' +
            esc(w.project) +
            '</strong><p>' +
            esc(w.contribution) +
            '</p><small>Есть пример, навык ещё не проверен</small>'
          : '<p>Покажите на примере работы, как вы применяли ' + esc(j.skill) + '.</p>') +
        '</div><div class="line">' +
        btn('draft:' + j.id, 'Собрать отклик', 'dark') +
        btn(w ? 'revise:' + w.id : 'addWork', w ? 'Изменить пример' : 'Добавить свой пример') +
        btn('train:' + j.id, 'К практике', 'bare') +
        '</div></article>'
    }
    $('#jobSearch').oninput = (e) => {
      search = e.target.value
      draw()
    }
    $('#format').value = format
    $('#format').onchange = (e) => {
      format = e.target.value
      draw()
    }
    draw()
  }
  function portfolio() {
    const works = read().works
    wrap(
      'Портфолио',
      btn('responses', 'Мои отклики') + btn('addWork', 'Добавить работу', 'dark'),
      works.length
        ? works
            .filter((x, i) => works.findIndex((y) => y.id === x.id) === i)
            .map(
              (w) =>
                '<article class="box stack"><div class="between"><small>' +
                esc(w.skill) +
                ', Версия ' +
                w.version +
                '</small>' +
                btn('revise:' + w.id, 'Изменить') +
                '</div><h2>' +
                esc(w.project) +
                '</h2><div><strong>Мой вклад</strong><p>' +
                esc(w.contribution) +
                '</p></div><div><strong>Как проверить</strong><p>' +
                esc(w.check) +
                '</p></div>' +
                (w.code ? '<pre>' + esc(w.code) + '</pre>' : '') +
                '<div class="line">' +
                btn('previewWork:' + w.id, 'Предпросмотр') +
                btn(
                  'train:' + (all().find((j) => low(j.skill) === low(w.skill))?.id || 'sql'),
                  'Перейти к практике',
                  'dark',
                ) +
                '</div>' +
                all()
                  .filter((j) => low(j.skill) === low(w.skill))
                  .map(link)
                  .join('') +
                '</article>',
            )
            .join('')
        : '<article class="box stack"><h2>Что в проекте сделали вы?</h2><p>Опишите свою часть работы и способ проверить результат. Например, приложите SQL-запрос, который находит дубли в реестре.</p><div>' +
            btn('sample', 'Попробовать на примере архива') +
            '</div></article>',
    )
  }
  function workForm(w = {}) {
    pop(
      'Личный вклад',
      '<form id="example" class="stack"><input type="hidden" name="id" value="' +
        (w.id || '') +
        '">' +
        field('project', 'Проект', w.project, 'text', 'required maxlength="100"') +
        field(
          'skill',
          'Навык',
          w.skill || get(current)?.skill || 'SQL',
          'text',
          'required maxlength="60"',
        ) +
        fieldText('contribution', 'Мой вклад', w.contribution) +
        fieldText('check', 'Как проверить результат', w.check) +
        fieldText('code', 'Фрагмент кода или работы, по желанию', w.code, false) +
        '<label>Прикрепить текст из файла .sql или .txt до 2 500 символов<input id="fragment" type="file" accept=".txt,.sql"></label>' +
        send('Сохранить и сопоставить') +
        '</form>',
    )
    $('#fragment').onchange = async (e) => {
      const f = e.target.files[0]
      if (!f) return
      if (f.size > 10000 || !/[.](sql|txt)$/i.test(f.name))
        return error(Error('Выберите небольшой файл .sql или .txt'))
      const value = await f.text()
      if (value.length > 2500) return error(Error('Выберите фрагмент до 2 500 символов'))
      $('#example textarea[name=code]').value = value
    }
  }
  function draft(j) {
    const d = read().drafts[j.id],
      w = d?.work || example(j.skill)
    if (d?.sent) return show('responses')
    pop(
      'Черновик отклика',
      '<form class="stack" id="draft"><input type="hidden" name="job" value="' +
        j.id +
        '"><h3>' +
        esc(j.title) +
        ', ' +
        esc(j.org) +
        '</h3>' +
        fieldText(
          'body',
          'Сопроводительное письмо',
          d?.body ||
            'Здравствуйте! Меня интересует позиция «' +
              j.title +
              '».' +
              (w
                ? ' В проекте «' +
                  w.project +
                  '» моя часть работы — ' +
                  w.contribution +
                  ' Проверка результата — ' +
                  w.check
                : ''),
        ) +
        (w
          ? '<label class="inlineCheck"><input type="checkbox" name="attach" value="yes" ' +
            (d?.work ? 'checked' : '') +
            '>Включить пример «' +
            esc(w.project) +
            '», версия ' +
            w.version +
            '</label>'
          : '<small>Вы можете добавить пример в портфолио.</small>') +
        '<small>Письмо сохранится у вас. Отправка на площадке выполняется вручную.</small>' +
        send('Сохранить черновик') +
        '</form>',
    )
  }
  function responses() {
    const list = Object.values(read().drafts)
    wrap(
      'Мои отклики',
      btn('portfolio', 'Портфолио'),
      list.length
        ? list
            .map((d) => {
              const j = d.job,
                last = d.history.at(-1)
              return (
                '<article class="box stack"><small>' +
                esc(j.org) +
                ', ' +
                esc(j.skill) +
                '</small><h2>' +
                esc(j.title) +
                '</h2><p>' +
                esc(d.body) +
                '</p>' +
                (d.work
                  ? '<details><summary>' +
                    esc(d.work.project) +
                    ', Версия ' +
                    d.work.version +
                    '</summary><pre>' +
                    esc(d.work.code || d.work.contribution) +
                    '</pre></details>'
                  : '') +
                '<div class="line">' +
                btn('copy:' + j.id, 'Скопировать текст') +
                btn('download:' + j.id, 'Скачать') +
                (j.url
                  ? '<a rel="noopener noreferrer" target="_blank" href="' +
                    esc(j.url) +
                    '">Перейти к вакансии ↗</a>'
                  : '<small>Учебная позиция без внешней отправки</small>') +
                '</div>' +
                (d.sent
                  ? '<strong>Отправка подтверждена студентом, ' +
                    fmt(d.sent) +
                    '</strong>' +
                    (last
                      ? d.history
                          .map((x) => '<p>' + esc(x.what) + ', ' + fmt(x.date) + '</p>')
                          .join('')
                      : '<p>Исход неизвестен</p>') +
                    '<div class="line">' +
                    btn('outcome:' + j.id, 'Добавить событие') +
                    btn('train:' + j.id, 'Перейти к практике') +
                    '</div>'
                  : '<strong>Отправка не подтверждена</strong><div class="line">' +
                    btn('draft:' + j.id, 'Изменить черновик') +
                    btn('sent:' + j.id, 'Подтвердить отправку', 'dark') +
                    '</div>') +
                '</article>'
              )
            })
            .join('')
        : '<p>Черновиков пока нет. Откройте вакансию или стажировку и выберите «Собрать отклик».</p>' +
            btn('internships', 'К стажировкам'),
    )
  }
  const exercises = [
    [
      'SQL',
      'Где настоящий дубль?',
      '1   А-102    Договор\n2   А-105    Договор\n3   А-102    Договор\n4   А-108    Заявка',
      'Номер уникален в пределах реестра. Какие строки повторяются?',
      ['Строки 1 и 2', 'Строки 1 и 3', 'Все договоры'],
      1,
      'Сравните номера документов.',
      'А-102 встречается дважды. Название не определяет документ.',
      'Номера уникальны только внутри филиала. В Омске два акта Б-07, в Таре Б-07 и Б-09. Напишите запрос без дублей и объясните ключ.',
    ],
    [
      'JavaScript',
      'Как избежать повторной отправки?',
      'Пользователь дважды нажимает «Отправить».',
      'Как защитить форму, пока запрос в пути?',
      ['Отключить кнопку на время запроса', 'Очистить поля', 'Изменить подпись'],
      0,
      'Состояние кнопки зависит от запроса.',
      'Верните кнопку в доступное состояние после завершения запроса.',
      'Объясните, как обрабатывать повторное нажатие Enter и ошибку сети, сохраняя поля формы.',
    ],
    [
      'Тестирование',
      'Где граница периода?',
      'Событие длится с 28 сентября по 3 октября.',
      'Какие даты должны показывать событие?',
      ['Только 28 сентября', 'Только 3 октября', 'Обе границы и дни между ними'],
      2,
      'Проверьте первый и последний дни.',
      'Для диапазона с включёнными концами обе даты подходят.',
      'Составьте граничные проверки для события с 31 декабря по 2 января.',
    ],
  ]
  function practice() {
    const [name, title, code, q, opts] = exercises[topic]
    const attempts = read().attempts.filter((x) => x.topic === topic)
    wrap(
      'Практика',
      exercises.map((x, i) => btn('topic:' + i, x[0], topic === i ? 'dark' : '')).join(''),
      '<div class="split"><div class="stack"><h2>' +
        title +
        '</h2><pre>' +
        code +
        '</pre><small>Тренировка с Кубитом, ' +
        name +
        '</small></div><div class="box stack"><h3>' +
        q +
        '</h3>' +
        opts.map((t, i) => btn('answer:' + i, t)).join('') +
        btn('hintTask', 'Взять подсказку', 'bare') +
        '<div id="feedback" aria-live="polite"></div></div></div>' +
        btn('independent', 'Самостоятельная работа') +
        attempts
          .map(
            (v) =>
              '<details><summary>Решение сохранено, ожидает проверки</summary><pre>' +
              esc(v.solution) +
              '</pre><p>' +
              esc(v.reason) +
              '</p></details>',
          )
          .join(''),
    )
  }
  function render(tab) {
    if (tab === 'jobs' || tab === 'internships') positions(tab)
    else ({ practice, portfolio, responses })[tab]()
  }
  function assist(q) {
    const guide = (message, action, label) => ({ message, state: 'focused', result: btn(action, label) })
    if (/портфоли/.test(q))
      return guide('Добавь проект и опиши, какую часть работы ты сделал самостоятельно.', 'portfolio', 'Открыть портфолио')
    if (/отклик/.test(q))
      return guide('Здесь можно проверить черновики и отметить, какие отклики ты отправил.', 'responses', 'Мои отклики')
    if (/практик|проверить навык/.test(q))
      return guide('Выбери навык и попробуй решить задачу.', 'practice', 'Открыть практику')
    if (!/стажиров|ваканс/.test(q) || /мероприяти|событи|компани/.test(q)) return null
    const category = q.includes('стажиров') ? 'internships' : 'jobs'
    const word = q.match(/sql|javascript|python|тестир|аналитик|веб/)?.[0]
    const workMode = q.match(/удален|гибрид|офис/)?.[0]
    const rows = all().filter(
      (j) => j.section === category && (!word || has([j.skill, j.title, j.nice], word))
        && (!workMode || has(j.format, workMode)),
    )
    if (!rows.length) return {
      message: 'В подборке нет таких позиций. Посмотрим другие варианты?',
      state: 'unsure', result: btn(category, 'Посмотреть все позиции'),
    }
    return {
      message: category === 'internships' ? 'Подходящие стажировки' : 'Подходящие вакансии',
      state: 'happy',
      result: '<small>Учебные примеры и ваши записи</small>' + rows.map(link).join(''),
    }
  }
  document.addEventListener('click', async (e) => {
    const target = e.target.closest('[data-a]')
    if (!target) return
    const [action, k] = target.dataset.a.split(':')
    if (
      ![
        'position',
        'manual',
        'addWork',
        'revise',
        'sample',
        'previewWork',
        'draft',
        'sent',
        'outcome',
        'train',
        'topic',
        'hintTask',
        'answer',
        'independent',
        'copy',
        'download',
      ].includes(action)
    )
      return
    const data = read(),
      w = data.works.find((x) => x.id === k),
      j = get(k),
      d = data.drafts[k],
      x = exercises[topic]
    switch (action) {
      case 'position':
        if (tab !== j.section || modal.open) {
          search = ''
          format = ''
        }
        current = k
        show(j.section)
        break
      case 'manual':
        pop(
          'Своя позиция',
          '<form id="manual" class="stack">' +
            field('title', 'Должность') +
            field('org', 'Организация') +
            field('url', 'Ссылка на источник', 'https://', 'url', 'required') +
            field('skill', 'Обязательный навык') +
            field('nice', 'Желательный навык, по желанию') +
            fieldText('desc', 'Требования') +
            send('Сохранить для себя') +
            '</form>',
        )
        break
      case 'addWork':
        workForm()
        break
      case 'sample':
        workForm({
          project: 'Электронный архив',
          skill: 'SQL',
          contribution: 'Нашёл повторяющиеся номера документов.',
          check: 'Для номеров 1, 1, 2, 2, 3 запрос возвращает две группы.',
          code: 'SELECT doc_id, COUNT(*) FROM archive GROUP BY doc_id HAVING COUNT(*) > 1;',
        })
        break
      case 'revise':
        workForm(w)
        break
      case 'previewWork':
        pop(
          w.project,
          '<strong>' +
            esc(w.skill) +
            '</strong><p>' +
            esc(w.contribution) +
            '</p><p>' +
            esc(w.check) +
            '</p><pre>' +
            esc(w.code) +
            '</pre>',
        )
        break
      case 'draft':
        draft(j)
        break
      case 'sent':
      case 'outcome': {
        const confirm = action === 'sent'
        pop(
          confirm ? 'Подтвердить отправку' : 'Событие отклика',
          '<form id="' +
            (confirm ? 'confirmSent' : 'outcome') +
            '" class="stack"><input type="hidden" name="job" value="' +
            k +
            '">' +
            (confirm
              ? '<p>Подтверждайте только после отправки письма. Для учебной позиции это имитация.</p>'
              : '<label>Событие<select name="what"><option>Приглашение</option><option>Отказ</option><option>Выход на стажировку</option><option>Выход на работу</option></select></label>') +
            field(
              'date',
              'Дата',
              S.day,
              'date',
              'required max="' + S.day + '" min="' + (d.sent || '1900-01-01') + '"',
            ) +
            send(confirm ? 'Подтвердить' : 'Сохранить событие') +
            '</form>',
        )
        break
      }
      case 'train': {
        const found = exercises.findIndex((x) => low(x[0]) === low(j.skill))
        if (found < 0) {
          notice('По этому навыку пока нет тренировки. Выберите доступную тему.')
          show('practice')
          break
        }
        topic = found
        show('practice')
        break
      }
      case 'topic':
        topic = +k
        practice()
        break
      case 'answer':
      case 'hintTask': {
        const hint = action === 'hintTask',
          right = +k === x[5]
        $('#feedback').innerHTML =
          '<div class="line"><qubit-agent state="' +
          (hint ? 'focused' : right ? 'happy' : 'surprised') +
          '"></qubit-agent><span>' +
          (hint ? x[6] : right ? 'Верно. ' + x[7] : 'Попробуйте ещё раз.') +
          '</span></div>'
        break
      }
      case 'independent':
        pop(
          'Самостоятельная работа',
          '<form id="control" class="stack"><p>' +
            x[8] +
            '</p>' +
            fieldText('solution', 'Решение') +
            fieldText('reason', 'Объяснение') +
            '<small>Без подсказок. Решение сохраняется только в этой вкладке для показа методисту.</small>' +
            send('Сохранить решение') +
            '</form>',
        )
        break
      case 'copy':
        try {
          await navigator.clipboard.writeText(d.body)
          notice('Текст скопирован')
        } catch {
          notice('Выделите и скопируйте письмо вручную')
        }
        break
      case 'download': {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(
          new Blob(
            [
              d.body,
              d.work
                ? '\n\n' +
                  [d.work.project, d.work.contribution, d.work.check, d.work.code].join('\n')
                : '',
            ],
            { type: 'text/plain;charset=utf-8' },
          ),
        )
        a.download = 'Qubit-' + k + '.txt'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        break
      }
    }
  })
  document.addEventListener(
    'submit',
    (e) => {
      const id = e.target.getAttribute('id')
      if (!['example', 'draft', 'confirmSent', 'outcome', 'manual', 'control'].includes(id)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const b = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]))
      if (Object.entries(b).some(([k, v]) => !['nice', 'code', 'id'].includes(k) && !v))
        return error(Error('Заполните обязательные поля'))
      const data = read(),
        d = data.drafts[b.job]
      let next = tab
      if (id === 'example') {
        const prior = data.works.find((x) => x.id === b.id)
        data.works.unshift({
          ...b,
          id: b.id || crypto.randomUUID(),
          version: (prior?.version || 0) + 1,
        })
        next = 'portfolio'
      } else if (id === 'manual') {
        if (!/^https?:\/\//i.test(b.url)) return error(Error('Укажите адрес http или https'))
        current = crypto.randomUUID()
        search = ''
        format = ''
        data.manual.unshift({ ...b, id: current, section: tab, format: 'Не указан' })
      } else if (id === 'control') data.attempts.unshift({ ...b, topic })
      else {
        next = 'responses'
        if (id === 'draft') {
          const j = get(b.job)
          data.drafts[b.job] = {
            job: j,
            body: b.body,
            work: b.attach ? d?.work || example(j.skill) : null,
            history: [],
          }
        } else if (id === 'confirmSent') d.sent = b.date
        else if (d.sent) d.history.push({ what: b.what, date: b.date })
      }
      try {
        save(data)
        show(next)
      } catch {
        error(Error('Не удалось сохранить данные вкладки. Проверьте доступность хранилища.'))
      }
    },
    true,
  )
  return { tabs, render, assist }
})()
