import { chooseTab, activeTab } from './navigation.mjs'
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'

const live = process.argv.includes('--live')
const server = live ? null : spawn(process.execPath, ['apps/module-d/server.mjs'], {
  env: {...process.env, PORT:'0', QUBIT_MODE:'test', QUBIT_DATA:':memory:', AI_ENABLED:'false'},
})
const base = live ? 'https://dimamoora.ru/cubit/' : String((await once(server.stdout,'data'))[0]).trim().split(' ').at(-1)
// Include browsers where a classic scrollbar takes up part of the narrow viewport.
const browser = await chromium.launch({channel:'chrome', ignoreDefaultArgs:['--hide-scrollbars']})

try {
  for (const width of [1440, 390, 320, 1024, 1920]) {
    const page = await browser.newPage({viewport:{width,height:width<500?734:920},isMobile:width<500,hasTouch:true,reducedMotion:'reduce'})
    page.setDefaultTimeout(11000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(() => localStorage.setItem('qubit-visited','1'))
    await page.goto(base)
    await page.click('[data-a=guest]')
    await page.waitForSelector('.hero:visible')
    await page.evaluate(() => document.fonts.ready)
    const one = async () => assert.equal(await page.locator('qubit-agent:visible,.reply-author img:visible').count(),1)
    await one()
    assert.equal(await page.getByText('Что получит OpenAI?',{exact:true}).count(),0)
    const nav = page.locator('header nav')
    assert.equal(await nav.locator('button:visible').count(),width>=1200?5:4)
    assert.ok(await page.locator('header [data-sidebar]').isVisible())
    if (width>=1200) assert.ok(await page.locator('.hero h1').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)<=72))
    await page.locator('.companion').click()
    await page.waitForSelector('#ask textarea:focus')
    await page.click('[data-a=chats]')
    await page.click('.chat-rename')
    await page.fill('#renameChat input','Сохранённый диалог')
    await page.press('#renameChat input','Enter')
    await page.waitForSelector('.chat-row')
    await page.click('dialog .dialog-close')
    for (const key of ['jobs','practice','events','companies','responses','portfolio']) {
      await chooseTab(page,key)
      await activeTab(page,key)
      await one()
      const valid = await nav.evaluate(el=>{
        const current = el.querySelector('button[aria-current=page]:not(.side-only) svg')
        const {height,width} = current.getBoundingClientRect()
        return width===height && width>=30 && el.scrollWidth<=el.clientWidth+1 &&
          getComputedStyle(current.parentElement).color===getComputedStyle(el).color &&
          document.documentElement.scrollWidth<=innerWidth
      })
      assert.ok(valid,'Выделение и размер панели · '+width+' '+key)
      if(key==='events')await page.click('[data-a=theme]')
    }
    await page.click('header .logo')
    await page.waitForSelector('#ask textarea:focus')
    await one()
    await page.click('[data-a=chats]')
    await page.getByText('Сохранённый диалог',{exact:true}).waitFor()
    await page.waitForSelector('.chat-open[aria-current=true]:has-text("Новый чат")')
    const blank=await page.locator('.chat-open[aria-current=true]').getAttribute('data-a')
    await page.click('dialog .dialog-close')
    await page.fill('#ask textarea','Черновик')
    await page.click('.companion')
    await page.waitForSelector('#ask textarea:focus')
    await page.click('[data-a=chats]')
    await page.click('.chat-new')
    await page.waitForSelector('#ask textarea:focus')
    assert.equal(await page.inputValue('#ask textarea'),'Черновик')
    await page.click('[data-a=chats]')
    assert.equal(await page.locator('.chat-open').count(),2)
    assert.equal(await page.locator('.chat-open[aria-current=true]').getAttribute('data-a'),blank)
    await page.click('dialog .dialog-close')
    // A second tap can arrive before /state has finished loading the section.
    if (!live) await page.route('**/api/state',async route=>{
      await new Promise(resolve=>setTimeout(resolve,350))
      await route.continue()
    },{times:1})
    await chooseTab(page,'portfolio')
    await page.click('[data-a=windows]')
    await page.waitForSelector('dialog [data-pane-focus=portfolio]')
    await page.click('[data-pane-add=home]')
    await page.waitForSelector('.desk-chat')
    await one()
    await page.click('.desk-pane[data-section=portfolio] [data-pane-expand]')
    await page.waitForSelector('.desk-chat',{state:'hidden'})
    await one()
    await page.click('header .logo')
    await page.waitForSelector('.desk-chat #ask textarea:focus')
    assert.equal(await page.inputValue('.desk-chat #ask textarea'),'Черновик')
    await one()
    await page.locator('.desk-chat [data-pane-close]').click()
    await page.waitForSelector('.desk',{state:'detached'})
    await one()
    assert.deepEqual(errors,[])
    console.log(width,'PASS · один Кубит, новый чат, история, группы, квадратное выделение и два окна')
    await page.close()
  }
} finally {
  await browser.close()
  server?.kill()
}
