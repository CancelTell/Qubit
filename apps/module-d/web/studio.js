// Tab order and reading positions are small. Blobs and drafts live in IndexedDB.
const studio = (() => {
  const names = {
    draw: 'Доска',
    pdf: 'PDF-читалка',
    note: 'Заметка',
    tasks: 'Чек-лист',
    cards: 'Карточки',
  }
  const {svg} = QubitIcons
  const button = (action, label, icon = action, attr = 'data-studio') =>
    '<button type="button" ' +
    attr +
    '="' +
    action +
    '" title="' +
    esc(label) +
    '" aria-label="' +
    esc(label) +
    '">' +
    svg(icon) +
    '</button>'
  const paperButton = (action, label) => button(action, label, action, 'data-paper')
  const launcher = () => button('tools', 'Инструменты и файлы', 'plus')
  const profile = () => 'qubit-studio/' + JSON.stringify([S.user?.login || null, !!S.demo])
  let scope = '',
    state,
    active,
    dispose,
    capture,
    attachment,
    connection
  function mount() {
    scope = profile()
    state = JSON.parse(localStorage.getItem(scope) || 'null') || { tabs: [], split: 40 }
  }
  function persist() {
    try {
      localStorage.setItem(scope, JSON.stringify(state))
    } catch {
      notice('Не хватает места для сохранения вкладок')
    }
  }
  function database() {
    if (!connection)
      connection = new Promise((resolve, reject) => {
        const req = indexedDB.open('qubit-materials', 1)
        req.onupgradeneeded = () => req.result.createObjectStore('documents')
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
    return connection
  }
  async function store(op, id, value, owner = scope) {
    const db = await database()
    return new Promise((resolve, reject) => {
      const tx = db.transaction('documents', op === 'get' ? 'readonly' : 'readwrite')
      const table = tx.objectStore('documents'),
        key = owner + '/' + id
      const req =
        op === 'put'
          ? table.put(value, key)
          : table[op](op === 'delete' ? IDBKeyRange.bound(key, key + '\uffff') : key)
      tx.oncomplete = () => resolve(req.result)
      tx.onabort = () => reject(tx.error)
    })
  }
  function failed() {
    notice(
      'Не удалось сохранить материал. Проверьте свободное место и доступ к хранилищу браузера.',
    )
  }
  async function forget() {
    close()
    await store('delete', '')
    localStorage.removeItem(scope)
    mount()
  }
  const dock = matchMedia('(max-width:760px)')
  function nav({keepPosition = false} = {}) {
    const row = document.querySelector('header nav')
    if (!row || !state) return
    // During a section change the selected button still belongs to the previous screen.
    const left = keepPosition && dock.matches ? row.scrollLeft : null
    row.querySelectorAll('[data-studio]').forEach((x) => x.remove())
    const pinned = state.tabs.filter((t) => t.pinned)
    const free = state.tabs
      .filter((t) => !t.pinned)
      .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity))
    for (const [i, t] of [...pinned, ...free].entries()) {
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.studio = 'open:' + t.id
      b.title = t.title
      b.setAttribute('aria-label', t.title)
      b.classList.toggle('favorite', !!t.pinned)
      if (active === t) {
        b.classList.add('dark')
        b.setAttribute('aria-current', 'page')
      }
      const short = t.title === 'PDF-читалка' ? 'Читалка' : t.title
      b.innerHTML =
        svg(t.kind) + '<span data-short="' + esc(short) + '">' + esc(t.title) + '</span>'
      const index = t.pinned
        ? i
        : t.position == null
          ? row.children.length
          : pinned.length + t.position
      row.insertBefore(b, row.children[index] || null)
    }
    fitTabs({left})
  }
  // With many documents, page by whole tabs instead of clipping the outer labels.
  function fitTabs({left = null} = {}) {
    const row = document.querySelector('header nav')
    if (!row) return
    const header = row.parentNode
    header.classList.remove('paged', 'tight-nav', 'labels-only')
    if (innerWidth >= 1200) {
      // Fit the actual labels, including the current role, custom tabs and preferred text size.
      const actions = header.querySelector('.actions')
      const right = header.getBoundingClientRect().right - parseFloat(getComputedStyle(header).paddingRight)
      const crowded = () => row.scrollWidth > row.clientWidth + 1 || actions.getBoundingClientRect().right > right + 1
      if (crowded()) header.classList.add('tight-nav')
      if (crowded()) header.classList.add('labels-only')
    }
    if (!row.querySelector('[data-studio]')) return
    if (innerWidth >= 1200 && row.scrollWidth > row.clientWidth + 1) {
      if (!header.querySelector('.tab-shift')) {
        for (const [direction, caption, delta] of [
          ['prev', 'Предыдущие вкладки', -1],
          ['next', 'Следующие вкладки', 1],
        ]) {
          const shift = document.createElement('button')
          shift.className = 'tab-shift ' + direction
          shift.type = 'button'
          shift.setAttribute('aria-label', caption)
          shift.innerHTML = svg(direction)
          shift.onclick = () =>
            row.scrollBy({
              left: delta * (row.clientWidth + 6),
              behavior:
                !QubitMotion.enabled()
                  ? 'instant'
                  : 'smooth',
            })
          header.append(shift)
        }
        row.onscroll = () => updateArrows(row)
      }
      header.classList.add('paged')
      row.style.setProperty('--slots', Math.max(2, Math.floor(row.clientWidth / 132)))
      updateArrows(row)
    }
    if (left !== null) {
      row.scrollLeft = left
      return
    }
    const selected = row.querySelector('[aria-current=page]:not([hidden])')
    if (selected) showTab(selected)
  }
  function updateArrows(row) {
    const header = row.parentNode
    if (!header.classList.contains('paged')) return
    header.querySelector('.prev').disabled = row.scrollLeft < 1
    header.querySelector('.next').disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1
  }
  window.addEventListener('resize', fitTabs)
  document.fonts.ready.then(fitTabs)
  function showTab(b) {
    const row = b.parentNode
    if (row.scrollWidth <= row.clientWidth) return
    const box = b.getBoundingClientRect(),
      nav = row.getBoundingClientRect()
    if (box.left < nav.left + 6 || box.right > nav.right - 6)
      row.scrollLeft += box.left + box.width / 2 - nav.left - nav.width / 2
  }
  document.addEventListener(
    'wheel',
    (e) => {
      const row = e.target.closest('header nav:has([data-studio])')
      if (
        !row ||
        e.ctrlKey ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY) ||
        row.scrollWidth <= row.clientWidth
      )
        return
      e.preventDefault()
      row.scrollLeft += e.deltaY
    },
    { passive: false },
  )
  function arrange() {
    const buttons = [...$('header nav').children]
    const entries = buttons.map((b, i) => {
      const item = state.tabs.find((t) => b.dataset.studio === 'open:' + t.id)
      if (!item)
        return (
          '<div class="order-static">' + esc(b.title) + (Desk.inPane(b.dataset.a) ? ' · в окне' : b.hidden ? ' · скрыто' : '') + '</div>'
        )
      const ctrl = (name, label, icon, disabled = false) =>
        button(name + ':' + item.id, label, icon).replace(
          'type="button"',
          'type="button" ' + (disabled ? 'disabled' : ''),
        )
      const pinned = state.tabs.filter((t) => t.pinned).length
      return (
        '<div class="order-row"><button type="button" class="bare" data-studio="open:' +
        item.id +
        '">' +
        esc(item.title) +
        '</button>' +
        ctrl('pin', item.pinned ? 'Открепить' : 'Закрепить', 'pin').replace(
          'type="button"',
          'type="button" aria-pressed="' + !!item.pinned + '"',
        ) +
        ctrl('up', 'Выше', 'up', i === (item.pinned ? 0 : pinned)) +
        ctrl('down', 'Ниже', 'down', i === (item.pinned ? pinned : buttons.length) - 1) +
        ctrl('rename', 'Переименовать', 'draw') +
        ctrl('remove', 'Удалить вкладку', 'clear') +
        '</div>'
      )
    })
    pop(
      'Мои вкладки',
      '<p>Закреплённые вкладки идут первыми. Стрелки меняют порядок в меню на этом устройстве.</p><div class="tab-order">' +
        entries.join('') +
        '</div><div class="line"><button data-studio="tools">'+QubitIcons.leading('plus')+'Добавить вкладку</button>' +
        btn('settings', 'К настройкам', 'bare') +
        '</div>',
    )
  }
  function move(t, op) {
    const buttons = [...$('header nav').children]
    const list = buttons.map(
      (b) => state.tabs.find((x) => b.dataset.studio === 'open:' + x.id) || b.dataset.a,
    )
    const i = list.indexOf(t)
    list.splice(i, 1)
    if (op === 'pin') {
      t.pinned = !t.pinned
      if (t.pinned) list.unshift(t)
      else list.push(t)
    } else list.splice(i + (op === 'up' ? -1 : 1), 0, t)
    state.tabs = list.filter((x) => typeof x === 'object')
    list
      .filter((x) => !x.pinned)
      .forEach((item, pos) => {
        if (typeof item === 'object') item.position = pos
      })
    persist()
    nav()
    arrange()
  }
  function rename(t) {
    pop(
      'Название вкладки',
      '<form class="stack" id="rename-tab">' +
        field('title', 'Название', t.title, 'text', 'required maxlength="48"') +
        submit('Сохранить') +
        '</form>',
    )
    $('#rename-tab').onsubmit = (e) => {
      e.stopPropagation()
      e.preventDefault()
      const title = e.target.elements.title.value.trim()
      if (!title) return
      t.title = title
      if (t === active) $('#studio-title').textContent = title
      persist()
      nav()
      QubitMotion.dismiss(modal)
    }
  }
  function reopen(q) {
    if (!/^открой /.test(q)) return false
    const name = q
      .replace(/^открой (вкладку )?/, '')
      .replace(/[«»"!?.,]/g, '')
      .trim()
    const item =
      state.tabs.find((t) => low(t.title) === name) ||
      state.tabs.find((t) => low(names[t.kind]).replaceAll('-', ' ') === name.replaceAll('-', ' '))
    if (!item) return false
    open(item)
    return true
  }
  function tools() {
    if (ChatInputs.busy()) return notice('Завершите или отмените текущее действие.')
    const tools = {
      draw: 'Рисовать',
      file: 'Файл во вкладке',
      pdf: 'PDF-читалка',
      note: 'Заметка',
      tasks: 'Чек-лист',
      cards: 'Карточки',
    }
    pop(
      'Инструменты Кубита',
      ChatInputs.tools() +
      '<div class="tool-choices">' +
        Object.entries(tools)
          .map(
            ([k, label]) => '<button data-studio="new:' + k + '">' + svg(k) + label + '</button>',
          )
          .join('') +
        '</div><p>Файл до 100 МБ, текст до 1 млн символов. Во вкладках материалы хранятся в этом браузере.' +
        (!S.user ? ' Другие гости этого устройства тоже их увидят.' : '') +
        '</p>' +
        '<p>Голос на русском · до 90 секунд и 16 МБ. При первом запуске браузер загрузит около 50 МБ для распознавания на устройстве. ' + externalLink('voice-license.txt','Vosk') + '</p>' +
        '<button data-studio="arrange">'+QubitIcons.leading('tabs')+'Мои вкладки</button>',
    )
  }
  async function create({ kind, title, body = '' }, record = {}, origin) {
    if (!Object.hasOwn(names, kind)) throw Error('Неизвестный инструмент')
    const t = { kind, title: title || names[kind], id: crypto.randomUUID(), books: [], origin }
    const owner = scope
    if (kind === 'draw' && !record.file)
      record.portrait = matchMedia('(max-width: 600px) and (orientation:portrait)').matches
    if (kind !== 'pdf') await store('put', t.id, { body, done: [], strokes: [], ...record })
    if (owner !== scope || !$('header')) return
    state.tabs.push(t)
    persist()
    await open(t)
    return t
  }
  function split(value) {
    const grip = $('#studio-grip')
    state.split = Math.max(30, Math.min(60, Math.round(value)))
    grip.parentNode.style.setProperty('--split', state.split + '%')
    grip.setAttribute('aria-valuenow', state.split)
  }
  function panel(mode) {
    const stage = $('#studio')
    if (!stage) return
    stage.dataset.view = mode
    for (const b of stage.querySelectorAll('.studio-switch button')) {
      b.setAttribute('aria-pressed', String(b.dataset.studio === mode))
    }
    if (mode === 'chat' && $('#answer').lastElementChild)
      $('#answer').scrollTop = $('#answer').lastElementChild.offsetTop
  }
  function stage() {
    const hero = $('.hero')
    hero.insertAdjacentHTML(
      'beforebegin',
      '<div id="studio"><div class="studio-switch">' +
        '<button data-studio="chat">Кубит</button><button data-studio="paper">Материал</button></div>' +
        '<div id="studio-grip" role="separator" aria-label="Ширина чата" aria-orientation="vertical" aria-valuemin="30" aria-valuemax="60" tabindex="0"></div>' +
        '<section class="studio-pane" aria-labelledby="studio-title"></section></div>',
    )
    const container = $('#studio'),
      grip = $('#studio-grip')
    container.insertBefore(hero, grip)
    split(state.split)
    grip.onpointerdown = (e) => grip.setPointerCapture(e.pointerId)
    grip.onpointermove = (e) => {
      if (!grip.hasPointerCapture(e.pointerId)) return
      const r = container.getBoundingClientRect()
      split(((e.clientX - r.left) * 100) / r.width)
    }
    grip.onlostpointercapture = persist
    grip.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
      e.preventDefault()
      split({ ArrowLeft: state.split - 3, ArrowRight: state.split + 3, Home: 30, End: 60 }[e.key])
      persist()
    }
    grip.ondblclick = () => {
      split(40)
      persist()
    }
  }
  function release() {
    dispose?.()
    dispose = null
    capture = null
  }
  function close() {
    const container = $('#studio')
    if (!container) return
    release()
    detach()
    active = null
    $('header [data-a=home]').setAttribute('aria-current', 'page')
    container.before($('.hero'))
    container.remove()
    nav({keepPosition:true})
    if (!dock.matches) $('header nav').scrollLeft = 0
    QubitMotion.appear($('.hero'), 5)
  }
  function detach() {
    attachment = null
    $('.studio-attachment')?.remove()
    if ($('#ask textarea')) $('#ask textarea').required = true
  }
  function take() {
    const value = attachment?.payload
    detach()
    return value
  }
  function attach() {
    if (!capture) return
    setAttachment(capture.read(),capture.label)
  }
  function setAttachment(payload,label,inspect) {
    detach()
    attachment = { payload }
    $('#ask textarea').required = false
    $('.composer').insertAdjacentHTML(
      'afterbegin',
      '<div class="studio-attachment">' +
        (payload.image
          ? '<img alt="" src="data:image/png;base64,' + payload.image + '">'
          : svg('note')) +
        (inspect ? '<button class="bare inspect-file" title="Посмотреть вложение">' + esc(label) + '</button>' :
          '<span>' + esc(label) + ' · для Кубита</span>') +
        button('detach', 'Убрать вложение', 'close') +
        '</div>',
    )
    if (inspect) $('.inspect-file').onclick = inspect
    panel('chat')
    QubitMotion.appear($('.studio-attachment'))
    $('#ask textarea').focus({ preventScroll: true })
  }
  function ready(read, label) {
    capture = read ? { read, label } : null
    const b = $('[data-studio=attach]')
    if (b) b.disabled = !read
  }
  function open(t) {
    if (modal.open) return QubitMotion.after(modal, () => open(t))
    if (tab !== 'home' && !Desk.pinned()) show('home')
    $('header [data-a=home]').removeAttribute('aria-current')
    release()
    detach()
    if (!$('#studio')) stage()
    active = t
    nav()
    panel('paper')
    const pane = $('.studio-pane')
    pane.innerHTML =
      '<div class="studio-head">' +
      svg(t.kind) +
      '<strong id="studio-title">' +
      esc(t.title) +
      '</strong>' +
      (t.kind === 'pdf' && t.books.length ? button('library', 'Библиотека', 'menu') : '') +
      button('arrange', 'Настроить вкладки', 'options') +
      button('close', 'Закрыть материал', 'close') +
      '</div>' +
      '<div id="paper"></div><div class="studio-foot"><small>В этом браузере</small>' +
      '<button disabled data-studio="attach" title="Прикрепить к следующему вопросу">' +
          svg('clip') +
          'К вопросу</button>' +
      '</div>'
    QubitMotion.appear(pane, 5)
    loadPaper(t)
  }
  function library(t) {
    const root = $('#paper')
    $('.studio-foot').hidden = true
    root.innerHTML =
      '<div class="books"><div class="book-add">' +
      svg('pdf') +
      '<h2>' +
      (t.books.length ? 'Моя библиотека' : 'Первый документ') +
      '</h2>' +
      '<p>До 100 МБ на файл. Кубит запомнит страницу, на которой вы остановились.</p>' +
      (!S.user ? '<small>Книги видны всем гостям этого браузера.</small>' : '') +
      '<button class="dark" data-studio="import">' +
      svg('plus') +
      'Добавить PDF</button></div>' +
      t.books
        .map(
          (book) =>
            '<div class="book"><button data-studio="read:' +
            book.id +
            '">' +
            svg('note') +
            '<span>' +
            esc(book.title) +
            '<small>Страница ' +
            book.page +
            '</small></span></button>' +
            button('delete:' + book.id, 'Удалить PDF', 'clear') +
            '</div>',
        )
        .join('') +
      '</div>'
  }
  function editor({ root, record, save }, t) {
    const tasks = t.kind === 'tasks',
      cards = t.kind === 'cards'
    const hint = tasks
      ? 'Каждая задача с новой строки'
      : cards
        ? 'По одной паре на строку. Например, SQL | Язык запросов'
        : 'Пишите здесь…'
    const text = () => record.body.trim()
    const lines = () =>
      text()
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    function edit() {
      root.innerHTML =
        '<div class="notebook"><textarea aria-label="Текст материала" placeholder="' +
        hint +
        '" maxlength="1000000"></textarea>' +
        (tasks || cards ? '<button data-paper="done">'+QubitIcons.leading('check')+'Готово</button>' : '') +
        '</div>'
      const box = root.querySelector('textarea')
      box.value = record.body
      box.oninput = () => {
        record.body = box.value
        save(record)
      }
      if (tasks || cards)
        root.querySelector('button').onclick = () => {
          if (cards && lines().some((l) => !/^.+\|.+$/.test(l)))
            return notice('Разделите вопрос и ответ знаком | в каждой строке')
          QubitMotion.swap(view)
        }
    }
    function view() {
      if (!text() || (!tasks && !cards)) return edit()
      const items = lines()
      root.innerHTML =
        '<div class="study-controls"><small></small><button data-paper="edit">'+QubitIcons.leading('draw')+'Изменить</button></div><div class="study-list"></div>'
      const list = root.querySelector('.study-list'),
        counter = root.querySelector('small')
      root.querySelector('button').onclick = () => QubitMotion.swap(edit)
      if (tasks) {
        const count = () =>
          (counter.textContent =
            'Готово ' + items.filter((x, i) => record.done[i] === x).length + ' из ' + items.length)
        list.innerHTML = items
          .map(
            (l, i) =>
              '<label><input type="checkbox" ' +
              (record.done[i] === l ? 'checked' : '') +
              '><span>' +
              esc(l) +
              '</span></label>',
          )
          .join('')
        list.querySelectorAll('input').forEach(
          (box, i) =>
            (box.onchange = () => {
              record.done[i] = box.checked ? items[i] : null
              save(record)
              count()
            }),
        )
        count()
      } else {
        counter.textContent = 'Нажмите, чтобы проверить себя'
        list.innerHTML = items
          .map((l) => {
            const i = l.indexOf('|')
            return (
              '<details><summary>' +
              esc(l.slice(0, i)) +
              '</summary><p>' +
              esc(l.slice(i + 1)) +
              '</p></details>'
            )
          })
          .join('')
      }
    }
    view()
    ready(() => {
      const box = root.querySelector('textarea')
      const excerpt = box?.value.substring(box.selectionStart, box.selectionEnd).trim() || text()
      if (!excerpt) throw Error('Сначала добавьте текст')
      if (excerpt.length > ChatDocuments.limit) throw Error('Выделите фрагмент до 24 000 символов')
      return { excerpt }
    }, 'Текст')
  }
  async function loadPaper(t) {
    const root = $('#paper'),
      owner = scope
    const book = t.books.find((b) => b.id === t.current)
    if (t.kind === 'pdf' && !book) return library(t)
    root.textContent = 'Открываю…'
    try {
      const data = await store('get', book ? t.id + '/' + book.id : t.id)
      if (!root.isConnected) return
      if (!data) throw Error('Материал удалён из хранилища браузера')
      const save = (record) => store('put', t.id, record, owner).catch(failed)
      const opts = { root, button: paperButton, ready, save, record: data }
      if (t.kind === 'draw' || book) {
        const end = book
          ? await Paper.pdf({ ...opts, book, file: data, save: persist })
          : await Paper.draw(opts)
        if (root.isConnected) dispose = end
        else end?.()
      } else editor(opts, t)
      if (root.isConnected)
        $('.studio-foot small').textContent = book
          ? 'Только снимок страницы'
          : t.kind === 'draw'
            ? 'Только снимок доски'
            : 'Текст или выделение до 24 000 знаков'
    } catch (err) {
      if (root.isConnected) root.textContent = err.message || 'Не удалось открыть материал'
    }
  }
  function choose(reader) {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = reader ? '.pdf' : '.pdf,.png,.jpg,.jpeg,.webp,.txt,.md'
    const owner = scope
    input.onchange = async () => {
      const file = input.files[0]
      if (!file || owner !== scope) return
      try {
        if (!file.size || file.size > 100 * 1024 * 1024)
          throw Error('Выберите непустой файл до 100 МБ')
        const title = file.name.replace(/\.[^.]+$/, '').slice(0, 48)
        if (/\.pdf$/i.test(file.name)) {
          if (!(await file.slice(0, 1024).text()).includes('%PDF-'))
            throw Error('В файле нет заголовка PDF')
          const t =
            reader || state.tabs.find((x) => x.kind === 'pdf') || (await create({ kind: 'pdf' }))
          if (!t || owner !== scope) return
          const id = crypto.randomUUID()
          await store('put', t.id + '/' + id, file)
          if (owner !== scope || !state.tabs.includes(t)) return
          t.books.unshift({ id, title: file.name, page: 1 })
          t.current = id
          persist()
          open(t)
        } else if (!reader && /\.(txt|md)$/i.test(file.name)) {
          if (file.size > 3000000) throw Error('Для заметки выберите текст до 1 млн символов')
          const body = await file.text()
          if (body.length > 1000000) throw Error('В заметке больше 1 млн символов')
          if (owner === scope) await create({ kind: 'note', title, body })
        } else if (!reader && /\.(png|jpe?g|webp)$/i.test(file.name)) {
          const test = await createImageBitmap(file)
          test.close()
          if (owner === scope) await create({ kind: 'draw', title }, { file })
        } else throw Error('Выберите файл поддерживаемого формата')
      } catch (err) {
        if (err instanceof DOMException) failed()
        else error(err)
      }
    }
    input.click()
  }
  function documentButton(item, requestId) {
    const b = document.createElement('button')
    b.className = 'bare document-button'
    b.type = 'button'
    b.innerHTML = svg('note') + 'Открыть как заметку'
    let saved
    b.onclick = async () => {
      try {
        if (saved && state.tabs.includes(saved)) return open(saved)
        saved = await create(
          { kind: 'note', title: 'Ответ Кубита', body: item.querySelector('.note').textContent },
          {},
          requestId,
        )
      } catch {
        failed()
      }
    }
    item.querySelector('.note').after(b)
  }
  async function reply(item, requestId, tool) {
    const previous = requestId && state.tabs.find((x) => x.origin === requestId)
    if (!tool && !previous) return documentButton(item, requestId)
    try {
      const t = previous || (await create(tool, {}, requestId))
      if (t && item.isConnected) {
        const b = document.createElement('button')
        b.type = 'button'
        b.dataset.studio = 'open:' + t.id
        b.textContent = 'Открыть · ' + t.title
        item.append(b)
      }
    } catch {
      item.querySelector('.note').textContent = 'Не удалось сохранить вкладку в браузере.'
      failed()
    }
  }
  document.addEventListener('click', async (e) => {
    const button = e.target.closest('[data-studio]')
    if (!button) return
    const [op, id] = button.dataset.studio.split(':')
    const t = state.tabs.find((t) => t.id === id)
    try {
      switch (op) {
        case 'tools':
          return tools()
        case 'new':
          if (id === 'file') return choose()
          return await create({ kind: id })
        case 'open':
          return t ? open(t) : notice('Вкладка удалена')
        case 'paper':
        case 'chat':
          return QubitMotion.swap(() => panel(op))
        case 'arrange':
          return arrange()
        case 'pin':
        case 'up':
        case 'down':
          return move(t, op)
        case 'rename':
          return rename(t)
        case 'remove':
          if (
            !(await confirmAction(
              'Удалить вкладку?',
              '«' + t.title + '» и все её материалы будут удалены из браузера.',
              'Удалить',
            ))
          )
            return
          if (active === t) await QubitMotion.swap(close)
          await store('delete', t.id)
          state.tabs = state.tabs.filter((x) => x !== t)
          persist()
          nav()
          return arrange()
        case 'close':
          return QubitMotion.swap(close)
        case 'attach':
          return attach()
        case 'detach':
          return QubitMotion.swap(detach)
        case 'import':
          return choose(active)
        case 'library':
          active.current = null
          persist()
          return open(active)
        case 'read':
          active.current = id
          persist()
          return open(active)
        case 'delete': {
          const reader = active
          if (
            !(await confirmAction(
              'Удалить PDF?',
              'Книга будет удалена из библиотеки в этом браузере.',
              'Удалить',
            ))
          )
            return
          await store('delete', reader.id + '/' + id)
          reader.books = reader.books.filter((b) => b.id !== id)
          persist()
          return open(reader)
        }
      }
    } catch (err) {
      if (err instanceof DOMException) failed()
      else error(err)
    }
  })
  return {
    mount,
    nav,
    fitTabs,
    launcher,
    close,
    current: () => active?.id,
    restore(id) {
      const tab = state.tabs.find(t => t.id === id)
      if (tab) open(tab)
    },
    reply,
    reopen,
    take,
    setAttachment,
    detach,
    forget,
    attached: () => !!attachment,
  }
})()
