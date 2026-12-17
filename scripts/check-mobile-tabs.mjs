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
  for (const [width, height, isMobile] of [[375,812,false], [390,844,true], [320,640,true], [720,375,true]]) {
    const page = await browser.newPage({viewport:{width,height}, isMobile, hasTouch:true, reducedMotion:'reduce'})
    page.setDefaultTimeout(10000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(() => localStorage.setItem('qubit-visited','1'))
    await page.goto(base)
    await page.locator('[data-a=guest]').tap()
    await page.waitForSelector('header nav')
    await page.evaluate(() => document.fonts.ready)
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.evaluate(() => {
      const nav = document.querySelector('header nav')
      const header = document.querySelector('header')
      const box = el => {
        const {x,y,width,height} = el.getBoundingClientRect()
        return [x,y,width,height]
      }
      const frame = () => [
        ...box(header), ...box(nav), ...box(header.querySelector('.actions')),
        ...Array.from(nav.children, b => b.offsetLeft), scrollX, scrollY,
      ]
      const start = frame()
      window.shifts = []
      const sample = () => {
        const now = frame()
        if (!shifts.length && now.some((value,i) => Math.abs(start[i]-value) > .5)) shifts.push({start,now})
        requestAnimationFrame(sample)
      }
      sample()
    })
    for (const key of ['jobs','portfolio','internships','events','practice','companies','jobs']) {
      const button = page.locator('header nav [data-a="'+key+'"]')
      const rect = await button.boundingBox()
      await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2)
      await page.waitForSelector('html:not(:active-view-transition) header nav [data-a="'+key+'"].dark')
      assert.deepEqual(await page.evaluate(() => shifts),[],width+' '+key)
      assert.equal(await page.locator('#body').evaluate(el=>el.scrollTop),0)
      if (key==='companies') {
        const distance = await page.locator('#body').evaluate(el => {
          el.scrollTop = 500
          return el.scrollTop
        })
        assert.ok(distance > 100, 'Рейтинг прокручивается независимо от панелей')
        await page.waitForTimeout(100)
      }
    }
    if (width === 390) {
      // Start on a tab outside the next visible group. Reloading state must not bring it back into view.
      await page.evaluate(() => localStorage.setItem('qubit-studio/[null,false]', JSON.stringify({
        tabs:[{id:'one',kind:'note',title:'Заметка',books:[]}], split:40,
      })))
      await page.reload()
      await page.locator('[data-a=guest]').tap()
      await page.locator('header nav [data-a=jobs]').tap()
      await page.waitForSelector('html:not(:active-view-transition) nav [data-a=jobs].dark')
      const dock = page.locator('header nav')
      const end = await dock.evaluate(el => {
        el.scrollLeft = el.scrollWidth
        return el.scrollLeft
      })
      assert.ok(end > 0)
      for (const selector of ['[data-a=practice]', '[data-studio]', '[data-a=companies]']) {
        await dock.locator(selector).tap()
        await page.waitForSelector('html:not(:active-view-transition) nav '+selector+'.dark')
        assert.equal(await dock.evaluate(el=>el.scrollLeft),end,'Лента не возвращается к предыдущей вкладке')
      }
      const section = page.locator('#body')
      await section.evaluate(el=>el.scrollTop=500)
      await page.locator('header [data-a=windows]').tap()
      await page.locator('[data-pane-add=portfolio]').tap()
      await page.waitForSelector('html:not(:active-view-transition) .desk-pane[data-section=portfolio]')
      assert.equal(await section.evaluate(el=>el.scrollTop),500)
      await page.locator('.desk-pane[data-section=portfolio] [data-pane-close]').tap()
      await page.waitForSelector('html:not(:active-view-transition) #app > #body')
      assert.equal(await section.evaluate(el=>el.scrollTop),500)
    }
    assert.deepEqual(errors,[])
    console.log(width,'PASS · неподвижные панели и отдельная прокрутка разделов')
    await page.close()
  }
} finally {
  await browser.close()
  server?.kill()
}
