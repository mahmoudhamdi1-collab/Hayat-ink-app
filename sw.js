const CACHE_NAME = 'hayat-ink-pro-v19';
const ASSETS = ['./', './index.html', './style.css?v=19', './app.js?v=19', './data.js', './manifest.json', './icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      // Use allSettled so it doesn't fail if one icon is missing
      .then(c => Promise.allSettled(ASSETS.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.url.includes('generativelanguage.googleapis.com')) return;

  if (req.mode === 'navigate') {
    // Network-first for HTML (ensures latest version)
    e.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE_NAME).then(c => c.put('./index.html', copy)));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Stale-while-revalidate for assets (CSS, JS, Images)
  e.respondWith(
    caches.match(req).then(cached => {
      const network = fetch(req).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE_NAME).then(c => c.put(req, copy)));
        }
        return res;
      }).catch(() => cached); // Fallback to cache if network fails
      
      return cached || network;
    })
  );
});
