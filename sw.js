/* Service Worker cho TKB All-in-One PWA (Network-first, fallback Cache khi offline) */
const CACHE_NAME = 'tkb-allinone-pwa-v46';
const CORE_ASSETS = [
  './',
  './index.html',
  './substitute.html',
  './styles.css',
  './mobile-pwa.css',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './js/fet-parser.js',
  './js/sample-fet.js',
  './js/canvas-renderer.js',
  './js/zip-exporter.js',
  './js/docx-helper.js',
  './js/xlsx-helper.js',
  './js/excel-tkb-importer.js',
  './js/session-store.js',
  './js/sender-assistant.js',
  './js/tkb-bridge.js',
  './js/to-chuyen-mon.js',
  './js/proctoring.js',
  './js/tkb-editor-fet.js',
  './js/cloud-sync.js',
  './js/today-summary.js',
  './js/proc-mobile-view.js',
  './js/mobile-pwa.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        CORE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k.startsWith('tkb-allinone-pwa-'))
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim()).then(() =>
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => {
          try {
            client.postMessage({ type: 'TKB_SW_UPDATED', cacheName: CACHE_NAME });
          } catch (_) {}
        });
      })
    )
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Chỉ cache tài nguyên cùng origin (không cache API Google Apps Script / bên ngoài)
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/__')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        if (req.mode === 'navigate') {
          return caches.match('./index.html', { ignoreSearch: true });
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }))
  );
});
