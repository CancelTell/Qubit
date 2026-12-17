const preferences=(()=>{
 const {options,criteria,filters,normalize,tabs,parse}=QubitSettings
 const names={theme:'Тема',scale:'Размер текста',pause:'Остановить Кубита',first:'Первая вкладка',start:'Начальный экран',short:'Короткие ответы',skill:'Направление',region:'Регион',hours:'Часов в неделю'}
 const title=(v,k)=>{
   if(k==='hours')return v?'До '+v+' часов':'Без ограничений'
   if(k==='scale')return v+' %'
   if(k==='region'&&!v)return 'Любой'
   if(k==='skill'&&!v)return 'Любое'
   return ({...labels,light:'Светлая',dark:'Тёмная',home:'Диалог',true:'Да',false:'Нет'})[v]||v
 }
 const contrast=matchMedia('(prefers-contrast: more)')
 const syncContrast=()=>document.documentElement.classList.toggle('contrast',contrast.matches)
 contrast.addEventListener('change',syncContrast)
 syncContrast()
 const key=()=> 'qubit-ui/'+JSON.stringify([S.user?.login||null,S.demo])
 const read=()=>normalize(JSON.parse(localStorage.getItem(key())||'null'))
 function palette(theme,preview=false){
   const dark=theme==='dark'
   Desk.palette(dark)
   document.documentElement.classList.toggle('night',dark)
   const button=$('header [data-a=theme]')
   if(button){
     button.setAttribute('aria-pressed',String(dark))
     button.title=dark?'Включить светлую тему':'Включить тёмную тему'
   }
   if(!preview) {
     try { localStorage.setItem('qubit-palette',theme) } catch {}
   }
 }
 function toggleTheme(button){
   const old=read()
   const p={...old,theme:old.theme==='dark'?'light':'dark'}
   localStorage.setItem(key()+'/undo',JSON.stringify(old))
   localStorage.setItem(key(),JSON.stringify(p))
   return QubitMotion.theme(button,()=>palette(p.theme))
 }
 function paint(p=read(),preview=false){
   const root=document.documentElement
   palette(p.theme,preview)
   root.classList.toggle('largeText',p.scale>110)
   root.style.setProperty('--scale',p.scale/100)
   root.toggleAttribute('data-qubit-paused',p.pause)
   document.querySelectorAll('qubit-agent').forEach(el=>el.toggleAttribute('paused',p.pause))
   if(!$('nav'))return
   const nav=$('nav')
   const order=[...new Set([p.first,...p.favorites,...tabs])]
   order.forEach((t,i)=>{
     const b=nav.querySelector('[data-a='+t+']')
     b.hidden=p.hidden.includes(t)||Desk.inPane(t)
     const text=labels[t]+(p.favorites.includes(t)?', в избранном':'')
     const caption=b.querySelector('span')
     if(caption.textContent!==labels[t])caption.textContent=labels[t]
     b.setAttribute('aria-label',text)
     b.classList.toggle('favorite',p.favorites.includes(t))
     if(nav.children[i]!==b)nav.insertBefore(b,nav.children[i])
   })
   studio.nav({keepPosition:true})
 }
 function preview(p,undo=false,t=''){
   const old=read()
   const changes=Object.keys(names).filter(k=>old[k]!==p[k]).map(k=>names[k]+' — '+title(p[k],k))
   for(const k of ['hidden','favorites'])if(String(old[k])!==String(p[k]))changes.push((k==='hidden'?'Скрытые':'Избранные')+' — '+(p[k].map(title).join(', ')||'нет'))
   pop('Предпросмотр','<p>'+esc(changes.join(' · ')||'Без изменений')+'</p>'+
   (/роль|админ|пароль|рейтинг|скрипт|css|фон|цвет кноп/.test(t)?'<p>Изменения вне списка настроек недоступны.</p>':'')+
   '<div class="line"><button class="dark" id="accept">'+QubitIcons.leading('check')+'Применить</button>'+btn('close','Отмена')+'</div>')
   paint(p,true)
   const scope=key()
   modal.addEventListener('close',()=>paint(),{once:true})
   $('#accept').onclick=()=>{
     if(scope!==key())return
     if(undo)localStorage.removeItem(scope+'/undo')
     else localStorage.setItem(scope+'/undo',JSON.stringify(old))
     localStorage.setItem(scope,JSON.stringify(p))
     refreshFilters(old,p)
     QubitMotion.dismiss(modal)
     paint()
     notice('Настройки сохранены')
   }
 }
 function restore(){
   const old=localStorage.getItem(key()+'/undo')
   if(old)preview({...normalize(JSON.parse(old)),...filters(read())},true)
   else notice('Нет сохранённого изменения')
 }
 function menuOptions(p){
   const rows=tabs.map(t=>{
     const star='Избранное · '+labels[t]
     const show='В меню · '+labels[t]
     return '<div class="menu-row"><span>'+QubitIcons.svg(QubitIcons.forAction(t),19)+labels[t]+'</span>'+
       '<label class="menu-star" title="'+star+'"><input type="checkbox" name="favorites" value="'+t+'" aria-label="'+star+'"'+
       (p.favorites.includes(t)?' checked':'')+'>'+QubitIcons.svg('star',21)+'</label>'+
       '<label class="menu-switch" title="'+show+'"><input role="switch" type="checkbox" name="visible" value="'+t+'" aria-label="'+show+'"'+
       (p.hidden.includes(t)?'':' checked')+'><span></span></label></div>'
   })
   return '<div class="menu-prefs" role="group" aria-label="Разделы меню">'+
     '<div class="menu-columns"><strong>Разделы</strong><span>Избранное</span><span>В меню</span></div>'+
     rows.join('')+'</div>'
 }
 function select(k,p){
   const values=criteria[k]||options[k]
   return '<label>'+names[k]+'<select name="'+k+'">'+values.map((v,i)=>
     '<option value="'+i+'"'+(v===p[k]?' selected':'')+'>'+esc(title(v,k))+'</option>').join('')+'</select></label>'
 }
 function toggle(name,label,checked){
   return '<label class="pref-toggle menu-switch">'+label+'<input type="checkbox" role="switch" name="'+name+'"'+
     (checked?' checked':'')+'><span></span></label>'
 }
 function draft(){
   if(!modal.open||!$('#personal'))return
   const data=new FormData($('#personal'))
   const next={...filters(read()),short:data.has('short'),pause:!data.has('animate')}
   for(const k of ['theme','scale','start','first'])next[k]=options[k][+data.get(k)]
   const visible=data.getAll('visible')
   return normalize({...next,hidden:tabs.filter(t=>!visible.includes(t)),favorites:data.getAll('favorites')})
 }
 function open(p=read()){
   pop('Настройки',
     '<form class="stack" id="personal">'+
       '<div class="split">'+select('theme',p)+select('scale',p)+'</div>'+
       '<div class="pref-toggles">'+toggle('animate','Анимация Кубита',!p.pause)+toggle('short',names.short,p.short)+'</div>'+
       '<div class="split">'+select('start',p)+select('first',p)+'</div>'+
       menuOptions(p)+submit('Предпросмотр','preview')+
       '<div class="pref-reset">'+btn('resetUI','Сбросить','bare')+btn('undoUI','Вернуть','bare')+'</div>'+
     '</form>'+
     '<div class="pref-links"><button type="button" data-studio="arrange">'+QubitIcons.leading('tabs')+'Мои вкладки</button>'+
       btn('responses',labels.responses)+btn('chats','Мои чаты')+btn('memory','Моя память')+'</div>'+
     (S.user?'<div class="pref-links">'+btn('pushUI','Сохранить настройки на сервере')+btn('pullUI','Загрузить с сервера')+btn('pushWorks','Передать работы в профиль')+btn('cloud','Мой профиль')+'</div>':''))
   $('#personal').onsubmit=e=>{
     e.preventDefault();e.stopPropagation()
     preview(draft())
   }
 }
 function reset(){preview({...normalize(),...filters(read())})}
 function filterButton(p=read()){
   const active=Object.entries(filters(p)).filter(([,v])=>v)
   const caption=active.length?'Фильтры · '+active.map(([k,v])=>title(v,k)).join(' · '):'Фильтры'
   const count=active.length?'<b class="filter-count">'+active.length+'</b>':''
   return '<button type="button" class="job-filter-button" data-a="jobFilters" aria-haspopup="dialog" aria-label="'+
     esc(caption)+'" title="'+esc(caption)+'">'+QubitIcons.svg('options',18)+'<span>Фильтры</span>'+count+'</button>'
 }
 function paintFilters(p){
   const button=$('.hero .job-filter-button')
   if(!button)return
   button.outerHTML=filterButton(p)
 }
 function refreshFilters(old,next){
   if(JSON.stringify(filters(old))===JSON.stringify(filters(next)))return
   paintFilters(next)
   if(tab==='jobs'||tab==='internships')career.render(tab)
 }
 function openFilters(){
   const p=read(),scope=key()
   pop('Фильтры','<form class="stack" id="job-filters">'+
     '<p>Для вакансий, стажировок и подбора в чате.</p>'+
     Object.keys(criteria).map(k=>select(k,p)).join('')+
     '<small>При лимите часов скроем позиции без данных о нагрузке.</small>'+
     '<div class="filter-actions"><button type="reset">'+QubitIcons.leading('rotate')+'Сбросить</button>'+
       submit('Применить')+'</div></form>')
   const form=$('#job-filters')
   form.onsubmit=form.onreset=e=>{
     e.preventDefault();e.stopPropagation()
     if(key()!==scope)return
     const next={}
     const data=new FormData(form)
     for(const [k,values] of Object.entries(criteria))next[k]=values[e.type==='reset'?0:+data.get(k)]
     saveFilters(next)
   }
 }
 function saveFilters(next){
   const old=read()
   const p={...old,...filters(next)}
   localStorage.setItem(key(),JSON.stringify(p))
   if(modal.open)modal.addEventListener('close',()=>{
     const button=$(tab==='home'?'.hero .job-filter-button':'.jobFilters .job-filter-button')
     if(!modal.open)button?.focus({preventScroll:true})
   },{once:true})
   QubitMotion.dismiss(modal)
   refreshFilters(old,p)
 }
 const versions=new Map()
 async function cloud(op){
   const scope=key(),profile=await call('v1/profile')
   if(key()!==scope)return
   if(op==='pullUI'){
     versions.set(scope,profile.version)
     if(!profile.settings)return notice('Настройки ещё не загружены на сервер')
     return preview(normalize(profile.settings))
   }
   if(op==='cloud'){
     pop('Мой профиль','<pre>'+esc(JSON.stringify(profile,null,2))+'</pre>'+btn('deleteCloud','Удалить данные профиля'))
     return
   }
   const operation=op==='pushUI'?'settings':op==='pushWorks'?'portfolio':'delete'
   const value=operation==='portfolio'?career.read().works:operation==='settings'?read():undefined
   if(operation==='settings'&&profile.settings&&versions.get(scope)!==profile.version)throw Error('Сначала загрузите текущие настройки с сервера')
   const version=profile.version
   pop(operation==='delete'?'Удалить из профиля?':'Передать данные?','<p>Сервер Qubit · '+esc(S.user.login)+' · версия '+version+'</p><pre>'+esc(JSON.stringify(value??profile,null,2))+'</pre><button id="approve" class="dark">Подтвердить</button>')
   $('#approve').onclick=async e=>{
     e.target.disabled=true
     try{
       if(scope!==key())return
       const {ticket}=await call('v1/preview',{version,operation,value})
       const result=await call('v1/confirm',{ticket})
       versions.set(scope,result.version)
       QubitMotion.dismiss(modal)
       notice('Профиль обновлён')
     }catch(err){error(err)}
   }
 }
 function personal(){
   const data=JSON.stringify({settings:read(),memory,chats:QubitChat.list(),career:career.read(),resume:Portfolio.readCV()},null,2)
   pop('На устройстве','<pre>'+esc(data)+'</pre><button id="exportUI">'+QubitIcons.leading('save')+'Скачать JSON</button>'+btn('forget','Удалить с устройства'))
   $('#exportUI').onclick=()=>{
     const a=document.createElement('a')
     a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}))
     a.download='Qubit.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
   }
 }
 function forget(){
   pop('Удалить с устройства?','<p>Будут удалены резюме, проекты, фотографии, отклики, чаты, вкладки, файлы и заметки этого профиля в браузере.</p><pre>'+esc(JSON.stringify({settings:read(),memory,chats:QubitChat.list(),career:career.read(),resume:Portfolio.readCV()},null,2))+'</pre><button id="erase">'+QubitIcons.leading('clear')+'Подтвердить удаление</button>')
   $('#erase').onclick=async()=>{
     try{await studio.forget();await Portfolio.forget()}catch{return notice('Не удалось удалить материалы')}
     career.forget()
     trail.clear()
     localStorage.removeItem(key());localStorage.removeItem(key()+'/undo')
     QubitChat.forget()
     switchChat()
     QubitMotion.swap(()=>{paintFilters(read());paint();show('home')})
   }
 }
 return {open,draft,read,paint,toggleTheme,reset,filterButton,openFilters,clearFilters:()=>saveFilters({}),restore,personal,forget,cloud,preview,command(t){
   if(/верни как было/.test(t)){restore();return true}
   if(/забудь мои предпочтения/.test(t)){preview(normalize());return true}
   if(/^открой фильтры/.test(t)){openFilters();return true}
   if(/открой настройки/.test(t)){open();return true}
   const next=parse(t,read())
   if(next){preview(next,false,t);return true}
   return false
 }}
})()