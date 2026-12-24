/**
 * Zero-dependency UTF-8 ZIP Builder & Filename Sanitizer
 * Packs PNG Uint8Arrays at native speed with zero external CDN dependencies (100% offline-ready).
 */
(function (global) {
  'use strict';

  // Precompute IEEE 802.3 CRC-32 lookup table
  const CRC_TABLE = (function () {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function getDosDateTime(date) {
    const d = date || new Date();
    const year = Math.max(1980, d.getFullYear());
    const month = d.getMonth() + 1;
    const day = d.getDate();
    const hours = d.getHours();
    const mins = d.getMinutes();
    const secs = Math.floor(d.getSeconds() / 2);

    const dosTime = ((hours & 0x1f) << 11) | ((mins & 0x3f) << 5) | (secs & 0x1f);
    const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
    return { dosTime, dosDate };
  }

  /**
   * Build a standard .zip Blob from an array of { path: "Lop/TKB_10A1.png", data: Uint8Array }
   */
  function createZipBlob(files) {
    const encoder = new TextEncoder();
    const chunks = [];
    const centralRecords = [];
    let offset = 0;
    const { dosTime, dosDate } = getDosDateTime(new Date());

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const nameBytes = encoder.encode(file.path.replace(/\\/g, '/'));
      const data = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data);
      const crc = crc32(data);
      const size = data.length;
      const localHeaderOffset = offset;

      // Local File Header (30 bytes + filename)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);  // Signature
      lv.setUint16(4, 20, true);          // Version needed (2.0)
      lv.setUint16(6, 0x0800, true);      // Bit 11: UTF-8 filename
      lv.setUint16(8, 0, true);           // Compression: STORE (PNG is already deflated)
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      chunks.push(localHeader);
      chunks.push(data);
      offset += localHeader.length + size;

      // Central Directory Header (46 bytes + filename)
      const cdHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cdHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);  // Signature
      cv.setUint16(4, 20, true);          // Version made by
      cv.setUint16(6, 20, true);          // Version needed
      cv.setUint16(8, 0x0800, true);      // UTF-8 flag
      cv.setUint16(10, 0, true);          // Compression: STORE
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, localHeaderOffset, true);
      cdHeader.set(nameBytes, 46);

      centralRecords.push(cdHeader);
    }

    const cdOffset = offset;
    let cdSize = 0;
    for (let i = 0; i < centralRecords.length; i++) {
      chunks.push(centralRecords[i]);
      cdSize += centralRecords[i].length;
    }

    // End of Central Directory Record (22 bytes)
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdOffset, true);
    ev.setUint16(20, 0, true);
    chunks.push(eocd);

    return new Blob(chunks, { type: 'application/zip' });
  }

  function removeVietnameseAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');
  }

  function sanitizeFilename(rawName, keepUnicode) {
    let s = String(rawName || '').trim();
    if (!keepUnicode) {
      s = removeVietnameseAccents(s);
      s = s.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
    } else {
      // Strip illegal Windows path characters
      s = s.replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_').replace(/\s+/g, ' ').trim();
    }
    return s || 'Chua_Dat_Ten';
  }

  function makeUniqueName(baseName, usedSet) {
    if (!usedSet.has(baseName.toLowerCase())) {
      usedSet.add(baseName.toLowerCase());
      return baseName;
    }
    let counter = 2;
    while (usedSet.has(`${baseName}_${counter}`.toLowerCase())) {
      counter++;
    }
    const unique = `${baseName}_${counter}`;
    usedSet.add(unique.toLowerCase());
    return unique;
  }

  const SAVE_PREFS_KEY = 'fet_save_prefs_v1';

  function getSavePrefs() {
    try {
      const raw = localStorage.getItem(SAVE_PREFS_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        return {
          saveMode: obj.saveMode === 'choose' ? 'choose' : 'downloads',
          openAfterSave: !!obj.openAfterSave
        };
      }
    } catch (_) {}
    return { saveMode: 'downloads', openAfterSave: false };
  }

  function setSavePrefs(next) {
    const cur = getSavePrefs();
    const merged = {
      saveMode: (next && next.saveMode) === 'choose' ? 'choose' : ((next && next.saveMode) === 'downloads' ? 'downloads' : cur.saveMode),
      openAfterSave: next && typeof next.openAfterSave === 'boolean' ? next.openAfterSave : cur.openAfterSave
    };
    try {
      localStorage.setItem(SAVE_PREFS_KEY, JSON.stringify(merged));
    } catch (_) {}
    return merged;
  }

  function promptSaveActionModal(filename) {
    return new Promise((resolve) => {
      const existing = document.getElementById('__fetSaveActionOverlay');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = '__fetSaveActionOverlay';
      overlay.style.cssText =
        'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.52);backdrop-filter:blur(3px);' +
        'display:flex;align-items:center;justify-content:center;padding:16px;';

      const card = document.createElement('div');
      card.style.cssText =
        'width:460px;max-width:94vw;background:#ffffff;border-radius:16px;padding:20px 22px;' +
        'box-shadow:0 20px 50px rgba(15,23,42,0.28);border:1px solid #e2e8f0;font-family:inherit;';

      const title = document.createElement('div');
      title.style.cssText = 'font-size:15.5px;font-weight:800;color:#0f172a;margin-bottom:6px;';
      title.textContent = 'Chọn cách lưu file';

      const sub = document.createElement('div');
      sub.style.cssText =
        'font-size:12.5px;color:#475569;margin-bottom:14px;padding:7px 10px;background:#f8fafc;' +
        'border:1px solid #e2e8f0;border-radius:8px;word-break:break-all;font-weight:600;';
      sub.textContent = filename || 'file';

      const btnWrap = document.createElement('div');
      btnWrap.style.cssText = 'display:flex;flex-direction:column;gap:9px;';

      const makeBtn = (label, hint, styleCss, action) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.style.cssText =
          'width:100%;text-align:left;padding:10px 14px;border-radius:10px;cursor:pointer;' +
          'display:flex;flex-direction:column;gap:2px;font-family:inherit;transition:all 0.14s ease;' +
          styleCss;
        const l1 = document.createElement('span');
        l1.style.cssText = 'font-size:13.5px;font-weight:800;';
        l1.textContent = label;
        const l2 = document.createElement('span');
        l2.style.cssText = 'font-size:11.5px;opacity:0.88;font-weight:500;';
        l2.textContent = hint;
        b.appendChild(l1);
        b.appendChild(l2);
        b.addEventListener('click', () => finish(action));
        return b;
      };

      const btnOpen = makeBtn(
        '📂 Mở luôn (tự lưu vào Downloads)',
        'Nhấn Enter — Tự động lưu vào thư mục Downloads và mở ngay file',
        'background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#ffffff;border:none;box-shadow:0 4px 12px rgba(37,99,235,0.32);',
        'open'
      );

      const btnChoose = makeBtn(
        '💾 Chọn nơi lưu...',
        'Mở cửa sổ Windows Save As để chọn thư mục và đặt lại tên file',
        'background:#eff6ff;color:#1e40af;border:1px solid #93c5fd;',
        'choose'
      );

      const btnQuick = makeBtn(
        '📥 Lưu nhanh',
        'Lưu thẳng vào thư mục Downloads mà không mở file',
        'background:#ecfdf5;color:#047857;border:1px solid #6ee7b7;',
        'quick'
      );

      const footer = document.createElement('div');
      footer.style.cssText = 'display:flex;justify-content:flex-end;margin-top:12px;';
      const btnCancel = document.createElement('button');
      btnCancel.type = 'button';
      btnCancel.textContent = 'Hủy (Esc)';
      btnCancel.style.cssText =
        'padding:6px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;' +
        'color:#475569;font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit;';
      btnCancel.addEventListener('click', () => finish(null));
      footer.appendChild(btnCancel);

      btnWrap.appendChild(btnOpen);
      btnWrap.appendChild(btnChoose);
      btnWrap.appendChild(btnQuick);
      card.appendChild(title);
      card.appendChild(sub);
      card.appendChild(btnWrap);
      card.appendChild(footer);
      overlay.appendChild(card);

      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          finish(null);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          finish('open');
        }
      };

      function finish(choice) {
        document.removeEventListener('keydown', onKey, true);
        overlay.remove();
        resolve(choice);
      }

      // Không tự đóng popup khi click vào vùng tối nền

      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(overlay);
      btnOpen.focus();
    });
  }

  async function triggerBlobDownload(blob, filename, options) {
    const opts = options || {};
    let saveMode = 'downloads';
    let openAfterSave = false;

    if (!opts.skipPrompt) {
      const choice = await promptSaveActionModal(filename);
      if (!choice) {
        return { ok: false, cancelled: true };
      }
      if (choice === 'open') {
        saveMode = 'downloads';
        openAfterSave = true;
      } else if (choice === 'choose') {
        saveMode = 'choose';
        openAfterSave = false;
      } else {
        saveMode = 'downloads';
        openAfterSave = false;
      }
    } else {
      const prefs = Object.assign(getSavePrefs(), opts);
      saveMode = prefs.saveMode;
      openAfterSave = !!prefs.openAfterSave;
    }

    if (global.__FET_DESKTOP_BRIDGE__) {
      let lastErr = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch('/__save-file', {
            method: 'POST',
            headers: {
              'X-File-Name': encodeURIComponent(filename || 'TKB_FET.bin'),
              'X-Save-Mode': saveMode,
              'X-Open-After': openAfterSave ? '1' : '0'
            },
            body: blob
          });
          if (res.ok) {
            const data = await res.json();
            if (data && data.ok) {
              addDownloadHistory({
                name: data.filename || filename,
                path: data.path || '',
                dir: data.dir || '',
                size: (blob && blob.size) || 0,
                at: Date.now()
              });
            }
            return data;
          }
          lastErr = new Error('HTTP ' + res.status);
        } catch (err) {
          lastErr = err;
        }
      }
      if (typeof global.showAppToast === 'function') {
        const msg = lastErr && lastErr.message ? lastErr.message : 'lỗi kết nối';
        const isOffline = /failed to fetch|networkerror|load failed/i.test(msg);
        global.showAppToast(isOffline
          ? '⚠️ Kết nối nền đã đóng — đã chuyển sang tải trực tiếp qua trình duyệt.'
          : '⚠️ Không lưu được qua ứng dụng (' + msg + ') — đã chuyển sang tải trực tiếp qua trình duyệt.');
      }
      // Fallback sang tải trực tiếp <a download> bên dưới để không bị kẹt/mất tệp xuất
    }

    if (saveMode === 'choose' && typeof global.showSaveFilePicker === 'function') {
      try {
        const handle = await global.showSaveFilePicker({ suggestedName: filename });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        addDownloadHistory({ name: filename, path: '', dir: '', size: (blob && blob.size) || 0, at: Date.now() });
        return { ok: true, filename };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { ok: false, cancelled: true };
        }
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    addDownloadHistory({ name: filename, path: '', dir: '', size: (blob && blob.size) || 0, at: Date.now() });
    return { ok: true, filename };
  }

  function canvasToJpegBytes(canvas, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        async (blob) => {
          if (!blob) {
            reject(new Error('Không thể tạo dữ liệu JPEG từ bảng TKB.'));
            return;
          }
          try {
            const buf = await blob.arrayBuffer();
            resolve(new Uint8Array(buf));
          } catch (err) {
            reject(err);
          }
        },
        'image/jpeg',
        quality != null ? quality : 0.94
      );
    });
  }

  function buildA4PdfBlob(pages) {
    const encoder = new TextEncoder();
    const parts = [];
    let byteLen = 0;

    function pushStr(s) {
      const b = encoder.encode(s);
      parts.push(b);
      byteLen += b.length;
    }

    function pushBytes(u8) {
      parts.push(u8);
      byteLen += u8.length;
    }

    const pageCount = pages.length;
    const totalObjs = 2 + pageCount * 3;
    const offsets = new Array(totalObjs + 1).fill(0);

    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    offsets[1] = byteLen;
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    const kids = [];
    for (let i = 0; i < pageCount; i++) {
      kids.push(`${3 + i * 3} 0 R`);
    }
    offsets[2] = byteLen;
    pushStr(`2 0 obj\n<< /Type /Pages /Count ${pageCount} /Kids [ ${kids.join(' ')} ] >>\nendobj\n`);

    const pageW = 841.89;
    const pageH = 595.28;
    const margin = 14.0;
    const maxW = pageW - margin * 2;
    const maxH = pageH - margin * 2;

    for (let i = 0; i < pageCount; i++) {
      const pg = pages[i];
      const pageObjId = 3 + i * 3;
      const contentObjId = 4 + i * 3;
      const imgObjId = 5 + i * 3;

      const scale = Math.min(maxW / pg.width, maxH / pg.height);
      const drawW = pg.width * scale;
      const drawH = pg.height * scale;
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      const streamText = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ\n`;
      const streamBytes = encoder.encode(streamText);

      offsets[pageObjId] = byteLen;
      pushStr(
        `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
      );

      offsets[contentObjId] = byteLen;
      pushStr(`${contentObjId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
      pushBytes(streamBytes);
      pushStr('\nendstream\nendobj\n');

      offsets[imgObjId] = byteLen;
      pushStr(
        `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpegBytes.length} >>\nstream\n`
      );
      pushBytes(pg.jpegBytes);
      pushStr('\nendstream\nendobj\n');
    }

    const xrefOffset = byteLen;
    pushStr(`xref\n0 ${totalObjs + 1}\n`);
    pushStr('0000000000 65535 f \n');
    for (let i = 1; i <= totalObjs; i++) {
      pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    }
    pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

    return new Blob(parts, { type: 'application/pdf' });
  }

  const DL_HISTORY_KEY = 'tkb_downloads_history_v1';
  const DL_MAX_ITEMS = 80;

  function loadDownloadHistory() {
    try {
      const raw = localStorage.getItem(DL_HISTORY_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveDownloadHistory(arr) {
    try {
      localStorage.setItem(DL_HISTORY_KEY, JSON.stringify((arr || []).slice(0, DL_MAX_ITEMS)));
    } catch (_) {}
  }

  function escHtmlDl(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDlBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b <= 0) return '';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getDlFileIcon(name) {
    const ext = String(name || '').toLowerCase().split('.').pop();
    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return { ico: '📊', bg: '#dcfce7', fg: '#166534' };
    if (ext === 'docx' || ext === 'doc') return { ico: '📄', bg: '#dbeafe', fg: '#1e40af' };
    if (ext === 'pdf') return { ico: '📕', bg: '#fee2e2', fg: '#b91c1c' };
    if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') return { ico: '🖼️', bg: '#f3e8ff', fg: '#6b21a8' };
    if (ext === 'zip') return { ico: '🗜️', bg: '#fef3c7', fg: '#92400e' };
    return { ico: '📁', bg: '#e2e8f0', fg: '#334155' };
  }

  function updateDownloadsBadge(pulse) {
    const badge = document.getElementById('globalDownloadsBadge');
    if (!badge) return;
    const list = loadDownloadHistory();
    badge.textContent = String(list.length);
    badge.style.background = list.length > 0 ? '#10b981' : 'rgba(255,255,255,0.35)';
    if (pulse) {
      badge.style.transform = 'scale(1.25)';
      badge.style.transition = 'transform 0.18s ease';
      setTimeout(() => { badge.style.transform = 'scale(1)'; }, 220);
    }
  }

  function addDownloadHistory(entry) {
    if (!entry || !entry.name) return;
    const list = loadDownloadHistory();
    list.unshift({
      id: `dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(entry.name),
      path: String(entry.path || ''),
      dir: String(entry.dir || ''),
      size: Number(entry.size) || 0,
      at: Number(entry.at) || Date.now()
    });
    saveDownloadHistory(list);
    updateDownloadsBadge(true);
    const panel = document.getElementById('globalDownloadsPopover');
    if (panel && panel.style.display !== 'none') renderDownloadsPopoverList();
  }

  async function callDesktopOpen(endpoint, targetPath) {
    if (!global.__FET_DESKTOP_BRIDGE__) {
      if (global.showAppToast) global.showAppToast('Tính năng mở trực tiếp chỉ hoạt động trong ứng dụng desktop.');
      return;
    }
    try {
      const res = await fetch(`${endpoint}?path=${encodeURIComponent(targetPath || '')}`);
      const data = await res.json();
      if (data && !data.ok && global.showAppToast) {
        global.showAppToast(`⚠️ ${data.error || 'Không thể mở tệp.'}`);
      }
    } catch (_) {
      if (global.showAppToast) global.showAppToast('⚠️ Không kết nối được ứng dụng để mở tệp.');
    }
  }

  function renderDownloadsPopoverList() {
    const body = document.getElementById('globalDownloadsListBody');
    const sub = document.getElementById('globalDownloadsSub');
    if (!body) return;
    const list = loadDownloadHistory();
    if (sub) sub.textContent = list.length ? `${list.length} tệp đã xuất` : 'Chưa có tệp nào';
    if (!list.length) {
      body.innerHTML = '<div style="padding:28px 16px;text-align:center;color:#64748b;font-size:12.5px;">Chưa có tệp tải xuống nào.<br><span style="font-size:11.5px;color:#94a3b8;">Mọi file Excel, Word, PDF, PNG bạn xuất sẽ hiện gọn tại đây.</span></div>';
      return;
    }
    body.innerHTML = list.map((it) => {
      const meta = getDlFileIcon(it.name);
      const dt = new Date(it.at || Date.now());
      const timeStr = `${dt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} • ${dt.toLocaleDateString('vi-VN')}`;
      const sizeStr = formatDlBytes(it.size);
      const hasPath = Boolean(it.path);
      return `<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid #f1f5f9;">
        <div style="width:34px;height:34px;border-radius:8px;background:${meta.bg};color:${meta.fg};display:flex;align-items:center;justify-content:center;font-size:17px;flex-shrink:0;">${meta.ico}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:12.5px;font-weight:800;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escHtmlDl(it.path || it.name)}">${escHtmlDl(it.name)}</div>
          <div style="font-size:11px;color:#64748b;margin-top:1px;">${escHtmlDl(timeStr)}${sizeStr ? ` • ${escHtmlDl(sizeStr)}` : ''}</div>
          <div style="display:flex;gap:5px;margin-top:5px;">
            ${hasPath ? `<button type="button" class="dl-act-open" data-path="${escHtmlDl(it.path)}" style="padding:2px 9px;font-size:11px;font-weight:700;border:1px solid #93c5fd;background:#eff6ff;color:#1d4ed8;border-radius:6px;cursor:pointer;">Mở</button>` : ''}
            <button type="button" class="dl-act-folder" data-path="${escHtmlDl(it.path || it.dir || '')}" style="padding:2px 9px;font-size:11px;font-weight:700;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:6px;cursor:pointer;">Thư mục</button>
            <button type="button" class="dl-act-del" data-id="${escHtmlDl(it.id)}" title="Xóa khỏi lịch sử (không xóa file trên máy)" style="padding:2px 7px;font-size:11px;font-weight:700;border:1px solid #fecaca;background:#fff;color:#b91c1c;border-radius:6px;cursor:pointer;margin-left:auto;">✕</button>
          </div>
        </div>
      </div>`;
    }).join('');
    body.querySelectorAll('.dl-act-open').forEach((b) => {
      b.addEventListener('click', () => callDesktopOpen('/__open-file', b.dataset.path));
    });
    body.querySelectorAll('.dl-act-folder').forEach((b) => {
      b.addEventListener('click', () => callDesktopOpen('/__open-folder', b.dataset.path));
    });
    body.querySelectorAll('.dl-act-del').forEach((b) => {
      b.addEventListener('click', () => {
        const next = loadDownloadHistory().filter((x) => x.id !== b.dataset.id);
        saveDownloadHistory(next);
        updateDownloadsBadge(false);
        renderDownloadsPopoverList();
      });
    });
  }

  function ensureDownloadsPopover() {
    let pop = document.getElementById('globalDownloadsPopover');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.id = 'globalDownloadsPopover';
    pop.style.cssText = 'position:fixed;top:54px;right:18px;width:min(410px,94vw);max-height:72vh;background:#fff;border:1.5px solid #cbd5e1;border-radius:14px;box-shadow:0 20px 50px rgba(15,23,42,0.28);z-index:10200;display:none;flex-direction:column;overflow:hidden;font-family:inherit;';
    pop.innerHTML = `
      <div style="padding:10px 14px;background:linear-gradient(90deg,#1e3a8a,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div>
          <strong style="font-size:14px;">📥 Nội dung tải xuống</strong>
          <div id="globalDownloadsSub" style="font-size:11px;color:#dbeafe;"></div>
        </div>
        <div style="display:flex;align-items:center;gap:5px;">
          <button type="button" id="btnDlOpenRootFolder" title="Mở thư mục tải về" style="padding:3px 8px;font-size:11px;font-weight:700;background:rgba(255,255,255,0.2);color:#fff;border:1px solid rgba(255,255,255,0.45);border-radius:6px;cursor:pointer;">📁 Thư mục</button>
          <button type="button" id="btnDlClearHistory" title="Xóa lịch sử danh sách (không xóa file trên máy)" style="padding:3px 8px;font-size:11px;font-weight:700;background:rgba(255,255,255,0.2);color:#fff;border:1px solid rgba(255,255,255,0.45);border-radius:6px;cursor:pointer;">🧹 Xóa</button>
          <button type="button" id="btnDlClosePopover" style="padding:2px 7px;font-size:12px;font-weight:800;background:rgba(255,255,255,0.2);color:#fff;border:none;border-radius:6px;cursor:pointer;">✕</button>
        </div>
      </div>
      <div id="globalDownloadsListBody" style="flex:1;overflow-y:auto;background:#fff;max-height:56vh;"></div>
    `;
    document.body.appendChild(pop);
    document.getElementById('btnDlClosePopover').addEventListener('click', () => { pop.style.display = 'none'; });
    document.getElementById('btnDlOpenRootFolder').addEventListener('click', () => callDesktopOpen('/__open-folder', ''));
    document.getElementById('btnDlClearHistory').addEventListener('click', () => {
      saveDownloadHistory([]);
      updateDownloadsBadge(false);
      renderDownloadsPopoverList();
    });
    document.addEventListener('click', (ev) => {
      const btn = document.getElementById('btnGlobalDownloads');
      if (pop.style.display === 'none') return;
      if (pop.contains(ev.target) || (btn && btn.contains(ev.target))) return;
      pop.style.display = 'none';
    });
    return pop;
  }

  function initDownloadsButton() {
    const btn = document.getElementById('btnGlobalDownloads');
    if (!btn || btn.dataset.dlBound) return;
    btn.dataset.dlBound = '1';
    updateDownloadsBadge(false);
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const pop = ensureDownloadsPopover();
      const willOpen = pop.style.display === 'none' || !pop.style.display;
      if (willOpen) {
        const rect = btn.getBoundingClientRect();
        pop.style.top = `${Math.round(rect.bottom + 8)}px`;
        pop.style.right = `${Math.max(12, Math.round(window.innerWidth - rect.right))}px`;
        renderDownloadsPopoverList();
        pop.style.display = 'flex';
      } else {
        pop.style.display = 'none';
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDownloadsButton);
  } else {
    initDownloadsButton();
  }

  global.ZipExporter = {
    createZipBlob,
    sanitizeFilename,
    makeUniqueName,
    triggerBlobDownload,
    getSavePrefs,
    setSavePrefs,
    canvasToJpegBytes,
    buildA4PdfBlob,
    addDownloadHistory
  };
})(window);
