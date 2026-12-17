import { chooseTab } from './navigation.mjs'
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,PORT:'3557',QUBIT_MODE:'test',AI_ENABLED:'false'}})
await once(server.stdout,'data')
const browser=await chromium.launch({channel:'chrome'})
const base='http://127.0.0.1:3557'
try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.setDefaultTimeout(9000)
 const click=a=>page.locator('[data-a="'+a+'"]').first().click()
 const login=async name=>{
   await page.fill('#login [name=login]',name)
   await page.fill('#login [name=password]','Qubit12-'+name)
   await page.click('#login .dark')
   await page.waitForSelector('nav')
   await click('work')
 }
 const checkToolbar=async()=>{
   for (const width of [320,375,391,441,768,1024,1200,1440]) {
     await page.setViewportSize({width,height:740})
     const fits=await page.locator('header').evaluate(header=>{
       const left=header.querySelector('.desk-brand').getBoundingClientRect()
       const right=header.querySelector('.actions').getBoundingClientRect()
       const bar=header.querySelector('nav').getBoundingClientRect()
       return left.left>=0 && right.right<=innerWidth && left.right<=right.left &&
         bar.left>=0 && bar.right<=innerWidth && bar.top>=Math.max(left.bottom,right.bottom) &&
         bar.bottom>=innerHeight-24
     })
     assert.ok(fits,'Панель пользователя при ширине '+width)
   }
   await page.setViewportSize({width:1280,height:720})
 }
 await page.goto(base)
 const title=page.getByRole('heading',{level:1,name:'Qubit',exact:true})
 await title.waitFor()
 assert.match(await page.locator('#login p').innerText(),/стажировок.*первой работы в\sИТ/)
 for(const [width,height] of [[1280,720],[740,360],[320,568]]){
   await page.setViewportSize({width,height})
   await page.evaluate(()=>document.fonts.ready)
   if(width===320){
     await page.route('**/api/login',route=>route.abort(),{times:1})
     await page.fill('#login [name=login]','test.student')
     await page.fill('#login [name=password]','synthetic-password')
     await page.click('#login .dark')
     await page.waitForSelector('#login .err:not(:empty)')
   }
   assert.ok(await page.locator('#login').evaluate(form=>{
     const frame=form.getBoundingClientRect()
     return [...form.querySelectorAll('h1,p,input,button')].every(el=>{
       const box=el.getBoundingClientRect()
       return box.width>0&&box.height>0&&box.top>=frame.top&&box.bottom<=frame.bottom&&
         box.left>=frame.left&&box.right<=frame.right&&el.scrollWidth<=el.clientWidth
     })
   }), 'Заголовок и элементы входа помещаются в куб при ширине '+width)
 }
 await page.setViewportSize({width:1280,height:720})
 await click('register')
 await page.getByRole('heading',{level:1,name:'Регистрация',exact:true}).waitFor()
 await page.fill('#register [name=login]','test.student')
 assert.equal(await page.locator('#register [name=password]').count(),1)
 await page.fill('#register [name=password]','synthetic-password')
 await page.click('#register .dark')
 await page.click('[data-tour=skip]')
 await page.waitForSelector('#ask textarea[placeholder="Спросить Кубит"]')
 assert.equal(await page.locator('[data-a=work],#consentAI').count(),0)
 await checkToolbar()
 assert.equal(await page.locator('header [data-a=portfolio]').count(),1)
 const body=await page.locator('body').innerText()
 assert.doesNotMatch(body,/\bSol\b|администратор|Codex CLI|поиск по каталогу/i)
 await page.fill('#ask textarea','Стажировка SQL')
 await page.press('#ask textarea','Enter')
 await page.waitForSelector('[data-a=retryAI]')
 assert.match(await page.locator('#answer').innerText(),/Кубит временно недоступен/)
 assert.equal(await page.locator('#answer .row,#answer .note').count(),0)
 await chooseTab(page,'practice')
 await page.fill('#goalForm textarea','SQL')
 await page.click('#goalForm [type=submit]')
 await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('Кубит временно недоступен'))
 assert.equal(await page.locator('.block[aria-pressed=true]').count(),0)
 await click('exit')
 await page.fill('#login [name=login]','test.student')
 await page.fill('#login [name=password]','synthetic-password')
 await page.click('#login .dark')
 await page.waitForSelector('#ask textarea[placeholder="Спросить Кубит"]')
 await click('exit')
 await login('partner')
 await checkToolbar()
 const download=page.waitForEvent('download')
 await click('template')
 const header=fs.readFileSync(await (await download).path(),'utf8')
 assert.match(header,/title;start;end;aud;desc;org;inn;kind;no/)
 const {inn,day}=await page.evaluate(()=>({inn:S.companies[10].inn,day:S.day}))
 const csv=Buffer.from(header+['Лаборатория данных',day,day,'Студенты','Разбор задач','Центр',inn,'Интенсив','801'].join(';'))
 const upload=async buffer=>page.setInputFiles('#upload',{name:'plan.csv',mimeType:'text/csv',buffer})
 await upload(csv)
 await click('import')
 await page.waitForSelector('text=На рассмотрении')
 await upload(Buffer.from(csv.toString().replace('Лаборатория данных','Второй практикум')))
 await click('import')
 await page.waitForSelector('#preview:empty',{state:'attached'})
 await page.waitForSelector('text=Второй практикум, На рассмотрении')
 await page.locator('[data-a=exit]').press('Enter')
 await login('moderator')
 await page.locator('button[data-a^="edit:"]').filter({hasText:'Второй практикум'}).first().click()
 await page.locator('dialog [data-a^="reject:"]').click()
 await page.fill('[name=reason]','Уточните даты')
 await page.click('#reject .dark')
 await page.locator('button[data-a^="edit:"]').filter({hasText:'Лаборатория данных'}).first().click()
 await page.click('#edit .dark')
 await page.waitForSelector('dialog',{state:'hidden'})
 const state=await page.evaluate(()=>fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()))
 const lab=state.events.find(e=>e.title==='Лаборатория данных')
 assert.ok(lab)
 assert.ok(state.queue.some(e=>e.reason==='Уточните даты'))
 assert.ok(state.companies.find(c=>c.inn===lab.ids[0]).score>0)
 await click('exit')
 await click('guest')
 await page.waitForSelector('nav')
 await page.context().setOffline(true)
 await chooseTab(page,'events')
 await page.waitForSelector('.qb-calendar')
 await click('home')
 await page.fill('#ask textarea','Стажировка SQL')
 await page.press('#ask textarea','Enter')
 await page.waitForSelector('[data-a=retryAI]')
 assert.equal(await page.locator('#answer .row,#answer .note').count(),0)
 await page.context().setOffline(false)
 await chooseTab(page,'companies')
 await page.waitForSelector('#find')
 assert.deepEqual(errors,[])
 console.log('Регистрация, роли, шаблон, импорт, отклонение, публикация, баллы, offline и возврат сети OK')
}finally{await browser.close();server.kill()}
