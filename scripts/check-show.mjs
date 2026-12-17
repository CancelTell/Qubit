import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const live=process.argv.includes('--live'),proof=process.argv.includes('--proof')
const base=live?'https://dimamoora.ru/qp':pathToFileURL(resolve('motion/Qubit.html')).href
const browser=await chromium.launch({channel:'chrome'})
const dir='dist/show'
if(proof)mkdirSync(dir,{recursive:true})
const errors=[]
async function verify(width,height,motion){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:motion?'no-preference':'reduce',hasTouch:width<500})
 p.setDefaultTimeout(20000)
 p.on('pageerror',e=>errors.push(String(e.message).slice(0,200)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,130))})
 const response=await p.goto(base,{waitUntil:'load',timeout:live?210000:45000})
 if(live){
  assert.equal(response.status(),200)
  assert.match(response.headers()['content-type'],/text\/html/)
  assert.equal(response.headers()['content-disposition'],'inline')
 }
 await p.evaluate(()=>document.fonts.ready)
 await p.waitForTimeout(330)
 assert.deepEqual(errors,[])
 assert.equal(await p.locator('section').count(),10)
 assert.equal(await p.locator('section[aria-hidden=false]').count(),1)
 assert.equal(await p.locator('section[aria-hidden=false] .title').textContent(),'Кубит')
 assert.equal(await p.locator('[data-resource]').count(),0,'All inline media parsed')
 assert.equal(await p.locator('.movie .play').isEnabled(),true,'Demo loaded')
 const cast=await p.locator('section .mascot').evaluateAll(nodes=>nodes.map(el=>el.dataset.mood))
 assert.equal(cast.length,10,'One Qubit per scene')
 assert.equal(new Set(cast).size,6,'Six original expressions')
 assert.deepEqual(cast.slice(7,9),['happy','focused'],'Demo and pilot')
 await p.mouse.wheel(0,1000)
 const pager=p.locator('nav.pager')
 const prev=pager.getByRole('button',{name:'Назад'})
 const next=pager.getByRole('button',{name:'Вперёд'})
 const current=()=>p.locator('section[aria-hidden=false]').getAttribute('aria-label')
 const still=(name)=>p.screenshot({path:dir+'/'+width+'-'+name+'.png'})
 for(let i=1;i<=10;i++){
  if(i>1){
   if(i===2||i===9)await next.click()
   else if(width<500)await p.touchscreen.tap(150,300)
   else if(i%2===0)await p.mouse.click(332,202)
   else await p.keyboard.press('ArrowRight')
   await p.waitForTimeout(300)
  }
  assert.equal(await current(),i+' из 10')
  assert.equal(await pager.locator('b').textContent(),String(i).padStart(2,'0'))
  assert.equal(await prev.isDisabled(),i===1)
  assert.equal(await next.isDisabled(),i===10)
  const actor=p.locator('section[aria-hidden=false] .mascot')
  assert.equal(await actor.count(),1)
  await actor.locator('img').evaluate(image=>image.decode())
  const pose=await actor.evaluate(node=>({
   moving:node.getAnimations({subtree:true}).length>0,
   animated:node.querySelector('img').src.startsWith('data:image/webp;'),
   width:node.offsetWidth
  }))
  assert.equal(pose.moving,motion,'Movement on '+i)
  assert.equal(pose.animated,motion,'Expression on '+i)
  assert.ok(pose.width>=82,'Mascot too small on '+i)
  const active=await p.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').length)
  if(motion)assert.ok(active>0,'Missing motion on '+i)
  if(i===8){
   const video=p.locator('.movie video')
   if(motion)await p.waitForFunction(()=>document.querySelector('.movie video').currentTime>0.15,undefined,{polling:100})
   assert.equal(await video.evaluate(v=>!v.paused),motion,'Demo playing on entry')
   await p.keyboard.press('d')
   await p.waitForFunction(expected=>document.querySelector('.movie video').paused===expected,motion,{polling:50})
   await p.keyboard.press('d')
   await p.waitForFunction(expected=>document.querySelector('.movie video').paused===expected,!motion,{polling:50})
   assert.equal(await current(),'8 из 10')
  }
  if(i===9)assert.ok(await p.locator('.movie video').evaluate(v=>v.paused))
  if(proof&&motion){
   if(width>500&&[2,3,4,5,6,7,8,9].includes(i)){
    await p.waitForTimeout(280)
    await still('step'+i)
   }
   await p.waitForTimeout(2070)
   await still(i)
  }
  if(!motion||proof){
   const problem=await p.evaluate(()=>{
    const section=document.querySelector('section[aria-hidden=false]')
    const b=section.getBoundingClientRect()
    const out=[]
    for(const n of section.querySelectorAll('.line>span,.shot,table,.mascot')){
     const r=n.getBoundingClientRect()
     if(!r.width)continue
     if(r.top<b.top-2||r.left<b.left-2||r.bottom>b.bottom+2||r.right>b.right+2)out.push(n.tagName+' cut')
     if(n.tagName==='IMG'&&!n.naturalWidth)out.push('media')
    }
    return out
   })
   if(problem.length)errors.push([width,i,problem])
  }
 }
 await p.waitForTimeout(520)
 assert.equal(await current(),'10 из 10')
 await prev.click()
 assert.equal(await current(),'9 из 10')
 await p.waitForTimeout(300)
 await p.keyboard.press('Home')
 assert.equal(await current(),'1 из 10')
 await p.waitForTimeout(510)
 await p.keyboard.press('End')
 assert.equal(await current(),'10 из 10')
 await p.waitForTimeout(2450)
 assert.equal(await p.locator('.exiting,.capture,[data-layer]').count(),0)
 assert.match(await p.locator('section.close .l2').textContent(),/^dimamoora.ru\/q$/)
 assert.deepEqual(errors,[])
 assert.equal(await p.locator('.pdfdemo').getAttribute('href'),'https://dimamoora.ru/qp#8')
 assert.equal(await p.locator('.close .l3 a').getAttribute('href'),'https://github.com/CancelTell/Qubit/issues')
 assert.doesNotMatch(await p.locator('main').textContent(),/Пятилетка|Команда №|Войнов|Остроухов|Назаров|Моор/)
 await p.evaluate(()=>{location.hash='8'})
 await p.waitForTimeout(330)
 assert.equal(await current(),'8 из 10','Jump to the MVP')
 if(!live&&width<500){
  await p.reload({waitUntil:'load'})
  await p.waitForTimeout(500)
  assert.equal(await current(),'8 из 10','Direct link on a fresh page')
  assert.equal(await p.locator('section[aria-hidden=false]').count(),1)
  await p.keyboard.press('Home')
  assert.equal(await current(),'1 из 10')
 }
 assert.deepEqual(errors,[])
 console.log(width,'PASS',motion?'motion':'reduced','10 slides, input, layout and cleanup')
 await p.close()
}
try{
 await Promise.all([verify(1280,720,true),verify(390,844,true),verify(1440,900,false)])
}finally{await browser.close()}
