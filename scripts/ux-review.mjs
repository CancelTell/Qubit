import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'

const fonts = readFileSync('apps/module-d/web/fonts.css','utf8')
const cube = readFileSync('apps/module-d/web/listening.png').toString('base64')
const pageTitle = ['Вакансии','Портфолио','Сопоставление','Черновик','История отклика','Практика','Проверка','Аналитика']
const field = (label,value)=>`<div class="field"><small>${label}</small>${value}</div>`
const tick = '<i data-icon="check"></i>'
const action = (label)=>`<b class="action">${label} <i data-icon="external"></i></b>`
const line = (left,right)=>`<div class="line"><span>${left}</span><b>${right}</b></div>`
const columns = (left,right)=>`<div class="cols"><div>${left}</div><aside>${right}</aside></div>`
const pages = [
 ['З1','Стажировка в Омске','Студент переносит требования вручную, если источник временно недоступен.',
 columns('<h3>Добавить позицию вручную</h3>'+field('Должность','Стажёр по базам данных')+field('Компания и регион','Учебный архив · Омск')+field('Требования из объявления','SQL обязателен. Знакомство с Docker будет преимуществом.'),
 '<small>Источник недоступен</small><h2>Сохраните условия</h2><p>Проверьте ссылку и актуальность объявления перед отправкой.</p>'+field('Ссылка','https://example.org/demo/sql')+action('К выбору работы'))],
 ['З2','Мой вклад в проект','Студент может исправить описание и решить, какую версию приложить.',
 columns(field('Проект','Электронный архив')+field('Что я сделал','Написал запрос для поиска повторных записей по номеру документа.')+field('Как проверить','Загрузить 12 строк. После удаления дублей останется 10 номеров.'),
 '<small>SQL · версия 2</small><h2>Кто видит работу?</h2><p>Пока только вы. В отклик можно добавить отдельный пример.</p><p>'+tick+' Разрешаю выбрать для отклика</p>'+action('Сохранить версию'))],
 ['З3','Что показать работодателю','У примера есть способ проверки. Освоение навыка оценивается отдельно.',
 columns('<h3>Требования стажировки</h3>'+line('SQL · обязательно','Есть пример')+line('Docker · желательно','Нет примера')+line('Опыт работы','Не указан')+'<p>Пожелание по Docker не мешает откликнуться. Уточните требования к опыту на площадке.</p>',
 '<small>Выбранная работа</small><h2>Электронный архив</h2><p>SQL · версия 2</p><p>Повторы в реестре. Проверить результат можно на 12 строках.</p>'+action('Собрать черновик'))],
 ['З4','Черновик отклика','Переход открывает внешнюю площадку. Отправку подтверждает студент.',
 columns('<h3>Стажёр по базам данных</h3>'+field('Сопроводительное письмо','Здравствуйте! Я работал над электронным архивом. Написал SQL-запрос, который находит дубли по номеру, и проверил его на повторной загрузке.')+line(tick+' Электронный архив · версия 2','Открыть')+line('Статус','Черновик'),
 '<small>Последний шаг</small><h2>Отправьте на площадке</h2><p>Скопируйте письмо и приложите выбранную работу. После отправки вернитесь к истории.</p>'+action('Перейти к вакансии'))],
 ['З6','История отклика','Отсутствие ответа оставляет исход неизвестным. Практика доступна сразу.',
 columns('<h3>Стажёр по базам данных</h3>'+line('12 марта · 10:15','Сохранён черновик')+line('12 марта · 10:22','Открыта площадка')+line('12 марта · 10:30','Отправка подтверждена')+line('Ответ компании','Пока нет')+'<p>＋ Добавить приглашение, интервью или результат</p>',
 '<small>Следующий шаг · SQL</small><h2>Потренируйтесь</h2><p>Повторите выбор ключа. Если получили комментарий инженера, его можно учесть при подборе задачи.</p>'+action('Перейти к практике'))],
 ['З5','Самостоятельная работа','Для обеих групп действует одна задача. Подсказки из тренировки здесь скрыты.',
 columns('<h3>Реестр филиалов</h3><p>Оставьте по одной записи на документ. Номер уникален только внутри филиала.</p>'+line('Омск','Б-07')+line('Омск','Б-07')+line('Тара','Б-07')+line('Тара','Б-09'),
 '<small>Проверка навыка · SQL</small>'+field('Запрос','Введите решение для таблицы archive')+field('Объяснение','Опишите, как выбрали ключ и что проверили.')+action('Передать на проверку'))],
 ['З5','Проверка решения','Методист получает код работы без имени и группы. Пропуски учитываются отдельно.',
 columns('<h3>Работа 7F28 · SQL</h3>'+field('Решение','SELECT DISTINCT branch, doc_id FROM archive')+field('Объяснение','Одинаковый номер может принадлежать разным филиалам. Получилось три документа.')+line('Помощь при решении','Нет'),
 '<small>Общая шкала</small><h2>Оценка методиста</h2>'+line('Самостоятельно с объяснением','2')+line('С подсказкой','1')+line('Нет решения','0')+line('Пропуск','Отдельно')+action('Сохранить оценку'))],
 ['З6','Результаты двух групп','Учебный расчёт. В каждой группе по 50 человек, включая пропустивших проверку.',
 columns('<h3>Проверка навыка · SQL</h3>'+line('Qubit','30 из 50 · 60 %')+'<div class="bar"><div style="width:60%"></div></div>'+line('Контрольная группа','25 из 50 · 50 %')+'<div class="bar"><div style="width:50%"></div></div>'+line('Разница по К8','+10 п. п.')+'<p>Только самостоятельные решения с объяснением.</p>',
 '<small>Качество данных</small><h2>Условия сравнения</h2><p>Задача и шкала совпадают. Повторные приглашения одного студента учитываются один раз.</p><p>Для сравнения времени нужно проверить все сданные отклики.</p>')]
]
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({offline:true})
 await page.setContent(`<!doctype html><html lang="ru"><meta charset="utf-8"><style>${fonts}
 @page{size:1120px 790px;margin:0}*{box-sizing:border-box}body{margin:0;color:#191919;font:18px/1.48 G,Arial}
 section{width:1120px;height:790px;padding:27px 43px 30px;break-after:page}
 section:last-child{break-after:auto}header,nav,footer,.line{display:flex;align-items:center;justify-content:space-between}
 header,footer{font:17px Georgia,serif}header em{font-size:24px}main{margin:16px 0 19px;border:1px solid #bbb;height:644px;padding:18px 44px}
 nav{height:60px;font-size:14px}img{width:58px}nav b,b.action{font-weight:500;display:inline-block;background:#f4f4f4;padding:8px 16px;border-radius:10px;margin:0 2px}
 nav .chosen,b.action{background:#202020;color:white}nav strong{font:500 13px G;background:#eee;border-radius:30px;padding:12px}
 h1,h2{font:500 53px/1.08 C,Georgia;letter-spacing:-.03em;margin:28px 0}h2{font-size:34px;margin:14px 0}h3{font-weight:500;font-size:22px;margin:0 0 18px}
 .cols{display:grid;grid-template-columns:1.32fr 1fr;gap:46px}.field{border:1px solid #ddd;border-radius:12px;padding:12px 16px;margin-bottom:15px}
 small{display:block;color:#606060;font-size:14px;margin-bottom:5px}.line{padding:12px 0;border-bottom:1px solid #ddd;font-size:16px}.line b{font-weight:500}
 aside{background:#f8f8f8;border-radius:18px;padding:24px;align-self:start}aside .field{background:white}
 p{color:#454545;font-size:17px}b.action{font-size:16px;padding:13px 18px;margin:15px 0 0}svg{vertical-align:middle}.action svg{margin-left:10px}
 .bar{background:#f4f4f4;margin:14px 0;border-radius:10px}.bar div{background:#292929;height:10px;border-radius:10px}
 </style>${pages.map(([step,title,note,body],i)=>`<section><header><em>Qubit</em><b>Модуль В　 /　 ${step}　 /　 ${pageTitle[i]}</b></header>
 <main><nav><img src="data:image/png;base64,${cube}"><div>${(i<6?['Вакансии','Стажировки','Портфолио','Отклики','Практика']:['Проверка работ','Аналитика']).map((tab,j)=>`<b class="${j===[1,2,2,3,3,4,0,1][i]?'chosen':''}">${tab}</b>`).join('')}</div><strong>${i===6?'МД':i===7?'АН':'АК'}</strong></nav>
 <h1>${title}</h1><div class="content">${body}</div></main><footer><span>${note}</span><b>0${i+1} / 08</b></footer></section>`).join('')}`)
 await page.addScriptTag({path:'apps/module-d/web/icons.js'})
 await page.evaluate(async()=>{
  for (const icon of document.querySelectorAll('i[data-icon]'))
   icon.outerHTML=QubitIcons.svg(icon.dataset.icon,16)
  await document.fonts.ready
  for(const node of document.querySelectorAll('main,section'))if(node.scrollHeight>node.clientHeight)throw Error(node.innerText.slice(0,70))
 })
 await page.pdf({path:'docs/module-v/ux/Qubit-08.pdf',preferCSSPageSize:true,printBackground:true})
}finally{await browser.close()}
