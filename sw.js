/* 오운완 service worker: always tries the network first so updates show up right away; falls back to the saved copy offline */
const CACHE = 'ounwan-v7.31.1';
const SHELL = ['./', 'index.html', 'styles.css', 'data.js', 'anatomy.js', 'js/core.js', 'js/native.js', 'js/ui.js', 'js/view-workout.js', 'js/view-records.js', 'js/analysis.js', 'js/view-analysis.js', 'js/view-body.js', 'js/settings.js', 'js/actions.js', 'js/init.js', 'manifest.webmanifest',
  'icons/icon-192.png?v=72', 'icons/icon-512.png?v=72', 'icons/apple-touch-icon.png?v=72', 'capacitor.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // give a slow network 4 seconds before using the saved copy (OCR data files get longer: they are large)
      const big = /\/tess\//.test(req.url);
      const res = await Promise.race([fetch(req, { cache: 'no-cache' }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), big ? 60000 : 4000))]);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(req, { ignoreSearch: true })) || (await cache.match('index.html')) || Response.error();
    }
  })());
});
