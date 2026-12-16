import { createApp } from './app.ts'

const port = Number(process.env.PORT ?? 3000)
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('PORT должен быть от 1 до 65535')
const app = createApp(
  process.env.QUBIT_DB ?? '.data/demo.sqlite',
  JSON.parse(process.env.QUBIT_PILOT_USERS ?? '{}'),
)
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close())
try {
  const address = await app.listen({ host: '127.0.0.1', port })
  console.log('Qubit demo', address)
} catch (error) {
  await app.close()
  throw error
}
