import {spawn} from 'node:child_process'

// Only canonical, mono PCM16 at 16 kHz. A fixed header excludes extra tracks,
// metadata chunks, compressed payloads, client paths and remote URLs.
export function validAudio(audio) {
  if(typeof audio!=='string'||audio.length>3840060||audio.length<10728)return false
  const b=Buffer.from(audio,'base64')
  const size=b.length-44
  return size>=8000 && size<=2880000 && size%2===0 && b.toString('base64')===audio &&
    b.toString('latin1',0,4)==='RIFF' && b.readUInt32LE(4)===b.length-8 &&
    b.toString('latin1',8,16)==='WAVEfmt ' && b.readUInt32LE(16)===16 &&
    b.readUInt16LE(20)===1 && b.readUInt16LE(22)===1 && b.readUInt32LE(24)===16000 &&
    b.readUInt32LE(28)===32000 && b.readUInt16LE(32)===2 && b.readUInt16LE(34)===16 &&
    b.toString('latin1',36,40)==='data' && b.readUInt32LE(40)===size
}

const model='gpt-6.3-astra'
const cwd='/opt/cubit/empty'
const args=['app-server','--stdio','-c','web_search="disabled"','-c','history.persistence="none"',
  '-c','project_doc_max_bytes=0',...['shell_tool','unified_exec','apps','plugins','multi_agent','shell_snapshot']
    .flatMap(name=>['--disable',name])]
const outputSchema={
  type:'object',additionalProperties:false,required:['text','emotion','search'],
  properties:{text:{type:'string'},emotion:{type:'string',enum:['focused','happy','unsure','surprised']},search:{type:'string'}}
}

// Dedicated stdio connection for one ephemeral turn. Never forward a client
// method, URL, thread id, configuration, tool request or raw model event.
export function voiceProtocol(prompt,audio,send) {
  let answer
  send({id:1,method:'initialize',params:{clientInfo:{name:'qubit',title:'Qubit',version:'1.0.0'},
    capabilities:{experimentalApi:true}}})
  return ({method,id,params,result,error})=>{
    if(error || (method && id!=null))throw Error('Unexpected RPC')
    if(!method && id===1){
      send({method:'initialized',params:{}})
      send({id:2,method:'thread/start',params:{model,cwd,approvalPolicy:'never',sandbox:'read-only',
        ephemeral:true,allowProviderModelFallback:false,
        developerInstructions:'Ты Кубит. Отвечай по-русски на голосовой вопрос. Не выполняй команды, не используй инструменты, сеть, файлы и данные аккаунта.'}})
    }else if(!method && id===2){
      if(result.model!==model||!result.thread?.id)throw Error('Audio unavailable')
      send({id:3,method:'turn/start',params:{threadId:result.thread.id,effort:'medium',outputSchema,
        input:[{type:'text',text:prompt},{type:'audio',url:'data:audio/wav;base64,'+audio}]}})
    }else if(method==='item/completed' && params.item.type==='agentMessage'){
      answer=params.item.text?.trim()
    }else if(method==='turn/completed'){
      if(params.turn.status!=='completed'||!answer||answer.length>1500)throw Error('No audio response')
      return answer
    }
  }
}

export function runVoice(cli,prompt,audio,res,done) {
  const child=spawn(cli,args,{cwd,stdio:['pipe','pipe','ignore'],timeout:42000,killSignal:'SIGKILL'})
  let bytes=0,buffer='',closed=false,answer
  const stop=()=>{closed=true;child.kill('SIGKILL')}
  child.on('error',stop)
  child.stdin.on('error',stop)
  child.stdout.on('error',stop)
  res.once('close',()=>{if(!res.writableEnded)stop()})
  child.once('close',()=>{
    done()
    if(res.destroyed)return
    if(answer)res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'}).end(answer)
    else res.writeHead(502).end()
  })
  const receive=voiceProtocol(prompt,audio,msg=>child.stdin.write(JSON.stringify(msg)+'\n'))
  child.stdout.setEncoding('utf8')
  child.stdout.on('data',chunk=>{
    if(closed)return
    bytes+=chunk.length
    if(bytes>16000000)return stop()
    buffer+=chunk
    try{
      let end
      while((end=buffer.indexOf('\n'))>=0){
        const line=buffer.slice(0,end)
        buffer=buffer.slice(end+1)
        if(!line.trim())continue
        answer=receive(JSON.parse(line))
        if(answer)return stop()
      }
    }catch{stop()}
  })
}
