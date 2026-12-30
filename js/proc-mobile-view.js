/**
 * Chế độ CHỈ XEM gọn nhẹ cho Lịch thi & Phân phòng coi thi trên Điện thoại
 * - Đọc trực tiếp từ localStorage (fet_proctoring_state_v1 / fet_proctoring_indep_v1)
 * - Không có nút sửa / khóa / đổi để tránh bấm nhầm làm lệch lịch thi
 */
(function (global) {
  'use strict';

  const KEY_TKB = 'fet_proctoring_state_v1';
  const KEY_INDEP = 'fet_proctoring_indep_v1';
  const PRESETS_TKB = 'fet_proctoring_presets_v1';
  const PRESETS_INDEP = 'fet_proctoring_presets_indep_v1';

  let _modalEl = null;
  let _activeMode = 'tkb';
  let _activePresetKey = '__active__';
  let _activeTab = 'schedule'; // 'schedule' | 'rooms'
  let _activeSlotId = '';
  let _activeShiftIdx = 0;
  let _teacherQuery = '';
  let _curRenderState = null;
  let _curRenderSlots = [];
  let _showPastSlots = false;
  let _refreshTimer = null;

  function stripVi(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  function loadModePresets(mode) {
    const key = mode === 'independent' ? PRESETS_INDEP : PRESETS_TKB;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return {};
      const obj = JSON.parse(raw);
      return obj && typeof obj === 'object' ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function parseDateYmd(raw) {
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

  function parseTimeMins(raw) {
    const m = String(raw || '').trim().match(/(\d{1,2}):(\d{2})/);
    return m ? (Number(m[1]) * 60 + Number(m[2])) : null;
  }

  function getSlotRealtimeStatus(slot) {
    const d = parseDateYmd(slot && slot.date);
    if (!d) return { key: 'unknown', label: '', cls: '', rank: 4 };
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const slotDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diffDays = Math.round((slotDay.getTime() - today.getTime()) / 86400000);
    if (diffDays < 0) return { key: 'past', label: 'Đã qua', cls: 'past', rank: 5 };
    if (diffDays > 0) return { key: 'upcoming', label: diffDays === 1 ? 'Ngày mai' : 'Sắp tới', cls: 'upcoming', rank: 3 };

    const nowMins = now.getHours() * 60 + now.getMinutes();
    let ws = parseTimeMins(slot.workStart || slot.timeStart || slot.time);
    let we = parseTimeMins(slot.workEnd || slot.timeEnd || slot.collectTime);

    // Tính khung giờ thực tế (sớm nhất -> muộn nhất) từ toàn bộ các ca thi (subExams) nếu có
    const subExams = Array.isArray(slot && slot.subExams) ? slot.subExams.filter(Boolean) : [];
    subExams.forEach((se) => {
      const s1 = parseTimeMins(se.issueTime || se.startTime);
      const s2 = parseTimeMins(se.startTime);
      let e1 = parseTimeMins(se.collectTime || se.endTime);
      if (e1 === null && s2 !== null && Number(se.durationMins) > 0) {
        e1 = s2 + Number(se.durationMins);
      }
      if (s1 !== null && (ws === null || s1 < ws)) ws = s1;
      if (e1 !== null && (we === null || e1 > we)) we = e1;
    });
    if (we === null && ws !== null && Number(slot && slot.durationMins) > 0) {
      we = ws + Number(slot.durationMins);
    }

    if (ws !== null && we !== null) {
      if (nowMins >= ws && nowMins <= we) return { key: 'live', label: '🔴 ĐANG THI', cls: 'live', rank: 0 };
      if (nowMins < ws) return { key: 'today', label: '🟢 Hôm nay', cls: 'today', rank: 1 };
      return { key: 'past', label: 'Đã xong hôm nay', cls: 'past', rank: 4 };
    }
    if (we !== null && nowMins > we) {
      return { key: 'past', label: 'Đã xong hôm nay', cls: 'past', rank: 4 };
    }
    const sessNorm = stripVi(slot && slot.session);
    if (sessNorm.includes('sang') && nowMins >= 12 * 60) {
      return { key: 'past', label: 'Đã xong hôm nay', cls: 'past', rank: 4 };
    }
    if (sessNorm.includes('chieu') && nowMins >= 18 * 60) {
      return { key: 'past', label: 'Đã xong hôm nay', cls: 'past', rank: 4 };
    }
    return { key: 'today', label: '🟢 Hôm nay', cls: 'today', rank: 1 };
  }

  function escapeHtml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadModeState(mode) {
    const key = mode === 'independent' ? KEY_INDEP : KEY_TKB;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      return obj && typeof obj === 'object' ? obj : null;
    } catch (_) {
      return null;
    }
  }

  function getDisplayRoomName(state, roomKey) {
    const renames = (state && state.roomRenames) || {};
    if (renames[roomKey]) return String(renames[roomKey]);
    return String(roomKey || '');
  }

  function buildFullToShortTeacherMap() {
    const map = new Map();
    const put = (full, short) => {
      const f = String(full || '').trim();
      const s = String(short || '').trim();
      if (!f || !s) return;
      map.set(f.toLowerCase(), s);
      map.set(stripVi(f), s);
    };
    try {
      const st = global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.getState === 'function'
        ? global.__TKB_APP_BRIDGE__.getState()
        : null;
      if (st && Array.isArray(st.teachersList)) {
        st.teachersList.forEach((t) => {
          if (t && t.name) {
            if (t.displayName) put(t.displayName, t.name);
            put(t.name, t.name);
          }
        });
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem('fet_img_exporter_namemap_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        const tMap = parsed && parsed.teachers && typeof parsed.teachers === 'object' ? parsed.teachers : {};
        Object.keys(tMap).forEach((shortKey) => {
          const fullVal = tMap[shortKey];
          if (fullVal) put(fullVal, shortKey);
        });
      }
    } catch (_) {}
    return map;
  }

  function formatShortTeacherName(rawName, revMap) {
    const s = String(rawName || '').trim();
    if (!s) return '—';
    if (revMap) {
      const hit = revMap.get(s.toLowerCase()) || revMap.get(stripVi(s));
      if (hit) return hit;
    }
    if (s.length <= 12 || s.includes('.')) return s;
    const parts = s.split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return s;
    const last = parts[parts.length - 1];
    const prev = parts[parts.length - 2];
    const prevNorm = stripVi(prev);
    if (parts.length >= 3 && (prevNorm === 'thi' || prevNorm === 'van')) {
      return `${parts[0][0]}.${prev[0]}.${last}`;
    }
    const last2 = `${prev} ${last}`;
    return last2.length <= 12 ? last2 : `${prev[0]}.${last}`;
  }

  function buildTeacherPhoneMap() {
    const phoneMap = new Map();
    const cleanNum = (v) => {
      let d = String(v || '').replace(/[^\d+]/g, '');
      if (!d) return '';
      if (d.startsWith('+84')) d = '0' + d.slice(3);
      else if (d.startsWith('84') && d.length >= 11) d = '0' + d.slice(2);
      else if (/^[35789]\d{8}$/.test(d)) d = '0' + d;
      return d;
    };
    const putPhone = (nameKey, phone) => {
      const k = String(nameKey || '').trim();
      if (!k || phone.length < 8) return;
      phoneMap.set(k.toLowerCase(), phone);
      phoneMap.set(stripVi(k), phone);
    };
    try {
      const raw = localStorage.getItem('fet_img_exporter_contacts_v1');
      if (!raw) return phoneMap;
      const parsed = JSON.parse(raw);
      const tContacts = Object.assign(
        {},
        (parsed && parsed.teachers && typeof parsed.teachers === 'object') ? parsed.teachers : {},
        (parsed && parsed.teacher && typeof parsed.teacher === 'object') ? parsed.teacher : {}
      );
      const revShort = buildFullToShortTeacherMap();
      const shortToFull = new Map();
      try {
        const st = global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.getState === 'function'
          ? global.__TKB_APP_BRIDGE__.getState()
          : null;
        if (st && Array.isArray(st.teachersList)) {
          st.teachersList.forEach((t) => {
            if (t && t.name && t.displayName) shortToFull.set(stripVi(t.name), t.displayName);
          });
        }
      } catch (_) {}
      Object.keys(tContacts).forEach((k) => {
        const rec = tContacts[k];
        const num = cleanNum(rec && (rec.zalo || rec.phone || rec.tel || rec.sdt));
        if (num.length < 8) return;
        putPhone(k, num);
        if (rec && rec.name) putPhone(rec.name, num);
        const sh = revShort.get(k.toLowerCase()) || revShort.get(stripVi(k));
        if (sh) putPhone(sh, num);
        const fl = shortToFull.get(stripVi(k));
        if (fl) putPhone(fl, num);
      });
    } catch (_) {}
    return phoneMap;
  }

  function getPinnedMyTeachers() {
    const out = [];
    const seen = new Set();
    try {
      const raw = localStorage.getItem('tkb_pinned_teachers_v2') || localStorage.getItem('tkb_pinned_teacher_v1');
      if (!raw) return out;
      let arr = [];
      try {
        const parsed = JSON.parse(raw);
        arr = Array.isArray(parsed) ? parsed : (typeof parsed === 'string' ? [parsed] : []);
      } catch (_) {
        arr = [raw];
      }
      const revShort = buildFullToShortTeacherMap();
      const st = global.__TKB_APP_BRIDGE__ && typeof global.__TKB_APP_BRIDGE__.getState === 'function'
        ? global.__TKB_APP_BRIDGE__.getState()
        : null;
      const tList = (st && Array.isArray(st.teachersList)) ? st.teachersList : [];
      arr.forEach((rawKey) => {
        const s = String(rawKey || '').trim();
        if (!s || s.startsWith('class:')) return;
        const found = tList.find((t) => t && (t.name === s || t.displayName === s || stripVi(t.name) === stripVi(s) || stripVi(t.displayName) === stripVi(s)));
        const fullName = found ? (found.displayName || found.name) : s;
        const shortName = found ? found.name : formatShortTeacherName(s, revShort);
        const norm = stripVi(fullName || shortName);
        if (!norm || seen.has(norm)) return;
        seen.add(norm);
        out.push({ query: fullName, shortLabel: shortName });
      });
    } catch (_) {}
    return out;
  }

  function formatSlotTitle(slot) {
    const parts = [];
    if (slot.date) parts.push(slot.date);
    if (slot.session) parts.push(slot.session);
    if (slot.subject) parts.push(slot.subject);
    else if (slot.name) parts.push(slot.name);
    return parts.join(' • ') || 'Buổi thi';
  }

  function formatSlotTime(slot) {
    const ws = String(slot.workStart || slot.timeStart || '').trim();
    const we = String(slot.workEnd || slot.timeEnd || '').trim();
    if (ws && we) return `${ws}–${we}`;
    return ws || we || '';
  }

  function ensureModal() {
    if (_modalEl) return _modalEl;
    const wrap = document.createElement('div');
    wrap.id = 'procMobileBackdrop';
    wrap.className = 'pmv-backdrop';
    wrap.innerHTML = `
      <div class="pmv-sheet" role="dialog" aria-modal="true" aria-labelledby="pmvTitle">
        <div class="pmv-head">
          <div>
            <h3 id="pmvTitle">📝 Lịch thi &amp; Phân phòng</h3>
            <p id="pmvSub">Chế độ chỉ xem trên điện thoại</p>
          </div>
          <button type="button" class="pmv-close" id="btnClosePmv" aria-label="Đóng">✕</button>
        </div>
        <div class="pmv-tabs-wrap">
          <div class="pmv-mode-row" id="pmvModeRow" style="display:none;">
            <button type="button" class="pmv-mode-btn" data-pmv-mode="tkb">Theo TKB</button>
            <button type="button" class="pmv-mode-btn" data-pmv-mode="independent">Ngoài TKB</button>
          </div>
          <div id="pmvPresetWrap" style="display:none;">
            <select id="pmvPresetSelect" class="pmv-select" title="Chọn kỳ thi đã lưu"></select>
          </div>
          <div class="pmv-tab-row">
            <button type="button" class="pmv-tab-btn active" data-pmv-tab="schedule">🗓️ Lịch thi</button>
            <button type="button" class="pmv-tab-btn" data-pmv-tab="rooms">🏫 Phân phòng</button>
          </div>
        </div>
        <div class="pmv-body" id="pmvBody"></div>
      </div>
    `;
    document.body.appendChild(wrap);
    wrap.querySelector('#btnClosePmv').addEventListener('click', close);
    wrap.querySelectorAll('.pmv-mode-btn').forEach((b) => {
      b.addEventListener('click', () => {
        _activeMode = b.dataset.pmvMode;
        _activePresetKey = '__active__';
        _activeSlotId = '';
        _activeShiftIdx = 0;
        render();
      });
    });
    const presetSel = wrap.querySelector('#pmvPresetSelect');
    if (presetSel) {
      presetSel.addEventListener('change', () => {
        _activePresetKey = presetSel.value || '__active__';
        _activeSlotId = '';
        _activeShiftIdx = 0;
        render();
      });
    }
    wrap.querySelectorAll('.pmv-tab-btn').forEach((b) => {
      b.addEventListener('click', () => {
        _activeTab = b.dataset.pmvTab;
        render();
      });
    });
    _modalEl = wrap;
    return wrap;
  }

  function hasAnyAssignedRooms(asg) {
    if (!asg) return false;
    if (asg.rooms && Object.keys(asg.rooms).length > 0) return true;
    if (Array.isArray(asg.subExams) && asg.subExams.some((se) => se && se.rooms && Object.keys(se.rooms).length > 0)) return true;
    return false;
  }

  function countSlotRooms(slot, asg) {
    if (asg && asg.rooms && Object.keys(asg.rooms).length > 0) return Object.keys(asg.rooms).length;
    if (asg && Array.isArray(asg.subExams)) {
      let mx = 0;
      asg.subExams.forEach((se) => {
        const c = se && se.rooms ? Object.keys(se.rooms).length : 0;
        if (c > mx) mx = c;
      });
      if (mx > 0) return mx;
    }
    return Number(slot && slot.roomCount) || 0;
  }

  function formatSubExamLine(se, idx) {
    const subj = se.subject || `Ca ${idx + 1}`;
    const start = se.startTime || se.time || '';
    const end = se.collectTime || se.endTime || '';
    const dur = se.durationMins ? `${se.durationMins}p` : '';
    const issue = se.issueTime ? `Phát đề ${se.issueTime}` : '';
    const timeRange = (start && end) ? `${start}–${end}` : (start || end);
    const meta = [issue, timeRange, dur].filter(Boolean).join(' • ');
    return `<div class="pmv-shift-row"><span class="pmv-shift-tag">Ca ${idx + 1}</span><strong>${escapeHtml(subj)}</strong>${meta ? `<span class="pmv-shift-time">${escapeHtml(meta)}</span>` : ''}</div>`;
  }

  function renderScheduleList(state, slots, body) {
    if (!slots.length) {
      body.innerHTML = '<div class="pmv-empty">Chưa có buổi thi nào trong dữ liệu đã đồng bộ.</div>';
      return;
    }
    const assignments = state.assignments || {};
    const indexed = slots.map((slot, origIdx) => ({ slot, origIdx, rt: getSlotRealtimeStatus(slot) }));
    const pastCount = indexed.filter((x) => x.rt.key === 'past').length;
    const visible = _showPastSlots ? indexed : indexed.filter((x) => x.rt.key !== 'past');

    const toggleBarHtml = pastCount > 0
      ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 9px;margin-bottom:6px;border-radius:8px;background:${_showPastSlots ? '#eff6ff' : '#f1f5f9'};border:1px solid ${_showPastSlots ? '#93c5fd' : '#cbd5e1'};font-size:11.5px;">`
        + `<span style="color:#334155;font-weight:600;">${_showPastSlots ? `Đang hiện cả ${pastCount} buổi đã thi` : `Đã ẩn ${pastCount} buổi đã thi`}</span>`
        + `<button type="button" id="btnPmvTogglePast" style="padding:3px 9px;border-radius:999px;border:1px solid #2563eb;background:#ffffff;color:#1d4ed8;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;">${_showPastSlots ? 'Ẩn đã thi' : `+${pastCount} buổi cũ`}</button>`
        + `</div>`
      : '';

    const html = !visible.length
      ? `<div class="pmv-empty" style="padding:20px 14px;">Tất cả ${pastCount} buổi thi đã kết thúc.<div style="margin-top:10px;"><button type="button" id="btnPmvShowPastEmpty" style="padding:6px 14px;border-radius:999px;border:1px solid #2563eb;background:#eff6ff;color:#1d4ed8;font-size:12.5px;font-weight:700;cursor:pointer;">Xem lại các buổi đã thi</button></div></div>`
      : visible.map(({ slot, origIdx, rt }) => {
      const asg = assignments[slot.id];
      const isDone = hasAnyAssignedRooms(asg);
      const timeStr = formatSlotTime(slot);
      const roomCnt = countSlotRooms(slot, asg);
      const wave = slot.waveName ? `<span class="pmv-chip pmv-chip-gray">${escapeHtml(slot.waveName)}</span>` : '';
      const rtBadge = rt.label ? `<span class="pmv-rt-badge ${rt.cls}">${escapeHtml(rt.label)}</span>` : '';
      const subExams = Array.isArray(slot.subExams) ? slot.subExams.filter(Boolean) : [];
      const shiftsHtml = subExams.length
        ? `<div class="pmv-shifts-box">${subExams.map((se, si) => formatSubExamLine(se, si)).join('')}</div>`
        : (slot.time || slot.durationMins ? `<div class="pmv-shifts-box">${formatSubExamLine({ subject: slot.subject || slot.name || 'Ca thi', startTime: slot.time || slot.timeStart || '', collectTime: slot.collectTime || slot.timeEnd || '', issueTime: slot.issueTime || '', durationMins: slot.durationMins || '' }, 0)}</div>` : '');
      return `
        <button type="button" class="pmv-slot-card ${isDone ? 'is-done' : ''} rt-${rt.cls}" data-pmv-slot="${escapeHtml(slot.id)}">
          <div class="pmv-slot-top">
            <span class="pmv-slot-idx">#${origIdx + 1}</span>
            <strong class="pmv-slot-title">${escapeHtml(slot.subject || slot.name || ('Buổi ' + (origIdx + 1)))}</strong>
            <span class="pmv-badge ${rt.key === 'past' ? 'past' : (isDone ? 'ok' : 'wait')}">${rt.key === 'past' ? '✓ Đã thi' : (isDone ? 'Đã xếp' : 'Chưa xếp')}</span>
          </div>
          <div class="pmv-slot-meta">
            ${rtBadge}
            ${slot.date ? `<span>📅 ${escapeHtml(slot.date)}</span>` : ''}
            ${slot.session ? `<span>🌤 ${escapeHtml(slot.session)}</span>` : ''}
            ${timeStr ? `<span>⏰ ${escapeHtml(timeStr)}</span>` : ''}
            ${roomCnt ? `<span>🏫 ${roomCnt} phòng</span>` : ''}
            ${wave}
          </div>
          ${shiftsHtml}
        </button>
      `;
    }).join('');
    body.innerHTML = `${toggleBarHtml}<div class="pmv-list">${html}</div>`;
    body.querySelector('#btnPmvTogglePast')?.addEventListener('click', () => {
      _showPastSlots = !_showPastSlots;
      renderScheduleList(state, slots, body);
    });
    body.querySelector('#btnPmvShowPastEmpty')?.addEventListener('click', () => {
      _showPastSlots = true;
      renderScheduleList(state, slots, body);
    });
    body.querySelectorAll('[data-pmv-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeSlotId = btn.dataset.pmvSlot;
        _activeShiftIdx = 0;
        _activeTab = 'rooms';
        render();
      });
    });
  }

  function buildTeacherSearchResults(state, slots, query) {
    const q = stripVi(query).trim();
    if (!q) return '';
    const assignments = state.assignments || {};
    const revShortMap = buildFullToShortTeacherMap();
    const qVariants = new Set([q]);
    // Đối chiếu 2 chiều tên ngắn <-> tên dài (VD: gõ hoặc bấm chip "Tr.Hiếu" khớp cả "Hoàng Trung Hiếu" và ngược lại)
    revShortMap.forEach((shortVal, fullKey) => {
      const sNorm = stripVi(shortVal);
      const fNorm = stripVi(fullKey);
      if (sNorm && fNorm) {
        if (sNorm === q || fNorm === q) {
          qVariants.add(sNorm);
          qVariants.add(fNorm);
        }
      }
    });
    const matchesTeacher = (rawTea) => {
      if (!rawTea) return false;
      const tNorm = stripVi(rawTea);
      const tShort = stripVi(formatShortTeacherName(rawTea, revShortMap));
      for (const v of qVariants) {
        if (v && (tNorm.includes(v) || (tShort && tShort.includes(v)))) return true;
      }
      return false;
    };
    const hits = [];

    slots.forEach((slot, sIdx) => {
      const asg = assignments[slot.id];
      if (!asg) return;
      const rt = getSlotRealtimeStatus(slot);
      const subDefs = Array.isArray(slot.subExams) ? slot.subExams.filter(Boolean) : [];

      const scanBlock = (roomsObj, hallArr, shiftLabel) => {
        if (roomsObj && typeof roomsObj === 'object') {
          Object.keys(roomsObj).forEach((rk) => {
            const list = Array.isArray(roomsObj[rk]) ? roomsObj[rk] : (roomsObj[rk] ? [roomsObj[rk]] : []);
            list.forEach((tName, posIdx) => {
              if (tName && matchesTeacher(tName)) {
                hits.push({
                  slot, sIdx, rt, shiftLabel,
                  teacher: String(tName),
                  role: `GT ${posIdx + 1}`,
                  room: getDisplayRoomName(state, rk),
                  isHall: false
                });
              }
            });
          });
        }
        if (Array.isArray(hallArr)) {
          hallArr.forEach((hName) => {
            if (hName && matchesTeacher(hName)) {
              hits.push({
                slot, sIdx, rt, shiftLabel,
                teacher: String(hName),
                role: 'Hành lang',
                room: 'Hành lang',
                isHall: true
              });
            }
          });
        }
      };

      const asgSub = Array.isArray(asg.subExams) ? asg.subExams : [];
      if (asgSub.some((se) => se && se.rooms && Object.keys(se.rooms).length > 0)) {
        asgSub.forEach((se, si) => {
          if (!se) return;
          const def = subDefs[si] || se;
          scanBlock(se.rooms, se.hall, `Ca ${si + 1}: ${def.subject || ('Môn ' + (si + 1))}`);
        });
      } else {
        scanBlock(asg.rooms, asg.hall, '');
      }
    });

    if (!hits.length) {
      return `<div class="pmv-empty">Không tìm thấy giám thị khớp với "<strong>${escapeHtml(query)}</strong>".</div>`;
    }
    hits.sort((a, b) => (a.rt.rank - b.rt.rank) || (a.sIdx - b.sIdx));

    const phoneMap = buildTeacherPhoneMap();
    const isMobCall = global.innerWidth <= 900;

    return `<div class="pmv-list pmv-search-results">
      <div class="pmv-slot-info" style="text-align:left;margin:0 0 2px;">Tìm thấy <strong>${hits.length}</strong> lượt coi thi khớp "<strong>${escapeHtml(query)}</strong>":</div>
      ${hits.map((h) => {
        const rtBadge = h.rt.label ? `<span class="pmv-rt-badge ${h.rt.cls}">${escapeHtml(h.rt.label)}</span>` : '';
        const tStr = formatSlotTime(h.slot);
        const telNum = isMobCall ? (phoneMap.get(h.teacher.toLowerCase()) || phoneMap.get(stripVi(h.teacher)) || '') : '';
        const callHtml = telNum
          ? `<a class="pmv-call-btn" href="tel:${escapeHtml(telNum)}" title="Gọi nhanh ${escapeHtml(h.teacher)} (${escapeHtml(telNum)})" aria-label="Gọi điện">📞</a>`
          : '';
        const remindLines = [
          '🏫 NHẮC LỊCH COI THI — TRƯỜNG THPT SÁNG SƠN',
          `• Giám thị: Thầy/Cô ${h.teacher}`,
          `• Buổi thi: ${h.slot.subject || h.slot.name || 'Buổi thi'}${h.shiftLabel ? ` (${h.shiftLabel})` : ''}`,
          h.slot.date ? `• Ngày: ${h.slot.date}${h.slot.session ? ` (${h.slot.session})` : ''}` : '',
          tStr ? `• Giờ thi: ${tStr}` : '',
          h.isHall ? '• Nhiệm vụ: Giám sát hành lang' : `• Phòng thi: ${h.room} (${h.role})`,
          'Đề nghị Thầy/Cô có mặt trước giờ thi 15 phút. Trân trọng!'
        ].filter(Boolean).join('\n');
        const remindHtml = `<button type="button" class="pmv-remind-btn" data-pmv-remind="${escapeHtml(remindLines)}" title="Gửi tin nhắc coi thi cho ${escapeHtml(h.teacher)}" aria-label="Gửi tin nhắc">📤</button>`;
        return `
          <div class="pmv-slot-card rt-${h.rt.cls}" role="button" tabindex="0" data-pmv-jump-slot="${escapeHtml(h.slot.id)}">
            <div class="pmv-slot-top">
              <strong class="pmv-slot-title" data-pmv-open-tea="${escapeHtml(h.teacher)}">${escapeHtml(h.teacher)}</strong>
              <span class="pmv-slot-top-right">
                ${remindHtml}
                ${callHtml}
                <span class="pmv-badge ${h.isHall ? 'wait' : 'ok'}">${h.isHall ? '🚶 Hành lang' : ('🏫 ' + escapeHtml(h.room) + ' • ' + escapeHtml(h.role))}</span>
              </span>
            </div>
            <div class="pmv-slot-meta">
              ${rtBadge}
              <span>#${h.sIdx + 1}: ${escapeHtml(h.slot.subject || h.slot.name || 'Buổi thi')}</span>
              ${h.shiftLabel ? `<span class="pmv-shift-tag">${escapeHtml(h.shiftLabel)}</span>` : ''}
              ${h.slot.date ? `<span>📅 ${escapeHtml(h.slot.date)}</span>` : ''}
              ${h.slot.session ? `<span>🌤 ${escapeHtml(h.slot.session)}</span>` : ''}
              ${tStr ? `<span>⏰ ${escapeHtml(tStr)}</span>` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>`;
  }

  function wrapCanvasLines(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = [];
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = cur + ' ' + words[i];
      if (ctx.measureText(test).width <= maxWidth) cur = test;
      else { lines.push(cur); cur = words[i]; }
    }
    lines.push(cur);
    return lines;
  }

  function notifyAlert(msg, title, tone) {
    if (typeof global.showAppAlert === 'function') {
      global.showAppAlert(msg, title || 'Thông báo', tone || 'warn');
    } else if (typeof global.showAppToast === 'function') {
      global.showAppToast(msg);
    }
  }

  async function shareRoomAssignmentImage(opts) {
    const { state, slot, roomKeys, roomsObj, hallArr, shiftTitle, timeDetail, examName } = opts;
    if (!roomKeys || !roomKeys.length) {
      notifyAlert('Buổi / ca thi này chưa có dữ liệu phân phòng để xuất ảnh.', 'Xuất ảnh phân phòng', 'warn');
      return;
    }

    const twoCols = roomKeys.length >= 10;
    const scale = 2;
    const W = twoCols ? 1160 : 760;
    const pad = 28;
    const innerW = W - pad * 2;
    const colGap = 20;
    const tblW = twoCols ? Math.floor((innerW - colGap) / 2) : innerW;
    const halfCount = twoCols ? Math.ceil(roomKeys.length / 2) : roomKeys.length;

    const rowH = 38;
    const thH = 40;
    const headerH = 128;

    // Tính trước chiều cao khối hành lang
    const tmpCanvas = document.createElement('canvas');
    const tmpCtx = tmpCanvas.getContext('2d');
    tmpCtx.font = '600 17px "Segoe UI", -apple-system, Arial, sans-serif';
    const hallText = hallArr.length ? `Giám thị Hành lang (${hallArr.length}): ${hallArr.join(' • ')}` : '';
    const hallLines = hallText ? wrapCanvasLines(tmpCtx, hallText, innerW - 32) : [];
    const hallBoxH = hallLines.length ? (hallLines.length * 25 + 28) : 0;

    const tblTotalH = thH + halfCount * rowH;
    const H = pad + headerH + 16 + tblTotalH + (hallBoxH ? (16 + hallBoxH) : 0) + 36;

    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // Nền trắng tinh
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Header xanh đậm bo góc
    const grad = ctx.createLinearGradient(pad, pad, W - pad, pad + headerH);
    grad.addColorStop(0, '#1e3a8a');
    grad.addColorStop(1, '#3730a3');
    ctx.fillStyle = grad;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(pad, pad, innerW, headerH, 14);
    else ctx.rect(pad, pad, innerW, headerH);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#e0e7ff';
    ctx.font = '700 14px "Segoe UI", -apple-system, Arial, sans-serif';
    const orgLine = examName ? `SỞ GD&ĐT PHÚ THỌ • ${examName.toUpperCase()}` : 'SỞ GD&ĐT PHÚ THỌ • PHÂN CÔNG COI THI';
    ctx.fillText(orgLine.slice(0, 88), W / 2, pad + 30);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px "Segoe UI", -apple-system, Arial, sans-serif';
    const mainTitle = shiftTitle
      ? `PHÂN PHÒNG COI THI — ${shiftTitle.toUpperCase()}`
      : `PHÂN PHÒNG COI THI — ${(slot.subject || slot.name || 'BUỔI THI').toUpperCase()}`;
    ctx.fillText(mainTitle.slice(0, 62), W / 2, pad + 68);

    ctx.fillStyle = '#fef08a';
    ctx.font = '700 16px "Segoe UI", -apple-system, Arial, sans-serif';
    const subParts = [];
    if (slot.date) subParts.push(`Ngày ${slot.date}`);
    if (slot.session) subParts.push(slot.session);
    if (timeDetail) subParts.push(timeDetail);
    subParts.push(`${roomKeys.length} phòng`);
    ctx.fillText(subParts.join('  •  '), W / 2, pad + 104);

    // Hàm vẽ 1 bảng (trái hoặc phải)
    const drawTable = (keysSlice, startX, startY) => {
      const colRoomW = 92;
      const colGtW = Math.floor((tblW - colRoomW) / 2);

      // Header bảng
      ctx.fillStyle = '#eef2ff';
      ctx.fillRect(startX, startY, tblW, thH);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(startX, startY, tblW, thH + keysSlice.length * rowH);

      ctx.fillStyle = '#1e3a8a';
      ctx.font = '700 15px "Segoe UI", -apple-system, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Phòng', startX + colRoomW / 2, startY + 25);
      ctx.textAlign = 'left';
      ctx.fillText('Giám thị 1', startX + colRoomW + 12, startY + 25);
      ctx.fillText('Giám thị 2', startX + colRoomW + colGtW + 12, startY + 25);

      // Các đường kẻ cột
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(startX + colRoomW, startY);
      ctx.lineTo(startX + colRoomW, startY + thH + keysSlice.length * rowH);
      ctx.moveTo(startX + colRoomW + colGtW, startY);
      ctx.lineTo(startX + colRoomW + colGtW, startY + thH + keysSlice.length * rowH);
      ctx.stroke();

      keysSlice.forEach((rk, i) => {
        const y = startY + thH + i * rowH;
        if (i % 2 === 1) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(startX + 1, y, tblW - 2, rowH);
        }
        ctx.strokeStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(startX, y);
        ctx.lineTo(startX + tblW, y);
        ctx.stroke();

        const list = Array.isArray(roomsObj[rk]) ? roomsObj[rk] : (roomsObj[rk] ? [roomsObj[rk]] : []);
        const gt1 = list[0] ? String(list[0]) : '—';
        const gt2 = list[1] ? String(list[1]) : '—';

        ctx.fillStyle = '#1e3a8a';
        ctx.font = '700 15px "Segoe UI", -apple-system, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(getDisplayRoomName(state, rk), startX + colRoomW / 2, y + 24);

        ctx.fillStyle = '#0f172a';
        ctx.font = '600 15px "Segoe UI", -apple-system, Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(gt1, startX + colRoomW + 12, y + 24, colGtW - 20);
        ctx.fillText(gt2, startX + colRoomW + colGtW + 12, y + 24, colGtW - 20);
      });
    };

    const tblStartY = pad + headerH + 16;
    if (twoCols) {
      drawTable(roomKeys.slice(0, halfCount), pad, tblStartY);
      drawTable(roomKeys.slice(halfCount), pad + tblW + colGap, tblStartY);
    } else {
      drawTable(roomKeys, pad, tblStartY);
    }

    // Khối Hành lang
    if (hallLines.length) {
      const hy = tblStartY + tblTotalH + 16;
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(pad, hy, innerW, hallBoxH, 10);
      else ctx.rect(pad, hy, innerW, hallBoxH);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#78350f';
      ctx.font = '700 16px "Segoe UI", -apple-system, Arial, sans-serif';
      ctx.textAlign = 'left';
      hallLines.forEach((ln, idx) => {
        ctx.fillText(ln, pad + 16, hy + 28 + idx * 25);
      });
    }

    // Footer nhỏ
    ctx.fillStyle = '#64748b';
    ctx.font = '600 12px "Segoe UI", -apple-system, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Xuất từ TKB All-in-One • ${new Date().toLocaleString('vi-VN')}`, W - pad, H - 12);

    const rawName = `Phan phong coi thi ${shiftTitle || slot.subject || slot.name || 'Ca thi'} ${slot.date || ''}`;
    const safeName = stripVi(rawName)
      .replace(/[^a-z0-9\-\s]+/g, ' ')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-') + '.png';

    const ms = global.__TKB_MOBILE_SAVE__;
    if (ms && typeof ms.canvasToFileSync === 'function') {
      const built = ms.canvasToFileSync(canvas, safeName, 'image/png');
      const st = await ms.shareFileSync(built.file, `Phân phòng coi thi - ${shiftTitle || slot.subject || ''}`);
      if (st === 'shared' || st === 'aborted') return;
      if (ms.isIOS && ms.isIOS()) {
        ms.showIosLongPressImageSheet(built.dataUrl, safeName, `Phân phòng coi thi - ${shiftTitle || slot.subject || ''}`, built.file);
        return;
      }
      ms.triggerNativeAnchorDownload(built.file, safeName);
      return;
    }

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      notifyAlert('Không tạo được tệp ảnh PNG.', 'Lỗi xuất ảnh', 'danger');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function renderRoomAssignments(state, slots, body) {
    if (!slots.length) {
      body.innerHTML = '<div class="pmv-empty">Chưa có buổi thi nào để xem phân phòng.</div>';
      return;
    }
    const assignments = state.assignments || {};
    if (!_activeSlotId || !slots.some((s) => s.id === _activeSlotId)) {
      const ranked = slots
        .map((s) => ({
          s,
          hasRooms: hasAnyAssignedRooms(assignments[s.id]),
          rt: getSlotRealtimeStatus(s)
        }))
        .sort((a, b) => (a.rt.rank - b.rt.rank) || ((b.hasRooms ? 1 : 0) - (a.hasRooms ? 1 : 0)));
      const best = ranked.find((x) => x.rt.rank <= 3 && x.hasRooms) || ranked.find((x) => x.hasRooms) || ranked[0];
      _activeSlotId = best ? best.s.id : slots[0].id;
      _activeShiftIdx = 0;
    }
    const slot = slots.find((s) => s.id === _activeSlotId) || slots[0];
    const asg = assignments[slot.id] || null;
    const subExamDefs = Array.isArray(slot.subExams) ? slot.subExams.filter(Boolean) : [];
    const asgSubExams = (asg && Array.isArray(asg.subExams)) ? asg.subExams : [];
    const hasPerShiftAsg = asgSubExams.some((se) => se && se.rooms && Object.keys(se.rooms).length > 0);

    if (hasPerShiftAsg && _activeShiftIdx >= asgSubExams.length) _activeShiftIdx = 0;

    const shiftSource = hasPerShiftAsg ? asgSubExams[_activeShiftIdx] : null;
    const roomsObj = shiftSource ? (shiftSource.rooms || {}) : ((asg && asg.rooms) || {});
    const hallArr = shiftSource
      ? (Array.isArray(shiftSource.hall) ? shiftSource.hall.filter(Boolean) : [])
      : ((asg && Array.isArray(asg.hall)) ? asg.hall.filter(Boolean) : []);
    const roomKeys = Object.keys(roomsObj).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));

    const shiftTabsHtml = (hasPerShiftAsg && asgSubExams.length > 1)
      ? `<div class="pmv-shift-pills">${asgSubExams.map((se, si) => {
          const def = subExamDefs[si] || se || {};
          const lbl = `Ca ${si + 1}: ${def.subject || ('Môn ' + (si + 1))}`;
          return `<button type="button" class="pmv-shift-pill ${si === _activeShiftIdx ? 'active' : ''}" data-pmv-shift="${si}">${escapeHtml(lbl)}</button>`;
        }).join('')}</div>`
      : '';

    const activeDef = subExamDefs[_activeShiftIdx] || (subExamDefs.length === 1 ? subExamDefs[0] : null);
    const activeShiftDetailHtml = subExamDefs.length
      ? `<div class="pmv-shifts-box pmv-shifts-compact">${(hasPerShiftAsg && activeDef ? [activeDef] : subExamDefs).map((se, si) => formatSubExamLine(se, hasPerShiftAsg ? _activeShiftIdx : si)).join('')}</div>`
      : '';

    const optionsHtml = slots.map((s, idx) => {
      const ok = hasAnyAssignedRooms(assignments[s.id]);
      const lbl = `${ok ? '✅ ' : '⏳ '}#${idx + 1}: ${formatSlotTitle(s)}`;
      return `<option value="${escapeHtml(s.id)}" ${s.id === slot.id ? 'selected' : ''}>${escapeHtml(lbl)}</option>`;
    }).join('');

    const timeStr = formatSlotTime(slot);
    const revShortMap = buildFullToShortTeacherMap();
    let tableHtml = '';
    if (!roomKeys.length) {
      tableHtml = '<div class="pmv-empty">Buổi thi này chưa được xếp phòng trên máy tính.</div>';
    } else {
      const cardsHtml = roomKeys.map((rk) => {
        const list = Array.isArray(roomsObj[rk]) ? roomsObj[rk] : (roomsObj[rk] ? [roomsObj[rk]] : []);
        const gts = list.length >= 2 ? list : [list[0] || '', list[1] || ''];
        const gtRowsHtml = gts.map((rawGt, idx) => {
          const fullGt = rawGt ? String(rawGt).trim() : '';
          const shortGt = fullGt ? formatShortTeacherName(fullGt, revShortMap) : '—';
          const tagCls = idx === 0 ? 'g1' : (idx === 1 ? 'g2' : 'g3');
          return `<div class="pmv-gt-row${fullGt ? ' is-tappable' : ''}"${fullGt ? ` data-pmv-open-tea="${escapeHtml(fullGt)}"` : ''} title="${escapeHtml(fullGt)}"><span class="pmv-gt-tag ${tagCls}">GT${idx + 1}</span><span class="pmv-gt-name${fullGt ? '' : ' is-empty'}">${escapeHtml(shortGt)}</span><button type="button" class="pmv-gt-swap-btn" data-pmv-swap-room="${escapeHtml(rk)}" data-pmv-swap-gt="${idx}" data-pmv-swap-cur="${escapeHtml(fullGt)}" title="${fullGt ? 'Gợi ý &amp; đổi giám thị thay thế' : 'Thêm giám thị từ danh sách rảnh'}" aria-label="${fullGt ? 'Đổi giám thị' : 'Thêm giám thị'}">${fullGt ? '↻' : '+'}</button></div>`;
        }).join('');
        const roomDisp = getDisplayRoomName(state, rk);
        const shiftLbl = (hasPerShiftAsg && activeDef) ? `Ca ${_activeShiftIdx + 1}: ${activeDef.subject || ''}`.trim() : '';
        const roomProctors = gts.map((g, i) => g ? `GT${i + 1}: ${String(g).trim()}` : '').filter(Boolean);
        const roomRemindLines = [
          '🏫 NHẮC LỊCH COI THI — TRƯỜNG THPT SÁNG SƠN',
          `• Phòng thi: ${roomDisp}`,
          roomProctors.length ? `• Giám thị: ${roomProctors.join(' • ')}` : '',
          `• Buổi thi: ${slot.subject || slot.name || 'Buổi thi'}${shiftLbl ? ` (${shiftLbl})` : ''}`,
          slot.date ? `• Ngày: ${slot.date}${slot.session ? ` (${slot.session})` : ''}` : '',
          timeStr ? `• Giờ thi: ${timeStr}` : '',
          'Đề nghị các Thầy/Cô có mặt trước giờ thi 15 phút. Trân trọng!'
        ].filter(Boolean).join('\n');
        return `
          <div class="pmv-room-card">
            <div class="pmv-room-head">
              <span>${escapeHtml(roomDisp)}</span>
              ${roomProctors.length ? `<button type="button" class="pmv-room-remind-btn" data-pmv-remind="${escapeHtml(roomRemindLines)}" title="Gửi tin nhắc cho giám thị ${escapeHtml(roomDisp)}" aria-label="Gửi nhắc">📤</button>` : ''}
            </div>
            <div class="pmv-room-body">${gtRowsHtml}</div>
          </div>
        `;
      }).join('');

      tableHtml = `<div class="pmv-rooms-grid">${cardsHtml}</div>`;
    }

    const hallHtml = hallArr.length
      ? `<div class="pmv-hall-box"><strong>🚶 Hành lang (${hallArr.length}):</strong> ${hallArr.map((h, hIdx) => `<span class="pmv-hall-pill is-tappable" data-pmv-open-tea="${escapeHtml(h)}" title="${escapeHtml(h)}"><span>${escapeHtml(formatShortTeacherName(h, revShortMap))}</span><button type="button" class="pmv-hall-swap-btn" data-pmv-swap-hall="${hIdx}" data-pmv-swap-cur="${escapeHtml(h)}" title="Đổi giám sát hành lang" aria-label="Đổi giám sát">↻</button></span>`).join(' ')}</div>`
      : '';

    _curRenderState = state;
    _curRenderSlots = slots;

    // Giữ cố định thanh tìm kiếm trong DOM để không bao giờ ngắt bộ gõ tiếng Việt (Telex/VNI)
    let searchBar = body.querySelector('#pmvSearchBar');
    let contentWrap = body.querySelector('#pmvRoomsContent');
    if (!searchBar || !contentWrap) {
      body.innerHTML = `
        <div class="pmv-search-bar" id="pmvSearchBar">
          <div class="pmv-search-row">
            <input type="text" inputmode="search" id="pmvTeacherSearch" class="pmv-search-inp" placeholder="🔍 Tìm GV coi phòng nào..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
            <button type="button" id="btnPmvClearSearch" class="pmv-clear-btn" aria-label="Xóa" style="display:none;">✕</button>
          </div>
          <div class="pmv-my-chips" id="pmvMyChipsBar" style="display:none;"></div>
        </div>
        <div id="pmvRoomsContent"></div>
      `;
      searchBar = body.querySelector('#pmvSearchBar');
      contentWrap = body.querySelector('#pmvRoomsContent');
      const searchInp = searchBar.querySelector('#pmvTeacherSearch');
      const clearBtn = searchBar.querySelector('#btnPmvClearSearch');
      let composing = false;

      const syncResultsFromInput = () => {
        _teacherQuery = searchInp.value;
        clearBtn.style.display = _teacherQuery ? 'inline-flex' : 'none';
        renderRoomAssignments(_curRenderState, _curRenderSlots, body);
      };
      searchInp.addEventListener('compositionstart', () => { composing = true; });
      searchInp.addEventListener('compositionend', () => {
        composing = false;
        syncResultsFromInput();
      });
      searchInp.addEventListener('input', (e) => {
        if (composing || (e && e.isComposing)) return;
        syncResultsFromInput();
      });
      clearBtn.addEventListener('click', () => {
        _teacherQuery = '';
        searchInp.value = '';
        clearBtn.style.display = 'none';
        renderRoomAssignments(_curRenderState, _curRenderSlots, body);
        searchInp.focus();
      });
    }

    const searchInp = searchBar.querySelector('#pmvTeacherSearch');
    const clearBtn = searchBar.querySelector('#btnPmvClearSearch');
    const chipsBar = searchBar.querySelector('#pmvMyChipsBar');
    if (searchInp && document.activeElement !== searchInp && searchInp.value !== _teacherQuery) {
      searchInp.value = _teacherQuery;
    }
    if (clearBtn) {
      clearBtn.style.display = _teacherQuery ? 'inline-flex' : 'none';
    }
    if (chipsBar) {
      const pinnedMe = getPinnedMyTeachers();
      if (pinnedMe.length) {
        const curQNorm = stripVi(_teacherQuery).trim();
        chipsBar.style.display = 'flex';
        chipsBar.innerHTML = pinnedMe.map((p) => {
          const isAct = curQNorm && (curQNorm === stripVi(p.query) || curQNorm === stripVi(p.shortLabel));
          return `<button type="button" class="pmv-my-chip${isAct ? ' active' : ''}" data-pmv-pin-q="${escapeHtml(p.query)}">⭐ ${escapeHtml(p.shortLabel)}</button>`;
        }).join('');
        chipsBar.querySelectorAll('.pmv-my-chip').forEach((chip) => {
          chip.addEventListener('click', () => {
            const targetQ = chip.getAttribute('data-pmv-pin-q') || '';
            const same = stripVi(_teacherQuery).trim() === stripVi(targetQ).trim();
            _teacherQuery = same ? '' : targetQ;
            if (searchInp) searchInp.value = _teacherQuery;
            if (clearBtn) clearBtn.style.display = _teacherQuery ? 'inline-flex' : 'none';
            renderRoomAssignments(_curRenderState, _curRenderSlots, body);
          });
        });
      } else {
        chipsBar.style.display = 'none';
        chipsBar.innerHTML = '';
      }
    }

    const shareBtnHtml = roomKeys.length
      ? `<div class="pmv-slot-act-row">
          <button type="button" id="btnPmvSuggestSub" class="pmv-suggest-btn">🔄 Gợi ý giám thị thay</button>
          <button type="button" id="btnPmvShareShiftImg" class="pmv-share-btn">📤 Ảnh Zalo</button>
        </div>`
      : `<button type="button" id="btnPmvSuggestSub" class="pmv-suggest-btn" style="width:100%;">🔄 Gợi ý giám thị rảnh buổi này</button>`;

    if (_teacherQuery.trim()) {
      contentWrap.innerHTML = buildTeacherSearchResults(state, slots, _teacherQuery);
    } else {
      contentWrap.innerHTML = `
        <div class="pmv-slot-picker">
          <select id="pmvSlotSelect" class="pmv-select" title="Chọn buổi thi để xem phân phòng">${optionsHtml}</select>
          ${timeStr ? `<div class="pmv-slot-info">⏰ ${escapeHtml(timeStr)} • ${roomKeys.length} phòng đã xếp</div>` : `<div class="pmv-slot-info">${roomKeys.length} phòng đã xếp</div>`}
          ${shiftTabsHtml}
          ${activeShiftDetailHtml}
          ${shareBtnHtml}
        </div>
        ${tableHtml}
        ${hallHtml}
      `;
    }

    const suggestBtn = contentWrap.querySelector('#btnPmvSuggestSub');
    if (suggestBtn) {
      suggestBtn.addEventListener('click', () => {
        openProctorSuggestModal({
          state,
          slots,
          slot,
          asg,
          hasPerShiftAsg,
          shiftIdx: _activeShiftIdx,
          activeDef,
          targetRoomKey: '',
          targetGtIdx: -1,
          targetHallIdx: -1,
          currentTeacher: '',
          body
        });
      });
    }
    contentWrap.querySelectorAll('[data-pmv-swap-room]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openProctorSuggestModal({
          state,
          slots,
          slot,
          asg,
          hasPerShiftAsg,
          shiftIdx: _activeShiftIdx,
          activeDef,
          targetRoomKey: btn.getAttribute('data-pmv-swap-room') || '',
          targetGtIdx: Number(btn.getAttribute('data-pmv-swap-gt')),
          targetHallIdx: -1,
          currentTeacher: btn.getAttribute('data-pmv-swap-cur') || '',
          body
        });
      });
    });
    contentWrap.querySelectorAll('[data-pmv-swap-hall]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openProctorSuggestModal({
          state,
          slots,
          slot,
          asg,
          hasPerShiftAsg,
          shiftIdx: _activeShiftIdx,
          activeDef,
          targetRoomKey: '',
          targetGtIdx: -1,
          targetHallIdx: Number(btn.getAttribute('data-pmv-swap-hall')),
          currentTeacher: btn.getAttribute('data-pmv-swap-cur') || '',
          body
        });
      });
    });

    const shareBtn = contentWrap.querySelector('#btnPmvShareShiftImg');
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        shareBtn.disabled = true;
        const origTxt = shareBtn.textContent;
        shareBtn.textContent = '⏳ Đang tạo ảnh...';
        try {
          const shiftTitle = (hasPerShiftAsg && activeDef)
            ? `Ca ${_activeShiftIdx + 1}: ${activeDef.subject || ''}`
            : (slot.subject || slot.name || 'Buổi thi');
          const timeDetail = activeDef
            ? [activeDef.issueTime ? `Phát đề ${activeDef.issueTime}` : '', (activeDef.startTime && activeDef.collectTime) ? `${activeDef.startTime}–${activeDef.collectTime}` : (activeDef.startTime || '')].filter(Boolean).join(' • ')
            : timeStr;
          const examName = _activePresetKey !== '__active__'
            ? _activePresetKey
            : (state.activePresetName || '');
          await shareRoomAssignmentImage({ state, slot, roomKeys, roomsObj, hallArr, shiftTitle, timeDetail, examName });
        } finally {
          shareBtn.disabled = false;
          shareBtn.textContent = origTxt;
        }
      });
    }

    contentWrap.querySelectorAll('.pmv-call-btn').forEach((a) => {
      a.addEventListener('click', (e) => e.stopPropagation());
    });
    contentWrap.querySelectorAll('[data-pmv-remind]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const msg = btn.getAttribute('data-pmv-remind') || '';
        if (msg && global.TkbReminderShare && typeof global.TkbReminderShare.shareReminderText === 'function') {
          global.TkbReminderShare.shareReminderText('Nhắc lịch coi thi', msg);
        }
      });
    });
    contentWrap.querySelectorAll('[data-pmv-open-tea]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('.pmv-gt-swap-btn, .pmv-hall-swap-btn')) return;
        if (global.innerWidth > 900) return;
        const tea = (el.dataset.pmvOpenTea || '').trim();
        if (!tea) return;
        if (global.MobilePWA && typeof global.MobilePWA.openQuickTkbModal === 'function') {
          e.preventDefault();
          e.stopPropagation();
          global.MobilePWA.openQuickTkbModal('teacher', tea);
        }
      });
    });
    contentWrap.querySelectorAll('[data-pmv-jump-slot]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('.pmv-call-btn, [data-pmv-open-tea]')) return;
        _activeSlotId = btn.dataset.pmvJumpSlot;
        _teacherQuery = '';
        _activeShiftIdx = 0;
        if (searchInp) searchInp.value = '';
        if (clearBtn) clearBtn.style.display = 'none';
        renderRoomAssignments(state, slots, body);
      });
    });

    const sel = contentWrap.querySelector('#pmvSlotSelect');
    if (sel) {
      sel.addEventListener('change', () => {
        _activeSlotId = sel.value;
        _activeShiftIdx = 0;
        render();
      });
    }
    contentWrap.querySelectorAll('[data-pmv-shift]').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeShiftIdx = Number(btn.dataset.pmvShift) || 0;
        render();
      });
    });
  }

  function saveProctoringStateAfterSwap(state) {
    try {
      if (_activePresetKey && _activePresetKey !== '__active__') {
        const pKey = _activeMode === 'independent' ? PRESETS_INDEP : PRESETS_TKB;
        const presets = loadModePresets(_activeMode);
        if (presets[_activePresetKey]) {
          if (presets[_activePresetKey].state && typeof presets[_activePresetKey].state === 'object') {
            presets[_activePresetKey].state = state;
          } else {
            presets[_activePresetKey] = state;
          }
          localStorage.setItem(pKey, JSON.stringify(presets));
        }
      } else {
        const sKey = _activeMode === 'independent' ? KEY_INDEP : KEY_TKB;
        localStorage.setItem(sKey, JSON.stringify(state));
      }
      if (global.ProctoringManager && typeof global.ProctoringManager.refresh === 'function') {
        global.ProctoringManager.refresh();
      }
      if (global.TodaySummary && typeof global.TodaySummary.refreshHomeCard === 'function') {
        global.TodaySummary.refreshHomeCard();
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function collectProctorCandidates(opts) {
    const { state, slots, slot, asg, hasPerShiftAsg, shiftIdx, activeDef } = opts;
    const revShortMap = buildFullToShortTeacherMap();
    const phoneMap = buildTeacherPhoneMap();

    // 1) Tập tất cả GV có trong hệ thống (Tổ CM + TKB + Phân phòng)
    const candMap = new Map(); // normKey -> { key, name, shortName, dept, subjects: Set, phone }
    const normKey = (s) => stripVi(s).replace(/\s+/g, ' ').trim();
    const resolveFullName = (raw) => {
      const clean = String(raw || '').trim();
      if (!clean || clean === '[object Object]') return '';
      try {
        const bridge = global.__TKB_APP_BRIDGE__;
        const resolver = bridge && typeof bridge.getResolver === 'function' ? bridge.getResolver() : null;
        if (resolver && typeof resolver.getTeacherDisplay === 'function') {
          const d = String(resolver.getTeacherDisplay(clean) || '').trim();
          if (d && d !== '[object Object]') return d;
        }
      } catch (_) {}
      return clean;
    };
    const upsertCand = (rawName, dept, subjs) => {
      if (rawName && typeof rawName === 'object') {
        rawName = rawName.fullName || rawName.name || rawName.code || '';
      }
      const clean = String(rawName || '').trim();
      if (!clean || clean === '[object Object]') return;
      const full = resolveFullName(clean);
      const shortName = formatShortTeacherName(full || clean, revShortMap);
      const kFull = normKey(full || clean);
      const kShort = normKey(shortName);
      if (!kFull) return;
      let rec = candMap.get(kFull) || (kShort && candMap.get(kShort)) || null;
      if (!rec) {
        const ph = phoneMap.get(kFull) || phoneMap.get(kShort) || '';
        rec = { key: kFull, name: full || clean, shortName, dept: dept || '', subjects: new Set(), phone: ph };
        candMap.set(kFull, rec);
        if (kShort && kShort !== kFull) candMap.set(kShort, rec);
      } else {
        if ((full || clean).length > rec.name.length) rec.name = full || clean;
        if (!rec.dept && dept) rec.dept = dept;
        if (!rec.phone) rec.phone = phoneMap.get(kFull) || phoneMap.get(kShort) || '';
      }
      // Bổ sung môn & tổ từ ToChuyenMon.findStaffForTeacher nếu còn thiếu
      if ((!rec.dept || rec.subjects.size === 0) && global.ToChuyenMon && typeof global.ToChuyenMon.findStaffForTeacher === 'function') {
        try {
          const stInfo = global.ToChuyenMon.findStaffForTeacher(clean, rec.name);
          if (stInfo) {
            if (!rec.dept && stInfo.dept) rec.dept = String(stInfo.dept).trim();
            if (stInfo.subject) {
              String(stInfo.subject).split(/[,;/]+/).forEach((x) => {
                const t = x.trim();
                if (t) rec.subjects.add(t);
              });
            }
          }
        } catch (_) {}
      }
      (subjs || []).forEach((s) => {
        const st = String(s || '').trim();
        if (st && st !== '[object Object]') rec.subjects.add(st);
      });
    };

    try {
      if (global.ToChuyenMon && typeof global.ToChuyenMon.loadStaffList === 'function') {
        (global.ToChuyenMon.loadStaffList() || []).forEach((st) => {
          if (!st || !st.name) return;
          const subjs = st.subject ? String(st.subject).split(/[,;/]+/).map((x) => x.trim()).filter(Boolean) : [];
          upsertCand(st.name, st.dept || '', subjs);
        });
      }
    } catch (_) {}

    try {
      const bridge = global.__TKB_APP_BRIDGE__;
      const appSt = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
      const resolver = bridge && typeof bridge.getResolver === 'function' ? bridge.getResolver() : null;
      if (appSt && Array.isArray(appSt.teachersList)) {
        appSt.teachersList.forEach((item) => {
          const code = typeof item === 'string' ? item : (item && (item.name || item.code || item.fullName) || '');
          if (!code) return;
          const full = resolver && typeof resolver.getTeacherDisplay === 'function'
            ? resolver.getTeacherDisplay(code)
            : code;
          let subjs = [];
          if (typeof global.getTeacherSubjectsSet === 'function') {
            try { subjs = Array.from(global.getTeacherSubjectsSet(code) || []); } catch (_) {}
          }
          upsertCand(full || code, '', subjs);
        });
      }
    } catch (_) {}

    // 2) Đếm tổng số buổi coi thi trong đợt & tập GV đang bận trong đúng buổi/ca hiện tại
    const dutyCount = new Map();
    const busyInSlot = new Set();
    const reserveInSlot = new Set();
    const assignments = (state && state.assignments) || {};

    const normT = (t) => stripVi(t).replace(/\s+/g, ' ').trim();
    const addNameToSet = (setObj, raw) => {
      const k = normT(raw);
      if (k) setObj.add(k);
      const sh = normT(formatShortTeacherName(raw, revShortMap));
      if (sh) setObj.add(sh);
    };

    (slots || []).forEach((sl) => {
      const a = assignments[sl.id];
      if (!a) return;
      const seenInThisSlot = new Set();
      const collectRooms = (rObj) => {
        Object.keys(rObj || {}).forEach((rk) => {
          const arr = Array.isArray(rObj[rk]) ? rObj[rk] : (rObj[rk] ? [rObj[rk]] : []);
          arr.forEach((t) => {
            const k = normT(t);
            if (!k) return;
            upsertCand(t, '', []);
            seenInThisSlot.add(k);
          });
        });
      };
      if (Array.isArray(a.subExams) && a.subExams.length) {
        a.subExams.forEach((se) => {
          if (!se) return;
          collectRooms(se.rooms);
          (se.hall || []).forEach((h) => {
            const k = normT(h);
            if (k) { upsertCand(h, '', []); seenInThisSlot.add(k); }
          });
        });
      } else {
        collectRooms(a.rooms);
        (a.hall || []).forEach((h) => {
          const k = normT(h);
          if (k) { upsertCand(h, '', []); seenInThisSlot.add(k); }
        });
      }
      seenInThisSlot.forEach((k) => {
        dutyCount.set(k, (dutyCount.get(k) || 0) + 1);
      });
    });

    if (asg) {
      const curSrc = (hasPerShiftAsg && Array.isArray(asg.subExams) && asg.subExams[shiftIdx]) ? asg.subExams[shiftIdx] : asg;
      Object.values((curSrc && curSrc.rooms) || {}).forEach((arr) => {
        (Array.isArray(arr) ? arr : [arr]).forEach((t) => addNameToSet(busyInSlot, t));
      });
      ((curSrc && curSrc.hall) || []).forEach((h) => addNameToSet(busyInSlot, h));
      ((curSrc && (curSrc.reserves || curSrc.standby)) || (asg.reserves || asg.standby) || []).forEach((r) => addNameToSet(reserveInSlot, r));
    }

    // 3) Kiểm tra bận TKB buổi đó (nếu xác định được Thứ & Sáng/Chiều)
    const busyTkb = new Set();
    const slotDateObj = parseDateYmd(slot && slot.date);
    const slotSessNorm = stripVi(slot && slot.session);
    const isAfternoon = slotSessNorm.includes('chieu');
    if (slotDateObj && slotDateObj.getDay() >= 1 && slotDateObj.getDay() <= 6) {
      try {
        const bridge = global.__TKB_APP_BRIDGE__;
        const appSt = bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
        const resolver = bridge && typeof bridge.getResolver === 'function' ? bridge.getResolver() : null;
        const dow = slotDateObj.getDay(); // 1=T2..6=T7
        const dayColIdx = dow - 1;
        if (appSt && appSt.gridSpec && Array.isArray(appSt.teachersList)) {
          const adjInfo = (typeof global.getSubstituteAdjustedTeacherCells === 'function')
            ? global.getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true })
            : null;
          const tMap = adjInfo && adjInfo.teacherCellsMap instanceof Map ? adjInfo.teacherCellsMap : null;
          const sessIdx = isAfternoon ? 1 : 0;
          const sessions = Array.isArray(appSt.gridSpec.sessions) ? appSt.gridSpec.sessions : [];
          const pCount = (sessions[sessIdx] && Array.isArray(sessions[sessIdx].rows))
            ? sessions[sessIdx].rows.length
            : 5;
          appSt.teachersList.forEach((tItem) => {
            if (!tItem || !tItem.name) return;
            const tCode = String(tItem.name);
            const srcCells = (tMap && tMap.has(tCode))
              ? tMap.get(tCode)
              : (tItem.timetable && tItem.timetable.cells);
            const sessArr = srcCells && srcCells[sessIdx];
            if (!Array.isArray(sessArr)) return;
            let hasSlot = false;
            for (let pIdx = 0; pIdx < pCount; pIdx++) {
              const cell = sessArr[pIdx] && sessArr[pIdx][dayColIdx];
              if (!cell) continue;
              if (Array.isArray(cell) ? cell.length > 0 : Boolean(cell.subject || cell.className || cell.teacher || cell.raw)) {
                hasSlot = true;
                break;
              }
            }
            if (hasSlot) {
              addNameToSet(busyTkb, tCode);
              if (tItem.displayName) addNameToSet(busyTkb, tItem.displayName);
              if (resolver && typeof resolver.getTeacherDisplay === 'function') {
                addNameToSet(busyTkb, resolver.getTeacherDisplay(tCode));
              }
            }
          });
        }
      } catch (_) {}
    }

    // 4) Kiểm tra đơn Báo nghỉ GV cùng ngày/buổi
    const onLeaveSet = new Set();
    if (slotDateObj && global.LeavePlanner && typeof global.LeavePlanner.getEntriesForDate === 'function') {
      try {
        const iso = `${slotDateObj.getFullYear()}-${String(slotDateObj.getMonth() + 1).padStart(2, '0')}-${String(slotDateObj.getDate()).padStart(2, '0')}`;
        const entries = global.LeavePlanner.getEntriesForDate(iso) || [];
        entries.forEach((lv) => {
          const lvSess = stripVi(lv && (lv.session || lv.scopeLabel || ''));
          const matchesSess = !lvSess || lvSess.includes('ca ngay') || (isAfternoon ? lvSess.includes('chieu') : lvSess.includes('sang'));
          if (matchesSess) {
            addNameToSet(onLeaveSet, lv.teacherName);
            addNameToSet(onLeaveSet, lv.teacherDisplay);
          }
        });
      } catch (_) {}
    }

    // 5) Nhận diện môn đang thi để tránh phân trùng môn
    const examSubjNorm = stripVi((activeDef && activeDef.subject) || (slot && slot.subject) || '');
    const examTokens = examSubjNorm
      .split(/[\s,;/\-–+()]+/)
      .map((x) => x.trim())
      .filter((x) => x.length >= 2 && !['thi', 'mon', 'lop', 'khoi', 'dot', 'lan', 'cum', 'hk1', 'hk2', 'kt', 'ks'].includes(x));

    const results = [];
    const seenRecs = new Set();
    candMap.forEach((rec) => {
      if (!rec || seenRecs.has(rec)) return;
      seenRecs.add(rec);
      const kFull = rec.key;
      const kShort = normT(rec.shortName);
      if (busyInSlot.has(kFull) || busyInSlot.has(kShort)) return;
      if (onLeaveSet.has(kFull) || onLeaveSet.has(kShort)) return;
      if (busyTkb.has(kFull) || busyTkb.has(kShort)) return;

      const isReserve = reserveInSlot.has(kFull) || reserveInSlot.has(kShort);
      const count = dutyCount.get(kFull) || dutyCount.get(kShort) || 0;
      const subjList = Array.from(rec.subjects);
      const isSameSubject = examTokens.length > 0 && subjList.some((s) => {
        const sn = stripVi(s);
        return examTokens.some((tok) => sn === tok || (tok.length >= 3 && sn.includes(tok)) || (sn.length >= 3 && tok.includes(sn)));
      });

      results.push({
        name: rec.name,
        shortName: rec.shortName,
        dept: rec.dept,
        subjectsText: subjList.slice(0, 3).join(', '),
        phone: rec.phone,
        isReserve,
        isSameSubject,
        dutyCount: count
      });
    });

    results.sort((a, b) => {
      if (a.isReserve !== b.isReserve) return a.isReserve ? -1 : 1;
      if (a.isSameSubject !== b.isSameSubject) return a.isSameSubject ? 1 : -1;
      if (a.dutyCount !== b.dutyCount) return a.dutyCount - b.dutyCount;
      return a.shortName.localeCompare(b.shortName, 'vi');
    });
    return results;
  }

  function openProctorSuggestModal(opts) {
    const { state, slots, slot, asg, hasPerShiftAsg, shiftIdx, activeDef, targetRoomKey, targetGtIdx, targetHallIdx, currentTeacher, body } = opts;
    const old = document.getElementById('pmvSuggestBackdrop');
    if (old) old.remove();

    const isSwapMode = Boolean((targetRoomKey && targetGtIdx >= 0) || targetHallIdx >= 0);
    const roomDisp = targetRoomKey ? getDisplayRoomName(state, targetRoomKey) : '';
    const roleDesc = targetRoomKey
      ? `${roomDisp} • GT${targetGtIdx + 1}${currentTeacher ? ` (${currentTeacher})` : ''}`
      : (targetHallIdx >= 0 ? `Hành lang${currentTeacher ? ` (${currentTeacher})` : ''}` : formatSlotTitle(slot));
    const examTitle = (activeDef && activeDef.subject) || (slot && slot.subject) || (slot && slot.name) || 'Buổi thi';
    const timeStr = formatSlotTime(slot);

    const allCands = collectProctorCandidates(opts);
    let hideSameSubj = true;
    let q = '';

    const backdrop = document.createElement('div');
    backdrop.id = 'pmvSuggestBackdrop';
    backdrop.className = 'pmv-sub-backdrop';
    document.body.appendChild(backdrop);

    const closeModal = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

    const renderList = () => {
      const qn = stripVi(q).trim();
      const filtered = allCands.filter((c) => {
        if (hideSameSubj && c.isSameSubject && !c.isReserve) return false;
        if (!qn) return true;
        return stripVi(c.name).includes(qn) || stripVi(c.shortName).includes(qn) || stripVi(c.subjectsText).includes(qn) || stripVi(c.dept).includes(qn);
      });
      const listHost = backdrop.querySelector('#pmvSugList');
      const cntEl = backdrop.querySelector('#pmvSugCount');
      if (cntEl) cntEl.textContent = `${filtered.length} GV rảnh`;
      if (!listHost) return;
      if (!filtered.length) {
        listHost.innerHTML = `<div class="pmv-empty">Không tìm thấy GV rảnh phù hợp${hideSameSubj ? ' (thử tắt lọc "Tránh trùng môn")' : ''}.</div>`;
        return;
      }
      listHost.innerHTML = filtered.map((c, idx) => {
        const metaParts = [];
        if (c.subjectsText) metaParts.push(c.subjectsText);
        if (c.dept && !stripVi(c.subjectsText).includes(stripVi(c.dept))) metaParts.push(c.dept);
        const badges = [];
        if (c.isReserve) badges.push('<span class="pmv-sug-tag is-res">Dự phòng</span>');
        if (c.isSameSubject) badges.push('<span class="pmv-sug-tag is-warn">Trùng môn</span>');
        badges.push(`<span class="pmv-sug-tag is-cnt">${c.dutyCount} buổi</span>`);

        const inviteMsg = [
          `Kính gửi Thầy/Cô ${c.name},`,
          `Nhà trường kính nhờ Thầy/Cô coi thi thay${roomDisp ? ` tại ${roomDisp} (GT${targetGtIdx + 1})` : (targetHallIdx >= 0 ? ' (Giám sát hành lang)' : '')}:`,
          `• Buổi thi: ${examTitle}`,
          slot.date ? `• Ngày: ${slot.date}${slot.session ? ` (${slot.session})` : ''}` : '',
          timeStr ? `• Giờ: ${timeStr}` : '',
          'Rất mong Thầy/Cô hỗ trợ. Trân trọng cảm ơn!'
        ].filter(Boolean).join('\n');

        return `
          <div class="pmv-sug-row">
            <div class="pmv-sug-info is-clickable" data-sug-open-tea="${escapeHtml(c.name)}" title="Chạm xem nhanh TKB của ${escapeHtml(c.name)}">
              <div class="pmv-sug-name">${escapeHtml(c.name)} <span style="opacity:0.45;font-size:12px;">›</span></div>
              <div class="pmv-sug-meta">${escapeHtml(metaParts.join(' • ') || 'Giáo viên')}</div>
              <div class="pmv-sug-tags">${badges.join('')}</div>
            </div>
            <div class="pmv-sug-acts">
              ${c.phone ? `<a class="pmv-sug-btn is-call" href="tel:${escapeHtml(c.phone)}" title="Gọi ${escapeHtml(c.phone)}">📞</a>` : ''}
              <button type="button" class="pmv-sug-btn is-msg" data-sug-msg="${escapeHtml(inviteMsg)}" title="Nhắn Zalo mời coi thay">📤</button>
              ${isSwapMode ? `<button type="button" class="pmv-sug-btn is-pick" data-sug-pick="${idx}">✓ Đổi</button>` : ''}
            </div>
          </div>
        `;
      }).join('');

      listHost.querySelectorAll('[data-sug-open-tea]').forEach((el) => {
        el.addEventListener('click', () => {
          const tea = (el.getAttribute('data-sug-open-tea') || '').trim();
          if (tea && global.MobilePWA && typeof global.MobilePWA.openQuickTkbModal === 'function') {
            global.MobilePWA.openQuickTkbModal('teacher', tea);
          }
        });
      });

      listHost.querySelectorAll('[data-sug-msg]').forEach((b) => {
        b.addEventListener('click', () => {
          const msg = b.getAttribute('data-sug-msg') || '';
          if (msg && global.TkbReminderShare && typeof global.TkbReminderShare.shareReminderText === 'function') {
            global.TkbReminderShare.shareReminderText('Mời coi thi thay', msg);
          }
        });
      });

      listHost.querySelectorAll('[data-sug-pick]').forEach((b) => {
        b.addEventListener('click', () => {
          const pick = filtered[Number(b.getAttribute('data-sug-pick'))];
          if (!pick || !asg) return;
          const targetObj = (hasPerShiftAsg && Array.isArray(asg.subExams) && asg.subExams[shiftIdx]) ? asg.subExams[shiftIdx] : asg;
          if (targetRoomKey && targetGtIdx >= 0) {
            if (!targetObj.rooms) targetObj.rooms = {};
            const arr = Array.isArray(targetObj.rooms[targetRoomKey]) ? targetObj.rooms[targetRoomKey].slice() : [];
            while (arr.length <= targetGtIdx) arr.push('');
            arr[targetGtIdx] = pick.name;
            targetObj.rooms[targetRoomKey] = arr;
          } else if (targetHallIdx >= 0) {
            if (!Array.isArray(targetObj.hall)) targetObj.hall = [];
            targetObj.hall[targetHallIdx] = pick.name;
          }
          saveProctoringStateAfterSwap(state);
          closeModal();
          renderRoomAssignments(state, slots, body);
          if (global.showAppToast) {
            global.showAppToast(`✓ Đã đổi sang ${pick.name} (${roomDisp || 'Hành lang'})!`);
          }
        });
      });
    };

    backdrop.innerHTML = `
      <div class="pmv-sub-card" role="dialog" aria-modal="true" aria-label="Gợi ý giám thị thay thế">
        <div class="pmv-sub-head">
          <div style="display:flex;align-items:flex-start;gap:8px;min-width:0;">
            <span aria-hidden="true" style="font-size:16px;line-height:1.2;flex-shrink:0;">🔄</span>
            <div style="min-width:0;">
              <div class="pmv-sub-title">${isSwapMode ? 'Đổi giám thị thay thế' : 'Gợi ý giám thị rảnh'}</div>
              <div class="pmv-sub-sub">${escapeHtml(roleDesc)}</div>
            </div>
          </div>
          <button type="button" class="pmv-sub-close" id="btnClosePmvSug" aria-label="Đóng">✕</button>
        </div>
        <div class="pmv-sub-tools">
          <input type="text" id="inpPmvSugSearch" class="pmv-search-inp" placeholder="🔍 Tìm tên GV, môn, tổ..." autocomplete="off" />
          <div class="pmv-sub-bar">
            <label class="pmv-sub-chk">
              <input type="checkbox" id="chkPmvHideSameSubj" checked />
              <span>Tránh trùng môn thi</span>
            </label>
            <span class="pmv-sub-cnt" id="pmvSugCount">0 GV rảnh</span>
          </div>
        </div>
        <div class="pmv-sub-body" id="pmvSugList"></div>
      </div>
    `;

    backdrop.querySelector('#btnClosePmvSug')?.addEventListener('click', closeModal);
    backdrop.querySelector('#chkPmvHideSameSubj')?.addEventListener('change', (e) => {
      hideSameSubj = Boolean(e.target && e.target.checked);
      renderList();
    });
    const inp = backdrop.querySelector('#inpPmvSugSearch');
    if (inp) {
      inp.addEventListener('input', () => {
        q = inp.value || '';
        renderList();
      });
    }
    renderList();
  }

  function render() {
    const el = ensureModal();
    const stTkb = loadModeState('tkb');
    const stInd = loadModeState('independent');
    const prTkb = loadModePresets('tkb');
    const prInd = loadModePresets('independent');
    const hasTkb = !!((stTkb && Array.isArray(stTkb.slots) && stTkb.slots.length) || Object.keys(prTkb).length);
    const hasInd = !!((stInd && Array.isArray(stInd.slots) && stInd.slots.length) || Object.keys(prInd).length);

    if (_activeMode === 'tkb' && !hasTkb && hasInd) _activeMode = 'independent';
    if (_activeMode === 'independent' && !hasInd && hasTkb) _activeMode = 'tkb';

    const modeRow = el.querySelector('#pmvModeRow');
    modeRow.style.display = (hasTkb && hasInd) ? 'grid' : 'none';
    el.querySelectorAll('.pmv-mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.pmvMode === _activeMode);
    });
    el.querySelectorAll('.pmv-tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.pmvTab === _activeTab);
    });

    const activeState = _activeMode === 'independent' ? stInd : stTkb;
    const presetsMap = _activeMode === 'independent' ? prInd : prTkb;
    const presetNames = Object.keys(presetsMap).sort((a, b) => a.localeCompare(b, 'vi'));

    // Hiển thị dropdown chọn kỳ thi nếu có ít nhất 1 kỳ thi đã lưu
    const presetWrap = el.querySelector('#pmvPresetWrap');
    const presetSel = el.querySelector('#pmvPresetSelect');
    if (_activePresetKey !== '__active__' && !presetsMap[_activePresetKey]) {
      _activePresetKey = '__active__';
    }
    if (presetWrap && presetSel) {
      if (presetNames.length > 0) {
        presetWrap.style.display = 'block';
        const curName = (activeState && activeState.activePresetName) ? activeState.activePresetName : 'Kỳ thi đang mở';
        const opts = [
          `<option value="__active__" ${_activePresetKey === '__active__' ? 'selected' : ''}>📌 ${escapeHtml(curName)} (Hiện tại)</option>`
        ].concat(
          presetNames.map((name) => `<option value="${escapeHtml(name)}" ${_activePresetKey === name ? 'selected' : ''}>📝 ${escapeHtml(name)}</option>`)
        );
        presetSel.innerHTML = opts.join('');
      } else {
        presetWrap.style.display = 'none';
      }
    }

    const state = (_activePresetKey !== '__active__' && presetsMap[_activePresetKey])
      ? presetsMap[_activePresetKey]
      : activeState;
    const subEl = el.querySelector('#pmvSub');
    const body = el.querySelector('#pmvBody');

    if (!state || !Array.isArray(state.slots) || !state.slots.length) {
      subEl.textContent = 'Chưa có dữ liệu kỳ thi (hãy đồng bộ từ PC)';
      body.innerHTML = '<div class="pmv-empty">Chưa có lịch thi nào được lưu trên thiết bị này.<br>Hãy đẩy dữ liệu từ PC lên Cloud rồi bấm <strong>Tải về máy</strong>.</div>';
      return;
    }

    function parseSlotSortMeta(sl, idx) {
      let dateTs = Number.MAX_SAFE_INTEGER;
      const rawD = String((sl && sl.date) || '').trim();
      let m = rawD.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (m) {
        dateTs = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)).getTime();
      } else {
        m = rawD.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
        if (m) dateTs = new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10)).getTime();
      }
      const sNorm = stripVi((sl && sl.session) || '').toLowerCase();
      const sessRank = sNorm.includes('sang') ? 0 : (sNorm.includes('chieu') ? 1 : (sNorm.includes('toi') ? 2 : 3));
      const firstT = String((sl && (sl.workStart || sl.timeStart || sl.time || (Array.isArray(sl.subExams) && sl.subExams[0] ? (sl.subExams[0].startTime || sl.subExams[0].time || '') : ''))) || '');
      const hm = firstT.match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
      const startMins = hm ? (parseInt(hm[1], 10) * 60 + parseInt(hm[2], 10)) : 9999;
      return { dateTs, sessRank, startMins, idx };
    }
    const slots = state.slots
      .map((sl, idx) => ({ sl, meta: parseSlotSortMeta(sl, idx) }))
      .sort((a, b) => (a.meta.dateTs - b.meta.dateTs) || (a.meta.sessRank - b.meta.sessRank) || (a.meta.startMins - b.meta.startMins) || (a.meta.idx - b.meta.idx))
      .map((x) => x.sl);
    const assignedCnt = slots.filter((s) => hasAnyAssignedRooms(state.assignments && state.assignments[s.id])).length;
    const examTitle = _activePresetKey !== '__active__'
      ? `${_activePresetKey} • `
      : (state.activePresetName ? `${state.activePresetName} • ` : '');
    subEl.textContent = `${examTitle}${slots.length} buổi (đã xếp ${assignedCnt}/${slots.length})`;

    if (_activeTab === 'rooms') renderRoomAssignments(state, slots, body);
    else renderScheduleList(state, slots, body);
  }

  function open(defaultTab, opts) {
    if (defaultTab) _activeTab = defaultTab;
    const asPopup = !!(opts && opts.asPopup);
    render();
    const modal = ensureModal();
    modal.classList.add('open');
    if (global.innerWidth <= 900 && !asPopup) {
      document.body.classList.add('mp-exam-tab-active');
      if (global.MobilePWA && typeof global.MobilePWA.syncBottomNavActive === 'function') {
        global.MobilePWA.syncBottomNavActive('exam');
      }
      global.scrollTo(0, 0);
    } else {
      document.body.classList.remove('mp-exam-tab-active');
    }
    if (_refreshTimer) clearInterval(_refreshTimer);
    _refreshTimer = setInterval(() => {
      if (!_modalEl || !_modalEl.classList.contains('open')) return;
      const activeEl = document.activeElement;
      if ((activeEl && activeEl.id === 'pmvTeacherSearch') || _teacherQuery.trim()) return;
      render();
    }, 30000);
  }

  function close() {
    if (_modalEl) _modalEl.classList.remove('open');
    document.body.classList.remove('mp-exam-tab-active');
    if (_refreshTimer) {
      clearInterval(_refreshTimer);
      _refreshTimer = null;
    }
  }

  function injectMoreMenuItem() {
    const grid = document.querySelector('#mobileMoreSheet .mobile-more-grid');
    if (!grid || document.getElementById('btnMoreProcMobileView')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnMoreProcMobileView';
    btn.className = 'mm-item';
    btn.style.cssText = 'grid-column:span 2;background:#f5f3ff;border-color:#c4b5fd;color:#5b21b6;';
    btn.innerHTML = '<span>📝</span>Lịch thi &amp; Phân phòng coi thi (Chỉ xem)';
    btn.addEventListener('click', () => {
      document.getElementById('mobileMoreSheet')?.classList.remove('open');
      open('schedule');
    });
    const installBtn = document.getElementById('btnPwaInstallItem');
    if (installBtn && installBtn.parentElement === grid) {
      installBtn.insertAdjacentElement('beforebegin', btn);
    } else {
      grid.appendChild(btn);
    }
  }

  function init() {
    setTimeout(injectMoreMenuItem, 160);
    const refreshOnVisible = () => {
      if (document.visibilityState === 'hidden') return;
      if (!_modalEl || !_modalEl.classList.contains('open')) return;
      const activeEl = document.activeElement;
      if ((activeEl && activeEl.id === 'pmvTeacherSearch') || _teacherQuery.trim()) return;
      render();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refreshOnVisible();
    });
    global.addEventListener('pageshow', refreshOnVisible);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.ProcMobileView = { open, close };
})(window);
