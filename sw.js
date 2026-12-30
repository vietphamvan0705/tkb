/* Service Worker tối ưu tốc độ cho TKB All-in-One PWA (v283)
 * - HTML navigation: Network-first (timeout 1.8s) -> luôn nhận bản mới, mạng chậm lấy ngay cache
 * - Static assets có ?v=...: Cache-first trong kho bền vững (không bị xóa khi bump bản nhỏ) -> mở lại 0ms
 * - Static assets không có ?v=...: Stale-While-Revalidate
 */
const CACHE_NAME = 'tkb-allinone-pwa-v291';
const ASSET_CACHE_NAME = 'tkb-allinone-assets-v2';

self.addEventListener('install', (event) => {
  // Không pre-cache ồ ạt 30 file (~4.5MB) gây nghẽn băng thông lúc người dùng đang mở app
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.add(new Request('./index.html', { cache: 'reload' })).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== ASSET_CACHE_NAME && k.startsWith('tkb-allinone-'))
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

function fetchWithTimeout(req, ms) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('timeout'));
      }
    }, ms);
    fetch(req).then((res) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve(res);
      }
    }).catch((err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Chỉ xử lý tài nguyên cùng origin (không can thiệp API Google Apps Script / Google Fonts)
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/__')) return;

  const isHtmlNav = req.mode === 'navigate'
    || url.pathname.endsWith('/')
    || /\.html$/i.test(url.pathname);

  // 1) HTML (index.html, substitute.html): Network-first có timeout 1.8s, lỗi/chậm trả ngay cache
  if (isHtmlNav) {
    event.respondWith(
      fetchWithTimeout(new Request(req, { cache: 'no-cache' }), 1800)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            if (req.mode === 'navigate') {
              return caches.match('./index.html', { ignoreSearch: true });
            }
            return new Response('Offline', { status: 503, statusText: 'Offline' });
          })
        )
    );
    return;
  }

  // 2) File tĩnh có ?v=... (CSS, JS, icon, manifest): Cache-First chính xác theo ?v= -> mở lại tức thì 0ms
  const hasVersionQuery = /[?&]v=[^&]+/i.test(url.search);
  if (hasVersionQuery) {
    event.respondWith(
      caches.open(ASSET_CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res && res.ok) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          });
        })
      )
    );
    return;
  }

  // 3) Tài nguyên tĩnh khác (không có ?v=): Stale-While-Revalidate (trả ngay cache, cập nhật ngầm)
  event.respondWith(
    caches.open(ASSET_CACHE_NAME).then((cache) =>
      cache.match(req).then((cached) => {
        const netPromise = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || netPromise;
      })
    )
  );
});
