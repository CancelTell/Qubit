CREATE TABLE IF NOT EXISTS qubit_state (
  id integer PRIMARY KEY CHECK(id=1),
  revision bigint NOT NULL DEFAULT 1,
  body jsonb NOT NULL
);
