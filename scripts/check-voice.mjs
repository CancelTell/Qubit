// Use a synthetic WAV saying «Привет, помоги мне найти работу в Омске».
// Chrome receives a virtual microphone. No physical input device or real account is used.
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'

const wav=resolve(process.argv[2]||'dist/russian-test.wav')
assert.ok(existsSync(wav),'Provide a synthetic Russian test WAV')
const live=process.env.QUBIT_VOICE_LIVE
const server=live?null:spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,
  PORT:'3579',QUBIT_MODE:'test',AI_ENABLED:'true',AI_PROVIDER:'codex',QUBIT_DATA:':memory:'}})
if(server)await once(server.stdout,'data')
const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+wav]})
try{
  const p=await browser.newPage({viewport:{width:375,height:812},hasTouch:true})
  const errors=[],posts=[]
  let downloads=0
  p.on('pageerror',err=>errors.push(err.message))
  p.on('request',req=>{
    if(req.url().endsWith('voice-ru-022.tar.gz'))downloads++
    if(req.method()==='POST' && !req.url().endsWith('/api/state'))posts.push(new URL(req.url()).pathname)
  })
  const box=p.locator('#ask textarea')
  const mic=p.locator('[data-input=mic]')
  async function check(){
    await p.waitForSelector('.input-progress',{state:'detached',timeout:195000})
    assert.match(await box.inputValue(),/работу в омске/,await p.locator('#toast').innerText())
    assert.equal(await box.isEditable(),true)
    assert.deepEqual(posts,[])
    console.log('Распознано',await box.inputValue())
  }
  await p.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
  await p.goto(live||'http://127.0.0.1:3579/')
  await p.click('[data-a=guest]')
  await p.waitForSelector('#app:not([inert]) #ask')
  await p.waitForSelector('.flight',{state:'detached'})
  await p.screenshot({path:'dist/mic-home.png'})
  await p.click('[data-studio=tools]')
  await p.waitForTimeout(480)
  await p.screenshot({path:'dist/mic-tools.png'})
  const [dialog]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-input=file]')])
  await dialog.setFiles(wav)
  await check()
  await box.fill('')
  await mic.click()
  await p.waitForSelector('.recording')
  await p.waitForTimeout(5200)
  await p.screenshot({path:'dist/mic-record.png'})
  await p.click('.recording .dark')
  await check()
  assert.equal(downloads,1)
  await box.fill('Мой черновик')
  await mic.click()
  await p.waitForSelector('.recording')
  await p.click('.recording .bare')
  await p.waitForTimeout(300)
  assert.equal(await box.inputValue(),'Мой черновик')
  assert.deepEqual(errors,[])
  assert.deepEqual(posts,[])
  console.log('Запись, загрузка, кеширование и отмена проверены. POST с аудио нет.')
}finally{
  await browser.close()
  server?.kill()
}
