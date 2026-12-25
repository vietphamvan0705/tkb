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
  let _autoSelectedOnce = false;

  function parseEffDate(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    let m = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return null;
  }

  function pickSessionForToday(list) {
    if (!Array.isArray(list) || !list.length) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const withDate = list
      .map((s) => {
        const d = parseEffDate(s && s.effectiveDate);
        return { s, ts: d ? d.getTime() : null };
      })
      .filter((x) => x.ts !== null);

    // Ưu tiên phiên có ngày áp dụng MỚI NHẤT nhưng <= hôm nay
    const activePast = withDate.filter((x) => x.ts <= today).sort((a, b) => b.ts - a.ts);
    if (activePast.length) return activePast[0].s;

    // Nếu tất cả đều ở tương lai -> lấy phiên sắp áp dụng gần nhất
    const future = withDate.sort((a, b) => a.ts - b.ts);
    if (future.length) return future[0].s;

    return list[0];
  }

  async function refreshFallbackCounts() {
    try {
      if (global.SessionStore && typeof global.SessionStore.listSessions === 'function') {
        const list = await global.SessionStore.listSessions();
        if (Array.isArray(list) && list.length > 0) {
          const pick = pickSessionForToday(list);
          if (pick) {
            _todaySessionInfo = pick;
            _fallbackCounts = {
              classes: String(pick.classCount || 0),
              teachers: String(pick.teacherCount || 0)
            };
            // Tự chọn đúng phiên theo ngày thực tế 1 lần khi mở app (giữ nguyên tab đang mở)
            const sel = document.getElementById('selActiveSession');
            if (!_autoSelectedOnce && sel && !sel.value) {
              const hasOpt = Array.from(sel.options).some((o) => o.value === pick.id);
              if (hasOpt) {
                _autoSelectedOnce = true;
                sel.value = pick.id;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
              }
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
    try {
      const rawStore = localStorage.getItem('tkb_tool_schedules_v2');
      if (rawStore) {
        const subStore = JSON.parse(rawStore);
        const activeItem = subStore && subStore.activeId && subStore.items ? subStore.items[subStore.activeId] : null;
        if (activeItem) {
          if (Array.isArray(activeItem.versions) && activeItem.versions.length) {
            const mode = activeItem.lastVersionMode || '';
            if (mode !== 'original') {
              const hitV = mode && mode !== 'combined'
                ? activeItem.versions.find((v) => v && v.id === mode)
                : null;
              if (hitV) {
                if (Array.isArray(hitV.plan)) plan = hitV.plan.slice();
                if (Array.isArray(hitV.absences)) absences = hitV.absences.slice();
                sourceLabel = hitV.name || '';
              } else {
                activeItem.versions.forEach((v) => {
                  if (v && Array.isArray(v.plan)) plan.push(...v.plan);
                  if (v && Array.isArray(v.absences)) absences.push(...v.absences);
                });
                sourceLabel = 'Tổng hợp';
              }
            }
          } else {
            if (Array.isArray(activeItem.plan)) plan = activeItem.plan.slice();
            if (Array.isArray(activeItem.absences)) absences = activeItem.absences.slice();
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
          summary = `Dạy thay ${act.className || ''} (${act.session || ''} T${act.period || ''}): ${act.toTeacher || ''} thay ${act.fromTeacher || ''}`;
        } else if (act.type === 'add') {
          summary = `Dạy bù ${act.className || ''} (${act.session || ''} T${act.period || ''}): ${act.toTeacher || ''}`;
        } else {
          summary = `${act.className || 'Toàn trường'} — ${act.type}`;
        }
      }
      const sessOrder = act && act.session === 'Chiều' ? 1 : 0;
      const periodOrder = act && act.period ? Number(act.period) : (act && act.a && act.a.period ? Number(act.a.period) : 0);
      todayItems.push({ summary, sessOrder, periodOrder, type: (act && act.type) || 'other' });
    });
    todayItems.sort((a, b) => (a.sessOrder - b.sessOrder) || (a.periodOrder - b.periodOrder));

    const todayAbsences = absences.filter((ab) => ab && matchDay(ab.day));
    return { todayKey, items: todayItems, absences: todayAbsences, totalAllWeek: plan.length, sourceLabel };
  }

  function countObsLogs() {
    const badge = document.getElementById('obsSubtabCountBadge');
    const n = parseInt((badge && badge.textContent) || '0', 10);
    return isNaN(n) ? 0 : n;
  }

  function detectCurrentSlotLabel() {
    const now = new Date();
    const dow = now.getDay();
    const dayName = DAY_NAMES[dow] || '';
    const mins = now.getHours() * 60 + now.getMinutes();
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('vi-VN');

    if (dow === 0) {
      return {
        dayName, timeStr, dateStr,
        session: 'Nghỉ', period: '',
        badgeText: 'Chủ Nhật',
        countdownText: '☀️ Chủ Nhật — Nghỉ học',
        countdownTone: 'off'
      };
    }

    const cfg = loadPeriodTimesCfg();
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

    // 1) Kiểm tra có đang nằm trong 1 tiết học không
    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i];
      if (mins >= sl.start && mins < sl.end) {
        const rem = sl.end - mins;
        return {
          dayName, timeStr, dateStr,
          session: sl.session,
          period: sl.period,
          badgeText: `${sl.session} • ${sl.period}`,
          countdownText: `🔔 Đang ${sl.period} ${sl.session} • Còn ${formatDurationVi(rem)} hết tiết (${minsToHmStr(sl.end)})`,
          countdownTone: 'live'
        };
      }
    }

    // 2) Đang trước 1 tiết sắp diễn ra (trước giờ vào, ra chơi, hoặc nghỉ trưa)
    const nextSl = slots.find((sl) => mins < sl.start);
    if (nextSl) {
      const wait = nextSl.start - mins;
      if (mins >= lunchS && mins < lunchE) {
        return {
          dayName, timeStr, dateStr,
          session: 'Nghỉ trưa', period: '',
          badgeText: 'Nghỉ trưa',
          countdownText: `🍜 Nghỉ trưa • ${formatDurationVi(wait)} nữa vào ${nextSl.period} ${nextSl.session} (${minsToHmStr(nextSl.start)})`,
          countdownTone: 'break'
        };
      }
      const firstMorning = slots[0];
      if (firstMorning && mins < firstMorning.start) {
        return {
          dayName, timeStr, dateStr,
          session: 'Chưa vào giờ', period: '',
          badgeText: 'Sắp vào tiết',
          countdownText: `🌅 ${formatDurationVi(wait)} nữa vào ${nextSl.period} ${nextSl.session} (${minsToHmStr(nextSl.start)})`,
          countdownTone: 'soon'
        };
      }
      return {
        dayName, timeStr, dateStr,
        session: 'Ra chơi', period: '',
        badgeText: 'Ra chơi',
        countdownText: `☕ Ra chơi • ${formatDurationVi(wait)} nữa vào ${nextSl.period} ${nextSl.session} (${minsToHmStr(nextSl.start)})`,
        countdownTone: 'soon'
      };
    }

    // 3) Sau tiết cuối ngày
    return {
      dayName, timeStr, dateStr,
      session: 'Ngoài giờ', period: '',
      badgeText: 'Ngoài giờ',
      countdownText: `🌙 Đã hết giờ học hôm nay • Hẹn ngày mai ${cfg.morning[0] || '07:15'}`,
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
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) close();
    });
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
        <button type="button" class="btn btn-sm btn-soft" style="flex:1;justify-content:center;font-weight:800;" id="btnTodayNotes">📌 Ghi chú tuần</button>
      </div>
    `;

    body.querySelectorAll('[data-tq-tab]').forEach((b) => {
      b.addEventListener('click', () => goTab(b.dataset.tqTab));
    });
    body.querySelector('#btnTodayNotes').addEventListener('click', () => {
      close();
      document.getElementById('btnQuickNotes')?.click();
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
  const QUICK_NOTES_KEY = 'fet_quick_notes_v1';
  const WEEKLY_DUTY_KEY = 'fet_weekly_duty_v1';
  const PROC_KEY_TKB = 'fet_proctoring_state_v1';
  const PROC_KEY_INDEP = 'fet_proctoring_indep_v1';
  let _parsedSessionCache = { id: '', ctx: null };
  let _pinPickerEl = null;
  let _homeScopeMode = null; // 'personal' | 'school'
  let _schedViewMode = 'today'; // 'today' | 'tomorrow' | 'week'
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
    const s = String(txt || '').trim();
    if (!s) return null;
    // Ưu tiên cụm "(Từ dd/mm/yyyy)" hoặc "dd/mm/yyyy" rõ ràng
    let m = s.match(/(?:từ|ap dung|áp dụng)[^0-9]{0,8}(\d{1,2})[.\-/](\d{1,2})[.\-/](20\d{2})/i);
    if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    m = s.match(/(20\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    m = s.match(/(\d{1,2})[.\-/](\d{1,2})[.\-/](20\d{2})/);
    if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return null;
  }

  function parseSessionEffDate() {
    // 1) Đọc trực tiếp từ phiên đang chọn trên thanh Topbar (luôn đúng tức thì khi đổi phiên)
    const sel = document.getElementById('selActiveSession');
    if (sel && sel.selectedIndex >= 0 && sel.options[sel.selectedIndex]) {
      const dSel = extractDateFromText(sel.options[sel.selectedIndex].textContent);
      if (dSel) return dSel;
    }
    // 2) Đọc từ state của app chính (settings.effectiveDate / loadedFileName)
    const bridge = global.__TKB_APP_BRIDGE__;
    const st = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
    if (st) {
      if (st.settings && st.settings.effectiveDate) {
        const dSt = extractDateFromText(st.settings.effectiveDate);
        if (dSt) return dSt;
      }
      if (st.loadedFileName) {
        const dFn = extractDateFromText(st.loadedFileName);
        if (dFn) return dFn;
      }
    }
    // 3) Fallback từ _todaySessionInfo
    const rawEff = _todaySessionInfo && _todaySessionInfo.effectiveDate;
    if (rawEff) {
      const d = extractDateFromText(rawEff);
      if (d) return d;
    }
    return extractDateFromText(_todaySessionInfo && _todaySessionInfo.name);
  }

  function getDayRelationInWeek(d, now) {
    // d: 1 (Thứ 2) .. 6 (Thứ 7)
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

  function buildTeacherDaySchedule(ctx, pinKey, dow, currentSlot, dayRel) {
    // dayRel: 'past' | 'today' | 'future' (hỗ trợ cả boolean true='today', false='future')
    const rel = dayRel === true ? 'today' : (dayRel === false ? 'future' : (dayRel || 'future'));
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
    const adjInfo = typeof global.getSubstituteAdjustedTeacherCells === 'function'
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

  function getClassDayAlerts(info, targetDow) {
    const alerts = [];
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

  function buildClassDaySchedule(ctx, classCode, dow, currentSlot, dayRel) {
    const rel = dayRel === true ? 'today' : (dayRel === false ? 'future' : (dayRel || 'future'));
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
    const adjInfo = typeof global.getSubstituteAdjustedTeacherCells === 'function'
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

  function getUpcomingExamSlots() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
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
          const isToday = sameCalendarDay(d, today);
          const isTomorrow = sameCalendarDay(d, tomorrow);
          if (!isToday && !isTomorrow) return;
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
          out.push({
            slot,
            state: st,
            asg,
            isToday,
            isTomorrow,
            title: slot.subject || slot.name || 'Buổi thi',
            session: slot.session || '',
            timeRange,
            roomCnt
          });
        });
      } catch (_) {}
    });
    out.sort((a, b) => (a.isToday === b.isToday ? 0 : (a.isToday ? -1 : 1)));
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

  function getTeacherDayAlerts(info, targetDate, targetDow) {
    const alerts = [];
    const dayKey = SUB_DAY_KEY_BY_DOW[targetDow] || '';
    if (dayKey) {
      const { plan, absences } = loadActiveSubPlanAndAbsences();
      absences.forEach((ab) => {
        if (!ab || String(ab.day || '').trim().toUpperCase() !== dayKey) return;
        if (namesMatchTeacher(ab.teacher, info)) {
          alerts.push({ cls: 'is-abs', text: `⚠️ Báo nghỉ${ab.session ? ` (${ab.session})` : ''}` });
        }
      });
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
          checkRoomsObj(asg.rooms, '');
          if (Array.isArray(asg.subExams)) {
            asg.subExams.forEach((se, idx) => checkRoomsObj(se && se.rooms, se && se.subject ? se.subject : `Ca ${idx + 1}`));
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

  function renderMyPinnedSchedulesHtml(pinnedList, currentSlot) {
    if (!pinnedList.length) {
      return `<div class="thc-my-empty">Chưa ghim GV / Lớp — bấm <strong>+ Chọn GV / Lớp</strong> để xem nhanh lịch hôm nay, ngày mai &amp; cả tuần.</div>`;
    }
    const ctx = getActiveTimetableContext();
    if (!ctx) {
      return `<div class="thc-my-empty">Chưa có dữ liệu TKB — hãy chọn hoặc đồng bộ phiên TKB trước.</div>`;
    }

    const now = new Date();
    const isWeekView = _schedViewMode === 'week';
    const isTodayView = _schedViewMode === 'today';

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
          const subjCls = getSubjectColorClass(it.colorSubj || it.subjText);
          const chgCls = it.changeTag ? ' is-sub-changed' : '';
          const chgBadge = it.changeTag ? `<span class="thc-cell-chg" aria-label="${escapeHtml(it.changeTag)}">🔄</span>` : '';
          const subjDisp = isClassItem ? (it.subjText || '—') : formatCompactSubj(it.subjText);
          const dataAttr = (isClassItem && it.primaryTeacher)
            ? `data-open-tea="${escapeHtml(it.primaryTeacher)}"`
            : `data-open-cls="${escapeHtml(it.primaryClass || '')}"`;
          const tip = `${weekDayTag ? weekDayTag + ' • ' : ''}T${p} (${it.startHm}) • ${it.text}${it.changeTag ? ` [${it.changeTag}]` : ''} — Bấm xem TKB`;
          cellsHtml.push(
            `<button type="button" class="thc-cell is-busy ${subjCls}${stCls}${chgCls}" ${dataAttr} title="${escapeHtml(tip)}">` +
              chgBadge +
              `<strong class="thc-cell-cls">${escapeHtml(it.clsText)}</strong>` +
              `<span class="thc-cell-subj">${escapeHtml(subjDisp)}</span>` +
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
            ? buildClassDaySchedule(ctx, parsed.code, d, isRowToday ? currentSlot : null, dayRel)
            : buildTeacherDaySchedule(ctx, parsed.code, d, isRowToday ? currentSlot : null, dayRel);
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
          if (doneWeek >= totalWeek) cntText = `✓ Xong ${totalWeek}/${totalWeek}`;
          else if (doneWeek > 0) cntText = `${isCls ? 'Đã học' : 'Đã dạy'} ${doneWeek}/${totalWeek}t`;
          else cntText = `${totalWeek} tiết/tuần`;
        }
        const headBtn = isCls
          ? `<button type="button" class="thc-my-name-btn is-class" data-open-cls="${escapeHtml(info.code)}" title="Bấm xem nhanh TKB lớp">🏫 Lớp ${escapeHtml(info.displayName)} ›</button>`
          : `<button type="button" class="thc-my-name-btn" data-open-tea="${escapeHtml(info.code)}" title="Bấm xem nhanh TKB giáo viên">${escapeHtml(info.displayName)} ›</button>`;
        return `
          <div class="thc-my-item${isCls ? ' is-class-item' : ''}">
            <div class="thc-my-item-head">
              ${headBtn}
              <span class="thc-my-cnt ${totalWeek > 0 ? 'has' : ''}">${escapeHtml(cntText)}</span>
              <button type="button" class="thc-my-unpin" data-unpin-key="${escapeHtml(pinKey)}" aria-label="Bỏ ghim">✕</button>
            </div>
            ${bodyHtml}
          </div>
        `;
      }).join('');

      const legendHtml = anyHasClasses
        ? `<div class="thc-grid-legend"><span><i class="thc-leg-dot now"></i>Đang học/dạy</span><span><i class="thc-leg-dot next"></i>Sắp tới</span><span><i class="thc-leg-dot past"></i>✓ Đã xong</span></div>`
        : '';
      return `<div class="thc-my-list">${itemsHtml}</div>${legendHtml}`;
    }

    // Chế độ Hôm nay / Ngày mai
    const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (_schedViewMode === 'tomorrow' ? 1 : 0));
    const dow = targetDate.getDay();
    const dayPrefix = _schedViewMode === 'tomorrow' ? 'Ngày mai' : 'Hôm nay';
    if (dow === 0) {
      return `<div class="thc-my-empty">${dayPrefix} (Chủ Nhật) — không có tiết học chính khóa.</div>`;
    }

    const effRel = isTodayView ? getDayRelationInWeek(dow, now) : 'future';
    const slotForHighlight = effRel === 'today' ? currentSlot : null;
    let anyHasClasses = false;
    const itemsHtml = pinnedList.map((pinKey) => {
      const parsed = parsePinKey(pinKey);
      const isCls = parsed.kind === 'class';
      const sch = isCls
        ? buildClassDaySchedule(ctx, parsed.code, dow, slotForHighlight, effRel)
        : buildTeacherDaySchedule(ctx, parsed.code, dow, slotForHighlight, effRel);
      if (sch.total > 0) anyHasClasses = true;
      const alerts = isCls
        ? getClassDayAlerts({ code: sch.code, displayName: sch.displayName }, dow)
        : getTeacherDayAlerts({ code: sch.code, displayName: sch.displayName }, targetDate, dow);
      const alertsHtml = alerts.length
        ? `<div class="thc-my-alerts">${alerts.map((al) => `<span class="thc-my-alert ${al.cls}">${escapeHtml(al.text)}</span>`).join('')}</div>`
        : '';
      const bodyHtml = sch.total > 0
        ? `<div class="thc-grid-wrap">${renderColsHeader(false)}${renderGridRow(false, sch.sangMap, sch.sang, '', false, isCls)}${renderGridRow(true, sch.chieuMap, sch.chieu, '', false, isCls)}</div>`
        : `<div class="thc-my-none">${dayPrefix} (${DAY_NAMES[dow]}) không có tiết ${isCls ? 'học' : 'dạy'}.</div>`;
      const headBtn = isCls
        ? `<button type="button" class="thc-my-name-btn is-class" data-open-cls="${escapeHtml(sch.code)}" title="Bấm xem nhanh TKB lớp">🏫 Lớp ${escapeHtml(sch.displayName)} ›</button>`
        : `<button type="button" class="thc-my-name-btn" data-open-tea="${escapeHtml(sch.code)}" title="Bấm xem nhanh TKB giáo viên">${escapeHtml(sch.displayName)} ›</button>`;
      return `
        <div class="thc-my-item${isCls ? ' is-class-item' : ''}">
          <div class="thc-my-item-head">
            ${headBtn}
            <span class="thc-my-cnt ${sch.total > 0 ? 'has' : ''}">${sch.total > 0 ? `${sch.total} tiết` : 'Trống'}</span>
            <button type="button" class="thc-my-unpin" data-unpin-key="${escapeHtml(pinKey)}" aria-label="Bỏ ghim">✕</button>
          </div>
          ${alertsHtml}
          ${bodyHtml}
        </div>
      `;
    }).join('');

    return `<div class="thc-my-list">${itemsHtml}</div>`;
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
      wrap.addEventListener('click', (e) => { if (e.target === wrap) closePinPicker(); });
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

  function renderHomeCard() {
    const heroContainer = document.querySelector('#heroLanding .hero-container');
    if (!heroContainer) return;
    let card = document.getElementById('todayHomeCard');
    if (!card) {
      card = document.createElement('div');
      card.id = 'todayHomeCard';
      card.className = 'today-home-card';
      heroContainer.prepend(card);
    }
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
          const absLine = tmr.dayAbsences.length
            ? `<div class="thc-tmr-line is-abs">🗓️ Báo nghỉ (${tmr.dayAbsences.length}): ${escapeHtml(tmr.dayAbsences.slice(0, 4).map(fmtTmrAbs).join('; '))}${tmr.dayAbsences.length > 4 ? ` (+${tmr.dayAbsences.length - 4})` : ''}</div>`
            : '';
          const subLine = tmr.dayChanges.length
            ? `🔄 <strong>${tmr.dayChanges.length} tiết</strong> dạy thay / học bù / đổi lịch`
            : '🔄 Chưa có phân công dạy thay / học bù';
          const examLines = tmr.dayExams.length
            ? tmr.dayExams.map((ex) => `<div class="thc-tmr-line is-exam">📝 ${escapeHtml(ex)}</div>`).join('')
            : '';
          const extraParts = [];
          if (tmr.dayObs && tmr.dayObs.length) extraParts.push(`🎯 ${tmr.dayObs.length} tiết dự giờ`);
          if (tmr.dayNotes && tmr.dayNotes.length) extraParts.push(`📌 ${tmr.dayNotes.length} việc nhắc`);
          const extraLine = extraParts.length
            ? `<div class="thc-tmr-line">${escapeHtml(extraParts.join(' • '))}</div>`
            : '';
          tomorrowPrepHtml = `
            <div class="thc-card thc-tmr-box" id="thcTomorrowPrepBox">
              <div class="thc-sec-head is-tomorrow">
                <span class="thc-sec-title">🌅 Chuẩn bị Ngày mai (${escapeHtml(tmr.dayLabel)}, ${escapeHtml(tmr.dateStr.slice(0, 5))})</span>
              </div>
              <div class="thc-sec-body">
                <div class="thc-tmr-lines">
                  <div class="thc-tmr-line">${dutyLine}</div>
                  ${absLine}
                  <div class="thc-tmr-line">${subLine}</div>
                  ${examLines}
                  ${extraLine}
                </div>
                <div class="thc-tmr-actions">
                  <button type="button" class="thc-tmr-btn is-sched" id="btnThcTmrMySched">📅 Lịch cá nhân</button>
                  <button type="button" class="thc-tmr-btn is-bul" id="btnThcTmrBulletin">📰 Bản tin mai ›</button>
                </div>
              </div>
            </div>
          `;
        }
      }
    } catch (_) {}

    // Lịch thi: chỉ hiện mục Hôm nay (hoặc Ngày mai khi chưa hiện thẻ Chuẩn bị Ngày mai để tránh lặp 2 lần)
    const upcomingExams = getUpcomingExamSlots().filter((e) => e.isToday || !hasTomorrowPrep);
    const hasTodayExam = upcomingExams.some((e) => e.isToday);
    const examRowHtml = upcomingExams.length
      ? `<div class="thc-ops-row thc-ops-exam ${hasTodayExam ? 'is-today' : ''}">
          <div class="thc-ops-row-head">
            <span class="thc-ops-lbl">${hasTodayExam ? '🔴 Lịch thi HÔM NAY' : '🗓️ Lịch thi NGÀY MAI'} (${upcomingExams.length} buổi)</span>
            <button type="button" class="thc-link-pill is-exam" id="btnThcOpenExamRooms">Xem phòng ›</button>
          </div>
          <div class="thc-ops-exam-list">
            ${upcomingExams.slice(0, 2).map((ex) => {
              const meta = [ex.session, ex.timeRange, ex.roomCnt ? `${ex.roomCnt} phòng` : ''].filter(Boolean).join(' • ');
              return `<div class="thc-ops-subline"><strong>${escapeHtml(ex.title)}</strong>${meta ? ` <span>(${escapeHtml(meta)})</span>` : ''}</div>`;
            }).join('')}
          </div>
        </div>`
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
          <div class="thc-ops-row">
            <div class="thc-duty-main">
              <span class="thc-duty-line1">${escapeHtml(line1)}</span>
              <span class="thc-duty-line3">${escapeHtml(subParts.join(' • '))}</span>
            </div>
            <div class="thc-duty-actions">
              <button type="button" class="thc-duty-act-btn is-now" id="btnThcDutyNow">🕒 Tiết này ›</button>
              <button type="button" class="thc-duty-act-btn is-next" id="btnThcDutyNext" data-duty-day="${ns.colIdx}" data-duty-sess="${ns.sessIdx}" data-duty-period="${ns.periodIdx}">⏭️ Tiết tới (${escapeHtml(ns.sessLabel)} T${ns.periodNum}) ›</button>
            </div>
          </div>
        `;
      } else {
        dutyRowHtml = `
          <div class="thc-ops-row thc-ops-inline" id="btnThcLiveDuty" role="button" tabindex="0">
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
    let personalTodayTotal = 0;
    try {
      const ctxHome = getActiveTimetableContext();
      const todayDow = new Date().getDay();
      if (ctxHome && todayDow >= 1 && todayDow <= 6 && pinnedList.length) {
        pinnedList.forEach((pinKey) => {
          const parsed = parsePinKey(pinKey);
          const sch = parsed.kind === 'class'
            ? buildClassDaySchedule(ctxHome, parsed.code, todayDow, null, 0)
            : buildTeacherDaySchedule(ctxHome, parsed.code, todayDow, null, 0);
          if (sch && sch.total > 0) personalTodayTotal += sch.total;
        });
      }
    } catch (_) {}

    const mySchedHtml = `
      <div class="thc-card thc-my-box is-scope-pane">
        <div class="thc-sec-body">
          <div class="thc-personal-bar">
            <div class="thc-day-seg" role="tablist" aria-label="Chọn phạm vi lịch cá nhân">
              <button type="button" class="thc-day-btn ${_schedViewMode === 'today' ? 'active' : ''}" data-thc-mode="today">Hôm nay</button>
              <button type="button" class="thc-day-btn ${_schedViewMode === 'tomorrow' ? 'active' : ''}" data-thc-mode="tomorrow">Ngày mai</button>
              <button type="button" class="thc-day-btn ${_schedViewMode === 'week' ? 'active' : ''}" data-thc-mode="week">Cả tuần</button>
            </div>
            <button type="button" class="thc-my-pin-btn" id="btnThcPinTeacher">${pinnedList.length ? `+ Chọn (${pinnedList.length})` : '+ Chọn'}</button>
          </div>
          ${renderMyPinnedSchedulesHtml(pinnedList, slot)}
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
    const todoCardHtml = (pendingNotes.length > 0 || _todoAdding)
      ? `<div class="thc-card thc-todo-card">
          <div class="thc-sec-head is-todo">
            <span class="thc-sec-title">📌 Việc cần làm (${pendingNotes.length})</span>
            <div class="thc-inline-pills">
              ${hasMoreTodo ? `<button type="button" class="thc-link-pill" id="btnThcTodoToggle">${_todoExpanded ? 'Thu gọn ▴' : `Tất cả (${pendingNotes.length}) ▾`}</button>` : ''}
              <button type="button" class="thc-link-pill" id="btnThcTodoAdd">${_todoAdding ? 'Đóng' : '+ Thêm'}</button>
              <button type="button" class="thc-link-pill" id="btnThcTodoOpenAll">Sổ ›</button>
            </div>
          </div>
          <div class="thc-sec-body">
            ${todoAddHtml}
            ${todoListHtml}
          </div>
        </div>`
      : '';

    // Dạy thay hôm nay (siêu gọn 1 dòng khi không có tiết, xổ gọn khi có biến động)
    const todaySub = getTodaySubstitutesData();
    const totalSubToday = todaySub.items.length;
    const maxPreview = 2;
    const visibleSubs = _subExpanded ? todaySub.items : todaySub.items.slice(0, maxPreview);
    const hasMoreSubs = totalSubToday > maxPreview;
    const absNote = todaySub.absences.length
      ? `<div class="thc-sub-abs">🗓️ Báo nghỉ (${todaySub.absences.length}): ${todaySub.absences.map((a) => escapeHtml(`${fmtHomeTea(a.teacher)} (${a.session || ''})`)).join(', ')}</div>`
      : '';
    const subRowHtml = (totalSubToday > 0 || todaySub.absences.length > 0)
      ? `<div class="thc-ops-row">
          <div class="thc-ops-row-head">
            <span class="thc-ops-lbl is-sub">🔄 Dạy thay hôm nay <strong>(${totalSubToday})</strong></span>
            <div class="thc-inline-pills">
              ${hasMoreSubs ? `<button type="button" class="thc-link-pill is-sub" id="btnThcSubToggle">${_subExpanded ? 'Thu gọn ▴' : `Xem hết (${totalSubToday}) ▾`}</button>` : ''}
              <button type="button" class="thc-link-pill is-sub" id="btnThcOpenSub">Mở tab ›</button>
            </div>
          </div>
          ${absNote}
          ${totalSubToday > 0 ? `<div class="thc-sub-list">${visibleSubs.map((it) => `<div class="thc-sub-item">${escapeHtml(it.summary)}</div>`).join('')}</div>` : ''}
        </div>`
      : `<div class="thc-ops-row thc-ops-inline">
          <div class="thc-duty-main">
            <span class="thc-ops-lbl-muted">🔄 Dạy thay hôm nay</span>
            <span class="thc-duty-line3">${todaySub.totalAllWeek > 0 ? `Chưa có tiết hôm nay (cả tuần: ${todaySub.totalAllWeek})` : 'Chưa có biến động hôm nay'}</span>
          </div>
          <button type="button" class="thc-link-pill" id="btnThcOpenSub">Mở ›</button>
        </div>`;

    const actionAlertsHtml = buildHomeActionAlertsHtml();
    const alertsRowHtml = actionAlertsHtml
      ? `<div class="thc-ops-row thc-ops-alerts">${actionAlertsHtml}</div>`
      : '';

    const alertCnt = actionAlertsHtml ? (actionAlertsHtml.match(/class="thc-alert-row/g) || []).length : 0;
    const schoolUrgentCount = alertCnt + (hasTodayExam ? 1 : 0) + ((totalSubToday > 0 || todaySub.absences.length > 0) ? 1 : 0);

    const personalBadgeHtml = personalTodayTotal > 0
      ? `<span class="thc-scope-badge is-personal">${personalTodayTotal} tiết</span>`
      : '';
    const schoolBadgeHtml = schoolUrgentCount > 0
      ? `<span class="thc-scope-badge is-urgent">${schoolUrgentCount}</span>`
      : '';

    const heroTopZoneHtml = `
      <div class="thc-top-zone">
        <div class="thc-hero-banner tone-${countdownTone}">
          <div class="thc-hero-top">
            <div class="thc-hero-left">
              <div class="thc-hero-date">${escapeHtml(slot.dayName)}, ${escapeHtml(slot.dateStr)} • ${escapeHtml(slot.timeStr)}</div>
              <div class="thc-hero-status">${escapeHtml(countdownText)}</div>
            </div>
            <button type="button" class="thc-hero-bul-btn" id="btnThcDailyBulletin">📰 Bản tin</button>
          </div>
        </div>
        <div class="thc-scope-bar" role="tablist" aria-label="Chọn khu vực trang Hôm nay">
          <button type="button" class="thc-scope-btn is-personal ${activeScope === 'personal' ? 'active' : ''}" data-thc-scope="personal" aria-selected="${activeScope === 'personal' ? 'true' : 'false'}">
            <span>⭐ Cá nhân</span>${personalBadgeHtml}
          </button>
          <button type="button" class="thc-scope-btn is-school ${activeScope === 'school' ? 'active' : ''}" data-thc-scope="school" aria-selected="${activeScope === 'school' ? 'true' : 'false'}">
            <span>🏫 Toàn trường</span>${schoolBadgeHtml}
          </button>
        </div>
      </div>
    `;

    const schoolSearchHtml = `
      <button type="button" class="thc-quick-lookup-btn" id="btnThcQuickLookup">
        <span class="thc-ql-txt">🔍 Tìm nhanh GV / Lớp...</span>
        <span class="thc-ql-chev">›</span>
      </button>
    `;

    const schoolOpsCardHtml = `
      <div class="thc-card thc-ops-card">
        <div class="thc-sec-head is-school">
          <span class="thc-sec-title">📋 Điều hành hôm nay</span>
        </div>
        <div class="thc-ops-body">
          ${alertsRowHtml}
          ${examRowHtml}
          ${dutyRowHtml}
          ${subRowHtml}
        </div>
      </div>
    `;

    const footMetaHtml = `
      <div class="thc-foot-meta">${counts.classes} lớp • ${counts.teachers} GV • ${obsCount} lượt dự giờ • ${subCount} phương án dạy thay</div>
    `;

    const paneBodyHtml = activeScope === 'personal'
      ? `${mySchedHtml}${todoCardHtml}`
      : `${schoolSearchHtml}${schoolOpsCardHtml}${tomorrowPrepHtml}${footMetaHtml}`;

    card.innerHTML = `
      ${heroTopZoneHtml}
      ${paneBodyHtml}
    `;
    card.querySelectorAll('.thc-scope-btn[data-thc-scope]').forEach((sBtn) => {
      sBtn.addEventListener('click', () => {
        const nextScope = sBtn.dataset.thcScope === 'personal' ? 'personal' : 'school';
        if (nextScope !== activeScope) {
          setHomeScopeMode(nextScope);
          renderHomeCard();
        }
      });
    });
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
    const tmrBulBtn = card.querySelector('#btnThcTmrBulletin');
    if (tmrBulBtn) {
      tmrBulBtn.addEventListener('click', () => openDailyBulletinModal(1));
    }
    const tmrSchedBtn = card.querySelector('#btnThcTmrMySched');
    if (tmrSchedBtn) {
      tmrSchedBtn.addEventListener('click', () => {
        setHomeScopeMode('personal');
        _schedViewMode = 'tomorrow';
        renderHomeCard();
        setTimeout(() => {
          document.querySelector('#todayHomeCard .thc-my-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 50);
      });
    }
    const openExamRoomsBtn = card.querySelector('#btnThcOpenExamRooms');
    if (openExamRoomsBtn) {
      openExamRoomsBtn.addEventListener('click', () => {
        if (global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('rooms');
        }
      });
    }
    const liveDutyBtn = card.querySelector('#btnThcLiveDuty');
    if (liveDutyBtn) liveDutyBtn.addEventListener('click', () => {
      if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openDutySlot === 'function') {
        global.__TKB_APP_BRIDGE__.openDutySlot(null, null, null);
      } else {
        goTab('audit');
      }
    });
    const dutyNowBtn = card.querySelector('#btnThcDutyNow');
    if (dutyNowBtn) dutyNowBtn.addEventListener('click', () => {
      if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openDutySlot === 'function') {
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
      if (global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openDutySlot === 'function') {
        global.__TKB_APP_BRIDGE__.openDutySlot(dIdx, sIdx, pIdx);
      } else {
        goTab('audit');
      }
    });
    card.querySelectorAll('.thc-day-btn[data-thc-mode]').forEach((dBtn) => {
      dBtn.addEventListener('click', () => {
        const m = dBtn.dataset.thcMode;
        _schedViewMode = (m === 'tomorrow' || m === 'week') ? m : 'today';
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
    card.querySelectorAll('.thc-my-name-btn[data-open-cls], .thc-cell[data-open-cls], .thc-my-pill[data-open-cls], .thc-my-next-pill[data-open-cls]').forEach((cBtn) => {
      cBtn.addEventListener('click', () => {
        const cls = cBtn.dataset.openCls;
        if (cls && global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.openEntityInTkb === 'function') {
          global.__TKB_APP_BRIDGE__.openEntityInTkb('class', cls);
        } else {
          goTab('export');
        }
      });
    });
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
    if (subOpenBtn) subOpenBtn.addEventListener('click', () => goTab('substitute'));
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
          global.ProcMobileView.open('schedule');
        }
      });
    }
    const bulletinBtn = card.querySelector('#btnThcDailyBulletin');
    if (bulletinBtn) {
      bulletinBtn.addEventListener('click', () => openDailyBulletinModal(0));
    }
    card.querySelectorAll('[data-thc-alert-tab]').forEach((ab) => {
      ab.addEventListener('click', () => {
        const targetTab = ab.dataset.thcAlertTab;
        if (targetTab === 'proctoring' && global.innerWidth <= 900 && global.ProcMobileView && typeof global.ProcMobileView.open === 'function') {
          global.ProcMobileView.open('schedule');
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
        let pcCollapsed = false;
        try {
          const cm = JSON.parse(localStorage.getItem('fet_collapsed_cards_v1') || '{}') || {};
          pcCollapsed = Boolean(cm.pcDailyOpsBar);
        } catch (_) {}
        pcBar.style.cssText = 'display:flex;flex-direction:column;gap:8px;width:100%;max-width:100%;box-sizing:border-box;margin-bottom:10px;padding:10px 14px;border-radius:12px;background:linear-gradient(135deg,#f0f9ff 0%,#ffffff 60%,#f0fdf4 100%);border:1.5px solid #bae6fd;box-shadow:0 4px 14px rgba(15,23,42,0.06);';
        pcBar.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-size:14px;font-weight:800;color:#0f172a;">⚡ Điều hành nhanh hôm nay</span>
              <span style="font-size:12.5px;font-weight:700;color:#0369a1;background:#e0f2fe;padding:2px 9px;border-radius:999px;">${escapeHtml(slot.dayName)}, ${escapeHtml(slot.dateStr)} • ${escapeHtml(slotBadge)}</span>
              ${dutyTxt ? `<span style="font-size:12.5px;font-weight:700;color:#1e3a8a;">${escapeHtml(dutyTxt)}</span>` : ''}
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" id="btnPcDailyToday" class="btn btn-sm btn-primary" style="background:linear-gradient(135deg,#0f766e,#0284c7);border:none;font-weight:800;padding:5px 11px;font-size:12px;">📰 Bản tin Hôm nay</button>
              <button type="button" id="btnPcDailyTomorrow" class="btn btn-sm btn-soft" style="border-color:#0284c7;color:#0369a1;font-weight:800;padding:5px 11px;font-size:12px;">📅 Bản tin Ngày mai</button>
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
          ab.addEventListener('click', () => goTab(ab.dataset.thcAlertTab));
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
    // 1. Kiểm tra buổi coi thi chưa xếp phòng
    try {
      const mode = localStorage.getItem('fet_proctoring_active_mode_v1') || 'tkb';
      const rawProc = localStorage.getItem(mode === 'independent' ? PROC_KEY_INDEP : PROC_KEY_TKB)
        || localStorage.getItem(PROC_KEY_TKB)
        || localStorage.getItem(PROC_KEY_INDEP);
      if (rawProc) {
        const pd = JSON.parse(rawProc);
        const slots = Array.isArray(pd && pd.slots) ? pd.slots : [];
        const asgs = (pd && pd.assignments) || {};
        const unallocated = slots.filter((sl) => {
          const ag = asgs[sl.id];
          return !ag || !ag.rooms || Object.keys(ag.rooms).length === 0;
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

    // 2. Kiểm tra GV trực ban tuần bị trùng tiết / báo nghỉ sau đồng bộ
    try {
      const rawDuty = localStorage.getItem(WEEKLY_DUTY_KEY);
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
    } catch (_) {}

    // 4. File Tiến độ GD có mục mới chưa nạp trong thư mục app
    if (_homeTiendoHint && _homeTiendoHint.newCount > 0) {
      items.push({
        tab: 'substitute',
        tone: 'blue',
        text: `📥 Có ${_homeTiendoHint.newCount} mục mới từ Tiến độ GD (Tuần ${_homeTiendoHint.week})`
      });
    }

    if (!items.length) return '';
    return `
      <div class="thc-action-alerts">
        ${items.map((it) => `<button type="button" class="thc-alert-row tone-${it.tone || 'blue'}" data-thc-alert-tab="${it.tab}"><span class="thc-alert-txt">${escapeHtml(it.text)}</span><span class="thc-alert-arr">→</span></button>`).join('')}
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
      if (dayNum && (s.includes(`thu ${dayNum}`) || new RegExp(`\\bt${dayNum}\\b`).test(s))) return true;
      if (s.includes(shortDate)) return true;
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
        } else if (matchDayVal(m.day || a.day)) {
          hit = true;
          kind = (a.type === 'add' || m.kind === 'Học bù / Dạy bù' || m.kind === 'Dạy bù')
            ? 'Học bù'
            : (m.kind === 'Đổi môn' || a.isSubjectChange ? 'Đổi môn' : 'Dạy thay');
          text = rawText || `${m.session || a.session || ''} T${m.period || a.period || ''} Lớp ${m.className || a.className || ''}: ${m.toTeacher || a.toTeacher || ''}`.trim();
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

    // 3. Lịch coi thi trong ngày (quét cả 2 kho TKB & Độc lập, hỗ trợ mọi định dạng ngày YYYY-MM-DD / DD/MM/YYYY và subExams)
    const dayExams = [];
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
          dayExams.push(`Buổi ${dayExams.length + 1}${sessTime ? ` (${sessTime})` : ''}: ${sl.subject || sl.name || 'Kiểm tra'}${statStr}`);
        });
      } catch (_) {}
    });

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

    return { dayOffset, dayLabel, dateStr, dutyMorning, dutyAfternoon, dayAbsences, dayChanges, dayExams, dayObs, dayNotes };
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
      sections.push({ title: `📝 LỊCH COI THI (${data.dayExams.length} buổi)`, color: '#b45309', lines: data.dayExams });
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
    ctx.font = "800 25px 'Segoe UI', Arial, sans-serif";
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
      ctx.font = "800 17px 'Segoe UI', Arial, sans-serif";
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
      ? `<p><strong>${secNo++}. Lịch coi thi trong ngày:</strong><br>${data.dayExams.map((x) => `• ${escapeHtml(x)}`).join('<br>')}</p>`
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

    const backdrop = document.createElement('div');
    backdrop.id = 'dailyBulletinBackdrop';
    backdrop.className = 'mp-bulletin-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10040;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:14px;';
    backdrop.innerHTML = `
      <div class="mp-bul-card" style="background:#fff;border-radius:14px;width:min(860px,96vw);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,0.34);">
        <div class="mp-bul-head" style="padding:11px 16px;background:linear-gradient(135deg,#0f766e,#1d4ed8);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <strong style="font-size:15px;">📰 Bản tin Điều hành theo Ngày (Ảnh Zalo &amp; In A4)</strong>
          <div class="mp-bul-day-btns" style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="btn btn-sm" id="btnBulToday" style="padding:3px 10px;font-size:12px;font-weight:700;">Hôm nay</button>
            <button type="button" class="btn btn-sm" id="btnBulTomorrow" style="padding:3px 10px;font-size:12px;font-weight:700;">Ngày mai</button>
            <button type="button" id="btnBulClose" style="background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.35);color:#fff;border-radius:8px;padding:2px 9px;font-size:16px;cursor:pointer;">×</button>
          </div>
        </div>
        <div style="padding:12px 16px;overflow-y:auto;flex:1;text-align:center;background:#f1f5f9;">
          <img id="imgBulPreview" alt="Bản tin ngày" style="max-width:100%;border-radius:10px;box-shadow:0 8px 24px rgba(15,23,42,0.14);background:#fff;" />
        </div>
        <div class="mp-bul-footer" style="padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;background:#fff;">
          <button type="button" id="btnBulCopyImg" class="btn btn-sm btn-primary" style="background:#059669;border-color:#059669;font-weight:700;">${global.innerWidth <= 900 ? '📤 Chia sẻ ảnh Zalo' : '📋 Copy ảnh gửi Zalo'}</button>
          <button type="button" id="btnBulDlPng" class="btn btn-sm btn-soft" style="border-color:#0284c7;color:#0369a1;font-weight:700;">⬇️ Tải ảnh PNG</button>
          <button type="button" id="btnBulWord" class="btn btn-sm btn-primary" style="font-weight:700;">📄 Xuất Word A4 (In)</button>
          <button type="button" id="btnBulDone" class="btn btn-sm btn-soft">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const render = () => {
      curData = collectDailyBulletinData(curOffset);
      const canvas = createDailyBulletinCanvas(curData);
      curDataUrl = canvas.toDataURL('image/png');
      const img = backdrop.querySelector('#imgBulPreview');
      if (img) img.src = curDataUrl;
      const b0 = backdrop.querySelector('#btnBulToday');
      const b1 = backdrop.querySelector('#btnBulTomorrow');
      if (b0) b0.style.cssText = `padding:3px 10px;font-size:12px;font-weight:700;border-radius:8px;border:1px solid #fff;cursor:pointer;${curOffset === 0 ? 'background:#fff;color:#0f766e;' : 'background:rgba(255,255,255,0.18);color:#fff;'}`;
      if (b1) b1.style.cssText = `padding:3px 10px;font-size:12px;font-weight:700;border-radius:8px;border:1px solid #fff;cursor:pointer;${curOffset === 1 ? 'background:#fff;color:#0f766e;' : 'background:rgba(255,255,255,0.18);color:#fff;'}`;
    };
    render();

    const close = () => backdrop.remove();
    backdrop.querySelector('#btnBulClose')?.addEventListener('click', close);
    backdrop.querySelector('#btnBulDone')?.addEventListener('click', close);
    backdrop.querySelector('#btnBulToday')?.addEventListener('click', () => { curOffset = 0; render(); });
    backdrop.querySelector('#btnBulTomorrow')?.addEventListener('click', () => { curOffset = 1; render(); });
    backdrop.querySelector('#btnBulCopyImg')?.addEventListener('click', async () => {
      const blob = await (await fetch(curDataUrl)).blob();
      const fname = `Ban tin dieu hanh ${curData.dateStr.replace(/\//g, '-')}.png`;
      const isMob = global.innerWidth <= 900;
      if (isMob && typeof File === 'function' && navigator.canShare) {
        const file = new File([blob], fname, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: `Bản tin điều hành ${curData.dateStr}` });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
      }
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        if (global.showAppToast) global.showAppToast('✓ Đã copy ảnh bản tin ngày — dán (Ctrl+V) vào Zalo để gửi!');
        return;
      } catch (_) {}
      if (global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
        global.ZipExporter.triggerBlobDownload(blob, fname);
        if (global.showAppToast) global.showAppToast('Trình duyệt không hỗ trợ copy trực tiếp — đã tải ảnh PNG về máy để gửi Zalo.');
      } else {
        notifyUser('Không chia sẻ hoặc copy trực tiếp được ảnh, vui lòng bấm "Tải ảnh PNG".', 'Bản tin ngày', 'warn');
      }
    });
    backdrop.querySelector('#btnBulDlPng')?.addEventListener('click', async () => {
      const blob = await (await fetch(curDataUrl)).blob();
      const fname = `Ban tin dieu hanh ${curData.dateStr.replace(/\//g, '-')}.png`;
      if (global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
        global.ZipExporter.triggerBlobDownload(blob, fname);
      }
    });
    backdrop.querySelector('#btnBulWord')?.addEventListener('click', () => exportDailyBulletinWord(curData));
  }

  function wireSessionChangeRefresh() {
    const sel = document.getElementById('selActiveSession');
    if (!sel || sel.dataset.thcWired) return;
    sel.dataset.thcWired = '1';
    sel.addEventListener('change', async () => {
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
    renderHomeCard();
    refreshFallbackCounts().then(() => renderHomeCard());
    setTimeout(checkHomeTiendoHintAsync, 900);
    setTimeout(() => {
      wireSessionChangeRefresh();
      refreshFallbackCounts().then(() => renderHomeCard());
    }, 600);
    setTimeout(renderHomeCard, 1400);
    const refreshIfIdle = () => {
      const ae = document.activeElement;
      if (_todoAdding || (ae && ae.id === 'inpThcQuickNote')) return;
      renderHomeCard();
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
      if (e && (e.key === PERIOD_TIMES_STORAGE_KEY || e.key === QUICK_NOTES_KEY || e.key === WEEKLY_DUTY_KEY || e.key === 'tkb_tool_schedules_v2' || e.key === 'tkb_tool_drafts_v1' || e.key === PROC_KEY_TKB || e.key === PROC_KEY_INDEP)) {
        renderHomeCard();
      }
    });
    setTimeout(injectTodayMenuItem, 120);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.TodaySummary = { open, close, openPinPicker: openMultiTeacherPinPicker, refreshHomeCard: renderHomeCard, openDailyBulletin: openDailyBulletinModal };
})(window);
