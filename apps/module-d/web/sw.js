// Кэшируется только перечисленная оболочка. API никогда не попадает в Cache Storage.
const version='qubit-ui-v3'
const shell=['/','/index.html','/ui.css','/fonts.css','/entry.js','/app.js','/assistant.js','/search.js','/career.js','/settings.js','/preferences.js','/qubit.js','/connection.js',
 ...['happy','focused','thinking','unsure','listening','surprised'].flatMap(k=>['/'+k+'.png','/'+k+'.webp'])]
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin!==location.origin||!shell.includes(u.pathname)||e.request.method!=='GET')return
 e.respondWith(fetch(e.request).catch(()=>caches.match(u.pathname)))
})
