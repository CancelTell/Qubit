import {withInternships,projection,learningSet} from '../apps/module-d/examples.mjs'
import {samples} from '../apps/module-d/samples.mjs'
import fs from 'node:fs'
import {rank,registry,today} from '../apps/module-d/logic.mjs'
import '../apps/module-d/web/search.js'
const base='apps/module-d/',dest='dist/web'
const api=process.env.PUBLIC_API_URL||''
if(api&&(!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(api)||['localhost','127.0.0.1'].includes(new URL(api).hostname)))throw Error('Нужен публичный HTTPS origin')
const native=process.argv.includes('--native')
const day=today(),weights=[15,25,10,15,15,10,10]
const events=JSON.parse(fs.readFileSync(base+'data/plan.json')).filter(x=>x.status==='published')
const list=registry(fs.readFileSync(base+'data/registry.csv')).list
const companies=rank(list,events,weights,day)
const snapshot={day,learning:learningSet(day),weights,events,companies,jobs:process.env.QUBIT_FIXTURES==="1"?samples:withInternships([]),projection:projection(list,events,weights),demo:false,cached:day}
fs.mkdirSync(dest,{recursive:true})
fs.rmSync(dest+'/bridge.js',{force:true})
for(const file of fs.readdirSync(base+'web')){
 if(!/^[a-z0-9-]+\.(js|css|html|webp|png)$/.test(file))continue
 fs.copyFileSync(base+'web/'+file,dest+'/'+file)
}
for(const [src,file] of [['build/pdf.min.mjs','pdf-view.js'],['build/pdf.worker.min.mjs','pdf-worker.js'],['LICENSE','pdfjs-LICENSE.txt']]){
 fs.copyFileSync('node_modules/pdfjs-dist/'+src,dest+'/'+file)
}
fs.writeFileSync(dest+'/connection.js','globalThis.QubitBuild='+JSON.stringify({api,native,snapshot})+'\n')
console.log('Qubit',native?'native':'web',api||'offline / same origin',events.length,companies.length)
