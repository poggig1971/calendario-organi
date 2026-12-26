importScripts('config.js');
const CACHE = 'organi-2', FILE = ['./', 'index.html', 'stile.css', 'config.js', 'app.js', 'manifest.webmanifest', 'icona-192.png', 'icona-180.png', 'logo.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
// Prima la rete, poi la copia salvata: gli aggiornamenti del sito arrivano subito e l'app si apre anche senza linea
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
function token() {
  return new Promise(ok => {
    const r = indexedDB.open('organi', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('dati');
    r.onerror = () => ok(null);
    r.onsuccess = () => { const g = r.result.transaction('dati').objectStore('dati').get('token'); g.onsuccess = () => ok(g.result || null); g.onerror = () => ok(null); };
  });
}
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let a = { titolo: 'Agenda aggiornata', testo: 'Aprire l\'app per i dettagli.', idEvento: '' };
    try {
      const t = await token(), stop = new AbortController(); setTimeout(() => stop.abort(), 12000);
      if (t) { const r = await (await fetch(self.APP_API, { method: 'POST', body: JSON.stringify({ azione: 'avviso', token: t }), signal: stop.signal })).json(); if (r.ok) a = r; }
    } catch (x) { /* senza risposta resta il testo generico */ }
    await self.registration.showNotification(a.titolo, { body: a.testo, icon: 'icona-192.png', tag: 'agenda', renotify: true, data: a.idEvento || '' });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const u = './' + (e.notification.data ? '#' + encodeURIComponent(e.notification.data) : '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l[0] ? l[0].focus().then(c => c.postMessage({ apri: e.notification.data || '' })) : self.clients.openWindow(u)));
});
