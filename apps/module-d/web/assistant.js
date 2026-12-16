// One bounded, tab-local conversation. No HTML, credentials or profile data.
globalThis.QubitChat=(()=>{
  const key='qubit-dialog-v2'
  const limit=6
  const scope=s=>JSON.stringify([s.user?.login||null,!!s.demo])
  let entries=[], expiry=0, timer
  function arm(time){
    clearTimeout(timer)
    expiry=time
    timer=setTimeout(()=>resetDialog(),Math.max(1,time-Date.now()))
  }
  function clear(){
    entries=[]
    clearTimeout(timer)
    expiry=0
    try{sessionStorage.removeItem(key)}catch{}
  }
  function restore(s){
    entries=[]
    try{
      const data=JSON.parse(sessionStorage.getItem(key))
      if(!data||data.scope!==scope(s)||!Number.isFinite(data.expires)||data.expires<Date.now()){clear();return {}}
      arm(data.expires)
      entries=data.entries.slice(-limit).filter(e=>e.ai && typeof e.question==='string'&&typeof e.answer==='string')
      return QubitSearch.context(data.context)
    }catch{clear();return {}}
  }
  function save(s,context,question,result,requestId){
    const value={question:question.slice(0,500),answer:result.text.slice(0,1500),ai:result.mode==='ai',requestId}
    if(entries.at(-1)?.requestId===requestId)entries.pop()
    entries.push(value)
    entries=entries.slice(-limit)
    arm(Date.now()+1800000)
    try{
      sessionStorage.setItem(key,JSON.stringify({scope:scope(s),entries,context:QubitSearch.context(context),expires:expiry}))
    }catch{}
  }
  function recent(){
    return entries.filter(e=>e.ai).slice(-3).map(e=>({question:e.question.slice(0,300),answer:e.answer.slice(0,350)}))
  }
  function expire(){
    if(expiry&&expiry<=Date.now())resetDialog()
  }
  document.addEventListener('visibilitychange',expire)
  return {clear,restore,save,recent,expire,history:()=>entries.slice()}
})()
