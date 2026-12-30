/* ==========================================================================
   VELLUM · 素笺 — Network-First Offline-Capable Service Worker (v2.4)
   Always fetches fresh GitHub Pages release when online; serves cache offline.
   ========================================================================== */

const CACHE_NAME = 'vellum-ledger-v3.2';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest?v=3.2',
  './css/tokens.css?v=3.2',
  './css/layout.css?v=3.2',
  './css/components.css?v=3.2',
  './js/constants.js?v=3.2',
  './js/sound.js?v=3.2',
  './js/parser.js?v=3.2',
  './js/store.js?v=3.2',
  './js/poster.js?v=3.2',
  './js/views.js?v=3.2',
  './js/app.js?v=3.2',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first so iPhone Home Screen PWA automatically gets new deploys when online
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          const cacheKey = req.mode === 'navigate' ? './index.html' : req;
          caches.open(CACHE_NAME).then((c) => c.put(cacheKey, clone));
        }
        return res;
      })
      .catch(() => caches.match(req.mode === 'navigate' ? './index.html' : req))
  );
});
