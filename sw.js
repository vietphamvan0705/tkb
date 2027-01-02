/* Service Worker tối ưu tốc độ & an toàn cho TKB All-in-One PWA (v300)
 * - File có ?v=... (gồm CSS, JS, icon, manifest và substitute.html?v=...): Cache-first theo đúng ?v= -> mở lại 0ms
 * - Trang chính index.html: Network-first (chỉ timeout 2.2s khi ĐÃ có bản cache dự phòng; chưa có cache thì luôn chờ tải xong)
 * - Không bao giờ fallback index.html vào trong iframe (tránh kẹt tab Dạy thay)
 */
const CACHE_NAME = 'tkb-allinone-pwa-v458';
const ASSET_CACHE_NAME = 'tkb-allinone-assets-v458';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const htmlCache = await caches.open(CACHE_NAME);
        const res = await fetch(new Request('./index.html', { cache: 'reload' }));
        if (res && res.ok) {
          const htmlText = await res.clone().text();
          await htmlCache.put('./index.html', res);
          // Tự động precache CSS + 2 file JS lõi màn hình Hôm nay đang gắn ?v= trong index.html để mở app tức thì 0ms khi mạng yếu
          const cssLinks = [...htmlText.matchAll(/href="((?:styles|mobile-pwa)\.css\?v=[^"]+)"/g)].map((m) => './' + m[1]);
          const coreJsLinks = [...htmlText.matchAll(/src="(js\/(?:mobile-pwa|today-summary)\.js\?v=[^"]+)"/g)].map((m) => './' + m[1]);
          const coreAssets = [...cssLinks, ...coreJsLinks];
          if (coreAssets.length) {
            const assetCache = await caches.open(ASSET_CACHE_NAME);
            await Promise.all(coreAssets.map((u) => assetCache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
          }
        }
      } catch (_) {}
      await self.skipWaiting();
    })()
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

  const hasVersionQuery = /[?&]v=[^&]+/i.test(url.search);
  const isTopDocNav = req.mode === 'navigate' && req.destination !== 'iframe'
    && (url.pathname.endsWith('/') || /\/index\.html$/i.test(url.pathname));

  // 1) File có ?v=... (CSS, JS, icon, manifest, substitute.html?v=...): Cache-First chính xác theo ?v=
  if (hasVersionQuery && !isTopDocNav) {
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

  // 2) Trang chính index.html hoặc HTML không có ?v=...: Network-first
  // Chỉ áp dụng timeout 2.2s nếu ĐÃ có sẵn bản cache; nếu chưa có cache thì luôn đợi mạng tải trọn vẹn!
  if (isTopDocNav || /\.html$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const netReq = new Request(req, { cache: 'no-cache' });
        const netPromise = (cached ? fetchWithTimeout(netReq, 2200) : fetch(netReq))
          .then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
            }
            return res;
          });
        return netPromise.catch(() => {
          if (cached) return cached;
          if (isTopDocNav) {
            return caches.match('./index.html', { ignoreSearch: true });
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        });
      })
    );
    return;
  }

  // 3) Tài nguyên tĩnh khác (không có ?v=): Stale-While-Revalidate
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
