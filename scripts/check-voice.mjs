// Only use a synthetic WAV. Chrome receives a virtual microphone.
// Live mode explicitly sends this test clip through the public assistant.
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {validAudio} from '../apps/module-d/audio.mjs'

const wav=resolve(process.argv[2]||'dist/russian-test.wav')
assert.ok(existsSync(wav),'Provide a synthetic Russian test WAV')
const live=process.env.QUBIT_VOICE_LIVE
const server=live?null:spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,
  PORT:'0',QUBIT_MODE:'test',AI_ENABLED:'true',AI_PROVIDER:'codex',QUBIT_DATA:':memory:'}})
const base=live||String((await once(server.stdout,'data'))[0]).trim().split(' ').at(-1)
const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+wav]})
try{
  const p=await browser.newPage({viewport:{width:375,height:812},hasTouch:true})
  const errors=[],posts=[]
  p.setDefaultTimeout(11000)
  p.on('pageerror',err=>errors.push(err.message))
  p.on('request',req=>{
    if(req.url().includes('voice-ru-022')||req.url().includes('voice-008'))errors.push('speech model requested')
    if(req.url().endsWith('/v1/assistant/turn'))posts.push(req.postDataJSON())
  })
  if(!live)await p.route('**/v1/assistant/turn',route=>route.fulfill({json:{
    requestId:route.request().postDataJSON().requestId,mode:'ai',text:'Ответ по аудио',cards:[],actions:[],context:{}
  }}))
  const box=p.locator('#ask textarea')
  const mic=p.locator('[data-input=mic]')
  const play=p.locator('.clip-play')
  const pick=async()=>{
    await p.click('[data-studio=tools]')
    const [dialog]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-input=file]')])
    await dialog.setFiles(wav)
    await play.waitFor()
  }
  const check=async text=>{
    await play.waitFor()
    assert.equal(await box.inputValue(),text)
    assert.equal(await box.isEditable(),true)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      document.querySelector('.voice-clip').scrollWidth<=document.querySelector('.voice-clip').clientWidth+1))
    await play.click()
    await p.waitForFunction(()=>Number(document.querySelector('.clip-wave input').value)>0)
    await play.click()
    assert.equal(await play.getAttribute('aria-label'),'Прослушать запись')
    const slider=p.locator('.clip-wave input')
    await slider.press('Home')
    await slider.press('ArrowRight')
    assert.ok(Number(await slider.inputValue())>0)
  }
  async function send(text){
    const count=posts.length
    await p.click('#ask [type=submit]')
    await p.waitForFunction(n=>document.querySelectorAll('#answer .turn .note').length>n,count,{timeout:65000})
    assert.equal(posts.length,count+1)
    const b=posts.at(-1)
    assert.equal(b.message,text)
    assert.ok(validAudio(b.audio))
    assert.ok(!b.image&&!b.excerpt&&!JSON.stringify(b).includes('russian-test.wav'))
    assert.match(await p.locator('#answer .question').last().innerText(),/Голосовое сообщение/)
    assert.equal(await play.count(),0)
    assert.ok(!await p.evaluate(()=>JSON.stringify(localStorage).includes('UklGR')))
    console.log('Передано PCM WAV, байт',Buffer.from(b.audio,'base64').length,'Ответ', (await p.locator('#answer .note').last().innerText()).slice(0,160))
  }
  await p.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
  await p.goto(base)
  await p.click('[data-a=guest]')
  await p.waitForSelector('#app:not([inert]) #ask')
  await p.waitForSelector('.flight',{state:'detached'})
  await box.fill('Мой черновик')
  await mic.click()
  await p.waitForSelector('.recording')
  await p.click('.recording .bare')
  assert.equal(await box.inputValue(),'Мой черновик')
  await pick()
  await check('Мой черновик')
  await p.click('.voice-clip [data-studio=detach]')
  await play.waitFor({state:'detached'})
  assert.equal(await box.inputValue(),'Мой черновик')
  await box.fill('')
  await mic.click()
  await p.waitForSelector('.recording')
  await p.waitForTimeout(5100)
  await p.screenshot({path:'dist/mic-record.png'})
  await p.click('.recording .dark')
  await check('')
  await p.screenshot({path:'dist/mic-preview.png'})
  assert.equal(posts.length,0)
  await send('')
  await p.setViewportSize({width:320,height:680})
  const caption='В каком городе человек хочет найти работу?'
  await box.fill(caption)
  await pick()
  await check(caption)
  await p.screenshot({path:'dist/mic-caption.png'})
  assert.equal(posts.length,1)
  await send(caption)
  if(live)assert.match(await p.locator('#answer .note').last().innerText(),/Омск/i)
  await p.setViewportSize({width:1366,height:800})
  await pick()
  await check('')
  await p.click('header .logo')
  await play.waitFor({state:'detached'})
  assert.equal(posts.length,2)
  assert.deepEqual(errors,[])
  console.log('Запись, загрузка, прослушивание, подпись, отмена и смена диалога проверены')
}finally{
  await browser.close()
  server?.kill()
}
