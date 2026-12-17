import assert from 'node:assert/strict'

const origin = 'https://dimamoora.ru'
async function check(path, status, location = null) {
  const response = await fetch(origin + path, {
    redirect: 'manual', signal: AbortSignal.timeout(15000)
  })
  await response.body?.cancel()
  assert.equal(response.status, status, path)
  assert.equal(response.headers.get('location'), location, path)
  return response.headers
}

for (const path of ['/cubit', '/cubit/', '/cubit/demo?from=qr']) {
  await check(path, 404)
}
const worker = await check('/cubit/sw.js', 200)
assert.match(worker.get('content-type'), /javascript/)
await check('/q', 308, origin + '/q/')
for (const path of ['/q/', '/qp']) {
  const headers = await check(path, 200)
  assert.match(headers.get('content-type'), /^text\/html/)
}
await check('/q/ready', 200)
console.log('Проверены старые ссылки, приложение и презентация Кубита.')
