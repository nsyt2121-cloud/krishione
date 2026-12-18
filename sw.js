// Offline support: the app opens without internet; AI calls always go to the network.
const CACHE = 'krishione-v11';
const FILES = ['/', '/index.html', '/shim.js', '/login.js', '/manifest.webmanifest', '/icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  // only the app itself, fonts and the Firebase library files; never Firestore or sign-in traffic
  if (url.origin !== location.origin && !/(^|\.)gstatic\.com$/.test(url.hostname) && url.hostname !== 'fonts.googleapis.com') return;
  // newest version when online, saved copy when offline
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && true) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then(m => m || caches.match('/index.html'))));
});
