import { chooseTab, activeTab } from './navigation.mjs'
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'

const live = process.argv.includes('--live')
const server = live ? null : spawn(process.execPath, ['apps/module-d/server.mjs'], {
  env: {...process.env, PORT:'0', QUBIT_MODE:'test', QUBIT_DATA:':memory:', AI_ENABLED:'false'},
})
const base = live ? 'https://dimamoora.ru/q/' : String((await once(server.stdout,'data'))[0]).trim().split(' ').at(-1)
// Include browsers where a classic scrollbar takes up part of the narrow viewport.
const browser = await chromium.launch({channel:'chrome', ignoreDefaultArgs:['--hide-scrollbars']})

try {
  for (const width of [1440, 390, 320, 761, 1024, 1200, 1920]) {
    const page = await browser.newPage({viewport:{width,height:width<500?734:920},isMobile:width<500,hasTouch:true,reducedMotion:'reduce'})
    page.setDefaultTimeout(11000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(() => localStorage.setItem('qubit-visited','1'))
    await page.goto(base)
    await page.click('[data-a=guest]')
    await page.waitForSelector('.hero:visible')
    await page.evaluate(() => document.fonts.ready)
    const fullLabels = async (wrapped=false) => {
      const result = await page.locator('header nav').evaluate(row=>{
        const labels = [...row.querySelectorAll('button:not([hidden]) span')]
        const clipped = labels.filter(label=>{
          const button=label.closest('button')
          const rect=label.getBoundingClientRect()
          const range=document.createRange()
          range.selectNodeContents(label)
          const splitWord=button.dataset.a && !label.textContent.includes(' ') && range.getClientRects().length>1
          return splitWord || !rect.width || !parseFloat(getComputedStyle(label).fontSize) || label.textContent!==button.title ||
            label.scrollWidth>label.clientWidth+1 || label.scrollHeight>label.clientHeight+1 ||
            button.scrollHeight>button.clientHeight+1 || button.scrollWidth>button.clientWidth+1
        }).map(label=>label.textContent)
        return {
          clipped, overflow:row.scrollHeight>row.clientHeight+1,
          wrapped:labels.some(label=>label.offsetHeight>parseFloat(getComputedStyle(label).lineHeight)*1.5),
        }
      })
      assert.deepEqual(result.clipped,[], 'Полные названия вкладок · '+width)
      assert.ok(!result.overflow,'Высота панели · '+width)
      if (wrapped) assert.ok(result.wrapped,'Перенос длинной подписи · '+width)
    }
    await fullLabels()
    const one = async () => assert.equal(await page.locator('qubit-agent:visible,.reply-author img:visible').count(),1)
    await one()
    assert.equal(await page.getByText('Что получит OpenAI?',{exact:true}).count(),0)
    const nav = page.locator('header nav')
    const checkDock = async area => {
      const ok = await nav.evaluate((row,selector)=>{
        const box=row.getBoundingClientRect()
        const first=row.querySelector('button:not([hidden])')
        const end=document.querySelector(selector).getBoundingClientRect().bottom
        return getComputedStyle(row).position==='fixed' && innerHeight-box.bottom<=24 && box.bottom<=innerHeight &&
          Math.abs(box.left+box.right-innerWidth)<=2 && end<=box.top+1 &&
          first.querySelector('svg').getBoundingClientRect().bottom<=first.querySelector('span').getBoundingClientRect().top+1
      },area)
      assert.ok(ok,'Панель по центру внизу, без перекрытия · '+width+' '+area)
    }
    await checkDock('.hero .start-actions')
    const sections = ['jobs','internships','responses','portfolio','practice','events','companies']
    const order = () => nav.locator('button:visible').evaluateAll(tabs=>tabs.map(tab=>tab.dataset.a))
    assert.deepEqual(await order(),sections)
    if (width>760) assert.ok(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Семь вкладок в одной строке · '+width)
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
    for (const key of sections) {
      await chooseTab(page,key)
      await activeTab(page,key)
      await one()
      const valid = await nav.evaluate(el=>{
        const current = el.querySelector('button[aria-current=page] svg')
        const view = el.getBoundingClientRect()
        const tab = current.parentElement.getBoundingClientRect()
        const {height,width} = current.getBoundingClientRect()
        return width===height && width>=30 && tab.left>=view.left-1 && tab.right<=view.right+1 &&
          getComputedStyle(current.parentElement).color===getComputedStyle(el).color &&
          document.documentElement.scrollWidth<=innerWidth
      })
      assert.deepEqual(await order(),sections)
      await checkDock('#body')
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
    await checkDock('.desk')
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
    if (width===1024 || width===1440) {
      // Extra documents still belong to the same strip. They must not move the account controls.
      const withNotes = async count => {
        await page.evaluate(n=>localStorage.setItem('qubit-studio/[null,false]', JSON.stringify({
          tabs:Array.from({length:n},(_,i)=>({id:String(i),kind:'note',title:n>1 && i===0 ? 'Моя библиотека учебных материалов по аналитике' :
            i===1 ? 'Ш'.repeat(48) : 'Заметка '+(i+1),books:[]})),split:40,
        })),count)
        await page.reload()
        await page.click('[data-a=guest]')
        await page.waitForSelector('header nav [data-studio]')
        await page.evaluate(()=>document.fonts.ready)
        assert.equal(await nav.locator('button:visible').count(),7+count)
      }
      await withNotes(1)
      assert.ok(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Семь разделов и заметка · '+width)
      await withNotes(12)
      await fullLabels(true)
      const actions = page.locator('header .actions')
      const before = await actions.boundingBox()
      await nav.hover()
      await page.mouse.wheel(0,320)
      await page.waitForFunction(()=>document.querySelector('header nav').scrollLeft>0)
      assert.deepEqual(await actions.boundingBox(),before)
      await page.click('header [data-sidebar]')
      await page.click('dialog [data-tab-choice="open:11"]')
      await activeTab(page,'open:11')
      await checkDock('#studio')
      assert.ok(await nav.evaluate(el=>el.scrollLeft+el.clientWidth>=el.scrollWidth-1))
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
    assert.deepEqual(errors,[])
    console.log(width,'PASS · один Кубит, новый чат, история, группы, квадратное выделение и два окна')
    await page.close()
  }
} finally {
  await browser.close()
  server?.kill()
}
