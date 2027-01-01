/**
 * SubLogPortal — Quản lý Sổ Dạy thay / Đổi giờ / Nghỉ dạy do GV kê khai qua Web
 * - Đồng bộ danh sách GV, Lớp, Môn & TKB tuần rút gọn lên Google Drive (qua Code.gs)
 * - Xem/duyệt/sửa/xóa/khóa tuần theo từng tuần hoặc khoảng ngày
 * - Tổng hợp số tiết theo từng GV & Xuất Excel đúng mẫu 10 cột của trường + Sheet Tổng hợp GV
 */
(function (global) {
  'use strict';

  const CACHE_KEY = 'sublog_cache_v1';
  const APPLIED_TKB_KEY = 'tkb_sub_log_applied_v1';
  const DEFAULT_PUBLIC_URL = 'https://vietphamvan0705.github.io/bao-nghi/day-thay.html';
  const EMBEDDED_SCRIPT_ID = 'AKfycbwP-_c3WjxQd6MQeqrg9PTYiMThgUXK20PXGMSDuY7crreNvj2euQUCtMdEUStU9mJw';
  const EMBEDDED_FORM_KEY = 'bn6dac3d0db55844c5';
  const DAY_SHORT = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const DEFAULT_SUBJECTS = [
    'Toán', 'Ngữ văn', 'Tiếng Anh', 'Vật lý', 'Hóa học', 'Sinh học',
    'Lịch sử', 'Địa lý', 'KTPL', 'Tin học', 'Công nghệ', 'GDTC', 'GDQPAN', 'GDĐP', 'HĐTNHN'
  ];

  const st = {
    loading: false,
    loaded: false,
    notConfigured: false,
    unsupported: false,
    lastError: '',
    today: '',
    formKey: '',
    schoolName: 'Trường THPT Sáng Sơn',
    publicFormUrl: DEFAULT_PUBLIC_URL,
    note: 'Các đ/c GVBM có tiết dạy thay, đổi giờ, nghỉ dạy vui lòng kê khai ngay sau khi thực hiện.',
    accepting: true,
    notifyTeacherEmail: true,
    notifyAdminEmail: false,
    lockedWeeks: {},
    tkbMeta: { updatedAt: 0, effectiveWeek: '', sessionName: '', classCount: 0, subjectCount: 0, teacherWithSlotsCount: 0, slotCount: 0 },
    tkbHistoryMeta: [],
    teacherCount: 0,
    teachersWithPhoneCount: 0,
    teachersWithEmailCount: 0,
    entries: [],
    leaves: [],
    uncoveredOpen: false,
    filterOpen: false,
    listGroupBy: 'date',    // 'date' | 'absent'
    sumView: 'by_absent',   // 'by_absent' | 'by_hours'
    activeTab: 'list',      // 'list' | 'summary' | 'settings'
    weekMode: 'week',       // 'week' | 'all'
    viewWeekMon: '',
    userPickedWeek: false,
    catFilter: 'all',       // 'all' | 'paid_sub' | 'swap_subject' | 'absent_only'
    searchQuery: '',
    sumFrom: '',
    sumTo: '',
    modalEl: null,
    editModalEl: null
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function stripVi(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function toIso(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseIso(iso) {
    const p = String(iso || '').split('-');
    if (p.length !== 3) return null;
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
  }

  function addDays(iso, delta) {
    const d = parseIso(iso);
    if (!d) return iso;
    d.setDate(d.getDate() + delta);
    return toIso(d);
  }

  function mondayIso(iso) {
    const d = parseIso(iso);
    if (!d) return iso;
    const g = d.getDay();
    d.setDate(d.getDate() + (g === 0 ? -6 : 1 - g));
    return toIso(d);
  }

  function defaultAdminWeekMon() {
    const td = todayIso();
    const thisMon = mondayIso(td);
    const d = parseIso(td);
    if (d && d.getDay() === 0) {
      const nextMon = addDays(thisMon, 7);
      const nextSat = addDays(nextMon, 5);
      const m = String((st.tkbMeta && st.tkbMeta.sessionName) || '').match(/(\d{2})\/(\d{2})\/(\d{4})|(\d{4})[.\-\/](\d{2})[.\-\/](\d{2})/);
      if (m) {
        const effIso = m[1] ? `${m[3]}-${m[2]}-${m[1]}` : `${m[4]}-${m[5]}-${m[6]}`;
        if (mondayIso(effIso) === nextMon) return nextMon;
      }
      const hasNext = (st.entries || []).some((e) => e && e.date >= nextMon && e.date <= nextSat)
        || getEffectiveLeaves().some((lv) => lv && lv.d >= nextMon && lv.d <= nextSat);
      if (hasNext) return nextMon;
    }
    return thisMon;
  }

  function todayIso() {
    return st.today || toIso(new Date());
  }

  function fmtDdMm(iso) {
    const p = String(iso || '').split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}` : String(iso || '');
  }

  function fmtDdMmYyyy(iso) {
    const p = String(iso || '').split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(iso || '');
  }

  function fmtTime(ms) {
    if (!ms) return 'Chưa có';
    const d = new Date(Number(ms));
    if (isNaN(d.getTime())) return 'Chưa có';
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mi} ${fmtDdMmYyyy(toIso(d))}`;
  }

  function catLabel(cat) {
    if (cat === 'absent_only') return 'Nghỉ dạy';
    if (cat === 'swap_subject') return 'Thay môn';
    return 'Công tác, nghỉ có chế độ tính giờ dạy';
  }

  function loadCloudCfg() {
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

  async function callAdminApi(bodyObj) {
    const cfg = loadCloudCfg();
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
      throw new Error((json && json.error) || 'Lỗi kết nối máy chủ Sổ Dạy thay.');
    }
    return json;
  }

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        today: st.today,
        formKey: st.formKey,
        schoolName: st.schoolName,
        publicFormUrl: st.publicFormUrl,
        note: st.note,
        accepting: st.accepting,
        lockedWeeks: st.lockedWeeks,
        tkbMeta: st.tkbMeta,
        tkbHistoryMeta: st.tkbHistoryMeta,
        teacherCount: st.teacherCount,
        teachersWithPhoneCount: st.teachersWithPhoneCount,
        entries: st.entries,
        leaves: st.leaves,
        savedAt: Date.now()
      }));
    } catch (_) {}
    syncAppliedToTkbCache();
  }

  function syncAppliedToTkbCache() {
    try {
      const applied = (st.entries || []).filter((e) => e && e.status !== 'rejected' && e.appliedToTkb);
      localStorage.setItem(APPLIED_TKB_KEY, JSON.stringify(applied));
      global.dispatchEvent(new CustomEvent('tkb-sub-log-applied-changed', { detail: { count: applied.length } }));
    } catch (_) {}
  }

  const SUB_STORE_KEY = 'tkb_tool_schedules_v2';
  const SUB_DAY_CODES = { 1: 'HAI', 2: 'BA', 3: 'TƯ', 4: 'NĂM', 5: 'SÁU', 6: 'BẢY' };
  const SUB_DAY_LABELS = { HAI: 'Thứ Hai', BA: 'Thứ Ba', TƯ: 'Thứ Tư', NĂM: 'Thứ Năm', SÁU: 'Thứ Sáu', BẢY: 'Thứ Bảy' };

  function isoToSubDayCode(iso) {
    const d = parseIso(iso);
    return d ? (SUB_DAY_CODES[d.getDay()] || '') : '';
  }

  function resolveSubTeacherName(sch, rawName, dispName) {
    const targetA = stripVi(rawName || '');
    const targetB = stripVi(dispName || '');
    const list = (sch && Array.isArray(sch.teacherList)) ? sch.teacherList : [];
    const fullMap = (sch && sch.teacherFullNames && typeof sch.teacherFullNames === 'object') ? sch.teacherFullNames : {};
    // 1) Ưu tiên tên chuẩn viết hoa từ teacherList của bộ TKB
    for (let i = 0; i < list.length; i++) {
      const k = String(list[i] || '').trim();
      if (!k) continue;
      if (stripVi(k) === targetA || (targetB && stripVi(k) === targetB)) return k;
      const fn = fullMap[k] || fullMap[k.toLowerCase()] || '';
      if (fn && (stripVi(fn) === targetA || (targetB && stripVi(fn) === targetB))) return k;
    }
    // 2) Fallback sang teacherFullNames (ưu tiên khóa có chữ hoa chuẩn)
    const keys = Object.keys(fullMap).sort((a, b) => ((b !== b.toLowerCase()) ? 1 : 0) - ((a !== a.toLowerCase()) ? 1 : 0));
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (stripVi(k) === targetA || stripVi(fullMap[k] || '') === targetA) {
        return (k !== k.toLowerCase()) ? k : k.replace(/(^|[\s.\-\/])([^\s.\-\/])/g, (_, s, c) => s + c.toUpperCase());
      }
      if (targetB && (stripVi(k) === targetB || stripVi(fullMap[k] || '') === targetB)) {
        return (k !== k.toLowerCase()) ? k : k.replace(/(^|[\s.\-\/])([^\s.\-\/])/g, (_, s, c) => s + c.toUpperCase());
      }
    }
    return String(dispName || rawName || '').trim();
  }

  function stripSubjDisplayTag(s) {
    return String(s || '').replace(/\s*\[\s*(?:đổi\s*buổi|đổi\s*tiết|đổi\s*giờ|bù|thay|dạy\s*thay)\s*\]\s*/gi, ' ').replace(/\s+/g, ' ').trim();
  }

  function normSubjForCompare(s) {
    const k = stripVi(stripSubjDisplayTag(s)).replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
    const aliases = {
      cnghe: 'cong nghe', cn: 'cong nghe', 'cong nghe': 'cong nghe',
      li: 'vat li', ly: 'vat li', 'vat ly': 'vat li', 'vat li': 'vat li',
      hoa: 'hoa hoc', 'hoa hoc': 'hoa hoc',
      sinh: 'sinh hoc', 'sinh hoc': 'sinh hoc',
      su: 'lich su', 'lich su': 'lich su',
      dia: 'dia li', 'dia ly': 'dia li', 'dia li': 'dia li',
      anh: 'tieng anh', ta: 'tieng anh', 't anh': 'tieng anh', 'tieng anh': 'tieng anh',
      van: 'ngu van', 'ngu van': 'ngu van',
      td: 'gdtc', gdtc: 'gdtc', 'the duc': 'gdtc',
      hdtn: 'hdtn', hdtnhn: 'hdtn',
      gdcd: 'gdktpl', ktpl: 'gdktpl', gdktpl: 'gdktpl',
      tin: 'tin hoc', 'tin hoc': 'tin hoc',
      gdqp: 'gdqpan', qpan: 'gdqpan', gdqpan: 'gdqpan'
    };
    return aliases[k] || k;
  }

  function effCatOf(e) {
    if (!e) return 'paid_sub';
    if (e.category === 'absent_only') return 'absent_only';
    if (e.category === 'swap_subject' && e.absentSubject && e.subSubject) {
      const a = normSubjForCompare(e.absentSubject);
      const b = normSubjForCompare(e.subSubject);
      if (a && b && a === b && /\[[^\]]+\]/.test(String(e.absentSubject))) return 'paid_sub';
    }
    return e.category || 'paid_sub';
  }

  function buildSubJournalPlanItem(sch, e) {
    const dayCode = isoToSubDayCode(e.date);
    if (!dayCode) return null;
    const wkMon = e.weekStart || mondayIso(e.date);
    const dayLabel = SUB_DAY_LABELS[dayCode] || dayCode;
    const session = e.session === 'Chiều' ? 'Chiều' : 'Sáng';
    const period = Number(e.period) || 1;
    const className = String(e.className || '').trim();
    const absShort = resolveSubTeacherName(sch, e.absentTeacher, e.absentDisplay);
    const subShort = e.category === 'absent_only' ? '' : resolveSubTeacherName(sch, e.subTeacher, e.subDisplay);
    const syncId = 'sublog_' + String(e.id || `${e.date}_${session}_${period}_${className}`);
    const absSubj = stripSubjDisplayTag(e.absentSubject || '');
    const subSubj = stripSubjDisplayTag(e.subSubject || '');
    const sameSubjDetected = !!(absSubj && subSubj && normSubjForCompare(absSubj) === normSubjForCompare(subSubj));
    const effCategory = (e.category === 'swap_subject' && sameSubjDetected) ? 'paid_sub' : (e.category || 'paid_sub');
    const timeTxt = `${dayLabel} ${fmtDdMm(e.date)} ${session} T${period}`;
    const noteClean = String(e.note || '').trim();

    let kind, text, action;
    if (effCategory === 'absent_only') {
      kind = 'Nghỉ dạy (Sổ Web)';
      text = `Nghỉ dạy (${timeTxt}): Lớp ${className} — ${absShort}${absSubj ? ` (${absSubj})` : ''}${noteClean ? ` • ${noteClean}` : ''}`;
      action = { type: 'clear', day: dayCode, session, period, className };
    } else if (effCategory === 'swap_subject') {
      kind = 'Thay môn (Sổ Web)';
      const useSubj = subSubj || absSubj;
      text = `Thay môn (${timeTxt}): ${subShort}${subSubj ? ` (${subSubj})` : ''} thay ${absShort}${absSubj ? ` (${absSubj})` : ''} lớp ${className}`;
      action = { type: 'sub', day: dayCode, session, period, className, toTeacher: subShort, subject: useSubj };
    } else {
      kind = 'Dạy thay cùng môn (Sổ Web)';
      const useSubj = subSubj || absSubj;
      text = `Dạy thay (${timeTxt}): ${subShort}${subSubj ? ` (${subSubj})` : ''} thay ${absShort}${absSubj ? ` (${absSubj})` : ''} lớp ${className}`;
      action = { type: 'sub', day: dayCode, session, period, className, toTeacher: subShort, subject: useSubj };
    }

    return {
      text,
      meta: {
        syncId,
        sourceId: syncId,
        source: 'sublog',
        subLogId: String(e.id || ''),
        date: e.date,
        weekStart: wkMon,
        category: effCategory,
        kind,
        day: dayLabel,
        session,
        period,
        className,
        subject: e.category === 'absent_only' ? absSubj : (subSubj || absSubj),
        origSubject: absSubj,
        fromTeacher: absShort,
        toTeacher: subShort,
        reason: noteClean || catLabel(e.category),
        note: noteClean || catLabel(e.category),
        updatedAt: Date.now()
      },
      action
    };
  }

  function notifySubStoreChanged(silent) {
    try {
      if (global.CloudSync && typeof global.CloudSync.markDirty === 'function') global.CloudSync.markDirty();
      if (global.TodaySummary && typeof global.TodaySummary.refreshHomeCard === 'function') global.TodaySummary.refreshHomeCard();
      if (global.TwoWaySync && typeof global.TwoWaySync.schedulePush === 'function') global.TwoWaySync.schedulePush();
      const fr = document.getElementById('substituteFrame');
      if (fr && fr.contentWindow) {
        fr.contentWindow.postMessage({ type: 'tkb-sync-reload', goToBoard: false }, '*');
      }
    } catch (_) {}
    if (!silent && global.dispatchEvent) {
      global.dispatchEvent(new CustomEvent('tkb-sub-journal-synced'));
    }
  }

  const sessionTkbCache = { loadedAt: 0, loading: null, items: [] };

  function extractIsoFromText(txt) {
    const s = String(txt || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/(\d{4})[.\-\/](\d{2})[.\-\/](\d{2})|(\d{2})[.\-\/](\d{2})[.\-\/](\d{4})/);
    if (!m) return '';
    if (m[1]) return `${m[1]}-${m[2]}-${m[3]}`;
    return `${m[6]}-${m[5]}-${m[4]}`;
  }

  function extractSessionEffIso(sess) {
    if (!sess) return '';
    const candidates = [
      sess.effectiveDate,
      sess.settings && sess.settings.effectiveDate,
      sess.meta && sess.meta.effectiveDate,
      sess.name,
      sess.label,
      sess.fileName
    ];
    for (const c of candidates) {
      const iso = extractIsoFromText(c);
      if (iso) return iso;
    }
    return '';
  }

  async function ensureSessionsTkbCache(force) {
    const now = Date.now();
    if (!force && sessionTkbCache.items.length && (now - sessionTkbCache.loadedAt) < 15000) {
      return sessionTkbCache.items;
    }
    if (sessionTkbCache.loading) return sessionTkbCache.loading;
    sessionTkbCache.loading = (async () => {
      try {
        if (!global.SessionStore || typeof global.SessionStore.listSessions !== 'function' || !global.FETParser) {
          return sessionTkbCache.items;
        }
        const sessions = await global.SessionStore.listSessions();
        const bridge = global.__TKB_APP_BRIDGE__;
        const appSt = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
        const settings = (appSt && appSt.settings) || {};
        const nameMaps = (appSt && appSt.nameMaps) || {};
        const out = [];
        for (const sess of (sessions || [])) {
          if (!sess || !sess.payload) continue;
          const effIso = extractSessionEffIso(sess);
          if (!effIso) continue;
          let fData = null;
          try {
            if (sess.sourceKind === 'fet' && sess.payload.xmlString) {
              fData = global.FETParser.parseFetXml(sess.payload.xmlString);
              if (sess.payload.auxXmlString && fData && typeof global.FETParser.mergeActivitiesXml === 'function') {
                global.FETParser.mergeActivitiesXml(fData, sess.payload.auxXmlString);
              }
            } else if (sess.payload.serializedFetData && typeof global.SessionStore.deserializeFetData === 'function') {
              fData = global.SessionStore.deserializeFetData(sess.payload.serializedFetData);
            }
          } catch (_) { continue; }
          if (!fData) continue;
          try {
            const gSpec = global.FETParser.buildGridSpec(fData, {
              sessionMode: settings.sessionMode,
              morningPeriodCount: settings.morningPeriodCount,
              alwaysShowTwoSessions: settings.alwaysShowTwoSessions,
              emptyAfternoonPeriods: settings.morningPeriodCount,
              renumberAfternoon: settings.renumberAfternoon,
              weekdayFormat: settings.weekdayFormat,
              customWeekdays: settings.customWeekdays
            });
            const resolver = global.FETParser.createNameResolver(fData, {
              useLongNames: settings.useLongNames,
              useFetLongNames: settings.useFetLongNames,
              customTeachers: nameMaps.teachers || {},
              customSubjects: nameMaps.subjects || {},
              customClasses: nameMaps.classes || {}
            });
            const teachersList = (fData.teachers || []).map((t) => {
              const raw = typeof t === 'string' ? t : (t && t.name);
              if (!raw) return null;
              const tt = global.FETParser.buildEntityTimetable(fData, gSpec, 'teacher', raw, resolver, {});
              return { name: raw, displayName: (tt && tt.displayName) || raw, timetable: tt };
            }).filter(Boolean);
            out.push({
              id: sess.id,
              name: sess.name || sess.label || '',
              effIso,
              effWeekStart: mondayIso(effIso),
              gridSpec: gSpec,
              teachersList
            });
          } catch (_) {}
        }
        out.sort((a, b) => a.effIso.localeCompare(b.effIso));
        sessionTkbCache.items = out;
        sessionTkbCache.loadedAt = Date.now();
        return out;
      } finally {
        sessionTkbCache.loading = null;
      }
    })();
    return sessionTkbCache.loading;
  }

  function pickTkbForDate(dateIso) {
    const dIso = String(dateIso || '').trim();
    if (!dIso) return null;
    // 1. Tìm đúng phiên TKB đã lưu có effIso <= dateIso gần nhất
    if (sessionTkbCache.items.length) {
      let best = null;
      for (const it of sessionTkbCache.items) {
        if (it.effIso <= dIso) best = it;
      }
      if (best) return best;
    }
    // 2. Dự phòng phiên đang mở chỉ khi effIso <= dateIso (tránh lấy Tuần 19 soi Tuần 18)
    const bridge = global.__TKB_APP_BRIDGE__;
    const appSt = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const gridSpec = appSt && appSt.gridSpec;
    const teachersList = (appSt && Array.isArray(appSt.teachersList)) ? appSt.teachersList : [];
    if (!gridSpec || !teachersList.length) return null;
    let activeEff = extractIsoFromText(appSt && appSt.settings && appSt.settings.effectiveDate);
    if (!activeEff) {
      try {
        const sel = document.getElementById('selActiveSession');
        if (sel && sel.selectedOptions && sel.selectedOptions[0]) {
          activeEff = extractIsoFromText(sel.selectedOptions[0].textContent);
        }
      } catch (_) {}
    }
    if (activeEff && activeEff <= dIso) {
      return { name: 'TKB đang mở', effIso: activeEff, gridSpec, teachersList };
    }
    return null;
  }

  const adjSlotsCache = new Map();

  function _subDayToDow(dStr) {
    const s = stripVi(dStr || '').replace(/^thu\s*/, '').trim();
    const map = { hai: 2, '2': 2, t2: 2, ba: 3, '3': 3, t3: 3, tu: 4, '4': 4, t4: 4, nam: 5, '5': 5, t5: 5, sau: 6, '6': 6, t6: 6, bay: 7, '7': 7, t7: 7 };
    return map[s] || 0;
  }

  function _subSessToCode(sStr) {
    return stripVi(sStr || '').includes('chieu') ? 'C' : 'S';
  }

  function getAdjustedWeekItems(matchedTkb, targetWkMon) {
    let rawSub = '';
    try { rawSub = localStorage.getItem(SUB_STORE_KEY) || ''; } catch (_) {}
    const cKey = `${matchedTkb.id || matchedTkb.effIso}|${targetWkMon}|${rawSub.length}`;
    if (adjSlotsCache.has(cKey)) return adjSlotsCache.get(cKey);
    if (adjSlotsCache.size > 20) adjSlotsCache.clear();

    const gSpec = matchedTkb.gridSpec;
    const colToDow = {};
    for (let d = 1; d <= 6; d++) {
      const ci = findDayColIdx(gSpec, d);
      if (ci >= 0) colToDow[ci] = d + 1;
    }

    const allItems = [];
    const teacherLookup = new Map();
    (matchedTkb.teachersList || []).forEach((t) => {
      if (!t) return;
      const tName = String(t.name || '').trim();
      const tDisp = String(t.displayName || t.name || '').trim();
      if (tName) teacherLookup.set(stripVi(tName), { name: tName, displayName: tDisp });
      if (tDisp) teacherLookup.set(stripVi(tDisp), { name: tName, displayName: tDisp });
      if (!t.timetable || !t.timetable.cells) return;
      (gSpec.sessions || []).forEach((sess, sIdx) => {
        const isAft = stripVi(sess.key || sess.label || '').includes('chieu') || sIdx === 1;
        const sc = isAft ? 'C' : 'S';
        (sess.rows || []).forEach((row, rIdx) => {
          const pm = String((row && (row.label || row.name)) || (rIdx + 1)).match(/(\d+)/);
          const pNum = pm ? Number(pm[1]) : (rIdx + 1);
          if (pNum < 1 || pNum > 5) return;
          const rowCells = (t.timetable.cells[sIdx] && t.timetable.cells[sIdx][rIdx]) || [];
          for (let cIdx = 0; cIdx < rowCells.length; cIdx++) {
            const dow = colToDow[cIdx] || (cIdx + 2);
            const arr = rowCells[cIdx];
            if (!Array.isArray(arr) || !arr.length) continue;
            arr.forEach((cell) => {
              if (!cell) return;
              const clsArr = Array.isArray(cell.students) && cell.students.length ? cell.students : (cell.className ? [cell.className] : []);
              clsArr.forEach((rawCls) => {
                const cls = stripVi(rawCls).replace(/\s+/g, '');
                if (!cls) return;
                allItems.push({
                  teacher: tName,
                  displayName: tDisp,
                  origTeacher: tName,
                  origDisplay: tDisp,
                  dow,
                  sess: sc,
                  period: pNum,
                  cls,
                  subj: String(cell.subject || cell.subjectName || '').trim(),
                  adjusted: ''
                });
              });
            });
          }
        });
      });
    });

    const appliedTags = [];
    if (rawSub) {
      try {
        const subStore = JSON.parse(rawSub);
        const allSch = subStore && subStore.items && typeof subStore.items === 'object' ? Object.values(subStore.items) : [];
        const resolveT = (rawT, fullMap) => {
          const s1 = stripVi(rawT || '');
          const s2 = stripVi((fullMap && fullMap[rawT]) || rawT || '');
          if (teacherLookup.has(s1)) return teacherLookup.get(s1);
          if (teacherLookup.has(s2)) return teacherLookup.get(s2);
          const nm = String((fullMap && fullMap[rawT]) || rawT || '').trim();
          return { name: nm, displayName: nm };
        };
        const actions = [];
        allSch.forEach((sch) => {
          if (!sch || !Array.isArray(sch.versions)) return;
          const fm = (sch.teacherFullNames && typeof sch.teacherFullNames === 'object') ? sch.teacherFullNames : {};
          const schEff = extractIsoFromText((sch.settings && sch.settings.weekStart) || sch.name || '');
          sch.versions.forEach((v) => {
            if (!v || v.source === 'sublog' || String(v.id || '').startsWith('sl_wk_')) return;
            const vEff = extractIsoFromText(v.weekStart || v.startDate || v.date || v.name || v.label || '') || schEff;
            const vWk = vEff ? mondayIso(vEff) : '';
            if (!vWk || vWk !== targetWkMon) return;
            (Array.isArray(v.plan) ? v.plan : []).forEach((p) => {
              if (!p || !p.action) return;
              const m = p.meta || {};
              const sid = String(m.syncId || m.sourceId || '');
              if (m.source === 'sublog' || m.subLogId || sid.startsWith('sublog_')) return;
              actions.push({ act: p.action, meta: m, fm });
            });
          });
        });

        const swappedSessionPairs = new Map(); // pairKey -> '*' | Set<cls>
        const swappedPeriodPairs = new Map(); // pairKey -> '*' | Set<cls>
        const wasSwapped = (map, pairKey, cls) => {
          const prev = map.get(pairKey);
          return prev === '*' || (prev instanceof Set && prev.has(cls));
        };
        const markSwapped = (map, pairKey, cls) => {
          let prev = map.get(pairKey);
          if (prev === '*') return;
          if (!(prev instanceof Set)) { prev = new Set(); map.set(pairKey, prev); }
          prev.add(cls);
        };
        const seenStructKey = new Set();
        actions.forEach(({ act, meta, fm }) => {
          const tp = String(act.type || '');
          if (tp === 'swapSession' && act.a && act.b) {
            const dA = _subDayToDow(act.a.day), sA = _subSessToCode(act.a.session);
            const dB = _subDayToDow(act.b.day), sB = _subSessToCode(act.b.session);
            if (!dA || !dB) return;
            const clsSet = Array.isArray(act.classes) && act.classes.length ? new Set(act.classes.map((c) => stripVi(c).replace(/\s+/g, ''))) : null;
            const p1 = `${dA}:${sA}`, p2 = `${dB}:${sB}`;
            const pairKey = p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`;
            if (swappedSessionPairs.get(pairKey) === '*') return;
            let didAny = false;
            allItems.forEach((it) => {
              if (clsSet && !clsSet.has(it.cls)) return;
              if (wasSwapped(swappedSessionPairs, pairKey, it.cls)) return;
              if (it.dow === dA && it.sess === sA) { it.dow = dB; it.sess = sB; it.adjusted = it.adjusted || 'đổi buổi'; didAny = true; }
              else if (it.dow === dB && it.sess === sB) { it.dow = dA; it.sess = sA; it.adjusted = it.adjusted || 'đổi buổi'; didAny = true; }
            });
            if (!clsSet) swappedSessionPairs.set(pairKey, '*');
            else clsSet.forEach((c) => markSwapped(swappedSessionPairs, pairKey, c));
            if (didAny && !appliedTags.includes('đổi buổi')) appliedTags.push('đổi buổi');
          } else if (tp === 'swapPeriod' && act.a && act.b) {
            const dA = _subDayToDow(act.a.day), sA = _subSessToCode(act.a.session), pA = Number(act.a.period);
            const dB = _subDayToDow(act.b.day), sB = _subSessToCode(act.b.session), pB = Number(act.b.period);
            if (!dA || !dB || !pA || !pB) return;
            const clsSet = Array.isArray(act.classes) && act.classes.length ? new Set(act.classes.map((c) => stripVi(c).replace(/\s+/g, ''))) : null;
            const p1 = `${dA}:${sA}:${pA}`, p2 = `${dB}:${sB}:${pB}`;
            const pairKey = p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`;
            if (swappedPeriodPairs.get(pairKey) === '*') return;
            let didAny = false;
            allItems.forEach((it) => {
              if (clsSet && !clsSet.has(it.cls)) return;
              if (wasSwapped(swappedPeriodPairs, pairKey, it.cls)) return;
              if (it.dow === dA && it.sess === sA && it.period === pA) { it.dow = dB; it.sess = sB; it.period = pB; it.adjusted = it.adjusted || 'đổi tiết'; didAny = true; }
              else if (it.dow === dB && it.sess === sB && it.period === pB) { it.dow = dA; it.sess = sA; it.period = pA; it.adjusted = it.adjusted || 'đổi tiết'; didAny = true; }
            });
            if (!clsSet) swappedPeriodPairs.set(pairKey, '*');
            else clsSet.forEach((c) => markSwapped(swappedPeriodPairs, pairKey, c));
            if (didAny && !appliedTags.includes('đổi tiết')) appliedTags.push('đổi tiết');
          } else if (tp === 'swap' && act.a && act.b && act.className) {
            const cU = stripVi(act.className).replace(/\s+/g, '');
            const dA = _subDayToDow(act.a.day), sA = _subSessToCode(act.a.session), pA = Number(act.a.period);
            const dB = _subDayToDow(act.b.day), sB = _subSessToCode(act.b.session), pB = Number(act.b.period);
            if (!dA || !dB || !pA || !pB) return;
            const p1 = `${dA}:${sA}:${pA}`, p2 = `${dB}:${sB}:${pB}`;
            const symKey = `swap|${cU}|${p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`}`;
            if (seenStructKey.has(symKey)) return;
            seenStructKey.add(symKey);
            allItems.forEach((it) => {
              if (it.cls !== cU) return;
              if (it.dow === dA && it.sess === sA && it.period === pA) { it.dow = dB; it.sess = sB; it.period = pB; it.adjusted = it.adjusted || 'đổi tiết'; }
              else if (it.dow === dB && it.sess === sB && it.period === pB) { it.dow = dA; it.sess = sA; it.period = pA; it.adjusted = it.adjusted || 'đổi tiết'; }
            });
            if (!appliedTags.includes('đổi tiết')) appliedTags.push('đổi tiết');
          } else if (tp === 'add' && act.className) {
            const cU = stripVi(act.className).replace(/\s+/g, '');
            const dN = _subDayToDow(act.day || meta.day), sN = _subSessToCode(act.session || meta.session), pN = Number(act.period || meta.period);
            const tObj = resolveT(act.toTeacher || act.teacher || meta.toTeacher, fm);
            if (dN && pN && tObj.name) {
              allItems.push({ teacher: tObj.name, displayName: tObj.displayName, origTeacher: tObj.name, origDisplay: tObj.displayName, dow: dN, sess: sN, period: pN, cls: cU, subj: String(act.subject || meta.subject || ''), adjusted: 'bổ sung' });
            }
          } else if (tp === 'clear' && act.className) {
            const cU = stripVi(act.className).replace(/\s+/g, '');
            const dC = _subDayToDow(act.day || meta.day), sC = _subSessToCode(act.session || meta.session), pC = Number(act.period || meta.period);
            for (let i = allItems.length - 1; i >= 0; i--) {
              const it = allItems[i];
              if (it.cls === cU && it.dow === dC && it.sess === sC && it.period === pC) allItems.splice(i, 1);
            }
          } else if (tp === 'sub' && act.className) {
            const cU = stripVi(act.className).replace(/\s+/g, '');
            const dS = _subDayToDow(act.day || meta.day), sS = _subSessToCode(act.session || meta.session), pS = Number(act.period || meta.period);
            const tSub = resolveT(act.toTeacher || meta.toTeacher, fm);
            if (dS && pS && tSub.name) {
              allItems.forEach((it) => {
                if (it.cls === cU && it.dow === dS && it.sess === sS && it.period === pS) {
                  it.subTeacher = tSub.name;
                  it.subDisplay = tSub.displayName;
                }
              });
            }
          }
        });
      } catch (_) {}
    }

    const res = { items: allItems, appliedTags };
    adjSlotsCache.set(cKey, res);
    return res;
  }

  function verifyEntryAgainstTkb(e) {
    if (!e || !e.date || !e.className) return { status: 'unknown', label: '', detail: '' };
    const matchedTkb = pickTkbForDate(e.date);
    if (!matchedTkb) {
      return { status: 'no_week_tkb', label: 'Chưa có TKB tuần này', detail: '' };
    }
    const p = String(e.date || '').split('-');
    if (p.length !== 3) return { status: 'unknown', label: '', detail: '' };
    const dObj = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12);
    const dow = dObj.getDay() === 0 ? 8 : dObj.getDay() + 1;
    if (dow < 2 || dow > 7) return { status: 'unknown', label: '', detail: '' };
    const wantSess = e.session === 'Chiều' ? 'C' : 'S';
    const wantPer = Number(e.period) || 1;
    const wantCls = stripVi(e.className).replace(/\s+/g, '');
    const wantAbs = stripVi(e.absentTeacher || '');
    const wantAbsDisp = stripVi(e.absentDisplay || '');
    const targetWkMon = e.weekStart || mondayIso(e.date);

    const adj = getAdjustedWeekItems(matchedTkb, targetWkMon);
    const slotHits = (adj.items || []).filter((it) => it.dow === dow && it.sess === wantSess && it.period === wantPer && it.cls === wantCls);

    const actualTeachers = [];
    let matchedAbsent = false;
    let adjReason = '';
    slotHits.forEach((it) => {
      const disp = it.displayName || it.teacher;
      if (disp && !actualTeachers.includes(disp)) actualTeachers.push(disp);
      const n1 = stripVi(it.teacher || '');
      const n2 = stripVi(it.displayName || '');
      const n3 = stripVi(it.origTeacher || '');
      const n4 = stripVi(it.origDisplay || '');
      if (
        (wantAbs && (n1 === wantAbs || n2 === wantAbs || n3 === wantAbs || n4 === wantAbs)) ||
        (wantAbsDisp && (n1 === wantAbsDisp || n2 === wantAbsDisp || n3 === wantAbsDisp || n4 === wantAbsDisp))
      ) {
        matchedAbsent = true;
        if (it.adjusted) adjReason = it.adjusted;
      }
    });

    if (matchedAbsent) {
      const lbl = adjReason ? `✓ Khớp TKB (sau ${adjReason})` : '✓ Khớp TKB';
      return { status: 'ok', label: lbl, detail: `Đối chiếu: ${matchedTkb.name || matchedTkb.effIso}${adjReason ? ` • đã áp ${adjReason}` : ''}` };
    }
    const baseNote = adj.appliedTags && adj.appliedTags.length ? ` • sau ${adj.appliedTags.join('/')}` : '';
    const detail = actualTeachers.length
      ? `Trên TKB (${matchedTkb.effIso}${baseNote}): ${actualTeachers.join(', ')}`
      : `Trên TKB (${matchedTkb.effIso}${baseNote}): trống / không có tiết này`;
    return { status: 'mismatch', label: '⚠ Lệch TKB', detail };
  }

  function renderTkbCheckBadge(e) {
    const chk = verifyEntryAgainstTkb(e);
    if (chk.status === 'ok') {
      return `<span class="sl-pill" style="background:#dcfce7;color:#166534;border:1px solid #86efac;" title="${esc(chk.detail)}">${esc(chk.label)}</span>`;
    }
    if (chk.status === 'mismatch') {
      return `<div style="font-size:10.5px;font-weight:700;color:#b45309;background:#fef3c7;border:1px solid #fcd34d;border-radius:4px;padding:1px 5px;display:inline-block;" title="${esc(chk.detail)}">${esc(chk.label)} · ${esc(chk.detail)}</div>`;
    }
    if (chk.status === 'no_week_tkb') {
      return `<span class="sl-pill" style="background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;" title="Chưa tìm thấy phiên TKB áp dụng cho ngày ${esc(e.date)}">${esc(chk.label)}</span>`;
    }
    return '';
  }

  function syncEntriesToSubstituteJournal(entries, opts) {
    const silent = !!(opts && opts.silent);
    const replaceWeek = !!(opts && opts.replaceWeek);
    const explicitWeeks = (opts && Array.isArray(opts.weekStarts)) ? opts.weekStarts.filter(Boolean) : [];
    const list = (Array.isArray(entries) ? entries : []).filter((e) => e && e.status !== 'rejected' && e.date);
    if (!list.length && !(replaceWeek && explicitWeeks.length)) return { ok: false, reason: 'empty', count: 0, removed: 0, weeks: [] };
    let store;
    try {
      store = JSON.parse(localStorage.getItem(SUB_STORE_KEY) || '{}') || {};
    } catch (_) {
      store = {};
    }
    const sch = (store.items && store.activeId) ? store.items[store.activeId] : null;
    if (!sch) {
      if (!silent && global.showAppToast) global.showAppToast('Chưa có bộ TKB đang mở trong mục Xếp dạy thay!');
      return { ok: false, reason: 'no_schedule', count: 0, removed: 0, weeks: [] };
    }
    if (!Array.isArray(sch.versions)) sch.versions = [];

    let synced = 0;
    let added = 0;
    let updated = 0;
    const touchedWeeks = [];
    const seenWeeks = new Set();
    const keepSyncByWeek = {};
    const keepSubLogByWeek = {};
    const pushedSyncIds = [];

    explicitWeeks.forEach((wkMon) => {
      if (!keepSyncByWeek[wkMon]) keepSyncByWeek[wkMon] = new Set();
      if (!keepSubLogByWeek[wkMon]) keepSubLogByWeek[wkMon] = new Set();
    });

    list.forEach((e) => {
      const wkMon = e.weekStart || mondayIso(e.date);
      if (!keepSyncByWeek[wkMon]) keepSyncByWeek[wkMon] = new Set();
      if (!keepSubLogByWeek[wkMon]) keepSubLogByWeek[wkMon] = new Set();
      const wkSat = addDays(wkMon, 5);
      const verId = 'sl_wk_' + wkMon;
      const verName = `Tuần ${fmtDdMm(wkMon)}–${fmtDdMm(wkSat)}`;
      // Ưu tiên ghi thẳng vào đợt duy nhất của tuần đó (wk_* hoặc đã khớp weekStart), tránh sinh thêm đợt riêng
      let ver = sch.versions.find((v) => v && (
        (v.weekStart && v.weekStart === wkMon) ||
        v.id === verId ||
        (v.source === 'sublog' && v.weekStart === wkMon)
      ));
      if (!ver) {
        ver = {
          id: verId,
          name: verName,
          createdAt: new Date().toLocaleDateString('vi-VN'),
          source: 'sublog',
          weekStart: wkMon,
          plan: [],
          absences: []
        };
        sch.versions.push(ver);
      }
      if (!Array.isArray(ver.plan)) ver.plan = [];
      if (!Array.isArray(ver.absences)) ver.absences = [];

      const planItem = buildSubJournalPlanItem(sch, e);
      if (!planItem) return;

      const syncId = planItem.meta.syncId;
      const subLogId = planItem.meta.subLogId;
      if (syncId) {
        keepSyncByWeek[wkMon].add(String(syncId));
        pushedSyncIds.push(String(syncId));
      }
      if (subLogId) keepSubLogByWeek[wkMon].add(String(subLogId));

      const slotSig = `${e.date}|${planItem.meta.session}|${planItem.meta.period}|${planItem.meta.className.toUpperCase()}|${stripVi(planItem.meta.fromTeacher)}`;
      const existIdx = ver.plan.findIndex((p) => {
        const m = (p && p.meta) || {};
        if (subLogId && m.subLogId && String(m.subLogId) === subLogId) return true;
        if (m.syncId && String(m.syncId) === syncId) return true;
        if (m.source === 'sublog') {
          const mSig = `${m.date || ''}|${m.session || ''}|${m.period || ''}|${String(m.className || '').toUpperCase()}|${stripVi(m.fromTeacher || '')}`;
          if (mSig === slotSig) return true;
        }
        return false;
      });
      if (existIdx >= 0) {
        ver.plan[existIdx] = planItem;
        updated++;
      } else {
        ver.plan.push(planItem);
        added++;
      }
      synced++;
      if (!seenWeeks.has(verName)) {
        seenWeeks.add(verName);
        touchedWeeks.push(verName);
      }
    });

    const removedSyncIds = [];
    if (replaceWeek) {
      Object.keys(keepSyncByWeek).forEach((wkMon) => {
        const wkSat = addDays(wkMon, 5);
        const verId = 'sl_wk_' + wkMon;
        const verName = `Web Dạy thay - Tuần ${fmtDdMm(wkMon)}–${fmtDdMm(wkSat)}`;
        const ver = sch.versions.find((v) => v && (v.id === verId || (v.source === 'sublog' && v.weekStart === wkMon)));
        if (!ver || !Array.isArray(ver.plan)) return;
        const keepS = keepSyncByWeek[wkMon];
        const keepL = keepSubLogByWeek[wkMon];
        ver.plan = ver.plan.filter((p) => {
          const m = (p && p.meta) || {};
          const sid = String(m.syncId || m.sourceId || '');
          const lid = String(m.subLogId || '');
          const isSubLogItem = m.source === 'sublog' || sid.startsWith('sublog_');
          if (!isSubLogItem) return true;
          const keep = (sid && keepS.has(sid)) || (lid && keepL.has(lid));
          if (!keep) {
            const tombId = sid || (lid ? 'sublog_' + lid : '');
            if (tombId) removedSyncIds.push(tombId);
          }
          return keep;
        });
        if (!seenWeeks.has(verName)) {
          seenWeeks.add(verName);
          touchedWeeks.push(verName);
        }
      });
    }

    try {
      localStorage.setItem(SUB_STORE_KEY, JSON.stringify(store));
      if (global.TwoWaySync) {
        if (pushedSyncIds.length && typeof global.TwoWaySync.clearTombstones === 'function') {
          global.TwoWaySync.clearTombstones(pushedSyncIds);
        }
        if (removedSyncIds.length && typeof global.TwoWaySync.recordTombstones === 'function') {
          global.TwoWaySync.recordTombstones(removedSyncIds, 0);
        }
      }
    } catch (_) {
      return { ok: false, reason: 'storage_error', count: 0, removed: 0, weeks: [] };
    }
    notifySubStoreChanged(silent);
    return { ok: true, count: synced, added, updated, removed: removedSyncIds.length, weeks: touchedWeeks };
  }

  function removeEntryFromSubstituteJournal(entry) {
    if (!entry || !entry.id) return false;
    let store;
    try {
      store = JSON.parse(localStorage.getItem(SUB_STORE_KEY) || '{}') || {};
    } catch (_) {
      return false;
    }
    const items = store && store.items && typeof store.items === 'object' ? Object.values(store.items) : [];
    if (!items.length) return false;

    const targetId = String(entry.id);
    const targetSyncId = 'sublog_' + targetId;
    let removed = false;
    items.forEach((sch) => {
      if (!sch || !Array.isArray(sch.versions)) return;
      sch.versions.forEach((v) => {
        if (!v || !Array.isArray(v.plan)) return;
        const before = v.plan.length;
        v.plan = v.plan.filter((p) => {
          const m = (p && p.meta) || {};
          return String(m.subLogId || '') !== targetId && String(m.syncId || '') !== targetSyncId;
        });
        if (v.plan.length !== before) removed = true;
      });
    });
    if (removed) {
      try {
        localStorage.setItem(SUB_STORE_KEY, JSON.stringify(store));
        if (global.TwoWaySync && typeof global.TwoWaySync.recordTombstones === 'function') {
          global.TwoWaySync.recordTombstones([targetSyncId], 0);
        }
      } catch (_) {}
      notifySubStoreChanged(true);
    }
    return removed;
  }

  function classifyLeaveReason(reason) {
    const r = stripVi(reason);
    if (!r) return '';
    if (/cong tac|tap huan|coi thi|cham thi|che do|hop|hoi thi|doan|chuyen mon/.test(r)) return 'work';
    if (/rieng|ca nhan|gia dinh/.test(r)) return 'personal';
    return '';
  }

  function getEffectiveLeaves() {
    if (Array.isArray(st.leaves) && st.leaves.length) return st.leaves;
    try {
      const raw = localStorage.getItem('tkb_web_leave_cache_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed && parsed.entries) ? parsed.entries : [];
      return arr.filter((e) => e && e.status !== 'rejected' && e.teacherName && e.date).map((e) => ({
        t: e.teacherName,
        td: e.teacherDisplay || e.teacherName,
        d: e.date,
        w: e.weekStart || mondayIso(e.date),
        s: e.scope || 'full',
        mp: Array.isArray(e.morningPeriods) ? e.morningPeriods : [],
        ap: Array.isArray(e.afternoonPeriods) ? e.afternoonPeriods : [],
        r: String(e.reason || '').trim(),
        k: classifyLeaveReason(e.reason)
      }));
    } catch (_) {
      return [];
    }
  }

  function findLeaveMatch(entry) {
    if (!entry || !entry.absentTeacher || !entry.date) return null;
    const leaves = getEffectiveLeaves();
    const absKey = stripVi(entry.absentTeacher);
    const absDispKey = stripVi(entry.absentDisplay || '');
    for (let i = 0; i < leaves.length; i++) {
      const lv = leaves[i];
      if (!lv || lv.d !== entry.date) continue;
      const lt = stripVi(lv.t);
      const ltd = stripVi(lv.td || '');
      if (lt !== absKey && ltd !== absKey && lt !== absDispKey) continue;
      const sc = lv.s || 'full';
      if (sc === 'full') return lv;
      if (sc === 'morning' && entry.session === 'Sáng') return lv;
      if (sc === 'afternoon' && entry.session === 'Chiều') return lv;
      if (sc === 'periods') {
        const arr = entry.session === 'Chiều' ? (lv.ap || []) : (lv.mp || []);
        if (arr.indexOf(Number(entry.period || 0)) >= 0) return lv;
      }
    }
    return null;
  }

  function renderLeaveCrossBadge(entry) {
    const lv = findLeaveMatch(entry);
    if (!lv) return '<span class="sl-pill is-lv-muted">Chưa có đơn nghỉ</span>';
    if (lv.k === 'personal') {
      if (entry.category === 'paid_sub') {
        return '<span class="sl-pill is-warn-pers" title="Đơn báo nghỉ gốc là Lý do riêng — cùng môn không tính giờ">⚠️ Đơn nghỉ: Việc riêng</span>';
      }
      return '<span class="sl-pill is-lv-muted">Đơn nghỉ: Việc riêng</span>';
    }
    return `<span class="sl-pill is-lv-ok">✓ Đơn nghỉ: ${esc(lv.r || 'Công tác')}</span>`;
  }

  function computeUncoveredLeaveSlots(wkMon) {
    if (!wkMon) return [];
    const wkSat = addDays(wkMon, 5);
    const leaves = getEffectiveLeaves().filter((lv) => lv && lv.d >= wkMon && lv.d <= wkSat);
    if (!leaves.length) return [];
    const bridge = global.__TKB_APP_BRIDGE__;
    const appSt = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const gridSpec = appSt && appSt.gridSpec;
    const teachersList = (appSt && Array.isArray(appSt.teachersList)) ? appSt.teachersList : [];
    if (!gridSpec || !teachersList.length) return [];

    const colToDow = {};
    for (let d = 1; d <= 6; d++) {
      const ci = findDayColIdx(gridSpec, d);
      if (ci >= 0) colToDow[ci] = d + 1;
    }

    const covered = new Set();
    (st.entries || []).forEach((e) => {
      if (!e || e.status === 'rejected' || e.date < wkMon || e.date > wkSat) return;
      const sc = e.session === 'Chiều' ? 'C' : 'S';
      covered.add(`${e.date}|${sc}|${Number(e.period)}|${String(e.className || '').trim().toUpperCase()}`);
    });

    const out = [];
    const seenOut = new Set();
    leaves.forEach((lv) => {
      const p = String(lv.d || '').split('-');
      if (p.length !== 3) return;
      const dObj = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12);
      const dow = dObj.getDay() === 0 ? 8 : dObj.getDay() + 1;
      if (dow < 2 || dow > 7) return;
      const lt = stripVi(lv.t);
      const ltd = stripVi(lv.td || '');
      const tObj = teachersList.find((t) => stripVi(t.name) === lt || stripVi(t.displayName || '') === lt || stripVi(t.name) === ltd);
      if (!tObj || !tObj.timetable || !tObj.timetable.cells) return;
      (gridSpec.sessions || []).forEach((sess, sIdx) => {
        const isAft = stripVi(sess.key || sess.label || '').includes('chieu') || sIdx === 1;
        const sc = isAft ? 'C' : 'S';
        const sessName = isAft ? 'Chiều' : 'Sáng';
        const scMode = lv.s || 'full';
        if (scMode === 'morning' && isAft) return;
        if (scMode === 'afternoon' && !isAft) return;
        (sess.rows || []).forEach((row, rIdx) => {
          const pm = String((row && (row.label || row.name)) || (rIdx + 1)).match(/(\d+)/);
          const pNum = pm ? Number(pm[1]) : (rIdx + 1);
          if (pNum < 1 || pNum > 5) return;
          if (scMode === 'periods') {
            const pArr = isAft ? (lv.ap || []) : (lv.mp || []);
            if (pArr.indexOf(pNum) < 0) return;
          }
          const rowCells = (tObj.timetable.cells[sIdx] && tObj.timetable.cells[sIdx][rIdx]) || [];
          for (let cIdx = 0; cIdx < rowCells.length; cIdx++) {
            if ((colToDow[cIdx] || (cIdx + 2)) !== dow) continue;
            const arr = rowCells[cIdx];
            if (!Array.isArray(arr) || !arr.length) continue;
            arr.forEach((cell) => {
              if (!cell) return;
              const subj = String(cell.subject || cell.subjectName || '').trim();
              if (/^(cc|chao co|shl|sinh hoat lop)$/i.test(stripVi(subj))) return;
              const clsArr = Array.isArray(cell.students) && cell.students.length ? cell.students : (cell.className ? [cell.className] : []);
              clsArr.forEach((rawCls) => {
                const cls = String(rawCls || '').trim().toUpperCase();
                if (!cls) return;
                const key = `${lv.d}|${sc}|${pNum}|${cls}`;
                if (covered.has(key) || seenOut.has(key)) return;
                seenOut.add(key);
                out.push({
                  key, date: lv.d, dow, session: sessName, period: pNum, className: cls,
                  absentTeacher: tObj.name, absentDisplay: tObj.displayName || tObj.name,
                  absentSubject: subj, leaveReason: lv.r || '', leaveKind: lv.k || ''
                });
              });
            });
          }
        });
      });
    });
    return out.sort((a, b) => a.date.localeCompare(b.date) || (a.session === b.session ? a.period - b.period : (a.session === 'Sáng' ? -1 : 1)));
  }

  function loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return false;
      st.today = d.today || '';
      st.formKey = d.formKey || '';
      st.schoolName = d.schoolName || 'Trường THPT Sáng Sơn';
      st.publicFormUrl = d.publicFormUrl || DEFAULT_PUBLIC_URL;
      st.note = d.note || st.note;
      st.accepting = d.accepting !== false;
      st.lockedWeeks = d.lockedWeeks || {};
      if (d.tkbMeta) st.tkbMeta = Object.assign({}, st.tkbMeta, d.tkbMeta);
      if (Array.isArray(d.tkbHistoryMeta)) st.tkbHistoryMeta = d.tkbHistoryMeta;
      st.teacherCount = Number(d.teacherCount) || 0;
      st.teachersWithPhoneCount = Number(d.teachersWithPhoneCount) || 0;
      st.entries = Array.isArray(d.entries) ? d.entries : [];
      st.leaves = Array.isArray(d.leaves) ? d.leaves : [];
      syncAppliedToTkbCache();
      return true;
    } catch (_) {
      return false;
    }
  }

  function buildPublicLink() {
    const cfg = loadCloudCfg();
    const url = String(cfg.url || '').trim();
    const fk = String(st.formKey || '').trim() || EMBEDDED_FORM_KEY;
    let base = String(st.publicFormUrl || DEFAULT_PUBLIC_URL).trim() || DEFAULT_PUBLIC_URL;
    const sep = base.includes('?') ? '&' : '?';
    const m = url.match(/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec/i);
    const scriptId = (m && m[1]) ? m[1] : '';
    const isDefaultHost = base.replace(/\/+$/, '').toLowerCase() === DEFAULT_PUBLIC_URL.replace(/\/+$/, '').toLowerCase();
    if (isDefaultHost && (!scriptId || scriptId === EMBEDDED_SCRIPT_ID)) {
      if (fk === EMBEDDED_FORM_KEY) return base;
      return `${base}${sep}k=${encodeURIComponent(fk)}`;
    }
    if (scriptId) return `${base}${sep}s=${encodeURIComponent(scriptId)}&k=${encodeURIComponent(fk)}`;
    if (url) return `${base}${sep}api=${encodeURIComponent(url)}&k=${encodeURIComponent(fk)}`;
    return base;
  }

  // ==================== TRÍCH XUẤT DANH BẠ + TKB RÚT GỌN TỪ TKB ALL-IN-ONE ====================
  function findDayColIdx(gridSpec, dow) {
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

  function buildPhoneMapLocal() {
    const map = new Map();
    const cleanNum = (v) => {
      let d = String(v || '').replace(/\D+/g, '');
      if (d.startsWith('84') && d.length >= 11) d = '0' + d.slice(2);
      return d;
    };
    const addTel = (name, phone) => {
      const k = stripVi(name);
      const d = cleanNum(phone);
      if (k && d.length >= 4 && !map.has(k)) map.set(k, d);
    };
    try {
      const raw = localStorage.getItem('fet_img_exporter_contacts_v1') || '';
      if (raw) {
        const parsed = JSON.parse(raw);
        const tMap = Object.assign(
          {},
          (parsed && parsed.teachers && typeof parsed.teachers === 'object') ? parsed.teachers : {},
          (parsed && parsed.teacher && typeof parsed.teacher === 'object') ? parsed.teacher : {}
        );
        Object.keys(tMap).forEach((k) => {
          const rec = tMap[k];
          const num = cleanNum(rec && (rec.zalo || rec.phone || rec.tel || rec.sdt));
          if (num.length < 4) return;
          addTel(k, num);
          if (rec && rec.name) addTel(rec.name, num);
          if (rec && rec.displayName) addTel(rec.displayName, num);
        });
      }
    } catch (_) {}
    return map;
  }

  function buildEmailMapLocal() {
    const map = new Map();
    const cleanMail = (v) => {
      const s = String(v || '').trim().toLowerCase();
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : '';
    };
    const addMail = (name, mail) => {
      const k = stripVi(name);
      const m = cleanMail(mail);
      if (k && m && !map.has(k)) map.set(k, m);
    };
    try {
      const raw = localStorage.getItem('fet_img_exporter_contacts_v1') || '';
      if (raw) {
        const parsed = JSON.parse(raw);
        const tMap = Object.assign(
          {},
          (parsed && parsed.teachers && typeof parsed.teachers === 'object') ? parsed.teachers : {},
          (parsed && parsed.teacher && typeof parsed.teacher === 'object') ? parsed.teacher : {}
        );
        Object.keys(tMap).forEach((k) => {
          const rec = tMap[k];
          const mail = cleanMail(rec && (rec.email || rec.mail));
          if (!mail) return;
          addMail(k, mail);
          if (rec && rec.name) addMail(rec.name, mail);
          if (rec && rec.displayName) addMail(rec.displayName, mail);
        });
      }
    } catch (_) {}
    return map;
  }

  function buildRosterAndTkbPayload() {
    const bridge = global.__TKB_APP_BRIDGE__;
    const appSt = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const staffList = (global.ToChuyenMon && typeof global.ToChuyenMon.loadStaffList === 'function')
      ? global.ToChuyenMon.loadStaffList() : [];
    const phoneMap = buildPhoneMapLocal();
    const emailMap = buildEmailMapLocal();

    const findStaff = (rawName, dispName) => {
      if (global.ToChuyenMon && typeof global.ToChuyenMon.findStaffForTeacher === 'function') {
        try {
          const hit = global.ToChuyenMon.findStaffForTeacher(rawName, dispName);
          if (hit) return hit;
        } catch (_) {}
      }
      const nr = stripVi(rawName);
      const nd = stripVi(dispName);
      return staffList.find((s) => stripVi(s.name) === nd || stripVi(s.name) === nr) || null;
    };

    const roster = [];
    const seenTea = new Set();
    const classesSet = new Set();
    const subjectsSet = new Set();
    const teacherSubjects = {};
    const slots = {};

    const addSubj = (teaName, subj) => {
      let s = String(subj || '').trim();
      if (!s) return;
      const k = stripVi(s).replace(/[^a-z0-9\s]/g, '').trim();
      if (!k || k === 'cc' || k === 'chao co' || k === 'shl' || k === 'sinh hoat lop' || k === 'sh') return;
      s = s
        .replace(/^(?:ôn\s*tập|ôn\s*thi|ôn\s*tn|chuyên\s*đề|bồi\s*dưỡng)\s*/i, '')
        .replace(/^(?:ôn|cđ|bd)(?:\s+|(?=[A-ZĐÀ-Ỹ]))/i, '')
        .trim();
      if (!s) return;
      subjectsSet.add(s);
      if (!teaName) return;
      if (!teacherSubjects[teaName]) teacherSubjects[teaName] = [];
      if (!teacherSubjects[teaName].includes(s)) teacherSubjects[teaName].push(s);
    };

    const lvRoster = (global.LeavePlanner && typeof global.LeavePlanner.buildRosterPayload === 'function')
      ? global.LeavePlanner.buildRosterPayload() : [];
    const lvPhoneByName = new Map();
    const lvDeptByName = new Map();
    lvRoster.forEach((r) => {
      if (!r || !r.name) return;
      if (r.phoneLast4) {
        lvPhoneByName.set(stripVi(r.name), r.phoneLast4);
        if (r.displayName) lvPhoneByName.set(stripVi(r.displayName), r.phoneLast4);
      }
      if (r.dept) {
        lvDeptByName.set(stripVi(r.name), r.dept);
        if (r.displayName) lvDeptByName.set(stripVi(r.displayName), r.dept);
      }
    });

    const teachersList = (appSt && Array.isArray(appSt.teachersList)) ? appSt.teachersList : [];
    const classesList = (appSt && Array.isArray(appSt.classesList)) ? appSt.classesList : [];
    classesList.forEach((c) => {
      const nm = String((c && c.name) || '').trim().toUpperCase();
      if (nm) classesSet.add(nm);
    });

    const gridSpec = appSt && appSt.gridSpec;
    const colToDow = {};
    if (gridSpec && Array.isArray(gridSpec.columns)) {
      for (let dow = 1; dow <= 6; dow++) {
        const ci = findDayColIdx(gridSpec, dow);
        if (ci >= 0) colToDow[ci] = dow + 1; // 2..7
      }
    }

    teachersList.forEach((t) => {
      if (!t || !t.name) return;
      const nm = String(t.name).trim();
      if (!nm || seenTea.has(nm)) return;
      seenTea.add(nm);
      const disp = String(t.displayName || nm).trim();
      const staff = findStaff(nm, disp);
      const tel = phoneMap.get(stripVi(nm)) || phoneMap.get(stripVi(disp)) || (staff ? phoneMap.get(stripVi(staff.name)) : '') || '';
      const last4 = lvPhoneByName.get(stripVi(nm)) || lvPhoneByName.get(stripVi(disp)) || (tel.length >= 4 ? tel.slice(-4) : '');
      const mail = emailMap.get(stripVi(nm)) || emailMap.get(stripVi(disp)) || (staff ? emailMap.get(stripVi(staff.name)) : '') || '';
      roster.push({
        name: nm,
        displayName: disp,
        dept: lvDeptByName.get(stripVi(nm)) || (staff && staff.dept) || '',
        phoneLast4: last4,
        email: mail
      });
      if (staff && staff.subject) addSubj(nm, staff.subject);

      // Trích tiết dạy gọn: [dow(2..7), 'S'|'C', period(1..5), className, subject]
      if (gridSpec && t.timetable && t.timetable.cells) {
        const teaSlots = [];
        const seenSlot = new Set();
        (gridSpec.sessions || []).forEach((sess, sIdx) => {
          const isAft = stripVi(sess.key || sess.label || '').includes('chieu') || stripVi(sess.key || '').includes('afternoon') || sIdx === 1;
          const sessCode = isAft ? 'C' : 'S';
          (sess.rows || []).forEach((row, rIdx) => {
            const pm = String((row && (row.label || row.name)) || (rIdx + 1)).match(/(\d+)/);
            const pNum = pm ? Number(pm[1]) : (rIdx + 1);
            if (pNum < 1 || pNum > 5) return;
            const rowCells = (t.timetable.cells[sIdx] && t.timetable.cells[sIdx][rIdx]) || [];
            for (let cIdx = 0; cIdx < rowCells.length; cIdx++) {
              const dow = colToDow[cIdx] || (cIdx + 2);
              if (dow < 2 || dow > 7) continue;
              const arr = rowCells[cIdx];
              if (!Array.isArray(arr) || !arr.length) continue;
              arr.forEach((cell) => {
                if (!cell) return;
                const subj = String(cell.subject || cell.subjectName || '').trim();
                const clsArr = Array.isArray(cell.students) && cell.students.length
                  ? cell.students
                  : (cell.className ? [cell.className] : []);
                clsArr.forEach((rawCls) => {
                  const cls = String(rawCls || '').trim().toUpperCase();
                  if (!cls) return;
                  classesSet.add(cls);
                  if (subj) addSubj(nm, subj);
                  const sk = `${dow}|${sessCode}|${pNum}|${cls}`;
                  if (seenSlot.has(sk)) return;
                  seenSlot.add(sk);
                  teaSlots.push([dow, sessCode, pNum, cls, subj]);
                });
              });
            }
          });
        });
        if (teaSlots.length) slots[nm] = teaSlots;
      }
    });

    let sessionName = '';
    try {
      const sel = document.getElementById('selActiveSession');
      if (sel && sel.selectedOptions && sel.selectedOptions[0]) {
        sessionName = sel.selectedOptions[0].textContent.trim();
      }
    } catch (_) {}

    // Nhận diện ngày áp dụng thực tế theo bản PC (ưu tiên actSess.effectiveDate → settings.effectiveDate → tên phiên/tệp)
    const actSess = (appSt && Array.isArray(appSt.savedSessions) && appSt.activeSessionId)
      ? appSt.savedSessions.find((s) => s && s.id === appSt.activeSessionId)
      : null;
    const rawEffCandidates = [
      actSess && actSess.effectiveDate,
      actSess && actSess.settings && actSess.settings.effectiveDate,
      appSt && appSt.settings && appSt.settings.effectiveDate,
      actSess && actSess.name,
      actSess && actSess.sourceFileName,
      sessionName,
      appSt && appSt.loadedFileName
    ];
    let effectiveIso = '';
    for (let i = 0; i < rawEffCandidates.length; i++) {
      const iso = extractIsoFromText(rawEffCandidates[i]);
      if (iso) { effectiveIso = iso; break; }
    }
    const effectiveWeek = effectiveIso ? mondayIso(effectiveIso) : mondayIso(todayIso());

    // Lưu bản TKB gốc sạch trước khi áp đổi buổi/đổi tiết để tuần kế tiếp không bị kế thừa nhầm
    const baseSlots = {};
    Object.keys(slots).forEach((k) => {
      baseSlots[k] = (slots[k] || []).map((arr) => arr.slice());
    });

    // Áp các thay đổi cấu trúc TKB (đổi buổi, đổi tiết, hoán đổi, thêm/học bù, sửa/xóa tiết)
    const webPushMode = (() => {
      try { return localStorage.getItem('tkb_web_push_mode_v1') || 'applied_tagged'; } catch (_) { return 'applied_tagged'; }
    })();
    let appliedStructCount = 0;
    let matchedScheduleName = '';
    let usedLiveAdj = false;
    if (webPushMode !== 'base' && typeof global.getSubstituteAdjustedTeacherCells === 'function') {
      try {
        const adjRes = global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true, ignoreOverlayFilter: true });
        if (adjRes && adjRes.teacherCellsMap && adjRes.planCount > 0 && gridSpec) {
          const tagOn = webPushMode === 'applied_tagged';
          const tagMap = { 'Học bù': 'Bù', 'Đổi buổi': 'Đổi buổi', 'Đổi giờ': 'Đổi giờ', 'Đổi môn': 'Đổi môn', 'Dạy thay': 'Thay' };
          const adjSlots = {};
          let adjChangedCnt = 0;
          teachersList.forEach((t) => {
            if (!t || !t.name) return;
            const nm = String(t.name).trim();
            if (!nm) return;
            const tGrid = adjRes.teacherCellsMap.get(nm);
            if (!tGrid) {
              if (slots[nm] && slots[nm].length) adjSlots[nm] = slots[nm].slice();
              return;
            }
            const teaSlots = [];
            const seenSlot = new Set();
            (gridSpec.sessions || []).forEach((sess, sIdx) => {
              const isAft = stripVi(sess.key || sess.label || '').includes('chieu') || stripVi(sess.key || '').includes('afternoon') || sIdx === 1;
              const sessCode = isAft ? 'C' : 'S';
              (sess.rows || []).forEach((row, rIdx) => {
                const pm = String((row && (row.label || row.name)) || (rIdx + 1)).match(/(\d+)/);
                const pNum = pm ? Number(pm[1]) : (rIdx + 1);
                if (pNum < 1 || pNum > 5) return;
                const rowCells = (tGrid[sIdx] && tGrid[sIdx][rIdx]) || [];
                for (let cIdx = 0; cIdx < rowCells.length; cIdx++) {
                  const dow = colToDow[cIdx] || (cIdx + 2);
                  if (dow < 2 || dow > 7) continue;
                  const arr = rowCells[cIdx];
                  if (!Array.isArray(arr) || !arr.length) continue;
                  arr.forEach((cell) => {
                    if (!cell) return;
                    let subj = String(cell.subject || cell.subjectName || '').trim();
                    const cTag = String(cell.changeTag || '').trim();
                    if (cTag) {
                      adjChangedCnt++;
                      const shortTg = tagMap[cTag] || cTag;
                      if (tagOn && shortTg && !subj.includes(`[${shortTg}]`)) {
                        subj = subj ? `${subj} [${shortTg}]` : `[${shortTg}]`;
                      }
                    }
                    const clsArr = Array.isArray(cell.students) && cell.students.length
                      ? cell.students
                      : (cell.className ? [cell.className] : []);
                    clsArr.forEach((rawCls) => {
                      const cls = String(rawCls || '').trim().toUpperCase();
                      if (!cls) return;
                      classesSet.add(cls);
                      if (subj) addSubj(nm, subj);
                      const sk = `${dow}|${sessCode}|${pNum}|${cls}`;
                      if (seenSlot.has(sk)) return;
                      seenSlot.add(sk);
                      teaSlots.push([dow, sessCode, pNum, cls, subj]);
                    });
                  });
                }
              });
            });
            if (teaSlots.length) adjSlots[nm] = teaSlots;
          });
          if (Object.keys(adjSlots).length > 0) {
            Object.keys(slots).forEach((k) => { delete slots[k]; });
            Object.keys(adjSlots).forEach((k) => { slots[k] = adjSlots[k]; });
            appliedStructCount = adjChangedCnt || adjRes.planCount;
            usedLiveAdj = true;
          }
        }
      } catch (_) {}
    }
    if (!usedLiveAdj && webPushMode !== 'base') try {
      const rawSubStore = localStorage.getItem(SUB_STORE_KEY);
      const subStore = rawSubStore ? JSON.parse(rawSubStore) : null;
      const itemsMap = (subStore && subStore.items && typeof subStore.items === 'object') ? subStore.items : {};
      const allSch = Object.values(itemsMap).filter((x) => x && Array.isArray(x.versions));
      const schEffWeek = (x) => {
        if (!x) return '';
        const iso = extractIsoFromText(x.effectiveDate || (x.settings && (x.settings.effectiveDate || x.settings.weekStart)) || x.name || '');
        return iso ? mondayIso(iso) : '';
      };
      let curSch = null;
      // Ưu tiên khớp đúng NGÀY ÁP DỤNG (tuần hiệu lực) của bản PC trước
      if (effectiveWeek) {
        curSch = allSch.find((x) => schEffWeek(x) === effectiveWeek) || null;
      }
      if (!curSch && sessionName) {
        const sNorm = stripVi(sessionName);
        curSch = allSch.find((x) => stripVi(x.name || '') === sNorm && (!schEffWeek(x) || schEffWeek(x) === effectiveWeek))
          || allSch.find((x) => {
            const xn = stripVi(x.name || '');
            return xn && (sNorm.includes(xn) || xn.includes(sNorm)) && (!schEffWeek(x) || schEffWeek(x) === effectiveWeek);
          })
          || null;
      }
      if (!curSch && subStore && subStore.activeId && itemsMap[subStore.activeId]) {
        const actItem = itemsMap[subStore.activeId];
        const actWk = schEffWeek(actItem);
        if (!actWk || actWk === effectiveWeek) curSch = actItem;
      }
      if (curSch && Array.isArray(curSch.versions) && curSch.versions.length) {
        matchedScheduleName = String(curSch.name || '').trim();
        const toDow = (d) => {
          const s = String(d || '').trim().toUpperCase();
          if (!s) return 0;
          if (/^[2-7]$/.test(s)) return Number(s);
          const m = s.match(/T([2-7])/);
          if (m) return Number(m[1]);
          const sn = stripVi(s);
          if (sn.includes('hai')) return 2;
          if (sn.includes('ba') && !sn.includes('bay')) return 3;
          if (sn === 'tu' || sn.includes('thu tu') || sn.includes('4')) return 4;
          if (sn.includes('nam') || sn.includes('5')) return 5;
          if (sn.includes('sau') || sn.includes('6')) return 6;
          if (sn.includes('bay') || sn.includes('7')) return 7;
          return 0;
        };
        const toSc = (s) => (stripVi(s || '').includes('chieu') || String(s || '').toUpperCase() === 'C') ? 'C' : 'S';
        const curSchWk = schEffWeek(curSch);
        const structActions = [];
        curSch.versions.forEach((v) => {
          if (!v || v.source === 'sublog' || String(v.id || '').startsWith('sl_wk_')) return;
          const vIso = extractIsoFromText(v.weekStart || v.startDate || v.date || v.name || v.label || '');
          const vWk = vIso ? mondayIso(vIso) : '';
          (Array.isArray(v && v.plan) ? v.plan : []).forEach((p) => {
            if (!p || !p.action) return;
            const m = p.meta || {};
            if (m.source === 'sublog') return;
            const tp = String(p.action.type || '');
            if (tp !== 'swapSession' && tp !== 'swapPeriod' && tp !== 'swap' && tp !== 'clear' && tp !== 'add' && tp !== 'edit') return;
            // Đổi buổi / đổi tiết ở tuần nào CHỈ áp dụng cho đúng tuần đó
            const pIso = extractIsoFromText(m.weekStart || m.date || '');
            const actWk = pIso ? mondayIso(pIso) : (vWk || curSchWk);
            if (effectiveWeek && actWk && actWk !== effectiveWeek) return;
            if (effectiveWeek && !actWk) return;
            structActions.push(p.action);
          });
        });
        if (structActions.length) {
          const allItems = [];
          Object.keys(slots).forEach((tName) => {
            (slots[tName] || []).forEach((arr) => {
              allItems.push({ teacher: tName, dow: Number(arr[0]), sess: String(arr[1]), period: Number(arr[2]), cls: String(arr[3] || '').toUpperCase(), subj: String(arr[4] || '') });
            });
          });
          const resolveFullTea = (shortOrFull) => {
            const kA = stripVi(shortOrFull || '');
            if (!kA) return '';
            const fm = (curSch.teacherFullNames && typeof curSch.teacherFullNames === 'object') ? curSch.teacherFullNames : {};
            const fullTarget = fm[shortOrFull] || shortOrFull;
            const kB = stripVi(fullTarget);
            for (let i = 0; i < roster.length; i++) {
              const r = roster[i];
              if (stripVi(r.name) === kA || stripVi(r.displayName) === kA || stripVi(r.name) === kB || stripVi(r.displayName) === kB) return r.name;
            }
            return '';
          };
          structActions.forEach((act) => {
            const tagOn = webPushMode === 'applied_tagged';
            const addTag = (subj, tg) => {
              const s = String(subj || '').trim();
              if (!tagOn || !tg || s.includes(`[${tg}]`)) return s;
              return s ? `${s} [${tg}]` : `[${tg}]`;
            };
            if (act.type === 'swapSession' && act.a && act.b) {
              const dA = toDow(act.a.day), sA = toSc(act.a.session);
              const dB = toDow(act.b.day), sB = toSc(act.b.session);
              if (!dA || !dB) return;
              const clsSet = Array.isArray(act.classes) && act.classes.length ? new Set(act.classes.map((c) => String(c || '').toUpperCase())) : null;
              let touched = 0;
              allItems.forEach((it) => {
                if (clsSet && !clsSet.has(it.cls)) return;
                if (it.dow === dA && it.sess === sA) { it.dow = dB; it.sess = sB; it.subj = addTag(it.subj, 'Đổi buổi'); touched++; }
                else if (it.dow === dB && it.sess === sB) { it.dow = dA; it.sess = sA; it.subj = addTag(it.subj, 'Đổi buổi'); touched++; }
              });
              if (touched > 0) appliedStructCount++;
            } else if (act.type === 'swapPeriod' && act.a && act.b) {
              const dA = toDow(act.a.day), sA = toSc(act.a.session), pA = Number(act.a.period);
              const dB = toDow(act.b.day), sB = toSc(act.b.session), pB = Number(act.b.period);
              if (!dA || !dB || !pA || !pB) return;
              const clsSet = Array.isArray(act.classes) && act.classes.length ? new Set(act.classes.map((c) => String(c || '').toUpperCase())) : null;
              let touched = 0;
              allItems.forEach((it) => {
                if (clsSet && !clsSet.has(it.cls)) return;
                if (it.dow === dA && it.sess === sA && it.period === pA) { it.dow = dB; it.sess = sB; it.period = pB; it.subj = addTag(it.subj, 'Đổi tiết'); touched++; }
                else if (it.dow === dB && it.sess === sB && it.period === pB) { it.dow = dA; it.sess = sA; it.period = pA; it.subj = addTag(it.subj, 'Đổi tiết'); touched++; }
              });
              if (touched > 0) appliedStructCount++;
            } else if (act.type === 'swap' && act.a && act.b && act.className) {
              const cU = String(act.className).toUpperCase();
              const dA = toDow(act.a.day), sA = toSc(act.a.session), pA = Number(act.a.period);
              const dB = toDow(act.b.day), sB = toSc(act.b.session), pB = Number(act.b.period);
              if (!dA || !dB || !pA || !pB) return;
              let touched = 0;
              allItems.forEach((it) => {
                if (it.cls !== cU) return;
                if (it.dow === dA && it.sess === sA && it.period === pA) { it.dow = dB; it.sess = sB; it.period = pB; it.subj = addTag(it.subj, 'Đổi giờ'); touched++; }
                else if (it.dow === dB && it.sess === sB && it.period === pB) { it.dow = dA; it.sess = sA; it.period = pA; it.subj = addTag(it.subj, 'Đổi giờ'); touched++; }
              });
              if (touched > 0) appliedStructCount++;
            } else if (act.type === 'clear' && act.className) {
              const cU = String(act.className).toUpperCase();
              const dC = toDow(act.day), sC = toSc(act.session), pC = Number(act.period);
              let touched = 0;
              for (let i = allItems.length - 1; i >= 0; i--) {
                const it = allItems[i];
                if (it.cls === cU && it.dow === dC && it.sess === sC && it.period === pC) { allItems.splice(i, 1); touched++; }
              }
              if (touched > 0) appliedStructCount++;
            } else if (act.type === 'add' && act.className) {
              const cU = String(act.className).toUpperCase();
              const dN = toDow(act.day), sN = toSc(act.session), pN = Number(act.period);
              const tName = resolveFullTea(act.toTeacher || act.teacher);
              if (dN && pN && tName) {
                allItems.push({ teacher: tName, dow: dN, sess: sN, period: pN, cls: cU, subj: addTag(String(act.subject || ''), 'Bù') });
                appliedStructCount++;
              }
            } else if (act.type === 'edit' && act.className) {
              const cU = String(act.className).toUpperCase();
              const dE = toDow(act.day), sE = toSc(act.session), pE = Number(act.period);
              const tName = act.toTeacher ? resolveFullTea(act.toTeacher) : '';
              let touched = 0;
              allItems.forEach((it) => {
                if (it.cls === cU && it.dow === dE && it.sess === sE && it.period === pE) {
                  if (act.subject) it.subj = String(act.subject);
                  if (tName) it.teacher = tName;
                  touched++;
                }
              });
              if (touched > 0) appliedStructCount++;
            }
          });
          Object.keys(slots).forEach((k) => { delete slots[k]; });
          const seenRe = new Set();
          allItems.forEach((it) => {
            if (!it.teacher || it.dow < 2 || it.dow > 7 || it.period < 1 || it.period > 5) return;
            const rk = `${it.teacher}|${it.dow}|${it.sess}|${it.period}|${it.cls}`;
            if (seenRe.has(rk)) return;
            seenRe.add(rk);
            if (!slots[it.teacher]) slots[it.teacher] = [];
            slots[it.teacher].push([it.dow, it.sess, it.period, it.cls, it.subj]);
          });
        }
      }
    } catch (_) {}

    if (!roster.length && staffList.length) {
      staffList.forEach((s) => {
        if (!s || !s.name) return;
        const nm = String(s.name).trim();
        if (!nm || seenTea.has(nm)) return;
        seenTea.add(nm);
        const tel = phoneMap.get(stripVi(nm)) || '';
        const mail = emailMap.get(stripVi(nm)) || '';
        roster.push({
          name: nm,
          displayName: nm,
          dept: String(s.dept || '').trim(),
          phoneLast4: tel.length >= 4 ? tel.slice(-4) : '',
          email: mail
        });
        if (s.subject) addSubj(nm, s.subject);
      });
    }

    DEFAULT_SUBJECTS.forEach((s) => subjectsSet.add(s));
    roster.sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));
    const classes = Array.from(classesSet).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    const subjects = Array.from(subjectsSet).sort((a, b) => a.localeCompare(b, 'vi'));

    return {
      teachers: roster,
      appliedStructCount,
      matchedScheduleName,
      effectiveIso,
      baseSlots,
      tkbSnapshot: {
        effectiveWeek,
        sessionName,
        classes,
        subjects,
        teacherSubjects,
        slots
      }
    };
  }

  // ==================== TẢI DỮ LIỆU & BADGES ====================
  function updateBadges() {
    const thisMon = mondayIso(todayIso());
    const wkCnt = (st.entries || []).filter((e) => e && e.status !== 'rejected' && e.date >= thisMon).length;
    const topB = document.getElementById('webSubLogTopBadge');
    if (topB) {
      topB.textContent = String(wkCnt);
      topB.style.display = wkCnt > 0 ? 'inline-flex' : 'none';
    }
    const mmB = document.getElementById('mmSubLogBadge');
    if (mmB) {
      mmB.textContent = String(wkCnt);
      mmB.style.display = wkCnt > 0 ? 'inline-flex' : 'none';
    }
    try {
      const subFrame = document.getElementById('substituteFrame');
      const subB = subFrame && subFrame.contentDocument && subFrame.contentDocument.getElementById('nav-sublog-badge');
      if (subB) {
        subB.textContent = String(wkCnt);
        subB.style.display = wkCnt > 0 ? 'inline-flex' : 'none';
      }
    } catch (_) {}
  }

  async function refreshData(opts) {
    const options = opts || {};
    if (st.loading && !options.force) return;
    st.loading = true;
    st.lastError = '';
    st.notConfigured = false;
    st.unsupported = false;
    if (!options.silent && st.modalEl) renderModalBody();
    try {
      const res = await callAdminApi({ action: 'subLogAdminGet' });
      st.today = res.today || toIso(new Date());
      st.formKey = res.formKey || st.formKey;
      st.schoolName = res.schoolName || st.schoolName;
      st.publicFormUrl = res.publicFormUrl || DEFAULT_PUBLIC_URL;
      st.note = typeof res.note === 'string' ? res.note : st.note;
      st.accepting = res.accepting !== false;
      st.notifyTeacherEmail = res.notifyTeacherEmail !== false;
      st.notifyAdminEmail = res.notifyAdminEmail === true;
      st.lockedWeeks = res.lockedWeeks || {};
      if (res.tkbMeta) st.tkbMeta = Object.assign({}, st.tkbMeta, res.tkbMeta);
      if (Array.isArray(res.tkbHistoryMeta)) st.tkbHistoryMeta = res.tkbHistoryMeta;
      st.teacherCount = Number(res.teacherCount) || 0;
      st.teachersWithPhoneCount = Number(res.teachersWithPhoneCount) || 0;
      st.teachersWithEmailCount = Number(res.teachersWithEmailCount) || 0;
      st.entries = Array.isArray(res.entries) ? res.entries : [];
      if (Array.isArray(res.leaves)) st.leaves = res.leaves;
      st.loaded = true;
      st.lastFetchedAt = Date.now();
      if (!st.userPickedWeek) {
        st.viewWeekMon = defaultAdminWeekMon();
        st.sumFrom = st.viewWeekMon;
        st.sumTo = addDays(st.sumFrom, 5);
      }
      saveCache();
      updateBadges();
      return { ok: true };
    } catch (err) {
      if (err && err.code === 'NOT_CONFIGURED') st.notConfigured = true;
      else if (err && err.code === 'UNSUPPORTED_GAS') st.unsupported = true;
      else st.lastError = (err && err.message) || String(err);
      return { ok: false, error: st.lastError };
    } finally {
      st.loading = false;
      if (!options.silent || st.modalEl) renderModalBody();
    }
  }

  // ==================== XUẤT EXCEL CHUẨN 10 CỘT + TỔNG HỢP GV ====================
  function computeTeacherSummary(entries) {
    const map = new Map();
    const ensure = (name, disp, dept) => {
      const key = String(name || disp || '').trim();
      if (!key) return null;
    const lookupDeptFallback = (teaName, dispName) => {
      const k1 = stripVi(teaName || '');
      const k2 = stripVi(dispName || '');
      if (Array.isArray(st.teachers)) {
        const hit = st.teachers.find((t) => t && t.dept && (stripVi(t.name) === k1 || stripVi(t.displayName) === k1 || (k2 && (stripVi(t.name) === k2 || stripVi(t.displayName) === k2))));
        if (hit && hit.dept) return String(hit.dept).trim();
      }
      try {
        if (global.ToChuyenMon && typeof global.ToChuyenMon.findStaffForTeacher === 'function') {
          const sf = global.ToChuyenMon.findStaffForTeacher(teaName, dispName);
          if (sf && sf.dept) return String(sf.dept).trim();
        }
      } catch (_) {}
      return '';
    };

      if (!map.has(key)) {
        map.set(key, {
          name: key,
          displayName: disp || key,
          dept: dept || lookupDeptFallback(key, disp),
          subPaid: 0,
          subSwap: 0,
          absPaid: 0,
          absSwap: 0,
          absOnly: 0
        });
      }
      const r = map.get(key);
      if (!r.dept) r.dept = dept || lookupDeptFallback(key, disp) || '';
      return r;
    };

    (entries || []).forEach((e) => {
      if (!e || e.status === 'rejected') return;
      const absRow = ensure(e.absentTeacher, e.absentDisplay, e.absentDept);
      const eCat = effCatOf(e);
      if (absRow) {
        if (eCat === 'paid_sub') absRow.absPaid += 1;
        else if (eCat === 'swap_subject') absRow.absSwap += 1;
        else absRow.absOnly += 1;
      }
      if (eCat !== 'absent_only' && e.subTeacher) {
        const subRow = ensure(e.subTeacher, e.subDisplay, e.subDept);
        if (subRow) {
          if (eCat === 'paid_sub') subRow.subPaid += 1;
          else if (eCat === 'swap_subject') subRow.subSwap += 1;
        }
      }
    });

    return Array.from(map.values()).map((r) => Object.assign({}, r, {
      totalPayable: r.subPaid + r.subSwap,
      absDeduct: r.absSwap + r.absOnly
    })).sort((a, b) =>
      (b.totalPayable - a.totalPayable) || (b.absDeduct - a.absDeduct) || a.displayName.localeCompare(b.displayName, 'vi')
    );
  }

  async function exportExcel(entries, rangeLabel, fileSuffix) {
    if (!global.XlsxHelper || typeof global.XlsxHelper.buildMultiSheetXlsxBlob !== 'function') {
      if (global.showAppAlert) global.showAppAlert('Thiếu mô-đun XlsxHelper để xuất Excel.', 'Xuất Excel', 'danger');
      return;
    }
    const valid = (entries || []).filter((e) => e && e.status !== 'rejected').slice().sort((a, b) =>
      String(a.date || '').localeCompare(String(b.date || ''))
      || (a.session === b.session ? Number(a.period || 0) - Number(b.period || 0) : (a.session === 'Sáng' ? -1 : 1))
    );
    if (!valid.length) {
      if (global.showAppToast) global.showAppToast('Chưa có tiết kê khai nào trong phạm vi đang chọn!');
      return;
    }

    // Sheet 1: Đúng 10 cột mẫu nhà trường + tiêu đề hành chính chuẩn
    const detailRows = [
      ['SỞ GD&ĐT PHÚ THỌ', '', '', '', '', '', '', '', '', ''],
      ['TRƯỜNG THPT SÁNG SƠN', '', '', '', '', '', '', '', '', ''],
      ['TỔNG HỢP TIẾT DẠY THAY, ĐỔI GIỜ, NGHỈ DẠY', '', '', '', '', '', '', '', '', ''],
      [rangeLabel, '', '', '', '', '', '', '', '', ''],
      ['Ngày/tháng/năm', 'Thứ', 'Buổi', 'Tiết', 'Lớp', 'GV nghỉ dạy', 'Môn nghỉ', 'GV dạy thay', 'Môn thay', 'Ghi chú']
    ];
    valid.forEach((e) => {
      const noteParts = [catLabel(e.category)];
      if (e.note) noteParts.push(e.note);
      detailRows.push([
        fmtDdMmYyyy(e.date),
        Number(e.dow || 2),
        e.session || 'Sáng',
        Number(e.period || 1),
        e.className || '',
        e.absentDisplay || e.absentTeacher || '',
        e.absentSubject || '',
        e.category === 'absent_only' ? '' : (e.subDisplay || e.subTeacher || ''),
        e.category === 'absent_only' ? '' : (e.subSubject || ''),
        noteParts.join(' — ')
      ]);
    });

    // Sheet 1: Tổng hợp theo GV (Tính giờ dạy thay = Cùng môn công tác + Thay môn; Trừ tiến độ = Bị thay môn khác + Nghỉ dạy)
    const sumList = computeTeacherSummary(valid);
    const sumRows = [
      ['SỞ GD&ĐT PHÚ THỌ', '', '', '', '', '', '', '', ''],
      ['TRƯỜNG THPT SÁNG SƠN', '', '', '', '', '', '', '', ''],
      ['BẢNG TỔNG HỢP TIẾT DẠY THAY, THAY MÔN & TRỪ TIẾN ĐỘ THEO GIÁO VIÊN', '', '', '', '', '', '', '', ''],
      [rangeLabel, '', '', '', '', '', '', '', ''],
      ['STT', 'Họ và tên Giáo viên', 'Tổ CM', 'Cùng môn (CT)', 'Thay môn', 'Tính giờ (+)', 'Trừ tiến độ (-)', 'Chênh lệch (+/-)', 'Nghỉ chế độ']
    ];
    let tSP = 0, tSS = 0, tPay = 0, tAP = 0, tDed = 0;
    sumList.forEach((r, idx) => {
      tSP += r.subPaid; tSS += r.subSwap; tPay += r.totalPayable; tAP += r.absPaid; tDed += r.absDeduct;
      const diff = r.totalPayable - r.absDeduct;
      sumRows.push([idx + 1, r.displayName, r.dept || '', r.subPaid, r.subSwap, r.totalPayable, r.absDeduct, diff > 0 ? `+${diff}` : String(diff), r.absPaid]);
    });
    const tDiff = tPay - tDed;
    sumRows.push(['', 'TỔNG CỘNG', `${sumList.length} GV`, tSP, tSS, tPay, tDed, tDiff > 0 ? `+${tDiff}` : String(tDiff), tAP]);

    const blob = global.XlsxHelper.buildMultiSheetXlsxBlob([
      {
        name: 'Tong hop theo GV',
        rows: sumRows,
        headerRowIndex: 4,
        totalRowIndex: sumRows.length - 1,
        agencyRows: [0, 1],
        titleRows: [2],
        subtitleRows: [3],
        merges: ['A1:D1', 'A2:D2', 'A3:I3', 'A4:I4'],
        colWidths: [7, 25, 22, 15, 13, 14, 15, 15, 14]
      },
      {
        name: 'Chi tiet Day thay',
        rows: detailRows,
        headerRowIndex: 4,
        agencyRows: [0, 1],
        titleRows: [2],
        subtitleRows: [3],
        merges: ['A1:E1', 'A2:E2', 'A3:J3', 'A4:J4'],
        colWidths: [15, 7, 9, 7, 9, 22, 13, 22, 13, 38]
      }
    ]);

    const cleanSuffix = String(fileSuffix || 'Tong hop').replace(/[\\/:*?"<>|_]+/g, '-').trim();
    const fname = `Tong hop Day thay Doi gio ${cleanSuffix}.xlsx`;

    if (global.MobilePWA && typeof global.MobilePWA.saveOrShareBlob === 'function') {
      await global.MobilePWA.saveOrShareBlob(blob, fname, {
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        title: 'Bảng tổng hợp Dạy thay & Đổi giờ'
      });
    } else {
      const a = document.createElement('a');
      const u = URL.createObjectURL(blob);
      a.href = u; a.download = fname;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 1500);
    }
    if (global.showAppToast) global.showAppToast(`✅ Đã xuất file ${fname}`);
  }

  function copyText(txt, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => {
        if (global.showAppToast) global.showAppToast(okMsg || '✅ Đã sao chép!');
      }).catch(() => prompt('Sao chép nội dung:', txt));
    } else {
      prompt('Sao chép nội dung:', txt);
    }
  }

  // ==================== FILTER & RENDER ====================
  function getFilteredListEntries(opts) {
    const ignoreCat = !!(opts && opts.ignoreCat);
    const wkMon = st.viewWeekMon || mondayIso(todayIso());
    const wkSat = addDays(wkMon, 5);
    const q = stripVi(st.searchQuery);
    return (st.entries || []).filter((e) => {
      if (!e) return false;
      if (st.weekMode === 'week' && (e.date < wkMon || e.date > wkSat)) return false;
      if (!ignoreCat && st.catFilter !== 'all' && effCatOf(e) !== st.catFilter) return false;
      if (q) {
        const hay = stripVi(`${e.absentDisplay || e.absentTeacher} ${e.subDisplay || e.subTeacher} ${e.className} ${e.absentSubject} ${e.subSubject} ${e.note}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) =>
      String(a.date || '').localeCompare(String(b.date || ''))
      || (a.session === b.session ? Number(a.period || 0) - Number(b.period || 0) : (a.session === 'Sáng' ? -1 : 1))
    );
  }

  function buildZaloReport(entries, title) {
    const valid = (entries || []).filter((e) => e && e.status !== 'rejected');
    const paidCnt = valid.filter((e) => e.category === 'paid_sub').length;
    const swapCnt = valid.filter((e) => e.category === 'swap_subject').length;
    const absCnt = valid.filter((e) => e.category === 'absent_only').length;
    const lines = [
      `📋 TỔNG HỢP DẠY THAY / ĐỔI GIỜ (${title})`,
      `• Tổng: ${valid.length} tiết (${paidCnt} tính giờ • ${swapCnt} đổi giờ/thay môn • ${absCnt} nghỉ dạy)`
    ];
    valid.forEach((e, idx) => {
      const pair = e.category === 'absent_only'
        ? `${e.absentDisplay || e.absentTeacher} (${e.absentSubject || '—'}) — Nghỉ dạy`
        : `${e.absentDisplay || e.absentTeacher} (${e.absentSubject || '—'}) → ${e.subDisplay || e.subTeacher} (${e.subSubject || '—'})`;
      lines.push(`${idx + 1}. ${DAY_SHORT[(e.dow || 2) - 1]} ${fmtDdMm(e.date)} ${e.session} (tiết ${e.period}) [${e.className}]: ${pair}${e.note ? ' (' + e.note + ')' : ''}`);
    });
    return lines.join('\n');
  }

  function renderModalBody() {
    if (!st.modalEl) return;
    const body = st.modalEl.querySelector('#slModalBody');
    if (!body) return;
    if (!sessionTkbCache.items.length && !sessionTkbCache.loading && (Date.now() - sessionTkbCache.loadedAt) >= 15000) {
      ensureSessionsTkbCache(false).then((list) => {
        if (list && list.length && st.modalEl) renderModalBody();
      }).catch(() => {});
    }

    st.modalEl.querySelectorAll('.sl-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.slTab === st.activeTab);
    });

    if (st.notConfigured) {
      body.innerHTML = `<div class="sl-box is-warn"><strong>☁️ Chưa kết nối Google Apps Script</strong><p style="margin:6px 0 10px;">Hãy thiết lập URL &amp; mã bảo vệ trong mục <strong>☁️ Đồng bộ Cloud</strong> trước để dùng Sổ Dạy thay / Đổi giờ.</p><button type="button" class="btn btn-sm btn-primary" id="btnSlOpenCloud">☁️ Mở cài đặt Cloud</button></div>`;
      body.querySelector('#btnSlOpenCloud')?.addEventListener('click', () => {
        closeModal();
        if (global.CloudSync) global.CloudSync.openModal();
      });
      return;
    }

    if (st.unsupported) {
      body.innerHTML = `<div class="sl-box is-warn"><strong>🔄 Cần cập nhật Google Apps Script (Code.gs) 1 lần</strong>`
        + `<p style="margin:6px 0;">Bản Apps Script hiện đang chạy trên Google của thầy chưa có chức năng <strong>Sổ Dạy thay / Đổi giờ</strong>.</p>`
        + `<ol style="margin:6px 0 10px 18px;padding:0;line-height:1.55;">`
        + `<li>Mở <a href="https://script.google.com" target="_blank" rel="noopener">script.google.com</a> → mở dự án hiện có.</li>`
        + `<li>Dán toàn bộ mã mới từ tệp <code>google-apps-script/Code.gs</code> (giữ nguyên mã <code>DEFAULT_SYNC_TOKEN</code>) → bấm Lưu.</li>`
        + `<li>Chọn <strong>Triển khai → Quản lý bản triển khai → biểu tượng bút chì ✏️ → Phiên bản mới → Triển khai</strong> (giữ nguyên URL cũ).</li>`
        + `</ol>`
        + `<button type="button" class="btn btn-sm btn-primary" id="btnSlRetry">🔄 Kiểm tra lại sau khi cập nhật</button></div>`;
      body.querySelector('#btnSlRetry')?.addEventListener('click', () => refreshData({ force: true }));
      return;
    }

    if (st.loading && !st.loaded && !st.entries.length) {
      body.innerHTML = '<div style="padding:28px;text-align:center;color:#475569;font-weight:600;">⏳ Đang tải Sổ Dạy thay &amp; Đổi giờ từ Google Drive...</div>';
      return;
    }

    const errHtml = st.lastError ? `<div class="sl-box is-err" style="margin-bottom:10px;">⚠️ ${esc(st.lastError)}</div>` : '';
    if (st.activeTab === 'list') {
      body.innerHTML = errHtml + renderTabList();
      wireTabList(body);
    } else if (st.activeTab === 'summary') {
      body.innerHTML = errHtml + renderTabSummary();
      wireTabSummary(body);
    } else {
      body.innerHTML = errHtml + renderTabSettings();
      wireTabSettings(body);
    }
  }

  function renderTabList() {
    const wkMon = st.viewWeekMon || mondayIso(todayIso());
    const wkSat = addDays(wkMon, 5);
    const thisMon = mondayIso(todayIso());
    const isThisWeek = st.weekMode === 'week' && wkMon === thisMon;
    const isNextWeek = st.weekMode === 'week' && wkMon === addDays(thisMon, 7);
    const isPrevWeek = st.weekMode === 'week' && wkMon === addDays(thisMon, -7);
    const isLocked = !!(st.lockedWeeks && st.lockedWeeks[wkMon]);
    const listAllCat = getFilteredListEntries({ ignoreCat: true });
    const activeAllCat = listAllCat.filter((e) => e.status !== 'rejected');
    const list = getFilteredListEntries();
    const active = list.filter((e) => e.status !== 'rejected');
    const cPaid = activeAllCat.filter((e) => effCatOf(e) === 'paid_sub').length;
    const cSwap = activeAllCat.filter((e) => effCatOf(e) === 'swap_subject').length;
    const cAbs = activeAllCat.filter((e) => effCatOf(e) === 'absent_only').length;

    const weekTitle = st.weekMode === 'all'
      ? 'Tất cả các tuần'
      : `${isThisWeek ? 'Tuần này' : (isNextWeek ? 'Tuần sau' : (isPrevWeek ? 'Tuần trước' : 'Tuần'))} (${fmtDdMm(wkMon)} – ${fmtDdMm(wkSat)})${isLocked ? ' 🔒' : ''}`;
    const uncovered = st.weekMode === 'week' ? computeUncoveredLeaveSlots(wkMon) : [];
    const pendingApplyCnt = activeAllCat.filter((e) => !e.appliedToTkb).length;
    const appliedCnt = activeAllCat.filter((e) => e.appliedToTkb).length;

    const uncoveredHtml = uncovered.length
      ? `<div class="sl-uncov-box">`
        + `<div class="sl-uncov-head"><span>📋 Có <strong>${uncovered.length} tiết</strong> GV đã báo nghỉ tuần này nhưng chưa có người dạy thay</span>`
        + `<button type="button" class="sl-pill-btn" id="btnSlToggleUncov">${st.uncoveredOpen ? 'Thu gọn' : 'Xem & xử lý'}</button></div>`
        + (st.uncoveredOpen
          ? `<div class="sl-uncov-list">${uncovered.map((u, idx) =>
              `<div class="sl-uncov-row"><div><strong>${DAY_SHORT[u.dow - 1]} ${fmtDdMm(u.date)} • ${esc(u.session)} T${u.period} • Lớp ${esc(u.className)}</strong>`
              + `<div class="sl-by-sm">${esc(u.absentDisplay)} (${esc(u.absentSubject || '—')}) • ${esc(u.leaveReason || 'Báo nghỉ')}</div></div>`
              + `<button type="button" class="sl-act-btn is-del" data-sl-rec-abs="${idx}" title="Ghi nhận Nghỉ dạy (-1 tiến độ)">Ghi Nghỉ dạy (-1)</button></div>`
            ).join('')}</div>`
          : '')
        + `</div>`
      : '';

    const shortCatLabel = (c) => (c === 'absent_only' ? 'Nghỉ dạy' : (c === 'swap_subject' ? 'Thay môn' : 'Cùng môn'));
    const buildDeskGroupedHtml = (items) => {
      const grpMap = new Map();
      items.forEach((e) => {
        const wk = e.weekStart || mondayIso(e.date);
        if (!grpMap.has(wk)) grpMap.set(wk, []);
        grpMap.get(wk).push(e);
      });
      const wkKeys = Array.from(grpMap.keys()).sort((a, b) => b.localeCompare(a));
      return wkKeys.map((wk) => {
        const wkItems = grpMap.get(wk).slice().sort((a, b) =>
          String(a.date || '').localeCompare(String(b.date || ''))
          || ((a.session === 'Chiều' ? 1 : 0) - (b.session === 'Chiều' ? 1 : 0))
          || ((a.period || 0) - (b.period || 0))
        );
        const dayMap = new Map();
        wkItems.forEach((e) => {
          const dk = e.date || '';
          if (!dayMap.has(dk)) dayMap.set(dk, []);
          dayMap.get(dk).push(e);
        });
        const dayKeys = Array.from(dayMap.keys()).sort((a, b) => a.localeCompare(b));
        const tbodyHtml = dayKeys.map((dk, dIdx) => {
          const dItems = dayMap.get(dk);
          const dowIdx = (dItems[0].dow || 2) - 1;
          const sessSpans = new Array(dItems.length).fill(0);
          let sStart = 0;
          while (sStart < dItems.length) {
            let sEnd = sStart + 1;
            while (sEnd < dItems.length && dItems[sEnd].session === dItems[sStart].session) sEnd++;
            sessSpans[sStart] = sEnd - sStart;
            sStart = sEnd;
          }
          return dItems.map((e, rIdx) => {
            const eCat = effCatOf(e);
            const catCls = eCat === 'paid_sub' ? 'is-paid' : (eCat === 'swap_subject' ? 'is-swap' : 'is-abs');
            const verTag = e.status === 'verified' ? '<span class="sl-pill is-ok">✓ Duyệt</span>' : '';
            const tkbTag = e.appliedToTkb ? '<span class="sl-pill is-tkb">⚡ Đã áp</span>' : '';
            const lvTag = renderLeaveCrossBadge(e);
            const tkbChkTag = renderTkbCheckBadge(e);
            const absHtml = `${esc(e.absentDisplay || e.absentTeacher)}${e.absentSubject ? `<span class="sl-t-subj">(${esc(e.absentSubject)})</span>` : ''}`;
            const subHtml = eCat === 'absent_only'
              ? '—'
              : `${esc(e.subDisplay || e.subTeacher)}${e.subSubject ? `<span class="sl-t-subj">(${esc(e.subSubject)})</span>` : ''}`;
            const trCls = [e.status === 'rejected' ? 'is-rej' : '', (dIdx > 0 && rIdx === 0) ? 'is-day-start' : ''].filter(Boolean).join(' ');
            const dayCell = rIdx === 0
              ? `<td class="sl-c-day" rowspan="${dItems.length}">${DAY_SHORT[dowIdx]}<span>${fmtDdMm(dk)}</span></td>`
              : '';
            const sessCell = sessSpans[rIdx] > 0
              ? `<td class="sl-c-sess" rowspan="${sessSpans[rIdx]}">${esc(e.session)}</td>`
              : '';
            return `<tr${trCls ? ` class="${trCls}"` : ''}>`
              + dayCell
              + sessCell
              + `<td class="sl-c-center" style="font-weight:700;">Tiết ${e.period}</td>`
              + `<td class="sl-c-center" style="font-weight:700;">${esc(e.className)}</td>`
              + `<td class="sl-c-abs">${absHtml}</td>`
              + `<td class="sl-c-sub">${subHtml}</td>`
              + `<td><div style="display:flex;flex-direction:column;gap:2px;align-items:flex-start;">`
              + `<div style="display:flex;flex-wrap:wrap;gap:3px;align-items:center;"><span class="sl-pill ${catCls}">${esc(shortCatLabel(eCat))}</span>${verTag}${tkbTag}</div>`
              + `${lvTag}${tkbChkTag}`
              + `${e.note ? '<div class="sl-note-sm">' + esc(e.note) + '</div>' : ''}<div class="sl-by-sm">Nhập: ${esc(e.submittedByDisplay || e.submittedBy)}</div></div></td>`
              + `<td class="sl-c-center">`
              + `<div style="display:flex;flex-wrap:wrap;gap:3px;justify-content:center;align-items:center;">`
              + `<button type="button" class="sl-act-btn${e.appliedToTkb ? ' is-applied' : ''}" data-sl-apply-tkb="${esc(e.id)}" title="${e.appliedToTkb ? 'Gỡ khỏi TKB tuần' : 'Duyệt & Áp thẳng lên TKB'}" style="margin-right:0;">${e.appliedToTkb ? '✓ TKB' : '⚡ TKB'}</button>`
              + `<button type="button" class="sl-act-btn" data-sl-verify="${esc(e.id)}" title="${e.status === 'verified' ? 'Bỏ duyệt' : 'Duyệt tiết này'}" style="margin-right:0;">${e.status === 'verified' ? '↩️' : '✓'}</button>`
              + `<button type="button" class="sl-act-btn" data-sl-edit="${esc(e.id)}" title="Sửa" style="margin-right:0;">✏️</button>`
              + `<button type="button" class="sl-act-btn is-del" data-sl-del="${esc(e.id)}" title="Xóa" style="margin-right:0;">🗑️</button>`
              + `</div></td></tr>`;
          }).join('');
        }).join('');
        const wkSat = addDays(wk, 5);
        const showWkHead = st.weekMode === 'all' || wkKeys.length > 1;
        const isCollapsedWk = showWkHead && wkKeys.indexOf(wk) > 0;
        return `<div class="sl-wk-block${isCollapsedWk ? ' is-collapsed' : ''}">`
          + (showWkHead ? `<div class="sl-wk-block-head is-collapsible" role="button" tabindex="0"><span><span class="sl-wk-caret">▾</span> Tuần ${fmtDdMm(wk)} – ${fmtDdMm(wkSat)}</span><span class="sl-wk-block-cnt">${wkItems.length} tiết</span></div>` : '')
          + `<div class="sl-table-wrap"><table class="sl-table"><thead><tr>`
          + `<th>Thứ<br>(ngày)</th><th>Buổi</th><th>Tiết</th><th>Lớp</th>`
          + `<th>GV nghỉ dạy</th><th>GV dạy thay</th><th>Ghi chú &amp; Đối chiếu</th><th>Thao tác</th>`
          + `</tr></thead><tbody>${tbodyHtml}</tbody></table></div></div>`;
      }).join('');
    };

    const buildByAbsentListHtml = (items) => {
      const grpMap = new Map();
      items.forEach((e) => {
        const k = String(e.absentTeacher || e.absentDisplay || '').trim() || 'Chưa rõ';
        if (!grpMap.has(k)) {
          grpMap.set(k, {
            key: k,
            name: String(e.absentDisplay || k).trim(),
            subject: stripSubjDisplayTag(e.absentSubject || ''),
            items: []
          });
        }
        const g = grpMap.get(k);
        if (!g.subject && e.absentSubject) g.subject = stripSubjDisplayTag(e.absentSubject);
        g.items.push(e);
      });
      const groups = Array.from(grpMap.values()).sort((a, b) =>
        (b.items.length - a.items.length) || a.name.localeCompare(b.name, 'vi')
      );

      const deskHtml = groups.map((g) => {
        const sorted = g.items.slice().sort((a, b) =>
          String(a.date || '').localeCompare(String(b.date || ''))
          || ((a.session === 'Chiều' ? 1 : 0) - (b.session === 'Chiều' ? 1 : 0))
          || (Number(a.period || 0) - Number(b.period || 0))
        );
        const dayMap = new Map();
        sorted.forEach((e) => {
          const dk = e.date || '';
          if (!dayMap.has(dk)) dayMap.set(dk, []);
          dayMap.get(dk).push(e);
        });
        const dayKeys = Array.from(dayMap.keys()).sort((a, b) => a.localeCompare(b));
        const tbodyHtml = dayKeys.map((dk, dIdx) => {
          const dItems = dayMap.get(dk);
          const dowIdx = (dItems[0].dow || 2) - 1;
          const sessSpans = new Array(dItems.length).fill(0);
          let sStart = 0;
          while (sStart < dItems.length) {
            let sEnd = sStart + 1;
            while (sEnd < dItems.length && dItems[sEnd].session === dItems[sStart].session) sEnd++;
            sessSpans[sStart] = sEnd - sStart;
            sStart = sEnd;
          }
          return dItems.map((e, rIdx) => {
            const eCat = effCatOf(e);
            const catCls = eCat === 'paid_sub' ? 'is-paid' : (eCat === 'swap_subject' ? 'is-swap' : 'is-abs');
            const verTag = e.status === 'verified' ? '<span class="sl-pill is-ok">✓ Duyệt</span>' : '';
            const tkbTag = e.appliedToTkb ? '<span class="sl-pill is-tkb">⚡ Đã áp</span>' : '';
            const lvTag = renderLeaveCrossBadge(e);
            const tkbChkTag = renderTkbCheckBadge(e);
            const subHtml = eCat === 'absent_only'
              ? '—'
              : `${esc(e.subDisplay || e.subTeacher)}${e.subSubject ? `<span class="sl-t-subj">(${esc(e.subSubject)})</span>` : ''}`;
            const trCls = [e.status === 'rejected' ? 'is-rej' : '', (dIdx > 0 && rIdx === 0) ? 'is-day-start' : ''].filter(Boolean).join(' ');
            const dayCell = rIdx === 0 ? `<td class="sl-c-day" rowspan="${dItems.length}">${DAY_SHORT[dowIdx]}<span>${fmtDdMm(dk)}</span></td>` : '';
            const sessCell = sessSpans[rIdx] > 0 ? `<td class="sl-c-sess" rowspan="${sessSpans[rIdx]}">${esc(e.session)}</td>` : '';
            return `<tr${trCls ? ` class="${trCls}"` : ''}>`
              + dayCell + sessCell
              + `<td class="sl-c-center" style="font-weight:700;">Tiết ${e.period}</td>`
              + `<td class="sl-c-center" style="font-weight:700;">${esc(e.className)}</td>`
              + `<td class="sl-c-sub">${subHtml}</td>`
              + `<td><div style="display:flex;flex-direction:column;gap:2px;align-items:flex-start;">`
              + `<div style="display:flex;flex-wrap:wrap;gap:3px;align-items:center;"><span class="sl-pill ${catCls}">${esc(shortCatLabel(eCat))}</span>${verTag}${tkbTag}</div>`
              + `${lvTag}${tkbChkTag}`
              + `${e.note ? '<div class="sl-note-sm">' + esc(e.note) + '</div>' : ''}<div class="sl-by-sm">Nhập: ${esc(e.submittedByDisplay || e.submittedBy)}</div></div></td>`
              + `<td class="sl-c-center"><div style="display:flex;flex-wrap:wrap;gap:3px;justify-content:center;align-items:center;">`
              + `<button type="button" class="sl-act-btn${e.appliedToTkb ? ' is-applied' : ''}" data-sl-apply-tkb="${esc(e.id)}" title="${e.appliedToTkb ? 'Gỡ khỏi TKB tuần' : 'Duyệt & Áp thẳng lên TKB'}" style="margin-right:0;">${e.appliedToTkb ? '✓ TKB' : '⚡ TKB'}</button>`
              + `<button type="button" class="sl-act-btn" data-sl-verify="${esc(e.id)}" title="${e.status === 'verified' ? 'Bỏ duyệt' : 'Duyệt tiết này'}" style="margin-right:0;">${e.status === 'verified' ? '↩️' : '✓'}</button>`
              + `<button type="button" class="sl-act-btn" data-sl-edit="${esc(e.id)}" title="Sửa" style="margin-right:0;">✏️</button>`
              + `<button type="button" class="sl-act-btn is-del" data-sl-del="${esc(e.id)}" title="Xóa" style="margin-right:0;">🗑️</button>`
              + `</div></td></tr>`;
          }).join('');
        }).join('');
        return `<div class="sl-wk-block">`
          + `<div class="sl-wk-block-head is-collapsible" role="button" tabindex="0" style="background:linear-gradient(135deg,#1e3a8a,#1d4ed8);"><span><span class="sl-wk-caret">▾</span> ${esc(g.name)}${g.subject ? ` (${esc(g.subject)})` : ''}</span><span class="sl-wk-block-cnt">${g.items.length} tiết</span></div>`
          + `<div class="sl-table-wrap"><table class="sl-table"><thead><tr>`
          + `<th>Thứ<br>(ngày)</th><th>Buổi</th><th>Tiết</th><th>Lớp</th><th>GV dạy thay</th><th>Ghi chú &amp; Đối chiếu</th><th>Thao tác</th>`
          + `</tr></thead><tbody>${tbodyHtml}</tbody></table></div></div>`;
      }).join('');

      const mobHtml = groups.map((g) => {
        const sorted = g.items.slice().sort((a, b) =>
          String(a.date || '').localeCompare(String(b.date || ''))
          || ((a.session === 'Chiều' ? 1 : 0) - (b.session === 'Chiều' ? 1 : 0))
          || (Number(a.period || 0) - Number(b.period || 0))
        );
        const subItemsHtml = sorted.map((e, idx) => {
          const eCat = effCatOf(e);
          const catCls = eCat === 'paid_sub' ? 'is-paid' : (eCat === 'swap_subject' ? 'is-swap' : 'is-abs');
          const shortCat = eCat === 'absent_only' ? 'Nghỉ dạy' : (eCat === 'swap_subject' ? 'Thay môn' : 'Cùng môn');
          const sessShort = e.session === 'Chiều' ? 'Chiều' : 'Sáng';
          const subLine = eCat === 'absent_only'
            ? `<span style="color:#9f1239;font-weight:700;">Nghỉ dạy (không người thay)</span>`
            : `<span class="sl-mc-sub">→ ${esc(e.subDisplay || e.subTeacher)}${e.subSubject ? ` <span class="sl-mc-subj">(${esc(e.subSubject)})</span>` : ''}</span>`;
          return `<div style="${idx > 0 ? 'border-top:1px solid #e2e8f0;padding-top:5px;margin-top:5px;' : ''}display:flex;flex-direction:column;gap:3px;">`
            + `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11.6px;font-weight:700;color:#1e3a8a;">`
            + `<span>${DAY_SHORT[(e.dow || 2) - 1]} ${fmtDdMm(e.date)} • ${sessShort} T${e.period} • ${esc(e.className)}</span>`
            + `<span class="sl-pill ${catCls}">${esc(shortCat)}</span></div>`
            + `<div style="font-size:12.2px;">${subLine}</div>`
            + `<div style="display:flex;justify-content:flex-end;gap:4px;">`
            + `<button type="button" class="sl-act-btn${e.appliedToTkb ? ' is-applied' : ''}" data-sl-apply-tkb="${esc(e.id)}" style="margin-right:0;">${e.appliedToTkb ? '✓ TKB' : 'Áp'}</button>`
            + `<button type="button" class="sl-act-btn" data-sl-edit="${esc(e.id)}" style="margin-right:0;">Sửa</button>`
            + `<button type="button" class="sl-act-btn is-del" data-sl-del="${esc(e.id)}" style="margin-right:0;">Xóa</button>`
            + `</div></div>`;
        }).join('');
        return `<div class="sl-mcard">`
          + `<div class="sl-mcard-head is-collapsible" role="button" tabindex="0" style="background:#dbeafe;color:#1e3a8a;border-bottom:1px solid #93c5fd;">`
          + `<span style="color:#9f1239;"><span class="sl-wk-caret">▾</span> ${esc(g.name)}${g.subject ? ` <span style="font-weight:600;color:#475569;">(${esc(g.subject)})</span>` : ''}</span>`
          + `<span style="padding:1px 8px;border-radius:999px;background:#1e40af;color:#ffffff;font-size:11px;">${g.items.length} tiết</span>`
          + `</div><div class="sl-mcard-body">${subItemsHtml}</div></div>`;
      }).join('');

      return `<div class="sl-desk-groups">${deskHtml}</div><div class="sl-cards-wrap">${mobHtml}</div>`;
    };

    const isByAbsList = st.listGroupBy === 'absent';
    const rowsHtml = !list.length
      ? '<div class="sl-empty">Chưa có tiết dạy thay / đổi giờ nào trong phạm vi này.</div>'
      : (isByAbsList
        ? buildByAbsentListHtml(list)
        : `<div class="sl-desk-groups">${buildDeskGroupedHtml(list)}</div>`
          + `<div class="sl-cards-wrap">`
          + list.map((e) => {
            const eCat = effCatOf(e);
            const catCls = eCat === 'paid_sub' ? 'is-paid' : (eCat === 'swap_subject' ? 'is-swap' : 'is-abs');
            const verTag = e.appliedToTkb
              ? ''
              : (e.status === 'verified' ? '<span class="sl-pill is-ok">Đã duyệt</span>' : '<span class="sl-pill">Chờ duyệt</span>');
            const lvMatch = findLeaveMatch(e);
            const lvTag = !lvMatch ? '' : (lvMatch.k === 'personal'
              ? (eCat === 'paid_sub' ? '<span class="sl-pill is-warn-pers">Việc riêng</span>' : '')
              : `<span class="sl-pill is-lv-ok">✓ ${esc(lvMatch.r || 'Có đơn')}</span>`);
            const sessShort = e.session === 'Chiều' ? 'Chiều' : 'Sáng';
            const absSubjTxt = e.absentSubject ? ` <span class="sl-mc-subj">(${esc(e.absentSubject)})</span>` : '';
            const subSubjTxt = e.subSubject ? ` <span class="sl-mc-subj">(${esc(e.subSubject)})</span>` : '';
            const pair = eCat === 'absent_only'
              ? `<div class="sl-mc-pair"><span class="sl-mc-abs">${esc(e.absentDisplay || e.absentTeacher)}${absSubjTxt}</span></div>`
              : `<div class="sl-mc-pair"><span class="sl-mc-abs">${esc(e.absentDisplay || e.absentTeacher)}${absSubjTxt}</span><span class="sl-mc-arr">→</span><span class="sl-mc-sub">${esc(e.subDisplay || e.subTeacher)}${subSubjTxt}</span></div>`;
            const shortCat = eCat === 'absent_only' ? 'Nghỉ dạy' : (eCat === 'swap_subject' ? 'Thay môn' : 'Cùng môn');
            return `<div class="sl-mcard">`
              + `<div class="sl-mcard-head ${catCls}"><span>${DAY_SHORT[(e.dow || 2) - 1]} ${fmtDdMm(e.date)} • ${sessShort} T${e.period} • ${esc(e.className)}</span>${verTag}</div>`
              + `<div class="sl-mcard-body">${pair}`
              + (e.note ? `<div class="sl-note-sm">${esc(e.note)}</div>` : '')
              + `<div class="sl-mcard-foot">`
              + `<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;min-width:0;"><span class="sl-pill ${catCls}">${esc(shortCat)}</span>${lvTag}</div>`
              + `<div style="display:flex;gap:4px;flex-shrink:0;">`
              + `<button type="button" class="sl-act-btn${e.appliedToTkb ? ' is-applied' : ''}" data-sl-apply-tkb="${esc(e.id)}">${e.appliedToTkb ? '✓ TKB' : 'Áp'}</button>`
              + `<button type="button" class="sl-act-btn" data-sl-edit="${esc(e.id)}">Sửa</button>`
              + `<button type="button" class="sl-act-btn is-del" data-sl-del="${esc(e.id)}">Xóa</button>`
              + `</div></div></div></div>`;
          }).join('') + `</div>`);

    const hasSearchOpen = st.filterOpen || Boolean(String(st.searchQuery || '').trim());
    const wkPrefix = isThisWeek ? 'Tuần này' : (isNextWeek ? 'Tuần sau' : (isPrevWeek ? 'Tuần trước' : 'Tuần'));
    const shortWkLabel = st.weekMode === 'all'
      ? 'Tất cả các tuần'
      : `${wkPrefix} • ${fmtDdMm(wkMon)} – ${fmtDdMm(wkSat)}`;
    const primarySyncBtn = pendingApplyCnt > 0
      ? `<button type="button" class="btn btn-sm sl-btn-sync" id="btnSlApplyAllTkb">⚡ Áp TKB (${pendingApplyCnt})</button>`
      : (appliedCnt > 0
        ? `<button type="button" class="btn btn-sm sl-btn-journal" id="btnSlPushJournal">Đẩy NK (${appliedCnt})</button>`
        : '');
    const lockBtnHtml = st.weekMode === 'week'
      ? `<button type="button" class="sl-lock-inline${isLocked ? ' is-locked' : ''}" id="btnSlToggleLock" title="${isLocked ? 'Mở khóa tuần này' : 'Khóa chốt tuần này'}">${isLocked ? '🔓 Mở khóa' : '🔒 Khóa tuần'}</button>`
      : `<button type="button" class="sl-lock-inline" id="btnSlMultiLock" title="Khóa hoặc mở khóa nhiều tuần cùng lúc">🔒 Khóa nhiều</button>`;
    const primaryActCnt = primarySyncBtn ? 3 : 2;

    return `
      <div class="sl-focus-shell">
        <div class="sl-focus-row1">
          <div class="sl-wk-group${isThisWeek ? '' : ' has-back'}">
            <div class="sl-wk-step${isThisWeek ? ' is-current' : ' is-other'}">
              <button type="button" class="sl-step-btn" id="btnSlPrevWk" aria-label="Tuần trước">‹</button>
              <button type="button" class="sl-wk-jump${isThisWeek ? '' : ' is-other'}" id="btnSlThisWk" title="Bấm để về Tuần này">${esc(shortWkLabel)}${st.weekMode === 'week' && isLocked ? ' 🔒' : ''}</button>
              <button type="button" class="sl-step-btn" id="btnSlNextWk" aria-label="Tuần sau">›</button>
            </div>
            ${isThisWeek ? '' : `<button type="button" class="sl-back-wk-btn" id="btnSlBackThisWk" title="Quay về tuần hiện tại">Về tuần này</button>`}
          </div>

          <div class="sl-primary-acts sl-cols-${primaryActCnt}">
            ${primarySyncBtn}
            <button type="button" class="btn btn-sm btn-primary" id="btnSlAddEntry">+ Thêm tiết</button>
            ${lockBtnHtml}
          </div>
        </div>

        <div class="sl-focus-row2">
          <div class="sl-cat-chips" role="group" aria-label="Lọc nhanh theo loại">
            <button type="button" class="sl-chip is-blue${st.catFilter === 'all' ? ' active' : ''}" data-sl-cat="all"><span>Tất cả</span><strong>${activeAllCat.length}</strong></button>
            <button type="button" class="sl-chip is-teal${st.catFilter === 'paid_sub' ? ' active' : ''}" data-sl-cat="paid_sub"><span>Cùng môn</span><strong>${cPaid}</strong></button>
            <button type="button" class="sl-chip is-violet${st.catFilter === 'swap_subject' ? ' active' : ''}" data-sl-cat="swap_subject"><span>Thay môn</span><strong>${cSwap}</strong></button>
            <button type="button" class="sl-chip is-rose${st.catFilter === 'absent_only' ? ' active' : ''}" data-sl-cat="absent_only"><span>Nghỉ dạy</span><strong>${cAbs}</strong></button>
          </div>

          <div class="sl-sub-tools">
            <div class="sl-seg-grp" role="group" aria-label="Kiểu hiển thị">
              <button type="button" class="sl-seg-btn${!isByAbsList ? ' active' : ''}" id="btnSlGrpDate">Theo ngày</button>
              <button type="button" class="sl-seg-btn${isByAbsList ? ' active' : ''}" id="btnSlGrpAbs">Theo GV nghỉ</button>
            </div>
            <div class="sl-util-grp">
              <button type="button" class="sl-util-btn${hasSearchOpen ? ' active' : ''}" id="btnSlToggleFilter">🔍 Tìm</button>
              <button type="button" class="sl-util-btn${st.weekMode === 'all' ? ' active' : ''}" id="btnSlAllWk">Tất cả tuần</button>
            </div>
          </div>
        </div>

        ${hasSearchOpen ? `<div class="sl-search-bar">
          <input type="text" id="inpSlSearch" class="sl-input" value="${esc(st.searchQuery)}" placeholder="Tìm nhanh tên GV, lớp, môn, ghi chú..." />
          <button type="button" class="sl-search-clr" id="btnSlClearSearch" aria-label="Đóng tìm kiếm">✕</button>
        </div>` : ''}
      </div>

      ${uncoveredHtml}
      ${rowsHtml}
    `;
  }

  function wireTabList(body) {
    const wkMon = st.viewWeekMon || mondayIso(todayIso());
    const goThisWeek = () => { st.userPickedWeek = true; st.weekMode = 'week'; st.viewWeekMon = mondayIso(todayIso()); renderModalBody(); };
    body.querySelector('#btnSlPrevWk')?.addEventListener('click', () => { st.userPickedWeek = true; st.weekMode = 'week'; st.viewWeekMon = addDays(wkMon, -7); renderModalBody(); });
    body.querySelector('#btnSlNextWk')?.addEventListener('click', () => { st.userPickedWeek = true; st.weekMode = 'week'; st.viewWeekMon = addDays(wkMon, 7); renderModalBody(); });
    body.querySelector('#btnSlThisWk')?.addEventListener('click', goThisWeek);
    body.querySelector('#btnSlBackThisWk')?.addEventListener('click', goThisWeek);
    body.querySelector('#btnSlNextWkPill')?.addEventListener('click', () => { st.userPickedWeek = true; st.weekMode = 'week'; st.viewWeekMon = addDays(mondayIso(todayIso()), 7); renderModalBody(); });
    body.querySelector('#btnSlLastWk')?.addEventListener('click', () => { st.userPickedWeek = true; st.weekMode = 'week'; st.viewWeekMon = addDays(mondayIso(todayIso()), -7); renderModalBody(); });
    body.querySelector('#btnSlAllWk')?.addEventListener('click', () => {
      st.userPickedWeek = true;
      st.weekMode = st.weekMode === 'all' ? 'week' : 'all';
      renderModalBody();
    });
    body.querySelectorAll('[data-sl-cat]').forEach((b) => {
      b.addEventListener('click', () => {
        const nextCat = b.dataset.slCat || 'all';
        st.catFilter = (st.catFilter === nextCat && nextCat !== 'all') ? 'all' : nextCat;
        renderModalBody();
      });
    });
    body.querySelector('#btnSlToggleFilter')?.addEventListener('click', () => {
      st.filterOpen = !st.filterOpen;
      if (!st.filterOpen) st.searchQuery = '';
      renderModalBody();
      if (st.filterOpen) {
        const inp = st.modalEl && st.modalEl.querySelector('#inpSlSearch');
        if (inp) inp.focus();
      }
    });
    body.querySelector('#btnSlClearSearch')?.addEventListener('click', () => {
      st.searchQuery = '';
      st.filterOpen = false;
      renderModalBody();
    });
    body.querySelector('#inpSlSearch')?.addEventListener('input', (e) => {
      st.searchQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderModalBody();
      const inp = st.modalEl && st.modalEl.querySelector('#inpSlSearch');
      if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (_) {} }
    });

    body.querySelector('#btnSlGrpDate')?.addEventListener('click', () => { st.listGroupBy = 'date'; renderModalBody(); });
    body.querySelector('#btnSlGrpAbs')?.addEventListener('click', () => { st.listGroupBy = 'absent'; renderModalBody(); });
    body.querySelector('#btnSlAddEntry')?.addEventListener('click', () => openEntryEditor(null));
    body.querySelector('#btnSlToggleUncov')?.addEventListener('click', () => { st.uncoveredOpen = !st.uncoveredOpen; renderModalBody(); });
    const uncoveredNow = st.weekMode === 'week' ? computeUncoveredLeaveSlots(wkMon) : [];
    body.querySelectorAll('[data-sl-rec-abs]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const u = uncoveredNow[Number(btn.dataset.slRecAbs)];
        if (!u) return;
        btn.disabled = true;
        btn.textContent = '⏳...';
        try {
          const res = await callAdminApi({
            action: 'subLogAdminSaveEntry',
            entry: {
              date: u.date, session: u.session, period: u.period, className: u.className,
              absentTeacher: u.absentTeacher, absentDisplay: u.absentDisplay, absentSubject: u.absentSubject,
              subTeacher: '', subSubject: '', category: 'absent_only',
              leaveReasonType: u.leaveKind || '', appliedToTkb: true, status: 'verified',
              note: u.leaveReason ? `Báo nghỉ (${u.leaveReason}) — không có người thay` : 'Nghỉ dạy — không có người thay'
            }
          });
          if (res.entry) st.entries.unshift(res.entry);
          saveCache();
          updateBadges();
          renderModalBody();
          if (global.showAppToast) global.showAppToast(`✅ Đã ghi Nghỉ dạy lớp ${u.className} T${u.period}!`);
        } catch (err) {
          if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi ghi Nghỉ dạy', 'danger');
          btn.disabled = false;
        }
      });
    });

    body.querySelector('#btnSlApplyAllTkb')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      const targets = getFilteredListEntries().filter((e) => e && e.status !== 'rejected' && !e.appliedToTkb);
      if (!targets.length) return;
      btn.disabled = true;
      btn.textContent = `Đang áp ${targets.length} tiết...`;
      let done = 0;
      const appliedItems = [];
      for (let i = 0; i < targets.length; i++) {
        const it = targets[i];
        try {
          const res = await callAdminApi({
            action: 'subLogAdminSaveEntry',
            entry: Object.assign({}, it, { status: 'verified', appliedToTkb: true })
          });
          if (res.entry) Object.assign(it, res.entry);
          else { it.status = 'verified'; it.appliedToTkb = true; }
          appliedItems.push(it);
          done++;
        } catch (_) {}
      }
      saveCache();
      const jRes = syncEntriesToSubstituteJournal(appliedItems, { silent: false });
      renderModalBody();
      if (global.showAppToast) {
        const wkNote = (jRes.ok && jRes.weeks.length) ? ` → Nhật ký: ${jRes.weeks.join(', ')}` : '';
        global.showAppToast(`Đã duyệt & áp ${done}/${targets.length} tiết lên TKB${wkNote}!`);
      }
    });

    body.querySelector('#btnSlPushJournal')?.addEventListener('click', async () => {
      await ensureSessionsTkbCache(false);
      const wkFilter = st.weekMode === 'all' ? null : (st.selectedWeek || '');
      const targets = (st.entries || []).filter((e) => {
        if (!e || e.status === 'rejected' || !e.appliedToTkb || !e.date) return false;
        if (!wkFilter) return true;
        return (e.weekStart || mondayIso(e.date)) === wkFilter;
      });
      const weekSet = new Set();
      targets.forEach((e) => weekSet.add(e.weekStart || mondayIso(e.date)));
      if (wkFilter) weekSet.add(wkFilter);
      const weekStarts = Array.from(weekSet);

      const mismatches = targets.map((e) => ({ e, chk: verifyEntryAgainstTkb(e) })).filter((x) => x.chk.status === 'mismatch');
      let pushList = targets;
      if (mismatches.length) {
        const previewLines = mismatches.slice(0, 6).map(({ e, chk }) =>
          `• ${fmtDdMm(e.date)} ${e.session} T${e.period} ${e.className} — kê khai: ${e.absentDisplay || e.absentTeacher} (${chk.detail})`
        ).join('\n');
        const extra = mismatches.length > 6 ? `\n… và ${mismatches.length - 6} dòng khác.` : '';
        const msg = `Phát hiện ${mismatches.length}/${targets.length} tiết KHÔNG khớp GV nghỉ dạy trên TKB hiện hành:\n${previewLines}${extra}\n\nBạn có muốn BỎ QUA các dòng lệch này và chỉ đẩy ${targets.length - mismatches.length} dòng khớp (đồng thời gỡ các dòng cũ không còn trong lần đẩy này)?`;
        const okSkip = typeof global.showAppConfirm === 'function'
          ? await global.showAppConfirm({ title: 'Cảnh báo tiết lệch TKB', message: msg, confirmText: 'Bỏ qua dòng lệch & Đẩy', cancelText: 'Hủy để kiểm tra lại', tone: 'warning' })
          : confirm(msg);
        if (!okSkip) return;
        const badIds = new Set(mismatches.map((x) => x.e.id));
        pushList = targets.filter((e) => !badIds.has(e.id));
      }

      const jRes = syncEntriesToSubstituteJournal(pushList, { silent: false, replaceWeek: true, weekStarts });
      if (jRes.ok && global.showAppToast) {
        const rmTxt = jRes.removed > 0 ? `, gỡ ${jRes.removed} tiết cũ` : '';
        global.showAppToast(`Đã đồng bộ lần gần nhất: ${jRes.count} tiết (thêm ${jRes.added}, cập nhật ${jRes.updated}${rmTxt}) vào ${jRes.weeks.join(', ')}!`);
      }
    });

    body.querySelectorAll('[data-sl-apply-tkb]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = st.entries.find((x) => x.id === btn.dataset.slApplyTkb);
        if (!item) return;
        const nextApp = !item.appliedToTkb;
        btn.disabled = true;
        try {
          const res = await callAdminApi({
            action: 'subLogAdminSaveEntry',
            entry: Object.assign({}, item, {
              status: nextApp ? 'verified' : item.status,
              appliedToTkb: nextApp
            })
          });
          if (res.entry) Object.assign(item, res.entry);
          else item.appliedToTkb = nextApp;
          saveCache();
          let jMsg = '';
          if (nextApp) {
            const jRes = syncEntriesToSubstituteJournal([item], { silent: false });
            if (jRes.ok && jRes.weeks.length) jMsg = ` → ${jRes.weeks[0]}`;
          } else {
            removeEntryFromSubstituteJournal(item);
          }
          renderModalBody();
          if (global.showAppToast) global.showAppToast(nextApp ? `Đã duyệt & áp tiết lên TKB${jMsg}!` : 'Đã gỡ tiết khỏi TKB & Nhật ký.');
        } catch (err) {
          if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi áp lên TKB', 'danger');
          btn.disabled = false;
        }
      });
    });
    body.querySelector('#btnSlToggleLock')?.addEventListener('click', async () => {
      const nextLock = !(st.lockedWeeks && st.lockedWeeks[wkMon]);
      try {
        const res = await callAdminApi({ action: 'subLogAdminLockWeek', weekStart: wkMon, locked: nextLock });
        st.lockedWeeks = res.lockedWeeks || {};
        saveCache();
        if (global.showAppToast) global.showAppToast(nextLock ? 'Đã khóa chốt sổ tuần này!' : 'Đã mở khóa tuần này!');
        renderModalBody();
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi khóa tuần', 'danger');
      }
    });
    body.querySelector('#btnSlMultiLock')?.addEventListener('click', () => openMultiLockModal());
    body.querySelector('#btnSlExportWk')?.addEventListener('click', () => {
      const list = getFilteredListEntries();
      const wkSat = addDays(wkMon, 5);
      const lbl = st.weekMode === 'all' ? 'Tất cả dữ liệu đã kê khai' : `Từ ngày ${fmtDdMmYyyy(wkMon)} đến ngày ${fmtDdMmYyyy(wkSat)}`;
      const suf = st.weekMode === 'all' ? 'Tat ca' : `Tuan ${fmtDdMm(wkMon).replace('/', '-')} den ${fmtDdMm(wkSat).replace('/', '-')}`;
      exportExcel(list, lbl, suf);
    });
    body.querySelector('#btnSlCopyZalo')?.addEventListener('click', () => {
      const list = getFilteredListEntries();
      const wkSat = addDays(wkMon, 5);
      const t = st.weekMode === 'all' ? 'Tất cả' : `Tuần ${fmtDdMm(wkMon)} – ${fmtDdMm(wkSat)}`;
      copyText(buildZaloReport(list, t), '✅ Đã copy báo cáo Zalo!');
    });

    body.querySelectorAll('[data-sl-verify]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.slVerify;
        const item = st.entries.find((x) => x.id === id);
        if (!item) return;
        const nextSt = item.status === 'verified' ? 'recorded' : 'verified';
        btn.disabled = true;
        try {
          const res = await callAdminApi({ action: 'subLogAdminSaveEntry', entry: Object.assign({}, item, { status: nextSt }) });
          if (res.entry) Object.assign(item, res.entry);
          saveCache();
          renderModalBody();
        } catch (err) {
          if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi cập nhật trạng thái', 'danger');
          btn.disabled = false;
        }
      });
    });

    body.querySelectorAll('[data-sl-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = st.entries.find((x) => x.id === btn.dataset.slEdit);
        if (item) openEntryEditor(item);
      });
    });

    body.querySelectorAll('[data-sl-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.slDel;
        const ok = typeof global.showAppConfirm === 'function'
          ? await global.showAppConfirm({ title: 'Xóa tiết kê khai', message: 'Bạn có chắc chắn muốn xóa dòng này khỏi Sổ Dạy thay?', confirmText: 'Xóa', tone: 'danger' })
          : confirm('Xóa dòng này khỏi Sổ Dạy thay?');
        if (!ok) return;
        try {
          await callAdminApi({ action: 'subLogAdminDeleteEntry', entryId: id });
          st.entries = st.entries.filter((x) => x.id !== id);
          removeEntryFromSubstituteJournal({ id });
          saveCache();
          updateBadges();
          renderModalBody();
          if (global.showAppToast) global.showAppToast('🗑️ Đã xóa dòng kê khai.');
        } catch (err) {
          if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi xóa dòng', 'danger');
        }
      });
    });

    body.querySelectorAll('.sl-wk-block-head.is-collapsible, .sl-mcard-head.is-collapsible').forEach((hd) => {
      hd.addEventListener('click', () => {
        const box = hd.closest('.sl-wk-block, .sl-mcard');
        if (box) box.classList.toggle('is-collapsed');
      });
    });
  }

  function buildAbsentGroupedHtml(inRange) {
    if (!inRange.length) {
      return '<div class="sl-empty">Chưa có dữ liệu trong khoảng ngày này.</div>';
    }
    const groups = new Map();
    inRange.forEach((e) => {
      const key = String(e.absentTeacher || e.absentDisplay || '').trim();
      if (!key) return;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          displayName: String(e.absentDisplay || key).trim(),
          dept: String(e.absentDept || '').trim(),
          subject: stripSubjDisplayTag(e.absentSubject || ''),
          paid: 0,
          swap: 0,
          absOnly: 0,
          total: 0,
          subs: new Map()
        });
      }
      const g = groups.get(key);
      if (!g.subject && e.absentSubject) g.subject = stripSubjDisplayTag(e.absentSubject);
      const eCat = effCatOf(e);
      g.total += 1;
      if (eCat === 'paid_sub') g.paid += 1;
      else if (eCat === 'swap_subject') g.swap += 1;
      else g.absOnly += 1;

      const subKey = eCat === 'absent_only'
        ? '__ABSENT_ONLY__'
        : `${String(e.subTeacher || e.subDisplay || '').trim()}||${eCat}`;
      if (!g.subs.has(subKey)) {
        g.subs.set(subKey, {
          isAbsOnly: eCat === 'absent_only',
          cat: eCat,
          name: eCat === 'absent_only' ? 'Nghỉ dạy (không có người thay)' : String(e.subDisplay || e.subTeacher || '').trim(),
          subject: eCat === 'absent_only' ? '' : stripSubjDisplayTag(e.subSubject || ''),
          slots: []
        });
      }
      g.subs.get(subKey).slots.push(e);
    });

    const sortedGroups = Array.from(groups.values()).sort((a, b) =>
      (b.total - a.total) || a.displayName.localeCompare(b.displayName, 'vi')
    );

    return `<div style="display:flex;flex-direction:column;gap:9px;">`
      + sortedGroups.map((g) => {
        const subRows = Array.from(g.subs.values()).sort((a, b) =>
          (Number(a.isAbsOnly) - Number(b.isAbsOnly)) || (b.slots.length - a.slots.length) || a.name.localeCompare(b.name, 'vi')
        );
        const statBits = [];
        if (g.paid) statBits.push(`<span class="sl-pill is-paid">Cùng môn: ${g.paid}</span>`);
        if (g.swap) statBits.push(`<span class="sl-pill is-swap">Thay môn: ${g.swap}</span>`);
        if (g.absOnly) statBits.push(`<span class="sl-pill is-abs">Nghỉ dạy: ${g.absOnly}</span>`);

        const detailHtml = subRows.map((sr) => {
          const ordered = sr.slots.slice().sort((a, b) =>
            String(a.date || '').localeCompare(String(b.date || ''))
            || ((a.session === 'Chiều' ? 1 : 0) - (b.session === 'Chiều' ? 1 : 0))
            || (Number(a.period || 0) - Number(b.period || 0))
          );
          const slotChips = ordered.map((x) => {
            const dowTxt = DAY_SHORT[(x.dow || 2) - 1] || '';
            const sc = x.session === 'Chiều' ? 'C' : 'S';
            return `${dowTxt} ${fmtDdMm(x.date)} ${sc}-T${x.period} ${x.className}`;
          }).join(' • ');
          const catCls = sr.cat === 'paid_sub' ? 'is-paid' : (sr.cat === 'swap_subject' ? 'is-swap' : 'is-abs');
          const catTxt = sr.cat === 'paid_sub' ? 'Cùng môn' : (sr.cat === 'swap_subject' ? 'Thay môn' : 'Nghỉ dạy');
          return `<div style="padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;display:flex;flex-direction:column;gap:3px;">`
            + `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">`
            + `<span style="font-weight:700;font-size:12.4px;color:${sr.isAbsOnly ? '#9f1239' : '#15803d'};">${sr.isAbsOnly ? '' : '→ '}${esc(sr.name)}${sr.subject ? ` <span style="font-weight:600;opacity:0.85;">(${esc(sr.subject)})</span>` : ''}</span>`
            + `<span style="display:inline-flex;align-items:center;gap:4px;"><span class="sl-pill ${catCls}">${esc(catTxt)}</span><strong style="font-size:12px;color:#1e3a8a;">${sr.slots.length} tiết</strong></span>`
            + `</div>`
            + `<div style="font-size:11.2px;color:#475569;line-height:1.35;">${esc(slotChips)}</div>`
            + `</div>`;
        }).join('');

        return `<div class="sl-mcard">`
          + `<div class="sl-mcard-head" style="background:#dbeafe;color:#1e3a8a;border-bottom:1px solid #93c5fd;">`
          + `<span style="color:#9f1239;font-size:12.8px;">${esc(g.displayName)}${g.subject ? ` <span style="font-weight:600;color:#475569;">(${esc(g.subject)})</span>` : ''}</span>`
          + `<span style="padding:1px 8px;border-radius:999px;background:#1e40af;color:#ffffff;font-size:11.2px;white-space:nowrap;">Nghỉ ${g.total} tiết</span>`
          + `</div>`
          + `<div class="sl-mcard-body" style="gap:6px;">`
          + `<div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">${statBits.join('')}</div>`
          + detailHtml
          + `</div></div>`;
      }).join('') + `</div>`;
  }

  function renderTabSummary() {
    const allDates = (st.entries || []).map((e) => e && e.date).filter(Boolean).sort();
    const minAll = allDates[0] || mondayIso(todayIso());
    const maxAll = allDates[allDates.length - 1] || todayIso();
    const fromIso = st.sumFrom || minAll;
    const toIsoVal = st.sumTo || maxAll;
    const isAllActive = (!st.sumFrom && !st.sumTo) || (fromIso === minAll && toIsoVal === maxAll);
    const inRange = (st.entries || []).filter((e) => e && e.status !== 'rejected' && e.date >= fromIso && e.date <= toIsoVal);
    const isByAbsent = (st.sumView || 'by_absent') === 'by_absent';
    const sumList = computeTeacherSummary(inRange);
    let tSP = 0, tSS = 0, tPay = 0, tAP = 0, tDed = 0;
    sumList.forEach((r) => { tSP += r.subPaid; tSS += r.subSwap; tPay += r.totalPayable; tAP += r.absPaid; tDed += r.absDeduct; });

    const hoursHtml = !sumList.length
      ? '<div class="sl-empty">Chưa có dữ liệu trong khoảng ngày này.</div>'
      : `<div class="sl-table-wrap"><table class="sl-table"><thead><tr>`
        + `<th>STT</th><th>Giáo viên</th><th>Tổ CM</th><th>Cùng môn</th><th>Thay môn</th><th>Tính giờ (+)</th><th>Trừ tiến độ (-)</th><th>Chênh lệch</th><th>Nghỉ CĐ</th>`
        + `</tr></thead><tbody>`
        + sumList.map((r, i) => {
          const diff = r.totalPayable - r.absDeduct;
          const diffClr = diff > 0 ? '#0f766e' : (diff < 0 ? '#be123c' : '#475569');
          return `<tr><td style="text-align:center;">${i + 1}</td><td style="font-weight:700;">${esc(r.displayName)}</td><td>${esc(r.dept || '')}</td>`
            + `<td style="text-align:center;color:#0f766e;">${r.subPaid}</td>`
            + `<td style="text-align:center;color:#5b21b6;">${r.subSwap}</td>`
            + `<td style="text-align:center;font-weight:700;color:#1e40af;background:#eff6ff;">+${r.totalPayable}</td>`
            + `<td style="text-align:center;font-weight:700;color:#be123c;">${r.absDeduct > 0 ? '-' + r.absDeduct : '0'}</td>`
            + `<td style="text-align:center;font-weight:700;color:${diffClr};">${diff > 0 ? '+' + diff : diff}</td>`
            + `<td style="text-align:center;">${r.absPaid}</td></tr>`;
        }).join('')
        + `<tr style="background:#eff6ff;font-weight:700;"><td></td><td>TỔNG CỘNG (${sumList.length} GV)</td><td></td>`
        + `<td style="text-align:center;color:#0f766e;">${tSP}</td><td style="text-align:center;color:#5b21b6;">${tSS}</td>`
        + `<td style="text-align:center;color:#1e40af;">+${tPay}</td><td style="text-align:center;color:#be123c;">${tDed > 0 ? '-' + tDed : '0'}</td>`
        + `<td style="text-align:center;">${(tPay - tDed) > 0 ? '+' + (tPay - tDed) : (tPay - tDed)}</td><td style="text-align:center;">${tAP}</td></tr>`
        + `</tbody></table></div>`
        + `<div class="sl-cards-wrap">`
        + sumList.map((r) => {
          const diff = r.totalPayable - r.absDeduct;
          const diffClr = diff > 0 ? '#0f766e' : (diff < 0 ? '#be123c' : '#475569');
          return `<div class="sl-mcard"><div class="sl-mcard-head is-paid"><span>${esc(r.displayName)}</span><span>${esc(r.dept || '')}</span></div>`
            + `<div class="sl-mcard-body" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12.5px;">`
            + `<div>Tính giờ (+): <strong style="color:#1e40af;">+${r.totalPayable}</strong> <span style="color:#64748b;">(${r.subPaid} cùng / ${r.subSwap} thay)</span></div>`
            + `<div>Trừ tiến độ (-): <strong style="color:#be123c;">${r.absDeduct > 0 ? '-' + r.absDeduct : '0'}</strong></div>`
            + `<div>Chênh lệch: <strong style="color:${diffClr};">${diff > 0 ? '+' + diff : diff}</strong></div>`
            + `<div>Nghỉ công tác: <strong>${r.absPaid}</strong></div>`
            + `</div></div>`;
        }).join('') + `</div>`;

    const contentHtml = isByAbsent ? buildAbsentGroupedHtml(inRange) : hoursHtml;

    return `
      <div class="sl-sum-bar">
        <div class="sl-date-pair">
          <label><span>Từ ngày</span><input type="date" id="inpSlSumFrom" class="sl-input" value="${esc(fromIso)}" /></label>
          <label><span>Đến ngày</span><input type="date" id="inpSlSumTo" class="sl-input" value="${esc(toIsoVal)}" /></label>
        </div>
        <div class="sl-scope-pills sl-sum-pills">
          <button type="button" class="sl-pill-btn" id="btnSlSumThisWk">Tuần này</button>
          <button type="button" class="sl-pill-btn" id="btnSlSumThisMon">Tháng này</button>
          <button type="button" class="sl-pill-btn" id="btnSlSumSem">Học kỳ</button>
          <button type="button" class="sl-pill-btn${isAllActive ? ' active' : ''}" id="btnSlSumAll">Tất cả</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button type="button" class="sl-pill-btn${isByAbsent ? ' active' : ''}" id="btnSlSumByAbs">Theo GV nghỉ dạy</button>
          <button type="button" class="sl-pill-btn${!isByAbsent ? ' active' : ''}" id="btnSlSumByHrs">Tính giờ (+ / -)</button>
        </div>
        <button type="button" class="btn btn-sm btn-primary" id="btnSlExportSum" style="width:100%;justify-content:center;background:#0f766e;border-color:#0f766e;">Xuất Excel 2 Sheet</button>
      </div>
      ${contentHtml}
    `;
  }

  function wireTabSummary(body) {
    body.querySelector('#btnSlSumByAbs')?.addEventListener('click', () => { st.sumView = 'by_absent'; renderModalBody(); });
    body.querySelector('#btnSlSumByHrs')?.addEventListener('click', () => { st.sumView = 'by_hours'; renderModalBody(); });
    body.querySelector('#inpSlSumFrom')?.addEventListener('change', (e) => { st.sumFrom = e.target.value; renderModalBody(); });
    body.querySelector('#inpSlSumTo')?.addEventListener('change', (e) => { st.sumTo = e.target.value; renderModalBody(); });
    body.querySelector('#btnSlSumThisWk')?.addEventListener('click', () => {
      st.sumFrom = mondayIso(todayIso());
      st.sumTo = addDays(st.sumFrom, 5);
      renderModalBody();
    });
    body.querySelector('#btnSlSumThisMon')?.addEventListener('click', () => {
      const td = parseIso(todayIso()) || new Date();
      st.sumFrom = toIso(new Date(td.getFullYear(), td.getMonth(), 1, 12));
      st.sumTo = toIso(new Date(td.getFullYear(), td.getMonth() + 1, 0, 12));
      renderModalBody();
    });
    body.querySelector('#btnSlSumSem')?.addEventListener('click', () => {
      const td = parseIso(todayIso()) || new Date();
      const m = td.getMonth() + 1;
      const y = td.getFullYear();
      if (m >= 8) {
        st.sumFrom = `${y}-08-15`;
        st.sumTo = `${y + 1}-01-15`;
      } else {
        st.sumFrom = `${y}-01-16`;
        st.sumTo = `${y}-06-15`;
      }
      renderModalBody();
    });
    body.querySelector('#btnSlSumAll')?.addEventListener('click', () => {
      st.sumFrom = '';
      st.sumTo = '';
      renderModalBody();
    });
    body.querySelector('#btnSlExportSum')?.addEventListener('click', () => {
      const allDates = (st.entries || []).map((e) => e && e.date).filter(Boolean).sort();
      const fromIso = st.sumFrom || allDates[0] || mondayIso(todayIso());
      const toIsoVal = st.sumTo || allDates[allDates.length - 1] || todayIso();
      const inRange = (st.entries || []).filter((e) => e && e.status !== 'rejected' && e.date >= fromIso && e.date <= toIsoVal);
      exportExcel(
        inRange,
        `Từ ngày ${fmtDdMmYyyy(fromIso)} đến ngày ${fmtDdMmYyyy(toIsoVal)}`,
        `${fmtDdMm(fromIso).replace('/', '-')} den ${fmtDdMm(toIsoVal).replace('/', '-')}`
      );
    });
  }

  function renderTabSettings() {
    const pubLink = buildPublicLink();
    const tm = st.tkbMeta || {};
    const histList = Array.isArray(st.tkbHistoryMeta) ? st.tkbHistoryMeta : [];
    const histHtml = histList.length
      ? `<div style="margin-top:6px;display:flex;flex-direction:column;gap:4px;"><div style="font-size:11.8px;font-weight:700;color:#1e3a8a;">📅 Các mốc TKB đang lưu theo tuần (${histList.length} bản):</div>`
        + histList.map((h) => `<div style="font-size:11.8px;color:#334155;padding:3px 7px;border-radius:7px;background:#f8fafc;border:1px solid #e2e8f0;">• Từ <strong>${esc(fmtDdMmYyyy(h.effectiveWeek))}</strong>: ${esc(h.sessionName || 'TKB')} (${h.slotCount || 0} tiết)</div>`).join('')
        + `</div>`
      : '';
    const tkbDesc = tm.slotCount > 0
      ? `✅ Bản chính: <strong>${esc(tm.sessionName || 'TKB hiện hành')}</strong> • ${tm.classCount} lớp • ${tm.teacherWithSlotsCount} GV • ${tm.slotCount} tiết (${fmtTime(tm.updatedAt)})${histHtml}`
      : '⚠️ Chưa đồng bộ TKB tuần lên Form — hãy bấm nút bên dưới để GV chọn tiết nhanh theo TKB.';

    return `
      <div class="sl-cfg-card">
        <h4>🔗 Đường link gửi Giáo viên kê khai Dạy thay &amp; Đổi giờ</h4>
        <div class="sl-link-box">${esc(pubLink)}</div>
        <div class="sl-actions-bar">
          <button type="button" class="btn btn-sm btn-primary" id="btnSlCopyLink">📋 Copy link</button>
          <button type="button" class="btn btn-sm btn-soft" id="btnSlCopyInvite" style="color:#0f766e;border-color:#99f6e4;background:#f0fdfa;">💬 Copy lời mời Zalo</button>
          <button type="button" class="btn btn-sm btn-soft" id="btnSlOpenLink">🌐 Mở thử</button>
        </div>
        <p style="margin:6px 0 0;font-size:12px;color:#475569;">Đặt chung cùng Cổng Báo nghỉ GV — GV đã xác thực 4 số cuối SĐT ở Báo nghỉ có thể bấm chuyển sang Dạy thay ngay mà không cần nhập lại.</p>
      </div>

      <div class="sl-cfg-card">
        <h4>⚡ Đồng bộ Danh sách GV, Lớp &amp; TKB tuần lên Form</h4>
        <div class="sl-box is-info" style="margin-bottom:8px;">${tkbDesc}<br>👥 Danh bạ trên Form: <strong>${st.teacherCount} GV</strong> (${st.teachersWithPhoneCount} GV có SĐT • ${st.teachersWithEmailCount || 0} GV có Email).</div>
        <div class="sl-actions-bar" style="margin-top:4px;">
          <button type="button" class="btn btn-sm btn-primary" id="btnSlSyncTkb" style="background:#0f766e;border-color:#0f766e;">Đồng bộ GV, TKB &amp; Dạy thay lên Web</button>
        </div>
        <p style="margin:6px 0 0;font-size:11.8px;color:#475569;">1 lần bấm tự đồng bộ cả <strong>TKB sau đổi buổi/tiết</strong> lẫn các tiết <strong>dạy thay xếp tay trên phần mềm</strong> (tự vào mục <strong>Đã gửi</strong> và khóa chống nhập trùng).</p>
      </div>

      <div class="sl-cfg-card">
        <h4>⚙️ Cài đặt biểu mẫu</h4>
        <label style="display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:6px;cursor:pointer;">
          <input type="checkbox" id="chkSlAccepting"${st.accepting ? ' checked' : ''} style="width:17px;height:17px;" />
          <span>Đang mở tiếp nhận kê khai Dạy thay / Đổi giờ từ Giáo viên</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:6px;cursor:pointer;">
          <input type="checkbox" id="chkSlNotifyTeaEmail"${st.notifyTeacherEmail !== false ? ' checked' : ''} style="width:17px;height:17px;" />
          <span>Tự gửi Email xác nhận cho GV dạy thay &amp; GV nghỉ dạy</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:8px;cursor:pointer;">
          <input type="checkbox" id="chkSlNotifyAdminEmail"${st.notifyAdminEmail === true ? ' checked' : ''} style="width:17px;height:17px;" />
          <span>Gửi Email báo Admin khi có kê khai dạy thay mới</span>
        </label>
        <div class="sl-field">
          <label for="inpSlPublicUrl">Địa chỉ web Form Dạy thay (GitHub Pages)</label>
          <input type="url" id="inpSlPublicUrl" class="sl-input" value="${esc(st.publicFormUrl || DEFAULT_PUBLIC_URL)}" />
        </div>
        <div class="sl-field">
          <label for="inpSlNote">Thông báo hướng dẫn đầu trang cho GV</label>
          <textarea id="inpSlNote" class="sl-input" rows="2">${esc(st.note || '')}</textarea>
        </div>
        <div class="sl-actions-bar" style="margin-top:8px;">
          <button type="button" class="btn btn-sm btn-primary" id="btnSlSaveCfg">💾 Lưu cài đặt</button>
          <button type="button" class="btn btn-sm btn-soft" id="btnSlMultiLockCfg" style="color:#1e40af;border-color:#93c5fd;background:#eff6ff;">Khóa / Mở nhiều tuần</button>
          <button type="button" class="btn btn-sm btn-soft" id="btnSlPurgeOld" style="color:#be123c;border-color:#fecdd3;background:#fff1f2;">🧹 Dọn dữ liệu cũ (&gt; 180 ngày)</button>
        </div>
      </div>
    `;
  }

  function openMultiLockModal() {
    ensureStyles();
    if (st.editModalEl) { st.editModalEl.remove(); st.editModalEl = null; }
    const td = todayIso();
    const thisMon = mondayIso(td);
    const lastMon = addDays(thisMon, -7);
    const curYm = td.slice(0, 7);
    const tdObj = parseIso(td) || new Date();
    const syYear = (tdObj.getMonth() + 1) >= 8 ? tdObj.getFullYear() : (tdObj.getFullYear() - 1);
    const syStartMon = mondayIso(`${syYear}-08-17`);
    const endMon = addDays(thisMon, 4 * 7);

    const wkMap = new Map();
    const addWk = (m) => {
      if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(m)) return;
      const mon = mondayIso(m);
      if (!wkMap.has(mon)) wkMap.set(mon, 0);
    };
    for (let cursor = syStartMon; cursor <= endMon; cursor = addDays(cursor, 7)) {
      addWk(cursor);
    }
    Object.keys(st.lockedWeeks || {}).forEach((k) => addWk(k));
    (st.entries || []).forEach((e) => {
      if (!e || e.status === 'rejected' || !e.date) return;
      const mon = mondayIso(e.weekStart || e.date);
      wkMap.set(mon, (wkMap.get(mon) || 0) + 1);
    });

    const weeks = Array.from(wkMap.keys()).sort((a, b) => b.localeCompare(a));
    const rowsHtml = weeks.map((mon) => {
      const sat = addDays(mon, 5);
      const cnt = wkMap.get(mon) || 0;
      const locked = !!(st.lockedWeeks && st.lockedWeeks[mon]);
      const tags = [];
      if (mon === thisMon) tags.push('Tuần này');
      else if (mon === lastMon) tags.push('Tuần trước');
      if (cnt > 0) tags.push(`${cnt} tiết`);
      const badge = locked
        ? '<span class="sl-pill is-abs">Đã khóa</span>'
        : '<span class="sl-pill is-paid">Đang mở</span>';
      return `<label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border:1px solid ${locked ? '#fda4af' : '#cbd5e1'};border-radius:9px;background:${locked ? '#fff1f2' : '#ffffff'};cursor:pointer;flex-shrink:0;">`
        + `<span style="display:flex;align-items:center;gap:8px;min-width:0;">`
        + `<input type="checkbox" class="sl-mlk-chk" value="${esc(mon)}" style="width:17px;height:17px;flex-shrink:0;" />`
        + `<span style="min-width:0;">`
        + `<strong style="display:block;font-size:12.6px;color:#0f172a;">Tuần ${fmtDdMm(mon)} – ${fmtDdMm(sat)}/${sat.slice(0, 4)}</strong>`
        + (tags.length ? `<span style="font-size:11px;color:#64748b;font-weight:600;">${esc(tags.join(' • '))}</span>` : '')
        + `</span></span>${badge}</label>`;
    }).join('');

    const wrap = document.createElement('div');
    wrap.className = 'sl-backdrop';
    wrap.style.zIndex = '9950';
    wrap.innerHTML = `
      <div class="sl-panel" style="max-width:460px;max-height:86vh;" role="dialog" aria-modal="true" aria-label="Khóa / Mở khóa nhiều tuần">
        <div class="sl-head">
          <div>
            <strong>Khóa / Mở khóa nhiều tuần</strong>
            <span class="sl-head-sub">Tick chọn các tuần cần chốt sổ hoặc mở lại</span>
          </div>
          <div class="sl-head-acts">
            <button type="button" class="sl-icon-btn" id="btnSlMlkClose" aria-label="Đóng">✕</button>
          </div>
        </div>
        <div class="sl-body" style="gap:7px;">
          <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;">
            <button type="button" class="sl-pill-btn" id="btnSlMlkPast" style="font-size:11px;padding:5px 2px;">Tuần cũ</button>
            <button type="button" class="sl-pill-btn" id="btnSlMlkMon" style="font-size:11px;padding:5px 2px;">Tháng này</button>
            <button type="button" class="sl-pill-btn" id="btnSlMlkAll" style="font-size:11px;padding:5px 2px;">Chọn hết</button>
            <button type="button" class="sl-pill-btn" id="btnSlMlkNone" style="font-size:11px;padding:5px 2px;">Bỏ chọn</button>
          </div>
          <div id="slMlkList" style="display:flex;flex-direction:column;gap:6px;flex:1 1 auto;min-height:0;max-height:54vh;overflow-y:auto;padding-right:2px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;">${rowsHtml}</div>
          <div id="slMlkStatus" style="font-size:12px;color:#334155;font-weight:600;text-align:center;">Đã chọn: 0 tuần</div>
          <div class="sl-actions-bar" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" class="btn btn-sm btn-primary" id="btnSlMlkLock" style="background:#be123c;border-color:#be123c;justify-content:center;">Khóa đã chọn</button>
            <button type="button" class="btn btn-sm btn-soft" id="btnSlMlkUnlock" style="color:#0f766e;border-color:#99f6e4;background:#f0fdfa;justify-content:center;">Mở khóa đã chọn</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    st.editModalEl = wrap;

    const getChecks = () => Array.from(wrap.querySelectorAll('.sl-mlk-chk'));
    const updateStatus = () => {
      const n = getChecks().filter((c) => c.checked).length;
      const el = wrap.querySelector('#slMlkStatus');
      if (el) el.textContent = `Đã chọn: ${n} tuần`;
    };
    const closeMlk = () => {
      document.removeEventListener('keydown', onEsc);
      if (st.editModalEl === wrap) st.editModalEl = null;
      wrap.remove();
    };
    const onEsc = (e) => { if (e.key === 'Escape') closeMlk(); };
    document.addEventListener('keydown', onEsc);
    wrap.querySelector('#btnSlMlkClose')?.addEventListener('click', closeMlk);
    getChecks().forEach((c) => c.addEventListener('change', updateStatus));

    wrap.querySelector('#btnSlMlkPast')?.addEventListener('click', () => {
      getChecks().forEach((c) => { c.checked = c.value < thisMon; });
      updateStatus();
    });
    wrap.querySelector('#btnSlMlkMon')?.addEventListener('click', () => {
      getChecks().forEach((c) => {
        const sat = addDays(c.value, 5);
        c.checked = c.value.slice(0, 7) === curYm || sat.slice(0, 7) === curYm;
      });
      updateStatus();
    });
    wrap.querySelector('#btnSlMlkAll')?.addEventListener('click', () => {
      getChecks().forEach((c) => { c.checked = true; });
      updateStatus();
    });
    wrap.querySelector('#btnSlMlkNone')?.addEventListener('click', () => {
      getChecks().forEach((c) => { c.checked = false; });
      updateStatus();
    });

    const applyBulk = async (targetLock) => {
      const picked = getChecks().filter((c) => c.checked).map((c) => c.value);
      if (!picked.length) {
        if (global.showAppToast) global.showAppToast('Vui lòng tick chọn ít nhất 1 tuần.');
        return;
      }
      const needChange = picked.filter((wk) => Boolean(st.lockedWeeks && st.lockedWeeks[wk]) !== targetLock);
      if (!needChange.length) {
        if (global.showAppToast) global.showAppToast(targetLock ? 'Các tuần đã chọn đều đang khóa sẵn.' : 'Các tuần đã chọn đều đang mở sẵn.');
        return;
      }
      const bLock = wrap.querySelector('#btnSlMlkLock');
      const bUnlock = wrap.querySelector('#btnSlMlkUnlock');
      if (bLock) bLock.disabled = true;
      if (bUnlock) bUnlock.disabled = true;
      const stEl = wrap.querySelector('#slMlkStatus');
      let done = 0;
      let errMsg = '';
      for (let i = 0; i < needChange.length; i++) {
        const wk = needChange[i];
        if (stEl) stEl.textContent = `Đang xử lý ${i + 1}/${needChange.length}: tuần ${fmtDdMm(wk)}...`;
        try {
          const res = await callAdminApi({ action: 'subLogAdminLockWeek', weekStart: wk, locked: targetLock });
          st.lockedWeeks = res.lockedWeeks || st.lockedWeeks || {};
          done++;
        } catch (err) {
          errMsg = err.message || String(err);
        }
      }
      saveCache();
      renderModalBody();
      if (errMsg && done === 0) {
        if (bLock) bLock.disabled = false;
        if (bUnlock) bUnlock.disabled = false;
        if (stEl) stEl.textContent = `Lỗi: ${errMsg}`;
        return;
      }
      closeMlk();
      if (global.showAppToast) {
        global.showAppToast(targetLock
          ? `Đã khóa ${done}/${needChange.length} tuần!`
          : `Đã mở khóa ${done}/${needChange.length} tuần!`);
      }
    };

    wrap.querySelector('#btnSlMlkLock')?.addEventListener('click', () => applyBulk(true));
    wrap.querySelector('#btnSlMlkUnlock')?.addEventListener('click', () => applyBulk(false));
  }

  function wireTabSettings(body) {
    body.querySelector('#btnSlMultiLockCfg')?.addEventListener('click', () => openMultiLockModal());
    const link = buildPublicLink();
    body.querySelector('#btnSlCopyLink')?.addEventListener('click', () => copyText(link, '✅ Đã copy link Dạy thay / Đổi giờ!'));
    body.querySelector('#btnSlCopyInvite')?.addEventListener('click', () => {
      const msg =
        `📢 THÔNG BÁO KÊ KHAI TIẾT DẠY THAY, ĐỔI GIỜ, NGHỈ DẠY\n` +
        `Kính gửi Quý Thầy/Cô ${st.schoolName},\n` +
        `Thầy/Cô có tiết dạy thay (công tác/chế độ), đổi giờ hoặc nghỉ dạy vui lòng nhập ngay vào đường link dưới đây để nhà trường tổng hợp:\n` +
        `${link}\n` +
        `(Chọn tên + nhập 4 số cuối SĐT xác nhận → chọn ngày & tích chọn tiết từ TKB là xong.)`;
      copyText(msg, '✅ Đã copy tin nhắn mời kèm link — dán thẳng vào nhóm Zalo!');
    });
    body.querySelector('#btnSlOpenLink')?.addEventListener('click', () => global.open(link, '_blank', 'noopener'));

    async function pushAdminSubsFromLocal(payload) {
      let subStore = null;
      try { subStore = JSON.parse(localStorage.getItem(SUB_STORE_KEY) || '{}') || {}; } catch (_) {}
      const itemsMap = (subStore && subStore.items && typeof subStore.items === 'object') ? subStore.items : {};
      const allSch = Object.values(itemsMap).filter((x) => x && Array.isArray(x.versions));
      const targetWk = (payload && payload.tkbSnapshot && payload.tkbSnapshot.effectiveWeek) || '';
      const targetWkSat = targetWk ? addDays(targetWk, 5) : '';
      const schEffWeek = (x) => {
        if (!x) return '';
        const iso = extractIsoFromText(x.effectiveDate || (x.settings && (x.settings.effectiveDate || x.settings.weekStart)) || x.name || '');
        return iso ? mondayIso(iso) : '';
      };
      let curSch = null;
      if (targetWk) curSch = allSch.find((x) => schEffWeek(x) === targetWk) || null;
      if (!curSch && subStore && subStore.activeId && itemsMap[subStore.activeId]) {
        const actItem = itemsMap[subStore.activeId];
        const actWk = schEffWeek(actItem);
        if (!targetWk || !actWk || actWk === targetWk) curSch = actItem;
      }
      if (!curSch || !Array.isArray(curSch.versions)) return { found: 0, pushed: 0 };
      const roster = (payload && payload.teachers) || [];
      const fm = (curSch.teacherFullNames && typeof curSch.teacherFullNames === 'object') ? curSch.teacherFullNames : {};
      const matchRoster = (raw) => {
        const sA = stripVi(raw || '');
        const sB = stripVi(fm[raw] || raw || '');
        if (!sA && !sB) return { name: String(raw || '').trim(), displayName: String(raw || '').trim() };
        for (let i = 0; i < roster.length; i++) {
          const r = roster[i];
          if (stripVi(r.name) === sA || stripVi(r.displayName) === sA || stripVi(r.name) === sB || stripVi(r.displayName) === sB) return r;
        }
        return { name: String(fm[raw] || raw || '').trim(), displayName: String(fm[raw] || raw || '').trim() };
      };
      const dayCodeMap = { HAI: 2, BA: 3, 'TƯ': 4, TU: 4, 'NĂM': 5, NAM: 5, 'SÁU': 6, SAU: 6, 'BẢY': 7, BAY: 7, 'THỨ HAI': 2, 'THỨ BA': 3, 'THỨ TƯ': 4, 'THỨ NĂM': 5, 'THỨ SÁU': 6, 'THỨ BẢY': 7 };
      const existingKeys = new Set();
      (st.entries || []).forEach((it) => {
        if (!it || it.status === 'rejected') return;
        existingKeys.add(`${it.date}|${it.session === 'Chiều' ? 'C' : 'S'}|${Number(it.period)}|${String(it.className || '').trim().toUpperCase()}`);
      });
      const toPush = [];
      const defWkMon = mondayIso(todayIso());
      curSch.versions.forEach((v) => {
        if (!v) return;
        if (v.source === 'sublog' || String(v.id || '').startsWith('sl_wk_')) return;
        const vEffIso = extractIsoFromText(v.weekStart || v.startDate || v.date || v.name || v.label || '')
          || extractIsoFromText(curSch.settings && curSch.settings.weekStart)
          || defWkMon;
        const vWk = mondayIso(vEffIso);
        (Array.isArray(v && v.plan) ? v.plan : []).forEach((p) => {
          if (!p || !p.action) return;
          const m = p.meta || {};
          const mSyncId = String(m.syncId || m.sourceId || '');
          if (m.source === 'sublog' || m.subLogId || mSyncId.startsWith('sublog_') || /sổ\s*web/i.test(String(m.kind || ''))) return;
          const act = p.action;
          if (act.type !== 'sub' && act.type !== 'clear') return;
          const dow = dayCodeMap[String(act.day || m.day || '').trim().toUpperCase()] || 0;
          const itemWk = extractIsoFromText(m.weekStart || '') ? mondayIso(extractIsoFromText(m.weekStart)) : vWk;
          const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(String(m.date || ''))
            ? String(m.date)
            : (dow >= 2 && dow <= 7 ? addDays(itemWk, dow - 2) : '');
          if (!dateIso) return;
          if (targetWk && targetWkSat && (dateIso < targetWk || dateIso > targetWkSat)) return;
          const session = (stripVi(act.session || m.session || '').includes('chieu')) ? 'Chiều' : 'Sáng';
          const sessCode = session === 'Chiều' ? 'C' : 'S';
          const period = Number(act.period || m.period || 0);
          const className = String(act.className || m.className || '').trim().toUpperCase();
          if (!period || !className) return;
          const sig = `${dateIso}|${sessCode}|${period}|${className}`;
          if (existingKeys.has(sig)) return;
          const absR = matchRoster(m.fromTeacher || '');
          if (!absR.name) return;
          const isClear = act.type === 'clear';
          const subR = isClear ? { name: '', displayName: '' } : matchRoster(act.toTeacher || m.toTeacher || '');
          const absSubj = stripSubjDisplayTag(m.origSubject || m.subject || '');
          const subSubj = isClear ? '' : stripSubjDisplayTag(act.subject || m.subject || absSubj);
          const cat = isClear ? 'absent_only' : (absSubj && subSubj && normSubjForCompare(absSubj) !== normSubjForCompare(subSubj) ? 'swap_subject' : 'paid_sub');
          existingKeys.add(sig);
          toPush.push({
            date: dateIso, session, period, className,
            absentTeacher: absR.name, absentDisplay: absR.displayName || absR.name, absentDept: absR.dept || '', absentSubject: absSubj,
            subTeacher: subR.name, subDisplay: subR.displayName || subR.name, subDept: subR.dept || '', subSubject: subSubj,
            category: cat, status: 'verified', appliedToTkb: true,
            note: m.note ? `Admin xếp: ${String(m.note).slice(0, 160)}` : 'Admin đã xếp trên phần mềm'
          });
        });
      });
      if (!toPush.length) return { found: 0, pushed: 0 };
      let okCnt = 0;
      for (let i = 0; i < toPush.length; i++) {
        try {
          const r = await callAdminApi({ action: 'subLogAdminSaveEntry', entry: toPush[i] });
          if (r && r.entry) st.entries.unshift(r.entry);
          okCnt++;
        } catch (_) {}
      }
      return { found: toPush.length, pushed: okCnt };
    }

    body.querySelector('#btnSlSyncTkb')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const payload = buildRosterAndTkbPayload();
      if (!payload.teachers.length) {
        if (global.showAppAlert) global.showAppAlert('Chưa có danh sách Giáo viên trên máy. Hãy nạp TKB trước.', 'Đồng bộ lên Form', 'warning');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Đang đồng bộ TKB & dạy thay...';
      try {
        const withPhoneCnt = payload.teachers.filter((t) => t && t.phoneLast4 && t.phoneLast4.length === 4).length;
        const apiBody = {
          action: 'subLogAdminConfig',
          tkbSnapshot: payload.tkbSnapshot
        };
        // Nếu tuần đang đẩy có đổi buổi/đổi tiết, tự chèn mốc TKB gốc sạch cho tuần kế tiếp (nếu tuần kế tiếp chưa có mốc riêng)
        if (payload.appliedStructCount > 0 && payload.baseSlots && payload.tkbSnapshot && payload.tkbSnapshot.effectiveWeek) {
          const nextWk = addDays(payload.tkbSnapshot.effectiveWeek, 7);
          const hasNextHist = Array.isArray(st.tkbHistoryMeta) && st.tkbHistoryMeta.some((h) => h && h.effectiveWeek === nextWk);
          if (!hasNextHist) {
            apiBody.tkbHistoryBatch = [{
              effectiveWeek: nextWk,
              sessionName: (payload.tkbSnapshot.sessionName || 'TKB') + ' (gốc)',
              classes: payload.tkbSnapshot.classes,
              subjects: payload.tkbSnapshot.subjects,
              teacherSubjects: payload.tkbSnapshot.teacherSubjects,
              slots: payload.baseSlots
            }];
          }
        }
        if (withPhoneCnt > 0 || st.teachersWithPhoneCount === 0) {
          apiBody.teachers = payload.teachers;
        }
        const res = await callAdminApi(apiBody);
        st.teacherCount = Number(res.teacherCount) || payload.teachers.length;
        st.teachersWithPhoneCount = Number(res.teachersWithPhoneCount) || 0;
        st.teachersWithEmailCount = Number(res.teachersWithEmailCount) || 0;
        if (res.formKey) st.formKey = res.formKey;
        if (res.tkbMeta) st.tkbMeta = Object.assign({}, st.tkbMeta, res.tkbMeta);
        if (Array.isArray(res.tkbHistoryMeta)) st.tkbHistoryMeta = res.tkbHistoryMeta;
        const subRes = await pushAdminSubsFromLocal(payload);
        saveCache();
        updateBadges();
        if (global.showAppToast) {
          const effTxt = fmtDdMmYyyy(payload.tkbSnapshot.effectiveWeek);
          const swapInfo = payload.appliedStructCount > 0
            ? ` • áp dụng ${payload.appliedStructCount} lệnh đổi buổi/tiết`
            : '';
          const subInfo = subRes.found > 0
            ? ` • đẩy ${subRes.pushed}/${subRes.found} tiết dạy thay PM`
            : '';
          global.showAppToast(`Đã đồng bộ ${st.tkbMeta.slotCount} tiết TKB (từ ${effTxt}${swapInfo}${subInfo})!`);
        }
        renderModalBody();
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi đồng bộ TKB lên Form', 'danger');
        btn.disabled = false;
        btn.textContent = 'Đồng bộ GV, TKB & Dạy thay lên Web';
      }
    });

    body.querySelector('#btnSlSaveCfg')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const accepting = !!body.querySelector('#chkSlAccepting')?.checked;
      const notifyTeacherEmail = !!body.querySelector('#chkSlNotifyTeaEmail')?.checked;
      const notifyAdminEmail = !!body.querySelector('#chkSlNotifyAdminEmail')?.checked;
      const publicFormUrl = (body.querySelector('#inpSlPublicUrl')?.value || '').trim() || DEFAULT_PUBLIC_URL;
      const note = (body.querySelector('#inpSlNote')?.value || '').trim();
      btn.disabled = true;
      try {
        const res = await callAdminApi({ action: 'subLogAdminConfig', accepting, notifyTeacherEmail, notifyAdminEmail, publicFormUrl, note });
        st.accepting = res.accepting !== false;
        st.notifyTeacherEmail = res.notifyTeacherEmail !== false;
        st.notifyAdminEmail = res.notifyAdminEmail === true;
        st.publicFormUrl = res.publicFormUrl || publicFormUrl;
        st.note = res.note || '';
        saveCache();
        if (global.showAppToast) global.showAppToast('✅ Đã lưu cài đặt Sổ Dạy thay!');
        renderModalBody();
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi lưu cài đặt', 'danger');
        btn.disabled = false;
      }
    });

    body.querySelector('#btnSlPurgeOld')?.addEventListener('click', async () => {
      const ok = typeof global.showAppConfirm === 'function'
        ? await global.showAppConfirm({ title: 'Dọn dữ liệu cũ', message: 'Xóa các dòng kê khai cũ hơn 180 ngày trên Google Drive?', confirmText: 'Dọn ngay' })
        : confirm('Xóa các dòng kê khai cũ hơn 180 ngày?');
      if (!ok) return;
      try {
        const res = await callAdminApi({ action: 'subLogAdminPurgeOld', keepDays: 180 });
        if (global.showAppToast) global.showAppToast(`🧹 Đã dọn ${res.removed || 0} dòng cũ.`);
        await refreshData({ force: true });
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi dọn dữ liệu', 'danger');
      }
    });
  }

  // ==================== POPUP THÊM / SỬA 1 DÒNG ====================
  function openEntryEditor(existing) {
    if (st.editModalEl) st.editModalEl.remove();
    const snap = buildRosterAndTkbPayload();
    const teaOpts = snap.teachers.map((t) => `<option value="${esc(t.name)}">${esc(t.displayName)}</option>`).join('');
    const e = existing || {
      id: '',
      date: todayIso(),
      session: 'Sáng',
      period: 1,
      className: (snap.tkbSnapshot.classes && snap.tkbSnapshot.classes[0]) || '',
      absentTeacher: '',
      absentSubject: '',
      subTeacher: '',
      subSubject: '',
      category: 'paid_sub',
      note: '',
      status: 'recorded'
    };

    const wrap = document.createElement('div');
    wrap.className = 'sl-backdrop';
    wrap.style.zIndex = '9960';
    wrap.innerHTML = `
      <div class="sl-panel" style="max-width:520px;max-height:88vh;" role="dialog" aria-modal="true">
        <div class="sl-head">
          <strong>${e.id ? '✏️ Sửa dòng kê khai' : '➕ Thêm tiết Dạy thay / Đổi giờ'}</strong>
          <button type="button" class="sl-icon-btn" id="btnSlEdClose">✕</button>
        </div>
        <div class="sl-body" style="display:flex;flex-direction:column;gap:9px;">
          <div style="display:grid;grid-template-columns:1.2fr 1fr 0.7fr 0.9fr;gap:7px;">
            <label class="sl-field"><span>Ngày</span><input type="date" id="edSlDate" class="sl-input" value="${esc(e.date)}" /></label>
            <label class="sl-field"><span>Buổi</span><select id="edSlSess" class="sl-input"><option value="Sáng"${e.session === 'Sáng' ? ' selected' : ''}>Sáng</option><option value="Chiều"${e.session === 'Chiều' ? ' selected' : ''}>Chiều</option></select></label>
            <label class="sl-field"><span>Tiết</span><select id="edSlPer" class="sl-input">${[1,2,3,4,5].map((p) => `<option value="${p}"${Number(e.period) === p ? ' selected' : ''}>${p}</option>`).join('')}</select></label>
            <label class="sl-field"><span>Lớp</span><input type="text" id="edSlClass" class="sl-input" value="${esc(e.className)}" placeholder="11A4" /></label>
          </div>
          <label class="sl-field"><span>Loại</span>
            <select id="edSlCat" class="sl-input">
              <option value="paid_sub"${e.category === 'paid_sub' ? ' selected' : ''}>Công tác, nghỉ có chế độ tính giờ dạy</option>
              <option value="swap_subject"${e.category === 'swap_subject' ? ' selected' : ''}>Thay môn / Đổi giờ</option>
              <option value="absent_only"${e.category === 'absent_only' ? ' selected' : ''}>Nghỉ dạy (không có người thay)</option>
            </select>
          </label>
          <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:8px;">
            <label class="sl-field"><span>GV nghỉ dạy</span><input list="dlSlTea" id="edSlAbsT" class="sl-input" value="${esc(e.absentTeacher)}" placeholder="Tên GV nghỉ..." /></label>
            <label class="sl-field"><span>Môn nghỉ</span><input type="text" id="edSlAbsM" class="sl-input" value="${esc(e.absentSubject)}" placeholder="Môn..." /></label>
          </div>
          <div id="edSlSubRow" style="display:grid;grid-template-columns:1.3fr 1fr;gap:8px;">
            <label class="sl-field"><span>GV dạy thay</span><input list="dlSlTea" id="edSlSubT" class="sl-input" value="${esc(e.subTeacher)}" placeholder="Tên GV dạy thay..." /></label>
            <label class="sl-field"><span>Môn thay</span><input type="text" id="edSlSubM" class="sl-input" value="${esc(e.subSubject)}" placeholder="Môn..." /></label>
          </div>
          <datalist id="dlSlTea">${teaOpts}</datalist>
          <label class="sl-field"><span>Lý do / Ghi chú thêm</span><input type="text" id="edSlNote" class="sl-input" value="${esc(e.note)}" placeholder="VD: Đi tập huấn Sở..." /></label>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px;">
            <button type="button" class="btn btn-sm btn-soft" id="btnSlEdCancel">Hủy</button>
            <button type="button" class="btn btn-sm btn-primary" id="btnSlEdSave">💾 Lưu dòng này</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    st.editModalEl = wrap;

    const closeEd = () => { wrap.remove(); st.editModalEl = null; };
    const toggleSubRow = () => {
      const isAbs = wrap.querySelector('#edSlCat').value === 'absent_only';
      wrap.querySelector('#edSlSubRow').style.display = isAbs ? 'none' : 'grid';
    };
    toggleSubRow();
    wrap.querySelector('#edSlCat').addEventListener('change', toggleSubRow);
    wrap.querySelector('#btnSlEdClose').onclick = closeEd;
    wrap.querySelector('#btnSlEdCancel').onclick = closeEd;
    wrap.addEventListener('click', (ev) => { if (ev.target === wrap) closeEd(); });
    wrap.querySelector('#btnSlEdSave').onclick = async (ev) => {
      const btn = ev.currentTarget;
      const absName = (wrap.querySelector('#edSlAbsT').value || '').trim();
      const subName = (wrap.querySelector('#edSlSubT').value || '').trim();
      const findT = (nm) => snap.teachers.find((t) => t.name === nm || t.displayName === nm) || null;
      const absRec = findT(absName);
      const subRec = findT(subName);
      const entryPayload = {
        id: e.id || '',
        date: wrap.querySelector('#edSlDate').value,
        session: wrap.querySelector('#edSlSess').value,
        period: Number(wrap.querySelector('#edSlPer').value),
        className: (wrap.querySelector('#edSlClass').value || '').trim().toUpperCase(),
        category: wrap.querySelector('#edSlCat').value,
        absentTeacher: absRec ? absRec.name : absName,
        absentDisplay: absRec ? absRec.displayName : absName,
        absentDept: absRec ? absRec.dept : (e.absentDept || ''),
        absentSubject: (wrap.querySelector('#edSlAbsM').value || '').trim(),
        subTeacher: subRec ? subRec.name : subName,
        subDisplay: subRec ? subRec.displayName : subName,
        subDept: subRec ? subRec.dept : (e.subDept || ''),
        subSubject: (wrap.querySelector('#edSlSubM').value || '').trim(),
        note: (wrap.querySelector('#edSlNote').value || '').trim(),
        status: e.status || 'recorded'
      };
      btn.disabled = true;
      btn.textContent = '⏳ Đang lưu...';
      try {
        const res = await callAdminApi({ action: 'subLogAdminSaveEntry', entry: entryPayload });
        if (res.entry) {
          const idx = st.entries.findIndex((x) => x.id === res.entry.id);
          if (idx >= 0) st.entries[idx] = res.entry;
          else st.entries.unshift(res.entry);
        }
        saveCache();
        updateBadges();
        closeEd();
        renderModalBody();
        if (global.showAppToast) global.showAppToast('✅ Đã lưu dòng kê khai!');
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert(err.message || String(err), 'Lỗi lưu dòng', 'danger');
        btn.disabled = false;
        btn.textContent = '💾 Lưu dòng này';
      }
    };
  }

  // ==================== MODAL SHELL & CSS ====================
  function ensureStyles() {
    if (document.getElementById('subLogPortalCss')) return;
    const style = document.createElement('style');
    style.id = 'subLogPortalCss';
    style.textContent = `
      .sl-backdrop {
        position: fixed; inset: 0; background: rgba(15, 23, 42, 0.58); z-index: 9920;
        display: flex; align-items: center; justify-content: center; padding: 12px;
        overscroll-behavior: none; touch-action: none;
      }
      .sl-backdrop.is-inline-pane {
        inset: auto;
        background: transparent;
        z-index: 45;
        padding: 0 !important;
        align-items: stretch;
        justify-content: stretch;
        touch-action: auto;
      }
      .sl-backdrop.is-inline-pane .sl-panel {
        width: 100%;
        height: 100%;
        max-width: none;
        max-height: none;
        border-radius: 0;
        border: none;
        border-left: 1px solid #e2e8f0;
        box-shadow: none;
      }
      .sl-backdrop.is-inline-pane #btnSlClose {
        display: none !important;
      }
      .sl-panel {
        width: min(1020px, 100%); max-height: min(92vh, 860px);
        background: #ffffff; border: 1px solid #cbd5e1; border-radius: 16px;
        box-shadow: 0 20px 50px rgba(15, 23, 42, 0.3);
        display: flex; flex-direction: column; overflow: hidden;
        touch-action: auto;
      }
      .sl-head {
        padding: 9px 12px; background: linear-gradient(135deg, #1e40af, #2563eb); color: #ffffff;
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
      }
      .sl-head strong { font-size: 14px; font-weight: 700; display: block; line-height: 1.2; }
      .sl-head-sub { font-size: 10.6px; opacity: 0.9; display: block; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 72vw; }
      .sl-head-acts { display: flex; gap: 5px; flex-shrink: 0; }
      .sl-icon-btn {
        width: 30px; height: 30px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.4);
        background: rgba(255,255,255,0.16); color: #ffffff; font-weight: 700; cursor: pointer;
      }
      .sl-tabs {
        display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px;
        padding: 6px 10px; background: #f8fafc; border-bottom: 1px solid #e2e8f0;
      }
      .sl-tab {
        height: 34px; padding: 0 6px; border-radius: 8px; border: 1px solid #cbd5e1;
        background: #ffffff; color: #334155; font-size: 11.8px; font-weight: 700; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
      }
      .sl-tab.active { background: #1e40af; border-color: #1e40af; color: #ffffff; }
      .sl-body {
        padding: 8px 10px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 7px;
        background: #e8eef6;
        overscroll-behavior: contain; -webkit-overflow-scrolling: touch; touch-action: pan-y;
      }
      .sl-toolbar { display: flex; flex-direction: column; gap: 6px; width: 100%; }
      .sl-wk-nav {
        display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 6px; width: 100%;
      }
      .sl-focus-shell {
        background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px;
        padding: 8px 10px; display: flex; flex-direction: column; gap: 7px;
        box-shadow: 0 1px 4px rgba(15, 23, 42, 0.05);
      }
      .sl-focus-row1,
      .sl-focus-row2 {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      }
      .sl-wk-group { display: flex; align-items: center; gap: 6px; min-width: 0; }
      .sl-wk-step {
        display: inline-flex; align-items: center; gap: 0; height: 34px;
        border: 1.5px solid #2563eb; border-radius: 9px; background: #ffffff; overflow: hidden; box-sizing: border-box;
      }
      .sl-wk-step.is-other { border-color: #0d9488; }
      .sl-step-btn {
        width: 32px; height: 100%; border: none; background: #eff6ff; color: #1e40af;
        font-size: 17px; font-weight: 700; cursor: pointer; flex-shrink: 0; line-height: 1;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .sl-wk-step.is-other .sl-step-btn { background: #f0fdfa; color: #0f766e; }
      .sl-step-btn:active { background: #dbeafe; }
      .sl-wk-jump {
        flex: 1 1 auto; min-width: 0; height: 100%; padding: 0 10px; border: none; background: #ffffff;
        color: #1e3a8a; font-size: 12.6px; font-weight: 700; cursor: pointer; white-space: nowrap;
        overflow: hidden; text-overflow: ellipsis;
      }
      .sl-wk-jump.is-other { color: #0f766e; background: #f0fdfa; }
      .sl-back-wk-btn {
        height: 34px; padding: 0 10px; border-radius: 9px; border: 1px solid #93c5fd;
        background: #eff6ff; color: #1d4ed8; font-size: 12px; font-weight: 700;
        cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
      }
      .sl-primary-acts { display: flex; align-items: center; gap: 6px; }
      .sl-primary-acts > button {
        height: 34px; padding: 0 12px; border-radius: 9px; font-size: 12px; font-weight: 700;
        display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;
        cursor: pointer; box-sizing: border-box;
      }
      .sl-btn-sync { background: #eff6ff; border: 1.5px solid #3b82f6; color: #1d4ed8; }
      .sl-btn-sync:hover { background: #dbeafe; }
      .sl-btn-journal { background: #f0f9ff; border: 1.5px solid #38bdf8; color: #0369a1; }
      .sl-lock-inline {
        flex-shrink: 0; height: 34px; padding: 0 10px; border-radius: 9px; border: 1px solid #cbd5e1;
        background: #f8fafc; color: #334155; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap;
        display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
      }
      .sl-lock-inline.is-locked { background: #fee2e2; border-color: #f87171; color: #991b1b; }
      .sl-cat-chips { display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; }
      .sl-chip {
        height: 30px; padding: 0 10px; border-radius: 999px; border: 1px solid #cbd5e1;
        background: #f8fafc; color: #334155; font-size: 11.8px; font-weight: 600; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap;
        transition: all 0.14s; box-sizing: border-box;
      }
      .sl-chip strong { font-size: 12.6px; font-weight: 700; }
      .sl-chip.is-blue { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
      .sl-chip.is-teal { background: #f0fdfa; border-color: #99f6e4; color: #0f766e; }
      .sl-chip.is-violet { background: #f5f3ff; border-color: #ddd6fe; color: #5b21b6; }
      .sl-chip.is-rose { background: #fff1f2; border-color: #fecdd3; color: #be123c; }
      .sl-chip.active { box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.25); }
      .sl-chip.is-blue.active { background: #1e40af; border-color: #1e40af; color: #ffffff; }
      .sl-chip.is-teal.active { background: #0f766e; border-color: #0f766e; color: #ffffff; }
      .sl-chip.is-violet.active { background: #6d28d9; border-color: #6d28d9; color: #ffffff; }
      .sl-chip.is-rose.active { background: #be123c; border-color: #be123c; color: #ffffff; }
      .sl-sub-tools { display: flex; align-items: center; gap: 6px; }
      .sl-seg-grp {
        display: inline-flex; padding: 2px; border-radius: 9px; background: #f1f5f9; border: 1px solid #cbd5e1; gap: 2px;
      }
      .sl-seg-btn {
        height: 26px; padding: 0 10px; border-radius: 7px; border: none; background: transparent;
        color: #475569; font-size: 11.6px; font-weight: 700; cursor: pointer; white-space: nowrap;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .sl-seg-btn.active { background: #ffffff; color: #1e40af; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12); }
      .sl-util-grp { display: inline-flex; align-items: center; gap: 5px; }
      .sl-util-btn {
        height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid #cbd5e1;
        background: #ffffff; color: #334155; font-size: 11.6px; font-weight: 700; cursor: pointer;
        white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
      }
      .sl-util-btn.active { background: #1e40af; border-color: #1e40af; color: #ffffff; }
      .sl-search-bar { display: flex; align-items: center; gap: 6px; width: 100%; }
      .sl-search-bar .sl-input { flex: 1 1 auto; min-width: 0; height: 34px; }
      .sl-search-clr {
        width: 34px; height: 34px; border-radius: 8px; border: 1px solid #cbd5e1; background: #f8fafc;
        color: #475569; font-size: 14px; font-weight: 700; cursor: pointer; flex-shrink: 0;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .sl-wk-strip {
        display: flex; align-items: center; justify-content: center; gap: 7px; width: 100%; flex-wrap: nowrap;
      }
      .sl-all-tog, .sl-filt-tog { flex: 0 0 auto; height: 28px; padding: 0 9px; font-size: 11px; }
      .sl-grp-btn { height: 28px; padding: 0 9px; font-size: 11.5px; }
      .sl-actions-compact { display: flex; flex-wrap: nowrap; gap: 5px; }
      .sl-actions-compact > .btn { flex: 1 1 0; min-width: 0; padding: 5px 4px; font-size: 11.5px; }
      .sl-mc-pair { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 5px; font-size: 12.2px; line-height: 1.28; }
      .sl-mc-abs { color: #9f1239; font-weight: 700; }
      .sl-mc-sub { color: #15803d; font-weight: 700; }
      .sl-mc-arr { color: #64748b; font-weight: 700; font-size: 11.5px; }
      .sl-scope-pills { display: flex; flex-wrap: wrap; gap: 6px; align-items: stretch; width: 100%; }
      .sl-pill-btn {
        flex: 1 1 0; min-width: 0; padding: 5px 8px; border-radius: 999px; border: 1px solid #cbd5e1;
        background: #ffffff; color: #334155; font-size: 12px; font-weight: 700; cursor: pointer;
        text-align: center; white-space: nowrap; display: inline-flex; align-items: center; justify-content: center;
        transition: background 0.14s, color 0.14s, border-color 0.14s, transform 0.08s, box-shadow 0.14s;
      }
      .sl-pill-btn:active { transform: scale(0.97); }
      .sl-pill-btn:hover:not(.active) { background: #eff6ff; border-color: #93c5fd; color: #1e3a8a; }
      .sl-pill-btn.active {
        background: linear-gradient(135deg, #2563eb, #1d4ed8); border-color: #1e3a8a; color: #ffffff;
        box-shadow: 0 2px 7px rgba(29, 78, 216, 0.28);
      }
      .sl-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
      .sl-kpi {
        padding: 5px 9px; border-radius: 9px; border: 1px solid #cbd5e1; background: #f8fafc;
        display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 6px;
      }
      .sl-kpi span { font-size: 11px; color: #475569; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .sl-kpi strong { font-size: 15px; font-weight: 700; flex-shrink: 0; }
      .sl-kpi.is-blue { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
      .sl-kpi.is-teal { background: #f0fdfa; border-color: #99f6e4; color: #0f766e; }
      .sl-kpi.is-violet { background: #f5f3ff; border-color: #ddd6fe; color: #5b21b6; }
      .sl-kpi.is-rose { background: #fff1f2; border-color: #fecdd3; color: #be123c; }
      .sl-filter-row { display: grid; grid-template-columns: 1fr 185px; gap: 6px; }
      .sl-actions-bar { display: flex; flex-wrap: wrap; gap: 7px; align-items: stretch; width: 100%; }
      .sl-actions-bar > .btn {
        flex: 1 1 0; min-width: max-content; justify-content: center; text-align: center; white-space: nowrap;
      }
      .sl-input {
        width: 100%; min-height: 32px; padding: 4px 9px; border-radius: 8px;
        border: 1px solid #cbd5e1; background: #ffffff; color: #0f172a; font-family: inherit; font-size: 13px;
      }
      .sl-desk-groups { display: flex; flex-direction: column; gap: 10px; }
      .sl-wk-block { border: 1.5px solid #64748b; border-radius: 10px; overflow: hidden; background: #ffffff; }
      .sl-wk-block-head {
        padding: 5px 10px; background: linear-gradient(135deg, #1e40af, #2563eb); color: #ffffff;
        font-size: 12.2px; font-weight: 700; display: flex; align-items: center; justify-content: space-between;
      }
      .sl-wk-block-head.is-collapsible,
      .sl-mcard-head.is-collapsible { cursor: pointer; user-select: none; }
      .sl-wk-caret { display: inline-block; transition: transform 0.15s ease; margin-right: 3px; }
      .sl-wk-block.is-collapsed .sl-wk-caret,
      .sl-mcard.is-collapsed .sl-wk-caret { transform: rotate(-90deg); }
      .sl-wk-block.is-collapsed .sl-table-wrap,
      .sl-mcard.is-collapsed .sl-mcard-body { display: none !important; }
      .sl-mcard.is-collapsed .sl-mcard-head { border-bottom: none !important; }
      .sl-wk-block-cnt {
        padding: 1px 8px; border-radius: 999px; background: rgba(255,255,255,0.22); font-size: 11px;
      }
      .sl-table-wrap { overflow-x: auto; border: none; border-radius: 0; }
      .sl-table { width: 100%; border-collapse: collapse; font-size: 12px; }
      .sl-table th {
        background: #dbeafe; color: #1e3a8a; border: 1px solid #94a3b8;
        padding: 6px 6px; text-align: center; font-weight: 700; white-space: nowrap; font-size: 11.5px; line-height: 1.15;
      }
      .sl-table td { padding: 5px 6px; border: 1px solid #94a3b8; vertical-align: middle; line-height: 1.25; }
      .sl-table tr.is-day-start td { border-top: 1.5px solid #64748b; }
      .sl-table td.sl-c-day { background: #f1f5f9; text-align: center; font-weight: 700; color: #1e3a8a; white-space: nowrap; }
      .sl-table td.sl-c-day span { display: block; font-size: 10.5px; font-weight: 600; color: #475569; }
      .sl-table td.sl-c-sess { background: #f8fbff; text-align: center; font-weight: 700; color: #334155; white-space: nowrap; }
      .sl-table td.sl-c-center { text-align: center; white-space: nowrap; }
      .sl-table td.sl-c-abs { color: #9f1239; font-weight: 700; }
      .sl-table td.sl-c-sub { color: #15803d; font-weight: 700; }
      .sl-t-subj { display: block; font-size: 10.5px; font-weight: 600; opacity: 0.88; line-height: 1.15; }
      .sl-pill {
        display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 11px; font-weight: 700;
        border: 1px solid #cbd5e1; background: #f8fafc; color: #334155;
      }
      .sl-pill.is-paid { background: #f0fdfa; border-color: #99f6e4; color: #0f766e; }
      .sl-pill.is-swap { background: #f5f3ff; border-color: #ddd6fe; color: #5b21b6; }
      .sl-pill.is-abs { background: #fff1f2; border-color: #fecdd3; color: #be123c; }
      .sl-pill.is-ok { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
      .sl-pill.is-tkb { background: #e0f2fe; border-color: #7dd3fc; color: #0369a1; }
      .sl-pill.is-lv-ok { background: #ecfdf5; border-color: #a7f3d0; color: #047857; }
      .sl-pill.is-lv-muted { background: #f1f5f9; border: 1px solid #cbd5e1; color: #475569; padding: 2px 6px; font-size: 10.6px; font-weight: 600; }
      .sl-pill.is-warn-pers { background: #fff1f2; border-color: #fda4af; color: #be123c; }
      .sl-act-btn.is-applied { background: #e0f2fe; border-color: #7dd3fc; color: #0369a1; }
      .sl-uncov-box { border: 1px solid #bfdbfe; border-radius: 11px; background: #f8fbff; overflow: hidden; }
      .sl-uncov-head { padding: 8px 11px; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12.5px; color: #1e3a8a; flex-wrap: wrap; }
      .sl-uncov-head .sl-pill-btn { flex: 0 0 auto; width: auto; padding: 5px 12px; }
      .sl-uncov-list { border-top: 1px solid #dbeafe; padding: 7px 10px; display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow-y: auto; }
      .sl-uncov-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 8px; background: #ffffff; border: 1px solid #e2e8f0; font-size: 12.2px; }
      .sl-note-sm { font-size: 11.5px; color: #334155; margin-top: 2px; }
      .sl-by-sm { font-size: 11px; color: #64748b; }
      .sl-act-btn {
        padding: 3px 7px; min-height: 26px; border-radius: 7px; border: 1px solid #cbd5e1; background: #ffffff;
        color: #1e293b; font-size: 11.5px; font-weight: 700; cursor: pointer; margin-right: 3px;
        display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
      }
      .sl-act-btn.is-del { border-color: #fecdd3; color: #be123c; background: #fff1f2; }
      .sl-cards-wrap { display: none; flex-direction: column; gap: 9px; }
      .sl-mcard { border: 1.5px solid #94a3b8; border-radius: 11px; overflow: hidden; background: #ffffff; box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08); }
      .sl-mcard-head {
        padding: 5px 9px; font-size: 11.6px; font-weight: 700; display: flex; justify-content: space-between; align-items: center; gap: 6px;
      }
      .sl-mcard-head.is-paid { background: #ccfbf1; color: #0f766e; border-bottom: 1px solid #5eead4; }
      .sl-mcard-head.is-swap { background: #ede9fe; color: #5b21b6; border-bottom: 1px solid #c4b5fd; }
      .sl-mcard-head.is-abs { background: #ffe4e6; color: #9f1239; border-bottom: 1px solid #fda4af; }
      .sl-mcard-body { padding: 5px 9px 6px; display: flex; flex-direction: column; gap: 3px; font-size: 12.2px; }
      .sl-mc-line { line-height: 1.3; font-weight: 600; }
      .sl-mc-line strong { font-weight: 700; }
      .sl-mc-line.is-abs { color: #9f1239; }
      .sl-mc-line.is-sub { color: #15803d; }
      .sl-mc-subj { font-size: 11px; opacity: 0.86; font-weight: 600; }
      .sl-mcard-foot { display: flex; justify-content: space-between; align-items: center; gap: 5px; margin-top: 2px; padding-top: 4px; border-top: 1px solid #e2e8f0; }
      .sl-box { padding: 10px 12px; border-radius: 11px; border: 1px solid #cbd5e1; font-size: 13px; line-height: 1.45; }
      .sl-box.is-info { background: #eff6ff; border-color: #bfdbfe; color: #1e3a8a; }
      .sl-box.is-warn { background: #f5f3ff; border-color: #ddd6fe; color: #4c1d95; }
      .sl-box.is-err { background: #fff1f2; border-color: #fecdd3; color: #9f1239; }
      .sl-empty { padding: 24px; text-align: center; color: #64748b; border: 1px solid #e2e8f0; border-radius: 10px; background: #f8fafc; }
      .sl-cfg-card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px; background: #ffffff; display: flex; flex-direction: column; gap: 7px; }
      .sl-cfg-card h4 { margin: 0; font-size: 13.5px; color: #1e3a8a; }
      .sl-link-box { padding: 8px 10px; border-radius: 9px; background: #f8fafc; border: 1px solid #cbd5e1; font-size: 12.5px; font-weight: 600; color: #1e40af; word-break: break-all; }
      .sl-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 700; color: #334155; }
      .sl-sum-bar { display: flex; flex-direction: column; gap: 8px; }
      .sl-date-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; width: 100%; }
      .sl-date-pair label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 700; color: #334155; min-width: 0; }
      .sl-date-pair input { min-width: 0; max-width: 100%; width: 100%; box-sizing: border-box; }
      .mp-web-sublog-top-btn {
        flex-shrink: 0; background: rgba(255,255,255,0.2) !important; color: #ffffff !important;
        border: 1.5px solid rgba(255,255,255,0.55) !important; font-weight: 700 !important;
        padding: 5px 10px !important; border-radius: 999px !important; font-size: 12px !important;
        white-space: nowrap; display: inline-flex; align-items: center; gap: 5px;
      }
      .mp-web-sublog-top-btn:hover { background: rgba(255,255,255,0.3) !important; }
      @media (min-width: 769px) {
        .sl-backdrop.is-inline-pane .sl-head {
          padding: 8px 16px;
        }
        .sl-tabs {
          display: flex;
          align-items: center;
          justify-content: flex-start;
          gap: 6px;
          padding: 7px 16px;
        }
        .sl-tab {
          flex: 0 0 auto;
          min-width: 112px;
          padding: 5px 14px;
          font-size: 12.2px;
        }
        .sl-body {
          padding: 10px 14px 16px;
          background: #f1f5f9;
          gap: 10px;
        }
        .sl-pc-top-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px 12px;
          background: #ffffff;
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          padding: 7px 12px;
          box-shadow: 0 1px 4px rgba(15, 23, 42, 0.04);
        }
        .sl-wk-strip {
          width: auto;
          justify-content: flex-start;
          flex-wrap: nowrap;
          gap: 6px;
          flex-shrink: 0;
        }
        .sl-wk-step {
          flex: 0 0 auto;
          min-width: 146px;
        }
        .sl-kpi-grid {
          display: flex;
          flex-wrap: nowrap;
          align-items: center;
          justify-content: center;
          gap: 6px;
          flex: 0 0 auto;
        }
        .sl-kpi {
          flex: 0 0 auto;
          min-width: 0;
          padding: 4px 10px;
          gap: 7px;
          border-radius: 999px;
        }
        .sl-kpi span { font-size: 11px; }
        .sl-kpi strong { font-size: 13.5px; line-height: 1; }
        .sl-actions-compact,
        .sl-actions-bar {
          width: auto;
          justify-content: flex-end !important;
          flex-wrap: nowrap !important;
          gap: 6px !important;
          flex-shrink: 0;
        }
        .sl-actions-compact > .btn,
        .sl-actions-bar > .btn {
          flex: 0 0 auto !important;
          min-width: 0;
          height: 28px;
          padding: 0 12px !important;
          font-size: 11.8px !important;
        }
        .sl-scope-pills {
          justify-content: flex-start;
        }
        .sl-scope-pills.sl-sum-pills {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          width: 100%;
        }
        .sl-pill-btn {
          flex: 0 0 auto;
          min-width: 0;
          padding: 4px 12px;
        }
        .sl-sum-pills .sl-pill-btn {
          width: 100%;
          padding: 6px 12px;
        }
      }
      @media (max-width: 768px) {
        .sl-focus-shell { padding: 7px 8px; gap: 6px; }
        .sl-focus-row1,
        .sl-focus-row2 { flex-direction: column; align-items: stretch; gap: 6px; }
        .sl-wk-group { display: grid; grid-template-columns: 1fr; gap: 6px; width: 100%; }
        .sl-wk-group.has-back { grid-template-columns: minmax(0, 1fr) auto; }
        .sl-wk-step { width: 100%; min-width: 0; height: 34px; }
        .sl-wk-jump { font-size: 12.2px; padding: 0 6px; }
        .sl-back-wk-btn { height: 34px; padding: 0 9px; font-size: 11.5px; }
        .sl-primary-acts { display: grid; gap: 6px; width: 100%; }
        .sl-primary-acts.sl-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .sl-primary-acts.sl-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .sl-primary-acts > button {
          width: 100%; min-width: 0; height: 34px; padding: 0 6px; font-size: 11.8px;
          overflow: hidden; text-overflow: ellipsis;
        }
        .sl-cat-chips { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; width: 100%; }
        .sl-chip {
          width: 100%; min-width: 0; height: 42px; padding: 3px 2px; border-radius: 9px;
          flex-direction: column; gap: 1px;
        }
        .sl-chip span { font-size: 10.2px; line-height: 1.1; }
        .sl-chip strong { font-size: 13.5px; line-height: 1.1; }
        .sl-sub-tools { display: flex; flex-direction: column; gap: 5px; width: 100%; }
        .sl-seg-grp { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; box-sizing: border-box; }
        .sl-seg-btn { width: 100%; height: 30px; padding: 0 6px; font-size: 11.8px; }
        .sl-util-grp { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; width: 100%; }
        .sl-util-btn { width: 100%; height: 32px; padding: 0 6px; font-size: 11.8px; }
        .sl-pc-top-row { display: flex; flex-direction: column; gap: 6px; width: 100%; }
        .sl-wk-strip {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 6px;
          width: 100%;
        }
        .sl-wk-step {
          grid-column: 1 / -1;
          width: 100%;
          min-width: 0;
          height: 34px;
          box-sizing: border-box;
        }
        .sl-step-btn,
        .sl-wk-jump {
          height: 100%;
        }
        .sl-lock-inline,
        .sl-all-tog,
        .sl-filt-tog {
          width: 100% !important;
          min-width: 0 !important;
          height: 34px !important;
          padding: 0 6px !important;
          font-size: 11.8px !important;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
        }
        .sl-backdrop { padding: 6px; }
        .sl-panel { max-height: 94vh; border-radius: 14px; }
        .sl-kpi-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
        .sl-kpi { flex-direction: column; align-items: center; justify-content: center; gap: 1px; padding: 4px 2px; }
        .sl-kpi span { font-size: 10px; }
        .sl-kpi strong { font-size: 14px; line-height: 1.1; }
        .sl-filter-row { grid-template-columns: minmax(0, 1fr) 128px; gap: 5px; }
        .sl-date-pair { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
        .sl-date-pair input { font-size: 13px !important; padding: 4px 6px; }
        .sl-scope-pills { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
        .sl-scope-pills.sl-sum-pills { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
        .sl-scope-pills > .sl-pill-btn { width: 100%; height: 34px; padding: 0 4px; font-size: 11.4px; box-sizing: border-box; }
        .sl-sum-bar { width: 100%; max-width: 100%; box-sizing: border-box; }
        .sl-sum-bar .sl-pill-btn,
        .sl-sum-bar #btnSlExportSum,
        .sl-sum-bar > div > button {
          width: 100% !important;
          min-width: 0 !important;
          max-width: 100% !important;
          height: auto !important;
          min-height: 36px !important;
          padding: 6px 8px !important;
          font-size: 12px !important;
          line-height: 1.25 !important;
          white-space: normal !important;
          text-wrap: balance;
          box-sizing: border-box !important;
        }
        .sl-uncov-head { flex-wrap: wrap; gap: 6px; }
        .sl-uncov-head .sl-pill-btn { flex: 0 0 auto !important; width: auto !important; padding: 5px 12px !important; }
        .sl-actions-bar,
        .sl-actions-bar.sl-actions-compact {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 6px !important;
          width: 100%;
        }
        .sl-actions-bar > button,
        .sl-actions-bar > .btn,
        .sl-actions-bar > .sl-pill-btn {
          width: 100% !important;
          min-width: 0 !important;
          height: 34px !important;
          min-height: 34px !important;
          padding: 0 8px !important;
          margin: 0 !important;
          border-radius: 9px !important;
          font-size: 12px !important;
          line-height: 1.15 !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          box-sizing: border-box !important;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sl-actions-bar:not(.is-three-btns) > button:last-child:nth-child(odd) { grid-column: 1 / -1; }
        .sl-actions-bar.is-three-btns > button:first-child { grid-column: 1 / -1; }
        .sl-mcard-foot .sl-act-btn {
          height: 28px;
          min-width: 46px;
          padding: 0 8px;
          margin-right: 0;
          font-size: 11.5px;
        }
        .sl-table-wrap,
        .sl-desk-groups { display: none; }
        .sl-cards-wrap { display: flex; }
        .sl-input { font-size: 16px; }
        .mp-web-sublog-top-btn { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  let _slPrevHtmlOv = '';
  let _slPrevBodyOv = '';
  let _slEscHandler = null;
  let _slInlineMode = false;
  let _slInlineResizeHandler = null;

  function syncInlineRect() {
    if (!_slInlineMode || !st.modalEl) return;
    const subSec = document.getElementById('substituteSection');
    const subFrame = document.getElementById('substituteFrame');
    if (!subSec || subSec.style.display === 'none' || !subFrame) {
      closeModal();
      return;
    }
    const fr = subFrame.getBoundingClientRect();
    let left = fr.left;
    let top = fr.top;
    let width = fr.width;
    let height = fr.height;
    try {
      const hdr = subFrame.contentDocument && subFrame.contentDocument.querySelector('header');
      if (hdr) {
        const hr = hdr.getBoundingClientRect();
        if (hr.width > 0 && hr.width < fr.width * 0.6) {
          left = fr.left + hr.width;
          width = Math.max(200, fr.width - hr.width);
        } else if (hr.height > 0 && hr.height < fr.height * 0.6) {
          top = fr.top + hr.height;
          height = Math.max(200, fr.height - hr.height);
        }
      }
    } catch (_) {}
    st.modalEl.style.left = `${Math.round(left)}px`;
    st.modalEl.style.top = `${Math.round(top)}px`;
    st.modalEl.style.width = `${Math.round(width)}px`;
    st.modalEl.style.height = `${Math.round(height)}px`;
  }

  function closeModal() {
    const wasInline = _slInlineMode;
    _slInlineMode = false;
    if (_slInlineResizeHandler) {
      window.removeEventListener('resize', _slInlineResizeHandler);
      _slInlineResizeHandler = null;
    }
    if (st.modalEl) { st.modalEl.remove(); st.modalEl = null; }
    if (st.editModalEl) { st.editModalEl.remove(); st.editModalEl = null; }
    if (_slEscHandler) { document.removeEventListener('keydown', _slEscHandler); _slEscHandler = null; }
    if (!wasInline) {
      document.documentElement.style.overflow = _slPrevHtmlOv;
      document.body.style.overflow = _slPrevBodyOv;
    }
  }

  function closeIfInline() {
    if (_slInlineMode) closeModal();
  }

  function openModal(initialTab, opts) {
    ensureStyles();
    const isInline = !!(opts && opts.inline);
    if (initialTab) st.activeTab = initialTab;
    closeModal();
    loadCache();
    if (!st.viewWeekMon) st.viewWeekMon = defaultAdminWeekMon();

    const backdrop = document.createElement('div');
    backdrop.id = 'subLogPortalModal';
    backdrop.className = isInline ? 'sl-backdrop is-inline-pane' : 'sl-backdrop';
    backdrop.innerHTML = `
      <div class="sl-panel" role="dialog" aria-modal="${isInline ? 'false' : 'true'}" aria-label="Dạy thay (GV báo) & Đổi giờ">
        <div class="sl-head">
          <div>
            <strong>Sổ Dạy thay &amp; Đổi giờ</strong>
          </div>
          <div class="sl-head-acts">
            <button type="button" class="sl-icon-btn" id="btnSlRefresh" title="Tải mới từ Google Drive">↻</button>
            <button type="button" class="sl-icon-btn" id="btnSlClose" aria-label="Đóng">✕</button>
          </div>
        </div>
        <div class="sl-tabs">
          <button type="button" class="sl-tab active" data-sl-tab="list">Tuần này</button>
          <button type="button" class="sl-tab" data-sl-tab="summary">Tổng hợp GV</button>
          <button type="button" class="sl-tab" data-sl-tab="settings">Link &amp; TKB</button>
        </div>
        <div class="sl-body" id="slModalBody"></div>
      </div>
    `;
    document.body.appendChild(backdrop);
    st.modalEl = backdrop;
    _slInlineMode = isInline;
    if (isInline) {
      syncInlineRect();
      _slInlineResizeHandler = () => syncInlineRect();
      window.addEventListener('resize', _slInlineResizeHandler);
    } else {
      _slPrevHtmlOv = document.documentElement.style.overflow || '';
      _slPrevBodyOv = document.body.style.overflow || '';
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
    }
    _slEscHandler = (e) => {
      if (e.key === 'Escape') {
        if (st.editModalEl) { st.editModalEl.remove(); st.editModalEl = null; }
        else if (!_slInlineMode) closeModal();
      }
    };
    document.addEventListener('keydown', _slEscHandler);

    if (!isInline) {
      backdrop.addEventListener('touchmove', (e) => {
        if (e.target === backdrop) e.preventDefault();
      }, { passive: false });
    }
    backdrop.querySelector('#btnSlClose')?.addEventListener('click', closeModal);
    backdrop.querySelector('#btnSlRefresh')?.addEventListener('click', () => refreshData({ force: true }));
    backdrop.querySelectorAll('.sl-tab').forEach((b) => {
      b.addEventListener('click', () => { st.activeTab = b.dataset.slTab; renderModalBody(); });
    });

    renderModalBody();
    const ageMs = Date.now() - (st.lastFetchedAt || 0);
    if (!st.loaded || ageMs > 60000) {
      refreshData({ silent: true });
    }
  }

  function injectTopbarButton() {
    ensureStyles();
    const topCenter = document.querySelector('.topbar-center');
    if (!topCenter || document.getElementById('btnWebSubLogTop')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnWebSubLogTop';
    btn.className = 'btn btn-sm btn-soft mp-web-sublog-top-btn';
    btn.title = 'Quản lý Sổ Dạy thay / Đổi giờ do GV kê khai qua Web';
    btn.innerHTML = '<span>🔄 Sổ Dạy thay</span><span id="webSubLogTopBadge" class="mp-web-leave-badge" style="display:none;">0</span>';
    btn.style.display = 'none';
    btn.addEventListener('click', () => openModal('list'));
    topCenter.appendChild(btn);
  }

  function getSummary() {
    const td = todayIso();
    const thisMon = mondayIso(td);
    const thisSat = addDays(thisMon, 5);
    const active = (st.entries || []).filter((e) => e && e.status !== 'cancelled');
    const wk = active.filter((e) => e.date >= thisMon && e.date <= thisSat);
    const todayItems = active.filter((e) => e.date === td);
    const pending = active.filter((e) => e.status !== 'verified' && !e.appliedToTkb);
    return {
      totalCount: active.length,
      thisWeekCount: wk.length,
      todayCount: todayItems.length,
      pendingCount: pending.length,
      paidThisWeek: wk.filter((e) => effCatOf(e) === 'paid_sub').length,
      swapThisWeek: wk.filter((e) => effCatOf(e) === 'swap_subject').length,
      absThisWeek: wk.filter((e) => e.category === 'absent_only').length
    };
  }

  global.SubLogPortal = {
    openModal,
    openInline: (initialTab) => openModal(initialTab || 'list', { inline: true }),
    closeModal,
    closeIfInline,
    syncInlineRect,
    refresh: (opts) => refreshData(opts || { force: true }),
    buildPublicLink,
    getEntries: () => st.entries.slice(),
    getSummary
  };

  function boot() {
    loadCache();
    injectTopbarButton();
    updateBadges();
    setTimeout(() => {
      const cfg = loadCloudCfg();
      if (cfg.url && cfg.token && cfg.token.length >= 6) {
        refreshData({ silent: true });
      }
    }, 3500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
