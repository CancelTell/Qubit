// Из корня репозитория: node docs/module-v/uml/diagrams.mjs
// Перенос в подписи обозначен |. Координаты в единицах viewBox.
import { writeFileSync } from 'node:fs'

const ink = '#172d40', blue = '#145c64', pale = '#e6f3f2', grey = '#eef2f6'
const line = (d, color = ink, dash = '') =>
  `<path d="${d}" stroke="${color}" stroke-width="1.7" fill="none" stroke-dasharray="${dash || 'none'}"/>`
const box = (x, y, w, h, fill = 'white', stroke = ink) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`

function label(x, y, value, bold = false, size = 17, color = ink, align = 'middle') {
  const rows = value.split('|')
  return rows.map((row, i) => {
    const baseline = y + (i - (rows.length - 1) / 2) * (size + 3) + size * .34
    return `<text x="${x}" y="${baseline}" font-size="${size}" font-weight="${bold ? 700 : 400}" text-anchor="${align}" fill="${color}">${row}</text>`
  }).join('\n')
}

function save(name, title, height, contents, width = 840) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" style="display:block;width:100%;font-family:Arial,sans-serif">
<title>${title}</title>
${box(0, 0, width, height, 'white', 'none')}
${contents.join('\n')}
</svg>\n`
  writeFileSync(new URL(name + '.svg', import.meta.url), svg)
}

function useCases() {
  const s = [box(127, 5, 586, 742, '#f9fbfc'), label(420, 30, 'Qubit', true, 21)]
  function actor(x, y, name) {
    s.push(`<circle cx="${x}" cy="${y - 25}" r="11" stroke="${ink}" stroke-width="2" fill="white"/>`,
      line(`M${x} ${y - 14}v28l-17 20m17 -20l17 20M${x - 22} ${y - 5}h44`),
      label(x < 100 ? x - 7 : x, y + 53, name, true, 17))
  }
  function goal(x, y, name, from, to, fill) {
    const side = from < x ? -1 : 1
    s.push(line(`M${from - side * 22} ${to - 5}L${x + side * 129} ${y}`),
      `<ellipse cx="${x}" cy="${y}" rx="129" ry="41" fill="${fill}" stroke="${ink}" stroke-width="1.6"/>`,
      label(x, y, name))
  }
  actor(49, 395, 'Студент')
  const student = [
    'З1  Ввести требования|вручную',
    'З2  Описать вклад|и управлять доступом',
    'З3  Сопоставить пример|с требованиями',
    'З4  Проверить черновик|и открыть вакансию',
    'З4  Подтвердить|отправку отклика',
    'З5  Выбрать практику|или сдать новую задачу',
    'З6  Отметить ответ|или фактический выход'
  ]
  student.forEach((name, i) => goal(277, 91 + 100 * i, name, 49, 395, pale))
  const roles = [
    [96, 'Источник', ['З1  Обновить каталог|по расписанию']],
    [205, 'Разработчик', ['З1  Настроить импорт|вакансий']],
    [368, 'Методист', ['З2  Проверить полноту|карточек вклада', 'З5  Оценить подсказку', 'З5  Проверить решение|на новых данных']],
    [599, 'Аналитик', ['З3  Сверить разметку|с объявлением', 'З6  Сравнить группы|по кодам участников']]
  ]
  let y = 91
  for (const [cy, name, goals] of roles) {
    if (name === 'Источник') {
      s.push(box(726, 58, 110, 66), label(781, 91, '«actor»|Источник', true, 17))
    } else actor(778, cy, name)
    for (const text of goals) {
      goal(563, y, text, name === 'Источник' ? 748 : 778, cy, 'white')
      y += 100
    }
  }
  save('use-cases', 'Прецеденты Qubit и внешние участники З1–З6', 754, s)
}

function classes() {
  // Четыре ряда по три класса. В конце записи указана операция класса.
  const nodes = [
    ['Источник', 'код', 'способ доступа', 'лимит запросов', 'проверитьДоступ()'],
    ['Вакансия', 'внешний код, URL', 'статус, дата сверки', 'город, роль, график', 'обновить()'],
    ['Требование', 'исходный текст', 'вид, обязательность', 'значение', 'сопоставить()'],
    ['Студент', 'код владельца', 'направление', 'код участника [0..1]', 'выбратьПример()'],
    ['Отклик', 'текст черновика', 'время начала', 'учебный признак', 'подтвердить()'],
    ['Событие', 'код события', 'вид, дата', 'источник сведений', ''],
    ['Пример', 'навык', 'задача проекта', 'дата создания', 'создатьВерсию()'],
    ['Вложение снимка', 'номер снимка', 'ссылка на версию', 'дата выбора', ''],
    ['Задание', 'вид, условие', 'набор данных', 'основание выбора', ''],
    ['Версия примера', 'номер, личный вклад', 'результат, проверка', 'доступ', 'отозватьДоступ()'],
    ['Попытка', 'код работы', 'решение, пояснение', 'дата сдачи', ''],
    ['Оценка', 'балл, дата', 'версия шкалы', 'комментарий', '']
  ]
  const s = []
  const cx = i => 140 + (i % 3) * 280
  const cy = i => 76 + Math.floor(i / 3) * 202
  nodes.forEach(([name, a, b, c, method], i) => {
    const x = cx(i) - 102, y = cy(i) - 70
    s.push(box(x, y, 204, 140), box(x, y, 204, 34, i % 2 ? grey : pale),
      label(x + 102, y + 17, name, true, 18),
      label(x + 10, y + (method ? 72 : 87), [a,b,c].join('|'), false, 17, ink, 'start'))
    if (method) s.push(line(`M${x} ${y + 108}h204`), label(x + 10, y + 124, method, false, 17, blue, 'start'))
  })
  // Кратность возле конца связи относится к классу на этом конце.
  function link(d, first, last) {
    s.push(line(d), ...[first,last].map(([x,y,n]) => label(x, y, n, true, 16, blue)))
  }
  function across(i, left, right) {
    const x = cx(i) + 102, y = cy(i)
    link(`M${x} ${y}h76`, [x + 17,y - 14,left], [x + 58,y - 14,right])
  }
  function down(i, top, bottom) {
    const x = cx(i), y = cy(i) + 70
    link(`M${x} ${y}v62`, [x + 21,y + 15,top], [x + 21,y + 47,bottom])
  }
  for (const i of [0,1,3,4]) across(i, '1', '0..*')
  across(10, '1', '0..1')
  for (const i of [1,3,4]) down(i, '1', '0..*')
  down(6, '1', '1..*')
  // Одно вложение ссылается на одну версию. Задание допускает несколько попыток.
  link('M318 480H280V568H206V612', [296,465,'0..*'], [221,596,'1'])
  link('M598 480H558V568H466V612', [578,465,'1'], [489,596,'0..*'])
  // Тренировка может опираться на требование. Отдельная связь автора с попыткой.
  link('M802 76H849V480H802', [824,60,'0..1'], [824,497,'0..*'])
  link('M38 278H10V792H420V752', [24,260,'1'], [444,770,'0..*'])
  save('classes', 'Классы и кратности связей в целевой модели Qubit', 802, s, 860)
}

useCases()
classes()

function sequence(name, title, names, height) {
  const x = [83, 308, 533, 758]
  const s = []
  names.forEach((v, i) => s.push(box(x[i] - 78, 4, 156, 56, i === 1 ? pale : grey),
    label(x[i], 32, v, true, 17), line(`M${x[i]} 60V${height - 5}`, '#778694', '7 5')))

  function message(y, from, to, text, reply = false) {
    const a = x[from], b = x[to], d = Math.sign(b - a)
    const head = `M${b - d * 11} ${y - 5}L${b} ${y}L${b - d * 11} ${y + 5}`
    s.push(line(`M${a} ${y}H${b}`, ink, reply ? '7 4' : ''),
      reply ? line(head) : `<path d="${head}Z" fill="${ink}"/>`,
      label((a + b) / 2, y - 15 - (text.includes('|') ? 10 : 0), text))
  }
  function frame(top, bottom, kind, condition, split, otherwise) {
    s.push(box(13, top, 814, bottom - top, 'none', blue),
      `<path d="M13 ${top}h61v18l-10 10H13Z" stroke="${blue}" fill="${pale}" stroke-width="1.6"/>`,
      label(42, top + 14, kind, true, 17, blue),
      label(97, top + 16, '[' + condition + ']', true, 17, blue, 'start'))
    if (split) s.push(line(`M13 ${split}H827`, blue, '8 5'),
      label(97, split + 16, '[' + otherwise + ']', true, 17, blue, 'start'))
  }
  function note(y, text) {
    s.push(`<path d="M105 ${y - 17}h617l13 13v21H105Z m617 0v13h13" fill="${grey}" stroke="#879aa6"/>`,
      label(420, y, text))
  }
  function finish() {
    // Белая обводка сохраняет читаемость над пересекаемой линией жизни.
    const items = s.map(item => item.replaceAll('<text ', '<text style="paint-order:stroke;stroke:white;stroke-width:3" '))
    save(name, title, height, items)
  }
  return { message, frame, note, finish }
}

function application() {
  const { message, frame, note, finish } = sequence('application', 'От импорта вакансии до подтверждения отправки',
    ['Студент', 'Qubit|Подбор и отклик', 'Qubit|Каталог', 'Площадка|вакансий'], 894)
  message(96, 2, 3, 'Запросить изменения')
  frame(110, 421, 'alt', 'импорт успешен', 319, 'сбой импорта')
  message(161, 3, 2, 'Объявление и ключ', true)
  note(189, 'Каталог обновляет вакансию по паре «источник, внешний код».')
  message(242, 0, 1, 'Выбрать стажировку')
  message(271, 1, 2, 'Получить требования')
  message(305, 2, 1, 'Текст, условия, дата', true)
  note(365, 'Каталог скрывает неподтверждённые записи до новой сверки.')
  message(411, 0, 1, 'Ввести требования')
  message(478, 0, 1, 'Сопоставить с версией|SQL-запроса')
  message(532, 1, 0, 'SQL — есть пример|Docker — нет примера', true)
  message(567, 0, 1, 'Выбрать материалы')
  message(605, 1, 0, 'Черновик и ссылка', true)
  note(635, 'Студент сверяет текст и вложения снимка перед переходом.')
  message(687, 0, 3, 'Открыть страницу вакансии')
  frame(703, 882, 'alt', 'студент отправляет отклик и подтверждает его', 807, 'подтверждения нет')
  message(763, 0, 3, 'Отправить отклик на площадке')
  message(795, 0, 1, 'Подтвердить отправку')
  note(853, 'Qubit не фиксирует отправку. Практика доступна.')
  finish()
}

function learning() {
  const { message, frame, note, finish } = sequence('practice', 'Тренировка, отдельная проверка и учёт исходов',
    ['Студент', 'Qubit', 'Методист', 'Аналитик'], 831)
  message(97, 0, 1, 'Запросить тренировку')
  frame(110, 276, 'alt', 'студент приложил отзыв', 192, 'отзыва нет')
  message(180, 1, 0, 'Задание по отзыву', true)
  message(264, 1, 0, 'Задание по вакансии', true)
  note(308, 'Для контроля обе группы получают одинаковую задачу по направлению.')
  message(360, 0, 1, 'Запросить задачу')
  message(397, 1, 0, 'Новый реестр', true)
  frame(413, 577, 'opt', 'студент сдаёт работу')
  message(476, 0, 1, 'Сдать работу')
  message(532, 1, 2, 'Показать решение|без имени и группы')
  message(566, 2, 1, 'Балл и версия шкалы')
  frame(593, 694, 'loop', 'для каждого известного исхода отклика')
  message(673, 0, 1, 'Указать вид события|и дату')
  message(738, 3, 1, 'Запросить сравнение групп за период')
  message(781, 1, 3, 'Приглашения, выходы, оценки по кодам', true)
  note(809, 'Аналитик считает уникальных участников отдельно для К3, К6 и К8.')
  finish()
}

useCases()
classes()
application()
learning()
