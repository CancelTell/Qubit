import {samples} from '../apps/module-d/samples.mjs'
import fs from 'node:fs'
import {rank,registry,today} from '../apps/module-d/logic.mjs'
import '../apps/module-d/web/search.js'
const base='apps/module-d/',dest='dist/web'
const api=process.env.PUBLIC_API_URL||''
if(api&&(!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(api)||['localhost','127.0.0.1'].includes(new URL(api).hostname)))throw Error('Нужен публичный HTTPS origin')
const native=process.argv.includes('--native')
const bridgeUrl=(process.env.PUBLIC_BRIDGE_URL||'').replace(/\/$/,'')
let bridgeKey=process.env.PUBLIC_BRIDGE_KEY||''
if(process.env.PUBLIC_BRIDGE_KEY_FILE)bridgeKey=fs.readFileSync(process.env.PUBLIC_BRIDGE_KEY_FILE,'utf8')
if(bridgeUrl||bridgeKey){
 if(!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(bridgeUrl)||['localhost','127.0.0.1'].includes(new URL(bridgeUrl).hostname)||!bridgeKey)throw Error('Нужен публичный HTTPS bridge и публичный ключ')
}
const bridge=bridgeUrl?{url:bridgeUrl,key:JSON.parse(bridgeKey)}:null
const day=today(),weights=[15,25,10,15,15,10,10]
const events=JSON.parse(fs.readFileSync(base+'data/plan.json')).filter(x=>x.status==='published')
const companies=rank(registry(fs.readFileSync(base+'data/registry.csv')).list,events,weights,day)
const snapshot={day,weights,events,companies,jobs:process.env.QUBIT_FIXTURES==="1"?samples:[],demo:false,cached:day}
fs.mkdirSync(dest,{recursive:true})
for(const file of fs.readdirSync(base+'web')){
 if(!/^[a-z0-9-]+\.(js|css|html|webp|png)$/.test(file))continue
 fs.copyFileSync(base+'web/'+file,dest+'/'+file)
}
fs.writeFileSync(dest+'/connection.js','globalThis.QubitBuild='+JSON.stringify({api,native,snapshot,...(bridge?{bridge}:{})})+'\n')
console.log('Qubit',native?'native':'web',api||'offline / same origin',events.length,companies.length)
