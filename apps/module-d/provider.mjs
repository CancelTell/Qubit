import {request} from 'node:http'

export const socketPath='/run/cubit-ai/answer.sock'
export const canUseSol = user => user?.role==='admin' && user.login==='admin'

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
      res.on('end',()=>res.statusCode===200?resolve(text):reject(Error('unavailable')))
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
    async answer(user, data, signal) {
      if(!enabled || !canUseSol(user))throw Error('disabled')
      const text=await send(data,signal)
      if(typeof text!=='string'||!text.trim()||text.length>1500)throw Error('invalid')
      verified=true
      return text.trim()
    }
  }
}
