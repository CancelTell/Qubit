// Кэшируется только перечисленная оболочка. API никогда не попадает в Cache Storage.
const version='qubit-ui-v8-'+self.registration.scope
const shell=['/','/index.html','/ui.css','/fonts.css','/entry.js','/app.js','/assistant.js','/bridge.js','/search.js','/career.js','/settings.js','/preferences.js','/qubit.js','/connection.js',
 ...['happy','focused','thinking','unsure','listening','surprised'].flatMap(k=>['/'+k+'.png','/'+k+'.webp'])].map(path=>new URL(path.slice(1),self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin!==location.origin||e.request.method!=='GET')return
 const hit=shell.find(href=>new URL(href).pathname===u.pathname)
 if(!hit)return
 e.respondWith(fetch(e.request).catch(()=>caches.match(hit)))
})
