import { chooseTab, activeTab } from './navigation.mjs'
import {fixtureTurns} from './assistant-fixture.mjs'
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,PORT:'3549',QUBIT_MODE:'test',AI_ENABLED:'true',AI_PROVIDER:'codex'}})
server.stderr.pipe(process.stderr)
await once(server.stdout,'data')
const browser=await chromium.launch({channel:'chrome'})
const base='http://127.0.0.1:3549'
fs.mkdirSync('dist/proof',{recursive:true})
try{
for(const width of [1440,320]){
 const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'})
 await fixtureTurns(page)
 const errors=[]
 page.setDefaultTimeout(7500)
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())})
 const click=a=>page.locator('[data-a="'+a+'"]').first().click()
 const snap=async n=>{
   await page.evaluate(()=>Promise.allSettled(document.getAnimations().map(a=>a.finished)))
   const distorted=await page.locator('button svg:visible, a svg:visible, .menu-row svg:visible').evaluateAll(nodes=>
     nodes.filter(svg=>{
       const {width,height}=svg.getBoundingClientRect()
       return Math.abs(width-height)>.5 || svg.getAttribute('stroke')!=='currentColor' ||
         svg.getAttribute('stroke-width')!=='1.75' || svg.getAttribute('stroke-linecap')!=='round' ||
         svg.getAttribute('stroke-linejoin')!=='round' || svg.getAttribute('aria-hidden')!=='true'
     }).map(svg=>svg.parentElement.outerHTML.slice(0,100)))
   assert.deepEqual(distorted,[],n+' · пропорции и стиль иконок')
   await page.screenshot({path:'dist/proof/'+n+'-'+width+'.png',fullPage:true})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),n+' '+width)
 }
 let assistantCalls=0
 page.on('request',req=>{if(req.url().includes('/v1/assistant/'))assistantCalls++})
 const ask=async q=>{
  const before=await page.locator('#answer .turn .note').count()
  await page.fill('#ask textarea',q)
  await page.press('#ask textarea','Enter')
  await page.waitForFunction(n=>document.querySelectorAll('#answer .turn .note').length>n,before)
  return page.locator('#answer .turn').last()
 }
 await page.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
 await page.goto(base)
 await page.waitForSelector('#login')
 await snap('entry')
 await page.getByRole('button',{name:'Войти',exact:true}).locator('svg[aria-hidden=true]').waitFor()
 await click('guest')
 await page.waitForSelector('.flight',{state:'detached'})
 await page.waitForSelector('#ask textarea')
 const input=page.locator('#ask textarea')
 const theme = page.locator('header [data-a=theme]')
 assert.ok(await page.locator('[data-a=settings] svg').evaluate(svg=>{
   const {x,y,width,height}=svg.getBBox()
   return Math.abs(width-height)<.05 && Math.abs(2*x+width-24)<.05 && Math.abs(2*y+height-24)<.05
 }), 'Шестерёнка должна быть симметричной относительно центра')

 assert.ok(await theme.evaluate(el=>el.nextElementSibling.dataset.a==='settings'))
 await click('theme')
 assert.equal(await theme.getAttribute('aria-pressed'),'true')
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),'dark')
 await click('theme')
 assert.equal(await theme.getAttribute('aria-pressed'),'false')
 await input.focus()
 // The input has no inset. A rounded overflow clip cuts the caret at column zero.
 assert.ok(await input.evaluate(el=>{
   const style=getComputedStyle(el)
   return ['borderTopLeftRadius','borderBottomLeftRadius'].every(key=>parseFloat(style[key])<=parseFloat(style.paddingLeft))
 }), 'Курсор в начале строки должен помещаться целиком')
 assert.equal(await page.locator('qubit-agent:visible').count(),1)
 for(const [w,h] of [[320,568],[568,320],[844,390],[1151,710],[1920,1080]]){
   await page.setViewportSize({width:w,height:h})
   assert.ok(await page.evaluate(()=>document.querySelector('#ask').getBoundingClientRect().bottom<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth),'Ввод '+w+'x'+h)
 }
 await page.setViewportSize({width,height:900})
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 assert.equal(await page.locator('.offline,.availability').count(),0)
 assert.equal(await page.locator('#ask').evaluate(el=>getComputedStyle(el).boxShadow),'none')
 assert.equal(await page.locator('#ask button[type=submit] svg, [data-a=settings] svg').count(),2)
 const submit=page.getByRole('button',{name:'Спросить Кубит',exact:true}).and(page.locator('#ask [type=submit]'))
 assert.ok(await submit.evaluate(button=>{
   const svg=button.querySelector('svg'),icon=svg.getBoundingClientRect(),box=button.getBoundingClientRect()
   return svg.getAttribute('fill')==='none' && svg.getAttribute('stroke-linecap')==='round' &&
     Math.abs(icon.left+icon.right-box.left-box.right)<1 && Math.abs(icon.top+icon.bottom-box.top-box.bottom)<1
 }), 'Контурная иконка отправки по центру кнопки')
 assert.equal(await page.locator('header nav button svg:visible, header [data-sidebar] svg:visible').count(),8)
 assert.equal(await page.locator('.start-actions button:visible svg[aria-hidden=true]:visible').count(),width===320?2:3)
 assert.equal(await page.locator('.start-actions').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
 await snap('home-actions')
 const heights=[]
 for(const value of ['а','а\nб','а\nб\nв','а\nб\nв\nг','текст '.repeat(60)]){
   await input.fill(value)
   heights.push(await input.evaluate(el=>el.clientHeight))
 }
 assert.ok(heights.slice(1,4).every((h,i)=>h>heights[i]) && heights[4]===heights[3])
 await input.fill('')
 const a=await ask('Я студент второго курса в Омске, знаю SQL, могу работать 20 часов в неделю')
 assert.equal(await a.locator('[data-a="position:remote-sql"]').count(),1)
 assert.equal(await (await ask('Почему второй вариант подходит лучше?')).locator('.row').count(),1)
 const b=await ask('Только удалённо')
 assert.match(await b.innerText(),/20 ч/)
 assert.equal(await b.locator('.row').count(),1)
 assert.equal(await b.locator('[data-a="position:remote-sql"]').count(),1)
 await snap('chat')
 for(const [w,h] of [[320,568],[568,320],[844,390],[390,844],[768,1024],[1024,600],[1151,710],[1280,720],[1440,900],[1920,1080]]){
   await page.setViewportSize({width:w,height:h})
   assert.ok(await page.evaluate(()=>{
     const ask=document.querySelector('#ask').getBoundingClientRect()
     return document.documentElement.scrollWidth<=innerWidth && ask.bottom<=innerHeight+1 && ask.top>0 &&
       document.querySelector('.hero .companion').getBoundingClientRect().width>0 &&
       document.getElementById('answer').clientHeight>=70
   }),'Видимость чата '+w+'x'+h)
 }
 await page.setViewportSize({width,height:900})
 await page.locator('.turn:last-child [data-a="position:remote-sql"]').click()
 await page.waitForSelector('dialog[open] #position')
 await snap('jobs')
 await page.keyboard.press('Escape')
 await page.waitForSelector('dialog',{state:'hidden'})
 await page.waitForSelector('.hero.chatting')
 assert.equal(await page.locator('.turn').count(),3)
 await page.fill('#ask textarea','Открой календарь')
 await page.press('#ask textarea','Enter')
 await page.waitForSelector('.qb-calendar')
 await snap('calendar')
 for(const tab of ['portfolio','companies','practice']){
   await chooseTab(page,tab)
   await activeTab(page,tab)
   if(tab==='portfolio'){
     assert.ok(await page.locator('.pf-resume .pf-toolbar').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1))
     await page.getByRole('button',{name:'Добавить проект',exact:true}).locator('svg[aria-hidden=true]').waitFor()
     await page.locator('main [data-a=addWork] svg').first().click()
     await page.locator('dialog button[type=submit] svg').waitFor()
     await page.click('dialog .dialog-close')
   }
   await snap(tab)
 }
 await click('home')
 assert.match(await (await ask('Покажи мероприятия для школьников в следующем месяце')).innerText(),/\d{4}-\d{2}-01/)
 assert.equal(await (await ask('Как считается рейтинг?')).locator('[data-a=formula]').count(),1)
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
 assert.equal(assistantCalls,5)
 console.log('Chrome',width,'OK')
 await page.close()
}
// The same interface calls the AI service for guests and signed-in accounts.
for(const role of ['guest','student']){
const width=role==='guest'?375:1440
const page=await browser.newPage({viewport:{width,height:812},reducedMotion:'reduce'})
page.setDefaultTimeout(7500)
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
await page.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
await page.goto(base)
if(role==='guest')await page.click('[data-a=guest]')
else{
 await page.click('[data-a=register]')
 await page.fill('#register [name=login]',role)
 await page.fill('#register [name=password]','StudentPass123')
 await page.click('#register .dark')
}
await page.waitForSelector('#ask textarea[placeholder="Спросить Кубит"]')
assert.equal(await page.locator('#consentAI').count(),0)
assert.equal(await page.evaluate(()=>typeof QubitSearch.find),'undefined')
assert.equal(await page.locator('[data-a=work]').count(),0)
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
await page.screenshot({path:'dist/proof/qubit-'+role+'.png'})
for(const w of [320,375,761,1024,1130,1231,1366,1440,1920]){
  await page.setViewportSize({width:w,height:812})
  // Allow the resize handler to recompute the available space for this role.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  assert.ok(await page.evaluate(()=>{
    const nav=document.querySelector('header nav')
    const actions=document.querySelector('header .actions')
    const buttons=[...actions.children]
    return document.documentElement.scrollWidth<=innerWidth &&
      nav.getBoundingClientRect().left>=0 && nav.getBoundingClientRect().right<=innerWidth+1 &&
      (innerWidth<=760 || nav.scrollWidth<=nav.clientWidth+1) &&
      buttons.every(b=>b.getBoundingClientRect().right<=innerWidth+1 && b.scrollWidth<=b.clientWidth+1) &&
      nav.getBoundingClientRect().top>=actions.getBoundingClientRect().bottom &&
      nav.getBoundingClientRect().bottom>=innerHeight-24
  }),role+' · панель '+w)
}
await page.setViewportSize({width,height:812})
const cube=page.locator('.hero qubit-agent')
await page.fill('#ask textarea','SQL')
await page.waitForSelector('.hero qubit-agent[data-playing=focused]')
let release
const pause=new Promise(r=>{release=r})
const requests=[]
await page.route('**/v1/assistant/turn',async route=>{
 const data=route.request().postDataJSON()
 requests.push(data)
 if(data.message==='События для школьников'){
   await pause
   return route.abort().catch(()=>{})
 }
 if(data.message==='Ошибка'&&requests.filter(item=>item.message==='Ошибка').length===1)
   return route.fulfill({status:503,json:{error:'unavailable'}})
 if(data.message==='Устаревший ответ')return route.fulfill({json:{requestId:data.requestId,mode:'local',text:'Заглушка',cards:[],actions:[]}})
 return route.fulfill({json:{requestId:data.requestId,mode:'ai',text:'<b>SQL</b>',cards:[],actions:[],emotion:'focused',topics:['js','sql']}})
})
const submit=async q=>{
 await page.fill('#ask textarea',q)
 await page.press('#ask textarea','Enter')
}
await submit('События для школьников')
await page.waitForSelector('.thinking')
await page.waitForSelector('.hero qubit-agent[data-playing=thinking]')
assert.equal(await page.locator('#answer .row').count(),0)
const cancel=page.waitForRequest('**/v1/assistant/cancel')
await submit('Как считают рейтинг? Ответь кратко.')
await cancel
release()
await page.waitForSelector('#answer .note')
assert.equal(await page.textContent('#answer .note'),'<b>SQL</b>')
assert.equal(await page.locator('#answer .note b').count(),0)
await submit('Ошибка')
await page.waitForSelector('[data-a=retryAI]')
assert.match(await page.locator('.turn:last-child').innerText(),/Кубит временно недоступен/)
assert.equal(requests.at(-1).recent.length,1)
await page.waitForSelector('.hero qubit-agent[data-playing=unsure]')
assert.equal(await cube.getAttribute('state'),'unsure')
const failed=requests.at(-1)
await page.click('[data-a=retryAI]')
await page.waitForSelector('.turn:last-child .note')
assert.equal(requests.at(-1).message,failed.message)
assert.notEqual(requests.at(-1).requestId,failed.requestId)
await submit('Устаревший ответ')
await page.waitForSelector('[data-a=retryAI]')
assert.doesNotMatch(await page.innerText('#answer'),/Заглушка/)
assert.equal(await page.locator('.turn:last-child .note').count(),0)
await submit('Составь план практики по веб-разработке и данным')
await page.waitForSelector('[data-a="block:1"][aria-pressed=true]')
assert.equal(await page.innerText('[data-a="block:0"] i'),'2')
assert.ok(requests.every(x=>x.allowAI===true))
assert.equal(requests.at(-1).screen,'practice')
assert.equal(requests.at(-1).recent,undefined)
assert.notEqual(requests.at(-1).conversationId,requests[0].conversationId)
assert.deepEqual(errors,[])
assert.equal(await page.locator('#goalForm button[type=submit]').innerText(),'Спросить Кубит')
assert.equal(await page.locator('#goalForm button[type=submit] svg:visible').count(),1)
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
console.log(role,'· Кубит, отмена, ошибка без подмены, контекст и план проверены')
await page.close()
}
}finally{await browser.close();server.kill()}
