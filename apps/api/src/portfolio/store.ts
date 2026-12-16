import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import type { Draft, StoredWork, Work } from '../contracts.ts'

export function openPortfolio(path: string) {
  const db = new DatabaseSync(path)
  db.exec(
    `CREATE TABLE IF NOT EXISTS portfolio (owner TEXT NOT NULL,id TEXT NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(owner,id,kind))`,
  )
  const get = db.prepare('SELECT body FROM portfolio WHERE owner=? AND id=? AND kind=?')
  const put = db.prepare('INSERT OR REPLACE INTO portfolio VALUES(?,?,?,?)')
  const find = <T>(owner: string, id: string, kind: string): T | undefined => {
    const row = get.get(owner, id, kind)
    if (row) return JSON.parse(String(row.body))
  }
  return {
    list(owner: string): StoredWork[] {
      return db
        .prepare("SELECT body FROM portfolio WHERE owner=? AND kind='work' ORDER BY rowid")
        .all(owner)
        .map((r) => JSON.parse(String(r.body)))
    },
    work: (owner: string, id: string) => find<StoredWork>(owner, id, 'work'),
    save(owner: string, value: Work, id?: string) {
      const prior = id ? find<StoredWork>(owner, id, 'work') : undefined
      if (id && !prior) return
      const work = { ...value, id: id ?? randomUUID(), version: (prior?.version ?? 0) + 1 }
      put.run(owner, work.id, 'work', JSON.stringify(work))
      return work
    },
    remove: (owner: string, id: string) =>
      !!db.prepare("DELETE FROM portfolio WHERE owner=? AND id=? AND kind='work'").run(owner, id)
        .changes,
    draft: (owner: string, id: string) => find<Draft>(owner, id, 'draft'),
    snapshot(owner: string, draft: Draft) {
      put.run(owner, draft.id, 'draft', JSON.stringify(draft))
      return draft
    },
    close: () => db.close(),
  }
}
