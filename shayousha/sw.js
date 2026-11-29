// ===== 社用車よやく帳 Service Worker =====
// SW_VERSION: 2026-11-24a
// 目的：PWAとして「アプリにする（インストール）」を可能にする。
// アプリ本体（HTML/JS/CSS/JSON/manifest）は常にネットワークから最新を取得し、
// 古い版がキャッシュに残って壊れるのを防ぐ（オフライン対応はしない）。
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;
  if (/\.(html|js|css|json|webmanifest)$/.test(url.pathname) || url.pathname === '/' || /\/$/.test(url.pathname)) {
    e.respondWith(
      fetch(req, { cache: 'reload' }).catch(function () {
        return fetch(req).catch(function () { return new Response('', { status: 504 }); });
      })
    );
  }
});
