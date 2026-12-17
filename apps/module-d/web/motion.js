// Restore the last palette before the first paint. The active profile wins on load.
const QubitMotion = (() => {
  const root = document.documentElement
  try { root.classList.toggle('night', localStorage.getItem('qubit-palette') === 'dark') } catch {}
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const enabled = () => !reduced.matches
  const ease = 'cubic-bezier(.2,.8,.2,1)'
  let trigger, origin, transition, flight, updating = false
  const remember = el => {
    trigger = el && {el, time: performance.now()}
  }
  document.addEventListener('click', e => {
    remember(e.target.closest('button, tr[data-a], a, summary'))
  }, true)
  document.addEventListener('submit', e => remember(e.submitter), true)

  // Snapshot only completed, synchronous UI changes. Fetches and typing stay live.
  function swap(update, palette = false) {
    // A deep link can open a section and operate one of its controls in the
    // same paint. A second transition here would cancel the outer snapshot.
    if (updating || !enabled() || document.hidden) return update()
    if (!document.startViewTransition) {
      const result = update()
      refresh(document.querySelector('#app'))
      return result
    }
    transition?.skipTransition()
    root.classList.toggle('reveal-palette',palette)
    const current = transition = document.startViewTransition(() => {
      updating = true
      try { return update() } finally { updating = false }
    })
    // When another gesture wins, ready rejects even if the DOM update succeeds.
    current.ready.catch(()=>{})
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
  function stop(dialog, completed = false) {
    if (!flight) return
    const previous = flight
    flight = null
    previous.frame.cancel()
    previous.content.cancel()
    dialog.removeAttribute('data-moving')
    previous.resolve?.(completed)
  }
  const drawer = dialog => !!dialog.querySelector('.side-nav')
  function run(dialog, from, nested) {
    if (drawer(dialog)) {
      dialog.dataset.moving = 'in'
      const frame = dialog.animate([{transform:'translateX(calc(-100% - 16px))'},{transform:'none'}],
        {duration:345,easing:ease,fill:'both'})
      const content = dialog.firstElementChild.animate([{opacity:.35},{opacity:1}],{duration:245})
      flight = {frame,content}
      frame.onfinish = () => { if (flight?.frame === frame) stop(dialog) }
      return
    }
    const body = dialog.firstElementChild
    const end = {transform:'none',opacity:1,borderRadius:getComputedStyle(dialog).borderRadius,backgroundColor:'var(--surface)'}
    const start = silhouette(dialog.getBoundingClientRect(), from)
    const duration = nested ? 235 : from ? 370 : 210
    dialog.dataset.moving = 'in'
    const frames = from && !nested
      ? [{...start,opacity:0},{...start,opacity:1,offset:.12,easing:ease},end]
      : [{...start,easing:ease},end]
    const frame = dialog.animate(frames, {duration,fill:'both'})
    const content = body.animate([
      {opacity:0,transform:'translateY(5px)'},
      {opacity:0,transform:'translateY(5px)',offset:nested ? .15 : .45},
      {opacity:1,transform:'none'},
    ], {duration,fill:'both'})
    flight = {frame,content}
    frame.onfinish = () => {
      if (flight?.frame === frame) stop(dialog)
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
    if (!previous && origin && !drawer(dialog)) {
      origin.animate([{opacity:1},{color:'transparent',opacity:.25,offset:.12},
        {opacity:0,offset:.32},{opacity:1}], {duration:420,easing:'ease-in-out'})
    }
    run(dialog,from,!!previous)
  }
  // Read the painted frame before interrupting an entrance, including a nested
  // dialog. Reversing the entrance would also reverse its delays and easing.
  function painted(el) {
    const {transform,opacity,borderRadius,backgroundColor} = getComputedStyle(el)
    return {transform,opacity,borderRadius,backgroundColor}
  }
  function dismiss(dialog) {
    if (!dialog.open) return Promise.resolve(true)
    if (flight?.done) return flight.done
    if (!enabled()) {
      stop(dialog)
      dialog.close()
      return Promise.resolve(true)
    }
    const body = dialog.firstElementChild
    const start = painted(dialog)
    const {transform,opacity} = getComputedStyle(body)
    stop(dialog)
    dialog.dataset.moving = 'out'
    const duration = drawer(dialog) ? 265 : 320
    function frames() {
      if (drawer(dialog)) return [start, {transform:'translateX(calc(-100% - 16px))'}]
      const box = {left:dialog.offsetLeft,top:dialog.offsetTop,width:dialog.offsetWidth,height:dialog.offsetHeight}
      const source = buttonShape(origin)
      const end = silhouette(box,source)
      // A translucent trigger should not bleed the page text through the dialog.
      const middle = source ? {opacity:start.opacity,backgroundColor:start.backgroundColor} : {opacity:.35*start.opacity}
      return [start, {...middle,offset:.68}, {...end,opacity:0}]
    }
    const frame = dialog.animate(frames(), {duration,fill:'both',easing:'cubic-bezier(.36,.02,.22,1)'})
    const content = body.animate(drawer(dialog) ? [{opacity},{opacity:.4}] : [{transform,opacity},{opacity:0,transform:'translateY(4px)',offset:.42},{opacity:0}],
      {duration,fill:'both'})
    const exit = flight = {frame,content,frames}
    exit.done = new Promise(resolve => { exit.resolve = resolve })
    frame.onfinish = () => {
      if (flight !== exit) return
      dialog.close()
      stop(dialog,true)
    }
    return exit.done
  }
  function after(dialog, update) {
    if (!dialog.open) return update()
    return dismiss(dialog).then(completed => {
      if (completed && !dialog.open) return update()
    })
  }
  document.addEventListener('close', e => {
    if (e.target.matches?.('dialog') && !e.target.open) {
      stop(e.target)
      origin = null
    }
  },true)
  // Mobile keyboards and orientation changes can move the return target.
  // Keep the animation clock running while updating its destination.
  window.addEventListener('resize', () => {
    if (flight?.frames) flight.frame.effect.setKeyframes(flight.frames())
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
  function refresh(el) {
    if (!el || !enabled() || root.classList.contains('landing')) return
    el.animate([{opacity:.65},{opacity:1}], {duration:190,easing:ease})
  }
  function appear(el, offset = 6) {
    if (!el || !enabled() || root.classList.contains('landing')) return
    el.animate([{opacity:0,transform:'translateY('+offset+'px)'},{opacity:1,transform:'none'}],
      {duration:230,easing:ease})
  }
  return {enabled,swap,theme,beforeOpen,opened,dismiss,after,layout,refresh,appear,showMenu,hideMenu}
})()
