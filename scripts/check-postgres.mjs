import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync} from 'node:fs'
// Only use empty, dedicated local test databases.
const {PGHOST,PGUSER,PGPASSWORD,PGPORT}=process.env
assert.equal(PGHOST,'127.0.0.1')
const env={...process.env,QUBIT_MODE:'production',PORT:'3581',PUBLIC_API_URL:'https://test.invalid',
  QUBIT_ADMIN_PASSWORD:crypto.randomUUID(),DATABASE_URL:'postgres://'+PGUSER+':'+encodeURIComponent(PGPASSWORD)+'@127.0.0.1:'+PGPORT+'/qubit_test'}
const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env})
server.stderr.pipe(process.stderr)
try{
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('start')})])
 const r=await new Promise((resolve,reject)=>import('node:http').then(http=>http.get('http://127.0.0.1:3581/ready',{headers:{Host:'test.invalid'}},res=>resolve(res.statusCode)).on('error',reject)))
 assert.equal(r,200)
 const snapshot=join(mkdtempSync(join(tmpdir(),'qubit-backup-')),'state.dump')
 execFileSync('pg_dump',['-Fc','-f',snapshot,'qubit_test'])
 const dest='qubit_restore_'+Date.now()
 execFileSync('createdb',[dest])
 execFileSync('pg_restore',['--exit-on-error','-d',dest,snapshot])
 const read=db=>execFileSync('psql',['-d',db,'-Atc',"select md5(body::text), jsonb_array_length(body->'events'), jsonb_array_length(body->'reg'->'list') from qubit_state"]).toString().trim()
 assert.equal(read(dest),read('qubit_test'))
 assert.match(read(dest),/\|17\|127$/)
 console.log('PostgreSQL OK. Readiness 200, восстановлены 17 событий и 127 организаций, контрольные суммы равны.')
}finally{server.kill()}
