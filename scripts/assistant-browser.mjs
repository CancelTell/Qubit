import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,PORT:'3549',QUBIT_MODE:'test',AI_ENABLED:'false'}})
server.stderr.pipe(process.stderr)
await once(server.stdout,'data')
const browser=await chromium.launch({channel:'chrome'})
const base='http://127.0.0.1:3549'
fs.mkdirSync('dist/proof',{recursive:true})
try{
for(const width of [1440,320]){
 const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'})
 const errors=[]
 page.setDefaultTimeout(7500)
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())})
 const click=a=>page.locator('[data-a="'+a+'"]').first().click()
 const snap=async n=>{
   await page.evaluate(()=>Promise.allSettled(document.getAnimations().map(a=>a.finished)))
   await page.screenshot({path:'dist/proof/'+n+'-'+width+'.png',fullPage:true})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),n+' '+width)
 }
 const ask=async q=>{
  const response=page.waitForResponse(r=>r.url().endsWith('/turn'))
  await page.fill('#ask input',q)
  await page.press('#ask input','Enter')
  const r=await response
  assert.equal(r.status(),200)
  return r.json()
 }
 await page.goto(base)
 await page.waitForSelector('#login')
 await snap('entry')
 await click('guest')
 await page.waitForSelector('.flight',{state:'detached'})
 await page.waitForSelector('#ask input')
 const a=await ask('Я студент второго курса в Омске, знаю SQL, могу работать 20 часов в неделю')
 assert.equal(a.mode,'local')
 assert.equal(a.cards[1].id,'remote-sql')
 assert.equal((await ask('Почему второй вариант подходит лучше?')).cards[0].id,a.cards[1].id)
 const b=await ask('Только удалённо')
 assert.equal(b.filters.hours,20)
 assert.deepEqual(b.cards,[a.cards[1]])
 await snap('chat')
 await page.locator('.turn:last-child [data-a="position:remote-sql"]').click()
 await page.waitForSelector('#position h2')
 await snap('jobs')
 await click('home')
 assert.equal(await page.locator('.turn').count(),3)
 await page.fill('#ask input','Открой календарь')
 await page.press('#ask input','Enter')
 await page.waitForSelector('.qb-calendar')
 await snap('calendar')
 for(const tab of ['portfolio','companies','practice']){
   await click(tab)
   await page.waitForSelector('header [aria-current=page][data-a='+tab+']')
   await snap(tab)
 }
 await click('home')
 assert.match((await ask('Покажи мероприятия для школьников в следующем месяце')).text,/\d{4}-\d{2}-01/)
 assert.equal((await ask('Как считается рейтинг?')).actions[0].target,'formula')
 const customize=async()=>{
   await page.fill('#ask input','Включи тёмную тему, увеличь шрифт и поставь практику первой')
   await page.press('#ask input','Enter')
   await page.waitForSelector('#accept')
   assert.equal(await page.locator('nav button').first().getAttribute('data-a'),'practice')
   assert.equal(await page.locator('html').getAttribute('class'),'night')
 }
 await customize()
 await click('close')
 await page.waitForFunction(()=>!document.documentElement.classList.contains('night'))
 await customize()
 await page.click('#accept')
 await snap('theme')
 await page.reload()
 await click('guest')
 await page.waitForSelector('.flight',{state:'detached'})
 assert.equal(await page.locator('nav button').first().getAttribute('data-a'),'practice')
 await page.fill('#ask input','Верни как было')
 await page.press('#ask input','Enter')
 await page.click('#accept')
 await page.waitForFunction(()=>!document.documentElement.classList.contains('night'))
 assert.deepEqual(errors,[])
 console.log('Chrome',width,'OK')
 await page.close()
}
}finally{await browser.close();server.kill()}
