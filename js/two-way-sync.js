(function (global) {
  'use strict';

  const ENABLED_KEY = 'tkb_two_way_sync_enabled_v1';
  const STORE_KEY = 'tkb_tool_schedules_v2';
  const POLL_MS = 5000;
  const DAYS = ['HAI', 'BA', 'TƯ', 'NĂM', 'SÁU', 'BẢY'];
  const DAY_LABELS = { HAI: 'Thứ 2', BA: 'Thứ 3', TƯ: 'Thứ 4', NĂM: 'Thứ 5', SÁU: 'Thứ 6', BẢY: 'Thứ 7' };
  const SUPPORTED_KINDS = new Set(['sub', 'add', 'edit', 'swap', 'swapSession', 'swapPeriod', 'ontn', 'clear', 'bulkClear']);

  let lastMtimeMs = 0;
  let pushTimer = null;
  let isBusy = false;
  let isApplyingRemote = false;
  let pendingTombstones = new Map(); // syncId -> { syncId, updatedAt, weekNum }
  let cachedWeekRanges = [];

  function toIsoDate(s) {
    const str = String(s || '').trim();
    if (!str) return '';
    let m = str.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
    if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
    m = str.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
    if (m) return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
    return '';
  }

  function resolveWeekByDate(dateStr, ranges) {
    const iso = toIsoDate(dateStr);
    const list = Array.isArray(ranges) && ranges.length ? ranges : cachedWeekRanges;
    if (!iso || !list.length) return 0;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (r && r.startIso && r.endIso && iso >= r.startIso && iso <= r.endIso) return Number(r.weekNum) || 0;
    }
    return 0;
  }

  function isEnabled() {
    if (!(global.location && global.location.protocol && global.location.protocol.startsWith('http'))) return false;
    try { return localStorage.getItem(ENABLED_KEY) !== '0'; } catch (_) { return true; }
  }

  function setEnabled(flag) {
    try { localStorage.setItem(ENABLED_KEY, flag ? '1' : '0'); } catch (_) {}
    if (flag) pullNow(true);
  }

  function normTeacherStr(name) {
    return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function normDayToken(day) {
    const s = String(day || '').trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
      .replace(/^thu\s*/, '').trim();
    const map = { hai: '2', '2': '2', t2: '2', ba: '3', '3': '3', t3: '3', tu: '4', '4': '4', t4: '4', nam: '5', '5': '5', t5: '5', sau: '6', '6': '6', t6: '6', bay: '7', '7': '7', t7: '7' };
    return map[s] || s;
  }

  function addCanonPair(map, a, b) {
    const aNorm = normTeacherStr(a);
    const bNorm = normTeacherStr(b);
    if (!aNorm || !bNorm) return;
    const canon = bNorm.length >= aNorm.length ? bNorm : aNorm;
    map.set(aNorm, map.get(canon) || canon);
    map.set(bNorm, map.get(canon) || canon);
  }

  function buildTeacherCanonMap(store) {
    const map = new Map();
    if (store && store.items) {
      Object.keys(store.items).forEach((k) => {
        const sch = store.items[k];
        if (!sch) return;
        const dirs = [sch.teacherNames, sch.teacherFullNames];
        dirs.forEach((tn) => {
          if (!tn || typeof tn !== 'object') return;
          Object.keys(tn).forEach((shortK) => {
            addCanonPair(map, shortK, tn[shortK] || shortK);
          });
        });
      });
    }
    try {
      const bridge = global.__TKB_APP_BRIDGE__;
      const appSt = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
      const tList = (appSt && Array.isArray(appSt.teachersList)) ? appSt.teachersList : [];
      tList.forEach((t) => {
        if (!t) return;
        addCanonPair(map, t.name, t.displayName || t.name);
      });
    } catch (_) {}
    return map;
  }

  function canonicalTeacherKey(name, canonMap) {
    const n = normTeacherStr(name);
    if (!n) return '';
    if (canonMap && canonMap.has(n)) return canonMap.get(n);
    return n;
  }

  function makeSubSlotKey(weekNum, className, day, session, period, toTeacher, canonMap) {
    const wk = Number(weekNum) || 0;
    const cls = String(className || '').trim().toUpperCase().replace(/\s+/g, '');
    const d = normDayToken(day);
    const s = String(session || '').trim().toLowerCase().includes('chi') ? 'C' : 'S';
    const p = Number(period) || 0;
    const t = canonicalTeacherKey(toTeacher, canonMap);
    if (!wk || !cls || !d || !p || !t) return '';
    return `${wk}|${cls}|${d}|${s}|${p}|${t}`;
  }

  function genSyncId(prefix) {
    return `${prefix || 'aio'}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function slotIdxToSlot(slotIdx) {
    const idx = Number(slotIdx);
    if (!Number.isFinite(idx) || idx < 0) return null;
    if (idx < 30) return { day: DAYS[Math.floor(idx / 5)], session: 'Sáng', period: (idx % 5) + 1 };
    if (idx >= 35 && idx < 65) return { day: DAYS[Math.floor((idx - 35) / 5)], session: 'Chiều', period: ((idx - 35) % 5) + 1 };
    return null;
  }

  function slotToIdx(day, session, period) {
    const dI = DAYS.indexOf(String(day || '').trim().toUpperCase());
    const p = Number(period);
    if (dI < 0 || !Number.isFinite(p) || p < 1 || p > 5) return -1;
    const sLow = String(session || '').toLowerCase();
    const isAft = sLow.includes('chiều') || sLow.includes('chieu');
    return (isAft ? 35 : 0) + dI * 5 + (p - 1);
  }

  function parseCellVal(val) {
    const raw = String(val || '').trim();
    if (!raw) return null;
    // Strip trailing [GV dạy thay] marker if present
    const cleaned = raw.replace(/\s*\[[^\]]*dạy\s*thay[^\]]*\]\s*$/i, '').trim();
    const idx = cleaned.indexOf(' - ');
    if (idx > 0) return { subject: cleaned.slice(0, idx).trim(), teacher: cleaned.slice(idx + 3).trim() };
    const idx2 = cleaned.indexOf('-');
    if (idx2 > 0) return { subject: cleaned.slice(0, idx2).trim(), teacher: cleaned.slice(idx2 + 1).trim() };
    return { subject: cleaned, teacher: '' };
  }

  function readStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function getActiveEntry(store) {
    if (!store || !store.activeId || !store.items) return null;
    return store.items[store.activeId] || null;
  }

  function getActiveVersion(store) {
    const act = getActiveEntry(store);
    if (!act) return null;
    if (Array.isArray(act.versions) && act.versions.length) {
      return act.versions[act.versions.length - 1];
    }
    return act;
  }

  function inferWeekNum(act, ver, itemMeta, ranges) {
    const rList = Array.isArray(ranges) && ranges.length ? ranges : cachedWeekRanges;
    // 1) Prefer exact date range match (applyDate / weekStart / date)
    if (itemMeta) {
      const byMeta = resolveWeekByDate(itemMeta.weekStart || itemMeta.date, rList);
      if (byMeta > 0) return byMeta;
    }
    if (ver) {
      const byVerDate = resolveWeekByDate(ver.weekStart || ver.startDate || ver.date || ver.name || ver.label, rList);
      if (byVerDate > 0) return byVerDate;
    }
    if (act) {
      const byActDate = resolveWeekByDate(act.weekStart || act.startDate || act.applyDate || act.effectiveDate || act.name, rList);
      if (byActDate > 0) return byActDate;
    }
    // 2) Explicit numeric weekNum
    if (ver && Number(ver.weekNum) > 0) return Number(ver.weekNum);
    if (act && Number(act.weekNum) > 0) return Number(act.weekNum);
    // 3) Fallback regex (ignore dd/mm dates like "Tuần 21/12")
    const hay = `${(act && (act.name || act.label || '')) || ''} ${(ver && (ver.name || ver.label || '')) || ''}`;
    const m = hay.match(/\btu[ầa]n\s*(\d{1,2})(?!\s*\/)\b/i) || hay.match(/\bl[ầa]n\s*(\d{1,2})(?!\s*\/)\b/i);
    if (m) return Number(m[1]);
    return 0;
  }

  function planEntryToSyncItem(p, activeWeekNum) {
    if (!p || !p.action) return null;
    const a = p.action;
    const kind = String(a.type || '').trim();
    if (!SUPPORTED_KINDS.has(kind)) return null;
    const meta = p.meta || (p.meta = {});
    if (!meta.syncId) {
      meta.syncId = String(meta.sourceId || genSyncId('aio_' + kind));
    }
    if (!meta.sourceId) meta.sourceId = meta.syncId;
    const updatedAt = Number(meta.updatedAt) || Date.now();
    meta.updatedAt = updatedAt;

    const day = a.day || (a.a && a.a.day) || meta.day || '';
    const session = a.session || (a.a && a.a.session) || meta.session || '';
    const period = Number(a.period || (a.a && a.a.period) || meta.period || 0);
    const sIdx = slotToIdx(day, session, period);
    const tIdx = a.b ? slotToIdx(a.b.day, a.b.session, a.b.period) : -1;
    const dateIso = toIsoDate(meta.date || '');
    const weekStartIso = toIsoDate(meta.weekStart || '');
    const byDate = resolveWeekByDate(weekStartIso || dateIso, cachedWeekRanges);
    const weekNum = byDate > 0 ? byDate : ((Number(activeWeekNum) > 0) ? Number(activeWeekNum) : (Number(meta.weekNum) || 0));

    const resolvedToTeacher = String(a.toTeacher || a.teacher || meta.toTeacher || '').trim();
    const resolvedSubject = String(a.subject || meta.subject || '').trim();
    const resolvedNewVal = String(meta.newVal || '').trim()
      || ((kind === 'add' || kind === 'ontn') && (resolvedSubject || resolvedToTeacher)
        ? `${resolvedSubject}${resolvedSubject && resolvedToTeacher ? ' - ' : ''}${resolvedToTeacher}`.trim()
        : '');

    return {
      syncId: String(meta.syncId),
      source: meta.source === 'tiendo-gioday' ? 'tiendo' : 'allinone',
      updatedAt,
      deleted: false,
      weekNum,
      date: dateIso,
      weekStart: weekStartIso,
      kind,
      className: String(a.className || meta.className || ''),
      classes: Array.isArray(a.classes) ? a.classes.slice() : (Array.isArray(meta.classes) ? meta.classes.slice() : []),
      day: String(day),
      session: String(session),
      period,
      slotIdx: sIdx,
      targetSlotIdx: tIdx,
      a: a.a ? { day: a.a.day, session: a.a.session, period: Number(a.a.period || 0) } : null,
      b: a.b ? { day: a.b.day, session: a.b.session, period: Number(a.b.period || 0) } : null,
      fromTeacher: String(meta.fromTeacher || a.fromTeacher || ''),
      toTeacher: resolvedToTeacher,
      subject: resolvedSubject,
      origSubject: String(meta.origSubject || ''),
      oldVal: String(meta.oldVal || ''),
      newVal: resolvedNewVal,
      deltaHours: meta.deltaHours != null ? Number(meta.deltaHours) : null,
      isTab6Sub: Boolean(meta.isTab6Sub || kind === 'sub'),
      bulkSwapPairs: Array.isArray(meta.bulkSwapPairs) ? meta.bulkSwapPairs.slice() : null,
      swapSnapshots: Array.isArray(meta.swapSnapshots) ? meta.swapSnapshots.slice() : null,
      actionLabel: String(meta.kind || ''),
      text: String(p.text || ''),
      note: String(meta.note || '')
    };
  }

  function syncItemToPlanEntry(it) {
    if (!it || !it.syncId || it.deleted) return null;
    const sA = (it.a && it.a.day) ? it.a : (it.day ? { day: it.day, session: it.session, period: Number(it.period || 0) } : slotIdxToSlot(it.slotIdx));
    const sB = (it.b && it.b.day) ? it.b : slotIdxToSlot(it.targetSlotIdx);
    const kind = String(it.kind || 'sub');
    const parsedOld = parseCellVal(it.oldVal);
    const parsedNew = parseCellVal(it.newVal);
    const subject = it.subject || (parsedNew && parsedNew.subject) || (parsedOld && parsedOld.subject) || '';
    const origSubject = it.origSubject || (parsedOld && parsedOld.subject) || '';
    const fromTeacher = it.fromTeacher || (parsedOld && parsedOld.teacher) || '';
    const toTeacher = it.toTeacher || (parsedNew && parsedNew.teacher) || '';

    const kindLabelMap = {
      sub: 'Dạy thay',
      add: 'Học bù',
      edit: 'Sửa tiết',
      swap: 'Đổi giờ',
      swapSession: 'Đổi buổi',
      swapPeriod: 'Đổi tiết đồng loạt',
      ontn: 'Ôn tốt nghiệp',
      clear: 'Báo nghỉ tiết',
      bulkClear: 'Xóa/Nghỉ hàng loạt'
    };

    const meta = {
      kind: it.actionLabel || kindLabelMap[kind] || 'Thay đổi TKB',
      source: it.source === 'allinone' ? 'allinone' : 'tiendo-gioday',
      sourceId: String(it.syncId),
      syncId: String(it.syncId),
      updatedAt: Number(it.updatedAt) || Date.now(),
      weekNum: Number(it.weekNum) || 0,
      className: it.className || '',
      classes: Array.isArray(it.classes) ? it.classes.slice() : [],
      fromTeacher,
      toTeacher,
      subject,
      origSubject,
      oldVal: it.oldVal || '',
      newVal: it.newVal || '',
      deltaHours: it.deltaHours != null ? Number(it.deltaHours) : null,
      isTab6Sub: Boolean(it.isTab6Sub),
      bulkSwapPairs: Array.isArray(it.bulkSwapPairs) ? it.bulkSwapPairs.slice() : null,
      swapSnapshots: Array.isArray(it.swapSnapshots) ? it.swapSnapshots.slice() : null,
      note: it.note || ''
    };

    if ((kind === 'swapSession' || kind === 'swapPeriod') && sA && sB) {
      const aTxt = kind === 'swapPeriod'
        ? `${DAY_LABELS[sA.day] || sA.day} ${sA.session} T${sA.period}`
        : `${DAY_LABELS[sA.day] || sA.day} ${sA.session}`;
      const bTxt = kind === 'swapPeriod'
        ? `${DAY_LABELS[sB.day] || sB.day} ${sB.session} T${sB.period}`
        : `${DAY_LABELS[sB.day] || sB.day} ${sB.session}`;
      const classes = Array.isArray(it.classes) ? it.classes : [];
      const aObj = kind === 'swapPeriod' ? sA : { day: sA.day, session: sA.session };
      const bObj = kind === 'swapPeriod' ? sB : { day: sB.day, session: sB.session };
      return {
        text: it.text || `${kind === 'swapPeriod' ? 'Đổi tiết đồng loạt' : 'Đổi buổi'}: ${aTxt} ⇄ ${bTxt}`,
        meta: Object.assign(meta, { type: kind, a: aTxt, b: bTxt, aObj, bObj }),
        action: { type: kind, a: aObj, b: bObj, classes }
      };
    }

    if (kind === 'swap' && sA && sB) {
      const aTxt = `${DAY_LABELS[sA.day] || sA.day} ${sA.session} T${sA.period}`;
      const bTxt = `${DAY_LABELS[sB.day] || sB.day} ${sB.session} T${sB.period}`;
      return {
        text: it.text || `Đổi giờ ${it.className}: ${aTxt} ⇄ ${bTxt}`,
        meta: Object.assign(meta, { day: sA.day, session: sA.session, period: sA.period, a: aTxt, b: bTxt }),
        action: { type: 'swap', className: it.className || '', a: sA, b: sB }
      };
    }

    if (kind === 'ontn' && sA) {
      return {
        text: it.text || `Ôn TN ${it.className} ${DAY_LABELS[sA.day] || sA.day} ${sA.session} T${sA.period}: ${subject} (${toTeacher})`,
        meta: Object.assign(meta, { day: sA.day, session: sA.session, period: sA.period }),
        action: { type: 'ontn', className: it.className || '', day: sA.day, session: sA.session, period: Number(sA.period), subject, toTeacher }
      };
    }

    if (kind === 'add' && sA) {
      return {
        text: it.text || `Học bù ${it.className} ${DAY_LABELS[sA.day] || sA.day} ${sA.session} T${sA.period}: ${subject} (${toTeacher})`,
        meta: Object.assign(meta, { day: sA.day, session: sA.session, period: sA.period }),
        action: { type: 'add', className: it.className || '', day: sA.day, session: sA.session, period: Number(sA.period), subject, toTeacher }
      };
    }

    if (kind === 'edit' && sA) {
      return {
        text: it.text || `Sửa tiết ${it.className} ${DAY_LABELS[sA.day] || sA.day} ${sA.session} T${sA.period}: ${it.oldVal || 'Trống'} → ${it.newVal || subject}`,
        meta: Object.assign(meta, { day: sA.day, session: sA.session, period: sA.period }),
        action: { type: 'edit', className: it.className || '', day: sA.day, session: sA.session, period: Number(sA.period), subject, toTeacher, oldVal: it.oldVal || '', newVal: it.newVal || '' }
      };
    }

    if ((kind === 'clear' || kind === 'bulkClear')) {
      return {
        text: it.text || `${kind === 'bulkClear' ? 'Xóa/Nghỉ hàng loạt' : 'Báo nghỉ tiết'} ${it.className || ''}${sA ? ` ${DAY_LABELS[sA.day] || sA.day} ${sA.session} T${sA.period}` : ''}: ${it.oldVal || it.note || ''}`,
        meta: Object.assign(meta, sA ? { day: sA.day, session: sA.session, period: sA.period } : {}),
        action: { type: kind, className: it.className || '', day: sA ? sA.day : '', session: sA ? sA.session : '', period: sA ? Number(sA.period) : 0, subject: origSubject, oldVal: it.oldVal || '' }
      };
    }

    if (kind === 'sub' && sA) {
      return {
        text: it.text || `Dạy thay ${it.className} ${DAY_LABELS[sA.day] || sA.day} ${sA.session} T${sA.period}: ${fromTeacher || '?'} → ${toTeacher || '?'}`,
        meta: Object.assign(meta, { day: sA.day, session: sA.session, period: sA.period }),
        action: { type: 'sub', className: it.className || '', day: sA.day, session: sA.session, period: Number(sA.period), subject: origSubject || subject, toTeacher }
      };
    }

    return null;
  }

  function refreshAllViews(count) {
    try {
      const sf = document.getElementById('substituteFrame');
      if (sf && sf.contentWindow && typeof sf.contentWindow.SubReloadFromSync === 'function') {
        sf.contentWindow.SubReloadFromSync();
      }
    } catch (_) {}
    try { if (global.TodaySummary && typeof global.TodaySummary.refreshHomeCard === 'function') global.TodaySummary.refreshHomeCard(); } catch (_) {}
    try { if (typeof global.dispatchEvent === 'function') global.dispatchEvent(new CustomEvent('tkb-sub-log-applied-changed')); } catch (_) {}
    try { if (global.CloudSync && typeof global.CloudSync.markDirty === 'function') global.CloudSync.markDirty(); } catch (_) {}
    try {
      if (count > 0 && typeof global.showAppToast === 'function') {
        global.showAppToast(`✓ Đã tự đồng bộ ${count} thay đổi TKB từ Tiến độ GD!`);
      }
    } catch (_) {}
  }

  function recordTombstones(syncIds, weekNum) {
    if (!Array.isArray(syncIds) || !syncIds.length) return;
    const now = Date.now();
    syncIds.forEach((raw) => {
      const sid = String(raw || '').trim();
      if (!sid) return;
      pendingTombstones.set(sid, { syncId: sid, updatedAt: now, weekNum: Number(weekNum) || 0, deleted: true, source: 'allinone' });
    });
    schedulePush();
  }

  async function pullNow(force) {
    if (!isEnabled() || isBusy) return;
    isBusy = true;
    try {
      const resp = await fetch('/__read-sync-bridge', { cache: 'no-store' });
      if (!resp.ok) return;
      const json = await resp.json();
      if (!json || !json.ok || !json.exists || !json.data) return;
      if (!force && json.mtimeMs && json.mtimeMs === lastMtimeMs) return;
      lastMtimeMs = json.mtimeMs || Date.now();

      if (Array.isArray(json.data.weekRanges)) cachedWeekRanges = json.data.weekRanges;
      const store = readStore();
      let applied = 0;

      // Đồng bộ 2 chiều #1 (Tên chuẩn GV & Tổ), #2 (GV vắng tuần), #3 (giữ bản mới nhất đơn báo nghỉ Web), #4 (Báo giảng PPCT)
      if (applyRemoteTeacherDirectory(json.data.teacherDirectory, store)) applied++;
      if (applyRemoteWeeklyAbsences(json.data.weeklyAbsences, store, cachedWeekRanges)) applied++;
      if (json.data.webLeaves && typeof json.data.webLeaves === 'object') {
        try { localStorage.setItem('tkb_synced_web_leaves_v1', JSON.stringify(json.data.webLeaves)); } catch (_) {}
      }
      if (json.data.baoGiang && json.data.baoGiang.teachers && typeof json.data.baoGiang.teachers === 'object') {
        try {
          const nextBgStr = JSON.stringify(json.data.baoGiang);
          const prevBgStr = localStorage.getItem('fet_baogiang_sync_v1') || '';
          if (nextBgStr !== prevBgStr) {
            localStorage.setItem('fet_baogiang_sync_v1', nextBgStr);
            const teaCnt = Object.keys(json.data.baoGiang.teachers).length;
            if (global.CloudSync && typeof global.CloudSync.markDirty === 'function') global.CloudSync.markDirty();
            if (global.TodaySummary && typeof global.TodaySummary.renderHomeCard === 'function') global.TodaySummary.renderHomeCard();
            if (typeof global.showAppToast === 'function' && teaCnt > 0) {
              global.showAppToast(`✓ Đã nhận Lịch báo giảng (${teaCnt} GV) — đang tự đẩy lên Cloud...`);
            }
            // Tự động đẩy ngầm lên Cloud trên PC để điện thoại nhận đủ GV mới ngay lập tức
            if (global.__FET_DESKTOP_BRIDGE__ && global.CloudSync && typeof global.CloudSync.loadCfg === 'function' && typeof global.CloudSync.push === 'function') {
              const cCfg = global.CloudSync.loadCfg();
              if (cCfg && cCfg.apiUrl && cCfg.secret) {
                if (global.__bgAutoCloudPushTimer) clearTimeout(global.__bgAutoCloudPushTimer);
                global.__bgAutoCloudPushTimer = setTimeout(() => {
                  try { global.CloudSync.push(false); } catch (_) {}
                }, 900);
              }
            }
          }
        } catch (_) {}
      }

      const bridgeItems = Array.isArray(json.data.items) ? json.data.items : [];
      if (!bridgeItems.length) {
        if (applied > 0) {
          isApplyingRemote = true;
          try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } finally { isApplyingRemote = false; }
          try {
            const sf = document.getElementById('substituteFrame');
            if (sf && sf.contentWindow && typeof sf.contentWindow.SubReloadFromSync === 'function') {
              sf.contentWindow.SubReloadFromSync();
            }
          } catch (_) {}
        }
        return;
      }

      if (consolidateByWeek(store, cachedWeekRanges, bridgeItems)) {
        applied++;
      }
      const act = getActiveEntry(store);
      const activeVer = getActiveVersion(store);
      if (!activeVer) return;
      if (!Array.isArray(activeVer.plan)) activeVer.plan = [];
      const activeWeekNum = inferWeekNum(act, activeVer);

      const bySyncId = new Map();
      const bySubSlot = new Map();
      const teacherCanonMap = buildTeacherCanonMap(store);
      // Quét TẤT CẢ các đợt (versions) của bộ TKB đang mở để chống lặp xuyên đợt
      const allVers = (act && Array.isArray(act.versions)) ? act.versions : [activeVer];
      allVers.forEach((v) => {
        if (!v || !Array.isArray(v.plan)) return;
        v.plan.forEach((p, idx) => {
          const sid = p && p.meta && (p.meta.syncId || p.meta.sourceId);
          if (sid) bySyncId.set(String(sid), { v, p, idx });
          if (p && p.action && (p.action.type === 'sub' || p.action.type === 'edit')) {
            const sk = makeSubSlotKey(
              inferWeekNum(act, v, p.meta, cachedWeekRanges),
              p.action.className || (p.meta && p.meta.className),
              p.action.day || (p.meta && p.meta.day),
              p.action.session || (p.meta && p.meta.session),
              p.action.period || (p.meta && p.meta.period),
              p.action.toTeacher || (p.meta && p.meta.toTeacher),
              teacherCanonMap
            );
            if (sk) bySubSlot.set(sk, { v, p, idx });
          }
        });
      });

      const toRemove = new Set();

      function findOrCreateTargetVer(itemWeek) {
        if (!itemWeek || itemWeek <= 0) return null;
        const wkId = `wk_${itemWeek}`;
        let match = allVers.find((v) => v && (v.id === wkId || inferWeekNum(act, v, null, cachedWeekRanges) === itemWeek));
        if (match) {
          if (!Array.isArray(match.plan)) match.plan = [];
          return match;
        }
        const r = (cachedWeekRanges || []).find((x) => x && Number(x.weekNum) === itemWeek);
        const wkStart = r && r.startIso ? r.startIso : '';
        const ddmm = wkStart ? `${wkStart.slice(8, 10)}/${wkStart.slice(5, 7)}/${wkStart.slice(0, 4)}` : '';
        const verObj = {
          id: wkId,
          name: `Tuần ${itemWeek}${ddmm ? ` (${ddmm})` : ''}`,
          createdAt: new Date().toLocaleDateString('vi-VN'),
          source: 'week',
          weekStart: wkStart,
          weekNum: itemWeek,
          plan: [],
          absences: []
        };
        if (!Array.isArray(act.versions)) act.versions = [];
        act.versions.push(verObj);
        allVers.push(verObj);
        return verObj;
      }

      bridgeItems.forEach((it) => {
        if (!it || !it.syncId) return;
        const sid = String(it.syncId);
        const itemWeek = Number(it.weekNum) || 0;
        // Chỉ bỏ qua nếu không có weekNum; còn có weekNum sẽ vào đúng bucket riêng wk_<N> (không gộp chéo tuần)
        if (!itemWeek && !activeWeekNum) return;

        const existing = bySyncId.get(sid);
        const remoteTs = Number(it.updatedAt) || 0;
        if (existing) {
          const localTs = Number(existing.p.meta && existing.p.meta.updatedAt) || 0;
          if (remoteTs > localTs) {
            if (it.deleted) {
              toRemove.add(sid);
              applied++;
            } else {
              const converted = syncItemToPlanEntry(it);
              if (converted) {
                existing.v.plan[existing.idx] = converted;
                bySyncId.set(sid, { v: existing.v, p: converted, idx: existing.idx });
                applied++;
              }
            }
          }
        } else if (!it.deleted) {
          const effWeek = itemWeek || activeWeekNum;
          if (!effWeek) return;
          const targetVer = findOrCreateTargetVer(effWeek);
          if (!targetVer) return;
          const sk = (it.kind === 'sub' || it.kind === 'edit')
            ? makeSubSlotKey(effWeek, it.className, it.day || (it.a && it.a.day), it.session || (it.a && it.a.session), it.period || (it.a && it.a.period), it.toTeacher, teacherCanonMap)
            : '';
          if (sk && bySubSlot.has(sk)) return; // Đã tồn tại ở 1 đợt khác (khớp tên ngắn/dài chuẩn)
          const converted = syncItemToPlanEntry(it);
          if (converted) {
            targetVer.plan.push(converted);
            bySyncId.set(sid, { v: targetVer, p: converted, idx: targetVer.plan.length - 1 });
            if (sk) bySubSlot.set(sk, { v: targetVer, p: converted, idx: targetVer.plan.length - 1 });
            applied++;
          }
        }
      });

      if (toRemove.size > 0) {
        allVers.forEach((v) => {
          if (!v || !Array.isArray(v.plan)) return;
          v.plan = v.plan.filter((p) => {
            const sid = p && p.meta && (p.meta.syncId || p.meta.sourceId);
            return !(sid && toRemove.has(String(sid)));
          });
        });
      }

      if (applied > 0) {
        isApplyingRemote = true;
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify(store));
        } finally {
          isApplyingRemote = false;
        }
        refreshAllViews(applied);
      }
    } catch (_) {}
    finally {
      isBusy = false;
    }
  }

  async function pushNow() {
    if (!isEnabled() || isApplyingRemote || isBusy) return;
    isBusy = true;
    try {
      const store = readStore();
      const act = getActiveEntry(store);
      const activeVer = getActiveVersion(store);
      const activeWeekNum = inferWeekNum(act, activeVer);

      const curResp = await fetch('/__read-sync-bridge', { cache: 'no-store' });
      const curJson = curResp.ok ? await curResp.json() : null;
      const remoteRanges = (curJson && curJson.ok && curJson.data && Array.isArray(curJson.data.weekRanges)) ? curJson.data.weekRanges : [];
      if (remoteRanges.length) cachedWeekRanges = remoteRanges;
      const remoteItems = (curJson && curJson.ok && curJson.data && Array.isArray(curJson.data.items))
        ? curJson.data.items
        : [];
      let changed = false;
      let mutatedLocal = false;
      if (consolidateByWeek(store, cachedWeekRanges, remoteItems)) {
        mutatedLocal = true;
      }
      const merged = new Map();
      remoteItems.forEach((it) => { if (it && it.syncId) merged.set(String(it.syncId), it); });

      const now = Date.now();

      if (store && store.items && typeof store.items === 'object') {
        Object.keys(store.items).forEach((schId) => {
          const sch = store.items[schId];
          if (!sch) return;
          const vers = Array.isArray(sch.versions) && sch.versions.length ? sch.versions : [sch];
          vers.forEach((ver) => {
            if (!ver || !Array.isArray(ver.plan)) return;
            const schWeek = inferWeekNum(sch, ver, null, cachedWeekRanges);
            ver.plan.forEach((p) => {
              if (!p || !p.action) return;
              const hadSyncId = Boolean(p.meta && p.meta.syncId);
              const itemWeek = inferWeekNum(sch, ver, p.meta, cachedWeekRanges) || schWeek;
              const item = planEntryToSyncItem(p, itemWeek);
              if (!item) return;
              if (!hadSyncId) mutatedLocal = true;
              const prev = merged.get(item.syncId);
              if (!prev || Number(item.updatedAt) > Number(prev.updatedAt || 0)) {
                const safeItem = prev ? Object.assign({}, item, {
                  newVal: item.newVal || prev.newVal || '',
                  oldVal: item.oldVal || prev.oldVal || '',
                  bulkSwapPairs: (Array.isArray(item.bulkSwapPairs) && item.bulkSwapPairs.length) ? item.bulkSwapPairs : (prev.bulkSwapPairs || null),
                  swapSnapshots: (Array.isArray(item.swapSnapshots) && item.swapSnapshots.length) ? item.swapSnapshots : (prev.swapSnapshots || null)
                }) : item;
                merged.set(item.syncId, safeItem);
                changed = true;
              }
            });
          });
        });
      }

      if (pendingTombstones.size > 0) {
        pendingTombstones.forEach((tb, sid) => {
          const prev = merged.get(sid);
          if (!prev || Number(tb.updatedAt) >= Number(prev.updatedAt || 0)) {
            merged.set(sid, Object.assign({}, prev || {}, tb));
            changed = true;
          }
        });
        pendingTombstones.clear();
      }

      // Khử trùng theo ô tiết (tuần | lớp | thứ | buổi | tiết) trước khi ghi cầu nối:
      // ưu tiên giữ bản gốc TienDo (sw_*) > AllInOne (aio_*) > Sổ Web (sublog_*), cùng hạng giữ bản mới nhất.
      const slotWinner = new Map();
      const itemPriority = (it) => {
        const sid = String((it && it.syncId) || '');
        if (sid.startsWith('sw_')) return 3;
        if (sid.startsWith('sublog_')) return 1;
        return 2;
      };
      const slotDedupeKey = (it) => {
        if (!it || it.deleted) return '';
        const kind = String(it.kind || '');
        if (kind !== 'sub' && kind !== 'edit' && !it.isTab6Sub) return '';
        const wk = Number(it.weekNum) || 0;
        const cls = String(it.className || '').trim().toUpperCase().replace(/\s+/g, '');
        let d = it.day || (it.a && it.a.day) || '';
        let sess = it.session || (it.a && it.a.session) || '';
        let per = Number(it.period || (it.a && it.a.period) || 0);
        if ((!d || !per) && Number(it.slotIdx) >= 0) {
          const sl = slotIdxToSlot(it.slotIdx);
          if (sl) { d = d || sl.day; sess = sess || sl.session; per = per || sl.period; }
        }
        const dTok = normDayToken(d);
        const sTok = String(sess || '').toLowerCase().includes('chi') ? 'C' : 'S';
        if (!wk || !cls || !dTok || !per) return '';
        return `${wk}|${cls}|${dTok}|${sTok}|${per}`;
      };
      Array.from(merged.values()).forEach((it) => {
        const sk = slotDedupeKey(it);
        if (!sk) return;
        const prev = slotWinner.get(sk);
        if (!prev) { slotWinner.set(sk, it); return; }
        const pCur = itemPriority(it);
        const pPrev = itemPriority(prev);
        const keepCur = pCur > pPrev || (pCur === pPrev && Number(it.updatedAt || 0) >= Number(prev.updatedAt || 0));
        const loser = keepCur ? prev : it;
        const winner = keepCur ? it : prev;
        slotWinner.set(sk, winner);
        if (!loser.deleted) {
          merged.set(String(loser.syncId), Object.assign({}, loser, { deleted: true, updatedAt: now }));
          changed = true;
        }
      });

      if (mutatedLocal && store) {
        isApplyingRemote = true;
        try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } finally { isApplyingRemote = false; }
        try {
          const sf = document.getElementById('substituteFrame');
          if (sf && sf.contentWindow && typeof sf.contentWindow.SubReloadFromSync === 'function') {
            sf.contentWindow.SubReloadFromSync();
          }
        } catch (_) {}
      }

      // Gộp #1 Tên chuẩn GV & Tổ, #2 GV vắng tuần, #3 Đơn báo nghỉ Web đã duyệt
      const remoteData = (curJson && curJson.ok && curJson.data) ? curJson.data : {};
      const dirRes = mergeTeacherDirectory(remoteData.teacherDirectory, collectLocalTeacherDirectory(store), now);
      const absRes = mergeWeeklyAbsences(remoteData.weeklyAbsences, collectLocalWeeklyAbsences(store, cachedWeekRanges), now);
      const webLeavesPayload = await collectLocalWebLeaves(remoteData.webLeaves, now);
      if (dirRes.changed || absRes.changed || webLeavesPayload.changed) changed = true;

      if (!changed) return;
      let preservedBaoGiang = remoteData.baoGiang || null;
      if (!preservedBaoGiang) {
        try {
          const rawBg = localStorage.getItem('fet_baogiang_sync_v1');
          if (rawBg) preservedBaoGiang = JSON.parse(rawBg);
        } catch (_) {}
      }

      const payload = {
        schema: 'tkb-two-way-sync-v2',
        updatedAt: now,
        weekRanges: cachedWeekRanges,
        items: Array.from(merged.values()),
        teacherDirectory: dirRes.data,
        weeklyAbsences: absRes.data,
        webLeaves: webLeavesPayload.data,
        baoGiang: preservedBaoGiang
      };
      const wr = await fetch('/__write-sync-bridge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json;charset=UTF-8' },
        body: JSON.stringify(payload)
      });
      if (wr.ok) {
        const wj = await wr.json();
        if (wj && wj.mtimeMs) lastMtimeMs = wj.mtimeMs;
      }
    } catch (_) {}
    finally {
      isBusy = false;
    }
  }

  function schedulePush() {
    if (!isEnabled() || isApplyingRemote) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushTimer = null; pushNow(); }, 900);
  }

  function clearTombstones(syncIds) {
    if (!Array.isArray(syncIds) || !syncIds.length) return;
    syncIds.forEach((raw) => {
      const sid = String(raw || '').trim();
      if (sid) pendingTombstones.delete(sid);
    });
  }

  // Gộp toàn bộ đợt phân công về đúng 1 Tuần = 1 Đợt duy nhất DỰA THEO NGÀY THÁNG & BRIDGE
  function consolidateByWeek(storeOpt, rangesOpt, bridgeItemsOpt) {
    let store = storeOpt;
    let shouldSave = false;
    if (!store) {
      try { store = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (_) { store = null; }
      shouldSave = true;
    }
    if (!store || !store.items || typeof store.items !== 'object') return false;
    const ranges = Array.isArray(rangesOpt) && rangesOpt.length ? rangesOpt : cachedWeekRanges;
    const bridgeItems = Array.isArray(bridgeItemsOpt) ? bridgeItemsOpt : [];
    // Không bao giờ gộp mù khi chưa có bảng weekRanges từ TienDo / bridge
    if ((!ranges || !ranges.length) && !bridgeItems.length) return false;
    const bridgeWeekBySyncId = new Map();
    const bridgeDeletedTs = new Map();
    bridgeItems.forEach((it) => {
      if (!it || !it.syncId) return;
      const sid = String(it.syncId);
      if (Number(it.weekNum) > 0) bridgeWeekBySyncId.set(sid, Number(it.weekNum));
      if (it.deleted) bridgeDeletedTs.set(sid, Number(it.updatedAt) || 0);
    });
    const canonMap = buildTeacherCanonMap(store);
    let changed = false;

    Object.keys(store.items).forEach((schKey) => {
      const sch = store.items[schKey];
      if (!sch || !Array.isArray(sch.versions) || sch.versions.length === 0) return;
      const buckets = new Map(); // wkKey -> { wkNum, wkStart, name, plan, absences, seenSync, seenSub, seenSwap }
      const getBucket = (wkNum, fallbackVer) => {
        const key = wkNum > 0 ? `wk_${wkNum}` : 'wk_0';
        if (!buckets.has(key)) {
          const r = wkNum > 0 ? (ranges || []).find((x) => x && Number(x.weekNum) === wkNum) : null;
          const wkStart = (r && r.startIso) || (fallbackVer && fallbackVer.weekStart) || '';
          const ddmm = wkStart && wkStart.length >= 10 ? `${wkStart.slice(8, 10)}/${wkStart.slice(5, 7)}/${wkStart.slice(0, 4)}` : '';
          buckets.set(key, {
            id: key,
            wkNum: wkNum || 0,
            wkStart,
            name: wkNum > 0 ? `Tuần ${wkNum}${ddmm ? ` (${ddmm})` : ''}` : 'Chưa rõ tuần',
            plan: [],
            absences: [],
            seenSync: new Map(),
            seenSub: new Map(),
            seenSubSlot: new Map(),
            seenSwap: new Set(),
            seenAbs: new Set()
          });
        }
        return buckets.get(key);
      };

      const schWeek = inferWeekNum(sch, null, null, ranges);
      sch.versions.forEach((v) => {
        if (!v) return;
        const vWk = inferWeekNum(sch, v, null, ranges) || schWeek || 0;
        (Array.isArray(v.plan) ? v.plan : []).forEach((p) => {
          if (!p || !p.action) return;
          const sid = String((p.meta && (p.meta.syncId || p.meta.sourceId)) || '');
          const curTs = Number(p.meta && p.meta.updatedAt) || 0;
          // Loại bỏ các bản sao đã được tombstone (deleted: true) trong Dong Bo Day Thay.json
          if (sid && bridgeDeletedTs.has(sid) && curTs <= bridgeDeletedTs.get(sid)) return;
          // Ưu tiên 1: weekNum chuẩn từ Dong Bo Day Thay.json (chống gộp nhầm tuần!)
          // Ưu tiên 2: khớp ngày tháng trong meta/text với weekRanges
          // Ưu tiên 3: meta.weekNum -> version week -> schedule week
          const byBridge = (sid && bridgeWeekBySyncId.has(sid)) ? bridgeWeekBySyncId.get(sid) : 0;
          const byTextDate = resolveWeekByDate((p.meta && (p.meta.weekStart || p.meta.date)) || p.text || '', ranges);
          const byMetaNum = (p.meta && Number(p.meta.weekNum) > 0) ? Number(p.meta.weekNum) : 0;
          const pWk = byBridge || byTextDate || byMetaNum || vWk || 0;
          const bk = getBucket(pWk, v);
          if (sid && bk.seenSync.has(sid)) {
            const prevIdx = bk.seenSync.get(sid);
            const prevTs = Number(bk.plan[prevIdx].meta && bk.plan[prevIdx].meta.updatedAt) || 0;
            if (curTs >= prevTs) bk.plan[prevIdx] = p;
            return;
          }
          if (p.action.type === 'sub' || p.action.type === 'edit' || p.action.type === 'add') {
            const clsU = String(p.action.className || (p.meta && p.meta.className) || '').trim().toUpperCase().replace(/\s+/g, '');
            const dTok = normDayToken(p.action.day || (p.meta && p.meta.day));
            const sTok = String(p.action.session || (p.meta && p.meta.session) || '').toLowerCase().includes('chi') ? 'C' : 'S';
            const pTok = Number(p.action.period || (p.meta && p.meta.period)) || 0;
            const slotKey = (pWk > 0 && clsU && dTok && pTok > 0) ? `${p.action.type}|${pWk}|${clsU}|${dTok}|${sTok}|${pTok}` : '';
            if (slotKey && bk.seenSubSlot.has(slotKey)) {
              const prevIdx = bk.seenSubSlot.get(slotKey);
              const prevTs = Number(bk.plan[prevIdx].meta && bk.plan[prevIdx].meta.updatedAt) || 0;
              if (curTs > prevTs) bk.plan[prevIdx] = p;
              return;
            }
            if (slotKey) bk.seenSubSlot.set(slotKey, bk.plan.length);
          }
          if (p.action.type === 'sub' || p.action.type === 'edit') {
            const sk = makeSubSlotKey(
              pWk,
              p.action.className || (p.meta && p.meta.className),
              p.action.day || (p.meta && p.meta.day),
              p.action.session || (p.meta && p.meta.session),
              p.action.period || (p.meta && p.meta.period),
              p.action.toTeacher || (p.meta && p.meta.toTeacher),
              canonMap
            );
            if (sk && bk.seenSub.has(sk)) return;
            if (sk) bk.seenSub.set(sk, bk.plan.length);
          } else if (p.action.type === 'swapSession' && p.action.a && p.action.b) {
            const p1 = `${normDayToken(p.action.a.day)}:${String(p.action.a.session || '').toLowerCase().includes('chi') ? 'C' : 'S'}`;
            const p2 = `${normDayToken(p.action.b.day)}:${String(p.action.b.session || '').toLowerCase().includes('chi') ? 'C' : 'S'}`;
            const skSwap = `swapSession|${p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`}`;
            if (bk.seenSwap.has(skSwap)) return;
            bk.seenSwap.add(skSwap);
          }
          const newIdx = bk.plan.length;
          bk.plan.push(p);
          if (sid) bk.seenSync.set(sid, newIdx);
        });
        (Array.isArray(v.absences) ? v.absences : []).forEach((ab) => {
          if (!ab) return;
          const bk = getBucket(vWk, v);
          const ak = `${canonicalTeacherKey(ab.teacher, canonMap)}|${normDayToken(ab.day)}|${ab.session || ''}`;
          if (bk.seenAbs.has(ak)) return;
          bk.seenAbs.add(ak);
          bk.absences.push(ab);
        });
      });

      // Luôn giữ/tạo sẵn phiên bản rỗng cho đúng tuần của bộ TKB đang mở (VD: Tuần 20 - 04/01/2027) để không rơi về Tuần 19
      if (schWeek > 0) {
        const schIso = toIsoDate(sch.weekStart || sch.startDate || sch.applyDate || sch.effectiveDate || sch.name || '');
        getBucket(schWeek, schIso ? { weekStart: schIso } : null);
      }

      const allMergedVers = Array.from(buckets.values())
        .sort((a, b) => (a.wkNum || 999) - (b.wkNum || 999))
        .map((bk) => ({
          id: bk.id,
          name: bk.name,
          createdAt: new Date().toLocaleDateString('vi-VN'),
          source: 'week',
          weekStart: bk.wkStart,
          weekNum: bk.wkNum,
          plan: bk.plan,
          absences: bk.absences
        }));
      const nonEmptyVers = allMergedVers.filter((x) => (x.plan && x.plan.length > 0) || (x.absences && x.absences.length > 0) || (schWeek > 0 && x.weekNum === schWeek));
      const mergedVers = nonEmptyVers.length > 0 ? nonEmptyVers : allMergedVers;

      if (mergedVers.length > 0) {
        sch.versions = mergedVers;
        const keepMode = mergedVers.find((x) => x.weekNum === schWeek) || mergedVers[mergedVers.length - 1];
        if (sch.lastVersionMode !== 'original' && sch.lastVersionMode !== 'combined') {
          sch.lastVersionMode = keepMode.id;
        }
        changed = true;
      }
    });

    if (changed && shouldSave) {
      isApplyingRemote = true;
      try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } finally { isApplyingRemote = false; }
      try {
        const sf = document.getElementById('substituteFrame');
        if (sf && sf.contentWindow && typeof sf.contentWindow.SubReloadFromSync === 'function') {
          sf.contentWindow.SubReloadFromSync();
        }
      } catch (_) {}
    }
    return changed;
  }

  // ==================== #1 TÊN CHUẨN GV & TỔ · #2 GV VẮNG TUẦN · #3 ĐƠN BÁO NGHỈ WEB ====================
  const DEPT_STORE_KEY = 'tkb_to_chuyen_mon_v1';
  const WEB_LEAVES_SYNC_KEY = 'tkb_synced_web_leaves_v1';

  function normDirKey(s) {
    return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function hasUpperChar(s) {
    const str = String(s || '');
    return str !== str.toLowerCase();
  }

  function titleCaseTeacherShort(s) {
    const str = String(s || '').trim().replace(/\s+/g, ' ');
    if (!str) return '';
    return str.replace(/(^|[\s.\-\/])([^\s.\-\/])/g, (_, sep, ch) => sep + ch.toUpperCase());
  }

  function preferCasedShortName(a, b) {
    const sa = String(a || '').trim();
    const sb = String(b || '').trim();
    if (!sa && !sb) return '';
    if (sa && hasUpperChar(sa)) return sa;
    if (sb && hasUpperChar(sb)) return sb;
    return titleCaseTeacherShort(sa || sb);
  }

  function collectLocalTeacherDirectory(store) {
    const entries = {};
    const now = Date.now();
    let deptByTeacher = {};
    try {
      const rawDept = localStorage.getItem(DEPT_STORE_KEY);
      const parsedDept = rawDept ? JSON.parse(rawDept) : null;
      const groups = (parsedDept && Array.isArray(parsedDept.groups)) ? parsedDept.groups : [];
      groups.forEach((g) => {
        if (!g || !g.name) return;
        const members = Array.isArray(g.members) ? g.members : (Array.isArray(g.teachers) ? g.teachers : []);
        members.forEach((m) => {
          const k = normDirKey(m);
          if (k) deptByTeacher[k] = String(g.name).trim();
        });
      });
    } catch (_) {}

    const upsert = (shortName, fullName, dept, ts) => {
      const sh = preferCasedShortName(shortName, '');
      const fu = String(fullName || '').trim();
      const k = normDirKey(sh || fu);
      if (!k) return;
      const d = String(dept || deptByTeacher[normDirKey(fu)] || deptByTeacher[k] || '').trim();
      const prev = entries[k];
      if (!prev) {
        entries[k] = { shortName: sh || fu, fullName: fu || sh, dept: d, updatedAt: Number(ts) || now };
      } else {
        prev.shortName = preferCasedShortName(prev.shortName, sh);
        if (!prev.fullName && fu) prev.fullName = fu;
        if (!prev.dept && d) prev.dept = d;
        if (Number(ts) > Number(prev.updatedAt || 0)) prev.updatedAt = Number(ts);
      }
    };

    try {
      const bridge = global.__TKB_APP_BRIDGE__;
      const appSt = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
      const tList = (appSt && Array.isArray(appSt.teachersList)) ? appSt.teachersList : [];
      tList.forEach((t) => {
        if (t) upsert(t.name, t.displayName || t.name, t.department || '', now);
      });
    } catch (_) {}

    if (store && store.items && typeof store.items === 'object') {
      Object.keys(store.items).forEach((schId) => {
        const sch = store.items[schId];
        if (!sch) return;
        const tn = sch.teacherNames || {};
        const tf = sch.teacherFullNames || {};
        Object.keys(tn).forEach((code) => upsert(code, tn[code] || tf[code] || code, '', Number(sch.updatedAt) || now));
        Object.keys(tf).forEach((code) => upsert(code, tf[code] || tn[code] || code, '', Number(sch.updatedAt) || now));
      });
    }
    return { updatedAt: now, entries };
  }

  function mergeTeacherDirectory(remoteDir, localDir, now) {
    const out = {};
    let changed = false;
    const remEntries = (remoteDir && remoteDir.entries && typeof remoteDir.entries === 'object') ? remoteDir.entries : {};
    Object.keys(remEntries).forEach((k) => {
      const e = Object.assign({}, remEntries[k]);
      const fixedShort = preferCasedShortName(e.shortName, '');
      if (fixedShort && fixedShort !== e.shortName) {
        e.shortName = fixedShort;
        changed = true;
      }
      out[k] = e;
    });
    const locEntries = (localDir && localDir.entries && typeof localDir.entries === 'object') ? localDir.entries : {};
    Object.keys(locEntries).forEach((k) => {
      const loc = locEntries[k];
      if (!loc) return;
      const rem = out[k];
      if (!rem) {
        out[k] = Object.assign({}, loc, { shortName: preferCasedShortName(loc.shortName, '') });
        changed = true;
      } else {
        const nextShort = preferCasedShortName(loc.shortName, rem.shortName);
        const nextFull = (loc.fullName && (!rem.fullName || (Number(loc.updatedAt) >= Number(rem.updatedAt || 0) && loc.fullName !== rem.fullName))) ? loc.fullName : rem.fullName;
        const nextDept = (loc.dept && (!rem.dept || (Number(loc.updatedAt) >= Number(rem.updatedAt || 0) && loc.dept !== rem.dept))) ? loc.dept : rem.dept;
        if (nextShort !== rem.shortName || nextFull !== rem.fullName || nextDept !== rem.dept) {
          out[k] = {
            shortName: nextShort,
            fullName: nextFull || '',
            dept: nextDept || '',
            updatedAt: Math.max(Number(rem.updatedAt) || 0, Number(loc.updatedAt) || 0, now)
          };
          changed = true;
        }
      }
    });
    return { changed, data: { updatedAt: changed ? now : Number((remoteDir && remoteDir.updatedAt) || now), entries: out } };
  }

  function applyRemoteTeacherDirectory(remoteDir, store) {
    const entries = (remoteDir && remoteDir.entries && typeof remoteDir.entries === 'object') ? remoteDir.entries : null;
    if (!entries || !store || !store.items) return false;
    let changed = false;
    Object.keys(store.items).forEach((schId) => {
      const sch = store.items[schId];
      if (!sch) return;
      if (!sch.teacherFullNames || typeof sch.teacherFullNames !== 'object') sch.teacherFullNames = {};
      const byLower = new Map();
      (Array.isArray(sch.teacherList) ? sch.teacherList : []).forEach((t) => {
        const lk = normDirKey(t);
        if (lk) byLower.set(lk, String(t).trim());
      });
      // Dọn các khóa chữ thường trùng lặp trong teacherFullNames
      Object.keys(sch.teacherFullNames).forEach((rawKey) => {
        const lk = normDirKey(rawKey);
        if (!lk) return;
        const preferred = byLower.get(lk) || preferCasedShortName(rawKey, '');
        if (preferred && preferred !== rawKey) {
          if (!sch.teacherFullNames[preferred]) sch.teacherFullNames[preferred] = sch.teacherFullNames[rawKey];
          delete sch.teacherFullNames[rawKey];
          changed = true;
        } else if (!byLower.has(lk)) {
          byLower.set(lk, rawKey);
        }
      });
      Object.keys(entries).forEach((k) => {
        const e = entries[k];
        if (!e || !e.shortName || !e.fullName) return;
        const lk = normDirKey(e.shortName);
        const targetKey = byLower.get(lk) || preferCasedShortName(e.shortName, '');
        if (!targetKey) return;
        const prev = sch.teacherFullNames[targetKey];
        if (!prev || prev !== e.fullName) {
          sch.teacherFullNames[targetKey] = e.fullName;
          changed = true;
        }
      });
    });
    return changed;
  }

  function makeAbsenceSyncKey(weekNum, teacher, day, session) {
    const wk = Number(weekNum) || 0;
    const t = normDirKey(teacher);
    const d = normDayToken(day || '');
    const s = String(session || '').toLowerCase().includes('chi') ? 'C' : (session ? 'S' : 'ALL');
    if (!wk || !t) return '';
    return `${wk}|${t}|${d || 'ALL'}|${s}`;
  }

  function collectLocalWeeklyAbsences(store, ranges) {
    const items = {};
    const now = Date.now();
    if (!store || !store.items) return { updatedAt: now, items };
    Object.keys(store.items).forEach((schId) => {
      const sch = store.items[schId];
      if (!sch) return;
      const vers = Array.isArray(sch.versions) && sch.versions.length ? sch.versions : [sch];
      vers.forEach((ver) => {
        if (!ver || !Array.isArray(ver.absences)) return;
        const wk = inferWeekNum(sch, ver, null, ranges);
        if (!wk) return;
        ver.absences.forEach((ab) => {
          if (!ab) return;
          const teacher = typeof ab === 'string' ? ab : (ab.teacher || ab.name || '');
          const day = (typeof ab === 'object' && ab.day) ? ab.day : '';
          const session = (typeof ab === 'object' && ab.session) ? ab.session : '';
          const note = (typeof ab === 'object' && ab.note) ? ab.note : '';
          const key = makeAbsenceSyncKey(wk, teacher, day, session);
          if (!key) return;
          items[key] = {
            syncKey: key,
            weekNum: wk,
            teacher: String(teacher).trim(),
            day: String(day || '').trim(),
            session: String(session || '').trim(),
            note: String(note || '').trim(),
            deleted: Boolean(ab && ab.deleted),
            updatedAt: Number((ab && ab.updatedAt) || ver.updatedAt || now)
          };
        });
      });
    });
    return { updatedAt: now, items };
  }

  function mergeWeeklyAbsences(remoteAbs, localAbs, now) {
    const out = {};
    let changed = false;
    const remItems = (remoteAbs && remoteAbs.items && typeof remoteAbs.items === 'object') ? remoteAbs.items : {};
    Object.keys(remItems).forEach((k) => { out[k] = Object.assign({}, remItems[k]); });
    const locItems = (localAbs && localAbs.items && typeof localAbs.items === 'object') ? localAbs.items : {};
    Object.keys(locItems).forEach((k) => {
      const loc = locItems[k];
      const rem = out[k];
      if (!rem || Number(loc.updatedAt || 0) > Number(rem.updatedAt || 0)) {
        out[k] = Object.assign({}, loc);
        changed = true;
      }
    });
    return { changed, data: { updatedAt: changed ? now : Number((remoteAbs && remoteAbs.updatedAt) || now), items: out } };
  }

  function applyRemoteWeeklyAbsences(remoteAbs, store, ranges) {
    const items = (remoteAbs && remoteAbs.items && typeof remoteAbs.items === 'object') ? remoteAbs.items : null;
    if (!items || !store || !store.items) return false;
    let changed = false;
    const allVers = [];
    Object.keys(store.items).forEach((schId) => {
      const sch = store.items[schId];
      if (!sch) return;
      const vers = Array.isArray(sch.versions) && sch.versions.length ? sch.versions : [sch];
      vers.forEach((ver) => { if (ver) allVers.push({ sch, ver, wk: inferWeekNum(sch, ver, null, ranges) }); });
    });
    Object.keys(items).forEach((k) => {
      const it = items[k];
      if (!it || !it.weekNum || !it.teacher) return;
      const target = allVers.find((x) => x.wk === Number(it.weekNum));
      if (!target) return;
      if (!Array.isArray(target.ver.absences)) target.ver.absences = [];
      const idx = target.ver.absences.findIndex((ab) => {
        const t = typeof ab === 'string' ? ab : (ab && (ab.teacher || ab.name) || '');
        const d = (typeof ab === 'object' && ab && ab.day) ? ab.day : '';
        const s = (typeof ab === 'object' && ab && ab.session) ? ab.session : '';
        return makeAbsenceSyncKey(it.weekNum, t, d, s) === k;
      });
      if (it.deleted) {
        if (idx >= 0) { target.ver.absences.splice(idx, 1); changed = true; }
      } else if (idx < 0) {
        target.ver.absences.push({
          teacher: it.teacher,
          day: it.day || '',
          session: it.session || '',
          note: it.note || '',
          updatedAt: Number(it.updatedAt) || Date.now()
        });
        changed = true;
      }
    });
    return changed;
  }

  async function collectLocalWebLeaves(remoteLeaves, now) {
    try {
      if (global.CloudSync && typeof global.CloudSync.fetchLeaveEntries === 'function') {
        const res = await global.CloudSync.fetchLeaveEntries({ forceRefresh: false, maxAgeMs: 120000, timeoutMs: 4000 });
        if (res && res.ok && Array.isArray(res.entries)) {
          const prevLen = (remoteLeaves && Array.isArray(remoteLeaves.entries)) ? remoteLeaves.entries.length : -1;
          const payload = { updatedAt: now, source: 'allinone', entries: res.entries };
          try { localStorage.setItem(WEB_LEAVES_SYNC_KEY, JSON.stringify(payload)); } catch (_) {}
          return { changed: res.entries.length !== prevLen, data: payload };
        }
      }
    } catch (_) {}
    return { changed: false, data: remoteLeaves || { updatedAt: 0, source: 'allinone', entries: [] } };
  }

  function init() {
    if (!(global.location && global.location.protocol && global.location.protocol.startsWith('http'))) return;
    // Chờ pullNow tải xong weekRanges + items từ Dong Bo Day Thay.json rồi mới gộp theo tuần
    setTimeout(() => { pullNow(true); }, 1000);
    setTimeout(() => pushNow(), 3200);
    setInterval(() => { if (!document.hidden) pullNow(false); }, POLL_MS);
  }

  global.TwoWaySync = {
    isEnabled,
    setEnabled,
    pullNow,
    pushNow,
    schedulePush,
    recordTombstones,
    clearTombstones,
    consolidateByWeek
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
