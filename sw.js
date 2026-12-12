const CACHE_NAME = 'hayat-ink-pro-v16'; // تم تحديث الإصدار لإجبار المتصفح على التحديث

const ASSETS_TO_CACHE = [
    './', './index.html', './style.css', './app.js', './data.js', './manifest.json', './icon.png', './icon.png.PNG', './logo.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE)));
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(caches.keys().then((cacheNames) => Promise.all(
        cacheNames.map((cacheName) => { if (cacheName !== CACHE_NAME) return caches.delete(cacheName); })
    )));
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    if (event.request.url.includes('generativelanguage.googleapis.com')) return;
    event.respondWith(caches.match(event.request).then((response) => {
        if (response) return response;
        return fetch(event.request).then((res) => {
            if (!res || res.status !== 200 || res.type !== 'basic') return res;
            let resClone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
            return res;
        });
    }));
});
