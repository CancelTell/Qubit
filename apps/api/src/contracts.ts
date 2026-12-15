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
