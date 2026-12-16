// Restore the last palette before the first paint. The active profile wins on load.
const QubitMotion = (() => {
  const root = document.documentElement
  try { root.classList.toggle('night', localStorage.getItem('qubit-palette') === 'dark') } catch {}
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const enabled = () => !reduced.matches && !root.classList.contains('still')
  const ease = 'cubic-bezier(.2,.8,.2,1)'
  let trigger, origin, transition, flight
  const remember = el => {
    trigger = el && {el, time: performance.now()}
  }
  document.addEventListener('click', e => {
    remember(e.target.closest('button, tr[data-a], a, summary'))
  }, true)
  document.addEventListener('submit', e => remember(e.submitter), true)

  // Snapshot only completed, synchronous UI changes. Fetches and typing stay live.
  function swap(update, palette = false) {
    if (!enabled() || !document.startViewTransition || document.hidden) return update()
    transition?.skipTransition()
    root.classList.toggle('reveal-palette',palette)
    const current = transition = document.startViewTransition(update)
    current.finished.finally(() => {
      if (current === transition) {
        transition = null
        root.classList.remove('reveal-palette')
      }
    }).catch(()=>{})
    return current.updateCallbackDone
  }
  function theme(button, apply) {
    const box = button.getBoundingClientRect()
    const x = box.left + box.width / 2, y = box.top + box.height / 2
    const radius = Math.hypot(Math.max(x, innerWidth-x), Math.max(y, innerHeight-y))
    root.style.setProperty('--reveal-at', x + 'px ' + y + 'px')
    root.style.setProperty('--reveal-to', Math.ceil(radius) + 'px')
    return swap(apply,true)
  }

  function visible(el) {
    if (!el?.isConnected) return false
    const r = el.getBoundingClientRect()
    return r.width && r.height && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
  }
  // Match the source's silhouette in screen coordinates. The contents animate
  // separately so labels never stretch across the frame.
  function silhouette(box, source) {
    if (!source) return {transform:'translateY(7px) scale(.97)', opacity:0}
    const sx = source.width / box.width, sy = source.height / box.height
    const dx = source.left + source.width/2 - box.left - box.width/2
    const dy = source.top + source.height/2 - box.top - box.height/2
    const r = Math.min(source.width/2, source.height/2, source.radius ?? 26)
    return {
      transform:'translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+')',
      borderRadius:(r/sx)+'px / '+(r/sy)+'px',
      backgroundColor: source.color || 'var(--surface)',
    }
  }
  function buttonShape(button) {
    if (!visible(button)) return null
    const style = getComputedStyle(button)
    const rect = button.getBoundingClientRect()
    rect.radius = style.borderRadius.endsWith('%') ? rect.height/2 : parseFloat(style.borderRadius) || 12
    rect.color = style.backgroundColor === 'rgba(0, 0, 0, 0)' ? null : style.backgroundColor
    return rect
  }
  function stop(dialog) {
    if (!flight) return
    const previous = flight
    flight = null
    previous.frame.cancel()
    previous.content.cancel()
    dialog.removeAttribute('data-moving')
  }
  function run(dialog, from, closing, nested) {
    const body = dialog.firstElementChild
    const end = {transform:'none',opacity:1,borderRadius:getComputedStyle(dialog).borderRadius,backgroundColor:'var(--surface)'}
    const start = silhouette(dialog.getBoundingClientRect(), from)
    const duration = closing ? 235 : nested ? 235 : from ? 370 : 210
    const direction = closing ? 'reverse' : 'normal'
    dialog.dataset.moving = closing ? 'out' : 'in'
    const frames = from && !nested
      ? [{...start,opacity:0},{...start,opacity:1,offset:.12,easing:ease},end]
      : [{...start,easing:ease},end]
    const frame = dialog.animate(frames, {duration,direction,fill:'both'})
    const content = body.animate([
      {opacity:0,transform:'translateY(5px)'},
      {opacity:0,transform:'translateY(5px)',offset:nested ? .15 : .45},
      {opacity:1,transform:'none'},
    ], {duration,direction,fill:'both'})
    flight = {frame,content}
    frame.onfinish = () => {
      if (flight?.frame !== frame) return
      const leaving = dialog.dataset.moving === 'out'
      stop(dialog)
      if (leaving) dialog.close()
    }
  }
  function beforeOpen(dialog) {
    if (!dialog.open) root.classList.toggle('keep-gutter',root.clientWidth < innerWidth)
    stop(dialog)
    return dialog.open ? dialog.getBoundingClientRect() : null
  }
  function opened(dialog, previous) {
    if (!previous) origin = trigger && performance.now()-trigger.time < 1200 && visible(trigger.el) ? trigger.el : null
    trigger = null
    if (!enabled()) return
    const from = previous || buttonShape(origin)
    if (!previous && origin) {
      origin.animate([{opacity:1},{color:'transparent',opacity:.25,offset:.12},
        {opacity:0,offset:.32},{opacity:1}], {duration:420,easing:'ease-in-out'})
    }
    run(dialog,from,false,!!previous)
  }
  function dismiss(dialog) {
    if (!dialog.open || dialog.dataset.moving === 'out') return
    if (!enabled()) {
      stop(dialog)
      dialog.close()
      return
    }
    if (flight) {
      dialog.dataset.moving = 'out'
      flight.frame.reverse()
      flight.content.reverse()
      return
    }
    run(dialog,buttonShape(origin),true,false)
  }
  document.addEventListener('close', e => {
    if (e.target.matches?.('dialog') && !e.target.open) {
      stop(e.target)
      origin = null
    }
  },true)
  // Reflow after a real viewport change rather than flying to stale geometry.
  window.addEventListener('resize', () => {
    const dialog = document.querySelector('dialog[data-moving]')
    if (!dialog) return
    const exiting = dialog.dataset.moving === 'out'
    stop(dialog)
    if (exiting) dialog.close()
  })

  function hideMenu(menu) {
    if (!enabled() || !menu.isConnected) return menu.remove()
    menu.inert = true
    const exit = menu.animate({opacity:[1,0],translate:['none','0 3px']},{duration:110})
    exit.onfinish = () => { if (menu.inert) menu.remove() }
  }
  function showMenu(menu, parent) {
    if (menu.inert) {
      menu.getAnimations().forEach(a=>a.cancel())
      menu.remove()
      menu.inert = false
    }
    parent.append(menu)
    menu.showPopover?.()
  }
  function layout(nodes, update) {
    if (!enabled()) return update()
    const before = [...document.querySelectorAll(nodes)].filter(visible)
      .map(el => [el,el.getBoundingClientRect()])
    update()
    for (const [el,old] of before) {
      if (!visible(el)) continue
      const box = el.getBoundingClientRect()
      const dx = old.left + old.width/2 - box.left - box.width/2
      const dy = old.top + old.height/2 - box.top - box.height/2
      if (Math.abs(dx)+Math.abs(dy) < 1) continue
      el.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+old.width/box.width+')'}, {transform:'none'}],
        {duration:340,easing:ease})
    }
  }
  function appear(el, offset = 6) {
    if (!el || !enabled() || root.classList.contains('landing')) return
    el.animate([{opacity:0,transform:'translateY('+offset+'px)'},{opacity:1,transform:'none'}],
      {duration:230,easing:ease})
  }
  return {enabled,swap,theme,beforeOpen,opened,dismiss,layout,appear,showMenu,hideMenu}
})()
