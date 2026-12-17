import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,PORT:'3577',QUBIT_MODE:'test',AI_ENABLED:'true',AI_PROVIDER:'codex',QUBIT_DATA:':memory:'}})
await once(server.stdout,'data')
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const native of [false,true]){
    const p=await browser.newPage({viewport:native?{width:375,height:812}:{width:1280,height:800},reducedMotion:'reduce'})
    const errors=[]
    p.on('pageerror',err=>errors.push(err.message))
    if(native)await p.addInitScript(()=>{delete globalThis.ImageDecoder})
    let release
    const reply=new Promise(resolve=>{release=resolve})
    await p.route('**/v1/assistant/turn',async route=>{
      const {requestId}=route.request().postDataJSON()
      await reply
      await route.fulfill({json:{requestId,mode:'ai',text:'Ответ получен',cards:[],actions:[],emotion:'happy'}})
    })
    await p.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
    await p.goto('http://127.0.0.1:3577')
    await p.click('[data-a=guest]')
    const cube=p.locator('.hero qubit-agent')
    const wait=key=>p.waitForSelector('.hero qubit-agent[data-playing='+key+']',{timeout:8500})
    await wait('listening')
    await p.emulateMedia({reducedMotion:'no-preference'})
    await p.waitForFunction(()=>{
      const view=document.querySelector('.hero qubit-agent').shadowRoot.querySelector('img,canvas')
      return view?.tagName==='CANVAS'||view?.currentSrc.endsWith('.webp')||view?.currentSrc.startsWith('blob:')
    })
    await cube.evaluate(el=>{
      const check=document.createElement('canvas')
      check.width=check.height=48
      const ctx=check.getContext('2d',{willReadFrequently:true})
      const sample=()=>{
        const layers=el.shadowRoot.querySelectorAll('img,canvas')
        const view=layers[0]
        if(layers.length!==1||!view.getBoundingClientRect().width||getComputedStyle(view).opacity!=='1')el.gaps++
        else{
          ctx.clearRect(0,0,48,48)
          ctx.drawImage(view,0,0,48,48)
          const data=ctx.getImageData(0,0,48,48).data
          if(data[4*(24*48+24)+3]!==255)el.gaps++
          if(el.sequence.at(-1)!==el.dataset.playing){
            if(el.last){
              // A cut between different poses changes the silhouette, even at full opacity.
              let delta=0
              for(let i=3;i<data.length;i+=4)delta+=Math.abs(el.last[i]-data[i])/255
              el.maxCut=Math.max(el.maxCut,delta)
            }
            el.sequence.push(el.dataset.playing)
          }
          el.last=data
        }
        el.check=requestAnimationFrame(sample)
      }
      el.gaps=0
      el.maxCut=0
      el.sequence=[]
      sample()
    })
    if(!native)assert.equal(await cube.locator('canvas').count(),1)
    await p.waitForTimeout(300)
    await p.locator('#ask textarea').pressSequentially('SQL',{delay:45})
    await wait('focused')
    await p.waitForTimeout(300)
    await p.press('#ask textarea','Enter')
    await wait('thinking')
    await p.waitForTimeout(350)
    release()
    await p.waitForSelector('.turn .reply-author[data-emotion="happy"]')
    await wait('happy')
    // A second reply in the same pose must get its own full clip.
    await cube.evaluate(el=>{
      el.plays=[]
      const observer=new MutationObserver(()=>{
        el.plays.push(el.dataset.playing)
        if(el.dataset.playing==='listening')observer.disconnect()
      })
      observer.observe(el,{attributes:true,attributeFilter:['data-playing']})
      el.react('happy')
    })
    await p.waitForSelector('.hero qubit-agent[data-playing=listening]',{timeout:13000})
    assert.deepEqual(await cube.evaluate(el=>el.plays),['happy','listening'])
    await p.waitForTimeout(120)
    const result=await cube.evaluate(el=>{
      cancelAnimationFrame(el.check)
      return [el.gaps,el.sequence]
    })
    if(!native)assert.equal(await cube.locator('canvas').count(),1)
    assert.ok(await cube.evaluate(el=>el.maxCut<12),'Скачок контура на стыке кадров')
    assert.deepEqual(result,[0,['listening','focused','thinking','happy','listening']])
    await p.emulateMedia({reducedMotion:'reduce'})
    await p.waitForFunction(()=>document.querySelector('.hero qubit-agent').shadowRoot.querySelector('img')?.currentSrc.endsWith('.png'))
    assert.deepEqual(errors,[])
    console.log(native?'Мобильный экран без ImageDecoder':'Десктоп','· все переходы без пустых кадров')
    await p.close()
  }
}finally{
  await browser.close()
  server.kill()
}
