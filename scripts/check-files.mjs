import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {snapshot} from '../apps/module-d/materials.mjs'
import {deflateRawSync,crc32} from 'node:zlib'

// Generate a small document in memory without putting real attachments in the repo.
function office(name,xml){
  const filename=Buffer.from(name),raw=Buffer.from(xml),data=deflateRawSync(raw)
  const head=Buffer.alloc(30),entry=Buffer.alloc(46),end=Buffer.alloc(22)
  head.writeUInt32LE(0x04034b50)
  head.writeUInt16LE(20,4)
  head.writeUInt16LE(8,8)
  head.writeUInt32LE(crc32(raw),14)
  head.writeUInt32LE(data.length,18)
  head.writeUInt32LE(raw.length,22)
  head.writeUInt16LE(filename.length,26)
  entry.writeUInt32LE(0x02014b50)
  head.copy(entry,6,4)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(1,8)
  end.writeUInt16LE(1,10)
  end.writeUInt32LE(entry.length+filename.length,12)
  end.writeUInt32LE(head.length+filename.length+data.length,16)
  return Buffer.concat([head,filename,data,entry,filename,end])
}
const server=spawn(process.execPath,['apps/module-d/server.mjs'],{env:{...process.env,PORT:'3577',
  QUBIT_MODE:'test',AI_ENABLED:'true',AI_PROVIDER:'codex',QUBIT_DATA:':memory:'}})
await once(server.stdout,'data')
const browser=await chromium.launch({channel:'chrome'})
try{
  const sheet=await browser.newPage()
  await sheet.setContent('<p>First paragraph</p><p style="break-before:page">Second page</p>')
  const pdf=await sheet.pdf()
  const photo=await sheet.screenshot({type:'jpeg'})
  await sheet.close()
  for(const width of [1366,320]){
    const p=await browser.newPage({viewport:{width,height:760},reducedMotion:'reduce',serviceWorkers:'block'})
    p.setDefaultTimeout(5800)
    const turns=[],errors=[]
    p.on('pageerror',err=>errors.push(err.message))
    await p.route('**/v1/assistant/turn',async route=>{
      const body=route.request().postDataJSON()
      turns.push(body)
      await route.fulfill({json:{requestId:body.requestId,mode:'ai',text:'Ответ',cards:[],actions:[],emotion:'happy'}})
    })
    await p.addInitScript(()=>localStorage.setItem('qubit-visited','1'))
    await p.goto('http://127.0.0.1:3577/')
    await p.click('[data-a=guest]')
    await p.waitForSelector('#app:not([inert]) #ask')
    const pick=async (name,buffer,mimeType='application/octet-stream')=>{
      await p.click('[data-studio=tools]')
      const [selected]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-input=file]')])
      await selected.setFiles({name,buffer,mimeType})
    }
    const send=async ()=>{
      const n=turns.length
      await p.waitForSelector('.studio-attachment')
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await p.click('#ask [type=submit]')
      await p.waitForFunction(count=>document.querySelectorAll('#answer .note').length>count,n)
      assert.equal(turns.length,n+1)
      assert.ok(!JSON.stringify(turns.at(-1)).includes('Личный'))
      return turns.at(-1)
    }
    await pick('Личный.docx',office('word/document.xml','<w:document xmlns:w="urn:test"><w:p><w:r><w:t>Омск 827</w:t></w:r></w:p></w:document>'))
    assert.match((await send()).excerpt,/Омск 827/)
    await pick('Личный.pptx',office('ppt/slides/slide1.xml','<p:sld xmlns:p="a" xmlns:a="b"><a:p><a:r><a:t>Проект 154</a:t></a:r></a:p></p:sld>'))
    assert.match((await send()).excerpt,/Проект 154/)
    await pick('Личный.xlsx',office('xl/worksheets/sheet1.xml','<worksheet><row><c r="B5"><v>2500</v></c></row></worksheet>'))
    assert.match((await send()).excerpt,/B5 2500/)
    await pick('Личный.odt',office('content.xml','<d xmlns:text="b"><text:p>Тема 345</text:p></d>'))
    assert.match((await send()).excerpt,/Тема 345/)
    await pick('Личный.pdf',pdf,'application/pdf')
    assert.match((await send()).excerpt,/First paragraph[\s\S]+Second page/)
    await pick('Личный.jpg',photo,'image/jpeg')
    assert.ok(snapshot((await send()).image))
    const inject=async type=>p.evaluate(type=>{
      const transfer=new DataTransfer()
      transfer.items.add(new File(['Число,год\n75,2026'],'Личный.csv',{type:'text/csv'}))
      const event=type==='drop'?new DragEvent(type,{dataTransfer:transfer,bubbles:true}):
        new ClipboardEvent(type,{clipboardData:transfer,bubbles:true})
      document.querySelector('#ask textarea').dispatchEvent(event)
    },type)
    await inject('paste')
    await p.click('[data-studio=detach]')
    assert.equal(await p.locator('.studio-attachment').count(),0)
    await inject('drop')
    assert.match((await send()).excerpt,/75,2026/)
    await pick('Личный.txt',Buffer.from('А'.repeat(25555)))
    await p.waitForSelector('.studio-attachment')
    assert.match(await p.locator('.studio-attachment').innerText(),/фрагмент/i)
    assert.equal((await send()).excerpt.length,24000)
    await pick('Личный.txt',Buffer.from('А'.repeat(24000)+'Последний блок'))
    await p.click('.inspect-file')
    await p.click('[aria-label="Следующий фрагмент"]')
    await p.click('#use-fragment')
    assert.equal((await send()).excerpt,'Последний блок')
    await pick('Личный.docx',Buffer.from('broken'))
    await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('прочитать документ'))
    assert.equal(await p.locator('.studio-attachment').count(),0)
    await p.evaluate(()=>Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      throw new DOMException('Denied','NotAllowedError')
    }}))
    await p.click('[data-input=mic]')
    await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('доступа к микрофону'))
    assert.equal(turns.length,9)
    assert.deepEqual(errors,[])
    console.log(width,'DOCX, PPTX, XLSX, ODT, PDF, JPEG, CSV, TXT, вставка, перетаскивание и отмена проверены')
    await p.close()
  }
}finally{
  await browser.close()
  server.kill()
}
