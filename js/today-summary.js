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

  function countSubstitutePlans() {
    try {
      const raw = localStorage.getItem('tkb_tool_drafts_v1');
      if (!raw) return 0;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return 0;
      let total = 0;
      Object.values(obj).forEach((arr) => {
        if (Array.isArray(arr)) total += arr.length;
      });
      return total;
    } catch (_) {
      return 0;
    }
  }

  function countObsLogs() {
    const badge = document.getElementById('obsSubtabCountBadge');
    const n = parseInt((badge && badge.textContent) || '0', 10);
    return isNaN(n) ? 0 : n;
  }

  function detectCurrentSlotLabel() {
    const now = new Date();
    const dayName = DAY_NAMES[now.getDay()] || '';
    const mins = now.getHours() * 60 + now.getMinutes();
    let session = 'Ngoài giờ';
    let period = '';
    // Khung giờ THPT tham khảo (có thể xem chính xác trong Trực ban)
    if (mins >= 420 && mins < 465) { session = 'Sáng'; period = 'Tiết 1'; }
    else if (mins >= 465 && mins < 515) { session = 'Sáng'; period = 'Tiết 2'; }
    else if (mins >= 515 && mins < 575) { session = 'Sáng'; period = 'Tiết 3'; }
    else if (mins >= 575 && mins < 625) { session = 'Sáng'; period = 'Tiết 4'; }
    else if (mins >= 625 && mins < 675) { session = 'Sáng'; period = 'Tiết 5'; }
    else if (mins >= 810 && mins < 855) { session = 'Chiều'; period = 'Tiết 1'; }
    else if (mins >= 855 && mins < 905) { session = 'Chiều'; period = 'Tiết 2'; }
    else if (mins >= 905 && mins < 965) { session = 'Chiều'; period = 'Tiết 3'; }
    else if (mins >= 965 && mins < 1015) { session = 'Chiều'; period = 'Tiết 4'; }
    else if (mins >= 1015 && mins < 1065) { session = 'Chiều'; period = 'Tiết 5'; }
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('vi-VN');
    return { dayName, timeStr, dateStr, session, period };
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

  const PINNED_TEACHER_KEY = 'tkb_pinned_teacher_v1';

  function getPinnedTeacher() {
    try { return String(localStorage.getItem(PINNED_TEACHER_KEY) || '').trim(); } catch (_) { return ''; }
  }
  function setPinnedTeacher(name) {
    try {
      if (name) localStorage.setItem(PINNED_TEACHER_KEY, String(name).trim());
      else localStorage.removeItem(PINNED_TEACHER_KEY);
    } catch (_) {}
  }

  function escapeHtml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getTeachersFromDom() {
    const sel = document.getElementById('selObsTargetTeacher');
    if (sel && sel.options.length > 1) {
      return Array.from(sel.options)
        .filter((o) => o.value)
        .map((o) => ({ value: o.value, label: o.textContent.trim() }));
    }
    const items = document.querySelectorAll('#entityListContainer .entity-item');
    const tabTea = document.getElementById('tabTeachers');
    if (tabTea && tabTea.classList.contains('active') && items.length) {
      return Array.from(items).map((row) => {
        const nm = (row.querySelector('.entity-name')?.textContent || '').trim();
        return nm ? { value: nm, label: nm } : null;
      }).filter(Boolean);
    }
    return [];
  }

  function readMyTodayScheduleHtml(teacherName) {
    if (!teacherName) {
      return `<div class="thc-my-empty">Chưa ghim GV — bấm <strong>⭐ Chọn GV</strong> để xem nhanh lịch hôm nay của bạn.</div>`;
    }
    const sess = _todaySessionInfo;
    const rawData = sess && sess.payload && sess.payload.serializedFetData;
    if (!rawData || !Array.isArray(rawData.activities) || !Array.isArray(rawData.placements)) {
      return `<div class="thc-my-empty">Đang nạp lịch của <strong>${escapeHtml(teacherName)}</strong>... (hãy chọn phiên TKB nếu chưa mở).</div>`;
    }
    const now = new Date();
    const dow = now.getDay(); // 0=CN, 1=T2..6=T7
    if (dow === 0) return `<div class="thc-my-empty">Chủ Nhật — không có tiết chính khóa.</div>`;

    const days = Array.isArray(rawData.days) ? rawData.days : [];
    const hours = Array.isArray(rawData.hours) ? rawData.hours : [];
    const placementsMap = new Map(rawData.placements);
    const norm = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
    const want = norm(teacherName);

    const dayKeywords = {
      1: ['hai', 't2', 'mon', 'thu 2'],
      2: ['ba', 't3', 'tue', 'thu 3'],
      3: ['tu', 't4', 'wed', 'thu 4'],
      4: ['nam', 't5', 'thu', 'thu 5'],
      5: ['sau', 't6', 'fri', 'thu 6'],
      6: ['bay', 't7', 'sat', 'thu 7']
    };
    const kws = dayKeywords[dow] || [];
    const matchesDay = (dName) => {
      const nd = norm(dName);
      return kws.some((k) => nd.includes(k));
    };

    const hits = [];
    rawData.activities.forEach((act) => {
      if (!act || !Array.isArray(act.teachers)) return;
      const hasT = act.teachers.some((t) => {
        const nt = norm(t);
        return nt === want || (want.length >= 3 && (nt.includes(want) || want.includes(nt)));
      });
      if (!hasT) return;
      const pl = placementsMap.get(act.id);
      if (!pl || !pl.day || !matchesDay(pl.day)) return;
      const isAfternoon = norm(pl.day).includes('chieu') || norm(pl.day).includes('pm') || norm(pl.hour).includes('chieu');
      const hIdx = hours.indexOf(pl.hour);
      const clsStr = Array.isArray(act.students) ? act.students.join(', ') : (act.students || '');
      const subjStr = act.subject || '';
      const dur = Number(act.duration) || 1;
      for (let d = 0; d < dur; d++) {
        const pName = (hIdx >= 0 && hours[hIdx + d]) ? hours[hIdx + d] : (pl.hour || '');
        const pMatch = String(pName).match(/(\d+)/);
        const pNum = pMatch ? Number(pMatch[1]) : (hIdx >= 0 ? hIdx + d + 1 : 0);
        hits.push({
          isAfternoon,
          pNum,
          pLabel: pNum ? `T${pNum}` : String(pName),
          clsStr,
          subjStr
        });
      }
    });

    if (!hits.length) {
      return `<div class="thc-my-empty">Hôm nay (${DAY_NAMES[dow]}) <strong>${escapeHtml(teacherName)}</strong> không có tiết dạy.</div>`;
    }
    hits.sort((a, b) => (Number(a.isAfternoon) - Number(b.isAfternoon)) || (a.pNum - b.pNum));
    const sang = hits.filter((h) => !h.isAfternoon);
    const chieu = hits.filter((h) => h.isAfternoon);
    const renderLine = (label, arr) => arr.length
      ? `<div class="thc-my-row"><span class="thc-my-ses">${label}</span><div class="thc-my-pills">${arr.map((h) => `<span class="thc-my-pill"><strong>${escapeHtml(h.pLabel)}</strong> ${escapeHtml(h.clsStr)}${h.subjStr ? ` • ${escapeHtml(h.subjStr)}` : ''}</span>`).join('')}</div></div>`
      : '';
    return renderLine('Sáng', sang) + renderLine('Chiều', chieu);
  }

  function promptSelectPinnedTeacher() {
    const cur = getPinnedTeacher();
    const list = getTeachersFromDom();
    if (!list.length && _todaySessionInfo && _todaySessionInfo.payload && _todaySessionInfo.payload.serializedFetData) {
      const ts = _todaySessionInfo.payload.serializedFetData.teachers || [];
      ts.forEach((t) => list.push({ value: String(t), label: String(t) }));
    }
    // Tạo dropdown tạm để dùng chung bảng chọn nền trắng đẹp trên điện thoại
    let tmp = document.getElementById('tmpPinTeacherSelect');
    if (!tmp) {
      tmp = document.createElement('select');
      tmp.id = 'tmpPinTeacherSelect';
      tmp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
      document.body.appendChild(tmp);
    }
    const opts = ['<option value="">— Bỏ ghim GV —</option>'].concat(
      list.map((t) => `<option value="${escapeHtml(t.value)}" ${t.value === cur ? 'selected' : ''}>${escapeHtml(t.label)}</option>`)
    );
    tmp.innerHTML = opts.join('');
    tmp.title = 'Chọn Giáo viên ghim trên Hôm nay';
    tmp.onchange = () => {
      setPinnedTeacher(tmp.value);
      renderHomeCard();
    };
    if (global.MobilePWA && typeof global.MobilePWA.openSelectPicker === 'function') {
      global.MobilePWA.openSelectPicker(tmp);
    } else {
      const val = prompt('Nhập tên Giáo viên (hoặc mã FET) để ghim:', cur);
      if (val !== null) {
        setPinnedTeacher(val);
        renderHomeCard();
      }
    }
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
    const slotBadge = slot.period ? `${slot.session} • ${slot.period}` : slot.session;

    const effText = _todaySessionInfo && _todaySessionInfo.effectiveDate
      ? `Áp dụng từ ${_todaySessionInfo.effectiveDate}`
      : '';
    const activeLine = _todaySessionInfo
      ? `<div class="thc-active-tkb">📌 <strong>${_todaySessionInfo.name || 'TKB'}</strong>${effText ? ` <span>(${effText})</span>` : ''}</div>`
      : '';

    const pinnedName = getPinnedTeacher();
    const mySchedHtml = `
      <div class="thc-my-box">
        <div class="thc-my-head">
          <span>⭐ Lịch của tôi hôm nay${pinnedName ? `: <strong>${escapeHtml(pinnedName)}</strong>` : ''}</span>
          <button type="button" class="thc-my-pin-btn" id="btnThcPinTeacher">${pinnedName ? 'Đổi' : 'Chọn GV'}</button>
        </div>
        ${readMyTodayScheduleHtml(pinnedName)}
      </div>
    `;

    card.innerHTML = `
      <div class="thc-head">
        <div>
          <div class="thc-title">⚡ Hôm nay của trường</div>
          <div class="thc-sub">${slot.dayName}, ${slot.dateStr} • ${slot.timeStr}</div>
        </div>
        <span class="thc-pill">${slotBadge}</span>
      </div>
      ${activeLine}
      ${mySchedHtml}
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
    if (pinBtn) pinBtn.addEventListener('click', promptSelectPinnedTeacher);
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

  function init() {
    injectGradeChips();
    renderHomeCard();
    refreshFallbackCounts().then(() => renderHomeCard());
    setTimeout(() => {
      refreshFallbackCounts().then(() => renderHomeCard());
    }, 600);
    setInterval(renderHomeCard, 30000);
    setTimeout(injectTodayMenuItem, 120);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.TodaySummary = { open, close };
})(window);
