// One live conversation belongs to the shell. Additional sections have their
// own document, so their filters, IDs, forms and scroll positions stay independent.
const Desk = (() => {
  const bridge = window.frameElement?.qubitPane
  const child = !!bridge
  const svg = QubitIcons.svg
  const phone = matchMedia('(max-width:760px)')
  const names = {home:'Кубит',...labels,work:'Кабинет'}
  const templates = [...document.querySelectorAll('link[rel=stylesheet],script[src]')]
    .filter(el=>/^[\w-]+\.(css|js)$/.test(el.getAttribute('src')||el.getAttribute('href')))
  const assets = kind=>templates.filter(el=>el.localName===kind).map(el=>{
    const node=el.cloneNode(false)
    const attr=kind==='link'?'href':'src'
    node.setAttribute(attr,new URL(node.getAttribute(attr)+'?pane=1',document.baseURI).href)
    return node.outerHTML
  }).join('')
  const shell = child ? '' : '<!doctype html><html lang="ru" class="desk-child"><meta charset="utf-8">'+
    assets('link')+'<div id="app"></div><dialog aria-labelledby="dialog-title"></dialog><div id="toast" role="status"></div>'+assets('script')+'</html>'
  let board, primary, chat, current, expanded, guide, firstRequest=true, fresh=false
  const extras=[]
  const windows=()=>[primary,...extras,chat].filter(Boolean).sort((a,b)=>(a.slotOrder??Infinity)-(b.slotOrder??Infinity))
  const sectionsOpen=()=>windows().filter(p=>p!==chat)
  const inPane=key=>sectionsOpen().some(p=>p.dataset.section===key)
  const pinned=()=>!!chat
  const active=()=>!!board
  const context=()=>chat?current?.dataset.section:undefined
  const animate=()=>QubitMotion.enabled()&&!preferences.read().pause
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
  const ratios={columns:58,rows:50,mobile:50}
  const capacity=()=>phone.matches?2:4
  const title=key=>names[key]||'Раздел'
  const icon=key=>key==='home'?'chat':key==='responses'?'mail':key==='work'?'user':key
  const storage='qubit-visited'
  try{
    fresh=!child&&!Object.keys(localStorage).some(k=>k.startsWith('qubit-'))&&
      !document.cookie.split(';').some(c=>c.trim().startsWith(storage+'='))
  }catch{}
  function visit(response){
    if(!firstRequest)return
    firstRequest=false
    if(response.headers.has('X-Qubit-Returning'))fresh=false
  }
  function markVisit(){
    fresh=false
    try{
      localStorage.setItem(storage,'1')
      document.cookie=storage+'=1; Max-Age=31536000; SameSite=Lax'
    }catch{}
  }
  // A short pane or a document can hide the companion without changing routes.
  // Reserve the same space in the toolbar so swapping the icon never moves the tabs.
  const companionSize=new ResizeObserver(logoState)
  // Reserve the actual height of the fixed dock, including wrapped document titles.
  const dockSize=new ResizeObserver(([entry])=>{
    const height=entry.target.offsetHeight
    const style=document.documentElement.style
    if(phone.matches&&height)style.setProperty('--dock-measured',height+'px')
    else style.removeProperty('--dock-measured')
  })
  function logoState(){
    const logo=$('header .logo')
    if(!logo)return
    const inChat=!!$('.hero .companion')?.offsetWidth
    const face=logo.querySelector('qubit-agent')
    face.hidden=inChat
    face.toggleAttribute('inactive',inChat)
    logo.title=chat||tab==='home'?'Новый чат с Кубитом':'Новый чат · перетащите Кубита в раздел, чтобы открыть рядом'
  }
  function prepareChat(){
    dismissOffer()
    lesson()
    if(chat?.hidden){
      expanded=null
      arrange()
    }
  }
  function mount(){
    if(child)return
    const logo=$('header .logo')
    dockSize.disconnect()
    dockSize.observe($('header nav'),{box:'border-box'})
    companionSize.disconnect()
    companionSize.observe($('.companion'))
    logoState()
    const tools=document.createElement('div')
    tools.className='desk-brand'
    logo.before(tools)
    tools.innerHTML='<button class="gear" type="button" data-sidebar aria-label="Меню" title="Меню" aria-haspopup="dialog">'+svg('menu',21)+'</button>'
    tools.firstElementChild.onclick=()=>openToolbarMenu(studio.sidebar)
    tools.append(logo)
    tools.insertAdjacentHTML('beforeend','<button type="button" class="gear" data-a="windows" title="Окна" aria-label="Окна" aria-haspopup="dialog">'+svg('windows',21)+'</button>')
    draggable(logo)
    const offer=fresh && (!S.user||mode==='register') && tab==='home'
    markVisit()
    if(offer)invite()
  }
  function invite(){
    const hero=$('.hero')
    hero.classList.add('inviting')
    hero.insertAdjacentHTML('beforeend','<section class="desk-invite" aria-labelledby="welcome-title">'+
      '<h1 id="welcome-title">Давай пройдём обучение?</h1>'+
      '<p>Я Кубит. Покажу, как открыть несколько разделов и общаться со мной во время работы.</p>'+
      '<div><button class="dark" data-tour="start">Давай!'+svg('forward',18)+'</button>'+
      '<button data-tour="skip">Мне это не нужно</button></div></section>')
  }
  function dismissOffer(){
    const hero=$('.hero.inviting')
    if(!hero)return
    hero.classList.remove('inviting')
    hero.querySelector('.desk-invite').remove()
  }
  function lesson(step){
    guide=step
    $('.desk-lesson')?.remove()
    if(!step)return
    const tips={
      portfolio:['Открой «Портфолио» в меню. Здесь можно собрать резюме и показать свои проекты.','Открыть портфолио'],
      pin:['Зажми Кубита в левом верхнем углу и перетащи сюда. Чат откроется рядом.','Открыть рядом'],
      size:[phone.matches
        ?'Потяни разделитель вверх или вниз. Переключай разделы в меню, я останусь рядом.'
        :'Потяни разделитель, чтобы изменить ширину. Кнопка «Окна» рядом со мной слева вверху открывает до четырёх разделов.','Готово'],
    }
    const [text,button]=tips[step]
    const n=Object.keys(tips).indexOf(step)+1
    $('header').insertAdjacentHTML('afterend','<aside class="desk-lesson" role="status"><div><strong>'+n+' из 3</strong><span>'+text+'</span></div>'+
      '<button class="dark" data-tour="'+(step==='size'?'finish':step)+'">'+button+'</button>'+
      '<button class="bare" aria-label="Завершить обучение" data-tour="finish">'+svg('close')+'</button></aside>')
    QubitMotion.appear($('.desk-lesson'))
  }
  function tour(action){
    if(action==='finish'){
      QubitMotion.swap(()=>{lesson();show('home')})
      return
    }
    if(action==='portfolio')return QubitMotion.swap(()=>openSection('portfolio'))
    if(action==='pin')return add('home')
    QubitMotion.layout('.hero .companion',()=>{
      dismissOffer()
      if(action==='start')lesson('portfolio')
    })
    for(const node of document.querySelectorAll('.hero>h1,.hero .composer,.hero .chat-tools,.hero .start-actions'))
      QubitMotion.appear(node)
  }
  // Keep the original buttons in their personalised order, including pinned documents.
  const shortcuts='header nav [data-a],header .actions [data-a=work]'
  let changingTabs=false
  function moveTabs(update){
    if(changingTabs)return update()
    stopFlights()
    const before=animate()&&!document.hidden?tabPositions():null
    changingTabs=true
    try{update()}finally{changingTabs=false}
    const {hidden}=preferences.read()
    for(const button of document.querySelectorAll(shortcuts)){
      const key=button.dataset.a
      const menu=button.closest('nav')
      button.hidden=inPane(key)||!!menu&&hidden.includes(key)
      if(!menu)continue
      const selected=!board&&key===tab&&!button.hidden
      button.classList.toggle('dark',selected)
      if(selected)button.setAttribute('aria-current','page')
      else button.removeAttribute('aria-current')
    }
    studio.fitTabs()
    if(before)animateTabs(before,tabPositions())
  }

  const flights=new Set()
  function stopFlights(){
    for(const animation of flights)animation.cancel()
    flights.clear()
  }
  window.addEventListener('resize',stopFlights)
  function tabPositions(){
    const positions=new Map()
    const measure=(key,el,pane)=>{
      const box=el.getBoundingClientRect()
      if(!box.width||!box.height||box.bottom<=0||box.top>=innerHeight)return
      const x=box.left+box.width/2,y=box.top+box.height/2
      const row=el.closest('nav')?.getBoundingClientRect()
      if(row&&(x<row.left||x>row.right))return
      if(!positions.has(key))positions.set(key,{el,pane,x,y,width:box.width,height:box.height})
    }
    for(const button of document.querySelectorAll(shortcuts+',header nav [data-studio]')){
      measure(button.dataset.a||button.dataset.studio,button,false)
    }
    for(const panel of sectionsOpen())measure(panel.dataset.section,panel.querySelector('.desk-bar strong'),true)
    return positions
  }
  function glide(el,frames,duration){
    const animation=el.animate(frames,{duration,easing:'cubic-bezier(.36,0,.18,1)'})
    flights.add(animation)
    const done=animation.finished.catch(()=>{}).then(()=>flights.delete(animation))
    return done
  }
  function animateTabs(before,after){
    for(const [key,to] of after){
      const from=before.get(key)
      if(!from)continue
      const dx=from.x-to.x,dy=from.y-to.y
      if(from.pane===to.pane){
        if(!to.pane&&Math.abs(dx)+Math.abs(dy)>1)
          glide(to.el,[{translate:dx+'px '+dy+'px'},{translate:'none'}],390)
        continue
      }
      // Only the icon travels. The two labels keep their natural size at both ends.
      const glass=document.createElement('span')
      glass.className='desk-transfer'
      glass.setAttribute('aria-hidden','true')
      glass.innerHTML=svg(icon(key),19)
      document.body.append(glass)
      const shape=(x,y,w,h)=>({
        transform:'translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%)',
        width:w+'px',height:h+'px',
      })
      const edge=p=>shape(p.x,p.y,p.width+(p.pane?18:0),p.pane?34:p.height)
      glide(glass,[
        {...edge(from),opacity:.65,borderRadius:'15px'},
        {...shape(to.x+dx*.5,to.y+dy*.5-10,52,40),opacity:1,borderRadius:'24px',offset:.5},
        {...edge(to),opacity:0,borderRadius:'15px'}
      ],480).then(()=>glass.remove())
      glide(to.el,[{opacity:0},{opacity:0,offset:.49},{opacity:1}],480)
    }
  }

  const canAdd=key=>active()?windows().length<capacity()&&!inPane(key):key!==tab
  function openWindows(){
    if(!board)return ''
    return '<section class="tab-group"><h3>Открытые окна</h3>'+windows().map(p=>{
      const key=p.dataset.section
      return '<button class="bare" data-pane-focus="'+key+'"'+(p===current?' aria-current="page"':'')+'>'+
        svg(icon(key))+'<span>'+esc(title(key))+'</span>'+svg(p===current?'check':'next',17)+'</button>'
    }).join('')+'</section>'
  }
  function menu(){
    dismissOffer()
    const keys=active()?windows().map(p=>p.dataset.section):[tab]
    const canAdd=keys.length<capacity()
    const choices=['home',...Object.keys(sections)].filter(key=>!keys.includes(key))
    const row=(key,action,shape)=>'<button data-pane-'+action+'="'+key+'">'+svg(icon(key))+
      '<span>'+esc(title(key))+'</span>'+svg(shape,18)+'</button>'
    pop('Окна','<div class="desk-menu"><small>Открыто · '+keys.length+' из '+Math.max(keys.length,capacity())+'</small>'+
      keys.map(key=>row(key,'focus',key===(current?.dataset.section||tab)?'check':'next')).join('')+
      (canAdd?'<small>Открыть рядом</small>'+choices.map(key=>row(key,'add','plus')).join(''):
        '<p>Чтобы добавить ещё одно окно, закрой одно из открытых.</p>')+
      '</div><p>Перетащи вкладку в рабочую область, чтобы открыть окно. Перетащи заголовок на другое окно, чтобы поменять их местами. Потяни разделитель, чтобы изменить размер окон. Чтобы позвать Кубита, перетащи его из верхнего угла на страницу.</p>')
  }
  function pane(key){
    const panel=document.createElement('section')
    panel.className='desk-pane'+(key==='home'?' desk-chat':'')
    panel.innerHTML='<div class="desk-bar"><strong></strong><button class="bare" data-pane-expand aria-label="Развернуть">'+
      svg('expand',17)+'</button><button class="bare" data-pane-close aria-label="Закрыть окно">'+svg('close',18)+'</button></div>'
    panel.querySelector('.desk-bar strong').title='Перетащите на другое окно, чтобы поменять их местами'
    panel.addEventListener('pointerdown',()=>focus(panel),true)
    panel.addEventListener('focusin',()=>focus(panel))
    board.append(panel)
    rename(panel,key)
    return panel
  }
  function rename(panel,key){
    panel.dataset.section=key
    panel.setAttribute('aria-label',title(key))
    panel.querySelector('.desk-bar strong').innerHTML=svg(icon(key),17)+'<span>'+esc(title(key))+'</span>'
    panel.querySelector('[data-pane-close]').title='Закрыть окно «'+title(key)+'»'
    panel.querySelector('[data-pane-expand]').title='Развернуть «'+title(key)+'»'
    const frame=panel.querySelector('iframe')
    if(frame)frame.title=title(key)
  }
  function focus(panel){
    if(!board||!panel||!panel.isConnected)return
    if(panel!==chat)current=panel
    for(const node of sectionsOpen())node.classList.toggle('is-current',node===current)
    const key=current.dataset.section
    if(chat){
      const label=chat.querySelector('.desk-bar strong span')
      const text='Кубит · '+title(key)
      if(label.textContent!==text)label.textContent=text
    }
    if(panel.hidden)QubitMotion.swap(()=>{
      expanded=null
      arrange()
    })
  }
  function shown(next){
    if(child)return bridge.changed(next)
    logoState()
    studio.fitTabs()
    if(next!=='home')dismissOffer()
    if(guide&&guide!=='size')lesson(next==='portfolio'?'pin':undefined)
    if(primary){
      if(primary.dataset.section!==next)moveTabs(()=>rename(primary,next))
      focus(primary)
    }
  }
  function palette(dark){
    for(const p of extras)p.querySelector('iframe')?.contentDocument?.documentElement?.classList.toggle('night',dark)
  }
  function secondary(key,route){
    const panel=pane(key)
    extras.push(panel)
    const frame=document.createElement('iframe')
    frame.title=title(key)
    // Only the static shell is embedded. No user markup or URL goes into srcdoc.
    frame.qubitPane={
      section:key, route, snapshot:()=>structuredClone(S), session:()=>nativeSession,
      focus:()=>focus(panel),
      close:()=>close(panel),
      changed:next=>{
        if(!panel.isConnected)return
        if(panel.dataset.section!==next)moveTabs(()=>rename(panel,next))
        if(panel===current)focus(panel)
      },
    }
    const status=document.createElement('div')
    status.className='pane-loading'
    status.setAttribute('role','status')
    let timer,attempt=0
    const ready=()=>{
      if(!frame.isConnected||frame.hasAttribute('data-ready'))return
      clearTimeout(timer)
      frame.contentDocument.documentElement.classList.toggle('night',document.documentElement.classList.contains('night'))
      frame.setAttribute('data-ready','')
      status.remove()
      if(animate())QubitMotion.appear(frame)
    }
    function failed(){
      clearTimeout(timer)
      if(!frame.isConnected||frame.hasAttribute('data-ready'))return
      if(attempt===1)return loadPane()
      status.innerHTML='<span>Раздел не загрузился</span><button type="button">Повторить</button>'
      status.querySelector('button').onclick=loadPane
    }
    function loadPane(){
      attempt++
      status.textContent='Загружаем раздел…'
      const theme=document.documentElement.classList.contains('night')?' night':''
      frame.srcdoc=shell.replace('class="desk-child"','class="desk-child'+theme+'"')
      timer=setTimeout(failed,15000)
    }
    frame.qubitPane.ready=ready
    frame.onload=()=>{
      if(frame.contentDocument?.URL==='about:srcdoc'&&!frame.hasAttribute('data-ready'))failed()
    }
    loadPane()
    panel.append(frame,status)
    return panel
  }
  function boot(){
    S=bridge.snapshot()
    nativeSession=bridge.session()
    document.addEventListener('pointerdown',bridge.focus,true)
    document.addEventListener('focusin',bridge.focus)
    bridge.navigate=route=>QubitMotion.swap(()=>{
      if(tab!==route.section)S=bridge.snapshot()
      visitScreen(route)
    })
    bridge.previous=trail.previousView
    bridge.takeOver=trail.transfer
    bridge.back=()=>{
      if(!modal.open&&!trail.hasReturn()&&!$('.cv-editor'))return false
      goBack()
      return true
    }
    show(bridge.section)
    if(bridge.route?.view)visitScreen(bridge.route)
    if($('#body main')&&[...document.querySelectorAll('link[rel=stylesheet]')].every(link=>link.sheet))bridge.ready()
  }
  function navigate(key){
    if(!board)return false
    if(chat&&expanded===chat)maximize(chat)
    const existing=sectionsOpen().find(p=>p.dataset.section===key)
    if(existing){
      focus(existing)
      QubitMotion.appear(existing.querySelector('.desk-bar'))
      return true
    }
    if(current===primary)return false
    goToPanel(current,{section:key})
    return true
  }
  function goToPanel(panel,route){
    if(panel===primary)return QubitMotion.swap(()=>visitScreen(route))
    const target=panel.querySelector('iframe').qubitPane
    target.section=route.section
    target.route=route
    return target.navigate?.(route)
  }
  function visitRoute(route){
    const existing=sectionsOpen().find(p=>p.dataset.section===route.section)
    if(existing){
      focus(existing)
      QubitMotion.appear(existing.querySelector('.desk-bar'))
      if(!route.view)return
    }else if(route.beside){
      return QubitMotion.swap(()=>add(route.section,null,route))
    }
    if(!board)return QubitMotion.swap(()=>visitScreen(route))
    if(expanded===chat){expanded=null;arrange()}
    return goToPanel(existing||current,route)
  }
  function previousView(){
    if(!current)return notice('Перейди в раздел рядом с чатом, чтобы вернуться назад.')
    if(current===primary)return trail.previousView()
    return current.querySelector('iframe').qubitPane.previous?.()
  }
  function chooseWindow({tool,index}){
    if(!board)return notice('Открой раздел рядом с Кубитом, чтобы переключаться между окнами.')
    if(tool==='expandWindow'||tool==='restoreWindows'){
      return QubitMotion.swap(()=>{
        expanded=tool==='expandWindow'?current:null
        arrange()
      })
    }
    const panels=sectionsOpen()
    const delta=tool==='nextWindow'?1:-1
    const chosen=tool==='window'?panels[index]:panels[(panels.indexOf(current)+delta+panels.length)%panels.length]
    if(!chosen||tool!=='window'&&panels.length===1)return notice('Других окон с разделами нет.')
    focus(chosen)
    QubitMotion.appear(chosen.querySelector('.desk-bar'))
  }
  function begin(key){
    board=document.createElement('div')
    board.className='desk'
    app.append(board)
    primary=pane(key)
    current=primary
    primary.append($('#body'))
    for(const axis of ['columns','rows'])board.append(separator(axis))
  }
  function add(key,from,route){
    if(modal.open)return QubitMotion.after(modal,()=>QubitMotion.swap(()=>add(key,from,route)))
    dismissOffer()
    if(!board&&key===tab)return
    if(board&&windows().length>=capacity())return notice('Закрой одно из окон, чтобы добавить ещё одно.')
    if(inPane(key)||key==='home'&&chat)return
    moveTabs(()=>insertPane(key,from,route))
  }
  function insertPane(key,from,route){
    const onHome=tab==='home'
    const scroll=!board&&!onHome ? sectionScroller().scrollTop : null
    expanded=null
    if(!board)begin(onHome?key:tab)
    let added
    if(key==='home'||onHome){
      chat=pane('home')
      const hero=$('.hero')
      chat.append($('#studio')||hero)
      hero.hidden=false
      hero.querySelector('qubit-agent').removeAttribute('inactive')
      if(onHome)visitScreen(route||{section:key})
      if(guide)lesson('size')
      added=chat
    }else{
      added=secondary(key,route)
      current=added
    }
    arrange()
    // Applying this before the grid has its final size lets scroll anchoring shift the list.
    if(scroll!==null)$('#body').scrollTop=scroll
    focus(current)
    if(!animate()||onHome)return
    if(added===chat){
      const box=added.getBoundingClientRect()
      const origin=from||$('header [data-a=windows]').getBoundingClientRect()
      const x=origin.x+origin.width/2-box.x-box.width/2,y=origin.y+origin.height/2-box.y-box.height/2
      added.animate([{opacity:.25,transform:'translate('+x+'px,'+y+'px) scale(.14)',borderRadius:'76px'},
        {opacity:1,transform:'none',borderRadius:'23px'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1)'})
    }
  }
  // Keep the frame nodes attached. Only their grid slots change.
  function exchange(a,b){
    const order=windows()
    const i=order.indexOf(a), j=order.indexOf(b)
    if(i<0||j<0||i===j)return
    order[i]=b
    order[j]=a
    order.forEach((p,index)=>p.slotOrder=index)
    arrange()
  }
  function dropTab(key,target){
    if(key.startsWith('open:')){
      const button=[...document.querySelectorAll('header nav [data-studio]')].find(b=>b.dataset.studio===key)
      if(!button)return
      if(!chat&&tab!=='home')add('home')
      if(!chat&&tab!=='home')return
      prepareChat()
      button.click()
      return
    }
    if(!Object.hasOwn(sections,key))return
    if(!board&&key===tab)return notice('Этот раздел уже открыт.')
    const before=windows()
    add(key)
    const added=windows().find(p=>p.dataset.section===key&&!before.includes(p))
    if(added&&target)exchange(added,target)
  }
  function dragging(e){
    if(child||!e.isPrimary||e.button!==0)return
    const handle=e.target.closest('header nav button,.side-row [data-tab-choice],.desk-bar')
    if(!handle||handle.matches('.desk-bar')&&e.target.closest('button'))return
    const source=handle.closest('.desk-pane')
    if(source&&expanded)return
    const key=handle.dataset.tabChoice||handle.dataset.a||handle.dataset.studio
    const root=document.documentElement
    let ghost,target
    const move=ev=>{
      if(ev.pointerId!==e.pointerId)return
      const x=ev.clientX,y=ev.clientY
      if(!ghost){
        if(ev.type!=='pointermove'||Math.hypot(x-e.clientX,y-e.clientY)<9)return
        // A sideways swipe scrolls the tab strip. Pulling out of it still opens a pane.
        if(e.pointerType!=='mouse'&&handle.closest('nav')&&Math.abs(x-e.clientX)>=Math.abs(y-e.clientY)){
          events.abort()
          return
        }
        root.setPointerCapture(e.pointerId)
        if(handle.closest('.side-nav'))modal.close()
        root.classList.add('desk-moving')
        ghost=document.createElement('div')
        ghost.className='desk-floating'
        ghost.setAttribute('aria-hidden','true')
        ghost.append(handle.querySelector('svg').cloneNode(true),handle.querySelector('span').cloneNode(true))
        document.body.append(ghost)
      }
      ghost.style.left=clamp(x,68,innerWidth-68)+'px'
      ghost.style.top=Math.max(60,y)+'px'
      target?.classList.remove('desk-drop')
      const hit=document.elementFromPoint(x,y)
      target=hit?.closest('.desk-pane')
      if(!source&&!board&&hit?.closest('#app')&&!hit.closest('header'))target=$('#body:has(main)')||$('.hero')
      if(target!==source)target?.classList.add('desk-drop')
    }
    const finish=ev=>{
      if(ev.pointerId!==undefined&&ev.pointerId!==e.pointerId)return
      if(ev.type==='keydown'&&ev.key!=='Escape')return
      events.abort()
      if(!ghost)return
      if(ev.type==='pointerup')move(ev)
      root.classList.remove('desk-moving')
      ghost.remove()
      target?.classList.remove('desk-drop')
      if(root.hasPointerCapture(e.pointerId))root.releasePointerCapture(e.pointerId)
      if(ev.type!=='pointerup'||!target||source===target)return
      QubitMotion.swap(()=>source?exchange(source,target):dropTab(key,target))
    }
    const events=new AbortController()
    const opts={capture:true,signal:events.signal}
    window.addEventListener('pointermove',move,opts)
    window.addEventListener('blur',finish,{signal:events.signal})
    for(const name of ['pointerup','pointercancel','keydown'])window.addEventListener(name,finish,opts)
  }
  document.addEventListener('pointerdown',dragging,true)
  function separator(axis){
    const grip=document.createElement('div')
    grip.className='desk-grip desk-'+axis
    grip.tabIndex=0
    grip.setAttribute('role','separator')
    grip.setAttribute('aria-orientation',axis==='rows'?'horizontal':'vertical')
    grip.setAttribute('aria-label',axis==='rows'?'Высота окон':'Ширина окон')
    function set(value){
      ratios[grip.dataset.axis]=value
      size()
    }
    grip.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return
      e.preventDefault()
      grip.setPointerCapture(e.pointerId)
      board.classList.add('resizing')
    }
    grip.onpointermove=e=>{
      if(!grip.hasPointerCapture(e.pointerId))return
      const r=board.getBoundingClientRect()
      set(100*(axis==='rows'?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width))
    }
    grip.onlostpointercapture=()=>board?.classList.remove('resizing')
    grip.ondblclick=()=>set(50)
    grip.onkeydown=e=>{
      const delta={ArrowLeft:-4,ArrowUp:-4,ArrowRight:4,ArrowDown:4,Home:-100,End:100}[e.key]
      if(!delta)return
      e.preventDefault()
      set(+grip.getAttribute('aria-valuenow')+delta)
    }
    return grip
  }
  function size(){
    if(!board)return
    for(const axis of ['columns','rows']){
      const grip=board.querySelector('.desk-'+axis)
      if(grip.hidden)continue
      const id=phone.matches?'mobile':axis
      const min=Math.min(43,Math.ceil(100*(axis==='rows'?170/board.clientHeight:320/board.clientWidth)))
      const value=clamp(ratios[id],min,100-min)
      grip.dataset.axis=id
      grip.setAttribute('aria-valuemin',min)
      grip.setAttribute('aria-valuemax',100-min)
      grip.setAttribute('aria-valuenow',Math.round(value))
      board.style.setProperty('--'+axis,value+'%')
    }
  }
  function arrange(){
    if(!board)return
    const items=windows()
    const mobile=phone.matches
    const pair=items.length===2?items:[current,chat||sectionsOpen().find(p=>p!==current)]
    const visible=expanded?[expanded]:mobile?items.filter(p=>pair.includes(p)):items
    board.dataset.count=visible.length
    for(const p of items){
      const i=visible.indexOf(p)
      p.hidden=i===-1
      p.style.gridArea='slot'+i
      p.toggleAttribute('data-first',i===0)
      const expand=p.querySelector('[data-pane-expand]')
      const full=expanded===p
      if(expand.getAttribute('aria-pressed')!==String(full)){
        expand.setAttribute('aria-pressed',String(full))
        expand.setAttribute('aria-label',full?'Восстановить размер':'Развернуть')
        expand.title=expand.getAttribute('aria-label')
        expand.innerHTML=svg(full?'windows':'expand',17)
      }
    }
    board.querySelector('.desk-columns').hidden=mobile||!!expanded
    board.querySelector('.desk-rows').hidden=!!expanded||(!mobile&&items.length<3)
    size()
    logoState()
  }
  window.addEventListener('resize',arrange)
  function reset(){
    lesson()
    dismissOffer()
    if(board)moveTabs(dismantle)
  }
  function dismantle(){
    if(chat){
      studio.close()
      board.before($('.hero'))
      $('.hero').hidden=tab!=='home'
      $('.hero qubit-agent').toggleAttribute('inactive',tab!=='home')
    }
    const body=$('#body'),scroll=body.scrollTop
    board.before(body)
    board.remove()
    board=primary=chat=current=expanded=null
    logoState()
    extras.length=0
    sectionScroller().scrollTop=scroll
  }
  function maximize(p){
    QubitMotion.swap(()=>{
      if(!p.isConnected)return
      expanded=expanded===p?null:p
      arrange()
    })
  }
  async function returnCube(panel){
    const target=$('header .logo').getBoundingClientRect()
    const face=panel.querySelector('qubit-agent')
    const from=face.getBoundingClientRect()
    // In a short pane the only visible cube is already in the toolbar.
    if(!from.width)return
    const x=from.left+from.width/2-target.left-target.width/2
    const y=from.top+from.height/2-target.top-target.height/2
    const ghost=document.createElement('img')
    ghost.src='listening.png'
    ghost.alt=''
    ghost.className='desk-return'
    Object.assign(ghost.style,{left:target.x+'px',top:target.y+'px',width:target.width+'px'})
    document.body.append(ghost)
    face.style.visibility='hidden'
    panel.animate([{opacity:1,transform:'none'},{opacity:0,transform:'scale(.88)',borderRadius:'48px'}],
      {duration:255,fill:'forwards',easing:'ease-in'})
    const travel=ghost.animate([
      {transform:'translate('+x+'px,'+y+'px) scale('+from.width/target.width+')'},
      {transform:'translate('+x*.52+'px,'+(y*.3-16)+'px) scale(1.25)',offset:.5},
      {transform:'none',opacity:1},
    ],{duration:440,easing:'cubic-bezier(.44,0,.24,1)'})
    await travel.finished.catch(()=>{})
    face.style.removeProperty('visibility')
    ghost.remove()
  }
  async function close(p){
    if(!p||!p.isConnected||p.inert)return
    p.inert=true
    if(p===chat&&animate()&&!p.hidden)await returnCube(p)
    return QubitMotion.swap(()=>{if(p.isConnected)moveTabs(()=>removePane(p))})
  }
  function removePane(p){
    expanded=null
    if(p===chat){
      lesson()
      ChatInputs.cancel()
      studio.close()
      board.before($('.hero'))
      $('.hero').hidden=true
      $('.hero qubit-agent').setAttribute('inactive','')
      chat=null
      logoState()
    }else if(p===primary){
      if(!extras.length)return show('home')
      const other=extras.shift()
      const key=other.dataset.section
      const visits=other.querySelector('iframe').qubitPane.takeOver?.()
      other.remove()
      p.inert=false
      if(visits)trail.adopt(visits)
      else show(key)
    }else{
      extras.splice(extras.indexOf(p),1)
    }
    if(p!==primary)p.remove()
    if(windows().length===1)QubitMotion.layout('header .logo',reset)
    else{
      if(!current.isConnected)current=primary
      arrange()
      focus(current)
    }
  }
  function back(){
    if(current!==primary&&current?.querySelector('iframe')?.qubitPane.back?.())return true
    if(current===primary&&trail.hasReturn())return false
    if(expanded)maximize(expanded)
    else if(chat)close(chat)
    else if(board)close(extras.at(-1))
    return true
  }
  function draggable(logo){
    let drag, ignore=false
    logo.ondragstart=e=>e.preventDefault()
    logo.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||tab==='home'||chat)return
      logo.setPointerCapture(e.pointerId)
      drag={x:e.clientX,y:e.clientY,id:e.pointerId}
    }
    logo.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return
      if(!drag.ghost){
        if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<9)return
        const ghost=document.createElement('div')
        ghost.className='desk-ghost'
        ghost.innerHTML='<qubit-agent state="happy" aria-hidden="true"></qubit-agent>'
        ghost.setAttribute('aria-hidden','true')
        document.body.append(ghost)
        drag.ghost=ghost
        app.classList.add('carrying')
      }
      drag.ghost.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)'
    }
    function end(e){
      if(!drag||drag.id!==e.pointerId)return
      const ghost=drag.ghost
      drag=null
      if(!ghost)return
      const from=ghost.getBoundingClientRect()
      ghost.remove()
      app.classList.remove('carrying')
      ignore=true
      setTimeout(()=>{ignore=false},380)
      if(e.type==='pointerup'&&e.clientY>$('header').getBoundingClientRect().bottom&&e.clientX>=0&&e.clientX<=innerWidth)
        add('home',from)
    }
    logo.onpointerup=logo.onpointercancel=logo.onlostpointercapture=end
    logo.addEventListener('click',e=>{
      if(!ignore)return
      ignore=false
      e.preventDefault()
      e.stopPropagation()
    },true)
    logo.oncontextmenu=e=>{if(drag)e.preventDefault()}
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('button')
    if(!button)return
    const data=button.dataset
    if(data.tour)tour(data.tour)
    if(data.paneAdd)add(data.paneAdd)
    if(data.paneFocus)QubitMotion.after(modal,()=>{
      const p=windows().find(item=>item.dataset.section===data.paneFocus)
      if(p&&p===chat){focus(p);$('#ask textarea').focus()}
      else if(p)focus(p)
    })
    if('paneClose' in data)close(button.closest('.desk-pane'))
    if('paneExpand' in data)maximize(button.closest('.desk-pane'))
  })
  return {mount,visitScreen:visitRoute,previousView,chooseWindow,canAdd,openWindows,shown,reset,prepareChat,closeSection:()=>bridge.close(),child,boot,visit,active,inPane,pinned,context,menu,navigate,palette,back}
})()
