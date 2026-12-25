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
        <button type="button" class="btn btn-sm btn-soft" style="flex:1;justify-content:center;font-weight:800;" id="btnTodayQuickSearch">🔎 Tra cứu nhanh</button>
        <button type="button" class="btn btn-sm btn-soft" style="flex:1;justify-content:center;font-weight:800;" id="btnTodayNotes">📌 Ghi chú tuần</button>
      </div>
    `;

    body.querySelectorAll('[data-tq-tab]').forEach((b) => {
      b.addEventListener('click', () => goTab(b.dataset.tqTab));
    });
    body.querySelector('#btnTodayQuickSearch').addEventListener('click', () => {
      close();
      document.getElementById('btnGlobalQuickSearch')?.click();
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
  let _parsedSessionCache = { id: '', ctx: null };
  let _pinPickerEl = null;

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

      const ctx = { fetData, gridSpec, resolver, teachersList, hideVirtual: true };
      _parsedSessionCache = { id: sess.id, ctx };
      return ctx;
    } catch (_) {
      return null;
    }
  }

  function findDayColIdx(gridSpec, dow) {
    if (!gridSpec || !Array.isArray(gridSpec.columns)) return -1;
    const cols = gridSpec.columns;
    const kwMap = {
      1: ['hai', 't2', 'mon', 'thu 2'],
      2: ['ba', 't3', 'tue', 'thu 3'],
      3: ['tu', 't4', 'wed', 'thu 4'],
      4: ['nam', 't5', 'thu', 'thu 5'],
      5: ['sau', 't6', 'fri', 'thu 6'],
      6: ['bay', 't7', 'sat', 'thu 7']
    };
    const kws = kwMap[dow] || [];
    for (let i = 0; i < cols.length; i++) {
      const lbl = stripVi((cols[i] && (cols[i].label || cols[i].name)) || '');
      if (dow === 2 && lbl.includes('bay')) continue;
      if (kws.some((k) => lbl === k || lbl.includes(k))) return i;
    }
    return (dow >= 1 && dow <= cols.length) ? (dow - 1) : -1;
  }

  function resolveTeacherEntry(ctx, pinKey) {
    const raw = String(pinKey || '').trim();
    const list = (ctx && ctx.teachersList) || [];
    const exact = list.find((t) => t.name === raw || t.displayName === raw);
    if (exact) return { code: exact.name, displayName: exact.displayName || ctx.resolver.teacher(exact.name) || exact.name };

    const q = stripVi(raw);
    const fuzzy = list.find((t) => {
      const nCode = stripVi(t.name);
      const nDisp = stripVi(t.displayName);
      return nCode === q || nDisp === q || (q.length >= 2 && (nDisp.includes(q) || q.includes(nDisp)));
    });
    if (fuzzy) return { code: fuzzy.name, displayName: fuzzy.displayName || ctx.resolver.teacher(fuzzy.name) || fuzzy.name };

    // Fallback tìm trực tiếp trong fetData.teachers
    const rawTeachers = (ctx && ctx.fetData && ctx.fetData.teachers) || [];
    const tMatch = rawTeachers.find((t) => t === raw || stripVi(t) === q || stripVi(ctx.resolver.teacher(t)) === q);
    if (tMatch) return { code: tMatch, displayName: ctx.resolver.teacher(tMatch) || tMatch };

    return { code: raw, displayName: raw };
  }

  function buildTeacherDaySchedule(ctx, pinKey, dow, currentSlot) {
    const info = resolveTeacherEntry(ctx, pinKey);
    const colIdx = findDayColIdx(ctx.gridSpec, dow);
    if (colIdx < 0) {
      return { code: info.code, displayName: info.displayName, total: 0, sang: [], chieu: [] };
    }
    const tt = global.FETParser.buildEntityTimetable(
      ctx.fetData,
      ctx.gridSpec,
      'teacher',
      info.code,
      ctx.resolver,
      { hideVirtualPeriods: ctx.hideVirtual }
    );
    const sang = [];
    const chieu = [];
    (ctx.gridSpec.sessions || []).forEach((sess, sIdx) => {
      const isAfternoon = stripVi(sess.key || sess.label || sess.title || '').includes('chieu')
        || stripVi(sess.key || '').includes('afternoon')
        || sIdx === 1;
      const targetArr = isAfternoon ? chieu : sang;
      (sess.rows || []).forEach((row, rIdx) => {
        const entries = (tt.cells[sIdx] && tt.cells[sIdx][rIdx] && tt.cells[sIdx][rIdx][colIdx]) || [];
        if (!entries.length) return;
        const pMatch = String((row && (row.label || row.name)) || (rIdx + 1)).match(/(\d+)/);
        const pNum = pMatch ? Number(pMatch[1]) : (rIdx + 1);
        const pLabel = `T${pNum}`;
        const seen = new Set();
        const parts = [];
        entries.forEach((en) => {
          const cls = Array.isArray(en.students) && en.students.length ? en.students.join(', ') : '';
          const subj = en.subject || en.rawSubject || '';
          const txt = cls && subj ? `${cls} • ${subj}` : (cls || subj || 'Có tiết');
          if (!seen.has(txt)) {
            seen.add(txt);
            parts.push(txt);
          }
        });
        const isNow = Boolean(
          currentSlot &&
          currentSlot.period === `Tiết ${pNum}` &&
          ((!isAfternoon && currentSlot.session === 'Sáng') || (isAfternoon && currentSlot.session === 'Chiều'))
        );
        targetArr.push({ pNum, pLabel, text: parts.join(' / '), isNow });
      });
    });
    return {
      code: info.code,
      displayName: info.displayName,
      total: sang.length + chieu.length,
      sang,
      chieu
    };
  }

  function renderMyPinnedSchedulesHtml(pinnedList, currentSlot) {
    if (!pinnedList.length) {
      return `<div class="thc-my-empty">Chưa ghim GV — bấm <strong>Chọn GV</strong> (có thể chọn nhiều GV) để xem nhanh lịch hôm nay.</div>`;
    }
    const now = new Date();
    const dow = now.getDay();
    if (dow === 0) {
      return `<div class="thc-my-empty">Chủ Nhật — không có tiết dạy chính khóa.</div>`;
    }
    const ctx = getActiveTimetableContext();
    if (!ctx) {
      return `<div class="thc-my-empty">Chưa có dữ liệu TKB — hãy chọn hoặc đồng bộ phiên TKB trước.</div>`;
    }

    const renderRow = (label, arr) => arr.length
      ? `<div class="thc-my-row"><span class="thc-my-ses">${label}</span><div class="thc-my-pills">${arr.map((h) => `<span class="thc-my-pill ${h.isNow ? 'is-now' : ''}"><strong>${escapeHtml(h.pLabel)}</strong> ${escapeHtml(h.text)}</span>`).join('')}</div></div>`
      : '';

    const itemsHtml = pinnedList.map((pinKey) => {
      const sch = buildTeacherDaySchedule(ctx, pinKey, dow, currentSlot);
      const bodyHtml = sch.total > 0
        ? (renderRow('Sáng', sch.sang) + renderRow('Chiều', sch.chieu))
        : `<div class="thc-my-none">Hôm nay (${DAY_NAMES[dow]}) không có tiết dạy.</div>`;
      return `
        <div class="thc-my-item">
          <div class="thc-my-item-head">
            <strong class="thc-my-name">${escapeHtml(sch.displayName)}</strong>
            <span class="thc-my-cnt ${sch.total > 0 ? 'has' : ''}">${sch.total > 0 ? `${sch.total} tiết` : 'Trống'}</span>
            <button type="button" class="thc-my-unpin" data-unpin-key="${escapeHtml(pinKey)}" aria-label="Bỏ ghim">✕</button>
          </div>
          ${bodyHtml}
        </div>
      `;
    }).join('');

    return `<div class="thc-my-list">${itemsHtml}</div>`;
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

  function openMultiTeacherPinPicker() {
    const allTeachers = getAllTeachersForPicker();
    if (!allTeachers.length) {
      alert('Chưa có danh sách Giáo viên. Hãy mở hoặc đồng bộ 1 phiên TKB trước.');
      return;
    }

    if (!_pinPickerEl) {
      const wrap = document.createElement('div');
      wrap.id = 'todayPinPickerBackdrop';
      wrap.className = 'mp-backdrop';
      wrap.innerHTML = `
        <div class="mp-sheet" role="dialog" aria-modal="true" aria-labelledby="tpTitle">
          <div class="mp-head">
            <div class="mp-title" id="tpTitle">⭐ Chọn GV ghim trên Hôm nay</div>
            <button type="button" class="mp-close" id="btnCloseTp" aria-label="Đóng">✕</button>
          </div>
          <div class="mp-search-wrap">
            <input type="text" inputmode="search" id="tpSearchInput" class="mp-search" placeholder="🔍 Tìm nhanh tên GV (có dấu hoặc không dấu)..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
          </div>
          <div class="mp-list" id="tpList"></div>
          <div class="mp-footer-bar">
            <button type="button" class="mp-footer-btn mp-footer-clear" id="btnTpClearAll">✕ Bỏ chọn hết</button>
            <button type="button" class="mp-footer-btn mp-footer-done" id="btnTpDone">✓ Xong (0 GV)</button>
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

    // Khớp các GV đang ghim theo mã chuẩn
    const ctx = getActiveTimetableContext();
    const selectedSet = new Set(
      getPinnedTeachers().map((k) => (ctx ? resolveTeacherEntry(ctx, k).code : k))
    );

    const updateDoneLabel = () => {
      doneBtn.textContent = `✓ Xong (${selectedSet.size} GV)`;
    };

    const renderPickerList = (filterRaw) => {
      const q = stripVi(filterRaw || '');
      const filtered = q
        ? allTeachers.filter((t) => stripVi(`${t.label} ${t.value}`).includes(q))
        : allTeachers;
      listEl.innerHTML = '';
      if (!filtered.length) {
        listEl.innerHTML = '<div class="mp-empty">Không tìm thấy Giáo viên phù hợp.</div>';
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
      // Giữ thứ tự chữ cái cho dễ nhìn
      const ordered = allTeachers.filter((t) => selectedSet.has(t.value)).map((t) => t.value);
      setPinnedTeachers(ordered);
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

    const countdownHtml = slot.countdownText
      ? `<div class="thc-countdown tone-${slot.countdownTone || 'off'}">${escapeHtml(slot.countdownText)}</div>`
      : '';

    const pinnedList = getPinnedTeachers();
    const mySchedHtml = `
      <div class="thc-my-box">
        <div class="thc-my-head">
          <span>⭐ Lịch hôm nay${pinnedList.length ? ` (${pinnedList.length} GV)` : ''}</span>
          <button type="button" class="thc-my-pin-btn" id="btnThcPinTeacher">${pinnedList.length ? `+ Chọn GV (${pinnedList.length})` : '+ Chọn GV'}</button>
        </div>
        ${renderMyPinnedSchedulesHtml(pinnedList, slot)}
      </div>
    `;

    // Khối Dạy thay hôm nay (Mục 4)
    const todaySub = getTodaySubstitutesData();
    const totalSubToday = todaySub.items.length;
    const maxPreview = 2;
    const visibleSubs = _subExpanded ? todaySub.items : todaySub.items.slice(0, maxPreview);
    const hasMoreSubs = totalSubToday > maxPreview;
    const absNote = todaySub.absences.length
      ? `<div class="thc-sub-abs">📋 Báo nghỉ hôm nay (${todaySub.absences.length}): ${todaySub.absences.map((a) => escapeHtml(`${a.teacher} (${a.session || ''})`)).join(', ')}</div>`
      : '';
    const subItemsHtml = totalSubToday > 0
      ? `<div class="thc-sub-list">${visibleSubs.map((it) => `<div class="thc-sub-item">${escapeHtml(it.summary)}</div>`).join('')}</div>`
      : `<div class="thc-sub-empty">${todaySub.totalAllWeek > 0 ? `Hôm nay chưa có tiết dạy thay (cả tuần có ${todaySub.totalAllWeek} phương án).` : 'Chưa có phân công dạy thay hôm nay.'}</div>`;
    const todaySubHtml = `
      <div class="thc-sub-box ${totalSubToday > 0 ? 'has-items' : ''}">
        <div class="thc-sub-head">
          <span>🔄 Dạy thay hôm nay${totalSubToday > 0 ? ` <strong>(${totalSubToday})</strong>` : ''}</span>
          <div style="display:flex;gap:5px;align-items:center;">
            ${hasMoreSubs ? `<button type="button" class="thc-sub-tgl-btn" id="btnThcSubToggle">${_subExpanded ? 'Thu gọn ▴' : `Xem hết (${totalSubToday}) ▾`}</button>` : ''}
            <button type="button" class="thc-sub-open-btn" id="btnThcOpenSub">Mở tab</button>
          </div>
        </div>
        ${absNote}
        ${subItemsHtml}
      </div>
    `;

    card.innerHTML = `
      <div class="thc-head">
        <div>
          <div class="thc-title">⚡ Hôm nay của trường</div>
          <div class="thc-sub">${slot.dayName}, ${slot.dateStr} • ${slot.timeStr}</div>
        </div>
        <span class="thc-pill tone-${slot.countdownTone || 'off'}">${escapeHtml(slotBadge)}</span>
      </div>
      ${countdownHtml}
      ${mySchedHtml}
      ${todaySubHtml}
      <div class="thc-stats">
        <div class="thc-stat"><strong>${counts.classes}</strong><span>Lớp</span></div>
        <div class="thc-stat"><strong>${counts.teachers}</strong><span>GV</span></div>
        <div class="thc-stat"><strong>${obsCount}</strong><span>Dự giờ</span></div>
        <div class="thc-stat"><strong>${subCount}</strong><span>Dạy thay</span></div>
      </div>
      <div class="thc-actions">
        <button type="button" class="thc-btn" data-thc-tab="audit">📋 Trực ban</button>
        <button type="button" class="thc-btn" data-thc-tab="free">🔍 GV trống</button>
        <button type="button" class="thc-btn" data-thc-tab="substitute">🔄 Dạy thay</button>
        <button type="button" class="thc-btn" data-thc-action="exam">📝 Lịch thi</button>
      </div>
    `;
    const pinBtn = card.querySelector('#btnThcPinTeacher');
    if (pinBtn) pinBtn.addEventListener('click', openMultiTeacherPinPicker);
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
    setTimeout(() => {
      wireSessionChangeRefresh();
      refreshFallbackCounts().then(() => renderHomeCard());
    }, 600);
    setTimeout(renderHomeCard, 1400);
    setInterval(renderHomeCard, 15000);
    global.addEventListener('storage', (e) => {
      if (e && (e.key === PERIOD_TIMES_STORAGE_KEY || e.key === 'tkb_tool_schedules_v2' || e.key === 'tkb_tool_drafts_v1')) {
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

  global.TodaySummary = { open, close, openPinPicker: openMultiTeacherPinPicker, refreshHomeCard: renderHomeCard };
})(window);
