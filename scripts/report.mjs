import { mkdir, readFile } from 'node:fs/promises'
import { marked } from 'marked'
import { chromium } from 'playwright-core'

const text = await readFile('docs/report.md', 'utf8')
const style = await readFile('scripts/report.css', 'utf8')
const pages = text.split(/^---\s*$/m)
const start = pages[0].indexOf('# ')
const header = marked.parse(pages[0].slice(0, start))
pages[0] = pages[0].slice(start)
const body = pages.map((md, index) => `<section>
  ${index ? '' : '<header>' + header + '</header>'}
  <article>${marked.parse(md)}</article>
  <footer><span>IT-Vector · Команда № 12 · Модуль А</span>
  <span>${index + 1} / ${pages.length}</span></footer>
</section>`).join('')
const browser = await chromium.launch({channel: 'chrome'}).catch(() => chromium.launch())
try {
  const page = await browser.newPage({offline: true})
  await page.emulateMedia({media:'print'})
  await page.setContent(`<!doctype html><html lang="ru"><meta charset="utf-8">
    <title>IT-Vector | Модуль А. Анализ предметной области</title>
    <style>${style}</style><body>${body}</body></html>`)
  await page.evaluate(async () => {
    await document.fonts.ready
    const table = document.querySelector('table')
    if (table.rows[0].textContent.trim().split(/\s+/)[0] !== 'Период') throw Error('Проверьте таблицу диаграммы')
    const rows = [...table.tBodies[0].rows].map(row => [...row.cells].map(cell => cell.textContent.trim()))
    const values = rows.map(([, value]) => Number(value.replace(',', '.')))
    const max = Math.max(...values)
    if (!(max > 0) || Math.min(...values) < 0) throw Error('Проверьте числа для диаграммы')
    table.replaceWith(...rows.map(([label, value], i) => {
      const row = document.createElement('div')
      row.className = 'bar'
      row.innerHTML = '<span></span><div><i></i></div><b></b>'
      row.querySelector('span').textContent = label
      row.querySelector('b').textContent = value
      row.querySelector('i').style.width = 100 * values[i] / max + '%'
      return row
    }))
    document.querySelectorAll('section').forEach((section, i) => {
      const top = section.querySelector('footer').getBoundingClientRect().top
      if (section.querySelector('article').getBoundingClientRect().bottom + 8 > top ||
          section.scrollWidth > section.clientWidth) throw Error('Переполнение страницы ' + (i + 1))
    })
  })
  await mkdir('dist', {recursive:true})
  const path = 'dist/12. Модуль А.pdf'
  await page.pdf({path, preferCSSPageSize:true, printBackground:true, tagged:true})
  console.log(path)
} finally {
  await browser.close()
}
