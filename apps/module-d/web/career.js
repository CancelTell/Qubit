// Projects and responses are shared by the profile's windows. Practice stays in the tab.
const career = (() => {
  const tabs = ['jobs', 'internships', 'portfolio', 'practice', 'responses']
  const key = () => 'qubit-career-v1/' + (S.demo?'training/':'') + (S.user?.login ? 'account/' + S.user.login : 'guest')
  // One entry per position prevents writes in two windows from replacing each other's lists.
  const responsePrefix=()=>key()+'/responses/'
  const responseKeys=prefix=>Object.keys(localStorage).filter(k=>k.startsWith(prefix))
  function read(){
    const data=JSON.parse(sessionStorage.getItem(key())||'{"manual":[],"attempts":[]}')
    const prefix=responsePrefix()
    if(data.drafts){
      // Leave the original intact if the browser runs out of space during migration.
      try{
        for(const [id,draft] of Object.entries(data.drafts)){
          if(localStorage.getItem(prefix+id)===null)localStorage.setItem(prefix+id,JSON.stringify(draft))
        }
        const {drafts,...rest}=data
        sessionStorage.setItem(key(),JSON.stringify(rest))
      }catch{
        notice('Не удалось перенести все отклики. Освободите место в браузере и обновите страницу.')
      }
    }
    const projects=localStorage.getItem(key()+'/works')
    if(!projects&&data.works?.length)save(data)
    data.works=projects?JSON.parse(projects):data.works||[]
    data.drafts||={}
    for(const k of responseKeys(prefix)){
      const raw=localStorage.getItem(k)
      if(raw)data.drafts[k.slice(prefix.length)]=JSON.parse(raw)
    }
    return data
  }
  function save({works,drafts,...data}){
    const pending=JSON.parse(sessionStorage.getItem(key())||'{}').drafts
    if(pending)data.drafts=pending
    localStorage.setItem(key()+'/works',JSON.stringify(works))
    sessionStorage.setItem(key(),JSON.stringify(data))
  }
  function clear(){
    sessionStorage.removeItem(key())
    search=format=''
  }
  function forget(){
    clear()
    for(const k of responseKeys(responsePrefix()))localStorage.removeItem(k)
  }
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
    '</small></span>' + QubitIcons.svg('next',17,'row-arrow') + '</button>'
  const wrap = (title, actions, body) => {
    $('#body').innerHTML =
      '<main class="stack career"><div class="between"><h1>' +
      title +
      '</h1><div class="line">' +
      actions +
      '</div></div>' +
      body +
      '</main>'
    trail.placeBack()
  }
  const link = (j) => row('position:' + j.id, j.title, j.org + ', ' + j.skill + ', ' + j.format+(j.example?' · Учебный пример':''))
  let search = '', format = ''
  let priorSection, useExamples=false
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
        const range=active===input?[input.selectionStart,input.selectionEnd]:null
        if(updated){
          positions('internships')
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
      btn('source:actual','Объявления · '+actual.length,training?'':'dark','list','Объявления')+
      btn('source:examples','Учебные примеры · '+examples.length,training?'dark':'','cards','Примеры')+'</div>':''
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
        '"><select id="format" aria-label="Формат работы"><option value="">Любой формат</option><option>В офисе</option><option>Удалённо</option><option>Гибрид</option></select>'+preferences.filterButton()+'</div><div id="options"></div>',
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
      $('#options').innerHTML =
        items
          .map(
            (x) =>
              '<button type="button" class="choice" aria-haspopup="dialog" data-a="position:' +
              esc(x.id) +
              '"><div><small>' +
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
              '</div>' + QubitIcons.svg('next',18,'choice-next') + '</button>',
          )
          .join('') || (list.length ? '<p>Подходящих позиций нет. Измените условия поиска.</p>' + btn('clearFilters','Сбросить фильтры') :
            '<p>'+(spinner?'Загружаем стажировки…':(section==='internships'?'Стажировок пока нет.':'Вакансий пока нет.')+' Можно добавить требования и ссылку на объявление вручную.')+'</p>'+
            (section==='internships'?btn('jobs','Посмотреть вакансии'):''))
      QubitMotion.refresh($('#options'))
      const reset=$('[data-a=clearFilters]')
      if(reset)reset.onclick=()=>{
        search=format=''
        if(Object.values(rules).some(Boolean))preferences.clearFilters()
        else QubitMotion.swap(()=>positions(section))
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
  function openPosition(j) {
    const work = example(j.skill)
    const filtered = !QubitSettings.matches(j, QubitSettings.filters(preferences.read()))
    const source = [j.example ? 'Учебный пример' : j.source || 'Ваша запись',
      j.region !== j.format && j.region, QubitSearch.conditions(j,false)].filter(Boolean)
    const dates = [
      /^\d{4}-\d{2}-\d{2}$/.test(j.published) && 'Публикация ' + fmt(j.published),
      j.checked && 'Проверено ' + fmt(j.checked),
    ].filter(Boolean)
    const evidence = work
      ? '<strong>' + esc(work.project) + '</strong><p>' + esc(work.contribution) +
        '</p><small>Есть пример, навык ещё не проверен</small>'
      : j.skill === 'Уточните у работодателя'
        ? '<p>Сверьте требования с объявлением и выберите работу для отклика.</p>'
        : '<p>Покажите на примере работы, как вы применяли ' + esc(j.skill) + '.</p>'
    pop(j.title,
      '<article id="position" class="stack">' +
        '<div class="position-source"><div><strong>' + esc(j.org) + '</strong>' +
          '<small>' + esc(source.join(' · ')) + '</small>' +
          (dates.length ? '<small>' + esc(dates.join(' · ')) + '</small>' : '') +
        '</div>' + (j.url ? externalLink(j.url,'Открыть объявление') : '') + '</div>' +
        (filtered ? '<small>Открыто вне выбранных фильтров</small>' : '') +
        (j.salary ? '<strong>' + esc(j.salary) + '</strong>' : '') +
        '<p>' + esc(j.desc) + '</p>' + learning.jobDetails(j) +
        '<div class="evidence"><div class="between"><strong>' + esc(j.skill) +
          '</strong><small>' + (j.source && !j.example ? 'По тексту объявления' : 'Обязательно') + '</small></div>' +
          (j.nice ? '<div class="between"><strong>' + esc(j.nice) + '</strong><small>Желательно, ' +
            (example(j.nice) ? 'есть пример' : 'нет примера') + '</small></div>' : '') +
          evidence +
        '</div>' + learning.related(j) +
        '<div class="position-tools" role="group" aria-label="Действия с позицией">' +
          btn('draft:' + j.id, j.example ? 'Учебный отклик' : 'Собрать отклик', 'dark', 'mail', 'Отклик') +
          btn(work ? 'revise:' + work.id : 'addWork:' + j.id,
            work ? 'Изменить пример' : 'Добавить пример', '', work ? 'draw' : 'plus', 'Пример') +
          btn('train:' + j.id, 'К практике', '', 'practice', 'Практика') +
        '</div>' +
      '</article>',
    )
  }
  function portfolio() {
    const data=read(), positions=all()
    const matches=[...positions,...learning.jobs().filter(j=>!positions.some(x=>x.team===j.team&&x.section===j.section))]
    const activeId=data.plan?.steps[data.plan.index]?.attempt
    const nextWork=path.nextTopic(data)!==undefined && data.attempts.find(a=>a.id===activeId)?.workId
    Portfolio.home(wrap,Portfolio.selected(),nextWork,matches,link)
  }
  function workForm(w = {}) {
    pop(
      w.id?'Изменить проект':'Новый проект',
      '<form id="example" class="stack"><input type="hidden" name="id" value="' +
        esc(w.id) +
        '">' +
        Portfolio.projectFields(w)+
        field(
          'skill',
          'Навык',
          w.skill || '',
          'text',
          'maxlength="60" placeholder="Например, SQL или дизайн интерфейсов"',
        ) +
        field('role','Моя роль',w.role)+field('task','Личная задача',w.task)+field('result','Результат',w.result)+
        fieldText('contribution', 'Мой вклад', w.contribution) +
        Portfolio.adviceButton()+Portfolio.advice+fieldText('check', 'Как проверить результат', w.check, false) +
        fieldText('code', 'Фрагмент кода или работы, по желанию', w.code, false) +
        '<label>Прикрепить текст из файла .sql или .txt до 2 500 символов<input id="fragment" type="file" accept=".txt,.sql"></label>' +
        send('Сохранить проект') +
        '</form>',
    )
    Portfolio.projectEditor(w,$('#example'))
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
    if (d?.sent) return QubitMotion.swap(()=>show('responses'))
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
        (j.example?'<small>Учебный отклик сохранится в этом браузере без отправки.</small>':
          '<small>Письмо сохранится в «Моих откликах» в этом браузере. Отправьте его на площадке самостоятельно.</small>') +
        send('Сохранить черновик') +
        '</form>',
    )
    $('#draft').initialDraft=JSON.stringify(d)
  }
  const letter=d=>d.body+(d.exercise?'\n\n'+d.job.screening+'\n'+d.exercise:'')
  function responses() {
    const list = Object.values(read().drafts).sort((a,b)=>
      (b.created||'').localeCompare(a.created||'')||a.job.id.localeCompare(b.job.id))
    wrap(
      'Мои отклики',
      '',
      list.length
        ? list
            .map((d) => {
              const j = d.job,
                internship = j.section==='internships',
                last = d.history.at(-1)
              return (
                '<article class="box stack response-card"><small>' +
                (internship?'Стажировка':'Вакансия') + ' · ' + esc(j.org) +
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
                btn('copy:' + j.id, j.example?'Копировать':'Скопировать текст','','copy','Копировать') +
                btn('download:' + j.id, 'Скачать') +
                (j.url
                  ? externalLink(j.url,internship?'Перейти к стажировке':'Перейти к вакансии','Открыть')
                  : j.example ? btn('position:'+j.id,'К условиям') : '<small>У этой записи нет ссылки на площадку</small>') +
                '</div>' +
                (j.example
                  ? '<strong>Учебный черновик без отправки</strong><div class="line">'+btn('draft:'+j.id,'Изменить черновик','','draw','Изменить')+btn('train:'+j.id,'К практике','dark')+'</div>'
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
                    btn('outcome:' + j.id, 'Добавить событие', '', 'plus', 'Событие') +
                    btn('train:' + j.id, 'Перейти к практике', '', 'practice', 'К практике') +
                    '</div>'
                  : '<strong>Отправка не подтверждена</strong><div class="line">' +
                    btn('draft:' + j.id, 'Изменить черновик', '', 'draw', 'Изменить') +
                    btn('sent:' + j.id, 'Подтвердить отправку', 'dark', 'check', 'Подтвердить') +
                    '</div>') +
                '</article>'
              )
            })
            .join('')
        : '<section class="box stack"><h2>Черновиков пока нет</h2>' +
            '<p>Откройте вакансию или стажировку, выберите «Собрать отклик» и сохраните черновик. Здесь можно будет изменить письмо и отметить, как прошёл отбор.</p>' +
            '<div class="line">'+
            (trail.source()==='jobs'?'':btn('jobs','Найти вакансию'))+
            (trail.source()==='internships'?'':btn('internships','Найти стажировку'))+'</div></section>',
    )
  }
  window.addEventListener('storage',event=>{
    if(!S||tab!=='responses'||!$('#body .career')||event.storageArea!==localStorage)return
    if(event.key!==null&&!event.key.startsWith(responsePrefix()))return
    // Refresh only the list. An editor in the dialog may still have unsaved text.
    responses()
    QubitMotion.appear($('#body .career'),3)
  })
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
      d = data.drafts[k],
      position = get(k),
      j = position || d?.job
    switch (action) {
      case 'position':
        if (!position) notice('Объявление больше недоступно')
        else openPosition(position)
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
        workForm(j && j.skill !== 'Уточните у работодателя' ? {skill:j.skill} : {})
        break
      case 'removeWork':
        if(await confirmAction('Удалить работу?', 'Все версии этой работы будут удалены из подборки. Сохранённые отклики останутся без изменений.', 'Удалить')){
          const updated=read()
          updated.works=updated.works.filter(item=>item.id!==k)
          save(updated)
          if(w?.pictures)await Portfolio.images(k,[]).catch(()=>notice('Не удалось удалить фотографии'))
          await QubitMotion.swap(portfolio)
        }
        break
      case 'revise':
        workForm(w)
        break
      case 'previewWork':
        Portfolio.preview(w)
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
        if (w) await QubitMotion.swap(()=>w.skill ? path.fromSkill(w.skill) : show('practice'))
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
      if (id!=='example' && Object.entries(b).some(([k, v]) => !['nice', 'code', 'id','role','task','result','exercise'].includes(k) && !v))
        return error(Error('Заполните обязательные поля'))
      const data = read(),
        d = data.drafts[b.job]
      let next = tab
      if (id === 'example') {
        if(!b.project||!b.contribution)return error(Error('Укажите название проекта и личный вклад'))
        if(b.github&&!Portfolio.link(b.github))return error(Error('Укажите HTTPS-ссылку на репозиторий github.com'))
        const prior = data.works.find((x) => x.id === b.id)
        const owner=key(),form=e.target,photos=form._photos
        if(b.id&&!prior)return error(Error('Проект уже удалён'))
        b.id ||= crypto.randomUUID()
        if(photos){
          form.querySelector('[type=submit]').disabled=true
          try{ await Portfolio.images(b.id,photos) }
          catch{return error(Error('Не удалось сохранить фотографии. Проверьте свободное место в браузере.'))}
          finally{form.querySelector('[type=submit]').disabled=false}
          if(owner!==key()||!form.isConnected||!modal.open)return
        }
        data.works.unshift({
          ...b, pictures:photos?.length||0,
          date:S.day,version: (prior?.version || 0) + 1,
        })
        next = 'portfolio'
      } else if (id === 'manual') {
        if (!URL.canParse(b.url)||new URL(b.url).protocol!=='https:'||new URL(b.url).username||new URL(b.url).password) return error(Error('Укажите безопасную ссылку HTTPS'))
        useExamples=false
        search = ''
        format = ''
        data.manual.unshift({ ...b, id: crypto.randomUUID(), section: tab, format: 'Не указан' })
      } else {
        next = 'responses'
        if (id === 'draft') {
          if(d?.sent||e.target.initialDraft!==JSON.stringify(d))
            return error(Error('Отклик изменился в другом окне. Скопируйте свой текст и откройте отклик заново.'))
          const j = get(b.job) || d?.job
          data.drafts[b.job] = {
            job: j,requirement:j.skill,created:d?.created||new Date().toISOString(),training:!j.url||!!S.demo,
            body: b.body,exercise:j.example?b.exercise:undefined,
            work: b.attach ? d?.work || example(j.skill) : null,
            history: [],
          }
        } else if (!d || d.job.example) return
        else if (id === 'confirmSent') d.sent ||= b.date
        else if (d.sent) d.history.push({ what: b.what, date: b.date })
      }
      try {
        if(id==='draft'||id==='confirmSent'||id==='outcome'){
          localStorage.setItem(responsePrefix()+b.job,JSON.stringify(data.drafts[b.job]))
        }else save(data)
        if (id === 'manual') {
          positions(tab)
          openPosition(data.manual[0])
          return
        }
        await QubitMotion.swap(() => show(next))
      } catch {
        error(Error('Не удалось сохранить данные. Проверьте свободное место в браузере.'))
      }
    },
    true,
  )
  const filters=()=>({search,format,priorSection,useExamples})
  const restoreFilters=saved=>{({search,format,priorSection,useExamples}=saved)}
  return { tabs, render, all, get, row, workForm, read, path,scope:key,clear,forget,filters,restoreFilters }
})()
