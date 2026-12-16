const preferences=(()=>{
 const {options,normalize,tabs,parse}=QubitSettings
 const names={theme:'Тема',scale:'Текст, %',contrast:'Повышенный контраст',compact:'Компактные карточки',still:'Уменьшить движение',pause:'Остановить Кубита',first:'Первая вкладка',start:'Начальный экран',short:'Короткие ответы',skill:'Направление',region:'Регион',hours:'Максимум часов в неделю'}
 const title=v=>({...labels,light:'Светлая',dark:'Тёмная',home:'Диалог',true:'Да',false:'Нет'})[v]||v||'Любые'
 const key=()=> 'qubit-ui/'+JSON.stringify([S.user?.login||null,S.demo])
 const read=()=>normalize(JSON.parse(localStorage.getItem(key())||'null'))
 function palette(theme,preview=false){
   const dark=theme==='dark'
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
   root.classList.toggle('contrast',p.contrast)
   root.classList.toggle('compact',p.compact)
   root.classList.toggle('largeText',p.scale>110)
   root.classList.toggle('still',p.still)
   root.style.setProperty('--scale',p.scale/100)
   root.toggleAttribute('data-qubit-paused',p.pause||p.still)
   document.querySelectorAll('qubit-agent').forEach(el=>el.toggleAttribute('paused',p.pause||p.still))
   if(!$('nav'))return
   const nav=$('nav')
   const order=[...new Set([p.first,...p.favorites,...tabs])]
   order.forEach((t,i)=>{
     const b=nav.querySelector('[data-a='+t+']')
     b.hidden=p.hidden.includes(t)
     const text=(p.favorites.includes(t)?'★ ':'')+labels[t]
     const caption=b.querySelector('span')
     if(caption.textContent!==labels[t])caption.textContent=labels[t]
     b.setAttribute('aria-label',text)
     b.classList.toggle('favorite',p.favorites.includes(t))
     if(nav.children[i]!==b)nav.insertBefore(b,nav.children[i])
   })
   studio.nav()
 }
 function preview(p,undo=false,t=''){
   const old=read()
   const changes=Object.keys(names).filter(k=>old[k]!==p[k]).map(k=>names[k]+' — '+title(p[k]))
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
     QubitMotion.dismiss(modal)
     paint()
     notice('Настройки сохранены')
   }
 }
 function restore(){
   const old=localStorage.getItem(key()+'/undo')
   if(old)preview(normalize(JSON.parse(old)),true)
   else notice('Нет сохранённого изменения')
 }
 function menuOptions(p){
   const rows=tabs.map(t=>{
     const star='Избранное · '+labels[t]
     const show='В меню · '+labels[t]
     return '<div class="menu-row"><span>'+QubitIcons.svg(t,19)+labels[t]+'</span>'+
       '<label class="menu-star" title="'+star+'"><input type="checkbox" name="favorites" value="'+t+'" aria-label="'+star+'"'+
       (p.favorites.includes(t)?' checked':'')+'>'+QubitIcons.svg('star',21)+'</label>'+
       '<label class="menu-switch" title="'+show+'"><input role="switch" type="checkbox" name="visible" value="'+t+'" aria-label="'+show+'"'+
       (p.hidden.includes(t)?'':' checked')+'><span></span></label></div>'
   })
   return '<div class="menu-prefs" role="group" aria-label="Разделы меню">'+
     '<div class="menu-columns"><strong>Разделы</strong><span>Избранное</span><span>В меню</span></div>'+
     rows.join('')+'</div>'
 }
 function open(){
   const p=read()
   const selects=Object.entries(options).map(([k,values])=>'<label>'+names[k]+'<select name="'+k+'">'+values.map((v,i)=>'<option value="'+i+'" '+(v===p[k]?'selected':'')+'>'+esc(title(v))+'</option>').join('')+'</select></label>').join('')
   pop('Настройки','<div class="line section-tools"><button type="button" data-studio="arrange">'+QubitIcons.leading('tabs')+'Мои вкладки</button>'+[...tabs,'responses'].map(t=>btn(t,labels[t])).join('')+'</div>'+
    '<form class="stack" id="personal"><div class="split">'+selects+'</div>'+menuOptions(p)+submit('Предпросмотр','preview')+'</form>'+
    '<div class="line">'+btn('resetUI','Сбросить')+btn('undoUI','Верни как было')+btn('memory','Моя память')+btn('chats','Мои чаты')+(solAvailable()?'':btn('resetDialog','Сбросить поиск'))+'</div>'+
    (S.user?'<div class="line">'+btn('pushUI','Сохранить настройки на сервере')+btn('pullUI','Загрузить с сервера')+btn('pushWorks','Передать работы в свой профиль')+btn('cloud','Мой профиль')+'</div>':''))
   $('#personal').onsubmit=e=>{
     e.preventDefault();e.stopPropagation()
     const data=new FormData(e.target)
     const next=Object.fromEntries(Object.entries(options).map(([k,a])=>[k,a[+data.get(k)]]))
     const visible=data.getAll('visible')
     preview(normalize({...next,hidden:tabs.filter(t=>!visible.includes(t)),favorites:data.getAll('favorites')}))
   }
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
   const data=JSON.stringify({settings:read(),memory,chats:QubitChat.list(),career:career.read()},null,2)
   pop('На устройстве','<pre>'+esc(data)+'</pre><button id="exportUI">'+QubitIcons.leading('save')+'Скачать JSON</button>'+btn('forget','Удалить с устройства'))
   $('#exportUI').onclick=()=>{
     const a=document.createElement('a')
     a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}))
     a.download='Qubit.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
   }
 }
 function forget(){
   pop('Удалить с устройства?','<p>Также будут удалены все ваши чаты, вкладки, файлы и заметки в этом браузере.</p><pre>'+esc(JSON.stringify({settings:read(),memory,chats:QubitChat.list(),career:career.read()},null,2))+'</pre><button id="erase">'+QubitIcons.leading('clear')+'Подтвердить удаление</button>')
   $('#erase').onclick=async()=>{
     try{await studio.forget()}catch{return notice('Не удалось удалить материалы')}
     career.clear()
     localStorage.removeItem(key());localStorage.removeItem(key()+'/undo')
     QubitChat.forget()
     switchChat()
     paint();show('home')
   }
 }
 return {open,read,paint,toggleTheme,restore,personal,forget,cloud,preview,command(t){
   if(/верни как было/.test(t)){restore();return true}
   if(/забудь мои предпочтения/.test(t)){preview(normalize());return true}
   if(/открой настройки/.test(t)){open();return true}
   const next=parse(t,read())
   if(next){preview(next,false,t);return true}
   return false
 }}
})()