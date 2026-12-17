import { chooseTab } from './navigation.mjs'
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { snapshot } from '../apps/module-d/materials.mjs'

const live = process.env.QUBIT_STUDIO_LIVE
const server = live
  ? null
  : spawn(process.execPath, ['apps/module-d/server.mjs'], {
      env: {
        ...process.env,
        PORT: '3565',
        QUBIT_MODE: 'test',
        AI_ENABLED: 'true',
        AI_PROVIDER: 'codex',
      },
    })
if (server) {
  server.stderr.pipe(process.stderr)
  await once(server.stdout, 'data')
}
const browser = await chromium.launch({ channel: 'chrome' })
const base = live || 'http://127.0.0.1:3565/'
try {
  const sheet = await browser.newPage()
  await sheet.setContent(
    '<h1>Qubit PDF</h1><p>First sample page</p><h1 style="break-before:page">Second sample page</h1>',
  )
  const buffer = await sheet.pdf()
  await sheet.close()
  for (const width of live ? [1366] : [1440, 375, 320]) {
    const mobile = width < 800
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 760 : 880 },
      hasTouch: mobile,
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(live ? 55000 : 7500)
    const errors = [],
      turns = []
    page.on('pageerror', (err) => {
      errors.push(err.message)
      console.error(err.message)
    })
    page.on('console', (msg) => {
      if (['warning', 'error'].includes(msg.type())) console.log(msg.text().slice(0, 240))
    })
    page.on('response', (r) => {
      if (r.status() >= 400) console.error(r.status(), r.url())
    })
    if (!live)
      await page.route('**/v1/assistant/turn', async (route) => {
        const body = route.request().postDataJSON()
        turns.push(body)
        const tool = body.message.includes('PDF')
          ? { kind: 'pdf', title: 'Библиотека', body: '' }
          : undefined
        await route.fulfill({
          json: {
            requestId: body.requestId,
            mode: 'ai',
            text: 'Ответ Кубита',
            tool,
            cards: [],
            actions: [],
            context: {},
            emotion: 'happy',
          },
        })
      })
    const click = (key) =>
      page
        .locator('[data-studio="' + key + '"]')
        .first()
        .click()
    const ask = async (q) => {
      const count = await page.locator('#answer .note').count()
      await page.fill('#ask textarea', q)
      await page.press('#ask textarea', 'Enter')
      await page.waitForFunction(
        (count) =>
          document.querySelectorAll('#answer .note').length > count ||
          document.querySelector('[data-a=retryAI]'),
        count,
      )
      assert.equal(
        await page.locator('[data-a=retryAI]').count(),
        0,
        await page.locator('#answer').innerText(),
      )
      console.log(width, await page.locator('#answer .note').last().textContent())
    }
    const snap = async (name) => {
      await page.screenshot({ path: 'dist/studio-' + name + width + '.png' })
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        name,
      )
      if (await page.locator('#studio').count())
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 2),
          name + ' height',
        )
    }
    try {
      await page.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
      await page.goto(base)
      await page.locator('[data-a=guest]').click()
      await page.waitForSelector('.flight', { state: 'detached' })
      assert.equal(await page.locator('#studio').count(), 0)
      await snap('home')
      await ask('Мне нужна PDF-читалка, где я смогу хранить учебные материалы')
      await page.waitForSelector('#studio [data-studio=import]')
      assert.ok(await page.locator('header nav button:nth-last-child(2)').getAttribute('data-studio'))
      await snap('library')
      const pick = page.waitForEvent('filechooser')
      await click('import')
      await (await pick).setFiles({
        name: 'Учебный пример.pdf',
        mimeType: 'application/pdf',
        buffer,
      })
      await page.waitForSelector('.pages canvas')
      await page.click('[data-paper=next]')
      await page.waitForSelector('canvas[aria-label*="2 из 2"]')
      await page.click('[data-paper=rotate]')
      await page.waitForSelector('.pages canvas')
      await snap('reader')
      if (!live) {
        await click('attach')
        await ask('Что на странице?')
        assert.ok(snapshot(turns.at(-1).image))
        assert.ok(!JSON.stringify(turns.at(-1)).includes('Учебный пример.pdf'))
        await page.reload()
        await page.locator('[data-a=guest]').click()
        await page.locator('#answer [data-studio^="open:"]').first().click()
        await page.waitForSelector('canvas[aria-label*="2 из 2"]')
      }
      await click('close')
      await click('tools')
      await snap('tools')
      const choices = page.locator('.tool-choices button')
      assert.equal(await choices.count(), 6)
      assert.ok(await choices.evaluateAll(buttons => buttons.every(button => {
        const box = button.querySelector('svg')?.getBBox()
        return box?.width > 0 && box.height > 0
      })))
      await click('new:draw')
      const board = page.locator('.drawing canvas')
      await page.locator('.paint').nth(1).click()
      const rect = await board.boundingBox()
      assert.ok(rect.width > 215 && rect.height > 145)
      const point = (u, v) =>
        page.mouse.move(rect.x + rect.width * u, rect.y + rect.height * v, { steps: 10 })
      await point(0.5, 0.2)
      await page.mouse.down()
      await point(0.8, 0.8)
      await point(0.2, 0.8)
      await point(0.5, 0.2)
      await page.mouse.up()
      await page.click('[data-paper=undo]')
      await page.click('[data-paper=redo]')
      if (!mobile) {
        const grip = page.locator('#studio-grip')
        await grip.press('ArrowRight')
        assert.equal(await grip.getAttribute('aria-valuenow'), '43')
      }
      await snap('draw')
      if (mobile) {
        await page.setViewportSize({ width: 760, height: width })
        await page.click('[data-paper=rotate]')
        await snap('landscape')
        await page.click('[data-paper=rotate]')
        await page.setViewportSize({ width, height: 760 })
      }
      await click('attach')
      await snap('attached')
      await ask('Какая геометрическая фигура на рисунке и какого она цвета?')
      if (live)
        assert.match(
          await page.locator('#answer .note').last().textContent(),
          /красн.*треуголь|треуголь.*красн/i,
        )
      else assert.ok(snapshot(turns.at(-1).image))
      assert.equal(await page.locator('.studio-attachment').count(), 0)
      await snap('answer')
      if (mobile) await click('paper')
      await page.click('.studio-head [data-studio=arrange]')
      await page.locator('[data-studio^="pin:"]').last().click()
      await page.waitForSelector('header nav button:first-child[data-studio].favorite')
      await snap('settings')
      await page.click('dialog .dialog-close')
      await page.click('header [data-a=theme]')
      await snap('night')
      await click('close')
      await page.locator('#answer .document-button').last().click()
      assert.ok((await page.locator('.notebook textarea').inputValue()).length)
      await page.fill('.notebook textarea', 'Один абзац')
      await click('close')
      await chooseTab(page,await page.locator('header nav [data-studio]').last().getAttribute('data-studio'))
      assert.equal(await page.locator('.notebook textarea').inputValue(), 'Один абзац')
      await click('close')
      if (!live) {
        await page.fill('#ask textarea', 'Открой вкладку Библиотека')
        await page.press('#ask textarea', 'Enter')
        await page.waitForSelector('canvas[aria-label*="2 из 2"]')
        await click('close')
        for (const [kind, text] of [
          ['tasks', 'Прочитать материал'],
          ['cards', 'Вопрос|Ответ'],
        ]) {
          await click('tools')
          await click('new:' + kind)
          await page.fill('.notebook textarea', text)
          await page.click('[data-paper=done]')
          assert.ok(
            await page
              .locator('[data-paper=edit]')
              .evaluate(
                (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
              ),
            'Подпись кнопки изменения должна помещаться целиком',
          )
          if (kind === 'tasks') {
            await page.click('.study-list label')
            assert.match(await page.locator('#paper small').innerText(), /1 из 1/)
          } else {
            await page.click('.study-list summary')
            await page.waitForSelector('.study-list details[open] p')
            await snap('cards')
            await page.click('header nav [data-more-tabs]')
            await page.waitForSelector('dialog .tab-group [data-tab-choice^="open:"][aria-current=page]')
            await page.click('dialog .dialog-close')
          }
          await click('close')
        }
        await page.click('header [data-a=settings]')
        await page.click('dialog [data-studio=arrange]')
        await page.locator('[data-studio^="up:"]').last().click()
        await page.locator('[data-studio^="remove:"]').last().click()
        await page.click('#confirmAction')
        await page.waitForSelector('.tab-order')
        assert.equal(await page.locator('header nav [data-studio]').count(), 4)
      }
      assert.deepEqual(errors, [])
      console.log('PASS', width)
    } catch (err) {
      await page.screenshot({ path: 'dist/studio-error.png' })
      console.error(
        await page
          .locator('body')
          .innerText()
          .then((x) => x.slice(-550)),
      )
      throw err
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
  server?.kill()
}
