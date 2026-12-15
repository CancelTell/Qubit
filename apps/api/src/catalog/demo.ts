export type Vacancy = {
  id: string
  title: string
  company: string
  region: string
  url: string
  required: string[]
  desired: string[]
}

export const demoVacancies: Vacancy[] = [
  {
    id: 'demo-sql',
    title: 'Стажёр по базам данных',
    company: 'Учебный архив',
    region: 'Омск',
    url: 'https://example.org/demo/sql',
    required: ['SQL'],
    desired: ['Docker'],
  },
  {
    id: 'demo-web',
    title: 'Начинающий веб-разработчик',
    company: 'Учебный портал',
    region: 'Омск',
    url: 'https://example.org/demo/web',
    required: ['TypeScript', 'SQL'],
    desired: [],
  },
  {
    id: 'demo-test',
    title: 'Стажёр по тестированию веб-приложений',
    company: 'Учебная лаборатория',
    region: 'Омск',
    url: 'https://example.org/demo/test',
    required: ['HTTP'],
    desired: ['SQL'],
  },
]
