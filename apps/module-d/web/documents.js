// Prepare just the visible content in the browser. Do not follow links or embed document markup.
const ChatDocuments = (() => {
  const limit = 24000
  const unsupported = 'Формат не поддерживается. Сохраните документ как PDF или DOCX, фото как JPEG.'
  const damaged = 'Не удалось прочитать документ. Проверьте файл или снимите защиту паролем.'
  const large = 'Документ слишком сложный. Выберите несколько страниц или сохраните фрагмент в PDF.'
  const tags = (node,name) => Array.from(node.getElementsByTagNameNS('*',name))
  const text = node => tags(node,'t').map(t=>t.textContent).join('')
  const paragraphs = node => tags(node,'p').map(text).join('\n')
  // Only parse the document parts we need. Never unpack the other ZIP entries (media, macros).
  async function office(file,ext,signal) {
    const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer)
    const word = i => view.getUint16(i,true), uint = i => view.getUint32(i,true)
    const decoder = new TextDecoder('utf-8',{fatal:true})
    const parts = new Map()
    let end = bytes.length - 22
    while (end>=Math.max(0,bytes.length-65557) && uint(end)!==0x06054b50) end--
    if (end<0 || uint(end)!==0x06054b50 || word(end+10)>5000) throw Error(damaged)
    let pos = uint(end+16), remaining = 8*1024*1024
    for (let n=0; n<word(end+10); n++) {
      if (uint(pos)!==0x02014b50) throw Error(damaged)
      const name = decoder.decode(bytes.subarray(pos+46,pos+46+word(pos+28)))
      parts.set(name,pos)
      pos += 46+word(pos+28)+word(pos+30)+word(pos+32)
    }
    async function xml(name) {
      signal.throwIfAborted()
      const i = parts.get(name)
      if (i===undefined || word(i+8)&1) throw Error(damaged)
      const offset = uint(i+42), size = uint(i+24), method = word(i+10)
      if (uint(offset)!==0x04034b50 || ![0,8].includes(method)) throw Error(damaged)
      if (size>remaining) throw Error(large)
      remaining -= size
      const start = offset+30+word(offset+26)+word(offset+28)
      const blob = file.slice(start,start+uint(i+20))
      const stream = method===8 ? blob.stream().pipeThrough(new DecompressionStream('deflate-raw')) : blob.stream()
      const data = new Uint8Array(size)
      let count = 0
      for await (const chunk of stream) {
        signal.throwIfAborted()
        if (count+chunk.length>size) throw Error(damaged)
        data.set(chunk,count)
        count += chunk.length
      }
      const body = decoder.decode(data)
      if (count!==size || /<!DOCTYPE|<!ENTITY/i.test(body)) throw Error(damaged)
      const doc = new DOMParser().parseFromString(body,'application/xml')
      if (doc.querySelector('parsererror')) throw Error(damaged)
      return doc
    }
    if (ext==='docx') return paragraphs(await xml('word/document.xml'))
    if (ext==='odt') return tags(await xml('content.xml'),'p').map(p=>p.textContent).join('\n')
    const slides = ext==='pptx'
    const pages = Array.from(parts.keys()).filter(name=>slides ? /^ppt\/slides\/slide\d+\.xml$/.test(name) :
      /^xl\/worksheets\/sheet\d+\.xml$/.test(name)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
    if (!pages.length) throw Error(damaged)
    const strings = !slides && parts.has('xl/sharedStrings.xml') ? tags(await xml('xl/sharedStrings.xml'),'si').map(text) : []
    const out = []
    let chars = 0
    for (const [i,name] of pages.entries()) {
      if (i>=100) throw Error(large)
      const doc = await xml(name)
      out.push((slides?'Слайд ':'Лист ')+(i+1))
      if (slides) out.push(paragraphs(doc))
      else for (const row of tags(doc,'row')) {
        const cells = []
        for (const cell of tags(row,'c')) {
          const type = cell.getAttribute('t'), value = tags(cell,'v')[0]?.textContent || ''
          const content = type==='s' ? strings[Number(value)] || '' : type==='inlineStr' ? text(cell) : value
          chars += content.length
          if (chars>1000000) throw Error(large)
          if (content) cells.push((cell.getAttribute('r') || '')+' '+content)
        }
        if (cells.length) out.push(cells.join(' | '))
      }
    }
    return out.join('\n')
  }
  async function pdf(file,signal) {
    const {doc,load} = await Paper.openPDF(file)
    signal.addEventListener('abort',()=>load.destroy().catch(()=>{}),{once:true})
    try {
      const pages = []
      let chars=0, scanned=0, n=0
      for (;n<doc.numPages && n<100 && chars<500000;n++) {
        signal.throwIfAborted()
        const page = await doc.getPage(n+1)
        const content = await page.getTextContent()
        const value = content.items.map(t=>(t.str||'')+(t.hasEOL?'\n':' ')).join('').trim()
        if (value) {
          pages.push('Страница '+(n+1)+'\n'+value)
          chars += value.length
        } else scanned++
        page.cleanup()
      }
      if (pages.length) return {
        label:'PDF · '+pages.length+' из '+doc.numPages+' стр.',
        body:pages.join('\n\n'),
        warning:scanned || n<doc.numPages ? 'Взяты страницы с текстом. Для разбора скана выберите страницу в PDF-читалке.' : '',
      }
      const page = await doc.getPage(1)
      const base = page.getViewport({scale:1})
      const viewport = page.getViewport({scale:1440/Math.max(base.width,base.height)})
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({canvas,viewport}).promise
      return {label:'Скан · стр. 1 из '+doc.numPages,...Paper.snapshot(canvas),
        warning:doc.numPages>1 ? 'Для другой страницы откройте скан в PDF-читалке и нажмите «К вопросу».' : ''}
    } finally { await load.destroy() }
  }
  async function read(file,signal) {
    const ext = file.name.split('.').at(-1).toLowerCase()
    const label = ext.toUpperCase()
    if (file.type==='application/pdf' || ext==='pdf') return pdf(file,signal)
    if (/^(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/.test(ext) || /^image\/(png|jpeg|webp|gif|bmp|avif|heic|heif)$/.test(file.type)) {
      const image = await createImageBitmap(file).catch(()=>{throw Error('Фото не открылось. Попробуйте JPEG или PNG.')})
      try { return {label:'Фото',...Paper.snapshot(image)} }
      finally { image.close() }
    }
    let body
    if (/^(docx|xlsx|pptx|odt)$/.test(ext)) {
      try { body = await office(file,ext,signal) }
      catch (err) { throw Error(err.message===large?large:damaged) }
    } else if (/^(txt|md|csv|tsv|json|log|sql|py|js|ts|css)$/.test(ext)) {
      const bytes = await file.slice(0,4000000).arrayBuffer()
      try { body = new TextDecoder('utf-8',{fatal:true}).decode(bytes) }
      catch { body = new TextDecoder('windows-1251').decode(bytes) }
      if (body.includes('\0')) throw Error(damaged)
      if (file.size>bytes.byteLength) throw Error(large)
    } else throw Error(unsupported)
    if (!body.trim()) throw Error('В файле нет доступного текста. Для скана прикрепите фото или PDF.')
    if (body.length>1000000) throw Error(large)
    return {label,body:body.trim()}
  }
  return {read,limit}
})()
