// ===== 茶の湯みち Service Worker =====
// SW_VERSION: 2027-01-01a
// PWA「アプリにする（ホーム画面に追加）」を可能にし、オフラインでも遊べるようにする。
// 方針：ネット優先（常に最新を取得）＋失敗時はキャッシュへ退避。
// 訳（i18n/<言語>.js）は言語が多いので先に全部は取らず、開いた言語だけを取ったときにキャッシュする。
const CACHE = 'sado-v11';
const SHELL = ['./', './index.html', './i18n.js', './data.js', './art.js', './ruby.js', './bgm.js', './chakai.js', './app.js', './manifest.json',
               './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL).catch(function () {}); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    const keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k !== CACHE && k.indexOf('sado-') === 0; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return; 
  e.respondWith((async function () {
    try {
      const res = await fetch(req, { cache: 'no-store' });   // ネット優先＝常に最新
      const c = await caches.open(CACHE); c.put(req, res.clone());
      return res;
    } catch (_) {
      const cached = await caches.match(req);                // オフラインはキャッシュから
      return cached || caches.match('./index.html');
    }
  })());
});
