import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { demoVacancies, type Vacancy } from './demo.ts'

// Только учебный каталог. Приватные данные студента в SQLite не попадают.
export function openCatalog(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  try {
    db.exec(
      'CREATE TABLE IF NOT EXISTS demo_vacancies(id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK(json_valid(payload)))',
    )
    const save = db.prepare('INSERT INTO demo_vacancies VALUES(?, ?)')
    db.exec('BEGIN IMMEDIATE')
    db.exec('DELETE FROM demo_vacancies')
    for (const item of demoVacancies) save.run(item.id, JSON.stringify(item))
    db.exec('COMMIT')
    const all = db.prepare('SELECT payload FROM demo_vacancies ORDER BY id')
    const one = db.prepare('SELECT payload FROM demo_vacancies WHERE id=?')
    return {
      list(): Vacancy[] {
        return all.all().map((row) => JSON.parse(String(row.payload)))
      },
      get(id: string): Vacancy | undefined {
        const row = one.get(id)
        return row ? JSON.parse(String(row.payload)) : undefined
      },
      close() {
        db.close()
      },
    }
  } catch (error) {
    db.close()
    throw error
  }
}
