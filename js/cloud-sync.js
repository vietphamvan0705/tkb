/**
 * Đồng bộ dữ liệu 2 chiều PC ↔ Điện thoại qua Google Drive (Google Apps Script)
 * Bảo vệ bằng Sync Token / mã PIN riêng. Không lưu ảnh PNG nặng lên Drive.
 */
(function (global) {
  'use strict';

  const CFG_KEY = 'tkb_cloud_sync_cfg_v1';
  const LEAVE_CACHE_KEY = 'tkb_web_leave_cache_v1';
  const EXCLUDE_LS_KEYS = new Set([
    CFG_KEY,
    LEAVE_CACHE_KEY,
    'fet_zalo_pc_cfg_v1',
    'tkb_zalo_auto_enter',
    'tkb_zalo_delay_ms',
    'tkb_zalo_group_name',
    'tkb_zalo_scope_mode',
    'tkb_zalo_send_mode',
    'tkb_zalo_sent_map',
    'tkb_duty_view_mode_v1',
    'tkb_recent_entities_v1',
    'tkb_highlight_today_v1'
  ]);
  const SYNC_PREFIXES = ['fet_', 'tkb_'];

  function detectDefaultDeviceName() {
    if (global.__FET_DESKTOP_BRIDGE__) return 'PC (TKB-AllInOne.exe)';
    const ua = navigator.userAgent || '';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua)) return 'iPad';
    if (/Android/i.test(ua)) return 'Điện thoại Android';
    return 'Trình duyệt Web';
  }

  function loadCfg() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return {
        url: String(obj.url || '').trim(),
        token: String(obj.token || '').trim(),
        deviceName: String(obj.deviceName || detectDefaultDeviceName()).trim(),
        lastVersion: Number(obj.lastVersion || 0),
        lastUpdatedAt: Number(obj.lastUpdatedAt || 0),
        lastDeviceName: String(obj.lastDeviceName || '').trim()
      };
    } catch (_) {
      return {
        url: '',
        token: '',
        deviceName: detectDefaultDeviceName(),
        lastVersion: 0,
        lastUpdatedAt: 0,
        lastDeviceName: ''
      };
    }
  }

  function saveCfg(patch) {
    const cur = loadCfg();
    const next = Object.assign({}, cur, patch || {});
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(next));
    } catch (_) {}
    updateStatusBadge();
    return next;
  }

  function formatTime(ms) {
    if (!ms) return 'Chưa có';
    try {
      const d = new Date(Number(ms));
      return d.toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch (_) {
      return 'Không rõ';
    }
  }

  async function callApi(cfg, bodyObj, timeoutMs) {
    const url = String(cfg.url || '').trim();
    if (!url || !/^https:\/\/script\.google\.com\/macros\/s\//i.test(url)) {
      throw new Error('URL Apps Script chưa hợp lệ (phải bắt đầu bằng https://script.google.com/macros/s/...).');
    }
    if (!cfg.token || cfg.token.length < 6) {
      throw new Error('Vui lòng nhập mã bảo vệ đồng bộ (tối thiểu 6 ký tự).');
    }
    const fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({}, bodyObj, { token: cfg.token })),
      redirect: 'follow'
    };
    let timer = null;
    if (timeoutMs && typeof AbortController !== 'undefined') {
      const ctrl = new AbortController();
      fetchOpts.signal = ctrl.signal;
      timer = setTimeout(() => ctrl.abort(), Number(timeoutMs));
    }
    let resp;
    try {
      resp = await fetch(url, fetchOpts);
    } finally {
      if (timer) clearTimeout(timer);
    }
    const text = await resp.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (_) {
      throw new Error('Phản hồi từ Apps Script không phải JSON. Kiểm tra quyền "Bất kỳ ai (Anyone)" và URL /exec.');
    }
    if (!resp.ok) {
      throw new Error(json && json.error ? json.error : 'Lỗi kết nối (' + resp.status + ')');
    }
    return json;
  }

  let _leaveCacheMem = null;
  let _leaveCacheRaw = null;

  function getCachedLeaveEntries() {
    try {
      const raw = localStorage.getItem(LEAVE_CACHE_KEY);
      if (raw === _leaveCacheRaw && _leaveCacheMem) return _leaveCacheMem;
      _leaveCacheRaw = raw;
      if (!raw) {
        _leaveCacheMem = { entries: [], fetchedAt: 0, updatedAt: 0, today: '' };
        return _leaveCacheMem;
      }
      const parsed = JSON.parse(raw);
      _leaveCacheMem = {
        entries: Array.isArray(parsed && parsed.entries) ? parsed.entries : [],
        fetchedAt: Number((parsed && parsed.fetchedAt) || 0),
        updatedAt: Number((parsed && parsed.updatedAt) || 0),
        today: String((parsed && parsed.today) || '')
      };
      return _leaveCacheMem;
    } catch (_) {
      return { entries: [], fetchedAt: 0, updatedAt: 0, today: '' };
    }
  }

  function saveCachedLeaveEntries(data) {
    try {
      const clean = {
        entries: Array.isArray(data.entries) ? data.entries : [],
        fetchedAt: Number(data.fetchedAt || Date.now()),
        updatedAt: Number(data.updatedAt || 0),
        today: String(data.today || '')
      };
      const raw = JSON.stringify(clean);
      localStorage.setItem(LEAVE_CACHE_KEY, raw);
      _leaveCacheRaw = raw;
      _leaveCacheMem = clean;
      if (global.TodaySummary && typeof global.TodaySummary.refresh === 'function') {
        try { global.TodaySummary.refresh(); } catch (_) {}
      }
    } catch (_) {}
  }

  async function fetchLeaveEntries(opts) {
    const options = opts || {};
    const cfg = loadCfg();
    const cached = getCachedLeaveEntries();
    const configured = Boolean(cfg.url && /^https:\/\/script\.google\.com\/macros\/s\//i.test(cfg.url) && cfg.token && cfg.token.length >= 6);
    if (!configured) {
      return {
        configured: false,
        ok: false,
        fromCache: true,
        entries: cached.entries,
        fetchedAt: cached.fetchedAt,
        updatedAt: cached.updatedAt,
        today: cached.today
      };
    }
    const maxAgeMs = options.forceRefresh ? 0 : (Number(options.maxAgeMs) || 120000);
    if (!options.forceRefresh && cached.fetchedAt > 0 && (Date.now() - cached.fetchedAt) < maxAgeMs) {
      return {
        configured: true,
        ok: true,
        fromCache: true,
        entries: cached.entries,
        fetchedAt: cached.fetchedAt,
        updatedAt: cached.updatedAt,
        today: cached.today
      };
    }
    try {
      const res = await callApi(cfg, { action: 'leaveAdminGet' }, Number(options.timeoutMs) || 6500);
      if (!res || !res.ok) {
        throw new Error((res && res.error) || 'Không tải được dữ liệu báo nghỉ từ Cloud.');
      }
      const payload = {
        entries: Array.isArray(res.entries) ? res.entries : [],
        fetchedAt: Date.now(),
        updatedAt: Number(res.updatedAt || 0),
        today: String(res.today || '')
      };
      saveCachedLeaveEntries(payload);
      return Object.assign({ configured: true, ok: true, fromCache: false }, payload);
    } catch (err) {
      return {
        configured: true,
        ok: false,
        fromCache: true,
        error: err && err.name === 'AbortError' ? 'Quá thời gian kết nối Cloud (timeout)' : (err && err.message ? err.message : String(err)),
        entries: cached.entries,
        fetchedAt: cached.fetchedAt,
        updatedAt: cached.updatedAt,
        today: cached.today
      };
    }
  }

  function collectLocalStorageData() {
    const data = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || EXCLUDE_LS_KEYS.has(k)) continue;
        if (SYNC_PREFIXES.some((p) => k.startsWith(p))) {
          data[k] = localStorage.getItem(k);
        }
      }
    } catch (_) {}
    return data;
  }

  async function buildBundle() {
    const cfg = loadCfg();
    let sessions = [];
    let activeSessionId = '';
    if (global.SessionStore && typeof global.SessionStore.listSessions === 'function') {
      sessions = await global.SessionStore.listSessions();
      activeSessionId = global.SessionStore.getActiveSessionId ? global.SessionStore.getActiveSessionId() : '';
    }
    const lsData = collectLocalStorageData();
    return {
      schemaVersion: 1,
      appName: 'TKB All-in-One',
      deviceName: cfg.deviceName || detectDefaultDeviceName(),
      exportedAt: Date.now(),
      activeSessionId,
      sessions,
      localStorage: lsData
    };
  }

  async function applyBundle(bundle) {
    if (!bundle || typeof bundle !== 'object') {
      throw new Error('Dữ liệu đồng bộ không hợp lệ.');
    }
    // 1) Khôi phục localStorage (bảo vệ khung giờ từng tiết khỏi bị bản Cloud cũ hơn ghi đè)
    const lsData = bundle.localStorage && typeof bundle.localStorage === 'object' ? bundle.localStorage : {};
    Object.keys(lsData).forEach((k) => {
      if (EXCLUDE_LS_KEYS.has(k)) return;
      if (!SYNC_PREFIXES.some((p) => k.startsWith(p))) return;
      try {
        if (k === 'fet_period_start_times_v1') {
          const curRaw = localStorage.getItem(k);
          if (curRaw) {
            if (lsData[k] === null || lsData[k] === undefined) return;
            try {
              const curObj = JSON.parse(curRaw) || {};
              const remObj = JSON.parse(String(lsData[k])) || {};
              const curTs = Number(curObj.updatedAt) || 0;
              const remTs = Number(remObj.updatedAt) || 0;
              if (curTs > 0 && remTs <= curTs) return;
            } catch (_) {}
          }
        }
        if (lsData[k] === null || lsData[k] === undefined) localStorage.removeItem(k);
        else localStorage.setItem(k, String(lsData[k]));
      } catch (_) {}
    });

    // 2) Khôi phục IndexedDB Sessions
    if (global.SessionStore && Array.isArray(bundle.sessions)) {
      if (typeof global.SessionStore.clearAllSessions === 'function') {
        await global.SessionStore.clearAllSessions();
      }
      if (typeof global.SessionStore.saveSession === 'function') {
        for (const sess of bundle.sessions) {
          if (sess && sess.id) {
            await global.SessionStore.saveSession(sess);
          }
        }
      }
      if (typeof global.SessionStore.setActiveSessionId === 'function') {
        global.SessionStore.setActiveSessionId(bundle.activeSessionId || (bundle.sessions[0] && bundle.sessions[0].id) || '');
      }
    }

    // 3) Tự động làm mới các giao diện đang mở sau khi kéo Cloud
    try {
      if (global.TwoWaySync && typeof global.TwoWaySync.schedulePush === 'function') {
        global.TwoWaySync.schedulePush();
      }
    } catch (_) {}
    try {
      if (global.TodaySummary && typeof global.TodaySummary.refresh === 'function') {
        global.TodaySummary.refresh();
      }
      if (global.ProcMobileView && typeof global.ProcMobileView.refresh === 'function') {
        global.ProcMobileView.refresh();
      }
      if (document.getElementById('monthlyReportModal') && global.MonthlyReport && typeof global.MonthlyReport.openModal === 'function') {
        global.MonthlyReport.openModal();
      }
    } catch (_) {}
  }

  let _modalEl = null;

  function setStatus(msg, tone) {
    if (!_modalEl) return;
    const box = _modalEl.querySelector('#cloudSyncMsg');
    if (!box) return;
    const colors = {
      ok: { bg: '#ecfdf5', bd: '#6ee7b7', tx: '#065f46' },
      err: { bg: '#fef2f2', bd: '#fca5a5', tx: '#991b1b' },
      warn: { bg: '#fffbeb', bd: '#fcd34d', tx: '#92400e' },
      info: { bg: '#eff6ff', bd: '#93c5fd', tx: '#1e3a8a' }
    };
    const c = colors[tone] || colors.info;
    box.style.display = 'block';
    box.style.background = c.bg;
    box.style.borderColor = c.bd;
    box.style.color = c.tx;
    box.textContent = msg;
  }

  function refreshMetaView(serverMeta) {
    if (!_modalEl) return;
    const cfg = loadCfg();
    const localEl = _modalEl.querySelector('#cloudSyncLocalMeta');
    const serverEl = _modalEl.querySelector('#cloudSyncServerMeta');
    if (localEl) {
      localEl.textContent = cfg.lastVersion > 0
        ? `Bản v${cfg.lastVersion} • ${formatTime(cfg.lastUpdatedAt)} (${cfg.lastDeviceName || 'máy này'})`
        : 'Chưa đồng bộ lần nào trên thiết bị này';
    }
    if (serverEl && serverMeta) {
      if (!serverMeta.hasData) {
        serverEl.textContent = 'Google Drive chưa có dữ liệu đồng bộ.';
      } else {
        serverEl.textContent = `Bản v${serverMeta.version} • ${formatTime(serverMeta.updatedAt)} • ${serverMeta.sessionCount || 0} phiên TKB (${serverMeta.deviceName || 'không rõ'})`;
      }
    }
  }

  function readFormCfg() {
    if (!_modalEl) return loadCfg();
    const url = (_modalEl.querySelector('#cloudSyncUrl')?.value || '').trim();
    const token = (_modalEl.querySelector('#cloudSyncToken')?.value || '').trim();
    const deviceName = (_modalEl.querySelector('#cloudSyncDevice')?.value || detectDefaultDeviceName()).trim();
    return saveCfg({ url, token, deviceName });
  }

  function toggleBusy(busy) {
    if (!_modalEl) return;
    _modalEl.querySelectorAll('button[data-sync-action]').forEach((b) => {
      b.disabled = !!busy;
    });
  }

  async function handleCheckStatus() {
    const cfg = readFormCfg();
    toggleBusy(true);
    setStatus('Đang kiểm tra trạng thái trên Google Drive...', 'info');
    try {
      const res = await callApi(cfg, { action: 'syncStatus' });
      if (!res.ok) throw new Error(res.error || 'Không kiểm tra được trạng thái.');
      refreshMetaView(res);
      if (res.hasData && cfg.lastVersion > 0 && res.version > cfg.lastVersion) {
        setStatus(`Cloud có bản mới hơn (v${res.version} > v${cfg.lastVersion}). Nên bấm "Tải về máy" trước khi sửa tiếp.`, 'warn');
      } else if (res.hasData) {
        setStatus(`Kết nối tốt! Cloud đang ở bản v${res.version}.`, 'ok');
      } else {
        setStatus('Kết nối tốt! Drive chưa có file — bạn có thể bấm "Đẩy lên Cloud" từ máy có dữ liệu.', 'ok');
      }
    } catch (err) {
      setStatus(err.message || String(err), 'err');
    } finally {
      toggleBusy(false);
    }
  }

  async function handlePush(forceOverwrite) {
    const cfg = readFormCfg();
    toggleBusy(true);
    setStatus('Đang đóng gói & đẩy dữ liệu lên Google Drive...', 'info');
    try {
      const bundle = await buildBundle();
      const approxKb = Math.round(JSON.stringify(bundle).length / 1024);
      const res = await callApi(cfg, {
        action: 'syncPush',
        baseVersion: cfg.lastVersion || 0,
        force: !!forceOverwrite,
        deviceName: cfg.deviceName,
        data: bundle
      });
      if (res && res.conflict) {
        refreshMetaView({
          hasData: true,
          version: res.serverVersion,
          updatedAt: res.serverUpdatedAt,
          deviceName: res.serverDeviceName
        });
        const forceMsg = `⚠️ Phát hiện xung đột!\n\nCloud đang có bản mới hơn (v${res.serverVersion}, cập nhật lúc ${formatTime(res.serverUpdatedAt)} từ "${res.serverDeviceName || 'thiết bị khác'}").\n\nBạn có chắc muốn GHI ĐÈ bản trên Cloud bằng dữ liệu ở máy này không?\n(Bấm Hủy để bấm "Tải về máy" trước.)`;
        const okForce = typeof window.showAppConfirm === 'function'
          ? await window.showAppConfirm({ title: 'Xung đột dữ liệu Cloud', message: forceMsg, tone: 'danger', okText: 'Ghi đè lên Cloud' })
          : confirm(forceMsg);
        if (okForce) {
          toggleBusy(false);
          return handlePush(true);
        }
        setStatus('Đã hủy đẩy lên để tránh ghi đè dữ liệu mới hơn trên Cloud.', 'warn');
        return;
      }
      if (!res.ok) throw new Error(res.error || 'Đẩy dữ liệu thất bại.');
      saveCfg({
        lastVersion: Number(res.version || 0),
        lastUpdatedAt: Number(res.updatedAt || Date.now()),
        lastDeviceName: String(res.deviceName || cfg.deviceName)
      });
      clearDirty();
      refreshMetaView({
        hasData: true,
        version: res.version,
        updatedAt: res.updatedAt,
        deviceName: res.deviceName,
        sessionCount: res.sessionCount
      });
      setStatus(`Đã đẩy lên Cloud thành công (v${res.version}, ~${approxKb} KB, ${res.sessionCount || 0} phiên TKB).`, 'ok');
    } catch (err) {
      setStatus(err.message || String(err), 'err');
    } finally {
      toggleBusy(false);
    }
  }

  function setDotState(state, titleText) {
    const btn = document.getElementById('btnCloudSyncTop');
    if (!btn) return;
    const dot = btn.querySelector('.cloud-sync-dot');
    if (dot) {
      const palette = {
        synced: '#34d399',      // xanh lá: đã đồng bộ
        dirty: '#f87171',       // đỏ: có thay đổi chưa đẩy
        remoteNew: '#facc15',   // vàng: trên Cloud có bản mới hơn
        unconfigured: '#fbbf24' // vàng nhạt: chưa cấu hình
      };
      dot.style.background = palette[state] || palette.unconfigured;
    }
    if (titleText) btn.title = titleText;
  }

  let _isDirty = false;
  let _remoteNewMeta = null;
  let _lastAutoCheckAt = 0;

  function markDirty() {
    const cfg = loadCfg();
    if (!cfg.url || cfg.token.length < 6) return;
    _isDirty = true;
    try { localStorage.setItem('tkb_cloud_sync_dirty_v1', '1'); } catch (_) {}
    if (!_remoteNewMeta) {
      setDotState('dirty', 'Có thay đổi trên máy này chưa đẩy lên Cloud — bấm để đồng bộ');
    }
  }

  function clearDirty() {
    _isDirty = false;
    _remoteNewMeta = null;
    try { localStorage.removeItem('tkb_cloud_sync_dirty_v1'); } catch (_) {}
    updateStatusBadge();
  }

  function showRemoteUpdateBanner(serverMeta) {
    if (!serverMeta || !serverMeta.version) return;
    if (document.getElementById('cloudRemoteBanner')) return;
    const bar = document.createElement('div');
    bar.id = 'cloudRemoteBanner';
    bar.className = 'pwa-update-banner cloud-remote-banner';
    bar.setAttribute('role', 'status');
    const dev = serverMeta.deviceName ? ` từ ${serverMeta.deviceName}` : '';
    const cnt = serverMeta.sessionCount ? ` • ${serverMeta.sessionCount} phiên TKB` : '';
    bar.innerHTML = `
      <div class="pwa-upd-text">
        <strong>☁️ Có dữ liệu mới (v${serverMeta.version}${dev})</strong>
        <span>${formatTime(serverMeta.updatedAt)}${cnt}</span>
      </div>
      <div class="pwa-upd-actions">
        <button type="button" class="pwa-upd-btn-ok" id="btnCloudRemotePullNow">Tải về ngay</button>
        <button type="button" class="pwa-upd-btn-later" id="btnCloudRemoteLater">Để sau</button>
      </div>
    `;
    document.body.appendChild(bar);
    bar.querySelector('#btnCloudRemoteLater').addEventListener('click', () => bar.remove());
    bar.querySelector('#btnCloudRemotePullNow').addEventListener('click', async () => {
      const b = bar.querySelector('#btnCloudRemotePullNow');
      if (b) { b.disabled = true; b.textContent = 'Đang tải...'; }
      bar.remove();
      openModal();
      await handlePull(true);
    });
  }

  let _syncPillTimer = null;
  function ensureSyncPill() {
    if (!document.getElementById('tkbSyncPillCss')) {
      const stEl = document.createElement('style');
      stEl.id = 'tkbSyncPillCss';
      stEl.textContent = `
        .tkb-sync-pill {
          position: fixed; right: 16px; bottom: calc(44px + env(safe-area-inset-bottom, 0px));
          z-index: 9600; pointer-events: none;
          display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
          padding: 4px 12px; border-radius: 999px; background: rgba(239, 246, 255, 0.97);
          border: 1px solid #bfdbfe; color: #1e40af; font-size: 11.4px; font-weight: 700;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.16);
        }
        .tkb-sync-pill.is-ok { background: rgba(240, 253, 250, 0.97); border-color: #99f6e4; color: #0f766e; }
        .tkb-sync-dot {
          width: 7px; height: 7px; border-radius: 999px; background: #2563eb;
          animation: tkbSyncPulse 1s ease-in-out infinite;
        }
        .tkb-sync-pill.is-ok .tkb-sync-dot { background: #0d9488; animation: none; }
        @keyframes tkbSyncPulse { 0%,100% { opacity: 0.35; } 50% { opacity: 1; } }
        @media (max-width: 900px) {
          .tkb-sync-pill {
            left: 50%;
            right: auto;
            transform: translateX(-50%);
            bottom: calc(74px + env(safe-area-inset-bottom, 0px));
            max-width: calc(100vw - 24px);
          }
        }
      `;
      document.head.appendChild(stEl);
    }
    let pill = document.getElementById('tkbSyncPill');
    if (!pill && document.body) {
      pill = document.createElement('div');
      pill.id = 'tkbSyncPill';
      pill.className = 'tkb-sync-pill';
      pill.style.display = 'none';
      pill.innerHTML = '<span class="tkb-sync-dot"></span><span class="tkb-sync-txt">Đang cập nhật dữ liệu mới...</span>';
      document.body.appendChild(pill);
    }
    return pill;
  }

  function showSyncPill(text, tone, autoHideMs) {
    const pill = ensureSyncPill();
    if (!pill) return;
    if (_syncPillTimer) { clearTimeout(_syncPillTimer); _syncPillTimer = null; }
    const txtEl = pill.querySelector('.tkb-sync-txt');
    if (txtEl) txtEl.textContent = text;
    pill.classList.toggle('is-ok', tone === 'ok');
    pill.style.display = 'inline-flex';
    if (autoHideMs > 0) {
      _syncPillTimer = setTimeout(() => { pill.style.display = 'none'; }, autoHideMs);
    }
  }

  function hideSyncPill() {
    if (_syncPillTimer) { clearTimeout(_syncPillTimer); _syncPillTimer = null; }
    const pill = document.getElementById('tkbSyncPill');
    if (pill) pill.style.display = 'none';
  }

  async function autoCheckCloudSilently(forceCheck) {
    const cfg = loadCfg();
    if (!cfg.url || !cfg.token || cfg.token.length < 6) return;
    const now = Date.now();
    if (!forceCheck && now - _lastAutoCheckAt < 60000) return;
    _lastAutoCheckAt = now;
    if (forceCheck) showSyncPill('Đang cập nhật dữ liệu mới...', 'info', 0);
    try {
      const res = await callApi(cfg, { action: 'syncStatus' });
      if (!res || !res.ok || !res.hasData) {
        if (forceCheck) hideSyncPill();
        return;
      }
      if (Number(res.version || 0) > Number(cfg.lastVersion || 0)) {
        _remoteNewMeta = res;
        setDotState('remoteNew', `Trên Cloud có bản mới v${res.version} — bấm để tải về`);
        showRemoteUpdateBanner(res);
        if (forceCheck) showSyncPill(`⬇ Có dữ liệu mới (v${res.version}) trên Cloud`, 'info', 2200);
      } else if (forceCheck) {
        showSyncPill('✓ Đã cập nhật dữ liệu mới nhất', 'ok', 1500);
      }
    } catch (_) {
      if (forceCheck) hideSyncPill();
    }
  }

  function installDirtyListeners() {
    try { _isDirty = localStorage.getItem('tkb_cloud_sync_dirty_v1') === '1'; } catch (_) {}
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!btn || btn.id === 'btnCloudSyncTop' || btn.dataset.syncAction) return;
      const id = (btn.id || '').toLowerCase();
      const txt = (btn.textContent || '').trim().toLowerCase();
      if (/(save|luu|chot|delete|xoa|add|them|apply)/.test(id) || /(lưu|chốt|xóa phiên|áp dụng)/.test(txt)) {
        markDirty();
      }
    }, true);
    global.addEventListener('storage', (e) => {
      if (!e.key || EXCLUDE_LS_KEYS.has(e.key) || e.key === 'tkb_cloud_sync_dirty_v1' || e.key === 'tkb_pwa_seen_cache_v1') return;
      if (SYNC_PREFIXES.some((p) => e.key.startsWith(p))) markDirty();
    });
  }

  async function handlePull(skipConfirm) {
    const cfg = readFormCfg();
    if (!skipConfirm) {
      const pullMsg = 'Tải dữ liệu từ Google Drive về thiết bị này?\n\nLưu ý: Phiên TKB & cài đặt hiện tại trên máy này sẽ được thay bằng bản trên Cloud.';
      const ok = typeof window.showAppConfirm === 'function'
        ? await window.showAppConfirm({ title: 'Tải dữ liệu từ Cloud', message: pullMsg, tone: 'warn', okText: 'Tải về máy' })
        : confirm(pullMsg);
      if (!ok) return;
    }
    toggleBusy(true);
    setStatus('Đang tải dữ liệu từ Google Drive...', 'info');
    try {
      const res = await callApi(cfg, { action: 'syncPull' });
      if (!res.ok) throw new Error(res.error || 'Tải dữ liệu thất bại.');
      if (!res.hasData || !res.data) {
        setStatus('Google Drive chưa có dữ liệu đồng bộ nào.', 'warn');
        return;
      }
      await applyBundle(res.data);
      saveCfg({
        lastVersion: Number(res.version || 0),
        lastUpdatedAt: Number(res.updatedAt || Date.now()),
        lastDeviceName: String(res.deviceName || '')
      });
      clearDirty();
      refreshMetaView({
        hasData: true,
        version: res.version,
        updatedAt: res.updatedAt,
        deviceName: res.deviceName,
        sessionCount: Array.isArray(res.data.sessions) ? res.data.sessions.length : 0
      });
      setStatus(`Đã đồng bộ về máy thành công (v${res.version})! Đang tải lại giao diện...`, 'ok');
      setTimeout(() => {
        global.location.reload();
      }, 900);
    } catch (err) {
      setStatus(err.message || String(err), 'err');
    } finally {
      toggleBusy(false);
    }
  }

  function ensureModal() {
    if (_modalEl) return _modalEl;
    const cfg = loadCfg();
    const wrap = document.createElement('div');
    wrap.id = 'cloudSyncModalBackdrop';
    wrap.className = 'cloud-sync-backdrop';
    wrap.innerHTML = `
      <div class="cloud-sync-modal" role="dialog" aria-modal="true" aria-labelledby="cloudSyncTitle">
        <div class="cloud-sync-header">
          <div>
            <h3 id="cloudSyncTitle">☁️ Đồng bộ Cloud (PC ↔ Điện thoại)</h3>
            <p>Lưu an toàn trên Google Drive cá nhân qua Apps Script</p>
          </div>
          <button type="button" class="cloud-sync-close" id="btnCloseCloudSync" aria-label="Đóng">✕</button>
        </div>

        <div class="cloud-sync-body">
          <div class="cloud-sync-meta-grid">
            <div class="cloud-sync-meta-card">
              <div class="cloud-sync-meta-label">Trên thiết bị này</div>
              <div class="cloud-sync-meta-val" id="cloudSyncLocalMeta">—</div>
            </div>
            <div class="cloud-sync-meta-card">
              <div class="cloud-sync-meta-label">Trên Google Drive</div>
              <div class="cloud-sync-meta-val" id="cloudSyncServerMeta">Bấm "Kiểm tra" để xem</div>
            </div>
          </div>

          <label class="cloud-sync-field">
            <span>URL ứng dụng web Apps Script (<code>.../exec</code>)</span>
            <input type="url" id="cloudSyncUrl" name="tkb-cloud-endpoint-url" autocomplete="off" data-lpignore="true" placeholder="https://script.google.com/macros/s/.../exec" value="${cfg.url.replace(/"/g, '&quot;')}" />
          </label>

          <div class="cloud-sync-row2">
            <label class="cloud-sync-field">
              <span>Mã bảo vệ đồng bộ (SYNC_TOKEN)</span>
              <input type="text" id="cloudSyncToken" name="tkb-cloud-sync-token" autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true" placeholder="Tối thiểu 6 ký tự" style="-webkit-text-security: disc;" value="${cfg.token.replace(/"/g, '&quot;')}" />
            </label>
            <label class="cloud-sync-field">
              <span>Tên thiết bị này</span>
              <input type="text" id="cloudSyncDevice" name="tkb-cloud-device-name" autocomplete="off" data-lpignore="true" placeholder="VD: PC trường / iPhone" value="${cfg.deviceName.replace(/"/g, '&quot;')}" />
            </label>
          </div>

          <div id="cloudSyncMsg" class="cloud-sync-msg" style="display:none;"></div>

          <div class="cloud-sync-actions">
            <button type="button" class="btn btn-sm btn-soft" data-sync-action="status" id="btnCloudCheck">🔍 Kiểm tra</button>
            <button type="button" class="btn btn-sm btn-primary" data-sync-action="push" id="btnCloudPush" style="background:#059669;border-color:#059669;">⬆️ Đẩy lên Cloud</button>
            <button type="button" class="btn btn-sm btn-primary" data-sync-action="pull" id="btnCloudPull" style="background:#1d4ed8;border-color:#1d4ed8;">⬇️ Tải về máy</button>
          </div>

          <details class="cloud-sync-help">
            <summary>📖 Hướng dẫn lấy URL &amp; mã bảo vệ (chỉ làm 1 lần)</summary>
            <ol>
              <li>Mở <a href="https://script.google.com" target="_blank" rel="noopener">script.google.com</a> → mở dự án hiện có (hoặc tạo dự án mới).</li>
              <li>Dán mã mới từ file <code>google-apps-script/Code.gs</code>, đặt <code>DEFAULT_SYNC_TOKEN</code> (tối thiểu 6 ký tự).</li>
              <li>Chọn <strong>Triển khai → Tùy chọn triển khai mới → Ứng dụng web</strong> (Thực thi: Tôi, Truy cập: Bất kỳ ai).</li>
              <li>Sao chép URL <code>.../exec</code> dán vào ô trên cả <strong>PC</strong> và <strong>Điện thoại</strong>.</li>
            </ol>
            <p style="margin:6px 0 0;font-size:12px;color:#64748b;">Không đồng bộ ảnh PNG 3K nặng — điện thoại tự tạo ảnh sắc nét khi bạn xem hoặc bấm Chia sẻ Zalo.</p>
          </details>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    _modalEl = wrap;

    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) closeModal();
    });
    wrap.querySelector('#btnCloseCloudSync').addEventListener('click', closeModal);
    wrap.querySelector('#btnCloudCheck').addEventListener('click', handleCheckStatus);
    wrap.querySelector('#btnCloudPush').addEventListener('click', () => handlePush(false));
    wrap.querySelector('#btnCloudPull').addEventListener('click', handlePull);
    return wrap;
  }

  function openModal() {
    const el = ensureModal();
    const cfg = loadCfg();
    const urlInput = el.querySelector('#cloudSyncUrl');
    const tokInput = el.querySelector('#cloudSyncToken');
    const devInput = el.querySelector('#cloudSyncDevice');
    if (urlInput) urlInput.value = cfg.url;
    if (tokInput) tokInput.value = cfg.token;
    if (devInput) devInput.value = cfg.deviceName;
    refreshMetaView(null);
    el.classList.add('open');
    if (cfg.url && cfg.token && cfg.token.length >= 6) {
      handleCheckStatus();
    }
  }

  function closeModal() {
    if (_modalEl) _modalEl.classList.remove('open');
  }

  function updateStatusBadge() {
    const btn = document.getElementById('btnCloudSyncTop');
    if (!btn) return;
    const cfg = loadCfg();
    if (!cfg.url || cfg.token.length < 6) {
      setDotState('unconfigured', 'Thiết lập đồng bộ dữ liệu PC ↔ Điện thoại qua Google Drive');
    } else if (_remoteNewMeta) {
      setDotState('remoteNew', `Trên Cloud có bản mới v${_remoteNewMeta.version} — bấm để tải về`);
    } else if (_isDirty) {
      setDotState('dirty', 'Có thay đổi trên máy này chưa đẩy lên Cloud — bấm để đồng bộ');
    } else {
      setDotState('synced', cfg.lastVersion > 0
        ? `Đã đồng bộ (v${cfg.lastVersion} • ${formatTime(cfg.lastUpdatedAt)})`
        : 'Sẵn sàng đồng bộ Cloud');
    }
  }

  async function quickCheckAndPull(btnEl) {
    const cfg = loadCfg();
    if (!cfg.url || cfg.token.length < 6) {
      openModal();
      return;
    }
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = '…';
    }
    try {
      const res = await callApi(cfg, { action: 'syncStatus' });
      if (!res || !res.ok) throw new Error((res && res.error) || 'Lỗi kết nối Cloud');
      if (res.hasData && Number(res.version || 0) > Number(cfg.lastVersion || 0)) {
        _remoteNewMeta = res;
        setDotState('remoteNew', `Trên Cloud có bản mới v${res.version} — bấm để tải về`);
        showRemoteUpdateBanner(res);
      } else {
        const upMsg = `✅ Dữ liệu đang mới nhất (v${cfg.lastVersion || res.version || 0}).`;
        if (typeof window.showAppAlert === 'function') window.showAppAlert(upMsg, 'Đồng bộ Cloud', 'info');
        else alert(upMsg);
      }
    } catch (err) {
      const errMsg = 'Không kiểm tra được Cloud: ' + (err.message || err);
      if (typeof window.showAppAlert === 'function') window.showAppAlert(errMsg, 'Lỗi kết nối Cloud', 'danger');
      else alert(errMsg);
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = '↻';
      }
    }
  }

  function injectTopbarButton() {
    if (document.getElementById('btnCloudSyncTop')) return;
    const center = document.querySelector('.topbar-center');
    if (!center) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnCloudSyncTop';
    btn.className = 'btn btn-sm btn-soft';
    btn.style.cssText = 'flex-shrink:0;background:rgba(255,255,255,0.2);color:#fff;border:1.5px solid rgba(255,255,255,0.55);font-weight:700;padding:5px 10px;border-radius:999px;font-size:12px;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;gap:6px;';
    btn.innerHTML = '<span class="cloud-sync-dot" style="width:7px;height:7px;border-radius:999px;background:#fbbf24;display:inline-block;"></span><span>☁️ Đồng bộ</span>';
    btn.addEventListener('click', openModal);
    center.appendChild(btn);

    if (!document.getElementById('btnCloudQuickRefresh')) {
      const refBtn = document.createElement('button');
      refBtn.type = 'button';
      refBtn.id = 'btnCloudQuickRefresh';
      refBtn.className = 'btn btn-sm btn-soft mp-cloud-ref-btn';
      refBtn.title = 'Kiểm tra nhanh bản mới trên Google Drive';
      refBtn.textContent = '↻';
      refBtn.addEventListener('click', () => quickCheckAndPull(refBtn));
      center.appendChild(refBtn);
    }

    installDirtyListeners();
    updateStatusBadge();
    setTimeout(() => autoCheckCloudSilently(true), 2500);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') autoCheckCloudSilently(false);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectTopbarButton);
  } else {
    injectTopbarButton();
  }

  global.CloudSync = {
    openModal,
    closeModal,
    loadCfg,
    saveCfg,
    markDirty,
    push: handlePush,
    pull: handlePull,
    checkStatus: handleCheckStatus,
    fetchLeaveEntries,
    getCachedLeaveEntries
  };
})(window);
