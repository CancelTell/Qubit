import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { localVacancyFixture, normalizeVacancy } from './sources/vacancies.ts'

type Status = 'active' | 'closed' | 'unconfirmed'
type InputRow = Parameters<typeof normalizeVacancy>[0] & { status: Status }
type Adapter = () => readonly InputRow[] | Promise<readonly InputRow[]>
export type CatalogRecord = ReturnType<typeof normalizeVacancy> & { status: Status }

type Run = {
  checkedAt: string
  status: 'ok' | 'failed'
  version: number | null
  received: number | null
  unique: number | null
}

export function fixtureAdapter(): readonly InputRow[] {
  return localVacancyFixture.map((vacancy) => ({ ...vacancy, status: 'active' }))
}

export function openImportedCatalog(file: string) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS catalog_snapshots (
        version INTEGER PRIMARY KEY,
        payload TEXT NOT NULL CHECK(json_valid(payload))
      );
      CREATE TABLE IF NOT EXISTS catalog_runs (
        id INTEGER PRIMARY KEY,
        checked_at TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('ok','failed')),
        version INTEGER REFERENCES catalog_snapshots(version),
        received INTEGER,
        unique_count INTEGER
      );
    `)
  } catch (error) {
    db.close()
    throw error
  }

  const latest = db.prepare(
    'SELECT version,payload FROM catalog_snapshots ORDER BY version DESC LIMIT 1',
  )
  const getVersion = db.prepare('SELECT payload FROM catalog_snapshots WHERE version=?')
  const newestRun = db.prepare('SELECT status FROM catalog_runs ORDER BY id DESC LIMIT 1')
  const runs = db.prepare(
    'SELECT checked_at AS checkedAt,status,version,received,unique_count AS "unique" FROM catalog_runs ORDER BY id',
  )
  const save = db.prepare('INSERT INTO catalog_snapshots(payload) VALUES (?)')
  const log = db.prepare(
    'INSERT INTO catalog_runs(checked_at,status,version,received,unique_count) VALUES (?,?,?,?,?)',
  )

  function snapshot(version?: number | null): CatalogRecord[] {
    const row =
      version === undefined ? latest.get() : version === null ? undefined : getVersion.get(version)
    return row ? JSON.parse(String(row.payload)) : []
  }

  function record(run: Run) {
    log.run(run.checkedAt, run.status, run.version, run.received, run.unique)
    return run
  }

  return {
    snapshot,
    active(): CatalogRecord[] {
      return newestRun.get()?.status === 'ok'
        ? snapshot().filter((row) => row.status === 'active')
        : []
    },
    journal(): Run[] {
      return runs.all() as Run[]
    },
    async sync(adapter: Adapter): Promise<Run> {
      let payload: string
      let received: number | null = null
      let unique: number
      try {
        const input = await adapter()
        received = input.length
        const rows = new Map<string, CatalogRecord>()
        for (const raw of input) {
          if (!['active', 'closed', 'unconfirmed'].includes(raw.status))
            throw new Error('Некорректный статус')
          const row = { ...normalizeVacancy(raw), status: raw.status }
          const existing = rows.get(row.id)
          if (existing && JSON.stringify(existing) !== JSON.stringify(row)) {
            throw new Error('Конфликт записей с одинаковым ключом')
          }
          rows.set(row.id, row)
        }
        unique = rows.size
        payload = JSON.stringify(
          [...rows.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
        )
      } catch {
        const previous = latest.get()
        return record({
          checkedAt: new Date().toISOString(),
          status: 'failed',
          version: previous ? Number(previous.version) : null,
          received,
          unique: null,
        })
      }

      db.exec('BEGIN IMMEDIATE')
      try {
        const previous = latest.get()
        const version =
          previous?.payload === payload
            ? Number(previous.version)
            : Number(save.run(payload).lastInsertRowid)
        const run = record({
          checkedAt: new Date().toISOString(),
          status: 'ok',
          version,
          received,
          unique,
        })
        db.exec('COMMIT')
        return run
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close() {
      db.close()
    },
  }
}
