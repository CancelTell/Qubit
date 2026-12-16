import {createHash} from 'node:crypto'
import {rank} from './logic.mjs'

// These examples never enter the imported jobs file. The names and terms are fictional.
const examples=[
  ['data','Стажёр-аналитик данных','Меридиан Логистика','SQL','Excel','Гибрид',20,
   'За 10 недель вы соберёте отчёт о задержках доставки. Нужно объединять таблицы заказов и рейсов, искать дубли и сверять итоги с диспетчером. Два дня в неделю в офисе. На отборе разберите небольшой набор данных и объясните выбор ключа.'],
  ['front','Стажёр по фронтенд-разработке','Бюро Северный пиксель','JavaScript','Git','Удалённо',16,
   'Команда разрабатывает личный кабинет студента. За 8 недель вы добавите форму записи, обработку сетевых ошибок и защиту от повторной отправки. Встречи с наставником по вторникам и четвергам. Для отбора подойдёт учебная страница с формой.'],
  ['qa','Стажёр по ручному тестированию','Сфера Билеты','Тестирование','DevTools','В офисе',20,
   'Проверяйте поиск сеансов и бронирование билетов в тестовой среде. Научитесь воспроизводить ошибки, оформлять отчёты и проверять исправления. Срок 12 недель, можно выбрать первую или вторую половину дня. На отборе составьте проверки фильтра дат.'],
  ['bi','Стажёр в отдел продуктовой аналитики','Тихая линия','SQL','Power BI','Удалённо',24,
   'За три месяца подготовьте вместе с наставником воронку от регистрации до первого заказа. Понадобятся группировки, соединения таблиц и умение объяснить расхождения в метриках. График согласуется с занятиями. Для отбора нужен пример запроса и вывод по результату.'],
  ['web','Стажёр-разработчик веб-сервисов','Контур маршрута','JavaScript','Node.js','В офисе',30,
   'В команде городской доставки вы доработаете обработку заявок и журнал статусов. Первые две недели отведены на знакомство с проектом и HTTP, затем разбор задач с наставником. Срок 4 месяца. Покажите пример работы с асинхронными запросами.'],
  ['test','Стажёр по тестированию мобильных приложений','Фактура Мобайл','Тестирование','Postman','Гибрид',16,
   'Проверьте сценарии записи к специалисту, отмены и переноса на другую дату. Составьте набор проверок для Android и iOS и опишите найденные дефекты. Срок 8 недель, одна очная встреча в неделю. На отборе объясните, как воспроизвести ошибку.'],
].map(([key,title,org,skill,nice,format,hours,desc])=>({
  id:'example-'+key,section:'internships',title,org,skill,nice,format,hours,desc,
  region:'Омск',experience:0,example:true,source:'Учебный пример',url:'',
}))

export function withInternships(jobs){
  return jobs.some(j=>j.section==='internships') ? jobs : [...jobs,...examples]
}

// Reproducible draw for the regional plan. Never fill moderator inputs or write to storage.
export function projection(list,events,weights){
  if (!list.length || events.some(e=>e.ids.length)) return null
  const plan=events.filter(e=>e.source==='План области' && e.status==='published')
  if (!plan.length) return null
  const day=plan.map(e=>e.end).sort().at(-1)
  const links={}
  const linked=plan.map(e=>{
    const seed=createHash('sha256').update('qubit-plan-v1/'+e.id).digest()
    const ids=[...new Set([seed.readUInt32BE(0),seed.readUInt32BE(4)].map(n=>list[n%list.length].inn))]
    links[e.id]=ids
    return {...e,ids}
  })
  return {day,links,companies:rank(list,linked,weights,day)}
}
