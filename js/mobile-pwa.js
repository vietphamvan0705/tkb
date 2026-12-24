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
      try {
        if (newCacheName) localStorage.setItem(SEEN_SW_KEY, newCacheName);
      } catch (_) {}
      try {
        if ('caches' in global) {
          const keys = await caches.keys();
          await Promise.all(keys.filter((k) => k.startsWith('tkb-allinone-pwa-')).map((k) => caches.delete(k)));
        }
      } catch (_) {}
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) await reg.update();
        }
      } catch (_) {}
      global.location.reload();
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
    const btn = document.querySelector(`.main-nav-tab[data-main-tab="${tabKey}"]`);
    if (btn) {
      btn.click();
      global.scrollTo({ top: 0, behavior: 'smooth' });
    }
    syncBottomNavActive(tabKey);
    closeMoreSheet();
  }

  function syncBottomNavActive(forceTab) {
    const nav = document.getElementById('mobileBottomNav');
    if (!nav) return;
    const activeTab = forceTab || document.querySelector('.main-nav-tab.active')?.dataset?.mainTab || 'data';
    document.body.classList.toggle('mobile-tab-export-active', activeTab === 'export');
    const primaryKeys = new Set(['export', 'free', 'audit', 'substitute']);
    nav.querySelectorAll('.mbn-item[data-mbn-tab]').forEach((el) => {
      const k = el.dataset.mbnTab;
      if (k === 'more') {
        el.classList.toggle('active', !primaryKeys.has(activeTab));
      } else {
        el.classList.toggle('active', k === activeTab);
      }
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
      <button type="button" class="mbn-item" data-mbn-tab="export"><span class="mbn-ico">🖼️</span><span>TKB</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="free"><span class="mbn-ico">🔍</span><span>Dự giờ</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="audit"><span class="mbn-ico">📋</span><span>Trực ban</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="substitute"><span class="mbn-ico">🔄</span><span>Dạy thay</span></button>
      <button type="button" class="mbn-item" data-mbn-tab="more"><span class="mbn-ico">☰</span><span>Thêm</span></button>
    `;
    document.body.appendChild(nav);

    const sheet = document.createElement('div');
    sheet.id = 'mobileMoreSheet';
    sheet.className = 'mobile-more-backdrop';
    sheet.innerHTML = `
      <div class="mobile-more-panel" role="dialog" aria-modal="true" aria-label="Menu bổ sung">
        <div class="mobile-more-head">
          <strong>Chức năng &amp; Tiện ích</strong>
          <button type="button" id="btnCloseMobileMore" aria-label="Đóng">✕</button>
        </div>
        <div class="mobile-more-grid">
          <button type="button" class="mm-item" data-mm-action="sync"><span>☁️</span>Đồng bộ Cloud</button>
          <button type="button" class="mm-item" data-mm-action="search"><span>🔎</span>Tra cứu GV/Lớp</button>
          <button type="button" class="mm-item" data-mm-action="notes"><span>📌</span>Ghi chú tuần</button>
          <button type="button" class="mm-item" data-mm-tab="data"><span>📥</span>Nạp &amp; Phiên TKB</button>
          <button type="button" class="mm-item" data-mm-tab="proctoring"><span>📝</span>Phân công Coi thi</button>
          <button type="button" class="mm-item" data-mm-tab="email"><span>📧</span>Gửi Email</button>
          <button type="button" class="mm-item" data-mm-tab="directory"><span>📒</span>Danh bạ &amp; Cài đặt</button>
          <button type="button" class="mm-item mm-install" id="btnPwaInstallItem" data-mm-action="install" style="display:none;"><span>📲</span>Cài ra màn hình chính</button>
        </div>
      </div>
    `;
    document.body.appendChild(sheet);

    nav.querySelectorAll('.mbn-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.mbnTab;
        if (key === 'more') openMoreSheet();
        else switchMainTab(key);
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

  async function shareCurrentCanvasPng() {
    const canvas = document.getElementById('previewCanvas');
    if (!canvas || !canvas.width || !canvas.height) {
      alert('Chưa có ảnh Thời khóa biểu để chia sẻ. Hãy nạp phiên TKB hoặc chọn Lớp/GV trước.');
      return;
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      alert('Không tạo được tệp ảnh PNG.');
      return;
    }
    const label = (document.querySelector('#itemSelect option:checked')?.textContent || 'Thoi-Khoa-Bieu').trim();
    const safeName = label.replace(/[\\/:*?"<>|]+/g, '-').replace(/_+/g, '-') + '.png';
    const file = new File([blob], safeName, { type: 'image/png' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'Thời khóa biểu - ' + label
        });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    // Fallback tải ảnh về máy
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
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
    }
  }

  function cleanMobileLabels() {
    const searchBtn = document.getElementById('btnGlobalQuickSearch');
    if (searchBtn) {
      if (!searchBtn.dataset.desktopLabel) {
        searchBtn.dataset.desktopLabel = searchBtn.innerHTML;
      }
      if (global.innerWidth <= 900) {
        searchBtn.textContent = '🔎 Tra cứu';
      } else {
        searchBtn.innerHTML = searchBtn.dataset.desktopLabel;
      }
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

  function init() {
    registerServiceWorker();
    captureInstallPrompt();
    updateMobileClass();
    cleanMobileLabels();
    global.addEventListener('resize', () => {
      updateMobileClass();
      cleanMobileLabels();
    });
    buildMobileNav();
    injectMobileShareButton();
    injectZaloPcMobileNotice();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.MobilePWA = {
    switchMainTab,
    shareCurrentCanvasPng,
    checkForNewVersion,
    showUpdateBanner
  };
})(window);
