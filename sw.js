// A release becomes active only when its entire shell is available.
const VERSION = '4.3.1';
const PREFIX = 'vellum-ledger-v';
const CACHE = PREFIX + VERSION;
const assets = [
  './index.html', './manifest.webmanifest?v=4.3.1',
  ...['tokens', 'layout', 'components'].map(name => `./css/${name}.css?v=${VERSION}`),
  ...['app', 'backup', 'constants', 'database', 'finance', 'icons', 'parser', 'poster',
      'sheets', 'sound', 'store', 'views'].map(name => `./js/${name}.js?v=${VERSION}`),
  './icons/shore.svg', './icons/moonlake.svg', './icons/icon.svg', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'
];
const base = self.registration.scope;
const urls = new Set(assets.map(path => new URL(path, base).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'version') event.ports[0]?.postMessage(VERSION);
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(base)) return;
  const url = new URL(request.url);
  const index = new URL('index.html', base).href;
  // Never forward parameters from old quick-entry links during a controlled navigation.
  const document = request.mode === 'navigate' && [base, index].includes(url.origin + url.pathname);
  const key = document ? index : request.url;
  if (!urls.has(key)) return;
  event.respondWith((async () => {
    const cached = await caches.match(key, { cacheName: CACHE });
    return cached || fetch(key, { cache: 'no-cache', referrerPolicy: 'no-referrer' });
  })());
});
