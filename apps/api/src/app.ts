import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import cookies from '@fastify/cookie'
import sessions from '@fastify/session'
import swagger from '@fastify/swagger'
import { type Static, Type as T, type TSchema } from '@sinclair/typebox'
import Fastify, { type FastifyRequest } from 'fastify'
import { openCatalog } from './catalog/store.ts'
import * as C from './contracts.ts'
import { compare } from './matching/compare.ts'
import { openPortfolio } from './portfolio/store.ts'
import { recommend } from './practice/sql.ts'

declare module 'fastify' {
  interface Session {
    owner?: string
  }
}

const response = (model: TSchema) => ({
  200: model,
  400: C.failure,
  401: C.failure,
  403: C.failure,
  404: C.failure,
  409: C.failure,
  413: C.failure,
  415: C.failure,
  500: C.failure,
})
const failure = (statusCode: number, code: string): never => {
  throw Object.assign(Error(code), { statusCode })
}
const owner = (req: FastifyRequest) => req.session.owner || failure(401, 'SESSION_REQUIRED')
type Params = Static<typeof C.params>
const scoped = { params: C.params, security: [{ session: [] }] }
const privateRoute = { security: scoped.security }

export function createApp(path: string, accounts: Record<string, string> = {}) {
  const app = Fastify({
    bodyLimit: 32768,
    logger: false,
    logController: new Fastify.LogController({ disableRequestLogging: true }),
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false } },
  })
  const store = openCatalog(path)
  const data = openPortfolio(path)
  const users = new Map(
    Object.entries(accounts).map(([id, password]) => {
      const salt = randomBytes(16)
      return [id, { salt, hash: scryptSync(password, salt, 32) }] as const
    }),
  )
  app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: { title: 'Qubit · учебный API', version: '1.0.0' },
      components: { securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'qubit' } } },
    },
  })
  app.register(cookies)
  app.register(sessions, {
    secret: randomBytes(48).toString('hex'),
    cookieName: 'qubit',
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: false, sameSite: 'strict', maxAge: 3600000, path: '/api/v1' },
  })
  app.addHook('onClose', async () => {
    store.close()
    data.close()
  })
  app.setErrorHandler((err, _, reply) => {
    const status = err instanceof Error && 'statusCode' in err ? Number(err.statusCode) : 500
    const codes: Record<number, string> = {
      400: 'INVALID_INPUT',
      401: 'SESSION_REQUIRED',
      403: 'SHARING_DISABLED',
      404: 'NOT_FOUND',
      409: 'CONFIRM_SEND_FIRST',
      413: 'BODY_TOO_LARGE',
      415: 'UNSUPPORTED_MEDIA_TYPE',
    }
    return reply
      .code(codes[status] ? status : 500)
      .send({ code: codes[status] ?? 'INTERNAL_ERROR' })
  })
  app.register(async (api) => {
    api.get(
      '/health',
      { schema: { response: response(T.Object({ status: T.Literal('ok') })) } },
      async () => ({ status: 'ok' }),
    )
    api.get('/api/v1/vacancies', { schema: { response: response(C.catalog) } }, async () => ({
      source: 'demo',
      items: store.list(),
    }))
    api.post<{ Body: C.Input }>(
      '/api/v1/matches',
      { schema: { body: C.input, response: response(C.result) } },
      async (req, reply) => {
        const vacancy = store.get(req.body.vacancyId)
        if (!vacancy) return reply.code(404).send({ code: 'VACANCY_NOT_FOUND' })
        return { source: 'demo', vacancyId: vacancy.id, ...compare(vacancy, req.body.examples) }
      },
    )
    api.post<{ Body: Static<typeof C.login> }>(
      '/api/v1/session',
      { schema: { body: C.login, response: response(C.ok) } },
      async (req) => {
        const u = users.get(req.body.login)
        const candidate = scryptSync(req.body.password, u?.salt ?? Buffer.alloc(16), 32)
        if (!u || !timingSafeEqual(candidate, u.hash)) failure(401, 'INVALID_CREDENTIALS')
        await req.session.regenerate()
        req.session.owner = req.body.login
        return { ok: true }
      },
    )
    api.delete(
      '/api/v1/session',
      { schema: { ...privateRoute, response: response(C.ok) } },
      async (req) => {
        owner(req)
        await req.session.destroy()
        return { ok: true }
      },
    )
    api.get(
      '/api/v1/portfolio',
      { schema: { ...privateRoute, response: response(T.Array(C.stored)) } },
      async (req) => data.list(owner(req)),
    )
    api.post<{ Body: C.Work }>(
      '/api/v1/portfolio',
      { schema: { ...privateRoute, body: C.work, response: response(C.stored) } },
      async (req) => data.save(owner(req), req.body),
    )
    api.get<{ Params: Params }>(
      '/api/v1/portfolio/:id',
      { schema: { ...scoped, response: response(C.stored) } },
      async (req) => data.work(owner(req), req.params.id) ?? failure(404, 'NOT_FOUND'),
    )
    api.put<{ Params: Params; Body: C.Work }>(
      '/api/v1/portfolio/:id',
      { schema: { ...scoped, body: C.work, response: response(C.stored) } },
      async (req) => data.save(owner(req), req.body, req.params.id) ?? failure(404, 'NOT_FOUND'),
    )
    api.delete<{ Params: Params }>(
      '/api/v1/portfolio/:id',
      { schema: { ...scoped, response: response(C.ok) } },
      async (req) => {
        if (!data.remove(owner(req), req.params.id)) failure(404, 'NOT_FOUND')
        return { ok: true }
      },
    )
    api.post<{ Body: Static<typeof C.selection> }>(
      '/api/v1/drafts',
      { schema: { ...privateRoute, body: C.selection, response: response(C.draft) } },
      async (req) => {
        const user = owner(req)
        const v = store.get(req.body.vacancyId) ?? failure(404, 'NOT_FOUND')
        const examples = req.body.selected.map(
          (id) => data.work(user, id) ?? failure(404, 'NOT_FOUND'),
        )
        if (examples.some((e) => !e.share)) failure(403, 'SHARING_DISABLED')
        const body = [
          `Отклик на позицию «${v.title}».`,
          ...examples.map((x) => [x.project, x.contribution, x.check].join('. ')),
        ].join('\n')
        return data.snapshot(user, {
          id: randomUUID(),
          vacancyId: v.id,
          examples,
          body,
          sent: false,
          outcome: 'unknown',
          match: { ...compare(v, examples), source: 'demo', vacancyId: v.id },
          events: [{ kind: 'prepared', at: new Date().toISOString(), training: true }],
        })
      },
    )
    api.get<{ Params: Params }>(
      '/api/v1/drafts/:id',
      { schema: { ...scoped, response: response(C.draft) } },
      async (req) => data.draft(owner(req), req.params.id) ?? failure(404, 'NOT_FOUND'),
    )
    api.post<{ Params: Params; Body: Static<typeof C.event> }>(
      '/api/v1/drafts/:id/events',
      { schema: { ...scoped, body: C.event, response: response(C.draft) } },
      async (req) => {
        const user = owner(req)
        const d = data.draft(user, req.params.id) ?? failure(404, 'NOT_FOUND')
        const { kind } = req.body
        if (kind === 'sent') d.sent = true
        else if (kind !== 'opened') {
          if (!d.sent) failure(409, 'CONFIRM_SEND_FIRST')
          d.outcome = kind
        }
        d.events.push({ kind, at: new Date().toISOString(), training: true })
        return data.snapshot(user, d)
      },
    )
    api.post<{ Body: Static<typeof C.practice> }>(
      '/api/v1/practice',
      { schema: { ...privateRoute, body: C.practice, response: response(C.lesson) } },
      async (req) => {
        owner(req)
        const v = store.get(req.body.vacancyId) ?? failure(404, 'NOT_FOUND')
        return recommend(v.required[0] ?? v.title, req.body.feedback)
      },
    )
  })
  return app
}
