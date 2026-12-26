/**
 * PWA & Tối ưu giao diện Điện thoại cho TKB All-in-One
 * - Đăng ký Service Worker (chỉ chạy trên Web/HTTPS/GitHub Pages, không can thiệp bản .exe)
 * - Thanh điều hướng dưới gọn cho màn hình ĐT (TKB, Dự giờ, Trực ban, Dạy thay, Thêm)
 * - Nút Chia sẻ ảnh TKB trực tiếp sang Zalo/App khác bằng Web Share API
 */
(function (global) {
  'use strict';

  let _deferredInstallPrompt = null;

  function isDesktopExe() {
    return !!global.__FET_DESKTOP_BRIDGE__;
  }

  const SEEN_SW_KEY = 'tkb_pwa_seen_cache_v1';
  const WEB_UI_VERSION = 'v103';
  global.MobilePwaVersion = WEB_UI_VERSION;

  // ==================== BỘ LƯU & CHIA SẺ FILE / ẢNH CHUẨN IPHONE & ANDROID (KHÔNG HIỆN HỘP THOẠI WINDOWS) ====================
  function isIOSDevice() {
    const ua = (navigator && navigator.userAgent) || '';
    const plat = (navigator && navigator.platform) || '';
    return /iPad|iPhone|iPod/i.test(ua) || (plat === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  }

  function isStandalonePwaMode() {
    try {
      if (global.navigator && global.navigator.standalone === true) return true;
      if (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (_) {}
    return false;
  }

  function isMobileBrowserEnv() {
    if (isDesktopExe()) return false;
    const ua = (navigator && navigator.userAgent) || '';
    return isIOSDevice() || /Android|Mobile|iPhone|iPad/i.test(ua) || (typeof global.innerWidth === 'number' && global.innerWidth <= 900);
  }

  function sanitizeMobileFilename(filename) {
    return String(filename || 'file.dat').replace(/[\\/:*?"<>|]+/g, '-').replace(/_+/g, '-').trim() || 'file.dat';
  }

  function dataUrlToFileSync(dataUrl, filename, fallbackMime) {
    const safeName = sanitizeMobileFilename(filename);
    const parts = String(dataUrl || '').split(',');
    const header = parts[0] || '';
    const b64 = parts[1] || '';
    const m = header.match(/data:([^;]+);/i);
    const mime = (m && m[1]) || fallbackMime || 'image/png';
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    try {
      return new File([bytes], safeName, { type: mime });
    } catch (_) {
      return new Blob([bytes], { type: mime });
    }
  }

  function canvasToFileSync(canvas, filename, mime) {
    const m = mime || 'image/png';
    const dataUrl = canvas.toDataURL(m);
    const file = dataUrlToFileSync(dataUrl, filename, m);
    return { dataUrl, file };
  }

  function triggerNativeAnchorDownload(blobOrUrl, filename) {
    const safeName = sanitizeMobileFilename(filename);
    const isStrUrl = typeof blobOrUrl === 'string';
    const url = isStrUrl ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (!isStrUrl) setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 2500);
  }

  async function shareFileSync(file, title) {
    if (!file || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return 'unsupported';
    }
    try {
      if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
        return 'unsupported';
      }
    } catch (_) {
      return 'unsupported';
    }
    try {
      await navigator.share({ files: [file], title: title || file.name || 'TKB All-in-One' });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'aborted';
      return 'unsupported';
    }
  }

  function showIosLongPressImageSheet(dataUrlOrBlob, filename, title, prebuiltFile) {
    const safeName = sanitizeMobileFilename(filename || 'TKB.png');
    document.getElementById('mpSaveImageSheet')?.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'mpSaveImageSheet';
    backdrop.className = 'mp-save-img-backdrop thc-personal-modal';
    backdrop.innerHTML = `
      <div class="mp-save-img-card" role="dialog" aria-modal="true" aria-label="${title || 'Lưu ảnh về điện thoại'}">
        <div class="mp-save-img-head">
          <strong>🖼️ ${title || 'Lưu ảnh về điện thoại'}</strong>
          <button type="button" class="thc-pm-close" id="btnCloseMpSaveImg" aria-label="Đóng">✕</button>
        </div>
        <div class="mp-save-img-tip">👆 <strong>Nhấn giữ trực tiếp vào ảnh bên dưới</strong> → chọn <strong>"Lưu vào Ảnh"</strong> (hoặc bấm nút Chia sẻ bên dưới).</div>
        <div class="mp-save-img-stage">
          <img id="imgMpSavePreview" alt="${safeName}" />
        </div>
        <div class="mp-save-img-foot">
          <button type="button" class="thc-pm-btn is-teal" id="btnMpSaveShareNow">📤 Chia sẻ / Lưu Ảnh</button>
          <button type="button" class="thc-pm-btn" id="btnMpSaveCloseBtn">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const imgEl = backdrop.querySelector('#imgMpSavePreview');
    let readyFile = prebuiltFile || null;
    let objUrl = '';

    if (typeof dataUrlOrBlob === 'string') {
      imgEl.src = dataUrlOrBlob;
      if (!readyFile) {
        try { readyFile = dataUrlToFileSync(dataUrlOrBlob, safeName, 'image/png'); } catch (_) {}
      }
    } else if (dataUrlOrBlob instanceof Blob) {
      if (!readyFile) {
        try { readyFile = new File([dataUrlOrBlob], safeName, { type: dataUrlOrBlob.type || 'image/png' }); } catch (_) { readyFile = dataUrlOrBlob; }
      }
      const reader = new FileReader();
      reader.onload = () => { if (reader.result) imgEl.src = String(reader.result); };
      reader.onerror = () => { objUrl = URL.createObjectURL(dataUrlOrBlob); imgEl.src = objUrl; };
      reader.readAsDataURL(dataUrlOrBlob);
    }

    const close = () => {
      if (objUrl) { try { URL.revokeObjectURL(objUrl); } catch (_) {} }
      backdrop.remove();
    };
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('#btnCloseMpSaveImg')?.addEventListener('click', close);
    backdrop.querySelector('#btnMpSaveCloseBtn')?.addEventListener('click', close);
    backdrop.querySelector('#btnMpSaveShareNow')?.addEventListener('click', async () => {
      if (readyFile) {
        const st = await shareFileSync(readyFile, title || safeName);
        if (st === 'shared' || st === 'aborted') return;
      }
      if (global.showAppToast) global.showAppToast('Hãy nhấn giữ trực tiếp lên ảnh rồi chọn "Lưu vào Ảnh".');
    });
  }

  async function openIcsOnMobile(icsText, filename, title, preferShare) {
    const safeName = sanitizeMobileFilename(filename || 'Lich-day.ics');
    let file = null;
    try {
      file = new File([icsText], safeName, { type: 'text/calendar' });
    } catch (_) {
      file = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    }

    if (isIOSDevice()) {
      if (preferShare || isStandalonePwaMode()) {
        const st = await shareFileSync(file, title || safeName);
        if (st === 'shared' || st === 'aborted') return { ok: true, mode: st };
      }
      // Trên Safari thường iOS (hoặc fallback PWA): mở luồng data:text/calendar để Safari bật thẳng "Thêm tất cả" vào Lịch
      try {
        const dataUri = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(icsText);
        const a = document.createElement('a');
        a.href = dataUri;
        if (isStandalonePwaMode()) a.target = '_blank';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        return { ok: true, mode: 'ios-calendar' };
      } catch (_) {}
    }

    if (preferShare) {
      const st = await shareFileSync(file, title || safeName);
      if (st === 'shared' || st === 'aborted') return { ok: true, mode: st };
    }
    triggerNativeAnchorDownload(new Blob([icsText], { type: 'text/calendar;charset=utf-8' }), safeName);
    return { ok: true, mode: 'download' };
  }

  async function saveOrShareBlob(blobOrFile, filename, opts) {
    const options = opts || {};
    const safeName = sanitizeMobileFilename(filename || (blobOrFile && blobOrFile.name) || 'file.dat');
    const mime = (blobOrFile && blobOrFile.type) || options.mime || '';
    const isImage = /^image\//i.test(mime) || /\.(?:png|jpe?g|webp)$/i.test(safeName);
    const isIcs = /text\/calendar/i.test(mime) || /\.ics$/i.test(safeName);

    let file = blobOrFile;
    if (blobOrFile instanceof Blob && !(blobOrFile instanceof File)) {
      try { file = new File([blobOrFile], safeName, { type: mime || 'application/octet-stream' }); } catch (_) {}
    }

    if (isIOSDevice()) {
      if (isImage) {
        if (options.preferLongPress) {
          showIosLongPressImageSheet(options.dataUrl || blobOrFile, safeName, options.title || 'Lưu ảnh về iPhone', file);
          return { ok: true, mode: 'ios-longpress' };
        }
        const st = await shareFileSync(file, options.title || safeName);
        if (st === 'shared' || st === 'aborted') return { ok: true, mode: st };
        showIosLongPressImageSheet(options.dataUrl || blobOrFile, safeName, options.title || 'Lưu ảnh về iPhone', file);
        return { ok: true, mode: 'ios-longpress' };
      }
      if (isIcs) {
        if (options.icsText) {
          return openIcsOnMobile(options.icsText, safeName, options.title, !!options.preferShare);
        }
        const st = await shareFileSync(file, options.title || safeName);
        if (st === 'shared' || st === 'aborted') return { ok: true, mode: st };
        try {
          const txt = await blobOrFile.text();
          return openIcsOnMobile(txt, safeName, options.title, false);
        } catch (_) {}
      }
      if (isStandalonePwaMode() || options.preferShare) {
        const st = await shareFileSync(file, options.title || safeName);
        if (st === 'shared' || st === 'aborted') return { ok: true, mode: st };
      }
      triggerNativeAnchorDownload(blobOrFile, safeName);
      return { ok: true, mode: 'download' };
    }

    if (options.preferShare) {
      const st = await shareFileSync(file, options.title || safeName);
      if (st === 'shared' || st === 'aborted') return { ok: true, mode: st };
    }
    triggerNativeAnchorDownload(blobOrFile, safeName);
    return { ok: true, mode: 'download' };
  }

  function installMobileDownloadPatch() {
    if (isDesktopExe()) return;
    if (!global.ZipExporter || typeof global.ZipExporter.triggerBlobDownload !== 'function') return;
    if (global.ZipExporter.__mpMobilePatched) return;
    const origDownload = global.ZipExporter.triggerBlobDownload.bind(global.ZipExporter);
    global.ZipExporter.__mpMobilePatched = true;
    global.ZipExporter.triggerBlobDownload = async function (blob, filename, options) {
      if (!isMobileBrowserEnv()) {
        return origDownload(blob, filename, options);
      }
      return saveOrShareBlob(blob, filename, options || {});
    };
  }

  global.__TKB_MOBILE_SAVE__ = {
    isIOS: isIOSDevice,
    isStandalonePwa: isStandalonePwaMode,
    isMobileBrowser: isMobileBrowserEnv,
    sanitizeMobileFilename,
    dataUrlToFileSync,
    canvasToFileSync,
    shareFileSync,
    showIosLongPressImageSheet,
    openIcsOnMobile,
    saveOrShareBlob,
    triggerNativeAnchorDownload
  };

  async function forceHardReload(newCacheName) {
    if (isDesktopExe() || global.location.protocol === 'file:') {
      global.location.reload();
      return;
    }
    if (navigator.onLine === false) {
      global.location.reload();
      return;
    }
    try {
      let targetCache = newCacheName || '';
      if (!targetCache) {
        const resp = await fetch('./sw.js?t=' + Date.now(), { cache: 'no-store' });
        if (resp && resp.ok) {
          const txt = await resp.text();
          const m = txt.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
          if (m && m[1]) targetCache = m[1];
        }
      }
      if (targetCache) localStorage.setItem(SEEN_SW_KEY, targetCache);
    } catch (_) {}
    // Gỡ đăng ký Service Worker cũ trước khi dọn cache để tránh lỗi WebKit iOS đứt luồng gây trắng màn hình
    try {
      if ('serviceWorker' in navigator) {
        if (typeof navigator.serviceWorker.getRegistrations === 'function') {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
        } else {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) await reg.unregister().catch(() => {});
        }
      }
    } catch (_) {}
    try {
      if ('caches' in global) {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('tkb-allinone-pwa-')).map((k) => caches.delete(k).catch(() => {})));
      }
    } catch (_) {}
    // Ép Safari/Chrome ghi đè HTTP Disk Cache của đúng các URL ?v=... trên trang (vượt qua max-age=600 của GitHub Pages)
    try {
      const origin = global.location.origin;
      const assetUrls = new Set();
      document.querySelectorAll('link[rel="stylesheet"][href], script[src]').forEach((el) => {
        const raw = el.getAttribute('href') || el.getAttribute('src') || '';
        if (!raw) return;
        try {
          const u = new URL(raw, global.location.href);
          if (u.origin === origin) assetUrls.add(u.href);
        } catch (_) {}
      });
      ['./', './index.html', './mobile-pwa.css', './js/mobile-pwa.js', './js/today-summary.js', './js/proc-mobile-view.js'].forEach((p) => {
        try { assetUrls.add(new URL(p, global.location.href).href); } catch (_) {}
      });
      await Promise.race([
        Promise.allSettled(Array.from(assetUrls).map((u) => fetch(u, { cache: 'reload', credentials: 'same-origin' }).catch(() => {}))),
        new Promise((res) => setTimeout(res, 3500))
      ]);
    } catch (_) {}
    try {
      const u = new URL(global.location.href);
      u.searchParams.set('r', String(Date.now()));
      global.location.replace(u.toString());
    } catch (_) {
      global.location.reload();
    }
  }

  function showUpdateBanner(newCacheName) {
    if (document.getElementById('pwaUpdateBanner')) return;
    const bar = document.createElement('div');
    bar.id = 'pwaUpdateBanner';
    bar.className = 'pwa-update-banner';
    bar.setAttribute('role', 'alert');
    bar.innerHTML = `
      <div class="pwa-upd-text">
        <strong>✨ Đã có phiên bản mới!</strong>
        <span>Cập nhật để nhận giao diện &amp; tính năng mới nhất.</span>
      </div>
      <div class="pwa-upd-actions">
        <button type="button" class="pwa-upd-btn-ok" id="btnPwaUpdateNow">Cập nhật ngay</button>
        <button type="button" class="pwa-upd-btn-later" id="btnPwaUpdateLater">Để sau</button>
      </div>
    `;
    document.body.appendChild(bar);

    bar.querySelector('#btnPwaUpdateLater').addEventListener('click', () => {
      bar.remove();
    });
    bar.querySelector('#btnPwaUpdateNow').addEventListener('click', async () => {
      const btn = bar.querySelector('#btnPwaUpdateNow');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Đang cập nhật...';
      }
      await forceHardReload(newCacheName);
    });
  }

  async function checkForNewVersion() {
    if (isDesktopExe()) return;
    try {
      const resp = await fetch('./sw.js?t=' + Date.now(), { cache: 'no-store' });
      if (!resp.ok) return;
      const text = await resp.text();
      const m = text.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
      if (!m || !m[1]) return;
      const remoteCache = m[1];
      let seen = '';
      try { seen = localStorage.getItem(SEEN_SW_KEY) || ''; } catch (_) {}
      if (!seen) {
        try { localStorage.setItem(SEEN_SW_KEY, remoteCache); } catch (_) {}
        return;
      }
      if (seen !== remoteCache) {
        showUpdateBanner(remoteCache);
      }
    } catch (_) {}
  }

  function registerServiceWorker() {
    if (isDesktopExe()) return;
    if (!('serviceWorker' in navigator)) return;
    const proto = global.location.protocol;
    const host = global.location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    if (proto !== 'https:' && !isLocal) return;

    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event && event.data;
      if (!data || data.type !== 'TKB_SW_UPDATED') return;
      let seen = '';
      try { seen = localStorage.getItem(SEEN_SW_KEY) || ''; } catch (_) {}
      if (seen && data.cacheName && seen !== data.cacheName) {
        showUpdateBanner(data.cacheName);
      } else if (!seen && data.cacheName) {
        try { localStorage.setItem(SEEN_SW_KEY, data.cacheName); } catch (_) {}
      }
    });

    global.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        try { reg.update(); } catch (_) {}
      }).catch(() => {});
      setTimeout(checkForNewVersion, 1200);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForNewVersion();
      }
    });
  }

  function captureInstallPrompt() {
    global.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      _deferredInstallPrompt = e;
      const btn = document.getElementById('btnPwaInstallItem');
      if (btn) btn.style.display = 'flex';
    });
    global.addEventListener('appinstalled', () => {
      _deferredInstallPrompt = null;
      const btn = document.getElementById('btnPwaInstallItem');
      if (btn) btn.style.display = 'none';
    });
  }

  function updateMobileClass() {
    const mobile = global.innerWidth <= 900;
    document.body.classList.toggle('is-mobile-ui', mobile);
  }

  function switchMainTab(tabKey) {
    if (global.ProcMobileView && typeof global.ProcMobileView.close === 'function') {
      global.ProcMobileView.close();
    }
    const btn = document.querySelector(`.main-nav-tab[data-main-tab="${tabKey}"]`);
    if (btn) {
      btn.click();
      global.scrollTo(0, 0);
    }
    syncBottomNavActive(tabKey);
    closeMoreSheet();
    syncTopbarHeightVar();
  }

  function syncBottomNavActive(forceTab) {
    const nav = document.getElementById('mobileBottomNav');
    if (!nav) return;
    const examOpen = document.body.classList.contains('mp-exam-tab-active');
    const activeTab = forceTab || (examOpen ? 'exam' : (document.querySelector('.main-nav-tab.active')?.dataset?.mainTab || 'data'));
    document.body.classList.toggle('mobile-tab-export-active', activeTab === 'export');
    const mapKey = activeTab === 'data' ? 'today' : activeTab;
    nav.querySelectorAll('.mbn-item[data-mbn-tab]').forEach((el) => {
      const k = el.dataset.mbnTab;
      el.classList.toggle('active', k === mapKey);
    });
  }

  function openMoreSheet() {
    const sheet = document.getElementById('mobileMoreSheet');
    if (sheet) sheet.classList.add('open');
  }

  function closeMoreSheet() {
    const sheet = document.getElementById('mobileMoreSheet');
    if (sheet) sheet.classList.remove('open');
  }

  function buildMobileNav() {
    if (document.getElementById('mobileBottomNav')) return;

    const nav = document.createElement('nav');
    nav.id = 'mobileBottomNav';
    nav.className = 'mobile-bottom-nav';
    nav.setAttribute('aria-label', 'Điều hướng nhanh trên điện thoại');
    nav.innerHTML = `
      <button type="button" class="mbn-item" data-mbn-tab="today"><span class="mbn-ico">⚡</span><span>Hôm nay</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="export"><span class="mbn-ico">🖼️</span><span>TKB</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="free"><span class="mbn-ico">🔍</span><span>Dự giờ</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="audit"><span class="mbn-ico">📋</span><span>Trực ban</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="substitute"><span class="mbn-ico">🔄</span><span>Dạy thay</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="exam"><span class="mbn-ico">📝</span><span>Lịch thi</span></button>
    `;
    document.body.appendChild(nav);

    // Nút F5 (↻) và menu phụ (⋯) nhỏ gọn ngay trên thanh header xanh trên điện thoại
    const topCenter = document.querySelector('.topbar-center');
    if (topCenter && !document.getElementById('btnMobileTopReload')) {
      const reloadBtn = document.createElement('button');
      reloadBtn.type = 'button';
      reloadBtn.id = 'btnMobileTopReload';
      reloadBtn.className = 'btn btn-sm btn-soft mp-reload-top-btn';
      reloadBtn.title = 'Tải lại trang & cập nhật bản mới nhất (F5)';
      reloadBtn.setAttribute('aria-label', 'Tải lại trang (F5)');
      reloadBtn.textContent = '↻ F5';
      reloadBtn.addEventListener('click', async () => {
        reloadBtn.disabled = true;
        reloadBtn.textContent = '…';
        await forceHardReload();
      });
      topCenter.appendChild(reloadBtn);
    }
    if (topCenter && !document.getElementById('btnMobileMoreTop')) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.id = 'btnMobileMoreTop';
      moreBtn.className = 'btn btn-sm btn-soft mp-more-top-btn';
      moreBtn.title = 'Mở menu chức năng & tiện ích';
      moreBtn.textContent = '⋯';
      moreBtn.addEventListener('click', openMoreSheet);
      topCenter.appendChild(moreBtn);
    }

    const sheet = document.createElement('div');
    sheet.id = 'mobileMoreSheet';
    sheet.className = 'mobile-more-backdrop';
    sheet.innerHTML = `
      <div class="mobile-more-panel" role="dialog" aria-modal="true" aria-label="Menu bổ sung">
        <div class="mobile-more-head">
          <strong>Chức năng &amp; Tiện ích <span class="mm-ver-tag">${WEB_UI_VERSION}</span></strong>
          <button type="button" id="btnCloseMobileMore" aria-label="Đóng">✕</button>
        </div>
        <div class="mobile-more-grid">
          <button type="button" class="mm-item" data-mm-action="sync"><span>☁️</span>Đồng bộ Cloud</button>
          <button type="button" class="mm-item" data-mm-action="search"><span>🔎</span>Tra cứu GV/Lớp</button>
          <button type="button" class="mm-item" data-mm-action="notes"><span>📌</span>Ghi chú tuần</button>
          <button type="button" class="mm-item" data-mm-action="sessions"><span>📥</span>Quản lý Phiên TKB</button>
          <button type="button" class="mm-item" data-mm-tab="proctoring"><span>📝</span>Phân công Coi thi</button>
          <button type="button" class="mm-item" data-mm-tab="email"><span>📧</span>Gửi Email</button>
          <button type="button" class="mm-item" data-mm-tab="directory"><span>📒</span>Danh bạ &amp; Cài đặt</button>
          <button type="button" class="mm-item mm-quick-pull" data-mm-action="quick-pull"><span>☁️</span>Kéo nhanh Cloud</button>
          <button type="button" class="mm-item mm-install" id="btnPwaInstallItem" data-mm-action="install" style="display:none;"><span>📲</span>Cài ra màn hình chính</button>
        </div>
      </div>
    `;
    document.body.appendChild(sheet);

    nav.querySelectorAll('.mbn-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.mbnTab;
        if (key === 'today') {
          if (global.ProcMobileView && global.ProcMobileView.close) global.ProcMobileView.close();
          switchMainTab('data');
        } else if (key === 'exam') {
          if (global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
            global.ProcMobileView.open('schedule');
          } else {
            openMoreSheet();
          }
        } else {
          if (global.ProcMobileView && global.ProcMobileView.close) global.ProcMobileView.close();
          switchMainTab(key);
        }
      });
    });

    sheet.addEventListener('click', (e) => {
      if (e.target === sheet) closeMoreSheet();
    });
    sheet.querySelector('#btnCloseMobileMore').addEventListener('click', closeMoreSheet);
    sheet.querySelectorAll('[data-mm-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchMainTab(btn.dataset.mmTab));
    });
    sheet.querySelectorAll('[data-mm-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.mmAction;
        closeMoreSheet();
        if (act === 'sync' && global.CloudSync) global.CloudSync.openModal();
        if (act === 'search') document.getElementById('btnGlobalQuickSearch')?.click();
        if (act === 'notes') document.getElementById('btnQuickNotes')?.click();
        if (act === 'sessions') {
          const openBtn = document.getElementById('btnOpenSessionsModal');
          if (openBtn) openBtn.click();
          else switchMainTab('data');
        }
        if (act === 'quick-pull') {
          const refBtn = document.getElementById('btnCloudQuickRefresh');
          const cfg = (global.CloudSync && typeof global.CloudSync.loadCfg === 'function')
            ? global.CloudSync.loadCfg()
            : null;
          if (refBtn) {
            if (cfg && cfg.url && String(cfg.token || '').length >= 6 && typeof global.showAppToast === 'function') {
              global.showAppToast('☁️ Đang kiểm tra bản mới trên Google Drive...');
            }
            refBtn.click();
          } else if (global.CloudSync && typeof global.CloudSync.openModal === 'function') {
            global.CloudSync.openModal();
          }
          return;
        }
        if (act === 'reload') {
          await forceHardReload();
          return;
        }
        if (act === 'install' && _deferredInstallPrompt) {
          _deferredInstallPrompt.prompt();
          try { await _deferredInstallPrompt.userChoice; } catch (_) {}
          _deferredInstallPrompt = null;
        }
      });
    });

    // Đồng bộ trạng thái active khi user bấm tab trên PC / top nav
    document.querySelectorAll('.main-nav-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        setTimeout(() => syncBottomNavActive(tabBtn.dataset.mainTab), 30);
      });
    });
    syncBottomNavActive();
  }

  function notifyAlert(msg, title, tone) {
    if (typeof global.showAppAlert === 'function') {
      global.showAppAlert(msg, title || 'Thông báo', tone || 'warn');
    } else if (typeof global.showAppToast === 'function') {
      global.showAppToast(msg);
    }
  }

  async function shareCurrentCanvasPng() {
    const canvas = document.getElementById('previewCanvas');
    if (!canvas || !canvas.width || !canvas.height) {
      notifyAlert('Chưa có ảnh Thời khóa biểu để chia sẻ. Hãy nạp phiên TKB hoặc chọn Lớp/GV trước.', 'Chia sẻ ảnh TKB', 'warn');
      return;
    }
    const label = (document.querySelector('#itemSelect option:checked')?.textContent || 'Thoi Khoa Bieu').trim();
    const safeName = sanitizeMobileFilename(label + '.png');
    let built = null;
    try {
      built = canvasToFileSync(canvas, safeName, 'image/png');
    } catch (_) {
      notifyAlert('Không tạo được tệp ảnh PNG.', 'Lỗi xuất ảnh', 'danger');
      return;
    }
    // Gọi navigator.share NGAY LẬP TỨC đồng bộ trong lượt chạm (giữ nguyên user-gesture trên iOS Safari / PWA)
    const st = await shareFileSync(built.file, 'Thời khóa biểu - ' + label);
    if (st === 'shared' || st === 'aborted') return;
    if (isIOSDevice()) {
      showIosLongPressImageSheet(built.dataUrl, safeName, 'Lưu ảnh TKB - ' + label, built.file);
      return;
    }
    triggerNativeAnchorDownload(built.file, safeName);
  }

  function injectMobileShareButton() {
    if (document.getElementById('btnMobileShareTkb')) return;
    const toolbar = document.querySelector('#previewToolbar .studio-toolbar');
    const savePngBtn = document.getElementById('btnQuickSavePng');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnMobileShareTkb';
    btn.className = 'btn btn-sm btn-primary mobile-share-inline';
    btn.title = 'Chia sẻ ảnh TKB trực tiếp sang Zalo hoặc ứng dụng khác';
    btn.innerHTML = '📤 Chia sẻ ảnh';
    btn.addEventListener('click', shareCurrentCanvasPng);

    if (toolbar) {
      if (savePngBtn && savePngBtn.parentElement === toolbar) {
        savePngBtn.insertAdjacentElement('afterend', btn);
      } else {
        toolbar.appendChild(btn);
      }

      // Thêm nút thu gọn / mở rộng cụm Gửi & Chia sẻ trên điện thoại (mặc định thu gọn cho thoáng)
      if (!document.getElementById('btnMobileToggleExports')) {
        const tgl = document.createElement('button');
        tgl.type = 'button';
        tgl.id = 'btnMobileToggleExports';
        tgl.className = 'btn btn-sm btn-soft mp-export-toggle-btn';
        tgl.textContent = '📤 Chia sẻ ▾';
        tgl.addEventListener('click', () => {
          const opened = toolbar.classList.toggle('mp-export-open');
          tgl.textContent = opened ? '📤 Ẩn gửi ▴' : '📤 Chia sẻ ▾';
        });
        const virtualWrap = document.getElementById('quickHideVirtualWrap');
        if (virtualWrap && virtualWrap.parentElement === toolbar) {
          virtualWrap.insertAdjacentElement('afterend', tgl);
        } else {
          toolbar.appendChild(tgl);
        }
      }
    }
  }

  function cleanMobileLabels() {
    const isMob = global.innerWidth <= 900;
    const swapText = (el, mobTxt) => {
      if (!el) return;
      if (el.dataset.desktopLabel === undefined) el.dataset.desktopLabel = el.textContent;
      const target = isMob ? mobTxt : el.dataset.desktopLabel;
      if (el.textContent !== target) el.textContent = target;
    };

    const searchBtn = document.getElementById('btnGlobalQuickSearch');
    if (searchBtn) {
      if (!searchBtn.dataset.desktopLabel) {
        searchBtn.dataset.desktopLabel = searchBtn.innerHTML;
      }
      if (isMob) {
        searchBtn.textContent = '🔎 Tra cứu';
      } else {
        searchBtn.innerHTML = searchBtn.dataset.desktopLabel;
      }
    }
    swapText(document.getElementById('btnDutyNow'), '🕒 Tiết này');

    const qhvSpan = document.querySelector('#quickHideVirtualWrap > span');
    if (qhvSpan) {
      const badge = document.getElementById('quickVirtualBadge');
      const txtNode = Array.from(qhvSpan.childNodes).find((n) => n.nodeType === 3 && n.textContent.trim());
      if (txtNode) {
        if (!qhvSpan.dataset.desktopTxt) qhvSpan.dataset.desktopTxt = txtNode.textContent;
        txtNode.textContent = isMob ? '👁️ Ẩn ảo ' : qhvSpan.dataset.desktopTxt;
      }
      if (badge) badge.style.display = isMob ? 'none' : '';
    }

    // 1) Thanh subtab Tab Dự giờ & Tab Trực ban
    swapText(document.querySelector('#freeSubNavBar .free-subtab-btn[data-free-subtab="obs"] .free-subtab-label'), 'Dự giờ');
    swapText(document.querySelector('#freeSubNavBar .free-subtab-btn[data-free-subtab="group"] .free-subtab-label'), 'Họp Tổ');
    swapText(document.querySelector('#freeSubNavBar .free-subtab-btn[data-free-subtab="free"] .free-subtab-label'), 'GV trống');
    swapText(document.querySelector('#auditStickyNavBar .free-subtab-btn[data-audit-subtab="duty"] .free-subtab-label'), 'Trực ban');
    swapText(document.querySelector('#auditStickyNavBar .free-subtab-btn[data-audit-subtab="audit"] .free-subtab-label'), 'Kiểm tra TKB');

    // 2) Tiêu đề các khung dài trên Mobile
    swapText(document.querySelector('#auditCard1 > .free-card-title > div:first-child > span:first-child'), '📋 Trực ban theo tiết');
    swapText(document.querySelector('#auditCard2 > .free-card-title > span:first-child'), '🛡️ Kiểm tra bất thường TKB');
    document.querySelectorAll('#auditDutySection .free-card-title > span').forEach((sp) => {
      const raw = sp.dataset.desktopLabel !== undefined ? sp.dataset.desktopLabel : sp.textContent;
      if (/Xếp Lịch Trực ban Tuần/i.test(raw)) swapText(sp, '📅 Lịch Trực ban tuần');
    });
    document.querySelectorAll('#freeTeachersSection span').forEach((sp) => {
      const raw = sp.dataset.desktopLabel !== undefined ? sp.dataset.desktopLabel : sp.textContent;
      if (/^\s*🎯\s*Gợi ý tiết dự giờ cho 1 Giáo viên\s*$/i.test(raw)) swapText(sp, '🎯 Gợi ý dự giờ');
    });

    // 3) Nút & bộ lọc dài trong Dự giờ, Kiểm tra TKB, Danh bạ, Sao lưu
    swapText(document.querySelector('#selFreeDept option[value=""]'), '-- Lọc Tổ CM --');
    swapText(document.getElementById('btnImportContactsExcel'), '📥 Nạp Excel Danh bạ');
    swapText(document.getElementById('btnRefreshAudit'), '🔄 Quét lại');
    swapText(document.getElementById('btnExportAuditExcel'), '📊 Xuất Excel');
    swapText(document.getElementById('btnAutoWeeklyDuty'), '⚡ Tự xếp lịch');
    swapText(document.getElementById('btnSendWeeklyDutyNotify'), '📤 Gửi lịch trực');
    swapText(document.querySelector('#scPaneDirectory [data-dir-panel="backup"] button[onclick*="btnBackupSessions"]'), '⬇️ Sao lưu (.json)');
    swapText(document.querySelector('#scPaneDirectory [data-dir-panel="backup"] button[onclick*="btnRestoreSessions"]'), '⬆️ Khôi phục (.json)');

    cleanDynamicMobileLabels();
    applyMobileShortTeacherNames();
  }

  function cleanDynamicMobileLabels() {
    const isMob = global.innerWidth <= 900;

    // Nhật ký Dự giờ (app.js cập nhật số lượt động)
    const obsSum = document.getElementById('obsLogSummaryText');
    if (obsSum) {
      const cur = (obsSum.textContent || '').trim();
      if (isMob) {
        const m = cur.match(/\((\d+)\s*lượt/i);
        if (m) {
          obsSum.dataset.desktopLabel = cur;
          const shortTxt = `📒 Nhật ký Dự giờ (${m[1]})`;
          if (cur !== shortTxt) obsSum.textContent = shortTxt;
        }
      } else if (obsSum.dataset.desktopLabel && /^📒 Nhật ký Dự giờ \(\d+\)$/.test(cur)) {
        obsSum.textContent = obsSum.dataset.desktopLabel;
      }
    }

    // Dropdown mặc định trong Dự giờ
    const obsLbl = document.getElementById('obsTargetDropdownLabel');
    if (obsLbl) {
      const cur = (obsLbl.textContent || '').trim();
      if (isMob && cur === '-- Chọn giáo viên được dự giờ --') {
        obsLbl.textContent = '-- Chọn GV dự giờ --';
      } else if (!isMob && cur === '-- Chọn GV dự giờ --') {
        obsLbl.textContent = '-- Chọn giáo viên được dự giờ --';
      }
    }
    const subjLbl = document.getElementById('freeSubjDropdownLabel');
    if (subjLbl) {
      const cur = (subjLbl.textContent || '').trim();
      if (isMob && cur === '📚 Chọn danh sách môn (tất cả)') {
        subjLbl.textContent = '📚 Chọn môn (tất cả)';
      } else if (!isMob && cur === '📚 Chọn môn (tất cả)') {
        subjLbl.textContent = '📚 Chọn danh sách môn (tất cả)';
      }
    }
    const deptOpt0 = document.querySelector('#selFreeDept option[value=""]');
    if (deptOpt0) {
      const cur = (deptOpt0.textContent || '').trim();
      if (isMob && cur === '-- Lọc nhanh theo Tổ CM --') {
        deptOpt0.textContent = '-- Lọc Tổ CM --';
      } else if (!isMob && cur === '-- Lọc Tổ CM --') {
        deptOpt0.textContent = '-- Lọc nhanh theo Tổ CM --';
      }
    }

    // 2 pill chọn chế độ xem trong Tab Giáo viên trống tiết (giữ nguyên <span class="pill-num">)
    document.querySelectorAll('#freeTeachersSection .free-view-pill').forEach((pill) => {
      const txtNode = Array.from(pill.childNodes).find((n) => n.nodeType === 3 && n.textContent.trim());
      if (!txtNode) return;
      const cur = txtNode.textContent;
      if (isMob) {
        if (/Có mặt buổi này & trống tiết\s*(\S+)/i.test(cur)) {
          pill.dataset.desktopPillTxt = cur;
          const m = cur.match(/trống tiết\s*(\S+)/i);
          const next = `✅ Có mặt & trống T${m ? m[1] : ''} `;
          if (cur !== next) txtNode.textContent = next;
        } else if (/Chi tiết tiết trống cả buổi/i.test(cur)) {
          pill.dataset.desktopPillTxt = cur;
          const next = '📅 Trống cả buổi ';
          if (cur !== next) txtNode.textContent = next;
        } else if (/Nghỉ dạy cả buổi/i.test(cur)) {
          pill.dataset.desktopPillTxt = cur;
          const next = '🌙 Nghỉ cả buổi ';
          if (cur !== next) txtNode.textContent = next;
        }
      } else if (pill.dataset.desktopPillTxt && txtNode.textContent !== pill.dataset.desktopPillTxt) {
        txtNode.textContent = pill.dataset.desktopPillTxt;
      }
    });
  }

  function buildShortTeacherMap() {
    const map = new Map();
    const put = (full, shortCode) => {
      const f = String(full || '').trim();
      const s = String(shortCode || '').trim();
      if (!f || !s) return;
      map.set(f.toLowerCase(), s);
      map.set(stripVi(f), s);
    };
    try {
      const st = global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.getState === 'function'
        ? global.__TKB_APP_BRIDGE__.getState()
        : null;
      if (st && Array.isArray(st.teachersList)) {
        st.teachersList.forEach((t) => {
          if (t && t.name) {
            if (t.displayName) put(t.displayName, t.name);
            put(t.name, t.name);
          }
        });
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem('fet_img_exporter_namemap_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        const tMap = parsed && parsed.teachers && typeof parsed.teachers === 'object' ? parsed.teachers : {};
        Object.keys(tMap).forEach((shortKey) => {
          if (tMap[shortKey]) put(tMap[shortKey], shortKey);
        });
      }
    } catch (_) {}
    return map;
  }

  function toFetShortTeacher(rawName, revMap) {
    const s = String(rawName || '').trim();
    if (!s) return s;
    const map = revMap || buildShortTeacherMap();
    const hit = map.get(s.toLowerCase()) || map.get(stripVi(s));
    if (hit) return hit;
    return s;
  }

  function buildTeacherPhoneMap() {
    const phoneMap = new Map();
    const cleanNum = (v) => String(v || '').replace(/[^\d+]/g, '');
    const put = (k, num) => {
      const s = String(k || '').trim();
      if (!s || num.length < 8) return;
      phoneMap.set(s.toLowerCase(), num);
      phoneMap.set(stripVi(s), num);
    };
    try {
      const raw = localStorage.getItem('fet_img_exporter_contacts_v1');
      if (!raw) return phoneMap;
      const parsed = JSON.parse(raw);
      const tMap = (parsed && parsed.teachers && typeof parsed.teachers === 'object') ? parsed.teachers : {};
      const shortMap = buildShortTeacherMap();
      const st = global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.getState === 'function'
        ? global.__TKB_APP_BRIDGE__.getState()
        : null;
      const shortToFull = new Map();
      if (st && Array.isArray(st.teachersList)) {
        st.teachersList.forEach((t) => {
          if (t && t.name && t.displayName) shortToFull.set(stripVi(t.name), t.displayName);
        });
      }
      Object.keys(tMap).forEach((k) => {
        const rec = tMap[k];
        const num = cleanNum(rec && (rec.zalo || rec.phone || rec.tel));
        if (num.length < 8) return;
        put(k, num);
        const sh = shortMap.get(k.toLowerCase()) || shortMap.get(stripVi(k));
        if (sh) put(sh, num);
        const fl = shortToFull.get(stripVi(k));
        if (fl) put(fl, num);
      });
    } catch (_) {}
    return phoneMap;
  }

  function applyMobileShortTeacherNames() {
    const isMob = global.innerWidth <= 900;
    const revMap = buildShortTeacherMap();

    // A) 4 nút Gần đây trên Tab TKB (#tkbRecentBar)
    document.querySelectorAll('#tkbRecentBar .tkb-recent-chip[data-rec-type="teacher"]').forEach((btn) => {
      if (btn.dataset.desktopLabel === undefined) btn.dataset.desktopLabel = btn.textContent;
      if (isMob) {
        const rawCode = (btn.dataset.recName || '').trim();
        const shortName = rawCode ? toFetShortTeacher(rawCode, revMap) : '';
        const target = shortName ? `👤 ${shortName}` : btn.dataset.desktopLabel;
        if (btn.textContent !== target) btn.textContent = target;
      } else if (btn.textContent !== btn.dataset.desktopLabel) {
        btn.textContent = btn.dataset.desktopLabel;
      }
    });

    // B) Bảng Trực ban (Danh sách & Dạng ô): thay tên cắt thô bằng tên ngắn chuẩn FET
    document.querySelectorAll('#dutyResultContainer .duty-row-tea, #dutyResultContainer .duty-cell-tea').forEach((el) => {
      if (el.dataset.desktopTxt === undefined) el.dataset.desktopTxt = el.textContent;
      if (isMob) {
        const fullTitle = (el.getAttribute('title') || '').trim();
        if (fullTitle) {
          const mapped = fullTitle.split(',').map((p) => toFetShortTeacher(p.trim(), revMap)).filter(Boolean).join(', ');
          if (mapped && el.textContent !== mapped) el.textContent = mapped;
        }
      } else if (el.textContent !== el.dataset.desktopTxt) {
        el.textContent = el.dataset.desktopTxt;
      }
    });

    // C) Bảng Xếp lịch Trực ban tuần: dùng tên ngắn chuẩn FET trong <select> hẹp
    document.querySelectorAll('#weeklyDutyContainer select.js-weekly-duty-sel option').forEach((opt) => {
      if (!opt.value) return;
      if (opt.dataset.desktopTxt === undefined) opt.dataset.desktopTxt = opt.textContent;
      if (isMob) {
        const shortCode = toFetShortTeacher(opt.value, revMap);
        const orig = opt.dataset.desktopTxt || '';
        const suffixMatch = orig.match(/(\s*[—\-•(].*|\s*⚠️.*)$/);
        const target = suffixMatch ? `${shortCode}${suffixMatch[1]}` : shortCode;
        if (target && opt.textContent !== target) opt.textContent = target;
      } else if (opt.textContent !== opt.dataset.desktopTxt) {
        opt.textContent = opt.dataset.desktopTxt;
      }
    });

    // D) Khung ⭐ Lãnh đạo rảnh (Tab Dự giờ): rút gọn họ tên thành tên ngắn chuẩn FET + (Chức vụ)
    document.querySelectorAll('#freeLeadersDrawer > span').forEach((sp) => {
      if (sp.dataset.desktopTxt === undefined) sp.dataset.desktopTxt = sp.textContent;
      if (isMob) {
        const orig = sp.dataset.desktopTxt || '';
        const colonIdx = orig.indexOf(':');
        if (colonIdx > 0) {
          const head = orig.slice(0, colonIdx + 1);
          const rest = orig.slice(colonIdx + 1).trim();
          if (rest && !/^Không có/i.test(rest)) {
            const items = rest.split(',').map((part) => {
              const s = part.trim();
              const m = s.match(/^(.+?)\s*(\([^)]+\))$/);
              if (m) return `${toFetShortTeacher(m[1].trim(), revMap)} ${m[2]}`;
              return toFetShortTeacher(s, revMap);
            });
            const target = `${head} ${items.join(', ')}`;
            if (sp.textContent !== target) sp.textContent = target;
          }
        }
      } else if (sp.textContent !== sp.dataset.desktopTxt) {
        sp.textContent = sp.dataset.desktopTxt;
      }
    });

    // E) Nút gọn cho khối Nhật ký Dự giờ (#obsLogContainer — mới từ PC v1.0.622)
    const btnProg = document.getElementById('btnObsProgressStats');
    if (btnProg) {
      if (btnProg.dataset.desktopLabel === undefined) btnProg.dataset.desktopLabel = btnProg.textContent;
      const target = isMob ? '📈 Tiến độ' : btnProg.dataset.desktopLabel;
      if (btnProg.textContent !== target) btnProg.textContent = target;
    }
    const btnExpObs = document.getElementById('btnExportObsLogExcel');
    if (btnExpObs) {
      if (btnExpObs.dataset.desktopLabel === undefined) btnExpObs.dataset.desktopLabel = btnExpObs.textContent;
      const target = isMob ? '📊 Xuất Excel' : btnExpObs.dataset.desktopLabel;
      if (btnExpObs.textContent !== target) btnExpObs.textContent = target;
    }

    // F) Nút Báo cáo Trực ban gửi Zalo 1 chạm & nút gọi điện nhanh 📞 (chỉ trên Mobile)
    if (isMob) {
      enhanceDutyReportButton();
      enhanceDutyAndFreeCallButtons();
    }
  }

  function buildDutyZaloReportText() {
    const box = document.getElementById('dutyResultContainer');
    if (!box) return '';
    const titleRaw = (box.querySelector('.duty-res-title')?.textContent || '').replace(/\s+/g, ' ').trim();
    const parts = titleRaw.split('—');
    const slotLine = (parts[0] || titleRaw).trim();
    const countLine = (parts[1] || '').trim();
    const now = new Date();
    const dateStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

    // Tìm GV trực ban tuần đang phân công cho thứ/buổi đang xem
    let dutyNames = [];
    try {
      const rawDuty = localStorage.getItem('fet_weekly_duty_v1');
      const dSel = document.getElementById('selDutyDay');
      const sSel = document.getElementById('selDutySession');
      if (rawDuty && dSel && sSel) {
        const dMap = JSON.parse(rawDuty) || {};
        const key = `${dSel.value}|${sSel.value}`;
        const val = dMap[key];
        const arr = Array.isArray(val) ? val : (val ? [val] : []);
        dutyNames = arr.filter(Boolean);
      }
    } catch (_) {}

    const items = Array.from(box.querySelectorAll('.duty-cell, .duty-list-row'));
    const totalShown = items.length;
    const checkedCls = [];
    const uncheckedCls = [];
    const changedItems = [];
    items.forEach((it) => {
      const clsName = (it.querySelector('.duty-cell-cls, .duty-row-cls')?.textContent || '').trim();
      if (!clsName) return;
      if (it.classList.contains('is-checked')) checkedCls.push(clsName);
      else uncheckedCls.push(clsName);
      if (it.classList.contains('is-changed')) {
        const tag = (it.querySelector('.duty-cell-chg-pill')?.textContent || 'Thay đổi').trim();
        const tea = (it.querySelector('.duty-cell-tea, .duty-row-tea')?.textContent || '').trim();
        changedItems.push(`${clsName} (${tag}${tea ? ': ' + tea : ''})`);
      }
    });

    const gradeSel = document.querySelector('#dutyResultContainer .duty-grade-pill.active');
    const gradeTag = (gradeSel && gradeSel.getAttribute('data-duty-grade-pick')) ? ` • ${gradeSel.textContent.trim()}` : '';
    const lines = [
      `📋 BÁO CÁO TRỰC BAN (${dateStr})`,
      `⏰ ${slotLine}${gradeTag}`
    ];
    if (dutyNames.length) lines.push(`🛡️ Trực ban: ${dutyNames.join(', ')}`);
    if (countLine) lines.push(`🏫 ${countLine}`);
    if (totalShown > 0) {
      if (uncheckedCls.length === 0) {
        lines.push(`✅ Đã kiểm tra đủ ${checkedCls.length}/${totalShown} lớp — Ổn định.`);
      } else {
        lines.push(`✓ Đã kiểm tra: ${checkedCls.length}/${totalShown} lớp`);
        lines.push(`⚠️ Chưa kiểm tra (${uncheckedCls.length}): ${uncheckedCls.join(', ')}`);
      }
    }
    if (changedItems.length) {
      lines.push(`🔄 Lớp có biến động (${changedItems.length}): ${changedItems.join('; ')}`);
    }
    return lines.join('\n');
  }

  async function shareDutyZaloReport() {
    const text = buildDutyZaloReportText();
    if (!text) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Báo cáo Trực ban', text });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        if (global.showAppToast) global.showAppToast('✓ Đã copy Báo cáo trực ban — dán vào nhóm Zalo BGH!');
        return;
      }
    } catch (_) {}
    notifyAlert(text, 'Báo cáo Trực ban', 'info');
  }

  function enhanceDutyReportButton() {
    const toolsRight = document.querySelector('#dutyResultContainer .duty-tools-right');
    if (!toolsRight || toolsRight.querySelector('#btnMobileDutyReport')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnMobileDutyReport';
    btn.className = 'mp-duty-report-btn';
    btn.textContent = '📤 Báo cáo trực';
    btn.title = 'Tổng hợp kết quả trực ban tiết này gửi nhanh vào nhóm Zalo BGH';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      shareDutyZaloReport();
    });
    toolsRight.prepend(btn);
  }

  function resolvePhoneFromNames(rawStr, phoneMap) {
    if (!rawStr || !phoneMap || !phoneMap.size) return '';
    const parts = String(rawStr).split(/[,;/]+/).map((x) => x.trim()).filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const hit = phoneMap.get(p.toLowerCase()) || phoneMap.get(stripVi(p));
      if (hit) return hit;
    }
    return '';
  }

  function enhanceDutyAndFreeCallButtons() {
    const phoneMap = buildTeacherPhoneMap();
    // 1) Tab Trực ban: gắn 📞 nhỏ & chạm tên GV xem nhanh Popup TKB GV tại chỗ (không tích nhầm lớp)
    const dutyBox = document.getElementById('dutyResultContainer');
    if (dutyBox) {
      dutyBox.querySelectorAll('.duty-cell-tea, .duty-row-tea').forEach((teaEl) => {
        if (teaEl.dataset.mpTeaTapWired === '1') return;
        const rawNames = (teaEl.getAttribute('title') || teaEl.textContent || '').trim();
        if (!rawNames || rawNames === '—') return;
        teaEl.dataset.mpTeaTapWired = '1';
        teaEl.classList.add('mp-tea-tap-link');
        teaEl.addEventListener('click', (e) => {
          if (global.innerWidth > 900 || isDesktopExe()) return;
          e.preventDefault();
          e.stopPropagation();
          const fullRaw = (teaEl.getAttribute('title') || teaEl.textContent || '').trim();
          const firstTea = fullRaw.split(/[,;/]+/).map((s) => s.trim()).filter(Boolean)[0] || '';
          if (firstTea) openQuickTkbModal('teacher', firstTea);
        });
      });
      if (phoneMap.size) {
        dutyBox.querySelectorAll('.duty-cell').forEach((cell) => {
          if (cell.dataset.mpCallChecked === '1') return;
          cell.dataset.mpCallChecked = '1';
          const teaEl = cell.querySelector('.duty-cell-tea');
          const headRight = cell.querySelector('.duty-cell-head-right');
          if (!teaEl || !headRight || headRight.querySelector('.mp-inline-call-btn')) return;
          const rawNames = (teaEl.getAttribute('title') || teaEl.textContent || '').trim();
          const telNum = resolvePhoneFromNames(rawNames, phoneMap);
          if (!telNum) return;
          const a = document.createElement('a');
          a.className = 'mp-inline-call-btn is-duty';
          a.href = 'tel:' + telNum;
          a.title = `Gọi nhanh (${telNum})`;
          a.setAttribute('aria-label', 'Gọi điện');
          a.textContent = '📞';
          a.addEventListener('click', (e) => e.stopPropagation());
          headRight.prepend(a);
        });
        dutyBox.querySelectorAll('.duty-list-row').forEach((row) => {
          if (row.dataset.mpCallChecked === '1') return;
          row.dataset.mpCallChecked = '1';
          const teaEl = row.querySelector('.duty-row-tea');
          const jumpBtn = row.querySelector('.duty-tkb-jump');
          if (!teaEl || !jumpBtn || row.querySelector('.mp-inline-call-btn')) return;
          const rawNames = (teaEl.getAttribute('title') || teaEl.textContent || '').trim();
          const telNum = resolvePhoneFromNames(rawNames, phoneMap);
          if (!telNum) return;
          const a = document.createElement('a');
          a.className = 'mp-inline-call-btn is-duty';
          a.href = 'tel:' + telNum;
          a.title = `Gọi nhanh (${telNum})`;
          a.setAttribute('aria-label', 'Gọi điện');
          a.textContent = '📞';
          a.addEventListener('click', (e) => e.stopPropagation());
          jumpBtn.parentElement.insertBefore(a, jumpBtn);
        });
      }
    }

    if (!phoneMap.size) return;

    // 2) Tab Dự giờ -> GV trống tiết & Họp Tổ: gắn 📞 nhỏ cạnh tên GV có SĐT
    ['freeResultContainer', 'groupFreeResultContainer'].forEach((cid) => {
      const box = document.getElementById(cid);
      if (!box) return;
      box.querySelectorAll('.free-teacher-link[data-t]').forEach((btn) => {
        if (btn.dataset.mpCallChecked === '1') return;
        btn.dataset.mpCallChecked = '1';
        if (btn.parentElement && btn.parentElement.querySelector('.mp-inline-call-btn')) return;
        const rawName = (btn.dataset.t || btn.textContent || '').trim();
        const tipName = (btn.getAttribute('title') || '').split('—')[0].trim();
        const telNum = resolvePhoneFromNames(rawName, phoneMap) || resolvePhoneFromNames(tipName, phoneMap);
        if (!telNum) return;
        const a = document.createElement('a');
        a.className = 'mp-inline-call-btn is-free';
        a.href = 'tel:' + telNum;
        a.title = `Gọi nhanh ${rawName} (${telNum})`;
        a.setAttribute('aria-label', 'Gọi điện');
        a.textContent = '📞';
        a.addEventListener('click', (e) => e.stopPropagation());
        btn.insertAdjacentElement('afterend', a);
      });
    });
  }

  function enhanceQuickSearchCallButtons() {
    if (global.innerWidth > 900) return;
    const box = document.getElementById('globalQuickSearchResults');
    if (!box) return;
    const phoneMap = buildTeacherPhoneMap();
    if (!phoneMap.size) return;
    box.querySelectorAll('.gqs-item').forEach((item) => {
      if (item.querySelector('.mp-gqs-call-btn')) return;
      const masterBtn = item.querySelector('.js-gsearch-master[data-name]');
      if (!masterBtn) return;
      const rawName = (masterBtn.dataset.name || '').trim();
      const titleName = (item.querySelector('.gqs-item-title')?.textContent || '').replace(/^[^\p{L}\d]+/u, '').trim();
      const telNum = phoneMap.get(rawName.toLowerCase())
        || phoneMap.get(stripVi(rawName))
        || phoneMap.get(titleName.toLowerCase())
        || phoneMap.get(stripVi(titleName))
        || '';
      if (!telNum) return;
      const a = document.createElement('a');
      a.className = 'mp-gqs-call-btn';
      a.href = 'tel:' + telNum;
      a.title = 'Gọi điện nhanh (' + telNum + ')';
      a.setAttribute('aria-label', 'Gọi điện');
      a.textContent = '📞';
      a.addEventListener('click', (e) => e.stopPropagation());
      masterBtn.parentElement.insertBefore(a, masterBtn);
    });
  }

  function installDynamicLabelObserver() {
    const watchIds = ['freeTeachersSection', 'auditDutySection', 'previewToolbar'];
    let t = null;
    const schedule = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => {
        cleanDynamicMobileLabels();
        applyMobileShortTeacherNames();
      }, 65);
    };
    watchIds.forEach((id) => {
      const el = document.getElementById(id);
      if (!el || el.dataset.mpDynLblWired) return;
      el.dataset.mpDynLblWired = '1';
      new MutationObserver(schedule).observe(el, { childList: true, subtree: true, characterData: true });
    });

    // Theo dõi popup Tra cứu nhanh (#globalQuickSearchBackdrop) để tự gắn nút gọi điện 📞 trên Mobile
    if (!document.body.dataset.mpGqsCallWired) {
      document.body.dataset.mpGqsCallWired = '1';
      let gt = null;
      const watchGqs = () => {
        const res = document.getElementById('globalQuickSearchResults');
        if (!res) return;
        enhanceQuickSearchCallButtons();
        if (!res.dataset.mpCallObs) {
          res.dataset.mpCallObs = '1';
          new MutationObserver(() => {
            if (gt) clearTimeout(gt);
            gt = setTimeout(enhanceQuickSearchCallButtons, 40);
          }).observe(res, { childList: true, subtree: true });
        }
      };
      new MutationObserver(() => {
        if (document.getElementById('globalQuickSearchBackdrop')) watchGqs();
      }).observe(document.body, { childList: true });
    }
  }

  function injectZaloPcMobileNotice() {
    if (document.getElementById('mobileZaloPcNotice')) return;
    const zaloPanel = document.querySelector('[data-main-panel="zalo"], #mainTabZalo, #zaloTabPanel');
    if (!zaloPanel) return;
    const banner = document.createElement('div');
    banner.id = 'mobileZaloPcNotice';
    banner.className = 'mobile-zalo-notice';
    banner.innerHTML = '<strong>📱 Đang mở trên điện thoại:</strong> Tính năng tự động dán vào <em>Zalo PC</em> chỉ chạy trên Windows (<code>TKB-AllInOne.exe</code>). Trên điện thoại, bạn hãy vào tab <strong>TKB</strong> rồi bấm nút <strong>📤 Chia sẻ ảnh</strong> để gửi thẳng sang ứng dụng Zalo.';
    zaloPanel.prepend(banner);
  }

  function stripVi(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  let _pickerEl = null;

  function ensureMobilePicker() {
    if (_pickerEl) return _pickerEl;
    const wrap = document.createElement('div');
    wrap.id = 'mobileSelectPickerBackdrop';
    wrap.className = 'mp-backdrop';
    wrap.innerHTML = `
      <div class="mp-sheet" role="dialog" aria-modal="true" aria-labelledby="mpTitle">
        <div class="mp-head">
          <div class="mp-title" id="mpTitle">Chọn mục</div>
          <button type="button" class="mp-close" id="btnCloseMp" aria-label="Đóng">✕</button>
        </div>
        <div class="mp-search-wrap" id="mpSearchWrap" style="display:none;">
          <input type="text" inputmode="search" id="mpSearchInput" class="mp-search" placeholder="🔍 Tìm nhanh..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
        </div>
        <div class="mp-list" id="mpList"></div>
      </div>
    `;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) closeMobilePicker();
    });
    wrap.querySelector('#btnCloseMp').addEventListener('click', closeMobilePicker);
    _pickerEl = wrap;
    return wrap;
  }

  function closeMobilePicker() {
    if (_pickerEl) _pickerEl.classList.remove('open');
  }

  function inferSelectTitle(sel) {
    if (sel.id) {
      const lbl = document.querySelector(`label[for="${sel.id}"]`);
      if (lbl && lbl.textContent.trim()) return lbl.textContent.replace(/[:\s]+$/, '').trim();
    }
    const titleAttr = (sel.getAttribute('title') || '').trim();
    if (titleAttr) return titleAttr;
    const firstOpt = sel.options && sel.options[0];
    if (firstOpt && !firstOpt.value) {
      return firstOpt.textContent.replace(/^[-\s]+|[-\s]+$/g, '').trim() || 'Chọn mục';
    }
    return 'Chọn mục';
  }

  function openMobilePickerForSelect(sel) {
    if (!sel || sel.disabled || sel.multiple) return;
    if (_pickerEl && _pickerEl.classList.contains('open')) return;
    const el = ensureMobilePicker();
    const modeBar = el.querySelector('#mpEntityModeBar');
    if (modeBar) modeBar.style.display = 'none';
    const titleEl = el.querySelector('#mpTitle');
    const searchWrap = el.querySelector('#mpSearchWrap');
    const searchInp = el.querySelector('#mpSearchInput');
    if (searchInp) searchInp.placeholder = '🔍 Tìm nhanh...';
    const listEl = el.querySelector('#mpList');

    titleEl.textContent = inferSelectTitle(sel);

    // Đọc cấu trúc optgroup + option giữ nguyên thứ tự
    const sections = [];
    let currentGroup = { label: '', items: [] };
    Array.from(sel.children).forEach((child) => {
      if (child.tagName === 'OPTGROUP') {
        if (currentGroup.items.length) sections.push(currentGroup);
        currentGroup = { label: '', items: [] };
        const grp = {
          label: child.label || '',
          items: Array.from(child.children)
            .filter((o) => o.tagName === 'OPTION')
            .map((o) => ({
              value: o.value,
              text: o.textContent.trim(),
              disabled: !!o.disabled,
              selected: o.value === sel.value
            }))
        };
        if (grp.items.length) sections.push(grp);
      } else if (child.tagName === 'OPTION') {
        currentGroup.items.push({
          value: child.value,
          text: child.textContent.trim(),
          disabled: !!child.disabled,
          selected: child.value === sel.value
        });
      }
    });
    if (currentGroup.items.length) sections.push(currentGroup);

    const totalOpts = sections.reduce((sum, s) => sum + s.items.length, 0);
    searchWrap.style.display = totalOpts >= 8 ? 'block' : 'none';
    searchInp.value = '';

    function renderList(filterRaw) {
      const q = stripVi(filterRaw || '').trim();
      listEl.innerHTML = '';
      let matchedCount = 0;

      sections.forEach((sec) => {
        const filtered = q
          ? sec.items.filter((it) => stripVi(it.text).includes(q))
          : sec.items;
        if (!filtered.length) return;
        matchedCount += filtered.length;

        if (sec.label) {
          const gEl = document.createElement('div');
          gEl.className = 'mp-group';
          gEl.textContent = sec.label;
          listEl.appendChild(gEl);
        }

        filtered.forEach((it) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mp-option' + (it.selected ? ' selected' : '');
          btn.disabled = it.disabled;
          const spanTxt = document.createElement('span');
          spanTxt.textContent = it.text || '(Trống)';
          btn.appendChild(spanTxt);
          if (it.selected) {
            const chk = document.createElement('span');
            chk.className = 'mp-check';
            chk.textContent = '✓';
            btn.appendChild(chk);
          }
          btn.addEventListener('click', () => {
            if (sel.value !== it.value) {
              sel.value = it.value;
              const Evt = (sel.ownerDocument && sel.ownerDocument.defaultView && sel.ownerDocument.defaultView.Event) || Event;
              sel.dispatchEvent(new Evt('change', { bubbles: true }));
              sel.dispatchEvent(new Evt('input', { bubbles: true }));
            }
            closeMobilePicker();
          });
          listEl.appendChild(btn);
        });
      });

      if (!matchedCount) {
        const empty = document.createElement('div');
        empty.className = 'mp-empty';
        empty.textContent = 'Không tìm thấy mục phù hợp.';
        listEl.appendChild(empty);
      }
    }

    renderList('');
    let mpComposing = false;
    searchInp.oncompositionstart = () => { mpComposing = true; };
    searchInp.oncompositionend = () => { mpComposing = false; renderList(searchInp.value); };
    searchInp.oninput = (e) => {
      if (mpComposing || (e && e.isComposing)) return;
      renderList(searchInp.value);
    };

    el.classList.add('open');
    // Cuộn tới mục đang chọn
    setTimeout(() => {
      const selItem = listEl.querySelector('.mp-option.selected');
      if (selItem && selItem.scrollIntoView) {
        selItem.scrollIntoView({ block: 'center' });
      }
    }, 30);
  }

  function openEntityQuickPicker() {
    const entityList = document.getElementById('entityListContainer');
    const searchInpMain = document.getElementById('searchInput');
    const tabClasses = document.getElementById('tabClasses');
    const tabTeachers = document.getElementById('tabTeachers');
    if (!entityList) return;

    const el = ensureMobilePicker();
    const titleEl = el.querySelector('#mpTitle');
    const searchWrap = el.querySelector('#mpSearchWrap');
    const searchInp = el.querySelector('#mpSearchInput');
    const listEl = el.querySelector('#mpList');

    // Thêm thanh chuyển nhanh Lớp học / Giáo viên trong picker nếu chưa có
    let modeBar = el.querySelector('#mpEntityModeBar');
    if (!modeBar) {
      modeBar = document.createElement('div');
      modeBar.id = 'mpEntityModeBar';
      modeBar.className = 'mp-mode-bar';
      modeBar.innerHTML = `
        <button type="button" class="mp-mode-btn" data-mp-mode="class">Lớp học</button>
        <button type="button" class="mp-mode-btn" data-mp-mode="teacher">Giáo viên</button>
      `;
      searchWrap.insertAdjacentElement('beforebegin', modeBar);
    }
    modeBar.style.display = 'grid';

    // Xóa tạm ô lọc phụ để đọc đầy đủ danh sách Lớp / GV
    const clearMainFilter = () => {
      if (searchInpMain && searchInpMain.value) {
        searchInpMain.value = '';
        searchInpMain.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const chips = document.querySelectorAll('#mobileGradeFilterBar .grade-chip');
      chips.forEach((c) => c.classList.toggle('active', (c.dataset.grade || '') === ''));
    };

    const readCurrentItems = () => {
      return Array.from(entityList.querySelectorAll('.entity-item')).map((row, idx) => ({
        idx,
        name: (row.querySelector('.entity-name')?.textContent || '').trim(),
        sub: (row.querySelector('.entity-subcode')?.textContent || '').trim(),
        meta: (row.querySelector('.entity-meta')?.textContent || '').trim(),
        active: row.classList.contains('active'),
        row
      }));
    };

    const renderEntityList = (filterRaw) => {
      const isTeacherTab = !!(tabTeachers && tabTeachers.classList.contains('active'));
      const clsCount = (document.getElementById('countClasses')?.textContent || '').trim();
      const teaCount = (document.getElementById('countTeachers')?.textContent || '').trim();
      titleEl.textContent = isTeacherTab ? `Chọn nhanh Giáo viên (${teaCount})` : `Chọn nhanh Lớp học (${clsCount})`;

      const bCls = modeBar.querySelector('[data-mp-mode="class"]');
      const bTea = modeBar.querySelector('[data-mp-mode="teacher"]');
      bCls.textContent = clsCount ? `Lớp học (${clsCount})` : 'Lớp học';
      bTea.textContent = teaCount ? `Giáo viên (${teaCount})` : 'Giáo viên';
      bCls.classList.toggle('active', !isTeacherTab);
      bTea.classList.toggle('active', isTeacherTab);

      const items = readCurrentItems();
      const q = stripVi(filterRaw || '').trim();
      const filtered = q
        ? items.filter((it) => stripVi(`${it.name} ${it.sub}`).includes(q))
        : items;

      listEl.innerHTML = '';
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'mp-empty';
        empty.textContent = 'Không tìm thấy kết quả phù hợp.';
        listEl.appendChild(empty);
        return;
      }

      filtered.forEach((it) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mp-option' + (it.active ? ' selected' : '');
        const left = document.createElement('div');
        left.style.cssText = 'display:flex;flex-direction:column;gap:1px;min-width:0;flex:1;';
        const nameEl = document.createElement('span');
        nameEl.textContent = it.name;
        left.appendChild(nameEl);
        if (it.sub) {
          const subEl = document.createElement('span');
          subEl.textContent = it.sub;
          subEl.style.cssText = 'font-size:11.5px;font-weight:500;color:#64748b;';
          left.appendChild(subEl);
        }
        btn.appendChild(left);

        const right = document.createElement('div');
        right.style.cssText = 'display:flex;align-items:center;gap:8px;flex-shrink:0;';
        if (it.meta) {
          const metaEl = document.createElement('span');
          metaEl.textContent = it.meta;
          metaEl.style.cssText = 'font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:#f1f5f9;color:#475569;';
          right.appendChild(metaEl);
        }
        if (it.active) {
          const chk = document.createElement('span');
          chk.className = 'mp-check';
          chk.textContent = '✓';
          right.appendChild(chk);
        }
        btn.appendChild(right);

        btn.addEventListener('click', () => {
          it.row.click();
          closeMobilePicker();
        });
        listEl.appendChild(btn);
      });
    };

    modeBar.querySelector('[data-mp-mode="class"]').onclick = () => {
      if (tabClasses) tabClasses.click();
      clearMainFilter();
      searchInp.value = '';
      renderEntityList('');
    };
    modeBar.querySelector('[data-mp-mode="teacher"]').onclick = () => {
      if (tabTeachers) tabTeachers.click();
      clearMainFilter();
      searchInp.value = '';
      renderEntityList('');
    };

    clearMainFilter();
    searchWrap.style.display = 'block';
    searchInp.value = '';
    searchInp.placeholder = '🔍 Nhập tên GV hoặc lớp...';
    let entComposing = false;
    searchInp.oncompositionstart = () => { entComposing = true; };
    searchInp.oncompositionend = () => { entComposing = false; renderEntityList(searchInp.value); };
    searchInp.oninput = (e) => {
      if (entComposing || (e && e.isComposing)) return;
      renderEntityList(searchInp.value);
    };

    renderEntityList('');
    el.classList.add('open');
    setTimeout(() => {
      const selItem = listEl.querySelector('.mp-option.selected');
      if (selItem && selItem.scrollIntoView) selItem.scrollIntoView({ block: 'center' });
    }, 30);
  }

  function wireCurrentEntityLabelPicker() {
    const lbl = document.getElementById('currentEntityLabel');
    if (!lbl || lbl.dataset.mpWired) return;
    lbl.dataset.mpWired = '1';
    lbl.classList.add('mobile-entity-trigger');
    lbl.title = 'Bấm để mở danh sách chọn nhanh Lớp / Giáo viên';
    lbl.addEventListener('click', () => {
      if (global.innerWidth <= 900) {
        openEntityQuickPicker();
      }
    });
  }

  function installMobileSelectInterceptor() {
    document.addEventListener('mousedown', (e) => {
      if (global.innerWidth > 900) return;
      const sel = e.target && e.target.closest ? e.target.closest('select') : null;
      if (!sel || sel.disabled || sel.multiple) return;
      e.preventDefault();
      sel.blur();
      openMobilePickerForSelect(sel);
    }, true);

    document.addEventListener('touchstart', (e) => {
      if (global.innerWidth > 900) return;
      const sel = e.target && e.target.closest ? e.target.closest('select') : null;
      if (!sel || sel.disabled || sel.multiple) return;
      sel.dataset.mpTouchStart = String(Date.now());
    }, { capture: true, passive: true });

    document.addEventListener('click', (e) => {
      if (global.innerWidth > 900) return;
      const sel = e.target && e.target.closest ? e.target.closest('select') : null;
      if (!sel || sel.disabled || sel.multiple) return;
      e.preventDefault();
      e.stopPropagation();
      sel.blur();
      openMobilePickerForSelect(sel);
    }, true);
  }

  function applyCollapsibleSection(secEl, defaultCollapsed) {
    if (!secEl || secEl.dataset.mpCollapsibleInit) return;
    if (global.innerWidth > 900) return;

    const firstChild = secEl.firstElementChild;
    if (!firstChild) return;

    const restNodes = Array.from(secEl.children).slice(1);
    if (!restNodes.length) return;

    secEl.dataset.mpCollapsibleInit = '1';
    secEl.classList.add('mp-collapsible');

    const rowCount = secEl.querySelectorAll('tbody tr').length;

    const head = document.createElement('div');
    head.className = 'mp-collapse-head';
    secEl.insertBefore(head, firstChild);
    head.appendChild(firstChild);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mp-collapse-btn';
    head.appendChild(btn);

    const body = document.createElement('div');
    body.className = 'mp-collapse-body';
    restNodes.forEach((n) => body.appendChild(n));
    secEl.appendChild(body);

    const syncState = () => {
      const collapsed = secEl.classList.contains('is-collapsed');
      if (collapsed) {
        btn.textContent = rowCount > 0 ? `Mở (${rowCount}) ▸` : 'Mở rộng ▸';
      } else {
        btn.textContent = 'Thu gọn ▾';
      }
    };

    if (defaultCollapsed) {
      secEl.classList.add('is-collapsed');
    }
    syncState();

    head.addEventListener('click', (e) => {
      e.preventDefault();
      secEl.classList.toggle('is-collapsed');
      syncState();
    });
  }

  function enhanceAuditCollapsibles() {
    if (global.innerWidth > 900) return;
    const ids = ['auditSecConflicts', 'auditSecHeavy', 'auditSecGaps'];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el || el.dataset.mpCollapsibleInit) return;
      const rows = el.querySelectorAll('tbody tr').length;
      applyCollapsibleSection(el, rows > 5);
    });
  }

  function enhanceObsSuggestCards() {
    if (global.innerWidth > 900) return;
    const host = document.getElementById('obsSuggestResultContainer');
    if (!host) return;
    host.querySelectorAll('tbody tr').forEach((tr) => {
      if (tr.dataset.mpObsCardInit) return;
      const tds = Array.from(tr.children).filter((el) => el.tagName === 'TD');
      if (tds.length < 4) return;
      tr.dataset.mpObsCardInit = '1';
      tr.classList.add('mp-obs-card', 'is-collapsed');

      // Thêm nút Chi tiết / Ẩn ngay trong ô thông tin đầu (cùng hàng Hạng & Tiết dạy)
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'mp-obs-toggle-btn';
      toggleBtn.textContent = 'Chi tiết ▸';

      const sync = () => {
        const collapsed = tr.classList.contains('is-collapsed');
        toggleBtn.textContent = collapsed ? 'Chi tiết ▸' : 'Ẩn ▾';
      };

      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        tr.classList.toggle('is-collapsed');
        sync();
      });

      tds[0].addEventListener('click', () => {
        tr.classList.toggle('is-collapsed');
        sync();
      });
      tds[1].addEventListener('click', () => {
        tr.classList.toggle('is-collapsed');
        sync();
      });

      tds[1].appendChild(toggleBtn);
    });
  }

  function installCollapsibleObserver() {
    const targets = ['auditResultContainer', 'auditPedagogyContainer'];
    targets.forEach((tid) => {
      const host = document.getElementById(tid);
      if (!host || host.dataset.mpObs) return;
      host.dataset.mpObs = '1';
      const mo = new MutationObserver(() => {
        enhanceAuditCollapsibles();
      });
      mo.observe(host, { childList: true });
    });
    const obsHost = document.getElementById('obsSuggestResultContainer');
    if (obsHost && !obsHost.dataset.mpObsSug) {
      obsHost.dataset.mpObsSug = '1';
      const mo2 = new MutationObserver(() => {
        enhanceObsSuggestCards();
      });
      mo2.observe(obsHost, { childList: true, subtree: true });
    }
    enhanceAuditCollapsibles();
    enhanceObsSuggestCards();
  }

  function syncTopbarHeightVar() {
    const tb = document.querySelector('.topbar');
    if (!tb) return;
    if (global.innerWidth <= 900) {
      const sessWrap = document.getElementById('sessTopbarWrap');
      const hasSess = !!(sessWrap && global.getComputedStyle(sessWrap).display !== 'none');
      tb.classList.toggle('mp-has-session', hasSess);
      const h = Math.ceil(tb.getBoundingClientRect().height);
      if (h > 40) {
        document.documentElement.style.setProperty('--mp-topbar-h', h + 'px');
      }
    } else {
      tb.classList.remove('mp-has-session');
      document.documentElement.style.removeProperty('--mp-topbar-h');
    }
  }

  function installTopbarHeightObserver() {
    const tb = document.querySelector('.topbar');
    if (!tb) return;
    const scheduleSync = () => {
      syncTopbarHeightVar();
      if (typeof global.requestAnimationFrame === 'function') {
        global.requestAnimationFrame(syncTopbarHeightVar);
      }
    };
    if (typeof global.ResizeObserver === 'function') {
      const ro = new global.ResizeObserver(() => scheduleSync());
      ro.observe(tb);
    }
    const sessWrap = document.getElementById('sessTopbarWrap');
    if (sessWrap && typeof global.MutationObserver === 'function') {
      const mo = new global.MutationObserver(() => scheduleSync());
      mo.observe(sessWrap, { attributes: true, attributeFilter: ['style', 'class'] });
    }
    const topCenter = document.querySelector('.topbar-center');
    if (topCenter && typeof global.MutationObserver === 'function') {
      const mo2 = new global.MutationObserver(() => scheduleSync());
      mo2.observe(topCenter, { childList: true });
    }
    global.addEventListener('load', scheduleSync);
    global.addEventListener('pageshow', scheduleSync);
    global.addEventListener('orientationchange', () => setTimeout(scheduleSync, 150));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') setTimeout(scheduleSync, 80);
    });
  }

  function syncVisualViewportVars() {
    const vv = global.visualViewport;
    if (vv && global.innerWidth <= 900) {
      document.documentElement.style.setProperty('--vv-height', Math.round(vv.height) + 'px');
      document.documentElement.style.setProperty('--vv-top', Math.max(0, Math.round(vv.offsetTop)) + 'px');
      const kbOpen = (global.innerHeight - vv.height) > 120;
      document.body.classList.toggle('mp-kb-open', kbOpen);
    } else {
      document.documentElement.style.removeProperty('--vv-height');
      document.documentElement.style.removeProperty('--vv-top');
      document.body.classList.remove('mp-kb-open');
    }
  }

  function installVisualViewportSync() {
    syncVisualViewportVars();
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', syncVisualViewportVars);
      global.visualViewport.addEventListener('scroll', syncVisualViewportVars);
    }
    document.addEventListener('focusin', (e) => {
      if (global.innerWidth > 900) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) {
        setTimeout(syncVisualViewportVars, 80);
        setTimeout(syncVisualViewportVars, 300);
      }
    }, true);
    document.addEventListener('focusout', () => {
      if (global.innerWidth > 900) return;
      setTimeout(syncVisualViewportVars, 120);
    }, true);
  }

  // ==================== XEM PHÓNG TO ẢNH TKB TOÀN MÀN HÌNH (HD 3K LIGHTBOX) ====================
  let _tkbZoomBackdrop = null;
  let _tkbZoomPct = 100;
  let _tkbZoomRotated = false;
  let _tkbZoomCustom = null; // { canvas, title, file, filename, dataUrl } khi mở từ Popup Xem nhanh TKB

  function buildZoomImageDataUrl(canvas, rotated) {
    if (!canvas || !canvas.width || !canvas.height) return '';
    if (!rotated) return canvas.toDataURL('image/png');
    const rot = document.createElement('canvas');
    rot.width = canvas.height;
    rot.height = canvas.width;
    const rctx = rot.getContext('2d');
    if (rctx) {
      rctx.fillStyle = '#ffffff';
      rctx.fillRect(0, 0, rot.width, rot.height);
      rctx.translate(rot.width, 0);
      rctx.rotate(Math.PI / 2);
      rctx.drawImage(canvas, 0, 0);
    }
    return rot.toDataURL('image/png');
  }

  function syncTkbRotateButtonUI() {
    if (!_tkbZoomBackdrop) return;
    const btn = _tkbZoomBackdrop.querySelector('#btnTzRotate');
    if (!btn) return;
    btn.classList.toggle('is-rotated', _tkbZoomRotated);
    btn.textContent = _tkbZoomRotated ? '↺ Dọc' : '↻ Xoay';
  }

  function attachHorizontalSwipe(el, opts) {
    if (!el || el.dataset.mpSwipeWired) return;
    el.dataset.mpSwipeWired = '1';
    let sx = 0;
    let sy = 0;
    let sAt = 0;
    let multi = false;
    el.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1) {
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
        sAt = Date.now();
        multi = false;
      } else {
        multi = true;
      }
    }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) multi = true;
    }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (multi || !sAt || (Date.now() - sAt) > 650) { sAt = 0; return; }
      sAt = 0;
      if (opts && typeof opts.canSwipe === 'function' && !opts.canSwipe()) return;
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) {
          if (opts && typeof opts.onNext === 'function') opts.onNext();
        } else {
          if (opts && typeof opts.onPrev === 'function') opts.onPrev();
        }
      }
    }, { passive: true });
  }

  function applyTkbZoomScale(pct) {
    if (!_tkbZoomBackdrop) return;
    _tkbZoomPct = Math.max(100, Math.min(300, Math.round(Number(pct) || 100)));
    const img = _tkbZoomBackdrop.querySelector('#tkbZoomImg');
    const stage = _tkbZoomBackdrop.querySelector('#tkbZoomStage');
    const isFit = _tkbZoomPct <= 102;
    if (img) {
      if (isFit) {
        img.style.width = 'auto';
        img.style.height = 'auto';
        img.style.maxWidth = '100%';
        img.style.maxHeight = '100%';
      } else {
        img.style.width = `${_tkbZoomPct}%`;
        img.style.height = 'auto';
        img.style.maxWidth = 'none';
        img.style.maxHeight = 'none';
      }
    }
    if (stage) {
      stage.classList.toggle('is-fit', isFit);
    }
    _tkbZoomBackdrop.querySelectorAll('.tz-preset[data-tz-pct]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.tzPct) === _tkbZoomPct);
    });
  }

  function refreshTkbZoomImage(resetScale) {
    if (!_tkbZoomBackdrop) return;
    const isCustom = !!(_tkbZoomCustom && _tkbZoomCustom.canvas);
    _tkbZoomBackdrop.classList.toggle('is-custom-view', isCustom);
    const canvas = isCustom ? _tkbZoomCustom.canvas : document.getElementById('previewCanvas');
    if (!canvas || !canvas.width || !canvas.height) return;
    const img = _tkbZoomBackdrop.querySelector('#tkbZoomImg');
    const titleEl = _tkbZoomBackdrop.querySelector('#tkbZoomTitle');
    const prevBtn = _tkbZoomBackdrop.querySelector('#btnTzPrev');
    const nextBtn = _tkbZoomBackdrop.querySelector('#btnTzNext');
    if (prevBtn) prevBtn.style.display = isCustom ? 'none' : '';
    if (nextBtn) nextBtn.style.display = isCustom ? 'none' : '';
    const entityLbl = isCustom
      ? (_tkbZoomCustom.title || 'Thời khóa biểu')
      : (document.getElementById('currentEntityLabel')?.textContent || 'Thời khóa biểu').trim();
    if (titleEl) titleEl.textContent = entityLbl;
    syncTkbRotateButtonUI();
    try {
      if (img) img.src = buildZoomImageDataUrl(canvas, _tkbZoomRotated);
    } catch (_) {}
    if (resetScale) {
      applyTkbZoomScale(100);
      const stage = _tkbZoomBackdrop.querySelector('#tkbZoomStage');
      if (stage) { stage.scrollLeft = 0; stage.scrollTop = 0; }
    }
  }

  function closeTkbZoomLightbox() {
    _tkbZoomCustom = null;
    if (_tkbZoomBackdrop) _tkbZoomBackdrop.classList.remove('open');
  }

  function ensureTkbZoomLightbox() {
    if (_tkbZoomBackdrop) return _tkbZoomBackdrop;
    const wrap = document.createElement('div');
    wrap.id = 'tkbZoomBackdrop';
    wrap.className = 'tz-backdrop';
    wrap.innerHTML = `
      <div class="tz-topbar">
        <div class="tz-nav-group">
          <button type="button" class="tz-ico-btn" id="btnTzPrev" aria-label="Trước">‹</button>
          <span class="tz-title" id="tkbZoomTitle">Thời khóa biểu</span>
          <button type="button" class="tz-ico-btn" id="btnTzNext" aria-label="Sau">›</button>
        </div>
        <div class="tz-top-actions">
          <button type="button" class="tz-share-btn" id="btnTzShare">📤 Chia sẻ</button>
          <button type="button" class="tz-close-btn" id="btnTzClose" aria-label="Đóng">✕</button>
        </div>
      </div>
      <div class="tz-stage" id="tkbZoomStage">
        <img id="tkbZoomImg" class="tz-img" alt="Ảnh Thời khóa biểu phóng to" />
      </div>
      <div class="tz-bottombar">
        <button type="button" class="tz-preset active" data-tz-pct="100">Vừa</button>
        <button type="button" class="tz-preset" data-tz-pct="150">150%</button>
        <button type="button" class="tz-preset" data-tz-pct="220">220%</button>
        <button type="button" class="tz-preset tz-rotate-btn" id="btnTzRotate" title="Xoay ngang 90° để xem khổ lớn dọc máy">↻ Xoay</button>
      </div>
    `;
    document.body.appendChild(wrap);

    wrap.querySelector('#btnTzClose').addEventListener('click', closeTkbZoomLightbox);
    wrap.querySelector('#btnTzShare').addEventListener('click', async () => {
      if (_tkbZoomCustom && _tkbZoomCustom.file) {
        const st = await shareFileSync(_tkbZoomCustom.file, _tkbZoomCustom.title || _tkbZoomCustom.filename);
        if (st === 'shared' || st === 'aborted') return;
        if (isIOSDevice()) {
          showIosLongPressImageSheet(_tkbZoomCustom.dataUrl, _tkbZoomCustom.filename, _tkbZoomCustom.title || 'Lưu ảnh TKB', _tkbZoomCustom.file);
          return;
        }
        triggerNativeAnchorDownload(_tkbZoomCustom.file, _tkbZoomCustom.filename);
        return;
      }
      shareCurrentCanvasPng();
    });
    wrap.querySelector('#btnTzPrev').addEventListener('click', () => {
      document.getElementById('btnPrevEntity')?.click();
      setTimeout(() => refreshTkbZoomImage(false), 70);
    });
    wrap.querySelector('#btnTzNext').addEventListener('click', () => {
      document.getElementById('btnNextEntity')?.click();
      setTimeout(() => refreshTkbZoomImage(false), 70);
    });
    wrap.querySelectorAll('.tz-preset[data-tz-pct]').forEach((btn) => {
      btn.addEventListener('click', () => applyTkbZoomScale(Number(btn.dataset.tzPct)));
    });
    wrap.querySelector('#btnTzRotate').addEventListener('click', () => {
      _tkbZoomRotated = !_tkbZoomRotated;
      refreshTkbZoomImage(true);
    });

    // Hỗ trợ chạm đúp (double-tap), chụm 2 ngón (pinch-to-zoom) và vuốt trái/phải đổi lớp/GV khi đang ở mức Vừa
    const stage = wrap.querySelector('#tkbZoomStage');
    let lastTapAt = 0;
    let pinchStartDist = 0;
    let pinchStartPct = 150;
    const touchDist = (t1, t2) => Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

    stage.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 2) {
        pinchStartDist = touchDist(e.touches[0], e.touches[1]);
        pinchStartPct = _tkbZoomPct;
      } else if (e.touches && e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapAt < 280) {
          e.preventDefault();
          applyTkbZoomScale(_tkbZoomPct <= 115 ? 200 : 100);
          lastTapAt = 0;
        } else {
          lastTapAt = now;
        }
      }
    }, { passive: false });

    stage.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length === 2 && pinchStartDist > 10) {
        e.preventDefault();
        const d = touchDist(e.touches[0], e.touches[1]);
        applyTkbZoomScale(pinchStartPct * (d / pinchStartDist));
      }
    }, { passive: false });

    stage.addEventListener('touchend', (e) => {
      if (!e.touches || e.touches.length < 2) pinchStartDist = 0;
    });

    attachHorizontalSwipe(stage, {
      canSwipe: () => !_tkbZoomCustom && _tkbZoomPct <= 102,
      onNext: () => {
        document.getElementById('btnNextEntity')?.click();
        setTimeout(() => refreshTkbZoomImage(false), 70);
      },
      onPrev: () => {
        document.getElementById('btnPrevEntity')?.click();
        setTimeout(() => refreshTkbZoomImage(false), 70);
      }
    });

    global.addEventListener('orientationchange', () => {
      if (_tkbZoomBackdrop && _tkbZoomBackdrop.classList.contains('open')) {
        setTimeout(() => refreshTkbZoomImage(true), 220);
      }
    });

    _tkbZoomBackdrop = wrap;
    return wrap;
  }

  function openTkbZoomLightbox(customSource) {
    const isCustom = !!(customSource && customSource.canvas && customSource.canvas.width && customSource.canvas.height);
    const canvas = isCustom ? customSource.canvas : document.getElementById('previewCanvas');
    if (!canvas || !canvas.width || !canvas.height) return;
    _tkbZoomCustom = isCustom ? customSource : null;
    _tkbZoomRotated = false;
    ensureTkbZoomLightbox();
    refreshTkbZoomImage(true);
    _tkbZoomBackdrop.classList.add('open');
  }

  // ==================== POPUP XEM NHANH TKB TẠI CHỖ TRÊN MOBILE (GIỮ NGUYÊN TAB HIỆN TẠI) ====================
  function findEntityForQuickTkb(state, entityType, rawName) {
    const type = entityType === 'teacher' ? 'teacher' : 'class';
    const pool = type === 'teacher' ? ((state && state.teachersList) || []) : ((state && state.classesList) || []);
    if (!pool.length) return null;
    const raw = String(rawName || '').trim();
    const q = stripVi(raw);
    let hit = pool.find((x) => x && (x.name === raw || x.displayName === raw));
    if (!hit && q) hit = pool.find((x) => x && (stripVi(x.name) === q || stripVi(x.displayName) === q));
    if (!hit && q && q.length >= 2) {
      const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const wb = new RegExp(`(?:^|[\\s.])${esc}(?:$|[\\s.])`);
      const wbHits = pool.filter((x) => x && (wb.test(stripVi(x.displayName)) || wb.test(stripVi(x.name))));
      if (wbHits.length === 1) hit = wbHits[0];
    }
    if (!hit && q && q.length >= 2) {
      hit = pool.find((x) => x && (stripVi(x.displayName).includes(q) || stripVi(x.name).includes(q)));
    }
    return hit || null;
  }

  function escapeQuickHtml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function buildQuickTkbLiveOverlayHtml(canvas, gridSpec) {
    const meta = canvas && canvas.__tkbLayoutMeta;
    if (!meta || !meta.width || !meta.height || !meta.dayColRects) return '';
    const now = new Date();
    const dow = now.getDay();
    if (dow < 1 || dow > 6) return '';

    const cols = (gridSpec && Array.isArray(gridSpec.columns)) ? gridSpec.columns : [];
    const reMap = {
      1: /\b(hai|t2|mon|monday|thu\s*2)\b/,
      2: /\b(ba|t3|tue|tuesday|thu\s*3)\b/,
      3: /\b(tu|t4|wed|wednesday|thu\s*4)\b/,
      4: /\b(nam|t5|thursday|thu\s*5)\b/,
      5: /\b(sau|t6|fri|friday|thu\s*6)\b/,
      6: /\b(bay|t7|sat|saturday|thu\s*7)\b/
    };
    let dayIdx = -1;
    for (let i = 0; i < cols.length; i++) {
      const lbl = stripVi((cols[i] && (cols[i].label || cols[i].name)) || '');
      if (!lbl) continue;
      if (dow === 2 && /\bbay\b/.test(lbl)) continue;
      if (dow === 4 && lbl === 'thu') { dayIdx = i; break; }
      if (reMap[dow] && reMap[dow].test(lbl)) { dayIdx = i; break; }
    }
    if (dayIdx < 0 && dow <= cols.length) dayIdx = dow - 1;
    const colRect = meta.dayColRects[dayIdx];
    if (!colRect) return '';

    const toPct = (v, tot) => `${((v / tot) * 100).toFixed(3)}%`;
    const parts = [
      `<div class="tkb-ov-col" style="left:${toPct(colRect.left, meta.width)};top:${toPct(colRect.top, meta.height)};width:${toPct(colRect.width, meta.width)};height:${toPct(colRect.height, meta.height)};">` +
        `<span class="tkb-ov-col-tag">HÔM NAY</span>` +
      `</div>`
    ];

    try {
      const defM = ['07:15', '08:05', '08:55', '09:50', '10:40'];
      const defA = ['13:30', '14:20', '15:10', '16:00', '16:50'];
      let cfg = { morning: defM, afternoon: defA };
      const rawPt = localStorage.getItem('fet_period_start_times_v1');
      if (rawPt) {
        const p = JSON.parse(rawPt);
        if (p && Array.isArray(p.morning) && p.morning.length) cfg.morning = p.morning;
        if (p && Array.isArray(p.afternoon) && p.afternoon.length) cfg.afternoon = p.afternoon;
      }
      const parseHm = (s, fb) => {
        const m = String(s || '').match(/(\d{1,2}):(\d{2})/);
        return m ? (Number(m[1]) * 60 + Number(m[2])) : fb;
      };
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const allSlots = [];
      const addSess = (arr, sIdx, base) => {
        const sts = arr.map((h, i) => parseHm(h, base + i * 50));
        sts.forEach((st, i) => {
          const nextSt = i + 1 < sts.length ? sts[i + 1] : null;
          let en = st + 45;
          if (nextSt !== null && nextSt < en) en = nextSt;
          allSlots.push({ sessIdx: sIdx, periodIdx: i, start: st, end: en });
        });
      };
      addSess(cfg.morning, 0, 435);
      addSess(cfg.afternoon, 1, 810);
      const liveSlot = allSlots.find((s) => nowMins >= s.start && nowMins < s.end);
      const nextSlot = !liveSlot ? allSlots.find((s) => s.start > nowMins) : null;
      const target = liveSlot || nextSlot;
      if (target && meta.cellRects) {
        const cRect = meta.cellRects[`${target.sessIdx}|${target.periodIdx}|${dayIdx}`];
        if (cRect) {
          parts.push(
            `<div class="tkb-ov-cell ${liveSlot ? 'is-live' : 'is-next'}" style="left:${toPct(cRect.left, meta.width)};top:${toPct(cRect.top, meta.height)};width:${toPct(cRect.width, meta.width)};height:${toPct(cRect.height, meta.height)};"></div>`
          );
        }
      }
    } catch (_) {}

    return `<div class="tkb-live-overlay mp-qtkb-live-ov" aria-hidden="true" style="display:block;">${parts.join('')}</div>`;
  }

  function openQuickTkbModal(entityType, rawName) {
    const bridge = global.__TKB_APP_BRIDGE__;
    const state = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    if (!state || !state.gridSpec || !global.CanvasRenderer || typeof global.CanvasRenderer.renderTimetableToCanvas !== 'function') {
      return false;
    }
    const type = entityType === 'teacher' ? 'teacher' : 'class';
    const entity = findEntityForQuickTkb(state, type, rawName);
    if (!entity || !entity.timetable) return false;

    const dispName = entity.displayName || entity.name;
    const titleLabel = type === 'class' ? `Lớp ${dispName}` : dispName;
    const periodCnt = Number(entity.totalPeriods) || 0;
    const subLabel = periodCnt > 0
      ? `${type === 'class' ? 'Tổng số tiết học' : 'Tổng số tiết dạy'}: ${periodCnt} tiết/tuần`
      : 'Thời khóa biểu tuần hiện tại';

    const tmpCanvas = document.createElement('canvas');
    let built = null;
    const fname = sanitizeMobileFilename(`TKB ${stripVi(titleLabel).replace(/[^a-z0-9]+/gi, ' ').trim() || 'nhanh'}.png`);
    try {
      const renderOpts = Object.assign({}, state.settings || {}, { dpiScale: 2 });
      global.CanvasRenderer.renderTimetableToCanvas(tmpCanvas, state.gridSpec, entity.timetable, renderOpts);
      built = canvasToFileSync(tmpCanvas, fname, 'image/png');
    } catch (_) {
      return false;
    }
    const liveOverlayHtml = buildQuickTkbLiveOverlayHtml(tmpCanvas, state.gridSpec);

    let telNum = '';
    if (type === 'teacher') {
      const phoneMap = buildTeacherPhoneMap();
      telNum = resolvePhoneFromNames(entity.name, phoneMap) || resolvePhoneFromNames(dispName, phoneMap);
    }

    document.getElementById('mpQuickTkbModal')?.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'mpQuickTkbModal';
    backdrop.className = 'mp-quick-tkb-backdrop thc-personal-modal';
    backdrop.innerHTML = `
      <div class="mp-qtkb-card" role="dialog" aria-modal="true" aria-label="Xem nhanh TKB ${escapeQuickHtml(titleLabel)}">
        <div class="mp-qtkb-head">
          <div class="mp-qtkb-head-txt">
            <strong>📅 ${escapeQuickHtml(titleLabel)}</strong>
            <span class="mp-qtkb-sub">${escapeQuickHtml(subLabel)}</span>
          </div>
          <div class="mp-qtkb-head-acts">
            ${telNum ? `<a class="mp-qtkb-call" href="tel:${escapeQuickHtml(telNum)}" title="Gọi nhanh (${escapeQuickHtml(telNum)})" aria-label="Gọi điện">📞</a>` : ''}
            <button type="button" class="thc-pm-close" id="btnCloseQuickTkb" aria-label="Đóng">✕</button>
          </div>
        </div>
        <div class="mp-qtkb-stage">
          <div class="mp-qtkb-img-wrap" id="mpQuickTkbImgWrap">
            <img id="imgQuickTkbPreview" src="${built.dataUrl}" alt="TKB ${escapeQuickHtml(titleLabel)}" />
            ${liveOverlayHtml}
          </div>
          <button type="button" class="mp-qtkb-zoom-btn" id="btnQuickTkbZoom">🔍 Phóng to / Xoay</button>
        </div>
        <div class="mp-qtkb-foot">
          <button type="button" class="thc-pm-btn is-teal" id="btnQuickTkbShare">📤 Chia sẻ / Lưu ảnh</button>
          <button type="button" class="thc-pm-btn is-primary" id="btnQuickTkbJump">↗ Mở Tab TKB</button>
          <button type="button" class="thc-pm-btn is-full" id="btnQuickTkbDone">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('#btnCloseQuickTkb')?.addEventListener('click', close);
    backdrop.querySelector('#btnQuickTkbDone')?.addEventListener('click', close);

    const openZoom = () => {
      openTkbZoomLightbox({
        canvas: tmpCanvas,
        title: titleLabel,
        file: built.file,
        filename: fname,
        dataUrl: built.dataUrl
      });
    };
    backdrop.querySelector('#mpQuickTkbImgWrap')?.addEventListener('click', openZoom);
    backdrop.querySelector('#btnQuickTkbZoom')?.addEventListener('click', openZoom);

    backdrop.querySelector('#btnQuickTkbShare')?.addEventListener('click', async () => {
      const st = await shareFileSync(built.file, `TKB ${titleLabel}`);
      if (st === 'shared' || st === 'aborted') return;
      if (isIOSDevice()) {
        showIosLongPressImageSheet(built.dataUrl, fname, `TKB ${titleLabel}`, built.file);
        return;
      }
      triggerNativeAnchorDownload(built.file, fname);
    });

    backdrop.querySelector('#btnQuickTkbJump')?.addEventListener('click', () => {
      close();
      if (global.ProcMobileView && typeof global.ProcMobileView.close === 'function') {
        global.ProcMobileView.close();
      }
      if (bridge && typeof bridge.__mpOrigOpenEntityInTkb === 'function') {
        bridge.__mpOrigOpenEntityInTkb(type, entity.name);
      } else if (bridge && typeof bridge.openEntityInTkb === 'function') {
        bridge.openEntityInTkb(type, entity.name, { forceTab: true });
      }
    });

    return true;
  }

  function installMobileQuickTkbInterceptor() {
    if (isDesktopExe()) return;
    const hookBridge = () => {
      const bridge = global.__TKB_APP_BRIDGE__;
      if (!bridge || typeof bridge.openEntityInTkb !== 'function' || bridge.__mpQuickTkbPatched) return;
      const origOpen = bridge.openEntityInTkb.bind(bridge);
      bridge.__mpQuickTkbPatched = true;
      bridge.__mpOrigOpenEntityInTkb = origOpen;
      bridge.openEntityInTkb = (entityType, rawName, opts) => {
        if (global.innerWidth <= 900 && !isDesktopExe() && !(opts && opts.forceTab)) {
          if (openQuickTkbModal(entityType, rawName)) return true;
        }
        return origOpen(entityType, rawName);
      };
    };
    hookBridge();
    setTimeout(hookBridge, 180);
    setTimeout(hookBridge, 800);
    global.addEventListener('load', hookBridge);

    // Chặn thống nhất toàn app trên Mobile để luôn mở Popup Xem nhanh TKB tại chỗ:
    // 1) Nút "TKB ↗" trong Tra cứu nhanh (#globalQuickSearchBackdrop)
    // 2) Tên GV trong Dự giờ / GV trống tiết / Họp Tổ (.free-teacher-link)
    // 3) Tên GV / Lớp trong Danh bạ (#scDirectoryList .sc-entity-title)
    if (!document.body.dataset.mpGqsOpenPatched) {
      document.body.dataset.mpGqsOpenPatched = '1';
      document.addEventListener('click', (e) => {
        if (global.innerWidth > 900 || isDesktopExe()) return;
        const target = e.target;
        if (!target || !target.closest) return;

        // 1) Tra cứu nhanh -> TKB ↗
        const gqsBtn = target.closest('#globalQuickSearchBackdrop .js-gsearch-open');
        if (gqsBtn) {
          const kind = gqsBtn.dataset.kind || 'class';
          const name = gqsBtn.dataset.name || '';
          if (!name) return;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const qsBack = document.getElementById('globalQuickSearchBackdrop');
          if (qsBack) qsBack.remove();
          openQuickTkbModal(kind, name);
          return;
        }

        // 2) Dự giờ -> GV trống tiết / Họp Tổ (.free-teacher-link) -> nâng cấp từ popup cũ PC sang Popup Mobile v102
        const freeTeaBtn = target.closest('#freeResultContainer .free-teacher-link[data-t], #groupFreeResultContainer .free-teacher-link[data-t]');
        if (freeTeaBtn) {
          const tName = (freeTeaBtn.dataset.t || freeTeaBtn.textContent || '').trim();
          if (!tName) return;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          openQuickTkbModal('teacher', tName);
          return;
        }

        // 3) Danh bạ (#scDirectoryList .sc-entity-title) -> mở xem nhanh TKB ngay trên Danh bạ
        const dirTitle = target.closest('#scDirectoryList .sc-entity-title');
        if (dirTitle) {
          const row = dirTitle.closest('.sc-dir-row');
          const isCls = !!(row && row.querySelector('.tag-class'));
          const rawName = (dirTitle.getAttribute('title') || dirTitle.textContent || '').trim();
          if (!rawName) return;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          openQuickTkbModal(isCls ? 'class' : 'teacher', rawName);
        }
      }, true);
    }
  }

  function wireTkbImageZoomLightbox() {
    const wrapper = document.getElementById('canvasWrapper');
    const canvas = document.getElementById('previewCanvas');
    if (!wrapper || !canvas || wrapper.dataset.tzWired) return;
    wrapper.dataset.tzWired = '1';

    if (!wrapper.querySelector('.mp-zoom-hint-pill')) {
      const hint = document.createElement('button');
      hint.type = 'button';
      hint.className = 'mp-zoom-hint-pill';
      hint.textContent = '🔍 Phóng to';
      hint.addEventListener('click', (e) => {
        e.stopPropagation();
        openTkbZoomLightbox();
      });
      wrapper.appendChild(hint);
    }

    let lastCanvasSwipeAt = 0;
    attachHorizontalSwipe(canvas, {
      canSwipe: () => global.innerWidth <= 900,
      onNext: () => {
        lastCanvasSwipeAt = Date.now();
        document.getElementById('btnNextEntity')?.click();
      },
      onPrev: () => {
        lastCanvasSwipeAt = Date.now();
        document.getElementById('btnPrevEntity')?.click();
      }
    });

    canvas.addEventListener('click', () => {
      if (Date.now() - lastCanvasSwipeAt < 380) return;
      if (global.innerWidth <= 900) {
        openTkbZoomLightbox();
      }
    });
  }

  // ==================== 1) TÌM NHANH TRONG DANH BẠ TRÊN ĐIỆN THOẠI ====================
  function wireMobileDirectorySearch() {
    const dirList = document.getElementById('scDirectoryList');
    if (!dirList || document.getElementById('mpDirSearchWrap')) return;

    const wrap = document.createElement('div');
    wrap.id = 'mpDirSearchWrap';
    wrap.className = 'mp-dir-search-wrap';
    wrap.innerHTML = `
      <div class="mp-dir-input-row">
        <input type="text" inputmode="search" id="mpDirSearchInput" class="mp-dir-search-input" placeholder="🔍 Tìm nhanh tên Lớp, GV, Tổ CM, SĐT..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
        <button type="button" id="btnMpDirSearchClear" class="mp-dir-clear-btn" aria-label="Xóa tìm kiếm" style="display:none;">✕</button>
      </div>
      <div class="mp-dir-type-bar" role="group" aria-label="Lọc nhanh danh bạ">
        <button type="button" class="mp-dir-type-btn active" data-mp-dtype="all">Tất cả</button>
        <button type="button" class="mp-dir-type-btn" data-mp-dtype="class">🏫 Lớp học</button>
        <button type="button" class="mp-dir-type-btn" data-mp-dtype="teacher">👤 Giáo viên</button>
      </div>
      <div class="mp-dir-count" id="mpDirFilterCount"></div>
    `;
    dirList.parentElement.insertBefore(wrap, dirList);

    const inp = wrap.querySelector('#mpDirSearchInput');
    const clearBtn = wrap.querySelector('#btnMpDirSearchClear');
    const countEl = wrap.querySelector('#mpDirFilterCount');
    let activeType = 'all';

    const enhanceCompactRows = () => {
      dirList.querySelectorAll('.sc-dir-row').forEach((row) => {
        if (row.dataset.mpCompactWired) return;
        row.dataset.mpCompactWired = '1';
        const nameCol = row.querySelector('.sc-row-info');
        if (!nameCol) return;
        const selects = row.querySelectorAll('select.sc-inline-input');
        const inputs = row.querySelectorAll('input.sc-inline-input');
        const deptSel = selects[1] || null;
        const emailInp = inputs[0] || null;
        const zaloInp = inputs[1] || null;

        const right = document.createElement('div');
        right.className = 'mp-dir-row-right';
        right.innerHTML = `
          <span class="mp-dir-summary-txt"></span>
          <a class="mp-dir-call-btn" style="display:none;" title="Gọi điện nhanh" aria-label="Gọi điện">📞</a>
          <button type="button" class="mp-dir-edit-btn">Sửa ▾</button>
        `;
        nameCol.appendChild(right);

        const sumEl = right.querySelector('.mp-dir-summary-txt');
        const callEl = right.querySelector('.mp-dir-call-btn');
        const editBtn = right.querySelector('.mp-dir-edit-btn');

        const refreshSummary = () => {
          const deptVal = deptSel && !deptSel.disabled ? (deptSel.value || '').trim() : '';
          const rawPhone = zaloInp ? (zaloInp.value || '').trim() : '';
          const cleanPhone = rawPhone.replace(/[^\d+]/g, '');
          const rawEmail = emailInp ? (emailInp.value || '').trim() : '';
          // Ưu tiên hiện SĐT trước để không bị tên Tổ CM dài che mất số ngay cạnh nút gọi 📞
          const summaryTxt = rawPhone || deptVal || rawEmail || 'Chưa có SĐT';
          sumEl.textContent = summaryTxt;
          sumEl.classList.toggle('is-muted', !rawPhone && !deptVal && !rawEmail);
          if (cleanPhone.length >= 8) {
            callEl.href = 'tel:' + cleanPhone;
            callEl.style.display = 'inline-flex';
          } else {
            callEl.removeAttribute('href');
            callEl.style.display = 'none';
          }
        };

        const toggleExpand = () => {
          const exp = row.classList.toggle('is-expanded');
          editBtn.textContent = exp ? 'Thu ▴' : 'Sửa ▾';
        };

        callEl.addEventListener('click', (e) => e.stopPropagation());
        editBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleExpand();
        });
        nameCol.addEventListener('click', (e) => {
          if (global.innerWidth > 900) return;
          if (e.target && e.target.closest && e.target.closest('.sc-entity-title, .mp-dir-call-btn, .mp-dir-edit-btn')) return;
          toggleExpand();
        });
        if (deptSel) deptSel.addEventListener('change', refreshSummary);
        if (zaloInp) zaloInp.addEventListener('change', refreshSummary);
        if (emailInp) emailInp.addEventListener('change', refreshSummary);
        refreshSummary();
      });
    };

    const applyFilter = () => {
      enhanceCompactRows();
      if (global.innerWidth > 900) {
        dirList.querySelectorAll('.sc-dir-row').forEach((r) => r.classList.remove('mp-dir-hidden'));
        return;
      }
      const q = stripVi(inp.value || '').trim();
      if (clearBtn) clearBtn.style.display = q ? 'inline-flex' : 'none';
      const rows = Array.from(dirList.querySelectorAll('.sc-dir-row'));
      let shown = 0;
      rows.forEach((row) => {
        const isCls = !!row.querySelector('.tag-class');
        const typeOk = activeType === 'all' || (activeType === 'class' ? isCls : !isCls);
        if (!typeOk) {
          row.classList.add('mp-dir-hidden');
          return;
        }
        if (!q) {
          row.classList.remove('mp-dir-hidden');
          shown++;
          return;
        }
        const vals = Array.from(row.querySelectorAll('input, select')).map((el) => {
          if (el.tagName === 'SELECT') return el.options[el.selectedIndex] ? el.options[el.selectedIndex].textContent : '';
          return el.value || '';
        }).join(' ');
        const hay = stripVi((row.textContent || '') + ' ' + vals);
        const tokens = q.split(/\s+/).filter(Boolean);
        const hit = tokens.every((tk) => hay.includes(tk));
        row.classList.toggle('mp-dir-hidden', !hit);
        if (hit) shown++;
      });

      let emptyMsg = dirList.querySelector('.mp-dir-nohit');
      if (rows.length > 0 && shown === 0) {
        if (!emptyMsg) {
          emptyMsg = document.createElement('div');
          emptyMsg.className = 'mp-dir-nohit';
          emptyMsg.textContent = 'Không tìm thấy Lớp hoặc Giáo viên nào khớp từ khóa.';
          dirList.appendChild(emptyMsg);
        }
      } else if (emptyMsg) {
        emptyMsg.remove();
      }

      if (countEl) {
        countEl.textContent = rows.length ? `Đang hiện ${shown}/${rows.length} mục` : '';
      }
    };

    let composing = false;
    inp.addEventListener('compositionstart', () => { composing = true; });
    inp.addEventListener('compositionend', () => { composing = false; applyFilter(); });
    inp.addEventListener('input', (e) => {
      if (composing || (e && e.isComposing)) return;
      applyFilter();
    });
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        inp.value = '';
        applyFilter();
        inp.focus();
      });
    }
    wrap.querySelectorAll('.mp-dir-type-btn').forEach((b) => {
      b.addEventListener('click', () => {
        activeType = b.dataset.mpDtype || 'all';
        wrap.querySelectorAll('.mp-dir-type-btn').forEach((x) => x.classList.toggle('active', x === b));
        applyFilter();
      });
    });

    if (typeof global.MutationObserver === 'function') {
      const mo = new global.MutationObserver(() => applyFilter());
      mo.observe(dirList, { childList: true });
    }
    global.addEventListener('resize', applyFilter);
  }

  // ==================== 2) THU GỌN / GHIM KHUNG XEM TRƯỚC TKB KHI CHỈNH MÀU TRÊN ĐT ====================
  function wireMobileSettingsPreviewControls() {
    const card = document.getElementById('settingsSidePreviewCard');
    const head = card && card.querySelector('.settings-side-preview-head');
    if (!card || !head || card.querySelector('.mp-prev-controls')) return;

    const bar = document.createElement('div');
    bar.className = 'mp-prev-controls';
    bar.innerHTML = `
      <button type="button" class="mp-prev-btn" id="btnMpPrevPin">📌 Ghim đầu trang</button>
      <button type="button" class="mp-prev-btn" id="btnMpPrevCollapse">▾ Thu gọn ảnh</button>
    `;
    head.appendChild(bar);

    const pinBtn = bar.querySelector('#btnMpPrevPin');
    const colBtn = bar.querySelector('#btnMpPrevCollapse');

    const syncBtns = () => {
      const pinned = card.classList.contains('mp-prev-pinned');
      const collapsed = card.classList.contains('mp-prev-collapsed');
      pinBtn.classList.toggle('is-active', pinned);
      pinBtn.textContent = pinned ? '📌 Đang ghim ✓' : '📌 Ghim đầu trang';
      colBtn.classList.toggle('is-active', collapsed);
      colBtn.textContent = collapsed ? '▸ Mở xem trước' : '▾ Thu gọn ảnh';
    };

    pinBtn.addEventListener('click', () => {
      const nextPin = !card.classList.contains('mp-prev-pinned');
      card.classList.toggle('mp-prev-pinned', nextPin);
      if (nextPin) card.classList.remove('mp-prev-collapsed');
      syncBtns();
    });
    colBtn.addEventListener('click', () => {
      const nextCol = !card.classList.contains('mp-prev-collapsed');
      card.classList.toggle('mp-prev-collapsed', nextCol);
      if (nextCol) card.classList.remove('mp-prev-pinned');
      syncBtns();
    });
    syncBtns();
  }

  // ==================== 3) NÚT TRÒN NHỎ LÊN ĐẦU TRANG KHI CUỘN SÂU TRÊN ĐT ====================
  function wireMobileScrollTopButton() {
    if (document.getElementById('btnMobileScrollTop')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnMobileScrollTop';
    btn.className = 'mp-scroll-top-btn';
    btn.setAttribute('aria-label', 'Lên đầu trang');
    btn.title = 'Lên đầu trang';
    btn.textContent = '↑';

    let lastScrollHost = null;
    btn.addEventListener('click', () => {
      try {
        global.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (_) {
        global.scrollTo(0, 0);
      }
      if (lastScrollHost && lastScrollHost !== document && lastScrollHost !== document.documentElement && lastScrollHost !== document.body) {
        try { lastScrollHost.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) { lastScrollHost.scrollTop = 0; }
      }
      btn.classList.remove('is-show');
    });
    document.body.appendChild(btn);

    const updateVis = (evt) => {
      if (global.innerWidth > 900) {
        btn.classList.remove('is-show');
        return;
      }
      const target = evt && evt.target;
      if (target && target !== document && target !== global && typeof target.scrollTop === 'number') {
        lastScrollHost = target;
      }
      const hasOpenOverlay = Boolean(
        document.querySelector('.tz-backdrop.open, .mp-backdrop.open, .mobile-more-backdrop.open, .pmv-backdrop.open, #quickNotesBackdrop, #globalQuickSearchBackdrop')
      );
      const winY = global.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
      const hostY = (lastScrollHost && typeof lastScrollHost.scrollTop === 'number') ? lastScrollHost.scrollTop : 0;
      btn.classList.toggle('is-show', !hasOpenOverlay && Math.max(winY, hostY) > 320);
    };

    global.addEventListener('scroll', updateVis, { passive: true });
    document.addEventListener('scroll', updateVis, { passive: true, capture: true });
    global.addEventListener('resize', updateVis, { passive: true });
  }

  // ==================== 4) THANH BÁO NGOẠI TUYẾN NHẸ TRÊN ĐIỆN THOẠI ====================
  function wireMobileOfflineBanner() {
    if (document.getElementById('mpOfflineBanner')) return;
    const bar = document.createElement('div');
    bar.id = 'mpOfflineBanner';
    bar.className = 'mp-offline-banner';
    bar.setAttribute('role', 'status');
    bar.textContent = '📡 Đang ngoại tuyến — vẫn xem TKB & lịch đã lưu bình thường';
    document.body.appendChild(bar);

    const syncOnline = () => {
      const offline = navigator.onLine === false;
      bar.classList.toggle('is-offline', offline);
      document.body.classList.toggle('mp-is-offline', offline);
      if (offline && global.innerWidth <= 900) {
        const bh = Math.ceil(bar.getBoundingClientRect().height || 28);
        document.documentElement.style.setProperty('--mp-offline-h', bh + 'px');
      } else {
        document.documentElement.style.setProperty('--mp-offline-h', '0px');
      }
    };
    global.addEventListener('offline', syncOnline);
    global.addEventListener('online', syncOnline);
    global.addEventListener('resize', syncOnline, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') syncOnline();
    });
    syncOnline();
  }

  function cleanupReloadParam() {
    try {
      const u = new URL(global.location.href);
      if (u.searchParams.has('r')) {
        u.searchParams.delete('r');
        global.history.replaceState(null, '', u.pathname + (u.search || '') + (u.hash || ''));
      }
    } catch (_) {}
  }

  function init() {
    cleanupReloadParam();
    installMobileDownloadPatch();
    installMobileQuickTkbInterceptor();
    registerServiceWorker();
    captureInstallPrompt();
    updateMobileClass();
    cleanMobileLabels();
    installDynamicLabelObserver();
    buildMobileNav();
    syncTopbarHeightVar();
    installTopbarHeightObserver();
    installVisualViewportSync();
    installMobileSelectInterceptor();
    installCollapsibleObserver();
    global.addEventListener('resize', () => {
      updateMobileClass();
      cleanMobileLabels();
      syncTopbarHeightVar();
      syncVisualViewportVars();
      enhanceAuditCollapsibles();
    });
    setTimeout(syncTopbarHeightVar, 200);
    setTimeout(syncTopbarHeightVar, 800);
    setTimeout(syncTopbarHeightVar, 1800);
    injectMobileShareButton();
    injectZaloPcMobileNotice();
    wireCurrentEntityLabelPicker();
    wireTkbImageZoomLightbox();
    wireMobileDirectorySearch();
    wireMobileSettingsPreviewControls();
    wireMobileScrollTopButton();
    wireMobileOfflineBanner();
    const uncollapseCardsOnMobile = () => {
      if (global.innerWidth > 900) return;
      document.querySelectorAll('.free-card.is-card-collapsed').forEach((c) => c.classList.remove('is-card-collapsed'));
    };
    uncollapseCardsOnMobile();
    setTimeout(uncollapseCardsOnMobile, 350);
    setTimeout(uncollapseCardsOnMobile, 1200);
    // Khi quay lại app trên điện thoại sau thời gian khóa máy: tự làm mới đồng hồ Trực ban thực & khung Hôm nay trên ảnh TKB
    global.addEventListener('tkb:app-resume', () => {
      try {
        if (document.getElementById('chkDutyRealtime')?.checked) {
          document.getElementById('btnDutyNow')?.click();
        }
      } catch (_) {}
      try {
        if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.refreshTkbLiveOverlay === 'function') {
          global.__TKB_APP_BRIDGE__.refreshTkbLiveOverlay();
        }
      } catch (_) {}
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.MobilePWA = {
    switchMainTab,
    syncBottomNavActive,
    shareCurrentCanvasPng,
    checkForNewVersion,
    showUpdateBanner,
    forceHardReload,
    openSelectPicker: openMobilePickerForSelect,
    openTkbZoomLightbox,
    openQuickTkbModal
  };
})(window);
