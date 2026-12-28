(function (global) {
  'use strict';

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  function isOntnSubject(subj) {
    const s = stripAccents(subj).replace(/\s+/g, '');
    return /^(ontn|onthi|onthitn|on\d*tn|bdtn)/.test(s) || /\bontn\b/.test(stripAccents(subj));
  }

  function normalizeSubjectCore(subj) {
    let s = stripAccents(subj);
    s = s.replace(/\b(on\s*tn|ontn|on\s*thi\s*tn|on\s*thi|on\s*tap|bo\s*sung|hoc\s*bu|bu)\b/g, ' ');
    s = s.replace(/^ontn/, '');
    s = s.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const compact = s.replace(/\s+/g, '');
    if (!compact) return '';
    if (/^(toan|toanhoc)$/.test(compact)) return 'toan';
    if (/^(van|nguvan)$/.test(compact)) return 'van';
    if (/^(anh|tienganh|ngngu|ngoaingu|anhvan)$/.test(compact)) return 'anh';
    if (/^(li|ly|vatli|vatly)$/.test(compact)) return 'li';
    if (/^(hoa|hoahoc)$/.test(compact)) return 'hoa';
    if (/^(sinh|sinhhoc)$/.test(compact)) return 'sinh';
    if (/^(su|lichsu)$/.test(compact)) return 'su';
    if (/^(dia|diali|dialy)$/.test(compact)) return 'dia';
    if (/^(tin|tinhoc)$/.test(compact)) return 'tin';
    if (/^(cn|cnghe|congnghe|cncn|cnnn)$/.test(compact)) return 'congnghe';
    if (/^(ktpl|gdktpl|gdcd|kinhtephapluat)$/.test(compact)) return 'ktpl';
    if (/^(gdtc|theduc|td)$/.test(compact)) return 'gdtc';
    if (/^(gdqp|gdqpan|qpan|qp)$/.test(compact)) return 'gdqp';
    if (/^(gddp|giaoducdiaphuong)$/.test(compact)) return 'gddp';
    if (/^(hdtn|hdtnhn|trainghiem)$/.test(compact)) return 'hdtn';
    return compact;
  }

  function getBridge() {
    return global.__TKB_APP_BRIDGE__ || null;
  }

  function getGridOptions(st) {
    const sets = (st && st.settings) || {};
    return {
      sessionMode: sets.sessionMode || 'auto',
      morningPeriodCount: sets.morningPeriodCount || 5,
      alwaysShowTwoSessions: sets.alwaysShowTwoSessions,
      emptyAfternoonPeriods: sets.morningPeriodCount || 5,
      renumberAfternoon: sets.renumberAfternoon,
      weekdayFormat: sets.weekdayFormat,
      customWeekdays: sets.customWeekdays || 'Thứ Hai, Thứ Ba, Thứ Tư, Thứ Năm, Thứ Sáu, Thứ Bảy, Chủ Nhật'
    };
  }

  function getColLabels(gridSpec) {
    if (gridSpec && Array.isArray(gridSpec.columns) && gridSpec.columns.length) {
      return gridSpec.columns.map((c, i) => (c && (c.label || c.name)) || `Thứ ${i + 2}`);
    }
    if (gridSpec && Array.isArray(gridSpec.colLabels) && gridSpec.colLabels.length) {
      return gridSpec.colLabels;
    }
    return ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  }

  function buildDayHourMaps(fetData, gridSpec) {
    const cellToDayHour = new Map();
    const dayHourToCell = new Map();
    if (!gridSpec || !gridSpec.slotLookup) return { cellToDayHour, dayHourToCell };
    gridSpec.slotLookup.forEach((info, key) => {
      const sep = String(key).includes(':') ? ':' : '|';
      const [dIdxStr, hIdxStr] = String(key).split(sep);
      const dObj = fetData.days[Number(dIdxStr)];
      const hObj = fetData.hours[Number(hIdxStr)];
      if (dObj && hObj) {
        const sIdx = info.sessionIdx != null ? info.sessionIdx : (info.sessIdx || 0);
        const ck = `${info.colIdx}|${sIdx}|${info.rowIdx}`;
        if (!cellToDayHour.has(ck)) cellToDayHour.set(ck, { dayName: dObj.name, hourName: hObj.name });
        dayHourToCell.set(`${dObj.name}|||${hObj.name}`, { colIdx: info.colIdx, sessIdx: sIdx, rowIdx: info.rowIdx });
      }
    });
    return { cellToDayHour, dayHourToCell };
  }

  function getPlacementCellKeys(gridSpec, p, duration) {
    if (!p || !gridSpec || !gridSpec.slotLookup) return [];
    const dIdx = gridSpec.dayIndexByName.get(p.dayName);
    const hIdx = gridSpec.hourIndexByName.get(p.hourName);
    if (dIdx === undefined || hIdx === undefined) return [];
    const out = [];
    const dur = Math.max(1, Number(duration) || 1);
    for (let d = 0; d < dur; d++) {
      const info = gridSpec.slotLookup.get(`${dIdx}:${hIdx + d}`) || gridSpec.slotLookup.get(`${dIdx}|${hIdx + d}`);
      if (info) {
        const sIdx = info.sessionIdx != null ? info.sessionIdx : (info.sessIdx || 0);
        out.push({ colIdx: info.colIdx, sessIdx: sIdx, rowIdx: info.rowIdx, ck: `${info.colIdx}|${sIdx}|${info.rowIdx}` });
      }
    }
    return out;
  }

  function parseFetNotAvailable(rawXml) {
    const teacherNA = new Map(); // teacherName -> Set("dayName|||hourName")
    const breakSlots = new Set(); // "dayName|||hourName"
    if (!rawXml || typeof DOMParser === 'undefined') return { teacherNA, breakSlots };
    try {
      const doc = new DOMParser().parseFromString(rawXml, 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) return { teacherNA, breakSlots };
      const tc = doc.querySelector('fet > Time_Constraints_List');
      if (!tc) return { teacherNA, breakSlots };
      Array.from(tc.children).forEach((el) => {
        if (el.tagName === 'ConstraintTeacherNotAvailableTimes') {
          const active = (el.querySelector(':scope > Active')?.textContent || 'true').trim().toLowerCase();
          if (active === 'false') return;
          const tea = (el.querySelector(':scope > Teacher')?.textContent || '').trim();
          if (!tea) return;
          if (!teacherNA.has(tea)) teacherNA.set(tea, new Set());
          const set = teacherNA.get(tea);
          el.querySelectorAll(':scope > Not_Available_Time').forEach((nt) => {
            const d = (nt.querySelector(':scope > Day')?.textContent || '').trim();
            const h = (nt.querySelector(':scope > Hour')?.textContent || '').trim();
            if (d && h) set.add(`${d}|||${h}`);
          });
        } else if (el.tagName === 'ConstraintBreakTimes') {
          const active = (el.querySelector(':scope > Active')?.textContent || 'true').trim().toLowerCase();
          if (active === 'false') return;
          el.querySelectorAll(':scope > Break_Time').forEach((bt) => {
            const d = (bt.querySelector(':scope > Day')?.textContent || '').trim();
            const h = (bt.querySelector(':scope > Hour')?.textContent || '').trim();
            if (d && h) breakSlots.add(`${d}|||${h}`);
          });
        }
      });
    } catch (_) {}
    return { teacherNA, breakSlots };
  }

  function getVirtualFilterOpts() {
    const bridge = getBridge();
    const st = bridge && bridge.getState ? bridge.getState() : null;
    const settings = (st && st.settings) || {};
    return {
      hideVirtualPeriods: true,
      virtualKeywords: settings.virtualKeywords || '',
      virtualWhitelist: settings.virtualWhitelist || []
    };
  }

  function isEditorVirtualAct(act) {
    if (!act || !global.FETParser || typeof global.FETParser.isVirtualActivity !== 'function') return false;
    return global.FETParser.isVirtualActivity(act, getVirtualFilterOpts());
  }

  function detectClassOntnInfo(fetData, clsName) {
    const rawSet = new Set();
    const coreSet = new Set();
    if (!fetData || !clsName) return { rawList: [], coreSet };
    (fetData.activities || []).forEach((act) => {
      if (act.active === false) return;
      if (isEditorVirtualAct(act)) return;
      if (!(act.students || []).includes(clsName)) return;
      if (!isOntnSubject(act.subject)) return;
      rawSet.add(act.subject);
      const core = normalizeSubjectCore(act.subject);
      if (core) coreSet.add(core);
    });
    return { rawList: Array.from(rawSet), coreSet };
  }

  function getTeacherMetaIndex(fetData, gridSpec) {
    const byTeacher = new Map();
    const classTeachers = new Map(); // clsName -> Set(teacher)
    const vOpts = getVirtualFilterOpts();
    (fetData.teachers || []).forEach((t) => {
      if (!t || !t.name) return;
      if (global.FETParser && typeof global.FETParser.isVirtualEntityName === 'function' && global.FETParser.isVirtualEntityName(t.name, vOpts)) return;
      byTeacher.set(t.name, { name: t.name, subjects: new Set(), classes: new Set(), weeklyPeriods: 0, bySlot: new Map() });
    });
    (fetData.activities || []).forEach((act) => {
      if (act.active === false) return;
      if (isEditorVirtualAct(act)) return;
      const p = fetData.placements && fetData.placements.get(act.id);
      const cks = p ? getPlacementCellKeys(gridSpec, p, act.duration) : [];
      const dur = Math.max(1, Number(act.duration) || 1);
      (act.teachers || []).forEach((tName) => {
        if (!byTeacher.has(tName)) byTeacher.set(tName, { name: tName, subjects: new Set(), classes: new Set(), weeklyPeriods: 0, bySlot: new Map() });
        const rec = byTeacher.get(tName);
        if (act.subject) rec.subjects.add(act.subject);
        (act.students || []).forEach((c) => {
          rec.classes.add(c);
          if (!classTeachers.has(c)) classTeachers.set(c, new Set());
          classTeachers.get(c).add(tName);
        });
        if (p) rec.weeklyPeriods += dur;
        cks.forEach((cInfo) => {
          if (!rec.bySlot.has(cInfo.ck)) rec.bySlot.set(cInfo.ck, []);
          rec.bySlot.get(cInfo.ck).push({ act, colIdx: cInfo.colIdx, sessIdx: cInfo.sessIdx, rowIdx: cInfo.rowIdx });
        });
      });
    });
    return { byTeacher, classTeachers };
  }

  function getClassSlotMap(fetData, gridSpec, allClassNames) {
    const map = new Map(); // "cls||ck" -> [act, ...]
    const clsPool = Array.isArray(allClassNames) ? allClassNames : [];
    const hasHierarchy = Boolean(fetData && fetData.ancestorsMap instanceof Map && fetData.descendantsMap instanceof Map && clsPool.length);
    (fetData.activities || []).forEach((act) => {
      if (act.active === false) return;
      if (isEditorVirtualAct(act)) return;
      const p = fetData.placements && fetData.placements.get(act.id);
      if (!p) return;
      const cks = getPlacementCellKeys(gridSpec, p, act.duration);
      if (!cks.length) return;
      const matchedCls = new Set(act.students || []);
      if (hasHierarchy) {
        clsPool.forEach((cls) => {
          if (matchedCls.has(cls)) return;
          const anc = fetData.ancestorsMap.get(cls);
          const desc = fetData.descendantsMap.get(cls);
          const hit = (act.students || []).some((s) => (anc && anc.has(s)) || (desc && desc.has(s)));
          if (hit) matchedCls.add(cls);
        });
      }
      matchedCls.forEach((cls) => {
        cks.forEach((cInfo) => {
          const k = `${cls}||${cInfo.ck}`;
          if (!map.has(k)) map.set(k, []);
          const arr = map.get(k);
          if (!arr.includes(act)) arr.push(act);
        });
      });
    });
    return map;
  }

  function getProctoringBusyMap(colIdx, sessIdx, activeSessionId) {
    if (global.ProctoringManager && typeof global.ProctoringManager.getBusyTeachersForWeekdaySession === 'function') {
      return global.ProctoringManager.getBusyTeachersForWeekdaySession(colIdx, sessIdx, { activeSessionId: activeSessionId || '' });
    }
    return new Map();
  }

  function analyzeTeacherSessionLoad(teaRec, colIdx, sessIdx, targetRowIdx, spanCount, sessionRowCount, ignoreClassesSet, resolver) {
    const sessPeriods = []; // [{ rowIdx, period, classes, subject, actId }]
    const occupiedRows = new Set();
    const clashes = [];
    for (let r = 0; r < sessionRowCount; r++) {
      const ck = `${colIdx}|${sessIdx}|${r}`;
      const list = (teaRec && teaRec.bySlot && teaRec.bySlot.get(ck)) || [];
      if (list.length) {
        occupiedRows.add(r);
        list.forEach((item) => {
          const clsList = item.act.students || [];
          sessPeriods.push({
            rowIdx: r,
            period: r + 1,
            classes: clsList,
            subject: item.act.subject || '',
            actId: item.act.id
          });
          if (r >= targetRowIdx && r < targetRowIdx + spanCount) {
            const nonIgnored = clsList.filter((c) => !(ignoreClassesSet && ignoreClassesSet.has(c)));
            if (nonIgnored.length > 0 || clsList.length === 0) {
              clashes.push({
                period: r + 1,
                classes: clsList.map((c) => resolver.student(c)),
                subject: resolver.subject(item.act.subject || '')
              });
            }
          }
        });
      }
    }
    // Compute gaps before & after adding [targetRowIdx .. targetRowIdx + spanCount - 1]
    const countGaps = (rowSet) => {
      if (rowSet.size <= 1) return 0;
      const arr = Array.from(rowSet).sort((a, b) => a - b);
      return (arr[arr.length - 1] - arr[0] + 1) - arr.length;
    };
    const beforeGaps = countGaps(occupiedRows);
    const afterSet = new Set(occupiedRows);
    for (let k = 0; k < spanCount; k++) {
      if (targetRowIdx + k < sessionRowCount) afterSet.add(targetRowIdx + k);
    }
    const afterGaps = countGaps(afterSet);
    const addedGaps = Math.max(0, afterGaps - beforeGaps);

    // Consecutive free periods for teacher starting from targetRowIdx
    let teaConsecFree = 0;
    for (let r = targetRowIdx; r < sessionRowCount; r++) {
      if (occupiedRows.has(r)) break;
      teaConsecFree++;
    }
    const adjacent = occupiedRows.has(targetRowIdx - 1) || occupiedRows.has(targetRowIdx + spanCount);
    return {
      sessionCount: occupiedRows.size,
      sessPeriods,
      occupiedRows,
      clashes,
      beforeGaps,
      afterGaps,
      addedGaps,
      teaConsecFree,
      adjacent
    };
  }

  // ===================== FET XML DOM PATCHER =====================
  function ensureXmlListItem(doc, root, listTag, itemTag, nameValue) {
    if (!nameValue) return;
    let listEl = root.querySelector(`:scope > ${listTag}`);
    if (!listEl) {
      listEl = doc.createElement(listTag);
      root.appendChild(listEl);
    }
    const exists = Array.from(listEl.children).some((ch) => {
      const nm = ch.querySelector(':scope > Name');
      return nm && nm.textContent.trim() === nameValue;
    });
    if (exists) return;
    const item = doc.createElement(itemTag);
    const nmEl = doc.createElement('Name');
    nmEl.textContent = nameValue;
    item.appendChild(nmEl);
    if (itemTag === 'Teacher') {
      const tEl = doc.createElement('Target_Number_of_Hours');
      tEl.textContent = '0';
      item.appendChild(tEl);
      const qEl = doc.createElement('Qualified_Subjects');
      item.appendChild(qEl);
      const cEl = doc.createElement('Comments');
      item.appendChild(cEl);
    } else if (itemTag === 'Subject') {
      const cEl = doc.createElement('Comments');
      item.appendChild(cEl);
    } else if (itemTag === 'Activity_Tag') {
      const pEl = doc.createElement('Printable');
      pEl.textContent = 'true';
      item.appendChild(pEl);
      const cEl = doc.createElement('Comments');
      item.appendChild(cEl);
    }
    listEl.appendChild(item);
  }

  function ensureStudentInXml(doc, root, clsName) {
    if (!clsName) return;
    let stList = root.querySelector(':scope > Students_List');
    if (!stList) {
      stList = doc.createElement('Students_List');
      root.appendChild(stList);
    }
    const allNames = Array.from(stList.querySelectorAll('Name')).map((el) => el.textContent.trim());
    if (allNames.includes(clsName)) return;
    // Add under matching Year (e.g., 10/11/12) or create Year
    const gradeMatch = String(clsName).match(/^(10|11|12)/);
    const gradePrefix = gradeMatch ? gradeMatch[1] : '';
    let targetYear = null;
    if (gradePrefix) {
      targetYear = Array.from(stList.children).find((y) => {
        if (y.tagName !== 'Year') return false;
        const yn = (y.querySelector(':scope > Name')?.textContent || '').trim();
        return yn.includes(gradePrefix);
      });
    }
    if (targetYear) {
      const grp = doc.createElement('Group');
      const nm = doc.createElement('Name');
      nm.textContent = clsName;
      grp.appendChild(nm);
      const ns = doc.createElement('Number_of_Students');
      ns.textContent = '0';
      grp.appendChild(ns);
      targetYear.appendChild(grp);
    } else {
      const yr = doc.createElement('Year');
      const nm = doc.createElement('Name');
      nm.textContent = clsName;
      yr.appendChild(nm);
      const ns = doc.createElement('Number_of_Students');
      ns.textContent = '0';
      yr.appendChild(ns);
      stList.appendChild(yr);
    }
  }

  function detectStartingTimeTagNames(tcList, root) {
    const sample = Array.from(tcList.children).find((el) => el.tagName === 'ConstraintActivityPreferredStartingTime');
    if (sample) {
      const hasDay = !!sample.querySelector(':scope > Day') && !sample.querySelector(':scope > Preferred_Day');
      const hasHour = !!sample.querySelector(':scope > Hour') && !sample.querySelector(':scope > Preferred_Hour');
      return {
        dayTag: hasDay ? 'Day' : 'Preferred_Day',
        hourTag: hasHour ? 'Hour' : 'Preferred_Hour'
      };
    }
    const verStr = root ? String(root.getAttribute('version') || '') : '';
    const majorVer = parseInt(verStr, 10) || 0;
    if (majorVer >= 7) {
      return { dayTag: 'Day', hourTag: 'Hour' };
    }
    return { dayTag: 'Preferred_Day', hourTag: 'Preferred_Hour' };
  }

  function upsertStartingTimeConstraint(doc, root, tcList, actId, dayName, hourName, permanentlyLocked) {
    const existing = Array.from(tcList.children).find((el) => {
      if (el.tagName !== 'ConstraintActivityPreferredStartingTime') return false;
      const aid = el.querySelector(':scope > Activity_Id');
      return aid && aid.textContent.trim() === String(actId);
    });
    if (existing) {
      const dEl = existing.querySelector(':scope > Preferred_Day') || existing.querySelector(':scope > Day');
      const hEl = existing.querySelector(':scope > Preferred_Hour') || existing.querySelector(':scope > Hour');
      const lEl = existing.querySelector(':scope > Permanently_Locked');
      const aEl = existing.querySelector(':scope > Active');
      if (dEl) dEl.textContent = dayName;
      if (hEl) hEl.textContent = hourName;
      if (lEl && permanentlyLocked !== undefined) lEl.textContent = permanentlyLocked ? 'true' : 'false';
      if (aEl) aEl.textContent = 'true';
      return;
    }
    const { dayTag, hourTag } = detectStartingTimeTagNames(tcList, root);
    const c = doc.createElement('ConstraintActivityPreferredStartingTime');
    const mk = (tag, val) => { const e = doc.createElement(tag); e.textContent = String(val); return e; };
    c.appendChild(mk('Weight_Percentage', '100'));
    c.appendChild(mk('Activity_Id', String(actId)));
    c.appendChild(mk(dayTag, dayName));
    c.appendChild(mk(hourTag, hourName));
    c.appendChild(mk('Permanently_Locked', permanentlyLocked ? 'true' : 'false'));
    c.appendChild(mk('Active', 'true'));
    c.appendChild(mk('Comments', ''));
    tcList.appendChild(c);
  }

  function removeConstraintsForActivity(doc, root, actId) {
    const idStr = String(actId);
    const SINGLE_OK_MULTI = new Set([
      'ConstraintActivitiesOccupyMaxTimeSlotsFromSelection',
      'ConstraintActivitiesOccupyMinTimeSlotsFromSelection',
      'ConstraintActivitiesMinSimultaneousInSelectedTimeSlots',
      'ConstraintActivitiesMaxSimultaneousInSelectedTimeSlots',
      'ConstraintActivitiesMaxDifferentRooms',
      'ConstraintActivitiesOccupyMaxDifferentRooms'
    ]);
    ['Time_Constraints_List', 'Space_Constraints_List'].forEach((listTag) => {
      const list = root.querySelector(`:scope > ${listTag}`);
      if (!list) return;
      Array.from(list.children).forEach((el) => {
        const pairTags = ['First_Activity_Id', 'Second_Activity_Id', 'Third_Activity_Id'];
        for (let i = 0; i < pairTags.length; i++) {
          const pEl = el.querySelector(`:scope > ${pairTags[i]}`);
          if (pEl && pEl.textContent.trim() === idStr) {
            list.removeChild(el);
            return;
          }
        }
        const idEls = Array.from(el.children).filter((ch) => ch.tagName === 'Activity_Id');
        if (!idEls.length) return;
        const hits = idEls.filter((ch) => (ch.textContent || '').trim() === idStr);
        if (!hits.length) return;
        const numEl = Array.from(el.children).find((ch) => ch.tagName === 'Number_of_Activities');
        if (!numEl) {
          list.removeChild(el);
          return;
        }
        hits.forEach((h) => el.removeChild(h));
        const remaining = idEls.length - hits.length;
        const minNeeded = SINGLE_OK_MULTI.has(el.tagName) ? 1 : 2;
        if (remaining < minNeeded) {
          list.removeChild(el);
        } else {
          numEl.textContent = String(remaining);
        }
      });
    });
  }

  function getMaxXmlActivityId(root) {
    let maxId = 0;
    root.querySelectorAll('Activities_List > Activity > Id').forEach((el) => {
      const n = parseInt(el.textContent.trim(), 10);
      if (Number.isFinite(n) && n > maxId) maxId = n;
    });
    return maxId;
  }

  function patchFetXml(rawXml, ops, opts) {
    const options = Object.assign({ lockTime: true }, opts || {});
    const doc = new DOMParser().parseFromString(rawXml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) {
      throw new Error('File .fet gốc không đúng chuẩn XML!');
    }
    const root = doc.documentElement;
    let actList = root.querySelector(':scope > Activities_List');
    if (!actList) { actList = doc.createElement('Activities_List'); root.appendChild(actList); }
    let tcList = root.querySelector(':scope > Time_Constraints_List');
    if (!tcList) { tcList = doc.createElement('Time_Constraints_List'); root.appendChild(tcList); }

    let nextId = getMaxXmlActivityId(root) + 1;
    let addedCount = 0;
    let updatedCount = 0;
    let deletedCount = 0;

    (ops || []).forEach((op) => {
      if (op.type === 'add') {
        const assignedId = op.assignedId ? String(op.assignedId) : String(nextId++);
        const numId = parseInt(assignedId, 10);
        if (Number.isFinite(numId) && numId >= nextId) nextId = numId + 1;
        const teachers = (op.teachers || []).filter(Boolean);
        const students = (op.students || []).filter(Boolean);
        const subj = String(op.subject || '').trim() || 'Học bù';
        const dur = Math.max(1, Number(op.duration) || 1);
        const tags = (op.tags || []).filter(Boolean);

        teachers.forEach((t) => ensureXmlListItem(doc, root, 'Teachers_List', 'Teacher', t));
        ensureXmlListItem(doc, root, 'Subjects_List', 'Subject', subj);
        students.forEach((s) => ensureStudentInXml(doc, root, s));
        tags.forEach((tg) => ensureXmlListItem(doc, root, 'Activity_Tags_List', 'Activity_Tag', tg));

        const actEl = doc.createElement('Activity');
        const mk = (tag, val) => { const e = doc.createElement(tag); e.textContent = String(val); return e; };
        teachers.forEach((t) => actEl.appendChild(mk('Teacher', t)));
        actEl.appendChild(mk('Subject', subj));
        tags.forEach((tg) => actEl.appendChild(mk('Activity_Tag', tg)));
        students.forEach((s) => actEl.appendChild(mk('Students', s)));
        actEl.appendChild(mk('Duration', dur));
        actEl.appendChild(mk('Total_Duration', dur));
        actEl.appendChild(mk('Id', assignedId));
        actEl.appendChild(mk('Activity_Group_Id', '0'));
        actEl.appendChild(mk('Active', 'true'));
        actEl.appendChild(mk('Comments', op.comments || ''));
        actList.appendChild(actEl);

        if (op.dayName && op.hourName) {
          const lockedFlag = op.lockTime !== undefined ? !!op.lockTime : options.lockTime !== false;
          upsertStartingTimeConstraint(doc, root, tcList, assignedId, op.dayName, op.hourName, lockedFlag);
        }
        addedCount++;
      } else if (op.type === 'move') {
        if (op.actId && op.dayName && op.hourName) {
          const lockedFlag = op.lockTime !== undefined ? !!op.lockTime : options.lockTime !== false;
          upsertStartingTimeConstraint(doc, root, tcList, op.actId, op.dayName, op.hourName, lockedFlag);
          updatedCount++;
        }
      } else if (op.type === 'remove_student') {
        if (op.actId && op.student) {
          const target = Array.from(actList.children).find((el) => {
            const idEl = el.querySelector(':scope > Id');
            return idEl && idEl.textContent.trim() === String(op.actId);
          });
          if (target) {
            const rmSet = new Set(Array.isArray(op.student) ? op.student : [op.student]);
            Array.from(target.children).forEach((ch) => {
              if (ch.tagName === 'Students' && rmSet.has(ch.textContent.trim())) {
                target.removeChild(ch);
              }
            });
            const remStudents = Array.from(target.children).filter((ch) => ch.tagName === 'Students');
            if (!remStudents.length) {
              actList.removeChild(target);
              removeConstraintsForActivity(doc, root, op.actId);
              deletedCount++;
            } else {
              updatedCount++;
            }
          }
        }
      } else if (op.type === 'delete') {
        if (op.actId) {
          const target = Array.from(actList.children).find((el) => {
            const idEl = el.querySelector(':scope > Id');
            return idEl && idEl.textContent.trim() === String(op.actId);
          });
          if (target) {
            actList.removeChild(target);
            removeConstraintsForActivity(doc, root, op.actId);
            deletedCount++;
          }
        }
      } else if (op.type === 'remove_hocbu') {
        const tagToRemove = op.tag || 'HocBu';
        const toDelIds = [];
        Array.from(actList.children).forEach((el) => {
          const hasTag = Array.from(el.querySelectorAll(':scope > Activity_Tag')).some((t) => t.textContent.trim() === tagToRemove);
          if (hasTag) {
            const idEl = el.querySelector(':scope > Id');
            if (idEl) toDelIds.push(idEl.textContent.trim());
            actList.removeChild(el);
          }
        });
        toDelIds.forEach((aid) => {
          removeConstraintsForActivity(doc, root, aid);
          deletedCount++;
        });
      } else if (op.type === 'sync_hocbu_lock') {
        const tagTarget = op.tag || 'HocBu';
        const lockVal = op.lockTime ? 'true' : 'false';
        const hbIds = new Set();
        Array.from(actList.children).forEach((el) => {
          const hasTag = Array.from(el.querySelectorAll(':scope > Activity_Tag')).some((t) => t.textContent.trim() === tagTarget);
          if (hasTag) {
            const idEl = el.querySelector(':scope > Id');
            if (idEl) hbIds.add(idEl.textContent.trim());
          }
        });
        if (hbIds.size) {
          Array.from(tcList.children).forEach((el) => {
            if (el.tagName !== 'ConstraintActivityPreferredStartingTime') return;
            const aid = el.querySelector(':scope > Activity_Id');
            if (!aid || !hbIds.has(aid.textContent.trim())) return;
            const lEl = el.querySelector(':scope > Permanently_Locked');
            if (lEl) { lEl.textContent = lockVal; updatedCount++; }
          });
        }
      }
    });

    let serialized = new XMLSerializer().serializeToString(doc);
    if (!/^<\?xml\b/i.test(serialized)) {
      serialized = '<?xml version="1.0" encoding="UTF-8"?>\n' + serialized;
    }
    return { xmlText: serialized, addedCount, updatedCount, deletedCount };
  }

  function buildFetXmlFromMemory(fetData, opts) {
    const lockTime = !(opts && opts.lockTime === false);
    const escXml = (v) => String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const lines = [];
    lines.push('<?xml version="1.0" encoding="UTF-8"?>');
    lines.push('<fet version="6.25.0">');
    lines.push(`<Mode>${escXml(fetData.mode || 'Official')}</Mode>`);
    lines.push(`<Institution_Name>${escXml(fetData.institutionName || 'Trường THPT')}</Institution_Name>`);
    lines.push('<Comments></Comments>');
    lines.push('<Days_List>');
    lines.push(`  <Number_of_Days>${(fetData.days || []).length}</Number_of_Days>`);
    (fetData.days || []).forEach((d) => lines.push(`  <Day><Name>${escXml(d.name)}</Name></Day>`));
    lines.push('</Days_List>');
    lines.push('<Hours_List>');
    lines.push(`  <Number_of_Hours>${(fetData.hours || []).length}</Number_of_Hours>`);
    (fetData.hours || []).forEach((h) => lines.push(`  <Hour><Name>${escXml(h.name)}</Name></Hour>`));
    lines.push('</Hours_List>');
    lines.push('<Subjects_List>');
    (fetData.subjects || []).forEach((s) => lines.push(`  <Subject><Name>${escXml(s.name)}</Name><Comments></Comments></Subject>`));
    lines.push('</Subjects_List>');
    lines.push('<Activity_Tags_List>');
    lines.push('  <Activity_Tag><Name>HocBu</Name><Printable>true</Printable><Comments></Comments></Activity_Tag>');
    lines.push('</Activity_Tags_List>');
    lines.push('<Teachers_List>');
    (fetData.teachers || []).forEach((t) => lines.push(`  <Teacher><Name>${escXml(t.name)}</Name><Target_Number_of_Hours>0</Target_Number_of_Hours><Qualified_Subjects></Qualified_Subjects><Comments></Comments></Teacher>`));
    lines.push('</Teachers_List>');
    lines.push('<Students_List>');
    const clsNames = new Set();
    (fetData.activities || []).forEach((a) => (a.students || []).forEach((s) => clsNames.add(s)));
    Array.from(clsNames).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })).forEach((c) => {
      lines.push(`  <Year><Name>${escXml(c)}</Name><Number_of_Students>0</Number_of_Students></Year>`);
    });
    lines.push('</Students_List>');
    lines.push('<Activities_List>');
    (fetData.activities || []).forEach((a) => {
      if (a.active === false) return;
      lines.push('  <Activity>');
      (a.teachers || []).forEach((t) => lines.push(`    <Teacher>${escXml(t)}</Teacher>`));
      lines.push(`    <Subject>${escXml(a.subject || '')}</Subject>`);
      (a.activityTags || []).forEach((tg) => lines.push(`    <Activity_Tag>${escXml(tg)}</Activity_Tag>`));
      (a.students || []).forEach((s) => lines.push(`    <Students>${escXml(s)}</Students>`));
      lines.push(`    <Duration>${a.duration || 1}</Duration>`);
      lines.push(`    <Total_Duration>${a.totalDuration || a.duration || 1}</Total_Duration>`);
      lines.push(`    <Id>${escXml(a.id)}</Id>`);
      lines.push(`    <Activity_Group_Id>${escXml(a.activityGroupId || '0')}</Activity_Group_Id>`);
      lines.push('    <Active>true</Active>');
      lines.push(`    <Comments>${escXml(a.comments || '')}</Comments>`);
      lines.push('  </Activity>');
    });
    lines.push('</Activities_List>');
    lines.push('<Buildings_List></Buildings_List><Rooms_List></Rooms_List>');
    lines.push('<Time_Constraints_List>');
    lines.push('  <ConstraintBasicCompulsoryTime><Weight_Percentage>100</Weight_Percentage><Active>true</Active><Comments></Comments></ConstraintBasicCompulsoryTime>');
    if (fetData.placements) {
      (fetData.activities || []).forEach((a) => {
        if (a.active === false) return;
        const p = fetData.placements.get(a.id);
        if (!p) return;
        const isHb = Array.isArray(a.activityTags) && a.activityTags.includes('HocBu');
        const lockedStr = isHb ? (lockTime ? 'true' : 'false') : (p.permanentlyLocked === false && !lockTime ? 'false' : 'true');
        lines.push('  <ConstraintActivityPreferredStartingTime>');
        lines.push('    <Weight_Percentage>100</Weight_Percentage>');
        lines.push(`    <Activity_Id>${escXml(a.id)}</Activity_Id>`);
        lines.push(`    <Preferred_Day>${escXml(p.dayName)}</Preferred_Day>`);
        lines.push(`    <Preferred_Hour>${escXml(p.hourName)}</Preferred_Hour>`);
        lines.push(`    <Permanently_Locked>${lockedStr}</Permanently_Locked>`);
        lines.push('    <Active>true</Active>');
        lines.push('    <Comments></Comments>');
        lines.push('  </ConstraintActivityPreferredStartingTime>');
      });
    }
    lines.push('</Time_Constraints_List>');
    lines.push('<Space_Constraints_List><ConstraintBasicCompulsorySpace><Weight_Percentage>100</Weight_Percentage><Active>true</Active><Comments></Comments></ConstraintBasicCompulsorySpace></Space_Constraints_List>');
    lines.push('</fet>');
    return lines.join('\n');
  }

  // Session-scoped undo stack, pending XML ops & make-up log
  const editorState = {
    sessionKey: '',
    undoStack: [], // [{ rawFetXml, serializedFet, logLen, opsLen }]
    changeLog: [], // [{ time, kind, clsLabel, slotLabel, colIdx, sessIdx, rowStart, rowEnd, dayLbl, sessLbl, detail, note, dedupKey }]
    pendingXmlOps: [],
    initialOrigFetXml: '',
    initialOrigFetName: '',
    initialOrigBackedUp: false,
    externalBaseFetOrigXml: '',
    externalBaseFetXml: '',
    externalBaseFetName: ''
  };

  function resetSessionState() {
    editorState.sessionKey = '';
    editorState.undoStack = [];
    editorState.changeLog = [];
    editorState.pendingXmlOps = [];
    editorState.initialOrigFetXml = '';
    editorState.initialOrigFetName = '';
    editorState.initialOrigBackedUp = false;
    editorState.externalBaseFetOrigXml = '';
    editorState.externalBaseFetXml = '';
    editorState.externalBaseFetName = '';
  }

  function ensureEditorSessionScope(st) {
    const key = `${(st && st.activeSessionId) || ''}||${(st && st.loadedFileName) || ''}`;
    if (editorState.sessionKey && editorState.sessionKey !== key) {
      resetSessionState();
    }
    editorState.sessionKey = key;
    if (!editorState.initialOrigFetXml && st && st.rawFetXml) {
      editorState.initialOrigFetXml = st.rawFetXml;
      editorState.initialOrigFetName = st.loadedFileName || 'TKB.fet';
    }
  }

  function buildNormalizedMakeupLog(rawLog) {
    const list = Array.isArray(rawLog) ? rawLog : [];
    const latestByKey = new Map();
    const special = [];
    list.forEach((it, idx) => {
      if (it.kind === 'add' && it.dedupKey) {
        latestByKey.set(it.dedupKey, Object.assign({ _order: idx }, it));
      } else {
        special.push(Object.assign({ _order: idx }, it));
      }
    });
    const combined = [...special, ...Array.from(latestByKey.values())].sort((a, b) => a._order - b._order);
    const merged = [];
    combined.forEach((it) => {
      const prev = merged[merged.length - 1];
      if (
        prev &&
        it.kind === 'add' && prev.kind === 'add' &&
        prev.clsLabel === it.clsLabel &&
        prev.colIdx === it.colIdx &&
        prev.sessIdx === it.sessIdx &&
        prev.subjectSig === it.subjectSig &&
        it.rowStart === prev.rowEnd + 1
      ) {
        prev.rowEnd = it.rowEnd;
        const cnt = prev.rowEnd - prev.rowStart + 1;
        prev.slotLabel = `${prev.sessLbl} ${prev.dayLbl} • Tiết ${prev.rowStart + 1}–${prev.rowEnd + 1}`;
        prev.detail = `➕ Thêm ${cnt}t: ${prev.subjectSig}`;
        if (it.note && !prev.note.includes(it.note)) prev.note = prev.note ? `${prev.note}; ${it.note}` : it.note;
      } else {
        merged.push(Object.assign({}, it));
      }
    });
    return merged;
  }

  function getNextMemoryActivityId(fetData) {
    let maxId = 100000;
    (fetData.activities || []).forEach((a) => {
      const n = parseInt(a.id, 10);
      if (Number.isFinite(n) && n >= maxId) maxId = n + 1;
    });
    return maxId;
  }

  function pushUndo(st) {
    if (!st || !st.fetData || !global.SessionStore) return;
    editorState.undoStack.push({
      rawFetXml: st.rawFetXml || '',
      serializedFet: JSON.parse(JSON.stringify(global.SessionStore.serializeFetData(st.fetData))),
      logLen: editorState.changeLog.length,
      opsLen: editorState.pendingXmlOps.length
    });
    if (editorState.undoStack.length > 25) editorState.undoStack.shift();
  }

  function applyFetChangeToApp(st, bridge, newXml, updatedFetData, logEntry, xmlOpsBatch) {
    if (newXml) st.rawFetXml = newXml;
    if (updatedFetData) st.fetData = updatedFetData;
    if (Array.isArray(xmlOpsBatch) && xmlOpsBatch.length) {
      editorState.pendingXmlOps.push(...xmlOpsBatch);
    }
    if (Array.isArray(logEntry)) {
      logEntry.forEach((le) => { if (le) editorState.changeLog.push(le); });
    } else if (logEntry) {
      editorState.changeLog.push(logEntry);
    }
    if (bridge && typeof bridge.afterDirectEdit === 'function') {
      bridge.afterDirectEdit();
    }
  }

  async function backupRawFetXmlToDisk(xmlText, fileName, saveDir) {
    if (!xmlText || !global.__FET_DESKTOP_BRIDGE__) return '';
    try {
      const headers = { 'X-File-Name': encodeURIComponent(fileName || 'TKB.fet') };
      if (saveDir) headers['X-Save-Dir'] = encodeURIComponent(saveDir);
      const bResp = await fetch('/__backup-fet', {
        method: 'POST',
        headers,
        body: new TextEncoder().encode(xmlText)
      });
      const bJson = await bResp.json();
      return (bJson && bJson.ok && bJson.backupPath) ? bJson.backupPath : '';
    } catch (_) {
      return '';
    }
  }

  async function saveFetFileWithAutoBackup(xmlText, suggestedName) {
    const bytes = new TextEncoder().encode(xmlText);
    if (global.__FET_DESKTOP_BRIDGE__) {
      const resp = await fetch('/__save-file-as', {
        method: 'POST',
        headers: { 'X-File-Name': encodeURIComponent(suggestedName) },
        body: bytes
      });
      const json = await resp.json();
      if (json && json.ok) {
        const origXml = editorState.externalBaseFetOrigXml || editorState.initialOrigFetXml || '';
        const origName = editorState.externalBaseFetName || editorState.initialOrigFetName || suggestedName;
        if (origXml && !editorState.initialOrigBackedUp) {
          const destPath = String(json.path || '');
          const saveDir = destPath.replace(/[\\/][^\\/]+$/, '');
          const bp = await backupRawFetXmlToDisk(origXml, origName, saveDir);
          if (bp) {
            editorState.initialOrigBackedUp = true;
            json.origBackupPath = bp;
          }
        }
      }
      return json;
    }
    if (global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
      const blob = new Blob([xmlText], { type: 'application/xml;charset=utf-8' });
      await global.ZipExporter.triggerBlobDownload(blob, suggestedName);
      return { ok: true, filename: suggestedName, backupPath: '' };
    }
    return { ok: false, error: 'Không hỗ trợ lưu file trên môi trường này.' };
  }

  function exportMakeupNoticeWord(st) {
    const normLog = buildNormalizedMakeupLog(editorState.changeLog);
    if (!normLog.length) {
      if (global.showAppAlert) global.showAppAlert('Chưa có tiết học bù / điều chỉnh nào trong phiên này để xuất thông báo.', 'Thông báo', 'info');
      return;
    }
    const school = (st && st.settings && st.settings.schoolName) || 'TRƯỜNG THPT';
    const dept = (st && st.settings && st.settings.departmentName) || 'SỞ GD&ĐT PHÚ THỌ';
    const actSess = (st && Array.isArray(st.savedSessions))
      ? st.savedSessions.find((s) => s && s.id === st.activeSessionId)
      : null;
    const sessDisplayName = (actSess && actSess.name) || (st && st.loadedFileName) || 'TKB hiện hành';
    const sessEffDate = (actSess && actSess.effectiveDate !== undefined)
      ? String(actSess.effectiveDate || '').trim()
      : String((st && st.settings && st.settings.effectiveDate) || '').trim();
    const sessEffNote = (sessEffDate && !sessDisplayName.includes(sessEffDate)) ? ` • Áp dụng từ: ${sessEffDate}` : '';
    const today = new Date();
    const dateStr = `ngày ${String(today.getDate()).padStart(2, '0')} tháng ${String(today.getMonth() + 1).padStart(2, '0')} năm ${today.getFullYear()}`;
    const rows = normLog.map((it, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="text-align:center;font-weight:bold;">${escHtml(it.clsLabel)}</td>
        <td>${escHtml(it.slotLabel)}</td>
        <td>${escHtml(it.detail)}</td>
        <td>${escHtml(it.note || '')}</td>
      </tr>`).join('');
    const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>@page{size:210mm 297mm;margin:18mm 15mm 18mm 20mm;}body{font-family:'Times New Roman',serif;font-size:12.5pt;color:#0f172a;}table.tbl{width:100%;border-collapse:collapse;margin-top:10px;font-size:11.5pt;}table.tbl th,table.tbl td{border:1px solid #334155;padding:6px 8px;}table.tbl th{background:#e2e8f0;font-weight:bold;text-align:center;}</style></head><body>
      <table style="width:100%;border:none;margin-bottom:8px;"><tr>
        <td style="text-align:center;width:45%;font-size:11pt;"><div>${escHtml(dept.toUpperCase())}</div><div><strong>${escHtml(school.toUpperCase())}</strong></div></td>
        <td style="text-align:center;width:55%;font-size:11pt;"><div><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong></div><div><strong>Độc lập - Tự do - Hạnh phúc</strong></div><div style="font-style:italic;margin-top:4px;">......, ${dateStr}</div></td>
      </tr></table>
      <h2 style="text-align:center;margin:10px 0 4px;font-size:14pt;">THÔNG BÁO LỊCH HỌC BÙ / ĐIỀU CHỈNH THỜI KHÓA BIỂU</h2>
      <p style="text-align:center;font-style:italic;margin:0 0 10px;">(Kèm theo phiên TKB: ${escHtml(sessDisplayName + sessEffNote)})</p>
      <table class="tbl">
        <thead><tr><th style="width:38px;">STT</th><th style="width:95px;">Lớp</th><th style="width:185px;">Thời gian</th><th>Nội dung điều chỉnh / Học bù</th><th style="width:150px;">Ghi chú</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <table style="width:100%;border:none;margin-top:22px;"><tr><td style="width:55%;"></td><td style="text-align:center;"><strong>KT. HIỆU TRƯỞNG<br/>PHÓ HIỆU TRƯỞNG</strong><div style="height:55px;"></div></td></tr></table>
    </body></html>`;
    const blob = global.DocxHelper && typeof global.DocxHelper.htmlToDocxBlob === 'function'
      ? global.DocxHelper.htmlToDocxBlob(html)
      : new Blob(['\ufeff' + html], { type: 'application/msword;charset=utf-8' });
    if (global.ZipExporter && global.ZipExporter.triggerBlobDownload) {
      global.ZipExporter.triggerBlobDownload(blob, `Thong-Bao-Hoc-Bu-TKB-${today.toISOString().slice(0, 10)}.docx`);
    }
  }

  function openDirectEditorModal(initialOpts) {
    const bridge = getBridge();
    const st = bridge && bridge.getState ? bridge.getState() : null;
    if (!st || !st.fetData) {
      if (global.showAppAlert) global.showAppAlert('Hãy nạp một file Thời khóa biểu (.fet hoặc Excel) trước khi chỉnh sửa / xếp học bù!', 'Chưa có TKB', 'warn');
      return;
    }
    ensureEditorSessionScope(st);

    const oldBd = document.getElementById('tkbDirectEditorBackdrop');
    if (oldBd) oldBd.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'tkbDirectEditorBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10080;background:rgba(15,23,42,0.62);display:flex;align-items:center;justify-content:center;padding:12px;';

    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(1160px,97vw);max-height:94vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,0.4);">
        <div style="padding:11px 16px;background:linear-gradient(90deg,#0f172a,#1d4ed8);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:nowrap;">
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">✏️ Thêm tiết / Xếp Học bù / Hoán đổi trực tiếp &amp; Up sang file .fet</div>
            <div id="deSubHeader" style="font-size:11.5px;color:#dbeafe;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:nowrap;flex-shrink:0;margin-left:auto;">
            <button type="button" class="btn btn-sm" id="btnDeUndo" style="background:rgba(255,255,255,0.16);color:#fff;border:1px solid rgba(255,255,255,0.3);font-weight:700;">↩️ Hoàn tác (0)</button>
            <button type="button" class="btn btn-sm" id="btnDeRemoveHocBu" style="background:#fef3c7;color:#92400e;border:none;font-weight:700;" title="Gỡ toàn bộ các tiết đã gắn thẻ HocBu để quay lại TKB chính khóa sạch">🧹 Gỡ tiết HocBu</button>
            <button type="button" class="btn btn-sm" id="btnDeUpFet" style="background:#10b981;color:#fff;border:none;font-weight:700;padding:5px 12px;" title="Lưu / ghi thẳng các thay đổi vào file .fet (tự động sao lưu file .fet cũ vào thư mục _Backup_FET)">⚡ Up / Lưu file .fet</button>
            <button type="button" id="btnDeClose" style="background:rgba(255,255,255,0.16);border:none;color:#fff;width:30px;height:30px;border-radius:8px;font-size:16px;cursor:pointer;flex-shrink:0;">✕</button>
          </div>
        </div>

        <div style="padding:8px 14px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-sm de-tab-btn" data-tab="add" style="font-weight:700;">➕ Thêm / Sửa tiết (Học bù)</button>
            <button type="button" class="btn btn-sm de-tab-btn" data-tab="swap" style="font-weight:700;">⇄ Hoán đổi / Dời tiết</button>
            <button type="button" class="btn btn-sm de-tab-btn" data-tab="swapSession" style="font-weight:700;">🗓️ Đổi buổi / tiết</button>
            <button type="button" class="btn btn-sm de-tab-btn" data-tab="del" style="font-weight:700;">🗑 Xóa tiết</button>
            <button type="button" class="btn btn-sm de-tab-btn" data-tab="log" id="btnDeTabLog" style="font-weight:700;">📋 Nhật ký học bù (0)</button>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12px;">
            <label style="display:inline-flex;align-items:center;gap:4px;font-weight:700;color:#1e3a8a;cursor:pointer;" title="Khi xuất .fet sẽ khóa cứng đúng Thứ-Tiết vừa xếp (Permanently_Locked=true); bỏ tích để FET tự chạy xếp lại">
              <input type="checkbox" id="chkDeLockFet" checked style="accent-color:#2563eb;" /> 🔒 Khóa cứng giờ trong .fet
            </label>
            <label style="display:inline-flex;align-items:center;gap:4px;font-weight:700;color:#047857;cursor:pointer;" title="Gắn thẻ Activity_Tag = HocBu vào các tiết vừa thêm để dễ phân biệt và gỡ nhanh khi hết tuần bù">
              <input type="checkbox" id="chkDeTagHocBu" checked style="accent-color:#059669;" /> 🏷️ Gắn thẻ HocBu
            </label>
            <input type="file" id="inpDePickBaseFet" accept=".fet" style="display:none;" />
            <button type="button" class="btn btn-sm btn-soft" id="btnDePickBaseFet" style="font-size:11.5px;padding:3px 8px;" title="Chọn một file .fet dự án gốc khác trên máy để vá trực tiếp thay đổi vào">📂 Chọn .fet gốc</button>
          </div>
        </div>

        <div style="flex:1;overflow:auto;padding:12px 16px;display:flex;flex-direction:column;gap:10px;font-size:12.5px;color:#0f172a;">
          <!-- Selector hàng trên: Lớp + Thứ + Buổi + Tiết -->
          <div id="deSlotPickerBar" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;padding:9px 11px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;align-items:end;">
            <div>
              <label style="display:block;font-size:11px;font-weight:700;color:#1e3a8a;margin-bottom:2px;">Lớp học</label>
              <select id="selDeClass" style="width:100%;padding:5px 7px;border:1px solid #93c5fd;border-radius:7px;font-weight:700;background:#fff;"></select>
            </div>
            <div>
              <label style="display:block;font-size:11px;font-weight:700;color:#1e3a8a;margin-bottom:2px;">Thứ</label>
              <select id="selDeDay" style="width:100%;padding:5px 7px;border:1px solid #93c5fd;border-radius:7px;font-weight:700;background:#fff;"></select>
            </div>
            <div>
              <label style="display:block;font-size:11px;font-weight:700;color:#1e3a8a;margin-bottom:2px;">Buổi</label>
              <select id="selDeSession" style="width:100%;padding:5px 7px;border:1px solid #93c5fd;border-radius:7px;font-weight:700;background:#fff;">
                <option value="0">☀ Buổi Sáng</option>
                <option value="1">🌤 Buổi Chiều</option>
              </select>
            </div>
            <div>
              <label style="display:block;font-size:11px;font-weight:700;color:#1e3a8a;margin-bottom:2px;">Tiết bắt đầu</label>
              <select id="selDePeriod" style="width:100%;padding:5px 7px;border:1px solid #93c5fd;border-radius:7px;font-weight:700;background:#fff;"></select>
            </div>
            <div id="deSpanWrap">
              <label style="display:block;font-size:11px;font-weight:700;color:#047857;margin-bottom:2px;">Số tiết liền</label>
              <select id="selDeSpan" style="width:100%;padding:5px 7px;border:1px solid #6ee7b7;border-radius:7px;font-weight:700;background:#ecfdf5;color:#065f46;">
                <option value="1">1 tiết</option>
                <option value="2">2 tiết liền</option>
                <option value="3">3 tiết liền</option>
              </select>
            </div>
          </div>

          <div id="deCurrentSlotInfo" style="padding:7px 10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;"></div>

          <!-- Lưới TKB mini click chọn nhanh ô tiết -->
          <div id="deQuickGridWrap" style="border:1px solid #bfdbfe;border-radius:9px;background:#fff;overflow:hidden;">
            <div style="display:flex;align-items:center;justify-content:space-between;padding:5px 10px;background:#f0f9ff;border-bottom:1px solid #dbeafe;">
              <strong style="font-size:11.5px;color:#0369a1;">🗓️ Bảng TKB chọn nhanh ô tiết (click thẳng vào ô để thêm / sửa học bù)</strong>
              <button type="button" id="btnDeToggleQuickGrid" class="btn btn-sm btn-soft" style="padding:1px 8px;font-size:11px;font-weight:700;">▾ Thu gọn</button>
            </div>
            <div id="deQuickGridBody" style="padding:6px 8px;overflow-x:auto;"></div>
          </div>

          <!-- TAB 1: THÊM / SỬA -->
          <div id="dePaneAdd" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:grid;grid-template-columns:1.05fr 0.95fr;gap:12px;align-items:start;">
              <!-- Cột trái: Form nhập liệu + Ghép GV + Ghép Lớp + Song song + Cảnh báo -->
              <div style="display:flex;flex-direction:column;gap:8px;">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:9px 10px;background:#fff;border:1px solid #cbd5e1;border-radius:9px;">
                  <div>
                    <label style="display:block;font-size:11.5px;font-weight:700;color:#334155;margin-bottom:3px;">Môn học</label>
                    <input list="dlDeSubjects" id="inpDeSubject" placeholder="Chọn hoặc gõ tên môn..." style="width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px;font-weight:700;" />
                    <datalist id="dlDeSubjects"></datalist>
                  </div>
                  <div>
                    <label style="display:block;font-size:11.5px;font-weight:700;color:#334155;margin-bottom:3px;">Giáo viên chính</label>
                    <select id="selDeTeacher" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px;font-weight:700;"></select>
                  </div>
                  <div style="grid-column:span 2;display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                    <select id="selDeCoTeacher" style="flex:1;min-width:170px;padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;"></select>
                    <button type="button" class="btn btn-sm btn-soft" id="btnDeAddCoTeacher" style="font-weight:700;">+ Ghép thêm GV</button>
                  </div>
                  <div id="deCoTeachersChips" style="grid-column:span 2;display:flex;flex-wrap:wrap;gap:5px;"></div>
                </div>

                <!-- Ghép nhiều lớp -->
                <div style="padding:8px 10px;background:#fffbeb;border:1px solid #fde68a;border-radius:9px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
                    <strong style="font-size:12px;color:#92400e;">🔀 Ghép thêm Lớp học cùng tiết (Lớp ghép nhiều lớp):</strong>
                    <label style="font-size:11.5px;color:#78350f;cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
                      <input type="checkbox" id="chkDeOtherGrades" style="accent-color:#d97706;" /> Hiện khối khác
                    </label>
                  </div>
                  <div id="deMergeClassesBox" style="display:flex;flex-wrap:wrap;gap:5px;max-height:76px;overflow-y:auto;"></div>
                </div>

                <!-- Chia nhóm học song song -->
                <div style="padding:8px 10px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:9px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                    <strong style="font-size:12px;color:#065f46;">⚡ Chia nhóm học song song cùng ô (nhiều môn / nhiều GV):</strong>
                    <button type="button" class="btn btn-sm btn-soft" id="btnDeAddParallel" style="font-size:11px;padding:2px 8px;border-color:#6ee7b7;color:#065f46;font-weight:700;">+ Thêm nhóm song song</button>
                  </div>
                  <div id="deParallelList" style="display:flex;flex-direction:column;gap:5px;margin-top:5px;"></div>
                </div>

                <!-- Tùy chọn kiểu lưu FET khi xếp 2-3 tiết liền, ghi đè & ghi chú -->
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:7px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12px;">
                  <label style="display:inline-flex;align-items:center;gap:4px;font-weight:700;color:#b45309;cursor:pointer;" title="Khi ô đang có sẵn tiết: tự động thay thế tiết cũ (tách an toàn nếu là lớp ghép hoặc tiết đôi/ba) để tránh lỗi trùng lớp khi mở trong FET">
                    <input type="checkbox" id="chkDeReplaceExisting" checked style="accent-color:#d97706;" /> Thay thế tiết cũ nếu ô đã có tiết
                  </label>
                  <label style="display:inline-flex;align-items:center;gap:4px;font-weight:700;color:#334155;cursor:pointer;" title="Khi thêm 2-3 tiết liền: lưu thành 2-3 tiết đơn (Duration=1) khóa liền nhau sẽ linh hoạt hơn khi đổi tiết lẻ sau này; tích vào đây để gộp thành 1 khối Duration=2/3">
                    <input type="checkbox" id="chkDeBlockDuration" style="accent-color:#2563eb;" /> Gộp thành 1 khối tiết đôi/ba trong .fet
                  </label>
                  <input type="text" id="inpDeNote" placeholder="Ghi chú (VD: Học bù buổi thi K10-11)..." style="flex:1;min-width:160px;padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;" />
                </div>

                <!-- Cảnh báo đụng giờ + Thẻ tải buổi -->
                <div id="deConflictAlert" style="display:none;padding:8px 10px;background:#fef2f2;border:1.5px solid #ef4444;color:#991b1b;border-radius:8px;font-size:12px;line-height:1.45;"></div>
                <div id="deSessionLoadBox" style="padding:8px 10px;background:#f0f9ff;border:1px solid #7dd3fc;border-radius:8px;font-size:12px;line-height:1.45;"></div>

                <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
                  <button type="button" class="btn btn-sm btn-primary" id="btnDeApplyAdd" style="background:linear-gradient(135deg,#059669,#0d9488);border-color:#059669;font-weight:700;padding:7px 16px;font-size:13px;">✓ Thêm / Cập nhật vào TKB &amp; Đồng bộ 9 tab</button>
                </div>
              </div>

              <!-- Cột phải: Gợi ý thông minh (Không trùng ÔnTN + Đã có giờ buổi đó + Trống tiết sau) -->
              <div style="display:flex;flex-direction:column;gap:8px;padding:10px 11px;background:#f8fafc;border:1.5px solid #93c5fd;border-radius:10px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                  <strong style="font-size:12.5px;color:#1e3a8a;">✨ Đề xuất GV dạy bù tối ưu cho ô này</strong>
                  <input type="text" id="inpDeSuggestSearch" placeholder="Tìm nhanh GV / môn..." style="width:150px;padding:3px 7px;border:1px solid #cbd5e1;border-radius:6px;font-size:11.5px;" />
                </div>
                <div id="deOntnInfoLine" style="font-size:11.5px;padding:5px 8px;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;color:#92400e;"></div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:11.5px;">
                  <label style="display:inline-flex;align-items:center;gap:4px;font-weight:700;color:#065f46;cursor:pointer;">
                    <input type="checkbox" id="chkDeFilterNonOntn" checked style="accent-color:#059669;" /> Không trùng chuyên môn ÔnTN lớp này
                  </label>
                  <label style="display:inline-flex;align-items:center;gap:4px;font-weight:700;color:#1d4ed8;cursor:pointer;">
                    <input type="checkbox" id="chkDeOnlyHasSession" style="accent-color:#2563eb;" /> Chỉ hiện GV đã có giờ buổi này
                  </label>
                </div>
                <div style="font-size:11px;color:#475569;">Thứ tự xếp hạng: <strong>1. Trống giờ &amp; không coi thi</strong> → <strong>2. Đã có giờ buổi này</strong> → <strong>3. Tiết liền sau trống (2–3t liền)</strong> → <strong>4. GV dạy lớp này</strong>.</div>
                <div id="deSuggestList" style="max-height:330px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;padding-right:2px;"></div>
                <div id="deBestSlotsBox" style="padding:7px 9px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;font-size:11.5px;"></div>
              </div>
            </div>
          </div>

          <!-- TAB 2B: ĐỔI LỊCH CẢ BUỔI HỌC HOẶC 2 TIẾT ĐỒNG LOẠT -->
          <div id="dePaneSwapSession" style="display:none;flex-direction:column;gap:10px;">
            <div style="display:flex;gap:14px;flex-wrap:wrap;padding:8px 12px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:9px;">
              <label style="display:inline-flex;align-items:center;gap:5px;font-weight:700;color:#1e3a8a;cursor:pointer;">
                <input type="radio" name="radDeSwapSessMode" id="radDeSwapSessModeSession" value="session" checked style="accent-color:#1d4ed8;" /> 🗓️ Đổi cả 2 buổi (Buổi A ↔ Buổi B)
              </label>
              <label style="display:inline-flex;align-items:center;gap:5px;font-weight:700;color:#6d28d9;cursor:pointer;">
                <input type="radio" name="radDeSwapSessMode" id="radDeSwapSessModePeriod" value="period" style="accent-color:#6d28d9;" /> 🔁 Đổi 2 tiết đồng loạt (VD: Tiết 1 ↔ Tiết 5 trong cùng buổi)
              </label>
            </div>
            <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;padding:12px;background:#f5f3ff;border:1.5px solid #c4b5fd;border-radius:10px;">
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px;">
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;color:#5b21b6;margin-bottom:2px;">Vị trí A — Thứ</label>
                  <select id="selDeSessADay" style="width:100%;padding:5px 7px;border:1px solid #a78bfa;border-radius:7px;font-weight:700;background:#fff;"></select>
                </div>
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;color:#5b21b6;margin-bottom:2px;">Sáng/Chiều</label>
                  <select id="selDeSessASess" style="width:100%;padding:5px 7px;border:1px solid #a78bfa;border-radius:7px;font-weight:700;background:#fff;">
                    <option value="0">☀ Buổi Sáng</option>
                    <option value="1">🌤 Buổi Chiều</option>
                  </select>
                </div>
                <div id="deSessAPerWrap" style="display:none;">
                  <label style="display:block;font-size:11px;font-weight:700;color:#5b21b6;margin-bottom:2px;">Tiết A</label>
                  <select id="selDeSessAPer" style="width:100%;padding:5px 7px;border:1px solid #a78bfa;border-radius:7px;font-weight:700;background:#fff;"></select>
                </div>
              </div>
              <div style="font-size:20px;font-weight:700;color:#6d28d9;text-align:center;">⇄</div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px;">
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;color:#1d4ed8;margin-bottom:2px;">Vị trí B — Thứ</label>
                  <select id="selDeSessBDay" style="width:100%;padding:5px 7px;border:1px solid #93c5fd;border-radius:7px;font-weight:700;background:#fff;"></select>
                </div>
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;color:#1d4ed8;margin-bottom:2px;">Sáng/Chiều</label>
                  <select id="selDeSessBSess" style="width:100%;padding:5px 7px;border:1px solid #93c5fd;border-radius:7px;font-weight:700;background:#fff;">
                    <option value="0">☀ Buổi Sáng</option>
                    <option value="1">🌤 Buổi Chiều</option>
                  </select>
                </div>
                <div id="deSessBPerWrap" style="display:none;">
                  <label style="display:block;font-size:11px;font-weight:700;color:#1d4ed8;margin-bottom:2px;">Tiết B</label>
                  <select id="selDeSessBPer" style="width:100%;padding:5px 7px;border:1px solid #93c5fd;border-radius:7px;font-weight:700;background:#fff;"></select>
                </div>
              </div>
            </div>
            <div style="padding:9px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
                <strong style="font-size:12px;color:#334155;">Phạm vi áp dụng:</strong>
                <label style="display:inline-flex;align-items:center;gap:5px;font-weight:700;color:#0f172a;cursor:pointer;">
                  <input type="radio" name="radDeSwapSessScope" id="radDeSwapSessAll" value="all" checked style="accent-color:#6d28d9;" /> Toàn trường (Tất cả lớp — An toàn 0% trùng)
                </label>
                <label style="display:inline-flex;align-items:center;gap:5px;font-weight:700;color:#1d4ed8;cursor:pointer;">
                  <input type="radio" name="radDeSwapSessScope" id="radDeSwapSessSome" value="some" style="accent-color:#2563eb;" /> Chọn lớp cụ thể
                </label>
              </div>
              <div id="deSwapSessClassesWrap" style="display:none;flex-direction:column;gap:6px;">
                <div style="display:flex;gap:6px;align-items:center;">
                  <button type="button" class="btn btn-sm btn-soft" id="btnDeSwapSessCheckAll" style="font-size:11px;padding:2px 8px;">Chọn hết</button>
                  <button type="button" class="btn btn-sm btn-soft" id="btnDeSwapSessUncheckAll" style="font-size:11px;padding:2px 8px;">Bỏ chọn</button>
                </div>
                <div id="deSwapSessClassList" style="display:flex;flex-wrap:wrap;gap:6px;max-height:110px;overflow-y:auto;padding:4px;background:#fff;border:1px solid #cbd5e1;border-radius:7px;"></div>
              </div>
            </div>
            <div id="deSwapSessPreview" style="padding:9px 11px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;font-size:12.5px;line-height:1.5;"></div>
            <div id="deSwapSessConflict" style="display:none;padding:9px 11px;background:#fef2f2;border:1.5px solid #ef4444;color:#991b1b;border-radius:8px;font-size:12px;line-height:1.5;max-height:140px;overflow-y:auto;"></div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-sm btn-primary" id="btnDeApplySwapSession" style="background:linear-gradient(135deg,#6d28d9,#4f46e5);border-color:#6d28d9;font-weight:700;padding:7px 16px;font-size:13px;">⇄ Hoán đổi 2 buổi &amp; Đồng bộ 9 tab</button>
            </div>
          </div>

          <!-- TAB 2: HOÁN ĐỔI / DỜI TIẾT -->
          <div id="dePaneSwap" style="display:none;flex-direction:column;gap:10px;">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;padding:10px 12px;background:#fffbeb;border:1px solid #fcd34d;border-radius:9px;align-items:end;">
              <div>
                <label style="display:block;font-size:11px;font-weight:700;color:#92400e;margin-bottom:2px;">Chuyển / Đổi tới Thứ</label>
                <select id="selDeSwapDay" style="width:100%;padding:5px 7px;border:1px solid #f59e0b;border-radius:7px;font-weight:700;background:#fff;"></select>
              </div>
              <div>
                <label style="display:block;font-size:11px;font-weight:700;color:#92400e;margin-bottom:2px;">Buổi đích</label>
                <select id="selDeSwapSession" style="width:100%;padding:5px 7px;border:1px solid #f59e0b;border-radius:7px;font-weight:700;background:#fff;">
                  <option value="0">☀ Buổi Sáng</option>
                  <option value="1">🌤 Buổi Chiều</option>
                </select>
              </div>
              <div>
                <label style="display:block;font-size:11px;font-weight:700;color:#92400e;margin-bottom:2px;">Tiết đích</label>
                <select id="selDeSwapPeriod" style="width:100%;padding:5px 7px;border:1px solid #f59e0b;border-radius:7px;font-weight:700;background:#fff;"></select>
              </div>
            </div>
            <div id="deSwapPreview" style="padding:9px 11px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;font-size:12.5px;line-height:1.5;"></div>
            <div id="deSwapConflictAlert" style="display:none;padding:9px 11px;background:#fef2f2;border:1.5px solid #ef4444;color:#991b1b;border-radius:8px;font-size:12px;line-height:1.5;"></div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-sm btn-primary" id="btnDeApplySwap" style="background:#d97706;border-color:#d97706;font-weight:700;padding:7px 18px;">⇄ Thực hiện Hoán đổi / Dời tiết &amp; Đồng bộ</button>
            </div>
          </div>

          <!-- TAB 3: XÓA TIẾT -->
          <div id="dePaneDel" style="display:none;flex-direction:column;gap:10px;">
            <div id="deDelPreview" style="padding:10px 12px;background:#fef2f2;border:1px solid #fca5a5;border-radius:9px;font-size:12.5px;color:#991b1b;line-height:1.5;"></div>
            <div id="deDelMergeModeWrap" style="display:none;padding:9px 11px;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;font-size:12px;color:#92400e;">
              <div style="font-weight:700;margin-bottom:4px;">🔀 Tiết này đang là Lớp ghép nhiều lớp — chọn phạm vi xóa:</div>
              <div style="display:flex;gap:14px;flex-wrap:wrap;">
                <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;font-weight:700;">
                  <input type="radio" name="deDelScope" id="radDeDelSingleCls" value="single" checked style="accent-color:#d97706;" /> Chỉ gỡ riêng lớp đang chọn (giữ nguyên các lớp ghép còn lại)
                </label>
                <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;font-weight:700;">
                  <input type="radio" name="deDelScope" id="radDeDelAllCls" value="all" style="accent-color:#dc2626;" /> Xóa hẳn cả nhóm lớp ghép
                </label>
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-sm btn-primary" id="btnDeApplyDel" style="background:#dc2626;border-color:#dc2626;font-weight:700;padding:7px 18px;">🗑 Xóa tiết tại ô này &amp; Đồng bộ</button>
            </div>
          </div>

          <!-- TAB 4: NHẬT KÝ HỌC BÙ & XUẤT THÔNG BÁO -->
          <div id="dePaneLog" style="display:none;flex-direction:column;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <strong style="color:#1e3a8a;">📋 Danh sách tiết đã thêm học bù / điều chỉnh trong phiên này:</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm btn-soft" id="btnDeCopyLogZalo" style="color:#0369a1;border-color:#7dd3fc;background:#f0f9ff;font-weight:700;">📋 Copy gửi Zalo</button>
                <button type="button" class="btn btn-sm btn-primary" id="btnDeExportLogWord" style="background:#2563eb;border-color:#2563eb;font-weight:700;">📄 Xuất Thông báo Word A4</button>
              </div>
            </div>
            <div id="deLogTableWrap" style="max-height:360px;overflow:auto;border:1px solid #cbd5e1;border-radius:8px;"></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    let activeTab = (initialOpts && initialOpts.tab) || 'add';
    let coTeachers = [];
    let mergedClasses = [];
    let parallelGroups = [];

    const $m = (id) => backdrop.querySelector(`#${id}`);
    const selClass = $m('selDeClass');
    const selDay = $m('selDeDay');
    const selSession = $m('selDeSession');
    const selPeriod = $m('selDePeriod');
    const selSpan = $m('selDeSpan');
    const inpSubject = $m('inpDeSubject');
    const selTeacher = $m('selDeTeacher');
    const selCoTeacher = $m('selDeCoTeacher');
    const selSwapDay = $m('selDeSwapDay');
    const selSwapSession = $m('selDeSwapSession');
    const selSwapPeriod = $m('selDeSwapPeriod');

    const getClassNamesList = () => (st.classesList || [])
      .map((c) => (typeof c === 'string' ? c : (c && c.name) || ''))
      .filter(Boolean);

    const getCtx = () => {
      const fetData = st.fetData;
      const gridSpec = global.FETParser.buildGridSpec(fetData, getGridOptions(st));
      const { cellToDayHour, dayHourToCell } = buildDayHourMaps(fetData, gridSpec);
      const resolver = bridge.getResolver();
      const { byTeacher, classTeachers } = getTeacherMetaIndex(fetData, gridSpec);
      const classSlotMap = getClassSlotMap(fetData, gridSpec, getClassNamesList());
      const baseXml = editorState.externalBaseFetXml || st.rawFetXml || '';
      const fetNA = parseFetNotAvailable(baseXml);
      return { fetData, gridSpec, cellToDayHour, dayHourToCell, resolver, byTeacher, classTeachers, classSlotMap, fetNA };
    };

    const getSessionRowCount = (gridSpec, sessIdx) => {
      const sess = (gridSpec.sessions || [])[sessIdx];
      return Math.max(1, (sess && sess.rows && sess.rows.length) || 5);
    };

    const initDropdowns = () => {
      const ctx = getCtx();
      const classes = getClassNamesList().slice().sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
      const prevCls = (initialOpts && initialOpts.className) || selClass.value || (st.selectedName && classes.includes(st.selectedName) ? st.selectedName : classes[0] || '');
      selClass.innerHTML = classes.map((c) => `<option value="${escHtml(c)}">${escHtml(ctx.resolver.student(c))}</option>`).join('');
      if (prevCls && classes.includes(prevCls)) selClass.value = prevCls;

      const colLabels = getColLabels(ctx.gridSpec);
      const dayOpts = colLabels.map((lbl, idx) => `<option value="${idx}">${escHtml(lbl)}</option>`).join('');
      const prevD = selDay.value || String((initialOpts && initialOpts.colIdx != null) ? initialOpts.colIdx : 0);
      selDay.innerHTML = dayOpts;
      selDay.value = Number(prevD) < colLabels.length ? prevD : '0';
      selSwapDay.innerHTML = dayOpts;
      selSwapDay.value = (selSwapDay.value && Number(selSwapDay.value) < colLabels.length) ? selSwapDay.value : selDay.value;

      const selSessADay = $m('selDeSessADay');
      const selSessBDay = $m('selDeSessBDay');
      const selSessASess = $m('selDeSessASess');
      const selSessBSess = $m('selDeSessBSess');
      if (selSessADay && selSessBDay) {
        const prevAD = selSessADay.value;
        const prevBD = selSessBDay.value;
        selSessADay.innerHTML = dayOpts;
        selSessBDay.innerHTML = dayOpts;
        selSessADay.value = (prevAD !== '' && Number(prevAD) < colLabels.length) ? prevAD : '0';
        selSessBDay.value = (prevBD !== '' && Number(prevBD) < colLabels.length) ? prevBD : (colLabels.length > 1 ? '1' : '0');
      }

      const sessions = (ctx.gridSpec.sessions && ctx.gridSpec.sessions.length)
        ? ctx.gridSpec.sessions
        : [{ key: 'morning', label: 'SÁNG' }, { key: 'afternoon', label: 'CHIỀU' }];
      const sessOptsHtml = sessions.map((s, idx) => {
        const isAft = s.key === 'afternoon' || /chiều/i.test(s.label || '');
        const lbl = s.key === 'all' ? '📅 Cả ngày' : (isAft ? '🌤 Buổi Chiều' : '☀ Buổi Sáng');
        return `<option value="${idx}">${lbl}</option>`;
      }).join('');
      const prevSess = selSession.value;
      const prevSwSess = selSwapSession.value;
      selSession.innerHTML = sessOptsHtml;
      selSwapSession.innerHTML = sessOptsHtml;
      if (selSessASess && selSessBSess) {
        const prevSA = selSessASess.value;
        const prevSB = selSessBSess.value;
        selSessASess.innerHTML = sessOptsHtml;
        selSessBSess.innerHTML = sessOptsHtml;
        if (prevSA !== '' && Number(prevSA) < sessions.length) selSessASess.value = prevSA;
        if (prevSB !== '' && Number(prevSB) < sessions.length) selSessBSess.value = prevSB;
      }
      const ssClsList = $m('deSwapSessClassList');
      if (ssClsList && !ssClsList.dataset.inited) {
        ssClsList.dataset.inited = '1';
        ssClsList.innerHTML = classes.map((c) => `
          <label style="display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;cursor:pointer;font-size:11.5px;font-weight:700;">
            <input type="checkbox" class="de-swsess-cls-chk" value="${escHtml(c)}" style="accent-color:#2563eb;margin:0;" />
            ${escHtml(ctx.resolver.student(c))}
          </label>
        `).join('');
        ssClsList.querySelectorAll('.de-swsess-cls-chk').forEach((chk) => chk.addEventListener('change', refreshPreviewsOnly));
      }
      if (initialOpts && initialOpts.sessIdx != null && !selSession.dataset.inited && Number(initialOpts.sessIdx) < sessions.length) {
        selSession.value = String(initialOpts.sessIdx);
        selSession.dataset.inited = '1';
      } else if (prevSess !== '' && Number(prevSess) < sessions.length) {
        selSession.value = prevSess;
      }
      if (prevSwSess !== '' && Number(prevSwSess) < sessions.length) {
        selSwapSession.value = prevSwSess;
      }

      const populatePeriods = (sEl, pEl, defRow) => {
        const cnt = getSessionRowCount(ctx.gridSpec, Number(sEl.value) || 0);
        const cur = pEl.value;
        pEl.innerHTML = Array.from({ length: cnt }, (_, i) => `<option value="${i}">Tiết ${i + 1}</option>`).join('');
        if (cur !== '' && Number(cur) < cnt) pEl.value = cur;
        else pEl.value = String(Math.min(cnt - 1, Number(defRow) || 0));
      };
      const defRowIdx = (initialOpts && initialOpts.rowIdx != null)
        ? initialOpts.rowIdx
        : ((initialOpts && initialOpts.periodIdx != null) ? initialOpts.periodIdx : 0);
      populatePeriods(selSession, selPeriod, defRowIdx);
      populatePeriods(selSwapSession, selSwapPeriod, 0);
      if ($m('selDeSessASess') && $m('selDeSessAPer')) populatePeriods($m('selDeSessASess'), $m('selDeSessAPer'), 0);
      if ($m('selDeSessBSess') && $m('selDeSessBPer')) populatePeriods($m('selDeSessBSess'), $m('selDeSessBPer'), 4);

      const vOptsSubj = getVirtualFilterOpts();
      const subjects = Array.from(new Set((ctx.fetData.subjects || [])
        .map((x) => x.name)
        .filter((sName) => Boolean(sName) && (!global.FETParser || !global.FETParser.isVirtualActivity || !global.FETParser.isVirtualActivity({ subject: sName, teachers: ['_'], students: ['_'], tags: [], comments: '' }, Object.assign({}, vOptsSubj, { skipMissingPairCheck: true })))))).sort((a, b) => a.localeCompare(b, 'vi'));
      $m('dlDeSubjects').innerHTML = subjects.map((s) => `<option value="${escHtml(s)}"></option>`).join('');

      const teachers = Array.from(ctx.byTeacher.keys()).sort((a, b) => ctx.resolver.teacher(a).localeCompare(ctx.resolver.teacher(b), 'vi'));
      const prevT = selTeacher.value || (!selTeacher.dataset.inited && initialOpts && initialOpts.teacherName ? initialOpts.teacherName : '');
      const tOpts = teachers.map((t) => `<option value="${escHtml(t)}">${escHtml(ctx.resolver.teacher(t))}</option>`).join('');
      selTeacher.innerHTML = `<option value="">-- Chọn giáo viên --</option>${tOpts}`;
      if (prevT && teachers.includes(prevT)) selTeacher.value = prevT;
      selTeacher.dataset.inited = '1';
      selCoTeacher.innerHTML = `<option value="">-- Chọn GV ghép cùng --</option>${tOpts}`;
    };

    const renderCoTeacherChips = (ctx) => {
      const wrap = $m('deCoTeachersChips');
      if (!coTeachers.length) { wrap.innerHTML = ''; return; }
      wrap.innerHTML = coTeachers.map((t, i) => `
        <span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:#dbeafe;color:#1e3a8a;font-weight:700;font-size:11.5px;">
          👥 ${escHtml(ctx.resolver.teacher(t))}
          <button type="button" data-rm-co="${i}" style="border:none;background:none;color:#dc2626;cursor:pointer;font-weight:700;padding:0 2px;">✕</button>
        </span>`).join('');
      wrap.querySelectorAll('[data-rm-co]').forEach((b) => {
        b.addEventListener('click', () => { coTeachers.splice(Number(b.dataset.rmCo), 1); refreshAll(); });
      });
    };

    const renderMergeClasses = (ctx) => {
      const cls = selClass.value;
      const showOther = $m('chkDeOtherGrades').checked;
      const gradePref = (cls.match(/^(10|11|12)/) || [])[1] || '';
      const allCls = getClassNamesList().filter((c) => c !== cls && (showOther || !gradePref || c.startsWith(gradePref)));
      const box = $m('deMergeClassesBox');
      box.innerHTML = allCls.map((c) => {
        const checked = mergedClasses.includes(c);
        return `<label style="display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:6px;border:1px solid ${checked ? '#f59e0b' : '#e2e8f0'};background:${checked ? '#fef3c7' : '#fff'};cursor:pointer;font-size:11.5px;font-weight:${checked ? '800' : '600'};">
          <input type="checkbox" class="de-mcls-chk" value="${escHtml(c)}" ${checked ? 'checked' : ''} style="accent-color:#d97706;margin:0;" />
          ${escHtml(ctx.resolver.student(c))}
        </label>`;
      }).join('') || '<span style="font-size:11.5px;color:#64748b;">Không có lớp khác cùng khối.</span>';
      box.querySelectorAll('.de-mcls-chk').forEach((chk) => {
        chk.addEventListener('change', () => {
          if (chk.checked) { if (!mergedClasses.includes(chk.value)) mergedClasses.push(chk.value); }
          else mergedClasses = mergedClasses.filter((x) => x !== chk.value);
          refreshAll();
        });
      });
    };

    const renderParallelGroups = (ctx) => {
      const wrap = $m('deParallelList');
      if (!parallelGroups.length) {
        wrap.innerHTML = '<div style="font-size:11px;color:#047857;">(Chưa chia nhóm — dùng khi 1 lớp chia đôi/ba học nhiều môn cùng 1 tiết)</div>';
        return;
      }
      const teachers = Array.from(ctx.byTeacher.keys()).sort((a, b) => ctx.resolver.teacher(a).localeCompare(ctx.resolver.teacher(b), 'vi'));
      wrap.innerHTML = parallelGroups.map((g, i) => `
        <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">
          <span style="font-size:11px;font-weight:700;color:#065f46;">Nhóm ${i + 2}:</span>
          <input list="dlDeSubjects" class="de-par-subj" data-idx="${i}" value="${escHtml(g.subject)}" placeholder="Môn nhóm ${i + 2}..." style="flex:1;min-width:105px;padding:4px 6px;border:1px solid #6ee7b7;border-radius:6px;font-size:11.5px;" />
          <select class="de-par-tea" data-idx="${i}" style="flex:1;min-width:130px;padding:4px 6px;border:1px solid #6ee7b7;border-radius:6px;font-size:11.5px;">
            <option value="">-- Chọn GV --</option>
            ${teachers.map((t) => `<option value="${escHtml(t)}" ${t === g.teacher ? 'selected' : ''}>${escHtml(ctx.resolver.teacher(t))}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-sm" data-rm-par="${i}" style="background:#fee2e2;color:#dc2626;border:none;padding:3px 7px;font-weight:700;">✕</button>
        </div>`).join('');
      wrap.querySelectorAll('.de-par-subj').forEach((inp) => {
        inp.addEventListener('input', () => { parallelGroups[Number(inp.dataset.idx)].subject = inp.value; refreshPreviewsOnly(); });
      });
      wrap.querySelectorAll('.de-par-tea').forEach((sel) => {
        sel.addEventListener('change', () => { parallelGroups[Number(sel.dataset.idx)].teacher = sel.value; refreshPreviewsOnly(); });
      });
      wrap.querySelectorAll('[data-rm-par]').forEach((b) => {
        b.addEventListener('click', () => { parallelGroups.splice(Number(b.dataset.rmPar), 1); refreshAll(); });
      });
    };

    const refreshPreviewsOnly = () => {
      const scrollHost = backdrop.querySelector('[style*="overflow:auto"]') || backdrop;
      const prevScrollTop = scrollHost ? scrollHost.scrollTop : 0;
      refreshPreviewsOnlyCore();
      if (scrollHost) {
        scrollHost.scrollTop = prevScrollTop;
        requestAnimationFrame(() => { scrollHost.scrollTop = prevScrollTop; });
      }
    };

    const refreshPreviewsOnlyCore = () => {
      const ctx = getCtx();
      const cls = selClass.value;
      const colIdx = Number(selDay.value) || 0;
      const sessIdx = Number(selSession.value) || 0;
      const rowIdx = Number(selPeriod.value) || 0;
      const span = Math.max(1, Math.min(3, Number(selSpan.value) || 1));
      const sessRows = getSessionRowCount(ctx.gridSpec, sessIdx);
      const colLabels = getColLabels(ctx.gridSpec);
      const dayLbl = colLabels[colIdx] || `Thứ ${colIdx + 2}`;
      const sessObj = (ctx.gridSpec.sessions || [])[sessIdx];
      const sessLbl = (sessObj && sessObj.key === 'all') ? 'Tiết' : (sessIdx === 1 ? 'Chiều' : 'Sáng');
      const ck0 = `${colIdx}|${sessIdx}|${rowIdx}`;
      const curActs = ctx.classSlotMap.get(`${cls}||${ck0}`) || [];
      const proctoringBusy = getProctoringBusyMap(colIdx, sessIdx, st.activeSessionId);

      // Header subtitle + Undo + Log count
      const normLog = buildNormalizedMakeupLog(editorState.changeLog);
      const actSess = Array.isArray(st.savedSessions)
        ? st.savedSessions.find((s) => s && s.id === st.activeSessionId)
        : null;
      const dispName = (actSess && actSess.name) || st.loadedFileName || 'TKB';
      const dispEff = (actSess && actSess.effectiveDate !== undefined)
        ? String(actSess.effectiveDate || '').trim()
        : String((st.settings && st.settings.effectiveDate) || '').trim();
      const effTag = (dispEff && !dispName.includes(dispEff)) ? ` (Áp dụng: ${dispEff})` : '';
      $m('deSubHeader').textContent = `TKB đang mở: ${dispName}${effTag} • Nguồn XML .fet: ${editorState.externalBaseFetName || (st.rawFetXml ? 'Có sẵn từ file .fet đang mở' : 'Tự tạo XML chuẩn từ bộ nhớ khi Up .fet')} • Auto-backup vào _Backup_FET`;
      $m('btnDeUndo').textContent = `↩️ Hoàn tác (${editorState.undoStack.length})`;
      $m('btnDeUndo').disabled = editorState.undoStack.length === 0;
      $m('btnDeTabLog').textContent = `📋 Nhật ký học bù (${normLog.length})`;

      // Current slot info bar
      const curDesc = curActs.length
        ? curActs.map((a) => {
            const mCls = (a.students || []).length > 1 ? ` <span style="background:#fef3c7;color:#92400e;padding:1px 6px;border-radius:8px;font-weight:700;">🔀 Lớp ghép: ${a.students.map((c) => ctx.resolver.student(c)).join('+')}</span>` : '';
            const mDur = (a.duration || 1) > 1 ? ` <span style="background:#ede9fe;color:#6d28d9;padding:1px 6px;border-radius:8px;font-weight:700;">Tiết ghép ${a.duration}t</span>` : '';
            const mTag = (a.activityTags || []).includes('HocBu') ? ` <span style="background:#dcfce7;color:#15803d;padding:1px 6px;border-radius:8px;font-weight:700;">🏷️ HocBu</span>` : '';
            return `<strong>${escHtml(ctx.resolver.subject(a.subject))}</strong> — ${escHtml((a.teachers || []).map((t) => ctx.resolver.teacher(t)).join(', ') || '(Chưa rõ GV)')}${mCls}${mDur}${mTag}`;
          }).join(' / ')
        : '<span style="color:#059669;font-weight:700;">(Ô đang trống — sẵn sàng thêm tiết)</span>';
      $m('deCurrentSlotInfo').innerHTML = `📍 <strong>${escHtml(ctx.resolver.student(cls))}</strong> • <strong>${sessLbl} ${escHtml(dayLbl)} — Tiết ${rowIdx + 1}${span > 1 ? `→${Math.min(sessRows, rowIdx + span)}` : ''}</strong> • Hiện tại: ${curDesc}`;

      // Render mini quick-click TKB grid for selected class
      const qGridBody = $m('deQuickGridBody');
      const qToggleBtn = $m('btnDeToggleQuickGrid');
      if (qToggleBtn && !qToggleBtn.dataset.wired) {
        qToggleBtn.dataset.wired = '1';
        qToggleBtn.addEventListener('click', () => {
          const isHidden = qGridBody && qGridBody.style.display === 'none';
          if (qGridBody) qGridBody.style.display = isHidden ? '' : 'none';
          qToggleBtn.textContent = isHidden ? '▾ Thu gọn' : '▸ Mở rộng';
        });
      }
      if (qGridBody && qGridBody.style.display !== 'none') {
        const qCols = getColLabels(ctx.gridSpec);
        const qSessions = (ctx.gridSpec.sessions && ctx.gridSpec.sessions.length)
          ? ctx.gridSpec.sessions
          : [{ key: 'morning', label: 'SÁNG' }, { key: 'afternoon', label: 'CHIỀU' }];
        let gHtml = '<table style="width:100%;border-collapse:collapse;font-size:11px;table-layout:fixed;"><thead><tr><th style="width:54px;background:#f1f5f9;border:1px solid #cbd5e1;padding:3px 4px;text-align:center;">Buổi/T</th>';
        qCols.forEach((lbl) => {
          gHtml += `<th style="background:#f1f5f9;border:1px solid #cbd5e1;padding:3px 4px;text-align:center;color:#1e3a8a;">${escHtml(lbl)}</th>`;
        });
        gHtml += '</tr></thead><tbody>';
        qSessions.forEach((sObj, sI) => {
          const rCnt = getSessionRowCount(ctx.gridSpec, sI);
          const sShort = (sObj.key === 'afternoon' || /chiều/i.test(sObj.label || '')) ? 'C' : 'S';
          for (let rI = 0; rI < rCnt; rI++) {
            gHtml += `<tr><td style="border:1px solid #cbd5e1;background:#f8fafc;text-align:center;font-weight:700;color:${sShort === 'C' ? '#b45309' : '#0369a1'};padding:2px;">${sShort} T${rI + 1}</td>`;
            for (let cI = 0; cI < qCols.length; cI++) {
              const acts = ctx.classSlotMap.get(`${cls}||${cI}|${sI}|${rI}`) || [];
              const isSelected = (cI === colIdx && sI === sessIdx && rI >= rowIdx && rI < rowIdx + span);
              const isHocBu = acts.some((a) => (a.activityTags || []).includes('HocBu'));
              const bg = isSelected ? '#dbeafe' : (isHocBu ? '#dcfce7' : (acts.length ? '#ffffff' : '#f8fafc'));
              const bd = isSelected ? '2px solid #2563eb' : '1px solid #cbd5e1';
              const cellTxt = acts.length
                ? acts.map((a) => {
                    const tShort = (a.teachers || []).map((tn) => ctx.resolver.teacher(tn)).join(',');
                    return `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25;"><strong>${escHtml(ctx.resolver.subject(a.subject))}</strong>${tShort ? ` <span style="color:#475569;">(${escHtml(tShort)})</span>` : ''}</div>`;
                  }).join('')
                : '<span style="color:#94a3b8;font-size:10px;">+ Trống</span>';
              gHtml += `<td class="de-qgrid-cell" data-c="${cI}" data-s="${sI}" data-r="${rI}" style="border:${bd};background:${bg};padding:2px 4px;cursor:pointer;text-align:center;vertical-align:middle;" title="Bấm chọn ${sShort === 'C' ? 'Chiều' : 'Sáng'} ${escHtml(qCols[cI])} Tiết ${rI + 1}">${cellTxt}</td>`;
            }
            gHtml += '</tr>';
          }
        });
        gHtml += '</tbody></table>';
        qGridBody.innerHTML = gHtml;
        qGridBody.querySelectorAll('.de-qgrid-cell').forEach((td) => {
          td.addEventListener('click', () => {
            const cI = Number(td.dataset.c);
            const sI = Number(td.dataset.s);
            const rI = Number(td.dataset.r);
            selDay.value = String(cI);
            if (Number(selSession.value) !== sI) {
              selSession.value = String(sI);
              const cnt = getSessionRowCount(ctx.gridSpec, sI);
              selPeriod.innerHTML = Array.from({ length: cnt }, (_, i) => `<option value="${i}">Tiết ${i + 1}</option>`).join('');
            }
            selPeriod.value = String(rI);
            refreshPreviewsOnly();
          });
        });
      }

      // ===== TAB 1: Conflicts & Session Load =====
      const allTargetClasses = [cls, ...mergedClasses];
      const ignoreClsSet = new Set(allTargetClasses);
      const replaceExisting = $m('chkDeReplaceExisting') ? $m('chkDeReplaceExisting').checked : true;
      const allSelectedTeachers = Array.from(new Set([
        selTeacher.value,
        ...coTeachers,
        ...parallelGroups.map((g) => g.teacher)
      ].filter(Boolean)));

      const conflicts = [];
      if (rowIdx + span > sessRows) {
        conflicts.push(`⚠️ Đang chọn <strong>${span} tiết liền</strong> từ Tiết ${rowIdx + 1} bị vượt quá ${sessRows} tiết của buổi ${sessLbl}!`);
      }
      // Check class conflicts across 1..span
      for (let k = 0; k < span && rowIdx + k < sessRows; k++) {
        const ckk = `${colIdx}|${sessIdx}|${rowIdx + k}`;
        const dh = ctx.cellToDayHour.get(ckk);
        if (dh && ctx.fetNA.breakSlots.has(`${dh.dayName}|||${dh.hourName}`)) {
          conflicts.push(`⛔ Tiết ${rowIdx + k + 1} (${sessLbl} ${dayLbl}) đang là <strong>Giờ nghỉ (BreakTime)</strong> trong file .fet!`);
        }
        allTargetClasses.forEach((tc) => {
          const exActs = ctx.classSlotMap.get(`${tc}||${ckk}`) || [];
          if (exActs.length) {
            const actionNote = replaceExisting
              ? 'sẽ <strong>thay thế</strong> tiết cũ (tách an toàn nếu là lớp ghép / tiết đôi)'
              : '⚠️ giữ tiết cũ — FET có thể báo lỗi trùng lớp nếu xuất 2 hoạt động cùng giờ';
            conflicts.push(`📚 Lớp <strong>${escHtml(ctx.resolver.student(tc))}</strong> ở <strong>Tiết ${rowIdx + k + 1}</strong> đã có: ${exActs.map((a) => escHtml(ctx.resolver.subject(a.subject))).join(' / ')} (${actionNote}).`);
          }
        });
      }

      // Check teacher clashes + proctoring clashes + FET NotAvailable + build Session Load cards
      const loadCards = [];
      allSelectedTeachers.forEach((tName) => {
        const tDisp = ctx.resolver.teacher(tName);
        const rec = ctx.byTeacher.get(tName);
        const stInfo = analyzeTeacherSessionLoad(rec, colIdx, sessIdx, rowIdx, span, sessRows, ignoreClsSet, ctx.resolver);
        stInfo.clashes.forEach((cl) => {
          conflicts.push(`🚨 <strong>ĐỤNG GIỜ GV</strong>: <strong>${escHtml(tDisp)}</strong> đang dạy <strong>${escHtml(cl.classes.join(', '))}</strong> (${escHtml(cl.subject)}) ở <strong>Tiết ${cl.period}</strong>!`);
        });
        // Check FET NotAvailable
        const naSet = ctx.fetNA.teacherNA.get(tName);
        if (naSet) {
          for (let k = 0; k < span && rowIdx + k < sessRows; k++) {
            const dh = ctx.cellToDayHour.get(`${colIdx}|${sessIdx}|${rowIdx + k}`);
            if (dh && naSet.has(`${dh.dayName}|||${dh.hourName}`)) {
              conflicts.push(`🚫 <strong>GIỜ BẬN TRÊN FET</strong>: GV <strong>${escHtml(tDisp)}</strong> đã đăng ký nghỉ (NotAvailable) ở <strong>Tiết ${rowIdx + k + 1}</strong>!`);
            }
          }
        }
        // Check Exam Proctoring clash!
        const procRole = proctoringBusy.get(tName) || proctoringBusy.get(tDisp);
        if (procRole) {
          conflicts.push(`📝 <strong>TRÙNG LỊCH COI THI</strong>: GV <strong>${escHtml(tDisp)}</strong> đang được phân công <strong>${escHtml(procRole)}</strong> vào ${sessLbl} ${escHtml(dayLbl)}!`);
        }
        // Check Web Leave request (từ cache CloudSync)
        if (global.CloudSync && typeof global.CloudSync.getCachedLeaveEntries === 'function') {
          const wlCached = global.CloudSync.getCachedLeaveEntries();
          const wlEntries = Array.isArray(wlCached && wlCached.entries) ? wlCached.entries : [];
          if (wlEntries.length) {
            const effRaw = String(dispEff || (st.settings && st.settings.effectiveDate) || '').trim();
            let effIso = '';
            let mE = effRaw.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
            if (mE) effIso = `${mE[1]}-${String(Number(mE[2])).padStart(2, '0')}-${String(Number(mE[3])).padStart(2, '0')}`;
            else {
              mE = effRaw.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
              if (mE) effIso = `${mE[3]}-${String(Number(mE[2])).padStart(2, '0')}-${String(Number(mE[1])).padStart(2, '0')}`;
            }
            if (effIso) {
              const ep = effIso.split('-').map(Number);
              const baseD = new Date(ep[0], ep[1] - 1, ep[2], 12, 0, 0);
              const dow = baseD.getDay();
              baseD.setDate(baseD.getDate() + (dow === 0 ? -6 : 1 - dow) + colIdx);
              const slotIso = `${baseD.getFullYear()}-${String(baseD.getMonth() + 1).padStart(2, '0')}-${String(baseD.getDate()).padStart(2, '0')}`;
              const normKey = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
              const k1 = normKey(tName), k2 = normKey(tDisp);
              const hitWl = wlEntries.find((en) => {
                if (!en || en.status === 'rejected' || String(en.date || '').trim() !== slotIso) return false;
                const ek1 = normKey(en.teacherName), ek2 = normKey(en.teacherDisplay);
                if (ek1 !== k1 && ek1 !== k2 && ek2 !== k1 && ek2 !== k2) return false;
                const sc = String(en.scope || 'full');
                if (sc === 'full') return true;
                if (sc === 'morning' && sessIdx === 0) return true;
                if (sc === 'afternoon' && sessIdx === 1) return true;
                if (sc === 'periods') {
                  const arr = sessIdx === 0 ? (en.morningPeriods || []) : (en.afternoonPeriods || []);
                  for (let k = 0; k < span && rowIdx + k < sessRows; k++) {
                    if (arr.map(Number).includes(rowIdx + k + 1)) return true;
                  }
                }
                return false;
              });
              if (hitWl) {
                const isMust = hitWl.priority !== 'prefer';
                const rsn = hitWl.reason ? ` — Lý do: ${escHtml(hitWl.reason)}` : '';
                conflicts.push(`${isMust ? '🔴 <strong>ĐƠN BÁO NGHỈ WEB (Bắt buộc)</strong>' : '🟡 <strong>ĐƠN BÁO NGHỈ WEB (Ưu tiên)</strong>'}: GV <strong>${escHtml(tDisp)}</strong> đã xin nghỉ ngày ${slotIso.split('-').reverse().join('/')} (${sessLbl})${rsn}!`);
              }
            }
          }
        }

        // Session load badge
        const detailTxt = stInfo.sessPeriods.length
          ? stInfo.sessPeriods.map((sp) => `T${sp.period}: ${sp.classes.map((c) => ctx.resolver.student(c)).join(',')}`).join(', ')
          : 'Không có tiết nào';
        let badge = '';
        if (stInfo.sessionCount === 0) {
          badge = `<span style="background:#ffedd5;color:#9a3412;padding:2px 7px;border-radius:8px;font-weight:700;">🟠 Chưa có tiết nào buổi ${sessLbl} ${escHtml(dayLbl)} (nghỉ cả buổi → phát sinh thêm 1 buổi!)</span>`;
        } else {
          const gapTxt = stInfo.addedGaps > 0
            ? `<span style="color:#b45309;font-weight:700;">⚠️ Phát sinh +${stInfo.addedGaps} tiết chờ</span>`
            : `<span style="color:#15803d;font-weight:700;">✓ Liền mạch (0 tiết chờ mới)</span>`;
          badge = `<span style="background:#dcfce7;color:#166534;padding:2px 7px;border-radius:8px;font-weight:700;">🟢 Đã có ${stInfo.sessionCount} tiết buổi này</span> (${escHtml(detailTxt)}) • ${gapTxt}`;
        }
        // Max consecutive free (both class & teacher)
        let bothConsec = 0;
        for (let r = rowIdx; r < sessRows; r++) {
          if (stInfo.occupiedRows.has(r)) break;
          const clsBusy = allTargetClasses.some((tc) => ((ctx.classSlotMap.get(`${tc}||${colIdx}|${sessIdx}|${r}`) || []).length > 0));
          if (clsBusy) break;
          bothConsec++;
        }
        loadCards.push(`<div style="margin-bottom:4px;">👤 <strong>${escHtml(tDisp)}</strong> (${rec ? rec.weeklyPeriods : 0}t/tuần): ${badge} • <strong style="color:#0369a1;">Rảnh liền từ T${rowIdx + 1}: ${bothConsec} tiết</strong></div>`);
      });

      const confEl = $m('deConflictAlert');
      if (conflicts.length) {
        confEl.style.display = 'block';
        confEl.innerHTML = conflicts.join('<br/>');
      } else {
        confEl.style.display = 'none';
      }
      $m('deSessionLoadBox').innerHTML = loadCards.length
        ? `<strong>📊 Trạng thái buổi dạy của GV đang chọn:</strong><div style="margin-top:4px;">${loadCards.join('')}</div>`
        : `<span style="color:#475569;">Chọn một <strong>Giáo viên</strong> ở trên (hoặc bấm vào GV gợi ý bên phải) để xem số tiết buổi đó, tình trạng nghỉ cả buổi, tiết chờ và số tiết rảnh liền sau.</span>`;

      // ===== SMART SUGGESTIONS (Right column) =====
      const ontnInfo = detectClassOntnInfo(ctx.fetData, cls);
      const ontnLine = $m('deOntnInfoLine');
      if (ontnInfo.rawList.length) {
        ontnLine.style.display = 'block';
        ontnLine.innerHTML = `🎓 <strong>ÔnTN của ${escHtml(ctx.resolver.student(cls))}:</strong> ${ontnInfo.rawList.map((s) => escHtml(ctx.resolver.subject(s))).join(', ')}`;
      } else {
        ontnLine.style.display = 'block';
        ontnLine.innerHTML = `ℹ️ Lớp <strong>${escHtml(ctx.resolver.student(cls))}</strong> chưa có môn ÔnTN trên TKB — hiển thị đầy đủ các GV rảnh.`;
      }

      const filterNonOntn = $m('chkDeFilterNonOntn').checked && ontnInfo.coreSet.size > 0;
      const onlyHasSession = $m('chkDeOnlyHasSession').checked;
      const sq = stripAccents($m('inpDeSuggestSearch').value || '');
      const clsTeaSet = ctx.classTeachers.get(cls) || new Set();

      // Class consecutive free slots from rowIdx
      let clsConsecFree = 0;
      for (let r = rowIdx; r < sessRows; r++) {
        if ((ctx.classSlotMap.get(`${cls}||${colIdx}|${sessIdx}|${r}`) || []).length > 0) break;
        clsConsecFree++;
      }

      const candidates = [];
      ctx.byTeacher.forEach((rec, tName) => {
        const tDisp = ctx.resolver.teacher(tName);
        const stInfo = analyzeTeacherSessionLoad(rec, colIdx, sessIdx, rowIdx, 1, sessRows, ignoreClsSet, ctx.resolver);
        if (stInfo.clashes.length > 0) return; // Must be free at target slot!
        // Check FET NotAvailable at rowIdx
        const dh0 = ctx.cellToDayHour.get(ck0);
        const naSet = ctx.fetNA.teacherNA.get(tName);
        if (dh0 && naSet && naSet.has(`${dh0.dayName}|||${dh0.hourName}`)) return;

        const procRole = proctoringBusy.get(tName) || proctoringBusy.get(tDisp) || '';
        if (onlyHasSession && stInfo.sessionCount === 0) return;

        // Pick best non-ÔnTN subject for this teacher
        const tSubjs = Array.from(rec.subjects).filter((s) => !isOntnSubject(s));
        const nonOntnSubjs = tSubjs.filter((s) => {
          const c = normalizeSubjectCore(s);
          return c && !ontnInfo.coreSet.has(c);
        });
        const isConflictOntn = ontnInfo.coreSet.size > 0 && nonOntnSubjs.length === 0;
        if (filterNonOntn && isConflictOntn) return;

        const bestSubj = nonOntnSubjs[0] || tSubjs[0] || Array.from(rec.subjects)[0] || '';
        const hay = stripAccents(`${tDisp} ${tName} ${tSubjs.join(' ')}`);
        if (sq && !hay.includes(sq)) return;

        const bothConsec = Math.min(stInfo.teaConsecFree, Math.max(1, clsConsecFree));
        const teachesThisClass = clsTeaSet.has(tName);
        const nextPeriodFree = rowIdx + 1 < sessRows && !stInfo.occupiedRows.has(rowIdx + 1);

        const rank = (procRole ? 50000 : 0)
          + (stInfo.sessionCount > 0 ? -10000 : 0)
          - (Math.min(bothConsec, 3) * 1800)
          - (nextPeriodFree ? 900 : 0)
          - (!isConflictOntn ? 800 : 0)
          - (stInfo.adjacent ? 500 : 0)
          - (teachesThisClass ? 400 : 0)
          + (stInfo.addedGaps * 350)
          + (rec.weeklyPeriods * 3);

        candidates.push({
          tName, tDisp, bestSubj, rec, stInfo, bothConsec, teachesThisClass, isConflictOntn, procRole, rank
        });
      });

      candidates.sort((a, b) => a.rank - b.rank || a.tDisp.localeCompare(b.tDisp, 'vi'));
      const sugWrap = $m('deSuggestList');
      if (!candidates.length) {
        sugWrap.innerHTML = `<div style="padding:18px;text-align:center;color:#64748b;font-size:12px;">Không tìm thấy GV rảnh phù hợp bộ lọc. Thử bỏ tích <strong>"Chỉ hiện GV đã có giờ buổi này"</strong> hoặc <strong>"Không trùng ÔnTN"</strong>.</div>`;
      } else {
        sugWrap.innerHTML = candidates.slice(0, 40).map((c) => {
          const isSel = c.tName === selTeacher.value;
          const sessTag = c.stInfo.sessionCount > 0
            ? `<span style="background:#dcfce7;color:#15803d;padding:1px 6px;border-radius:8px;font-weight:700;">🟢 Có ${c.stInfo.sessionCount}t buổi này</span>`
            : `<span style="background:#ffedd5;color:#9a3412;padding:1px 6px;border-radius:8px;font-weight:700;">🟠 Nghỉ cả buổi</span>`;
          const consecTag = c.bothConsec >= 2
            ? `<span style="background:#e0f2fe;color:#0369a1;padding:1px 6px;border-radius:8px;font-weight:700;">✨ Rảnh liền ${c.bothConsec}t (T${rowIdx + 1}→T${rowIdx + c.bothConsec})</span>`
            : `<span style="color:#64748b;">Rảnh T${rowIdx + 1} (tiết sau bận)</span>`;
          const clsTag = c.teachesThisClass ? `<span style="background:#fef3c7;color:#92400e;padding:1px 5px;border-radius:8px;font-weight:700;">⭐ Dạy lớp này</span>` : '';
          const procTag = c.procRole ? `<span style="background:#fee2e2;color:#b91c1c;padding:1px 6px;border-radius:8px;font-weight:700;">📝 Đang coi thi: ${escHtml(c.procRole)}</span>` : '';
          const quickBtns = c.bothConsec >= 2
            ? `<span style="display:inline-flex;gap:3px;flex-shrink:0;">
                <button type="button" class="de-pick-quick" data-tea="${escHtml(c.tName)}" data-subj="${escHtml(c.bestSubj)}" data-span="2" style="padding:2px 6px;border-radius:5px;border:1px solid #0284c7;background:#e0f2fe;color:#0369a1;font-size:10.5px;font-weight:700;cursor:pointer;" title="Chọn GV này xếp 2 tiết liền">+2t</button>
                ${c.bothConsec >= 3 ? `<button type="button" class="de-pick-quick" data-tea="${escHtml(c.tName)}" data-subj="${escHtml(c.bestSubj)}" data-span="3" style="padding:2px 6px;border-radius:5px;border:1px solid #059669;background:#dcfce7;color:#047857;font-size:10.5px;font-weight:700;cursor:pointer;" title="Chọn GV này xếp 3 tiết liền">+3t</button>` : ''}
              </span>`
            : '';
          const periodsDesc = c.stInfo.sessPeriods.length
            ? `<div style="font-size:10.5px;color:#64748b;margin-top:2px;">Đang dạy buổi này: ${escHtml(c.stInfo.sessPeriods.map((p) => `T${p.period}(${p.classes.map((x) => ctx.resolver.student(x)).join(',')})`).join(', '))}</div>`
            : '';
          return `<div class="de-sug-card" data-tea="${escHtml(c.tName)}" data-subj="${escHtml(c.bestSubj)}" style="padding:6px 8px;border:1.5px solid ${isSel ? '#2563eb' : '#e2e8f0'};background:${isSel ? '#eff6ff' : '#fff'};border-radius:8px;cursor:pointer;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <div><strong>${escHtml(c.tDisp)}</strong> <span style="color:#475569;font-size:11.5px;">(${escHtml(ctx.resolver.subject(c.bestSubj) || 'Chưa rõ môn')} • ${c.rec.weeklyPeriods}t/tuần)</span></div>
              ${quickBtns}
            </div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px;font-size:10.5px;">${sessTag} ${consecTag} ${clsTag} ${procTag}</div>
            ${periodsDesc}
          </div>`;
        }).join('');

        sugWrap.querySelectorAll('.de-sug-card').forEach((card) => {
          card.addEventListener('click', (e) => {
            if (e.target.closest('.de-pick-quick')) return;
            selTeacher.value = card.dataset.tea;
            if (card.dataset.subj) inpSubject.value = card.dataset.subj;
            refreshPreviewsOnly();
          });
        });
        sugWrap.querySelectorAll('.de-pick-quick').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            selTeacher.value = btn.dataset.tea;
            if (btn.dataset.subj) inpSubject.value = btn.dataset.subj;
            selSpan.value = btn.dataset.span;
            refreshPreviewsOnly();
          });
        });
      }

      // Best slots in week for currently selected teacher + class
      const bestBox = $m('deBestSlotsBox');
      if (selTeacher.value) {
        const rec = ctx.byTeacher.get(selTeacher.value);
        const goodSlots = [];
        const colCount = colLabels.length || 6;
        const sessCount = Math.max(1, (ctx.gridSpec.sessions || []).length);
        for (let d = 0; d < colCount; d++) {
          for (let s = 0; s < sessCount; s++) {
            const sRows = getSessionRowCount(ctx.gridSpec, s);
            const pBusy = getProctoringBusyMap(d, s, st.activeSessionId);
            if (pBusy.has(selTeacher.value) || pBusy.has(ctx.resolver.teacher(selTeacher.value))) continue;
            for (let r = 0; r < sRows; r++) {
              if (!ctx.cellToDayHour.has(`${d}|${s}|${r}`)) continue;
              if ((ctx.classSlotMap.get(`${cls}||${d}|${s}|${r}`) || []).length > 0) continue;
              const stI = analyzeTeacherSessionLoad(rec, d, s, r, 1, sRows, ignoreClsSet, ctx.resolver);
              if (stI.clashes.length > 0) continue;
              const dhTest = ctx.cellToDayHour.get(`${d}|${s}|${r}`);
              const naSetT = ctx.fetNA.teacherNA.get(selTeacher.value);
              if (dhTest && naSetT && naSetT.has(`${dhTest.dayName}|||${dhTest.hourName}`)) continue;
              if (dhTest && ctx.fetNA.breakSlots.has(`${dhTest.dayName}|||${dhTest.hourName}`)) continue;
              let consec = 0;
              for (let k = r; k < sRows; k++) {
                if (!ctx.cellToDayHour.has(`${d}|${s}|${k}`)) break;
                if (stI.occupiedRows.has(k)) break;
                if ((ctx.classSlotMap.get(`${cls}||${d}|${s}|${k}`) || []).length > 0) break;
                consec++;
              }
              const sc = (stI.sessionCount > 0 ? -100 : 0) - consec * 15 - (stI.adjacent ? 10 : 0) + stI.addedGaps * 12;
              goodSlots.push({ d, s, r, consec, hasSess: stI.sessionCount > 0, sc });
            }
          }
        }
        goodSlots.sort((a, b) => a.sc - b.sc);
        const top = goodSlots.slice(0, 6);
        bestBox.innerHTML = top.length
          ? `<div style="font-weight:700;color:#0369a1;margin-bottom:4px;">📌 Ô trống đẹp nhất tuần cho ${escHtml(ctx.resolver.teacher(selTeacher.value))} + ${escHtml(ctx.resolver.student(cls))}:</div>
             <div style="display:flex;gap:5px;flex-wrap:wrap;">${top.map((gs) => {
               const dL = colLabels[gs.d] || `T${gs.d + 2}`;
               return `<button type="button" class="de-jump-slot" data-d="${gs.d}" data-s="${gs.s}" data-r="${gs.r}" style="padding:3px 7px;border-radius:6px;border:1px solid ${gs.hasSess ? '#22c55e' : '#cbd5e1'};background:${gs.hasSess ? '#f0fdf4' : '#f8fafc'};font-size:11px;font-weight:700;cursor:pointer;">${gs.hasSess ? '🟢' : '⚪'} ${gs.s === 1 ? 'C' : 'S'} ${escHtml(dL)} T${gs.r + 1}${gs.consec >= 2 ? ` (liền ${gs.consec}t)` : ''}</button>`;
             }).join('')}</div>`
          : `<span style="color:#b91c1c;">Không còn ô trống nào cả GV và Lớp cùng rảnh trong tuần.</span>`;
        bestBox.querySelectorAll('.de-jump-slot').forEach((b) => {
          b.addEventListener('click', () => {
            selDay.value = b.dataset.d;
            selSession.value = b.dataset.s;
            initDropdowns();
            selPeriod.value = b.dataset.r;
            refreshPreviewsOnly();
          });
        });
      } else {
        bestBox.innerHTML = `<span style="color:#64748b;">Chọn 1 GV để xem gợi ý các ô trống đẹp nhất trong tuần.</span>`;
      }

      // ===== TAB 2: SWAP PREVIEW =====
      const swD = Number(selSwapDay.value) || 0;
      const swS = Number(selSwapSession.value) || 0;
      const swR = Number(selSwapPeriod.value) || 0;
      const swCk = `${swD}|${swS}|${swR}`;
      const swDayLbl = colLabels[swD] || `Thứ ${swD + 2}`;
      const swSessObj = (ctx.gridSpec.sessions || [])[swS];
      const swSessLbl = (swSessObj && swSessObj.key === 'all') ? 'Tiết' : (swS === 1 ? 'Chiều' : 'Sáng');
      const tgtActs = ctx.classSlotMap.get(`${cls}||${swCk}`) || [];
      const swapPrev = $m('deSwapPreview');
      const swapConf = $m('deSwapConflictAlert');
      const swConflicts = [];
      let swapHardErrors = 0;
      let swapOverflowErr = false;
      if (swCk === ck0) {
        swapPrev.innerHTML = '⚠️ Đang chọn trùng ô hiện tại. Hãy chọn Thứ / Buổi / Tiết đích khác.';
        swapConf.style.display = 'none';
      } else if (!curActs.length && !tgtActs.length) {
        swapPrev.innerHTML = '⚠️ Cả ô nguồn và ô đích đều đang trống.';
        swapConf.style.display = 'none';
      } else {
        const fmtActs = (arr) => arr.length
          ? arr.map((a) => `<strong>${escHtml(ctx.resolver.subject(a.subject))}</strong> (${escHtml((a.teachers || []).map((t) => ctx.resolver.teacher(t)).join(', '))}${a.students.length > 1 ? ` • 🔀 ${a.students.join('+')}` : ''}${a.duration > 1 ? ` • ${a.duration}t` : ''})`).join(' / ')
          : '<em>(Ô trống)</em>';
        swapPrev.innerHTML = `⇄ Hoán đổi / Dời cho <strong>${escHtml(ctx.resolver.student(cls))}</strong>:<br/>• Ô nguồn (<strong>${sessLbl} ${escHtml(dayLbl)} T${rowIdx + 1}</strong>): ${fmtActs(curActs)}<br/>• Ô đích (<strong>${swSessLbl} ${escHtml(swDayLbl)} T${swR + 1}</strong>): ${fmtActs(tgtActs)}`;

        const checkMoveActs = (acts, toD, toS, toR, fromActsIds, labelDest) => {
          const sRows = getSessionRowCount(ctx.gridSpec, toS);
          const pBusy = getProctoringBusyMap(toD, toS, st.activeSessionId);
          acts.forEach((a) => {
            const dur = Math.max(1, Number(a.duration) || 1);
            if (toR + dur > sRows) {
              swConflicts.push(`⛔ Tiết "${escHtml(ctx.resolver.subject(a.subject))}" dài ${dur} tiết sẽ tràn khỏi buổi ${labelDest}!`);
              swapOverflowErr = true;
            }
            if ((a.students || []).length > 1) {
              swConflicts.push(`🔀 <strong>Lưu ý lớp ghép</strong>: Tiết "${escHtml(ctx.resolver.subject(a.subject))}" thuộc nhóm <strong>${a.students.map((x) => ctx.resolver.student(x)).join(' + ')}</strong> → tất cả lớp ghép này sẽ cùng di chuyển sang ${labelDest}!`);
            }
            for (let k = 0; k < dur && toR + k < sRows; k++) {
              const tck = `${toD}|${toS}|${toR + k}`;
              (a.students || []).forEach((stCls) => {
                const occ = (ctx.classSlotMap.get(`${stCls}||${tck}`) || []).filter((x) => !fromActsIds.has(x.id) && x.id !== a.id);
                if (occ.length) {
                  swConflicts.push(`🚨 Lớp <strong>${escHtml(ctx.resolver.student(stCls))}</strong> tại ${labelDest} T${toR + k + 1} đã bận: ${occ.map((x) => escHtml(ctx.resolver.subject(x.subject))).join('/')}`);
                  swapHardErrors++;
                }
              });
              (a.teachers || []).forEach((tName) => {
                const tRec = ctx.byTeacher.get(tName);
                const occT = ((tRec && tRec.bySlot.get(tck)) || []).filter((x) => !fromActsIds.has(x.act.id) && x.act.id !== a.id);
                if (occT.length) {
                  swConflicts.push(`🚨 GV <strong>${escHtml(ctx.resolver.teacher(tName))}</strong> tại ${labelDest} T${toR + k + 1} đang dạy: ${occT.map((x) => x.act.students.join(',')).join('; ')}`);
                  swapHardErrors++;
                }
                const pr = pBusy.get(tName) || pBusy.get(ctx.resolver.teacher(tName));
                if (pr) {
                  swConflicts.push(`📝 GV <strong>${escHtml(ctx.resolver.teacher(tName))}</strong> đang coi thi (${escHtml(pr)}) vào ${labelDest}!`);
                  swapHardErrors++;
                }
              });
            }
          });
        };
        const curIds = new Set(curActs.map((x) => x.id));
        const tgtIds = new Set(tgtActs.map((x) => x.id));
        checkMoveActs(curActs, swD, swS, swR, tgtIds, `${swSessLbl} ${swDayLbl}`);
        checkMoveActs(tgtActs, colIdx, sessIdx, rowIdx, curIds, `${sessLbl} ${dayLbl}`);

        if (swConflicts.length) {
          swapConf.style.display = 'block';
          swapConf.innerHTML = swConflicts.join('<br/>');
        } else {
          swapConf.style.display = 'none';
        }
      }
      backdrop.dataset.swapOverflow = swapOverflowErr ? '1' : '0';
      backdrop.dataset.swapHardErrors = String(swapHardErrors);

      // ===== TAB 2B: SWAP SESSION / PERIOD PREVIEW =====
      const swSessPreviewEl = $m('deSwapSessPreview');
      const swSessConfEl = $m('deSwapSessConflict');
      if (swSessPreviewEl && swSessConfEl) {
        const isPerMode = Boolean($m('radDeSwapSessModePeriod')?.checked);
        if ($m('deSessAPerWrap')) $m('deSessAPerWrap').style.display = isPerMode ? 'block' : 'none';
        if ($m('deSessBPerWrap')) $m('deSessBPerWrap').style.display = isPerMode ? 'block' : 'none';
        const colA = Number($m('selDeSessADay')?.value) || 0;
        const sessA = Number($m('selDeSessASess')?.value) || 0;
        const perA = Number($m('selDeSessAPer')?.value) || 0;
        const colB = Number($m('selDeSessBDay')?.value) || 0;
        const sessB = Number($m('selDeSessBSess')?.value) || 0;
        const perB = Number($m('selDeSessBPer')?.value) || 0;
        const isAllScope = !$m('radDeSwapSessSome')?.checked;
        const allClsList = getClassNamesList();
        const targetClsArr = isAllScope
          ? allClsList
          : Array.from(backdrop.querySelectorAll('.de-swsess-cls-chk:checked')).map((el) => el.value);
        const targetClsSet = new Set(targetClsArr);
        const colLbls = getColLabels(ctx.gridSpec);
        const lblA = isPerMode
          ? `Tiết ${perA + 1} ${sessA ? 'Chiều' : 'Sáng'} ${colLbls[colA] || `T${colA + 2}`}`
          : `${sessA ? 'Chiều' : 'Sáng'} ${colLbls[colA] || `T${colA + 2}`}`;
        const lblB = isPerMode
          ? `Tiết ${perB + 1} ${sessB ? 'Chiều' : 'Sáng'} ${colLbls[colB] || `T${colB + 2}`}`
          : `${sessB ? 'Chiều' : 'Sáng'} ${colLbls[colB] || `T${colB + 2}`}`;
        const isSamePos = isPerMode ? (colA === colB && sessA === sessB && perA === perB) : (colA === colB && sessA === sessB);

        if (isSamePos) {
          swSessPreviewEl.innerHTML = '<span style="color:#b45309;font-weight:700;">⚠️ Vị trí A và Vị trí B đang trùng nhau. Hãy chọn 2 vị trí khác nhau.</span>';
          swSessConfEl.style.display = 'none';
          backdrop.dataset.swapSessHard = '0';
        } else if (!targetClsArr.length) {
          swSessPreviewEl.innerHTML = '<span style="color:#b45309;font-weight:700;">⚠️ Hãy tích chọn ít nhất 1 lớp để hoán đổi.</span>';
          swSessConfEl.style.display = 'none';
          backdrop.dataset.swapSessHard = '0';
        } else {
          const rowsA = getSessionRowCount(ctx.gridSpec, sessA);
          const rowsB = getSessionRowCount(ctx.gridSpec, sessB);
          const maxR = Math.max(rowsA, rowsB);
          const actsA = new Map();
          const actsB = new Map();
          const confMsgs = [];

          if (isPerMode) {
            const ckA = `${colA}|${sessA}|${perA}`;
            const ckB = `${colB}|${sessB}|${perB}`;
            targetClsArr.forEach((cName) => {
              (ctx.classSlotMap.get(`${cName}||${ckA}`) || []).forEach((a) => actsA.set(`${a.id}__${perA}`, { act: a, rowIdx: perA }));
              (ctx.classSlotMap.get(`${cName}||${ckB}`) || []).forEach((a) => actsB.set(`${a.id}__${perB}`, { act: a, rowIdx: perB }));
            });
          } else {
            for (let r = 0; r < maxR; r++) {
              const ckA = `${colA}|${sessA}|${r}`;
              const ckB = `${colB}|${sessB}|${r}`;
              targetClsArr.forEach((cName) => {
                (ctx.classSlotMap.get(`${cName}||${ckA}`) || []).forEach((a) => actsA.set(`${a.id}__${r}`, { act: a, rowIdx: r }));
                (ctx.classSlotMap.get(`${cName}||${ckB}`) || []).forEach((a) => actsB.set(`${a.id}__${r}`, { act: a, rowIdx: r }));
              });
            }
          }

          if (!isAllScope) {
            const checkSide = (srcMap, dstCol, dstSess, srcLbl, dstLbl) => {
              srcMap.forEach(({ act, rowIdx: r }) => {
                const dstRow = isPerMode ? (srcLbl === lblA ? perB : perA) : r;
                const ckDst = `${dstCol}|${dstSess}|${dstRow}`;
                const dhDst = ctx.cellToDayHour.get(ckDst);
                if (!dhDst) {
                  confMsgs.push(`• Tiết ${r + 1} (${escHtml(ctx.resolver.subject(act.subject))}): buổi ${dstLbl} không có Tiết ${dstRow + 1}.`);
                  return;
                }
                const outCls = (act.students || []).filter((s) => !targetClsSet.has(s));
                if (outCls.length) {
                  confMsgs.push(`• Tiết ghép (${outCls.map((s) => ctx.resolver.student(s)).join(', ')}) tại ${srcLbl} sẽ tự tách riêng lớp đã chọn.`);
                }
                (act.teachers || []).forEach((tea) => {
                  const busyList = (ctx.teacherSlotMap.get(`${tea}||${ckDst}`) || []).filter((bAct) => (bAct.students || []).some((s) => !targetClsSet.has(s)));
                  if (busyList.length) {
                    const clsBusy = busyList.map((bAct) => (bAct.students || []).map((s) => ctx.resolver.student(s)).join('+')).join(', ');
                    confMsgs.push(`• <strong>${escHtml(ctx.resolver.teacher(tea))}</strong> ở ${dstLbl} đang dạy lớp khác (${escHtml(clsBusy)}).`);
                  }
                });
              });
            };
            checkSide(actsA, colB, sessB, lblA, lblB);
            checkSide(actsB, colA, sessA, lblB, lblA);
          }

          swSessPreviewEl.innerHTML = `
            <div><strong>Phạm vi:</strong> ${isAllScope ? `Toàn trường (${targetClsArr.length} lớp)` : `${targetClsArr.length} lớp (${targetClsArr.map((c) => escHtml(ctx.resolver.student(c))).join(', ')})`}</div>
            <div style="margin-top:4px;">• <strong>${escHtml(lblA)}</strong>: có <strong>${actsA.size}</strong> tiết học &nbsp;⇄&nbsp; <strong>${escHtml(lblB)}</strong>: có <strong>${actsB.size}</strong> tiết học</div>
            <div style="margin-top:3px;font-size:11.5px;color:#475569;">${isAllScope ? '✓ Toàn bộ các lớp, giáo viên và phòng học sẽ hoán đổi đồng bộ 100%, không phát sinh trùng lịch.' : 'Kiểm tra kỹ cảnh báo trùng giáo viên (nếu có) trước khi áp dụng.'}</div>
          `;
          if (confMsgs.length) {
            swSessConfEl.style.display = 'block';
            swSessConfEl.innerHTML = `<strong>⚠️ Phát hiện ${confMsgs.length} lưu ý / đụng giờ khi đổi riêng lớp:</strong><br/>` + confMsgs.slice(0, 12).join('<br/>') + (confMsgs.length > 12 ? `<br/>...và ${confMsgs.length - 12} cảnh báo khác.` : '');
          } else {
            swSessConfEl.style.display = 'none';
          }
          backdrop.dataset.swapSessHard = String(confMsgs.length);
        }
      }

      // ===== TAB 3: DELETE PREVIEW =====
      const hasMergedCur = curActs.some((a) => (a.students || []).length > 1);
      const delMergeWrap = $m('deDelMergeModeWrap');
      if (delMergeWrap) delMergeWrap.style.display = hasMergedCur ? 'block' : 'none';
      $m('deDelPreview').innerHTML = curActs.length
        ? `Sẽ xử lý xóa <strong>${curActs.length}</strong> hoạt động tại <strong>${escHtml(ctx.resolver.student(cls))} — ${sessLbl} ${escHtml(dayLbl)} Tiết ${rowIdx + 1}</strong>:<br/>• ${curActs.map((a) => `${escHtml(ctx.resolver.subject(a.subject))} (${escHtml((a.teachers || []).map((t) => ctx.resolver.teacher(t)).join(', '))}${a.students.length > 1 ? ` — 🔀 Lớp ghép: ${a.students.join('+')}` : ''}${a.duration > 1 ? ` — ⏱ Khối ${a.duration}t (tự bảo toàn tiết không xóa)` : ''})`).join('<br/>• ')}`
        : 'Ô này hiện đang trống, không có tiết để xóa.';

      // ===== TAB 4: LOG TABLE =====
      $m('deLogTableWrap').innerHTML = normLog.length
        ? `<table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead><tr style="background:#f1f5f9;border-bottom:1.5px solid #cbd5e1;"><th style="padding:6px;width:36px;">#</th><th style="padding:6px;text-align:left;width:95px;">Lớp</th><th style="padding:6px;text-align:left;width:165px;">Thời gian</th><th style="padding:6px;text-align:left;">Chi tiết</th><th style="padding:6px;text-align:left;width:140px;">Ghi chú</th></tr></thead>
            <tbody>${normLog.map((it, idx) => `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:6px;text-align:center;">${idx + 1}</td><td style="padding:6px;font-weight:700;color:#1e3a8a;">${escHtml(it.clsLabel)}</td><td style="padding:6px;">${escHtml(it.slotLabel)}</td><td style="padding:6px;">${escHtml(it.detail)}</td><td style="padding:6px;color:#475569;">${escHtml(it.note || '')}</td></tr>`).join('')}</tbody>
          </table>`
        : '<div style="padding:24px;text-align:center;color:#64748b;">Chưa có thay đổi nào trong phiên này.</div>';
    };

    // Helper: Safely remove/split existing activity from specified classes & cellKeys (preserving untouched slots & co-classes!)
    const removeOrSplitActivityAtCells = (fetData, ctx, act, targetClsSet, targetCkSet, xmlOps, nextIdRef, lockTime) => {
      const p = fetData.placements.get(act.id);
      const actCks = p ? getPlacementCellKeys(ctx.gridSpec, p, act.duration) : [];
      const untouchedCks = actCks.filter((cInfo) => !targetCkSet.has(cInfo.ck));
      const origStudents = (act.students || []).slice();
      const hitStudents = origStudents.filter((s) => targetClsSet.has(s));
      const keepStudents = origStudents.filter((s) => !targetClsSet.has(s));
      const origTags = Array.isArray(act.activityTags) ? act.activityTags.slice() : [];
      const origComments = act.comments || '';

      const spawnCloneForUntouched = (clsList) => {
        untouchedCks.forEach((cInfo) => {
          const dh = ctx.cellToDayHour.get(cInfo.ck);
          if (!dh) return;
          const cloneId = String(nextIdRef.val++);
          const cloneAct = {
            id: cloneId,
            activityGroupId: '0',
            subject: act.subject,
            teachers: (act.teachers || []).slice(),
            students: clsList.slice(),
            activityTags: origTags.slice(),
            duration: 1,
            totalDuration: 1,
            active: true,
            comments: origComments
          };
          fetData.activities.push(cloneAct);
          fetData.activitiesMap.set(cloneId, cloneAct);
          fetData.placements.set(cloneId, { dayName: dh.dayName, hourName: dh.hourName, weight: 100, permanentlyLocked: true });
          xmlOps.push({
            type: 'add',
            assignedId: cloneId,
            teachers: cloneAct.teachers.slice(),
            students: cloneAct.students.slice(),
            subject: cloneAct.subject,
            duration: 1,
            dayName: dh.dayName,
            hourName: dh.hourName,
            tags: origTags.slice(),
            comments: origComments,
            lockTime: true
          });
        });
      };

      if (keepStudents.length > 0 && hitStudents.length > 0) {
        // Keep co-classes in original activity; split untouched slots of hitStudents if Duration > 1
        act.students = keepStudents;
        xmlOps.push({ type: 'remove_student', actId: act.id, student: hitStudents });
        if ((act.duration || 1) > 1 && untouchedCks.length > 0) {
          spawnCloneForUntouched(hitStudents);
        }
      } else {
        // Delete entire activity; recreate untouched slots if Duration > 1
        fetData.activities = fetData.activities.filter((x) => x.id !== act.id);
        fetData.activitiesMap.delete(act.id);
        fetData.placements.delete(act.id);
        if (fetData.roomPlacements) fetData.roomPlacements.delete(act.id);
        xmlOps.push({ type: 'delete', actId: act.id });
        if ((act.duration || 1) > 1 && untouchedCks.length > 0) {
          spawnCloneForUntouched(origStudents);
        }
      }
    };

    const refreshAll = () => {
      const ctx = getCtx();
      const vOptsSubj = getVirtualFilterOpts();
      const subjects = Array.from(new Set((ctx.fetData.subjects || [])
        .map((x) => x.name)
        .filter((sName) => Boolean(sName) && (!global.FETParser || !global.FETParser.isVirtualActivity || !global.FETParser.isVirtualActivity({ subject: sName, teachers: ['_'], students: ['_'], tags: [], comments: '' }, Object.assign({}, vOptsSubj, { skipMissingPairCheck: true })))))).sort((a, b) => a.localeCompare(b, 'vi'));
      $m('dlDeSubjects').innerHTML = subjects.map((s) => `<option value="${escHtml(s)}"></option>`).join('');
      renderCoTeacherChips(ctx);
      renderMergeClasses(ctx);
      renderParallelGroups(ctx);
      refreshPreviewsOnly();
    };

    const switchTab = (tab) => {
      activeTab = tab;
      backdrop.querySelectorAll('.de-tab-btn').forEach((b) => {
        const on = b.dataset.tab === tab;
        b.style.background = on ? '#1d4ed8' : '#fff';
        b.style.color = on ? '#fff' : '#0f172a';
        b.style.border = on ? '1px solid #1d4ed8' : '1px solid #cbd5e1';
      });
      $m('dePaneAdd').style.display = tab === 'add' ? 'flex' : 'none';
      $m('dePaneSwap').style.display = tab === 'swap' ? 'flex' : 'none';
      if ($m('dePaneSwapSession')) $m('dePaneSwapSession').style.display = tab === 'swapSession' ? 'flex' : 'none';
      $m('dePaneDel').style.display = tab === 'del' ? 'flex' : 'none';
      $m('dePaneLog').style.display = tab === 'log' ? 'flex' : 'none';
      const hideTopBar = tab === 'log' || tab === 'swapSession';
      $m('deSlotPickerBar').style.display = hideTopBar ? 'none' : 'grid';
      $m('deCurrentSlotInfo').style.display = hideTopBar ? 'none' : 'block';
      $m('deSpanWrap').style.display = tab === 'add' ? 'block' : 'none';
      refreshPreviewsOnly();
    };

    // Event bindings
    backdrop.querySelectorAll('.de-tab-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
    [$m('selDeSessADay'), $m('selDeSessASess'), $m('selDeSessAPer'), $m('selDeSessBDay'), $m('selDeSessBSess'), $m('selDeSessBPer')].forEach((el) => {
      if (el) el.addEventListener('change', () => {
        if (el === $m('selDeSessASess') || el === $m('selDeSessBSess')) initDropdowns();
        refreshPreviewsOnly();
      });
    });
    $m('radDeSwapSessModeSession')?.addEventListener('change', () => {
      if ($m('selDeSessBDay') && $m('selDeSessADay') && $m('selDeSessBDay').value === $m('selDeSessADay').value && $m('selDeSessBDay').options.length > 1) {
        $m('selDeSessBDay').value = $m('selDeSessBDay').options[1].value;
      }
      refreshPreviewsOnly();
    });
    $m('radDeSwapSessModePeriod')?.addEventListener('change', () => {
      if ($m('selDeSessBDay') && $m('selDeSessADay')) $m('selDeSessBDay').value = $m('selDeSessADay').value;
      if ($m('selDeSessBSess') && $m('selDeSessASess')) $m('selDeSessBSess').value = $m('selDeSessASess').value;
      initDropdowns();
      refreshPreviewsOnly();
    });
    [$m('radDeSwapSessAll'), $m('radDeSwapSessSome')].forEach((el) => {
      if (el) el.addEventListener('change', () => {
        const wrap = $m('deSwapSessClassesWrap');
        if (wrap) wrap.style.display = $m('radDeSwapSessSome')?.checked ? 'flex' : 'none';
        refreshPreviewsOnly();
      });
    });
    $m('btnDeSwapSessCheckAll')?.addEventListener('click', () => {
      backdrop.querySelectorAll('.de-swsess-cls-chk').forEach((c) => { c.checked = true; });
      refreshPreviewsOnly();
    });
    $m('btnDeSwapSessUncheckAll')?.addEventListener('click', () => {
      backdrop.querySelectorAll('.de-swsess-cls-chk').forEach((c) => { c.checked = false; });
      refreshPreviewsOnly();
    });
    [selClass, selDay, selSession, selPeriod, selSpan, selTeacher, selSwapDay, selSwapSession, selSwapPeriod].forEach((el) => {
      el.addEventListener('change', () => {
        if (el === selClass) { mergedClasses = []; refreshAll(); return; }
        if (el === selSession || el === selSwapSession) initDropdowns();
        refreshPreviewsOnly();
      });
    });
    inpSubject.addEventListener('input', refreshPreviewsOnly);
    $m('chkDeOtherGrades').addEventListener('change', refreshAll);
    $m('chkDeReplaceExisting')?.addEventListener('change', refreshPreviewsOnly);
    $m('chkDeFilterNonOntn').addEventListener('change', refreshPreviewsOnly);
    $m('chkDeOnlyHasSession').addEventListener('change', refreshPreviewsOnly);
    $m('inpDeSuggestSearch').addEventListener('input', refreshPreviewsOnly);

    $m('btnDeAddCoTeacher').addEventListener('click', () => {
      const t = selCoTeacher.value;
      if (!t || t === selTeacher.value || coTeachers.includes(t)) return;
      coTeachers.push(t);
      selCoTeacher.value = '';
      refreshAll();
    });
    $m('btnDeAddParallel').addEventListener('click', () => {
      parallelGroups.push({ subject: '', teacher: '' });
      refreshAll();
    });

    // Apply ADD
    $m('btnDeApplyAdd').addEventListener('click', async () => {
      const ctx = getCtx();
      const cls = selClass.value;
      const colIdx = Number(selDay.value) || 0;
      const sessIdx = Number(selSession.value) || 0;
      const rowIdx = Number(selPeriod.value) || 0;
      const span = Math.max(1, Math.min(3, Number(selSpan.value) || 1));
      const sessRows = getSessionRowCount(ctx.gridSpec, sessIdx);
      const subj = inpSubject.value.trim();
      const mainTea = selTeacher.value;
      if (!cls || !subj) {
        if (global.showAppAlert) global.showAppAlert('Hãy chọn Lớp và nhập/chọn Môn học trước!', 'Thiếu thông tin', 'warn');
        return;
      }
      if (rowIdx + span > sessRows) {
        if (global.showAppAlert) global.showAppAlert(`Không thể xếp ${span} tiết liền từ Tiết ${rowIdx + 1} (vượt quá ${sessRows} tiết của buổi)!`, 'Vượt số tiết buổi', 'warn');
        return;
      }
      const allCls = [cls, ...mergedClasses];
      const baseTeachers = Array.from(new Set([mainTea, ...coTeachers].filter(Boolean)));
      const parClean = parallelGroups.filter((g) => (g.subject && g.subject.trim()) || g.teacher);
      const combinedSubj = parClean.length
        ? [subj, ...parClean.map((g) => g.subject.trim() || subj)].join(' / ')
        : subj;
      const combinedTeachers = Array.from(new Set([...baseTeachers, ...parClean.map((g) => g.teacher).filter(Boolean)]));
      const useTagHocBu = $m('chkDeTagHocBu').checked;
      const lockTime = $m('chkDeLockFet').checked;
      const asBlock = $m('chkDeBlockDuration').checked && span > 1;
      const replaceExisting = $m('chkDeReplaceExisting') ? $m('chkDeReplaceExisting').checked : true;
      const note = $m('inpDeNote').value.trim();

      // Check day/hour mapping availability before mutating
      const missingSlots = [];
      const targetCkSet = new Set();
      for (let k = 0; k < span; k++) {
        const ck = `${colIdx}|${sessIdx}|${rowIdx + k}`;
        if (!ctx.cellToDayHour.has(ck)) missingSlots.push(`Tiết ${rowIdx + k + 1}`);
        else targetCkSet.add(ck);
      }
      if (missingSlots.length) {
        if (global.showAppAlert) global.showAppAlert(`Khung giờ ${missingSlots.join(', ')} không có trong cấu trúc Ngày/Tiết của TKB hiện tại!`, 'Không khớp khung giờ', 'warn');
        return;
      }

      // Check hard teacher / proctoring / NA clashes and ask confirmation if any
      const hardWarnings = [];
      const ignoreClsSet = new Set(allCls);
      const proctoringBusy = getProctoringBusyMap(colIdx, sessIdx, st.activeSessionId);
      combinedTeachers.forEach((tName) => {
        const tDisp = ctx.resolver.teacher(tName);
        const stInfo = analyzeTeacherSessionLoad(ctx.byTeacher.get(tName), colIdx, sessIdx, rowIdx, span, sessRows, ignoreClsSet, ctx.resolver);
        stInfo.clashes.forEach((cl) => hardWarnings.push(`• Đụng giờ: ${tDisp} đang dạy ${cl.classes.join(', ')} ở Tiết ${cl.period}`));
        const pr = proctoringBusy.get(tName) || proctoringBusy.get(tDisp);
        if (pr) hardWarnings.push(`• Trùng lịch coi thi: ${tDisp} (${pr})`);
        const naSet = ctx.fetNA.teacherNA.get(tName);
        if (naSet) {
          for (let k = 0; k < span; k++) {
            const dh = ctx.cellToDayHour.get(`${colIdx}|${sessIdx}|${rowIdx + k}`);
            if (dh && naSet.has(`${dh.dayName}|||${dh.hourName}`)) {
              hardWarnings.push(`• Giờ bận trên FET: ${tDisp} ở Tiết ${rowIdx + k + 1}`);
            }
          }
        }
      });
      if (hardWarnings.length && global.showAppConfirm) {
        const okClash = await global.showAppConfirm({
          title: 'Phát hiện cảnh báo trùng giờ / coi thi!',
          message: `Có ${hardWarnings.length} cảnh báo:\n${hardWarnings.slice(0, 6).join('\n')}\n\nBạn vẫn muốn tiếp tục thêm tiết này?`,
          okText: 'Vẫn thêm tiết',
          tone: 'warn'
        });
        if (!okClash) return;
      }

      pushUndo(st);
      const fetData = st.fetData;
      const xmlOps = [];
      const nextIdRef = { val: getNextMemoryActivityId(fetData) };

      // Replace existing activities on target slots/classes safely (splitting Duration>1 & merged classes)
      if (replaceExisting) {
        const touchedActs = new Map();
        const targetClsSet = new Set(allCls);
        allCls.forEach((tc) => {
          targetCkSet.forEach((ck) => {
            (ctx.classSlotMap.get(`${tc}||${ck}`) || []).forEach((a) => {
              if (!touchedActs.has(a.id)) touchedActs.set(a.id, a);
            });
          });
        });
        touchedActs.forEach((act) => {
          removeOrSplitActivityAtCells(fetData, ctx, act, targetClsSet, targetCkSet, xmlOps, nextIdRef, lockTime);
        });
      }

      // Ensure metadata lists in fetData
      if (!fetData.subjects.some((s) => s.name === combinedSubj)) fetData.subjects.push({ name: combinedSubj, longName: combinedSubj });
      combinedTeachers.forEach((t) => {
        if (!fetData.teachers.some((x) => x.name === t)) fetData.teachers.push({ name: t, longName: t });
      });

      const addOneAct = (rIdx, dur) => {
        const dh = ctx.cellToDayHour.get(`${colIdx}|${sessIdx}|${rIdx}`);
        if (!dh) return false;
        const idStr = String(nextIdRef.val++);
        const tags = useTagHocBu ? ['HocBu'] : [];
        const newAct = {
          id: idStr,
          activityGroupId: '0',
          subject: combinedSubj,
          teachers: combinedTeachers.slice(),
          students: allCls.slice(),
          activityTags: tags,
          duration: dur,
          totalDuration: dur,
          active: true,
          comments: note
        };
        fetData.activities.push(newAct);
        fetData.activitiesMap.set(idStr, newAct);
        fetData.placements.set(idStr, { dayName: dh.dayName, hourName: dh.hourName, weight: 100, permanentlyLocked: lockTime });
        xmlOps.push({
          type: 'add',
          assignedId: idStr,
          teachers: combinedTeachers.slice(),
          students: allCls.slice(),
          subject: combinedSubj,
          duration: dur,
          dayName: dh.dayName,
          hourName: dh.hourName,
          tags,
          comments: note,
          lockTime
        });
        return true;
      };

      let addedOkCount = 0;
      if (asBlock) {
        if (addOneAct(rowIdx, span)) addedOkCount = span;
      } else {
        for (let k = 0; k < span; k++) {
          if (addOneAct(rowIdx + k, 1)) addedOkCount++;
        }
      }
      if (!addedOkCount) return;

      let newXml = st.rawFetXml || '';
      if (newXml) {
        try { newXml = patchFetXml(newXml, xmlOps, { lockTime }).xmlText; } catch (_) {}
      }
      if (editorState.externalBaseFetXml) {
        try { editorState.externalBaseFetXml = patchFetXml(editorState.externalBaseFetXml, xmlOps, { lockTime }).xmlText; } catch (_) {}
      }
      const colLabels = getColLabels(ctx.gridSpec);
      const dayLbl = colLabels[colIdx] || `Thứ ${colIdx + 2}`;
      const sessLbl = sessIdx === 1 ? 'Chiều' : 'Sáng';
      const clsDisp = allCls.map((c) => ctx.resolver.student(c)).join(' + ');
      const subjSig = `${combinedSubj} (${combinedTeachers.map((t) => ctx.resolver.teacher(t)).join(', ') || 'Chưa rõ GV'})`;
      const logEntries = [];
      for (let k = 0; k < span; k++) {
        const r = rowIdx + k;
        logEntries.push({
          time: new Date().toLocaleTimeString('vi-VN'),
          kind: 'add',
          clsLabel: clsDisp,
          colIdx,
          sessIdx,
          rowStart: r,
          rowEnd: r,
          dayLbl,
          sessLbl,
          subjectSig: subjSig,
          dedupKey: `${clsDisp}|${colIdx}|${sessIdx}|${r}`,
          slotLabel: `${sessLbl} ${dayLbl} • Tiết ${r + 1}`,
          detail: `➕ Thêm 1t: ${subjSig}`,
          note
        });
      }
      applyFetChangeToApp(st, bridge, newXml, fetData, logEntries, xmlOps);
      if (global.showAppToast) global.showAppToast(`✓ Đã thêm ${span} tiết "${combinedSubj}" cho ${clsDisp} & đồng bộ toàn bộ 9 tab!`);
      refreshAll();
    });

    // Apply SWAP / MOVE
    $m('btnDeApplySwap').addEventListener('click', async () => {
      const ctx = getCtx();
      const cls = selClass.value;
      const colIdx = Number(selDay.value) || 0;
      const sessIdx = Number(selSession.value) || 0;
      const rowIdx = Number(selPeriod.value) || 0;
      const swD = Number(selSwapDay.value) || 0;
      const swS = Number(selSwapSession.value) || 0;
      const swR = Number(selSwapPeriod.value) || 0;
      const ck0 = `${colIdx}|${sessIdx}|${rowIdx}`;
      const swCk = `${swD}|${swS}|${swR}`;
      if (ck0 === swCk) return;

      const curActs = ctx.classSlotMap.get(`${cls}||${ck0}`) || [];
      const tgtActs = ctx.classSlotMap.get(`${cls}||${swCk}`) || [];
      if (!curActs.length && !tgtActs.length) return;
      if (backdrop.dataset.swapOverflow === '1') {
        if (global.showAppAlert) global.showAppAlert('Không thể hoán đổi vì tiết dài (2–3 tiết liền) sẽ bị tràn khỏi số tiết của buổi đích!', 'Tràn tiết buổi', 'warn');
        return;
      }
      const dhFrom = ctx.cellToDayHour.get(ck0);
      const dhTo = ctx.cellToDayHour.get(swCk);
      if (!dhFrom || !dhTo) {
        if (global.showAppAlert) global.showAppAlert('Không tìm thấy khung giờ tương ứng trong lưới TKB.', 'Lỗi khung giờ', 'warn');
        return;
      }
      const hardCnt = Number(backdrop.dataset.swapHardErrors || 0);
      if (hardCnt > 0 && global.showAppConfirm) {
        const okSw = await global.showAppConfirm({
          title: 'Xác nhận hoán đổi có đụng giờ?',
          message: `Phát hiện ${hardCnt} cảnh báo đụng giờ / trùng lịch coi thi ở 2 đầu hoán đổi.\nBạn vẫn muốn thực hiện hoán đổi này?`,
          okText: 'Vẫn hoán đổi',
          tone: 'warn'
        });
        if (!okSw) return;
      }

      pushUndo(st);
      const fetData = st.fetData;
      const lockTime = $m('chkDeLockFet').checked;
      const xmlOps = [];
      curActs.forEach((a) => {
        const p = fetData.placements.get(a.id);
        if (p) { p.dayName = dhTo.dayName; p.hourName = dhTo.hourName; }
        xmlOps.push({ type: 'move', actId: a.id, dayName: dhTo.dayName, hourName: dhTo.hourName, lockTime });
      });
      tgtActs.forEach((a) => {
        const p = fetData.placements.get(a.id);
        if (p) { p.dayName = dhFrom.dayName; p.hourName = dhFrom.hourName; }
        xmlOps.push({ type: 'move', actId: a.id, dayName: dhFrom.dayName, hourName: dhFrom.hourName, lockTime });
      });
      let newXml = st.rawFetXml || '';
      if (newXml) {
        try { newXml = patchFetXml(newXml, xmlOps, { lockTime }).xmlText; } catch (_) {}
      }
      if (editorState.externalBaseFetXml) {
        try { editorState.externalBaseFetXml = patchFetXml(editorState.externalBaseFetXml, xmlOps, { lockTime }).xmlText; } catch (_) {}
      }
      const colLabels = getColLabels(ctx.gridSpec);
      const d1 = colLabels[colIdx] || `T${colIdx + 2}`;
      const d2 = colLabels[swD] || `T${swD + 2}`;
      applyFetChangeToApp(st, bridge, newXml, fetData, {
        time: new Date().toLocaleTimeString('vi-VN'),
        kind: 'swap',
        clsLabel: ctx.resolver.student(cls),
        slotLabel: `${sessIdx ? 'Chiều' : 'Sáng'} ${d1} T${rowIdx + 1} ⇄ ${swS ? 'Chiều' : 'Sáng'} ${d2} T${swR + 1}`,
        detail: `⇄ Hoán đổi: ${curActs.map((a) => a.subject).join('/') || '(Trống)'} ↔ ${tgtActs.map((a) => a.subject).join('/') || '(Trống)'}`,
        note: 'Hoán đổi trực tiếp'
      }, xmlOps);
      if (global.showAppToast) global.showAppToast('✓ Đã hoán đổi tiết & đồng bộ toàn bộ 9 tab!');
      refreshAll();
    });

    // Apply SWAP SESSION / PERIOD (Buổi A <-> Buổi B or Tiết X <-> Tiết Y)
    $m('btnDeApplySwapSession')?.addEventListener('click', async () => {
      const ctx = getCtx();
      const isPerMode = Boolean($m('radDeSwapSessModePeriod')?.checked);
      const colA = Number($m('selDeSessADay')?.value) || 0;
      const sessA = Number($m('selDeSessASess')?.value) || 0;
      const perA = Number($m('selDeSessAPer')?.value) || 0;
      const colB = Number($m('selDeSessBDay')?.value) || 0;
      const sessB = Number($m('selDeSessBSess')?.value) || 0;
      const perB = Number($m('selDeSessBPer')?.value) || 0;
      const isSamePos = isPerMode ? (colA === colB && sessA === sessB && perA === perB) : (colA === colB && sessA === sessB);
      if (isSamePos) {
        if (global.showAppAlert) global.showAppAlert('Vị trí A và Vị trí B đang trùng nhau. Hãy chọn 2 vị trí khác nhau.', 'Chưa chọn đúng vị trí', 'warn');
        return;
      }
      const isAllScope = !$m('radDeSwapSessSome')?.checked;
      const targetClsArr = isAllScope
        ? getClassNamesList()
        : Array.from(backdrop.querySelectorAll('.de-swsess-cls-chk:checked')).map((el) => el.value);
      if (!targetClsArr.length) {
        if (global.showAppAlert) global.showAppAlert('Hãy chọn ít nhất 1 lớp để hoán đổi.', 'Thiếu lớp', 'warn');
        return;
      }
      const targetClsSet = new Set(targetClsArr);
      const hardCnt = Number(backdrop.dataset.swapSessHard || 0);
      if (hardCnt > 0 && global.showAppConfirm) {
        const ok = await global.showAppConfirm({
          title: 'Xác nhận hoán đổi có cảnh báo trùng lịch?',
          message: `Phát hiện ${hardCnt} lưu ý / trùng giờ giáo viên khi đổi riêng lớp.\nBạn vẫn muốn thực hiện hoán đổi này?`,
          okText: 'Vẫn hoán đổi',
          tone: 'warn'
        });
        if (!ok) return;
      }

      const fetData = st.fetData;
      const lockTime = $m('chkDeLockFet').checked;
      const maxR = Math.max(getSessionRowCount(ctx.gridSpec, sessA), getSessionRowCount(ctx.gridSpec, sessB));
      const moveTasks = [];
      const seenActs = new Set();

      const collectTaskAtRow = (srcCol, srcSess, srcR, dstCol, dstSess, dstR) => {
        const ckSrc = `${srcCol}|${srcSess}|${srcR}`;
        const ckDst = `${dstCol}|${dstSess}|${dstR}`;
        const dhDst = ctx.cellToDayHour.get(ckDst);
        if (!dhDst) return;
        targetClsArr.forEach((cName) => {
          (ctx.classSlotMap.get(`${cName}||${ckSrc}`) || []).forEach((act) => {
            const key = `${act.id}__${srcR}`;
            if (seenActs.has(key)) return;
            seenActs.add(key);
            moveTasks.push({ act, rowIdx: srcR, srcCk: ckSrc, dhDst });
          });
        });
      };

      if (isPerMode) {
        collectTaskAtRow(colA, sessA, perA, colB, sessB, perB);
        collectTaskAtRow(colB, sessB, perB, colA, sessA, perA);
      } else {
        for (let r = 0; r < maxR; r++) collectTaskAtRow(colA, sessA, r, colB, sessB, r);
        for (let r = 0; r < maxR; r++) collectTaskAtRow(colB, sessB, r, colA, sessA, r);
      }

      if (!moveTasks.length) {
        if (global.showAppAlert) global.showAppAlert('Cả 2 vị trí đã chọn đều chưa có tiết học nào để hoán đổi.', 'Không có dữ liệu', 'info');
        return;
      }

      pushUndo(st);
      const xmlOps = [];
      const nextIdRef = { val: getNextMemoryActivityId(fetData) };

      moveTasks.forEach(({ act, srcCk, dhDst }) => {
        const p = fetData.placements.get(act.id);
        if (!p) return;
        const outStudents = isAllScope ? [] : (act.students || []).filter((s) => !targetClsSet.has(s));
        const inStudents = isAllScope ? (act.students || []).slice() : (act.students || []).filter((s) => targetClsSet.has(s));
        const needSplitDuration = isPerMode && (Number(act.duration) || 1) > 1;
        if ((outStudents.length > 0 && inStudents.length > 0) || needSplitDuration) {
          removeOrSplitActivityAtCells(fetData, ctx, act, targetClsSet, new Set([srcCk]), xmlOps, nextIdRef, lockTime);
          const newId = String(nextIdRef.val++);
          const newAct = {
            id: newId,
            activityGroupId: '0',
            subject: act.subject,
            teachers: (act.teachers || []).slice(),
            students: inStudents.slice(),
            activityTags: Array.isArray(act.activityTags) ? act.activityTags.slice() : [],
            duration: 1,
            totalDuration: 1,
            comments: act.comments || ''
          };
          fetData.activities.push(newAct);
          fetData.placements.set(newId, { activityId: newId, dayName: dhDst.dayName, hourName: dhDst.hourName, roomName: p.roomName || '' });
          xmlOps.push({
            type: 'add',
            actId: newId,
            subject: newAct.subject,
            teachers: newAct.teachers,
            students: newAct.students,
            tags: newAct.activityTags,
            duration: 1,
            dayName: dhDst.dayName,
            hourName: dhDst.hourName,
            roomName: p.roomName || '',
            lockTime
          });
        } else {
          p.dayName = dhDst.dayName;
          p.hourName = dhDst.hourName;
          xmlOps.push({ type: 'move', actId: act.id, dayName: dhDst.dayName, hourName: dhDst.hourName, lockTime });
        }
      });

      let newXml = st.rawFetXml || '';
      if (newXml) {
        try { newXml = patchFetXml(newXml, xmlOps, { lockTime }).xmlText; } catch (_) {}
      }
      if (editorState.externalBaseFetXml) {
        try { editorState.externalBaseFetXml = patchFetXml(editorState.externalBaseFetXml, xmlOps, { lockTime }).xmlText; } catch (_) {}
      }
      const colLabels = getColLabels(ctx.gridSpec);
      const lblA = isPerMode
        ? `Tiết ${perA + 1} ${sessA ? 'Chiều' : 'Sáng'} ${colLabels[colA] || `T${colA + 2}`}`
        : `${sessA ? 'Chiều' : 'Sáng'} ${colLabels[colA] || `T${colA + 2}`}`;
      const lblB = isPerMode
        ? `Tiết ${perB + 1} ${sessB ? 'Chiều' : 'Sáng'} ${colLabels[colB] || `T${colB + 2}`}`
        : `${sessB ? 'Chiều' : 'Sáng'} ${colLabels[colB] || `T${colB + 2}`}`;
      applyFetChangeToApp(st, bridge, newXml, fetData, {
        time: new Date().toLocaleTimeString('vi-VN'),
        kind: 'swap',
        clsLabel: isAllScope ? 'Toàn trường' : `${targetClsArr.length} lớp`,
        slotLabel: `${lblA} ⇄ ${lblB}`,
        detail: `${isPerMode ? '🔁 Đổi 2 tiết đồng loạt' : '🗓️ Hoán đổi cả buổi'} (${moveTasks.length} tiết)`,
        note: isAllScope ? (isPerMode ? 'Đổi tiết đồng loạt toàn trường' : 'Đổi buổi toàn trường') : targetClsArr.map((c) => ctx.resolver.student(c)).join(', ')
      }, xmlOps);
      if (global.showAppToast) global.showAppToast(`✓ Đã hoán đổi ${lblA} ⇄ ${lblB} & đồng bộ 9 tab!`);
      refreshAll();
    });

    // Apply DELETE
    $m('btnDeApplyDel').addEventListener('click', async () => {
      const ctx = getCtx();
      const cls = selClass.value;
      const colIdx = Number(selDay.value) || 0;
      const sessIdx = Number(selSession.value) || 0;
      const rowIdx = Number(selPeriod.value) || 0;
      const ck0 = `${colIdx}|${sessIdx}|${rowIdx}`;
      const curActs = ctx.classSlotMap.get(`${cls}||${ck0}`) || [];
      if (!curActs.length) return;

      const delAllMerged = $m('radDeDelAllCls') && $m('radDeDelAllCls').checked;
      const hasMerged = curActs.some((a) => (a.students || []).length > 1);
      if (global.showAppConfirm) {
        const msg = hasMerged
          ? (delAllMerged
              ? `Xóa hẳn cả nhóm lớp ghép (${curActs.map((a) => a.students.join('+')).join(', ')}) tại Tiết ${rowIdx + 1}?`
              : `Chỉ gỡ riêng lớp ${ctx.resolver.student(cls)} khỏi tiết ghép này (các lớp ghép còn lại vẫn giữ nguyên)?`)
          : `Xóa tiết "${curActs.map((a) => a.subject).join(' / ')}" của lớp ${ctx.resolver.student(cls)} tại Tiết ${rowIdx + 1}?`;
        const okDel = await global.showAppConfirm({
          title: 'Xác nhận xóa tiết học?',
          message: msg,
          okText: '🗑 Xác nhận xóa',
          tone: 'danger'
        });
        if (!okDel) return;
      }

      pushUndo(st);
      const fetData = st.fetData;
      const xmlOps = [];
      const nextIdRef = { val: getNextMemoryActivityId(fetData) };
      const targetCkSet = new Set([ck0]);
      const lockTime = $m('chkDeLockFet').checked;
      curActs.forEach((act) => {
        const targetClsSet = delAllMerged ? new Set(act.students || [cls]) : new Set([cls]);
        removeOrSplitActivityAtCells(fetData, ctx, act, targetClsSet, targetCkSet, xmlOps, nextIdRef, lockTime);
      });

      let newXml = st.rawFetXml || '';
      if (newXml) {
        try { newXml = patchFetXml(newXml, xmlOps, {}).xmlText; } catch (_) {}
      }
      if (editorState.externalBaseFetXml) {
        try { editorState.externalBaseFetXml = patchFetXml(editorState.externalBaseFetXml, xmlOps, {}).xmlText; } catch (_) {}
      }
      const colLabels = getColLabels(ctx.gridSpec);
      const d1 = colLabels[colIdx] || `T${colIdx + 2}`;
      applyFetChangeToApp(st, bridge, newXml, fetData, {
        time: new Date().toLocaleTimeString('vi-VN'),
        kind: 'del',
        clsLabel: ctx.resolver.student(cls),
        slotLabel: `${sessIdx ? 'Chiều' : 'Sáng'} ${d1} T${rowIdx + 1}`,
        detail: `🗑 Xóa: ${curActs.map((a) => a.subject).join(' / ')}${hasMerged && !delAllMerged ? ' (gỡ riêng lớp này)' : ''}`,
        note: ''
      }, xmlOps);
      if (global.showAppToast) global.showAppToast('✓ Đã xóa tiết & đồng bộ toàn bộ 9 tab!');
      refreshAll();
    });

    // Undo
    $m('btnDeUndo').addEventListener('click', () => {
      if (!editorState.undoStack.length || !global.SessionStore) return;
      const snap = editorState.undoStack.pop();
      st.rawFetXml = snap.rawFetXml;
      st.fetData = global.SessionStore.deserializeFetData(snap.serializedFet);
      editorState.changeLog = editorState.changeLog.slice(0, snap.logLen);
      editorState.pendingXmlOps = editorState.pendingXmlOps.slice(0, snap.opsLen || 0);
      if (editorState.externalBaseFetOrigXml) {
        try {
          editorState.externalBaseFetXml = editorState.pendingXmlOps.length
            ? patchFetXml(editorState.externalBaseFetOrigXml, editorState.pendingXmlOps, { lockTime: $m('chkDeLockFet').checked }).xmlText
            : editorState.externalBaseFetOrigXml;
        } catch (_) {}
      }
      if (bridge && typeof bridge.afterDirectEdit === 'function') bridge.afterDirectEdit();
      if (global.showAppToast) global.showAppToast('↩️ Đã hoàn tác bước chỉnh sửa gần nhất!');
      refreshAll();
    });

    // Remove all HocBu
    $m('btnDeRemoveHocBu').addEventListener('click', async () => {
      const fetData = st.fetData;
      const hocBuActs = (fetData.activities || []).filter((a) => Array.isArray(a.activityTags) && a.activityTags.includes('HocBu'));
      if (!hocBuActs.length) {
        if (global.showAppAlert) global.showAppAlert('Hiện không có tiết nào gắn thẻ HocBu trên TKB đang mở.', 'Thông báo', 'info');
        return;
      }
      const ok = global.showAppConfirm
        ? await global.showAppConfirm({ title: 'Gỡ toàn bộ tiết Học bù (HocBu)?', message: `Sẽ gỡ ${hocBuActs.length} tiết đang gắn thẻ HocBu để quay lại TKB chính khóa sạch.`, okText: `🧹 Gỡ ${hocBuActs.length} tiết`, tone: 'warn' })
        : true;
      if (!ok) return;
      if (st.rawFetXml) {
        await backupRawFetXmlToDisk(st.rawFetXml, st.loadedFileName || 'TKB_truoc_go_HocBu.fet', '');
      }
      pushUndo(st);
      const delSet = new Set(hocBuActs.map((a) => a.id));
      fetData.activities = fetData.activities.filter((a) => !delSet.has(a.id));
      delSet.forEach((aid) => {
        fetData.activitiesMap.delete(aid);
        fetData.placements.delete(aid);
        if (fetData.roomPlacements) fetData.roomPlacements.delete(aid);
      });
      const rmOps = [{ type: 'remove_hocbu', tag: 'HocBu' }];
      let newXml = st.rawFetXml || '';
      if (newXml) {
        try { newXml = patchFetXml(newXml, rmOps, {}).xmlText; } catch (_) {}
      }
      if (editorState.externalBaseFetXml) {
        try { editorState.externalBaseFetXml = patchFetXml(editorState.externalBaseFetXml, rmOps, {}).xmlText; } catch (_) {}
      }
      applyFetChangeToApp(st, bridge, newXml, fetData, null, rmOps);
      if (global.showAppToast) global.showAppToast(`✓ Đã gỡ sạch ${hocBuActs.length} tiết HocBu & đồng bộ 9 tab!`);
      refreshAll();
    });

    // Pick external base .fet file (replays any pending edits automatically!)
    $m('btnDePickBaseFet').addEventListener('click', () => $m('inpDePickBaseFet').click());
    $m('inpDePickBaseFet').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        const txt = await f.text();
        const doc = new DOMParser().parseFromString(txt, 'application/xml');
        if (doc.getElementsByTagName('parsererror').length) throw new Error('File .fet không hợp lệ!');
        editorState.externalBaseFetOrigXml = txt;
        editorState.externalBaseFetName = f.name;
        if (editorState.pendingXmlOps.length) {
          editorState.externalBaseFetXml = patchFetXml(txt, editorState.pendingXmlOps, { lockTime: $m('chkDeLockFet').checked }).xmlText;
          if (global.showAppToast) global.showAppToast(`✓ Đã gắn ${f.name} & tự áp dụng lại ${editorState.pendingXmlOps.length} thao tác vừa chỉnh!`);
        } else {
          editorState.externalBaseFetXml = txt;
          if (global.showAppToast) global.showAppToast(`✓ Đã gắn file .fet gốc: ${f.name}`);
        }
        refreshPreviewsOnly();
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert('Không đọc được file .fet: ' + err.message, 'Lỗi file .fet', 'warn');
      }
    });

    // UP / SAVE .FET WITH AUTO-BACKUP
    $m('btnDeUpFet').addEventListener('click', async () => {
      const lockTime = $m('chkDeLockFet').checked;
      let finalXml = editorState.externalBaseFetXml || st.rawFetXml || '';
      if (!finalXml) {
        finalXml = buildFetXmlFromMemory(st.fetData, { lockTime });
      } else {
        try {
          finalXml = patchFetXml(finalXml, [{ type: 'sync_hocbu_lock', tag: 'HocBu', lockTime }], { lockTime }).xmlText;
        } catch (_) {}
      }
      const baseClean = (editorState.externalBaseFetName || st.loadedFileName || 'TKB').replace(/\.(fet|xlsx|csv)$/i, '');
      const suggestedName = `${baseClean}_cap_nhat.fet`;
      const res = await saveFetFileWithAutoBackup(finalXml, suggestedName);
      if (res && res.ok) {
        const bakLines = [];
        if (res.origBackupPath) bakLines.push(`• Bản .fet gốc ban đầu: ${res.origBackupPath}`);
        if (res.backupPath) bakLines.push(`• Bản trước khi ghi đè: ${res.backupPath}`);
        const bakMsg = bakLines.length ? `\n\n🛡️ Đã tự động sao lưu vào _Backup_FET:\n${bakLines.join('\n')}` : '';
        if (global.showAppAlert) {
          global.showAppAlert(`✓ Đã lưu file .fet thành công: ${res.filename || suggestedName}${bakMsg}`, '⚡ Up file .fet thành công', 'info');
        }
      } else if (res && !res.cancelled) {
        if (global.showAppAlert) global.showAppAlert('Lỗi lưu file .fet: ' + (res.error || 'Không rõ'), 'Lỗi', 'warn');
      }
    });

    // Copy Zalo & Export Word
    $m('btnDeCopyLogZalo').addEventListener('click', async () => {
      const normLog = buildNormalizedMakeupLog(editorState.changeLog);
      if (!normLog.length) {
        if (global.showAppToast) global.showAppToast('Chưa có thay đổi nào để copy.');
        return;
      }
      const lines = ['📢 THÔNG BÁO LỊCH HỌC BÙ / ĐIỀU CHỈNH TKB:', ...normLog.map((it, i) => `${i + 1}. Lớp ${it.clsLabel} — ${it.slotLabel}: ${it.detail}${it.note ? ` (${it.note})` : ''}`)];
      try { await navigator.clipboard.writeText(lines.join('\n')); } catch (_) {}
      if (global.showAppToast) global.showAppToast('✓ Đã copy thông báo lịch học bù — dán thẳng vào Zalo!');
    });
    $m('btnDeExportLogWord').addEventListener('click', () => exportMakeupNoticeWord(st));

    $m('btnDeClose').addEventListener('click', () => backdrop.remove());

    initDropdowns();
    refreshAll();
    switchTab(activeTab);
  }

  global.TkbDirectEditor = {
    open: openDirectEditorModal,
    resetSessionState,
    patchFetXml,
    buildFetXmlFromMemory,
    buildNormalizedMakeupLog,
    normalizeSubjectCore,
    isOntnSubject,
    detectClassOntnInfo
  };
})(window);
