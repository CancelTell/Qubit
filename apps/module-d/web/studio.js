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
  const tabButtons = (row) => [...row.querySelectorAll('button[data-a],button[data-studio]')]
  const tabKey = b => b.dataset.a || b.dataset.studio
  function nav() {
    const row = document.querySelector('header nav')
    if (!row || !state) return
    row.addEventListener('wheel', wheelTabs, {passive:false})
    row.querySelectorAll('[data-studio]').forEach(x => x.remove())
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
    if (active) fitTabs()
  }
  // Reveal the destination without scrolling the page or changing the saved order.
  function fitTabs() {
    const row = $('header nav')
    const tab = row?.querySelector('button[aria-current]:not([hidden])')
    if (!tab || row.scrollWidth <= row.clientWidth) return
    const view = row.getBoundingClientRect()
    const item = tab.getBoundingClientRect()
    const delta = Math.min(0, item.left - view.left - 8) || Math.max(0, item.right - view.right + 8)
    row.scrollTo({left:row.scrollLeft + delta, behavior:QubitMotion.enabled() ? 'smooth' : 'instant'})
  }
  window.addEventListener('resize', fitTabs)
  // Mouse wheels can reach additional documents on desktop. Keep native trackpad gestures.
  function wheelTabs(event) {
    const row = event.currentTarget
    if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY || row.scrollWidth <= row.clientWidth) return
    event.preventDefault()
    const step = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? row.clientWidth : 1
    row.scrollLeft += event.deltaY * step
  }
  function sidebar() {
    const tabs = tabButtons($('header nav')).filter(b => !b.hidden)
    const group = (title, items) => !items.length ? '' :
      '<section class="tab-group"><h3>' + title +
      (items.some(b=>b.dataset.a && Desk.canAdd(b.dataset.a)) ? '<span>Рядом</span>' : '') + '</h3>' +
      items.map(b => {
        const selected = b.hasAttribute('aria-current')
        const key = tabKey(b)
        const add = b.dataset.a && Desk.canAdd(key)
        return '<div class="side-row"><button type="button" class="bare" data-tab-choice="' +
          esc(key) + '"' + (selected ? ' aria-current="page"' : '') + '>' +
          b.querySelector('svg').outerHTML + '<span>' + esc(b.title) + '</span>' +
          (selected ? svg('check',18) : '') + '</button>' +
          (add ? button(key,'Открыть рядом · '+b.title,'plus','data-pane-add') : '') + '</div>'
      }).join('') + '</section>'
    const chat = !Desk.pinned() && Desk.canAdd('home')
      ? '<button class="bare side-chat" data-pane-add="home">' + svg('chat') + 'Открыть Кубита рядом</button>' : ''
    pop('Меню', '<div class="side-nav">' + chat + Desk.openWindows() +
      group('Разделы',tabs.filter(b => b.dataset.a)) +
      group('Мои вкладки',tabs.filter(b => b.dataset.studio)) +
      '<button class="bare side-settings" data-studio="arrange">' + svg('options') +
        'Настроить вкладки</button>' +
      '<small>Скажи Кубиту «Открой резюме рядом» или «Перейди к моим откликам».</small></div>')
    for (const choice of modal.querySelectorAll('[data-tab-choice]')) {
      choice.onclick = () => QubitMotion.after(modal, () => {
        const tab = tabs.find(b => tabKey(b) === choice.dataset.tabChoice)
        if (tab?.isConnected && !tab.hidden) tab.click()
      })
    }
  }
  function arrange() {
    const buttons = tabButtons($('header nav'))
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
    const buttons = tabButtons($('header nav'))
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
    if (!QubitRoutes.isCommand(q)) return false
    const text=QubitRoutes.normalize(q)
    const title=QubitRoutes.customTitle(text)
    const name=QubitRoutes.destination(text)
    if (!name) return false
    const item =
      state.tabs.find(t => QubitRoutes.normalize(t.title) === title) ||
      state.tabs.find(t => QubitRoutes.normalize(t.title) === name) ||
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
        '<p>Запись до 90 секунд, аудиофайл до 16 МБ. Перед отправкой можно прослушать запись и добавить подпись. Кубит получит сам звук.</p>' +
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
    nav()
    QubitMotion.appear($('.hero'), 5)
  }
  function detach() {
    attachment?.dispose?.()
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
        (payload.audio ? '' : payload.image
          ? '<img alt="" src="data:image/png;base64,' + payload.image + '">'
          : svg('note')) +
        (payload.audio ? '' : inspect ? '<button class="bare inspect-file" title="Посмотреть вложение">' + esc(label) + '</button>' :
          '<span>' + esc(label) + ' · для Кубита</span>') +
        button('detach', 'Убрать вложение', 'close') +
        '</div>',
    )
    if(payload.audio)attachment.dispose=VoiceInput.player($('.studio-attachment'),payload.audio)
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
    sidebar,
    arrange,
    tools,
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
    voiceAttached: () => !!attachment?.payload.audio,
  }
})()
