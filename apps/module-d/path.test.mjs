import test from 'node:test'
import assert from 'node:assert/strict'
import './web/path.js'

test('Кубит подбирает практические блоки по цели без сети', () => {
  const {recommend} = globalThis.QubitPath
  for (const [goal,expected] of [
    ['Разобраться с базами данных', [0]],
    ['Хочу научиться писать запросы SQL', [0]],
    ['Разработка интерфейсов на JavaScript', [1]],
    ['Хочу тестировать сайты и искать баги', [2]],
    ['Тестирование и SQL', [2,0]],
    ['Хочу научиться искать дубли в таблицах', [0]],
    ['Хочу писать код', [1]],
    ['Хочу стать дизайнером интерьеров', []],
    ['Хочу найти работу', []],
    ['Изучить NoSQL', []],
    ['JS, затем QA и SQL, потом JavaScript', [1,2,0]],
  ]) assert.deepEqual(recommend(goal),expected,goal)
})
