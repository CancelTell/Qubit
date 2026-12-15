import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  localVacancyFixture,
  normalizeVacancy,
  sourcePolicies,
} from '../src/catalog/sources/vacancies.ts'

const raw = localVacancyFixture[0]

test('фикстура покрывает два направления и пять вымышленных компаний', () => {
  const fixtures = localVacancyFixture.map(normalizeVacancy)
  assert.equal(new Set(fixtures.map((v) => v.company)).size, 5)
  assert.deepEqual(new Set(fixtures.map((v) => v.role)), new Set(['database', 'web']))
  assert.equal(new Set(fixtures.map((v) => v.id)).size, fixtures.length)
  for (const vacancy of fixtures) {
    assert.equal(vacancy.sourceKey, 'qubit-fixture')
    assert.equal(vacancy.region, 'Омская область')
    assert.equal(new URL(vacancy.url).hostname, 'example.org')
    assert.equal(vacancy.checkedOn, '2026-12-15')
  }
})

test('требования отделены от пожеланий; неизвестный стаж не равен нулю', () => {
  const vacancy = normalizeVacancy(raw)
  assert.deepEqual(vacancy.required, ['SQL'])
  assert.deepEqual(vacancy.desired, ['Docker'])
  assert.equal(vacancy.experienceMonths, null)
  assert.equal(normalizeVacancy({ ...raw, experienceMonths: 0 }).experienceMonths, 0)
})

test('неизвестный или неподтверждённый источник и некорректные данные отклоняются', () => {
  for (const source of ['hh-api', 'work-russia-api', 'work-russia-export', 'unknown']) {
    assert.throws(() => normalizeVacancy({ ...raw, sourceKey: source }), /Источник/)
  }
  for (const patch of [
    { url: 'https://example.org.evil.invalid/vacancy/1' },
    { url: 'http://example.org/vacancy/1' },
    { url: 'https://guest@example.org/vacancy/1' },
    { checkedOn: '2026-02-30' },
    { externalId: '' },
    { experienceMonths: -1 },
    { required: [' '] },
  ]) {
    assert.throws(() => normalizeVacancy({ ...raw, ...patch }))
  }
  assert.equal(Object.values(sourcePolicies).filter((policy) => policy.enabled).length, 1)
})
