import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,utimesSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {requireRoom,sweepPages,requestLimit,readBody} from './storage.mjs'

test('Бюджет учитывает доступные блоки, резерв и одновременно принятые данные',()=>{
  const free=()=>({bavail:10,bsize:1024})
  assert.doesNotThrow(()=>requireRoom('.',8192,2048,free))
  for(const n of [8193,10241,-1,Infinity]){
    assert.throws(()=>requireRoom('.',n,2048,free),{code:507})
  }
  assert.throws(()=>requireRoom('.',1,0,()=>{throw Error('private path')}),{code:507})
  assert.equal(requestLimit('v1/assistant/turn'),3860000)
  assert.ok(requestLimit('register')<=8192)
})

test('Лимит тела проверяется по UTF-8, включая пакеты неизвестной длины',async()=>{
  const stream=(parts,length)=>{
    const req=Readable.from(parts.map(str=>Buffer.from(str)))
    req.headers=length==null?{}:{'content-length':String(length)}
    return req
  }
  await assert.rejects(readBody(stream([],9000),'login'),{code:413})
  await assert.rejects(readBody(stream(['{"x":"','Я'.repeat(5000),'"}']),'login'),{code:413})
  assert.deepEqual(await readBody(stream(['{"x":"','Да','"}']),'login'),{x:'Да'})
})

test('Удаление по возрасту и объёму. Активный снимок и посторонние файлы защищены',t=>{
  const dir=mkdtempSync(join(tmpdir(),'pages-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const files=['active','old','new','recent'].map((_,i)=>'page-'+String(i).repeat(32)+'.png')
  for(const [i,name] of files.entries()){
    const f=join(dir,name)
    writeFileSync(f,'abc')
    utimesSync(f,100+i,100+i)
  }
  writeFileSync(join(dir,'keep.txt'),'keep')
  const active=new Set([join(dir,files[0])])
  sweepPages(dir,active,104000,9)
  assert.deepEqual(readdirSync(dir).sort(),['keep.txt',files[0],files[2],files[3]])
  sweepPages(dir,active,1000000,9)
  assert.deepEqual(readdirSync(dir).sort(),['keep.txt',files[0]])
})
