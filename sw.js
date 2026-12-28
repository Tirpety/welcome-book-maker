// Welcome Book Maker offline cache – network first, cache fallback. my77jurf
const C="wbm-my77jurf";const CORE=["./","./sv/","./de/","./fr/","./es/","./it/","./nl/","./favicon.svg","./manifest.webmanifest"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);if(u.origin!==location.origin)return;
e.respondWith(fetch(r).then(res=>{if(res.ok&&!u.search){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==="navigate"?caches.match(u.pathname.startsWith("/sv/")?"./sv/":u.pathname.startsWith("/de/")?"./de/":u.pathname.startsWith("/fr/")?"./fr/":u.pathname.startsWith("/es/")?"./es/":u.pathname.startsWith("/it/")?"./it/":u.pathname.startsWith("/nl/")?"./nl/":"./"):undefined))))});
