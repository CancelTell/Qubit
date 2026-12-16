import assert from 'node:assert/strict'
import { test } from 'node:test'
import SwaggerParser from '@apidevtools/swagger-parser'
import { Ajv } from 'ajv'
import { createApp } from '../src/app.ts'

test('OpenAPI воспроизводим и соответствует ответам сервера', async (t) => {
  const app = createApp(':memory:')
  const other = createApp(':memory:')
  t.after(async () => {
    await app.close()
    await other.close()
  })
  await Promise.all([app.ready(), other.ready()])
  const spec = JSON.stringify(app.swagger())
  assert.equal(spec, JSON.stringify(other.swagger()))
  await SwaggerParser.validate(JSON.parse(spec))
  const ajv = new Ajv({ strict: false })
  const paths = JSON.parse(spec).paths
  assert.equal(Object.keys(paths).length, 10)
  for (const [url, method, payload] of [
    ['/health', 'GET', undefined],
    ['/api/v1/vacancies', 'GET', undefined],
    ['/api/v1/matches', 'POST', { vacancyId: 'demo-web', examples: [] }],
    ['/api/v1/matches', 'POST', {}],
    ['/api/v1/portfolio', 'GET', undefined],
  ] as const) {
    const result = await app.inject({ url, method, ...(payload ? { payload } : {}) })
    const schema =
      paths[url][method.toLowerCase()].responses[result.statusCode].content['application/json']
        .schema
    const validate = ajv.compile(schema)
    assert.equal(validate(result.json()), true, JSON.stringify(validate.errors))
    assert.equal(validate({ unexpected: 'value' }), false)
  }
})
