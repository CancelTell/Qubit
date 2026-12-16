import {samples} from '../apps/module-d/samples.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import tls from 'node:tls'
import {createProvider} from '../apps/module-d/provider.mjs'
import '../apps/module-d/web/bridge.js'
import {today} from '../apps/module-d/logic.mjs'

if(process.env.NODE_EXTRA_CA_CERTS)try{
 const ca=readFileSync(process.env.NODE_EXTRA_CA_CERTS,'utf8')
 tls.setDefaultCACertificates([...tls.rootCertificates,ca])
}catch(e){console.warn('ca',e.message)}

const ai=createProvider()
if(ai.status!=='configured')throw Error('Проверьте .env')
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const key=await crypto.subtle.importKey('jwk',read('.data/bridge/privateKey.json'),{name:'ECDH',namedCurve:'P-256'},false,['deriveKey'])
const events=read('apps/module-d/data/plan.json').filter(e=>e.status==='published')
const jobs=samples
function context(q){
 const r=QubitSearch.turn(q,{}, {day:today(),jobs,events,companies:[]})
 return JSON.stringify({summary:r.text,cards:r.cards.map(c=>{
   const x=(c.type==='event'?events:jobs).find(x=>String(x.id)===c.id)
   if(x)return {title:x.title,start:x.start,end:x.end,skill:x.skill,org:x.org,hours:x.hours,format:x.format}
 })}).slice(0,1400)
}
let count=0,total=0
const seen=new Set()
setInterval(()=>{count=0},60000).unref()
createServer({requestTimeout:10000},async(req,res)=>{
 const send=(status,body)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(body))
 if(req.url!=='/answer'||req.headers.origin!=='https://canceltell.github.io')return send(403)
 res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
 res.setHeader('Access-Control-Allow-Methods','POST')
 res.setHeader('Access-Control-Allow-Headers','Content-Type, X-Pinggy-No-Screen')
 if(req.method==='OPTIONS')return send(204)
 if(req.method!=='POST'||String(req.headers['content-type']).split(';')[0].trim()!=='text/plain')return send(400)
 if(count>=12||total>=300)return send(429)
 try{
   let raw=''
   for await(const chunk of req){
     raw+=chunk
     if(raw.length>6000)return send(413)
   }
   const {peer,cipher}=JSON.parse(raw)
   const session=await QubitBridge.channel(key,peer)
   const {message,time,allowAI}=JSON.parse(await session.open(cipher))
   if(allowAI!==true||!Number.isFinite(time)||Math.abs(time-Date.now())>600000||typeof message!=='string'||!message.trim()||message.length>500)return send(400)
   if(seen.has(cipher)||count>=12||total>=300)return send(429)
   seen.add(cipher)
   count++
   total++
   const controller=new AbortController()
   res.on('close',()=>controller.abort())
   const answer=await ai.answer(message,context(message),AbortSignal.any([controller.signal,AbortSignal.timeout(22000)]))
   send(200,{cipher:await session.seal(answer)})
 }catch(e){console.warn(e.cause?.code||e.message||e.name);send(502)}
}).listen(39147,'127.0.0.1',()=>console.log('Qubit Pages ready'))
