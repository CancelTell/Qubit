// Accounts share the server's SQLite file, but catalogue updates never rewrite them.
export function sqliteUsers(db) {
  db.exec('BEGIN IMMEDIATE')
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        login TEXT PRIMARY KEY NOT NULL,
        role TEXT NOT NULL,
        salt TEXT NOT NULL,
        key TEXT NOT NULL,
        profile TEXT,
        labProfile TEXT
      ) STRICT;
      INSERT INTO users(login, role, salt, key, profile, labProfile)
        SELECT u.value ->> 'login', u.value ->> 'role', u.value ->> 'salt', u.value ->> 'key',
               u.value ->> 'profile', u.value ->> 'labProfile'
        FROM state, json_each(state.body, '$.users') AS u
        WHERE state.id = 1;
      UPDATE state SET body = json_remove(body, '$.users')
        WHERE id = 1 AND json_type(body, '$.users') = 'array';
      COMMIT;
    `)
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  const find = db.prepare('SELECT login, role, salt, key FROM users WHERE login = ?')
  const insert = db.prepare('INSERT INTO users(login, role, salt, key) VALUES (?, ?, ?, ?)')
  const fields = new Map(['profile', 'labProfile'].map(field => [field, {
    read: db.prepare('SELECT ' + field + ' AS body FROM users WHERE login = ?'),
    write: db.prepare('UPDATE users SET ' + field + ' = ? WHERE login = ?'),
  }]))
  return {
    empty: () => !db.prepare('SELECT 1 FROM users LIMIT 1').get(),
    credentials: () => db.prepare('SELECT login, salt, key FROM users').iterate(),
    find: login => find.get(login),
    add({login, role, salt, key}) {
      insert.run(login, role, salt, key)
    },
    profile(login, field) {
      const row = fields.get(field).read.get(login)
      return row?.body ? JSON.parse(row.body) : { version: 0 }
    },
    saveProfile(login, field, profile) {
      fields.get(field).write.run(JSON.stringify(profile), login)
    },
  }
}
