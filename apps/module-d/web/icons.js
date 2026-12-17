// Shared 24-unit line drawings. The button or its visible text supplies the accessible name.
globalThis.QubitIcons = (() => {
  const paths = {
    settings: 'M10.9 2L13.1 2Q13.6 2 13.7 2.5L14 4Q14.1 4.4 14.5 4.55L15.5 4.95Q15.9 5.15 16.25 4.9L17.5 4.1Q17.95 3.8 18.3 4.15L19.85 5.7Q20.2 6.05 19.9 6.5L19.1 7.75Q18.85 8.1 19.05 8.5L19.45 9.5Q19.6 9.9 20 10L21.5 10.3Q22 10.4 22 10.9' +
      'L22 13.1Q22 13.6 21.5 13.7L20 14Q19.6 14.1 19.45 14.5L19.05 15.5Q18.85 15.9 19.1 16.25L19.9 17.5Q20.2 17.95 19.85 18.3L18.3 19.85Q17.95 20.2 17.5 19.9L16.25 19.1Q15.9 18.85 15.5 19.05L14.5 19.45Q14.1 19.6 14 20L13.7 21.5Q13.6 22 13.1 22' +
      'L10.9 22Q10.4 22 10.3 21.5L10 20Q9.9 19.6 9.5 19.45L8.5 19.05Q8.1 18.85 7.75 19.1L6.5 19.9Q6.05 20.2 5.7 19.85L4.15 18.3Q3.8 17.95 4.1 17.5L4.9 16.25Q5.15 15.9 4.95 15.5L4.55 14.5Q4.4 14.1 4 14L2.5 13.7Q2 13.6 2 13.1' +
      'L2 10.9Q2 10.4 2.5 10.3L4 10Q4.4 9.9 4.55 9.5L4.95 8.5Q5.15 8.1 4.9 7.75L4.1 6.5Q3.8 6.05 4.15 5.7L5.7 4.15Q6.05 3.8 6.5 4.1L7.75 4.9Q8.1 5.15 8.5 4.95L9.5 4.55Q9.9 4.4 10 4L10.3 2.5Q10.4 2 10.9 2' +
      'Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
    moon: 'M21 13.6A9.1 9.1 0 0 1 10.4 3 9.1 9.1 0 1 0 21 13.6Z',
    sun: 'M16.25 12a4.25 4.25 0 1 1-8.5 0 4.25 4.25 0 1 1 8.5 0Z M12 2v2m0 16v2 M2 12h2m16 0h2 M5 5l1.5 1.5m11 11L19 19 M19 5l-1.5 1.5m-11 11L5 19',
    mic: 'M8.5 5.5a3.5 3.5 0 0 1 7 0V12a3.5 3.5 0 0 1-7 0Z M5 10.75V12a7 7 0 0 0 14 0v-1.25 M12 19v3',
    clip: 'M21 11.5l-9 9a5.7 5.7 0 0 1-8-8l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8-8',
    stop: 'M7.5 5.5h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z',
    draw: 'M4 16 16.25 3.75a2.83 2.83 0 0 1 4 4L8 20l-5 1Z M14 6l4 4',
    pdf: 'M12 5.5Q7 2.5 2.5 4.5v15Q7 17.5 12 20.5q5-3 9.5-1v-15q-4.5-2-9.5 1v15',
    file: 'M6 2.5h8l6 6v11q0 2-2 2H6q-2 0-2-2v-15q0-2 2-2Z M14 2.5v4q0 2 2 2h4',
    note: 'M6 3h12q2 0 2 2v10l-6 6H6q-2 0-2-2V5q0-2 2-2Z M14 21v-4q0-2 2-2h4 M8 8h8 M8 12h5',
    tasks: 'M10 6h11M10 12h11M10 18h11 M3 6l1.5 1.5 2.5-3 M3 12l1.5 1.5 2.5-3 M3 18l1.5 1.5 2.5-3',
    windows: 'M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z M12 4v16',
    expand: 'M9 4H4v5 M15 4h5v5 M20 15v5h-5 M4 15v5h5',
    cards: 'M3 16V5q0-2 2-2h11 M9 7h10q2 0 2 2v10q0 2-2 2H9q-2 0-2-2V9q0-2 2-2Z M11 12h6 M11 16h4',
    close: 'M5.5 5.5l13 13 M5.5 18.5l13-13',
    plus: 'M4 12h16M12 4v16',
    minus: 'M4 12h16',
    next: 'M8.5 5l7 7-7 7',
    prev: 'M15.5 5l-7 7 7 7',
    up: 'M5 15.5l7-7 7 7',
    down: 'M5 8.5l7 7 7-7',
    rotate: 'M3.5 10a8.6 8.6 0 1 1 2.3 8 M3.5 4v6h6',
    fit: 'M3 5v14M21 5v14M6 12h12M9 9l-3 3 3 3M15 9l3 3-3 3',
    save: 'M12 3v12M7 10l5 5 5-5M4 16v5h16v-5',
    clear: 'M3.5 6h17 M9 6V4q0-1.5 1.5-1.5h3Q15 2.5 15 4v2 M5.5 6l.9 13.5q.1 2 2.1 2h7q2 0 2.1-2L18.5 6 M10 10v7 M14 10v7',
    undo: 'M9 4 3 10l6 6M3 10h11q7 0 6 9',
    redo: 'M15 4l6 6-6 6M21 10H10q-7 0-6 9',
    erase: 'm3 14 12-11 6 6-12 12H8z M9 9l6 6 M9 21h12',
    pin: 'M8 3h8l-1 8 4 4H5l4-4z M12 15v6',
    menu: 'M3 6h18M3 12h18M3 18h18',
    options: 'M3 7h9m5 0h4 M3 17h4m5 0h9 M17 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M12 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    jobs: 'M8.5 7V5.5q0-2 2-2h3q2 0 2 2V7 M5.5 7h13q3 0 3 3v7.5q0 3-3 3h-13q-3 0-3-3V10q0-3 3-3Z M2.5 11.5q9.5 4 19 0 M12 12.5V15',
    internships: 'M2 9l10-5 10 5-10 5Z M6 11v5.5q6 6 12 0V11 M22 9v7',
    portfolio: 'M3 7q0-3 3-3h4l3 3h5q3 0 3 3v7q0 3-3 3H6q-3 0-3-3Z M3 11h18',
    practice: 'm7 7-5 5 5 5 M17 7l5 5-5 5 M14 4l-4 16',
    events: 'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3Z M8 3v4 M16 3v4 M3 10.5h18 M7.5 15.5h3',
    companies: 'M2.5 21h19 M4.5 21V5q0-2 2-2h6q2 0 2 2v16 M14.5 10h3q2 0 2 2v9 M8.5 7.5h2 M8.5 12h2 M9.5 17v4',
    compose: 'M12 3.5H6a3 3 0 0 0-3 3V18a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-6 M9 15l.8-4 8.1-8a2.1 2.1 0 0 1 3 3l-8.1 8Z',
    moreTabs: 'M6.5 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0 M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0 M19.5 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
    chat: 'M7 3.5h10a4 4 0 0 1 4 4V14a4 4 0 0 1-4 4h-6l-5 3v-3.1a4 4 0 0 1-3-3.9V7.5a4 4 0 0 1 4-4Z M8 9h8 M8 13h5',
    login: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4 M3 12h12 M10 7l5 5-5 5',
    exit: 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4 M9 12h12 M16 7l5 5-5 5',
    user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M4 21c0-8 16-8 16 0',
    search: 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0Z M15.5 15.5 21 21',
    mail: 'M6 4.5h12q3 0 3 3v9q0 3-3 3H6q-3 0-3-3v-9q0-3 3-3Z M3.5 7l7 5q1.5 1 3 0l7-5',
    send: 'M12 20V4 M5 11l7-7 7 7',
    check: 'M4 12.5l5 5L20 6.5',
    preview: 'M2 12q10-15 20 0-10 15-20 0Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    copy: 'M5 16q-2 0-2-2V5q0-2 2-2h9q2 0 2 2 M10.5 8h8q2.5 0 2.5 2.5v8q0 2.5-2.5 2.5h-8Q8 21 8 18.5v-8Q8 8 10.5 8Z',
    upload: 'M12 16V3M7 8l5-5 5 5M4 16v5h16v-5',
    list: 'M8 6h13M8 12h13M8 18h13 M3 6h.5M3 12h.5M3 18h.5',
    chart: 'M4 20h16 M6 16v-5 M12 16V4 M18 16V8',
    back: 'M20 12H4 M11 5l-7 7 7 7',
    forward: 'M4 12h16 M13 5l7 7-7 7',
    external: 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4 M14 4h6v6 M20 4l-9 9',
    tabs: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Z M3 9h18 M9 4v5',
    device: 'M5 4h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Z M8 21h8 M12 17v4',
    hint: 'M9 17c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8Z M10 21h4',
    star: 'm12 2.8 2.9 5.9 6.5 1-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-1Z',
    spark: 'M10 5q.7 7.3 8 8-7.3.7-8 8-.7-7.3-8-8 7.3-.7 8-8Z M19 2v6 M16 5h6',
  }
  const actions = {
    login:'login', exit:'exit', work:'user', chats:'chat', responses:'mail',
    jobs:'jobs', internships:'internships', portfolio:'portfolio', practice:'practice',
    events:'events', companies:'companies', employer:'companies', meeting:'events',
    list:'list', month:'events', formula:'chart', reset:'rotate', clearFilters:'rotate',
    new:'plus', edit:'draw', template:'save', refresh:'rotate', import:'send',
    manual:'draw', draft:'mail', revise:'draw', addWork:'plus', removeWork:'clear',
    position:'jobs', previewWork:'preview', download:'save', copy:'copy',
    sent:'check', outcome:'plus', train:'practice', practiceSkill:'practice',
    resumePlan:'back', beginPlan:'practice', continuePlan:'forward', nextBlock:'forward',
    clearBlocks:'rotate', hintTask:'hint', exportResult:'save', addResult:'plus',
    resetUI:'rotate', undoUI:'undo', memory:'device', forget:'clear',
    cloud:'user', deleteCloud:'clear', pushUI:'upload', pullUI:'save', pushWorks:'upload',
    retryAI:'rotate', more:'down',
  }
  function svg(name, size=20, style='') {
    // The theme switch crossfades two paths inside the same fixed square.
    const content=name==='theme'
      ? '<path class="moon" d="'+paths.moon+'"/><path class="sun" d="'+paths.sun+'"/>'
      : '<path d="'+paths[name]+'"/>'
    return '<svg xmlns="http://www.w3.org/2000/svg" class="qb-icon'+(style?' '+style:'')+
      '" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor"'+
      ' stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+content+'</svg>'
  }
  // Native controls cannot host inline SVG. Use the same outlines as masks.
  for(const name of ['check','down']){
    const mask='url("data:image/svg+xml,'+encodeURIComponent(svg(name))+'")'
    document.documentElement.style.setProperty('--icon-'+name,mask)
  }
  const leading = name => name ? svg(name,18,'action-icon') : ''
  const forAction = action => actions[action.split(':')[0]]
  return {svg, leading, forAction}
})()
