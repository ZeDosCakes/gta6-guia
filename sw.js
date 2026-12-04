const CACHE = 'gta6-v41';
const SHELL = ['./shim.js','./data/checklist.json','./data/itens.json','./data/guias.json','./data/videos.json','./data/mapa.json','./','./index.html','./app.css?v=41','./app.js?v=41','./mapa.css?v=41','./mapa.js?v=41','./missoes.js?v=41','./manifest.json','./icon.svg','./icon-180.png','./icon-512.png','./mapa-referencia.json','./mapa-zonas.json'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()).catch(()=>self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k!==CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.pathname.startsWith('/api/')) {
    e.respondWith(fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(()=>{});
      return r;
    }).catch(() => caches.match(e.request)));
    return;
  }
  const estatico = /\/(tiles-gtadb|vendor)\//.test(u.pathname) || /\.(png|svg|jpg)$/.test(u.pathname);
  if (estatico) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok && u.origin === location.origin) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(()=>{}); }
      return r;
    })));
    return;
  }
  // código da app (html/js/css/json): rede primeiro, cache só se estiver offline
  e.respondWith(fetch(e.request, {cache:'no-store'}).then(r => {
    if (r.ok && u.origin === location.origin) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(()=>{}); }
    return r;
  }).catch(() => caches.match(e.request).then(h => h || caches.match('./index.html'))));
});
