/**
 * Weekly TKB Session Store (IndexedDB + JSON Backup/Restore)
 * Saves each week's .fet / Excel TKB session so users can switch, rename, delete, or resume anytime.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'FetToImageSessionsDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'sessions';
  const ACTIVE_KEY = 'fet_active_session_id_v1';
  const DELETED_KEY = 'fet_deleted_session_ids_v1';
  const CLEARED_ALL_KEY = 'fet_sessions_cleared_all_v1';
  let _diskSynced = false;
  let _sessionsListCache = null;

  function loadLocalDeletedIds() {
    try {
      const raw = localStorage.getItem(DELETED_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x) : [];
    } catch (_) {
      return [];
    }
  }

  function saveLocalDeletedIds(ids) {
    try {
      const uniq = Array.from(new Set((ids || []).filter((x) => typeof x === 'string' && x))).slice(-500);
      localStorage.setItem(DELETED_KEY, JSON.stringify(uniq));
      return uniq;
    } catch (_) {
      return Array.isArray(ids) ? ids : [];
    }
  }

  function addDeletedIds(newIds) {
    const cur = loadLocalDeletedIds();
    return saveLocalDeletedIds(cur.concat(newIds || []));
  }

  function removeDeletedId(id) {
    if (!id) return loadLocalDeletedIds();
    return saveLocalDeletedIds(loadLocalDeletedIds().filter((x) => x !== id));
  }

  function extractSessionSortDateIso(item) {
    if (!item) return '';
    const parseTxt = (txt) => {
      const s = String(txt || '').trim();
      if (!s) return '';
      const mIso = s.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
      if (mIso) return `${mIso[1]}-${String(mIso[2]).padStart(2, '0')}-${String(mIso[3]).padStart(2, '0')}`;
      const mVn = s.match(/(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})/);
      if (mVn) return `${mVn[3]}-${String(mVn[2]).padStart(2, '0')}-${String(mVn[1]).padStart(2, '0')}`;
      return '';
    };
    return parseTxt(item.effectiveDate) || parseTxt(item.name) || parseTxt(item.sourceFileName) || '';
  }

  function sortSessionsNewestFirst(list) {
    return (Array.isArray(list) ? list : []).slice().sort((a, b) => {
      const dA = extractSessionSortDateIso(a);
      const dB = extractSessionSortDateIso(b);
      if (dA && dB && dA !== dB) return dB.localeCompare(dA);
      if (dA && !dB) return -1;
      if (!dA && dB) return 1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }

  async function readRawFromDb() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = sortSessionsNewestFirst(req.result || []);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function pushToDisk(items, deletedIds) {
    if (!global.__FET_DESKTOP_BRIDGE__) return;
    const delArr = Array.isArray(deletedIds) ? deletedIds : loadLocalDeletedIds();
    try {
      await fetch('/__sessions-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessions: items || [], deletedIds: delArr })
      });
    } catch (_) {}
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('Trình duyệt không hỗ trợ IndexedDB'));
        return;
      }
      const req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Không mở được IndexedDB'));
    });
  }

  async function listSessions() {
    if (_diskSynced && Array.isArray(_sessionsListCache)) {
      return sortSessionsNewestFirst(_sessionsListCache);
    }
    let items = await readRawFromDb();
    let deletedArr = loadLocalDeletedIds();
    if (!_diskSynced && global.__FET_DESKTOP_BRIDGE__) {
      _diskSynced = true;
      try {
        const resp = await fetch('/__sessions-sync');
        if (resp.ok) {
          const data = await resp.json();
          const diskList = Array.isArray(data && data.sessions) ? data.sessions : [];
          const diskDeleted = Array.isArray(data && data.deletedIds) ? data.deletedIds : [];
          if (diskDeleted.length > 0) {
            deletedArr = addDeletedIds(diskDeleted);
          }
          const deletedSet = new Set(deletedArr);
          const db = await openDb();
          const toDeleteInDb = items.filter((x) => x && x.id && deletedSet.has(x.id)).map((x) => x.id);
          if (toDeleteInDb.length > 0) {
            await new Promise((resolve) => {
              const tx = db.transaction(STORE_NAME, 'readwrite');
              const st = tx.objectStore(STORE_NAME);
              toDeleteInDb.forEach((delId) => st.delete(delId));
              tx.oncomplete = () => resolve();
              tx.onerror = () => resolve();
            });
            items = items.filter((x) => x && x.id && !deletedSet.has(x.id));
          }
          const validDisk = diskList.filter((d) => d && d.id && !deletedSet.has(d.id));
          let clearedAll = false;
          try { clearedAll = localStorage.getItem(CLEARED_ALL_KEY) === '1'; } catch (_) {}

          if (items.length > 0) {
            // Gộp thêm các phiên hợp lệ có trên đĩa nhưng chưa có trong IndexedDB (và chưa nằm trong deletedSet)
            const existingIds = new Set(items.map((x) => x && x.id).filter(Boolean));
            const missingFromDb = !clearedAll ? validDisk.filter((d) => d && d.id && !existingIds.has(d.id)) : [];
            if (missingFromDb.length > 0) {
              await new Promise((resolve) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const st = tx.objectStore(STORE_NAME);
                missingFromDb.forEach((d) => st.put(d));
                tx.oncomplete = () => resolve();
                tx.onerror = () => resolve();
              });
              items = sortSessionsNewestFirst(items.concat(missingFromDb));
            }
            const sameIds = items.length === validDisk.length && items.every((x, idx) => validDisk[idx] && validDisk[idx].id === x.id && (validDisk[idx].updatedAt || 0) === (x.updatedAt || 0));
            if (!sameIds || toDeleteInDb.length > 0 || validDisk.length !== diskList.length || missingFromDb.length > 0) {
              await pushToDisk(items, deletedArr);
            }
          } else if (!clearedAll && validDisk.length > 0) {
            // Chỉ khôi phục từ đĩa khi IndexedDB trống hoàn toàn và người dùng chưa bấm Xóa toàn bộ
            await new Promise((resolve) => {
              const tx = db.transaction(STORE_NAME, 'readwrite');
              const st = tx.objectStore(STORE_NAME);
              validDisk.forEach((d) => st.put(d));
              tx.oncomplete = () => resolve();
              tx.onerror = () => resolve();
            });
            items = sortSessionsNewestFirst(validDisk);
            if (validDisk.length !== diskList.length) {
              await pushToDisk(items, deletedArr);
            }
          } else if (diskList.length > 0) {
            _sessionsListCache = [];
    await pushToDisk([], deletedArr);
          }
        }
      } catch (_) {}
    } else if (deletedArr.length > 0) {
      const deletedSet = new Set(deletedArr);
      items = items.filter((x) => x && x.id && !deletedSet.has(x.id));
    }
    _sessionsListCache = items.slice();
    return items;
  }

  async function getSession(id) {
    if (!id) return null;
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveSession(sessionObj) {
    try { localStorage.removeItem(CLEARED_ALL_KEY); } catch (_) {}
    if (sessionObj && sessionObj.id) removeDeletedId(sessionObj.id);
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(sessionObj);
      tx.oncomplete = () => resolve(sessionObj);
      tx.onerror = () => reject(tx.error);
    });
    _sessionsListCache = null;
    try {
      readRawFromDb().then((all) => pushToDisk(all, loadLocalDeletedIds())).catch(() => {});
    } catch (_) {}
    return sessionObj;
  }

  async function deleteSession(id) {
    const deletedArr = id ? addDeletedIds([id]) : loadLocalDeletedIds();
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    _sessionsListCache = null;
    try {
      readRawFromDb().then((remaining) => pushToDisk(remaining, deletedArr)).catch(() => {});
    } catch (_) {}
  }

  async function clearAllSessions() {
    try { localStorage.setItem(CLEARED_ALL_KEY, '1'); } catch (_) {}
    let existingIds = [];
    try {
      const cur = await readRawFromDb();
      existingIds = cur.map((x) => x && x.id).filter(Boolean);
    } catch (_) {}
    const deletedArr = addDeletedIds(existingIds);
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    _sessionsListCache = [];
    await pushToDisk([], deletedArr);
  }

  function getActiveSessionId() {
    try {
      return localStorage.getItem(ACTIVE_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function setActiveSessionId(id) {
    try {
      if (id) localStorage.setItem(ACTIVE_KEY, id);
      else localStorage.removeItem(ACTIVE_KEY);
    } catch (_) {}
  }

  function serializeFetData(fetData) {
    const mapToArr = (m) => (m instanceof Map ? Array.from(m.entries()) : []);
    const setToArr = (s) => (s instanceof Set ? Array.from(s.values()) : []);
    const mapOfSetsToArr = (m) =>
      m instanceof Map ? Array.from(m.entries()).map(([k, v]) => [k, setToArr(v)]) : [];

    return {
      version: fetData.version,
      mode: fetData.mode,
      institutionName: fetData.institutionName,
      comments: fetData.comments,
      detectedFormat: fetData.detectedFormat || '',
      sourceFileName: fetData.sourceFileName || '',
      days: fetData.days,
      hours: fetData.hours,
      subjects: fetData.subjects,
      teachers: fetData.teachers,
      fetLongNames: {
        teachers: mapToArr(fetData.fetLongNames && fetData.fetLongNames.teachers),
        subjects: mapToArr(fetData.fetLongNames && fetData.fetLongNames.subjects),
        classes: mapToArr(fetData.fetLongNames && fetData.fetLongNames.classes),
        rooms: mapToArr(fetData.fetLongNames && fetData.fetLongNames.rooms)
      },
      studentSets: fetData.studentSets,
      ancestorsMap: mapOfSetsToArr(fetData.ancestorsMap),
      descendantsMap: mapOfSetsToArr(fetData.descendantsMap),
      activities: fetData.activities,
      placements: mapToArr(fetData.placements),
      roomPlacements: mapToArr(fetData.roomPlacements),
      breakSlots: setToArr(fetData.breakSlots),
      stats: fetData.stats
    };
  }

  function deserializeFetData(raw) {
    const activities = raw.activities || [];
    const activitiesMap = new Map();
    activities.forEach((a) => activitiesMap.set(a.id, a));

    const arrToMapOfSets = (arr) => {
      const m = new Map();
      (arr || []).forEach(([k, vals]) => m.set(k, new Set(vals || [])));
      return m;
    };

    const ln = raw.fetLongNames || {};
    return {
      version: raw.version || '',
      mode: raw.mode || 'Mornings-Afternoons',
      institutionName: raw.institutionName || '',
      comments: raw.comments || '',
      detectedFormat: raw.detectedFormat || '',
      sourceFileName: raw.sourceFileName || '',
      days: raw.days || [],
      hours: raw.hours || [],
      subjects: raw.subjects || [],
      teachers: raw.teachers || [],
      fetLongNames: {
        teachers: new Map(ln.teachers || []),
        subjects: new Map(ln.subjects || []),
        classes: new Map(ln.classes || []),
        rooms: new Map(ln.rooms || [])
      },
      studentSets: raw.studentSets || { auto: [], groups: [], years: [], subgroups: [] },
      ancestorsMap: arrToMapOfSets(raw.ancestorsMap),
      descendantsMap: arrToMapOfSets(raw.descendantsMap),
      activities,
      activitiesMap,
      placements: new Map(raw.placements || []),
      roomPlacements: new Map(raw.roomPlacements || []),
      breakSlots: new Set(raw.breakSlots || []),
      stats: raw.stats || { totalActivities: activities.length, scheduledActivities: activities.length }
    };
  }

  function createPrevSnapshot(sess) {
    if (!sess || !sess.payload) return null;
    return {
      name: sess.name || '',
      sourceKind: sess.sourceKind || 'fet',
      sourceFileName: sess.sourceFileName || '',
      effectiveDate: sess.effectiveDate !== undefined ? sess.effectiveDate : '',
      classCount: sess.classCount || 0,
      teacherCount: sess.teacherCount || 0,
      createdAt: sess.createdAt || '',
      updatedAt: sess.updatedAt || Date.now(),
      backedUpAt: Date.now(),
      payload: sess.payload
    };
  }

  global.SessionStore = {
    listSessions,
    getSession,
    saveSession,
    deleteSession,
    clearAllSessions,
    getActiveSessionId,
    setActiveSessionId,
    serializeFetData,
    deserializeFetData,
    createPrevSnapshot
  };
})(window);
