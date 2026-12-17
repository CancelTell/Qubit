import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import './web/settings.js'
import { assistant } from './turn.mjs'
import { createWorker } from './codex-worker.mjs'
import { parseMaterial, wantsMaterial, snapshot } from './materials.mjs'

const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+OVLtuwAAAABJRU5ErkJggg=='
const request = {
  requestId: 'one',
  conversationId: 'studio',
  screen: 'home',
  allowAI: true,
  message: 'Что изображено?',
}
const send = (patch, answer) =>
  assistant('turn', { ...request, ...patch }, 'student', () => assert.fail('Без каталога'), {
    status: 'configured',
    answer,
  })

test('Обычные вопросы не создают вкладки, запрос на инструмент создаёт только материал из списка', async () => {
  for (const q of [
    'Как открыть PDF?',
    'Как создать вкладку?',
    'Не добавляй вкладку',
    'Мне не нужна PDF-читалка',
    'Зачем нужны вкладки?',
    'Расскажи о SQL',
    'Какие есть стажировки?',
  ])
    assert.equal(wantsMaterial(q), false, q)
  for (const q of [
    'Мне нужна pdf читалка',
    'Создай вкладку с задачами',
    'Составь чек-лист',
    'Подготовь карточки для экзамена',
  ])
    assert.ok(wantsMaterial(q), q)
  const tool = { kind: 'pdf', title: 'Книги', body: '' }
  const result = await send({ message: 'Мне нужна PDF-читалка' }, async (data) => {
    assert.equal(data.screen, 'material')
    return JSON.stringify({ ...tool, url: 'invalid' })
  })
  assert.deepEqual(result.tool, tool)
  assert.throws(() => parseMaterial('{"kind":"html","body":"","title":"test"}'))
  assert.throws(() => parseMaterial('{"kind":"cards","body":"не пара","title":"test"}'))
})

test('Один вопрос получает один снимок или текст. В ответе нет исходного вложения', async () => {
  assert.ok(snapshot(png,true))
  const damaged=Buffer.from(png,'base64')
  damaged[44]^=1
  assert.equal(snapshot(damaged.toString('base64')),null)
  const wide = Buffer.from(png, 'base64')
  wide.writeUInt32BE(20000, 16)
  for (const patch of [
    { image: wide.toString('base64') },
    { image: 'file:page' },
    { image: png, excerpt: 'text' },
    { image: png, screen: 'practice' },
    { excerpt: 'x'.repeat(24001) },
    { image: 'a'.repeat(1800001) },
  ])
    await assert.rejects(send(patch, assert.fail), { code: 400 })
  for (const patch of [{ image: png }, { excerpt: 'Абзац '.repeat(4000) }]) {
    const result = await send(
      { ...patch, requestId: patch.image ? 'visual' : 'text' },
      async (data) => {
        assert.equal(data.screen, 'review')
        assert.equal(data.image, patch.image)
        assert.equal(data.excerpt, patch.excerpt)
        return 'Ответ'
      },
    )
    assert.equal(result.text, 'Ответ')
    assert.ok(!result.image && !result.excerpt && !result.tool)
  }
})

test('Длинный документ попадает в разбор без потери последней строки', async (t) => {
  const excerpt = 'Содержание документа.\n'.repeat(980) + 'Последняя строка'
  let seen
  const server = createWorker((prompt, res, done) => {
    seen = prompt
    res.end('ok')
    done()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/answer', {
    method: 'POST',
    body: JSON.stringify({ message: 'Что за документ?', excerpt, screen: 'review' }),
  })
  assert.equal(response.status, 200)
  assert.ok(seen.includes('Последняя строка'))
})

test('Снимок передаётся процессу отдельно от текста запроса', async (t) => {
  let seen
  const server = createWorker((prompt, res, done, image) => {
    seen = { prompt, image }
    res.end('ok')
    done()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/answer', {
    method: 'POST',
    body: JSON.stringify({ message: request.message, image: png, screen: 'review' }),
  })
  assert.equal(response.status, 200)
  assert.match(seen.prompt,/"emotion"/)
  assert.ok(seen.prompt.includes(request.message) && !seen.prompt.includes(png))
  assert.deepEqual(seen.image, Buffer.from(png, 'base64'))
})
