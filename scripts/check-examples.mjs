import { chooseTab } from './navigation.mjs'
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const live = process.env.QUBIT_EXAMPLES_LIVE
const dir = mkdtempSync(join(tmpdir(), 'qubit-examples-'))
const catalog = join(dir, 'catalog.json')
writeFileSync(
  catalog,
  JSON.stringify([
    {
      id: 'control',
      title: 'Контрольная позиция',
      skill: 'SQL',
      section: 'jobs',
      format: 'В офисе',
      org: 'Контроль',
      region: 'Омск',
      desc: 'Работа с отчётами',
      source: 'Контрольная запись',
    },
  ]),
)
const server = live
  ? null
  : spawn(process.execPath, ['apps/module-d/server.mjs'], {
      env: {
        ...process.env,
        PORT: '3566',
        QUBIT_MODE: 'local',
        QUBIT_DATA: ':memory:',
        QUBIT_CATALOG: catalog,
        QUBIT_FIXTURES: '0',
        AI_ENABLED: 'false',
      },
    })
if (server) {
  server.stderr.pipe(process.stderr)
  await once(server.stdout, 'data')
}
const browser = await chromium.launch({ channel: 'chrome' })
mkdirSync('dist/proof', { recursive: true })
try {
  for (const width of [1440, 375]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 375 ? 812 : 950 },
      reducedMotion: 'reduce',
      hasTouch: width === 375,
    })
    const errors = []
    page.on('pageerror', (err) => {
      errors.push(err.message)
      console.error(err.message)
    })
    page.on('request', (req) => {
      if (
        req.method() === 'POST' &&
        req.url().includes('/api/') &&
        !(req.url().endsWith('/v1/internships') && req.postDataJSON().refresh===false) &&
        !/\/api\/(state|v1\/sql)$/.test(req.url())
      )
        errors.push(req.url())
    })
    page.setDefaultTimeout(live ? 20000 : 7500)
    const click = (action, prefix = '') =>
      page
        .locator(prefix + '[data-a="' + action + '"]:visible')
        .first()
        .click()
    const snap = async (label) => {
      await page.screenshot({ path: 'dist/proof/examples-' + label + width + '.png' })
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        label + ' overflow',
      )
    }
    async function closePosition(outside = false) {
      if (outside) await page.mouse.click(2, 2)
      else await click('close', 'dialog ')
      await page.waitForSelector('dialog', { state: 'hidden' })
    }
    const showExamples = async (section) => {
      await click(section, 'header nav ')
      await page.waitForSelector('header nav [data-a="' + section + '"][aria-current=page]')
      await page.waitForSelector('.catalog-actions')
      if (await page.locator('[data-a="source:examples"]:not(.dark)').count())
        await click('source:examples')
      await page.waitForSelector('#options .choice:nth-child(6)')
      assert.equal(await page.locator('#options .choice').count(), 6)
      assert.equal(await page.locator('#body #position,dialog[open]').count(), 0)
    }
    try {
      await page.goto(live || 'http://127.0.0.1:3566')
      await click('guest')
      await page.waitForSelector('.flight', { state: 'detached' })
      await showExamples('jobs')
      await snap('jobs')
      async function verifyPositions() {
        const cards = page.locator('#options .choice')
        const count = await cards.count()
        for (let i = 0; i < count; i++) {
          const choice = cards.nth(i),
            title = await choice.locator('h3').innerText()
          const id = (await choice.getAttribute('data-a')).split(':')[1]
          await choice.click()
          await page.waitForSelector('#position [data-a="draft:' + id + '"]')
          assert.equal(await page.innerText('dialog[open] #dialog-title'), title)
          assert.equal(await page.locator('#position a').count(), 0)
          assert.ok((await page.innerText('.role-brief')).includes('На отборе'))
          assert.equal(await page.locator('#position [data-a^="meeting:"]').count(), 1)
          await closePosition(i % 2 === 0)
        }
      }
      await verifyPositions()
      await page.fill('#jobSearch', 'Тихая линия')
      assert.equal(await page.locator('#options .choice').count(), 1)
      await page.locator('#options .choice').click()
      assert.match(await page.innerText('dialog[open]'), /аналитика интернет-магазина/)
      await closePosition()
      await click('source:actual')
      await page.waitForSelector('[data-a="source:actual"].dark')
      await page.locator('#options .choice').first().click()
      await page.waitForSelector('dialog[open] #position:not(:has(.role-brief))')
      await closePosition()
      await showExamples('internships')
      await verifyPositions()
      await click('position:example-data')
      await page.waitForSelector('#position [data-a="draft:example-data"]')
      for (const selector of ['.position-tools','.example-links']) {
        assert.ok(await page.locator('#position '+selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1),selector)
      }
      await snap('internships')
      await click('employer:data', '#position ')
      assert.equal(await page.locator('dialog [data-a^="position:"]').count(), 2)
      await click('meeting:data', 'dialog ')
      await snap('event')
      await click('position:example-data-job', 'dialog ')
      await page.waitForSelector('#position [data-a="draft:example-data-job"]')
      await closePosition()
      await click('portfolio', 'header nav ')
      await click('portfolioSample:0')
      for (const i of [1, 2, 0]) {
        await click('portfolioSample:' + i, 'dialog ')
        assert.ok((await page.innerText('dialog pre')).length > 60)
        assert.ok(
          await page
            .locator('dialog pre')
            .evaluate((el) => el.clientWidth > 200 && el.scrollWidth <= el.clientWidth),
        )
        if (i === 0) await snap('portfolio')
      }
      await click('train:example-data', 'dialog ')
      await click('beginPlan')
      await click('answer:1')
      await click('independent')
      const solution = 'SELECT DISTINCT branch, doc_id FROM archive'
      await page.fill('#control [name=solution]', solution)
      await page.fill(
        '#control [name=reason]',
        'Один и тот же номер возможен в разных филиалах. Сравниваю оба столбца.',
      )
      await page.click('#control button[type=submit]')
      await page.waitForSelector('.practice:has-text("SQL проверен")')
      await click('addResult')
      await page.waitForSelector('.career pre')
      assert.equal(await page.innerText('.career pre'), solution)
      await page.locator('.pf-card details summary').first().click()
      await click('position:example-data')
      await click('draft:example-data', '#position ')
      await page.check('#draft [name=attach]')
      const reply = 'Сравню номер заказа и идентификатор попытки доставки.'
      await page.fill('#draft [name=exercise]', reply)
      await page.click('#draft button[type=submit]')
      await page.waitForSelector('.career:has-text("Учебный черновик")')
      assert.equal(await page.locator('[data-a^="sent:"]').count(), 0)
      await click('draft:example-data')
      assert.equal(await page.inputValue('#draft [name=exercise]'), reply)
      await page.fill('#draft [name=body]', 'Покажу запрос на данных двух филиалов.')
      await page.click('#draft button[type=submit]')
      await click('download:example-data')
      const download = page.waitForEvent('download')
      await page.click('#confirmAction')
      const data = readFileSync(await (await download).path(), 'utf8')
      assert.ok(data.includes(reply) && data.includes(solution) && data.includes('двух филиалов'))
      await snap('draft')
      await page.reload()
      await click('guest')
      await click('portfolio', 'header nav ')
      await click('responses', '.career ')
      await page.waitForSelector('.career:has-text("двух филиалов")')
      await chooseTab(page,'events')
      await click('rating:learning')
      await page.waitForSelector('#results [data-a="meeting:data"]')
      await snap('calendar')
      assert.ok(
        await page.locator('.rank-switch').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      )
      assert.equal(await page.locator('#results .row').count(), 6)
      await page.fill('#filter [name=q]', 'Меридиан')
      await page.locator('#filter').getByRole('button', { name: 'Найти', exact: true }).click()
      await page.waitForFunction(() => document.querySelectorAll('#results .row').length === 1)
      await click('month')
      await page.click('.grid .day.active')
      await click('meeting:data', 'dialog ')
      await click('employer:data', 'dialog ')
      await click('close', 'dialog ')
      await chooseTab(page,'companies')
      await page.waitForSelector('#ranking tbody')
      await click('rating:learning')
      await page.waitForSelector('#ranking [data-a="employer:data"]')
      assert.equal(await page.locator('#ranking .row').count(), 6)
      await page.fill('#find', 'JavaScript')
      assert.equal(await page.locator('#ranking .row').count(), 2)
      await click('rating:actual')
      await page.waitForSelector('#ranking tbody tr')
      assert.ok((await page.locator('#ranking tbody tr').count()) > 6)
      assert.deepEqual(errors, [])
      console.log(
        width,
        'PASS · вакансии, встреча, портфолио, SQL, черновик, файл, календарь и компании',
      )
    } catch (err) {
      await page.screenshot({ path: 'dist/proof/examples-error.png' })
      console.error((await page.innerText('body')).slice(-800))
      throw err
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
  server?.kill()
  rmSync(dir, { recursive: true, force: true })
}
