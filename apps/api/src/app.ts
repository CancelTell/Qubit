import Fastify from 'fastify'
import { openCatalog } from './catalog/store.ts'
import { catalog, failure, type Input, input, result } from './contracts.ts'
import { compare } from './matching/compare.ts'

export function createApp(path: string) {
  const app = Fastify({
    bodyLimit: 32768,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false } },
  })
  const store = openCatalog(path)
  app.addHook('onClose', async () => store.close())
  app.setErrorHandler((err, _, reply) => {
    const status = err instanceof Error && 'statusCode' in err ? err.statusCode : 500
    if (status === 413) return reply.code(413).send({ code: 'BODY_TOO_LARGE' })
    if (status === 415) return reply.code(415).send({ code: 'UNSUPPORTED_MEDIA_TYPE' })
    if (status === 400) return reply.code(400).send({ code: 'INVALID_INPUT' })
    return reply.code(500).send({ code: 'INTERNAL_ERROR' })
  })
  app.get('/health', async () => ({ status: 'ok' }))
  app.get('/api/v1/vacancies', { schema: { response: { 200: catalog } } }, async () => ({
    source: 'demo',
    items: store.list(),
  }))
  app.post<{ Body: Input }>(
    '/api/v1/matches',
    { schema: { body: input, response: { 200: result, 400: failure, 404: failure } } },
    async (req, reply) => {
      const vacancy = store.get(req.body.vacancyId)
      if (!vacancy) return reply.code(404).send({ code: 'VACANCY_NOT_FOUND' })
      return { source: 'demo', vacancyId: vacancy.id, ...compare(vacancy, req.body.examples) }
    },
  )
  return app
}
