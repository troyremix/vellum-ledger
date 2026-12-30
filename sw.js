/* ==========================================================================
   VELLUM · 素笺 — Network-First Offline-Capable Service Worker (v2.4)
   Always fetches fresh GitHub Pages release when online; serves cache offline.
   ========================================================================== */

const CACHE_NAME = 'vellum-ledger-v2.5';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './js/constants.js',
  './js/sound.js',
  './js/parser.js',
  './js/store.js',
  './js/poster.js',
  './js/views.js',
  './js/app.js',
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
