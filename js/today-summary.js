/**
 * Hôm nay của trường — Dashboard nhanh 1 chạm trên Điện thoại & Web
 * Hiển thị nhanh theo ngày/giờ hiện tại: buổi học, tổng số lớp/GV, số phương án dạy thay đang lưu
 * và các lối tắt 1 chạm sang Trực ban, Dự giờ, Dạy thay, Tra cứu nhanh.
 */
(function (global) {
  'use strict';

  const DAY_NAMES = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  function getActiveSessionLabel() {
    const sel = document.getElementById('selActiveSession');
    if (sel && sel.value) {
      const opt = sel.options[sel.selectedIndex];
      return opt ? opt.textContent.trim() : '';
    }
    return '';
  }

  let _fallbackCounts = { classes: '0', teachers: '0' };
  let _todaySessionInfo = null;
  let _allSavedSessions = [];
  let _todayActiveFallbackSession = null;
  let _autoSelectedOnce = false;

  function parseEffDate(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    const valid = (y, m, d) => {
      if (y < 2020 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return null;
      const dt = new Date(y, m - 1, d);
      if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
      return dt;
    };
    let m = s.match(/(?:từ|ap dung|áp dụng)[^0-9]{0,8}(\d{1,2})[.\-_\/](\d{1,2})[.\-_\/](20\d{2})/i);
    if (m) {
      const ok = valid(Number(m[3]), Number(m[2]), Number(m[1]));
      if (ok) return ok;
    }
    m = s.match(/(?:^|[^0-9])(20\d{2})[.\-_\/](0?[1-9]|1[0-2])[.\-_\/](0?[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
    if (m) {
      const ok = valid(Number(m[1]), Number(m[2]), Number(m[3]));
      if (ok) return ok;
    }
    m = s.match(/(?:^|[^0-9])(0?[1-9]|[12]\d|3[01])[.\-_\/](0?[1-9]|1[0-2])[.\-_\/](20\d{2})(?:[^0-9]|$)/);
    if (m) {
      const ok = valid(Number(m[3]), Number(m[2]), Number(m[1]));
      if (ok) return ok;
    }
    return null;
  }

  function getSessionEffDateObj(s) {
    if (!s) return null;
    return parseEffDate(s.effectiveDate) || parseEffDate(s.name) || parseEffDate(s.sourceFileName);
  }

  function findActiveTodaySession(list) {
    if (!Array.isArray(list) || !list.length) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const activePast = list
      .map((s) => {
        const d = getSessionEffDateObj(s);
        return { s, ts: d ? d.getTime() : null };
      })
      .filter((x) => x.ts !== null && x.ts <= today)
      .sort((a, b) => (b.ts - a.ts) || ((Number(b.s && b.s.updatedAt) || 0) - (Number(a.s && a.s.updatedAt) || 0)));
    return activePast.length ? activePast[0].s : null;
  }

  function isNextWeekAutoWindow(now) {
    const dt = now instanceof Date ? now : new Date();
    const dow = dt.getDay(); // 0=CN, 5=T6, 6=T7
    if (dow === 0 || dow === 6) return true;
    if (dow === 5) {
      const curMins = dt.getHours() * 60 + dt.getMinutes();
      return curMins >= (17 * 60 + 35);
    }
    return false;
  }

  function findNextWeekSession(list, now) {
    if (!Array.isArray(list) || !list.length) return null;
    const dt = now instanceof Date ? now : new Date();
    const todayStart = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const dow = todayStart.getDay();
    const daysFromMon = dow === 0 ? 6 : (dow - 1);
    const nextMon = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - daysFromMon + 7);
    const nextSat = new Date(nextMon.getFullYear(), nextMon.getMonth(), nextMon.getDate() + 5);
    const minTs = nextMon.getTime();
    const maxTs = nextSat.getTime();

    const matches = list
      .map((s) => {
        const d = getSessionEffDateObj(s);
        return { s, ts: d ? d.getTime() : null };
      })
      .filter((x) => x.ts !== null && x.ts >= minTs && x.ts <= maxTs)
      .sort((a, b) => (a.ts - b.ts) || ((Number(b.s && b.s.updatedAt) || 0) - (Number(a.s && a.s.updatedAt) || 0)));
    return matches.length ? matches[0].s : null;
  }

  function pickSessionForToday(list) {
    if (!Array.isArray(list) || !list.length) return null;
    const now = new Date();
    // Từ 17:35 Thứ Sáu trở đi (T6 tối, Thứ Bảy, Chủ Nhật): ưu tiên mở mặc định TKB tuần kế tiếp nếu đã có
    if (isNextWeekAutoWindow(now)) {
      const nextWk = findNextWeekSession(list, now);
      if (nextWk) return nextWk;
    }

    const activeToday = findActiveTodaySession(list);
    if (activeToday) return activeToday;

    const future = list
      .map((s) => {
        const d = getSessionEffDateObj(s);
        return { s, ts: d ? d.getTime() : null };
      })
      .filter((x) => x.ts !== null)
      .sort((a, b) => a.ts - b.ts);
    if (future.length) return future[0].s;

    return list[0];
  }

  async function refreshFallbackCounts() {
    try {
      if (global.SessionStore && typeof global.SessionStore.listSessions === 'function') {
        const list = await global.SessionStore.listSessions();
        if (Array.isArray(list) && list.length > 0) {
          _allSavedSessions = list;
          _todayActiveFallbackSession = findActiveTodaySession(list);
          const sel = document.getElementById('selActiveSession');
          const curSelected = (sel && sel.value) ? list.find((x) => x && x.id === sel.value) : null;
          const pick = pickSessionForToday(list);
          const activeInfo = curSelected || pick;
          if (activeInfo) {
            _todaySessionInfo = activeInfo;
            _fallbackCounts = {
              classes: String(activeInfo.classCount || 0),
              teachers: String(activeInfo.teacherCount || 0)
            };
          }
          if (pick && !_autoSelectedOnce && sel && !sel.value) {
            const hasOpt = Array.from(sel.options).some((o) => o.value === pick.id);
            if (hasOpt) {
              _autoSelectedOnce = true;
              sel.value = pick.id;
              sel.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }
        }
      }
    } catch (_) {}
  }

  function countEntities() {
    const cls = (document.getElementById('countClasses')?.textContent || '0').trim();
    const tea = (document.getElementById('countTeachers')?.textContent || '0').trim();
    if (cls === '0' && tea === '0' && (_fallbackCounts.classes !== '0' || _fallbackCounts.teachers !== '0')) {
      return _fallbackCounts;
    }
    return { classes: cls, teachers: tea };
  }

  const PERIOD_TIMES_STORAGE_KEY = 'fet_period_start_times_v1';
  const DEFAULT_PERIOD_TIMES = {
    morning: ['07:15', '08:00', '08:55', '09:50', '10:45'],
    afternoon: ['13:30', '14:15', '15:05', '16:00', '16:50'],
    lunchStart: '11:30',
    lunchEnd: '13:30',
    eveningStart: '17:35',
    eveningEnd: '07:15'
  };
  const SUB_DAY_KEY_BY_DOW = { 1: 'HAI', 2: 'BA', 3: 'TƯ', 4: 'NĂM', 5: 'SÁU', 6: 'BẢY' };
  let _subExpanded = false;

  function loadPeriodTimesCfg() {
    try {
      const raw = localStorage.getItem(PERIOD_TIMES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.morning) && Array.isArray(parsed.afternoon)) {
          return {
            morning: DEFAULT_PERIOD_TIMES.morning.map((d, i) => parsed.morning[i] || d),
            afternoon: DEFAULT_PERIOD_TIMES.afternoon.map((d, i) => parsed.afternoon[i] || d),
            lunchStart: parsed.lunchStart || DEFAULT_PERIOD_TIMES.lunchStart,
            lunchEnd: parsed.lunchEnd || DEFAULT_PERIOD_TIMES.lunchEnd,
            eveningStart: parsed.eveningStart || DEFAULT_PERIOD_TIMES.eveningStart,
            eveningEnd: parsed.eveningEnd || DEFAULT_PERIOD_TIMES.eveningEnd
          };
        }
      }
    } catch (_) {}
    return {
      morning: DEFAULT_PERIOD_TIMES.morning.slice(),
      afternoon: DEFAULT_PERIOD_TIMES.afternoon.slice(),
      lunchStart: DEFAULT_PERIOD_TIMES.lunchStart,
      lunchEnd: DEFAULT_PERIOD_TIMES.lunchEnd,
      eveningStart: DEFAULT_PERIOD_TIMES.eveningStart,
      eveningEnd: DEFAULT_PERIOD_TIMES.eveningEnd
    };
  }

  function parseHmToMins(str, fallback) {
    const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    return m ? (Number(m[1]) * 60 + Number(m[2])) : fallback;
  }

  function minsToHmStr(totalMins) {
    const m = ((Math.round(totalMins) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function formatDurationVi(mins) {
    const m = Math.max(1, Math.round(mins));
    if (m < 60) return `${m} phút`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h}g ${r}p` : `${h} giờ`;
  }

  function loadActiveSubPlanAndAbsences() {
    let plan = [];
    let absences = [];
    let sourceLabel = '';
    const extractWkNum = (txt) => {
      const s = String(txt || '').trim();
      if (!s) return 0;
      const m1 = s.match(/^wk_(\d+)$/i);
      if (m1) return Number(m1[1]) || 0;
      const m2 = s.match(/(?:tuần|tuan|lan|lần)\s*(\d+)/i);
      return m2 ? (Number(m2[1]) || 0) : 0;
    };
    const parseToMondayIso = (txt) => {
      const s = String(txt || '').trim();
      if (!s) return '';
      let iso = '';
      const mIso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
      if (mIso) iso = `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
      else {
        const mVn = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (mVn) iso = `${mVn[3]}-${String(mVn[2]).padStart(2, '0')}-${String(mVn[1]).padStart(2, '0')}`;
      }
      if (!iso) return '';
      const d = new Date(`${iso}T00:00:00`);
      if (Number.isNaN(d.getTime())) return '';
      const diff = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - diff);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    try {
      const rawStore = localStorage.getItem('tkb_tool_schedules_v2');
      if (rawStore) {
        const subStore = JSON.parse(rawStore);
        const activeItem = subStore && subStore.activeId && subStore.items ? subStore.items[subStore.activeId] : null;
        const appSt = (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.getState === 'function' ? global.__TKB_APP_BRIDGE__.getState() : null)
          || (typeof global.getAppBridgeState === 'function' ? global.getAppBridgeState() : null)
          || global.__APP_STATE__ || null;
        const actSessObj = (appSt && Array.isArray(appSt.savedSessions) && appSt.activeSessionId)
          ? appSt.savedSessions.find((s) => s && s.id === appSt.activeSessionId)
          : null;
        const activeSessName = (actSessObj && (actSessObj.name || actSessObj.sourceFileName))
          || (appSt && appSt.loadedFileName)
          || '';
        const targetWkIso = parseToMondayIso((actSessObj && actSessObj.effectiveDate) || (appSt && appSt.settings && appSt.settings.effectiveDate) || activeSessName || '');
        const targetWkNum = extractWkNum(activeSessName) || (!targetWkIso ? extractWkNum((activeItem && activeItem.name) || '') : 0);
        const seenSyncIds = new Set();
        const seenSwapSigs = new Set();
        const collectVer = (v) => {
          if (!v) return;
          const vWkNum = Number(v.weekNum) || extractWkNum(v.id || '') || extractWkNum(v.name || v.label || '');
          const vWkIso = parseToMondayIso(v.weekStart || v.startDate || v.date || v.name || v.label || '');
          if (Array.isArray(v.plan)) {
            v.plan.forEach((p) => {
              if (!p) return;
              const m = p.meta || {};
              const actType = p.action && p.action.type ? String(p.action.type) : '';
              const pWkNum = Number(m.weekNum) || vWkNum;
              const pWkIso = parseToMondayIso(m.weekStart || m.date || '') || vWkIso;
              if (targetWkIso && pWkIso && pWkIso !== targetWkIso) return;
              if (targetWkNum > 0 && pWkNum > 0 && pWkNum !== targetWkNum) return;
              if ((actType === 'swapSession' || actType === 'swapPeriod') && (targetWkIso || targetWkNum > 0) && !pWkIso && !pWkNum) return;
              const sid = String(m.syncId || m.sourceId || '').trim();
              if (sid) {
                if (seenSyncIds.has(sid)) return;
                seenSyncIds.add(sid);
              }
              if (actType === 'swapSession' && p.action && p.action.a && p.action.b) {
                const sigA = `${p.action.a.day}|${p.action.a.session}`;
                const sigB = `${p.action.b.day}|${p.action.b.session}`;
                const swSig = sigA < sigB ? `${sigA}<>${sigB}` : `${sigB}<>${sigA}`;
                if (seenSwapSigs.has(swSig)) return;
                seenSwapSigs.add(swSig);
              }
              plan.push(p);
            });
          }
          if (Array.isArray(v.absences)) {
            const isoOk = !targetWkIso || !vWkIso || vWkIso === targetWkIso;
            const numOk = !(targetWkNum > 0 && vWkNum > 0) || vWkNum === targetWkNum;
            if (isoOk && numOk) absences.push(...v.absences);
          }
        };
        const isModeOriginal = Boolean(activeItem && activeItem.lastVersionMode === 'original');
        if (activeItem) {
          if (Array.isArray(activeItem.versions) && activeItem.versions.length) {
            const mode = activeItem.lastVersionMode || '';
            if (mode !== 'original') {
              const hitV = mode && mode !== 'combined'
                ? activeItem.versions.find((v) => v && v.id === mode)
                : null;
              if (hitV) {
                const hitWkNum = Number(hitV.weekNum) || extractWkNum(hitV.id || '') || extractWkNum(hitV.name || hitV.label || '');
                const hitWkIso = parseToMondayIso(hitV.weekStart || hitV.startDate || hitV.date || hitV.name || hitV.label || '');
                const hitOk = (!targetWkNum || !hitWkNum || hitWkNum === targetWkNum)
                  && (!targetWkIso || !hitWkIso || hitWkIso === targetWkIso);
                if (hitOk) {
                  collectVer(hitV);
                  sourceLabel = hitV.name || '';
                } else {
                  activeItem.versions.forEach(collectVer);
                  sourceLabel = 'Tổng hợp';
                }
              } else {
                activeItem.versions.forEach(collectVer);
                sourceLabel = 'Tổng hợp';
              }
            }
          } else {
            collectVer({ name: activeItem.name, plan: activeItem.plan, absences: activeItem.absences });
          }
          if (!isModeOriginal && subStore && subStore.items && typeof subStore.items === 'object') {
            Object.keys(subStore.items).forEach((k) => {
              if (subStore.activeId && k === subStore.activeId) return;
              const it = subStore.items[k];
              if (!it) return;
              if (Array.isArray(it.versions) && it.versions.length) {
                it.versions.forEach(collectVer);
              } else if (Array.isArray(it.plan)) {
                collectVer({ name: it.name, plan: it.plan, absences: it.absences });
              }
            });
          }
          if (!plan.length && !absences.length) {
            const rawDrafts = localStorage.getItem('tkb_tool_drafts_v1');
            if (rawDrafts) {
              const drafts = JSON.parse(rawDrafts) || {};
              const saved = drafts[subStore.activeId];
              if (Array.isArray(saved)) plan = saved;
              else if (saved && typeof saved === 'object') {
                if (Array.isArray(saved.plan)) plan = saved.plan;
                if (Array.isArray(saved.absences)) absences = saved.absences;
              }
            }
          }
        }
      }
    } catch (_) {}
    return { plan, absences, sourceLabel };
  }

  function countSubstitutePlans() {
    const res = loadActiveSubPlanAndAbsences();
    if (res.plan.length) return res.plan.length;
    try {
      const raw = localStorage.getItem('tkb_tool_drafts_v1');
      if (!raw) return 0;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return 0;
      let total = 0;
      Object.values(obj).forEach((val) => {
        if (Array.isArray(val)) total += val.length;
        else if (val && Array.isArray(val.plan)) total += val.plan.length;
      });
      return total;
    } catch (_) {
      return 0;
    }
  }

  function getTodaySubstitutesData() {
    const dow = new Date().getDay();
    const todayKey = SUB_DAY_KEY_BY_DOW[dow] || '';
    const { plan, absences, sourceLabel } = loadActiveSubPlanAndAbsences();
    if (!todayKey) {
      return { todayKey: '', items: [], absences: [], totalAllWeek: plan.length, sourceLabel };
    }

    const matchDay = (d) => String(d || '').trim().toUpperCase() === todayKey;
    const todayItems = [];
    plan.forEach((p) => {
      if (!p) return;
      const act = p.action || null;
      let isToday = false;
      if (act) {
        if (act.day && matchDay(act.day)) isToday = true;
        else if (act.a && act.a.day && matchDay(act.a.day)) isToday = true;
        else if (act.b && act.b.day && matchDay(act.b.day)) isToday = true;
      }
      if (!isToday && p.text) {
        const dayWord = DAY_NAMES[dow];
        if (dayWord && stripVi(p.text).includes(stripVi(dayWord))) isToday = true;
      }
      if (!isToday) return;

      let summary = String(p.text || '').replace(/^\s*[•\-]\s*/, '').trim();
      if (!summary && act) {
        if (act.type === 'sub') {
          summary = `Dạy thay ${act.className || ''} (${act.session || ''} Tiết ${act.period || ''}): ${act.toTeacher || ''} thay ${act.fromTeacher || ''}`;
        } else if (act.type === 'add') {
          summary = `Dạy bù ${act.className || ''} (${act.session || ''} Tiết ${act.period || ''}): ${act.toTeacher || ''}`;
        } else {
          summary = `${act.className || 'Toàn trường'} — ${act.type}`;
        }
      }
      const sessOrder = act && act.session === 'Chiều' ? 1 : 0;
      const periodOrder = act && act.period ? Number(act.period) : (act && act.a && act.a.period ? Number(act.a.period) : 0);
      todayItems.push({
        summary,
        sessOrder,
        periodOrder,
        type: (act && act.type) || 'other',
        toTeacher: (act && act.toTeacher) || '',
        fromTeacher: (act && act.fromTeacher) || '',
        className: (act && act.className) || '',
        subject: (act && act.subject) || '',
        session: (act && act.session) || '',
        period: (act && act.period) || ''
      });
    });
    todayItems.sort((a, b) => (a.sessOrder - b.sessOrder) || (a.periodOrder - b.periodOrder));

    const todayAbsences = absences.filter((ab) => ab && matchDay(ab.day));
    return { todayKey, items: todayItems, absences: todayAbsences, totalAllWeek: plan.length, sourceLabel };
  }

  // ==================== BẢNG KIỂM CHỐT TKB CUỐI TUẦN (4 BƯỚC 1 CHẠM) ====================
  const WEEKEND_CHECK_STORAGE_KEY = 'tkb_weekend_checklist_v1';
  let _wkChecklistManualToggle = null; // null = auto (mở T6 >=13h..CN, thu gọn T2..T6 sáng)

  function getCurrentWeekKey(now) {
    const dt = now instanceof Date ? now : new Date();
    const d = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const dow = d.getDay();
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (dow === 0 ? 6 : dow - 1));
    return `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
  }

  function isWeekendFinalizeWindow(now) {
    const dt = now instanceof Date ? now : new Date();
    const dow = dt.getDay(); // 0=CN, 5=T6, 6=T7
    if (dow === 0 || dow === 6) return true;
    if (dow === 5) return dt.getHours() >= 13;
    return false;
  }

  function loadWeekendChecklistManual() {
    try {
      const all = JSON.parse(localStorage.getItem(WEEKEND_CHECK_STORAGE_KEY) || '{}') || {};
      const wk = getCurrentWeekKey();
      return (all[wk] && typeof all[wk] === 'object') ? all[wk] : {};
    } catch (_) {
      return {};
    }
  }

  function toggleWeekendChecklistManual(stepKey) {
    try {
      const all = JSON.parse(localStorage.getItem(WEEKEND_CHECK_STORAGE_KEY) || '{}') || {};
      const wk = getCurrentWeekKey();
      if (!all[wk] || typeof all[wk] !== 'object') all[wk] = {};
      all[wk][stepKey] = !all[wk][stepKey];
      localStorage.setItem(WEEKEND_CHECK_STORAGE_KEY, JSON.stringify(all));
    } catch (_) {}
  }

  function collectPersonalUpcomingExams(pinnedList) {
    const ctx = getActiveTimetableContext();
    if (!Array.isArray(pinnedList) || !pinnedList.length) return [];
    const teacherPins = pinnedList
      .map((k) => parsePinKey(k))
      .filter((p) => p && p.kind !== 'class' && p.code)
      .map((p) => (ctx ? resolveTeacherEntry(ctx, p.code) : { code: p.code, displayName: p.code, fullName: p.code }));
    if (!teacherPins.length) return [];

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const maxTs = todayStart + 14 * 86400000;
    const seen = new Set();
    const out = [];

    const sessRank = (s) => {
      const n = stripVi(s || '');
      if (n.includes('sang')) return 0;
      if (n.includes('chieu')) return 1;
      if (n.includes('toi')) return 2;
      return 3;
    };
    const timeRank = (t) => {
      const m = String(t || '').match(/(\d{1,2}):(\d{2})/);
      return m ? (Number(m[1]) * 60 + Number(m[2])) : 9999;
    };

    [PROC_KEY_TKB, PROC_KEY_INDEP].forEach((k) => {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) return;
        const st = JSON.parse(raw);
        if (!st || !Array.isArray(st.slots)) return;
        const asgs = st.assignments || {};
        const renames = st.roomRenames || {};
        const cfg = (st.settings && typeof st.settings === 'object')
          ? st.settings
          : ((st.config && typeof st.config === 'object') ? st.config : st);
        const councilDefs = [
          { raw: cfg.boardLeader, title: cfg.roleTitle1 || 'Chủ tịch HĐ' },
          { raw: cfg.boardViceLeader, title: cfg.roleTitle2 || 'Phó Chủ tịch HĐ' },
          { raw: cfg.boardSecretary, title: cfg.roleTitle3 || 'Thư ký HĐ' },
          { raw: cfg.boardInspector, title: cfg.roleTitle4 || 'Thanh tra / Giám sát' },
          { raw: cfg.boardSupport, title: cfg.roleTitle5 || 'Phục vụ / Y tế' }
        ];
        const councilMatchesByPin = new Map();
        teacherPins.forEach((info) => {
          const pinKeyId = stripVi(info.displayName || info.code);
          for (let ci = 0; ci < councilDefs.length; ci++) {
            const cRaw = String(councilDefs[ci].raw || '').trim();
            if (!cRaw) continue;
            const parts = cRaw.split(/[,;\n]+/).map((s) => s.replace(/\([^)]*\)/g, '').trim()).filter(Boolean);
            if (parts.some((nm) => namesMatchTeacher(nm, info))) {
              const shortTitle = String(councilDefs[ci].title || 'Hội đồng')
                .replace(/\s*\([^)]*\)/g, '')
                .replace(/Hội đồng/gi, 'HĐ')
                .trim();
              councilMatchesByPin.set(pinKeyId, shortTitle || 'Hội đồng');
              break;
            }
          }
        });

        st.slots.forEach((slot) => {
          const d = parseExamDateYmd(slot && slot.date);
          if (!d) return;
          const dTs = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
          if (dTs < todayStart || dTs > maxTs) return;
          if (isExamSlotFinished(slot, now)) return;
          const asg = asgs[slot.id] || null;
          const dateVi = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
          const dowName = DAY_NAMES[d.getDay()] || '';
          const matchedInThisSlot = new Set();

          const pushMatch = (tInfo, roomLabel, roleLabel, shiftLabel, timeLabel) => {
            const tNorm = stripVi(tInfo.displayName || tInfo.code);
            matchedInThisSlot.add(tNorm);
            const dedup = `${dTs}|${slot.session || ''}|${shiftLabel}|${roomLabel}|${tNorm}`;
            if (seen.has(dedup)) return;
            seen.add(dedup);
            const fallbackTime = (slot.workStart && slot.workEnd)
              ? `${slot.workStart}–${slot.workEnd}`
              : (slot.startTime && slot.endTime ? `${slot.startTime}–${slot.endTime}` : (slot.workStart || slot.startTime || ''));
            out.push({
              dTs,
              sRank: sessRank(slot.session),
              tRank: timeRank(timeLabel || slot.workStart || slot.startTime),
              teacherName: tInfo.displayName || tInfo.code,
              dateVi,
              dowName,
              session: slot.session || '',
              subject: shiftLabel || slot.subject || slot.name || 'Buổi thi',
              timeLabel: timeLabel || fallbackTime,
              roomLabel,
              roleLabel
            });
          };

          const scanBlock = (roomsObj, hallArr, shiftLabel, timeLabel) => {
            if (roomsObj && typeof roomsObj === 'object') {
              Object.keys(roomsObj).forEach((rk) => {
                const arr = roomsObj[rk];
                const list = Array.isArray(arr) ? arr : (arr && Array.isArray(arr.teachers) ? arr.teachers : []);
                list.forEach((t, idx) => {
                  const tStr = typeof t === 'string' ? t : (t && (t.name || t.teacher));
                  teacherPins.forEach((info) => {
                    if (namesMatchTeacher(tStr, info)) {
                      pushMatch(info, renames[rk] || rk, `GT${idx + 1}`, shiftLabel, timeLabel);
                    }
                  });
                });
              });
            }
            if (Array.isArray(hallArr)) {
              hallArr.forEach((t) => {
                const tStr = typeof t === 'string' ? t : (t && (t.name || t.teacher));
                teacherPins.forEach((info) => {
                  if (namesMatchTeacher(tStr, info)) {
                    pushMatch(info, 'Hành lang', 'Giám sát', shiftLabel, timeLabel);
                  }
                });
              });
            }
          };

          if (asg) {
            const asgSubs = Array.isArray(asg.subExams) ? asg.subExams : [];
            const defSubs = Array.isArray(slot.subExams) ? slot.subExams : [];
            if (asgSubs.some((se) => se && ((se.rooms && Object.keys(se.rooms).length > 0) || (Array.isArray(se.hall) && se.hall.length > 0)))) {
              asgSubs.forEach((se, idx) => {
                const def = defSubs[idx] || se || {};
                const lbl = `Ca ${idx + 1}: ${def.subject || ('Môn ' + (idx + 1))}`;
                const tLbl = (def.startTime && def.collectTime) ? `${def.startTime}–${def.collectTime}` : (def.startTime || '');
                scanBlock(se && se.rooms, se && se.hall, lbl, tLbl);
              });
            } else {
              scanBlock(asg.rooms, asg.hall, '', '');
            }
          }

          // Nếu GV là thành viên Hội đồng thi (Chủ tịch, Phó CT, Thư ký, Thanh tra, Phục vụ) -> hiển thị lịch làm việc buổi thi
          if (councilMatchesByPin.size > 0) {
            teacherPins.forEach((info) => {
              const tNorm = stripVi(info.displayName || info.code);
              const cRole = councilMatchesByPin.get(tNorm);
              if (!cRole || matchedInThisSlot.has(tNorm)) return;
              pushMatch(info, 'Hội đồng', cRole, '', '');
            });
          }
        });
      } catch (_) {}
    });

    out.sort((a, b) => (a.dTs - b.dTs) || (a.sRank - b.sRank) || (a.tRank - b.tRank));
    return out;
  }

  function buildInlineTeacherExamsHtml(teacherCode, filterDateObj, titleLabel) {
    if (!teacherCode) return { count: 0, html: '' };
    let exams = collectPersonalUpcomingExams([teacherCode]);
    if (filterDateObj instanceof Date && !isNaN(filterDateObj.getTime())) {
      const targetTs = new Date(filterDateObj.getFullYear(), filterDateObj.getMonth(), filterDateObj.getDate()).getTime();
      exams = exams.filter((ex) => ex.dTs === targetTs);
    }
    if (!exams.length) return { count: 0, html: '' };
    const headTxt = (titleLabel || `Lịch coi thi (${exams.length} buổi)`).replace(/^📝\s*/, '');
    const svgExamHead = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/></svg>';
    const html = `
      <div class="thc-my-exams-box">
        <div class="thc-my-exams-head">
          <span>${svgExamHead}<span>${escapeHtml(headTxt)}</span></span>
          <button type="button" class="thc-my-exams-link" data-thc-open-pexam="1">Phân phòng ›</button>
        </div>
        <div class="thc-my-exams-list">
          ${exams.slice(0, 6).map((ex) => {
            const compactExamSubj = (raw) => {
              const s = String(raw || '').trim();
              if (!s.includes('/')) return s;
              const parts = s.split(/\s*\/\s*/).filter(Boolean);
              if (parts.length < 2) return s;
              const firstM = parts[0].match(/(\s*\([^()]+\))$/);
              if (!firstM) return s;
              const suffix = firstM[1];
              if (parts.every((p) => p.endsWith(suffix) && p.length > suffix.length)) {
                return parts.map((p) => p.slice(0, -suffix.length).trim()).join(' / ') + suffix;
              }
              return s;
            };
            const subjDisp = compactExamSubj(ex.subject);
            const isCouncil = ex.roomLabel === 'Hội đồng';
            const remindMsg = [
              isCouncil ? '🏛️ NHẮC LỊCH LÀM VIỆC HỘI ĐỒNG THI — TRƯỜNG THPT SÁNG SƠN' : '🏫 NHẮC LỊCH COI THI — TRƯỜNG THPT SÁNG SƠN',
              `• ${isCouncil ? 'Thành viên' : 'Giám thị'}: Thầy/Cô ${ex.teacherName}`,
              `• Ngày: ${ex.dowName}, ${ex.dateVi}${ex.session ? ` (${ex.session})` : ''}`,
              `• Buổi / Môn: ${subjDisp}`,
              ex.timeLabel ? `• Giờ làm việc: ${ex.timeLabel}` : '',
              ex.roomLabel === 'Hành lang'
                ? '• Nhiệm vụ: Giám sát hành lang'
                : (isCouncil ? `• Nhiệm vụ: ${ex.roleLabel} (Hội đồng thi)` : `• Phòng thi: ${ex.roomLabel} (${ex.roleLabel})`),
              'Có mặt trước giờ thi 15 phút.'
            ].filter(Boolean).join('\n');
            const roleTxt = ex.roomLabel === 'Hành lang'
              ? '🚶 Hành lang'
              : (isCouncil ? `🏛️ Hội đồng • ${ex.roleLabel}` : `🏫 ${ex.roomLabel} • ${ex.roleLabel}`);
            const datePart = filterDateObj ? (ex.session || '') : `${ex.dowName}, ${ex.dateVi.slice(0, 5)}${ex.session ? ` • ${ex.session}` : ''}`;
            const topLine = [datePart, ex.timeLabel ? `(${ex.timeLabel})` : ''].filter(Boolean).join(' ');
            return `
              <div class="thc-pexam-item" data-thc-open-pexam="1">
                <div class="thc-pexam-main">
                  <div class="thc-pexam-top">${escapeHtml(topLine || subjDisp)}</div>
                  <div class="thc-pexam-meta"><span class="thc-pexam-role">${escapeHtml(roleTxt)}</span></div>
                  <div class="thc-pexam-subj">${escapeHtml(subjDisp)}</div>
                </div>
                <button type="button" class="thc-remind-pill" data-thc-pexam-remind="${escapeHtml(remindMsg)}" title="Gửi / chép nhắc lịch coi thi" aria-label="Gửi nhắc lịch coi thi"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg></button>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
    return { count: exams.length, html };
  }

  function buildPersonalExamsCardHtml() {
    return '';
  }

  function buildWeekendChecklistHtml() {
    const now = new Date();
    const manual = loadWeekendChecklistManual();
    const isAutoOpen = isWeekendFinalizeWindow(now);
    const isExpanded = _wkChecklistManualToggle !== null ? _wkChecklistManualToggle : isAutoOpen;

    // Step 1: Báo nghỉ tuần tới
    const lvSum = (global.LeavePlanner && typeof global.LeavePlanner.getSummary === 'function')
      ? global.LeavePlanner.getSummary()
      : null;
    const lvPending = lvSum ? (lvSum.pendingCount || 0) : 0;
    const lvNext = lvSum ? (lvSum.nextWeekTeachers || 0) : 0;
    const s1Done = manual.s1 !== undefined ? !!manual.s1 : (lvPending === 0);
    const s1Desc = lvPending > 0
      ? `${lvPending} đơn chờ xử lý (${lvNext} GV tuần tới)`
      : (lvNext > 0 ? `Đã rà soát ${lvNext} GV báo nghỉ tuần tới` : 'Không có đơn chờ xử lý');

    // Step 2: Sức khỏe TKB
    const scoreEl = document.querySelector('.audit-health-score');
    const scoreTxt = scoreEl ? (scoreEl.textContent || '').trim() : '';
    const scoreNum = scoreTxt ? parseInt(scoreTxt, 10) : NaN;
    const s2Done = manual.s2 !== undefined ? !!manual.s2 : (!isNaN(scoreNum) && scoreNum >= 85);
    const s2Desc = !isNaN(scoreNum)
      ? `Điểm hiện tại: ${scoreNum}/100${scoreNum >= 85 ? ' (Sẵn sàng)' : ' (Nên kiểm tra thêm)'}`
      : 'Mở Kiểm tra TKB để chấm điểm';

    // Step 3: Đồng bộ Cloud
    let cloudDirty = false;
    let lastSyncText = '';
    try {
      const dot = document.getElementById('cloudSyncDot');
      if (dot && (dot.classList.contains('is-dirty') || dot.classList.contains('is-warn'))) cloudDirty = true;
      const cfg = JSON.parse(localStorage.getItem('tkb_cloud_sync_cfg_v1') || '{}');
      if (cfg && cfg.lastPushAt) {
        const d = new Date(Number(cfg.lastPushAt));
        if (!isNaN(d.getTime())) {
          lastSyncText = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
        }
      }
    } catch (_) {}
    const s3Done = manual.s3 !== undefined ? !!manual.s3 : (!cloudDirty && !!lastSyncText);
    const s3Desc = cloudDirty
      ? 'Có thay đổi chưa đẩy lên Cloud'
      : (lastSyncText ? `Đã đồng bộ lúc ${lastSyncText}` : 'Chưa đẩy bản mới lên Cloud');

    // Step 4: Gửi TKB (Zalo / Email)
    const s4Done = !!manual.s4;
    const s4Desc = s4Done ? 'Đã đánh dấu hoàn tất gửi tuần tới' : 'Xuất ảnh Zalo hoặc gửi Email TKB';

    const steps = [
      { key: 's1', done: s1Done, title: '1. Rà soát đơn báo nghỉ tuần tới', desc: s1Desc, action: 'leave', btn: 'Mở ›' },
      { key: 's2', done: s2Done, title: '2. Kiểm tra Sức khỏe TKB', desc: s2Desc, action: 'audit', btn: 'Chấm ›' },
      { key: 's3', done: s3Done, title: '3. Đẩy đồng bộ Cloud', desc: s3Desc, action: 'cloud', btn: 'Đẩy ›' },
      { key: 's4', done: s4Done, title: '4. Gửi TKB Zalo / Email', desc: s4Desc, action: 'send', btn: 'Gửi ›' }
    ];
    const doneCount = steps.filter((s) => s.done).length;
    const allDone = doneCount === 4;

    if (!isExpanded) {
      return `
        <div class="thc-card thc-wkcheck-card is-collapsed" id="thcWeekendChecklistCard">
          <button type="button" class="thc-wkcheck-bar" id="btnThcWkToggle">
            <span class="thc-wkcheck-bar-left">⚡ Chốt TKB cuối tuần <strong>(${doneCount}/4)</strong>${allDone ? ' ✅' : ''}</span>
            <span class="thc-wkcheck-bar-right">Mở ▾</span>
          </button>
        </div>
      `;
    }

    return `
      <div class="thc-card thc-wkcheck-card" id="thcWeekendChecklistCard">
        <div class="thc-sec-head is-wkcheck">
          <span class="thc-sec-title">⚡ Chốt TKB cuối tuần (${doneCount}/4)</span>
          <button type="button" class="thc-wkcheck-collapse-btn" id="btnThcWkToggle">Thu gọn ▴</button>
        </div>
        <div class="thc-wkcheck-list">
          ${steps.map((st) => `
            <div class="thc-wkcheck-row${st.done ? ' is-done' : ''}">
              <button type="button" class="thc-wkcheck-tick" data-wk-toggle="${st.key}" aria-label="Đánh dấu bước ${st.key}">${st.done ? '✓' : ''}</button>
              <div class="thc-wkcheck-info">
                <div class="thc-wkcheck-title">${escapeHtml(st.title)}</div>
                <div class="thc-wkcheck-desc">${escapeHtml(st.desc)}</div>
              </div>
              <button type="button" class="thc-link-pill${st.done ? '' : ' is-sub'}" data-wk-act="${st.action}">${st.btn}</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function buildSubReminderMessage(items, dateLabel, targetTeacher) {
    const cleanTea = String(targetTeacher || '').trim();
    const matched = cleanTea
      ? items.filter((it) => stripVi(it.toTeacher) === stripVi(cleanTea))
      : items;
    const list = matched.length ? matched : items.slice(0, 1);
    const lines = [];
    lines.push(`🏫 NHẮC LỊCH DẠY THAY — TRƯỜNG THPT SÁNG SƠN`);
    if (cleanTea) lines.push(`• Giáo viên: Thầy/Cô ${cleanTea}`);
    if (dateLabel) lines.push(`• Ngày: ${dateLabel}`);
    list.forEach((it) => {
      if (it.className && it.period) {
        const kind = it.type === 'add' ? 'Dạy bù' : 'Dạy thay';
        const subj = it.subject ? ` môn ${it.subject}` : '';
        const from = it.fromTeacher ? ` (thay ${it.fromTeacher})` : '';
        lines.push(`• ${it.session || ''} Tiết ${it.period} — Lớp ${it.className}${subj} (${kind}${from})`.trim());
      } else {
        lines.push(`• ${it.summary}`);
      }
    });
    lines.push('Trân trọng cảm ơn Thầy/Cô!');
    return lines.join('\n');
  }

  function countObsLogs() {
    const badge = document.getElementById('obsSubtabCountBadge');
    const n = parseInt((badge && badge.textContent) || '0', 10);
    return isNaN(n) ? 0 : n;
  }

  function getVietnamHolidayInfo(dateObj) {
    const dt = dateObj instanceof Date ? dateObj : new Date();
    const y = dt.getFullYear();
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
    const md = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const ymd = `${y}-${md}`;

    // Ngày lễ dương lịch cố định tại Việt Nam
    if (md === '01-01') return { name: 'Tết Dương lịch', icon: '🎉', badge: 'Nghỉ Tết Dương lịch' };
    if (md === '04-30') return { name: 'Giải phóng miền Nam (30/4)', icon: '🇻🇳', badge: 'Nghỉ lễ 30/4' };
    if (md === '05-01') return { name: 'Quốc tế Lao động (1/5)', icon: '🎉', badge: 'Nghỉ lễ 1/5' };
    if (md === '09-02') return { name: 'Quốc khánh (2/9)', icon: '🇻🇳', badge: 'Nghỉ lễ Quốc khánh' };

    // Giỗ Tổ Hùng Vương (10/3 Âm lịch) 2026–2028
    if (ymd === '2026-04-26' || ymd === '2027-04-16' || ymd === '2028-04-04') {
      return { name: 'Giỗ Tổ Hùng Vương (10/3 ÂL)', icon: '🏛️', badge: 'Giỗ Tổ Hùng Vương' };
    }

    // Tết Nguyên Đán (29/30 Tết đến hết Mùng 5 Tết) 2026–2028
    const tetRanges = [
      ['2026-02-16', '2026-02-22', 'Tết Nguyên Đán Bính Ngọ'],
      ['2027-02-05', '2027-02-11', 'Tết Nguyên Đán Đinh Mùi'],
      ['2028-01-25', '2028-01-31', 'Tết Nguyên Đán Mậu Thân']
    ];
    for (let i = 0; i < tetRanges.length; i++) {
      if (ymd >= tetRanges[i][0] && ymd <= tetRanges[i][1]) {
        return { name: tetRanges[i][2], icon: '🧧', badge: 'Nghỉ Tết Nguyên Đán' };
      }
    }
    return null;
  }

  function findNextSchoolDayLabel(fromDate) {
    const base = fromDate instanceof Date ? fromDate : new Date();
    let ctx = null;
    let classesList = [];
    let adjInfo = null;
    try {
      ctx = getActiveTimetableContext();
      const bridge = global.__TKB_APP_BRIDGE__;
      const appState = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
      if (appState && Array.isArray(appState.classesList) && appState.classesList.length) {
        classesList = appState.classesList;
      } else if (ctx && Array.isArray(ctx.classesList) && ctx.classesList.length) {
        classesList = ctx.classesList;
      }
      if (classesList.length && typeof global.getSubstituteAdjustedTeacherCells === 'function') {
        adjInfo = global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
      }
    } catch (_) {}

    const hasAnyClassOnDow = (dowNum) => {
      if (!ctx || !ctx.gridSpec || !classesList.length) return true;
      const dayColIdx = findDayColIdx(ctx.gridSpec, dowNum);
      if (dayColIdx < 0) return false;
      const sessArr = Array.isArray(ctx.gridSpec.sessions) ? ctx.gridSpec.sessions : [];
      for (let ci = 0; ci < classesList.length; ci++) {
        const cls = classesList[ci];
        let cg = null;
        if (adjInfo && adjInfo.classCellsMap) {
          const k1 = String(cls.displayName || cls.name || '').trim().toLowerCase();
          const k2 = String(cls.name || '').trim().toLowerCase();
          cg = adjInfo.classCellsMap.get(k1) || adjInfo.classCellsMap.get(k2) || null;
        }
        const rawCells = cls.timetable && cls.timetable.cells;
        for (let sIdx = 0; sIdx < Math.max(sessArr.length, 2); sIdx++) {
          const pCount = (sessArr[sIdx] && Array.isArray(sessArr[sIdx].rows)) ? sessArr[sIdx].rows.length : 5;
          for (let pIdx = 0; pIdx < pCount; pIdx++) {
            let entries = (cg && cg[sIdx] && cg[sIdx][pIdx]) ? cg[sIdx][pIdx][dayColIdx] : null;
            if (!entries && rawCells && rawCells[sIdx] && rawCells[sIdx][pIdx]) {
              entries = rawCells[sIdx][pIdx][dayColIdx];
            }
            if (Array.isArray(entries) && entries.filter(Boolean).length > 0) return true;
          }
        }
      }
      return false;
    };

    for (let off = 1; off <= 14; off++) {
      const cand = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off);
      const cDow = cand.getDay();
      if (cDow === 0) continue;
      if (getVietnamHolidayInfo(cand)) continue;
      if (!hasAnyClassOnDow(cDow)) continue;
      const dLbl = DAY_NAMES[cDow] || '';
      const dd = String(cand.getDate()).padStart(2, '0');
      const mm = String(cand.getMonth() + 1).padStart(2, '0');
      return off === 1 ? `ngày mai (${dLbl}, ${dd}/${mm})` : `${dLbl}, ${dd}/${mm}`;
    }
    return 'tuần tới';
  }

  function computeNextSchoolDayKpiPreview(baseDate) {
    const base = baseDate instanceof Date ? baseDate : new Date();
    const ctx = getActiveTimetableContext();
    const bridge = global.__TKB_APP_BRIDGE__;
    const appState = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const classesList = (appState && Array.isArray(appState.classesList) && appState.classesList.length)
      ? appState.classesList
      : ((ctx && Array.isArray(ctx.classesList)) ? ctx.classesList : []);
    if (!ctx || !ctx.gridSpec || !classesList.length) return null;
    let adjInfo = null;
    try {
      if (typeof global.getSubstituteAdjustedTeacherCells === 'function') {
        adjInfo = global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
      }
    } catch (_) {}
    const sessArr = Array.isArray(ctx.gridSpec.sessions) ? ctx.gridSpec.sessions : [];
    const shortDowMap = { 1: 'T2', 2: 'T3', 3: 'T4', 4: 'T5', 5: 'T6', 6: 'T7' };
    const fullDowMap = { 1: 'Thứ Hai', 2: 'Thứ Ba', 3: 'Thứ Tư', 4: 'Thứ Năm', 5: 'Thứ Sáu', 6: 'Thứ Bảy' };
    for (let off = 1; off <= 14; off++) {
      const cand = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off);
      const cDow = cand.getDay();
      if (cDow === 0) continue;
      if (getVietnamHolidayInfo(cand)) continue;
      const dayColIdx = findDayColIdx(ctx.gridSpec, cDow);
      if (dayColIdx < 0) continue;
      let morningClasses = 0;
      let afternoonClasses = 0;
      let dayClasses = 0;
      for (let ci = 0; ci < classesList.length; ci++) {
        const cls = classesList[ci];
        let cg = null;
        if (adjInfo && adjInfo.classCellsMap) {
          const k1 = String(cls.displayName || cls.name || '').trim().toLowerCase();
          const k2 = String(cls.name || '').trim().toLowerCase();
          cg = adjInfo.classCellsMap.get(k1) || adjInfo.classCellsMap.get(k2) || null;
        }
        const rawCells = cls.timetable && cls.timetable.cells;
        const hasInSess = (sIdx) => {
          const pCount = (sessArr[sIdx] && Array.isArray(sessArr[sIdx].rows)) ? sessArr[sIdx].rows.length : 5;
          for (let pIdx = 0; pIdx < pCount; pIdx++) {
            let entries = (cg && cg[sIdx] && cg[sIdx][pIdx]) ? cg[sIdx][pIdx][dayColIdx] : null;
            if (!entries && rawCells && rawCells[sIdx] && rawCells[sIdx][pIdx]) {
              entries = rawCells[sIdx][pIdx][dayColIdx];
            }
            if (Array.isArray(entries) && entries.filter(Boolean).length > 0) return true;
          }
          return false;
        };
        const hasM = hasInSess(0);
        const hasA = hasInSess(1);
        if (hasM) morningClasses++;
        if (hasA) afternoonClasses++;
        if (hasM || hasA) dayClasses++;
      }
      if (dayClasses > 0) {
        const dd = String(cand.getDate()).padStart(2, '0');
        const mm = String(cand.getMonth() + 1).padStart(2, '0');
        return {
          morningClasses,
          afternoonClasses,
          dayClasses,
          colIdx: dayColIdx,
          shortDow: shortDowMap[cDow] || '',
          fullDow: fullDowMap[cDow] || '',
          shortLabel: `${shortDowMap[cDow] || ''} ${dd}/${mm}`.trim(),
          fullLabel: `${fullDowMap[cDow] || ''}, ${dd}/${mm}`.trim()
        };
      }
    }
    return null;
  }

  function detectCurrentSlotLabel() {
    const now = new Date();
    const dow = now.getDay();
    const dayName = DAY_NAMES[dow] || '';
    const mins = now.getHours() * 60 + now.getMinutes();
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('vi-VN');

    const cfg = loadPeriodTimesCfg();
    const firstStartHm = cfg.morning[0] || '07:15';

    // 0) Nhận diện tự động ngày nghỉ lễ Việt Nam (Tết Dương lịch, Tết Nguyên Đán, Giỗ Tổ 10/3 ÂL, 30/4, 1/5, 2/9)
    const holiday = getVietnamHolidayInfo(now);
    if (holiday) {
      const nextLbl = findNextSchoolDayLabel(now);
      const nbNext = nextLbl.replace(/\s+/g, '\u00A0');
      return {
        dayName, timeStr, dateStr,
        session: 'Nghỉ lễ', period: '',
        isHoliday: true,
        holidayName: holiday.name,
        badgeText: holiday.badge,
        countdownText: `${holiday.icon} Nghỉ lễ: ${holiday.name} • Hẹn\u00A0${nbNext} (${firstStartHm})`,
        heroMain: `${holiday.icon} Nghỉ ${holiday.name}`,
        heroSub: `Toàn trường nghỉ lễ • Hẹn\u00A0${nbNext}\u00A0(${firstStartHm})`,
        countdownTone: 'off'
      };
    }

    if (dow === 0) {
      const nextLbl = findNextSchoolDayLabel(now);
      const nbNext = nextLbl.replace(/\s+/g, '\u00A0');
      return {
        dayName, timeStr, dateStr,
        session: 'Nghỉ', period: '',
        badgeText: 'Chủ Nhật',
        countdownText: `☀️ Hôm nay: Nghỉ học • Hẹn\u00A0${nbNext} (${firstStartHm})`,
        heroMain: '☀️ Hôm nay: Nghỉ học',
        heroSub: `Hẹn\u00A0${nbNext}\u00A0•\u00A0${firstStartHm}`,
        countdownTone: 'off'
      };
    }

    const slots = [];
    const pushSessionSlots = (arr, sessionName, sessionEndFallback) => {
      const starts = arr.map((t, i) => parseHmToMins(t, (sessionName === 'Sáng' ? 435 : 810) + i * 50));
      starts.forEach((st, i) => {
        const nextSt = i + 1 < starts.length ? starts[i + 1] : null;
        let end = st + 45;
        if (nextSt !== null && nextSt < end) end = nextSt;
        if (nextSt === null && sessionEndFallback && sessionEndFallback > st && sessionEndFallback < end) {
          end = sessionEndFallback;
        }
        slots.push({
          session: sessionName,
          periodNum: i + 1,
          period: `Tiết ${i + 1}`,
          start: st,
          end
        });
      });
    };

    const lunchS = parseHmToMins(cfg.lunchStart, 11 * 60 + 30);
    const lunchE = parseHmToMins(cfg.lunchEnd, 13 * 60 + 30);
    const eveS = parseHmToMins(cfg.eveningStart, 17 * 60 + 35);
    pushSessionSlots(cfg.morning, 'Sáng', lunchS);
    pushSessionSlots(cfg.afternoon, 'Chiều', eveS);
    slots.sort((a, b) => a.start - b.start);

    // Lọc đúng các tiết toàn trường THỰC SỰ có lớp học trong hôm nay (dùng đúng classCellsMap / timetable.cells)
    let activeSlots = slots;
    let hasTkbLoadedForToday = false;
    try {
      const ctx = getActiveTimetableContext();
      const bridge = global.__TKB_APP_BRIDGE__;
      const appState = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
      const classesList = (appState && Array.isArray(appState.classesList) && appState.classesList.length)
        ? appState.classesList
        : [];
      if (ctx && ctx.gridSpec && classesList.length) {
        const dayColIdx = findDayColIdx(ctx.gridSpec, dow);
        hasTkbLoadedForToday = true;
        if (dayColIdx < 0) {
          // Thứ hôm nay không có trong lưới TKB (ví dụ trường học T2–T6, hôm nay Thứ Bảy) → ngày nghỉ
          activeSlots = [];
        } else {
          const adjInfo = typeof global.getSubstituteAdjustedTeacherCells === 'function'
            ? global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true })
            : null;
          const hasAnyClassAt = (sessName, pNum) => {
            const sIdx = sessName === 'Chiều' ? 1 : 0;
            const pIdx = pNum - 1;
            for (let ci = 0; ci < classesList.length; ci++) {
              const cls = classesList[ci];
              let entries = null;
              if (adjInfo && adjInfo.classCellsMap) {
                const k1 = String(cls.displayName || cls.name || '').trim().toLowerCase();
                const k2 = String(cls.name || '').trim().toLowerCase();
                const cg = adjInfo.classCellsMap.get(k1) || adjInfo.classCellsMap.get(k2);
                if (cg && cg[sIdx] && cg[sIdx][pIdx]) entries = cg[sIdx][pIdx][dayColIdx];
              }
              if (!entries) {
                const c = cls.timetable && cls.timetable.cells && cls.timetable.cells[sIdx];
                entries = (c && c[pIdx] && c[pIdx][dayColIdx]) || [];
              }
              if (entries && entries.length > 0) return true;
            }
            return false;
          };
          activeSlots = slots.filter((sl) => hasAnyClassAt(sl.session, sl.periodNum));
        }
      }
    } catch (_) {}

    if (!hasTkbLoadedForToday) {
      return {
        dayName, timeStr, dateStr,
        session: '', period: '',
        isLoadingTkb: true,
        badgeText: 'Đang tải',
        countdownText: 'Đang tải TKB...',
        heroMain: 'Đang tải TKB...',
        heroSub: '',
        countdownTone: 'off'
      };
    }

    if (hasTkbLoadedForToday && activeSlots.length === 0) {
      const nextDayLabel = findNextSchoolDayLabel(now);
      const nbNext = nextDayLabel.replace(/\s+/g, '\u00A0');
      return {
        dayName, timeStr, dateStr,
        session: 'Nghỉ', period: '',
        isOffDay: true,
        badgeText: 'Nghỉ học',
        countdownText: `☀️ Hôm nay: Nghỉ học • Hẹn\u00A0${nbNext} (${firstStartHm})`,
        heroMain: '☀️ Hôm nay: Nghỉ học',
        heroSub: `Không có tiết chính khóa • Hẹn\u00A0${nbNext}\u00A0(${firstStartHm})`,
        countdownTone: 'off'
      };
    }

    // 1) Kiểm tra có đang nằm trong 1 tiết học THỰC TẾ không
    for (let i = 0; i < activeSlots.length; i++) {
      const sl = activeSlots[i];
      if (mins >= sl.start && mins < sl.end) {
        const rem = sl.end - mins;
        const totalDur = Math.max(1, sl.end - sl.start);
        const progressPct = Math.max(4, Math.min(100, Math.round(((mins - sl.start) / totalDur) * 100)));
        const mainTxt = `🔔 Đang ${sl.period} ${sl.session}`;
        const subTxt = `Còn ${formatDurationVi(rem)} hết tiết (${minsToHmStr(sl.end)})`;
        return {
          dayName, timeStr, dateStr,
          session: sl.session,
          period: sl.period,
          progressPct,
          badgeText: `${sl.session} • ${sl.period}`,
          countdownText: `${mainTxt} • ${subTxt}`,
          heroMain: mainTxt,
          heroSub: subTxt,
          countdownTone: 'live'
        };
      }
    }

    // 2) Đang trước 1 tiết sắp diễn ra (trước giờ vào, ra chơi, hết ca sáng sớm, hoặc nghỉ trưa)
    const nextSl = activeSlots.find((sl) => mins < sl.start);
    if (nextSl) {
      const wait = nextSl.start - mins;
      const firstToday = activeSlots[0];
      if (firstToday && mins < firstToday.start) {
        const mainTxt = `🌅 Sắp vào ${nextSl.period} ${nextSl.session}`;
        const subTxt = `Còn ${formatDurationVi(wait)} nữa (${minsToHmStr(nextSl.start)})`;
        return {
          dayName, timeStr, dateStr,
          session: 'Chưa vào giờ', period: '',
          badgeText: 'Sắp vào tiết',
          countdownText: `${mainTxt} • ${subTxt}`,
          heroMain: mainTxt,
          heroSub: subTxt,
          countdownTone: 'soon'
        };
      }
      const prevSl = activeSlots.filter((sl) => sl.end <= mins).slice(-1)[0];
      if ((mins >= lunchS && mins < lunchE) || (prevSl && prevSl.session === 'Sáng' && nextSl.session === 'Chiều')) {
        const mainTxt = prevSl && prevSl.session === 'Sáng' && mins < lunchS
          ? '🍜 Đã hết ca Sáng'
          : '🍜 Đang giờ nghỉ trưa';
        const subTxt = `${formatDurationVi(wait)} nữa vào ${nextSl.period} ${nextSl.session} (${minsToHmStr(nextSl.start)})`;
        return {
          dayName, timeStr, dateStr,
          session: 'Nghỉ trưa', period: '',
          badgeText: 'Nghỉ trưa',
          countdownText: `${mainTxt} • ${subTxt}`,
          heroMain: mainTxt,
          heroSub: subTxt,
          countdownTone: 'break'
        };
      }
      const mainTxt = '☕ Đang giờ ra chơi';
      const subTxt = `${formatDurationVi(wait)} nữa vào ${nextSl.period} ${nextSl.session} (${minsToHmStr(nextSl.start)})`;
      return {
        dayName, timeStr, dateStr,
        session: 'Ra chơi', period: '',
        badgeText: 'Ra chơi',
        countdownText: `${mainTxt} • ${subTxt}`,
        heroMain: mainTxt,
        heroSub: subTxt,
        countdownTone: 'soon'
      };
    }

    // 3) Sau tiết cuối ngày (tự bỏ qua ngày nghỉ lễ, Chủ Nhật và các ngày không có tiết)
    const nextDayLabel = findNextSchoolDayLabel(now);
    const lastSl = activeSlots[activeSlots.length - 1];
    const offMain = lastSl && lastSl.session === 'Sáng'
      ? '🌙 Toàn trường đã nghỉ (hết ca Sáng)'
      : '🌙 Đã hết giờ học hôm nay';
    const offSub = `Hẹn ${nextDayLabel} • ${firstStartHm}`;
    return {
      dayName, timeStr, dateStr,
      session: 'Ngoài giờ', period: '',
      badgeText: 'Ngoài giờ',
      countdownText: `${offMain} • ${offSub}`,
      heroMain: offMain,
      heroSub: offSub,
      countdownTone: 'off'
    };
  }

  function goTab(key) {
    close();
    const btn = document.querySelector(`.main-nav-tab[data-main-tab="${key}"]`);
    if (btn) btn.click();
    if (global.MobilePWA && typeof global.MobilePWA.switchMainTab === 'function') {
      global.MobilePWA.switchMainTab(key);
    }
  }

  let _el = null;

  function ensureModal() {
    if (_el) return _el;
    const wrap = document.createElement('div');
    wrap.id = 'todaySummaryBackdrop';
    wrap.className = 'cloud-sync-backdrop';
    wrap.innerHTML = `
      <div class="cloud-sync-modal" role="dialog" aria-modal="true" aria-labelledby="todaySummaryTitle">
        <div class="cloud-sync-header">
          <div>
            <h3 id="todaySummaryTitle">⚡ Hôm nay của trường</h3>
            <p id="todaySummarySub">—</p>
          </div>
          <button type="button" class="cloud-sync-close" id="btnCloseTodaySummary" aria-label="Đóng">✕</button>
        </div>
        <div class="cloud-sync-body" id="todaySummaryBody"></div>
      </div>
    `;
    document.body.appendChild(wrap);
    wrap.querySelector('#btnCloseTodaySummary').addEventListener('click', close);
    _el = wrap;
    return wrap;
  }

  function render() {
    const el = ensureModal();
    const slot = detectCurrentSlotLabel();
    const sessName = getActiveSessionLabel() || 'Chưa chọn phiên TKB';
    const counts = countEntities();
    const subCount = countSubstitutePlans();
    const obsCount = countObsLogs();

    el.querySelector('#todaySummarySub').textContent =
      `${slot.dayName}, ${slot.dateStr} • ${slot.timeStr} (${slot.session}${slot.period ? ' - ' + slot.period : ''})`;

    const body = el.querySelector('#todaySummaryBody');
    body.innerHTML = `
      <div class="cloud-sync-meta-card" style="background:#eff6ff;border-color:#93c5fd;">
        <div class="cloud-sync-meta-label" style="color:#1e3a8a;">Phiên TKB đang mở</div>
        <div class="cloud-sync-meta-val" style="color:#1e3a8a;word-break:break-word;">${sessName}</div>
      </div>

      <div class="cloud-sync-meta-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));">
        <div class="cloud-sync-meta-card">
          <div class="cloud-sync-meta-label">Lớp học</div>
          <div class="cloud-sync-meta-val" style="font-size:18px;color:#1d4ed8;">${counts.classes}</div>
        </div>
        <div class="cloud-sync-meta-card">
          <div class="cloud-sync-meta-label">Giáo viên</div>
          <div class="cloud-sync-meta-val" style="font-size:18px;color:#059669;">${counts.teachers}</div>
        </div>
        <div class="cloud-sync-meta-card">
          <div class="cloud-sync-meta-label">Nhật ký dự giờ</div>
          <div class="cloud-sync-meta-val" style="font-size:18px;color:#b45309;">${obsCount} lượt</div>
        </div>
        <div class="cloud-sync-meta-card">
          <div class="cloud-sync-meta-label">Ghi nhớ dạy thay</div>
          <div class="cloud-sync-meta-val" style="font-size:18px;color:#7c3aed;">${subCount} mục</div>
        </div>
      </div>

      <div class="today-quick-grid">
        <button type="button" class="today-qbtn" data-tq-tab="audit">📋 Trực ban tiết này</button>
        <button type="button" class="today-qbtn" data-tq-tab="free">🔍 GV trống tiết</button>
        <button type="button" class="today-qbtn" data-tq-tab="substitute">🔄 Dạy thay</button>
        <button type="button" class="today-qbtn" data-tq-tab="export">🖼️ Xem TKB</button>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm btn-soft" style="flex:1;justify-content:center;font-weight:700;" id="btnTodayNotes">📌 Ghi chú tuần</button>
        <button type="button" class="btn btn-sm btn-soft" style="flex:1;justify-content:center;font-weight:700;" id="btnTodayMonthlyReport">📊 Tổng hợp tháng/HK</button>
      </div>
      <div style="margin-top:10px;">
        ${buildWeekendChecklistHtml()}
      </div>
    `;

    body.querySelectorAll('[data-tq-tab]').forEach((b) => {
      b.addEventListener('click', () => goTab(b.dataset.tqTab));
    });
    body.querySelector('#btnTodayNotes').addEventListener('click', () => {
      close();
      document.getElementById('btnQuickNotes')?.click();
    });
    body.querySelector('#btnTodayMonthlyReport').addEventListener('click', () => {
      close();
      if (global.MonthlyReport && typeof global.MonthlyReport.openModal === 'function') {
        global.MonthlyReport.openModal();
      }
    });
    const pcWkToggle = body.querySelector('#btnThcWkToggle');
    if (pcWkToggle) {
      pcWkToggle.addEventListener('click', () => {
        const curOpen = _wkChecklistManualToggle !== null ? _wkChecklistManualToggle : isWeekendFinalizeWindow(new Date());
        _wkChecklistManualToggle = !curOpen;
        render();
      });
    }
    body.querySelectorAll('[data-wk-toggle]').forEach((tBtn) => {
      tBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const k = tBtn.getAttribute('data-wk-toggle');
        if (k) {
          toggleWeekendChecklistManual(k);
          render();
          try { renderHomeCard(); } catch (_) {}
        }
      });
    });
    body.querySelectorAll('[data-wk-act]').forEach((aBtn) => {
      aBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = aBtn.getAttribute('data-wk-act');
        close();
        if (act === 'leave') {
          if (global.LeavePlanner && typeof global.LeavePlanner.openModal === 'function') global.LeavePlanner.openModal();
          else goTab('substitute');
        } else if (act === 'audit') {
          goTab('audit');
        } else if (act === 'cloud') {
          if (global.CloudSync && typeof global.CloudSync.openModal === 'function') global.CloudSync.openModal();
        } else if (act === 'send') {
          goTab(global.innerWidth <= 900 ? 'export' : 'email');
        }
      });
    });
  }

  function open() {
    render();
    ensureModal().classList.add('open');
  }

  function close() {
    if (_el) _el.classList.remove('open');
  }

  function injectGradeChips() {
    if (document.getElementById('mobileGradeFilterBar')) return;
    const filterBox = document.querySelector('.panel-left .sidebar-filter-box');
    const searchInput = document.getElementById('searchInput');
    if (!filterBox || !searchInput) return;

    const bar = document.createElement('div');
    bar.id = 'mobileGradeFilterBar';
    bar.className = 'grade-chips-bar';
    bar.innerHTML = `
      <button type="button" class="grade-chip active" data-grade="">Tất cả</button>
      <button type="button" class="grade-chip" data-grade="10">K10</button>
      <button type="button" class="grade-chip" data-grade="11">K11</button>
      <button type="button" class="grade-chip" data-grade="12">K12</button>
    `;
    filterBox.prepend(bar);

    bar.querySelectorAll('.grade-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        bar.querySelectorAll('.grade-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        // Chuyển sang tab Lớp học trước nếu đang ở Giáo viên
        const tabCls = document.getElementById('tabClasses');
        if (tabCls && !tabCls.classList.contains('active')) tabCls.click();
        searchInput.value = chip.dataset.grade || '';
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
  }

  function injectTodayMenuItem() {
    const grid = document.querySelector('#mobileMoreSheet .mobile-more-grid');
    if (!grid || document.getElementById('btnMoreTodaySummary')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnMoreTodaySummary';
    btn.className = 'mm-item';
    btn.style.cssText = 'grid-column:span 2;background:linear-gradient(135deg,#eff6ff,#dbeafe);border-color:#93c5fd;color:#1e3a8a;';
    btn.innerHTML = '<span>⚡</span>Hôm nay của trường (Tổng quan nhanh)';
    btn.addEventListener('click', () => {
      document.getElementById('mobileMoreSheet')?.classList.remove('open');
      open();
    });
    grid.prepend(btn);
  }

  const PINNED_TEACHERS_KEY = 'tkb_pinned_teachers_v2';
  const LEGACY_PINNED_KEY = 'tkb_pinned_teacher_v1';
  const HOME_SCOPE_KEY = 'tkb_home_scope_mode_v1';
  const CLASS_LESSON_NOTES_KEY = 'tkb_class_lesson_notes_v1';
  const QUICK_NOTES_KEY = 'fet_quick_notes_v1';
  const WEEKLY_DUTY_KEY = 'fet_weekly_duty_v1';
  const PROC_KEY_TKB = 'fet_proctoring_state_v1';
  const PROC_KEY_INDEP = 'fet_proctoring_indep_v1';
  let _parsedSessionCache = { id: '', ctx: null };
  let _pinPickerEl = null;
  let _homeScopeMode = null; // 'personal' | 'school'
  let _pendingScopeAnim = ''; // 'from-right' | 'from-left' | ''
  let _schedViewMode = 'today'; // 'today' | 'tomorrow' | 'week'
  let _userPickedSchedMode = false;
  let _todoExpanded = false;
  let _todoAdding = false;

  function getHomeScopeMode(pinnedList) {
    if (_homeScopeMode === 'personal' || _homeScopeMode === 'school') return _homeScopeMode;
    try {
      const saved = localStorage.getItem(HOME_SCOPE_KEY);
      if (saved === 'personal' || saved === 'school') {
        _homeScopeMode = saved;
        return _homeScopeMode;
      }
    } catch (_) {}
    return (Array.isArray(pinnedList) && pinnedList.length > 0) ? 'personal' : 'school';
  }

  function setHomeScopeMode(mode) {
    _homeScopeMode = (mode === 'personal') ? 'personal' : 'school';
    try { localStorage.setItem(HOME_SCOPE_KEY, _homeScopeMode); } catch (_) {}
  }

  function switchHomeScopeWithAnim(nextScope) {
    const target = nextScope === 'personal' ? 'personal' : 'school';
    const cur = getHomeScopeMode(getPinnedTeachers());
    if (target === cur) return false;
    _pendingScopeAnim = target === 'school' ? 'from-right' : 'from-left';
    setHomeScopeMode(target);
    renderHomeCard();
    return true;
  }

  function wireHomeScopeSwipe(hostEl) {
    if (!hostEl || hostEl.dataset.thcSwipeWired === '1') return;
    hostEl.dataset.thcSwipeWired = '1';
    let st = null;
    const isBlockedTarget = (node) => {
      if (!node || !node.closest) return false;
      if (node.closest('input, textarea, select')) return true;
      let cur = node;
      while (cur && cur !== hostEl) {
        try {
          const cs = global.getComputedStyle(cur);
          if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 4) {
            return true;
          }
        } catch (_) {}
        cur = cur.parentElement;
      }
      return false;
    };
    hostEl.addEventListener('touchstart', (e) => {
      st = null;
      if (global.innerWidth > 900) return;
      if (!e.touches || e.touches.length !== 1) return;
      const thc = document.getElementById('todayHomeCard');
      if (!thc || global.getComputedStyle(thc).display === 'none') return;
      if (document.querySelector('.mp-backdrop.open, .mobile-more-backdrop.open, .mp-bulletin-backdrop, .thc-personal-modal, .cloud-sync-backdrop, #globalQuickSearchBackdrop')) return;
      if (isBlockedTarget(e.target)) return;
      const t = e.touches[0];
      st = { x: t.clientX, y: t.clientY, ts: Date.now() };
    }, { passive: true });
    hostEl.addEventListener('touchcancel', () => { st = null; }, { passive: true });
    hostEl.addEventListener('touchend', (e) => {
      if (!st || !e.changedTouches || e.changedTouches.length !== 1) { st = null; return; }
      const t = e.changedTouches[0];
      const dx = t.clientX - st.x;
      const dy = t.clientY - st.y;
      const dt = Date.now() - st.ts;
      st = null;
      if (dt > 650) return;
      if (Math.abs(dx) < 64) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.65) return;
      if (dx < 0) switchHomeScopeWithAnim('school');
      else switchHomeScopeWithAnim('personal');
    }, { passive: true });
  }

  function stripVi(x) {
    return String(x || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  function escapeHtml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const COLLAPSED_PINS_KEY = 'tkb_thc_collapsed_pins_v1';
  function getCollapsedPinsSet() {
    try {
      const raw = localStorage.getItem(COLLAPSED_PINS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr.map((x) => String(x || '').trim()).filter(Boolean));
      }
    } catch (_) {}
    return new Set();
  }
  function saveCollapsedPinsSet(set) {
    try {
      localStorage.setItem(COLLAPSED_PINS_KEY, JSON.stringify(Array.from(set || [])));
    } catch (_) {}
  }

  function getPinnedTeachers() {
    try {
      const raw = localStorage.getItem(PINNED_TEACHERS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr.map((x) => String(x || '').trim()).filter(Boolean);
      }
      const oldOne = String(localStorage.getItem(LEGACY_PINNED_KEY) || '').trim();
      if (oldOne) {
        const migrated = [oldOne];
        localStorage.setItem(PINNED_TEACHERS_KEY, JSON.stringify(migrated));
        return migrated;
      }
    } catch (_) {}
    return [];
  }

  function setPinnedTeachers(arr) {
    const uniq = Array.from(new Set((arr || []).map((x) => String(x || '').trim()).filter(Boolean)));
    try {
      if (uniq.length) localStorage.setItem(PINNED_TEACHERS_KEY, JSON.stringify(uniq));
      else {
        localStorage.removeItem(PINNED_TEACHERS_KEY);
        localStorage.removeItem(LEGACY_PINNED_KEY);
      }
    } catch (_) {}
    if (global.CloudSync && typeof global.CloudSync.markDirty === 'function') {
      global.CloudSync.markDirty();
    }
    return uniq;
  }

  function loadSavedNameMaps() {
    try {
      const rawNm = localStorage.getItem('fet_img_exporter_namemap_v1');
      if (rawNm) {
        const nm = JSON.parse(rawNm);
        if (nm && (nm.teachers || nm.subjects || nm.classes)) return nm;
      }
      const raw = localStorage.getItem('fet_img_exporter_settings_v3')
        || localStorage.getItem('fet_img_exporter_settings_v2')
        || localStorage.getItem('fet_img_exporter_settings_v1');
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.nameMaps) return p.nameMaps;
      }
    } catch (_) {}
    return { teachers: {}, subjects: {}, classes: {} };
  }

  function getActiveTimetableContext() {
    if (!global.FETParser) return null;

    // 1) Ưu tiên dữ liệu đã giải mã sẵn từ app chính (chuẩn nhất cho cả .fet và Excel)
    const bridge = global.__TKB_APP_BRIDGE__;
    const st = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    if (st && st.fetData && st.gridSpec) {
      return {
        fetData: st.fetData,
        gridSpec: st.gridSpec,
        resolver: typeof bridge.getResolver === 'function'
          ? bridge.getResolver()
          : global.FETParser.createNameResolver(st.fetData, { useLongNames: true, useFetLongNames: true }),
        teachersList: Array.isArray(st.teachersList) ? st.teachersList : [],
        classesList: Array.isArray(st.classesList) ? st.classesList : [],
        hideVirtual: !(st.settings && st.settings.hideVirtualPeriods === false)
      };
    }

    // 2) Fallback: tự giải mã trực tiếp từ phiên TKB đang chọn (hỗ trợ cả xmlString của .fet và serializedFetData của Excel)
    const sess = _todaySessionInfo;
    if (!sess || !sess.payload) return null;
    if (_parsedSessionCache.id === sess.id && _parsedSessionCache.ctx) {
      return _parsedSessionCache.ctx;
    }

    try {
      let fetData = null;
      if (sess.payload.xmlString && typeof global.FETParser.parseFetXml === 'function') {
        fetData = global.FETParser.parseFetXml(sess.payload.xmlString);
        if (sess.payload.auxXmlString && typeof global.FETParser.mergeActivitiesXml === 'function') {
          global.FETParser.mergeActivitiesXml(fetData, sess.payload.auxXmlString);
        }
      } else if (sess.payload.serializedFetData && global.SessionStore && typeof global.SessionStore.deserializeFetData === 'function') {
        fetData = global.SessionStore.deserializeFetData(sess.payload.serializedFetData);
      }
      if (!fetData) return null;

      const gridSpec = global.FETParser.buildGridSpec(fetData, {});
      const savedMaps = loadSavedNameMaps();
      const resolver = global.FETParser.createNameResolver(fetData, {
        useLongNames: true,
        useFetLongNames: true,
        customTeachers: (savedMaps && savedMaps.teachers) || {},
        customSubjects: (savedMaps && savedMaps.subjects) || {},
        customClasses: (savedMaps && savedMaps.classes) || {}
      });
      const isVirt = typeof global.FETParser.isVirtualEntityName === 'function'
        ? global.FETParser.isVirtualEntityName
        : () => false;
      const teachersList = (fetData.teachers || [])
        .filter((t) => t && !isVirt(t))
        .map((t) => ({ name: t, displayName: resolver.teacher(t) || t }));
      const rawSets = (fetData.studentSets && (fetData.studentSets.auto || fetData.studentSets.subgroups || fetData.studentSets.groups || fetData.studentSets.years)) || [];
      const classesList = rawSets
        .filter((c) => c && c.name && !isVirt(c.name))
        .map((c) => ({ name: c.name, displayName: resolver.className ? (resolver.className(c.name) || c.name) : c.name }));

      const ctx = { fetData, gridSpec, resolver, teachersList, classesList, hideVirtual: true };
      _parsedSessionCache = { id: sess.id, ctx };
      return ctx;
    } catch (_) {
      return null;
    }
  }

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
    const re = reMap[dow];
    for (let i = 0; i < cols.length; i++) {
      const lbl = stripVi((cols[i] && (cols[i].label || cols[i].name)) || '');
      if (!lbl) continue;
      if (dow === 2 && /\bbay\b/.test(lbl)) continue;
      if (dow === 4 && lbl === 'thu') return i;
      if (re && re.test(lbl)) return i;
    }
    return (dow >= 1 && dow <= cols.length) ? (dow - 1) : -1;
  }

  function escapeRegExpStr(s) {
    return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function resolveTeacherEntry(ctx, pinKey) {
    const raw = String(pinKey || '').trim();
    const list = (ctx && ctx.teachersList) || [];
    const exact = list.find((t) => t.name === raw || t.displayName === raw);
    if (exact) return { code: exact.name, displayName: exact.displayName || ctx.resolver.teacher(exact.name) || exact.name };

    const q = stripVi(raw);
    const exactNorm = list.find((t) => stripVi(t.name) === q || stripVi(t.displayName) === q);
    if (exactNorm) return { code: exactNorm.name, displayName: exactNorm.displayName || ctx.resolver.teacher(exactNorm.name) || exactNorm.name };

    // Fallback tìm trực tiếp trong fetData.teachers theo khớp chuẩn không dấu
    const rawTeachers = (ctx && ctx.fetData && ctx.fetData.teachers) || [];
    const tMatch = rawTeachers.find((t) => t === raw || stripVi(t) === q || stripVi(ctx.resolver.teacher(t)) === q);
    if (tMatch) return { code: tMatch, displayName: ctx.resolver.teacher(tMatch) || tMatch };

    // Chỉ dùng khớp biên từ khi không trùng lặp (tránh 'An' khớp vào 'Văn'/'Lan' hoặc 'Hoa' khớp 'Hoàn')
    if (q.length >= 3) {
      const wbRe = new RegExp(`(?:^|[\\s.])${escapeRegExpStr(q)}(?:$|[\\s.])`);
      const hits = list.filter((t) => wbRe.test(stripVi(t.displayName || '')) || wbRe.test(stripVi(t.name || '')));
      if (hits.length === 1) {
        return { code: hits[0].name, displayName: hits[0].displayName || ctx.resolver.teacher(hits[0].name) || hits[0].name };
      }
    }

    return { code: raw, displayName: raw };
  }

  function getPeriodStartEndMins(isAfternoon, pNum) {
    const cfg = loadPeriodTimesCfg();
    const arr = isAfternoon ? cfg.afternoon : cfg.morning;
    const idx = Math.max(0, Math.min(arr.length - 1, pNum - 1));
    const starts = arr.map((t, i) => parseHmToMins(t, (isAfternoon ? 810 : 435) + i * 50));
    const start = starts[idx] !== undefined ? starts[idx] : ((isAfternoon ? 810 : 435) + (pNum - 1) * 50);
    const nextSt = (idx + 1 < starts.length) ? starts[idx + 1] : null;
    const fallbackEnd = isAfternoon
      ? parseHmToMins(cfg.eveningStart, 17 * 60 + 35)
      : parseHmToMins(cfg.lunchStart, 11 * 60 + 30);
    let end = start + 45;
    if (nextSt !== null && nextSt < end) end = nextSt;
    if (nextSt === null && fallbackEnd > start && fallbackEnd < end) end = fallbackEnd;
    return { start, end, startHm: minsToHmStr(start) };
  }

  function extractDateFromText(txt) {
    return parseEffDate(txt);
  }

  function getSavedSessionsPool() {
    const bridge = global.__TKB_APP_BRIDGE__;
    const st = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    if (st && Array.isArray(st.savedSessions) && st.savedSessions.length) return st.savedSessions;
    return _allSavedSessions;
  }

  function getCurrentActiveSessionId() {
    const sel = document.getElementById('selActiveSession');
    if (sel && sel.value) return sel.value;
    const bridge = global.__TKB_APP_BRIDGE__;
    const st = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    if (st && st.activeSessionId) return st.activeSessionId;
    return (_todaySessionInfo && _todaySessionInfo.id) || '';
  }

  function parseSessionEffDate() {
    const bridge = global.__TKB_APP_BRIDGE__;
    const st = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const curId = getCurrentActiveSessionId();
    const pool = getSavedSessionsPool();
    const actSess = curId ? pool.find((s) => s && s.id === curId) : null;

    // 1) Ưu tiên ngày áp dụng chính thức của chính phiên đang chọn (rồi mới tới ngày trong tên phiên đó)
    if (actSess) {
      const dAct = parseEffDate(actSess.effectiveDate)
        || parseEffDate(actSess.name)
        || parseEffDate(actSess.sourceFileName);
      if (dAct) return dAct;
    }
    // 2) Đọc từ tên option đang chọn trên thanh Topbar
    const sel = document.getElementById('selActiveSession');
    if (sel && sel.selectedIndex >= 0 && sel.options[sel.selectedIndex]) {
      const dSel = parseEffDate(sel.options[sel.selectedIndex].textContent);
      if (dSel) return dSel;
    }
    // 3) Chỉ đọc settings.effectiveDate / loadedFileName khi khớp phiên đang nạp (tránh đọc sót ngày phiên cũ lúc đang chuyển)
    const stateMatchesCur = !curId || !st || !st.activeSessionId || st.activeSessionId === curId;
    if (st && stateMatchesCur) {
      if (st.settings && st.settings.effectiveDate) {
        const dSt = parseEffDate(st.settings.effectiveDate);
        if (dSt) return dSt;
      }
      if (st.loadedFileName) {
        const dFn = parseEffDate(st.loadedFileName);
        if (dFn) return dFn;
      }
    }
    // 4) Fallback từ _todaySessionInfo
    if (!curId || (_todaySessionInfo && _todaySessionInfo.id === curId)) {
      return getSessionEffDateObj(_todaySessionInfo);
    }
    return null;
  }

  function formatDateVn(d) {
    if (!(d instanceof Date)) return '';
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  function formatDateShortVn(d) {
    if (!(d instanceof Date)) return '';
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function getFutureTkbInfo(refDate) {
    const eff = parseSessionEffDate();
    if (!eff) return { isFuture: false, isPast: false, effDate: null, effIso: '', effVn: '', effShort: '', effDayName: '', daysLeft: 0, endVn: '', endShort: '' };
    const base = refDate instanceof Date ? refDate : new Date();
    const refStart = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    const effStart = new Date(eff.getFullYear(), eff.getMonth(), eff.getDate());
    const daysLeft = Math.round((effStart.getTime() - refStart.getTime()) / 86400000);
    // Nhận diện TKB tuần cũ dựa theo ngày áp dụng: nếu đã có phiên TKB mới hơn có ngày áp dụng <= ngày đang xét
    let isPast = false;
    let endVn = '';
    let endShort = '';
    if (daysLeft <= 0) {
      const pool = getSavedSessionsPool();
      let nextEffMs = Infinity;
      for (let i = 0; i < pool.length; i++) {
        const dObj = getSessionEffDateObj(pool[i]);
        if (!dObj) continue;
        const t = new Date(dObj.getFullYear(), dObj.getMonth(), dObj.getDate()).getTime();
        if (t > effStart.getTime() && t <= refStart.getTime() && t < nextEffMs) {
          nextEffMs = t;
        }
      }
      if (nextEffMs < Infinity) {
        isPast = true;
        const endDate = new Date(nextEffMs - 86400000);
        endVn = formatDateVn(endDate);
        endShort = formatDateShortVn(endDate);
      }
    }
    return {
      isFuture: daysLeft > 0,
      isPast,
      effDate: effStart,
      effIso: `${effStart.getFullYear()}-${String(effStart.getMonth() + 1).padStart(2, '0')}-${String(effStart.getDate()).padStart(2, '0')}`,
      effVn: formatDateVn(effStart),
      effShort: formatDateShortVn(effStart),
      effDayName: DAY_NAMES[effStart.getDay()] || '',
      daysLeft,
      endVn,
      endShort
    };
  }

  function getSwitchableTodaySession() {
    const pool = getSavedSessionsPool();
    const activeToday = findActiveTodaySession(pool) || _todayActiveFallbackSession;
    if (!activeToday || !activeToday.id) return null;
    const curId = getCurrentActiveSessionId();
    if (curId && activeToday.id === curId) return null;
    const d = getSessionEffDateObj(activeToday);
    return {
      id: activeToday.id,
      name: activeToday.name || 'TKB hiện hành',
      effShort: d ? formatDateShortVn(d) : ''
    };
  }

  function switchToSessionById(sessId) {
    if (!sessId) return;
    const sel = document.getElementById('selActiveSession');
    if (sel && Array.from(sel.options).some((o) => o.value === sessId)) {
      sel.value = sessId;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const bridge = global.__TKB_APP_BRIDGE__;
    if (bridge && typeof bridge.activateSavedSession === 'function') {
      bridge.activateSavedSession(sessId);
    }
  }

  function shouldIgnoreSubForFutureTkb() {
    const fut = getFutureTkbInfo(new Date());
    if (!fut.isFuture || !fut.effDate) return false;
    try {
      const rawStore = localStorage.getItem('tkb_tool_schedules_v2');
      if (!rawStore) return true;
      const subStore = JSON.parse(rawStore);
      const act = subStore && subStore.activeId && subStore.items ? subStore.items[subStore.activeId] : null;
      const subEff = parseEffDate(act && act.name);
      if (subEff && subEff.getTime() >= fut.effDate.getTime()) return false;
    } catch (_) {}
    return true;
  }

  function getDayRelationInWeek(d, now) {
    // d: 1 (Thứ 2) .. 6 (Thứ 7)
    const tkbRange = getFutureTkbInfo(now);
    if (tkbRange.isPast) return 'past';
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayDow = now.getDay(); // 0=CN, 1=T2..6=T7
    const daysFromMon = todayDow === 0 ? 6 : (todayDow - 1);
    const curMonday = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - daysFromMon);
    const curSunday = new Date(curMonday.getFullYear(), curMonday.getMonth(), curMonday.getDate() + 6);
    const effDate = parseSessionEffDate();

    // Nếu phiên TKB bắt đầu ở TUẦN TƯƠNG LAI (VD: TKB tuần sau từ 28/12 trong khi hôm nay là 25/12) -> chưa dạy tiết nào
    if (effDate && effDate.getTime() > curSunday.getTime()) {
      return 'future';
    }
    const dayDate = new Date(curMonday.getFullYear(), curMonday.getMonth(), curMonday.getDate() + (d - 1));
    // Nếu phiên TKB chỉ áp dụng từ giữa tuần (effDate > thứ đang xét) -> chưa áp dụng cho thứ đó
    if (effDate && effDate.getTime() > dayDate.getTime()) {
      return 'future';
    }
    if (todayDow === 0 || d < todayDow) return 'past';
    if (d === todayDow) return 'today';
    return 'future';
  }

  function buildTeacherDaySchedule(ctx, pinKey, dow, currentSlot, dayRel, opts) {
    // dayRel: 'past' | 'today' | 'future' (hỗ trợ cả boolean true='today', false='future')
    const rel = dayRel === true ? 'today' : (dayRel === false ? 'future' : (dayRel || 'future'));
    const ignoreSub = Boolean(opts && opts.ignoreSub);
    const info = resolveTeacherEntry(ctx, pinKey);
    const colIdx = findDayColIdx(ctx.gridSpec, dow);
    if (colIdx < 0) {
      return { code: info.code, displayName: info.displayName, total: 0, doneCount: 0, sang: [], chieu: [], sangMap: {}, chieuMap: {} };
    }
    const tt = global.FETParser.buildEntityTimetable(
      ctx.fetData,
      ctx.gridSpec,
      'teacher',
      info.code,
      ctx.resolver,
      { hideVirtualPeriods: ctx.hideVirtual }
    );
    const adjInfo = (!ignoreSub && typeof global.getSubstituteAdjustedTeacherCells === 'function')
      ? global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true })
      : null;
    const adjTeacherCells = (adjInfo && adjInfo.teacherCellsMap && adjInfo.teacherCellsMap.has(info.code))
      ? adjInfo.teacherCellsMap.get(info.code)
      : null;
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const sang = [];
    const chieu = [];
    const sangMap = {};
    const chieuMap = {};
    const allItems = [];
    let doneCount = 0;

    (ctx.gridSpec.sessions || []).forEach((sess, sIdx) => {
      const isAfternoon = stripVi(sess.key || sess.label || sess.title || '').includes('chieu')
        || stripVi(sess.key || '').includes('afternoon')
        || sIdx === 1;
      const targetArr = isAfternoon ? chieu : sang;
      const targetMap = isAfternoon ? chieuMap : sangMap;
      (sess.rows || []).forEach((row, rIdx) => {
        const entries = (adjTeacherCells && adjTeacherCells[sIdx] && adjTeacherCells[sIdx][rIdx])
          ? (adjTeacherCells[sIdx][rIdx][colIdx] || [])
          : ((tt.cells[sIdx] && tt.cells[sIdx][rIdx] && tt.cells[sIdx][rIdx][colIdx]) || []);
        if (!entries.length) return;
        const pMatch = String((row && (row.label || row.name)) || (rIdx + 1)).match(/(\d+)/);
        const pNum = pMatch ? Number(pMatch[1]) : (rIdx + 1);
        const pLabel = `T${pNum}`;
        const clsList = [];
        const subjList = [];
        let primaryClass = '';
        let changeTag = '';
        entries.forEach((en) => {
          if (Array.isArray(en.students)) {
            en.students.forEach((stName) => {
              const s = String(stName || '').trim();
              if (s) {
                if (!primaryClass) primaryClass = s;
                if (!clsList.includes(s)) clsList.push(s);
              }
            });
          }
          const subj = String(en.subject || en.rawSubject || '').trim();
          if (subj && !subjList.includes(subj)) subjList.push(subj);
          if (!changeTag && en.changeTag) changeTag = String(en.changeTag).trim();
        });
        const clsText = clsList.join('/') || 'Lớp';
        const subjText = subjList.join('/') || '';
        const timing = getPeriodStartEndMins(isAfternoon, pNum);
        let timeState = 'normal';
        if (rel === 'past') {
          timeState = 'past';
        } else if (rel === 'today') {
          const isNowMatch = Boolean(
            currentSlot &&
            currentSlot.countdownTone === 'live' &&
            currentSlot.period === `Tiết ${pNum}` &&
            ((!isAfternoon && currentSlot.session === 'Sáng') || (isAfternoon && currentSlot.session === 'Chiều'))
          );
          if (isNowMatch || (nowMins >= timing.start && nowMins < timing.end)) timeState = 'now';
          else if (nowMins >= timing.end) timeState = 'past';
        }
        if (timeState === 'past') doneCount++;
        const item = {
          pNum,
          pLabel,
          clsText,
          subjText,
          changeTag,
          text: subjText ? `${clsText} • ${subjText}` : clsText,
          primaryClass,
          startMins: timing.start,
          startHm: timing.startHm,
          timeState
        };
        targetArr.push(item);
        targetMap[pNum] = item;
        allItems.push(item);
      });
    });

    // Đánh dấu tiết sắp tới đầu tiên trong ngày hôm nay (viền xanh nổi bật)
    if (rel === 'today') {
      allItems.sort((a, b) => a.startMins - b.startMins);
      const nextItem = allItems.find((it) => it.timeState === 'normal' && it.startMins > nowMins);
      if (nextItem) nextItem.timeState = 'next';
    }

    return {
      code: info.code,
      displayName: info.displayName,
      total: sang.length + chieu.length,
      doneCount,
      sang,
      chieu,
      sangMap,
      chieuMap
    };
  }

  const CLASS_PIN_PREFIX = 'class:';

  function parsePinKey(raw) {
    const s = String(raw || '').trim();
    if (s.startsWith(CLASS_PIN_PREFIX)) {
      return { kind: 'class', code: s.slice(CLASS_PIN_PREFIX.length).trim() };
    }
    return { kind: 'teacher', code: s };
  }

  function buildShortTeacherLookup(ctx) {
    const map = new Map();
    const put = (full, shortCode) => {
      const f = String(full || '').trim();
      const s = String(shortCode || '').trim();
      if (!f || !s) return;
      map.set(f.toLowerCase(), s);
      map.set(stripVi(f), s);
    };
    const list = (ctx && Array.isArray(ctx.teachersList))
      ? ctx.teachersList
      : (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.getState === 'function'
          ? ((global.__TKB_APP_BRIDGE__.getState() || {}).teachersList || [])
          : []);
    list.forEach((t) => {
      if (t && t.name) {
        if (t.displayName) put(t.displayName, t.name);
        put(t.name, t.name);
      }
    });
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

  function compactShortTeacher(rawName, ctx) {
    const s = String(rawName || '').trim();
    if (!s) return '';
    try {
      const rev = buildShortTeacherLookup(ctx);
      const hit = rev.get(s.toLowerCase()) || rev.get(stripVi(s));
      if (hit) return hit;
    } catch (_) {}
    if (s.length <= 10 || s.includes('.')) return s;
    const parts = s.split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return s;
    const last = parts[parts.length - 1];
    const prev = parts[parts.length - 2];
    const prevNorm = stripVi(prev);
    if (parts.length >= 3 && (prevNorm === 'thi' || prevNorm === 'van')) {
      return `${parts[0][0]}.${last}`;
    }
    const two = `${prev} ${last}`;
    return two.length <= 10 ? two : `${prev[0]}.${last}`;
  }

  function resolveClassEntry(ctx, rawCode) {
    const q = stripVi(rawCode);
    const list = (ctx && Array.isArray(ctx.classesList)) ? ctx.classesList : [];
    const hit = list.find((c) => c && (c.name === rawCode || stripVi(c.name) === q || stripVi(c.displayName) === q));
    if (hit) return { code: hit.name, displayName: hit.displayName || hit.name };
    return { code: rawCode, displayName: rawCode };
  }

  function getClassDayAlerts(info, targetDow, opts) {
    const alerts = [];
    if (opts && opts.ignoreSub) return alerts;
    const dayKey = SUB_DAY_KEY_BY_DOW[targetDow] || '';
    if (!dayKey || !info) return alerts;
    const { plan } = loadActiveSubPlanAndAbsences();
    const clsNorm = stripVi(info.displayName || info.code);
    const seen = new Set();
    plan.forEach((p) => {
      const act = p && p.action ? p.action : null;
      if (!act) return;
      const actDay = String(act.day || (act.a && act.a.day) || '').trim().toUpperCase();
      if (actDay !== dayKey) return;
      const actCls = stripVi(act.className || (act.a && act.a.className) || '');
      if (!actCls || actCls !== clsNorm) return;
      const slotTxt = `${act.session ? act.session + ' ' : ''}${act.period ? 'T' + act.period : ''}`.trim();
      const msg = act.toTeacher
        ? `🔄 ${act.type === 'add' ? 'Học bù' : 'Dạy thay'} ${slotTxt}: ${compactShortTeacher(act.toTeacher)}`.trim()
        : `🔄 Đổi tiết ${slotTxt}`.trim();
      if (!seen.has(msg)) { seen.add(msg); alerts.push({ cls: 'is-sub', text: msg }); }
    });
    return alerts;
  }

  function buildClassDaySchedule(ctx, classCode, dow, currentSlot, dayRel, opts) {
    const rel = dayRel === true ? 'today' : (dayRel === false ? 'future' : (dayRel || 'future'));
    const ignoreSub = Boolean(opts && opts.ignoreSub);
    const info = resolveClassEntry(ctx, classCode);
    const colIdx = findDayColIdx(ctx.gridSpec, dow);
    if (colIdx < 0) {
      return { kind: 'class', code: info.code, displayName: info.displayName, total: 0, doneCount: 0, sang: [], chieu: [], sangMap: {}, chieuMap: {} };
    }
    const tt = global.FETParser.buildEntityTimetable(
      ctx.fetData,
      ctx.gridSpec,
      'class',
      info.code,
      ctx.resolver,
      { hideVirtualPeriods: ctx.hideVirtual }
    );
    const adjInfo = (!ignoreSub && typeof global.getSubstituteAdjustedTeacherCells === 'function')
      ? global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true })
      : null;
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const sang = [];
    const chieu = [];
    const sangMap = {};
    const chieuMap = {};
    const allItems = [];
    let doneCount = 0;

    (ctx.gridSpec.sessions || []).forEach((sess, sIdx) => {
      const isAfternoon = stripVi(sess.key || sess.label || sess.title || '').includes('chieu')
        || stripVi(sess.key || '').includes('afternoon')
        || sIdx === 1;
      const targetArr = isAfternoon ? chieu : sang;
      const targetMap = isAfternoon ? chieuMap : sangMap;
      (sess.rows || []).forEach((row, rIdx) => {
        let entries = null;
        if (adjInfo && adjInfo.classCellsMap) {
          const k1 = String(info.displayName || info.code || '').trim().toLowerCase();
          const k2 = String(info.code || '').trim().toLowerCase();
          const cg = adjInfo.classCellsMap.get(k1) || adjInfo.classCellsMap.get(k2);
          if (cg && cg[sIdx] && cg[sIdx][rIdx]) entries = cg[sIdx][rIdx][colIdx];
        }
        if (!entries) {
          entries = (tt.cells[sIdx] && tt.cells[sIdx][rIdx] && tt.cells[sIdx][rIdx][colIdx]) || [];
        }
        if (!entries.length) return;
        const pMatch = String((row && (row.label || row.name)) || (rIdx + 1)).match(/(\d+)/);
        const pNum = pMatch ? Number(pMatch[1]) : (rIdx + 1);
        const pLabel = `T${pNum}`;
        const subjList = [];
        const teaList = [];
        let primaryTeacher = '';
        let changeTag = '';
        entries.forEach((en) => {
          const subj = String(en.subject || en.rawSubject || '').trim();
          if (subj && !subjList.includes(subj)) subjList.push(subj);
          if (!changeTag && en.changeTag) changeTag = String(en.changeTag).trim();
          if (Array.isArray(en.teachers)) {
            en.teachers.forEach((tn) => {
              const s = String(tn || '').trim();
              if (s) {
                if (!primaryTeacher) primaryTeacher = s;
                const sh = compactShortTeacher(s, ctx);
                if (!teaList.includes(sh)) teaList.push(sh);
              }
            });
          }
        });
        const rawSubj = subjList.join('/') || 'Học';
        const teaText = teaList.join('/');
        const timing = getPeriodStartEndMins(isAfternoon, pNum);
        let timeState = 'normal';
        if (rel === 'past') {
          timeState = 'past';
        } else if (rel === 'today') {
          const isNowMatch = Boolean(
            currentSlot &&
            currentSlot.countdownTone === 'live' &&
            currentSlot.period === `Tiết ${pNum}` &&
            ((!isAfternoon && currentSlot.session === 'Sáng') || (isAfternoon && currentSlot.session === 'Chiều'))
          );
          if (isNowMatch || (nowMins >= timing.start && nowMins < timing.end)) timeState = 'now';
          else if (nowMins >= timing.end) timeState = 'past';
        }
        if (timeState === 'past') doneCount++;
        const item = {
          pNum,
          pLabel,
          clsText: formatCompactSubj(rawSubj),
          subjText: teaText || '—',
          colorSubj: rawSubj,
          changeTag,
          text: teaText ? `${formatCompactSubj(rawSubj)} • ${teaText}` : formatCompactSubj(rawSubj),
          primaryClass: info.code,
          primaryTeacher,
          startMins: timing.start,
          startHm: timing.startHm,
          timeState
        };
        targetArr.push(item);
        targetMap[pNum] = item;
        allItems.push(item);
      });
    });

    if (rel === 'today') {
      allItems.sort((a, b) => a.startMins - b.startMins);
      const nextItem = allItems.find((it) => it.timeState === 'normal' && it.startMins > nowMins);
      if (nextItem) nextItem.timeState = 'next';
    }

    return {
      kind: 'class',
      code: info.code,
      displayName: info.displayName,
      total: sang.length + chieu.length,
      doneCount,
      sang,
      chieu,
      sangMap,
      chieuMap
    };
  }

  function parseExamDateYmd(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    let m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    m = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    m = s.match(/(\d{1,2})[-/](\d{1,2})/);
    if (m) return new Date(new Date().getFullYear(), Number(m[2]) - 1, Number(m[1]));
    return null;
  }

  function sameCalendarDay(a, b) {
    return a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function parseExamHmMins(str) {
    if (!str) return null;
    const matches = String(str).match(/\d{1,2}\s*[:hH]\s*\d{2}/g);
    if (!matches || !matches.length) return null;
    const last = matches[matches.length - 1];
    const m = last.match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
    if (!m) return null;
    const h = parseInt(m[1], 10);
    const mi = parseInt(m[2], 10);
    if (Number.isNaN(h) || Number.isNaN(mi) || h > 23 || mi > 59) return null;
    return h * 60 + mi;
  }

  function getExamSlotEndMins(slot) {
    const ends = [];
    const pushEnd = (v) => {
      const m = parseExamHmMins(v);
      if (m !== null) ends.push(m);
    };
    if (slot) {
      pushEnd(slot.workEnd || slot.timeEnd || slot.collectTime || slot.endTime);
      if (slot.time && /[-–]/.test(String(slot.time))) pushEnd(slot.time);
      if (Array.isArray(slot.subExams)) {
        slot.subExams.forEach((se) => {
          if (!se) return;
          pushEnd(se.collectTime || se.endTime || se.workEnd || se.timeEnd);
          if (se.time && /[-–]/.test(String(se.time))) pushEnd(se.time);
        });
      }
    }
    if (ends.length) return Math.max(...ends);
    const sessNorm = stripVi((slot && slot.session) || '').toLowerCase();
    if (sessNorm.includes('sang')) return 11 * 60 + 45;
    if (sessNorm.includes('chieu')) return 17 * 60 + 30;
    if (sessNorm.includes('toi')) return 21 * 60 + 30;
    return 23 * 60 + 59;
  }

  function isExamSlotFinished(slot, now) {
    const dt = now instanceof Date ? now : new Date();
    const d = parseExamDateYmd(slot && slot.date);
    if (!d) return false;
    const today = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const diffDays = Math.round((d.getTime() - today.getTime()) / 86400000);
    if (diffDays < 0) return true;
    if (diffDays > 0) return false;
    const nowMins = dt.getHours() * 60 + dt.getMinutes();
    return nowMins >= getExamSlotEndMins(slot);
  }

  function getUpcomingExamSlots() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const out = [];
    const seen = new Set();
    [PROC_KEY_TKB, PROC_KEY_INDEP].forEach((k) => {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) return;
        const st = JSON.parse(raw);
        if (!st || !Array.isArray(st.slots)) return;
        const asgs = st.assignments || {};
        st.slots.forEach((slot) => {
          if (!slot) return;
          const d = parseExamDateYmd(slot.date);
          if (!d) return;
          const diffDays = Math.round((d.getTime() - today.getTime()) / 86400000);
          if (diffDays < 0 || diffDays > 7) return;
          if (isExamSlotFinished(slot, now)) return;
          const isToday = diffDays === 0;
          const isTomorrow = diffDays === 1;
          const dd = String(d.getDate()).padStart(2, '0');
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dateLabel = `${dd}/${mm}/${d.getFullYear()}`;
          const sig = `${slot.date}|${slot.session || ''}|${slot.subject || slot.name || ''}`;
          if (seen.has(sig)) return;
          seen.add(sig);
          const asg = asgs[slot.id] || null;
          let roomCnt = Number(slot.roomCount) || 0;
          if (asg && asg.rooms && Object.keys(asg.rooms).length > 0) roomCnt = Object.keys(asg.rooms).length;
          else if (asg && Array.isArray(asg.subExams)) {
            asg.subExams.forEach((se) => {
              const c = se && se.rooms ? Object.keys(se.rooms).length : 0;
              if (c > roomCnt) roomCnt = c;
            });
          }
          const ws = String(slot.workStart || slot.timeStart || '').trim();
          const we = String(slot.workEnd || slot.timeEnd || '').trim();
          const timeRange = (ws && we) ? `${ws}–${we}` : (ws || we || '');
          const sessNorm = stripVi(slot.session || '').toLowerCase();
          const sessRank = sessNorm.includes('sang') ? 0 : (sessNorm.includes('chieu') ? 1 : (sessNorm.includes('toi') ? 2 : 3));
          const firstTimeStr = ws || String(slot.time || (Array.isArray(slot.subExams) && slot.subExams[0] ? (slot.subExams[0].startTime || slot.subExams[0].time || '') : '') || '');
          const hmMatch = firstTimeStr.match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
          const startMins = hmMatch ? (parseInt(hmMatch[1], 10) * 60 + parseInt(hmMatch[2], 10)) : 9999;
          const startHm = hmMatch ? `${String(parseInt(hmMatch[1], 10)).padStart(2, '0')}:${hmMatch[2]}` : '';
          out.push({
            slot,
            state: st,
            asg,
            isToday,
            isTomorrow,
            dateTs: d.getTime(),
            sessRank,
            startMins,
            startHm,
            dateLabel,
            title: slot.subject || slot.name || 'Buổi thi',
            session: slot.session || '',
            timeRange,
            roomCnt
          });
        });
      } catch (_) {}
    });
    out.sort((a, b) => ((a.dateTs || 0) - (b.dateTs || 0)) || (a.sessRank - b.sessRank) || (a.startMins - b.startMins));
    return out;
  }

  function namesMatchTeacher(rawName, info) {
    const a = stripVi(rawName);
    if (!a || !info) return false;
    const c = stripVi(info.code);
    const d = stripVi(info.displayName);
    if ((c && a === c) || (d && a === d)) return true;
    try {
      const rev = buildShortTeacherLookup();
      const shortA = stripVi(rev.get(a) || '');
      if (shortA && c && shortA === c) return true;
    } catch (_) {}
    if (d && a.includes(' ') && a.length >= 5) {
      const wbA = new RegExp(`(?:^|\\s)${escapeRegExpStr(a)}(?:$|\\s)`);
      if (wbA.test(d)) return true;
    }
    return false;
  }

  const SYNCED_BAOGIANG_KEY = 'fet_baogiang_sync_v1';

  function loadSyncedBaoGiang() {
    try {
      const raw = localStorage.getItem(SYNCED_BAOGIANG_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return (parsed && parsed.teachers && typeof parsed.teachers === 'object') ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function findSyncedBaoGiangTeacher(code, dispName) {
    const data = loadSyncedBaoGiang();
    if (!data || !data.teachers) return null;
    const keys = Object.keys(data.teachers);
    if (!keys.length) return null;
    const nCode = stripVi(code);
    const nDisp = stripVi(dispName);
    for (let i = 0; i < keys.length; i++) {
      const t = data.teachers[keys[i]];
      if (!t) continue;
      const tc = stripVi(t.code || keys[i]);
      const tf = stripVi(t.fullName || '');
      if ((nCode && (tc === nCode || tf === nCode)) || (nDisp && (tc === nDisp || tf === nDisp))) {
        return t;
      }
    }
    return null;
  }

  function pickBaoGiangWeek(teacherRec, targetDate, opts) {
    const strict = Boolean(opts && opts.strict);
    if (!teacherRec || !teacherRec.weeks || typeof teacherRec.weeks !== 'object') return null;
    const wkList = Object.values(teacherRec.weeks)
      .filter((w) => w && Array.isArray(w.rows) && w.rows.length > 0)
      .sort((a, b) => Number(a.weekNum || 0) - Number(b.weekNum || 0));
    if (!wkList.length) return null;

    // Ưu tiên khớp CHÍNH XÁC theo phiên TKB đang mở:
    // - Nếu đang mở TKB tuần tương lai (isFuture) hoặc tuần cũ (isPast) -> lấy đúng tuần theo effIso của phiên TKB đang mở
    // - Nếu đang mở TKB hiện hành -> lấy theo targetDate (tIso) để tự nhảy sang tuần mới khi 1 phiên TKB dùng nhiều tuần, fallback effIso
    const dt = targetDate instanceof Date ? targetDate : new Date();
    const tIso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const effInfo = getFutureTkbInfo(dt);
    const effIso = (effInfo && effInfo.effIso) ? effInfo.effIso : '';
    const primaryIso = (effInfo && (effInfo.isFuture || effInfo.isPast) && effIso) ? effIso : tIso;

    const hitByPrimary = wkList.find((w) => w.startDate && w.endDate && primaryIso >= w.startDate && primaryIso <= w.endDate);
    if (hitByPrimary) return hitByPrimary;

    if (effIso && effIso !== primaryIso) {
      const hitByEff = wkList.find((w) => w.startDate && w.endDate && effIso >= w.startDate && effIso <= w.endDate);
      if (hitByEff) return hitByEff;
    }

    // Fallback theo số tuần từ tên phiên TKB (VD: "TKB lan 19")
    const sessLbl = getActiveSessionLabel();
    const mWk = String(sessLbl || '').match(/(?:tuần|tuan|lan|lần)\s*(\d+)/i);
    if (mWk) {
      const wn = Number(mWk[1]);
      const hitWk = wkList.find((w) => Number(w.weekNum) === wn);
      if (hitWk) return hitWk;
      if (strict) return null;
    }

    if (strict) {
      const hitByToday = wkList.find((w) => w.startDate && w.endDate && tIso >= w.startDate && tIso <= w.endDate);
      return hitByToday || null;
    }
    return wkList[wkList.length - 1];
  }

  function buildInlineBaoGiangDayHtml(code, dispName, targetDate, dayLabel) {
    const tRec = findSyncedBaoGiangTeacher(code, dispName);
    if (!tRec) return { hasAny: false, html: '' };
    const wkRec = pickBaoGiangWeek(tRec, targetDate, { strict: true });
    if (!wkRec) return { hasAny: true, html: '' };
    const dow = (targetDate instanceof Date ? targetDate : new Date()).getDay();
    const dayIdx = dow >= 1 && dow <= 6 ? (dow - 1) : -1;
    const dayRows = dayIdx >= 0 ? wkRec.rows.filter((r) => Number(r.d) === dayIdx) : [];
    if (!dayRows.length) return { hasAny: true, html: '' };

    const renderInlineGroup = (grpRows, isAft) => {
      if (!grpRows.length) return '';
      const hdrCls = isAft ? 'is-aft' : 'is-morn';
      const hdrTxt = isAft ? `🌤️ Buổi Chiều (${grpRows.length} tiết)` : `☀️ Buổi Sáng (${grpRows.length} tiết)`;
      const rowsHtml = grpRows.map((r) => {
        const kindCls = r.k === 'cdht' ? 'is-cdht' : (r.k === 'ontn' ? 'is-ontn' : 'is-ck');
        const kindTxt = r.k === 'cdht' ? 'CĐHT' : (r.k === 'ontn' ? 'Ôn TN' : 'Chính');
        const ppctTxt = r.n ? `Tiết ${r.n}` : '';
        const lessonTxt = r.l || '(Chưa có tên bài)';
        return `
          <div class="thc-bg-row">
            <div class="thc-bg-left">
              <span class="thc-bg-slot ${hdrCls}">Tiết ${r.p}</span>
              <span class="thc-bg-cls">${escapeHtml(r.c)}</span>
            </div>
            <div class="thc-bg-right">
              <div class="thc-bg-meta">
                <span class="thc-bg-kind ${kindCls}">${kindTxt}</span>
                ${ppctTxt ? `<span class="thc-bg-ppct">${escapeHtml(ppctTxt)}</span>` : ''}
              </div>
              <div class="thc-bg-lesson">${escapeHtml(lessonTxt)}</div>
            </div>
          </div>
        `;
      }).join('');
      return `<div class="thc-bg-sess ${hdrCls}"><div class="thc-bg-sess-hd ${hdrCls}">${hdrTxt}</div><div class="thc-bg-sess-rows">${rowsHtml}</div></div>`;
    };
    const mornRows = dayRows.filter((r) => r.s !== 'C');
    const aftRows = dayRows.filter((r) => r.s === 'C');
    const itemsHtml = `${renderInlineGroup(mornRows, false)}${renderInlineGroup(aftRows, true)}`;

    return {
      hasAny: true,
      html: `
        <div class="thc-bg-box">
          <div class="thc-bg-head">
            <span>📋 Báo giảng ${escapeHtml(dayLabel || '')} • Tuần ${wkRec.weekNum}</span>
            <button type="button" class="thc-bg-more-btn" data-open-bg="${escapeHtml(code)}" data-bg-name="${escapeHtml(dispName)}">Cả tuần ›</button>
          </div>
          <div class="thc-bg-list">${itemsHtml}</div>
        </div>
      `
    };
  }

  function openTeacherBaoGiangModal(code, dispName) {
    const old = document.getElementById('thcBaoGiangBackdrop');
    if (old) old.remove();
    const tRec = findSyncedBaoGiangTeacher(code, dispName);
    if (!tRec) {
      notifyUser('Chưa có dữ liệu Báo giảng đồng bộ từ Tiến độ Giảng dạy cho giáo viên này.', 'Báo giảng', 'warn');
      return;
    }
    const wkList = Object.values(tRec.weeks || {})
      .filter((w) => w && Array.isArray(w.rows) && w.rows.length > 0)
      .sort((a, b) => Number(b.weekNum || 0) - Number(a.weekNum || 0));
    if (!wkList.length) return;
    const defWk = pickBaoGiangWeek(tRec, new Date()) || wkList[0];
    let curWkNum = Number(defWk.weekNum);

    const backdrop = document.createElement('div');
    backdrop.id = 'thcBaoGiangBackdrop';
    backdrop.className = 'thc-personal-modal';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10180;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;';

    const DAY_SHORT = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    let curImgLayout = 'card';
    try {
      const savedLay = localStorage.getItem('fet_bg_img_layout_v1');
      if (savedLay === 'table' || savedLay === 'card') curImgLayout = savedLay;
    } catch (_) {}

    const renderBaoGiangWeekCanvas = (teaName, wkRecObj, byDayMap, layoutMode) => {
      const fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      const measCvs = document.createElement('canvas');
      const mCtx = measCvs.getContext('2d');
      const wrapLines = (txt, maxW, font) => {
        mCtx.font = font;
        const words = String(txt || '').split(/\s+/).filter(Boolean);
        if (!words.length) return ['(Chưa có tên bài)'];
        const lines = [];
        let cur = words[0];
        for (let i = 1; i < words.length; i++) {
          const test = cur + ' ' + words[i];
          if (mCtx.measureText(test).width <= maxW) cur = test;
          else { lines.push(cur); cur = words[i]; }
        }
        lines.push(cur);
        return lines;
      };
      const drawRR = (ctx, x, y, w, h, r) => {
        const rad = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.arcTo(x + w, y, x + w, y + h, rad);
        ctx.arcTo(x + w, y + h, x, y + h, rad);
        ctx.arcTo(x, y + h, x, y, rad);
        ctx.arcTo(x, y, x + w, y, rad);
        ctx.closePath();
      };

      const dayKeys = Array.from(byDayMap.keys()).sort((a, b) => a - b);
      const totalRowsCount = (wkRecObj.rows || []).length;
      const dateSpan = (wkRecObj.startDate && wkRecObj.endDate)
        ? ` • ${wkRecObj.startDate.split('-').reverse().join('/')} – ${wkRecObj.endDate.split('-').reverse().join('/')}`
        : '';

      // MẪU 2: BẢNG KẺ Ô NGANG CHUẨN SỔ BÁO GIẢNG (1800px)
      if (layoutMode === 'table') {
        const W = 1800;
        const PAD = 30;
        const TBL_W = W - PAD * 2;
        const cols = [
          { key: 'day', label: 'Thứ', w: 145 },
          { key: 'sess', label: 'Buổi', w: 115 },
          { key: 'per', label: 'Tiết', w: 95 },
          { key: 'cls', label: 'Lớp', w: 115 },
          { key: 'kind', label: 'Phân loại', w: 125 },
          { key: 'ppct', label: 'PPCT', w: 130 },
          { key: 'lesson', label: 'Tên bài dạy', w: TBL_W - 725 }
        ];
        const rowFont = `500 20px ${fontFamily}`;
        const flatRows = [];
        dayKeys.forEach((d) => {
          const rows = byDayMap.get(d) || [];
          const sorted = [...rows.filter((r) => r.s !== 'C'), ...rows.filter((r) => r.s === 'C')];
          sorted.forEach((r, idx) => {
            const txt = `${r.l || '(Chưa có tên bài)'}${r.nt ? ` (${r.nt})` : ''}`;
            const lines = wrapLines(txt, cols[6].w - 28, rowFont);
            const h = Math.max(46, lines.length * 26 + 18);
            flatRows.push({ r, lines, h, isFirstOfDay: idx === 0, dayIdx: d });
          });
        });

        const headerH = 128;
        const thH = 48;
        const bodyH = flatRows.reduce((s, x) => s + x.h, 0);
        const totalH = PAD + headerH + 18 + thH + bodyH + 42;
        const cvs = document.createElement('canvas');
        cvs.width = W;
        cvs.height = totalH;
        const ctx = cvs.getContext('2d');

        ctx.fillStyle = '#edf3fb';
        ctx.fillRect(0, 0, W, totalH);

        const hg = ctx.createLinearGradient(PAD, PAD, W - PAD, PAD + headerH);
        hg.addColorStop(0, '#1e40af');
        hg.addColorStop(0.6, '#2563eb');
        hg.addColorStop(1, '#3b82f6');
        drawRR(ctx, PAD, PAD, TBL_W, headerH, 16);
        ctx.fillStyle = hg;
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = `600 18px ${fontFamily}`;
        ctx.fillText('SỞ GD&ĐT PHÚ THỌ • TRƯỜNG THPT SÁNG SƠN', PAD + 26, PAD + 16);

        ctx.fillStyle = '#ffffff';
        ctx.font = `700 32px ${fontFamily}`;
        ctx.fillText(`LỊCH BÁO GIẢNG TUẦN ${wkRecObj.weekNum}`, PAD + 26, PAD + 44);

        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.font = `600 20px ${fontFamily}`;
        ctx.fillText(`Giáo viên: ${teaName} • ${totalRowsCount} tiết${dateSpan}`, PAD + 26, PAD + 88);

        const tblY = PAD + headerH + 18;
        drawRR(ctx, PAD, tblY, TBL_W, thH + bodyH, 12);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.save();
        drawRR(ctx, PAD, tblY, TBL_W, thH, 12);
        ctx.clip();
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(PAD, tblY, TBL_W, thH);
        ctx.restore();

        let cx = PAD;
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 19px ${fontFamily}`;
        ctx.textBaseline = 'middle';
        cols.forEach((col, ci) => {
          ctx.textAlign = col.key === 'lesson' ? 'left' : 'center';
          ctx.fillText(col.label, col.key === 'lesson' ? cx + 16 : cx + col.w / 2, tblY + thH / 2);
          if (ci > 0) {
            ctx.strokeStyle = 'rgba(255,255,255,0.28)';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(cx, tblY); ctx.lineTo(cx, tblY + thH); ctx.stroke();
          }
          cx += col.w;
        });

        let ry = tblY + thH;
        const daySpanY = new Map();
        let scanY = ry;
        flatRows.forEach((fr) => {
          if (!daySpanY.has(fr.dayIdx)) daySpanY.set(fr.dayIdx, { y: scanY, h: 0 });
          daySpanY.get(fr.dayIdx).h += fr.h;
          scanY += fr.h;
        });

        flatRows.forEach((fr, idx) => {
          const r = fr.r;
          const isAft = r.s === 'C';
          if (isAft) {
            ctx.fillStyle = '#fff7ed';
            ctx.fillRect(PAD + cols[0].w, ry, TBL_W - cols[0].w, fr.h);
          } else if (idx % 2 === 1) {
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(PAD + cols[0].w, ry, TBL_W - cols[0].w, fr.h);
          }
          if (idx > 0) {
            ctx.strokeStyle = fr.isFirstOfDay ? '#64748b' : '#e2e8f0';
            ctx.lineWidth = fr.isFirstOfDay ? 1.8 : 1;
            ctx.beginPath();
            ctx.moveTo(fr.isFirstOfDay ? PAD : PAD + cols[0].w, ry);
            ctx.lineTo(PAD + TBL_W, ry);
            ctx.stroke();
          }

          let x = PAD + cols[0].w;
          const midY = ry + fr.h / 2;

          drawRR(ctx, x + 12, midY - 14, cols[1].w - 24, 28, 7);
          ctx.fillStyle = isAft ? '#ffedd5' : '#dbeafe';
          ctx.fill();
          ctx.fillStyle = isAft ? '#c2410c' : '#1d4ed8';
          ctx.font = `700 17px ${fontFamily}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isAft ? 'Chiều' : 'Sáng', x + cols[1].w / 2, midY);
          x += cols[1].w;

          ctx.fillStyle = '#0f172a';
          ctx.font = `700 19px ${fontFamily}`;
          ctx.fillText(`Tiết ${r.p}`, x + cols[2].w / 2, midY);
          x += cols[2].w;

          ctx.fillStyle = '#1e3a8a';
          ctx.font = `700 19px ${fontFamily}`;
          ctx.fillText(String(r.c || ''), x + cols[3].w / 2, midY);
          x += cols[3].w;

          const kBg = r.k === 'cdht' ? '#fef3c7' : (r.k === 'ontn' ? '#f3e8ff' : '#dcfce7');
          const kFg = r.k === 'cdht' ? '#92400e' : (r.k === 'ontn' ? '#6b21a8' : '#166534');
          const kLbl = r.k === 'cdht' ? 'CĐHT' : (r.k === 'ontn' ? 'Ôn TN' : 'Chính');
          drawRR(ctx, x + 16, midY - 13, cols[4].w - 32, 26, 13);
          ctx.fillStyle = kBg;
          ctx.fill();
          ctx.fillStyle = kFg;
          ctx.font = `700 16px ${fontFamily}`;
          ctx.fillText(kLbl, x + cols[4].w / 2, midY);
          x += cols[4].w;

          ctx.fillStyle = '#2563eb';
          ctx.font = `700 18px ${fontFamily}`;
          ctx.fillText(r.n ? `Tiết ${r.n}${r.t ? `/${r.t}` : ''}` : '—', x + cols[5].w / 2, midY);
          x += cols[5].w;

          ctx.fillStyle = '#1e293b';
          ctx.font = rowFont;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          const textBlockH = fr.lines.length * 26;
          const startY = ry + (fr.h - textBlockH) / 2;
          fr.lines.forEach((ln, li) => ctx.fillText(ln, x + 16, startY + li * 26));
          ry += fr.h;
        });

        daySpanY.forEach((span, dIdx) => {
          ctx.fillStyle = dIdx % 2 === 0 ? '#eff6ff' : '#f8fafc';
          ctx.fillRect(PAD + 1, span.y + 1, cols[0].w - 2, span.h - 2);
          ctx.fillStyle = '#1e3a8a';
          ctx.font = `700 20px ${fontFamily}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(DAY_SHORT[dIdx] || `Thứ ${dIdx + 2}`, PAD + cols[0].w / 2, span.y + span.h / 2);
        });

        let vx = PAD;
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        cols.forEach((col, ci) => {
          if (ci > 0) {
            ctx.beginPath(); ctx.moveTo(vx, tblY + thH); ctx.lineTo(vx, tblY + thH + bodyH); ctx.stroke();
          }
          vx += col.w;
        });

        ctx.fillStyle = '#64748b';
        ctx.font = `600 16px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TKB All-in-One • Trường THPT Sáng Sơn', W / 2, totalH - 20);
        return cvs;
      }

      // MẪU 1: DẠNG THẺ — TỰ ĐỘNG 2 CỘT CÂN BẰNG (1600px) KHI DẠY NHIỀU (>= 4 NGÀY HOẶC >= 12 TIẾT), 1 CỘT (1080px) KHI ÍT
      const useTwoCol = dayKeys.length >= 4 || totalRowsCount >= 12;
      const W = useTwoCol ? 1600 : 1080;
      const PAD = useTwoCol ? 32 : 34;
      const GAP = 22;
      const COL_W = useTwoCol ? Math.floor((W - PAD * 2 - GAP) / 2) : (W - PAD * 2);
      const lessonFont = useTwoCol ? `500 20px ${fontFamily}` : `500 22px ${fontFamily}`;
      const lineStep = useTwoCol ? 26 : 30;
      const leftColOffset = useTwoCol ? 116 : 136;
      const lessonMaxW = COL_W - leftColOffset - 24;

      const layoutDays = dayKeys.map((d) => {
        const rows = byDayMap.get(d) || [];
        const buildGrp = (gRows, isAft) => gRows.map((r) => {
          const txt = `${r.l || '(Chưa có tên bài)'}${r.nt ? ` (${r.nt})` : ''}`;
          const lines = wrapLines(txt, lessonMaxW, lessonFont);
          const rowH = useTwoCol
            ? Math.max(66, 32 + lines.length * lineStep + 10)
            : Math.max(76, 36 + lines.length * lineStep + 12);
          return { r, isAft, lines, rowH };
        });
        const mItems = buildGrp(rows.filter((r) => r.s !== 'C'), false);
        const aItems = buildGrp(rows.filter((r) => r.s === 'C'), true);
        let bodyH = useTwoCol ? 14 : 18;
        const sessH = useTwoCol ? 36 : 42;
        const sessGap = useTwoCol ? 10 : 14;
        if (mItems.length) bodyH += sessH + mItems.reduce((s, x) => s + x.rowH, 0) + (aItems.length ? sessGap : 0);
        if (aItems.length) bodyH += sessH + aItems.reduce((s, x) => s + x.rowH, 0);
        bodyH += useTwoCol ? 8 : 10;
        const dayHeadH = useTwoCol ? 48 : 54;
        return { d, count: rows.length, mItems, aItems, cardH: dayHeadH + bodyH, dayHeadH };
      });

      let colGroups = [layoutDays];
      if (useTwoCol && layoutDays.length >= 2) {
        let bestSplit = Math.ceil(layoutDays.length / 2);
        let bestDiff = Infinity;
        for (let sp = 1; sp < layoutDays.length; sp++) {
          const hL = layoutDays.slice(0, sp).reduce((s, x) => s + x.cardH + 16, 0);
          const hR = layoutDays.slice(sp).reduce((s, x) => s + x.cardH + 16, 0);
          const diff = Math.abs(hL - hR);
          if (diff < bestDiff) { bestDiff = diff; bestSplit = sp; }
        }
        colGroups = [layoutDays.slice(0, bestSplit), layoutDays.slice(bestSplit)];
      }
      const cardGap = useTwoCol ? 16 : 18;
      const maxColH = Math.max(...colGroups.map((g) => g.reduce((s, x) => s + x.cardH + cardGap, 0)));
      const headerH = useTwoCol ? 136 : 152;
      const totalH = PAD + headerH + 20 + maxColH + 38;
      const cvs = document.createElement('canvas');
      cvs.width = W;
      cvs.height = totalH;
      const ctx = cvs.getContext('2d');

      ctx.fillStyle = '#edf3fb';
      ctx.fillRect(0, 0, W, totalH);

      const hg = ctx.createLinearGradient(PAD, PAD, W - PAD, PAD + headerH);
      hg.addColorStop(0, '#1e40af');
      hg.addColorStop(0.6, '#2563eb');
      hg.addColorStop(1, '#3b82f6');
      drawRR(ctx, PAD, PAD, W - PAD * 2, headerH, 18);
      ctx.fillStyle = hg;
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = `600 18px ${fontFamily}`;
      ctx.fillText('SỞ GD&ĐT PHÚ THỌ • TRƯỜNG THPT SÁNG SƠN', PAD + 26, PAD + 18);

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${useTwoCol ? 32 : 34}px ${fontFamily}`;
      ctx.fillText(`LỊCH BÁO GIẢNG TUẦN ${wkRecObj.weekNum}`, PAD + 26, PAD + (useTwoCol ? 48 : 52));

      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.font = `600 ${useTwoCol ? 21 : 22}px ${fontFamily}`;
      ctx.fillText(`Giáo viên: ${teaName} • ${totalRowsCount} tiết${dateSpan}`, PAD + 26, PAD + (useTwoCol ? 94 : 102));

      const drawColumn = (days, colX) => {
        let y = PAD + headerH + 20;
        days.forEach((dayBlk) => {
          const dh = dayBlk.dayHeadH;
          drawRR(ctx, colX, y, COL_W, dayBlk.cardH, 14);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.save();
          drawRR(ctx, colX, y, COL_W, dh, 14);
          ctx.clip();
          const dg = ctx.createLinearGradient(colX, y, colX + COL_W, y);
          dg.addColorStop(0, '#1e40af');
          dg.addColorStop(0.65, '#2563eb');
          dg.addColorStop(1, '#3b82f6');
          ctx.fillStyle = dg;
          ctx.fillRect(colX, y, COL_W, dh);
          ctx.restore();

          ctx.fillStyle = '#ffffff';
          ctx.font = `700 ${useTwoCol ? 22 : 23}px ${fontFamily}`;
          ctx.textBaseline = 'middle';
          ctx.fillText(DAY_SHORT[dayBlk.d] || `Thứ ${dayBlk.d + 2}`, colX + 18, y + dh / 2);
          ctx.textAlign = 'right';
          ctx.font = `700 ${useTwoCol ? 18 : 19}px ${fontFamily}`;
          ctx.fillText(`${dayBlk.count} tiết`, colX + COL_W - 18, y + dh / 2);
          ctx.textAlign = 'left';

          let cy = y + dh + (useTwoCol ? 12 : 14);
          const drawSess = (items, isAft) => {
            if (!items.length) return;
            const sh = useTwoCol ? 30 : 34;
            drawRR(ctx, colX + 14, cy, COL_W - 28, sh, 7);
            ctx.fillStyle = isAft ? '#fff7ed' : '#eff6ff';
            ctx.fill();
            ctx.fillStyle = isAft ? '#f97316' : '#3b82f6';
            ctx.fillRect(colX + 14, cy, 5, sh);
            ctx.fillStyle = isAft ? '#c2410c' : '#1d4ed8';
            ctx.font = `700 ${useTwoCol ? 17 : 19}px ${fontFamily}`;
            ctx.textBaseline = 'middle';
            ctx.fillText(`${isAft ? 'Buổi Chiều' : 'Buổi Sáng'} (${items.length} tiết)`, colX + 28, cy + sh / 2);
            cy += useTwoCol ? 36 : 42;

            items.forEach((it, idx) => {
              const r = it.r;
              const pillW = useTwoCol ? 86 : 98;
              const pillH = useTwoCol ? 26 : 30;
              const pillX = colX + (useTwoCol ? 16 : 20);
              drawRR(ctx, pillX, cy + 2, pillW, pillH, 7);
              ctx.fillStyle = isAft ? '#ffedd5' : '#dbeafe';
              ctx.fill();
              ctx.fillStyle = isAft ? '#c2410c' : '#1d4ed8';
              ctx.font = `700 ${useTwoCol ? 16 : 18}px ${fontFamily}`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`Tiết ${r.p}`, pillX + pillW / 2, cy + 2 + pillH / 2);

              ctx.fillStyle = '#0f172a';
              ctx.font = `700 ${useTwoCol ? 18 : 20}px ${fontFamily}`;
              ctx.fillText(String(r.c || ''), pillX + pillW / 2, cy + (useTwoCol ? 44 : 50));
              ctx.textAlign = 'left';

              const rx = colX + leftColOffset;
              const kBg = r.k === 'cdht' ? '#fef3c7' : (r.k === 'ontn' ? '#f3e8ff' : '#dcfce7');
              const kFg = r.k === 'cdht' ? '#92400e' : (r.k === 'ontn' ? '#6b21a8' : '#166534');
              const kLbl = r.k === 'cdht' ? 'CĐHT' : (r.k === 'ontn' ? 'Ôn TN' : 'Chính');
              ctx.font = `700 ${useTwoCol ? 15 : 17}px ${fontFamily}`;
              const kw = Math.ceil(ctx.measureText(kLbl).width) + 18;
              const kh = useTwoCol ? 24 : 26;
              drawRR(ctx, rx, cy + 2, kw, kh, 12);
              ctx.fillStyle = kBg;
              ctx.fill();
              ctx.fillStyle = kFg;
              ctx.textBaseline = 'middle';
              ctx.fillText(kLbl, rx + 9, cy + 2 + kh / 2);

              if (r.n) {
                ctx.fillStyle = '#2563eb';
                ctx.font = `700 ${useTwoCol ? 17 : 19}px ${fontFamily}`;
                ctx.fillText(`Tiết ${r.n}${r.t ? `/${r.t}` : ''}`, rx + kw + 10, cy + 2 + kh / 2);
              }

              ctx.fillStyle = '#1e293b';
              ctx.font = lessonFont;
              ctx.textBaseline = 'top';
              it.lines.forEach((ln, li) => {
                ctx.fillText(ln, rx, cy + (useTwoCol ? 32 : 36) + li * lineStep);
              });

              cy += it.rowH;
              if (idx < items.length - 1) {
                ctx.strokeStyle = '#e2e8f0';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(pillX, cy - 5);
                ctx.lineTo(colX + COL_W - 16, cy - 5);
                ctx.stroke();
              }
            });
          };

          drawSess(dayBlk.mItems, false);
          if (dayBlk.mItems.length && dayBlk.aItems.length) cy += useTwoCol ? 10 : 14;
          drawSess(dayBlk.aItems, true);
          y += dayBlk.cardH + cardGap;
        });
      };

      colGroups.forEach((grp, gi) => {
        drawColumn(grp, PAD + gi * (COL_W + GAP));
      });

      ctx.fillStyle = '#64748b';
      ctx.font = `600 16px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TKB All-in-One • Trường THPT Sáng Sơn', W / 2, totalH - 20);
      return cvs;
    };

    const renderBody = () => {
      const wkRec = wkList.find((w) => Number(w.weekNum) === curWkNum) || wkList[0];
      const byDay = new Map();
      (wkRec.rows || []).forEach((r) => {
        const d = Number(r.d) || 0;
        if (!byDay.has(d)) byDay.set(d, []);
        byDay.get(d).push(r);
      });
      const bgClsPalette = [
        { bg: '#fef08a', bd: '#facc15', fg: '#713f12' },
        { bg: '#bbf7d0', bd: '#4ade80', fg: '#14532d' },
        { bg: '#bae6fd', bd: '#38bdf8', fg: '#0c4a6e' },
        { bg: '#fecdd3', bd: '#fb7185', fg: '#881337' },
        { bg: '#e9d5ff', bd: '#c084fc', fg: '#581c87' },
        { bg: '#fed7aa', bd: '#fb923c', fg: '#7c2d12' },
        { bg: '#99f6e4', bd: '#2dd4bf', fg: '#134e4a' },
        { bg: '#c7d2fe', bd: '#818cf8', fg: '#312e81' }
      ];
      const pickBgClsCol = (cName) => {
        const k = String(cName || '').trim().toUpperCase();
        let h = 0;
        for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
        return bgClsPalette[h % bgClsPalette.length];
      };
      const renderModalSession = (grpRows, isAft) => {
        if (!grpRows.length) return '';
        const hdBg = isAft ? '#fff7ed' : 'var(--tkb-theme-soft,#eff6ff)';
        const hdColor = isAft ? '#c2410c' : 'var(--tkb-theme-accent-dark,#1d4ed8)';
        const hdBorder = isAft ? '#f97316' : 'var(--tkb-theme-accent,#2563eb)';
        return `
          <div style="margin-bottom:${isAft ? '0' : '10px'};">
            <div style="padding:5px 10px;border-radius:999px;background:${hdBg};border-left:3.5px solid ${hdBorder};color:${hdColor};font-size:12px;font-weight:700;margin-bottom:7px;display:inline-flex;align-items:center;gap:5px;">${isAft ? '🌤️ Buổi Chiều' : '☀️ Buổi Sáng'} • ${grpRows.length} tiết</div>
            <div style="display:flex;flex-direction:column;gap:7px;">
              ${grpRows.map((r) => {
                const kCls = r.k === 'cdht'
                  ? 'background:#fef3c7;color:#92400e;'
                  : (r.k === 'ontn' ? 'background:#f3e8ff;color:#6b21a8;' : 'background:#dcfce7;color:#166534;');
                const kLbl = r.k === 'cdht' ? 'CĐHT' : (r.k === 'ontn' ? 'Ôn TN' : 'Chính');
                const cPal = pickBgClsCol(r.c);
                return `<div style="display:grid;grid-template-columns:64px 1fr;gap:9px;align-items:center;padding:7px 9px;border-radius:13px;background:#f8fafc;border:1px solid rgba(15,35,70,0.08);">
                  <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:5px 4px;border-radius:10px;background:${cPal.bg};border:1px solid ${cPal.bd};color:${cPal.fg};">
                    <span style="font-size:10.5px;font-weight:700;opacity:0.86;line-height:1.1;">Tiết ${r.p}</span>
                    <span style="font-size:12.5px;font-weight:700;line-height:1.15;">${escapeHtml(r.c)}</span>
                  </div>
                  <div style="min-width:0;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                      <span style="padding:1.5px 7px;border-radius:999px;font-size:10.5px;font-weight:700;${kCls}">${kLbl}</span>
                      ${r.n ? `<span style="font-size:11.5px;font-weight:700;color:var(--tkb-theme-accent-dark,#1d4ed8);">Tiết ${r.n}${r.t ? `/${r.t}` : ''}</span>` : ''}
                    </div>
                    <div style="font-size:13px;line-height:1.42;color:#0f172a;font-weight:500;">${escapeHtml(r.l || '(Chưa có tên bài)')}${r.nt ? ` <em style="color:#64748b;">(${escapeHtml(r.nt)})</em>` : ''}</div>
                  </div>
                </div>`;
              }).join('')}
            </div>
          </div>
        `;
      };
      const daysHtml = Array.from(byDay.keys()).sort((a, b) => a - b).map((d) => {
        const rows = byDay.get(d) || [];
        const mRows = rows.filter((r) => r.s !== 'C');
        const aRows = rows.filter((r) => r.s === 'C');
        return `
          <div style="border:1px solid var(--tkb-theme-border,rgba(15,35,70,0.08));border-radius:16px;overflow:hidden;margin-bottom:10px;background:#ffffff;box-shadow:0 4px 12px rgba(15,35,70,0.05);">
            <div style="padding:7px 11px;background:var(--tkb-theme-bar,linear-gradient(90deg,#1e40af 0%,#2563eb 65%,#3b82f6 100%));display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span style="color:#ffffff;font-size:12.5px;font-weight:700;">${DAY_SHORT[d] || `Thứ ${d + 2}`}</span>
              <span style="padding:1px 8px;border-radius:999px;background:rgba(255,255,255,0.22);color:#ffffff;font-size:11px;font-weight:700;">${rows.length} tiết</span>
            </div>
            <div style="padding:8px 10px;">
              ${renderModalSession(mRows, false)}
              ${renderModalSession(aRows, true)}
            </div>
          </div>
        `;
      }).join('');

      const wkBtns = wkList.map((w) => {
        const act = Number(w.weekNum) === Number(wkRec.weekNum);
        return `<button type="button" data-bg-wk="${w.weekNum}" style="padding:5px 12px;border-radius:999px;border:1px solid ${act ? 'transparent' : 'var(--tkb-theme-border,#cbd5e1)'};background:${act ? 'var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6))' : '#ffffff'};color:${act ? '#ffffff' : 'var(--tkb-theme-accent-dark,#334155)'};font-size:11.5px;font-weight:700;cursor:pointer;">Tuần ${w.weekNum}</button>`;
      }).join('');

      backdrop.innerHTML = `
        <div style="width:100%;max-width:500px;max-height:86vh;background:var(--tkb-theme-bg,#f5f7fa);border-radius:22px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 48px rgba(15,35,70,0.28);border:1px solid rgba(255,255,255,0.94);">
          <div style="padding:12px 14px;background:var(--tkb-theme-bar,linear-gradient(90deg,#2563eb 0%,#3b82f6 65%,#60a5fa 100%));color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <div style="font-size:14.5px;font-weight:700;">Báo giảng — ${escapeHtml(tRec.fullName || dispName || code)}</div>
              <div style="font-size:11.5px;opacity:0.94;margin-top:1px;">Tuần ${wkRec.weekNum} • ${(wkRec.rows || []).length} tiết (đồng bộ từ Tiến độ)</div>
            </div>
            <button type="button" id="btnBgCloseX" style="width:32px;height:32px;border-radius:11px;border:1px solid rgba(255,255,255,0.42);background:rgba(255,255,255,0.22);color:#ffffff;font-size:15px;font-weight:700;cursor:pointer;flex-shrink:0;">✕</button>
          </div>
          ${wkList.length > 1 ? `<div style="padding:8px 12px;background:#ffffff;border-bottom:1px solid rgba(15,35,70,0.08);display:flex;gap:6px;flex-wrap:wrap;">${wkBtns}</div>` : ''}
          <div style="padding:10px 12px;overflow-y:auto;flex:1;background:var(--tkb-theme-bg,#f5f7fa);">${daysHtml}</div>
          <div style="padding:9px 12px 11px;border-top:1px solid rgba(15,35,70,0.08);background:#ffffff;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <span style="font-size:11.5px;font-weight:700;color:#475569;">Kiểu xuất ảnh:</span>
              <div style="display:inline-flex;gap:4px;background:var(--tkb-theme-bg,#f1f5f9);padding:3px;border-radius:999px;border:1px solid var(--tkb-theme-border,#e2e8f0);">
                <button type="button" data-bg-img-mode="card" style="height:26px;padding:0 11px;border-radius:999px;border:none;font-size:11.5px;font-weight:700;cursor:pointer;${curImgLayout === 'card' ? 'background:var(--tkb-theme-bar,#0d9488);color:#ffffff;' : 'background:transparent;color:#475569;'}">Thẻ (2 cột)</button>
                <button type="button" data-bg-img-mode="table" style="height:26px;padding:0 11px;border-radius:999px;border:none;font-size:11.5px;font-weight:700;cursor:pointer;${curImgLayout === 'table' ? 'background:var(--tkb-theme-bar,#0d9488);color:#ffffff;' : 'background:transparent;color:#475569;'}">Bảng ngang</button>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:6px;">
              <button type="button" id="btnBgShareImg" style="height:36px;padding:0 8px;border-radius:999px;border:none;background:linear-gradient(90deg,#059669,#10b981);color:#ffffff;font-size:12px;font-weight:700;cursor:pointer;">Gửi ảnh</button>
              <button type="button" id="btnBgWallpaper" style="height:36px;padding:0 8px;border-radius:999px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.26));background:var(--tkb-theme-soft,#eff6ff);color:var(--tkb-theme-accent-dark,#1d4ed8);font-size:12px;font-weight:700;cursor:pointer;">🖼️ Hình nền</button>
              <button type="button" id="btnBgCopyZalo" style="height:36px;padding:0 8px;border-radius:999px;border:none;background:var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6));color:#ffffff;font-size:12px;font-weight:700;cursor:pointer;">Copy Zalo</button>
              <button type="button" id="btnBgCloseFoot" style="height:36px;padding:0 12px;border-radius:999px;border:1px solid rgba(15,35,70,0.12);background:#ffffff;color:#334155;font-size:12px;font-weight:700;cursor:pointer;">Đóng</button>
            </div>
          </div>
        </div>
      `;

      const teaFull = tRec.fullName || dispName || code;
      const safeFileName = `Lich bao giang Tuan ${wkRec.weekNum} - ${stripVi(teaFull).replace(/[^a-z0-9\s-]+/gi, '').replace(/\s+/g, ' ').trim() || 'GV'}.png`;
      let curBgFile = null;
      let curBgDataUrl = '';
      let curBgCvs = null;
      const prepareBgImage = () => {
        curBgFile = null;
        curBgDataUrl = '';
        curBgCvs = null;
        try {
          curBgCvs = renderBaoGiangWeekCanvas(teaFull, wkRec, byDay, curImgLayout);
          curBgDataUrl = curBgCvs.toDataURL('image/png');
          curBgCvs.toBlob((blob) => {
            if (blob) {
              try { curBgFile = new File([blob], safeFileName, { type: 'image/png' }); } catch (_) { curBgFile = blob; }
            }
          }, 'image/png');
        } catch (_) {}
      };
      prepareBgImage();

      backdrop.querySelector('#btnBgCloseX')?.addEventListener('click', () => backdrop.remove());
      backdrop.querySelector('#btnBgCloseFoot')?.addEventListener('click', () => backdrop.remove());
      backdrop.querySelector('#btnBgWallpaper')?.addEventListener('click', () => {
        backdrop.remove();
        openWallpaperModal(code, { mode: 'baogiang', weekNum: curWkNum });
      });
      backdrop.querySelectorAll('[data-bg-wk]').forEach((b) => {
        b.addEventListener('click', () => {
          curWkNum = Number(b.getAttribute('data-bg-wk'));
          renderBody();
        });
      });
      backdrop.querySelectorAll('[data-bg-img-mode]').forEach((b) => {
        b.addEventListener('click', () => {
          const nextM = b.getAttribute('data-bg-img-mode') === 'table' ? 'table' : 'card';
          if (nextM === curImgLayout) return;
          curImgLayout = nextM;
          try { localStorage.setItem('fet_bg_img_layout_v1', curImgLayout); } catch (_) {}
          backdrop.querySelectorAll('[data-bg-img-mode]').forEach((btn) => {
            const isAct = btn.getAttribute('data-bg-img-mode') === curImgLayout;
            btn.style.background = isAct ? '#0d9488' : 'transparent';
            btn.style.color = isAct ? '#ffffff' : '#475569';
            btn.style.boxShadow = isAct ? '0 1px 4px rgba(13,148,136,0.28)' : 'none';
          });
          prepareBgImage();
        });
      });
      backdrop.querySelector('#btnBgShareImg')?.addEventListener('click', async () => {
        const ms = global.MobileShare;
        if (curBgFile && ms && typeof ms.shareFileSync === 'function') {
          const st = await ms.shareFileSync(curBgFile, `Lịch báo giảng Tuần ${wkRec.weekNum} - ${teaFull}`);
          if (st === 'shared' || st === 'aborted') return;
        }
        const blob = curBgFile || (curBgCvs ? await new Promise((resolve) => curBgCvs.toBlob(resolve, 'image/png')) : null);
        if (blob) {
          triggerSafeBlobDownload(blob, safeFileName, { dataUrl: curBgDataUrl, title: `Lịch báo giảng Tuần ${wkRec.weekNum}` });
        }
      });
      backdrop.querySelector('#btnBgCopyZalo')?.addEventListener('click', () => {
        const lines = [`📋 BÁO GIẢNG TUẦN ${wkRec.weekNum} — ${teaFull}`];
        Array.from(byDay.keys()).sort((a, b) => a - b).forEach((d) => {
          const dRows = byDay.get(d) || [];
          const mRows = dRows.filter((r) => r.s !== 'C');
          const aRows = dRows.filter((r) => r.s === 'C');
          lines.push(`• ${DAY_SHORT[d] || `Thứ ${d + 2}`}:`);
          if (mRows.length) {
            lines.push('  ☀️ Buổi Sáng:');
            mRows.forEach((r) => lines.push(`    - Tiết ${r.p} (${r.c}): ${r.n ? `Tiết ${r.n} ` : ''}${r.l || ''}`));
          }
          if (aRows.length) {
            lines.push('  🌤️ Buổi Chiều:');
            aRows.forEach((r) => lines.push(`    - Tiết ${r.p} (${r.c}): ${r.n ? `Tiết ${r.n} ` : ''}${r.l || ''}`));
          }
        });
        const txt = lines.join('\n');
        if (global.TkbReminderShare && typeof global.TkbReminderShare.shareReminderText === 'function') {
          global.TkbReminderShare.shareReminderText(`Báo giảng Tuần ${wkRec.weekNum}`, txt);
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt);
          notifyUser('Đã sao chép Báo giảng tuần!', 'Báo giảng', 'ok');
        }
      });
    };

    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
    document.body.appendChild(backdrop);
    renderBody();
  }

  function loadClassLessonNotes() {
    try {
      const raw = localStorage.getItem(CLASS_LESSON_NOTES_KEY);
      if (!raw) return {};
      const obj = JSON.parse(raw);
      return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function saveClassLessonNotes(mapObj) {
    try {
      localStorage.setItem(CLASS_LESSON_NOTES_KEY, JSON.stringify(mapObj || {}));
    } catch (_) {}
  }

  function normalizeClassNoteKey(clsName) {
    return stripVi(String(clsName || '').replace(/^lớp\s+/i, '').trim());
  }

  function getClassLessonNote(clsName, cachedMap) {
    const k = normalizeClassNoteKey(clsName);
    if (!k) return null;
    const map = cachedMap || loadClassLessonNotes();
    const rec = map[k];
    if (!rec || !String(rec.text || '').trim()) return null;
    return rec;
  }

  function matchDayLabelWithDow(rawLabel, dow) {
    if (!dow || dow < 1 || dow > 6) return false;
    const s = stripVi(rawLabel);
    if (!s) return false;
    const dayWord = stripVi(DAY_NAMES[dow] || '');
    const subKey = stripVi(SUB_DAY_KEY_BY_DOW[dow] || '');
    const dNum = String(dow + 1);
    if (s === dayWord || s === subKey || s === `thu ${dNum}` || s === `t${dNum}` || s === dNum) return true;
    if (dayWord && s.includes(dayWord)) return true;
    return false;
  }

  function getTeacherDayAlerts(info, targetDate, targetDow, opts) {
    const alerts = [];
    const ignoreSub = Boolean(opts && opts.ignoreSub);
    const dayKey = SUB_DAY_KEY_BY_DOW[targetDow] || '';
    if (dayKey && !ignoreSub) {
      const { absences } = loadActiveSubPlanAndAbsences();
      absences.forEach((ab) => {
        if (!ab || String(ab.day || '').trim().toUpperCase() !== dayKey) return;
        if (namesMatchTeacher(ab.teacher, info)) {
          alerts.push({ cls: 'is-abs', text: `⚠️ Báo nghỉ${ab.session ? ` (${ab.session})` : ''}` });
        }
      });
    }

    // Đồng bộ đơn Báo nghỉ qua link (LeavePlanner) cho đúng ngày đang xem (⭐ Cá nhân)
    if (targetDate instanceof Date && global.LeavePlanner && typeof global.LeavePlanner.getEntriesForDate === 'function') {
      try {
        const y = targetDate.getFullYear();
        const m = String(targetDate.getMonth() + 1).padStart(2, '0');
        const d = String(targetDate.getDate()).padStart(2, '0');
        const lvList = global.LeavePlanner.getEntriesForDate(`${y}-${m}-${d}`);
        lvList.forEach((lv) => {
          if (!namesMatchTeacher(lv.teacherName, info) && !namesMatchTeacher(lv.teacherDisplay, info)) return;
          const scTxt = typeof global.LeavePlanner.describeScope === 'function' ? global.LeavePlanner.describeScope(lv) : '';
          const stTxt = lv.status === 'applied' ? 'Đã đưa vào TKB' : (lv.status === 'substituted' ? 'Đã xếp dạy thay' : 'Chờ xếp');
          const msg = `📝 Đã báo nghỉ: ${scTxt || 'Dự kiến'} (${stTxt})`;
          if (!alerts.some((a) => a.text === msg)) alerts.push({ cls: 'is-abs', text: msg });
        });
      } catch (_) {}
    }

    if (dayKey && !ignoreSub) {
      const { plan } = loadActiveSubPlanAndAbsences();
      const subSeen = new Set();
      plan.forEach((p) => {
        const act = p && p.action ? p.action : null;
        if (!act) return;
        const actDay = String(act.day || (act.a && act.a.day) || '').trim().toUpperCase();
        if (actDay !== dayKey) return;
        const slotTxt = `${act.session ? act.session + ' ' : ''}${act.period ? 'T' + act.period : ''} ${act.className || ''}`.trim();
        if (act.toTeacher && namesMatchTeacher(act.toTeacher, info)) {
          const msg = `🔄 ${act.type === 'add' ? 'Dạy bù' : 'Dạy thay'} ${slotTxt}`.trim();
          if (!subSeen.has(msg)) { subSeen.add(msg); alerts.push({ cls: 'is-sub', text: msg }); }
        } else if (act.fromTeacher && namesMatchTeacher(act.fromTeacher, info)) {
          const msg = `🔄 Có GV thay ${slotTxt}`.trim();
          if (!subSeen.has(msg)) { subSeen.add(msg); alerts.push({ cls: 'is-sub', text: msg }); }
        }
      });
    }

    // Kiểm tra lịch Trực ban tuần của chính GV này
    if (targetDow >= 1 && targetDow <= 6) {
      try {
        const rawDuty = localStorage.getItem(WEEKLY_DUTY_KEY);
        if (rawDuty) {
          const dMap = JSON.parse(rawDuty) || {};
          const ctxNow = getActiveTimetableContext();
          const colIdx = (ctxNow && ctxNow.gridSpec) ? findDayColIdx(ctxNow.gridSpec, targetDow) : (targetDow - 1);
          if (colIdx >= 0) {
            const toArr = (v) => (Array.isArray(v) ? v : (v ? [v] : [])).filter(Boolean);
            const hasSang = toArr(dMap[`${colIdx}|0`]).some((t) => namesMatchTeacher(t, info));
            const hasChieu = toArr(dMap[`${colIdx}|1`]).some((t) => namesMatchTeacher(t, info));
            if (hasSang && hasChieu) alerts.push({ cls: 'is-duty', text: '🛡️ Trực ban cả ngày' });
            else if (hasSang) alerts.push({ cls: 'is-duty', text: '🛡️ Trực ban Sáng' });
            else if (hasChieu) alerts.push({ cls: 'is-duty', text: '🛡️ Trực ban Chiều' });
          }
        }
      } catch (_) {}
    }

    // Kiểm tra lịch Dự giờ (đi dự giờ hoặc được dự giờ) từ Nhật ký Dự giờ
    if (targetDow >= 1 && targetDow <= 6) {
      try {
        const rawObs = localStorage.getItem('fet_observation_log_v1');
        if (rawObs) {
          const logs = JSON.parse(rawObs) || [];
          const obsSeen = new Set();
          if (Array.isArray(logs)) {
            logs.forEach((lg) => {
              if (!lg || !matchDayLabelWithDow(lg.dayLabel, targetDow)) return;
              const slotTxt = `${lg.sessLabel || ''} ${lg.periodLabel ? 'T' + String(lg.periodLabel).replace(/^T/i, '') : ''}${lg.slotClasses ? ' ' + lg.slotClasses : ''}`.trim();
              if (lg.targetName && namesMatchTeacher(lg.targetName, info)) {
                const msg = `🎯 Được dự giờ ${slotTxt}`.trim();
                if (!obsSeen.has(msg)) { obsSeen.add(msg); alerts.push({ cls: 'is-obs', text: msg }); }
              } else if (Array.isArray(lg.observers) && lg.observers.some((o) => namesMatchTeacher(o, info))) {
                const tShort = lg.targetName ? ` (${compactShortTeacher(lg.targetName)})` : '';
                const msg = `🎯 Đi dự giờ ${slotTxt}${tShort}`.trim();
                if (!obsSeen.has(msg)) { obsSeen.add(msg); alerts.push({ cls: 'is-obs', text: msg }); }
              }
            });
          }
        }
      } catch (_) {}
    }

    // Kiểm tra lịch coi thi trùng ngày targetDate
    const examSeen = new Set();
    [PROC_KEY_TKB, PROC_KEY_INDEP].forEach((k) => {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) return;
        const st = JSON.parse(raw);
        if (!st || !Array.isArray(st.slots) || !st.assignments) return;
        const renames = st.roomRenames || {};
        st.slots.forEach((slot) => {
          const d = parseExamDateYmd(slot && slot.date);
          if (!d || !sameCalendarDay(d, targetDate)) return;
          const asg = st.assignments[slot.id];
          if (!asg) return;
          const checkRoomsObj = (roomsObj, shiftLabel) => {
            if (!roomsObj || typeof roomsObj !== 'object') return;
            Object.keys(roomsObj).forEach((rk) => {
              const arr = roomsObj[rk];
              const list = Array.isArray(arr) ? arr : (arr && Array.isArray(arr.teachers) ? arr.teachers : []);
              const hit = list.some((t) => namesMatchTeacher(typeof t === 'string' ? t : (t && (t.name || t.teacher)), info));
              if (hit) {
                const rDisp = renames[rk] || rk;
                const msg = `📝 Coi thi ${rDisp}${shiftLabel ? ` (${shiftLabel})` : (slot.session ? ` (${slot.session})` : '')}`;
                if (!examSeen.has(msg)) { examSeen.add(msg); alerts.push({ cls: 'is-exam', text: msg }); }
              }
            });
          };
          const checkHallArr = (hallArr, shiftLabel) => {
            if (!Array.isArray(hallArr)) return;
            const hit = hallArr.some((t) => namesMatchTeacher(typeof t === 'string' ? t : (t && (t.name || t.teacher)), info));
            if (hit) {
              const msg = `🚶 Giám sát hành lang${shiftLabel ? ` (${shiftLabel})` : (slot.session ? ` (${slot.session})` : '')}`;
              if (!examSeen.has(msg)) { examSeen.add(msg); alerts.push({ cls: 'is-exam', text: msg }); }
            }
          };
          checkRoomsObj(asg.rooms, '');
          checkHallArr(asg.hall, '');
          if (Array.isArray(asg.subExams)) {
            asg.subExams.forEach((se, idx) => {
              const lbl = se && se.subject ? se.subject : `Ca ${idx + 1}`;
              checkRoomsObj(se && se.rooms, lbl);
              checkHallArr(se && se.hall, lbl);
            });
          }
        });
      } catch (_) {}
    });

    return alerts;
  }

  function getLiveDutySummary(currentSlot) {
    const ctx = getActiveTimetableContext();
    const bridge = global.__TKB_APP_BRIDGE__;
    const appState = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const now = new Date();
    const dow = now.getDay();
    if (!ctx || dow === 0) return null;
    const tkbStNow = getFutureTkbInfo(now);
    if (tkbStNow.isFuture || tkbStNow.isPast) return null;

    const colIdx = findDayColIdx(ctx.gridSpec, dow);
    if (colIdx < 0) return null;

    const sessIdx = currentSlot && currentSlot.session === 'Chiều' ? 1 : 0;
    const pMatch = currentSlot && currentSlot.period ? String(currentSlot.period).match(/(\d+)/) : null;
    const periodIdx = pMatch ? (Number(pMatch[1]) - 1) : -1;

    // GV trực ban tuần hôm nay (nếu đã xếp)
    let dutyTeachers = [];
    try {
      const rawDuty = localStorage.getItem(WEEKLY_DUTY_KEY);
      if (rawDuty) {
        const dMap = JSON.parse(rawDuty);
        const rawVal = dMap && (dMap[`${colIdx}|${sessIdx}`] || dMap[`${colIdx}|0`] || dMap[`${colIdx}|1`]);
        if (Array.isArray(rawVal)) dutyTeachers = rawVal.filter(Boolean);
        else if (typeof rawVal === 'string' && rawVal.trim()) dutyTeachers = [rawVal.trim()];
      }
    } catch (_) {}
    const isMobView = typeof global.innerWidth === 'number' && global.innerWidth <= 900;
    const dutyNames = dutyTeachers.map((t) => {
      const info = resolveTeacherEntry(ctx, t);
      return isMobView ? (info.code || compactShortTeacher(info.displayName, ctx)) : info.displayName;
    });

    const countClassesAtSlot = (sIdx, pIdx) => {
      const classesList = (appState && Array.isArray(appState.classesList) && appState.classesList.length)
        ? appState.classesList
        : [];
      if (!classesList.length) return { total: 0, active: 0 };
      const adjInfo = typeof global.getSubstituteAdjustedTeacherCells === 'function'
        ? global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true })
        : null;
      let active = 0;
      classesList.forEach((cls) => {
        let entries = null;
        if (adjInfo && adjInfo.classCellsMap) {
          const k1 = String(cls.displayName || cls.name || '').trim().toLowerCase();
          const k2 = String(cls.name || '').trim().toLowerCase();
          const cg = adjInfo.classCellsMap.get(k1) || adjInfo.classCellsMap.get(k2);
          if (cg && cg[sIdx] && cg[sIdx][pIdx]) entries = cg[sIdx][pIdx][colIdx];
        }
        if (!entries) {
          const c = cls.timetable && cls.timetable.cells && cls.timetable.cells[sIdx];
          entries = (c && c[pIdx] && c[pIdx][colIdx]) || [];
        }
        if (entries && entries.length > 0) active++;
      });
      return { total: classesList.length, active };
    };

    let totalClasses = 0;
    let activeClasses = 0;
    if (periodIdx >= 0 && currentSlot && currentSlot.countdownTone === 'live') {
      const res = countClassesAtSlot(sessIdx, periodIdx);
      totalClasses = res.total;
      activeClasses = res.active;
    }

    // Tìm tiết kế tiếp trong ngày hôm nay (để xem trước lớp nào sắp học & nhảy 1 chạm vào Trực ban)
    let nextSlot = null;
    try {
      const cfg = loadPeriodTimesCfg();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const sessions = (ctx.gridSpec && ctx.gridSpec.sessions) || [];
      const candidates = [];
      const addSessCandidates = (arr, sIdx, sessLabel, fallbackBase) => {
        const sObj = sessions[sIdx];
        if (!sObj || !Array.isArray(sObj.rows)) return;
        arr.forEach((hm, pIdx) => {
          if (pIdx >= sObj.rows.length) return;
          const st = parseHmToMins(hm, fallbackBase + pIdx * 50);
          candidates.push({ colIdx, sessIdx: sIdx, periodIdx: pIdx, sessLabel, periodNum: pIdx + 1, startMins: st, startHm: minsToHmStr(st) });
        });
      };
      addSessCandidates(cfg.morning, 0, 'Sáng', 435);
      addSessCandidates(cfg.afternoon, 1, 'Chiều', 810);
      candidates.sort((a, b) => a.startMins - b.startMins);
      const hitNext = candidates.find((c) => c.startMins > nowMins);
      if (hitNext) {
        const nr = countClassesAtSlot(hitNext.sessIdx, hitNext.periodIdx);
        if (nr.total > 0) {
          nextSlot = Object.assign({}, hitNext, {
            activeClasses: nr.active,
            totalClasses: nr.total,
            emptyClasses: Math.max(0, nr.total - nr.active)
          });
        }
      }
    } catch (_) {}

    return {
      isLive: periodIdx >= 0 && currentSlot && currentSlot.countdownTone === 'live' && totalClasses > 0,
      activeClasses,
      totalClasses,
      emptyClasses: Math.max(0, totalClasses - activeClasses),
      dutyNames,
      nextSlot
    };
  }

  function loadQuickNotesList() {
    try {
      const arr = JSON.parse(localStorage.getItem(QUICK_NOTES_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveQuickNotesList(list) {
    try { localStorage.setItem(QUICK_NOTES_KEY, JSON.stringify(list || [])); } catch (_) {}
    if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.refreshQuickNotesBadge === 'function') {
      global.__TKB_APP_BRIDGE__.refreshQuickNotesBadge();
    }
    if (global.CloudSync && typeof global.CloudSync.markDirty === 'function') {
      global.CloudSync.markDirty();
    }
  }

  function getSubjectColorClass(subjText) {
    const s = stripVi(subjText);
    if (!s) return 'subj-act';
    if (s.includes('ontn') || s.includes('on tn') || s.includes('on thi') || s.startsWith('on ')) return 'subj-ontn';
    if (s.includes('toan')) return 'subj-math';
    if (s.includes('van')) return 'subj-lit';
    if (s.includes('anh') || s.includes('ngngu') || s.includes('ngoai ngu')) return 'subj-eng';
    if (s.includes('ly') || s.includes('li') || s.includes('hoa') || s.includes('sinh') || s.includes('khtn')) return 'subj-sci';
    if (s.includes('su') || s.includes('dia') || s.includes('gdkt') || s.includes('ktpl') || s.includes('gdcd')) return 'subj-soc';
    if (s.includes('tin') || s.includes('cong nghe') || s === 'cn') return 'subj-tech';
    return 'subj-act';
  }

  function formatCompactSubj(subjText) {
    let s = String(subjText || '').trim();
    if (!s) return '—';
    s = s.replace(/^(?:ÔN\s*TN|Ôn\s*TN|ONTN|OnTN)\s*[-:]?\s*/i, 'Ôn ');
    return s;
  }

  function formatPeriodsCompactRange(arr) {
    const nums = Array.from(new Set((arr || []).map((x) => (typeof x === 'number' ? x : Number(x && x.pNum))).filter((n) => n >= 1 && n <= 5))).sort((a, b) => a - b);
    if (!nums.length) return '';
    if (nums.length === 5) return 'Cả buổi';
    const parts = [];
    let s = nums[0], prev = nums[0];
    for (let i = 1; i <= nums.length; i++) {
      const cur = nums[i];
      if (cur === prev + 1) {
        prev = cur;
      } else {
        parts.push(s === prev ? `T${s}` : `T${s}–T${prev}`);
        s = cur;
        prev = cur;
      }
    }
    return parts.join(', ');
  }

  function buildPersonalFocusBannerHtml(ctx, pinnedList, currentSlot) {
    if (!ctx || !Array.isArray(pinnedList) || !pinnedList.length) return '';
    const todayRange = getFutureTkbInfo(new Date());
    if (todayRange.isPast) return '';
    const primaryKey = pinnedList.find((k) => !String(k).startsWith(CLASS_PIN_PREFIX)) || pinnedList[0];
    const parsed = parsePinKey(primaryKey);
    const isCls = parsed.kind === 'class';
    const svgNextIco = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
    const svgTmrIco = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
    // Khi đang xem trước TKB tuần sau: hiện tóm tắt 1 chạm siêu gọn, không cắt chữ, rõ ngày coi thi & ngày dạy đầu tuần
    if (todayRange.isFuture) {
      const info = isCls ? resolveClassEntry(ctx, parsed.code) : resolveTeacherEntry(ctx, parsed.code);
      let firstDayTxt = '';
      for (let d = 1; d <= 6; d++) {
        const sch = isCls
          ? buildClassDaySchedule(ctx, parsed.code, d, null, 'future', { ignoreSub: true })
          : buildTeacherDaySchedule(ctx, parsed.code, d, null, 'future', { ignoreSub: true });
        if (sch && sch.total > 0) {
          const fullDMap = { 1: 'Thứ Hai', 2: 'Thứ Ba', 3: 'Thứ Tư', 4: 'Thứ Năm', 5: 'Thứ Sáu', 6: 'Thứ Bảy', 0: 'Chủ Nhật' };
          const fullD = fullDMap[d] || `Thứ ${d + 1}`;
          firstDayTxt = `Dạy từ <strong>${escapeHtml(fullD)}</strong> (${sch.total} tiết)`;
          break;
        }
      }
      const examBlk = isCls ? { count: 0 } : buildInlineTeacherExamsHtml(info.code, null, null);
      const parts = [];
      if (examBlk.count > 0) parts.push(`<strong>${examBlk.count} buổi thi</strong>`);
      if (firstDayTxt) parts.push(firstDayTxt);
      if (!parts.length) return '';
      return `<button type="button" class="thc-focus-strip is-tmr" id="btnThcFocusTomorrow" data-focus-action="week" data-focus-pin="${escapeHtml(primaryKey)}" data-focus-code="${escapeHtml(info.code)}" data-focus-kind="${isCls ? 'class' : 'teacher'}">
        <span class="thc-focus-ico" aria-hidden="true">${svgTmrIco}</span>
        <span class="thc-focus-txt">Tuần ${escapeHtml(todayRange.effShort)}: ${parts.join(' • ')}</span>
        <span class="thc-focus-arr">›</span>
      </button>`;
    }
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const todayDow = now.getDay();
    const cfgPt = loadPeriodTimesCfg();
    const eveMins = parseHmToMins(cfgPt.eveningStart, 17 * 60 + 35);

    if (todayDow >= 1 && todayDow <= 6 && nowMins < eveMins) {
      const effRel = getDayRelationInWeek(todayDow, now);
      if (effRel === 'today') {
        const sch = isCls
          ? buildClassDaySchedule(ctx, parsed.code, todayDow, currentSlot, 'today')
          : buildTeacherDaySchedule(ctx, parsed.code, todayDow, currentSlot, 'today');
        const all = [
          ...sch.sang.map((x) => Object.assign({ sessLbl: 'Sáng', isAft: false }, x)),
          ...sch.chieu.map((x) => Object.assign({ sessLbl: 'Chiều', isAft: true }, x))
        ].sort((a, b) => a.startMins - b.startMins);
        const nowItem = all.find((x) => x.timeState === 'now');
        if (nowItem) {
          const timing = getPeriodStartEndMins(nowItem.isAft, nowItem.pNum);
          const leftM = Math.max(1, timing.end - nowMins);
          const verb = isCls ? 'Đang học' : 'Đang dạy';
          return `<button type="button" class="thc-focus-strip is-live" data-open-cls="${escapeHtml(nowItem.primaryClass || '')}">
            <span class="thc-focus-live-dot" aria-hidden="true"></span>
            <span class="thc-focus-txt">${verb} <strong>${escapeHtml(nowItem.pLabel)} ${nowItem.sessLbl}</strong> • ${escapeHtml(nowItem.text)} <em>(còn ${formatDurationVi(leftM)})</em></span>
            <span class="thc-focus-arr">›</span>
          </button>`;
        }
        const nextItem = all.find((x) => x.startMins > nowMins);
        if (nextItem) {
          const waitM = Math.max(1, nextItem.startMins - nowMins);
          return `<button type="button" class="thc-focus-strip is-next" data-open-cls="${escapeHtml(nextItem.primaryClass || '')}">
            <span class="thc-focus-ico" aria-hidden="true">${svgNextIco}</span>
            <span class="thc-focus-txt">Tiếp theo <strong>${escapeHtml(nextItem.startHm)} • ${escapeHtml(nextItem.pLabel)} ${nextItem.sessLbl}</strong> — ${escapeHtml(nextItem.text)} <em>(${formatDurationVi(waitM)} nữa)</em></span>
            <span class="thc-focus-arr">›</span>
          </button>`;
        }
      }
    }

    // Buổi tối / hết tiết hôm nay / Chủ Nhật: nhắc nhẹ lịch Ngày mai (nếu mai là T2..T7 và TKB đang mở đã có hiệu lực vào ngày mai)
    const tmrDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tmrDow = tmrDate.getDay();
    if (tmrDow >= 1 && tmrDow <= 6 && !getFutureTkbInfo(tmrDate).isFuture) {
      const subOpt = shouldIgnoreSubForFutureTkb() ? { ignoreSub: true } : undefined;
      const tmrSch = isCls
        ? buildClassDaySchedule(ctx, parsed.code, tmrDow, null, 'future', subOpt)
        : buildTeacherDaySchedule(ctx, parsed.code, tmrDow, null, 'future', subOpt);
      const tmrAlerts = isCls
        ? getClassDayAlerts({ code: tmrSch.code, displayName: tmrSch.displayName }, tmrDow, subOpt)
        : getTeacherDayAlerts({ code: tmrSch.code, displayName: tmrSch.displayName }, tmrDate, tmrDow, subOpt);
      const segs = [];
      if (tmrSch.sang.length) segs.push(`Sáng ${formatPeriodsCompactRange(tmrSch.sang)}`);
      if (tmrSch.chieu.length) segs.push(`Chiều ${formatPeriodsCompactRange(tmrSch.chieu)}`);
      const impAlert = tmrAlerts.find((a) => a.cls === 'is-duty' || a.cls === 'is-exam' || a.cls === 'is-obs');
      const extraTxt = impAlert ? ` • ${impAlert.text}` : '';
      const schedTxt = tmrSch.total > 0
        ? `<strong>${tmrSch.total} tiết</strong> (${segs.join(', ')})`
        : 'Trống tiết';
      return `<button type="button" class="thc-focus-strip is-tmr" id="btnThcFocusTomorrow">
        <span class="thc-focus-ico" aria-hidden="true">${svgTmrIco}</span>
        <span class="thc-focus-txt">Mai (${escapeHtml(DAY_NAMES[tmrDow])}): ${schedTxt}${escapeHtml(extraTxt)}</span>
        <span class="thc-focus-arr">›</span>
      </button>`;
    }
    return '';
  }

  function buildCommonFreeHtml(ctx, pinnedList, viewMode, dow) {
    if (!ctx || !Array.isArray(pinnedList)) return '';
    const teaPins = pinnedList.filter((k) => !String(k).startsWith(CLASS_PIN_PREFIX));
    if (teaPins.length < 2) return '';

    const shortNames = teaPins.map((k) => {
      const info = resolveTeacherEntry(ctx, k);
      return compactShortTeacher(info.displayName, ctx);
    });
    const pairLabel = shortNames.length === 2
      ? `${shortNames[0]} &amp; ${shortNames[1]}`
      : `${shortNames[0]}, ${shortNames[1]} (+${shortNames.length - 2})`;

    const getDateForDowInCurrentWeek = (d) => {
      const now = new Date();
      const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const curDow = base.getDay();
      const monOffset = curDow === 0 ? 1 : (1 - curDow); // CN -> sang tuần kế tiếp
      return new Date(base.getFullYear(), base.getMonth(), base.getDate() + monOffset + (d - 1));
    };

    const parseTimeRangeMins = (raw) => {
      const s = String(raw || '');
      const matches = s.match(/(\d{1,2}):(\d{2})/g);
      if (!matches || !matches.length) return null;
      const toM = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
      const st = toM(matches[0]);
      const en = matches.length >= 2 ? toM(matches[1]) : (st + 90);
      return en > st ? { st, en } : { st, en: st + 90 };
    };

    const markBusyRange = (busyS, busyC, sessionLabel, timeRange) => {
      const sNorm = stripVi(sessionLabel || '');
      const wantS = !sNorm || sNorm.includes('sang') || sNorm.includes('ca ngay');
      const wantC = !sNorm || sNorm.includes('chieu') || sNorm.includes('ca ngay');
      if (timeRange) {
        for (let p = 1; p <= 5; p++) {
          const m = getPeriodStartEndMins(false, p);
          if (m && m.start < timeRange.en && m.end > timeRange.st) busyS.add(p);
          const a = getPeriodStartEndMins(true, p);
          if (a && a.start < timeRange.en && a.end > timeRange.st) busyC.add(p);
        }
      } else {
        if (wantS) for (let p = 1; p <= 5; p++) busyS.add(p);
        if (wantC) for (let p = 1; p <= 5; p++) busyC.add(p);
      }
    };

    let obsLogsCache = [];
    try {
      const rawObs = localStorage.getItem('fet_observation_log_v1');
      if (rawObs) obsLogsCache = JSON.parse(rawObs) || [];
    } catch (_) {}

    let anyExcludedExam = false;
    let anyExcludedObs = false;

    const calcCommonForDay = (d) => {
      const busyS = new Set();
      const busyC = new Set();
      const subOpt = shouldIgnoreSubForFutureTkb() ? { ignoreSub: true } : undefined;
      const targetDt = viewMode === 'tomorrow'
        ? new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + 1)
        : (viewMode === 'today' ? new Date() : getDateForDowInCurrentWeek(d));
      const targetTs = new Date(targetDt.getFullYear(), targetDt.getMonth(), targetDt.getDate()).getTime();

      teaPins.forEach((k) => {
        const info = resolveTeacherEntry(ctx, k);
        const sch = buildTeacherDaySchedule(ctx, k, d, null, 'future', subOpt);
        (sch.sang || []).forEach((it) => busyS.add(it.pNum));
        (sch.chieu || []).forEach((it) => busyC.add(it.pNum));

        // Trừ lịch coi thi (Phòng thi GT1/GT2 & Giám sát hành lang)
        const exList = collectPersonalUpcomingExams([k]).filter((ex) => ex.dTs === targetTs);
        if (exList.length) {
          anyExcludedExam = true;
          exList.forEach((ex) => {
            markBusyRange(busyS, busyC, ex.session, parseTimeRangeMins(ex.timeLabel));
          });
        }

        // Trừ lịch đi dự giờ / được dự giờ
        if (Array.isArray(obsLogsCache) && obsLogsCache.length) {
          obsLogsCache.forEach((lg) => {
            if (!lg || !matchDayLabelWithDow(lg.dayLabel, d)) return;
            const hitTarget = lg.targetName && namesMatchTeacher(lg.targetName, info);
            const hitObs = Array.isArray(lg.observers) && lg.observers.some((o) => namesMatchTeacher(o, info));
            if (!hitTarget && !hitObs) return;
            const pMatch = String(lg.periodLabel || lg.period || '').match(/(\d+)/);
            const pNum = pMatch ? Number(pMatch[1]) : 0;
            const sNorm = stripVi(lg.sessLabel || lg.session || '');
            if (pNum >= 1 && pNum <= 5) {
              anyExcludedObs = true;
              if (sNorm.includes('chieu')) busyC.add(pNum);
              else busyS.add(pNum);
            }
          });
        }
      });
      const freeS = [1, 2, 3, 4, 5].filter((p) => !busyS.has(p));
      const freeC = [1, 2, 3, 4, 5].filter((p) => !busyC.has(p));
      return { freeS, freeC };
    };

    const buildExcludedNote = () => {
      const parts = [];
      if (anyExcludedExam) parts.push('coi thi');
      if (anyExcludedObs) parts.push('dự giờ');
      return parts.length ? `<div class="thc-cf-note">Đã trừ giờ bận: ${parts.join(', ')}</div>` : '';
    };

    const svgSunSm = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
    const svgPmSm = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
    const svgUsersHdr = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a3.5 3.5 0 0 1 0 6.75"/></svg>';

    if (viewMode === 'week') {
      const rows = [];
      for (let d = 1; d <= 6; d++) {
        const { freeS, freeC } = calcCommonForDay(d);
        if (!freeS.length && !freeC.length) continue;
        let desc = '';
        if (freeS.length === 5 && freeC.length === 5) {
          desc = '<span class="thc-cf-pill is-full">Cả ngày</span>';
        } else {
          const ps = [];
          if (freeS.length) ps.push(`<span class="thc-cf-pill is-am${freeS.length === 5 ? ' is-full' : ''}">${svgSunSm}<span>Sáng: ${formatPeriodsCompactRange(freeS)}</span></span>`);
          if (freeC.length) ps.push(`<span class="thc-cf-pill is-pm${freeC.length === 5 ? ' is-full' : ''}">${svgPmSm}<span>Chiều: ${formatPeriodsCompactRange(freeC)}</span></span>`);
          desc = ps.join('');
        }
        rows.push(`<div class="thc-cf-week-row"><span class="thc-cf-day">T${d + 1}</span><div class="thc-cf-pills">${desc}</div></div>`);
      }
      if (!rows.length) return '';
      return `<div class="thc-common-free-box is-week">
        <div class="thc-cf-head">${svgUsersHdr}<span>Giờ rảnh chung (${pairLabel})</span></div>
        <div class="thc-cf-week-list">${rows.join('')}</div>
        ${buildExcludedNote()}
      </div>`;
    }

    if (!dow || dow < 1 || dow > 6) return '';
    const { freeS, freeC } = calcCommonForDay(dow);
    let bodyHtml = '';
    if (freeS.length === 5 && freeC.length === 5) {
      bodyHtml = '<span class="thc-cf-pill is-full">✨ Cả ngày</span>';
    } else if (!freeS.length && !freeC.length) {
      bodyHtml = '<span class="thc-cf-none">Không trùng tiết trống</span>';
    } else {
      const ps = [];
      if (freeS.length) ps.push(`<span class="thc-cf-pill${freeS.length === 5 ? ' is-full' : ''}">☀️ Sáng: ${formatPeriodsCompactRange(freeS)}</span>`);
      if (freeC.length) ps.push(`<span class="thc-cf-pill${freeC.length === 5 ? ' is-full' : ''}">🌤️ Chiều: ${formatPeriodsCompactRange(freeC)}</span>`);
      bodyHtml = ps.join('');
    }
    return `<div class="thc-common-free-box">
      <div class="thc-cf-head">🤝 Rảnh chung (${pairLabel})</div>
      <div class="thc-cf-pills">${bodyHtml}</div>
      ${buildExcludedNote()}
    </div>`;
  }

  function renderMyPinnedSchedulesHtml(pinnedList, currentSlot) {
    if (!pinnedList.length) {
      return `<div class="thc-my-empty">Chưa ghim GV / Lớp — bấm <strong>+ Chọn</strong> để xem nhanh lịch hôm nay, ngày mai &amp; cả tuần.</div>`;
    }
    const ctx = getActiveTimetableContext();
    if (!ctx) {
      return `<div class="thc-my-empty">Chưa có dữ liệu TKB — hãy chọn hoặc đồng bộ phiên TKB trước.</div>`;
    }

    const now = new Date();
    const isWeekView = _schedViewMode === 'week';
    const isTodayView = _schedViewMode === 'today';
    const classNotesMap = loadClassLessonNotes();
    const focusStripHtml = buildPersonalFocusBannerHtml(ctx, pinnedList, currentSlot);

    // Dải tóm tắt tuần 1 dòng cho GV chính + nút mở Báo giảng 1 chạm (dùng chung cả Hôm nay / Ngày mai / Cả tuần)
    const weekPillBarHtml = (() => {
      const firstTeaPin = pinnedList.map(parsePinKey).find((p) => p && p.kind !== 'class' && p.code);
      if (!firstTeaPin) return '';
      const info = resolveTeacherEntry(ctx, firstTeaPin.code);
      if (!info || !info.code) return '';
      const subOptStat = shouldIgnoreSubForFutureTkb() ? { ignoreSub: true } : undefined;
      let totalP = 0;
      let sangDays = 0;
      let chieuDays = 0;
      for (let d = 1; d <= 6; d++) {
        const sch = buildTeacherDaySchedule(ctx, info.code, d, null, 'future', subOptStat);
        totalP += sch.total;
        if (sch.sang.length) sangDays++;
        if (sch.chieu.length) chieuDays++;
      }
      const examBlkStat = buildInlineTeacherExamsHtml(info.code, null, null);
      const bgRecStat = findSyncedBaoGiangTeacher(info.code, info.displayName);
      if (!totalP && !examBlkStat.count && !bgRecStat) return '';
      const sessParts = [];
      if (sangDays > 0) sessParts.push(`${sangDays} Sáng`);
      if (chieuDays > 0) sessParts.push(`${chieuDays} Chiều`);
      const sessTxt = sessParts.length ? ` (${sessParts.join(' • ')})` : '';
      const svgBookSm = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>';
      const svgCheckSm = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
      const statChip = totalP > 0
        ? `<button type="button" class="thc-mwp-chip is-stat" data-thc-go-week="1" title="Bấm xem lịch cả tuần của ${escapeHtml(info.displayName)}">${svgBookSm}<span><strong>${totalP} tiết</strong>${escapeHtml(sessTxt)}</span></button>`
        : '';
      const examChip = examBlkStat.count > 0
        ? `<span class="thc-mwp-chip is-exam"><span>${examBlkStat.count} buổi thi</span></span>`
        : '';
      const bgChip = bgRecStat
        ? `<button type="button" class="thc-mwp-bg-btn" data-open-bg="${escapeHtml(info.code)}" data-bg-name="${escapeHtml(info.displayName)}" title="Mở nhanh Báo giảng tuần của ${escapeHtml(info.displayName)}">${svgCheckSm}<span>Báo giảng</span></button>`
        : '';
      return `<div class="thc-my-week-pill-bar"><div class="thc-mwp-left">${statChip}${examChip}</div>${bgChip}</div>`;
    })();

    const renderColsHeader = (forWeek) =>
      `<div class="thc-grid-cols-head"><span class="thc-grid-cols-spacer${forWeek ? ' is-week' : ''}"></span><div class="thc-grid-cols-labels"><span>T1</span><span>T2</span><span>T3</span><span>T4</span><span>T5</span></div></div>`;

    const renderGridRow = (isAfternoon, mapObj, arr, weekDayTag, isTodayRow, isClassItem) => {
      if (!arr || !arr.length) return '';
      const cellsHtml = [];
      for (let p = 1; p <= 5; p++) {
        const it = mapObj[p];
        if (!it) {
          cellsHtml.push(`<div class="thc-cell is-empty"><span class="thc-cell-dot">·</span></div>`);
        } else {
          const stCls = it.timeState !== 'normal' ? ` st-${it.timeState}` : '';
          const subjCls = isClassItem
            ? getSubjectColorClass(it.colorSubj || it.subjText)
            : (() => {
                const k = String(it.primaryClass || it.clsText || '').trim().toUpperCase();
                let h = 0;
                for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
                return `cls-hue-${h % 8}`;
              })();
          const chgCls = it.changeTag ? ' is-sub-changed' : '';
          const chgBadge = it.changeTag ? `<span class="thc-cell-chg" aria-label="${escapeHtml(it.changeTag)}">🔄</span>` : '';
          const clsNote = getClassLessonNote(it.primaryClass || it.clsText, classNotesMap);
          const noteDot = clsNote ? `<span class="thc-cell-note-dot" aria-label="Có ghi chú lớp"></span>` : '';
          const subjDisp = isClassItem ? (it.subjText || '—') : formatCompactSubj(it.subjText);
          const dataAttr = (isClassItem && it.primaryTeacher)
            ? `data-open-tea="${escapeHtml(it.primaryTeacher)}"`
            : `data-open-cls="${escapeHtml(it.primaryClass || '')}"`;
          const tip = `${weekDayTag ? weekDayTag + ' • ' : ''}T${p} (${it.startHm}) • ${it.text}${it.changeTag ? ` [${it.changeTag}]` : ''}${clsNote ? ` • 📝 ${clsNote.text}` : ''} — Bấm xem TKB`;
          cellsHtml.push(
            `<button type="button" class="thc-cell is-busy ${subjCls}${stCls}${chgCls}${clsNote ? ' has-cls-note' : ''}" ${dataAttr} title="${escapeHtml(tip)}">` +
              chgBadge +
              `<strong class="thc-cell-cls">${escapeHtml(it.clsText)}</strong>` +
              `<span class="thc-cell-subj">${escapeHtml(subjDisp)}</span>` +
              noteDot +
            `</button>`
          );
        }
      }
      const sesBadge = weekDayTag
        ? `<span class="thc-grid-ses is-week ${isAfternoon ? 'is-chieu' : 'is-sang'}" title="${escapeHtml(weekDayTag)} ${isAfternoon ? 'Chiều' : 'Sáng'}"><span>${escapeHtml(weekDayTag)}</span><span>${isAfternoon ? '🌤️' : '☀️'}</span></span>`
        : `<span class="thc-grid-ses ${isAfternoon ? 'is-chieu' : 'is-sang'}" title="${isAfternoon ? 'Buổi Chiều' : 'Buổi Sáng'}">${isAfternoon ? '🌤️' : '☀️'}</span>`;
      return `<div class="thc-grid-row${isTodayRow ? ' is-today-row' : ''}">${sesBadge}<div class="thc-grid-cells">${cellsHtml.join('')}</div></div>`;
    };

    if (isWeekView) {
      let anyHasClasses = false;
      const subOptWeek = shouldIgnoreSubForFutureTkb() ? { ignoreSub: true } : undefined;
      const itemsHtml = pinnedList.map((pinKey) => {
        const parsed = parsePinKey(pinKey);
        const isCls = parsed.kind === 'class';
        const info = isCls ? resolveClassEntry(ctx, parsed.code) : resolveTeacherEntry(ctx, parsed.code);
        let totalWeek = 0;
        let doneWeek = 0;
        const weekRows = [];
        for (let d = 1; d <= 6; d++) {
          const dayRel = getDayRelationInWeek(d, now);
          const isRowToday = dayRel === 'today';
          const sch = isCls
            ? buildClassDaySchedule(ctx, parsed.code, d, isRowToday ? currentSlot : null, dayRel, subOptWeek)
            : buildTeacherDaySchedule(ctx, parsed.code, d, isRowToday ? currentSlot : null, dayRel, subOptWeek);
          totalWeek += sch.total;
          doneWeek += (sch.doneCount || 0);
          const tag = `T${d + 1}`;
          if (sch.sang.length) weekRows.push(renderGridRow(false, sch.sangMap, sch.sang, tag, isRowToday, isCls));
          if (sch.chieu.length) weekRows.push(renderGridRow(true, sch.chieuMap, sch.chieu, tag, isRowToday, isCls));
        }
        if (totalWeek > 0) anyHasClasses = true;
        const bodyHtml = weekRows.length
          ? `<div class="thc-grid-wrap">${renderColsHeader(true)}${weekRows.join('')}</div>`
          : `<div class="thc-my-none">Tuần này không có tiết.</div>`;
        let cntText = 'Trống';
        if (totalWeek > 0) {
          if (doneWeek >= totalWeek) cntText = `✓ ${totalWeek}/${totalWeek} tiết`;
          else if (doneWeek > 0) cntText = `${doneWeek}/${totalWeek} tiết`;
          else cntText = `${totalWeek} tiết`;
        }
        const examBlk = isCls ? { count: 0, html: '' } : buildInlineTeacherExamsHtml(info.code, null, null);
        const svgExamSm = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/></svg>';
        const svgTeaAva = '<span class="thc-my-ava is-tea" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></span>';
        const svgClsAva = '<span class="thc-my-ava is-cls" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg></span>';
        const examCntBadge = examBlk.count > 0 ? `<span class="thc-my-exam-cnt">${svgExamSm}<span>${examBlk.count} thi</span></span>` : '';
        const bgRecWk = !isCls ? findSyncedBaoGiangTeacher(info.code, info.displayName) : null;
        const bgBtnHtml = bgRecWk
          ? `<button type="button" class="thc-my-share thc-my-bg-btn" data-open-bg="${escapeHtml(info.code)}" data-bg-name="${escapeHtml(info.displayName)}" title="Xem Báo giảng tuần" aria-label="Xem Báo giảng tuần"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/></svg></button>`
          : '';
        const collapsedSet = getCollapsedPinsSet();
        const isColWk = collapsedSet.has(pinKey);
        const headBtn = isCls
          ? `<button type="button" class="thc-my-name-btn is-class" data-open-cls="${escapeHtml(info.code)}" title="Bấm xem nhanh TKB lớp">${svgClsAva}<span>Lớp ${escapeHtml(info.displayName)} ›</span></button>`
          : `<button type="button" class="thc-my-name-btn" data-open-tea="${escapeHtml(info.code)}" title="Bấm xem nhanh TKB giáo viên">${svgTeaAva}<span>${escapeHtml(info.displayName)} ›</span></button>`;
        return `
          <div class="thc-my-item${isCls ? ' is-class-item' : ''}${isColWk ? ' is-collapsed' : ''}">
            <div class="thc-my-item-head">
              ${headBtn}
              <span class="thc-my-cnt ${totalWeek > 0 ? 'has' : ''}">${escapeHtml(cntText)}</span>
              ${examCntBadge}
              ${bgBtnHtml}
              <button type="button" class="thc-my-share" data-share-pin="${escapeHtml(pinKey)}" title="Gửi nhanh lịch tuần qua Zalo" aria-label="Gửi nhanh lịch"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg></button>
              <button type="button" class="thc-my-toggle" data-toggle-pin="${escapeHtml(pinKey)}" title="${isColWk ? 'Mở chi tiết' : 'Thu gọn'}" aria-label="${isColWk ? 'Mở chi tiết' : 'Thu gọn'}">${isColWk ? '▸' : '▾'}</button>
              <button type="button" class="thc-my-unpin" data-unpin-key="${escapeHtml(pinKey)}" aria-label="Bỏ ghim">✕</button>
            </div>
            ${bodyHtml}
            ${examBlk.html}
          </div>
        `;
      }).join('');

      const commonFreeWeekHtml = buildCommonFreeHtml(ctx, pinnedList, 'week', 0);
      return `${focusStripHtml}${weekPillBarHtml}<div class="thc-my-list">${itemsHtml}</div>${commonFreeWeekHtml}`;
    }

    // Chế độ Hôm nay / Ngày mai
    const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (_schedViewMode === 'tomorrow' ? 1 : 0));
    const dow = targetDate.getDay();
    const dayPrefix = _schedViewMode === 'tomorrow' ? 'Ngày mai' : 'Hôm nay';
    if (dow === 0) {
      const sunCards = pinnedList.map((pinKey) => {
        const parsed = parsePinKey(pinKey);
        const isCls = parsed.kind === 'class';
        const info = isCls ? resolveClassEntry(ctx, parsed.code) : resolveTeacherEntry(ctx, parsed.code);
        const examBlk = isCls ? { count: 0, html: '' } : buildInlineTeacherExamsHtml(info.code, null, null);
        const svgExamSm = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/></svg>';
        const svgTeaAva = '<span class="thc-my-ava is-tea" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></span>';
        const svgClsAva = '<span class="thc-my-ava is-cls" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg></span>';
        const examCntBadge = examBlk.count > 0 ? `<span class="thc-my-exam-cnt">${svgExamSm}<span>${examBlk.count} thi</span></span>` : '';
        const isColSun = getCollapsedPinsSet().has(pinKey);
        const headBtn = isCls
          ? `<button type="button" class="thc-my-name-btn is-class" data-open-cls="${escapeHtml(info.code)}">${svgClsAva}<span>Lớp ${escapeHtml(info.displayName)} ›</span></button>`
          : `<button type="button" class="thc-my-name-btn" data-open-tea="${escapeHtml(info.code)}">${svgTeaAva}<span>${escapeHtml(info.displayName)} ›</span></button>`;
        return `
          <div class="thc-my-item${isCls ? ' is-class-item' : ''}${isColSun ? ' is-collapsed' : ''}">
            <div class="thc-my-item-head">
              ${headBtn}
              <span class="thc-my-cnt">Chủ Nhật</span>
              ${examCntBadge}
              <button type="button" class="thc-my-toggle" data-toggle-pin="${escapeHtml(pinKey)}" title="${isColSun ? 'Mở chi tiết' : 'Thu gọn'}" aria-label="${isColSun ? 'Mở chi tiết' : 'Thu gọn'}">${isColSun ? '▸' : '▾'}</button>
              <button type="button" class="thc-my-unpin" data-unpin-key="${escapeHtml(pinKey)}" aria-label="Bỏ ghim">✕</button>
            </div>
            <div class="thc-my-none thc-my-none-row">
              <span>${dayPrefix} (Chủ Nhật) — không có tiết chính khóa.</span>
              <button type="button" class="thc-none-week-btn" data-thc-go-week="1">Xem cả tuần ›</button>
            </div>
            ${examBlk.html}
          </div>
        `;
      }).join('');
      return `${focusStripHtml}${weekPillBarHtml}<div class="thc-my-list">${sunCards}</div>`;
    }

    const targetFuture = getFutureTkbInfo(targetDate);
    if (targetFuture.isFuture) {
      const swSess = getSwitchableTodaySession();
      const targetShort = formatDateShortVn(targetDate);
      return `
        <div class="thc-future-empty-card">
          <div class="thc-fe-title">⏳ ${dayPrefix} (${DAY_NAMES[dow]}, ${targetShort}) chưa thuộc TKB đang mở</div>
          <div class="thc-fe-desc">Phiên TKB đang chọn bắt đầu áp dụng từ <strong>${escapeHtml(targetFuture.effDayName)}, ${escapeHtml(targetFuture.effVn)}</strong> (còn ${targetFuture.daysLeft} ngày).</div>
          <div class="thc-fe-acts">
            ${swSess ? `<button type="button" class="thc-fe-btn is-primary" data-thc-switch-sess="${escapeHtml(swSess.id)}">↩ Về TKB hiện hành${swSess.effShort ? ` (từ ${escapeHtml(swSess.effShort)})` : ''}</button>` : ''}
            <button type="button" class="thc-fe-btn is-soft" data-thc-go-week="1">📅 Xem lịch cả tuần (từ ${escapeHtml(targetFuture.effShort)})</button>
          </div>
        </div>
      `;
    }
    if (targetFuture.isPast) {
      const swSess = getSwitchableTodaySession();
      const targetShort = formatDateShortVn(targetDate);
      return `
        <div class="thc-future-empty-card">
          <div class="thc-fe-title">🕰️ ${dayPrefix} (${DAY_NAMES[dow]}, ${targetShort}) không thuộc TKB cũ</div>
          <div class="thc-fe-desc">Phiên TKB đang chọn chỉ áp dụng từ <strong>${escapeHtml(targetFuture.effVn)}</strong> đến <strong>${escapeHtml(targetFuture.endVn)}</strong> (đã có bản mới hơn).</div>
          <div class="thc-fe-acts">
            ${swSess ? `<button type="button" class="thc-fe-btn is-primary" data-thc-switch-sess="${escapeHtml(swSess.id)}">↩ Về TKB hiện hành${swSess.effShort ? ` (từ ${escapeHtml(swSess.effShort)})` : ''}</button>` : ''}
            <button type="button" class="thc-fe-btn is-soft" data-thc-go-week="1">📅 Xem lịch cả tuần (từ ${escapeHtml(targetFuture.effShort)})</button>
          </div>
        </div>
      `;
    }

    const effRel = isTodayView ? getDayRelationInWeek(dow, now) : 'future';
    const slotForHighlight = effRel === 'today' ? currentSlot : null;
    const subOptDay = shouldIgnoreSubForFutureTkb() ? { ignoreSub: true } : undefined;
    const itemsHtml = pinnedList.map((pinKey) => {
      const parsed = parsePinKey(pinKey);
      const isCls = parsed.kind === 'class';
      const sch = isCls
        ? buildClassDaySchedule(ctx, parsed.code, dow, slotForHighlight, effRel, subOptDay)
        : buildTeacherDaySchedule(ctx, parsed.code, dow, slotForHighlight, effRel, subOptDay);
      const alerts = isCls
        ? getClassDayAlerts({ code: sch.code, displayName: sch.displayName }, dow, subOptDay)
        : getTeacherDayAlerts({ code: sch.code, displayName: sch.displayName }, targetDate, dow, subOptDay);
      const alertsHtml = alerts.length
        ? `<div class="thc-my-alerts">${alerts.map((al) => `<span class="thc-my-alert ${al.cls}">${escapeHtml(al.text)}</span>`).join('')}</div>`
        : '';
      // Thanh tiến độ tuần theo thời gian thực (chỉ hiện cho GV khi xem tuần hiện hành)
      let wkProgHtml = '';
      if (!isCls && isTodayView) {
        try {
          const curDowNow = now.getDay(); // 1..6 (0=CN)
          const nowMinsProg = now.getHours() * 60 + now.getMinutes();
          let wkTotalP = 0;
          let wkDoneP = 0;
          for (let wd = 1; wd <= 6; wd++) {
            const wSch = buildTeacherDaySchedule(ctx, parsed.code, wd, null, 'future', subOptDay);
            const sArr = wSch.sang || [];
            const cArr = wSch.chieu || [];
            wkTotalP += sArr.length + cArr.length;
            if (curDowNow >= 1 && curDowNow <= 6) {
              if (wd < curDowNow) {
                wkDoneP += sArr.length + cArr.length;
              } else if (wd === curDowNow) {
                sArr.forEach((it) => { const m = getPeriodStartEndMins(false, it.pNum); if (m && nowMinsProg >= m.end) wkDoneP++; });
                cArr.forEach((it) => { const m = getPeriodStartEndMins(true, it.pNum); if (m && nowMinsProg >= m.end) wkDoneP++; });
              }
            }
          }
          if (wkTotalP > 0) {
            const wkRem = Math.max(0, wkTotalP - wkDoneP);
            const pct = Math.min(100, Math.round((wkDoneP / wkTotalP) * 100));
            const isAllDone = wkRem === 0;
            const bgRecP = findSyncedBaoGiangTeacher(sch.code, sch.displayName);
            const bgWkP = bgRecP ? pickBaoGiangWeek(bgRecP, now, { strict: true }) : null;
            const wkLbl = bgWkP && bgWkP.weekNum ? `Tuần ${bgWkP.weekNum}` : 'Tuần này';
            wkProgHtml = `
              <div style="margin:6px 10px 2px;padding:6px 10px;border-radius:9px;background:${isAllDone ? '#ecfdf5' : '#f8fafc'};border:1px solid ${isAllDone ? '#a7f3d0' : '#e2e8f0'};">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;font-weight:700;margin-bottom:4px;">
                  <span style="color:${isAllDone ? '#047857' : '#1e3a8a'};">⏳ ${wkLbl}: Đã dạy ${wkDoneP}/${wkTotalP} tiết</span>
                  <span style="color:${isAllDone ? '#059669' : '#0284c7'};">${isAllDone ? '✓ Hoàn thành tuần!' : `Còn ${wkRem} tiết`}</span>
                </div>
                <div style="height:4px;border-radius:999px;background:#e2e8f0;overflow:hidden;">
                  <div style="height:100%;width:${pct}%;border-radius:999px;background:${isAllDone ? 'linear-gradient(90deg,#10b981,#059669)' : 'linear-gradient(90deg,#2563eb,#0d9488)'};transition:width 0.3s ease;"></div>
                </div>
              </div>
            `;
          }
        } catch (_) {}
      }
      const bodyHtml = sch.total > 0
        ? `<div class="thc-grid-wrap">${renderColsHeader(false)}${renderGridRow(false, sch.sangMap, sch.sang, '', false, isCls)}${renderGridRow(true, sch.chieuMap, sch.chieu, '', false, isCls)}</div>`
        : `<div class="thc-my-none thc-my-none-row"><span>${dayPrefix} (${DAY_NAMES[dow]}) không có tiết ${isCls ? 'học' : 'dạy'}.</span><button type="button" class="thc-none-week-btn" data-thc-go-week="1">Xem cả tuần ›</button></div>`;
      // Hiện dòng nhắc bài giảng ngắn cho đúng các lớp đang có tiết hôm nay / ngày mai
      const dayNotePills = [];
      const seenNoteCls = new Set();
      [...(sch.sang || []), ...(sch.chieu || [])].forEach((it) => {
        const cName = String((isCls ? sch.displayName : (it.primaryClass || it.clsText)) || '').trim();
        const k = normalizeClassNoteKey(cName);
        if (!k || seenNoteCls.has(k)) return;
        const noteRec = getClassLessonNote(cName, classNotesMap);
        if (noteRec) {
          seenNoteCls.add(k);
          dayNotePills.push(`<button type="button" class="thc-cls-note-pill" data-edit-cls-note="${escapeHtml(noteRec.className || cName)}">📝 <strong>${escapeHtml(noteRec.className || cName)}:</strong> ${escapeHtml(noteRec.text)}</button>`);
        }
      });
      const dayNotesHtml = dayNotePills.length
        ? `<div class="thc-cls-notes-strip">${dayNotePills.join('')}</div>`
        : '';
      const examBlk = isCls ? { count: 0, html: '' } : buildInlineTeacherExamsHtml(sch.code, targetDate, `📝 Coi thi ${dayPrefix.toLowerCase()}`);
      const svgExamSm = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/></svg>';
      const svgTeaAva = '<span class="thc-my-ava is-tea" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></span>';
      const svgClsAva = '<span class="thc-my-ava is-cls" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg></span>';
      const examCntBadge = examBlk.count > 0 ? `<span class="thc-my-exam-cnt">${svgExamSm}<span>${examBlk.count} thi</span></span>` : '';
      const bgDayBlk = isCls ? { hasAny: false, html: '' } : buildInlineBaoGiangDayHtml(sch.code, sch.displayName, targetDate, dayPrefix.toLowerCase());
      const bgBtnDayHtml = bgDayBlk.hasAny
        ? `<button type="button" class="thc-my-share thc-my-bg-btn" data-open-bg="${escapeHtml(sch.code)}" data-bg-name="${escapeHtml(sch.displayName)}" title="Xem Báo giảng tuần" aria-label="Xem Báo giảng tuần"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/></svg></button>`
        : '';
      const isColDay = getCollapsedPinsSet().has(pinKey);
      const headBtn = isCls
        ? `<button type="button" class="thc-my-name-btn is-class" data-open-cls="${escapeHtml(sch.code)}" title="Bấm xem nhanh TKB lớp">${svgClsAva}<span>Lớp ${escapeHtml(sch.displayName)} ›</span></button>`
        : `<button type="button" class="thc-my-name-btn" data-open-tea="${escapeHtml(sch.code)}" title="Bấm xem nhanh TKB giáo viên">${svgTeaAva}<span>${escapeHtml(sch.displayName)} ›</span></button>`;
      return `
        <div class="thc-my-item${isCls ? ' is-class-item' : ''}${isColDay ? ' is-collapsed' : ''}">
          <div class="thc-my-item-head">
            ${headBtn}
            <span class="thc-my-cnt ${sch.total > 0 ? 'has' : ''}">${sch.total > 0 ? `${sch.total} tiết` : 'Trống'}</span>
            ${examCntBadge}
            ${bgBtnDayHtml}
            <button type="button" class="thc-my-share" data-share-pin="${escapeHtml(pinKey)}" title="Gửi nhanh lịch qua Zalo" aria-label="Gửi nhanh lịch"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg></button>
            <button type="button" class="thc-my-toggle" data-toggle-pin="${escapeHtml(pinKey)}" title="${isColDay ? 'Mở chi tiết' : 'Thu gọn'}" aria-label="${isColDay ? 'Mở chi tiết' : 'Thu gọn'}">${isColDay ? '▸' : '▾'}</button>
            <button type="button" class="thc-my-unpin" data-unpin-key="${escapeHtml(pinKey)}" aria-label="Bỏ ghim">✕</button>
          </div>
          ${alertsHtml}
          ${wkProgHtml}
          ${bodyHtml}
          ${bgDayBlk.html}
          ${examBlk.html}
          ${dayNotesHtml}
        </div>
      `;
    }).join('');

    const commonFreeHtml = buildCommonFreeHtml(ctx, pinnedList, _schedViewMode, dow);
    return `${focusStripHtml}${weekPillBarHtml}<div class="thc-my-list">${itemsHtml}</div>${commonFreeHtml}`;
  }

  function getAllClassesForPicker() {
    const ctx = getActiveTimetableContext();
    const list = (ctx && Array.isArray(ctx.classesList)) ? ctx.classesList : [];
    return list
      .filter((c) => c && c.name)
      .map((c) => ({
        value: CLASS_PIN_PREFIX + c.name,
        label: `Lớp ${c.displayName || c.name}`,
        sub: c.totalPeriods ? `${c.totalPeriods} tiết/tuần` : ''
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi', { numeric: true }));
  }

  function getAllTeachersForPicker() {
    const ctx = getActiveTimetableContext();
    const seen = new Map();
    if (ctx && Array.isArray(ctx.teachersList) && ctx.teachersList.length) {
      ctx.teachersList.forEach((t) => {
        if (!t || !t.name) return;
        const disp = t.displayName || ctx.resolver.teacher(t.name) || t.name;
        seen.set(t.name, { value: t.name, label: disp, sub: disp !== t.name ? `Mã FET: ${t.name}` : '' });
      });
    } else {
      const sel = document.getElementById('selObsTargetTeacher');
      if (sel && sel.options.length > 1) {
        Array.from(sel.options).filter((o) => o.value).forEach((o) => {
          seen.set(o.value, { value: o.value, label: o.textContent.trim(), sub: '' });
        });
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  }

  function closePinPicker() {
    if (_pinPickerEl) _pinPickerEl.classList.remove('open');
  }

  function notifyUser(msg, title, tone) {
    if (typeof global.showAppAlert === 'function') {
      global.showAppAlert(msg, title || 'Thông báo', tone || 'warn');
    } else if (typeof global.showAppToast === 'function') {
      global.showAppToast(msg);
    }
  }

  function openMultiTeacherPinPicker() {
    const allTeachers = getAllTeachersForPicker();
    const allClasses = getAllClassesForPicker();
    if (!allTeachers.length && !allClasses.length) {
      notifyUser('Chưa có dữ liệu Giáo viên / Lớp học. Hãy mở hoặc đồng bộ 1 phiên TKB trước.', 'Chưa có dữ liệu TKB', 'warn');
      return;
    }

    if (!_pinPickerEl) {
      const wrap = document.createElement('div');
      wrap.id = 'todayPinPickerBackdrop';
      wrap.className = 'mp-backdrop';
      wrap.innerHTML = `
        <div class="mp-sheet" role="dialog" aria-modal="true" aria-labelledby="tpTitle">
          <div class="mp-head">
            <div class="mp-title" id="tpTitle">⭐ Ghim GV / Lớp lên Hôm nay</div>
            <button type="button" class="mp-close" id="btnCloseTp" aria-label="Đóng">✕</button>
          </div>
          <div class="tp-mode-tabs" id="tpModeTabs">
            <button type="button" class="tp-mode-tab active" data-tp-tab="teacher">👩‍🏫 Giáo viên</button>
            <button type="button" class="tp-mode-tab" data-tp-tab="class">🏫 Lớp học</button>
          </div>
          <div class="mp-search-wrap">
            <input type="text" inputmode="search" id="tpSearchInput" class="mp-search" placeholder="🔍 Tìm nhanh tên GV hoặc Lớp..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
          </div>
          <div class="mp-list" id="tpList"></div>
          <div class="mp-footer-bar">
            <button type="button" class="mp-footer-btn mp-footer-clear" id="btnTpClearAll">✕ Bỏ chọn hết</button>
            <button type="button" class="mp-footer-btn mp-footer-done" id="btnTpDone">✓ Xong (0)</button>
          </div>
        </div>
      `;
      document.body.appendChild(wrap);
      wrap.querySelector('#btnCloseTp').addEventListener('click', closePinPicker);
      _pinPickerEl = wrap;
    }

    const searchInp = _pinPickerEl.querySelector('#tpSearchInput');
    const listEl = _pinPickerEl.querySelector('#tpList');
    const doneBtn = _pinPickerEl.querySelector('#btnTpDone');
    const clearBtn = _pinPickerEl.querySelector('#btnTpClearAll');
    const tabBtns = _pinPickerEl.querySelectorAll('.tp-mode-tab');

    const ctx = getActiveTimetableContext();
    const selectedSet = new Set(
      getPinnedTeachers().map((k) => {
        const p = parsePinKey(k);
        if (p.kind === 'class') return CLASS_PIN_PREFIX + (ctx ? resolveClassEntry(ctx, p.code).code : p.code);
        return ctx ? resolveTeacherEntry(ctx, p.code).code : p.code;
      })
    );

    let activeTab = 'teacher';
    const countSelected = () => {
      let tea = 0, cls = 0;
      selectedSet.forEach((v) => { if (v.startsWith(CLASS_PIN_PREFIX)) cls++; else tea++; });
      return { tea, cls };
    };
    const updateDoneLabel = () => {
      const c = countSelected();
      const parts = [];
      if (c.tea) parts.push(`${c.tea} GV`);
      if (c.cls) parts.push(`${c.cls} lớp`);
      doneBtn.textContent = parts.length ? `✓ Xong (${parts.join(', ')})` : '✓ Xong (0)';
      tabBtns.forEach((tb) => {
        const kind = tb.dataset.tpTab;
        tb.classList.toggle('active', kind === activeTab);
        tb.textContent = kind === 'class'
          ? `🏫 Lớp học (${allClasses.length}${c.cls ? ' • ' + c.cls + '✓' : ''})`
          : `👩‍🏫 Giáo viên (${allTeachers.length}${c.tea ? ' • ' + c.tea + '✓' : ''})`;
      });
    };

    const renderPickerList = (filterRaw) => {
      const q = stripVi(filterRaw || '');
      const pool = activeTab === 'class' ? allClasses : allTeachers;
      const filtered = q
        ? pool.filter((t) => stripVi(`${t.label} ${t.value}`).includes(q))
        : pool;
      listEl.innerHTML = '';
      if (!filtered.length) {
        listEl.innerHTML = `<div class="mp-empty">Không tìm thấy ${activeTab === 'class' ? 'Lớp học' : 'Giáo viên'} phù hợp.</div>`;
        return;
      }
      filtered.forEach((t) => {
        const isSel = selectedSet.has(t.value);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mp-option' + (isSel ? ' selected' : '');
        const left = document.createElement('div');
        left.style.cssText = 'display:flex;flex-direction:column;gap:1px;min-width:0;flex:1;';
        const nm = document.createElement('span');
        nm.textContent = t.label;
        left.appendChild(nm);
        if (t.sub) {
          const sb = document.createElement('span');
          sb.textContent = t.sub;
          sb.style.cssText = 'font-size:11.5px;font-weight:500;color:#64748b;';
          left.appendChild(sb);
        }
        btn.appendChild(left);
        const chk = document.createElement('span');
        chk.className = 'mp-check';
        chk.textContent = isSel ? '✓' : '';
        btn.appendChild(chk);

        btn.addEventListener('click', () => {
          if (selectedSet.has(t.value)) selectedSet.delete(t.value);
          else selectedSet.add(t.value);
          const nowSel = selectedSet.has(t.value);
          btn.classList.toggle('selected', nowSel);
          chk.textContent = nowSel ? '✓' : '';
          updateDoneLabel();
        });
        listEl.appendChild(btn);
      });
    };

    tabBtns.forEach((tb) => {
      tb.onclick = () => {
        activeTab = tb.dataset.tpTab === 'class' ? 'class' : 'teacher';
        searchInp.value = '';
        searchInp.placeholder = activeTab === 'class' ? '🔍 Tìm nhanh tên Lớp (vd: 10A1, 12A)...' : '🔍 Tìm nhanh tên GV (có dấu hoặc không dấu)...';
        updateDoneLabel();
        renderPickerList('');
      };
    });

    let tpComposing = false;
    searchInp.value = '';
    searchInp.oncompositionstart = () => { tpComposing = true; };
    searchInp.oncompositionend = () => { tpComposing = false; renderPickerList(searchInp.value); };
    searchInp.oninput = (e) => {
      if (tpComposing || (e && e.isComposing)) return;
      renderPickerList(searchInp.value);
    };

    clearBtn.onclick = () => {
      selectedSet.clear();
      updateDoneLabel();
      renderPickerList(searchInp.value);
    };
    doneBtn.onclick = () => {
      const orderedTea = allTeachers.filter((t) => selectedSet.has(t.value)).map((t) => t.value);
      const orderedCls = allClasses.filter((c) => selectedSet.has(c.value)).map((c) => c.value);
      setPinnedTeachers([...orderedTea, ...orderedCls]);
      closePinPicker();
      renderHomeCard();
    };

    updateDoneLabel();
    renderPickerList('');
    _pinPickerEl.classList.add('open');
  }

  let _lastRenderedHomeHtml = '';
  let _lastRenderedPaneBodyHtml = '';
  let _lastRenderedHeroSig = '';
  let _homeRenderDebounceTimer = null;

  function scheduleHomeCardRender(delayMs) {
    if (_homeRenderDebounceTimer) clearTimeout(_homeRenderDebounceTimer);
    _homeRenderDebounceTimer = setTimeout(() => {
      _homeRenderDebounceTimer = null;
      renderHomeCard();
    }, typeof delayMs === 'number' ? delayMs : 70);
  }

  // ==================== POPUP XEM NHANH TRỰC BAN & DẠY THAY NGAY TRÊN TAB HÔM NAY ====================
  function openQuickDutyModal(initColIdx, initSessIdx, initPeriodIdx) {
    const old = document.getElementById('thcQuickDutyBackdrop');
    if (old) old.remove();

    const ctx = getActiveTimetableContext();
    const bridge = global.__TKB_APP_BRIDGE__;
    const appState = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    const slotNow = detectCurrentSlotLabel();
    const liveDuty = getLiveDutySummary(slotNow);
    const now = new Date();
    const defaultCol = findDayColIdx(ctx && ctx.gridSpec, now.getDay());
    const defaultSess = slotNow && slotNow.session === 'Chiều' ? 1 : 0;
    const pMatch = slotNow && slotNow.period ? String(slotNow.period).match(/(\d+)/) : null;
    const defaultPer = pMatch ? (Number(pMatch[1]) - 1) : 0;

    let curCol = (typeof initColIdx === 'number' && !isNaN(initColIdx) && initColIdx >= 0) ? initColIdx : defaultCol;
    let curSess = (typeof initSessIdx === 'number' && !isNaN(initSessIdx) && initSessIdx >= 0) ? initSessIdx : defaultSess;
    let curPer = (typeof initPeriodIdx === 'number' && !isNaN(initPeriodIdx) && initPeriodIdx >= 0) ? initPeriodIdx : (defaultPer >= 0 ? defaultPer : 0);
    let curGrade = 'ALL';

    const backdrop = document.createElement('div');
    backdrop.id = 'thcQuickDutyBackdrop';
    backdrop.className = 'mp-bulletin-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9950;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:12px;';
    document.body.appendChild(backdrop);

    const closeModal = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

    const renderBody = () => {
      const classesList = (appState && Array.isArray(appState.classesList)) ? appState.classesList : [];
      const adjInfo = typeof global.getSubstituteAdjustedTeacherCells === 'function'
        ? global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true })
        : null;
      const dayLbl = (ctx && ctx.gridSpec && ctx.gridSpec.dayCols && ctx.gridSpec.dayCols[curCol])
        ? ctx.gridSpec.dayCols[curCol].label
        : (DAY_NAMES[now.getDay()] || 'Hôm nay');
      const sessLbl = curSess === 1 ? 'Chiều' : 'Sáng';
      const activeItems = [];
      const emptyNames = [];
      const gradesSet = new Set();

      classesList.forEach((cls) => {
        const clsLabel = String(cls.displayName || cls.name || '').trim();
        const gm = clsLabel.match(/^(10|11|12)/);
        const gKey = gm ? gm[1] : 'Khác';
        gradesSet.add(gKey);
        if (curGrade !== 'ALL' && gKey !== curGrade) return;
        let entries = null;
        if (adjInfo && adjInfo.classCellsMap && curCol >= 0) {
          const k1 = clsLabel.toLowerCase();
          const k2 = String(cls.name || '').trim().toLowerCase();
          const cg = adjInfo.classCellsMap.get(k1) || adjInfo.classCellsMap.get(k2);
          if (cg && cg[curSess] && cg[curSess][curPer]) entries = cg[curSess][curPer][curCol];
        }
        if (!entries && curCol >= 0) {
          const c = cls.timetable && cls.timetable.cells && cls.timetable.cells[curSess];
          entries = (c && c[curPer] && c[curPer][curCol]) || [];
        }
        const list = Array.isArray(entries) ? entries.filter(Boolean) : [];
        if (list.length) {
          const e0 = list[0];
          const subj = String(e0.subject || '').trim();
          const rawTeaArr = Array.isArray(e0.teachers) && e0.teachers.length
            ? e0.teachers
            : (e0.teacher ? [e0.teacher] : []);
          const teaShort = rawTeaArr.map((rt) => {
            const info = ctx ? resolveTeacherEntry(ctx, String(rt || '').trim()) : { code: rt, displayName: rt };
            return info.code || compactShortTeacher(info.displayName, ctx);
          }).filter(Boolean).join(', ');
          const changed = list.some((x) => !!(x && (x.changeTag || x.isSub || x.isAdded || x.isSwapped)));
          activeItems.push({ cls: clsLabel, subj, tea: teaShort, changed });
        } else {
          emptyNames.push(clsLabel);
        }
      });

      const ns = liveDuty && liveDuty.nextSlot ? liveDuty.nextSlot : null;
      const isAtNow = curCol === defaultCol && curSess === defaultSess && curPer === (defaultPer >= 0 ? defaultPer : 0);
      const isAtNext = !!(ns && curCol === ns.colIdx && curSess === ns.sessIdx && curPer === ns.periodIdx);
      const grades = ['ALL'].concat(['10', '11', '12'].filter((g) => gradesSet.has(g)));

      backdrop.innerHTML = `
        <div style="width:100%;max-width:520px;max-height:86dvh;background:var(--tkb-theme-bg,#f5f7fa);border-radius:22px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 48px rgba(15,35,70,0.28);border:1px solid rgba(255,255,255,0.94);">
          <div style="padding:12px 15px;background:var(--tkb-theme-bar,linear-gradient(90deg,#2563eb 0%,#3b82f6 55%,#569ef8 100%));color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="min-width:0;">
              <div style="font-size:14.5px;font-weight:700;line-height:1.25;">Trực ban nhanh</div>
              <div style="font-size:11.6px;color:rgba(255,255,255,0.9);margin-top:2px;">${escapeHtml(dayLbl)} • ${sessLbl} Tiết ${curPer + 1} • Đang học ${activeItems.length}/${activeItems.length + emptyNames.length} lớp</div>
            </div>
            <button type="button" id="btnCloseQuickDuty" style="width:32px;height:32px;border-radius:11px;border:1px solid rgba(255,255,255,0.42);background:rgba(255,255,255,0.22);color:#fff;font-size:15px;font-weight:700;cursor:pointer;flex-shrink:0;">✕</button>
          </div>
          <div style="padding:10px 12px 8px;background:var(--tkb-theme-bg,#f5f7fa);border-bottom:1px solid var(--tkb-theme-border,rgba(37,99,235,0.2));display:flex;flex-direction:column;gap:7px;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
              <button type="button" data-qd-sess="0" style="height:34px;padding:0 10px;border-radius:999px;border:1px solid ${curSess === 0 ? 'transparent' : 'var(--tkb-theme-border,rgba(37,99,235,0.24))'};background:${curSess === 0 ? 'var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6))' : '#ffffff'};color:${curSess === 0 ? '#ffffff' : 'var(--tkb-theme-accent-dark,#1d4ed8)'};font-size:12.5px;font-weight:700;cursor:pointer;">☀️ Buổi Sáng</button>
              <button type="button" data-qd-sess="1" style="height:34px;padding:0 10px;border-radius:999px;border:1px solid ${curSess === 1 ? 'transparent' : 'var(--tkb-theme-border,rgba(37,99,235,0.24))'};background:${curSess === 1 ? 'var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6))' : '#ffffff'};color:${curSess === 1 ? '#ffffff' : 'var(--tkb-theme-accent-dark,#1d4ed8)'};font-size:12.5px;font-weight:700;cursor:pointer;">🌤️ Buổi Chiều</button>
            </div>
            <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;">
              ${[0, 1, 2, 3, 4].map((pIdx) => `<button type="button" data-qd-per="${pIdx}" style="height:32px;padding:0 2px;border-radius:999px;border:1px solid ${curPer === pIdx ? 'transparent' : 'var(--tkb-theme-border,rgba(37,99,235,0.22))'};background:${curPer === pIdx ? 'var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6))' : '#ffffff'};color:${curPer === pIdx ? '#ffffff' : '#334155'};font-size:12px;font-weight:700;cursor:pointer;">Tiết ${pIdx + 1}</button>`).join('')}
            </div>
            <div style="display:grid;grid-template-columns:repeat(${grades.length},minmax(0,1fr));gap:5px;">
              ${grades.map((g) => `<button type="button" data-qd-grade="${g}" style="height:32px;padding:0 4px;border-radius:999px;border:1px solid ${curGrade === g ? 'var(--tkb-theme-accent,#2563eb)' : 'var(--tkb-theme-border,rgba(37,99,235,0.22))'};background:${curGrade === g ? 'var(--tkb-theme-soft,#eff6ff)' : '#ffffff'};color:${curGrade === g ? 'var(--tkb-theme-accent-dark,#1d4ed8)' : '#475569'};font-size:12px;font-weight:700;cursor:pointer;">${g === 'ALL' ? 'Tất cả' : 'K' + g}</button>`).join('')}
            </div>
          </div>
          <div style="padding:10px 12px;overflow-y:auto;flex:1 1 auto;min-height:0;">
            ${activeItems.length
              ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;">
                  ${activeItems.map((it) => `
                    <div style="padding:7px 9px;border-radius:12px;border:1px solid ${it.changed ? '#0284c7' : 'var(--tkb-theme-border,rgba(37,99,235,0.24))'};border-left:3.5px solid ${it.changed ? '#0284c7' : 'var(--tkb-theme-accent,#2563eb)'};background:${it.changed ? '#f0f9ff' : '#ffffff'};min-width:0;box-shadow:0 2px 6px rgba(15,35,70,0.04);">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
                        <strong style="font-size:13px;color:#0f172a;">${escapeHtml(it.cls)}</strong>
                        ${it.changed ? '<span style="font-size:10px;font-weight:700;color:#0369a1;background:#e0f2fe;padding:1px 6px;border-radius:999px;">Thay</span>' : ''}
                      </div>
                      <div style="font-size:12px;color:#334155;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;"><strong style="color:var(--tkb-theme-accent-dark,#1d4ed8);">${escapeHtml(it.subj || '—')}</strong> · ${escapeHtml(it.tea || '—')}</div>
                    </div>
                  `).join('')}
                </div>`
              : '<div style="padding:18px;text-align:center;color:#64748b;font-size:13px;">Không có lớp nào đang học trong tiết này.</div>'}
            ${emptyNames.length ? `<div style="margin-top:10px;padding:8px 10px;border-radius:12px;background:#ffffff;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.2));font-size:12px;color:#475569;line-height:1.5;"><strong>Trống / Nghỉ (${emptyNames.length} lớp):</strong> ${escapeHtml(emptyNames.join(', '))}</div>` : ''}
          </div>
          <div style="padding:10px 12px;background:#ffffff;border-top:1px solid rgba(15,35,70,0.08);display:grid;grid-template-columns:1fr auto;gap:8px;">
            <button type="button" id="btnQdGoFull" style="height:38px;padding:0 14px;border-radius:999px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.26));background:var(--tkb-theme-soft,#eff6ff);color:var(--tkb-theme-accent-dark,#1d4ed8);font-size:12.5px;font-weight:700;cursor:pointer;">Mở tab Trực ban đầy đủ ›</button>
            <button type="button" id="btnQdCloseFoot" style="height:38px;padding:0 16px;border-radius:999px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.22));background:#ffffff;color:#334155;font-size:12.5px;font-weight:700;cursor:pointer;">Đóng</button>
          </div>
        </div>
      `;

      backdrop.querySelector('#btnCloseQuickDuty')?.addEventListener('click', closeModal);
      backdrop.querySelector('#btnQdCloseFoot')?.addEventListener('click', closeModal);
      backdrop.querySelectorAll('[data-qd-sess]').forEach((b) => {
        b.addEventListener('click', () => { curSess = Number(b.dataset.qdSess) === 1 ? 1 : 0; renderBody(); });
      });
      backdrop.querySelectorAll('[data-qd-per]').forEach((b) => {
        b.addEventListener('click', () => { curPer = Math.max(0, Math.min(4, Number(b.dataset.qdPer) || 0)); renderBody(); });
      });
      backdrop.querySelectorAll('[data-qd-grade]').forEach((b) => {
        b.addEventListener('click', () => { curGrade = b.dataset.qdGrade || 'ALL'; renderBody(); });
      });
      backdrop.querySelector('#btnQdGoFull')?.addEventListener('click', () => {
        closeModal();
        if (bridge && typeof bridge.openDutySlot === 'function') bridge.openDutySlot(curCol, curSess, curPer);
        else goTab('audit');
      });
    };

    renderBody();
  }

  function openQuickSubstituteModal() {
    const old = document.getElementById('thcQuickSubBackdrop');
    if (old) old.remove();

    const todaySub = getTodaySubstitutesData();
    const fullWeek = loadActiveSubPlanAndAbsences();
    const weekPlan = Array.isArray(fullWeek.plan) ? fullWeek.plan : [];
    let scope = todaySub.items.length > 0 ? 'today' : 'week';

    const backdrop = document.createElement('div');
    backdrop.id = 'thcQuickSubBackdrop';
    backdrop.className = 'mp-bulletin-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9950;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:12px;';
    document.body.appendChild(backdrop);

    const closeModal = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

    const renderBody = () => {
      const list = scope === 'today'
        ? todaySub.items.map((x) => x.summary)
        : weekPlan.map((p) => String((p && p.text) || '').replace(/^\s*[•\-]\s*/, '').trim()).filter(Boolean);

      backdrop.innerHTML = `
        <div style="width:100%;max-width:520px;max-height:86dvh;background:#ffffff;border-radius:14px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 18px 44px rgba(15,23,42,0.28);border:1px solid #cbd5e1;">
          <div style="padding:10px 13px;background:linear-gradient(135deg,#0f766e,#0d9488);color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="display:flex;align-items:flex-start;gap:8px;min-width:0;">
              <span aria-hidden="true" style="font-size:16px;line-height:1.2;flex-shrink:0;">🔄</span>
              <div style="min-width:0;">
                <div style="font-size:14px;font-weight:700;line-height:1.25;">Dạy thay &amp; Biến động</div>
                <div style="font-size:11.6px;color:#ccfbf1;margin-top:1px;">${escapeHtml(fullWeek.sourceLabel || 'Đồng bộ trực tiếp từ tab Dạy thay')}</div>
              </div>
            </div>
            <button type="button" id="btnCloseQuickSub" style="width:30px;height:30px;border-radius:999px;border:1px solid rgba(255,255,255,0.4);background:rgba(255,255,255,0.16);color:#fff;font-size:15px;font-weight:700;cursor:pointer;flex-shrink:0;">✕</button>
          </div>
          <div style="padding:8px 10px 6px;background:#f0fdfa;border-bottom:1px solid #99f6e4;display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" data-qs-scope="today" style="height:34px;padding:0 8px;border-radius:8px;border:1px solid ${scope === 'today' ? '#0f766e' : '#cbd5e1'};background:${scope === 'today' ? '#0d9488' : '#ffffff'};color:${scope === 'today' ? '#ffffff' : '#0f766e'};font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;">Hôm nay (${todaySub.items.length})</button>
            <button type="button" data-qs-scope="week" style="height:34px;padding:0 8px;border-radius:8px;border:1px solid ${scope === 'week' ? '#0f766e' : '#cbd5e1'};background:${scope === 'week' ? '#0d9488' : '#ffffff'};color:${scope === 'week' ? '#ffffff' : '#0f766e'};font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;">Cả tuần (${weekPlan.length})</button>
          </div>
          <div style="padding:8px 10px;overflow-y:auto;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:6px;">
            ${scope === 'today' && todaySub.absences.length ? `<div style="padding:6px 9px;border-radius:8px;background:#fff7ed;border:1px solid #fdba74;font-size:11.8px;color:#9a3412;"><strong>GV báo nghỉ hôm nay (${todaySub.absences.length}):</strong> ${escapeHtml(todaySub.absences.map((a) => `${a.teacher}${a.session ? ` (${a.session})` : ''}`).join(', '))}</div>` : ''}
            ${list.length
              ? list.map((txt, idx) => `
                <div style="padding:7px 9px;border-radius:9px;border:1px solid #cbd5e1;border-left:3.5px solid #0d9488;background:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.2px;color:#1e293b;line-height:1.38;">
                  <span style="min-width:0;flex:1;">${escapeHtml(txt)}</span>
                  <button type="button" data-qs-remind="${idx}" style="padding:3px 9px;border-radius:999px;border:1px solid #99f6e4;background:#f0fdfa;color:#0f766e;font-size:11px;font-weight:700;cursor:pointer;flex-shrink:0;">Nhắc</button>
                </div>`).join('')
              : `<div style="padding:18px;text-align:center;color:#64748b;font-size:12.5px;">${scope === 'today' ? 'Chưa có tiết dạy thay / đổi giờ nào trong hôm nay.' : 'Chưa có tiết dạy thay / đổi giờ nào trong tuần này.'}</div>`}
          </div>
          <div style="padding:8px 10px;background:#f8fafc;border-top:1px solid #e2e8f0;display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" id="btnQsOpenSubLog" style="height:36px;padding:0 8px;border-radius:9px;border:1px solid #5eead4;background:#f0fdfa;color:#0f766e;font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;">Sổ Dạy thay Web</button>
            <button type="button" id="btnQsGoFull" style="height:36px;padding:0 8px;border-radius:9px;border:1px solid #93c5fd;background:#eff6ff;color:#1d4ed8;font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;">Mở tab Dạy thay ›</button>
          </div>
        </div>
      `;

      backdrop.querySelector('#btnCloseQuickSub')?.addEventListener('click', closeModal);
      backdrop.querySelectorAll('[data-qs-scope]').forEach((b) => {
        b.addEventListener('click', () => { scope = b.dataset.qsScope === 'today' ? 'today' : 'week'; renderBody(); });
      });
      backdrop.querySelectorAll('[data-qs-remind]').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.dataset.qsRemind);
          const txt = list[i] || '';
          if (!txt) return;
          const msg = `Kính gửi Thầy/Cô, nhà trường xin nhắc lịch dạy thay:\n• ${txt}`;
          if (global.TkbReminderShare && typeof global.TkbReminderShare.shareReminderText === 'function') {
            global.TkbReminderShare.shareReminderText('Nhắc lịch dạy thay', msg);
          } else if (navigator.clipboard) {
            navigator.clipboard.writeText(msg).catch(() => {});
          }
        });
      });
      backdrop.querySelector('#btnQsOpenSubLog')?.addEventListener('click', () => {
        closeModal();
        if (global.SubLogPortal && typeof global.SubLogPortal.openModal === 'function') global.SubLogPortal.openModal('list');
      });
      backdrop.querySelector('#btnQsGoFull')?.addEventListener('click', () => {
        closeModal();
        goTab('substitute');
      });
    };

    renderBody();
  }

  function computeTodayShiftAndFreeStats(slot, liveDuty) {
    const ctx = getActiveTimetableContext();
    const bridge = global.__TKB_APP_BRIDGE__;
    const appState = (bridge && typeof bridge.getState === 'function') ? bridge.getState() : null;
    const classesList = (appState && Array.isArray(appState.classesList) && appState.classesList.length)
      ? appState.classesList
      : ((ctx && Array.isArray(ctx.classesList)) ? ctx.classesList : []);
    const teachersList = (appState && Array.isArray(appState.teachersList) && appState.teachersList.length)
      ? appState.teachersList
      : ((ctx && Array.isArray(ctx.teachersList)) ? ctx.teachersList : []);
    if (!classesList.length && !teachersList.length) return null;

    const adjInfo = typeof global.getSubstituteAdjustedTeacherCells === 'function'
      ? global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true })
      : null;

    const now = new Date();
    const todayDow = now.getDay();
    let targetCol = (liveDuty && typeof liveDuty.colIdx === 'number' && liveDuty.colIdx >= 0)
      ? liveDuty.colIdx
      : (todayDow >= 1 && todayDow <= 6 ? todayDow - 1 : 0);
    let targetSess = (liveDuty && liveDuty.isLive && typeof liveDuty.sessIdx === 'number')
      ? liveDuty.sessIdx
      : ((liveDuty && liveDuty.nextSlot) ? liveDuty.nextSlot.sessIdx : (slot && slot.session === 'Chiều' ? 1 : 0));
    let targetPer = (liveDuty && liveDuty.isLive && typeof liveDuty.periodIdx === 'number' && liveDuty.periodIdx >= 0)
      ? liveDuty.periodIdx
      : ((liveDuty && liveDuty.nextSlot) ? liveDuty.nextSlot.periodIdx : 0);
    if (liveDuty && !liveDuty.isLive && liveDuty.nextSlot && typeof liveDuty.nextSlot.colIdx === 'number') {
      targetCol = liveDuty.nextSlot.colIdx;
    }

    const dayCol = (todayDow >= 1 && todayDow <= 6) ? (todayDow - 1) : targetCol;
    let morningClasses = 0;
    let afternoonClasses = 0;
    classesList.forEach((cls) => {
      const clsLabel = String(cls.displayName || cls.name || '').trim();
      const k1 = clsLabel.toLowerCase();
      const k2 = String(cls.name || '').trim().toLowerCase();
      const adjGrid = (adjInfo && adjInfo.classCellsMap)
        ? (adjInfo.classCellsMap.get(k1) || adjInfo.classCellsMap.get(k2))
        : null;
      const hasAnyInSess = (sIdx) => {
        for (let p = 0; p < 5; p++) {
          let entries = adjGrid && adjGrid[sIdx] && adjGrid[sIdx][p] ? adjGrid[sIdx][p][dayCol] : null;
          if (!entries) {
            const c = cls.timetable && cls.timetable.cells && cls.timetable.cells[sIdx];
            entries = (c && c[p] && c[p][dayCol]) || [];
          }
          if (Array.isArray(entries) && entries.filter(Boolean).length > 0) return true;
        }
        return false;
      };
      if (hasAnyInSess(0)) morningClasses++;
      if (hasAnyInSess(1)) afternoonClasses++;
    });

    const getTeaEntries = (tea, sIdx, pIdx, cIdx) => {
      const tName = String(tea.name || '').trim();
      const tDisp = String(tea.displayName || tea.name || '').trim();
      let entries = null;
      if (adjInfo && adjInfo.teacherCellsMap) {
        let tg = adjInfo.teacherCellsMap.get(tName) || adjInfo.teacherCellsMap.get(tDisp);
        if (!tg) {
          const tLow = tName.toLowerCase();
          const dLow = tDisp.toLowerCase();
          for (const [mk, mv] of adjInfo.teacherCellsMap.entries()) {
            const ml = String(mk || '').trim().toLowerCase();
            if (ml === tLow || ml === dLow) { tg = mv; break; }
          }
        }
        if (tg && tg[sIdx] && tg[sIdx][pIdx]) entries = tg[sIdx][pIdx][cIdx];
      }
      if (!entries) {
        const tc = tea.timetable && tea.timetable.cells && tea.timetable.cells[sIdx];
        entries = (tc && tc[pIdx] && tc[pIdx][cIdx]) || [];
      }
      return Array.isArray(entries) ? entries.filter(Boolean) : [];
    };

    const freeList = [];
    let onCampusFreeCount = 0;
    teachersList.forEach((tea) => {
      const curEntries = getTeaEntries(tea, targetSess, targetPer, targetCol);
      if (curEntries.length > 0) return;
      let sessBusy = 0;
      let subj = '';
      for (let p = 0; p < 5; p++) {
        const es = getTeaEntries(tea, targetSess, p, targetCol);
        if (es.length > 0) {
          sessBusy++;
          if (!subj && es[0] && es[0].subject) subj = String(es[0].subject).trim();
        }
      }
      if (!subj) {
        const allCells = tea.timetable && tea.timetable.cells;
        if (Array.isArray(allCells)) {
          outer: for (let s = 0; s < allCells.length; s++) {
            for (let p = 0; p < (allCells[s] || []).length; p++) {
              for (let d = 0; d < ((allCells[s][p]) || []).length; d++) {
                const arr = allCells[s][p][d];
                if (Array.isArray(arr) && arr[0] && arr[0].subject) {
                  subj = String(arr[0].subject).trim();
                  break outer;
                }
              }
            }
          }
        }
      }
      if (sessBusy > 0) onCampusFreeCount++;
      const tDisp = String(tea.displayName || tea.name || '').trim();
      freeList.push({
        name: tDisp,
        shortName: compactShortTeacher(tDisp, ctx),
        subject: subj || 'Khác',
        sessBusy
      });
    });

    const isLiveNow = !!(liveDuty && liveDuty.isLive);
    const slotTag = `${targetSess === 1 ? 'Chiều' : 'Sáng'} Tiết ${targetPer + 1}`;
    return {
      colIdx: targetCol,
      sessIdx: targetSess,
      periodIdx: targetPer,
      isLiveNow,
      slotTag,
      hasSubOverlay: Boolean(adjInfo && adjInfo.planCount > 0),
      freeCount: freeList.length,
      onCampusFreeCount,
      totalTeachers: teachersList.length,
      morningClasses,
      afternoonClasses,
      totalClasses: classesList.length,
      freeList
    };
  }

  function openQuickWeeklyDutyModal() {
    const old = document.getElementById('thcQuickWkDutyBackdrop');
    if (old) old.remove();

    const ctx = getActiveTimetableContext();
    const now = new Date();
    const todayCol = findDayColIdx(ctx && ctx.gridSpec, now.getDay());
    const dayLabels = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    let dMap = {};
    try { dMap = JSON.parse(localStorage.getItem(WEEKLY_DUTY_KEY) || '{}') || {}; } catch (_) {}
    const fmtList = (v) => (Array.isArray(v) ? v : (v ? [v] : [])).filter(Boolean).map((t) => {
      const info = ctx ? resolveTeacherEntry(ctx, t) : { displayName: t };
      return compactShortTeacher(info.displayName || t, ctx);
    });

    const backdrop = document.createElement('div');
    backdrop.id = 'thcQuickWkDutyBackdrop';
    backdrop.className = 'mp-bulletin-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9950;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:12px;';
    document.body.appendChild(backdrop);

    const closeModal = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

    const rowsHtml = dayLabels.map((lbl, cIdx) => {
      const mList = fmtList(dMap[`${cIdx}|0`]);
      const aList = fmtList(dMap[`${cIdx}|1`]);
      const isToday = cIdx === todayCol;
      return `
        <div style="padding:9px 11px;border-radius:14px;border:1px solid ${isToday ? 'var(--tkb-theme-accent,#2563eb)' : 'var(--tkb-theme-border,rgba(37,99,235,0.22))'};border-left:3.5px solid ${isToday ? 'var(--tkb-theme-accent,#2563eb)' : 'var(--tkb-theme-border,rgba(37,99,235,0.34))'};background:${isToday ? 'var(--tkb-theme-soft,#eff6ff)' : '#ffffff'};display:flex;flex-direction:column;gap:4px;box-shadow:0 2px 6px rgba(15,35,70,0.04);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <strong style="font-size:13.5px;color:${isToday ? 'var(--tkb-theme-accent-dark,#1d4ed8)' : '#0f172a'};">${lbl}</strong>
            ${isToday ? '<span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6));color:#ffffff;">Hôm nay</span>' : ''}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12.5px;color:#334155;">
            <div><span style="color:#b45309;font-weight:700;">☀️ Sáng:</span> ${mList.length ? escapeHtml(mList.join(', ')) : '<span style="color:#94a3b8;">Chưa xếp</span>'}</div>
            <div><span style="color:#0f766e;font-weight:700;">🌤️ Chiều:</span> ${aList.length ? escapeHtml(aList.join(', ')) : '<span style="color:#94a3b8;">Chưa xếp</span>'}</div>
          </div>
        </div>
      `;
    }).join('');

    backdrop.innerHTML = `
      <div style="width:100%;max-width:500px;max-height:84dvh;background:var(--tkb-theme-bg,#f5f7fa);border-radius:22px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 48px rgba(15,35,70,0.26);border:1px solid rgba(255,255,255,0.94);">
        <div style="padding:12px 15px;background:var(--tkb-theme-bar,linear-gradient(90deg,#2563eb 0%,#3b82f6 55%,#569ef8 100%));color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="min-width:0;">
            <div style="font-size:14.5px;font-weight:700;line-height:1.25;">Lịch Trực ban tuần</div>
            <div style="font-size:11.6px;color:rgba(255,255,255,0.9);margin-top:2px;">Phân công trực ban Sáng / Chiều từ Thứ Hai đến Thứ Bảy</div>
          </div>
          <button type="button" id="btnCloseWkDuty" style="width:32px;height:32px;border-radius:11px;border:1px solid rgba(255,255,255,0.42);background:rgba(255,255,255,0.22);color:#fff;font-size:15px;font-weight:700;cursor:pointer;flex-shrink:0;">✕</button>
        </div>
        <div style="padding:10px 12px;overflow-y:auto;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:7px;background:var(--tkb-theme-bg,#f5f7fa);">
          ${rowsHtml}
        </div>
        <div style="padding:10px 12px;background:#ffffff;border-top:1px solid rgba(15,35,70,0.08);display:grid;grid-template-columns:1fr auto;gap:8px;">
          <button type="button" id="btnWkDutyGoTab" style="height:38px;padding:0 14px;border-radius:999px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.22));background:var(--tkb-theme-soft,#eff6ff);color:var(--tkb-theme-accent-dark,#1d4ed8);font-size:12.4px;font-weight:700;cursor:pointer;">Mở tab Trực ban ›</button>
          <button type="button" id="btnWkDutyCloseFoot" style="height:38px;padding:0 18px;border-radius:999px;border:1px solid rgba(15,35,70,0.12);background:#ffffff;color:#334155;font-size:12.4px;font-weight:700;cursor:pointer;">Đóng</button>
        </div>
      </div>
    `;

    backdrop.querySelector('#btnCloseWkDuty')?.addEventListener('click', closeModal);
    backdrop.querySelector('#btnWkDutyCloseFoot')?.addEventListener('click', closeModal);
    backdrop.querySelector('#btnWkDutyGoTab')?.addEventListener('click', () => {
      closeModal();
      goTab('audit');
    });
  }

  function openWeekendChecklistModal() {
    const old = document.getElementById('thcWkCheckModalBackdrop');
    if (old) old.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'thcWkCheckModalBackdrop';
    backdrop.className = 'mp-bulletin-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9950;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:12px;';
    document.body.appendChild(backdrop);

    const closeModal = () => {
      backdrop.remove();
      renderHomeCard();
    };
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

    const renderModal = () => {
      const prevExp = _wkChecklistManualToggle;
      _wkChecklistManualToggle = true;
      const innerCardHtml = buildWeekendChecklistHtml();
      _wkChecklistManualToggle = prevExp;

      const doneM = String(innerCardHtml || '').match(/\((\d)\/4\)/);
      const doneCnt = doneM ? Number(doneM[1]) : 0;
      const pct = Math.round((doneCnt / 4) * 100);
      backdrop.innerHTML = `
        <div style="width:100%;max-width:480px;max-height:84dvh;background:var(--tkb-theme-bg,#f5f7fa);border-radius:22px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 48px rgba(15,35,70,0.26);border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.26));">
          <div style="padding:12px 15px;background:var(--tkb-theme-bar,linear-gradient(90deg,#2563eb 0%,#3b82f6 55%,#569ef8 100%));color:#ffffff;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div>
                <div style="font-size:15px;font-weight:700;">Chốt TKB cuối tuần</div>
                <div style="font-size:12px;color:rgba(255,255,255,0.92);margin-top:2px;">Tiến độ hoàn thành: ${doneCnt}/4 bước (${pct}%)</div>
              </div>
              <button type="button" id="btnCloseWkModal" style="width:32px;height:32px;border-radius:11px;border:1px solid rgba(255,255,255,0.42);background:rgba(255,255,255,0.22);color:#fff;font-size:15px;font-weight:700;cursor:pointer;flex-shrink:0;">✕</button>
            </div>
            <div style="height:4px;border-radius:999px;background:rgba(255,255,255,0.28);overflow:hidden;">
              <div style="height:100%;width:${pct}%;border-radius:999px;background:#ffffff;transition:width 0.3s ease;"></div>
            </div>
          </div>
          <div style="padding:10px 12px;overflow-y:auto;flex:1 1 auto;background:var(--tkb-theme-bg,#f5f7fa);">
            ${innerCardHtml.replace(/<div class="thc-sec-head[\s\S]*?<\/div>/, '')}
          </div>
          <div style="padding:10px 12px;background:#ffffff;border-top:1px solid rgba(15,35,70,0.08);display:flex;justify-content:flex-end;">
            <button type="button" id="btnCloseWkModalFoot" style="height:36px;padding:0 20px;border-radius:999px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.24));background:#ffffff;color:#334155;font-size:12.5px;font-weight:700;cursor:pointer;">Đóng</button>
          </div>
        </div>
      `;

      backdrop.querySelector('#btnCloseWkModal')?.addEventListener('click', closeModal);
      backdrop.querySelector('#btnCloseWkModalFoot')?.addEventListener('click', closeModal);
      backdrop.querySelectorAll('[data-wk-toggle]').forEach((tBtn) => {
        tBtn.addEventListener('click', () => {
          const k = tBtn.dataset.wkToggle;
          if (k) toggleWeekendChecklistManual(k);
          renderModal();
        });
      });
      backdrop.querySelectorAll('[data-wk-act]').forEach((aBtn) => {
        aBtn.addEventListener('click', () => {
          const act = aBtn.dataset.wkAct;
          closeModal();
          if (act === 'leave' && global.LeavePlanner && typeof global.LeavePlanner.openModal === 'function') global.LeavePlanner.openModal();
          else if (act === 'audit') goTab('audit');
          else if (act === 'cloud' && global.CloudSync && typeof global.CloudSync.openModal === 'function') global.CloudSync.openModal();
          else if (act === 'send') goTab('tkb');
        });
      });
    };

    renderModal();
  }

  function openQuickFreeTeachersModal(initColIdx, initSessIdx, initPeriodIdx) {
    const old = document.getElementById('thcQuickFreeBackdrop');
    if (old) old.remove();

    const slotNow = detectCurrentSlotLabel();
    const liveDuty = getLiveDutySummary(slotNow);
    const ctx = getActiveTimetableContext();
    const now = new Date();
    const defaultCol = typeof initColIdx === 'number' && initColIdx >= 0 ? initColIdx : (now.getDay() >= 1 && now.getDay() <= 6 ? now.getDay() - 1 : 0);
    const defaultSess = typeof initSessIdx === 'number' ? initSessIdx : (slotNow.session === 'Chiều' ? 1 : 0);
    const defaultPer = typeof initPeriodIdx === 'number' && initPeriodIdx >= 0 ? initPeriodIdx : 0;

    let curCol = defaultCol;
    let curSess = defaultSess;
    let curPer = defaultPer;
    let onlyOnCampus = true;
    let qText = '';
    let selectedSubj = '';

    const backdrop = document.createElement('div');
    backdrop.id = 'thcQuickFreeBackdrop';
    backdrop.className = 'mp-bulletin-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9950;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:12px;';
    document.body.appendChild(backdrop);

    const closeModal = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

    const renderBody = () => {
      const fakeLive = { isLive: true, colIdx: curCol, sessIdx: curSess, periodIdx: curPer };
      const stats = computeTodayShiftAndFreeStats(slotNow, fakeLive);
      const allFree = stats ? stats.freeList : [];
      const onCampusCnt = stats ? stats.onCampusFreeCount : 0;
      if (onlyOnCampus && onCampusCnt === 0 && allFree.length > 0) onlyOnCampus = false;

      const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
      const qn = norm(qText.trim());
      const basePool = allFree.filter((t) => !(onlyOnCampus && t.sessBusy <= 0));
      const allSubjSet = Array.from(new Set(basePool.map((t) => t.subject || 'Khác'))).sort((a, b) => a.localeCompare(b, 'vi'));
      if (selectedSubj && !allSubjSet.includes(selectedSubj)) selectedSubj = '';
      const filtered = basePool.filter((t) => {
        if (selectedSubj && (t.subject || 'Khác') !== selectedSubj) return false;
        if (qn && !norm(`${t.name} ${t.shortName} ${t.subject}`).includes(qn)) return false;
        return true;
      });

      const bySubj = new Map();
      filtered.forEach((t) => {
        const k = t.subject || 'Khác';
        if (!bySubj.has(k)) bySubj.set(k, []);
        bySubj.get(k).push(t);
      });
      const subjKeys = Array.from(bySubj.keys()).sort((a, b) => a.localeCompare(b, 'vi'));

      const dayLbl = (ctx && ctx.gridSpec && ctx.gridSpec.dayCols && ctx.gridSpec.dayCols[curCol])
        ? ctx.gridSpec.dayCols[curCol].label
        : (DAY_NAMES[now.getDay()] || 'Hôm nay');
      const sessLbl = curSess === 1 ? 'Chiều' : 'Sáng';
      const ns = liveDuty && liveDuty.nextSlot ? liveDuty.nextSlot : null;
      const isAtNow = curCol === defaultCol && curSess === defaultSess && curPer === defaultPer;
      const isAtNext = !!(ns && curCol === ns.colIdx && curSess === ns.sessIdx && curPer === ns.periodIdx);

      backdrop.innerHTML = `
        <div style="width:100%;max-width:520px;max-height:86dvh;background:var(--tkb-theme-bg,#f5f7fa);border-radius:22px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 48px rgba(15,35,70,0.26);border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.26));">
          <div style="padding:12px 15px;background:var(--tkb-theme-bar,linear-gradient(90deg,#2563eb 0%,#3b82f6 55%,#569ef8 100%));color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="min-width:0;">
              <div style="font-size:15px;font-weight:700;line-height:1.25;">GV trống tiết</div>
              <div style="font-size:12px;color:rgba(255,255,255,0.92);margin-top:2px;">${escapeHtml(dayLbl)} • ${sessLbl} Tiết ${curPer + 1} • Trống ${allFree.length}/${stats ? stats.totalTeachers : 0} GV</div>
              ${stats && stats.hasSubOverlay ? '<div style="font-size:11px;color:rgba(255,255,255,0.88);margin-top:1px;font-weight:600;">✓ Đã tính Dạy thay / Học bù / Đổi buổi</div>' : ''}
            </div>
            <button type="button" id="btnCloseQuickFree" style="width:32px;height:32px;border-radius:11px;border:1px solid rgba(255,255,255,0.42);background:rgba(255,255,255,0.22);color:#fff;font-size:15px;font-weight:700;cursor:pointer;flex-shrink:0;">✕</button>
          </div>
          <div style="padding:10px 11px 8px;background:#ffffff;border-bottom:1px solid var(--tkb-theme-border,rgba(37,99,235,0.18));display:flex;flex-direction:column;gap:6px;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button type="button" data-qf-sess="0" style="height:34px;padding:0 10px;border-radius:999px;border:1px solid ${curSess === 0 ? 'transparent' : 'var(--tkb-theme-border,rgba(37,99,235,0.22))'};background:${curSess === 0 ? 'var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6))' : '#f8fafc'};color:${curSess === 0 ? '#ffffff' : 'var(--tkb-theme-accent-dark,#1d4ed8)'};font-size:12.5px;font-weight:700;cursor:pointer;">☀️ Buổi Sáng</button>
              <button type="button" data-qf-sess="1" style="height:34px;padding:0 10px;border-radius:999px;border:1px solid ${curSess === 1 ? 'transparent' : 'var(--tkb-theme-border,rgba(37,99,235,0.22))'};background:${curSess === 1 ? 'var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6))' : '#f8fafc'};color:${curSess === 1 ? '#ffffff' : 'var(--tkb-theme-accent-dark,#1d4ed8)'};font-size:12.5px;font-weight:700;cursor:pointer;">🌤️ Buổi Chiều</button>
            </div>
            <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;">
              ${[0, 1, 2, 3, 4].map((pIdx) => `<button type="button" data-qf-per="${pIdx}" style="height:32px;padding:0 2px;border-radius:999px;border:1px solid ${curPer === pIdx ? 'transparent' : 'var(--tkb-theme-border,rgba(37,99,235,0.20))'};background:${curPer === pIdx ? 'var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6))' : '#f8fafc'};color:${curPer === pIdx ? '#ffffff' : '#334155'};font-size:12px;font-weight:700;cursor:pointer;">Tiết ${pIdx + 1}</button>`).join('')}
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button type="button" id="btnQfCampus" style="height:33px;padding:0 8px;border-radius:999px;border:1px solid ${onlyOnCampus ? 'var(--tkb-theme-accent,#2563eb)' : 'var(--tkb-theme-border,rgba(37,99,235,0.20))'};background:${onlyOnCampus ? 'var(--tkb-theme-soft,#eff6ff)' : '#f8fafc'};color:${onlyOnCampus ? 'var(--tkb-theme-accent-dark,#1d4ed8)' : '#475569'};font-size:12px;font-weight:700;cursor:pointer;">Có mặt buổi này (${onCampusCnt})</button>
              <button type="button" id="btnQfAll" style="height:33px;padding:0 8px;border-radius:999px;border:1px solid ${!onlyOnCampus ? 'var(--tkb-theme-accent,#2563eb)' : 'var(--tkb-theme-border,rgba(37,99,235,0.20))'};background:${!onlyOnCampus ? 'var(--tkb-theme-soft,#eff6ff)' : '#f8fafc'};color:${!onlyOnCampus ? 'var(--tkb-theme-accent-dark,#1d4ed8)' : '#475569'};font-size:12px;font-weight:700;cursor:pointer;">Tất cả GV trống (${allFree.length})</button>
            </div>
            ${allSubjSet.length > 1 ? `<div style="display:flex;gap:5px;overflow-x:auto;padding:2px 0;-webkit-overflow-scrolling:touch;scrollbar-width:none;">
              <button type="button" data-qf-subj="" style="flex-shrink:0;height:29px;padding:0 11px;border-radius:999px;border:1px solid ${!selectedSubj ? 'transparent' : 'var(--tkb-theme-border,rgba(37,99,235,0.20))'};background:${!selectedSubj ? 'var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6))' : '#f8fafc'};color:${!selectedSubj ? '#ffffff' : '#334155'};font-size:11.8px;font-weight:700;cursor:pointer;">Tất cả môn</button>
              ${allSubjSet.map((s) => `<button type="button" data-qf-subj="${escapeHtml(s)}" style="flex-shrink:0;height:29px;padding:0 11px;border-radius:999px;border:1px solid ${selectedSubj === s ? 'transparent' : 'var(--tkb-theme-border,rgba(37,99,235,0.20))'};background:${selectedSubj === s ? 'var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6))' : '#f8fafc'};color:${selectedSubj === s ? '#ffffff' : '#334155'};font-size:11.8px;font-weight:600;cursor:pointer;">${escapeHtml(s)}</button>`).join('')}
            </div>` : ''}
            <input type="text" id="inpQfSearch" value="${escapeHtml(qText)}" placeholder="Tìm nhanh tên GV hoặc môn..." style="width:100%;height:36px;padding:0 13px;border-radius:999px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.24));background:#f8fafc;font-size:16px;color:#0f172a;box-sizing:border-box;" />
          </div>
          <div style="padding:10px 11px;overflow-y:auto;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:8px;background:var(--tkb-theme-bg,#f5f7fa);">
            ${subjKeys.length
              ? subjKeys.map((subj) => {
                  const arr = bySubj.get(subj);
                  return `<div style="flex-shrink:0;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.22));border-radius:16px;overflow:hidden;background:#ffffff;box-shadow:0 4px 12px rgba(15,35,70,0.05);">
                    <div style="padding:7px 12px;background:var(--tkb-theme-soft,#eff6ff);border-bottom:1px solid var(--tkb-theme-border,rgba(37,99,235,0.18));display:flex;align-items:center;justify-content:space-between;font-size:12.5px;font-weight:700;color:var(--tkb-theme-accent-dark,#1d4ed8);">
                      <span>${escapeHtml(subj)}</span>
                      <span>${arr.length} GV</span>
                    </div>
                    <div style="padding:8px 10px;background:#ffffff;display:flex;flex-wrap:wrap;gap:6px;">
                      ${arr.map((t) => `<span style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:999px;border:1px solid ${t.sessBusy > 0 ? 'var(--tkb-theme-border,rgba(37,99,235,0.24))' : 'rgba(15,35,70,0.10)'};background:${t.sessBusy > 0 ? '#ffffff' : '#f8fafc'};box-shadow:${t.sessBusy > 0 ? '0 1px 3px rgba(15,23,42,0.06)' : 'none'};color:${t.sessBusy > 0 ? '#0f172a' : '#475569'};font-size:12.2px;font-weight:600;line-height:1.2;">${escapeHtml(t.shortName)}${t.sessBusy > 0 ? ` <span style="padding:1px 6px;border-radius:999px;background:var(--tkb-theme-soft,#eff6ff);color:var(--tkb-theme-accent-dark,#1d4ed8);font-size:10.5px;font-weight:700;">${t.sessBusy} tiết</span>` : ''}</span>`).join('')}
                    </div>
                  </div>`;
                }).join('')
              : '<div style="padding:18px;text-align:center;color:#64748b;font-size:13px;">Không có GV trống phù hợp bộ lọc.</div>'}
          </div>
          <div style="padding:10px 12px;background:#ffffff;border-top:1px solid rgba(15,35,70,0.08);display:flex;align-items:center;gap:7px;">
            <button type="button" id="btnQfCopyList" style="height:37px;padding:0 13px;border-radius:999px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.26));background:var(--tkb-theme-soft,#eff6ff);color:var(--tkb-theme-accent-dark,#1d4ed8);font-size:12.2px;font-weight:700;cursor:pointer;white-space:nowrap;">Chép DS</button>
            <button type="button" id="btnQfGoFull" style="flex:1;height:37px;padding:0 10px;border-radius:999px;border:1px solid transparent;background:var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6));color:#ffffff;font-size:12.2px;font-weight:700;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Mở tab GV trống ›</button>
            <button type="button" id="btnQfCloseFoot" style="height:37px;padding:0 14px;border-radius:999px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.22));background:#ffffff;color:#334155;font-size:12.2px;font-weight:700;cursor:pointer;">Đóng</button>
          </div>
        </div>
      `;

      backdrop.querySelector('#btnCloseQuickFree')?.addEventListener('click', closeModal);
      backdrop.querySelector('#btnQfCloseFoot')?.addEventListener('click', closeModal);
      backdrop.querySelector('#btnQfCopyList')?.addEventListener('click', () => {
        const lines = [
          `📋 GV TRỐNG ${dayLbl.toUpperCase()} • ${sessLbl.toUpperCase()} TIẾT ${curPer + 1}${selectedSubj ? ` (MÔN ${selectedSubj.toUpperCase()})` : ''}`,
          ...subjKeys.map((s) => `• ${s}: ${bySubj.get(s).map((t) => t.shortName).join(', ')}`)
        ].join('\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(lines).then(() => {
            if (typeof global.showToast === 'function') global.showToast('Đã sao chép danh sách GV trống', 'success');
          }).catch(() => {});
        }
      });
      backdrop.querySelectorAll('[data-qf-subj]').forEach((b) => {
        b.addEventListener('click', () => { selectedSubj = b.dataset.qfSubj || ''; renderBody(); });
      });
      backdrop.querySelectorAll('[data-qf-sess]').forEach((b) => {
        b.addEventListener('click', () => { curSess = Number(b.dataset.qfSess) === 1 ? 1 : 0; renderBody(); });
      });
      backdrop.querySelectorAll('[data-qf-per]').forEach((b) => {
        b.addEventListener('click', () => { curPer = Math.max(0, Math.min(4, Number(b.dataset.qfPer) || 0)); renderBody(); });
      });
      backdrop.querySelector('#btnQfCampus')?.addEventListener('click', () => { onlyOnCampus = true; renderBody(); });
      backdrop.querySelector('#btnQfAll')?.addEventListener('click', () => { onlyOnCampus = false; renderBody(); });
      const inp = backdrop.querySelector('#inpQfSearch');
      if (inp) {
        inp.addEventListener('input', (e) => {
          qText = e.target.value;
          const pos = e.target.selectionStart;
          renderBody();
          const inp2 = backdrop.querySelector('#inpQfSearch');
          if (inp2) { inp2.focus(); try { inp2.setSelectionRange(pos, pos); } catch (_) {} }
        });
      }
      backdrop.querySelector('#btnQfGoFull')?.addEventListener('click', () => {
        closeModal();
        goTab('free');
      });
    };

    renderBody();
  }

  function ensureTodayCardMounted() {
    const isPcWide = typeof global.innerWidth === 'number' && global.innerWidth > 900;
    const pcHost = isPcWide ? document.getElementById('pcTodayContainer') : null;
    const mobHost = document.querySelector('#heroLanding .hero-container');
    const targetHost = pcHost || mobHost;
    if (!targetHost) return null;
    let card = document.getElementById('todayHomeCard');
    if (!card) {
      card = document.createElement('div');
      card.id = 'todayHomeCard';
      card.className = 'today-home-card';
    }
    if (card.parentElement !== targetHost) {
      if (pcHost) targetHost.appendChild(card);
      else targetHost.prepend(card);
    }
    return card;
  }

  function renderHomeCard() {
    const card = ensureTodayCardMounted();
    if (!card) return;
    wireHomeScopeSwipe(document.getElementById('heroLanding') || card);
    const slot = detectCurrentSlotLabel();
    const counts = countEntities();
    const obsCount = countObsLogs();
    const subCount = countSubstitutePlans();
    const slotBadge = slot.badgeText || (slot.period ? `${slot.session} • ${slot.period}` : slot.session);

    const effText = _todaySessionInfo && _todaySessionInfo.effectiveDate
      ? `Áp dụng từ ${_todaySessionInfo.effectiveDate}`
      : '';
    const activeLine = _todaySessionInfo
      ? `<div class="thc-active-tkb">📌 <strong>${escapeHtml(_todaySessionInfo.name || 'TKB')}</strong>${effText ? ` <span>(${escapeHtml(effText)})</span>` : ''}</div>`
      : '';

    const countdownText = slot.countdownText || `${slotBadge}`;
    const heroMainText = slot.heroMain || countdownText;
    const heroSubText = slot.heroSub || '';
    const countdownTone = slot.countdownTone || 'off';

    // Thẻ gọn "Chuẩn bị Ngày mai" tự hiện vào buổi tối (sau giờ nghỉ tối) hoặc Chủ Nhật
    let tomorrowPrepHtml = '';
    let hasTomorrowPrep = false;
    const isMobShort = typeof global.innerWidth === 'number' && global.innerWidth <= 900;
    const fmtHomeTea = (nm) => isMobShort ? compactShortTeacher(nm) : nm;
    try {
      const nowDt = new Date();
      const cfgPt = loadPeriodTimesCfg();
      const eveMins = parseHmToMins(cfgPt.eveningStart, 17 * 60 + 35);
      const curMins = nowDt.getHours() * 60 + nowDt.getMinutes();
      const isEveningOrSun = nowDt.getDay() === 0 || curMins >= eveMins;
      if (isEveningOrSun) {
        const tmr = collectDailyBulletinData(1);
        if (tmr && tmr.dayLabel && tmr.dayLabel !== 'Chủ Nhật') {
          hasTomorrowPrep = true;
          const mDuty = (tmr.dutyMorning || []).filter(Boolean).map(fmtHomeTea);
          const aDuty = (tmr.dutyAfternoon || []).filter(Boolean).map(fmtHomeTea);
          let dutyLine = '🛡️ Trực ban: Chưa phân công';
          if (mDuty.length || aDuty.length) {
            if (mDuty.length && aDuty.length && mDuty.join('|') === aDuty.join('|')) {
              dutyLine = `🛡️ Trực ban cả ngày: <strong>${escapeHtml(mDuty.join(', '))}</strong>`;
            } else {
              const dp = [];
              if (mDuty.length) dp.push(`Sáng: <strong>${escapeHtml(mDuty.join(', '))}</strong>`);
              if (aDuty.length) dp.push(`Chiều: <strong>${escapeHtml(aDuty.join(', '))}</strong>`);
              dutyLine = `🛡️ Trực ban — ${dp.join(' • ')}`;
            }
          }
          const fmtTmrAbs = (line) => {
            if (!isMobShort) return line;
            const idxP = line.indexOf('(');
            if (idxP > 0) {
              const tPart = line.slice(0, idxP).trim();
              const rest = line.slice(idxP);
              return `${compactShortTeacher(tPart)} ${rest}`;
            }
            return compactShortTeacher(line);
          };
          const absItemsHtml = tmr.dayAbsences.slice(0, 6).map((item) => `<div class="thc-abs-item">• ${escapeHtml(fmtTmrAbs(item))}</div>`).join('');
          const absMoreHtml = tmr.dayAbsences.length > 6 ? `<div class="thc-abs-more">+${tmr.dayAbsences.length - 6} GV khác</div>` : '';
          const absLine = tmr.dayAbsences.length
            ? `<div class="thc-tmr-line is-abs"><div class="thc-abs-head">🗓️ Báo nghỉ (${tmr.dayAbsences.length}):</div><div class="thc-abs-list">${absItemsHtml}${absMoreHtml}</div></div>`
            : '';
          const subLine = tmr.dayChanges.length
            ? `🔄 <strong>${tmr.dayChanges.length} tiết</strong> dạy thay / học bù / đổi lịch`
            : '🔄 Chưa có phân công dạy thay / học bù';
          const examLines = tmr.dayExams.length
            ? `<div class="thc-tmr-line is-exam"><div class="thc-abs-head">📝 Lịch thi (${tmr.dayExams.length} buổi):</div><div class="thc-abs-list">${tmr.dayExams.map((ex) => `<div class="thc-abs-item">• ${escapeHtml(ex)}</div>`).join('')}</div></div>`
            : '';
          const extraParts = [];
          if (tmr.dayObs && tmr.dayObs.length) extraParts.push(`🎯 ${tmr.dayObs.length} tiết dự giờ`);
          if (tmr.dayNotes && tmr.dayNotes.length) extraParts.push(`📌 ${tmr.dayNotes.length} việc nhắc`);
          const extraLine = extraParts.length
            ? `<div class="thc-tmr-line is-extra">${escapeHtml(extraParts.join(' • '))}</div>`
            : '';
          const tmrShortSum = [
            tmr.dayAbsences.length ? `${tmr.dayAbsences.length} nghỉ` : '',
            tmr.dayChanges.length ? `${tmr.dayChanges.length} thay` : '',
            tmr.dayExams.length ? `${tmr.dayExams.length} buổi thi` : ''
          ].filter(Boolean).join(' • ');
          tomorrowPrepHtml = global.__thcTmrExpanded
            ? `
            <div class="thc-card thc-tmr-box" id="thcTomorrowPrepBox">
              <div class="thc-sec-head is-tomorrow">
                <span class="thc-sec-title">Chuẩn bị Ngày mai (${escapeHtml(tmr.dayLabel)}, ${escapeHtml(tmr.dateStr.slice(0, 5))})</span>
                <button type="button" class="thc-wkcheck-collapse-btn" id="btnThcTmrToggle">Thu gọn ▴</button>
              </div>
              <div class="thc-sec-body">
                <div class="thc-tmr-lines">
                  <div class="thc-tmr-line is-duty">${dutyLine}</div>
                  ${absLine}
                  <div class="thc-tmr-line is-sub">${subLine}</div>
                  ${examLines}
                  ${extraLine}
                </div>
                <div class="thc-tmr-actions">
                  <button type="button" class="thc-tmr-btn is-sched" id="btnThcTmrMySched">Lịch cá nhân</button>
                  ${tmr.dayChanges.length ? `<button type="button" class="thc-tmr-btn is-remind" id="btnThcTmrRemindSub">Nhắc dạy thay</button>` : ''}
                  <button type="button" class="thc-tmr-btn is-bul" id="btnThcTmrBulletin">Bản tin mai ›</button>
                </div>
              </div>
            </div>
          `
            : `
            <div class="thc-card thc-tmr-box is-collapsed" id="thcTomorrowPrepBox">
              <button type="button" class="thc-wkcheck-bar" id="btnThcTmrToggle">
                <span class="thc-wkcheck-bar-left">🌅 Mai (${escapeHtml(tmr.dayLabel.replace(/^Thứ\s+/i, 'T'))}, ${escapeHtml(tmr.dateStr.slice(0, 5))})${tmrShortSum ? ` <strong>• ${escapeHtml(tmrShortSum.replace(/\s*buổi\s+thi/gi, ' thi'))}</strong>` : ''}</span>
                <span class="thc-wkcheck-bar-right">Mở ▾</span>
              </button>
            </div>
          `;
        }
      }
    } catch (_) {}

    // Khung thẻ độc lập: Lịch thi sắp tới (7 ngày tới — mặc định thu gọn 1 dòng)
    const upcomingExams = getUpcomingExamSlots();
    const hasTodayExam = upcomingExams.some((e) => e.isToday);
    const upcomingExamsCardHtml = upcomingExams.length
      ? (global.__thcExamExpanded
        ? `<div class="thc-card thc-exam-card" id="thcUpcomingExamsCard">
          <div class="thc-sec-head is-exam">
            <span class="thc-sec-title">📝 Lịch thi sắp tới (${upcomingExams.length})</span>
            <div class="thc-inline-pills">
              <button type="button" class="thc-head-pill" id="btnThcOpenExamRooms">Xem phòng ›</button>
              <button type="button" class="thc-wkcheck-collapse-btn" id="btnThcExamToggle">Thu gọn ▴</button>
            </div>
          </div>
          <div class="thc-sec-body">
            <div class="thc-exam-items">
              ${upcomingExams.slice(0, 4).map((ex) => {
                const dayTag = ex.isToday
                  ? '<span class="thc-exam-day is-today">🔴 Hôm nay</span>'
                  : (ex.isTomorrow
                    ? '<span class="thc-exam-day is-tomorrow">🟡 Ngày mai</span>'
                    : `<span class="thc-exam-day">📅 ${escapeHtml(ex.dateLabel)}</span>`);
                const meta = [ex.session, ex.timeRange, ex.roomCnt ? `${ex.roomCnt} phòng` : ''].filter(Boolean).join(' • ');
                return `<div class="thc-exam-item ${ex.isToday ? 'is-today' : ''}" role="button" tabindex="0">
                  <div class="thc-exam-item-top">${dayTag}<strong class="thc-exam-item-title">${escapeHtml(ex.title)}</strong></div>
                  ${meta ? `<div class="thc-exam-item-meta">${escapeHtml(meta)}</div>` : ''}
                </div>`;
              }).join('')}
              ${upcomingExams.length > 4 ? `<div class="thc-abs-more">+${upcomingExams.length - 4} buổi thi khác — bấm Xem phòng ›</div>` : ''}
            </div>
          </div>
        </div>`
        : `<div class="thc-card thc-exam-card is-collapsed" id="thcUpcomingExamsCard">
          <button type="button" class="thc-wkcheck-bar" id="btnThcExamToggle">
            <span class="thc-wkcheck-bar-left">📝 Lịch thi sắp tới <strong>(${upcomingExams.length} buổi${hasTodayExam ? ' • Hôm nay' : ''})</strong></span>
            <span class="thc-wkcheck-bar-right">Mở ▾</span>
          </button>
        </div>`)
      : '';

    // Trực ban tức thời (gọn 1 dòng phụ không lặp chữ, 2 nút cùng tông xanh)
    const liveDuty = getLiveDutySummary(slot);
    let dutyRowHtml = '';
    if (liveDuty && (liveDuty.isLive || liveDuty.nextSlot || liveDuty.dutyNames.length)) {
      const line1 = liveDuty.isLive
        ? `🏫 Đang học ${liveDuty.activeClasses}/${liveDuty.totalClasses} lớp • Trống ${liveDuty.emptyClasses}`
        : `🏫 Trực ban hôm nay`;
      const ns = liveDuty.nextSlot;
      const dutyPeople = liveDuty.dutyNames.length ? `Trực ban: ${liveDuty.dutyNames.join(', ')}` : '';
      if (ns) {
        const subParts = [];
        if (dutyPeople) subParts.push(dutyPeople);
        subParts.push(`Tới (${ns.startHm}): ${ns.activeClasses}/${ns.totalClasses} lớp`);
        dutyRowHtml = `
          <div class="thc-ops-row is-accent-duty">
            <div class="thc-duty-main">
              <span class="thc-duty-line1">${escapeHtml(line1)}</span>
              <span class="thc-duty-line3">${escapeHtml(subParts.join(' • '))}</span>
            </div>
            <div class="thc-duty-actions">
              <button type="button" class="thc-duty-act-btn is-now" id="btnThcDutyNow">🕒 Tiết này ›</button>
              <button type="button" class="thc-duty-act-btn is-next" id="btnThcDutyNext" data-duty-day="${ns.colIdx}" data-duty-sess="${ns.sessIdx}" data-duty-period="${ns.periodIdx}">⏭️ Tiết tới (${escapeHtml(ns.sessLabel)} Tiết ${ns.periodNum}) ›</button>
            </div>
          </div>
        `;
      } else {
        dutyRowHtml = `
          <div class="thc-ops-row thc-ops-inline is-accent-duty" id="btnThcLiveDuty" role="button" tabindex="0">
            <div class="thc-duty-main">
              <span class="thc-duty-line1">${escapeHtml(line1)}</span>
              <span class="thc-duty-line3">${escapeHtml(dutyPeople || 'Chạm xem chi tiết các lớp')}</span>
            </div>
            <span class="thc-link-pill">Xem ›</span>
          </div>
        `;
      }
    }

    // Lịch cá nhân (chế độ ⭐ Cá nhân — tối giản 100%, bỏ tiêu đề lặp)
    const pinnedList = getPinnedTeachers();
    const activeScope = getHomeScopeMode(pinnedList);
    const nowForHome = new Date();
    const todayFutureInfo = getFutureTkbInfo(nowForHome);
    const switchTodaySess = (todayFutureInfo.isFuture || todayFutureInfo.isPast) ? getSwitchableTodaySession() : null;
    if (!_userPickedSchedMode) {
      if (todayFutureInfo.isFuture) {
        const tmrCheck = new Date(nowForHome.getFullYear(), nowForHome.getMonth(), nowForHome.getDate() + 1);
        _schedViewMode = (nowForHome.getDay() === 0 && !getFutureTkbInfo(tmrCheck).isFuture) ? 'tomorrow' : 'week';
      } else {
        _schedViewMode = 'today';
      }
    }
    let personalTodayTotal = 0;
    try {
      const ctxHome = getActiveTimetableContext();
      const todayDow = new Date().getDay();
      if (!todayFutureInfo.isFuture && ctxHome && todayDow >= 1 && todayDow <= 6 && pinnedList.length) {
        pinnedList.forEach((pinKey) => {
          const parsed = parsePinKey(pinKey);
          const sch = parsed.kind === 'class'
            ? buildClassDaySchedule(ctxHome, parsed.code, todayDow, null, 0)
            : buildTeacherDaySchedule(ctxHome, parsed.code, todayDow, null, 0);
          if (sch && sch.total > 0) personalTodayTotal += sch.total;
        });
      }
    } catch (_) {}

    const clsNotesCnt = Object.values(loadClassLessonNotes()).filter((v) => v && String(v.text || '').trim()).length;
    const svgPtNote = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
    const svgPtCal = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
    const svgPtImg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>';
    const personalToolsHtml = `<div class="thc-personal-tools">
          <button type="button" class="thc-ptool-btn${clsNotesCnt ? ' has-badge' : ''}" id="btnThcClassNotes"><span class="thc-pt-ico is-amber" aria-hidden="true">${svgPtNote}</span><span>Nhắc lớp${clsNotesCnt ? ` (${clsNotesCnt})` : ''}</span></button>
          <button type="button" class="thc-ptool-btn" id="btnThcExportIcs"><span class="thc-pt-ico is-blue" aria-hidden="true">${svgPtCal}</span><span>Lịch iPhone</span></button>
          <button type="button" class="thc-ptool-btn" id="btnThcWallpaper"><span class="thc-pt-ico is-purple" aria-hidden="true">${svgPtImg}</span><span>Hình nền</span></button>
        </div>`;

    const _colSetNow = getCollapsedPinsSet();
    const _allPinsCollapsed = pinnedList.length >= 2 && pinnedList.every((k) => _colSetNow.has(k));
    const toggleAllPinsBtnHtml = pinnedList.length >= 2
      ? `<button type="button" class="thc-my-colall-btn" id="btnThcToggleAllPins" title="${_allPinsCollapsed ? 'Mở chi tiết tất cả' : 'Thu gọn tất cả'}">${_allPinsCollapsed ? '▸ Mở hết' : '▾ Gọn'}</button>`
      : '';

    const mySchedHtml = `
      <div class="thc-card thc-my-box is-scope-pane">
        <div class="thc-sec-body">
          <div class="thc-personal-bar">
            <div class="thc-day-seg" role="tablist" aria-label="Chọn phạm vi lịch cá nhân">
              <button type="button" class="thc-day-btn ${_schedViewMode === 'today' ? 'active' : ''}" data-thc-mode="today">Hôm nay</button>
              <button type="button" class="thc-day-btn ${_schedViewMode === 'tomorrow' ? 'active' : ''}" data-thc-mode="tomorrow">Ngày mai</button>
              <button type="button" class="thc-day-btn ${_schedViewMode === 'week' ? 'active' : ''}" data-thc-mode="week">Cả tuần</button>
            </div>
            ${toggleAllPinsBtnHtml}
            <button type="button" class="thc-my-pin-btn" id="btnThcPinTeacher">${pinnedList.length ? `+ Chọn (${pinnedList.length})` : '+ Chọn'}</button>
          </div>
          ${renderMyPinnedSchedulesHtml(pinnedList, slot)}
          ${personalToolsHtml}
        </div>
      </div>
    `;

    // Việc cần làm cá nhân: tự ẩn hoàn toàn khi 0 việc (vì đã có nút 📌 Ghi chú trên topbar)
    const allNotes = loadQuickNotesList();
    const pendingNotes = allNotes.filter((n) => n && !n.done);
    const maxTodo = 3;
    const shownNotes = _todoExpanded ? pendingNotes : pendingNotes.slice(0, maxTodo);
    const hasMoreTodo = pendingNotes.length > maxTodo;
    const todoAddHtml = _todoAdding
      ? `<div class="thc-todo-add-row">
          <input type="text" id="inpThcQuickNote" class="thc-todo-input" placeholder="Nhập việc cần làm..." autocomplete="off" />
          <button type="button" class="thc-todo-save-btn" id="btnThcSaveNote">Lưu</button>
        </div>`
      : '';
    const todoListHtml = shownNotes.length
      ? `<div class="thc-todo-list">${shownNotes.map((n) => `
          <label class="thc-todo-row">
            <input type="checkbox" class="thc-todo-chk" data-note-id="${escapeHtml(n.id)}" />
            <span class="thc-todo-text">${escapeHtml(n.text)}</span>
            ${n.createdAt ? `<span class="thc-todo-date">${escapeHtml(n.createdAt)}</span>` : ''}
          </label>
        `).join('')}</div>`
      : '';
    const todoCardOpen = !!(global.__thcTodoCardExpanded || _todoAdding);
    const todoCardHtml = (pendingNotes.length > 0 || _todoAdding)
      ? (todoCardOpen
        ? `<div class="thc-card thc-todo-card" id="thcTodoCard">
          <div class="thc-sec-head is-todo">
            <span class="thc-sec-title">📌 Việc cần làm (${pendingNotes.length})</span>
            <div class="thc-inline-pills">
              ${hasMoreTodo ? `<button type="button" class="thc-link-pill" id="btnThcTodoToggle">${_todoExpanded ? 'Thu gọn ▴' : `Tất cả (${pendingNotes.length}) ▾`}</button>` : ''}
              <button type="button" class="thc-link-pill" id="btnThcTodoAdd">${_todoAdding ? 'Đóng' : '+ Thêm'}</button>
              <button type="button" class="thc-link-pill" id="btnThcTodoOpenAll">Sổ ›</button>
              <button type="button" class="thc-wkcheck-collapse-btn" id="btnThcTodoCardToggle">Ẩn ▴</button>
            </div>
          </div>
          <div class="thc-sec-body">
            ${todoAddHtml}
            ${todoListHtml}
          </div>
        </div>`
        : `<div class="thc-card thc-todo-card is-collapsed" id="thcTodoCard">
          <button type="button" class="thc-wkcheck-bar" id="btnThcTodoCardToggle">
            <span class="thc-wkcheck-bar-left">📌 Việc cần làm <strong>(${pendingNotes.length} việc)</strong></span>
            <span class="thc-wkcheck-bar-right">Mở ▾</span>
          </button>
        </div>`)
      : '';

    // Dạy thay hôm nay (siêu gọn 1 dòng khi không có tiết, xổ gọn khi có biến động)
    const todaySub = getTodaySubstitutesData();
    const totalSubToday = todaySub.items.length;
    const maxPreview = 2;
    const visibleSubs = _subExpanded ? todaySub.items : todaySub.items.slice(0, maxPreview);
    const hasMoreSubs = totalSubToday > maxPreview;
    const absNote = todaySub.absences.length
      ? `<div class="thc-sub-abs"><div class="thc-abs-head">🗓️ Báo nghỉ (${todaySub.absences.length}):</div><div class="thc-abs-list">${todaySub.absences.slice(0, 6).map((a) => `<div class="thc-abs-item">• ${escapeHtml(`${fmtHomeTea(a.teacher)}${a.session ? ` (${a.session})` : ''}`)}</div>`).join('')}${todaySub.absences.length > 6 ? `<div class="thc-abs-more">+${todaySub.absences.length - 6} GV khác</div>` : ''}</div></div>`
      : '';
    const subRowHtml = (totalSubToday > 0 || todaySub.absences.length > 0)
      ? `<div class="thc-ops-row is-accent-sub">
          <div class="thc-ops-row-head">
            <span class="thc-ops-lbl is-sub">Dạy thay hôm nay <strong>(${totalSubToday})</strong></span>
            <div class="thc-inline-pills">
              ${hasMoreSubs ? `<button type="button" class="thc-link-pill is-sub" id="btnThcSubToggle">${_subExpanded ? 'Thu gọn ▴' : `Xem hết (${totalSubToday}) ▾`}</button>` : ''}
              <button type="button" class="thc-link-pill is-sub" id="btnThcOpenSub">Mở tab ›</button>
            </div>
          </div>
          ${absNote}
          ${totalSubToday > 0 ? `<div class="thc-sub-list">${visibleSubs.map((it, idx) => `<div class="thc-sub-item-row"><span class="thc-sub-item-txt">${escapeHtml(it.summary)}</span><button type="button" class="thc-remind-pill" data-thc-sub-remind="${idx}" title="Gửi tin nhắc dạy thay (Zalo / Chép)">Nhắc</button></div>`).join('')}</div>` : ''}
        </div>`
      : `<div class="thc-ops-row thc-ops-inline is-accent-sub">
          <div class="thc-duty-main">
            <span class="thc-ops-lbl-muted">Dạy thay hôm nay</span>
            <span class="thc-duty-line3">${todaySub.totalAllWeek > 0 ? `Chưa có tiết hôm nay • Cả tuần: ${todaySub.totalAllWeek}` : 'Chưa có biến động hôm nay'}</span>
          </div>
          <button type="button" class="thc-link-pill" id="btnThcOpenSub">Mở ›</button>
        </div>`;

    const actionAlertsHtml = buildHomeActionAlertsHtml();
    const alertsRowHtml = actionAlertsHtml
      ? `<div class="thc-ops-row thc-ops-alerts is-accent-alert">${actionAlertsHtml}</div>`
      : '';

    // Cụm 2 ô gọn: Báo nghỉ GV + Sổ Dạy thay (Web) nằm song song 2 cột
    const ctxRender = getActiveTimetableContext();
    const lvSum = (global.LeavePlanner && typeof global.LeavePlanner.getSummary === 'function')
      ? global.LeavePlanner.getSummary()
      : null;
    const lvPending = lvSum ? (lvSum.pendingCount || 0) : 0;
    let lvSubText = 'Xem lịch nghỉ & link gửi GV';
    if (lvSum && lvSum.totalUpcoming > 0) {
      const pNames = Array.isArray(lvSum.pendingNames) ? lvSum.pendingNames.filter(Boolean) : [];
      if (lvPending > 0 && pNames.length > 0) {
        const shortPending = pNames.slice(0, 2).map((n) => compactShortTeacher(n, ctxRender));
        const extraCnt = pNames.length - shortPending.length;
        lvSubText = `Chờ duyệt: ${shortPending.join(', ')}${extraCnt > 0 ? ` +${extraCnt}` : ''}`;
      } else {
        const parts = [];
        if (lvPending > 0) parts.push(`${lvPending} chờ duyệt`);
        if (lvSum.nextWeekTeachers > 0) parts.push(`Tuần tới: ${lvSum.nextWeekTeachers} GV`);
        else if (lvSum.thisWeekTeachers > 0) parts.push(`Tuần này: ${lvSum.thisWeekTeachers} GV`);
        else parts.push(`Sắp tới: ${lvSum.totalUpcoming} lượt`);
        lvSubText = parts.join(' • ');
      }
    }

    const slSum = (global.SubLogPortal && typeof global.SubLogPortal.getSummary === 'function')
      ? global.SubLogPortal.getSummary()
      : null;
    const slPending = slSum ? (slSum.pendingCount || 0) : 0;
    const slToday = slSum ? (slSum.todayCount || 0) : 0;
    let slSubText = 'Kê khai dạy thay / đổi giờ';
    if (slSum && (slSum.thisWeekCount > 0 || slToday > 0 || slPending > 0)) {
      const parts = [];
      if (slToday > 0) parts.push(`Hôm nay: ${slToday}`);
      if (slSum.thisWeekCount > 0) parts.push(`Tuần: ${slSum.thisWeekCount} tiết`);
      if (slPending > 0) parts.push(`${slPending} mới`);
      slSubText = parts.join(' • ');
    }

    const leaveTileHtml = lvSum
      ? `<button type="button" class="thc-dual-tile is-leave${lvPending > 0 ? ' is-has-new' : ''}" id="btnThcOpenLeave">
          <div class="thc-dual-top">
            <span class="thc-dual-title">Báo nghỉ GV</span>
            ${lvPending > 0 ? `<span class="thc-dual-badge is-warn">${lvPending} mới</span>` : `<span class="thc-dual-arr">›</span>`}
          </div>
          <div class="thc-dual-sub">${escapeHtml(lvSubText)}</div>
        </button>`
      : '';
    const subLogTileHtml = slSum
      ? `<button type="button" class="thc-dual-tile is-sublog${slPending > 0 ? ' is-has-new' : ''}" id="btnThcOpenSubLog">
          <div class="thc-dual-top">
            <span class="thc-dual-title">Sổ Dạy thay</span>
            ${slPending > 0 ? `<span class="thc-dual-badge is-info">${slPending} mới</span>` : `<span class="thc-dual-arr">›</span>`}
          </div>
          <div class="thc-dual-sub">${escapeHtml(slSubText)}</div>
        </button>`
      : '';
    const dualWebRowHtml = (leaveTileHtml || subLogTileHtml)
      ? `<div class="thc-ops-dual">${leaveTileHtml}${subLogTileHtml}</div>`
      : '';

    const alertCnt = actionAlertsHtml ? (actionAlertsHtml.match(/class="thc-alert-row/g) || []).length : 0;
    const schoolUrgentCount = alertCnt + (hasTodayExam ? 1 : 0) + ((totalSubToday > 0 || todaySub.absences.length > 0) ? 1 : 0) + (lvPending > 0 ? 1 : 0) + (slPending > 0 ? 1 : 0);

    const personalBadgeHtml = (personalTodayTotal > 0 && !todayFutureInfo.isFuture && !todayFutureInfo.isPast)
      ? `<span class="thc-scope-badge is-personal">${personalTodayTotal} tiết</span>`
      : '';
    const schoolBadgeHtml = schoolUrgentCount > 0
      ? `<span class="thc-scope-badge is-urgent">${schoolUrgentCount}</span>`
      : '';

    const svgClock = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
    const svgBackArr = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
    const shortVnDay = (dn) => {
      const m = { 'thứ hai': 'T2', 'thứ ba': 'T3', 'thứ tư': 'T4', 'thứ năm': 'T5', 'thứ sáu': 'T6', 'thứ bảy': 'T7', 'chủ nhật': 'CN' };
      return m[String(dn || '').trim().toLowerCase()] || dn;
    };
    const heroEffStripHtml = todayFutureInfo.isFuture
      ? `<div class="thc-hero-eff-strip" role="status">
          <span class="thc-heff-txt"><span>TKB áp dụng từ <strong>${escapeHtml(todayFutureInfo.effDayName)}, ${escapeHtml(todayFutureInfo.effShort)}</strong></span></span>
          ${switchTodaySess ? `<button type="button" class="thc-fb-btn is-back thc-heff-btn" data-thc-switch-sess="${escapeHtml(switchTodaySess.id)}">${svgBackArr}<span>Bản ${escapeHtml(switchTodaySess.effShort || 'hôm nay')}</span></button>` : ''}
        </div>`
      : (todayFutureInfo.isPast
        ? `<div class="thc-hero-eff-strip" role="status">
            <span class="thc-heff-txt"><span>TKB cũ <strong>${escapeHtml(todayFutureInfo.effShort)}–${escapeHtml(todayFutureInfo.endVn)}</strong> (hết hiệu lực)</span></span>
            ${switchTodaySess ? `<button type="button" class="thc-fb-btn is-back thc-heff-btn" data-thc-switch-sess="${escapeHtml(switchTodaySess.id)}">${svgBackArr}<span>Bản ${escapeHtml(switchTodaySess.effShort || 'hôm nay')}</span></button>` : ''}
          </div>`
        : '');
    const futureBannerHtml = heroEffStripHtml;

    const heroParts = String(heroMainText || '').match(/^((?:[\u2600-\u27BF]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDD00-\uDFFF])\uFE0F?)\s*(.*)$/);
    const heroIconTxt = heroParts ? heroParts[1] : '📅';
    const heroCleanMain = heroParts && heroParts[2] ? heroParts[2] : heroMainText;
    const heroSvgIco = /🌙|🌆/.test(heroIconTxt)
      ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'
      : (/🎉|🎊/.test(heroIconTxt)
        ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 15 2 2 4-4"/></svg>'
        : (/🔔|⏱️|⏰|🟢/.test(heroIconTxt)
          ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
          : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'));
    const svgBulIco = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M10 6h8M10 10h8M10 14h4"/></svg>';
    const svgSyncIco = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>';
    if (!global.__thcLastSyncTs) global.__thcLastSyncTs = Date.now();
    const syncDiffMin = Math.max(0, Math.floor((Date.now() - global.__thcLastSyncTs) / 60000));
    const syncAgeLabel = syncDiffMin <= 0 ? 'Vừa xong' : (syncDiffMin < 60 ? `${syncDiffMin}p trước` : 'Làm mới');
    const weekendChecklistHtml = buildWeekendChecklistHtml();
    const wkDoneMatch = String(weekendChecklistHtml || '').match(/\((\d\/4)\)/);
    const wkDoneBadge = wkDoneMatch ? wkDoneMatch[1] : '0/4';
    const wkAllDone = wkDoneBadge === '4/4';

    const ns = liveDuty && liveDuty.nextSlot ? liveDuty.nextSlot : null;
    const isLiveNow = Boolean(liveDuty && liveDuty.isLive);
    const totalClsCnt = (liveDuty && liveDuty.totalClasses) || (counts && counts.classes) || 0;
    const rawFreeShiftStats = (slot && slot.isOffDay) ? null : computeTodayShiftAndFreeStats(slot, liveDuty);
    const isOffOrZeroToday = Boolean(
      (slot && slot.isOffDay)
      || (!isLiveNow && rawFreeShiftStats && rawFreeShiftStats.morningClasses === 0 && rawFreeShiftStats.afternoonClasses === 0)
    );
    const nextDayPreview = isOffOrZeroToday ? computeNextSchoolDayKpiPreview(new Date()) : null;
    // Ngày nghỉ: chỉ tính 1 lần duy nhất cho Sáng Tiết 1 ngày học kế tiếp (tăng tốc renderHomeCard)
    const freeShiftStats = (isOffOrZeroToday && nextDayPreview && typeof nextDayPreview.colIdx === 'number')
      ? (computeTodayShiftAndFreeStats(slot, { isLive: true, colIdx: nextDayPreview.colIdx, sessIdx: 0, periodIdx: 0 }) || rawFreeShiftStats)
      : (rawFreeShiftStats || computeTodayShiftAndFreeStats(slot, liveDuty));
    const freeSlotTagOverride = (isOffOrZeroToday && nextDayPreview && nextDayPreview.fullDow)
      ? `${nextDayPreview.fullDow}`
      : (freeShiftStats ? freeShiftStats.slotTag : '');
    const kpi1Num = isLiveNow
      ? `${liveDuty.activeClasses}/${totalClsCnt}`
      : (nextDayPreview ? `${nextDayPreview.dayClasses}/${totalClsCnt}` : `0/${totalClsCnt}`);
    const kpi1Lbl = isLiveNow
      ? 'Lớp đang học'
      : (nextDayPreview ? `Lớp học ${nextDayPreview.fullDow}` : 'Lớp đang học');
    const kpi2Num = ns ? `${ns.activeClasses}/${ns.totalClasses}` : `${todaySub.totalAllWeek}`;
    const kpi2Lbl = ns ? `Tới ${ns.startHm} • Tiết ${ns.periodNum}` : 'Dạy thay tuần';
    const kpi3Num = nextDayPreview
      ? `${nextDayPreview.morningClasses} / ${nextDayPreview.afternoonClasses}`
      : (freeShiftStats ? `${freeShiftStats.morningClasses} / ${freeShiftStats.afternoonClasses}` : '0 / 0');
    const kpi3Lbl = nextDayPreview ? `Sáng/Chiều ${nextDayPreview.fullDow}` : 'Lớp Sáng / Chiều';

    const noticeZoneHtml = (alertsRowHtml || tomorrowPrepHtml)
      ? `<div class="thc-notice-zone">${alertsRowHtml ? `<div class="thc-alerts-wrap">${alertsRowHtml}</div>` : ''}${tomorrowPrepHtml || ''}</div>`
      : '';

    const kpiDockedHtml = activeScope === 'school'
      ? `<div class="thc-kpi-trio is-docked">
          <button type="button" class="thc-kpi-box is-blue" id="${ns ? 'btnThcDutyNow' : 'btnThcLiveDuty'}">
            <span class="thc-kpi-num">${escapeHtml(kpi1Num)}</span>
            <span class="thc-kpi-lbl">${escapeHtml(kpi1Lbl)}</span>
          </button>
          ${ns ? `<button type="button" class="thc-kpi-box is-indigo" id="btnThcDutyNext" data-duty-day="${ns.colIdx}" data-duty-sess="${ns.sessIdx}" data-duty-period="${ns.periodIdx}">
            <span class="thc-kpi-num">${escapeHtml(kpi2Num)}</span>
            <span class="thc-kpi-lbl">${escapeHtml(kpi2Lbl)}</span>
          </button>` : `<button type="button" class="thc-kpi-box is-indigo" id="btnThcKpiSubShortcut">
            <span class="thc-kpi-num">${escapeHtml(kpi2Num)}</span>
            <span class="thc-kpi-lbl">${escapeHtml(kpi2Lbl)}</span>
          </button>`}
          <button type="button" class="thc-kpi-box is-green" id="btnThcKpiFreeShortcut">
            <span class="thc-kpi-num">${escapeHtml(kpi3Num)}</span>
            <span class="thc-kpi-lbl">${escapeHtml(kpi3Lbl)}</span>
          </button>
        </div>`
      : '';

    const heroShortDate = String(slot.dateStr || '').replace(/\/\d{4}$/, '');
    const heroCompactMain = String(heroCleanMain || '')
      .replace(/^Hôm nay\s*[:•-]?\s*/i, '')
      .trim();
    const heroCompactSub = (() => {
      let s = String(heroSubText || '')
        .replace(/\u00A0/g, ' ')
        .replace(/Không có tiết chính khóa\s*[•·-]?\s*/gi, '')
        .replace(/Chưa có tiết chính khóa\s*[•·-]?\s*/gi, '')
        .replace(/,\s*\d{1,2}\/\d{1,2}\b/g, '')
        .trim();
      if (!s || heroCompactMain.toLowerCase().includes(s.toLowerCase())) return '';
      return s;
    })();
    const heroStatusLine = heroCompactSub ? `${heroCompactMain} • ${heroCompactSub}` : heroCompactMain;

    const heroTopZoneHtml = `
      <div class="thc-top-zone">
        <div class="thc-command-card${activeScope === 'school' ? ' has-kpi' : ''}">
          <div class="thc-hero-banner tone-${countdownTone}">
            <div class="thc-hero-top">
              <div class="thc-hero-left" title="Bấm xem nhanh Trực ban / lớp đang học">
                <div class="thc-hero-date">${escapeHtml(slot.dayName)}, ${escapeHtml(slot.dateStr)} • ${escapeHtml(slot.timeStr)}</div>
                <div class="thc-hero-status">${countdownTone === 'live' ? '<i class="thc-hero-live-dot" aria-hidden="true"></i>' : ''}<span class="thc-hero-status-txt">${escapeHtml(heroStatusLine)}</span></div>
              </div>
              <div class="thc-hero-actions">
                <button type="button" class="thc-hero-bul-btn" id="btnThcDailyBulletin">${svgBulIco}<span>Bản tin</span></button>
              </div>
            </div>
            ${typeof slot.progressPct === 'number' ? `<div class="thc-hero-progress" aria-hidden="true"><span style="width:${slot.progressPct}%"></span></div>` : ''}
            ${heroEffStripHtml}
          </div>
          ${kpiDockedHtml}
        </div>
        <div class="thc-cmd-bar${activeScope === 'school' ? ' is-school-bar' : ''}">
          <div class="thc-scope-bar" role="tablist" aria-label="Chọn khu vực trang Hôm nay">
            <button type="button" class="thc-scope-btn is-personal ${activeScope === 'personal' ? 'active' : ''}" data-thc-scope="personal" aria-selected="${activeScope === 'personal' ? 'true' : 'false'}">
              <span>Cá nhân</span>${personalBadgeHtml}
            </button>
            <button type="button" class="thc-scope-btn is-school ${activeScope === 'school' ? 'active' : ''}" data-thc-scope="school" aria-selected="${activeScope === 'school' ? 'true' : 'false'}">
              <span>Toàn trường</span>${schoolBadgeHtml}
            </button>
          </div>
          ${activeScope === 'school' ? `<div class="thc-cmd-tools">
            <button type="button" class="thc-cmd-ico-btn" id="btnThcQuickLookup" title="Tìm nhanh GV / Lớp" aria-label="Tìm nhanh GV / Lớp">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>
              <span class="thc-cmd-pc-lbl">Tìm nhanh GV / Lớp</span>
            </button>
            <button type="button" class="thc-wk-mini-btn${wkAllDone ? ' is-done' : ''}" id="btnThcOpenWkModal" title="Bảng kiểm Chốt TKB cuối tuần">
              <span class="thc-wk-ico" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg></span>
              <span class="thc-cmd-pc-lbl">Chốt tuần</span>
              <strong>${wkDoneBadge}</strong>
            </button>
          </div>` : ''}
        </div>
      </div>
    `;

    const schoolSearchHtml = '';
    const kpi3StripHtml = noticeZoneHtml;

    // Tủ 6 cuốn Sổ Bìa Màu Cao Cấp (Mẫu B) — số lớn trắng tinh, chạm mở popup tại chỗ
    const subTileNum = totalSubToday > 0
      ? `${totalSubToday} tiết`
      : (todaySub.totalAllWeek > 0 ? `${todaySub.totalAllWeek} tiết` : '0 tiết');
    const subTileSub = totalSubToday > 0
      ? `Hôm nay: ${totalSubToday} • Cả tuần: ${todaySub.totalAllWeek}`
      : (todaySub.totalAllWeek > 0 ? `Hôm nay: 0 • Cả tuần: ${todaySub.totalAllWeek}` : 'Chưa có biến động');
    const freeTileTitle = freeSlotTagOverride ? `GV trống ${freeSlotTagOverride}` : 'GV trống tiết';
    const freeTileNum = freeShiftStats ? `${freeShiftStats.freeCount} trống` : '›';
    const freeOffSessionCnt = freeShiftStats ? Math.max(0, freeShiftStats.freeCount - freeShiftStats.onCampusFreeCount) : 0;
    const freeTileSub = freeShiftStats
      ? ((isOffOrZeroToday && nextDayPreview && nextDayPreview.fullDow)
        ? `Tiết 1 • Có mặt: ${freeShiftStats.onCampusFreeCount} • Nghỉ: ${freeOffSessionCnt}`
        : `Có mặt: ${freeShiftStats.onCampusFreeCount} • Nghỉ buổi: ${freeOffSessionCnt}`)
      : 'Xem GV trống theo tiết';
    const examTileNum = upcomingExams.length > 0 ? `${upcomingExams.length} buổi` : '0 buổi';
    const firstTodayExam = upcomingExams.find((ex) => ex.isToday);
    const fmtExamShortDate = (rawLbl) => {
      const m = String(rawLbl || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (!m) return String(rawLbl || '').replace(/\/\d{4}$/, '');
      const dd = m[1].padStart(2, '0');
      const mm = m[2].padStart(2, '0');
      const dow = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getDay();
      const dowFull = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][dow] || '';
      return dowFull ? `${dowFull}, ${dd}/${mm}` : `${dd}/${mm}`;
    };
    const examTileSub = upcomingExams.length > 0
      ? (firstTodayExam
        ? `Hôm nay: ${firstTodayExam.startHm ? `${firstTodayExam.startHm} ` : ''}(${firstTodayExam.session || 'Thi'})`.replace(/\s+\(\)$/, '')
        : `${fmtExamShortDate(upcomingExams[0].dateLabel)} • ${upcomingExams[0].session || ''}`.replace(/\s*•\s*$/, ''))
      : 'Không có lịch thi 7 ngày tới';
    const wkDutySub = (() => {
      if (liveDuty && liveDuty.dutyNames && liveDuty.dutyNames.length) {
        return liveDuty.dutyNames.join(', ');
      }
      let dMap = {};
      try { dMap = JSON.parse(localStorage.getItem(WEEKLY_DUTY_KEY) || '{}') || {}; } catch (_) {}
      const pickNamesForCol = (cIdx) => {
        if (typeof cIdx !== 'number' || cIdx < 0) return [];
        const raw = []
          .concat(Array.isArray(dMap[`${cIdx}|0`]) ? dMap[`${cIdx}|0`] : (dMap[`${cIdx}|0`] ? [dMap[`${cIdx}|0`]] : []))
          .concat(Array.isArray(dMap[`${cIdx}|1`]) ? dMap[`${cIdx}|1`] : (dMap[`${cIdx}|1`] ? [dMap[`${cIdx}|1`]] : []));
        const seen = new Set();
        const out = [];
        raw.filter(Boolean).forEach((t) => {
          const info = ctxRender ? resolveTeacherEntry(ctxRender, t) : { displayName: t };
          const s = compactShortTeacher(info.displayName || t, ctxRender);
          if (s && !seen.has(s)) { seen.add(s); out.push(s); }
        });
        return out;
      };
      const targetCol = (isOffOrZeroToday && nextDayPreview && typeof nextDayPreview.colIdx === 'number')
        ? nextDayPreview.colIdx
        : findDayColIdx(ctxRender && ctxRender.gridSpec, new Date().getDay());
      const targetPrefix = (isOffOrZeroToday && nextDayPreview && nextDayPreview.fullDow)
        ? `${nextDayPreview.fullDow}: `
        : 'Hôm nay: ';
      const targetNames = pickNamesForCol(targetCol);
      if (targetNames.length) {
        const shown = targetNames.slice(0, 2).join(', ');
        return `${targetPrefix}${shown}${targetNames.length > 2 ? ` +${targetNames.length - 2}` : ''}`;
      }
      let assignedDays = 0;
      for (let c = 0; c < 6; c++) {
        if (pickNamesForCol(c).length) assignedDays++;
      }
      return assignedDays > 0 ? `Đã xếp trực ${assignedDays}/6 ngày` : 'Phân công trực ban tuần';
    })();

    const isSubZero = totalSubToday === 0 && todaySub.totalAllWeek === 0;
    const isExamZero = upcomingExams.length === 0;
    const svgIcoLeave = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m10 14 4 4m0-4-4 4"/></svg>';
    const svgIcoSubLog = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>';
    const svgIcoSub = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>';
    const svgIcoFree = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/></svg>';
    const svgIcoExam = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h4"/></svg>';
    const svgIcoDuty = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>';

    const dash6GridHtml = `
      <div class="thc-dash-grid">
        <button type="button" class="thc-dash-tile is-leave${lvPending > 0 ? ' is-has-new' : ''}" id="btnThcOpenLeave">
          <div class="thc-dt-top">
            <span class="thc-dt-ico is-amber" aria-hidden="true">${svgIcoLeave}</span>
            <span class="thc-dt-num${lvPending > 0 ? ' is-alert-pill' : ' is-zero'}">${lvPending > 0 ? `<i class="thc-alert-dot"></i>${lvPending} mới` : '0 mới'}</span>
          </div>
          <div class="thc-dt-title">Báo nghỉ GV</div>
          <div class="thc-dt-sub">${escapeHtml(lvSubText)}</div>
        </button>

        <button type="button" class="thc-dash-tile is-sublog${slPending > 0 ? ' is-has-new' : ''}" id="btnThcOpenSubLog">
          <div class="thc-dt-top">
            <span class="thc-dt-ico is-teal" aria-hidden="true">${svgIcoSubLog}</span>
            <span class="thc-dt-num${slPending > 0 ? ' is-alert-pill' : ' is-zero'}">${slPending > 0 ? `<i class="thc-alert-dot"></i>${slPending} mới` : '0 mới'}</span>
          </div>
          <div class="thc-dt-title">Sổ Dạy thay Web</div>
          <div class="thc-dt-sub">${escapeHtml(slSubText)}</div>
        </button>

        <button type="button" class="thc-dash-tile is-sub-today" id="btnThcOpenSub">
          <div class="thc-dt-top">
            <span class="thc-dt-ico is-blue" aria-hidden="true">${svgIcoSub}</span>
            <span class="thc-dt-num${isSubZero ? ' is-zero' : ''}">${escapeHtml(subTileNum)}</span>
          </div>
          <div class="thc-dt-title">Lịch Dạy thay</div>
          <div class="thc-dt-sub">${escapeHtml(subTileSub)}</div>
        </button>

        <button type="button" class="thc-dash-tile is-free-tea" id="btnThcOpenFreeTea">
          <div class="thc-dt-top">
            <span class="thc-dt-ico is-green" aria-hidden="true">${svgIcoFree}</span>
            <span class="thc-dt-num">${escapeHtml(freeTileNum)}</span>
          </div>
          <div class="thc-dt-title">${escapeHtml(freeTileTitle)}</div>
          <div class="thc-dt-sub">${escapeHtml(freeTileSub)}</div>
        </button>

        <button type="button" class="thc-dash-tile is-exam-tile${hasTodayExam ? ' is-has-new' : ''}" id="btnThcOpenExamPopup">
          <div class="thc-dt-top">
            <span class="thc-dt-ico is-purple" aria-hidden="true">${svgIcoExam}</span>
            <span class="thc-dt-num${isExamZero ? ' is-zero' : ''}">${escapeHtml(examTileNum)}</span>
          </div>
          <div class="thc-dt-title">Lịch thi sắp tới</div>
          <div class="thc-dt-sub">${escapeHtml(examTileSub)}</div>
        </button>

        <button type="button" class="thc-dash-tile is-wkduty-tile" id="btnThcOpenWkDuty">
          <div class="thc-dt-top">
            <span class="thc-dt-ico is-indigo" aria-hidden="true">${svgIcoDuty}</span>
            <span class="thc-dt-num">Cả tuần</span>
          </div>
          <div class="thc-dt-title">Trực ban tuần</div>
          <div class="thc-dt-sub">${escapeHtml(wkDutySub)}</div>
        </button>
      </div>
    `;

    const paneBodyHtml = activeScope === 'personal'
      ? `${mySchedHtml}${todoCardHtml}`
      : `${schoolSearchHtml}${kpi3StripHtml}${dash6GridHtml}`;
    const animCls = _pendingScopeAnim ? ` is-slide-${_pendingScopeAnim}` : '';
    _pendingScopeAnim = '';

    const heroStaticSig = [
      countdownTone,
      heroIconTxt,
      `${slot.dayName},${slot.dateStr}`,
      Boolean(heroSubText),
      typeof slot.progressPct === 'number',
      activeScope,
      personalBadgeHtml,
      schoolBadgeHtml,
      futureBannerHtml,
      kpi1Num,
      kpi2Num,
      kpi3Num,
      wkDoneBadge
    ].join('|');

    card.classList.toggle('is-school-view', activeScope === 'school');
    card.classList.toggle('is-personal-view', activeScope !== 'school');
    try {
      const heroSec = document.getElementById('heroLanding');
      const pcSec = document.getElementById('pcTodaySection');
      const isMob = typeof global.innerWidth === 'number' && global.innerWidth <= 900;
      const isTodayVisible = isMob
        ? !!(heroSec && heroSec.style.display !== 'none')
        : !!(pcSec && pcSec.style.display !== 'none');
      document.body.classList.toggle('mp-today-school-lock', isMob && activeScope === 'school' && isTodayVisible);
    } catch (_) {}

    const nextHomeHtml = `
      ${heroTopZoneHtml}
      <div class="thc-scope-pane-wrap${animCls}">${paneBodyHtml}</div>
    `;
    if (!animCls && nextHomeHtml === _lastRenderedHomeHtml && card.childElementCount > 0) {
      return;
    }
    if (!animCls && card.childElementCount > 0 && paneBodyHtml === _lastRenderedPaneBodyHtml && heroStaticSig === _lastRenderedHeroSig) {
      const dtEl = card.querySelector('.thc-hero-date');
      if (dtEl) dtEl.textContent = `${slot.dayName}, ${slot.dateStr} • ${slot.timeStr}`;
      const stTxtEl = card.querySelector('.thc-hero-status-txt') || card.querySelector('.thc-hero-status');
      if (stTxtEl) stTxtEl.textContent = heroStatusLine;
      const progEl = card.querySelector('.thc-hero-progress > span');
      if (progEl && typeof slot.progressPct === 'number') progEl.style.width = `${slot.progressPct}%`;
      const syncBtnEl = card.querySelector('#btnThcQuickSync');
      if (syncBtnEl) syncBtnEl.title = `Làm mới dữ liệu (${syncAgeLabel})`;
      _lastRenderedHomeHtml = nextHomeHtml;
      return;
    }
    _lastRenderedHomeHtml = nextHomeHtml;
    _lastRenderedPaneBodyHtml = paneBodyHtml;
    _lastRenderedHeroSig = heroStaticSig;
    card.innerHTML = nextHomeHtml;
    card.querySelectorAll('.thc-scope-btn[data-thc-scope]').forEach((sBtn) => {
      sBtn.addEventListener('click', () => {
        const nextScope = sBtn.dataset.thcScope === 'personal' ? 'personal' : 'school';
        switchHomeScopeWithAnim(nextScope);
      });
    });
    const pendingBarBtn = card.querySelector('#btnThcPendingBar');
    if (pendingBarBtn) {
      pendingBarBtn.addEventListener('click', () => {
        if (lvPending > 0 && global.LeavePlanner && typeof global.LeavePlanner.openModal === 'function') {
          global.LeavePlanner.openModal();
        } else {
          goTab('audit');
        }
      });
    }
    const quickLookupBtn = card.querySelector('#btnThcQuickLookup');
    if (quickLookupBtn) {
      quickLookupBtn.addEventListener('click', () => {
        if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openQuickSearch === 'function') {
          global.__TKB_APP_BRIDGE__.openQuickSearch();
        } else {
          document.getElementById('btnGlobalQuickSearch')?.click();
        }
      });
    }
    const tmrToggleBtn = card.querySelector('#btnThcTmrToggle');
    if (tmrToggleBtn) {
      tmrToggleBtn.addEventListener('click', () => {
        global.__thcTmrExpanded = !global.__thcTmrExpanded;
        renderHomeCard();
      });
    }
    const tmrBulBtn = card.querySelector('#btnThcTmrBulletin');
    if (tmrBulBtn) {
      tmrBulBtn.addEventListener('click', () => openDailyBulletinModal(1));
    }
    const tmrRemindBtn = card.querySelector('#btnThcTmrRemindSub');
    if (tmrRemindBtn) {
      tmrRemindBtn.addEventListener('click', () => {
        const tmrData = collectDailyBulletinData(1);
        const list = (tmrData && Array.isArray(tmrData.dayChanges)) ? tmrData.dayChanges : [];
        if (!list.length) return;
        const msg = [
          `🏫 NHẮC LỊCH DẠY THAY NGÀY MAI (${tmrData.dayLabel}, ${tmrData.dateStr}) — TRƯỜNG THPT SÁNG SƠN`,
          ...list.map((c) => {
            const txt = (c && typeof c === 'object') ? (c.text || '') : String(c || '');
            return `• ${String(txt).replace(/^\s*[•\-]\s*/, '')}`;
          }).filter((s) => s !== '• '),
          'Trân trọng cảm ơn các Thầy/Cô!'
        ].join('\n');
        if (global.TkbReminderShare && typeof global.TkbReminderShare.shareReminderText === 'function') {
          global.TkbReminderShare.shareReminderText('Nhắc lịch dạy thay ngày mai', msg);
        }
      });
    }
    card.querySelectorAll('[data-thc-sub-remind]').forEach((rBtn) => {
      rBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(rBtn.getAttribute('data-thc-sub-remind'));
        const item = visibleSubs[idx];
        if (!item) return;
        const dateLbl = `${slot.dayName}, ${slot.dateStr}`;
        const msg = buildSubReminderMessage(todaySub.items, dateLbl, item.toTeacher);
        if (global.TkbReminderShare && typeof global.TkbReminderShare.shareReminderText === 'function') {
          global.TkbReminderShare.shareReminderText('Nhắc lịch dạy thay hôm nay', msg);
        }
      });
    });
    card.querySelectorAll('[data-open-bg]').forEach((bgBtn) => {
      bgBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openTeacherBaoGiangModal(bgBtn.getAttribute('data-open-bg'), bgBtn.getAttribute('data-bg-name') || '');
      });
    });
    const openMonthlyBtn = card.querySelector('#btnThcOpenMonthlyReport');
    if (openMonthlyBtn) {
      openMonthlyBtn.addEventListener('click', () => {
        if (global.MonthlyReport && typeof global.MonthlyReport.openModal === 'function') {
          global.MonthlyReport.openModal();
        }
      });
    }
    const wkToggleBtn = card.querySelector('#btnThcWkToggle');
    if (wkToggleBtn) {
      wkToggleBtn.addEventListener('click', () => {
        const curOpen = _wkChecklistManualToggle !== null ? _wkChecklistManualToggle : isWeekendFinalizeWindow(new Date());
        _wkChecklistManualToggle = !curOpen;
        renderHomeCard();
      });
    }
    card.querySelectorAll('[data-wk-toggle]').forEach((tBtn) => {
      tBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const k = tBtn.getAttribute('data-wk-toggle');
        if (k) {
          toggleWeekendChecklistManual(k);
          renderHomeCard();
        }
      });
    });
    card.querySelectorAll('[data-wk-act]').forEach((aBtn) => {
      aBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = aBtn.getAttribute('data-wk-act');
        if (act === 'leave') {
          if (global.LeavePlanner && typeof global.LeavePlanner.openModal === 'function') global.LeavePlanner.openModal();
          else goTab('substitute');
        } else if (act === 'audit') {
          goTab('audit');
        } else if (act === 'cloud') {
          if (global.CloudSync && typeof global.CloudSync.openModal === 'function') global.CloudSync.openModal();
        } else if (act === 'send') {
          goTab(global.innerWidth <= 900 ? 'export' : 'email');
        }
      });
    });
    const tmrSchedBtn = card.querySelector('#btnThcTmrMySched');
    if (tmrSchedBtn) {
      tmrSchedBtn.addEventListener('click', () => {
        setHomeScopeMode('personal');
        _userPickedSchedMode = true;
        _schedViewMode = 'tomorrow';
        renderHomeCard();
        setTimeout(() => {
          document.querySelector('#todayHomeCard .thc-my-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 50);
      });
    }
    const openLeaveBtn = card.querySelector('#btnThcOpenLeave');
    if (openLeaveBtn) {
      openLeaveBtn.addEventListener('click', () => {
        if (global.LeavePlanner && typeof global.LeavePlanner.openModal === 'function') {
          global.LeavePlanner.openModal();
        }
      });
    }
    const openSubLogBtn = card.querySelector('#btnThcOpenSubLog');
    if (openSubLogBtn) {
      openSubLogBtn.addEventListener('click', () => {
        if (global.SubLogPortal && typeof global.SubLogPortal.openModal === 'function') {
          global.SubLogPortal.openModal('list');
        }
      });
    }
    const openFreeTeaBtn = card.querySelector('#btnThcOpenFreeTea');
    if (openFreeTeaBtn) {
      openFreeTeaBtn.addEventListener('click', () => {
        if (freeShiftStats) openQuickFreeTeachersModal(freeShiftStats.colIdx, freeShiftStats.sessIdx, freeShiftStats.periodIdx);
        else openQuickFreeTeachersModal();
      });
    }
    const openWkModalBtn = card.querySelector('#btnThcOpenWkModal');
    if (openWkModalBtn) {
      openWkModalBtn.addEventListener('click', () => openWeekendChecklistModal());
    }
    const openExamPopupBtn = card.querySelector('#btnThcOpenExamPopup');
    if (openExamPopupBtn) {
      openExamPopupBtn.addEventListener('click', () => {
        if (global.innerWidth <= 900 && global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('schedule', { asPopup: true });
        } else {
          goTab('proctoring');
        }
      });
    }
    const openWkDutyBtn = card.querySelector('#btnThcOpenWkDuty');
    if (openWkDutyBtn) {
      openWkDutyBtn.addEventListener('click', () => openQuickWeeklyDutyModal());
    }
    const kpiSubBtn = card.querySelector('#btnThcKpiSubShortcut');
    if (kpiSubBtn) {
      kpiSubBtn.addEventListener('click', () => {
        if (global.innerWidth <= 900) openQuickSubstituteModal();
        else goTab('substitute');
      });
    }
    const kpiFreeBtn = card.querySelector('#btnThcKpiFreeShortcut');
    if (kpiFreeBtn) {
      kpiFreeBtn.addEventListener('click', () => openQuickFreeTeachersModal(null, null, null));
    }
    const examToggleBtn = card.querySelector('#btnThcExamToggle');
    if (examToggleBtn) {
      examToggleBtn.addEventListener('click', () => {
        global.__thcExamExpanded = !global.__thcExamExpanded;
        renderHomeCard();
      });
    }
    const todoCardToggleBtn = card.querySelector('#btnThcTodoCardToggle');
    if (todoCardToggleBtn) {
      todoCardToggleBtn.addEventListener('click', () => {
        global.__thcTodoCardExpanded = !global.__thcTodoCardExpanded;
        if (!global.__thcTodoCardExpanded) _todoAdding = false;
        renderHomeCard();
      });
    }
    const openExamRoomsBtn = card.querySelector('#btnThcOpenExamRooms');
    if (openExamRoomsBtn) {
      openExamRoomsBtn.addEventListener('click', () => {
        if (global.innerWidth <= 900 && global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('rooms', { asPopup: true });
        } else {
          goTab('proctoring');
        }
      });
    }
    const openPersonalExamsBtn = card.querySelector('#btnThcOpenPersonalExams');
    if (openPersonalExamsBtn) {
      openPersonalExamsBtn.addEventListener('click', () => {
        if (global.innerWidth <= 900 && global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('rooms', { asPopup: true });
        } else {
          goTab('proctoring');
        }
      });
    }
    card.querySelectorAll('[data-thc-open-pexam]').forEach((el) => {
      el.addEventListener('click', () => {
        if (global.innerWidth <= 900 && global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('rooms', { asPopup: true });
        } else {
          goTab('proctoring');
        }
      });
    });
    card.querySelectorAll('[data-thc-pexam-remind]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const msg = btn.getAttribute('data-thc-pexam-remind') || '';
        if (msg && global.TkbReminderShare && typeof global.TkbReminderShare.shareReminderText === 'function') {
          global.TkbReminderShare.shareReminderText('Nhắc lịch coi thi', msg);
        }
      });
    });
    card.querySelectorAll('.thc-exam-item').forEach((exEl) => {
      exEl.addEventListener('click', () => {
        if (global.innerWidth <= 900 && global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('schedule', { asPopup: true });
        } else {
          goTab('proctoring');
        }
      });
    });
    const heroTopEl = card.querySelector('.thc-hero-top');
    if (heroTopEl) heroTopEl.addEventListener('click', (e) => {
      if (e.target && e.target.closest('button, a, [data-thc-switch-sess]')) return;
      if (global.innerWidth <= 900) {
        openQuickDutyModal(null, null, null);
      } else if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openDutySlot === 'function') {
        global.__TKB_APP_BRIDGE__.openDutySlot(null, null, null);
      } else {
        goTab('audit');
      }
    });
    const liveDutyBtn = card.querySelector('#btnThcLiveDuty');
    if (liveDutyBtn) liveDutyBtn.addEventListener('click', () => {
      if (global.innerWidth <= 900) {
        openQuickDutyModal(null, null, null);
      } else if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openDutySlot === 'function') {
        global.__TKB_APP_BRIDGE__.openDutySlot(null, null, null);
      } else {
        goTab('audit');
      }
    });
    const dutyNowBtn = card.querySelector('#btnThcDutyNow');
    if (dutyNowBtn) dutyNowBtn.addEventListener('click', () => {
      if (global.innerWidth <= 900) {
        openQuickDutyModal(null, null, null);
      } else if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openDutySlot === 'function') {
        global.__TKB_APP_BRIDGE__.openDutySlot(null, null, null);
      } else {
        goTab('audit');
      }
    });
    const dutyNextBtn = card.querySelector('#btnThcDutyNext');
    if (dutyNextBtn) dutyNextBtn.addEventListener('click', () => {
      const dIdx = Number(dutyNextBtn.dataset.dutyDay);
      const sIdx = Number(dutyNextBtn.dataset.dutySess);
      const pIdx = Number(dutyNextBtn.dataset.dutyPeriod);
      if (global.innerWidth <= 900) {
        openQuickDutyModal(dIdx, sIdx, pIdx);
      } else if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openDutySlot === 'function') {
        global.__TKB_APP_BRIDGE__.openDutySlot(dIdx, sIdx, pIdx);
      } else {
        goTab('audit');
      }
    });
    card.querySelectorAll('.thc-day-btn[data-thc-mode]').forEach((dBtn) => {
      dBtn.addEventListener('click', () => {
        const m = dBtn.dataset.thcMode;
        _userPickedSchedMode = true;
        _schedViewMode = (m === 'tomorrow' || m === 'week') ? m : 'today';
        renderHomeCard();
      });
    });
    card.querySelectorAll('[data-thc-switch-sess]').forEach((swBtn) => {
      swBtn.addEventListener('click', () => {
        const sid = swBtn.dataset.thcSwitchSess;
        if (sid) {
          _userPickedSchedMode = false;
          switchToSessionById(sid);
        }
      });
    });
    card.querySelectorAll('[data-thc-go-week]').forEach((wkBtn) => {
      wkBtn.addEventListener('click', () => {
        setHomeScopeMode('personal');
        _userPickedSchedMode = true;
        _schedViewMode = 'week';
        renderHomeCard();
      });
    });
    const pinBtn = card.querySelector('#btnThcPinTeacher');
    if (pinBtn) pinBtn.addEventListener('click', openMultiTeacherPinPicker);
    card.querySelectorAll('.thc-my-name-btn[data-open-tea], .thc-cell[data-open-tea]').forEach((tBtn) => {
      tBtn.addEventListener('click', () => {
        const tea = tBtn.dataset.openTea;
        if (tea && global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openEntityInTkb === 'function') {
          global.__TKB_APP_BRIDGE__.openEntityInTkb('teacher', tea);
        } else {
          goTab('export');
        }
      });
    });
    card.querySelectorAll('.thc-my-name-btn[data-open-cls], .thc-cell[data-open-cls], .thc-my-pill[data-open-cls], .thc-my-next-pill[data-open-cls], .thc-focus-strip[data-open-cls]').forEach((cBtn) => {
      cBtn.addEventListener('click', () => {
        const cls = cBtn.dataset.openCls;
        if (cls && global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openEntityInTkb === 'function') {
          global.__TKB_APP_BRIDGE__.openEntityInTkb('class', cls);
        } else {
          goTab('export');
        }
      });
    });
    const focusTmrBtn = card.querySelector('#btnThcFocusTomorrow');
    if (focusTmrBtn) {
      focusTmrBtn.addEventListener('click', () => {
        if (focusTmrBtn.dataset.focusAction === 'week') {
          const pinK = focusTmrBtn.dataset.focusPin || '';
          const colSet = getCollapsedPinsSet();
          const wasCollapsed = pinK && colSet.has(pinK);
          if (_schedViewMode !== 'week' || wasCollapsed) {
            if (wasCollapsed) {
              colSet.delete(pinK);
              saveCollapsedPinsSet(colSet);
            }
            _userPickedSchedMode = true;
            _schedViewMode = 'week';
            renderHomeCard();
            return;
          }
          const code = focusTmrBtn.dataset.focusCode || '';
          const kind = focusTmrBtn.dataset.focusKind === 'class' ? 'class' : 'teacher';
          if (code && global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openEntityInTkb === 'function') {
            global.__TKB_APP_BRIDGE__.openEntityInTkb(kind, code);
          } else {
            goTab('export');
          }
          return;
        }
        _userPickedSchedMode = true;
        _schedViewMode = 'tomorrow';
        renderHomeCard();
      });
    }
    card.querySelectorAll('.thc-my-share[data-share-pin]').forEach((shBtn) => {
      shBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pk = shBtn.dataset.sharePin;
        if (pk) openPersonalShareSheet(pk);
      });
    });
    card.querySelectorAll('.thc-cls-note-pill[data-edit-cls-note]').forEach((np) => {
      np.addEventListener('click', () => openClassNotesModal(np.dataset.editClsNote || ''));
    });
    const btnClsNotes = card.querySelector('#btnThcClassNotes');
    if (btnClsNotes) btnClsNotes.addEventListener('click', () => openClassNotesModal(''));
    const btnIcs = card.querySelector('#btnThcExportIcs');
    if (btnIcs) btnIcs.addEventListener('click', () => openIcsExportModal(''));
    const btnWp = card.querySelector('#btnThcWallpaper');
    if (btnWp) btnWp.addEventListener('click', () => openWallpaperModal(''));
    // Sự kiện khối Việc cần làm hôm nay
    const todoTgl = card.querySelector('#btnThcTodoToggle');
    if (todoTgl) todoTgl.addEventListener('click', () => { _todoExpanded = !_todoExpanded; renderHomeCard(); });
    const todoAddBtn = card.querySelector('#btnThcTodoAdd');
    if (todoAddBtn) {
      todoAddBtn.addEventListener('click', () => {
        _todoAdding = !_todoAdding;
        renderHomeCard();
        if (_todoAdding) {
          setTimeout(() => { document.getElementById('inpThcQuickNote')?.focus(); }, 60);
        }
      });
    }
    const todoOpenAll = card.querySelector('#btnThcTodoOpenAll');
    if (todoOpenAll) todoOpenAll.addEventListener('click', () => { document.getElementById('btnQuickNotes')?.click(); });
    const saveNewTodo = () => {
      const inp = card.querySelector('#inpThcQuickNote');
      const txt = inp ? inp.value.trim() : '';
      if (!txt) return;
      const cur = loadQuickNotesList();
      cur.unshift({ id: 'qn_' + Date.now(), text: txt, done: false, createdAt: new Date().toLocaleDateString('vi-VN') });
      saveQuickNotesList(cur);
      _todoAdding = false;
      renderHomeCard();
    };
    const saveNoteBtn = card.querySelector('#btnThcSaveNote');
    if (saveNoteBtn) saveNoteBtn.addEventListener('click', saveNewTodo);
    const inpNote = card.querySelector('#inpThcQuickNote');
    if (inpNote) {
      let noteComposing = false;
      inpNote.addEventListener('compositionstart', () => { noteComposing = true; });
      inpNote.addEventListener('compositionend', () => { noteComposing = false; });
      inpNote.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !noteComposing && !e.isComposing) {
          e.preventDefault();
          saveNewTodo();
        }
      });
    }
    card.querySelectorAll('.thc-todo-chk[data-note-id]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.noteId;
        const cur = loadQuickNotesList();
        const hit = cur.find((x) => x && x.id === id);
        if (hit) hit.done = cb.checked;
        saveQuickNotesList(cur);
        renderHomeCard();
      });
    });

    const subTglBtn = card.querySelector('#btnThcSubToggle');
    if (subTglBtn) subTglBtn.addEventListener('click', () => { _subExpanded = !_subExpanded; renderHomeCard(); });
    const subOpenBtn = card.querySelector('#btnThcOpenSub');
    if (subOpenBtn) subOpenBtn.addEventListener('click', () => {
      if (global.innerWidth <= 900) openQuickSubstituteModal();
      else goTab('substitute');
    });
    card.querySelectorAll('.thc-my-toggle').forEach((tgBtn) => {
      tgBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const k = tgBtn.dataset.togglePin;
        if (!k) return;
        const set = getCollapsedPinsSet();
        if (set.has(k)) set.delete(k);
        else set.add(k);
        saveCollapsedPinsSet(set);
        renderHomeCard();
      });
    });
    const toggleAllBtn = card.querySelector('#btnThcToggleAllPins');
    if (toggleAllBtn) {
      toggleAllBtn.addEventListener('click', () => {
        const pins = getPinnedTeachers();
        const set = getCollapsedPinsSet();
        const allCol = pins.length > 0 && pins.every((k) => set.has(k));
        if (allCol) pins.forEach((k) => set.delete(k));
        else pins.forEach((k) => set.add(k));
        saveCollapsedPinsSet(set);
        renderHomeCard();
      });
    }
    card.querySelectorAll('.thc-my-unpin').forEach((uBtn) => {
      uBtn.addEventListener('click', () => {
        const keyToRemove = uBtn.dataset.unpinKey;
        const next = getPinnedTeachers().filter((k) => k !== keyToRemove);
        setPinnedTeachers(next);
        renderHomeCard();
      });
    });
    card.querySelectorAll('[data-thc-tab]').forEach((b) => {
      b.addEventListener('click', () => goTab(b.dataset.thcTab));
    });
    const examBtn = card.querySelector('[data-thc-action="exam"]');
    if (examBtn) {
      examBtn.addEventListener('click', () => {
        if (global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('schedule', { asPopup: true });
        }
      });
    }
    const bulletinBtn = card.querySelector('#btnThcDailyBulletin');
    if (bulletinBtn) {
      bulletinBtn.addEventListener('click', () => openDailyBulletinModal(0));
    }
    const quickSyncBtn = card.querySelector('#btnThcQuickSync');
    if (quickSyncBtn) {
      quickSyncBtn.addEventListener('click', async () => {
        if (quickSyncBtn.classList.contains('is-spinning')) return;
        quickSyncBtn.classList.add('is-spinning');
        const lbl = quickSyncBtn.querySelector('span');
        if (lbl) lbl.textContent = 'Đang tải...';
        try {
          const jobs = [];
          if (global.LeavePlanner && typeof global.LeavePlanner.refreshFromCloud === 'function') {
            jobs.push(Promise.resolve(global.LeavePlanner.refreshFromCloud({ silent: true })).catch(() => {}));
          }
          if (global.SubLogPortal && typeof global.SubLogPortal.refreshFromCloud === 'function') {
            jobs.push(Promise.resolve(global.SubLogPortal.refreshFromCloud({ silent: true })).catch(() => {}));
          }
          if (global.CloudSync && typeof global.CloudSync.loadCfg === 'function' && typeof global.CloudSync.pull === 'function') {
            const cCfg = global.CloudSync.loadCfg();
            if (cCfg && cCfg.apiUrl && cCfg.secret && !global.__FET_DESKTOP_BRIDGE__) {
              jobs.push(Promise.resolve(global.CloudSync.pull(true)).catch(() => {}));
            }
          }
          if (jobs.length) await Promise.allSettled(jobs);
        } catch (_) {}
        global.__thcLastSyncTs = Date.now();
        setTimeout(() => {
          quickSyncBtn.classList.remove('is-spinning');
          _lastRenderedHomeHtml = '';
          renderHomeCard();
          if (typeof global.showToast === 'function') global.showToast('Đã cập nhật dữ liệu mới nhất', 'success');
        }, 320);
      });
    }
    card.querySelectorAll('[data-thc-alert-tab]').forEach((ab) => {
      ab.addEventListener('click', () => {
        const targetTab = ab.dataset.thcAlertTab;
        if (targetTab === 'leave-today' && global.LeavePlanner && typeof global.LeavePlanner.openModal === 'function') {
          global.LeavePlanner.openModal('list', 'this');
          return;
        }
        if (targetTab === 'leave-pending' && global.LeavePlanner && typeof global.LeavePlanner.openModal === 'function') {
          global.LeavePlanner.openModal('list');
          return;
        }
        if (targetTab === 'sub-log-today' && global.SubLogPortal && typeof global.SubLogPortal.openModal === 'function') {
          global.SubLogPortal.openModal('list');
          return;
        }
        if (targetTab === 'substitute' && global.innerWidth <= 900) {
          openQuickSubstituteModal();
          return;
        }
        if (targetTab === 'proctoring' && global.innerWidth <= 900 && global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('schedule', { asPopup: true });
          return;
        }
        goTab(targetTab);
      });
    });

    // Thanh Điều hành nhanh trên giao diện máy tính (PC > 900px); ẩn trên điện thoại để không trùng thẻ Hôm nay của trường
    const pcBar = document.getElementById('pcDailyOpsBar');
    if (pcBar) {
      if (global.innerWidth <= 900) {
        pcBar.style.display = 'none';
        pcBar.innerHTML = '';
      } else {
        const dutyTxt = liveDuty && liveDuty.dutyNames && liveDuty.dutyNames.length
          ? ` • 🛡️ Trực ban: ${liveDuty.dutyNames.join(', ')}`
          : '';
        let pcFutureTkbBadge = '';
        if (todayFutureInfo.isFuture) {
          pcFutureTkbBadge = ` <span style="font-size:12px;font-weight:700;color:#92400e;background:#fef3c7;border:1px solid #fcd34d;padding:2px 9px;border-radius:999px;" title="Phiên TKB đang chọn áp dụng từ tuần sau">⏳ Đang mở TKB từ ${escapeHtml(todayFutureInfo.effVn)}</span>`;
        }
        let pcWebLeaveBadge = '';
        try {
          if (global.CloudSync && typeof global.CloudSync.getCachedLeaveEntries === 'function') {
            const nowD = new Date();
            const todayIsoPc = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}-${String(nowD.getDate()).padStart(2, '0')}`;
            const cachedWl = global.CloudSync.getCachedLeaveEntries();
            const todayWl = (Array.isArray(cachedWl && cachedWl.entries) ? cachedWl.entries : [])
              .filter((e) => e && e.status !== 'rejected' && String(e.date || '').trim() === todayIsoPc);
            if (todayWl.length > 0) {
              const names = todayWl.map((e) => e.teacherDisplay || e.teacherName).filter(Boolean).slice(0, 4).join(', ');
              pcWebLeaveBadge = ` <span style="font-size:12px;font-weight:700;color:#b91c1c;background:#fee2e2;border:1px solid #fca5a5;padding:2px 9px;border-radius:999px;" title="GV đã báo nghỉ qua Web hôm nay">🗓️ Báo nghỉ Web hôm nay (${todayWl.length}): ${escapeHtml(names)}${todayWl.length > 4 ? '...' : ''}</span>`;
            }
          }
        } catch (_) {}
        let pcCollapsed = false;
        try {
          const cm = JSON.parse(localStorage.getItem('fet_collapsed_cards_v1') || '{}') || {};
          pcCollapsed = Boolean(cm.pcDailyOpsBar);
        } catch (_) {}
        pcBar.style.cssText = 'display:flex;flex-direction:column;gap:8px;width:100%;max-width:100%;box-sizing:border-box;margin-bottom:10px;padding:10px 14px;border-radius:12px;background:linear-gradient(135deg,#f0f9ff 0%,#ffffff 60%,#f0fdf4 100%);border:1.5px solid #bae6fd;box-shadow:0 4px 14px rgba(15,23,42,0.06);';
        pcBar.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-size:14px;font-weight:700;color:#0f172a;">⚡ Điều hành nhanh hôm nay</span>
              <span style="font-size:12.5px;font-weight:700;color:#0369a1;background:#e0f2fe;padding:2px 9px;border-radius:999px;">${escapeHtml(slot.dayName)}, ${escapeHtml(slot.dateStr)} • ${escapeHtml(slotBadge)}</span>
              ${dutyTxt ? `<span style="font-size:12.5px;font-weight:700;color:#1e3a8a;">${escapeHtml(dutyTxt)}</span>` : ''}${pcFutureTkbBadge}${pcWebLeaveBadge}
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" id="btnPcDailyToday" class="btn btn-sm btn-primary" style="background:linear-gradient(135deg,#0f766e,#0284c7);border:none;font-weight:700;padding:5px 11px;font-size:12px;">📰 Bản tin Hôm nay</button>
              <button type="button" id="btnPcDailyTomorrow" class="btn btn-sm btn-soft" style="border-color:#0284c7;color:#0369a1;font-weight:700;padding:5px 11px;font-size:12px;">📅 Bản tin Ngày mai</button>
              <button type="button" id="btnPcDailyCollapse" class="card-collapse-toggle-btn">${pcCollapsed ? '▸ Mở rộng' : '▾ Thu gọn'}</button>
            </div>
          </div>
          ${pcCollapsed ? '' : (actionAlertsHtml || '<div style="font-size:12px;color:#15803d;font-weight:600;">✅ Không có cảnh báo tồn đọng (Trực ban, Dạy thay, Coi thi đều ổn định).</div>')}
        `;
        pcBar.querySelector('#btnPcDailyToday')?.addEventListener('click', () => openDailyBulletinModal(0));
        pcBar.querySelector('#btnPcDailyTomorrow')?.addEventListener('click', () => openDailyBulletinModal(1));
        pcBar.querySelector('#btnPcDailyCollapse')?.addEventListener('click', () => {
          try {
            const cm = JSON.parse(localStorage.getItem('fet_collapsed_cards_v1') || '{}') || {};
            if (cm.pcDailyOpsBar) delete cm.pcDailyOpsBar;
            else cm.pcDailyOpsBar = 1;
            localStorage.setItem('fet_collapsed_cards_v1', JSON.stringify(cm));
          } catch (_) {}
          renderHomeCard();
        });
        pcBar.querySelectorAll('[data-thc-alert-tab]').forEach((ab) => {
          ab.addEventListener('click', () => {
            const targetTab = ab.dataset.thcAlertTab;
            if (targetTab === 'leave-today' && global.LeavePlanner && typeof global.LeavePlanner.openModal === 'function') {
              global.LeavePlanner.openModal('list', 'this');
              return;
            }
            if (targetTab === 'leave-pending' && global.LeavePlanner && typeof global.LeavePlanner.openModal === 'function') {
              global.LeavePlanner.openModal('list');
              return;
            }
            if (targetTab === 'sub-log-today' && global.SubLogPortal && typeof global.SubLogPortal.openModal === 'function') {
              global.SubLogPortal.openModal('list');
              return;
            }
            goTab(targetTab);
          });
        });
      }
    }
    const topBulBtn = document.getElementById('btnTopDailyBulletin');
    if (topBulBtn && !topBulBtn.dataset.wired) {
      topBulBtn.dataset.wired = '1';
      topBulBtn.addEventListener('click', () => openDailyBulletinModal(0));
    }
  }

  // ==================== CẢNH BÁO "VIỆC CẦN XỬ LÝ NGAY" TRÊN TRANG CHỦ ====================
  let _homeTiendoHint = null;
  let _homeTiendoCheckedAt = 0;

  function checkHomeTiendoHintAsync(force) {
    if (!(global.location && global.location.protocol.startsWith('http'))) return;
    const now = Date.now();
    if (!force && (now - _homeTiendoCheckedAt) < 25000) return;
    _homeTiendoCheckedAt = now;
    fetch('/__scan-tiendo-json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !data.ok || !Array.isArray(data.files) || !data.files.length) {
          if (_homeTiendoHint) { _homeTiendoHint = null; renderHomeCard(); }
          return null;
        }
        const newest = data.files[0];
        return fetch('/__read-local-json', {
          method: 'POST',
          headers: { 'X-File-Path': encodeURIComponent(newest.path) }
        })
          .then((r2) => (r2.ok ? r2.json() : null))
          .then((parsed) => {
            const logs = Array.isArray(parsed && parsed.swapLog) ? parsed.swapLog : [];
            const weeks = Array.from(new Set(logs.map((x) => Number(x && x.weekNum)).filter(Number.isFinite))).sort((a, b) => b - a);
            if (!weeks.length) {
              if (_homeTiendoHint) { _homeTiendoHint = null; renderHomeCard(); }
              return;
            }
            const latestWeek = weeks[0];
            const weekLogs = logs.filter((x) => Number(x && x.weekNum) === latestWeek);
            const importedIds = new Set();
            try {
              const rawSt = localStorage.getItem('tkb_tool_schedules_v2');
              if (rawSt) {
                const st = JSON.parse(rawSt);
                const act = st && st.activeId && st.items ? st.items[st.activeId] : null;
                (act && Array.isArray(act.versions) ? act.versions : []).forEach((v) => {
                  (v && Array.isArray(v.plan) ? v.plan : []).forEach((p) => {
                    if (p && p.meta && p.meta.sourceId) importedIds.add(String(p.meta.sourceId));
                  });
                });
              }
            } catch (_) {}
            const newCount = weekLogs.filter((x, idx) => !importedIds.has(String((x && x.id) || `td_${latestWeek}_${idx}`))).length;
            const nextHint = newCount > 0 ? { name: newest.name, mtime: newest.mtime, week: latestWeek, newCount } : null;
            const changed = JSON.stringify(nextHint) !== JSON.stringify(_homeTiendoHint);
            _homeTiendoHint = nextHint;
            if (changed) renderHomeCard();
          });
      })
      .catch(() => {});
  }

  function buildHomeActionAlertsHtml() {
    const items = [];
    // 1. Kiểm tra buổi coi thi chưa xếp phòng (chỉ tính các buổi chưa kết thúc theo thời gian thực)
    try {
      const mode = localStorage.getItem('fet_proctoring_active_mode_v1') || 'tkb';
      const rawProc = localStorage.getItem(mode === 'independent' ? PROC_KEY_INDEP : PROC_KEY_TKB)
        || localStorage.getItem(PROC_KEY_TKB)
        || localStorage.getItem(PROC_KEY_INDEP);
      if (rawProc) {
        const pd = JSON.parse(rawProc);
        const nowCheck = new Date();
        const slots = (Array.isArray(pd && pd.slots) ? pd.slots : []).filter((sl) => sl && !isExamSlotFinished(sl, nowCheck));
        const asgs = (pd && pd.assignments) || {};
        const unallocated = slots.filter((sl) => {
          const ag = asgs[sl.id];
          if (!ag) return true;
          if (ag.rooms && Object.keys(ag.rooms).length > 0) return false;
          if (Array.isArray(ag.subExams) && ag.subExams.some((se) => se && se.rooms && Object.keys(se.rooms).length > 0)) return false;
          return true;
        });
        if (unallocated.length > 0) {
          items.push({
            tab: 'proctoring',
            tone: 'amber',
            text: `📝 Còn ${unallocated.length}/${slots.length} buổi thi chưa xếp phòng`
          });
        }
      }
    } catch (_) {}

    // 2. Kiểm tra GV trực ban tuần bị trùng tiết / báo nghỉ sau đồng bộ (bỏ qua khi đang xem trước TKB tuần sau để tránh so nhầm trực ban tuần cũ)
    try {
      const isViewingFutureTkb = getFutureTkbInfo(new Date()).isFuture;
      const rawDuty = isViewingFutureTkb ? '' : localStorage.getItem(WEEKLY_DUTY_KEY);
      const adjInfo = typeof global.getSubstituteAdjustedTeacherCells === 'function'
        ? global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true })
        : null;
      const appSt = global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.getState === 'function'
        ? global.__TKB_APP_BRIDGE__.getState()
        : null;
      if (rawDuty && appSt && Array.isArray(appSt.teachersList) && appSt.teachersList.length) {
        const dMap = JSON.parse(rawDuty) || {};
        let dutyConflicts = 0;
        Object.entries(dMap).forEach(([k, val]) => {
          const [cIdx, sIdx] = k.split('|').map(Number);
          const arr = Array.isArray(val) ? val : [val];
          arr.filter(Boolean).forEach((tName) => {
            if (adjInfo && adjInfo.absentAllSlots && adjInfo.absentAllSlots.has(`${tName}||${cIdx}||${sIdx}`)) {
              dutyConflicts++;
              return;
            }
            const tObj = appSt.teachersList.find((x) => x.name === tName);
            const cells = (adjInfo && adjInfo.teacherCellsMap && adjInfo.teacherCellsMap.has(tName))
              ? (adjInfo.teacherCellsMap.get(tName)[sIdx] || [])
              : ((tObj && tObj.timetable && tObj.timetable.cells && tObj.timetable.cells[sIdx]) || []);
            if (cells.some((rowArr) => Array.isArray(rowArr && rowArr[cIdx]) && rowArr[cIdx].length > 0)) {
              dutyConflicts++;
            }
          });
        });
        if (dutyConflicts > 0) {
          items.push({
            tab: 'audit',
            tone: 'red',
            text: `⚠️ ${dutyConflicts} lượt trực ban tuần trùng tiết dạy / nghỉ`
          });
        }
      }
    } catch (_) {}

    // 3. Kiểm tra GV báo nghỉ hôm nay chưa thấy phương án thay
    try {
      const { absences, plan } = loadActiveSubPlanAndAbsences();
      const todayKey = SUB_DAY_KEY_BY_DOW[new Date().getDay()] || '';
      if (todayKey && absences.length) {
        const todayAbs = absences.filter((a) => String(a && a.day || '').trim().toUpperCase() === todayKey);
        const uncovered = todayAbs.filter((a) => !plan.some((p) => {
          const m = p && p.meta ? p.meta : {};
          return String(m.day || '').toUpperCase() === todayKey && m.session === a.session && m.fromTeacher === a.teacher;
        }));
        if (uncovered.length > 0) {
          items.push({
            tab: 'substitute',
            tone: 'red',
            text: `🔄 ${uncovered.length} GV báo nghỉ hôm nay chưa có người thay`
          });
        }
      }
      // 3b. Kiểm tra thêm đơn báo nghỉ hôm nay gửi qua link đang Chờ xử lý (chưa có trong Dạy thay hôm nay)
      if (global.LeavePlanner && typeof global.LeavePlanner.getEntriesForDate === 'function') {
        const nowD = new Date();
        const todayIso = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}-${String(nowD.getDate()).padStart(2, '0')}`;
        const lvToday = global.LeavePlanner.getEntriesForDate(todayIso).filter((lv) => !lv.status || lv.status === 'pending');
        if (lvToday.length) {
          const subTodayTeachers = new Set(
            absences
              .filter((a) => String(a && a.day || '').trim().toUpperCase() === todayKey)
              .map((a) => stripVi(a.teacher))
          );
          const pendingTodayTeas = new Set();
          lvToday.forEach((lv) => {
            const nt = stripVi(lv.teacherName);
            const nd = stripVi(lv.teacherDisplay);
            if ((nt && subTodayTeachers.has(nt)) || (nd && subTodayTeachers.has(nd))) return;
            pendingTodayTeas.add(lv.teacherName || lv.teacherDisplay || lv.id);
          });
          if (pendingTodayTeas.size > 0) {
            items.push({
              tab: 'leave-today',
              tone: 'red',
              text: `📝 ${pendingTodayTeas.size} GV báo nghỉ hôm nay qua link chờ xử lý`
            });
          }
        }
      }
      // 3c. Kiểm tra tiết Sổ Dạy thay qua Web chưa duyệt / có tiết hôm nay
      if (global.SubLogPortal && typeof global.SubLogPortal.getSummary === 'function') {
        const sls = global.SubLogPortal.getSummary();
        if (sls && sls.pendingCount > 0) {
          items.push({
            tab: 'sub-log-today',
            tone: 'blue',
            text: `🔄 ${sls.pendingCount} tiết dạy thay qua link chưa duyệt${sls.todayCount > 0 ? ` (${sls.todayCount} hôm nay)` : ''}`
          });
        } else if (sls && sls.todayCount > 0) {
          items.push({
            tab: 'sub-log-today',
            tone: 'blue',
            text: `🔄 ${sls.todayCount} tiết dạy thay hôm nay (Sổ Dạy thay)`
          });
        }
      }
    } catch (_) {}

    // 3d. Đơn báo nghỉ chờ duyệt đã hiển thị trực tiếp (kèm tên GV) ngay trên ô Báo nghỉ GV bên dưới -> không lặp thanh cảnh báo đỏ phía trên.

    // 4. File Tiến độ GD có mục mới chưa nạp trong thư mục app
    if (_homeTiendoHint && _homeTiendoHint.newCount > 0) {
      items.push({
        tab: 'substitute',
        tone: 'blue',
        text: `Có ${_homeTiendoHint.newCount} mục mới từ Tiến độ GD (Tuần ${_homeTiendoHint.week})`
      });
    }

    if (!items.length) return '';
    // Ưu tiên việc đỏ (khẩn) lên đầu, giới hạn tối đa 2 dòng gọn trên màn hình chính
    const toneRank = { red: 0, amber: 1, blue: 2 };
    items.sort((a, b) => (toneRank[a.tone] ?? 9) - (toneRank[b.tone] ?? 9));
    const topItems = items.slice(0, 2);
    return `
      <div class="thc-action-alerts">
        ${topItems.map((it) => `<button type="button" class="thc-alert-row tone-${it.tone || 'blue'}" data-thc-alert-tab="${it.tab}"><span class="thc-alert-dot" aria-hidden="true"></span><span class="thc-alert-txt">${escapeHtml(it.text)}</span><span class="thc-alert-arr">›</span></button>`).join('')}
      </div>
    `;
  }

  // ==================== BẢN TIN ĐIỀU HÀNH THEO NGÀY (HÔM NAY / NGÀY MAI) ====================
  function collectDailyBulletinData(dayOffset) {
    const baseDate = new Date();
    const target = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + Number(dayOffset || 0));
    const dow = target.getDay();
    const dayLabel = DAY_NAMES[dow] || '';
    const dd = String(target.getDate()).padStart(2, '0');
    const mm = String(target.getMonth() + 1).padStart(2, '0');
    const yyyy = target.getFullYear();
    const dateStr = `${dd}/${mm}/${yyyy}`;
    const shortDate = `${dd}/${mm}`;
    const subDayKey = SUB_DAY_KEY_BY_DOW[dow] || '';
    const colIdx = dow >= 1 && dow <= 6 ? dow - 1 : -1;
    const dayNum = dow >= 1 && dow <= 6 ? String(dow + 1) : '';
    const dayLabelNorm = stripVi(dayLabel);
    const subKeyNorm = stripVi(subDayKey);

    const matchDayVal = (d) => {
      if (!subKeyNorm) return false;
      const s = stripVi(d);
      if (!s) return false;
      if (s === subKeyNorm || s === dayLabelNorm) return true;
      if (dayNum && (s === `thu ${dayNum}` || s === `t${dayNum}` || s === dayNum)) return true;
      return false;
    };
    const textMentionsDay = (txt) => {
      if (!subKeyNorm) return false;
      const s = stripVi(txt);
      if (!s) return false;
      if (dayLabelNorm && s.includes(dayLabelNorm)) return true;
      if (dayNum && s.includes(`thu ${dayNum}`)) return true;
      if (s.includes(shortDate)) return true;
      if (dayNum) {
        // Loại bỏ ký hiệu Tiết (T1..T5 đứng sau Sáng/Chiều) và tránh nhận nhầm khi văn bản đã ghi rõ thứ khác
        const hasExplicitOtherDay = /\bthu\s+(?:hai|ba|tu|nam|sau|bay|[2-7])\b/.test(s);
        if (!hasExplicitOtherDay) {
          const cleaned = s.replace(/\b(?:sang|chieu)\s*[-–,:]?\s*t[1-5]\b/g, '');
          if (new RegExp(`\\bt${dayNum}\\b`).test(cleaned)) return true;
        }
      }
      return false;
    };

    // 1. GV trực ban (Sáng / Chiều)
    const dutyMorning = [];
    const dutyAfternoon = [];
    try {
      const ctx = getActiveTimetableContext();
      const rawDuty = localStorage.getItem(WEEKLY_DUTY_KEY);
      if (rawDuty && colIdx >= 0) {
        const dMap = JSON.parse(rawDuty) || {};
        const fmt = (v) => (Array.isArray(v) ? v : (v ? [v] : [])).filter(Boolean).map((t) => ctx ? resolveTeacherEntry(ctx, t).displayName : t);
        dutyMorning.push(...fmt(dMap[`${colIdx}|0`]));
        dutyAfternoon.push(...fmt(dMap[`${colIdx}|1`]));
      }
    } catch (_) {}

    // 2. Dạy thay / Học bù / Đổi môn / Đổi giờ / Đổi buổi / Đổi tiết đồng loạt & GV báo nghỉ
    const { plan, absences } = loadActiveSubPlanAndAbsences();
    const dayChanges = [];
    const dayAbsences = [];
    if (subDayKey) {
      const absSeen = new Set();
      absences.forEach((a) => {
        if (a && matchDayVal(a.day)) {
          const line = `${a.teacher} (${a.session || 'Cả ngày'}${a.reason ? ' — ' + a.reason : ''})`;
          if (!absSeen.has(line)) {
            absSeen.add(line);
            dayAbsences.push(line);
          }
        }
      });
      // Đồng bộ thêm GV báo nghỉ qua link cho đúng ngày Bản tin (không trùng người đã có trong Dạy thay)
      if (global.LeavePlanner && typeof global.LeavePlanner.getEntriesForDate === 'function') {
        try {
          const targetIso = `${yyyy}-${mm}-${dd}`;
          const lvItems = global.LeavePlanner.getEntriesForDate(targetIso);
          lvItems.forEach((lv) => {
            const tName = lv.teacherDisplay || lv.teacherName;
            const normT = stripVi(lv.teacherName);
            const normD = stripVi(tName);
            const alreadyInSub = dayAbsences.some((s) => {
              const ns = stripVi(s);
              return (normT && ns.includes(normT)) || (normD && ns.includes(normD));
            });
            if (alreadyInSub) return;
            const scTxt = typeof global.LeavePlanner.describeScope === 'function' ? global.LeavePlanner.describeScope(lv) : 'Cả ngày';
            const line = `${tName} (${scTxt} — báo qua link${lv.reason ? ': ' + lv.reason : ''})`;
            if (!absSeen.has(line)) {
              absSeen.add(line);
              dayAbsences.push(line);
            }
          });
        } catch (_) {}
      } else if (global.CloudSync && typeof global.CloudSync.getCachedLeaveEntries === 'function') {
        try {
          const targetIso = `${yyyy}-${mm}-${dd}`;
          const cachedWl = global.CloudSync.getCachedLeaveEntries();
          const lvItems = (Array.isArray(cachedWl && cachedWl.entries) ? cachedWl.entries : [])
            .filter((lv) => lv && lv.status !== 'rejected' && String(lv.date || '').trim() === targetIso);
          lvItems.forEach((lv) => {
            const tName = lv.teacherDisplay || lv.teacherName;
            const normT = stripVi(lv.teacherName);
            const normD = stripVi(tName);
            const alreadyInSub = dayAbsences.some((s) => {
              const ns = stripVi(s);
              return (normT && ns.includes(normT)) || (normD && ns.includes(normD));
            });
            if (alreadyInSub) return;
            const sc = String(lv.scope || 'full');
            const mp = Array.isArray(lv.morningPeriods) ? lv.morningPeriods : [];
            const ap = Array.isArray(lv.afternoonPeriods) ? lv.afternoonPeriods : [];
            const scTxt = sc === 'full' ? 'Cả ngày'
              : (sc === 'morning' ? 'Buổi Sáng'
                : (sc === 'afternoon' ? 'Buổi Chiều'
                  : [mp.length ? `Sáng T${mp.join(',')}` : '', ap.length ? `Chiều T${ap.join(',')}` : ''].filter(Boolean).join(' • ') || 'Tiết lẻ'));
            const prioTxt = lv.priority === 'prefer' ? 'Ưu tiên nghỉ' : 'Báo nghỉ Web';
            const line = `${tName} (${scTxt} — ${prioTxt}${lv.reason ? ': ' + lv.reason : ''})`;
            if (!absSeen.has(line)) {
              absSeen.add(line);
              dayAbsences.push(line);
            }
          });
        } catch (_) {}
      }
      const cleanTxt = (t) => String(t || '').replace(/^\s*[•\-–]\s*/, '').trim();
      const inferSessOrder = (sess, txt) => {
        const s = stripVi(sess || '');
        if (s.includes('chieu')) return 1;
        if (s.includes('sang')) return 0;
        const ts = stripVi(txt || '');
        return ts.includes('chieu') && !ts.includes('sang') ? 1 : 0;
      };
      const inferPeriodOrder = (per, txt) => {
        const n = Number(per);
        if (!isNaN(n) && n > 0) return n;
        const m = String(txt || '').match(/\bT(?:iết)?\s*(\d)/i);
        return m ? Number(m[1]) : 9;
      };

      plan.forEach((p) => {
        if (!p) return;
        const m = p.meta || {};
        const a = p.action || {};
        const rawText = cleanTxt(p.text);
        let hit = false;
        let kind = 'Dạy thay';
        let text = rawText;
        let sessHint = a.session || m.session || '';
        let perHint = a.period || m.period || 0;

        if ((a.type === 'swapSession' || a.type === 'swapPeriod') && a.a && a.b) {
          if (matchDayVal(a.a.day) || matchDayVal(a.b.day)) {
            hit = true;
            kind = a.type === 'swapPeriod' ? 'Đổi tiết đồng loạt' : 'Đổi buổi';
            text = rawText || `${m.a || ''} ⇄ ${m.b || ''}`;
            const side = matchDayVal(a.a.day) ? a.a : a.b;
            sessHint = side.session || sessHint;
            perHint = side.period || perHint;
          }
        } else if (a.type === 'swap' && a.a && a.b) {
          if (matchDayVal(a.a.day) || matchDayVal(a.b.day)) {
            hit = true;
            kind = 'Đổi giờ';
            text = rawText || m.note || '';
            const side = matchDayVal(a.a.day) ? a.a : a.b;
            sessHint = side.session || sessHint;
            perHint = side.period || perHint;
          }
        } else if (m.day || a.day) {
          if (matchDayVal(m.day || a.day)) {
            hit = true;
            kind = (a.type === 'add' || m.kind === 'Học bù / Dạy bù' || m.kind === 'Dạy bù')
              ? 'Học bù'
              : (m.kind === 'Đổi môn' || a.isSubjectChange ? 'Đổi môn' : 'Dạy thay');
            text = rawText || `${m.session || a.session || ''} T${m.period || a.period || ''} Lớp ${m.className || a.className || ''}: ${m.toTeacher || a.toTeacher || ''}`.trim();
          }
        } else if (rawText && textMentionsDay(rawText)) {
          hit = true;
          const low = stripVi(rawText);
          if (low.includes('doi buoi')) kind = 'Đổi buổi';
          else if (low.includes('doi tiet dong loat')) kind = 'Đổi tiết đồng loạt';
          else if (low.includes('doi tiet') || low.includes('doi gio') || rawText.includes('⇄')) kind = 'Đổi giờ';
          else if (low.includes('hoc bu') || low.includes('day bu')) kind = 'Học bù';
          else if (low.includes('doi mon')) kind = 'Đổi môn';
          text = rawText;
        }

        if (hit && text) {
          dayChanges.push({
            kind,
            text,
            sessOrder: inferSessOrder(sessHint, text),
            periodOrder: inferPeriodOrder(perHint, text)
          });
        }
      });
      dayChanges.sort((x, y) => (x.sessOrder - y.sessOrder) || (x.periodOrder - y.periodOrder));
    }

    // 3. Lịch coi thi trong ngày (quét cả 2 kho TKB & Độc lập, sắp xếp đúng Sáng -> Chiều -> Giờ bắt đầu)
    const dayExamsRaw = [];
    const examSeen = new Set();
    [PROC_KEY_TKB, PROC_KEY_INDEP].forEach((storageKey) => {
      try {
        const rawProc = localStorage.getItem(storageKey);
        if (!rawProc) return;
        const pd = JSON.parse(rawProc);
        const slots = Array.isArray(pd && pd.slots) ? pd.slots : [];
        const asgs = (pd && pd.assignments) || {};
        slots.forEach((sl, idx) => {
          if (!sl) return;
          const d = parseExamDateYmd(sl.date);
          const sDate = String(sl.date || '').trim();
          const matched = (d && sameCalendarDay(d, target))
            || (!d && (sDate.includes(shortDate) || sDate.includes(dateStr)));
          if (!matched) return;
          const sig = `${sl.date || ''}|${sl.session || ''}|${sl.subject || sl.name || ''}`;
          if (examSeen.has(sig)) return;
          examSeen.add(sig);

          const ag = asgs[sl.id] || null;
          let roomCnt = Number(sl.roomCount) || 0;
          if (ag && ag.rooms && Object.keys(ag.rooms).length > 0) {
            roomCnt = Object.keys(ag.rooms).length;
          } else if (ag && Array.isArray(ag.subExams)) {
            ag.subExams.forEach((se) => {
              const c = se && se.rooms ? Object.keys(se.rooms).length : 0;
              if (c > roomCnt) roomCnt = c;
            });
          }
          let hallCnt = ag && Array.isArray(ag.hall) ? ag.hall.filter(Boolean).length : 0;
          if (!hallCnt && ag && Array.isArray(ag.subExams)) {
            ag.subExams.forEach((se) => {
              const hc = se && Array.isArray(se.hall) ? se.hall.filter(Boolean).length : 0;
              if (hc > hallCnt) hallCnt = hc;
            });
          }
          const ws = String(sl.workStart || sl.timeStart || '').trim();
          const we = String(sl.workEnd || sl.timeEnd || '').trim();
          const timeTxt = (ws && we) ? `${ws}–${we}` : (ws || we || String(sl.time || '').trim());
          const sessTime = [sl.session || '', timeTxt].filter(Boolean).join(' ');
          const statParts = [];
          if (roomCnt > 0) statParts.push(`${roomCnt} phòng`);
          if (hallCnt > 0) statParts.push(`${hallCnt} HL`);
          const statStr = statParts.length ? ` — ${statParts.join(', ')}` : ' — Chưa xếp phòng';
          const sNorm = stripVi(sl.session || '').toLowerCase();
          const sessRank = sNorm.includes('sang') ? 0 : (sNorm.includes('chieu') ? 1 : (sNorm.includes('toi') ? 2 : 3));
          const hmM = (ws || String(sl.time || (Array.isArray(sl.subExams) && sl.subExams[0] ? (sl.subExams[0].startTime || sl.subExams[0].time || '') : '') || '')).match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
          const startMins = hmM ? (parseInt(hmM[1], 10) * 60 + parseInt(hmM[2], 10)) : 9999;
          dayExamsRaw.push({
            sessRank,
            startMins,
            sessTime,
            subj: sl.subject || sl.name || 'Kiểm tra',
            statStr
          });
        });
      } catch (_) {}
    });
    dayExamsRaw.sort((a, b) => (a.sessRank - b.sessRank) || (a.startMins - b.startMins));
    const dayExams = dayExamsRaw.map((ex, i) => `Buổi ${i + 1}${ex.sessTime ? ` (${ex.sessTime})` : ''}: ${ex.subj}${ex.statStr}`);

    // 3b. Thành viên Hội đồng Điểm thi (khi ngày đó có buổi thi)
    const dayCouncil = [];
    if (dayExams.length) {
      const cSeen = new Set();
      [PROC_KEY_TKB, PROC_KEY_INDEP].forEach((pk) => {
        try {
          const raw = localStorage.getItem(pk);
          if (!raw) return;
          const pd = JSON.parse(raw);
          const slots = Array.isArray(pd && pd.slots) ? pd.slots : [];
          const hasDaySlot = slots.some((sl) => {
            if (!sl) return false;
            const d = parseExamDateYmd(sl.date);
            const sDate = String(sl.date || '').trim();
            return (d && sameCalendarDay(d, target)) || (!d && (sDate.includes(shortDate) || sDate.includes(dateStr)));
          });
          if (!hasDaySlot) return;
          const cfg = (pd && pd.settings && typeof pd.settings === 'object') ? pd.settings : {};
          const defs = [
            { raw: cfg.boardLeader, title: cfg.roleTitle1 || 'Chủ tịch HĐ' },
            { raw: cfg.boardViceLeader, title: cfg.roleTitle2 || 'Phó Chủ tịch HĐ' },
            { raw: cfg.boardSecretary, title: cfg.roleTitle3 || 'Thư ký HĐ' },
            { raw: cfg.boardInspector, title: cfg.roleTitle4 || 'Thanh tra / Giám sát' },
            { raw: cfg.boardSupport, title: cfg.roleTitle5 || 'Phục vụ / Y tế' }
          ];
          defs.forEach((df) => {
            const val = String(df.raw || '').replace(/\s+/g, ' ').trim();
            if (!val) return;
            const shortT = String(df.title || '').replace(/\s*\([^)]*\)/g, '').trim();
            const line = `${shortT}: ${val}`;
            if (!cSeen.has(line)) {
              cSeen.add(line);
              dayCouncil.push(line);
            }
          });
        } catch (_) {}
      });
    }

    // 4. Lịch / Kế hoạch Dự giờ khớp thứ trong ngày
    const dayObs = [];
    try {
      const rawObs = localStorage.getItem('fet_observation_log_v1');
      if (rawObs && dayLabelNorm) {
        const logs = JSON.parse(rawObs) || [];
        if (Array.isArray(logs)) {
          logs.forEach((lg) => {
            if (!lg) return;
            if (matchDayVal(lg.dayLabel)) {
              const obsList = Array.isArray(lg.observers) && lg.observers.length ? ` • Dự: ${lg.observers.join(', ')}` : '';
              dayObs.push(`${lg.sessLabel || ''} T${lg.periodLabel || ''} — ${lg.slotClasses || ''} (${lg.slotSubj || ''}): GV ${lg.targetName || ''}${obsList}`.trim());
            }
          });
        }
      }
    } catch (_) {}

    // 5. Ghi chú & Nhắc việc Giáo vụ chưa hoàn thành (ưu tiên việc nhắc đúng ngày/thứ)
    const dayNotes = [];
    try {
      const rawNotes = localStorage.getItem(QUICK_NOTES_KEY);
      if (rawNotes) {
        const arr = JSON.parse(rawNotes) || [];
        if (Array.isArray(arr)) {
          const pending = arr.filter((n) => n && !n.done && String(n.text || '').trim());
          const matchedNotes = pending.filter((n) => textMentionsDay(n.text));
          const otherNotes = pending.filter((n) => !textMentionsDay(n.text));
          const ordered = [...matchedNotes, ...otherNotes].slice(0, 8);
          ordered.forEach((n) => dayNotes.push(String(n.text).trim()));
        }
      }
    } catch (_) {}

    return { dayOffset, dayLabel, dateStr, dutyMorning, dutyAfternoon, dayAbsences, dayChanges, dayExams, dayCouncil, dayObs, dayNotes };
  }

  function wrapBulletinLines(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    words.forEach((w) => {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  function createDailyBulletinCanvas(data) {
    const W = 900, padX = 28;
    const sections = [];
    sections.push({
      title: '🛡️ TRỰC BAN TRONG NGÀY',
      color: '#1e3a8a',
      lines: [
        `Buổi Sáng: ${data.dutyMorning.length ? data.dutyMorning.join(', ') : '(Chưa xếp)'}`,
        `Buổi Chiều: ${data.dutyAfternoon.length ? data.dutyAfternoon.join(', ') : '(Chưa xếp)'}`
      ]
    });
    if (data.dayExams.length) {
      const examLines = data.dayExams.slice();
      if (data.dayCouncil && data.dayCouncil.length) {
        examLines.push(`🏛️ Hội đồng Điểm thi: ${data.dayCouncil.join(' • ')}`);
      }
      sections.push({ title: `📝 LỊCH COI THI & HỘI ĐỒNG (${data.dayExams.length} buổi)`, color: '#b45309', lines: examLines });
    }
    if (data.dayAbsences.length) {
      sections.push({ title: `🗓️ GIÁO VIÊN BÁO NGHỈ (${data.dayAbsences.length})`, color: '#b91c1c', lines: data.dayAbsences });
    }
    if (data.dayChanges.length) {
      sections.push({
        title: `🔄 DẠY THAY • HỌC BÙ • ĐỔI GIỜ (${data.dayChanges.length} mục)`,
        color: '#0f766e',
        dense: data.dayChanges.length > 14,
        lines: data.dayChanges.map((c, idx) => {
          const body = /^\[/.test(c.text) ? c.text : `[${c.kind}] ${c.text}`;
          return `${idx + 1}. ${body}`;
        })
      });
    } else {
      sections.push({
        title: '🔄 DẠY THAY • HỌC BÙ • ĐỔI GIỜ',
        color: '#0f766e',
        lines: ['Không có biến động TKB trong ngày — thực hiện theo TKB chính khóa.']
      });
    }
    if (data.dayObs && data.dayObs.length) {
      sections.push({ title: `🎯 LỊCH DỰ GIỜ (${data.dayObs.length} tiết)`, color: '#7c3aed', lines: data.dayObs });
    }
    if (data.dayNotes && data.dayNotes.length) {
      sections.push({ title: `📌 NHẮC VIỆC / GHI CHÚ GIÁO VỤ (${data.dayNotes.length})`, color: '#0369a1', lines: data.dayNotes });
    }

    const mCtx = document.createElement('canvas').getContext('2d');
    const prep = sections.map((sec) => {
      const fontSz = sec.dense ? 14.5 : 16;
      const lineStep = sec.dense ? 22 : 25;
      mCtx.font = `600 ${fontSz}px 'Segoe UI', Arial, sans-serif`;
      const wrapped = [];
      sec.lines.forEach((ln) => {
        const prefix = /^\d+\.\s/.test(ln) ? '' : '• ';
        wrapBulletinLines(mCtx, prefix + ln, W - padX * 2 - 44).forEach((w) => wrapped.push(w));
      });
      return { ...sec, fontSz, lineStep, wrapped, h: 44 + wrapped.length * lineStep + 14 };
    });

    const headerH = 116, footerH = 46;
    const bodyH = prep.reduce((a, b) => a + b.h + 12, 0);
    const H = headerH + 22 + bodyH + footerH + 20;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, 14, W - 28, H - 28);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, W - 28, H - 28);

    const grad = ctx.createLinearGradient(14, 14, W - 14, headerH);
    grad.addColorStop(0, '#0f766e');
    grad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = grad;
    ctx.fillRect(14, 14, W - 28, headerH);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = "700 14.5px 'Segoe UI', Arial, sans-serif";
    ctx.fillText('SỞ GD&ĐT PHÚ THỌ  •  TRƯỜNG THPT SÁNG SƠN', W / 2, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = "700 25px 'Segoe UI', Arial, sans-serif";
    const titleTag = data.dayOffset === 0 ? 'HÔM NAY' : (data.dayOffset === 1 ? 'NGÀY MAI' : '');
    ctx.fillText(`BẢN TIN ĐIỀU HÀNH ${titleTag ? titleTag + ' — ' : ''}${data.dayLabel.toUpperCase()}`, W / 2, 78);
    ctx.fillStyle = '#fde68a';
    ctx.font = "700 16px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(`Ngày ${data.dateStr}  •  Kính đề nghị Thầy/Cô và các lớp lưu ý thực hiện`, W / 2, 108);

    let y = headerH + 28;
    prep.forEach((sec) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(padX, y, W - padX * 2, sec.h);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(padX, y, W - padX * 2, sec.h);
      ctx.fillStyle = sec.color;
      ctx.fillRect(padX, y, 7, sec.h);

      ctx.textAlign = 'left';
      ctx.fillStyle = sec.color;
      ctx.font = "700 17px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(sec.title, padX + 20, y + 29);

      ctx.fillStyle = '#0f172a';
      ctx.font = `600 ${sec.fontSz}px 'Segoe UI', Arial, sans-serif`;
      let ly = y + 54;
      sec.wrapped.forEach((ln) => { ctx.fillText(ln, padX + 22, ly); ly += sec.lineStep; });
      y += sec.h + 12;
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#475569';
    ctx.font = "italic 600 13.5px 'Segoe UI', Arial, sans-serif";
    ctx.fillText('Xuất tự động từ Phần mềm Quản lý TKB AllInOne', W / 2, H - 24);
    return canvas;
  }

  function exportDailyBulletinWord(data) {
    const changesHtml = data.dayChanges.length
      ? data.dayChanges.map((c, i) => `<tr><td style="text-align:center;">${i + 1}</td><td style="text-align:center;"><strong>${escapeHtml(c.kind)}</strong></td><td>${escapeHtml(c.text)}</td></tr>`).join('')
      : '<tr><td colspan="3" style="text-align:center;font-style:italic;">Không có biến động TKB trong ngày — thực hiện theo TKB chính khóa.</td></tr>';
    let secNo = 3;
    const examsHtml = data.dayExams.length
      ? `<p><strong>${secNo++}. Lịch coi thi &amp; Hội đồng trong ngày:</strong><br>${data.dayExams.map((x) => `• ${escapeHtml(x)}`).join('<br>')}${data.dayCouncil && data.dayCouncil.length ? `<br>• <strong>Hội đồng Điểm thi:</strong> ${escapeHtml(data.dayCouncil.join('; '))}` : ''}</p>`
      : '';
    const obsHtml = data.dayObs && data.dayObs.length
      ? `<p><strong>${secNo++}. Lịch dự giờ trong ngày:</strong><br>${data.dayObs.map((x) => `• ${escapeHtml(x)}`).join('<br>')}</p>`
      : '';
    const notesHtml = data.dayNotes && data.dayNotes.length
      ? `<p><strong>${secNo++}. Ghi chú &amp; Nhắc việc giáo vụ:</strong><br>${data.dayNotes.map((x) => `• ${escapeHtml(x)}`).join('<br>')}</p>`
      : '';
    const absHtml = data.dayAbsences.length
      ? `<p><strong>GV báo nghỉ:</strong> ${escapeHtml(data.dayAbsences.join('; '))}</p>`
      : '';
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      body{font-family:"Times New Roman",serif;font-size:13.5pt;line-height:1.35;margin:1.4cm 1.6cm;}
      table{border-collapse:collapse;width:100%;}
      .hdr td{border:none;text-align:center;vertical-align:top;}
      .tbl th,.tbl td{border:1px solid #000;padding:6px 8px;}
      .tbl th{background:#f1f5f9;}
    </style></head><body>
      <table class="hdr"><tr>
        <td style="width:45%;">SỞ GD&amp;ĐT PHÚ THỌ<br><strong>TRƯỜNG THPT SÁNG SƠN</strong><br>───────</td>
        <td style="width:55%;"><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br><strong>Độc lập - Tự do - Hạnh phúc</strong><br>─────────────</td>
      </tr></table>
      <h2 style="text-align:center;margin:14px 0 4px;font-size:16pt;">BẢN TIN ĐIỀU HÀNH NGÀY ${escapeHtml(data.dayLabel.toUpperCase())} (${escapeHtml(data.dateStr)})</h2>
      <p><strong>1. Trực ban trong ngày:</strong> Buổi Sáng: <strong>${escapeHtml(data.dutyMorning.join(', ') || 'Chưa xếp')}</strong> • Buổi Chiều: <strong>${escapeHtml(data.dutyAfternoon.join(', ') || 'Chưa xếp')}</strong></p>
      ${absHtml}
      <p style="margin-bottom:6px;"><strong>2. Chi tiết Dạy thay / Học bù / Đổi môn / Đổi giờ:</strong></p>
      <table class="tbl"><thead><tr><th style="width:42px;">TT</th><th style="width:110px;">Hình thức</th><th>Nội dung thực hiện</th></tr></thead><tbody>${changesHtml}</tbody></table>
      ${examsHtml}
      ${obsHtml}
      ${notesHtml}
    </body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const fname = `Ban tin dieu hanh ${data.dateStr.replace(/\//g, '-')}.doc`;
    if (global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
      global.ZipExporter.triggerBlobDownload(blob, fname);
    }
  }

  function openDailyBulletinModal(initialOffset = 0) {
    const old = document.getElementById('dailyBulletinBackdrop');
    if (old) old.remove();
    let curOffset = Number(initialOffset) || 0;
    let curData = null;
    let curDataUrl = '';
    let curPngFile = null;
    let curPngFname = '';

    const backdrop = document.createElement('div');
    backdrop.id = 'dailyBulletinBackdrop';
    backdrop.className = 'mp-bulletin-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10040;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:14px;';
    backdrop.innerHTML = `
      <div class="mp-bul-card" style="background:#f5f7fa;border-radius:24px;width:min(860px,96vw);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(15,35,70,0.30);border:1px solid rgba(255,255,255,0.94);">
        <div class="mp-bul-head" style="padding:13px 16px;background:linear-gradient(90deg,#2563eb 0%,#3b82f6 55%,#569ef8 100%);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <strong style="font-size:15px;">Bản tin Điều hành Ngày</strong>
          <div class="mp-bul-day-btns" style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="btn btn-sm" id="btnBulToday" style="padding:4px 12px;font-size:12px;font-weight:700;border-radius:999px;">Hôm nay</button>
            <button type="button" class="btn btn-sm" id="btnBulTomorrow" style="padding:4px 12px;font-size:12px;font-weight:700;border-radius:999px;">Ngày mai</button>
            <button type="button" id="btnBulClose" style="width:32px;height:32px;background:rgba(255,255,255,0.22);border:1px solid rgba(255,255,255,0.42);color:#fff;border-radius:11px;font-size:16px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;">×</button>
          </div>
        </div>
        <div style="padding:12px 14px;overflow-y:auto;flex:1;background:#f5f7fa;display:flex;flex-direction:column;gap:10px;">
          <div id="bulBentoSummary" class="thc-bul-bento"></div>
          <div style="text-align:center;">
            <img id="imgBulPreview" alt="Bản tin ngày" style="max-width:100%;border-radius:16px;box-shadow:0 8px 24px rgba(15,35,70,0.12);border:1px solid rgba(15,35,70,0.08);background:#fff;-webkit-touch-callout:default;" />
          </div>
        </div>
        <div class="mp-bul-footer" style="padding:10px 14px;border-top:1px solid rgba(15,35,70,0.08);display:flex;justify-content:flex-end;gap:7px;flex-wrap:wrap;background:#fff;">
          <button type="button" id="btnBulCopyTxt" class="btn btn-sm btn-soft" style="border-radius:999px;border-color:rgba(37,99,235,0.25);color:#1d4ed8;background:#eff6ff;font-weight:700;">Chép chữ Zalo</button>
          <button type="button" id="btnBulCopyImg" class="btn btn-sm btn-primary" style="border-radius:999px;background:linear-gradient(90deg,#059669,#10b981);border:none;font-weight:700;">${global.innerWidth <= 900 ? 'Chia sẻ ảnh Zalo' : 'Copy ảnh gửi Zalo'}</button>
          <button type="button" id="btnBulDlPng" class="btn btn-sm btn-soft" style="border-radius:999px;border-color:rgba(2,132,199,0.28);color:#0369a1;font-weight:700;">Lưu PNG</button>
          <button type="button" id="btnBulWord" class="btn btn-sm btn-primary" style="border-radius:999px;font-weight:700;">Word A4</button>
          <button type="button" id="btnBulDone" class="btn btn-sm btn-soft" style="border-radius:999px;">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const buildBulletinPlainText = (d) => {
      if (!d) return '';
      const lines = [`🏫 BẢN TIN ĐIỀU HÀNH ${d.dayOffset === 0 ? 'HÔM NAY' : 'NGÀY MAI'} — ${d.dayLabel.toUpperCase()} (${d.dateStr})`];
      if (d.dutyNames && d.dutyNames.length) lines.push(`• Trực ban: ${d.dutyNames.join(', ')}`);
      if (d.dayAbsences && d.dayAbsences.length) lines.push(`• Báo nghỉ (${d.dayAbsences.length}): ${d.dayAbsences.join('; ')}`);
      if (d.dayChanges && d.dayChanges.length) {
        lines.push(`• Dạy thay / Đổi giờ (${d.dayChanges.length}):`);
        d.dayChanges.forEach((c, idx) => lines.push(`  ${idx + 1}. ${c.text || c}`));
      } else {
        lines.push('• Dạy thay: Thực hiện theo TKB chính khóa.');
      }
      if (d.dayExams && d.dayExams.length) lines.push(`• Lịch thi (${d.dayExams.length}): ${d.dayExams.join('; ')}`);
      if (d.dayObs && d.dayObs.length) lines.push(`• Dự giờ (${d.dayObs.length}): ${d.dayObs.join('; ')}`);
      return lines.join('\n');
    };

    const render = () => {
      curData = collectDailyBulletinData(curOffset);
      const bentoEl = backdrop.querySelector('#bulBentoSummary');
      if (bentoEl && curData) {
        const cards = [
          { lbl: 'Trực ban', val: (curData.dutyNames && curData.dutyNames.length) ? curData.dutyNames.join(', ') : 'Chưa phân công', tone: 'blue' },
          { lbl: 'Báo nghỉ', val: curData.dayAbsences.length ? `${curData.dayAbsences.length} GV` : '0 GV', tone: curData.dayAbsences.length ? 'red' : 'muted' },
          { lbl: 'Dạy thay', val: curData.dayChanges.length ? `${curData.dayChanges.length} tiết` : '0 tiết', tone: curData.dayChanges.length ? 'teal' : 'muted' },
          { lbl: 'Lịch thi', val: curData.dayExams.length ? `${curData.dayExams.length} buổi` : '0 buổi', tone: curData.dayExams.length ? 'purple' : 'muted' }
        ];
        bentoEl.innerHTML = cards.map((c) => `<div class="thc-bul-chip is-${c.tone}"><span class="thc-bul-chip-lbl">${escapeHtml(c.lbl)}</span><strong class="thc-bul-chip-val">${escapeHtml(c.val)}</strong></div>`).join('');
      }
      const canvas = createDailyBulletinCanvas(curData);
      curDataUrl = canvas.toDataURL('image/png');
      curPngFname = `Ban tin dieu hanh ${curData.dateStr.replace(/\//g, '-')}.png`;
      try {
        curPngFile = (global.__TKB_MOBILE_SAVE__ && global.__TKB_MOBILE_SAVE__.dataUrlToFileSync)
          ? global.__TKB_MOBILE_SAVE__.dataUrlToFileSync(curDataUrl, curPngFname, 'image/png')
          : null;
      } catch (_) { curPngFile = null; }
      const img = backdrop.querySelector('#imgBulPreview');
      if (img) img.src = curDataUrl;
      const b0 = backdrop.querySelector('#btnBulToday');
      const b1 = backdrop.querySelector('#btnBulTomorrow');
      if (b0) b0.style.cssText = `padding:4px 12px;font-size:12px;font-weight:700;border-radius:999px;border:1px solid rgba(255,255,255,0.65);cursor:pointer;${curOffset === 0 ? 'background:#fff;color:#1d4ed8;' : 'background:rgba(255,255,255,0.18);color:#fff;'}`;
      if (b1) b1.style.cssText = `padding:4px 12px;font-size:12px;font-weight:700;border-radius:999px;border:1px solid rgba(255,255,255,0.65);cursor:pointer;${curOffset === 1 ? 'background:#fff;color:#1d4ed8;' : 'background:rgba(255,255,255,0.18);color:#fff;'}`;
    };
    render();

    const close = () => backdrop.remove();
    backdrop.querySelector('#btnBulClose')?.addEventListener('click', close);
    backdrop.querySelector('#btnBulDone')?.addEventListener('click', close);
    backdrop.querySelector('#btnBulToday')?.addEventListener('click', () => { curOffset = 0; render(); });
    backdrop.querySelector('#btnBulTomorrow')?.addEventListener('click', () => { curOffset = 1; render(); });
    backdrop.querySelector('#btnBulCopyTxt')?.addEventListener('click', () => {
      const txt = buildBulletinPlainText(curData);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => {
          if (global.showAppToast) global.showAppToast('✓ Đã chép Bản tin dạng chữ — dán ngay vào Zalo!');
          else if (typeof global.showToast === 'function') global.showToast('Đã chép Bản tin dạng chữ!', 'success');
        }).catch(() => {});
      }
    });
    backdrop.querySelector('#btnBulCopyImg')?.addEventListener('click', async () => {
      const ms = global.__TKB_MOBILE_SAVE__;
      const isMob = (ms && ms.isMobileBrowser && ms.isMobileBrowser()) || global.innerWidth <= 900;
      if (isMob && curPngFile && ms) {
        // Gọi đồng bộ ngay lập tức (0 await trước navigator.share để giữ user-gesture iOS)
        const st = await ms.shareFileSync(curPngFile, `Bản tin điều hành ${curData.dateStr}`);
        if (st === 'shared' || st === 'aborted') return;
        if (ms.isIOS && ms.isIOS()) {
          ms.showIosLongPressImageSheet(curDataUrl, curPngFname, `Bản tin điều hành ${curData.dateStr}`, curPngFile);
          return;
        }
        ms.triggerNativeAnchorDownload(curPngFile, curPngFname);
        return;
      }
      const blob = curPngFile || await (await fetch(curDataUrl)).blob();
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        if (global.showAppToast) global.showAppToast('✓ Đã copy ảnh bản tin ngày — dán (Ctrl+V) vào Zalo để gửi!');
        return;
      } catch (_) {}
      triggerSafeBlobDownload(blob, curPngFname, { dataUrl: curDataUrl, title: `Bản tin điều hành ${curData.dateStr}` });
    });
    backdrop.querySelector('#btnBulDlPng')?.addEventListener('click', async () => {
      const ms = global.__TKB_MOBILE_SAVE__;
      if (ms && ms.isIOS && ms.isIOS()) {
        ms.showIosLongPressImageSheet(curDataUrl, curPngFname, `Bản tin điều hành ${curData.dateStr}`, curPngFile);
        return;
      }
      const blob = curPngFile || await (await fetch(curDataUrl)).blob();
      triggerSafeBlobDownload(blob, curPngFname, { dataUrl: curDataUrl, title: `Bản tin điều hành ${curData.dateStr}` });
    });
    backdrop.querySelector('#btnBulWord')?.addEventListener('click', () => exportDailyBulletinWord(curData));
  }

  // ==================== TIỆN ÍCH CÁ NHÂN: NHẮC LỚP, LỊCH IPHONE (.ICS), HÌNH NỀN KHÓA ====================
  function safeFileSlugNoUnderscore(raw) {
    const clean = stripVi(raw || 'TKB')
      .replace(/[^a-z0-9]+/gi, ' ')
      .trim()
      .replace(/\s+/g, ' ');
    return clean || 'TKB';
  }

  function triggerSafeBlobDownload(blob, filename, opts) {
    const safeName = String(filename || 'file.dat').replace(/_/g, '-');
    const ms = global.__TKB_MOBILE_SAVE__;
    if (ms && typeof ms.saveOrShareBlob === 'function' && ms.isMobileBrowser && ms.isMobileBrowser()) {
      return ms.saveOrShareBlob(blob, safeName, opts || {});
    }
    if (global.__FET_DESKTOP_BRIDGE__ && global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
      return global.ZipExporter.triggerBlobDownload(blob, safeName);
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1800);
  }

  function getPinnedTaughtClasses(ctx, pinnedList) {
    if (!ctx) return [];
    const list = Array.isArray(pinnedList) ? pinnedList : getPinnedTeachers();
    const seen = new Set();
    const ordered = [];
    list.forEach((pinKey) => {
      const p = parsePinKey(pinKey);
      const localMap = new Map();
      if (p.kind === 'class') {
        const info = resolveClassEntry(ctx, p.code);
        const k = normalizeClassNoteKey(info.displayName || info.code);
        if (k && !seen.has(k)) localMap.set(k, info.displayName || info.code);
      } else {
        for (let d = 1; d <= 6; d++) {
          const sch = buildTeacherDaySchedule(ctx, p.code, d, null, 'future');
          [...(sch.sang || []), ...(sch.chieu || [])].forEach((it) => {
            const cStr = String(it.primaryClass || it.clsText || '').trim();
            cStr.split('/').forEach((part) => {
              const c = part.trim();
              const k = normalizeClassNoteKey(c);
              if (k && !seen.has(k) && !localMap.has(k)) localMap.set(k, c);
            });
          });
        }
      }
      Array.from(localMap.entries())
        .sort((a, b) => a[1].localeCompare(b[1], 'vi', { numeric: true }))
        .forEach(([k, val]) => {
          seen.add(k);
          ordered.push(val);
        });
    });
    return ordered;
  }

  function getTeacherOptionsForPersonalModal(ctx) {
    const pinned = getPinnedTeachers()
      .filter((k) => !String(k).startsWith(CLASS_PIN_PREFIX))
      .map((k) => resolveTeacherEntry(ctx, k));
    const seen = new Set();
    const out = [];
    pinned.forEach((t) => {
      if (t && t.code && !seen.has(t.code)) {
        seen.add(t.code);
        out.push({ code: t.code, label: `⭐ ${t.displayName}`, displayName: t.displayName });
      }
    });
    ((ctx && ctx.teachersList) || []).forEach((t) => {
      if (t && t.name && !seen.has(t.name)) {
        seen.add(t.name);
        const disp = t.displayName || (ctx.resolver && ctx.resolver.teacher(t.name)) || t.name;
        out.push({ code: t.name, label: disp, displayName: disp });
      }
    });
    return out;
  }

  // ---- 0) GỬI NHANH LỊCH CÁ NHÂN DẠNG TIN NHẮN ZALO (1 CHẠM) ----
  function formatSessionPeriodsForShare(arr, isCls) {
    if (!arr || !arr.length) return '';
    const sorted = arr.slice().sort((a, b) => a.pNum - b.pNum);
    const groups = [];
    sorted.forEach((it) => {
      const label = isCls
        ? `${it.clsText}${it.subjText && it.subjText !== '—' ? ` (${it.subjText})` : ''}`
        : `${it.clsText}${it.subjText ? ` (${formatCompactSubj(it.subjText)})` : ''}`;
      const prev = groups[groups.length - 1];
      if (prev && it.pNum === prev.endP + 1 && prev.label === label) {
        prev.endP = it.pNum;
      } else {
        groups.push({ startP: it.pNum, endP: it.pNum, label });
      }
    });
    return groups.map((g) => `${g.startP === g.endP ? `T${g.startP}` : `T${g.startP}–T${g.endP}`} ${g.label}`).join(', ');
  }

  function buildPersonalScheduleShareText(ctx, pinKey, viewMode) {
    if (!ctx) return '';
    const parsed = parsePinKey(pinKey);
    const isCls = parsed.kind === 'class';
    const info = isCls ? resolveClassEntry(ctx, parsed.code) : resolveTeacherEntry(ctx, parsed.code);
    const entityTitle = isCls ? `Lớp ${info.displayName}` : info.displayName;
    const now = new Date();
    const classNotes = loadClassLessonNotes();

    if (viewMode === 'week') {
      let total = 0;
      const lines = [];
      for (let d = 1; d <= 6; d++) {
        const sch = isCls
          ? buildClassDaySchedule(ctx, parsed.code, d, null, 'future')
          : buildTeacherDaySchedule(ctx, parsed.code, d, null, 'future');
        total += sch.total;
        if (!sch.total) continue;
        const parts = [];
        if (sch.sang.length) parts.push(`Sáng: ${formatSessionPeriodsForShare(sch.sang, isCls)}`);
        if (sch.chieu.length) parts.push(`Chiều: ${formatSessionPeriodsForShare(sch.chieu, isCls)}`);
        lines.push(`• T${d + 1}: ${parts.join(' | ')}`);
      }
      if (!lines.length) return `📅 Lịch tuần — ${entityTitle}: Không có tiết.`;
      return [`📅 Lịch ${isCls ? 'học' : 'dạy'} cả tuần — ${entityTitle} (${total} tiết)`, ...lines].join('\n');
    }

    const offset = viewMode === 'tomorrow' ? 1 : 0;
    const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const dow = targetDate.getDay();
    const dm = `${String(targetDate.getDate()).padStart(2, '0')}/${String(targetDate.getMonth() + 1).padStart(2, '0')}`;
    const dayTag = `${DAY_NAMES[dow]} (${dm})`;
    if (dow === 0) return `📅 ${dayTag} — ${entityTitle}: Chủ Nhật, không có tiết.`;

    const sch = isCls
      ? buildClassDaySchedule(ctx, parsed.code, dow, null, 'future')
      : buildTeacherDaySchedule(ctx, parsed.code, dow, null, 'future');
    const alerts = isCls
      ? getClassDayAlerts({ code: sch.code, displayName: sch.displayName }, dow)
      : getTeacherDayAlerts({ code: sch.code, displayName: sch.displayName }, targetDate, dow);

    const lines = [`📅 Lịch ${isCls ? 'học' : 'dạy'} ${dayTag} — ${entityTitle}${sch.total ? ` (${sch.total} tiết)` : ''}`];
    if (sch.total === 0) {
      lines.push('• Trống tiết.');
    } else {
      if (sch.sang.length) lines.push(`☀️ Sáng: ${formatSessionPeriodsForShare(sch.sang, isCls)}`);
      if (sch.chieu.length) lines.push(`🌤️ Chiều: ${formatSessionPeriodsForShare(sch.chieu, isCls)}`);
    }
    if (alerts.length) {
      lines.push(...alerts.map((a) => `• ${a.text}`));
    }
    const seenNote = new Set();
    [...(sch.sang || []), ...(sch.chieu || [])].forEach((it) => {
      const cName = String((isCls ? sch.displayName : (it.primaryClass || it.clsText)) || '').trim();
      const k = normalizeClassNoteKey(cName);
      if (!k || seenNote.has(k)) return;
      const rec = getClassLessonNote(cName, classNotes);
      if (rec) {
        seenNote.add(k);
        lines.push(`📝 Nhắc ${rec.className || cName}: ${rec.text}`);
      }
    });
    return lines.join('\n');
  }

  async function sharePersonalScheduleText(pinKey) {
    const ctx = getActiveTimetableContext();
    const text = buildPersonalScheduleShareText(ctx, pinKey, _schedViewMode);
    if (!text) return;
    const isMob = global.innerWidth <= 900;
    if (isMob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Lịch cá nhân TKB', text });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        if (global.showAppToast) global.showAppToast('✓ Đã copy tin nhắn lịch — dán vào Zalo để gửi!');
        return;
      }
    } catch (_) {}
    notifyUser(text, 'Nội dung lịch cá nhân', 'info');
  }

  // ---- 1) MODAL GHI CHÚ BÀI GIẢNG THEO LỚP (NHẮC LỚP) ----
  function openClassNotesModal(preselectClass) {
    const ctx = getActiveTimetableContext();
    document.getElementById('thcClassNotesBackdrop')?.remove();
    const taughtClasses = getPinnedTaughtClasses(ctx, getPinnedTeachers());
    const allClasses = ((ctx && ctx.classesList) || []).map((c) => c.displayName || c.name).filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    const quickTags = ['KT 15 phút', 'Chữa bài tập', 'Thu vở BT', 'Ôn tập', 'Trả bài KT'];

    const backdrop = document.createElement('div');
    backdrop.id = 'thcClassNotesBackdrop';
    backdrop.className = 'mp-bulletin-backdrop thc-personal-modal';
    backdrop.innerHTML = `
      <div class="mp-bul-card thc-pm-card" role="dialog" aria-modal="true" aria-label="Nhắc bài giảng theo lớp">
        <div class="mp-bul-head thc-pm-head">
          <strong>📝 Nhắc bài giảng theo lớp</strong>
          <button type="button" class="thc-pm-close" id="btnCloseClsNotes" aria-label="Đóng">✕</button>
        </div>
        <div class="thc-pm-body">
          ${taughtClasses.length ? `
            <div class="thc-pm-field">
              <div class="thc-pm-lbl">Lớp đang dạy (chạm chọn nhanh)</div>
              <div class="thc-pm-chips" id="thcClsChips">
                ${taughtClasses.map((c) => `<button type="button" class="thc-pm-chip" data-cls="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}
              </div>
            </div>` : ''}
          <div class="thc-pm-row2">
            <div class="thc-pm-field" style="flex:0 0 112px;">
              <label class="thc-pm-lbl" for="selThcNoteCls">Lớp</label>
              <select id="selThcNoteCls" class="thc-pm-select">
                ${Array.from(new Set([...taughtClasses, ...allClasses])).map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
              </select>
            </div>
            <div class="thc-pm-field" style="flex:1;min-width:0;">
              <label class="thc-pm-lbl" for="inpThcClsNoteText">Nội dung dặn dò / bài giảng</label>
              <input type="text" id="inpThcClsNoteText" class="thc-pm-input" placeholder="VD: KT 15p chương III, thu vở..." maxlength="90" autocomplete="off" />
            </div>
          </div>
          <div class="thc-pm-chips is-tags" id="thcQuickTagChips">
            ${quickTags.map((t) => `<button type="button" class="thc-pm-tag" data-tag="${escapeHtml(t)}">+ ${escapeHtml(t)}</button>`).join('')}
          </div>
          <div class="thc-pm-act-row">
            <button type="button" class="thc-pm-btn is-primary" id="btnSaveClsNote">💾 Lưu ghi chú lớp</button>
            <button type="button" class="thc-pm-btn is-danger" id="btnDelClsNote">🗑️ Xóa lớp này</button>
          </div>
          <div class="thc-pm-list-wrap">
            <div class="thc-pm-lbl">Đang ghim nhắc lớp</div>
            <div class="thc-pm-notes-list" id="thcSavedClsNotesList"></div>
          </div>
        </div>
        <div class="thc-pm-footer is-single">
          <button type="button" class="thc-pm-btn" id="btnDoneClsNotes">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const selCls = backdrop.querySelector('#selThcNoteCls');
    const inpTxt = backdrop.querySelector('#inpThcClsNoteText');
    const listWrap = backdrop.querySelector('#thcSavedClsNotesList');

    const close = () => backdrop.remove();
    backdrop.querySelector('#btnCloseClsNotes')?.addEventListener('click', close);
    backdrop.querySelector('#btnDoneClsNotes')?.addEventListener('click', close);

    const syncSelectedClass = (clsName) => {
      const target = String(clsName || selCls.value || '').trim();
      if (target) {
        if (!Array.from(selCls.options).some((o) => o.value === target)) {
          const opt = document.createElement('option');
          opt.value = target;
          opt.textContent = target;
          selCls.prepend(opt);
        }
        selCls.value = target;
      }
      const notes = loadClassLessonNotes();
      const rec = getClassLessonNote(selCls.value, notes);
      inpTxt.value = rec ? rec.text : '';
      backdrop.querySelectorAll('#thcClsChips .thc-pm-chip').forEach((ch) => {
        const hasNote = !!getClassLessonNote(ch.dataset.cls, notes);
        ch.classList.toggle('active', ch.dataset.cls === selCls.value);
        ch.classList.toggle('has-note', hasNote);
      });
    };

    const renderSavedList = () => {
      const notes = loadClassLessonNotes();
      const entries = Object.entries(notes)
        .filter(([, v]) => v && String(v.text || '').trim())
        .sort((a, b) => String(a[1].className || a[0]).localeCompare(String(b[1].className || b[0]), 'vi', { numeric: true }));
      if (!entries.length) {
        listWrap.innerHTML = '<div class="thc-pm-empty">Chưa có ghi chú lớp nào. Chọn lớp và nhập lời nhắc bên trên.</div>';
        return;
      }
      listWrap.innerHTML = entries.map(([k, v]) => `
        <div class="thc-pm-note-item">
          <button type="button" class="thc-pm-note-pick" data-pick-cls="${escapeHtml(v.className || k)}">
            <strong>${escapeHtml(v.className || k)}</strong>
            <span>${escapeHtml(v.text)}</span>
          </button>
          <button type="button" class="thc-pm-note-done" data-done-key="${escapeHtml(k)}" title="Xong / Xóa">✓</button>
        </div>
      `).join('');
      listWrap.querySelectorAll('.thc-pm-note-pick').forEach((b) => {
        b.addEventListener('click', () => { syncSelectedClass(b.dataset.pickCls); inpTxt.focus(); });
      });
      listWrap.querySelectorAll('.thc-pm-note-done').forEach((b) => {
        b.addEventListener('click', () => {
          const m = loadClassLessonNotes();
          delete m[b.dataset.doneKey];
          saveClassLessonNotes(m);
          renderSavedList();
          syncSelectedClass(selCls.value);
          renderHomeCard();
        });
      });
    };

    backdrop.querySelectorAll('#thcClsChips .thc-pm-chip').forEach((ch) => {
      ch.addEventListener('click', () => { syncSelectedClass(ch.dataset.cls); inpTxt.focus(); });
    });
    selCls.addEventListener('change', () => syncSelectedClass(selCls.value));
    backdrop.querySelectorAll('#thcQuickTagChips .thc-pm-tag').forEach((tb) => {
      tb.addEventListener('click', () => {
        const tag = tb.dataset.tag || '';
        const cur = inpTxt.value.trim();
        inpTxt.value = cur ? (cur.includes(tag) ? cur : `${cur} • ${tag}`) : tag;
        inpTxt.focus();
      });
    });

    const doSave = () => {
      const cls = String(selCls.value || '').trim();
      const txt = String(inpTxt.value || '').trim();
      const k = normalizeClassNoteKey(cls);
      if (!k) return;
      const m = loadClassLessonNotes();
      if (!txt) {
        delete m[k];
      } else {
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        m[k] = { className: cls, text: txt, updatedAt: `${dd}/${mm}` };
      }
      saveClassLessonNotes(m);
      renderSavedList();
      syncSelectedClass(cls);
      renderHomeCard();
      if (global.showAppToast) global.showAppToast(txt ? `Đã lưu nhắc lớp ${cls}` : `Đã xóa nhắc lớp ${cls}`);
    };
    backdrop.querySelector('#btnSaveClsNote')?.addEventListener('click', doSave);
    inpTxt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSave(); } });
    backdrop.querySelector('#btnDelClsNote')?.addEventListener('click', () => {
      const cls = String(selCls.value || '').trim();
      const k = normalizeClassNoteKey(cls);
      if (!k) return;
      const m = loadClassLessonNotes();
      delete m[k];
      saveClassLessonNotes(m);
      inpTxt.value = '';
      renderSavedList();
      syncSelectedClass(cls);
      renderHomeCard();
    });

    const initialCls = preselectClass || taughtClasses[0] || (selCls.options[0] && selCls.options[0].value) || '';
    renderSavedList();
    syncSelectedClass(initialCls);
  }

  // ---- 2) MODAL XUẤT LỊCH TUẦN SANG LỊCH IPHONE (.ICS) ----
  function escapeIcsText(str) {
    return String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function formatIcsLocalDt(dateObj, totalMins) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    return `${y}${m}${d}T${hh}${mm}00`;
  }

  function getMondayForWeekOffset(weekOffset) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dow = today.getDay();
    // Nếu là Chủ Nhật -> Tuần 0 là tuần sắp tới bắt đầu từ Thứ 2 ngày mai
    const baseDelta = dow === 0 ? 1 : (1 - dow);
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() + baseDelta + Number(weekOffset || 0) * 7);
  }

  function buildTeacherIcsData(ctx, teacherCode, opts) {
    const options = Object.assign({
      weekOffset: 0,
      alarmMins: 10,
      mergeConsecutive: true,
      includeExtras: true,
      ignoreSub: false
    }, opts || {});
    const info = resolveTeacherEntry(ctx, teacherCode);
    const monday = getMondayForWeekOffset(options.weekOffset);
    const saturday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 5);
    const classNotes = loadClassLessonNotes();
    const bgTeaIcs = options.includeBaoGiang !== false ? findSyncedBaoGiangTeacher(info.code, info.displayName) : null;
    const bgWkIcs = bgTeaIcs ? pickBaoGiangWeek(bgTeaIcs, monday, { strict: true }) : null;
    const bgRowsIcs = (bgWkIcs && Array.isArray(bgWkIcs.rows)) ? bgWkIcs.rows : [];
    let ppctMatchedCount = 0;
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const events = [];
    let teachBlocks = 0;
    let extraCount = 0;

    const pushEvent = (uidSuffix, dateObj, startMins, endMins, summary, desc, location) => {
      const lines = [
        'BEGIN:VEVENT',
        `UID:tkb-${safeFileSlugNoUnderscore(info.code).replace(/\s+/g, '')}-${uidSuffix}@tkballinone`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART;TZID=Asia/Ho_Chi_Minh:${formatIcsLocalDt(dateObj, startMins)}`,
        `DTEND;TZID=Asia/Ho_Chi_Minh:${formatIcsLocalDt(dateObj, endMins)}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(desc)}`
      ];
      if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
      if (options.alarmMins > 0) {
        lines.push(
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `TRIGGER:-PT${options.alarmMins}M`,
          `DESCRIPTION:${escapeIcsText(summary)}`,
          'END:VALARM'
        );
      }
      lines.push('END:VEVENT');
      events.push(lines.join('\r\n'));
    };

    for (let d = 1; d <= 6; d++) {
      const evDate = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + (d - 1));
      const sch = buildTeacherDaySchedule(ctx, info.code, d, null, 'future', { ignoreSub: options.ignoreSub });
      const addSessionBlocks = (arr, isAfternoon) => {
        if (!arr || !arr.length) return;
        const sorted = arr.slice().sort((a, b) => a.pNum - b.pNum);
        const blocks = [];
        sorted.forEach((it) => {
          const prev = blocks[blocks.length - 1];
          if (options.mergeConsecutive && prev && it.pNum === prev.endP + 1 && it.clsText === prev.clsText && it.subjText === prev.subjText) {
            prev.endP = it.pNum;
          } else {
            blocks.push({ startP: it.pNum, endP: it.pNum, clsText: it.clsText, subjText: it.subjText, primaryClass: it.primaryClass });
          }
        });
        blocks.forEach((bl) => {
          const stM = getPeriodStartEndMins(isAfternoon, bl.startP).start;
          const enM = getPeriodStartEndMins(isAfternoon, bl.endP).end;
          const pTag = bl.startP === bl.endP ? `T${bl.startP}` : `T${bl.startP}-T${bl.endP}`;
          const sessLbl = isAfternoon ? 'Chiều' : 'Sáng';
          const matchedBg = bgRowsIcs.filter((r) => Number(r.d) === (d - 1) && (r.s === 'C') === isAfternoon && Number(r.p) >= bl.startP && Number(r.p) <= bl.endP);
          let summary = `[${pTag}] ${bl.clsText}${bl.subjText ? ` - ${bl.subjText}` : ''}`;
          const ppctDescLines = [];
          if (matchedBg.length) {
            ppctMatchedCount += matchedBg.length;
            const firstBg = matchedBg[0];
            const ppctTag = firstBg.n ? `Tiết ${firstBg.n}: ` : '';
            const shortLesson = String(firstBg.l || '').trim();
            if (shortLesson) {
              const clipped = shortLesson.length > 48 ? `${shortLesson.slice(0, 47).trim()}…` : shortLesson;
              summary = `[${pTag}] ${bl.clsText} • ${ppctTag}${clipped}`;
            }
            matchedBg.forEach((r) => {
              const pInfo = r.n ? `Tiết ${r.n}${r.t ? `/${r.t}` : ''}` : `T${r.p}`;
              ppctDescLines.push(`Báo giảng (T${r.p} - ${pInfo}): ${r.l || '(Chưa có tên bài)'}${r.nt ? ` (${r.nt})` : ''}`);
            });
          }
          const noteRec = getClassLessonNote(bl.primaryClass || bl.clsText, classNotes);
          const descParts = [
            `GV: ${info.displayName}`,
            `Thời gian: ${DAY_NAMES[d]} • ${sessLbl} ${pTag}`,
            `Lớp: ${bl.clsText}`,
            bl.subjText ? `Môn: ${bl.subjText}` : '',
            ...ppctDescLines
          ].filter(Boolean);
          if (noteRec) descParts.push(`Ghi chú lớp: ${noteRec.text}`);
          pushEvent(`d${d}-${isAfternoon ? 'c' : 's'}-${bl.startP}`, evDate, stM, enM, summary, descParts.join('\n'), `Lớp ${bl.clsText}`);
          teachBlocks++;
        });
      };
      addSessionBlocks(sch.sang, false);
      addSessionBlocks(sch.chieu, true);

      if (options.includeExtras) {
        const alerts = getTeacherDayAlerts(info, evDate, d);
        const cfgPt = loadPeriodTimesCfg();
        const mStart = parseHmToMins(cfgPt.morning && cfgPt.morning[0], 435);
        const mEnd = parseHmToMins(cfgPt.lunchStart, 690);
        const aStart = parseHmToMins(cfgPt.afternoon && cfgPt.afternoon[0], 810);
        const aEnd = parseHmToMins(cfgPt.eveningStart, 1055);
        alerts.forEach((al, idx) => {
          if (al.cls === 'is-duty') {
            const isFull = /cả ngày/i.test(al.text);
            const isAft = /chiều/i.test(al.text);
            if (isFull) {
              pushEvent(`duty-${d}-s`, evDate, Math.max(360, mStart - 15), mEnd, `🛡️ Trực ban Sáng — ${info.displayName}`, `Ca trực ban buổi Sáng ${DAY_NAMES[d]}`, 'Trường THPT Sáng Sơn');
              pushEvent(`duty-${d}-c`, evDate, Math.max(720, aStart - 15), aEnd, `🛡️ Trực ban Chiều — ${info.displayName}`, `Ca trực ban buổi Chiều ${DAY_NAMES[d]}`, 'Trường THPT Sáng Sơn');
              extraCount += 2;
            } else {
              const s0 = isAft ? Math.max(720, aStart - 15) : Math.max(360, mStart - 15);
              const e0 = isAft ? aEnd : mEnd;
              pushEvent(`duty-${d}-${idx}`, evDate, s0, e0, `${al.text} — ${info.displayName}`, `${al.text} (${DAY_NAMES[d]})`, 'Trường THPT Sáng Sơn');
              extraCount++;
            }
          } else if (al.cls === 'is-exam') {
            const isAft = /chiều/i.test(al.text);
            pushEvent(`exam-${d}-${idx}`, evDate, isAft ? aStart : mStart, isAft ? (aStart + 135) : (mStart + 135), al.text, `Lịch coi thi ${DAY_NAMES[d]} — ${info.displayName}`, 'Phòng thi');
            extraCount++;
          } else if (al.cls === 'is-obs') {
            const isAft = /chiều/i.test(al.text);
            const pM = al.text.match(/T(\d+)/i);
            const pN = pM ? Math.max(1, Math.min(5, Number(pM[1]))) : 1;
            const tm = getPeriodStartEndMins(isAft, pN);
            pushEvent(`obs-${d}-${idx}`, evDate, tm.start, tm.end, al.text, `Kế hoạch dự giờ ${DAY_NAMES[d]}`, '');
            extraCount++;
          }
        });
      }
    }

    const fmtDm = (dt) => `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const rangeLabel = `${fmtDm(monday)} – ${fmtDm(saturday)}`;
    const calName = `TKB ${compactShortTeacher(info.displayName, ctx)} (${rangeLabel})`;
    const vtz = [
      'BEGIN:VTIMEZONE',
      'TZID:Asia/Ho_Chi_Minh',
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0700',
      'TZOFFSETTO:+0700',
      'TZNAME:ICT',
      'END:STANDARD',
      'END:VTIMEZONE'
    ].join('\r\n');

    const icsText = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//TKB All-in-One//THPT Sang Son//VI',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${escapeIcsText(calName)}`,
      'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
      vtz,
      ...events,
      'END:VCALENDAR',
      ''
    ].join('\r\n');

    const dateTag = `${String(monday.getDate()).padStart(2, '0')}-${String(monday.getMonth() + 1).padStart(2, '0')}`;
    const filename = `Lich day ${safeFileSlugNoUnderscore(compactShortTeacher(info.displayName, ctx))} ${dateTag}.ics`;
    return { icsText, filename, teachBlocks, extraCount, ppctMatchedCount, totalEvents: events.length, rangeLabel, displayName: info.displayName };
  }

  function openIcsExportModal(defaultTeacher) {
    const ctx = getActiveTimetableContext();
    if (!ctx) {
      notifyUser('Chưa có dữ liệu TKB. Hãy mở hoặc đồng bộ 1 phiên TKB trước.', 'Lịch iPhone', 'warn');
      return;
    }
    const teaOpts = getTeacherOptionsForPersonalModal(ctx);
    if (!teaOpts.length) {
      notifyUser('Chưa có danh sách Giáo viên trong phiên TKB hiện tại.', 'Lịch iPhone', 'warn');
      return;
    }
    document.getElementById('thcIcsModalBackdrop')?.remove();

    const m0 = getMondayForWeekOffset(0);
    const s0 = new Date(m0.getFullYear(), m0.getMonth(), m0.getDate() + 5);
    const m1 = getMondayForWeekOffset(1);
    const s1 = new Date(m1.getFullYear(), m1.getMonth(), m1.getDate() + 5);
    const fmtDm = (dt) => `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const isSun = new Date().getDay() === 0;
    const futIcs = getFutureTkbInfo(new Date());
    const defaultWeekOffset = (futIcs.isFuture && futIcs.effDate && m0.getTime() < futIcs.effDate.getTime() && m1.getTime() >= futIcs.effDate.getTime()) ? 1 : 0;
    const defaultOrigTkb = defaultWeekOffset > 0 || shouldIgnoreSubForFutureTkb();

    let weekOffset = defaultWeekOffset;
    let alarmMins = 10;
    const backdrop = document.createElement('div');
    backdrop.id = 'thcIcsModalBackdrop';
    backdrop.className = 'mp-bulletin-backdrop thc-personal-modal';
    backdrop.innerHTML = `
      <div class="mp-bul-card thc-pm-card" role="dialog" aria-modal="true" aria-label="Xuất lịch dạy sang Lịch iPhone">
        <div class="mp-bul-head thc-pm-head">
          <strong>📅 Nạp lịch vào Lịch iPhone (.ics)</strong>
          <button type="button" class="thc-pm-close" id="btnCloseIcs" aria-label="Đóng">✕</button>
        </div>
        <div class="thc-pm-body">
          <div class="thc-pm-field">
            <label class="thc-pm-lbl" for="selThcIcsTeacher">Giáo viên</label>
            <select id="selThcIcsTeacher" class="thc-pm-select">
              ${teaOpts.map((t) => `<option value="${escapeHtml(t.code)}">${escapeHtml(t.label)}</option>`).join('')}
            </select>
          </div>
          <div class="thc-pm-field">
            <div class="thc-pm-lbl">Tuần áp dụng (không lặp vô hạn để tránh trùng khi đổi TKB)</div>
            <div class="thc-pm-seg2" id="thcIcsWeekSeg">
              <button type="button" class="thc-pm-seg-btn${defaultWeekOffset === 0 ? ' active' : ''}" data-wk="0">${isSun ? 'Tuần tới' : 'Tuần này'} (${fmtDm(m0)}–${fmtDm(s0)})</button>
              <button type="button" class="thc-pm-seg-btn${defaultWeekOffset === 1 ? ' active' : ''}" data-wk="1">${isSun ? 'Tuần sau nữa' : 'Tuần tới'} (${fmtDm(m1)}–${fmtDm(s1)})</button>
            </div>
          </div>
          <div class="thc-pm-field">
            <div class="thc-pm-lbl">Chuông nhắc trước giờ lên lớp</div>
            <div class="thc-pm-seg3" id="thcIcsAlarmSeg">
              <button type="button" class="thc-pm-seg-btn active" data-alarm="10">🔔 10 phút</button>
              <button type="button" class="thc-pm-seg-btn" data-alarm="15">🔔 15 phút</button>
              <button type="button" class="thc-pm-seg-btn" data-alarm="0">🔕 Tắt</button>
            </div>
          </div>
          <div class="thc-pm-checks">
            <label class="thc-pm-chk"><input type="checkbox" id="chkIcsBaoGiang" checked /> <span>Kèm Tiết PPCT &amp; Tên bài dạy (từ Tiến độ)</span></label>
            <label class="thc-pm-chk"><input type="checkbox" id="chkIcsMerge" checked /> <span>Gộp tiết liền nhau cùng lớp (1 chuông báo/ca)</span></label>
            <label class="thc-pm-chk"><input type="checkbox" id="chkIcsExtras" checked /> <span>Kèm Trực ban, Coi thi &amp; Dự giờ (nếu có)</span></label>
            <label class="thc-pm-chk"><input type="checkbox" id="chkIcsOrigTkb"${defaultOrigTkb ? ' checked' : ''} /> <span>Dùng TKB gốc (bỏ dạy thay tạm của tuần cũ)</span></label>
          </div>
          <div class="thc-pm-summary" id="thcIcsSummary"></div>
        </div>
        <div class="thc-pm-footer">
          <button type="button" class="thc-pm-btn is-primary" id="btnIcsDownload">📅 Tải &amp; Nạp Lịch</button>
          <button type="button" class="thc-pm-btn is-teal" id="btnIcsShare">📤 Chia sẻ .ics</button>
          <button type="button" class="thc-pm-btn is-full" id="btnIcsDone">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const selTea = backdrop.querySelector('#selThcIcsTeacher');
    const chkBaoGiang = backdrop.querySelector('#chkIcsBaoGiang');
    const chkMerge = backdrop.querySelector('#chkIcsMerge');
    const chkExtras = backdrop.querySelector('#chkIcsExtras');
    const chkOrigTkb = backdrop.querySelector('#chkIcsOrigTkb');
    const sumEl = backdrop.querySelector('#thcIcsSummary');
    if (defaultTeacher && Array.from(selTea.options).some((o) => o.value === defaultTeacher)) selTea.value = defaultTeacher;

    let curBuilt = null;
    const refreshSummary = () => {
      curBuilt = buildTeacherIcsData(ctx, selTea.value, {
        weekOffset,
        alarmMins,
        includeBaoGiang: chkBaoGiang ? chkBaoGiang.checked : true,
        mergeConsecutive: chkMerge.checked,
        includeExtras: chkExtras.checked,
        ignoreSub: chkOrigTkb.checked
      });
      if (!curBuilt.totalEvents) {
        sumEl.innerHTML = `<strong>${escapeHtml(curBuilt.displayName)}</strong> không có tiết dạy nào trong tuần ${escapeHtml(curBuilt.rangeLabel)}.`;
      } else {
        const ppctTxt = curBuilt.ppctMatchedCount ? ` • <strong>${curBuilt.ppctMatchedCount}</strong> tiết đã ghép tên bài PPCT` : '';
        const extraTxt = curBuilt.extraCount ? ` + <strong>${curBuilt.extraCount}</strong> sự kiện trực/thi/dự giờ` : '';
        const origTxt = chkOrigTkb.checked ? ' (theo TKB gốc)' : '';
        const alTxt = alarmMins > 0 ? `Báo chuông trước <strong>${alarmMins} phút</strong>.` : 'Không đặt chuông nhắc.';
        sumEl.innerHTML = `Sẵn sàng <strong>${curBuilt.totalEvents} sự kiện</strong> (${curBuilt.teachBlocks} ca dạy${ppctTxt}${extraTxt})${origTxt} cho tuần <strong>${escapeHtml(curBuilt.rangeLabel)}</strong>.<br><span>${alTxt} Mở file .ics trên iPhone rồi bấm "Thêm tất cả".</span>`;
      }
    };

    const close = () => backdrop.remove();
    backdrop.querySelector('#btnCloseIcs')?.addEventListener('click', close);
    backdrop.querySelector('#btnIcsDone')?.addEventListener('click', close);
    selTea.addEventListener('change', refreshSummary);
    chkBaoGiang?.addEventListener('change', refreshSummary);
    chkMerge.addEventListener('change', refreshSummary);
    chkExtras.addEventListener('change', refreshSummary);
    chkOrigTkb.addEventListener('change', refreshSummary);
    backdrop.querySelectorAll('#thcIcsWeekSeg .thc-pm-seg-btn').forEach((b) => {
      b.addEventListener('click', () => {
        weekOffset = Number(b.dataset.wk) || 0;
        chkOrigTkb.checked = weekOffset > 0;
        backdrop.querySelectorAll('#thcIcsWeekSeg .thc-pm-seg-btn').forEach((x) => x.classList.toggle('active', x === b));
        refreshSummary();
      });
    });
    backdrop.querySelectorAll('#thcIcsAlarmSeg .thc-pm-seg-btn').forEach((b) => {
      b.addEventListener('click', () => {
        alarmMins = Number(b.dataset.alarm) || 0;
        backdrop.querySelectorAll('#thcIcsAlarmSeg .thc-pm-seg-btn').forEach((x) => x.classList.toggle('active', x === b));
        refreshSummary();
      });
    });

    backdrop.querySelector('#btnIcsDownload')?.addEventListener('click', async () => {
      if (!curBuilt || !curBuilt.totalEvents) {
        notifyUser('Không có sự kiện nào để xuất trong tuần đã chọn.', 'Lịch iPhone', 'warn');
        return;
      }
      const ms = global.__TKB_MOBILE_SAVE__;
      if (ms && typeof ms.openIcsOnMobile === 'function' && ms.isMobileBrowser && ms.isMobileBrowser()) {
        await ms.openIcsOnMobile(curBuilt.icsText, curBuilt.filename, `Lịch dạy ${curBuilt.displayName}`, false);
        return;
      }
      const blob = new Blob([curBuilt.icsText], { type: 'text/calendar;charset=utf-8' });
      triggerSafeBlobDownload(blob, curBuilt.filename, { icsText: curBuilt.icsText, title: `Lịch dạy ${curBuilt.displayName}` });
      if (global.showAppToast) global.showAppToast(`Đã tải ${curBuilt.filename}`);
    });
    backdrop.querySelector('#btnIcsShare')?.addEventListener('click', async () => {
      if (!curBuilt || !curBuilt.totalEvents) {
        notifyUser('Không có sự kiện nào để chia sẻ trong tuần đã chọn.', 'Lịch iPhone', 'warn');
        return;
      }
      const ms = global.__TKB_MOBILE_SAVE__;
      if (ms && typeof ms.openIcsOnMobile === 'function') {
        await ms.openIcsOnMobile(curBuilt.icsText, curBuilt.filename, `Lịch dạy ${curBuilt.displayName}`, true);
        return;
      }
      const blob = new Blob([curBuilt.icsText], { type: 'text/calendar;charset=utf-8' });
      triggerSafeBlobDownload(blob, curBuilt.filename);
    });

    refreshSummary();
  }

  // ---- 3) MODAL XUẤT ẢNH HÌNH NỀN KHÓA IPHONE (1290×2796, TỈ LỆ 9:19.5) ----
  function drawRoundedRectCanvas(ctx2d, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx2d.beginPath();
    ctx2d.moveTo(x + rr, y);
    ctx2d.arcTo(x + w, y, x + w, y + h, rr);
    ctx2d.arcTo(x + w, y + h, x, y + h, rr);
    ctx2d.arcTo(x, y + h, x, y, rr);
    ctx2d.arcTo(x, y, x + w, y, rr);
    ctx2d.closePath();
  }

  function createLockWallpaperCanvas(ctx, teacherCode, themeKey) {
    const isClassTarget = String(teacherCode || '').startsWith(CLASS_PIN_PREFIX);
    const rawCode = isClassTarget ? String(teacherCode).slice(CLASS_PIN_PREFIX.length) : teacherCode;
    const info = isClassTarget ? resolveClassEntry(ctx, rawCode) : resolveTeacherEntry(ctx, rawCode);
    const W = 1290;
    const H = 2796;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d');

    const themes = {
      default: {
        bgTop: '#0f2862', bgMid: '#1d4ed8', bgBot: '#0c234d',
        glow1: 'rgba(96, 165, 250, 0.36)', glow2: 'rgba(56, 189, 248, 0.28)',
        cardBg: 'rgba(255, 255, 255, 0.97)', cardBorder: 'rgba(255, 255, 255, 0.96)',
        headGrad1: '#1d4ed8', headGrad2: '#3b82f6', headText: '#ffffff', subText: 'rgba(255, 255, 255, 0.90)',
        colBarBg: '#eff6ff', colText: '#1e3a8a',
        emptyBg: '#f8fafc', emptyBorder: '#e2e8f0', emptyDot: '#cbd5e1',
        daySangBg: '#fef3c7', daySangBorder: '#fcd34d', daySangTxt: '#92400e',
        dayChieuBg: '#dbeafe', dayChieuBorder: '#93c5fd', dayChieuTxt: '#1d4ed8',
        footText: 'rgba(255, 255, 255, 0.84)', dutyText: '#b45309',
        isDark: false
      },
      sapphire: {
        bgTop: '#0b1138', bgMid: '#1e2a78', bgBot: '#11194f',
        glow1: 'rgba(129, 140, 248, 0.36)', glow2: 'rgba(56, 189, 248, 0.26)',
        cardBg: 'rgba(15, 23, 58, 0.88)', cardBorder: 'rgba(165, 180, 252, 0.40)',
        headGrad1: '#1e2a78', headGrad2: '#4f46e5', headText: '#ffffff', subText: 'rgba(224, 231, 255, 0.92)',
        colBarBg: 'rgba(49, 46, 129, 0.45)', colText: '#c7d2fe',
        emptyBg: 'rgba(255, 255, 255, 0.05)', emptyBorder: 'rgba(165, 180, 252, 0.14)', emptyDot: 'rgba(165, 180, 252, 0.35)',
        daySangBg: 'rgba(245, 158, 11, 0.26)', daySangBorder: 'rgba(251, 191, 36, 0.45)', daySangTxt: '#fde68a',
        dayChieuBg: 'rgba(99, 102, 241, 0.32)', dayChieuBorder: 'rgba(129, 140, 248, 0.48)', dayChieuTxt: '#e0e7ff',
        footText: 'rgba(224, 231, 255, 0.78)', dutyText: '#fde68a',
        isDark: true
      },
      teal: {
        bgTop: '#062630', bgMid: '#0f766e', bgBot: '#09353c',
        glow1: 'rgba(94, 234, 212, 0.32)', glow2: 'rgba(56, 189, 248, 0.24)',
        cardBg: 'rgba(255, 255, 255, 0.97)', cardBorder: 'rgba(255, 255, 255, 0.96)',
        headGrad1: '#0f3d4c', headGrad2: '#14b8a6', headText: '#ffffff', subText: 'rgba(240, 253, 250, 0.92)',
        colBarBg: '#ecfdf5', colText: '#0f3d4c',
        emptyBg: '#f8fafc', emptyBorder: '#e2e8f0', emptyDot: '#cbd5e1',
        daySangBg: '#fef3c7', daySangBorder: '#fcd34d', daySangTxt: '#92400e',
        dayChieuBg: '#ccfbf1', dayChieuBorder: '#5eead4', dayChieuTxt: '#0f766e',
        footText: 'rgba(240, 253, 250, 0.86)', dutyText: '#b45309',
        isDark: false
      },
      titanium: {
        bgTop: '#090d16', bgMid: '#1e293b', bgBot: '#0f172a',
        glow1: 'rgba(96, 165, 250, 0.28)', glow2: 'rgba(148, 163, 184, 0.22)',
        cardBg: 'rgba(15, 23, 42, 0.88)', cardBorder: 'rgba(148, 163, 184, 0.36)',
        headGrad1: '#0f172a', headGrad2: '#334155', headText: '#ffffff', subText: 'rgba(226, 232, 240, 0.90)',
        colBarBg: 'rgba(51, 65, 85, 0.45)', colText: '#cbd5e1',
        emptyBg: 'rgba(255, 255, 255, 0.045)', emptyBorder: 'rgba(148, 163, 184, 0.14)', emptyDot: 'rgba(148, 163, 184, 0.35)',
        daySangBg: 'rgba(245, 158, 11, 0.24)', daySangBorder: 'rgba(251, 191, 36, 0.42)', daySangTxt: '#fde68a',
        dayChieuBg: 'rgba(56, 189, 248, 0.24)', dayChieuBorder: 'rgba(96, 165, 250, 0.44)', dayChieuTxt: '#bfdbfe',
        footText: 'rgba(226, 232, 240, 0.72)', dutyText: '#fde68a',
        isDark: true
      },
      aurora: {
        bgTop: '#171c68', bgMid: '#4f46e5', bgBot: '#3b0764',
        glow1: 'rgba(192, 132, 252, 0.36)', glow2: 'rgba(56, 189, 248, 0.30)',
        cardBg: 'rgba(255, 255, 255, 0.97)', cardBorder: 'rgba(255, 255, 255, 0.96)',
        headGrad1: '#2563eb', headGrad2: '#7c3aed', headText: '#ffffff', subText: 'rgba(245, 243, 255, 0.92)',
        colBarBg: '#f1edff', colText: '#3730a3',
        emptyBg: '#f8fafc', emptyBorder: '#e2e8f0', emptyDot: '#cbd5e1',
        daySangBg: '#fef3c7', daySangBorder: '#fcd34d', daySangTxt: '#92400e',
        dayChieuBg: '#ede9fe', dayChieuBorder: '#c4b5fd', dayChieuTxt: '#5b21b6',
        footText: 'rgba(245, 243, 255, 0.86)', dutyText: '#b45309',
        isDark: false
      },
      light: {
        bgTop: '#dbeafe', bgMid: '#eef2ff', bgBot: '#e2e8f0',
        glow1: 'rgba(59, 130, 246, 0.16)', glow2: 'rgba(245, 158, 11, 0.14)',
        cardBg: '#ffffff', cardBorder: '#bfdbfe',
        headGrad1: '#2563eb', headGrad2: '#569ef8', headText: '#ffffff', subText: 'rgba(255, 255, 255, 0.92)',
        colBarBg: '#eff6ff', colText: '#1e3a8a',
        emptyBg: '#f8fafc', emptyBorder: '#e2e8f0', emptyDot: '#cbd5e1',
        daySangBg: '#fef3c7', daySangBorder: '#fcd34d', daySangTxt: '#92400e',
        dayChieuBg: '#e0e7ff', dayChieuBorder: '#a5b4fc', dayChieuTxt: '#3730a3',
        footText: '#334155', dutyText: '#b45309',
        isDark: false
      }
    };
    const th = themes[themeKey] || themes.default;

    // Nền dọc mượt + vòng sáng trang trí nhẹ vùng đồng hồ
    const bgGrad = g.createLinearGradient(0, 0, W * 0.4, H);
    bgGrad.addColorStop(0, th.bgTop);
    bgGrad.addColorStop(0.52, th.bgMid);
    bgGrad.addColorStop(1, th.bgBot);
    g.fillStyle = bgGrad;
    g.fillRect(0, 0, W, H);

    const r1 = g.createRadialGradient(W * 0.2, H * 0.14, 40, W * 0.2, H * 0.14, 560);
    r1.addColorStop(0, th.glow1); r1.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r1; g.fillRect(0, 0, W, H);
    const r2 = g.createRadialGradient(W * 0.85, H * 0.82, 40, W * 0.85, H * 0.82, 580);
    r2.addColorStop(0, th.glow2); r2.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r2; g.fillRect(0, 0, W, H);

    // Thu thập các buổi có tiết (T2 -> T7), lịch trực ban & lịch coi thi
    const rows = [];
    let totalWeek = 0;
    const dutyParts = [];
    const examParts = [];
    const wpIsFuture = getFutureTkbInfo(new Date()).isFuture;
    const wpSubOpt = shouldIgnoreSubForFutureTkb() ? { ignoreSub: true } : undefined;
    for (let d = 1; d <= 6; d++) {
      const sch = isClassTarget
        ? buildClassDaySchedule(ctx, info.code, d, null, 'future', wpSubOpt)
        : buildTeacherDaySchedule(ctx, info.code, d, null, 'future', wpSubOpt);
      totalWeek += sch.total;
      if (sch.sang.length) rows.push({ tag: `T${d + 1}`, isAft: false, map: sch.sangMap });
      if (sch.chieu.length) rows.push({ tag: `T${d + 1}`, isAft: true, map: sch.chieuMap });
      if (!isClassTarget && !wpIsFuture) {
        const dAlerts = getTeacherDayAlerts(info, new Date(), d, wpSubOpt).filter((a) => a.cls === 'is-duty');
        dAlerts.forEach((a) => dutyParts.push(`T${d + 1} (${a.text.replace('🛡️ Trực ban ', '')})`));
      }
    }
    if (!isClassTarget && info && info.code) {
      try {
        const wpExams = collectPersonalUpcomingExams([info.code]);
        wpExams.slice(0, 2).forEach((ex) => {
          const shortD = String(ex.dateLabel || '').replace(/\/\d{4}$/, '');
          const sessTxt = ex.session ? ` ${ex.session}` : '';
          examParts.push(`${ex.dayName ? ex.dayName + ', ' : ''}${shortD}${sessTxt}`.trim());
        });
        if (wpExams.length > 2) examParts.push(`+${wpExams.length - 2} buổi`);
      } catch (_) {}
    }

    // Khung TKB nằm gọn vùng an toàn iPhone (y = 830..2470 — chừa 30% trên cho đồng hồ, 11% dưới cho đèn pin/camera)
    const cardX = 52;
    const cardW = W - 104;
    const headH = 152;
    const colHeadH = 62;
    const padX = 28;
    const extraFootLines = (dutyParts.length ? 1 : 0) + (examParts.length ? 1 : 0);
    const padBot = extraFootLines === 2 ? 124 : (extraFootLines === 1 ? 82 : 34);
    const maxBodyH = extraFootLines === 2 ? 1320 : 1380;
    const rowGap = rows.length >= 10 ? 12 : 16;
    const rowH = rows.length
      ? Math.max(92, Math.min(144, Math.floor((maxBodyH - (rows.length - 1) * rowGap) / rows.length)))
      : 160;
    const cardH = headH + colHeadH + 14 + (rows.length ? rows.length * rowH + (rows.length - 1) * rowGap : 160) + padBot;
    const safeTop = 830;
    const safeBot = 2475;
    const cardY = Math.max(safeTop, Math.round(safeTop + Math.max(0, (safeBot - safeTop - cardH) * 0.35)));

    g.save();
    g.shadowColor = 'rgba(0, 0, 0, 0.30)';
    g.shadowBlur = 44;
    g.shadowOffsetY = 18;
    drawRoundedRectCanvas(g, cardX, cardY, cardW, cardH, 44);
    g.fillStyle = th.cardBg;
    g.fill();
    g.restore();

    g.save();
    drawRoundedRectCanvas(g, cardX, cardY, cardW, cardH, 44);
    g.clip();
    // Đầu thẻ Gradient rực rỡ theo đúng chủ đề
    const hGrad = g.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headH);
    hGrad.addColorStop(0, th.headGrad1);
    hGrad.addColorStop(1, th.headGrad2);
    g.fillStyle = hGrad;
    g.fillRect(cardX, cardY, cardW, headH);

    const fitText = (text, maxW) => {
      let s = String(text || '');
      if (g.measureText(s).width <= maxW) return s;
      while (s.length > 2 && g.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
      return `${s}…`;
    };

    // Tiêu đề thẻ & viên thuốc tổng số tiết
    g.fillStyle = th.headText;
    g.font = '700 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText(fitText(isClassTarget ? `TKB • Lớp ${info.displayName}` : `TKB • ${info.displayName}`, cardW - 290), cardX + 36, cardY + 56);

    const pillW = 210;
    const pillH = 54;
    const pillX = cardX + cardW - 36 - pillW;
    const pillY = cardY + 29;
    drawRoundedRectCanvas(g, pillX, pillY, pillW, pillH, 27);
    g.fillStyle = 'rgba(255, 255, 255, 0.22)';
    g.fill();
    g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = '700 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    g.textAlign = 'center';
    g.fillText(`${totalWeek} tiết/tuần`, pillX + pillW / 2, pillY + pillH / 2 + 1);

    const effDt = parseSessionEffDate();
    const effTxt = effDt ? `Áp dụng từ ${String(effDt.getDate()).padStart(2, '0')}/${String(effDt.getMonth() + 1).padStart(2, '0')}/${effDt.getFullYear()}` : 'Lịch dạy tuần hiện tại';
    g.fillStyle = th.subText;
    g.font = '600 27px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    g.textAlign = 'left';
    g.fillText(`THPT Sáng Sơn  •  ${effTxt}`, cardX + 36, cardY + 110);

    // Thanh tiêu đề cột Buổi | Tiết 1..Tiết 5 chuẩn Xuất TKB
    g.fillStyle = th.colBarBg;
    g.fillRect(cardX, cardY + headH, cardW, colHeadH);

    const tagW = 108;
    const cellGap = 14;
    const cellsStartX = cardX + padX + tagW + 14;
    const cellW = Math.floor((cardW - padX * 2 - tagW - 14 - cellGap * 4) / 5);
    const colY = cardY + headH + colHeadH / 2;
    g.fillStyle = th.colText;
    g.font = '700 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    g.textAlign = 'center';
    g.fillText('Buổi', cardX + padX + tagW / 2, colY);
    for (let p = 1; p <= 5; p++) {
      const cx = cellsStartX + (p - 1) * (cellW + cellGap) + cellW / 2;
      g.fillText(`Tiết ${p}`, cx, colY);
    }

    // Bảng màu Pastel rực rỡ chuẩn Xuất TKB — phân màu riêng theo từng Lớp để mỗi lớp nổi bật rõ ngay lập tức!
    const classColorPalette = th.isDark ? [
      { bg: 'rgba(14, 165, 233, 0.30)', border: 'rgba(56, 189, 248, 0.55)', bar: '#38bdf8', cls: '#ffffff', sub: '#bae6fd' },
      { bg: 'rgba(234, 179, 8, 0.28)',  border: 'rgba(250, 204, 21, 0.55)', bar: '#facc15', cls: '#ffffff', sub: '#fef08a' },
      { bg: 'rgba(16, 185, 129, 0.30)', border: 'rgba(52, 211, 153, 0.55)', bar: '#34d399', cls: '#ffffff', sub: '#a7f3d0' },
      { bg: 'rgba(244, 63, 94, 0.28)',  border: 'rgba(251, 113, 133, 0.55)', bar: '#fb7185', cls: '#ffffff', sub: '#fecdd3' },
      { bg: 'rgba(168, 85, 247, 0.30)', border: 'rgba(192, 132, 252, 0.55)', bar: '#c084fc', cls: '#ffffff', sub: '#e9d5ff' },
      { bg: 'rgba(249, 115, 22, 0.30)', border: 'rgba(251, 146, 60, 0.55)', bar: '#fb923c', cls: '#ffffff', sub: '#fed7aa' },
      { bg: 'rgba(20, 184, 166, 0.30)', border: 'rgba(45, 212, 191, 0.55)', bar: '#2dd4bf', cls: '#ffffff', sub: '#99f6e4' },
      { bg: 'rgba(99, 102, 241, 0.32)', border: 'rgba(129, 140, 248, 0.55)', bar: '#818cf8', cls: '#ffffff', sub: '#c7d2fe' }
    ] : [
      { bg: '#fef08a', border: '#facc15', bar: '#ca8a04', cls: '#713f12', sub: '#854d0e' }, // Vàng kem (HĐTNHN / Xuất TKB)
      { bg: '#bbf7d0', border: '#4ade80', bar: '#16a34a', cls: '#14532d', sub: '#15803d' }, // Xanh lá pastel (Sinh)
      { bg: '#bae6fd', border: '#38bdf8', bar: '#0284c7', cls: '#0c4a6e', sub: '#0369a1' }, // Xanh trời pastel (Toán / Lí)
      { bg: '#fecdd3', border: '#fb7185', bar: '#e11d48', cls: '#881337', sub: '#be123c' }, // Hồng pastel (Văn)
      { bg: '#e9d5ff', border: '#c084fc', bar: '#9333ea', cls: '#581c87', sub: '#7e22ce' }, // Tím pastel (Sử / Hóa)
      { bg: '#fed7aa', border: '#fb923c', bar: '#ea580c', cls: '#7c2d12', sub: '#c2410c' }, // Cam đào pastel (NgNgữ)
      { bg: '#99f6e4', border: '#2dd4bf', bar: '#0d9488', cls: '#134e4a', sub: '#0f766e' }, // Ngọc bích pastel (GDĐP)
      { bg: '#c7d2fe', border: '#818cf8', bar: '#4f46e5', cls: '#312e81', sub: '#4338ca' }  // Chàm pastel (Tin)
    ];
    const clsColorMap = new Map();
    const pickClassPalette = (clsKey) => {
      const k = String(clsKey || '').trim().toUpperCase();
      if (!clsColorMap.has(k)) {
        clsColorMap.set(k, classColorPalette[clsColorMap.size % classColorPalette.length]);
      }
      return clsColorMap.get(k);
    };

    if (!rows.length) {
      g.fillStyle = th.subText;
      g.font = '700 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      g.textAlign = 'center';
      g.fillText('Tuần này chưa có tiết dạy.', cardX + cardW / 2, cardY + headH + colHeadH + 70);
    } else {
      const clsFs = rowH >= 120 ? 37 : (rowH >= 104 ? 33 : 29);
      const subFs = rowH >= 120 ? 25 : (rowH >= 104 ? 23 : 20);
      rows.forEach((rw, rIdx) => {
        const ry = cardY + headH + colHeadH + 14 + rIdx * (rowH + rowGap);
        // Nhãn Thứ + Buổi nổi bật có viền màu
        drawRoundedRectCanvas(g, cardX + padX, ry, tagW, rowH, 18);
        g.fillStyle = rw.isAft ? th.dayChieuBg : th.daySangBg;
        g.fill();
        g.strokeStyle = rw.isAft ? th.dayChieuBorder : th.daySangBorder;
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = rw.isAft ? th.dayChieuTxt : th.daySangTxt;
        g.textAlign = 'center';
        g.font = '700 31px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        g.fillText(rw.tag, cardX + padX + tagW / 2, ry + rowH * 0.36);
        g.font = '700 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        g.fillText(rw.isAft ? 'Chiều' : 'Sáng', cardX + padX + tagW / 2, ry + rowH * 0.70);

        for (let p = 1; p <= 5; p++) {
          const cx = cellsStartX + (p - 1) * (cellW + cellGap);
          const it = rw.map[p];
          if (!it) {
            drawRoundedRectCanvas(g, cx, ry, cellW, rowH, 18);
            g.fillStyle = th.emptyBg;
            g.fill();
            g.strokeStyle = th.emptyBorder;
            g.lineWidth = 1.5;
            g.stroke();
            g.fillStyle = th.emptyDot;
            g.font = '700 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            g.textAlign = 'center';
            g.fillText('·', cx + cellW / 2, ry + rowH / 2);
          } else {
            const pal = pickClassPalette(isClassTarget ? (it.subjText || it.clsText) : (it.clsText || it.subjText));
            g.save();
            drawRoundedRectCanvas(g, cx, ry, cellW, rowH, 18);
            g.clip();
            g.fillStyle = pal.bg;
            g.fillRect(cx, ry, cellW, rowH);
            g.fillStyle = pal.bar;
            g.fillRect(cx, ry, 10, rowH);
            g.fillStyle = pal.cls;
            g.font = `700 ${clsFs}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
            g.textAlign = 'center';
            const line1Txt = isClassTarget ? formatCompactSubj(it.subjText || it.clsText) : it.clsText;
            const line2Txt = isClassTarget ? (it.primaryTeacher ? compactShortTeacher(it.primaryTeacher, ctx) : '') : formatCompactSubj(it.subjText);
            g.fillText(fitText(line1Txt, cellW - 22), cx + cellW / 2 + 4, ry + rowH * (line2Txt ? 0.37 : 0.50));
            if (line2Txt) {
              g.fillStyle = pal.sub;
              g.font = `700 ${subFs}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
              g.fillText(fitText(line2Txt, cellW - 22), cx + cellW / 2 + 4, ry + rowH * 0.71);
            }
            g.restore();
            drawRoundedRectCanvas(g, cx, ry, cellW, rowH, 18);
            g.strokeStyle = pal.border;
            g.lineWidth = 2;
            g.stroke();
          }
        }
      });
    }

    let footLineY = cardY + cardH - (extraFootLines === 2 ? 78 : 38);
    if (dutyParts.length) {
      g.fillStyle = th.dutyText;
      g.font = '700 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      g.textAlign = 'left';
      g.fillText(fitText(`🛡️ Trực ban: ${dutyParts.join(' • ')}`, cardW - 76), cardX + 36, footLineY);
      footLineY += 42;
    }
    if (examParts.length) {
      g.fillStyle = th.isDark ? '#fda4af' : '#be123c';
      g.font = '700 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      g.textAlign = 'left';
      g.fillText(fitText(`📝 Coi thi: ${examParts.join(' • ')}`, cardW - 76), cardX + 36, footLineY);
    }

    g.restore();
    // Viền sắc nét ngoài thẻ
    drawRoundedRectCanvas(g, cardX, cardY, cardW, cardH, 44);
    g.strokeStyle = th.cardBorder;
    g.lineWidth = 2.5;
    g.stroke();

    // Chú thích chân trang tinh tế phía trên vùng nút đèn pin/camera
    g.fillStyle = th.footText;
    g.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    g.textAlign = 'center';
    g.fillText(isClassTarget ? `THPT SÁNG SƠN  •  TKB LỚP ${info.displayName}` : 'THPT SÁNG SƠN  •  TKB CÁ NHÂN', W / 2, Math.min(2560, cardY + cardH + 54));

    const fname = `Hinh nen TKB ${safeFileSlugNoUnderscore(isClassTarget ? `Lop ${info.displayName}` : compactShortTeacher(info.displayName, ctx))}.png`;
    return { canvas, filename: fname, displayName: info.displayName };
  }

  function createBaoGiangWallpaperCanvas(ctx, teacherCode, themeKey, weekNumOpt) {
    const isClassTarget = String(teacherCode || '').startsWith(CLASS_PIN_PREFIX);
    const rawCode = isClassTarget ? String(teacherCode).slice(CLASS_PIN_PREFIX.length) : teacherCode;
    const info = isClassTarget ? resolveClassEntry(ctx, rawCode) : resolveTeacherEntry(ctx, rawCode);
    const W = 1290;
    const H = 2796;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d');
    const fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    const themes = {
      default: {
        bgTop: '#0f2862', bgMid: '#1d4ed8', bgBot: '#0c234d',
        glow1: 'rgba(96, 165, 250, 0.36)', glow2: 'rgba(56, 189, 248, 0.28)',
        cardBg: 'rgba(255, 255, 255, 0.97)', cardBorder: 'rgba(255, 255, 255, 0.96)',
        headGrad1: '#1d4ed8', headGrad2: '#3b82f6', headText: '#ffffff', subText: 'rgba(255, 255, 255, 0.92)',
        dayBarBg: '#eff6ff', dayBarTxt: '#1d4ed8', textMain: '#0f172a', textSub: '#475569', sep: '#e2e8f0',
        ppctTxt: '#1d4ed8', footText: 'rgba(255, 255, 255, 0.84)', isDark: false
      },
      sapphire: {
        bgTop: '#0b1138', bgMid: '#1e2a78', bgBot: '#11194f',
        glow1: 'rgba(129, 140, 248, 0.36)', glow2: 'rgba(56, 189, 248, 0.26)',
        cardBg: 'rgba(15, 23, 58, 0.90)', cardBorder: 'rgba(165, 180, 252, 0.42)',
        headGrad1: '#1e2a78', headGrad2: '#4f46e5', headText: '#ffffff', subText: 'rgba(224, 231, 255, 0.92)',
        dayBarBg: 'rgba(79, 70, 229, 0.34)', dayBarTxt: '#e0e7ff', textMain: '#f8fafc', textSub: '#cbd5e1', sep: 'rgba(165, 180, 252, 0.16)',
        ppctTxt: '#a5b4fc', footText: 'rgba(224, 231, 255, 0.80)', isDark: true
      },
      teal: {
        bgTop: '#062630', bgMid: '#0f766e', bgBot: '#09353c',
        glow1: 'rgba(94, 234, 212, 0.32)', glow2: 'rgba(56, 189, 248, 0.24)',
        cardBg: 'rgba(255, 255, 255, 0.97)', cardBorder: 'rgba(255, 255, 255, 0.96)',
        headGrad1: '#0f3d4c', headGrad2: '#14b8a6', headText: '#ffffff', subText: 'rgba(240, 253, 250, 0.92)',
        dayBarBg: '#ecfdf5', dayBarTxt: '#0f3d4c', textMain: '#0f172a', textSub: '#334155', sep: '#e2e8f0',
        ppctTxt: '#0f766e', footText: 'rgba(240, 253, 250, 0.86)', isDark: false
      },
      titanium: {
        bgTop: '#090d16', bgMid: '#1e293b', bgBot: '#0f172a',
        glow1: 'rgba(96, 165, 250, 0.28)', glow2: 'rgba(148, 163, 184, 0.22)',
        cardBg: 'rgba(15, 23, 42, 0.90)', cardBorder: 'rgba(148, 163, 184, 0.38)',
        headGrad1: '#0f172a', headGrad2: '#334155', headText: '#ffffff', subText: 'rgba(226, 232, 240, 0.90)',
        dayBarBg: 'rgba(51, 65, 85, 0.56)', dayBarTxt: '#e2e8f0', textMain: '#f8fafc', textSub: '#cbd5e1', sep: 'rgba(148, 163, 184, 0.16)',
        ppctTxt: '#93c5fd', footText: 'rgba(226, 232, 240, 0.76)', isDark: true
      },
      aurora: {
        bgTop: '#171c68', bgMid: '#4f46e5', bgBot: '#3b0764',
        glow1: 'rgba(192, 132, 252, 0.36)', glow2: 'rgba(56, 189, 248, 0.30)',
        cardBg: 'rgba(255, 255, 255, 0.97)', cardBorder: 'rgba(255, 255, 255, 0.96)',
        headGrad1: '#2563eb', headGrad2: '#7c3aed', headText: '#ffffff', subText: 'rgba(245, 243, 255, 0.92)',
        dayBarBg: '#f1edff', dayBarTxt: '#3730a3', textMain: '#0f172a', textSub: '#475569', sep: '#e2e8f0',
        ppctTxt: '#5b21b6', footText: 'rgba(245, 243, 255, 0.86)', isDark: false
      },
      light: {
        bgTop: '#dbeafe', bgMid: '#eef2ff', bgBot: '#e2e8f0',
        glow1: 'rgba(59, 130, 246, 0.16)', glow2: 'rgba(245, 158, 11, 0.14)',
        cardBg: '#ffffff', cardBorder: '#bfdbfe',
        headGrad1: '#2563eb', headGrad2: '#569ef8', headText: '#ffffff', subText: 'rgba(255, 255, 255, 0.92)',
        dayBarBg: '#eff6ff', dayBarTxt: '#1d4ed8', textMain: '#0f172a', textSub: '#475569', sep: '#e2e8f0',
        ppctTxt: '#1d4ed8', footText: '#334155', isDark: false
      }
    };
    const th = themes[themeKey] || themes.default;

    const bgGrad = g.createLinearGradient(0, 0, W * 0.4, H);
    bgGrad.addColorStop(0, th.bgTop);
    bgGrad.addColorStop(0.52, th.bgMid);
    bgGrad.addColorStop(1, th.bgBot);
    g.fillStyle = bgGrad;
    g.fillRect(0, 0, W, H);

    const r1 = g.createRadialGradient(W * 0.2, H * 0.14, 40, W * 0.2, H * 0.14, 560);
    r1.addColorStop(0, th.glow1); r1.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r1; g.fillRect(0, 0, W, H);
    const r2 = g.createRadialGradient(W * 0.85, H * 0.82, 40, W * 0.85, H * 0.82, 580);
    r2.addColorStop(0, th.glow2); r2.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r2; g.fillRect(0, 0, W, H);

    const fitText = (text, maxW) => {
      let s = String(text || '');
      if (g.measureText(s).width <= maxW) return s;
      while (s.length > 2 && g.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
      return `${s}…`;
    };

    const tRec = !isClassTarget ? findSyncedBaoGiangTeacher(info.code, info.displayName) : null;
    const wkList = tRec ? Object.values(tRec.weeks || {}).filter((w) => w && Array.isArray(w.rows) && w.rows.length > 0).sort((a, b) => Number(b.weekNum || 0) - Number(a.weekNum || 0)) : [];
    const wkRec = (weekNumOpt != null ? wkList.find((w) => Number(w.weekNum) === Number(weekNumOpt)) : null)
      || (tRec ? pickBaoGiangWeek(tRec, new Date()) : null)
      || wkList[0]
      || null;

    const DAY_FULL = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const byDay = new Map();
    const allRows = wkRec && Array.isArray(wkRec.rows) ? wkRec.rows : [];
    allRows.forEach((r) => {
      const d = Number(r.d) || 0;
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(r);
    });
    const dayKeys = Array.from(byDay.keys()).sort((a, b) => a - b);
    dayKeys.forEach((d) => {
      const arr = byDay.get(d) || [];
      arr.sort((a, b) => {
        const sa = a.s === 'C' ? 1 : 0;
        const sb = b.s === 'C' ? 1 : 0;
        if (sa !== sb) return sa - sb;
        return (Number(a.p) || 0) - (Number(b.p) || 0);
      });
    });

    const cardX = 52;
    const cardW = W - 104;
    const headH = 148;
    const padX = 28;
    const safeTop = 830;
    const safeBot = 2475;
    const bgExamParts = [];
    if (!isClassTarget && info && info.code) {
      try {
        const wpExams = collectPersonalUpcomingExams([info.code]);
        wpExams.slice(0, 2).forEach((ex) => {
          const shortD = String(ex.dateLabel || '').replace(/\/\d{4}$/, '');
          const sessTxt = ex.session ? ` ${ex.session}` : '';
          bgExamParts.push(`${ex.dayName ? ex.dayName + ', ' : ''}${shortD}${sessTxt}`.trim());
        });
        if (wpExams.length > 2) bgExamParts.push(`+${wpExams.length - 2} buổi`);
      } catch (_) {}
    }
    const examFootH = bgExamParts.length ? 56 : 0;
    const maxBodyH = 1445 - examFootH;

    // Tự co giãn chiều cao từng dòng theo tổng số tiết & số ngày để luôn vừa khít 1 màn hình khóa iPhone
    const totalItems = allRows.length;
    const totalDays = dayKeys.length;
    const dayHdrH = totalItems > 18 ? 42 : (totalItems > 12 ? 48 : 54);
    const dayGap = totalItems > 18 ? 10 : 14;
    const availForRows = Math.max(240, maxBodyH - totalDays * (dayHdrH + dayGap) - 36);
    const rowH = totalItems > 0
      ? Math.max(54, Math.min(88, Math.floor(availForRows / totalItems)))
      : 160;
    const bodyH = totalItems > 0
      ? totalDays * (dayHdrH + dayGap) + totalItems * rowH + 28 + examFootH
      : 220;
    const cardH = Math.min(safeBot - safeTop, headH + bodyH);
    const cardY = Math.max(safeTop, Math.round(safeTop + Math.max(0, (safeBot - safeTop - cardH) * 0.32)));

    g.save();
    g.shadowColor = 'rgba(0, 0, 0, 0.30)';
    g.shadowBlur = 44;
    g.shadowOffsetY = 18;
    drawRoundedRectCanvas(g, cardX, cardY, cardW, cardH, 44);
    g.fillStyle = th.cardBg;
    g.fill();
    g.restore();

    g.save();
    drawRoundedRectCanvas(g, cardX, cardY, cardW, cardH, 44);
    g.clip();

    const hGrad = g.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headH);
    hGrad.addColorStop(0, th.headGrad1);
    hGrad.addColorStop(1, th.headGrad2);
    g.fillStyle = hGrad;
    g.fillRect(cardX, cardY, cardW, headH);

    const teaDisp = (tRec && tRec.fullName) || info.displayName;
    g.fillStyle = th.headText;
    g.font = `700 42px ${fontFamily}`;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText(fitText(`BÁO GIẢNG • ${teaDisp}`, cardW - 335), cardX + 34, cardY + 54);

    const pillW = 256;
    const pillH = 52;
    const pillX = cardX + cardW - 34 - pillW;
    const pillY = cardY + 28;
    drawRoundedRectCanvas(g, pillX, pillY, pillW, pillH, 26);
    g.fillStyle = 'rgba(255, 255, 255, 0.22)';
    g.fill();
    g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = `700 26px ${fontFamily}`;
    g.textAlign = 'center';
    g.fillText(wkRec ? `Tuần ${wkRec.weekNum} • ${totalItems} tiết` : 'Chưa có', pillX + pillW / 2, pillY + pillH / 2 + 1);

    const dateSpan = (wkRec && wkRec.startDate && wkRec.endDate)
      ? `${wkRec.startDate.split('-').reverse().join('/')} – ${wkRec.endDate.split('-').reverse().join('/')}`
      : 'Đồng bộ từ Tiến độ Giảng dạy';
    g.fillStyle = th.subText;
    g.font = `600 26px ${fontFamily}`;
    g.textAlign = 'left';
    g.fillText(`THPT Sáng Sơn  •  ${dateSpan}`, cardX + 34, cardY + 108);

    if (!wkRec || !totalItems) {
      g.fillStyle = th.textSub;
      g.font = `700 32px ${fontFamily}`;
      g.textAlign = 'center';
      g.fillText(
        isClassTarget ? 'Hình nền Báo giảng chỉ áp dụng cho Giáo viên.' : 'Chưa có dữ liệu Báo giảng đồng bộ cho GV này.',
        cardX + cardW / 2,
        cardY + headH + 110
      );
    } else {
      const clsPal = th.isDark ? [
        { bg: 'rgba(14, 165, 233, 0.30)', fg: '#bae6fd' },
        { bg: 'rgba(234, 179, 8, 0.28)',  fg: '#fef08a' },
        { bg: 'rgba(16, 185, 129, 0.30)', fg: '#a7f3d0' },
        { bg: 'rgba(244, 63, 94, 0.28)',  fg: '#fecdd3' },
        { bg: 'rgba(168, 85, 247, 0.30)', fg: '#e9d5ff' },
        { bg: 'rgba(249, 115, 22, 0.30)', fg: '#fed7aa' }
      ] : [
        { bg: '#fef08a', fg: '#713f12' },
        { bg: '#bbf7d0', fg: '#14532d' },
        { bg: '#bae6fd', fg: '#0c4a6e' },
        { bg: '#fecdd3', fg: '#881337' },
        { bg: '#e9d5ff', fg: '#581c87' },
        { bg: '#fed7aa', fg: '#7c2d12' }
      ];
      const cMap = new Map();
      const getClsCol = (cName) => {
        const k = String(cName || '').trim().toUpperCase();
        if (!cMap.has(k)) cMap.set(k, clsPal[cMap.size % clsPal.length]);
        return cMap.get(k);
      };

      const fsDay = dayHdrH >= 48 ? 27 : 24;
      const fsPill = rowH >= 68 ? 24 : 21;
      const fsLesson = rowH >= 74 ? 28 : (rowH >= 62 ? 25 : 22);
      const pillSlotW = 198;
      let curY = cardY + headH + 14;

      dayKeys.forEach((d) => {
        const rows = byDay.get(d) || [];
        if (curY + dayHdrH > cardY + cardH - examFootH - 12) return;
        drawRoundedRectCanvas(g, cardX + padX, curY, cardW - padX * 2, dayHdrH, 14);
        g.fillStyle = th.dayBarBg;
        g.fill();
        g.fillStyle = th.dayBarTxt;
        g.font = `700 ${fsDay}px ${fontFamily}`;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText(DAY_FULL[d] || `Thứ ${d + 2}`, cardX + padX + 18, curY + dayHdrH / 2);
        g.textAlign = 'right';
        g.font = `700 ${fsDay - 3}px ${fontFamily}`;
        g.fillText(`${rows.length} tiết`, cardX + cardW - padX - 18, curY + dayHdrH / 2);
        curY += dayHdrH + 4;

        rows.forEach((r, idx) => {
          if (curY + rowH > cardY + cardH - examFootH - 10) return;
          const midY = curY + rowH / 2;
          const cCol = getClsCol(r.c);
          const pH = Math.min(rowH - 12, 46);
          drawRoundedRectCanvas(g, cardX + padX + 4, midY - pH / 2, pillSlotW, pH, 13);
          g.fillStyle = cCol.bg;
          g.fill();
          g.fillStyle = cCol.fg;
          g.font = `700 ${fsPill}px ${fontFamily}`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          const sessTag = r.s === 'C' ? 'C' : 'S';
          g.fillText(fitText(`${sessTag} T${r.p} • ${r.c || ''}`, pillSlotW - 14), cardX + padX + 4 + pillSlotW / 2, midY + 1);

          const textX = cardX + padX + pillSlotW + 20;
          const textMaxW = cardX + cardW - padX - 10 - textX;
          const ppctPrefix = r.n ? `[T.${r.n}${r.t ? `/${r.t}` : ''}] ` : '';
          const lessonBody = `${r.l || '(Chưa có tên bài)'}${r.nt ? ` (${r.nt})` : ''}`;

          g.textAlign = 'left';
          if (ppctPrefix) {
            g.font = `700 ${fsLesson - 1}px ${fontFamily}`;
            g.fillStyle = th.ppctTxt;
            const pw = g.measureText(ppctPrefix).width;
            g.fillText(ppctPrefix, textX, midY + 1);
            g.fillStyle = th.textMain;
            g.font = `600 ${fsLesson}px ${fontFamily}`;
            g.fillText(fitText(lessonBody, Math.max(80, textMaxW - pw)), textX + pw, midY + 1);
          } else {
            g.fillStyle = th.textMain;
            g.font = `600 ${fsLesson}px ${fontFamily}`;
            g.fillText(fitText(lessonBody, textMaxW), textX, midY + 1);
          }

          curY += rowH;
          if (idx < rows.length - 1) {
            g.strokeStyle = th.sep;
            g.lineWidth = 1.5;
            g.beginPath();
            g.moveTo(cardX + padX + 8, curY);
            g.lineTo(cardX + cardW - padX - 8, curY);
            g.stroke();
          }
        });
        curY += dayGap - 4;
      });
    }

    if (bgExamParts.length) {
      g.fillStyle = th.isDark ? '#fda4af' : '#be123c';
      g.font = `700 26px ${fontFamily}`;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(fitText(`📝 Coi thi: ${bgExamParts.join(' • ')}`, cardW - 76), cardX + 34, cardY + cardH - 30);
    }

    g.restore();
    drawRoundedRectCanvas(g, cardX, cardY, cardW, cardH, 44);
    g.strokeStyle = th.cardBorder;
    g.lineWidth = 2.5;
    g.stroke();

    g.fillStyle = th.footText;
    g.font = `700 24px ${fontFamily}`;
    g.textAlign = 'center';
    g.fillText(wkRec ? `THPT SÁNG SƠN  •  BÁO GIẢNG TUẦN ${wkRec.weekNum}` : 'THPT SÁNG SƠN  •  BÁO GIẢNG CÁ NHÂN', W / 2, Math.min(2560, cardY + cardH + 54));

    const wkSlug = wkRec ? ` Tuan ${wkRec.weekNum}` : '';
    const fname = `Hinh nen Bao giang${wkSlug} ${safeFileSlugNoUnderscore(compactShortTeacher(teaDisp, ctx))}.png`;
    return { canvas, filename: fname, displayName: teaDisp };
  }

  function openPersonalShareSheet(pinKey) {
    const ctx = getActiveTimetableContext();
    if (!ctx) return sharePersonalScheduleText(pinKey);
    const parsed = parsePinKey(pinKey);
    const isCls = parsed.kind === 'class';
    const info = isCls ? resolveClassEntry(ctx, parsed.code) : resolveTeacherEntry(ctx, parsed.code);
    const hasBg = !isCls && Boolean(findSyncedBaoGiangTeacher(info.code, info.displayName));
    const titleTxt = isCls ? `Chia sẻ Lớp ${info.displayName}` : `Chia sẻ — ${info.displayName}`;

    document.getElementById('thcShareSheetBackdrop')?.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'thcShareSheetBackdrop';
    backdrop.className = 'mp-bulletin-backdrop thc-personal-modal';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10190;background:rgba(15,23,42,0.48);display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;';
    backdrop.innerHTML = `
      <div style="width:100%;max-width:380px;background:var(--tkb-theme-bg,#f5f7fa);border-radius:22px;overflow:hidden;box-shadow:0 20px 48px rgba(15,35,70,0.28);border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.26));">
        <div style="padding:12px 15px;background:var(--tkb-theme-bar,linear-gradient(90deg,#2563eb,#3b82f6));color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <strong style="font-size:14.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(titleTxt)}</strong>
          <button type="button" id="btnCloseShareSheet" style="width:30px;height:30px;border-radius:10px;border:1px solid rgba(255,255,255,0.42);background:rgba(255,255,255,0.22);color:#fff;font-size:14px;font-weight:700;cursor:pointer;flex-shrink:0;">✕</button>
        </div>
        <div style="padding:12px;display:flex;flex-direction:column;gap:8px;">
          <button type="button" data-ps-act="text" style="height:42px;padding:0 14px;border-radius:14px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.24));background:#ffffff;color:#0f172a;font-size:13.5px;font-weight:700;display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
            <span>💬 Gửi / Copy chữ Zalo</span><span style="color:var(--tkb-theme-accent-dark,#1d4ed8);">›</span>
          </button>
          <button type="button" data-ps-act="wp-tkb" style="height:42px;padding:0 14px;border-radius:14px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.24));background:#ffffff;color:#0f172a;font-size:13.5px;font-weight:700;display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
            <span>🖼️ Hình nền TKB khóa iPhone</span><span style="color:var(--tkb-theme-accent-dark,#1d4ed8);">›</span>
          </button>
          ${hasBg ? `<button type="button" data-ps-act="wp-bg" style="height:42px;padding:0 14px;border-radius:14px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.24));background:#ffffff;color:#0f172a;font-size:13.5px;font-weight:700;display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
            <span>📋 Hình nền Báo giảng tuần</span><span style="color:var(--tkb-theme-accent-dark,#1d4ed8);">›</span>
          </button>` : ''}
          ${!isCls ? `<button type="button" data-ps-act="ics" style="height:42px;padding:0 14px;border-radius:14px;border:1px solid var(--tkb-theme-border,rgba(37,99,235,0.24));background:#ffffff;color:#0f172a;font-size:13.5px;font-weight:700;display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
            <span>📅 Xuất Lịch iPhone (.ics)</span><span style="color:var(--tkb-theme-accent-dark,#1d4ed8);">›</span>
          </button>` : ''}
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('#btnCloseShareSheet')?.addEventListener('click', close);
    backdrop.querySelectorAll('[data-ps-act]').forEach((b) => {
      b.addEventListener('click', () => {
        const act = b.dataset.psAct;
        close();
        if (act === 'text') sharePersonalScheduleText(pinKey);
        else if (act === 'wp-tkb') openWallpaperModal(isCls ? pinKey : info.code, { mode: 'tkb' });
        else if (act === 'wp-bg') openWallpaperModal(info.code, { mode: 'baogiang' });
        else if (act === 'ics') openIcsExportModal(info.code);
      });
    });
  }

  function openWallpaperModal(defaultTeacher, opts) {
    const ctx = getActiveTimetableContext();
    if (!ctx) {
      notifyUser('Chưa có dữ liệu TKB. Hãy mở hoặc đồng bộ 1 phiên TKB trước.', 'Hình nền khóa', 'warn');
      return;
    }
    const teaOpts = getTeacherOptionsForPersonalModal(ctx);
    if (!teaOpts.length) {
      notifyUser('Chưa có danh sách Giáo viên trong phiên TKB hiện tại.', 'Hình nền khóa', 'warn');
      return;
    }
    document.getElementById('thcWallpaperBackdrop')?.remove();

    const wpThemes = [
      { id: 'default', label: 'Ocean Blue', grad: 'linear-gradient(135deg,#2563eb,#569ef8)' },
      { id: 'sapphire', label: 'Midnight Sapphire', grad: 'linear-gradient(135deg,#1e2a78,#6366f1)' },
      { id: 'teal', label: 'Deep Ocean Teal', grad: 'linear-gradient(135deg,#0f3d4c,#14b8a6)' },
      { id: 'titanium', label: 'Space Titanium', grad: 'linear-gradient(135deg,#0f172a,#475569)' },
      { id: 'aurora', label: 'Aurora Violet', grad: 'linear-gradient(135deg,#2563eb,#7c3aed)' },
      { id: 'light', label: 'Sáng gọn', grad: 'linear-gradient(135deg,#dbeafe,#f8fafc)' }
    ];
    let savedAppTheme = 'default';
    try { savedAppTheme = localStorage.getItem('fet_banner_theme_v1') || 'default'; } catch (_) {}
    let themeKey = wpThemes.some((x) => x.id === savedAppTheme) ? savedAppTheme : 'default';
    let wpMode = (opts && opts.mode === 'baogiang') ? 'baogiang' : 'tkb';
    let selectedBgWeek = (opts && opts.weekNum != null) ? Number(opts.weekNum) : null;
    const curWpThemeObj = () => wpThemes.find((x) => x.id === themeKey) || wpThemes[0];
    const nowWp = new Date();
    const wpClockDateTxt = `${DAY_NAMES[nowWp.getDay()] || 'Thứ Hai'}, ${nowWp.getDate()} Tháng ${nowWp.getMonth() + 1}`;
    let curResult = null;
    const backdrop = document.createElement('div');
    backdrop.id = 'thcWallpaperBackdrop';
    backdrop.className = 'mp-bulletin-backdrop thc-personal-modal';
    backdrop.innerHTML = `
      <div class="mp-bul-card thc-pm-card" role="dialog" aria-modal="true" aria-label="Tạo hình nền khóa iPhone">
        <div class="mp-bul-head thc-pm-head">
          <strong>🖼️ Hình nền khóa iPhone (9:19.5)</strong>
          <button type="button" class="thc-pm-close" id="btnCloseWp" aria-label="Đóng">✕</button>
        </div>
        <div class="thc-pm-body">
          <div class="thc-wp-mode-seg" id="thcWpModeSeg">
            <button type="button" class="thc-wp-mode-btn${wpMode === 'tkb' ? ' active' : ''}" data-wp-mode="tkb">📅 Lịch TKB</button>
            <button type="button" class="thc-wp-mode-btn${wpMode === 'baogiang' ? ' active' : ''}" data-wp-mode="baogiang">📋 Báo giảng tuần</button>
          </div>
          <div class="thc-pm-field">
            <label class="thc-pm-lbl" for="selThcWpTeacher">Giáo viên / Lớp học</label>
            <select id="selThcWpTeacher" class="thc-pm-select">
              <optgroup label="Giáo viên">
                ${teaOpts.map((t) => `<option value="${escapeHtml(t.code)}">${escapeHtml(t.label)}</option>`).join('')}
              </optgroup>
              ${(() => {
                const clsOpts = getAllClassesForPicker();
                return clsOpts.length
                  ? `<optgroup label="Lớp học">${clsOpts.map((c) => `<option value="${escapeHtml(c.value)}">${escapeHtml(c.label)}</option>`).join('')}</optgroup>`
                  : '';
              })()}
            </select>
          </div>
          <div id="thcWpBgWeekWrap" class="thc-wp-bg-weeks" style="display:none;"></div>
          <div class="thc-wp-theme-bar" id="thcWpThemeSeg">
            <div class="thc-wp-theme-head">
              <span class="thc-pm-lbl">Chủ đề hình nền</span>
              <span class="thc-wp-theme-name" id="thcWpThemeName">${escapeHtml(curWpThemeObj().label)}</span>
            </div>
            <div class="thc-wp-swatches">
              ${wpThemes.map((t) => `<button type="button" class="thc-wp-swatch${t.id === themeKey ? ' active' : ''}" data-theme="${t.id}" title="${escapeHtml(t.label)}" aria-label="${escapeHtml(t.label)}" style="background:${t.grad};"></button>`).join('')}
            </div>
          </div>
          <div class="thc-wp-preview-stage">
            <div class="thc-wp-phone-frame">
              <img id="thcWpPreviewImg" alt="Xem trước hình nền khóa iPhone" />
              <div class="thc-wp-clock-ghost" aria-hidden="true">
                <div class="thc-wp-clock-date">${escapeHtml(wpClockDateTxt)}</div>
                <div class="thc-wp-clock-time">07:15</div>
              </div>
            </div>
            <div class="thc-wp-hint">Đồng hồ minh họa vị trí trên màn hình khóa (không in vào ảnh xuất ra).</div>
          </div>
        </div>
        <div class="thc-pm-footer">
          <button type="button" class="thc-pm-btn is-teal" id="btnWpShare">📤 Lưu / Chia sẻ</button>
          <button type="button" class="thc-pm-btn is-primary" id="btnWpDownload">⬇️ Tải PNG</button>
          <button type="button" class="thc-pm-btn is-full" id="btnWpDone">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const selTea = backdrop.querySelector('#selThcWpTeacher');
    const imgEl = backdrop.querySelector('#thcWpPreviewImg');
    const clockGhost = backdrop.querySelector('.thc-wp-clock-ghost');
    const themeNameEl = backdrop.querySelector('#thcWpThemeName');
    const bgWeekWrap = backdrop.querySelector('#thcWpBgWeekWrap');
    if (defaultTeacher && Array.from(selTea.options).some((o) => o.value === defaultTeacher)) selTea.value = defaultTeacher;

    const refreshBgWeekChips = () => {
      if (!bgWeekWrap) return;
      if (wpMode !== 'baogiang' || String(selTea.value || '').startsWith(CLASS_PIN_PREFIX)) {
        bgWeekWrap.style.display = 'none';
        bgWeekWrap.innerHTML = '';
        return;
      }
      const infoSel = resolveTeacherEntry(ctx, selTea.value);
      const tRec = findSyncedBaoGiangTeacher(infoSel.code, infoSel.displayName);
      const wks = tRec ? Object.values(tRec.weeks || {}).filter((w) => w && Array.isArray(w.rows) && w.rows.length > 0).sort((a, b) => Number(b.weekNum || 0) - Number(a.weekNum || 0)) : [];
      if (wks.length <= 1) {
        bgWeekWrap.style.display = 'none';
        bgWeekWrap.innerHTML = '';
        selectedBgWeek = wks[0] ? Number(wks[0].weekNum) : null;
        return;
      }
      if (!wks.some((w) => Number(w.weekNum) === Number(selectedBgWeek))) {
        const defW = pickBaoGiangWeek(tRec, new Date()) || wks[0];
        selectedBgWeek = Number(defW.weekNum);
      }
      bgWeekWrap.style.display = 'flex';
      bgWeekWrap.innerHTML = wks.map((w) => `<button type="button" class="thc-wp-wk-chip${Number(w.weekNum) === Number(selectedBgWeek) ? ' active' : ''}" data-wp-bg-wk="${w.weekNum}">Tuần ${w.weekNum}</button>`).join('');
      bgWeekWrap.querySelectorAll('[data-wp-bg-wk]').forEach((wb) => {
        wb.addEventListener('click', () => {
          selectedBgWeek = Number(wb.dataset.wpBgWk);
          renderPreview();
        });
      });
    };

    let curWpDataUrl = '';
    let curWpFile = null;
    const renderPreview = () => {
      refreshBgWeekChips();
      curResult = wpMode === 'baogiang'
        ? createBaoGiangWallpaperCanvas(ctx, selTea.value, themeKey, selectedBgWeek)
        : createLockWallpaperCanvas(ctx, selTea.value, themeKey);
      curWpDataUrl = curResult.canvas.toDataURL('image/png');
      imgEl.src = curWpDataUrl;
      clockGhost.classList.toggle('is-light-bg', themeKey === 'light');
      if (themeNameEl) themeNameEl.textContent = curWpThemeObj().label;
      try {
        const ms = global.__TKB_MOBILE_SAVE__;
        curWpFile = (ms && ms.dataUrlToFileSync)
          ? ms.dataUrlToFileSync(curWpDataUrl, curResult.filename, 'image/png')
          : null;
      } catch (_) { curWpFile = null; }
    };

    const close = () => backdrop.remove();
    backdrop.querySelector('#btnCloseWp')?.addEventListener('click', close);
    backdrop.querySelector('#btnWpDone')?.addEventListener('click', close);
    selTea.addEventListener('change', () => { selectedBgWeek = null; renderPreview(); });
    backdrop.querySelectorAll('#thcWpModeSeg .thc-wp-mode-btn').forEach((mb) => {
      mb.addEventListener('click', () => {
        wpMode = mb.dataset.wpMode === 'baogiang' ? 'baogiang' : 'tkb';
        backdrop.querySelectorAll('#thcWpModeSeg .thc-wp-mode-btn').forEach((x) => x.classList.toggle('active', x === mb));
        renderPreview();
      });
    });
    backdrop.querySelectorAll('#thcWpThemeSeg .thc-wp-swatch').forEach((b) => {
      b.addEventListener('click', () => {
        themeKey = b.dataset.theme || 'default';
        backdrop.querySelectorAll('#thcWpThemeSeg .thc-wp-swatch').forEach((x) => x.classList.toggle('active', x === b));
        renderPreview();
      });
    });

    backdrop.querySelector('#btnWpDownload')?.addEventListener('click', async () => {
      if (!curResult) return;
      const ms = global.__TKB_MOBILE_SAVE__;
      if (ms && ms.isIOS && ms.isIOS()) {
        ms.showIosLongPressImageSheet(curWpDataUrl, curResult.filename, `Hình nền TKB ${curResult.displayName}`, curWpFile);
        return;
      }
      const blob = curWpFile || await new Promise((resolve) => curResult.canvas.toBlob(resolve, 'image/png'));
      if (blob) triggerSafeBlobDownload(blob, curResult.filename, { dataUrl: curWpDataUrl, title: `Hình nền TKB ${curResult.displayName}` });
      if (global.showAppToast) global.showAppToast(`Đã tải ${curResult.filename}`);
    });
    backdrop.querySelector('#btnWpShare')?.addEventListener('click', async () => {
      if (!curResult) return;
      const ms = global.__TKB_MOBILE_SAVE__;
      // Gọi đồng bộ NGAY LẬP TỨC với file đã dựng sẵn (0 await trước navigator.share -> chạy mượt 100% trên iPhone PWA)
      if (curWpFile && ms && typeof ms.shareFileSync === 'function') {
        const st = await ms.shareFileSync(curWpFile, `Hình nền TKB ${curResult.displayName}`);
        if (st === 'shared' || st === 'aborted') return;
        if (ms.isIOS && ms.isIOS()) {
          ms.showIosLongPressImageSheet(curWpDataUrl, curResult.filename, `Hình nền TKB ${curResult.displayName}`, curWpFile);
          return;
        }
        ms.triggerNativeAnchorDownload(curWpFile, curResult.filename);
        return;
      }
      const blob = curWpFile || await new Promise((resolve) => curResult.canvas.toBlob(resolve, 'image/png'));
      if (blob) triggerSafeBlobDownload(blob, curResult.filename, { dataUrl: curWpDataUrl, title: `Hình nền TKB ${curResult.displayName}` });
    });

    renderPreview();
  }

  function wireSessionChangeRefresh() {
    const sel = document.getElementById('selActiveSession');
    if (!sel || sel.dataset.thcWired) return;
    sel.dataset.thcWired = '1';
    sel.addEventListener('change', async () => {
      _userPickedSchedMode = false;
      if (sel.value && global.SessionStore && typeof global.SessionStore.getSession === 'function') {
        try {
          const s = await global.SessionStore.getSession(sel.value);
          if (s) {
            _todaySessionInfo = s;
            _parsedSessionCache = { id: '', ctx: null };
          }
        } catch (_) {}
      }
      setTimeout(renderHomeCard, 120);
      setTimeout(renderHomeCard, 500);
    });
  }

  function init() {
    injectGradeChips();
    wireSessionChangeRefresh();
    // Chờ đọc xong phiên TKB trong máy (~30-80ms) mới vẽ lần đầu để không bị hiện thiếu rồi giật nở ra
    let initialRendered = false;
    const bootFallbackTimer = setTimeout(() => {
      if (!initialRendered) {
        initialRendered = true;
        renderHomeCard();
      }
    }, 260);
    refreshFallbackCounts().then(() => {
      clearTimeout(bootFallbackTimer);
      initialRendered = true;
      renderHomeCard();
    });
    setTimeout(checkHomeTiendoHintAsync, 900);
    setTimeout(() => {
      wireSessionChangeRefresh();
      refreshFallbackCounts().then(() => scheduleHomeCardRender(60));
    }, 650);
    setTimeout(() => {
      wireSessionChangeRefresh();
      refreshFallbackCounts().then(() => scheduleHomeCardRender(60));
    }, 1600);
    const refreshIfIdle = () => {
      const ae = document.activeElement;
      if (_todoAdding || (ae && ae.id === 'inpThcQuickNote')) return;
      scheduleHomeCardRender(50);
    };
    setInterval(refreshIfIdle, 15000);
    // Tự cập nhật tức thì giờ/tiết thực khi mở lại app từ nền trên iPhone / mở lại cửa sổ PC sau Sleep
    let lastResumeTs = 0;
    const onAppResume = () => {
      if (document.visibilityState === 'hidden') return;
      const nowTs = Date.now();
      if (nowTs - lastResumeTs < 1500) return;
      lastResumeTs = nowTs;
      refreshIfIdle();
      try { global.dispatchEvent(new CustomEvent('tkb:app-resume')); } catch (_) {}
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') onAppResume();
    });
    global.addEventListener('pageshow', onAppResume);
    global.addEventListener('focus', onAppResume);
    global.addEventListener('storage', (e) => {
      if (e && (e.key === PERIOD_TIMES_STORAGE_KEY || e.key === QUICK_NOTES_KEY || e.key === WEEKLY_DUTY_KEY || e.key === SYNCED_BAOGIANG_KEY || e.key === 'tkb_tool_schedules_v2' || e.key === 'tkb_tool_drafts_v1' || e.key === PROC_KEY_TKB || e.key === PROC_KEY_INDEP)) {
        renderHomeCard();
      }
    });
    let _lastWasPcWide = global.innerWidth > 900;
    let _resizeTimer = null;
    global.addEventListener('resize', () => {
      clearTimeout(_resizeTimer);
      _resizeTimer = setTimeout(() => {
        const nowPcWide = global.innerWidth > 900;
        if (nowPcWide !== _lastWasPcWide) {
          _lastWasPcWide = nowPcWide;
          ensureTodayCardMounted();
          if (!nowPcWide) {
            const pcSec = document.getElementById('pcTodaySection');
            if (pcSec && pcSec.style.display !== 'none') {
              const dataBtn = document.querySelector('.main-nav-tab[data-main-tab="data"]');
              if (dataBtn) dataBtn.click();
            }
          }
          renderHomeCard();
        }
      }, 150);
    });
    setTimeout(injectTodayMenuItem, 120);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.TodaySummary = {
    open,
    close,
    openPinPicker: openMultiTeacherPinPicker,
    openBaoGiang: openTeacherBaoGiangModal,
    hasBaoGiang: (code, disp) => Boolean(findSyncedBaoGiangTeacher(code, disp)),
    refreshHomeCard: renderHomeCard,
    refresh: renderHomeCard,
    openDailyBulletin: openDailyBulletinModal,
    openClassNotesModal,
    openIcsExportModal,
    openWallpaperModal,
    getSwitchableTodaySession,
    switchToSessionById,
    pickInitialSessionId: (list) => {
      const p = pickSessionForToday(list);
      return p ? p.id : '';
    },
    getFutureTkbInfo,
    shouldIgnoreSubForFutureTkb
  };
})(window);
