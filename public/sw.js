// Never store authenticated responses, shared resumes, API results or form data.
const cacheName="resumecraft-shell-1"
self.addEventListener("install",ev=>ev.waitUntil(caches.open(cacheName).then(c=>c.addAll(["/offline.html","/logo.svg"]))))
self.addEventListener("fetch",ev=>{
 if(ev.request.mode!=="navigate"||ev.request.method!=="GET"||new URL(ev.request.url).origin!==self.location.origin)return
 ev.respondWith(fetch(ev.request).catch(()=>caches.match("/offline.html")))
})
