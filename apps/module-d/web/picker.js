// Keep native selects for form data. Only build a replacement popup on engines
// that cannot style the system picker, including older mobile WebViews.
(() => {
  if (CSS.supports('(appearance: base-select) and selector(::picker(select))')) return

  let current
  const menu = document.createElement('div')
  menu.id = 'qb-menu'
  menu.className = 'qb-menu'
  menu.setAttribute('role', 'listbox')
  menu.setAttribute('popover', 'manual')

  function close() {
    if (!current) return
    const {button} = current
    current = null
    button.setAttribute('aria-expanded', 'false')
    button.removeAttribute('aria-activedescendant')
    button.removeAttribute('aria-controls')
    QubitMotion.hideMenu(menu)
  }

  function point(index) {
    current.index = Math.min(menu.children.length - 1, Math.max(0, index))
    const row = menu.children[current.index]
    menu.querySelector('.active')?.classList.remove('active')
    row.classList.add('active')
    current.button.setAttribute('aria-activedescendant', row.id)
    if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight)
      menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight
  }

  function choose(index) {
    const {select, button} = current
    close()
    button.focus({preventScroll:true})
    if (index === select.selectedIndex) return
    select.selectedIndex = index
    select.dispatchEvent(new Event('input', {bubbles:true}))
    select.dispatchEvent(new Event('change', {bubbles:true}))
  }

  function open(select, button) {
    close()
    button.focus({preventScroll:true})
    const rect = button.getBoundingClientRect()
    const above = rect.top > innerHeight - rect.bottom
    const room = above ? rect.top : innerHeight - rect.bottom
    current = {select, button, index:select.selectedIndex, prefix:'', timestamp:0}
    menu.replaceChildren(...Array.from(select.options, (option, i) => {
      const row = document.createElement('div')
      row.id = 'qb-option-' + i
      row.setAttribute('role', 'option')
      row.setAttribute('aria-selected', String(option.selected))
      row.textContent = option.label
      row.onclick = () => choose(i)
      return row
    }))
    menu.setAttribute('aria-label', button.getAttribute('aria-label'))
    Object.assign(menu.style, {
      left: rect.left + 'px', width: rect.width + 'px',
      top: above ? 'auto' : rect.bottom + 6 + 'px',
      bottom: above ? innerHeight - rect.top + 6 + 'px' : 'auto',
      maxHeight: Math.min(350, room - 20) + 'px',
      fontSize: getComputedStyle(button).fontSize,
    })
    const parent = button.closest('dialog') || document.body
    QubitMotion.showMenu(menu,parent)
    button.setAttribute('aria-expanded','true')
    button.setAttribute('aria-controls',menu.id)
    point(select.selectedIndex)
  }

  function enhance(select) {
    if (select.hidden || select.multiple || select.size > 1 || !select.options.length) return
    const button = document.createElement('button')
    button.type = 'button'
    button.disabled = select.disabled
    button.className = 'bare qb-select'
    button.setAttribute('role','combobox')
    button.setAttribute('aria-expanded','false')
    button.setAttribute('aria-haspopup','listbox')
    const label = select.getAttribute('aria-label') || select.labels[0]?.firstChild.textContent.trim()
    button.setAttribute('aria-label', label || select.name)
    const sync = () => button.replaceChildren(select.selectedOptions[0]?.label || '', document.createElement('i'))
    select.addEventListener('change', sync)
    sync()
    select.hidden = true
    select.before(button)
    button.onclick = () => current?.button === button ? close() : open(select, button)
    button.onkeydown = e => {
      const key = e.key
      if (key === 'Tab') return close()
      if (key === 'Escape' && current) { e.preventDefault(); close(); return }
      if (e.ctrlKey || e.metaKey || e.isComposing) return
      const letters = key.length === 1 && key !== ' '
      if (!letters && !['ArrowUp','ArrowDown','Home','End','Enter',' '].includes(key)) return
      e.preventDefault()
      if (key === 'Enter' || key === ' ') {
        if (current?.button === button) choose(current.index)
        else open(select, button)
        return
      }
      if (current?.button !== button) open(select, button)
      if (letters) {
        const now = performance.now()
        current.prefix = (now - current.timestamp < 650 ? current.prefix : '') + key.toLowerCase()
        current.timestamp = now
        const index = [...select.options].findIndex(x => x.label.toLowerCase().startsWith(current.prefix))
        if (index >= 0) point(index)
      } else {
        const {index} = current
        point({ArrowUp:index-1, ArrowDown:index+1, Home:0, End:select.length-1}[key])
      }
    }
  }

  const outside = e => {
    if (current && !current.button.contains(e.target) && !menu.contains(e.target)) close()
  }
  menu.onmousedown = e => e.preventDefault()
  // A swipe starts with pointerdown too. Unlock the parent only on a real tap.
  document.addEventListener('click', outside, true)
  document.addEventListener('cancel', e => {
    if (current) { e.preventDefault(); close() }
  }, true)
  document.addEventListener('focusin', outside, true)
  document.addEventListener('scroll', outside, true)
  document.addEventListener('close', close, true)
  window.addEventListener('resize', close)
  // Screens and dialogs are rendered on demand, after their values are assigned.
  const scan = node => {
    if (node.nodeType !== Node.ELEMENT_NODE) return
    if (node.matches('select')) enhance(node)
    else node.querySelectorAll('select').forEach(enhance)
  }
  scan(document.body)
  new MutationObserver(changes => {
    if (current && !current.button.isConnected) close()
    for (const change of changes) change.addedNodes.forEach(scan)
  }).observe(document.body,{childList:true,subtree:true})
})()

// Keep manual date entry, form validity and min/max on the actual date input.
;(() => {
  if (!HTMLElement.prototype.showPopover) return
  const picker = document.createElement('div')
  picker.className = 'date-popup'
  picker.id = 'date-popup'
  picker.popover = 'manual'
  picker.setAttribute('role','dialog')
  picker.setAttribute('aria-label','Выбор даты')
  let input, opener, cursor
  const pad = n => String(n).padStart(2,'0')
  const iso = d => d.getFullYear().toString().padStart(4,'0')+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
  const local = s => new Date(s+'T12:00:00')
  const today = () => S.day || iso(new Date())
  const limit = s => input.min && s<input.min ? input.min : input.max && s>input.max ? input.max : s

  function close(restore = false) {
    if (!opener) return
    const button = opener
    opener = input = null
    QubitMotion.hideMenu(picker)
    button.setAttribute('aria-expanded','false')
    button.removeAttribute('aria-controls')
    if (restore) button.focus({preventScroll:true})
  }
  function select(s) {
    const field = input
    close(true)
    field.value = s
    field.dispatchEvent(new Event('input',{bubbles:true}))
    field.dispatchEvent(new Event('change',{bubbles:true}))
  }
  function draw() {
    const y=cursor.getFullYear(), m=cursor.getMonth()
    const first = new Date(y,m,1), last = new Date(y,m+1,0)
    const title = first.toLocaleDateString('ru',{month:'long',year:'numeric'})
    const allowPrev = !input.min || iso(first)>input.min
    const allowNext = !input.max || iso(last)<input.max
    let html='<div class="between"><button type="button" aria-label="Предыдущий месяц" data-step="-1" '+(allowPrev?'':'disabled')+'>'+QubitIcons.svg('prev',18)+'</button>'+
      '<strong aria-live="polite">'+title+'</strong><button type="button" aria-label="Следующий месяц" data-step="1" '+(allowNext?'':'disabled')+'>'+QubitIcons.svg('next',18)+'</button></div>'+
      '<div class="date-grid">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(day=>'<small>'+day+'</small>').join('')+
      '<span></span>'.repeat((first.getDay()+6)%7)
    for (let n=1;n<=last.getDate();n++) {
      const day=new Date(y,m,n), key=iso(day)
      html+='<button type="button" class="day" data-value="'+key+'" aria-label="'+
        day.toLocaleDateString('ru',{dateStyle:'long'})+'" aria-pressed="'+(key===input.value)+'" tabindex="'+
        (key===iso(cursor)?0:-1)+'"'+(key===today()?' aria-current="date"':'')+(key!==limit(key)?' disabled':'')+'>'+n+'</button>'
    }
    picker.innerHTML=html+'</div><div class="between">'+
      '<button type="button" class="bare" data-value="'+today()+'" '+(limit(today())===today()?'':'disabled')+'>Сегодня</button>'+
      (input.required?'':'<button type="button" class="bare" data-value="">Очистить</button>')+'</div>'
    const b=input.getBoundingClientRect(), gap=8, h=picker.offsetHeight
    const below=b.bottom+gap+h<=innerHeight-gap || b.top<innerHeight-b.bottom
    picker.style.left=Math.max(gap,Math.min(innerWidth-picker.offsetWidth-gap,b.left))+'px'
    picker.style.top=Math.max(gap,Math.min(innerHeight-h-gap,below ? b.bottom+gap : b.top-h-gap))+'px'
    picker.querySelector('[tabindex="0"]')?.focus({preventScroll:true})
  }
  function move(months,days=0) {
    const d=new Date(cursor)
    if (months) {
      d.setMonth(d.getMonth()+months,1)
      d.setDate(Math.min(cursor.getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
    } else d.setDate(d.getDate()+days)
    if (d.getFullYear()<100 || d.getFullYear()>9999) return
    const month = cursor.getMonth()
    cursor=local(limit(iso(d)))
    draw()
    if (cursor.getMonth()!==month) QubitMotion.appear(picker.querySelector('.date-grid'),3)
  }
  function toggle(button) {
    if (opener===button) return close(true)
    close()
    opener=button
    input=button.parentElement.querySelector('input')
    cursor=local(limit(input.value || today()))
    button.setAttribute('aria-expanded','true')
    button.setAttribute('aria-controls',picker.id)
    QubitMotion.showMenu(picker,button.closest('dialog') || document.body)
    draw()
  }
  picker.onclick=e=>{
    const b=e.target.closest('button')
    if (!b) return
    if (b.dataset.step) move(+b.dataset.step)
    else select(b.dataset.value)
  }
  document.addEventListener('keydown',e=>{
    if (opener && e.key==='Escape') {
      e.preventDefault()
      close(true)
    } else if (picker.contains(e.target)) {
      const delta={ArrowLeft:-1,ArrowRight:1,ArrowDown:7,ArrowUp:-7}[e.key]
      if (delta || e.key==='PageUp' || e.key==='PageDown') {
        e.preventDefault()
        if (delta) move(0,delta)
        else move((e.key==='PageUp'?-1:1)*(e.shiftKey?12:1))
      }
    } else if (e.target.matches('.date-field input') && (e.key==='F4' || (e.altKey&&e.key==='ArrowDown'))) {
      e.preventDefault()
      toggle(e.target.closest('.date-field').querySelector('button'))
    }
  })
  document.addEventListener('click',e=>{
    const b=e.target.closest('.calendar-open')
    if (b) toggle(b)
    else if (e.target.matches('.date-field input') && matchMedia('(pointer:coarse)').matches) {
      e.preventDefault()
      toggle(e.target.closest('.date-field').querySelector('button'))
    }
  })
  const outside=e=>{
    if (opener && !picker.contains(e.target) && !opener.contains(e.target)) close()
  }
  document.addEventListener('click',outside,true)
  document.addEventListener('focusin',outside,true)
  document.addEventListener('scroll',outside,true)
  document.addEventListener('close',()=>close(),true)
  window.addEventListener('resize',()=>close())
})()
