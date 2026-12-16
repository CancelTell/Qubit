// Запуск из корня репозитория после npm ci: node docs/module-v/analogs/check.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { marked } from 'marked'

const section = readFileSync(new URL('./section.md', import.meta.url), 'utf8')
const tokens = marked.lexer(section)
const tables = tokens.filter(token => token.type === 'table')
assert.equal(tables.length, 1)
const [{ header, rows }] = tables
assert.equal(rows.length, 8)
assert.equal(header.length, 6)

const links = new Set()
marked.walkTokens(tokens, token => {
  if (token.type === 'link') {
    assert.equal(new URL(token.href).protocol, 'https:')
    links.add(token.href)
  }
})
assert.equal(links.size, 12)

const results = header.slice(3).map(({ text: name }, index) => {
  const column = index + 3
  const points = rows.slice(0, 6).map((row, i) => {
    assert.ok(row[0].text.startsWith(`З${i + 1}.`))
    const pair = row[column].text
    assert.match(pair, /^[01?] \/ [01?]$/)
    return pair.split(' / ').filter(value => value === '1').length
  })
  const total = points.reduce((a, b) => a + b, 0)
  const score = (100 * total / 12).toFixed(1).replace('.', ',')
  assert.equal(rows[6][column].text, `**${total}**`)
  assert.equal(rows[7][column].text, `**${score}**`)
  assert.ok(section.includes(`100 × (${points.join(' + ')}) / 12 = **${score}**`))
  return { name, total, score, weighted: total + points[1] + points[4] }
})

const [first, second, third] = results
assert.equal(first.name, 'Факультетус')
assert.ok(first.total > second.total && second.total > third.total)
assert.ok(first.weighted > second.weighted && second.weighted > third.weighted)
assert.ok(section.includes(`${first.weighted}/16, ${second.weighted}/16 и ${third.weighted}/16`))
assert.equal(rows[5][3].text, '1 / 1')
assert.equal(first.total - 1, second.total)
assert.ok(section.includes(`по ${second.total}/12`))
console.table(results)
console.log(`Проверены шесть процессов, два сценария чувствительности и формат ${links.size} ссылок.`)
