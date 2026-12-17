import { chooseTab } from './navigation.mjs'
import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname.slice('/Qubit/'.length)||'index.html'
  if(req.method!=='GET'||!req.url.startsWith('/Qubit/')||!/^[a-z0-9.-]+$/.test(path))return res.writeHead(404).end()
  const mime={js:'text/javascript',css:'text/css',html:'text/html',png:'image/png',webp:'image/webp'}
  try{
    const body=await readFile('dist/web/'+path)
    res.writeHead(200,{'Content-Type':mime[path.split('.').pop()]||'application/octet-stream'}).end(body)
  }catch{res.writeHead(404).end()}
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',req=>{if(req.method()!=='GET')errors.push(req.url())})
 page.setDefaultTimeout(7500)
 await page.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
 await page.goto('http://127.0.0.1:'+server.address().port+'/Qubit/')
 await page.waitForSelector('#login')
 assert.equal(await page.title(),'Кубит')
 assert.equal(await page.locator('#login input:visible').count(),0)
 const click=a=>page.locator('[data-a="'+a+'"]:visible').first().click()
 await click('guest')
 await page.fill('#ask textarea','События для школьников')
 await page.press('#ask textarea','Enter')
 await page.waitForSelector('[data-a=retryAI]')
 assert.equal(await page.locator('#answer .row,#answer .note').count(),0)
 await chooseTab(page,'events')
 await page.waitForSelector('#results .row')
 assert.equal(await page.locator('#results .row').count(),17)
 await page.evaluate(()=>{
   S.day='2027-09-20'
   events()
 })
 assert.equal(await page.locator('#results .row:visible').count(),17)
 await click('month')
 await page.waitForSelector('[data-a="day:2027-09-20"].active')
 await chooseTab(page,'companies')
 await page.waitForSelector('#ranking .tag')
 assert.equal(await page.locator('#ranking tbody tr').count(),127)
 await page.waitForSelector('#ask textarea',{state:'attached'})
 if(!await page.evaluate(()=>S.jobs.some(j=>!j.example))){
   assert.match(await page.innerText('.sample-note'),/случайно/)
   assert.ok(Number(await page.locator('#ranking strong').first().innerText())>0)
   await click('rating:actual')
   assert.equal(Number(await page.locator('#ranking strong').first().innerText()),0)
   await click('rating:preview')
   await page.locator('#ranking button').first().click()
   await page.locator('dialog [data-a^="event:"]').first().click()
   assert.match(await page.innerText('dialog .sample-note'),/не подтверждено/)
   await page.locator('dialog [data-a^="co:"]').first().click()
   await click('close')
   await click('internships')
   assert.equal(await page.locator('#options .choice').count(),6)
   await page.locator('#options .choice').first().click()
   await page.locator('#position [data-a^="draft:"]').click()
   await page.click('#draft button[type=submit]')
   assert.equal(await page.locator('[data-a^="sent:"]').count(),0)
   assert.match(await page.innerText('.career'),/Учебный черновик/)
 }
 await click('home')
 await page.waitForSelector('#ask textarea')
 if(!await page.evaluate(()=>QubitBuild.native)){
   await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
   await page.context().setOffline(true)
   await page.reload()
   await page.waitForSelector('#login')
 assert.equal(await page.title(),'Кубит')
 }
 assert.deepEqual(errors,[])
 console.log('Гостевой вход, поиск, календарь, рейтинг и возврат проверены')
}finally{await browser.close();server.close()}
