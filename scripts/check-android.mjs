import { chooseTab } from './navigation.mjs'
import {chromium} from 'playwright-core'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const adb=(...args)=>execFileSync('adb',args)
assert.ok(process.env.ANDROID_SERIAL?.startsWith('emulator-'))
const pid=adb('shell','pidof','ru.qubit.omsk.debug').toString().trim()
const port=adb('forward','tcp:0','localabstract:webview_devtools_remote_'+pid).toString().trim()
const browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{noDefaults:true})
try{
const page=browser.contexts()[0].pages()[0]
const click=a=>page.locator('[data-a="'+a+'"]').first().click()
const snap=async n=>{
 await page.evaluate(()=>Promise.allSettled(document.getAnimations().map(a=>a.finished)))
 fs.mkdirSync('dist/proof',{recursive:true})
 fs.writeFileSync('dist/proof/android-'+n+'.png',adb('exec-out','screencap','-p'))
}
assert.equal(await page.title(),'Кубит')
await page.reload()
await page.waitForSelector('#login')
await snap('entry')
await click('guest')
await page.waitForSelector('.flight',{state:'detached'})
await page.waitForSelector('#ask textarea')
await page.fill('#ask textarea','События для школьников')
await page.click('#ask button[type=submit]')
await page.waitForSelector('[data-a=retryAI]')
 assert.equal(await page.locator('#answer .row,#answer .note').count(),0)
await snap('chat')
await chooseTab(page,'events')
await page.locator('#results [data-a^="event:"]').first().click()
await page.waitForSelector('dialog[open]')
await snap('event')
await click('close')
await click('home')
assert.equal(await page.locator('.turn .note').count(),0)
console.log('Android: вход, поиск события, карточка, возврат')
}finally{await browser.close();adb('forward','--remove','tcp:'+port)}
