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
  const WEB_UI_VERSION = 'v506';
  global.MobilePwaVersion = WEB_UI_VERSION;

  const BANNER_THEME_KEY = 'fet_banner_theme_v1';
  const BANNER_THEMES = [
    { id: 'default', label: 'Ocean Blue (Mặc định)', grad: 'linear-gradient(135deg,#2563eb,#569ef8)', bg: '#f5f7fa' },
    { id: 'sapphire', label: 'Midnight Sapphire', grad: 'linear-gradient(135deg,#1e2a78,#6366f1)', bg: '#f4f5fc' },
    { id: 'teal', label: 'Deep Ocean Teal', grad: 'linear-gradient(135deg,#0f3d4c,#14b8a6)', bg: '#f2f9f8' },
    { id: 'titanium', label: 'Space Titanium', grad: 'linear-gradient(135deg,#0f172a,#475569)', bg: '#f4f5f7' },
    { id: 'aurora', label: 'Aurora Cobalt', grad: 'linear-gradient(135deg,#1d4ed8,#7c3aed)', bg: '#f6f5fd' }
  ];

  function applyBannerTheme(themeId, byUser) {
    const tObj = BANNER_THEMES.find((t) => t.id === themeId) || BANNER_THEMES[0];
    const valid = tObj.id;
    if (valid === 'default') document.documentElement.removeAttribute('data-banner-theme');
    else document.documentElement.setAttribute('data-banner-theme', valid);
    try {
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', tObj.bg || '#f5f7fa');
    } catch (_) {}
    try { localStorage.setItem(BANNER_THEME_KEY, valid); } catch (_) {}
    document.querySelectorAll('.tkb-theme-dot[data-theme-id], .pc-theme-pop-item[data-theme-id]').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-theme-id') === valid);
    });
    try {
      const sf = document.getElementById('substituteFrame');
      if (sf && sf.contentWindow) sf.contentWindow.postMessage({ type: 'TKB_BANNER_THEME', theme: valid }, '*');
    } catch (_) {}
    if (byUser) {
      if (global.CloudSync && typeof global.CloudSync.markDirty === 'function') global.CloudSync.markDirty();
      if (typeof global.showAppToast === 'function' && tObj) {
        global.showAppToast(`✓ Đã đổi giao diện: ${tObj.label}`);
      }
    }
  }
  try { applyBannerTheme(localStorage.getItem(BANNER_THEME_KEY) || 'default', false); } catch (_) {}
  global.TkbBannerTheme = { apply: applyBannerTheme, list: BANNER_THEMES };

  function mountPcTopbarThemePicker() {
    if (document.getElementById('btnTopbarThemePicker')) return;
    const settingsBtn = document.getElementById('btnTopbarSettings');
    if (!settingsBtn || !settingsBtn.parentElement) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnTopbarThemePicker';
    btn.className = 'btn btn-sm btn-soft topbar-flat-btn';
    btn.title = 'Chọn màu giao diện Banner & các tab (5 mẫu iOS 27)';
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg><span>Màu</span>';
    settingsBtn.parentElement.insertBefore(btn, settingsBtn);

    const pop = document.createElement('div');
    pop.id = 'pcThemePopover';
    pop.className = 'pc-theme-popover';
    const curId = localStorage.getItem(BANNER_THEME_KEY) || 'default';
    pop.innerHTML = `
      <div class="pc-theme-pop-title">Màu giao diện (PC &amp; Mobile)</div>
      ${BANNER_THEMES.map((t) => `<button type="button" class="pc-theme-pop-item${t.id === curId ? ' is-active' : ''}" data-theme-id="${t.id}"><span class="pc-theme-swatch" style="background:${t.grad};"></span><span>${t.label}</span></button>`).join('')}
    `;
    document.body.appendChild(pop);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      pop.classList.toggle('is-open');
    });
    pop.querySelectorAll('[data-theme-id]').forEach((it) => {
      it.addEventListener('click', () => {
        applyBannerTheme(it.getAttribute('data-theme-id'), true);
        pop.classList.remove('is-open');
      });
    });
    document.addEventListener('click', (e) => {
      if (!pop.classList.contains('is-open')) return;
      if (!pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
        pop.classList.remove('is-open');
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountPcTopbarThemePicker);
  else mountPcTopbarThemePicker();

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
        <div class="mp-save-img-tip"><strong>Nhấn giữ trực tiếp vào ảnh bên dưới</strong> → chọn <strong>"Lưu vào Ảnh"</strong> (hoặc bấm nút Chia sẻ bên dưới).</div>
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

    if (isDesktopExe() && !isImage && global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
      await global.ZipExporter.triggerBlobDownload(blobOrFile, safeName);
      return { ok: true, mode: 'desktop-download' };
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

  const RESTORE_TAB_KEY = 'tkb_mp_restore_tab_v1';

  function saveActiveTabForReload() {
    try {
      if (document.body.classList.contains('mp-exam-tab-active')) {
        sessionStorage.setItem(RESTORE_TAB_KEY, 'exam');
        return;
      }
      const act = document.querySelector('.main-nav-tab.active');
      const k = act ? (act.dataset.mainTab || 'data') : 'data';
      sessionStorage.setItem(RESTORE_TAB_KEY, k);
    } catch (_) {}
  }

  async function forceHardReload(newCacheName) {
    saveActiveTabForReload();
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
      document.querySelectorAll('link[rel="stylesheet"][href], script[src], iframe[src], iframe[data-src]').forEach((el) => {
        const raw = el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('data-src') || '';
        if (!raw) return;
        try {
          const u = new URL(raw, global.location.href);
          if (u.origin === origin) assetUrls.add(u.href);
        } catch (_) {}
      });
      ['./', './index.html', './substitute.html', './mobile-pwa.css', './js/mobile-pwa.js', './js/today-summary.js', './js/proc-mobile-view.js', './js/sub-log-portal.js'].forEach((p) => {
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
    const isTodaySchool = (mapKey === 'today') && !!document.querySelector('#todayHomeCard.is-school-view');
    document.body.classList.toggle('mp-today-school-lock', isTodaySchool);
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
      <button type="button" class="mbn-item" data-mbn-tab="today"><span class="mbn-ico" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg></span><span>Hôm nay</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="export"><span class="mbn-ico" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 10h18M9 14h6"/></svg></span><span>TKB</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="free"><span class="mbn-ico" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg></span><span>Dự giờ</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="audit"><span class="mbn-ico" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg></span><span>Trực ban</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="substitute"><span class="mbn-ico" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg></span><span>Dạy thay</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="exam"><span class="mbn-ico" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/></svg></span><span>Lịch thi</span></button>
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
    if (topCenter && !document.getElementById('btnMobileTopLeave')) {
      const lvBtn = document.createElement('button');
      lvBtn.type = 'button';
      lvBtn.id = 'btnMobileTopLeave';
      lvBtn.className = 'btn btn-sm btn-soft mp-leave-top-btn';
      lvBtn.title = 'Xem & xử lý đơn báo nghỉ giáo viên';
      lvBtn.innerHTML = '<span>📝 Báo nghỉ GV</span><span class="mp-leave-top-badge" id="btnMobileTopLeaveBadge" style="display:none;">0</span>';
      lvBtn.addEventListener('click', openLeaveManagerModal);
      topCenter.appendChild(lvBtn);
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
    const mmSvg = (d) => `<span class="mm-ico" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg></span>`;
    sheet.innerHTML = `
      <div class="mobile-more-panel" role="dialog" aria-modal="true" aria-label="Menu bổ sung">
        <div class="mobile-more-head">
          <strong>Tiện ích <span class="mm-ver-tag">${WEB_UI_VERSION}</span></strong>
          <button type="button" id="btnCloseMobileMore" aria-label="Đóng">✕</button>
        </div>
        <div class="mobile-more-grid">
          <button type="button" class="mm-item mm-leave-mgr" id="btnMoreLeaveManager" data-mm-action="leave">${mmSvg('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m10 14 4 4m0-4-4 4"/>')}<span>Báo nghỉ GV</span><span class="mm-leave-badge" id="mmLeavePendingBadge" style="display:none;">0</span></button>
          <button type="button" class="mm-item mm-sublog-mgr" id="btnMoreSubLog" data-mm-action="sub-log">${mmSvg('<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/>')}<span>Sổ Dạy thay</span><span class="mm-leave-badge mm-sublog-badge" id="mmSubLogBadge" style="display:none;">0</span></button>
          <button type="button" class="mm-item is-indigo" data-mm-action="monthly-report">${mmSvg('<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>')}<span>Tổng hợp tháng / HK</span></button>
          <button type="button" class="mm-item is-blue" data-mm-action="sync">${mmSvg('<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>')}<span>Đồng bộ Cloud</span></button>
          <button type="button" class="mm-item is-sky" data-mm-action="sessions">${mmSvg('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>')}<span>Quản lý Phiên TKB</span></button>
          <button type="button" class="mm-item is-blue" data-mm-action="search">${mmSvg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>')}<span>Tra cứu GV / Lớp</span></button>
          <button type="button" class="mm-item is-slate" data-mm-tab="directory">${mmSvg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>')}<span>Danh bạ &amp; Cài đặt</span></button>
          <button type="button" class="mm-item is-green" data-mm-action="hard-reload">${mmSvg('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>')}<span>Tải lại (F5)</span></button>
          <button type="button" class="mm-item mm-install" id="btnPwaInstallItem" data-mm-action="install" style="display:none;grid-column:1/-1;justify-content:center;background:linear-gradient(90deg,#2563eb,#3b82f6,#569ef8)!important;border:none!important;color:#fff!important;">Cài App lên màn hình chính</button>
        </div>
        <div class="mm-theme-row">
          <span class="mm-theme-lbl">Màu giao diện</span>
          <div class="tkb-theme-dots" role="radiogroup" aria-label="Chọn màu giao diện">
            ${BANNER_THEMES.map((t) => `<button type="button" class="tkb-theme-dot${(localStorage.getItem(BANNER_THEME_KEY) || 'default') === t.id ? ' is-active' : ''}" data-theme-id="${t.id}" title="${t.label}" aria-label="${t.label}"></button>`).join('')}
          </div>
        </div>
        <div class="mm-exam-pref-row">
          <span class="mm-exam-pref-lbl">${mmSvg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/>')}<span>Tab Lịch thi ở chân trang</span></span>
          <div class="mm-exam-pref-acts">
            <button type="button" class="mm-exam-open-btn" id="btnMmOpenExamQuick" title="Mở nhanh Lịch thi &amp; Phân phòng">Mở ›</button>
            <button type="button" class="mm-exam-toggle-btn" id="btnMmToggleExamTab" aria-pressed="true">Đang hiện</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(sheet);

    sheet.querySelectorAll('.tkb-theme-dot[data-theme-id]').forEach((dot) => {
      dot.addEventListener('click', () => {
        applyBannerTheme(dot.getAttribute('data-theme-id'), true);
      });
    });

    try {
      document.documentElement.removeAttribute('data-ui-theme');
      document.documentElement.removeAttribute('data-ui-theme-pref');
      localStorage.removeItem('tkb_ui_theme_mode_v1');
    } catch (_) {}

    const HIDE_EXAM_TAB_KEY = 'tkb_mp_hide_exam_tab_v1';
    function applyExamTabPref(hide) {
      document.body.classList.toggle('mp-hide-exam-tab', !!hide);
      const tgl = sheet.querySelector('#btnMmToggleExamTab');
      const quickBtn = sheet.querySelector('#btnMmOpenExamQuick');
      if (tgl) {
        tgl.textContent = hide ? 'Đang ẩn' : 'Đang hiện';
        tgl.classList.toggle('is-off', !!hide);
        tgl.setAttribute('aria-pressed', String(!hide));
      }
      if (quickBtn) {
        quickBtn.style.display = hide ? 'inline-flex' : 'none';
      }
      if (hide && document.body.classList.contains('mp-exam-tab-active')) {
        if (global.ProcMobileView && typeof global.ProcMobileView.close === 'function') {
          global.ProcMobileView.close();
        }
        switchMainTab('data');
      }
    }
    try {
      applyExamTabPref(localStorage.getItem(HIDE_EXAM_TAB_KEY) === '1');
    } catch (_) {
      applyExamTabPref(false);
    }
    const btnMmToggleExam = sheet.querySelector('#btnMmToggleExamTab');
    if (btnMmToggleExam) {
      btnMmToggleExam.addEventListener('click', () => {
        const nextHide = !document.body.classList.contains('mp-hide-exam-tab');
        try { localStorage.setItem(HIDE_EXAM_TAB_KEY, nextHide ? '1' : '0'); } catch (_) {}
        applyExamTabPref(nextHide);
      });
    }
    const btnMmOpenExamQuick = sheet.querySelector('#btnMmOpenExamQuick');
    if (btnMmOpenExamQuick) {
      btnMmOpenExamQuick.addEventListener('click', () => {
        closeMoreSheet();
        if (global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('schedule');
        }
      });
    }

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
        if (act === 'leave') {
          openLeaveManagerModal();
          return;
        }
        if (act === 'sub-log') {
          if (global.SubLogPortal && typeof global.SubLogPortal.openModal === 'function') {
            global.SubLogPortal.openModal('list');
          }
          return;
        }
        if (act === 'monthly-report') {
          if (global.MonthlyReport && typeof global.MonthlyReport.openModal === 'function') {
            global.MonthlyReport.openModal();
          }
          return;
        }
        if (act === 'hard-reload') {
          await forceHardReload();
          return;
        }
        if (act === 'share-app') {
          const shareUrl = window.location.origin + window.location.pathname;
          const shareTitle = 'TKB All-in-One — Trường THPT Sáng Sơn';
          if (navigator.share) {
            try {
              await navigator.share({ title: shareTitle, text: 'Ứng dụng quản lý TKB Trường THPT Sáng Sơn:', url: shareUrl });
              return;
            } catch (e) {
              if (e && e.name === 'AbortError') return;
            }
          }
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(shareUrl);
            }
            if (typeof global.showAppToast === 'function') global.showAppToast('🔗 Đã sao chép đường link ứng dụng!');
          } catch (_) {
            window.prompt('Sao chép đường link TKB All-in-One:', shareUrl);
          }
          return;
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
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg><span>Chia sẻ ảnh</span>';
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
          const shortTxt = `Nhật ký Dự giờ (${m[1]})`;
          if (cur !== shortTxt) obsSum.textContent = shortTxt;
        }
      } else if (obsSum.dataset.desktopLabel && /^(?:📒\s*)?Nhật ký Dự giờ \(\d+\)$/.test(cur)) {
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
        const ensurePillSvg = (svgHtml) => {
          if (!pill.querySelector('.fv-svg-ico')) {
            const sp = document.createElement('span');
            sp.className = 'fv-svg-ico';
            sp.setAttribute('aria-hidden', 'true');
            sp.innerHTML = svgHtml;
            pill.prepend(sp);
          }
        };
        if (/Có mặt buổi này & trống tiết\s*(\S+)/i.test(cur)) {
          pill.dataset.desktopPillTxt = cur;
          const m = cur.match(/trống tiết\s*(\S+)/i);
          ensurePillSvg('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>');
          const next = `Có mặt & trống Tiết ${m ? m[1] : ''} `;
          if (cur !== next) txtNode.textContent = next;
        } else if (/Chi tiết tiết trống cả buổi/i.test(cur)) {
          pill.dataset.desktopPillTxt = cur;
          ensurePillSvg('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>');
          const next = 'Trống cả buổi ';
          if (cur !== next) txtNode.textContent = next;
        } else if (/Nghỉ dạy cả buổi/i.test(cur)) {
          pill.dataset.desktopPillTxt = cur;
          ensurePillSvg('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>');
          const next = 'Nghỉ cả buổi ';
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
    const cleanNum = (v) => {
      let d = String(v || '').replace(/[^\d+]/g, '');
      if (!d) return '';
      if (d.startsWith('+84')) d = '0' + d.slice(3);
      else if (d.startsWith('84') && d.length >= 11) d = '0' + d.slice(2);
      else if (/^[35789]\d{8}$/.test(d)) d = '0' + d;
      return d;
    };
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
      const tMap = Object.assign(
        {},
        (parsed && parsed.teachers && typeof parsed.teachers === 'object') ? parsed.teachers : {},
        (parsed && parsed.teacher && typeof parsed.teacher === 'object') ? parsed.teacher : {}
      );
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
        const num = cleanNum(rec && (rec.zalo || rec.phone || rec.tel || rec.sdt));
        if (num.length < 8) return;
        put(k, num);
        if (rec && rec.name) put(rec.name, num);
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
    if (!document.body.classList.contains('is-mobile-ui')) return;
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
    const ids = ['auditSecConflicts', 'auditSecNoonRush', 'auditSecHeavy', 'auditSecGaps'];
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
      if (h >= 36) {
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

  let _lastVvH = -1;
  let _lastVvTop = -1;
  let _lastKbOpen = null;
  let _vvRaf = 0;

  function syncVisualViewportVars() {
    const vv = global.visualViewport;
    if (vv && global.innerWidth <= 900) {
      const nextH = Math.round(vv.height);
      const nextTop = Math.max(0, Math.round(vv.offsetTop));
      const kbOpen = (global.innerHeight - vv.height) > 120;
      if (nextH !== _lastVvH) {
        _lastVvH = nextH;
        document.documentElement.style.setProperty('--vv-height', nextH + 'px');
      }
      if (nextTop !== _lastVvTop) {
        _lastVvTop = nextTop;
        document.documentElement.style.setProperty('--vv-top', nextTop + 'px');
      }
      if (kbOpen !== _lastKbOpen) {
        _lastKbOpen = kbOpen;
        document.body.classList.toggle('mp-kb-open', kbOpen);
      }
    } else if (_lastVvH !== -1 || _lastVvTop !== -1 || _lastKbOpen) {
      _lastVvH = -1;
      _lastVvTop = -1;
      _lastKbOpen = false;
      document.documentElement.style.removeProperty('--vv-height');
      document.documentElement.style.removeProperty('--vv-top');
      document.body.classList.remove('mp-kb-open');
    }
  }

  function scheduleVisualViewportSync() {
    if (_vvRaf) return;
    _vvRaf = requestAnimationFrame(() => {
      _vvRaf = 0;
      syncVisualViewportVars();
    });
  }

  function installVisualViewportSync() {
    syncVisualViewportVars();
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', scheduleVisualViewportSync, { passive: true });
      global.visualViewport.addEventListener('scroll', scheduleVisualViewportSync, { passive: true });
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

  function getQuickTkbEffectiveStatus(state) {
    const parseAny = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return '';
      const validIso = (y, m, d) => {
        if (y < 2020 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return '';
        const dt = new Date(y, m - 1, d);
        if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      };
      let m = s.match(/(?:từ|ap dung|áp dụng)[^0-9]{0,8}(\d{1,2})[.\-_\/](\d{1,2})[.\-_\/](20\d{2})/i);
      if (m) { const ok = validIso(Number(m[3]), Number(m[2]), Number(m[1])); if (ok) return ok; }
      m = s.match(/(?:^|[^0-9])(20\d{2})[.\-_\/](0?[1-9]|1[0-2])[.\-_\/](0?[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
      if (m) { const ok = validIso(Number(m[1]), Number(m[2]), Number(m[3])); if (ok) return ok; }
      m = s.match(/(?:^|[^0-9])(0?[1-9]|[12]\d|3[01])[.\-_\/](0?[1-9]|1[0-2])[.\-_\/](20\d{2})(?:[^0-9]|$)/);
      if (m) { const ok = validIso(Number(m[3]), Number(m[2]), Number(m[1])); if (ok) return ok; }
      return '';
    };
    const sel = document.getElementById('selActiveSession');
    const curId = (sel && sel.value) || (state && state.activeSessionId) || '';
    const actSess = (state && Array.isArray(state.savedSessions) && curId)
      ? state.savedSessions.find((x) => x && x.id === curId)
      : null;
    const stateMatchesCur = !curId || !state || !state.activeSessionId || state.activeSessionId === curId;
    const effIso = (actSess && (parseAny(actSess.effectiveDate) || parseAny(actSess.name) || parseAny(actSess.sourceFileName)))
      || (sel && sel.selectedIndex >= 0 && sel.options[sel.selectedIndex] && parseAny(sel.options[sel.selectedIndex].textContent))
      || (state && stateMatchesCur && state.settings && parseAny(state.settings.effectiveDate))
      || (state && stateMatchesCur && parseAny(state.loadedFileName))
      || '';
    if (!effIso) return { isFuture: false, effIso: '', effVn: '', shortVn: '' };
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const p = effIso.split('-');
    const isFuture = effIso > todayIso;
    let isPast = false;
    if (!isFuture && state && Array.isArray(state.savedSessions) && state.savedSessions.length > 1) {
      isPast = state.savedSessions.some((s) => {
        if (!s || s.id === curId) return false;
        const sIso = parseAny(s.effectiveDate) || parseAny(s.name) || parseAny(s.sourceFileName);
        return Boolean(sIso && sIso > effIso && sIso <= todayIso);
      });
    }
    return {
      isFuture,
      isPast,
      effIso,
      effVn: `${p[2]}/${p[1]}/${p[0]}`,
      shortVn: `${p[2]}/${p[1]}`
    };
  }

  function syncFutureTkbTabRibbons() {
    const targets = [
      { hostId: 'auditScrollBody', ribbonId: 'mpAuditFutureRibbon', label: 'Trực ban' },
      { hostId: 'freeScrollBody', ribbonId: 'mpFreeFutureRibbon', label: 'Dự giờ' }
    ];
    const bridge = global.__TKB_APP_BRIDGE__;
    const state = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const effSt = getQuickTkbEffectiveStatus(state);
    const sw = (global.TodaySummary && typeof global.TodaySummary.getSwitchableTodaySession === 'function')
      ? global.TodaySummary.getSwitchableTodaySession()
      : null;

    targets.forEach((t) => {
      const host = document.getElementById(t.hostId);
      const old = document.getElementById(t.ribbonId);
      if (!effSt.isFuture || !host) {
        if (old) old.remove();
        return;
      }
      const el = old || document.createElement('div');
      el.id = t.ribbonId;
      el.className = 'mp-future-tab-ribbon';
      el.setAttribute('role', 'status');
      el.innerHTML = `
        <span class="mp-ftr-ico" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>
        <span class="mp-ftr-txt"><strong>${escapeQuickHtml(t.label)}</strong> đang đọc theo TKB tuần tới (từ <strong>${escapeQuickHtml(effSt.effVn)}</strong>)</span>
        ${sw ? `<button type="button" class="mp-ftr-btn" data-mp-ftr-sid="${escapeQuickHtml(sw.id)}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg><span>Bản ${escapeQuickHtml(sw.effShort || 'hiện hành')}</span></button>` : ''}
      `;
      if (!old) host.prepend(el);
      const btn = el.querySelector('[data-mp-ftr-sid]');
      if (btn) {
        btn.onclick = () => {
          const sid = btn.dataset.mpFtrSid;
          if (sid && global.TodaySummary && typeof global.TodaySummary.switchToSessionById === 'function') {
            global.TodaySummary.switchToSessionById(sid);
          }
        };
      }
    });
  }

  function buildQuickTkbLiveOverlayHtml(canvas, gridSpec, effSt) {
    if (effSt && (effSt.isFuture || effSt.isPast)) return '';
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

    const effSt = getQuickTkbEffectiveStatus(state);
    const dispName = entity.displayName || entity.name;
    const titleLabel = type === 'class' ? `Lớp ${dispName}` : dispName;
    const periodCnt = Number(entity.totalPeriods) || 0;
    const baseSub = periodCnt > 0
      ? `${type === 'class' ? 'Tổng số tiết học' : 'Tổng số tiết dạy'}: ${periodCnt} tiết/tuần`
      : 'Thời khóa biểu tuần hiện tại';
    const subLabel = effSt.isFuture ? `${baseSub} • ⏳ Áp dụng từ ${effSt.effVn}` : baseSub;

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
    const liveOverlayHtml = buildQuickTkbLiveOverlayHtml(tmpCanvas, state.gridSpec, effSt);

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
      closeLeaveManagerModal();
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

    let visRaf = 0;
    let visShown = false;
    let pendingTarget = null;
    const runUpdateVis = () => {
      visRaf = 0;
      if (global.innerWidth > 900) {
        if (visShown) {
          visShown = false;
          btn.classList.remove('is-show');
        }
        return;
      }
      const target = pendingTarget;
      if (target && target !== document && target !== global && typeof target.scrollTop === 'number') {
        lastScrollHost = target;
      }
      const winY = global.scrollY || document.documentElement.scrollTop || 0;
      const hostY = (lastScrollHost && typeof lastScrollHost.scrollTop === 'number') ? lastScrollHost.scrollTop : 0;
      const maxY = winY > hostY ? winY : hostY;
      let shouldShow = false;
      if (maxY > 320) {
        const hasOpenOverlay = Boolean(
          document.querySelector('.tz-backdrop.open, .mp-backdrop.open, .mobile-more-backdrop.open, .pmv-backdrop.open, #quickNotesBackdrop, #globalQuickSearchBackdrop')
        );
        shouldShow = !hasOpenOverlay;
      }
      if (shouldShow !== visShown) {
        visShown = shouldShow;
        btn.classList.toggle('is-show', shouldShow);
      }
    };
    const updateVis = (evt) => {
      pendingTarget = evt && evt.target ? evt.target : null;
      if (!visRaf) visRaf = requestAnimationFrame(runUpdateVis);
    };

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

  // ==================== MODULE QUẢN LÝ BÁO NGHỈ GV (TUẦN TỚI & NGÀY SẮP TỚI) ====================
  const LEAVE_CACHE_KEY = 'lv_cache_v1';
  const PC_LEAVE_CACHE_KEY = 'tkb_web_leave_cache_v1';
  const DEFAULT_PUBLIC_LEAVE_URL = 'https://vietphamvan0705.github.io/bao-nghi/';
  const EMBEDDED_LEAVE_SCRIPT_ID = 'AKfycbwP-_c3WjxQd6MQeqrg9PTYiMThgUXK20PXGMSDuY7crreNvj2euQUCtMdEUStU9mJw';
  const EMBEDDED_LEAVE_FORM_KEY = 'bn6dac3d0db55844c5';
  try { localStorage.removeItem('tkb_leave_cache_v1'); } catch (_) {}
  const LEAVE_DAY_NAMES = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const LEAVE_DAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const _leaveState = {
    loading: false,
    loaded: false,
    unsupported: false,
    notConfigured: false,
    lastError: '',
    lastFetchAt: 0,
    today: '',
    formKey: '',
    publicFormUrl: DEFAULT_PUBLIC_LEAVE_URL,
    schoolName: 'Trường THPT Sáng Sơn',
    note: '',
    accepting: true,
    alertsSupported: false,
    alerts: {
      enabled: true,
      emails: '',
      defaultEmail: '',
      instantMode: 'all',
      notifyOnDelete: true,
      hasTelegramBot: false,
      telegramBotTokenMasked: '',
      telegramChatId: '',
      digestEnabled: true,
      digestDays: [4, 5],
      digestHour: 16
    },
    remainingDailyQuota: null,
    alertStatusMsg: '',
    alertStatusTone: '',
    lockedWeeks: {},
    teacherCount: 0,
    teachersWithPhoneCount: 0,
    entries: [],
    activeTab: 'list',      // 'list' | 'matrix' | 'settings'
    scopeFilter: 'next',    // 'this' | 'next' | 'upcoming' | 'all'
    statusFilter: 'all',    // 'all' | 'pending' | 'applied' | 'substituted'
    searchQuery: '',
    matrixWeekMon: '',
    fetIncludePrefer: false,
    fetShowXml: false,
    modalEl: null
  };

  function lvToIso(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function lvParseIso(iso) {
    const p = String(iso || '').split('-');
    if (p.length !== 3) return null;
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
  }
  function lvAddDays(iso, delta) {
    const d = lvParseIso(iso);
    if (!d) return iso;
    d.setDate(d.getDate() + delta);
    return lvToIso(d);
  }
  function lvMondayIso(iso) {
    const d = lvParseIso(iso);
    if (!d) return iso;
    const dow = d.getDay();
    d.setDate(d.getDate() + (dow === 0 ? -6 : 1 - dow));
    return lvToIso(d);
  }
  function lvTodayIso() {
    return _leaveState.today || lvToIso(new Date());
  }
  function lvFmtDdMm(iso) {
    const p = String(iso || '').split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}` : String(iso || '');
  }
  function lvFmtDayFull(iso) {
    const d = lvParseIso(iso);
    return d ? `${LEAVE_DAY_NAMES[d.getDay()]}, ${lvFmtDdMm(iso)}` : String(iso || '');
  }
  function lvFmtDayShort(iso) {
    const d = lvParseIso(iso);
    return d ? `${LEAVE_DAY_SHORT[d.getDay()]} ${lvFmtDdMm(iso)}` : String(iso || '');
  }
  function lvDescribeScope(e) {
    if (!e) return '';
    if (e.scope === 'full') return 'Cả ngày';
    if (e.scope === 'morning') return 'Sáng (Tiết 1–5)';
    if (e.scope === 'afternoon') return 'Chiều (Tiết 1–5)';
    const parts = [];
    const m = Array.isArray(e.morningPeriods) ? e.morningPeriods : [];
    const a = Array.isArray(e.afternoonPeriods) ? e.afternoonPeriods : [];
    if (m.length === 5) parts.push('Sáng cả buổi');
    else if (m.length) parts.push('Sáng Tiết ' + m.join(','));
    if (a.length === 5) parts.push('Chiều cả buổi');
    else if (a.length) parts.push('Chiều Tiết ' + a.join(','));
    return parts.join(' + ') || 'Chưa rõ';
  }
  function lvWeekLabel(wkMon) {
    const thisMon = lvMondayIso(lvTodayIso());
    const diff = Math.round((lvParseIso(wkMon) - lvParseIso(thisMon)) / (7 * 86400000));
    const range = `${lvFmtDdMm(wkMon)} – ${lvFmtDdMm(lvAddDays(wkMon, 5))}`;
    if (diff === 0) return `Tuần này (${range})`;
    if (diff === 1) return `Tuần tới (${range})`;
    if (diff === 2) return `Tuần sau nữa (${range})`;
    return `Tuần ${range}`;
  }
  function lvWeekBucket(dateIso) {
    const today = lvTodayIso();
    const thisMon = lvMondayIso(today);
    const nextMon = lvAddDays(thisMon, 7);
    const afterNextMon = lvAddDays(thisMon, 14);
    if (dateIso < thisMon) return 'past';
    if (dateIso < nextMon) return 'this';
    if (dateIso < afterNextMon) return 'next';
    return 'upcoming';
  }

  function lvLoadCloudCfg() {
    if (global.CloudSync && typeof global.CloudSync.loadCfg === 'function') {
      return global.CloudSync.loadCfg();
    }
    try {
      const raw = localStorage.getItem('tkb_cloud_sync_cfg_v1');
      const obj = raw ? JSON.parse(raw) : {};
      return { url: String(obj.url || '').trim(), token: String(obj.token || '').trim() };
    } catch (_) {
      return { url: '', token: '' };
    }
  }

  async function lvCallAdminApi(bodyObj) {
    const cfg = lvLoadCloudCfg();
    const url = String(cfg.url || '').trim();
    const token = String(cfg.token || '').trim();
    if (!url || !token || token.length < 6) {
      const err = new Error('NOT_CONFIGURED');
      err.code = 'NOT_CONFIGURED';
      throw err;
    }
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({}, bodyObj, { token })),
      redirect: 'follow'
    });
    const txt = await resp.text();
    let json = null;
    try { json = JSON.parse(txt); } catch (_) {
      throw new Error('Phản hồi từ Apps Script không hợp lệ.');
    }
    if (json && !json.ok && /Action không hợp lệ/i.test(String(json.error || ''))) {
      const err = new Error('UNSUPPORTED_GAS');
      err.code = 'UNSUPPORTED_GAS';
      throw err;
    }
    if (!json || !json.ok) {
      throw new Error((json && json.error) || 'Lỗi kết nối máy chủ Báo nghỉ.');
    }
    return json;
  }

  function lvSaveCache() {
    const nowMs = Date.now();
    try {
      localStorage.setItem(LEAVE_CACHE_KEY, JSON.stringify({
        today: _leaveState.today,
        formKey: _leaveState.formKey,
        publicFormUrl: _leaveState.publicFormUrl || DEFAULT_PUBLIC_LEAVE_URL,
        schoolName: _leaveState.schoolName,
        note: _leaveState.note,
        accepting: _leaveState.accepting,
        alertsSupported: !!_leaveState.alertsSupported,
        alerts: _leaveState.alerts,
        remainingDailyQuota: _leaveState.remainingDailyQuota,
        lockedWeeks: _leaveState.lockedWeeks,
        teacherCount: _leaveState.teacherCount,
        teachersWithPhoneCount: _leaveState.teachersWithPhoneCount,
        entries: _leaveState.entries,
        savedAt: nowMs
      }));
    } catch (_) {}
    // Đồng bộ sang khóa đệm của bộ đối chiếu nạp TKB (v1.0.632) để 2 nơi luôn chung 1 dữ liệu tươi mới nhất
    try {
      localStorage.setItem(PC_LEAVE_CACHE_KEY, JSON.stringify({
        entries: Array.isArray(_leaveState.entries) ? _leaveState.entries : [],
        fetchedAt: nowMs,
        updatedAt: nowMs,
        today: _leaveState.today || ''
      }));
    } catch (_) {}
  }

  function lvLoadCache() {
    let loadedAny = false;
    let lvSavedAt = 0;
    try {
      const raw = localStorage.getItem(LEAVE_CACHE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && typeof d === 'object') {
          _leaveState.today = d.today || '';
          _leaveState.formKey = d.formKey || '';
          _leaveState.publicFormUrl = d.publicFormUrl || DEFAULT_PUBLIC_LEAVE_URL;
          _leaveState.schoolName = d.schoolName || 'Trường THPT Sáng Sơn';
          _leaveState.note = d.note || '';
          _leaveState.accepting = d.accepting !== false;
          _leaveState.alertsSupported = !!d.alertsSupported;
          if (d.alerts && typeof d.alerts === 'object') {
            _leaveState.alerts = Object.assign({}, _leaveState.alerts, d.alerts);
          }
          if (d.remainingDailyQuota !== undefined && d.remainingDailyQuota !== null) {
            _leaveState.remainingDailyQuota = Number(d.remainingDailyQuota);
          }
          _leaveState.lockedWeeks = d.lockedWeeks || {};
          _leaveState.teacherCount = Number(d.teacherCount) || 0;
          _leaveState.teachersWithPhoneCount = Number(d.teachersWithPhoneCount) || 0;
          _leaveState.entries = Array.isArray(d.entries) ? d.entries : [];
          lvSavedAt = Number(d.savedAt) || 0;
          loadedAny = true;
        }
      }
    } catch (_) {}
    try {
      const pcRaw = localStorage.getItem(PC_LEAVE_CACHE_KEY);
      if (pcRaw) {
        const pc = JSON.parse(pcRaw);
        const pcAt = Number((pc && pc.fetchedAt) || 0);
        if (pc && Array.isArray(pc.entries) && pcAt > lvSavedAt) {
          _leaveState.entries = pc.entries;
          if (pc.today) _leaveState.today = pc.today;
          loadedAny = true;
        }
      }
    } catch (_) {}
    return loadedAny;
  }

  function getLeaveSummary() {
    if (!_leaveState.loaded && !_leaveState.entries.length) lvLoadCache();
    const today = lvTodayIso();
    const active = (_leaveState.entries || []).filter((e) => e && e.date >= today && e.status !== 'rejected');
    const pending = active.filter((e) => e.status === 'pending');
    const thisWk = active.filter((e) => lvWeekBucket(e.date) === 'this');
    const nextWk = active.filter((e) => lvWeekBucket(e.date) === 'next');
    const upcoming = active.filter((e) => lvWeekBucket(e.date) === 'upcoming');
    const nextTeachers = new Set(nextWk.map((e) => e.teacherName));
    const thisTeachers = new Set(thisWk.map((e) => e.teacherName));
    const pendingTeachers = new Set(pending.map((e) => e.teacherName));
    return {
      totalUpcoming: active.length,
      pendingCount: pending.length,
      pendingTeachers: pendingTeachers.size,
      pendingNames: Array.from(pendingTeachers).filter(Boolean),
      thisWeekCount: thisWk.length,
      thisWeekTeachers: thisTeachers.size,
      nextWeekCount: nextWk.length,
      nextWeekTeachers: nextTeachers.size,
      futureCount: upcoming.length,
      hasFormKey: !!_leaveState.formKey,
      configured: !!(lvLoadCloudCfg().url && lvLoadCloudCfg().token.length >= 6)
    };
  }

  function updateLeaveBadges() {
    const sum = getLeaveSummary();
    const n = sum.pendingCount;
    const moreBadge = document.getElementById('mmLeavePendingBadge');
    if (moreBadge) {
      moreBadge.textContent = String(n);
      moreBadge.style.display = n > 0 ? 'inline-flex' : 'none';
    }
    const topBadge = document.getElementById('webLeaveTopBadge');
    if (topBadge) {
      topBadge.textContent = String(n);
      topBadge.style.display = n > 0 ? 'inline-flex' : 'none';
    }
    const repTabBadge = document.getElementById('reportsTabLeaveBadge');
    if (repTabBadge) {
      repTabBadge.textContent = String(n);
      repTabBadge.style.display = n > 0 ? 'inline-flex' : 'none';
    }
    const repCardBadge = document.getElementById('reportsCardLeaveBadge');
    if (repCardBadge) {
      repCardBadge.textContent = String(n);
      repCardBadge.style.display = n > 0 ? 'inline-flex' : 'none';
    }
    const mobTopBadge = document.getElementById('btnMobileTopLeaveBadge');
    if (mobTopBadge) {
      mobTopBadge.textContent = String(n);
      mobTopBadge.style.display = n > 0 ? 'inline-flex' : 'none';
    }
    const moreTopBtn = document.getElementById('btnMobileMoreTop');
    if (moreTopBtn) {
      moreTopBtn.classList.toggle('has-leave-dot', n > 0);
    }
    if (global.TodaySummary && typeof global.TodaySummary.refresh === 'function') {
      try { global.TodaySummary.refresh(); } catch (_) {}
    }
  }

  async function refreshLeaveData(opts) {
    const silent = !!(opts && opts.silent);
    const force = !!(opts && opts.force);
    const now = Date.now();
    if (silent && !force && _leaveState.lastFetchAt && (now - _leaveState.lastFetchAt < 55000)) {
      return { ok: true, cached: true };
    }
    if (_leaveState.loading) return { ok: false, busy: true };
    _leaveState.loading = true;
    _leaveState.lastError = '';
    _leaveState.unsupported = false;
    _leaveState.notConfigured = false;
    if (!silent) renderLeaveModalBody();
    try {
      const res = await lvCallAdminApi({ action: 'leaveAdminGet' });
      _leaveState.loaded = true;
      _leaveState.lastFetchAt = Date.now();
      _leaveState.today = res.today || lvToIso(new Date());
      _leaveState.formKey = res.formKey || '';
      if (res.publicFormUrl) _leaveState.publicFormUrl = res.publicFormUrl;
      _leaveState.schoolName = res.schoolName || 'Trường THPT Sáng Sơn';
      _leaveState.note = res.note || '';
      _leaveState.accepting = res.accepting !== false;
      _leaveState.notifyTeacherEmail = res.notifyTeacherEmail !== false;
      _leaveState.alertsSupported = res.alertsSupported === true || !!(res.alerts && typeof res.alerts === 'object');
      if (res.alerts && typeof res.alerts === 'object') {
        _leaveState.alerts = Object.assign({}, _leaveState.alerts, res.alerts);
      }
      if (res.remainingDailyQuota !== undefined && res.remainingDailyQuota !== null) {
        _leaveState.remainingDailyQuota = Number(res.remainingDailyQuota);
      }
      _leaveState.lockedWeeks = res.lockedWeeks || {};
      _leaveState.teacherCount = Number(res.teacherCount) || 0;
      _leaveState.teachersWithPhoneCount = Number(res.teachersWithPhoneCount) || 0;
      _leaveState.entries = Array.isArray(res.entries) ? res.entries : [];
      if (!_leaveState.matrixWeekMon) {
        _leaveState.matrixWeekMon = lvAddDays(lvMondayIso(_leaveState.today), 7);
      }
      lvSaveCache();
      updateLeaveBadges();
      return { ok: true };
    } catch (err) {
      if (err && err.code === 'NOT_CONFIGURED') _leaveState.notConfigured = true;
      else if (err && err.code === 'UNSUPPORTED_GAS') _leaveState.unsupported = true;
      else _leaveState.lastError = (err && err.message) || String(err);
      return { ok: false, error: _leaveState.lastError };
    } finally {
      _leaveState.loading = false;
      if (!silent || _leaveState.modalEl) renderLeaveModalBody();
    }
  }

  function lvBuildRosterPayload() {
    const bridge = global.__TKB_APP_BRIDGE__;
    const st = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const phoneMap = buildTeacherPhoneMap();
    const emailMap = new Map();
    try {
      const rawC = localStorage.getItem('fet_img_exporter_contacts_v1') || '';
      if (rawC) {
        const parsedC = JSON.parse(rawC);
        const tMapC = Object.assign(
          {},
          (parsedC && parsedC.teachers && typeof parsedC.teachers === 'object') ? parsedC.teachers : {},
          (parsedC && parsedC.teacher && typeof parsedC.teacher === 'object') ? parsedC.teacher : {}
        );
        Object.keys(tMapC).forEach((k) => {
          const rec = tMapC[k];
          const em = String((rec && (rec.email || rec.mail)) || '').trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return;
          emailMap.set(stripVi(k), em);
          if (rec && rec.name) emailMap.set(stripVi(rec.name), em);
          if (rec && rec.displayName) emailMap.set(stripVi(rec.displayName), em);
        });
      }
    } catch (_) {}
    const staffList = (global.ToChuyenMon && typeof global.ToChuyenMon.loadStaffList === 'function')
      ? global.ToChuyenMon.loadStaffList()
      : [];

    const findDeptFor = (rawName, dispName) => {
      if (global.ToChuyenMon && typeof global.ToChuyenMon.findStaffForTeacher === 'function') {
        try {
          const hit = global.ToChuyenMon.findStaffForTeacher(rawName, dispName);
          if (hit && hit.dept) return hit.dept;
        } catch (_) {}
      }
      const nr = stripVi(rawName);
      const nd = stripVi(dispName);
      const hit = staffList.find((s) => stripVi(s.name) === nd || stripVi(s.name) === nr);
      return (hit && hit.dept) || '';
    };

    const roster = [];
    const seen = new Set();
    const teachersList = (st && Array.isArray(st.teachersList)) ? st.teachersList : [];

    teachersList.forEach((t) => {
      if (!t || !t.name) return;
      const nm = String(t.name).trim();
      if (!nm || seen.has(nm)) return;
      seen.add(nm);
      const disp = String(t.displayName || nm).trim();
      const tel = resolvePhoneFromNames(nm, phoneMap) || resolvePhoneFromNames(disp, phoneMap);
      const digits = String(tel || '').replace(/\D+/g, '');
      const mail = emailMap.get(stripVi(nm)) || emailMap.get(stripVi(disp)) || '';
      roster.push({
        name: nm,
        displayName: disp,
        dept: findDeptFor(nm, disp),
        phoneLast4: digits.length >= 4 ? digits.slice(-4) : '',
        email: mail
      });
    });

    if (!roster.length && staffList.length) {
      staffList.forEach((s) => {
        if (!s || !s.name) return;
        const nm = String(s.name).trim();
        if (!nm || seen.has(nm)) return;
        seen.add(nm);
        const tel = resolvePhoneFromNames(nm, phoneMap);
        const digits = String(tel || '').replace(/\D+/g, '');
        const mail = emailMap.get(stripVi(nm)) || '';
        roster.push({
          name: nm,
          displayName: nm,
          dept: String(s.dept || '').trim(),
          phoneLast4: digits.length >= 4 ? digits.slice(-4) : '',
          email: mail
        });
      });
    }

    roster.sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));
    return roster;
  }

  function lvBuildPublicLink() {
    const cfg = lvLoadCloudCfg();
    const url = String(cfg.url || '').trim();
    const fk = String(_leaveState.formKey || '').trim();
    if (!url || !fk) return '';

    let base = String(_leaveState.publicFormUrl || DEFAULT_PUBLIC_LEAVE_URL).trim() || DEFAULT_PUBLIC_LEAVE_URL;
    if (!/\.html?$/i.test(base) && !base.endsWith('/')) base += '/';
    const sep = base.includes('?') ? '&' : '?';

    const m = url.match(/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec/i);
    const scriptId = (m && m[1]) ? m[1] : '';
    const isDefaultHost = base.replace(/\/+$/, '').toLowerCase() === DEFAULT_PUBLIC_LEAVE_URL.replace(/\/+$/, '').toLowerCase();

    // Khi dùng đúng trang riêng đã nhúng sẵn mã công khai: link siêu gọn không cần đuôi ?s=...&k=...
    if (isDefaultHost && scriptId === EMBEDDED_LEAVE_SCRIPT_ID) {
      if (fk === EMBEDDED_LEAVE_FORM_KEY) return base;
      return `${base}${sep}k=${encodeURIComponent(fk)}`;
    }
    if (scriptId) {
      return `${base}${sep}s=${encodeURIComponent(scriptId)}&k=${encodeURIComponent(fk)}`;
    }
    return `${base}${sep}api=${encodeURIComponent(url)}&k=${encodeURIComponent(fk)}`;
  }

  function lvGetEntriesForDate(dateIso) {
    if (!_leaveState.loaded && !_leaveState.entries.length) lvLoadCache();
    const d = String(dateIso || '').trim();
    if (!d) return [];
    return (_leaveState.entries || []).filter((e) => e && e.date === d && e.status !== 'rejected');
  }

  function lvFindDayColIdx(gridSpec, dow) {
    if (!gridSpec || !Array.isArray(gridSpec.columns)) return -1;
    const cols = gridSpec.columns;
    const reMap = {
      1: /\b(hai|t2|mon|monday|thu\s*2)\b/,
      2: /\b(ba|t3|tue|tuesday|thu\s*3)\b/,
      3: /\b(tu|t4|wed|wednesday|thu\s*4)\b/,
      4: /\b(nam|t5|thursday|thu\s*5)\b/,
      5: /\b(sau|t6|fri|friday|thu\s*6)\b/,
      6: /\b(bay|t7|sat|saturday|thu\s*7)\b/
    };
    for (let i = 0; i < cols.length; i++) {
      const lbl = stripVi((cols[i] && (cols[i].label || cols[i].name)) || '');
      if (!lbl) continue;
      if (dow === 2 && /\bbay\b/.test(lbl)) continue;
      if (dow === 4 && lbl === 'thu') return i;
      if (reMap[dow] && reMap[dow].test(lbl)) return i;
    }
    return dow >= 1 && dow <= cols.length ? dow - 1 : -1;
  }

  function lvComputeTkbImpact(entry) {
    const bridge = global.__TKB_APP_BRIDGE__;
    const st = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    if (!st || !st.gridSpec || !Array.isArray(st.teachersList) || !st.teachersList.length) {
      return { available: false, count: 0, text: '' };
    }
    const d = lvParseIso(entry.date);
    if (!d) return { available: false, count: 0, text: '' };
    const dow = d.getDay();
    if (dow < 1 || dow > 6) return { available: true, count: 0, text: 'Chủ Nhật' };
    const colIdx = lvFindDayColIdx(st.gridSpec, dow);
    if (colIdx < 0) return { available: false, count: 0, text: '' };

    const tea = findEntityForQuickTkb(st, 'teacher', entry.teacherName) || findEntityForQuickTkb(st, 'teacher', entry.teacherDisplay);
    if (!tea || !tea.timetable || !tea.timetable.cells) return { available: false, count: 0, text: '' };

    const mSet = new Set(entry.scope === 'full' || entry.scope === 'morning' ? [1,2,3,4,5] : (entry.morningPeriods || []));
    const aSet = new Set(entry.scope === 'full' || entry.scope === 'afternoon' ? [1,2,3,4,5] : (entry.afternoonPeriods || []));
    const hits = [];

    (st.gridSpec.sessions || []).forEach((sess, sIdx) => {
      const isAft = stripVi(sess.key || sess.label || '').includes('chieu') || stripVi(sess.key || '').includes('afternoon') || sIdx === 1;
      const targetSet = isAft ? aSet : mSet;
      if (!targetSet.size) return;
      (sess.rows || []).forEach((row, rIdx) => {
        const pm = String((row && (row.label || row.name)) || (rIdx + 1)).match(/(\d+)/);
        const pNum = pm ? Number(pm[1]) : (rIdx + 1);
        if (!targetSet.has(pNum)) return;
        const cells = (tea.timetable.cells[sIdx] && tea.timetable.cells[sIdx][rIdx] && tea.timetable.cells[sIdx][rIdx][colIdx]) || [];
        if (!cells.length) return;
        const clsNames = [];
        cells.forEach((c) => {
          if (Array.isArray(c.students)) {
            c.students.forEach((sn) => { if (sn && !clsNames.includes(sn)) clsNames.push(sn); });
          }
        });
        hits.push(`${isAft ? 'C' : 'S'}T${pNum}${clsNames.length ? '(' + clsNames.join('/') + ')' : ''}`);
      });
    });

    if (!hits.length) return { available: true, count: 0, text: '🟢 Đang trống tiết theo TKB hiện hành' };
    return {
      available: true,
      count: hits.length,
      text: `📚 TKB hiện hành có ${hits.length} tiết: ${hits.join(', ')}`
    };
  }

  function lvGetWeekEntries(weekMon, includeRejected) {
    const sat = lvAddDays(weekMon, 5);
    return (_leaveState.entries || []).filter((e) => {
      if (!e || !e.date) return false;
      if (!includeRejected && e.status === 'rejected') return false;
      return e.date >= weekMon && e.date <= sat;
    }).sort((a, b) => a.date.localeCompare(b.date) || String(a.teacherDisplay || a.teacherName).localeCompare(String(b.teacherDisplay || b.teacherName), 'vi'));
  }

  function lvGetActiveBaseEntries() {
    const today = lvTodayIso();
    return (_leaveState.entries || []).filter((e) => e && e.date >= today && e.status !== 'rejected');
  }

  function lvGetFilteredListEntries() {
    const q = stripVi(_leaveState.searchQuery);
    return lvGetActiveBaseEntries().filter((e) => {
      const bk = lvWeekBucket(e.date);
      if (_leaveState.scopeFilter === 'this' && bk !== 'this') return false;
      if (_leaveState.scopeFilter === 'next' && bk !== 'next') return false;
      if (_leaveState.scopeFilter === 'upcoming' && bk !== 'upcoming') return false;
      if (_leaveState.statusFilter !== 'all' && e.status !== _leaveState.statusFilter) return false;
      if (q && !stripVi(`${e.teacherDisplay} ${e.teacherName} ${e.dept} ${e.reason} ${lvFmtDayFull(e.date)}`).includes(q)) return false;
      return true;
    });
  }

  function lvBuildZaloReportText(weekMon) {
    const list = lvGetWeekEntries(weekMon, false);
    const header = `📝 TỔNG HỢP GIÁO VIÊN BÁO NGHỈ\n📅 ${lvWeekLabel(weekMon)}\n(${list.length} lượt đăng ký)`;
    if (!list.length) return header + '\n• Chưa có giáo viên nào báo nghỉ trong tuần này.';

    const byDate = new Map();
    list.forEach((e) => {
      if (!byDate.has(e.date)) byDate.set(e.date, []);
      byDate.get(e.date).push(e);
    });
    const lines = [header, ''];
    for (const [dIso, items] of byDate.entries()) {
      lines.push(`▸ ${lvFmtDayFull(dIso)} (${items.length} GV):`);
      items.forEach((e) => {
        const prio = e.priority === 'prefer' ? '[Hạn chế]' : '[Bắt buộc]';
        const st = e.status === 'applied' ? ' ✓Đã xếp TKB' : (e.status === 'substituted' ? ' ✓Đã dạy thay' : '');
        const imp = lvComputeTkbImpact(e);
        const impTxt = imp.available && imp.count > 0 ? ` — ${imp.count} tiết` : '';
        lines.push(`  • ${e.teacherDisplay || e.teacherName}: ${lvDescribeScope(e)} ${prio}${impTxt}${e.reason ? ' (' + e.reason + ')' : ''}${st}`);
      });
    }
    return lines.join('\n');
  }

  function lvBuildFetXml(weekMon, includePrefer) {
    const list = lvGetWeekEntries(weekMon, false).filter((e) => includePrefer || e.priority !== 'prefer');
    const bridge = global.__TKB_APP_BRIDGE__;
    const st = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const fetDays = (st && st.fetData && Array.isArray(st.fetData.days)) ? st.fetData.days : [];
    const fetHours = (st && st.fetData && Array.isArray(st.fetData.hours)) ? st.fetData.hours : [];
    const effMode = (st && st.gridSpec && st.gridSpec.effectiveMode) || 'fet-ma';

    const resolveSlotNames = (dow, isAfternoon, periodNum) => {
      const colIdx = dow - 1;
      if (effMode === 'fet-ma' && fetDays.length >= 12 && fetHours.length >= periodNum) {
        const dIdx = colIdx * 2 + (isAfternoon ? 1 : 0);
        const dName = (fetDays[dIdx] && fetDays[dIdx].name) || `${isAfternoon ? 'C' : 'S'}${dow + 1}`;
        const hName = (fetHours[periodNum - 1] && fetHours[periodNum - 1].name) || `Tiết ${periodNum}`;
        return { day: dName, hour: hName };
      }
      if (effMode === 'split-hours' && st && st.gridSpec && st.gridSpec.sessions) {
        const dName = (fetDays[colIdx] && fetDays[colIdx].name) || `Thứ ${dow + 1}`;
        const sess = st.gridSpec.sessions[isAfternoon ? 1 : 0];
        const row = sess && sess.rows && sess.rows[periodNum - 1];
        const hName = (row && row.rawName) || `Tiết ${periodNum}`;
        return { day: dName, hour: hName };
      }
      return { day: `${isAfternoon ? 'C' : 'S'}${dow + 1}`, hour: `Tiết ${periodNum}` };
    };

    const escXml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const groups = new Map();
    list.forEach((e) => {
      const d = lvParseIso(e.date);
      if (!d) return;
      const dow = d.getDay();
      if (dow < 1 || dow > 6) return;
      const weight = e.priority === 'prefer' ? 95 : 100;
      const key = `${e.teacherName}|||${weight}`;
      if (!groups.has(key)) {
        groups.set(key, { teacher: e.teacherName, weight, slots: new Map(), comments: [] });
      }
      const g = groups.get(key);
      const mList = e.scope === 'full' || e.scope === 'morning' ? [1,2,3,4,5] : (e.morningPeriods || []);
      const aList = e.scope === 'full' || e.scope === 'afternoon' ? [1,2,3,4,5] : (e.afternoonPeriods || []);
      mList.forEach((p) => {
        const s = resolveSlotNames(dow, false, p);
        g.slots.set(`${s.day}|||${s.hour}`, s);
      });
      aList.forEach((p) => {
        const s = resolveSlotNames(dow, true, p);
        g.slots.set(`${s.day}|||${s.hour}`, s);
      });
      g.comments.push(`${lvFmtDayShort(e.date)} ${lvDescribeScope(e)}${e.reason ? ' (' + e.reason + ')' : ''}`);
    });

    if (!groups.size) {
      return `<!-- Không có ràng buộc nghỉ nào trong ${lvWeekLabel(weekMon)} -->`;
    }

    const blocks = [`<!-- Ràng buộc GV nghỉ cho FET — ${lvWeekLabel(weekMon)} (dán vào trong <Time_Constraints_List> của file .fet) -->`];
    for (const g of groups.values()) {
      const slotArr = Array.from(g.slots.values());
      if (!slotArr.length) continue;
      blocks.push(
`  <ConstraintTeacherNotAvailableTimes>
    <Weight_Percentage>${g.weight}</Weight_Percentage>
    <Teacher>${escXml(g.teacher)}</Teacher>
    <Number_of_Not_Available_Times>${slotArr.length}</Number_of_Not_Available_Times>
${slotArr.map((s) => `    <Not_Available_Time>
      <Day>${escXml(s.day)}</Day>
      <Hour>${escXml(s.hour)}</Hour>
    </Not_Available_Time>`).join('\n')}
    <Active>true</Active>
    <Comments>${escXml(g.comments.join('; '))}</Comments>
  </ConstraintTeacherNotAvailableTimes>`
      );
    }
    return blocks.join('\n');
  }

  async function lvExportExcel(weekMon) {
    const list = lvGetWeekEntries(weekMon, true);
    if (!list.length) {
      if (global.showAppToast) global.showAppToast('Chưa có dữ liệu báo nghỉ trong tuần này để xuất Excel.');
      return;
    }
    if (!global.XlsxHelper || typeof global.XlsxHelper.buildXlsxBlob !== 'function') {
      if (global.showAppAlert) global.showAppAlert('Thiếu bộ xuất Excel (XlsxHelper).', 'Xuất Excel', 'warning');
      return;
    }
    const statusLabel = { pending: 'Chờ xử lý', applied: 'Đã đưa vào TKB', substituted: 'Đã xếp dạy thay', rejected: 'Không duyệt' };
    const rows = [[
      'STT', 'Thứ', 'Ngày', 'Giáo viên', 'Tên TKB', 'Tổ CM',
      'Buổi / Tiết nghỉ', 'Mức độ', 'Ảnh hưởng TKB hiện hành', 'Lý do', 'Trạng thái'
    ]];
    list.forEach((e, idx) => {
      const d = lvParseIso(e.date);
      const dowStr = d ? LEAVE_DAY_NAMES[d.getDay()] : '';
      const imp = lvComputeTkbImpact(e);
      rows.push([
        String(idx + 1),
        dowStr,
        lvFmtDdMm(e.date) + '/' + String(e.date).slice(0, 4),
        e.teacherDisplay || e.teacherName,
        e.teacherName,
        e.dept || '',
        lvDescribeScope(e),
        e.priority === 'prefer' ? 'Xin hạn chế xếp' : 'Bắt buộc nghỉ',
        imp.text.replace(/^[^\s]+\s+/, ''),
        e.reason || '',
        statusLabel[e.status] || e.status || ''
      ]);
    });
    const sat = lvAddDays(weekMon, 5);
    const fname = sanitizeMobileFilename(`Bao nghi GV Tuan ${lvFmtDdMm(weekMon).replace('/', '-')} den ${lvFmtDdMm(sat).replace('/', '-')}.xlsx`);
    const blob = global.XlsxHelper.buildXlsxBlob(rows, 'Bao nghi GV', [6, 12, 13, 24, 14, 24, 22, 16, 34, 28, 18]);
    await saveOrShareBlob(blob, fname, {
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      title: 'Bảng tổng hợp báo nghỉ GV',
      preferShare: isIOSDevice() && isStandalonePwaMode()
    });
    if (global.showAppToast) global.showAppToast(`✅ Đã xuất file ${fname}`);
  }

  async function lvCopyText(txt, okMsg) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(txt);
        if (global.showAppToast) global.showAppToast(okMsg || '✅ Đã copy vào bộ nhớ tạm!');
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      ta.remove();
      if (global.showAppToast) global.showAppToast(okMsg || '✅ Đã copy vào bộ nhớ tạm!');
      return true;
    } catch (_) {
      return false;
    }
  }

  function lvRenderListTabHtml() {
    const today = lvTodayIso();
    const thisMon = lvMondayIso(today);
    const nextMon = lvAddDays(thisMon, 7);
    const allActive = lvGetActiveBaseEntries();
    const cThis = allActive.filter((e) => lvWeekBucket(e.date) === 'this').length;
    const cNext = allActive.filter((e) => lvWeekBucket(e.date) === 'next').length;
    const cUp = allActive.filter((e) => lvWeekBucket(e.date) === 'upcoming').length;
    const cAll = allActive.length;

    const firstTimeBannerHtml = _leaveState.teacherCount === 0 ? `
      <div class="mp-lv-warn-box" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <span>⚠️ Chưa đồng bộ danh sách GV lên Form riêng để lấy link gửi GV.</span>
        <button type="button" class="mp-lv-btn is-primary" id="btnLvGoSetupTab">⚙️ Mở Link &amp; Cài đặt ›</button>
      </div>
    ` : '';

    const activeWeekMon = _leaveState.scopeFilter === 'this' ? thisMon : (_leaveState.scopeFilter === 'next' ? nextMon : '');
    const isWkLocked = activeWeekMon ? !!(_leaveState.lockedWeeks && _leaveState.lockedWeeks[activeWeekMon]) : false;

    const list = lvGetFilteredListEntries();
    const phoneMap = buildTeacherPhoneMap();

    const lockBarHtml = activeWeekMon ? `
      <div class="mp-lv-lockbar ${isWkLocked ? 'is-locked' : ''}">
        <div class="mp-lv-lockbar-txt">
          <strong>${escapeQuickHtml(lvWeekLabel(activeWeekMon))}</strong>
          <span class="mp-lv-lock-sub-full">${isWkLocked ? '🔒 Đã khóa — GV không thể tự sửa/đăng ký tuần này' : '🔓 Đang mở cho GV đăng ký trực tuyến'}</span>
          <span class="mp-lv-lock-sub-short">${isWkLocked ? '🔒 Đã khóa' : '🔓 Đang mở'}</span>
        </div>
        <button type="button" class="mp-lv-btn mp-lv-lock-btn ${isWkLocked ? 'is-ok' : 'is-warn'}" id="btnLvToggleWeekLock" data-wk="${activeWeekMon}" data-next-lock="${isWkLocked ? '0' : '1'}">
          ${isWkLocked ? '🔓 Mở khóa' : '🔒 Khóa tuần'}
        </button>
      </div>
    ` : '';

    const showWeekTag = _leaveState.scopeFilter === 'all' || _leaveState.scopeFilter === 'upcoming';

    const compactScope = (e) => {
      if (!e) return '';
      if (e.scope === 'full') return 'Cả ngày';
      if (e.scope === 'morning') return 'Sáng';
      if (e.scope === 'afternoon') return 'Chiều';
      return lvDescribeScope(e).replace(/\s*\(T1–T5\)/g, '');
    };

    const renderFlatDayRowHtml = (e, isMulti) => {
      const bk = lvWeekBucket(e.date);
      const isPref = e.priority === 'prefer';
      const imp = lvComputeTkbImpact(e);
      const dayShort = lvFmtDayShort(e.date).replace(' ', ', ');
      const wkTxt = showWeekTag
        ? `<span class="mp-lv-inline-wk is-${bk}">${bk === 'this' ? 'Tuần này' : (bk === 'next' ? 'Tuần tới' : 'Sắp tới')}</span>`
        : '';
      const prefTxt = isPref ? '<span class="mp-lv-inline-pref">Hạn chế</span>' : '';
      const reasonTxt = e.reason ? `<span class="mp-lv-inline-meta">· ${escapeQuickHtml(e.reason)}</span>` : '';
      const freeTxt = (imp.available && imp.count === 0) ? '<span class="mp-lv-inline-free">· Trống tiết</span>' : '';
      const subStChip = (isMulti && e.status && e.status !== 'pending')
        ? (e.status === 'applied'
          ? '<span class="mp-lv-inline-done">✓ TKB</span>'
          : (e.status === 'substituted' ? '<span class="mp-lv-inline-sub">↻ Thay</span>' : ''))
        : '';
      const impactHtml = (imp.available && imp.count > 0 && imp.text)
        ? `<div class="mp-lv-impact has-impact">${escapeQuickHtml(imp.text)}</div>`
        : '';

      return `
        <div class="mp-lv-day-row status-${escapeQuickHtml(e.status || 'pending')}">
          <div class="mp-lv-day-line">
            <i class="mp-lv-pdot ${isPref ? 'is-prefer' : 'is-must'}" title="${isPref ? 'Xin hạn chế xếp' : 'Bắt buộc nghỉ'}"></i>
            <strong class="mp-lv-day-dt">${escapeQuickHtml(dayShort)}</strong>
            <span class="mp-lv-scope-txt">${escapeQuickHtml(compactScope(e))}</span>
            ${prefTxt}${reasonTxt}${freeTxt}${wkTxt}${subStChip}
          </div>
          ${impactHtml}
          <div class="mp-lv-item-acts">
            <button type="button" class="mp-lv-act ${e.status === 'applied' ? 'is-active-ok' : ''}" data-lv-st-id="${escapeQuickHtml(e.id)}" data-lv-st="applied">✓ TKB</button>
            <button type="button" class="mp-lv-act ${e.status === 'substituted' ? 'is-active-teal' : ''}" data-lv-st-id="${escapeQuickHtml(e.id)}" data-lv-st="substituted">↻ Thay</button>
            ${e.status !== 'pending' ? `<button type="button" class="mp-lv-act" data-lv-st-id="${escapeQuickHtml(e.id)}" data-lv-st="pending">↩ Chờ</button>` : ''}
            <button type="button" class="mp-lv-act is-del" data-lv-del-id="${escapeQuickHtml(e.id)}" title="Xóa phiếu này">🗑️</button>
          </div>
        </div>
      `;
    };

    // Gộp các đơn cùng 1 Giáo viên vào chung 1 thẻ phẳng gọn (không khung lồng khung)
    const groupMap = new Map();
    list.forEach((e) => {
      const key = String(e.teacherName || e.teacherDisplay || '').trim() || e.id;
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          key,
          teacherName: e.teacherName || '',
          teacherDisplay: e.teacherDisplay || e.teacherName || '',
          entries: []
        });
      }
      groupMap.get(key).entries.push(e);
    });

    const groups = Array.from(groupMap.values()).map((g) => {
      g.entries.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
      g.pendingIds = g.entries.filter((x) => !x.status || x.status === 'pending').map((x) => x.id);
      g.pendingCount = g.pendingIds.length;
      g.earliestDate = g.entries[0] ? String(g.entries[0].date || '') : '';
      return g;
    });

    groups.sort((a, b) => {
      const pa = a.pendingCount > 0 ? 0 : 1;
      const pb = b.pendingCount > 0 ? 0 : 1;
      if (pa !== pb) return pa - pb;
      const dc = a.earliestDate.localeCompare(b.earliestDate);
      if (dc !== 0) return dc;
      return String(a.teacherDisplay).localeCompare(String(b.teacherDisplay), 'vi');
    });

    const summaryBarHtml = list.length
      ? `<div class="mp-lv-group-summary"><strong>${groups.length} giáo viên</strong> • <strong>${list.length} lượt nghỉ</strong> <span class="mp-lv-legend-mini">(<i class="mp-lv-pdot is-must"></i> Bắt buộc &nbsp;<i class="mp-lv-pdot is-prefer"></i> Hạn chế)</span></div>`
      : '';

    const itemsHtml = groups.length ? groups.map((g) => {
      const tel = resolvePhoneFromNames(g.teacherName, phoneMap) || resolvePhoneFromNames(g.teacherDisplay, phoneMap);
      const displayTitle = `${escapeQuickHtml(g.teacherDisplay || g.teacherName)}${g.teacherDisplay && g.teacherDisplay !== g.teacherName ? ' (' + escapeQuickHtml(g.teacherName) + ')' : ''}`;
      const isMulti = g.entries.length > 1;
      const allSub = g.pendingCount === 0 && g.entries.every((x) => x.status === 'substituted');
      const grpStCls = g.pendingCount > 0 ? 'status-pending' : (allSub ? 'status-substituted' : 'status-applied');

      let stBadge = '';
      if (g.pendingCount > 0) {
        stBadge = `<span class="mp-lv-tag is-pending">${isMulti ? `${g.pendingCount}/${g.entries.length} chờ` : 'Chờ xử lý'}</span>`;
      } else if (allSub) {
        stBadge = '<span class="mp-lv-tag is-teal">Đã dạy thay</span>';
      } else {
        stBadge = '<span class="mp-lv-tag is-green">Đã xếp TKB</span>';
      }

      const rowsHtml = g.entries.map((e) => renderFlatDayRowHtml(e, isMulti)).join('');
      const bulkHtml = g.pendingCount >= 2 ? `
        <button type="button" class="mp-lv-bulk-btn" data-lv-bulk-ids="${escapeQuickHtml(g.pendingIds.join(','))}" data-lv-bulk-tea="${escapeQuickHtml(g.teacherDisplay || g.teacherName)}">
          ✓ Xếp TKB cả ${g.pendingCount} ngày chờ
        </button>
      ` : '';

      return `
        <div class="mp-lv-item ${isMulti ? 'is-grouped' : ''} ${grpStCls}">
          <div class="mp-lv-item-head">
            <div class="mp-lv-tea-wrap">
              <button type="button" class="mp-lv-tea-btn" data-lv-open-tkb="${escapeQuickHtml(g.teacherName)}">${displayTitle}</button>
              ${tel ? `<a class="mp-lv-call-btn" href="tel:${escapeQuickHtml(tel)}" title="Gọi ${escapeQuickHtml(g.teacherDisplay || g.teacherName)}">📞</a>` : ''}
            </div>
            ${stBadge}
          </div>
          <div class="mp-lv-days">${rowsHtml}</div>
          ${bulkHtml}
        </div>
      `;
    }).join('') : `<div class="mp-lv-empty">Không có đơn báo nghỉ nào khớp bộ lọc hiện tại.</div>`;

    return `
      ${firstTimeBannerHtml}
      <div class="mp-lv-scope-pills">
        <button type="button" class="mp-lv-pill is-red ${_leaveState.scopeFilter === 'this' ? 'active' : ''}" data-lv-scope="this"><span class="mp-lv-p-lbl">Tuần này</span><span class="mp-lv-p-cnt">${cThis}</span></button>
        <button type="button" class="mp-lv-pill is-blue ${_leaveState.scopeFilter === 'next' ? 'active' : ''}" data-lv-scope="next"><span class="mp-lv-p-lbl">Tuần tới</span><span class="mp-lv-p-cnt">${cNext}</span></button>
        <button type="button" class="mp-lv-pill is-purple ${_leaveState.scopeFilter === 'upcoming' ? 'active' : ''}" data-lv-scope="upcoming"><span class="mp-lv-p-lbl">Sắp tới</span><span class="mp-lv-p-cnt">${cUp}</span></button>
        <button type="button" class="mp-lv-pill ${_leaveState.scopeFilter === 'all' ? 'active' : ''}" data-lv-scope="all"><span class="mp-lv-p-lbl">Tất cả</span><span class="mp-lv-p-cnt">${cAll}</span></button>
      </div>
      <div class="mp-lv-filter-row">
        <input type="search" id="inpLvSearch" class="mp-lv-search" value="${escapeQuickHtml(_leaveState.searchQuery)}" placeholder="🔍 Tìm GV, tổ, lý do..." />
        <select id="selLvStatus" class="mp-lv-select">
          <option value="all" ${_leaveState.statusFilter === 'all' ? 'selected' : ''}>Mọi trạng thái</option>
          <option value="pending" ${_leaveState.statusFilter === 'pending' ? 'selected' : ''}>⏳ Chờ xử lý</option>
          <option value="applied" ${_leaveState.statusFilter === 'applied' ? 'selected' : ''}>✅ Đã xếp TKB</option>
          <option value="substituted" ${_leaveState.statusFilter === 'substituted' ? 'selected' : ''}>🔄 Đã dạy thay</option>
        </select>
      </div>
      ${lockBarHtml}
      ${summaryBarHtml}
      <div class="mp-lv-list">${itemsHtml}</div>
    `;
  }

  function lvRenderMatrixTabHtml() {
    const today = lvTodayIso();
    const thisMon = lvMondayIso(today);
    const wkMon = _leaveState.matrixWeekMon || lvAddDays(thisMon, 7);
    const list = lvGetWeekEntries(wkMon, false);
    const isWkLocked = !!(_leaveState.lockedWeeks && _leaveState.lockedWeeks[wkMon]);

    const days = [];
    for (let i = 0; i < 6; i++) {
      const dIso = lvAddDays(wkMon, i);
      const dayEntries = list.filter((e) => e.date === dIso);
      const morning = dayEntries.filter((e) => e.scope === 'full' || e.scope === 'morning' || (Array.isArray(e.morningPeriods) && e.morningPeriods.length > 0));
      const afternoon = dayEntries.filter((e) => e.scope === 'full' || e.scope === 'afternoon' || (Array.isArray(e.afternoonPeriods) && e.afternoonPeriods.length > 0));
      days.push({ dIso, label: LEAVE_DAY_SHORT[i + 1], ddmm: lvFmtDdMm(dIso), morning, afternoon });
    }

    const renderChips = (arr, isAft) => {
      if (!arr.length) return '<span class="mp-lv-mx-none">—</span>';
      return arr.map((e) => {
        const ps = isAft
          ? (e.scope === 'full' || e.scope === 'afternoon' ? [1,2,3,4,5] : (e.afternoonPeriods || []))
          : (e.scope === 'full' || e.scope === 'morning' ? [1,2,3,4,5] : (e.morningPeriods || []));
        const pTag = ps.length === 5 ? '' : ` Tiết ${ps.join(',')}`;
        const done = e.status === 'applied' || e.status === 'substituted';
        const cls = `${e.priority === 'prefer' ? 'is-prefer' : 'is-must'}${done ? ' is-done' : ''}`;
        return `<button type="button" class="mp-lv-chip ${cls}" data-lv-open-tkb="${escapeQuickHtml(e.teacherName)}" title="${escapeQuickHtml((e.teacherDisplay || e.teacherName) + ' — ' + lvDescribeScope(e) + (e.reason ? ' (' + e.reason + ')' : ''))}">${done ? '✓ ' : ''}${escapeQuickHtml(e.teacherName)}${escapeQuickHtml(pTag)}</button>`;
      }).join('');
    };

    const xmlPreviewHtml = _leaveState.fetShowXml ? `
      <div class="mp-lv-fet-box">
        <div class="mp-lv-fet-head">
          <strong>🧩 Đoạn XML ràng buộc cho FET (<code>ConstraintTeacherNotAvailableTimes</code>)</strong>
          <label class="mp-lv-fet-chk">
            <input type="checkbox" id="chkLvFetPrefer" ${_leaveState.fetIncludePrefer ? 'checked' : ''} />
            <span>Gồm cả "Xin hạn chế xếp" (95%)</span>
          </label>
        </div>
        <textarea id="txtLvFetXml" class="mp-lv-fet-area" readonly>${escapeQuickHtml(lvBuildFetXml(wkMon, _leaveState.fetIncludePrefer))}</textarea>
        <div class="mp-lv-fet-acts">
          <button type="button" class="mp-lv-btn is-primary" id="btnLvCopyFetXml">📋 Copy XML FET</button>
          <button type="button" class="mp-lv-btn is-teal" id="btnLvDownFetXml">⬇️ Tải file (.xml)</button>
        </div>
      </div>
    ` : '';

    return `
      <div class="mp-lv-wk-nav">
        <button type="button" class="mp-lv-btn" id="btnLvMxPrev">‹ Trước</button>
        <div class="mp-lv-wk-lbl">${escapeQuickHtml(lvWeekLabel(wkMon))}</div>
        <button type="button" class="mp-lv-btn" id="btnLvMxNext">Sau ›</button>
      </div>
      <div class="mp-lv-lockbar ${isWkLocked ? 'is-locked' : ''}">
        <div class="mp-lv-lockbar-txt">
          <strong>${list.length} lượt nghỉ (${new Set(list.map((x) => x.teacherName)).size} GV)</strong>
          <span class="mp-lv-lock-sub-full">${isWkLocked ? '🔒 Đã khóa nhận đơn tuần này' : '🔓 Đang mở nhận đơn tuần này'}</span>
          <span class="mp-lv-lock-sub-short">${isWkLocked ? '🔒 Khóa' : '🔓 Mở'}</span>
        </div>
        <button type="button" class="mp-lv-btn mp-lv-lock-btn ${isWkLocked ? 'is-ok' : 'is-warn'}" id="btnLvToggleWeekLock" data-wk="${wkMon}" data-next-lock="${isWkLocked ? '0' : '1'}">
          ${isWkLocked ? '🔓 Mở khóa' : '🔒 Khóa tuần'}
        </button>
      </div>
      <div class="mp-lv-mx-legend">
        <span><i class="mp-lv-pdot is-must"></i> Bắt buộc</span>
        <span><i class="mp-lv-pdot is-prefer"></i> Hạn chế</span>
        <span><i class="mp-lv-pdot is-done"></i> Đã xử lý</span>
        <span class="mp-lv-mx-lg-tip">• Chạm tên GV xem nhanh TKB</span>
      </div>
      <div class="mp-lv-mx-wrap">
        <table class="mp-lv-mx-table">
          <thead>
            <tr>
              <th>Ngày</th>
              <th>☀️ Sáng</th>
              <th>🌤️ Chiều</th>
            </tr>
          </thead>
          <tbody>
            ${days.map((d) => `
              <tr>
                <td class="mp-lv-mx-day"><strong>${d.label}</strong><span>${d.ddmm}</span></td>
                <td class="mp-lv-mx-cell">${renderChips(d.morning, false)}</td>
                <td class="mp-lv-mx-cell">${renderChips(d.afternoon, true)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="mp-lv-export-grid">
        <button type="button" class="mp-lv-btn is-primary" id="btnLvCopyZalo">📋 Copy báo cáo Zalo</button>
        <button type="button" class="mp-lv-btn is-teal" id="btnLvExportXlsx">📊 Xuất Excel (.xlsx)</button>
        <button type="button" class="mp-lv-btn is-amber" id="btnLvToggleFetXml">🧩 ${_leaveState.fetShowXml ? 'Ẩn XML FET' : 'Xuất XML FET'}</button>
      </div>
      ${xmlPreviewHtml}
    `;
  }

  function lvRenderSettingsTabHtml() {
    const link = lvBuildPublicLink();
    const rosterCount = _leaveState.teacherCount;
    const phoneCount = _leaveState.teachersWithPhoneCount;
    const needsRoster = rosterCount === 0;

    return `
      <div class="mp-lv-set-card">
        <div class="mp-lv-set-title">🔗 Đường link độc lập gửi Giáo viên</div>
        <p class="mp-lv-set-desc">Trang riêng biệt 100% — GV chỉ thấy giao diện đăng ký báo nghỉ, không thấy đường dẫn hay bất kỳ chức năng quản trị nào (không lộ mã Cloud &amp; không lộ SĐT).</p>
        ${needsRoster ? '<div class="mp-lv-warn-box">⚠️ Chưa đồng bộ danh sách Giáo viên lên Form! Hãy bấm nút <strong>"🔄 Đồng bộ danh sách GV lên Form"</strong> bên dưới trước khi gửi link.</div>' : ''}
        <input type="text" class="mp-lv-link-inp" id="inpLvPublicLink" readonly value="${escapeQuickHtml(link)}" />
        <div class="mp-lv-set-acts-3">
          <button type="button" class="mp-lv-btn is-primary" id="btnLvCopyLink" ${link ? '' : 'disabled'}>📋 Copy link</button>
          <button type="button" class="mp-lv-btn is-teal" id="btnLvCopyZaloInvite" ${link ? '' : 'disabled'}>📤 Copy mời Zalo</button>
          <button type="button" class="mp-lv-btn" id="btnLvOpenPreview" ${link ? '' : 'disabled'}>↗ Mở thử</button>
        </div>
      </div>

      <div class="mp-lv-set-card">
        <div class="mp-lv-set-title">👥 Danh sách GV &amp; Xác thực 4 số cuối SĐT</div>
        <p class="mp-lv-set-desc">Hiện có trên Form: <strong>${rosterCount} GV</strong> (trong đó <strong>${phoneCount} GV</strong> có xác thực 4 số cuối SĐT từ Danh bạ; GV chưa có SĐT chỉ gửi đơn mới và bị ẩn lịch cũ để bảo mật).</p>
        <button type="button" class="mp-lv-btn is-primary" id="btnLvSyncRoster" style="width:100%;">🔄 Đồng bộ danh sách GV &amp; SĐT lên Form</button>
      </div>

      <div class="mp-lv-set-card">
        <div class="mp-lv-set-title">⚙️ Cấu hình hiển thị &amp; Địa chỉ Form riêng</div>
        <label class="mp-lv-switch-row">
          <input type="checkbox" id="chkLvAccepting" ${_leaveState.accepting ? 'checked' : ''} />
          <span><strong>Đang mở nhận đăng ký báo nghỉ</strong> (bỏ chọn để tạm khóa toàn bộ Form)</span>
        </label>
        <label class="mp-lv-switch-row">
          <input type="checkbox" id="chkLvNotifyTeaEmail" ${_leaveState.notifyTeacherEmail !== false ? 'checked' : ''} />
          <span><strong>Tự gửi Email xác nhận cho GV</strong> ngay sau khi GV gửi đơn báo nghỉ</span>
        </label>
        <div class="mp-lv-field">
          <label for="inpLvPublicFormUrl">Địa chỉ web Form riêng cho GV (GitHub Pages)</label>
          <input type="url" id="inpLvPublicFormUrl" class="mp-lv-input" value="${escapeQuickHtml(_leaveState.publicFormUrl || DEFAULT_PUBLIC_LEAVE_URL)}" placeholder="https://vietphamvan0705.github.io/bao-nghi/" />
        </div>
        <div class="mp-lv-field">
          <label for="inpLvSchoolName">Tên trường</label>
          <input type="text" id="inpLvSchoolName" class="mp-lv-input" value="${escapeQuickHtml(_leaveState.schoolName)}" />
        </div>
        <div class="mp-lv-field">
          <label for="inpLvNote">Thông báo hiển thị đầu trang GV</label>
          <textarea id="inpLvNote" class="mp-lv-textarea" rows="2">${escapeQuickHtml(_leaveState.note)}</textarea>
        </div>
        <button type="button" class="mp-lv-btn is-teal" id="btnLvSaveCfg" style="width:100%;">💾 Lưu cài đặt Form</button>
      </div>

      ${(() => {
        const al = _leaveState.alerts || {};
        const dDays = Array.isArray(al.digestDays) ? al.digestDays : [4, 5];
        const dayOptList = [
          { d: 4, lbl: 'Thứ Năm' },
          { d: 5, lbl: 'Thứ Sáu' },
          { d: 6, lbl: 'Thứ Bảy' }
        ];
        const quotaTxt = (_leaveState.remainingDailyQuota !== null && _leaveState.remainingDailyQuota !== undefined)
          ? `Hạn mức Gmail còn lại hôm nay: <strong>${_leaveState.remainingDailyQuota}/100</strong>`
          : 'Sử dụng quyền Gmail có sẵn trên Apps Script (miễn phí 100 thư/ngày)';
        const defEmailHint = al.defaultEmail
          ? `Để trống sẽ tự gửi về Gmail chủ dự án: ${al.defaultEmail}`
          : 'Để trống sẽ tự gửi về chính Gmail cài Google Apps Script';
        const statusBoxHtml = _leaveState.alertStatusMsg
          ? `<div id="lvAlertStatusBox" class="mp-lv-warn-box ${_leaveState.alertStatusTone === 'err' ? 'is-err' : (_leaveState.alertStatusTone === 'ok' ? 'is-ok' : '')}">${escapeQuickHtml(_leaveState.alertStatusMsg)}</div>`
          : '<div id="lvAlertStatusBox" style="display:none;"></div>';
        return `
          <div class="mp-lv-set-card is-alert-card">
            <div class="mp-lv-set-title">🔔 Cảnh báo tự động (Email / Telegram)</div>
            <p class="mp-lv-set-desc">Tự báo ngay khi có GV gửi hoặc hủy đơn (gắn cờ <strong>🔴 KHẨN — TUẦN NÀY</strong> nếu nghỉ đột xuất trong tuần đang dạy) và gửi bảng tổng hợp tuần tới theo lịch.</p>
            ${!_leaveState.alertsSupported && _leaveState.loaded ? '<div class="mp-lv-warn-box">⚠️ Bản Google Apps Script đang chạy chưa cập nhật mã cảnh báo mới. Hãy dán <code>google-apps-script/Code.gs</code> mới và bấm <strong>Triển khai → Phiên bản mới</strong> (giữ nguyên link cũ) rồi tải lại.</div>' : ''}
            ${statusBoxHtml}
            <label class="mp-lv-switch-row">
              <input type="checkbox" id="chkLvAlertEnabled" ${al.enabled !== false ? 'checked' : ''} />
              <span><strong>Bật cảnh báo tự động</strong></span>
            </label>
            <div class="mp-lv-field">
              <label for="selLvAlertMode">Chế độ báo tức thì</label>
              <select id="selLvAlertMode" class="mp-lv-select" style="width:100%;">
                <option value="all" ${al.instantMode === 'all' || !al.instantMode ? 'selected' : ''}>Báo ngay mọi đơn mới / cập nhật</option>
                <option value="urgent_only" ${al.instantMode === 'urgent_only' ? 'selected' : ''}>Chỉ báo ngay đơn KHẨN (trong tuần đang dạy)</option>
                <option value="off" ${al.instantMode === 'off' ? 'selected' : ''}>Tắt báo tức thì (chỉ nhận tổng hợp định kỳ)</option>
              </select>
            </div>
            <label class="mp-lv-switch-row">
              <input type="checkbox" id="chkLvAlertDel" ${al.notifyOnDelete !== false ? 'checked' : ''} />
              <span>Báo cả khi GV tự rút / hủy ngày nghỉ</span>
            </label>
            <div class="mp-lv-field">
              <label for="inpLvAlertEmails">Email nhận thông báo (nhiều email cách nhau dấu phẩy)</label>
              <input type="text" id="inpLvAlertEmails" class="mp-lv-input" value="${escapeQuickHtml(al.emails || '')}" placeholder="${escapeQuickHtml(defEmailHint)}" />
            </div>
            <div class="mp-lv-digest-box">
              <label class="mp-lv-switch-row">
                <input type="checkbox" id="chkLvDigestEnabled" ${al.digestEnabled !== false ? 'checked' : ''} />
                <span><strong>Gửi bảng tổng hợp tuần tới lúc</strong></span>
              </label>
              <div class="mp-lv-digest-row">
                <select id="selLvDigestHour" class="mp-lv-select" style="width:auto;min-width:96px;">
                  ${[15, 16, 17, 18, 19, 20].map((h) => `<option value="${h}" ${Number(al.digestHour || 16) === h ? 'selected' : ''}>${h}h00 – ${h + 1}h00</option>`).join('')}
                </select>
                <div class="mp-lv-day-checks">
                  ${dayOptList.map((it) => `<label class="mp-lv-day-chk"><input type="checkbox" class="chkLvDigestDay" value="${it.d}" ${dDays.includes(it.d) ? 'checked' : ''} /><span>${it.lbl}</span></label>`).join('')}
                </div>
              </div>
            </div>
            <details class="mp-lv-tg-details">
              <summary>✈️ Thêm Telegram Bot (báo chuông 1 giây)${al.hasTelegramBot ? ' — ✅ Đã cài' : ''}</summary>
              <div class="mp-lv-tg-body">
                <div class="mp-lv-field">
                  <label for="inpLvTgToken">Telegram Bot Token ${al.hasTelegramBot ? `(đã lưu: ${escapeQuickHtml(al.telegramBotTokenMasked || '••••')})` : '(lấy từ @BotFather)'}</label>
                  <input type="password" id="inpLvTgToken" class="mp-lv-input" value="" autocomplete="off" placeholder="${al.hasTelegramBot ? 'Để trống nếu giữ nguyên token đã lưu' : 'VD: 123456:ABC-DEF...'}" />
                </div>
                <div class="mp-lv-field">
                  <label for="inpLvTgChatId">Telegram Chat ID</label>
                  <input type="text" id="inpLvTgChatId" class="mp-lv-input" value="${escapeQuickHtml(al.telegramChatId || '')}" placeholder="VD: 5123456789" />
                </div>
                ${al.hasTelegramBot ? '<label class="mp-lv-switch-row"><input type="checkbox" id="chkLvTgClear" /><span>Xóa cấu hình Telegram Bot đã lưu</span></label>' : ''}
              </div>
            </details>
            <div class="mp-lv-set-acts-2">
              <button type="button" class="mp-lv-btn is-primary" id="btnLvSaveAlerts">💾 Lưu cài đặt cảnh báo</button>
              <button type="button" class="mp-lv-btn is-amber" id="btnLvSetupTrigger">⏰ Bật hẹn giờ tự động</button>
            </div>
            <div class="mp-lv-set-acts-2">
              <button type="button" class="mp-lv-btn" id="btnLvTestInstant">🧪 Gửi thử cảnh báo</button>
              <button type="button" class="mp-lv-btn is-teal" id="btnLvTestDigest">📊 Gửi tổng hợp tuần tới</button>
            </div>
            <div style="font-size:11.5px;color:#64748b;">${quotaTxt}</div>
          </div>
        `;
      })()}

      <div class="mp-lv-set-card">
        <div class="mp-lv-set-title">🛡️ Bảo mật &amp; Dọn dẹp</div>
        <div class="mp-lv-set-acts-2">
          <button type="button" class="mp-lv-btn is-warn" id="btnLvRotateKey">🔑 Đổi mã link mới</button>
          <button type="button" class="mp-lv-btn" id="btnLvPurgeOld">🧹 Dọn đơn &gt; 30 ngày</button>
        </div>
      </div>
    `;
  }

  function renderLeaveModalBody() {
    const modal = _leaveState.modalEl;
    if (!modal) return;
    const body = modal.querySelector('#mpLeaveBody');
    if (!body) return;

    const sum = getLeaveSummary();
    modal.querySelectorAll('.mp-lv-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.lvTab === _leaveState.activeTab);
    });
    const listTabBadge = modal.querySelector('#mpLvTabListBadge');
    if (listTabBadge) {
      listTabBadge.textContent = String(sum.pendingCount);
      listTabBadge.style.display = sum.pendingCount > 0 ? 'inline-flex' : 'none';
    }

    if (_leaveState.loading && !_leaveState.loaded) {
      body.innerHTML = '<div class="mp-lv-empty">⏳ Đang tải dữ liệu Báo nghỉ từ Google Drive...</div>';
      return;
    }

    if (_leaveState.notConfigured) {
      body.innerHTML = `
        <div class="mp-lv-set-card">
          <div class="mp-lv-set-title">☁️ Chưa kết nối Google Apps Script</div>
          <p class="mp-lv-set-desc">Tính năng Báo nghỉ GV sử dụng chung kết nối Google Apps Script (<code>.../exec</code>) và mã bảo vệ của mục <strong>☁️ Đồng bộ Cloud</strong> (lưu file riêng trên Drive, không ảnh hưởng dữ liệu TKB).</p>
          <button type="button" class="mp-lv-btn is-primary" id="btnLvOpenCloudCfg" style="width:100%;">⚙️ Mở cài đặt Đồng bộ Cloud</button>
        </div>
      `;
      body.querySelector('#btnLvOpenCloudCfg')?.addEventListener('click', () => {
        closeLeaveManagerModal();
        if (global.CloudSync && typeof global.CloudSync.openModal === 'function') global.CloudSync.openModal();
      });
      return;
    }

    if (_leaveState.unsupported) {
      body.innerHTML = `
        <div class="mp-lv-set-card">
          <div class="mp-lv-set-title">🔄 Cần cập nhật file Google Apps Script (1 phút)</div>
          <p class="mp-lv-set-desc">Bản Apps Script hiện tại trên Google chưa có API Báo nghỉ GV. Anh cập nhật rất nhanh theo 3 bước (<strong>giữ nguyên đường link /exec cũ</strong>):</p>
          <ol class="mp-lv-steps">
            <li>Mở <a href="https://script.google.com" target="_blank" rel="noopener">script.google.com</a> → mở dự án TKB All-in-One hiện có.</li>
            <li>Dán toàn bộ mã mới từ file <code>google-apps-script/Code.gs</code> (giữ nguyên mã <code>DEFAULT_SYNC_TOKEN</code> cũ của anh) rồi bấm <strong>Lưu (Ctrl+S)</strong>.</li>
            <li>Bấm <strong>Triển khai → Quản lý bản triển khai → biểu tượng ✏️ → Phiên bản mới → Triển khai</strong>.</li>
          </ol>
          <button type="button" class="mp-lv-btn is-primary" id="btnLvRetryAfterUpgrade" style="width:100%;">🔄 Đã cập nhật xong — Kiểm tra lại</button>
        </div>
      `;
      body.querySelector('#btnLvRetryAfterUpgrade')?.addEventListener('click', () => refreshLeaveData({ force: true }));
      return;
    }

    const errBanner = _leaveState.lastError
      ? `<div class="mp-lv-warn-box is-err">⚠️ ${escapeQuickHtml(_leaveState.lastError)}</div>`
      : '';

    if (_leaveState.activeTab === 'list') body.innerHTML = errBanner + lvRenderListTabHtml();
    else if (_leaveState.activeTab === 'matrix') body.innerHTML = errBanner + lvRenderMatrixTabHtml();
    else body.innerHTML = errBanner + lvRenderSettingsTabHtml();

    wireLeaveModalBodyEvents(body);
  }

  function wireLeaveModalBodyEvents(body) {
    body.querySelector('#btnLvGoSetupTab')?.addEventListener('click', () => {
      _leaveState.activeTab = 'settings';
      renderLeaveModalBody();
    });

    body.querySelectorAll('[data-lv-open-tkb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tea = btn.dataset.lvOpenTkb;
        if (tea) openQuickTkbModal('teacher', tea);
      });
    });

    body.querySelectorAll('[data-lv-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        _leaveState.scopeFilter = btn.dataset.lvScope || 'next';
        renderLeaveModalBody();
      });
    });

    const inpSearch = body.querySelector('#inpLvSearch');
    if (inpSearch) {
      inpSearch.addEventListener('input', () => {
        _leaveState.searchQuery = inpSearch.value || '';
        const pos = inpSearch.selectionStart;
        renderLeaveModalBody();
        const nextInp = _leaveState.modalEl && _leaveState.modalEl.querySelector('#inpLvSearch');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    const selStatus = body.querySelector('#selLvStatus');
    if (selStatus) {
      selStatus.addEventListener('change', () => {
        _leaveState.statusFilter = selStatus.value || 'all';
        renderLeaveModalBody();
      });
    }

    const btnLock = body.querySelector('#btnLvToggleWeekLock');
    if (btnLock) {
      btnLock.addEventListener('click', async () => {
        const wk = btnLock.dataset.wk;
        const nextLock = btnLock.dataset.nextLock === '1';
        btnLock.disabled = true;
        try {
          const res = await lvCallAdminApi({
            action: 'leaveAdminLockWeek',
            weekStart: wk,
            locked: nextLock,
            note: nextLock ? `Đã chốt TKB ${lvWeekLabel(wk)}.` : ''
          });
          _leaveState.lockedWeeks = res.lockedWeeks || {};
          lvSaveCache();
          if (global.showAppToast) global.showAppToast(nextLock ? '🔒 Đã khóa đăng ký cho tuần này!' : '🔓 Đã mở lại đăng ký cho tuần này!');
          renderLeaveModalBody();
        } catch (err) {
          if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi khóa tuần', 'danger');
          btnLock.disabled = false;
        }
      });
    }

    body.querySelectorAll('[data-lv-bulk-ids]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ids = String(btn.dataset.lvBulkIds || '').split(',').map((s) => s.trim()).filter(Boolean);
        if (!ids.length) return;
        const teaLbl = btn.dataset.lvBulkTea || '';
        btn.disabled = true;
        const oldTxt = btn.textContent;
        btn.textContent = `⏳ Đang cập nhật ${ids.length} ngày...`;
        let doneCnt = 0;
        try {
          for (let i = 0; i < ids.length; i++) {
            const id = ids[i];
            const res = await lvCallAdminApi({ action: 'leaveAdminUpdateEntry', entryId: id, status: 'applied' });
            const target = _leaveState.entries.find((e) => e.id === id);
            if (target && res.entry) Object.assign(target, res.entry);
            else if (target) target.status = 'applied';
            doneCnt++;
          }
          lvSaveCache();
          updateLeaveBadges();
          renderLeaveModalBody();
          if (global.showAppToast) global.showAppToast(`✅ Đã đánh dấu xếp TKB cả ${ids.length} ngày cho ${teaLbl}!`);
        } catch (err) {
          if (doneCnt > 0) {
            lvSaveCache();
            updateLeaveBadges();
            renderLeaveModalBody();
          } else {
            btn.disabled = false;
            btn.textContent = oldTxt;
          }
          const detail = doneCnt > 0
            ? `Đã lưu ${doneCnt}/${ids.length} ngày trước khi gặp lỗi: ${err.message || String(err)}`
            : (err.message || String(err));
          if (global.showAppAlert) global.showAppAlert(detail, 'Lỗi cập nhật nhóm', 'danger');
        }
      });
    });

    body.querySelectorAll('[data-lv-st-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.lvStId;
        const st = btn.dataset.lvSt;
        btn.disabled = true;
        try {
          const res = await lvCallAdminApi({ action: 'leaveAdminUpdateEntry', entryId: id, status: st });
          const target = _leaveState.entries.find((e) => e.id === id);
          if (target && res.entry) Object.assign(target, res.entry);
          lvSaveCache();
          updateLeaveBadges();
          renderLeaveModalBody();
        } catch (err) {
          if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi cập nhật', 'danger');
          btn.disabled = false;
        }
      });
    });

    body.querySelectorAll('[data-lv-del-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.lvDelId;
        const ent = _leaveState.entries.find((e) => e.id === id);
        if (!ent) return;
        const ok = typeof global.showAppConfirm === 'function'
          ? await global.showAppConfirm({
              title: 'Xóa phiếu báo nghỉ',
              message: `Xóa phiếu báo nghỉ của ${ent.teacherDisplay || ent.teacherName} (${lvFmtDayFull(ent.date)})?`,
              confirmText: 'Xóa phiếu',
              tone: 'danger'
            })
          : true;
        if (!ok) return;
        btn.disabled = true;
        try {
          await lvCallAdminApi({ action: 'leaveAdminDeleteEntry', entryId: id });
          _leaveState.entries = _leaveState.entries.filter((e) => e.id !== id);
          lvSaveCache();
          updateLeaveBadges();
          renderLeaveModalBody();
          if (global.showAppToast) global.showAppToast('🗑️ Đã xóa phiếu báo nghỉ.');
        } catch (err) {
          if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi xóa phiếu', 'danger');
          btn.disabled = false;
        }
      });
    });

    const wkMon = _leaveState.matrixWeekMon || lvAddDays(lvMondayIso(lvTodayIso()), 7);
    body.querySelector('#btnLvMxPrev')?.addEventListener('click', () => {
      _leaveState.matrixWeekMon = lvAddDays(wkMon, -7);
      renderLeaveModalBody();
    });
    body.querySelector('#btnLvMxNext')?.addEventListener('click', () => {
      _leaveState.matrixWeekMon = lvAddDays(wkMon, 7);
      renderLeaveModalBody();
    });
    body.querySelector('#btnLvCopyZalo')?.addEventListener('click', () => {
      lvCopyText(lvBuildZaloReportText(wkMon), '✅ Đã copy báo cáo Zalo cho tuần đang xem!');
    });
    body.querySelector('#btnLvExportXlsx')?.addEventListener('click', () => lvExportExcel(wkMon));
    body.querySelector('#btnLvToggleFetXml')?.addEventListener('click', () => {
      _leaveState.fetShowXml = !_leaveState.fetShowXml;
      renderLeaveModalBody();
    });
    body.querySelector('#chkLvFetPrefer')?.addEventListener('change', (e) => {
      _leaveState.fetIncludePrefer = !!e.target.checked;
      renderLeaveModalBody();
    });
    body.querySelector('#btnLvCopyFetXml')?.addEventListener('click', () => {
      const xml = lvBuildFetXml(wkMon, _leaveState.fetIncludePrefer);
      lvCopyText(xml, '✅ Đã copy đoạn XML ràng buộc nghỉ cho FET!');
    });
    body.querySelector('#btnLvDownFetXml')?.addEventListener('click', async () => {
      const xml = lvBuildFetXml(wkMon, _leaveState.fetIncludePrefer);
      const sat = lvAddDays(wkMon, 5);
      const fname = sanitizeMobileFilename(`Rang buoc nghi FET Tuan ${lvFmtDdMm(wkMon).replace('/', '-')} den ${lvFmtDdMm(sat).replace('/', '-')}.xml`);
      const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
      await saveOrShareBlob(blob, fname, { mime: 'application/xml', title: 'XML ràng buộc nghỉ FET' });
      if (global.showAppToast) global.showAppToast(`✅ Đã xuất file ${fname}`);
    });

    body.querySelector('#btnLvCopyLink')?.addEventListener('click', () => {
      const link = lvBuildPublicLink();
      if (link) lvCopyText(link, '✅ Đã copy đường link Báo nghỉ GV!');
    });
    body.querySelector('#btnLvCopyZaloInvite')?.addEventListener('click', () => {
      const link = lvBuildPublicLink();
      if (!link) return;
      const msg =
        `📢 THÔNG BÁO ĐĂNG KÝ BÁO NGHỈ DỰ KIẾN\n` +
        `Kính gửi Quý Thầy/Cô ${_leaveState.schoolName},\n` +
        `Thầy/Cô có kế hoạch công tác hoặc xin nghỉ trong tuần tới / các ngày sắp tới vui lòng đăng ký tại đường link cố định dưới đây để nhà trường chủ động xếp TKB (tránh phải dạy thay):\n` +
        `👉 ${link}\n` +
        `(Mở trực tiếp trên Zalo, chọn tên + nhập 4 số cuối SĐT để xác nhận, chọn ngày/buổi nghỉ và bấm Gửi.)`;
      lvCopyText(msg, '✅ Đã copy tin nhắn mời kèm link — dán thẳng vào nhóm Zalo!');
    });
    body.querySelector('#btnLvOpenPreview')?.addEventListener('click', () => {
      const link = lvBuildPublicLink();
      if (link) global.open(link, '_blank', 'noopener');
    });
    body.querySelector('#btnLvSyncRoster')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const roster = lvBuildRosterPayload();
      if (!roster.length) {
        if (global.showAppAlert) global.showAppAlert('Chưa có danh sách Giáo viên trên máy. Hãy nạp TKB hoặc Danh bạ trước.', 'Đồng bộ danh sách GV', 'warning');
        return;
      }
      btn.disabled = true;
      btn.textContent = '⏳ Đang đồng bộ lên Google Drive...';
      try {
        const res = await lvCallAdminApi({ action: 'leaveAdminConfig', teachers: roster });
        _leaveState.teacherCount = Number(res.teacherCount) || roster.length;
        _leaveState.teachersWithPhoneCount = Number(res.teachersWithPhoneCount) || 0;
        if (res.formKey) _leaveState.formKey = res.formKey;
        lvSaveCache();
        if (global.showAppToast) global.showAppToast(`✅ Đã đồng bộ ${_leaveState.teacherCount} GV (${_leaveState.teachersWithPhoneCount} GV có 4 số cuối SĐT) lên Form!`);
        renderLeaveModalBody();
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi đồng bộ danh sách GV', 'danger');
        btn.disabled = false;
        btn.textContent = '🔄 Đồng bộ danh sách GV & SĐT lên Form';
      }
    });
    body.querySelector('#btnLvSaveCfg')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const accepting = !!body.querySelector('#chkLvAccepting')?.checked;
      const notifyTeacherEmail = !!body.querySelector('#chkLvNotifyTeaEmail')?.checked;
      const publicFormUrl = (body.querySelector('#inpLvPublicFormUrl')?.value || '').trim() || DEFAULT_PUBLIC_LEAVE_URL;
      const schoolName = (body.querySelector('#inpLvSchoolName')?.value || '').trim() || 'Trường THPT Sáng Sơn';
      const note = (body.querySelector('#inpLvNote')?.value || '').trim();
      btn.disabled = true;
      try {
        const res = await lvCallAdminApi({ action: 'leaveAdminConfig', accepting, notifyTeacherEmail, publicFormUrl, schoolName, note });
        _leaveState.accepting = res.accepting !== false;
        _leaveState.notifyTeacherEmail = res.notifyTeacherEmail !== false;
        _leaveState.publicFormUrl = res.publicFormUrl || publicFormUrl;
        _leaveState.schoolName = res.schoolName || schoolName;
        _leaveState.note = res.note || '';
        lvSaveCache();
        if (global.showAppToast) global.showAppToast('✅ Đã lưu cài đặt biểu mẫu báo nghỉ!');
        renderLeaveModalBody();
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi lưu cài đặt', 'danger');
        btn.disabled = false;
      }
    });

    const setAlertStatusInPlace = (msg, tone) => {
      _leaveState.alertStatusMsg = msg || '';
      _leaveState.alertStatusTone = tone || '';
      const box = body.querySelector('#lvAlertStatusBox');
      if (box) {
        if (!msg) {
          box.style.display = 'none';
          box.textContent = '';
        } else {
          box.style.display = 'block';
          box.className = 'mp-lv-warn-box' + (tone === 'err' ? ' is-err' : (tone === 'ok' ? ' is-ok' : ''));
          box.textContent = msg;
        }
      }
    };

    body.querySelector('#btnLvSaveAlerts')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const digestDays = Array.from(body.querySelectorAll('.chkLvDigestDay:checked')).map((el) => Number(el.value)).filter((n) => n >= 1 && n <= 6);
      const alertsPayload = {
        enabled: !!body.querySelector('#chkLvAlertEnabled')?.checked,
        instantMode: body.querySelector('#selLvAlertMode')?.value || 'all',
        notifyOnDelete: !!body.querySelector('#chkLvAlertDel')?.checked,
        emails: (body.querySelector('#inpLvAlertEmails')?.value || '').trim(),
        digestEnabled: !!body.querySelector('#chkLvDigestEnabled')?.checked,
        digestHour: Number(body.querySelector('#selLvDigestHour')?.value || 16),
        digestDays: digestDays.length ? digestDays : [4, 5],
        telegramBotToken: (body.querySelector('#inpLvTgToken')?.value || '').trim(),
        telegramChatId: (body.querySelector('#inpLvTgChatId')?.value || '').trim(),
        clearTelegramBot: !!body.querySelector('#chkLvTgClear')?.checked
      };
      btn.disabled = true;
      btn.textContent = '⏳ Đang lưu...';
      try {
        const res = await lvCallAdminApi({ action: 'leaveAdminConfig', alerts: alertsPayload });
        _leaveState.alertsSupported = res.alertsSupported === true || !!(res.alerts && typeof res.alerts === 'object');
        if (res.alerts && typeof res.alerts === 'object') {
          _leaveState.alerts = Object.assign({}, _leaveState.alerts, res.alerts);
        }
        if (res.remainingDailyQuota !== undefined && res.remainingDailyQuota !== null) {
          _leaveState.remainingDailyQuota = Number(res.remainingDailyQuota);
        }
        _leaveState.alertStatusMsg = _leaveState.alertsSupported
          ? '✅ Đã lưu cài đặt cảnh báo tự động thành công!'
          : '⚠️ Đã gửi lưu nhưng bản Apps Script trên Google chưa hỗ trợ mục Cảnh báo — hãy cập nhật Code.gs và Triển khai bản mới.';
        _leaveState.alertStatusTone = _leaveState.alertsSupported ? 'ok' : '';
        lvSaveCache();
        if (global.showAppToast && _leaveState.alertsSupported) global.showAppToast('✅ Đã lưu cài đặt cảnh báo báo nghỉ!');
        renderLeaveModalBody();
      } catch (err) {
        setAlertStatusInPlace('❌ Lỗi lưu cảnh báo: ' + (err.message || String(err)), 'err');
        btn.disabled = false;
        btn.textContent = '💾 Lưu cài đặt cảnh báo';
      }
    });

    body.querySelector('#btnLvSetupTrigger')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '⏳ Đang bật...';
      try {
        const res = await lvCallAdminApi({ action: 'leaveAdminSetupTrigger' });
        setAlertStatusInPlace('✅ ' + (res.message || 'Đã bật lịch gửi tổng hợp tự động!'), 'ok');
        if (global.showAppToast) global.showAppToast('✅ Đã bật hẹn giờ tổng hợp tuần tới!');
      } catch (err) {
        setAlertStatusInPlace('⚠️ ' + (err.message || String(err)), 'err');
      } finally {
        btn.disabled = false;
        btn.textContent = '⏰ Bật hẹn giờ tự động';
      }
    });

    const runTestAlert = async (btn, kind, idleLabel) => {
      btn.disabled = true;
      btn.textContent = '⏳ Đang gửi...';
      try {
        const res = await lvCallAdminApi({ action: 'leaveAdminTestAlert', kind });
        if (res.remainingDailyQuota !== undefined && res.remainingDailyQuota !== null) {
          _leaveState.remainingDailyQuota = Number(res.remainingDailyQuota);
          lvSaveCache();
        }
        const chParts = [];
        if (res.channels && res.channels.email && res.channels.email.ok) chParts.push(`Email (${res.channels.email.to})`);
        if (res.channels && res.channels.telegram && res.channels.telegram.ok) chParts.push('Telegram');
        const extra = kind === 'digest' && res.weekRange
          ? ` — Tuần ${res.weekRange} (${res.teacherCount || 0} GV / ${res.entryCount || 0} lượt)`
          : '';
        const okMsg = `✅ Đã gửi thành công qua ${chParts.join(' + ') || 'kênh đã cài'}${extra}!`;
        setAlertStatusInPlace(okMsg, 'ok');
        if (global.showAppToast) global.showAppToast(okMsg);
      } catch (err) {
        setAlertStatusInPlace('❌ ' + (err.message || String(err)), 'err');
      } finally {
        btn.disabled = false;
        btn.textContent = idleLabel;
      }
    };

    body.querySelector('#btnLvTestInstant')?.addEventListener('click', (e) => {
      runTestAlert(e.currentTarget, 'instant', '🧪 Gửi thử cảnh báo');
    });
    body.querySelector('#btnLvTestDigest')?.addEventListener('click', (e) => {
      runTestAlert(e.currentTarget, 'digest', '📊 Gửi tổng hợp tuần tới');
    });
    body.querySelector('#btnLvRotateKey')?.addEventListener('click', async () => {
      const ok = typeof global.showAppConfirm === 'function'
        ? await global.showAppConfirm({
            title: 'Đổi mã link báo nghỉ',
            message: 'Đổi mã link mới sẽ làm vô hiệu hóa đường link cũ đã gửi cho GV trước đây. Tiếp tục?',
            confirmText: 'Đổi mã mới',
            tone: 'warning'
          })
        : true;
      if (!ok) return;
      try {
        const res = await lvCallAdminApi({ action: 'leaveAdminConfig', regenerateKey: true });
        if (res.formKey) _leaveState.formKey = res.formKey;
        lvSaveCache();
        if (global.showAppToast) global.showAppToast('🔑 Đã tạo mã link mới — nhớ gửi lại link mới cho GV!');
        renderLeaveModalBody();
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi đổi mã link', 'danger');
      }
    });
    body.querySelector('#btnLvPurgeOld')?.addEventListener('click', async () => {
      const ok = typeof global.showAppConfirm === 'function'
        ? await global.showAppConfirm({
            title: 'Dọn đơn báo nghỉ cũ',
            message: 'Xóa các đơn báo nghỉ đã cũ hơn 30 ngày để giữ file Drive gọn nhẹ?',
            confirmText: 'Dọn ngay'
          })
        : true;
      if (!ok) return;
      try {
        const res = await lvCallAdminApi({ action: 'leaveAdminPurgeOld', keepDays: 30 });
        if (global.showAppToast) global.showAppToast(`🧹 Đã dọn ${res.removed || 0} đơn cũ.`);
        await refreshLeaveData({ force: true });
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi dọn dữ liệu', 'danger');
      }
    });
  }

  function closeLeaveManagerModal() {
    if (_leaveState.modalEl) {
      _leaveState.modalEl.remove();
      _leaveState.modalEl = null;
    }
  }

  function openLeaveManagerModal(initialTab, initialScope) {
    if (initialTab) _leaveState.activeTab = initialTab;
    if (initialScope) _leaveState.scopeFilter = initialScope;
    closeLeaveManagerModal();
    lvLoadCache();

    const backdrop = document.createElement('div');
    backdrop.id = 'mpLeaveManagerModal';
    backdrop.className = 'mp-leave-backdrop';
    backdrop.innerHTML = `
      <div class="mp-leave-panel" role="dialog" aria-modal="true" aria-label="Quản lý Báo nghỉ Giáo viên">
        <div class="mp-leave-head">
          <div class="mp-leave-head-title">
            <strong class="mp-lv-title-full">📝 Báo nghỉ GV (Tuần tới &amp; Sắp tới)</strong>
            <strong class="mp-lv-title-short">📝 Báo nghỉ GV</strong>
            <span class="mp-lv-head-sub">Tổng hợp đơn từ link gửi GV • Ma trận tuần • Xuất Excel &amp; FET</span>
          </div>
          <div class="mp-leave-head-acts">
            <button type="button" class="mp-leave-icon-btn" id="btnMpLvRefresh" title="Tải mới từ Google Drive">🔄</button>
            <button type="button" class="mp-leave-icon-btn" id="btnMpLvClose" aria-label="Đóng">✕</button>
          </div>
        </div>
        <div class="mp-lv-tabs">
          <button type="button" class="mp-lv-tab active" data-lv-tab="list"><span>📋 Danh sách</span><span class="mp-lv-tab-badge" id="mpLvTabListBadge" style="display:none;">0</span></button>
          <button type="button" class="mp-lv-tab" data-lv-tab="matrix"><span class="mp-lv-lbl-full">🗓️ Ma trận &amp; Xuất</span><span class="mp-lv-lbl-short">🗓️ Ma trận</span></button>
          <button type="button" class="mp-lv-tab" data-lv-tab="settings"><span class="mp-lv-lbl-full">🔗 Link &amp; Cài đặt</span><span class="mp-lv-lbl-short">🔗 Cài đặt</span></button>
        </div>
        <div class="mp-leave-body" id="mpLeaveBody"></div>
      </div>
    `;
    document.body.appendChild(backdrop);
    _leaveState.modalEl = backdrop;

    backdrop.querySelector('#btnMpLvClose')?.addEventListener('click', closeLeaveManagerModal);
    backdrop.querySelector('#btnMpLvRefresh')?.addEventListener('click', () => refreshLeaveData({ force: true }));
    backdrop.querySelectorAll('.mp-lv-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        _leaveState.activeTab = btn.dataset.lvTab || 'list';
        renderLeaveModalBody();
      });
    });

    renderLeaveModalBody();
    refreshLeaveData({ force: true });
  }

  function injectWebLeaveTopbarButton() {
    const topCenter = document.querySelector('.topbar-center');
    if (!topCenter || document.getElementById('btnWebLeaveManagerTop')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnWebLeaveManagerTop';
    btn.className = 'btn btn-sm btn-soft mp-web-leave-top-btn';
    btn.title = 'Quản lý Báo nghỉ GV tuần tới & các ngày sắp tới';
    btn.innerHTML = '<span>📝 Báo nghỉ GV</span><span id="webLeaveTopBadge" class="mp-web-leave-badge" style="display:none;">0</span>';
    btn.addEventListener('click', () => openLeaveManagerModal());
    topCenter.appendChild(btn);
  }

  global.LeavePlanner = {
    openModal: openLeaveManagerModal,
    closeModal: closeLeaveManagerModal,
    refresh: (opts) => refreshLeaveData(opts || { force: true }),
    getSummary: getLeaveSummary,
    getEntriesForDate: lvGetEntriesForDate,
    describeScope: lvDescribeScope,
    buildPublicLink: lvBuildPublicLink,
    buildFetXml: lvBuildFetXml,
    buildRosterPayload: lvBuildRosterPayload
  };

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
    injectWebLeaveTopbarButton();
    lvLoadCache();
    setTimeout(() => {
      updateLeaveBadges();
      const cfg = lvLoadCloudCfg();
      if (cfg.url && cfg.token.length >= 6) refreshLeaveData({ silent: true });
    }, 2800);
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
    syncFutureTkbTabRibbons();
    [350, 1100, 1900].forEach((ms) => setTimeout(syncFutureTkbTabRibbons, ms));
    const selSess = document.getElementById('selActiveSession');
    if (selSess && !selSess.dataset.mpFtrWired) {
      selSess.dataset.mpFtrWired = '1';
      selSess.addEventListener('change', () => {
        setTimeout(syncFutureTkbTabRibbons, 180);
        setTimeout(syncFutureTkbTabRibbons, 650);
      });
    }
    document.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('.main-nav-tab, .mbn-item')) {
        setTimeout(syncFutureTkbTabRibbons, 120);
      }
    }, true);
    // Khi quay lại app trên điện thoại sau thời gian khóa máy: tự làm mới đồng hồ Trực ban thực & khung Hôm nay trên ảnh TKB
    global.addEventListener('tkb:app-resume', () => {
      try { syncFutureTkbTabRibbons(); } catch (_) {}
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
      try {
        const cfg = lvLoadCloudCfg();
        if (cfg.url && cfg.token.length >= 6) refreshLeaveData({ silent: true });
      } catch (_) {}
    });

    // Ngăn xếp lịch sử mục vừa xem + cử chỉ vuốt trái → phải (chuẩn iOS Back) trên điện thoại
    (function setupMobileSwipeBack() {
      const navHistory = [];
      let lastKey = 'today';
      let isPopping = false;

      function currentTabKey() {
        if (document.body.classList.contains('mp-exam-tab-active')) return 'exam';
        const act = document.querySelector('.main-nav-tab.active');
        const k = act ? act.dataset.mainTab : 'data';
        return k === 'data' ? 'today' : k;
      }

      document.addEventListener('click', (e) => {
        if (isPopping) return;
        const btn = e.target && e.target.closest ? e.target.closest('.mbn-item, .main-nav-tab') : null;
        if (!btn) return;
        setTimeout(() => {
          const next = currentTabKey();
          if (next && next !== lastKey) {
            navHistory.push(lastKey);
            if (navHistory.length > 20) navHistory.shift();
            lastKey = next;
          }
        }, 60);
      }, true);

      function isHorizScrollable(el) {
        let cur = el;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          const tag = cur.tagName;
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'CANVAS') return true;
          const cs = window.getComputedStyle(cur);
          if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 4) return true;
          cur = cur.parentElement;
        }
        return false;
      }

      function performMobileBack() {
        // 1. Đóng các popup / sheet đang mở theo thứ tự trên xuống
        const closePairs = [
          ['#mpQuickTkbBackdrop.open', '#btnCloseQuickTkb'],
          ['#mobileMoreSheet.open', '#btnCloseMobileMore'],
          ['#mpLeaveBackdrop.open', '#btnCloseWebLeaveModal'],
          ['#cloudSyncBackdrop.open', '#btnCloseCloudSync'],
          ['.mp-select-backdrop.open', '.mp-select-close'],
          ['.modal-backdrop.open', '.modal-close, [data-close-modal]']
        ];
        for (const [sel, closeSel] of closePairs) {
          const el = document.querySelector(sel);
          if (el) {
            const cb = el.querySelector(closeSel);
            if (cb) cb.click();
            else el.classList.remove('open');
            return;
          }
        }
        // Chỉ dùng vuốt phải để đóng popup/modal đang mở — không tự nhảy sang tab khác
        return;
      }

      let sx = 0, sy = 0, st = 0, active = false;
      document.addEventListener('touchstart', (e) => {
        if (window.innerWidth > 900 || !e.touches || e.touches.length !== 1) { active = false; return; }
        const t = e.touches[0];
        if (t.clientX < 16 || isHorizScrollable(e.target)) { active = false; return; }
        sx = t.clientX; sy = t.clientY; st = Date.now(); active = true;
      }, { passive: true });
      document.addEventListener('touchend', (e) => {
        if (!active || !e.changedTouches || !e.changedTouches.length) return;
        active = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - sx;
        const dy = Math.abs(t.clientY - sy);
        const dt = Date.now() - st;
        if (dx < 75 || dy > 55 || dx < dy * 1.6 || dt > 650) return;
        performMobileBack();
      }, { passive: true });
    })();

    // (Đã bỏ kéo xuống làm mới theo yêu cầu người dùng — dùng nút Làm mới trong menu "...")

    // iOS 27 Ambient Sky Phase theo khung giờ (Sáng / Chiều / Tối)
    (function wireAmbientSkyPhase() {
      const syncSky = () => {
        const h = new Date().getHours();
        const phase = (h >= 5 && h < 13) ? 'morning' : ((h >= 13 && h < 18) ? 'afternoon' : 'evening');
        document.documentElement.setAttribute('data-sky-phase', phase);
      };
      syncSky();
      setInterval(syncSky, 5 * 60 * 1000);
    })();

    // iOS 27 Auto-Minimize Liquid Dock (tối ưu 60fps: rAF throttle & chỉ toggle trực tiếp trên #mobileBottomNav, không làm repaint cả body)
    (function wireAutoMinimizeDock() {
      if (global.innerWidth > 900) return;
      let lastY = 0;
      let lastTgt = null;
      let isMin = false;
      let dockRaf = 0;
      let pendingEvtTgt = null;
      const setDockMin = (flag) => {
        if (flag === isMin) return;
        isMin = flag;
        const navEl = document.getElementById('mobileBottomNav');
        if (navEl) navEl.classList.toggle('is-dock-min', flag);
      };
      const getY = (tgt) => {
        if (tgt && tgt !== document && tgt !== global && typeof tgt.scrollTop === 'number') return tgt.scrollTop;
        return global.scrollY || document.documentElement.scrollTop || 0;
      };
      const processScroll = () => {
        dockRaf = 0;
        if (global.innerWidth > 900) {
          setDockMin(false);
          return;
        }
        const tgt = pendingEvtTgt || document;
        if (tgt && tgt !== document && tgt !== global) {
          if (tgt.closest && tgt.closest('.mp-backdrop, .mobile-more-backdrop, .mp-bulletin-backdrop, .thc-personal-modal')) return;
        }
        const curY = getY(tgt);
        if (tgt !== lastTgt) {
          lastTgt = tgt;
          lastY = curY;
          return;
        }
        const dy = curY - lastY;
        if (curY < 36) {
          setDockMin(false);
        } else if (dy > 14 && curY > 70) {
          setDockMin(true);
        } else if (dy < -10) {
          setDockMin(false);
        }
        lastY = curY;
      };
      const onScroll = (e) => {
        pendingEvtTgt = e && e.target ? e.target : document;
        if (!dockRaf) dockRaf = requestAnimationFrame(processScroll);
      };
      global.addEventListener('scroll', onScroll, { passive: true, capture: true });
      let lastSubY = 0;
      global.addEventListener('message', (ev) => {
        if (!ev || !ev.data || ev.data.type !== 'TKB_SUB_SCROLL') return;
        if (global.innerWidth > 900) { setDockMin(false); return; }
        const curY = Number(ev.data.y) || 0;
        const dy = curY - lastSubY;
        if (curY < 36) setDockMin(false);
        else if (dy > 14 && curY > 70) setDockMin(true);
        else if (dy < -10) setDockMin(false);
        lastSubY = curY;
      });
      document.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('.mobile-bottom-nav')) {
          setDockMin(false);
        }
      }, true);
    })();

    // iOS 27 Swipe-to-Dismiss cho Bottom Sheet & Popup (vuốt xuống từ đỉnh/tiêu đề để đóng mượt)
    (function wireSheetSwipeToDismiss() {
      let drag = null;
      const findSheet = (el) => {
        if (!el || !el.closest) return null;
        return el.closest('.mp-sheet, .mobile-more-sheet, #thcBaoGiangBackdrop > div, #thcQuickFreeBackdrop > div, .thc-pm-card');
      };
      const closeSheet = (sheetEl) => {
        const closeBtn = sheetEl.querySelector('.mp-close, .thc-pm-close, #btnBgCloseX, #btnCloseQuickFree, #btnCloseMoreSheet, [data-close-modal]');
        if (closeBtn) { closeBtn.click(); return; }
        const bd = sheetEl.closest('.mp-backdrop, .mobile-more-backdrop, .mp-bulletin-backdrop, .thc-personal-modal');
        if (bd) {
          if (bd.classList.contains('open')) bd.classList.remove('open');
          else bd.remove();
        }
      };
      document.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        const sh = findSheet(e.target);
        if (!sh) return;
        const rect = sh.getBoundingClientRect();
        const t = e.touches[0];
        const inTopZone = (t.clientY - rect.top) <= 68;
        const scrollBox = sh.querySelector('.mp-list, .thc-pm-body, [style*="overflow-y"]');
        const atTop = !scrollBox || scrollBox.scrollTop <= 2;
        if (!inTopZone && !atTop) return;
        drag = { sh, startY: t.clientY, startX: t.clientX, dy: 0, active: false };
      }, { passive: true });
      document.addEventListener('touchmove', (e) => {
        if (!drag || !e.touches || e.touches.length !== 1) return;
        const t = e.touches[0];
        const dy = t.clientY - drag.startY;
        const dx = Math.abs(t.clientX - drag.startX);
        if (!drag.active) {
          if (dy < 10) return;
          if (dx > dy * 0.9) { drag = null; return; }
          drag.active = true;
          drag.sh.style.transition = 'none';
        }
        if (dy > 0) {
          drag.dy = dy;
          drag.sh.style.transform = `translateY(${Math.min(dy, 260)}px)`;
        }
      }, { passive: true });
      const finishDrag = () => {
        if (!drag) return;
        const { sh, dy, active } = drag;
        drag = null;
        if (!active) return;
        sh.style.transition = 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)';
        if (dy > 82) {
          sh.style.transform = 'translateY(110%)';
          setTimeout(() => {
            sh.style.transition = '';
            sh.style.transform = '';
            closeSheet(sh);
          }, 170);
        } else {
          sh.style.transform = 'translateY(0)';
          setTimeout(() => {
            sh.style.transition = '';
            sh.style.transform = '';
          }, 210);
        }
      };
      document.addEventListener('touchend', finishDrag, { passive: true });
      document.addEventListener('touchcancel', finishDrag, { passive: true });
    })();

    // Khôi phục đúng tab đang xem sau khi kéo xuống làm mới / bấm F5 trên điện thoại
    // Chờ đến khi app nạp xong phiên TKB trong máy mới chuyển tab (tránh bật nhầm popup "Mở / Nạp nhanh TKB")
    (function restoreTabAfterReload() {
      if (global.innerWidth > 900) return;
      let savedTab = '';
      try {
        savedTab = sessionStorage.getItem(RESTORE_TAB_KEY) || '';
        if (savedTab) sessionStorage.removeItem(RESTORE_TAB_KEY);
      } catch (_) {}
      if (!savedTab || savedTab === 'data' || savedTab === 'today') return;
      const isTkbLoaded = () => {
        const fText = document.getElementById('fileStatusText')?.textContent || '';
        return !!(fText && /Lớp|GV/i.test(fText) && !/chưa nạp/i.test(fText));
      };
      const applyRestore = () => {
        if (savedTab === 'exam') {
          if (global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
            global.ProcMobileView.open('schedule');
          }
        } else {
          switchMainTab(savedTab);
        }
      };
      let tries = 0;
      const waitTimer = setInterval(() => {
        tries++;
        if (isTkbLoaded()) {
          clearInterval(waitTimer);
          setTimeout(applyRestore, 60);
        } else if (tries >= 50) {
          clearInterval(waitTimer);
        }
      }, 90);
    })();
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
    openQuickTkbModal,
    openLeaveManager: openLeaveManagerModal,
    saveOrShareBlob
  };
})(window);
