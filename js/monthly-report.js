/**
 * Báo cáo Tổng hợp Tháng / Học kỳ (Xuất Excel 5 sheet chuẩn hành chính)
 * + Tiện ích chia sẻ tin nhắc Dạy thay / Coi thi 1 chạm (Zalo / Share Sheet / Clipboard)
 * Đồng bộ PC (.exe) và Web/Mobile PWA.
 */
(function (global) {
  'use strict';

  const SCHOOL_UPPER = 'SỞ GD&ĐT PHÚ THỌ';
  const SCHOOL_NAME = 'TRƯỜNG THPT SÁNG SƠN';
  const SUB_DOW_OFFSET = { HAI: 0, BA: 1, 'TƯ': 2, TU: 2, 'NĂM': 3, NAM: 3, 'SÁU': 4, SAU: 4, 'BẢY': 5, BAY: 5 };

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripVi(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toIsoDate(dt) {
    if (!(dt instanceof Date) || isNaN(dt.getTime())) return '';
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  function formatViDate(isoOrDate) {
    if (!isoOrDate) return '';
    if (isoOrDate instanceof Date) {
      return `${pad2(isoOrDate.getDate())}/${pad2(isoOrDate.getMonth() + 1)}/${isoOrDate.getFullYear()}`;
    }
    const m = String(isoOrDate).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${pad2(m[3])}/${pad2(m[2])}/${m[1]}`;
    return String(isoOrDate);
  }

  function parseFlexibleDate(raw) {
    if (!raw) return null;
    if (raw instanceof Date && !isNaN(raw.getTime())) {
      return new Date(raw.getFullYear(), raw.getMonth(), raw.getDate());
    }
    const s = String(raw).trim();
    if (!s) return null;
    // YYYY-MM-DD
    let m = s.match(/(20\d{2})[.\-_\/](\d{1,2})[.\-_\/](\d{1,2})/);
    if (m) {
      const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      if (!isNaN(dt.getTime())) return dt;
    }
    // dd/mm/yyyy
    m = s.match(/(\d{1,2})[.\-_\/](\d{1,2})[.\-_\/](20\d{2})/);
    if (m) {
      const dt = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
      if (!isNaN(dt.getTime())) return dt;
    }
    // Timestamp number
    if (/^\d{12,14}$/.test(s)) {
      const dt = new Date(Number(s));
      if (!isNaN(dt.getTime())) return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    }
    return null;
  }

  function notifyToast(msg, tone) {
    if (typeof global.showAppToast === 'function') {
      global.showAppToast(msg);
      return;
    }
    const old = document.getElementById('mrInlineToast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'mrInlineToast';
    el.className = 'mr-toast' + (tone === 'warn' ? ' is-warn' : '');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => { el.classList.add('show'); }, 10);
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  // ==================== CHIA SẺ TIN NHẮC 1 CHẠM (DẠY THAY / COI THI) ====================
  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (_) {
      return false;
    }
  }

  async function shareReminderText(title, text) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return false;
    const isDesktop = !!global.__FET_DESKTOP_BRIDGE__;
    const isMobile = !isDesktop && (
      /Android|iPhone|iPad|iPod|Mobile/i.test((navigator && navigator.userAgent) || '') ||
      (typeof global.innerWidth === 'number' && global.innerWidth <= 900)
    );

    if (isMobile && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: title || 'Thông báo TKB — Trường THPT Sáng Sơn',
          text: cleanText
        });
        return true;
      } catch (err) {
        if (err && err.name === 'AbortError') return false;
      }
    }

    const copied = await copyTextToClipboard(cleanText);
    if (copied) {
      notifyToast('✅ Đã chép tin nhắc — dán vào Zalo để gửi');
      return true;
    }
    notifyToast('⚠️ Không thể sao chép tự động, vui lòng thử lại', 'warn');
    return false;
  }

  global.TkbReminderShare = {
    shareReminderText,
    copyTextToClipboard
  };

  // ==================== BẢN ĐỒ HỌ TÊN & TỔ CHUYÊN MÔN ====================
  function buildTeacherDirectory() {
    const aliasToCanonical = new Map(); // norm -> { fullName, shortName, dept }
    const allTeachers = new Map(); // normFull -> { fullName, shortName, dept }

    const register = (shortName, fullName, dept) => {
      const full = String(fullName || shortName || '').trim();
      const sh = String(shortName || full || '').trim();
      if (!full) return;
      const key = stripVi(full);
      const prev = allTeachers.get(key) || { fullName: full, shortName: sh, dept: '' };
      if (full.length > prev.fullName.length) prev.fullName = full;
      if (sh && (!prev.shortName || sh.length < prev.shortName.length)) prev.shortName = sh;
      if (dept && !prev.dept) prev.dept = String(dept).trim();
      allTeachers.set(key, prev);
      aliasToCanonical.set(key, prev);
      if (sh) aliasToCanonical.set(stripVi(sh), prev);
    };

    // 1. Name map (short -> full)
    try {
      const rawMap = localStorage.getItem('fet_teacher_namemap_v1');
      if (rawMap) {
        const obj = JSON.parse(rawMap) || {};
        Object.keys(obj).forEach((sh) => {
          const val = obj[sh];
          const full = typeof val === 'string' ? val : (val && (val.fullName || val.name)) || sh;
          const dept = val && typeof val === 'object' ? (val.dept || val.group || '') : '';
          register(sh, full, dept);
        });
      }
    } catch (_) {}

    // 2. Tổ chuyên môn
    try {
      if (global.ToChuyenMon && typeof global.ToChuyenMon.getAllDepts === 'function') {
        const depts = global.ToChuyenMon.getAllDepts() || [];
        depts.forEach((d) => {
          const dName = d && (d.name || d.title || d.label) || '';
          const members = (d && Array.isArray(d.members)) ? d.members : [];
          members.forEach((m) => {
            if (!m) return;
            const sh = typeof m === 'string' ? m : (m.shortName || m.code || m.name || '');
            const full = typeof m === 'string' ? m : (m.fullName || m.name || sh);
            register(sh, full, dName);
          });
        });
      }
    } catch (_) {}

    // 3. Fallback custom groups
    try {
      const rawCg = localStorage.getItem('fet_custom_teacher_groups_v1');
      if (rawCg) {
        const cg = JSON.parse(rawCg) || {};
        Object.keys(cg).forEach((tName) => {
          const dept = cg[tName];
          if (dept) register(tName, tName, dept);
        });
      }
    } catch (_) {}

    const resolve = (rawName) => {
      const clean = String(rawName || '').trim();
      if (!clean) return null;
      const n = stripVi(clean);
      if (aliasToCanonical.has(n)) return aliasToCanonical.get(n);
      // Try matching suffix / short label in parentheses e.g. "Nguyễn Văn A (A)"
      const paren = clean.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
      if (paren) {
        const n1 = stripVi(paren[1]);
        const n2 = stripVi(paren[2]);
        if (aliasToCanonical.has(n1)) return aliasToCanonical.get(n1);
        if (aliasToCanonical.has(n2)) return aliasToCanonical.get(n2);
        return { fullName: paren[1].trim(), shortName: paren[2].trim(), dept: '' };
      }
      return { fullName: clean, shortName: clean, dept: '' };
    };

    const deptSet = new Set();
    allTeachers.forEach((t) => { if (t.dept) deptSet.add(t.dept); });

    return {
      allTeachers,
      resolve,
      depts: Array.from(deptSet).sort((a, b) => a.localeCompare(b, 'vi'))
    };
  }

  function classifyLeaveType(entry) {
    const raw = stripVi(
      `${(entry && entry.leaveType) || ''} ${(entry && entry.type) || ''} ${(entry && entry.reason) || ''} ${(entry && entry.note) || ''}`
    );
    if (/(cong tac|tap huan|hoi thi|hop|chuyen mon|coi thi|cham thi|doan|ngoai khoa|di hoc|boi duong|cu di|giam khao)/.test(raw)) {
      return 'business';
    }
    return 'personal';
  }

  function countLeaveSessions(entry) {
    const sess = stripVi((entry && (entry.session || entry.buoi)) || '');
    if (/(ca ngay|sang.*chieu|2 buoi|full)/.test(sess)) return 2;
    return 1;
  }

  // ==================== THU THẬP DỮ LIỆU 4 NGUỒN TRONG KHOẢNG NGÀY ====================
  function collectReportData(fromIso, toIso) {
    const dir = buildTeacherDirectory();
    const fromDt = parseFlexibleDate(fromIso);
    const toDt = parseFlexibleDate(toIso);
    const minTs = fromDt ? fromDt.getTime() : 0;
    const maxTs = toDt ? toDt.getTime() : Number.MAX_SAFE_INTEGER;
    const inRange = (dt) => dt && dt.getTime() >= minTs && dt.getTime() <= maxTs;

    const teacherMap = new Map(); // normFull -> metrics
    const ensureRow = (rawName) => {
      const info = dir.resolve(rawName);
      if (!info || !info.fullName) return null;
      const key = stripVi(info.fullName);
      if (!teacherMap.has(key)) {
        teacherMap.set(key, {
          fullName: info.fullName,
          shortName: info.shortName || info.fullName,
          dept: info.dept || 'Chưa phân tổ',
          leavePersonal: 0,
          leaveBusiness: 0,
          leaveTotal: 0,
          subTaught: 0,
          subMakeup: 0,
          proctorCount: 0,
          obsGiven: 0,
          obsReceived: 0
        });
      }
      return teacherMap.get(key);
    };

    // Pre-populate known teachers so teachers with 0 activity can optionally be visible or filtered
    dir.allTeachers.forEach((t) => { ensureRow(t.fullName); });

    const leaveDetails = [];
    const subDetails = [];
    const proctorDetails = [];
    const obsDetails = [];
    let undatedSubSchedules = 0;

    // 1. BÁO NGHỈ (từ CloudSync cache)
    try {
      const cached = (global.CloudSync && typeof global.CloudSync.getCachedLeaveEntries === 'function')
        ? global.CloudSync.getCachedLeaveEntries()
        : JSON.parse(localStorage.getItem('tkb_web_leave_cache_v1') || '{"entries":[]}');
      const entries = (cached && Array.isArray(cached.entries)) ? cached.entries : [];
      entries.forEach((e) => {
        if (!e) return;
        const st = stripVi(e.status || '');
        if (st.includes('huy') || st.includes('cancel') || st.includes('tu choi')) return;
        const dt = parseFlexibleDate(e.date || e.ngay || e.leaveDate);
        if (!inRange(dt)) return;
        const tName = e.teacher || e.teacherName || e.fullName || e.name || '';
        const row = ensureRow(tName);
        if (!row) return;
        const kind = classifyLeaveType(e);
        const sessCount = countLeaveSessions(e);
        if (kind === 'business') row.leaveBusiness += sessCount;
        else row.leavePersonal += sessCount;
        row.leaveTotal += sessCount;
        leaveDetails.push({
          dateTs: dt.getTime(),
          dateStr: formatViDate(dt),
          teacher: row.fullName,
          dept: row.dept,
          session: e.session || e.buoi || '1 buổi',
          sessions: sessCount,
          kindLabel: kind === 'business' ? 'Công tác / Chuyên môn' : 'Việc riêng',
          reason: e.reason || e.note || ''
        });
      });
    } catch (_) {}

    // 2. DẠY THAY / DẠY BÙ (từ tkb_tool_schedules_v2 & tkb_tool_drafts_v1)
    try {
      const seenSubKey = new Set();
      const rawStore = localStorage.getItem('tkb_tool_schedules_v2');
      const rawDrafts = localStorage.getItem('tkb_tool_drafts_v1');
      const draftsObj = rawDrafts ? (JSON.parse(rawDrafts) || {}) : {};
      const storeObj = rawStore ? (JSON.parse(rawStore) || {}) : {};
      const itemsMap = (storeObj && storeObj.items && typeof storeObj.items === 'object') ? storeObj.items : {};

      Object.keys(itemsMap).forEach((schedId) => {
        const item = itemsMap[schedId];
        if (!item) return;
        let baseDate = parseFlexibleDate(item.effectiveDate) || parseFlexibleDate(item.name) || parseFlexibleDate(item.title);
        let dateEstimated = false;
        if (!baseDate && item.updatedAt) {
          baseDate = parseFlexibleDate(String(item.updatedAt));
          dateEstimated = true;
        }
        if (!baseDate) {
          undatedSubSchedules++;
          return;
        }
        // Normalize baseDate to Monday of its week so HAI=0..BAY=5 maps accurately
        const dow = baseDate.getDay();
        const monday = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - (dow === 0 ? 6 : dow - 1));

        let plans = [];
        if (Array.isArray(item.versions) && item.versions.length) {
          const mode = item.lastVersionMode || '';
          if (mode === 'original') return;
          const hitV = (mode && mode !== 'combined')
            ? item.versions.find((v) => v && v.id === mode)
            : null;
          if (hitV && Array.isArray(hitV.plan)) plans = hitV.plan.slice();
          else item.versions.forEach((v) => { if (v && Array.isArray(v.plan)) plans.push(...v.plan); });
        } else if (Array.isArray(item.plan)) {
          plans = item.plan.slice();
        }
        if (!plans.length && draftsObj[schedId]) {
          const dVal = draftsObj[schedId];
          if (Array.isArray(dVal)) plans = dVal.slice();
          else if (dVal && Array.isArray(dVal.plan)) plans = dVal.plan.slice();
        }

        plans.forEach((p) => {
          if (!p || !p.action) return;
          const act = p.action;
          if (act.type !== 'sub' && act.type !== 'add') return;
          const toTea = String(act.toTeacher || '').trim();
          if (!toTea) return;

          const dayKey = String(act.day || '').trim().toUpperCase();
          const offset = Object.prototype.hasOwnProperty.call(SUB_DOW_OFFSET, dayKey) ? SUB_DOW_OFFSET[dayKey] : 0;
          const actDate = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset);
          if (!inRange(actDate)) return;

          const dedup = `${toIsoDate(actDate)}|${act.session || ''}|${act.period || ''}|${act.className || ''}|${stripVi(toTea)}|${act.type}`;
          if (seenSubKey.has(dedup)) return;
          seenSubKey.add(dedup);

          const row = ensureRow(toTea);
          if (!row) return;
          if (act.type === 'sub') row.subTaught += 1;
          else row.subMakeup += 1;

          const fromInfo = act.fromTeacher ? dir.resolve(act.fromTeacher) : null;
          subDetails.push({
            dateTs: actDate.getTime(),
            dateStr: formatViDate(actDate) + (dateEstimated ? ' (*)' : ''),
            teacher: row.fullName,
            dept: row.dept,
            typeLabel: act.type === 'sub' ? 'Dạy thay' : 'Dạy bù',
            session: act.session || '',
            period: act.period ? `Tiết ${act.period}` : '',
            className: act.className || '',
            subject: act.subject || '',
            fromTeacher: fromInfo ? fromInfo.fullName : (act.fromTeacher || '')
          });
        });
      });
    } catch (_) {}

    // 3. COI THI (từ fet_proctoring_state_v1 & fet_proctoring_indep_v1)
    try {
      const seenProcKey = new Set();
      ['fet_proctoring_state_v1', 'fet_proctoring_indep_v1'].forEach((lsKey) => {
        const raw = localStorage.getItem(lsKey);
        if (!raw) return;
        const st = JSON.parse(raw);
        if (!st || !Array.isArray(st.slots)) return;
        const assignments = st.assignments || {};
        const examTitle = st.examName || st.title || (lsKey.includes('indep') ? 'Kỳ thi độc lập' : 'Kỳ thi theo TKB');

        st.slots.forEach((slot) => {
          if (!slot) return;
          const dt = parseFlexibleDate(slot.date);
          if (!inRange(dt)) return;
          const asg = assignments[slot.id];
          if (!asg) return;

          const scanRoomsAndHall = (roomsObj, hallArr, shiftLabel) => {
            if (roomsObj && typeof roomsObj === 'object') {
              Object.keys(roomsObj).forEach((rk) => {
                const list = Array.isArray(roomsObj[rk]) ? roomsObj[rk] : (roomsObj[rk] ? [roomsObj[rk]] : []);
                list.forEach((rawGt, idx) => {
                  const gt = String(rawGt || '').trim();
                  if (!gt) return;
                  const dedup = `${toIsoDate(dt)}|${slot.session || ''}|${shiftLabel}|${rk}|${stripVi(gt)}`;
                  if (seenProcKey.has(dedup)) return;
                  seenProcKey.add(dedup);
                  const row = ensureRow(gt);
                  if (!row) return;
                  row.proctorCount += 1;
                  proctorDetails.push({
                    dateTs: dt.getTime(),
                    dateStr: formatViDate(dt),
                    teacher: row.fullName,
                    dept: row.dept,
                    examName: examTitle,
                    subject: shiftLabel || slot.subject || slot.name || '',
                    session: slot.session || '',
                    room: rk,
                    role: `GT${idx + 1}`
                  });
                });
              });
            }
            if (Array.isArray(hallArr)) {
              hallArr.forEach((rawH) => {
                const gt = String(rawH || '').trim();
                if (!gt) return;
                const dedup = `${toIsoDate(dt)}|${slot.session || ''}|${shiftLabel}|HALL|${stripVi(gt)}`;
                if (seenProcKey.has(dedup)) return;
                seenProcKey.add(dedup);
                const row = ensureRow(gt);
                if (!row) return;
                row.proctorCount += 1;
                proctorDetails.push({
                  dateTs: dt.getTime(),
                  dateStr: formatViDate(dt),
                  teacher: row.fullName,
                  dept: row.dept,
                  examName: examTitle,
                  subject: shiftLabel || slot.subject || slot.name || '',
                  session: slot.session || '',
                  room: 'Hành lang',
                  role: 'Giám sát'
                });
              });
            }
          };

          const asgSubs = Array.isArray(asg.subExams) ? asg.subExams : [];
          const defSubs = Array.isArray(slot.subExams) ? slot.subExams : [];
          if (asgSubs.some((se) => se && se.rooms && Object.keys(se.rooms).length > 0)) {
            asgSubs.forEach((se, si) => {
              if (!se) return;
              const def = defSubs[si] || se;
              scanRoomsAndHall(se.rooms, se.hall, `Ca ${si + 1}: ${def.subject || ''}`.trim());
            });
          } else {
            scanRoomsAndHall(asg.rooms, asg.hall, '');
          }
        });
      });
    } catch (_) {}

    // 4. DỰ GIỜ (từ fet_observation_log_v1 — khớp schema thực tế targetName/targetKey + observers[]/observerKeys[])
    try {
      const obsArr = JSON.parse(localStorage.getItem('fet_observation_log_v1') || '[]');
      if (Array.isArray(obsArr)) {
        obsArr.forEach((o) => {
          if (!o) return;
          const dt = parseFlexibleDate(o.date || o.obsDate || o.createdAt || o.updatedAt);
          if (!inRange(dt)) return;
          const hostRaw = o.targetName || o.targetKey || o.teacher || o.hostTeacher || o.gvDuocDuGio || '';
          const hostRow = hostRaw ? ensureRow(hostRaw) : null;
          if (hostRow) hostRow.obsReceived += 1;

          let observersList = [];
          if (Array.isArray(o.observers) && o.observers.length) observersList = o.observers;
          else if (Array.isArray(o.observerKeys) && o.observerKeys.length) observersList = o.observerKeys;
          else if (o.observer || o.observerName || o.nguoiDuGio) observersList = [o.observer || o.observerName || o.nguoiDuGio];

          const resolvedObservers = [];
          observersList.forEach((obsRaw) => {
            const r = obsRaw ? ensureRow(obsRaw) : null;
            if (r) {
              r.obsGiven += 1;
              resolvedObservers.push(r.fullName);
            } else if (obsRaw) {
              resolvedObservers.push(String(obsRaw));
            }
          });

          const firstObsRow = observersList.length ? ensureRow(observersList[0]) : null;
          obsDetails.push({
            dateTs: dt.getTime(),
            dateStr: formatViDate(dt),
            observer: resolvedObservers.join(', '),
            hostTeacher: hostRow ? hostRow.fullName : hostRaw,
            dept: (hostRow && hostRow.dept) || (firstObsRow && firstObsRow.dept) || '',
            className: o.slotClasses || o.className || o.lop || '',
            subject: o.subject || o.mon || '',
            session: o.sessLabel || o.session || '',
            period: o.periodLabel || (o.period ? `Tiết ${o.period}` : ''),
            note: o.note || o.rating || ''
          });
        });
      }
    } catch (_) {}

    // Sắp xếp theo thời gian
    leaveDetails.sort((a, b) => a.dateTs - b.dateTs || a.teacher.localeCompare(b.teacher, 'vi'));
    subDetails.sort((a, b) => a.dateTs - b.dateTs || a.teacher.localeCompare(b.teacher, 'vi'));
    proctorDetails.sort((a, b) => a.dateTs - b.dateTs || a.teacher.localeCompare(b.teacher, 'vi'));
    obsDetails.sort((a, b) => a.dateTs - b.dateTs);

    const summaryRows = Array.from(teacherMap.values()).sort((a, b) => {
      const dCmp = a.dept.localeCompare(b.dept, 'vi');
      if (dCmp !== 0) return dCmp;
      return a.fullName.localeCompare(b.fullName, 'vi');
    });

    return {
      fromIso,
      toIso,
      depts: dir.depts,
      summaryRows,
      leaveDetails,
      subDetails,
      proctorDetails,
      obsDetails,
      undatedSubSchedules
    };
  }

  // ==================== XUẤT EXCEL 5 SHEET CHUẨN HÀNH CHÍNH ====================
  async function exportReportExcel(data, deptFilter, onlyActive) {
    if (!global.XlsxHelper || typeof global.XlsxHelper.buildMultiSheetXlsxBlob !== 'function') {
      notifyToast('⚠️ Chưa tải được bộ xuất Excel', 'warn');
      return;
    }

    const matchDept = (d) => !deptFilter || deptFilter === 'ALL' || d === deptFilter;
    let rows = data.summaryRows.filter((r) => matchDept(r.dept));
    if (onlyActive) {
      rows = rows.filter((r) => (r.leaveTotal + r.subTaught + r.subMakeup + r.proctorCount + r.obsGiven + r.obsReceived) > 0);
    }

    const periodText = `Từ ngày ${formatViDate(data.fromIso)} đến ngày ${formatViDate(data.toIso)}` +
      (deptFilter && deptFilter !== 'ALL' ? ` • Tổ: ${deptFilter}` : ' • Toàn trường');

    // Sheet 1: Tổng hợp GV
    const s1Rows = [
      [SCHOOL_UPPER, '', '', '', '', '', '', '', '', '', ''],
      [SCHOOL_NAME, '', '', '', '', '', '', '', '', '', ''],
      ['BẢNG TỔNG HỢP BÁO NGHỈ, DẠY THAY, COI THI VÀ DỰ GIỜ', '', '', '', '', '', '', '', '', '', ''],
      [periodText, '', '', '', '', '', '', '', '', '', ''],
      ['STT', 'Họ và tên giáo viên', 'Tổ chuyên môn', 'Nghỉ việc riêng (buổi)', 'Đi công tác (buổi)', 'Tổng nghỉ (buổi)', 'Dạy thay (tiết)', 'Dạy bù (tiết)', 'Coi thi (buổi/ca)', 'Đi dự giờ (tiết)', 'Được dự giờ (tiết)']
    ];

    let tLP = 0, tLB = 0, tLT = 0, tST = 0, tSM = 0, tPC = 0, tOG = 0, tOR = 0;
    rows.forEach((r, idx) => {
      tLP += r.leavePersonal;
      tLB += r.leaveBusiness;
      tLT += r.leaveTotal;
      tST += r.subTaught;
      tSM += r.subMakeup;
      tPC += r.proctorCount;
      tOG += r.obsGiven;
      tOR += r.obsReceived;
      s1Rows.push([
        idx + 1,
        r.fullName,
        r.dept,
        r.leavePersonal,
        r.leaveBusiness,
        r.leaveTotal,
        r.subTaught,
        r.subMakeup,
        r.proctorCount,
        r.obsGiven,
        r.obsReceived
      ]);
    });
    const totalRowIdx = s1Rows.length;
    s1Rows.push(['', `TỔNG CỘNG (${rows.length} GV)`, '', tLP, tLB, tLT, tST, tSM, tPC, tOG, tOR]);

    // Sheet 2: Chi tiết Báo nghỉ
    const fLeaves = data.leaveDetails.filter((x) => matchDept(x.dept));
    const s2Rows = [
      ['STT', 'Ngày', 'Giáo viên', 'Tổ CM', 'Buổi', 'Số buổi', 'Phân loại', 'Lý do'],
      ...fLeaves.map((x, i) => [i + 1, x.dateStr, x.teacher, x.dept, x.session, x.sessions, x.kindLabel, x.reason])
    ];

    // Sheet 3: Chi tiết Dạy thay / Dạy bù
    const fSubs = data.subDetails.filter((x) => matchDept(x.dept));
    const s3Rows = [
      ['STT', 'Ngày', 'GV dạy thay/bù', 'Tổ CM', 'Loại', 'Buổi', 'Tiết', 'Lớp', 'Môn', 'Thay cho GV'],
      ...fSubs.map((x, i) => [i + 1, x.dateStr, x.teacher, x.dept, x.typeLabel, x.session, x.period, x.className, x.subject, x.fromTeacher])
    ];

    // Sheet 4: Chi tiết Coi thi
    const fProcs = data.proctorDetails.filter((x) => matchDept(x.dept));
    const s4Rows = [
      ['STT', 'Ngày', 'Giáo viên', 'Tổ CM', 'Kỳ thi', 'Môn / Ca', 'Buổi', 'Phòng', 'Nhiệm vụ'],
      ...fProcs.map((x, i) => [i + 1, x.dateStr, x.teacher, x.dept, x.examName, x.subject, x.session, x.room, x.role])
    ];

    // Sheet 5: Chi tiết Dự giờ
    const fObs = data.obsDetails.filter((x) => !deptFilter || deptFilter === 'ALL' || x.dept === deptFilter);
    const s5Rows = [
      ['STT', 'Ngày', 'GV đi dự giờ', 'GV được dự giờ', 'Lớp', 'Môn', 'Buổi', 'Tiết', 'Ghi chú'],
      ...fObs.map((x, i) => [i + 1, x.dateStr, x.observer, x.hostTeacher, x.className, x.subject, x.session, x.period, x.note])
    ];

    const blob = global.XlsxHelper.buildMultiSheetXlsxBlob([
      {
        name: 'Tong hop GV',
        rows: s1Rows,
        colWidths: [6, 26, 18, 14, 14, 13, 13, 12, 14, 13, 14],
        headerRowIndex: 4,
        agencyRows: [0, 1],
        titleRows: [2],
        subtitleRows: [3],
        totalRowIndex: totalRowIdx,
        merges: ['A1:D1', 'A2:D2', 'A3:K3', 'A4:K4']
      },
      { name: 'Chi tiet Bao nghi', rows: s2Rows, colWidths: [6, 13, 24, 16, 12, 10, 20, 32], headerRowIndex: 0 },
      { name: 'Chi tiet Day thay', rows: s3Rows, colWidths: [6, 14, 24, 16, 12, 10, 10, 10, 16, 22], headerRowIndex: 0 },
      { name: 'Chi tiet Coi thi', rows: s4Rows, colWidths: [6, 13, 24, 16, 22, 20, 10, 14, 12], headerRowIndex: 0 },
      { name: 'Chi tiet Du gio', rows: s5Rows, colWidths: [6, 13, 22, 22, 10, 16, 10, 10, 24], headerRowIndex: 0 }
    ]);

    const fFrom = formatViDate(data.fromIso).replace(/\//g, '-');
    const fTo = formatViDate(data.toIso).replace(/\//g, '-');
    const fileName = `Bao cao Tong hop TKB tu ${fFrom} den ${fTo}.xlsx`;

    // Trigger download (tương thích cả PC và Mobile)
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 3000);
    notifyToast(`✅ Đã xuất file: ${fileName}`);
  }

  // ==================== GIAO DIỆN POPUP TỔNG HỢP ====================
  let _curPreset = 'thisMonth';
  let _curFrom = '';
  let _curTo = '';
  let _curDept = 'ALL';
  let _curQuery = '';
  let _onlyActive = true;

  function computePresetRange(preset) {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    if (preset === 'lastMonth') {
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0);
      return { from: toIsoDate(start), to: toIsoDate(end) };
    }
    if (preset === 'semester') {
      // HK1: 01/09 -> 15/01; HK2: 16/01 -> 31/05
      if (m >= 8) return { from: `${y}-09-01`, to: toIsoDate(now) };
      if (m === 0 && now.getDate() <= 15) return { from: `${y - 1}-09-01`, to: toIsoDate(now) };
      return { from: `${y}-01-16`, to: toIsoDate(now) };
    }
    // thisMonth
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);
    return { from: toIsoDate(start), to: toIsoDate(end) };
  }

  function renderModalBody() {
    const modal = document.getElementById('monthlyReportModal');
    if (!modal) return;
    const data = collectReportData(_curFrom, _curTo);

    // Sync department select options
    const selDept = modal.querySelector('#mrDeptSelect');
    if (selDept) {
      const prev = _curDept;
      selDept.innerHTML = `<option value="ALL">Tất cả Tổ CM (${data.depts.length} tổ)</option>` +
        data.depts.map((d) => `<option value="${escapeHtml(d)}"${d === prev ? ' selected' : ''}>${escapeHtml(d)}</option>`).join('');
      if (prev !== 'ALL' && !data.depts.includes(prev)) {
        _curDept = 'ALL';
        selDept.value = 'ALL';
      }
    }

    const qNorm = stripVi(_curQuery);
    let rows = data.summaryRows.filter((r) => {
      if (_curDept !== 'ALL' && r.dept !== _curDept) return false;
      if (_onlyActive && (r.leaveTotal + r.subTaught + r.subMakeup + r.proctorCount + r.obsGiven + r.obsReceived) === 0) return false;
      if (qNorm && !stripVi(r.fullName).includes(qNorm) && !stripVi(r.dept).includes(qNorm)) return false;
      return true;
    });

    const totLeave = rows.reduce((s, r) => s + r.leaveTotal, 0);
    const totSub = rows.reduce((s, r) => s + r.subTaught + r.subMakeup, 0);
    const totProc = rows.reduce((s, r) => s + r.proctorCount, 0);
    const totObs = rows.reduce((s, r) => s + r.obsGiven, 0);

    const kpiEl = modal.querySelector('#mrKpiStrip');
    if (kpiEl) {
      kpiEl.innerHTML = `
        <div class="mr-kpi-box k-rose"><span class="mr-kpi-val">${totLeave}</span><span class="mr-kpi-lbl">Buổi nghỉ</span></div>
        <div class="mr-kpi-box k-blue"><span class="mr-kpi-val">${totSub}</span><span class="mr-kpi-lbl">Tiết dạy thay/bù</span></div>
        <div class="mr-kpi-box k-amber"><span class="mr-kpi-val">${totProc}</span><span class="mr-kpi-lbl">Lượt coi thi</span></div>
        <div class="mr-kpi-box k-teal"><span class="mr-kpi-val">${totObs}</span><span class="mr-kpi-lbl">Tiết dự giờ</span></div>
      `;
    }

    const noteEl = modal.querySelector('#mrDataNote');
    if (noteEl) {
      noteEl.innerHTML = data.undatedSubSchedules > 0
        ? `ℹ️ Có ${data.undatedSubSchedules} bản TKB cũ chưa ghi ngày áp dụng nên không tính vào khoảng ngày lọc.`
        : `Hiển thị <strong>${rows.length}</strong> giáo viên trong khoảng <strong>${escapeHtml(formatViDate(_curFrom))} – ${escapeHtml(formatViDate(_curTo))}</strong>.`;
    }

    const listEl = modal.querySelector('#mrResultsWrap');
    if (!listEl) return;

    if (!rows.length) {
      listEl.innerHTML = `<div class="mr-empty">Không có phát sinh báo nghỉ, dạy thay, coi thi hoặc dự giờ trong khoảng ngày này.${_onlyActive ? ' Hãy bỏ chọn "Chỉ hiện GV có phát sinh" để xem toàn trường.' : ''}</div>`;
    } else {
      const tableHtml = `
        <div class="mr-table-wrap">
          <table class="mr-table">
            <thead>
              <tr>
                <th>STT</th>
                <th>Giáo viên</th>
                <th>Tổ CM</th>
                <th>Nghỉ VR</th>
                <th>Công tác</th>
                <th>Dạy thay</th>
                <th>Dạy bù</th>
                <th>Coi thi</th>
                <th>Dự giờ</th>
                <th>Gửi</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r, i) => `
                <tr>
                  <td class="c">${i + 1}</td>
                  <td><strong>${escapeHtml(r.fullName)}</strong></td>
                  <td>${escapeHtml(r.dept)}</td>
                  <td class="c${r.leavePersonal ? ' v-rose' : ''}">${r.leavePersonal || '—'}</td>
                  <td class="c${r.leaveBusiness ? ' v-indigo' : ''}">${r.leaveBusiness || '—'}</td>
                  <td class="c${r.subTaught ? ' v-blue' : ''}">${r.subTaught || '—'}</td>
                  <td class="c${r.subMakeup ? ' v-teal' : ''}">${r.subMakeup || '—'}</td>
                  <td class="c${r.proctorCount ? ' v-amber' : ''}">${r.proctorCount || '—'}</td>
                  <td class="c${r.obsGiven ? ' v-green' : ''}">${r.obsGiven || '—'}</td>
                  <td class="c"><button type="button" class="thc-remind-pill" data-mr-share-idx="${i}" title="Gửi tóm tắt cá nhân qua Zalo / Chép">📤</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;

      const mobileCardsHtml = `
        <div class="mr-mobile-cards">
          ${rows.map((r, i) => `
            <div class="mr-t-card">
              <div class="mr-t-card-head">
                <span class="mr-t-name">${escapeHtml(r.fullName)}</span>
                <span style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0;">
                  <span class="mr-t-dept">${escapeHtml(r.dept)}</span>
                  <button type="button" class="thc-remind-pill" data-mr-share-idx="${i}" title="Gửi tóm tắt cá nhân qua Zalo / Chép">📤</button>
                </span>
              </div>
              <div class="mr-t-stats">
                <span>Nghỉ: <strong>${r.leaveTotal}</strong>${r.leaveTotal ? ` (${r.leavePersonal} VR, ${r.leaveBusiness} CT)` : ''}</span>
                <span>Dạy thay/bù: <strong>${r.subTaught + r.subMakeup}</strong> tiết</span>
                <span>Coi thi: <strong>${r.proctorCount}</strong> buổi</span>
                <span>Dự giờ: <strong>${r.obsGiven}</strong> tiết</span>
              </div>
            </div>
          `).join('')}
        </div>
      `;

      listEl.innerHTML = tableHtml + mobileCardsHtml;
      listEl.querySelectorAll('[data-mr-share-idx]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = Number(btn.getAttribute('data-mr-share-idx'));
          const r = rows[idx];
          if (!r) return;
          const periodLbl = `${formatViDate(data.fromIso)} – ${formatViDate(data.toIso)}`;
          const msg = [
            `📊 TỔNG HỢP CÁ NHÂN (${periodLbl}) — ${SCHOOL_NAME}`,
            `• Giáo viên: Thầy/Cô ${r.fullName} (${r.dept})`,
            `• Báo nghỉ: ${r.leaveTotal} buổi (${r.leavePersonal} việc riêng, ${r.leaveBusiness} công tác)`,
            `• Dạy thay / Dạy bù: ${r.subTaught} tiết thay, ${r.subMakeup} tiết bù`,
            `• Coi thi: ${r.proctorCount} buổi/ca`,
            `• Dự giờ: ${r.obsGiven} tiết đi dự, ${r.obsReceived} tiết được dự`,
            'Kính nhờ Thầy/Cô kiểm tra đối chiếu. Trân trọng!'
          ].join('\n');
          if (global.TkbReminderShare && typeof global.TkbReminderShare.shareReminderText === 'function') {
            global.TkbReminderShare.shareReminderText(`Tổng hợp cá nhân — ${r.fullName}`, msg);
          }
        });
      });
    }

    const btnExp = modal.querySelector('#btnMrExportExcel');
    if (btnExp) {
      btnExp.onclick = () => exportReportExcel(data, _curDept, _onlyActive);
    }
  }

  function openModal() {
    if (!_curFrom || !_curTo) {
      const r = computePresetRange(_curPreset);
      _curFrom = r.from;
      _curTo = r.to;
    }

    let modal = document.getElementById('monthlyReportModal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'monthlyReportModal';
    modal.className = 'mr-backdrop';
    modal.innerHTML = `
      <div class="mr-dialog" role="dialog" aria-modal="true" aria-label="Bảng tổng hợp tháng và học kỳ">
        <div class="mr-head">
          <div class="mr-head-left">
            <span class="mr-head-title">📊 Tổng hợp Tháng / Học kỳ</span>
            <span class="mr-head-sub">${SCHOOL_NAME} • Báo nghỉ, Dạy thay, Coi thi, Dự giờ</span>
          </div>
          <button type="button" class="mr-close-btn" id="btnMrClose" aria-label="Đóng">✕</button>
        </div>

        <div class="mr-body">
          <div class="mr-presets">
            <button type="button" class="mr-preset-btn${_curPreset === 'thisMonth' ? ' active' : ''}" data-mr-preset="thisMonth">Tháng này</button>
            <button type="button" class="mr-preset-btn${_curPreset === 'lastMonth' ? ' active' : ''}" data-mr-preset="lastMonth">Tháng trước</button>
            <button type="button" class="mr-preset-btn${_curPreset === 'semester' ? ' active' : ''}" data-mr-preset="semester">Học kỳ</button>
            <button type="button" class="mr-preset-btn mr-refresh-btn" id="btnMrRefreshCloud" title="Cập nhật đơn báo nghỉ mới nhất từ Cloud">↻ Báo nghỉ Cloud</button>
          </div>

          <div class="mr-filters">
            <label class="mr-field">
              <span>Từ ngày</span>
              <input type="date" id="mrFromDate" value="${escapeHtml(_curFrom)}" />
            </label>
            <label class="mr-field">
              <span>Đến ngày</span>
              <input type="date" id="mrToDate" value="${escapeHtml(_curTo)}" />
            </label>
            <label class="mr-field">
              <span>Tổ chuyên môn</span>
              <select id="mrDeptSelect"></select>
            </label>
            <label class="mr-field">
              <span>Tìm giáo viên</span>
              <input type="text" id="mrSearchInp" placeholder="Gõ tên GV..." value="${escapeHtml(_curQuery)}" />
            </label>
          </div>

          <label class="mr-check-row">
            <input type="checkbox" id="mrOnlyActiveChk" ${_onlyActive ? 'checked' : ''} />
            <span>Chỉ hiện giáo viên có phát sinh trong kỳ</span>
          </label>

          <div class="mr-kpi-strip" id="mrKpiStrip"></div>
          <div class="mr-data-note" id="mrDataNote"></div>
          <div id="mrResultsWrap"></div>
        </div>

        <div class="mr-foot">
          <button type="button" class="mr-btn-secondary" id="btnMrCloseFoot">Đóng</button>
          <button type="button" class="mr-btn-primary" id="btnMrExportExcel">📥 Xuất Excel 5 sheet (.xlsx)</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const closeModal = () => modal.remove();
    modal.querySelector('#btnMrClose').addEventListener('click', closeModal);
    modal.querySelector('#btnMrCloseFoot').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

    modal.querySelectorAll('[data-mr-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        _curPreset = btn.getAttribute('data-mr-preset') || 'thisMonth';
        const r = computePresetRange(_curPreset);
        _curFrom = r.from;
        _curTo = r.to;
        modal.querySelector('#mrFromDate').value = _curFrom;
        modal.querySelector('#mrToDate').value = _curTo;
        modal.querySelectorAll('[data-mr-preset]').forEach((b) => b.classList.toggle('active', b === btn));
        renderModalBody();
      });
    });

    modal.querySelector('#mrFromDate').addEventListener('change', (e) => {
      _curFrom = e.target.value;
      _curPreset = 'custom';
      modal.querySelectorAll('[data-mr-preset]').forEach((b) => b.classList.remove('active'));
      renderModalBody();
    });
    modal.querySelector('#mrToDate').addEventListener('change', (e) => {
      _curTo = e.target.value;
      _curPreset = 'custom';
      modal.querySelectorAll('[data-mr-preset]').forEach((b) => b.classList.remove('active'));
      renderModalBody();
    });
    modal.querySelector('#mrDeptSelect').addEventListener('change', (e) => {
      _curDept = e.target.value || 'ALL';
      renderModalBody();
    });
    modal.querySelector('#mrSearchInp').addEventListener('input', (e) => {
      _curQuery = e.target.value || '';
      renderModalBody();
    });
    modal.querySelector('#mrOnlyActiveChk').addEventListener('change', (e) => {
      _onlyActive = !!e.target.checked;
      renderModalBody();
    });

    const btnCloud = modal.querySelector('#btnMrRefreshCloud');
    if (btnCloud) {
      btnCloud.addEventListener('click', async () => {
        if (!global.CloudSync || typeof global.CloudSync.fetchLeaveEntries !== 'function') {
          notifyToast('⚠️ Chưa cấu hình đồng bộ Cloud', 'warn');
          return;
        }
        btnCloud.disabled = true;
        btnCloud.textContent = '⏳ Đang tải...';
        try {
          await global.CloudSync.fetchLeaveEntries({ forceRefresh: true, timeoutMs: 8000 });
          notifyToast('✅ Đã cập nhật đơn báo nghỉ từ Cloud');
          renderModalBody();
        } catch (_) {
          notifyToast('⚠️ Không tải được đơn báo nghỉ từ Cloud', 'warn');
        } finally {
          btnCloud.disabled = false;
          btnCloud.textContent = '↻ Báo nghỉ Cloud';
        }
      });
    }

    renderModalBody();
  }

  global.MonthlyReport = {
    openModal,
    collectReportData,
    exportReportExcel
  };
})(window);
