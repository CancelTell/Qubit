import pg from 'pg'
import {readFileSync} from 'node:fs'
export async function connect(){
 const client=new pg.Client({connectionString:process.env.DATABASE_URL})
 await client.connect()
 // Один процесс владеет состоянием и сессиями. При потере записи останавливаемся.
 if(!(await client.query('SELECT pg_try_advisory_lock(121203) AS ok')).rows[0].ok)throw Error('База занята')
 await client.query(readFileSync(new URL('migrations/001.sql',import.meta.url),'utf8'))
 let current=(await client.query('SELECT body FROM qubit_state WHERE id=1')).rows[0]?.body
 let pending=Promise.resolve()
 function save(state){
   current=structuredClone(state)
   const json=JSON.stringify(state)
   pending=pending.then(()=>client.query('INSERT INTO qubit_state(id,body) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET body=EXCLUDED.body,revision=qubit_state.revision+1',[json]))
     .catch(()=>{console.error('PostgreSQL write failed');process.exit(1)})
 }
 return {get:()=>structuredClone(current),save,flush:()=>pending,ping:()=>client.query('SELECT 1')}
}
