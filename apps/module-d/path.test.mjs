import test from 'node:test'
import assert from 'node:assert/strict'
import {createProvider} from './provider.mjs'
import {assistant} from './turn.mjs'
import './web/settings.js'
const owner={login:'admin',role:'admin'}
const base={conversationId:'same',message:'Тестирование и SQL',allowAI:true}
const state={jobs:[],events:[],companies:[]}
const mock=send=>createProvider({AI_PROVIDER:'codex',AI_ENABLED:'true'},send)
test('План Sol принимает только идентификаторы существующих заданий',async()=>{
  const run=(id,response)=>assistant('turn',{...base,screen:'practice',requestId:id},'plan',owner,state,
    mock(async data=>{assert.equal(data.screen,'practice');return response}))
  assert.deepEqual((await run('a','{"topics":["qa","sql"]}')).topics,['qa','sql'])
  assert.deepEqual((await run('b','{"topics":[]}')).topics,[])
  await assert.rejects(run('c','{"topics":["other"]}'),{code:503})
  await assert.rejects(run('d','{"topics":["qa","qa"]}'),{code:503})
  await assert.rejects(run('e','любой текст'),{code:503})
})
