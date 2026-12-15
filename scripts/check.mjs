import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import { marked } from 'marked'

const files = ['README.md', 'AGENTS.md', 'IT-Vector/Стиль.md',
  ...readdirSync('docs').filter(f => f.endsWith('.md')).map(f => 'docs/' + f)]
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  assert(!text.includes('/Users/'), file + ': путь с личного устройства')
  marked.walkTokens(marked.lexer(text), token => {
    if (!['link', 'image'].includes(token.type) || /^(https?:|#)/.test(token.href)) return
    const path = resolve(dirname(file), decodeURIComponent(token.href.split('#')[0]))
    assert(existsSync(path), file + ': отсутствует ' + token.href)
  })
}
const md = readFileSync('docs/report.md','utf8')
const html = marked.parse(md)
assert.equal(md.split(/^---\s*$/m).length, 4)
assert.equal(html.match(/<li>/g)?.length, 13)
assert.equal(html.match(/<a href="https:/g)?.length, 11)
assert.equal(html.match(/<table>/g)?.length, 3) // Первая таблица становится диаграммой.
assert(!/\[\d+\]/.test(md))
assert(readFileSync('12. Модуль А.pdf').subarray(0,5).toString() === '%PDF-')
console.log('Локальные ссылки и структура отчёта проверены.')
