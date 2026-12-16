// Pending reads belong to the current composer, never to the next chat or visitor.
const ChatInputs = (() => {
  const {svg} = QubitIcons
  const {limit} = ChatDocuments
  const audioFile = file => file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|oga|opus|aac|webm|flac)$/i.test(file.name)
  const mic = () => '<button class="bare voice-button" type="button" data-input="mic" aria-label="Записать голосовое сообщение" title="Записать голосовое сообщение">'+svg('mic')+'</button>'
  const tools = () => '<button class="dark file-choice" data-input="file">'+svg('clip')+'Прикрепить к вопросу</button>'+
    '<small>Фото, PDF, DOCX, ODT, XLSX, PPTX, TXT, MD, CSV или аудио. Можно перетащить файл в чат или вставить из буфера.</small>'
  let job
  function cancel(){
    if(!job)return
    const old = job
    job = null
    old.controller.abort()
    old.bar.remove()
    old.form.querySelectorAll('button').forEach(b=>b.disabled=false)
    old.form.removeAttribute('aria-busy')
  }
  function begin(){
    const form = $('#ask')
    const bar = document.createElement('div')
    bar.className = 'input-progress'
    bar.innerHTML = '<span role="status"></span><button type="button" class="dark" hidden>'+svg('stop',16)+'Готово</button>'+
      '<button type="button" class="bare" aria-label="Отменить">'+svg('close',18)+'</button>'
    bar.lastChild.onclick = cancel
    const stop = bar.querySelector('.dark')
    form.closest('.composer').prepend(bar)
    form.querySelectorAll('button').forEach(b=>b.disabled=true)
    form.setAttribute('aria-busy','true')
    const task = job = {form,bar,controller:new AbortController()}
    task.status = (message,end)=>{
      if(job!==task)return
      bar.firstChild.textContent = message
      stop.hidden = !end
      stop.onclick = end || null
      bar.classList.toggle('recording',!!end)
    }
    return task
  }
  function preview({label,body,image,warning},index=0){
    const count = body ? Math.ceil(body.length/limit) : 1
    const part = () => body?.slice(index*limit,(index+1)*limit)
    const caption = () => label+(count>1 ? ' · фрагмент '+(index+1)+' из '+count : '')
    const apply = () => {
      const excerpt = part()
      if(!image && !excerpt?.trim())return notice('Выберите фрагмент с текстом.')
      studio.setAttachment(image ? {image} : {excerpt},caption(),inspect)
    }
    function inspect(){
      pop(label,'<p>При отправке Кубит получит '+(image?'этот снимок.':'только показанный текст.')+'</p>'+
        (image?'<img class="file-preview" alt="Вложение">':'<pre class="file-preview"></pre>')+
        (warning?'<small>'+esc(warning)+'</small>':'')+
        (count>1?'<div class="fragment-nav"><button aria-label="Предыдущий фрагмент">'+svg('prev')+'</button><span></span>'+
          '<button aria-label="Следующий фрагмент">'+svg('next')+'</button></div><button class="dark" id="use-fragment">К вопросу</button>':''))
      const view = $('.file-preview')
      if(image)view.src='data:image/png;base64,'+image
      else view.textContent=part()
      if(count<=1)return
      const nav=$('.fragment-nav')
      let page=index
      const display = n=>{
        if(page!==n)QubitMotion.appear(view,3)
        page=n
        view.textContent=body.slice(n*limit,(n+1)*limit)
        view.scrollTop=0
        nav.firstChild.disabled=n===0
        nav.lastChild.disabled=n===count-1
        nav.querySelector('span').textContent=(n+1)+' из '+count
      }
      nav.firstChild.onclick=()=>display(page-1)
      nav.lastChild.onclick=()=>display(page+1)
      $('#use-fragment').onclick=()=>{index=page;QubitMotion.after(modal,apply)}
      display(page)
    }
    apply()
    if(warning || count>1)notice(warning || 'Выбран первый фрагмент. Нажмите на вложение, чтобы сменить его.')
  }
  function transcript(form,text){
    const box=form.elements.q
    const combined=[box.value.trimEnd(),text].filter(Boolean).join(' ')
    if(combined.length<=box.maxLength){
      box.value=combined
      box.dispatchEvent(new Event('input',{bubbles:true}))
      box.focus({preventScroll:true})
      box.setSelectionRange(box.value.length,box.value.length)
      return
    }
    pop('Расшифровка','<p>Текст не помещается в вопрос. Его можно отредактировать и добавить как вложение.'+
      (studio.attached()?' Оно заменит текущее вложение.':'')+'</p>'+
      '<textarea aria-label="Расшифровка" maxlength="24000"></textarea><button class="dark" id="use-speech">Прикрепить текст</button>')
    const draft=$('dialog textarea')
    draft.value=text
    draft.dispatchEvent(new Event('input',{bubbles:true}))
    $('#use-speech').onclick=()=>{
      if(!draft.value.trim())return
      QubitMotion.after(modal,()=>preview({label:'Расшифровка',body:draft.value.trim()}))
    }
  }
  async function prepare(file) {
    if(job || !available())return
    if (file && !audioFile(file) && studio.attached()) {
      if (!await confirmAction('Заменить вложение?', 'К одному вопросу можно прикрепить один файл.', 'Заменить')) return
      if (!available() || job) return
    }
    const task=begin(), {form,controller,status}=task, {signal}=controller
    try {
      if(file && (!file.size || file.size>100*1024*1024))throw Error('Выберите непустой файл до 100 МБ.')
      if(!file || audioFile(file)){
        task.recording=!file
        status('Ожидаю разрешения на запись…')
        const audio = file || await VoiceInput.record(signal,status)
        signal.throwIfAborted()
        task.recording=false
        const text = await VoiceInput.transcribe(audio,signal,status)
        if(job===task && form.isConnected)transcript(form,text)
      } else {
        status('Читаю файл…')
        const result = await ChatDocuments.read(file,signal)
        if(job===task && form.isConnected)preview(result)
      }
    } catch(e) {
      if(!signal.aborted)notice(e instanceof DOMException?'Не удалось открыть файл в этом браузере.':e.message)
    } finally { if(job===task)cancel() }
  }
  const available=()=>!!$('#ask') && tab==='home' && !modal.open
  function add(files){
    if(files?.length>1)return notice('К вопросу можно добавить один файл.')
    if(files?.length)prepare(files[0])
  }
  document.addEventListener('click',e=>{
    const action=e.target.closest('[data-input]')?.dataset.input
    if(action==='mic')prepare()
    if(action!=='file')return
    const form=$('#ask'), chat=QubitChat.id()
    const input=document.createElement('input')
    input.type='file'
    input.accept='image/*,audio/*,.pdf,.docx,.odt,.xlsx,.pptx,.txt,.csv,.tsv,.md,.json,.log,.sql,.py,.js,.ts,.css,.ogg,.oga,.opus,.webm,.m4a,.mp3,.wav'
    // Open the system picker in the original click, then wait for the sheet to leave.
    const closed=QubitMotion.dismiss(modal)
    input.onchange=async()=>{
      if(await closed && form.isConnected && chat===QubitChat.id())add(input.files)
    }
    input.click()
  })
  document.addEventListener('paste',e=>{
    if(!available() || !e.clipboardData?.files.length || e.target.closest('.studio-pane'))return
    e.preventDefault()
    add(e.clipboardData.files)
  })
  let dragTimer
  for(const name of ['dragover','drop'])document.addEventListener(name,e=>{
    if(!available() || !e.dataTransfer?.types.includes('Files'))return
    e.preventDefault()
    const composer=$('.composer')
    clearTimeout(dragTimer)
    if(name==='drop'){
      composer.classList.remove('dragging')
      add(e.dataTransfer.files)
    }else{
      composer.classList.add('dragging')
      dragTimer=setTimeout(()=>composer.classList.remove('dragging'),180)
    }
  })
  window.addEventListener('pagehide',cancel)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && job?.recording)cancel()
  })
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && job){e.stopImmediatePropagation();cancel()}})
  return {tools,mic,cancel,busy:()=>!!job,stopRecording:()=>{if(job?.recording)cancel()}}
})()
