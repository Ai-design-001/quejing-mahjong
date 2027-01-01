/* 雀境麻将 · PWA Service Worker v5.1-r21
   - 网络优先：在线时总是拿最新 index / JS / CSS / 贴图数据；离线时才回退缓存
   - 安装容错：单个资源失败不影响其余资源与 SW 生效
   - 自动更新：skipWaiting + clients.claim + 页面 controllerchange 自动刷新
   - 缓存隔离：手机/通用 SW 不处理 /ipad/，两套 PWA 的缓存互不删除 */
const CACHE = 'quejing-mahjong-ipad-v5.1-r21';
const CACHE_PREFIX = 'quejing-mahjong-ipad-v5.1-';
const IS_IPAD = true;
const INDEX_URL = new URL('./index.html', self.registration.scope).href;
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
  // 不在 addAll 里因为一个资源失败而整体失败；能缓存的先缓存，其余按需网络加载
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(ASSETS.map(function (u) {
      return c.add(u).catch(function () { return null; });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) {
      // 只清理同一套 PWA 的旧缓存；不删除另一套（root ↔ /ipad/）的缓存
      return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE;
    }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function fetchWithTimeout(req, ms) {
  return new Promise(function (resolve, reject) {
    var done = false;
    var timer = setTimeout(function () {
      if (!done) { done = true; reject(new Error('network timeout')); }
    }, ms);
    fetch(req).then(function (r) {
      if (!done) { done = true; clearTimeout(timer); resolve(r); }
    }, function (err) {
      if (!done) { done = true; clearTimeout(timer); reject(err); }
    });
  });
}

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url;
  try { url = new URL(e.request.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  // 手机/通用 SW 的 scope 覆盖整个 /quejing-mahjong/（含 /ipad/）。iPad 有自己的 SW，
  // 根 SW 不碰 /ipad/ 的请求（让浏览器直接走网络 / iPad SW），也不把 /ipad/ 回退到根 index。
  if (!IS_IPAD && (url.pathname.indexOf('/ipad/') >= 0 || /\/ipad$/.test(url.pathname))) return;

  var isNav = e.request.mode === 'navigate' || /\/$/.test(url.pathname) || /\/index\.html$/.test(url.pathname);
  var net = fetchWithTimeout(e.request, isNav ? 4500 : 6000);
  e.respondWith(net.then(function (resp) {
    if (resp && resp.ok) {
      try {
        var cp = resp.clone();
        var key = isNav ? INDEX_URL : e.request;
        caches.open(CACHE).then(function (c) { c.put(key, cp); }).catch(function () {});
      } catch (err) { /* ignore */ }
    }
    return resp;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      if (isNav) return caches.match(INDEX_URL);
      return new Response('', { status: 503 });
    });
  }));
});
