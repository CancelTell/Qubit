import type { Vacancy } from '../demo.ts'

export const sourcePolicies = Object.freeze({
  'qubit-fixture': Object.freeze({ enabled: true, host: 'example.org' }),
  'hh-api': Object.freeze({ enabled: false }),
  'work-russia-api': Object.freeze({ enabled: false }),
  'work-russia-export': Object.freeze({ enabled: false }),
})

type Role = 'database' | 'web'

type SourceVacancy = Omit<Vacancy, 'id'> & {
  sourceKey: string
  externalId: string
  checkedOn: string
  role: Role
  experienceMonths?: number | null
}

type NormalizedVacancy = Vacancy & {
  sourceKey: 'qubit-fixture'
  externalId: string
  checkedOn: string
  role: Role
  experienceMonths: number | null
}

function nonEmpty(value: string) {
  const cleaned = value.trim()
  if (!cleaned) throw new Error('Пустое поле вакансии')
  return cleaned
}

export function normalizeVacancy(raw: SourceVacancy): NormalizedVacancy {
  if (raw.sourceKey !== 'qubit-fixture') throw new Error('Источник не разрешён')
  const url = new URL(raw.url)
  if (
    url.origin !== `https://${sourcePolicies['qubit-fixture'].host}` ||
    url.username ||
    url.password
  ) {
    throw new Error('Ссылка не относится к источнику')
  }

  const timestamp = Date.parse(raw.checkedOn)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(raw.checkedOn) ||
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString().slice(0, 10) !== raw.checkedOn
  ) {
    throw new Error('Некорректная дата проверки')
  }

  const externalId = nonEmpty(raw.externalId)
  const experienceMonths = raw.experienceMonths ?? null
  if (
    experienceMonths !== null &&
    (!Number.isSafeInteger(experienceMonths) || experienceMonths < 0)
  ) {
    throw new Error('Некорректный стаж')
  }
  return {
    id: `qubit-fixture:${externalId}`,
    sourceKey: 'qubit-fixture',
    externalId,
    title: nonEmpty(raw.title),
    company: nonEmpty(raw.company),
    region: nonEmpty(raw.region),
    role: raw.role,
    url: url.href,
    checkedOn: raw.checkedOn,
    required: [...new Set(raw.required.map(nonEmpty))],
    desired: [...new Set(raw.desired.map(nonEmpty))],
    experienceMonths,
  }
}

function syntheticVacancy(
  externalId: string,
  company: string,
  role: Role,
  required: string[],
  desired: string[],
): SourceVacancy {
  return {
    sourceKey: 'qubit-fixture',
    externalId,
    title: role === 'database' ? 'Стажёр по базам данных' : 'Стажёр веб-разработки',
    company,
    region: 'Омская область',
    role,
    url: `https://example.org/qubit/vacancies/${externalId}`,
    checkedOn: '2026-12-15',
    required,
    desired,
  }
}

export const localVacancyFixture = [
  syntheticVacancy('db-1', 'Демо Архив Ноль', 'database', [' SQL '], ['Docker']),
  syntheticVacancy('db-2', 'Демо Табличный Маяк', 'database', ['SQL'], ['Git']),
  syntheticVacancy('db-3', 'Демо Индекс Плюс', 'database', ['Python'], ['SQL']),
  syntheticVacancy('web-1', 'Демо Сибирский Вектор', 'web', ['TypeScript'], ['Docker']),
  syntheticVacancy('web-2', 'Демо Пять Узлов', 'web', ['HTTP'], ['SQL']),
] as const
