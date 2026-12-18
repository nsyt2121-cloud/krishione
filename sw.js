// Offline support: the app opens without internet; AI calls always go to the network.
const CACHE = 'krishione-v32';
const FILES = ['/', '/index.html', '/shim.js', '/login.js', '/manifest.webmanifest', '/icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  // only the app itself, fonts and the Firebase library files; never Firestore or sign-in traffic
  if (url.origin !== location.origin && !/(^|\.)gstatic\.com$/.test(url.hostname) && url.hostname !== 'fonts.googleapis.com') return;
  // newest version when online; on a weak signal, the saved copy after 4 seconds (the download still finishes and updates the copy)
  const net = fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  });
  const saved = () => caches.match(e.request).then(m => m || (e.request.mode === 'navigate' ? caches.match('/index.html') : undefined));
  e.respondWith(new Promise(resolve => {
    let done = false; const give = r => { if (!done && r) { done = true; resolve(r); } };
    const tm = setTimeout(() => saved().then(give), 4000);
    net.then(r => { clearTimeout(tm); give(r); }, () => { clearTimeout(tm); saved().then(m => { if (m) give(m); else { done = true; resolve(Response.error()); } }); });
  }));
  e.waitUntil(net.catch(() => {}));
});
