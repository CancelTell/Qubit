import {DatabaseSync} from 'node:sqlite'
// Допускается только выборка столбцов с DISTINCT или GROUP BY.
export function verify(sql){
 if(typeof sql!=='string'||sql.length>250||!/^select\s+(distinct\s+)?(branch|doc_id)(\s*,\s*(branch|doc_id))?\s+from\s+archive(\s+group\s+by\s+(branch|doc_id)(\s*,\s*(branch|doc_id))?)?\s*;?$/i.test(sql.trim()))return false
 const db=new DatabaseSync(':memory:')
 try{
   db.exec('CREATE TABLE archive(branch TEXT,doc_id TEXT)')
   for(const rows of [[],['Омск:07','Омск:07','Тара:07','Тара:09'],['A:1','B:1','A:2','A:1','A:3','B:1']]){
     db.exec('DELETE FROM archive')
     for(const row of rows)db.prepare('INSERT INTO archive VALUES(?,?)').run(...row.split(':'))
     const result=db.prepare(sql).all().map(row=>row.branch+':'+row.doc_id).sort()
     if(JSON.stringify(result)!==JSON.stringify([...new Set(rows)].sort()))return false
   }
   return true
 }finally{db.close()}
}
