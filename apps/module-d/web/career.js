// Private, tab-local learning samples. No portfolio is sent to the event registry.
const career = (() => {
  const tabs = ['jobs', 'internships', 'portfolio', 'practice', 'responses']
  const key = () => 'qubit-career-v1/' + (S.demo?'training/':'') + (S.user?.login ? 'account/' + S.user.login : 'guest')
  const read = () =>
    JSON.parse(
      sessionStorage.getItem(key()) || '{"works":[],"manual":[],"drafts":{},"attempts":[]}',
    )
  const save = (data) => sessionStorage.setItem(key(), JSON.stringify(data))
  const all = () => [...read().manual, ...S.jobs]
  const get = (id) => all().find((j) => j.id === id) || learning.jobs().find(j=>j.id===id)
  const example = (skill) => read().works.find((w,i,all) => low(w.skill) === low(skill) && all.findIndex(x=>x.id===w.id)===i)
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
  const send = (text, icon) => submit(text, icon)
  const row = (a, title, note) =>
    '<button type="button" class="row" data-a="' +
    a +
    '"><span>' +
    esc(title) +
    '<small>' +
    esc(note) +
    '</small></span>' + QubitIcons.svg('external',17,'row-arrow') + '</button>'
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
  const link = (j) => row('position:' + j.id, j.title, j.org + ', ' + j.skill + ', ' + j.format+(j.example?' · Учебный пример':''))
  let current,
    search = '',
    format = ''
  let priorSection, useExamples=false, linked
  let syncing
  function syncLabel(){
    const {failed,checkedAt,running}=S.jobSync
    if(running||syncing===S)return 'Обновляем…'
    if(failed.length)return 'Часть источников недоступна'
    return checkedAt?'Проверено '+new Date(checkedAt).toLocaleString('ru-RU',{
      day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Проверить источники'
  }
  async function updateInternships(manual){
    const snapshot=S
    if(syncing===snapshot)return
    syncing=snapshot
    const previous=snapshot.jobSync.checkedAt
    const button=$('[data-a=syncInternships]')
    button.disabled=true
    button.setAttribute('aria-busy','true')
    $('#syncStatus').textContent=syncLabel()
    let message,updated=false
    try{
      for(let attempt=0;attempt<32;attempt++){
        const data=await call('v1/internships',{refresh:manual&&attempt===0})
        if(snapshot!==S)return
        if(!Array.isArray(data.jobs)||!data.jobSync)throw Error()
        if(!data.jobSync.running){
          snapshot.jobs=data.jobs
          snapshot.jobSync=data.jobSync
          cachePublicState(snapshot)
          updated=true
          const {failed,checkedAt}=data.jobSync
          if(failed.length)message='Не удалось обновить '+failed.join(', ')+'. Сохранены доступные объявления.'
          else if(manual)message=previous===checkedAt?'Показана последняя подборка. Новая проверка доступна через две минуты после предыдущей.':'Стажировки обновлены'
          break
        }
        await new Promise(resolve=>setTimeout(resolve,attempt<3?850:2200))
      }
      if(!updated)throw Error()
    }catch{
      message='Не удалось обновить стажировки. Попробуйте ещё раз позже.'
      snapshot.jobSync.running=false
    }finally{
      if(syncing===snapshot)syncing=undefined
      if(snapshot===S&&tab==='internships'){
        const active=document.activeElement, input=$('#jobSearch')
        const top=$('#options')?.scrollTop||0
        const range=active===input?[input.selectionStart,input.selectionEnd]:null
        if(updated){
          positions('internships')
          $('#options').scrollTop=top
          if(range){
            $('#jobSearch').focus({preventScroll:true})
            $('#jobSearch').setSelectionRange(...range)
          }else if(manual&&!modal.open&&document.activeElement===document.body){
            $('[data-a=syncInternships]').focus({preventScroll:true})
          }
          QubitMotion.appear($('#options'),3)
        }else{
          const retry=$('[data-a=syncInternships]')
          retry.disabled=false
          retry.removeAttribute('aria-busy')
          $('#syncStatus').textContent=syncLabel()
        }
        if(message)notice(message)
      }
    }
  }
  function positions(section) {
    if (section !== priorSection) {search = '';format = '';priorSection = section;useExamples=false}
    const base=all().filter(j=>j.section===section)
    const actual=base.filter(j=>!j.example)
    const examples=base.filter(j=>j.example)
    for(const j of learning.jobs().filter(j=>j.section===section)){
      if(!examples.some(x=>x.team===j.team))examples.push(j)
    }
    const live=section==='internships'&&S.jobSync
    const training=examples.length>0&&(useExamples||(!actual.length&&!live))
    const list=training?examples:actual
    const rules=QubitSettings.filters(preferences.read())
    const sources=(actual.length||live)&&examples.length?'<div class="catalog-sources" role="group" aria-label="Источник позиций">'+
      btn('source:actual','Объявления · '+actual.length,training?'':'dark',null,'Объявления')+
      btn('source:examples','Учебные примеры · '+examples.length,training?'dark':'',null,'Примеры')+'</div>':''
    const spinner=live&&(S.jobSync.running||syncing===S)
    const update=live?'<small id="syncStatus" role="status">'+esc(syncLabel())+'</small>'+
      '<button class="catalog-refresh" data-a="syncInternships" type="button" aria-label="Обновить стажировки" title="Обновить стажировки"'+
      (spinner?' disabled aria-busy="true"':'')+'>'+QubitIcons.svg('rotate',20)+'</button>':''
    wrap(
      section === 'jobs' ? 'Вакансии' : 'Стажировки',
      update,
      '<div class="catalog-actions">'+sources+'<div class="catalog-tools">'+
      btn('manual','Ввести требования вручную','','draw','Ввести вручную')+
      btn('responses','Мои отклики','','mail','Отклики')+'</div></div>'+
      (training?'<p class="sample-note">Учебные примеры. Компании и условия вымышлены. Можно разобрать отбор, выполнить практику и сохранить черновик без отправки.</p>':'')+
      '<div class="jobFilters"><input id="jobSearch" aria-label="Поиск позиций" placeholder="Должность, навык, компания" value="' +
        esc(search) +
        '"><select id="format" aria-label="Формат работы"><option value="">Любой формат</option><option>В офисе</option><option>Удалённо</option><option>Гибрид</option></select>'+preferences.filterButton()+'</div><div class="careerColumns"><div id="options"></div><div id="position"></div></div>',
    )
    if(live){
      $('[data-a=syncInternships]').onclick=()=>updateInternships(true)
      if(S.jobSync.running)void updateInternships(false)
    }
    document.querySelectorAll('.catalog-sources button').forEach(button=>{
      button.setAttribute('aria-pressed',String(button.classList.contains('dark')))
      button.onclick=()=>{
        if(button.classList.contains('dark'))return
        useExamples=button.dataset.a==='source:examples'
        search=format=''
        current=undefined
        QubitMotion.swap(()=>positions(section))
      }
    })
    const draw = () => {
      const items = list.filter(
        (j) =>
          QubitSettings.matches(j,rules) &&
          has([j.title, j.org, j.skill, j.nice, j.desc, j.schedule, j.result, j.screening, j.region, j.source], search.trim()) &&
          (!format || j.format === format),
      )
      const team = training && get(current)?.team
      // A deep link may target a position outside the saved filters. Keep that detail separate.
      const direct = linked && list.find(item=>item.id===linked && !items.includes(item))
      linked = undefined
      const j = direct || items.find(j=>j.id===current) || (team&&items.find(j=>j.team===team)) || items[0]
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
              ', '+esc(x.region||'Ваш регион')+' · '+esc(x.source||'Ваша запись')+'</small><h3>' +
              esc(x.title) +
              '</h3><small>' +
              esc(x.format==='Не указан'?'Формат не указан':x.format) +
              ', ' +
              esc(x.skill) +
              (x.hours?' · '+esc(x.hours)+' ч/нед.':'')+
              (x.salary?'</small><strong class="role-pay">'+esc(x.salary)+'</strong>':
              x.example&&x.pay?'</small><strong class="role-pay">'+esc(x.pay.toLocaleString('ru-RU'))+' ₽/мес.</strong>':'</small>')+
              '</button>',
          )
          .join('') || (list.length ? '<p>Подходящих позиций нет. Измените условия поиска.</p>' + btn('clearFilters','Сбросить фильтры') :
            '<p>'+(spinner?'Загружаем стажировки…':(section==='internships'?'Стажировок пока нет.':'Вакансий пока нет.')+' Можно добавить требования и ссылку на объявление вручную.')+'</p>'+
            (section==='internships'?btn('jobs','Посмотреть вакансии'):''))
      const reset=$('[data-a=clearFilters]')
      if(reset)reset.onclick=()=>{
        search=format=''
        if(Object.values(rules).some(Boolean))preferences.clearFilters()
        else positions(section)
      }
      if (!j) {
        $('#position').innerHTML = ''
        return
      }
      current = j.id
      const w = example(j.skill)
      $('#position').innerHTML =
        '<article class="box stack"><small>' +
        (direct?'Открыто вне выбранных фильтров<br>':'')+esc(j.org) +
        ', ' +
        esc(j.source||'Ваша запись')+(j.region&&j.region!==j.format?' · '+esc(j.region):'')+' · '+esc(QubitSearch.conditions(j,false))+
        (j.checked?'<br>'+(/^\d{4}-\d{2}-\d{2}$/.test(j.published)?'Публикация '+esc(fmt(j.published))+' · ':'')+'Проверено '+esc(fmt(j.checked)):'') +
        '</small><h2>' +
        esc(j.title) +
        '</h2>'+(j.salary?'<strong>'+esc(j.salary)+'</strong>':'')+'<p>' +
        esc(j.desc) +
        '</p>'+learning.jobDetails(j)+'<div class="between"><strong>' +
        esc(j.skill) +
        '</strong><small>' + (j.source&&!j.example?'По тексту объявления':'Обязательно') + '</small></div>' +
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
          : j.skill==='Уточните у работодателя' ? '<p>Сверьте требования с объявлением и выберите работу для отклика.</p>' : '<p>Покажите на примере работы, как вы применяли ' + esc(j.skill) + '.</p>') +
        '</div><div class="line position-tools">' +
        (j.url ? '<a target="_blank" rel="noopener noreferrer" aria-label="Открыть объявление" href="' + esc(j.url) + '">' +
          buttonLabel('Открыть объявление','Открыть') + QubitIcons.svg('external',16,'link-arrow') + '</a>' : '') +
        btn('draft:' + j.id, j.example?'Учебный отклик':'Собрать отклик', 'dark', 'mail', j.example?'':'Отклик') +
        btn(w ? 'revise:' + w.id : 'addWork', w ? 'Изменить пример' : 'Добавить свой пример', '', w?'draw':'plus', 'Пример') +
        btn('train:' + j.id, 'К практике', 'bare', 'practice', 'Практика') +
        '</div>'+learning.related(j)+'</article>' + btn('backToPositions','К списку', 'backPositions')
      $('.backPositions').onclick=()=>{
        const active=$('#options .selected')
        active?.focus({preventScroll:true})
        active?.scrollIntoView({block:'center',behavior:QubitMotion.enabled()?'smooth':'instant'})
      }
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
    const data=read(), works=data.works, positions=all()
    const matches=[...positions,...learning.jobs().filter(j=>!positions.some(x=>x.team===j.team&&x.section===j.section))]
    const activeId=data.plan?.steps[data.plan.index]?.attempt
    const nextWork=path.nextTopic(data)!==undefined && data.attempts.find(a=>a.id===activeId)?.workId
    wrap(
      'Портфолио',
      btn('responses', 'Мои отклики') + btn('addWork', 'Добавить работу', 'dark'),
      (S.learning?'<div class="portfolio-sample">'+btn('portfolioSample:0','Посмотреть образцы работ','','cards')+'</div>':'')+
      (works.length
        ? works
            .filter((x, i) => works.findIndex((y) => y.id === x.id) === i)
            .map(
              (w) =>
                '<article class="box stack"><div class="between"><small>' +
                esc([w.skill,w.date,w.role].filter(Boolean).join(' · ')) +
                ', Версия ' +
                w.version +
                '</small>' +
                '<div class="line">' + btn('revise:' + w.id, 'Изменить') + btn('removeWork:' + w.id, 'Удалить','bare') + '</div>' +
                '</div><h2>' +
                esc(w.project) +
                '</h2><div><strong>Мой вклад</strong><p>' +
                esc([w.task,w.contribution,w.result].filter(Boolean).join(' · ')) +
                '</p></div><div><strong>Как проверить</strong><p>' +
                esc(w.check) +
                '</p></div>' +
                (w.code ? '<pre>' + esc(w.code) + '</pre>' : '') +
                '<div class="line">' +
                btn('previewWork:' + w.id, 'Предпросмотр', '', 'preview', 'Просмотр') +
                (w.id===nextWork ? btn('continuePlan','Следующий блок','dark','forward','Дальше') : btn(
                  'practiceSkill:' + w.id,
                  'Перейти к практике',
                  'dark', 'practice', 'К практике',
                )) +
                '</div>' +
                matches
                  .filter((j) => low(j.skill) === low(w.skill))
                  .map(link)
                  .join('') +
                '</article>',
            )
            .join('')
        : '<article class="box stack"><h2>Что в проекте сделали вы?</h2><p>Опишите свою часть работы и способ проверить результат. Например, приложите SQL-запрос, который находит дубли в реестре.</p><div class="line">' +
            btn('addWork', 'Описать свой проект', '', 'plus', 'Мой проект') + btn('practice','Начать с практики','bare','practice','К практике') +
            '</div></article>'),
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
          w.skill || (get(current)?.skill==='Уточните у работодателя'?'':get(current)?.skill || 'SQL'),
          'text',
          'required maxlength="60"',
        ) +
        field('role','Моя роль',w.role)+field('task','Личная задача',w.task)+field('result','Результат',w.result)+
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
      const code = $('#example textarea[name=code]')
      const value = await f.text()
      if (value.length > 2500) return error(Error('Выберите фрагмент до 2 500 символов'))
      code.value = value
      fitTextarea(code)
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
            'Здравствуйте! Меня интересует позиция «' + j.title + '».'+
            (j.example&&j.screening?' Хочу узнать больше о работе команды «'+j.org+'» и обсудить задание для отбора.':''),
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
        (j.example&&j.screening?'<div class="evidence"><b>Задание для отбора</b><p>'+esc(j.screening)+'</p></div>'+
          fieldText('exercise','Ваш ответ, по желанию',d?.exercise,false):'')+
        (j.example?'<small>Учебный отклик. Письмо останется в этой вкладке, отправка недоступна.</small>':
          '<small>Письмо сохранится у вас. Отправка на площадке выполняется вручную.</small>') +
        send('Сохранить черновик') +
        '</form>',
    )
  }
  const letter=d=>d.body+(d.exercise?'\n\n'+d.job.screening+'\n'+d.exercise:'')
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
                esc(j.skill) + (j.example?' · Учебный пример':'') +
                '</small><h2>' +
                esc(j.title) +
                '</h2><p>' +
                esc(d.body) +
                '</p>' +
                (d.exercise?'<div class="evidence"><b>'+esc(j.screening)+'</b><p>'+esc(d.exercise)+'</p></div>':'')+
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
                btn('copy:' + j.id, j.example?'Копировать':'Скопировать текст') +
                btn('download:' + j.id, 'Скачать') +
                (j.url
                  ? '<a rel="noopener noreferrer" target="_blank" href="' +
                    esc(j.url) +
                    '">Перейти к вакансии' + QubitIcons.svg('external',16,'link-arrow') + '</a>'
                  : j.example ? btn('position:'+j.id,'К условиям') : '<small>У этой записи нет ссылки на площадку</small>') +
                '</div>' +
                (j.example
                  ? '<strong>Учебный черновик без отправки</strong><div class="line">'+btn('draft:'+j.id,'Изменить черновик','','draw')+btn('train:'+j.id,'К практике','dark')+'</div>'
                  : d.sent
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
                    btn('draft:' + j.id, 'Изменить черновик', '', 'draw') +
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
  const path = QubitPath.create({key,read,save,wrap,fieldText,send})
  const practice = path.render
  function render(tab) {
    if (tab === 'jobs' || tab === 'internships') positions(tab)
    else ({ practice, portfolio, responses })[tab]()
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
        'removeWork',
        'previewWork',
        'draft',
        'sent',
        'outcome',
        'train',
        'practiceSkill',
        'continuePlan',
        'copy',
        'download',
      ].includes(action)
    )
      return
    const data = read(),
      w = data.works.find((x) => x.id === k),
      j = get(k) || data.drafts[k]?.job,
      d = data.drafts[k]
    switch (action) {
      case 'position':
        if(!get(k)){notice('Объявление больше недоступно');break}
        if (tab !== j.section || modal.open || useExamples!==!!j.example) {
          search = ''
          format = ''
        }
        useExamples=!!j.example
        priorSection=j.section
        current = k
        linked = k
        const previous = target.closest('#options')?.scrollTop
        await QubitMotion.swap(() => {
          show(j.section)
          const list=$('#options'), selected=$('#options .selected')
          if (selected) list.scrollTop = previous ?? selected.offsetTop-list.offsetTop
          const panel=$('#position')
          panel.tabIndex=-1
          panel.focus({preventScroll:true})
          if(matchMedia('(max-width:800px)').matches||panel.getBoundingClientRect().top>innerHeight*.45)
            panel.scrollIntoView({block:'start'})
        })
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
      case 'removeWork':
        if(await confirmAction('Удалить работу?', 'Все версии этой работы будут удалены из подборки. Сохранённые отклики останутся без изменений.', 'Удалить')){
          data.works=data.works.filter(item=>item.id!==k)
          save(data)
          portfolio()
        }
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
        if (d?.job.example) return
        const confirm = action === 'sent'
        pop(
          confirm ? 'Подтвердить отправку' : 'Событие отклика',
          '<form id="' +
            (confirm ? 'confirmSent' : 'outcome') +
            '" class="stack"><input type="hidden" name="job" value="' +
            k +
            '">' +
            (confirm
              ? '<p>Подтверждайте только после отправки письма. Переход по ссылке сам по себе не означает отправку.</p>'
              : '<label>Событие<select name="what"><option>Приглашение</option><option>Собеседование</option><option>Отказ</option><option>Выход на стажировку</option><option>Выход на работу</option></select></label>') +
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
      case 'train':
        await QubitMotion.swap(()=>path.fromSkill(j?.skill ?? d?.job.skill))
        break
      case 'continuePlan': await path.advance();break
      case 'practiceSkill':
        if (w) await QubitMotion.swap(()=>path.fromSkill(w.skill))
        break
      case 'copy':
        try {
          await navigator.clipboard.writeText(letter(d))
          notice('Текст скопирован')
        } catch {
          notice('Выделите и скопируйте письмо вручную')
        }
        break
      case 'download': {
        if(!await confirmAction('Сохранить на устройство?', letter(d)+(d.work?'\n'+[d.work.project,d.work.contribution,d.work.check,d.work.code].join('\n'):''),'Скачать'))return
        const a = document.createElement('a')
        a.href = URL.createObjectURL(
          new Blob(
            [
              letter(d),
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
    async (e) => {
      const id = e.target.getAttribute('id')
      if (!['example', 'draft', 'confirmSent', 'outcome', 'manual'].includes(id)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const b = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]))
      if (Object.entries(b).some(([k, v]) => !['nice', 'code', 'id','role','task','result','exercise'].includes(k) && !v))
        return error(Error('Заполните обязательные поля'))
      const data = read(),
        d = data.drafts[b.job]
      let next = tab
      if (id === 'example') {
        const prior = data.works.find((x) => x.id === b.id)
        data.works.unshift({
          ...b,
          id: b.id || crypto.randomUUID(),
          date:S.day,version: (prior?.version || 0) + 1,
        })
        next = 'portfolio'
      } else if (id === 'manual') {
        if (!URL.canParse(b.url)||new URL(b.url).protocol!=='https:'||new URL(b.url).username||new URL(b.url).password) return error(Error('Укажите безопасную ссылку HTTPS'))
        current = crypto.randomUUID()
        linked = current
        useExamples=false
        search = ''
        format = ''
        data.manual.unshift({ ...b, id: current, section: tab, format: 'Не указан' })
      } else {
        next = 'responses'
        if (id === 'draft') {
          const j = get(b.job) || d?.job
          data.drafts[b.job] = {
            job: j,requirement:j.skill,created:d?.created||new Date().toISOString(),training:!j.url||!!S.demo,
            body: b.body,exercise:j.example?b.exercise:undefined,
            work: b.attach ? d?.work || example(j.skill) : null,
            history: [],
          }
        } else if (!d || d.job.example) return
        else if (id === 'confirmSent') d.sent = b.date
        else if (d.sent) d.history.push({ what: b.what, date: b.date })
      }
      try {
        save(data)
        await QubitMotion.swap(() => show(next))
      } catch {
        error(Error('Не удалось сохранить данные вкладки. Проверьте доступность хранилища.'))
      }
    },
    true,
  )
  return { tabs, render, all, get, row, workForm, read, path,clear(){sessionStorage.removeItem(key()); current=search=format=''} }
})()
