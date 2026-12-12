const CACHE_NAME = 'hayat-ink-pro-v15'; // تحديث رقم النسخة لضمان تحميل الملفات الجديدة

const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './data.js',
    './manifest.json',
    './icon.png',
    './icon.png.PNG',
    './logo.png'
];

// 1. تثبيت الـ Service Worker وحفظ الملفات
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            console.log('Opened cache');
            return cache.addAll(ASSETS_TO_CACHE);
        })
    );
    self.skipWaiting(); // تفعيل النسخة الجديدة فوراً
});

// 2. حذف الكاش القديم عند التحديث
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
    self.clients.claim();
});

// 3. اعتراض الطلبات (لو النت مقطوع، هات من الكاش)
self.addEventListener('fetch', (event) => {
    // متعترضش طلبات الـ AI API
    if (event.request.url.includes('generativelanguage.googleapis.com')) {
        return;
    }

    event.respondWith(
        caches.match(event.request).then((response) => {
            if (response) {
                return response;
            }
            let fetchRequest = event.request.clone();
            return fetch(fetchRequest).then((response) => {
                if (!response || response.status !== 200 || response.type !== 'basic') {
                    return response;
                }
                let responseToCache = response.clone();
                caches.open(CACHE_NAME).then((cache) => {
                    cache.put(event.request, responseToCache);
                });
                return response;
            }).catch(() => {
                console.log('Offline and asset not in cache');
            });
        })
    );
});
