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
  await page.fill('#ask textarea',q)
  await page.press('#ask textarea','Enter')
  const r=await response
  assert.equal(r.status(),200)
  return r.json()
 }
 await page.goto(base)
 await page.waitForSelector('#login')
 await snap('entry')
 await click('guest')
 await page.waitForSelector('.flight',{state:'detached'})
 await page.waitForSelector('#ask textarea')
 const input=page.locator('#ask textarea')
 const theme = page.locator('header [data-a=theme]')
 assert.ok(await theme.evaluate(el=>el.nextElementSibling.dataset.a==='settings'))
 await click('theme')
 assert.equal(await theme.getAttribute('aria-pressed'),'true')
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),'dark')
 await click('theme')
 assert.equal(await theme.getAttribute('aria-pressed'),'false')
 await input.focus()
 await page.waitForFunction(()=>document.querySelectorAll('qubit-agent').length===2)
 for(const [w,h] of [[320,568],[568,320],[844,390],[1151,710],[1920,1080]]){
   await page.setViewportSize({width:w,height:h})
   assert.ok(await page.evaluate(()=>document.querySelector('#ask').getBoundingClientRect().bottom<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth),'Ввод '+w+'x'+h)
 }
 await page.setViewportSize({width,height:900})
 assert.equal(await page.locator('.offline,.availability').count(),0)
 assert.equal(await page.locator('#ask').evaluate(el=>getComputedStyle(el).boxShadow),'none')
 assert.equal(await page.locator('#ask button svg, [data-a=settings] svg').count(),2)
 const heights=[]
 for(const value of ['а','а\nб','а\nб\nв','а\nб\nв\nг','текст '.repeat(60)]){
   await input.fill(value)
   heights.push(await input.evaluate(el=>el.clientHeight))
 }
 assert.ok(heights.slice(1,4).every((h,i)=>h>heights[i]) && heights[4]===heights[3])
 await input.fill('')
 const a=await ask('Я студент второго курса в Омске, знаю SQL, могу работать 20 часов в неделю')
 assert.equal(a.mode,'local')
 assert.equal(a.cards[1].id,'remote-sql')
 assert.equal((await ask('Почему второй вариант подходит лучше?')).cards[0].id,a.cards[1].id)
 const b=await ask('Только удалённо')
 assert.equal(b.filters.hours,20)
 assert.deepEqual(b.cards,[a.cards[1]])
 await snap('chat')
 for(const [w,h] of [[320,568],[568,320],[844,390],[390,844],[768,1024],[1024,600],[1151,710],[1280,720],[1440,900],[1920,1080]]){
   await page.setViewportSize({width:w,height:h})
   assert.ok(await page.evaluate(()=>{
     const ask=document.querySelector('#ask').getBoundingClientRect()
     return document.documentElement.scrollWidth<=innerWidth && ask.bottom<=innerHeight+1 && ask.top>0 &&
       document.getElementById('answer').clientHeight>=70
   }),'Видимость чата '+w+'x'+h)
 }
 await page.setViewportSize({width,height:900})
 await page.locator('.turn:last-child [data-a="position:remote-sql"]').click()
 await page.waitForSelector('#position h2')
 await snap('jobs')
 await click('home')
 assert.equal(await page.locator('.turn').count(),3)
 await page.fill('#ask textarea','Открой календарь')
 await page.press('#ask textarea','Enter')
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
   await page.fill('#ask textarea','Включи тёмную тему, увеличь шрифт и поставь практику первой')
   await page.press('#ask textarea','Enter')
   await page.waitForSelector('#accept')
   assert.equal(await page.locator('nav button').first().getAttribute('data-a'),'practice')
   assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('night')),true)
   assert.equal(await page.locator('html').evaluate(el=>el.style.getPropertyValue('--scale')),'1.1')
 }
 await customize()
 await click('close')
 await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--scale')==='1')
 assert.equal(await theme.getAttribute('aria-pressed'),'false')
 await customize()
 await page.click('#accept')
 await snap('theme')
 await page.reload()
 await click('guest')
 await page.waitForSelector('.flight',{state:'detached'})
 assert.equal(await page.locator('nav button').first().getAttribute('data-a'),'practice')
 assert.equal(await theme.getAttribute('aria-pressed'),'true')
 await page.fill('#ask textarea','Верни как было')
 await page.press('#ask textarea','Enter')
 await page.click('#accept')
 await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--scale')==='1')
 assert.deepEqual(errors,[])
 console.log('Chrome',width,'OK')
 await page.close()
}
}finally{await browser.close();server.kill()}
