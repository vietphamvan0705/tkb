/**
 * Đồng bộ dữ liệu 2 chiều PC ↔ Điện thoại qua Google Drive (Google Apps Script)
 * Bảo vệ bằng Sync Token / mã PIN riêng. Không lưu ảnh PNG nặng lên Drive.
 */
(function (global) {
  'use strict';

  const CFG_KEY = 'tkb_cloud_sync_cfg_v1';
  const EXCLUDE_LS_KEYS = new Set([
    CFG_KEY,
    'fet_zalo_pc_cfg_v1',
    'tkb_zalo_auto_enter',
    'tkb_zalo_delay_ms',
    'tkb_zalo_group_name',
    'tkb_zalo_scope_mode',
    'tkb_zalo_send_mode',
    'tkb_zalo_sent_map'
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

  async function callApi(cfg, bodyObj) {
    const url = String(cfg.url || '').trim();
    if (!url || !/^https:\/\/script\.google\.com\/macros\/s\//i.test(url)) {
      throw new Error('URL Apps Script chưa hợp lệ (phải bắt đầu bằng https://script.google.com/macros/s/...).');
    }
    if (!cfg.token || cfg.token.length < 6) {
      throw new Error('Vui lòng nhập mã bảo vệ đồng bộ (tối thiểu 6 ký tự).');
    }
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({}, bodyObj, { token: cfg.token })),
      redirect: 'follow'
    });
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
    // 1) Khôi phục localStorage
    const lsData = bundle.localStorage && typeof bundle.localStorage === 'object' ? bundle.localStorage : {};
    Object.keys(lsData).forEach((k) => {
      if (EXCLUDE_LS_KEYS.has(k)) return;
      if (!SYNC_PREFIXES.some((p) => k.startsWith(p))) return;
      try {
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
        const okForce = confirm(
          `⚠️ Phát hiện xung đột!\n\nCloud đang có bản mới hơn (v${res.serverVersion}, cập nhật lúc ${formatTime(res.serverUpdatedAt)} từ "${res.serverDeviceName || 'thiết bị khác'}").\n\nBạn có chắc muốn GHI ĐÈ bản trên Cloud bằng dữ liệu ở máy này không?\n(Bấm Hủy để bấm "Tải về máy" trước.)`
        );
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

  async function handlePull() {
    const cfg = readFormCfg();
    const ok = confirm(
      'Tải dữ liệu từ Google Drive về thiết bị này?\n\nLưu ý: Phiên TKB & cài đặt hiện tại trên máy này sẽ được thay bằng bản trên Cloud.'
    );
    if (!ok) return;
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
            <input type="url" id="cloudSyncUrl" placeholder="https://script.google.com/macros/s/.../exec" value="${cfg.url.replace(/"/g, '&quot;')}" />
          </label>

          <div class="cloud-sync-row2">
            <label class="cloud-sync-field">
              <span>Mã bảo vệ đồng bộ (SYNC_TOKEN)</span>
              <input type="password" id="cloudSyncToken" placeholder="Tối thiểu 6 ký tự" value="${cfg.token.replace(/"/g, '&quot;')}" />
            </label>
            <label class="cloud-sync-field">
              <span>Tên thiết bị này</span>
              <input type="text" id="cloudSyncDevice" placeholder="VD: PC trường / iPhone" value="${cfg.deviceName.replace(/"/g, '&quot;')}" />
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
    const dot = btn.querySelector('.cloud-sync-dot');
    if (dot) {
      dot.style.background = cfg.url && cfg.token.length >= 6 ? '#34d399' : '#fbbf24';
    }
    btn.title = cfg.lastVersion > 0
      ? `Đồng bộ Cloud (v${cfg.lastVersion} • ${formatTime(cfg.lastUpdatedAt)})`
      : 'Thiết lập đồng bộ dữ liệu PC ↔ Điện thoại qua Google Drive';
  }

  function injectTopbarButton() {
    if (document.getElementById('btnCloudSyncTop')) return;
    const center = document.querySelector('.topbar-center');
    if (!center) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnCloudSyncTop';
    btn.className = 'btn btn-sm btn-soft';
    btn.style.cssText = 'flex-shrink:0;background:rgba(255,255,255,0.2);color:#fff;border:1.5px solid rgba(255,255,255,0.55);font-weight:800;padding:5px 10px;border-radius:999px;font-size:12px;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;gap:6px;';
    btn.innerHTML = '<span class="cloud-sync-dot" style="width:7px;height:7px;border-radius:999px;background:#fbbf24;display:inline-block;"></span><span>☁️ Đồng bộ</span>';
    btn.addEventListener('click', openModal);
    center.appendChild(btn);
    updateStatusBadge();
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
    push: handlePush,
    pull: handlePull,
    checkStatus: handleCheckStatus
  };
})(window);
