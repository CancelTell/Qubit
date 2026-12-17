import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const live=process.argv.includes('--live')
const server=live?null:spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,PORT:'0',QUBIT_MODE:'test',AI_ENABLED:'false',QUBIT_DATA:':memory:'}})
const base=live?'https://dimamoora.ru/cubit/':String((await once(server.stdout,'data'))[0]).trim().split(' ').at(-1)
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:1366,height:820},hasTouch:true,reducedMotion:'no-preference'})
p.setDefaultTimeout(9200)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
const click=s=>p.locator(s).first().click()
const ready=()=>p.waitForSelector('dialog[open]:not([data-moving])')
const settings='header [data-a=settings]'
const dialog=p.locator('dialog')
async function checkTone(selector){
  const item=p.locator(selector).first()
  const style=()=>item.evaluate(async el=>{
    await Promise.allSettled(el.getAnimations().map(a=>a.finished))
    const css=getComputedStyle(el)
    return {decoration:css.textDecorationLine,background:css.backgroundColor}
  })
  await p.mouse.move(2,2)
  const before=await style()
  await item.hover()
  const after=await style()
  assert.equal(before.decoration,'none',selector)
  assert.equal(after.decoration,'none',selector)
  assert.notEqual(after.background,before.background,selector+' needs a tonal hover')
}
try{
  await p.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await checkTone('[data-a=guest]')
  await click('[data-a=guest]')
  await p.waitForSelector('.flight',{state:'detached'})
  for(const how of ['outside','cross','Escape','resize','fast','nested','tap']){
    if(how==='tap')await p.setViewportSize({width:390,height:814})
    await click(settings)
    await p.waitForSelector('dialog[open]')
    if(how!=='fast')await ready()
    if(how==='nested'){
      await click('dialog [data-a=chats]')
      await ready()
    }
    if(how==='outside'){
      const box=await dialog.boundingBox()
      await p.mouse.move(box.x+20,box.y+20)
      await p.mouse.down()
      await p.mouse.move(2,2)
      await p.mouse.up()
      assert.equal(await dialog.getAttribute('data-moving'),null)
      assert.ok(await dialog.isVisible())
    }
    // Sample the actual browser animation on its timeline, even on a busy runner.
    await dialog.evaluate((d,how)=>{
      if(how==='fast'){
        for(const a of d.getAnimations({subtree:true}))a.currentTime=85
      }
      window.exitSample=null
      const target=how==='Escape'?d:window
      target.addEventListener(how==='Escape'?'cancel':'click',()=>{
        const frame=d.getAnimations().find(a=>a.effect.target===d&&!a.effect.pseudoElement)
        if(!frame||d.dataset.moving!=='out'){window.exitSample={missing:true};return}
        const duration=frame.effect.getTiming().duration
        const animations=d.getAnimations({subtree:true}).filter(a=>!a.effect.pseudoElement)
        function sample(at){
          for(const a of animations){a.pause();a.currentTime=duration*at}
          return d.getBoundingClientRect().width
        }
        window.exitSample={duration,start:sample(0),third:sample(.35),end:sample(.90)}
        sample(.25)
      },{once:true})
    },how)
    if(how==='Escape')await p.keyboard.press('Escape')
    else if(how==='cross')await click('.dialog-close')
    else if(how==='tap')await p.touchscreen.tap(2,2)
    else await p.mouse.click(2,2)
    const result=await p.evaluate(()=>window.exitSample)
    assert.ok(result?.duration>=200,how+' needs an exit transition')
    assert.ok(result.third<result.start*.92&&result.end<result.third,how+' should shrink progressively '+JSON.stringify(result))
    if(how==='resize'){
      await p.setViewportSize({width:1300,height:808})
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      assert.equal(await dialog.getAttribute('data-moving'),'out','resize cut off the exit')
    }
    await dialog.evaluate(d=>d.getAnimations({subtree:true}).forEach(a=>{if(a.playState==='paused')a.play()}))
    await dialog.waitFor({state:'hidden'})
    assert.equal(await dialog.getAttribute('data-moving'),null)
    assert.ok(await p.locator(settings).evaluate(b=>!document.querySelector('dialog[open]')&&b===document.activeElement),how+' focus')
    console.log(how,result.duration+'ms',...[result.start,result.third,result.end].map(Math.round))
  }
  await p.evaluate(()=>{
    window.effects=[]
    document.addEventListener('animationstart',e=>effects.push(e.animationName))
  })
  async function change(selector,name='blend-page'){
    await p.evaluate(()=>{effects.length=0})
    await click(selector)
    await p.waitForFunction(name=>effects.includes(name),name)
    await p.waitForSelector('html:not(:active-view-transition)')
  }
  await click('header nav [data-more-tabs]')
  await ready()
  await change('dialog [data-tab-choice=events]')
  await checkTone('#filter summary')
  await change('header [data-a=theme]','reveal-theme')
  await checkTone('#filter summary')
  await change('header nav [data-a=jobs]')
  for(const [width,height] of [[1366,800],[740,360],[320,568],[390,814]]){
    await p.setViewportSize({width,height})
    await click('[data-a=manual]')
    await ready()
    await p.fill('#manual textarea','Требования к позиции\n'.repeat(28))
    const result=await dialog.evaluate(async el=>{
      const heading=el.querySelector('#dialog-title')
      const close=el.querySelector('.dialog-close')
      const top=node=>node.getBoundingClientRect().top
      el.scrollTop=0
      const start=[top(heading),top(close),top(el.querySelector('form'))]
      el.scrollTop=el.scrollHeight
      await new Promise(resolve=>requestAnimationFrame(resolve))
      const box=close.getBoundingClientRect()
      return {
        title:top(heading)-start[0],close:top(close)-start[1],scrolled:start[2]-top(el.querySelector('form')),
        reachable:close.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)),
        space:el.getBoundingClientRect().bottom-el.querySelector('.dialog-head').getBoundingClientRect().bottom,
      }
    })
    assert.ok(result.scrolled>50&&result.space>100,'Form must scroll at '+width)
    assert.ok(Math.abs(result.title)<1&&Math.abs(result.close)<1&&result.reachable,
      'Dialog header moved at '+width+' '+JSON.stringify(result))
    const gap=await dialog.evaluate(el=>{
      const first=el.querySelector('input')
      first.scrollIntoView({block:'start'})
      return first.getBoundingClientRect().top-el.querySelector('.dialog-head').getBoundingClientRect().bottom
    })
    assert.ok(gap>=0,'Header covers a field at '+width)
    await dialog.evaluate(el=>el.scrollTop=el.scrollHeight)
    await click('dialog .dialog-close')
    await dialog.waitFor({state:'hidden'})
    console.log('Fixed header OK',width,height)
  }
  await click('#options .choice')
  await ready()
  await p.touchscreen.tap(2,2)
  assert.equal(await dialog.getAttribute('data-moving'),'out')
  await dialog.waitFor({state:'hidden'})
  await change('header nav [data-a=portfolio]')
  await click('[data-a=windows]')
  await ready()
  await change('[data-pane-add=home]')
  await change('.desk-chat [data-pane-expand]')
  await change('.desk-chat [data-pane-expand]')
  await change('.desk-chat [data-pane-close]')
  await p.waitForSelector('.desk',{state:'detached'})
  console.log('Theme, navigation, job dialog and split view OK')
  await p.emulateMedia({reducedMotion:'reduce'})
  await click(settings)
  await ready()
  await p.touchscreen.tap(2,2)
  assert.equal(await dialog.isVisible(),false)
  assert.deepEqual(errors,[])
  console.log('Dialog transitions and reduced motion OK')
}finally{await browser.close();server?.kill()}
