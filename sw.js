'use strict';
const CACHE = 'hayat-ink-pro-v31';
const ASSETS = ['./', './index.html', './style.css?v=31', './app.js?v=31', './ink.js?v=31', './report.js?v=31', './presence.js?v=31', './data.js?v=31', './pantone-data.js?v=31', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(ASSETS.map(u => c.add(u))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  // نتعامل فقط مع GET من نفس الأصل (الخطوط وسيرفر الـ AI يمرّون مباشرة)
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put('./index.html', copy)));
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }

  e.respondWith(caches.match(req).then(cached => {
    const net = fetch(req).then(res => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)));
      }
      return res;
    }).catch(() => cached);
    return cached || net;
  }));
});
