import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { marked } from 'marked'
import { chromium } from 'playwright-core'

const folder = 'docs/module-v'
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const pages = []

function addPages(group, label, content) {
  for (const markdown of content.trim().split(/^---\s*$/m)) {
    const html = marked.parse(markdown).replace(/src="([^"]+\.svg)"/g, (_, name) => {
      const data = readFileSync(join(folder, group, name)).toString('base64')
      return `src="data:image/svg+xml;base64,${data}"`
    })
    pages.push({ group, label, html })
  }
}

addPages('cover', 'Модуль В · Моделирование', read(join(folder, 'cover.md')))
const analogs = read(join(folder, 'analogs/section.md'))
const references = analogs.indexOf('### Первоисточники')
if (references < 0) throw Error('Отсутствуют источники обзора')
addPages('analogs', 'Аналоги', analogs.slice(0, references))
for (const [group, label] of [
  ['architecture', 'Архитектура'],
  ['uml', 'Модель UML-2'],
  ['ux', 'UX/UI · Wireframe'],
  ['database', 'База данных']
]) {
  addPages(group, label, read(join(folder, group, 'section.md')))
}
addPages('summary', 'Сверка и источники', read(join(folder, 'summary.md')) + '\n\n' + analogs.slice(references))
if (pages.length !== 16) throw Error('Сверьте число страниц с содержанием')

const body = pages.map(({ group, label, html }, index) => `
  <section class="${group}" id="p${index + 1}">
    <header><span>${index ? 'Qubit' : 'iТИгры 2026'}</span>${label}</header>
    <article>${html}</article>
    <footer><span>Команда № 12   /   Цифровая трансформация   /   Модуль В</span>
      <b>${index + 1}   /   ${pages.length}</b></footer>
  </section>`).join('')
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
try {
  const page = await browser.newPage({ offline: true })
  await page.emulateMedia({ media: 'print' })
  await page.setContent(`<!doctype html><html lang="ru"><meta charset="utf-8">
    <title>Qubit · Модуль В. Моделирование · Команда № 12</title>
    <style>${read('scripts/module-v.css')}</style><body>${body}</body></html>`)
  const gaps = await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map(img => img.decode()))
    if (document.images.length !== 14 || document.links.length !== 12) {
      throw Error('Проверьте схемы и ссылки')
    }
    const contents = document.querySelectorAll('.cover tbody tr')
    const starts = [...document.querySelectorAll('section')].filter((s, i, all) =>
      i > 0 && s.className !== all[i - 1].className)
    starts.forEach((s, i) => {
      const cell = contents[i].cells[0]
      const link = document.createElement('a')
      link.href = '#' + s.id
      link.textContent = cell.textContent
      cell.replaceChildren(link)
    })
    return [...document.querySelectorAll('section')].map(section => {
      const article = section.querySelector('article')
      if (article.scrollWidth > article.clientWidth + 1) throw Error('Ширина ' + section.id)
      return Math.floor(section.querySelector('footer').getBoundingClientRect().top -
        article.getBoundingClientRect().bottom)
    })
  })
  console.log('Запас до колонтитулов, px', gaps)
  if (Math.min(...gaps) < 6) throw Error('Текст вышел за пределы полосы')
  mkdirSync('dist', { recursive: true })
  await page.pdf({ path: 'dist/12.03.pdf', preferCSSPageSize: true, printBackground: true,
    tagged: true, outline: true })
} finally {
  await browser.close()
}
