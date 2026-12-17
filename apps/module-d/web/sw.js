// Кэшируется только перечисленная оболочка. API никогда не попадает в Cache Storage.
const version='qubit-ui-v54-'+self.registration.scope
const shell=['/','/index.html','/ui.css','/motion.css','/layout.css','/studio.css','/routes.js','/studio.js','/desk.css','/desk.js','/documents.js','/voice.js','/inputs.js','/paper.js','/pdf-view.js','/pdf-worker.js','/motion.js','/fonts.css','/entry.js','/app.js','/icons.js','/assistant.js','/search.js','/path.js','/learning.js','/career.js','/portfolio.css','/portfolio.js','/resume.js','/pdf-create.js','/cv-sans.ttf','/cv-sans-bold.ttf','/cv-serif.ttf','/cv-serif-bold.ttf','/settings.js','/preferences.js','/picker.js','/qubit.js','/connection.js',
 ...['happy','focused','thinking','unsure','listening','surprised'].flatMap(k=>['/'+k+'.png','/'+k+'.webp'])].map(path=>new URL(path.slice(1),self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const names=await caches.keys()
 for(const name of names)if(name!==version&&/^qubit-ui-v\d+-/.test(name)&&name.endsWith('-'+self.registration.scope))await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin!==location.origin||e.request.method!=='GET')return
 const hit=shell.find(href=>new URL(href).pathname===u.pathname)
 if(!hit)return
 // Secondary panes reuse this release's installed shell. API calls never enter this path.
 if(u.searchParams.get('pane')==='1'){
   e.respondWith(caches.match(hit,{cacheName:version}).catch(()=>null).then(response=>response||fetch(e.request)))
   return
 }
 e.respondWith(fetch(e.request).catch(()=>caches.match(hit)))
})
