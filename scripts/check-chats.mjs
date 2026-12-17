import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const base='http://127.0.0.1:3567'
const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,PORT:'3567',QUBIT_MODE:'test',AI_ENABLED:'true',AI_PROVIDER:'codex',QUBIT_DATA:':memory:'}})
server.stderr.pipe(process.stderr)
await once(server.stdout,'data')
const browser=await chromium.launch({channel:'chrome'})
try{
  const context=await browser.newContext({viewport:{width:1366,height:800},reducedMotion:'reduce'})
  const errors=[], requests=[]
  let release
  const pause=new Promise(resolve=>{release=resolve})
  await context.route('**/v1/assistant/turn',async route=>{
    const data=route.request().postDataJSON()
    requests.push(data)
    if(data.message==='Долгий запрос'){
      await pause
      return route.abort().catch(()=>{})
    }
    const result={requestId:data.requestId,mode:'ai',text:'Ответ на '+data.message,
      cards:[],actions:[],emotion:data.message==='Запросы SQL'?'happy':'focused',context:{type:'vacancy',filters:{skill:'SQL'}}}
    await route.fulfill({json:result})
  })
  const open=async()=>{
    const page=await context.newPage()
    page.setDefaultTimeout(5000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
    await page.goto(base)
    await page.click('[data-a=guest]')
    await page.waitForSelector('#ask textarea')
    return page
  }
  let page=await open()
  const click=a=>page.click('[data-a="'+a+'"]')
  const chats=()=>page.click('.chat-tools [data-a=chats]')
  const rows=()=>page.locator('dialog .chat-row')
  const row=title=>rows().filter({hasText:title})
  const ask=async q=>{
    await page.fill('#ask textarea',q)
    await page.press('#ask textarea','Enter')
    await page.locator('#answer .note').filter({hasText:'Ответ на '+q}).last().waitFor()
    return requests.at(-1)
  }
  const rename=async (old,title)=>{
    await row(old).locator('.chat-rename').click()
    await page.fill('#renameChat input','   ')
    await page.press('#renameChat input','Enter')
    await page.waitForSelector('#renameChat input')
    await page.fill('#renameChat input',title)
    await page.press('#renameChat input','Enter')
    await row(title).waitFor()
  }
  const checkWidth=async()=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      (!document.querySelector('dialog[open]') || document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth+1)))
  }

  const chatId=()=>page.evaluate(()=>QubitChat.id())
  const initial=await chatId()
  await chats()
  assert.equal(await rows().count(),0)
  await click('newChat')
  await page.waitForSelector('#ask textarea:focus')
  assert.equal(await chatId(),initial)
  await page.fill('#ask textarea','Черновик вопроса')
  for(const action of ['startChat','home','newChat']){
    if(action==='newChat')await chats()
    await click(action)
    await page.waitForSelector('#ask textarea:focus')
    assert.equal(await chatId(),initial)
    assert.equal(await page.inputValue('#ask textarea'),'Черновик вопроса')
  }
  await chats()
  assert.equal(await rows().count(),1)
  const title='План <b>SQL</b> "Омск"'
  await rename('Новый чат',title)
  assert.equal(await row(title).locator('.chat-open b b').count(),0)
  await row(title).locator('.chat-open').click()
  const first=await ask('Запросы SQL')
  const reactions=()=>page.locator('.turn .reply-author').evaluateAll(nodes=>nodes.map(el=>el.dataset.emotion))
  assert.deepEqual(await reactions(),['happy'])
  assert.deepEqual(first.recent,[])
  assert.ok(!JSON.stringify(first).includes('Омск'))
  assert.equal(await page.locator('qubit-agent:visible,.reply-author img').count(),1)
  await click('startChat')
  await page.waitForSelector('#ask textarea:focus')
  assert.equal(await page.locator('.turn').count(),0)
  const empty=await chatId()
  assert.notEqual(empty,first.conversationId)
  await click('startChat')
  await page.waitForSelector('#ask textarea:focus')
  assert.equal(await chatId(),empty)
  await chats()
  assert.equal(await rows().count(),2)
  await click('newChat')
  await page.waitForSelector('#ask textarea:focus')
  const second=await ask('Таблицы')
  assert.equal(second.conversationId,empty)
  assert.notEqual(first.conversationId,second.conversationId)
  assert.deepEqual(second.recent,[])
  assert.deepEqual(second.context,{})
  await chats()
  await rename('Таблицы','Второй диалог')
  await checkWidth()
  await page.screenshot({path:'dist/chats-desktop.png'})
  await row(title).locator('.chat-open').click()
  assert.equal(await page.locator('.question').innerText(),'Запросы SQL')
  const follow=await ask('Как делать JOIN?')
  assert.equal(follow.conversationId,first.conversationId)
  assert.deepEqual(follow.recent,[{question:'Запросы SQL',answer:'Ответ на Запросы SQL'}])
  assert.equal(follow.context.filters.skill,'SQL')
  for(let i=1;i<=5;i++)await ask('Пример '+i)
  assert.equal(requests.at(-1).recent.length,3)
  await page.close()
  page=await open()
  assert.equal(await page.locator('.question').count(),7)
  assert.deepEqual(await reactions(),['happy',...Array(6).fill('focused')])
  await page.setViewportSize({width:320,height:568})
  await page.reload()
  await click('guest')
  await click('theme')
  await checkWidth()
  await page.screenshot({path:'dist/chats-phone.png'})
  await chats()
  await checkWidth()
  await page.screenshot({path:'dist/chats-list.png'})
  await row('Второй диалог').locator('.chat-delete').click()
  await page.click('dialog .line [data-a=close]')
  await chats()
  assert.equal(await rows().count(),2)
  await row('Второй диалог').locator('.chat-open').click()
  await page.fill('#ask textarea','Долгий запрос')
  await page.press('#ask textarea','Enter')
  await page.waitForSelector('.thinking')
  await chats()
  const cancel=page.waitForRequest('**/v1/assistant/cancel')
  await row(title).locator('.chat-open').click()
  await cancel
  release()
  assert.equal(await page.locator('.question').count(),7)
  await chats()
  await row('Второй диалог').locator('.chat-delete').click()
  await page.click('#confirmAction')
  await page.waitForSelector('dialog',{state:'hidden'})
  assert.equal(await page.locator('.question').count(),7)
  assert.deepEqual(await reactions(),['happy',...Array(6).fill('focused')])
  await page.setViewportSize({width:1280,height:800})
  await click('login')
  await page.fill('#login [name=login]','partner')
  await page.fill('#login [name=password]','Qubit12-partner')
  await page.click('#login .dark')
  await chats()
  assert.equal(await rows().count(),0)
  await click('newChat')
  assert.deepEqual((await ask('Обучение')).recent,[])
  await click('exit')
  await click('guest')
  await chats()
  assert.equal(await rows().count(),1)
  await row(title).locator('.chat-delete').click()
  await page.click('#confirmAction')
  await page.waitForSelector('#answer:empty',{state:'attached'})
  assert.equal(await page.locator('.turn').count(),0)
  await page.reload()
  await click('guest')
  await chats()
  assert.equal(await rows().count(),0)
  await click('newChat')
  await ask('Первый')
  // Advancing the clock expires the AI context, not the saved conversation.
  await page.clock.setFixedTime(new Date(Date.now()+31*60*1000))
  const later=await ask('После перерыва')
  assert.deepEqual(later.recent,[])
  assert.deepEqual(later.context,{})
  assert.equal(await page.locator('.turn').count(),2)
  assert.deepEqual((await ask('Дальше')).recent.map(x=>x.question),['После перерыва'])
  await click('settings')
  await click('memory')
  await click('forget')
  await page.click('#erase')
  await page.waitForSelector('#answer:empty',{state:'attached'})
  await chats()
  assert.equal(await rows().count(),0)
  // The previous version retained only one session-scoped conversation.
  await page.evaluate(()=>sessionStorage.setItem('qubit-dialog-v2',JSON.stringify({
    scope:JSON.stringify([null,false]),expires:Date.now()+60000,
    entries:[{question:'Из старой версии',answer:'Ответ из прежнего чата',ai:true,requestId:crypto.randomUUID()}]
  })))
  await page.reload()
  await click('guest')
  await page.waitForSelector('#answer .note')
  assert.equal(await page.locator('.question').innerText(),'Из старой версии')
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('qubit-dialog-v2')),null)
  const other=await open()
  assert.equal(await other.locator('.question').innerText(),'Из старой версии')
  await chats()
  await rename('Из старой версии','После переноса')
  await other.locator('.chat-switch span').filter({hasText:'После переноса'}).waitFor()
  await row('После переноса').locator('.chat-delete').click()
  await page.click('#confirmAction')
  await other.waitForSelector('#answer:empty',{state:'attached'})
  await other.close()

  // One streamed reply, including a split chunk, replaces the live queue status in place.
  await page.evaluate(()=>{
    const send=window.fetch
    window.fetch=(url,options)=>{
      if(!url.endsWith('v1/assistant/turn'))return send(url,options)
      window.fetch=send
      if(options.headers.Accept!=='application/x-ndjson')throw Error('Missing stream negotiation')
      const {requestId}=JSON.parse(options.body),encoder=new TextEncoder()
      return new Response(new ReadableStream({start(c){
        window.advanceQueue=position=>{
          if(position!==null)c.enqueue(encoder.encode(JSON.stringify({position})+'\n'))
          else{
            c.enqueue(encoder.encode(JSON.stringify({result:{requestId,mode:'ai',text:'Завершено',emotion:'happy',cards:[],actions:[],context:{}}})+'\n'))
            c.close()
          }
        }
        c.enqueue(encoder.encode('{"pos'))
        c.enqueue(encoder.encode('ition":9}\n{"ping":true}\n'))
      }}),{headers:{'Content-Type':'application/x-ndjson'}})
    }
  })
  await page.fill('#ask textarea','Очередь')
  await page.press('#ask textarea','Enter')
  const waiting=page.locator('#answer .thinking')
  await waiting.filter({hasText:'Место в очереди · 9'}).waitFor()
  await page.evaluate(()=>advanceQueue(1))
  await waiting.filter({hasText:'Место в очереди · 1'}).waitFor()
  await page.evaluate(()=>advanceQueue(0))
  await waiting.filter({hasText:'Кубит готовит ответ'}).waitFor()
  await page.evaluate(()=>advanceQueue(null))
  await page.locator('#answer .note').filter({hasText:'Завершено'}).waitFor()
  assert.equal(await waiting.count(),0)
  assert.ok(!await page.evaluate(()=>JSON.stringify(localStorage).includes('Место в очереди')))
  await chats()
  await row('Очередь').locator('.chat-delete').click()
  await page.click('#confirmAction')
  await page.waitForSelector('#answer:empty',{state:'attached'})

  // Simulate a full origin quota without changing any other site data.
  await page.evaluate(()=>{
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(key,value){
      if(key.startsWith('qubit-chats/'))throw new DOMException('Full','QuotaExceededError')
      return write.call(this,key,value)
    }
  })
  await ask('Без места')
  assert.match(await page.textContent('#toast'),/только в этой вкладке/)
  await chats()
  assert.equal(await row('Без места').count(),1)
  assert.deepEqual(errors,[])
  console.log('Чаты · создание, имена, контекст, закрытие браузерной вкладки, отмена, профили и удаление проверены')
}finally{
  await browser.close()
  server.kill()
}
