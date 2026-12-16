// Из корня репозитория после npm ci: node docs/module-v/database/check.mjs
// Проверяем отдельные ограничения модели. Базу приложения не открываем.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { marked } from 'marked'

const section = new URL('./section.md', import.meta.url)
const links = []
marked.walkTokens(marked.lexer(readFileSync(section, 'utf8')), token => {
  if (!['link', 'image'].includes(token.type)) return
  const path = new URL(token.href, section)
  assert.equal(path.protocol, 'file:')
  assert(existsSync(path), token.href)
  links.push(token.href)
})
console.log('Проверены ссылки:', links.join(', '))

const db = new DatabaseSync(':memory:')
const value = sql => Object.values(db.prepare(sql).get())[0]
db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE vacancy (
    id INTEGER PRIMARY KEY, source_id TEXT NOT NULL, external_id TEXT NOT NULL,
    checked_at TEXT NOT NULL, UNIQUE (source_id, external_id)
  );
  CREATE TABLE vacancy_version (
    id INTEGER PRIMARY KEY, vacancy_id INTEGER NOT NULL REFERENCES vacancy,
    revision INTEGER NOT NULL, body TEXT NOT NULL, UNIQUE (vacancy_id, revision)
  );
  CREATE TABLE requirement (
    version_id INTEGER NOT NULL REFERENCES vacancy_version,
    skill TEXT NOT NULL, priority TEXT NOT NULL, PRIMARY KEY (version_id, skill)
  );
`)
const load = db.prepare(`
  INSERT INTO vacancy (source_id, external_id, checked_at) VALUES ('demo','omsk-db',?)
  ON CONFLICT (source_id, external_id) DO UPDATE SET checked_at = excluded.checked_at
  RETURNING id
`)
function sync(day, body) {
  const { id } = load.get(day)
  const last = db.prepare('SELECT * FROM vacancy_version WHERE vacancy_id=? ORDER BY revision DESC LIMIT 1').get(id)
  if (last?.body !== body) {
    db.prepare('INSERT INTO vacancy_version (vacancy_id,revision,body) VALUES (?,?,?)')
      .run(id, (last?.revision ?? 0) + 1, body)
  }
}
const ad = 'Омск. Стажировка по базам данных. SQL обязателен, Docker будет плюсом.'
sync('2027-03-01', ad)
sync('2027-03-02', ad)
assert.equal(value('SELECT count(*) FROM vacancy'), 1)
assert.equal(value('SELECT checked_at FROM vacancy'), '2027-03-02')
assert.equal(value('SELECT count(*) FROM vacancy_version'), 1)
sync('2027-03-03', ad + ' Гибкий график.')
assert.equal(value('SELECT count(*) FROM vacancy_version'), 2)
console.log('З1. После повтора одна вакансия, изменение графика создало вторую версию.')

// Учебная разметка первой версии. Чтение через проверку владельца или разрешения.
db.exec(`
  INSERT INTO requirement VALUES (1,'SQL','обязательно'),(1,'Docker','желательно');
  CREATE TABLE evidence (id INTEGER PRIMARY KEY, owner_id TEXT NOT NULL);
  CREATE TABLE evidence_version (
    id INTEGER PRIMARY KEY, evidence_id INTEGER NOT NULL REFERENCES evidence,
    revision INTEGER NOT NULL, skill TEXT NOT NULL, contribution TEXT NOT NULL,
    UNIQUE (evidence_id, revision)
  );
  CREATE TABLE permission (version_id INTEGER REFERENCES evidence_version, recipient TEXT, revoked_at TEXT);
  INSERT INTO evidence VALUES (1,'A');
  INSERT INTO evidence_version VALUES (1,1,1,'SQL','Нашёл повторы в электронном архиве');
`)
const visible = db.prepare(`
  SELECT count(*) FROM evidence_version v JOIN evidence e ON e.id=v.evidence_id
  WHERE v.id=? AND (e.owner_id=? OR EXISTS (
    SELECT 1 FROM permission p WHERE p.version_id=v.id AND p.recipient=? AND p.revoked_at IS NULL
  ))
`)
const canRead = (id, actor) => visible.get(id, actor, actor)['count(*)'] === 1
assert(canRead(1, 'A'))
assert(!canRead(1, 'B'))
db.exec("INSERT INTO permission VALUES (1,'B',NULL)")
assert(canRead(1, 'B'))
const matches = db.prepare(`
  SELECT r.skill, r.priority, v.id FROM requirement r
  LEFT JOIN evidence_version v ON v.skill=r.skill AND v.id=1
  WHERE r.version_id=1 ORDER BY r.skill
`).all()
assert.deepEqual(matches.map(row => Object.values(row)), [['Docker','желательно',null], ['SQL','обязательно',1]])
console.log('З2–З3. SQL связан с примером, пожелание Docker остаётся видимым.')

// До отклика можно решить задачу. Два разных номера у одного названия.
db.exec(`
  CREATE TABLE registry (doc_no INTEGER, title TEXT);
  INSERT INTO registry VALUES
    (1,'Акт'), (2,'Акт'), (3,'Опись'), (4,'Устав'), (5,'Смета'), (6,'Заявка'),
    (7,'Счёт'), (8,'Отчёт'), (9,'Письмо'), (10,'Договор'), (1,'Акт'), (8,'Отчёт');
`)
assert.equal(value('SELECT count(*) FROM registry'), 12)
assert.equal(value('SELECT count(DISTINCT title) FROM registry'), 9)
assert.equal(db.prepare('SELECT DISTINCT doc_no FROM registry').all().length, 10)
db.exec(`
  DELETE FROM registry;
  INSERT INTO registry VALUES (45,'Приказ'), (46,'Приказ'), (45,'Приказ'), (50,'Протокол');
`)
assert.equal(value('SELECT count(DISTINCT doc_no) FROM registry'), 3)
console.log('З5. До отклика получены 10 номеров из 12 строк, на новом реестре 3 из 4.')

db.exec(`
  CREATE TABLE draft (id INTEGER PRIMARY KEY, owner_id TEXT, vacancy_version_id INTEGER REFERENCES vacancy_version);
  CREATE TABLE snapshot (id INTEGER PRIMARY KEY, application_id INTEGER REFERENCES draft);
  CREATE TABLE snapshot_item (
    snapshot_id INTEGER REFERENCES snapshot, evidence_version_id INTEGER REFERENCES evidence_version,
    PRIMARY KEY (snapshot_id, evidence_version_id)
  );
  CREATE TABLE event (id INTEGER PRIMARY KEY, application_id INTEGER REFERENCES draft, kind TEXT);
  INSERT INTO draft VALUES (1,'A',1);
  INSERT INTO snapshot VALUES (1,1);
  INSERT INTO snapshot_item VALUES (1,1);
  INSERT INTO event VALUES (1,1,'переход');
`)
assert.equal(value("SELECT count(*) FROM event WHERE kind='отправка'"), 0)
assert.throws(() => db.exec('INSERT INTO snapshot_item VALUES (1,1)'), /UNIQUE/)
assert.throws(() => db.exec('DELETE FROM evidence_version WHERE id=1'), /FOREIGN KEY/)
db.exec(`
  INSERT INTO event VALUES (2,1,'отправка');
  INSERT INTO evidence_version VALUES (2,1,2,'SQL','Добавил проверку одинаковых названий');
`)
assert(!canRead(2, 'B'))
db.exec("UPDATE permission SET revoked_at='2027-03-04'")
assert(!canRead(1, 'B'))
assert.equal(value('SELECT revision FROM snapshot_item i JOIN evidence_version v ON v.id=i.evidence_version_id'), 1)
assert.equal(value("SELECT count(*) FROM event WHERE kind='отказ'"), 0)
console.log('З4. Снимок хранит версию 1. Новая версия закрыта, отзыв доступа действует.')

// Малый набор для проверки знаменателя. Отсутствие анкеты не удаляет участника.
db.exec(`
  CREATE TABLE participant (code TEXT PRIMARY KEY, arm TEXT NOT NULL);
  INSERT INTO participant VALUES ('P1','Qubit'),('P2','Qubit'),('P3','контроль');
  CREATE TABLE outcome (
    id TEXT PRIMARY KEY, code TEXT NOT NULL REFERENCES participant, kind TEXT, day INTEGER
  );
  INSERT INTO outcome VALUES
    ('a','P1','приглашение',5), ('b','P1','приглашение',15),
    ('c','P1','стажировка',55), ('d','P3','приглашение',31);
  INSERT INTO outcome VALUES ('a','P1','приглашение',5) ON CONFLICT (id) DO NOTHING;
`)
assert.equal(value("SELECT count(*) FROM outcome WHERE code='P1' AND kind='приглашение'"), 2)
const totals = db.prepare(`
  SELECT arm, count(DISTINCT p.code) AS enrolled,
    count(DISTINCT CASE WHEN kind='приглашение' AND day BETWEEN 1 AND 30 THEN p.code END) AS invited,
    count(DISTINCT CASE WHEN kind IN ('стажировка','работа') AND day BETWEEN 1 AND 90 THEN p.code END) AS started
  FROM participant p LEFT JOIN outcome o ON p.code=o.code GROUP BY arm ORDER BY arm
`).all()
assert.deepEqual(totals.map(row => Object.values(row)), [['Qubit',2,1,1], ['контроль',1,0,0]])
// Проекция для методиста не раскрывает принадлежность участника к группе.
db.exec(`
  CREATE TABLE attempt (
    id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE REFERENCES participant,
    answer TEXT NOT NULL, explanation TEXT NOT NULL
  );
  INSERT INTO attempt VALUES
    (701,'P1','Три документа','У двух приказов разные номера'),
    (903,'P3','Два документа','Сгруппировал по названию');
  CREATE VIEW for_review AS SELECT id, answer, explanation FROM attempt;
  CREATE TABLE assessment (
    attempt_id INTEGER PRIMARY KEY REFERENCES attempt,
    score INTEGER NOT NULL CHECK (score IN (0,1,2))
  );
  INSERT INTO assessment VALUES (701,2), (903,0);
`)
const review = db.prepare('SELECT * FROM for_review').all()
assert.deepEqual(Object.keys(review[0]), ['id', 'answer', 'explanation'])
assert.equal(review.length, 2)
assert.throws(() => db.exec('UPDATE assessment SET score=3 WHERE attempt_id=701'), /CHECK/)
const results = db.prepare(`
  SELECT arm, count(*) AS enrolled, count(CASE WHEN score=2 THEN 1 END) AS passed,
    count(CASE WHEN a.id IS NULL THEN 1 END) AS missed
  FROM participant p LEFT JOIN attempt a ON p.code=a.code
  LEFT JOIN assessment s ON s.attempt_id=a.id GROUP BY arm ORDER BY arm
`).all()
assert.deepEqual(results.map(row => Object.values(row)), [['Qubit',2,1,1], ['контроль',1,0,0]])
console.log('К8. Группа и код скрыты. Пропуск, ноль баллов и самостоятельное решение различаются.')
assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
db.close()
console.log('З6. Два приглашения одного человека дали одного приглашённого. Без ответа участник остался в группе.')
