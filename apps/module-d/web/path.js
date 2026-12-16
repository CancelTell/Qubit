// The three exercise banks are local. Match a goal against example phrases by
// character n-gram TF-IDF cosine similarity, including inflected Russian words.
globalThis.QubitPath = (() => {
  const examples = [
    ['sql запросы к таблице', 'анализ данных аналитика', 'база данных базы данных базами данных',
     'работать с данными и таблицами', 'дубли и дубликаты записей', 'убрать повторы в таблицах', 'аналитик данных', 'запрос к реестру документов'],
    ['javascript js джаваскрипт', 'фронтенд frontend разработка интерфейсов', 'обработка событий нажатия кнопок',
     'защита от двойной отправки формы', 'писать код на js', 'код для веб страницы', 'разрабатывать сайты на javascript', 'обработать сетевую ошибку'],
    ['qa тестирование тестировать сайты', 'тестировщик тесты тест кейсы', 'проверять качество программы',
     'поиск багов и ошибок', 'тесты приложений', 'проверить граничные значения и даты', 'проверка календаря'],
  ]
  function grams(text) {
    const words = text.toLowerCase().replaceAll('ё','е').match(/[а-яa-z0-9]+/g) || []
    const counts = new Map()
    for (const word of words) {
      if (word.length < 2) continue
      const token = '^'+word+'$'
      for (let i=0; i<=token.length-3; i++) {
        const part = token.slice(i,i+3)
        counts.set(part,(counts.get(part)||0)+1)
      }
    }
    return counts
  }
  const phrases = examples.flatMap((list,topic)=>list.map(t=>({topic,terms:grams(t),words:t.split(' ')})))
  const counts = new Map()
  for (const {terms} of phrases)
    for (const key of terms.keys()) counts.set(key,(counts.get(key)||0)+1)
  function vector(terms) {
    let length=0
    const values=new Map()
    for (const [key,count] of terms) {
      if (!counts.has(key)) continue
      const weight=(1+Math.log(count))*Math.log((phrases.length+1)/(counts.get(key)+1))
      values.set(key,weight)
      length+=weight*weight
    }
    for (const [key,value] of values) values.set(key,value/Math.sqrt(length))
    return values
  }
  for (const item of phrases) item.weights=vector(item.terms)
  function recommend(goal) {
    const result = new Set()
    for (const part of goal.toLowerCase().split(/[,;+\n]|(?:\s+(?:и|затем|потом)\s+)/)) {
      if (!part.trim()) continue
      const explicit=[/\bsql\b|postgresql|mysql|sqlite|ску[эе]л/, /javascript|\bjs\b|фронтенд|джаваскрипт/, /тестир|тест-кейс|\bqa\b/]
        .map((rx,i)=>[part.search(rx),i]).filter(([at])=>at>=0).sort((a,b)=>a[0]-b[0])
      if (explicit.length) {
        for (const [,i] of explicit) result.add(i)
        continue
      }
      if (/\bnosql\b/.test(part)) continue
      const query=vector(grams(part))
      let best=.31, topic
      for (const phrase of phrases) {
        if (!phrase.words.some(word=>word.length>=4 && part.includes(word.slice(0,word.length>7?6:4)))) continue
        let score=0, overlap=0
        for (const [term,value] of query) {
          if (!phrase.weights.has(term)) continue
          score+=value*phrase.weights.get(term)
          overlap++
        }
        if (overlap>=4 && score>best) { best=score; topic=phrase.topic }
      }
      if (topic!==undefined) result.add(topic)
    }
    return [...result]
  }

  const exercises = [
    [
      'SQL',
      'Где настоящий дубль?',
      '1   А-102    Договор\n2   А-105    Договор\n3   А-102    Договор\n4   А-108    Заявка\n5   А-109    Акт\n6   А-110    Счёт\n7   А-111    Приказ\n8   А-112    Письмо\n9   А-113    Отчёт\n10  А-114    Протокол\n11  А-115    Описание\n12  А-108    Заявка',
      'Номер уникален в пределах реестра. Какие пары строк повторяются?',
      ['Строки 1 и 2', '1 и 3, 4 и 12', 'Все договоры'],
      1,
      'Сравните номера документов.',
      'А-102 и А-108 повторяются. Остаётся 10 уникальных номеров. Название не определяет документ.',
      'Номера уникальны только внутри филиала. В Омске два акта Б-07, в Таре Б-07 и Б-09. Таблица archive(branch, doc_id). Выберите оба столбца через DISTINCT или GROUP BY без дублей и объясните ключ.',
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

  const blocks = [
    {title:'Убрать дубли в данных', result:'SQL-запрос', check:'Сравнить результат с тремя уникальными парами филиала и номера документа в примере.'},
    {title:'Защитить форму от повторной отправки', result:'Логика формы', check:'Проверить два нажатия Enter подряд и повторную отправку после ошибки сети.'},
    {title:'Проверить даты в календаре', result:'Набор тест-кейсов', check:'Сравнить ожидаемый результат для дней до, во время и после события на границе года.'},
  ]
  function create({key,read,save,wrap,fieldText,send}) {
    const current = data => data.plan?.steps[data.plan.index]
    const section = (title,action,html) => {
      wrap(title,action,html)
      $('.career').classList.add('practice')
    }
    const history = data => !data.attempts.length ? '' :
      '<details class="attempts"><summary>Прошлые решения · '+data.attempts.length+'</summary>'+
      data.attempts.map(v=>'<article class="box"><h3>'+exercises[v.topic][0]+'</h3><p>'+
        verification(v)+'</p><pre>'+esc(v.solution)+'</pre><p>'+esc(v.reason)+'</p></article>').join('')+'</details>'
    function builder(goal='', selected=[], feedback='', editing=false) {
      const data=read()
      section('Практика', data.plan ? btn('resumePlan','Вернуться к плану') : '',
        '<p class="guide">Выберите навык, разберите пример и решите задачу. Свою работу можно добавить в портфолио или скачать.</p>'+
        '<div class="path-grid" id="practiceBuilder"><form id="goalForm" class="box stack">'+
        '<div class="path-head"><qubit-agent state="listening" aria-hidden="true"></qubit-agent><h2>Чему хотите научиться?</h2></div>'+
        '<label>Опишите цель<textarea maxlength="300" name="goal" placeholder="Например, хочу научиться искать дубли в таблицах">'+esc(goal)+'</textarea></label>'+
        '<div class="line">'+send('Подобрать с Кубитом')+btn('starter','Пока не знаю','bare')+'</div>'+
        '<small>Кубит подбирает задания на этом устройстве. Текст цели остаётся в этой вкладке.</small></form>'+
        '<section class="stack path-blocks"><h2>Блоки практики</h2><p id="pathStatus" aria-live="polite"></p>'+
        blocks.map((b,i)=>'<button type="button" class="row block" data-a="block:'+i+'"><span><small>'+
          exercises[i][0]+'</small><strong>'+b.title+'</strong></span><i aria-hidden="true"></i></button>').join('')+
        '<div class="between">'+btn('beginPlan','Начать практику','dark')+btn('clearBlocks','Сбросить','bare')+'</div></section></div>'+history(data))
      const resume=$('[data-a=resumePlan]')
      if (resume) resume.onclick=()=>QubitMotion.swap(render)
      const form=$('#goalForm')
      let order=[...selected]
      const refresh=(text='')=>{
        $('#pathStatus').textContent=text || (order.length ?
          'Сначала — '+blocks[order[0]].result+'. Нажмите на выбранный блок, чтобы убрать его.' :
          'Выберите один или несколько блоков в нужном порядке. Или попросите Кубита подобрать их.')
        document.querySelectorAll('.block[data-a]').forEach((el,i)=>{
          const index=order.indexOf(i)
          el.setAttribute('aria-pressed',String(index!==-1))
          el.querySelector('i').textContent=index===-1?'+':String(index+1)
        })
        $('[data-a=beginPlan]').disabled=!order.length
        $('[data-a=clearBlocks]').hidden=!order.length
      }
      const suggest=(list, text)=>{
        order=list
        refresh(text)
        form.querySelector('qubit-agent').setAttribute('state',order.length?'happy':'unsure')
        QubitMotion.appear($('#pathStatus'),3)
        if (matchMedia('(max-width:760px)').matches) $('.path-blocks').scrollIntoView({block:'start',behavior:QubitMotion.enabled()?'smooth':'instant'})
      }
      form.onsubmit=e=>{
        e.preventDefault()
        e.stopPropagation()
        const text=form.elements.goal.value.trim()
        if (!text) {
          form.elements.goal.focus()
          form.elements.goal.setCustomValidity('Напишите цель или выберите «Пока не знаю».')
          form.elements.goal.reportValidity()
          return
        }
        const list=recommend(text)
        suggest(list,list.length?'Кубит предлагает начать с блока «'+blocks[list[0]].title+'». Можно изменить выбор.':
          'Такого задания пока нет. Выберите один из трёх доступных блоков или уточните цель.')
      }
      form.elements.goal.oninput=e=>e.target.setCustomValidity('')
      $('[data-a=starter]').onclick=()=>{
        form.elements.goal.value=''
        form.elements.goal.setCustomValidity('')
        fitTextarea(form.elements.goal)
        suggest([2],'Начните с календаря. Для этого задания не нужно писать код.')
      }
      $('[data-a=clearBlocks]').onclick=()=>{order=[];refresh()}
      document.querySelectorAll('.block[data-a]').forEach((el,i)=>{
        el.onclick=()=>{order=order.includes(i)?order.filter(x=>x!==i):[...order,i];refresh()}
      })
      $('[data-a=beginPlan]').onclick=()=>{
        if (!order.length) return
        const steps=order.map(topic=>(editing && data.plan.steps.find(s=>s.topic===topic)) || {topic})
        const pending=steps.findIndex(s=>!data.attempts.some(a=>a.id && a.id===s.attempt && a.checked!==false))
        const plan={goal:form.elements.goal.value.trim(),index:Math.max(pending,0),steps}
        save({...read(),plan})
        return QubitMotion.swap(()=>{render();scrollTo(0,0)})
      }
      refresh(feedback)
      fitTextarea(form.elements.goal)
    }

    const verification = v => v.checked===true ? 'SQL проверен на трёх наборах данных. Объяснение требует ручной проверки.' :
      v.checked===false ? 'Запрос не прошёл проверку. Выберите оба столбца без повторов.' :
      'Нужна ручная проверка. Автоматической оценки нет.'
    const instructions=[
      'DISTINCT оставляет уникальные сочетания столбцов. Например, SELECT DISTINCT city, street FROM addresses вернёт каждую улицу в городе один раз.',
      'Пока запрос выполняется, обработчик формы должен игнорировать новые отправки. Продумайте, что изменится, если сервер не ответит.',
      'В тест-кейсе укажите дату, действие и ожидаемый результат. Начните со дня перед событием, затем проверьте границы и день после окончания.',
    ]
    function render() {
      const data=read(), plan=data.plan, step=current(data)
      if (!step) return builder()
      const i=step.topic, [name,title,code,q,opts,correct,hint,why]=exercises[i]
      const attempt=data.attempts.find(a=>a.id && a.id===step.attempt)
      const solved=step.choice===correct
      const done=attempt && attempt.checked!==false
      const index=plan.index
      const counter=done?3:solved?2:1
      const progress='<section class="path-progress"><div class="between"><strong>'+name+' · Блок '+(index+1)+' из '+plan.steps.length+
        '</strong><small>Шаг '+counter+' из 3</small></div><div class="path-meter">'+
        ['Разбор','Задание','Результат'].map((t,j)=>'<span class="'+(counter>j?'filled':'')+'">'+t+'</span>').join('')+'</div></section>'
      const saved=attempt?.workId && data.works.some(w=>w.id===attempt.workId)
      const finished=done && index===plan.steps.length-1
      const result=attempt ?
        '<div class="path-grid"><section class="box stack"><h2>'+(done?'Решение сохранено':'Попробуйте ещё раз')+'</h2><p>'+verification(attempt)+'</p>'+
        '<h3>'+blocks[i].title+'</h3><pre>'+esc(attempt.solution)+'</pre><p>'+esc(attempt.reason)+'</p></section>'+
        '<section class="stack next-step"><h2>'+(done?'Самопроверка':'Как исправить')+'</h2><p>'+(done?blocks[i].check:instructions[i])+'</p>'+
        (done?'<div class="line">'+(saved?btn('portfolio','Открыть портфолио','dark'):btn('addResult','Добавить в портфолио','dark'))+
          btn('exportResult','Скачать')+'</div><small>Решения хранятся в этой вкладке. Скачайте текстовый файл, чтобы сохранить копию.</small>':'')+
        (done && index+1<plan.steps.length?btn('nextBlock','Дальше · '+exercises[plan.steps[index+1].topic][0]):'')+
        btn('independent','Изменить решение',done?'bare':'dark')+'</section></div>' : ''
      const quiz='<div class="path-grid"><section class="stack"><h2>'+title+'</h2><pre>'+code+'</pre><small>Результат блока · '+blocks[i].result+'</small></section>'+
        '<section class="box stack"><h3>'+q+'</h3>'+
        opts.map((t,j)=>btn('answer:'+j,t,step.choice===j?'dark':'')).join('')+
        btn('hintTask','Взять подсказку','bare')+'<div id="feedback" aria-live="polite"></div></section></div>'
      section('Практика',btn('changePlan',finished?'Новый план':'Изменить план'),
        (plan.goal?'<p class="guide">'+esc(plan.goal)+'</p>':'')+progress+
        (result||quiz)+history(data))
      function feedback(text, state, reveal=false) {
        const area=$('#feedback')
        area.innerHTML='<div class="line"><qubit-agent state="'+state+'"></qubit-agent><span>'+esc(text)+'</span></div>'+
          (step.choice===correct?'<p>'+instructions[i]+'</p>'+btn('independent','Самостоятельная работа','dark'):'')
        QubitMotion.appear(area,4)
        if (reveal) area.scrollIntoView({block:'nearest',behavior:QubitMotion.enabled()?'smooth':'instant'})
      }
      if (!attempt && step.choice!==undefined) feedback(solved?'Верно. '+why:'Попробуйте ещё раз. '+hint,solved?'happy':'surprised')
      $('.practice').addEventListener('click',async e=>{
        const el=e.target.closest('button[data-a]')
        if(!el)return
        const [action,k]=el.dataset.a.split(':')
        switch (action) {
          case 'answer': {
            step.choice=+k
            save(data)
            const right=step.choice===correct
            document.querySelectorAll('.practice [data-a^="answer:"]').forEach(b=>b.classList.toggle('dark',b===el))
            $('.path-progress small').textContent='Шаг '+(right?2:1)+' из 3'
            $('.path-meter span:nth-child(2)').classList.toggle('filled',right)
            feedback(right?'Верно. '+why:'Попробуйте ещё раз. '+hint,right?'happy':'surprised',true)
            break
          }
          case 'hintTask':feedback(hint,'focused',true);break
          case 'independent':taskForm(data,step,attempt);break
          case 'changePlan':
            await QubitMotion.swap(()=>{
              if (finished) builder()
              else builder(plan.goal,plan.steps.map(s=>s.topic),'',true)
              scrollTo(0,0)
            })
            break
          case 'nextBlock': await advance(); break
          case 'addResult': {
            if (!done || saved || attempt.workId && read().works.some(w=>w.id===attempt.workId)) return
            const id=crypto.randomUUID()
            attempt.workId=id
            data.works.unshift({
              id,version:1,date:S.day,project:'Практика · '+blocks[i].title,skill:name,
              role:'Учебный проект',task:exercises[i][8],contribution:attempt.reason,
              check:blocks[i].check,code:attempt.solution,
            })
            save(data)
            await QubitMotion.swap(()=>show('portfolio'))
            notice('Работа добавлена в портфолио')
            break
          }
          case 'exportResult': {
            const file=[name,blocks[i].title,exercises[i][8],attempt.solution,attempt.reason,verification(attempt)].join('\n\n')
            const link=document.createElement('a')
            link.href=URL.createObjectURL(new Blob([file],{type:'text/plain;charset=utf-8'}))
            link.download='Qubit-'+name+'.txt'
            link.click()
            setTimeout(()=>URL.revokeObjectURL(link.href),2000)
          }
        }
      })
    }

    function taskForm(data,step,previous) {
      const i=step.topic,owner=key()
      pop('Самостоятельная работа',
        '<form id="control" class="stack"><p>'+exercises[i][8]+'</p>'+
        fieldText('solution','Решение',step.draft?.solution ?? previous?.solution)+
        fieldText('reason','Объяснение',step.draft?.reason ?? previous?.reason)+
        '<small>'+(i===0?'В запросе используйте до 250 символов. На проверку отправляется только SQL.':'Работа сохранится в этой вкладке для ручной проверки.')+'</small>'+
        send(i===0?'Проверить и сохранить':'Сохранить решение')+'</form>')
      const form=$('#control')
      if (i===0) form.elements.solution.maxLength=250
      form.oninput=()=>{
        step.draft=Object.fromEntries(new FormData(form))
        save(data)
      }
      form.onsubmit=async e=>{
        e.preventDefault()
        e.stopPropagation()
        const submit=form.querySelector('button')
        if (submit.disabled) return
        const solution=form.elements.solution.value.trim(), reason=form.elements.reason.value.trim()
        if (!solution || !reason) return error(Error('Заполните решение и объяснение'))
        submit.disabled=true
        let checked
        if (i===0 && !S.cached) {
          try { checked=(await call('v1/sql',{solution})).passed } catch {}
        }
        if(owner!==key()||!form.isConnected||!modal.open||modal.dataset.moving==='out')return
        step.attempt=crypto.randomUUID()
        delete step.draft
        data.attempts.unshift({id:step.attempt,topic:i,solution,reason,checked})
        try {
          save(data)
          await QubitMotion.swap(()=>{show('practice');scrollTo(0,0)})
        } catch {
          submit.disabled=false
          error(Error('Не удалось сохранить решение. Проверьте свободное место в браузере.'))
        }
      }
    }
    function nextTopic(data) {
      const step=current(data)
      if (!step?.attempt || !data.attempts.some(a=>a.id===step.attempt && a.checked!==false)) return
      return data.plan.steps[data.plan.index+1]?.topic
    }
    function advance() {
      const data=read()
      if (nextTopic(data)===undefined) return
      data.plan.index++
      save(data)
      return QubitMotion.swap(()=>{show('practice');scrollTo(0,0)})
    }
    function fromSkill(skill) {
      const i=exercises.findIndex(x=>low(x[0])===low(skill))
      if (i===current(read())?.topic) return show('practice')
      show('practice')
      builder('',i<0?[]:[i],i<0?'Задания по этому навыку пока нет. Выберите другой блок.':'Подобрали блок по навыку «'+exercises[i][0]+'». Можно добавить ещё.')
    }
    function fromGoal(goal) {
      show('practice')
      const list=recommend(goal)
      builder(goal,list,list.length?'Сначала — '+blocks[list[0]].result+'. Измените выбор или начните практику.':'Выберите один из доступных блоков или уточните цель.')
    }
    return {render,fromSkill,fromGoal,advance,nextTopic}
  }
  return {create,recommend}
})()
