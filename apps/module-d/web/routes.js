// Shared by the browser and the assistant. Route IDs identify views, never DOM
// selectors, URLs, scripts, submissions or arbitrary data-a actions.
globalThis.QubitRoutes = (() => {
  const sections = {
    jobs:'Вакансии', internships:'Стажировки', responses:'Мои отклики',
    portfolio:'Портфолио', practice:'Практика', events:'Мероприятия', companies:'Компании',
  }
  const views = {
    resume:['portfolio','Редактор резюме'],
    importCV:['portfolio','Импорт резюме'],
    newProject:['portfolio','Добавление проекта'],
    projects:['portfolio','Мои проекты'],
    calendar:['events','Календарь мероприятий'],
    eventList:['events','Список мероприятий'],
    eventFilters:['events','Фильтры мероприятий'],
    formula:['companies','Формула рейтинга'],
    exampleRank:['companies','Пример рейтинга'],
    actualRank:['companies','Рейтинг на сегодня'],
    manualJob:['jobs','Ручной ввод вакансии'],
    manualInternship:['internships','Ручной ввод стажировки'],
    exampleJobs:['jobs','Учебные вакансии'],
    exampleInternships:['internships','Учебные стажировки'],
  }
  const rows = {
    job:['jobs','ваканси'], internship:['internships','стажировк'],
    company:['companies','компани'], event:['events','мероприяти'],
    project:['portfolio','проект'], draft:['responses','отклик'],
  }
  const tools = {
    menu:'Боковое меню', settings:'Настройки', filters:'Фильтры вакансий и стажировок',
    chats:'Мои чаты', tools:'Инструменты и файлы', tabs:'Мои вкладки', windows:'Окна',
    expandWindow:'Развернуть текущее окно', restoreWindows:'Показать все открытые окна',
    nextWindow:'Следующее окно', prevWindow:'Предыдущее окно', back:'Назад',
    nextMonth:'Следующий месяц календаря', prevMonth:'Предыдущий месяц календаря',
  }
  const choices = {...sections,...tools}
  for(const [key,[,title]] of Object.entries(views))choices[key]=title
  function parse(value){
    if(typeof value!=='string')return
    const beside=value.startsWith('beside.')
    const key=beside?value.slice(7):value
    if(Object.hasOwn(sections,key))return {section:key,beside}
    if(Object.hasOwn(views,key))return {section:views[key][0],view:key,beside}
    if(!beside&&Object.hasOwn(tools,key))return {tool:key}
    const m=/^([a-z]+)\.([1-9]\d?)$/.exec(key)
    if(!m)return
    if(m[1]==='window'&&!beside&&+m[2]<=4)return {tool:'window',index:+m[2]-1}
    if(Object.hasOwn(rows,m[1]))return {section:rows[m[1]][0],view:m[1],index:+m[2]-1,beside}
  }

  const normalize=q=>q.toLowerCase().replaceAll('ё','е').replace(/[«»"!?.,]/g,' ')
    .replace(/\s+/g,' ').trim().replace(/^(?:кубит |пожалуйста )+/,'').replace(/ пожалуйста$/,'')
  const prefix=/^(?:открой(?:те)?|открыть|перейди(?:те)?|переведи(?: меня)?|перенеси(?: меня)?|переключи(?:сь| меня)?|покажи(?: мне)?|зайди|разверни|перейти|вернись|верни меня|выбери|запусти) /
  const besideWords=/(?:^| )(рядом(?: с (?:чатом|кубитом))?|сбоку|параллельно|в (?:новом|соседнем|отдельном|другом|дополнительном) окне)(?= |$)/g
  function customTitle(text){
    return text.replace(prefix,'').replace(/^(?:(?:в|на|к|вкладку|вкладке) )+/,'')
  }
  function destination(text){
    return text.replace(prefix,'').replace(besideWords,'').trim()
      .replace(/^(?:(?:в|к|на|во|мне|мою|мои|мой|мое|моим|моей|моему|раздел|разделу|вкладку|вкладке|вкладка|окно|окну|страницу|странице) )+/,'')
  }
  const names={
    jobs:/^ваканси(?:и|ям|ю|ях)$/,internships:/^стажиров(?:ки|ку|кам|ок|ке)$/,
    responses:/^(?:мои )?отклик(?:и|ам|ов)?$/,portfolio:/^портфолио$/,practice:/^практик[аеу]$/,
    events:/^(?:мероприяти|событи)(?:я|е|й|ям|ях)$/,companies:/^(компани(?:и|ю|ям|ях)|рейтинг(?: компаний)?|топ[ -]?10)$/,
    resume:/^(?:(?:конструктор|редактор|создание|редактирование|составление) )?резюме$/,
    importCV:/^импорт резюме$/,newProject:/^(?:форму )?(?:добавлени[ея] проекта|создани[ея] проекта|новый проект)$/,
    projects:/^проекты$/,calendar:/^календар[ью](?: (мероприятий|событий))?$/,
    eventList:/^список (?:мероприятий|событий)$/,eventFilters:/^фильтры (?:мероприятий|событий)$/,
    formula:/^(?:формул[уа]|расчет) (?:расчета )?рейтинга(?: компаний)?$/,
    exampleRank:/^(пример рейтинга|учебный рейтинг)$/,actualRank:/^рейтинг на сегодня$/,
    exampleJobs:/^учебные вакансии$/,exampleInternships:/^учебные стажировки$/,
    manualJob:/^(свою вакансию|ручной ввод вакансии)$/,manualInternship:/^(свою стажировку|ручной ввод стажировки)$/,
    menu:/^(?:боковое )?меню$/,tabs:/^(?:настройку )?вклад(?:ки|ок)$/,windows:/^(?:список )?ок(?:на|он)$/,
    settings:/^(?:настройки|настройкам|персонализацию)$/,filters:/^фильтры(?: вакансий| стажировок)?$/,
    chats:/^(чаты|историю чатов|список чатов)$/,tools:/^инструменты(?: и файлы)?$/,
    nextWindow:/^следующее окно$/,prevWindow:/^предыдущее окно$/,
    nextMonth:/^следующий месяц$/,prevMonth:/^предыдущий месяц$/,
  }
  const ordinals=['перв','втор','трет','четверт','пят','шест','седьм','восьм','девят','десят']
  const ordinal=/^([а-я]+?)(?:ый|ой|ий|ое|ее|ье|ую|ью|ая|е|ому|ему)$/
  const catalogQuery=/^покажи (?:мне )?(?:вакансии|стажировки|компании|мероприятия|события)(?:$| (?!рядом|сбоку|в (?:новом|соседнем|отдельном) окне))/
  function direct(q,section){
    const text=normalize(q).replace(/^в (портфолио|календаре|вакансиях|стажировках) /,'')
    if(/^(?:назад|вернись|вернись назад|верни меня назад|шаг назад|назад к списку)$/.test(text))return 'back'
    if(/^разверни (?:текущее |это )?окно$/.test(text))return 'expandWindow'
    if(/^(?:покажи все окна|восстанови окна|верни разделение)$/.test(text))return 'restoreWindows'
    if(!prefix.test(text)&&!/^((следующ|предыдущ)ее окно|(следующий|предыдущий) месяц)$/.test(text))return
    if(catalogQuery.test(text))return
    const name=destination(text).replace(/(?:^| )пожалуйста(?= |$)/g,'').trim()
    if(name==='фильтры'&&section==='events')return 'eventFilters'
    let id=Object.keys(names).find(key=>names[key].test(name))
    if(!id){
      const parts=name.replace(/^карточку /,'').replace(/^([а-я]+) (?:номер |№ *)?(\d+)$/,'$2 $1').split(' ')
      if(parts.length>2)return
      const ord=ordinal.exec(parts[0])?.[1]
      const n=ord?ordinals.indexOf(ord)+1:Number(parts[0])
      let row
      if(!parts[1]||/^карточк[уе]$/.test(parts[1]))row=Object.keys(rows).find(k=>rows[k][0]===section)
      else row=parts[1]==='окно'?'window':Object.keys(rows).find(k=>parts[1].startsWith(rows[k][1]))
      if(!row||!n)return
      id=row+'.'+n
    }
    const value=(text.replace(besideWords,'')!==text?'beside.':'')+id
    if(parse(value))return value
  }
  // An ordinary question, attachment or generated answer is not permission to move.
  function requested(q){
    const text=normalize(q)
    if(/(?:^| )(?:не|зачем|почему|объясни|расскажи|как|подскажи)(?: |$)|https?:|[<>]/.test(text))return false
    if(catalogQuery.test(text))return false
    return prefix.test(text)||/^(?:хочу (?:открыть|перейти|попасть|зайти|вернуться)|мне бы (?:в |попасть|открыть|перейти)|(?:можешь|можно|давай|помоги) (?:мне )?(?:открыть|перейти|попасть|вернуться|переключиться)|отведи|перекинь|направь|проводи)/.test(text)
  }
  return {parse,direct,choices,requested,normalize,destination,customTitle,isCommand:q=>prefix.test(normalize(q))}
})()
