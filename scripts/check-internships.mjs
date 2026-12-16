import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'

const dir=mkdtempSync(join(tmpdir(),'qubit-internships-'))
const path=join(dir,'catalog.json')
const job={id:'habr-123',section:'internships',source:'Хабр Карьера',title:'Стажёр Java',org:'Центр',
  region:'Омск',format:'Удалённо',skill:'Java',skills:['SQL','Java'],desc:'Java и SQL',url:'https://career.habr.com/vacancies/123'}
writeFileSync(path,JSON.stringify([job]))
const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,PORT:'0',QUBIT_MODE:'local',
  QUBIT_DATA:':memory:',QUBIT_CATALOG:path,QUBIT_FIXTURES:'0',QUBIT_SYNC_JOBS:'',AI_ENABLED:'false'}})
server.stderr.pipe(process.stderr)
const [line]=await once(server.stdout,'data')
const base=String(line).trim().split(' ').at(-1)
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({reducedMotion:'reduce'})
  const errors=[]
  page.setDefaultTimeout(7500)
  page.on('pageerror',err=>errors.push(err.message))
  const click=name=>page.locator('[data-a="'+name+'"]:visible').first().click()
  await page.goto(base)
  await click('guest')
  await click('internships')
  await page.waitForSelector('[data-a=syncInternships]')
  assert.equal(await page.locator('#body #position,dialog[open]').count(),0)
  assert.equal(await page.evaluate(()=>QubitSettings.matches(S.jobs[0],{skill:'SQL'})),true)
  const api=async b=>page.evaluate(async body=>{
    const r=await fetch('./api/v1/internships',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    return {code:r.status,data:await r.json()}
  },b)
  assert.equal((await api({refresh:false})).data.jobs.length,1)
  assert.equal((await api({refresh:true,url:'https://example.org/'})).code,400)
  for(const width of [1440,1024,840,768,570,430,375,320]){
    await page.setViewportSize({width,height:840})
    const aligned=await page.evaluate(()=>{
      const dom=document.documentElement
      const bar=document.querySelector('.catalog-actions')
      const controls=[...bar.querySelectorAll('button')]
      const boxes=controls.map(el=>el.getBoundingClientRect())
      const refresh=document.querySelector('[data-a=syncInternships]')
      return dom.scrollWidth<=innerWidth+1&&bar.scrollWidth<=bar.clientWidth+1&&
        refresh.offsetWidth===refresh.offsetHeight&&refresh.querySelector('svg')!==null&&
        controls.every((el,i)=>el.scrollWidth<=el.clientWidth+1&&Math.abs(boxes[i].y+boxes[i].height/2-boxes[0].y-boxes[0].height/2)<1)
    })
    if(!aligned){
      await page.screenshot({path:'dist/internship-fail.png'})
      console.log(width,await page.evaluate(()=>[...document.querySelectorAll('.catalog-actions,.catalog-actions button,.catalog-refresh')].map(e=>[e.className,e.scrollWidth,e.clientWidth,e.offsetHeight,e.getBoundingClientRect().y])))
    }
    assert.ok(aligned,'Действия каталога · '+width)
    await click('position:'+job.id)
    const modal=page.locator('dialog[open]:has(#position)')
    assert.equal(await modal.locator('#dialog-title').innerText(),job.title)
    const link=modal.locator('a')
    assert.equal(await link.getAttribute('href'),job.url)
    assert.equal(await link.getAttribute('target'),'_blank')
    assert.ok(await link.evaluate(a=>a.relList.contains('noopener')&&a.querySelector('svg')&&getComputedStyle(a).textDecorationLine==='none'))
    assert.ok(await modal.evaluate(dialog=>{
      const bar=dialog.querySelector('.position-tools')
      const actions=[...bar.querySelectorAll('button')]
      return actions.length===3&&actions.every(el=>el.querySelector('svg')&&el.offsetTop===actions[0].offsetTop&&el.offsetHeight>=44)&&
        [dialog,bar,...actions].every(el=>el.scrollWidth<=el.clientWidth+1)
    }),'Действия в карточке · '+width)
    await page.keyboard.press('Escape')
    await modal.waitFor({state:'hidden'})
    assert.equal(await page.locator('#options .choice:focus').count(),1)
  }
  await click('position:'+job.id)
  await page.locator('#position [data-a^="addWork:"]').click()
  assert.equal(await page.inputValue('#example [name=skill]'),job.skill)
  await click('close')
  await click('manual')
  await page.fill('#manual [name=title]','Стажировка SQL')
  await page.fill('#manual [name=org]','Пример')
  await page.fill('#manual [name=url]','https://example.org/test')
  await page.fill('#manual [name=skill]','SQL')
  await page.fill('#manual [name=desc]','Учебное задание')
  await page.click('#manual button[type=submit]')
  assert.equal(await page.innerText('dialog[open] #dialog-title'),'Стажировка SQL')
  await click('close')
  await page.fill('#jobSearch','Стаж')
  const sync=page.locator('[data-a=syncInternships]')
  let requests=0
  await page.route('**/v1/internships',route=>{
    requests++
    const busy=requests===1
    assert.equal(route.request().postDataJSON().refresh,busy)
    return route.fulfill({json:{jobs:[job,{...job,title:'Стажёр SQL',id:'habr-456'}],
      jobSync:{running:busy,checkedAt:new Date().toISOString(),failed:[],revision:2}}})
  })
  await sync.click()
  await page.waitForSelector('[data-a=syncInternships]:disabled')
  await page.waitForSelector('[data-a=syncInternships]:enabled')
  assert.equal(requests,2)
  assert.equal(await page.inputValue('#jobSearch'),'Стаж')
  assert.equal(await page.locator('#options .choice').count(),3)
  assert.equal(await page.locator('dialog[open]').count(),0)
  await page.locator('#options .choice').filter({hasText:'Стажировка SQL'}).click()
  assert.equal(await page.innerText('dialog[open] #dialog-title'),'Стажировка SQL')
  await click('close')
  await page.route('**/v1/internships',r=>r.abort())
  await sync.click()
  await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('Не удалось'))
  assert.equal(await page.locator('#options .choice').count(),3)
  await click('responses')
  await page.getByRole('heading',{name:'Мои отклики'}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Стажировки · 8 ширин, фильтры, обновление, недоступность, своя запись и отклики проверены')
}finally{
  await browser.close()
  server.kill()
  await once(server,'exit')
  rmSync(dir,{recursive:true,force:true})
}
