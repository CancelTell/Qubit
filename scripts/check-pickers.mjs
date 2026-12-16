import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {chromium} from 'playwright-core'

const server = spawn(process.execPath,['apps/module-d/server.mjs'],{
  env:{...process.env,PORT:'3559',QUBIT_MODE:'test',AI_ENABLED:'false',QUBIT_DATA:':memory:'},
})
await once(server.stdout,'data')
const browser = await chromium.launch({channel:'chrome'})
try {
  for (const compat of [false,true]) {
    const page = await browser.newPage({
      viewport:compat ? {width:320,height:568} : {width:1280,height:720},
      reducedMotion:'reduce', hasTouch:compat, isMobile:compat,
    })
    page.setDefaultTimeout(7500)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    if (compat) await page.addInitScript(()=>{
      const supports=CSS.supports.bind(CSS)
      CSS.supports=(...args)=>!args.join(' ').includes('base-select') && supports(...args)
    })
    const activate = el=>compat ? el.tap() : el.click()
    const field = name=>page.getByRole('combobox',{name,exact:true})
    const option = name=>page.getByRole('option',{name,exact:true})
    const click = action=>activate(page.locator('[data-a="'+action+'"]').first())
    await page.goto('http://127.0.0.1:3559/')
    await click('guest')
    await click('internships')
    await activate(field('Формат работы'))
    const active=option('Любой формат')
    await active.waitFor({state:'visible'})
    assert.equal(await active.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 25, 25)')
    await activate(option('Гибрид'))
    assert.equal(await page.inputValue('#format'),'Гибрид')
    assert.ok(await page.locator('#options .choice').count()>0)
    for (const text of await page.locator('#options .choice').allInnerTexts()) assert.match(text,/Гибрид/)
    await click('settings')
    await activate(field('Начальный экран'))
    await page.keyboard.press('End')
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('dialog[open]').isVisible())
    assert.equal(await page.inputValue('select[name=start]'),'0')
    await activate(field('Начальный экран'))
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    assert.equal(await page.inputValue('select[name=start]'),'6')
    await page.locator('#personal .dark').click()
    await page.waitForSelector('#accept')
    await click('close')
    await click('events')
    await activate(page.locator('#filter summary'))
    await activate(field('Рекомендации'))
    await activate(option('Только ТОП-10'))
    await activate(page.locator('#filter button.dark'))
    await page.waitForFunction(()=>document.querySelector('[name=top]').value==='1'&&!document.querySelector('#results .row'))
    await click('reset')
    await page.waitForSelector('#results .row')
    assert.equal(await page.inputValue('select[name=top]'),'')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(errors,[])
    console.log(compat?'Совместимый список, касание':'Оформление select, мышь','— фильтры, клавиатура и диалог OK')
    await page.close()
  }
} finally {
  await browser.close()
  server.kill()
}
