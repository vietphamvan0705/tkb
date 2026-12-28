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

  function isEnabled() {
    if (!(global.location && global.location.protocol && global.location.protocol.startsWith('http'))) return false;
    try { return localStorage.getItem(ENABLED_KEY) !== '0'; } catch (_) { return true; }
  }

  function setEnabled(flag) {
    try { localStorage.setItem(ENABLED_KEY, flag ? '1' : '0'); } catch (_) {}
    if (flag) pullNow(true);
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

  function inferWeekNum(act, ver) {
    if (ver && Number(ver.weekNum) > 0) return Number(ver.weekNum);
    if (act && Number(act.weekNum) > 0) return Number(act.weekNum);
    const hay = `${(act && (act.name || act.label || '')) || ''} ${(ver && (ver.name || ver.label || '')) || ''}`;
    const m = hay.match(/\btu[ầa]n\s*(\d{1,2})\b/i) || hay.match(/\bl[ầa]n\s*(\d{1,2})\b/i);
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
    const weekNum = Number(meta.weekNum) || Number(activeWeekNum) || 0;

    return {
      syncId: String(meta.syncId),
      source: meta.source === 'tiendo-gioday' ? 'tiendo' : 'allinone',
      updatedAt,
      deleted: false,
      weekNum,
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
      toTeacher: String(a.toTeacher || a.teacher || meta.toTeacher || ''),
      subject: String(a.subject || meta.subject || ''),
      origSubject: String(meta.origSubject || ''),
      oldVal: String(meta.oldVal || ''),
      newVal: String(meta.newVal || ''),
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

      const bridgeItems = Array.isArray(json.data.items) ? json.data.items : [];
      if (!bridgeItems.length) return;

      const store = readStore();
      const act = getActiveEntry(store);
      const activeVer = getActiveVersion(store);
      if (!activeVer) return;
      if (!Array.isArray(activeVer.plan)) activeVer.plan = [];
      const activeWeekNum = inferWeekNum(act, activeVer);

      const bySyncId = new Map();
      activeVer.plan.forEach((p, idx) => {
        const sid = p && p.meta && (p.meta.syncId || p.meta.sourceId);
        if (sid) bySyncId.set(String(sid), { p, idx });
      });

      let applied = 0;
      const toRemove = new Set();

      bridgeItems.forEach((it) => {
        if (!it || !it.syncId) return;
        const sid = String(it.syncId);
        const itemWeek = Number(it.weekNum) || 0;
        // Strict week matching when both sides know weekNum
        if (activeWeekNum > 0 && itemWeek > 0 && itemWeek !== activeWeekNum) return;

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
                activeVer.plan[existing.idx] = converted;
                bySyncId.set(sid, { p: converted, idx: existing.idx });
                applied++;
              }
            }
          }
        } else if (!it.deleted) {
          const converted = syncItemToPlanEntry(it);
          if (converted) {
            activeVer.plan.push(converted);
            bySyncId.set(sid, { p: converted, idx: activeVer.plan.length - 1 });
            applied++;
          }
        }
      });

      if (toRemove.size > 0) {
        activeVer.plan = activeVer.plan.filter((p) => {
          const sid = p && p.meta && (p.meta.syncId || p.meta.sourceId);
          return !(sid && toRemove.has(String(sid)));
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
      const remoteItems = (curJson && curJson.ok && curJson.data && Array.isArray(curJson.data.items))
        ? curJson.data.items
        : [];
      const merged = new Map();
      remoteItems.forEach((it) => { if (it && it.syncId) merged.set(String(it.syncId), it); });

      let changed = false;
      let mutatedLocal = false;
      const now = Date.now();

      if (activeVer && Array.isArray(activeVer.plan)) {
        activeVer.plan.forEach((p) => {
          if (!p || !p.action) return;
          const hadSyncId = Boolean(p.meta && p.meta.syncId);
          const item = planEntryToSyncItem(p, activeWeekNum);
          if (!item) return;
          if (!hadSyncId) mutatedLocal = true;
          const prev = merged.get(item.syncId);
          if (!prev || Number(item.updatedAt) > Number(prev.updatedAt || 0)) {
            merged.set(item.syncId, item);
            changed = true;
          }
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

      if (mutatedLocal && store) {
        isApplyingRemote = true;
        try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } finally { isApplyingRemote = false; }
      }

      if (!changed) return;
      const payload = {
        schema: 'tkb-two-way-sync-v2',
        updatedAt: now,
        items: Array.from(merged.values())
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

  function init() {
    if (!(global.location && global.location.protocol && global.location.protocol.startsWith('http'))) return;
    setTimeout(() => pullNow(true), 1600);
    setTimeout(() => pushNow(), 3200);
    setInterval(() => { if (!document.hidden) pullNow(false); }, POLL_MS);
  }

  global.TwoWaySync = {
    isEnabled,
    setEnabled,
    pullNow,
    pushNow,
    schedulePush,
    recordTombstones
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
