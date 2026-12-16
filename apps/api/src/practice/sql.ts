const titles = [
  'Договор',
  'Договор',
  'Договор',
  'Заявка',
  'Акт',
  'Счёт',
  'Приказ',
  'Письмо',
  'Отчёт',
  'Протокол',
  'Описание',
  'Заявка',
]
export const training = [102, 105, 102, 108, 109, 110, 111, 112, 113, 114, 115, 108].map(
  (n, i) => ({ number: `А-${n}`, title: titles[i] as string }),
)
export function uniqueNumbers(rows: typeof training) {
  return [...new Set(rows.map((x) => x.number))]
}
export function recommend(skill: string, feedback?: string) {
  const basis = feedback ? 'feedback' : 'requirement'
  const topic = feedback?.match(/\b(sql|typescript|javascript|python)\b/i)?.[0]
  if (topic) skill = topic.toUpperCase() === 'SQL' ? 'SQL' : topic
  const sql = skill.toLowerCase() === 'sql'
  return {
    basis,
    feedback: feedback ?? null,
    skill,
    task:
      feedback && /дубл|номер|повтор/i.test(feedback) && sql
        ? 'Сравните дедупликацию по названию и номеру. Объясните различие в количестве документов.'
        : sql
          ? 'Найдите повторяющиеся документы по номеру.'
          : `Покажите на примере, как вы применяете ${skill}`,
    rows: sql ? training : [],
    control: sql
      ? {
          id: 'archive-2',
          prompt: 'Оставьте уникальные документы разных филиалов и объясните выбор ключа.',
          rows: ['Омск/07', 'Омск/07', 'Тара/07', 'Тара/09'],
        }
      : {
          id: `transfer-${skill}`,
          prompt:
            'Примените ' +
            skill +
            ' в другом проекте. Объясните выбор метода и приведите граничную проверку.',
          rows: [],
        },
  }
}
