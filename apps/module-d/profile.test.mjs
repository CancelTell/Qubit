import {fileURLToPath} from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
test('Сеансы, чужие работы, подтверждение, конфликт версий, отзыв',async t=>{
 const server=spawn(process.execPath,[fileURLToPath(new URL('server.mjs',import.meta.url))],{env:{...process.env,PORT:'3522',QUBIT_MODE:'test'}})
 t.after(()=>server.kill())
 await once(server.stdout,'data')
 const session=()=>{
  let cookie=''
  return async(path,b={},expected=200)=>{
   const r=await fetch('http://127.0.0.1:3522/api/'+path,{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(b)})
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   assert.equal(r.status,expected,path)
   return r.json()
  }
 }
 const a=session(),b=session()
 await a('login',{login:'partner',password:'Qubit12-partner'})
 await b('login',{login:'moderator',password:'Qubit12-moderator'})
 await b('v1/profile',{owner:'partner'},403)
 const data={version:0,operation:'portfolio',value:[{project:'Магазин',version:1}]}
 const {ticket}=await a('v1/preview',data)
 await b('v1/confirm',{ticket},403)
 await a('v1/confirm',{ticket})
 await a('v1/confirm',{ticket},403)
 assert.equal((await a('v1/profile')).portfolio[0].project,'Магазин')
 assert.equal((await b('v1/profile')).portfolio,undefined)
 await a('v1/preview',data,409)
 await a('logout')
 await a('v1/profile',{},403)
})

test('Профиль сохраняет светлую и тёмную темы, неизвестная тема сбрасывается',async ()=>{
 await import('./web/settings.js')
 const {normalize}=globalThis.QubitSettings
 assert.equal(normalize(null).theme,'light')
 for(const theme of ['light','dark'])assert.equal(normalize({theme}).theme,theme)
 assert.equal(normalize({theme:'other'}).theme,'light')
})
