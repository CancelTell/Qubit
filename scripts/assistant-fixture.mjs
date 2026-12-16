// Browser tests only. Exercise the real turn handler without billing the live model.
import '../apps/module-d/web/settings.js'
import {assistant} from '../apps/module-d/turn.mjs'
export async function fixtureTurns(page){
  process.env.AI_USER_LIMIT='80'
  const session=crypto.randomUUID()
  const provider={status:'configured',answer:async job=>job.screen==='practice'
    ?JSON.stringify({topics:job.message.includes('JavaScript')?['qa','js']:[]})
    :job.cards.length?JSON.stringify({text:job.summary,showCards:true}):job.summary}
  await page.route('**/v1/assistant/turn',async route=>{
    const data=route.request().postDataJSON()
    const state=await page.evaluate(()=>({day:S.day,companies:S.companies,jobs:S.jobs,events:S.events,learning:S.learning}))
    const json=await assistant('turn',data,session,()=>state,provider)
    await route.fulfill({json})
  })
}
