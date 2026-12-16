import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {chromium} from 'playwright-core'

const server = spawn(process.execPath,['apps/module-d/server.mjs'],{
  env:{...process.env,PORT:'3559',QUBIT_MODE:'test',AI_ENABLED:'false',QUBIT_DATA:':memory:'},
})
await once(server.stdout,'data')
const browser = await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']})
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
    if (!compat) {
      const dialog = page.getByRole('dialog')
      const metrics = await dialog.evaluate(el => ({
        buttons: getComputedStyle(el,'::-webkit-scrollbar-button').display,
        track: parseFloat(getComputedStyle(el,'::-webkit-scrollbar').width),
        inset: parseFloat(getComputedStyle(el,'::-webkit-scrollbar-thumb').borderLeftWidth),
        width: el.clientWidth,
      }))
      assert.equal(metrics.buttons,'none')
      const thumb = metrics.track - 2 * metrics.inset
      assert.ok(thumb > 0 && thumb <= 6)
      const box = await dialog.boundingBox()
      await page.mouse.move(box.x + box.width - metrics.track / 2, box.y + 70)
      assert.equal(await dialog.evaluate(el=>el.clientWidth),metrics.width)
      await page.mouse.wheel(0,120)
      await page.waitForFunction(()=>document.querySelector('dialog').scrollTop > 0)
    }
    await activate(field('Начальный экран'))
    await page.keyboard.press('End')
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('dialog[open]').isVisible())
    assert.equal(await page.inputValue('select[name=start]'),'0')
    await activate(field('Начальный экран'))
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    assert.equal(await page.inputValue('select[name=start]'),'6')
    await activate(field('Компактные карточки'))
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await activate(page.locator('#personal .dark'))
    await page.waitForSelector('#accept')
    assert.ok(await page.locator('html.compact').count())
    const dialog = page.getByRole('dialog')
    const box = await dialog.boundingBox()
    const y = Math.floor(box.y + box.height / 2)
    const press = x=>compat ? page.touchscreen.tap(x,y) : page.mouse.click(x,y)
    // The padding and the backdrop both target the dialog element.
    await press(box.x + 8)
    assert.ok(await dialog.isVisible())
    if (!compat) {
      await page.mouse.move(box.x + 8,y)
      await page.mouse.down()
      await page.mouse.move(4,y,{steps:5})
      await page.mouse.up()
      assert.ok(await dialog.isVisible())
    }
    await press(4)
    await dialog.waitFor({state:'hidden'})
    await page.waitForFunction(()=>!document.documentElement.classList.contains('compact'))
    await click('settings')
    assert.equal(await page.inputValue('select[name=start]'),'0')
    const close = dialog.getByRole('button',{name:'Закрыть',exact:true})
    assert.equal(await close.innerText(),'')
    await activate(close)
    await dialog.waitFor({state:'hidden'})
    await click('events')
    const calendar = page.locator('#filter .calendar-open').first()
    await activate(calendar)
    await activate(page.locator('#date-popup [data-step="1"]'))
    const day = page.locator('#date-popup [tabindex="0"]')
    const date = await day.getAttribute('data-value')
    await activate(day)
    assert.equal(await page.inputValue('[name=from]'),date)
    await activate(calendar)
    await activate(page.locator('#date-popup [data-value=""]'))
    assert.equal(await page.inputValue('[name=from]'),'')
    await activate(page.locator('#filter summary'))
    await activate(field('Рекомендации'))
    await activate(option('Только ТОП-10'))
    const eventRows=page.locator('#results .row')
    const expected=await page.locator('#results .row:has(.tag)').count()
    assert.ok(expected>0 && expected<await eventRows.count())
    await activate(page.locator('#filter button.dark'))
    await page.waitForFunction(n=>document.querySelector('[name=top]').value==='1'&&document.querySelectorAll('#results .row').length===n,expected)
    assert.equal(await page.locator('#results .row:not(:has(.tag))').count(),0)
    await click('rating:actual')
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
