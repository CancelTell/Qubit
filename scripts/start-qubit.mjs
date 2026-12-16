// Start Node with the CA file already in the environment, before TLS initialization.
import {spawn} from 'node:child_process'
const child = spawn(process.execPath, ['apps/module-d/server.mjs'], {stdio:'inherit'})
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => child.kill(signal))
child.on('exit', code => { process.exitCode = code ?? 0 })
