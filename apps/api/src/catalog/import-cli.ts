import { fixtureAdapter, openImportedCatalog } from './import.ts'

const store = openImportedCatalog(process.env.QUBIT_CATALOG_DB ?? '.data/catalog.sqlite')
try {
  const run = await store.sync(fixtureAdapter)
  console.log(JSON.stringify(run))
  if (run.status !== 'ok') process.exitCode = 1
} finally {
  store.close()
}
