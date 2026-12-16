globalThis.QubitSearch = (()=>{
  const routes={jobs:/ваканс/,internships:/стажиров/,portfolio:/портфоли/,practice:/практик/,responses:/отклик/,events:/календар|мероприяти|событи/,companies:/компани|рейтинг/,settings:/настройк/}
  const fields={skill:['SQL','JavaScript','Python','Тестирование','NoSQL'],format:['Удалённо','Гибрид','В офисе'],section:['jobs','internships'],audience:['школь','студ','взрос']}
  // The client owns the cursor. Only primitive search criteria and public identifiers travel with a turn.
  function context(input) {
    if(!['event','company','vacancy'].includes(input?.type))return {}
    const f=input.filters||{}, filters={}
    for(const k of ['skill','format','section','audience'])if(fields[k].includes(f[k]))filters[k]=f[k]
    for(const k of ['strictFormat','noExperience','noHybrid'])if(f[k]===true)filters[k]=true
    if(Number.isInteger(f.hours)&&f.hours>=0&&f.hours<=99)filters.hours=f.hours
    if(f.region==='омск')filters.region=f.region
    if(['аналитик','разработ'].includes(f.direction))filters.direction=f.direction
    for(const k of ['from','to'])if(typeof f[k]==='string'&&/^\d{4}-\d\d-\d\d$/.test(f[k]))filters[k]=f[k]
    if(typeof f.term==='string')filters.term=f.term.slice(0,100)
    const last=Array.isArray(input.last)?input.last.slice(0,3)
      .filter(c=>c?.type===input.type&&typeof c.id==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(c.id))
      .map(({type,id})=>({type,id})):[]
    return {type:input.type,filters,last,offset:Number.isInteger(input.offset)&&input.offset>=0&&input.offset<=3000?input.offset:0}
  }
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
  function turn(message,m,s){
    const t=lower(message)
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
    if(/^(привет|здравствуй(те)?|что ты умеешь)[!?. ]*$/.test(t))return reply('Помогу найти стажировку, проверить требования и описать свою работу.','surprised')
    if(/как|формул|почему/.test(t)&&/рейтинг|балл/.test(t))
      return link('formula','Учитываем опубликованные события до сегодняшнего дня. Каждый из семи показателей делим на его максимум, умножаем на вес и переводим сумму в шкалу 0–100. При равенстве сравниваем число событий за год, затем ИНН. Нулевые баллы не говорят о качестве работодателя.')
    if(/делал поиск|поиск в командном|моя часть/.test(t))return link('contribution','Опиши только свою часть проекта. Учебная работа не заменяет обязательный коммерческий стаж.')
    if(/ответа пока нет|перешел на сайт|отправил|отказ/.test(t))return link('responses','Переход не подтверждает отправку. Отметь её в «Моих откликах», если отправил письмо. Без ответа исход неизвестен. Пока можно потренироваться.')
    if(/задач|упражнен|практик|подсказк/.test(t))return link('practice','В «Практике» есть задания по SQL, JavaScript и тестированию. Опиши свою цель или выбери блоки. После задания можно добавить решение в портфолио.')
    if(/портфоли/.test(t))return link('portfolio','Личный вклад и версии работ доступны на этом устройстве.')
    if(/отклик/.test(t))return link(m.last?.[0]?.type==='vacancy'?'draft':'responses','Проверь требования и выбери пример для письма. Отправка вручную.')
    if(/сравни.*требован/.test(t))return link('jobs','Проверь обязательные требования отдельно от желательных. Учитывай указанный стаж.')
    const index=/втор/.test(t)&&!/курс/.test(t)?2:/трет/.test(t)?3:/перв.*вариант/.test(t)?1:null
    const list={vacancy:s.jobs,event:s.events,company:s.companies}
    const lookup=c=>c&&list[c.type]?.find(x=>String(x.inn||x.id)===c.id)
    if(index){
      const c=m.last?.[index-1], x=lookup(c)
      if(!x)return missing()
      return reply(c.type==='vacancy'?'Вариант '+index+' · '+x.org+'. Обязательно — '+x.skill+', желательно — '+(x.nice||'не указано')+'. '+conditions(x)+'. Оснований считать его лучше без сравнения условий нет.':x.title||x.name,'focused',[c])
    }
    const event=/мероприяти|календар|событи|школьник|следующ.*(недел|месяц)/.test(t)
    const company=/компани|рейтинг|организац|инн|\d{10}/.test(t)
    const skill=fields.skill.find(v=>v==='Тестирование'?/тестир/.test(t):new RegExp('\\b'+lower(v)+'\\b').test(t))
    const format=/удален|дистанцион|без поездок/.test(t)?'Удалённо':/офис/.test(t)?'В офисе':/гибрид/.test(t)?'Гибрид':null
    const more=/остальн|еще вариант/.test(t)
    const type=more?m.type:event?'event':company?'company':skill||format||/стажир|ваканс|работ|час|аналитик|разработ|опыта/.test(t)?'vacancy':null
    if(!type)return reply('Уточни запрос, например «Вакансии SQL» или «События для студентов».','unsure')
    if(m.type!==type)Object.assign(m,{type,filters:type==='vacancy'?{...(s.prefs?.skill?{skill:s.prefs.skill}:{}),...(s.prefs?.hours?{hours:s.prefs.hours}:{}),...(s.prefs?.region?{region:lower(s.prefs.region)}:{})}:{},last:[]})
    const f=m.filters
    let rows=list[type],summary='',unknown=0
    if(type==='vacancy'){
      if(skill&&/стажир|ваканс/.test(t)&&!f.strictFormat)delete f.format
      if(/стажир/.test(t))f.section='internships'
      else if(/ваканс/.test(t))f.section='jobs'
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
        if(f.section&&x.section!==f.section||f.skill&&lower(x.skill)!==lower(f.skill)||f.direction&&!lower(x.title).includes(f.direction)
          ||f.region&&!lower(x.region).includes(f.region)||f.format&&x.format!==f.format||f.noHybrid&&!['Удалённо','В офисе'].includes(x.format))return false
        if(f.hours!=null&&x.hours==null||f.noExperience&&x.experience==null){unknown++;return false}
        return !(x.hours>f.hours||f.noExperience&&x.experience>0)
      }).sort((a,b)=>Number(b.skill===f.skill)-Number(a.skill===f.skill)||Number(!!b.url)-Number(!!a.url)||String(b.published||'').localeCompare(a.published||''))
      summary=[f.skill,f.format,f.hours!=null?f.hours+' ч/нед. максимум':'',unknown?'Неясные условия у '+unknown+' позиций, они исключены.':''].filter(Boolean).join(' · ')
    }else if(type==='event'){
      const aud=t.match(/школь|студ|взрос/)?.[0]
      if(aud)f.audience=aud
      const period=/недел/.test(t)?'week':/месяц/.test(t)?'month':null
      if(period)Object.assign(f,range(s.day,period))
      if(skill)f.skill=skill
      const rx={школь:/школь|школ|кл\.|общеобразоват/,студ:/студ|поо|вуз/,взрос:/взрос|специалист/}[f.audience]
      rows=rows.filter(x=>(!rx||rx.test(lower(x.aud)))&&(!f.from||x.end>=f.from&&x.start<=f.to)&&(!f.skill||lower([x.title,x.desc]).includes(lower(f.skill))))
      summary=f.from?f.from+' — '+f.to:''
    }else{
      if(!more)f.term=t.match(/\d{10}/)?.[0]||t.replace(/найди|покажи|компани[а-я]*|рейтинг|топ[- ]?(10)?|организаци[а-я]*|лучши[а-я]*|ит[- ]|омск[а-я]*/g,'').trim().slice(0,100)
      const term=f.term||''
      rows=rows.filter(x=>lower(x.name+x.inn).includes(term))
      if(rows[0]?.score===0)summary='У всех найденных компаний ноль баллов. Порядок технический.'
    }
    if(type==='vacancy'&&f.section==='internships'&&!s.jobs.some(x=>x.section==='internships')){
      m.last=[]
      m.offset=0
      return link('jobs','Стажировок в текущей подборке нет. Можно посмотреть вакансии или добавить условия стажировки вручную.')
    }
    m.offset=more?(m.offset||0)+3:0
    m.last=rows.slice(m.offset,m.offset+3).map(x=>({type,id:String(x.inn||x.id)}))
    return reply([summary,m.last.length?'Найдено вариантов — '+rows.length+'.':'Точных совпадений нет. Попробуй изменить одно условие.'].filter(Boolean).join(' '),m.last.length?'happy':'unsure',m.last,rows.length>m.offset+3?[{type:'navigate',target:'more'}]:[])
  }
  function conditions(x){return [x.format,x.hours?x.hours+' ч/нед.':'график не указан',x.experience==null?'стаж не указан':x.experience?'стаж от '+x.experience+' г.':'без опыта'].join(' · ')}
  return {turn,conditions,context}
})()
