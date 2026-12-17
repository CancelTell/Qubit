// Text stays in the current browser profile. Images are never included in a draft or AI prompt.
const Portfolio = (() => {
  const tones=['#303544','#245950','#405da0','#89432e','#784569']
  const button=(action,label,icon,cls='')=>
    '<button type="button" class="'+cls+'" data-pf="'+esc(action)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+
    QubitIcons.leading(icon)+(cls.includes('pf-icon')?'':esc(label))+'</button>'
  const palette=value=>'<div class="pf-colors" role="group" aria-label="Цвет">'+
    tones.map((tone,i)=>'<button type="button" style="--tone:'+tone+'" data-pf="color:'+i+
      '" aria-label="'+['Графит','Хвоя','Индиго','Терракота','Слива'][i]+'" aria-pressed="'+(value===i)+'">'+QubitIcons.svg('check',16)+'</button>').join('')+'</div>'
  const selected=()=>career.read().works.filter((x,i,all)=>all.findIndex(w=>w.id===x.id)===i)
  const scope=()=>career.scope()+'/portfolio/'
  const cvKey=()=>scope()+'cv'
  const readCV=()=>JSON.parse(localStorage.getItem(cvKey())||'null')
  let db
  async function images(id,change) {
    const prefix=scope()
    db??=new Promise((resolve,reject)=>{
      const req=indexedDB.open('qubit-portfolio',1)
      req.onupgradeneeded=()=>req.result.createObjectStore('pictures')
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
    })
    const conn=await db
    return new Promise((resolve,reject)=>{
      const tx=conn.transaction('pictures',change===undefined?'readonly':'readwrite')
      const store=tx.objectStore('pictures')
      const req=id===null ? store.delete(IDBKeyRange.bound(prefix,prefix+'\uffff')) :
        change===undefined?store.get(prefix+id):change.length?store.put(change,prefix+id):store.delete(prefix+id)
      tx.oncomplete=()=>resolve(req.result||[])
      tx.onabort=()=>reject(tx.error)
    })
  }
  async function picture(file,portrait=false) {
    if(!/^image\/(png|jpe?g|webp)$/i.test(file.type)||file.size>20*1024*1024)throw Error('Выберите JPEG, PNG или WebP до 20 МБ.')
    const img=await createImageBitmap(file).catch(()=>{throw Error('Не удалось открыть фотографию.')})
    try{
      const ratio=Math.min(1,(portrait?700:1500)/Math.max(img.width,img.height))
      const canvas=document.createElement('canvas')
      const w=portrait?Math.min(img.width,img.height):img.width,h=portrait?w:img.height
      canvas.width=Math.max(1,Math.round(w*ratio))
      canvas.height=Math.max(1,Math.round(h*ratio))
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(img,(img.width-w)/2,(img.height-h)/2,w,h,0,0,canvas.width,canvas.height)
      return canvas.toDataURL('image/jpeg',.87)
    }finally{img.close()}
  }
  const link=value=>{
    try{
      const u=new URL(value)
      return u.protocol==='https:' && ['github.com','www.github.com'].includes(u.hostname) &&
        !u.username && !u.password && !u.port && u.pathname.split('/').filter(Boolean).length>=2 ? u.href : ''
    }catch{return ''}
  }
  function adviceButton(){
    return button('assist','Помощь Кубита','spark')
  }
  function review(host,excerpt,question,apply){
    const text=excerpt.trim()
    const area=host.querySelector('.pf-advice')
    if(!text){
      area.hidden=false
      area.textContent='Сначала добавьте сведения о себе или проекте.'
      return
    }
    if(!area.hidden&&area.querySelector('textarea'))return QubitMotion.swap(()=>{area.hidden=true})
    area.hidden=false
    area.innerHTML='<strong>Спросить Кубита</strong><label>Что улучшить?<textarea maxlength="450">'+esc(question)+
      '</textarea></label><details><summary>Текст для отправки</summary><pre>'+esc(text.slice(0,24000))+
      '</pre></details><small>Отправятся вопрос и показанный текст. Фотографии и файлы останутся на устройстве.</small>'+
      button('send','Спросить Кубита','send','dark')+'<div role="status" class="pf-result"></div>'
    const send=area.querySelector('[data-pf=send]'),out=area.querySelector('.pf-result')
    fitTextarea(area.querySelector('textarea'))
    send.onclick=async()=>{
      const message=area.querySelector('textarea').value.trim()
      if(!message)return
      const requestId=crypto.randomUUID(),ctx=scope()
      send.disabled=true
      out.textContent='Кубит читает текст…'
      area.querySelector('[data-pf=apply]')?.remove()
      try{
        const reply=await call('v1/assistant/turn',{conversationId:crypto.randomUUID(),requestId,message,
          screen:'home',locale:'ru-RU',allowAI:true,excerpt:text.slice(0,24000)},AbortSignal.timeout(turnTimeout),n=>{
            if(area.isConnected&&ctx===scope())out.textContent=queueText(n,'Кубит читает текст…')
          })
        if(!area.isConnected||ctx!==scope())return
        if(reply.requestId!==requestId||reply.mode!=='ai'||!reply.text?.trim())throw Error()
        out.textContent=reply.text
        QubitMotion.appear(out)
        if(apply){
          out.insertAdjacentHTML('afterend',button('apply','Использовать текст','check'))
          area.querySelector('[data-pf=apply]').onclick=()=>QubitMotion.swap(()=>{apply(reply.text);area.hidden=true})
        }
      }catch(err){out.textContent=aiError(err)}
      finally{send.disabled=false}
    }
    area.scrollIntoView({block:'nearest'})
  }
  function describe(work){
    return [work.project,work.summary,work.role,work.skill,work.task,work.contribution,work.result,work.check].filter(Boolean).join('\n')
  }
  const advice='<div class="pf-advice stack" hidden></div>'
  function overview(works){
    const cv=readCV()
    const text=[cv?.position,...(cv?.sections||[]).filter(s=>s.body.trim()).map(s=>s.title+'\n'+s.body),...works.map(describe)].filter(Boolean).join('\n\n')
    pop('Портфолио с Кубитом',advice)
    review(modal,text||'Портфолио пока пустое.',text?'Оцени моё портфолио. Предложи порядок проектов и конкретные правки описаний. Что лучше показать работодателю?':'Помоги собрать первое портфолио. Какие проекты выбрать и как рассказать о личном вкладе?')
  }
  function projectEditor(w,form){
    const files=form.querySelector('#pf-images'),gallery=form.querySelector('.pf-photos'),submit=form.querySelector('[type=submit]')
    let photos=[]
    function draw(){
      gallery.innerHTML=photos.map((src,i)=>'<div><button type="button" class="pf-photo" data-pf="cover:'+i+
        '" aria-pressed="'+(i===0)+'" title="Сделать обложкой"><img src="'+src+'" alt="Фото проекта '+(i+1)+'">'+
        (i===0?'<span>Обложка</span>':'')+'</button>'+button('drop:'+i,'Удалить фото '+(i+1),'close','pf-icon')+'</div>').join('')
      files.disabled=photos.length>=6
      form._photos=photos
    }
    function busy(value){submit.disabled=files.disabled=value}
    function fail(msg){form.querySelector('.pf-image-error').textContent=msg}
    if(w.pictures){
      busy(true)
      images(w.id).then(values=>{photos=values;busy(false);draw()}).catch(()=>fail('Фотографии недоступны. Откройте проект заново.'))
    }
    files.onchange=async()=>{
      const batch=[...files.files]
      files.value=''
      fail('')
      if(photos.length+batch.length>6)return fail('Можно добавить до шести фотографий.')
      busy(true)
      try{
        const added=[]
        for(const f of batch)added.push(await picture(f))
        photos.push(...added)
      }catch(err){fail(err.message)}
      finally{busy(false);draw()}
    }
    form.addEventListener('click',e=>{
      const control=e.target.closest('[data-pf]')
      if(!control)return
      const [action,index]=control.dataset.pf.split(':')
      if(action==='color'){
        form.elements.tone.value=index
        form.querySelectorAll('.pf-colors button').forEach(b=>b.setAttribute('aria-pressed',String(b===control)))
        form.style.setProperty('--tone',tones[index])
      }
      if(action==='cover'||action==='drop'){
        const [item]=photos.splice(+index,1)
        if(action==='cover')photos.unshift(item)
        draw()
      }
      if(action==='assist')review(form,describe(Object.fromEntries(new FormData(form))),
        'Помоги оформить проект. Перепиши мой вклад от первого лица для портфолио в 2–3 предложениях, без заголовков. Используй только описанные действия и результаты.',text=>{
          const input=form.elements.contribution
          if(text.length>input.maxLength)return notice('Ответ слишком длинный. Попросите более короткую версию.')
          input.value=text
          fitTextarea(input)
          input.focus()
        })
    })
    const lookup=form.querySelector('[data-pf=lookup]'),status=form.querySelector('.pf-repo')
    const address=form.elements.github
    address.oninput=()=>status.replaceChildren()
    lookup.onclick=async()=>{
      const url=link(address.value.trim())
      const parts=url&&new URL(url).pathname.match(/^[/]([a-z0-9-]+)[/]([a-z0-9_.-]+)(?:[/]|$)/i)
      if(!parts){status.textContent='Укажите ссылку на публичный репозиторий GitHub.';return}
      lookup.disabled=true
      status.textContent='Читаем описание репозитория…'
      try{
        const repo=parts[2].replace(/[.]git$/i,'')
        const response=await fetch('https://api.github.com/repos/'+parts[1]+'/'+repo,{
          credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000),
        })
        if(!response.ok)throw Error()
        const data=await response.json()
        if(!form.isConnected||url!==link(address.value.trim()))return
        const title=String(data.name||'').slice(0,100)
        const summary=String(data.description||'').slice(0,450)
        const language=String(data.language||'').slice(0,60)
        status.innerHTML='<strong>'+esc(title)+'</strong><p>'+esc(summary)+'</p><small>'+esc(language)+'</small>'+
          button('useRepo','Заполнить пустые поля','check')
        status.querySelector('button').onclick=()=>{
          for(const [k,v] of Object.entries({project:title,summary,skill:language})){
            if(!form.elements[k].value.trim())form.elements[k].value=v
          }
          fitTextarea(form.elements.summary)
          status.textContent='Проверьте описание и укажите свой вклад.'
        }
      }catch{status.textContent='Не удалось получить данные. Проверьте ссылку и доступ к репозиторию или заполните поля вручную.'}
      finally{lookup.disabled=false}
    }
  }
  function projectFields(w) {
    return '<div class="pf-repo-address">'+field('github','Репозиторий на GitHub',w.github,'url','placeholder="https://github.com/имя/проект" maxlength="400"')+
      button('lookup','Импорт из GitHub','external')+'</div><div class="pf-repo" role="status"></div>'+
      field('project','Название проекта',w.project,'text','required maxlength="100"')+
      '<label>Краткое описание<textarea name="summary" maxlength="450" placeholder="Для кого этот проект и какую задачу он решает">'+esc(w.summary)+'</textarea></label>'+
      '<div class="pf-design"><div class="pf-toolbar"><strong>Оформление</strong>'+palette(Number(w.tone)||0)+
      '</div><input name="tone" type="hidden" value="'+(Number(w.tone)||0)+'">'+
      '<div class="pf-photos"></div><label class="pf-upload">'+QubitIcons.leading('upload')+'Добавить фотографии'+
      '<input id="pf-images" type="file" multiple accept="image/png,image/jpeg,image/webp"></label>'+
      '<small>До 6 фото по 20 МБ. Нажмите на фото, чтобы сделать его обложкой.</small><small class="pf-image-error" role="alert"></small></div>'
  }
  function preview(w){
    const url=link(w.github)
    pop(w.project,'<div class="pf-gallery"></div><p>'+esc(w.summary)+'</p><strong>'+
      esc([w.skill,w.role].filter(Boolean).join(' · '))+'</strong><div><h3>Мой вклад</h3><p>'+
      esc([w.task,w.contribution,w.result].filter(Boolean).join(' · '))+'</p></div>'+
      (w.check?'<div><strong>Как проверить</strong><p>'+esc(w.check)+'</p></div>':'')+
      (w.code?'<pre>'+esc(w.code)+'</pre>':'')+(url?externalLink(url,'Открыть GitHub'):'')+
      btn('revise:'+w.id,'Изменить проект','dark','draw'))
    const gallery=modal.querySelector('.pf-gallery')
    if(w.pictures)images(w.id).then(list=>gallery.innerHTML=list.map((src,i)=>'<img src="'+src+'" alt="Фото '+(i+1)+'">').join('')).catch(()=>gallery.textContent='Фотографии недоступны')
  }
  function card(w,index,practice,links){
    const tag=[w.skill,w.role].filter(Boolean).join(' · ')
    return '<article class="pf-card" style="--tone:'+(tones[w.tone]||tones[0])+'">'+
      '<button class="pf-open" type="button" data-a="revise:'+esc(w.id)+'" aria-label="Изменить проект '+esc(w.project)+'">'+
      '<span class="pf-cover"><span class="pf-art" aria-hidden="true"></span><span class="pf-num">'+String(index+1).padStart(2,'0')+
      '</span><span class="pf-edit">'+QubitIcons.svg('draw',19)+'</span></span>'+
      '<span class="pf-caption"><small>'+esc(tag||'Проект')+' · Версия '+Number(w.version)+'</small><strong>'+esc(w.project)+'</strong>'+
      (w.summary||w.task?'<span>'+esc(w.summary||w.task)+'</span>':'')+
      '<b>Мой вклад</b><span>'+esc(w.contribution)+'</span></span></button>'+
      (w.code?'<pre>'+esc(w.code)+'</pre>':'')+
      '<div class="pf-footer">'+btn('previewWork:'+w.id,'Просмотр','','preview')+practice+
      '<button type="button" class="pf-icon" aria-label="Удалить проект" data-a="removeWork:'+esc(w.id)+'">'+QubitIcons.svg('clear',18)+'</button></div>'+
      (links?'<details><summary>Подходящие позиции</summary>'+links+'</details>':'')+'</article>'
  }
  function home(wrap,works,nextWork,matches,link){
    const cv=readCV()
    const title=cv?.fullName||'Резюме'
    const tools=btn('responses','Мои отклики')+button('advice','Помощь Кубита','spark')
    const projectList=works.map((w,i)=>card(w,i,
      w.id===nextWork ? btn('continuePlan','Следующий блок','dark','forward','Дальше') :
      btn('practiceSkill:'+w.id,'Практика','','practice'),
      matches.filter(j=>low(j.skill)===low(w.skill)).map(link).join(''))).join('')
    wrap('Портфолио',tools,
      '<section class="pf-resume" style="--tone:'+(tones[cv?.color]||tones[0])+'">'+
      '<div>'+(cv?.fullName?'<small>Резюме</small>':'')+'<h2>'+esc(title)+'</h2><p>'+
      esc(cv?.position||'Соберите резюме с нуля или перенесите данные из готового файла. Выберите оформление и скачайте PDF.')+
      '</p><div class="pf-toolbar">'+button('resume',cv?'Редактировать':'Создать резюме','note','dark')+
      (cv?.fullName?button('quickPDF','Скачать PDF','save'):button('bring','Импорт','upload'))+
      '</div></div><div class="pf-sheets" aria-hidden="true"><div><i></i><b></b><span></span><span></span><span></span></div></div></section>'+
      '<div class="pf-heading"><h2>Проекты'+(works.length?' <small>'+works.length+'</small>':'')+'</h2>'+
      btn('addWork','Добавить проект','dark','plus','Добавить')+'</div>'+
      (works.length?'<div class="pf-grid">'+projectList+'</div>':
        '<section class="pf-empty"><div>'+QubitIcons.svg('portfolio',29)+'<h3>С чего начать?</h3>'+
        '<p>Добавьте учебный или рабочий проект. Покажите, за что вы отвечали и какого результата добились.</p></div>'+
        btn('practice','Начать с практики','','practice')+'</section>')+
      (S.learning?'<div class="portfolio-sample">'+btn('portfolioSample:0','Посмотреть образцы работ','','cards')+'</div>':'')+
      '<small>Резюме, проекты и фото хранятся в этом браузере.'+(!S.user?' В гостевом режиме их увидят другие гости на этом устройстве.':'')+'</small>')
    const root=$('#body main')
    root.classList.add('pf-home')
    root.onclick=e=>{
      const b=e.target.closest('[data-pf]')
      if(!b)return
      const action=b.dataset.pf
      if(action==='advice')overview(works)
      if(action==='resume'||action==='bring')QubitMotion.swap(()=>Resume.open(works,action==='bring'))
      if(action==='quickPDF')Resume.download(cv,works,b)
    }
    root.querySelectorAll('.pf-cover').forEach((el,i)=>{
      if(works[i].pictures)images(works[i].id).then(([src])=>{
        if(!src||!el.isConnected)return
        const photo=new Image()
        photo.alt=''
        photo.src=src
        el.prepend(photo)
      }).catch(()=>{})
    })
  }
  async function forget(){
    await images(null,[])
    localStorage.removeItem(cvKey())
    localStorage.removeItem(career.scope()+'/works')
  }
  return {button,tones,palette,scope,cvKey,readCV,images,picture,link,review,advice,adviceButton,
    projectEditor,projectFields,preview,home,selected,forget,describe}
})()
