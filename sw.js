/* Service Worker cho TKB All-in-One PWA (Network-first, nhẹ khi cài bản mới, fallback Cache khi offline) */
const CACHE_NAME = 'tkb-allinone-pwa-v235';
const CORE_ASSETS = [
  './',
  './index.html',
  './substitute.html',
  './styles.css',
  './mobile-pwa.css',
  './manifest.json',
  './apple-touch-icon.png',
  './icons/school-logo.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/canvas-renderer.js',
  './js/cloud-sync.js',
  './js/docx-helper.js',
  './js/excel-tkb-importer.js',
  './js/fet-parser.js',
  './js/mobile-pwa.js',
  './js/monthly-report.js',
  './js/sub-log-portal.js',
  './js/proc-mobile-view.js',
  './js/proctoring.js',
  './js/sample-fet.js',
  './js/sender-assistant.js',
  './js/session-store.js',
  './js/tkb-bridge.js',
  './js/tkb-editor-fet.js',
  './js/to-chuyen-mon.js',
  './js/today-summary.js',
  './js/xlsx-helper.js',
  './js/zip-exporter.js'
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

  const isStaticAsset = req.mode === 'navigate'
    || /\.(?:html|css|js|json|webmanifest)$/i.test(url.pathname)
    || url.pathname.endsWith('/');
  const netReq = isStaticAsset
    ? new Request(req, { cache: 'no-cache' })
    : req;

  event.respondWith(
    fetch(netReq)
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
