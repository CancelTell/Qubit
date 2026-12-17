import {request} from 'node:http'

export const socketPath='/run/cubit-ai/answer.sock'

function askWorker(data, signal) {
  return new Promise((resolve,reject)=>{
    const req=request({socketPath,path:'/answer',method:'POST',signal,headers:{'Content-Type':'application/json'}},res=>{
      let text=''
      res.setEncoding('utf8')
      res.on('data',chunk=>{
        text+=chunk
        if(text.length>2000)res.destroy(Error('oversize'))
      })
      res.on('error',reject)
      res.on('end',()=>res.statusCode===200?resolve(text):reject(Object.assign(Error('unavailable'),{code:res.statusCode})))
    })
    req.on('error',reject)
    req.end(JSON.stringify(data))
  })
}

export function createProvider(env=process.env, send=askWorker) {
  const enabled=env.AI_ENABLED==='true' && env.AI_PROVIDER==='codex'
  let verified=false
  return {
    get status(){return verified?'verified':enabled?'configured':'disabled'},
    async answer(data, signal) {
      if(!enabled)throw Error('disabled')
      const text=await send(data,signal)
      if(typeof text!=='string'||!text.trim()||text.length>1500)throw Error('invalid')
      verified=true
      return text.trim()
    }
  }
}
