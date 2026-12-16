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
assert.match(await page.title(),/Qubit/)
await page.reload()
await page.waitForSelector('#login')
await snap('entry')
await click('guest')
await page.waitForSelector('.flight',{state:'detached'})
await page.waitForSelector('#ask textarea')
await page.fill('#ask textarea','Найди стажировку SQL')
await page.click('#ask button')
await page.waitForSelector('[data-a="position:sql"]')
await snap('chat')
await click('position:sql')
await page.waitForSelector('#position h2')
await snap('job')
await click('home')
assert.equal(await page.locator('.turn').count(),1)
console.log('Android: вход, локальный поиск SQL, карточка, возврат')
}finally{await browser.close();adb('forward','--remove','tcp:'+port)}
