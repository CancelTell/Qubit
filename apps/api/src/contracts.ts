import { type Static, Type as T } from '@sinclair/typebox'

const strict = { additionalProperties: false }
const text = (maxLength: number) => T.String({ minLength: 1, maxLength, pattern: '\\S' })
export const vacancy = T.Object(
  {
    id: text(80),
    title: text(200),
    company: text(200),
    region: text(100),
    url: T.String(),
    required: T.Array(text(64)),
    desired: T.Array(text(64)),
  },
  strict,
)
export const catalog = T.Object({ source: T.Literal('demo'), items: T.Array(vacancy) }, strict)
export const input = T.Object(
  {
    vacancyId: text(80),
    examples: T.Array(
      T.Object({ skill: text(64), contribution: text(500), check: text(500) }, strict),
      { maxItems: 20 },
    ),
  },
  strict,
)
export type Input = Static<typeof input>
const item = T.Object(
  { skill: text(64), exampleIndex: T.Union([T.Integer({ minimum: 0 }), T.Null()]) },
  strict,
)
export const result = T.Object(
  {
    source: T.Literal('demo'),
    vacancyId: text(80),
    required: T.Array(item),
    desired: T.Array(item),
    next: T.Object(
      {
        action: T.Union([T.Literal('add_example'), T.Literal('review_examples')]),
        skill: T.Union([text(64), T.Null()]),
      },
      strict,
    ),
  },
  strict,
)
export const failure = T.Object({ code: T.String() }, strict)

export const login = T.Object({ login: text(72), password: text(128) }, strict)
export const ok = T.Object({ ok: T.Boolean() }, strict)
export const params = T.Object({ id: text(80) }, strict)
export const work = T.Object(
  {
    project: text(160),
    skill: text(64),
    contribution: text(500),
    check: text(500),
    share: T.Boolean(),
  },
  strict,
)
export const stored = T.Object(
  { ...work.properties, id: text(80), version: T.Integer({ minimum: 1 }) },
  strict,
)
export const selection = T.Object(
  { vacancyId: text(80), selected: T.Array(text(80), { uniqueItems: true, maxItems: 20 }) },
  strict,
)
export const event = T.Object(
  {
    kind: T.Union(
      ['opened', 'sent', 'invited', 'interview', 'rejected', 'job', 'internship'].map((x) =>
        T.Literal(x),
      ),
    ),
  },
  strict,
)
export const draft = T.Object(
  {
    id: text(80),
    vacancyId: text(80),
    sent: T.Boolean(),
    outcome: text(64),
    body: text(20000),
    examples: T.Array(stored),
    match: result,
    events: T.Array(T.Object({ kind: text(20), at: text(40), training: T.Boolean() }, strict)),
  },
  strict,
)
export const practice = T.Object({ vacancyId: text(80), feedback: T.Optional(text(500)) }, strict)
export const lesson = T.Object(
  {
    basis: text(32),
    feedback: T.Union([text(500), T.Null()]),
    skill: text(64),
    task: text(500),
    rows: T.Array(T.Object({ number: text(20), title: text(80) }, strict)),
    control: T.Object({ id: text(100), prompt: text(500), rows: T.Array(text(50)) }, strict),
  },
  strict,
)
export type Work = Static<typeof work>
export type StoredWork = Static<typeof stored>
export type Draft = Static<typeof draft>
