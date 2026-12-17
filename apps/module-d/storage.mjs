import {statfsSync, readdirSync, lstatSync, unlinkSync} from 'node:fs'
import {join as joinPage} from 'node:path'

export const MiB=1024*1024
export const pageReserve=64*MiB, dataReserve=256*MiB
export const pages='/run/cubit-ai/pages'
export function requireRoom(path,bytes,reserve,stat=statfsSync){
  try{
    // bavail excludes blocks reserved for the system. Never expose the mount or budget.
    const {bavail,bsize}=stat(path)
    if(Number.isSafeInteger(bytes)&&bytes>=0&&bytes+reserve<=bavail*bsize)return
  }catch{}
  throw Object.assign(Error('Недостаточно места для обработки. Попробуйте позже.'),{code:507})
}

export function requestLimit(path){
  if(path==='v1/assistant/turn')return 3860000
  if(path==='import'||path==='preview')return 4000000
  if(path==='edit'||path==='reject')return 65536
  if(path==='v1/preview')return 400000
  return 8192
}

let inflight=0
export async function readBody(req,path,dataDir){
  const cap=requestLimit(path)
  const size=Number(req.headers['content-length']??cap)
  const reject=(code,message)=>{throw Object.assign(Error(message),{code})}
  if(!Number.isSafeInteger(size)||size<0||size>cap)reject(413,'Превышен размер запроса')
  if(inflight+size>24*MiB || process.availableMemory()<32*MiB+size*5)
    reject(503,'Сервер занят. Попробуйте позже.')
  if(dataDir&&(size>8192||['import','preview','edit','register','v1/confirm','v1/assistant/turn'].includes(path))){
    requireRoom(dataDir,inflight+size,dataReserve)
    if(path==='v1/assistant/turn'&&process.platform==='linux')requireRoom('/run',inflight+size,pageReserve)
  }
  inflight+=size
  try{
    let count=0
    const chunks=[]
    for await(const part of req.iterator({destroyOnReturn:false})){
      count+=part.length
      if(count>size)reject(413,'Превышен размер запроса')
      chunks.push(part)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  }finally{inflight-=size}
}

// Private tmpfs, no client filenames. Never follow links or touch other directories.
export function sweepPages(dir,active,now=Date.now(),limit=8*MiB){
  const files=[]
  let total=0
  for(const name of readdirSync(dir)){
    if(!/^page-[a-f0-9]{32}\.png$/.test(name))continue
    const path=joinPage(dir,name)
    const stat=lstatSync(path,{throwIfNoEntry:false})
    if(!stat?.isFile())continue
    total+=stat.size
    if(!active.has(path))files.push({path,mtime:stat.mtimeMs,size:stat.size})
  }
  for(const item of files.sort((a,b)=>a.mtime-b.mtime)){
    if(total<=limit && now-item.mtime<60000)break
    unlinkSync(item.path)
    total-=item.size
  }
  if(total>limit)throw Object.assign(Error('Недостаточно места'),{code:507})
}
