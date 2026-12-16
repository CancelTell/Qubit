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
    menu.remove()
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
    parent.append(menu)
    menu.showPopover?.()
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
  document.addEventListener('pointerdown', outside, true)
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
