/* 雀境麻将 · PWA Service Worker（仅在 http/https 下注册；file:// 直接打开不走这里） */
const CACHE = 'quejing-mahjong-ipad-v5.1-r10';
const ASSETS = [
  './index.html',
  './css/style.css',
  './js/vendor/three.min.js',
  './js/vendor/OrbitControls.js',
  './js/engine.js',
  './js/sichuan-engine.js',
  './js/tiles-data.js',
  './js/tile-art.js',
  './js/sound.js',
  './js/replays-data.js',
  './js/scene.js',
  './js/app.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './manifest.webmanifest'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (resp) {
        try {
          if (resp && resp.ok && new URL(e.request.url).origin === self.location.origin) {
            var cp = resp.clone();
            caches.open(CACHE).then(function (c) { c.put(e.request, cp); });
          }
        } catch (err) { /* ignore */ }
        return resp;
      }).catch(function () {
        if (e.request.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 503 });
      });
    })
  );
});
