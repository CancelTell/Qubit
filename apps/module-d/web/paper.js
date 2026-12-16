// Rasterise only the selected surface, never send a source file to the server.
const Paper = (() => {
  function snapshot(source) {
    const out = document.createElement('canvas')
    for (let edge = 1440; edge >= 480; edge -= 160) {
      const ratio = Math.min(1, edge / Math.max(source.width, source.height))
      out.width = Math.max(1, Math.round(source.width * ratio))
      out.height = Math.max(1, Math.round(source.height * ratio))
      const brush = out.getContext('2d')
      brush.fillStyle = '#fff'
      brush.fillRect(0, 0, out.width, out.height)
      brush.drawImage(source, 0, 0, out.width, out.height)
      const image = out.toDataURL('image/png').split(',')[1]
      if (image?.length <= 1800000) return { image }
    }
    throw Error('Не удалось подготовить снимок')
  }
  async function draw({ root, record, save, button, ready }) {
    const colors = ['#202124', '#d24542', '#2a66c7', '#168060']
    const palette = colors
      .map(
        (color, i) =>
          '<button type="button" class="paint" style="--paint:' +
          color +
          '" aria-pressed="' +
          (i === 0) +
          '" aria-label="' +
          ['Чёрный', 'Красный', 'Синий', 'Зелёный'][i] +
          '"></button>',
      )
      .join('')
    root.innerHTML =
      '<div class="paper-bar drawing-tools">' +
      palette +
      button('erase', 'Ластик') +
      button('undo', 'Отменить штрих') +
      button('redo', 'Вернуть штрих') +
      button('clear', 'Очистить рисунок') +
      (!record.file ? button('rotate', 'Повернуть доску') : '') +
      button('save', 'Скачать PNG') +
      '</div>' +
      '<div class="sheet drawing"><canvas aria-label="Рисуйте мышью, пальцем или пером"></canvas></div>'
    const canvas = root.querySelector('canvas'),
      ctx = canvas.getContext('2d')
    const bg = record.file ? await createImageBitmap(record.file) : null
    if (!root.isConnected) {
      bg?.close()
      return
    }
    const ratio = bg ? Math.min(1, 2048 / Math.max(bg.width, bg.height)) : 1
    canvas.width = bg ? Math.max(1, Math.round(bg.width * ratio)) : record.portrait ? 1080 : 1440
    canvas.height = bg ? Math.max(1, Math.round(bg.height * ratio)) : record.portrait ? 1440 : 1080
    const layer = document.createElement('canvas')
    layer.width = canvas.width
    layer.height = canvas.height
    const brush = layer.getContext('2d')
    const strokes = record.strokes,
      redo = []
    const control = (name) => root.querySelector('[data-paper="' + name + '"]')
    let ink = colors[0],
      active
    function line(stroke, i) {
      const a = stroke.points[i - 1] || stroke.points[i],
        b = stroke.points[i]
      brush.globalCompositeOperation = stroke.color ? 'source-over' : 'destination-out'
      brush.strokeStyle = stroke.color || 'black'
      brush.lineWidth = Math.max(canvas.width, canvas.height) * (stroke.color ? 0.0055 : 0.026)
      brush.lineCap = 'round'
      brush.beginPath()
      brush.moveTo(...a)
      brush.lineTo(b[0] + 0.01, b[1])
      brush.stroke()
    }
    function paint() {
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      if (bg) ctx.drawImage(bg, 0, 0, canvas.width, canvas.height)
      ctx.drawImage(layer, 0, 0)
      control('undo').disabled = control('clear').disabled = !strokes.length
      control('redo').disabled = !redo.length
    }
    function replay() {
      brush.clearRect(0, 0, layer.width, layer.height)
      for (const stroke of strokes) stroke.points.forEach((_, i) => line(stroke, i))
      paint()
    }
    function select(color) {
      ink = color
      root
        .querySelectorAll('.paint')
        .forEach((el, i) => el.setAttribute('aria-pressed', colors[i] === ink))
      control('erase').setAttribute('aria-pressed', !ink)
    }
    root.querySelectorAll('.paint').forEach((el, i) => (el.onclick = () => select(colors[i])))
    control('erase').onclick = () => select(ink ? null : colors[0])
    control('undo').onclick = () => {
      redo.push(strokes.pop())
      replay()
      save(record)
    }
    control('redo').onclick = () => {
      strokes.push(redo.pop())
      replay()
      save(record)
    }
    control('clear').onclick = async () => {
      if (
        (await confirmAction(
          'Очистить рисунок?',
          'Все штрихи на доске будут удалены.',
          'Очистить',
        )) &&
        root.isConnected
      ) {
        strokes.length = redo.length = 0
        replay()
        save(record)
      }
    }
    if (!bg)
      control('rotate').onclick = () => {
        const h = canvas.height
        for (const stroke of [...strokes, ...redo])
          stroke.points = stroke.points.map(([x, y]) => [h - y, x])
        record.portrait = !record.portrait
        layer.height = canvas.height = canvas.width
        layer.width = canvas.width = h
        replay()
        save(record)
      }
    control('save').onclick = () => {
      const a = document.createElement('a')
      a.href = canvas.toDataURL()
      a.download = 'Qubit.png'
      a.click()
    }
    function point(e) {
      if (active !== e.pointerId) return
      const rect = canvas.getBoundingClientRect(),
        stroke = strokes.at(-1)
      stroke.points.push([
        ((e.clientX - rect.left) * canvas.width) / rect.width,
        ((e.clientY - rect.top) * canvas.height) / rect.height,
      ])
      line(stroke, stroke.points.length - 1)
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0
          paint()
        })
    }
    let frame = 0
    canvas.onpointerdown = (e) => {
      if (active !== undefined || e.button !== 0) return
      active = e.pointerId
      canvas.setPointerCapture(active)
      redo.length = 0
      strokes.push({ points: [], color: ink })
      point(e)
    }
    canvas.onpointermove = point
    canvas.onpointerup =
      canvas.onpointercancel =
      canvas.onlostpointercapture =
        (e) => {
          if (active !== e.pointerId) return
          active = undefined
          cancelAnimationFrame(frame)
          frame = 0
          paint()
          save(record)
        }
    replay()
    ready(() => snapshot(canvas), 'Рисунок')
    return () => {
      cancelAnimationFrame(frame)
      bg?.close()
    }
  }

  async function openPDF(file) {
    const pdfjs = await import('./pdf-view.js')
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf-worker.js', document.baseURI).href
    const load = pdfjs.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
      useWasm: false,
      useWorkerFetch: false,
      enableXfa: false,
      maxImageSize: 24000000,
    })
    let doc
    try {
      doc = await load.promise
    } catch (e) {
      await load.destroy()
      throw Error(
        e.name === 'PasswordException'
          ? 'Откройте копию PDF без пароля'
          : 'Не удалось прочитать PDF. Проверьте файл.',
      )
    }
    return { doc, load }
  }
  async function pdf({ root, book, file, save, button, ready }) {
    const { doc, load } = await openPDF(file)
    if (!root.isConnected) {
      await load.destroy()
      return
    }
    root.innerHTML =
      '<div class="paper-bar">' +
      button('prev', 'Предыдущая страница') +
      '<input aria-label="Страница" inputmode="numeric" maxlength="6"><small> / ' +
      doc.numPages +
      '</small>' +
      button('next', 'Следующая страница') +
      button('minus', 'Уменьшить') +
      button('plus', 'Увеличить') +
      button('rotate', 'Повернуть страницу') +
      button('fit', 'По ширине') +
      '</div><div class="sheet pages"></div>'
    const field = root.querySelector('input'),
      sheet = root.querySelector('.sheet')
    const control = (name) => root.querySelector('[data-paper="' + name + '"]')
    let zoom = 1,
      rotation = book.rotation || 0,
      serial = 0,
      task
    function scale() {
      sheet.style.setProperty('--zoom', zoom * 100 + '%')
    }
    async function render(n) {
      const revision = ++serial
      const current = Math.min(doc.numPages, Math.max(1, Number.parseInt(n, 10) || 1))
      task?.cancel()
      ready(null)
      field.value = current
      control('prev').disabled = current === 1
      control('next').disabled = current === doc.numPages
      if (!sheet.querySelector('canvas')) sheet.textContent = 'Открываю страницу…'
      try {
        const page = await doc.getPage(current)
        if (serial !== revision || !root.isConnected) return
        const options = { rotation: (page.rotate + rotation) % 360 }
        const base = page.getViewport({ ...options, scale: 1 })
        const viewport = page.getViewport({
          ...options,
          scale: 2200 / Math.max(base.width, base.height),
        })
        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        canvas.setAttribute('aria-label', 'Страница ' + current + ' из ' + doc.numPages)
        task = page.render({ canvas, viewport })
        await task.promise
        if (serial !== revision || !root.isConnected) return
        sheet.replaceChildren(canvas)
        sheet.scrollTo(0, 0)
        QubitMotion.refresh(canvas)
        book.page = current
        book.rotation = rotation
        save()
        ready(() => snapshot(canvas), 'Страница ' + current)
        page.cleanup()
      } catch {
        if (serial === revision && root.isConnected)
          sheet.textContent = 'Страница недоступна. Попробуйте другую.'
      }
    }
    field.onchange = () => render(field.value)
    field.onkeydown = (e) => {
      if (e.key === 'Enter') field.blur()
    }
    control('prev').onclick = () => render(+field.value - 1)
    control('next').onclick = () => render(+field.value + 1)
    control('rotate').onclick = () => {
      rotation = (rotation + 90) % 360
      render(field.value)
    }
    control('plus').onclick = () => {
      zoom = Math.min(3, zoom + 0.25)
      scale()
    }
    control('minus').onclick = () => {
      zoom = Math.max(0.5, zoom - 0.25)
      scale()
    }
    control('fit').onclick = () => {
      zoom = 1
      scale()
    }
    render(book.page)
    return () => {
      serial++
      task?.cancel()
      load.destroy().catch(() => {})
    }
  }
  return { draw, pdf, snapshot, openPDF }
})()
