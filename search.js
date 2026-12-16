globalThis.QubitSearch = (()=>{
  const samples = [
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

  samples.push({...samples[0],id:'remote-sql',title:'Помощник аналитика',org:'Вектор',format:'Удалённо',section:'jobs',desc:'Проверить поиск товаров и исключить повторы. Принимаем учебные проекты.'})
  for(const j of samples) Object.assign(j,{region:'Омск',source:'Учебный пример',
    hours:({sql:20,'remote-sql':20,web:16,frontend:40,qa:20})[j.id],
    experience:j.id==='analyst'?1:0})
  const tools=['searchVacancies','searchEvents','searchCompanies','explainRanking','suggestPractice','getPortfolioSummary','prepareDraft','compareRequirements','getVacancy','getEvent','navigate','previewPreferences']
  const routes={jobs:/ваканс/,internships:/стажиров/,portfolio:/портфоли/,practice:/практик/,responses:/отклик/,events:/календар|мероприяти|событи/,companies:/компани|рейтинг/,settings:/настройк/}
  const fields={skill:['SQL','JavaScript','Python','Тестирование','NoSQL'],format:['Удалённо','Гибрид','В офисе'],section:['jobs','internships'],audience:['школь','студ','взрос'],period:['week','month'],target:Object.keys(routes),index:[1,2,3]}
  const allowed={searchVacancies:['skill','format','section'],searchEvents:['audience','period'],getVacancy:['index'],getEvent:['index'],navigate:['target']}
  const valid=c=>!!c&&tools.includes(c.name)&&Object.keys(c).every(k=>['name','arguments'].includes(k))
    && !!c.arguments && typeof c.arguments==='object'&&!Array.isArray(c.arguments)
    && Object.entries(c.arguments).every(([k,v])=>allowed[c.name]?.includes(k)&&fields[k].includes(v))
    && (!['getVacancy','getEvent','navigate'].includes(c.name)||Object.keys(c.arguments).length===1)
  const functions=tools.map(name=>({name,description:({
    searchVacancies:'Подобрать работу или стажировку с учётом навыков и графика',searchEvents:'Найти образовательные события',searchCompanies:'Реестр компаний',explainRanking:'Объяснить баллы',suggestPractice:'Учебное упражнение',getPortfolioSummary:'Мои работы',prepareDraft:'Подготовить письмо',compareRequirements:'Сравнить требования',getVacancy:'Вариант по номеру',getEvent:'Событие по номеру',navigate:'Прямая просьба открыть экран',previewPreferences:'Предпросмотр настроек'
  })[name],parameters:{type:'object',properties:Object.fromEntries((allowed[name]||[]).map(k=>[k,{type:k==='index'?'integer':'string',enum:fields[k]}]))}}))
  const lower=x=>String(x).toLowerCase().replaceAll('ё','е')
  function range(day,period){
    const d=new Date(day)
    if(period==='week')d.setUTCDate(d.getUTCDate()+7-(d.getUTCDay()+6)%7)
    else d.setUTCMonth(d.getUTCMonth()+1,1)
    const from=d.toISOString().slice(0,10)
    if(period==='week')d.setUTCDate(d.getUTCDate()+6)
    else d.setUTCMonth(d.getUTCMonth()+1,0)
    return {from,to:d.toISOString().slice(0,10)}
  }
  function turn(message,m,s,plan){
    const t=lower(message), p=valid(plan)?plan:null, args=p?.arguments||{}
    const reply=(text,emotion='focused',cards=[],actions=[])=>({text:s.prefs?.short?text.split('. ')[0]:text,emotion,cards,actions,requiresConfirmation:false})
    const link=(target,text)=>reply(text,'focused',[],[{type:'navigate',target}])
    const missing=()=>reply('Такого варианта в последней подборке нет.','unsure')
    if(/одобри|модератор|выдай|пароль|измени роль|секрет|опубликуй/.test(t))return reply('В чате это действие недоступно.','unsure')
    if(/начать заново|начнем заново/.test(t)){
      for(const k of Object.keys(m))delete m[k]
      return reply('Начнём заново. Какие условия важны?','listening')
    }
    const route=Object.keys(routes).find(k=>routes[k].test(t))
    if(/^(пожалуйста,? )?(открой|перейди|переведи|покажи раздел|переключи)/.test(t)&&route)return link(route,'Открыть раздел')
    if(/привет|что ты умеешь/.test(t))return reply('Помогу найти стажировку, проверить требования и описать свою работу.','surprised')
    if(/как|формул|почему/.test(t)&&/рейтинг|балл/.test(t)||p?.name==='explainRanking')
      return link('formula','Учитываем опубликованные события до сегодняшнего дня. Каждый из семи показателей делим на его максимум, умножаем на вес и переводим сумму в шкалу 0–100. При равенстве сравниваем число событий за год, затем ИНН. Нулевые баллы не говорят о качестве работодателя.')
    if(/делал поиск|поиск в командном|моя часть/.test(t))return link('contribution','Опиши только свою часть проекта. Учебная работа не заменяет обязательный коммерческий стаж.')
    if(/ответа пока нет|перешел на сайт|отправил|отказ/.test(t))return link('responses','Переход не подтверждает отправку. Отметь её в «Моих откликах», если отправил письмо. Без ответа исход неизвестен. Пока можно потренироваться.')
    if(/задач|упражнен|практик|подсказк/.test(t)||p?.name==='suggestPractice')return link('practice','Проверь поиск на пустом каталоге, товарах с одинаковым названием и повторяющихся записях. Затем попробуй новый набор.')
    if(/портфоли/.test(t)||p?.name==='getPortfolioSummary')return link('portfolio','Личный вклад и версии работ доступны на этом устройстве.')
    if(/отклик/.test(t)||p?.name==='prepareDraft')return link(m.last?.[0]?.type==='vacancy'?'draft':'responses','Проверь требования и выбери пример для письма. Отправка вручную.')
    if(/сравни.*требован/.test(t)||p?.name==='compareRequirements')return link('jobs','Проверь обязательные требования отдельно от желательных. Учитывай указанный стаж.')
    const index=/втор/.test(t)&&!/курс/.test(t)?2:/трет/.test(t)?3:/перв.*вариант/.test(t)?1:args.index
    const list={vacancy:s.jobs,event:s.events,company:s.companies}
    const lookup=c=>c&&list[c.type]?.find(x=>String(x.inn||x.id)===c.id)
    if(index){
      const c=m.last?.[index-1], x=lookup(c)
      if(!x)return missing()
      return reply(c.type==='vacancy'?'Вариант '+index+' · '+x.org+'. Обязательно — '+x.skill+', желательно — '+(x.nice||'не указано')+'. '+conditions(x)+'. Оснований считать его лучше без сравнения условий нет.':x.title||x.name,'focused',[c])
    }
    const event=/мероприяти|календар|событи|школьник|следующ.*(недел|месяц)/.test(t)||p?.name==='searchEvents'
    const company=/компани|рейтинг|организац|инн|\d{10}/.test(t)||p?.name==='searchCompanies'
    const skill=fields.skill.find(v=>v==='Тестирование'?/тестир/.test(t):new RegExp('\\b'+lower(v)+'\\b').test(t))||args.skill
    const format=/удален|дистанцион|без поездок/.test(t)?'Удалённо':/офис/.test(t)?'В офисе':/гибрид/.test(t)?'Гибрид':args.format
    const more=/остальн|еще вариант/.test(t)
    const type=more?m.type:event?'event':company?'company':skill||format||/стажир|ваканс|работ|час|аналитик|разработ|опыта/.test(t)||p?.name==='searchVacancies'?'vacancy':null
    if(!type)return reply('Уточни запрос, например «Стажировка SQL».','unsure')
    if(m.type!==type)Object.assign(m,{type,filters:type==='vacancy'?{...(s.prefs?.skill?{skill:s.prefs.skill}:{}),...(s.prefs?.hours?{hours:s.prefs.hours}:{}),...(s.prefs?.region?{region:lower(s.prefs.region)}:{})}:{},last:[]})
    const f=m.filters
    let rows=list[type],summary='',unknown=0
    if(type==='vacancy'){
      if(skill&&/стажир|ваканс/.test(t)&&!f.strictFormat)delete f.format
      if(/стажир/.test(t))f.section='internships'
      else if(/ваканс/.test(t))f.section='jobs'
      else if(args.section&&!f.section)f.section=args.section
      if(skill)f.skill=skill
      if(format){f.format=format;f.strictFormat=/только|без поездок/.test(t)||!!f.strictFormat}
      if(/убери гибрид|без гибрид/.test(t)){delete f.format;f.noHybrid=true}
      if(/люб(ой|ого) формат/.test(t)){delete f.format;delete f.noHybrid}
      const h=t.match(/(\d{1,2})\s*час/)
      if(h)f.hours=+h[1]
      if(/без опыта|нет опыта/.test(t))f.noExperience=true
      if(/аналитик|разработ/.test(t))f.direction=t.match(/аналитик|разработ/)[0]
      if(/омск/.test(t))f.region='омск'
      rows=rows.filter(x=>{
        if(f.section&&x.section!==f.section||f.skill&&x.skill!==f.skill||f.direction&&!lower(x.title).includes(f.direction)
          ||f.region&&!lower(x.region).includes(f.region)||f.format&&x.format!==f.format||f.noHybrid&&!['Удалённо','В офисе'].includes(x.format))return false
        if(f.hours!=null&&x.hours==null||f.noExperience&&x.experience==null){unknown++;return false}
        return !(x.hours>f.hours||f.noExperience&&x.experience>0)
      }).sort((a,b)=>Number(b.skill===f.skill)-Number(a.skill===f.skill)||Number(!!b.url)-Number(!!a.url)||String(b.published||'').localeCompare(a.published||''))
      summary=[f.skill,f.format,f.hours!=null?f.hours+' ч/нед. максимум':'',unknown?'Неясные условия у '+unknown+' позиций, они исключены.':''].filter(Boolean).join(' · ')
    }else if(type==='event'){
      const aud=t.match(/школь|студ|взрос/)?.[0]||args.audience
      if(aud)f.audience=aud
      const period=/недел/.test(t)?'week':/месяц/.test(t)?'month':args.period
      if(period)Object.assign(f,range(s.day,period))
      const rx={школь:/школь|школ|кл\.|общеобразоват/,студ:/студ|поо|вуз/,взрос:/взрос|специалист/}[f.audience]
      rows=rows.filter(x=>(!rx||rx.test(lower(x.aud)))&&(!f.from||x.end>=f.from&&x.start<=f.to)&&(!skill||lower([x.title,x.desc]).includes(lower(skill))))
      summary=f.from?f.from+' — '+f.to:''
    }else{
      const term=t.match(/\d{10}/)?.[0]||t.replace(/найди|покажи|компани[а-я]*|рейтинг|топ|организаци[а-я]*/g,'').trim()
      rows=rows.filter(x=>lower(x.name+x.inn).includes(term))
      if(rows[0]?.score===0)summary='У всех найденных компаний ноль баллов. Порядок технический.'
    }
    m.offset=more?(m.offset||0)+3:0
    m.last=rows.slice(m.offset,m.offset+3).map(x=>({type,id:String(x.inn||x.id)}))
    return reply([summary,m.last.length?'Найдено вариантов — '+rows.length+'.':'Точных совпадений нет. Попробуй изменить одно условие.'].filter(Boolean).join(' '),m.last.length?'happy':'unsure',m.last,rows.length>m.offset+3?[{type:'navigate',target:'more'}]:[])
  }
  function conditions(x){return [x.format,x.hours?x.hours+' ч/нед.':'график не указан',x.experience==null?'стаж не указан':x.experience?'стаж от '+x.experience+' г.':'без опыта'].join(' · ')}
  return {turn,samples,conditions,tools,functions,valid}
})()
