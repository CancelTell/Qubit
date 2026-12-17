import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const live=process.argv.includes('--live')
const server=live?null:spawn(process.execPath,['apps/module-d/server.mjs'],{
  env:{...process.env,PORT:'0',QUBIT_MODE:'test',QUBIT_DATA:':memory:',AI_ENABLED:'false',QUBIT_FIXTURES:'1'}
})
const url=live?'https://dimamoora.ru/cubit/':String((await once(server.stdout,'data'))[0]).trim().split(' ').at(-1)
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [1440,390,320]){
  const page=await browser.newPage({viewport:{width,height:width>500?900:740},hasTouch:width<500,isMobile:width<500,reducedMotion:width===320?'reduce':'no-preference'})
  page.setDefaultTimeout(7500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
  await page.goto(url)
  const see=selector=>page.waitForSelector(selector)
  const click=selector=>page.click(selector)
  const ask=async text=>{
    await page.fill('#ask textarea',text)
    await page.press('#ask textarea','Enter')
  }
  await click('[data-a=guest]')
  await see('.hero')
  assert.equal(await page.locator('header nav').getByText('Ещё',{exact:true}).count(),0)
  await click('[data-sidebar]')
  await see('dialog[open]:not([data-moving]) .side-nav')
  const box=await page.locator('dialog').boundingBox()
  assert.ok(box.x<=20&&box.height>600&&box.width<width,'выдвижное меню')
  assert.equal(await page.locator('[data-tab-choice]').count(),7)
  await page.mouse.click(width-20,350)
  await page.waitForSelector('dialog',{state:'hidden'})
  await click('[data-sidebar]')
  if(width===390){
    await click('.side-nav [data-tab-choice=portfolio]')
    await see('.pf-home')
    await click('[data-sidebar]')
    await click('.side-nav [data-pane-add=home]')
  }else await click('.side-nav [data-pane-add=portfolio]')
  await see('.desk-pane[data-section=portfolio] .pf-home')
  await see('.desk-chat')
  await ask('Открой редактор резюме')
  await see('.cv-editor')
  await ask('Вернись назад')
  await see('.pf-home')
  await ask('Открой календарь мероприятий')
  await see('.qb-calendar .day')
  const currentMonth=await page.textContent('.go h2')
  await ask('Открой следующий месяц')
  await page.waitForFunction(old=>document.querySelector('.go h2')?.textContent!==old,currentMonth)
  await ask('Покажи список мероприятий')
  await see('.qb-calendar .row')
  await ask('Открой фильтры')
  await see('#filter details[open]')
  if(width>760){
    await ask('Открой вакансии в новом окне')
    const child=page.frameLocator('.desk-pane iframe')
    await child.locator('#options .choice').first().waitFor()
    await ask('Открой первую вакансию')
    await child.locator('dialog[open]').waitFor()
    await ask('Назад')
    await child.locator('dialog').waitFor({state:'hidden'})
    await ask('Открой вторую карточку')
    await child.locator('dialog[open]').waitFor()
    await ask('Назад')
    await child.locator('dialog').waitFor({state:'hidden'})
    await ask('Переключись на предыдущее окно')
    await see('.desk-pane.is-current[data-section=events]')
    await ask('Открой резюме рядом')
    await page.frameLocator('[data-section=portfolio] iframe').locator('.cv-editor').waitFor()
    await ask('Открой портфолио рядом')
    await ask('Открой мои проекты')
    await page.frameLocator('[data-section=portfolio] iframe').locator('.pf-home').waitFor()
    assert.equal(await page.locator('.desk-pane').count(),4)
    await click('[data-sidebar]')
    await click('[data-pane-focus=jobs]')
    await see('.is-current[data-section=jobs]')
  }else{
    await ask('Открой вакансии рядом')
    await see('#toast:not(:empty)')
    assert.equal(await page.locator('.desk-pane').count(),2)
  }
  await ask('Перейди к моим откликам')
  await see('.desk-pane[data-section=responses].is-current')
  assert.equal(await page.locator('.desk-chat:visible').count(),1)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(!live){
    await page.route('**/api/v1/assistant/turn',route=>route.fulfill({json:{
      text:'Открываю резюме.',mode:'ai',emotion:'focused',requestId:route.request().postDataJSON().requestId,
      navigation:'resume',cards:[],actions:[],context:{},
    }}))
    await ask('Мне бы попасть туда, где я могу собрать резюме')
    await see('.is-current[data-section=portfolio]')
    if(width<=760)await see('.cv-editor')
  }
  assert.deepEqual(errors,[])
  console.log('OK',width,'Боковое меню, переходы и окна')
  await page.close()
 }
}finally{await browser.close();server?.kill()}
