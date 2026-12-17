import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const live=process.env.QUBIT_WORKSPACE_URL
const server=live?null:spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,
  PORT:'0',QUBIT_MODE:'test',AI_ENABLED:'false',QUBIT_DATA:':memory:'}})
if(server)server.stderr.pipe(process.stderr)
const base=live||String((await once(server.stdout,'data'))[0]).trim().split(' ').at(-1)
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [1440,390,320]){
  const phone=width<760
  const page=await browser.newPage({viewport:{width,height:phone?795:930},hasTouch:phone,reducedMotion:width===320?'reduce':'no-preference'})
  page.setDefaultTimeout(10500)
  const errors=[],turns=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.route('**/v1/assistant/turn',async route=>{
    const {section,requestId}=route.request().postDataJSON()
    turns.push(section)
    await new Promise(resolve=>setTimeout(resolve,560))
    await route.fulfill({json:{requestId,mode:'ai',text:'Ответ для '+section,cards:[],actions:[],emotion:'happy',context:{}}})
  })
  const click=sel=>page.locator(sel).first().click()
  const nav=key=>click('header nav [data-a="'+key+'"]')
  const visible=sel=>page.locator(sel).first().waitFor()
  const menu=()=>page.locator('header nav button[data-a]:not([hidden])').evaluateAll(nodes=>nodes.map(b=>b.dataset.a))
  let original
  const checkMenu=async (...open)=>{
    assert.deepEqual(await menu(),original.filter(key=>!open.includes(key)))
  }
  const snap=async label=>{
    await page.waitForTimeout(420)
    await page.screenshot({path:'dist/workspace-'+width+'-'+label+'.png'})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflow')
  }
  const guest=async()=>{
    await page.goto(base)
    await click('[data-a=guest]')
    await page.waitForSelector('.flight',{state:'detached'})
  }
  const drag=async(x,y,endX,endY)=>{
    if(phone){
      const session=await page.context().newCDPSession(page)
      for(const [type,points] of [['touchStart',[{x,y}]],['touchMove',[{x:endX,y:endY}]],['touchEnd',[]]]){
        await session.send('Input.dispatchTouchEvent',{type,touchPoints:points})
        await page.waitForTimeout(70)
      }
      await session.detach()
    }else{
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(endX,endY,{steps:10})
      await page.mouse.up()
    }
  }
  const pin=async()=>{
    await page.waitForTimeout(420)
    const logo=await page.locator('header .logo').boundingBox()
    const x=logo.x+logo.width/2,y=logo.y+logo.height/2
    await drag(x,y,width*.75,320)
    await visible('.desk-chat .hero')
  }
  try{
    await guest()
    await visible('[data-tour=start]')
    await page.evaluate(()=>{
      window.transfers=[]
      new MutationObserver(records=>{
        for(const record of records)for(const el of record.addedNodes){
          if(!el.classList?.contains('desk-transfer'))continue
          const track=el.getAnimations().find(a=>a.effect.getKeyframes().some(f=>f.width))
          const frames=track?.effect.getKeyframes()
          transfers.push(!!frames&&frames[0].transform!==frames.at(-1).transform)
        }
      }).observe(document.body,{childList:true})
    })
    original=await menu()
    assert.equal(original.length,7)
    assert.ok(original.includes('responses'))
    await snap('intro')
    if(width===1440){
      await click('[data-tour=start]')
      await nav('portfolio')
      await visible('.pf-home')
      await pin()
      await click('[data-tour=finish]')
    }else await click('[data-tour=skip]')
    await visible('#ask textarea')
    await nav('portfolio')
    await visible('.pf-home')
    await page.waitForTimeout(380)
    await pin()
    await snap('pair')
    await checkMenu('portfolio')
    await click('.desk-chat [data-pane-expand]')
    await visible('html:not(:active-view-transition) .desk[data-count="1"]')
    await checkMenu('portfolio')
    assert.equal(await page.locator('.desk-pane:visible').count(),1)
    await click('.desk-chat [data-pane-expand]')
    await visible('html:not(:active-view-transition) .desk[data-count="2"]')
    assert.equal(await page.locator('.desk-pane:visible').count(),2)
    const grip=page.locator('.desk-grip:visible').first()
    const bounds=()=>page.locator('.desk-chat').boundingBox()
    const size=phone?'height':'width',before=(await bounds())[size]
    const rect=await grip.boundingBox()
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2
    await drag(x,y,x+(phone?0:60),y+(phone?50:0))
    assert.ok(Math.abs((await bounds())[size]-before)>25)
    await page.fill('#ask textarea','Где я?')
    await page.press('#ask textarea','Enter')
    await nav('jobs')
    await visible('#options')
    await visible('#answer .note')
    await page.fill('#ask textarea','А сейчас?')
    await page.press('#ask textarea','Enter')
    await visible('#answer .turn:nth-child(2) .note')
    assert.deepEqual(turns,['portfolio','jobs'])
    await snap('answer')
    await checkMenu('jobs')
    if(!phone){
      for(const key of ['portfolio','companies']){
        await click('[data-a=windows]')
        await click('[data-pane-add="'+key+'"]')
        await visible('.desk-pane[data-section="'+key+'"] iframe')
      }
      const frames=page.locator('.desk-pane iframe')
      assert.equal(await frames.count(),2)
      await frames.first().contentFrame().locator('.pf-home').waitFor()
      await frames.last().contentFrame().locator('main').waitFor()
      await snap('four')
      await checkMenu('jobs','portfolio','companies')
      await page.setViewportSize({width:390,height:795})
      await visible('.desk[data-count="2"]')
      assert.equal(await page.locator('.desk-pane:visible').count(),2)
      await page.setViewportSize({width,height:930})
      await visible('.desk[data-count="4"]')
      assert.equal(await page.locator('.desk-pane:visible').count(),4)
      await frames.first().contentFrame().locator('main h1').first().click()
      await page.fill('#ask textarea','И сейчас?')
      await page.press('#ask textarea','Enter')
      await visible('#answer .turn:nth-child(3) .note')
      assert.equal(turns.at(-1),'portfolio')
      await click('.desk-pane[data-section=companies] [data-pane-close]')
      await snap('three')
      await checkMenu('jobs','portfolio')
      await click('.desk-pane[data-section=portfolio] [data-pane-close]')
    }
    await click('.desk-chat [data-pane-close]')
    await page.waitForSelector('.desk',{state:'detached'})
    await visible('#options')
    await checkMenu()
    // Switch the secondary section without a chat, then close the primary pane.
    await click('[data-a=windows]')
    await click('[data-pane-add=internships]')
    await visible('.desk-pane[data-section=internships] iframe')
    await checkMenu('jobs','internships')
    await page.frameLocator('.desk-pane iframe').locator('#options').waitFor()
    await nav('portfolio')
    await visible('.desk-pane[data-section=portfolio] iframe')
    await checkMenu('jobs','portfolio')
    await click('.desk-pane[data-section=jobs] [data-pane-close]')
    await page.waitForSelector('.desk',{state:'detached'})
    await visible('.pf-home')
    await page.waitForSelector('.desk-transfer',{state:'detached'})
    await checkMenu()
    const moves=await page.evaluate(()=>transfers)
    assert.ok(width===320?moves.length===0:moves.length>=6&&moves.every(Boolean))
    await click('header .logo')
    await visible('#ask textarea:focus')
    assert.equal(await page.locator('#answer .note').count(),0)
    await click('[data-a=chats]')
    await click('.chat-open:has-text("Где я?")')
    await visible('#answer .note')
    await guest()
    assert.equal(await page.locator('[data-tour=start]').count(),0)
    await visible('#ask textarea')
    if(width===320){
      // A returning session must also work without any client-side visit marker.
      await page.evaluate(()=>{
        localStorage.clear()
        document.cookie='qubit-visited=; Max-Age=0'
      })
      await guest()
      await visible('#ask textarea')
      assert.equal(await page.locator('[data-tour=start]').count(),0)
      await click('[data-a=windows]')
      await click('[data-pane-add=portfolio]')
      await visible('.desk-chat')
      await checkMenu('portfolio')
      await click('header .logo')
      await visible('.desk-chat #ask textarea:focus')
      await click('.desk-chat [data-pane-close]')
      await page.waitForSelector('.desk',{state:'detached'})
      await visible('.pf-home')
      await checkMenu()
    }
    assert.deepEqual(errors,[])
    console.log(width,'PASS · обучение, жест, изменение размера, контекст, навигация, повторный вход')
  }catch(error){
    await page.screenshot({path:'dist/workspace-fail.png'})
    console.log(errors)
    throw error
  }finally{await page.close()}
 }
}finally{await browser.close();server?.kill()}