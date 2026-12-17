import test from 'node:test'
import assert from 'node:assert/strict'
import './web/settings.js'
import {assistant} from './turn.mjs'
import {samples} from './samples.mjs'

const state=()=>({jobs:samples,events:[],companies:[]})
function reply(requestId,patch,response){
  const turn={requestId,conversationId:'chat',allowAI:true,screen:'home',message:'Как мне учиться?',...patch}
  return assistant('turn',turn,'guest',state,{status:'configured',answer:async()=>JSON.stringify(response)})
}

test('Эмоция относится к ответу Кубита, а не к совпадению в каталоге',async()=>{
  for(const [emotion,patch,text] of [
    ['happy',{},'Поздравляю с первым проектом!'],
    ['unsure',{excerpt:'Заголовок'},'Можешь показать следующую строку?'],
    ['surprised',{message:'Что такое SQL?'},'Интересный факт о SQL.'],
    ['focused',{message:'SQL до 20 часов'},'Сравни требования.'],
  ]){
    const showCards=emotion==='focused'
    const result=await reply(emotion,patch,{text,emotion,showCards})
    assert.equal(result.emotion,emotion)
    assert.equal(result.text,text)
    assert.equal(result.cards.length>0,showCards)
  }
})

test('У ответа нет произвольных ссылок на эмоции или бесконечного ожидания',async()=>{
  for(const [i,emotion] of ['../other','thinking'].entries()){
    const result=await reply('case-'+i,{}, {text:'Продолжим.',emotion})
    assert.equal(result.emotion,'focused')
    assert.equal(result.text,'Продолжим.')
  }
})
