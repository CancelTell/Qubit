// Store each conversation separately. Only the selected thread contributes to an AI request.
globalThis.QubitChat=(()=>{
  const lifetime=30*60*1000
  const legacy='qubit-dialog-v2'
  const temporary=new Map()
  const validId=id=>/^[a-f0-9-]{36}$/.test(id)
  const blank=()=>({id:crypto.randomUUID(),title:'',updated:Date.now(),entries:[]})
  let prefix,active
  const key=id=>prefix+id
  const name=chat=>chat.title||chat.entries[0]?.question.replace(/\s+/g,' ').slice(0,64)||'Новый чат'
  const fresh=chat=>chat.expires>Date.now()
  function get(id){
    if(!validId(id))return
    if(temporary.has(id))return temporary.get(id)
    try{
      const data=JSON.parse(localStorage.getItem(key(id)))
      if(data?.id===id&&typeof data.title==='string'&&Array.isArray(data.entries)&&
        data.entries.every(e=>typeof e?.question==='string'&&typeof e.answer==='string'))return data
    }catch{}
  }
  function list(){
    const ids=new Set(temporary.keys())
    try{
      for(const k of Object.keys(localStorage))if(k.startsWith(prefix))ids.add(k.slice(prefix.length))
    }catch{}
    return Array.from(ids,get).filter(Boolean).sort((a,b)=>b.updated-a.updated)
  }
  function put(chat){
    if(active?.id===chat.id)active=chat
    try{
      localStorage.setItem(key(chat.id),JSON.stringify(chat))
      temporary.delete(chat.id)
      return true
    }catch{
      temporary.set(chat.id,chat)
      notice('Не удалось сохранить чат на устройстве. Последние изменения доступны только в этой вкладке.')
      return false
    }
  }
  function select(chat){
    active=chat||blank()
    try{localStorage.setItem(key('active'),active.id)}catch{}
  }
  function mount(state){
    const scope=JSON.stringify([state.user?.login||null,!!state.demo])
    const next='qubit-chats/'+scope+'/'
    if(next!==prefix){
      temporary.clear()
      prefix=next
    }
    let id
    try{id=localStorage.getItem(key('active'))}catch{}
    // Migrate only the current visitor's unexpired session from the previous version.
    try{
      const data=JSON.parse(sessionStorage.getItem(legacy))
      if(data?.scope===scope){
        const entries=data.entries.filter(e=>e?.ai&&typeof e.question==='string'&&typeof e.answer==='string')
          .map(({question,answer,requestId})=>({question,answer,requestId}))
        if(!fresh(data)||!entries.length)sessionStorage.removeItem(legacy)
        else{
          const chat={...blank(),entries,expires:data.expires,count:entries.length,context:QubitSearch.context(data.context)}
          if(put(chat))sessionStorage.removeItem(legacy)
          id=chat.id
        }
      }
    }catch{}
    select(get(id)||list()[0])
  }
  function save(context,question,result,requestId){
    const stored=get(active.id)
    if(!stored&&(active.entries.length||active.title))return
    const chat=stored||active
    const entry={question,answer:result.text,requestId,cards:result.cards.map(({type,id})=>({type,id}))}
    const count=fresh(chat)?Math.min(3,chat.count+1):1
    const updated=Date.now()
    put({...chat,updated,entries:[...chat.entries,entry],context:QubitSearch.context(context),count,expires:updated+lifetime})
    label()
    if(modal.open&&$('[data-a=newChat]'))manager()
  }
  function recent(){
    if(!fresh(active)||!Number.isInteger(active.count)||active.count<1)return []
    return active.entries.slice(-3).slice(-active.count).map(e=>({question:e.question.slice(0,300),answer:e.answer.slice(0,350)}))
  }
  function remove(id){
    localStorage.removeItem(key(id))
    temporary.delete(id)
    if(active.id===id)select(list()[0])
  }
  function forget(){
    for(const k of Object.keys(localStorage))if(k.startsWith(prefix))localStorage.removeItem(k)
    temporary.clear()
    active=blank()
  }
  const icon=path=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+path+'"/></svg>'
  const launcher=()=>'<button type="button" class="chat-switch" data-a="chats" aria-haspopup="dialog">'+
    icon('M7 4h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-6l-6 3v-4a4 4 0 0 1-2-3V8a4 4 0 0 1 4-4Z M8 9h8 M8 13h5')+
    'Чаты<span></span></button>'
  function label(){
    const el=$('.chat-switch')
    if(!el)return
    const current=(active.title||active.entries.length)?name(active):''
    el.querySelector('span').textContent=current
    el.title=current?'Чаты · '+current:'Чаты'
  }
  function row(chat){
    const title=esc(name(chat)),id=chat.id
    const time=new Date(chat.updated)
    const day=time.toLocaleDateString('ru-RU',{day:'numeric',month:'short'})
    const date=day+'<span>, '+time.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})+'</span>'
    const action=(op,text,path)=>'<button type="button" class="bare chat-'+op+'" data-a="chat'+op+':'+id+'" title="'+text+'" aria-label="'+text+' чат «'+title+'»">'+icon(path)+'</button>'
    return '<div class="chat-row"><button type="button" class="bare chat-open" data-a="chatopen:'+id+'"'+
      (id===active.id?' aria-current="true"':'')+' title="'+title+'"><b>'+title+'</b><small>'+
      (temporary.has(id)?'Только во вкладке':date)+(id===active.id?' · Открыт':'')+'</small></button>'+
      action('rename','Переименовать','m15 5 4 4 M4 20l5-1L21 7a2 2 0 0 0-4-4L5 15Z')+
      action('delete','Удалить','M3 6h18 M9 6V3h6v3 M5 6l1 14h12l1-14 M10 10v6 M14 10v6')+'</div>'
  }
  function manager(){
    const chats=list()
    pop('Чаты с Кубитом','<button type="button" class="dark chat-new" data-a="newChat">'+icon('M5 12h14 M12 5v14')+'Новый чат</button>'+
      (chats.length?'<div class="chat-list">'+chats.map(row).join('')+'</div>':'<p>Здесь появятся ваши разговоры с Кубитом.</p>')+
      '<small>Чаты хранятся в этом браузере. '+(S.user?'У каждого аккаунта свой список.':'Гостевые чаты видны всем, кто откроет сайт здесь без входа.')+'</small>')
  }
  function rename(chat){
    pop('Переименовать чат','<form class="stack" id="renameChat">'+field('title','Название',name(chat),'text','maxlength="64" required autocomplete="off"')+
      '<div class="line">'+btn('chats','Отмена')+submit('Сохранить')+'</div></form>')
    const form=$('#renameChat'),input=form.querySelector('input')
    input.select()
    form.onsubmit=e=>{
      e.preventDefault()
      e.stopPropagation()
      const title=input.value.trim()
      if(!title)return error(Error('Введите название чата'))
      const current=get(chat.id)
      if(current)put({...current,title})
      label()
      manager()
    }
  }
  function create(){
    select(blank())
    const saved=put(active)
    switchChat()
    if(saved)notice('Новый чат создан')
  }
  async function action(op,id){
    const chat=get(id)
    if(!chat)return manager()
    if(op==='chatrename')return rename(chat)
    if(op==='chatdelete'){
      if(!await confirmAction('Удалить чат?','Переписка «'+name(chat)+'» будет удалена из этого браузера. Вкладки и файлы сохранятся.','Удалить'))return
      const changed=active.id===id
      remove(id)
      if(changed)switchChat()
      notice('Чат удалён')
      return
    }
    if(id===active.id&&tab==='home'&&solAvailable())return QubitMotion.dismiss(modal)
    select(chat)
    switchChat()
  }
  // An answer in another tab must not resurrect a conversation deleted here.
  addEventListener('storage',e=>{
    if(!active||!$('header')||e.storageArea!==localStorage)return
    if(e.key!==null&&(!e.key.startsWith(prefix)||e.key===key('active')))return
    if(e.key===null||e.key===key(active.id)){
      const chat=get(active.id)
      if(!chat){
        select(list()[0])
        switchChat(true)
      }else{
        const changed=active.entries.at(-1)?.requestId!==chat.entries.at(-1)?.requestId
        active=chat
        label()
        if(changed&&!pendingTurn&&solAvailable())renderDialog()
      }
    }
    if(modal.open&&$('[data-a=newChat]'))manager()
  })
  return {mount,save,recent,forget,launcher,label,manager,action,create,list,
    id:()=>active.id,history:()=>active.entries,context:()=>fresh(active)?QubitSearch.context(active.context):{}}
})()
