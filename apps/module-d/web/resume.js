// The preview and the download use the same local PDF, including embedded Cyrillic fonts.
const Resume = (() => {
  const layouts={classic:'Классика',band:'Акцент',columns:'Колонки',compact:'Компактный'}
  const labels={about:'О себе',education:'Образование',experience:'Опыт работы',skills:'Навыки'}
  function empty(){
    return {fullName:'',position:'',contacts:'',color:0,font:'Sans',layout:'classic',sections:
      Object.entries(labels).map(([id,title])=>({id,title,body:''})),projects:[]}
  }
  let engine
  const fonts=new Map()
  async function pdfEngine(font){
    engine??=new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='pdf-create.js'
      script.onload=()=>resolve(window.pdfMake)
      script.onerror=()=>{engine=null;reject(Error('Не удалось загрузить редактор PDF'))}
      document.head.append(script)
    })
    const pdf=await engine
    if(!fonts.has(font)){
      const face={normal:'cv-'+font.toLowerCase()+'.ttf',bold:'cv-'+font.toLowerCase()+'-bold.ttf'}
      const ready=Promise.all(Object.values(face).map(async name=>{
        const response=await fetch(name)
        if(!response.ok)throw Error('Не удалось загрузить шрифт')
        const data=await response.blob()
        const encoded=await new Promise((resolve,reject)=>{
          const reader=new FileReader()
          reader.onload=()=>resolve(reader.result.split(',')[1])
          reader.onerror=()=>reject(reader.error)
          reader.readAsDataURL(data)
        })
        pdf.addVirtualFileSystem({[name]:encoded})
      })).then(()=>pdf.addFonts({[font]:face})).catch(err=>{fonts.delete(font);throw err})
      fonts.set(font,ready)
    }
    await fonts.get(font)
    return pdf
  }
  function definition(cv,works,photo){
    const color=Portfolio.tones[cv.color]||Portfolio.tones[0]
    const band=cv.layout==='band',small=cv.layout==='compact'
    const ink=band?'#ffffff':color,pad=small?34:44,space=595.28-pad*2
    const contact=cv.contacts.trim()
    const heading={stack:[
      {text:cv.fullName.trim()||'Ваше имя',fontSize:small?20:26,bold:true,color:ink},
      {text:cv.position.trim(),fontSize:small?12:14,color:ink,margin:[0,4,0,0]},
      ...(contact?[{text:contact,fontSize:10,color:band?'#ffffff':'#3e424b',margin:[0,9,0,0]}]:[])
    ],width:'*'}
    const top={columns:photo?[{image:photo,width:small?59:86},heading]:[heading],columnGap:20}
    const line={canvas:[{type:'line',x1:0,x2:space,y1:0,y2:0,lineWidth:1,lineColor:color}],margin:[0,12,0,0]}
    const content=band?[{table:{widths:['*'],body:[[{...top,margin:16,fillColor:color}]]},layout:'noBorders'}]:[top,line]
    const title=text=>({text,headlineLevel:1,fontSize:small?11:13,bold:true,color,margin:[0,small?9:16,0,4]})
    const blocks=[]
    for(const s of cv.sections){
      if(s.id==='projects'){
        const projects=works.filter(w=>cv.projects.includes(w.id))
        if(!projects.length)continue
        const stack=[title(s.title.trim()||'Проекты')]
        for(const w of projects){
          stack.push({text:w.project,bold:true,headlineLevel:1,margin:[0,4,0,2]},
            {text:[w.role,w.summary,w.contribution,w.result].filter(Boolean).join('\n')})
          const url=Portfolio.link(w.github)
          if(url)stack.push({text:w.github,link:url,fontSize:10,color,background:'#eff0f2'})
        }
        blocks.push({stack})
        continue
      }
      if(!s.body.trim())continue
      blocks.push({stack:[...(s.title.trim()?[title(s.title.trim())]:[]),{text:s.body.trim()}]})
    }
    // Long entries need the full page width. Pair only compact, adjacent sections.
    const short=block=>{
      const body=block.stack.map(item=>item.text).join('\n')
      return body.length<=620&&body.split('\n').length<=12&&!block.stack.some(item=>item.link&&item.link.length>55)
    }
    for(let i=0;i<blocks.length;i++){
      const left=blocks[i],right=blocks[i+1]
      if(cv.layout==='columns'&&right&&short(left)&&short(right)){
        content.push({columns:[left,right],columnGap:26})
        i++
      }else content.push(left)
    }
    return {pageSize:'A4',pageMargins:[pad,pad,pad,48],info:{title:'Резюме — '+cv.fullName},
      defaultStyle:{font:cv.font,fontSize:small?10:11,lineHeight:small?1.13:1.28,color:'#24262c'},
      footer:(i,n)=>n>1?{text:i+' / '+n,fontSize:9,color,alignment:'right',margin:[0,10,pad,0]}:null,
      pageBreakBefore:(node,context)=>node.headlineLevel===1&&!context.getFollowingNodesOnPage().length,
      content}
  }
  async function make(cv,works,photo){
    const pdf=await pdfEngine(cv.font)
    return pdf.createPdf(definition(cv,works,photo)).getBlob()
  }
  function deliver(blob,cv){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download='Резюме — '+cv.fullName.replace(/[\\/:*?"<>|]/g,' ').trim()+'.pdf'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  }
  async function download(cv,works,button){
    button.disabled=true
    try{
      const [photo]=cv.photo?await Portfolio.images('portrait'):[]
      const blob=await make(cv,works,photo)
      if(button.isConnected)deliver(blob,cv)
    }catch{notice('Не удалось создать PDF. Откройте редактор и повторите попытку.')}
    finally{button.disabled=false}
  }
  // Accept a profile copied from a website or exported by its owner. No remote URLs are fetched.
  function parse(text){
    const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
    const groups={about:/^(о себе|обо мне|обо мне и моих целях|профиль|summary|about|profile|общие сведения)$/i,
      education:/^(образование|education|высшее образование)$/i,
      experience:/^(опыт(?: работы)?(?:\s+[—–-].*)?|профессиональный опыт|work experience|experience|employment)$/i,
      skills:/^(навыки|основные навыки|ключевые навыки|top skills|skills|технические навыки)$/i}
    const draft=empty(),contacts=[]
    let section=''
    for(const line of lines){
      const [head,...rest]=line.split(/:\s*/)
      const kind=Object.keys(groups).find(k=>groups[k].test(head))
      if(kind){section=kind;if(!rest.length)continue}
      if(/^(контакты|контактные данные|contacts?)$/i.test(head)){section='contacts';if(!rest.length)continue}
      if(/^(фио|имя|name)$/i.test(head)&&rest.length){draft.fullName=rest.join(':');continue}
      if(/^(должность|профессия|position|headline)$/i.test(head)&&rest.length){draft.position=rest.join(':');continue}
      if(/@|https?:\/\/|^\+?\d[\d ()-]{8,}/.test(line)||section==='contacts'){
        contacts.push(section==='contacts'&&rest.length&&/^(контакты|контактные данные|contacts?)$/i.test(head)?rest.join(': '):line)
        continue
      }
      if(!section&&!draft.fullName){draft.fullName=line;continue}
      if(!section&&!draft.position){draft.position=line;continue}
      const item=draft.sections.find(s=>s.id===(section||'about'))
      item.body+=(item.body?'\n':'')+(kind?rest.join(': '):line)
    }
    draft.contacts=contacts.join('\n')
    return draft
  }
  function importProfile(apply){
    const {button}=Portfolio
    pop('Импорт резюме','<div class="stack" id="cv-import"><p>Загрузите резюме или вставьте текст профиля, например из LinkedIn. Для разделов подойдут заголовки на русском и английском.</p>'+
      '<label class="pf-upload">'+QubitIcons.leading('upload')+'PDF, DOCX или TXT<input type="file" id="cv-file" accept=".pdf,.docx,.txt"></label>'+
      '<label>Текст профиля<textarea id="cv-source" maxlength="24000"></textarea></label>'+
      '<small>Разбор на устройстве. Проверьте поля перед переносом. Непустые поля заменят соответствующие данные резюме.</small>'+
      button('parse','Разобрать текст','search')+'<div role="status" id="cv-import-status"></div><div class="stack" id="cv-parsed"></div></div>')
    const input=$('#cv-file'),src=$('#cv-source'),result=$('#cv-parsed'),status=$('#cv-import-status')
    src.oninput=()=>result.replaceChildren()
    const parseButton=$('#cv-import [data-pf=parse]')
    input.onchange=async()=>{
      const file=input.files[0]
      if(!file)return
      result.replaceChildren()
      parseButton.disabled=input.disabled=true
      status.textContent='Читаем файл…'
      try{
        if(file.size>100*1024*1024)throw Error('Размер файла превышает 100 МБ.')
        const doc=await ChatDocuments.read(file,new AbortController().signal)
        if(!doc.body)throw Error('В документе нет текстового слоя. Вставьте текст вручную.')
        src.value=doc.body.slice(0,24000)
        fitTextarea(src)
        status.textContent=doc.body.length>24000?'Взяты первые 24 000 символов.':doc.warning||''
      }catch(err){status.textContent=err.message}
      finally{parseButton.disabled=input.disabled=false;input.value=''}
    }
    parseButton.onclick=()=>{
      if(!src.value.trim()){status.textContent='Добавьте файл или вставьте текст профиля.';return}
      const parsed=parse(src.value)
      const entries=[['ФИО',parsed.fullName],['Должность',parsed.position],['Контакты',parsed.contacts],...parsed.sections.map(s=>[s.title,s.body])]
      result.innerHTML=entries.filter(([,v])=>v).map(([k,v])=>'<div><strong>'+esc(k)+'</strong><p>'+esc(v)+'</p></div>').join('')+
        button('accept','Перенести в резюме','check','dark')
      result.querySelector('button').onclick=()=>QubitMotion.after(modal,()=>apply(parsed))
      result.scrollIntoView({block:'start'})
    }
  }
  function open(works,bring){
    const {button,palette,cvKey,readCV,images}=Portfolio
    const key=cvKey(),cv=readCV()||empty()
    if(works.length&&!cv.sections.some(s=>s.id==='projects'))cv.sections.push({id:'projects',title:'Проекты',body:''})
    if(!works.length)cv.sections=cv.sections.filter(s=>s.id!=='projects')
    const root=$('#body')
    const choices=(map,key,value)=>'<div class="cv-options">'+Object.entries(map).map(([id,title])=>
      '<button type="button" aria-pressed="'+(value===id)+'" data-pf="'+key+':'+id+'">'+title+'</button>').join('')+'</div>'
    root.innerHTML='<main class="cv-editor"><div class="pf-toolbar cv-tools">'+button('back','Портфолио','back','bare')+
      '<div>'+button('import','Импорт','upload')+button('toggle','Предпросмотр','preview','pf-icon')+button('download','Скачать PDF','save','dark')+'</div></div>'+
      '<div class="cv-layout"><div id="cv-fields" class="stack"><div><h1>Резюме</h1><small id="cv-save" role="status"></small></div>'+
      '<section class="cv-panel"><h3>Оформление</h3>'+choices(layouts,'layout',cv.layout)+
      '<div class="pf-toolbar">'+choices({Sans:'Без засечек',Serif:'С засечками'},'font',cv.font)+palette(cv.color)+'</div></section>'+
      '<section class="cv-panel"><div class="pf-toolbar"><h3>Личные данные</h3><div class="cv-portrait"></div></div>'+
      field('fullName','ФИО',cv.fullName,'text','maxlength="130" autocomplete="name"')+
      field('position','Желаемая должность',cv.position,'text','maxlength="150"')+
      '<label>Контакты<textarea name="contacts" placeholder="Город, телефон, почта, ссылки" maxlength="650">'+esc(cv.contacts)+'</textarea></label></section>'+
      '<div class="pf-heading"><h3>Разделы</h3>'+button('section','Добавить','plus')+'</div>'+
      '<div class="cv-sections"></div>'+
      '<div class="pf-toolbar">'+Portfolio.adviceButton()+button('reset','Очистить резюме','clear','bare')+'</div>'+Portfolio.advice+
      '</div><aside class="cv-side"><div class="pf-toolbar"><strong>Предпросмотр</strong><span id="cv-pages"></span></div>'+
      '<div id="cv-preview"></div><div class="pf-toolbar cv-pager">'+button('prev','Предыдущая страница','prev','pf-icon')+
      '<small id="cv-status" role="status"></small>'+button('next','Следующая страница','next','pf-icon')+'</div></aside></div></main>'
    const editor=$('.cv-editor'),fields=$('#cv-fields'),preview=$('#cv-preview'),status=$('#cv-status'),saved=$('#cv-save')
    const portrait=$('.cv-portrait'),sections=$('.cv-sections')
    const active=()=>editor.isConnected&&cvKey()===key
    let photo,timer,revision=0,page=1,pages=1,ready
    const output=()=>{
      if(!ready){
        const current=make(structuredClone(cv),works,photo)
        ready=current
        current.catch(()=>{if(ready===current)ready=null})
      }
      return ready
    }
    async function render(paging=false){
      const id=++revision
      if(!active())return
      status.textContent='Обновляем PDF…'
      let load
      try{
        const blob=await output()
        if(id!==revision||!active())return
        const pdf=await Paper.openPDF(blob)
        load=pdf.load
        pages=pdf.doc.numPages
        page=Math.min(page,pages)
        const sheet=await pdf.doc.getPage(page)
        const viewport=sheet.getViewport({scale:1.75})
        const canvas=document.createElement('canvas')
        canvas.width=viewport.width
        canvas.height=viewport.height
        canvas.setAttribute('aria-label','Страница '+page+' из '+pages)
        await sheet.render({canvasContext:canvas.getContext('2d'),viewport}).promise
        if(id!==revision||!active())return
        preview.replaceChildren(canvas)
        if(paging)QubitMotion.refresh(canvas)
        status.textContent='A4 · PDF'
        $('#cv-pages').textContent=page+' / '+pages
        editor.querySelector('[data-pf=prev]').disabled=page===1
        editor.querySelector('[data-pf=next]').disabled=page>=pages
      }catch(err){
        if(active()&&id===revision){status.textContent='Не удалось создать PDF';console.error(err)}
      }finally{if(load)await load.destroy()}
    }
    function changed(){
      if(!active())return
      try{
        localStorage.setItem(key,JSON.stringify(cv))
        saved.textContent='Сохранено в этом браузере'
      }catch{saved.textContent='Не удалось сохранить. Проверьте свободное место.'}
      revision++
      ready=null
      clearTimeout(timer)
      timer=setTimeout(render,380)
    }
    function drawSections(){
      sections.innerHTML=cv.sections.map((s,i)=>'<section class="cv-section cv-panel" data-index="'+i+'">'+
        '<div class="cv-row"><input aria-label="Заголовок раздела '+(i+1)+'" maxlength="90" value="'+esc(s.title)+'" placeholder="Название раздела">'+
        button('up','Поднять раздел','up','pf-icon')+button('down','Опустить раздел','down','pf-icon')+
        (s.id==='projects'?'':button('remove','Удалить раздел','close','pf-icon'))+'</div>'+
        (s.id==='projects'?'<small>Отметьте проекты для PDF</small>'+works.map((w,n)=>
          '<label class="cv-include"><input type="checkbox" data-project="'+n+'" '+(cv.projects.includes(w.id)?'checked':'')+'>'+esc(w.project)+'</label>').join(''):
          '<textarea aria-label="'+esc(s.title||'Содержание раздела')+'" name="'+esc(s.id)+'" maxlength="10000" placeholder="Добавьте текст">'+esc(s.body)+'</textarea>')+'</section>').join('')
      const list=sections.children
      if(list.length){
        list[0].querySelector('[data-pf=up]').disabled=true
        list[list.length-1].querySelector('[data-pf=down]').disabled=true
      }
      sections.querySelectorAll('textarea').forEach(fitTextarea)
    }
    function drawPortrait(){
      portrait.innerHTML=(photo?'<img alt="Портрет" src="'+photo+'">':'')+
        '<label class="pf-upload">'+QubitIcons.leading('upload')+'Фото<input type="file" id="cv-photo" accept="image/png,image/jpeg,image/webp"></label>'+
        (photo?button('unphoto','Убрать фото','close','pf-icon'):'')
    }
    async function setPhoto(file){
      try{
        const data=file?await Portfolio.picture(file,true):null
        if(!active())return
        await images('portrait',data?[data]:[])
        photo=data
        cv.photo=!!data
        drawPortrait()
        changed()
      }catch(err){notice(err.message||'Не удалось сохранить фото')}
    }
    fields.oninput=e=>{
      const el=e.target
      if(el.matches('[data-project]')){
        cv.projects=[...fields.querySelectorAll('[data-project]:checked')].map(x=>works[x.dataset.project].id)
      }else if(['fullName','position','contacts'].includes(el.name))cv[el.name]=el.value
      else if(el.closest('.cv-section')){
        const section=cv.sections[el.closest('.cv-section').dataset.index]
        section[el.tagName==='INPUT'?'title':'body']=el.value
      }else return
      changed()
    }
    portrait.onchange=e=>{if(e.target.files[0])setPhoto(e.target.files[0])}
    editor.onclick=async e=>{
      const control=e.target.closest('[data-pf]')
      if(!control||!active())return
      const [action,value]=control.dataset.pf.split(':')
      if(action==='back')return QubitMotion.swap(()=>{show('portfolio');sectionScroller().scrollTop=0})
      if(action==='toggle')return QubitMotion.swap(()=>{
        const viewing=editor.classList.toggle('viewing')
        const title=viewing?'Редактировать':'Предпросмотр'
        control.innerHTML=QubitIcons.leading(viewing?'draw':'preview')
        control.setAttribute('aria-label',title)
        control.title=title
        editor.scrollIntoView({block:'start'})
        if(!viewing)fields.querySelectorAll('textarea').forEach(fitTextarea)
      })
      if(action==='download'){
        if(!cv.fullName.trim()){editor.classList.remove('viewing');fields.querySelector('[name=fullName]').focus();return notice('Укажите ФИО для резюме')}
        control.disabled=true
        try{
          const blob=await output()
          if(active())deliver(blob,cv)
        }catch{notice('Не удалось создать PDF. Повторите попытку.')}
        finally{control.disabled=false}
        return
      }
      if(action==='prev'||action==='next'){
        page=Math.min(pages,Math.max(1,page+(action==='next'?1:-1)))
        return render(true)
      }
      if(action==='unphoto')return setPhoto(null)
      if(action==='reset'){
        if(await confirmAction('Очистить резюме?','Текст и портрет будут удалены. Проекты сохранятся.','Очистить')&&active()){
          await images('portrait',[])
          localStorage.removeItem(key)
          await QubitMotion.swap(()=>show('portfolio'))
        }
        return
      }
      if(action==='import')return importProfile(parsed=>{
        if(!active())return
        for(const k of ['fullName','position','contacts']){
          const input=fields.querySelector('[name='+k+']')
          if(parsed[k])input.value=cv[k]=parsed[k]
        }
        for(const s of parsed.sections){
          if(!s.body)continue
          const item=cv.sections.find(x=>x.id===s.id)
          if(item)item.body=s.body
          else cv.sections.push(s)
        }
        if(editor.classList.contains('viewing'))editor.querySelector('[data-pf=toggle]').click()
        drawSections()
        fields.querySelector('[name=contacts]').dispatchEvent(new Event('input',{bubbles:true}))
        changed()
        notice('Данные перенесены. Проверьте разделы резюме.')
      })
      if(action==='assist')return Portfolio.review(fields,
        [cv.position,...cv.sections.filter(s=>s.body.trim()).map(s=>s.title+'\n'+s.body),...works.filter(w=>cv.projects.includes(w.id)).map(Portfolio.describe)].join('\n'),
        'Напиши короткий раздел «О себе» для резюме от первого лица, без заголовка. Не добавляй неподтверждённые навыки или опыт.',text=>{
          let item=cv.sections.find(s=>s.id==='about')
          if(!item){item={id:'about',title:'О себе'};cv.sections.unshift(item)}
          item.body=text
          drawSections()
          changed()
          sections.querySelector('[name=about]').focus()
        })
      if(['color','layout','font'].includes(action)){
        cv[action]=action==='color'?Number(value):value
        control.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===control)))
        changed()
        return
      }
      const block=control.closest('.cv-section')
      let dest=Number(block?.dataset.index)
      if(action==='section'){
        dest=cv.sections.length
        cv.sections.push({id:'s'+crypto.randomUUID(),title:'',body:''})
      }else if(block){
        if(action==='remove'){
          if(cv.sections[dest].body&&!(await confirmAction('Удалить раздел?',cv.sections[dest].title,'Удалить')))return
          cv.sections.splice(dest,1)
        }else{
          const [s]=cv.sections.splice(dest,1)
          dest+=action==='up'?-1:1
          cv.sections.splice(dest,0,s)
        }
      }else return
      drawSections()
      changed()
      const target=sections.children[dest]
      target?.scrollIntoView({block:'nearest'})
      if(action==='section')target.querySelector('input').focus()
    }
    drawSections()
    drawPortrait()
    saved.textContent='Черновик хранится в этом браузере'
    fields.querySelectorAll('textarea').forEach(fitTextarea)
    sectionScroller().scrollTop=0
    async function init(){
      if(cv.photo){
        try{
          const values=await images('portrait')
          photo=values[0]
          ready=null
          drawPortrait()
        }catch{notice('Портрет недоступен')}
      }
      if(active())render()
    }
    init()
    if(bring)editor.querySelector('[data-pf=import]').click()
  }
  return {open,download}
})()
