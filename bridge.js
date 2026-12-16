// End-to-end encryption between Pages and the standalone demo process.
globalThis.QubitBridge=(()=>{
 const ec={name:'ECDH',namedCurve:'P-256'}
 const subtle=globalThis.crypto?.subtle
 async function channel(privateKey,peer){
   const pub=await subtle.importKey('jwk',peer,ec,false,[])
   const key=await subtle.deriveKey({name:'ECDH',public:pub},privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
   return {
     async seal(text){
       const iv=crypto.getRandomValues(new Uint8Array(12))
       const data=await subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(text))
       return btoa(String.fromCharCode(...iv,...new Uint8Array(data)))
     },
     async open(cipher){
       const bytes=Uint8Array.from(atob(cipher),c=>c.charCodeAt(0))
       return new TextDecoder().decode(await subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12)))
     }
   }
 }
 async function ask({url,key},message,signal){
   if(!subtle)throw Error('secure-context')
   const pair=await subtle.generateKey(ec,true,['deriveKey'])
   const session=await channel(pair.privateKey,key)
   const peer=await subtle.exportKey('jwk',pair.publicKey)
   const cipher=await session.seal(JSON.stringify({message,allowAI:true,time:Date.now()}))
   const r=await fetch(url+'/answer',{method:'POST',signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
     headers:{'Content-Type':'text/plain',...(url.includes('pinggy')?{'X-Pinggy-No-Screen':'true'}:{})},body:JSON.stringify({peer,cipher})})
   if(!r.ok)throw Error(String(r.status))
   return session.open((await r.json()).cipher)
 }
 return {ask,channel}
})()
