export function parse(text) {
  let rows = [],
    row = [],
    cell = '',
    quote = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') {
      if (quote && text[i + 1] === '"') {
        cell += '"'
        i++
      } else quote = !quote
    } else if (!quote && (c === ';' || c === '\n')) {
      row.push(cell.trim())
      cell = ''
      if (c === '\n') {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else cell += c
  }
  if (quote) throw Error('Незакрытые кавычки')
  row.push(cell.trim())
  if (row.some(Boolean)) rows.push(row)
  return rows
}
export function decode(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1251').decode(buffer)
  }
}
export function registry(buffer) {
  let [h, ...rows] = parse(decode(buffer)),
    map = new Map(),
    excluded = [],
    active55 = 0,
    duplicates = 0
  const fields = ['INN', 'Name_Organization', 'Status', 'Date_Decision'].map((k) => h.indexOf(k))
  if (fields.includes(-1)) throw Error('Проверьте заголовок реестра')
  for (const row of rows) {
    if (row.length !== h.length) throw Error('Повреждённая строка реестра')
    const [inn, name, status, date] = fields.map((i) => row[i])
    if (!inn.startsWith('55') || status !== 'Действует') continue
    active55++
    let reason = ''
    if (!name) reason = 'Отсутствует наименование организации'
    else if (!/^\d+$/.test(inn)) reason = 'Недопустимые символы в ИНН'
    else if (inn.length < 10) reason = 'Неполный ИНН (' + inn.length + ' цифр вместо 10)'
    else if (inn.length > 10) reason = 'Некорректная длина ИНН (' + inn.length + ' цифр вместо 10)'
    else if (
      ([2, 4, 10, 3, 5, 9, 4, 6, 8].reduce((s, w, i) => s + w * Number(inn[i]), 0) % 11) % 10 !==
      Number(inn[9])
    )
      reason = 'Неверная контрольная цифра ИНН'
    if (reason) {
      excluded.push({ inn, name, reason })
      continue
    }
    if (map.has(inn)) duplicates++
    map.set(inn, { inn, name, date })
  }
  if (!map.size) throw Error('Нет действующих компаний Омской области')
  return {
    list: [...map.values()].sort((a, b) => a.inn.localeCompare(b.inn)),
    bad: excluded.length,
    total: rows.length,
    active55,
    duplicates,
    excluded,
  }
}
export const iso = (d) => new Date(d).toISOString().slice(0, 10)
export const today = () => iso(Date.now() + 21600000)
export function rank(companies, events, weights, day = today()) {
  const year = new Date(day)
  year.setUTCFullYear(year.getUTCFullYear() - 1)
  const from = iso(+year + 86400000)
  const days = (a, b) => Math.max(0, (Date.parse(b) - Date.parse(a)) / 86400000 + 1)
  const list = companies.map((c) => {
    let v = [0, 0, 0, 0],
      aud = new Set(),
      types = new Set(),
      months = new Set()
    for (const e of events) {
      if (e.status !== 'published' || !e.ids.includes(c.inn) || e.start > day) continue
      const end = e.end > day ? day : e.end
      v[0]++
      v[2] += days(e.start, end)
      if (end >= from) {
        v[1]++
        v[3] += days(e.start < from ? from : e.start, end)
      }
      if (end >= from)
        for (
          let m = new Date((e.start < from ? from : e.start).slice(0, 7) + '-01');
          iso(m) <= end;
          m.setUTCMonth(m.getUTCMonth() + 1)
        )
          months.add(iso(m).slice(0, 7))
      e.aud
        .toLowerCase()
        .split(/[,|;]/)
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((x) => aud.add(x))
      types.add(e.kind.toLowerCase())
    }
    return { ...c, v: [...v, aud.size, types.size, months.size] }
  })
  const maxReal = weights.map((_, i) => Math.max(0, ...list.map((c) => c.v[i])))
  const weightSum = weights.reduce((a, b) => a + b, 0)
  for (const c of list) {
    c.parts = c.v.map((n, i) =>
      maxReal[i] && weightSum ? +((100 * weights[i] * n) / (maxReal[i] * weightSum)).toFixed(4) : 0,
    )
    c.score = +(
      weightSum
        ? (100 * c.v.reduce((s, n, i) => s + (maxReal[i] ? (weights[i] * n) / maxReal[i] : 0), 0)) /
          weightSum
        : 0
    ).toFixed(4)
  }
  return list
    .sort((a, b) => b.score - a.score || b.v[1] - a.v[1] || a.inn.localeCompare(b.inn))
    .map((c, i) => ({ ...c, pos: i + 1 }))
}
