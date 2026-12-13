const CACHE_NAME='venciditos-local-v411-clear-month-history-20261213';
const ASSETS=['./','./index.html','./styles-310.css','./styles-400.css','./app-310.js','./excel.js','./catalog.json','./manifest.json','./icon.svg','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(ASSETS.map(a=>new Request(a,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('venciditos-local-')&&k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith((async()=>{const c=await caches.open(CACHE_NAME);if(e.request.mode==='navigate'){return await c.match('./index.html')||fetch(e.request);}return await c.match(e.request,{ignoreSearch:true})||fetch(e.request);})());});
