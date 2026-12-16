import { randomInt } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { CatalogRecord } from '../../catalog/import.ts'

type Scope = {
  region: string
  role: CatalogRecord['role']
  from: string
  to: string
}

type Review = {
  id: string
  link: boolean
  current: boolean
  experience: boolean
  skills: boolean
}

function calendarDate(value: string) {
  const stamp = Date.parse(value)
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(stamp) &&
    new Date(stamp).toISOString().slice(0, 10) === value
  )
}

const normalize = (value: string) => value.trim().toLowerCase()

function activeSet(rows: readonly CatalogRecord[], scope: Scope, useRole: boolean) {
  if (!calendarDate(scope.from) || !calendarDate(scope.to) || scope.from > scope.to) {
    throw new Error('Некорректный период')
  }
  const eligible = rows.filter(
    (row) =>
      row.status === 'active' &&
      normalize(row.region) === normalize(scope.region) &&
      (!useRole || row.role === scope.role) &&
      row.checkedOn >= scope.from &&
      row.checkedOn <= scope.to,
  )
  return [...new Map(eligible.map((row) => [row.id, row])).values()]
}

export function skillFrequency(
  rows: readonly CatalogRecord[],
  scope: Scope,
  value: string,
  observedAt = new Date().toISOString(),
) {
  const skill = normalize(value)
  if (!skill) throw new Error('Пустой навык')
  const eligible = activeSet(rows, scope, true)
  const required = eligible.filter((row) =>
    row.required.some((name) => normalize(name) === skill),
  ).length
  const denominator = eligible.length
  return {
    scope,
    skill,
    required,
    denominator,
    share: denominator ? required / denominator : null,
    observedAt,
  }
}

export function createMarketReview(
  rows: readonly CatalogRecord[],
  scope: Scope,
  observedAt = new Date().toISOString(),
) {
  const sample = activeSet(rows, scope, true).map((row) => row.id)
  const size = Math.min(20, sample.length)
  for (let i = 0; i < size; i++) {
    const j = randomInt(i, sample.length)
    const a = sample[i]
    const b = sample[j]
    if (a === undefined || b === undefined) throw new Error('Ошибка размера выборки')
    sample[i] = b
    sample[j] = a
  }
  const fixture = activeSet(rows, scope, false).filter((row) => row.sourceKey === 'qubit-fixture')
  return {
    scope,
    observedAt,
    catalogSize: sample.length,
    sample: sample.slice(0, size),
    k1: {
      demoCompanies: new Set(fixture.map((row) => normalize(row.company))).size,
      demoSources: new Set(fixture.map((row) => row.sourceKey)).size,
      demoRoles: [...new Set(fixture.map((row) => row.role))].sort(),
      pilotResult: null,
    },
  }
}

type Plan = ReturnType<typeof createMarketReview>
type Report = Plan & {
  reviews: Review[]
  k7: { denominator: number; checked: number; correct: number; accuracy: number | null }
}

export function openMarketAudit(file: string) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  try {
    db.exec(
      'CREATE TABLE IF NOT EXISTS market_audits(id INTEGER PRIMARY KEY, payload TEXT NOT NULL CHECK(json_valid(payload)))',
    )
  } catch (error) {
    db.close()
    throw error
  }
  const add = db.prepare('INSERT INTO market_audits(payload) VALUES (?)')
  const list = db.prepare('SELECT payload FROM market_audits ORDER BY id')
  return {
    record(plan: Plan, reviews: readonly Review[]): Report {
      const expected = new Set(plan.sample)
      const seen = new Set<string>()
      for (const review of reviews) {
        if (!expected.has(review.id)) throw new Error('Карточка не входит в выборку')
        if (seen.has(review.id)) throw new Error('Повтор проверки карточки')
        seen.add(review.id)
      }
      const correct = reviews.filter(
        (row) => row.link && row.current && row.experience && row.skills,
      ).length
      const denominator = expected.size
      const checked = seen.size
      const report = {
        ...plan,
        reviews: [...reviews],
        k7: {
          denominator,
          checked,
          correct,
          accuracy: denominator && checked === denominator ? correct / denominator : null,
        },
      }
      add.run(JSON.stringify(report))
      return report
    },
    list(): Report[] {
      return list.all().map((row) => JSON.parse(String(row.payload)))
    },
    close() {
      db.close()
    },
  }
}
