/**
 * TKBBridge — Cầu nối đồng bộ dữ liệu 2 chiều giữa Quản lý & Gửi TKB (.fet/Excel)
 * và Phân công Dạy thay (substitute.html) trên cùng một origin.
 */
(function () {
  'use strict';

  const SUB_STORE_KEY = 'tkb_tool_schedules_v2';
  const SUB_SETTINGS_KEY = 'tkb_tool_settings_v1';
  const SUB_PHONES_KEY = 'tkb_tool_phones_v1';
  const SUB_CLASS_CONTACTS_KEY = 'tkb_tool_class_contacts_v1';
  const MAIN_CONTACTS_KEY = 'fet_img_exporter_contacts_v1';

  const DAY_KEY_LIST = ['HAI', 'BA', 'TƯ', 'NĂM', 'SÁU', 'BẢY'];

  function mapDayToSubKey(col, colIdx) {
    const raw = String((col && (col.label || col.name)) || '').toLowerCase();
    if (raw.includes('hai') || raw.includes('t2') || raw === '2' || raw.includes('mon')) return 'HAI';
    if (raw.includes('ba') && !raw.includes('bảy')) return 'BA';
    if (raw.includes('t3') || raw === '3' || raw.includes('tue')) return 'BA';
    if (raw.includes('tư') || raw.includes('tu') || raw.includes('t4') || raw === '4' || raw.includes('wed')) return 'TƯ';
    if (raw.includes('năm') || raw.includes('nam') || raw.includes('t5') || raw === '5' || raw.includes('thu')) return 'NĂM';
    if (raw.includes('sáu') || raw.includes('sau') || raw.includes('t6') || raw === '6' || raw.includes('fri')) return 'SÁU';
    if (raw.includes('bảy') || raw.includes('bay') || raw.includes('t7') || raw === '7' || raw.includes('sat')) return 'BẢY';
    return DAY_KEY_LIST[colIdx] || null;
  }

  function mapSessionToSubLabel(sess, sessIdx) {
    const raw = String((sess && (sess.key || sess.label || sess.title)) || '').toLowerCase();
    if (raw.includes('afternoon') || raw.includes('chiều') || raw.includes('chieu')) return 'Chiều';
    if (raw.includes('morning') || raw.includes('sáng') || raw.includes('sang')) return 'Sáng';
    return sessIdx === 0 ? 'Sáng' : 'Chiều';
  }

  function cleanPhone(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (/^\d+(\.\d+)?[eE][+-]?\d+$/.test(s)) {
      const num = Number(s);
      if (!isNaN(num)) s = Math.round(num).toString();
    }
    s = s.replace(/[^0-9+]/g, '');
    if (s.startsWith('+84')) s = '0' + s.slice(3);
    else if (s.startsWith('84') && s.length >= 11) s = '0' + s.slice(2);
    else if (s.length === 9 && /^[35789]/.test(s)) s = '0' + s;
    return s;
  }

  function formatDateVi(d) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()}`;
  }

  function notifySubstituteFrame(payload) {
    const frame = document.getElementById('substituteFrame');
    if (frame && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage(payload, window.location.origin || '*');
      } catch (_) {}
    }
  }

  function updateSyncBadge(text, ok) {
    const subSec = document.getElementById('substituteSection');
    if (subSec) {
      subSec.setAttribute('data-sync-state', ok ? 'synced' : 'pending');
      if (text) subSec.setAttribute('data-sync-message', text);
    }
    const el = document.getElementById('subSyncStatusText');
    if (!el) return;
    el.textContent = '';
    const span = document.createElement('span');
    span.textContent = text;
    el.appendChild(span);
    if (!ok && window.__TKB_APP_BRIDGE__ && typeof window.__TKB_APP_BRIDGE__.openQuickLoadTkbModal === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm btn-primary';
      btn.textContent = '📂 Mở / Nạp nhanh TKB';
      btn.style.cssText = 'margin-left:8px;padding:2px 8px;font-size:11px;font-weight:700;';
      btn.addEventListener('click', () => window.__TKB_APP_BRIDGE__.openQuickLoadTkbModal());
      el.appendChild(btn);
    }
    el.style.color = ok ? '#047857' : '#b45309';
  }

  function syncFetToSubstitute(options) {
    const opts = options || {};
    const appApi = window.__TKB_APP_BRIDGE__;
    if (!appApi) return { ok: false, reason: 'Chưa khởi tạo app chính.' };
    const st = appApi.getState();
    if (!st || !st.fetData || !st.gridSpec || !window.FETParser) {
      updateSyncBadge('Chưa nạp TKB ở tab Nạp & Phiên TKB (vẫn có thể nạp Excel trực tiếp bên dưới)', false);
      return { ok: false, reason: 'Chưa có dữ liệu TKB.' };
    }

    const resolver = appApi.getResolver();
    const longResolver = window.FETParser.createNameResolver(st.fetData, {
      useLongNames: true,
      useFetLongNames: true,
      customTeachers: (st.nameMaps && st.nameMaps.teachers) || {},
      customSubjects: (st.nameMaps && st.nameMaps.subjects) || {},
      customClasses: (st.nameMaps && st.nameMaps.classes) || {}
    });
    const classes = (st.classesList || []).map((c) => c.name);
    if (!classes.length) return { ok: false, reason: 'Không có danh sách lớp.' };

    const displayClasses = classes.map((c) => resolver.student(c) || c);
    const teacherNames = {};
    (st.teachersList || []).forEach((t) => {
      const disp = resolver.teacher(t.name) || t.name;
      const longName = longResolver.teacher(t.name) || disp;
      if (disp && longName) teacherNames[disp] = longName;
      if (t.name && longName) teacherNames[t.name] = longName;
    });

    // Build timetables for all classes once
    const classGrids = classes.map((clsName) =>
      window.FETParser.buildEntityTimetable(
        st.fetData,
        st.gridSpec,
        'class',
        clsName,
        resolver,
        st.settings
      )
    );

    const rows = [];
    const cols = st.gridSpec.columns || [];
    const sessions = st.gridSpec.sessions || [];

    cols.forEach((col, colIdx) => {
      const dayKey = mapDayToSubKey(col, colIdx);
      if (!dayKey) return;

      sessions.forEach((sess, sessIdx) => {
        const sessLabel = mapSessionToSubLabel(sess, sessIdx);
        const sessRows = sess.rows || [];
        sessRows.forEach((rowSpec, rowIdx) => {
          const mPeriod = String((rowSpec && rowSpec.label) || '').match(/\d+/);
          const periodNum = Number((rowSpec && rowSpec.periodNumber) || (rowIdx + 1) || (mPeriod ? mPeriod[0] : rowIdx + 1));
          const rowArr = [dayKey, sessLabel, periodNum];
          let hasAnyCell = false;

          classGrids.forEach((grid) => {
            const items = (grid.cells && grid.cells[sessIdx] && grid.cells[sessIdx][rowIdx] && grid.cells[sessIdx][rowIdx][colIdx]) || [];
            if (items.length > 0) {
              const subjList = [];
              const teaList = [];
              items.forEach((it) => {
                const sTxt = String(it.subject || '').trim();
                const tTxt = Array.isArray(it.teachers)
                  ? it.teachers.map((t) => String(t || '').trim()).filter(Boolean).join(', ')
                  : String(it.teacher || '').trim();
                if (sTxt && !subjList.includes(sTxt)) subjList.push(sTxt);
                if (tTxt && !teaList.includes(tTxt)) teaList.push(tTxt);
              });
              const subj = subjList.join(' / ');
              const tea = teaList.join(' / ');
              if (subj && tea) {
                rowArr.push(`${subj}\n${tea}`);
                hasAnyCell = true;
              } else if (subj) {
                rowArr.push(subj);
                hasAnyCell = true;
              } else {
                rowArr.push('');
              }
            } else {
              rowArr.push('');
            }
          });

          if (hasAnyCell) {
            rows.push(rowArr);
          }
        });
      });
    });

    let store = { activeId: '', items: {} };
    try {
      const raw = localStorage.getItem(SUB_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.items) store = parsed;
      }
    } catch (_) {}

    const baseFile = String(st.loadedFileName || 'TKB_FET').replace(/\.(fet|xlsx|xls|csv)$/i, '');
    const actSess = Array.isArray(st.savedSessions)
      ? st.savedSessions.find((s) => s && s.id === st.activeSessionId)
      : null;
    const displayLabel = (actSess && actSess.name) || baseFile;
    const schId = 'sch_fet_sync_' + baseFile.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
    const existing = store.items[schId];
    const todayStr = formatDateVi(new Date());
    const sameRows = existing && Array.isArray(existing.rows) && JSON.stringify(existing.rows) === JSON.stringify(rows);

    store.items[schId] = {
      id: schId,
      name: `[Đồng bộ] ${displayLabel}`,
      createdAt: (sameRows && existing.createdAt) || todayStr,
      classes: displayClasses,
      teacherNames: teacherNames,
      rows: rows,
      versions: (sameRows && Array.isArray(existing.versions) && existing.versions.length)
        ? existing.versions
        : [{ id: 'v_' + Date.now(), name: `Đợt 1 (${todayStr})`, createdAt: todayStr, plan: [], absences: [] }],
      lastVersionMode: sameRows ? (existing.lastVersionMode || undefined) : undefined
    };
    if (opts.activate !== false) {
      store.activeId = schId;
    }

    localStorage.setItem(SUB_STORE_KEY, JSON.stringify(store));

    // Sync basic school/week settings (ưu tiên ngày áp dụng của phiên đang chọn nếu có)
    try {
      const subSettings = JSON.parse(localStorage.getItem(SUB_SETTINGS_KEY) || '{}') || {};
      if (st.settings && st.settings.schoolName) subSettings.schoolName = st.settings.schoolName;
      subSettings.mergedPrimaryClassOnly = Boolean(st.settings && st.settings.mergedPrimaryClassOnly);
      const effStr = String((st.settings && st.settings.effectiveDate) || '').trim();
      const mDate = effStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (mDate) {
        subSettings.weekNote = `Áp dụng từ ${effStr}`;
        subSettings.weekStart = `${mDate[3]}-${mDate[2].padStart(2, '0')}-${mDate[1].padStart(2, '0')}`;
      } else {
        const now = new Date();
        const dow = now.getDay();
        const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (dow === 0 ? 1 : 1 - dow));
        subSettings.weekStart = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
        subSettings.weekNote = effStr ? `Áp dụng từ ${effStr}` : '';
      }
      localStorage.setItem(SUB_SETTINGS_KEY, JSON.stringify(subSettings));
    } catch (_) {}

    // Also sync contacts
    syncContactsTwoWay({ silent: true });

    updateSyncBadge(`✓ Đã đồng bộ "${displayLabel}" (${displayClasses.length} lớp, ${rows.length} tiết khung)`, true);
    notifySubstituteFrame({ type: 'tkb-sync-reload', scheduleId: schId, goToBoard: opts.goToBoard !== false });
    return { ok: true, scheduleId: schId, classes: displayClasses.length, rows: rows.length };
  }

  function syncContactsTwoWay(options) {
    const opts = options || {};
    let mainContacts = { teacher: {}, class: {} };
    let subPhones = {};
    let subClasses = {};

    try {
      const rawMain = localStorage.getItem(MAIN_CONTACTS_KEY);
      if (rawMain) mainContacts = Object.assign({ teacher: {}, class: {} }, JSON.parse(rawMain));
    } catch (_) {}
    try {
      const rawSubP = localStorage.getItem(SUB_PHONES_KEY);
      if (rawSubP) subPhones = JSON.parse(rawSubP) || {};
    } catch (_) {}
    try {
      const rawSubC = localStorage.getItem(SUB_CLASS_CONTACTS_KEY);
      if (rawSubC) subClasses = JSON.parse(rawSubC) || {};
    } catch (_) {}

    if (!mainContacts.teacher) mainContacts.teacher = {};
    if (!mainContacts.class) mainContacts.class = {};
    // Kế thừa nếu bản cũ từng lưu nhầm dưới khóa số nhiều teachers/classes
    if (mainContacts.teachers && typeof mainContacts.teachers === 'object') {
      Object.keys(mainContacts.teachers).forEach((k) => {
        if (!mainContacts.teacher[k]) mainContacts.teacher[k] = mainContacts.teachers[k];
      });
      delete mainContacts.teachers;
    }
    if (mainContacts.classes && typeof mainContacts.classes === 'object') {
      Object.keys(mainContacts.classes).forEach((k) => {
        if (!mainContacts.class[k]) mainContacts.class[k] = mainContacts.classes[k];
      });
      delete mainContacts.classes;
    }

    let addedToMain = 0;
    let addedToSub = 0;

    // Build alias map (shortName <-> displayName / longName) from loaded FET state
    const teacherAliases = new Map();
    try {
      const appApi = window.__TKB_APP_BRIDGE__;
      const st = appApi && typeof appApi.getState === 'function' ? appApi.getState() : null;
      if (st && Array.isArray(st.teachersList)) {
        const resolver = appApi && typeof appApi.getResolver === 'function' ? appApi.getResolver() : null;
        st.teachersList.forEach((t) => {
          const raw = String((t && t.name) || '').trim();
          const disp = String((t && t.displayName) || (resolver ? resolver.teacher(raw) : '') || '').trim();
          const keys = Array.from(new Set([raw, disp].filter(Boolean)));
          keys.forEach((k) => teacherAliases.set(k, keys));
        });
      }
    } catch (_) {}

    // 1. Merge teacher phones: Main <-> Sub (resolving shortName <-> displayName aliases)
    Object.keys(mainContacts.teacher).forEach((name) => {
      const ph = cleanPhone((mainContacts.teacher[name] && mainContacts.teacher[name].zalo) || '');
      if (ph.length < 9) return;
      const aliases = teacherAliases.get(name) || [name];
      const targetKey = aliases[aliases.length - 1] || name;
      if (!subPhones[targetKey] && !aliases.some((a) => subPhones[a])) {
        subPhones[targetKey] = ph;
        addedToSub++;
      }
    });
    Object.keys(subPhones).forEach((name) => {
      const ph = cleanPhone(subPhones[name]);
      if (ph.length < 9) return;
      const aliases = teacherAliases.get(name) || [name];
      const hasMain = aliases.some((a) => mainContacts.teacher[a] && cleanPhone(mainContacts.teacher[a].zalo) === ph);
      if (!hasMain) {
        const targetMain = aliases.find((a) => mainContacts.teacher[a]) || aliases[0] || name;
        if (!mainContacts.teacher[targetMain]) mainContacts.teacher[targetMain] = { email: '', zalo: '', gender: '' };
        if (!mainContacts.teacher[targetMain].zalo) {
          mainContacts.teacher[targetMain].zalo = ph;
          addedToMain++;
        }
      }
    });

    // 2. Merge class contacts: Main <-> Sub
    Object.keys(mainContacts.class).forEach((cls) => {
      const c = mainContacts.class[cls] || {};
      const ph = cleanPhone(c.zalo || '');
      if (ph.length >= 9) {
        if (!subClasses[cls]) subClasses[cls] = { gvcn: '', phone: '' };
        if (!subClasses[cls].phone) {
          subClasses[cls].phone = ph;
          addedToSub++;
        }
      }
    });
    Object.keys(subClasses).forEach((cls) => {
      const c = subClasses[cls] || {};
      const ph = cleanPhone(c.phone || '');
      if (ph.length >= 9) {
        if (!mainContacts.class[cls]) mainContacts.class[cls] = { email: '', zalo: '', gender: '' };
        if (!mainContacts.class[cls].zalo) {
          mainContacts.class[cls].zalo = ph;
          addedToMain++;
        }
      }
    });

    try {
      localStorage.setItem(MAIN_CONTACTS_KEY, JSON.stringify(mainContacts));
      localStorage.setItem(SUB_PHONES_KEY, JSON.stringify(subPhones));
      localStorage.setItem(SUB_CLASS_CONTACTS_KEY, JSON.stringify(subClasses));
    } catch (_) {}

    if (window.SenderAssistant && typeof window.SenderAssistant.reloadContacts === 'function') {
      try { window.SenderAssistant.reloadContacts(); } catch (_) {}
    }

    notifySubstituteFrame({ type: 'tkb-sync-contacts' });

    if (!opts.silent && typeof window.showAppToast === 'function') {
      window.showAppToast(`✓ Đã đồng bộ danh bạ 2 chiều (+${addedToSub} sang Dạy thay, +${addedToMain} sang Gửi TKB)`);
    }
    return { addedToMain, addedToSub };
  }

  function exportAllStorageSnapshot() {
    const lsData = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('fet_') || k.startsWith('tkb_'))) {
          lsData[k] = localStorage.getItem(k);
        }
      }
    } catch (_) {}
    return lsData;
  }

  function restoreAllStorageSnapshot(lsData) {
    if (!lsData || typeof lsData !== 'object') return 0;
    let count = 0;
    Object.keys(lsData).forEach((k) => {
      if ((k.startsWith('fet_') || k.startsWith('tkb_')) && typeof lsData[k] === 'string') {
        try {
          localStorage.setItem(k, lsData[k]);
          count++;
        } catch (_) {}
      }
    });
    if (window.SenderAssistant && typeof window.SenderAssistant.reloadContacts === 'function') {
      try { window.SenderAssistant.reloadContacts(); } catch (_) {}
    }
    notifySubstituteFrame({ type: 'tkb-sync-reload', goToBoard: false });
    return count;
  }

  window.TKBBridge = {
    syncFetToSubstitute,
    syncContactsTwoWay,
    exportAllStorageSnapshot,
    restoreAllStorageSnapshot
  };
})();
