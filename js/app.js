/**
 * Main Application Controller for FET Timetable Studio (v3 with Short->Long Name Mapping)
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'fet_img_exporter_settings_v3';
  const NAMEMAP_STORAGE_KEY = 'fet_img_exporter_namemap_v1';

  function getNextMondayDateStr() {
    const now = new Date();
    const day = now.getDay(); // 0 = CN, 1 = T2, ..., 6 = T7
    const diffToMonday = day === 0 ? 1 : 1 - day;
    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
    const dd = String(mon.getDate()).padStart(2, '0');
    const mm = String(mon.getMonth() + 1).padStart(2, '0');
    const yyyy = mon.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  const DEFAULT_SETTINGS = {
    governingBody: 'SỞ GD&ĐT PHÚ THỌ',
    schoolName: '',
    semesterText: 'Học kỳ I — Năm học 2026 - 2027',
    effectiveDate: '',
    effectiveDateCustom: false,
    titleStyle: 'solid-bold',
    titleColorMode: 'crimson',
    govColorMode: 'auto',
    schoolColorMode: 'auto',
    titleFontSize: 44,
    cellSubjectSize: 18,
    cellSecondarySize: 14,
    weekdayFormat: 'words',
    customWeekdays: 'Thứ Hai, Thứ Ba, Thứ Tư, Thứ Năm, Thứ Sáu, Thứ Bảy, Chủ Nhật',
    useLongNames: true,
    useFetLongNames: true,
    sessionMode: 'auto',
    morningPeriodCount: 5,
    studentLevel: 'auto',
    alwaysShowTwoSessions: true,
    renumberAfternoon: true,
    hideVirtualPeriods: true,
    virtualKeywords: '',
    virtualWhitelist: [],
    mergeConsecutive: true,
    mergedPrimaryClassOnly: false,
    showSecondaryInfo: true,
    showRoom: false,
    showLunchStrip: true,
    showStats: true,
    showDetailedBreakdown: true,
    theme: 'royal-blue',
    templateStyle: 'modern-card',
    cellColorMode: 'smart',
    cellPrimaryColor: 'auto',
    cellSecondaryColor: 'auto',
    fontFamily: 'sans',
    fontScale: 1.0,
    dpiScale: 3,
    filenameMode: 'ascii',
    showFooter: true,
    footerNotes:
      '- Giáo viên và học sinh thực hiện nghiêm túc Thời khóa biểu từ ngày áp dụng.\n- Mọi vướng mắc vui lòng phản hồi về Ban Giám hiệu để kịp thời điều chỉnh.',
    signatureDateLine: '..., ngày ... tháng ... năm 2026',
    signatureTitle: 'HIỆU TRƯỞNG',
    signatureName: '',
    schoolLogoDataUrl: '',
    schoolLogoSize: 54
  };

  // Standard Vietnamese Subject Abbreviations for 1-click Auto-Suggest
  const COMMON_VN_SUBJECTS = {
    t: 'Toán',
    toan: 'Toán',
    v: 'Ngữ văn',
    nv: 'Ngữ văn',
    van: 'Ngữ văn',
    nguvan: 'Ngữ văn',
    a: 'Tiếng Anh',
    ta: 'Tiếng Anh',
    anh: 'Tiếng Anh',
    nn: 'Ngoại ngữ',
    tienganh: 'Tiếng Anh',
    l: 'Vật lý',
    vl: 'Vật lý',
    ly: 'Vật lý',
    li: 'Vật lý',
    vatly: 'Vật lý',
    h: 'Hóa học',
    hh: 'Hóa học',
    hoa: 'Hóa học',
    hoahoc: 'Hóa học',
    s: 'Sinh học',
    sinh: 'Sinh học',
    sh: 'Sinh học',
    sinhhoc: 'Sinh học',
    ls: 'Lịch sử',
    su: 'Lịch sử',
    lichsu: 'Lịch sử',
    dl: 'Địa lý',
    đl: 'Địa lý',
    dia: 'Địa lý',
    dialy: 'Địa lý',
    tin: 'Tin học',
    th: 'Tin học',
    tinhoc: 'Tin học',
    td: 'Giáo dục thể chất',
    theduc: 'Thể dục',
    gdtc: 'Giáo dục thể chất',
    qp: 'GD Quốc phòng & An ninh',
    gdqp: 'GD Quốc phòng & An ninh',
    qpan: 'GD Quốc phòng & An ninh',
    gdqpan: 'GD Quốc phòng & An ninh',
    gdcd: 'Giáo dục công dân',
    ktpl: 'GD Kinh tế & Pháp luật',
    gdktpl: 'GD Kinh tế & Pháp luật',
    'gdkt&pl': 'GD Kinh tế & Pháp luật',
    cn: 'Công nghệ',
    congnghe: 'Công nghệ',
    khtn: 'Khoa học tự nhiên',
    lsdl: 'Lịch sử & Địa lý',
    'ls&đl': 'Lịch sử & Địa lý',
    'ls&dl': 'Lịch sử & Địa lý',
    hdtn: 'HĐ Trải nghiệm, HN',
    hđtn: 'HĐ Trải nghiệm, HN',
    hdtnhn: 'HĐ Trải nghiệm, HN',
    hđtnhn: 'HĐ Trải nghiệm, HN',
    gddp: 'Giáo dục địa phương',
    gdđp: 'Giáo dục địa phương',
    cc: 'Chào cờ',
    chaoco: 'Chào cờ',
    shl: 'Sinh hoạt lớp',
    shcn: 'Sinh hoạt chủ nhiệm',
    an: 'Âm nhạc',
    mt: 'Mỹ thuật'
  };

  const state = {
    fetData: null,
    loadedFileName: '',
    gridSpec: null,
    activeTab: 'class',
    searchQuery: '',
    classesList: [],
    teachersList: [],
    selectedType: 'class',
    selectedName: '',
    zoomMode: 'fit',
    inspectorCollapsed: false,
    settings: loadSavedSettings(),
    nameMaps: loadSavedNameMaps(),
    // Modal state
    nmActiveCategory: 'teachers', // 'teachers' | 'subjects' | 'classes'
    nmSearchQuery: '',
    nmDraftMaps: null,
    cancelExportRequested: false
  };

  function loadSavedSettings() {
    let loaded = null;
    try {
      const rawV3 = localStorage.getItem(STORAGE_KEY);
      if (rawV3) {
        loaded = Object.assign({}, DEFAULT_SETTINGS, JSON.parse(rawV3));
      } else {
        const rawOlder =
          localStorage.getItem('fet_img_exporter_settings_v2') ||
          localStorage.getItem('fet_img_exporter_settings_v1');
        if (rawOlder) {
          const parsed = JSON.parse(rawOlder);
          loaded = Object.assign({}, DEFAULT_SETTINGS, parsed, {
            showRoom: false,
            weekdayFormat: 'words',
            titleStyle: 'solid-bold',
            titleColorMode: 'crimson',
            titleFontSize: 44
          });
        }
      }
    } catch (_) {}

    if (!loaded) {
      loaded = Object.assign({}, DEFAULT_SETTINGS);
    }

    if (loaded.effectiveDateCustom !== true) {
      loaded.effectiveDate = getNextMondayDateStr();
      loaded.effectiveDateCustom = false;
    }
    return loaded;
  }

  function extractEffectiveDateFromFileName(fileName) {
    const raw = String(fileName || '');
    if (!raw) return '';
    const checkValid = (y, m, d) => {
      if (y < 2020 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return '';
      const dt = new Date(y, m - 1, d);
      if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
      return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
    };
    const mYmd = raw.match(/(?:^|[^0-9])(20\d{2})[.\-_/](0?[1-9]|1[0-2])[.\-_/](0?[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
    if (mYmd) {
      const ok = checkValid(Number(mYmd[1]), Number(mYmd[2]), Number(mYmd[3]));
      if (ok) return ok;
    }
    const mDmy = raw.match(/(?:^|[^0-9])(0?[1-9]|[12]\d|3[01])[.\-_/](0?[1-9]|1[0-2])[.\-_/](20\d{2})(?:[^0-9]|$)/);
    if (mDmy) {
      const ok = checkValid(Number(mDmy[3]), Number(mDmy[2]), Number(mDmy[1]));
      if (ok) return ok;
    }
    return '';
  }

  function ddmmyyyyToIsoDate(str) {
    const m = String(str || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return '';
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }

  function isoDateToDdmmyyyy(iso) {
    const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function getVirtualFilterOpts(hideOverride) {
    return {
      hideVirtualPeriods: hideOverride !== undefined ? hideOverride : (state.settings.hideVirtualPeriods !== false),
      virtualKeywords: state.settings.virtualKeywords || '',
      virtualWhitelist: Array.isArray(state.settings.virtualWhitelist) ? state.settings.virtualWhitelist : []
    };
  }

  function getMondayAdjustmentInfo(ddmmyyyy) {
    const raw = String(ddmmyyyy || '').trim();
    const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return { valid: false, isMonday: true, weekdayLabel: '', suggestedMonday: '' };
    const dd = Number(m[1]), mm = Number(m[2]), yy = Number(m[3]);
    const dt = new Date(yy, mm - 1, dd);
    if (dt.getFullYear() !== yy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) {
      return { valid: false, isMonday: true, weekdayLabel: '', suggestedMonday: '' };
    }
    const dow = dt.getDay(); // 0=CN, 1=T2, ..., 6=T7
    const names = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
    if (dow === 1) {
      return { valid: true, isMonday: true, weekdayLabel: 'Thứ 2', suggestedMonday: raw };
    }
    const offset = dow === 0 ? 1 : (dow === 6 ? 2 : -(dow - 1));
    const mon = new Date(yy, mm - 1, dd + offset);
    const fmt = `${String(mon.getDate()).padStart(2, '0')}/${String(mon.getMonth() + 1).padStart(2, '0')}/${mon.getFullYear()}`;
    return { valid: true, isMonday: false, weekdayLabel: names[dow], suggestedMonday: fmt };
  }

  function renderWeekdayHintInto(containerEl, dateStr, onApplyMonday, darkBg) {
    if (!containerEl) return;
    const info = getMondayAdjustmentInfo(dateStr);
    if (!info.valid || info.isMonday) {
      containerEl.style.display = 'none';
      containerEl.innerHTML = '';
      return;
    }
    containerEl.style.display = 'flex';
    containerEl.innerHTML = '';
    const msg = document.createElement('span');
    msg.style.cssText = darkBg
      ? 'font-size:11.5px;font-weight:700;color:#fef08a;'
      : 'font-size:11.5px;font-weight:700;color:#92400e;';
    msg.textContent = `⚠️ ${String(dateStr).trim()} là ${info.weekdayLabel} (không phải Thứ 2)`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm btn-soft';
    btn.style.cssText = 'padding:2px 8px;font-size:11px;font-weight:700;background:#fff;color:#b45309;border:1px solid #f59e0b;white-space:nowrap;';
    btn.textContent = `↻ Đưa về Thứ 2 (${info.suggestedMonday})`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (typeof onApplyMonday === 'function') onApplyMonday(info.suggestedMonday);
    });
    containerEl.appendChild(msg);
    containerEl.appendChild(btn);
  }

  function updateSettingsEffectiveDateWeekdayHint() {
    const warnEl = document.getElementById('inpEffectiveDateWeekdayWarn');
    if (!warnEl || !els.inpEffectiveDate) return;
    renderWeekdayHintInto(warnEl, els.inpEffectiveDate.value, (monStr) => {
      els.inpEffectiveDate.value = monStr;
      els.inpEffectiveDate.dispatchEvent(new Event('input', { bubbles: true }));
    }, false);
  }

  function renderVirtualWhitelistChips() {
    const list = Array.isArray(state.settings.virtualWhitelist) ? state.settings.virtualWhitelist : [];
    const renderInto = (wrap, compact) => {
      if (!wrap) return;
      if (!list.length) {
        wrap.innerHTML = '';
        if (compact) wrap.style.display = 'none';
        return;
      }
      if (compact) wrap.style.display = 'block';
      wrap.innerHTML = '';
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:5px;font-size:11.5px;';
      const lbl = document.createElement('span');
      lbl.style.cssText = 'font-weight:700;color:#065f46;';
      lbl.textContent = '✓ Môn chính thức đã miễn trừ ảo:';
      row.appendChild(lbl);
      list.forEach((subj) => {
        const chip = document.createElement('span');
        chip.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;background:#d1fae5;color:#065f46;border:1px solid #6ee7b7;font-weight:700;';
        const txt = document.createElement('span');
        txt.textContent = subj;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.textContent = '×';
        rm.title = `Bỏ miễn trừ "${subj}"`;
        rm.style.cssText = 'border:none;background:transparent;color:#047857;font-weight:700;cursor:pointer;padding:0 2px;font-size:13px;line-height:1;';
        rm.addEventListener('click', () => removeVirtualWhitelistSubject(subj));
        chip.appendChild(txt);
        chip.appendChild(rm);
        row.appendChild(chip);
      });
      wrap.appendChild(row);
    };
    renderInto(document.getElementById('virtualWhitelistWrap'), false);
    renderInto(document.getElementById('vlWhitelistBar'), true);
  }

  function addVirtualWhitelistSubject(subjName) {
    const clean = String(subjName || '').trim();
    if (!clean) return;
    const cur = Array.isArray(state.settings.virtualWhitelist) ? state.settings.virtualWhitelist.slice() : [];
    if (!cur.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      cur.push(clean);
      state.settings.virtualWhitelist = cur;
      persistSettings();
      if (state.fetData) rebuildAllSchedules(true, { preserveMainTab: true });
      renderVirtualWhitelistChips();
      renderVirtualLocationsRows();
      showToast(`✓ Đã đánh dấu "${clean}" là môn chính thức (không ẩn như tiết ảo)!`);
    }
  }

  function removeVirtualWhitelistSubject(subjName) {
    const clean = String(subjName || '').trim().toLowerCase();
    const cur = Array.isArray(state.settings.virtualWhitelist) ? state.settings.virtualWhitelist : [];
    state.settings.virtualWhitelist = cur.filter((x) => String(x || '').trim().toLowerCase() !== clean);
    persistSettings();
    if (state.fetData) rebuildAllSchedules(true, { preserveMainTab: true });
    renderVirtualWhitelistChips();
    renderVirtualLocationsRows();
    showToast(`Đã bỏ miễn trừ "${subjName}" khỏi danh sách môn chính thức.`);
  }

  function syncSessionNameWithDate(name, oldDate, newDate) {
    const cur = String(name || '').trim();
    const nDate = String(newDate || '').trim();
    const oDate = String(oldDate || '').trim();
    if (!cur) return cur;
    const rx = /\(\s*(?:Từ|Áp dụng(?:\s*từ)?)\s+\d{1,2}\/\d{1,2}\/\d{4}\s*\)/i;
    if (nDate) {
      if (rx.test(cur)) return cur.replace(rx, `(Từ ${nDate})`);
      return cur;
    }
    if (oDate && rx.test(cur)) {
      return cur.replace(rx, '').replace(/\s{2,}/g, ' ').trim();
    }
    return cur;
  }

  function getActiveSessionDisplayName() {
    const actSess = (state.savedSessions || []).find((s) => s.id === state.activeSessionId);
    return (actSess && actSess.name) || state.loadedFileName || 'TKB hiện tại';
  }

  function syncTopbarFileStatusText() {
    if (!els.fileStatusText || !state.fetData) return;
    els.fileStatusText.textContent = `${getActiveSessionDisplayName()} • ${state.classesList.length} Lớp • ${state.teachersList.length} GV`;
  }

  function applyEffectiveDateToActiveWorkspace(newDate, opts) {
    const clean = String(newDate || '').trim();
    const keepCustom = Boolean(opts && opts.preserveCustomFlag);
    state.settings.effectiveDate = clean;
    if (!keepCustom) {
      state.settings.effectiveDateCustom = true;
    }
    if (els.inpEffectiveDate) els.inpEffectiveDate.value = clean;
    updateSettingsEffectiveDateWeekdayHint();
    persistSettings();
    updateGlobalTkbBanner();
    if (typeof renderSideSettingsPreview === 'function') {
      renderSideSettingsPreview(false);
    }
    if (window.SenderAssistant && typeof window.SenderAssistant.refreshActiveView === 'function') {
      window.SenderAssistant.refreshActiveView();
    }
    if (state.fetData) {
      if (els.workspace && els.workspace.classList.contains('active')) {
        state.previewNeedsRender = false;
        requestAnimationFrame(() => renderCurrentPreview());
      } else {
        state.previewNeedsRender = true;
      }
      if (window.TKBBridge) {
        const sf = document.getElementById('substituteFrame');
        if (sf && sf.getAttribute('src')) {
          window.TKBBridge.syncFetToSubstitute({ silent: true, activate: true, goToBoard: false });
        }
      }
    }
  }

  function persistSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
    } catch (_) {}
  }

  function loadSavedNameMaps() {
    const empty = { teachers: {}, subjects: {}, classes: {} };
    try {
      const raw = localStorage.getItem(NAMEMAP_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          teachers: Object.assign({}, parsed.teachers || {}),
          subjects: Object.assign({}, parsed.subjects || {}),
          classes: Object.assign({}, parsed.classes || {})
        };
      }
    } catch (_) {}
    return empty;
  }

  function persistNameMaps() {
    try {
      localStorage.setItem(NAMEMAP_STORAGE_KEY, JSON.stringify(state.nameMaps));
    } catch (_) {}
  }

  const els = {};
  function cacheDom() {
    const ids = [
      'fileInput', 'auxXmlInput', 'nameMapJsonInput', 'btnOpenFile', 'btnLoadSample', 'btnDownload13Templates',
      'fileStatusPill', 'fileStatusText', 'btnToggleInspector', 'btnOpenSendCenter',
      'exportDropdown', 'btnExportDropdownToggle',
      'btnExportAllZip', 'btnExportCheckedZip', 'btnExportClassesZip',
      'btnExportTeachersZip', 'btnExportDirectFolder',
      'sessTopbarWrap', 'selActiveSession', 'btnOpenSessionsModal',
      'heroSessionsCard', 'heroSessionsList',
      'sessionsModal', 'btnCloseSessionsX', 'btnCloseSessions',
      'btnBackupSessions', 'btnRestoreSessions', 'sessionsJsonInput', 'btnClearAllSessions', 'sessionsModalList',
      'heroLanding', 'heroDropCard', 'btnEmptyChooseFile', 'btnEmptySample',
      'workspace',
      'tabClasses', 'countClasses', 'tabTeachers', 'countTeachers',
      'searchInput', 'selectedCountLabel', 'btnCheckAll', 'btnUncheckAll',
      'entityListContainer',
      'warningBanner', 'warningText', 'btnLoadAuxXml',
      'previewToolbar', 'btnPrevEntity', 'currentEntityLabel', 'btnNextEntity', 'singleExportSectionLabel',
      'zoomSelect', 'chkQuickHideVirtual', 'quickVirtualBadge', 'quickHideVirtualWrap',
      'btnViewVirtualLocations', 'virtualLocCountBadge',
      'btnViewUnusualNames', 'unusualNamesCountBadge',
      'btnOpenMergedEditor', 'mergedActivityCountBadge', 'btnOpenMergedEditorSettings',
      'btnCopyClipboard', 'btnQuickSavePng', 'btnQuickSaveExcel', 'btnQuickPrintPdf', 'btnQuickExportSmasLbg', 'quickExportSmasWrap', 'btnQuickConfigSmasSub', 'btnConfigSmasSubSubjects',
      'btnExportWeeklyPackage',
      'btnExport6SheetsExcel', 'btnExportAllExcel', 'btnExportBatchExcelZip', 'btnExportClassesExcelZip', 'btnExportTeachersExcelZip', 'btnExportCheckedExcelZip',
      'btnExportMasterPosterPng', 'btnPrintAllPdf', 'btnPrintClassesPdf', 'btnPrintTeachersPdf', 'btnPrintCheckedPdf',
      'canvasViewport', 'canvasWrapper', 'previewCanvas',
      'btnResetDefaults', 'btnSaveSettings',
      'themeGrid', 'selTemplateStyle', 'selCellColorMode', 'selCellPrimaryColor', 'selCellSecondaryColor', 'selFontFamily', 'selFontScale', 'selDpiScale', 'selFilenameUnicode',
      'selSaveMode', 'chkOpenAfterSave',
      'selTitleStyle', 'selTitleColor', 'selTitleSize', 'selGovColor', 'selSchoolColor',
      'selCellSubjectSize', 'selCellSecondarySize',
      'selWeekdayFormat', 'customWeekdaysWrap', 'inpCustomWeekdays',
      'inpGoverningBody', 'inpSchoolName', 'inpSemester', 'inpEffectiveDate',
      'btnPickSchoolLogo', 'btnClearSchoolLogo', 'schoolLogoPreview', 'schoolLogoInput',
      'schoolLogoSizeRow', 'rngSchoolLogoSize', 'schoolLogoSizeVal',
      'chkUseLongNames', 'chkUseFetLongNames', 'nameMapSummaryChip', 'btnOpenNameMapModal',
      'selSessionMode', 'morningCountWrap', 'inpMorningPeriods', 'selStudentLevel',
      'chkAlwaysTwoSessions', 'chkRenumberAfternoon', 'chkHideVirtualPeriods', 'inpVirtualKeywords', 'chkMergeConsecutive', 'chkMergedPrimaryClassOnly',
      'chkShowSecondary', 'chkShowRoom', 'chkShowLunchStrip', 'chkShowStats', 'chkShowBreakdown',
      'chkShowFooter', 'inpFooterNotes', 'inpSignatureDate', 'inpSignatureTitle', 'inpSignatureName',
      'globalDropOverlay',
      'progressModal', 'progressTitle', 'progressSub', 'progressFill', 'progressCounter', 'btnCancelExport',
      // Short->Long Name Mapping Modal elements
      'nameMapModal', 'btnCloseNameMapX', 'btnCloseNameMapModal', 'btnSaveNameMapModal',
      'nmTabTeachers', 'nmCountTeachers', 'nmTabSubjects', 'nmCountSubjects', 'nmTabClasses', 'nmCountClasses',
      'btnAutoSuggestSubjects', 'btnToggleBulkPaste', 'btnExportNameMapJson', 'btnImportNameMapJson',
      'nmSearchInput', 'nmBulkBox', 'nmBulkTextarea', 'btnCloseBulkPaste', 'btnApplyBulkPaste',
      'nmRowsContainer', 'inpCustomShort', 'inpCustomLong', 'btnAddCustomPair', 'btnClearCurrentCategory',
      'mergedEditorModal', 'btnCloseMergedEditorX', 'btnCloseMergedEditor', 'btnSaveMergedEditor', 'btnResetAllMerged',
      'btnDownloadMergedExcelTemplate', 'btnImportMergedExcel', 'mergedExcelInput',
      'meFilterType', 'meSearchInput', 'chkMeGroupSame', 'selMeTeacherNameMode', 'chkMeClassOnly', 'meRowsContainer',
      'meSubjectsDatalist', 'meTeachersDatalist',
      'virtualLocationsModal', 'vlSummaryText', 'vlSearchInput', 'vlRowsContainer',
      'btnCloseVirtualLocX', 'btnCloseVirtualLoc', 'btnVlToggleHideVirtual',
      'unusualNamesModal', 'unSummaryText', 'unRowsContainer',
      'btnCloseUnusualNamesX', 'btnCloseUnusualNames',
      'freeTeachersSection', 'selFreeDay', 'selFreeSession', 'selFreePeriod', 'selFreeSubject',
      'selFreeDept', 'btnFreeSubjClear', 'freeSubjectsChips',
      'freeSubjDropdownWrap', 'btnFreeSubjDropdown', 'freeSubjDropdownLabel', 'freeSubjDropdownPanel',
      'inpFreeSubjSearch', 'btnFreeSubjSearchClear', 'btnFreeSubjSelectVisible', 'btnFreeSubjClearInList', 'freeSubjSelectedTags',
      'chkFreeRealtime', 'btnFreeNow', 'freeRealtimeClockBadge',
      'btnTogglePeriodTimes', 'periodTimesConfigPanel', 'btnSavePeriodTimes', 'btnResetPeriodTimes',
      'inpMorningP1', 'inpMorningP2', 'inpMorningP3', 'inpMorningP4', 'inpMorningP5',
      'inpAfternoonP1', 'inpAfternoonP2', 'inpAfternoonP3', 'inpAfternoonP4', 'inpAfternoonP5',
      'freeResultContainer', 'btnExportFreeMatrixExcel', 'btnExportFreeMatrixWord', 'btnExportFreeWord', 'btnExportFreeExcel',
      'selGroupSubject', 'btnGroupSelectBySubj', 'btnGroupClear', 'btnExportGroupFreeExcel', 'groupTeachersChips', 'groupFreeResultContainer',
      'groupTeaDropdownWrap', 'btnGroupTeacherDropdown', 'groupTeacherDropdownLabel', 'groupTeacherDropdownPanel',
      'inpGroupTeacherSearch', 'btnGroupTeacherSearchClear', 'btnGroupSelectVisible', 'btnGroupClearInList', 'groupSelectedTags',
      'selObsTargetTeacher', 'btnObsSuggestRun', 'obsSuggestResultContainer',
      'obsLogDetails', 'obsLogSummaryText', 'obsLogContainer',
      'obsTargetDropdownWrap', 'btnObsTargetDropdown', 'obsTargetDropdownLabel', 'obsTargetDropdownPanel', 'inpObsTargetSearch', 'btnObsTargetSearchClear', 'obsTargetList',
      'auditDutySection', 'selDutyDay', 'selDutySession', 'selDutyPeriod', 'selDutyGrade', 'btnDutyNow', 'btnExportDutyExcel', 'btnExportDutyWord', 'dutyResultContainer',
      'inpTeacherQuota', 'inpQuotaTtcm', 'inpQuotaTpcm', 'inpQuotaPht', 'inpQuotaHt',
      'btnSaveTeacherQuota', 'btnExportLoadExcel', 'teachingLoadContainer',
      'selLbgTeacher', 'btnExportLbgExcel', 'btnExportLbgSmas', 'btnExportLbgWord',
      'selRoomDay', 'selRoomSession', 'selRoomPeriod', 'roomLookupResultContainer',
      'btnExportMasterTkbExcel', 'selExportDeptExcel', 'btnExportDeptTkbExcel',
      'chkDutyRealtime', 'dutyRealtimeClockBadge',
      'substituteSection', 'proctoringSection', 'btnSyncFetToSub', 'btnSyncContactsTwoWay',
      'btnRefreshAudit', 'btnExportAuditExcel', 'auditResultContainer',
      'toastEl'
    ];
    ids.forEach((id) => {
      els[id] = document.getElementById(id);
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    if (!els.toastEl) return;
    els.toastEl.textContent = msg;
    els.toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toastEl.classList.remove('show');
    }, 3200);
  }

  function showAppAlertModal(message, options) {
    const opts = options || {};
    const text = String(message == null ? '' : message).trim();
    let variant = opts.variant || 'info';
    if (!opts.variant) {
      if (/lỗi|không thể|thất bại|sai |vượt quá/i.test(text)) variant = 'error';
      else if (/chưa|vui lòng|cảnh báo|không có/i.test(text)) variant = 'warning';
      else if (/thành công|hoàn tất|đã lưu/i.test(text)) variant = 'success';
    }

    const palette = {
      warning: { bg: '#fffbeb', border: '#fcd34d', iconBg: '#fef3c7', iconColor: '#d97706', icon: '⚠️', defaultTitle: 'Lưu ý trước khi tiếp tục' },
      error:   { bg: '#fef2f2', border: '#fca5a5', iconBg: '#fee2e2', iconColor: '#dc2626', icon: '❌', defaultTitle: 'Thông báo lỗi' },
      success: { bg: '#f0fdf4', border: '#86efac', iconBg: '#dcfce7', iconColor: '#16a34a', icon: '✅', defaultTitle: 'Hoàn tất' },
      info:    { bg: '#eff6ff', border: '#93c5fd', iconBg: '#dbeafe', iconColor: '#2563eb', icon: 'ℹ️', defaultTitle: 'Thông báo' }
    }[variant] || { bg: '#eff6ff', border: '#93c5fd', iconBg: '#dbeafe', iconColor: '#2563eb', icon: 'ℹ️', defaultTitle: 'Thông báo' };

    const existing = document.getElementById('appCustomAlertOverlay');
    if (existing) existing.remove();

    const ov = document.createElement('div');
    ov.id = 'appCustomAlertOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:10100;background:rgba(15,23,42,0.52);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;';

    const card = document.createElement('div');
    card.style.cssText = 'background:#ffffff;border-radius:16px;max-width:460px;width:100%;box-shadow:0 24px 60px rgba(15,23,42,0.28);overflow:hidden;border:1px solid #e2e8f0;font-family:inherit;';

    const header = document.createElement('div');
    header.style.cssText = `display:flex;align-items:center;gap:12px;padding:14px 18px;background:${palette.bg};border-bottom:1px solid ${palette.border};`;

    const iconBox = document.createElement('div');
    iconBox.style.cssText = `width:38px;height:38px;border-radius:10px;background:${palette.iconBg};color:${palette.iconColor};display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0;`;
    iconBox.textContent = palette.icon;

    const titleWrap = document.createElement('div');
    titleWrap.style.cssText = 'flex:1;min-width:0;';
    const appSub = document.createElement('div');
    appSub.style.cssText = 'font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#64748b;';
    appSub.textContent = 'Quản lý & gửi TKB';
    const titleEl = document.createElement('div');
    titleEl.style.cssText = 'font-size:15.5px;font-weight:700;color:#0f172a;margin-top:1px;';
    titleEl.textContent = opts.title || palette.defaultTitle;
    titleWrap.appendChild(appSub);
    titleWrap.appendChild(titleEl);

    header.appendChild(iconBox);
    header.appendChild(titleWrap);

    const bodyEl = document.createElement('div');
    bodyEl.style.cssText = 'padding:16px 18px;font-size:13.5px;line-height:1.6;color:#334155;white-space:pre-line;';
    bodyEl.textContent = text;

    const footer = document.createElement('div');
    footer.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;padding:12px 18px 16px;background:#f8fafc;border-top:1px solid #f1f5f9;flex-wrap:wrap;';

    const closeModal = () => {
      document.removeEventListener('keydown', onKey);
      ov.remove();
    };
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        closeModal();
      }
    };

    if (opts.secondaryText) {
      const btnSec = document.createElement('button');
      btnSec.type = 'button';
      btnSec.className = 'btn btn-sm ' + (opts.secondaryClass || 'btn-soft');
      if (opts.secondaryStyle) btnSec.style.cssText = opts.secondaryStyle;
      btnSec.textContent = opts.secondaryText;
      btnSec.addEventListener('click', () => {
        closeModal();
        if (typeof opts.onSecondary === 'function') opts.onSecondary();
      });
      footer.appendChild(btnSec);
    }

    const btnPri = document.createElement('button');
    btnPri.type = 'button';
    btnPri.className = 'btn btn-sm btn-primary';
    btnPri.textContent = opts.primaryText || 'Đã hiểu';
    btnPri.addEventListener('click', () => {
      closeModal();
      if (typeof opts.onPrimary === 'function') opts.onPrimary();
    });
    footer.appendChild(btnPri);

    card.appendChild(header);
    card.appendChild(bodyEl);
    card.appendChild(footer);
    ov.appendChild(card);

    // Không tự đóng popup khi click vào vùng tối nền
    document.addEventListener('keydown', onKey);
    document.body.appendChild(ov);
    btnPri.focus();
  }

  window.alert = (msg) => showAppAlertModal(msg);

  function getAvatarBadgeText(type, name) {
    const s = String(name || '').trim();
    if (!s) return '?';
    if (type === 'class') {
      const m = s.match(/^\d+[A-Za-z]?/);
      return m ? m[0].slice(0, 3).toUpperCase() : s.slice(0, 3).toUpperCase();
    }
    const parts = s.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    const first = parts[0][0] || '';
    const last = parts[parts.length - 1][0] || '';
    return (first + last).toUpperCase();
  }

  function countNonEmptyEntries(obj) {
    if (!obj) return 0;
    return Object.keys(obj).filter((k) => obj[k] && String(obj[k]).trim()).length;
  }

  function updateNameMapSummaryUI() {
    const cT = countNonEmptyEntries(state.nameMaps.teachers);
    const cS = countNonEmptyEntries(state.nameMaps.subjects);
    const cC = countNonEmptyEntries(state.nameMaps.classes);

    let fetCount = 0;
    if (state.fetData && state.fetData.fetLongNames && state.settings.useFetLongNames) {
      fetCount =
        state.fetData.fetLongNames.teachers.size +
        state.fetData.fetLongNames.subjects.size +
        state.fetData.fetLongNames.classes.size;
    }

    if (!state.settings.useLongNames) {
      els.nameMapSummaryChip.textContent = 'Đang tắt quy đổi Tên dài (hiển thị tên ngắn gốc)';
      return;
    }

    if (cT + cS + cC === 0 && fetCount === 0) {
      els.nameMapSummaryChip.textContent = 'Chưa có quy đổi tùy chỉnh • Bấm nút dưới để thiết lập';
    } else {
      const parts = [];
      if (cT > 0) parts.push(`${cT} GV`);
      if (cS > 0) parts.push(`${cS} Môn`);
      if (cC > 0) parts.push(`${cC} Lớp`);
      if (fetCount > 0) parts.push(`${fetCount} thẻ Long_Name FET`);
      els.nameMapSummaryChip.textContent = `Đang áp dụng: ${parts.join(' • ')}`;
    }
  }

  const INDEPENDENT_STYLE_KEYS = [
    'theme', 'templateStyle', 'cellColorMode', 'cellPrimaryColor', 'cellSecondaryColor',
    'fontFamily', 'fontScale', 'titleStyle', 'titleColorMode', 'govColorMode', 'schoolColorMode'
  ];
  let activeStyleTarget = 'class';

  function getStyleTargetObj() {
    if (activeStyleTarget === 'teacher') {
      if (!state.settings.teacherStyle || typeof state.settings.teacherStyle !== 'object') {
        const init = {};
        INDEPENDENT_STYLE_KEYS.forEach((k) => { init[k] = state.settings[k]; });
        state.settings.teacherStyle = init;
      }
      return state.settings.teacherStyle;
    }
    return state.settings;
  }

  function cloneSettingsSnapshot() {
    return Object.assign({}, state.settings, {
      teacherStyle: state.settings.teacherStyle ? Object.assign({}, state.settings.teacherStyle) : undefined
    });
  }

  function syncSettingsToInputs() {
    const s = state.settings;
    const st = getStyleTargetObj();
    els.selTitleStyle.value = st.titleStyle || s.titleStyle || 'solid-bold';
    els.selTitleColor.value = st.titleColorMode || s.titleColorMode || 'crimson';
    if (els.selGovColor) els.selGovColor.value = st.govColorMode || s.govColorMode || 'auto';
    if (els.selSchoolColor) els.selSchoolColor.value = st.schoolColorMode || s.schoolColorMode || 'auto';
    els.selTitleSize.value = String(s.titleFontSize || 44);
    els.selCellSubjectSize.value = String(s.cellSubjectSize || 18);
    els.selCellSecondarySize.value = String(s.cellSecondarySize || 14);
    els.selWeekdayFormat.value = s.weekdayFormat || 'words';
    els.inpCustomWeekdays.value = s.customWeekdays || DEFAULT_SETTINGS.customWeekdays;
    els.customWeekdaysWrap.style.display = s.weekdayFormat === 'custom' ? 'block' : 'none';

    els.inpGoverningBody.value = s.governingBody;
    els.inpSchoolName.value = s.schoolName;
    els.inpSemester.value = s.semesterText;
    els.inpEffectiveDate.value = s.effectiveDate;
    updateSettingsEffectiveDateWeekdayHint();
    renderVirtualWhitelistChips();
    syncSchoolLogoUI();

    els.chkUseLongNames.checked = s.useLongNames !== false;
    els.chkUseFetLongNames.checked = s.useFetLongNames !== false;

    els.selSessionMode.value = s.sessionMode;
    els.inpMorningPeriods.value = s.morningPeriodCount;
    els.selStudentLevel.value = s.studentLevel;

    els.chkAlwaysTwoSessions.checked = s.alwaysShowTwoSessions;
    els.chkRenumberAfternoon.checked = s.renumberAfternoon;
    if (els.chkHideVirtualPeriods) els.chkHideVirtualPeriods.checked = s.hideVirtualPeriods !== false;
    if (els.chkQuickHideVirtual) els.chkQuickHideVirtual.checked = s.hideVirtualPeriods !== false;
    if (els.inpVirtualKeywords) els.inpVirtualKeywords.value = s.virtualKeywords || '';
    els.chkMergeConsecutive.checked = s.mergeConsecutive;
    if (els.chkMergedPrimaryClassOnly) els.chkMergedPrimaryClassOnly.checked = Boolean(s.mergedPrimaryClassOnly);
    els.chkShowSecondary.checked = s.showSecondaryInfo;
    els.chkShowRoom.checked = s.showRoom;
    els.chkShowLunchStrip.checked = s.showLunchStrip;
    els.chkShowStats.checked = s.showStats;
    els.chkShowBreakdown.checked = s.showDetailedBreakdown;

    if (els.selTemplateStyle) els.selTemplateStyle.value = st.templateStyle || 'modern-card';
    els.selCellColorMode.value = st.cellColorMode || 'smart';
    if (els.selCellPrimaryColor) els.selCellPrimaryColor.value = st.cellPrimaryColor || 'auto';
    if (els.selCellSecondaryColor) els.selCellSecondaryColor.value = st.cellSecondaryColor || 'auto';
    els.selFontFamily.value = st.fontFamily || s.fontFamily;
    els.selFontScale.value = String(st.fontScale || s.fontScale);
    els.selDpiScale.value = String(s.dpiScale);
    const brandTag = document.querySelector('.brand-tag');
    if (brandTag) {
      const d = Number(s.dpiScale) || 3;
      const qLabel = d >= 3 ? '3K PNG' : d >= 2 ? '2K PNG' : 'HD PNG';
      brandTag.textContent = brandTag.textContent.replace(/\b(?:HD|2K|3K)\s+PNG\b/, qLabel);
    }
    els.selFilenameUnicode.value = s.filenameMode;

    els.chkShowFooter.checked = s.showFooter;
    els.inpFooterNotes.value = s.footerNotes;
    els.inpSignatureDate.value = s.signatureDateLine;
    els.inpSignatureTitle.value = s.signatureTitle;
    els.inpSignatureName.value = s.signatureName;

    updateThemeButtonsUI();
    updateMorningCountVisibility();
    updateNameMapSummaryUI();
  }

  function syncSchoolLogoUI() {
    const dataUrl = state.settings.schoolLogoDataUrl || '';
    const logoSize = Math.min(120, Math.max(32, parseInt(state.settings.schoolLogoSize, 10) || 54));
    if (els.rngSchoolLogoSize) els.rngSchoolLogoSize.value = String(logoSize);
    if (els.schoolLogoSizeVal) els.schoolLogoSizeVal.textContent = `${logoSize}px`;
    if (dataUrl) {
      const img = new Image();
      img.onload = () => {
        state.settings._logoImage = img;
        if (state.fetData) renderCurrentPreview();
      };
      img.src = dataUrl;
      if (els.schoolLogoPreview) {
        els.schoolLogoPreview.src = dataUrl;
        els.schoolLogoPreview.style.display = 'inline-block';
      }
      if (els.btnClearSchoolLogo) els.btnClearSchoolLogo.style.display = 'inline-flex';
      if (els.schoolLogoSizeRow) els.schoolLogoSizeRow.style.display = 'flex';
    } else {
      state.settings._logoImage = null;
      if (els.schoolLogoPreview) {
        els.schoolLogoPreview.removeAttribute('src');
        els.schoolLogoPreview.style.display = 'none';
      }
      if (els.btnClearSchoolLogo) els.btnClearSchoolLogo.style.display = 'none';
      if (els.schoolLogoSizeRow) els.schoolLogoSizeRow.style.display = 'none';
    }
  }

  function updateThemeButtonsUI() {
    const st = getStyleTargetObj();
    const btns = els.themeGrid.querySelectorAll('.theme-pill');
    btns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === st.theme);
    });
  }

  function updateMorningCountVisibility() {
    const mode = state.settings.sessionMode;
    const isSplit =
      mode === 'split-hours' ||
      (mode === 'auto' && state.gridSpec && state.gridSpec.effectiveMode === 'split-hours');
    els.morningCountWrap.style.display = isSplit ? 'block' : 'none';
  }

  function readInputsToSettings(skipPersist) {
    const s = state.settings;
    const st = getStyleTargetObj();
    st.titleStyle = els.selTitleStyle.value;
    st.titleColorMode = els.selTitleColor.value;
    if (els.selGovColor) st.govColorMode = els.selGovColor.value || 'auto';
    if (els.selSchoolColor) st.schoolColorMode = els.selSchoolColor.value || 'auto';
    s.titleFontSize = parseInt(els.selTitleSize.value, 10) || 44;
    s.cellSubjectSize = parseFloat(els.selCellSubjectSize.value) || 18;
    s.cellSecondarySize = parseFloat(els.selCellSecondarySize.value) || 14;
    s.weekdayFormat = els.selWeekdayFormat.value;
    s.customWeekdays = els.inpCustomWeekdays.value;
    els.customWeekdaysWrap.style.display = s.weekdayFormat === 'custom' ? 'block' : 'none';

    s.governingBody = els.inpGoverningBody.value;
    s.schoolName = els.inpSchoolName.value;
    s.semesterText = els.inpSemester.value;
    s.effectiveDate = els.inpEffectiveDate.value;
    if (els.rngSchoolLogoSize) {
      s.schoolLogoSize = Math.min(120, Math.max(32, parseInt(els.rngSchoolLogoSize.value, 10) || 54));
      if (els.schoolLogoSizeVal) els.schoolLogoSizeVal.textContent = `${s.schoolLogoSize}px`;
    }

    s.useLongNames = els.chkUseLongNames.checked;
    s.useFetLongNames = els.chkUseFetLongNames.checked;

    s.sessionMode = els.selSessionMode.value;
    s.morningPeriodCount = Math.max(1, parseInt(els.inpMorningPeriods.value, 10) || 5);
    s.studentLevel = els.selStudentLevel.value;

    s.alwaysShowTwoSessions = els.chkAlwaysTwoSessions.checked;
    s.renumberAfternoon = els.chkRenumberAfternoon.checked;
    if (els.chkHideVirtualPeriods) {
      s.hideVirtualPeriods = els.chkHideVirtualPeriods.checked;
      if (els.chkQuickHideVirtual) els.chkQuickHideVirtual.checked = s.hideVirtualPeriods;
    }
    if (els.inpVirtualKeywords) s.virtualKeywords = els.inpVirtualKeywords.value;
    s.mergeConsecutive = els.chkMergeConsecutive.checked;
    if (els.chkMergedPrimaryClassOnly) s.mergedPrimaryClassOnly = els.chkMergedPrimaryClassOnly.checked;
    s.showSecondaryInfo = els.chkShowSecondary.checked;
    s.showRoom = els.chkShowRoom.checked;
    s.showLunchStrip = els.chkShowLunchStrip.checked;
    s.showStats = els.chkShowStats.checked;
    s.showDetailedBreakdown = els.chkShowBreakdown.checked;

    if (els.selTemplateStyle) st.templateStyle = els.selTemplateStyle.value || 'modern-card';
    st.cellColorMode = els.selCellColorMode.value;
    if (els.selCellPrimaryColor) st.cellPrimaryColor = els.selCellPrimaryColor.value || 'auto';
    if (els.selCellSecondaryColor) st.cellSecondaryColor = els.selCellSecondaryColor.value || 'auto';
    st.fontFamily = els.selFontFamily.value;
    st.fontScale = parseFloat(els.selFontScale.value) || 1.0;
    s.dpiScale = parseFloat(els.selDpiScale.value) || 3;
    const brandTag = document.querySelector('.brand-tag');
    if (brandTag) {
      const qLabel = s.dpiScale >= 3 ? '3K PNG' : s.dpiScale >= 2 ? '2K PNG' : 'HD PNG';
      brandTag.textContent = brandTag.textContent.replace(/\b(?:HD|2K|3K)\s+PNG\b/, qLabel);
    }
    s.filenameMode = els.selFilenameUnicode.value;

    s.showFooter = els.chkShowFooter.checked;
    s.footerNotes = els.inpFooterNotes.value;
    s.signatureDateLine = els.inpSignatureDate.value;
    s.signatureTitle = els.inpSignatureTitle.value;
    s.signatureName = els.inpSignatureName.value;

    if (!skipPersist) persistSettings();
    updateNameMapSummaryUI();
  }

  function rebuildAllSchedules(preserveCheckState, opts) {
    if (!state.fetData) return;

    applyMergedOverridesToFetData(state.fetData);

    const prevCheckedClasses = new Map();
    const prevCheckedTeachers = new Map();
    if (preserveCheckState) {
      state.classesList.forEach((c) => prevCheckedClasses.set(c.name, c.checked));
      state.teachersList.forEach((t) => prevCheckedTeachers.set(t.name, t.checked));
    }

    state.gridSpec = window.FETParser.buildGridSpec(state.fetData, {
      sessionMode: state.settings.sessionMode,
      morningPeriodCount: state.settings.morningPeriodCount,
      alwaysShowTwoSessions: state.settings.alwaysShowTwoSessions,
      emptyAfternoonPeriods: state.settings.morningPeriodCount,
      renumberAfternoon: state.settings.renumberAfternoon,
      weekdayFormat: state.settings.weekdayFormat,
      customWeekdays: state.settings.customWeekdays
    });

    const nameResolver = window.FETParser.createNameResolver(state.fetData, {
      useLongNames: state.settings.useLongNames,
      useFetLongNames: state.settings.useFetLongNames,
      customTeachers: state.nameMaps.teachers,
      customSubjects: state.nameMaps.subjects,
      customClasses: state.nameMaps.classes
    });

    updateMorningCountVisibility();
    updateNameMapSummaryUI();

    const filterOpts = getVirtualFilterOpts();

    let totalVirtualPeriods = 0;
    if (state.fetData.activities && window.FETParser.isVirtualActivity) {
      const detectOpts = getVirtualFilterOpts(true);
      state.fetData.activities.forEach((act) => {
        if (act.active && state.fetData.placements.has(act.id) && window.FETParser.isVirtualActivity(act, detectOpts)) {
          totalVirtualPeriods += act.duration || 1;
        }
      });
    }
    state.totalVirtualPeriods = totalVirtualPeriods;
    state.hiddenVirtualCount = filterOpts.hideVirtualPeriods ? totalVirtualPeriods : 0;

    if (els.chkQuickHideVirtual) els.chkQuickHideVirtual.checked = filterOpts.hideVirtualPeriods;
    if (els.quickVirtualBadge) {
      if (totalVirtualPeriods > 0) {
        els.quickVirtualBadge.textContent = filterOpts.hideVirtualPeriods
          ? `(ẩn ${totalVirtualPeriods})`
          : `(hiện ${totalVirtualPeriods})`;
        els.quickVirtualBadge.style.color = filterOpts.hideVirtualPeriods ? '#059669' : '#d97706';
      } else {
        els.quickVirtualBadge.textContent = '';
      }
    }
    if (els.quickHideVirtualWrap) {
      els.quickHideVirtualWrap.style.background = filterOpts.hideVirtualPeriods ? '#f0fdf4' : '#fffbeb';
      els.quickHideVirtualWrap.style.borderColor = filterOpts.hideVirtualPeriods ? '#86efac' : '#fcd34d';
    }
    if (els.btnViewVirtualLocations) {
      els.btnViewVirtualLocations.style.display = totalVirtualPeriods > 0 ? 'inline-flex' : 'none';
    }
    if (els.virtualLocCountBadge) {
      els.virtualLocCountBadge.textContent = String(totalVirtualPeriods);
    }

    const unusualList = window.FETParser.detectUnusualNames ? window.FETParser.detectUnusualNames(state.fetData) : [];
    state.unusualNamesList = unusualList;
    if (els.btnViewUnusualNames) {
      els.btnViewUnusualNames.style.display = unusualList.length > 0 ? 'inline-flex' : 'none';
    }
    if (els.unusualNamesCountBadge) {
      els.unusualNamesCountBadge.textContent = String(unusualList.length);
    }

    const levelKey = state.settings.studentLevel || 'auto';
    let rawClassSets = state.fetData.studentSets[levelKey] || state.fetData.studentSets.auto;
    if (!rawClassSets || rawClassSets.length === 0) {
      rawClassSets = state.fetData.studentSets.auto;
    }

    state.classesList = rawClassSets
      .filter((cls) => !window.FETParser.isVirtualEntityName || !window.FETParser.isVirtualEntityName(cls.name, filterOpts))
      .map((cls) => {
        const tt = window.FETParser.buildEntityTimetable(
          state.fetData,
          state.gridSpec,
          'class',
          cls.name,
          nameResolver,
          filterOpts
        );
        return {
          name: cls.name,
          displayName: tt.displayName || cls.name,
          checked: prevCheckedClasses.has(cls.name) ? prevCheckedClasses.get(cls.name) : false,
          totalPeriods: tt.stats.totalPeriods,
          timetable: tt
        };
      });

    state.teachersList = state.fetData.teachers
      .filter((t) => !window.FETParser.isVirtualEntityName || !window.FETParser.isVirtualEntityName(t.name, filterOpts))
      .map((t) => {
        const tt = window.FETParser.buildEntityTimetable(
          state.fetData,
          state.gridSpec,
          'teacher',
          t.name,
          nameResolver,
          filterOpts
        );
        return {
          name: t.name,
          displayName: tt.displayName || t.name,
          checked: prevCheckedTeachers.has(t.name) ? prevCheckedTeachers.get(t.name) : false,
          totalPeriods: tt.stats.totalPeriods,
          timetable: tt
        };
      });

    const currentPool = state.selectedType === 'class' ? state.classesList : state.teachersList;
    const stillExists = currentPool.some((item) => item.name === state.selectedName);
    if (!stillExists) {
      if (state.classesList.length > 0) {
        state.selectedType = 'class';
        state.activeTab = 'class';
        state.selectedName = state.classesList[0].name;
      } else if (state.teachersList.length > 0) {
        state.selectedType = 'teacher';
        state.activeTab = 'teacher';
        state.selectedName = state.teachersList[0].name;
      } else {
        state.selectedName = '';
      }
    }

    const visOpts = (preserveCheckState && (!opts || opts.preserveMainTab !== false))
      ? Object.assign({}, opts, { preserveMainTab: true })
      : opts;
    updateWorkspaceVisibilityUI(visOpts);
    updateMergedEditorButtonBadge();
    populateFreeTeacherFilters();
    if (els.freeTeachersSection && els.freeTeachersSection.style.display !== 'none') {
      renderFreeTeachers();
      if (typeof populateGroupFreeFilters === 'function') populateGroupFreeFilters();
      if (typeof renderGroupFreeResult === 'function') renderGroupFreeResult();
    }
    populateDutyFilters();
    if (typeof populateLiveTeachFilters === 'function') populateLiveTeachFilters();
    if (els.auditDutySection && els.auditDutySection.style.display !== 'none') {
      renderDutyTable();
      if (typeof renderLiveTeachingNow === 'function') renderLiveTeachingNow();
      renderAuditReport();
      if (typeof renderTeachingLoadTable === 'function') renderTeachingLoadTable();
      if (typeof populateLbgTeacherSelect === 'function') populateLbgTeacherSelect();
      if (typeof populateRoomFilters === 'function') populateRoomFilters();
      if (typeof renderRoomLookup === 'function') renderRoomLookup();
      if (typeof renderWeeklyDutyTable === 'function') renderWeeklyDutyTable();
      if (typeof renderDailyLoadDistTable === 'function') renderDailyLoadDistTable();
      if (typeof renderSubBalanceTable === 'function') renderSubBalanceTable();
    }
    if (els.substituteSection && els.substituteSection.style.display !== 'none' && window.TKBBridge && state.fetData) {
      window.TKBBridge.syncFetToSubstitute({ silent: true, activate: true, goToBoard: false });
    }
    if (els.proctoringSection && els.proctoringSection.style.display !== 'none' && window.ProctoringManager) {
      window.ProctoringManager.refresh();
    }
    const scInline = document.getElementById('sendCenterModal');
    if (scInline && scInline.classList.contains('visible') && window.SenderAssistant && typeof window.SenderAssistant.openModal === 'function') {
      const curMainTab = document.querySelector('.main-nav-tab.active')?.dataset.mainTab;
      if (curMainTab === 'zalo' || curMainTab === 'email' || curMainTab === 'directory') {
        const targetScTab = curMainTab === 'zalo' ? 'send' : curMainTab;
        window.SenderAssistant.openModal(targetScTab, false, true);
      }
    }
    updateWarningBannerUI();
    renderEntitySidebar();
    if (window.TodaySummary && typeof window.TodaySummary.refreshHomeCard === 'function') {
      window.TodaySummary.refreshHomeCard();
    }
    if (els.workspace && els.workspace.classList.contains('active')) {
      state.previewNeedsRender = false;
      requestAnimationFrame(() => {
        renderCurrentPreview();
      });
    } else {
      state.previewNeedsRender = true;
    }
    if (window.__tkbTabPerf) {
      window.__tkbTabPerf.rev += 1;
      window.__tkbTabPerf.lastExportRev = -1;
      window.__tkbTabPerf.lastSubSyncRev = -1;
    }
  }

  let lastObsAuditTab = 'free';
  let forceExplicitObsAuditSwitch = false;

  function setActiveMainNavTab(tabName) {
    if (tabName !== 'substitute' && window.SubLogPortal && typeof window.SubLogPortal.closeIfInline === 'function') {
      window.SubLogPortal.closeIfInline();
    }
    if (tabName !== 'substitute' && window.Swap11Inline && typeof window.Swap11Inline.closeIfInline === 'function') {
      window.Swap11Inline.closeIfInline();
    }
    const visualTab = tabName === 'email' ? 'zalo' : (tabName === 'audit' ? 'free' : tabName);
    document.querySelectorAll('.main-nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mainTab === visualTab);
    });
    const topSettingsBtn = document.getElementById('btnTopbarSettings');
    if (topSettingsBtn) {
      topSettingsBtn.classList.toggle('is-active', tabName === 'directory');
    }
    if (window.MobilePWA && typeof window.MobilePWA.syncBottomNavActive === 'function') {
      window.MobilePWA.syncBottomNavActive(visualTab === 'data' ? 'today' : visualTab);
    }
  }

  function closeInlineSendCenterIfOpen() {
    const sc = document.getElementById('sendCenterModal');
    if (sc && sc.classList.contains('inline-tab-mode')) {
      sc.classList.remove('visible');
      sc.classList.remove('inline-tab-mode');
    }
  }

  function updateWorkspaceVisibilityUI(opts) {
    const curActiveTabBefore = document.querySelector('.main-nav-tab.active')?.dataset.mainTab;
    const isWorkingInOtherTab = Boolean(curActiveTabBefore && curActiveTabBefore !== 'data' && curActiveTabBefore !== 'export');
    const preserveMainTab = !!(state.fetData && ((opts && opts.preserveMainTab) || (isWorkingInOtherTab && (!opts || opts.preserveMainTab !== false))));
    if (!preserveMainTab) {
      closeInlineSendCenterIfOpen();
      if (els.freeTeachersSection) els.freeTeachersSection.style.display = 'none';
      if (els.auditDutySection) els.auditDutySection.style.display = 'none';
      if (els.substituteSection) els.substituteSection.style.display = 'none';
      if (els.proctoringSection) els.proctoringSection.style.display = 'none';
      const repSecU = document.getElementById('reportsUtilitiesSection');
      if (repSecU) repSecU.style.display = 'none';
      const pcTodaySecU = document.getElementById('pcTodaySection');
      if (pcTodaySecU) pcTodaySecU.style.display = 'none';
      setActiveMainNavTab(state.fetData ? 'export' : 'data');
    }
    if (!state.fetData) {
      const stayOnPcToday = window.innerWidth > 900 && curActiveTabBefore === 'today';
      if (stayOnPcToday) {
        els.heroLanding.style.display = 'none';
        const pcTodaySecEmpty = document.getElementById('pcTodaySection');
        if (pcTodaySecEmpty) pcTodaySecEmpty.style.display = 'block';
      } else {
        els.heroLanding.style.display = 'flex';
      }
      els.workspace.classList.remove('active');
      els.fileStatusPill.classList.remove('ready');
      els.exportDropdown.style.display = 'none';
      els.btnToggleInspector.style.display = 'none';
      if (els.btnOpenSendCenter) els.btnOpenSendCenter.style.display = 'none';
      updateGlobalTkbBanner();
      return;
    }

    const curActiveTab = document.querySelector('.main-nav-tab.active')?.dataset.mainTab;
    if (preserveMainTab && curActiveTab === 'data') {
      els.heroLanding.style.display = 'flex';
      els.workspace.classList.remove('active');
    } else {
      els.heroLanding.style.display = 'none';
      if (!preserveMainTab || curActiveTab === 'export') {
        els.workspace.classList.add('active');
      }
    }
    els.fileStatusPill.classList.add('ready');
    els.exportDropdown.style.display = 'block';
    if (els.btnToggleInspector) els.btnToggleInspector.style.display = 'none';
    if (els.btnOpenSendCenter) els.btnOpenSendCenter.style.display = 'none';

    syncTopbarFileStatusText();
    els.countClasses.textContent = String(state.classesList.length);
    els.countTeachers.textContent = String(state.teachersList.length);
    updateGlobalTkbBanner();
  }

  function updateGlobalTkbBanner() {
    const bar = document.getElementById('globalTkbStatusBar');
    const badge = document.getElementById('globalTkbStatusBadge');
    const txt = document.getElementById('globalTkbStatusText');
    const btnGlobalEdit = document.getElementById('btnGlobalOpenDirectEditor');
    const btnGlobalResume = document.getElementById('btnGlobalResumeLastTkb');
    if (!bar || !badge || !txt) return;
    if (!state.fetData) {
      bar.classList.add('is-empty');
      badge.textContent = '📅 Chưa chọn TKB';
      const lastId = (window.SessionStore && window.SessionStore.getActiveSessionId) ? window.SessionStore.getActiveSessionId() : '';
      const sessions = state.savedSessions || [];
      const lastSess = (lastId ? sessions.find((s) => s.id === lastId) : null) || sessions[0] || null;
      if (lastSess) {
        const sName = lastSess.name || lastSess.fileName || 'TKB đã lưu';
        txt.textContent = `Phiên gần nhất: ${sName}`;
        txt.title = `Phiên gần nhất: ${sName}`;
        if (btnGlobalResume) {
          btnGlobalResume.style.display = '';
          btnGlobalResume.dataset.sessionId = lastSess.id;
          btnGlobalResume.title = `Nạp ngay phiên: ${sName}`;
        }
      } else {
        txt.textContent = 'Chưa chọn phiên TKB nào — Hãy chọn phiên đã lưu hoặc nạp file TKB mới';
        txt.title = '';
        if (btnGlobalResume) {
          btnGlobalResume.style.display = 'none';
          btnGlobalResume.dataset.sessionId = '';
        }
      }
      if (btnGlobalEdit) btnGlobalEdit.style.display = 'none';
      return;
    }
    if (btnGlobalResume) {
      btnGlobalResume.style.display = 'none';
      btnGlobalResume.dataset.sessionId = '';
    }
    if (btnGlobalEdit) btnGlobalEdit.style.display = '';
    bar.classList.remove('is-empty');
    badge.textContent = '📌 TKB';
    const actSess = (state.savedSessions || []).find((s) => s.id === state.activeSessionId);
    const displayName = (actSess && actSess.name) || state.loadedFileName || 'TKB hiện tại';
    const effDate = (actSess && actSess.effectiveDate !== undefined)
      ? String(actSess.effectiveDate || '').trim()
      : String((state.settings && state.settings.effectiveDate) || '').trim();
    const parts = [displayName];
    if (effDate && !displayName.includes(effDate)) parts.push(`AD: ${effDate}`);
    parts.push(`${state.classesList.length}L · ${state.teachersList.length}GV`);
    const summaryStr = parts.join(' • ');
    txt.textContent = summaryStr;
    txt.title = effDate ? `${displayName} • Áp dụng: ${effDate} • ${state.classesList.length} lớp, ${state.teachersList.length} GV` : summaryStr;
    syncTopbarFileStatusText();
    if (typeof updateHidePeriodsBadges === 'function') updateHidePeriodsBadges();
  }

  function updateWarningBannerUI() {
    if (!state.fetData) {
      els.warningBanner.style.display = 'none';
      return;
    }
    const { scheduledActivities, totalActivities } = state.fetData.stats;
    const mStats = typeof getMergedEditorStats === 'function' ? getMergedEditorStats() : { total: 0, unedited: 0 };
    const needsAuxXml = totalActivities > 0 && scheduledActivities < totalActivities;
    if (els.btnLoadAuxXml) {
      els.btnLoadAuxXml.style.display = needsAuxXml ? '' : 'none';
    }
    if (totalActivities > 0 && scheduledActivities === 0) {
      els.warningBanner.style.display = 'flex';
      els.warningText.textContent = `File .fet này chưa có giờ xếp lịch (0/${totalActivities} tiết). Hãy mở file *_data_and_timetable.fet trong thư mục fet-results, hoặc nạp kèm *_activities.xml!`;
    } else if (scheduledActivities < totalActivities) {
      els.warningBanner.style.display = 'flex';
      const extra = mStats.unedited > 0 ? ` • Ngoài ra còn ${mStats.unedited}/${mStats.total} tiết ghép lớp/GV chưa sửa.` : '';
      els.warningText.textContent = `Lưu ý: Có ${scheduledActivities}/${totalActivities} tiết đã được xếp giờ trong file .fet này.${extra}`;
    } else if (mStats.unedited > 0) {
      els.warningBanner.style.display = 'flex';
      els.warningText.textContent = `⚠️ Cảnh báo: Có ${mStats.unedited}/${mStats.total} tiết ghép lớp / ghép GV chưa sửa tên hiển thị. Hãy bấm nút "Sửa tiết ghép" để kiểm tra trước khi xuất hoặc gửi!`;
    } else {
      els.warningBanner.style.display = 'none';
    }
    const panelCenter = els.warningBanner.parentElement;
    if (panelCenter && panelCenter.classList.contains('panel-center')) {
      panelCenter.classList.toggle('has-warning', els.warningBanner.style.display !== 'none');
    }
    requestAnimationFrame(() => applyCanvasZoom());
  }

  function stripAccents(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function getFilteredTabItems() {
    const list = state.activeTab === 'class' ? state.classesList : state.teachersList;
    const q = state.searchQuery.trim().toLowerCase();
    if (!q) return list;
    const qNoAcc = stripAccents(q);
    return list.filter((it) => {
      if (it.name.toLowerCase().includes(q) || it.displayName.toLowerCase().includes(q)) return true;
      return stripAccents(it.name).includes(qNoAcc) || stripAccents(it.displayName).includes(qNoAcc);
    });
  }

  function renderEntitySidebar() {
    els.tabClasses.classList.toggle('active', state.activeTab === 'class');
    els.tabTeachers.classList.toggle('active', state.activeTab === 'teacher');

    const fullList = state.activeTab === 'class' ? state.classesList : state.teachersList;
    const checkedCount = fullList.filter((i) => i.checked).length;
    els.selectedCountLabel.textContent = `Đã chọn: ${checkedCount}/${fullList.length}`;

    const filtered = getFilteredTabItems();
    els.entityListContainer.innerHTML = '';
    els.entityListContainer.dataset.entityMode = state.activeTab;

    if (!state.fetData) return;

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding: 24px 12px; text-align: center; color: #64748b; font-size: 12.8px; grid-column: 1 / -1;';
      empty.textContent = 'Không tìm thấy kết quả phù hợp.';
      els.entityListContainer.appendChild(empty);
      return;
    }

    const getCompactShortMob = (raw) => {
      const s = String(raw || '').trim();
      if (!s || s.length <= 11 || s.includes('.')) return s;
      const parts = s.split(/\s+/).filter(Boolean);
      if (parts.length <= 1) return s;
      const last = parts[parts.length - 1];
      const prev = parts[parts.length - 2];
      const prevNorm = stripAccents(prev).toLowerCase();
      if (parts.length >= 3 && (prevNorm === 'thi' || prevNorm === 'van')) {
        return `${parts[0][0]}.${prev[0]}.${last}`;
      }
      const last2 = `${prev} ${last}`;
      return last2.length <= 11 ? last2 : `${prev[0]}.${last}`;
    };

    const getGradeKey = (lbl) => {
      const m = String(lbl || '').trim().match(/^(\d{1,2})(?!\d)/);
      return m ? m[1] : 'Khác';
    };

    const gradeCounts = new Map();
    if (state.activeTab === 'class') {
      filtered.forEach((it) => {
        const gk = getGradeKey(it.displayName || it.name);
        gradeCounts.set(gk, (gradeCounts.get(gk) || 0) + 1);
      });
    }
    const useGradeHeaders = state.activeTab === 'class' && gradeCounts.size > 0 && Array.from(gradeCounts.keys()).some((k) => /^\d+$/.test(k));
    let lastGradeKey = null;

    const frag = document.createDocumentFragment();
    filtered.forEach((item) => {
      if (useGradeHeaders) {
        const gk = getGradeKey(item.displayName || item.name);
        if (gk !== lastGradeKey) {
          lastGradeKey = gk;
          const hdr = document.createElement('div');
          hdr.className = 'entity-grade-hdr';
          const gTitle = /^\d+$/.test(gk) ? `Khối ${gk}` : gk;
          hdr.innerHTML = `<span>${escapeHtmlText(gTitle)}</span><span class="entity-grade-cnt">${gradeCounts.get(gk) || 0} lớp</span>`;
          frag.appendChild(hdr);
        }
      }

      const row = document.createElement('div');
      const isActive =
        state.selectedType === state.activeTab && state.selectedName === item.name;
      row.className = 'entity-item' + (isActive ? ' active' : '');

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = item.checked;
      cb.addEventListener('click', (e) => {
        e.stopPropagation();
        item.checked = cb.checked;
        const cCount = fullList.filter((i) => i.checked).length;
        els.selectedCountLabel.textContent = `Đã chọn: ${cCount}/${fullList.length}`;
      });

      const avatar = document.createElement('div');
      avatar.className = 'entity-avatar';
      avatar.textContent = getAvatarBadgeText(state.activeTab, item.displayName || item.name);

      const nameCol = document.createElement('div');
      nameCol.className = 'entity-name-col';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'entity-name';
      nameSpan.textContent = item.displayName || item.name;
      nameSpan.title = item.displayName !== item.name ? `${item.displayName} (${item.name})` : item.name;
      nameCol.appendChild(nameSpan);

      const shortMobSpan = document.createElement('span');
      shortMobSpan.className = 'entity-short-mob';
      shortMobSpan.textContent = state.activeTab === 'teacher'
        ? getCompactShortMob(item.name || item.displayName)
        : (item.displayName || item.name);
      shortMobSpan.title = item.displayName || item.name;
      nameCol.appendChild(shortMobSpan);

      if (item.displayName && item.displayName !== item.name) {
        const subSpan = document.createElement('span');
        subSpan.className = 'entity-subcode';
        subSpan.textContent = `Mã FET: ${item.name}`;
        nameCol.appendChild(subSpan);
      }

      const effTtSide = item.timetable ? getOutputTimetable(item.timetable) : null;
      const shownPeriods = (effTtSide && effTtSide.stats && typeof effTtSide.stats.totalPeriods === 'number')
        ? effTtSide.stats.totalPeriods
        : item.totalPeriods;
      const metaSpan = document.createElement('span');
      metaSpan.className = 'entity-meta';
      metaSpan.textContent = `${shownPeriods} tiết`;

      const metaShortSpan = document.createElement('span');
      metaShortSpan.className = 'entity-meta-short';
      metaShortSpan.textContent = `${item.totalPeriods}t`;

      row.appendChild(cb);
      row.appendChild(avatar);
      row.appendChild(nameCol);
      row.appendChild(metaSpan);
      row.appendChild(metaShortSpan);

      row.addEventListener('click', () => {
        state.selectedType = state.activeTab;
        state.selectedName = item.name;
        renderEntitySidebar();
        renderCurrentPreview();
      });

      frag.appendChild(row);
    });

    els.entityListContainer.appendChild(frag);
  }

  function getSelectedEntityObj() {
    if (!state.fetData) return null;
    const pool = state.selectedType === 'class' ? state.classesList : state.teachersList;
    return pool.find((i) => i.name === state.selectedName) || null;
  }

  function applyCanvasZoom() {
    if (!state.fetData || !els.previewCanvas.width) return;
    if (window.innerWidth <= 900) {
      els.canvasWrapper.style.width = '100%';
      return;
    }
    const logicalW = 1600;
    if (state.zoomMode === 'fit') {
      const availW = Math.max(360, els.canvasViewport.clientWidth - 24);
      const availH = Math.max(260, els.canvasViewport.clientHeight - 24);
      const ratio = els.previewCanvas.width > 0 ? (els.previewCanvas.height / els.previewCanvas.width) : 0.75;
      const maxWByHeight = ratio > 0 ? Math.floor(availH / ratio) : logicalW;
      const fitW = Math.min(logicalW, availW, maxWByHeight);
      els.canvasWrapper.style.width = `${Math.max(320, fitW)}px`;
    } else {
      const pct = parseInt(state.zoomMode, 10) || 100;
      els.canvasWrapper.style.width = `${Math.round((logicalW * pct) / 100)}px`;
    }
  }

  const RECENT_ENTITIES_KEY = 'tkb_recent_entities_v1';
  const TKB_HIGHLIGHT_TODAY_KEY = 'tkb_highlight_today_v1';

  function isTkbHighlightTodayOn() {
    try {
      const v = localStorage.getItem(TKB_HIGHLIGHT_TODAY_KEY);
      if (v === '0' || v === 'false') return false;
      return true;
    } catch (_) {
      return true;
    }
  }

  function setTkbHighlightTodayOn(val) {
    try { localStorage.setItem(TKB_HIGHLIGHT_TODAY_KEY, val ? '1' : '0'); } catch (_) {}
  }

  function formatMinsHm(m) {
    const t = ((Math.round(m) % 1440) + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }

  function getExactLiveClockInfo() {
    if (!state.gridSpec) return null;
    const now = new Date();
    const jsDay = now.getDay(); // 0=CN, 1=T2..6=T7
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    if (!cols.length || !sessions.length) return null;
    if (jsDay === 0) {
      return { now, isSunday: true, dayIdx: -1, isLive: false, sessIdx: 0, periodIdx: 0, sessLabel: '', periodLabel: '', nextSlot: null };
    }
    const dayIdx = Math.min(cols.length - 1, Math.max(0, jsDay - 1));
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const cfg = getPeriodStartTimes();
    const lunchS = parseTimeToMins(cfg.lunchStart, 11 * 60 + 30);
    const eveS = parseTimeToMins(cfg.eveningStart, 17 * 60 + 35);

    const allSlots = [];
    const pushSess = (arr, sIdx, sessLabel, endCap, baseFallback) => {
      const sObj = sessions[sIdx];
      if (!sObj || !Array.isArray(sObj.rows)) return;
      const starts = arr.map((t, i) => parseTimeToMins(t, baseFallback + i * 50));
      starts.forEach((st, pIdx) => {
        if (pIdx >= sObj.rows.length) return;
        const nextSt = pIdx + 1 < starts.length ? starts[pIdx + 1] : null;
        let end = st + 45;
        if (nextSt !== null && nextSt < end) end = nextSt;
        if (nextSt === null && endCap > st && endCap < end) end = endCap;
        const pLbl = (sObj.rows[pIdx] && sObj.rows[pIdx].label) || String(pIdx + 1);
        allSlots.push({ sessIdx: sIdx, periodIdx: pIdx, sessLabel, periodLabel: `T${pLbl}`, start: st, end, startHm: formatMinsHm(st) });
      });
    };
    pushSess(cfg.morning, 0, 'Sáng', lunchS, 435);
    pushSess(cfg.afternoon, 1, 'Chiều', eveS, 810);
    allSlots.sort((a, b) => a.start - b.start);

    const live = allSlots.find((s) => nowMins >= s.start && nowMins < s.end) || null;
    const nextSlot = allSlots.find((s) => s.start > nowMins) || null;
    return {
      now,
      isSunday: false,
      dayIdx,
      isLive: Boolean(live),
      sessIdx: live ? live.sessIdx : (nextSlot ? nextSlot.sessIdx : 0),
      periodIdx: live ? live.periodIdx : (nextSlot ? nextSlot.periodIdx : 0),
      sessLabel: live ? live.sessLabel : '',
      periodLabel: live ? live.periodLabel : '',
      nextSlot
    };
  }

  function getActiveTkbEffectiveStatus() {
    const actSess = (Array.isArray(state.savedSessions) && state.activeSessionId)
      ? state.savedSessions.find((s) => s && s.id === state.activeSessionId)
      : null;
    const parseFromAny = (txt) => {
      const s = String(txt || '').trim();
      if (!s) return '';
      return parseAnyDateToIso(s) || parseAnyDateToIso(extractEffectiveDateFromFileName(s));
    };
    const effIso = (actSess && (parseFromAny(actSess.effectiveDate) || parseFromAny(actSess.name) || parseFromAny(actSess.sourceFileName)))
      || parseFromAny(state.settings && state.settings.effectiveDate)
      || parseFromAny(state.loadedFileName)
      || '';
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (!effIso) return { isFuture: false, effIso: '', effVn: '', shortVn: '' };
    const p = effIso.split('-');
    const effVn = `${p[2]}/${p[1]}/${p[0]}`;
    const shortVn = `${p[2]}/${p[1]}`;
    const isFuture = effIso > todayIso;
    let isPast = false;
    if (!isFuture && Array.isArray(state.savedSessions) && state.savedSessions.length > 1) {
      isPast = state.savedSessions.some((s) => {
        if (!s || s.id === state.activeSessionId) return false;
        const sIso = parseFromAny(s.effectiveDate) || parseFromAny(s.name) || parseFromAny(s.sourceFileName);
        return Boolean(sIso && sIso > effIso && sIso <= todayIso);
      });
    }
    return { isFuture, isPast, effIso, effVn, shortVn };
  }

  function syncTkbHighlightToggleBtnUI() {
    const btn = document.getElementById('btnToggleTkbTodayHighlight');
    if (!btn) return;
    const effSt = getActiveTkbEffectiveStatus();
    const on = isTkbHighlightTodayOn();
    if (effSt.isFuture) {
      btn.classList.remove('is-active');
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = `⏳ Từ ${effSt.shortVn}`;
      btn.title = `TKB đang mở áp dụng từ ${effSt.effVn} (tuần sau) nên không tô cột Hôm nay.`;
      return;
    }
    if (effSt.isPast) {
      btn.classList.remove('is-active');
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = `📁 Tuần cũ (${effSt.shortVn})`;
      btn.title = `TKB đang mở là phiên cũ (từ ${effSt.effVn}) nên không tô cột Hôm nay.`;
      return;
    }
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.textContent = on ? '🎯 Hôm nay ✓' : '🎯 Hôm nay';
    btn.title = 'Tô sáng cột Hôm nay & ô Tiết hiện tại khi xem (không ảnh hưởng ảnh xuất / gửi Zalo)';
  }

  function ensureTkbHighlightToggleBtn() {
    const toolbar = document.querySelector('#previewToolbar .studio-toolbar');
    if (!toolbar || document.getElementById('btnToggleTkbTodayHighlight')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnToggleTkbTodayHighlight';
    btn.className = 'btn btn-sm btn-soft tkb-hl-today-btn';
    btn.title = 'Tô sáng cột Hôm nay & ô Tiết hiện tại khi xem (không ảnh hưởng ảnh xuất / gửi Zalo)';
    btn.addEventListener('click', () => {
      const nextVal = !isTkbHighlightTodayOn();
      setTkbHighlightTodayOn(nextVal);
      syncTkbHighlightToggleBtnUI();
      renderTkbLiveOverlay();
    });
    const virtualWrap = document.getElementById('quickHideVirtualWrap');
    if (virtualWrap && virtualWrap.parentElement === toolbar) {
      virtualWrap.insertAdjacentElement('afterend', btn);
    } else {
      toolbar.appendChild(btn);
    }
    syncTkbHighlightToggleBtnUI();
  }

  function ensureTkbCanvasCellClickInteraction() {
    const wrapper = els.canvasWrapper;
    const canvas = els.previewCanvas;
    if (!wrapper || !canvas || canvas.dataset.deCellClickWired) return;
    canvas.dataset.deCellClickWired = '1';

    let hoverBox = document.getElementById('tkbCanvasCellHoverBox');
    if (!hoverBox) {
      hoverBox = document.createElement('div');
      hoverBox.id = 'tkbCanvasCellHoverBox';
      hoverBox.style.cssText = 'position:absolute;pointer-events:none;display:none;border:2px solid #059669;background:rgba(16,185,129,0.12);border-radius:4px;z-index:6;box-sizing:border-box;';
      hoverBox.innerHTML = '<span style="position:absolute;top:-19px;left:0;background:#059669;color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:4px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.18);">✏️ Bấm để thêm / sửa tiết</span>';
      wrapper.appendChild(hoverBox);
    }

    const hitTestCell = (ev) => {
      const meta = canvas.__tkbLayoutMeta;
      if (!meta || !meta.width || !meta.height || !meta.cellRects) return null;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const mx = (ev.clientX - rect.left) * (meta.width / rect.width);
      const my = (ev.clientY - rect.top) * (meta.height / rect.height);
      const keys = Object.keys(meta.cellRects);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const r = meta.cellRects[k];
        if (mx >= r.left && mx <= r.left + r.width && my >= r.top && my <= r.top + r.height) {
          const parts = k.split('|').map(Number);
          return { sessIdx: parts[0], rowIdx: parts[1], colIdx: parts[2], rect: r, meta };
        }
      }
      return null;
    };

    canvas.addEventListener('mousemove', (ev) => {
      if (!state.fetData || !window.TkbDirectEditor || typeof window.TkbDirectEditor.openModal !== 'function') {
        hoverBox.style.display = 'none';
        canvas.style.cursor = '';
        return;
      }
      const hit = hitTestCell(ev);
      if (!hit) {
        hoverBox.style.display = 'none';
        canvas.style.cursor = '';
        return;
      }
      const toPct = (v, tot) => `${((v / tot) * 100).toFixed(3)}%`;
      hoverBox.style.left = toPct(hit.rect.left, hit.meta.width);
      hoverBox.style.top = toPct(hit.rect.top, hit.meta.height);
      hoverBox.style.width = toPct(hit.rect.width, hit.meta.width);
      hoverBox.style.height = toPct(hit.rect.height, hit.meta.height);
      hoverBox.style.display = 'block';
      canvas.style.cursor = 'pointer';
    });

    canvas.addEventListener('mouseleave', () => {
      hoverBox.style.display = 'none';
      canvas.style.cursor = '';
    });

    canvas.addEventListener('click', (ev) => {
      if (!state.fetData || !window.TkbDirectEditor || typeof window.TkbDirectEditor.openModal !== 'function') return;
      const hit = hitTestCell(ev);
      if (!hit) return;
      const opts = {
        colIdx: hit.colIdx,
        sessIdx: hit.sessIdx,
        rowIdx: hit.rowIdx
      };
      if (state.viewMode === 'class' && state.selectedName) {
        opts.className = state.selectedName;
      } else if (state.viewMode === 'teacher' && state.selectedName) {
        opts.teacherName = state.selectedName;
        const tObj = (state.teachersList || []).find((t) => t.name === state.selectedName);
        const cellArr = tObj && tObj.timetable && tObj.timetable.cells &&
          tObj.timetable.cells[hit.sessIdx] && tObj.timetable.cells[hit.sessIdx][hit.rowIdx] &&
          tObj.timetable.cells[hit.sessIdx][hit.rowIdx][hit.colIdx];
        if (Array.isArray(cellArr) && cellArr.length && cellArr[0].students && cellArr[0].students[0]) {
          opts.className = cellArr[0].students[0];
        }
      }
      window.TkbDirectEditor.openModal(opts);
    });
  }

  function renderTkbLiveOverlay() {
    const wrapper = els.canvasWrapper;
    const canvas = els.previewCanvas;
    if (!wrapper || !canvas) return;
    ensureTkbHighlightToggleBtn();
    syncTkbHighlightToggleBtnUI();
    ensureTkbCanvasCellClickInteraction();

    let ov = document.getElementById('tkbLiveOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'tkbLiveOverlay';
      ov.className = 'tkb-live-overlay';
      ov.setAttribute('aria-hidden', 'true');
      wrapper.appendChild(ov);
    }

    const meta = canvas.__tkbLayoutMeta;
    const info = getExactLiveClockInfo();
    const effSt = getActiveTkbEffectiveStatus();
    if (effSt.isFuture || effSt.isPast || !isTkbHighlightTodayOn() || !meta || !meta.width || !meta.height || !info || info.isSunday || info.dayIdx < 0) {
      ov.innerHTML = '';
      ov.style.display = 'none';
      return;
    }

    const colRect = meta.dayColRects && meta.dayColRects[info.dayIdx];
    if (!colRect) {
      ov.innerHTML = '';
      ov.style.display = 'none';
      return;
    }

    const toPct = (v, tot) => `${((v / tot) * 100).toFixed(3)}%`;
    const parts = [];
    parts.push(
      `<div class="tkb-ov-col" style="left:${toPct(colRect.left, meta.width)};top:${toPct(colRect.top, meta.height)};width:${toPct(colRect.width, meta.width)};height:${toPct(colRect.height, meta.height)};">` +
        `<span class="tkb-ov-col-tag">HÔM NAY</span>` +
      `</div>`
    );

    if (info.isLive) {
      const cRect = meta.cellRects && meta.cellRects[`${info.sessIdx}|${info.periodIdx}|${info.dayIdx}`];
      if (cRect) {
        parts.push(
          `<div class="tkb-ov-cell is-live" style="left:${toPct(cRect.left, meta.width)};top:${toPct(cRect.top, meta.height)};width:${toPct(cRect.width, meta.width)};height:${toPct(cRect.height, meta.height)};"></div>`
        );
      }
    } else if (info.nextSlot) {
      const nRect = meta.cellRects && meta.cellRects[`${info.nextSlot.sessIdx}|${info.nextSlot.periodIdx}|${info.dayIdx}`];
      if (nRect) {
        parts.push(
          `<div class="tkb-ov-cell is-next" style="left:${toPct(nRect.left, meta.width)};top:${toPct(nRect.top, meta.height)};width:${toPct(nRect.width, meta.width)};height:${toPct(nRect.height, meta.height)};"></div>`
        );
      }
    }

    ov.innerHTML = parts.join('');
    ov.style.display = 'block';
  }

  function loadRecentEntities() {
    try {
      const raw = JSON.parse(localStorage.getItem(RECENT_ENTITIES_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((x) => x && x.type && x.name) : [];
    } catch (_) {
      return [];
    }
  }

  function recordRecentEntity(type, entity) {
    if (!entity || !entity.name) return;
    const rawDisp = entity.displayName || entity.name;
    const label = type === 'teacher' ? compactDutyTeacherName(rawDisp) : rawDisp;
    const list = loadRecentEntities().filter((x) => !(x.type === type && x.name === entity.name));
    list.unshift({ type, name: entity.name, label });
    try { localStorage.setItem(RECENT_ENTITIES_KEY, JSON.stringify(list.slice(0, 6))); } catch (_) {}
    renderRecentEntitiesBar();
  }

  function renderRecentEntitiesBar() {
    const toolbar = document.querySelector('#previewToolbar .studio-toolbar');
    if (!toolbar) return;
    let bar = document.getElementById('tkbRecentBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'tkbRecentBar';
      bar.className = 'tkb-recent-bar';
      toolbar.appendChild(bar);
    }
    const clsSet = new Set((state.classesList || []).map((x) => x.name));
    const teaSet = new Set((state.teachersList || []).map((x) => x.name));
    const valid = loadRecentEntities().filter((x) =>
      x.type === 'teacher' ? teaSet.has(x.name) : clsSet.has(x.name)
    ).slice(0, 4);

    if (valid.length < 2) {
      bar.classList.remove('has-items');
      bar.innerHTML = '';
      return;
    }

    bar.classList.add('has-items');
    bar.style.setProperty('--rec-cols', String(valid.length));
    bar.innerHTML =
      `<span class="tkb-recent-lbl" title="Xem gần đây">🕒</span>` +
      `<div class="tkb-recent-chips">${valid.map((it) => {
        const isAct = state.selectedType === it.type && state.selectedName === it.name;
        const ico = it.type === 'teacher' ? '👤' : '🏫';
        return `<button type="button" class="tkb-recent-chip${isAct ? ' active' : ''}" data-rec-type="${escapeHtmlText(it.type)}" data-rec-name="${escapeHtmlText(it.name)}">${ico} ${escapeHtmlText(it.label)}</button>`;
      }).join('')}</div>`;

    bar.querySelectorAll('.tkb-recent-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.recType === 'teacher' ? 'teacher' : 'class';
        const n = btn.dataset.recName;
        if (!n) return;
        state.activeTab = t;
        state.selectedType = t;
        state.selectedName = n;
        renderEntitySidebar();
        renderCurrentPreview();
      });
    });
  }

  function renderCurrentPreview() {
    const entity = getSelectedEntityObj();
    if (!entity) return;

    const rolePrefix = state.selectedType === 'class' ? 'Lớp' : 'GV';
    els.currentEntityLabel.textContent = `${rolePrefix}: ${entity.displayName || entity.name}`;
    if (els.singleExportSectionLabel) {
      els.singleExportSectionLabel.textContent =
        state.selectedType === 'class' ? 'Xuất riêng (Lớp đang xem)' : 'Xuất riêng (GV đang xem)';
    }
    if (els.quickExportSmasWrap) {
      els.quickExportSmasWrap.style.display = 'none';
    } else if (els.btnQuickExportSmasLbg) {
      els.btnQuickExportSmasLbg.style.display = state.selectedType === 'teacher' ? 'inline-flex' : 'none';
    }

    window.CanvasRenderer.renderTimetableToCanvas(
      els.previewCanvas,
      state.gridSpec,
      entity.timetable,
      Object.assign({}, state.settings, { showSubChangeTags: true })
    );

    applyCanvasZoom();
    renderTkbLiveOverlay();
    syncQuickApplySubToggleUI();
    recordRecentEntity(state.selectedType, entity);
  }

  function stepEntity(delta) {
    if (!state.fetData) return;
    const list = getFilteredTabItems();
    if (list.length === 0) return;

    let idx = list.findIndex(
      (it) => state.selectedType === state.activeTab && it.name === state.selectedName
    );
    if (idx < 0) idx = 0;
    else idx = (idx + delta + list.length) % list.length;

    state.selectedType = state.activeTab;
    state.selectedName = list[idx].name;
    renderEntitySidebar();
    renderCurrentPreview();

    const activeEl = els.entityListContainer.querySelector('.entity-item.active');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  }

  // ==================== SHORT -> LONG NAME MAPPING MODAL LOGIC ====================
  function getCategoryShortNamesList(cat) {
    const seen = new Set();
    const list = [];

    function pushUnique(name, fetLong) {
      const k = String(name || '').trim();
      if (!k || seen.has(k)) return;
      seen.add(k);
      list.push({ shortName: k, fetLongName: fetLong || '' });
    }

    if (state.fetData) {
      const fn = state.fetData.fetLongNames || {};
      if (cat === 'teachers') {
        state.fetData.teachers.forEach((t) =>
          pushUnique(t.name, fn.teachers ? fn.teachers.get(t.name) : '')
        );
      } else if (cat === 'subjects') {
        state.fetData.subjects.forEach((s) =>
          pushUnique(s.name, fn.subjects ? fn.subjects.get(s.name) : '')
        );
      } else if (cat === 'classes') {
        const levelKey = state.settings.studentLevel || 'auto';
        const rawSets = state.fetData.studentSets[levelKey] || state.fetData.studentSets.auto || [];
        rawSets.forEach((c) =>
          pushUnique(c.name, fn.classes ? fn.classes.get(c.name) : '')
        );
      }
    }

    // Also include any custom keys already in draft map
    const draftObj = (state.nmDraftMaps && state.nmDraftMaps[cat]) || {};
    Object.keys(draftObj).forEach((k) => pushUnique(k, ''));

    return list;
  }

  function openNameMapModal() {
    state.nmDraftMaps = {
      teachers: Object.assign({}, state.nameMaps.teachers),
      subjects: Object.assign({}, state.nameMaps.subjects),
      classes: Object.assign({}, state.nameMaps.classes)
    };
    state.nmSearchQuery = '';
    els.nmSearchInput.value = '';
    els.nmBulkBox.classList.remove('open');
    els.nmBulkTextarea.value = '';
    els.inpCustomShort.value = '';
    els.inpCustomLong.value = '';

    renderNameMapModalContent();
    els.nameMapModal.classList.add('visible');
  }

  function closeNameMapModal() {
    els.nameMapModal.classList.remove('visible');
  }

  function renderNameMapModalContent() {
    const cat = state.nmActiveCategory;
    els.nmTabTeachers.classList.toggle('active', cat === 'teachers');
    els.nmTabSubjects.classList.toggle('active', cat === 'subjects');
    els.nmTabClasses.classList.toggle('active', cat === 'classes');
    els.btnAutoSuggestSubjects.style.display = cat === 'subjects' ? 'inline-flex' : 'none';

    const tItems = getCategoryShortNamesList('teachers');
    const sItems = getCategoryShortNamesList('subjects');
    const cItems = getCategoryShortNamesList('classes');
    els.nmCountTeachers.textContent = String(tItems.length);
    els.nmCountSubjects.textContent = String(sItems.length);
    els.nmCountClasses.textContent = String(cItems.length);

    const activeItems =
      cat === 'teachers' ? tItems : cat === 'subjects' ? sItems : cItems;
    const draftCatObj = state.nmDraftMaps[cat];

    const q = state.nmSearchQuery.trim().toLowerCase();
    const qNoAcc = stripAccents(q);
    const filtered = !q
      ? activeItems
      : activeItems.filter((it) => {
          const curVal = draftCatObj[it.shortName] || '';
          return (
            stripAccents(it.shortName).includes(qNoAcc) ||
            stripAccents(curVal).includes(qNoAcc) ||
            stripAccents(it.fetLongName).includes(qNoAcc)
          );
        });

    els.nmRowsContainer.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding: 28px 12px; text-align: center; color: #64748b; font-size: 13px;';
      empty.textContent = activeItems.length === 0
        ? 'Chưa có danh sách từ file FET. Bạn có thể mở file .fet trước hoặc thêm cặp quy đổi thủ công ở thanh bên dưới.'
        : 'Không tìm thấy mục nào khớp từ khóa.';
      els.nmRowsContainer.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((it) => {
      const row = document.createElement('div');
      row.className = 'nm-row';

      const leftCell = document.createElement('div');
      leftCell.className = 'nm-short-cell';

      const codeSpan = document.createElement('span');
      codeSpan.className = 'nm-short-code';
      codeSpan.textContent = it.shortName;
      codeSpan.title = it.shortName;
      leftCell.appendChild(codeSpan);

      if (it.fetLongName) {
        const hint = document.createElement('span');
        hint.className = 'nm-fet-hint';
        hint.textContent = `FET sẵn có: ${it.fetLongName}`;
        leftCell.appendChild(hint);
      }

      const arrow = document.createElement('span');
      arrow.className = 'nm-arrow';
      arrow.textContent = '→';

      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'nm-long-input';
      inp.value = draftCatObj[it.shortName] || '';
      inp.placeholder = it.fetLongName
        ? `Mặc định theo FET: ${it.fetLongName}`
        : `Nhập tên dài cho "${it.shortName}"...`;
      inp.addEventListener('input', () => {
        const v = inp.value;
        if (v.trim()) {
          draftCatObj[it.shortName] = v;
        } else {
          delete draftCatObj[it.shortName];
        }
      });

      row.appendChild(leftCell);
      row.appendChild(arrow);
      row.appendChild(inp);
      frag.appendChild(row);
    });

    els.nmRowsContainer.appendChild(frag);
  }

  function handleAutoSuggestSubjects() {
    const sItems = getCategoryShortNamesList('subjects');
    const draftSubj = state.nmDraftMaps.subjects;
    let filledCount = 0;

    sItems.forEach((it) => {
      if (draftSubj[it.shortName] && draftSubj[it.shortName].trim()) return;
      const normKey = stripAccents(it.shortName).replace(/[\s._-]+/g, '');
      const exactKey = it.shortName.trim().toLowerCase().replace(/\s+/g, '');
      const suggestion = COMMON_VN_SUBJECTS[exactKey] || COMMON_VN_SUBJECTS[normKey];
      if (suggestion && suggestion !== it.shortName) {
        draftSubj[it.shortName] = suggestion;
        filledCount++;
      }
    });

    renderNameMapModalContent();
    showToast(
      filledCount > 0
        ? `Đã tự động điền gợi ý cho ${filledCount} môn học viết tắt!`
        : 'Không phát hiện thêm tên môn viết tắt nào cần gợi ý.'
    );
  }

  function handleApplyBulkPaste() {
    const raw = els.nmBulkTextarea.value || '';
    const lines = raw.split(/\r?\n/);
    const draftObj = state.nmDraftMaps[state.nmActiveCategory];
    let applied = 0;

    lines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let parts = null;
      if (trimmed.includes('\t')) {
        parts = trimmed.split('\t');
      } else if (trimmed.includes('->')) {
        parts = trimmed.split('->');
      } else if (trimmed.includes('→')) {
        parts = trimmed.split('→');
      } else if (trimmed.includes('=')) {
        parts = trimmed.split('=');
      } else if (trimmed.includes(':')) {
        parts = trimmed.split(':');
      } else if (trimmed.includes(';')) {
        parts = trimmed.split(';');
      }

      if (parts && parts.length >= 2) {
        const shortK = parts[0].trim();
        const longV = parts.slice(1).join(' ').trim();
        if (shortK && longV) {
          draftObj[shortK] = longV;
          applied++;
        }
      }
    });

    if (applied > 0) {
      els.nmBulkBox.classList.remove('open');
      els.nmBulkTextarea.value = '';
      renderNameMapModalContent();
      showToast(`Đã nhận thành công ${applied} dòng quy đổi tên!`);
    } else {
      showAppAlertModal('Chưa nhận diện được cặp tên nào. Hãy dán mỗi dòng theo dạng: Tên_ngắn [Phím Tab hoặc dấu =] Tên_dài');
    }
  }

  function saveNameMapModal() {
    // Clean whitespace values
    ['teachers', 'subjects', 'classes'].forEach((cat) => {
      const cleaned = {};
      const src = state.nmDraftMaps[cat] || {};
      Object.keys(src).forEach((k) => {
        if (src[k] && String(src[k]).trim()) {
          cleaned[k.trim()] = String(src[k]).trim();
        }
      });
      state.nameMaps[cat] = cleaned;
    });

    state.settings.useLongNames = true;
    els.chkUseLongNames.checked = true;
    persistSettings();
    persistNameMaps();
    closeNameMapModal();
    updateNameMapSummaryUI();

    if (state.fetData) {
      rebuildAllSchedules(true, { preserveMainTab: true });
      if (typeof renderSideSettingsPreview === 'function') renderSideSettingsPreview(false);
    }
    showToast('Đã lưu và áp dụng bảng quy đổi Tên ngắn → Tên dài!');
  }

  function loadFetXmlString(xmlString, fileName, opts) {
    const parsed = window.FETParser.parseFetXml(xmlString);
    state.fetData = parsed;
    state.rawFetXml = xmlString || '';
    state.loadedFileName = fileName || 'thoi_khoa_bieu.fet';
    if (window.TkbDirectEditor && typeof window.TkbDirectEditor.resetSessionState === 'function') {
      window.TkbDirectEditor.resetSessionState();
    }

    if (parsed.institutionName) {
      state.settings.schoolName = parsed.institutionName;
      els.inpSchoolName.value = parsed.institutionName;
      persistSettings();
    }

    state.selectedName = '';
    rebuildAllSchedules(false, opts && opts.preserveMainTab ? { preserveMainTab: true } : undefined);
    const virtualNote = state.hiddenVirtualCount > 0 ? ` • Đã ẩn ${state.hiddenVirtualCount} tiết ảo` : '';
    const unusualNote = state.unusualNamesList && state.unusualNamesList.length > 0
      ? ` • ⚠️ ${state.unusualNamesList.length} môn/GV có kí tự bất thường`
      : '';
    const isMobileAutoLoad = typeof window !== 'undefined' && window.innerWidth <= 900
      && ((typeof performance !== 'undefined' && performance.now() < 8000) || (opts && opts.preserveMainTab));
    if ((!opts || !opts.silent) && !isMobileAutoLoad) {
      showToast(`Đã nạp: ${state.classesList.length} Lớp học & ${state.teachersList.length} Giáo viên${virtualNote}${unusualNote}`);
    }
  }

  function buildGridOptionsForMerge() {
    return {
      sessionMode: state.settings.sessionMode || 'auto',
      morningPeriodCount: state.settings.morningPeriodCount || 5,
      alwaysShowTwoSessions: state.settings.alwaysShowTwoSessions,
      emptyAfternoonPeriods: state.settings.morningPeriodCount || 5,
      renumberAfternoon: state.settings.renumberAfternoon,
      weekdayFormat: state.settings.weekdayFormat,
      customWeekdays: state.settings.customWeekdays || 'Thứ Hai, Thứ Ba, Thứ Tư, Thứ Năm, Thứ Sáu, Thứ Bảy, Chủ Nhật'
    };
  }

  function cloneFetDataForMerge(src) {
    if (!src || !window.SessionStore) return src;
    return window.SessionStore.deserializeFetData(JSON.parse(JSON.stringify(window.SessionStore.serializeFetData(src))));
  }

  function mergeFetDataWithOptions(baseDataOrig, incomingData, options) {
    const opts = Object.assign({ mode: 'fill_empty', avoidTeacherConflict: true, dryRun: false }, options || {});
    const baseData = opts.dryRun ? cloneFetDataForMerge(baseDataOrig) : cloneFetDataForMerge(baseDataOrig);
    const gridOpts = buildGridOptionsForMerge();
    const baseGrid = window.FETParser.buildGridSpec(baseData, gridOpts);
    const incGrid = window.FETParser.buildGridSpec(incomingData, gridOpts);

    // Build reverse map from canonical cell (colIdx|sessIdx|rowIdx) -> { dayName, hourName } in baseData
    const baseCellToDayHour = new Map();
    baseGrid.slotLookup.forEach((slotInfo, key) => {
      const sep = String(key).includes(':') ? ':' : '|';
      const [dIdxStr, hIdxStr] = String(key).split(sep);
      const dObj = baseData.days[Number(dIdxStr)];
      const hObj = baseData.hours[Number(hIdxStr)];
      if (dObj && hObj) {
        const sIdx = slotInfo.sessionIdx != null ? slotInfo.sessionIdx : (slotInfo.sessIdx || 0);
        const ck = `${slotInfo.colIdx}|${sIdx}|${slotInfo.rowIdx}`;
        if (!baseCellToDayHour.has(ck)) baseCellToDayHour.set(ck, { dayName: dObj.name, hourName: hObj.name });
      }
    });

    const getCellKeysForPlacement = (gridSpec, p, duration) => {
      if (!p) return [];
      const dIdx = gridSpec.dayIndexByName.get(p.dayName);
      const hIdx = gridSpec.hourIndexByName.get(p.hourName);
      if (dIdx === undefined || hIdx === undefined) return [];
      const out = [];
      const dur = Math.max(1, Number(duration) || 1);
      for (let d = 0; d < dur; d++) {
        const info = gridSpec.slotLookup.get(`${dIdx}:${hIdx + d}`) || gridSpec.slotLookup.get(`${dIdx}|${hIdx + d}`);
        if (info) {
          const sIdx = info.sessionIdx != null ? info.sessionIdx : (info.sessIdx || 0);
          out.push(`${info.colIdx}|${sIdx}|${info.rowIdx}`);
        }
      }
      return out;
    };

    const resolveGridColLabels = (g) => {
      if (g && Array.isArray(g.columns) && g.columns.length) return g.columns.map((c, i) => (c && (c.label || c.name)) || `Thứ ${i + 2}`);
      if (g && Array.isArray(g.colLabels) && g.colLabels.length) return g.colLabels;
      return null;
    };
    const baseColLabels = resolveGridColLabels(baseGrid);
    const incColLabels = resolveGridColLabels(incGrid);

    // Index existing baseData placements by class+cell and teacher+cell
    const classOcc = new Map(); // "cls||ck" -> Set(actId)
    const teacherOcc = new Map(); // "tea||ck" -> Set(actId)
    const addOcc = (act) => {
      const p = baseData.placements.get(act.id);
      if (!p) return;
      const cks = getCellKeysForPlacement(baseGrid, p, act.duration);
      (act.students || []).forEach((cls) => {
        cks.forEach((ck) => {
          const k = `${cls}||${ck}`;
          if (!classOcc.has(k)) classOcc.set(k, new Set());
          classOcc.get(k).add(act.id);
        });
      });
      (act.teachers || []).forEach((tea) => {
        cks.forEach((ck) => {
          const k = `${tea}||${ck}`;
          if (!teacherOcc.has(k)) teacherOcc.set(k, new Set());
          teacherOcc.get(k).add(act.id);
        });
      });
    };
    const removeOcc = (act) => {
      const p = baseData.placements.get(act.id);
      if (!p) return;
      const cks = getCellKeysForPlacement(baseGrid, p, act.duration);
      (act.students || []).forEach((cls) => {
        cks.forEach((ck) => {
          const s = classOcc.get(`${cls}||${ck}`);
          if (s) s.delete(act.id);
        });
      });
      (act.teachers || []).forEach((tea) => {
        cks.forEach((ck) => {
          const s = teacherOcc.get(`${tea}||${ck}`);
          if (s) s.delete(act.id);
        });
      });
    };

    baseData.activities.forEach((act) => {
      if (act.active !== false && baseData.placements.has(act.id)) addOcc(act);
    });

    // Generate unique new IDs
    let maxIdNum = 100000;
    baseData.activities.forEach((a) => {
      const n = parseInt(a.id, 10);
      if (Number.isFinite(n) && n >= maxIdNum) maxIdNum = n + 1;
    });

    const stats = {
      incomingScheduled: 0,
      added: 0,
      skippedOccupied: 0,
      overwritten: 0,
      unchanged: 0,
      skippedTeacherConflict: 0,
      excluded: 0,
      totalActionable: 0
    };
    const diffItems = [];
    const excludedSet = opts.excludedActIds instanceof Set ? opts.excludedActIds : null;
    const normSig = (act) => {
      const sub = String((act && act.subject) || '').replace(/\s+/g, ' ').trim().toLowerCase();
      const teas = ((act && act.teachers) || []).map((t) => String(t).replace(/\s+/g, ' ').trim().toLowerCase()).sort().join('|');
      const stus = ((act && act.students) || []).map((s) => String(s).replace(/\s+/g, ' ').trim().toLowerCase()).sort().join('|');
      return `${sub}||${teas}||${stus}`;
    };
    const fmtActLabel = (act) => {
      if (!act) return '';
      const sub = String(act.subject || '').trim();
      const teas = Array.isArray(act.teachers) && act.teachers.length ? act.teachers.join(', ') : '';
      return teas ? `${sub} (${teas})` : sub;
    };
    const formatCkLabel = (ck, fallbackDay, fallbackHour) => {
      const parts = String(ck || '').split('|').map(Number);
      const colIdx = parts[0];
      const sessIdx = parts[1];
      const rowIdx = parts[2];
      const dLabel = (baseColLabels && baseColLabels[colIdx]) || (incColLabels && incColLabels[colIdx]) || fallbackDay || `Thứ ${colIdx + 2}`;
      const sLabel = sessIdx === 1 ? 'Chiều' : 'Sáng';
      const pNum = Number.isFinite(rowIdx) ? (rowIdx + 1) : fallbackHour;
      return `${sLabel} ${dLabel} - Tiết ${pNum}`;
    };

    const removedActIds = new Set();
    const addedActivities = [];

    incomingData.activities.forEach((incAct) => {
      if (incAct.active === false) return;
      const incP = incomingData.placements.get(incAct.id);
      if (!incP) return;
      stats.incomingScheduled++;

      const cks = getCellKeysForPlacement(incGrid, incP, incAct.duration);
      if (!cks.length) return;

      // Determine target dayName/hourName in baseData
      const mappedStart = baseCellToDayHour.get(cks[0]);
      let targetDayName = mappedStart ? mappedStart.dayName : incP.dayName;
      let targetHourName = mappedStart ? mappedStart.hourName : incP.hourName;

      // Collect overlapping existing base activities on same class+cell
      const overlapClassIds = new Set();
      (incAct.students || []).forEach((cls) => {
        cks.forEach((ck) => {
          const set = classOcc.get(`${cls}||${ck}`);
          if (set) set.forEach((aid) => { if (!removedActIds.has(aid)) overlapClassIds.add(aid); });
        });
      });

      const oldActsList = Array.from(overlapClassIds).map((aid) => baseData.activitiesMap.get(aid)).filter(Boolean);
      const oldLabelStr = oldActsList.map(fmtActLabel).filter(Boolean).join(' / ');
      const newLabelStr = fmtActLabel(incAct);
      const timeLabel = formatCkLabel(cks[0], targetDayName, targetHourName);
      const actKey = String(incAct.id);
      const isExcluded = Boolean(excludedSet && excludedSet.has(actKey));
      const pushDiff = (type, actionable, conflictDetail) => {
        if (!opts.collectDiff) return;
        diffItems.push({
          actId: actKey,
          classes: (incAct.students || []).slice(),
          clsLabel: (incAct.students || []).join(', ') || '(Chưa rõ lớp)',
          teachers: (incAct.teachers || []).slice(),
          subject: incAct.subject || '',
          oldVal: oldLabelStr,
          newVal: newLabelStr,
          cks: cks.slice(),
          timeLabel,
          type,
          actionable: Boolean(actionable),
          excluded: Boolean(actionable && isExcluded),
          conflictDetail: conflictDetail || ''
        });
      };

      // Exact same activity already at the same slot -> unchanged
      if (overlapClassIds.size === 1 && oldActsList.length === 1 && normSig(oldActsList[0]) === normSig(incAct)) {
        stats.unchanged++;
        pushDiff('unchanged', false);
        return;
      }

      if (opts.mode === 'fill_empty' && overlapClassIds.size > 0) {
        stats.skippedOccupied++;
        pushDiff('skipped_occupied', false);
        return;
      }

      // Check teacher conflict (excluding activities that will be overwritten in overwrite_overlap mode)
      if (opts.avoidTeacherConflict) {
        let hasTeaConflict = false;
        const conflictNotes = [];
        (incAct.teachers || []).forEach((tea) => {
          cks.forEach((ck) => {
            const set = teacherOcc.get(`${tea}||${ck}`);
            if (set) {
              set.forEach((aid) => {
                if (removedActIds.has(aid)) return;
                if (opts.mode === 'overwrite_overlap' && overlapClassIds.has(aid)) return;
                hasTeaConflict = true;
                const ca = baseData.activitiesMap.get(aid);
                if (ca) conflictNotes.push(`${tea} đang dạy ${(ca.students || []).join(',')} (${ca.subject || ''})`);
              });
            }
          });
        });
        if (hasTeaConflict) {
          stats.skippedTeacherConflict++;
          pushDiff('teacher_conflict', false, Array.from(new Set(conflictNotes)).join('; '));
          return;
        }
      }

      const willOverwrite = opts.mode === 'overwrite_overlap' && overlapClassIds.size > 0;
      stats.totalActionable++;
      if (isExcluded) {
        stats.excluded++;
        pushDiff(willOverwrite ? 'overwritten' : 'added', true);
        return;
      }

      if (willOverwrite) {
        overlapClassIds.forEach((aid) => {
          const oldAct = baseData.activitiesMap.get(aid);
          if (!oldAct) return;
          const incStuSet = new Set(incAct.students || []);
          const remainStu = (oldAct.students || []).filter((st) => !incStuSet.has(st));
          removeOcc(oldAct);
          if (remainStu.length === 0) {
            removedActIds.add(aid);
            baseData.placements.delete(aid);
            baseData.roomPlacements.delete(aid);
            stats.overwritten++;
          } else {
            oldAct.students = remainStu;
            addOcc(oldAct);
            stats.overwritten++;
          }
        });
      }

      // Ensure day/hour exist in baseData if incoming brought new sessions (e.g. afternoon)
      if (!baseData.days.some((d) => d.name === targetDayName)) {
        const incD = incomingData.days.find((d) => d.name === targetDayName);
        baseData.days.push(incD ? { ...incD } : { name: targetDayName, longName: targetDayName });
      }
      if (!baseData.hours.some((h) => h.name === targetHourName)) {
        const incH = incomingData.hours.find((h) => h.name === targetHourName);
        baseData.hours.push(incH ? { ...incH } : { name: targetHourName, longName: targetHourName });
      }

      const newId = String(maxIdNum++);
      const clonedAct = Object.assign({}, incAct, {
        id: newId,
        teachers: Array.isArray(incAct.teachers) ? incAct.teachers.slice() : [],
        students: Array.isArray(incAct.students) ? incAct.students.slice() : []
      });
      const newPlacement = Object.assign({}, incP, { dayName: targetDayName, hourName: targetHourName });
      baseData.activitiesMap.set(newId, clonedAct);
      baseData.placements.set(newId, newPlacement);
      if (incomingData.roomPlacements && incomingData.roomPlacements.has(incAct.id)) {
        baseData.roomPlacements.set(newId, incomingData.roomPlacements.get(incAct.id));
      }
      addedActivities.push(clonedAct);
      // Mark newly added in occupancy maps to prevent self-conflict within same incoming file
      (clonedAct.students || []).forEach((cls) => {
        cks.forEach((ck) => {
          const k = `${cls}||${ck}`;
          if (!classOcc.has(k)) classOcc.set(k, new Set());
          classOcc.get(k).add(newId);
        });
      });
      (clonedAct.teachers || []).forEach((tea) => {
        cks.forEach((ck) => {
          const k = `${tea}||${ck}`;
          if (!teacherOcc.has(k)) teacherOcc.set(k, new Set());
          teacherOcc.get(k).add(newId);
        });
      });
      if (!willOverwrite) stats.added++;
      pushDiff(willOverwrite ? 'overwritten' : 'added', true);
    });

    if (opts.dryRun) {
      let baseCellsByClass = null;
      let morningRows = 5;
      let afternoonRows = 5;
      if (opts.collectDiff) {
        const parseCkParts = (ck) => {
          const p = String(ck || '').split('|').map(Number);
          return { col: Number.isFinite(p[0]) ? p[0] : 99, sess: Number.isFinite(p[1]) ? p[1] : 0, row: Number.isFinite(p[2]) ? p[2] : 99 };
        };
        diffItems.forEach((it) => {
          const p0 = parseCkParts(it.cks && it.cks[0]);
          it.colIdx = p0.col;
          it.sessIdx = p0.sess;
          it.rowIdx = p0.row;
          if (p0.sess === 0 && p0.row + 1 > morningRows) morningRows = p0.row + 1;
          if (p0.sess === 1 && p0.row + 1 > afternoonRows) afternoonRows = p0.row + 1;
        });
        diffItems.sort((a, b) => {
          const c = String(a.clsLabel || '').localeCompare(String(b.clsLabel || ''), 'vi', { numeric: true });
          if (c !== 0) return c;
          if (a.sessIdx !== b.sessIdx) return a.sessIdx - b.sessIdx;
          if (a.colIdx !== b.colIdx) return a.colIdx - b.colIdx;
          return a.rowIdx - b.rowIdx;
        });
        baseCellsByClass = new Map();
        baseDataOrig.activities.forEach((act) => {
          if (act.active === false) return;
          const p = baseDataOrig.placements.get(act.id);
          if (!p) return;
          const cks = getCellKeysForPlacement(baseGrid, p, act.duration);
          const lbl = fmtActLabel(act);
          (act.students || []).forEach((cls) => {
            if (!baseCellsByClass.has(cls)) baseCellsByClass.set(cls, new Map());
            const m = baseCellsByClass.get(cls);
            cks.forEach((ck) => {
              const pr = parseCkParts(ck);
              if (pr.sess === 0 && pr.row + 1 > morningRows) morningRows = pr.row + 1;
              if (pr.sess === 1 && pr.row + 1 > afternoonRows) afternoonRows = pr.row + 1;
              m.set(ck, m.has(ck) ? `${m.get(ck)} / ${lbl}` : lbl);
            });
          });
        });
        if (baseGrid && Array.isArray(baseGrid.sessions)) {
          if (baseGrid.sessions[0] && baseGrid.sessions[0].rows) morningRows = Math.max(morningRows, baseGrid.sessions[0].rows.length);
          if (baseGrid.sessions[1] && baseGrid.sessions[1].rows) afternoonRows = Math.max(afternoonRows, baseGrid.sessions[1].rows.length);
        }
      }
      return { mergedData: null, stats, diffItems, baseCellsByClass, morningRows, afternoonRows, colLabels: baseColLabels || incColLabels || ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'] };
    }

    baseData.activities = baseData.activities
      .filter((a) => !removedActIds.has(a.id))
      .concat(addedActivities);
    removedActIds.forEach((aid) => baseData.activitiesMap.delete(aid));

    // Merge metadata lists (subjects, teachers, studentSets, maps, longNames)
    const mergeByName = (arrA, arrB) => {
      const seen = new Set((arrA || []).map((x) => x.name));
      (arrB || []).forEach((x) => {
        if (x && x.name && !seen.has(x.name)) {
          seen.add(x.name);
          arrA.push({ ...x });
        }
      });
    };
    mergeByName(baseData.subjects, incomingData.subjects);
    mergeByName(baseData.teachers, incomingData.teachers);
    if (baseData.studentSets && incomingData.studentSets) {
      ['auto', 'groups', 'years', 'subgroups'].forEach((k) => {
        if (Array.isArray(baseData.studentSets[k]) && Array.isArray(incomingData.studentSets[k])) {
          mergeByName(baseData.studentSets[k], incomingData.studentSets[k]);
        }
      });
    }
    if (incomingData.ancestorsMap instanceof Map) {
      incomingData.ancestorsMap.forEach((setVal, k) => {
        if (!baseData.ancestorsMap.has(k)) baseData.ancestorsMap.set(k, new Set(setVal));
        else setVal.forEach((v) => baseData.ancestorsMap.get(k).add(v));
      });
    }
    if (incomingData.descendantsMap instanceof Map) {
      incomingData.descendantsMap.forEach((setVal, k) => {
        if (!baseData.descendantsMap.has(k)) baseData.descendantsMap.set(k, new Set(setVal));
        else setVal.forEach((v) => baseData.descendantsMap.get(k).add(v));
      });
    }
    if (baseData.fetLongNames && incomingData.fetLongNames) {
      ['teachers', 'subjects', 'classes', 'rooms'].forEach((k) => {
        const bm = baseData.fetLongNames[k];
        const im = incomingData.fetLongNames[k];
        if (bm instanceof Map && im instanceof Map) {
          im.forEach((v, mk) => { if (!bm.has(mk)) bm.set(mk, v); });
        }
      });
    }
    const activeActs = baseData.activities.filter((a) => a.active !== false);
    baseData.stats = {
      totalActivities: activeActs.length,
      scheduledActivities: activeActs.filter((a) => baseData.placements.has(a.id)).length
    };
    return { mergedData: baseData, stats };
  }

  function refreshVisibleAuxTabsAfterTkbChange() {
    try {
      if (els.freeTeachersSection && els.freeTeachersSection.style.display !== 'none') {
        populateFreeTeacherFilters();
        populateGroupFreeFilters();
        renderGroupFreeResult();
        renderFreeTeachers();
      }
      if (els.auditDutySection && els.auditDutySection.style.display !== 'none') {
        populateDutyFilters();
        renderDutyTable();
        renderAuditReport();
        renderTeachingLoadTable();
        populateLbgTeacherSelect();
        populateRoomFilters();
        renderRoomLookup();
        renderWeeklyDutyTable();
        populateSwap11Filters();
        renderDailyLoadDistTable();
        renderSubBalanceTable();
      }
    } catch (_) {}
  }

  async function findMatchingSessionsForImport(effDate, fileName) {
    const allSessions = (window.SessionStore && typeof window.SessionStore.listSessions === 'function')
      ? await window.SessionStore.listSessions()
      : (state.savedSessions || []);
    const cleanEff = String(effDate || '').trim();
    const normBase = (fn) => String(fn || '')
      .replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '')
      .replace(/_data_and_timetable$/i, '')
      .replace(/\(\s*(?:Từ|Áp dụng(?:\s*từ)?)\s+\d{1,2}\/\d{1,2}\/\d{4}\s*\)/gi, '')
      .trim()
      .toLowerCase();
    const targetBase = normBase(fileName);
    const sameDateSessions = cleanEff
      ? allSessions.filter((s) => s && String(s.effectiveDate || '').trim() === cleanEff)
      : [];
    const sameDateIds = new Set(sameDateSessions.map((s) => s.id));
    const sameFileSessions = targetBase
      ? allSessions.filter((s) => s && !sameDateIds.has(s.id) && (normBase(s.sourceFileName) === targetBase || normBase(s.name) === targetBase))
      : [];
    const defaultOverwriteId = (sameDateSessions[0] && sameDateSessions[0].id)
      || (sameFileSessions[0] && sameFileSessions[0].id)
      || (state.activeSessionId && allSessions.some((s) => s.id === state.activeSessionId) ? state.activeSessionId : '')
      || (allSessions[0] && allSessions[0].id)
      || '';
    return { allSessions, sameDateSessions, sameFileSessions, defaultOverwriteId };
  }

  function confirmSessionOverwrite(targetSess, meta) {
    return new Promise((resolve) => {
      const old = document.getElementById('tkbOverwriteConfirmBackdrop');
      if (old) old.remove();

      const procUsage = (window.ProctoringManager && typeof window.ProctoringManager.getSessionUsageInfo === 'function')
        ? window.ProctoringManager.getSessionUsageInfo(targetSess.id)
        : { waveNames: [], slotCount: 0, assignedSlotCount: 0 };
      const zaloStats = (window.SenderAssistant && typeof window.SenderAssistant.getSentStatsForSession === 'function')
        ? window.SenderAssistant.getSentStatsForSession(targetSess.id)
        : { total: 0, classCount: 0, teacherCount: 0 };

      let hasMergedOv = false;
      try {
        const rawOv = localStorage.getItem(MERGED_OVERRIDES_STORAGE_KEY);
        if (rawOv && targetSess.sourceFileName) {
          const parsedOv = JSON.parse(rawOv);
          if (parsedOv && parsedOv[targetSess.sourceFileName] && Object.keys(parsedOv[targetSess.sourceFileName]).length > 0) {
            hasMergedOv = true;
          }
        }
      } catch (_) {}

      const newEff = String((meta && meta.effectiveDate) || '').trim();
      const newFile = String((meta && meta.fileName) || '').trim();
      const newClsCount = (meta && meta.classCount) || 0;
      const newTeaCount = (meta && meta.teacherCount) || 0;
      const isMergeUpdate = Boolean(meta && meta.isMergeUpdate);
      const allowEditEff = Boolean(meta && meta.allowEditEffectiveDate);
      const oldUpdatedStr = targetSess.updatedAt
        ? new Date(targetSess.updatedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })
        : (targetSess.createdAt || '—');

      const procLine = (procUsage.slotCount > 0 || procUsage.waveNames.length > 0)
        ? `<li style="color:#92400e;"><strong>📝 Tab 6 (Coi thi):</strong> Đang gắn với <strong>${procUsage.waveNames.length} đợt / ${procUsage.slotCount} ca thi</strong>${procUsage.assignedSlotCount > 0 ? ` (<strong>${procUsage.assignedSlotCount} ca đã xếp lịch</strong>)` : ''}. Giữ nguyên mã phiên nên <strong>không gãy liên kết</strong> và sẽ <strong>tự quét cảnh báo nếu có GV bị trùng tiết dạy mới</strong>!</li>`
        : `<li><strong>📝 Tab 6 (Coi thi):</strong> Tự động làm mới danh sách &amp; bộ nhớ đệm phiên TKB.</li>`;

      const zaloLine = zaloStats.total > 0
        ? `<li style="color:#92400e;"><strong>💬 Tab 7 (Gửi Zalo PC):</strong> Phiên cũ đã đánh dấu gửi <strong>${zaloStats.total} mục</strong> (${zaloStats.classCount} lớp, ${zaloStats.teacherCount} GV). Nên tích xóa dấu cũ bên dưới để gửi lại bản mới không bị sót.</li>`
        : `<li><strong>💬 Tab 7 &amp; 8 (Zalo / Email):</strong> Tự động đồng bộ TKB &amp; ngày áp dụng mới (phiên cũ chưa đánh dấu gửi ai).</li>`;

      const mergedOvLine = (hasMergedOv && !isMergeUpdate && newFile && newFile !== targetSess.sourceFileName)
        ? `<li style="color:#047857;"><strong>🔀 Sửa tiết ghép:</strong> Tự động bảo lưu &amp; kế thừa toàn bộ cấu hình sửa tên tiết ghép từ file cũ sang file mới (theo cả ID lẫn chữ ký Lớp + Môn + GV).</li>`
        : '';

      const bd = document.createElement('div');
      bd.id = 'tkbOverwriteConfirmBackdrop';
      bd.style.cssText = 'position:fixed;inset:0;z-index:10160;background:rgba(15,23,42,0.62);display:flex;align-items:center;justify-content:center;padding:16px;';
      bd.innerHTML = `
        <div style="background:#fff;border-radius:14px;width:min(600px,96vw);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,0.38);">
          <div style="padding:12px 16px;background:linear-gradient(90deg,#b45309,#ea580c);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <strong style="font-size:15px;">⚠️ Xác nhận Lưu đè Phiên Thời khóa biểu</strong>
            <button type="button" id="btnCloseOwConfirmX" style="background:rgba(255,255,255,0.2);border:none;color:#fff;width:28px;height:28px;border-radius:7px;font-size:15px;cursor:pointer;">✕</button>
          </div>
          <div style="padding:14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;font-size:12.5px;color:#0f172a;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div style="padding:9px 10px;border-radius:9px;background:#fef2f2;border:1px solid #fecaca;">
                <div style="font-size:11px;font-weight:700;color:#b91c1c;text-transform:uppercase;margin-bottom:3px;">Phiên cũ sẽ bị ghi đè</div>
                <div style="font-weight:700;color:#7f1d1d;word-break:break-word;">${escapeHtmlText(targetSess.name || targetSess.sourceFileName || 'Phiên TKB')}</div>
                <div style="font-size:11.5px;color:#991b1b;margin-top:3px;">
                  ${targetSess.classCount || 0} lớp • ${targetSess.teacherCount || 0} GV<br/>
                  Áp dụng: <strong>${escapeHtmlText(targetSess.effectiveDate || '(Trống)')}</strong><br/>
                  Cập nhật: ${escapeHtmlText(oldUpdatedStr)}
                </div>
              </div>
              <div style="padding:9px 10px;border-radius:9px;background:#ecfdf5;border:1px solid #a7f3d0;">
                <div style="font-size:11px;font-weight:700;color:#047857;text-transform:uppercase;margin-bottom:3px;">Dữ liệu mới thay thế</div>
                <div style="font-weight:700;color:#065f46;word-break:break-word;">${escapeHtmlText(newFile || 'TKB mới')}</div>
                <div style="font-size:11.5px;color:#065f46;margin-top:3px;">
                  ${newClsCount ? `${newClsCount} lớp • ${newTeaCount} GV<br/>` : ''}
                  ${allowEditEff ? `
                    <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:3px 0;">
                      <span>Áp dụng:</span>
                      <input type="text" id="inpOwConfirmEffDate" value="${escapeHtmlText(newEff)}" placeholder="dd/mm/yyyy" style="width:118px;padding:2px 6px;border:1.5px solid #10b981;border-radius:5px;font-weight:700;font-size:11.5px;background:#fff;color:#0f172a;" />
                    </div>
                    <div id="owConfirmMondayWarn" style="display:none;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding:4px 6px;margin:3px 0;border-radius:6px;background:#fffbeb;border:1px solid #fcd34d;font-size:11px;"></div>
                  ` : `Áp dụng: <strong>${escapeHtmlText(newEff || '(Trống)')}</strong><br/>`}
                  Chế độ: <strong>${isMergeUpdate ? 'Cập nhật gộp tiết vào phiên' : 'Ghi đè toàn bộ phiên'}</strong>
                </div>
              </div>
            </div>

            <div style="padding:10px 12px;border-radius:9px;background:#fffbeb;border:1px solid #fde68a;">
              <div style="font-weight:700;color:#92400e;margin-bottom:5px;">🔄 Tự động đồng bộ &amp; Cảnh báo tác động:</div>
              <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px;line-height:1.45;color:#334155;">
                <li><strong>🛡️ Tự sao lưu 1 lớp an toàn:</strong> Phiên cũ được giữ lại làm bản dự phòng — có thể bấm nút <strong>↩️ Khôi phục bản cũ</strong> trên thẻ phiên ở Tab 1 nếu cần hoàn tác.</li>
                <li><strong>📋 Tab 2, 3, 4 &amp; Tab 5 (Dạy thay):</strong> Tự động cập nhật ảnh/Excel, lịch dự giờ, trực ban và đồng bộ lại lưới TKB sang Tab 5 Dạy thay.</li>
                ${procLine}
                ${zaloLine}
                ${mergedOvLine}
              </ul>
            </div>

            <div style="display:flex;flex-direction:column;gap:6px;padding:9px 11px;border-radius:9px;background:#f8fafc;border:1px solid #e2e8f0;">
              ${zaloStats.total > 0 ? `
                <label style="display:flex;align-items:center;gap:7px;cursor:pointer;font-weight:700;color:#0f172a;">
                  <input type="checkbox" id="chkOwResetZalo" checked style="accent-color:#ea580c;" />
                  Xóa dấu "Đã gửi Zalo" cũ (${zaloStats.total} mục) để gửi lại bản TKB mới
                </label>
              ` : ''}
              ${!isMergeUpdate ? `
                <label style="display:flex;align-items:center;gap:7px;cursor:pointer;font-weight:700;color:#0f172a;">
                  <input type="checkbox" id="chkOwAdoptNewName" style="accent-color:#2563eb;" />
                  Đổi tên phiên theo tên file mới (bỏ tích để giữ tên phiên cũ và chỉ cập nhật ngày áp dụng)
                </label>
              ` : ''}
            </div>
          </div>
          <div style="padding:10px 16px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-sm btn-ghost" id="btnCancelOwConfirm">Hủy bỏ</button>
            <button type="button" class="btn btn-sm btn-primary" id="btnOkOwConfirm" style="background:#ea580c;border-color:#ea580c;font-weight:700;padding:6px 16px;">🔄 Xác nhận lưu đè</button>
          </div>
        </div>
      `;
      document.body.appendChild(bd);

      const inpOwEff = bd.querySelector('#inpOwConfirmEffDate');
      const owMonWarn = bd.querySelector('#owConfirmMondayWarn');
      if (inpOwEff && owMonWarn) {
        const refreshOwMonWarn = () => {
          renderWeekdayHintInto(owMonWarn, (inpOwEff.value || '').trim(), (monStr) => {
            inpOwEff.value = monStr;
            refreshOwMonWarn();
          }, false);
        };
        inpOwEff.addEventListener('input', refreshOwMonWarn);
        refreshOwMonWarn();
      }

      const onOwEsc = (ev) => { if (ev.key === 'Escape') finish(null); };
      const finish = (val) => { window.removeEventListener('keydown', onOwEsc); bd.remove(); resolve(val); };
      window.addEventListener('keydown', onOwEsc);
      bd.addEventListener('click', (ev) => { if (ev.target === bd) finish(null); });
      bd.querySelector('#btnCloseOwConfirmX').addEventListener('click', () => finish(null));
      bd.querySelector('#btnCancelOwConfirm').addEventListener('click', () => finish(null));
      bd.querySelector('#btnOkOwConfirm').addEventListener('click', () => {
        const effVal = inpOwEff ? inpOwEff.value.trim() : newEff;
        if (inpOwEff && effVal && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(effVal)) {
          showToast('Ngày áp dụng cần theo định dạng dd/mm/yyyy (VD: 21/12/2026) hoặc để trống!');
          inpOwEff.focus();
          return;
        }
        const chkZalo = bd.querySelector('#chkOwResetZalo');
        const chkName = bd.querySelector('#chkOwAdoptNewName');
        finish({
          confirmed: true,
          effectiveDate: effVal,
          resetZaloSent: Boolean(chkZalo && chkZalo.checked),
          updateNameToNewFile: Boolean(chkName && chkName.checked)
        });
      });
    });
  }

  async function runPostOverwriteSyncAndWarnings(targetSessId, opts) {
    const o = opts || {};
    const isTargetActive = Boolean(targetSessId && state.activeSessionId && targetSessId === state.activeSessionId);
    updateGlobalTkbBanner();
    if (isTargetActive) {
      if (typeof renderSideSettingsPreview === 'function') renderSideSettingsPreview(false);
      refreshVisibleAuxTabsAfterTkbChange();

      // Tab 5 (Dạy thay): đồng bộ lại localStorage & iframe khi phiên bị ghi đè chính là phiên đang mở
      if (window.TKBBridge && state.fetData) {
        try {
          window.TKBBridge.syncFetToSubstitute({ silent: true, activate: true, goToBoard: false });
        } catch (_) {}
      }
    }

    // Tab 7 & 8 (Zalo / Email): chỉ xóa dấu gửi cho targetSessId, còn setSessionId chỉ đổi khi là phiên đang mở
    if (window.SenderAssistant) {
      if (o.resetZaloSent && typeof window.SenderAssistant.clearSentForSession === 'function') {
        window.SenderAssistant.clearSentForSession(targetSessId);
      }
      if (isTargetActive) {
        if (typeof window.SenderAssistant.setSessionId === 'function') {
          window.SenderAssistant.setSessionId(targetSessId);
        }
        if (typeof window.SenderAssistant.refreshActiveView === 'function') {
          window.SenderAssistant.refreshActiveView();
        }
      }
    }

    // Tab 6 (Coi thi): làm mới cache + quét cảnh báo trùng tiết dạy mới với các ca thi đã phân công
    let procRes = { checkedSlots: 0, conflicts: [] };
    if (window.ProctoringManager) {
      if (typeof window.ProctoringManager.invalidateSessionCache === 'function') {
        window.ProctoringManager.invalidateSessionCache(targetSessId);
      }
      if (typeof window.ProctoringManager.checkConflictsAfterSessionUpdate === 'function') {
        try {
          procRes = await window.ProctoringManager.checkConflictsAfterSessionUpdate(targetSessId);
        } catch (_) {}
      }
    }

    if (procRes && Array.isArray(procRes.conflicts) && procRes.conflicts.length > 0 && window.showAppAlert) {
      const maxShow = 12;
      const lines = procRes.conflicts.slice(0, maxShow).map((c) =>
        `• ${c.slotLabel}: ${c.teacherName} (${c.role}) bị trùng tiết dạy mới (Tiết ${c.overlapPeriods.join(', ')})`
      );
      if (procRes.conflicts.length > maxShow) {
        lines.push(`... và còn ${procRes.conflicts.length - maxShow} trường hợp khác.`);
      }
      const actText = o.actionLabel || 'lưu đè TKB';
      window.showAppAlert(
        `Sau khi ${actText}, phát hiện ${procRes.conflicts.length} phân công coi thi ở Tab 6 bị trùng với giờ dạy trong TKB mới:\n\n${lines.join('\n')}\n\nHãy mở Tab 6 (Phân công Coi thi) để điều chỉnh lại các ca trên!`,
        '⚠️ Cảnh báo trùng lịch Coi thi sau khi cập nhật TKB',
        'warn'
      );
    }
    return procRes;
  }

  function openSessionOverwriteChoiceModal(incomingData, fileName, detectedEffDate, matchInfo) {
    return new Promise((resolve) => {
      const old = document.getElementById('tkbOverwriteChoiceBackdrop');
      if (old) old.remove();

      const allSessions = (matchInfo && matchInfo.allSessions) || [];
      let curEff = String(detectedEffDate || state.settings.effectiveDate || '').trim();
      const bd = document.createElement('div');
      bd.id = 'tkbOverwriteChoiceBackdrop';
      bd.style.cssText = 'position:fixed;inset:0;z-index:10055;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:16px;';
      bd.innerHTML = `
        <div style="background:#fff;border-radius:14px;width:min(580px,96vw);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 22px 54px rgba(15,23,42,0.34);">
          <div style="padding:12px 16px;background:linear-gradient(90deg,#1e3a8a,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <strong style="font-size:14.5px;">📥 Phát hiện phiên TKB trùng lặp: ${escapeHtmlText(fileName)}</strong>
            <button type="button" id="btnCloseOwChoiceX" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">✕</button>
          </div>
          <div style="padding:14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;font-size:12.5px;color:#0f172a;">
            <div id="owChoiceSameDateBanner" style="padding:9px 11px;border-radius:9px;background:#fffbeb;border:1.5px solid #f59e0b;color:#92400e;font-weight:700;"></div>

            <div style="display:flex;flex-direction:column;gap:5px;padding:9px 11px;border-radius:9px;background:#f8fafc;border:1px solid #e2e8f0;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <label for="inpOwChoiceEffDate" style="font-weight:700;color:#1e3a8a;white-space:nowrap;">📅 Ngày áp dụng:</label>
                <input type="text" id="inpOwChoiceEffDate" value="${escapeHtmlText(curEff)}" placeholder="dd/mm/yyyy (VD: 21/12/2026)" style="width:170px;padding:4px 8px;border:1.5px solid #2563eb;border-radius:6px;font-weight:700;" />
              </div>
              <div id="owChoiceMondayWarn" style="display:none;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:5px 8px;border-radius:7px;background:#fffbeb;border:1px solid #fcd34d;"></div>
            </div>

            <label style="display:flex;align-items:flex-start;gap:9px;padding:9px 11px;border:1.5px solid #cbd5e1;border-radius:9px;cursor:pointer;background:#f8fafc;">
              <input type="radio" name="owChoiceMode" value="new_session" checked style="margin-top:3px;accent-color:#2563eb;" />
              <div>
                <div style="font-weight:700;color:#1e3a8a;">🆕 Tạo phiên mới riêng biệt (Giữ nguyên các phiên cũ)</div>
                <div style="font-size:11.5px;color:#475569;">Lưu thêm một phiên độc lập trong danh sách để đối chiếu song song.</div>
              </div>
            </label>

            <label style="display:flex;align-items:flex-start;gap:9px;padding:9px 11px;border:1.5px solid #f59e0b;border-radius:9px;cursor:pointer;background:#fffbeb;">
              <input type="radio" name="owChoiceMode" value="overwrite_session" style="margin-top:3px;accent-color:#ea580c;" />
              <div style="flex:1;min-width:0;">
                <div style="font-weight:700;color:#9a3412;">🔄 Lưu đè lên phiên cũ (Có xác nhận &amp; giữ mã phiên không gãy Tab 6)</div>
                <div style="font-size:11.5px;color:#7c2d12;margin-bottom:6px;">Cập nhật trực tiếp vào phiên đã chọn, tự lưu bản dự phòng hoàn tác &amp; đồng bộ Tab 5, 6, 7.</div>
                <select id="selOwChoiceTarget" style="width:100%;padding:5px 8px;border:1.5px solid #f59e0b;border-radius:7px;font-size:12px;font-weight:700;background:#fff;color:#0f172a;"></select>
              </div>
            </label>
          </div>
          <div style="padding:10px 16px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-sm btn-ghost" id="btnCancelOwChoice">Hủy</button>
            <button type="button" class="btn btn-sm btn-primary" id="btnConfirmOwChoice" style="font-weight:700;padding:6px 16px;">✓ Tiếp tục</button>
          </div>
        </div>
      `;
      document.body.appendChild(bd);

      const inpEff = bd.querySelector('#inpOwChoiceEffDate');
      const warnMon = bd.querySelector('#owChoiceMondayWarn');
      const bannerEl = bd.querySelector('#owChoiceSameDateBanner');
      const selTarget = bd.querySelector('#selOwChoiceTarget');

      const refreshChoiceMeta = () => {
        const effVal = (inpEff.value || '').trim();
        renderWeekdayHintInto(warnMon, effVal, (monStr) => {
          inpEff.value = monStr;
          refreshChoiceMeta();
        }, false);
        const sameDate = effVal ? allSessions.filter((s) => String(s.effectiveDate || '').trim() === effVal) : [];
        const sameDateIds = new Set(sameDate.map((s) => s.id));
        const ordered = [...sameDate, ...allSessions.filter((s) => !sameDateIds.has(s.id))];
        const prevSel = selTarget.value;
        selTarget.innerHTML = ordered.map((s) => {
          const tag = sameDateIds.has(s.id) ? '⭐ Cùng ngày • ' : '';
          const dt = s.effectiveDate ? ` (AD: ${s.effectiveDate})` : '';
          return `<option value="${escapeHtmlText(s.id)}">${escapeHtmlText(tag + s.name + dt)}</option>`;
        }).join('');
        if (prevSel && ordered.some((s) => s.id === prevSel)) selTarget.value = prevSel;
        else if (sameDate[0]) selTarget.value = sameDate[0].id;
        else if (matchInfo && matchInfo.defaultOverwriteId) selTarget.value = matchInfo.defaultOverwriteId;

        if (sameDate.length > 0) {
          bannerEl.textContent = `⚠️ Đã có ${sameDate.length} phiên TKB mang cùng ngày áp dụng ${effVal} (VD: "${sameDate[0].name}"). Hãy chọn "Tạo phiên mới" hoặc "Lưu đè lên phiên cũ".`;
        } else {
          bannerEl.textContent = `ℹ️ Phát hiện phiên TKB cùng tên file gốc đã lưu trên máy. Hãy chọn "Tạo phiên mới" hoặc "Lưu đè lên phiên cũ".`;
        }
      };

      inpEff.addEventListener('input', refreshChoiceMeta);
      selTarget.addEventListener('focus', () => {
        const owRadio = bd.querySelector('input[name="owChoiceMode"][value="overwrite_session"]');
        if (owRadio) owRadio.checked = true;
      });
      refreshChoiceMeta();

      const finish = (res) => { bd.remove(); resolve(res); };
      bd.addEventListener('click', (ev) => { if (ev.target === bd) finish(null); });
      bd.querySelector('#btnCloseOwChoiceX').addEventListener('click', () => finish(null));
      bd.querySelector('#btnCancelOwChoice').addEventListener('click', () => finish(null));
      bd.querySelector('#btnConfirmOwChoice').addEventListener('click', () => {
        const effVal = (inpEff.value || '').trim();
        if (effVal && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(effVal)) {
          showToast('Ngày áp dụng cần theo định dạng dd/mm/yyyy (VD: 21/12/2026) hoặc để trống!');
          inpEff.focus();
          return;
        }
        const saveTarget = (bd.querySelector('input[name="owChoiceMode"]:checked') || {}).value || 'new_session';
        finish({
          saveTarget,
          overwriteTargetId: selTarget.value || '',
          effectiveDate: effVal
        });
      });
    });
  }

  async function openTkbImportModeModal(incomingData, fileName, sourceKind, rawPayload, detectedEffDate) {
    const matchInfo = await findMatchingSessionsForImport(detectedEffDate || state.settings.effectiveDate || '', fileName);
    const allSessions = matchInfo.allSessions || [];
    const hasMatch = matchInfo.sameDateSessions.length > 0 || matchInfo.sameFileSessions.length > 0;
    const defaultAction = (allSessions.length > 0 && hasMatch) ? 'overwrite_session' : 'new_session';
    return new Promise((resolve) => {
      const old = document.getElementById('tkbImportModeBackdrop');
      if (old) old.remove();

      const curDisplayName = getActiveSessionDisplayName();
      const initEff = String(detectedEffDate || state.settings.effectiveDate || '').trim();

      const backdrop = document.createElement('div');
      backdrop.id = 'tkbImportModeBackdrop';
      backdrop.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:16px;';
      backdrop.innerHTML = `
        <div style="background:#fff;border-radius:14px;width:min(600px,96vw);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 22px 54px rgba(15,23,42,0.34);">
          <div style="padding:12px 16px;background:linear-gradient(90deg,#1e3a8a,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <strong style="font-size:14.5px;">📥 Chọn cách lưu TKB: ${escapeHtmlText(fileName)}</strong>
            <button type="button" id="btnCloseTkbImportMode" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">✕</button>
          </div>
          <div style="padding:14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;font-size:12.5px;color:#0f172a;">
            <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:8px 10px;color:#1e3a8a;">
              Đang mở: <strong>${escapeHtmlText(curDisplayName)}</strong> (${state.classesList.length} lớp • ${state.teachersList.length} GV)<br>
              File mới: <strong>${escapeHtmlText(fileName)}</strong> (${incomingData.stats ? incomingData.stats.scheduledActivities : 0} tiết đã xếp lịch)
            </div>

            ${allSessions.length > 0 ? `
            <label style="display:flex;align-items:flex-start;gap:9px;padding:10px 12px;border:1.5px solid #f59e0b;border-radius:10px;cursor:pointer;background:#fffbeb;">
              <input type="radio" name="tkbPrimaryAction" value="overwrite_session" ${defaultAction === 'overwrite_session' ? 'checked' : ''} style="margin-top:3px;accent-color:#ea580c;" />
              <div style="flex:1;min-width:0;">
                <div style="font-weight:700;color:#9a3412;">🔄 Lưu đè trực tiếp lên 1 phiên đã có</div>
                <div style="font-size:11.5px;color:#7c2d12;margin-bottom:6px;">Thay toàn bộ nội dung phiên được chọn bằng file mới (có xác nhận, giữ liên kết Tab 6 &amp; có nút Hoàn tác).</div>
                <select id="selTkbOverwriteTarget" style="width:100%;padding:5px 8px;border:1.5px solid #f59e0b;border-radius:7px;font-size:12px;font-weight:700;background:#fff;color:#0f172a;"></select>
              </div>
            </label>
            ` : ''}

            <label style="display:flex;align-items:flex-start;gap:9px;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;cursor:pointer;background:#f8fafc;">
              <input type="radio" name="tkbPrimaryAction" value="new_session" ${defaultAction === 'new_session' ? 'checked' : ''} style="margin-top:3px;accent-color:#2563eb;" />
              <div>
                <div style="font-weight:700;color:#1e3a8a;">🆕 Lưu thành phiên TKB mới riêng biệt</div>
                <div style="font-size:11.5px;color:#475569;">Tạo thêm 1 dòng mới trong danh sách Phiên TKB; giữ nguyên tất cả các phiên cũ.</div>
              </div>
            </label>

            <label style="display:flex;align-items:flex-start;gap:9px;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;cursor:pointer;background:#f8fafc;">
              <input type="radio" name="tkbPrimaryAction" value="merge_partial" style="margin-top:3px;accent-color:#059669;" />
              <div>
                <div style="font-weight:700;color:#065f46;">➕ Gộp thêm tiết lẻ vào phiên đang mở (Nâng cao)</div>
                <div style="font-size:11.5px;color:#475569;">Chỉ ghép bổ sung một phần tiết từ file mới vào ô trống hoặc ghi đè từng ô trùng, có xem đối chiếu từng ô.</div>
              </div>
            </label>

            <div id="tkbReplaceSaveOpts" style="display:flex;flex-direction:column;gap:6px;padding:9px 11px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <label for="inpTkbImportEffDate" style="font-weight:700;color:#1e3a8a;white-space:nowrap;">📅 Ngày áp dụng:</label>
                <input type="text" id="inpTkbImportEffDate" value="${escapeHtmlText(initEff)}" placeholder="dd/mm/yyyy (VD: 21/12/2026)" style="width:165px;padding:4px 8px;border:1.5px solid #2563eb;border-radius:6px;font-weight:700;" />
              </div>
              <div id="tkbImportMondayWarn" style="display:none;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:5px 8px;border-radius:7px;background:#fffbeb;border:1px solid #fcd34d;"></div>
              <div id="tkbSameDateAlert" style="display:none;padding:6px 9px;border-radius:7px;background:#fffbeb;border:1px solid #f59e0b;color:#92400e;font-size:11.5px;font-weight:700;"></div>
            </div>

            <div id="tkbMergeExtraOpts" style="display:none;flex-direction:column;gap:8px;padding:10px 11px;background:#f0fdf4;border:1px solid #86efac;border-radius:9px;">
              <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12px;font-weight:700;color:#065f46;">
                <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="radio" name="tkbMergeSubMode" value="fill_empty" checked style="accent-color:#059669;" /> Chỉ nạp vào ô trống</label>
                <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:#92400e;"><input type="radio" name="tkbMergeSubMode" value="overwrite_overlap" style="accent-color:#d97706;" /> Ghi đè ô trùng, giữ ô khác</label>
              </div>
              <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-weight:700;color:#92400e;font-size:12px;">
                <input type="checkbox" id="chkTkbAvoidTeaConf" checked style="accent-color:#d97706;" />
                ⚠️ Chặn nếu GV đã có tiết ở khung giờ đó (chống trùng lịch GV)
              </label>
              <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;color:#334155;">
                <strong>Sau khi gộp:</strong>
                <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="radio" name="tkbSaveTarget" value="new_session" checked /> Lưu thành phiên mới</label>
                ${state.activeSessionId ? `<label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="radio" name="tkbSaveTarget" value="update_current" /> Lưu đè phiên đang mở (có xác nhận)</label>` : ''}
              </div>
            </div>

            <div id="tkbMergePreviewBox" style="padding:8px 10px;border-radius:8px;background:#eff6ff;border:1px solid #93c5fd;font-size:12px;color:#1e3a8a;font-weight:700;"></div>
          </div>
          <div style="padding:10px 16px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-sm btn-ghost" id="btnCancelTkbImportMode">Hủy</button>
            <button type="button" class="btn btn-sm btn-primary" id="btnConfirmTkbImportMode" style="font-weight:700;padding:6px 16px;">✓ Thực hiện nạp</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const extraBox = backdrop.querySelector('#tkbMergeExtraOpts');
      const replaceBox = backdrop.querySelector('#tkbReplaceSaveOpts');
      const previewBox = backdrop.querySelector('#tkbMergePreviewBox');
      const inpImportEff = backdrop.querySelector('#inpTkbImportEffDate');
      const mondayWarnEl = backdrop.querySelector('#tkbImportMondayWarn');
      const sameDateAlertEl = backdrop.querySelector('#tkbSameDateAlert');
      const selOverwrite = backdrop.querySelector('#selTkbOverwriteTarget');

      const getPrimaryAction = () => (backdrop.querySelector('input[name="tkbPrimaryAction"]:checked') || {}).value || 'new_session';
      const getMode = () => {
        const pa = getPrimaryAction();
        if (pa !== 'merge_partial') return 'replace_all';
        return (backdrop.querySelector('input[name="tkbMergeSubMode"]:checked') || {}).value || 'fill_empty';
      };
      const getSaveTarget = () => {
        const pa = getPrimaryAction();
        if (pa === 'overwrite_session') return 'overwrite_session';
        if (pa === 'new_session') return 'new_session';
        return (backdrop.querySelector('input[name="tkbSaveTarget"]:checked') || {}).value || 'new_session';
      };
      const getAvoidTea = () => Boolean(backdrop.querySelector('#chkTkbAvoidTeaConf') && backdrop.querySelector('#chkTkbAvoidTeaConf').checked);
      const excludedActIds = new Set();

      const refreshReplaceMeta = () => {
        const effVal = inpImportEff ? inpImportEff.value.trim() : '';
        renderWeekdayHintInto(mondayWarnEl, effVal, (monStr) => {
          if (inpImportEff) inpImportEff.value = monStr;
          refreshReplaceMeta();
        }, false);
        const sameDate = effVal ? allSessions.filter((s) => String(s.effectiveDate || '').trim() === effVal) : [];
        const sameDateIds = new Set(sameDate.map((s) => s.id));
        if (sameDateAlertEl) {
          if (sameDate.length > 0) {
            sameDateAlertEl.style.display = 'block';
            sameDateAlertEl.textContent = `⭐ Tìm thấy ${sameDate.length} phiên cùng ngày áp dụng ${effVal} (VD: "${sameDate[0].name}") — đã tự đưa lên đầu danh sách Lưu đè.`;
          } else {
            sameDateAlertEl.style.display = 'none';
          }
        }
        if (selOverwrite && allSessions.length > 0) {
          const ordered = [...sameDate, ...allSessions.filter((s) => !sameDateIds.has(s.id))];
          const prevVal = selOverwrite.value;
          selOverwrite.innerHTML = ordered.map((s) => {
            const tag = sameDateIds.has(s.id) ? '⭐ Cùng ngày • ' : (s.id === state.activeSessionId ? '📌 Đang dùng • ' : '');
            const dt = s.effectiveDate ? ` (AD: ${s.effectiveDate})` : '';
            return `<option value="${escapeHtmlText(s.id)}">${escapeHtmlText(tag + s.name + dt)}</option>`;
          }).join('');
          if (prevVal && ordered.some((s) => s.id === prevVal)) selOverwrite.value = prevVal;
          else if (sameDate[0]) selOverwrite.value = sameDate[0].id;
          else if (matchInfo.defaultOverwriteId) selOverwrite.value = matchInfo.defaultOverwriteId;
        }
      };
      if (inpImportEff) inpImportEff.addEventListener('input', refreshReplaceMeta);
      if (selOverwrite) {
        selOverwrite.addEventListener('focus', () => {
          const owRad = backdrop.querySelector('input[name="tkbPrimaryAction"][value="overwrite_session"]');
          if (owRad) { owRad.checked = true; refreshPreview(); }
        });
      }
      refreshReplaceMeta();

      const openVisualDiffModal = () => {
        const mode = getMode();
        const avoidTea = getAvoidTea();
        const oldDiff = document.getElementById('tkbMergeVisualDiffBackdrop');
        if (oldDiff) oldDiff.remove();

        const diffBd = document.createElement('div');
        diffBd.id = 'tkbMergeVisualDiffBackdrop';
        diffBd.style.cssText = 'position:fixed;inset:0;z-index:10120;background:rgba(15,23,42,0.64);display:flex;align-items:center;justify-content:center;padding:14px;';
        diffBd.innerHTML = `
          <div style="background:#fff;border-radius:14px;width:min(1120px,96vw);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,0.38);">
            <div style="padding:12px 16px;background:linear-gradient(90deg,#0f172a,#1e3a8a);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div>
                <div style="font-size:15px;font-weight:700;">🔍 Đối chiếu trực quan trước khi nạp: ${escapeHtmlText(fileName)}</div>
                <div id="tkbDiffHeaderStats" style="font-size:12px;color:#dbeafe;margin-top:3px;"></div>
              </div>
              <button type="button" id="btnCloseTkbDiff" style="background:rgba(255,255,255,0.16);border:none;color:#fff;width:30px;height:30px;border-radius:8px;font-size:16px;cursor:pointer;">✕</button>
            </div>
            <div style="padding:10px 14px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="btn btn-sm" id="btnTkbDiffViewList" style="font-weight:700;">📋 Danh sách (Cũ → Mới)</button>
                <button type="button" class="btn btn-sm" id="btnTkbDiffViewGrid" style="font-weight:700;">📅 Lưới TKB theo Lớp</button>
                <select id="selTkbDiffType" style="font-size:12px;padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;font-weight:600;">
                  <option value="changes">Chỉ các ô thay đổi (Ghi đè + Thêm)</option>
                  <option value="overwritten">🔄 Chỉ ô ghi đè</option>
                  <option value="added">➕ Chỉ ô thêm mới</option>
                  <option value="teacher_conflict">⚠️ Bị chặn do trùng GV</option>
                  <option value="excluded">🚫 Các ô đã bỏ chọn</option>
                  <option value="all">Tất cả ô đối chiếu</option>
                </select>
                <select id="selTkbDiffSession" style="font-size:12px;padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;font-weight:600;">
                  <option value="all">Cả Sáng &amp; Chiều</option>
                  <option value="morning">☀ Chỉ buổi Sáng</option>
                  <option value="afternoon">🌤 Chỉ buổi Chiều</option>
                </select>
                <span style="display:inline-flex;align-items:center;gap:3px;">
                  <button type="button" class="btn btn-sm" id="btnTkbDiffPrevClass" title="Lớp trước" style="display:none;padding:4px 7px;font-weight:700;">◀</button>
                  <select id="selTkbDiffClass" style="font-size:12px;padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;font-weight:600;"></select>
                  <button type="button" class="btn btn-sm" id="btnTkbDiffNextClass" title="Lớp sau" style="display:none;padding:4px 7px;font-weight:700;">▶</button>
                </span>
                <input type="text" id="inpTkbDiffSearch" placeholder="Tìm môn, GV, lớp, thứ..." style="font-size:12px;padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;width:160px;" />
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm" id="btnTkbDiffCheckFiltered" style="background:#ecfdf5;color:#065f46;border:1px solid #86efac;font-weight:700;">✓ Chọn đang lọc</button>
                <button type="button" class="btn btn-sm" id="btnTkbDiffUncheckFiltered" style="background:#fef2f2;color:#b91c1c;border:1px solid #fca5a5;font-weight:700;">☐ Bỏ chọn đang lọc</button>
                <button type="button" class="btn btn-sm" id="btnTkbDiffResetAll">↺ Mặc định</button>
              </div>
            </div>
            <div id="tkbDiffBody" style="flex:1;overflow:auto;padding:10px 14px;background:#fff;"></div>
            <div style="padding:10px 16px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div id="tkbDiffFooterSummary" style="font-size:12.5px;font-weight:700;color:#0f172a;"></div>
              <button type="button" class="btn btn-sm btn-primary" id="btnTkbDiffDone" style="font-weight:700;padding:7px 18px;">✓ Lưu lựa chọn &amp; quay lại</button>
            </div>
          </div>
        `;
        document.body.appendChild(diffBd);

        // Gắn nút đóng & phím Esc NGAY LẬP TỨC để không bao giờ bị kẹt không tắt được
        const onDiffEsc = (ev) => {
          if (ev.key === 'Escape') closeDiff();
        };
        const closeDiff = () => {
          window.removeEventListener('keydown', onDiffEsc);
          diffBd.remove();
          try { refreshPreview(); } catch (_) {}
        };
        diffBd.addEventListener('click', (ev) => { if (ev.target === diffBd) closeDiff(); });
        diffBd.querySelector('#btnCloseTkbDiff')?.addEventListener('click', closeDiff);
        diffBd.querySelector('#btnTkbDiffDone')?.addEventListener('click', closeDiff);
        window.addEventListener('keydown', onDiffEsc);

        let viewMode = 'list';
        let curRes;
        try {
          curRes = mergeFetDataWithOptions(state.fetData, incomingData, {
            mode, avoidTeacherConflict: avoidTea, dryRun: true, collectDiff: true, excludedActIds
          });
        } catch (err) {
          const bEl = diffBd.querySelector('#tkbDiffBody');
          if (bEl) bEl.innerHTML = `<div style="padding:20px;color:#b91c1c;font-weight:700;">Không thể dựng bảng đối chiếu: ${escapeHtmlText(err && err.message ? err.message : String(err))}</div>`;
          return;
        }
        const allClsSet = new Set(
          (state.classesList || [])
            .map((c) => (typeof c === 'string' ? c : (c && c.name) || ''))
            .filter(Boolean)
        );
        (curRes.diffItems || []).forEach((it) => (it.classes || []).forEach((c) => {
          const s = typeof c === 'string' ? c : (c && c.name) || '';
          if (s) allClsSet.add(s);
        }));
        const allClasses = Array.from(allClsSet).sort((a, b) => String(a).localeCompare(String(b), 'vi', { numeric: true }));

        const selType = diffBd.querySelector('#selTkbDiffType');
        const selSession = diffBd.querySelector('#selTkbDiffSession');
        const selClass = diffBd.querySelector('#selTkbDiffClass');
        const btnPrevCls = diffBd.querySelector('#btnTkbDiffPrevClass');
        const btnNextCls = diffBd.querySelector('#btnTkbDiffNextClass');
        const inpSearch = diffBd.querySelector('#inpTkbDiffSearch');
        const bodyEl = diffBd.querySelector('#tkbDiffBody');
        const btnList = diffBd.querySelector('#btnTkbDiffViewList');
        const btnGrid = diffBd.querySelector('#btnTkbDiffViewGrid');

        const populateClasses = () => {
          const prev = selClass.value;
          const cntMap = new Map();
          curRes.diffItems.forEach((it) => {
            if (!it.actionable) return;
            (it.classes || []).forEach((c) => cntMap.set(c, (cntMap.get(c) || 0) + 1));
          });
          const opts = [];
          if (viewMode === 'list') opts.push(`<option value="__ALL__">Tất cả ${allClasses.length} lớp</option>`);
          allClasses.forEach((c) => opts.push(`<option value="${escapeHtmlText(c)}">${escapeHtmlText(c)} (${cntMap.get(c) || 0} thay đổi)</option>`));
          selClass.innerHTML = opts.join('');
          if (prev && Array.from(selClass.options).some((o) => o.value === prev)) selClass.value = prev;
          else if (viewMode === 'grid') selClass.value = allClasses.find((c) => (cntMap.get(c) || 0) > 0) || allClasses[0] || '';
          else selClass.value = '__ALL__';
        };

        const getFiltered = () => {
          const tf = selType.value;
          const sf = selSession.value;
          const cf = selClass.value;
          const q = (inpSearch.value || '').trim().toLowerCase();
          return curRes.diffItems.filter((it) => {
            if (cf && cf !== '__ALL__' && !(it.classes || []).includes(cf)) return false;
            if (sf === 'morning' && it.sessIdx !== 0) return false;
            if (sf === 'afternoon' && it.sessIdx !== 1) return false;
            if (tf === 'changes' && !it.actionable) return false;
            else if (tf === 'overwritten' && it.type !== 'overwritten') return false;
            else if (tf === 'added' && it.type !== 'added') return false;
            else if (tf === 'teacher_conflict' && it.type !== 'teacher_conflict') return false;
            else if (tf === 'excluded' && !it.excluded) return false;
            if (q) {
              const hay = `${it.clsLabel} ${it.timeLabel} ${it.oldVal} ${it.newVal} ${it.conflictDetail}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          });
        };

        const renderDiffBody = (preserveScroll = false) => {
          const prevScrollTop = preserveScroll ? bodyEl.scrollTop : 0;
          curRes = mergeFetDataWithOptions(state.fetData, incomingData, {
            mode, avoidTeacherConflict: avoidTea, dryRun: true, collectDiff: true, excludedActIds
          });
          const st = curRes.stats;
          const hParts = [`➕ Thêm mới: <strong>${st.added}</strong>`];
          if (mode === 'overwrite_overlap') hParts.push(`🔄 Ghi đè: <strong>${st.overwritten}</strong>`);
          if (st.unchanged > 0) hParts.push(`Trùng sẵn: ${st.unchanged}`);
          if (st.skippedOccupied > 0) hParts.push(`⏭ Giữ ô cũ: ${st.skippedOccupied}`);
          if (st.skippedTeacherConflict > 0) hParts.push(`⚠️ Chặn trùng GV: <strong>${st.skippedTeacherConflict}</strong>`);
          if (st.excluded > 0) hParts.push(`<span style="background:#ef4444;color:#fff;padding:1px 6px;border-radius:10px;font-weight:700;">🚫 Đã bỏ chọn: ${st.excluded}</span>`);
          diffBd.querySelector('#tkbDiffHeaderStats').innerHTML = hParts.join(' &nbsp;•&nbsp; ');
          diffBd.querySelector('#tkbDiffFooterSummary').innerHTML =
            `Sẽ áp dụng: <span style="color:#15803d">+${st.added} thêm mới</span>`
            + (mode === 'overwrite_overlap' ? ` • <span style="color:#b45309">🔄 ${st.overwritten} ghi đè</span>` : '')
            + (st.excluded > 0 ? ` • <span style="color:#dc2626">🚫 Bỏ chọn ${st.excluded} ô (giữ cũ)</span>` : '');

          btnList.style.background = viewMode === 'list' ? '#1d4ed8' : '#fff';
          btnList.style.color = viewMode === 'list' ? '#fff' : '#0f172a';
          btnGrid.style.background = viewMode === 'grid' ? '#1d4ed8' : '#fff';
          btnGrid.style.color = viewMode === 'grid' ? '#fff' : '#0f172a';
          selType.style.display = viewMode === 'list' ? '' : 'none';
          inpSearch.style.display = viewMode === 'list' ? '' : 'none';
          const isGrid = viewMode === 'grid';
          btnPrevCls.style.display = isGrid ? '' : 'none';
          btnNextCls.style.display = isGrid ? '' : 'none';
          if (isGrid) {
            const cIdx = allClasses.indexOf(selClass.value);
            btnPrevCls.disabled = cIdx <= 0;
            btnNextCls.disabled = cIdx < 0 || cIdx >= allClasses.length - 1;
          }

          if (viewMode === 'list') {
            const rows = getFiltered();
            if (!rows.length) {
              bodyEl.innerHTML = `<div style="padding:32px;text-align:center;color:#64748b;font-size:13px;">Không có ô nào khớp bộ lọc hiện tại.</div>`;
              return;
            }
            const badges = {
              added: '<span style="background:#dcfce7;color:#15803d;padding:2px 7px;border-radius:10px;font-weight:700;font-size:11px;">➕ Thêm mới</span>',
              overwritten: '<span style="background:#fef3c7;color:#b45309;padding:2px 7px;border-radius:10px;font-weight:700;font-size:11px;">🔄 Ghi đè</span>',
              skipped_occupied: '<span style="background:#f1f5f9;color:#64748b;padding:2px 7px;border-radius:10px;font-size:11px;">⏭ Giữ ô cũ</span>',
              unchanged: '<span style="background:#f1f5f9;color:#64748b;padding:2px 7px;border-radius:10px;font-size:11px;">= Trùng sẵn</span>',
              teacher_conflict: '<span style="background:#fee2e2;color:#b91c1c;padding:2px 7px;border-radius:10px;font-weight:700;font-size:11px;">⚠️ Trùng GV</span>'
            };
            const trs = rows.map((it) => {
              const checked = it.actionable && !it.excluded;
              const bg = it.excluded ? '#f8fafc' : (it.type === 'overwritten' ? '#fffbeb' : (it.type === 'added' ? '#f0fdf4' : (it.type === 'teacher_conflict' ? '#fef2f2' : '#fff')));
              const oldHtml = it.oldVal
                ? (it.type === 'overwritten' && !it.excluded
                    ? `<span style="background:#fee2e2;color:#991b1b;padding:2px 6px;border-radius:4px;text-decoration:line-through;">${escapeHtmlText(it.oldVal)}</span>`
                    : `<span>${escapeHtmlText(it.oldVal)}</span>`)
                : `<span style="color:#94a3b8;font-style:italic;">(Trống)</span>`;
              const newHtml = it.excluded
                ? `<span style="color:#64748b;font-style:italic;">Giữ ô cũ</span>`
                : (it.type === 'teacher_conflict'
                    ? `<span style="color:#b91c1c;">${escapeHtmlText(it.newVal)}</span><div style="font-size:11px;color:#dc2626;">${escapeHtmlText(it.conflictDetail)}</div>`
                    : `<span style="background:${it.type === 'added' ? '#dcfce7' : '#fef3c7'};color:#0f172a;font-weight:700;padding:2px 6px;border-radius:4px;">${escapeHtmlText(it.newVal)}</span>`);
              return `<tr style="background:${bg};opacity:${it.excluded ? '0.62' : '1'};border-bottom:1px solid #e2e8f0;">
                <td style="padding:6px 8px;text-align:center;">
                  ${it.actionable ? `<input type="checkbox" class="tkb-diff-chk" data-actid="${escapeHtmlText(it.actId)}" ${checked ? 'checked' : ''} style="cursor:pointer;width:15px;height:15px;accent-color:#2563eb;" />` : '—'}
                </td>
                <td style="padding:6px 8px;font-weight:700;color:#1e3a8a;white-space:nowrap;">${escapeHtmlText(it.clsLabel)}</td>
                <td style="padding:6px 8px;white-space:nowrap;">${escapeHtmlText(it.timeLabel)}</td>
                <td style="padding:6px 8px;white-space:nowrap;">${badges[it.type] || ''}</td>
                <td style="padding:6px 8px;">${oldHtml}</td>
                <td style="padding:6px 4px;text-align:center;color:#94a3b8;font-weight:700;">→</td>
                <td style="padding:6px 8px;">${newHtml}</td>
              </tr>`;
            }).join('');
            bodyEl.innerHTML = `
              <div style="font-size:12px;color:#475569;margin-bottom:6px;">Đang hiển thị <strong>${rows.length}</strong> tiết. Bỏ tích ở dòng nào sẽ <strong>giữ nguyên ô cũ</strong> của tiết đó.</div>
              <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
                <thead>
                  <tr style="background:#f1f5f9;position:sticky;top:0;z-index:2;border-bottom:2px solid #cbd5e1;">
                    <th style="padding:7px 8px;width:42px;text-align:center;">Áp dụng</th>
                    <th style="padding:7px 8px;text-align:left;width:82px;">Lớp</th>
                    <th style="padding:7px 8px;text-align:left;width:170px;">Thời điểm</th>
                    <th style="padding:7px 8px;text-align:left;width:110px;">Trạng thái</th>
                    <th style="padding:7px 8px;text-align:left;">Ô cũ (Hiện tại)</th>
                    <th style="padding:7px 4px;width:24px;"></th>
                    <th style="padding:7px 8px;text-align:left;">Ô mới (Từ file nạp)</th>
                  </tr>
                </thead>
                <tbody>${trs}</tbody>
              </table>`;
          } else {
            const cls = selClass.value && selClass.value !== '__ALL__' ? selClass.value : (allClasses[0] || '');
            const baseMap = (curRes.baseCellsByClass && curRes.baseCellsByClass.get(cls)) || new Map();
            const diffByCk = new Map();
            curRes.diffItems.forEach((it) => {
              if (!(it.classes || []).includes(cls)) return;
              (it.cks || []).forEach((ck) => diffByCk.set(ck, it));
            });
            const colLabels = curRes.colLabels || ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
            const dayCount = Math.min(7, Math.max(6, colLabels.length));
            const dayHeaders = [];
            for (let d = 0; d < dayCount; d++) {
              dayHeaders.push(`<th style="padding:7px 6px;text-align:center;background:#1e3a8a;color:#fff;font-size:12px;">${escapeHtmlText(colLabels[d] || `Thứ ${d + 2}`)}</th>`);
            }
            let gridRows = '';
            const sfGrid = selSession.value;
            const sessDefs = [
              { label: 'SÁNG', s: 0, key: 'morning', rows: curRes.morningRows || 5 },
              { label: 'CHIỀU', s: 1, key: 'afternoon', rows: curRes.afternoonRows || 5 }
            ].filter((sd) => sfGrid === 'all' || sfGrid === sd.key);
            sessDefs.forEach((sess) => {
              gridRows += `<tr><td colspan="${dayCount + 1}" style="background:#e2e8f0;color:#0f172a;font-weight:700;font-size:11.5px;padding:4px 10px;">BUỔI ${sess.label}</td></tr>`;
              for (let p = 0; p < sess.rows; p++) {
                let tds = `<td style="padding:6px 8px;font-weight:700;text-align:center;background:#f8fafc;border:1px solid #cbd5e1;white-space:nowrap;">Tiết ${p + 1}</td>`;
                for (let d = 0; d < dayCount; d++) {
                  const ck = `${d}|${sess.s}|${p}`;
                  const it = diffByCk.get(ck);
                  const oldBase = baseMap.get(ck) || '';
                  if (!it && !oldBase) {
                    tds += `<td style="padding:6px;border:1px solid #e2e8f0;background:#fff;min-width:115px;height:46px;"></td>`;
                    continue;
                  }
                  if (!it) {
                    tds += `<td style="padding:5px 7px;border:1px solid #cbd5e1;background:#f8fafc;vertical-align:top;font-size:11.5px;color:#475569;">${escapeHtmlText(oldBase)}</td>`;
                    continue;
                  }
                  let bg = '#f8fafc';
                  let border = '#cbd5e1';
                  if (it.excluded) { bg = '#f1f5f9'; border = '#94a3b8'; }
                  else if (it.type === 'added') { bg = '#dcfce7'; border = '#22c55e'; }
                  else if (it.type === 'overwritten') { bg = '#fef3c7'; border = '#f59e0b'; }
                  else if (it.type === 'teacher_conflict') { bg = '#fee2e2'; border = '#ef4444'; }
                  const chkHtml = it.actionable
                    ? `<input type="checkbox" class="tkb-diff-chk" data-actid="${escapeHtmlText(it.actId)}" ${!it.excluded ? 'checked' : ''} style="float:right;cursor:pointer;accent-color:#2563eb;" />`
                    : '';
                  let cellInner = '';
                  if (it.type === 'overwritten') {
                    cellInner = it.excluded
                      ? `<div style="color:#475569;font-weight:700;">${escapeHtmlText(it.oldVal || oldBase)}</div><div style="font-size:10.5px;color:#dc2626;">(Bỏ qua: ${escapeHtmlText(it.newVal)})</div>`
                      : `<div style="font-size:11px;color:#991b1b;text-decoration:line-through;">${escapeHtmlText(it.oldVal || oldBase)}</div><div style="font-weight:700;color:#92400e;">↳ ${escapeHtmlText(it.newVal)}</div>`;
                  } else if (it.type === 'added') {
                    cellInner = it.excluded
                      ? `<div style="font-size:11px;color:#64748b;font-style:italic;">(Bỏ qua: +${escapeHtmlText(it.newVal)})</div>`
                      : `<div style="font-weight:700;color:#15803d;">+ ${escapeHtmlText(it.newVal)}</div>`;
                  } else if (it.type === 'teacher_conflict') {
                    cellInner = `<div style="color:#475569;">${escapeHtmlText(oldBase || '(Trống)')}</div><div style="font-size:10.5px;color:#b91c1c;">⚠️ Chặn: ${escapeHtmlText(it.newVal)}</div>`;
                  } else {
                    cellInner = `<div style="color:#475569;">${escapeHtmlText(oldBase || it.newVal)}</div>`;
                  }
                  tds += `<td style="padding:5px 7px;border:1.5px ${it.excluded ? 'dashed' : 'solid'} ${border};background:${bg};vertical-align:top;min-width:115px;font-size:11.5px;">${chkHtml}${cellInner}</td>`;
                }
                gridRows += `<tr>${tds}</tr>`;
              }
            });
            bodyEl.innerHTML = `
              <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:8px;font-size:12px;">
                <strong>Lớp ${escapeHtmlText(cls)}:</strong>
                <span><span style="display:inline-block;width:12px;height:12px;background:#dcfce7;border:1px solid #22c55e;vertical-align:middle;"></span> Thêm mới</span>
                <span><span style="display:inline-block;width:12px;height:12px;background:#fef3c7;border:1px solid #f59e0b;vertical-align:middle;"></span> Ghi đè</span>
                <span><span style="display:inline-block;width:12px;height:12px;background:#fee2e2;border:1px solid #ef4444;vertical-align:middle;"></span> Chặn trùng GV</span>
                <span><span style="display:inline-block;width:12px;height:12px;background:#f1f5f9;border:1px dashed #94a3b8;vertical-align:middle;"></span> Đã bỏ chọn</span>
              </div>
              <table style="width:100%;border-collapse:collapse;">
                <thead><tr><th style="padding:7px;background:#0f172a;color:#fff;width:64px;font-size:12px;">Tiết</th>${dayHeaders.join('')}</tr></thead>
                <tbody>${gridRows}</tbody>
              </table>`;
          }
          bodyEl.querySelectorAll('.tkb-diff-chk').forEach((chk) => {
            chk.addEventListener('change', () => {
              const id = chk.dataset.actid;
              if (chk.checked) excludedActIds.delete(id);
              else excludedActIds.add(id);
              renderDiffBody(true);
            });
          });
          if (preserveScroll) bodyEl.scrollTop = prevScrollTop;
        };

        btnList.addEventListener('click', () => { viewMode = 'list'; populateClasses(); renderDiffBody(false); });
        btnGrid.addEventListener('click', () => { viewMode = 'grid'; populateClasses(); renderDiffBody(false); });
        selType.addEventListener('change', () => renderDiffBody(false));
        selSession.addEventListener('change', () => renderDiffBody(false));
        selClass.addEventListener('change', () => renderDiffBody(false));
        inpSearch.addEventListener('input', () => renderDiffBody(false));
        btnPrevCls.addEventListener('click', () => {
          const idx = allClasses.indexOf(selClass.value);
          if (idx > 0) { selClass.value = allClasses[idx - 1]; renderDiffBody(false); }
        });
        btnNextCls.addEventListener('click', () => {
          const idx = allClasses.indexOf(selClass.value);
          if (idx >= 0 && idx < allClasses.length - 1) { selClass.value = allClasses[idx + 1]; renderDiffBody(false); }
        });
        const getGridTargets = () => {
          const sf = selSession.value;
          return curRes.diffItems.filter((it) =>
            (it.classes || []).includes(selClass.value)
            && it.actionable
            && (sf === 'all' || (sf === 'morning' ? it.sessIdx === 0 : it.sessIdx === 1))
          );
        };
        diffBd.querySelector('#btnTkbDiffCheckFiltered').addEventListener('click', () => {
          const targets = viewMode === 'list' ? getFiltered().filter((it) => it.actionable) : getGridTargets();
          targets.forEach((it) => excludedActIds.delete(it.actId));
          renderDiffBody(true);
        });
        diffBd.querySelector('#btnTkbDiffUncheckFiltered').addEventListener('click', () => {
          const targets = viewMode === 'list' ? getFiltered().filter((it) => it.actionable) : getGridTargets();
          targets.forEach((it) => excludedActIds.add(it.actId));
          renderDiffBody(true);
        });
        diffBd.querySelector('#btnTkbDiffResetAll').addEventListener('click', () => {
          excludedActIds.clear();
          renderDiffBody(true);
        });

        populateClasses();
        renderDiffBody(false);
      };

      const btnConfirmMode = backdrop.querySelector('#btnConfirmTkbImportMode');
      const refreshPreview = () => {
        const pa = getPrimaryAction();
        const mode = getMode();
        extraBox.style.display = pa === 'merge_partial' ? 'flex' : 'none';
        if (replaceBox) replaceBox.style.display = pa === 'merge_partial' ? 'none' : 'flex';
        if (pa !== 'merge_partial') {
          const isOw = pa === 'overwrite_session';
          if (btnConfirmMode) {
            btnConfirmMode.disabled = false;
            btnConfirmMode.textContent = isOw ? '🔄 Tiếp tục lưu đè...' : '🆕 Lưu thành phiên mới';
          }
          previewBox.style.background = isOw ? '#fff7ed' : '#eff6ff';
          previewBox.style.borderColor = isOw ? '#fdba74' : '#93c5fd';
          previewBox.style.color = isOw ? '#9a3412' : '#1e3a8a';
          previewBox.innerHTML = isOw
            ? `🔄 Sẽ hiện hộp thoại xác nhận rồi <strong>lưu đè trực tiếp</strong> ${incomingData.stats ? incomingData.stats.scheduledActivities : 0} tiết vào phiên đã chọn (tự lưu bản dự phòng để hoàn tác &amp; đồng bộ Tab 5, 6, 7).`
            : `🆕 Sẽ nạp toàn bộ <strong>${incomingData.stats ? incomingData.stats.scheduledActivities : 0} tiết</strong> thành một phiên TKB mới (giữ nguyên tất cả các phiên cũ).`;
          return;
        }
        const { stats } = mergeFetDataWithOptions(state.fetData, incomingData, {
          mode,
          avoidTeacherConflict: getAvoidTea(),
          dryRun: true,
          excludedActIds
        });
        const appliedTotal = stats.added + stats.overwritten;
        if (btnConfirmMode) {
          btnConfirmMode.disabled = appliedTotal === 0;
          btnConfirmMode.textContent = appliedTotal === 0 ? '⚠ Chưa chọn ô thay đổi nào' : '✓ Thực hiện gộp tiết';
        }
        previewBox.style.background = appliedTotal > 0 ? '#f0fdf4' : '#fffbeb';
        previewBox.style.borderColor = appliedTotal > 0 ? '#86efac' : '#fcd34d';
        previewBox.style.color = appliedTotal > 0 ? '#166534' : '#92400e';
        const parts = [`➕ Sẽ thêm <strong>${stats.added} tiết</strong>`];
        if (mode === 'fill_empty') parts.push(`⏭️ Bỏ qua <strong>${stats.skippedOccupied} tiết</strong> (ô cũ đã có tiết)`);
        if (mode === 'overwrite_overlap') parts.push(`🔄 Ghi đè <strong>${stats.overwritten} tiết</strong> cũ bị trùng ô`);
        if (stats.unchanged > 0) parts.push(`= <strong>${stats.unchanged} tiết</strong> trùng sẵn`);
        if (stats.skippedTeacherConflict > 0) parts.push(`⚠️ Chặn <strong>${stats.skippedTeacherConflict} tiết</strong> do trùng giờ GV`);
        if (stats.excluded > 0) parts.push(`<span style="color:#dc2626;">🚫 Đã bỏ chọn <strong>${stats.excluded} tiết</strong></span>`);
        previewBox.innerHTML = `
          <div>📊 Dự kiến gộp: ${parts.join(' • ')}.</div>
          <div style="margin-top:7px;">
            <button type="button" class="btn btn-sm" id="btnOpenTkbMergeVisualDiff" style="background:#1d4ed8;color:#fff;border:none;font-weight:700;padding:5px 11px;border-radius:6px;cursor:pointer;">
              🔍 Xem trực quan &amp; tích chọn ô thay đổi (${stats.totalActionable} ô)
            </button>
          </div>`;
        previewBox.querySelector('#btnOpenTkbMergeVisualDiff')?.addEventListener('click', openVisualDiffModal);
      };

      backdrop.querySelectorAll('input[name="tkbPrimaryAction"], input[name="tkbMergeSubMode"], #chkTkbAvoidTeaConf').forEach((el) => {
        el.addEventListener('change', () => {
          if (el.name === 'tkbMergeSubMode' || el.id === 'chkTkbAvoidTeaConf') excludedActIds.clear();
          refreshPreview();
        });
      });
      refreshPreview();

      const done = (res) => {
        backdrop.remove();
        resolve(res);
      };
      backdrop.addEventListener('click', (ev) => { if (ev.target === backdrop) done(null); });
      backdrop.querySelector('#btnCloseTkbImportMode').addEventListener('click', () => done(null));
      backdrop.querySelector('#btnCancelTkbImportMode').addEventListener('click', () => done(null));
      backdrop.querySelector('#btnConfirmTkbImportMode').addEventListener('click', () => {
        const effVal = inpImportEff ? inpImportEff.value.trim() : '';
        if (getMode() === 'replace_all' && effVal && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(effVal)) {
          showToast('Ngày áp dụng cần theo định dạng dd/mm/yyyy (VD: 21/12/2026) hoặc để trống!');
          if (inpImportEff) inpImportEff.focus();
          return;
        }
        done({
          mode: getMode(),
          avoidTeacherConflict: getAvoidTea(),
          saveTarget: getSaveTarget(),
          overwriteTargetId: selOverwrite ? selOverwrite.value : '',
          effectiveDate: effVal,
          excludedActIds: new Set(excludedActIds)
        });
      });
    });
  }

  async function applyMergedTkbResult(incomingData, fileName, choice) {
    let owConfirmRes = null;
    let curSessToUpdate = null;
    if (choice.saveTarget === 'update_current' && state.activeSessionId && window.SessionStore) {
      curSessToUpdate = await window.SessionStore.getSession(state.activeSessionId);
      if (curSessToUpdate) {
        owConfirmRes = await confirmSessionOverwrite(curSessToUpdate, {
          fileName: `${state.loadedFileName || 'TKB'} + ${fileName}`,
          effectiveDate: curSessToUpdate.effectiveDate || state.settings.effectiveDate || '',
          classCount: state.classesList.length,
          teacherCount: state.teachersList.length,
          isMergeUpdate: true
        });
        if (!owConfirmRes) {
          showToast('Đã hủy cập nhật ghi đè vào phiên đang mở.');
          return;
        }
      }
    }

    const { mergedData, stats } = mergeFetDataWithOptions(state.fetData, incomingData, {
      mode: choice.mode,
      avoidTeacherConflict: choice.avoidTeacherConflict,
      dryRun: false,
      excludedActIds: choice.excludedActIds
    });
    state.fetData = mergedData;
    state.rawFetXml = '';
    if (window.TkbDirectEditor && typeof window.TkbDirectEditor.resetSessionState === 'function') {
      window.TkbDirectEditor.resetSessionState();
    }
    const baseClean = (state.loadedFileName || 'TKB').replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '');
    const incClean = (fileName || 'BoSung').replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '');
    const mergedName = choice.saveTarget === 'update_current'
      ? (state.loadedFileName || fileName)
      : `${baseClean} + ${incClean}`;
    state.loadedFileName = mergedName;
    rebuildAllSchedules(true, { preserveMainTab: true });

    const serialized = window.SessionStore ? window.SessionStore.serializeFetData(mergedData) : null;
    let procNote = '';
    if (window.SessionStore && serialized) {
      if (choice.saveTarget === 'update_current' && curSessToUpdate) {
        try {
          const prevSnap = window.SessionStore.createPrevSnapshot ? window.SessionStore.createPrevSnapshot(curSessToUpdate) : null;
          if (window.__FET_DESKTOP_BRIDGE__ && curSessToUpdate.payload && curSessToUpdate.payload.xmlString) {
            fetch('/__backup-fet', {
              method: 'POST',
              headers: { 'X-File-Name': encodeURIComponent(curSessToUpdate.sourceFileName || `${curSessToUpdate.name || 'TKB'}.fet`) },
              body: new TextEncoder().encode(curSessToUpdate.payload.xmlString)
            }).catch(() => {});
          }
          curSessToUpdate.sourceKind = 'merged';
          curSessToUpdate.classCount = state.classesList.length;
          curSessToUpdate.teacherCount = state.teachersList.length;
          curSessToUpdate.updatedAt = Date.now();
          curSessToUpdate.overwrittenAt = Date.now();
          curSessToUpdate.payload = { serializedFetData: serialized };
          if (prevSnap) curSessToUpdate.prevSnapshot = prevSnap;
          await window.SessionStore.saveSession(curSessToUpdate);
          await refreshSessionsUI();
          const pRes = await runPostOverwriteSyncAndWarnings(curSessToUpdate.id, {
            resetZaloSent: Boolean(owConfirmRes && owConfirmRes.resetZaloSent),
            actionLabel: 'gộp cập nhật phiên TKB'
          });
          if (pRes && pRes.checkedSlots > 0) {
            procNote = pRes.conflicts.length > 0
              ? ` • ⚠️ Tab 6 có ${pRes.conflicts.length} trùng lịch`
              : ' • Tab 6: 0 trùng lịch mới';
          }
        } catch (_) {}
      } else {
        await saveNewSessionRecord('merged', mergedName, { serializedFetData: serialized });
      }
    }
    const warnTea = stats.skippedTeacherConflict > 0 ? ` • Chặn ${stats.skippedTeacherConflict} tiết trùng GV` : '';
    const extra = choice.mode === 'overwrite_overlap'
      ? ` (ghi đè ${stats.overwritten} tiết cũ${warnTea})`
      : ` (bỏ qua ${stats.skippedOccupied} ô đã có tiết${warnTea})`;
    showToast(`✓ Đã nạp thêm ${stats.added} tiết từ ${fileName}${extra}${procNote}!`);
  }

  async function overwriteExistingSessionRecord(targetSess, sourceKind, fileName, payload, newEffDate, confirmRes) {
    if (!window.SessionStore || !targetSess) return null;
    const prevSnap = window.SessionStore.createPrevSnapshot ? window.SessionStore.createPrevSnapshot(targetSess) : null;
    if (window.__FET_DESKTOP_BRIDGE__ && targetSess.payload && targetSess.payload.xmlString) {
      fetch('/__backup-fet', {
        method: 'POST',
        headers: { 'X-File-Name': encodeURIComponent(targetSess.sourceFileName || `${targetSess.name || 'TKB'}.fet`) },
        body: new TextEncoder().encode(targetSess.payload.xmlString)
      }).catch(() => {});
    }
    const eff = String(newEffDate !== undefined ? newEffDate : (state.settings.effectiveDate || '')).trim();
    const base = (fileName || 'TKB')
      .replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '')
      .replace(/_data_and_timetable$/i, '');
    const hasDateTag = /\(\s*(?:Từ|Áp dụng(?:\s*từ)?)\s+\d{1,2}\/\d{1,2}\/\d{4}\s*\)/i.test(base);
    const newFileLabel = eff
      ? (hasDateTag ? syncSessionNameWithDate(base, '', eff) : `${base} (Từ ${eff})`)
      : base;
    const keptOldLabel = syncSessionNameWithDate(targetSess.name || newFileLabel, targetSess.effectiveDate || '', eff);
    const finalName = (confirmRes && confirmRes.updateNameToNewFile) ? newFileLabel : keptOldLabel;

    if (fileName && targetSess.sourceFileName && fileName !== targetSess.sourceFileName) {
      const migrated = migrateMergedOverridesForRenamedFile(targetSess.sourceFileName, fileName);
      if (migrated && state.fetData) {
        rebuildAllSchedules(true, { preserveMainTab: true });
      }
    }

    const updatedObj = Object.assign({}, targetSess, {
      name: finalName,
      sourceKind,
      sourceFileName: fileName || targetSess.sourceFileName || '',
      effectiveDate: eff,
      classCount: state.classesList.length,
      teacherCount: state.teachersList.length,
      updatedAt: Date.now(),
      overwrittenAt: Date.now(),
      payload,
      prevSnapshot: prevSnap || targetSess.prevSnapshot || null
    });
    await window.SessionStore.saveSession(updatedObj);
    window.SessionStore.setActiveSessionId(updatedObj.id);
    state.activeSessionId = updatedObj.id;
    await refreshSessionsUI();
    const pRes = await runPostOverwriteSyncAndWarnings(updatedObj.id, {
      resetZaloSent: Boolean(confirmRes && confirmRes.resetZaloSent),
      actionLabel: `lưu đè phiên "${finalName}"`
    });
    return { updatedObj, pRes };
  }

  async function handleFilesSelected(fileList) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    const excelFile = files.find((f) => /\.(xlsx|csv|tsv|txt)$/i.test(f.name));
    if (excelFile && !files.some((f) => /\.fet$/i.test(f.name))) {
      try {
        const parsed = await window.ExcelTkbImporter.parseExcelOrCsvFile(excelFile);
        const detectedExcelEff = extractEffectiveDateFromFileName(excelFile.name);
        let saveTarget = 'new_session';
        let overwriteTargetId = '';
        let chosenEffDate = detectedExcelEff || '';
        let hasChosenEffFromModal = false;
        let owConfirmRes = null;
        let owTargetSess = null;

        if (state.fetData) {
          const choice = await openTkbImportModeModal(parsed, excelFile.name, 'excel', null, detectedExcelEff);
          if (!choice) return;
          if (choice.mode !== 'replace_all') {
            await applyMergedTkbResult(parsed, excelFile.name, choice);
            return;
          }
          saveTarget = choice.saveTarget || 'new_session';
          overwriteTargetId = choice.overwriteTargetId || '';
          chosenEffDate = choice.effectiveDate !== undefined ? choice.effectiveDate : detectedExcelEff;
          hasChosenEffFromModal = choice.effectiveDate !== undefined;
        } else {
          const mInfo = await findMatchingSessionsForImport(detectedExcelEff || state.settings.effectiveDate || '', excelFile.name);
          if (mInfo.sameDateSessions.length > 0 || mInfo.sameFileSessions.length > 0) {
            const owChoice = await openSessionOverwriteChoiceModal(parsed, excelFile.name, detectedExcelEff, mInfo);
            if (!owChoice) return;
            saveTarget = owChoice.saveTarget || 'new_session';
            overwriteTargetId = owChoice.overwriteTargetId || '';
            chosenEffDate = owChoice.effectiveDate !== undefined ? owChoice.effectiveDate : detectedExcelEff;
            hasChosenEffFromModal = owChoice.effectiveDate !== undefined;
          }
        }

        if (saveTarget === 'overwrite_session' && overwriteTargetId && window.SessionStore) {
          owTargetSess = await window.SessionStore.getSession(overwriteTargetId);
          if (owTargetSess) {
            const estCls = parsed.studentSets && parsed.studentSets.auto ? parsed.studentSets.auto.length : 0;
            const estTea = Array.isArray(parsed.teachers) ? parsed.teachers.length : 0;
            owConfirmRes = await confirmSessionOverwrite(owTargetSess, {
              fileName: excelFile.name,
              effectiveDate: hasChosenEffFromModal ? chosenEffDate : (detectedExcelEff || state.settings.effectiveDate || ''),
              classCount: estCls,
              teacherCount: estTea,
              isMergeUpdate: false
            });
            if (!owConfirmRes) {
              showToast('Đã hủy lưu đè phiên TKB.');
              return;
            }
          }
        }

        if (hasChosenEffFromModal || detectedExcelEff) {
          const finalEff = hasChosenEffFromModal ? chosenEffDate : detectedExcelEff;
          state.settings.effectiveDate = finalEff;
          state.settings.effectiveDateCustom = true;
          if (els.inpEffectiveDate) els.inpEffectiveDate.value = finalEff;
          updateSettingsEffectiveDateWeekdayHint();
          persistSettings();
        }
        state.fetData = parsed;
        state.rawFetXml = '';
        state.loadedFileName = excelFile.name;
        if (window.TkbDirectEditor && typeof window.TkbDirectEditor.resetSessionState === 'function') {
          window.TkbDirectEditor.resetSessionState();
        }
        state.selectedName = '';
        rebuildAllSchedules(false);
        const fmt = parsed.detectedFormat ? ` (${parsed.detectedFormat})` : '';
        const serializedExcel = window.SessionStore.serializeFetData(parsed);

        if (owTargetSess && owConfirmRes) {
          const resOw = await overwriteExistingSessionRecord(
            owTargetSess,
            'excel',
            excelFile.name,
            { serializedFetData: serializedExcel },
            state.settings.effectiveDate,
            owConfirmRes
          );
          const pNote = (resOw && resOw.pRes && resOw.pRes.checkedSlots > 0)
            ? (resOw.pRes.conflicts.length > 0 ? ` • ⚠️ Tab 6 có ${resOw.pRes.conflicts.length} trùng lịch` : ' • Tab 6: 0 trùng lịch mới')
            : '';
          showToast(`✓ Đã lưu đè "${resOw.updatedObj.name}" (${state.classesList.length} Lớp, ${state.teachersList.length} GV)${fmt}${pNote} — Có nút ↩️ Khôi phục bản cũ ở Tab 1!`);
        } else {
          await saveNewSessionRecord('excel', excelFile.name, { serializedFetData: serializedExcel });
          const monInfo = getMondayAdjustmentInfo(state.settings.effectiveDate);
          const monWarn = (monInfo.valid && !monInfo.isMonday)
            ? ` • ⚠️ Ngày ${state.settings.effectiveDate} là ${monInfo.weekdayLabel} (không phải Thứ 2)`
            : '';
          showToast(`Đã nạp Excel: ${state.classesList.length} Lớp & ${state.teachersList.length} Giáo viên${fmt}${monWarn}`);
        }
        runWebLeaveCheckOnUpload(excelFile.name);
      } catch (err) {
        showAppAlertModal('Lỗi đọc file Excel/CSV:\n' + (err.message || String(err)));
      }
      return;
    }

    const fetFile = files.find((f) => /\.fet$/i.test(f.name)) || files[0];
    const auxXmlFile = files.find((f) => f !== fetFile && /activities.*\.xml$/i.test(f.name));

    try {
      const text = await fetFile.text();
      let auxText = '';
      if (auxXmlFile) auxText = await auxXmlFile.text();
      const detectedFetEff = extractEffectiveDateFromFileName(fetFile.name);
      const parsedInc = window.FETParser.parseFetXml(text);
      if (auxText) window.FETParser.mergeActivitiesXml(parsedInc, auxText);

      let saveTarget = 'new_session';
      let overwriteTargetId = '';
      let chosenEffDate = detectedFetEff || '';
      let hasChosenEffFromModal = false;
      let owConfirmRes = null;
      let owTargetSess = null;

      if (state.fetData) {
        const choice = await openTkbImportModeModal(parsedInc, fetFile.name, 'fet', { xmlString: text, auxXmlString: auxText }, detectedFetEff);
        if (!choice) return;
        if (choice.mode !== 'replace_all') {
          await applyMergedTkbResult(parsedInc, fetFile.name, choice);
          return;
        }
        saveTarget = choice.saveTarget || 'new_session';
        overwriteTargetId = choice.overwriteTargetId || '';
        chosenEffDate = choice.effectiveDate !== undefined ? choice.effectiveDate : detectedFetEff;
        hasChosenEffFromModal = choice.effectiveDate !== undefined;
      } else {
        const mInfo = await findMatchingSessionsForImport(detectedFetEff || state.settings.effectiveDate || '', fetFile.name);
        if (mInfo.sameDateSessions.length > 0 || mInfo.sameFileSessions.length > 0) {
          const owChoice = await openSessionOverwriteChoiceModal(parsedInc, fetFile.name, detectedFetEff, mInfo);
          if (!owChoice) return;
          saveTarget = owChoice.saveTarget || 'new_session';
          overwriteTargetId = owChoice.overwriteTargetId || '';
          chosenEffDate = owChoice.effectiveDate !== undefined ? owChoice.effectiveDate : detectedFetEff;
          hasChosenEffFromModal = owChoice.effectiveDate !== undefined;
        }
      }

      if (saveTarget === 'overwrite_session' && overwriteTargetId && window.SessionStore) {
        owTargetSess = await window.SessionStore.getSession(overwriteTargetId);
        if (owTargetSess) {
          const estCls = parsedInc.studentSets && parsedInc.studentSets.auto ? parsedInc.studentSets.auto.length : 0;
          const estTea = Array.isArray(parsedInc.teachers) ? parsedInc.teachers.length : 0;
          owConfirmRes = await confirmSessionOverwrite(owTargetSess, {
            fileName: fetFile.name,
            effectiveDate: hasChosenEffFromModal ? chosenEffDate : (detectedFetEff || state.settings.effectiveDate || ''),
            classCount: estCls,
            teacherCount: estTea,
            isMergeUpdate: false
          });
          if (!owConfirmRes) {
            showToast('Đã hủy lưu đè phiên TKB.');
            return;
          }
        }
      }

      if (hasChosenEffFromModal || detectedFetEff) {
        const finalEff = hasChosenEffFromModal ? chosenEffDate : detectedFetEff;
        state.settings.effectiveDate = finalEff;
        state.settings.effectiveDateCustom = true;
        if (els.inpEffectiveDate) els.inpEffectiveDate.value = finalEff;
        updateSettingsEffectiveDateWeekdayHint();
        persistSettings();
      }
      loadFetXmlString(text, fetFile.name);
      if (auxText && state.fetData) {
        window.FETParser.mergeActivitiesXml(state.fetData, auxText);
        rebuildAllSchedules(true);
        showToast('Đã ghép thêm dữ liệu giờ học từ ' + auxXmlFile.name);
      }

      if (owTargetSess && owConfirmRes) {
        const resOw = await overwriteExistingSessionRecord(
          owTargetSess,
          'fet',
          fetFile.name,
          { xmlString: text, auxXmlString: auxText },
          state.settings.effectiveDate,
          owConfirmRes
        );
        const pNote = (resOw && resOw.pRes && resOw.pRes.checkedSlots > 0)
          ? (resOw.pRes.conflicts.length > 0 ? ` • ⚠️ Tab 6 có ${resOw.pRes.conflicts.length} trùng lịch` : ' • Tab 6: 0 trùng lịch mới')
          : '';
        showToast(`✓ Đã lưu đè "${resOw.updatedObj.name}" (${state.classesList.length} Lớp, ${state.teachersList.length} GV)${pNote} — Có nút ↩️ Khôi phục bản cũ ở Tab 1!`);
      } else {
        await saveNewSessionRecord('fet', fetFile.name, {
          xmlString: text,
          auxXmlString: auxText
        });
        const monInfo = getMondayAdjustmentInfo(state.settings.effectiveDate);
        if (monInfo.valid && !monInfo.isMonday) {
          showToast(`⚠️ Lưu ý: Ngày áp dụng ${state.settings.effectiveDate} là ${monInfo.weekdayLabel} (không phải Thứ 2) — có thể sửa nhanh về ${monInfo.suggestedMonday}!`);
        }
      }
      runWebLeaveCheckOnUpload(fetFile.name);
    } catch (err) {
      showAppAlertModal('Lỗi đọc file FET:\n' + (err.message || String(err)));
    }
  }

  function getEffectiveDateSuffix() {
    const raw = String((state.settings && state.settings.effectiveDate) || '').trim();
    if (!raw) return '';
    const cleaned = raw.replace(/[\/\\:*?"<>|\s]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return cleaned ? `-AD-${cleaned}` : '';
  }

  function buildPngFilename(type, itemObj, usedSet) {
    const keepUnicode = state.settings.filenameMode === 'unicode';
    const prefix = type === 'class' ? (keepUnicode ? 'TKB_Lớp_' : 'TKB_Lop_') : 'TKB_GV_';
    const targetLabel = itemObj.displayName || itemObj.name;
    const clean = window.ZipExporter.sanitizeFilename(targetLabel, keepUnicode);
    const dateSuffix = getEffectiveDateSuffix();
    const uniqueBase = window.ZipExporter.makeUniqueName(prefix + clean + dateSuffix, usedSet);
    return uniqueBase + '.png';
  }

  function buildExcelFilename(type, itemObj) {
    const keepUnicode = state.settings.filenameMode === 'unicode';
    const prefix = type === 'class' ? (keepUnicode ? 'TKB_Lớp_' : 'TKB_Lop_') : 'TKB_GV_';
    const targetLabel = itemObj.displayName || itemObj.name;
    const clean = window.ZipExporter.sanitizeFilename(targetLabel, keepUnicode);
    return `${prefix}${clean}${getEffectiveDateSuffix()}.xlsx`;
  }

  async function downloadCurrentExcel() {
    const entity = getSelectedEntityObj();
    if (!entity || !state.gridSpec || !window.ExcelTkbImporter) return;
    try {
      const fname = buildExcelFilename(state.selectedType, entity);
      const res = await window.ExcelTkbImporter.exportEntityExcel(
        state.selectedType,
        entity,
        state.gridSpec,
        state.settings,
        fname
      );
      if (res && res.cancelled) {
        showToast('Đã hủy lưu file Excel.');
        return;
      }
      showToast(res && res.path ? `Đã lưu Excel: ${res.path}` : `Đã xuất file Excel: ${fname}`);
    } catch (err) {
      showAppAlertModal('Không thể xuất Excel: ' + (err.message || err));
    }
  }

  function buildShortListsForExcel() {
    const shortResolver = window.FETParser.createNameResolver(state.fetData, {
      useLongNames: false,
      useFetLongNames: false,
      customTeachers: state.nameMaps.teachers,
      customSubjects: state.nameMaps.subjects,
      customClasses: state.nameMaps.classes
    });
    const ttOpts = Object.assign({}, state.settings, getVirtualFilterOpts());
    const shortClassesList = state.classesList.map((cls) => ({
      name: cls.name,
      displayName: shortResolver.student(cls.name) || cls.name,
      timetable: window.FETParser.buildEntityTimetable(state.fetData, state.gridSpec, 'class', cls.name, shortResolver, ttOpts)
    }));
    const shortTeachersList = state.teachersList.map((t) => ({
      name: t.name,
      displayName: shortResolver.teacher(t.name) || t.name,
      timetable: window.FETParser.buildEntityTimetable(state.fetData, state.gridSpec, 'teacher', t.name, shortResolver, ttOpts)
    }));
    return { shortClassesList, shortTeachersList };
  }

  async function downloadFull6SheetsExcel(only6Sheets) {
    if (!state.fetData || !state.gridSpec || !window.ExcelTkbImporter || !window.ExcelTkbImporter.exportFull6SheetsExcel) return;
    try {
      const baseFet = state.loadedFileName.replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '').replace(/_data_and_timetable$/i, '');
      const cleanBase = window.ZipExporter.sanitizeFilename(baseFet, state.settings.filenameMode === 'unicode');
      const fname = only6Sheets
        ? `TKB 6 Sheet - ${cleanBase.replace(/_/g, ' ')}${getEffectiveDateSuffix().replace(/_/g, '-')}.xlsx`
        : `TKB Tron bo 10 Sheet - ${cleanBase.replace(/_/g, ' ')}${getEffectiveDateSuffix().replace(/_/g, '-')}.xlsx`;

      const { shortClassesList, shortTeachersList } = buildShortListsForExcel();

      const res = await window.ExcelTkbImporter.exportFull6SheetsExcel(
        state.classesList,
        state.teachersList,
        state.gridSpec,
        state.settings,
        fname,
        shortClassesList,
        shortTeachersList,
        Boolean(only6Sheets)
      );
      if (res && res.cancelled) {
        showToast('Đã hủy lưu file Excel.');
        return;
      }
      const label = only6Sheets ? '6 sheet (Mẫu quản lý)' : 'trọn bộ 10 sheet';
      showToast(res && res.path ? `Đã lưu Excel ${label}: ${res.path}` : `Đã xuất Excel ${label}: ${fname}`);
    } catch (err) {
      showAppAlertModal('Không thể xuất Excel: ' + (err.message || err));
    }
  }

  async function writeBlobToDirectoryHandle(dirHandle, filename, blob) {
    const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
  }

  async function exportWeeklyPackage() {
    if (!state.fetData || !state.gridSpec) {
      showToast('Vui lòng nạp dữ liệu TKB trước khi xuất trọn gói!');
      return;
    }
    const tasks = getExportTasks('all');
    if (!tasks.length) {
      showToast('Không có Lớp hoặc Giáo viên nào để xuất!');
      return;
    }

    let rootDirHandle = null;
    if (typeof window.showDirectoryPicker === 'function') {
      try {
        rootDirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      } catch (err) {
        if (err && err.name === 'AbortError') {
          showToast('Đã hủy xuất trọn gói tuần mới.');
          return;
        }
        rootDirHandle = null;
      }
    }

    const suffix = getEffectiveDateSuffix();
    const pkgName = `TKB_TronGoi${suffix || '_TuanMoi'}`;
    const totalSteps = tasks.length + 3;
    openProgressModal('Đang xuất trọn gói tuần mới (Ảnh + PDF + Excel)...', totalSteps);

    try {
      let pkgDir = null;
      let lopDir = null;
      let gvDir = null;
      const zipEntries = [];

      if (rootDirHandle) {
        pkgDir = await rootDirHandle.getDirectoryHandle(pkgName, { create: true });
        lopDir = await pkgDir.getDirectoryHandle('Lop', { create: true });
        gvDir = await pkgDir.getDirectoryHandle('Giao_Vien', { create: true });
      }

      const offCanvas = document.createElement('canvas');
      const usedClassNames = new Set();
      const usedTeacherNames = new Set();
      const pdfPages = [];

      for (let i = 0; i < tasks.length; i++) {
        if (state.cancelExportRequested) {
          closeProgressModal();
          showToast('Đã hủy xuất trọn gói tuần mới.');
          return;
        }
        const task = tasks[i];
        const label = task.item.displayName || task.item.name;
        updateProgressModal(i, totalSteps, `Đang xuất ảnh & PDF: ${task.type === 'class' ? 'Lớp' : 'GV'} ${label}`);

        window.CanvasRenderer.renderTimetableToCanvas(offCanvas, state.gridSpec, task.item.timetable, state.settings);
        const pngBlob = await window.CanvasRenderer.canvasToBlob(offCanvas);
        const jpegBytes = await window.ZipExporter.canvasToJpegBytes(offCanvas, 0.94);
        pdfPages.push({ jpegBytes, width: offCanvas.width, height: offCanvas.height });

        const usedSet = task.type === 'class' ? usedClassNames : usedTeacherNames;
        const fileName = buildPngFilename(task.type, task.item, usedSet);
        if (pkgDir) {
          await writeBlobToDirectoryHandle(task.type === 'class' ? lopDir : gvDir, fileName, pngBlob);
        } else {
          const bytes = new Uint8Array(await pngBlob.arrayBuffer());
          zipEntries.push({ path: `${task.type === 'class' ? 'Lop' : 'Giao_Vien'}/${fileName}`, data: bytes });
        }
      }

      // 1. PDF A4 trọn bộ
      updateProgressModal(tasks.length, totalSteps, 'Đang tạo file PDF A4 trọn bộ...');
      const pdfBlob = window.ZipExporter.buildA4PdfBlob(pdfPages);
      const pdfName = `TKB_TronBo_A4${suffix}.pdf`;
      if (pkgDir) {
        await writeBlobToDirectoryHandle(pkgDir, pdfName, pdfBlob);
      } else {
        zipEntries.push({ path: pdfName, data: new Uint8Array(await pdfBlob.arrayBuffer()) });
      }

      // 2. Excel 10 sheet chuẩn nhà trường
      updateProgressModal(tasks.length + 1, totalSteps, 'Đang tạo file Excel 10 sheet...');
      const { shortClassesList, shortTeachersList } = buildShortListsForExcel();
      const excel10Blob = window.ExcelTkbImporter.buildFull6SheetsExcelBlob(
        state.classesList,
        state.teachersList,
        state.gridSpec,
        state.settings,
        shortClassesList,
        shortTeachersList
      );
      const excel10Name = `TKB_TronBo_10Sheet${suffix}.xlsx`;
      if (pkgDir) {
        await writeBlobToDirectoryHandle(pkgDir, excel10Name, excel10Blob);
      } else {
        zipEntries.push({ path: excel10Name, data: new Uint8Array(await excel10Blob.arrayBuffer()) });
      }

      // 3. Bảng GV không có tiết cả tuần
      updateProgressModal(tasks.length + 2, totalSteps, 'Đang tạo Bảng GV không có tiết cả tuần...');
      const matrixSheet = buildWeeklyFreeMatrixSheet('');
      const freeBlob = window.ExcelTkbImporter.createWorkbook([matrixSheet]);
      const freeName = `Bang_GV_Ranh_Ca_Tuan${suffix}.xlsx`;
      if (pkgDir) {
        await writeBlobToDirectoryHandle(pkgDir, freeName, freeBlob);
        updateProgressModal(totalSteps, totalSteps, 'Hoàn tất!');
        closeProgressModal();
        showToast(`Đã xuất trọn gói tuần mới vào thư mục "${pkgName}" (${tasks.length} ảnh PNG, PDF A4, Excel 10 sheet & Bảng GV không có tiết)!`);
      } else {
        zipEntries.push({ path: freeName, data: new Uint8Array(await freeBlob.arrayBuffer()) });
        updateProgressModal(totalSteps, totalSteps, 'Đang nén gói .ZIP...');
        const zipBlob = window.ZipExporter.createZipBlob(zipEntries);
        const res = await window.ZipExporter.triggerBlobDownload(zipBlob, `${pkgName}.zip`);
        closeProgressModal();
        if (res && res.cancelled) {
          showToast('Đã hủy lưu file trọn gói .ZIP.');
          return;
        }
        showToast(res && res.path ? `Đã lưu trọn gói tuần mới: ${res.path}` : `Đã xuất trọn gói ${pkgName}.zip!`);
      }
    } catch (err) {
      closeProgressModal();
      showAppAlertModal('Có lỗi khi xuất trọn gói tuần mới:\n' + (err.message || String(err)));
    }
  }

  async function downloadAllExcel() {
    if (!state.fetData || !state.gridSpec || !window.ExcelTkbImporter) return;
    try {
      const baseFet = state.loadedFileName.replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '').replace(/_data_and_timetable$/i, '');
      const cleanBase = window.ZipExporter.sanitizeFilename(baseFet || 'Thoi_Khoa_Bieu', false);
      const fname = `TKB_TongHop_${cleanBase}${getEffectiveDateSuffix()}.xlsx`;
      const res = await window.ExcelTkbImporter.exportAllExcel(
        state.classesList,
        state.teachersList,
        state.gridSpec,
        state.settings,
        fname
      );
      if (res && res.cancelled) {
        showToast('Đã hủy lưu file Excel tổng hợp.');
        return;
      }
      showToast(res && res.path ? `Đã lưu Excel tổng hợp: ${res.path}` : `Đã xuất Excel tổng hợp: ${fname}`);
    } catch (err) {
      showAppAlertModal('Không thể xuất Excel tổng hợp: ' + (err.message || err));
    }
  }

  async function exportBatchExcelZip(scope) {
    const tasks = getExportTasks(scope);
    if (!tasks.length) {
      showToast('Không có Lớp hoặc Giáo viên nào để xuất Excel!');
      return;
    }

    openProgressModal(`Đang xuất hàng loạt ${tasks.length} file Excel (.xlsx)...`, tasks.length);
    const zipFiles = [];
    const usedClassNames = new Set();
    const usedTeacherNames = new Set();

    try {
      for (let i = 0; i < tasks.length; i++) {
        if (state.cancelExportRequested) {
          closeProgressModal();
          showToast('Đã hủy quá trình xuất Excel hàng loạt.');
          return;
        }
        const task = tasks[i];
        const label = task.item.displayName || task.item.name;
        updateProgressModal(i, tasks.length, `Đang tạo Excel: ${task.type === 'class' ? 'Lớp' : 'GV'} ${label}`);

        const blob = window.ExcelTkbImporter.buildEntityExcelBlob(task.type, task.item, state.gridSpec, state.settings);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const usedSet = task.type === 'class' ? usedClassNames : usedTeacherNames;
        const folder = task.type === 'class' ? 'Lop/' : 'Giao_Vien/';
        const rawBase = buildExcelFilename(task.type, task.item).replace(/\.xlsx$/i, '');
        const uniqueName = window.ZipExporter.makeUniqueName(rawBase, usedSet) + '.xlsx';
        zipFiles.push({ path: folder + uniqueName, data: bytes });
      }

      updateProgressModal(tasks.length, tasks.length, 'Đang nén thành file .ZIP...');
      const zipBlob = window.ZipExporter.createZipBlob(zipFiles);
      const baseFet = state.loadedFileName.replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '').replace(/_data_and_timetable$/i, '');
      const cleanBase = window.ZipExporter.sanitizeFilename(baseFet || 'Thoi_Khoa_Bieu', false);
      const zipName = `Excel_TKB_${cleanBase}${getEffectiveDateSuffix()}.zip`;

      const res = await window.ZipExporter.triggerBlobDownload(zipBlob, zipName);
      closeProgressModal();
      if (res && res.cancelled) {
        showToast('Đã hủy lưu file ZIP Excel.');
        return;
      }
      showToast(res && res.path ? `Đã lưu ${zipFiles.length} file Excel tại: ${res.path}` : `Đã xuất ${zipFiles.length} file Excel vào ${zipName}`);
    } catch (err) {
      closeProgressModal();
      showAppAlertModal('Có lỗi khi xuất Excel hàng loạt:\n' + (err.message || String(err)));
    }
  }

  async function printCurrentPdf() {
    const entity = getSelectedEntityObj();
    if (!entity || !state.gridSpec || !window.ZipExporter || !window.ZipExporter.buildA4PdfBlob) return;
    try {
      const offCanvas = document.createElement('canvas');
      window.CanvasRenderer.renderTimetableToCanvas(offCanvas, state.gridSpec, entity.timetable, state.settings);
      const jpegBytes = await window.ZipExporter.canvasToJpegBytes(offCanvas, 0.94);
      const pdfBlob = window.ZipExporter.buildA4PdfBlob([
        { jpegBytes, width: offCanvas.width, height: offCanvas.height }
      ]);
      const pdfName = buildPngFilename(state.selectedType, entity, new Set()).replace(/\.png$/i, '.pdf');
      const res = await window.ZipExporter.triggerBlobDownload(pdfBlob, pdfName);
      if (res && res.cancelled) {
        showToast('Đã hủy lưu file PDF.');
        return;
      }
      showToast(res && res.path ? `Đã lưu PDF: ${res.path}` : `Đã xuất file PDF: ${pdfName}`);
    } catch (err) {
      showAppAlertModal('Không thể xuất PDF: ' + (err.message || err));
    }
  }

  async function printBatchPdf(scope) {
    const tasks = getExportTasks(scope);
    if (!tasks.length) {
      showToast('Không có Lớp hoặc Giáo viên nào để xuất PDF!');
      return;
    }
    if (!window.ZipExporter || !window.ZipExporter.buildA4PdfBlob) return;

    openProgressModal(`Đang tạo file PDF ${tasks.length} trang A4 ngang...`, tasks.length);
    const pages = [];
    const offCanvas = document.createElement('canvas');

    try {
      for (let i = 0; i < tasks.length; i++) {
        if (state.cancelExportRequested) {
          closeProgressModal();
          showToast('Đã hủy quá trình xuất PDF.');
          return;
        }
        const task = tasks[i];
        const label = task.item.displayName || task.item.name;
        updateProgressModal(i, tasks.length, `Đang tạo trang ${i + 1}/${tasks.length}: ${label}`);
        window.CanvasRenderer.renderTimetableToCanvas(offCanvas, state.gridSpec, task.item.timetable, state.settings);
        const jpegBytes = await window.ZipExporter.canvasToJpegBytes(offCanvas, 0.94);
        pages.push({ jpegBytes, width: offCanvas.width, height: offCanvas.height });
        await new Promise((r) => setTimeout(r, 5));
      }

      updateProgressModal(tasks.length, tasks.length, 'Đang đóng gói file PDF...');
      const pdfBlob = window.ZipExporter.buildA4PdfBlob(pages);
      closeProgressModal();

      const baseFet = state.loadedFileName.replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '').replace(/_data_and_timetable$/i, '');
      const cleanBase = window.ZipExporter.sanitizeFilename(baseFet || 'TKB', state.settings.filenameMode === 'unicode');
      const scopeMap = { all: 'TronBo', classes: 'CacLop', teachers: 'GiaoVien', checked: 'DaChon' };
      const pdfName = `TKB_${scopeMap[scope] || 'PDF'}_${cleanBase}${getEffectiveDateSuffix()}.pdf`;

      const res = await window.ZipExporter.triggerBlobDownload(pdfBlob, pdfName);
      if (res && res.cancelled) {
        showToast('Đã hủy lưu file PDF.');
        return;
      }
      showToast(res && res.path ? `Đã lưu PDF (${pages.length} trang): ${res.path}` : `Đã xuất file PDF (${pages.length} trang): ${pdfName}`);
    } catch (err) {
      closeProgressModal();
      showAppAlertModal('Lỗi khi tạo file PDF: ' + (err.message || err));
    }
  }

  async function exportMasterPosterPng() {
    if (!state.fetData || !state.gridSpec || !state.classesList.length) {
      showToast('Chưa có dữ liệu Lớp học để xuất TKB Tổng.');
      return;
    }

    try {
      const classes = state.classesList;
      const gridSpec = state.gridSpec;
      const s = state.settings || {};

      const dayColW = 74;
      const sessColW = 58;
      const perColW = 46;
      const clsColW = Math.max(110, Math.min(155, Math.floor(2400 / Math.max(1, classes.length))));
      const headerH = 128;
      const tableHeadH = 44;
      const rowH = 40;
      const pad = 32;

      const totalRows = gridSpec.columns.length * gridSpec.sessions.reduce((acc, sess) => acc + sess.rows.length, 0);
      const tableW = dayColW + sessColW + perColW + classes.length * clsColW;
      const width = tableW + pad * 2;
      const height = headerH + tableHeadH + totalRows * rowH + pad * 2 + 24;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Header Banner
      ctx.fillStyle = '#1e3a8a';
      ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('THỜI KHÓA BIỂU TỔNG HỢP TOÀN TRƯỜNG', width / 2, pad + 32);

      const subParts = [];
      if (s.schoolName) subParts.push(s.schoolName.toUpperCase());
      if (s.semesterText) subParts.push(s.semesterText);
      if (s.effectiveDate) subParts.push(`Áp dụng từ: ${s.effectiveDate}`);
      ctx.fillStyle = '#334155';
      ctx.font = '600 20px "Segoe UI", Arial, sans-serif';
      ctx.fillText(subParts.join('  •  '), width / 2, pad + 76);

      const tLeft = pad;
      const tTop = pad + headerH - 16;

      // Table Header
      ctx.fillStyle = '#1e40af';
      ctx.fillRect(tLeft, tTop, tableW, tableHeadH);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Thứ', tLeft + dayColW / 2, tTop + tableHeadH / 2);
      ctx.fillText('Buổi', tLeft + dayColW + sessColW / 2, tTop + tableHeadH / 2);
      ctx.fillText('Tiết', tLeft + dayColW + sessColW + perColW / 2, tTop + tableHeadH / 2);

      classes.forEach((cls, idx) => {
        const x = tLeft + dayColW + sessColW + perColW + idx * clsColW;
        ctx.fillText(cls.displayName || cls.name, x + clsColW / 2, tTop + tableHeadH / 2);
      });

      // Rows
      let curRow = 0;
      gridSpec.columns.forEach((col, cIdx) => {
        const dayStartRow = curRow;
        const dayRowCount = gridSpec.sessions.reduce((acc, sess) => acc + sess.rows.length, 0);

        gridSpec.sessions.forEach((sess, sIdx) => {
          const sessStartRow = curRow;
          const sessLabel = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';

          sess.rows.forEach((rowDef, rIdx) => {
            const y = tTop + tableHeadH + curRow * rowH;

            // Alternate session tint
            ctx.fillStyle = sIdx === 1 ? '#f8fafc' : '#ffffff';
            ctx.fillRect(tLeft + dayColW + sessColW, y, tableW - dayColW - sessColW, rowH);

            // Period number
            ctx.fillStyle = '#1e293b';
            ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
            ctx.fillText(rowDef.label, tLeft + dayColW + sessColW + perColW / 2, y + rowH / 2);

            // Class cells
            classes.forEach((cls, clsIdx) => {
              const x = tLeft + dayColW + sessColW + perColW + clsIdx * clsColW;
              const effTt = getOutputTimetable(cls.timetable);
              const entries =
                effTt && effTt.cells && effTt.cells[sIdx] && effTt.cells[sIdx][rIdx]
                  ? effTt.cells[sIdx][rIdx][cIdx]
                  : [];
              if (entries && entries.length) {
                const e = entries[0];
                const subj = e.subject || '';
                const tea = (e.teachers || []).join(', ');
                ctx.fillStyle = '#0f172a';
                ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
                ctx.fillText(subj.slice(0, 14), x + clsColW / 2, y + rowH * 0.34);
                if (tea) {
                  ctx.fillStyle = '#475569';
                  ctx.font = '11.5px "Segoe UI", Arial, sans-serif';
                  ctx.fillText(tea.slice(0, 16), x + clsColW / 2, y + rowH * 0.72);
                }
              }
            });

            // Horizontal row line
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(tLeft + dayColW + sessColW, y + rowH);
            ctx.lineTo(tLeft + tableW, y + rowH);
            ctx.stroke();

            curRow++;
          });

          // Session merged cell
          const sy = tTop + tableHeadH + sessStartRow * rowH;
          const sh = sess.rows.length * rowH;
          ctx.fillStyle = sIdx === 0 ? '#eff6ff' : '#fef3c7';
          ctx.fillRect(tLeft + dayColW, sy, sessColW, sh);
          ctx.fillStyle = sIdx === 0 ? '#1e40af' : '#92400e';
          ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
          ctx.fillText(sessLabel, tLeft + dayColW + sessColW / 2, sy + sh / 2);
          ctx.strokeStyle = '#94a3b8';
          ctx.strokeRect(tLeft + dayColW, sy, sessColW, sh);
        });

        // Day merged cell
        const dy = tTop + tableHeadH + dayStartRow * rowH;
        const dh = dayRowCount * rowH;
        ctx.fillStyle = cIdx % 2 === 0 ? '#f1f5f9' : '#e2e8f0';
        ctx.fillRect(tLeft, dy, dayColW, dh);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
        ctx.fillText(col.label, tLeft + dayColW / 2, dy + dh / 2);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tLeft, dy, tableW, dh);
      });

      // Vertical lines
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      for (let i = 0; i <= classes.length; i++) {
        const x = tLeft + dayColW + sessColW + perColW + i * clsColW;
        ctx.beginPath();
        ctx.moveTo(x, tTop);
        ctx.lineTo(x, tTop + tableHeadH + totalRows * rowH);
        ctx.stroke();
      }
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 2;
      ctx.strokeRect(tLeft, tTop, tableW, tableHeadH + totalRows * rowH);

      const blob = await window.CanvasRenderer.canvasToBlob(canvas);
      const baseFet = state.loadedFileName.replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '').replace(/_data_and_timetable$/i, '');
      const cleanBase = window.ZipExporter.sanitizeFilename(baseFet || 'ToanTruong', false);
      const fname = `TKB_Tong_ToanTruong_${cleanBase}${getEffectiveDateSuffix()}.png`;
      const res = await window.ZipExporter.triggerBlobDownload(blob, fname);
      if (res && res.cancelled) {
        showToast('Đã hủy lưu ảnh TKB Tổng.');
        return;
      }
      showToast(res && res.path ? `Đã lưu ảnh TKB Tổng: ${res.path}` : `Đã xuất ảnh TKB Tổng: ${fname}`);
    } catch (err) {
      showAppAlertModal('Không thể xuất ảnh TKB Tổng:\n' + (err.message || err));
    }
  }

  async function downloadCurrentPng() {
    const entity = getSelectedEntityObj();
    if (!entity) return;
    try {
      const off = document.createElement('canvas');
      window.CanvasRenderer.renderTimetableToCanvas(off, state.gridSpec, entity.timetable, state.settings);
      const blob = await window.CanvasRenderer.canvasToBlob(off);
      const fname = buildPngFilename(state.selectedType, entity, new Set());
      const res = await window.ZipExporter.triggerBlobDownload(blob, fname);
      if (res && res.cancelled) {
        showToast('Đã hủy lưu file.');
        return;
      }
      showToast(res && res.path ? `Đã lưu: ${res.path}` : `Đã tải ảnh: ${fname}`);
    } catch (err) {
      showAppAlertModal('Không thể tải ảnh: ' + err.message);
    }
  }

  async function copyCurrentToClipboard() {
    const entity = getSelectedEntityObj();
    if (!entity) return;
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      showToast('Trình duyệt không hỗ trợ copy trực tiếp. Vui lòng dùng nút Tải ảnh .PNG.');
      return;
    }
    try {
      const off = document.createElement('canvas');
      window.CanvasRenderer.renderTimetableToCanvas(off, state.gridSpec, entity.timetable, state.settings);
      const blob = await window.CanvasRenderer.canvasToBlob(off);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('Đã copy ảnh! Bạn có thể nhấn Ctrl+V vào Zalo hoặc Word.');
    } catch (err) {
      showToast('Không thể copy vào Clipboard: ' + err.message);
    }
  }

  function getExportTasks(scope) {
    const tasks = [];
    if (!state.fetData) return tasks;

    const addClasses = scope === 'all' || scope === 'classes' || scope === 'checked';
    const addTeachers = scope === 'all' || scope === 'teachers' || scope === 'checked';

    if (addClasses) {
      state.classesList.forEach((c) => {
        if (scope !== 'checked' || c.checked) {
          tasks.push({ type: 'class', folder: 'Lop', item: c });
        }
      });
    }
    if (addTeachers) {
      state.teachersList.forEach((t) => {
        if (scope !== 'checked' || t.checked) {
          tasks.push({ type: 'teacher', folder: 'Giao_Vien', item: t });
        }
      });
    }
    return tasks;
  }

  function openProgressModal(title, total) {
    state.cancelExportRequested = false;
    els.progressTitle.textContent = title;
    els.progressSub.textContent = 'Đang chuẩn bị kết xuất...';
    els.progressFill.style.width = '0%';
    els.progressCounter.textContent = `0 / ${total}`;
    els.progressModal.classList.add('visible');
  }

  function updateProgressModal(done, total, label) {
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    els.progressSub.textContent = label;
    els.progressFill.style.width = `${pct}%`;
    els.progressCounter.textContent = `${done} / ${total} (${pct}%)`;
  }

  function closeProgressModal() {
    els.progressModal.classList.remove('visible');
  }

  async function runBatchZipExport(scope) {
    els.exportDropdown.classList.remove('open');
    const tasks = getExportTasks(scope);
    if (tasks.length === 0) {
      showToast('Chưa có mục nào được chọn để xuất!');
      return;
    }

    openProgressModal('Đang xuất bộ ảnh Thời khóa biểu...', tasks.length);
    const offscreenCanvas = document.createElement('canvas');
    const zipFiles = [];
    const usedClassNames = new Set();
    const usedTeacherNames = new Set();

    try {
      for (let i = 0; i < tasks.length; i++) {
        if (state.cancelExportRequested) {
          closeProgressModal();
          showToast('Đã hủy quá trình xuất ảnh.');
          return;
        }

        const task = tasks[i];
        const roleLabel = task.type === 'class' ? 'Lớp' : 'Giáo viên';
        updateProgressModal(
          i,
          tasks.length,
          `Đang vẽ ${roleLabel}: ${task.item.displayName || task.item.name}`
        );

        await new Promise((r) => setTimeout(r, 0));

        window.CanvasRenderer.renderTimetableToCanvas(
          offscreenCanvas,
          state.gridSpec,
          task.item.timetable,
          state.settings
        );

        const blob = await window.CanvasRenderer.canvasToBlob(offscreenCanvas);
        const buf = new Uint8Array(await blob.arrayBuffer());
        const usedSet = task.type === 'class' ? usedClassNames : usedTeacherNames;
        const fileName = buildPngFilename(task.type, task.item, usedSet);

        zipFiles.push({
          path: `${task.folder}/${fileName}`,
          data: buf
        });
      }

      updateProgressModal(tasks.length, tasks.length, 'Đang đóng gói tệp .ZIP...');
      await new Promise((r) => setTimeout(r, 10));

      const zipBlob = window.ZipExporter.createZipBlob(zipFiles);
      const baseFet = state.loadedFileName.replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '').replace(/_data_and_timetable$/i, '');
      const cleanBase = window.ZipExporter.sanitizeFilename(baseFet || 'Thoi_Khoa_Bieu', false);
      const zipName = `Anh_TKB_${cleanBase}${getEffectiveDateSuffix()}.zip`;

      const res = await window.ZipExporter.triggerBlobDownload(zipBlob, zipName);
      closeProgressModal();
      if (res && res.cancelled) {
        showToast('Đã hủy lưu file ZIP.');
        return;
      }
      showToast(res && res.path ? `Đã lưu ${zipFiles.length} ảnh tại: ${res.path}` : `Hoàn tất! Đã xuất ${zipFiles.length} ảnh vào ${zipName}`);
    } catch (err) {
      closeProgressModal();
      showAppAlertModal('Có lỗi khi xuất ảnh hàng loạt:\n' + (err.message || String(err)));
    }
  }

  async function runDirectFolderExport() {
    els.exportDropdown.classList.remove('open');
    if (typeof window.showDirectoryPicker !== 'function') {
      showToast('Trình duyệt không hỗ trợ ghi thẳng thư mục, hệ thống sẽ tải file .ZIP.');
      return runBatchZipExport('all');
    }

    const tasks = getExportTasks('all');
    if (tasks.length === 0) return;

    let rootDirHandle;
    try {
      rootDirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    } catch (_) {
      return;
    }

    openProgressModal('Đang ghi ảnh trực tiếp vào thư mục...', tasks.length);
    const offscreenCanvas = document.createElement('canvas');
    const usedClassNames = new Set();
    const usedTeacherNames = new Set();

    try {
      const classDir = await rootDirHandle.getDirectoryHandle('Lop', { create: true });
      const teacherDir = await rootDirHandle.getDirectoryHandle('Giao_Vien', { create: true });

      for (let i = 0; i < tasks.length; i++) {
        if (state.cancelExportRequested) {
          closeProgressModal();
          showToast('Đã hủy xuất thư mục.');
          return;
        }

        const task = tasks[i];
        updateProgressModal(i, tasks.length, `Đang lưu: ${task.item.displayName || task.item.name}`);
        await new Promise((r) => setTimeout(r, 0));

        window.CanvasRenderer.renderTimetableToCanvas(
          offscreenCanvas,
          state.gridSpec,
          task.item.timetable,
          state.settings
        );

        const blob = await window.CanvasRenderer.canvasToBlob(offscreenCanvas);
        const usedSet = task.type === 'class' ? usedClassNames : usedTeacherNames;
        const fileName = buildPngFilename(task.type, task.item, usedSet);
        const targetDir = task.type === 'class' ? classDir : teacherDir;

        const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
      }

      closeProgressModal();
      showToast(`Đã lưu thành công ${tasks.length} ảnh vào thư mục Lop/ và Giao_Vien/!`);
    } catch (err) {
      closeProgressModal();
      showAppAlertModal('Lỗi khi ghi vào thư mục:\n' + (err.message || String(err)));
    }
  }

  // ==================== MERGED CLASS / MULTI-TEACHER MANUAL EDITOR ====================
  const MERGED_OVERRIDES_STORAGE_KEY = 'fet_merged_overrides_v1';
  const MERGED_GLOBAL_SIG_STORAGE_KEY = 'fet_merged_global_sig_v1';

  function getMergedOverridesKey() {
    return String(state.loadedFileName || '__default__').trim();
  }

  function buildMergedActivitySignature(act) {
    if (!act) return '';
    const students = (act.students || []).slice().sort().join(',');
    const subj = String(act._origSubject !== undefined ? act._origSubject : (act.subject || '')).trim();
    const teachers = (act._origTeachers || act.teachers || []).slice().sort().join(',');
    return `${students}|||${subj}|||${teachers}`;
  }

  function loadGlobalMergedSigStore() {
    try {
      const raw = localStorage.getItem(MERGED_GLOBAL_SIG_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveGlobalMergedSigStore(storeObj) {
    try {
      localStorage.setItem(MERGED_GLOBAL_SIG_STORAGE_KEY, JSON.stringify(storeObj || {}));
    } catch (_) {}
  }

  function loadAllMergedOverridesStore() {
    try {
      const raw = localStorage.getItem(MERGED_OVERRIDES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function loadMergedOverridesForCurrentFile() {
    const store = loadAllMergedOverridesStore();
    return (store && store[getMergedOverridesKey()]) || {};
  }

  function saveMergedOverridesForCurrentFile(overridesObj) {
    try {
      const store = loadAllMergedOverridesStore();
      const key = getMergedOverridesKey();
      if (!overridesObj || Object.keys(overridesObj).length === 0) {
        delete store[key];
      } else {
        store[key] = overridesObj;
      }
      localStorage.setItem(MERGED_OVERRIDES_STORAGE_KEY, JSON.stringify(store));
    } catch (_) {}
  }

  function migrateMergedOverridesForRenamedFile(oldFileName, newFileName) {
    const oldKey = String(oldFileName || '').trim();
    const newKey = String(newFileName || '').trim();
    if (!oldKey || !newKey || oldKey === newKey) return false;
    try {
      const store = loadAllMergedOverridesStore();
      const oldMap = store && store[oldKey];
      if (!oldMap || Object.keys(oldMap).length === 0) return false;
      const curNew = (store && store[newKey]) || {};
      const merged = Object.assign({}, oldMap, curNew);
      store[newKey] = merged;
      localStorage.setItem(MERGED_OVERRIDES_STORAGE_KEY, JSON.stringify(store));
      return true;
    } catch (_) {
      return false;
    }
  }

  function splitTeachersList(raw) {
    return String(raw || '')
      .split(/\s*,\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function applyMergedOverridesToFetData(fetData) {
    if (!fetData || !Array.isArray(fetData.activities)) return;
    const overrides = loadMergedOverridesForCurrentFile();
    const globalSigStore = loadGlobalMergedSigStore();

    fetData.activities.forEach((act) => {
      if (act._origSubject === undefined) act._origSubject = act.subject || '';
      if (!act._origTeachers) act._origTeachers = Array.isArray(act.teachers) ? act.teachers.slice() : [];

      act.subject = act._origSubject;
      act.teachers = act._origTeachers.slice();
      act._classDisplayOverride = null;
      act._manualOverrides = null;

      const sig = buildMergedActivitySignature(act);
      const ov = overrides[act.id] || (sig ? globalSigStore[sig] : null);
      if (!ov) return;

      if (ov.classOverrides || ov.teacherOverrides) {
        act._manualOverrides = {
          classOverrides: ov.classOverrides || {},
          teacherOverrides: ov.teacherOverrides || {}
        };
      } else if (typeof ov.subject === 'string' || typeof ov.teachersText === 'string') {
        const cMap = {};
        (act.students || []).forEach((cls) => {
          cMap[cls] = {
            subject: typeof ov.subject === 'string' ? ov.subject : '',
            teachersText: typeof ov.teachersText === 'string' ? ov.teachersText : ''
          };
        });
        act._manualOverrides = { classOverrides: cMap, teacherOverrides: {} };
      }
    });

    fetData._teacherSpecialtyMap = null;
    fetData._knownSubjectTokens = null;
  }

  function hasSavedOverrideForActivity(act, overrides, globalSigStore) {
    if (!act) return false;
    if (overrides && overrides[act.id]) return true;
    if (act._manualOverrides) {
      const mo = act._manualOverrides;
      const hasCls = mo.classOverrides && Object.keys(mo.classOverrides).length > 0;
      const hasTea = mo.teacherOverrides && Object.keys(mo.teacherOverrides).length > 0;
      if (hasCls || hasTea) return true;
    }
    if (globalSigStore) {
      const sig = buildMergedActivitySignature(act);
      if (sig && globalSigStore[sig]) return true;
    }
    return false;
  }

  function isMergedOrEditableActivity(act, overrides, globalSigStore) {
    if (!act || !act.active) return false;
    if (!state.fetData || !state.fetData.placements || !state.fetData.placements.has(act.id)) return false;
    const filterOpts = getVirtualFilterOpts();
    if (window.FETParser.isVirtualActivity && window.FETParser.isVirtualActivity(act, filterOpts)) return false;
    if (hasSavedOverrideForActivity(act, overrides, globalSigStore)) return true;
    const origTeachers = act._origTeachers || act.teachers || [];
    const origSubject = act._origSubject !== undefined ? act._origSubject : (act.subject || '');
    const sepRe = /[\/;,+&|]/;
    return (
      (act.students && act.students.length > 1) ||
      origTeachers.length > 1 ||
      (act.teachers && act.teachers.length > 1) ||
      sepRe.test(origSubject) ||
      (act.subject && sepRe.test(act.subject))
    );
  }

  function getMergedEditorStats() {
    if (!state.fetData) return { total: 0, unedited: 0 };
    const overrides = loadMergedOverridesForCurrentFile();
    const globalSigStore = loadGlobalMergedSigStore();
    const list = (state.fetData.activities || []).filter((a) => isMergedOrEditableActivity(a, overrides, globalSigStore));
    let unedited = 0;
    list.forEach((a) => {
      if (!hasSavedOverrideForActivity(a, overrides, globalSigStore)) unedited++;
    });
    return { total: list.length, unedited };
  }

  function updateMergedEditorButtonBadge() {
    if (!els.btnOpenMergedEditor) return;
    if (!state.fetData) {
      els.btnOpenMergedEditor.style.display = 'none';
      return;
    }
    const { total, unedited } = getMergedEditorStats();
    if (els.mergedActivityCountBadge) els.mergedActivityCountBadge.textContent = String(total);
    els.btnOpenMergedEditor.style.display = total > 0 ? 'inline-flex' : 'none';
    if (total > 0) {
      const edited = total - unedited;
      if (unedited > 0) {
        els.btnOpenMergedEditor.innerHTML = `⚠️ Sửa tiết ghép (<span id="mergedActivityCountBadge">${edited}/${total}</span>)`;
        els.btnOpenMergedEditor.style.borderColor = '#ef4444';
        els.btnOpenMergedEditor.style.background = '#fef2f2';
        els.btnOpenMergedEditor.style.color = '#b91c1c';
        els.btnOpenMergedEditor.style.fontWeight = '800';
      } else {
        els.btnOpenMergedEditor.innerHTML = `✓ Đã sửa tiết ghép (<span id="mergedActivityCountBadge">${total}/${total}</span>)`;
        els.btnOpenMergedEditor.style.borderColor = '#6ee7b7';
        els.btnOpenMergedEditor.style.background = '#ecfdf5';
        els.btnOpenMergedEditor.style.color = '#065f46';
        els.btnOpenMergedEditor.style.fontWeight = '700';
      }
      els.mergedActivityCountBadge = document.getElementById('mergedActivityCountBadge');
    }
  }

  function formatPlacementLabel(act) {
    if (!state.fetData || !state.fetData.placements) return '';
    const pl = state.fetData.placements.get(act.id);
    if (!pl) return '';
    const durNote = act.duration > 1 ? ` (${act.duration}t)` : '';
    return `${pl.dayName} • T${pl.hourName}${durNote}`;
  }

  function buildEmptyDraftForAct(act) {
    const classOverrides = {};
    (act.students || []).forEach((cls) => {
      classOverrides[cls] = { subject: '', teachersText: '' };
    });
    const teacherOverrides = {};
    (act._origTeachers || act.teachers || []).forEach((t) => {
      teacherOverrides[t] = { mode: 'auto', subject: '', followClass: '', classes: [] };
    });
    return { classOverrides, teacherOverrides };
  }

  function cloneDraftObj(d) {
    const cOut = {};
    Object.keys(d.classOverrides || {}).forEach((k) => {
      cOut[k] = Object.assign({ subject: '', teachersText: '' }, d.classOverrides[k]);
    });
    const tOut = {};
    Object.keys(d.teacherOverrides || {}).forEach((k) => {
      const src = d.teacherOverrides[k] || {};
      tOut[k] = {
        mode: src.mode || 'auto',
        subject: src.subject || '',
        followClass: src.followClass || '',
        classes: Array.isArray(src.classes) ? src.classes.slice() : []
      };
    });
    return { classOverrides: cOut, teacherOverrides: tOut };
  }

  function openMergedEditorModal() {
    if (!state.fetData) {
      showToast('Vui lòng nạp file Thời khóa biểu (.fet hoặc Excel) trước.');
      return;
    }
    const overrides = loadMergedOverridesForCurrentFile();
    const globalSigStore = loadGlobalMergedSigStore();
    const acts = (state.fetData.activities || []).filter((a) => isMergedOrEditableActivity(a, overrides, globalSigStore));
    if (acts.length === 0) {
      showToast('Thời khóa biểu hiện tại không có tiết ghép lớp hoặc ghép nhiều GV nào.');
      return;
    }

    state.meDraft = new Map();
    acts.forEach((act) => {
      const base = buildEmptyDraftForAct(act);
      const ov = act._manualOverrides;
      if (ov) {
        Object.keys(base.classOverrides).forEach((cls) => {
          if (ov.classOverrides && ov.classOverrides[cls]) {
            base.classOverrides[cls] = {
              subject: ov.classOverrides[cls].subject || '',
              teachersText: ov.classOverrides[cls].teachersText || ''
            };
          }
        });
        Object.keys(base.teacherOverrides).forEach((t) => {
          if (ov.teacherOverrides && ov.teacherOverrides[t]) {
            base.teacherOverrides[t] = {
              mode: ov.teacherOverrides[t].mode || 'auto',
              subject: ov.teacherOverrides[t].subject || '',
              followClass: ov.teacherOverrides[t].followClass || '',
              classes: Array.isArray(ov.teacherOverrides[t].classes) ? ov.teacherOverrides[t].classes.slice() : []
            };
          }
        });
      }
      state.meDraft.set(act.id, base);
    });

    if (els.meSearchInput) els.meSearchInput.value = '';
    if (els.meFilterType) els.meFilterType.value = 'all';
    if (els.selMeTeacherNameMode) {
      els.selMeTeacherNameMode.value = state.settings.useLongNames !== false ? 'long' : 'short';
    }
    populateMergedEditorDatalists();
    renderMergedEditorRows();
    els.mergedEditorModal.classList.add('visible');
  }

  function getMergedSuggestedSubjectsForActivity(act, teachersListForAct) {
    const out = [];
    const seen = new Set();
    const pushSubj = (s) => {
      const clean = String(s || '').trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    };
    const origSubj = act._origSubject !== undefined ? act._origSubject : (act.subject || '');
    pushSubj(origSubj);

    // Auto-split specialty subjects for each teacher in this merged activity
    if (window.FETParser.resolveTeacherSubjectForActivity) {
      (teachersListForAct || []).forEach((tName) => {
        pushSubj(window.FETParser.resolveTeacherSubjectForActivity(act, tName, state.fetData));
      });
    }

    // Also include all subjects taught by these teachers in the timetable
    (teachersListForAct || []).forEach((tName) => {
      const tObj = (state.teachersList || []).find((x) => x.name === tName);
      if (tObj) {
        getTeacherSubjectsSet(tObj).forEach((s) => pushSubj(s));
      }
    });

    return out.slice(0, 10);
  }

  function populateMergedEditorDatalists() {
    if (!state.fetData) return;
    if (els.meSubjectsDatalist) {
      const subSet = new Set();
      (state.fetData.subjects || []).forEach((s) => {
        if (s && s.name) subSet.add(s.name.trim());
        if (s && s.longName) subSet.add(s.longName.trim());
      });
      (state.fetData.activities || []).forEach((act) => {
        if (act && act.subject) subSet.add(act.subject.trim());
        if (act && act.subject && act.subject.includes('/') && window.FETParser.resolveTeacherSubjectForActivity) {
          (act.teachers || []).forEach((t) => {
            const sp = window.FETParser.resolveTeacherSubjectForActivity(act, t, state.fetData);
            if (sp) subSet.add(sp.trim());
          });
        }
      });
      const sortedSubs = Array.from(subSet).filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi'));
      els.meSubjectsDatalist.innerHTML = sortedSubs.map((s) => `<option value="${escapeHtmlText(s)}"></option>`).join('');
    }
    if (els.meTeachersDatalist) {
      const teaSet = new Set();
      (state.teachersList || []).forEach((t) => {
        if (t && t.name) teaSet.add(t.name.trim());
        if (t && t.displayName) teaSet.add(t.displayName.trim());
      });
      const sortedTeas = Array.from(teaSet).filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi'));
      els.meTeachersDatalist.innerHTML = sortedTeas.map((t) => `<option value="${escapeHtmlText(t)}"></option>`).join('');
    }
  }

  function closeMergedEditorModal() {
    if (els.mergedEditorModal) els.mergedEditorModal.classList.remove('visible');
    state.meDraft = null;
  }

  function isDraftModified(draft) {
    if (!draft) return false;
    const cMod = Object.values(draft.classOverrides || {}).some((c) => (c.subject || '').trim() || (c.teachersText || '').trim());
    const tMod = Object.values(draft.teacherOverrides || {}).some(
      (t) => (t.mode && t.mode !== 'auto') || (Array.isArray(t.classes) && t.classes.length > 0)
    );
    return cMod || tMod;
  }

  function renderMergedEditorRows() {
    if (!els.meRowsContainer || !state.fetData || !state.meDraft) return;
    const overrides = loadMergedOverridesForCurrentFile();
    const globalSigStore = loadGlobalMergedSigStore();
    const filterType = els.meFilterType ? els.meFilterType.value : 'all';
    const q = (els.meSearchInput ? els.meSearchInput.value : '').trim().toLowerCase();
    const groupSame = !els.chkMeGroupSame || els.chkMeGroupSame.checked;

    const acts = (state.fetData.activities || []).filter((act) => {
      if (!isMergedOrEditableActivity(act, overrides, globalSigStore)) return false;
      const isMultiTea = (act._origTeachers || act.teachers || []).length > 1;
      const isMultiCls = (act.students || []).length > 1;
      const isMultiSubj = (act._origSubject || act.subject || '').includes('/');

      if (filterType === 'multi-teacher' && !isMultiTea) return false;
      if (filterType === 'multi-class' && !isMultiCls) return false;
      if (filterType === 'multi-subject' && !isMultiSubj) return false;

      if (q) {
        const draft = state.meDraft.get(act.id);
        const extra = draft ? JSON.stringify(draft) : '';
        const hay = `${(act.students || []).join(', ')} ${act._origSubject || ''} ${(act._origTeachers || []).join(', ')} ${extra}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const rowGroups = [];
    if (groupSame) {
      const gMap = new Map();
      acts.forEach((act) => {
        const key = `${(act.students || []).join(',')}||${act._origSubject || ''}||${(act._origTeachers || []).join(',')}`;
        if (!gMap.has(key)) {
          gMap.set(key, { acts: [act] });
          rowGroups.push(gMap.get(key));
        } else {
          gMap.get(key).acts.push(act);
        }
      });
    } else {
      acts.forEach((act) => rowGroups.push({ acts: [act] }));
    }

    els.meRowsContainer.innerHTML = '';
    if (rowGroups.length === 0) {
      els.meRowsContainer.innerHTML = '<div style="padding: 28px; text-align: center; color: #94a3b8; font-size: 13px;">Không có tiết ghép nào khớp bộ lọc.</div>';
      return;
    }

    const frag = document.createDocumentFragment();

    // Summary preview table: what will be shown on Class timetable vs Teacher timetable
    const summaryDetails = document.createElement('details');
    summaryDetails.open = true;
    summaryDetails.style.cssText = 'background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;margin-bottom:12px;';
    const summaryTitle = document.createElement('summary');
    summaryTitle.style.cssText = 'cursor:pointer;font-size:13px;font-weight:700;color:#1e3a8a;user-select:none;';
    summaryTitle.textContent = `📋 Bảng đối chiếu hiển thị tiết ghép (${rowGroups.length} nhóm: Tên trên TKB Lớp ↔ Tên trên TKB GV)`;
    summaryDetails.appendChild(summaryTitle);

    const tblWrap = document.createElement('div');
    tblWrap.style.cssText = 'overflow-x:auto;margin-top:8px;max-height:240px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px;background:#fff;';
    const useLongGlobal = !els.selMeTeacherNameMode || els.selMeTeacherNameMode.value !== 'short';
    const fmtTeaSum = (tCode) => {
      if (!useLongGlobal) return tCode;
      const found = (state.teachersList || []).find((x) => x.name === tCode);
      return (found && found.displayName) ? found.displayName : tCode;
    };

    let tblHtml = '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
      '<thead><tr style="background:#eff6ff;color:#1e40af;text-align:left;">' +
      '<th style="padding:7px 9px;border-bottom:1px solid #cbd5e1;width:190px;">Tiết ghép gốc</th>' +
      '<th style="padding:7px 9px;border-bottom:1px solid #cbd5e1;">Hiển thị trên TKB Lớp</th>' +
      '<th style="padding:7px 9px;border-bottom:1px solid #cbd5e1;">Hiển thị trên TKB Giáo viên</th>' +
      '</tr></thead><tbody>';

    rowGroups.forEach((grp) => {
      const firstAct = grp.acts[0];
      const draft = state.meDraft.get(firstAct.id) || buildEmptyDraftForAct(firstAct);
      const origSubj = firstAct._origSubject !== undefined ? firstAct._origSubject : (firstAct.subject || '');
      const origTeachers = firstAct._origTeachers || firstAct.teachers || [];
      const origTeaDisp = origTeachers.map(fmtTeaSum).join(', ');
      const students = firstAct.students || [];
      const times = grp.acts.map(formatPlacementLabel).filter(Boolean).join(', ');

      const clsLines = students.map((cls) => {
        const cOv = draft.classOverrides && draft.classOverrides[cls];
        const s = (cOv && cOv.subject && cOv.subject.trim()) ? cOv.subject.trim() : origSubj;
        const t = (cOv && cOv.teachersText && cOv.teachersText.trim()) ? cOv.teachersText.trim() : (origTeaDisp || '—');
        return `<div style="margin-bottom:2px;"><span style="display:inline-block;background:#dbeafe;color:#1e40af;font-weight:700;padding:1px 6px;border-radius:4px;margin-right:4px;">${escapeHtmlText(cls)}</span> <strong>${escapeHtmlText(s)}</strong> <span style="color:#475569;">(${escapeHtmlText(t)})</span></div>`;
      }).join('') || '<span style="color:#94a3b8;">—</span>';

      const teaLines = origTeachers.map((tCode) => {
        const tOv = draft.teacherOverrides && draft.teacherOverrides[tCode];
        let tSubj = origSubj;
        if (tOv && tOv.mode === 'custom' && tOv.subject && tOv.subject.trim()) {
          tSubj = tOv.subject.trim();
        } else if (tOv && tOv.mode === 'followClass' && tOv.followClass) {
          const fc = draft.classOverrides && draft.classOverrides[tOv.followClass];
          tSubj = (fc && fc.subject && fc.subject.trim()) ? fc.subject.trim() : origSubj;
        } else if (window.FETParser && typeof window.FETParser.resolveTeacherSubjectForActivity === 'function') {
          tSubj = window.FETParser.resolveTeacherSubjectForActivity(firstAct, tCode, state.fetData) || origSubj;
        }
        const tCls = (tOv && Array.isArray(tOv.classes) && tOv.classes.length > 0)
          ? tOv.classes.join(', ')
          : (students.join(', ') || '—');
        return `<div style="margin-bottom:2px;"><span style="display:inline-block;background:#ede9fe;color:#5b21b6;font-weight:700;padding:1px 6px;border-radius:4px;margin-right:4px;">${escapeHtmlText(fmtTeaSum(tCode))}</span> <strong>${escapeHtmlText(tSubj)}</strong> <span style="color:#475569;">(Lớp: ${escapeHtmlText(tCls)})</span></div>`;
      }).join('') || '<span style="color:#94a3b8;">—</span>';

      tblHtml += `<tr style="border-bottom:1px solid #f1f5f9;vertical-align:top;">` +
        `<td style="padding:7px 9px;"><div style="font-weight:700;color:#0f172a;">${escapeHtmlText(origSubj || '(Trống)')}</div><div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtmlText(times)}</div></td>` +
        `<td style="padding:7px 9px;">${clsLines}</td>` +
        `<td style="padding:7px 9px;">${teaLines}</td>` +
        `</tr>`;
    });
    tblHtml += '</tbody></table>';
    tblWrap.innerHTML = tblHtml;
    summaryDetails.appendChild(tblWrap);
    frag.appendChild(summaryDetails);

    rowGroups.forEach((grp) => {
      const firstAct = grp.acts[0];
      const draft = state.meDraft.get(firstAct.id) || buildEmptyDraftForAct(firstAct);
      const origSubj = firstAct._origSubject !== undefined ? firstAct._origSubject : (firstAct.subject || '');
      const origTeachers = firstAct._origTeachers || firstAct.teachers || [];
      const origTeaStr = origTeachers.join(', ');
      const students = firstAct.students || [];
      const modified = isDraftModified(draft);
      const useLongTea = !els.selMeTeacherNameMode || els.selMeTeacherNameMode.value !== 'short';
      const formatTeaLabel = (tCode) => {
        if (!useLongTea) return tCode;
        const found = (state.teachersList || []).find((x) => x.name === tCode);
        return (found && found.displayName) ? found.displayName : tCode;
      };
      const origTeaDisplayStr = origTeachers.map(formatTeaLabel).join(', ');
      const suggestedSubjects = getMergedSuggestedSubjectsForActivity(firstAct, origTeachers);

      const syncGroupDraft = () => {
        const snap = cloneDraftObj(draft);
        grp.acts.forEach((a) => {
          state.meDraft.set(a.id, cloneDraftObj(snap));
        });
      };

      const card = document.createElement('div');
      card.style.cssText = `background: ${modified ? '#fffdf5' : '#ffffff'}; border: 1px solid ${modified ? '#fcd34d' : '#e2e8f0'}; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; box-shadow: 0 1px 2px rgba(15,23,42,0.04);`;

      // Card Header
      const hdr = document.createElement('div');
      hdr.style.cssText = 'display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding-bottom: 8px; border-bottom: 1px solid #f1f5f9; margin-bottom: 8px;';

      const tags = [];
      if (students.length > 1) tags.push('<span style="background:#dbeafe;color:#1d4ed8;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;">Ghép lớp</span>');
      if (origTeachers.length > 1) tags.push('<span style="background:#fef3c7;color:#92400e;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;">Ghép GV</span>');
      if (origSubj.includes('/')) tags.push('<span style="background:#f3e8ff;color:#7e22ce;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;">Môn gộp</span>');
      if (grp.acts.length > 1) tags.push(`<span style="background:#e2e8f0;color:#334155;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;">${grp.acts.length} tiết</span>`);

      const slotsPreview = grp.acts.slice(0, 4).map(formatPlacementLabel).filter(Boolean).join(' • ') + (grp.acts.length > 4 ? ` (+${grp.acts.length - 4})` : '');
      const hdrLeft = document.createElement('div');
      hdrLeft.innerHTML = `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px;font-weight:700;color:#0f172a;"><span>Gốc: ${origSubj || '(Chưa có môn)'}</span><span style="font-weight:500;color:#64748b;">— ${origTeaStr || '(Chưa có GV)'}</span>${tags.join('')}</div><div style="font-size:11px;color:#64748b;margin-top:2px;">${slotsPreview}</div>`;

      const btnReset = document.createElement('button');
      btnReset.type = 'button';
      btnReset.className = 'btn btn-sm btn-ghost';
      btnReset.style.cssText = 'font-size: 11.5px; padding: 3px 8px; color: #64748b;';
      btnReset.textContent = '↺ Khôi phục gốc';
      btnReset.addEventListener('click', () => {
        grp.acts.forEach((a) => state.meDraft.set(a.id, buildEmptyDraftForAct(a)));
        renderMergedEditorRows();
      });

      hdr.appendChild(hdrLeft);
      hdr.appendChild(btnReset);
      card.appendChild(hdr);

      // Two columns: Left = Per Class, Right = Per Teacher
      const grid = document.createElement('div');
      grid.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 12px;';

      // LEFT COLUMN: Per-Class Display Overrides
      const colClass = document.createElement('div');
      colClass.style.cssText = 'background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px;';
      const colClassHdr = document.createElement('div');
      colClassHdr.style.cssText = 'display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;';
      colClassHdr.innerHTML = '<span style="font-size: 11.5px; font-weight: 700; color: #1d4ed8;">🏫 Hiển thị trên TKB từng Lớp</span>';
      if (students.length > 1) {
        const btnCopyAllCls = document.createElement('button');
        btnCopyAllCls.type = 'button';
        btnCopyAllCls.style.cssText = 'border: none; background: #dbeafe; color: #1d4ed8; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 5px; cursor: pointer;';
        btnCopyAllCls.textContent = '↳ Chép lớp đầu xuống tất cả';
        btnCopyAllCls.addEventListener('click', () => {
          const firstCls = students[0];
          const src = draft.classOverrides[firstCls] || { subject: '', teachersText: '' };
          students.forEach((cls) => {
            draft.classOverrides[cls] = { subject: src.subject, teachersText: src.teachersText };
          });
          syncGroupDraft();
          renderMergedEditorRows();
        });
        colClassHdr.appendChild(btnCopyAllCls);
      }
      colClass.appendChild(colClassHdr);

      if (students.length === 0) {
        colClass.innerHTML += '<div style="font-size:11.5px;color:#94a3b8;">Tiết này không gắn lớp nào.</div>';
      } else {
        students.forEach((cls) => {
          if (!draft.classOverrides[cls]) draft.classOverrides[cls] = { subject: '', teachersText: '' };
          const cObj = draft.classOverrides[cls];
          const cRow = document.createElement('div');
          cRow.style.cssText = 'display: grid; grid-template-columns: 62px 1fr 1fr; gap: 6px; align-items: center; margin-bottom: 5px;';

          const lbl = document.createElement('span');
          lbl.style.cssText = 'font-size: 12px; font-weight: 700; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
          lbl.textContent = cls;
          lbl.title = `Lớp ${cls}`;

          const subjWrap = document.createElement('div');
          subjWrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;';

          const inpCSubj = document.createElement('input');
          inpCSubj.type = 'text';
          inpCSubj.setAttribute('list', 'meSubjectsDatalist');
          inpCSubj.value = cObj.subject || '';
          inpCSubj.placeholder = `Chọn / gõ môn (${origSubj})`;
          inpCSubj.style.cssText = 'width:100%;padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;background:#fff;';

          const subjChipsRow = document.createElement('div');
          subjChipsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;';
          const renderSubjChips = () => {
            subjChipsRow.innerHTML = '';
            const curVal = (inpCSubj.value || '').trim();
            suggestedSubjects.forEach((sg) => {
              const active = curVal === sg;
              const chip = document.createElement('button');
              chip.type = 'button';
              chip.textContent = sg;
              chip.title = `Chọn môn "${sg}" cho lớp ${cls}`;
              chip.style.cssText = `border:1px solid ${active ? '#7c3aed' : '#cbd5e1'};background:${active ? '#f3e8ff' : '#ffffff'};color:${active ? '#6d28d9' : '#475569'};font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:999px;cursor:pointer;`;
              chip.addEventListener('click', () => {
                inpCSubj.value = sg;
                cObj.subject = sg;
                syncGroupDraft();
                renderSubjChips();
              });
              subjChipsRow.appendChild(chip);
            });
          };
          inpCSubj.addEventListener('input', () => {
            cObj.subject = inpCSubj.value;
            syncGroupDraft();
            renderSubjChips();
          });
          subjWrap.appendChild(inpCSubj);
          if (suggestedSubjects.length > 0) {
            renderSubjChips();
            subjWrap.appendChild(subjChipsRow);
          }

          const teaWrap = document.createElement('div');
          teaWrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;';

          const inpCTea = document.createElement('input');
          inpCTea.type = 'text';
          inpCTea.setAttribute('list', 'meTeachersDatalist');
          inpCTea.value = cObj.teachersText || '';
          inpCTea.placeholder = `Chọn / gõ GV (${origTeaDisplayStr})`;
          inpCTea.style.cssText = 'width:100%;padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;background:#fff;';

          const chipsRow = document.createElement('div');
          chipsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;';

          const renderTeacherChips = () => {
            chipsRow.innerHTML = '';
            const curSelected = splitTeachersList(inpCTea.value);
            origTeachers.forEach((tn) => {
              const dispName = formatTeaLabel(tn);
              const active = curSelected.includes(dispName) || curSelected.includes(tn);
              const chip = document.createElement('button');
              chip.type = 'button';
              chip.textContent = (active ? '✓ ' : '+ ') + dispName;
              chip.title = active ? `Bỏ chọn ${dispName}` : `Chọn ${dispName} cho lớp ${cls}`;
              chip.style.cssText = `border:1px solid ${active ? '#2563eb' : '#cbd5e1'};background:${active ? '#dbeafe' : '#ffffff'};color:${active ? '#1d4ed8' : '#475569'};font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:999px;cursor:pointer;`;
              chip.addEventListener('click', () => {
                const listNow = splitTeachersList(inpCTea.value);
                const idxDisp = listNow.indexOf(dispName);
                const idxRaw = listNow.indexOf(tn);
                if (idxDisp >= 0) listNow.splice(idxDisp, 1);
                else if (idxRaw >= 0) listNow.splice(idxRaw, 1);
                else listNow.push(dispName);
                inpCTea.value = listNow.join(', ');
                cObj.teachersText = inpCTea.value;
                syncGroupDraft();
                renderTeacherChips();
              });
              chipsRow.appendChild(chip);
            });
          };

          inpCTea.addEventListener('input', () => {
            cObj.teachersText = inpCTea.value;
            syncGroupDraft();
            renderTeacherChips();
          });

          teaWrap.appendChild(inpCTea);
          if (origTeachers.length >= 1) {
            renderTeacherChips();
            teaWrap.appendChild(chipsRow);
          }

          cRow.appendChild(lbl);
          cRow.appendChild(subjWrap);
          cRow.appendChild(teaWrap);
          colClass.appendChild(cRow);
        });
      }

      // RIGHT COLUMN: Per-Teacher Subject Overrides
      const colTea = document.createElement('div');
      colTea.style.cssText = 'background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px;';
      colTea.innerHTML = '<div style="font-size: 11.5px; font-weight: 700; color: #047857; margin-bottom: 6px;">👩‍🏫 Tên Môn hiển thị trên TKB từng Giáo viên</div>';

      if (origTeachers.length === 0) {
        colTea.innerHTML += '<div style="font-size:11.5px;color:#94a3b8;">Tiết này không gắn giáo viên nào.</div>';
      } else {
        origTeachers.forEach((tName) => {
          if (!draft.teacherOverrides[tName]) draft.teacherOverrides[tName] = { mode: 'auto', subject: '', followClass: '' };
          const tObj = draft.teacherOverrides[tName];
          const autoSubj = window.FETParser.resolveTeacherSubjectForActivity
            ? window.FETParser.resolveTeacherSubjectForActivity(firstAct, tName, state.fetData)
            : origSubj;

          const tRow = document.createElement('div');
          tRow.style.cssText = 'display: grid; grid-template-columns: 110px 135px minmax(180px, 1fr); gap: 8px; align-items: start; margin-bottom: 8px;';

          const dispTeaLbl = formatTeaLabel(tName);
          const lbl = document.createElement('span');
          lbl.style.cssText = 'font-size: 12px; font-weight: 700; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-top: 5px;';
          lbl.textContent = dispTeaLbl;
          lbl.title = `GV ${dispTeaLbl}${dispTeaLbl !== tName ? ` (${tName})` : ''}`;

          const selMode = document.createElement('select');
          selMode.style.cssText = 'width:100%;padding:5px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:11.5px;background:#fff;color:#0f172a;';

          const optAuto = document.createElement('option');
          optAuto.value = 'auto';
          optAuto.textContent = `Tự động (${autoSubj})`;
          selMode.appendChild(optAuto);

          const optCustom = document.createElement('option');
          optCustom.value = 'custom';
          optCustom.textContent = 'Nhập môn riêng...';
          selMode.appendChild(optCustom);

          students.forEach((cls) => {
            const optCls = document.createElement('option');
            optCls.value = 'follow:' + cls;
            optCls.textContent = `Theo môn Lớp ${cls}`;
            selMode.appendChild(optCls);
          });

          const optHide = document.createElement('option');
          optHide.value = 'hide';
          optHide.textContent = '🚫 Không hiển thị';
          selMode.appendChild(optHide);

          if (tObj.mode === 'hide') selMode.value = 'hide';
          else if (tObj.mode === 'custom') selMode.value = 'custom';
          else if (tObj.mode === 'follow-class' && tObj.followClass) selMode.value = 'follow:' + tObj.followClass;
          else selMode.value = 'auto';

          const inpTSubj = document.createElement('input');
          inpTSubj.type = 'text';
          inpTSubj.setAttribute('list', 'meSubjectsDatalist');
          inpTSubj.value = tObj.mode === 'custom' ? (tObj.subject || '') : '';
          inpTSubj.disabled = tObj.mode === 'hide';
          inpTSubj.placeholder = tObj.mode === 'hide'
            ? 'Không hiển thị trên TKB GV này'
            : tObj.mode === 'follow-class'
              ? `Lấy theo môn Lớp ${tObj.followClass}`
              : `Mặc định: ${autoSubj}`;
          inpTSubj.style.cssText = `width:100%;min-width:170px;padding:6px 9px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;background:${tObj.mode === 'hide' ? '#f1f5f9' : '#fff'};color:${tObj.mode === 'hide' ? '#94a3b8' : '#0f172a'};`;

          selMode.addEventListener('change', () => {
            const v = selMode.value;
            if (v === 'hide') {
              tObj.mode = 'hide';
              tObj.subject = '';
              tObj.followClass = '';
              inpTSubj.value = '';
              inpTSubj.disabled = true;
              inpTSubj.style.background = '#f1f5f9';
              inpTSubj.style.color = '#94a3b8';
              inpTSubj.placeholder = 'Không hiển thị trên TKB GV này';
            } else if (v === 'auto') {
              tObj.mode = 'auto';
              tObj.subject = '';
              tObj.followClass = '';
              inpTSubj.value = '';
              inpTSubj.disabled = false;
              inpTSubj.style.background = '#fff';
              inpTSubj.style.color = '#0f172a';
              inpTSubj.placeholder = `Mặc định: ${autoSubj}`;
            } else if (v === 'custom') {
              tObj.mode = 'custom';
              tObj.followClass = '';
              inpTSubj.disabled = false;
              inpTSubj.style.background = '#fff';
              inpTSubj.style.color = '#0f172a';
              inpTSubj.placeholder = `Gõ tên môn riêng cho ${tName}...`;
              inpTSubj.focus();
            } else if (v.indexOf('follow:') === 0) {
              tObj.mode = 'follow-class';
              tObj.followClass = v.slice(7);
              tObj.subject = '';
              inpTSubj.value = '';
              inpTSubj.disabled = false;
              inpTSubj.style.background = '#fff';
              inpTSubj.style.color = '#0f172a';
              inpTSubj.placeholder = `Lấy theo môn Lớp ${tObj.followClass}`;
            }
            syncGroupDraft();
          });

          inpTSubj.addEventListener('input', () => {
            const val = inpTSubj.value;
            if (val.trim()) {
              tObj.mode = 'custom';
              tObj.subject = val;
              tObj.followClass = '';
              selMode.value = 'custom';
            } else {
              tObj.mode = 'auto';
              tObj.subject = '';
              tObj.followClass = '';
              selMode.value = 'auto';
            }
            syncGroupDraft();
          });

          const tSubjWrap = document.createElement('div');
          tSubjWrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;';
          tSubjWrap.appendChild(inpTSubj);

          const tSuggested = getMergedSuggestedSubjectsForActivity(firstAct, [tName]);
          if (tSuggested.length > 0) {
            const tChips = document.createElement('div');
            tChips.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;';
            tSuggested.forEach((sg) => {
              const chip = document.createElement('button');
              chip.type = 'button';
              chip.textContent = sg;
              chip.title = `Chọn nhanh môn "${sg}" cho GV ${dispTeaLbl}`;
              chip.style.cssText = 'border:1px solid #cbd5e1;background:#ffffff;color:#475569;font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:999px;cursor:pointer;';
              chip.addEventListener('click', () => {
                tObj.mode = 'custom';
                tObj.subject = sg;
                tObj.followClass = '';
                selMode.value = 'custom';
                inpTSubj.disabled = false;
                inpTSubj.style.background = '#fff';
                inpTSubj.style.color = '#0f172a';
                inpTSubj.value = sg;
                syncGroupDraft();
              });
              tChips.appendChild(chip);
            });
            tSubjWrap.appendChild(tChips);
          }

          // When merged classes (>1), allow picking which class(es) this specific teacher actually teaches
          if (students.length > 1) {
            if (!Array.isArray(tObj.classes)) tObj.classes = [];
            const clsChipsRow = document.createElement('div');
            clsChipsRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:3px;margin-top:2px;';

            const renderTeaClsChips = () => {
              clsChipsRow.innerHTML = '<span style="font-size:10.5px;font-weight:700;color:#64748b;margin-right:2px;">Lớp dạy:</span>';
              const activeList = tObj.classes.length > 0 ? tObj.classes : students;
              students.forEach((cls) => {
                const isOn = activeList.includes(cls);
                const cBtn = document.createElement('button');
                cBtn.type = 'button';
                cBtn.textContent = (isOn ? '✓ ' : '') + cls;
                cBtn.title = isOn ? `Bỏ lớp ${cls} khỏi TKB GV ${dispTeaLbl}` : `Hiển thị lớp ${cls} trên TKB GV ${dispTeaLbl}`;
                cBtn.style.cssText = `border:1px solid ${isOn ? '#059669' : '#cbd5e1'};background:${isOn ? '#dcfce7' : '#ffffff'};color:${isOn ? '#047857' : '#94a3b8'};font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:999px;cursor:pointer;`;
                cBtn.addEventListener('click', () => {
                  let cur = tObj.classes.length > 0 ? tObj.classes.slice() : students.slice();
                  if (cur.includes(cls)) {
                    if (cur.length > 1) cur = cur.filter((x) => x !== cls);
                  } else {
                    cur.push(cls);
                    cur.sort((a, b) => students.indexOf(a) - students.indexOf(b));
                  }
                  tObj.classes = cur.length === students.length ? [] : cur;
                  syncGroupDraft();
                  renderTeaClsChips();
                });
                clsChipsRow.appendChild(cBtn);
              });
            };
            renderTeaClsChips();
            tSubjWrap.appendChild(clsChipsRow);
          }

          tRow.appendChild(lbl);
          tRow.appendChild(selMode);
          tRow.appendChild(tSubjWrap);
          colTea.appendChild(tRow);
        });
      }

      grid.appendChild(colClass);
      grid.appendChild(colTea);
      card.appendChild(grid);
      frag.appendChild(card);
    });
    els.meRowsContainer.appendChild(frag);
  }

  function downloadMergedExcelTemplate() {
    if (!state.fetData || !state.meDraft || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) {
      showToast('Chưa có dữ liệu tiết ghép để tạo mẫu Excel.');
      return;
    }

    const overrides = loadMergedOverridesForCurrentFile();
    const globalSigStore = loadGlobalMergedSigStore();
    const acts = (state.fetData.activities || []).filter((a) => isMergedOrEditableActivity(a, overrides, globalSigStore));
    const useLongTea = !els.selMeTeacherNameMode || els.selMeTeacherNameMode.value !== 'short';
    const formatTeaDisp = (tCode) => {
      if (!useLongTea) return tCode;
      const found = (state.teachersList || []).find((x) => x.name === tCode);
      return (found && found.displayName) ? found.displayName : tCode;
    };

    const classRows = [
      ['Lớp', 'Môn gốc (Không sửa)', 'GV gốc (Không sửa)', 'Tên Môn hiển thị mới', 'Tên GV hiển thị mới']
    ];
    const seenClassKey = new Set();

    const teacherRows = [
      ['Giáo viên (Mã FET)', 'Tên hiển thị GV', 'Các lớp gốc', 'Môn gốc (Không sửa)', 'Chế độ (TuDong / Rieng / TheoLop / An)', 'Tên Môn riêng (nếu Rieng)', 'Theo môn Lớp (nếu TheoLop)', 'Các lớp dạy (cách nhau dấu ,)']
    ];
    const seenTeaKey = new Set();

    acts.forEach((act) => {
      const draft = state.meDraft.get(act.id) || buildEmptyDraftForAct(act);
      const origSubj = act._origSubject !== undefined ? act._origSubject : (act.subject || '');
      const origTeachers = act._origTeachers || act.teachers || [];
      const origTeaStr = origTeachers.join(', ');
      const students = act.students || [];
      const studentsStr = students.join(', ');

      students.forEach((cls) => {
        const ck = `${cls}|||${origSubj}|||${origTeaStr}`;
        if (seenClassKey.has(ck)) return;
        seenClassKey.add(ck);
        const cOv = (draft.classOverrides && draft.classOverrides[cls]) || { subject: '', teachersText: '' };
        classRows.push([
          cls,
          origSubj,
          origTeaStr,
          cOv.subject || '',
          cOv.teachersText || ''
        ]);
      });

      origTeachers.forEach((tName) => {
        const tk = `${tName}|||${origSubj}|||${studentsStr}`;
        if (seenTeaKey.has(tk)) return;
        seenTeaKey.add(tk);
        const tOv = (draft.teacherOverrides && draft.teacherOverrides[tName]) || { mode: 'auto', subject: '', followClass: '', classes: [] };
        let modeText = 'TuDong';
        if (tOv.mode === 'custom') modeText = 'Rieng';
        else if (tOv.mode === 'follow-class') modeText = 'TheoLop';
        else if (tOv.mode === 'hide') modeText = 'An';

        teacherRows.push([
          tName,
          formatTeaDisp(tName),
          studentsStr,
          origSubj,
          modeText,
          tOv.subject || '',
          tOv.followClass || '',
          Array.isArray(tOv.classes) && tOv.classes.length > 0 ? tOv.classes.join(', ') : ''
        ]);
      });
    });

    const blob = window.ExcelTkbImporter.createWorkbook([
      {
        name: 'Sua_Theo_Lop',
        rows: classRows,
        opts: { styled: true, headerRowIdx: 0, freezeRows: 1, colWidths: [12, 24, 30, 26, 34] }
      },
      {
        name: 'Sua_Theo_GV',
        rows: teacherRows,
        opts: { styled: true, headerRowIdx: 0, freezeRows: 1, colWidths: [18, 24, 22, 22, 24, 24, 18, 26] }
      }
    ]);
    window.ZipExporter.triggerBlobDownload(blob, `Mau Sua Tiet Ghep${getEffectiveDateSuffix()}.xlsx`).then((dlRes) => {
      if (dlRes && !dlRes.cancelled && dlRes.ok !== false) {
        showToast(`Đã tạo file Excel mẫu (${classRows.length - 1} dòng theo Lớp, ${teacherRows.length - 1} dòng theo GV)!`);
      }
    });
  }

  function importMergedFromSheets(sheets) {
    if (!state.fetData || !state.meDraft || !sheets || !sheets.length) return 0;
    const overrides = loadMergedOverridesForCurrentFile();
    const globalSigStore = loadGlobalMergedSigStore();
    const acts = (state.fetData.activities || []).filter((a) => isMergedOrEditableActivity(a, overrides, globalSigStore));
    const norm = (s) => String(s == null ? '' : s).trim().toLowerCase();

    let updatedCount = 0;

    sheets.forEach((sh) => {
      const rows = sh.rows || [];
      if (rows.length < 2) return;
      const header = rows[0].map((c) => norm(c));

      const iCls = header.findIndex((h) => h === 'lớp' || h === 'lop');
      const iOrigSubj = header.findIndex((h) => h.includes('môn gốc') || h.includes('mon goc'));
      const iOrigTea = header.findIndex((h) => h.includes('gv gốc') || h.includes('gv goc'));
      const iNewSubj = header.findIndex((h) => h.includes('tên môn hiển thị') || h.includes('ten mon hien thi'));
      const iNewTea = header.findIndex((h) => h.includes('tên gv hiển thị') || h.includes('ten gv hien thi'));

      if (iCls !== -1 && iOrigSubj !== -1 && iNewSubj !== -1) {
        for (let r = 1; r < rows.length; r++) {
          const line = rows[r] || [];
          const cls = String(line[iCls] || '').trim();
          const oSubj = String(line[iOrigSubj] || '').trim();
          const oTea = iOrigTea !== -1 ? String(line[iOrigTea] || '').trim() : '';
          const nSubj = String(line[iNewSubj] || '').trim();
          const nTea = iNewTea !== -1 ? String(line[iNewTea] || '').trim() : '';
          if (!cls || !oSubj) continue;

          acts.forEach((act) => {
            const actOrigSubj = String(act._origSubject !== undefined ? act._origSubject : (act.subject || '')).trim();
            const actOrigTea = (act._origTeachers || act.teachers || []).join(', ').trim();
            if (!(act.students || []).includes(cls)) return;
            if (norm(actOrigSubj) !== norm(oSubj)) return;
            if (oTea && norm(actOrigTea) !== norm(oTea)) return;

            const draft = state.meDraft.get(act.id) || buildEmptyDraftForAct(act);
            if (!draft.classOverrides[cls]) draft.classOverrides[cls] = { subject: '', teachersText: '' };
            draft.classOverrides[cls].subject = nSubj;
            draft.classOverrides[cls].teachersText = nTea;
            state.meDraft.set(act.id, draft);
            updatedCount++;
          });
        }
        return;
      }

      const iTeacher = header.findIndex((h) => h.includes('giáo viên') || h.includes('giao vien'));
      const iClassesList = header.findIndex((h) => h.includes('các lớp gốc') || h.includes('cac lop goc'));
      const iMode = header.findIndex((h) => h.includes('chế độ') || h.includes('che do'));
      const iCustomSubj = header.findIndex((h) => h.includes('tên môn riêng') || h.includes('ten mon rieng'));
      const iFollowCls = header.findIndex((h) => h.includes('theo môn lớp') || h.includes('theo mon lop'));
      const iTeachClasses = header.findIndex((h) => h.includes('các lớp dạy') || h.includes('cac lop day'));

      if (iTeacher !== -1 && iOrigSubj !== -1) {
        for (let r = 1; r < rows.length; r++) {
          const line = rows[r] || [];
          const tName = String(line[iTeacher] || '').trim();
          const oSubj = String(line[iOrigSubj] || '').trim();
          const oClss = iClassesList !== -1 ? String(line[iClassesList] || '').trim() : '';
          if (!tName || !oSubj) continue;

          const rawMode = iMode !== -1 ? norm(line[iMode]) : '';
          const customSubj = iCustomSubj !== -1 ? String(line[iCustomSubj] || '').trim() : '';
          const followCls = iFollowCls !== -1 ? String(line[iFollowCls] || '').trim() : '';
          const teachClsRaw = iTeachClasses !== -1 ? String(line[iTeachClasses] || '').trim() : '';
          const teachClsArr = teachClsRaw
            ? teachClsRaw.split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean)
            : [];

          let mode = 'auto';
          if (rawMode === 'an' || rawMode === 'ẩn' || rawMode === 'hide' || rawMode.includes('không')) {
            mode = 'hide';
          } else if (rawMode === 'rieng' || rawMode === 'riêng' || rawMode === 'custom' || (rawMode === '' && customSubj)) {
            mode = 'custom';
          } else if (rawMode === 'theolop' || rawMode === 'theo lop' || rawMode === 'follow' || rawMode === 'follow-class' || (rawMode === '' && followCls)) {
            mode = 'follow-class';
          } else if (customSubj) {
            mode = 'custom';
          } else if (followCls) {
            mode = 'follow-class';
          }

          acts.forEach((act) => {
            const actOrigSubj = String(act._origSubject !== undefined ? act._origSubject : (act.subject || '')).trim();
            const actOrigTeachers = act._origTeachers || act.teachers || [];
            const actOrigStudents = (act.students || []).join(', ').trim();
            if (!actOrigTeachers.includes(tName)) return;
            if (norm(actOrigSubj) !== norm(oSubj)) return;
            if (oClss && norm(actOrigStudents) !== norm(oClss)) return;

            const draft = state.meDraft.get(act.id) || buildEmptyDraftForAct(act);
            const validTeachCls = teachClsArr.filter((c) => (act.students || []).includes(c));
            draft.teacherOverrides[tName] = {
              mode,
              subject: mode === 'custom' ? customSubj : '',
              followClass: mode === 'follow-class' ? followCls : '',
              classes: validTeachCls.length > 0 && validTeachCls.length < (act.students || []).length ? validTeachCls : []
            };
            state.meDraft.set(act.id, draft);
            updatedCount++;
          });
        }
      }
    });

    return updatedCount;
  }

  function saveMergedEditorChanges() {
    if (!state.fetData || !state.meDraft) return;
    const overrides = loadMergedOverridesForCurrentFile();
    const globalSigStore = loadGlobalMergedSigStore();
    let changedCount = 0;

    (state.fetData.activities || []).forEach((act) => {
      if (!state.meDraft.has(act.id)) return;
      const draft = state.meDraft.get(act.id);

      const cleanClassOv = {};
      Object.keys(draft.classOverrides || {}).forEach((cls) => {
        const s = (draft.classOverrides[cls].subject || '').trim();
        const t = (draft.classOverrides[cls].teachersText || '').trim();
        if (s || t) cleanClassOv[cls] = { subject: s, teachersText: t };
      });

      const cleanTeaOv = {};
      Object.keys(draft.teacherOverrides || {}).forEach((tName) => {
        const to = draft.teacherOverrides[tName];
        if (!to) return;
        const customClasses = Array.isArray(to.classes) && to.classes.length > 0 && to.classes.length < (act.students || []).length
          ? to.classes.slice()
          : [];
        const hasMode = to.mode && to.mode !== 'auto';
        if (!hasMode && customClasses.length === 0) return;

        const entry = { mode: hasMode ? to.mode : 'auto' };
        if (to.mode === 'custom' && (to.subject || '').trim()) {
          entry.subject = to.subject.trim();
        } else if (to.mode === 'follow-class' && to.followClass) {
          entry.followClass = to.followClass;
        } else if (to.mode === 'custom' && !(to.subject || '').trim()) {
          entry.mode = 'auto';
        }
        if (customClasses.length > 0) entry.classes = customClasses;
        if (entry.mode !== 'auto' || customClasses.length > 0) {
          cleanTeaOv[tName] = entry;
        }
      });

      const sig = buildMergedActivitySignature(act);
      if (Object.keys(cleanClassOv).length === 0 && Object.keys(cleanTeaOv).length === 0) {
        delete overrides[act.id];
        if (sig) delete globalSigStore[sig];
      } else {
        const payload = {
          classOverrides: cleanClassOv,
          teacherOverrides: cleanTeaOv
        };
        overrides[act.id] = payload;
        if (sig) globalSigStore[sig] = payload;
        changedCount++;
      }
    });

    saveMergedOverridesForCurrentFile(overrides);
    saveGlobalMergedSigStore(globalSigStore);
    closeMergedEditorModal();
    rebuildAllSchedules(true, { preserveMainTab: true });
    if (typeof renderSideSettingsPreview === 'function') renderSideSettingsPreview(false);
    showToast(
      changedCount > 0
        ? `✓ Đã lưu & bảo lưu cho các lần sau (${changedCount} tiết ghép)!`
        : '✓ Đã khôi phục các tiết ghép về dữ liệu gốc!'
    );
  }

  // ==================== VIRTUAL PERIODS LOCATIONS VIEWER ====================
  function getVirtualActivitiesList() {
    if (!state.fetData || !Array.isArray(state.fetData.activities) || !window.FETParser.isVirtualActivity) return [];
    const detectOpts = getVirtualFilterOpts(true);
    const list = [];
    state.fetData.activities.forEach((act) => {
      if (!act.active || !state.fetData.placements.has(act.id)) return;
      if (!window.FETParser.isVirtualActivity(act, detectOpts)) return;
      const pl = state.fetData.placements.get(act.id);
      const dayIdx = state.gridSpec && state.gridSpec.dayIndexByName ? (state.gridSpec.dayIndexByName.get(pl.dayName) ?? 999) : 999;
      const hourIdx = state.gridSpec && state.gridSpec.hourIndexByName ? (state.gridSpec.hourIndexByName.get(pl.hourName) ?? 999) : 999;
      list.push({ act, pl, dayIdx, hourIdx });
    });
    list.sort((a, b) => (a.dayIdx - b.dayIdx) || (a.hourIdx - b.hourIdx));
    return list;
  }

  function openVirtualLocationsModal() {
    if (!state.fetData) return;
    if (els.vlSearchInput) els.vlSearchInput.value = '';
    renderVirtualLocationsRows();
    if (els.virtualLocationsModal) els.virtualLocationsModal.classList.add('visible');
  }

  function closeVirtualLocationsModal() {
    if (els.virtualLocationsModal) els.virtualLocationsModal.classList.remove('visible');
  }

  function renderVirtualLocationsRows() {
    if (!els.vlRowsContainer) return;
    const allItems = getVirtualActivitiesList();
    const totalPeriods = allItems.reduce((acc, it) => acc + (it.act.duration || 1), 0);
    const hideNow = state.settings.hideVirtualPeriods !== false;

    if (els.vlSummaryText) {
      els.vlSummaryText.textContent = `Tìm thấy ${allItems.length} hoạt động ảo (tổng ${totalPeriods} tiết) • Trạng thái hiện tại: ${hideNow ? 'Đang ẨN khi xem/xuất' : 'Đang HIỆN trên TKB'}`;
    }
    if (els.btnVlToggleHideVirtual) {
      els.btnVlToggleHideVirtual.textContent = hideNow ? '👁️ Hiện tiết ảo để đối chiếu' : '🙈 Ẩn lại tiết ảo';
    }

    const q = (els.vlSearchInput ? els.vlSearchInput.value : '').trim().toLowerCase();
    const filtered = allItems.filter(({ act, pl }) => {
      if (!q) return true;
      const hay = `${pl.dayName} t${pl.hourName} ${(act.students || []).join(', ')} ${(act.teachers || []).join(', ')} ${act.subject || ''} ${(act.tags || []).join(', ')}`.toLowerCase();
      return hay.includes(q);
    });

    renderVirtualWhitelistChips();
    els.vlRowsContainer.innerHTML = '';
    if (filtered.length === 0) {
      els.vlRowsContainer.innerHTML = '<div style="padding: 28px; text-align: center; color: #94a3b8; font-size: 13px;">Không có tiết ảo nào khớp từ khóa tìm kiếm.</div>';
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach(({ act, pl }) => {
      const row = document.createElement('div');
      row.style.cssText = 'display: grid; grid-template-columns: 1.15fr 0.8fr 0.9fr 1fr 172px; gap: 8px; align-items: center; padding: 8px 0; border-bottom: 1px solid #f1f5f9; font-size: 12.5px;';

      const durNote = act.duration > 1 ? ` (${act.duration} tiết)` : '';
      const timeEl = document.createElement('div');
      timeEl.innerHTML = `<strong style="color:#0f172a;">${pl.dayName}</strong> <span style="color:#2563eb;font-weight:700;">• Tiết ${pl.hourName}${durNote}</span>`;

      const clsEl = document.createElement('div');
      clsEl.style.color = '#334155';
      clsEl.style.fontWeight = '600';
      clsEl.textContent = (act.students && act.students.length) ? act.students.join(', ') : '—';

      const teaEl = document.createElement('div');
      teaEl.style.color = '#334155';
      teaEl.textContent = (act.teachers && act.teachers.length) ? act.teachers.join(', ') : '—';

      const subjEl = document.createElement('div');
      const tagStr = (act.tags && act.tags.length) ? ` [${act.tags.join(', ')}]` : '';
      const reasonStr = (window.FETParser && typeof window.FETParser.getVirtualActivityReason === 'function')
        ? window.FETParser.getVirtualActivityReason(act, getVirtualFilterOpts(true))
        : 'Tiết ảo';
      subjEl.innerHTML = `<span style="background:#fef3c7;color:#92400e;border:1px solid #fde68a;padding:2px 7px;border-radius:6px;font-size:11.5px;font-weight:700;">${escapeHtmlText((act.subject || '(Trống)') + tagStr)}</span>` +
        (reasonStr ? ` <span style="display:inline-block;margin-top:2px;background:#fee2e2;color:#b91c1c;border:1px solid #fecaca;padding:1px 6px;border-radius:999px;font-size:10.5px;font-weight:700;">${escapeHtmlText(reasonStr)}</span>` : '');

      const actEl = document.createElement('div');
      actEl.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:4px;flex-wrap:wrap;';
      const hasSubjText = Boolean(act.subject && String(act.subject).trim());
      const hasCls = Array.isArray(act.students) && act.students.length > 0;
      if (hasSubjText && hasCls && reasonStr !== 'Tag tiết ảo') {
        const btnMarkOfficial = document.createElement('button');
        btnMarkOfficial.type = 'button';
        btnMarkOfficial.className = 'btn btn-sm btn-soft';
        btnMarkOfficial.style.cssText = 'padding: 3px 7px; font-size: 11px; font-weight: 700; color: #065f46; background: #ecfdf5; border-color: #6ee7b7;';
        btnMarkOfficial.textContent = '✓ Môn thật';
        btnMarkOfficial.title = `Đánh dấu "${act.subject}" là môn học chính thức (không coi là tiết ảo)`;
        btnMarkOfficial.addEventListener('click', () => addVirtualWhitelistSubject(act.subject));
        actEl.appendChild(btnMarkOfficial);
      }
      const targetCls = act.students && act.students.find((s) => state.classesList.some((c) => c.name === s));
      const targetTea = act.teachers && act.teachers.find((t) => state.teachersList.some((x) => x.name === t));
      if (targetCls || targetTea) {
        const btnJump = document.createElement('button');
        btnJump.type = 'button';
        btnJump.className = 'btn btn-sm btn-soft';
        btnJump.style.cssText = 'padding: 3px 8px; font-size: 11.5px;';
        btnJump.textContent = targetCls ? `Xem ${targetCls}` : `Xem GV`;
        btnJump.title = targetCls ? `Chuyển đến TKB Lớp ${targetCls}` : `Chuyển đến TKB GV ${targetTea}`;
        btnJump.addEventListener('click', () => {
          if (state.settings.hideVirtualPeriods !== false) {
            state.settings.hideVirtualPeriods = false;
            if (els.chkHideVirtualPeriods) els.chkHideVirtualPeriods.checked = false;
            if (els.chkQuickHideVirtual) els.chkQuickHideVirtual.checked = false;
            persistSettings();
            rebuildAllSchedules(true);
          }
          if (targetCls) {
            state.activeTab = 'class';
            state.selectedType = 'class';
            state.selectedName = targetCls;
          } else {
            state.activeTab = 'teacher';
            state.selectedType = 'teacher';
            state.selectedName = targetTea;
          }
          closeVirtualLocationsModal();
          renderEntitySidebar();
          renderCurrentPreview();
          showToast(`Đang xem vị trí tiết ảo tại ${pl.dayName} • Tiết ${pl.hourName}`);
        });
        actEl.appendChild(btnJump);
      }

      row.appendChild(timeEl);
      row.appendChild(clsEl);
      row.appendChild(teaEl);
      row.appendChild(subjEl);
      row.appendChild(actEl);
      frag.appendChild(row);
    });
    els.vlRowsContainer.appendChild(frag);
  }

  // ==================== UNUSUAL CHARACTERS WARNING VIEWER ====================
  function escapeHtmlText(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function highlightUnusualChars(name, badChars) {
    if (!badChars || badChars.length === 0) return escapeHtmlText(name);
    const badSet = new Set(badChars);
    let out = '';
    for (const ch of String(name || '')) {
      if (badSet.has(ch)) {
        out += `<mark style="background:#fecaca;color:#991b1b;padding:0 2px;border-radius:3px;font-weight:700;">${escapeHtmlText(ch)}</mark>`;
      } else {
        out += escapeHtmlText(ch);
      }
    }
    return out;
  }

  function openUnusualNamesModal() {
    if (!state.fetData) return;
    const list = state.unusualNamesList || [];
    if (els.unSummaryText) {
      els.unSummaryText.textContent = `Phát hiện ${list.length} Môn học / Giáo viên có kí tự bất thường hoặc nghi ngờ lỗi nhập liệu.`;
    }
    if (els.unRowsContainer) {
      els.unRowsContainer.innerHTML = '';
      if (list.length === 0) {
        els.unRowsContainer.innerHTML = '<div style="padding: 28px; text-align: center; color: #059669; font-weight: 600; font-size: 13px;">✓ Không phát hiện kí tự bất thường nào trong tên Môn học và Giáo viên!</div>';
      } else {
        const frag = document.createDocumentFragment();
        list.forEach((item) => {
          const row = document.createElement('div');
          row.style.cssText = 'display: grid; grid-template-columns: 95px 1.1fr 1.6fr 110px; gap: 8px; align-items: center; padding: 8px 0; border-bottom: 1px solid #f1f5f9; font-size: 12.5px;';

          const kindEl = document.createElement('div');
          const isTea = item.kind === 'teacher';
          kindEl.innerHTML = isTea
            ? '<span style="background:#dbeafe;color:#1d4ed8;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;">Giáo viên</span>'
            : '<span style="background:#f3e8ff;color:#7e22ce;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;">Môn học</span>';

          const nameEl = document.createElement('div');
          nameEl.style.cssText = 'font-weight: 700; color: #0f172a; word-break: break-word;';
          nameEl.innerHTML = highlightUnusualChars(item.name, item.badChars);

          const reasonEl = document.createElement('div');
          reasonEl.style.cssText = 'color: #b91c1c; font-size: 12px;';
          reasonEl.textContent = item.reasons.join(' • ');

          const actEl = document.createElement('div');
          actEl.style.textAlign = 'right';
          const btnFix = document.createElement('button');
          btnFix.type = 'button';
          btnFix.className = 'btn btn-sm btn-soft';
          btnFix.style.cssText = 'padding: 3px 8px; font-size: 11.5px;';
          btnFix.textContent = 'Đổi tên dài';
          btnFix.addEventListener('click', () => {
            closeUnusualNamesModal();
            openNameMapModal(isTea ? 'teachers' : 'subjects');
            if (els.nmSearchInput) {
              els.nmSearchInput.value = item.name.trim();
              els.nmSearchInput.dispatchEvent(new Event('input'));
            }
          });
          actEl.appendChild(btnFix);

          row.appendChild(kindEl);
          row.appendChild(nameEl);
          row.appendChild(reasonEl);
          row.appendChild(actEl);
          frag.appendChild(row);
        });
        els.unRowsContainer.appendChild(frag);
      }
    }
    if (els.unusualNamesModal) els.unusualNamesModal.classList.add('visible');
  }

  function closeUnusualNamesModal() {
    if (els.unusualNamesModal) els.unusualNamesModal.classList.remove('visible');
  }

  // ==================== FREE TEACHERS FINDER (GIỐNG DAYTHAY) ====================
  function syncFreeSubjUI(triggerRender) {
    if (!els.freeSubjectsChips) return;
    const selected = [];
    els.freeSubjectsChips.querySelectorAll('.group-tea-row').forEach((row) => {
      const cb = row.querySelector('input[type="checkbox"]');
      const checked = !!(cb && cb.checked);
      row.classList.toggle('is-checked', checked);
      if (checked && cb) selected.push(cb.dataset.subj);
    });
    if (els.freeSubjDropdownLabel) {
      els.freeSubjDropdownLabel.textContent = selected.length
        ? `📚 Đã chọn ${selected.length} môn`
        : '📚 Chọn danh sách môn (tất cả)';
    }
    if (els.freeSubjSelectedTags) {
      if (!selected.length) {
        els.freeSubjSelectedTags.innerHTML = '';
        els.freeSubjSelectedTags.style.display = 'none';
      } else {
        els.freeSubjSelectedTags.style.display = 'flex';
        els.freeSubjSelectedTags.innerHTML = selected
          .map((s) => `<span class="group-selected-tag subj-selected-tag">${escapeHtmlText(s)} <button type="button" data-remove-subj="${escapeHtmlText(s)}" title="Bỏ chọn">×</button></span>`)
          .join('');
        els.freeSubjSelectedTags.querySelectorAll('button[data-remove-subj]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const cb = els.freeSubjectsChips.querySelector(`input[data-subj="${CSS.escape(btn.dataset.removeSubj)}"]`);
            if (cb) {
              cb.checked = false;
              syncFreeSubjUI(true);
            }
          });
        });
      }
    }
    if (triggerRender) renderFreeTeachers();
  }

  function getTeacherSubjectsSet(tItem) {
    const set = new Set();
    const normKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
    const addedNorms = new Set();
    const pushSubj = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return;
      const k = normKey(s);
      if (!k || addedNorms.has(k)) return;
      addedNorms.add(k);
      set.add(s);
    };
    if (tItem && window.ToChuyenMon && typeof window.ToChuyenMon.findStaffForTeacher === 'function') {
      try {
        const rec = window.ToChuyenMon.findStaffForTeacher(tItem.name, tItem.displayName || tItem.name);
        if (rec && rec.subject) {
          String(rec.subject).split(/[,;/]+/).forEach((p) => pushSubj(p));
        }
      } catch (_) {}
    }
    const cells = tItem && tItem.timetable && tItem.timetable.cells ? tItem.timetable.cells : [];
    for (let s = 0; s < cells.length; s++) {
      for (let r = 0; r < (cells[s] || []).length; r++) {
        for (let c = 0; c < (cells[s][r] || []).length; c++) {
          const entries = cells[s][r][c] || [];
          entries.forEach((e) => {
            if (e && e.subject) pushSubj(e.subject);
          });
        }
      }
    }
    return set;
  }

  function isHdtnhnSubjectName(subj) {
    const norm = String(subj || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
    return norm === 'hdtnhn' || norm.includes('hdtnhn') || norm.includes('hoat dong trai nghiem') || norm.includes('trai nghiem huong nghiep');
  }

  function isTeacherHdtnhn(tItem) {
    let hit = false;
    getTeacherSubjectsSet(tItem).forEach((s) => {
      if (isHdtnhnSubjectName(s)) hit = true;
    });
    return hit;
  }

  const GVCN_STORAGE_KEY = 'fet_gvcn_members_v1';
  const CUSTOM_GROUPS_KEY = 'fet_custom_group_members_v1';
  const USER_GROUPS_LIST_KEY = 'fet_user_defined_groups_v1';

  function loadUserDefinedGroups() {
    try {
      const arr = JSON.parse(localStorage.getItem(USER_GROUPS_LIST_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter((g) => g && g.id && g.name) : [];
    } catch (_) {
      return [];
    }
  }

  function saveUserDefinedGroups(list) {
    try { localStorage.setItem(USER_GROUPS_LIST_KEY, JSON.stringify(list || [])); } catch (_) {}
  }

  async function openCreateCustomGroupModal() {
    if (!state.teachersList || !state.teachersList.length) {
      showToast('Chưa có danh sách giáo viên từ TKB.', 'error');
      return;
    }
    const name = await (window.showAppPrompt
      ? window.showAppPrompt({
          title: 'Tạo nhóm giáo viên mới',
          message: 'Nhập tên nhóm mới để lưu danh sách thành viên (ví dụ: Ban Giám hiệu, Đội HSG, Công đoàn, GVCN 12...):',
          placeholder: 'Ví dụ: GVCN 12',
          icon: '➕',
          okText: 'Tiếp tục chọn GV',
          required: true,
          requiredMsg: 'Vui lòng nhập tên nhóm mới!'
        })
      : Promise.resolve(window.prompt('Nhập tên nhóm mới (ví dụ: Ban Giám hiệu, Đội HSG, Công đoàn...):', '')));
    if (!name || !name.trim()) return;
    const list = loadUserDefinedGroups();
    const id = 'grp_' + Date.now();
    list.push({ id, name: name.trim() });
    saveUserDefinedGroups(list);
    populateGroupFreeFilters();
    const key = 'custom:' + id;
    if (els.selGroupSubject) els.selGroupSubject.value = key;
    openEditGvcnGroupModal();
  }

  function loadCustomGroupsMap() {
    try {
      const obj = JSON.parse(localStorage.getItem(CUSTOM_GROUPS_KEY) || '{}');
      return obj && typeof obj === 'object' ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function getDefaultGroupMembersSet(groupKey) {
    const autoSet = new Set();
    const list = state.teachersList || [];
    if (groupKey === 'gvcn:hdtnhn') {
      list.forEach((t) => { if (isTeacherHdtnhn(t)) autoSet.add(t.name); });
    } else if (String(groupKey || '').startsWith('dept:')) {
      const deptName = groupKey.slice(5);
      list.forEach((t) => {
        const rec = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
          ? window.ToChuyenMon.findStaffForTeacher(t.name, t.displayName || t.name, getTeacherSubjectsSet(t))
          : null;
        if (rec && rec.dept === deptName) autoSet.add(t.name);
      });
    } else if (String(groupKey || '').startsWith('subj:')) {
      const subj = groupKey.slice(5);
      list.forEach((t) => { if (getTeacherSubjectsSet(t).has(subj)) autoSet.add(t.name); });
    }
    return autoSet;
  }

  function getGroupMembersSet(groupKey) {
    const map = loadCustomGroupsMap();
    if (Array.isArray(map[groupKey])) {
      return new Set(map[groupKey].map((x) => String(x || '').trim()).filter(Boolean));
    }
    if (groupKey === 'gvcn:hdtnhn') {
      try {
        const raw = localStorage.getItem(GVCN_STORAGE_KEY);
        if (raw !== null) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) return new Set(arr.map((x) => String(x || '').trim()).filter(Boolean));
        }
      } catch (_) {}
    }
    return getDefaultGroupMembersSet(groupKey);
  }

  function getGvcnTeachersSet() {
    return getGroupMembersSet('gvcn:hdtnhn');
  }

  function openEditGvcnGroupModal() {
    if (!state.teachersList || !state.teachersList.length) {
      showToast('Chưa có danh sách giáo viên từ TKB.', 'error');
      return;
    }
    const old = document.getElementById('gvcnEditModalBackdrop');
    if (old) old.remove();

    let activeKey = (els.selGroupSubject && els.selGroupSubject.value) ? els.selGroupSubject.value : 'gvcn:hdtnhn';
    const optHtml = els.selGroupSubject
      ? Array.from(els.selGroupSubject.options)
          .filter((o) => o.value)
          .map((o) => `<option value="${escapeHtmlText(o.value)}"${o.value === activeKey ? ' selected' : ''}>${escapeHtmlText(o.textContent)}</option>`)
          .join('')
      : '<option value="gvcn:hdtnhn" selected>🎓 Nhóm GVCN (dạy môn HĐTNHN)</option>';

    const sorted = state.teachersList.slice().sort((a, b) => (a.displayName || a.name).localeCompare(b.displayName || b.name, 'vi'));

    const backdrop = document.createElement('div');
    backdrop.id = 'gvcnEditModalBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:16px;';
    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(620px,96vw);max-height:86vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.3);">
        <div style="padding:12px 16px;background:linear-gradient(90deg,#1e3a8a,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:14.5px;">✏️ Chỉnh sửa thành viên theo Nhóm / Tổ / Môn</strong>
          <button type="button" id="btnCloseGvcnModal" style="background:transparent;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div style="padding:12px 16px;display:flex;flex-direction:column;gap:8px;overflow:hidden;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#f8fafc;border:1px solid #e2e8f0;padding:7px 10px;border-radius:8px;">
            <strong style="font-size:12px;color:#1e3a8a;">Nhóm đang sửa:</strong>
            <select id="selEditGroupKey" class="sc-filter-select" style="flex:1;min-width:210px;padding:5px 8px;font-size:12.5px;font-weight:700;">${optHtml}</select>
            <button type="button" class="btn btn-sm btn-soft" id="btnDeleteCustomGroupModal" style="display:none;color:#b91c1c;border-color:#fca5a5;background:#fef2f2;font-weight:700;">🗑 Xóa nhóm này</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <input type="text" id="inpSearchGvcnModal" placeholder="🔍 Tìm tên giáo viên, môn..." style="flex:1;min-width:180px;padding:6px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:12.5px;" />
            <button type="button" class="btn btn-sm btn-soft" id="btnAutoGvcnHdtnhn" style="border-color:#93c5fd;color:#1d4ed8;background:#eff6ff;font-weight:700;">↺ Nạp mặc định theo TKB</button>
            <button type="button" class="btn btn-sm btn-soft" id="btnSelectAllGvcnModal" style="border-color:#6ee7b7;color:#047857;background:#ecfdf5;font-weight:700;" title="Chọn tất cả giáo viên đang hiển thị (theo từ khóa tìm kiếm)">✓ Chọn hết</button>
            <button type="button" class="btn btn-sm btn-soft" id="btnClearAllGvcnModal" style="color:#b91c1c;">Bỏ chọn hết</button>
          </div>
          <div id="gvcnCountNote" style="font-size:12px;font-weight:700;color:#047857;"></div>
          <div id="gvcnListBox" style="overflow-y:auto;max-height:44vh;border:1px solid #cbd5e1;border-radius:8px;padding:6px;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:5px;">
            ${sorted.map((t) => {
              const disp = t.displayName || t.name;
              const subjs = Array.from(getTeacherSubjectsSet(t)).join(', ');
              return `<label class="gvcn-pick-row" data-search="${escapeHtmlText((disp + ' ' + subjs).toLowerCase())}" style="display:flex;align-items:center;gap:6px;padding:5px 8px;border:1px solid #e2e8f0;background:#fff;border-radius:7px;cursor:pointer;font-size:12px;">
                <input type="checkbox" class="gvcn-pick-chk" data-tea="${escapeHtmlText(t.name)}" style="accent-color:#2563eb;" />
                <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><strong>${escapeHtmlText(disp)}</strong> <span style="color:#64748b;font-size:11px;">(${escapeHtmlText(subjs || '—')})</span></span>
              </label>`;
            }).join('')}
          </div>
        </div>
        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px;background:#f8fafc;">
          <button type="button" class="btn btn-sm btn-soft" id="btnCancelGvcnModal">Đóng</button>
          <button type="button" class="btn btn-sm btn-primary" id="btnSaveGvcnModal" style="font-weight:700;">💾 Lưu thành viên nhóm</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const updateCount = () => {
      const n = backdrop.querySelectorAll('.gvcn-pick-chk:checked').length;
      const el = document.getElementById('gvcnCountNote');
      if (el) el.textContent = `Đang chọn: ${n} giáo viên trong nhóm này`;
      backdrop.querySelectorAll('.gvcn-pick-row').forEach((row) => {
        const cb = row.querySelector('.gvcn-pick-chk');
        row.style.borderColor = (cb && cb.checked) ? '#93c5fd' : '#e2e8f0';
        row.style.background = (cb && cb.checked) ? '#eff6ff' : '#fff';
      });
    };

    const loadChecksForKey = (key) => {
      activeKey = key;
      const btnDelGrp = document.getElementById('btnDeleteCustomGroupModal');
      if (btnDelGrp) btnDelGrp.style.display = String(key || '').startsWith('custom:') ? 'inline-flex' : 'none';
      const set = getGroupMembersSet(key);
      backdrop.querySelectorAll('.gvcn-pick-chk').forEach((cb) => {
        cb.checked = set.has(cb.dataset.tea);
      });
      updateCount();
    };
    loadChecksForKey(activeKey);

    const btnDelGrp = document.getElementById('btnDeleteCustomGroupModal');
    if (btnDelGrp) {
      btnDelGrp.addEventListener('click', async () => {
        if (!String(activeKey || '').startsWith('custom:')) return;
        const grpId = activeKey.slice(7);
        const targetGrp = loadUserDefinedGroups().find((g) => g.id === grpId);
        const okDel = await (window.showAppConfirm
          ? window.showAppConfirm({
              title: 'Xác nhận xóa nhóm',
              message: `Bạn có chắc chắn muốn xóa nhóm "${targetGrp ? targetGrp.name : grpId}"?`,
              tone: 'danger',
              okText: '🗑️ Xóa nhóm'
            })
          : Promise.resolve(true));
        if (!okDel) return;
        const list = loadUserDefinedGroups().filter((g) => g.id !== grpId);
        saveUserDefinedGroups(list);
        const map = loadCustomGroupsMap();
        delete map[activeKey];
        try { localStorage.setItem(CUSTOM_GROUPS_KEY, JSON.stringify(map)); } catch (_) {}
        closeModal();
        populateGroupFreeFilters();
        showToast('✓ Đã xóa nhóm tự đặt!');
      });
    }

    const selGrp = document.getElementById('selEditGroupKey');
    if (selGrp) {
      selGrp.addEventListener('change', () => loadChecksForKey(selGrp.value));
    }

    backdrop.querySelectorAll('.gvcn-pick-chk').forEach((cb) => cb.addEventListener('change', updateCount));
    const inpSearch = document.getElementById('inpSearchGvcnModal');
    if (inpSearch) {
      inpSearch.addEventListener('input', () => {
        const q = inpSearch.value.trim().toLowerCase();
        backdrop.querySelectorAll('.gvcn-pick-row').forEach((row) => {
          row.style.display = (!q || (row.dataset.search || '').includes(q)) ? 'flex' : 'none';
        });
      });
    }
    const btnAuto = document.getElementById('btnAutoGvcnHdtnhn');
    if (btnAuto) {
      btnAuto.addEventListener('click', () => {
        const defSet = getDefaultGroupMembersSet(activeKey);
        backdrop.querySelectorAll('.gvcn-pick-chk').forEach((cb) => {
          cb.checked = defSet.has(cb.dataset.tea);
        });
        updateCount();
      });
    }
    const btnSelAll = document.getElementById('btnSelectAllGvcnModal');
    if (btnSelAll) {
      btnSelAll.addEventListener('click', () => {
        backdrop.querySelectorAll('.gvcn-pick-row').forEach((row) => {
          if (row.style.display === 'none') return;
          const cb = row.querySelector('.gvcn-pick-chk');
          if (cb) cb.checked = true;
        });
        updateCount();
      });
    }
    const btnClr = document.getElementById('btnClearAllGvcnModal');
    if (btnClr) {
      btnClr.addEventListener('click', () => {
        backdrop.querySelectorAll('.gvcn-pick-chk').forEach((cb) => { cb.checked = false; });
        updateCount();
      });
    }
    const closeModal = () => backdrop.remove();
    document.getElementById('btnCloseGvcnModal')?.addEventListener('click', closeModal);
    document.getElementById('btnCancelGvcnModal')?.addEventListener('click', closeModal);
    // Không tự đóng popup khi click vào vùng tối nền

    document.getElementById('btnSaveGvcnModal')?.addEventListener('click', () => {
      const picked = Array.from(backdrop.querySelectorAll('.gvcn-pick-chk:checked')).map((cb) => cb.dataset.tea);
      const map = loadCustomGroupsMap();
      map[activeKey] = picked;
      try {
        localStorage.setItem(CUSTOM_GROUPS_KEY, JSON.stringify(map));
        if (activeKey === 'gvcn:hdtnhn') localStorage.setItem(GVCN_STORAGE_KEY, JSON.stringify(picked));
      } catch (_) {}
      closeModal();
      renderFreeTeachers();
      if (els.selGroupSubject) {
        els.selGroupSubject.value = activeKey;
        if (els.btnGroupSelectBySubj) els.btnGroupSelectBySubj.click();
      }
      showToast(`✓ Đã lưu nhóm gồm ${picked.length} thành viên!`);
    });
  }

  function populateFreeTeacherFilters() {
    if (!state.gridSpec || !els.selFreeDay || !els.selFreeSession || !els.selFreePeriod || !els.selFreeSubject) return;
    const prevDay = els.selFreeDay.value;
    const prevSess = els.selFreeSession.value;
    const prevPer = els.selFreePeriod.value;
    const prevSubj = els.selFreeSubject.value;

    els.selFreeDay.innerHTML = state.gridSpec.columns
      .map((col, idx) => `<option value="${idx}">${escapeHtmlText(col.label)}</option>`)
      .join('');
    if (prevDay && Number(prevDay) < state.gridSpec.columns.length) els.selFreeDay.value = prevDay;

    els.selFreeSession.innerHTML = state.gridSpec.sessions
      .map((sess, idx) => `<option value="${idx}">${sess.key === 'afternoon' ? 'Chiều' : 'Sáng'}</option>`)
      .join('');
    if (prevSess && Number(prevSess) < state.gridSpec.sessions.length) els.selFreeSession.value = prevSess;

    updateFreePeriodOptions(prevPer);

    const allSubjs = new Set();
    state.teachersList.forEach((t) => {
      getTeacherSubjectsSet(t).forEach((s) => allSubjs.add(s));
    });
    const sortedSubjs = Array.from(allSubjs).sort((a, b) => a.localeCompare(b, 'vi'));
    els.selFreeSubject.innerHTML =
      '<option value="">Tất cả các môn</option>' +
      sortedSubjs.map((s) => `<option value="${escapeHtmlText(s)}">${escapeHtmlText(s)}</option>`).join('');
    if (prevSubj && allSubjs.has(prevSubj)) els.selFreeSubject.value = prevSubj;

    if (els.selFreeDept && window.ToChuyenMon && window.ToChuyenMon.getDepartments) {
      const prevDept = els.selFreeDept.value;
      const depts = window.ToChuyenMon.getDepartments();
      els.selFreeDept.innerHTML =
        '<option value="">-- Lọc nhanh theo Tổ CM --</option>' +
        '<option value="__GVCN_HDTNHN__">🎓 Nhóm GVCN (môn HĐTNHN)</option>' +
        depts.map((d) => `<option value="${escapeHtmlText(d.name)}">🏢 Tổ: ${escapeHtmlText(d.name)}</option>`).join('');
      if (prevDept && (prevDept === '__GVCN_HDTNHN__' || depts.some((d) => d.name === prevDept))) els.selFreeDept.value = prevDept;
    }

    if (els.freeSubjectsChips) {
      const prevChecked = new Set(
        Array.from(els.freeSubjectsChips.querySelectorAll('input[type="checkbox"]:checked')).map((c) => c.dataset.subj)
      );
      els.freeSubjectsChips.innerHTML = sortedSubjs
        .map((s) => {
          const chk = prevChecked.has(s) ? 'checked' : '';
          return `<label class="group-tea-row${chk ? ' is-checked' : ''}" data-search="${escapeHtmlText(s.toLowerCase())}">
            <span class="group-tea-row-left">
              <input type="checkbox" data-subj="${escapeHtmlText(s)}" ${chk} style="accent-color:#0284c7;" />
              <span style="white-space:nowrap;">${escapeHtmlText(s)}</span>
            </span>
          </label>`;
        })
        .join('');
      els.freeSubjectsChips.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.addEventListener('change', () => {
          if (els.selFreeSubject) els.selFreeSubject.value = '';
          syncFreeSubjUI(true);
        });
      });
      syncFreeSubjUI(false);
    }

    if (els.selObsTargetTeacher) {
      const prevObsTea = els.selObsTargetTeacher.value;
      els.selObsTargetTeacher.innerHTML =
        '<option value="">-- Chọn giáo viên được dự giờ --</option>' +
        state.teachersList.map((t) => {
          const subjs = getTeacherSubjectsSet(t);
          const rec = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
            ? window.ToChuyenMon.findStaffForTeacher(t.name, t.displayName || t.name, subjs)
            : null;
          const deptTxt = rec && rec.dept ? ` (${rec.dept})` : '';
          const disp = t.displayName && t.displayName !== t.name ? `${t.name} — ${t.displayName}` : t.name;
          return `<option value="${escapeHtmlText(t.name)}">${escapeHtmlText(disp + deptTxt)}</option>`;
        }).join('');
      if (prevObsTea && state.teachersList.some((t) => t.name === prevObsTea)) {
        els.selObsTargetTeacher.value = prevObsTea;
      }
      if (els.obsTargetList) {
        const curVal = els.selObsTargetTeacher.value;
        const deptGroups = new Map();
        state.teachersList.forEach((t) => {
          const subjs = getTeacherSubjectsSet(t);
          const subjsArr = Array.from(subjs).filter((s) => !/^(?:cc|shl|chào cờ|sinh hoạt)$/i.test(String(s || '').trim()));
          const subjsStr = subjsArr.join(', ');
          const rec = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
            ? window.ToChuyenMon.findStaffForTeacher(t.name, t.displayName || t.name, subjs)
            : null;
          const cleanSubjs = subjsArr.filter((s) => !/^(?:ôn|ontn|cđ|chuyên đề|gdđp)/i.test(String(s || '').trim()));
          const staffMainSubj = rec && rec.subject ? String(rec.subject).split(/[,;/]+/)[0].trim() : '';
          const shortSubj = (staffMainSubj || cleanSubjs[0] || subjsArr[0] || '').trim();
          const deptName = (rec && rec.dept) ? String(rec.dept).trim() : 'Khác';
          const fullName = (t.displayName && t.displayName.trim()) ? t.displayName.trim() : t.name;
          const searchStr = `${fullName} ${t.name} ${subjsStr} ${deptName}`.toLowerCase();
          if (!deptGroups.has(deptName)) deptGroups.set(deptName, []);
          deptGroups.get(deptName).push({ t, fullName, shortSubj, subjsStr, deptName, searchStr });
        });
        const grpHtml = [];
        deptGroups.forEach((items, deptName) => {
          grpHtml.push(`<div class="obs-dept-group" data-obs-dept="${escapeHtmlText(deptName)}">`
            + `<div class="obs-dept-hdr"><span>${escapeHtmlText(deptName)}</span><span class="obs-dept-cnt">${items.length} GV</span></div>`
            + items.map((it) => {
                const isOn = curVal === it.t.name;
                return `<button type="button" class="group-tea-row${isOn ? ' is-checked' : ''}" data-obs-tea="${escapeHtmlText(it.t.name)}" data-label="${escapeHtmlText(it.fullName)}" data-search="${escapeHtmlText(it.searchStr)}" style="width:100%;border:none;background:${isOn ? '#eff6ff' : 'transparent'};text-align:left;">
                  <span class="group-tea-row-left"><span class="obs-tea-name">${escapeHtmlText(it.fullName)}</span></span>
                  ${it.shortSubj ? `<span class="group-tea-row-meta" title="${escapeHtmlText(it.subjsStr)}">${escapeHtmlText(it.shortSubj)}</span>` : ''}
                </button>`;
              }).join('')
            + `</div>`);
        });
        els.obsTargetList.innerHTML = grpHtml.join('');
        els.obsTargetList.querySelectorAll('button[data-obs-tea]').forEach((btn) => {
          btn.addEventListener('click', () => {
            els.selObsTargetTeacher.value = btn.dataset.obsTea;
            if (els.obsTargetDropdownLabel) els.obsTargetDropdownLabel.textContent = btn.dataset.label || btn.querySelector('.group-tea-row-left').textContent;
            els.obsTargetList.querySelectorAll('button[data-obs-tea]').forEach((b) => {
              const on = b === btn;
              b.classList.toggle('is-checked', on);
              b.style.background = on ? '#eff6ff' : 'transparent';
            });
            if (els.obsTargetDropdownPanel) {
              els.obsTargetDropdownPanel.style.display = 'none';
              els.obsTargetDropdownPanel.classList.remove('mp-portal-panel');
            }
            renderObsSuggestions();
          });
        });
        if (els.obsTargetDropdownLabel) {
          const hitTea = curVal ? state.teachersList.find((x) => x.name === curVal) : null;
          els.obsTargetDropdownLabel.textContent = hitTea ? (hitTea.displayName || hitTea.name) : '-- Chọn giáo viên được dự giờ --';
        }
      }
    }
    populateDeptExportSelect();
    renderObsLog();
  }

  function populateDeptExportSelect() {
    if (!els.selExportDeptExcel) return;
    const prev = els.selExportDeptExcel.value;
    const depts = window.ToChuyenMon && window.ToChuyenMon.getDepartments ? window.ToChuyenMon.getDepartments() : [];
    els.selExportDeptExcel.innerHTML =
      '<option value="">-- Chọn Tổ CM --</option>' +
      depts.map((d) => `<option value="${escapeHtmlText(d.name)}">🏢 ${escapeHtmlText(d.name)}</option>`).join('');
    if (prev && depts.some((d) => d.name === prev)) els.selExportDeptExcel.value = prev;
  }

  const OBS_LOG_KEY = 'fet_observation_log_v1';
  function loadObsLog() {
    try {
      const arr = JSON.parse(localStorage.getItem(OBS_LOG_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }
  function saveObsLog(arr) {
    try {
      localStorage.setItem(OBS_LOG_KEY, JSON.stringify(arr || []));
    } catch (_) {}
  }

  function openObsProgressStatsModal() {
    const logs = loadObsLog();
    const goCount = new Map();
    const gotCount = new Map();
    logs.forEach((lg) => {
      if (lg.targetKey) gotCount.set(lg.targetKey, (gotCount.get(lg.targetKey) || 0) + 1);
      (lg.observerKeys || []).forEach((k) => goCount.set(k, (goCount.get(k) || 0) + 1));
    });

    const rows = (state.teachersList || []).map((t) => {
      const disp = t.displayName || t.name;
      const rec = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
        ? window.ToChuyenMon.findStaffForTeacher(t.name, disp, getTeacherSubjectsSet(t))
        : null;
      const go = goCount.get(t.name) || 0;
      const got = gotCount.get(t.name) || 0;
      return { name: t.name, displayName: disp, dept: (rec && rec.dept) || 'Chưa phân tổ', go, got, total: go + got };
    }).sort((a, b) => b.go - a.go || a.displayName.localeCompare(b.displayName, 'vi'));

    const depts = Array.from(new Set(rows.map((r) => r.dept))).sort((a, b) => a.localeCompare(b, 'vi'));
    const old = document.getElementById('obsProgressBackdrop');
    if (old) old.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'obsProgressBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:16px;';
    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(760px,96vw);max-height:88vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.3);">
        <div style="padding:12px 16px;background:linear-gradient(90deg,#1e3a8a,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:14.5px;">📈 Tổng hợp Tiến độ Dự giờ theo Giáo viên &amp; Tổ CM</strong>
          <button type="button" id="btnCloseObsProgress" style="background:transparent;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div style="padding:12px 16px;display:flex;flex-direction:column;gap:10px;overflow:hidden;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
            <select id="selObsProgDept" class="sc-filter-select" style="width:auto;min-width:200px;padding:5px 8px;font-size:12.5px;font-weight:700;">
              <option value="">-- Tất cả Tổ chuyên môn (${rows.length} GV) --</option>
              ${depts.map((d) => `<option value="${escapeHtmlText(d)}">${escapeHtmlText(d)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-sm btn-primary" id="btnExportObsProgressExcel" style="background:#059669;border-color:#059669;font-weight:700;">📊 Xuất Excel Tiến độ</button>
          </div>
          <div id="obsProgressTableBox" style="overflow-y:auto;max-height:54vh;border:1px solid #cbd5e1;border-radius:8px;"></div>
        </div>
        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;background:#f8fafc;">
          <button type="button" class="btn btn-sm btn-soft" id="btnCancelObsProgress">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const getFiltered = () => {
      const d = document.getElementById('selObsProgDept')?.value || '';
      return d ? rows.filter((r) => r.dept === d) : rows;
    };
    const renderTbl = () => {
      const list = getFiltered();
      const box = document.getElementById('obsProgressTableBox');
      if (!box) return;
      box.innerHTML = `
        <table class="free-table" style="margin:0;">
          <thead><tr><th style="width:42px;">STT</th><th>Giáo viên</th><th>Tổ chuyên môn</th><th style="width:95px;text-align:center;">Đã đi dự</th><th style="width:95px;text-align:center;">Được dự</th></tr></thead>
          <tbody>
            ${list.map((r, i) => `
              <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td><strong>${escapeHtmlText(r.displayName)}</strong></td>
                <td style="font-size:12px;color:#475569;">${escapeHtmlText(r.dept)}</td>
                <td style="text-align:center;font-weight:700;color:${r.go > 0 ? '#047857' : '#b91c1c'};">${r.go}</td>
                <td style="text-align:center;font-weight:700;color:#1d4ed8;">${r.got}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    };
    renderTbl();
    document.getElementById('selObsProgDept')?.addEventListener('change', renderTbl);
    document.getElementById('btnExportObsProgressExcel')?.addEventListener('click', async () => {
      if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
      const list = getFiltered();
      const sRows = [
        ['BẢNG TỔNG HỢP TIẾN ĐỘ DỰ GIỜ THEO GIÁO VIÊN'],
        [`Ngày xuất: ${new Date().toLocaleDateString('vi-VN')} • Tổng: ${list.length} GV`],
        ['STT', 'Giáo viên', 'Tổ chuyên môn', 'Số tiết đã đi dự', 'Số tiết được dự']
      ];
      list.forEach((r, i) => sRows.push([i + 1, r.displayName, r.dept, r.go, r.got]));
      const wb = window.ExcelTkbImporter.createWorkbook([
        { name: 'Tien_Do_Du_Gio', rows: sRows, opts: { styled: true, headerRowIdx: 2, colWidths: [6, 26, 24, 18, 18] } }
      ]);
      await window.ZipExporter.triggerBlobDownload(wb, `Tien-Do-Du-Gio${getEffectiveDateSuffix()}.xlsx`);
    });
    const close = () => backdrop.remove();
    document.getElementById('btnCloseObsProgress')?.addEventListener('click', close);
    document.getElementById('btnCancelObsProgress')?.addEventListener('click', close);
    // Không tự đóng popup khi click vào vùng tối nền
  }

  function renderObsLog() {
    const logs = loadObsLog();
    if (els.obsLogSummaryText) {
      els.obsLogSummaryText.textContent = `📒 Sổ theo dõi & Nhật ký Dự giờ (${logs.length} lượt đã lưu)`;
    }
    const subBadge = document.getElementById('obsSubtabCountBadge');
    if (subBadge) subBadge.textContent = String(logs.length);
    if (!els.obsLogContainer) return;
    if (!logs.length) {
      els.obsLogContainer.innerHTML = '<div style="font-size:12.5px;color:#475569;padding:6px 0;">Chưa có lượt dự giờ nào được ghi nhận. Hãy chọn 1 tiết ở trên rồi bấm <strong>✓ Lưu Nhật ký</strong> để theo dõi trong học kỳ.</div>';
      return;
    }

    const obsTargetCounts = new Map();
    const observerCounts = new Map();
    logs.forEach((lg) => {
      obsTargetCounts.set(lg.targetName, (obsTargetCounts.get(lg.targetName) || 0) + 1);
      (lg.observers || []).forEach((ob) => {
        observerCounts.set(ob, (observerCounts.get(ob) || 0) + 1);
      });
    });
    const zeroObserved = state.teachersList
      .map((t) => t.displayName || t.name)
      .filter((nm) => !obsTargetCounts.has(nm));
    const topObservers = Array.from(observerCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([nm, cnt]) => `${nm} (${cnt})`)
      .join(', ');

    const observedTargetTags = Array.from(obsTargetCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
      .map(([nm, cnt]) => `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:700;background:#dcfce7;color:#166534;border:1px solid #86efac;margin:2px 3px 2px 0;">${escapeHtmlText(nm)} (${cnt})</span>`)
      .join('');
    const observerRoleTags = Array.from(observerCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
      .map(([nm, cnt]) => `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:700;background:#dbeafe;color:#1e40af;border:1px solid #93c5fd;margin:2px 3px 2px 0;">${escapeHtmlText(nm)} (${cnt})</span>`)
      .join('');
    const zeroObservedTags = zeroObserved
      .slice()
      .sort((a, b) => a.localeCompare(b, 'vi'))
      .map((nm) => `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600;background:#fff7ed;color:#9a3412;border:1px solid #fed7aa;margin:2px 3px 2px 0;">${escapeHtmlText(nm)}</span>`)
      .join('');

    const rowsHtml = logs.map((lg, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="font-size:12px;">${escapeHtmlText(lg.savedAt || '')}</td>
        <td style="font-weight:700;">${escapeHtmlText(lg.dayLabel)} — ${escapeHtmlText(lg.sessLabel)} T${escapeHtmlText(lg.periodLabel)}</td>
        <td><strong>${escapeHtmlText(lg.slotClasses)}</strong> (${escapeHtmlText(lg.slotSubj)})</td>
        <td><strong>${escapeHtmlText(lg.targetName)}</strong></td>
        <td style="font-size:12px;">${escapeHtmlText((lg.observers || []).join(', '))}</td>
        <td style="text-align:center;white-space:nowrap;">
          <button type="button" class="btn btn-sm btn-soft obs-log-edit" data-id="${escapeHtmlText(lg.id)}" style="color:#1d4ed8;border-color:#bfdbfe;background:#eff6ff;padding:2px 7px;font-size:11.5px;margin-right:3px;" title="Mở lại phiếu này để sửa">✏️ Sửa</button>
          <button type="button" class="btn btn-sm btn-ghost obs-log-del" data-id="${escapeHtmlText(lg.id)}" style="color:#dc2626;padding:2px 6px;font-size:11.5px;" title="Xóa lượt này">✕</button>
        </td>
      </tr>
    `).join('');

    els.obsLogContainer.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <div style="font-size:12px;color:#1e293b;">
          <strong>Đã dự:</strong> ${obsTargetCounts.size} GV (${logs.length} tiết) •
          <strong style="color:#b45309;">Chưa dự giờ:</strong> ${zeroObserved.length} GV
          ${topObservers ? ` • <strong>Đi dự nhiều:</strong> ${escapeHtmlText(topObservers)}` : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-soft" id="btnObsProgressStats" style="border-color:#93c5fd;color:#1d4ed8;background:#eff6ff;font-size:11.5px;padding:4px 9px;font-weight:700;">📈 Tiến độ theo GV / Tổ</button>
          <button type="button" class="btn btn-sm btn-primary" id="btnExportObsLogExcel" style="background:#059669;border-color:#059669;font-size:11.5px;padding:4px 9px;">📊 Xuất Excel Sổ dự giờ</button>
          <button type="button" class="btn btn-sm btn-ghost" id="btnClearObsLog" style="color:#dc2626;font-size:11.5px;padding:4px 9px;">🗑️ Xóa sổ</button>
        </div>
      </div>
      <details style="margin-bottom:8px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:6px 10px;font-size:12px;">
        <summary style="cursor:pointer;font-weight:700;color:#92400e;user-select:none;">📊 Thống kê chi tiết lượt dự giờ (Đã được dự: ${obsTargetCounts.size} GV • Đã đi dự: ${observerCounts.size} GV • Chưa dự: ${zeroObserved.length} GV)</summary>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
          <div><strong style="color:#166534;">Đã được dự giờ (${obsTargetCounts.size} GV):</strong> ${observedTargetTags || '<span style="color:#64748b;">Chưa có</span>'}</div>
          <div><strong style="color:#1e40af;">Cán bộ, GV đã đi dự (${observerCounts.size} GV):</strong> ${observerRoleTags || '<span style="color:#64748b;">Chưa có</span>'}</div>
          <div><strong style="color:#9a3412;">Chưa được dự giờ (${zeroObserved.length} GV):</strong> ${zeroObservedTags || '<span style="color:#059669;font-weight:700;">Tất cả GV đều đã được dự giờ!</span>'}</div>
        </div>
      </details>
      <div id="obsLogInlineEditBox" style="display:none;margin-bottom:10px;padding:10px 12px;background:#eff6ff;border:1.5px solid #93c5fd;border-radius:8px;"></div>
      <div style="overflow-x:auto;background:#fff;border-radius:8px;border:1px solid #c7d2fe;">
        <table class="free-tbl">
          <thead><tr><th style="width:42px;">STT</th><th style="width:110px;">Ngày lưu</th><th style="width:140px;">Thời điểm</th><th style="width:140px;">Lớp (Môn)</th><th>GV được dự</th><th>Người đi dự</th><th style="width:105px;">Thao tác</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    els.obsLogContainer.querySelectorAll('.obs-log-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const curLogs = loadObsLog();
        const lg = curLogs.find((x) => x.id === btn.dataset.id);
        if (!lg) return;
        const targetItem = state.teachersList.find((t) => (lg.targetTeacher && t.name === lg.targetTeacher) || (t.displayName || t.name) === lg.targetName || t.name === lg.targetName);
        if (targetItem && els.selObsTargetTeacher) {
          els.selObsTargetTeacher.value = targetItem.name;
          if (els.obsTargetDropdownLabel) {
            const disp = targetItem.displayName && targetItem.displayName !== targetItem.name ? `${targetItem.name} — ${targetItem.displayName}` : targetItem.name;
            els.obsTargetDropdownLabel.textContent = disp;
          }
          if (els.obsTargetList) {
            els.obsTargetList.querySelectorAll('button[data-obs-tea]').forEach((b) => {
              const hit = b.dataset.obsTea === targetItem.name;
              b.classList.toggle('is-checked', hit);
              b.style.background = hit ? '#e0e7ff' : 'transparent';
            });
          }
          if (renderObsSuggestions({ editLog: lg })) return;
        }
        const box = document.getElementById('obsLogInlineEditBox');
        if (!box) return;
        const obsSet = new Set(lg.observers || []);
        box.style.display = 'block';
        box.innerHTML = `
          <div style="font-weight:700;color:#1e3a8a;margin-bottom:6px;">✏️ Sửa phiếu dự giờ: ${escapeHtmlText(lg.targetName)} (${escapeHtmlText(lg.dayLabel)} — ${escapeHtmlText(lg.sessLabel)} T${escapeHtmlText(lg.periodLabel)})</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <label style="font-size:12px;font-weight:700;">Lớp: <input type="text" id="inpEditObsCls" class="sc-filter-select" value="${escapeHtmlText(lg.slotClasses || '')}" style="width:120px;padding:4px 8px;" /></label>
            <label style="font-size:12px;font-weight:700;">Môn: <input type="text" id="inpEditObsSubj" class="sc-filter-select" value="${escapeHtmlText(lg.slotSubj || '')}" style="width:150px;padding:4px 8px;" /></label>
          </div>
          <div style="font-size:12px;font-weight:700;margin-bottom:4px;">Chọn cán bộ, GV đi dự giờ:</div>
          <div style="max-height:160px;overflow-y:auto;background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
            ${state.teachersList.map((t) => {
              const fn = t.displayName || t.name;
              return `<label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;padding:2px 6px;border-radius:6px;background:#f8fafc;border:1px solid #e2e8f0;cursor:pointer;"><input type="checkbox" class="obs-inline-edit-chk" value="${escapeHtmlText(fn)}" ${obsSet.has(fn) ? 'checked' : ''} /> ${escapeHtmlText(fn)}</label>`;
            }).join('')}
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm btn-primary" id="btnSaveInlineObsEdit" style="background:#4f46e5;border-color:#4f46e5;">✓ Lưu thay đổi</button>
            <button type="button" class="btn btn-sm btn-soft" id="btnCancelInlineObsEdit">✕ Hủy</button>
          </div>
        `;
        document.getElementById('btnCancelInlineObsEdit').addEventListener('click', () => { box.style.display = 'none'; });
        document.getElementById('btnSaveInlineObsEdit').addEventListener('click', async () => {
          const pickedObs = Array.from(box.querySelectorAll('.obs-inline-edit-chk:checked')).map((c) => c.value);
          if (!pickedObs.length) { showToast('Hãy chọn ít nhất 1 người đi dự giờ!'); return; }
          const ok = await window.showAppConfirm({
            title: 'Xác nhận cập nhật phiếu dự giờ',
            message: `Bạn có chắc muốn lưu thay đổi cho phiếu dự giờ của ${lg.targetName} (${pickedObs.length} người đi dự)?`,
            okText: '✓ Cập nhật phiếu',
            cancelText: 'Hủy',
            tone: 'warn'
          });
          if (!ok) return;
          const allLogs = loadObsLog();
          const idx = allLogs.findIndex((x) => x.id === lg.id);
          if (idx >= 0) {
            allLogs[idx] = {
              ...allLogs[idx],
              slotClasses: (document.getElementById('inpEditObsCls').value || '').trim(),
              slotSubj: (document.getElementById('inpEditObsSubj').value || '').trim(),
              observers: pickedObs
            };
            saveObsLog(allLogs);
            renderObsLog();
            showToast('✓ Đã cập nhật phiếu dự giờ!');
          }
        });
      });
    });

    els.obsLogContainer.querySelectorAll('.obs-log-del').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cur = loadObsLog();
        const item = cur.find((x) => x.id === btn.dataset.id);
        const desc = item ? `${item.targetName} (${item.dayLabel} — ${item.sessLabel} T${item.periodLabel})` : 'lượt dự giờ này';
        const ok = await window.showAppConfirm({
          title: 'Xóa lượt dự giờ',
          message: `Bạn có chắc muốn xóa lượt dự giờ của ${desc} khỏi Sổ theo dõi?`,
          okText: '🗑️ Xóa lượt này',
          cancelText: 'Hủy',
          tone: 'danger'
        });
        if (!ok) return;
        const next = cur.filter((x) => x.id !== btn.dataset.id);
        saveObsLog(next);
        renderObsLog();
        showToast('Đã xóa lượt dự giờ khỏi Sổ theo dõi.');
      });
    });
    const btnClr = document.getElementById('btnClearObsLog');
    if (btnClr) {
      btnClr.addEventListener('click', async () => {
        const ok = await window.showAppConfirm({
          title: 'Xóa Sổ theo dõi dự giờ',
          message: 'Bạn có chắc muốn xóa toàn bộ lịch sử các lượt dự giờ đã ghi nhận?',
          okText: '🗑️ Xóa toàn bộ',
          cancelText: 'Hủy',
          tone: 'danger'
        });
        if (!ok) return;
        saveObsLog([]);
        renderObsLog();
      });
    }
    const btnStats = document.getElementById('btnObsProgressStats');
    if (btnStats) {
      btnStats.addEventListener('click', openObsProgressStatsModal);
    }
    const btnExp = document.getElementById('btnExportObsLogExcel');
    if (btnExp) {
      btnExp.addEventListener('click', async () => {
        if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
        const curLogs = loadObsLog();
        const s1 = [
          ['SỔ THEO DÕI & NHẬT KÝ DỰ GIỜ'],
          [`Tổng số lượt đã dự: ${curLogs.length}`],
          ['STT', 'Ngày lưu', 'Thứ', 'Buổi', 'Tiết', 'Lớp', 'Môn', 'GV được dự giờ', 'Danh sách GV đi dự']
        ];
        curLogs.forEach((lg, i) => s1.push([i + 1, lg.savedAt || '', lg.dayLabel, lg.sessLabel, lg.periodLabel, lg.slotClasses, lg.slotSubj, lg.targetName, (lg.observers || []).join(', ')]));
        const wb = window.ExcelTkbImporter.createWorkbook([
          { name: 'Nhat_Ky_Du_Gio', rows: s1, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [6, 16, 12, 10, 8, 12, 16, 22, 45] } }
        ]);
        await window.ZipExporter.triggerBlobDownload(wb, `So-Theo-Doi-Du-Gio${getEffectiveDateSuffix()}.xlsx`);
      });
    }
  }

  function getSelectedFreeFilter() {
    const checked = els.freeSubjectsChips
      ? Array.from(els.freeSubjectsChips.querySelectorAll('input[type="checkbox"]:checked')).map((c) => c.dataset.subj)
      : [];
    const deptFilter = els.selFreeDept ? els.selFreeDept.value : '';
    const singleSubj = els.selFreeSubject ? els.selFreeSubject.value : '';
    if (checked.length > 0) {
      return { subjectsSet: new Set(checked), dept: deptFilter, label: checked.join(', ') };
    }
    if (singleSubj) {
      return { subjectsSet: new Set([singleSubj]), dept: deptFilter, label: singleSubj };
    }
    if (deptFilter) {
      return {
        subjectsSet: null,
        dept: deptFilter,
        label: deptFilter === '__GVCN_HDTNHN__' ? 'Nhóm GVCN (HĐTNHN)' : `Tổ ${deptFilter}`
      };
    }
    return { subjectsSet: null, dept: '', label: '' };
  }

  function updateFreePeriodOptions(preferredVal) {
    if (!state.gridSpec || !els.selFreePeriod || !els.selFreeSession) return;
    const sIdx = Math.max(0, Number(els.selFreeSession.value) || 0);
    const sess = state.gridSpec.sessions[sIdx] || state.gridSpec.sessions[0];
    if (!sess) return;
    els.selFreePeriod.innerHTML = sess.rows
      .map((rowDef, idx) => `<option value="${idx}">Tiết ${escapeHtmlText(rowDef.label)}</option>`)
      .join('') + '<option value="all">Cả buổi</option>';
    if (preferredVal === 'all') {
      els.selFreePeriod.value = 'all';
    } else if (preferredVal != null && Number(preferredVal) < sess.rows.length) {
      els.selFreePeriod.value = String(preferredVal);
    }
  }

  const OVERLAY_VIEW_MODE_KEY = 'tkb_overlay_view_mode_v1';
  const WEB_PUSH_MODE_KEY = 'tkb_web_push_mode_v1';
  function getOverlayDisplayConfig() {
    const def = { mode: 'full_tagged', swapSession: true, swapPeriod: true, sub: true, makeup: true, hideTags: false };
    try {
      const raw = localStorage.getItem(OVERLAY_VIEW_MODE_KEY);
      if (!raw) return def;
      const obj = JSON.parse(raw);
      return Object.assign(def, obj && typeof obj === 'object' ? obj : {});
    } catch (_) { return def; }
  }
  function saveOverlayDisplayConfig(cfg) {
    try { localStorage.setItem(OVERLAY_VIEW_MODE_KEY, JSON.stringify(cfg)); } catch (_) {}
    _subAdjCache = null;
  }
  function getWebPushMode() {
    try { return localStorage.getItem(WEB_PUSH_MODE_KEY) || 'applied_tagged'; } catch (_) { return 'applied_tagged'; }
  }
  function saveWebPushMode(mode) {
    try { localStorage.setItem(WEB_PUSH_MODE_KEY, String(mode || 'applied_tagged')); } catch (_) {}
  }

  let _subAdjCache = null;
  function getSubstituteAdjustedTeacherCells(options) {
    try {
      const opts = options && typeof options === 'object' ? options : {};
      if (!opts.ignoreCheckbox) {
        const chk = document.getElementById('chkFreeApplySub');
        if (chk && !chk.checked) return null;
      }
      const useOvFilter = !opts.ignoreOverlayFilter;
      const ovCfg = useOvFilter ? getOverlayDisplayConfig() : { mode: 'full_tagged', swapSession: true, swapPeriod: true, sub: true, makeup: true, hideTags: false };
      if (useOvFilter && ovCfg.mode === 'base') return null;
      const allowSwapSession = !useOvFilter || ovCfg.mode !== 'custom' || ovCfg.swapSession !== false;
      const allowSwapPeriod = !useOvFilter || ovCfg.mode !== 'custom' || ovCfg.swapPeriod !== false;
      const allowSub = !useOvFilter || ovCfg.mode !== 'custom' || ovCfg.sub !== false;
      const allowMakeup = !useOvFilter || ovCfg.mode !== 'custom' || ovCfg.makeup !== false;
      const hideChangeTags = useOvFilter && (ovCfg.mode === 'full_clean' || (ovCfg.mode === 'custom' && !!ovCfg.hideTags));
      if (!state.gridSpec || !Array.isArray(state.classesList) || !state.classesList.length) return null;
      const rawStore = localStorage.getItem('tkb_tool_schedules_v2') || '';
      const rawDrafts = localStorage.getItem('tkb_tool_drafts_v1') || '';
      const rawWebLeave = localStorage.getItem('tkb_web_leave_cache_v1') || '';
      const rawSubLogApplied = localStorage.getItem('tkb_sub_log_applied_v1') || '';
      if (!rawStore && !rawWebLeave && !rawSubLogApplied) return null;
      const ovSig = useOvFilter ? `${ovCfg.mode}:${allowSwapSession?1:0}${allowSwapPeriod?1:0}${allowSub?1:0}${allowMakeup?1:0}${hideChangeTags?1:0}` : 'ALL';
      const cacheKey = `${state.activeSessionId || ''}|${state.classesList.length}|${state.settings.effectiveDate || ''}|${rawStore.length}|${rawDrafts.length}|${rawWebLeave.length}|${rawSubLogApplied.length}|${ovSig}`;
      const nowMs = Date.now();
      if (_subAdjCache && _subAdjCache.key === cacheKey && _subAdjCache.rawStore === rawStore && _subAdjCache.rawDrafts === rawDrafts && _subAdjCache.rawWebLeave === rawWebLeave && _subAdjCache.rawSubLogApplied === rawSubLogApplied && (nowMs - _subAdjCache.ts) < 1500) {
        const cachedRes = _subAdjCache.result;
        if (!cachedRes) return null;
        return {
          teacherCellsMap: cachedRes.teacherCellsMap,
          classCellsMap: cachedRes.classCellsMap,
          absentTeacherSlots: opts.ignoreProctoringAbsences ? cachedRes.absentNonProcSlots : cachedRes.absentAllSlots,
          absentAllSlots: cachedRes.absentAllSlots,
          absentNonProcSlots: cachedRes.absentNonProcSlots,
          absentTeacherPeriods: cachedRes.absentTeacherPeriods,
          planCount: cachedRes.planCount
        };
      }
      const subStore = rawStore ? JSON.parse(rawStore) : null;
      const activeItem = (subStore && subStore.activeId && subStore.items) ? subStore.items[subStore.activeId] : null;
      // Khi đang mở phiên TKB tuần tới (chưa đến ngày hiệu lực), không trộn nhầm phương án dạy thay của tuần cũ hơn vào TKB mới
      const curEffSt = getActiveTkbEffectiveStatus();
      let skipOldSubStore = false;
      if (curEffSt.isFuture && curEffSt.effIso && activeItem) {
        const subDateStr = extractEffectiveDateFromFileName(activeItem.name || '');
        const subEffIso = parseAnyDateToIso(subDateStr);
        if (!subEffIso || subEffIso < curEffSt.effIso) {
          skipOldSubStore = true;
        }
      }
      let plan = [];
      let absencesList = [];
      const targetWeekIsoPlan = getDefaultAuditLeaveWeekIso();
      const extractWeekNumFromAny = (txt) => {
        const s = String(txt || '').trim();
        if (!s) return 0;
        const m1 = s.match(/^wk_(\d+)$/i);
        if (m1) return Number(m1[1]) || 0;
        const m2 = s.match(/(?:tuần|tuan|lan|lần)\s*(\d+)/i);
        return m2 ? (Number(m2[1]) || 0) : 0;
      };
      const targetWeekNumPlan = (() => {
        const actSessObj = (Array.isArray(state.savedSessions) && state.activeSessionId)
          ? state.savedSessions.find((s) => s && s.id === state.activeSessionId)
          : null;
        const sessName = (actSessObj && (actSessObj.name || actSessObj.sourceFileName))
          || state.loadedFileName
          || '';
        const bySess = extractWeekNumFromAny(sessName);
        if (bySess > 0) return bySess;
        if (!targetWeekIsoPlan) return extractWeekNumFromAny((activeItem && activeItem.name) || '');
        return 0;
      })();
      const extractWeekIsoFromAny = (txt) => {
        const s = String(txt || '').trim();
        if (!s) return '';
        const iso = parseAnyDateToIso(s) || parseAnyDateToIso(extractEffectiveDateFromFileName(s));
        return iso ? getWeekMondayIsoFromDate(iso) : '';
      };
      const seenPlanSyncIds = new Set();
      const seenSwapSigs = new Set();
      const collectVersionForWeek = (v) => {
        if (!v) return;
        const vWk = extractWeekIsoFromAny(v.weekStart || v.startDate || v.date || v.name || v.label || '');
        const vWkNum = Number(v.weekNum) || extractWeekNumFromAny(v.id || '') || extractWeekNumFromAny(v.name || v.label || '');
        if (Array.isArray(v.plan)) {
          v.plan.forEach((p) => {
            if (!p) return;
            const m = p.meta || {};
            const actType = p.action && p.action.type ? String(p.action.type) : '';
            const pWk = extractWeekIsoFromAny(m.weekStart || m.date || '') || vWk;
            const pWkNum = Number(m.weekNum) || vWkNum;
            if (targetWeekIsoPlan && pWk && pWk !== targetWeekIsoPlan) return;
            if (targetWeekNumPlan > 0 && pWkNum > 0 && pWkNum !== targetWeekNumPlan) return;
            // Chặn tuyệt đối lệnh đổi buổi / đổi tiết đồng loạt nếu không rõ đúng tuần hiện hành
            if ((actType === 'swapSession' || actType === 'swapPeriod') && (targetWeekIsoPlan || targetWeekNumPlan > 0) && !pWk && !pWkNum) return;
            const sid = String(m.syncId || m.sourceId || '').trim();
            if (sid) {
              if (seenPlanSyncIds.has(sid)) return;
              seenPlanSyncIds.add(sid);
            }
            if (actType === 'swapSession' && p.action.a && p.action.b) {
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
          const wkIsoOk = !targetWeekIsoPlan || !vWk || vWk === targetWeekIsoPlan;
          const wkNumOk = !(targetWeekNumPlan > 0 && vWkNum > 0) || vWkNum === targetWeekNumPlan;
          if (wkIsoOk && wkNumOk) {
            absencesList.push(...v.absences);
          }
        }
      };
      const isModeOriginal = Boolean(activeItem && activeItem.lastVersionMode === 'original');
      if (activeItem && !skipOldSubStore) {
        if (Array.isArray(activeItem.versions) && activeItem.versions.length) {
          const mode = activeItem.lastVersionMode || '';
          if (mode === 'original') {
            plan = [];
            absencesList = [];
          } else if (mode === 'combined' || !mode) {
            activeItem.versions.forEach(collectVersionForWeek);
          } else {
            const hitV = activeItem.versions.find((v) => v && v.id === mode);
            if (hitV) {
              const hitWkNum = Number(hitV.weekNum) || extractWeekNumFromAny(hitV.id || '') || extractWeekNumFromAny(hitV.name || hitV.label || '');
              const hitWkIso = extractWeekIsoFromAny(hitV.weekStart || hitV.startDate || hitV.date || hitV.name || hitV.label || '');
              const hitMatchesTarget = (!targetWeekNumPlan || !hitWkNum || hitWkNum === targetWeekNumPlan)
                && (!targetWeekIsoPlan || !hitWkIso || hitWkIso === targetWeekIsoPlan);
              if (hitMatchesTarget) {
                collectVersionForWeek(hitV);
              } else {
                // Đang xem tuần khác với đợt đang chọn trong tab Dạy thay -> quét toàn bộ các đợt khớp tuần đang xem
                activeItem.versions.forEach(collectVersionForWeek);
              }
            } else {
              activeItem.versions.forEach(collectVersionForWeek);
            }
          }
        } else if (Array.isArray(activeItem.plan)) {
          collectVersionForWeek({ name: activeItem.name, plan: activeItem.plan, absences: activeItem.absences });
        }
      }
      // Quét bổ sung các bộ TKB khác trong subStore.items cho đúng tuần đang xem (tránh thiếu đổi buổi/dạy thay khi chuyển giữa Tuần 18 & Tuần 19)
      if (!skipOldSubStore && !isModeOriginal && subStore && subStore.items && typeof subStore.items === 'object') {
        Object.keys(subStore.items).forEach((k) => {
          if (subStore.activeId && k === subStore.activeId) return;
          const it = subStore.items[k];
          if (!it) return;
          if (Array.isArray(it.versions) && it.versions.length) {
            it.versions.forEach(collectVersionForWeek);
          } else if (Array.isArray(it.plan)) {
            collectVersionForWeek({ name: it.name, plan: it.plan, absences: it.absences });
          }
        });
      }
      if (!skipOldSubStore && !plan.length && !absencesList.length && subStore && subStore.activeId) {
        const rawDrafts2 = localStorage.getItem('tkb_tool_drafts_v1');
        if (rawDrafts2) {
          const drafts = JSON.parse(rawDrafts2) || {};
          const saved = drafts[subStore.activeId];
          plan = Array.isArray(saved) ? saved : (saved && Array.isArray(saved.plan) ? saved.plan : []);
          if (saved && !Array.isArray(saved) && Array.isArray(saved.absences)) absencesList = saved.absences;
        }
      }
      if (!plan.length && !absencesList.length && !rawWebLeave && !rawSubLogApplied) return null;

      const dayKeys = ['HAI', 'BA', 'TƯ', 'NĂM', 'SÁU', 'BẢY'];
      const mapColToDayKey = (col, colIdx) => {
        const raw = String((col && (col.label || col.name)) || '').toLowerCase();
        if (raw.includes('hai') || raw.includes('t2') || raw === '2' || raw.includes('mon')) return 'HAI';
        if ((raw.includes('ba') && !raw.includes('bảy')) || raw.includes('t3') || raw === '3' || raw.includes('tue')) return 'BA';
        if (raw.includes('tư') || raw.includes('tu') || raw.includes('t4') || raw === '4' || raw.includes('wed')) return 'TƯ';
        if (raw.includes('năm') || raw.includes('nam') || raw.includes('t5') || raw === '5' || raw.includes('thu')) return 'NĂM';
        if (raw.includes('sáu') || raw.includes('sau') || raw.includes('t6') || raw === '6' || raw.includes('fri')) return 'SÁU';
        if (raw.includes('bảy') || raw.includes('bay') || raw.includes('t7') || raw === '7' || raw.includes('sat')) return 'BẢY';
        return dayKeys[colIdx] || '';
      };
      const mapSessToLabel = (sess, sessIdx) => {
        const raw = String((sess && (sess.key || sess.label || sess.title)) || '').toLowerCase();
        if (raw.includes('afternoon') || raw.includes('chiều') || raw.includes('chieu')) return 'Chiều';
        if (raw.includes('morning') || raw.includes('sáng') || raw.includes('sang')) return 'Sáng';
        return sessIdx === 0 ? 'Sáng' : 'Chiều';
      };
      const dayKeyToIdx = new Map();
      state.gridSpec.columns.forEach((col, cIdx) => dayKeyToIdx.set(mapColToDayKey(col, cIdx), cIdx));
      const sessLblToIdx = new Map();
      state.gridSpec.sessions.forEach((sess, sIdx) => sessLblToIdx.set(mapSessToLabel(sess, sIdx), sIdx));

      const teacherByLower = new Map();
      (state.teachersList || []).forEach((t) => {
        teacherByLower.set(String(t.name || '').trim().toLowerCase(), t.name);
        if (t.displayName) teacherByLower.set(String(t.displayName).trim().toLowerCase(), t.name);
      });
      const resolveTeacherName = (raw) => {
        const s = String(raw || '').trim();
        if (!s) return '';
        return teacherByLower.get(s.toLowerCase()) || s;
      };
      const normalizeClsKey = (s) => String(s || '').trim().toLowerCase();

      // Clone flat schedule records per class from state.classesList
      const records = [];
      const classKeySet = new Set();
      state.classesList.forEach((clsObj) => {
        const cName = clsObj.displayName || clsObj.name;
        const cKey = normalizeClsKey(cName);
        classKeySet.add(cKey);
        const cells = clsObj.timetable && clsObj.timetable.cells ? clsObj.timetable.cells : [];
        state.gridSpec.sessions.forEach((sess, sIdx) => {
          const sLbl = mapSessToLabel(sess, sIdx);
          const sCells = cells[sIdx] || [];
          (sess.rows || []).forEach((rowDef, rIdx) => {
            const pNum = rIdx + 1;
            const rCells = sCells[rIdx] || [];
            state.gridSpec.columns.forEach((col, cIdx) => {
              const dKey = mapColToDayKey(col, cIdx);
              const entries = rCells[cIdx] || [];
              if (!entries.length) return;
              const subjList = [];
              const teaList = [];
              const roomList = [];
              entries.forEach((it) => {
                const sTxt = String(it.subject || '').trim();
                if (sTxt && !subjList.includes(sTxt)) subjList.push(sTxt);
                const rTxt = String(it.room || '').trim();
                if (rTxt && !roomList.includes(rTxt)) roomList.push(rTxt);
                const tArr = Array.isArray(it.teachers)
                  ? it.teachers
                  : (it.teacher ? String(it.teacher).split(/[,;/]+/) : []);
                tArr.forEach((tRaw) => {
                  const tTxt = String(tRaw || '').trim();
                  if (tTxt && !teaList.includes(tTxt)) teaList.push(tTxt);
                });
              });
              records.push({
                className: cName,
                classKey: cKey,
                origClassName: clsObj.name,
                day: dKey,
                session: sLbl,
                period: pNum,
                subject: subjList.join(' / '),
                room: roomList.join(', '),
                teachers: teaList.map(resolveTeacherName).filter(Boolean),
                changeTag: '',
                changeNote: ''
              });
            });
          });
        });
      });

      const absentTeacherSlots = new Set();
      const absentNonProcSlots = new Set();
      const absentTeacherPeriods = new Set();
      absencesList.forEach((ab) => {
        if (!ab || !ab.teacher) return;
        const tN = resolveTeacherName(ab.teacher);
        const dI = dayKeyToIdx.get(ab.day);
        const sI = sessLblToIdx.get(ab.session);
        if (tN && dI != null && sI != null) {
          const k = `${tN}||${dI}||${sI}`;
          absentTeacherSlots.add(k);
          const isProcReason = /^\s*coi\s+thi\b/i.test(String(ab.reason || ''));
          if (!isProcReason) absentNonProcSlots.add(k);
        }
      });

      // Hợp nhất đơn Báo nghỉ GV từ Web mức Bắt buộc (must) thuộc đúng tuần áp dụng TKB
      if (rawWebLeave) {
        try {
          const parsedWl = JSON.parse(rawWebLeave);
          const wlEntries = Array.isArray(parsedWl && parsedWl.entries) ? parsedWl.entries : [];
          const targetWeekIso = getDefaultAuditLeaveWeekIso();
          wlEntries.forEach((en) => {
            if (!en || en.status === 'rejected' || en.priority === 'prefer') return;
            const enWeek = parseAnyDateToIso(en.weekStart) || getWeekMondayIsoFromDate(en.date);
            if (!targetWeekIso || enWeek !== targetWeekIso) return;
            const tItem = resolveTeacherItemForLeave(en);
            if (!tItem) return;
            const wd = getIsoWeekdayInfo(en.date);
            if (wd.colIdx < 0) return;
            const sc = String(en.scope || 'full');
            if (sc === 'full' || sc === 'morning') {
              const k = `${tItem.name}||${wd.colIdx}||0`;
              absentTeacherSlots.add(k);
              absentNonProcSlots.add(k);
            }
            if (sc === 'full' || sc === 'afternoon') {
              const k = `${tItem.name}||${wd.colIdx}||1`;
              absentTeacherSlots.add(k);
              absentNonProcSlots.add(k);
            }
            if (sc === 'periods') {
              const mp = Array.isArray(en.morningPeriods) ? en.morningPeriods.map(Number) : [];
              const ap = Array.isArray(en.afternoonPeriods) ? en.afternoonPeriods.map(Number) : [];
              if (mp.length >= 5) {
                const k = `${tItem.name}||${wd.colIdx}||0`;
                absentTeacherSlots.add(k);
                absentNonProcSlots.add(k);
              } else {
                mp.forEach((pNum) => {
                  if (pNum >= 1 && pNum <= 10) absentTeacherPeriods.add(`${tItem.name}||${wd.colIdx}||0||${pNum - 1}`);
                });
              }
              if (ap.length >= 5) {
                const k = `${tItem.name}||${wd.colIdx}||1`;
                absentTeacherSlots.add(k);
                absentNonProcSlots.add(k);
              } else {
                ap.forEach((pNum) => {
                  if (pNum >= 1 && pNum <= 10) absentTeacherPeriods.add(`${tItem.name}||${wd.colIdx}||1||${pNum - 1}`);
                });
              }
            }
          });
        } catch (_) {}
      }

      const matchCls = (rec, rawCls) => {
        const k = normalizeClsKey(rawCls);
        return rec.classKey === k || normalizeClsKey(rec.origClassName) === k;
      };
      // Sắp xếp thứ tự áp dụng chuẩn logic: Đổi buổi -> Đổi tiết -> Học bù/thêm tiết -> Dạy thay/ÔnTN
      // Tránh lỗi dạy thay chạy trước lệnh đổi buổi làm lệch ngày/môn (ví dụ: Chiều T4 ⇄ Chiều T3)
      const actionOrderRank = (p) => {
        const t = p && p.action ? String(p.action.type || '') : '';
        if (t === 'swapSession') return 0;
        if (t === 'swapPeriod' || t === 'swap') return 1;
        if (t === 'add') return 2;
        if (t === 'sub' || t === 'ontn') return 3;
        return 4;
      };
      const orderedPlan = plan.slice().sort((a, b) => actionOrderRank(a) - actionOrderRank(b));
      const planSubSlots = new Set();
      orderedPlan.forEach((p) => {
        const action = p && p.action ? p.action : null;
        if (!action || !action.type) return;
        if (action.type === 'sub') {
          if (!allowSub) return;
          planSubSlots.add(`${normalizeClsKey(action.className)}|${action.day}|${action.session}|${Number(action.period)}`);
          const hit = records.find((x) => matchCls(x, action.className) && x.day === action.day && x.session === action.session && x.period === Number(action.period));
          if (hit) {
            const dI = dayKeyToIdx.get(action.day);
            const sI = sessLblToIdx.get(action.session);
            const rI = Number(action.period) - 1;
            const prevTeachers = hit.teachers.slice();
            if (!action.isSubjectChange && dI != null && sI != null && rI >= 0) {
              hit.teachers.forEach((oldT) => absentTeacherPeriods.add(`${oldT}||${dI}||${sI}||${rI}`));
            }
            const subSubj = action.subject || (p.meta && (p.meta.subject || p.meta.origSubject)) || '';
            if (subSubj) hit.subject = subSubj;
            hit.teachers = [resolveTeacherName(action.toTeacher)].filter(Boolean);
            hit.changeTag = action.isSubjectChange ? 'Đổi môn' : 'Dạy thay';
            hit.changeNote = action.isSubjectChange
              ? `Đổi môn (từ ${prevTeachers.join(', ')})`
              : (prevTeachers.length ? `Thay ${prevTeachers.join(', ')}` : 'Dạy thay');
          }
        } else if (action.type === 'add') {
          if (!allowMakeup) return;
          const pNum = Number(action.period);
          const toT = resolveTeacherName(action.toTeacher || action.teacher);
          if (action.className && action.day && action.session && pNum > 0 && toT) {
            const existing = records.find((x) => matchCls(x, action.className) && x.day === action.day && x.session === action.session && x.period === pNum);
            if (existing) {
              if (action.subject) existing.subject = action.subject;
              existing.teachers = [toT];
              existing.changeTag = 'Học bù';
              existing.changeNote = 'Học bù / Dạy bù';
            } else {
              records.push({
                className: action.className,
                classKey: normalizeClsKey(action.className),
                origClassName: action.className,
                day: action.day,
                session: action.session,
                period: pNum,
                subject: action.subject || 'Dạy bù',
                room: '',
                teachers: [toT],
                changeTag: 'Học bù',
                changeNote: 'Học bù / Dạy bù'
              });
            }
          }
        } else if (action.type === 'ontn') {
          if (!allowSub) return;
          const dI = dayKeyToIdx.get(action.day);
          const sI = sessLblToIdx.get(action.session);
          const rI = Number(action.period) - 1;
          const bHit = records.find((x) => matchCls(x, action.busyClassName) && x.day === action.day && x.session === action.session && x.period === Number(action.period));
          if (bHit) {
            const prevB = bHit.teachers.slice();
            bHit.teachers = [resolveTeacherName(action.busyToTeacher)].filter(Boolean);
            bHit.changeTag = 'Dạy thay';
            bHit.changeNote = prevB.length ? `Thay ${prevB.join(', ')}` : 'Dạy thay';
          }
          const tHit = records.find((x) => matchCls(x, action.className) && x.day === action.day && x.session === action.session && x.period === Number(action.period));
          if (tHit) {
            const prevT = tHit.teachers.slice();
            if (dI != null && sI != null && rI >= 0) {
              tHit.teachers.forEach((oldT) => absentTeacherPeriods.add(`${oldT}||${dI}||${sI}||${rI}`));
            }
            tHit.teachers = [resolveTeacherName(action.toTeacher)].filter(Boolean);
            tHit.changeTag = 'Dạy thay';
            tHit.changeNote = prevT.length ? `Thay ${prevT.join(', ')}` : 'Dạy thay ÔnTN';
          }
        } else if (action.type === 'swap' && action.a && action.b) {
          if (!allowSwapPeriod) return;
          const a = records.find((x) => matchCls(x, action.className) && x.day === action.a.day && x.session === action.a.session && x.period === Number(action.a.period));
          const b = records.find((x) => matchCls(x, action.className) && x.day === action.b.day && x.session === action.b.session && x.period === Number(action.b.period));
          if (a && b) {
            const tmpS = a.subject; a.subject = b.subject; b.subject = tmpS;
            const tmpT = a.teachers; a.teachers = b.teachers; b.teachers = tmpT;
            a.changeTag = 'Đổi giờ'; b.changeTag = 'Đổi giờ';
            a.changeNote = 'Hoán đổi tiết'; b.changeNote = 'Hoán đổi tiết';
          } else if (a) {
            a.day = action.b.day; a.session = action.b.session; a.period = Number(action.b.period);
            a.changeTag = 'Đổi giờ'; a.changeNote = 'Chuyển tiết';
          } else if (b) {
            b.day = action.a.day; b.session = action.a.session; b.period = Number(action.a.period);
            b.changeTag = 'Đổi giờ'; b.changeNote = 'Chuyển tiết';
          }
        } else if (action.type === 'swapSession' && action.a && action.b) {
          if (!allowSwapSession) return;
          const filterCls = Array.isArray(action.classes) && action.classes.length ? new Set(action.classes.map(normalizeClsKey)) : null;
          records.forEach((x) => {
            if (filterCls && !filterCls.has(x.classKey) && !filterCls.has(normalizeClsKey(x.origClassName))) return;
            if (x.day === action.a.day && x.session === action.a.session) {
              x.day = action.b.day; x.session = action.b.session;
              x.changeTag = x.changeTag || 'Đổi buổi';
              x.changeNote = x.changeNote || 'Đổi buổi học';
            } else if (x.day === action.b.day && x.session === action.b.session) {
              x.day = action.a.day; x.session = action.a.session;
              x.changeTag = x.changeTag || 'Đổi buổi';
              x.changeNote = x.changeNote || 'Đổi buổi học';
            }
          });
        } else if (action.type === 'swapPeriod' && action.a && action.b) {
          if (!allowSwapPeriod) return;
          const filterCls = Array.isArray(action.classes) && action.classes.length ? new Set(action.classes.map(normalizeClsKey)) : null;
          const pA = Number(action.a.period);
          const pB = Number(action.b.period);
          records.forEach((x) => {
            if (filterCls && !filterCls.has(x.classKey) && !filterCls.has(normalizeClsKey(x.origClassName))) return;
            if (x.day === action.a.day && x.session === action.a.session && x.period === pA) {
              x.day = action.b.day; x.session = action.b.session; x.period = pB;
              x.changeTag = x.changeTag || 'Đổi giờ';
              x.changeNote = x.changeNote || 'Đổi tiết đồng loạt';
            } else if (x.day === action.b.day && x.session === action.b.session && x.period === pB) {
              x.day = action.a.day; x.session = action.a.session; x.period = pA;
              x.changeTag = x.changeTag || 'Đổi giờ';
              x.changeNote = x.changeNote || 'Đổi tiết đồng loạt';
            }
          });
        }
      });

      // Hợp nhất các tiết đã duyệt & áp lên TKB từ Sổ Dạy thay (SubLogPortal) khớp đúng tuần áp dụng
      let subLogAppliedCount = 0;
      if (rawSubLogApplied && allowSub) {
        try {
          const slArr = JSON.parse(rawSubLogApplied);
          const targetWeekIso2 = getDefaultAuditLeaveWeekIso();
          const dowToDayKey = { 2: 'HAI', 3: 'BA', 4: 'TƯ', 5: 'NĂM', 6: 'SÁU', 7: 'BẢY' };
          if (Array.isArray(slArr)) {
            slArr.forEach((en) => {
              if (!en || en.status === 'rejected') return;
              const enWk = parseAnyDateToIso(en.weekStart) || getWeekMondayIsoFromDate(en.date);
              if (targetWeekIso2 && enWk && enWk !== targetWeekIso2) return;
              const dKey = dowToDayKey[Number(en.dow || 0)] || '';
              const sLbl = en.session === 'Chiều' ? 'Chiều' : 'Sáng';
              const pNum = Number(en.period || 0);
              if (!dKey || pNum < 1 || pNum > 5 || !en.className) return;
              const dI = dayKeyToIdx.get(dKey);
              const sI = sessLblToIdx.get(sLbl);
              const rI = pNum - 1;
              const absT = resolveTeacherName(en.absentTeacher || en.absentDisplay || '');
              if (en.category === 'absent_only') {
                if (absT && dI != null && sI != null && rI >= 0) {
                  absentTeacherPeriods.add(`${absT}||${dI}||${sI}||${rI}`);
                  subLogAppliedCount++;
                }
                return;
              }
              const toT = resolveTeacherName(en.subTeacher || en.subDisplay || '');
              if (!toT) return;
              const slKey = `${normalizeClsKey(en.className)}|${dKey}|${sLbl}|${pNum}`;
              if (planSubSlots.has(slKey)) return;
              const isSwap = en.category === 'swap_subject';
              const hit = records.find((x) => matchCls(x, en.className) && x.day === dKey && x.session === sLbl && x.period === pNum);
              if (hit) {
                const prevTeachers = hit.teachers.slice();
                if (!isSwap && dI != null && sI != null && rI >= 0) {
                  hit.teachers.forEach((oldT) => absentTeacherPeriods.add(`${oldT}||${dI}||${sI}||${rI}`));
                }
                if (isSwap && en.subSubject) hit.subject = en.subSubject;
                hit.teachers = [toT];
                hit.changeTag = isSwap ? 'Đổi môn' : 'Dạy thay';
                hit.changeNote = isSwap
                  ? `Đổi môn (từ ${prevTeachers.join(', ') || absT})`
                  : `Thay ${prevTeachers.join(', ') || absT}`;
                subLogAppliedCount++;
              } else {
                records.push({
                  className: en.className,
                  classKey: normalizeClsKey(en.className),
                  origClassName: en.className,
                  day: dKey,
                  session: sLbl,
                  period: pNum,
                  subject: en.subSubject || en.absentSubject || 'Dạy thay',
                  room: '',
                  teachers: [toT],
                  changeTag: isSwap ? 'Đổi môn' : 'Dạy thay',
                  changeNote: isSwap ? `Đổi môn (từ ${absT})` : `Thay ${absT}`
                });
                subLogAppliedCount++;
              }
            });
          }
        } catch (_) {}
      }

      const teacherCellsMap = new Map();
      (state.teachersList || []).forEach((t) => {
        teacherCellsMap.set(t.name, state.gridSpec.sessions.map((sess) =>
          (sess.rows || []).map(() => state.gridSpec.columns.map(() => []))
        ));
      });
      const classCellsMap = new Map();
      (state.classesList || []).forEach((c) => {
        const ck = normalizeClsKey(c.displayName || c.name);
        const grid = state.gridSpec.sessions.map((sess) =>
          (sess.rows || []).map(() => state.gridSpec.columns.map(() => []))
        );
        classCellsMap.set(ck, grid);
        const origK = normalizeClsKey(c.name);
        if (origK !== ck) classCellsMap.set(origK, grid);
      });
      let placedCount = 0;
      records.forEach((rec) => {
        const sIdx = sessLblToIdx.get(rec.session);
        const dIdx = dayKeyToIdx.get(rec.day);
        const rIdx = rec.period - 1;
        if (sIdx == null || dIdx == null || rIdx < 0) return;
        const cGrid = classCellsMap.get(rec.classKey) || classCellsMap.get(normalizeClsKey(rec.origClassName));
        if (cGrid && cGrid[sIdx] && cGrid[sIdx][rIdx] && cGrid[sIdx][rIdx][dIdx]) {
          cGrid[sIdx][rIdx][dIdx].push({
            subject: rec.subject,
            teachers: rec.teachers.slice(),
            room: rec.room || '',
            changeTag: hideChangeTags ? '' : (rec.changeTag || ''),
            changeNote: hideChangeTags ? '' : (rec.changeNote || '')
          });
        }
        rec.teachers.forEach((tName) => {
          const grid = teacherCellsMap.get(tName);
          if (!grid || !grid[sIdx] || !grid[sIdx][rIdx] || !grid[sIdx][rIdx][dIdx]) return;
          grid[sIdx][rIdx][dIdx].push({
            subject: rec.subject,
            students: [rec.origClassName || rec.className],
            changeTag: hideChangeTags ? '' : (rec.changeTag || '')
          });
          placedCount++;
        });
      });
      if (!plan.length && !subLogAppliedCount && !absentTeacherSlots.size && !absentTeacherPeriods.size) {
        _subAdjCache = { key: cacheKey, rawStore, rawDrafts, rawWebLeave, rawSubLogApplied, ts: nowMs, result: null };
        return null;
      }
      if (placedCount === 0) {
        _subAdjCache = { key: cacheKey, rawStore, rawDrafts, rawWebLeave, rawSubLogApplied, ts: nowMs, result: null };
        return null;
      }
      const finalRes = {
        teacherCellsMap,
        classCellsMap,
        absentTeacherSlots: opts.ignoreProctoringAbsences ? absentNonProcSlots : absentTeacherSlots,
        absentAllSlots: absentTeacherSlots,
        absentNonProcSlots,
        absentTeacherPeriods,
        planCount: plan.length + subLogAppliedCount
      };
      _subAdjCache = { key: cacheKey, rawStore, rawDrafts, rawWebLeave, rawSubLogApplied, ts: nowMs, result: finalRes };
      return finalRes;
    } catch (_) {
      return null;
    }
  }
  window.getSubstituteAdjustedTeacherCells = getSubstituteAdjustedTeacherCells;
  window.addEventListener('tkb-sub-log-applied-changed', () => {
    _subAdjCache = null;
    try { syncQuickApplySubToggleUI(); } catch (_) {}
    try { renderEntitySidebar(); } catch (_) {}
    try { renderCurrentPreview(); } catch (_) {}
  });

  function buildFreeTeacherTables(dayIdx, sessIdx, periodIdx, filterArg) {
    const sess = state.gridSpec.sessions[sessIdx] || state.gridSpec.sessions[0];
    const rowCount = sess ? sess.rows.length : 0;

    const filterObj = (filterArg && typeof filterArg === 'object' && ('subjectsSet' in filterArg || 'dept' in filterArg))
      ? filterArg
      : { subjectsSet: filterArg ? new Set([filterArg]) : null, dept: '' };

    const gvcnSet = filterObj.dept === '__GVCN_HDTNHN__'
      ? getGvcnTeachersSet()
      : (filterObj.dept ? getGroupMembersSet('dept:' + filterObj.dept) : null);
    const eligible = state.teachersList
      .map((tItem) => {
        const subjs = getTeacherSubjectsSet(tItem);
        const staffRec = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
          ? window.ToChuyenMon.findStaffForTeacher(tItem.name, tItem.displayName || tItem.name, subjs)
          : null;
        return { item: tItem, subjs, staffRec };
      })
      .filter(({ item, subjs }) => {
        if (gvcnSet && !gvcnSet.has(item.name)) return false;
        if (filterObj.subjectsSet && filterObj.subjectsSet.size > 0) {
          let hit = false;
          filterObj.subjectsSet.forEach((s) => { if (subjs.has(s)) hit = true; });
          if (!hit) return false;
        }
        return true;
      });

    const freeThisPeriod = [];
    const freeByPeriods = [];
    const freeWholeSession = [];

    const adjustedInfo = getSubstituteAdjustedTeacherCells();
    eligible.forEach(({ item, subjs, staffRec }) => {
      if (adjustedInfo && adjustedInfo.absentTeacherSlots && adjustedInfo.absentTeacherSlots.has(`${item.name}||${dayIdx}||${sessIdx}`)) {
        return;
      }
      const srcCells = (adjustedInfo && adjustedInfo.teacherCellsMap.has(item.name))
        ? adjustedInfo.teacherCellsMap.get(item.name)
        : (item.timetable && item.timetable.cells ? item.timetable.cells : []);
      const cells = srcCells[sessIdx] ? srcCells[sessIdx] : [];
      const freePs = [];
      const busyPs = [];
      const busyShortPs = [];
      const busyNumPs = [];
      let busyAtTarget = false;

      for (let r = 0; r < rowCount; r++) {
        const entries = (cells[r] && cells[r][dayIdx]) ? cells[r][dayIdx] : [];
        const pLbl = sess.rows[r].label;
        const isSubOutThisPeriod = Boolean(adjustedInfo && adjustedInfo.absentTeacherPeriods && adjustedInfo.absentTeacherPeriods.has(`${item.name}||${dayIdx}||${sessIdx}||${r}`));
        if (entries.length > 0) {
          if (r === periodIdx) busyAtTarget = true;
          const clsNames = Array.from(new Set(entries.flatMap((e) => e.students || []))).join(', ');
          busyPs.push(`T${pLbl}${clsNames ? ` (${clsNames})` : ''}`);
          busyShortPs.push(`T${pLbl}`);
          busyNumPs.push(String(pLbl));
        } else if (isSubOutThisPeriod) {
          if (r === periodIdx) busyAtTarget = true;
          busyPs.push(`T${pLbl} (Nghỉ/Dạy thay)`);
        } else {
          freePs.push(`T${pLbl}`);
        }
      }

      const subjsStr = Array.from(subjs).join(', ');
      const sessCnt = busyPs.length;
      const present = sessCnt > 0;
      const dept = staffRec ? staffRec.dept : '';
      const role = staffRec ? staffRec.role : '';
      const isBGH = /hiệu trưởng/i.test(role);
      const isTTCM = /tổ trưởng/i.test(role);
      const isTPCM = /tổ phó/i.test(role);

      if (!busyAtTarget) {
        freeThisPeriod.push({
          teacher: item.name,
          fullName: item.displayName || item.name,
          subjs: subjsStr,
          dept,
          role,
          isBGH,
          isTTCM,
          isTPCM,
          present,
          sessCnt,
          sessStatusText: present ? (busyNumPs.length ? `Có tiết ${busyNumPs.join(',')} buổi này` : 'Có tiết buổi này') : 'Không có tiết dạy cả buổi',
          busyShort: busyShortPs.join(', '),
          busyDetail: busyPs.join(', ')
        });
      }

      const rowObj = {
        teacher: item.name,
        fullName: item.displayName || item.name,
        subjs: subjsStr,
        dept,
        role,
        isBGH,
        isTTCM,
        isTPCM,
        present,
        sessCnt,
        sessStatusText: present ? (busyNumPs.length ? `Có tiết ${busyNumPs.join(',')} buổi này` : 'Có tiết buổi này') : 'Không có tiết dạy cả buổi',
        busyShort: busyShortPs.join(', '),
        busyDetail: busyPs.join(', '),
        freePs,
        busyPs
      };
      if (sessCnt === 0) freeWholeSession.push(rowObj);
      else if (freePs.length > 0) freeByPeriods.push(rowObj);
    });

    freeThisPeriod.sort((a, b) => (Number(b.present) - Number(a.present)) || (a.sessCnt - b.sessCnt) || a.teacher.localeCompare(b.teacher, 'vi'));
    freeByPeriods.sort((a, b) => (b.freePs.length - a.freePs.length) || a.teacher.localeCompare(b.teacher, 'vi'));
    freeWholeSession.sort((a, b) => a.teacher.localeCompare(b.teacher, 'vi'));

    return { freeThisPeriod, freeByPeriods, freeWholeSession };
  }

  function computeObsSuggestionsForTeacher(teacherName) {
    if (!state.gridSpec || !teacherName) return null;
    const target = state.teachersList.find((t) => t.name === teacherName);
    if (!target) return null;

    const SHARED_SUBJ_RE = /^(hđtnhn|hdtnhn|gdđp|gddp|chào cờ|chao co|shl|sinh hoạt|sinh hoat|trải nghiệm|trai nghiem|địa phương|dia phuong)/i;
    const normCoreSubj = (s) => {
      let x = String(s || '').trim().toLowerCase();
      x = x.replace(/^ôntn\s*/i, '').replace(/^ôn\s*/i, '').trim();
      if (/toán|toan/.test(x)) return 'toan';
      if (/vật lý|vat ly|^l[íý]$/.test(x)) return 'ly';
      if (/hóa|hoa/.test(x)) return 'hoa';
      if (/sinh/.test(x)) return 'sinh';
      if (/ngữ văn|ngu van|^văn$|^van$/.test(x)) return 'van';
      if (/lịch sử|lich su|^sử$|^su$/.test(x)) return 'su';
      if (/địa lý|dia ly|^địa$|^dia$/.test(x)) return 'dia';
      if (/tiếng anh|tieng anh|ngngữ|ngngu|ngoại ngữ|ngoai ngu/.test(x)) return 'anh';
      if (/tin học|tin hoc|^tin$/.test(x)) return 'tin';
      if (/kinh tế|kinh te|ktpl|gdcd|công dân|cong dan/.test(x)) return 'ktpl';
      if (/công nghệ|cong nghe|cnông|cn$|kỹ thuật|ky thuat/.test(x)) return 'congnghe';
      if (/thể dục|the duc|gdtc/.test(x)) return 'gdtc';
      if (/quốc phòng|quoc phong|gdqpan|qpan/.test(x)) return 'gdqpan';
      return x;
    };
    const buildCoreSubjSet = (subjsSet, staffRec) => {
      const out = new Set();
      if (staffRec && staffRec.subject && staffRec.subject.trim()) {
        out.add(normCoreSubj(staffRec.subject));
        return out;
      }
      subjsSet.forEach((s) => {
        const clean = String(s || '').trim();
        if (!clean || SHARED_SUBJ_RE.test(clean)) return;
        out.add(normCoreSubj(clean));
      });
      return out;
    };

    const targetSubjs = getTeacherSubjectsSet(target);
    const targetStaff = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
      ? window.ToChuyenMon.findStaffForTeacher(target.name, target.displayName || target.name, targetSubjs)
      : null;
    const targetDept = targetStaff ? targetStaff.dept : '';
    const targetCoreSubjs = buildCoreSubjSet(targetSubjs, targetStaff);

    // Precompute staff info & subjects for all other teachers
    const peers = state.teachersList
      .filter((t) => t.name !== target.name)
      .map((t) => {
        const subjs = getTeacherSubjectsSet(t);
        const rec = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
          ? window.ToChuyenMon.findStaffForTeacher(t.name, t.displayName || t.name, subjs)
          : null;
        const role = rec ? rec.role : '';
        const dept = rec ? rec.dept : '';
        return {
          item: t,
          name: t.name,
          fullName: t.displayName || t.name,
          subjs,
          coreSubjs: buildCoreSubjSet(subjs, rec),
          dept,
          role,
          isBGH: /hiệu trưởng/i.test(role),
          isTTCM: /tổ trưởng/i.test(role),
          isTPCM: /tổ phó/i.test(role)
        };
      });

    const chkReqLeaderEl = document.getElementById('chkObsRequireLeader');
    const selObsSessEl = document.getElementById('selObsSessionFilter');
    const requireLeader = chkReqLeaderEl ? !!chkReqLeaderEl.checked : true;
    const sessionFilter = selObsSessEl ? String(selObsSessEl.value || 'all') : 'all';
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });

    const candidates = [];
    state.gridSpec.columns.forEach((col, colIdx) => {
      state.gridSpec.sessions.forEach((sess, sessIdx) => {
        const isAfternoon = sess.key === 'afternoon';
        if (sessionFilter === 'morning' && isAfternoon) return;
        if (sessionFilter === 'afternoon' && !isAfternoon) return;
        const sessLabel = isAfternoon ? 'Chiều' : 'Sáng';
        const targetCellsAll = getTeacherEffectiveCells(target, adjInfo);
        (sess.rows || []).forEach((rowDef, rowIdx) => {
          const tCells = targetCellsAll && targetCellsAll[sessIdx] && targetCellsAll[sessIdx][rowIdx];
          const tEntries = (tCells && tCells[colIdx]) || [];
          if (!tEntries.length) return; // Target teacher must be teaching in this period

          const slotClasses = Array.from(new Set(tEntries.flatMap((e) => e.students || []))).join(', ');
          const slotSubj = Array.from(new Set(tEntries.map((e) => e.subject).filter(Boolean))).join(', ');

          const freeLeaders = [];
          const freeSameSubj = [];
          const freeSameDept = [];
          const freeBgh = [];
          const freeOthers = [];
          let ownDeptLeaderCount = 0;
          let presentLeaderCount = 0;

          peers.forEach((p) => {
            if (adjInfo && adjInfo.absentAllSlots && adjInfo.absentAllSlots.has(`${p.item.name}||${colIdx}||${sessIdx}`)) return;
            const pCellsAll = getTeacherEffectiveCells(p.item, adjInfo);
            const pSess = pCellsAll && pCellsAll[sessIdx];
            const pEntries = (pSess && pSess[rowIdx] && pSess[rowIdx][colIdx]) || [];
            if (pEntries.length > 0) return; // Busy this period

            let pSessCnt = 0;
            if (pSess) {
              for (let rr = 0; rr < pSess.length; rr++) {
                if (pSess[rr] && pSess[rr][colIdx] && pSess[rr][colIdx].length > 0) pSessCnt++;
              }
            }
            const pWithSess = { ...p, present: pSessCnt > 0, sessCnt: pSessCnt };

            const isOwnDept = !!(targetDept && p.dept && p.dept === targetDept);
            if (p.isTTCM || p.isTPCM) {
              if (isOwnDept) ownDeptLeaderCount++;
              if (pWithSess.present) presentLeaderCount++;
              freeLeaders.push({ ...pWithSess, isOwnDept });
            }
            if (p.isBGH) freeBgh.push(pWithSess);

            let sharesSubj = false;
            targetCoreSubjs.forEach((s) => { if (p.coreSubjs.has(s)) sharesSubj = true; });
            if (sharesSubj) freeSameSubj.push(pWithSess);
            if (isOwnDept) freeSameDept.push(pWithSess);
            if (!sharesSubj && !isOwnDept && !p.isBGH) freeOthers.push(pWithSess);
          });

          // Mandatory TTCM/TPCM check (configurable via quick filter checkbox)
          if (requireLeader && freeLeaders.length === 0) return;

          candidates.push({
            colIdx,
            sessIdx,
            rowIdx,
            dayLabel: col.label,
            sessLabel,
            periodLabel: rowDef.label || String(rowIdx + 1),
            slotClasses,
            slotSubj,
            freeLeaders,
            freeSameSubj,
            freeSameDept,
            freeBgh,
            freeOthers,
            ownDeptLeaderCount,
            presentLeaderCount
          });
        });
      });
    });

    candidates.sort((a, b) => {
      if ((b.ownDeptLeaderCount > 0 ? 1 : 0) !== (a.ownDeptLeaderCount > 0 ? 1 : 0)) {
        return (b.ownDeptLeaderCount > 0 ? 1 : 0) - (a.ownDeptLeaderCount > 0 ? 1 : 0);
      }
      if ((b.presentLeaderCount > 0 ? 1 : 0) !== (a.presentLeaderCount > 0 ? 1 : 0)) {
        return (b.presentLeaderCount > 0 ? 1 : 0) - (a.presentLeaderCount > 0 ? 1 : 0);
      }
      if (b.freeSameSubj.length !== a.freeSameSubj.length) return b.freeSameSubj.length - a.freeSameSubj.length;
      if (b.freeSameDept.length !== a.freeSameDept.length) return b.freeSameDept.length - a.freeSameDept.length;
      if (b.freeBgh.length !== a.freeBgh.length) return b.freeBgh.length - a.freeBgh.length;
      return b.freeLeaders.length - a.freeLeaders.length;
    });

    return {
      targetName: target.displayName || target.name,
      targetDept,
      targetSubjs: Array.from(targetSubjs).join(', '),
      candidates
    };
  }

  function renderObsSuggestions(opts) {
    if (!els.obsSuggestResultContainer || !els.selObsTargetTeacher) return false;
    const tName = els.selObsTargetTeacher.value;
    const obsLogEl = document.getElementById('obsLogDetails');
    if (!tName) {
      els.obsSuggestResultContainer.innerHTML = '';
      els.obsSuggestResultContainer.style.display = 'none';
      if (obsLogEl) obsLogEl.open = true;
      return false;
    }
    els.obsSuggestResultContainer.style.display = 'block';
    if (obsLogEl) obsLogEl.open = false;
    const res = computeObsSuggestionsForTeacher(tName);
    if (!res) return false;

    if (!res.candidates.length) {
      const chkReqLeaderEl = document.getElementById('chkObsRequireLeader');
      const selObsSessEl = document.getElementById('selObsSessionFilter');
      const reqLeader = chkReqLeaderEl ? !!chkReqLeaderEl.checked : true;
      const sessF = selObsSessEl ? String(selObsSessEl.value || 'all') : 'all';
      const hintParts = [];
      if (reqLeader) hintParts.push('bỏ chọn "Bắt buộc có TTCM / TPCM"');
      if (sessF !== 'all') hintParts.push('chuyển sang "Cả ngày (Sáng + Chiều)"');
      const hintHtml = hintParts.length ? `<div style="margin-top:4px;font-size:12px;font-weight:500;color:#7f1d1d;">Gợi ý: thử ${hintParts.join(' hoặc ')} để xem thêm tiết.</div>` : '';
      els.obsSuggestResultContainer.innerHTML = `<div style="padding:12px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;color:#991b1b;font-weight:600;">Không tìm thấy tiết dạy phù hợp của <strong>${escapeHtmlText(res.targetName)}</strong> theo bộ lọc hiện tại.${hintHtml}</div>`;
      return false;
    }

    const fmtLeaders = (arr) => {
      if (!arr || !arr.length) return '<span style="color:#94a3b8;font-style:italic;font-size:12px;">Không có TTCM/TPCM rảnh</span>';
      return arr.map((x) => {
      const tag = x.isTTCM ? 'TTCM' : 'TPCM';
      const bg = x.isOwnDept ? 'background:#dcfce7;color:#166534;border:1px solid #86efac;' : 'background:#fef3c7;color:#92400e;border:1px solid #fcd34d;';
      const stStyle = x.present
        ? 'background:#ffffff;color:#047857;border:1px solid #34d399;padding:0 5px;border-radius:999px;font-weight:700;font-size:10.5px;margin-left:3px;'
        : 'background:#fff1f2;color:#be123c;border:1px solid #fda4af;padding:0 5px;border-radius:999px;font-weight:700;font-size:10.5px;margin-left:3px;';
      const st = x.present ? 'có tiết' : 'nghỉ cả buổi';
      return `<span title="${escapeHtmlText(x.fullName)}" style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:11.5px;font-weight:700;margin:1px 3px 1px 0;${bg}">${tag}: ${escapeHtmlText(x.name || x.fullName)}${x.isOwnDept ? ' ★' : ''}<span style="${stStyle}">${st}</span></span>`;
    }).join('');
    };

    const fmtChipList = (arr, maxShow, toneCls) => {
      if (!arr || !arr.length) return '<span style="color:#94a3b8;">—</span>';
      const shown = arr.slice(0, maxShow).map((x) => `<span class="obs-chip-pill ${toneCls}" title="${escapeHtmlText(x.fullName)}">${escapeHtmlText(x.name || x.fullName)}</span>`).join('');
      const rest = arr.length > maxShow ? `<span class="obs-chip-pill is-more" title="${escapeHtmlText(arr.map((x) => x.fullName).join(', '))}">+${arr.length - maxShow}</span>` : '';
      return `<div class="obs-chip-wrap">${shown}${rest}</div>`;
    };

    const rowsHtml = res.candidates.map((c, idx) => {
      const rankHtml = idx === 0
        ? '<span class="obs-rank-badge is-top1">🥇 #1</span>'
        : (idx === 1
          ? '<span class="obs-rank-badge is-top2">🥈 #2</span>'
          : (idx === 2
            ? '<span class="obs-rank-badge is-top3">🥉 #3</span>'
            : `<span class="obs-rank-badge">#${idx + 1}</span>`));
      const othersArr = c.freeOthers || [];
      const othersHtml = othersArr.length
        ? `<span class="obs-chip-pill is-more" title="${escapeHtmlText(othersArr.map((x) => x.fullName).join(', '))}">+${othersArr.length} GV</span>`
        : '<span style="color:#94a3b8;">—</span>';
      return `
      <tr class="${idx === 0 ? 'obs-row-top1' : (idx < 3 ? 'obs-row-top3' : '')}">
        <td style="text-align:center;">${rankHtml}</td>
        <td><strong>${escapeHtmlText(c.dayLabel)} — ${c.sessLabel} T${escapeHtmlText(c.periodLabel)}</strong><br/><span style="font-size:11.5px;color:#4f46e5;font-weight:700;">Lớp ${escapeHtmlText(c.slotClasses || '—')} (${escapeHtmlText(c.slotSubj || '')})</span></td>
        <td>${fmtLeaders(c.freeLeaders)}</td>
        <td title="${escapeHtmlText(c.freeSameSubj.map((x) => x.fullName).join(', '))}">${fmtChipList(c.freeSameSubj, 4, 'is-subj')}</td>
        <td title="${escapeHtmlText(c.freeSameDept.map((x) => x.fullName).join(', '))}">${fmtChipList(c.freeSameDept, 4, 'is-dept')}</td>
        <td title="${escapeHtmlText(c.freeBgh.map((x) => x.fullName).join(', '))}">${fmtChipList(c.freeBgh, 3, 'is-bgh')}</td>
        <td style="text-align:center;">${othersHtml}</td>
        <td style="text-align:center;">
          <button type="button" class="btn btn-sm btn-primary obs-pick-slot" data-idx="${idx}" style="height:28px;padding:0 10px;font-size:11.5px;font-weight:700;white-space:nowrap;background:#059669;border-color:#059669;">✓ Lập phiếu</button>
        </td>
      </tr>
    `;
    }).join('');

    els.obsSuggestResultContainer.innerHTML = `
      <div id="obsSuggestCollapsedBar" style="display:none;margin-bottom:10px;padding:9px 12px;background:#eef2ff;border:2px solid #818cf8;border-radius:10px;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <span style="font-size:12.5px;color:#1e1b4b;">GV được dự giờ: <strong>${escapeHtmlText(res.targetName)}</strong> • Đang chọn danh sách đi dự giờ cho tiết bên dưới</span>
        <button type="button" class="btn btn-sm btn-soft" id="btnShowObsCandidates" style="padding:3px 10px;font-size:12px;color:#4338ca;border-color:#a5b4fc;background:#ffffff;">▲ Hiện lại bảng tiết gợi ý (${res.candidates.length} tiết)</button>
      </div>
      <div id="obsSuggestCandidatesWrap" style="background:#ffffff;border:1.5px solid #c7d2fe;border-radius:10px;padding:10px 12px;box-shadow:0 2px 8px rgba(49,46,129,0.06);">
        <div style="margin-bottom:8px;font-size:12.5px;color:#1e293b;">
          GV được dự giờ: <strong>${escapeHtmlText(res.targetName)}</strong> ${res.targetDept ? `• Tổ: <strong>${escapeHtmlText(res.targetDept)}</strong>` : ''} • Môn: <strong>${escapeHtmlText(res.targetSubjs || '—')}</strong> • Tìm thấy <strong style="color:#059669;">${res.candidates.length} tiết</strong> đạt tiêu chí (★ = TTCM/TPCM cùng tổ).
        </div>
        <div style="overflow-x:auto;border:1px solid #cbd5e1;border-radius:8px;">
          <table class="free-tbl">
            <thead><tr><th style="width:58px;">Hạng</th><th style="width:175px;">Tiết dạy &amp; Lớp</th><th>TTCM / TPCM dự giờ</th><th style="width:160px;">GV cùng môn</th><th style="width:160px;">GV cùng tổ</th><th style="width:110px;">BGH</th><th style="width:76px;text-align:center;">GV khác</th><th style="width:104px;text-align:center;">Thao tác</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
      <div id="obsSuggestPrintPanel" style="display:none;margin-top:12px;padding:12px 14px;background:#f0fdf4;border:2px solid #10b981;border-left:6px solid #059669;border-radius:12px;box-shadow:0 4px 14px rgba(5,150,105,0.12);"></div>
    `;

    const toggleCandidatesVisibility = (showCandidates) => {
      const wrap = document.getElementById('obsSuggestCandidatesWrap');
      const bar = document.getElementById('obsSuggestCollapsedBar');
      if (wrap) wrap.style.display = showCandidates ? 'block' : 'none';
      if (bar) bar.style.display = showCandidates ? 'none' : 'flex';
    };
    const btnShowCand = document.getElementById('btnShowObsCandidates');
    if (btnShowCand) btnShowCand.addEventListener('click', () => toggleCandidatesVisibility(true));

    const renderSuggestPrintPanel = (cIdx, editingLog) => {
      const c = res.candidates[cIdx];
      const panel = document.getElementById('obsSuggestPrintPanel');
      if (!c || !panel) return;
      const { freeThisPeriod } = buildFreeTeacherTables(c.colIdx, c.sessIdx, c.rowIdx, { subjectsSet: null, dept: '' });
      const leaderNames = new Set(c.freeLeaders.map((x) => x.name));
      const ownDeptLeaderNames = new Set(c.freeLeaders.filter((x) => x.isOwnDept).map((x) => x.name));
      const sameSubjNames = new Set(c.freeSameSubj.map((x) => x.name));
      const sameDeptNames = new Set(c.freeSameDept.map((x) => x.name));

      const classifyObserver = (r) => {
        if (ownDeptLeaderNames.has(r.teacher)) return { rank: 1, group: 'TTCM / TPCM cùng tổ', bg: '#dcfce7;color:#166534' };
        if (leaderNames.has(r.teacher)) return { rank: 2, group: 'TTCM / TPCM tổ khác', bg: '#fef3c7;color:#92400e' };
        if (r.isBGH) return { rank: 3, group: 'BGH', bg: '#ede9fe;color:#5b21b6' };
        if (sameSubjNames.has(r.teacher)) return { rank: 4, group: 'Cùng môn', bg: '#dbeafe;color:#1e40af' };
        if (sameDeptNames.has(r.teacher)) return { rank: 5, group: 'Cùng tổ', bg: '#e0f2fe;color:#0369a1' };
        return { rank: 6, group: 'Tổ / Môn khác', bg: '#f1f5f9;color:#475569' };
      };

      const eligibleObservers = freeThisPeriod
        .filter((r) => r.teacher !== tName)
        .map((r) => ({ ...r, obsMeta: classifyObserver(r) }))
        .sort((a, b) => (a.obsMeta.rank - b.obsMeta.rank) || a.fullName.localeCompare(b.fullName, 'vi'));

      const editObsSet = editingLog ? new Set(editingLog.observers || []) : null;
      const rows = eligibleObservers.map((r, i) => {
        const autoCheck = editObsSet ? (editObsSet.has(r.fullName) || editObsSet.has(r.teacher)) : (ownDeptLeaderNames.has(r.teacher) || sameSubjNames.has(r.teacher));
        const shortRole = r.role ? r.role.replace('Tổ trưởng chuyên môn', 'TTCM').replace('Tổ phó chuyên môn', 'TPCM').replace('Phó hiệu trưởng', 'PHT').replace('Hiệu trưởng', 'HT') : '';
        const searchStr = `${r.fullName} ${r.teacher} ${r.dept || ''} ${r.subjs} ${shortRole}`.toLowerCase();
        return `
          <tr class="obs-sug-row" data-search="${escapeHtmlText(searchStr)}" data-present="${r.present ? '1' : '0'}">
            <td style="text-align:center;"><input type="checkbox" class="obs-sug-chk" data-tea="${escapeHtmlText(r.teacher)}" ${autoCheck ? 'checked' : ''} style="accent-color:#059669;cursor:pointer;" /></td>
            <td style="text-align:center;">${i + 1}</td>
            <td><strong>${escapeHtmlText(r.fullName)}</strong></td>
            <td style="font-size:12px;">${r.busyDetail ? `<span style="color:#047857;font-weight:700;">${r.sessCnt} tiết:</span> ${escapeHtmlText(r.busyDetail)}` : '<span style="color:#be123c;font-weight:600;">Không có tiết cả buổi</span>'}</td>
            <td style="text-align:center;"><span style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;background:${r.obsMeta.bg};">${escapeHtmlText(r.obsMeta.group)}</span></td>
            <td style="font-size:12px;">${shortRole ? `<strong>${escapeHtmlText(shortRole)}</strong> • ` : ''}${escapeHtmlText(r.dept || '—')}</td>
            <td>${escapeHtmlText(r.subjs)}</td>
          </tr>
        `;
      }).join('');

      panel.style.display = 'block';
      toggleCandidatesVisibility(false);
      panel.innerHTML = `
        ${editingLog ? `<div style="margin-bottom:8px;padding:7px 10px;border-radius:8px;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;font-size:12.5px;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:8px;"><span>✏️ Đang sửa phiếu dự giờ đã lưu (${escapeHtmlText(editingLog.savedAt || '')})</span><button type="button" class="btn btn-sm btn-soft" id="btnCancelEditObsSug" style="padding:2px 8px;font-size:11.5px;">✕ Hủy sửa</button></div>` : ''}
        <div style="margin-bottom:8px;">
          <div style="margin-bottom:8px;">
            <div style="font-weight:700;font-size:13.5px;color:#166534;">📋 Phiếu dự giờ tiết đang chọn: ${escapeHtmlText(c.dayLabel)} — ${c.sessLabel} T${escapeHtmlText(c.periodLabel)} • Lớp ${escapeHtmlText(c.slotClasses)} (${escapeHtmlText(c.slotSubj)}) • GV dạy: ${escapeHtmlText(res.targetName)}</div>
            <div style="font-size:12px;color:#475569;margin-top:2px;"><strong style="color:#065f46;">Chọn danh sách cán bộ, giáo viên đi dự giờ:</strong> Chỉ liệt kê ${eligibleObservers.length} cán bộ, GV không có tiết ở Tiết ${escapeHtmlText(c.periodLabel)} ${editingLog ? '(đã tải lại danh sách đã lưu)' : '(mặc định tích sẵn TTCM, TPCM cùng tổ và GV cùng môn)'}:</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;width:100%;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <span id="obsSugSelBadge" class="free-badge free-badge-green">Đã chọn: 0 GV</span>
              <button type="button" class="btn btn-sm btn-soft" id="btnObsSugClear" style="display:none;padding:4px 9px;font-size:12px;color:#b91c1c;border-color:#fecaca;background:#fef2f2;" title="Bỏ chọn nhanh tất cả">✖ Bỏ chọn</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btnObsSugClosePanel" style="padding:4px 8px;font-size:12px;color:#475569;" title="Thu gọn phiếu này">✕ Đóng phiếu</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-left:auto;justify-content:flex-end;">
              <button type="button" class="btn btn-sm btn-primary" id="btnObsSugExportExcel" style="background:#059669;border-color:#059669;padding:4px 10px;font-size:12px;">📊 Xuất Excel DS đi dự giờ</button>
              <button type="button" class="btn btn-sm btn-soft" id="btnObsSugExportWord" style="padding:4px 10px;font-size:12px;">📄 Xuất Word (In) DS đi dự giờ</button>
              <button type="button" class="btn btn-sm btn-primary" id="btnObsSugSendNotice" style="background:#7c3aed;border-color:#7c3aed;padding:4px 10px;font-size:12px;">📩 Gửi lịch (Zalo / Email)</button>
              <button type="button" class="btn btn-sm btn-primary" id="btnObsSugSaveLog" style="background:${editingLog ? '#d97706' : '#4f46e5'};border-color:${editingLog ? '#d97706' : '#4f46e5'};padding:4px 12px;font-size:12px;font-weight:700;">${editingLog ? '✓ Cập nhật phiếu' : '✓ Lưu Nhật ký'}</button>
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <input type="text" id="inpObsSugFilter" class="sc-filter-select" placeholder="🔍 Tìm nhanh tên GV, tổ, môn (không cần dấu)..." style="width:270px;padding:4px 9px;font-size:12px;" />
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#065f46;cursor:pointer;background:#ffffff;border:1px solid #86efac;padding:4px 10px;border-radius:999px;user-select:none;">
            <input type="checkbox" id="chkObsSugPresentOnly" style="accent-color:#059669;" /> Chỉ hiện GV có tiết buổi này
          </label>
        </div>
        <div style="max-height:56vh;overflow:auto;background:#fff;border-radius:8px;border:1px solid #cbd5e1;">
          <table class="free-tbl">
            <thead><tr><th style="position:sticky;top:0;z-index:2;background:#f1f5f9;width:36px;text-align:center;"><input type="checkbox" id="chkObsSugAll" style="accent-color:#059669;cursor:pointer;" /></th><th style="position:sticky;top:0;z-index:2;background:#f1f5f9;width:44px;">STT</th><th style="position:sticky;top:0;z-index:2;background:#f1f5f9;">Cán bộ, GV (không có tiết)</th><th style="position:sticky;top:0;z-index:2;background:#f1f5f9;">Các tiết dạy khác trong buổi</th><th style="position:sticky;top:0;z-index:2;background:#f1f5f9;width:120px;">Nhóm</th><th style="position:sticky;top:0;z-index:2;background:#f1f5f9;">Chức vụ &amp; Tổ CM</th><th style="position:sticky;top:0;z-index:2;background:#f1f5f9;">Chuyên môn</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;

      const applyObsSugFilter = () => {
        const q = (document.getElementById('inpObsSugFilter') && document.getElementById('inpObsSugFilter').value) || '';
        const presentOnly = !!(document.getElementById('chkObsSugPresentOnly') && document.getElementById('chkObsSugPresentOnly').checked);
        panel.querySelectorAll('.obs-sug-row').forEach((tr) => {
          const okText = !q || matchesViSearch(tr.dataset.search || '', q);
          const okPresent = !presentOnly || tr.dataset.present === '1';
          tr.style.display = (okText && okPresent) ? '' : 'none';
        });
      };
      const inpSugFilt = document.getElementById('inpObsSugFilter');
      const chkSugPres = document.getElementById('chkObsSugPresentOnly');
      if (inpSugFilt) inpSugFilt.addEventListener('input', applyObsSugFilter);
      if (chkSugPres) chkSugPres.addEventListener('change', applyObsSugFilter);
      const btnCancelEdit = document.getElementById('btnCancelEditObsSug');
      if (btnCancelEdit) btnCancelEdit.addEventListener('click', () => renderSuggestPrintPanel(cIdx, null));
      const btnClosePanel = document.getElementById('btnObsSugClosePanel');
      if (btnClosePanel) {
        btnClosePanel.addEventListener('click', () => {
          panel.style.display = 'none';
          panel.innerHTML = '';
          toggleCandidatesVisibility(true);
        });
      }

      const updateSugBadge = () => {
        const chks = Array.from(panel.querySelectorAll('.obs-sug-chk'));
        const cnt = chks.filter((x) => x.checked).length;
        const b = document.getElementById('obsSugSelBadge');
        if (b) b.textContent = `Đã chọn: ${cnt} GV`;
        const allEl = document.getElementById('chkObsSugAll');
        if (allEl) allEl.checked = chks.length > 0 && cnt === chks.length;
        const clrBtn = document.getElementById('btnObsSugClear');
        if (clrBtn) clrBtn.style.display = cnt > 0 ? 'inline-flex' : 'none';
      };
      updateSugBadge();
      const btnSugClr = document.getElementById('btnObsSugClear');
      if (btnSugClr) {
        btnSugClr.addEventListener('click', () => {
          panel.querySelectorAll('.obs-sug-chk').forEach((x) => { x.checked = false; });
          updateSugBadge();
        });
      }
      const chkAll = document.getElementById('chkObsSugAll');
      if (chkAll) {
        chkAll.addEventListener('change', () => {
          panel.querySelectorAll('.obs-sug-chk').forEach((x) => { x.checked = chkAll.checked; });
          updateSugBadge();
        });
      }
      panel.querySelectorAll('.obs-sug-chk').forEach((x) => x.addEventListener('change', updateSugBadge));

      const exportSug = async (kind) => {
        const pickedSet = new Set(Array.from(panel.querySelectorAll('.obs-sug-chk:checked')).map((x) => x.dataset.tea));
        const picked = eligibleObservers.filter((r) => pickedSet.has(r.teacher));
        if (!picked.length) { showToast('Hãy tích chọn ít nhất 1 GV dự giờ!'); return; }
        const subTitle = `GV được dự giờ: ${res.targetName} • Lớp ${c.slotClasses} (${c.slotSubj}) • ${c.dayLabel} (${c.sessLabel} Tiết ${c.periodLabel}) • Số người dự: ${picked.length} GV`;
        if (kind === 'excel') {
          if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
          const xRows = [
            [`DANH SÁCH CÁN BỘ, GIÁO VIÊN ĐI DỰ GIỜ — GV DẠY: ${res.targetName.toUpperCase()} — LỚP ${c.slotClasses}`],
            [subTitle],
            ['STT', 'Họ và tên GV dự giờ', 'Tổ chuyên môn', 'Chức vụ', 'Chuyên môn', 'Các tiết dạy trong buổi', 'Ký tên / Ghi chú']
          ];
          picked.forEach((r, i) => xRows.push([i + 1, r.fullName, r.dept || '', r.role || '', r.subjs, r.busyDetail ? `${r.sessCnt} tiết: ${r.busyDetail}` : 'Không có tiết cả buổi', '']));
          const wb = window.ExcelTkbImporter.createWorkbook([
            { name: `DuGio_T${c.periodLabel}`, rows: xRows, opts: { styled: true, headerRowIdx: 2, colWidths: [6, 24, 24, 18, 16, 30, 18] } }
          ]);
          await window.ZipExporter.triggerBlobDownload(wb, `Phieu-DuGio-${c.slotClasses}-T${c.periodLabel}${getEffectiveDateSuffix()}.xlsx`);
        } else {
          const wHtml = `<table class="tbl"><thead><tr><th style="width:40px;">STT</th><th>Họ và tên GV dự giờ</th><th>Tổ chuyên môn</th><th>Chức vụ</th><th>Chuyên môn</th><th>Các tiết dạy trong buổi</th><th style="width:110px;">Ký tên / Ghi chú</th></tr></thead><tbody>${picked.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td><td><strong>${escapeHtmlText(r.fullName)}</strong></td><td>${escapeHtmlText(r.dept || '')}</td><td>${escapeHtmlText(r.role || '')}</td><td>${escapeHtmlText(r.subjs)}</td><td>${r.busyDetail ? `${r.sessCnt} tiết: ${escapeHtmlText(r.busyDetail)}` : 'Không có tiết cả buổi'}</td><td></td></tr>`).join('')}</tbody></table>`;
          await downloadWordHtmlDoc('DANH SÁCH CÁN BỘ, GIÁO VIÊN ĐI DỰ GIỜ', subTitle, wHtml, `Phieu-DuGio-${c.slotClasses}-T${c.periodLabel}`, 'portrait');
        }
      };
      document.getElementById('btnObsSugSaveLog').addEventListener('click', async () => {
        const pickedSet = new Set(Array.from(panel.querySelectorAll('.obs-sug-chk:checked')).map((x) => x.dataset.tea));
        const picked = eligibleObservers.filter((r) => pickedSet.has(r.teacher));
        if (!picked.length) { showToast('Hãy tích chọn ít nhất 1 GV dự giờ trước khi lưu!'); return; }
        const logs = loadObsLog();
        const todayStr = new Date().toLocaleDateString('vi-VN');
        const entryObj = {
          id: editingLog ? editingLog.id : `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          savedAt: editingLog ? (editingLog.savedAt || todayStr) : todayStr,
          colIdx: c.colIdx,
          sessIdx: c.sessIdx,
          rowIdx: c.rowIdx,
          dayLabel: c.dayLabel,
          sessLabel: c.sessLabel,
          periodLabel: c.periodLabel,
          slotClasses: c.slotClasses,
          slotSubj: c.slotSubj,
          targetTeacher: tName,
          targetName: res.targetName,
          observers: picked.map((r) => r.fullName)
        };
        const matchIdx = editingLog
          ? logs.findIndex((x) => x.id === editingLog.id)
          : logs.findIndex((x) => x.savedAt === todayStr && x.targetName === res.targetName && x.dayLabel === c.dayLabel && x.sessLabel === c.sessLabel && x.periodLabel === c.periodLabel);
        if (editingLog) {
          const okUpdate = await window.showAppConfirm({
            title: 'Xác nhận cập nhật phiếu dự giờ',
            message: `Bạn có chắc muốn lưu thay đổi cho phiếu dự giờ của ${res.targetName} (${c.dayLabel} — ${c.sessLabel} T${c.periodLabel}) với ${picked.length} cán bộ/GV đi dự?`,
            okText: '✓ Cập nhật phiếu',
            cancelText: 'Hủy',
            tone: 'warn'
          });
          if (!okUpdate) return;
        } else if (matchIdx >= 0) {
          const okOverwrite = await window.showAppConfirm({
            title: 'Phiếu dự giờ đã tồn tại hôm nay',
            message: `Tiết ${c.periodLabel} (${c.dayLabel} — ${c.sessLabel}) của ${res.targetName} đã có trong Sổ theo dõi hôm nay.\nBạn có muốn cập nhật đè danh sách mới (${picked.length} GV dự) lên lượt cũ không?`,
            okText: '✓ Cập nhật đè',
            cancelText: 'Hủy',
            tone: 'warn'
          });
          if (!okOverwrite) return;
        }
        if (matchIdx >= 0) {
          entryObj.id = logs[matchIdx].id;
          logs[matchIdx] = entryObj;
        } else {
          logs.unshift(entryObj);
        }
        saveObsLog(logs);
        renderObsLog();
        if (els.obsLogDetails) els.obsLogDetails.open = true;
        showToast(matchIdx >= 0 ? `✓ Đã cập nhật phiếu dự giờ của ${res.targetName} (${picked.length} GV dự)!` : `✓ Đã lưu lượt dự giờ của ${res.targetName} (${picked.length} GV dự) vào Sổ theo dõi!`);
        panel.style.display = 'none';
        panel.innerHTML = '';
        toggleCandidatesVisibility(false);
        const barSpan = document.querySelector('#obsSuggestCollapsedBar span');
        if (barSpan) barSpan.innerHTML = `GV được dự giờ: <strong>${escapeHtmlText(res.targetName)}</strong> • Đã lưu xong phiếu dự giờ (${escapeHtmlText(c.dayLabel)} — ${escapeHtmlText(c.sessLabel)} T${escapeHtmlText(c.periodLabel)})`;
      });
      document.getElementById('btnObsSugExportExcel').addEventListener('click', () => exportSug('excel'));
      document.getElementById('btnObsSugExportWord').addEventListener('click', () => exportSug('word'));
      document.getElementById('btnObsSugSendNotice').addEventListener('click', async () => {
        const pickedSet = new Set(Array.from(panel.querySelectorAll('.obs-sug-chk:checked')).map((x) => x.dataset.tea));
        const picked = eligibleObservers.filter((r) => pickedSet.has(r.teacher));
        if (!picked.length) { showToast('Hãy tích chọn ít nhất 1 cán bộ/GV đi dự giờ để gửi thông báo!'); return; }
        if (!window.SenderAssistant) { showToast('Chức năng gửi Zalo/Email chưa sẵn sàng!'); return; }
        const targetsWithContact = picked.map((r) => {
          const ct = window.SenderAssistant.getContact ? window.SenderAssistant.getContact('teacher', r.teacher) : null;
          return { r, phone: ct && ct.phone ? ct.phone : '', email: ct && ct.email ? ct.email : '' };
        });
        const zaloCnt = targetsWithContact.filter((x) => x.phone).length;
        const emailCnt = targetsWithContact.filter((x) => x.email).length;
        if (!zaloCnt && !emailCnt) {
          showToast('Các GV đã chọn chưa có SĐT Zalo hoặc Email trong Danh bạ!');
          return;
        }
        const ok = await window.showAppConfirm({
          title: 'Gửi thông báo lịch dự giờ',
          message: `Gửi lịch dự giờ (${c.dayLabel} — ${c.sessLabel} T${c.periodLabel}, Lớp ${c.slotClasses} • ${c.slotSubj}, GV dạy: ${res.targetName}) tới ${picked.length} người?\n• Có SĐT Zalo: ${zaloCnt} • Có Email: ${emailCnt}`,
          okText: '📩 Gửi ngay',
          cancelText: 'Hủy',
          tone: 'primary'
        });
        if (!ok) return;
        let sentOk = 0;
        let sentFail = 0;
        for (const item of targetsWithContact) {
          if (!item.phone && !item.email) continue;
          const msg = `Kính mời Thầy/Cô ${item.r.fullName} tham gia dự giờ:\n- Thời gian: ${c.dayLabel}, ${c.sessLabel} Tiết ${c.periodLabel}\n- Lớp: ${c.slotClasses} (${c.slotSubj})\n- GV giảng dạy: ${res.targetName}\nTrân trọng!`;
          let oneOk = false;
          if (item.phone && window.SenderAssistant.sendDirectZalo) {
            try { await window.SenderAssistant.sendDirectZalo({ phone: item.phone, message: msg }); oneOk = true; } catch (_) {}
          }
          if (item.email && window.SenderAssistant.sendDirectEmail) {
            try { await window.SenderAssistant.sendDirectEmail({ to: item.email, subject: `Mời dự giờ ${c.dayLabel} (${c.sessLabel} T${c.periodLabel}) - Lớp ${c.slotClasses}`, body: msg }); oneOk = true; } catch (_) {}
          }
          if (oneOk) sentOk++; else sentFail++;
        }
        showToast(sentFail ? `Đã gửi ${sentOk} người, lỗi ${sentFail} người.` : `✓ Đã gửi thông báo dự giờ tới ${sentOk} cán bộ/GV!`);
      });
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    els.obsSuggestResultContainer.querySelectorAll('.obs-pick-slot').forEach((btn) => {
      btn.addEventListener('click', () => renderSuggestPrintPanel(Number(btn.dataset.idx) || 0, null));
    });
    if (opts && opts.editLog) {
      const lg = opts.editLog;
      const candIdx = res.candidates.findIndex((c) => (lg.colIdx != null && c.colIdx === lg.colIdx && c.sessIdx === lg.sessIdx && c.rowIdx === lg.rowIdx) || (c.dayLabel === lg.dayLabel && c.sessLabel === lg.sessLabel && String(c.periodLabel) === String(lg.periodLabel)));
      if (candIdx >= 0) {
        renderSuggestPrintPanel(candIdx, lg);
        return true;
      }
      return false;
    }
    els.obsSuggestResultContainer.querySelectorAll('.obs-jump-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (els.chkFreeRealtime) els.chkFreeRealtime.checked = false;
        if (els.selFreeDay) els.selFreeDay.value = btn.dataset.d;
        if (els.selFreeSession) {
          els.selFreeSession.value = btn.dataset.s;
          updateFreePeriodOptions(btn.dataset.p);
        }
        if (els.selFreePeriod) els.selFreePeriod.value = btn.dataset.p;
        renderFreeTeachers();
        if (els.freeResultContainer) els.freeResultContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  async function openQuickLoadTkbModal(onLoaded) {
    const old = document.getElementById('tkbQuickLoadBackdrop');
    if (old) old.remove();

    let sessions = [];
    if (window.SessionStore && typeof window.SessionStore.listSessions === 'function') {
      try {
        sessions = await Promise.race([
          window.SessionStore.listSessions(),
          new Promise((resolve) => setTimeout(() => resolve([]), 1500))
        ]);
        if (!Array.isArray(sessions)) sessions = [];
      } catch (_) {
        sessions = [];
      }
    }

    const backdrop = document.createElement('div');
    backdrop.id = 'tkbQuickLoadBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:16px;';

    const sessRowsHtml = sessions.length
      ? sessions.map((s) => {
          const isAct = s.id === state.activeSessionId && Boolean(state.fetData);
          const effTxt = s.effectiveDate ? ` • Từ ${escapeHtmlText(s.effectiveDate)}` : '';
          const metaTxt = `${s.teacherCount || 0} GV • ${s.classCount || 0} lớp${effTxt}`;
          const rowStyle = isAct
            ? 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1.5px solid #f59e0b;border-radius:8px;background:#fffbeb;'
            : 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;';
          const actBadge = isAct
            ? ' <span style="display:inline-block;padding:1px 7px;border-radius:999px;background:#ea580c;color:#fff;font-size:10.5px;font-weight:700;vertical-align:middle;">Đang dùng</span>'
            : '';
          const actionHtml = isAct
            ? `<button type="button" class="btn btn-sm btn-soft js-quick-open-sess" data-id="${escapeHtmlText(s.id)}" style="white-space:nowrap;border-color:#f59e0b;color:#b45309;font-weight:700;">↻ Nạp lại</button>`
            : `<button type="button" class="btn btn-sm btn-open-session js-quick-open-sess" data-id="${escapeHtmlText(s.id)}" style="white-space:nowrap;">▶ Mở phiên này</button>`;
          return `
            <div style="${rowStyle}">
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:700;color:#1e293b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtmlText(s.name || s.sourceFileName || 'Phiên TKB')}${actBadge}</div>
                <div style="font-size:11.5px;color:#64748b;">${escapeHtmlText(metaTxt)}</div>
              </div>
              ${actionHtml}
            </div>
          `;
        }).join('')
      : '<div style="padding:14px;text-align:center;color:#64748b;font-size:12.5px;border:1px dashed #cbd5e1;border-radius:8px;background:#f8fafc;">Chưa có phiên TKB nào được lưu. Hãy chọn file TKB từ máy ở nút bên dưới.</div>';

    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(580px,96vw);max-height:86vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.3);">
        <div style="padding:12px 16px;background:linear-gradient(90deg,#1e3a8a,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:14.5px;">📂 Mở / Nạp nhanh Thời khóa biểu tại chỗ</strong>
          <button type="button" id="btnCloseQuickLoadTkb" style="background:transparent;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div style="padding:14px 16px;display:flex;flex-direction:column;gap:12px;overflow-y:auto;">
          <div>
            <div style="font-size:12px;font-weight:700;color:#1e3a8a;margin-bottom:6px;">1️⃣ Mở nhanh từ các Phiên TKB đã lưu:</div>
            <div style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto;">${sessRowsHtml}</div>
          </div>
          <div style="border-top:1px dashed #cbd5e1;padding-top:10px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <span style="font-size:12px;font-weight:700;color:#334155;">2️⃣ Hoặc nạp file TKB mới (.fet / .xml / .xlsx):</span>
            <button type="button" class="btn btn-sm btn-primary" id="btnQuickPickTkbFile" style="background:#059669;border-color:#059669;font-weight:700;">📁 Chọn file TKB từ máy...</button>
          </div>
        </div>
        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
          <button type="button" class="btn btn-sm btn-soft" id="btnQuickGoTab1" style="font-size:12px;font-weight:700;color:#1d4ed8;background:#eff6ff;border:1.5px solid #60a5fa;padding:5px 12px;">↗ Chuyển sang Tab 1</button>
          <button type="button" class="btn btn-sm btn-soft" id="btnCancelQuickLoadTkb">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const closeModal = () => backdrop.remove();
    const notifyCurrentTab = () => {
      if (typeof onLoaded === 'function') onLoaded();
      const curTab = document.querySelector('.main-nav-tab.active')?.dataset.mainTab;
      if (curTab === 'substitute' && window.TKBBridge && state.fetData) {
        window.TKBBridge.syncFetToSubstitute({ silent: true, activate: true, goToBoard: false });
      } else if ((curTab === 'zalo' || curTab === 'email') && window.SenderAssistant && typeof window.SenderAssistant.refresh === 'function') {
        window.SenderAssistant.refresh();
      }
    };

    const btnClose = document.getElementById('btnCloseQuickLoadTkb');
    const btnCancel = document.getElementById('btnCancelQuickLoadTkb');
    if (btnClose) btnClose.addEventListener('click', closeModal);
    if (btnCancel) btnCancel.addEventListener('click', closeModal);
    // Không tự đóng popup khi click vào vùng tối nền

    const btnGoTab1 = document.getElementById('btnQuickGoTab1');
    if (btnGoTab1) {
      btnGoTab1.addEventListener('click', () => {
        closeModal();
        const dataBtn = document.querySelector('.main-nav-tab[data-main-tab="data"]');
        if (dataBtn) dataBtn.click();
      });
    }

    backdrop.querySelectorAll('.js-quick-open-sess').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = 'Đang mở...';
        await activateSavedSession(btn.dataset.id, false, { preserveMainTab: true });
        closeModal();
        notifyCurrentTab();
      });
    });

    const btnPick = document.getElementById('btnQuickPickTkbFile');
    if (btnPick && els.fileInput) {
      btnPick.addEventListener('click', () => {
        els.fileInput.addEventListener('change', () => {
          setTimeout(() => {
            if (state.fetData) {
              closeModal();
              notifyCurrentTab();
            }
          }, 350);
        }, { once: true });
        els.fileInput.click();
      });
    }
  }

  function renderEmptyTkbPrompt(container, message) {
    if (!container) return;
    container.innerHTML = `
      <div style="padding:26px 18px;text-align:center;color:#475569;font-size:13.5px;display:flex;flex-direction:column;align-items:center;gap:10px;">
        <span>${escapeHtmlText(message)}</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
          <button type="button" class="btn btn-sm btn-primary js-inline-quick-load-tkb" style="font-weight:700;">📂 Mở / Nạp nhanh TKB</button>
        </div>
      </div>
    `;
    const btn = container.querySelector('.js-inline-quick-load-tkb');
    if (btn) btn.addEventListener('click', () => openQuickLoadTkbModal());
  }

  function applyFreeQuickFilter(rawTables) {
    const searchInp = document.getElementById('inpFreeTeacherSearch');
    const clearSearchBtn = document.getElementById('btnFreeTeacherSearchClear');
    const leadersOnlyChk = document.getElementById('chkFreeLeadersOnly');
    const rawQuery = searchInp ? String(searchInp.value || '').trim() : '';
    if (clearSearchBtn) clearSearchBtn.style.display = rawQuery ? 'inline-flex' : 'none';
    const normStr = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
    const normQ = normStr(rawQuery);
    const leadersOnly = !!(leadersOnlyChk && leadersOnlyChk.checked);
    const matchQuickFilter = (r) => {
      if (leadersOnly && !r.isBGH && !r.isTTCM && !r.isTPCM) return false;
      if (normQ) {
        const hay = normStr(`${r.teacher || ''} ${r.fullName || ''} ${r.dept || ''} ${r.role || ''} ${r.subjs || ''}`);
        if (!hay.includes(normQ)) return false;
      }
      return true;
    };
    const extraNotes = [];
    if (leadersOnly) extraNotes.push('Chỉ BGH/TTCM/TPCM');
    if (rawQuery) extraNotes.push(`Tìm: "${rawQuery}"`);
    return {
      freeThisPeriod: (rawTables.freeThisPeriod || []).filter(matchQuickFilter),
      freeByPeriods: (rawTables.freeByPeriods || []).filter(matchQuickFilter),
      freeWholeSession: (rawTables.freeWholeSession || []).filter(matchQuickFilter),
      extraFilterNote: extraNotes.join(' • ')
    };
  }

  function preserveAppScroll(fn) {
    const winX = window.scrollX || 0;
    const winY = window.scrollY || 0;
    const panes = Array.from(document.querySelectorAll('.free-main-pane, #auditResultContainer, #dutyResultContainer, #weeklyDutyContainer')).map((el) => ({
      el,
      top: el.scrollTop,
      left: el.scrollLeft
    }));
    const res = fn();
    const restore = () => {
      panes.forEach((p) => {
        if (p.el && document.contains(p.el)) {
          p.el.scrollTop = p.top;
          p.el.scrollLeft = p.left;
        }
      });
      if ((window.scrollY || 0) !== winY || (window.scrollX || 0) !== winX) {
        window.scrollTo(winX, winY);
      }
    };
    restore();
    requestAnimationFrame(restore);
    return res;
  }

  function renderFreeTeachers() {
    return preserveAppScroll(renderFreeTeachersCore);
  }

  function renderFreeTeachersCore() {
    if (!els.freeResultContainer) return;
    if (!state.fetData || !state.gridSpec || !state.teachersList.length) {
      renderEmptyTkbPrompt(els.freeResultContainer, 'Chưa có dữ liệu Thời khóa biểu (.fet hoặc Excel) để tra cứu Giáo viên không có tiết.');
      return;
    }

    const dayIdx = Math.max(0, Number(els.selFreeDay.value) || 0);
    const sessIdx = Math.max(0, Number(els.selFreeSession.value) || 0);
    const rawPerVal = els.selFreePeriod.value;
    const isWholeSessMode = rawPerVal === 'all';
    const periodIdx = isWholeSessMode ? 0 : Math.max(0, Number(rawPerVal) || 0);
    const filterObj = getSelectedFreeFilter();

    const col = state.gridSpec.columns[dayIdx] || { label: '' };
    const sess = state.gridSpec.sessions[sessIdx] || { key: 'morning', rows: [] };
    const sessLabel = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
    const pLabel = isWholeSessMode ? 'Cả buổi' : ((sess.rows[periodIdx] && sess.rows[periodIdx].label) || String(periodIdx + 1));

    const rawTables = buildFreeTeacherTables(dayIdx, sessIdx, periodIdx, filterObj);
    const { freeThisPeriod, freeByPeriods, freeWholeSession } = applyFreeQuickFilter(rawTables);

    const bghList = freeThisPeriod.filter((r) => r.isBGH);
    const ttcmList = freeThisPeriod.filter((r) => r.isTTCM);
    const tpcmList = freeThisPeriod.filter((r) => r.isTPCM);
    const presentCnt = freeThisPeriod.filter((r) => r.present).length;
    const allSessFreeCnt = freeThisPeriod.length - presentCnt;
    const leadersTotal = bghList.length + ttcmList.length + tpcmList.length;

    const shortRoleLabel = (role) => String(role || '')
      .replace('Tổ trưởng chuyên môn', 'TTCM')
      .replace('Tổ phó chuyên môn', 'TPCM')
      .replace('Phó hiệu trưởng', 'PHT')
      .replace('Hiệu trưởng', 'HT');
    const fmtLeaderNames = (arr) => arr.map((x) => {
      const rTxt = x.role ? shortRoleLabel(x.role) : '';
      const stTxt = x.present ? 'có tiết' : 'nghỉ cả buổi';
      return `${x.teacher || x.fullName} (${rTxt ? `${rTxt} • ` : ''}${stTxt})`;
    }).join(', ');
    const obsSummaryHtml = `
      <div class="free-leaders-drawer${state.freeLeadersDrawerOpen ? ' is-open' : ''}" id="freeLeadersDrawer">
        <span style="padding:3px 9px; border-radius:999px; font-weight:700; font-size:12px; ${bghList.length ? 'background:#ede9fe; color:#5b21b6; border:1px solid #c4b5fd;' : 'background:#f1f5f9; color:#64748b; border:1px solid #cbd5e1;'}">BGH (${bghList.length}): ${bghList.length ? escapeHtmlText(fmtLeaderNames(bghList)) : 'Không có'}</span>
        <span style="padding:3px 9px; border-radius:999px; font-weight:700; font-size:12px; ${ttcmList.length ? 'background:#dcfce7; color:#166534; border:1px solid #86efac;' : 'background:#f1f5f9; color:#64748b; border:1px solid #cbd5e1;'}">TTCM (${ttcmList.length}): ${ttcmList.length ? escapeHtmlText(fmtLeaderNames(ttcmList)) : 'Không có'}</span>
        <span style="padding:3px 9px; border-radius:999px; font-weight:700; font-size:12px; ${tpcmList.length ? 'background:#fef3c7; color:#92400e; border:1px solid #fcd34d;' : 'background:#f1f5f9; color:#64748b; border:1px solid #cbd5e1;'}">TPCM (${tpcmList.length}): ${tpcmList.length ? escapeHtmlText(fmtLeaderNames(tpcmList)) : 'Không có'}</span>
      </div>
    `;
    const freeSideKpiEl = document.getElementById('freeSidebarKpis');
    if (freeSideKpiEl) {
      freeSideKpiEl.innerHTML = `
        <div class="sidebar-kpi-title">📊 Tổng quan ${escapeHtmlText(pLabel)} (${sessLabel})</div>
        <button type="button" class="sidebar-kpi-item is-info" data-free-kpi-view="present" title="Tổng số GV trống ${escapeHtmlText(pLabel)}">
          <span class="sidebar-kpi-lbl">📋 Tổng trống tiết</span>
          <span class="sidebar-kpi-val">${freeThisPeriod.length} GV</span>
        </button>
        <button type="button" class="sidebar-kpi-item is-ok" data-free-kpi-view="present" title="Đang có mặt buổi ${sessLabel.toLowerCase()} ${escapeHtmlText(col.label)}">
          <span class="sidebar-kpi-lbl">✅ Có mặt buổi này</span>
          <span class="sidebar-kpi-val">${presentCnt} GV</span>
        </button>
        <button type="button" class="sidebar-kpi-item is-purple" data-free-kpi-view="off" title="Không có tiết buổi ${sessLabel.toLowerCase()} ${escapeHtmlText(col.label)}">
          <span class="sidebar-kpi-lbl">🌙 Nghỉ cả buổi</span>
          <span class="sidebar-kpi-val">${allSessFreeCnt} GV</span>
        </button>
        <button type="button" class="sidebar-kpi-item is-warn" id="btnToggleFreeLeadersDrawer" title="Bấm để mở/đóng DS BGH, TTCM, TPCM rảnh">
          <span class="sidebar-kpi-lbl">⭐ Lãnh đạo rảnh ▾</span>
          <span class="sidebar-kpi-val">${leadersTotal} (${bghList.length}/${ttcmList.length}/${tpcmList.length})</span>
        </button>
      `;
      freeSideKpiEl.querySelectorAll('[data-free-kpi-view]').forEach((kBtn) => {
        kBtn.addEventListener('click', () => {
          state.freeViewMode = kBtn.getAttribute('data-free-kpi-view') || 'present';
          renderFreeTeachers();
        });
      });
    }

    const roleBadgeHtml = (r) => {
      if (!r.role || r.role === 'Giáo viên') return r.dept ? `<span style="font-size:11.5px;color:#475569;">${escapeHtmlText(r.dept)}</span>` : '—';
      const shortRole = r.role.replace('Tổ trưởng chuyên môn', 'TTCM').replace('Tổ phó chuyên môn', 'TPCM').replace('Phó hiệu trưởng', 'PHT').replace('Hiệu trưởng', 'HT');
      const bg = r.isBGH ? '#ede9fe;color:#5b21b6' : (r.isTTCM ? '#dcfce7;color:#166534' : '#fef3c7;color:#92400e');
      return `<span style="display:inline-block;padding:1px 6px;border-radius:6px;font-size:11px;font-weight:700;background:${bg};margin-right:4px;">${escapeHtmlText(shortRole)}</span><span style="font-size:11.5px;color:#475569;">${escapeHtmlText(r.dept)}</span>`;
    };

    const tLink = (r) => {
      const fullTip = r.fullName && r.fullName !== r.teacher ? `${r.fullName} (${r.teacher}) — Bấm xem nhanh TKB` : `${r.teacher} — Bấm xem nhanh TKB`;
      return `<button type="button" class="free-teacher-link" data-t="${escapeHtmlText(r.teacher)}" title="${escapeHtmlText(fullTip)}">${escapeHtmlText(r.teacher)}</button>`;
    };

    const freePresentThisPeriod = isWholeSessMode ? freeWholeSession : freeThisPeriod.filter((r) => r.present);
    if (!state.obsSelectedTeachers) state.obsSelectedTeachers = new Set();
    const visibleSelectedCount = freePresentThisPeriod.filter((r) => state.obsSelectedTeachers.has(r.teacher)).length;
    const allObsChecked = freePresentThisPeriod.length > 0 && visibleSelectedCount === freePresentThisPeriod.length;

    const tbl1 = `
      <div style="margin-bottom: 20px;">
        <div class="sticky-sub-header" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <div style="font-weight:700; font-size:14px; color:#1d4ed8;">${isWholeSessMode ? `1. Danh sách GV không có tiết cả buổi ${sessLabel.toLowerCase()} ${escapeHtmlText(col.label)}` : `1. Danh sách GV có tiết buổi ${sessLabel.toLowerCase()} ${escapeHtmlText(col.label)} nhưng không có tiết ${escapeHtmlText(pLabel)}`}</div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span class="free-badge free-badge-blue">${freePresentThisPeriod.length} GV</span>
            <span id="obsSelectedCountBadge" class="free-badge" style="background:#fff;border:1px solid #93c5fd;color:#1d4ed8;">Đã chọn: ${visibleSelectedCount} GV</span>
            <button type="button" class="btn btn-sm btn-soft" id="btnClearObsSelected" style="display:${visibleSelectedCount > 0 ? 'inline-flex' : 'none'};padding:4px 9px;font-size:12px;color:#b91c1c;border-color:#fecaca;background:#fef2f2;" title="Bỏ chọn nhanh tất cả GV đang chọn">✖ Bỏ chọn</button>
            <button type="button" class="btn btn-sm btn-primary" id="btnExportObsSelectedExcel" style="background:#059669;border-color:#059669;padding:4px 10px;font-size:12px;">📊 Xuất Excel DS đang chọn</button>
            <button type="button" class="btn btn-sm btn-soft" id="btnExportObsSelectedWord" style="padding:4px 10px;font-size:12px;">📄 Xuất Word (In) DS đang chọn</button>
          </div>
        </div>
        ${freePresentThisPeriod.length ? `
          <div style="overflow-x:auto;">
            <table class="free-tbl">
              <thead><tr><th style="width:36px;text-align:center;"><input type="checkbox" id="chkObsSelectAll" ${allObsChecked ? 'checked' : ''} title="Chọn / bỏ chọn tất cả" style="accent-color:#2563eb;cursor:pointer;" /></th><th style="width:44px;">STT</th><th>Giáo viên</th><th style="width:210px;">Tổ CM &amp; Chức vụ</th><th style="width:140px;">Chuyên môn</th><th style="width:160px;">Trạng thái buổi ${sessLabel.toLowerCase()}</th><th style="width:145px;">Số tiết &amp; Tiết dạy</th></tr></thead>
              <tbody>
                ${freePresentThisPeriod.map((r, i) => `
                  <tr>
                    <td style="text-align:center;"><input type="checkbox" class="obs-tea-chk" data-tea="${escapeHtmlText(r.teacher)}" ${state.obsSelectedTeachers.has(r.teacher) ? 'checked' : ''} style="accent-color:#2563eb;cursor:pointer;" /></td>
                    <td style="text-align:center;">${i + 1}</td>
                    <td>${tLink(r)}</td>
                    <td>${roleBadgeHtml(r)}</td>
                    <td>${escapeHtmlText(r.subjs)}</td>
                    <td style="text-align:center;"><span class="free-badge free-badge-green">${escapeHtmlText(r.sessStatusText)}</span></td>
                    <td style="text-align:center; font-weight:700;" title="${escapeHtmlText(r.busyDetail || '')}">${r.sessCnt} tiết${r.busyShort ? ` <span style="font-size:11.5px;color:#047857;font-weight:600;">(${escapeHtmlText(r.busyShort)})</span>` : ''}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div style="font-size:13px; color:#64748b;">Không có giáo viên nào có tiết buổi này mà trống tiết đang chọn.</div>'}
      </div>
    `;

    const tbl2 = `
      <div style="margin-bottom: 0;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
          <div style="font-weight:700; font-size:14px; color:#047857;">2. Chi tiết các tiết trống của GV có lịch buổi ${sessLabel.toLowerCase()} (${escapeHtmlText(col.label)})</div>
          <span class="free-badge free-badge-green">${freeByPeriods.length} GV</span>
        </div>
        <div>
          ${freeByPeriods.length ? `
            <div style="overflow-x:auto;">
              <table class="free-tbl">
                <thead><tr><th style="width:42px;">STT</th><th>Giáo viên</th><th style="width:130px;">Chuyên môn</th><th>Các tiết trống trong buổi</th><th>Các tiết đang dạy</th></tr></thead>
                <tbody>
                  ${freeByPeriods.map((r, i) => `
                    <tr>
                      <td style="text-align:center;">${i + 1}</td>
                      <td>${tLink(r)}</td>
                      <td>${escapeHtmlText(r.subjs)}</td>
                      <td>${r.freePs.map((fp) => `<span class="free-badge free-badge-green" style="margin:1px 3px 1px 0;">${escapeHtmlText(fp)}</span>`).join('')}</td>
                      <td style="font-size:12px; color:#475569;">${escapeHtmlText(r.busyPs.join(', '))}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<div style="font-size:13px; color:#64748b;">Không có giáo viên nào thuộc nhóm này.</div>'}
        </div>
      </div>
    `;

    const tbl3 = `
      <div style="margin-bottom: 0;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
          <div style="font-weight:700; font-size:14px; color:#6d28d9;">3. GV nghỉ dạy cả buổi ${sessLabel.toLowerCase()} (${escapeHtmlText(col.label)})</div>
          <span class="free-badge free-badge-purple">${freeWholeSession.length} GV</span>
        </div>
        ${freeWholeSession.length ? `
          <div style="overflow-x:auto;">
            <table class="free-tbl">
              <thead><tr><th style="width:42px;">STT</th><th>Giáo viên</th><th style="width:140px;">Chuyên môn</th></tr></thead>
              <tbody>
                ${freeWholeSession.map((r, i) => `
                  <tr>
                    <td style="text-align:center;">${i + 1}</td>
                    <td>${tLink(r)}</td>
                    <td>${escapeHtmlText(r.subjs)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div style="font-size:13px; color:#64748b;">Không có giáo viên nào không có tiết dạy cả buổi này.</div>'}
      </div>
    `;

    const activeFreeView = ['present', 'session', 'off'].includes(state.freeViewTab) ? state.freeViewTab : 'present';
    const viewPillsHtml = `
      <div class="free-view-pills" role="tablist" aria-label="Chế độ xem danh sách GV trống tiết">
        <button type="button" class="free-view-pill${activeFreeView === 'present' ? ' active' : ''}" data-free-view="present">✅ 1. Có mặt buổi này &amp; trống tiết ${escapeHtmlText(pLabel)} <span class="pill-num">${freePresentThisPeriod.length}</span></button>
        <button type="button" class="free-view-pill${activeFreeView === 'session' ? ' active' : ''}" data-free-view="session">📅 2. Chi tiết tiết trống cả buổi <span class="pill-num">${freeByPeriods.length}</span></button>
        <button type="button" class="free-view-pill${activeFreeView === 'off' ? ' active' : ''}" data-free-view="off">🌙 3. Nghỉ dạy cả buổi <span class="pill-num">${freeWholeSession.length}</span></button>
      </div>
    `;

    els.freeResultContainer.innerHTML = obsSummaryHtml + viewPillsHtml + `
      <div class="free-view-pane${activeFreeView === 'present' ? ' is-active' : ''}" data-free-view-pane="present">${tbl1}</div>
      <div class="free-view-pane${activeFreeView === 'session' ? ' is-active' : ''}" data-free-view-pane="session">${tbl2}</div>
      <div class="free-view-pane${activeFreeView === 'off' ? ' is-active' : ''}" data-free-view-pane="off">${tbl3}</div>
    `;

    const btnLeadersDrawer = document.getElementById('btnToggleFreeLeadersDrawer');
    const leadersDrawer = document.getElementById('freeLeadersDrawer');
    if (btnLeadersDrawer && leadersDrawer) {
      btnLeadersDrawer.addEventListener('click', () => {
        state.freeLeadersDrawerOpen = !leadersDrawer.classList.contains('is-open');
        leadersDrawer.classList.toggle('is-open', state.freeLeadersDrawerOpen);
      });
    }
    els.freeResultContainer.querySelectorAll('.free-view-pill[data-free-view]').forEach((pillBtn) => {
      pillBtn.addEventListener('click', () => {
        const v = pillBtn.getAttribute('data-free-view') || 'present';
        state.freeViewTab = v;
        els.freeResultContainer.querySelectorAll('.free-view-pill[data-free-view]').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-free-view') === v);
        });
        els.freeResultContainer.querySelectorAll('.free-view-pane[data-free-view-pane]').forEach((p) => {
          p.classList.toggle('is-active', p.getAttribute('data-free-view-pane') === v);
        });
      });
    });
    const freeBarEl = document.getElementById('freeStickyFilterBar');
    if (freeBarEl && freeBarEl.parentElement && freeBarEl.offsetHeight > 0) {
      freeBarEl.parentElement.style.setProperty('--free-bar-h', `${freeBarEl.offsetHeight}px`);
    }
    const auditSec = document.getElementById('auditDutySection');
    const auditBar = document.getElementById('auditStickyNavBar');
    if (auditSec && auditBar && !auditSec.dataset.stickyBound) {
      auditSec.dataset.stickyBound = '1';
      const syncAuditBar = () => {
        if (auditBar.offsetHeight > 0) auditSec.style.setProperty('--audit-bar-h', `${auditBar.offsetHeight}px`);
        const barBottom = auditBar.getBoundingClientRect().bottom;
        const cardIds = ['auditCard1', 'auditCard2', 'auditCard3', 'auditCard4'];
        let activeId = cardIds[0];
        cardIds.forEach((id) => {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top <= barBottom + 28) activeId = id;
        });
        auditBar.querySelectorAll('.audit-jump-btn').forEach((btn) => {
          const isAct = btn.dataset.step === activeId;
          btn.style.background = isAct ? '#1e3a8a' : '';
          btn.style.color = isAct ? '#ffffff' : '#334155';
        });
      };
      let aRaf = 0;
      auditSec.addEventListener('scroll', () => {
        if (aRaf) return;
        aRaf = requestAnimationFrame(() => { aRaf = 0; syncAuditBar(); });
      }, { passive: true });
      if (typeof MutationObserver !== 'undefined') {
        new MutationObserver(() => {
          if (auditSec.style.display !== 'none') requestAnimationFrame(syncAuditBar);
        }).observe(auditSec, { attributes: true, attributeFilter: ['style'] });
      }
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(syncAuditBar).observe(auditBar);
      }
    }

    const updateObsBadge = () => {
      const chks = Array.from(els.freeResultContainer.querySelectorAll('.obs-tea-chk'));
      const cnt = chks.filter((c) => c.checked).length;
      const b = document.getElementById('obsSelectedCountBadge');
      if (b) b.textContent = `Đã chọn: ${cnt} GV`;
      const allEl = document.getElementById('chkObsSelectAll');
      if (allEl) allEl.checked = chks.length > 0 && cnt === chks.length;
      const clearBtn = document.getElementById('btnClearObsSelected');
      if (clearBtn) clearBtn.style.display = cnt > 0 ? 'inline-flex' : 'none';
    };
    const btnClearObs = document.getElementById('btnClearObsSelected');
    if (btnClearObs) {
      btnClearObs.addEventListener('click', () => {
        state.obsSelectedTeachers.clear();
        els.freeResultContainer.querySelectorAll('.obs-tea-chk').forEach((cb) => { cb.checked = false; });
        updateObsBadge();
      });
    }
    const chkAllObs = document.getElementById('chkObsSelectAll');
    if (chkAllObs) {
      chkAllObs.addEventListener('change', () => {
        els.freeResultContainer.querySelectorAll('.obs-tea-chk').forEach((cb) => {
          cb.checked = chkAllObs.checked;
          if (chkAllObs.checked) state.obsSelectedTeachers.add(cb.dataset.tea);
          else state.obsSelectedTeachers.delete(cb.dataset.tea);
        });
        updateObsBadge();
      });
    }
    els.freeResultContainer.querySelectorAll('.obs-tea-chk').forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.checked) state.obsSelectedTeachers.add(cb.dataset.tea);
        else state.obsSelectedTeachers.delete(cb.dataset.tea);
        updateObsBadge();
      });
    });

    const exportObsSelected = async (kind) => {
      const picked = freeThisPeriod.filter((r) => state.obsSelectedTeachers.has(r.teacher));
      if (!picked.length) {
        showToast('Hãy tích chọn ít nhất 1 giáo viên trong danh sách dự giờ để xuất!');
        return;
      }
      const bghNames = picked.filter((r) => r.isBGH).map((r) => r.fullName).join(', ') || 'Không có';
      const ttcmNames = picked.filter((r) => r.isTTCM).map((r) => r.fullName).join(', ') || 'Không có';
      const tpcmNames = picked.filter((r) => r.isTPCM).map((r) => r.fullName).join(', ') || 'Không có';
      const subTitle = `${col.label} • Buổi ${sessLabel} • Tiết ${pLabel}${filterObj.label ? ' • Môn: ' + filterObj.label : ''} • Đã chọn: ${picked.length} GV (BGH: ${bghNames} • TTCM: ${ttcmNames} • TPCM: ${tpcmNames})`;
      if (kind === 'excel') {
        if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
        const rows = [
          [`DANH SÁCH CÁN BỘ, GIÁO VIÊN ĐI DỰ GIỜ (ĐÃ CHỌN) — ${col.label.toUpperCase()} — TIẾT ${pLabel} (${sessLabel.toUpperCase()})`],
          [subTitle],
          ['STT', 'Giáo viên', 'Họ và tên', 'Tổ chuyên môn', 'Chức vụ', 'Chuyên môn', 'Trạng thái buổi', 'Tiết dạy trong buổi', 'Ký tên / Ghi chú']
        ];
        picked.forEach((r, i) => rows.push([i + 1, r.teacher, r.fullName, r.dept || '', r.role || '', r.subjs, r.sessStatusText || (r.present ? 'Có tiết buổi này' : 'Không có tiết dạy cả buổi'), r.busyDetail ? `${r.sessCnt} tiết: ${r.busyDetail}` : '0 tiết', '']));
        const wb = window.ExcelTkbImporter.createWorkbook([
          { name: `Du_Gio_T${pLabel}`, rows, opts: { styled: true, headerRowIdx: 2, colWidths: [6, 15, 24, 24, 18, 16, 22, 32, 18] } }
        ]);
        await window.ZipExporter.triggerBlobDownload(wb, `DanhSach-DuGio-T${pLabel}${getEffectiveDateSuffix()}.xlsx`);
      } else {
        const html = `<table class="tbl"><thead><tr><th style="width:40px;">STT</th><th>Họ và tên</th><th>Tổ chuyên môn</th><th>Chức vụ</th><th>Chuyên môn</th><th>Trạng thái</th><th>Các tiết dạy trong buổi</th><th style="width:110px;">Ký tên / Ghi chú</th></tr></thead><tbody>${picked.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td><td><strong>${escapeHtmlText(r.fullName)}</strong></td><td>${escapeHtmlText(r.dept || '')}</td><td>${escapeHtmlText(r.role || '')}</td><td>${escapeHtmlText(r.subjs)}</td><td style="text-align:center;">${escapeHtmlText(r.sessStatusText || (r.present ? 'Có tiết buổi này' : 'Không có tiết dạy cả buổi'))}</td><td>${r.busyDetail ? `${r.sessCnt} tiết: ${escapeHtmlText(r.busyDetail)}` : '0 tiết'}</td><td></td></tr>`).join('')}</tbody></table>`;
        await downloadWordHtmlDoc('DANH SÁCH CÁN BỘ, GIÁO VIÊN ĐI DỰ GIỜ', subTitle, html, `DanhSach-DuGio-T${pLabel}`, 'portrait');
      }
    };
    const btnObsXl = document.getElementById('btnExportObsSelectedExcel');
    const btnObsWd = document.getElementById('btnExportObsSelectedWord');
    if (btnObsXl) btnObsXl.addEventListener('click', () => exportObsSelected('excel'));
    if (btnObsWd) btnObsWd.addEventListener('click', () => exportObsSelected('word'));
    let _quickViewTeacherName = '';
    const closeTeacherQuickViewModal = () => {
      const m = document.getElementById('teacherQuickViewModal');
      if (m) m.classList.remove('visible');
    };
    const openTeacherQuickViewModal = (tName) => {
      const m = document.getElementById('teacherQuickViewModal');
      const titleEl = document.getElementById('teacherQuickViewTitle');
      const subEl = document.getElementById('teacherQuickViewSub');
      const bodyEl = document.getElementById('teacherQuickViewBody');
      if (!m || !bodyEl || !state.fetData || !state.gridSpec) return;
      const teacher = (state.teachersList || []).find((t) => t.name === tName || t.displayName === tName);
      if (!teacher || !teacher.timetable) return;
      _quickViewTeacherName = teacher.name;
      const dispName = teacher.displayName || teacher.name;
      const subjs = Array.from(getTeacherSubjectsSet(teacher)).join(', ');
      if (titleEl) titleEl.textContent = `📅 Thời khóa biểu: ${dispName}`;
      if (subEl) subEl.textContent = subjs ? `Môn giảng dạy: ${subjs}` : 'Lịch giảng dạy tuần hiện tại';
      try {
        const tmpCanvas = document.createElement('canvas');
        const opts = Object.assign({}, state.settings, { dpiScale: 1.5 });
        window.CanvasRenderer.renderTimetableToCanvas(tmpCanvas, state.gridSpec, teacher.timetable, opts);
        const url = tmpCanvas.toDataURL('image/png');
        bodyEl.innerHTML = `<img src="${url}" alt="TKB ${escapeHtmlText(dispName)}" style="max-width:100%;max-height:calc(92vh - 135px);width:auto;height:auto;object-fit:contain;display:block;margin:0 auto;border-radius:10px;border:1px solid #cbd5e1;box-shadow:0 4px 16px rgba(15,23,42,0.08);" />`;
      } catch (_) {
        bodyEl.innerHTML = '<div style="padding:20px;color:#64748b;">Không thể hiển thị ảnh TKB.</div>';
      }
      if (!m.dataset.bound) {
        m.dataset.bound = '1';
        document.getElementById('btnCloseTeacherQuickViewX')?.addEventListener('click', closeTeacherQuickViewModal);
        document.getElementById('btnCloseTeacherQuickView')?.addEventListener('click', closeTeacherQuickViewModal);
        // Không tự đóng popup khi click vào vùng tối nền
        document.getElementById('btnJumpToExportTeacher')?.addEventListener('click', () => {
          closeTeacherQuickViewModal();
          if (!_quickViewTeacherName) return;
          state.activeTab = 'teacher';
          state.selectedType = 'teacher';
          state.selectedName = _quickViewTeacherName;
          if (window.SubLogPortal && typeof window.SubLogPortal.closeIfInline === 'function') {
          window.SubLogPortal.closeIfInline();
        }
        if (els.freeTeachersSection) els.freeTeachersSection.style.display = 'none';
          els.heroLanding.style.display = 'none';
          els.workspace.classList.add('active');
          setActiveMainNavTab('export');
          renderEntitySidebar();
          renderCurrentPreview();
          requestAnimationFrame(() => applyCanvasZoom());
        });
      }
      m.classList.add('visible');
    };

    els.freeResultContainer.querySelectorAll('.free-teacher-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tName = btn.dataset.t;
        if (!tName) return;
        openTeacherQuickViewModal(tName);
      });
    });
  }

  function buildWeeklyFreeMatrixData(subjFilter) {
    const adjustedInfo = getSubstituteAdjustedTeacherCells();
    const sessionCols = [];
    state.gridSpec.columns.forEach((col, cIdx) => {
      const m = col.label.match(/thứ\s*(hai|ba|tư|năm|sáu|bảy|2|3|4|5|6|7)/i);
      const shortMap = { '2': 'T2', hai: 'T2', '3': 'T3', ba: 'T3', '4': 'T4', tư: 'T4', '5': 'T5', năm: 'T5', '6': 'T6', sáu: 'T6', '7': 'T7', bảy: 'T7' };
      const dShort = m ? (shortMap[m[1].toLowerCase()] || col.label) : col.label;
      state.gridSpec.sessions.forEach((sess, sIdx) => {
        const sLbl = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
        const hasAny = state.teachersList.some((t) => {
          const srcCells = (adjustedInfo && adjustedInfo.teacherCellsMap.has(t.name))
            ? adjustedInfo.teacherCellsMap.get(t.name)
            : (t.timetable && t.timetable.cells ? t.timetable.cells : []);
          const sc = srcCells[sIdx];
          return sc && sc.some((row) => row && row[cIdx] && row[cIdx].length > 0);
        });
        if (hasAny) {
          sessionCols.push({ cIdx, sIdx, label: `${sLbl} ${dShort}` });
        }
      });
    });

    const list = state.teachersList
      .map((t) => ({ item: t, subjs: getTeacherSubjectsSet(t) }))
      .filter(({ subjs }) => !subjFilter || subjs.has(subjFilter));

    const rows = list.map(({ item, subjs }) => {
      let freeCnt = 0;
      const cells = sessionCols.map((sc) => {
        if (adjustedInfo && adjustedInfo.absentTeacherSlots && adjustedInfo.absentTeacherSlots.has(`${item.name}||${sc.cIdx}||${sc.sIdx}`)) {
          return { state: 'busy', count: 0, text: 'Nghỉ dạy' };
        }
        const srcCells = (adjustedInfo && adjustedInfo.teacherCellsMap.has(item.name))
          ? adjustedInfo.teacherCellsMap.get(item.name)
          : (item.timetable && item.timetable.cells ? item.timetable.cells : []);
        const sCells = srcCells[sc.sIdx] ? srcCells[sc.sIdx] : [];
        let cnt = 0;
        let subOutCnt = 0;
        for (let r = 0; r < sCells.length; r++) {
          if (sCells[r] && sCells[r][sc.cIdx] && sCells[r][sc.cIdx].length > 0) cnt++;
          else if (adjustedInfo && adjustedInfo.absentTeacherPeriods && adjustedInfo.absentTeacherPeriods.has(`${item.name}||${sc.cIdx}||${sc.sIdx}||${r}`)) subOutCnt++;
        }
        if (cnt > 0) return { state: 'busy', count: cnt, text: `Có tiết (${cnt})` };
        if (subOutCnt > 0) return { state: 'busy', count: subOutCnt, text: `Nghỉ/DT (${subOutCnt})` };
        freeCnt++;
        return { state: 'free', count: 0, text: 'Không có tiết' };
      });
      return {
        teacher: item.name,
        fullName: item.displayName || item.name,
        subjs: Array.from(subjs).join(', '),
        cells,
        freeCnt
      };
    });

    return { sessionCols, rows };
  }

  function buildWeeklyFreeMatrixSheet(subjFilter) {
    const { sessionCols, rows } = buildWeeklyFreeMatrixData(subjFilter);
    const schTitle = state.settings.schoolName ? `${state.settings.schoolName.toUpperCase()} — ` : '';
    const dateStr = state.settings.effectiveDate ? `Áp dụng từ ${state.settings.effectiveDate} • ` : '';
    const sheetRows = [
      [`${schTitle}BẢNG TỔNG HỢP LỊCH CÓ TIẾT / KHÔNG CÓ TIẾT CỦA TOÀN BỘ GIÁO VIÊN THEO BUỔI`],
      [`${dateStr}Môn lọc: ${subjFilter || 'Tất cả'} • Tổng: ${rows.length} GV • Chữ XANH: Không có tiết cả buổi`],
      ['STT', 'Giáo viên', 'Họ và tên', 'Chuyên môn', ...sessionCols.map((c) => c.label), 'Tổng buổi trống']
    ];
    rows.forEach((r, idx) => {
      const row = [idx + 1, r.teacher, r.fullName, r.subjs];
      r.cells.forEach((c) => {
        row.push({ v: c.text, s: c.state === 'free' ? 7 : 3 });
      });
      row.push({ v: r.freeCnt, s: 4 });
      sheetRows.push(row);
    });
    const totalRow = [{ v: '', s: 2 }, { v: 'TỔNG GV RẢNH', s: 2 }, { v: `${rows.length} GV`, s: 2 }, { v: '', s: 2 }];
    sessionCols.forEach((_, cIdx) => {
      const cnt = rows.filter((r) => r.cells[cIdx].state === 'free').length;
      totalRow.push({ v: `${cnt} GV`, s: 2 });
    });
    totalRow.push({ v: '', s: 2 });
    sheetRows.push(totalRow);

    return {
      name: 'Bang_GV_Ranh_Theo_Buoi',
      rows: sheetRows,
      opts: {
        styled: true,
        headerRowIdx: 2,
        freezeRows: 3,
        freezeCols: 4,
        colWidths: [7, 15, 24, 15, ...sessionCols.map(() => 14), 14],
        orientation: 'landscape'
      }
    };
  }

  function downloadWordHtmlDoc(title, subtitle, bodyHtml, fileBase, orientation) {
    const sch = escapeHtmlText((state.settings.schoolName || '').toUpperCase());
    const gov = escapeHtmlText((state.settings.governingBody || '').toUpperCase());
    const isLand = orientation === 'landscape';
    const pageSize = isLand ? '297mm 210mm' : '210mm 297mm';
    const orient = isLand ? 'landscape' : 'portrait';
    const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>
      @page { size: ${pageSize}; margin: 14mm 14mm 14mm 18mm; }
      @page WordSection1 { size: ${pageSize}; mso-page-orientation: ${orient}; margin: 14mm 14mm 14mm 18mm; mso-paper-source: 0; }
      div.WordSection1 { page: WordSection1; }
      body { font-family: "Times New Roman", serif; font-size: 11.5pt; line-height: 1.35; color: #0f172a; }
      h2 { text-align: center; margin: 4px 0; font-size: 14.5pt; color: #1e3a8a; }
      .sub { text-align: center; font-style: italic; margin-bottom: 10px; font-size: 11pt; color: #334155; }
      .tbl { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 10.5pt; }
      .tbl thead { display: table-header-group; }
      .tbl tr { page-break-inside: avoid; break-inside: avoid; }
      .tbl th, .tbl td { border: 1px solid #1e293b; padding: 5px 6px; vertical-align: middle; }
      .tbl th { background: #e0e7ff; color: #1e3a8a; text-align: center; font-weight: bold; }
      .tbl tbody tr:nth-child(even) { background: #f8fafc; }
    </style></head><body><div class="WordSection1">
      ${sch ? `<div style="font-size:11pt;font-weight:bold;">${gov ? gov + '<br/>' : ''}${sch}</div>` : ''}
      <h2>${escapeHtmlText(title)}</h2>
      <div class="sub">${escapeHtmlText(subtitle)}</div>
      ${bodyHtml}
    </div></body></html>`;
    const blob = window.DocxHelper && typeof window.DocxHelper.htmlToDocxBlob === 'function'
      ? window.DocxHelper.htmlToDocxBlob(html)
      : new Blob(['\ufeff' + html], { type: 'application/msword;charset=utf-8' });
    return window.ZipExporter.triggerBlobDownload(blob, `${fileBase}${getEffectiveDateSuffix().replace(/_/g, '-')}.docx`);
  }

  async function exportFreeMatrixExcel() {
    if (!state.teachersList.length || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) {
      showToast('Chưa có dữ liệu TKB!');
      return;
    }
    const subj = els.selFreeSubject ? els.selFreeSubject.value : '';
    const matrixSheet = buildWeeklyFreeMatrixSheet(subj);
    const blob = window.ExcelTkbImporter.createWorkbook([matrixSheet]);
    await window.ZipExporter.triggerBlobDownload(blob, `Bang-GV-Ranh-Theo-Buoi${getEffectiveDateSuffix()}.xlsx`);
  }

  async function exportFreeMatrixWord() {
    if (!state.teachersList.length) { showToast('Chưa có dữ liệu TKB!'); return; }
    const subj = els.selFreeSubject ? els.selFreeSubject.value : '';
    const { sessionCols, rows } = buildWeeklyFreeMatrixData(subj);
    const thCols = sessionCols.map((c) => `<th>${escapeHtmlText(c.label)}</th>`).join('');
    const trs = rows.map((r, i) => `<tr>
      <td style="text-align:center;">${i + 1}</td>
      <td><strong>${escapeHtmlText(r.teacher)}</strong>${r.fullName !== r.teacher ? `<br/><span style="font-size:10pt;color:#475569;">${escapeHtmlText(r.fullName)}</span>` : ''}</td>
      <td style="text-align:center;">${escapeHtmlText(r.subjs)}</td>
      ${r.cells.map((c) => c.state === 'free'
        ? '<td style="text-align:center;font-weight:bold;color:#1d4ed8;">Rảnh</td>'
        : `<td style="text-align:center;">${escapeHtmlText(c.text)}</td>`
      ).join('')}
      <td style="text-align:center;font-weight:bold;">${r.freeCnt}</td>
    </tr>`).join('');
    const sumTds = sessionCols.map((_, cIdx) => `<td style="text-align:center;font-weight:bold;">${rows.filter((r) => r.cells[cIdx].state === 'free').length} GV</td>`).join('');
    const body = `<table class="tbl"><thead><tr><th style="width:36px;">STT</th><th>Giáo viên</th><th>Môn</th>${thCols}<th>Tổng buổi trống</th></tr></thead><tbody>${trs}<tr style="background:#eff6ff;"><td colspan="3" style="text-align:center;font-weight:bold;">TỔNG SỐ GV KHÔNG CÓ TIẾT TỪNG BUỔI</td>${sumTds}<td></td></tr></tbody></table>`;
    await downloadWordHtmlDoc('BẢNG TỔNG HỢP LỊCH CÓ TIẾT / KHÔNG CÓ TIẾT CỦA GIÁO VIÊN THEO BUỔI', `Môn lọc: ${subj || 'Tất cả các môn'} • Tổng: ${rows.length} giáo viên`, body, 'Bang-GV-Khong-Co-Tiet-Theo-Buoi', 'landscape');
  }

  async function exportFreeWord() {
    if (!state.teachersList.length) { showToast('Chưa có dữ liệu TKB!'); return; }
    const dayIdx = Math.max(0, Number(els.selFreeDay.value) || 0);
    const sessIdx = Math.max(0, Number(els.selFreeSession.value) || 0);
    const rawPerValW = els.selFreePeriod.value;
    const isWholeSessW = rawPerValW === 'all';
    const periodIdx = isWholeSessW ? 0 : Math.max(0, Number(rawPerValW) || 0);
    const filterObj = getSelectedFreeFilter();
    const subj = filterObj.label || '';
    const col = state.gridSpec.columns[dayIdx] || { label: '' };
    const sess = state.gridSpec.sessions[sessIdx] || { key: 'morning', rows: [] };
    const sLbl = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
    const pLbl = isWholeSessW ? 'CaBuoi' : ((sess.rows[periodIdx] && sess.rows[periodIdx].label) || String(periodIdx + 1));
    const { freeThisPeriod, freeByPeriods, freeWholeSession, extraFilterNote } = applyFreeQuickFilter(
      buildFreeTeacherTables(dayIdx, sessIdx, periodIdx, filterObj)
    );

    const freePresentThisPeriod = isWholeSessW ? freeWholeSession : freeThisPeriod.filter((r) => r.present);
    const bghCnt = freePresentThisPeriod.filter((r) => r.isBGH).length;
    const ttcmCnt = freePresentThisPeriod.filter((r) => r.isTTCM).length;
    const tpcmCnt = freePresentThisPeriod.filter((r) => r.isTPCM).length;
    const t1 = `<h3>1. Danh sách GV có tiết buổi ${sLbl.toLowerCase()} ${escapeHtmlText(col.label)} nhưng không có tiết ${escapeHtmlText(pLbl)} (${freePresentThisPeriod.length} GV • BGH: ${bghCnt}, TTCM: ${ttcmCnt}, TPCM: ${tpcmCnt})</h3><table class="tbl"><thead><tr><th>STT</th><th>Giáo viên</th><th>Tổ CM</th><th>Chức vụ</th><th>Chuyên môn</th><th>Trạng thái buổi ${sLbl.toLowerCase()}</th><th>Số tiết &amp; Các tiết dạy</th></tr></thead><tbody>${freePresentThisPeriod.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td><td>${escapeHtmlText(r.fullName)}</td><td>${escapeHtmlText(r.dept || '')}</td><td>${escapeHtmlText(r.role || '')}</td><td>${escapeHtmlText(r.subjs)}</td><td style="text-align:center;">${escapeHtmlText(r.sessStatusText)}</td><td>${r.busyDetail ? `${r.sessCnt} tiết: ${escapeHtmlText(r.busyDetail)}` : '0 tiết'}</td></tr>`).join('')}</tbody></table>`;
    const t2 = `<h3>2. Chi tiết tất cả các tiết trống của GV có lịch dạy buổi ${sLbl.toLowerCase()} (${freeByPeriods.length} GV)</h3><table class="tbl"><thead><tr><th>STT</th><th>Giáo viên</th><th>Chuyên môn</th><th>Tiết trống</th><th>Tiết đang dạy</th></tr></thead><tbody>${freeByPeriods.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td><td>${escapeHtmlText(r.fullName)}</td><td>${escapeHtmlText(r.subjs)}</td><td>${escapeHtmlText(r.freePs.join(', '))}</td><td>${escapeHtmlText(r.busyPs.join(', '))}</td></tr>`).join('')}</tbody></table>`;
    const t3 = `<h3>3. Danh sách GV nghỉ dạy cả buổi ${sLbl.toLowerCase()} (${escapeHtmlText(col.label)}) — ${freeWholeSession.length} GV không có tiết</h3><table class="tbl"><thead><tr><th>STT</th><th>Giáo viên</th><th>Chuyên môn</th><th>Ghi chú</th></tr></thead><tbody>${freeWholeSession.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td><td>${escapeHtmlText(r.fullName)}</td><td>${escapeHtmlText(r.subjs)}</td><td style="text-align:center;">Nghỉ dạy cả buổi (0 tiết)</td></tr>`).join('')}</tbody></table>`;
    await downloadWordHtmlDoc('THỐNG KÊ GIÁO VIÊN KHÔNG CÓ TIẾT', `${col.label} • Buổi ${sLbl} • Tiết ${pLbl}${subj ? ' • Môn: ' + subj : ' • Tất cả các môn'}${extraFilterNote ? ' • ' + extraFilterNote : ''}`, t1 + t2 + t3, `GV-KhongCoTiet-T${pLbl}`, 'portrait');
  }

  async function exportFreeExcel() {
    if (!state.teachersList.length || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) {
      showToast('Chưa có dữ liệu TKB!');
      return;
    }
    const dayIdx = Math.max(0, Number(els.selFreeDay.value) || 0);
    const sessIdx = Math.max(0, Number(els.selFreeSession.value) || 0);
    const rawPerValW = els.selFreePeriod.value;
    const isWholeSessW = rawPerValW === 'all';
    const periodIdx = isWholeSessW ? 0 : Math.max(0, Number(rawPerValW) || 0);
    const filterObj = getSelectedFreeFilter();
    const subj = filterObj.label || '';
    const col = state.gridSpec.columns[dayIdx] || { label: '' };
    const sess = state.gridSpec.sessions[sessIdx] || { key: 'morning', rows: [] };
    const sLbl = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
    const pLbl = isWholeSessW ? 'CaBuoi' : ((sess.rows[periodIdx] && sess.rows[periodIdx].label) || String(periodIdx + 1));
    const { freeThisPeriod, freeByPeriods, freeWholeSession, extraFilterNote } = applyFreeQuickFilter(
      buildFreeTeacherTables(dayIdx, sessIdx, periodIdx, filterObj)
    );

    const freePresentThisPeriod = isWholeSessW ? freeWholeSession : freeThisPeriod.filter((r) => r.present);
    const bghNames = freePresentThisPeriod.filter((r) => r.isBGH).map((r) => r.fullName).join(', ') || 'Không có';
    const ttcmNames = freePresentThisPeriod.filter((r) => r.isTTCM).map((r) => r.fullName).join(', ') || 'Không có';
    const tpcmNames = freePresentThisPeriod.filter((r) => r.isTPCM).map((r) => r.fullName).join(', ') || 'Không có';
    const matrixSheet = buildWeeklyFreeMatrixSheet('');
    const filterSummaryStr = `${subj || 'Tất cả'}${extraFilterNote ? ' • ' + extraFilterNote : ''}`;
    const s1 = [
      [`1. DANH SÁCH GV CÓ TIẾT BUỔI ${sLbl.toUpperCase()} (${col.label.toUpperCase()}) NHƯNG KHÔNG CÓ TIẾT ${pLbl}`],
      [`Môn lọc: ${filterSummaryStr} • Tổng: ${freePresentThisPeriod.length} GV • BGH: ${bghNames} • TTCM: ${ttcmNames} • TPCM: ${tpcmNames}`],
      ['STT', 'Giáo viên', 'Họ và tên', 'Tổ chuyên môn', 'Chức vụ', 'Chuyên môn', 'Trạng thái buổi', `Số tiết buổi ${sLbl.toLowerCase()}`]
    ];
    freePresentThisPeriod.forEach((r, i) => s1.push([i + 1, r.teacher, r.fullName, r.dept || '', r.role || '', r.subjs, r.sessStatusText, r.busyDetail ? `${r.sessCnt} tiết: ${r.busyDetail}` : '0 tiết']));

    const s2 = [[`2. CHI TIẾT TẤT CẢ TIẾT TRỐNG CỦA GV CÓ LỊCH BUỔI ${sLbl.toUpperCase()} — ${col.label.toUpperCase()}`], [`Môn lọc: ${filterSummaryStr} • Tổng: ${freeByPeriods.length} GV`], ['STT', 'Giáo viên', 'Họ và tên', 'Chuyên môn', 'Các tiết trống', 'Các tiết đang dạy']];
    freeByPeriods.forEach((r, i) => s2.push([i + 1, r.teacher, r.fullName, r.subjs, r.freePs.join(', '), r.busyPs.join(', ')]));

    const s3 = [[`3. GV NGHỈ DẠY CẢ BUỔI ${sLbl.toUpperCase()} — ${col.label.toUpperCase()} (KHÔNG CÓ TIẾT)`], [`Môn lọc: ${filterSummaryStr} • Tổng: ${freeWholeSession.length} GV`], ['STT', 'Giáo viên', 'Họ và tên', 'Chuyên môn', 'Ghi chú']];
    freeWholeSession.forEach((r, i) => s3.push([i + 1, r.teacher, r.fullName, r.subjs, 'Nghỉ dạy cả buổi (0 tiết)']));

    const blob = window.ExcelTkbImporter.createWorkbook([
      matrixSheet,
      { name: `1_Tiet_${pLbl}_CoMat`, rows: s1, opts: { styled: true, headerRowIdx: 2, colWidths: [7, 16, 26, 24, 18, 18, 22, 32] } },
      { name: '2_ChiTiet_TietTrong', rows: s2, opts: { styled: true, headerRowIdx: 2, colWidths: [7, 16, 26, 18, 22, 38] } },
      { name: '3_Nghi_Ca_Buoi', rows: s3, opts: { styled: true, headerRowIdx: 2, colWidths: [7, 16, 26, 18, 24] } }
    ]);
    await window.ZipExporter.triggerBlobDownload(blob, `GV-KhongCoTiet-T${pLbl}${getEffectiveDateSuffix()}.xlsx`);
  }

  // ==================== AUDIT & DUTY SUPERVISION TAB ====================
  function populateDutyFilters() {
    if (!state.gridSpec || !els.selDutyDay || !els.selDutySession || !els.selDutyPeriod) return;
    const prevD = els.selDutyDay.value;
    const prevS = els.selDutySession.value;
    const prevP = els.selDutyPeriod.value;

    els.selDutyDay.innerHTML = state.gridSpec.columns
      .map((col, idx) => `<option value="${idx}">${escapeHtmlText(col.label)}</option>`)
      .join('');
    if (prevD && Number(prevD) < state.gridSpec.columns.length) els.selDutyDay.value = prevD;

    els.selDutySession.innerHTML = state.gridSpec.sessions
      .map((sess, idx) => `<option value="${idx}">${sess.key === 'afternoon' ? 'Chiều' : 'Sáng'}</option>`)
      .join('');
    if (prevS && Number(prevS) < state.gridSpec.sessions.length) els.selDutySession.value = prevS;

    updateDutyPeriodOptions(prevP);

    if (els.selDutyGrade) {
      const prevG = state.dutyGradeFilter || els.selDutyGrade.value || '';
      const grades = Array.from(new Set(
        state.classesList
          .map((c) => {
            const m = String(c.displayName || c.name || '').trim().match(/^(\d{1,2})(?!\d)/);
            return m ? m[1] : '';
          })
          .filter(Boolean)
      )).sort((a, b) => Number(a) - Number(b));
      els.selDutyGrade.innerHTML =
        '<option value="">Tất cả các khối</option>' +
        grades.map((g) => `<option value="${escapeHtmlText(g)}">Khối ${escapeHtmlText(g)}</option>`).join('');
      if (prevG && grades.includes(prevG)) {
        els.selDutyGrade.value = prevG;
        state.dutyGradeFilter = prevG;
      } else {
        state.dutyGradeFilter = '';
      }
    }
  }

  function updateDutyPeriodOptions(preferredVal) {
    if (!state.gridSpec || !els.selDutyPeriod || !els.selDutySession) return;
    const sIdx = Math.max(0, Number(els.selDutySession.value) || 0);
    const sess = state.gridSpec.sessions[sIdx] || state.gridSpec.sessions[0];
    if (!sess) return;
    els.selDutyPeriod.innerHTML = sess.rows
      .map((rowDef, idx) => `<option value="${idx}">Tiết ${escapeHtmlText(rowDef.label)}</option>`)
      .join('');
    const pNum = Number(preferredVal);
    if (preferredVal !== null && preferredVal !== undefined && String(preferredVal).trim() !== '' && Number.isFinite(pNum) && pNum >= 0 && pNum < sess.rows.length) {
      els.selDutyPeriod.value = String(pNum);
    } else if (sess.rows.length > 0) {
      els.selDutyPeriod.value = '0';
    }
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

  function getPeriodStartTimes() {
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

  function parseTimeToMins(str, fallbackMins) {
    const m = String(str || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return fallbackMins;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function syncPeriodTimesToInputs() {
    const cfg = getPeriodStartTimes();
    for (let i = 0; i < 5; i++) {
      const mEl = els['inpMorningP' + (i + 1)];
      const aEl = els['inpAfternoonP' + (i + 1)];
      if (mEl) mEl.value = cfg.morning[i] || DEFAULT_PERIOD_TIMES.morning[i];
      if (aEl) aEl.value = cfg.afternoon[i] || DEFAULT_PERIOD_TIMES.afternoon[i];
    }
    const lsEl = document.getElementById('inpLunchStart');
    const leEl = document.getElementById('inpLunchEnd');
    const esEl = document.getElementById('inpEveningStart');
    const eeEl = document.getElementById('inpEveningEnd');
    if (lsEl) lsEl.value = cfg.lunchStart || DEFAULT_PERIOD_TIMES.lunchStart;
    if (leEl) leEl.value = cfg.lunchEnd || DEFAULT_PERIOD_TIMES.lunchEnd;
    if (esEl) esEl.value = cfg.eveningStart || DEFAULT_PERIOD_TIMES.eveningStart;
    if (eeEl) eeEl.value = cfg.eveningEnd || DEFAULT_PERIOD_TIMES.eveningEnd;
  }

  function getVietnamHolidayLabelApp(dt) {
    const d = dt instanceof Date ? dt : new Date();
    const y = d.getFullYear();
    const md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const ymd = `${y}-${md}`;
    if (md === '01-01') return '🎉 Nghỉ Tết Dương lịch';
    if (md === '04-30') return '🇻🇳 Nghỉ lễ 30/4';
    if (md === '05-01') return '🎉 Nghỉ lễ 1/5';
    if (md === '09-02') return '🇻🇳 Nghỉ lễ Quốc khánh';
    if (ymd === '2026-04-26' || ymd === '2027-04-16' || ymd === '2028-04-04') return '🏛️ Giỗ Tổ Hùng Vương';
    if ((ymd >= '2026-02-16' && ymd <= '2026-02-22') || (ymd >= '2027-02-05' && ymd <= '2027-02-11') || (ymd >= '2028-01-25' && ymd <= '2028-01-31')) {
      return '🧧 Nghỉ Tết Nguyên Đán';
    }
    return '';
  }

  function getCurrentClockSlot() {
    if (!state.gridSpec) return null;
    const now = new Date();
    const jsDay = now.getDay(); // 0=Sun, 1=Mon..6=Sat
    const dayIdx = jsDay === 0 ? state.gridSpec.columns.length - 1 : Math.min(state.gridSpec.columns.length - 1, Math.max(0, jsDay - 1));
    const mins = now.getHours() * 60 + now.getMinutes();

    const cfg = getPeriodStartTimes();
    const morningMins = cfg.morning.map((t, i) => parseTimeToMins(t, parseTimeToMins(DEFAULT_PERIOD_TIMES.morning[i], 435 + i * 50)));
    const afternoonMins = cfg.afternoon.map((t, i) => parseTimeToMins(t, parseTimeToMins(DEFAULT_PERIOD_TIMES.afternoon[i], 810 + i * 50)));
    const lunchS = parseTimeToMins(cfg.lunchStart, 11 * 60 + 30);
    const lunchE = parseTimeToMins(cfg.lunchEnd, 13 * 60 + 30);
    const eveS = parseTimeToMins(cfg.eveningStart, 17 * 60 + 35);
    const eveE = parseTimeToMins(cfg.eveningEnd, 7 * 60 + 15);

    const holLbl = getVietnamHolidayLabelApp(now);
    let status = 'teaching';
    let statusLabel = '';
    if (holLbl) {
      status = 'evening';
      statusLabel = holLbl;
    } else if (jsDay === 0) {
      status = 'evening';
      statusLabel = '☀️ Chủ Nhật — Nghỉ học';
    } else if (mins >= lunchS && mins < lunchE) {
      status = 'lunch';
      statusLabel = '🍜 Nghỉ trưa';
    } else if (mins >= eveS || mins < eveE) {
      status = 'evening';
      statusLabel = '🌙 Ngoài giờ';
    }

    const afternoonSwitchMins = lunchE || Math.min(12 * 60 + 30, Math.max(11 * 60 + 45, afternoonMins[0] - 30));
    const isAfternoon = mins >= afternoonSwitchMins && state.gridSpec.sessions.length > 1;
    const sessIdx = isAfternoon ? 1 : 0;
    const list = isAfternoon ? afternoonMins : morningMins;

    let periodIdx = 0;
    for (let i = 0; i < list.length; i++) {
      if (mins >= list[i]) periodIdx = i;
    }

    // Nếu chưa tới giờ bắt đầu tiết 1 của buổi hiện tại -> vẫn là Nghỉ trưa (buổi chiều) hoặc Chưa vào giờ (buổi sáng)
    if (status === 'teaching' && list.length > 0 && mins < list[0]) {
      if (sessIdx === 1) {
        status = 'lunch';
        statusLabel = '🍜 Nghỉ trưa';
      } else {
        status = 'evening';
        statusLabel = '🌅 Chưa vào giờ';
      }
    }

    const sess = state.gridSpec.sessions[sessIdx] || state.gridSpec.sessions[0];
    periodIdx = Math.min((sess ? sess.rows.length : 1) - 1, Math.max(0, periodIdx));

    // Đối chiếu thực tế TKB hôm nay bằng classCellsMap / timetable.cells:
    // - Nếu cả ngày toàn trường KHÔNG có tiết nào -> luôn báo "Hôm nay nghỉ học" (kể cả sáng sớm, trưa hay tối, không ghi "Ngoài giờ")
    // - Nếu đang trong khung giờ dạy mà toàn trường đã hết tiết (VD: chỉ học đến Tiết 3) -> báo Hết ca / Hết giờ học
    if (!holLbl && jsDay >= 1 && jsDay <= 6 && Array.isArray(state.classesList) && state.classesList.length) {
      try {
        const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
        const mRows = (state.gridSpec.sessions[0] && state.gridSpec.sessions[0].rows) ? state.gridSpec.sessions[0].rows.length : 5;
        const aRows = (state.gridSpec.sessions[1] && state.gridSpec.sessions[1].rows) ? state.gridSpec.sessions[1].rows.length : 0;
        const hasClassAt = (sI, pI) => {
          for (let ci = 0; ci < state.classesList.length; ci++) {
            const cls = state.classesList[ci];
            let entries = null;
            if (adjInfo && adjInfo.classCellsMap) {
              const k1 = String(cls.displayName || cls.name || '').trim().toLowerCase();
              const k2 = String(cls.name || '').trim().toLowerCase();
              const cg = adjInfo.classCellsMap.get(k1) || adjInfo.classCellsMap.get(k2);
              if (cg && cg[sI] && cg[sI][pI]) entries = cg[sI][pI][dayIdx];
            }
            if (!entries) {
              const c = cls.timetable && cls.timetable.cells && cls.timetable.cells[sI];
              entries = (c && c[pI] && c[pI][dayIdx]) || [];
            }
            if (entries && entries.length > 0) return true;
          }
          return false;
        };
        let lastM = -1, lastA = -1;
        for (let i = 0; i < mRows; i++) { if (hasClassAt(0, i)) lastM = i; }
        for (let i = 0; i < aRows; i++) { if (hasClassAt(1, i)) lastA = i; }
        if (lastM === -1 && lastA === -1) {
          status = 'evening';
          statusLabel = '☀️ Hôm nay nghỉ học';
        } else if (status === 'teaching' && sessIdx === 0) {
          const endM = lastM >= 0 ? (morningMins[lastM] + 45) : -1;
          if (lastM === -1 || mins >= endM) {
            if (lastA >= 0) {
              status = 'lunch';
              statusLabel = '🍜 Hết ca Sáng';
            } else {
              status = 'evening';
              statusLabel = '🌙 Hết giờ học';
            }
          }
        } else if (status === 'teaching' && sessIdx === 1) {
          const endA = lastA >= 0 ? (afternoonMins[lastA] + 45) : -1;
          if (lastA === -1 || mins >= endA) {
            status = 'evening';
            statusLabel = '🌙 Hết giờ học';
          }
        }
      } catch (_) {}
    }

    // Kiểm tra giờ ra chơi giữa 2 tiết (đã qua 45 phút của tiết trước nhưng chưa tới giờ bắt đầu tiết sau)
    let nextPeriodIdx = -1;
    let nextStartHm = '';
    let waitMins = 0;
    if (status === 'teaching' && periodIdx >= 0 && periodIdx < list.length) {
      const curStart = list[periodIdx];
      const nextStart = periodIdx + 1 < list.length ? list[periodIdx + 1] : null;
      const curEnd = nextStart !== null ? Math.min(curStart + 45, nextStart) : (curStart + 45);
      if (mins >= curEnd && nextStart !== null && mins < nextStart) {
        status = 'break';
        nextPeriodIdx = periodIdx + 1;
        waitMins = nextStart - mins;
        const nh = String(Math.floor(nextStart / 60)).padStart(2, '0');
        const nm = String(nextStart % 60).padStart(2, '0');
        nextStartHm = `${nh}:${nm}`;
        statusLabel = `☕ Ra chơi (${nextStartHm} vào Tiết ${nextPeriodIdx + 1})`;
      }
    }

    return { now, dayIdx, sessIdx, periodIdx, status, statusLabel, nextPeriodIdx, nextStartHm, waitMins };
  }

  function formatRealtimeBadgeText(slot) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    if (!slot || !state.gridSpec) return `⏱️ ${hh}:${mm}`;
    const dayLbl = (state.gridSpec.columns[slot.dayIdx] && state.gridSpec.columns[slot.dayIdx].label) || '';
    if (slot.status === 'lunch' || slot.status === 'evening' || slot.status === 'break') {
      return `⏱️ ${hh}:${mm} • ${dayLbl} • ${slot.statusLabel}`;
    }
    const sess = state.gridSpec.sessions[slot.sessIdx] || state.gridSpec.sessions[0];
    const sessLbl = slot.sessIdx === 1 ? 'Chiều' : 'Sáng';
    const rawPer = (sess && sess.rows[slot.periodIdx] && sess.rows[slot.periodIdx].label) || String(slot.periodIdx + 1);
    const perLbl = /^tiết/i.test(String(rawPer).trim()) ? String(rawPer).trim() : `Tiết ${String(rawPer).trim()}`;
    return `⏱️ ${hh}:${mm} • ${dayLbl} • ${sessLbl} — ${perLbl}`;
  }

  function formatMobileHeroClockHtml(slot) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const dayNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const dayTxt = dayNames[now.getDay()] || '';
    let mainTxt = `${hh}:${mm}`;
    if (slot && state.gridSpec) {
      if (slot.status === 'break') {
        mainTxt = slot.nextStartHm && slot.nextPeriodIdx >= 0
          ? `${hh}:${mm} • Ra chơi (${slot.nextStartHm} → Tiết ${slot.nextPeriodIdx + 1})`
          : `${hh}:${mm} • Đang ra chơi`;
      } else if (slot.status === 'lunch' || slot.status === 'evening') {
        const cleanStatus = String(slot.statusLabel || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
        mainTxt = `${hh}:${mm} • ${cleanStatus || 'Ngoài giờ'}`;
      } else {
        const sess = state.gridSpec.sessions[slot.sessIdx] || state.gridSpec.sessions[0];
        const sessLbl = slot.sessIdx === 1 ? 'Chiều' : 'Sáng';
        const rawPer = (sess && sess.rows[slot.periodIdx] && sess.rows[slot.periodIdx].label) || String(slot.periodIdx + 1);
        const perTxt = /^tiết/i.test(String(rawPer).trim()) ? String(rawPer).trim() : `Tiết ${String(rawPer).trim()}`;
        mainTxt = `${hh}:${mm} • ${sessLbl} — ${perTxt}`;
      }
    }
    return `<span class="duty-hero-date">${escapeHtmlText(`${dayTxt}, ${dd}/${mo}/${yyyy}`)}</span>`
      + `<span class="duty-hero-main">${escapeHtmlText(mainTxt)}</span>`;
  }

  function updateFreeRealtimeBadge() {
    if (!els.freeRealtimeClockBadge) return;
    const slot = getCurrentClockSlot();
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      els.freeRealtimeClockBadge.innerHTML = formatMobileHeroClockHtml(slot);
      return;
    }
    els.freeRealtimeClockBadge.textContent = formatRealtimeBadgeText(slot);
  }

  function updateDutyRealtimeBadge() {
    if (!els.dutyRealtimeClockBadge) return;
    const slot = getCurrentClockSlot();
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      els.dutyRealtimeClockBadge.innerHTML = formatMobileHeroClockHtml(slot);
      return;
    }
    els.dutyRealtimeClockBadge.textContent = formatRealtimeBadgeText(slot);
  }

  function selectFreeByCurrentClock(options) {
    const opts = options || {};
    const slot = getCurrentClockSlot();
    if (!slot) return;
    updateFreeRealtimeBadge();
    const targetPeriodIdx = (slot.status === 'break' && typeof slot.nextPeriodIdx === 'number' && slot.nextPeriodIdx >= 0)
      ? slot.nextPeriodIdx
      : slot.periodIdx;
    const changed =
      !els.selFreeDay ||
      els.selFreeDay.value !== String(slot.dayIdx) ||
      els.selFreeSession.value !== String(slot.sessIdx) ||
      els.selFreePeriod.value !== String(targetPeriodIdx);

    if (els.selFreeDay) els.selFreeDay.value = String(slot.dayIdx);
    if (els.selFreeSession) els.selFreeSession.value = String(slot.sessIdx);
    updateFreePeriodOptions(String(targetPeriodIdx));
    if (changed || opts.forceRender) {
      renderFreeTeachers();
    }
    if (!opts.silent) showToast('Đã cập nhật theo khung giờ hiện tại.');
  }

  function stepDutySlot(delta) {
    if (!state.gridSpec || !els.selDutyDay || !els.selDutySession || !els.selDutyPeriod) return;
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    if (!cols.length || !sessions.length) return;

    let dayIdx = Math.max(0, Number(els.selDutyDay.value) || 0);
    let sessIdx = Math.max(0, Number(els.selDutySession.value) || 0);
    let periodIdx = Math.max(0, Number(els.selDutyPeriod.value) || 0);

    const step = delta < 0 ? -1 : 1;
    periodIdx += step;
    const curRowsLen = (sessions[sessIdx] && sessions[sessIdx].rows && sessions[sessIdx].rows.length) || 5;

    if (periodIdx >= curRowsLen) {
      periodIdx = 0;
      sessIdx += 1;
      if (sessIdx >= sessions.length) {
        sessIdx = 0;
        dayIdx = (dayIdx + 1) % cols.length;
      }
    } else if (periodIdx < 0) {
      sessIdx -= 1;
      if (sessIdx < 0) {
        sessIdx = sessions.length - 1;
        dayIdx = (dayIdx - 1 + cols.length) % cols.length;
      }
      const prevRowsLen = (sessions[sessIdx] && sessions[sessIdx].rows && sessions[sessIdx].rows.length) || 5;
      periodIdx = Math.max(0, prevRowsLen - 1);
    }

    if (els.chkDutyRealtime) els.chkDutyRealtime.checked = false;
    els.selDutyDay.value = String(dayIdx);
    els.selDutySession.value = String(sessIdx);
    updateDutyPeriodOptions(String(periodIdx));
    renderDutyTable();

    const colLbl = (cols[dayIdx] && cols[dayIdx].label) || '';
    const sessLbl = (sessions[sessIdx] && sessions[sessIdx].key === 'afternoon') ? 'Chiều' : 'Sáng';
    const pLbl = (sessions[sessIdx] && sessions[sessIdx].rows && sessions[sessIdx].rows[periodIdx] && sessions[sessIdx].rows[periodIdx].label) || String(periodIdx + 1);
    showToast(`⏭️ ${colLbl} • ${sessLbl} • Tiết ${pLbl}`);
  }

  function selectDutyByCurrentClock(options) {
    const opts = options || {};
    const slot = getCurrentClockSlot();
    if (!slot) return;
    updateDutyRealtimeBadge();
    const changed =
      !els.selDutyDay ||
      els.selDutyDay.value !== String(slot.dayIdx) ||
      els.selDutySession.value !== String(slot.sessIdx) ||
      els.selDutyPeriod.value !== String(slot.periodIdx);

    if (els.selDutyDay) els.selDutyDay.value = String(slot.dayIdx);
    if (els.selDutySession) els.selDutySession.value = String(slot.sessIdx);
    updateDutyPeriodOptions(String(slot.periodIdx));
    if (changed || opts.forceRender) {
      renderDutyTable();
    }
    if (!opts.silent) {
      const isDutyVisible = Boolean(els.auditDutySection && els.auditDutySection.style.display !== 'none');
      const isMobileVw = typeof window !== 'undefined' && window.innerWidth <= 900;
      if (isDutyVisible && !isMobileVw) showToast('Đã chọn theo khung giờ hiện tại.');
    }
  }

  function getFilteredDutyClasses() {
    const g = (typeof state.dutyGradeFilter === 'string' && state.dutyGradeFilter)
      ? state.dutyGradeFilter
      : (els.selDutyGrade ? els.selDutyGrade.value : '');
    if (!g) return state.classesList;
    return state.classesList.filter((c) => {
      const m = String(c.displayName || c.name || '').trim().match(/^(\d{1,2})(?!\d)/);
      return m && m[1] === g;
    });
  }

  function getDutyEffectiveClassEntries(cls, sessIdx, periodIdx, dayIdx, adjInfo) {
    if (adjInfo && adjInfo.classCellsMap) {
      const k1 = String(cls.displayName || cls.name || '').trim().toLowerCase();
      const k2 = String(cls.name || '').trim().toLowerCase();
      const cGrid = adjInfo.classCellsMap.get(k1) || adjInfo.classCellsMap.get(k2);
      if (cGrid && cGrid[sessIdx] && cGrid[sessIdx][periodIdx]) {
        return cGrid[sessIdx][periodIdx][dayIdx] || [];
      }
    }
    const cells = cls.timetable && cls.timetable.cells && cls.timetable.cells[sessIdx]
      ? cls.timetable.cells[sessIdx]
      : [];
    return (cells[periodIdx] && cells[periodIdx][dayIdx]) ? cells[periodIdx][dayIdx] : [];
  }

  const DUTY_VIEW_MODE_KEY = 'tkb_duty_view_mode_v1';
  const DUTY_CHECKED_KEY = 'tkb_duty_checked_v1';

  function getDutyViewMode() {
    try {
      const saved = localStorage.getItem(DUTY_VIEW_MODE_KEY);
      if (saved === 'list' || saved === 'grid2') return saved;
    } catch (_) {}
    return (typeof window !== 'undefined' && window.innerWidth <= 900) ? 'list' : 'grid2';
  }

  function setDutyViewMode(mode) {
    const val = mode === 'grid2' ? 'grid2' : 'list';
    try { localStorage.setItem(DUTY_VIEW_MODE_KEY, val); } catch (_) {}
    return val;
  }

  function getTodayDutyDateKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function loadDutyCheckedMap() {
    const today = getTodayDutyDateKey();
    try {
      const raw = localStorage.getItem(DUTY_CHECKED_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return {};
      const clean = {};
      Object.keys(parsed).forEach((k) => {
        if (k.startsWith(today + '|') && Array.isArray(parsed[k])) {
          clean[k] = parsed[k];
        }
      });
      return clean;
    } catch (_) {
      return {};
    }
  }

  function saveDutyCheckedSet(slotKey, setObj) {
    const map = loadDutyCheckedMap();
    const arr = Array.from(setObj || []);
    if (arr.length) map[slotKey] = arr;
    else delete map[slotKey];
    try { localStorage.setItem(DUTY_CHECKED_KEY, JSON.stringify(map)); } catch (_) {}
  }

  function compactDutyTeacherName(rawName) {
    const s = String(rawName || '').trim();
    if (!s || s.length <= 13 || s.includes('.')) return s;
    const parts = s.split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return s;
    const last = parts[parts.length - 1];
    const prev = parts[parts.length - 2];
    const prevNorm = stripAccents(prev).toLowerCase();
    if (parts.length >= 3 && (prevNorm === 'thi' || prevNorm === 'van')) {
      return `${parts[0][0]}.${prev[0]}.${last}`;
    }
    const last2 = `${prev} ${last}`;
    return last2.length <= 13 ? last2 : `${prev[0]}.${last}`;
  }

  function renderDutyTable() {
    return preserveAppScroll(renderDutyTableCore);
  }

  function renderDutyTableCore() {
    if (!els.dutyResultContainer || !state.fetData || !state.gridSpec) return;

    // Khi đang bật Thời gian thực mà rơi vào giờ ra chơi / nghỉ trưa / hết ca / ngoài giờ -> không hiện nhầm lớp của tiết trước
    if (els.chkDutyRealtime && els.chkDutyRealtime.checked) {
      const rtSlot = getCurrentClockSlot();
      if (rtSlot && (rtSlot.status === 'lunch' || rtSlot.status === 'evening' || rtSlot.status === 'break')) {
        const hasAft = state.gridSpec.sessions && state.gridSpec.sessions.length > 1;
        const isBreak = rtSlot.status === 'break';
        const rtSessLbl = rtSlot.sessIdx === 1 ? 'Chiều' : 'Sáng';
        const lbl = rtSlot.statusLabel || (isBreak ? '☕ Đang giờ ra chơi' : (rtSlot.status === 'lunch' ? '🍜 Nghỉ trưa' : '🌙 Ngoài giờ'));
        const descTxt = isBreak && rtSlot.nextPeriodIdx >= 0
          ? `Hiện đang giờ ra chơi (còn ${rtSlot.waitMins || 1} phút nữa vào ${rtSessLbl} — Tiết ${rtSlot.nextPeriodIdx + 1} lúc ${rtSlot.nextStartHm}).`
          : 'Hiện tại toàn trường không có lớp nào đang học. Bỏ chọn Thời gian thực hoặc chọn Thứ / Buổi / Tiết phía trên để xem trước.';
        const nextBtnHtml = isBreak && rtSlot.nextPeriodIdx >= 0
          ? `<button type="button" id="btnDutyJumpNextBreak" style="height:36px;padding:0 16px;border-radius:999px;border:none;background:linear-gradient(90deg,#2563eb 0%,#3b82f6 52%,#569ef8 100%);color:#ffffff;font-size:12.5px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(37,99,235,0.24);">Xem trước ${rtSessLbl} — Tiết ${rtSlot.nextPeriodIdx + 1} ›</button>`
          : ((rtSlot.status === 'lunch' && hasAft)
            ? `<button type="button" id="btnDutyJumpAft1" style="height:36px;padding:0 16px;border-radius:999px;border:none;background:linear-gradient(90deg,#2563eb 0%,#3b82f6 52%,#569ef8 100%);color:#ffffff;font-size:12.5px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(37,99,235,0.24);">Xem Chiều — Tiết 1 ›</button>`
            : '');
        const cleanLbl = String(lbl || '').replace(/^(?:[\u2600-\u27BF]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDD00-\uDFFF])\uFE0F?\s*/, '');
        const dutySvgIco = isBreak
          ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
          : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
        els.dutyResultContainer.innerHTML = `
          <div style="margin:8px 10px 12px;padding:18px 14px;border-radius:18px;background:#f8fafc;border:1px solid rgba(148,163,184,0.26);text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px;">
            <span aria-hidden="true" style="width:40px;height:40px;border-radius:13px;background:linear-gradient(135deg,#3b82f6 0%,#2563eb 100%);color:#ffffff;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 5px 12px rgba(37,99,235,0.26);">${dutySvgIco}</span>
            <div style="font-size:15.5px;font-weight:700;color:#0f172a;">${escapeHtmlText(cleanLbl)}</div>
            <div style="font-size:12.5px;color:#475569;line-height:1.45;text-wrap:balance;max-width:320px;">${escapeHtmlText(descTxt)}</div>
            <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:4px;">
              ${nextBtnHtml}
              <button type="button" id="btnDutyManualView" style="height:36px;padding:0 16px;border-radius:999px;border:1px solid #cbd5e1;background:#ffffff;color:#1e293b;font-size:12.5px;font-weight:700;cursor:pointer;box-shadow:0 2px 8px rgba(15,35,70,0.06);">Tra cứu thủ công ›</button>
            </div>
          </div>
        `;
        const jumpBreakBtn = els.dutyResultContainer.querySelector('#btnDutyJumpNextBreak');
        if (jumpBreakBtn) {
          jumpBreakBtn.addEventListener('click', () => {
            if (els.chkDutyRealtime) els.chkDutyRealtime.checked = false;
            if (els.selDutyDay) els.selDutyDay.value = String(rtSlot.dayIdx);
            if (els.selDutySession) els.selDutySession.value = String(rtSlot.sessIdx);
            populateDutyPeriods();
            if (els.selDutyPeriod) els.selDutyPeriod.value = String(rtSlot.nextPeriodIdx);
            renderDutyTable();
          });
        }
        const jumpBtn = els.dutyResultContainer.querySelector('#btnDutyJumpAft1');
        if (jumpBtn) {
          jumpBtn.addEventListener('click', () => {
            if (els.chkDutyRealtime) els.chkDutyRealtime.checked = false;
            if (els.selDutyDay) els.selDutyDay.value = String(rtSlot.dayIdx);
            if (els.selDutySession) els.selDutySession.value = '1';
            populateDutyPeriods();
            if (els.selDutyPeriod) els.selDutyPeriod.value = '0';
            renderDutyTable();
          });
        }
        const manBtn = els.dutyResultContainer.querySelector('#btnDutyManualView');
        if (manBtn) {
          manBtn.addEventListener('click', () => {
            if (els.chkDutyRealtime) els.chkDutyRealtime.checked = false;
            renderDutyTable();
          });
        }
        return;
      }
    }

    const dayIdx = Math.max(0, Number(els.selDutyDay.value) || 0);
    const sessIdx = Math.max(0, Number(els.selDutySession.value) || 0);
    const periodIdx = Math.max(0, Number(els.selDutyPeriod.value) || 0);
    const curGradeVal = (typeof state.dutyGradeFilter === 'string' && state.dutyGradeFilter)
      ? state.dutyGradeFilter
      : (els.selDutyGrade ? els.selDutyGrade.value : '');
    const dutyClasses = getFilteredDutyClasses();
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });

    const col = state.gridSpec.columns[dayIdx] || { label: '' };
    const sess = state.gridSpec.sessions[sessIdx] || { key: 'morning', rows: [] };
    const sessLbl = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
    const pLbl = (sess.rows[periodIdx] && sess.rows[periodIdx].label) || String(periodIdx + 1);

    const viewMode = getDutyViewMode();
    const dutySlotKey = `${getTodayDutyDateKey()}|${dayIdx}|${sessIdx}|${periodIdx}`;
    const checkedMap = loadDutyCheckedMap();
    const checkedSet = new Set(Array.isArray(checkedMap[dutySlotKey]) ? checkedMap[dutySlotKey] : []);

    const tagColors = {
      'Dạy thay': 'background:#dcfce7;color:#166534;border:1px solid #86efac;',
      'Học bù': 'background:#e0f2fe;color:#075985;border:1px solid #7dd3fc;',
      'Đổi môn': 'background:#f3e8ff;color:#6b21a8;border:1px solid #d8b4fe;',
      'Đổi giờ': 'background:#fef3c7;color:#92400e;border:1px solid #fcd34d;',
      'Đổi buổi': 'background:#ccfbf1;color:#115e59;border:1px solid #5eead4;'
    };

    const shortTagMap = {
      'Dạy thay': 'Thay',
      'Học bù': 'Bù',
      'Đổi môn': 'Đổi môn',
      'Đổi giờ': 'Đổi giờ',
      'Đổi buổi': 'Đổi buổi'
    };
    const getDutySubjClass = (subjRaw) => {
      const s = String(subjRaw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
      if (!s) return 'subj-act';
      if (s.includes('ontn') || s.includes('on tn') || s.includes('on thi') || s.startsWith('on ')) return 'subj-ontn';
      if (s.includes('toan')) return 'subj-math';
      if (s.includes('van')) return 'subj-lit';
      if (s.includes('anh') || s.includes('ngngu') || s.includes('ngoai ngu')) return 'subj-eng';
      if (s.includes('ly') || s.includes('li') || s.includes('hoa') || s.includes('sinh') || s.includes('khtn')) return 'subj-sci';
      if (s.includes('su') || s.includes('dia') || s.includes('gdkt') || s.includes('ktpl') || s.includes('gdcd')) return 'subj-soc';
      if (s.includes('tin') || s.includes('cong nghe') || s === 'cn') return 'subj-tech';
      return 'subj-act';
    };
    const getClassGradeKey = (lbl) => {
      const m = String(lbl || '').trim().match(/^(\d{1,2})(?!\d)/);
      return m ? m[1] : 'Khác';
    };

    // Tập hợp danh sách Khối hiện có để vẽ thanh lọc nhanh 1 chạm
    const allGradesSet = new Set();
    (state.classesList || []).forEach((c) => {
      const gk = getClassGradeKey(c.displayName || c.name);
      if (/^\d+$/.test(gk)) allGradesSet.add(gk);
    });
    const allGrades = Array.from(allGradesSet).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

    let teachingCount = 0;
    let changedCount = 0;
    const activeItems = [];
    const emptyChips = [];
    dutyClasses.forEach((cls) => {
      const entries = getDutyEffectiveClassEntries(cls, sessIdx, periodIdx, dayIdx, adjInfo);
      const label = cls.displayName || cls.name;
      if (entries.length === 0) {
        emptyChips.push(`<button type="button" class="duty-empty-chip" data-duty-open-cls="${escapeHtmlText(cls.name)}" title="Xem TKB lớp ${escapeHtmlText(label)}">${escapeHtmlText(label)}</button>`);
        return;
      }
      teachingCount++;
      const hasChange = entries.some((e) => e.changeTag);
      if (hasChange) changedCount++;
      activeItems.push({ cls, label, entries, hasChange, gKey: getClassGradeKey(label) });
    });

    if (changedCount === 0) state.dutyOnlyChanged = false;
    const onlyChanged = Boolean(state.dutyOnlyChanged && changedCount > 0);
    const visibleItems = onlyChanged ? activeItems.filter((it) => it.hasChange) : activeItems;

    const checkedVisibleCount = visibleItems.filter((it) => checkedSet.has(it.cls.name)).length;
    const activeByGrade = new Map();
    const gradeCheckedCounts = new Map();

    visibleItems.forEach(({ cls, label, entries, hasChange, gKey }) => {
      const isChecked = checkedSet.has(cls.name);
      if (isChecked) gradeCheckedCounts.set(gKey, (gradeCheckedCounts.get(gKey) || 0) + 1);
      const firstSubj = entries[0] ? entries[0].subject : '';
      const subjCls = getDutySubjClass(firstSubj);
      const firstChangeTag = entries.find((e) => e.changeTag)?.changeTag || '';
      const shortChange = shortTagMap[firstChangeTag] || firstChangeTag;

      const changeBadgeMob = hasChange
        ? `<span class="duty-cell-chg-pill" style="${tagColors[firstChangeTag] || 'background:#fef3c7;color:#92400e;'}">${escapeHtmlText(shortChange)}</span>`
        : '';

      const isRedundantDutyNote = (note, tag) => {
        const n = String(note || '').trim().toLowerCase();
        const t = String(tag || '').trim().toLowerCase();
        if (!n) return true;
        if (n === t) return true;
        if (t === 'đổi buổi' && (n === 'đổi buổi học' || n === 'đổi buổi')) return true;
        return false;
      };

      let itemHtml = '';
      if (viewMode === 'list') {
        const subjStr = entries.map((e) => String(e.subject || '').replace(/^(?:ÔN\s*TN|Ôn\s*TN|ONTN|OnTN)\s*[-:]?\s*/i, 'Ôn ')).filter(Boolean).join(' / ');
        const roomStr = entries.map((e) => e.room).filter(Boolean).join('/');
        const teaFull = entries.flatMap((e) => e.teachers || []).filter(Boolean).join(', ');
        const teaShort = entries.flatMap((e) => e.teachers || []).filter(Boolean).map(compactDutyTeacherName).join(', ');
        const notesStr = entries
          .filter((e) => !isRedundantDutyNote(e.changeNote, e.changeTag || firstChangeTag))
          .map((e) => e.changeNote)
          .filter(Boolean)
          .join(' • ');

        itemHtml = `<div class="duty-list-row ${subjCls}${hasChange ? ' is-changed' : ''}${isChecked ? ' is-checked' : ''}" data-duty-cls="${escapeHtmlText(cls.name)}" data-duty-grade="${escapeHtmlText(gKey)}" role="button" tabindex="0" title="Chạm để đánh dấu đã kiểm tra lớp ${escapeHtmlText(label)}">
          <span class="duty-chk-dot" aria-hidden="true">${isChecked ? '✓' : ''}</span>
          <span class="duty-row-cls">${escapeHtmlText(label)}</span>
          <div class="duty-row-mid">
            <div class="duty-row-mainline">
              <strong class="duty-cell-subj">${escapeHtmlText(subjStr)}</strong>
              ${roomStr ? `<span class="duty-cell-room">(${escapeHtmlText(roomStr)})</span>` : ''}
              ${changeBadgeMob}
            </div>
            ${notesStr ? `<div class="duty-cell-note">↳ ${escapeHtmlText(notesStr)}</div>` : ''}
          </div>
          <span class="duty-row-tea" title="${escapeHtmlText(teaFull)}">${escapeHtmlText(teaShort)}</span>
          <button type="button" class="duty-tkb-jump" data-duty-open-cls="${escapeHtmlText(cls.name)}" title="Mở TKB lớp ${escapeHtmlText(label)}" aria-label="Xem TKB lớp ${escapeHtmlText(label)}">📅</button>
        </div>`;
      } else {
        const body = entries.map((e) => {
          const teaFull = (e.teachers || []).join(', ');
          const teaShort = (e.teachers || []).map(compactDutyTeacherName).join(', ');
          const subjClean = String(e.subject || '').replace(/^(?:ÔN\s*TN|Ôn\s*TN|ONTN|OnTN)\s*[-:]?\s*/i, 'Ôn ');
          const rm = e.room ? ` <span class="duty-cell-room">(${escapeHtmlText(e.room)})</span>` : '';
          const showNote = !isRedundantDutyNote(e.changeNote, e.changeTag || firstChangeTag);
          const cNote = showNote ? `<div class="duty-cell-note">↳ ${escapeHtmlText(e.changeNote)}</div>` : '';
          return `<div class="duty-cell-entry"><div class="duty-cell-subjline"><strong class="duty-cell-subj">${escapeHtmlText(subjClean)}</strong>${rm}</div><div class="duty-cell-tea" title="${escapeHtmlText(teaFull)}">${escapeHtmlText(teaShort)}</div>${cNote}</div>`;
        }).join('<hr class="duty-cell-sep"/>');

        itemHtml = `<div class="duty-cell ${subjCls}${hasChange ? ' is-changed' : ''}${isChecked ? ' is-checked' : ''}" data-duty-cls="${escapeHtmlText(cls.name)}" data-duty-grade="${escapeHtmlText(gKey)}" role="button" tabindex="0" title="Chạm để đánh dấu đã kiểm tra lớp ${escapeHtmlText(label)}">
          <div class="duty-cell-head">
            <span class="duty-chk-dot" aria-hidden="true">${isChecked ? '✓' : ''}</span>
            <span class="duty-cell-cls">${escapeHtmlText(label)}</span>
            <span class="duty-cell-head-right">
              ${changeBadgeMob}
              <button type="button" class="duty-tkb-jump" data-duty-open-cls="${escapeHtmlText(cls.name)}" title="Mở TKB lớp ${escapeHtmlText(label)}" aria-label="Xem TKB lớp ${escapeHtmlText(label)}">📅</button>
            </span>
          </div>
          ${body}
        </div>`;
      }

      if (!activeByGrade.has(gKey)) activeByGrade.set(gKey, []);
      activeByGrade.get(gKey).push(itemHtml);
    });

    const tkbEffSt = getActiveTkbEffectiveStatus();
    const tkbRangeWarnPill = tkbEffSt.isPast
      ? `<span class="duty-sync-pill" style="background:#fef3c7;color:#92400e;border-color:#fcd34d;">⚠️ Đang xem TKB tuần cũ (áp dụng từ ${escapeHtmlText(tkbEffSt.shortVn)})</span>`
      : (tkbEffSt.isFuture
        ? `<span class="duty-sync-pill" style="background:#eff6ff;color:#1d4ed8;border-color:#93c5fd;">⏳ Đang xem TKB tuần tới (áp dụng từ ${escapeHtmlText(tkbEffSt.shortVn)})</span>`
        : '');
    const syncPill = (tkbRangeWarnPill ? tkbRangeWarnPill : '') + (adjInfo && adjInfo.planCount
      ? `<span class="duty-sync-pill${changedCount > 0 ? ' has-chg' : ''}">${changedCount > 0 ? `🔄 Đã đồng bộ Dạy thay • ${changedCount} lớp thay đổi` : '✓ Đã đồng bộ Dạy thay • Không có thay đổi'}</span>`
      : '');

    const isMobileView = typeof window !== 'undefined' && window.innerWidth <= 900;

    const gradeBarHtml = allGrades.length > 1
      ? `<div class="duty-grade-pills" style="grid-template-columns:repeat(${allGrades.length + 1}, minmax(0, 1fr));">
          <button type="button" class="duty-grade-pill${!curGradeVal ? ' active' : ''}" data-duty-grade-pick="">Tất cả</button>
          ${allGrades.map((g) => `<button type="button" class="duty-grade-pill${curGradeVal === g ? ' active' : ''}" data-duty-grade-pick="${escapeHtmlText(g)}">K${escapeHtmlText(g)}</button>`).join('')}
        </div>`
      : '';

    const viewSwitchHtml = isMobileView
      ? `<div class="duty-view-bar is-compact">
          <button type="button" class="duty-view-btn${viewMode === 'list' ? ' active' : ''}" data-duty-view="list" title="Xem dạng danh sách" aria-label="Danh sách">☰</button>
          <button type="button" class="duty-view-btn${viewMode === 'grid2' ? ' active' : ''}" data-duty-view="grid2" title="Xem dạng ô" aria-label="Dạng ô">⊞</button>
        </div>`
      : `<div class="duty-view-bar">
          <button type="button" class="duty-view-btn${viewMode === 'list' ? ' active' : ''}" data-duty-view="list">☰ Danh sách</button>
          <button type="button" class="duty-view-btn${viewMode === 'grid2' ? ' active' : ''}" data-duty-view="grid2">⊞ Dạng ô</button>
        </div>`;

    const progressStripHtml = teachingCount > 0
      ? `<div class="duty-tools-strip">
          <div class="duty-chk-progress" id="dutyCheckProgressTxt">
            ${isMobileView
              ? `<span>✓ Đã kiểm: <strong>${checkedVisibleCount}/${visibleItems.length}</strong> lớp</span>`
              : (checkedVisibleCount > 0
                ? `<strong>✓ Đã kiểm tra: ${checkedVisibleCount}/${visibleItems.length} lớp</strong>`
                : `<span>✓ Đã kiểm tra: <strong>0/${visibleItems.length}</strong> • Chạm lớp để đánh dấu</span>`)}
          </div>
          <div class="duty-tools-right">
            ${changedCount > 0 ? `<button type="button" class="duty-chg-filter-btn${onlyChanged ? ' active' : ''}" id="btnDutyOnlyChanged">🔄 Lớp đổi (${changedCount})</button>` : ''}
            <button type="button" class="duty-chk-reset-btn" id="btnDutyResetCheck" style="${checkedVisibleCount > 0 ? '' : 'display:none;'}">↺ Đặt lại</button>
          </div>
        </div>`
      : '';

    const gradeKeys = Array.from(activeByGrade.keys()).sort((a, b) => {
      const na = parseInt(a, 10), nb = parseInt(b, 10);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return String(a).localeCompare(String(b), 'vi');
    });

    const activeSectionHtml = visibleItems.length > 0
      ? gradeKeys.map((gk) => {
          const list = activeByGrade.get(gk) || [];
          const gTitle = /^\d+$/.test(gk) ? `Khối ${gk}` : gk;
          const gChk = gradeCheckedCounts.get(gk) || 0;
          const cntLabel = gChk > 0 ? `✓ ${gChk}/${list.length} lớp` : `${list.length} lớp`;
          const containerCls = viewMode === 'list' ? 'duty-list-wrap' : 'duty-matrix-grid';
          return `<div class="duty-grade-group" data-duty-group="${escapeHtmlText(gk)}">
            <div class="duty-grade-head"><span>${escapeHtmlText(gTitle)}</span><span class="duty-grade-cnt" data-duty-gcnt="${escapeHtmlText(gk)}" data-total="${list.length}">${escapeHtmlText(cntLabel)}</span></div>
            <div class="${containerCls}">${list.join('')}</div>
          </div>`;
        }).join('')
      : '<div style="padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px dashed #cbd5e1;font-size:12.5px;color:#64748b;text-align:center;">Không có lớp nào đang học ở khung giờ này.</div>';

    const emptySectionHtml = emptyChips.length
      ? `<details class="duty-empty-details"${!isMobileView ? ' open' : ''} style="margin-top:10px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;padding:8px 10px;">
          <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:#475569;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span>🌙 Lớp trống tiết / Nghỉ (${emptyChips.length} lớp)</span>
            <span style="font-size:11px;font-weight:700;color:#1d4ed8;white-space:nowrap;flex-shrink:0;">Mở / Ẩn ▾</span>
          </summary>
          <div class="duty-empty-grid">${emptyChips.join('')}</div>
        </details>`
      : '';

    els.dutyResultContainer.innerHTML = `
      <div class="duty-res-head">
        <span class="duty-res-title">${escapeHtmlText(col.label)} • Buổi ${sessLbl} • Tiết ${escapeHtmlText(pLbl)} — <span style="color:#1d4ed8;">${teachingCount}/${dutyClasses.length} lớp đang học</span></span>
        ${syncPill}
      </div>
      <div class="duty-quick-controls">
        <div class="duty-filter-view-row">
          ${gradeBarHtml}
          ${viewSwitchHtml}
        </div>
        ${progressStripHtml}
      </div>
      ${activeSectionHtml}
      ${emptySectionHtml}
    `;

    // Gắn sự kiện lọc Khối 1 chạm (đồng bộ ngược vào state.dutyGradeFilter & #selDutyGrade)
    els.dutyResultContainer.querySelectorAll('[data-duty-grade-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-duty-grade-pick') || '';
        state.dutyGradeFilter = val;
        if (els.selDutyGrade) els.selDutyGrade.value = val;
        renderDutyTable();
      });
    });

    // Chuyển kiểu hiển thị ☰ Danh sách ↔ ⊞ Ô 2 cột
    els.dutyResultContainer.querySelectorAll('[data-duty-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setDutyViewMode(btn.getAttribute('data-duty-view'));
        renderDutyTable();
      });
    });

    // Lọc chỉ xem các lớp có thay đổi (Dạy thay / Học bù / Đổi giờ)
    const btnOnlyChg = els.dutyResultContainer.querySelector('#btnDutyOnlyChanged');
    if (btnOnlyChg) {
      btnOnlyChg.addEventListener('click', () => {
        state.dutyOnlyChanged = !state.dutyOnlyChanged;
        renderDutyTable();
      });
    }

    // Đặt lại dấu tích kiểm tra của tiết hiện tại
    const btnResetChk = els.dutyResultContainer.querySelector('#btnDutyResetCheck');
    if (btnResetChk) {
      btnResetChk.addEventListener('click', () => {
        checkedSet.clear();
        saveDutyCheckedSet(dutySlotKey, checkedSet);
        renderDutyTable();
      });
    }

    // Nút mở nhanh TKB lớp (chặn nổi bọt để không tích nhầm)
    els.dutyResultContainer.querySelectorAll('[data-duty-open-cls]').forEach((jBtn) => {
      jBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const clsCode = jBtn.getAttribute('data-duty-open-cls');
        if (clsCode && window.__TKB_APP_BRIDGE__ && typeof window.__TKB_APP_BRIDGE__.openEntityInTkb === 'function') {
          window.__TKB_APP_BRIDGE__.openEntityInTkb('class', clsCode);
        }
      });
    });

    // Chạm vào dòng/ô lớp để đánh dấu ✓ Đã kiểm tra tức thì (không giật cuộn)
    const updateCheckCountersInPlace = () => {
      const totalVis = visibleItems.length;
      const curDone = visibleItems.filter((it) => checkedSet.has(it.cls.name)).length;
      const progEl = els.dutyResultContainer.querySelector('#dutyCheckProgressTxt');
      if (progEl) {
        progEl.innerHTML = isMobileView
          ? `<span>✓ Đã kiểm: <strong>${curDone}/${totalVis}</strong> lớp</span>`
          : (curDone > 0
            ? `<strong>✓ Đã kiểm tra: ${curDone}/${totalVis} lớp</strong>`
            : `<span>✓ Đã kiểm tra: <strong>0/${totalVis}</strong> • Chạm lớp để đánh dấu</span>`);
      }
      if (btnResetChk) btnResetChk.style.display = curDone > 0 ? '' : 'none';
      els.dutyResultContainer.querySelectorAll('[data-duty-gcnt]').forEach((cntEl) => {
        const gk = cntEl.getAttribute('data-duty-gcnt');
        const gTot = Number(cntEl.getAttribute('data-total')) || 0;
        const gDone = els.dutyResultContainer.querySelectorAll(`[data-duty-grade="${gk}"].is-checked`).length;
        cntEl.textContent = gDone > 0 ? `✓ ${gDone}/${gTot} lớp` : `${gTot} lớp`;
      });
    };

    els.dutyResultContainer.querySelectorAll('[data-duty-cls]').forEach((itemEl) => {
      itemEl.addEventListener('click', () => {
        const clsCode = itemEl.getAttribute('data-duty-cls');
        if (!clsCode) return;
        const nowChecked = !checkedSet.has(clsCode);
        if (nowChecked) checkedSet.add(clsCode);
        else checkedSet.delete(clsCode);
        saveDutyCheckedSet(dutySlotKey, checkedSet);
        itemEl.classList.toggle('is-checked', nowChecked);
        const dot = itemEl.querySelector('.duty-chk-dot');
        if (dot) dot.textContent = nowChecked ? '✓' : '';
        updateCheckCountersInPlace();
      });
    });
  }

  async function exportDutyExcel() {
    if (!state.fetData || !state.gridSpec || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
    const dayIdx = Math.max(0, Number(els.selDutyDay.value) || 0);
    const sessIdx = Math.max(0, Number(els.selDutySession.value) || 0);
    const periodIdx = Math.max(0, Number(els.selDutyPeriod.value) || 0);
    const col = state.gridSpec.columns[dayIdx] || { label: '' };
    const sess = state.gridSpec.sessions[sessIdx] || { key: 'morning', rows: [] };
    const sessLbl = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
    const pLbl = (sess.rows[periodIdx] && sess.rows[periodIdx].label) || String(periodIdx + 1);
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });

    const dutyClasses = getFilteredDutyClasses();
    const gLbl = els.selDutyGrade && els.selDutyGrade.value ? ` • Khối ${els.selDutyGrade.value}` : '';
    const rows = [
      [`BẢNG TRỰC BAN GIÁM THỊ — ${col.label.toUpperCase()} • BUỔI ${sessLbl.toUpperCase()} • TIẾT ${pLbl}${gLbl.toUpperCase()}`],
      [`Tổng số lớp: ${dutyClasses.length}${adjInfo && adjInfo.planCount ? ' • Đã đồng bộ Dạy thay / Học bù / Đổi giờ' : ''}`],
      ['STT', 'Lớp', 'Trạng thái', 'Môn học', 'Giáo viên đứng lớp', 'Phòng', 'Ghi chú (Dạy thay / Bù / Đổi giờ)']
    ];
    dutyClasses.forEach((cls, idx) => {
      const entries = getDutyEffectiveClassEntries(cls, sessIdx, periodIdx, dayIdx, adjInfo);
      if (entries.length === 0) {
        rows.push([idx + 1, cls.displayName || cls.name, 'Trống tiết', '', '', '', '']);
      } else {
        const notes = entries.map((e) => [e.changeTag, e.changeNote].filter(Boolean).join(': ')).filter(Boolean).join(' / ');
        rows.push([
          idx + 1,
          cls.displayName || cls.name,
          'Đang học',
          entries.map((e) => e.subject || '').join(' / '),
          entries.map((e) => (e.teachers || []).join(', ')).join(' / '),
          entries.map((e) => e.room || '').filter(Boolean).join(', '),
          notes
        ]);
      }
    });
    const blob = window.ExcelTkbImporter.createWorkbook([
      { name: `TrucBan T${pLbl}`, rows, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [7, 14, 14, 24, 30, 14, 28] } }
    ]);
    await window.ZipExporter.triggerBlobDownload(blob, `Bang Truc Ban T${pLbl}${getEffectiveDateSuffix().replace(/_/g, ' ')}.xlsx`);
  }

  async function exportDutyWord() {
    if (!state.fetData || !state.gridSpec) {
      showToast('Chưa có dữ liệu TKB!');
      return;
    }
    const dayIdx = Math.max(0, Number(els.selDutyDay.value) || 0);
    const sessIdx = Math.max(0, Number(els.selDutySession.value) || 0);
    const periodIdx = Math.max(0, Number(els.selDutyPeriod.value) || 0);
    const dutyClasses = getFilteredDutyClasses();
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const col = state.gridSpec.columns[dayIdx] || { label: '' };
    const sess = state.gridSpec.sessions[sessIdx] || { key: 'morning', rows: [] };
    const sessLbl = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
    const pLbl = (sess.rows[periodIdx] && sess.rows[periodIdx].label) || String(periodIdx + 1);
    const gLbl = els.selDutyGrade && els.selDutyGrade.value ? ` • Khối ${els.selDutyGrade.value}` : '';

    let teachingCount = 0;
    const rowsHtml = dutyClasses.map((cls, idx) => {
      const entries = getDutyEffectiveClassEntries(cls, sessIdx, periodIdx, dayIdx, adjInfo);
      if (entries.length > 0) teachingCount++;
      const statusTxt = entries.length > 0 ? 'Đang học' : 'Trống tiết';
      const subjTxt = entries.map((e) => e.subject || '').join(' / ');
      const teaTxt = entries.map((e) => (e.teachers || []).join(', ')).join(' / ');
      const roomTxt = entries.map((e) => e.room || '').filter(Boolean).join(', ');
      const noteTxt = entries.map((e) => [e.changeTag, e.changeNote].filter(Boolean).join(': ')).filter(Boolean).join(' / ');
      return `<tr><td style="text-align:center;">${idx + 1}</td><td style="text-align:center;"><strong>${escapeHtmlText(cls.displayName || cls.name)}</strong></td><td style="text-align:center;">${statusTxt}</td><td>${escapeHtmlText(subjTxt)}</td><td>${escapeHtmlText(teaTxt)}</td><td style="text-align:center;">${escapeHtmlText(roomTxt)}</td><td>${escapeHtmlText(noteTxt)}</td></tr>`;
    }).join('');
    const html = `<table class="tbl"><thead><tr><th style="width:40px;">STT</th><th style="width:80px;">Lớp</th><th style="width:90px;">Trạng thái</th><th>Môn học</th><th>Giáo viên đứng lớp</th><th style="width:90px;">Phòng</th><th style="width:150px;">Ghi chú trực ban</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
    await downloadWordHtmlDoc(
      'BẢNG TRỰC BAN / GIÁM THỊ',
      `${col.label} • Buổi ${sessLbl} • Tiết ${pLbl}${gLbl} • Đang học: ${teachingCount}/${dutyClasses.length} lớp${adjInfo && adjInfo.planCount ? ' • Đã đồng bộ Dạy thay / Học bù / Đổi giờ' : ''}`,
      html,
      `Bang Truc Ban T${pLbl}`,
      'landscape'
    );
  }

  function computeAuditData() {
    if (!state.fetData || !state.gridSpec) return null;

    // 1. Check teacher conflicts (same teacher assigned to 2+ distinct activities at the same slot)
    const teacherConflicts = [];
    state.teachersList.forEach((tItem) => {
      const cells = tItem.timetable && tItem.timetable.cells ? tItem.timetable.cells : [];
      state.gridSpec.sessions.forEach((sess, sIdx) => {
        const sLbl = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
        sess.rows.forEach((rDef, rIdx) => {
          state.gridSpec.columns.forEach((col, cIdx) => {
            const entries = (cells[sIdx] && cells[sIdx][rIdx] && cells[sIdx][rIdx][cIdx]) || [];
            if (entries.length > 1) {
              const distinctActs = new Set(entries.map((e) => e.activityId));
              if (distinctActs.size > 1) {
                teacherConflicts.push({
                  teacher: tItem.displayName || tItem.name,
                  slot: `${col.label} • ${sLbl} Tiết ${rDef.label}`,
                  detail: entries.map((e) => `${(e.students || []).join(', ')} (${e.subject})`).join('  VS  ')
                });
              }
            }
          });
        });
      });
    });

    // 2. Teacher gap (tiết thủng), noon rush (5S+1C) & active session stats
    const teacherGaps = [];
    const teacherHeavySchedules = [];
    const teacherNoonRush = [];
    const fmtBriefSlot = (entries) => {
      if (!Array.isArray(entries) || !entries.length) return '';
      const e = entries[0];
      const cls = (Array.isArray(e.students) && e.students.length) ? e.students.join('/') : '';
      const subj = String(e.subject || '').trim();
      return [cls, subj].filter(Boolean).join(' - ') || 'Có tiết';
    };
    state.teachersList.forEach((tItem) => {
      const cells = tItem.timetable && tItem.timetable.cells ? tItem.timetable.cells : [];
      let totalGaps = 0;
      let activeSessions = 0;
      const gapDetails = [];
      const heavyReasons = [];
      const noonRushDays = [];

      state.gridSpec.columns.forEach((col, cIdx) => {
        let dayMorningCnt = 0;
        let dayAfternoonCnt = 0;
        let morningLastEntries = null;
        let afternoonFirstEntries = null;
        state.gridSpec.sessions.forEach((sess, sIdx) => {
          const isAft = sess.key === 'afternoon';
          const sLbl = isAft ? 'Chiều' : 'Sáng';
          const occupiedRows = [];
          sess.rows.forEach((_, rIdx) => {
            const entries = (cells[sIdx] && cells[sIdx][rIdx] && cells[sIdx][rIdx][cIdx]) || [];
            if (entries.length > 0) occupiedRows.push(rIdx);
          });
          if (!isAft && sess.rows.length >= 5) {
            const lastM = (cells[sIdx] && cells[sIdx][4] && cells[sIdx][4][cIdx]) || [];
            if (lastM.length > 0) morningLastEntries = lastM;
          }
          if (isAft && sess.rows.length >= 1) {
            const firstA = (cells[sIdx] && cells[sIdx][0] && cells[sIdx][0][cIdx]) || [];
            if (firstA.length > 0) afternoonFirstEntries = firstA;
          }
          if (isAft) dayAfternoonCnt = occupiedRows.length;
          else dayMorningCnt = occupiedRows.length;
          if (occupiedRows.length >= 5) {
            heavyReasons.push(`${col.label} (${sLbl}: ${occupiedRows.length} tiết)`);
          }
          if (occupiedRows.length > 0) {
            activeSessions++;
            const minR = occupiedRows[0];
            const maxR = occupiedRows[occupiedRows.length - 1];
            const gapsHere = [];
            let consecGap = 0;
            let maxConsecGap = 0;
            for (let ri = minR + 1; ri < maxR; ri++) {
              if (!occupiedRows.includes(ri)) {
                gapsHere.push(`T${sess.rows[ri].label}`);
                consecGap++;
                if (consecGap > maxConsecGap) maxConsecGap = consecGap;
              } else {
                consecGap = 0;
              }
            }
            if (gapsHere.length > 0) {
              totalGaps += gapsHere.length;
              gapDetails.push(`${col.label} (${sLbl}: trống ${gapsHere.join(', ')})`);
            }
            if (maxConsecGap >= 2) {
              heavyReasons.push(`${col.label} (${sLbl}: thủng ${maxConsecGap} tiết liên tiếp)`);
            }
          }
        });
        if (morningLastEntries && afternoonFirstEntries) {
          noonRushDays.push(`${col.label} (Sáng T5: ${fmtBriefSlot(morningLastEntries)} → Chiều T1: ${fmtBriefSlot(afternoonFirstEntries)})`);
        }
        if (dayMorningCnt > 0 && dayAfternoonCnt > 0) {
          heavyReasons.push(`${col.label} (dạy cả Sáng ${dayMorningCnt}T & Chiều ${dayAfternoonCnt}T)`);
        }
      });

      if (noonRushDays.length > 0) {
        teacherNoonRush.push({
          teacher: tItem.displayName || tItem.name,
          totalPeriods: tItem.totalPeriods || 0,
          count: noonRushDays.length,
          days: noonRushDays
        });
      }

      if (heavyReasons.length > 0) {
        teacherHeavySchedules.push({
          teacher: tItem.displayName || tItem.name,
          totalPeriods: tItem.totalPeriods || 0,
          reasons: heavyReasons
        });
      }

      teacherGaps.push({
        teacher: tItem.displayName || tItem.name,
        totalPeriods: tItem.totalPeriods || 0,
        activeSessions,
        totalGaps,
        gapDetails
      });
    });
    teacherGaps.sort((a, b) => (b.totalGaps - a.totalGaps) || (b.totalPeriods - a.totalPeriods));
    teacherNoonRush.sort((a, b) => (b.count - a.count) || (b.totalPeriods - a.totalPeriods));

    // 3. Class period count anomalies (compare against median)
    const classCounts = state.classesList.map((c) => c.totalPeriods || 0).sort((a, b) => a - b);
    const medianClassPeriods = classCounts.length ? classCounts[Math.floor(classCounts.length / 2)] : 0;
    const unusualClasses = state.classesList
      .filter((c) => Math.abs((c.totalPeriods || 0) - medianClassPeriods) >= 3 || (c.totalPeriods || 0) === 0)
      .map((c) => ({ name: c.displayName || c.name, total: c.totalPeriods || 0 }));

    // 4. Missing Zalo phone contacts
    const missingZaloClasses = [];
    const missingZaloTeachers = [];
    if (window.SenderAssistant && typeof window.SenderAssistant.getContact === 'function') {
      state.classesList.forEach((c) => {
        const ct = window.SenderAssistant.getContact('class', c.name);
        if (!ct || !String(ct.zalo || '').trim()) missingZaloClasses.push(c.displayName || c.name);
      });
      state.teachersList.forEach((t) => {
        const ct = window.SenderAssistant.getContact('teacher', t.name);
        if (!ct || !String(ct.zalo || '').trim()) missingZaloTeachers.push(t.displayName || t.name);
      });
    }

    return {
      teacherConflicts,
      teacherGaps,
      teacherHeavySchedules,
      teacherNoonRush,
      medianClassPeriods,
      unusualClasses,
      missingZaloClasses,
      missingZaloTeachers
    };
  }

  function syncGroupTeacherUI() {
    if (!els.groupTeachersChips) return;
    const selected = [];
    els.groupTeachersChips.querySelectorAll('.group-tea-row').forEach((row) => {
      const cb = row.querySelector('input[type="checkbox"]');
      const checked = !!(cb && cb.checked);
      row.classList.toggle('is-checked', checked);
      if (checked && cb) {
        selected.push({ name: cb.dataset.tea, label: cb.dataset.label || cb.dataset.tea });
      }
    });
    if (els.groupTeacherDropdownLabel) {
      els.groupTeacherDropdownLabel.textContent = selected.length
        ? `📋 Đã chọn ${selected.length} GV`
        : '📋 Chọn danh sách GV (0 GV)';
    }
    if (els.groupSelectedTags) {
      if (!selected.length) {
        els.groupSelectedTags.innerHTML = '';
        els.groupSelectedTags.style.display = 'none';
      } else {
        els.groupSelectedTags.style.display = 'flex';
        els.groupSelectedTags.innerHTML = selected
          .map((s) => `<span class="group-selected-tag">${escapeHtmlText(s.label)} <button type="button" data-remove-tea="${escapeHtmlText(s.name)}" title="Bỏ chọn">×</button></span>`)
          .join('');
        els.groupSelectedTags.querySelectorAll('button[data-remove-tea]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const cb = els.groupTeachersChips.querySelector(`input[data-tea="${CSS.escape(btn.dataset.removeTea)}"]`);
            if (cb) {
              cb.checked = false;
              syncGroupTeacherUI();
            }
          });
        });
      }
    }
    renderGroupFreeResult();
  }

  function populateGroupFreeFilters() {
    if (!state.gridSpec || !els.selGroupSubject || !els.groupTeachersChips) return;
    const prevVal = els.selGroupSubject.value;
    const allSubjs = new Set();
    state.teachersList.forEach((t) => getTeacherSubjectsSet(t).forEach((s) => allSubjs.add(s)));
    const sortedSubjs = Array.from(allSubjs).sort((a, b) => a.localeCompare(b, 'vi'));
    const depts = window.ToChuyenMon && window.ToChuyenMon.getDepartments ? window.ToChuyenMon.getDepartments() : [];
    const userGrps = loadUserDefinedGroups();
    const userGrpHtml = userGrps.length
      ? `<optgroup label="Nhóm tự đặt">${userGrps.map((g) => `<option value="custom:${escapeHtmlText(g.id)}">⭐ ${escapeHtmlText(g.name)}</option>`).join('')}</optgroup>`
      : '';
    const specialHtml = '<optgroup label="Nhóm đặc thù"><option value="gvcn:hdtnhn">🎓 Nhóm GVCN (dạy môn HĐTNHN)</option></optgroup>';
    const deptHtml = depts.length
      ? `<optgroup label="Tổ chuyên môn">${depts.map((d) => `<option value="dept:${escapeHtmlText(d.name)}">🏢 Tổ: ${escapeHtmlText(d.name)}</option>`).join('')}</optgroup>`
      : '';
    const subjHtml = sortedSubjs.length
      ? `<optgroup label="Theo môn học">${sortedSubjs.map((s) => `<option value="subj:${escapeHtmlText(s)}">${escapeHtmlText(s)}</option>`).join('')}</optgroup>`
      : '';
    els.selGroupSubject.innerHTML =
      '<option value="">-- Chọn theo môn / tổ --</option>' + userGrpHtml + specialHtml + deptHtml + subjHtml;
    if (prevVal) {
      const hasOpt = Array.from(els.selGroupSubject.options).some((o) => o.value === prevVal);
      if (hasOpt) els.selGroupSubject.value = prevVal;
    }

    const prevChecked = new Set(
      Array.from(els.groupTeachersChips.querySelectorAll('input[type="checkbox"]:checked')).map((c) => c.dataset.tea)
    );
    els.groupTeachersChips.innerHTML = state.teachersList
      .map((t) => {
        const chk = prevChecked.has(t.name) ? 'checked' : '';
        const disp = t.displayName || t.name;
        const subjs = Array.from(getTeacherSubjectsSet(t)).join(', ');
        const rec = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
          ? window.ToChuyenMon.findStaffForTeacher(t.name, disp, getTeacherSubjectsSet(t))
          : null;
        const deptName = rec && rec.dept ? rec.dept : '';
        const meta = [subjs, deptName].filter(Boolean).join(' • ');
        const searchStr = `${disp} ${t.name} ${subjs} ${deptName}`.toLowerCase();
        return `<label class="group-tea-row${chk ? ' is-checked' : ''}" data-search="${escapeHtmlText(searchStr)}">
          <span class="group-tea-row-left">
            <input type="checkbox" data-tea="${escapeHtmlText(t.name)}" data-label="${escapeHtmlText(disp)}" ${chk} style="accent-color:#059669;" />
            <span style="white-space:nowrap;">${escapeHtmlText(disp)}</span>
          </span>
          ${meta ? `<span class="group-tea-row-meta" title="${escapeHtmlText(meta)}">${escapeHtmlText(meta)}</span>` : ''}
        </label>`;
      })
      .join('');
    els.groupTeachersChips.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', syncGroupTeacherUI);
    });
    syncGroupTeacherUI();
  }

  let groupFreeShowAllSessions = false;
  const groupFreeExpandedKeys = new Set();

  function getTeacherEffectiveCells(t, adjInfo) {
    if (adjInfo && adjInfo.teacherCellsMap && t && adjInfo.teacherCellsMap.has(t.name)) {
      return adjInfo.teacherCellsMap.get(t.name);
    }
    return (t && t.timetable && t.timetable.cells) || [];
  }

  function computeGroupFreeData() {
    if (!state.gridSpec || !els.groupTeachersChips) return null;
    const selectedNames = Array.from(els.groupTeachersChips.querySelectorAll('input[type="checkbox"]:checked')).map((c) => c.dataset.tea);
    const selectedTeachers = state.teachersList.filter((t) => selectedNames.includes(t.name));
    if (!selectedTeachers.length) return { selectedTeachers: [], wholeSessions: [], commonSlots: [], allSessions: [] };

    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const wholeSessions = [];
    const commonSlots = [];
    const allSessions = [];
    state.gridSpec.columns.forEach((col, colIdx) => {
      state.gridSpec.sessions.forEach((sess, sessIdx) => {
        const sessLabel = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
        const rows = sess.rows || [];
        let allFreeWholeSess = true;
        const freePeriodLabels = [];
        rows.forEach((rowSpec, rowIdx) => {
          const anyBusy = selectedTeachers.some((t) => {
            if (adjInfo && adjInfo.absentAllSlots && adjInfo.absentAllSlots.has(`${t.name}||${colIdx}||${sessIdx}`)) return true;
            const tCells = getTeacherEffectiveCells(t, adjInfo);
            const cells = tCells[sessIdx] && tCells[sessIdx][rowIdx];
            return cells && cells[colIdx] && cells[colIdx].length > 0;
          });
          if (anyBusy) {
            allFreeWholeSess = false;
          } else {
            freePeriodLabels.push(rowSpec.label || `Tiết ${rowIdx + 1}`);
          }
        });
        const busyTeachers = [];
        const freeTeachers = [];
        selectedTeachers.forEach((t) => {
          const isAbsent = Boolean(adjInfo && adjInfo.absentAllSlots && adjInfo.absentAllSlots.has(`${t.name}||${colIdx}||${sessIdx}`));
          const tCells = getTeacherEffectiveCells(t, adjInfo);
          const tPeriods = [];
          rows.forEach((rowSpec, rowIdx) => {
            const cells = tCells[sessIdx] && tCells[sessIdx][rowIdx];
            if (cells && cells[colIdx] && cells[colIdx].length > 0) {
              tPeriods.push(rowSpec.label || `Tiết ${rowIdx + 1}`);
            }
          });
          const disp = t.displayName || t.name;
          if (isAbsent) {
            busyTeachers.push({ name: t.name, displayName: disp, periods: ['Báo nghỉ'] });
          } else if (tPeriods.length > 0) {
            busyTeachers.push({ name: t.name, displayName: disp, periods: tPeriods });
          } else {
            freeTeachers.push({ name: t.name, displayName: disp });
          }
        });
        const slotKey = `${colIdx}_${sessIdx}`;
        const slotObj = { key: slotKey, day: col.label, session: sessLabel, periods: freePeriodLabels, busyTeachers, freeTeachers };
        allSessions.push(slotObj);
        if (allFreeWholeSess && rows.length > 0) {
          wholeSessions.push(slotObj);
        }
        if (freePeriodLabels.length > 0) {
          commonSlots.push(slotObj);
        }
      });
    });
    return { selectedTeachers, wholeSessions, commonSlots, allSessions };
  }

  function renderGroupFreeResult() {
    if (!els.groupFreeResultContainer) return;
    const data = computeGroupFreeData();
    if (!data || !data.selectedTeachers.length) {
      els.groupFreeResultContainer.innerHTML = '<div style="padding:10px;font-size:12.5px;color:#64748b;">Hãy chọn 1 môn rồi bấm <strong>✓ Chọn cả nhóm môn</strong> hoặc tích chọn các GV cần họp/dự giờ.</div>';
      return;
    }
    const wholeHtml = data.wholeSessions.length
      ? data.wholeSessions.map((w) => `<button type="button" class="group-whole-chip" data-key="${escapeHtmlText(w.key)}" style="border:1px solid #86efac;cursor:pointer;display:inline-block;padding:4px 10px;border-radius:999px;background:#dcfce7;color:#166534;font-weight:700;font-size:12px;" title="Bấm để xem chi tiết GV buổi này">✓ ${escapeHtmlText(w.day)} — Buổi ${escapeHtmlText(w.session)} (Trống cả buổi)</button>`).join(' ')
      : '<span style="font-size:12px;color:#64748b;">Không có buổi nào cả nhóm trống hoàn toàn.</span>';

    const listToShow = groupFreeShowAllSessions ? data.allSessions : data.commonSlots;
    const tableRows = listToShow.length
      ? listToShow.map((r) => {
          const isOpen = groupFreeExpandedKeys.has(r.key);
          const periodTxt = r.periods.length
            ? `<span style="color:#047857;font-weight:700;">${escapeHtmlText(r.periods.join(', '))}</span>`
            : '<span style="color:#94a3b8;font-style:italic;">Không có tiết trống chung</span>';
          const statusHtml = `<span style="display:inline-flex;gap:5px;flex-wrap:wrap;align-items:center;">
            <span style="padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;background:#dcfce7;color:#166534;">🟢 ${r.freeTeachers.length} rảnh</span>
            <span style="padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;background:${r.busyTeachers.length ? '#fee2e2;color:#b91c1c' : '#f1f5f9;color:#64748b'};">🔴 ${r.busyTeachers.length} có tiết</span>
          </span>`;
          const mainRow = `<tr class="group-free-row" data-key="${escapeHtmlText(r.key)}" style="cursor:pointer;${isOpen ? 'background:#f0fdf4;' : ''}" title="Bấm để xem chi tiết GV nào có tiết / không có tiết buổi này">
            <td style="font-weight:700;">${escapeHtmlText(r.day)}</td>
            <td>${escapeHtmlText(r.session)}</td>
            <td>${periodTxt}</td>
            <td style="text-align:center;white-space:nowrap;">${statusHtml}</td>
            <td style="text-align:center;white-space:nowrap;">
              <button type="button" class="btn btn-sm btn-soft group-free-detail-btn" data-key="${escapeHtmlText(r.key)}" style="padding:2px 8px;font-size:11.5px;font-weight:700;color:#0f766e;border-color:#99f6e4;background:${isOpen ? '#ccfbf1' : '#f0fdfa'};">${isOpen ? '▾ Ẩn' : '▸ Chi tiết'}</button>
            </td>
          </tr>`;
          if (!isOpen) return mainRow;
          const freeListHtml = r.freeTeachers.length
            ? r.freeTeachers.map((t) => `<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#dcfce7;color:#166534;font-size:11.5px;font-weight:600;border:1px solid #bbf7d0;">${escapeHtmlText(t.displayName)}</span>`).join(' ')
            : '<span style="font-size:12px;color:#64748b;font-style:italic;">Không có GV nào trống cả buổi này.</span>';
          const busyListHtml = r.busyTeachers.length
            ? r.busyTeachers.map((t) => `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:#fef2f2;color:#991b1b;font-size:11.5px;font-weight:600;border:1px solid #fecaca;"><span>${escapeHtmlText(t.displayName)}</span><strong style="background:#fee2e2;color:#b91c1c;padding:0 5px;border-radius:999px;font-size:10.5px;">T: ${escapeHtmlText(t.periods.join(', '))}</strong></span>`).join(' ')
            : '<span style="font-size:12px;color:#15803d;font-weight:600;">✓ Tất cả GV trong nhóm đều không có tiết buổi này.</span>';
          const detailRow = `<tr class="group-free-detail-row" style="background:#f8fafc;">
            <td colspan="5" style="padding:10px 12px;">
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
                <div style="background:#fff;border:1px solid #bbf7d0;border-radius:8px;padding:8px 10px;">
                  <div style="font-size:12px;font-weight:700;color:#166534;margin-bottom:6px;">🟢 Không có tiết buổi này (${r.freeTeachers.length} GV)</div>
                  <div style="display:flex;flex-wrap:wrap;gap:5px;">${freeListHtml}</div>
                </div>
                <div style="background:#fff;border:1px solid #fecaca;border-radius:8px;padding:8px 10px;">
                  <div style="font-size:12px;font-weight:700;color:#b91c1c;margin-bottom:6px;">🔴 Có tiết buổi này (${r.busyTeachers.length} GV)</div>
                  <div style="display:flex;flex-wrap:wrap;gap:5px;">${busyListHtml}</div>
                </div>
              </div>
            </td>
          </tr>`;
          return mainRow + detailRow;
        }).join('')
      : '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:12px;">Không có tiết nào cả nhóm cùng không có tiết. Tích <strong>Hiện tất cả buổi</strong> ở trên để xem chi tiết từng GV.</td></tr>';

    els.groupFreeResultContainer.innerHTML = `
      <div style="margin-bottom:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;">
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
          <span style="font-size:12.5px;font-weight:700;color:#0f172a;">Nhóm đang chọn (${data.selectedTeachers.length} GV):</span>
          ${wholeHtml}
        </div>
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#0f766e;cursor:pointer;background:#f0fdfa;border:1px solid #99f6e4;padding:3px 9px;border-radius:999px;">
          <input type="checkbox" id="chkGroupFreeShowAll" ${groupFreeShowAllSessions ? 'checked' : ''} style="accent-color:#0f766e;" />
          Hiện tất cả buổi (${data.allSessions.length})
        </label>
      </div>
      <table class="free-table">
        <thead><tr><th style="width:120px;">Thứ</th><th style="width:84px;">Buổi</th><th>Các tiết cả nhóm cùng không có tiết</th><th style="width:165px;text-align:center;">Tình trạng GV</th><th style="width:94px;text-align:center;">Chi tiết</th></tr></thead>
        <tbody>${tableRows}</tbody>
      </table>
    `;
    const chkAll = document.getElementById('chkGroupFreeShowAll');
    if (chkAll) {
      chkAll.addEventListener('change', () => {
        groupFreeShowAllSessions = chkAll.checked;
        renderGroupFreeResult();
      });
    }
    const toggleKey = (key) => {
      if (!key) return;
      if (groupFreeExpandedKeys.has(key)) groupFreeExpandedKeys.delete(key);
      else groupFreeExpandedKeys.add(key);
      renderGroupFreeResult();
    };
    els.groupFreeResultContainer.querySelectorAll('.group-free-row').forEach((tr) => {
      tr.addEventListener('click', (e) => {
        if (e.target && e.target.closest('.group-free-detail-btn')) return;
        toggleKey(tr.dataset.key);
      });
    });
    els.groupFreeResultContainer.querySelectorAll('.group-free-detail-btn').forEach((btn) => {
      btn.addEventListener('click', () => toggleKey(btn.dataset.key));
    });
    els.groupFreeResultContainer.querySelectorAll('.group-whole-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.key;
        if (!k) return;
        groupFreeExpandedKeys.add(k);
        renderGroupFreeResult();
      });
    });
  }

  async function exportGroupFreeExcel() {
    const data = computeGroupFreeData();
    if (!data || !data.selectedTeachers.length || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) {
      showToast('Hãy chọn ít nhất 1 GV trong nhóm trước khi xuất!');
      return;
    }
    const listToExport = groupFreeShowAllSessions ? data.allSessions : data.commonSlots;
    const rows = [
      ['LỊCH GIỜ TRỐNG CHUNG CỦA NHÓM / TỔ CHUYÊN MÔN'],
      [`Số GV trong nhóm: ${data.selectedTeachers.length} (${data.selectedTeachers.map((t) => t.displayName || t.name).join(', ')})`],
      ['Thứ', 'Buổi', 'Các tiết cả nhóm cùng không có tiết', 'GV không có tiết buổi này', 'GV có tiết (tiết nào)']
    ];
    listToExport.forEach((r) => {
      const freeTxt = r.freeTeachers.length ? `${r.freeTeachers.length} GV: ${r.freeTeachers.map((t) => t.displayName).join(', ')}` : '0 GV';
      const busyTxt = r.busyTeachers.length ? `${r.busyTeachers.length} GV: ${r.busyTeachers.map((t) => `${t.displayName} (T${t.periods.join(',')})`).join(', ')}` : '0 GV';
      rows.push([r.day, r.session, r.periods.length ? r.periods.join(', ') : 'Không có', freeTxt, busyTxt]);
    });
    const wb = window.ExcelTkbImporter.createWorkbook([
      { name: 'Gio_Trong_Chung', rows, opts: { styled: true, headerRowIdx: 2, colWidths: [14, 10, 26, 36, 44] } }
    ]);
    await window.ZipExporter.triggerBlobDownload(wb, `Gio-Trong-Chung-Nhom${getEffectiveDateSuffix()}.xlsx`);
  }

  async function exportGroupFreeWord() {
    const data = computeGroupFreeData();
    if (!data || !data.selectedTeachers.length) {
      showToast('Hãy chọn ít nhất 1 GV trong nhóm trước khi xuất!');
      return;
    }
    const listToExport = groupFreeShowAllSessions ? data.allSessions : data.commonSlots;
    const subTitle = `Số GV trong nhóm: ${data.selectedTeachers.length} (${data.selectedTeachers.map((t) => t.displayName || t.name).join(', ')})`;
    const bodyHtml = listToExport.length
      ? `<table class="tbl"><thead><tr><th style="width:5%;">STT</th><th style="width:11%;">Thứ</th><th style="width:8%;">Buổi</th><th style="width:16%;">Tiết cả nhóm rảnh</th><th style="width:28%;">GV không có tiết</th><th style="width:32%;">GV có tiết (tiết nào)</th></tr></thead><tbody>${listToExport.map((r, i) => {
          const freeTxt = r.freeTeachers.length ? r.freeTeachers.map((t) => t.displayName).join(', ') : '—';
          const busyTxt = r.busyTeachers.length ? r.busyTeachers.map((t) => `${t.displayName} (T${t.periods.join(',')})`).join(', ') : '—';
          return `<tr><td style="text-align:center;">${i + 1}</td><td><strong>${escapeHtmlText(r.day)}</strong></td><td style="text-align:center;">${escapeHtmlText(r.session)}</td><td>${escapeHtmlText(r.periods.length ? r.periods.join(', ') : 'Không có')}</td><td>${escapeHtmlText(freeTxt)}</td><td>${escapeHtmlText(busyTxt)}</td></tr>`;
        }).join('')}</tbody></table>`
      : '<p><em>Không tìm thấy tiết nào tất cả thành viên cùng rảnh.</em></p>';
    await downloadWordHtmlDoc('LỊCH GIỜ TRỐNG CHUNG CỦA NHÓM / TỔ CHUYÊN MÔN', subTitle, bodyHtml, 'Gio-Trong-Chung-Nhom', 'landscape');
  }

  function getRoleQuotas() {
    const readVal = (el, key, def) => {
      let v = el ? Number(el.value) : NaN;
      if (!Number.isFinite(v) || v < 0) {
        try {
          const saved = JSON.parse(localStorage.getItem('fet_role_quotas_v1') || '{}');
          if (saved && Number.isFinite(Number(saved[key]))) v = Number(saved[key]);
        } catch (_) {}
      }
      return Number.isFinite(v) && v >= 0 ? v : def;
    };
    return {
      gv: Math.max(1, readVal(els.inpTeacherQuota, 'gv', 17)),
      ttcm: readVal(els.inpQuotaTtcm, 'ttcm', 14),
      tpcm: readVal(els.inpQuotaTpcm, 'tpcm', 15),
      pht: readVal(els.inpQuotaPht, 'pht', 4),
      ht: readVal(els.inpQuotaHt, 'ht', 2)
    };
  }

  function loadTeacherDeductions() {
    try {
      const obj = JSON.parse(localStorage.getItem('fet_teacher_deductions_v1') || '{}');
      return obj && typeof obj === 'object' ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function saveTeacherDeduction(teacherKey, val) {
    const map = loadTeacherDeductions();
    const num = Math.max(0, Math.min(30, Number(val) || 0));
    if (num === 0) delete map[teacherKey];
    else map[teacherKey] = num;
    try { localStorage.setItem('fet_teacher_deductions_v1', JSON.stringify(map)); } catch (_) {}
    return map;
  }

  function getTeacherBaseQuota(role, roleQuotas) {
    const r = String(role || '').toLowerCase();
    if (!r) return roleQuotas.gv;
    if (r.includes('phó hiệu trưởng') || r.includes('pht')) return roleQuotas.pht;
    if (r.includes('hiệu trưởng') || r === 'ht') return roleQuotas.ht;
    if (r.includes('tổ trưởng') || r.includes('ttcm')) return roleQuotas.ttcm;
    if (r.includes('tổ phó') || r.includes('tpcm')) return roleQuotas.tpcm;
    return roleQuotas.gv;
  }

  function computeTeachingLoadRows() {
    if (!state.fetData || !state.gridSpec) return [];
    const audit = computeAuditData();
    const gapMap = new Map();
    if (audit && Array.isArray(audit.teacherGaps)) {
      audit.teacherGaps.forEach((g) => gapMap.set(g.teacher, g.totalGaps));
    }
    const roleQuotas = getRoleQuotas();
    const deductionsMap = loadTeacherDeductions();
    return state.teachersList.map((t) => {
      const tt = t.timetable || {};
      const classesSet = new Set();
      const subjsSet = getTeacherSubjectsSet(t);
      let morning = 0;
      let afternoon = 0;
      let sessionsGoToSchool = 0;
      state.gridSpec.columns.forEach((col, colIdx) => {
        state.gridSpec.sessions.forEach((sess, sessIdx) => {
          let hasAnyInSess = false;
          (sess.rows || []).forEach((_, rowIdx) => {
            const items = (tt.cells && tt.cells[sessIdx] && tt.cells[sessIdx][rowIdx] && tt.cells[sessIdx][rowIdx][colIdx]) || [];
            if (items.length > 0) {
              hasAnyInSess = true;
              if (sess.key === 'afternoon') afternoon++;
              else morning++;
              items.forEach((it) => {
                (it.students || []).forEach((s) => classesSet.add(s));
              });
            }
          });
          if (hasAnyInSess) sessionsGoToSchool++;
        });
      });
      const total = morning + afternoon;
      const dispName = t.displayName || t.name;
      const gaps = gapMap.get(dispName) || gapMap.get(t.name) || 0;
      const staffRec = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
        ? window.ToChuyenMon.findStaffForTeacher(t.name, dispName, subjsSet)
        : null;
      const role = staffRec ? staffRec.role : '';
      const baseQuota = getTeacherBaseQuota(role, roleQuotas);
      const deduction = Math.max(0, Number(deductionsMap[t.name] ?? deductionsMap[dispName] ?? 0) || 0);
      const effectiveQuota = Math.max(0, baseQuota - deduction);
      return {
        name: dispName,
        rawName: t.name,
        dept: staffRec ? staffRec.dept : '',
        role,
        subjects: Array.from(subjsSet).join(', '),
        classes: Array.from(classesSet).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })).join(', '),
        morning,
        afternoon,
        total,
        sessionsGoToSchool,
        gaps,
        baseQuota,
        deduction,
        effectiveQuota,
        diffQuota: total - effectiveQuota
      };
    });
  }

  function getSubstituteLoadMap() {
    const map = {};
    try {
      const hist = JSON.parse(localStorage.getItem('tkb_tool_history_v1') || '[]');
      if (!Array.isArray(hist)) return map;
      hist.forEach((batch) => {
        (batch && Array.isArray(batch.items) ? batch.items : []).forEach((it) => {
          const m = (it && it.meta) || {};
          if (m.toTeacher) {
            const k = String(m.toTeacher).trim();
            map[k] = (map[k] || 0) + 1;
          }
          if (m.extraSub && m.extraSub.teacher) {
            const k2 = String(m.extraSub.teacher).trim();
            map[k2] = (map[k2] || 0) + 1;
          }
        });
      });
    } catch (_) {}
    return map;
  }

  function renderDeptLoadSummary(rows) {
    const box = document.getElementById('deptLoadSummaryBox');
    if (!box) return;
    if (!rows || !rows.length) {
      box.innerHTML = '';
      return;
    }
    const map = new Map();
    rows.forEach((r) => {
      const dept = r.dept || 'Chưa phân tổ';
      if (!map.has(dept)) map.set(dept, { dept, count: 0, totalPeriods: 0, overCnt: 0, underCnt: 0, sumDiff: 0 });
      const o = map.get(dept);
      o.count++;
      o.totalPeriods += r.total;
      o.sumDiff += r.diffQuota;
      if (r.diffQuota > 0) o.overCnt++;
      else if (r.diffQuota < 0) o.underCnt++;
    });
    const list = Array.from(map.values()).sort((a, b) => a.dept.localeCompare(b.dept, 'vi'));
    box.innerHTML = `
      <details style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:8px 12px;">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:#1e3a8a;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;list-style:none;">
          <span>📊 Tổng hợp Tải giảng dạy theo Tổ chuyên môn (${list.length} tổ • ${rows.length} GV) ▾</span>
          <button type="button" class="btn btn-sm btn-soft" id="btnExportDeptLoadSummary" style="font-size:11.5px;padding:3px 9px;border-color:#6ee7b7;color:#065f46;background:#ecfdf5;font-weight:700;">📊 Xuất Excel theo Tổ</button>
        </summary>
        <div style="overflow-x:auto;margin-top:8px;">
          <table class="free-table" style="margin:0;">
            <thead><tr><th style="width:40px;">STT</th><th>Tổ chuyên môn</th><th style="width:70px;text-align:center;">Số GV</th><th style="width:85px;text-align:center;">Tổng tiết</th><th style="width:85px;text-align:center;">TB tiết/GV</th><th style="width:85px;text-align:center;">GV vượt ĐM</th><th style="width:85px;text-align:center;">GV thiếu ĐM</th><th style="width:95px;text-align:center;">Tổng lệch ĐM</th></tr></thead>
            <tbody>
              ${list.map((d, i) => `
                <tr>
                  <td style="text-align:center;">${i + 1}</td>
                  <td><strong>${escapeHtmlText(d.dept)}</strong></td>
                  <td style="text-align:center;font-weight:700;">${d.count}</td>
                  <td style="text-align:center;font-weight:700;color:#1e3a8a;">${d.totalPeriods}</td>
                  <td style="text-align:center;font-weight:700;">${(d.totalPeriods / d.count).toFixed(1)}</td>
                  <td style="text-align:center;color:${d.overCnt ? '#dc2626' : '#64748b'};font-weight:700;">${d.overCnt}</td>
                  <td style="text-align:center;color:${d.underCnt ? '#2563eb' : '#64748b'};font-weight:700;">${d.underCnt}</td>
                  <td style="text-align:center;font-weight:700;color:${d.sumDiff > 0 ? '#dc2626' : (d.sumDiff < 0 ? '#2563eb' : '#059669')};">${d.sumDiff > 0 ? '+' + d.sumDiff : d.sumDiff}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </details>
    `;
    const btnExpDept = document.getElementById('btnExportDeptLoadSummary');
    if (btnExpDept) {
      btnExpDept.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
        const sRows = [
          ['BẢNG TỔNG HỢP TẢI GIẢNG DẠY THEO TỔ CHUYÊN MÔN'],
          [`Ngày xuất: ${new Date().toLocaleDateString('vi-VN')} • Tổng: ${list.length} tổ • ${rows.length} GV`],
          ['STT', 'Tổ chuyên môn', 'Số GV', 'Tổng tiết/tuần', 'TB tiết/GV', 'Số GV vượt ĐM', 'Số GV thiếu ĐM', 'Tổng lệch ĐM']
        ];
        list.forEach((d, i) => sRows.push([i + 1, d.dept, d.count, d.totalPeriods, +(d.totalPeriods / d.count).toFixed(1), d.overCnt, d.underCnt, d.sumDiff]));
        const wb = window.ExcelTkbImporter.createWorkbook([
          { name: 'Tong_Hop_Theo_To', rows: sRows, opts: { styled: true, headerRowIdx: 2, colWidths: [6, 28, 10, 15, 13, 15, 15, 15] } }
        ]);
        await window.ZipExporter.triggerBlobDownload(wb, `TongHop-TaiGiangDay-TheoTo${getEffectiveDateSuffix()}.xlsx`);
      });
    }
  }

  const QUICK_NOTES_KEY = 'fet_quick_notes_v1';

  function loadQuickNotes() {
    try {
      const arr = JSON.parse(localStorage.getItem(QUICK_NOTES_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveQuickNotes(list) {
    try { localStorage.setItem(QUICK_NOTES_KEY, JSON.stringify(list || [])); } catch (_) {}
    updateQuickNotesBadge();
    if (window.TodaySummary && typeof window.TodaySummary.refreshHomeCard === 'function') {
      window.TodaySummary.refreshHomeCard();
    }
  }

  function updateQuickNotesBadge() {
    const btn = document.getElementById('btnQuickNotes');
    if (!btn) return;
    const pending = loadQuickNotes().filter((n) => !n.done).length;
    btn.textContent = pending > 0 ? `📌 Ghi chú (${pending})` : '📌 Ghi chú';
  }

  function openQuickNotesModal() {
    const old = document.getElementById('quickNotesBackdrop');
    if (old) old.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'quickNotesBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:16px;';
    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(580px,96vw);max-height:86vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.3);">
        <div style="padding:12px 16px;background:linear-gradient(90deg,#b45309,#d97706);color:#fff;display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:14.5px;">📌 Sổ Ghi chú &amp; Nhắc việc Giáo vụ</strong>
          <button type="button" id="btnCloseQuickNotes" style="background:transparent;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div style="padding:12px 16px;display:flex;flex-direction:column;gap:10px;overflow-y:auto;">
          <div style="display:flex;gap:6px;">
            <input type="text" id="inpNewQuickNote" placeholder="Nhập việc cần nhớ (vd: T4 tiết 3 lớp 10A2 học phòng Tin 2)..." style="flex:1;padding:7px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:12.5px;" />
            <button type="button" class="btn btn-sm btn-primary" id="btnAddQuickNote" style="background:#d97706;border-color:#d97706;font-weight:700;white-space:nowrap;">+ Thêm</button>
          </div>
          <div id="quickNotesListBox" style="display:flex;flex-direction:column;gap:6px;max-height:52vh;overflow-y:auto;"></div>
        </div>
        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
          <button type="button" class="btn btn-sm btn-soft" id="btnClearDoneNotes" style="color:#b91c1c;font-size:11.5px;">🗑 Xóa mục đã xong</button>
          <button type="button" class="btn btn-sm btn-soft" id="btnCancelQuickNotes">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const renderList = () => {
      const box = document.getElementById('quickNotesListBox');
      if (!box) return;
      const list = loadQuickNotes();
      if (!list.length) {
        box.innerHTML = '<div style="padding:18px;text-align:center;color:#64748b;font-size:12.5px;border:1px dashed #cbd5e1;border-radius:8px;">Chưa có ghi chú nào. Nhập nội dung ở trên rồi bấm + Thêm.</div>';
        return;
      }
      box.innerHTML = list.map((item) => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid ${item.done ? '#e2e8f0' : '#fcd34d'};background:${item.done ? '#f8fafc' : '#fffbeb'};border-radius:8px;">
          <label style="display:flex;align-items:flex-start;gap:7px;flex:1;cursor:pointer;font-size:12.5px;color:${item.done ? '#94a3b8' : '#0f172a'};text-decoration:${item.done ? 'line-through' : 'none'};">
            <input type="checkbox" class="js-qnote-chk" data-id="${escapeHtmlText(item.id)}" ${item.done ? 'checked' : ''} style="margin-top:2px;accent-color:#059669;" />
            <span>${escapeHtmlText(item.text)} <span style="font-size:10.5px;color:#64748b;">(${escapeHtmlText(item.createdAt || '')})</span></span>
          </label>
          <button type="button" class="btn btn-sm btn-ghost js-qnote-del" data-id="${escapeHtmlText(item.id)}" style="color:#dc2626;padding:2px 6px;">✕</button>
        </div>
      `).join('');
      box.querySelectorAll('.js-qnote-chk').forEach((cb) => {
        cb.addEventListener('change', () => {
          const cur = loadQuickNotes();
          const it = cur.find((x) => x.id === cb.dataset.id);
          if (it) it.done = cb.checked;
          saveQuickNotes(cur);
          renderList();
        });
      });
      box.querySelectorAll('.js-qnote-del').forEach((btn) => {
        btn.addEventListener('click', () => {
          saveQuickNotes(loadQuickNotes().filter((x) => x.id !== btn.dataset.id));
          renderList();
        });
      });
    };

    const addNote = () => {
      const inp = document.getElementById('inpNewQuickNote');
      const txt = inp ? inp.value.trim() : '';
      if (!txt) return;
      const cur = loadQuickNotes();
      cur.unshift({ id: 'qn_' + Date.now(), text: txt, done: false, createdAt: new Date().toLocaleDateString('vi-VN') });
      saveQuickNotes(cur);
      inp.value = '';
      renderList();
    };

    renderList();
    document.getElementById('btnAddQuickNote')?.addEventListener('click', addNote);
    document.getElementById('inpNewQuickNote')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addNote(); });
    document.getElementById('btnClearDoneNotes')?.addEventListener('click', () => {
      saveQuickNotes(loadQuickNotes().filter((x) => !x.done));
      renderList();
    });
    const close = () => backdrop.remove();
    document.getElementById('btnCloseQuickNotes')?.addEventListener('click', close);
    document.getElementById('btnCancelQuickNotes')?.addEventListener('click', close);
    // Không tự đóng popup khi click vào vùng tối nền
    document.getElementById('inpNewQuickNote')?.focus();
  }

  function populateSwap11Filters() {
    const selTea = document.getElementById('selSwap11Teacher');
    if (!selTea) return;
    if (!state.fetData || !state.teachersList.length) {
      selTea.innerHTML = '<option value="">-- Chưa có TKB --</option>';
      return;
    }
    const prev = selTea.value;
    const sorted = state.teachersList.slice().sort((a, b) => (a.displayName || a.name).localeCompare(b.displayName || b.name, 'vi'));
    selTea.innerHTML = '<option value="">-- Chọn GV cần đổi tiết --</option>' +
      sorted.map((t) => `<option value="${escapeHtmlText(t.name)}">${escapeHtmlText(t.displayName || t.name)}</option>`).join('');
    if (prev && sorted.some((t) => t.name === prev)) selTea.value = prev;
    populateSwap11Slots();
  }

  function populateSwap11Slots() {
    const selTea = document.getElementById('selSwap11Teacher');
    const selSlot = document.getElementById('selSwap11Slot');
    if (!selTea || !selSlot || !state.gridSpec) return;
    const tName = selTea.value;
    const tObj = (state.teachersList || []).find((t) => t.name === tName);
    if (!tObj || !tObj.timetable) {
      selSlot.innerHTML = '<option value="">-- Chọn tiết muốn đổi --</option>';
      renderSwap11Options();
      return;
    }
    const opts = ['<option value="">-- Chọn tiết muốn đổi --</option>'];
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const tCellsAll = getTeacherEffectiveCells(tObj, adjInfo);
    (state.gridSpec.columns || []).forEach((col, cIdx) => {
      (state.gridSpec.sessions || []).forEach((sess, sIdx) => {
        const sLbl = sIdx === 1 ? 'Chiều' : 'Sáng';
        const cells = (tCellsAll && tCellsAll[sIdx]) || [];
        cells.forEach((rowArr, rIdx) => {
          const cell = rowArr && rowArr[cIdx];
          if (Array.isArray(cell) && cell.length) {
            const cls = (cell[0].students && cell[0].students[0]) || '';
            const subj = cell[0].subject || '';
            if (cls) {
              opts.push(`<option value="${cIdx}|${sIdx}|${rIdx}|${escapeHtmlText(cls)}|${escapeHtmlText(subj)}">${escapeHtmlText(`${col.label} ${sLbl} T${rIdx + 1} — Lớp ${cls} (${subj})`)}</option>`);
            }
          }
        });
      });
    });
    selSlot.innerHTML = opts.join('');
    renderSwap11Options();
  }

  function renderSwap11Options() {
    const box = document.getElementById('swap11ResultContainer');
    const selTea = document.getElementById('selSwap11Teacher');
    const selSlot = document.getElementById('selSwap11Slot');
    if (!box) return;
    if (!state.fetData || !state.gridSpec) {
      renderEmptyTkbPrompt(box, 'Chưa có dữ liệu Thời khóa biểu để tìm phương án đổi tiết.');
      return;
    }
    const teaAName = selTea ? selTea.value : '';
    const slotVal = selSlot ? selSlot.value : '';
    if (!teaAName || !slotVal) {
      box.innerHTML = '<div style="padding:12px;color:#64748b;font-size:12.5px;">Chọn <strong>Giáo viên</strong> và <strong>Tiết muốn đổi</strong> ở trên để hệ thống tìm tự động các cặp đổi tiết 1–1 hợp lệ trong tuần.</div>';
      return;
    }
    const [cA, sA, rA, clsName, subjA] = slotVal.split('|');
    const colA = Number(cA), sessA = Number(sA), rowA = Number(rA);
    const teaMap = new Map((state.teachersList || []).map((t) => [t.name, t]));
    const teaA = teaMap.get(teaAName);
    const clsObj = (state.classesList || []).find((c) => c.name === clsName || c.displayName === clsName);
    if (!teaA || !clsObj || !clsObj.timetable) return;
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });

    const isTeacherFreeAt = (tObj, cIdx, sIdx, rIdx) => {
      if (adjInfo && adjInfo.absentAllSlots && tObj && adjInfo.absentAllSlots.has(`${tObj.name}||${cIdx}||${sIdx}`)) return false;
      const tCells = getTeacherEffectiveCells(tObj, adjInfo);
      const cells = (tCells && tCells[sIdx]) || [];
      const cell = cells[rIdx] && cells[rIdx][cIdx];
      return !Array.isArray(cell) || cell.length === 0;
    };

    const matches = [];
    (state.gridSpec.columns || []).forEach((col, cIdx) => {
      (state.gridSpec.sessions || []).forEach((sess, sIdx) => {
        (sess.rows || []).forEach((rowDef, rIdx) => {
          if (cIdx === colA && sIdx === sessA && rIdx === rowA) return;
          const cell = getDutyEffectiveClassEntries(clsObj, sIdx, rIdx, cIdx, adjInfo);
          if (!Array.isArray(cell) || !cell.length) return;
          const entry = cell[0];
          const bName = entry.teachers && entry.teachers[0];
          if (!bName || bName === teaAName) return;
          const teaB = teaMap.get(bName) || (state.teachersList || []).find((x) => (x.displayName || x.name) === bName);
          if (!teaB || teaB.name === teaAName) return;
          if (isTeacherFreeAt(teaA, cIdx, sIdx, rIdx) && isTeacherFreeAt(teaB, colA, sessA, rowA)) {
            const sLblA = sessA === 1 ? 'Chiều' : 'Sáng';
            const sLblB = sIdx === 1 ? 'Chiều' : 'Sáng';
            const colALbl = (state.gridSpec.columns[colA] && state.gridSpec.columns[colA].label) || '';
            const msg = `Đổi tiết lớp ${clsObj.displayName || clsObj.name}: ${teaA.displayName || teaA.name} (${subjA}, ${colALbl} ${sLblA} T${rowA + 1}) ⇄ ${teaB.displayName || teaB.name} (${entry.subject || ''}, ${col.label} ${sLblB} T${rIdx + 1}).`;
            matches.push({ day: col.label, sess: sLblB, period: rIdx + 1, subj: entry.subject || '', teaBDisp: teaB.displayName || teaB.name, msg });
          }
        });
      });
    });

    if (!matches.length) {
      box.innerHTML = '<div style="padding:12px;color:#b45309;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;font-size:12.5px;">Không tìm thấy tiết nào trong tuần của lớp này có thể đổi chéo 1–1 mà cả 2 giáo viên đều trống lịch.</div>';
      return;
    }

    box.innerHTML = `
      <div style="font-size:12px;font-weight:700;color:#047857;margin-bottom:6px;">✓ Tìm thấy ${matches.length} phương án đổi tiết 1–1 hợp lệ (cả 2 GV đều trống tiết mới):</div>
      <div style="overflow-x:auto;max-height:260px;overflow-y:auto;">
        <table class="free-table" style="margin:0;">
          <thead><tr><th style="width:40px;">STT</th><th>Tiết đổi (cùng lớp)</th><th>Môn</th><th>Giáo viên đổi cùng</th><th style="width:120px;text-align:center;">Sao chép</th></tr></thead>
          <tbody>
            ${matches.map((m, i) => `
              <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td><strong>${escapeHtmlText(m.day)} • ${escapeHtmlText(m.sess)} — Tiết ${m.period}</strong></td>
                <td>${escapeHtmlText(m.subj)}</td>
                <td><strong style="color:#1e3a8a;">${escapeHtmlText(m.teaBDisp)}</strong></td>
                <td style="text-align:center;"><button type="button" class="btn btn-sm btn-soft js-copy-swap11" data-msg="${escapeHtmlText(m.msg)}" style="padding:2px 8px;font-size:11.5px;color:#047857;border-color:#6ee7b7;background:#ecfdf5;font-weight:700;">📋 Copy tin</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    box.querySelectorAll('.js-copy-swap11').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (navigator.clipboard) navigator.clipboard.writeText(btn.dataset.msg || '').then(() => showToast('✓ Đã copy nội dung đề xuất đổi tiết!'));
      });
    });
  }

  function computeDailyDistRows() {
    if (!state.fetData || !state.gridSpec || !state.teachersList.length) return [];
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    return state.teachersList.slice().sort((a, b) => (a.displayName || a.name).localeCompare(b.displayName || b.name, 'vi')).map((t) => {
      const tCells = getTeacherEffectiveCells(t, adjInfo);
      let weekTotal = 0;
      const days = cols.map((col, cIdx) => {
        let m = 0, a = 0;
        sessions.forEach((sess, sIdx) => {
          const cells = tCells[sIdx] || [];
          let cnt = 0;
          cells.forEach((rowArr) => {
            if (Array.isArray(rowArr && rowArr[cIdx]) && rowArr[cIdx].length) cnt++;
          });
          if (sIdx === 0) m += cnt;
          else a += cnt;
        });
        weekTotal += (m + a);
        return { m, a, total: m + a };
      });
      const fullOff = days.filter((d) => d.total === 0).length;
      const bothSess = days.filter((d) => d.m > 0 && d.a > 0).length;
      const overloadDays = days.filter((d) => d.total >= 7).length;
      return { name: t.displayName || t.name, total: weekTotal, days, fullOff, bothSess, overloadDays };
    });
  }

  function renderDailyLoadDistTable() {
    const box = document.getElementById('dailyDistContainer');
    if (!box) return;
    const rows = computeDailyDistRows();
    if (!rows.length) {
      renderEmptyTkbPrompt(box, 'Chưa có dữ liệu Thời khóa biểu để thống kê phân bố tiết theo Thứ.');
      return;
    }
    const cols = state.gridSpec.columns || [];
    const thDays = cols.map((c) => `<th style="text-align:center;">${escapeHtmlText(c.label)}</th>`).join('');
    const bodyHtml = rows.map((r, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="white-space:nowrap;"><strong>${escapeHtmlText(r.name)}</strong></td>
        <td style="text-align:center;font-weight:700;">${r.total}</td>
        ${r.days.map((d) => {
          if (d.total === 0) return '<td style="text-align:center;color:#94a3b8;background:#f8fafc;">Nghỉ</td>';
          const over = d.total >= 7;
          const lbl = d.a > 0 ? `${d.m}S + ${d.a}C` : `${d.m}S`;
          return `<td style="text-align:center;font-weight:${over ? '800' : '600'};color:${over ? '#b91c1c' : '#1e293b'};background:${over ? '#fef2f2' : '#fff'};">${lbl} (${d.total})</td>`;
        }).join('')}
        <td style="text-align:center;font-weight:700;color:#059669;">${r.fullOff}</td>
        <td style="text-align:center;font-weight:700;color:${r.bothSess >= 3 ? '#d97706' : '#475569'};">${r.bothSess}</td>
      </tr>
    `).join('');
    box.innerHTML = `
      <div style="overflow-x:auto;max-height:380px;overflow-y:auto;">
        <table class="free-table" style="margin:0;">
          <thead><tr><th style="width:42px;">STT</th><th>Giáo viên</th><th style="width:60px;text-align:center;">Tổng</th>${thDays}<th style="width:76px;text-align:center;">Ngày nghỉ</th><th style="width:82px;text-align:center;">Cả S+C</th></tr></thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>
    `;
  }

  async function exportDailyLoadDistExcel() {
    const rows = computeDailyDistRows();
    if (!rows.length || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
    const cols = state.gridSpec.columns || [];
    const sRows = [
      ['BẢNG PHÂN BỐ TẢI GIẢNG DẠY THEO THỨ TRONG TUẦN'],
      [`Ngày xuất: ${new Date().toLocaleDateString('vi-VN')} • Tổng: ${rows.length} GV`],
      ['STT', 'Giáo viên', 'Tổng tiết', ...cols.map((c) => c.label), 'Số ngày nghỉ', 'Số ngày dạy S+C']
    ];
    rows.forEach((r, i) => {
      sRows.push([i + 1, r.name, r.total, ...r.days.map((d) => (d.total === 0 ? 'Nghỉ' : `${d.m}S+${d.a}C (${d.total})`)), r.fullOff, r.bothSess]);
    });
    const wb = window.ExcelTkbImporter.createWorkbook([
      { name: 'Phan_Bo_Theo_Thu', rows: sRows, opts: { styled: true, headerRowIdx: 2, colWidths: [6, 24, 11, ...cols.map(() => 14), 13, 15] } }
    ]);
    await window.ZipExporter.triggerBlobDownload(wb, `PhanBo-TaiGiangDay-TheoThu${getEffectiveDateSuffix()}.xlsx`);
  }

  function openTeacherMasterScheduleModal(rawTeacherName) {
    if (!state.fetData || !state.gridSpec) {
      showToast('Chưa có dữ liệu TKB!');
      return;
    }
    const tObj = (state.teachersList || []).find((t) => t.name === rawTeacherName || t.displayName === rawTeacherName);
    if (!tObj) {
      showToast('Không tìm thấy thông tin giáo viên này.');
      return;
    }
    const dispName = tObj.displayName || tObj.name;
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const tCells = getTeacherEffectiveCells(tObj, adjInfo);
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];

    // 1. Lịch giảng dạy tuần (sau đồng bộ dạy thay / học bù / đổi giờ)
    const teachRows = [];
    let totalTeach = 0;
    cols.forEach((col, cIdx) => {
      sessions.forEach((sess, sIdx) => {
        const sLbl = sess.key === 'afternoon' ? 'Chiều' : 'Sáng';
        const rows = (tCells && tCells[sIdx]) || [];
        const ps = [];
        rows.forEach((rowArr, rIdx) => {
          const cell = rowArr && rowArr[cIdx];
          if (Array.isArray(cell) && cell.length) {
            totalTeach++;
            const txt = cell.map((e) => `${(e.students || []).join('/')} (${e.subject || ''}${e.changeTag ? ' — ' + e.changeTag : ''})`).join(', ');
            ps.push(`T${rIdx + 1}: ${txt}`);
          }
        });
        if (ps.length) {
          teachRows.push({ day: col.label, session: sLbl, detail: ps.join(' • ') });
        }
      });
    });

    // 2. Lịch Trực ban tuần
    const dutyList = [];
    try {
      const dMap = loadWeeklyDutyMap();
      cols.forEach((col, cIdx) => {
        sessions.forEach((sess, sIdx) => {
          const arr = Array.isArray(dMap[`${cIdx}|${sIdx}`]) ? dMap[`${cIdx}|${sIdx}`] : [];
          if (arr.includes(tObj.name)) {
            dutyList.push(`${col.label} (${sess.key === 'afternoon' ? 'Buổi Chiều' : 'Buổi Sáng'})`);
          }
        });
      });
    } catch (_) {}

    // 3. Lịch Coi thi
    const examList = [];
    try {
      const mode = localStorage.getItem('fet_proctoring_active_mode_v1') || 'tkb';
      const rawProc = localStorage.getItem(mode === 'independent' ? 'fet_proctoring_indep_v1' : 'fet_proctoring_state_v1')
        || localStorage.getItem('fet_proctoring_state_v1')
        || localStorage.getItem('fet_proctoring_indep_v1');
      if (rawProc) {
        const pd = JSON.parse(rawProc);
        const slots = Array.isArray(pd && pd.slots) ? pd.slots : [];
        const asgs = (pd && pd.assignments) || {};
        slots.forEach((sl, sIdx) => {
          const ag = asgs[sl.id];
          if (!ag) return;
          const roles = [];
          Object.entries(ag.rooms || {}).forEach(([rm, pair]) => {
            if (Array.isArray(pair)) {
              if (pair[0] === tObj.name) roles.push(`Phòng ${rm} (GT1)`);
              if (pair[1] === tObj.name) roles.push(`Phòng ${rm} (GT2)`);
            }
          });
          (ag.hall || []).forEach((hn, hIdx) => {
            if (hn === tObj.name) roles.push(`Hành lang #${hIdx + 1}`);
          });
          if (roles.length) {
            examList.push(`Buổi ${sIdx + 1} (${sl.date || ''} ${sl.session || ''}${sl.subject ? ' — ' + sl.subject : ''}): ${roles.join(', ')}`);
          }
        });
      }
    } catch (_) {}

    // 4. Báo nghỉ trong tuần
    const absList = [];
    if (adjInfo && adjInfo.absentAllSlots) {
      cols.forEach((col, cIdx) => {
        sessions.forEach((sess, sIdx) => {
          if (adjInfo.absentAllSlots.has(`${tObj.name}||${cIdx}||${sIdx}`)) {
            absList.push(`${col.label} (${sess.key === 'afternoon' ? 'Buổi Chiều' : 'Buổi Sáng'})`);
          }
        });
      });
    }

    const zaloLines = [
      `📋 LỊCH CÔNG TÁC TUẦN — ${dispName.toUpperCase()}`,
      `1. Giảng dạy (${totalTeach} tiết — đã đồng bộ dạy thay / học bù / đổi giờ):`,
      ...(teachRows.length ? teachRows.map((r) => `   • ${r.day} (${r.session}): ${r.detail}`) : ['   • Không có tiết dạy']),
      `2. Lịch Coi thi (${examList.length} buổi):`,
      ...(examList.length ? examList.map((x) => `   • ${x}`) : ['   • Không có lịch coi thi']),
      `3. Lịch Trực ban tuần (${dutyList.length} buổi):`,
      ...(dutyList.length ? dutyList.map((x) => `   • ${x}`) : ['   • Không có lịch trực ban']),
      ...(absList.length ? [`4. Đã đăng ký nghỉ dạy: ${absList.join(', ')}`] : [])
    ];
    const zaloText = zaloLines.join('\n');

    const old = document.getElementById('teacherMasterSchedBackdrop');
    if (old) old.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'teacherMasterSchedBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10060;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:14px;';
    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(780px,96vw);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,0.34);">
        <div style="padding:12px 16px;background:linear-gradient(135deg,#0f766e,#1d4ed8);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-size:15.5px;font-weight:700;">📋 Lịch tổng hợp tuần — ${escapeHtmlText(dispName)}</div>
            <div style="font-size:12px;opacity:0.92;">${totalTeach} tiết dạy • ${examList.length} buổi coi thi • ${dutyList.length} buổi trực ban</div>
          </div>
          <button type="button" id="btnCloseMasterSched" style="background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.35);color:#fff;border-radius:8px;padding:2px 9px;font-size:16px;cursor:pointer;">×</button>
        </div>
        <div style="padding:14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;font-size:13px;">
          <div>
            <div style="font-weight:700;color:#1e3a8a;margin-bottom:6px;">📚 1. Lịch giảng dạy tuần (${totalTeach} tiết — đã đồng bộ Dạy thay / Học bù / Đổi giờ)</div>
            <table class="free-table" style="margin:0;">
              <thead><tr><th style="width:95px;">Thứ</th><th style="width:72px;">Buổi</th><th>Chi tiết tiết dạy</th></tr></thead>
              <tbody>
                ${teachRows.length ? teachRows.map((r) => `<tr><td><strong>${escapeHtmlText(r.day)}</strong></td><td style="text-align:center;">${escapeHtmlText(r.session)}</td><td>${escapeHtmlText(r.detail)}</td></tr>`).join('') : '<tr><td colspan="3" style="text-align:center;color:#64748b;">Không có tiết dạy trong tuần</td></tr>'}
              </tbody>
            </table>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
            <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:10px 12px;">
              <div style="font-weight:700;color:#b45309;margin-bottom:5px;">📝 2. Lịch Coi thi (${examList.length} buổi)</div>
              ${examList.length ? examList.map((x) => `<div style="font-size:12.5px;margin-bottom:3px;">• ${escapeHtmlText(x)}</div>`).join('') : '<div style="font-size:12px;color:#64748b;">Không có lịch coi thi</div>'}
            </div>
            <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:10px 12px;">
              <div style="font-weight:700;color:#0369a1;margin-bottom:5px;">🛡️ 3. Lịch Trực ban tuần (${dutyList.length} buổi)</div>
              ${dutyList.length ? dutyList.map((x) => `<div style="font-size:12.5px;margin-bottom:3px;">• ${escapeHtmlText(x)}</div>`).join('') : '<div style="font-size:12px;color:#64748b;">Không có lịch trực ban</div>'}
            </div>
          </div>
          ${absList.length ? `<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:8px 12px;color:#b91c1c;font-weight:700;font-size:12.5px;">🗓️ Đã đăng ký nghỉ dạy: ${escapeHtmlText(absList.join(', '))}</div>` : ''}
        </div>
        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;background:#f8fafc;">
          <button type="button" id="btnMasterCopyZalo" class="btn btn-sm btn-primary" style="background:#059669;border-color:#059669;font-weight:700;">📋 Copy gửi Zalo</button>
          <button type="button" id="btnMasterExportWord" class="btn btn-sm btn-primary" style="font-weight:700;">📄 Xuất Word A4</button>
          <button type="button" id="btnMasterDone" class="btn btn-sm btn-soft">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.querySelector('#btnCloseMasterSched')?.addEventListener('click', close);
    backdrop.querySelector('#btnMasterDone')?.addEventListener('click', close);
    backdrop.querySelector('#btnMasterCopyZalo')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(zaloText);
        showToast(`✓ Đã copy lịch tổng hợp của ${dispName} — dán vào Zalo để gửi!`);
      } catch (_) {
        showToast('Không copy được vào bộ nhớ tạm.');
      }
    });
    backdrop.querySelector('#btnMasterExportWord')?.addEventListener('click', async () => {
      const bodyHtml = `
        <p><strong>1. Lịch giảng dạy tuần (${totalTeach} tiết — đã đồng bộ Dạy thay / Học bù / Đổi giờ):</strong></p>
        <table class="tbl"><thead><tr><th style="width:100px;">Thứ</th><th style="width:80px;">Buổi</th><th>Chi tiết tiết dạy</th></tr></thead><tbody>
          ${teachRows.length ? teachRows.map((r) => `<tr><td style="text-align:center;"><strong>${escapeHtmlText(r.day)}</strong></td><td style="text-align:center;">${escapeHtmlText(r.session)}</td><td>${escapeHtmlText(r.detail)}</td></tr>`).join('') : '<tr><td colspan="3" style="text-align:center;">Không có tiết dạy</td></tr>'}
        </tbody></table>
        <p style="margin-top:10px;"><strong>2. Lịch Coi thi (${examList.length} buổi):</strong> ${examList.length ? '<br>' + examList.map((x) => '• ' + escapeHtmlText(x)).join('<br>') : 'Không có'}</p>
        <p><strong>3. Lịch Trực ban tuần (${dutyList.length} buổi):</strong> ${dutyList.length ? escapeHtmlText(dutyList.join('; ')) : 'Không có'}</p>
        ${absList.length ? `<p><strong>4. Đăng ký nghỉ dạy:</strong> ${escapeHtmlText(absList.join('; '))}</p>` : ''}
      `;
      await downloadWordHtmlDoc(
        `LỊCH CÔNG TÁC TUẦN — ${dispName.toUpperCase()}`,
        `Áp dụng: ${state.settings.effectiveDate || new Date().toLocaleDateString('vi-VN')}`,
        bodyHtml,
        `Lich tong hop ${dispName}`,
        'portrait'
      );
    });
  }

  async function runDailyAutoBackupIfNeeded() {
    try {
      if (!(window.location && window.location.protocol.startsWith('http'))) return;
      const todayKey = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem('tkb_last_auto_backup_day_v1') === todayKey) return;
      if (!window.SessionStore || typeof window.SessionStore.listSessions !== 'function') return;
      const sessions = await window.SessionStore.listSessions();
      const lsSnapshot = (window.TKBBridge && typeof window.TKBBridge.exportAllStorageSnapshot === 'function')
        ? window.TKBBridge.exportAllStorageSnapshot()
        : {};
      if (!sessions.length && Object.keys(lsSnapshot).length === 0) return;
      const payload = {
        __allInOneBackup: true,
        __autoDailyBackup: true,
        version: 1,
        exportedAt: new Date().toISOString(),
        sessions,
        localStorage: lsSnapshot
      };
      const fname = `Tu dong sao luu AllInOne ${todayKey}.json`;
      const resp = await fetch('/__auto-backup-json', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'X-File-Name': encodeURIComponent(fname)
        },
        body: JSON.stringify(payload)
      });
      if (resp.ok) {
        const res = await resp.json();
        if (res && res.ok) {
          localStorage.setItem('tkb_last_auto_backup_day_v1', todayKey);
        }
      }
    } catch (_) {}
  }
  setTimeout(runDailyAutoBackupIfNeeded, 8000);

  function openGlobalQuickSearchModal() {
    const old = document.getElementById('globalQuickSearchBackdrop');
    if (old) old.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'globalQuickSearchBackdrop';
    backdrop.className = 'gqs-backdrop';
    backdrop.innerHTML = `
      <div class="gqs-card" role="dialog" aria-modal="true" aria-label="Tra cứu tức thời Giáo viên và Lớp học">
        <div class="gqs-head">
          <input type="text" inputmode="search" id="inpGlobalQuickSearch" class="gqs-input" placeholder="🔎 Gõ tên GV hoặc Lớp (vd: Hiếu, Toán, 10A1)..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
          <button type="button" id="btnCloseGlobalSearch" class="gqs-close" aria-label="Đóng">✕</button>
        </div>
        <div class="gqs-filter-bar" id="gqsFilterBar">
          <button type="button" class="gqs-ftab active" data-gqs-mode="all">Tất cả</button>
          <button type="button" class="gqs-ftab" data-gqs-mode="live">🔴 Đang dạy</button>
          <button type="button" class="gqs-ftab" data-gqs-mode="free">🟢 Đang trống</button>
          <button type="button" class="gqs-ftab" data-gqs-mode="class">🏫 Lớp học</button>
        </div>
        <div id="globalQuickSearchResults" class="gqs-results"></div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    document.getElementById('btnCloseGlobalSearch')?.addEventListener('click', close);

    const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    const liveInfo = getExactLiveClockInfo();
    const slot = getCurrentClockSlot();
    const dutyMap = loadWeeklyDutyMap();
    const procMap = (window.ProctoringManager && typeof window.ProctoringManager.getConvertedPeriodsMap === 'function')
      ? window.ProctoringManager.getConvertedPeriodsMap()
      : {};
    const sender = window.SenderAssistant;
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const cfg = getPeriodStartTimes();
    const nowMins = new Date().getHours() * 60 + new Date().getMinutes();

    const getPeriodStartHm = (sIdx, rIdx) => {
      const arr = sIdx === 1 ? cfg.afternoon : cfg.morning;
      const fb = (sIdx === 1 ? 810 : 435) + rIdx * 50;
      const mins = parseTimeToMins(arr && arr[rIdx], fb);
      return { mins, hm: formatMinsHm(mins) };
    };

    const effSt = getActiveTkbEffectiveStatus();

    const getTeacherTodayInfo = (tObj) => {
      const res = { liveState: 'off', liveText: '⚪ Ngoài giờ học', nextText: '', todayText: 'Hôm nay không có tiết dạy' };
      if (effSt.isFuture) {
        res.liveText = `⏳ TKB áp dụng từ ${effSt.effVn}`;
        res.todayText = `Chưa áp dụng hôm nay (đang mở TKB từ ${effSt.effVn})`;
        return res;
      }
      if (effSt.isPast) {
        res.liveText = `📁 TKB phiên cũ (từ ${effSt.effVn})`;
        res.todayText = `Không phải TKB tuần hiện hành (đang mở phiên từ ${effSt.effVn})`;
        return res;
      }
      if (!state.gridSpec || !liveInfo || liveInfo.isSunday || !tObj || !tObj.timetable) {
        if (liveInfo && liveInfo.isSunday) res.liveText = '☀️ Chủ Nhật — Nghỉ học';
        return res;
      }
      const dIdx = liveInfo.dayIdx;
      const tCells = getTeacherEffectiveCells(tObj, adjInfo);
      const parts = [];
      const upcoming = [];
      let hasAnyToday = false;

      (state.gridSpec.sessions || []).forEach((s, sIdx) => {
        const sLbl = sIdx === 0 ? 'Sáng' : 'Chiều';
        const cells = (tCells && tCells[sIdx]) || [];
        const ps = [];
        cells.forEach((rowArr, rIdx) => {
          const cell = rowArr && rowArr[dIdx];
          if (Array.isArray(cell) && cell.length) {
            hasAnyToday = true;
            const clsStr = cell.map((e) => (e.students || []).join('/')).filter(Boolean).join(', ');
            const subjStr = cell.map((e) => `${e.subject || ''}${e.changeTag ? ' - ' + e.changeTag : ''}`).filter(Boolean).join(', ');
            const cTxt = clsStr ? `${clsStr}${subjStr ? ' (' + subjStr + ')' : ''}` : subjStr;
            ps.push(`T${rIdx + 1}: ${cTxt}`);
            const tm = getPeriodStartHm(sIdx, rIdx);
            if (tm.mins > nowMins) {
              upcoming.push({ mins: tm.mins, text: `${sLbl} T${rIdx + 1} (${tm.hm}) — ${cTxt}` });
            }
          }
        });
        if (ps.length) parts.push(`${sLbl}: ${ps.join(' • ')}`);
      });

      res.todayText = parts.join(' | ') || 'Hôm nay không có tiết dạy';
      upcoming.sort((a, b) => a.mins - b.mins);
      if (upcoming.length) res.nextText = `⏭️ Tiết tới: ${upcoming[0].text}`;

      if (liveInfo.isLive) {
        const curCell = (tCells && tCells[liveInfo.sessIdx] && tCells[liveInfo.sessIdx][liveInfo.periodIdx] && tCells[liveInfo.sessIdx][liveInfo.periodIdx][dIdx]) || [];
        if (Array.isArray(curCell) && curCell.length) {
          const clsStr = curCell.map((e) => (e.students || []).join('/')).filter(Boolean).join(', ');
          const subjStr = curCell.map((e) => e.subject || '').filter(Boolean).join(', ');
          res.liveState = 'live';
          res.liveText = `🔴 Đang dạy ${liveInfo.periodLabel}: ${clsStr}${subjStr ? ' (' + subjStr + ')' : ''}`;
        } else {
          res.liveState = 'free';
          res.liveText = hasAnyToday ? `🟢 Đang trống ${liveInfo.periodLabel}` : `🟢 Trống (nghỉ cả ngày)`;
        }
      } else if (upcoming.length) {
        res.liveState = 'free';
        res.liveText = `🕒 Đang nghỉ / chuyển tiết`;
      } else {
        res.liveState = 'off';
        res.liveText = hasAnyToday ? '✓ Đã xong tiết hôm nay' : '⚪ Hôm nay không có tiết';
      }
      return res;
    };

    const getClassTodayInfo = (cObj) => {
      const res = { liveState: 'off', liveText: '⚪ Ngoài giờ học', nextText: '', todayText: 'Hôm nay lớp nghỉ học' };
      if (effSt.isFuture) {
        res.liveText = `⏳ TKB áp dụng từ ${effSt.effVn}`;
        res.todayText = `Chưa áp dụng hôm nay (đang mở TKB từ ${effSt.effVn})`;
        return res;
      }
      if (effSt.isPast) {
        res.liveText = `📁 TKB phiên cũ (từ ${effSt.effVn})`;
        res.todayText = `Không phải TKB tuần hiện hành (đang mở phiên từ ${effSt.effVn})`;
        return res;
      }
      if (!state.gridSpec || !liveInfo || liveInfo.isSunday || !cObj || !cObj.timetable) {
        if (liveInfo && liveInfo.isSunday) res.liveText = '☀️ Chủ Nhật — Nghỉ học';
        return res;
      }
      const dIdx = liveInfo.dayIdx;
      const parts = [];
      const upcoming = [];
      let hasAnyToday = false;

      (state.gridSpec.sessions || []).forEach((s, sIdx) => {
        const sLbl = sIdx === 0 ? 'Sáng' : 'Chiều';
        const ps = [];
        (s.rows || []).forEach((rowDef, rIdx) => {
          const cell = getDutyEffectiveClassEntries(cObj, sIdx, rIdx, dIdx, adjInfo);
          if (Array.isArray(cell) && cell.length) {
            hasAnyToday = true;
            const cTxt = cell.map((e) => `${e.subject || ''}${e.teachers && e.teachers.length ? ' (' + e.teachers.map((tn) => compactDutyTeacherName(tn)).join(', ') + ')' : ''}${e.changeTag ? ' [' + e.changeTag + ']' : ''}`).join(', ');
            ps.push(`T${rIdx + 1}: ${cTxt}`);
            const tm = getPeriodStartHm(sIdx, rIdx);
            if (tm.mins > nowMins) {
              upcoming.push({ mins: tm.mins, text: `${sLbl} T${rIdx + 1} (${tm.hm}) — ${cTxt}` });
            }
          }
        });
        if (ps.length) parts.push(`${sLbl}: ${ps.join(' • ')}`);
      });

      res.todayText = parts.join(' | ') || 'Hôm nay lớp nghỉ học';
      upcoming.sort((a, b) => a.mins - b.mins);
      if (upcoming.length) res.nextText = `⏭️ Tiết tới: ${upcoming[0].text}`;

      if (liveInfo.isLive) {
        const curCell = getDutyEffectiveClassEntries(cObj, liveInfo.sessIdx, liveInfo.periodIdx, dIdx, adjInfo);
        if (Array.isArray(curCell) && curCell.length) {
          const cTxt = curCell.map((e) => `${e.subject || ''}${e.teachers && e.teachers.length ? ' — ' + e.teachers.map((tn) => compactDutyTeacherName(tn)).join(', ') : ''}`).join(', ');
          res.liveState = 'live';
          res.liveText = `🔴 Đang học ${liveInfo.periodLabel}: ${cTxt}`;
        } else {
          res.liveState = 'free';
          res.liveText = `🟢 Đang trống ${liveInfo.periodLabel}`;
        }
      } else if (upcoming.length) {
        res.liveState = 'free';
        res.liveText = `🕒 Đang nghỉ / chuyển tiết`;
      } else {
        res.liveState = 'off';
        res.liveText = hasAnyToday ? '✓ Đã xong giờ học hôm nay' : '⚪ Hôm nay nghỉ học';
      }
      return res;
    };

    let activeMode = 'all';

    const renderResults = (query) => {
      const box = document.getElementById('globalQuickSearchResults');
      if (!box) return;
      if (!state.fetData) {
        box.innerHTML = '<div style="text-align:center;color:#64748b;padding:18px;font-size:13px;">Chưa nạp dữ liệu TKB. Hãy mở một phiên TKB trước để tra cứu nhanh.</div>';
        return;
      }
      const tokens = norm(query).split(/\s+/).filter(Boolean);
      const hits = [];

      if (activeMode !== 'class') {
        (state.teachersList || []).forEach((t) => {
          const disp = t.displayName || t.name;
          const subjs = Array.from(getTeacherSubjectsSet(t)).join(', ');
          const hay = norm(`${disp} ${t.name} ${subjs}`);
          if (!tokens.length || tokens.every((tk) => hay.includes(tk))) {
            const info = getTeacherTodayInfo(t);
            if (activeMode === 'live' && info.liveState !== 'live') return;
            if (activeMode === 'free' && info.liveState !== 'free') return;
            const ct = (sender && sender.getContact) ? (sender.getContact('teacher', t.name) || {}) : {};
            const dutySlots = [];
            Object.entries(dutyMap).forEach(([k, arr]) => {
              if (Array.isArray(arr) && arr.includes(t.name)) {
                const [cIdx, sIdx] = k.split('|').map(Number);
                const dLbl = (state.gridSpec.columns[cIdx] && state.gridSpec.columns[cIdx].label) || '';
                dutySlots.push(`${sIdx === 1 ? 'Chiều' : 'Sáng'} ${dLbl}`);
              }
            });
            hits.push({
              kind: 'teacher',
              rawName: t.name,
              title: `👩‍🏫 ${disp}`,
              dispName: disp,
              hasBg: Boolean(window.TodaySummary && typeof window.TodaySummary.hasBaoGiang === 'function' && window.TodaySummary.hasBaoGiang(t.name, disp)),
              badge: `${t.totalPeriods || 0}t/tuần${procMap[t.name] ? ` • Coi thi: ${procMap[t.name]}t` : ''}`,
              sub: subjs || 'Giáo viên',
              liveState: info.liveState,
              liveText: info.liveText,
              nextText: info.nextText,
              today: info.todayText,
              extra: [
                dutySlots.length ? `🛡️ Trực ban: ${dutySlots.join(', ')}` : '',
                ct.zalo ? `💬 Zalo: ${ct.zalo}` : '',
                ct.email ? `📧 ${ct.email}` : ''
              ].filter(Boolean).join(' • ')
            });
          }
        });
      }

      if (activeMode === 'all' || activeMode === 'class') {
        (state.classesList || []).forEach((c) => {
          const disp = c.displayName || c.name;
          const hay = norm(`${disp} ${c.name}`);
          if (!tokens.length || tokens.every((tk) => hay.includes(tk))) {
            const info = getClassTodayInfo(c);
            hits.push({
              kind: 'class',
              rawName: c.name,
              title: `🏫 Lớp ${disp}`,
              badge: `${c.totalPeriods || 0}t/tuần`,
              sub: 'Lớp học',
              liveState: info.liveState,
              liveText: info.liveText,
              nextText: info.nextText,
              today: info.todayText,
              extra: ''
            });
          }
        });
      }

      // Ưu tiên người/lớp đang có tiết lên đầu khi đang trong giờ học
      if (activeMode === 'all' && !tokens.length && liveInfo && liveInfo.isLive) {
        const rank = { live: 0, free: 1, off: 2 };
        hits.sort((a, b) => (rank[a.liveState] - rank[b.liveState]));
      }

      if (!hits.length) {
        box.innerHTML = '<div style="text-align:center;color:#64748b;padding:18px;font-size:13px;">Không có kết quả phù hợp ở mục đang chọn.</div>';
        return;
      }
      const teaCnt = hits.filter((h) => h.kind === 'teacher').length;
      const clsCnt = hits.filter((h) => h.kind === 'class').length;
      const liveSlotTag = (liveInfo && liveInfo.isLive)
        ? ` • Đang ${liveInfo.sessLabel} ${liveInfo.periodLabel}`
        : (slot && slot.statusLabel ? ` • ${slot.statusLabel}` : '');
      const summaryLine = `<div class="gqs-summary">${teaCnt} GV • ${clsCnt} Lớp${escapeHtmlText(liveSlotTag)}</div>`;
      box.innerHTML = summaryLine + hits.map((h) => `
        <div class="gqs-item is-${h.liveState}">
          <div class="gqs-item-top">
            <div class="gqs-item-title-wrap">
              <strong class="gqs-item-title">${escapeHtmlText(h.title)}</strong>
              <span class="gqs-item-badge">${escapeHtmlText(h.badge)}</span>
            </div>
            <div style="display:flex;gap:5px;align-items:center;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;">
              ${h.kind === 'teacher' && h.hasBg ? `<button type="button" class="btn btn-sm btn-soft js-gsearch-baogiang" data-name="${escapeHtmlText(h.rawName)}" data-disp="${escapeHtmlText(h.dispName || h.rawName)}" style="border-color:#2563eb;color:#1d4ed8;background:#eff6ff;font-weight:700;padding:4px 8px;font-size:11.5px;">📋 Báo giảng</button>` : ''}
              ${h.kind === 'teacher' ? `<button type="button" class="btn btn-sm btn-soft js-gsearch-master" data-name="${escapeHtmlText(h.rawName)}" style="border-color:#0f766e;color:#0f766e;font-weight:700;padding:4px 8px;font-size:11.5px;">📋 Lịch tổng hợp</button>` : ''}
              <button type="button" class="btn btn-sm btn-primary gqs-open-btn js-gsearch-open" data-kind="${h.kind}" data-name="${escapeHtmlText(h.rawName)}">TKB ↗</button>
            </div>
          </div>
          <div class="gqs-live-badge is-${h.liveState}">${escapeHtmlText(h.liveText)}</div>
          ${h.nextText ? `<div class="gqs-next-line">${escapeHtmlText(h.nextText)}</div>` : ''}
          <div class="gqs-today-line">📅 ${escapeHtmlText(h.today)}</div>
          ${h.extra ? `<div class="gqs-extra-line">${escapeHtmlText(h.extra)}</div>` : ''}
        </div>
      `).join('');

      box.querySelectorAll('.js-gsearch-baogiang').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tName = btn.dataset.name;
          const tDisp = btn.dataset.disp || tName;
          close();
          if (window.TodaySummary && typeof window.TodaySummary.openBaoGiang === 'function') {
            window.TodaySummary.openBaoGiang(tName, tDisp);
          }
        });
      });
      box.querySelectorAll('.js-gsearch-master').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tName = btn.dataset.name;
          close();
          openTeacherMasterScheduleModal(tName);
        });
      });
      box.querySelectorAll('.js-gsearch-open').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.activeTab = btn.dataset.kind;
          state.selectedType = btn.dataset.kind;
          state.selectedName = btn.dataset.name;
          close();
          document.querySelector('.main-nav-tab[data-main-tab="export"]')?.click();
          if (window.MobilePWA && typeof window.MobilePWA.syncBottomNavActive === 'function') {
            window.MobilePWA.syncBottomNavActive('export');
          }
          renderEntitySidebar();
          renderCurrentPreview();
          window.scrollTo(0, 0);
        });
      });
    };

    const inp = document.getElementById('inpGlobalQuickSearch');
    backdrop.querySelectorAll('.gqs-ftab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeMode = tab.dataset.gqsMode || 'all';
        backdrop.querySelectorAll('.gqs-ftab').forEach((b) => b.classList.toggle('active', b === tab));
        renderResults(inp ? inp.value : '');
      });
    });

    renderResults('');
    if (inp) {
      let gqsComposing = false;
      inp.addEventListener('compositionstart', () => { gqsComposing = true; });
      inp.addEventListener('compositionend', () => { gqsComposing = false; renderResults(inp.value); });
      inp.addEventListener('input', (e) => {
        if (gqsComposing || (e && e.isComposing)) return;
        renderResults(inp.value);
      });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
      setTimeout(() => { try { inp.focus(); } catch (_) {} }, 50);
    }
  }

  function renderTeachingLoadTable() {
    if (!els.teachingLoadContainer) return;
    const rows = computeTeachingLoadRows();
    renderDeptLoadSummary(rows);
    if (!rows.length) {
      renderEmptyTkbPrompt(els.teachingLoadContainer, 'Chưa có dữ liệu Thời khóa biểu để thống kê định mức tiết dạy.');
      return;
    }
    const chkProc = document.getElementById('chkIncludeProcLoad');
    const includeProc = Boolean(chkProc && chkProc.checked);
    const chkSub = document.getElementById('chkIncludeSubLoad');
    const includeSub = Boolean(chkSub && chkSub.checked);
    const procMap = (includeProc && window.ProctoringManager && typeof window.ProctoringManager.getConvertedPeriodsMap === 'function')
      ? window.ProctoringManager.getConvertedPeriodsMap()
      : {};
    const subMap = includeSub ? getSubstituteLoadMap() : {};
    const bodyHtml = rows.map((r, i) => {
      const procConv = includeProc ? (procMap[r.rawName] || 0) : 0;
      const subCnt = includeSub ? (subMap[r.rawName] || subMap[r.name] || 0) : 0;
      const effDiff = +(r.diffQuota + procConv + subCnt).toFixed(1);
      const diffTxt = effDiff > 0 ? `+${effDiff}` : String(effDiff);
      const diffColor = effDiff >= 3 ? '#dc2626' : (effDiff < -2 ? '#2563eb' : '#059669');
      const roleTag = r.role ? ` <span style="font-size:11px;color:#2563eb;font-weight:600;">(${escapeHtmlText(r.role)})</span>` : '';
      return `<tr>
        <td style="text-align:center;">${i + 1}</td>
        <td><strong>${escapeHtmlText(r.name)}</strong>${roleTag}</td>
        <td style="font-size:12px;color:#334155;">${escapeHtmlText(r.dept || '—')}</td>
        <td>${escapeHtmlText(r.subjects)}</td>
        <td style="font-size:12px;color:#475569;">${escapeHtmlText(r.classes || '—')}</td>
        <td style="text-align:center;">${r.morning}</td>
        <td style="text-align:center;">${r.afternoon}</td>
        <td style="text-align:center;font-weight:700;">${r.total}</td>
        <td style="text-align:center;">${r.sessionsGoToSchool}</td>
        <td style="text-align:center;color:${r.gaps > 0 ? '#d97706' : '#059669'};font-weight:700;">${r.gaps}</td>
        <td style="text-align:center;">
          <input type="number" min="0" max="30" step="1" class="teacher-deduction-inp" data-teacher="${escapeHtmlText(r.rawName)}" value="${r.deduction}" title="Số tiết giảm trừ kiêm nhiệm (GVCN, Đoàn, Thư ký...)" style="width:52px;padding:2px 4px;border:1px solid #cbd5e1;border-radius:4px;text-align:center;font-size:12px;" />
        </td>
        ${includeSub ? `<td style="text-align:center;font-weight:700;color:#9a3412;background:#fff7ed;">${subCnt || '—'}</td>` : ''}
        ${includeProc ? `<td style="text-align:center;font-weight:700;color:#0f766e;background:#f0fdfa;">${procConv || '—'}</td>` : ''}
        <td style="text-align:center;font-weight:700;color:#475569;" data-role="eff-quota">${r.effectiveQuota}</td>
        <td style="text-align:center;color:${diffColor};font-weight:700;" data-role="diff-quota">${diffTxt}</td>
      </tr>`;
    }).join('');
    els.teachingLoadContainer.innerHTML = `
      <div style="overflow-x:auto;">
        <table class="free-table">
          <thead>
            <tr>
              <th style="width:45px;">STT</th>
              <th>Giáo viên</th>
              <th>Tổ chuyên môn</th>
              <th>Môn</th>
              <th>Các lớp giảng dạy</th>
              <th style="width:58px;">Sáng</th>
              <th style="width:58px;">Chiều</th>
              <th style="width:68px;">Tổng tiết</th>
              <th style="width:72px;">Số buổi</th>
              <th style="width:72px;">Tiết chờ</th>
              <th style="width:76px;">Giảm trừ</th>
              ${includeSub ? '<th style="width:74px;background:#fff7ed;color:#9a3412;">Dạy thay</th>' : ''}
              ${includeProc ? '<th style="width:78px;background:#f0fdfa;color:#0f766e;">Coi thi (qđ)</th>' : ''}
              <th style="width:76px;">ĐM riêng</th>
              <th style="width:78px;">So ĐM</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>
    `;
  }

  async function exportOvertimeSettlementExcel() {
    const rows = computeTeachingLoadRows();
    if (!rows.length || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) {
      showToast('Chưa có dữ liệu TKB để xuất bảng quyết toán vượt giờ!', 'error');
      return;
    }
    const rq = getRoleQuotas();
    const procMap = (window.ProctoringManager && typeof window.ProctoringManager.getConvertedPeriodsMap === 'function')
      ? window.ProctoringManager.getConvertedPeriodsMap()
      : {};
    const subMap = getSubstituteLoadMap();
    const sheetRows = [
      ['BẢNG TỔNG HỢP QUYẾT TOÁN VƯỢT GIỜ (TKB + DẠY THAY + COI THI QUY ĐỔI)'],
      [`Định mức chuẩn: GV=${rq.gv}T • TTCM=${rq.ttcm}T • TPCM=${rq.tpcm}T • PHT=${rq.pht}T • HT=${rq.ht}T • Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`],
      ['STT', 'Giáo viên', 'Tổ chuyên môn', 'Chức vụ', 'ĐM chức vụ', 'Giảm trừ', 'ĐM thực hiện', 'Tiết TKB/tuần', 'Tiết Dạy thay', 'Coi thi (qđ)', 'Tổng thực hiện', 'Thừa (+) / Thiếu (-)', 'Ghi chú']
    ];
    rows.forEach((r, i) => {
      const subCnt = subMap[r.rawName] || subMap[r.name] || 0;
      const procConv = procMap[r.rawName] || 0;
      const totalDone = +(r.total + subCnt + procConv).toFixed(1);
      const diff = +(totalDone - r.effectiveQuota).toFixed(1);
      const note = diff > 0 ? `Vượt ${diff} tiết` : (diff < 0 ? `Thiếu ${Math.abs(diff)} tiết` : 'Đủ định mức');
      sheetRows.push([i + 1, r.name, r.dept || '', r.role || '', r.baseQuota, r.deduction, r.effectiveQuota, r.total, subCnt, procConv, totalDone, diff, note]);
    });
    const wb = window.ExcelTkbImporter.createWorkbook([
      { name: 'Quyet_Toan_Vuot_Gio', rows: sheetRows, opts: { styled: true, headerRowIdx: 2, colWidths: [6, 24, 22, 14, 12, 10, 13, 14, 13, 13, 15, 18, 18] } }
    ]);
    const dlRes = await window.ZipExporter.triggerBlobDownload(wb, `Quyet-Toan-Vuot-Gio${getEffectiveDateSuffix()}.xlsx`);
    if (dlRes && !dlRes.cancelled && dlRes.ok !== false) {
      showToast('✓ Đã xuất Bảng Quyết toán Vượt giờ (.xlsx)!');
    }
  }

  async function exportTeachingLoadExcel() {
    const rows = computeTeachingLoadRows();
    if (!rows.length || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
    const rq = getRoleQuotas();
    const chkProc = document.getElementById('chkIncludeProcLoad');
    const includeProc = Boolean(chkProc && chkProc.checked);
    const chkSub = document.getElementById('chkIncludeSubLoad');
    const includeSub = Boolean(chkSub && chkSub.checked);
    const procMap = (includeProc && window.ProctoringManager && typeof window.ProctoringManager.getConvertedPeriodsMap === 'function')
      ? window.ProctoringManager.getConvertedPeriodsMap()
      : {};
    const subMap = includeSub ? getSubstituteLoadMap() : {};
    const sheetRows = [
      ['BẢNG THỐNG KÊ TẢI GIẢNG DẠY & PHÂN CÔNG CHUYÊN MÔN'],
      [`Định mức: GV=${rq.gv}T • TTCM=${rq.ttcm}T • TPCM=${rq.tpcm}T • PHT=${rq.pht}T • HT=${rq.ht}T${includeSub ? ' • Đã cộng dạy thay' : ''}${includeProc ? ' • Đã cộng tiết coi thi quy đổi' : ''} • Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`],
      ['STT', 'Giáo viên', 'Tổ chuyên môn', 'Chức vụ', 'Môn', 'Các lớp giảng dạy', 'Tiết Sáng', 'Tiết Chiều', 'Tổng tiết/tuần', 'Số buổi đi dạy', 'Số tiết chờ', 'ĐM chức vụ', 'Giảm trừ', ...(includeSub ? ['Dạy thay'] : []), ...(includeProc ? ['Coi thi (qđ)'] : []), 'ĐM riêng', 'So với ĐM']
    ];
    rows.forEach((r, i) => {
      const subCnt = includeSub ? (subMap[r.rawName] || subMap[r.name] || 0) : 0;
      const procConv = includeProc ? (procMap[r.rawName] || 0) : 0;
      const effDiff = +(r.diffQuota + procConv + subCnt).toFixed(1);
      sheetRows.push([i + 1, r.name, r.dept || '', r.role || '', r.subjects, r.classes, r.morning, r.afternoon, r.total, r.sessionsGoToSchool, r.gaps, r.baseQuota, r.deduction, ...(includeSub ? [subCnt] : []), ...(includeProc ? [procConv] : []), r.effectiveQuota, effDiff]);
    });
    const wb = window.ExcelTkbImporter.createWorkbook([
      { name: 'Tai_Giang_Day', rows: sheetRows, opts: { styled: true, headerRowIdx: 2, colWidths: [6, 24, 24, 14, 16, 28, 10, 10, 14, 14, 10, 11, 10, ...(includeSub ? [11] : []), ...(includeProc ? [12] : []), 10, 11] } }
    ]);
    await window.ZipExporter.triggerBlobDownload(wb, `ThongKe-PhanCong-ChuyenMon${getEffectiveDateSuffix()}.xlsx`);
  }

  function parseMondayDateFromEffective() {
    const raw = String((state.settings && state.settings.effectiveDate) || '').trim();
    let d = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, dd] = raw.split('-').map(Number);
      d = new Date(y, m - 1, dd);
    } else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(raw)) {
      const [dd, m, y] = raw.split('/').map(Number);
      d = new Date(y, m - 1, dd);
    }
    if (!d || Number.isNaN(d.getTime())) {
      const now = new Date();
      const day = now.getDay();
      const diff = day === 0 ? 1 : (1 - day);
      d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
    } else {
      // Đảm bảo luôn neo đúng về Thứ Hai của tuần chứa effectiveDate
      const wd = d.getDay();
      const diffToMon = wd === 0 ? -6 : (1 - wd);
      if (diffToMon !== 0) {
        d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMon);
      }
    }
    return d;
  }

  function formatVnDate(d) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  function populateLbgTeacherSelect() {
    if (!els.selLbgTeacher) return;
    const prev = els.selLbgTeacher.value;
    const list = (state.teachersList || []).slice().sort((a, b) => (a.displayName || a.name).localeCompare(b.displayName || b.name, 'vi'));
    const opts = [`<option value="__ALL__">-- Tất cả giáo viên (${list.length} GV) --</option>`];
    list.forEach((t) => {
      const nm = t.displayName || t.name;
      opts.push(`<option value="${escapeHtmlText(t.name)}">${escapeHtmlText(nm)}</option>`);
    });
    els.selLbgTeacher.innerHTML = opts.join('');
    if (prev && Array.from(els.selLbgTeacher.options).some((o) => o.value === prev)) {
      els.selLbgTeacher.value = prev;
    }
  }

  function buildLbgEntriesForTeacher(t, monday, adjInfo) {
    const rows = [];
    const tCells = getTeacherEffectiveCells(t, adjInfo);
    (state.gridSpec.columns || []).forEach((col, colIdx) => {
      const dayDate = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + colIdx);
      const dayLabel = `${col.label} (${formatVnDate(dayDate)})`;
      (state.gridSpec.sessions || []).forEach((sess, sessIdx) => {
        const sLabel = sess.label || (sess.key === 'afternoon' ? 'Chiều' : 'Sáng');
        (sess.rows || []).forEach((rowDef, rowIdx) => {
          const items = (tCells[sessIdx] && tCells[sessIdx][rowIdx] && tCells[sessIdx][rowIdx][colIdx]) || [];
          items.forEach((it) => {
            const cls = (it.students || []).join(', ');
            const subj = it.subject || '';
            const room = it.room ? ` (${it.room})` : '';
            rows.push({
              dayLabel,
              session: sLabel,
              period: rowDef.label || `Tiết ${rowIdx + 1}`,
              classes: cls,
              subject: subj + room,
              note: it.changeTag || ''
            });
          });
        });
      });
    });
    return rows;
  }

  const SMAS_VALIDATOR_SUBJECTS = [
    'Âm nhạc', 'Anh CD', 'Anh văn TC', 'Bồi dưỡng Anh Văn', 'Bồi dưỡng Hóa', 'Bồi dưỡng Lí',
    'Bồi dưỡng Sinh', 'Bồi dưỡng Sử', 'Bồi dưỡng Tin học', 'Bồi dưỡng toán', 'Bồi dưỡng Văn',
    'Bồi dưỡng Địa', 'Chào cờ', 'Chuyên đề Sử', 'Chuyên đề Địa', 'Công Nghệ', 'Công nghệ - CN',
    'Công nghệ - NN', 'Corel draw', 'GDCD', 'GDQP AN', 'Giáo dục KT & PL', 'Giáo dục pháp luật',
    'Giáo dục thể chất', 'Giáo dục trí tuệ nhân tạo (AI)', 'Giáo dục địa phương', 'Hóa CD',
    'Hóa học', 'Hóa TC', 'Hướng nghiệp', 'HĐ trải nghiệm, hướng nghiệp', 'KTCN', 'KTNN',
    'Kỹ năng giao tiếp', 'Kỹ năng sống', 'Kỹ thuật chụp hình', 'Kỹ thuật điện', 'Làm vườn',
    'Lí CD', 'Lí TC', 'Lịch sử', 'Marketing du lịch', 'Mĩ thuật', 'Môn khác', 'Môn tự chọn song ngữ',
    'Nghề', 'Nghề PT', 'Nghề thú y', 'Nghiệp vụ bàn', 'Nghiệp vụ bar', 'Nghiệp vụ văn phòng',
    'Ngoại ngữ 1', 'Ngoại ngữ 2', 'Ngữ Văn', 'Photoshop', 'PPXD thực đơn', 'SHCN', 'SHNG',
    'Sinh CD', 'Sinh hoạt lớp', 'Sinh học', 'Sinh TC', 'Sử TC', 'Thể dục', 'Tiếng Anh',
    'Tiếng Anh PĐ', 'Tiếng Anh TC', 'Tiếng Bana', 'Tiếng Chăm', 'Tiếng dân tộc', 'Tiếng Êđê',
    'Tiếng H\'mong', 'Tiếng Hàn', 'Tiếng Jrai', 'Tiếng Khmer', 'Tiếng M\'nông', 'Tiếng Nga',
    'Tiếng Nhật', 'Tiếng Pháp', 'Tiếng Pháp PĐ', 'Tiếng Trung', 'Tiếng Xê Đăng', 'Tiếng Đức',
    'Tin CD', 'Tin học', 'Tin học TC', 'Toán', 'Toán Anh', 'Toán CD', 'Toán Pháp', 'Toán TC',
    'Văn CD', 'Văn hóa Đọc', 'Văn TC', 'Vấn đề toàn cầu', 'Vật lí', 'Ý tưởng sáng tạo', 'Địa lí',
    'Địa TC', 'Điện tử'
  ];

  const SMAS_VALIDATOR_SUB_SUBJECTS = [
    'Chính', 'CĐHT Toán', 'CĐHT Sinh', 'CĐHT CNCN', 'CĐHT Văn', 'CĐHT Địa',
    'CĐHT GDKTPL', 'CĐHT Sử', 'CĐHT Hóa', 'CĐHT CNNN', 'CĐHT Lí', 'Ôn TN'
  ];

  const SMAS_CN_CN_TEACHERS = new Set(['tran thi thu giang', 'giang', 'do thi phuong', 'd.phuong']);
  const SMAS_CN_NN_TEACHERS = new Set(['pham duy tuan', 'tuan', 'ta anh duc', 'duc']);
  const SMAS_CN_CN_CLASSES = new Set(['10A5', '10A7', '10A8', '10A9', '11A5', '11A7', '11A8', '12A5', '12A7', '12A8']);
  const SMAS_CN_NN_CLASSES = new Set(['10A4', '10A6', '11A4', '11A6', '12A4', '12A6']);

  function normalizeKeySimple(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  const SMAS_SUBJ_MAP_KEY = 'tkb_smas_subject_map_v1';

  function loadSmasUserConfig() {
    try {
      const raw = localStorage.getItem(SMAS_SUBJ_MAP_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            map: parsed.map && typeof parsed.map === 'object' ? parsed.map : {},
            customSubSubjects: Array.isArray(parsed.customSubSubjects) ? parsed.customSubSubjects.filter(Boolean) : []
          };
        }
      }
    } catch (_) {}
    return { map: {}, customSubSubjects: [] };
  }

  function saveSmasUserConfig(cfg) {
    try {
      localStorage.setItem(SMAS_SUBJ_MAP_KEY, JSON.stringify({
        map: cfg && cfg.map ? cfg.map : {},
        customSubSubjects: Array.isArray(cfg && cfg.customSubSubjects) ? cfg.customSubSubjects : []
      }));
    } catch (_) {}
  }

  function getMergedSmasSubSubjectsList() {
    const cfg = loadSmasUserConfig();
    const out = SMAS_VALIDATOR_SUB_SUBJECTS.slice();
    (cfg.customSubSubjects || []).forEach((s) => {
      const t = String(s || '').trim();
      if (t && !out.includes(t)) out.push(t);
    });
    return out;
  }

  function collectAllTkbSubjects() {
    const set = new Set();
    (state.teachersList || []).forEach((t) => {
      const cells = (t && t.timetable && t.timetable.cells) || [];
      cells.forEach((sRows) => {
        (sRows || []).forEach((rCols) => {
          (rCols || []).forEach((entries) => {
            (entries || []).forEach((e) => {
              const s = String((e && e.subject) || '').trim();
              if (s) set.add(s);
            });
          });
        });
      });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }

  function mapSubjectToSmas(rawSubj, teacherObj, className, ignoreUserOverride) {
    const raw = String(rawSubj || '').trim();
    if (!raw) return { subject: '', subSubject: '' };
    if (!ignoreUserOverride) {
      const uCfg = loadSmasUserConfig();
      const ov = uCfg.map && uCfg.map[raw];
      if (ov && typeof ov === 'object') {
        const autoFallback = mapSubjectToSmas(raw, teacherObj, className, true);
        return {
          subject: ov.subject != null && String(ov.subject).trim() !== '' ? String(ov.subject).trim() : autoFallback.subject,
          subSubject: ov.subSubject != null ? String(ov.subSubject).trim() : autoFallback.subSubject
        };
      }
    }
    const norm = normalizeKeySimple(raw);
    let subSubject = '';
    let base = norm;

    if (/\b(on\s*tn|ontn|otn|on\s*tot\s*nghiep)\b/.test(base)) {
      subSubject = 'Ôn TN';
      base = base.replace(/\b(on\s*tn|ontn|otn|on\s*tot\s*nghiep)\b/g, ' ').replace(/[-–_/]+/g, ' ').trim();
    } else if (/\b(cdht|chuyen\s*de|c\s*d\s*h\s*t)\b/.test(base) || /^cd\b/.test(base)) {
      base = base.replace(/\b(cdht|chuyen\s*de|hoc\s*tap)\b/g, ' ').replace(/^cd\b/, ' ').replace(/[-–_/]+/g, ' ').trim();
      subSubject = '__CD__';
    }

    const clsUp = String(className || '').trim().toUpperCase();
    const tNameN = normalizeKeySimple(teacherObj ? (teacherObj.displayName || teacherObj.name) : '');
    const tShortN = normalizeKeySimple(teacherObj ? teacherObj.name : '');

    let subject = raw;
    if (/^(toan|math)/.test(base) || base === 'toan') subject = 'Toán';
    else if (/^(vat\s*li|vat\s*ly|li|ly)\b/.test(base)) subject = 'Vật lí';
    else if (/^(hoa\s*hoc|hoa)\b/.test(base)) subject = 'Hóa học';
    else if (/^(sinh\s*hoc|sinh)\b/.test(base)) subject = 'Sinh học';
    else if (/^(ngu\s*van|van)\b/.test(base)) subject = 'Ngữ Văn';
    else if (/^(lich\s*su|su)\b/.test(base)) subject = 'Lịch sử';
    else if (/^(dia\s*li|dia\s*ly|dia)\b/.test(base)) subject = 'Địa lí';
    else if (/^(tieng\s*anh|ngoai\s*ngu\s*1|ngoai\s*ngu|nn\s*1|nn1|anh|ta|eng)\b/.test(base)) subject = 'Ngoại ngữ 1';
    else if (/^(tin\s*hoc|tin)\b/.test(base)) subject = 'Tin học';
    else if (/^(gdkt|kt\s*pl|ktpl|giao\s*duc\s*kt|gdcd|kinh\s*te)/.test(base)) subject = 'Giáo dục KT & PL';
    else if (/^(gdtc|the\s*duc|giao\s*duc\s*the\s*chat|td)\b/.test(base)) subject = 'Giáo dục thể chất';
    else if (/^(gdqp|qp\s*an|qpan|quoc\s*phong)/.test(base)) subject = 'GDQP AN';
    else if (/^(gddp|giao\s*duc\s*dia\s*phuong|dia\s*phuong)\b/.test(base)) subject = 'Giáo dục địa phương';
    else if (/^(hdtn|tnhn|hd\s*trai\s*nghiem|trai\s*nghiem|huong\s*nghiep)/.test(base)) subject = 'HĐ trải nghiệm, hướng nghiệp';
    else if (/^(chao\s*co|cc)\b/.test(base)) subject = 'Chào cờ';
    else if (/^(shcn|shl|sinh\s*hoat\s*lop|sinh\s*hoat)\b/.test(base)) subject = 'Sinh hoạt lớp';
    else if (/^(cn\s*cn|cong\s*nghe\s*cn|ktcn)\b/.test(base)) subject = 'Công nghệ - CN';
    else if (/^(cn\s*nn|cong\s*nghe\s*nn|ktnn)\b/.test(base)) subject = 'Công nghệ - NN';
    else if (/^(cong\s*nghe|cnghe|cn)\b/.test(base)) {
      if (SMAS_CN_CN_TEACHERS.has(tNameN) || SMAS_CN_CN_TEACHERS.has(tShortN) || SMAS_CN_CN_CLASSES.has(clsUp)) {
        subject = 'Công nghệ - CN';
      } else if (SMAS_CN_NN_TEACHERS.has(tNameN) || SMAS_CN_NN_TEACHERS.has(tShortN) || SMAS_CN_NN_CLASSES.has(clsUp)) {
        subject = 'Công nghệ - NN';
      } else {
        subject = 'Công Nghệ';
      }
    }

    if (subSubject === '__CD__') {
      const cdMap = {
        'Toán': 'CĐHT Toán',
        'Vật lí': 'CĐHT Lí',
        'Hóa học': 'CĐHT Hóa',
        'Sinh học': 'CĐHT Sinh',
        'Ngữ Văn': 'CĐHT Văn',
        'Lịch sử': 'CĐHT Sử',
        'Địa lí': 'CĐHT Địa',
        'Giáo dục KT & PL': 'CĐHT GDKTPL',
        'Công nghệ - CN': 'CĐHT CNCN',
        'Công nghệ - NN': 'CĐHT CNNN'
      };
      subSubject = cdMap[subject] || '';
    }
    return { subject, subSubject };
  }

  function buildSmasLbgWorkbookBlob(t, monday, adjInfo) {
    const nm = t.displayName || t.name;
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const weekRangeTxt = `Từ ngày ${formatVnDate(monday)} đến ${formatVnDate(sunday)}`;
    // Đọc qua getOutputTimetable để khớp 100% với bảng TKB đang xem ở Tab 2 (đã ẩn tiết ảo, đúng tùy chọn Dạy thay/Bù & Ẩn tiết)
    const outTt = (t && t.timetable) ? getOutputTimetable(t.timetable, { showSubChangeTags: false }) : null;
    const tCells = (outTt && Array.isArray(outTt.cells)) ? outTt.cells : getTeacherEffectiveCells(t, adjInfo);
    const dayNamesVi = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
    const dayNamesEn = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    const rows = [
      ['', '', '', '', '', '', '', '', '', '', '', '', '', '', 'Import_Lich_Bao_Giang', ''],
      [{ v: 'PHIẾU BÁO GIẢNG', s: 1 }, '', '', '', '', '', '', '', '', '', '', '', '', '', 'c2730959-5c26-485f-e053-20893c0a03de', ''],
      [{ v: weekRangeTxt, s: 5 }, '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      [{ v: `Giáo viên: ${nm}`, s: 8 }, '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      [
        { v: 'Thứ ngày', s: 2 }, { v: 'Buổi', s: 2 }, { v: 'Tiết theo TKB', s: 2 },
        { v: 'Môn *', s: 2 }, { v: 'Phân môn', s: 2 }, { v: 'Lớp *', s: 2 },
        { v: 'Tiết PPCT *', s: 2 }, { v: 'Tên bài dạy', s: 2 },
        { v: 'Đăng ký sử dụng thiết bị dạy học', s: 2 }, { v: '', s: 2 }, { v: '', s: 2 }, { v: '', s: 2 }, { v: '', s: 2 },
        { v: 'Ghi chú', s: 2 }, '', ''
      ],
      [
        { v: '', s: 2 }, { v: '', s: 2 }, { v: '', s: 2 }, { v: '', s: 2 },
        { v: '', s: 2 }, { v: '', s: 2 }, { v: '', s: 2 }, { v: '', s: 2 },
        { v: 'Tên đồ dùng', s: 2 }, { v: 'Số lượng', s: 2 }, { v: 'Có ở phòng TB', s: 2 },
        { v: 'Tự làm', s: 2 }, { v: 'Tại lớp', s: 2 }, { v: '', s: 2 }, '', ''
      ]
    ];

    const merges = [
      'A2:N2', 'A3:N3', 'A4:N4',
      'A5:A6', 'B5:B6', 'C5:C6', 'D5:D6', 'E5:E6', 'F5:F6', 'G5:G6', 'H5:H6',
      'I5:M5', 'N5:N6'
    ];

    const mapSessIdxByName = (wantAfternoon) => {
      const sessions = (state.gridSpec && state.gridSpec.sessions) || [];
      return sessions.findIndex((sess, sIdx) => {
        const lbl = String((sess && (sess.key || sess.label || sess.title)) || '').toLowerCase();
        if (wantAfternoon) return lbl.includes('afternoon') || lbl.includes('chiều') || lbl.includes('chieu');
        return lbl.includes('morning') || lbl.includes('sáng') || lbl.includes('sang') || (!wantAfternoon && sIdx === 0 && !lbl.includes('afternoon'));
      });
    };
    const morningSessIdx = mapSessIdxByName(false);
    const afternoonSessIdx = mapSessIdxByName(true);

    for (let dIdx = 0; dIdx < 7; dIdx++) {
      const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + dIdx);
      const dtStr = formatVnDate(dt);
      const startRowNum = 7 + dIdx * 10;
      merges.push(`A${startRowNum}:A${startRowNum + 9}`);
      merges.push(`B${startRowNum}:B${startRowNum + 4}`);
      merges.push(`B${startRowNum + 5}:B${startRowNum + 9}`);

      for (let sessOrder = 0; sessOrder < 2; sessOrder++) {
        const sessLabel = sessOrder === 0 ? 'Sáng' : 'Chiều';
        const srcSessIdx = sessOrder === 0 ? morningSessIdx : afternoonSessIdx;
        for (let pIdx = 0; pIdx < 5; pIdx++) {
          const isFirstDayRow = sessOrder === 0 && pIdx === 0;
          const isFirstSessRow = pIdx === 0;
          let subjOut = '';
          let subSubjOut = '';
          let clsOut = '';
          let noteOut = '';

          if (dIdx < (state.gridSpec.columns || []).length && srcSessIdx >= 0) {
            const items = (tCells[srcSessIdx] && tCells[srcSessIdx][pIdx] && tCells[srcSessIdx][pIdx][dIdx]) || [];
            if (items.length > 0) {
              const firstIt = items[0];
              const clsList = [];
              const notesList = [];
              items.forEach((it) => {
                (it.students || []).forEach((cl) => {
                  const sCl = String(cl || '').trim();
                  if (sCl && !clsList.includes(sCl)) clsList.push(sCl);
                });
                if (it.changeTag && !notesList.includes(it.changeTag)) notesList.push(it.changeTag);
              });
              clsOut = clsList.join(', ');
              const mapped = mapSubjectToSmas(firstIt.subject || '', t, clsList[0] || '');
              subjOut = mapped.subject;
              subSubjOut = mapped.subSubject;
              noteOut = notesList.join(', ');
            }
          }

          rows.push([
            { v: isFirstDayRow ? `${dayNamesVi[dIdx]} \n (${dtStr})` : '', s: 4 },
            { v: isFirstSessRow ? sessLabel : '', s: 4 },
            { v: pIdx + 1, s: 3 },
            { v: subjOut, s: 14 },
            { v: subSubjOut, s: 3 },
            { v: clsOut, s: 3 },
            { v: '', s: 3 },
            { v: '', s: 14 },
            { v: '', s: 14 },
            { v: '', s: 3 },
            { v: '', s: 3 },
            { v: '', s: 3 },
            { v: '', s: 3 },
            { v: noteOut, s: 14 },
            dtStr,
            dayNamesEn[dIdx]
          ]);
        }
      }
    }

    const classList = (state.classesList || []).map((c) => String(c.displayName || c.name || '').trim()).filter(Boolean);
    const mergedSubSubjects = getMergedSmasSubSubjectsList();
    const valMax = Math.max(SMAS_VALIDATOR_SUBJECTS.length, mergedSubSubjects.length, classList.length);
    const validatorRows = [['Môn học', 'Phân môn', 'Lớp học', 'Tiết phân phối ct', 'Tên bài dạy']];
    for (let i = 0; i < valMax; i++) {
      validatorRows.push([
        SMAS_VALIDATOR_SUBJECTS[i] || '',
        mergedSubSubjects[i] || '',
        classList[i] || '',
        '',
        ''
      ]);
    }
    const dataValidations = [
      { type: 'list', allowBlank: true, sqref: 'D7:D76', formula1: `validator!$A$2:$A$${Math.max(2, SMAS_VALIDATOR_SUBJECTS.length + 1)}` },
      { type: 'list', allowBlank: true, sqref: 'E7:E76', formula1: `validator!$B$2:$B$${Math.max(2, mergedSubSubjects.length + 1)}` }
    ];
    if (classList.length > 0) {
      dataValidations.push({
        type: 'list', allowBlank: true, sqref: 'F7:F76', formula1: `validator!$C$2:$C$${classList.length + 1}`
      });
    }

    return window.ExcelTkbImporter.createWorkbook([
      {
        name: 'Sheet1',
        rows,
        opts: {
          styled: true,
          rawGrid: true,
          freezeRows: 6,
          minDataRowHt: 22,
          merges,
          dataValidations,
          orientation: 'landscape',
          colWidths: [17, 7, 10, 21, 13, 10, 10, 26, 14, 8, 10, 8, 8, 15, 19, 11]
        }
      },
      {
        name: 'validator',
        hidden: true,
        rows: validatorRows,
        opts: { styled: false, colWidths: [28, 18, 12, 18, 18] }
      }
    ]);
  }

  function openSmasSubjectConfigModal() {
    if (!state.fetData) {
      showToast('Chưa nạp dữ liệu TKB để cấu hình Phân môn SMAS.', 'warn');
      return;
    }
    const old = document.getElementById('smasSubjCfgBackdrop');
    if (old) old.remove();

    const subjects = collectAllTkbSubjects();
    const uCfg = loadSmasUserConfig();
    const subOptions = getMergedSmasSubSubjectsList();
    const subjOptsHtml = (selVal) => {
      const list = SMAS_VALIDATOR_SUBJECTS.includes(selVal) || !selVal
        ? SMAS_VALIDATOR_SUBJECTS
        : [selVal, ...SMAS_VALIDATOR_SUBJECTS];
      return list.map((s) => `<option value="${escapeHtmlText(s)}"${s === selVal ? ' selected' : ''}>${escapeHtmlText(s)}</option>`).join('');
    };
    const subOptsHtml = (selVal) => {
      const list = subOptions.includes(selVal) || !selVal ? subOptions : [selVal, ...subOptions];
      return `<option value="">(Để trống)</option>` +
        list.map((s) => `<option value="${escapeHtmlText(s)}"${s === selVal ? ' selected' : ''}>${escapeHtmlText(s)}</option>`).join('');
    };

    const backdrop = document.createElement('div');
    backdrop.id = 'smasSubjCfgBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10020;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:14px;';
    const rowsHtml = subjects.map((raw) => {
      const ov = uCfg.map && uCfg.map[raw];
      const autoDef = mapSubjectToSmas(raw, null, '', true);
      const curSubj = (ov && ov.subject != null && String(ov.subject).trim() !== '') ? ov.subject : autoDef.subject;
      const curSub = (ov && ov.subSubject != null) ? ov.subSubject : autoDef.subSubject;
      return `
        <tr data-raw="${escapeHtmlText(raw)}">
          <td style="padding:5px 8px;font-weight:700;color:#0f172a;">${escapeHtmlText(raw)}</td>
          <td style="padding:4px 6px;"><select class="smas-cfg-subj" style="width:100%;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">${subjOptsHtml(curSubj)}</select></td>
          <td style="padding:4px 6px;"><select class="smas-cfg-sub" style="width:100%;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">${subOptsHtml(curSub)}</select></td>
        </tr>
      `;
    }).join('');

    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(760px,96vw);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 22px 54px rgba(15,23,42,0.34);">
        <div style="padding:11px 16px;background:linear-gradient(90deg,#0369a1,#0284c7);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <strong style="font-size:14.5px;">⚙️ Cấu hình &amp; lưu Phân môn SMAS (Phiếu báo giảng)</strong>
          <button type="button" id="btnCloseSmasCfg" style="background:rgba(255,255,255,0.2);border:none;color:#fff;border-radius:6px;padding:3px 9px;cursor:pointer;font-weight:700;">✕</button>
        </div>
        <div style="padding:8px 14px;background:#f0f9ff;border-bottom:1px solid #bae6fd;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <input type="text" id="inpSmasNewSub" placeholder="Thêm phân môn mới (nếu có)..." style="flex:1;min-width:190px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;" />
          <button type="button" class="btn btn-sm btn-soft" id="btnAddSmasNewSub" style="padding:4px 10px;font-size:12px;font-weight:700;color:#0369a1;border-color:#7dd3fc;background:#fff;">➕ Thêm</button>
          <button type="button" class="btn btn-sm btn-soft" id="btnSmasFillChinh" style="padding:4px 10px;font-size:12px;font-weight:700;color:#047857;border-color:#86efac;background:#ecfdf5;">Điền “Chính” cho ô trống</button>
          <button type="button" class="btn btn-sm btn-soft" id="btnSmasResetCfg" style="padding:4px 10px;font-size:12px;font-weight:700;color:#b45309;border-color:#fcd34d;background:#fffbeb;">↺ Mặc định</button>
        </div>
        <div style="padding:10px 14px;overflow-y:auto;flex:1;">
          <table class="free-tbl" style="margin:0;width:100%;font-size:12px;">
            <thead>
              <tr>
                <th style="width:28%;">Môn trên TKB</th>
                <th style="width:36%;">Môn SMAS (cột D)</th>
                <th style="width:36%;">Phân môn SMAS (cột E)</th>
              </tr>
            </thead>
            <tbody>${rowsHtml || '<tr><td colspan="3" style="text-align:center;color:#64748b;padding:12px;">Chưa có môn học nào trong TKB.</td></tr>'}</tbody>
          </table>
          <p style="margin:8px 2px 0;font-size:11.5px;color:#475569;">Lưu ý: Cấu hình được lưu tự động trên máy và áp dụng cho cả <strong>Tab 2 (Xem &amp; Xuất TKB)</strong> lẫn <strong>Tab 4 (Xuất toàn trường)</strong>. File Excel xuất ra có sẵn mũi tên chọn thả xuống từ sheet ẩn <code>validator</code>.</p>
        </div>
        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-sm btn-soft" id="btnCancelSmasCfg">Đóng</button>
          <button type="button" class="btn btn-sm btn-primary" id="btnSaveSmasCfg" style="background:#0284c7;border-color:#0284c7;font-weight:700;">💾 Lưu cấu hình Phân môn</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.querySelector('#btnCloseSmasCfg')?.addEventListener('click', close);
    backdrop.querySelector('#btnCancelSmasCfg')?.addEventListener('click', close);
    backdrop.querySelector('#btnSmasFillChinh')?.addEventListener('click', () => {
      backdrop.querySelectorAll('.smas-cfg-sub').forEach((sel) => {
        if (!sel.value) sel.value = 'Chính';
      });
    });
    backdrop.querySelector('#btnSmasResetCfg')?.addEventListener('click', () => {
      saveSmasUserConfig({ map: {}, customSubSubjects: [] });
      showToast('↺ Đã đặt lại ánh xạ Môn / Phân môn SMAS về mặc định.');
      openSmasSubjectConfigModal();
    });
    backdrop.querySelector('#btnAddSmasNewSub')?.addEventListener('click', () => {
      const inp = backdrop.querySelector('#inpSmasNewSub');
      const val = String((inp && inp.value) || '').trim();
      if (!val) return;
      const next = loadSmasUserConfig();
      if (!SMAS_VALIDATOR_SUB_SUBJECTS.includes(val) && !next.customSubSubjects.includes(val)) {
        next.customSubSubjects.push(val);
        saveSmasUserConfig(next);
      }
      backdrop.querySelectorAll('.smas-cfg-sub').forEach((sel) => {
        if (!Array.from(sel.options).some((o) => o.value === val)) {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = val;
          sel.appendChild(opt);
        }
      });
      if (inp) inp.value = '';
      showToast(`✓ Đã thêm phân môn "${val}" vào danh sách chọn!`);
    });
    backdrop.querySelector('#btnSaveSmasCfg')?.addEventListener('click', () => {
      const next = loadSmasUserConfig();
      const mapOut = {};
      backdrop.querySelectorAll('tbody tr[data-raw]').forEach((tr) => {
        const raw = tr.dataset.raw;
        const sVal = tr.querySelector('.smas-cfg-subj')?.value || '';
        const subVal = tr.querySelector('.smas-cfg-sub')?.value || '';
        mapOut[raw] = { subject: sVal, subSubject: subVal };
      });
      next.map = mapOut;
      saveSmasUserConfig(next);
      showToast('✓ Đã lưu cấu hình Môn & Phân môn SMAS!');
      close();
    });
  }

  async function exportLichBaoGiangSmas() {
    if (!state.fetData || !state.gridSpec || !state.teachersList.length) {
      showToast('Chưa có dữ liệu TKB để xuất Phiếu báo giảng SMAS.', 'error');
      return;
    }
    if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) {
      showToast('Chưa sẵn sàng mô-đun xuất Excel.', 'error');
      return;
    }
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const selVal = els.selLbgTeacher ? els.selLbgTeacher.value : '__ALL__';
    const targets = selVal && selVal !== '__ALL__'
      ? state.teachersList.filter((t) => t.name === selVal)
      : state.teachersList;
    if (!targets.length) {
      showToast('Không tìm thấy giáo viên được chọn.', 'error');
      return;
    }
    const monday = parseMondayDateFromEffective();
    const dateTag = formatVnDate(monday).replace(/\//g, '-');
    const cleanFilePart = (s) => String(s || '').replace(/[\\/:*?"<>|_]+/g, ' ').replace(/\s+/g, ' ').trim();

    if (targets.length === 1) {
      const t = targets[0];
      const blob = buildSmasLbgWorkbookBlob(t, monday, adjInfo);
      const fname = `Phieu bao giang SMAS - ${cleanFilePart(t.displayName || t.name)} - ${dateTag}.xlsx`;
      const dlRes = await window.ZipExporter.triggerBlobDownload(blob, fname);
      if (dlRes && !dlRes.cancelled && dlRes.ok !== false) {
        showToast(`✓ Đã xuất Phiếu báo giảng SMAS cho ${t.displayName || t.name}!`);
      }
      return;
    }

    const files = [];
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const blob = buildSmasLbgWorkbookBlob(t, monday, adjInfo);
      const ab = await blob.arrayBuffer();
      const fname = `${String(i + 1).padStart(2, '0')} - ${cleanFilePart(t.displayName || t.name)} - ${dateTag}.xlsx`;
      files.push({ name: fname, data: new Uint8Array(ab) });
    }
    const zipBlob = window.ZipExporter.buildZip(files);
    const dlRes = await window.ZipExporter.triggerBlobDownload(zipBlob, `Phieu bao giang SMAS - Toan truong - ${dateTag}.zip`);
    if (dlRes && !dlRes.cancelled && dlRes.ok !== false) {
      showToast(`✓ Đã xuất ZIP Phiếu báo giảng SMAS (${targets.length} GV)!`);
    }
  }

  async function exportLichBaoGiang(kind) {
    if (!state.fetData || !state.gridSpec || !state.teachersList.length) {
      showToast('Chưa có dữ liệu TKB để xuất Lịch báo giảng.', 'error');
      return;
    }
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const selVal = els.selLbgTeacher ? els.selLbgTeacher.value : '__ALL__';
    const targets = selVal && selVal !== '__ALL__'
      ? state.teachersList.filter((t) => t.name === selVal)
      : state.teachersList;
    if (!targets.length) {
      showToast('Không tìm thấy giáo viên được chọn.', 'error');
      return;
    }
    const monday = parseMondayDateFromEffective();
    const sat = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + Math.max(0, (state.gridSpec.columns.length || 6) - 1));
    const weekRange = `${formatVnDate(monday)} - ${formatVnDate(sat)}`;
    const schoolName = (state.settings && state.settings.schoolName) || 'Trường THPT';

    if (kind === 'excel') {
      if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
      const usedNames = new Set();
      const sheets = targets.map((t, idx) => {
        const nm = t.displayName || t.name;
        const subjs = Array.from(getTeacherSubjectsSet(t)).join(', ');
        const entries = buildLbgEntriesForTeacher(t, monday, adjInfo);
        const sheetRows = [
          [`LỊCH BÁO GIẢNG TUẦN (${weekRange})`],
          [`${schoolName} • Giáo viên: ${nm} • Môn: ${subjs} • Tổng số tiết: ${entries.length}${adjInfo && adjInfo.planCount ? ' • Đã đồng bộ Dạy thay / Học bù / Đổi giờ' : ''}`],
          ['Thứ / Ngày', 'Buổi', 'Tiết', 'Lớp', 'Môn học', 'Tên bài dạy / Nội dung', 'Ghi chú']
        ];
        if (!entries.length) {
          sheetRows.push(['(Không có tiết dạy trong tuần)', '', '', '', '', '', '']);
        } else {
          entries.forEach((e) => {
            sheetRows.push([e.dayLabel, e.session, e.period, e.classes, e.subject, '', e.note || '']);
          });
        }
        let sName = nm.replace(/[\\/*?:\[\]]/g, '').trim().slice(0, 27) || `GV ${idx + 1}`;
        let uniqueName = sName;
        let c = 1;
        while (usedNames.has(uniqueName)) {
          uniqueName = `${sName.slice(0, 24)} ${c++}`;
        }
        usedNames.add(uniqueName);
        return {
          name: uniqueName,
          rows: sheetRows,
          opts: { styled: true, headerRowIdx: 2, colWidths: [20, 10, 9, 12, 18, 36, 18] }
        };
      });
      const wb = window.ExcelTkbImporter.createWorkbook(sheets);
      const fileTag = targets.length === 1 ? ` - ${(targets[0].displayName || targets[0].name).trim()}` : ' - Toan truong';
      const dlRes = await window.ZipExporter.triggerBlobDownload(wb, `Lich bao giang${fileTag}${getEffectiveDateSuffix().replace(/_/g, ' ')}.xlsx`);
      if (dlRes && !dlRes.cancelled && dlRes.ok !== false) {
        showToast(`✓ Đã xuất Lịch báo giảng Excel (${targets.length} GV)!`);
      }
      return;
    }

    const blocks = targets.map((t, idx) => {
      const nm = t.displayName || t.name;
      const subjs = Array.from(getTeacherSubjectsSet(t)).join(', ');
      const entries = buildLbgEntriesForTeacher(t, monday, adjInfo);
      const trs = entries.length
        ? entries.map((e) => `<tr>
            <td>${escapeHtmlText(e.dayLabel)}</td>
            <td style="text-align:center;">${escapeHtmlText(e.session)}</td>
            <td style="text-align:center;">${escapeHtmlText(e.period)}</td>
            <td style="text-align:center;font-weight:700;">${escapeHtmlText(e.classes)}</td>
            <td>${escapeHtmlText(e.subject)}</td>
            <td></td>
            <td style="text-align:center;">${escapeHtmlText(e.note || '')}</td>
          </tr>`).join('')
        : '<tr><td colspan="7" style="text-align:center;color:#64748b;">Không có tiết dạy trong tuần</td></tr>';
      const pageBreak = idx < targets.length - 1 ? '<div style="page-break-after:always;"></div>' : '';
      return `
        <div style="margin-bottom:18px;">
          <h3 style="margin:0 0 4px 0;">Giáo viên: ${escapeHtmlText(nm)} — Môn: ${escapeHtmlText(subjs)} (Tổng: ${entries.length} tiết)</h3>
          <table>
            <thead>
              <tr>
                <th style="width:125px;">Thứ / Ngày</th>
                <th style="width:55px;">Buổi</th>
                <th style="width:55px;">Tiết</th>
                <th style="width:65px;">Lớp</th>
                <th style="width:110px;">Môn học</th>
                <th>Tên bài dạy / Nội dung</th>
                <th style="width:95px;">Ghi chú</th>
              </tr>
            </thead>
            <tbody>${trs}</tbody>
          </table>
        </div>${pageBreak}`;
    }).join('');
    const fileTag = targets.length === 1 ? `-${(targets[0].displayName || targets[0].name).replace(/\s+/g, '_')}` : '-ToanTruong';
    await downloadWordHtmlDoc('LỊCH BÁO GIẢNG TUẦN', `${schoolName} • Tuần: ${weekRange}`, blocks, `LichBaoGiang${fileTag}`, 'landscape');
    showToast(`✓ Đã xuất Lịch báo giảng Word (${targets.length} GV)!`);
  }

  const WEEKLY_DUTY_KEY = 'fet_weekly_duty_v1';

  function loadWeeklyDutyMap() {
    try {
      const obj = JSON.parse(localStorage.getItem(WEEKLY_DUTY_KEY) || '{}');
      return obj && typeof obj === 'object' ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function saveWeeklyDutyMap(map) {
    try { localStorage.setItem(WEEKLY_DUTY_KEY, JSON.stringify(map || {})); } catch (_) {}
    if (window.TodaySummary && typeof window.TodaySummary.refreshHomeCard === 'function') {
      window.TodaySummary.refreshHomeCard();
    }
  }

  function getWeeklyDutyTeacherBusyStatus(tName, cIdx, sIdx, adjInfo) {
    if (!tName) return { busy: false, reason: '' };
    const tObj = (state.teachersList || []).find((x) => x.name === tName);
    if (adjInfo && adjInfo.absentAllSlots && adjInfo.absentAllSlots.has(`${tName}||${cIdx}||${sIdx}`)) {
      return { busy: true, reason: 'Đang báo nghỉ buổi này' };
    }
    const cells = (adjInfo && adjInfo.teacherCellsMap && adjInfo.teacherCellsMap.has(tName))
      ? (adjInfo.teacherCellsMap.get(tName)[sIdx] || [])
      : ((tObj && tObj.timetable && tObj.timetable.cells && tObj.timetable.cells[sIdx]) || []);
    const busyPeriods = [];
    cells.forEach((rowArr, rIdx) => {
      if (Array.isArray(rowArr && rowArr[cIdx]) && rowArr[cIdx].length > 0) busyPeriods.push(rIdx + 1);
    });
    if (busyPeriods.length > 0) {
      return { busy: true, reason: `Có tiết dạy (T${busyPeriods.join(', ')})` };
    }
    return { busy: false, reason: '' };
  }

  function autoAssignWeeklyDuty() {
    if (!state.fetData || !state.gridSpec || !state.teachersList.length) {
      showToast('Chưa có dữ liệu TKB để xếp lịch trực ban!', 'error');
      return;
    }
    const perSess = Math.max(1, Math.min(2, Number(document.getElementById('selWeeklyDutyCount')?.value) || 1));
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const counts = new Map();
    state.teachersList.forEach((t) => counts.set(t.name, 0));
    const nextMap = {};

    cols.forEach((col, cIdx) => {
      sessions.forEach((sess, sIdx) => {
        const key = `${cIdx}|${sIdx}`;
        const candidates = state.teachersList.filter((t) => !getWeeklyDutyTeacherBusyStatus(t.name, cIdx, sIdx, adjInfo).busy);
        const pool = candidates.length ? candidates : state.teachersList.slice();
        pool.sort((a, b) => (counts.get(a.name) || 0) - (counts.get(b.name) || 0) || (a.totalPeriods || 0) - (b.totalPeriods || 0));
        const picked = [];
        for (let k = 0; k < perSess; k++) {
          const tObj = pool.find((x) => !picked.includes(x.name));
          if (tObj) {
            picked.push(tObj.name);
            counts.set(tObj.name, (counts.get(tObj.name) || 0) + 1);
          }
        }
        nextMap[key] = picked;
      });
    });
    saveWeeklyDutyMap(nextMap);
    renderWeeklyDutyTable();
    showToast(adjInfo && adjInfo.planCount
      ? '✓ Đã tự động xếp lịch trực ban tuần (đã đồng bộ Dạy thay / Học bù / Đổi giờ)!'
      : '✓ Đã tự động xếp lịch trực ban tuần cho các buổi trống tiết!');
  }

  function renderWeeklyDutyTable() {
    return preserveAppScroll(renderWeeklyDutyTableCore);
  }

  function renderWeeklyDutyTableCore() {
    const box = document.getElementById('weeklyDutyContainer');
    if (!box) return;
    if (!state.fetData || !state.gridSpec || !state.teachersList.length) {
      renderEmptyTkbPrompt(box, 'Chưa có dữ liệu Thời khóa biểu để xếp lịch trực ban tuần.');
      return;
    }
    const perSess = Math.max(1, Math.min(2, Number(document.getElementById('selWeeklyDutyCount')?.value) || 1));
    const map = loadWeeklyDutyMap();
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const optsHtml = (selectedName) => '<option value="">-- Trống --</option>' +
      state.teachersList.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi'))
        .map((t) => `<option value="${escapeHtmlText(t.name)}" title="${escapeHtmlText(t.displayName || t.name)}"${t.name === selectedName ? ' selected' : ''}>${escapeHtmlText(t.name)}</option>`)
        .join('');

    const rowsHtml = cols.map((col, cIdx) => {
      const sessCells = sessions.map((sess, sIdx) => {
        const key = `${cIdx}|${sIdx}`;
        const arr = Array.isArray(map[key]) ? map[key] : [];
        const selects = Array.from({ length: perSess }).map((_, k) => {
          const selVal = arr[k] || '';
          const st = selVal ? getWeeklyDutyTeacherBusyStatus(selVal, cIdx, sIdx, adjInfo) : { busy: false, reason: '' };
          const warnHtml = st.busy
            ? `<div style="font-size:10.5px;color:#b45309;font-weight:700;margin-top:2px;">⚠️ ${escapeHtmlText(st.reason)}</div>`
            : '';
          return `<div style="margin-bottom:${k < perSess - 1 ? '5px' : '0'};">
            <select class="sc-filter-select js-weekly-duty-sel" data-key="${key}" data-pos="${k}" style="width:100%;padding:4px 6px;font-size:12px;${st.busy ? 'border-color:#f59e0b;background:#fffbeb;' : ''}">${optsHtml(selVal)}</select>
            ${warnHtml}
          </div>`;
        }).join('');
        return `<td style="vertical-align:middle;">${selects}</td>`;
      }).join('');
      return `<tr><td style="font-weight:700;color:#1e3a8a;white-space:nowrap;">${escapeHtmlText(col.label)}</td>${sessCells}</tr>`;
    }).join('');

    const thSess = sessions.map((s) => `<th>${escapeHtmlText(s.label || (s.key === 'afternoon' ? 'Buổi Chiều' : 'Buổi Sáng'))}</th>`).join('');
    box.innerHTML = `
      <div style="overflow-x:auto;">
        <table class="free-table">
          <thead><tr><th style="width:110px;">Thứ</th>${thSess}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    box.querySelectorAll('.js-weekly-duty-sel').forEach((sel) => {
      sel.addEventListener('change', () => {
        const cur = loadWeeklyDutyMap();
        const k = sel.dataset.key;
        const pos = Number(sel.dataset.pos) || 0;
        if (!Array.isArray(cur[k])) cur[k] = [];
        cur[k][pos] = sel.value;
        saveWeeklyDutyMap(cur);
        renderWeeklyDutyTable();
      });
    });
  }

  async function exportWeeklyDutyWord() {
    if (!state.fetData || !state.gridSpec) return;
    const map = loadWeeklyDutyMap();
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    const perSess = Math.max(1, Math.min(2, Number(document.getElementById('selWeeklyDutyCount')?.value) || 1));
    const nameMap = new Map(state.teachersList.map((t) => [t.name, t.displayName || t.name]));
    const thSess = sessions.map((s) => `<th>${escapeHtmlText(s.label || (s.key === 'afternoon' ? 'Buổi Chiều' : 'Buổi Sáng'))}</th>`).join('');
    const rowsHtml = cols.map((col, cIdx) => {
      const tds = sessions.map((sess, sIdx) => {
        const arr = (Array.isArray(map[`${cIdx}|${sIdx}`]) ? map[`${cIdx}|${sIdx}`] : []).slice(0, perSess).map((n) => nameMap.get(n) || n).filter(Boolean);
        return `<td>${arr.length ? arr.map((x) => `<strong>${escapeHtmlText(x)}</strong>`).join('<br>') : '—'}</td>`;
      }).join('');
      return `<tr><td style="text-align:center;font-weight:bold;">${escapeHtmlText(col.label)}</td>${tds}</tr>`;
    }).join('');
    const body = `<table class="tbl"><thead><tr><th style="width:120px;">Thứ</th>${thSess}</tr></thead><tbody>${rowsHtml}</tbody></table>`;
    await downloadWordHtmlDoc('LỊCH TRỰC BAN TUẦN', `Áp dụng: ${state.settings.effectiveDate || new Date().toLocaleDateString('vi-VN')}`, body, 'Lich-Truc-Ban-Tuan', 'portrait');
  }

  function openWeeklyDutyNotifyModal() {
    if (!state.fetData || !state.gridSpec) return;
    const sender = window.SenderAssistant;
    if (!sender || typeof sender.getContact !== 'function') {
      showToast('Chưa sẵn sàng mô-đun gửi Zalo / Email.', 'error');
      return;
    }
    const map = loadWeeklyDutyMap();
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    const perSess = Math.max(1, Math.min(2, Number(document.getElementById('selWeeklyDutyCount')?.value) || 1));
    const teaMap = new Map((state.teachersList || []).map((t) => [t.name, t]));
    const dutyByTeacher = new Map();

    cols.forEach((col, cIdx) => {
      sessions.forEach((sess, sIdx) => {
        const sLbl = sess.label || (sess.key === 'afternoon' ? 'Buổi Chiều' : 'Buổi Sáng');
        const arr = (Array.isArray(map[`${cIdx}|${sIdx}`]) ? map[`${cIdx}|${sIdx}`] : []).slice(0, perSess).filter(Boolean);
        arr.forEach((tName) => {
          if (!dutyByTeacher.has(tName)) dutyByTeacher.set(tName, []);
          dutyByTeacher.get(tName).push(`${sLbl} ${col.label}`);
        });
      });
    });

    const recipients = Array.from(dutyByTeacher.entries()).map(([tName, list]) => {
      const tObj = teaMap.get(tName) || { name: tName, displayName: tName };
      const disp = tObj.displayName || tName;
      const ct = sender.getContact('teacher', tName) || {};
      return { name: tName, displayName: disp, duties: list, email: ct.email || '', zalo: ct.zalo || '' };
    }).sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));

    if (!recipients.length) {
      showToast('Chưa có giáo viên nào được xếp trong Lịch Trực ban Tuần.', 'error');
      return;
    }

    const old = document.getElementById('weeklyDutyNotifyBackdrop');
    if (old) old.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'weeklyDutyNotifyBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:16px;';
    const buildMsg = (r) => `Kính gửi thầy/cô ${r.displayName},\nNhà trường trân trọng thông báo lịch trực ban tuần (${state.settings.effectiveDate || 'tuần này'}):\n- Các buổi trực: ${r.duties.join(', ')}.\nTrân trọng cảm ơn!`;
    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(720px,96vw);max-height:88vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.3);">
        <div style="padding:12px 16px;background:linear-gradient(90deg,#5b21b6,#7c3aed);color:#fff;display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:14.5px;">📤 Gửi nhắc Lịch Trực ban Tuần (${recipients.length} GV)</strong>
          <button type="button" id="btnCloseDutyNotify" style="background:transparent;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div style="padding:12px 16px;display:flex;flex-direction:column;gap:10px;overflow-y:auto;">
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;background:#f8fafc;padding:8px 10px;border-radius:8px;border:1px solid #e2e8f0;">
            <strong style="font-size:12.5px;">Kênh gửi:</strong>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:700;cursor:pointer;"><input type="radio" name="dutyNotifyChan" value="zalo" checked /> 💬 Zalo PC</label>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:700;cursor:pointer;"><input type="radio" name="dutyNotifyChan" value="email" /> 📧 Email trực tiếp</label>
            <span id="dutyNotifyStatus" style="margin-left:auto;font-size:12px;font-weight:700;color:#2563eb;"></span>
          </div>
          <div style="max-height:260px;overflow-y:auto;border:1px solid #cbd5e1;border-radius:8px;">
            <table class="free-table" style="margin:0;">
              <thead><tr><th style="width:36px;"><input type="checkbox" id="chkDutyNotifyAll" checked /></th><th>Giáo viên</th><th>Buổi trực</th><th>Zalo / Email</th></tr></thead>
              <tbody>
                ${recipients.map((r, i) => `
                  <tr>
                    <td style="text-align:center;"><input type="checkbox" class="js-duty-notify-chk" data-idx="${i}" ${(r.zalo || r.email) ? 'checked' : ''} /></td>
                    <td><strong>${escapeHtmlText(r.displayName)}</strong></td>
                    <td style="font-size:12px;color:#1d4ed8;font-weight:700;">${escapeHtmlText(r.duties.join(', '))}</td>
                    <td style="font-size:11.5px;color:#475569;">${escapeHtmlText([r.zalo ? 'Zalo: ' + r.zalo : '', r.email ? 'Email: ' + r.email : ''].filter(Boolean).join(' • ') || 'Chưa có liên hệ')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <pre style="margin:0;padding:8px 10px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;white-space:pre-wrap;font-family:inherit;font-size:12px;color:#0f172a;">${escapeHtmlText(buildMsg(recipients[0]))}</pre>
        </div>
        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px;background:#f8fafc;">
          <button type="button" class="btn btn-sm btn-soft" id="btnCancelDutyNotify">Đóng</button>
          <button type="button" class="btn btn-sm btn-primary" id="btnRunDutyNotify" style="background:linear-gradient(135deg,#7c3aed,#2563eb);border-color:#6d28d9;font-weight:700;">🚀 Gửi các mục đã chọn</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    document.getElementById('btnCloseDutyNotify')?.addEventListener('click', close);
    document.getElementById('btnCancelDutyNotify')?.addEventListener('click', close);
    document.getElementById('chkDutyNotifyAll')?.addEventListener('change', (e) => {
      backdrop.querySelectorAll('.js-duty-notify-chk').forEach((c) => { c.checked = e.target.checked; });
    });
    document.getElementById('btnRunDutyNotify')?.addEventListener('click', async () => {
      const chan = backdrop.querySelector('input[name="dutyNotifyChan"]:checked')?.value || 'zalo';
      const picked = Array.from(backdrop.querySelectorAll('.js-duty-notify-chk:checked')).map((c) => recipients[Number(c.dataset.idx)]).filter(Boolean);
      if (!picked.length) return;
      const stEl = document.getElementById('dutyNotifyStatus');
      const btnRun = document.getElementById('btnRunDutyNotify');
      if (btnRun) btnRun.disabled = true;
      let ok = 0;
      for (let i = 0; i < picked.length; i++) {
        const r = picked[i];
        if (stEl) stEl.textContent = `Đang gửi ${i + 1}/${picked.length}: ${r.displayName}...`;
        try {
          if (chan === 'zalo' && r.zalo && typeof sender.sendZaloDirect === 'function') {
            const res = await sender.sendZaloDirect({ zaloTarget: r.zalo, message: buildMsg(r) });
            if (res && res.ok) ok++;
          } else if (chan === 'email' && r.email && typeof sender.sendEmailDirect === 'function') {
            const res = await sender.sendEmailDirect({ toEmail: r.email, subject: `Lịch trực ban tuần (${state.settings.effectiveDate || ''})`, body: buildMsg(r) });
            if (res && res.ok) ok++;
          }
        } catch (_) {}
      }
      if (stEl) stEl.textContent = `✓ Hoàn tất: đã gửi ${ok}/${picked.length} GV`;
      if (btnRun) btnRun.disabled = false;
    });
  }

  function openPrintGridA4Modal() {
    if (!state.fetData || !state.gridSpec) {
      showToast('Chưa có dữ liệu TKB để in ghép.', 'error');
      return;
    }
    const old = document.getElementById('printGridA4Backdrop');
    if (old) old.remove();
    const checkedCls = state.classesList.filter((c) => c.checked);
    const checkedTea = state.teachersList.filter((t) => t.checked);

    const backdrop = document.createElement('div');
    backdrop.id = 'printGridA4Backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:16px;';
    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(480px,95vw);overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.3);">
        <div style="padding:12px 16px;background:linear-gradient(90deg,#1e3a8a,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:14.5px;">🖨️ In ghép 2 hoặc 4 TKB trên 1 trang A4</strong>
          <button type="button" id="btnClosePrintGridA4" style="background:transparent;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div style="padding:14px 16px;display:flex;flex-direction:column;gap:12px;font-size:13px;">
          <div>
            <div style="font-weight:700;color:#1e3a8a;margin-bottom:4px;">1. Đối tượng cần in ghép:</div>
            <select id="selGridA4Scope" class="sc-filter-select" style="width:100%;padding:6px 8px;font-size:13px;">
              <option value="classes">${checkedCls.length ? `Các Lớp đang tích chọn (${checkedCls.length} lớp)` : `Toàn bộ Lớp học (${state.classesList.length} lớp)`}</option>
              <option value="teachers">${checkedTea.length ? `Các Giáo viên đang tích chọn (${checkedTea.length} GV)` : `Toàn bộ Giáo viên (${state.teachersList.length} GV)`}</option>
            </select>
          </div>
          <div>
            <div style="font-weight:700;color:#1e3a8a;margin-bottom:4px;">2. Bố cục trên 1 tờ A4:</div>
            <select id="selGridA4Layout" class="sc-filter-select" style="width:100%;padding:6px 8px;font-size:13px;">
              <option value="2">2 TKB / trang A4 ngang (1 hàng × 2 cột — cỡ vừa đọc)</option>
              <option value="4" selected>4 TKB / trang A4 ngang (2 hàng × 2 cột — tiết kiệm giấy)</option>
            </select>
          </div>
        </div>
        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px;background:#f8fafc;">
          <button type="button" class="btn btn-sm btn-soft" id="btnCancelPrintGridA4">Đóng</button>
          <button type="button" class="btn btn-sm btn-primary" id="btnRunPrintGridA4" style="font-weight:700;">📄 Tạo file Word A4 (.docx)</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    document.getElementById('btnClosePrintGridA4')?.addEventListener('click', close);
    document.getElementById('btnCancelPrintGridA4')?.addEventListener('click', close);
    document.getElementById('btnRunPrintGridA4')?.addEventListener('click', async () => {
      const scope = document.getElementById('selGridA4Scope')?.value || 'classes';
      const perPage = Number(document.getElementById('selGridA4Layout')?.value) === 2 ? 2 : 4;
      const pool = scope === 'teachers'
        ? (checkedTea.length ? checkedTea : state.teachersList)
        : (checkedCls.length ? checkedCls : state.classesList);
      if (!pool.length) return;

      const btn = document.getElementById('btnRunPrintGridA4');
      if (btn) { btn.disabled = true; btn.textContent = 'Đang tạo...'; }

      const tmpCanvas = document.createElement('canvas');
      const renderOpts = Object.assign({}, state.settings, { dpiScale: 1.5 });
      const imgs = [];
      for (let i = 0; i < pool.length; i++) {
        window.CanvasRenderer.renderTimetableToCanvas(tmpCanvas, state.gridSpec, pool[i].timetable, renderOpts);
        imgs.push(tmpCanvas.toDataURL('image/png'));
      }

      const imgStyle = perPage === 2
        ? 'width:130mm;height:auto;max-height:175mm;border:1px solid #cbd5e1;'
        : 'width:128mm;height:auto;max-height:85mm;border:1px solid #cbd5e1;';

      const pages = [];
      for (let i = 0; i < imgs.length; i += perPage) {
        const chunk = imgs.slice(i, i + perPage);
        let gridHtml = '';
        if (perPage === 2) {
          gridHtml = `<table style="width:100%;border-collapse:collapse;"><tr><td style="width:50%;text-align:center;vertical-align:top;padding:3mm;"><img src="${chunk[0]}" style="${imgStyle}" /></td><td style="width:50%;text-align:center;vertical-align:top;padding:3mm;">${chunk[1] ? `<img src="${chunk[1]}" style="${imgStyle}" />` : ''}</td></tr></table>`;
        } else {
          gridHtml = `<table style="width:100%;border-collapse:collapse;">
            <tr><td style="width:50%;text-align:center;vertical-align:top;padding:2mm;"><img src="${chunk[0]}" style="${imgStyle}" /></td><td style="width:50%;text-align:center;vertical-align:top;padding:2mm;">${chunk[1] ? `<img src="${chunk[1]}" style="${imgStyle}" />` : ''}</td></tr>
            <tr><td style="width:50%;text-align:center;vertical-align:top;padding:2mm;">${chunk[2] ? `<img src="${chunk[2]}" style="${imgStyle}" />` : ''}</td><td style="width:50%;text-align:center;vertical-align:top;padding:2mm;">${chunk[3] ? `<img src="${chunk[3]}" style="${imgStyle}" />` : ''}</td></tr>
          </table>`;
        }
        pages.push(`<div style="${i > 0 ? 'page-break-before:always;' : ''}">${gridHtml}</div>`);
      }

      const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>@page{size:297mm 210mm;margin:8mm;}@page WordSection1{size:297mm 210mm;mso-page-orientation:landscape;margin:8mm;mso-paper-source:0;}div.WordSection1{page:WordSection1;}</style></head><body><div class="WordSection1">${pages.join('')}</div></body></html>`;
      const blob = window.DocxHelper && typeof window.DocxHelper.htmlToDocxBlob === 'function'
        ? window.DocxHelper.htmlToDocxBlob(html, { orientation: orient })
        : new Blob(['\ufeff' + html], { type: 'application/msword;charset=utf-8' });
      const dlRes = await window.ZipExporter.triggerBlobDownload(blob, `In-Ghep-${perPage}TKB-A4${getEffectiveDateSuffix().replace(/_/g, '-')}.docx`);
      if (!dlRes || dlRes.cancelled || dlRes.ok === false) return;
      close();
      showToast(`✓ Đã tạo file In ghép ${perPage} TKB / trang A4 (${pool.length} mục)!`);
    });
  }

  function populateLiveTeachFilters() {
    const selD = document.getElementById('selLiveDay');
    const selS = document.getElementById('selLiveSession');
    const selP = document.getElementById('selLivePeriod');
    if (!state.gridSpec || !selD || !selS || !selP) return;
    const prevD = selD.value;
    const prevS = selS.value;
    const prevP = selP.value;

    selD.innerHTML = (state.gridSpec.columns || []).map((c, idx) =>
      `<option value="${idx}">${escapeHtmlText(c.label)}</option>`
    ).join('');
    if (prevD && Number(prevD) < state.gridSpec.columns.length) selD.value = prevD;

    selS.innerHTML = (state.gridSpec.sessions || []).map((s, idx) =>
      `<option value="${idx}">${escapeHtmlText(s.label || (s.key === 'afternoon' ? 'Chiều' : 'Sáng'))}</option>`
    ).join('');
    if (prevS && Number(prevS) < state.gridSpec.sessions.length) selS.value = prevS;

    const sIdx = Math.max(0, Number(selS.value) || 0);
    const sess = state.gridSpec.sessions[sIdx] || state.gridSpec.sessions[0];
    const rows = (sess && sess.rows) || [];
    selP.innerHTML = rows.map((r, idx) =>
      `<option value="${idx}">${escapeHtmlText(r.label || ('Tiết ' + (idx + 1)))}</option>`
    ).join('');
    if (prevP && Number(prevP) < rows.length) selP.value = prevP;
  }

  function selectLiveTeachByClock(silent) {
    const slot = getCurrentClockSlot();
    if (!slot) return;
    const selD = document.getElementById('selLiveDay');
    const selS = document.getElementById('selLiveSession');
    const selP = document.getElementById('selLivePeriod');
    if (selD) selD.value = String(slot.dayIdx);
    if (selS) selS.value = String(slot.sessIdx);
    populateLiveTeachFilters();
    if (selP) selP.value = String(slot.periodIdx);
    renderLiveTeachingNow();
    if (!silent) showToast('✓ Đã đồng bộ khung giờ hiện tại!');
  }

  function renderLiveTeachingNow() {
    const box = document.getElementById('liveTeachContainer');
    if (!box) return;
    if (!state.fetData || !state.gridSpec) {
      renderEmptyTkbPrompt(box, 'Chưa có dữ liệu Thời khóa biểu để tra cứu lớp & GV đang lên lớp.');
      return;
    }
    const selD = document.getElementById('selLiveDay');
    const selS = document.getElementById('selLiveSession');
    const selP = document.getElementById('selLivePeriod');
    const inpSearch = document.getElementById('inpLiveTeachSearch');
    const colIdx = Math.max(0, Number(selD && selD.value) || 0);
    const sessIdx = Math.max(0, Number(selS && selS.value) || 0);
    const rowIdx = Math.max(0, Number(selP && selP.value) || 0);
    const qTokens = inpSearch ? String(inpSearch.value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter(Boolean) : [];

    const col = state.gridSpec.columns[colIdx] || { label: '' };
    const sess = state.gridSpec.sessions[sessIdx] || { label: '' };
    const row = (sess.rows && sess.rows[rowIdx]) || { label: '' };
    const slotLabel = `${col.label} • ${sess.label} • ${row.label}`;
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });

    const tagColors = {
      'Dạy thay': 'background:#dcfce7;color:#166534;border:1px solid #86efac;',
      'Học bù': 'background:#e0f2fe;color:#075985;border:1px solid #7dd3fc;',
      'Đổi môn': 'background:#f3e8ff;color:#6b21a8;border:1px solid #d8b4fe;',
      'Đổi giờ': 'background:#fef3c7;color:#92400e;border:1px solid #fcd34d;',
      'Đổi buổi': 'background:#ccfbf1;color:#115e59;border:1px solid #5eead4;'
    };

    const activeRows = [];
    const emptyClasses = [];
    (state.classesList || []).forEach((cls) => {
      const cell = getDutyEffectiveClassEntries(cls, sessIdx, rowIdx, colIdx, adjInfo);
      if (!cell || !cell.length) {
        emptyClasses.push(cls.displayName || cls.name);
        return;
      }
      const clsName = cls.displayName || cls.name;
      const subjTxt = cell.map((e) => e.subject || '').filter(Boolean).join(' / ');
      const teaTxt = cell.map((e) => (e.teachers || []).join(', ')).filter(Boolean).join(' / ');
      const roomTxt = cell.map((e) => e.room || '').filter(Boolean).join(' / ');
      const tags = Array.from(new Set(cell.map((e) => e.changeTag).filter(Boolean)));
      const notes = cell.map((e) => e.changeNote).filter(Boolean).join(' • ');
      const hay = `${clsName} ${subjTxt} ${teaTxt} ${roomTxt} ${tags.join(' ')}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (qTokens.length && !qTokens.every((t) => hay.includes(t))) return;
      activeRows.push({ clsName, subjTxt, teaTxt, roomTxt, tags, notes });
    });

    const trs = activeRows.length
      ? activeRows.map((r, i) => {
          const tagHtml = r.tags.map((tg) => `<span style="display:inline-block;margin-left:5px;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700;${tagColors[tg] || 'background:#fef3c7;color:#92400e;'}">${escapeHtmlText(tg)}</span>`).join('');
          const noteHtml = r.notes ? `<div style="font-size:10.5px;color:#0369a1;font-weight:500;">↳ ${escapeHtmlText(r.notes)}</div>` : '';
          return `
          <tr${r.tags.length ? ' style="background:#f0f9ff;"' : ''}>
            <td style="text-align:center;">${i + 1}</td>
            <td style="font-weight:700;color:#1e3a8a;">${escapeHtmlText(r.clsName)}</td>
            <td style="font-weight:700;color:#0f766e;">${escapeHtmlText(r.subjTxt || '—')}${tagHtml}</td>
            <td><strong>${escapeHtmlText(r.teaTxt || '—')}</strong>${noteHtml}</td>
            <td style="color:#475569;">${escapeHtmlText(r.roomTxt || '—')}</td>
          </tr>
        `;
        }).join('')
      : '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:12px;">Không có lớp nào đang có tiết khớp bộ lọc tại khung giờ này.</td></tr>';

    const syncBadge = adjInfo && adjInfo.planCount
      ? '<span style="padding:4px 10px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-weight:700;border:1px solid #7dd3fc;">🔄 Đã đồng bộ Dạy thay / Học bù / Đổi giờ</span>'
      : '';

    box.innerHTML = `
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px;font-size:12px;align-items:center;">
        <span style="padding:4px 10px;border-radius:999px;background:#eff6ff;color:#1d4ed8;font-weight:700;">🕒 ${escapeHtmlText(slotLabel)}</span>
        <span style="padding:4px 10px;border-radius:999px;background:#ecfdf5;color:#047857;font-weight:700;">Đang lên lớp: ${activeRows.length} lớp</span>
        ${syncBadge}
        ${emptyClasses.length ? `<span style="padding:4px 10px;border-radius:999px;background:#f8fafc;color:#64748b;font-weight:600;">Lớp trống tiết: ${escapeHtmlText(emptyClasses.join(', '))}</span>` : ''}
      </div>
      <div style="overflow-x:auto;max-height:380px;overflow-y:auto;">
        <table class="free-table">
          <thead><tr><th style="width:45px;">STT</th><th style="width:100px;">Lớp</th><th style="width:140px;">Môn học</th><th>Giáo viên đang dạy</th><th style="width:120px;">Phòng học</th></tr></thead>
          <tbody>${trs}</tbody>
        </table>
      </div>
    `;
  }

  function populateRoomFilters() {
    if (!state.gridSpec || !els.selRoomDay || !els.selRoomSession || !els.selRoomPeriod) return;
    const prevD = els.selRoomDay.value;
    const prevS = els.selRoomSession.value;
    const prevP = els.selRoomPeriod.value;

    els.selRoomDay.innerHTML = (state.gridSpec.columns || []).map((c, idx) =>
      `<option value="${idx}">${escapeHtmlText(c.label)}</option>`
    ).join('');
    if (prevD && Number(prevD) < state.gridSpec.columns.length) els.selRoomDay.value = prevD;

    els.selRoomSession.innerHTML = (state.gridSpec.sessions || []).map((s, idx) =>
      `<option value="${idx}">${escapeHtmlText(s.label || (s.key === 'afternoon' ? 'Chiều' : 'Sáng'))}</option>`
    ).join('');
    if (prevS && Number(prevS) < state.gridSpec.sessions.length) els.selRoomSession.value = prevS;

    const sIdx = Math.max(0, Number(els.selRoomSession.value) || 0);
    const sess = state.gridSpec.sessions[sIdx] || state.gridSpec.sessions[0];
    const rows = (sess && sess.rows) || [];
    els.selRoomPeriod.innerHTML = rows.map((r, idx) =>
      `<option value="${idx}">${escapeHtmlText(r.label || ('Tiết ' + (idx + 1)))}</option>`
    ).join('');
    if (prevP && Number(prevP) < rows.length) els.selRoomPeriod.value = prevP;
  }

  function renderRoomLookup() {
    if (!els.roomLookupResultContainer) return;
    if (!state.fetData || !state.gridSpec) {
      els.roomLookupResultContainer.innerHTML = '<div style="padding:14px;color:#64748b;">Chưa có dữ liệu TKB.</div>';
      return;
    }
    const allRoomsSet = new Set();
    const longRooms = state.fetData.fetLongNames && state.fetData.fetLongNames.rooms;
    if (longRooms instanceof Map) {
      longRooms.forEach((v, k) => { if (k) allRoomsSet.add(k); });
    } else if (longRooms && typeof longRooms === 'object') {
      Object.keys(longRooms).forEach((k) => { if (k) allRoomsSet.add(k); });
    }

    const weekConflicts = [];
    const slotUsage = new Map();
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });

    (state.classesList || []).forEach((clsObj) => {
      (state.gridSpec.columns || []).forEach((col, colIdx) => {
        (state.gridSpec.sessions || []).forEach((sess, sessIdx) => {
          (sess.rows || []).forEach((rowDef, rowIdx) => {
            const items = getDutyEffectiveClassEntries(clsObj, sessIdx, rowIdx, colIdx, adjInfo) || [];
            items.forEach((it) => {
              const rm = String(it.room || '').trim();
              if (!rm) return;
              allRoomsSet.add(rm);
              const k = `${colIdx}|${sessIdx}|${rowIdx}`;
              if (!slotUsage.has(k)) slotUsage.set(k, new Map());
              const rMap = slotUsage.get(k);
              if (!rMap.has(rm)) rMap.set(rm, []);
              rMap.get(rm).push({
                cls: clsObj.displayName || clsObj.name,
                subject: it.subject || '',
                teachers: (it.teachers || []).join(', ')
              });
            });
          });
        });
      });
    });

    slotUsage.forEach((rMap, k) => {
      const [cIdx, sIdx, rIdx] = k.split('|').map(Number);
      rMap.forEach((list, rm) => {
        const distinctClasses = Array.from(new Set(list.map((x) => x.cls)));
        if (distinctClasses.length >= 2) {
          const colLbl = (state.gridSpec.columns[cIdx] && state.gridSpec.columns[cIdx].label) || '';
          const sessObj = state.gridSpec.sessions[sIdx];
          const sLbl = (sessObj && sessObj.label) || '';
          const pLbl = (sessObj && sessObj.rows[rIdx] && sessObj.rows[rIdx].label) || '';
          weekConflicts.push({ room: rm, slot: `${colLbl} • ${sLbl} ${pLbl}`, classes: distinctClasses.join(', ') });
        }
      });
    });

    const allRooms = Array.from(allRoomsSet).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    if (!allRooms.length) {
      els.roomLookupResultContainer.innerHTML = '<div style="padding:12px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b;">File XML hiện tại chưa có thông tin gán <strong>Phòng học (&lt;Room&gt;)</strong> cho các tiết dạy.</div>';
      return;
    }

    const colIdx = Math.max(0, Number(els.selRoomDay && els.selRoomDay.value) || 0);
    const sessIdx = Math.max(0, Number(els.selRoomSession && els.selRoomSession.value) || 0);
    const rowIdx = Math.max(0, Number(els.selRoomPeriod && els.selRoomPeriod.value) || 0);
    const curMap = slotUsage.get(`${colIdx}|${sessIdx}|${rowIdx}`) || new Map();

    const freeRooms = [];
    const busyRooms = [];
    allRooms.forEach((rm) => {
      const used = curMap.get(rm);
      if (used && used.length) busyRooms.push({ room: rm, used });
      else freeRooms.push(rm);
    });

    const conflictHtml = weekConflicts.length
      ? `<div style="margin-bottom:10px;padding:10px 12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;">
          <strong>⚠️ Cảnh báo trùng phòng trong tuần (${weekConflicts.length} lượt):</strong>
          <ul style="margin:6px 0 0 18px;padding:0;font-size:12.5px;">
            ${weekConflicts.map((w) => `<li>Phòng <strong>${escapeHtmlText(w.room)}</strong> (${escapeHtmlText(w.slot)}): trùng lớp <strong>${escapeHtmlText(w.classes)}</strong></li>`).join('')}
          </ul>
        </div>`
      : `<div style="margin-bottom:10px;padding:8px 12px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:12.5px;">
          ✓ Không phát hiện phòng học nào bị trùng tiết trong toàn tuần.
        </div>`;

    const freeChips = freeRooms.length
      ? freeRooms.map((rm) => `<span style="display:inline-block;padding:4px 10px;margin:3px;border-radius:999px;background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;font-weight:600;font-size:12px;">${escapeHtmlText(rm)}</span>`).join('')
      : '<span style="color:#64748b;font-size:12.5px;">Không có phòng trống ở tiết này.</span>';

    const busyRows = busyRooms.length
      ? busyRooms.map((b) => {
          const detail = b.used.map((u) => `${escapeHtmlText(u.cls)} — ${escapeHtmlText(u.subject)}${u.teachers ? ' (' + escapeHtmlText(u.teachers) + ')' : ''}`).join('<br>');
          const isDup = new Set(b.used.map((u) => u.cls)).size >= 2;
          return `<tr style="${isDup ? 'background:#fef2f2;' : ''}">
            <td style="font-weight:700;color:${isDup ? '#dc2626' : '#0f172a'};">${escapeHtmlText(b.room)}${isDup ? ' ⚠️' : ''}</td>
            <td>${detail}</td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="2" style="text-align:center;color:#64748b;">Chưa có phòng nào được sử dụng ở tiết này.</td></tr>';

    els.roomLookupResultContainer.innerHTML = `
      ${conflictHtml}
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:10px;font-size:12.5px;">
        <span style="padding:4px 10px;border-radius:6px;background:#f1f5f9;font-weight:700;">Tổng phòng: ${allRooms.length}</span>
        <span style="padding:4px 10px;border-radius:6px;background:#ecfdf5;color:#047857;font-weight:700;">Phòng trống: ${freeRooms.length}</span>
        <span style="padding:4px 10px;border-radius:6px;background:#eff6ff;color:#1d4ed8;font-weight:700;">Đang sử dụng: ${busyRooms.length}</span>
      </div>
      <div style="margin-bottom:10px;padding:10px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;">
        <div style="font-weight:700;font-size:12.5px;color:#065f46;margin-bottom:6px;">Phòng trống tại tiết đang chọn:</div>
        <div>${freeChips}</div>
      </div>
      <div style="overflow-x:auto;">
        <table class="free-table">
          <thead><tr><th style="width:140px;">Phòng đang dùng</th><th>Lớp • Môn • Giáo viên</th></tr></thead>
          <tbody>${busyRows}</tbody>
        </table>
      </div>`;
  }

  function excelColLetter(idx) {
    if (window.ExcelTkbImporter && typeof window.ExcelTkbImporter.idxToCol === 'function') {
      return window.ExcelTkbImporter.idxToCol(idx);
    }
    let s = '';
    let n = idx;
    while (n >= 0) {
      s = String.fromCharCode((n % 26) + 65) + s;
      n = Math.floor(n / 26) - 1;
    }
    return s;
  }

  function buildMergedTimetableSheet(sheetName, title, subTitle, entitiesList, cellFormatter, colWidth) {
    const header = ['Thứ', 'Buổi', 'Tiết', ...entitiesList.map((e) => e.displayName || e.name)];
    const sheetRows = [[title], [subTitle], header];
    const lastCol = excelColLetter(3 + entitiesList.length - 1);
    const merges = [`A1:${lastCol}1`, `A2:${lastCol}2`];
    let rNum = 4;

    (state.gridSpec.columns || []).forEach((col, colIdx) => {
      const totalDayRows = (state.gridSpec.sessions || []).reduce((acc, s) => acc + (s.rows || []).length, 0);
      if (totalDayRows > 1) merges.push(`A${rNum}:A${rNum + totalDayRows - 1}`);
      (state.gridSpec.sessions || []).forEach((sess, sessIdx) => {
        const isAfternoon = sess.key === 'afternoon';
        const sLabel = isAfternoon ? 'CHIỀU' : 'SÁNG';
        const labelStyle = isAfternoon ? 12 : 10;
        const cellStyle = isAfternoon ? 13 : 11;
        const sessRows = sess.rows || [];
        if (sessRows.length > 1) merges.push(`B${rNum}:B${rNum + sessRows.length - 1}`);
        sessRows.forEach((rowDef, rowIdx) => {
          const row = [
            { v: sessIdx === 0 && rowIdx === 0 ? col.label : '', s: 4 },
            { v: rowIdx === 0 ? sLabel : '', s: labelStyle },
            { v: rowDef.label || String(rowIdx + 1), s: labelStyle }
          ];
          entitiesList.forEach((ent) => {
            const effTt = getOutputTimetable(ent.timetable);
            const cells = effTt && effTt.cells;
            const items = (cells && cells[sessIdx] && cells[sessIdx][rowIdx] && cells[sessIdx][rowIdx][colIdx]) || [];
            row.push({ v: cellFormatter(items), s: cellStyle });
          });
          sheetRows.push(row);
          rNum++;
        });
      });
    });

    const colWidths = [11, 9, 7, ...entitiesList.map(() => colWidth || 18)];
    return {
      name: sheetName,
      rows: sheetRows,
      opts: { styled: true, headerRowIdx: 2, merges, freezeRows: 3, freezeCols: 3, colWidths, orientation: 'landscape' }
    };
  }

  function formatClassCellForExcel(items) {
    if (!items || !items.length) return '';
    return items.map((it) => {
      const tNames = (it.teachers || []).join('/');
      const rm = it.room ? ` [${it.room}]` : '';
      return `${it.subject || ''}${tNames ? ' (' + tNames + ')' : ''}${rm}`;
    }).join('; ');
  }

  function formatTeacherCellForExcel(items) {
    if (!items || !items.length) return '';
    return items.map((it) => {
      const cls = Array.isArray(it.students) && it.students.length ? it.students.join('/') : (it.className || '');
      const rm = it.room ? ` [${it.room}]` : '';
      return `${cls}${it.subject ? ' (' + it.subject + ')' : ''}${rm}`;
    }).join('; ');
  }

  function buildPerEntityVerticalSheet(sheetName, entityPrefix, entitiesList, cellFormatter) {
    const cols = state.gridSpec.columns || [];
    const lastCol = excelColLetter(2 + cols.length - 1);
    const rows = [];
    const merges = [];
    entitiesList.forEach((ent, eIdx) => {
      if (eIdx > 0) rows.push([]);
      const titleRowIdx = rows.length + 1;
      const titleRow = [{ v: `${entityPrefix}: ${ent.displayName || ent.name}`, s: 8 }];
      for (let k = 1; k < 2 + cols.length; k++) titleRow.push({ v: '', s: 8 });
      rows.push(titleRow);
      merges.push(`A${titleRowIdx}:${lastCol}${titleRowIdx}`);
      rows.push(['Buổi', 'Tiết', ...cols.map((c) => c.label)].map((h) => ({ v: h, s: 2 })));
      (state.gridSpec.sessions || []).forEach((sess, sessIdx) => {
        const isAfternoon = sess.key === 'afternoon';
        const sLabel = isAfternoon ? 'CHIỀU' : 'SÁNG';
        const labelStyle = isAfternoon ? 12 : 10;
        const cellStyle = isAfternoon ? 13 : 11;
        const sessRows = sess.rows || [];
        const stR = rows.length + 1;
        if (sessRows.length > 1) merges.push(`A${stR}:A${stR + sessRows.length - 1}`);
        sessRows.forEach((rowDef, rowIdx) => {
          const row = [
            { v: rowIdx === 0 ? sLabel : '', s: labelStyle },
            { v: rowDef.label || String(rowIdx + 1), s: labelStyle }
          ];
          cols.forEach((_, colIdx) => {
            const effTt = getOutputTimetable(ent.timetable);
            const cells = effTt && effTt.cells;
            const items = (cells && cells[sessIdx] && cells[sessIdx][rowIdx] && cells[sessIdx][rowIdx][colIdx]) || [];
            row.push({ v: cellFormatter(items), s: cellStyle });
          });
          rows.push(row);
        });
      });
    });
    const colWidths = [10, 7, ...cols.map(() => 20)];
    return {
      name: sheetName,
      rows,
      opts: { styled: true, rawGrid: true, merges, colWidths, orientation: 'landscape' }
    };
  }

  function getTeacherPrimarySubject(t) {
    const subjs = Array.from(getTeacherSubjectsSet(t));
    const tcm = window.ToChuyenMon;
    const rec = tcm && tcm.findStaffForTeacher
      ? tcm.findStaffForTeacher(t.name, t.displayName || t.name, new Set(subjs))
      : null;
    if (rec && rec.subject) return String(rec.subject).trim();
    const isSecondary = (s) => /^(hđtn|hdtn|gdđp|gddp|chào cờ|shl|ôn|ontn)/i.test(String(s || '').trim());
    const main = subjs.filter((s) => !isSecondary(s)).sort((a, b) => a.localeCompare(b, 'vi'));
    if (main.length) return main[0];
    return subjs.sort((a, b) => a.localeCompare(b, 'vi'))[0] || 'Khác';
  }

  function getTeacherDeptName(t) {
    const subjs = getTeacherSubjectsSet(t);
    const tcm = window.ToChuyenMon;
    const rec = tcm && tcm.findStaffForTeacher
      ? tcm.findStaffForTeacher(t.name, t.displayName || t.name, subjs)
      : null;
    return rec && rec.dept ? String(rec.dept).trim() : '';
  }

  function sortTeachersBySubject(list) {
    const tcm = window.ToChuyenMon;
    const depts = tcm && tcm.getDepartments ? tcm.getDepartments() : [];
    const deptRank = new Map();
    depts.forEach((d, idx) => deptRank.set(String(d.name || '').trim(), idx));
    return list.slice().sort((a, b) => {
      const da = getTeacherDeptName(a);
      const db = getTeacherDeptName(b);
      const ra = deptRank.has(da) ? deptRank.get(da) : (da ? 998 : 999);
      const rb = deptRank.has(db) ? deptRank.get(db) : (db ? 998 : 999);
      if (ra !== rb) return ra - rb;
      if (da !== db) return da.localeCompare(db, 'vi');
      const sa = getTeacherPrimarySubject(a);
      const sb = getTeacherPrimarySubject(b);
      const cmpSubj = sa.localeCompare(sb, 'vi');
      if (cmpSubj !== 0) return cmpSubj;
      return (a.displayName || a.name).localeCompare(b.displayName || b.name, 'vi');
    });
  }

  function buildMasterTkbExcelBlob() {
    if (!state.fetData || !state.gridSpec || !state.classesList.length) return null;
    if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return null;
    const classes = state.classesList.slice().sort((a, b) => (a.displayName || a.name).localeCompare(b.displayName || b.name, 'vi', { numeric: true }));
    const teachers = sortTeachersBySubject(state.teachersList);
    const schoolName = (state.settings && state.settings.schoolName) || 'Trường THPT';
    const semester = (state.settings && state.settings.semester) || '';
    const eff = (state.settings && state.settings.effectiveDate) || '';
    const subTitle = `${schoolName}${semester ? ' • ' + semester : ''}${eff ? ' • Áp dụng từ: ' + eff : ''}`;

    const sheets = [
      buildMergedTimetableSheet(
        'TKB_CacLop',
        'THỜI KHÓA BIỂU TỔNG HỢP CÁC LỚP TOÀN TRƯỜNG',
        subTitle,
        classes,
        formatClassCellForExcel,
        18
      )
    ];
    if (teachers.length) {
      sheets.unshift(
        buildMergedTimetableSheet(
          'TKB_GiaoVien',
          'THỜI KHÓA BIỂU TỔNG HỢP GIÁO VIÊN TOÀN TRƯỜNG',
          subTitle,
          teachers,
          formatTeacherCellForExcel,
          20
        )
      );
      sheets.push(
        buildPerEntityVerticalSheet(
          'TKB_TungGiaoVien',
          'Giáo viên',
          teachers,
          formatTeacherCellForExcel
        )
      );
    }
    if (classes.length) {
      sheets.push(
        buildPerEntityVerticalSheet(
          'TKB_TungLop',
          'Lớp',
          classes,
          formatClassCellForExcel
        )
      );
    }
    const blob = window.ExcelTkbImporter.createWorkbook(sheets);
    return {
      blob,
      filename: `Master-TKB-ToanTruong${getEffectiveDateSuffix()}.xlsx`,
      count: classes.length
    };
  }

  function buildDeptTkbExcelBlob(deptName) {
    if (!state.fetData || !state.gridSpec || !state.teachersList.length || !deptName) return null;
    if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return null;
    const deptTeachers = sortTeachersBySubject(state.teachersList.filter((t) => {
      const subjs = getTeacherSubjectsSet(t);
      const rec = window.ToChuyenMon && window.ToChuyenMon.findStaffForTeacher
        ? window.ToChuyenMon.findStaffForTeacher(t.name, t.displayName || t.name, subjs)
        : null;
      return !!(rec && rec.dept === deptName);
    }));
    if (!deptTeachers.length) return null;

    const schoolName = (state.settings && state.settings.schoolName) || 'Trường THPT';
    const semester = (state.settings && state.settings.semester) || '';
    const eff = (state.settings && state.settings.effectiveDate) || '';
    const subTitle = `${schoolName}${semester ? ' • ' + semester : ''}${eff ? ' • Áp dụng từ: ' + eff : ''}`;
    const safeDept = String(deptName).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ToCM';
    const sheet = buildMergedTimetableSheet(
      'TKB_To_CM',
      `THỜI KHÓA BIỂU TỔ CHUYÊN MÔN: ${String(deptName).toUpperCase()}`,
      subTitle,
      deptTeachers,
      formatTeacherCellForExcel,
      20
    );
    const blob = window.ExcelTkbImporter.createWorkbook([sheet]);
    return {
      blob,
      filename: `TKB-To-${safeDept}${getEffectiveDateSuffix()}.xlsx`,
      count: deptTeachers.length
    };
  }

  async function exportMasterTkbExcel() {
    const res = buildMasterTkbExcelBlob();
    if (!res) {
      showToast('Chưa có dữ liệu TKB các lớp để xuất Master TKB.', 'error');
      return;
    }
    const dlRes = await window.ZipExporter.triggerBlobDownload(res.blob, res.filename);
    if (dlRes && !dlRes.cancelled && dlRes.ok !== false) {
      showToast(`✓ Đã xuất Master TKB (${res.count} lớp)!`);
    }
  }

  async function copyCurrentZaloText() {
    if (!state.fetData || !state.gridSpec) {
      showToast('Chưa có dữ liệu TKB để sao chép!', 'error');
      return;
    }
    const isTea = state.selectedType === 'teacher';
    const pool = isTea ? state.teachersList : state.classesList;
    const entity = pool.find((x) => x.name === state.selectedName) || pool[0];
    if (!entity || !entity.timetable) return;

    const title = `${isTea ? '👩‍🏫 TKB GIÁO VIÊN' : '🏫 TKB LỚP'}: ${(entity.displayName || entity.name).toUpperCase()}`;
    const eff = state.settings.effectiveDate ? ` (Áp dụng từ ${state.settings.effectiveDate})` : '';
    const lines = [`📅 ${title}${eff}`];
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];

    const effTt = getOutputTimetable(entity.timetable);
    cols.forEach((col, cIdx) => {
      const dayParts = [];
      sessions.forEach((sess, sIdx) => {
        const sLbl = sIdx === 1 ? '🌇 Chiều' : '☀️ Sáng';
        const rows = (effTt && effTt.cells && effTt.cells[sIdx]) || [];
        const pItems = [];
        rows.forEach((rowArr, rIdx) => {
          const cell = rowArr && rowArr[cIdx];
          if (!Array.isArray(cell) || !cell.length) return;
          const desc = cell.map((e) => {
            if (isTea) {
              const cls = (e.students || []).join('/');
              return `${cls}${e.subject ? ' - ' + e.subject : ''}`;
            }
            const tea = (e.teachers || []).join(', ');
            return `${e.subject || ''}${tea ? ' (' + tea + ')' : ''}`;
          }).join(' / ');
          pItems.push(`T${rIdx + 1}: ${desc}`);
        });
        if (pItems.length) dayParts.push(`  ${sLbl}: ${pItems.join(' | ')}`);
      });
      if (dayParts.length) {
        lines.push(`▸ ${col.label}:`);
        lines.push(...dayParts);
      }
    });

    const text = lines.join('\n');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast(`✓ Đã copy TKB dạng chữ Zalo của ${entity.displayName || entity.name}!`);
    } catch (_) {
      showToast('Không thể copy tự động vào clipboard.', 'error');
    }
  }

  function renderPedagogyAudit() {
    const box = document.getElementById('auditPedagogyContainer');
    if (!box) return;
    if (!state.fetData || !state.gridSpec) {
      box.innerHTML = '';
      return;
    }
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    const sameDaySplit = [];
    const peBadSlot = [];
    const teaFiveStraight = [];
    const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const isPeSubj = (s) => {
      const n = norm(s);
      return n.includes('gdtc') || n.includes('the duc') || n.includes('gdqpan') || n.includes('quoc phong');
    };

    (state.classesList || []).forEach((cls) => {
      const clsDisp = cls.displayName || cls.name;
      cols.forEach((col, cIdx) => {
        const morningSubjs = new Set();
        const afternoonSubjs = new Set();
        sessions.forEach((sess, sIdx) => {
          const grid = (cls.timetable && cls.timetable.sessions && cls.timetable.sessions[sIdx] && cls.timetable.sessions[sIdx].grid) || [];
          grid.forEach((rowArr, rIdx) => {
            const cell = rowArr && rowArr[cIdx];
            if (!Array.isArray(cell) || !cell.length) return;
            cell.forEach((e) => {
              const subj = String(e.subject || '').trim();
              if (!subj) return;
              if (sIdx === 0) morningSubjs.add(subj);
              else afternoonSubjs.add(subj);
              if (isPeSubj(subj) && ((sIdx === 0 && rIdx === 4) || (sIdx === 1 && rIdx === 0))) {
                peBadSlot.push(`${clsDisp} (${col.label} ${sIdx === 0 ? 'Sáng T5' : 'Chiều T1'} — ${subj})`);
              }
            });
          });
        });
        morningSubjs.forEach((subj) => {
          if (afternoonSubjs.has(subj)) {
            sameDaySplit.push(`${clsDisp} (${col.label} — môn ${subj} học cả Sáng & Chiều)`);
          }
        });
      });
    });

    (state.teachersList || []).forEach((t) => {
      const disp = t.displayName || t.name;
      cols.forEach((col, cIdx) => {
        sessions.forEach((sess, sIdx) => {
          const cells = (t.timetable && t.timetable.cells && t.timetable.cells[sIdx]) || [];
          if (cells.length >= 5) {
            let busy5 = true;
            for (let r = 0; r < 5; r++) {
              if (!Array.isArray(cells[r] && cells[r][cIdx]) || !cells[r][cIdx].length) { busy5 = false; break; }
            }
            if (busy5) teaFiveStraight.push(`${disp} (${col.label} ${sIdx === 0 ? 'Sáng' : 'Chiều'}: 5 tiết liền)`);
          }
        });
      });
    });

    const totalWarn = sameDaySplit.length + peBadSlot.length + teaFiveStraight.length;
    box.innerHTML = `
      <details ${totalWarn > 0 ? 'open' : ''} style="background:#fffbeb;border:1px solid #fcd34d;border-left:4px solid #d97706;border-radius:10px;padding:8px 12px;">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:#92400e;list-style:none;">
          🩺 Kiểm tra sư phạm TKB chuyên sâu: ${totalWarn === 0 ? '✓ Đạt chuẩn (0 lưu ý)' : `⚠️ Phát hiện ${totalWarn} điểm cần lưu ý (Trùng môn S/C: ${sameDaySplit.length} • Thể dục/QP giờ nắng: ${peBadSlot.length} • GV dạy 5 tiết liền: ${teaFiveStraight.length})`} ▾
        </summary>
        ${totalWarn === 0 ? '<div style="margin-top:6px;font-size:12px;color:#047857;">TKB phân bố hợp lý về mặt sư phạm!</div>' : `
          <div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;font-size:12px;">
            <div style="background:#fff;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;">
              <strong style="color:#b45309;">1. Học cùng 1 môn cả Sáng &amp; Chiều (${sameDaySplit.length}):</strong>
              <div style="margin-top:4px;max-height:140px;overflow-y:auto;color:#334155;">${sameDaySplit.length ? sameDaySplit.map((x) => `• ${escapeHtmlText(x)}`).join('<br>') : '<span style="color:#059669;">Không có</span>'}</div>
            </div>
            <div style="background:#fff;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;">
              <strong style="color:#b45309;">2. GDTC / GDQPAN rơi Tiết 5 Sáng hoặc Tiết 1 Chiều (${peBadSlot.length}):</strong>
              <div style="margin-top:4px;max-height:140px;overflow-y:auto;color:#334155;">${peBadSlot.length ? peBadSlot.map((x) => `• ${escapeHtmlText(x)}`).join('<br>') : '<span style="color:#059669;">Không có</span>'}</div>
            </div>
            <div style="background:#fff;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;">
              <strong style="color:#b45309;">3. GV dạy liên tục 5 tiết/buổi không nghỉ (${teaFiveStraight.length}):</strong>
              <div style="margin-top:4px;max-height:140px;overflow-y:auto;color:#334155;">${teaFiveStraight.length ? teaFiveStraight.map((x) => `• ${escapeHtmlText(x)}`).join('<br>') : '<span style="color:#059669;">Không có</span>'}</div>
            </div>
          </div>
        `}
      </details>
    `;
    return {
      totalWarn,
      sameDaySplitCount: sameDaySplit.length,
      peBadSlotCount: peBadSlot.length,
      teaFiveStraightCount: teaFiveStraight.length
    };
  }

  function computeSubBalanceRows(monthFilter) {
    let hist = [];
    try {
      const raw = JSON.parse(localStorage.getItem('tkb_tool_history_v1') || '[]');
      if (Array.isArray(raw)) hist = raw;
    } catch (_) {}
    const filtered = (monthFilter && monthFilter !== 'ALL')
      ? hist.filter((b) => String((b && b.date) || '').startsWith(monthFilter))
      : hist;
    const map = new Map();
    const ensure = (name) => {
      const k = String(name || '').trim();
      if (!k) return null;
      if (!map.has(k)) map.set(k, { name: k, absent: 0, subbed: 0 });
      return map.get(k);
    };
    filtered.forEach((batch) => {
      (batch && Array.isArray(batch.items) ? batch.items : []).forEach((it) => {
        const m = (it && it.meta) || {};
        const isMakeup = m.kind === 'Học bù / Dạy bù' || m.kind === 'Dạy bù' || (it && it.action && it.action.type === 'add');
        if (isMakeup) return; // Tiết dạy bù là dạy bù giờ của chính mình, không tính vào bù trừ dạy thay cho người khác
        if (m.fromTeacher) { const o = ensure(m.fromTeacher); if (o) o.absent++; }
        if (m.toTeacher) { const o = ensure(m.toTeacher); if (o) o.subbed++; }
        if (m.extraSub && m.extraSub.teacher) { const o = ensure(m.extraSub.teacher); if (o) o.subbed++; }
      });
    });
    const dispMap = new Map((state.teachersList || []).map((t) => [t.name, t.displayName || t.name]));
    return {
      months: Array.from(new Set(hist.map((b) => String((b && b.date) || '').slice(0, 7)).filter(Boolean))).sort().reverse(),
      rows: Array.from(map.values()).map((r) => ({
        name: dispMap.get(r.name) || r.name,
        absent: r.absent,
        subbed: r.subbed,
        net: r.subbed - r.absent
      })).sort((a, b) => b.net - a.net || a.name.localeCompare(b.name, 'vi'))
    };
  }

  function renderSubBalanceTable() {
    const box = document.getElementById('subBalanceContainer');
    const sel = document.getElementById('selSubBalanceMonth');
    if (!box) return;
    const prevM = sel ? sel.value : 'ALL';
    const { months, rows } = computeSubBalanceRows(prevM);
    if (sel) {
      sel.innerHTML = '<option value="ALL">Tất cả các tháng</option>' +
        months.map((m) => `<option value="${m}"${m === prevM ? ' selected' : ''}>Tháng ${m.slice(5, 7)}/${m.slice(0, 4)}</option>`).join('');
    }
    if (!rows.length) {
      box.innerHTML = '<div style="padding:14px;text-align:center;color:#64748b;font-size:12.5px;">Chưa có dữ liệu trong Nhật ký Dạy thay (hãy chốt lịch ở tab Phân công Dạy thay để hệ thống tự tổng hợp bù trừ).</div>';
      return;
    }
    box.innerHTML = `
      <div style="overflow-x:auto;max-height:360px;overflow-y:auto;">
        <table class="free-table" style="margin:0;">
          <thead><tr><th style="width:42px;">STT</th><th>Giáo viên</th><th style="width:110px;text-align:center;">Số tiết nghỉ</th><th style="width:120px;text-align:center;">Số tiết dạy thay</th><th style="width:125px;text-align:center;">Bù trừ (+/-)</th></tr></thead>
          <tbody>
            ${rows.map((r, i) => `
              <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td><strong>${escapeHtmlText(r.name)}</strong></td>
                <td style="text-align:center;color:${r.absent ? '#b91c1c' : '#64748b'};font-weight:700;">${r.absent}</td>
                <td style="text-align:center;color:${r.subbed ? '#047857' : '#64748b'};font-weight:700;">${r.subbed}</td>
                <td style="text-align:center;font-weight:700;color:${r.net > 0 ? '#047857' : (r.net < 0 ? '#dc2626' : '#475569')};">${r.net > 0 ? '+' + r.net : r.net}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  async function exportSubBalanceExcel() {
    const sel = document.getElementById('selSubBalanceMonth');
    const m = sel ? sel.value : 'ALL';
    const { rows } = computeSubBalanceRows(m);
    if (!rows.length || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) {
      showToast('Chưa có dữ liệu Nhật ký Dạy thay để xuất.', 'error');
      return;
    }
    const sRows = [
      ['BẢNG TỔNG HỢP BÙ TRỪ NGHỈ DẠY & DẠY THAY'],
      [`Phạm vi: ${m === 'ALL' ? 'Tất cả các tháng' : 'Tháng ' + m.slice(5, 7) + '/' + m.slice(0, 4)} • Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`],
      ['STT', 'Giáo viên', 'Số tiết nghỉ', 'Số tiết dạy thay', 'Chênh lệch bù trừ (+/-)']
    ];
    rows.forEach((r, i) => sRows.push([i + 1, r.name, r.absent, r.subbed, r.net]));
    const wb = window.ExcelTkbImporter.createWorkbook([
      { name: 'Bu_Tru_Day_Thay', rows: sRows, opts: { styled: true, headerRowIdx: 2, colWidths: [6, 26, 15, 16, 22] } }
    ]);
    await window.ZipExporter.triggerBlobDownload(wb, `Bu-Tru-Day-Thay-${m}.xlsx`);
  }

  function openSuggestAllDeptMeetingsModal() {
    if (!state.fetData || !state.gridSpec || !state.teachersList.length) {
      showToast('Chưa có dữ liệu TKB để gợi ý lịch họp Tổ CM.', 'error');
      return;
    }
    const depts = (window.ToChuyenMon && window.ToChuyenMon.getDepartments) ? window.ToChuyenMon.getDepartments() : [];
    if (!depts.length) {
      showToast('Chưa có danh sách Tổ chuyên môn (hãy thiết lập ở tab Danh bạ & Cài đặt).', 'error');
      return;
    }
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    const teaMap = new Map(state.teachersList.map((t) => [t.name, t]));
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    const usedSlots = new Set();
    const results = [];

    depts.forEach((d) => {
      const membersSet = getGroupMembersSet('dept:' + d.name);
      const members = Array.from(membersSet).map((n) => teaMap.get(n)).filter(Boolean);
      const freeSlots = [];
      if (members.length) {
        cols.forEach((col, cIdx) => {
          sessions.forEach((sess, sIdx) => {
            const rows = (sess && sess.rows) || [];
            rows.forEach((rowDef, rIdx) => {
              const allFree = members.every((t) => {
                if (adjInfo && adjInfo.absentAllSlots && adjInfo.absentAllSlots.has(`${t.name}||${cIdx}||${sIdx}`)) return false;
                const tCells = getTeacherEffectiveCells(t, adjInfo);
                const cells = tCells[sIdx] || [];
                const cell = cells[rIdx] && cells[rIdx][cIdx];
                return !Array.isArray(cell) || cell.length === 0;
              });
              if (allFree) {
                freeSlots.push({
                  key: `${cIdx}|${sIdx}|${rIdx}`,
                  label: `${col.label} • ${sIdx === 1 ? 'Chiều' : 'Sáng'} — ${rowDef.label || ('Tiết ' + (rIdx + 1))}`
                });
              }
            });
          });
        });
      }
      const picked = freeSlots.find((s) => !usedSlots.has(s.key)) || freeSlots[0] || null;
      if (picked) usedSlots.add(picked.key);
      results.push({
        dept: d.name,
        memberCount: members.length,
        suggested: picked ? picked.label : 'Không có tiết trống chung cả tổ',
        otherCount: Math.max(0, freeSlots.length - 1),
        allSample: freeSlots.slice(0, 4).map((x) => x.label).join('; ')
      });
    });

    const old = document.getElementById('deptMeetingModalBackdrop');
    if (old) old.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'deptMeetingModalBackdrop';
    backdrop.className = 'mp-dept-meet-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:16px;';
    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(780px,96vw);max-height:88vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.3);">
        <div style="padding:12px 16px;background:linear-gradient(90deg,#1e3a8a,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:14.5px;">🏢 Gợi ý Lịch Sinh hoạt Chuyên môn toàn trường (Không trùng giờ BGH dự)</strong>
          <button type="button" id="btnCloseDeptMeet" style="background:transparent;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div style="padding:14px 16px;overflow-y:auto;">
          <table class="free-table" style="margin:0;">
            <thead><tr><th style="width:40px;">STT</th><th>Tổ chuyên môn</th><th style="width:65px;text-align:center;">Số GV</th><th>Khung giờ đề xuất (Không trùng tổ khác)</th><th>Các phương án khác</th></tr></thead>
            <tbody>
              ${results.map((r, i) => `
                <tr>
                  <td style="text-align:center;">${i + 1}</td>
                  <td><strong>${escapeHtmlText(r.dept)}</strong></td>
                  <td style="text-align:center;">${r.memberCount}</td>
                  <td style="font-weight:700;color:${r.suggested.includes('Không') ? '#b91c1c' : '#047857'};">${escapeHtmlText(r.suggested)}</td>
                  <td style="font-size:11.5px;color:#475569;">${escapeHtmlText(r.allSample || '—')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px;background:#f8fafc;">
          <button type="button" class="btn btn-sm btn-soft" id="btnCancelDeptMeet">Đóng</button>
          <button type="button" class="btn btn-sm btn-primary" id="btnExportDeptMeetWord" style="font-weight:700;">📄 Xuất Word (A4)</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    document.getElementById('btnCloseDeptMeet')?.addEventListener('click', close);
    document.getElementById('btnCancelDeptMeet')?.addEventListener('click', close);
    // Không tự đóng popup khi click vào vùng tối nền
    document.getElementById('btnExportDeptMeetWord')?.addEventListener('click', async () => {
      const tbl = `<table class="tbl"><thead><tr><th style="width:40px;">STT</th><th>Tổ chuyên môn</th><th style="width:65px;">Số GV</th><th>Khung giờ sinh hoạt đề xuất</th><th>Ghi chú / Phương án dự phòng</th></tr></thead><tbody>${results.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td><td><strong>${escapeHtmlText(r.dept)}</strong></td><td style="text-align:center;">${r.memberCount}</td><td><strong>${escapeHtmlText(r.suggested)}</strong></td><td>${escapeHtmlText(r.allSample || '')}</td></tr>`).join('')}</tbody></table>`;
      await downloadWordHtmlDoc('LỊCH SINH HOẠT TỔ CHUYÊN MÔN TOÀN TRƯỜNG', `Áp dụng theo TKB ${state.settings.effectiveDate || ''}`, tbl, 'Lich-Sinh-Hoat-To-CM', 'landscape');
    });
  }

  // ==================== ĐỐI CHIẾU ĐƠN BÁO NGHỈ GV TỪ WEB ====================
  let webLeaveSelectedWeekIso = '';
  let webLeaveSelectedWeekSessionId = '';
  let webLeaveLastSyncMeta = { configured: false, ok: false, fromCache: true, fetchedAt: 0, error: '' };
  let auditCompareSessionId = '';
  let auditCompareForActiveId = '';
  let lastAuditSessionDiff = null;
  const auditSessionPeriodCountCache = new Map();

  function getSessionEffIsoForAudit(sess) {
    if (!sess) return '';
    const tryParse = (txt) => {
      const s = String(txt || '').trim();
      if (!s) return '';
      return parseAnyDateToIso(s) || parseAnyDateToIso(extractEffectiveDateFromFileName(s));
    };
    return tryParse(sess.effectiveDate) || tryParse(sess.name) || tryParse(sess.sourceFileName) || '';
  }

  function pickDefaultCompareSessionId() {
    const list = (Array.isArray(state.savedSessions) ? state.savedSessions : [])
      .filter((s) => s && s.id && s.id !== state.activeSessionId);
    if (!list.length) return '';
    const actEffIso = getActiveTkbEffectiveStatus().effIso || '';
    const withMeta = list.map((s) => ({
      s,
      effIso: getSessionEffIsoForAudit(s),
      upd: Number(s.updatedAt) || 0
    }));
    if (actEffIso) {
      const earlier = withMeta
        .filter((x) => x.effIso && x.effIso < actEffIso)
        .sort((a, b) => b.effIso.localeCompare(a.effIso) || (b.upd - a.upd));
      if (earlier.length) return earlier[0].s.id;
    }
    withMeta.sort((a, b) => (b.effIso || '').localeCompare(a.effIso || '') || (b.upd - a.upd));
    return withMeta[0].s.id;
  }

  async function getPeriodCountsForSavedSession(sessId) {
    if (!sessId || !window.SessionStore) return null;
    const sess = await window.SessionStore.getSession(sessId);
    if (!sess || !sess.payload) return null;
    const cacheKey = `${sess.id}|${sess.updatedAt || 0}|${state.settings.hideVirtualPeriods !== false ? 'hv1' : 'hv0'}`;
    if (auditSessionPeriodCountCache.has(cacheKey)) {
      return auditSessionPeriodCountCache.get(cacheKey);
    }
    let fData = null;
    try {
      if (sess.sourceKind === 'fet' && sess.payload.xmlString && window.FETParser) {
        fData = window.FETParser.parseFetXml(sess.payload.xmlString);
        if (sess.payload.auxXmlString && fData) {
          window.FETParser.mergeActivitiesXml(fData, sess.payload.auxXmlString);
        }
      } else if (sess.payload.serializedFetData && window.SessionStore.deserializeFetData) {
        fData = window.SessionStore.deserializeFetData(sess.payload.serializedFetData);
      }
    } catch (_) {
      return null;
    }
    if (!fData || !window.FETParser) return null;

    const filterOpts = getVirtualFilterOpts();
    const gSpec = window.FETParser.buildGridSpec(fData, {
      sessionMode: state.settings.sessionMode,
      morningPeriodCount: state.settings.morningPeriodCount,
      alwaysShowTwoSessions: state.settings.alwaysShowTwoSessions,
      emptyAfternoonPeriods: state.settings.morningPeriodCount,
      renumberAfternoon: state.settings.renumberAfternoon,
      weekdayFormat: state.settings.weekdayFormat,
      customWeekdays: state.settings.customWeekdays
    });
    const resolver = window.FETParser.createNameResolver(fData, {
      useLongNames: state.settings.useLongNames,
      useFetLongNames: state.settings.useFetLongNames,
      customTeachers: state.nameMaps.teachers,
      customSubjects: state.nameMaps.subjects,
      customClasses: state.nameMaps.classes
    });
    const isVirt = typeof window.FETParser.isVirtualEntityName === 'function'
      ? (nm) => window.FETParser.isVirtualEntityName(nm, filterOpts)
      : () => false;

    const teacherCounts = new Map();
    (fData.teachers || []).forEach((t) => {
      const raw = typeof t === 'string' ? t : (t && t.name);
      if (!raw || isVirt(raw)) return;
      const tt = window.FETParser.buildEntityTimetable(fData, gSpec, 'teacher', raw, resolver, filterOpts);
      teacherCounts.set(raw, {
        name: raw,
        display: (tt && tt.displayName) || formatTeacherDisplayName(raw),
        total: (tt && tt.stats && Number(tt.stats.totalPeriods)) || 0
      });
    });

    const classCounts = new Map();
    const levelKey = state.settings.studentLevel || 'auto';
    let rawClasses = (fData.studentSets && (fData.studentSets[levelKey] || fData.studentSets.auto)) || [];
    if (!Array.isArray(rawClasses) || !rawClasses.length) {
      rawClasses = (fData.studentSets && fData.studentSets.auto) || [];
    }
    rawClasses.forEach((c) => {
      const raw = typeof c === 'string' ? c : (c && c.name);
      if (!raw || isVirt(raw)) return;
      const tt = window.FETParser.buildEntityTimetable(fData, gSpec, 'class', raw, resolver, filterOpts);
      classCounts.set(raw, {
        name: raw,
        display: (tt && tt.displayName) || raw,
        total: (tt && tt.stats && Number(tt.stats.totalPeriods)) || 0
      });
    });

    const effIso = getSessionEffIsoForAudit(sess);
    const res = {
      sessionId: sess.id,
      sessionName: sess.name || sess.sourceFileName || sess.id,
      effVn: effIso ? formatIsoDateVn(effIso) : '',
      teacherCounts,
      classCounts
    };
    auditSessionPeriodCountCache.set(cacheKey, res);
    return res;
  }

  async function computeSessionLoadDiffAsync(targetCompareId) {
    if (!targetCompareId || !state.fetData) return null;
    const prev = await getPeriodCountsForSavedSession(targetCompareId);
    if (!prev) return null;

    const currTea = new Map();
    (state.teachersList || []).forEach((t) => {
      currTea.set(t.name, { name: t.name, display: t.displayName || formatTeacherDisplayName(t.name), total: t.totalPeriods || 0 });
    });
    const allTeaKeys = new Set([...prev.teacherCounts.keys(), ...currTea.keys()]);
    const teacherDiffs = [];
    allTeaKeys.forEach((k) => {
      const p = prev.teacherCounts.get(k);
      const c = currTea.get(k);
      const pv = p ? p.total : 0;
      const cv = c ? c.total : 0;
      if (pv !== cv) {
        teacherDiffs.push({
          name: (c && c.display) || (p && p.display) || k,
          prev: pv,
          curr: cv,
          delta: cv - pv
        });
      }
    });
    teacherDiffs.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.name.localeCompare(b.name, 'vi'));

    const currCls = new Map();
    (state.classesList || []).forEach((c) => {
      currCls.set(c.name, { name: c.name, display: c.displayName || c.name, total: c.totalPeriods || 0 });
    });
    const allClsKeys = new Set([...prev.classCounts.keys(), ...currCls.keys()]);
    const classDiffs = [];
    allClsKeys.forEach((k) => {
      const p = prev.classCounts.get(k);
      const c = currCls.get(k);
      const pv = p ? p.total : 0;
      const cv = c ? c.total : 0;
      if (pv !== cv) {
        classDiffs.push({
          name: (c && c.display) || (p && p.display) || k,
          prev: pv,
          curr: cv,
          delta: cv - pv
        });
      }
    });
    classDiffs.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.name.localeCompare(b.name, 'vi'));

    return {
      compareSessionId: prev.sessionId,
      compareSessionName: prev.sessionName,
      compareEffVn: prev.effVn,
      teacherDiffs,
      classDiffs
    };
  }

  function parseAnyDateToIso(str) {
    const s = String(str || '').trim();
    if (!s) return '';
    let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
    if (m) {
      return `${m[1]}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[3])).padStart(2, '0')}`;
    }
    m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
    if (m) {
      return `${m[3]}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
    }
    return '';
  }

  function getWeekMondayIsoFromDate(isoDate) {
    const iso = parseAnyDateToIso(isoDate);
    if (!iso) return '';
    const p = iso.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2], 12, 0, 0);
    if (isNaN(d.getTime())) return '';
    const dow = d.getDay();
    const diff = dow === 0 ? -6 : 1 - dow;
    d.setDate(d.getDate() + diff);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatIsoDateVn(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
  }

  function getIsoWeekdayInfo(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return { dow: -1, colIdx: -1, label: '' };
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
    const dow = d.getDay(); // 0=CN, 1=T2..6=T7
    const labels = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return { dow, colIdx: dow >= 1 && dow <= 6 ? dow - 1 : -1, label: labels[dow] || '' };
  }

  function getDefaultAuditLeaveWeekIso() {
    const activeEff = getActiveTkbEffectiveStatus().effIso;
    const effIso = activeEff || parseAnyDateToIso(state.settings && state.settings.effectiveDate);
    if (effIso) {
      const mon = getWeekMondayIsoFromDate(effIso);
      if (mon) return mon;
    }
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return getWeekMondayIsoFromDate(todayIso);
  }

  function formatLeaveScopeVi(entry) {
    const scope = String((entry && entry.scope) || 'full');
    if (scope === 'full') return 'Cả ngày (Sáng + Chiều)';
    if (scope === 'morning') return 'Cả buổi Sáng';
    if (scope === 'afternoon') return 'Cả buổi Chiều';
    const parts = [];
    const m = Array.isArray(entry && entry.morningPeriods) ? entry.morningPeriods : [];
    const a = Array.isArray(entry && entry.afternoonPeriods) ? entry.afternoonPeriods : [];
    if (m.length) parts.push(`Sáng T${m.join(', ')}`);
    if (a.length) parts.push(`Chiều T${a.join(', ')}`);
    return parts.length ? parts.join(' • ') : 'Tiết lẻ';
  }

  function normalizeLeaveTeacherKey(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function resolveTeacherItemForLeave(entry) {
    const list = Array.isArray(state.teachersList) ? state.teachersList : [];
    if (!list.length || !entry) return null;
    const rawName = String(entry.teacherName || '').trim();
    const rawDisp = String(entry.teacherDisplay || '').trim();
    let hit = list.find((t) => t.name === rawName);
    if (hit) return hit;
    const nName = normalizeLeaveTeacherKey(rawName);
    const nDisp = normalizeLeaveTeacherKey(rawDisp);
    hit = list.find((t) => {
      const k1 = normalizeLeaveTeacherKey(t.name);
      const k2 = normalizeLeaveTeacherKey(formatTeacherDisplayName(t.name));
      return (nName && (k1 === nName || k2 === nName)) || (nDisp && (k1 === nDisp || k2 === nDisp));
    });
    return hit || null;
  }

  function computeWebLeaveConflicts(entries, targetWeekStartIso) {
    const allEntries = Array.isArray(entries) ? entries : [];
    const activeEntries = allEntries.filter((e) => e && e.status !== 'rejected' && parseAnyDateToIso(e.date));
    const weekSet = new Set();
    const defaultWeek = getDefaultAuditLeaveWeekIso();
    if (defaultWeek) weekSet.add(defaultWeek);
    activeEntries.forEach((e) => {
      const wk = parseAnyDateToIso(e.weekStart) || getWeekMondayIsoFromDate(e.date);
      if (wk) weekSet.add(wk);
    });
    const availableWeeks = Array.from(weekSet).sort().reverse();
    const weekIso = parseAnyDateToIso(targetWeekStartIso) || defaultWeek;

    const weekEntries = activeEntries.filter((e) => {
      const wk = parseAnyDateToIso(e.weekStart) || getWeekMondayIsoFromDate(e.date);
      return wk === weekIso;
    });

    const conflicts = [];
    const gridCols = (state.gridSpec && Array.isArray(state.gridSpec.columns)) ? state.gridSpec.columns : [];
    const findGridColIdx = (dowColIdx) => {
      if (dowColIdx < 0) return -1;
      if (gridCols.length > dowColIdx) return dowColIdx;
      return -1;
    };

    weekEntries.forEach((entry) => {
      const tItem = resolveTeacherItemForLeave(entry);
      if (!tItem || !tItem.timetable || !Array.isArray(tItem.timetable.cells)) return;
      const wd = getIsoWeekdayInfo(entry.date);
      const colIdx = findGridColIdx(wd.colIdx);
      if (colIdx < 0) return;

      const scope = String(entry.scope || 'full');
      const mPeriods = (scope === 'full' || scope === 'morning')
        ? [1, 2, 3, 4, 5]
        : (Array.isArray(entry.morningPeriods) ? entry.morningPeriods.map(Number).filter((n) => n >= 1 && n <= 10) : []);
      const aPeriods = (scope === 'full' || scope === 'afternoon')
        ? [1, 2, 3, 4, 5]
        : (Array.isArray(entry.afternoonPeriods) ? entry.afternoonPeriods.map(Number).filter((n) => n >= 1 && n <= 10) : []);

      const hitLessons = [];
      const checkSession = (sessIdx, periods) => {
        const sessGrid = tItem.timetable.cells[sessIdx];
        if (!Array.isArray(sessGrid)) return;
        periods.forEach((pNum) => {
          const rIdx = pNum - 1;
          const row = sessGrid[rIdx];
          if (!Array.isArray(row)) return;
          const cellItems = row[colIdx];
          if (!Array.isArray(cellItems) || !cellItems.length) return;
          cellItems.forEach((it) => {
            if (!it) return;
            const cls = (Array.isArray(it.students) && it.students.length
              ? it.students.filter(Boolean).join('/')
              : String(it.className || it.student || it.group || '')).trim();
            const subj = String(it.subject || '').trim();
            hitLessons.push({
              sessionIdx: sessIdx,
              sessionLabel: sessIdx === 0 ? 'Sáng' : 'Chiều',
              period: pNum,
              className: cls,
              subject: subj
            });
          });
        });
      };

      checkSession(0, mPeriods);
      checkSession(1, aPeriods);

      if (hitLessons.length > 0) {
        conflicts.push({
          entry,
          teacherName: tItem.name,
          teacherDisplay: formatTeacherDisplayName(tItem.name),
          dateIso: entry.date,
          dateVn: formatIsoDateVn(entry.date),
          weekdayLabel: wd.label,
          weekStart: weekIso,
          priority: entry.priority === 'prefer' ? 'prefer' : 'must',
          reason: String(entry.reason || '').trim(),
          status: String(entry.status || 'pending'),
          alreadySubstituted: entry.status === 'substituted',
          scopeLabel: formatLeaveScopeVi(entry),
          hitLessons
        });
      }
    });

    conflicts.sort((a, b) => {
      const rank = (x) => (x.alreadySubstituted ? 2 : (x.priority === 'must' ? 0 : 1));
      return (rank(a) - rank(b))
        || String(a.dateIso).localeCompare(String(b.dateIso))
        || a.teacherDisplay.localeCompare(b.teacherDisplay, 'vi');
    });

    const mustCount = conflicts.filter((c) => !c.alreadySubstituted && c.priority === 'must').length;
    const preferCount = conflicts.filter((c) => !c.alreadySubstituted && c.priority === 'prefer').length;
    const subCount = conflicts.filter((c) => c.alreadySubstituted).length;

    return {
      weekIso,
      weekVn: formatIsoDateVn(weekIso),
      availableWeeks,
      weekEntriesCount: weekEntries.length,
      totalActiveEntries: activeEntries.length,
      conflicts,
      mustCount,
      preferCount,
      subCount
    };
  }

  function openWebLeaveConflictModal(initialRes, opts) {
    const old = document.getElementById('webLeaveConflictBackdrop');
    if (old) old.remove();
    const options = opts || {};

    let currentRes = initialRes;
    const backdrop = document.createElement('div');
    backdrop.id = 'webLeaveConflictBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10020;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:14px;';

    const renderBody = () => {
      const r = currentRes;
      const hasMust = r.mustCount > 0;
      const hdrBg = hasMust
        ? 'linear-gradient(135deg,#b91c1c,#dc2626)'
        : (r.preferCount > 0 ? 'linear-gradient(135deg,#b45309,#d97706)' : 'linear-gradient(135deg,#0f766e,#0d9488)');
      const weekOptionsHtml = (r.availableWeeks || []).map((wk) => {
        const lbl = `Tuần từ Thứ 2 (${formatIsoDateVn(wk)})${wk === getDefaultAuditLeaveWeekIso() ? ' — Tuần TKB đang mở' : ''}`;
        return `<option value="${escapeHtmlText(wk)}" ${wk === r.weekIso ? 'selected' : ''}>${escapeHtmlText(lbl)}</option>`;
      }).join('');

      const rowsHtml = r.conflicts.length
        ? r.conflicts.map((c, idx) => {
            const badge = c.alreadySubstituted
              ? '<span class="free-badge" style="background:#dcfce7;color:#166534;">✓ Đã dạy thay</span>'
              : (c.priority === 'must'
                ? '<span class="free-badge" style="background:#fee2e2;color:#b91c1c;font-weight:700;">🔴 Bắt buộc</span>'
                : '<span class="free-badge" style="background:#fef3c7;color:#92400e;font-weight:700;">🟡 Ưu tiên</span>');
            const lessonsTxt = c.hitLessons.map((l) => `<strong>${l.sessionLabel} T${l.period}</strong>${l.className ? ` (${escapeHtmlText(l.className)}${l.subject ? ` - ${escapeHtmlText(l.subject)}` : ''})` : ''}`).join('<br>');
            return `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td><strong>${escapeHtmlText(c.teacherDisplay)}</strong></td>
                <td style="white-space:nowrap;"><strong>${escapeHtmlText(c.weekdayLabel)}</strong><br><span style="font-size:11.5px;color:#475569;">${escapeHtmlText(c.dateVn)}</span></td>
                <td>
                  <div style="font-weight:700;color:#0f172a;">${escapeHtmlText(c.scopeLabel)}</div>
                  ${c.reason ? `<div style="font-size:11.5px;color:#64748b;margin-top:2px;">Lý do: ${escapeHtmlText(c.reason)}</div>` : ''}
                </td>
                <td style="font-size:12px;color:#b91c1c;line-height:1.45;">${lessonsTxt}</td>
                <td style="text-align:center;">${badge}</td>
              </tr>
            `;
          }).join('')
        : `<tr><td colspan="6" style="text-align:center;padding:18px;color:#047857;font-weight:700;">✅ Không có giáo viên nào bị xếp tiết trùng đơn báo nghỉ trong tuần từ ${escapeHtmlText(r.weekVn)} (${r.weekEntriesCount} đơn đã đối chiếu).</td></tr>`;

      const syncNote = webLeaveLastSyncMeta.fromCache && webLeaveLastSyncMeta.fetchedAt
        ? `Đang dùng bản lưu đệm (${new Date(webLeaveLastSyncMeta.fetchedAt).toLocaleString('vi-VN')})${webLeaveLastSyncMeta.error ? ` — ${webLeaveLastSyncMeta.error}` : ''}`
        : (webLeaveLastSyncMeta.fetchedAt ? `Đã đồng bộ từ Web lúc ${new Date(webLeaveLastSyncMeta.fetchedAt).toLocaleTimeString('vi-VN')}` : '');

      backdrop.innerHTML = `
        <div style="background:#fff;border-radius:14px;width:min(960px,96vw);max-height:88vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,0.34);">
          <div style="padding:12px 16px;background:${hdrBg};color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div>
              <div style="font-size:15px;font-weight:700;">⚠️ Cảnh báo TKB trùng đơn Báo nghỉ GV (từ Web)</div>
              <div style="font-size:12px;opacity:0.92;margin-top:2px;">
                ${options.sourceLabel ? `File: ${escapeHtmlText(options.sourceLabel)} • ` : ''}
                Phát hiện <strong>${r.mustCount}</strong> bắt buộc, <strong>${r.preferCount}</strong> ưu tiên${r.subCount ? `, ${r.subCount} đã dạy thay` : ''} / ${r.weekEntriesCount} đơn tuần từ ${escapeHtmlText(r.weekVn)}
              </div>
            </div>
            <button type="button" id="btnCloseWebLeaveModalX" style="background:rgba(255,255,255,0.2);border:none;color:#fff;border-radius:8px;padding:4px 10px;cursor:pointer;font-weight:700;">✕</button>
          </div>
          <div style="padding:10px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <label style="font-size:12px;font-weight:700;color:#334155;">Tuần đối chiếu:</label>
              <select id="selWebLeaveModalWeek" style="padding:4px 9px;border-radius:8px;border:1.5px solid #cbd5e1;font-size:12px;font-weight:700;background:#fff;">${weekOptionsHtml}</select>
              <button type="button" id="btnRefreshWebLeaveModal" class="btn btn-sm btn-soft" style="font-weight:700;">🔄 Tải mới từ Web</button>
            </div>
            <div style="font-size:11.5px;color:#64748b;">${escapeHtmlText(syncNote)}</div>
          </div>
          <div style="padding:12px 16px;overflow-y:auto;flex:1;">
            <table class="free-tbl">
              <thead>
                <tr>
                  <th style="width:42px;">STT</th>
                  <th style="width:165px;">Giáo viên</th>
                  <th style="width:110px;">Ngày nghỉ</th>
                  <th style="width:205px;">Khung xin nghỉ &amp; Lý do</th>
                  <th>Tiết đang bị dính trên TKB</th>
                  <th style="width:110px;">Mức độ</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
          <div style="padding:10px 16px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" id="btnWebLeaveGoSwap" class="btn btn-sm btn-soft" style="border-color:#93c5fd;color:#1d4ed8;background:#eff6ff;font-weight:700;">🔁 Mở Đổi tiết 1–1</button>
              <button type="button" id="btnWebLeaveGoSub" class="btn btn-sm btn-soft" style="border-color:#6ee7b7;color:#065f46;background:#ecfdf5;font-weight:700;">🔄 Mở Phân công Dạy thay</button>
            </div>
            <button type="button" id="btnCloseWebLeaveModal" class="btn btn-sm btn-primary" style="font-weight:700;padding:6px 16px;">Đóng</button>
          </div>
        </div>
      `;

      const close = () => backdrop.remove();
      document.getElementById('btnCloseWebLeaveModalX')?.addEventListener('click', close);
      document.getElementById('btnCloseWebLeaveModal')?.addEventListener('click', close);
      document.getElementById('selWebLeaveModalWeek')?.addEventListener('change', (ev) => {
        const wk = ev.target.value;
        webLeaveSelectedWeekIso = wk;
        const cached = window.CloudSync && window.CloudSync.getCachedLeaveEntries ? window.CloudSync.getCachedLeaveEntries() : { entries: [] };
        currentRes = computeWebLeaveConflicts(cached.entries, wk);
        renderBody();
      });
      document.getElementById('btnRefreshWebLeaveModal')?.addEventListener('click', async () => {
        const btn = document.getElementById('btnRefreshWebLeaveModal');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang tải...'; }
        if (window.CloudSync && typeof window.CloudSync.fetchLeaveEntries === 'function') {
          const fetched = await window.CloudSync.fetchLeaveEntries({ forceRefresh: true });
          webLeaveLastSyncMeta = fetched;
          currentRes = computeWebLeaveConflicts(fetched.entries, currentRes.weekIso);
          renderBody();
          renderAuditReport();
        }
      });
      document.getElementById('btnWebLeaveGoSwap')?.addEventListener('click', () => {
        close();
        document.querySelector('.main-nav-tab[data-main-tab="audit"]')?.click();
        setTimeout(() => {
          document.querySelector('[data-audit-subtab="tools"]')?.click();
        }, 60);
      });
      document.getElementById('btnWebLeaveGoSub')?.addEventListener('click', () => {
        close();
        document.querySelector('.main-nav-tab[data-main-tab="substitute"]')?.click();
      });
    };

    document.body.appendChild(backdrop);
    renderBody();
  }

  async function runWebLeaveCheckOnUpload(sourceLabel) {
    if (!state.fetData || !window.CloudSync || typeof window.CloudSync.fetchLeaveEntries !== 'function') return;
    try {
      const fetched = await window.CloudSync.fetchLeaveEntries({ forceRefresh: true, timeoutMs: 6500 });
      webLeaveLastSyncMeta = fetched;
      if (!fetched.configured && (!fetched.entries || !fetched.entries.length)) return;
      webLeaveSelectedWeekIso = getDefaultAuditLeaveWeekIso();
      const res = computeWebLeaveConflicts(fetched.entries, webLeaveSelectedWeekIso);
      const curTab = document.querySelector('.main-nav-tab.active')?.dataset?.mainTab;
      if (curTab === 'audit') renderAuditReport();
      if (res.mustCount > 0 || res.preferCount > 0) {
        openWebLeaveConflictModal(res, { sourceLabel });
      } else if (res.weekEntriesCount > 0) {
        showToast(`✓ Đã đối chiếu ${res.weekEntriesCount} đơn báo nghỉ tuần ${res.weekVn}: 0 GV bị xếp trùng!`);
      }
    } catch (_) {}
  }

  function renderAuditSessionDiffHtml(diffRes, otherSessions, selectedId) {
    if (!otherSessions || !otherSessions.length) {
      return `
        <div id="auditSecSessionDiff" class="audit-diff-box">
          <div class="audit-diff-head">
            <span class="audit-diff-title">🔄 Soát biến động tổng tiết so với phiên TKB trước</span>
          </div>
          <div style="font-size:12.5px;color:#64748b;padding:8px 12px;">Hiện mới có 1 phiên TKB nên chưa có phiên trước để đối chiếu biến động số tiết.</div>
        </div>
      `;
    }
    const optsHtml = otherSessions.map((s) => {
      const effIso = getSessionEffIsoForAudit(s);
      const effTag = effIso ? ` (${formatIsoDateVn(effIso)})` : '';
      return `<option value="${escapeHtmlText(s.id)}" ${s.id === selectedId ? 'selected' : ''}>${escapeHtmlText((s.name || s.sourceFileName || s.id) + effTag)}</option>`;
    }).join('');
    const teaCount = diffRes ? diffRes.teacherDiffs.length : 0;
    const clsCount = diffRes ? diffRes.classDiffs.length : 0;
    const bodyHtml = !diffRes
      ? '<div style="font-size:12.5px;color:#64748b;padding:10px 12px;">⏳ Đang đối chiếu tổng tiết với phiên TKB trước...</div>'
      : (teaCount === 0 && clsCount === 0
        ? `<div style="font-size:12.5px;color:#047857;font-weight:700;padding:10px 12px;">✅ Tổng số tiết của toàn bộ Giáo viên và Lớp khớp 100% so với <em>${escapeHtmlText(diffRes.compareSessionName)}</em>.</div>`
        : `
          <div style="padding:10px 12px;display:flex;flex-direction:column;gap:10px;">
            ${clsCount ? `
              <div>
                <div style="font-size:12.5px;font-weight:700;color:#b45309;margin-bottom:5px;">🏫 Lớp thay đổi tổng tiết (${clsCount} lớp):</div>
                <div class="audit-diff-pills">
                  ${diffRes.classDiffs.map((c) => `<span class="audit-diff-pill ${c.delta > 0 ? 'is-up' : 'is-down'}"><strong>${escapeHtmlText(c.name)}</strong>: ${c.prev} → ${c.curr} <em>(${c.delta > 0 ? '+' + c.delta : c.delta})</em></span>`).join('')}
                </div>
              </div>
            ` : '<div style="font-size:12px;color:#047857;font-weight:700;">✅ Toàn bộ các Lớp giữ nguyên tổng số tiết.</div>'}
            ${teaCount ? `
              <div>
                <div style="font-size:12.5px;font-weight:700;color:#1e3a8a;margin-bottom:5px;">👩‍🏫 Giáo viên thay đổi tổng tiết (${teaCount} GV):</div>
                <div class="audit-diff-pills">
                  ${diffRes.teacherDiffs.map((t) => `<span class="audit-diff-pill ${t.delta > 0 ? 'is-up' : 'is-down'}"><strong>${escapeHtmlText(t.name)}</strong>: ${t.prev} → ${t.curr} <em>(${t.delta > 0 ? '+' + t.delta : t.delta})</em></span>`).join('')}
                </div>
              </div>
            ` : '<div style="font-size:12px;color:#047857;font-weight:700;">✅ Toàn bộ Giáo viên giữ nguyên tổng số tiết.</div>'}
          </div>
        `);

    return `
      <div id="auditSecSessionDiff" class="audit-diff-box">
        <div class="audit-diff-head">
          <span class="audit-diff-title">🔄 Soát biến động tổng tiết so với phiên TKB trước</span>
          <select id="selAuditCompareSession" class="audit-diff-sel" title="Chọn phiên TKB trước để đối chiếu tổng tiết">${optsHtml}</select>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderAuditReport() {
    return preserveAppScroll(renderAuditReportCore);
  }

  function renderAuditReportCore() {
    if (!els.auditResultContainer) return;
    const pedRes = renderPedagogyAudit() || { totalWarn: 0, sameDaySplitCount: 0, peBadSlotCount: 0, teaFiveStraightCount: 0 };
    const data = computeAuditData();
    if (!data) {
      renderEmptyTkbPrompt(els.auditResultContainer, 'Chưa có dữ liệu Thời khóa biểu để kiểm tra & trực ban.');
      return;
    }

    const curActId = state.activeSessionId || '';
    if (webLeaveSelectedWeekSessionId !== curActId) {
      webLeaveSelectedWeekSessionId = curActId;
      webLeaveSelectedWeekIso = '';
    }
    if (auditCompareForActiveId !== curActId) {
      auditCompareForActiveId = curActId;
      auditCompareSessionId = pickDefaultCompareSessionId();
      lastAuditSessionDiff = null;
    }

    const cachedLeave = window.CloudSync && typeof window.CloudSync.getCachedLeaveEntries === 'function'
      ? window.CloudSync.getCachedLeaveEntries()
      : { entries: [], fetchedAt: 0 };
    if (cachedLeave.fetchedAt && !webLeaveLastSyncMeta.fetchedAt) {
      webLeaveLastSyncMeta = { configured: true, ok: true, fromCache: true, fetchedAt: cachedLeave.fetchedAt, error: '' };
    }
    const targetLeaveWeek = webLeaveSelectedWeekIso || getDefaultAuditLeaveWeekIso();
    const leaveRes = computeWebLeaveConflicts(cachedLeave.entries, targetLeaveWeek);
    const leavePendingConflicts = leaveRes.mustCount + leaveRes.preferCount;

    const teachersWithGaps = data.teacherGaps.filter((x) => x.totalGaps > 0);
    const totalGapsSum = teachersWithGaps.reduce((acc, x) => acc + x.totalGaps, 0);
    const noonRushList = Array.isArray(data.teacherNoonRush) ? data.teacherNoonRush : [];
    const noonRushSlots = noonRushList.reduce((acc, x) => acc + (x.count || 0), 0);

    // Tính điểm Sức khỏe TKB (0-100) minh bạch
    let penalty = 0;
    penalty += Math.min(50, data.teacherConflicts.length * 25);
    penalty += Math.min(36, leaveRes.mustCount * 12);
    penalty += Math.min(15, data.unusualClasses.length * 5);
    penalty += Math.min(12, leaveRes.preferCount * 4);
    penalty += Math.min(12, noonRushSlots * 2);
    penalty += Math.min(10, Math.round(totalGapsSum * 0.5));
    penalty += Math.min(8, Math.round(data.teacherHeavySchedules.length * 0.5));
    penalty += Math.min(8, pedRes.totalWarn * 1);
    const healthScore = Math.max(0, Math.min(100, Math.round(100 - penalty)));
    const blockingRed = data.teacherConflicts.length + leaveRes.mustCount;
    const healthTone = blockingRed > 0 ? 'is-blocked' : (healthScore >= 85 ? 'is-ready' : 'is-warn');
    const healthVerdict = blockingRed > 0
      ? `🔴 Chưa nên phát hành — Cần xử lý ${blockingRed} lỗi đỏ`
      : (healthScore >= 85 ? '✅ Sẵn sàng phát hành' : '🟡 Có thể phát hành — Nên tối ưu thêm');
    const effSt = getActiveTkbEffectiveStatus();
    const effSub = effSt.effVn ? `Áp dụng từ ${effSt.effVn}` : (state.loadedFileName || 'TKB hiện hành');

    const otherSessions = (Array.isArray(state.savedSessions) ? state.savedSessions : [])
      .filter((s) => s && s.id && s.id !== curActId);
    if (!otherSessions.some((s) => s.id === auditCompareSessionId)) {
      auditCompareSessionId = pickDefaultCompareSessionId();
    }
    const diffReady = lastAuditSessionDiff && lastAuditSessionDiff.compareSessionId === auditCompareSessionId ? lastAuditSessionDiff : null;
    const diffTotalChanged = diffReady ? (diffReady.teacherDiffs.length + diffReady.classDiffs.length) : null;

    const healthCardHtml = `
      <div id="auditHealthCard" class="audit-health-card ${healthTone}">
        <div class="audit-health-head">
          <div class="audit-health-head-left">
            <div class="audit-health-title">🩺 Sức khỏe TKB trước khi phát hành</div>
            <div class="audit-health-sub">${escapeHtmlText(effSub)} • ${state.classesList.length} lớp • ${state.teachersList.length} GV</div>
          </div>
          <div class="audit-health-score-wrap">
            <span class="audit-health-score">${healthScore}/100</span>
            <span class="audit-health-verdict">${escapeHtmlText(healthVerdict)}</span>
          </div>
        </div>
        <div class="audit-health-grid">
          <button type="button" class="audit-hc-chip ${data.teacherConflicts.length ? 'is-danger' : 'is-ok'}" data-audit-jump="auditSecConflicts">
            <span class="audit-hc-lbl">Trùng giờ GV</span>
            <span class="audit-hc-val">${data.teacherConflicts.length ? `${data.teacherConflicts.length} lỗi` : '0 ✓'}</span>
          </button>
          <button type="button" class="audit-hc-chip ${leaveRes.mustCount ? 'is-danger' : (leaveRes.preferCount ? 'is-warn' : 'is-ok')}" data-audit-jump="auditSecWebLeave">
            <span class="audit-hc-lbl">Trùng báo nghỉ</span>
            <span class="audit-hc-val">${leavePendingConflicts ? `${leavePendingConflicts} trùng` : '0 ✓'}</span>
          </button>
          <button type="button" class="audit-hc-chip ${noonRushList.length ? 'is-warn' : 'is-ok'}" data-audit-jump="auditSecNoonRush">
            <span class="audit-hc-lbl">Sát trưa 5S+1C</span>
            <span class="audit-hc-val">${noonRushList.length ? `${noonRushList.length} GV • ${noonRushSlots} ngày` : '0 ✓'}</span>
          </button>
          <button type="button" class="audit-hc-chip ${teachersWithGaps.length ? 'is-warn' : 'is-ok'}" data-audit-jump="auditSecGaps">
            <span class="audit-hc-lbl">Tiết thủng</span>
            <span class="audit-hc-val">${totalGapsSum ? `${totalGapsSum}t • ${teachersWithGaps.length} GV` : '0 ✓'}</span>
          </button>
          <button type="button" class="audit-hc-chip ${data.teacherHeavySchedules.length ? 'is-warn' : 'is-ok'}" data-audit-jump="auditSecHeavy">
            <span class="audit-hc-lbl">Lịch dạy nặng</span>
            <span class="audit-hc-val">${data.teacherHeavySchedules.length ? `${data.teacherHeavySchedules.length} GV` : '0 ✓'}</span>
          </button>
          <button type="button" class="audit-hc-chip ${pedRes.totalWarn ? 'is-warn' : 'is-ok'}" data-audit-jump="auditPedagogyContainer">
            <span class="audit-hc-lbl">Sư phạm TKB</span>
            <span class="audit-hc-val">${pedRes.totalWarn ? `${pedRes.totalWarn} lưu ý` : 'Đạt ✓'}</span>
          </button>
          <button type="button" id="auditHcDiffChip" class="audit-hc-chip ${diffTotalChanged === null ? 'is-info' : (diffTotalChanged > 0 ? 'is-warn' : 'is-ok')}" data-audit-jump="auditSecSessionDiff">
            <span class="audit-hc-lbl">Biến động phiên</span>
            <span class="audit-hc-val" id="auditHcDiffVal">${!otherSessions.length ? '1 phiên' : (diffTotalChanged === null ? 'Đang soát...' : (diffTotalChanged > 0 ? `${diffReady.teacherDiffs.length}GV • ${diffReady.classDiffs.length}L` : 'Khớp 100% ✓'))}</span>
          </button>
          <button type="button" class="audit-hc-chip ${data.unusualClasses.length ? 'is-warn' : 'is-ok'}" data-audit-jump="auditPedagogyContainer">
            <span class="audit-hc-lbl">Lớp lệch tiết</span>
            <span class="audit-hc-val">${data.unusualClasses.length ? `${data.unusualClasses.length} lớp` : '0 ✓'}</span>
          </button>
        </div>
      </div>
    `;

    const auditSideKpiEl = document.getElementById('auditSidebarKpis');
    if (auditSideKpiEl) {
      auditSideKpiEl.innerHTML = `
        <div class="sidebar-kpi-title">📊 Tổng quan Kiểm tra TKB (${healthScore}/100)</div>
        <button type="button" class="sidebar-kpi-item ${data.teacherConflicts.length ? 'is-danger' : 'is-ok'}" data-audit-jump="auditSecConflicts" title="Trùng giờ Giáo viên">
          <span class="sidebar-kpi-lbl">1. Trùng giờ GV</span>
          <span class="sidebar-kpi-val">${data.teacherConflicts.length} lỗi</span>
        </button>
        <button type="button" class="sidebar-kpi-item ${leaveRes.mustCount ? 'is-danger' : (leaveRes.preferCount ? 'is-warn' : 'is-ok')}" data-audit-jump="auditSecWebLeave" title="Đối chiếu đơn Báo nghỉ GV từ Web">
          <span class="sidebar-kpi-lbl">2. Trùng báo nghỉ Web</span>
          <span class="sidebar-kpi-val">${leavePendingConflicts} trùng</span>
        </button>
        <button type="button" class="sidebar-kpi-item ${noonRushList.length ? 'is-warn' : 'is-ok'}" data-audit-jump="auditSecNoonRush" title="GV dạy Tiết 5 Sáng + Tiết 1 Chiều cùng ngày">
          <span class="sidebar-kpi-lbl">3. Sát trưa 5S+1C</span>
          <span class="sidebar-kpi-val">${noonRushList.length} GV • ${noonRushSlots}n</span>
        </button>
        <button type="button" class="sidebar-kpi-item ${teachersWithGaps.length ? 'is-warn' : 'is-ok'}" data-audit-jump="auditSecGaps" title="Tiết thủng (trống giữa buổi)">
          <span class="sidebar-kpi-lbl">4. Tiết thủng</span>
          <span class="sidebar-kpi-val">${totalGapsSum}t • ${teachersWithGaps.length} GV</span>
        </button>
        <button type="button" class="sidebar-kpi-item ${data.unusualClasses.length ? 'is-warn' : 'is-ok'}" data-audit-jump="auditPedagogyContainer" title="Lớp lệch tổng tiết (chuẩn ~${data.medianClassPeriods})">
          <span class="sidebar-kpi-lbl">5. Lớp lệch tiết</span>
          <span class="sidebar-kpi-val">${data.unusualClasses.length} lớp</span>
        </button>
        <button type="button" class="sidebar-kpi-item ${(data.missingZaloClasses.length + data.missingZaloTeachers.length) ? 'is-info' : 'is-ok'}" data-audit-jump="auditSecZalo" title="Chưa có SĐT Zalo">
          <span class="sidebar-kpi-lbl">6. Thiếu SĐT Zalo</span>
          <span class="sidebar-kpi-val">${data.missingZaloClasses.length}L • ${data.missingZaloTeachers.length}GV</span>
        </button>
        <button type="button" class="sidebar-kpi-item ${data.teacherHeavySchedules.length ? 'is-warn' : 'is-ok'}" data-audit-jump="auditSecHeavy" title="Lịch dạy nặng (5T/buổi, 2 buổi/ngày)">
          <span class="sidebar-kpi-lbl">7. Lịch dạy nặng</span>
          <span class="sidebar-kpi-val">${data.teacherHeavySchedules.length} GV</span>
        </button>
        <button type="button" class="sidebar-kpi-item ${diffTotalChanged ? 'is-warn' : 'is-ok'}" data-audit-jump="auditSecSessionDiff" title="Đối chiếu biến động tổng tiết so với phiên TKB trước">
          <span class="sidebar-kpi-lbl">8. Biến động phiên</span>
          <span class="sidebar-kpi-val" id="auditSideDiffVal">${!otherSessions.length ? '1 phiên' : (diffTotalChanged === null ? '...' : `${diffReady.teacherDiffs.length}GV • ${diffReady.classDiffs.length}L`)}</span>
        </button>
      `;
      auditSideKpiEl.querySelectorAll('[data-audit-jump]').forEach((jBtn) => {
        jBtn.addEventListener('click', () => {
          const targetEl = document.getElementById(jBtn.getAttribute('data-audit-jump'));
          if (targetEl && targetEl.scrollIntoView) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });
    }

    const leaveWeekOpts = (leaveRes.availableWeeks || []).map((wk) =>
      `<option value="${escapeHtmlText(wk)}" ${wk === leaveRes.weekIso ? 'selected' : ''}>Tuần từ ${escapeHtmlText(formatIsoDateVn(wk))}${wk === getDefaultAuditLeaveWeekIso() ? ' (Tuần TKB)' : ''}</option>`
    ).join('');
    const leaveSyncHint = webLeaveLastSyncMeta.fetchedAt
      ? `Cập nhật: ${new Date(webLeaveLastSyncMeta.fetchedAt).toLocaleString('vi-VN')}`
      : 'Bấm "Tải mới đơn nghỉ Web" để đối chiếu dữ liệu mới nhất';
    const webLeaveHtml = `
      <div id="auditSecWebLeave" style="margin-bottom:16px;padding:12px 14px;border-radius:10px;border:1.5px solid ${leaveRes.mustCount ? '#fca5a5' : (leaveRes.preferCount ? '#fcd34d' : '#cbd5e1')};background:${leaveRes.mustCount ? '#fef2f2' : (leaveRes.preferCount ? '#fffbeb' : '#f8fafc')};">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div style="font-weight:700;color:${leaveRes.mustCount ? '#b91c1c' : (leaveRes.preferCount ? '#92400e' : '#0f172a')};font-size:13.5px;">
            🗓️ Đối chiếu đơn Báo nghỉ GV từ Web — Tuần từ ${escapeHtmlText(leaveRes.weekVn)}
            (${leaveRes.mustCount ? `🔴 ${leaveRes.mustCount} bắt buộc` : '0 bắt buộc'}${leaveRes.preferCount ? ` • 🟡 ${leaveRes.preferCount} ưu tiên` : ''}${leaveRes.subCount ? ` • ✓ ${leaveRes.subCount} đã dạy thay` : ''} / ${leaveRes.weekEntriesCount} đơn)
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <select id="selAuditLeaveWeek" style="padding:3px 8px;border-radius:7px;border:1px solid #cbd5e1;font-size:11.5px;font-weight:700;background:#fff;">${leaveWeekOpts}</select>
            <button type="button" id="btnAuditRefreshWebLeave" class="btn btn-sm btn-soft" style="font-weight:700;padding:3px 9px;font-size:11.5px;">🔄 Tải mới đơn nghỉ Web</button>
          </div>
        </div>
        <div style="font-size:11.5px;color:#64748b;margin-bottom:${leaveRes.conflicts.length ? '8px' : '0'};">${escapeHtmlText(leaveSyncHint)}</div>
        ${leaveRes.conflicts.length ? `
          <div style="overflow-x:auto;">
            <table class="free-tbl" style="background:#fff;">
              <thead><tr><th style="width:42px;">STT</th><th style="width:165px;">Giáo viên</th><th style="width:110px;">Ngày nghỉ</th><th style="width:200px;">Khung xin nghỉ &amp; Lý do</th><th>Tiết đang bị dính trên TKB</th><th style="width:110px;">Mức độ</th></tr></thead>
              <tbody>
                ${leaveRes.conflicts.map((c, idx) => {
                  const badge = c.alreadySubstituted
                    ? '<span class="free-badge" style="background:#dcfce7;color:#166534;">✓ Đã dạy thay</span>'
                    : (c.priority === 'must'
                      ? '<span class="free-badge" style="background:#fee2e2;color:#b91c1c;font-weight:700;">🔴 Bắt buộc</span>'
                      : '<span class="free-badge" style="background:#fef3c7;color:#92400e;font-weight:700;">🟡 Ưu tiên</span>');
                  const lessonsTxt = c.hitLessons.map((l) => `<strong>${l.sessionLabel} T${l.period}</strong>${l.className ? ` (${escapeHtmlText(l.className)}${l.subject ? ` - ${escapeHtmlText(l.subject)}` : ''})` : ''}`).join(' • ');
                  return `<tr><td style="text-align:center;">${idx + 1}</td><td><strong>${escapeHtmlText(c.teacherDisplay)}</strong></td><td><strong>${escapeHtmlText(c.weekdayLabel)}</strong> (${escapeHtmlText(c.dateVn)})</td><td><div><strong>${escapeHtmlText(c.scopeLabel)}</strong></div>${c.reason ? `<div style="font-size:11.5px;color:#64748b;">${escapeHtmlText(c.reason)}</div>` : ''}</td><td style="color:#b91c1c;font-size:12px;">${lessonsTxt}</td><td style="text-align:center;">${badge}</td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div style="font-size:12.5px;color:#047857;font-weight:700;margin-top:4px;">✅ Không có giáo viên nào bị xếp tiết trùng đơn báo nghỉ trong tuần từ ${escapeHtmlText(leaveRes.weekVn)}.</div>`}
      </div>
    `;

    const conflictHtml = data.teacherConflicts.length
      ? `<div id="auditSecConflicts" style="margin-bottom:16px;"><div style="font-weight:700;color:#dc2626;margin-bottom:6px;">⚠️ Chi tiết trùng giờ Giáo viên:</div>
          <table class="free-tbl"><thead><tr><th>STT</th><th>Giáo viên</th><th>Thời điểm</th><th>Chi tiết trùng</th></tr></thead><tbody>
          ${data.teacherConflicts.map((c, i) => `<tr><td style="text-align:center;">${i + 1}</td><td><strong>${escapeHtmlText(c.teacher)}</strong></td><td>${escapeHtmlText(c.slot)}</td><td style="color:#b91c1c;">${escapeHtmlText(c.detail)}</td></tr>`).join('')}
          </tbody></table></div>`
      : '';

    const noonRushHtml = noonRushList.length
      ? `<div id="auditSecNoonRush" style="margin-bottom:16px;">
          <div style="font-weight:700;color:#b45309;margin-bottom:6px;">☀️ Cảnh báo GV dạy sát trưa — Tiết 5 Sáng + Tiết 1 Chiều cùng ngày (${noonRushList.length} GV • ${noonRushSlots} lượt):</div>
          <table class="free-tbl">
            <thead><tr><th style="width:48px;">STT</th><th style="width:220px;">Giáo viên</th><th style="width:95px;">Số ngày dính</th><th>Chi tiết tiết dính sát trưa</th></tr></thead>
            <tbody>
              ${noonRushList.map((n, i) => `<tr><td style="text-align:center;">${i + 1}</td><td><strong>${escapeHtmlText(n.teacher)}</strong></td><td style="text-align:center;font-weight:700;">${n.count}</td><td style="color:#92400e;font-size:12px;">${escapeHtmlText(n.days.join(' • '))}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>`
      : '';

    const gapsHtml = `
      <div id="auditSecGaps" style="margin-bottom:16px;">
        <div style="font-weight:700;color:#0f172a;margin-bottom:6px;">📊 Thống kê số tiết, số buổi dạy &amp; tiết chờ của Giáo viên (${teachersWithGaps.length} GV có tiết chờ):</div>
        <div style="overflow-x:auto;">
          <table class="free-tbl">
            <thead><tr><th style="width:48px;">STT</th><th>Giáo viên</th><th style="width:90px;">Tổng tiết</th><th style="width:105px;">Số buổi dạy</th><th style="width:105px;">Số tiết thủng</th><th>Vị trí tiết thủng</th></tr></thead>
            <tbody>
              ${data.teacherGaps.map((g, i) => `
                <tr>
                  <td style="text-align:center;">${i + 1}</td>
                  <td><strong>${escapeHtmlText(g.teacher)}</strong></td>
                  <td style="text-align:center;font-weight:700;">${g.totalPeriods}</td>
                  <td style="text-align:center;">${g.activeSessions} buổi</td>
                  <td style="text-align:center;">${g.totalGaps > 0 ? `<span class="free-badge" style="background:#fef3c7;color:#92400e;">${g.totalGaps} tiết</span>` : '<span class="free-badge free-badge-green">0</span>'}</td>
                  <td style="font-size:12px;color:#475569;">${escapeHtmlText(g.gapDetails.join(' • '))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const heavyHtml = data.teacherHeavySchedules.length
      ? `<div id="auditSecHeavy" style="margin-bottom:16px;">
          <div style="font-weight:700;color:#9a3412;margin-bottom:6px;">⚠️ Cảnh báo lịch dạy dày / nhiều tiết trong 1 buổi (${data.teacherHeavySchedules.length} GV):</div>
          <table class="free-tbl">
            <thead><tr><th style="width:48px;">STT</th><th style="width:220px;">Giáo viên</th><th style="width:90px;">Tổng tiết</th><th>Chi tiết cần lưu ý</th></tr></thead>
            <tbody>
              ${data.teacherHeavySchedules.map((h, i) => `<tr><td style="text-align:center;">${i + 1}</td><td><strong>${escapeHtmlText(h.teacher)}</strong></td><td style="text-align:center;font-weight:700;">${h.totalPeriods}</td><td style="color:#9a3412;font-size:12px;">${escapeHtmlText(h.reasons.join(' • '))}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>`
      : '';

    const diffSlotHtml = renderAuditSessionDiffHtml(diffReady, otherSessions, auditCompareSessionId);

    const missingHtml = (data.missingZaloTeachers.length || data.missingZaloClasses.length)
      ? `<div id="auditSecZalo" style="padding:10px 12px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;font-size:12.5px;color:#1e3a8a;">
          ${data.missingZaloTeachers.length ? `<div><strong>GV chưa có SĐT Zalo (${data.missingZaloTeachers.length}):</strong> ${escapeHtmlText(data.missingZaloTeachers.join(', '))}</div>` : ''}
          ${data.missingZaloClasses.length ? `<div style="margin-top:4px;"><strong>Lớp chưa có SĐT Zalo (${data.missingZaloClasses.length}):</strong> ${escapeHtmlText(data.missingZaloClasses.join(', '))}</div>` : ''}
        </div>`
      : '';

    els.auditResultContainer.innerHTML = healthCardHtml + webLeaveHtml + conflictHtml + noonRushHtml + diffSlotHtml + heavyHtml + gapsHtml + missingHtml;

    els.auditResultContainer.querySelectorAll('#auditHealthCard [data-audit-jump]').forEach((jBtn) => {
      jBtn.addEventListener('click', () => {
        const targetEl = document.getElementById(jBtn.getAttribute('data-audit-jump'));
        if (targetEl && targetEl.scrollIntoView) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    const wireCompareSelect = () => {
      const selCmp = document.getElementById('selAuditCompareSession');
      if (!selCmp) return;
      selCmp.addEventListener('change', (ev) => {
        auditCompareSessionId = ev.target.value;
        lastAuditSessionDiff = null;
        renderAuditReport();
      });
    };
    wireCompareSelect();

    if (otherSessions.length && auditCompareSessionId && !diffReady) {
      const reqCompareId = auditCompareSessionId;
      const reqActiveId = curActId;
      computeSessionLoadDiffAsync(reqCompareId).then((resDiff) => {
        if (reqCompareId !== auditCompareSessionId || reqActiveId !== (state.activeSessionId || '')) return;
        if (!resDiff) {
          const valEl0 = document.getElementById('auditHcDiffVal');
          if (valEl0) valEl0.textContent = 'Không đọc được';
          return;
        }
        lastAuditSessionDiff = resDiff;
        const oldBox = document.getElementById('auditSecSessionDiff');
        if (oldBox) {
          const tmp = document.createElement('div');
          tmp.innerHTML = renderAuditSessionDiffHtml(resDiff, otherSessions, reqCompareId);
          const nextBox = tmp.firstElementChild;
          if (nextBox) oldBox.replaceWith(nextBox);
          wireCompareSelect();
        }
        const totalChg = resDiff.teacherDiffs.length + resDiff.classDiffs.length;
        const txt = totalChg > 0 ? `${resDiff.teacherDiffs.length}GV • ${resDiff.classDiffs.length}L` : 'Khớp 100% ✓';
        const valEl = document.getElementById('auditHcDiffVal');
        if (valEl) valEl.textContent = txt;
        const chipEl = document.getElementById('auditHcDiffChip');
        if (chipEl) {
          chipEl.classList.remove('is-info', 'is-warn', 'is-ok');
          chipEl.classList.add(totalChg > 0 ? 'is-warn' : 'is-ok');
        }
        const sideEl = document.getElementById('auditSideDiffVal');
        if (sideEl) sideEl.textContent = totalChg > 0 ? `${resDiff.teacherDiffs.length}GV • ${resDiff.classDiffs.length}L` : '0 đổi';
      }).catch(() => {
        const valElErr = document.getElementById('auditHcDiffVal');
        if (valElErr) valElErr.textContent = 'Chưa đối chiếu';
      });
    }

    document.getElementById('selAuditLeaveWeek')?.addEventListener('change', (ev) => {
      webLeaveSelectedWeekIso = ev.target.value;
      renderAuditReport();
    });
    document.getElementById('btnAuditRefreshWebLeave')?.addEventListener('click', async () => {
      const btn = document.getElementById('btnAuditRefreshWebLeave');
      if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang tải...'; }
      if (!window.CloudSync || typeof window.CloudSync.fetchLeaveEntries !== 'function') {
        showToast('Chưa sẵn sàng mô-đun Đồng bộ Cloud.');
        renderAuditReport();
        return;
      }
      const fetched = await window.CloudSync.fetchLeaveEntries({ forceRefresh: true, timeoutMs: 8000 });
      webLeaveLastSyncMeta = fetched;
      if (!fetched.configured) {
        showToast('Chưa cấu hình nút "☁️ Đồng bộ" (URL Apps Script & mã bảo vệ).');
      } else if (!fetched.ok) {
        showToast('Không tải được đơn báo nghỉ từ Web: ' + (fetched.error || 'lỗi kết nối'));
      } else {
        showToast(`✓ Đã cập nhật ${fetched.entries.length} đơn báo nghỉ từ Web!`);
      }
      renderAuditReport();
    });
  }

  async function exportAuditExcel() {
    const data = computeAuditData();
    if (!data || !window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) return;
    const s1 = [
      ['THỐNG KÊ TIẾT THỦNG & SỐ BUỔI DẠY CỦA GIÁO VIÊN'],
      [`Tổng GV: ${data.teacherGaps.length} • Tổng lỗi trùng giờ: ${data.teacherConflicts.length} • Sát trưa 5S+1C: ${(data.teacherNoonRush || []).length} GV`],
      ['STT', 'Giáo viên', 'Tổng số tiết', 'Số buổi dạy/tuần', 'Số tiết thủng', 'Chi tiết tiết thủng']
    ];
    data.teacherGaps.forEach((g, i) => {
      s1.push([i + 1, g.teacher, g.totalPeriods, g.activeSessions, g.totalGaps, g.gapDetails.join(' • ')]);
    });

    const s2 = [
      ['DANH SÁCH TRÙNG GIỜ GIÁO VIÊN'],
      [`Tổng số lỗi phát hiện: ${data.teacherConflicts.length}`],
      ['STT', 'Giáo viên', 'Thời điểm', 'Chi tiết trùng']
    ];
    data.teacherConflicts.forEach((c, i) => s2.push([i + 1, c.teacher, c.slot, c.detail]));

    const cachedLeave = window.CloudSync && typeof window.CloudSync.getCachedLeaveEntries === 'function'
      ? window.CloudSync.getCachedLeaveEntries()
      : { entries: [] };
    const leaveRes = computeWebLeaveConflicts(cachedLeave.entries, webLeaveSelectedWeekIso || getDefaultAuditLeaveWeekIso());
    const s3 = [
      [`ĐỐI CHIẾU ĐƠN BÁO NGHỈ GV TỪ WEB — TUẦN TỪ ${leaveRes.weekVn}`],
      [`Tổng trùng: ${leaveRes.conflicts.length} (${leaveRes.mustCount} bắt buộc, ${leaveRes.preferCount} ưu tiên, ${leaveRes.subCount} đã dạy thay)`],
      ['STT', 'Giáo viên', 'Thứ / Ngày', 'Khung xin nghỉ', 'Lý do', 'Tiết bị dính trên TKB', 'Mức độ / Trạng thái']
    ];
    leaveRes.conflicts.forEach((c, i) => {
      const lessonsPlain = c.hitLessons.map((l) => `${l.sessionLabel} T${l.period}${l.className ? ` (${l.className}${l.subject ? ` - ${l.subject}` : ''})` : ''}`).join(' • ');
      const stLbl = c.alreadySubstituted ? 'Đã dạy thay' : (c.priority === 'must' ? 'Bắt buộc' : 'Ưu tiên');
      s3.push([i + 1, c.teacherDisplay, `${c.weekdayLabel} (${c.dateVn})`, c.scopeLabel, c.reason, lessonsPlain, stLbl]);
    });

    const s4 = [
      ['CẢNH BÁO GIÁO VIÊN DẠY SÁT TRƯA (TIẾT 5 SÁNG + TIẾT 1 CHIỀU CÙNG NGÀY)'],
      [`Tổng số GV bị dính: ${(data.teacherNoonRush || []).length}`],
      ['STT', 'Giáo viên', 'Số ngày dính', 'Chi tiết các ngày (Sáng T5 → Chiều T1)']
    ];
    (data.teacherNoonRush || []).forEach((n, i) => {
      s4.push([i + 1, n.teacher, n.count, n.days.join(' • ')]);
    });

    const sheets = [
      { name: 'Thong_Ke_GV', rows: s1, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [7, 24, 14, 16, 15, 48] } },
      { name: 'Trung_Gio_GV', rows: s2, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [7, 24, 24, 48] } },
      { name: 'Trung_Bao_Nghi_Web', rows: s3, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [7, 22, 18, 22, 26, 40, 16] } },
      { name: 'Sat_Trua_5S_1C', rows: s4, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [7, 24, 15, 58] } }
    ];

    if (lastAuditSessionDiff && (lastAuditSessionDiff.teacherDiffs.length || lastAuditSessionDiff.classDiffs.length)) {
      const s5 = [
        [`BIẾN ĐỘNG TỔNG TIẾT SO VỚI PHIÊN: ${lastAuditSessionDiff.compareSessionName}`],
        [`Lớp đổi tiết: ${lastAuditSessionDiff.classDiffs.length} • GV đổi tiết: ${lastAuditSessionDiff.teacherDiffs.length}`],
        ['Loại', 'Tên Lớp / Giáo viên', 'Phiên trước', 'Phiên hiện tại', 'Chênh lệch']
      ];
      lastAuditSessionDiff.classDiffs.forEach((c) => s5.push(['Lớp', c.name, c.prev, c.curr, c.delta > 0 ? `+${c.delta}` : c.delta]));
      lastAuditSessionDiff.teacherDiffs.forEach((t) => s5.push(['Giáo viên', t.name, t.prev, t.curr, t.delta > 0 ? `+${t.delta}` : t.delta]));
      sheets.push({ name: 'Bien_Dong_So_Tiet', rows: s5, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [14, 28, 14, 16, 14] } });
    }

    const blob = window.ExcelTkbImporter.createWorkbook(sheets);
    await window.ZipExporter.triggerBlobDownload(blob, `Bao Cao Kiem Tra TKB${getEffectiveDateSuffix()}.xlsx`);
  }

  function bindEvents() {
    els.btnOpenFile.addEventListener('click', () => els.fileInput.click());
    els.btnEmptyChooseFile.addEventListener('click', (e) => {
      e.stopPropagation();
      els.fileInput.click();
    });
    els.heroDropCard.addEventListener('click', () => els.fileInput.click());

    els.fileInput.addEventListener('change', (e) => {
      handleFilesSelected(e.target.files);
      e.target.value = '';
    });

    els.btnLoadAuxXml.addEventListener('click', () => els.auxXmlInput.click());
    els.auxXmlInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file || !state.fetData) return;
      try {
        const xml = await file.text();
        window.FETParser.mergeActivitiesXml(state.fetData, xml);
        rebuildAllSchedules(true);
        showToast('Đã nạp bổ sung lịch giờ học từ ' + file.name);
      } catch (err) {
        showAppAlertModal(err.message);
      }
    });

    const loadSampleHandler = (e) => {
      if (e) e.stopPropagation();
      const sampleXml = window.SampleFET.getXml();
      loadFetXmlString(sampleXml, 'mau_tkb_thpt_data_and_timetable.fet');
    };
    els.btnLoadSample.addEventListener('click', loadSampleHandler);
    els.btnEmptySample.addEventListener('click', loadSampleHandler);

    let effDateSyncTimer = null;
    const syncActiveSessionEffectiveDateFromSettings = async (valStr, opts) => {
      const cleanVal = String(valStr || '').trim();
      const keepCustom = Boolean(opts && opts.preserveCustomFlag);
      state.settings.effectiveDate = cleanVal;
      if (!keepCustom) {
        state.settings.effectiveDateCustom = true;
      }
      persistSettings();
      if (state.activeSessionId && window.SessionStore) {
        try {
          const sess = await window.SessionStore.getSession(state.activeSessionId);
          if (sess) {
            const prevEff = sess.effectiveDate || '';
            sess.effectiveDate = cleanVal;
            sess.name = syncSessionNameWithDate(sess.name, prevEff, cleanVal);
            sess.updatedAt = Date.now();
            await window.SessionStore.saveSession(sess);
            await refreshSessionsUI();
          }
        } catch (_) {}
      }
      updateGlobalTkbBanner();
      if (state.fetData) {
        if (els.workspace && els.workspace.classList.contains('active')) {
          state.previewNeedsRender = false;
          requestAnimationFrame(() => renderCurrentPreview());
        } else {
          state.previewNeedsRender = true;
        }
        if (window.TKBBridge) {
          const sf = document.getElementById('substituteFrame');
          if (sf && sf.getAttribute('src')) {
            window.TKBBridge.syncFetToSubstitute({ silent: true, activate: true, goToBoard: false });
          }
        }
      }
      if (window.ProctoringManager && typeof window.ProctoringManager.invalidateSessionCache === 'function') {
        window.ProctoringManager.invalidateSessionCache(state.activeSessionId || '');
      }
      if (window.SenderAssistant && typeof window.SenderAssistant.refreshActiveView === 'function') {
        window.SenderAssistant.refreshActiveView();
      }
    };

    if (els.inpEffectiveDate) {
      els.inpEffectiveDate.addEventListener('input', () => {
        state.settings.effectiveDateCustom = true;
        updateSettingsEffectiveDateWeekdayHint();
        clearTimeout(effDateSyncTimer);
        effDateSyncTimer = setTimeout(() => {
          syncActiveSessionEffectiveDateFromSettings(els.inpEffectiveDate.value);
        }, 220);
      });
    }
    const btnPickEffDate = document.getElementById('btnPickEffectiveDate');
    const inpEffDatePicker = document.getElementById('inpEffectiveDatePicker');
    if (btnPickEffDate && inpEffDatePicker && els.inpEffectiveDate) {
      btnPickEffDate.addEventListener('click', () => {
        const iso = ddmmyyyyToIsoDate(els.inpEffectiveDate.value);
        if (iso) inpEffDatePicker.value = iso;
        if (typeof inpEffDatePicker.showPicker === 'function') {
          try { inpEffDatePicker.showPicker(); return; } catch (_) {}
        }
        inpEffDatePicker.click();
      });
      inpEffDatePicker.addEventListener('change', () => {
        const vi = isoDateToDdmmyyyy(inpEffDatePicker.value);
        if (!vi) return;
        els.inpEffectiveDate.value = vi;
        els.inpEffectiveDate.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }

    if (els.selSaveMode && els.chkOpenAfterSave && window.ZipExporter && window.ZipExporter.getSavePrefs) {
      const savePrefs = window.ZipExporter.getSavePrefs();
      els.selSaveMode.value = savePrefs.saveMode;
      els.chkOpenAfterSave.checked = savePrefs.openAfterSave;
      els.selSaveMode.addEventListener('change', () => {
        window.ZipExporter.setSavePrefs({ saveMode: els.selSaveMode.value });
      });
      els.chkOpenAfterSave.addEventListener('change', () => {
        window.ZipExporter.setSavePrefs({ openAfterSave: els.chkOpenAfterSave.checked });
      });
    }

    if (els.btnDownload13Templates) {
      els.btnDownload13Templates.addEventListener('click', async (e) => {
        e.stopPropagation();
        const res = await window.ExcelTkbImporter.downloadTemplate13Sheets();
        if (res && res.cancelled) {
          showToast('Đã hủy lưu file mẫu.');
          return;
        }
        showToast(res && res.path ? `Đã lưu file mẫu: ${res.path}` : 'Đã tải file Excel 13 mẫu TKB (Mau-TKB-Nap-Vao-13-Sheets.xlsx)');
      });
    }

    els.btnToggleInspector.addEventListener('click', () => {
      state.inspectorCollapsed = !state.inspectorCollapsed;
      els.workspace.classList.toggle('settings-collapsed', state.inspectorCollapsed);
      requestAnimationFrame(() => applyCanvasZoom());
    });

    // Global Drag & Drop
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth++;
      els.globalDropOverlay.classList.add('visible');
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) els.globalDropOverlay.classList.remove('visible');
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      els.globalDropOverlay.classList.remove('visible');
      if (e.dataTransfer && e.dataTransfer.files.length > 0) {
        handleFilesSelected(e.dataTransfer.files);
      }
    });

    // Tabs & Search
    els.tabClasses.addEventListener('click', () => {
      state.activeTab = 'class';
      if (state.classesList.length > 0 && state.selectedType !== 'class') {
        state.selectedType = 'class';
        state.selectedName = state.classesList[0].name;
      }
      renderEntitySidebar();
      renderCurrentPreview();
    });

    els.tabTeachers.addEventListener('click', () => {
      state.activeTab = 'teacher';
      if (state.teachersList.length > 0 && state.selectedType !== 'teacher') {
        state.selectedType = 'teacher';
        state.selectedName = state.teachersList[0].name;
      }
      renderEntitySidebar();
      renderCurrentPreview();
    });

    els.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderEntitySidebar();
    });

    els.btnCheckAll.addEventListener('click', () => {
      getFilteredTabItems().forEach((it) => (it.checked = true));
      renderEntitySidebar();
    });

    els.btnUncheckAll.addEventListener('click', () => {
      getFilteredTabItems().forEach((it) => (it.checked = false));
      renderEntitySidebar();
    });

    // Studio Toolbar
    els.btnPrevEntity.addEventListener('click', () => stepEntity(-1));
    els.btnNextEntity.addEventListener('click', () => stepEntity(1));
    els.zoomSelect.addEventListener('change', (e) => {
      state.zoomMode = e.target.value;
      applyCanvasZoom();
    });
    window.addEventListener('resize', () => {
      if (state.zoomMode === 'fit') applyCanvasZoom();
    });

    els.btnQuickSavePng.addEventListener('click', downloadCurrentPng);
    if (els.btnQuickSaveExcel) {
      els.btnQuickSaveExcel.addEventListener('click', downloadCurrentExcel);
    }
    if (els.btnQuickPrintPdf) {
      els.btnQuickPrintPdf.addEventListener('click', printCurrentPdf);
    }
    if (els.btnQuickExportSmasLbg) {
      els.btnQuickExportSmasLbg.addEventListener('click', async () => {
        if (state.selectedType !== 'teacher') {
          showToast('Hãy chuyển sang danh sách Giáo viên để xuất Phiếu báo giảng SMAS.', 'warn');
          return;
        }
        const entity = getSelectedEntityObj();
        if (!entity) {
          showToast('Chưa chọn giáo viên nào.', 'error');
          return;
        }
        if (!window.ExcelTkbImporter || !window.ExcelTkbImporter.createWorkbook) {
          showToast('Chưa sẵn sàng mô-đun xuất Excel.', 'error');
          return;
        }
        const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
        const monday = parseMondayDateFromEffective();
        const dateTag = formatVnDate(monday).replace(/\//g, '-');
        const cleanFilePart = (s) => String(s || '').replace(/[\\/:*?"<>|_]+/g, ' ').replace(/\s+/g, ' ').trim();
        const blob = buildSmasLbgWorkbookBlob(entity, monday, adjInfo);
        const fname = `Phieu bao giang SMAS - ${cleanFilePart(entity.displayName || entity.name)} - ${dateTag}.xlsx`;
        const dlRes = await window.ZipExporter.triggerBlobDownload(blob, fname);
        if (dlRes && !dlRes.cancelled && dlRes.ok !== false) {
          showToast(`✓ Đã xuất Phiếu báo giảng SMAS cho ${entity.displayName || entity.name}!`);
        }
      });
    }
    if (els.btnExportWeeklyPackage) {
      els.btnExportWeeklyPackage.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        exportWeeklyPackage();
      });
    }
    if (els.btnExport6SheetsExcel) {
      els.btnExport6SheetsExcel.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        downloadFull6SheetsExcel(false);
      });
    }
    const btnExportMgmt6SheetsEl = document.getElementById('btnExportMgmt6SheetsExcel');
    if (btnExportMgmt6SheetsEl) {
      btnExportMgmt6SheetsEl.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        downloadFull6SheetsExcel(true);
      });
    }
    const btnPrintGridA4El = document.getElementById('btnPrintGridA4');
    if (btnPrintGridA4El) btnPrintGridA4El.addEventListener('click', () => { closeExportDropdown(); openPrintGridA4Modal(); });
    if (els.btnExportAllExcel) {
      els.btnExportAllExcel.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        downloadAllExcel();
      });
    }
    if (els.btnExportBatchExcelZip) {
      els.btnExportBatchExcelZip.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        exportBatchExcelZip('all');
      });
    }
    if (els.btnExportClassesExcelZip) {
      els.btnExportClassesExcelZip.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        exportBatchExcelZip('classes');
      });
    }
    if (els.btnExportTeachersExcelZip) {
      els.btnExportTeachersExcelZip.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        exportBatchExcelZip('teachers');
      });
    }
    if (els.btnExportCheckedExcelZip) {
      els.btnExportCheckedExcelZip.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        exportBatchExcelZip('checked');
      });
    }
    if (els.btnExportMasterPosterPng) {
      els.btnExportMasterPosterPng.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        exportMasterPosterPng();
      });
    }
    if (els.btnPrintAllPdf) {
      els.btnPrintAllPdf.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        printBatchPdf('all');
      });
    }
    if (els.btnPrintClassesPdf) {
      els.btnPrintClassesPdf.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        printBatchPdf('classes');
      });
    }
    if (els.btnPrintTeachersPdf) {
      els.btnPrintTeachersPdf.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        printBatchPdf('teachers');
      });
    }
    if (els.btnPrintCheckedPdf) {
      els.btnPrintCheckedPdf.addEventListener('click', () => {
        els.exportDropdown.classList.remove('open');
        printBatchPdf('checked');
      });
    }
    els.btnCopyClipboard.addEventListener('click', copyCurrentToClipboard);
    document.getElementById('btnCopyZaloText')?.addEventListener('click', copyCurrentZaloText);

    // Export Dropdown
    els.btnExportDropdownToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      els.exportDropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => {
      els.exportDropdown.classList.remove('open');
    });
    els.exportDropdown.querySelector('.dropdown-menu').addEventListener('click', (e) => {
      e.stopPropagation();
    });

    els.btnExportAllZip.addEventListener('click', () => runBatchZipExport('all'));
    els.btnExportCheckedZip.addEventListener('click', () => runBatchZipExport('checked'));
    els.btnExportClassesZip.addEventListener('click', () => runBatchZipExport('classes'));
    els.btnExportTeachersZip.addEventListener('click', () => runBatchZipExport('teachers'));
    els.btnExportDirectFolder.addEventListener('click', runDirectFolderExport);

    els.btnCancelExport.addEventListener('click', () => {
      state.cancelExportRequested = true;
    });

    // ==================== SHORT -> LONG NAME MODAL EVENTS ====================
    els.btnOpenNameMapModal.addEventListener('click', openNameMapModal);
    els.btnCloseNameMapX.addEventListener('click', closeNameMapModal);
    els.btnCloseNameMapModal.addEventListener('click', closeNameMapModal);
    els.btnSaveNameMapModal.addEventListener('click', saveNameMapModal);

    els.nmTabTeachers.addEventListener('click', () => {
      state.nmActiveCategory = 'teachers';
      renderNameMapModalContent();
    });
    els.nmTabSubjects.addEventListener('click', () => {
      state.nmActiveCategory = 'subjects';
      renderNameMapModalContent();
    });
    els.nmTabClasses.addEventListener('click', () => {
      state.nmActiveCategory = 'classes';
      renderNameMapModalContent();
    });

    els.nmSearchInput.addEventListener('input', (e) => {
      state.nmSearchQuery = e.target.value;
      renderNameMapModalContent();
    });

    els.btnAutoSuggestSubjects.addEventListener('click', handleAutoSuggestSubjects);

    els.btnToggleBulkPaste.addEventListener('click', () => {
      els.nmBulkBox.classList.toggle('open');
      if (els.nmBulkBox.classList.contains('open')) {
        els.nmBulkTextarea.focus();
      }
    });
    els.btnCloseBulkPaste.addEventListener('click', () => {
      els.nmBulkBox.classList.remove('open');
    });
    els.btnApplyBulkPaste.addEventListener('click', handleApplyBulkPaste);

    els.btnAddCustomPair.addEventListener('click', () => {
      const sk = els.inpCustomShort.value.trim();
      const lv = els.inpCustomLong.value.trim();
      if (!sk || !lv) {
        showToast('Vui lòng nhập đủ cả Tên ngắn và Tên dài!');
        return;
      }
      state.nmDraftMaps[state.nmActiveCategory][sk] = lv;
      els.inpCustomShort.value = '';
      els.inpCustomLong.value = '';
      renderNameMapModalContent();
      showToast(`Đã thêm: ${sk} → ${lv}`);
    });

    els.btnClearCurrentCategory.addEventListener('click', async () => {
      const ok = await window.showAppConfirm({
        title: 'Xóa trắng bảng quy đổi',
        message: 'Bạn có chắc muốn xóa toàn bộ danh sách quy đổi tên viết tắt của mục đang xem?',
        okText: '🗑️ Xóa trắng',
        cancelText: 'Hủy',
        tone: 'danger'
      });
      if (!ok) return;
      state.nmDraftMaps[state.nmActiveCategory] = {};
      renderNameMapModalContent();
      showToast('Đã xóa trắng danh sách quy đổi của mục đang xem.');
    });

    els.btnExportNameMapJson.addEventListener('click', async () => {
      const payload = JSON.stringify(state.nmDraftMaps || state.nameMaps, null, 2);
      const fname = 'Bang quy doi ten TKB.json';
      const dlRes = typeof window.saveJsonToAppDir === 'function'
        ? await window.saveJsonToAppDir(fname, payload)
        : await window.ZipExporter.triggerBlobDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), fname);
      if (dlRes && !dlRes.cancelled && dlRes.ok !== false) {
        showToast(dlRes.path ? `Đã tự lưu file cấu hình tại: ${dlRes.path}` : `Đã tải file cấu hình ${fname}`);
      }
    });

    const importNameMapFromParsed = (parsed) => {
      if (state.nmDraftMaps) {
        state.nmDraftMaps.teachers = Object.assign(state.nmDraftMaps.teachers, parsed.teachers || {});
        state.nmDraftMaps.subjects = Object.assign(state.nmDraftMaps.subjects, parsed.subjects || {});
        state.nmDraftMaps.classes = Object.assign(state.nmDraftMaps.classes, parsed.classes || {});
        renderNameMapModalContent();
        showToast('Đã nạp dữ liệu quy đổi từ file JSON!');
      }
    };

    els.btnImportNameMapJson.addEventListener('click', () => {
      if (typeof window.openLocalJsonQuickRestoreModal === 'function') {
        window.openLocalJsonQuickRestoreModal({
          kind: 'namemap',
          title: 'Nạp Bảng quy đổi tên (.json)',
          onLoaded: (parsed) => importNameMapFromParsed(parsed),
          onPickOther: () => els.nameMapJsonInput.click()
        });
      } else {
        els.nameMapJsonInput.click();
      }
    });
    els.nameMapJsonInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        importNameMapFromParsed(parsed);
      } catch (err) {
        showAppAlertModal('File JSON không hợp lệ: ' + err.message);
      }
    });

    if (els.chkQuickHideVirtual) {
      els.chkQuickHideVirtual.addEventListener('change', () => {
        const hide = els.chkQuickHideVirtual.checked;
        state.settings.hideVirtualPeriods = hide;
        if (els.chkHideVirtualPeriods) els.chkHideVirtualPeriods.checked = hide;
        persistSettings();
        rebuildAllSchedules(true);
        const cnt = state.totalVirtualPeriods || 0;
        if (cnt > 0) {
          showToast(hide ? `Đã ẩn ${cnt} tiết ảo khi xem & xuất TKB.` : `Đã hiện lại ${cnt} tiết ảo trên TKB.`);
        } else {
          showToast(hide ? 'Đã bật chế độ ẩn tiết ảo.' : 'Đã bật chế độ hiện tiết ảo.');
        }
      });
    }

    if (els.btnViewVirtualLocations) {
      els.btnViewVirtualLocations.addEventListener('click', openVirtualLocationsModal);
    }
    if (els.btnCloseVirtualLocX) els.btnCloseVirtualLocX.addEventListener('click', closeVirtualLocationsModal);
    if (els.btnCloseVirtualLoc) els.btnCloseVirtualLoc.addEventListener('click', closeVirtualLocationsModal);
    if (els.vlSearchInput) els.vlSearchInput.addEventListener('input', renderVirtualLocationsRows);
    if (els.btnVlToggleHideVirtual) {
      els.btnVlToggleHideVirtual.addEventListener('click', () => {
        const nextHide = state.settings.hideVirtualPeriods === false;
        state.settings.hideVirtualPeriods = nextHide;
        if (els.chkHideVirtualPeriods) els.chkHideVirtualPeriods.checked = nextHide;
        if (els.chkQuickHideVirtual) els.chkQuickHideVirtual.checked = nextHide;
        persistSettings();
        rebuildAllSchedules(true);
        renderVirtualLocationsRows();
      });
    }

    if (els.btnViewUnusualNames) {
      els.btnViewUnusualNames.addEventListener('click', openUnusualNamesModal);
    }
    if (els.btnCloseUnusualNamesX) els.btnCloseUnusualNamesX.addEventListener('click', closeUnusualNamesModal);
    if (els.btnCloseUnusualNames) els.btnCloseUnusualNames.addEventListener('click', closeUnusualNamesModal);

    if (els.btnOpenMergedEditor) {
      els.btnOpenMergedEditor.addEventListener('click', openMergedEditorModal);
    }
    if (els.btnOpenMergedEditorSettings) {
      els.btnOpenMergedEditorSettings.addEventListener('click', openMergedEditorModal);
    }
    if (els.btnCloseMergedEditorX) els.btnCloseMergedEditorX.addEventListener('click', closeMergedEditorModal);
    if (els.btnCloseMergedEditor) els.btnCloseMergedEditor.addEventListener('click', closeMergedEditorModal);
    if (els.btnSaveMergedEditor) els.btnSaveMergedEditor.addEventListener('click', saveMergedEditorChanges);
    if (els.btnResetAllMerged) {
      els.btnResetAllMerged.addEventListener('click', () => {
        if (!state.fetData || !state.meDraft) return;
        (state.fetData.activities || []).forEach((act) => {
          if (!state.meDraft.has(act.id)) return;
          state.meDraft.set(act.id, buildEmptyDraftForAct(act));
        });
        renderMergedEditorRows();
        showToast('Đã đặt lại tất cả về dữ liệu gốc (bấm Lưu để áp dụng).');
      });
    }
    if (els.meFilterType) els.meFilterType.addEventListener('change', renderMergedEditorRows);
    if (els.meSearchInput) els.meSearchInput.addEventListener('input', renderMergedEditorRows);
    if (els.chkMeGroupSame) els.chkMeGroupSame.addEventListener('change', renderMergedEditorRows);
    if (els.selMeTeacherNameMode) els.selMeTeacherNameMode.addEventListener('change', renderMergedEditorRows);
    if (els.btnDownloadMergedExcelTemplate) {
      els.btnDownloadMergedExcelTemplate.addEventListener('click', downloadMergedExcelTemplate);
    }
    if (els.btnImportMergedExcel && els.mergedExcelInput) {
      els.btnImportMergedExcel.addEventListener('click', () => els.mergedExcelInput.click());
      els.mergedExcelInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;
        try {
          if (!window.XlsxHelper || !window.XlsxHelper.parseAllSheetsFromFile) {
            showAppAlertModal('Thiếu module đọc Excel nhiều sheet.');
            return;
          }
          const sheets = await window.XlsxHelper.parseAllSheetsFromFile(file);
          const cnt = importMergedFromSheets(sheets);
          renderMergedEditorRows();
          if (cnt > 0) {
            showToast(`✓ Đã nạp chỉnh sửa từ Excel cho ${cnt} lượt tiết ghép — bấm "Lưu & Áp dụng ngay" để hoàn tất!`);
          } else {
            showAppAlertModal('Đã đọc file Excel nhưng chưa khớp tiết ghép nào.\nVui lòng dùng nút "Tải mẫu Excel (.xlsx)" để lấy đúng cấu trúc cột của TKB đang mở.');
          }
        } catch (err) {
          showAppAlertModal('Lỗi đọc file Excel:\n' + (err.message || err));
        }
      });
    }

    // Settings inputs
    const structuralIds = [
      'selSessionMode', 'inpMorningPeriods', 'selStudentLevel',
      'chkAlwaysTwoSessions', 'chkRenumberAfternoon', 'chkHideVirtualPeriods', 'chkMergedPrimaryClassOnly', 'selWeekdayFormat',
      'chkUseLongNames', 'chkUseFetLongNames'
    ];
    structuralIds.forEach((id) => {
      if (!els[id]) return;
      els[id].addEventListener('change', () => {
        if (!unsavedSettingsBackup) unsavedSettingsBackup = cloneSettingsSnapshot();
        readInputsToSettings(true);
        rebuildAllSchedules(true, { preserveMainTab: true });
        if (typeof renderSideSettingsPreview === 'function') renderSideSettingsPreview(true);
      });
    });

    if (els.inpVirtualKeywords) {
      els.inpVirtualKeywords.addEventListener('input', () => {
        if (!unsavedSettingsBackup) unsavedSettingsBackup = cloneSettingsSnapshot();
        readInputsToSettings(true);
        rebuildAllSchedules(true, { preserveMainTab: true });
        if (typeof renderSideSettingsPreview === 'function') renderSideSettingsPreview(true);
      });
    }

    els.inpCustomWeekdays.addEventListener('input', () => {
      if (!unsavedSettingsBackup) unsavedSettingsBackup = cloneSettingsSnapshot();
      readInputsToSettings(true);
      rebuildAllSchedules(true, { preserveMainTab: true });
      if (typeof renderSideSettingsPreview === 'function') renderSideSettingsPreview(true);
    });

    const visualInputIds = [
      'selTitleStyle', 'selTitleColor', 'selTitleSize', 'selGovColor', 'selSchoolColor',
      'selCellSubjectSize', 'selCellSecondarySize',
      'inpGoverningBody', 'inpSchoolName', 'inpSemester', 'inpEffectiveDate',
      'btnPickSchoolLogo', 'btnClearSchoolLogo', 'schoolLogoPreview', 'schoolLogoInput',
      'schoolLogoSizeRow', 'rngSchoolLogoSize', 'schoolLogoSizeVal',
      'chkMergeConsecutive', 'chkShowSecondary', 'chkShowRoom', 'chkShowLunchStrip',
      'chkShowStats', 'chkShowBreakdown', 'selTemplateStyle', 'selCellColorMode', 'selCellPrimaryColor', 'selCellSecondaryColor', 'selFontFamily', 'selFontScale',
      'selDpiScale', 'selFilenameUnicode', 'chkShowFooter',
      'inpFooterNotes', 'inpSignatureDate', 'inpSignatureTitle', 'inpSignatureName'
    ];
    let unsavedSettingsBackup = null;
    const triggerUnsavedLivePopup = () => {
      renderSideSettingsPreview(true);
    };

    visualInputIds.forEach((id) => {
      if (!els[id]) return;
      const isTyping =
        (els[id].tagName === 'INPUT' && els[id].type === 'text') || els[id].tagName === 'TEXTAREA';
      if (isTyping) {
        els[id].addEventListener('input', () => {
          if (!unsavedSettingsBackup) unsavedSettingsBackup = cloneSettingsSnapshot();
          readInputsToSettings(true);
          renderCurrentPreview();
          triggerUnsavedLivePopup();
        });
      } else {
        els[id].addEventListener('change', () => {
          if (!unsavedSettingsBackup) unsavedSettingsBackup = cloneSettingsSnapshot();
          readInputsToSettings(true);
          renderCurrentPreview();
          triggerUnsavedLivePopup();
        });
      }
    });

    if (els.btnPickSchoolLogo && els.schoolLogoInput) {
      els.btnPickSchoolLogo.addEventListener('click', () => els.schoolLogoInput.click());
      els.schoolLogoInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 256;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.width * scale));
            c.height = Math.max(1, Math.round(img.height * scale));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            state.settings.schoolLogoDataUrl = c.toDataURL('image/png');
            persistSettings();
            syncSchoolLogoUI();
            showToast('✓ Đã chèn Logo trường lên góc trái ảnh TKB!');
          };
          img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
      });
    }
    if (els.rngSchoolLogoSize) {
      els.rngSchoolLogoSize.addEventListener('input', () => {
        readInputsToSettings();
        if (state.fetData) renderCurrentPreview();
      });
    }
    if (els.btnClearSchoolLogo) {
      els.btnClearSchoolLogo.addEventListener('click', async () => {
        const ok = await window.showAppConfirm({
          title: 'Xóa Logo trường',
          message: 'Logo trường đang dùng chung cho ảnh TKB và các văn bản xuất ra.\nBạn có chắc muốn xóa Logo trường hiện tại không?',
          okText: '🗑️ Xóa Logo',
          cancelText: 'Hủy',
          tone: 'danger'
        });
        if (!ok) return;
        state.settings.schoolLogoDataUrl = '';
        persistSettings();
        syncSchoolLogoUI();
        if (state.fetData) renderCurrentPreview();
        showToast('Đã xóa Logo trường.');
      });
    }

    els.themeGrid.querySelectorAll('.theme-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!unsavedSettingsBackup) unsavedSettingsBackup = cloneSettingsSnapshot();
        getStyleTargetObj().theme = btn.dataset.theme;
        updateThemeButtonsUI();
        renderCurrentPreview();
        renderSideSettingsPreview(true);
      });
    });

    document.querySelectorAll('.style-target-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tgt = btn.dataset.styleTarget === 'teacher' ? 'teacher' : 'class';
        if (tgt === activeStyleTarget) return;
        activeStyleTarget = tgt;
        document.querySelectorAll('.style-target-btn').forEach((b) => {
          const isAct = b.dataset.styleTarget === activeStyleTarget;
          b.classList.toggle('active', isAct);
          b.classList.toggle('btn-primary', isAct);
          b.classList.toggle('btn-ghost', !isAct);
        });
        syncSettingsToInputs();
        renderSideSettingsPreview(Boolean(unsavedSettingsBackup));
      });
    });

    function setDirectorySubtab(tabKey) {
      const pane = document.getElementById('scPaneDirectory');
      if (!pane) return;
      const target = (tabKey === 'contacts' || tabKey === 'backup') ? tabKey : 'design';
      pane.setAttribute('data-dir-subtab', target);
      pane.querySelectorAll('#dirSubtabBar .dir-subtab-btn[data-dir-tab]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-dir-tab') === target);
      });
      pane.scrollTop = 0;
      if (window.innerWidth <= 900) window.scrollTo(0, 0);
      if (target === 'design') {
        renderSideSettingsPreview(Boolean(unsavedSettingsBackup));
      }
    }
    window.setDirectorySubtab = setDirectorySubtab;
    const dirSubtabBar = document.getElementById('dirSubtabBar');
    if (dirSubtabBar && !dirSubtabBar.dataset.wired) {
      dirSubtabBar.dataset.wired = '1';
      dirSubtabBar.querySelectorAll('.dir-subtab-btn[data-dir-tab]').forEach((btn) => {
        btn.addEventListener('click', () => setDirectorySubtab(btn.getAttribute('data-dir-tab')));
      });
    }

    function renderSideSettingsPreview(isUnsaved) {
      const bodyEl = document.getElementById('settingsSidePreviewBody');
      const badgeEl = document.getElementById('settingsSideStatusBadge');
      const btnRevertSide = document.getElementById('btnRevertSidePreview');
      const btnSaveSide = document.getElementById('btnSaveSidePreview');
      if (!bodyEl) return;

      if (badgeEl) {
        if (isUnsaved) {
          badgeEl.textContent = 'Chưa lưu';
          badgeEl.style.background = '#fef3c7';
          badgeEl.style.color = '#92400e';
          badgeEl.style.borderColor = '#fcd34d';
        } else {
          badgeEl.textContent = '✓ Đã lưu';
          badgeEl.style.background = '#ecfdf5';
          badgeEl.style.color = '#047857';
          badgeEl.style.borderColor = '#a7f3d0';
        }
      }
      if (btnRevertSide) btnRevertSide.style.display = isUnsaved ? 'inline-flex' : 'none';
      if (btnSaveSide) btnSaveSide.style.display = isUnsaved ? 'inline-flex' : 'none';

      const s = state.settings || {};
      if (state.fetData && state.gridSpec && window.CanvasRenderer && window.CanvasRenderer.renderTimetableToCanvas) {
        try {
          let entity = null;
          if (activeStyleTarget === 'teacher' && state.teachersList.length) {
            entity = (state.selectedType === 'teacher' && state.teachersList.find((t) => t.name === state.selectedName)) || state.teachersList[0];
          } else if (activeStyleTarget === 'class' && state.classesList.length) {
            entity = (state.selectedType === 'class' && state.classesList.find((c) => c.name === state.selectedName)) || state.classesList[0];
          } else if (state.teachersList.length) {
            entity = state.teachersList[0];
          } else if (state.classesList.length) {
            entity = state.classesList[0];
          }
          if (entity && entity.timetable) {
            const tmpCanvas = document.createElement('canvas');
            const previewOpts = Object.assign({}, s, { dpiScale: 1.5 });
            window.CanvasRenderer.renderTimetableToCanvas(tmpCanvas, state.gridSpec, entity.timetable, previewOpts);
            const dataUrl = tmpCanvas.toDataURL('image/png');
            bodyEl.innerHTML = `<div style="text-align:center;">
              <img src="${dataUrl}" alt="Xem trước TKB" style="width:100%;height:auto;border-radius:8px;border:1px solid #cbd5e1;box-shadow:0 4px 14px rgba(15,23,42,0.08);" />
            </div>`;
            return;
          }
        } catch (_) {}
      }
      openSettingsExampleModal('', bodyEl);
    }

    function openSettingsExampleModal(sectionLabel, targetBodyEl) {
      const modal = document.getElementById('settingsPreviewModal');
      const titleEl = document.getElementById('settingsPreviewTitle');
      const subEl = document.getElementById('settingsPreviewSub');
      const bodyEl = targetBodyEl || document.getElementById('settingsPreviewBody');
      if (!bodyEl) return;

      const s = state.settings || {};
      const lbl = String(sectionLabel || '').trim();
      if (!targetBodyEl && titleEl) titleEl.textContent = lbl ? `👁️ Xem trước "${lbl}" (Chưa lưu)` : '👁️ Xem trước thay đổi TKB (Chưa lưu)';
      if (!targetBodyEl && subEl) subEl.textContent = 'Kiểm tra giao diện thực tế trước khi bấm "💾 Lưu cài đặt này" hoặc "↩️ Hoàn tác"';

      const themeColors = {
        'royal-blue': ['#1e40af', '#3b82f6', '#eff6ff'],
        'pastel-subjects': ['#3b82f6', '#ec4899', '#fdf2f8'],
        'emerald': ['#047857', '#10b981', '#ecfdf5'],
        'indigo': ['#3730a3', '#6366f1', '#eef2ff'],
        'slate': ['#1e293b', '#475569', '#f1f5f9'],
        'amber': ['#b45309', '#f59e0b', '#fffbeb']
      };
      const tc = themeColors[s.theme] || themeColors['royal-blue'];
      const titleColors = { crimson: '#b91c1c', navy: '#1e3a8a', emerald: '#047857', slate: '#0f172a' };
      const tColor = titleColors[s.titleColorMode] || '#1e3a8a';

      const headerBlock = () => `
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;border-bottom:2px solid ${tc[0]};padding-bottom:8px;">
            <div>
              <div style="font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">${escapeHtmlText(s.governingBody || 'SỞ GD&ĐT PHÚ THỌ')}</div>
              <div style="font-size:13px;font-weight:700;color:#0f172a;">${escapeHtmlText(s.schoolName || 'TRƯỜNG THPT MẪU')}</div>
            </div>
            <div style="text-align:right;font-size:11.5px;color:#334155;">
              <div><strong>${escapeHtmlText(s.semesterText || 'Học kỳ I — Năm học 2026 - 2027')}</strong></div>
              <div style="color:#64748b;">Áp dụng từ: <strong>${escapeHtmlText(s.effectiveDate || getNextMondayDateStr())}</strong></div>
            </div>
          </div>
          <div style="text-align:center;margin-top:8px;">
            <div style="font-size:18px;font-weight:700;color:${tColor};letter-spacing:0.4px;">THỜI KHÓA BIỂU LỚP 10A1</div>
            <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin-top:8px;">
              ${(s.weekdayFormat === 'short' ? ['T2','T3','T4','T5','T6','T7'] : ['Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy']).map(d =>
                `<div style="background:${tc[0]};color:#fff;font-size:11px;font-weight:700;padding:4px 2px;border-radius:4px;">${escapeHtmlText(d)}</div>`
              ).join('')}
            </div>
          </div>
        </div>`;

      const gridBlock = () => `
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;margin-bottom:10px;">
          <div style="font-size:11.5px;font-weight:700;color:${tc[0]};margin-bottom:6px;">📅 Mô phỏng Bố cục & Ô tiết học (${s.alwaysShowTwoSessions ? '2 buổi Sáng + Chiều' : 'Tự động theo dữ liệu'} • ${s.mergeConsecutive ? 'Gộp tiết liền nhau' : 'Tách từng tiết'})</div>
          <table style="width:100%;border-collapse:collapse;font-size:11.5px;text-align:center;">
            <thead><tr style="background:${tc[2]};color:${tc[0]};"><th style="border:1px solid #cbd5e1;padding:4px;width:65px;">Buổi / Tiết</th><th style="border:1px solid #cbd5e1;padding:4px;">Thứ Hai</th><th style="border:1px solid #cbd5e1;padding:4px;">Thứ Ba</th></tr></thead>
            <tbody>
              <tr>
                <td style="border:1px solid #cbd5e1;padding:5px;font-weight:700;background:#f8fafc;">Sáng • T1</td>
                <td rowspan="${s.mergeConsecutive ? 2 : 1}" style="border:1px solid #cbd5e1;padding:5px;background:${tc[2]};vertical-align:middle;">
                  <div style="font-weight:700;color:#0f172a;">Toán ${s.mergeConsecutive ? '<span style="font-size:10px;color:#2563eb;">(2T liền)</span>' : ''}</div>
                  ${s.showSecondaryInfo ? '<div style="font-size:10.5px;color:#475569;">Phạm Văn Việt</div>' : ''}
                  ${s.showRoom ? '<div style="font-size:10px;color:#047857;">P.101</div>' : ''}
                </td>
                <td style="border:1px solid #cbd5e1;padding:5px;">
                  <div style="font-weight:700;">Ngữ văn</div>
                  ${s.showSecondaryInfo ? '<div style="font-size:10.5px;color:#475569;">Nguyễn Thị Lan</div>' : ''}
                </td>
              </tr>
              <tr>
                <td style="border:1px solid #cbd5e1;padding:5px;font-weight:700;background:#f8fafc;">Sáng • T2</td>
                ${s.mergeConsecutive ? '' : '<td style="border:1px solid #cbd5e1;padding:5px;"><div style="font-weight:700;">Toán</div></td>'}
                <td style="border:1px solid #cbd5e1;padding:5px;color:#94a3b8;">(Trống)</td>
              </tr>
              ${s.showLunchStrip ? `<tr><td colspan="3" style="border:1px solid #cbd5e1;padding:3px;background:#fffbeb;color:#b45309;font-size:10.5px;font-weight:700;">☀️ NGHỈ TRƯA</td></tr>` : ''}
              <tr>
                <td style="border:1px solid #cbd5e1;padding:5px;font-weight:700;background:#f8fafc;">Chiều • ${s.renumberAfternoon ? 'T1' : 'T6'}</td>
                <td style="border:1px solid #cbd5e1;padding:5px;"><div style="font-weight:700;">Ôn TN Toán</div>${s.showSecondaryInfo ? '<div style="font-size:10.5px;color:#475569;">Phạm Văn Việt</div>' : ''}</td>
                <td style="border:1px solid #cbd5e1;padding:5px;color:#94a3b8;">(Trống)</td>
              </tr>
            </tbody>
          </table>
          ${s.showStats ? '<div style="margin-top:6px;font-size:11px;color:#334155;background:#f1f5f9;padding:4px 8px;border-radius:6px;">📊 Thống kê mẫu: Tổng 30 tiết/tuần • Sáng: 22T • Chiều: 8T</div>' : ''}
        </div>`;

      const footerBlock = () => `
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;margin-bottom:8px;">
          ${s.showFooter ? `
            <div style="display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;font-size:11.5px;">
              <div style="flex:1;min-width:220px;color:#334155;white-space:pre-line;"><strong>Ghi chú:</strong>\n${escapeHtmlText(s.footerNotes || '')}</div>
              <div style="text-align:center;min-width:170px;">
                <div style="font-style:italic;color:#475569;">${escapeHtmlText(s.signatureDateLine || '..., ngày ... tháng ... năm 2026')}</div>
                <div style="font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtmlText(s.signatureTitle || 'HIỆU TRƯỞNG')}</div>
                <div style="margin-top:22px;font-weight:700;color:#1e293b;">${escapeHtmlText(s.signatureName || '(Ký, ghi rõ họ tên)')}</div>
              </div>
            </div>
          ` : '<div style="color:#64748b;font-size:12px;">ℹ️ Phần Ghi chú & Chữ ký cuối bảng đang được <strong>Tắt</strong>.</div>'}
        </div>`;

      let html = '';
      if (lbl.includes('Giao diện')) {
        const savePrefs = (window.ZipExporter && window.ZipExporter.getSavePrefs) ? window.ZipExporter.getSavePrefs() : { saveMode: 'default', openAfterSave: false };
        html = `
          <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
              <span style="display:inline-block;width:36px;height:36px;border-radius:8px;background:linear-gradient(135deg,${tc[0]},${tc[1]});"></span>
              <div>
                <div style="font-weight:700;color:#0f172a;">Bảng màu: ${escapeHtmlText(s.theme || 'royal-blue')} • Độ nét: ${escapeHtmlText(String(s.dpiScale || 2))}x</div>
                <div style="font-size:12px;color:#475569;">Phông chữ: ${escapeHtmlText(s.fontFamily || 'sans')} • Tỉ lệ chữ: ${Math.round((Number(s.fontScale) || 1) * 100)}% • Tên file: ${s.filenameMode === 'unicode' ? 'Có dấu tiếng Việt' : 'Không dấu (ASCII)'}</div>
              </div>
            </div>
            <div style="padding:8px 10px;border-radius:8px;background:${tc[2]};border:1px solid #bfdbfe;font-size:12px;color:#1e293b;">
              📁 Chế độ lưu file: <strong>${savePrefs.saveMode === 'ask' ? 'Hỏi vị trí lưu mỗi lần xuất' : 'Lưu nhanh vào Downloads'}</strong> • Tự mở file sau khi lưu: <strong>${savePrefs.openAfterSave ? 'Bật' : 'Tắt'}</strong>
            </div>
          </div>`;
      } else if (lbl.includes('Tiêu đề')) {
        html = headerBlock();
      } else if (lbl.includes('Đổi tên')) {
        const entries = Object.entries(state.nameMap || {}).slice(0, 6);
        const rowsHtml = entries.length
          ? entries.map(([k, v]) => `<tr><td style="padding:4px 8px;border:1px solid #e2e8f0;">${escapeHtmlText(k)}</td><td style="padding:4px 8px;border:1px solid #e2e8f0;font-weight:700;color:#047857;">→ ${escapeHtmlText(v)}</td></tr>`).join('')
          : `<tr><td style="padding:4px 8px;border:1px solid #e2e8f0;">Việt <em>(ví dụ)</em></td><td style="padding:4px 8px;border:1px solid #e2e8f0;font-weight:700;color:#047857;">→ Phạm Văn Việt</td></tr>`;
        html = `
          <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;">
            <div style="font-size:12.5px;margin-bottom:8px;">Ưu tiên tên dài: <strong>${s.useLongNames ? 'Đang BẬT' : 'Đang TẮT'}</strong> • Đọc LongName từ file FET: <strong>${s.useFetLongNames ? 'Đang BẬT' : 'Đang TẮT'}</strong></div>
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <thead><tr style="background:#f1f5f9;"><th style="padding:4px 8px;border:1px solid #e2e8f0;text-align:left;">Tên ngắn trong TKB</th><th style="padding:4px 8px;border:1px solid #e2e8f0;text-align:left;">Tên dài hiển thị</th></tr></thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>`;
      } else if (lbl.includes('Bố cục')) {
        html = gridBlock();
      } else if (lbl.includes('Ghi chú')) {
        html = footerBlock();
      } else {
        html = headerBlock() + gridBlock() + footerBlock();
      }

      bodyEl.innerHTML = html;
      if (!targetBodyEl && modal) modal.classList.add('visible');
    }

    const btnSaveSide = document.getElementById('btnSaveSidePreview');
    const btnRevertSide = document.getElementById('btnRevertSidePreview');
    if (btnSaveSide) {
      btnSaveSide.addEventListener('click', () => {
        clearTimeout(effDateSyncTimer);
        readInputsToSettings(false);
        unsavedSettingsBackup = null;
        if (els.inpEffectiveDate) {
          syncActiveSessionEffectiveDateFromSettings(els.inpEffectiveDate.value);
        }
        if (els.selSaveMode && els.chkOpenAfterSave && window.ZipExporter && window.ZipExporter.setSavePrefs) {
          window.ZipExporter.setSavePrefs({
            saveMode: els.selSaveMode.value,
            openAfterSave: els.chkOpenAfterSave.checked
          });
        }
        if (state.fetData) rebuildAllSchedules(true, { preserveMainTab: true });
        renderSideSettingsPreview(false);
        showToast('✓ Đã lưu & áp dụng cài đặt!');
      });
    }
    if (btnRevertSide) {
      btnRevertSide.addEventListener('click', () => {
        clearTimeout(effDateSyncTimer);
        if (unsavedSettingsBackup) {
          state.settings = Object.assign({}, unsavedSettingsBackup);
          unsavedSettingsBackup = null;
          persistSettings();
          syncSettingsToInputs();
          syncActiveSessionEffectiveDateFromSettings(state.settings.effectiveDate, { preserveCustomFlag: true });
          if (state.fetData) renderCurrentPreview();
        }
        renderSideSettingsPreview(false);
        showToast('Đã hoàn tác về cài đặt đã lưu trước đó.');
      });
    }
    document.querySelector('.main-nav-tab[data-main-tab="directory"]')?.addEventListener('click', () => {
      setTimeout(() => renderSideSettingsPreview(Boolean(unsavedSettingsBackup)), 60);
    });

    const closeSettingsExampleModal = () => {
      const modal = document.getElementById('settingsPreviewModal');
      if (modal) modal.classList.remove('visible');
    };
    const btnCloseSPX = document.getElementById('btnCloseSettingsPreviewX');
    const btnCloseSP = document.getElementById('btnCloseSettingsPreview');
    const btnSaveFromPreview = document.getElementById('btnSaveFromPreviewModal');
    const btnRevertPreview = document.getElementById('btnRevertPreviewModal');
    const spModal = document.getElementById('settingsPreviewModal');
    if (btnCloseSPX) btnCloseSPX.addEventListener('click', closeSettingsExampleModal);
    if (btnCloseSP) btnCloseSP.addEventListener('click', closeSettingsExampleModal);
    if (btnSaveFromPreview) {
      btnSaveFromPreview.addEventListener('click', () => {
        clearTimeout(effDateSyncTimer);
        readInputsToSettings(false);
        unsavedSettingsBackup = null;
        if (els.inpEffectiveDate) {
          syncActiveSessionEffectiveDateFromSettings(els.inpEffectiveDate.value);
        }
        if (els.selSaveMode && els.chkOpenAfterSave && window.ZipExporter && window.ZipExporter.setSavePrefs) {
          window.ZipExporter.setSavePrefs({
            saveMode: els.selSaveMode.value,
            openAfterSave: els.chkOpenAfterSave.checked
          });
        }
        if (state.fetData) rebuildAllSchedules(true, { preserveMainTab: true });
        closeSettingsExampleModal();
        showToast('✓ Đã lưu & áp dụng cài đặt!');
      });
    }
    if (btnRevertPreview) {
      btnRevertPreview.addEventListener('click', () => {
        clearTimeout(effDateSyncTimer);
        if (unsavedSettingsBackup) {
          state.settings = Object.assign({}, unsavedSettingsBackup);
          unsavedSettingsBackup = null;
          persistSettings();
          syncSettingsToInputs();
          syncActiveSessionEffectiveDateFromSettings(state.settings.effectiveDate, { preserveCustomFlag: true });
          if (state.fetData) renderCurrentPreview();
        }
        closeSettingsExampleModal();
        showToast('Đã hoàn tác về cài đặt đã lưu trước đó.');
      });
    }
    // Không tự đóng popup khi click vào vùng tối nền

    const saveAllAndNotify = (sectionLabel) => {
      clearTimeout(effDateSyncTimer);
      readInputsToSettings(false);
      unsavedSettingsBackup = null;
      if (els.inpEffectiveDate) {
        syncActiveSessionEffectiveDateFromSettings(els.inpEffectiveDate.value);
      }
      if (els.selSaveMode && els.chkOpenAfterSave && window.ZipExporter && window.ZipExporter.setSavePrefs) {
        window.ZipExporter.setSavePrefs({
          saveMode: els.selSaveMode.value,
          openAfterSave: els.chkOpenAfterSave.checked
        });
      }
      if (state.fetData) {
        rebuildAllSchedules(true, { preserveMainTab: true });
      }
      renderSideSettingsPreview(false);
      showToast(sectionLabel ? `✓ Đã lưu & bảo lưu mục "${sectionLabel}"!` : '✓ Đã lưu & bảo lưu toàn bộ cài đặt trên máy!');
    };

    if (els.btnSaveSettings) {
      els.btnSaveSettings.addEventListener('click', () => saveAllAndNotify(''));
    }
    document.querySelectorAll('.btn-save-section').forEach((btn) => {
      btn.addEventListener('click', () => {
        saveAllAndNotify(btn.dataset.section || 'Cài đặt');
      });
    });

    const SECTION_SETTING_KEYS = {
      'Giao diện & Lưu file': ['theme', 'templateStyle', 'cellColorMode', 'cellPrimaryColor', 'cellSecondaryColor', 'fontFamily', 'fontScale', 'dpiScale', 'filenameMode'],
      'Tiêu đề, Thứ & Trường học': ['governingBody', 'schoolName', 'semesterText', 'effectiveDate', 'effectiveDateCustom', 'titleStyle', 'titleColorMode', 'govColorMode', 'schoolColorMode', 'titleFontSize', 'weekdayFormat', 'customWeekdays', 'schoolLogoDataUrl', 'schoolLogoSize'],
      'Đổi tên ngắn → dài': ['useLongNames', 'useFetLongNames'],
      'Bố cục 2 buổi & Ô tiết học': ['sessionMode', 'morningPeriodCount', 'studentLevel', 'alwaysShowTwoSessions', 'renumberAfternoon', 'hideVirtualPeriods', 'virtualKeywords', 'virtualWhitelist', 'mergeConsecutive', 'mergedPrimaryClassOnly', 'showSecondaryInfo', 'showRoom', 'showLunchStrip', 'showStats', 'showDetailedBreakdown', 'cellSubjectSize', 'cellSecondarySize'],
      'Ghi chú & Chữ ký': ['showFooter', 'footerNotes', 'signatureDateLine', 'signatureTitle', 'signatureName']
    };

    document.querySelectorAll('.btn-reset-section').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sec = btn.dataset.section || '';
        const keys = SECTION_SETTING_KEYS[sec];
        if (!keys) return;
        const stObj = getStyleTargetObj();
        keys.forEach((k) => {
          if (INDEPENDENT_STYLE_KEYS.includes(k)) {
            stObj[k] = DEFAULT_SETTINGS[k];
          } else {
            state.settings[k] = DEFAULT_SETTINGS[k];
          }
        });
        if (sec === 'Tiêu đề, Thứ & Trường học') {
          state.settings.schoolName = (state.fetData && state.fetData.institutionName) ? state.fetData.institutionName : '';
          state.settings.effectiveDate = getNextMondayDateStr();
          state.settings._logoImage = null;
        }
        if (sec === 'Giao diện & Lưu file' && window.ZipExporter && window.ZipExporter.setSavePrefs) {
          window.ZipExporter.setSavePrefs({ saveMode: 'default', openAfterSave: false });
          if (els.selSaveMode) els.selSaveMode.value = 'default';
          if (els.chkOpenAfterSave) els.chkOpenAfterSave.checked = false;
        }
        unsavedSettingsBackup = null;
        clearTimeout(effDateSyncTimer);
        persistSettings();
        syncSettingsToInputs();
        if (sec === 'Tiêu đề, Thứ & Trường học') {
          syncSchoolLogoUI();
          syncActiveSessionEffectiveDateFromSettings(state.settings.effectiveDate, { preserveCustomFlag: true });
        }
        if (state.fetData) rebuildAllSchedules(true, { preserveMainTab: true });
        renderSideSettingsPreview(false);
        showToast(`↺ Đã đặt lại mục "${sec}" về mặc định!`);
      });
    });

    if (els.btnResetDefaults) {
      els.btnResetDefaults.addEventListener('click', () => {
        clearTimeout(effDateSyncTimer);
        const currentSchool = state.fetData && state.fetData.institutionName ? state.fetData.institutionName : '';
        state.settings = Object.assign({}, DEFAULT_SETTINGS, {
          schoolName: currentSchool,
          effectiveDate: getNextMondayDateStr(),
          effectiveDateCustom: false
        });
        persistSettings();
        syncSettingsToInputs();
        syncActiveSessionEffectiveDateFromSettings(state.settings.effectiveDate, { preserveCustomFlag: true });
        rebuildAllSchedules(true, { preserveMainTab: true });
        renderSideSettingsPreview(false);
        showToast('Đã đặt lại cài đặt giao diện mặc định.');
      });
    }

    window.addEventListener('keydown', (e) => {
      const tqv = document.getElementById('teacherQuickViewModal');
      if (tqv && tqv.classList.contains('visible')) {
        if (e.key === 'Escape') tqv.classList.remove('visible');
        return;
      }
      if (els.nameMapModal.classList.contains('visible')) {
        if (e.key === 'Escape') closeNameMapModal();
        return;
      }
      if (!state.fetData) return;
      // Chỉ xử lý phím lên/xuống chuyển Lớp/GV khi đang mở Tab 2 (Xem & Xuất Ảnh) và không có popup nào che
      const activeMainTab = document.querySelector('.main-nav-tab.active')?.dataset?.mainTab || '';
      const appDlg = document.getElementById('appDialogModal');
      const hasOpenOverlay = Boolean(
        (appDlg && appDlg.style.display !== 'none')
        || document.querySelector('#tkbImportModeBackdrop, #tkbMergeVisualDiffBackdrop, #tkbOverwriteConfirmBackdrop, #procExcludeBackdrop')
      );
      if (activeMainTab !== 'export' || hasOpenOverlay) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        stepEntity(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepEntity(-1);
      }
    });

    if (els.selFreeDay) els.selFreeDay.addEventListener('change', renderFreeTeachers);
    if (els.selFreeSession) {
      els.selFreeSession.addEventListener('change', () => {
        updateFreePeriodOptions(els.selFreePeriod ? els.selFreePeriod.value : '0');
        renderFreeTeachers();
      });
    }
    if (els.selFreePeriod) els.selFreePeriod.addEventListener('change', renderFreeTeachers);
    const chkFreeApplySub = document.getElementById('chkFreeApplySub');
    if (chkFreeApplySub) chkFreeApplySub.addEventListener('change', renderFreeTeachers);
    if (els.selFreeSubject) {
      els.selFreeSubject.addEventListener('change', () => {
        if (els.freeSubjectsChips) {
          els.freeSubjectsChips.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = false; });
        }
        syncFreeSubjUI(true);
      });
    }
    if (els.btnFreeSubjDropdown && els.freeSubjDropdownPanel) {
      const closeFreeSubjPanel = () => {
        els.freeSubjDropdownPanel.style.display = 'none';
        els.freeSubjDropdownPanel.classList.remove('mp-portal-panel');
      };
      if (!els.freeSubjDropdownPanel.querySelector('.mp-obs-panel-hdr')) {
        const hdr = document.createElement('div');
        hdr.className = 'mp-obs-panel-hdr';
        hdr.innerHTML = '<span>📚 Chọn môn lọc GV trống</span><button type="button" class="mp-obs-panel-close" aria-label="Đóng">✕</button>';
        hdr.querySelector('.mp-obs-panel-close')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          closeFreeSubjPanel();
        });
        els.freeSubjDropdownPanel.insertBefore(hdr, els.freeSubjDropdownPanel.firstChild);
      }
      els.btnFreeSubjDropdown.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = els.freeSubjDropdownPanel.style.display !== 'none';
        if (isOpen) {
          closeFreeSubjPanel();
        } else {
          if (window.innerWidth <= 900) {
            if (els.freeSubjDropdownPanel.parentElement !== document.body) {
              document.body.appendChild(els.freeSubjDropdownPanel);
            }
            els.freeSubjDropdownPanel.classList.add('mp-portal-panel');
          } else {
            if (els.freeSubjDropdownWrap && els.freeSubjDropdownPanel.parentElement !== els.freeSubjDropdownWrap) {
              els.freeSubjDropdownWrap.appendChild(els.freeSubjDropdownPanel);
            }
            els.freeSubjDropdownPanel.classList.remove('mp-portal-panel');
          }
          els.freeSubjDropdownPanel.style.display = 'block';
          if (els.inpFreeSubjSearch) {
            setTimeout(() => els.inpFreeSubjSearch.focus(), 40);
          }
        }
      });
      document.addEventListener('click', (e) => {
        if (
          els.freeSubjDropdownPanel.style.display !== 'none'
          && (!els.freeSubjDropdownWrap || !els.freeSubjDropdownWrap.contains(e.target))
          && !els.freeSubjDropdownPanel.contains(e.target)
        ) {
          closeFreeSubjPanel();
        }
      });
    }
    const normalizeViSearch = (s) => String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
    const matchesViSearch = (haystack, query) => {
      const q = normalizeViSearch(query).trim();
      if (!q) return true;
      const hay = normalizeViSearch(haystack);
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    };

    const filterFreeSubjList = () => {
      if (!els.inpFreeSubjSearch || !els.freeSubjectsChips) return;
      const q = els.inpFreeSubjSearch.value;
      els.freeSubjectsChips.querySelectorAll('.group-tea-row').forEach((row) => {
        row.style.display = matchesViSearch(row.dataset.search || '', q) ? 'flex' : 'none';
      });
    };
    if (els.inpFreeSubjSearch && els.freeSubjectsChips) {
      els.inpFreeSubjSearch.addEventListener('input', filterFreeSubjList);
    }
    if (els.btnFreeSubjSearchClear && els.inpFreeSubjSearch) {
      els.btnFreeSubjSearchClear.addEventListener('click', () => {
        els.inpFreeSubjSearch.value = '';
        filterFreeSubjList();
        els.inpFreeSubjSearch.focus();
      });
    }
    if (els.btnFreeSubjSelectVisible && els.freeSubjectsChips) {
      els.btnFreeSubjSelectVisible.addEventListener('click', () => {
        els.freeSubjectsChips.querySelectorAll('.group-tea-row').forEach((row) => {
          if (row.style.display !== 'none') {
            const cb = row.querySelector('input[type="checkbox"]');
            if (cb) cb.checked = true;
          }
        });
        if (els.selFreeSubject) els.selFreeSubject.value = '';
        syncFreeSubjUI(true);
      });
    }
    if (els.btnFreeSubjClearInList && els.freeSubjectsChips) {
      els.btnFreeSubjClearInList.addEventListener('click', () => {
        els.freeSubjectsChips.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = false; });
        if (els.selFreeDept) els.selFreeDept.value = '';
        if (els.selFreeSubject) els.selFreeSubject.value = '';
        syncFreeSubjUI(true);
      });
    }
    if (els.selFreeDept) {
      els.selFreeDept.addEventListener('change', () => {
        if (els.freeSubjectsChips && els.selFreeDept.value && window.ToChuyenMon) {
          const deptObj = window.ToChuyenMon.getDepartments().find((d) => d.name === els.selFreeDept.value);
          const deptSubjs = new Set();
          if (deptObj) {
            state.teachersList.forEach((t) => {
              const s = getTeacherSubjectsSet(t);
              const rec = window.ToChuyenMon.findStaffForTeacher(t.name, t.displayName || t.name, s);
              if (rec && rec.dept === deptObj.name) s.forEach((x) => deptSubjs.add(x));
            });
          }
          els.freeSubjectsChips.querySelectorAll('input[type="checkbox"]').forEach((c) => {
            c.checked = deptSubjs.has(c.dataset.subj);
          });
        }
        syncFreeSubjUI(true);
      });
    }
    if (els.btnFreeSubjClear) {
      els.btnFreeSubjClear.addEventListener('click', () => {
        if (els.freeSubjectsChips) {
          els.freeSubjectsChips.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = false; });
        }
        if (els.selFreeDept) els.selFreeDept.value = '';
        if (els.selFreeSubject) els.selFreeSubject.value = '';
        syncFreeSubjUI(true);
      });
    }
    if (els.btnExportFreeMatrixExcel) els.btnExportFreeMatrixExcel.addEventListener('click', exportFreeMatrixExcel);
    if (els.btnExportFreeMatrixWord) els.btnExportFreeMatrixWord.addEventListener('click', exportFreeMatrixWord);
    if (els.btnExportFreeWord) els.btnExportFreeWord.addEventListener('click', exportFreeWord);
    if (els.btnExportFreeExcel) els.btnExportFreeExcel.addEventListener('click', exportFreeExcel);

    if (els.selDutyDay) {
      els.selDutyDay.addEventListener('change', () => {
        if (els.chkDutyRealtime) els.chkDutyRealtime.checked = false;
        renderDutyTable();
      });
    }
    if (els.selDutySession) {
      els.selDutySession.addEventListener('change', () => {
        if (els.chkDutyRealtime) els.chkDutyRealtime.checked = false;
        updateDutyPeriodOptions(els.selDutyPeriod ? els.selDutyPeriod.value : '0');
        renderDutyTable();
      });
    }
    if (els.selDutyPeriod) {
      els.selDutyPeriod.addEventListener('change', () => {
        if (els.chkDutyRealtime) els.chkDutyRealtime.checked = false;
        renderDutyTable();
      });
    }
    if (els.btnDutyNow) {
      els.btnDutyNow.addEventListener('click', () => {
        if (els.chkDutyRealtime) els.chkDutyRealtime.checked = true;
        selectDutyByCurrentClock({ silent: false, forceRender: true });
      });
    }
    const btnDutyNext = document.getElementById('btnDutyNextSlot');
    if (btnDutyNext) {
      btnDutyNext.addEventListener('click', () => stepDutySlot(1));
    }
    if (els.chkDutyRealtime) {
      els.chkDutyRealtime.addEventListener('change', () => {
        if (els.chkDutyRealtime.checked) {
          selectDutyByCurrentClock({ silent: true, forceRender: true });
        }
      });
    }
    if (els.btnFreeNow) {
      els.btnFreeNow.addEventListener('click', () => {
        if (els.chkFreeRealtime) els.chkFreeRealtime.checked = true;
        selectFreeByCurrentClock({ silent: false, forceRender: true });
      });
    }
    const togglePeriodTimesAt = (hostId) => {
      if (!els.periodTimesConfigPanel) return;
      const host = document.getElementById(hostId);
      const isSameHost = host && els.periodTimesConfigPanel.parentElement === host;
      const isOpen = els.periodTimesConfigPanel.style.display !== 'none';
      if (host && !isSameHost) {
        host.appendChild(els.periodTimesConfigPanel);
        syncPeriodTimesToInputs();
        els.periodTimesConfigPanel.style.display = 'block';
        return;
      }
      if (!isOpen) syncPeriodTimesToInputs();
      els.periodTimesConfigPanel.style.display = isOpen ? 'none' : 'block';
    };
    if (els.btnTogglePeriodTimes && els.periodTimesConfigPanel) {
      els.btnTogglePeriodTimes.addEventListener('click', () => togglePeriodTimesAt('freePeriodTimesHost'));
    }
    const btnToggleDutyPt = document.getElementById('btnTogglePeriodTimesDuty');
    if (btnToggleDutyPt && els.periodTimesConfigPanel) {
      btnToggleDutyPt.addEventListener('click', () => togglePeriodTimesAt('dutyPeriodTimesHost'));
    }
    const syncAllRealtimeViews = () => {
      if (els.chkFreeRealtime && els.chkFreeRealtime.checked) {
        selectFreeByCurrentClock({ silent: true, forceRender: true });
      } else {
        updateFreeRealtimeBadge();
      }
      if (els.chkDutyRealtime && els.chkDutyRealtime.checked) {
        selectDutyByCurrentClock({ silent: true, forceRender: true });
      } else {
        updateDutyRealtimeBadge();
      }
      if (state.fetData && state.gridSpec) {
        selectLiveTeachByClock(true);
      }
      renderTkbLiveOverlay();
      if (window.TodaySummary && typeof window.TodaySummary.refreshHomeCard === 'function') {
        window.TodaySummary.refreshHomeCard();
      }
    };
    if (els.btnSavePeriodTimes) {
      els.btnSavePeriodTimes.addEventListener('click', () => {
        const nextCfg = {
          morning: [],
          afternoon: [],
          lunchStart: (document.getElementById('inpLunchStart')?.value) || DEFAULT_PERIOD_TIMES.lunchStart,
          lunchEnd: (document.getElementById('inpLunchEnd')?.value) || DEFAULT_PERIOD_TIMES.lunchEnd,
          eveningStart: (document.getElementById('inpEveningStart')?.value) || DEFAULT_PERIOD_TIMES.eveningStart,
          eveningEnd: (document.getElementById('inpEveningEnd')?.value) || DEFAULT_PERIOD_TIMES.eveningEnd,
          updatedAt: Date.now()
        };
        for (let i = 0; i < 5; i++) {
          const mEl = els['inpMorningP' + (i + 1)];
          const aEl = els['inpAfternoonP' + (i + 1)];
          nextCfg.morning.push((mEl && mEl.value) || DEFAULT_PERIOD_TIMES.morning[i]);
          nextCfg.afternoon.push((aEl && aEl.value) || DEFAULT_PERIOD_TIMES.afternoon[i]);
        }
        try { localStorage.setItem(PERIOD_TIMES_STORAGE_KEY, JSON.stringify(nextCfg)); } catch (_) {}
        syncAllRealtimeViews();
        if (window.CloudSync && typeof window.CloudSync.markDirty === 'function') {
          window.CloudSync.markDirty();
        }
        if (els.periodTimesConfigPanel) els.periodTimesConfigPanel.style.display = 'none';
        showToast('✓ Đã lưu khung giờ bắt đầu từng tiết!');
      });
    }
    if (els.btnResetPeriodTimes) {
      els.btnResetPeriodTimes.addEventListener('click', async () => {
        const ok = await window.showAppConfirm({
          title: 'Khôi phục khung giờ học mặc định',
          message: 'Khung giờ học ảnh hưởng trực tiếp đến tra cứu Thời gian thực (Dự giờ & GV trống tiết), Lịch thi và Xuất TKB.\nBạn có chắc muốn đặt lại về giờ mặc định?',
          okText: '✓ Đặt lại mặc định',
          cancelText: 'Hủy',
          tone: 'warn'
        });
        if (!ok) return;
        try { localStorage.removeItem(PERIOD_TIMES_STORAGE_KEY); } catch (_) {}
        syncPeriodTimesToInputs();
        syncAllRealtimeViews();
        if (window.CloudSync && typeof window.CloudSync.markDirty === 'function') {
          window.CloudSync.markDirty();
        }
        showToast('Đã khôi phục khung giờ mặc định.');
      });
    }
    if (els.chkFreeRealtime) {
      els.chkFreeRealtime.addEventListener('change', () => {
        if (els.chkFreeRealtime.checked) {
          selectFreeByCurrentClock({ silent: true, forceRender: true });
        }
      });
    }
    [els.selFreeDay, els.selFreeSession, els.selFreePeriod].forEach((sel) => {
      if (sel) {
        sel.addEventListener('change', () => {
          if (els.chkFreeRealtime) els.chkFreeRealtime.checked = false;
        });
      }
    });
    setInterval(() => {
      if (!state.gridSpec) return;
      if (els.freeTeachersSection && els.freeTeachersSection.style.display !== 'none') {
        if (els.chkFreeRealtime && els.chkFreeRealtime.checked) {
          selectFreeByCurrentClock({ silent: true, forceRender: false });
        } else {
          updateFreeRealtimeBadge();
        }
      }
      if (els.auditDutySection && els.auditDutySection.style.display !== 'none') {
        if (els.chkDutyRealtime && els.chkDutyRealtime.checked) {
          selectDutyByCurrentClock({ silent: true, forceRender: false });
        } else {
          updateDutyRealtimeBadge();
        }
      }
      if (els.workspace && els.workspace.classList.contains('active')) {
        renderTkbLiveOverlay();
      }
    }, 15000);
    if (els.selDutyGrade) {
      els.selDutyGrade.addEventListener('change', () => {
        state.dutyGradeFilter = els.selDutyGrade.value || '';
        renderDutyTable();
      });
    }
    if (els.btnExportDutyExcel) els.btnExportDutyExcel.addEventListener('click', exportDutyExcel);
    if (els.btnExportDutyWord) els.btnExportDutyWord.addEventListener('click', exportDutyWord);
    if (els.btnRefreshAudit) {
      els.btnRefreshAudit.addEventListener('click', () => {
        renderAuditReport();
        renderTeachingLoadTable();
        showToast('✓ Đã quét lại toàn bộ Thời khóa biểu!');
      });
    }
    if (els.btnExportAuditExcel) els.btnExportAuditExcel.addEventListener('click', exportAuditExcel);
    const quotaInputs = [
      { el: els.inpTeacherQuota, key: 'gv', def: 17, min: 1 },
      { el: els.inpQuotaTtcm, key: 'ttcm', def: 14, min: 0 },
      { el: els.inpQuotaTpcm, key: 'tpcm', def: 15, min: 0 },
      { el: els.inpQuotaPht, key: 'pht', def: 4, min: 0 },
      { el: els.inpQuotaHt, key: 'ht', def: 2, min: 0 }
    ];
    try {
      const savedQ = Number(localStorage.getItem('fet_teacher_quota_v1'));
      const savedMap = JSON.parse(localStorage.getItem('fet_role_quotas_v1') || '{}');
      quotaInputs.forEach((q) => {
        if (!q.el) return;
        const val = savedMap && Number.isFinite(Number(savedMap[q.key]))
          ? Number(savedMap[q.key])
          : (q.key === 'gv' && savedQ >= 1 && savedQ <= 40 ? savedQ : q.def);
        q.el.value = String(val);
      });
    } catch (_) {}
    const saveAllQuotas = (showMsg) => {
      const obj = {};
      quotaInputs.forEach((q) => {
        if (!q.el) return;
        const v = Math.max(q.min, Math.min(40, Number(q.el.value) || q.def));
        q.el.value = String(v);
        obj[q.key] = v;
      });
      try {
        if (obj.gv) localStorage.setItem('fet_teacher_quota_v1', String(obj.gv));
        localStorage.setItem('fet_role_quotas_v1', JSON.stringify(obj));
      } catch (_) {}
      renderTeachingLoadTable();
      if (showMsg) showToast(`✓ Đã lưu định mức theo chức vụ (GV: ${obj.gv}T, TTCM: ${obj.ttcm}T, TPCM: ${obj.tpcm}T, PHT: ${obj.pht}T, HT: ${obj.ht}T)!`);
    };
    quotaInputs.forEach((q) => {
      if (!q.el) return;
      q.el.addEventListener('input', renderTeachingLoadTable);
      q.el.addEventListener('change', () => saveAllQuotas(false));
    });
    if (els.btnSaveTeacherQuota) {
      els.btnSaveTeacherQuota.addEventListener('click', () => saveAllQuotas(true));
    }
    if (els.teachingLoadContainer) {
      const onDeductionChange = (e) => {
        const inp = e.target && e.target.closest('.teacher-deduction-inp');
        if (!inp) return;
        const teacherKey = inp.getAttribute('data-teacher');
        if (!teacherKey) return;
        const val = Math.max(0, Math.min(30, Number(inp.value) || 0));
        saveTeacherDeduction(teacherKey, val);
        const rows = computeTeachingLoadRows();
        const found = rows.find((r) => r.rawName === teacherKey);
        const tr = inp.closest('tr');
        if (found && tr) {
          const effCell = tr.querySelector('[data-role="eff-quota"]');
          const diffCell = tr.querySelector('[data-role="diff-quota"]');
          if (effCell) effCell.textContent = String(found.effectiveQuota);
          if (diffCell) {
            diffCell.textContent = found.diffQuota > 0 ? `+${found.diffQuota}` : String(found.diffQuota);
            diffCell.style.color = found.diffQuota >= 3 ? '#dc2626' : (found.diffQuota < -2 ? '#2563eb' : '#059669');
          }
        }
      };
      els.teachingLoadContainer.addEventListener('input', onDeductionChange);
      els.teachingLoadContainer.addEventListener('change', onDeductionChange);
    }
    if (els.btnExportLoadExcel) els.btnExportLoadExcel.addEventListener('click', exportTeachingLoadExcel);
    const btnExportOvertimeEl = document.getElementById('btnExportOvertimeExcel');
    if (btnExportOvertimeEl) btnExportOvertimeEl.addEventListener('click', exportOvertimeSettlementExcel);
    const chkIncludeProcLoadEl = document.getElementById('chkIncludeProcLoad');
    if (chkIncludeProcLoadEl) chkIncludeProcLoadEl.addEventListener('change', renderTeachingLoadTable);
    const chkIncludeSubLoadEl = document.getElementById('chkIncludeSubLoad');
    if (chkIncludeSubLoadEl) chkIncludeSubLoadEl.addEventListener('change', renderTeachingLoadTable);
    const selLiveDayEl = document.getElementById('selLiveDay');
    const selLiveSessEl = document.getElementById('selLiveSession');
    const selLivePerEl = document.getElementById('selLivePeriod');
    const btnLiveNowEl = document.getElementById('btnLiveNowClock');
    const inpLiveSearchEl = document.getElementById('inpLiveTeachSearch');
    if (selLiveDayEl) selLiveDayEl.addEventListener('change', renderLiveTeachingNow);
    if (selLiveSessEl) selLiveSessEl.addEventListener('change', () => { populateLiveTeachFilters(); renderLiveTeachingNow(); });
    if (selLivePerEl) selLivePerEl.addEventListener('change', renderLiveTeachingNow);
    if (btnLiveNowEl) btnLiveNowEl.addEventListener('click', () => selectLiveTeachByClock(false));
    if (inpLiveSearchEl) inpLiveSearchEl.addEventListener('input', renderLiveTeachingNow);
    if (els.btnExportLbgExcel) els.btnExportLbgExcel.addEventListener('click', () => exportLichBaoGiang('excel'));
    if (els.btnExportLbgSmas) els.btnExportLbgSmas.addEventListener('click', exportLichBaoGiangSmas);
    if (els.btnConfigSmasSubSubjects) els.btnConfigSmasSubSubjects.addEventListener('click', openSmasSubjectConfigModal);
    if (els.btnQuickConfigSmasSub) els.btnQuickConfigSmasSub.addEventListener('click', openSmasSubjectConfigModal);
    if (els.btnExportLbgWord) els.btnExportLbgWord.addEventListener('click', () => exportLichBaoGiang('word'));
    if (els.selRoomDay) els.selRoomDay.addEventListener('change', renderRoomLookup);
    if (els.selRoomSession) {
      els.selRoomSession.addEventListener('change', () => {
        populateRoomFilters();
        renderRoomLookup();
      });
    }
    if (els.selRoomPeriod) els.selRoomPeriod.addEventListener('change', renderRoomLookup);
    if (els.btnExportMasterTkbExcel) els.btnExportMasterTkbExcel.addEventListener('click', exportMasterTkbExcel);
    if (els.btnExportDeptTkbExcel) {
      els.btnExportDeptTkbExcel.addEventListener('click', async () => {
        const dName = els.selExportDeptExcel ? els.selExportDeptExcel.value : '';
        if (!dName) {
          showToast('Hãy chọn 1 Tổ chuyên môn trước khi tải!', 'error');
          if (els.selExportDeptExcel) els.selExportDeptExcel.focus();
          return;
        }
        const res = buildDeptTkbExcelBlob(dName);
        if (!res || !res.blob) {
          showToast(`Chưa có dữ liệu GV thuộc Tổ ${dName}.`, 'error');
          return;
        }
        const dlRes = await window.ZipExporter.triggerBlobDownload(res.blob, res.filename);
        if (dlRes && !dlRes.cancelled && dlRes.ok !== false) {
          showToast(`✓ Đã xuất TKB Tổ ${dName} (${res.count} GV)!`);
        }
      });
    }
    if (els.btnGroupTeacherDropdown && els.groupTeacherDropdownPanel) {
      const closeGroupTeaPanel = () => {
        els.groupTeacherDropdownPanel.style.display = 'none';
        els.groupTeacherDropdownPanel.classList.remove('mp-portal-panel');
      };
      if (!els.groupTeacherDropdownPanel.querySelector('.mp-obs-panel-hdr')) {
        const hdr = document.createElement('div');
        hdr.className = 'mp-obs-panel-hdr';
        hdr.innerHTML = '<span>👥 Chọn giáo viên họp tổ</span><button type="button" class="mp-obs-panel-close" aria-label="Đóng">✕</button>';
        hdr.querySelector('.mp-obs-panel-close')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          closeGroupTeaPanel();
        });
        els.groupTeacherDropdownPanel.insertBefore(hdr, els.groupTeacherDropdownPanel.firstChild);
      }
      els.btnGroupTeacherDropdown.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = els.groupTeacherDropdownPanel.style.display !== 'none';
        if (isOpen) {
          closeGroupTeaPanel();
        } else {
          if (window.innerWidth <= 900) {
            if (els.groupTeacherDropdownPanel.parentElement !== document.body) {
              document.body.appendChild(els.groupTeacherDropdownPanel);
            }
            els.groupTeacherDropdownPanel.classList.add('mp-portal-panel');
          } else {
            if (els.groupTeaDropdownWrap && els.groupTeacherDropdownPanel.parentElement !== els.groupTeaDropdownWrap) {
              els.groupTeaDropdownWrap.appendChild(els.groupTeacherDropdownPanel);
            }
            els.groupTeacherDropdownPanel.classList.remove('mp-portal-panel');
          }
          els.groupTeacherDropdownPanel.style.display = 'block';
          if (els.inpGroupTeacherSearch) {
            setTimeout(() => els.inpGroupTeacherSearch.focus(), 40);
          }
        }
      });
      document.addEventListener('click', (e) => {
        if (
          els.groupTeacherDropdownPanel.style.display !== 'none'
          && (!els.groupTeaDropdownWrap || !els.groupTeaDropdownWrap.contains(e.target))
          && !els.groupTeacherDropdownPanel.contains(e.target)
        ) {
          closeGroupTeaPanel();
        }
      });
    }
    const filterGroupTeaList = () => {
      if (!els.inpGroupTeacherSearch || !els.groupTeachersChips) return;
      const q = els.inpGroupTeacherSearch.value;
      els.groupTeachersChips.querySelectorAll('.group-tea-row').forEach((row) => {
        row.style.display = matchesViSearch(row.dataset.search || '', q) ? 'flex' : 'none';
      });
    };
    if (els.inpGroupTeacherSearch && els.groupTeachersChips) {
      els.inpGroupTeacherSearch.addEventListener('input', filterGroupTeaList);
    }
    if (els.btnGroupTeacherSearchClear && els.inpGroupTeacherSearch) {
      els.btnGroupTeacherSearchClear.addEventListener('click', () => {
        els.inpGroupTeacherSearch.value = '';
        filterGroupTeaList();
        els.inpGroupTeacherSearch.focus();
      });
    }
    if (els.btnGroupSelectVisible && els.groupTeachersChips) {
      els.btnGroupSelectVisible.addEventListener('click', () => {
        els.groupTeachersChips.querySelectorAll('.group-tea-row').forEach((row) => {
          if (row.style.display !== 'none') {
            const cb = row.querySelector('input[type="checkbox"]');
            if (cb) cb.checked = true;
          }
        });
        syncGroupTeacherUI();
        if (els.groupTeacherDropdownPanel) els.groupTeacherDropdownPanel.style.display = 'none';
      });
    }
    if (els.btnGroupClearInList && els.groupTeachersChips) {
      els.btnGroupClearInList.addEventListener('click', () => {
        els.groupTeachersChips.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = false; });
        syncGroupTeacherUI();
        if (els.groupTeacherDropdownPanel) els.groupTeacherDropdownPanel.style.display = 'none';
      });
    }
    if (els.btnGroupSelectBySubj) {
      els.btnGroupSelectBySubj.addEventListener('click', () => {
        if (!els.groupTeachersChips || !els.selGroupSubject) return;
        const val = els.selGroupSubject.value;
        if (!val) {
          els.groupTeachersChips.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = true; });
        } else {
          const grpKey = (val === 'gvcn:hdtnhn' || val.startsWith('dept:') || val.startsWith('subj:') || val.startsWith('custom:')) ? val : ('subj:' + val);
          const membersSet = getGroupMembersSet(grpKey);
          state.teachersList.forEach((t) => {
            const cb = els.groupTeachersChips.querySelector(`input[data-tea="${CSS.escape(t.name)}"]`);
            if (cb) cb.checked = membersSet.has(t.name);
          });
        }
        syncGroupTeacherUI();
        if (els.groupTeacherDropdownPanel) els.groupTeacherDropdownPanel.style.display = 'none';
      });
    }
    const btnEditGvcnEl = document.getElementById('btnEditGvcnGroup');
    if (btnEditGvcnEl) btnEditGvcnEl.addEventListener('click', openEditGvcnGroupModal);
    const btnCreateCustomEl = document.getElementById('btnCreateCustomGroup');
    if (btnCreateCustomEl) btnCreateCustomEl.addEventListener('click', openCreateCustomGroupModal);
    const btnAutoWeeklyEl = document.getElementById('btnAutoWeeklyDuty');
    if (btnAutoWeeklyEl) btnAutoWeeklyEl.addEventListener('click', autoAssignWeeklyDuty);
    const btnExpWeeklyEl = document.getElementById('btnExportWeeklyDutyWord');
    if (btnExpWeeklyEl) btnExpWeeklyEl.addEventListener('click', exportWeeklyDutyWord);
    const btnSendWeeklyEl = document.getElementById('btnSendWeeklyDutyNotify');
    if (btnSendWeeklyEl) btnSendWeeklyEl.addEventListener('click', openWeeklyDutyNotifyModal);
    const btnClearWeeklyEl = document.getElementById('btnClearWeeklyDuty');
    if (btnClearWeeklyEl) {
      btnClearWeeklyEl.addEventListener('click', async () => {
        const cur = loadWeeklyDutyMap();
        const hasAny = Object.values(cur).some((v) => Array.isArray(v) ? v.some(Boolean) : Boolean(v));
        if (!hasAny) {
          showToast('Lịch trực ban tuần hiện đang trống.');
          return;
        }
        const ok = typeof window.showAppConfirm === 'function'
          ? await window.showAppConfirm({
              title: 'Xóa toàn bộ Lịch Trực ban Tuần',
              message: 'Bạn có chắc muốn xóa trắng toàn bộ danh sách giáo viên đã xếp trong Lịch Trực ban Tuần không?',
              okText: '🗑️ Xóa tất cả',
              cancelText: 'Hủy',
              tone: 'danger'
            })
          : true;
        if (!ok) return;
        saveWeeklyDutyMap({});
        renderWeeklyDutyTable();
        showToast('✓ Đã xóa sạch toàn bộ Lịch Trực ban Tuần!');
      });
    }

    // Gắn nút Thu gọn / Mở rộng cho toàn bộ các khung nội dung dài ở Tab 3 & Tab 4
    (function initCollapsibleSectionCards() {
      const COLLAPSE_KEY = 'fet_collapsed_cards_v1';
      let savedMap = {};
      try { savedMap = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '{}') || {}; } catch (_) { savedMap = {}; }
      const saveMap = () => { try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(savedMap)); } catch (_) {} };
      const cards = document.querySelectorAll('#freeTeachersSection .free-card, #auditDutySection .free-card');
      cards.forEach((card, idx) => {
        const titleEl = card.querySelector(':scope > .free-card-title');
        if (!titleEl || titleEl.querySelector('.card-collapse-toggle-btn')) return;
        const cardKey = card.id || `card_${idx}_${(titleEl.textContent || '').trim().slice(0, 24)}`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'card-collapse-toggle-btn';
        const syncBtn = (collapsed) => {
          card.classList.toggle('is-card-collapsed', collapsed);
          btn.textContent = collapsed ? '▸ Mở rộng' : '▾ Thu gọn';
          btn.title = collapsed ? 'Mở rộng nội dung khung này' : 'Thu gọn khung này cho thoáng màn hình';
        };
        syncBtn(Boolean(savedMap[cardKey]));
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const next = !card.classList.contains('is-card-collapsed');
          savedMap[cardKey] = next ? 1 : 0;
          if (!next) delete savedMap[cardKey];
          saveMap();
          syncBtn(next);
        });
        const actionsBox = titleEl.querySelector(':scope > div');
        if (actionsBox) actionsBox.appendChild(btn);
        else titleEl.appendChild(btn);
      });
    })();
    const btnGlobalSearchEl = document.getElementById('btnGlobalQuickSearch');
    if (btnGlobalSearchEl) btnGlobalSearchEl.addEventListener('click', openGlobalQuickSearchModal);
    const btnQuickNotesEl = document.getElementById('btnQuickNotes');
    if (btnQuickNotesEl) btnQuickNotesEl.addEventListener('click', openQuickNotesModal);
    updateQuickNotesBadge();
    document.getElementById('selSwap11Teacher')?.addEventListener('change', populateSwap11Slots);
    document.getElementById('selSwap11Slot')?.addEventListener('change', renderSwap11Options);
    document.getElementById('btnExportDailyDistExcel')?.addEventListener('click', exportDailyLoadDistExcel);
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        openGlobalQuickSearchModal();
      }
    });
    const selWeeklyCntEl = document.getElementById('selWeeklyDutyCount');
    if (selWeeklyCntEl) selWeeklyCntEl.addEventListener('change', renderWeeklyDutyTable);
    window.addEventListener('tkb-dept-updated', () => {
      populateGroupFreeFilters();
      populateDeptExportSelect();
      renderTeachingLoadTable();
    });
    if (els.btnGroupClear) {
      els.btnGroupClear.addEventListener('click', () => {
        if (!els.groupTeachersChips) return;
        els.groupTeachersChips.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = false; });
        syncGroupTeacherUI();
        if (els.groupTeacherDropdownPanel) els.groupTeacherDropdownPanel.style.display = 'none';
      });
    }
    if (els.btnExportGroupFreeExcel) els.btnExportGroupFreeExcel.addEventListener('click', exportGroupFreeExcel);
    const btnGroupWord = document.getElementById('btnExportGroupFreeWord');
    if (btnGroupWord) btnGroupWord.addEventListener('click', exportGroupFreeWord);
    document.getElementById('btnSuggestAllDeptMeetings')?.addEventListener('click', openSuggestAllDeptMeetingsModal);
    document.getElementById('selSubBalanceMonth')?.addEventListener('change', renderSubBalanceTable);
    document.getElementById('btnExportSubBalanceExcel')?.addEventListener('click', exportSubBalanceExcel);
    if (els.btnObsTargetDropdown && els.obsTargetDropdownPanel) {
      const closeObsPanel = () => {
        els.obsTargetDropdownPanel.style.display = 'none';
        els.obsTargetDropdownPanel.classList.remove('mp-portal-panel');
      };
      if (!els.obsTargetDropdownPanel.querySelector('.mp-obs-panel-hdr')) {
        const hdr = document.createElement('div');
        hdr.className = 'mp-obs-panel-hdr';
        hdr.innerHTML = '<span>🎯 Chọn giáo viên dự giờ</span><button type="button" class="mp-obs-panel-close" aria-label="Đóng">✕</button>';
        hdr.querySelector('.mp-obs-panel-close')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          closeObsPanel();
        });
        els.obsTargetDropdownPanel.insertBefore(hdr, els.obsTargetDropdownPanel.firstChild);
      }
      els.btnObsTargetDropdown.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = els.obsTargetDropdownPanel.style.display !== 'none';
        if (isOpen) {
          closeObsPanel();
        } else {
          if (window.innerWidth <= 900) {
            if (els.obsTargetDropdownPanel.parentElement !== document.body) {
              document.body.appendChild(els.obsTargetDropdownPanel);
            }
            els.obsTargetDropdownPanel.classList.add('mp-portal-panel');
          } else {
            if (els.obsTargetDropdownWrap && els.obsTargetDropdownPanel.parentElement !== els.obsTargetDropdownWrap) {
              els.obsTargetDropdownWrap.appendChild(els.obsTargetDropdownPanel);
            }
            els.obsTargetDropdownPanel.classList.remove('mp-portal-panel');
          }
          els.obsTargetDropdownPanel.style.display = 'block';
          if (els.inpObsTargetSearch) {
            setTimeout(() => els.inpObsTargetSearch.focus(), 40);
          }
        }
      });
      document.addEventListener('click', (e) => {
        if (
          els.obsTargetDropdownPanel.style.display !== 'none'
          && (!els.obsTargetDropdownWrap || !els.obsTargetDropdownWrap.contains(e.target))
          && !els.obsTargetDropdownPanel.contains(e.target)
        ) {
          closeObsPanel();
        }
      });
    }
    const filterObsTargetList = () => {
      if (!els.inpObsTargetSearch || !els.obsTargetList) return;
      const q = els.inpObsTargetSearch.value;
      els.obsTargetList.querySelectorAll('button[data-obs-tea]').forEach((row) => {
        row.style.display = matchesViSearch(row.dataset.search || '', q) ? 'flex' : 'none';
      });
      els.obsTargetList.querySelectorAll('.obs-dept-group').forEach((grp) => {
        const anyVis = Array.from(grp.querySelectorAll('button[data-obs-tea]')).some((r) => r.style.display !== 'none');
        grp.style.display = anyVis ? 'block' : 'none';
      });
    };
    if (els.inpObsTargetSearch && els.obsTargetList) {
      els.inpObsTargetSearch.addEventListener('input', filterObsTargetList);
    }
    if (els.btnObsTargetSearchClear && els.inpObsTargetSearch) {
      els.btnObsTargetSearchClear.addEventListener('click', () => {
        els.inpObsTargetSearch.value = '';
        filterObsTargetList();
        els.inpObsTargetSearch.focus();
      });
    }
    if (els.selObsTargetTeacher) els.selObsTargetTeacher.addEventListener('change', renderObsSuggestions);
    if (els.btnObsSuggestRun) els.btnObsSuggestRun.addEventListener('click', renderObsSuggestions);
    const chkObsReqLeader = document.getElementById('chkObsRequireLeader');
    const selObsSessFilter = document.getElementById('selObsSessionFilter');
    if (chkObsReqLeader) {
      chkObsReqLeader.addEventListener('change', () => {
        if (els.selObsTargetTeacher && els.selObsTargetTeacher.value) renderObsSuggestions();
      });
    }
    if (selObsSessFilter) {
      selObsSessFilter.addEventListener('change', () => {
        if (els.selObsTargetTeacher && els.selObsTargetTeacher.value) renderObsSuggestions();
      });
    }

    // Bộ nhớ đệm nhẹ để chuyển tab chính & tab con tức thì (không render lại dữ liệu ẩn / chưa đổi)
    const tabPerf = window.__tkbTabPerf = window.__tkbTabPerf || {
      rev: 1,
      token: 0,
      freeFiltersKey: '',
      freeSubKey: {},
      auditSubKey: {},
      lastExportFet: null,
      lastExportRev: -1,
      lastSubSyncFet: null,
      lastSubSyncRev: -1,
      lastContactsSyncAt: 0,
    };
    const getTabDataKey = () => `${tabPerf.rev}|${state.classesList ? state.classesList.length : 0}|${state.teachersList ? state.teachersList.length : 0}`;
    const isTabDataFresh = (storedKey, fetRef) => Boolean(storedKey && storedKey.key === getTabDataKey() && storedKey.fet === state.fetData && fetRef === state.fetData);
    const scheduleTabWork = (fn) => {
      const myToken = ++tabPerf.token;
      requestAnimationFrame(() => {
        if (tabPerf.token !== myToken) return;
        fn();
      });
    };
    const ensureAuditSubtabRendered = (target, force) => {
      const key = getTabDataKey();
      const panels = target === 'all' ? ['duty', 'audit', 'load', 'balance', 'tools', 'swap'] : [target];
      panels.forEach((p) => {
        const cached = tabPerf.auditSubKey[p];
        const fresh = !force && cached && cached.key === key && cached.fet === state.fetData;
        if (p === 'duty') {
          if (!fresh) {
            populateDutyFilters();
            populateLiveTeachFilters();
            renderWeeklyDutyTable();
          }
          selectLiveTeachByClock(true);
          if (els.chkDutyRealtime && els.chkDutyRealtime.checked) {
            selectDutyByCurrentClock({ silent: true, forceRender: !fresh });
          } else if (!fresh) {
            updateDutyRealtimeBadge();
            renderDutyTable();
          }
        } else if (p === 'audit') {
          if (!fresh) {
            renderAuditReport();
            if (window.CloudSync && typeof window.CloudSync.fetchLeaveEntries === 'function') {
              window.CloudSync.fetchLeaveEntries({ forceRefresh: false, maxAgeMs: 120000, timeoutMs: 6000 }).then((res) => {
                if (res) {
                  webLeaveLastSyncMeta = res;
                  if (res.ok && !res.fromCache) renderAuditReport();
                }
              }).catch(() => {});
            }
          }
        } else if (p === 'load') {
          if (!fresh) {
            renderTeachingLoadTable();
            populateLbgTeacherSelect();
          }
        } else if (p === 'balance') {
          if (!fresh) {
            renderSubBalanceTable();
            renderDailyLoadDistTable();
          }
        } else if (p === 'tools') {
          if (!fresh) {
            populateRoomFilters();
            renderRoomLookup();
          }
        } else if (p === 'swap') {
          if (!fresh) {
            populateSwap11Filters();
          }
        }
        tabPerf.auditSubKey[p] = { key, fet: state.fetData };
      });
    };

    // Sub-tab switcher for Tab 3 (Dự giờ & Trống tiết) — không lưu localStorage, luôn mở từ mục 1
    const freeWrap = document.querySelector('#freeTeachersSection .free-reconfigured-wrap');
    const setFreeSubtab = (subtab, scrollReset) => {
      if (!freeWrap) return;
      const valid = ['obs', 'group', 'free', 'all'];
      const target = valid.includes(subtab) ? subtab : 'obs';
      freeWrap.setAttribute('data-active-subtab', target);
      freeWrap.querySelectorAll('.free-subtab-btn[data-free-subtab]').forEach((b) => {
        const isAct = b.getAttribute('data-free-subtab') === target;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      freeWrap.querySelectorAll('.free-sub-panel[data-free-panel]').forEach((p) => {
        const pKey = p.getAttribute('data-free-panel');
        p.classList.toggle('is-active', target === 'all' || pKey === target);
      });
      const sb = document.getElementById('freeScrollBody');
      if (sb && scrollReset) sb.scrollTop = 0;
      if (els.freeTeachersSection && els.freeTeachersSection.style.display !== 'none') {
        if (target === 'free' || target === 'all') {
          try { renderFreeTeachers(); } catch (_) {}
        } else if (target === 'group') {
          try { renderGroupFreeResult(); } catch (_) {}
        }
      }
      if (typeof syncSubtabStickyHeaderHeights === 'function') requestAnimationFrame(syncSubtabStickyHeaderHeights);
    };
    if (freeWrap) {
      try { localStorage.removeItem('tkb_free_subtab_v1'); } catch (_) {}
      freeWrap.querySelectorAll('.free-subtab-btn[data-free-subtab]').forEach((b) => {
        b.addEventListener('click', () => setFreeSubtab(b.getAttribute('data-free-subtab'), true));
      });
      setFreeSubtab('obs', false);
    }

    // Sub-tab switcher for Tab 4 (Kiểm tra & Trực ban) — không lưu localStorage, luôn mở từ mục 1
    const auditShell = document.querySelector('#auditDutySection .audit-layout-shell');
    const setAuditSubtab = (subtab, scrollReset) => {
      if (!auditShell) return;
      const valid = ['duty', 'audit', 'load', 'balance', 'tools', 'swap', 'all'];
      const target = valid.includes(subtab) ? subtab : 'duty';
      auditShell.setAttribute('data-active-audit-subtab', target);
      auditShell.querySelectorAll('.free-subtab-btn[data-audit-subtab]').forEach((b) => {
        const isAct = b.getAttribute('data-audit-subtab') === target;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      auditShell.querySelectorAll('.audit-sub-panel[data-audit-panel]').forEach((p) => {
        const pKey = p.getAttribute('data-audit-panel');
        p.classList.toggle('is-active', target === 'all' || pKey === target);
      });
      const sb = document.getElementById('auditScrollBody');
      if (sb && scrollReset) sb.scrollTop = 0;
      if (els.auditDutySection && els.auditDutySection.style.display !== 'none') {
        requestAnimationFrame(() => ensureAuditSubtabRendered(target, false));
      }
      if (typeof syncSubtabStickyHeaderHeights === 'function') requestAnimationFrame(syncSubtabStickyHeaderHeights);
    };
    if (auditShell) {
      try { localStorage.removeItem('tkb_audit_subtab_v1'); } catch (_) {}
      auditShell.querySelectorAll('.free-subtab-btn[data-audit-subtab]').forEach((b) => {
        b.addEventListener('click', () => setAuditSubtab(b.getAttribute('data-audit-subtab'), true));
      });
      setAuditSubtab('duty', false);
    }
    function syncSubtabStickyHeaderHeights() {
      const freeSec = document.getElementById('freeTeachersSection');
      if (freeSec && freeSec.offsetParent !== null) {
        const obsHdr = freeSec.querySelector('#obsSuggestCard > .obs-sticky-top') || freeSec.querySelector('#obsSuggestCard > .obs-compact-header');
        const logHdr = freeSec.querySelector('#obsLogDetails > .obs-log-summary-bar');
        const grpHdr = freeSec.querySelector('#groupFreeCard > div:first-child');
        const freeBar = freeSec.querySelector('#freeStickyFilterBar');
        if (obsHdr) freeSec.style.setProperty('--obs-hdr-h', `${Math.floor(obsHdr.getBoundingClientRect().height)}px`);
        if (logHdr) freeSec.style.setProperty('--obs-log-hdr-h', `${Math.floor(logHdr.getBoundingClientRect().height)}px`);
        if (grpHdr) freeSec.style.setProperty('--group-hdr-h', `${Math.floor(grpHdr.getBoundingClientRect().height)}px`);
        if (freeBar) freeSec.style.setProperty('--free-filter-h', `${Math.floor(freeBar.getBoundingClientRect().height)}px`);
      }
      const auditSec = document.getElementById('auditDutySection');
      if (auditSec && auditSec.offsetParent !== null) {
        const c1 = auditSec.querySelector('#auditCard1 > .free-card-title');
        const cLive = auditSec.querySelector('#auditCardLiveTeach > .free-card-title');
        const c2 = auditSec.querySelector('#auditCard2 > .free-card-title');
        const c3 = auditSec.querySelector('#auditCard3 > .free-card-title');
        const cDaily = auditSec.querySelector('#auditCardDailyDist > .free-card-title');
        if (c1) auditSec.style.setProperty('--audit-card1-hdr-h', `${Math.floor(c1.getBoundingClientRect().height)}px`);
        if (cLive) auditSec.style.setProperty('--audit-live-hdr-h', `${Math.floor(cLive.getBoundingClientRect().height)}px`);
        if (c2) auditSec.style.setProperty('--audit-card2-hdr-h', `${Math.floor(c2.getBoundingClientRect().height)}px`);
        if (c3) auditSec.style.setProperty('--audit-card3-hdr-h', `${Math.floor(c3.getBoundingClientRect().height)}px`);
        if (cDaily) auditSec.style.setProperty('--audit-daily-hdr-h', `${Math.floor(cDaily.getBoundingClientRect().height)}px`);
      }
    }
    window.addEventListener('resize', () => requestAnimationFrame(syncSubtabStickyHeaderHeights));
    if (typeof ResizeObserver !== 'undefined') {
      const stickyRo = new ResizeObserver(() => requestAnimationFrame(syncSubtabStickyHeaderHeights));
      [
        '#auditCard1 > .free-card-title',
        '#auditCardLiveTeach > .free-card-title',
        '#auditCard2 > .free-card-title',
        '#auditCard3 > .free-card-title',
        '#auditCardDailyDist > .free-card-title',
        '#freeStickyFilterBar',
        '#obsSuggestCard > .obs-sticky-top',
        '#obsLogDetails > .obs-log-summary-bar',
        '#groupFreeCard > div:first-child'
      ].forEach((sel) => {
        const el = document.querySelector(sel);
        if (el) stickyRo.observe(el);
      });
    }
    ['auditDutySection', 'freeTeachersSection'].forEach((secId) => {
      const secEl = document.getElementById(secId);
      if (secEl) {
        secEl.addEventListener('toggle', () => requestAnimationFrame(syncSubtabStickyHeaderHeights), true);
      }
    });
    const btnCompactForSticky = document.getElementById('btnToggleUiCompact');
    if (btnCompactForSticky) {
      btnCompactForSticky.addEventListener('click', () => requestAnimationFrame(syncSubtabStickyHeaderHeights));
    }
    setTimeout(syncSubtabStickyHeaderHeights, 120);

    document.querySelectorAll('.free-subnav-collapse-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nav = btn.closest('.free-subnav-bar');
        if (!nav) return;
        const collapsed = nav.classList.toggle('is-collapsed');
        btn.textContent = collapsed ? '▶' : '◀';
        if (nav.id === 'procSideNav') {
          setTimeout(() => { try { window.dispatchEvent(new Event('resize')); } catch (_) {} }, 180);
        }
        requestAnimationFrame(syncSubtabStickyHeaderHeights);
      });
    });
    const inpFreeTeaSearch = document.getElementById('inpFreeTeacherSearch');
    const btnFreeTeaClear = document.getElementById('btnFreeTeacherSearchClear');
    const chkFreeLeadOnly = document.getElementById('chkFreeLeadersOnly');
    if (inpFreeTeaSearch) {
      inpFreeTeaSearch.addEventListener('input', () => renderFreeTeachers());
    }
    if (btnFreeTeaClear && inpFreeTeaSearch) {
      btnFreeTeaClear.addEventListener('click', () => {
        inpFreeTeaSearch.value = '';
        renderFreeTeachers();
        inpFreeTeaSearch.focus();
      });
    }
    if (chkFreeLeadOnly) {
      chkFreeLeadOnly.addEventListener('change', () => renderFreeTeachers());
    }
    const btnObsSugClear = document.getElementById('btnObsSuggestClear');
    if (btnObsSugClear) {
      btnObsSugClear.addEventListener('click', () => {
        if (els.selObsTargetTeacher) els.selObsTargetTeacher.value = '';
        if (els.obsTargetDropdownLabel) els.obsTargetDropdownLabel.textContent = '-- Chọn giáo viên được dự giờ --';
        if (els.obsTargetList) {
          els.obsTargetList.querySelectorAll('button[data-obs-tea]').forEach((b) => {
            b.classList.remove('is-checked');
            b.style.background = 'transparent';
          });
        }
        renderObsSuggestions();
      });
    }

    document.querySelectorAll('.main-nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.mainTab;
        if (tab !== 'data' && tab !== 'today' && tab !== 'proctoring' && tab !== 'reports' && !state.fetData) {
          openQuickLoadTkbModal(() => {
            if (state.fetData) {
              btn.click();
            }
          });
          return;
        }
        if (window.SubLogPortal && typeof window.SubLogPortal.closeIfInline === 'function') {
          window.SubLogPortal.closeIfInline();
        }
        if (els.freeTeachersSection) els.freeTeachersSection.style.display = 'none';
        if (els.auditDutySection) els.auditDutySection.style.display = 'none';
        if (els.substituteSection) els.substituteSection.style.display = 'none';
        if (els.proctoringSection) els.proctoringSection.style.display = 'none';
        const repSec = document.getElementById('reportsUtilitiesSection');
        if (repSec) repSec.style.display = 'none';
        const pcTodaySec = document.getElementById('pcTodaySection');
        if (pcTodaySec) pcTodaySec.style.display = 'none';
        if (tab === 'reports') {
          closeInlineSendCenterIfOpen();
          els.heroLanding.style.display = 'none';
          els.workspace.classList.remove('active');
          if (repSec) repSec.style.display = 'block';
          setActiveMainNavTab('reports');
        } else if (tab === 'today') {
          closeInlineSendCenterIfOpen();
          els.heroLanding.style.display = 'none';
          els.workspace.classList.remove('active');
          if (pcTodaySec) pcTodaySec.style.display = 'block';
          setActiveMainNavTab('today');
          if (window.TodaySummary && typeof window.TodaySummary.refreshHomeCard === 'function') {
            requestAnimationFrame(() => window.TodaySummary.refreshHomeCard());
          }
        } else if (tab === 'data') {
          closeInlineSendCenterIfOpen();
          els.heroLanding.style.display = 'flex';
          els.workspace.classList.remove('active');
          setActiveMainNavTab('data');
          if (window.TodaySummary && typeof window.TodaySummary.refreshHomeCard === 'function') {
            requestAnimationFrame(() => window.TodaySummary.refreshHomeCard());
          }
        } else if (tab === 'substitute') {
          closeInlineSendCenterIfOpen();
          els.heroLanding.style.display = 'none';
          els.workspace.classList.remove('active');
          const sf = document.getElementById('substituteFrame');
          if (sf && !sf.getAttribute('src') && sf.dataset && sf.dataset.src) {
            sf.setAttribute('src', sf.dataset.src);
          }
          if (els.substituteSection) els.substituteSection.style.display = 'flex';
          setActiveMainNavTab('substitute');
          if (window.innerWidth <= 900) {
            const _resetSubScroll = () => {
              window.scrollTo(0, 0);
              try {
                if (sf && sf.contentWindow) sf.contentWindow.scrollTo(0, 0);
              } catch (_) {}
            };
            _resetSubScroll();
            requestAnimationFrame(_resetSubScroll);
            setTimeout(_resetSubScroll, 140);
          }
          scheduleTabWork(() => {
            try {
              const slBtnInFrame = sf && sf.contentDocument && sf.contentDocument.getElementById('btnNavSubLogPortal');
              if (slBtnInFrame && slBtnInFrame.classList.contains('active') && window.SubLogPortal && typeof window.SubLogPortal.openInline === 'function') {
                window.SubLogPortal.openInline('list');
              }
            } catch (_) {}
            if (window.TKBBridge) {
              const goToBoard = !window.__SKIP_SUB_GO_TO_BOARD_ONCE;
              window.__SKIP_SUB_GO_TO_BOARD_ONCE = false;
              const alreadySynced = state.fetData
                && tabPerf.lastSubSyncFet === state.fetData
                && tabPerf.lastSubSyncRev === tabPerf.rev
                && !goToBoard;
              if (state.fetData && !alreadySynced) {
                window.TKBBridge.syncFetToSubstitute({ silent: true, activate: true, goToBoard });
                tabPerf.lastSubSyncFet = state.fetData;
                tabPerf.lastSubSyncRev = tabPerf.rev;
              } else if (!state.fetData && (Date.now() - tabPerf.lastContactsSyncAt > 30000)) {
                tabPerf.lastContactsSyncAt = Date.now();
                window.TKBBridge.syncContactsTwoWay({ silent: true });
              }
            }
          });
        } else if (tab === 'proctoring') {
          closeInlineSendCenterIfOpen();
          els.heroLanding.style.display = 'none';
          els.workspace.classList.remove('active');
          if (els.proctoringSection) els.proctoringSection.style.display = 'flex';
          setActiveMainNavTab('proctoring');
          scheduleTabWork(() => {
            if (window.ProctoringManager) {
              window.ProctoringManager.refresh();
            } else if (typeof window.ensureProctoringLoaded === 'function') {
              window.ensureProctoringLoaded(() => {
                if (window.ProctoringManager) window.ProctoringManager.refresh();
              });
            }
          });
        } else if (tab === 'export') {
          closeInlineSendCenterIfOpen();
          els.heroLanding.style.display = 'none';
          els.workspace.classList.add('active');
          setActiveMainNavTab('export');
          syncQuickApplySubToggleUI();
          scheduleTabWork(() => {
            const needExportRender = state.previewNeedsRender
              || tabPerf.lastExportFet !== state.fetData
              || tabPerf.lastExportRev !== tabPerf.rev;
            if (needExportRender) {
              renderEntitySidebar();
              state.previewNeedsRender = false;
              renderCurrentPreview();
              tabPerf.lastExportFet = state.fetData;
              tabPerf.lastExportRev = tabPerf.rev;
            }
          });
        } else if (tab === 'free') {
          if (window.innerWidth > 900 && !forceExplicitObsAuditSwitch && lastObsAuditTab === 'audit') {
            const auditBtn = document.querySelector('.main-nav-tab[data-main-tab="audit"]');
            if (auditBtn) {
              forceExplicitObsAuditSwitch = true;
              auditBtn.click();
              forceExplicitObsAuditSwitch = false;
              return;
            }
          }
          lastObsAuditTab = 'free';
          closeInlineSendCenterIfOpen();
          els.heroLanding.style.display = 'none';
          els.workspace.classList.remove('active');
          if (els.freeTeachersSection) els.freeTeachersSection.style.display = 'flex';
          setActiveMainNavTab('free');
          scheduleTabWork(() => {
            const key = getTabDataKey();
            const needFreeFilters = tabPerf.freeFiltersKey !== key || tabPerf.freeFiltersFet !== state.fetData;
            if (needFreeFilters) {
              populateFreeTeacherFilters();
              populateGroupFreeFilters();
              tabPerf.freeFiltersKey = key;
              tabPerf.freeFiltersFet = state.fetData;
            }
            const activeFreeSub = freeWrap ? (freeWrap.getAttribute('data-active-subtab') || 'obs') : 'all';
            if (activeFreeSub === 'group' || activeFreeSub === 'all') {
              if (needFreeFilters || !isTabDataFresh(tabPerf.freeSubKey.group, state.fetData)) {
                renderGroupFreeResult();
                tabPerf.freeSubKey.group = { key, fet: state.fetData };
              }
            }
            if (els.chkFreeRealtime && els.chkFreeRealtime.checked) {
              selectFreeByCurrentClock({ silent: true, forceRender: needFreeFilters });
            } else if (needFreeFilters || activeFreeSub === 'free' || activeFreeSub === 'all') {
              updateFreeRealtimeBadge();
              renderFreeTeachers();
            }
            tabPerf.freeSubKey[activeFreeSub] = { key, fet: state.fetData };
            syncSubtabStickyHeaderHeights();
          });
        } else if (tab === 'audit') {
          lastObsAuditTab = 'audit';
          closeInlineSendCenterIfOpen();
          els.heroLanding.style.display = 'none';
          els.workspace.classList.remove('active');
          if (els.auditDutySection) els.auditDutySection.style.display = 'flex';
          setActiveMainNavTab('audit');
          scheduleTabWork(() => {
            const activeAuditSub = auditShell ? (auditShell.getAttribute('data-active-audit-subtab') || 'duty') : 'duty';
            ensureAuditSubtabRendered(activeAuditSub, false);
            syncSubtabStickyHeaderHeights();
          });
        } else if (tab === 'zalo' || tab === 'email' || tab === 'directory') {
          els.heroLanding.style.display = 'none';
          els.workspace.classList.remove('active');
          setActiveMainNavTab(tab);
          if (window.SenderAssistant) {
            const targetScTab = tab === 'zalo' ? 'send' : tab;
            window.SenderAssistant.openModal(targetScTab, false, true);
          }
          if (window.TKBBridge && (Date.now() - tabPerf.lastContactsSyncAt > 30000)) {
            tabPerf.lastContactsSyncAt = Date.now();
            setTimeout(() => {
              try { window.TKBBridge.syncContactsTwoWay({ silent: true }); } catch (_) {}
            }, 0);
          }
        }
      });
    });

    const btnTopbarSettings = document.getElementById('btnTopbarSettings');
    if (btnTopbarSettings) {
      btnTopbarSettings.addEventListener('click', () => {
        const dirBtn = document.querySelector('.main-nav-tab[data-main-tab="directory"]');
        if (dirBtn) dirBtn.click();
      });
    }

    document.querySelectorAll('.obs-audit-switch-btn[data-switch-main]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.switchMain === 'audit' ? 'audit' : 'free';
        lastObsAuditTab = target;
        const navBtn = document.querySelector(`.main-nav-tab[data-main-tab="${target}"]`);
        if (navBtn) {
          forceExplicitObsAuditSwitch = true;
          navBtn.click();
          forceExplicitObsAuditSwitch = false;
        }
      });
    });

    if (els.selActiveSession) {
      els.selActiveSession.addEventListener('change', () => {
        if (els.selActiveSession.value) {
          activateSavedSession(els.selActiveSession.value, false, { preserveMainTab: true });
        }
      });
    }

    if (els.btnOpenSessionsModal) {
      els.btnOpenSessionsModal.addEventListener('click', openSessionsModal);
    }
    if (els.btnCloseSessionsX) els.btnCloseSessionsX.addEventListener('click', closeSessionsModal);
    if (els.btnCloseSessions) els.btnCloseSessions.addEventListener('click', closeSessionsModal);
    // Không tự đóng popup khi click vào vùng tối nền

    if (els.btnBackupSessions) els.btnBackupSessions.addEventListener('click', backupAllSessionsJson);
    const restoreSessionsFromParsed = async (parsed) => {
      const isAllInOne = parsed && !Array.isArray(parsed) && parsed.__allInOneBackup;
      const arr = isAllInOne ? parsed.sessions : parsed;
      if (!Array.isArray(arr)) throw new Error('File JSON không đúng định dạng sao lưu.');
      const okRestore = await window.showAppConfirm({
        title: 'Xác nhận khôi phục dữ liệu sao lưu',
        message: isAllInOne
          ? `File sao lưu trọn bộ chứa ${arr.length} phiên TKB cùng Danh bạ SĐT/Email, Tổ CM và Cài đặt.\nKhôi phục sẽ ghi đè dữ liệu hiện tại trên máy. Bạn có chắc muốn tiếp tục?`
          : `File sao lưu chứa ${arr.length} phiên TKB.\nBạn có muốn nhập và ghi đè các phiên trùng mã vào máy không?`,
        okText: '📥 Khôi phục ngay',
        cancelText: 'Hủy',
        tone: 'warn'
      });
      if (!okRestore) return;
      for (const it of arr) {
        if (it && it.id && it.payload) {
          await window.SessionStore.saveSession(it);
        }
      }
      let restoredKeys = 0;
      if (isAllInOne && parsed.localStorage && window.TKBBridge && typeof window.TKBBridge.restoreAllStorageSnapshot === 'function') {
        restoredKeys = window.TKBBridge.restoreAllStorageSnapshot(parsed.localStorage);
        state.settings = loadSavedSettings();
        state.nameMaps = loadSavedNameMaps();
        syncSettingsToInputs();
      }
      await refreshSessionsUI();
      if (window.ProctoringManager && typeof window.ProctoringManager.invalidateSessionCache === 'function') {
        window.ProctoringManager.invalidateSessionCache('');
      }
      showToast(isAllInOne
        ? `✓ Đã khôi phục ${arr.length} phiên TKB & ${restoredKeys} mục cài đặt/danh bạ/lịch sử!`
        : `✓ Đã khôi phục ${arr.length} phiên TKB!`);
    };

    if (els.btnRestoreSessions) {
      els.btnRestoreSessions.addEventListener('click', () => {
        if (typeof window.openLocalJsonQuickRestoreModal === 'function') {
          window.openLocalJsonQuickRestoreModal({
            kind: 'allinone',
            title: 'Khôi phục bản sao lưu AllInOne (.json)',
            onLoaded: async (parsed) => {
              try { await restoreSessionsFromParsed(parsed); }
              catch (err) { showAppAlertModal('Lỗi nhập JSON phiên TKB:\n' + (err.message || err)); }
            },
            onPickOther: () => els.sessionsJsonInput && els.sessionsJsonInput.click()
          });
        } else if (els.sessionsJsonInput) {
          els.sessionsJsonInput.click();
        }
      });
    }
    if (els.sessionsJsonInput) {
      els.sessionsJsonInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!f) return;
        try {
          const parsed = JSON.parse(await f.text());
          await restoreSessionsFromParsed(parsed);
        } catch (err) {
          showAppAlertModal('Lỗi nhập JSON phiên TKB:\n' + (err.message || err));
        }
      });
    }

    if (els.btnClearAllSessions) {
      els.btnClearAllSessions.addEventListener('click', async () => {
        const ok = await window.showAppConfirm({
          title: 'Xác nhận xóa phiên làm việc',
          message: 'Bạn có chắc muốn xóa toàn bộ các phiên TKB đã lưu trên máy?',
          okText: '🗑️ Xóa toàn bộ',
          cancelText: 'Hủy',
          tone: 'danger'
        });
        if (!ok) return;
        await window.SessionStore.clearAllSessions();
        window.SessionStore.setActiveSessionId('');
        state.activeSessionId = '';
        await refreshSessionsUI();
        if (window.ProctoringManager && typeof window.ProctoringManager.invalidateSessionCache === 'function') {
          window.ProctoringManager.invalidateSessionCache('');
        }
        showToast('Đã xóa sạch các phiên TKB đã lưu.');
      });
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (state.fetData) renderCurrentPreview();
      });
    }
  }

  async function saveNewSessionRecord(sourceKind, fileName, payload) {
    if (!window.SessionStore) return;
    try {
      const base = (fileName || 'TKB')
        .replace(/\.(fet|xlsx|csv|tsv|txt)$/i, '')
        .replace(/_data_and_timetable$/i, '');
      const eff = (state.settings.effectiveDate || '').trim();
      const hasDateTag = /\(\s*(?:Từ|Áp dụng(?:\s*từ)?)\s+\d{1,2}\/\d{1,2}\/\d{4}\s*\)/i.test(base);
      const label = eff
        ? (hasDateTag ? syncSessionNameWithDate(base, '', eff) : `${base} (Từ ${eff})`)
        : base;
      const now = Date.now();
      const id = 'tkb_' + now;
      const sessionObj = {
        id,
        name: label,
        sourceKind,
        sourceFileName: fileName || '',
        effectiveDate: eff,
        classCount: state.classesList.length,
        teacherCount: state.teachersList.length,
        createdAt: new Date(now).toLocaleDateString('vi-VN'),
        updatedAt: now,
        payload
      };
      await window.SessionStore.saveSession(sessionObj);
      window.SessionStore.setActiveSessionId(id);
      state.activeSessionId = id;
      if (window.SenderAssistant && window.SenderAssistant.setSessionId) {
        window.SenderAssistant.setSessionId(id);
      }
      await refreshSessionsUI();
      if (window.ProctoringManager && typeof window.ProctoringManager.invalidateSessionCache === 'function') {
        window.ProctoringManager.invalidateSessionCache(id);
      }
    } catch (_) {}
  }

  async function activateSavedSession(id, closeAfter, opts) {
    if (!window.SessionStore || !id) return;
    const preserveMainTab = Boolean(opts && opts.preserveMainTab);
    const silent = Boolean(opts && opts.silent);
    try {
      const sess = await window.SessionStore.getSession(id);
      if (!sess || !sess.payload) {
        if (!silent) showToast('Không tìm thấy dữ liệu phiên TKB này.');
        return;
      }

      if (sess.effectiveDate !== undefined) {
        state.settings.effectiveDate = String(sess.effectiveDate || '').trim();
        state.settings.effectiveDateCustom = true;
        els.inpEffectiveDate.value = state.settings.effectiveDate;
        updateSettingsEffectiveDateWeekdayHint();
        persistSettings();
      } else {
        state.settings.effectiveDateCustom = false;
        state.settings.effectiveDate = getNextMondayDateStr();
        els.inpEffectiveDate.value = state.settings.effectiveDate;
        updateSettingsEffectiveDateWeekdayHint();
        persistSettings();
      }

      if (sess.sourceKind === 'fet' && sess.payload.xmlString) {
        loadFetXmlString(sess.payload.xmlString, sess.sourceFileName || sess.name + '.fet', { preserveMainTab, silent });
        if (sess.payload.auxXmlString && state.fetData) {
          window.FETParser.mergeActivitiesXml(state.fetData, sess.payload.auxXmlString);
          rebuildAllSchedules(true, preserveMainTab ? { preserveMainTab: true } : undefined);
        }
      } else if (sess.payload.serializedFetData) {
        state.fetData = window.SessionStore.deserializeFetData(sess.payload.serializedFetData);
        state.rawFetXml = '';
        state.loadedFileName = sess.sourceFileName || sess.name + '.xlsx';
        if (window.TkbDirectEditor && typeof window.TkbDirectEditor.resetSessionState === 'function') {
          window.TkbDirectEditor.resetSessionState();
        }
        state.selectedName = '';
        rebuildAllSchedules(false, preserveMainTab ? { preserveMainTab: true } : undefined);
        if (!silent) showToast(`Đã mở phiên: ${sess.name}`);
      }

      window.SessionStore.setActiveSessionId(sess.id);
      state.activeSessionId = sess.id;
      if (window.SenderAssistant && window.SenderAssistant.setSessionId) {
        window.SenderAssistant.setSessionId(sess.id);
      }
      await refreshSessionsUI();
      if (closeAfter) closeSessionsModal();
    } catch (err) {
      showAppAlertModal('Không thể mở phiên TKB:\n' + (err.message || err));
    }
  }

  async function restoreSessionPrevSnapshot(sessionId) {
    if (!window.SessionStore || !sessionId) return;
    try {
      const cur = await window.SessionStore.getSession(sessionId);
      if (!cur || !cur.prevSnapshot || !cur.prevSnapshot.payload) {
        showToast('Phiên này không có bản dự phòng trước khi ghi đè.');
        return;
      }
      const snap = cur.prevSnapshot;
      const bTime = snap.backedUpAt
        ? new Date(snap.backedUpAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })
        : '—';
      const ok = await window.showAppConfirm({
        title: 'Khôi phục bản trước khi lưu đè',
        message: `Khôi phục phiên "${cur.name}" về bản trước khi lưu đè?\n\n• Bản khôi phục: ${snap.name || snap.sourceFileName}\n• Ngày áp dụng: ${snap.effectiveDate || '(Trống)'} • ${snap.classCount || 0} lớp • ${snap.teacherCount || 0} GV\n• Sao lưu lúc: ${bTime}\n\n(Bản hiện tại sẽ được hoán đổi thành bản dự phòng nên bạn vẫn có thể quay lại bất cứ lúc nào.)`,
        okText: '↩️ Khôi phục ngay',
        cancelText: 'Hủy',
        tone: 'warn'
      });
      if (!ok) return;

      const swapBack = window.SessionStore.createPrevSnapshot ? window.SessionStore.createPrevSnapshot(cur) : null;
      const restored = Object.assign({}, cur, {
        name: snap.name || cur.name,
        sourceKind: snap.sourceKind || cur.sourceKind,
        sourceFileName: snap.sourceFileName || cur.sourceFileName,
        effectiveDate: snap.effectiveDate !== undefined ? snap.effectiveDate : '',
        classCount: snap.classCount || 0,
        teacherCount: snap.teacherCount || 0,
        updatedAt: Date.now(),
        payload: snap.payload,
        prevSnapshot: swapBack
      });
      await window.SessionStore.saveSession(restored);
      if (state.activeSessionId === restored.id) {
        await activateSavedSession(restored.id, false, { preserveMainTab: true, silent: true });
      }
      await refreshSessionsUI();
      const pRes = await runPostOverwriteSyncAndWarnings(restored.id, {
        resetZaloSent: false,
        actionLabel: 'khôi phục bản trước khi ghi đè'
      });
      const pNote = (pRes && pRes.checkedSlots > 0)
        ? (pRes.conflicts.length > 0 ? ` • ⚠️ Tab 6 có ${pRes.conflicts.length} trùng lịch` : ' • Tab 6: 0 trùng lịch')
        : '';
      showToast(`✓ Đã khôi phục "${restored.name}" về bản trước khi ghi đè${pNote}!`);
    } catch (err) {
      showAppAlertModal('Không thể khôi phục bản cũ:\n' + (err.message || err));
    }
  }

  let directReplaceFileInputEl = null;
  function triggerDirectReplaceSessionFile(sessionId) {
    if (!sessionId) return;
    if (!directReplaceFileInputEl) {
      directReplaceFileInputEl = document.createElement('input');
      directReplaceFileInputEl.type = 'file';
      directReplaceFileInputEl.id = 'inpDirectReplaceSessionFile';
      directReplaceFileInputEl.accept = '.fet,.xlsx,.csv,.tsv,.txt';
      directReplaceFileInputEl.style.display = 'none';
      document.body.appendChild(directReplaceFileInputEl);
      directReplaceFileInputEl.addEventListener('change', async (ev) => {
        const file = ev.target.files && ev.target.files[0];
        const targetId = directReplaceFileInputEl.dataset.targetSessionId || '';
        directReplaceFileInputEl.value = '';
        if (file && targetId) {
          await directReplaceSessionFromFile(targetId, file);
        }
      });
    }
    directReplaceFileInputEl.dataset.targetSessionId = sessionId;
    directReplaceFileInputEl.value = '';
    directReplaceFileInputEl.click();
  }

  async function directReplaceSessionFromFile(sessionId, file) {
    if (!window.SessionStore || !sessionId || !file) return;
    try {
      const targetSess = await window.SessionStore.getSession(sessionId);
      if (!targetSess) {
        showToast('Không tìm thấy phiên TKB cần thay file.');
        return;
      }
      const isExcel = /\.(xlsx|csv|tsv|txt)$/i.test(file.name);
      const isFet = /\.fet$/i.test(file.name);
      if (!isExcel && !isFet) {
        showToast('Vui lòng chọn file .fet hoặc Excel/CSV (.xlsx, .csv, .tsv, .txt)!');
        return;
      }

      let parsed = null;
      let xmlText = '';
      if (isExcel) {
        parsed = await window.ExcelTkbImporter.parseExcelOrCsvFile(file);
      } else {
        xmlText = await file.text();
        parsed = window.FETParser.parseFetXml(xmlText);
        const placedCount = parsed.placements && typeof parsed.placements.size === 'number'
          ? parsed.placements.size
          : (Array.isArray(parsed.activities) ? parsed.activities.length : 0);
        if (placedCount === 0) {
          showAppAlertModal('File .fet này chưa có dữ liệu kết quả xếp lịch (<Activities_Timetable>).\nVui lòng chọn file *_data_and_timetable.fet!');
          return;
        }
      }

      const detectedEff = extractEffectiveDateFromFileName(file.name);
      const nextEffDate = String(detectedEff || targetSess.effectiveDate || state.settings.effectiveDate || '').trim();
      const estCls = parsed.studentSets && parsed.studentSets.auto ? parsed.studentSets.auto.length : 0;
      const estTea = Array.isArray(parsed.teachers) ? parsed.teachers.length : 0;
      const confirmRes = await confirmSessionOverwrite(targetSess, {
        fileName: file.name,
        effectiveDate: nextEffDate,
        classCount: estCls,
        teacherCount: estTea,
        isMergeUpdate: false,
        allowEditEffectiveDate: true
      });
      if (!confirmRes || !confirmRes.confirmed) return;

      const finalEffDate = confirmRes.effectiveDate !== undefined ? String(confirmRes.effectiveDate || '').trim() : nextEffDate;
      state.settings.effectiveDate = finalEffDate;
      state.settings.effectiveDateCustom = true;
      if (els.inpEffectiveDate) els.inpEffectiveDate.value = finalEffDate;
      updateSettingsEffectiveDateWeekdayHint();
      persistSettings();

      // Cập nhật activeSessionId trước khi dựng lại lưới để banner & Tab 5 đồng bộ đúng phiên ngay lần đầu
      state.activeSessionId = targetSess.id;
      window.SessionStore.setActiveSessionId(targetSess.id);

      let payload = null;
      let sourceKind = isExcel ? 'excel' : 'fet';
      if (isFet) {
        loadFetXmlString(xmlText, file.name, { preserveMainTab: true, silent: true });
        payload = { xmlString: xmlText };
      } else {
        state.fetData = parsed;
        state.rawFetXml = '';
        state.loadedFileName = file.name;
        if (window.TkbDirectEditor && typeof window.TkbDirectEditor.resetSessionState === 'function') {
          window.TkbDirectEditor.resetSessionState();
        }
        state.selectedName = '';
        rebuildAllSchedules(false, { preserveMainTab: true });
        payload = { serializedFetData: window.SessionStore.serializeFetData(parsed) };
      }

      const resOw = await overwriteExistingSessionRecord(
        targetSess,
        sourceKind,
        file.name,
        payload,
        finalEffDate,
        confirmRes
      );
      const pNote = (resOw && resOw.pRes && resOw.pRes.checkedSlots > 0)
        ? (resOw.pRes.conflicts.length > 0 ? ` • ⚠️ Tab 6 có ${resOw.pRes.conflicts.length} trùng lịch` : ' • Tab 6: 0 trùng lịch')
        : '';
      const finalLabel = resOw && resOw.updatedObj ? resOw.updatedObj.name : targetSess.name;
      showToast(`✓ Đã thay file & lưu đè phiên "${finalLabel}" (${state.classesList.length} lớp, ${state.teachersList.length} GV)${pNote}!`);
      runWebLeaveCheckOnUpload(file.name);
    } catch (err) {
      showAppAlertModal('Không thể thay file cho phiên TKB:\n' + (err.message || err));
    }
  }

  function getFilteredHeroSessions(sessions) {
    const qEl = document.getElementById('inpHeroSessionSearch');
    let rawVal = qEl ? String(qEl.value || '').trim() : '';
    if (qEl && rawVal && qEl.dataset.userTyped !== '1' && /^https?:\/\//i.test(rawVal)) {
      qEl.value = '';
      rawVal = '';
    }
    const q = rawVal.toLowerCase();
    if (!q) return sessions;
    return sessions.filter((it) => {
      const hay = `${it.name || ''} ${it.effectiveDate || ''} ${it.sourceKind || ''} ${it.sourceFileName || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function renderSessionRowsInto(container, sessions) {
    if (!container) return;
    container.innerHTML = '';
    if (!sessions.length) {
      const qEl = document.getElementById('inpHeroSessionSearch');
      const hasSearch = container === els.heroSessionsList && qEl && String(qEl.value || '').trim() !== '';
      container.innerHTML =
        `<div style="grid-column:1/-1; font-size:13px; color:#64748b; padding:14px; border:1px dashed #cbd5e1; border-radius:10px; text-align:center;">${hasSearch ? 'Không tìm thấy phiên TKB phù hợp với từ khóa.' : 'Chưa có phiên TKB nào được lưu trên máy. Hãy mở file .fet hoặc Excel TKB để tự động lưu.'}</div>`;
      return;
    }

    sessions.forEach((it) => {
      const isAct = it.id === state.activeSessionId && Boolean(state.fetData);
      const row = document.createElement('div');
      row.className = 'sess-row' + (isAct ? ' active' : '');

      const info = document.createElement('div');
      info.className = 'sess-row-info';

      const title = document.createElement('div');
      title.className = 'sess-row-title';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = it.name;
      title.appendChild(nameSpan);

      const meta = document.createElement('div');
      meta.className = 'sess-row-meta';
      const parts = [
        `${it.classCount || 0} lớp`,
        `${it.teacherCount || 0} GV`,
        it.sourceKind === 'excel' ? 'Excel/CSV' : (it.sourceKind === 'merged' ? 'Gộp TKB' : 'FET')
      ];
      if (it.effectiveDate) parts.push(`Áp dụng: ${it.effectiveDate}`);
      if (it.createdAt) parts.push(`Lưu: ${it.createdAt}`);
      meta.textContent = parts.join(' • ');

      info.appendChild(title);

      const actions = document.createElement('div');
      actions.className = 'sess-row-actions';

      if (isAct) {
        const badge = document.createElement('span');
        badge.className = 'btn btn-sm sess-badge-active';
        badge.textContent = '✓ Đang dùng';
        actions.appendChild(badge);
      } else {
        const btnOpen = document.createElement('button');
        btnOpen.type = 'button';
        btnOpen.className = 'btn btn-sm btn-open-session';
        btnOpen.textContent = '▶ Mở làm việc';
        btnOpen.addEventListener('click', () => activateSavedSession(it.id, true));
        actions.appendChild(btnOpen);
      }

      const btnRename = document.createElement('button');
      btnRename.type = 'button';
      btnRename.className = 'btn btn-sm btn-soft';
      btnRename.textContent = '✏️ Sửa tên / Ngày';
      btnRename.title = 'Sửa tên phiên & Ngày bắt đầu áp dụng TKB';
      btnRename.addEventListener('click', () => {
        info.innerHTML = '';
        const editWrap = document.createElement('div');
        editWrap.style.cssText = 'display:flex; flex-direction:column; gap:6px; width:100%;';

        const inp = document.createElement('input');
        inp.type = 'text';
        inp.value = it.name;
        inp.placeholder = 'Tên phiên TKB...';
        inp.style.cssText = 'width:100%; box-sizing:border-box; padding:5px 8px; border:1.5px solid #2563eb; border-radius:6px; font-size:13px; font-weight:700; background:#ffffff; color:#0f172a;';

        const dateRow = document.createElement('div');
        dateRow.style.cssText = 'display:flex; align-items:center; gap:6px; flex-wrap:wrap;';

        const dateLbl = document.createElement('span');
        dateLbl.textContent = '📅 Ngày áp dụng:';
        dateLbl.style.cssText = 'font-size:12px; font-weight:700; color:#334155; white-space:nowrap;';

        const inpDate = document.createElement('input');
        inpDate.type = 'text';
        inpDate.value = it.effectiveDate || '';
        inpDate.placeholder = 'dd/mm/yyyy (VD: 21/12/2026)';
        inpDate.style.cssText = 'width:168px; padding:4px 8px; border:1.5px solid #2563eb; border-radius:6px; font-size:12.5px; font-weight:700; background:#ffffff; color:#0f172a;';

        const nativeDate = document.createElement('input');
        nativeDate.type = 'date';
        nativeDate.value = ddmmyyyyToIsoDate(it.effectiveDate || '');
        nativeDate.style.cssText = 'position:absolute; opacity:0; width:1px; height:1px; pointer-events:none;';

        const btnPickCal = document.createElement('button');
        btnPickCal.type = 'button';
        btnPickCal.className = 'btn btn-sm btn-soft';
        btnPickCal.textContent = '📆 Chọn lịch';
        btnPickCal.style.cssText = 'padding:3px 8px; font-size:11.5px; font-weight:700; background:#ffffff; color:#1d4ed8; border-color:#93c5fd;';
        btnPickCal.addEventListener('click', () => {
          const iso = ddmmyyyyToIsoDate(inpDate.value);
          if (iso) nativeDate.value = iso;
          if (typeof nativeDate.showPicker === 'function') {
            try { nativeDate.showPicker(); return; } catch (_) {}
          }
          nativeDate.click();
        });
        nativeDate.addEventListener('change', () => {
          const vi = isoDateToDdmmyyyy(nativeDate.value);
          if (!vi) return;
          const prevVal = inpDate.value;
          inpDate.value = vi;
          inp.value = syncSessionNameWithDate(inp.value, prevVal, vi);
        });
        inpDate.addEventListener('change', () => {
          const v = inpDate.value.trim();
          if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(v)) {
            inp.value = syncSessionNameWithDate(inp.value, it.effectiveDate || '', v);
          }
        });

        dateRow.appendChild(dateLbl);
        dateRow.appendChild(inpDate);
        dateRow.appendChild(nativeDate);
        dateRow.appendChild(btnPickCal);

        const inlineMonWarn = document.createElement('div');
        inlineMonWarn.style.cssText = 'display:none;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding:4px 8px;border-radius:6px;' +
          (isAct ? 'background:rgba(15,23,42,0.28);border:1px solid rgba(254,240,138,0.55);' : 'background:#fffbeb;border:1px solid #fcd34d;');
        const refreshInlineMonWarn = () => {
          renderWeekdayHintInto(inlineMonWarn, inpDate.value, (monStr) => {
            const prevVal = inpDate.value;
            inpDate.value = monStr;
            inp.value = syncSessionNameWithDate(inp.value, prevVal, monStr);
            refreshInlineMonWarn();
          }, isAct);
        };
        nativeDate.addEventListener('change', refreshInlineMonWarn);
        inpDate.addEventListener('input', refreshInlineMonWarn);
        refreshInlineMonWarn();

        editWrap.appendChild(inp);
        editWrap.appendChild(dateRow);
        editWrap.appendChild(inlineMonWarn);
        info.appendChild(editWrap);

        actions.innerHTML = '';
        const btnSave = document.createElement('button');
        btnSave.type = 'button';
        btnSave.className = 'btn btn-sm btn-primary';
        btnSave.textContent = '✓ Lưu';
        const btnCancel = document.createElement('button');
        btnCancel.type = 'button';
        btnCancel.className = 'btn btn-sm btn-soft';
        btnCancel.textContent = 'Hủy';
        actions.appendChild(btnSave);
        actions.appendChild(btnCancel);

        inpDate.focus();
        inpDate.select();
        const doSave = async () => {
          let newName = (inp.value || '').trim();
          const newDate = (inpDate.value || '').trim();
          if (!newName) {
            showToast('Tên phiên không được để trống!');
            inp.focus();
            return;
          }
          if (newDate && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(newDate)) {
            showToast('Ngày áp dụng cần theo định dạng dd/mm/yyyy (VD: 21/12/2026) hoặc để trống!');
            inpDate.focus();
            return;
          }
          newName = syncSessionNameWithDate(newName, it.effectiveDate || '', newDate);
          it.name = newName;
          it.effectiveDate = newDate;
          it.updatedAt = Date.now();
          await window.SessionStore.saveSession(it);
          await refreshSessionsUI();
          if (it.id === state.activeSessionId) {
            applyEffectiveDateToActiveWorkspace(newDate);
          }
          if (window.ProctoringManager && typeof window.ProctoringManager.invalidateSessionCache === 'function') {
            window.ProctoringManager.invalidateSessionCache(it.id);
          }
          const dupSameDate = newDate
            ? (state.savedSessions || []).filter((s) => s && s.id !== it.id && String(s.effectiveDate || '').trim() === newDate)
            : [];
          const dupNote = dupSameDate.length > 0
            ? ` • ⚠️ Lưu ý: có ${dupSameDate.length} phiên khác cùng áp dụng từ ${newDate}`
            : '';
          showToast(newDate ? `✓ Đã cập nhật "${newName}" (Áp dụng: ${newDate})${dupNote}` : `✓ Đã đổi tên thành "${newName}"`);
        };
        btnSave.addEventListener('click', doSave);
        btnCancel.addEventListener('click', () => refreshSessionsUI());
        [inp, inpDate].forEach((fieldEl) => {
          fieldEl.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') doSave();
            else if (ev.key === 'Escape') refreshSessionsUI();
          });
        });
      });
      actions.appendChild(btnRename);

      const btnReplace = document.createElement('button');
      btnReplace.type = 'button';
      btnReplace.className = 'btn btn-sm btn-soft btn-replace-session-file';
      btnReplace.dataset.sessionId = it.id;
      btnReplace.style.cssText = isAct
        ? 'background:#ffedd5;color:#9a3412;border-color:#fdba74;font-weight:700;'
        : 'background:#fff7ed;color:#c2410c;border-color:#fed7aa;font-weight:700;';
      btnReplace.textContent = '🔄 Thay file';
      btnReplace.title = 'Chọn file .fet hoặc Excel mới để ghi đè trực tiếp lên phiên này (tự sao lưu bản cũ & đồng bộ Tab 5, 6, 7)';
      btnReplace.addEventListener('click', () => triggerDirectReplaceSessionFile(it.id));
      actions.appendChild(btnReplace);

      if (it.prevSnapshot && it.prevSnapshot.payload) {
        const btnRestorePrev = document.createElement('button');
        btnRestorePrev.type = 'button';
        btnRestorePrev.className = 'btn btn-sm btn-soft';
        btnRestorePrev.style.cssText = isAct
          ? 'background:#fef3c7;color:#92400e;border-color:#fcd34d;font-weight:700;'
          : 'background:#fffbeb;color:#b45309;border-color:#fcd34d;font-weight:700;';
        btnRestorePrev.textContent = '↩️ Khôi phục bản cũ';
        btnRestorePrev.title = `Quay lại bản trước khi lưu đè (${it.prevSnapshot.name || it.prevSnapshot.sourceFileName || ''})`;
        btnRestorePrev.addEventListener('click', () => restoreSessionPrevSnapshot(it.id));
        actions.appendChild(btnRestorePrev);
      }

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn-sm btn-ghost';
      btnDel.style.color = '#dc2626';
      btnDel.textContent = 'Xóa';
      btnDel.addEventListener('click', async () => {
        const ok = await window.showAppConfirm({
          title: 'Xóa phiên làm việc TKB',
          message: `Bạn có chắc muốn xóa phiên TKB "${it.name}"?\nDữ liệu phiên này trên máy sẽ bị xóa vĩnh viễn.`,
          okText: '🗑️ Xóa phiên',
          cancelText: 'Hủy',
          tone: 'danger'
        });
        if (!ok) return;
        await window.SessionStore.deleteSession(it.id);
        if (state.activeSessionId === it.id) {
          state.activeSessionId = '';
          window.SessionStore.setActiveSessionId('');
        }
        await refreshSessionsUI();
        if (window.ProctoringManager && typeof window.ProctoringManager.invalidateSessionCache === 'function') {
          window.ProctoringManager.invalidateSessionCache(it.id);
        }
        showToast(`Đã xóa phiên "${it.name}"`);
      });
      actions.appendChild(btnDel);

      info.appendChild(meta);
      row.appendChild(info);
      row.appendChild(actions);
      container.appendChild(row);
    });
  }

  async function refreshSessionsUI() {
    if (!window.SessionStore) return;
    try {
      const sessions = await window.SessionStore.listSessions();
      state.savedSessions = sessions;

      if (els.sessTopbarWrap && els.selActiveSession) {
        els.sessTopbarWrap.style.display = sessions.length > 0 ? 'inline-flex' : 'none';
        els.selActiveSession.innerHTML = '';
        if (sessions.length > 0) {
          if (!state.activeSessionId || !sessions.some((s) => s.id === state.activeSessionId)) {
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = '-- Chọn phiên TKB đã lưu --';
            els.selActiveSession.appendChild(placeholder);
          }
          sessions.forEach((s) => {
            const opt = document.createElement('option');
            opt.value = s.id;
            opt.textContent = s.name;
            els.selActiveSession.appendChild(opt);
          });
          els.selActiveSession.value = state.activeSessionId && sessions.some((s) => s.id === state.activeSessionId)
            ? state.activeSessionId
            : '';
        }
      }

      if (els.heroSessionsCard && els.heroSessionsList) {
        els.heroSessionsCard.style.display = 'flex';
        renderSessionRowsInto(els.heroSessionsList, getFilteredHeroSessions(sessions));
      }

      if (els.sessionsModal && els.sessionsModal.classList.contains('visible')) {
        renderSessionRowsInto(els.sessionsModalList, sessions);
      }
      updateGlobalTkbBanner();
    } catch (_) {}
  }

  function openSessionsModal() {
    if (!els.sessionsModal) return;
    renderSessionRowsInto(els.sessionsModalList, state.savedSessions || []);
    els.sessionsModal.classList.add('visible');
    refreshSessionsUI();
  }

  function closeSessionsModal() {
    if (!els.sessionsModal) return;
    els.sessionsModal.classList.remove('visible');
  }

  window.openLocalJsonQuickRestoreModal = async function openLocalJsonQuickRestoreModal(opts) {
    const o = opts || {};
    const kind = o.kind || 'allinone';
    const onPickOther = typeof o.onPickOther === 'function' ? o.onPickOther : null;
    const onLoaded = typeof o.onLoaded === 'function' ? o.onLoaded : null;
    if (!(window.location && window.location.protocol.startsWith('http'))) {
      if (onPickOther) onPickOther();
      return;
    }
    let files = [];
    let exeDir = '';
    try {
      const resp = await fetch(`/__scan-app-json?kind=${encodeURIComponent(kind)}`);
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.ok && Array.isArray(data.files)) {
          files = data.files;
          exeDir = data.exeDir || '';
        }
      }
    } catch (_) {}

    if (!files.length) {
      if (onPickOther) onPickOther();
      return;
    }

    const old = document.getElementById('localJsonQuickRestoreBackdrop');
    if (old) old.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'localJsonQuickRestoreBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.56);display:flex;align-items:center;justify-content:center;padding:16px;';
    const fmtKb = (b) => b >= 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(2)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(620px,95vw);max-height:84vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 22px 54px rgba(15,23,42,0.34);">
        <div style="padding:12px 16px;background:linear-gradient(135deg,#0f766e,#0284c7);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-size:15px;font-weight:700;">⚡ ${escapeHtmlText(o.title || 'Nạp nhanh file JSON cùng thư mục app')}</div>
            <div style="font-size:11.5px;opacity:0.92;margin-top:2px;">Tìm thấy ${files.length} bản sao lưu trong thư mục ứng dụng${exeDir ? ` (${escapeHtmlText(exeDir)})` : ''}</div>
          </div>
          <button type="button" id="btnCloseQuickJson" style="background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.35);color:#fff;border-radius:8px;padding:2px 9px;font-size:16px;cursor:pointer;">×</button>
        </div>
        <div style="padding:12px 14px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
          ${files.map((f, idx) => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border:1.5px solid ${idx === 0 ? '#7dd3fc' : '#e2e8f0'};background:${idx === 0 ? '#f0f9ff' : '#f8fafc'};border-radius:10px;">
              <div style="min-width:0;flex:1;">
                <div style="font-size:13px;font-weight:700;color:#0f172a;word-break:break-word;">
                  ${idx === 0 ? '<span style="display:inline-block;padding:1px 6px;border-radius:999px;background:#0284c7;color:#fff;font-size:10px;margin-right:5px;">Mới nhất</span>' : ''}${escapeHtmlText(f.name)}
                </div>
                <div style="font-size:11.5px;color:#475569;margin-top:2px;">🕒 ${escapeHtmlText(f.mtime || '')} • ${fmtKb(f.size || 0)}</div>
              </div>
              <button type="button" class="btn btn-sm btn-primary js-quick-json-load" data-idx="${idx}" style="background:#0284c7;font-weight:700;white-space:nowrap;">📥 Nạp bản này</button>
            </div>
          `).join('')}
        </div>
        <div style="padding:10px 14px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:8px;background:#f8fafc;">
          <button type="button" id="btnQuickJsonPickOther" class="btn btn-sm btn-soft" style="border-color:#0284c7;color:#0369a1;font-weight:700;">📂 Chọn file ở thư mục khác...</button>
          <button type="button" id="btnQuickJsonCancel" class="btn btn-sm btn-soft">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.querySelector('#btnCloseQuickJson')?.addEventListener('click', close);
    backdrop.querySelector('#btnQuickJsonCancel')?.addEventListener('click', close);
    backdrop.querySelector('#btnQuickJsonPickOther')?.addEventListener('click', () => {
      close();
      if (onPickOther) onPickOther();
    });
    backdrop.querySelectorAll('.js-quick-json-load').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const f = files[Number(btn.dataset.idx)];
        if (!f) return;
        btn.disabled = true;
        btn.textContent = 'Đang nạp...';
        try {
          const r = await fetch('/__read-local-json', {
            method: 'POST',
            headers: { 'X-File-Path': encodeURIComponent(f.path) }
          });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const parsed = await r.json();
          if (parsed && parsed.ok === false) throw new Error(parsed.error || 'Không đọc được file');
          close();
          if (onLoaded) await onLoaded(parsed, f.name);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '📥 Nạp bản này';
          showAppAlertModal('Không đọc được file JSON:\n' + (err.message || err));
        }
      });
    });
  };

  window.saveJsonToAppDir = async function saveJsonToAppDir(filename, jsonText) {
    const cleanName = String(filename || 'Du lieu.json').replace(/_/g, ' ');
    const text = typeof jsonText === 'string' ? jsonText : JSON.stringify(jsonText, null, 2);
    if (window.location && window.location.protocol.startsWith('http')) {
      try {
        const resp = await fetch('/__save-app-json', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-File-Name': encodeURIComponent(cleanName)
          },
          body: text
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.ok) return data;
        }
      } catch (_) {}
    }
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    if (window.ZipExporter && typeof window.ZipExporter.triggerBlobDownload === 'function') {
      return await window.ZipExporter.triggerBlobDownload(blob, cleanName);
    }
    return { ok: false };
  };

  async function backupAllSessionsJson() {
    if (!window.SessionStore) return;
    const sessions = await window.SessionStore.listSessions();
    const lsSnapshot = (window.TKBBridge && typeof window.TKBBridge.exportAllStorageSnapshot === 'function')
      ? window.TKBBridge.exportAllStorageSnapshot()
      : {};
    if (!sessions.length && Object.keys(lsSnapshot).length === 0) {
      showToast('Chưa có dữ liệu nào để sao lưu.');
      return;
    }
    const payload = {
      __allInOneBackup: true,
      version: 1,
      exportedAt: new Date().toISOString(),
      sessions: sessions,
      localStorage: lsSnapshot
    };
    const fname = `Sao luu AllInOne TKB ${new Date().toISOString().slice(0, 10)}.json`;
    const res = await window.saveJsonToAppDir(fname, JSON.stringify(payload, null, 2));
    if (res && res.cancelled) return;
    showToast(res && res.path ? `Đã tự lưu file sao lưu tại: ${res.path}` : `Đã tải file sao lưu ${fname}`);
  }

  // ==================== ẨN TIẾT KHI XEM / XUẤT / GỬI (KHÔNG ẢNH HƯỞNG DỮ LIỆU GỐC) ====================
  const HIDE_PERIODS_STORAGE_KEY = 'fet_hide_periods_v1';

  function getHidePeriodsSessionKey() {
    return String(state.activeSessionId || state.loadedFileName || '__default__').trim();
  }

  function createEmptyHidePeriodsConfig() {
    return {
      enabled: true,
      scope: 'both', // 'both' | 'class' | 'teacher'
      hiddenSubjects: [],
      hiddenSessions: [],
      hiddenDays: [],
      hiddenPeriods: [], // period row index (0..4)
      limitGrades: [],
      hiddenCells: {} // { 'class:10A1': ['0:0:0', ...], 'teacher:Tên': [...] }
    };
  }

  function loadHidePeriodsStore() {
    try {
      const raw = localStorage.getItem(HIDE_PERIODS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function getHidePeriodsConfig() {
    const store = loadHidePeriodsStore();
    const raw = store && store[getHidePeriodsSessionKey()];
    if (!raw || typeof raw !== 'object') return createEmptyHidePeriodsConfig();
    return Object.assign(createEmptyHidePeriodsConfig(), raw, {
      hiddenSubjects: Array.isArray(raw.hiddenSubjects) ? raw.hiddenSubjects : [],
      hiddenSessions: Array.isArray(raw.hiddenSessions) ? raw.hiddenSessions : [],
      hiddenDays: Array.isArray(raw.hiddenDays) ? raw.hiddenDays : [],
      hiddenPeriods: Array.isArray(raw.hiddenPeriods) ? raw.hiddenPeriods : [],
      limitGrades: Array.isArray(raw.limitGrades) ? raw.limitGrades : [],
      hiddenCells: (raw.hiddenCells && typeof raw.hiddenCells === 'object') ? raw.hiddenCells : {}
    });
  }

  function saveHidePeriodsConfig(cfg) {
    try {
      const store = loadHidePeriodsStore();
      const key = getHidePeriodsSessionKey();
      const hasRules = hasAnyHidePeriodsRules(cfg);
      if (!hasRules) delete store[key];
      else store[key] = cfg;
      localStorage.setItem(HIDE_PERIODS_STORAGE_KEY, JSON.stringify(store));
    } catch (_) {}
  }

  function hasAnyHidePeriodsRules(cfg) {
    if (!cfg) return false;
    if ((cfg.hiddenSubjects && cfg.hiddenSubjects.length)
      || (cfg.hiddenSessions && cfg.hiddenSessions.length)
      || (cfg.hiddenDays && cfg.hiddenDays.length)
      || (cfg.hiddenPeriods && cfg.hiddenPeriods.length)) return true;
    const hc = cfg.hiddenCells || {};
    return Object.keys(hc).some((k) => Array.isArray(hc[k]) && hc[k].length > 0);
  }

  function extractGradeFromClassName(clsName) {
    const m = String(clsName || '').trim().match(/^(\d{1,2})/);
    return m ? m[1] : '';
  }

  function isEntryHiddenByConfig(cfg, entityType, entityName, sessIdx, rowIdx, colIdx, entry) {
    if (!cfg || !cfg.enabled) return false;
    if (cfg.scope === 'class' && entityType !== 'class') return false;
    if (cfg.scope === 'teacher' && entityType !== 'teacher') return false;

    const entKey = `${entityType}:${entityName}`;
    const slotKey = `${sessIdx}:${rowIdx}:${colIdx}`;
    const entCells = cfg.hiddenCells && cfg.hiddenCells[entKey];
    if (Array.isArray(entCells) && entCells.includes(slotKey)) return true;

    const hasSubjRule = Array.isArray(cfg.hiddenSubjects) && cfg.hiddenSubjects.length > 0;
    const hasSessRule = Array.isArray(cfg.hiddenSessions) && cfg.hiddenSessions.length > 0;
    const hasDayRule = Array.isArray(cfg.hiddenDays) && cfg.hiddenDays.length > 0;
    const hasPerRule = Array.isArray(cfg.hiddenPeriods) && cfg.hiddenPeriods.length > 0;
    const hasTimeRule = hasSessRule || hasDayRule || hasPerRule;
    if (!hasSubjRule && !hasTimeRule) return false;

    if (Array.isArray(cfg.limitGrades) && cfg.limitGrades.length > 0) {
      if (entityType === 'class') {
        const g = extractGradeFromClassName(entityName);
        if (!g || !cfg.limitGrades.includes(g)) return false;
      } else {
        const stuList = (entry && Array.isArray(entry.students)) ? entry.students : [];
        const matchedGrade = stuList.some((s) => {
          const g = extractGradeFromClassName(s);
          return g && cfg.limitGrades.includes(g);
        });
        if (!matchedGrade) return false;
      }
    }

    if (hasSubjRule && entry) {
      const s1 = String(entry.subject || '').trim();
      const s2 = String(entry.rawSubject || '').trim();
      if (cfg.hiddenSubjects.includes(s1) || (s2 && cfg.hiddenSubjects.includes(s2))) return true;
    }

    if (hasTimeRule) {
      const okSess = !hasSessRule || cfg.hiddenSessions.includes(sessIdx);
      const okDay = !hasDayRule || cfg.hiddenDays.includes(colIdx);
      const okPer = !hasPerRule || cfg.hiddenPeriods.includes(rowIdx);
      if (okSess && okDay && okPer) return true;
    }
    return false;
  }

  function applyHidePeriodsToTimetable(entityTimetable, cfgOverride) {
    if (!entityTimetable || !Array.isArray(entityTimetable.cells)) return entityTimetable;
    const cfg = cfgOverride || getHidePeriodsConfig();
    if (!cfg || !cfg.enabled || !hasAnyHidePeriodsRules(cfg)) return entityTimetable;
    const targetType = entityTimetable.targetType || 'class';
    const targetName = entityTimetable.targetName || '';
    if (cfg.scope === 'class' && targetType !== 'class') return entityTimetable;
    if (cfg.scope === 'teacher' && targetType !== 'teacher') return entityTimetable;

    let anyRemoved = false;
    let morningPeriods = 0;
    let afternoonPeriods = 0;
    const breakdownMap = new Map();
    const newCells = entityTimetable.cells.map((sessRows, sIdx) =>
      (sessRows || []).map((rowCols, rIdx) =>
        (rowCols || []).map((cellEntries, cIdx) => {
          if (!Array.isArray(cellEntries) || cellEntries.length === 0) return [];
          const kept = cellEntries.filter((entry) => !isEntryHiddenByConfig(cfg, targetType, targetName, sIdx, rIdx, cIdx, entry));
          if (kept.length !== cellEntries.length) anyRemoved = true;
          if (kept.length > 0) {
            if (targetType === 'teacher') {
              kept.forEach((e) => {
                if (sIdx === 0) morningPeriods++;
                else afternoonPeriods++;
                const clsText = (e.students && e.students.length) ? e.students.join(', ') : 'Chung';
                const k = e.subject ? `${clsText} - ${e.subject}` : clsText;
                breakdownMap.set(k, (breakdownMap.get(k) || 0) + 1);
              });
            } else {
              if (sIdx === 0) morningPeriods++;
              else afternoonPeriods++;
              const k = (kept[0] && kept[0].subject) || 'Khác';
              breakdownMap.set(k, (breakdownMap.get(k) || 0) + 1);
            }
          }
          return kept;
        })
      )
    );

    if (!anyRemoved) return entityTimetable;
    const breakdownItems = Array.from(breakdownMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi'));

    return Object.assign({}, entityTimetable, {
      cells: newCells,
      stats: {
        totalPeriods: morningPeriods + afternoonPeriods,
        morningPeriods,
        afternoonPeriods,
        breakdownItems
      }
    });
  }

  const TAB2_APPLY_SUB_KEY = 'tkb_tab2_apply_sub_v1';

  function isTab2ApplySubOverlayOn() {
    try {
      const v = localStorage.getItem(TAB2_APPLY_SUB_KEY);
      if (v === '0') return false;
      return true;
    } catch (_) {
      return true;
    }
  }

  function setTab2ApplySubOverlayOn(val) {
    try { localStorage.setItem(TAB2_APPLY_SUB_KEY, val ? '1' : '0'); } catch (_) {}
  }

  function syncQuickApplySubToggleUI() {
    const chk = document.getElementById('chkQuickApplySubOverlay');
    const badge = document.getElementById('quickApplySubBadge');
    const wrap = document.getElementById('quickApplySubWrap');
    const on = isTab2ApplySubOverlayOn();
    const ovCfg = getOverlayDisplayConfig();
    if (chk) chk.checked = on && ovCfg.mode !== 'base';
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true, ignoreOverlayFilter: true });
    const planCnt = (adjInfo && adjInfo.planCount) ? adjInfo.planCount : 0;
    const modeShort = ovCfg.mode === 'base' ? ' • Gốc' : (ovCfg.mode === 'full_clean' ? ' • Sạch' : (ovCfg.mode === 'custom' ? ' • Tùy chọn' : ''));
    if (badge) {
      badge.textContent = planCnt > 0 ? (on ? `(+${planCnt}${modeShort})` : `(${planCnt})`) : modeShort;
    }
    if (wrap) {
      wrap.style.background = (on && planCnt > 0 && ovCfg.mode !== 'base') ? '#e0f2fe' : '#f8fafc';
      wrap.style.borderColor = (on && planCnt > 0 && ovCfg.mode !== 'base') ? '#38bdf8' : '#cbd5e1';
      wrap.style.color = (on && planCnt > 0 && ovCfg.mode !== 'base') ? '#0369a1' : '#475569';
    }
  }

  function initOverlayDisplayModeModal() {
    const btnOpen = document.getElementById('btnOverlayDisplayMode');
    const modal = document.getElementById('modalOverlayDisplayMode');
    if (!btnOpen || !modal || btnOpen.dataset.wired) return;
    btnOpen.dataset.wired = '1';
    const customBox = document.getElementById('ovCustomBox');
    const syncCustomVis = () => {
      const sel = modal.querySelector('input[name="ovViewMode"]:checked');
      if (customBox) customBox.style.display = (sel && sel.value === 'custom') ? 'grid' : 'none';
    };
    const openModal = () => {
      const cfg = getOverlayDisplayConfig();
      const wpMode = getWebPushMode();
      modal.querySelectorAll('input[name="ovViewMode"]').forEach((r) => { r.checked = r.value === cfg.mode; });
      modal.querySelectorAll('input[name="ovWebPushMode"]').forEach((r) => { r.checked = r.value === wpMode; });
      const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
      setChk('ovChkSwapSession', cfg.swapSession !== false);
      setChk('ovChkSwapPeriod', cfg.swapPeriod !== false);
      setChk('ovChkSub', cfg.sub !== false);
      setChk('ovChkMakeup', cfg.makeup !== false);
      setChk('ovChkHideTags', !!cfg.hideTags);
      syncCustomVis();
      modal.style.display = 'flex';
    };
    const closeModal = () => { modal.style.display = 'none'; };
    btnOpen.addEventListener('click', openModal);
    document.getElementById('btnCloseOverlayDisplayMode')?.addEventListener('click', closeModal);
    document.getElementById('btnCancelOverlayDisplayMode')?.addEventListener('click', closeModal);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });
    modal.querySelectorAll('input[name="ovViewMode"]').forEach((r) => r.addEventListener('change', syncCustomVis));
    document.getElementById('btnSaveOverlayDisplayMode')?.addEventListener('click', () => {
      const vm = (modal.querySelector('input[name="ovViewMode"]:checked') || {}).value || 'full_tagged';
      const wpm = (modal.querySelector('input[name="ovWebPushMode"]:checked') || {}).value || 'applied_tagged';
      const getChk = (id) => { const el = document.getElementById(id); return el ? !!el.checked : true; };
      saveOverlayDisplayConfig({
        mode: vm,
        swapSession: getChk('ovChkSwapSession'),
        swapPeriod: getChk('ovChkSwapPeriod'),
        sub: getChk('ovChkSub'),
        makeup: getChk('ovChkMakeup'),
        hideTags: vm === 'full_clean' ? true : (vm === 'custom' ? getChk('ovChkHideTags') : false)
      });
      saveWebPushMode(wpm);
      setTab2ApplySubOverlayOn(vm !== 'base');
      syncQuickApplySubToggleUI();
      if (typeof renderPreview === 'function') renderPreview();
      if (typeof renderEntitySidebar === 'function') renderEntitySidebar();
      closeModal();
      if (typeof showAppToast === 'function') showAppToast('✓ Đã lưu chế độ hiển thị & đẩy TKB lên Web!');
    });
  }
  setTimeout(initOverlayDisplayModeModal, 300);

  function applySubstituteOverlayToTimetable(entityTimetable, renderOpts) {
    if (!entityTimetable || !Array.isArray(entityTimetable.cells)) return entityTimetable;
    if (!isTab2ApplySubOverlayOn()) return entityTimetable;
    const adjInfo = getSubstituteAdjustedTeacherCells({ ignoreCheckbox: true });
    if (!adjInfo || !adjInfo.planCount) return entityTimetable;

    const showTags = Boolean(renderOpts && renderOpts.showSubChangeTags);
    const targetType = entityTimetable.targetType || 'class';
    const targetName = entityTimetable.targetName || '';
    const adjGrid = targetType === 'teacher'
      ? (adjInfo.teacherCellsMap && adjInfo.teacherCellsMap.get(targetName))
      : (adjInfo.classCellsMap && (adjInfo.classCellsMap.get(String(targetName || '').trim().toLowerCase()) || adjInfo.classCellsMap.get(String(entityTimetable.displayName || '').trim().toLowerCase())));
    if (!Array.isArray(adjGrid)) return entityTimetable;

    const shortTagFor = (tag) => {
      if (!showTags) return '';
      if (tag === 'Học bù') return 'Bù';
      if (tag === 'Dạy thay') return 'Thay';
      if (tag === 'Đổi giờ') return 'Đổi giờ';
      if (tag === 'Đổi buổi') return 'Đổi buổi';
      if (tag === 'Đổi môn') return 'Đổi môn';
      return tag ? String(tag).trim() : '';
    };

    let anyChanged = false;
    let morningPeriods = 0;
    let afternoonPeriods = 0;
    const breakdownMap = new Map();

    const newCells = entityTimetable.cells.map((sessRows, sIdx) =>
      (sessRows || []).map((rowCols, rIdx) =>
        (rowCols || []).map((origEntries, cIdx) => {
          const origArr = Array.isArray(origEntries) ? origEntries : [];
          const adjArr = (adjGrid[sIdx] && adjGrid[sIdx][rIdx] && Array.isArray(adjGrid[sIdx][rIdx][cIdx]))
            ? adjGrid[sIdx][rIdx][cIdx]
            : origArr;

          const hasTag = adjArr.some((e) => e && e.changeTag);
          const lenDiff = adjArr.length !== origArr.length;
          let finalCell = origArr;

          if (hasTag || lenDiff) {
            anyChanged = true;
            finalCell = adjArr.map((e) => {
              const sTag = shortTagFor(e.changeTag);
              const baseSubj = String(e.subject || '').trim();
              if (targetType === 'teacher') {
                return {
                  subject: baseSubj,
                  changeBadge: sTag,
                  students: Array.isArray(e.students) ? e.students.slice() : [],
                  room: e.room || ''
                };
              }
              const dispTeachers = (Array.isArray(e.teachers) ? e.teachers : []).map((tn) =>
                (typeof formatTeacherDisplayName === 'function' ? formatTeacherDisplayName(tn) : tn)
              );
              return {
                subject: baseSubj,
                changeBadge: sTag,
                teachers: dispTeachers,
                room: e.room || ''
              };
            });
          }

          if (finalCell.length > 0) {
            if (targetType === 'teacher') {
              finalCell.forEach((e) => {
                if (sIdx === 0) morningPeriods++;
                else afternoonPeriods++;
                const clsText = (e.students && e.students.length) ? e.students.join(', ') : 'Chung';
                const k = e.subject ? `${clsText} - ${e.subject}` : clsText;
                breakdownMap.set(k, (breakdownMap.get(k) || 0) + 1);
              });
            } else {
              if (sIdx === 0) morningPeriods++;
              else afternoonPeriods++;
              const k = (finalCell[0] && finalCell[0].subject) || 'Khác';
              breakdownMap.set(k, (breakdownMap.get(k) || 0) + 1);
            }
          }
          return finalCell;
        })
      )
    );

    if (!anyChanged) return entityTimetable;
    const breakdownItems = Array.from(breakdownMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi'));

    return Object.assign({}, entityTimetable, {
      cells: newCells,
      stats: {
        totalPeriods: morningPeriods + afternoonPeriods,
        morningPeriods,
        afternoonPeriods,
        breakdownItems
      }
    });
  }

  function getOutputTimetable(entityTimetable, renderOpts) {
    return applyHidePeriodsToTimetable(applySubstituteOverlayToTimetable(entityTimetable, renderOpts));
  }

  function computeHidePeriodsSummary(cfgOverride) {
    const cfg = cfgOverride || getHidePeriodsConfig();
    if (!state.fetData || !cfg || !cfg.enabled || !hasAnyHidePeriodsRules(cfg)) {
      return { hiddenSlots: 0, affectedClasses: 0, affectedTeachers: 0, hasRules: hasAnyHidePeriodsRules(cfg), enabled: Boolean(cfg && cfg.enabled) };
    }
    let hiddenSlots = 0;
    let affectedClasses = 0;
    let affectedTeachers = 0;
    const countPool = (list, type) => {
      let aff = 0;
      (list || []).forEach((ent) => {
        const tt = ent && ent.timetable;
        if (!tt || !Array.isArray(tt.cells)) return;
        let entHid = 0;
        tt.cells.forEach((sRows, sIdx) => {
          (sRows || []).forEach((rCols, rIdx) => {
            (rCols || []).forEach((entries, cIdx) => {
              if (!Array.isArray(entries) || !entries.length) return;
              const rem = entries.filter((e) => isEntryHiddenByConfig(cfg, type, ent.name, sIdx, rIdx, cIdx, e)).length;
              if (rem > 0) entHid += (type === 'class' && rem === entries.length ? 1 : rem);
            });
          });
        });
        if (entHid > 0) {
          aff++;
          hiddenSlots += entHid;
        }
      });
      return aff;
    };
    if (cfg.scope !== 'teacher') affectedClasses = countPool(state.classesList, 'class');
    if (cfg.scope !== 'class') affectedTeachers = countPool(state.teachersList, 'teacher');
    return { hiddenSlots, affectedClasses, affectedTeachers, hasRules: true, enabled: true };
  }

  function updateHidePeriodsBadges() {
    const sum = computeHidePeriodsSummary();
    const isActive = sum.enabled && sum.hiddenSlots > 0;
    const scopeTxt = (() => {
      const cfg = getHidePeriodsConfig();
      if (cfg.scope === 'class') return 'Lớp';
      if (cfg.scope === 'teacher') return 'GV';
      return 'Lớp & GV';
    })();

    const btnTab2 = document.getElementById('btnOpenHidePeriodsModal');
    if (btnTab2) {
      if (isActive) {
        btnTab2.textContent = `🙈 Đang ẩn ${sum.hiddenSlots} tiết (${scopeTxt})`;
        btnTab2.style.background = '#fef3c7';
        btnTab2.style.borderColor = '#f59e0b';
        btnTab2.style.color = '#92400e';
      } else {
        btnTab2.textContent = '🙈 Ẩn tiết khi Xuất / Gửi';
        btnTab2.style.background = '#f5f3ff';
        btnTab2.style.borderColor = '#c4b5fd';
        btnTab2.style.color = '#5b21b6';
      }
    }

    const btnSender = document.getElementById('btnSenderHidePeriods');
    if (btnSender) {
      if (isActive) {
        btnSender.textContent = `🙈 Đang ẩn ${sum.hiddenSlots} tiết (${scopeTxt})`;
        btnSender.style.background = '#ea580c';
        btnSender.style.borderColor = '#c2410c';
        btnSender.style.color = '#ffffff';
      } else {
        btnSender.textContent = '🙈 Ẩn tiết khi gửi';
        btnSender.style.background = '#7c3aed';
        btnSender.style.borderColor = '#6d28d9';
        btnSender.style.color = '#ffffff';
      }
    }
  }

  function openHidePeriodsModal() {
    if (!state.fetData || !state.gridSpec) {
      showToast('Vui lòng nạp file Thời khóa biểu trước.');
      return;
    }
    const old = document.getElementById('tkbHidePeriodsBackdrop');
    if (old) old.remove();

    const draft = JSON.parse(JSON.stringify(getHidePeriodsConfig()));
    let activeTab = 'bulk'; // 'bulk' | 'cells'
    let cellEntityType = state.selectedType === 'teacher' ? 'teacher' : 'class';
    let cellEntityName = state.selectedName || (cellEntityType === 'teacher'
      ? (state.teachersList[0] && state.teachersList[0].name) || ''
      : (state.classesList[0] && state.classesList[0].name) || '');

    // Collect all subjects & grades in current TKB
    const subjSet = new Set();
    (state.classesList || []).forEach((cls) => {
      const cells = cls.timetable && cls.timetable.cells;
      if (!cells) return;
      cells.forEach((sr) => (sr || []).forEach((rc) => (rc || []).forEach((arr) => (arr || []).forEach((e) => {
        if (e && e.subject) subjSet.add(String(e.subject).trim());
      }))));
    });
    const allSubjects = Array.from(subjSet).filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi'));
    const allGrades = Array.from(new Set(
      (state.classesList || []).map((c) => extractGradeFromClassName(c.name)).filter(Boolean)
    )).sort((a, b) => Number(a) - Number(b));
    const cols = state.gridSpec.columns || [];
    const sessions = state.gridSpec.sessions || [];
    const maxPeriods = Math.max(5, ...sessions.map((s) => (s.rows || []).length));

    const bd = document.createElement('div');
    bd.id = 'tkbHidePeriodsBackdrop';
    bd.style.cssText = 'position:fixed;inset:0;z-index:10110;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:14px;';
    bd.innerHTML = `
      <div style="background:#fff;border-radius:14px;width:min(820px,96vw);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,0.34);">
        <div style="padding:12px 16px;background:linear-gradient(90deg,#4c1d95,#7c3aed);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <strong style="font-size:14.5px;">🙈 Ẩn tiết khi Xem / Xuất ảnh, Excel, PDF &amp; Gửi Zalo / Email</strong>
          <button type="button" id="btnCloseHidePeriodsX" style="background:rgba(255,255,255,0.2);border:none;color:#fff;width:28px;height:28px;border-radius:7px;font-size:15px;cursor:pointer;">✕</button>
        </div>

        <div style="padding:10px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <label style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;color:#0f172a;cursor:pointer;">
              <input type="checkbox" id="chkHpEnabled" ${draft.enabled ? 'checked' : ''} style="accent-color:#7c3aed;width:15px;height:15px;" />
              Bật ẩn tiết khi Xem / Xuất / Gửi (chỉ ẩn hiển thị — KHÔNG xóa dữ liệu gốc &amp; không ảnh hưởng Tab Dạy thay, Coi thi)
            </label>
            <span id="hpLiveSummaryPill" style="padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:700;"></span>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;">
              <strong style="color:#334155;">Áp dụng cho:</strong>
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;padding:3px 8px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;font-weight:700;"><input type="radio" name="hpScope" value="both" ${draft.scope === 'both' ? 'checked' : ''} style="accent-color:#7c3aed;" /> 👥 Cả Lớp &amp; GV</label>
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;padding:3px 8px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;font-weight:700;"><input type="radio" name="hpScope" value="class" ${draft.scope === 'class' ? 'checked' : ''} style="accent-color:#7c3aed;" /> 🏫 Chỉ TKB Lớp</label>
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;padding:3px 8px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;font-weight:700;"><input type="radio" name="hpScope" value="teacher" ${draft.scope === 'teacher' ? 'checked' : ''} style="accent-color:#7c3aed;" /> 👩‍🏫 Chỉ TKB GV</label>
            </div>
            <div style="display:inline-flex;gap:6px;">
              <button type="button" class="btn btn-sm" id="btnHpTabBulk" style="font-weight:700;border-radius:8px;padding:5px 11px;">⚡ 1. Ẩn nhanh hàng loạt</button>
              <button type="button" class="btn btn-sm" id="btnHpTabCells" style="font-weight:700;border-radius:8px;padding:5px 11px;">🎯 2. Ẩn từng ô lẻ</button>
            </div>
          </div>
        </div>

        <div id="hpModalBody" style="flex:1;overflow-y:auto;padding:12px 16px;display:flex;flex-direction:column;gap:12px;"></div>

        <div style="padding:10px 16px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-ghost" id="btnHpClearAll" style="color:#dc2626;font-weight:700;">🗑️ Bỏ ẩn tất cả</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm btn-soft" id="btnCancelHidePeriods">Đóng</button>
            <button type="button" class="btn btn-sm btn-primary" id="btnSaveHidePeriods" style="background:#7c3aed;border-color:#7c3aed;font-weight:700;padding:6px 16px;">✓ Áp dụng &amp; Lưu</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(bd);

    const onHpEsc = (ev) => { if (ev.key === 'Escape') closeHp(); };
    const closeHp = () => {
      window.removeEventListener('keydown', onHpEsc);
      bd.remove();
    };
    window.addEventListener('keydown', onHpEsc);
    bd.addEventListener('click', (ev) => { if (ev.target === bd) closeHp(); });
    bd.querySelector('#btnCloseHidePeriodsX').addEventListener('click', closeHp);
    bd.querySelector('#btnCancelHidePeriods').addEventListener('click', closeHp);

    const refreshSummaryPill = () => {
      const pill = bd.querySelector('#hpLiveSummaryPill');
      if (!pill) return;
      const sum = computeHidePeriodsSummary(draft);
      if (sum.enabled && sum.hiddenSlots > 0) {
        pill.style.background = '#fef3c7';
        pill.style.color = '#92400e';
        pill.style.border = '1px solid #f59e0b';
        pill.textContent = `🙈 Sẽ ẩn ${sum.hiddenSlots} tiết (${sum.affectedClasses} lớp · ${sum.affectedTeachers} GV)`;
      } else if (!sum.enabled && sum.hasRules) {
        pill.style.background = '#e2e8f0';
        pill.style.color = '#475569';
        pill.style.border = '1px solid #cbd5e1';
        pill.textContent = '⏸️ Đang tạm tắt ẩn tiết';
      } else {
        pill.style.background = '#ecfdf5';
        pill.style.color = '#065f46';
        pill.style.border = '1px solid #86efac';
        pill.textContent = '👁️ Đang hiện đầy đủ 100% tiết';
      }
    };

    const renderBody = () => {
      const btnBulk = bd.querySelector('#btnHpTabBulk');
      const btnCells = bd.querySelector('#btnHpTabCells');
      if (btnBulk) {
        btnBulk.style.background = activeTab === 'bulk' ? '#7c3aed' : '#fff';
        btnBulk.style.color = activeTab === 'bulk' ? '#fff' : '#334155';
        btnBulk.style.border = activeTab === 'bulk' ? '1.5px solid #7c3aed' : '1.5px solid #cbd5e1';
      }
      if (btnCells) {
        const indCount = Object.values(draft.hiddenCells || {}).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
        btnCells.textContent = indCount > 0 ? `🎯 2. Ẩn từng ô lẻ (${indCount} ô)` : '🎯 2. Ẩn từng ô lẻ';
        btnCells.style.background = activeTab === 'cells' ? '#2563eb' : '#fff';
        btnCells.style.color = activeTab === 'cells' ? '#fff' : '#334155';
        btnCells.style.border = activeTab === 'cells' ? '1.5px solid #2563eb' : '1.5px solid #cbd5e1';
      }
      refreshSummaryPill();

      const body = bd.querySelector('#hpModalBody');
      if (!body) return;

      if (activeTab === 'bulk') {
        const subSet = new Set(draft.hiddenSubjects);
        const grSet = new Set(draft.limitGrades);
        const sesSet = new Set(draft.hiddenSessions);
        const daySet = new Set(draft.hiddenDays);
        const perSet = new Set(draft.hiddenPeriods);

        body.innerHTML = `
          <div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;background:#fff;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <strong style="font-size:13px;color:#1e3a8a;">1. Ẩn theo Môn học (${draft.hiddenSubjects.length}/${allSubjects.length} môn)</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm btn-soft" id="btnHpPickOnTn" style="font-size:11px;padding:2px 8px;color:#7c3aed;border-color:#c4b5fd;font-weight:700;">+ Chọn nhanh nhóm ÔnTN</button>
                <button type="button" class="btn btn-sm btn-soft" id="btnHpClearSubj" style="font-size:11px;padding:2px 8px;">✕ Bỏ chọn môn</button>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:130px;overflow-y:auto;">
              ${allSubjects.map((s) => `
                <label style="display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;font-size:12px;cursor:pointer;border:1px solid ${subSet.has(s) ? '#7c3aed' : '#cbd5e1'};background:${subSet.has(s) ? '#f5f3ff' : '#f8fafc'};color:${subSet.has(s) ? '#5b21b6' : '#334155'};font-weight:${subSet.has(s) ? '800' : '600'};">
                  <input type="checkbox" class="hp-subj-chk" value="${escapeHtmlText(s)}" ${subSet.has(s) ? 'checked' : ''} style="accent-color:#7c3aed;" />
                  ${escapeHtmlText(s)}
                </label>
              `).join('')}
            </div>
          </div>

          <div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;background:#fff;display:flex;flex-direction:column;gap:9px;">
            <strong style="font-size:13px;color:#1e3a8a;">2. Ẩn theo Thời điểm (Buổi / Thứ / Tiết) &amp; Giới hạn Khối</strong>
            <div style="font-size:11.5px;color:#475569;">Mẹo: Chọn kết hợp nhiều mục sẽ giao nhau (VD: chọn <strong>Khối 12</strong> + <strong>Sáng</strong> + <strong>Thứ 2, 3, 4</strong> = chỉ ẩn Sáng T2–T4 của Khối 12).</div>

            ${allGrades.length > 0 ? `
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:700;color:#334155;min-width:92px;">Giới hạn Khối:</span>
                ${allGrades.map((g) => `
                  <label style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:12px;cursor:pointer;border:1px solid ${grSet.has(g) ? '#ea580c' : '#cbd5e1'};background:${grSet.has(g) ? '#fff7ed' : '#f8fafc'};font-weight:700;">
                    <input type="checkbox" class="hp-grade-chk" value="${escapeHtmlText(g)}" ${grSet.has(g) ? 'checked' : ''} style="accent-color:#ea580c;" /> Khối ${escapeHtmlText(g)}
                  </label>
                `).join('')}
                <span style="font-size:11px;color:#64748b;">(Không tích = Áp dụng mọi khối)</span>
              </div>
            ` : ''}

            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:700;color:#334155;min-width:92px;">Buổi học:</span>
              <label style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:12px;cursor:pointer;border:1px solid ${sesSet.has(0) ? '#2563eb' : '#cbd5e1'};background:${sesSet.has(0) ? '#eff6ff' : '#f8fafc'};font-weight:700;">
                <input type="checkbox" class="hp-sess-chk" value="0" ${sesSet.has(0) ? 'checked' : ''} style="accent-color:#2563eb;" /> ☀️ Sáng
              </label>
              <label style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:12px;cursor:pointer;border:1px solid ${sesSet.has(1) ? '#2563eb' : '#cbd5e1'};background:${sesSet.has(1) ? '#eff6ff' : '#f8fafc'};font-weight:700;">
                <input type="checkbox" class="hp-sess-chk" value="1" ${sesSet.has(1) ? 'checked' : ''} style="accent-color:#2563eb;" /> 🌇 Chiều
              </label>
            </div>

            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:700;color:#334155;min-width:92px;">Thứ:</span>
              ${cols.map((c, idx) => `
                <label style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:12px;cursor:pointer;border:1px solid ${daySet.has(idx) ? '#2563eb' : '#cbd5e1'};background:${daySet.has(idx) ? '#eff6ff' : '#f8fafc'};font-weight:700;">
                  <input type="checkbox" class="hp-day-chk" value="${idx}" ${daySet.has(idx) ? 'checked' : ''} style="accent-color:#2563eb;" /> ${escapeHtmlText(c.label)}
                </label>
              `).join('')}
            </div>

            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:700;color:#334155;min-width:92px;">Tiết trong buổi:</span>
              ${Array.from({ length: maxPeriods }, (_, rIdx) => `
                <label style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:12px;cursor:pointer;border:1px solid ${perSet.has(rIdx) ? '#2563eb' : '#cbd5e1'};background:${perSet.has(rIdx) ? '#eff6ff' : '#f8fafc'};font-weight:700;">
                  <input type="checkbox" class="hp-per-chk" value="${rIdx}" ${perSet.has(rIdx) ? 'checked' : ''} style="accent-color:#2563eb;" /> Tiết ${rIdx + 1}
                </label>
              `).join('')}
            </div>
          </div>
        `;

        body.querySelectorAll('.hp-subj-chk').forEach((cb) => cb.addEventListener('change', () => {
          const set = new Set(draft.hiddenSubjects);
          if (cb.checked) set.add(cb.value); else set.delete(cb.value);
          draft.hiddenSubjects = Array.from(set);
          renderBody();
        }));
        body.querySelector('#btnHpPickOnTn')?.addEventListener('click', () => {
          const set = new Set(draft.hiddenSubjects);
          allSubjects.forEach((s) => { if (/^ôn|ontn/i.test(s.trim())) set.add(s); });
          draft.hiddenSubjects = Array.from(set);
          renderBody();
        });
        body.querySelector('#btnHpClearSubj')?.addEventListener('click', () => {
          draft.hiddenSubjects = [];
          renderBody();
        });
        body.querySelectorAll('.hp-grade-chk').forEach((cb) => cb.addEventListener('change', () => {
          const set = new Set(draft.limitGrades);
          if (cb.checked) set.add(cb.value); else set.delete(cb.value);
          draft.limitGrades = Array.from(set);
          renderBody();
        }));
        body.querySelectorAll('.hp-sess-chk').forEach((cb) => cb.addEventListener('change', () => {
          const v = Number(cb.value);
          const set = new Set(draft.hiddenSessions);
          if (cb.checked) set.add(v); else set.delete(v);
          draft.hiddenSessions = Array.from(set);
          renderBody();
        }));
        body.querySelectorAll('.hp-day-chk').forEach((cb) => cb.addEventListener('change', () => {
          const v = Number(cb.value);
          const set = new Set(draft.hiddenDays);
          if (cb.checked) set.add(v); else set.delete(v);
          draft.hiddenDays = Array.from(set);
          renderBody();
        }));
        body.querySelectorAll('.hp-per-chk').forEach((cb) => cb.addEventListener('change', () => {
          const v = Number(cb.value);
          const set = new Set(draft.hiddenPeriods);
          if (cb.checked) set.add(v); else set.delete(v);
          draft.hiddenPeriods = Array.from(set);
          renderBody();
        }));
      } else {
        const pool = cellEntityType === 'teacher' ? (state.teachersList || []) : (state.classesList || []);
        if (!pool.some((x) => x.name === cellEntityName)) {
          cellEntityName = (pool[0] && pool[0].name) || '';
        }
        const ent = pool.find((x) => x.name === cellEntityName) || null;
        const entKey = `${cellEntityType}:${cellEntityName}`;
        const curHiddenArr = (draft.hiddenCells && draft.hiddenCells[entKey]) || [];
        const curHiddenSet = new Set(curHiddenArr);
        const bulkOnlyCfg = Object.assign({}, draft, { hiddenCells: {} });

        const rowsHtml = [];
        if (ent && ent.timetable && Array.isArray(ent.timetable.cells)) {
          sessions.forEach((sess, sIdx) => {
            const sRows = ent.timetable.cells[sIdx] || [];
            sRows.forEach((rowCols, rIdx) => {
              const cellsHtml = cols.map((_, cIdx) => {
                const entries = (rowCols && rowCols[cIdx]) || [];
                if (!entries.length) {
                  return '<td style="padding:5px;border:1px solid #e2e8f0;background:#f8fafc;color:#cbd5e1;text-align:center;font-size:11px;">—</td>';
                }
                const slotKey = `${sIdx}:${rIdx}:${cIdx}`;
                const isIndHidden = curHiddenSet.has(slotKey);
                const isBulkHidden = entries.every((e) => isEntryHiddenByConfig(bulkOnlyCfg, cellEntityType, cellEntityName, sIdx, rIdx, cIdx, e));
                const mainLbl = cellEntityType === 'teacher'
                  ? entries.map((e) => `${(e.students || []).join('/')} - ${e.subject || ''}`).join(' / ')
                  : entries.map((e) => `${e.subject || ''}${e.teachers && e.teachers.length ? ' (' + e.teachers.join(', ') + ')' : ''}`).join(' / ');
                const bg = isIndHidden ? '#f3e8ff' : (isBulkHidden ? '#fef3c7' : '#ffffff');
                const bdClr = isIndHidden ? '1.5px dashed #7c3aed' : '1px solid #cbd5e1';
                const txtDec = (isIndHidden || isBulkHidden) ? 'line-through;opacity:0.65;' : '';
                const tag = isIndHidden
                  ? '<div style="font-size:10px;font-weight:700;color:#6d28d9;margin-top:2px;">🙈 Ẩn lẻ</div>'
                  : (isBulkHidden ? '<div style="font-size:10px;font-weight:700;color:#b45309;margin-top:2px;">⚡ Ẩn quy tắc</div>' : '');
                return `<td class="hp-grid-cell" data-slot-key="${slotKey}" style="padding:5px 6px;border:${bdClr};background:${bg};cursor:pointer;vertical-align:top;font-size:11.5px;transition:background 0.12s;" title="Click để bật/tắt ẩn ô này"><div style="font-weight:700;color:#0f172a;text-decoration:${txtDec}">${escapeHtmlText(mainLbl)}</div>${tag}</td>`;
              }).join('');
              rowsHtml.push(`<tr><td style="padding:4px 6px;border:1px solid #cbd5e1;background:${sIdx === 0 ? '#eff6ff' : '#fff7ed'};font-weight:700;font-size:11px;white-space:nowrap;color:${sIdx === 0 ? '#1d4ed8' : '#c2410c'};">${sIdx === 0 ? 'Sáng' : 'Chiều'} T${rIdx + 1}</td>${cellsHtml}</tr>`);
            });
          });
        }

        body.innerHTML = `
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="display:inline-flex;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;">
              <button type="button" id="btnHpCellTypeClass" style="padding:5px 10px;border:none;font-size:12px;font-weight:700;cursor:pointer;background:${cellEntityType === 'class' ? '#2563eb' : '#fff'};color:${cellEntityType === 'class' ? '#fff' : '#334155'};">🏫 Lớp học</button>
              <button type="button" id="btnHpCellTypeTeacher" style="padding:5px 10px;border:none;font-size:12px;font-weight:700;cursor:pointer;background:${cellEntityType === 'teacher' ? '#2563eb' : '#fff'};color:${cellEntityType === 'teacher' ? '#fff' : '#334155'};">👩‍🏫 Giáo viên</button>
            </div>
            <select id="selHpCellEntity" style="flex:1;min-width:190px;padding:5px 8px;border:1.5px solid #2563eb;border-radius:8px;font-size:12.5px;font-weight:700;">
              ${pool.map((x) => {
                const k = `${cellEntityType}:${x.name}`;
                const cnt = (draft.hiddenCells && draft.hiddenCells[k] && draft.hiddenCells[k].length) || 0;
                const lbl = (x.displayName || x.name) + (cnt > 0 ? ` (🙈 ẩn ${cnt} ô)` : '');
                return `<option value="${escapeHtmlText(x.name)}" ${x.name === cellEntityName ? 'selected' : ''}>${escapeHtmlText(lbl)}</option>`;
              }).join('')}
            </select>
            <button type="button" class="btn btn-sm btn-soft" id="btnHpHideEntMorning" style="font-size:11px;padding:4px 8px;">🙈 Ẩn Sáng</button>
            <button type="button" class="btn btn-sm btn-soft" id="btnHpHideEntAfternoon" style="font-size:11px;padding:4px 8px;">🙈 Ẩn Chiều</button>
            <button type="button" class="btn btn-sm btn-soft" id="btnHpClearEntCells" style="font-size:11px;padding:4px 8px;color:#047857;">↺ Hiện lại hết</button>
          </div>
          <div style="font-size:11.5px;color:#475569;">👉 Click trực tiếp vào từng ô tiết bên dưới để <strong>ẩn / hiện</strong> riêng cho <strong>${escapeHtmlText((ent && (ent.displayName || ent.name)) || '')}</strong>:</div>
          <div style="overflow:auto;border:1px solid #cbd5e1;border-radius:9px;">
            <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
              <thead>
                <tr>
                  <th style="width:72px;padding:6px;background:#1e3a8a;color:#fff;font-size:11.5px;border:1px solid #1e3a8a;">Buổi/Tiết</th>
                  ${cols.map((c) => `<th style="padding:6px;background:#1e3a8a;color:#fff;font-size:11.5px;border:1px solid #1e3a8a;">${escapeHtmlText(c.label)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>${rowsHtml.join('')}</tbody>
            </table>
          </div>
        `;

        body.querySelector('#btnHpCellTypeClass')?.addEventListener('click', () => { cellEntityType = 'class'; renderBody(); });
        body.querySelector('#btnHpCellTypeTeacher')?.addEventListener('click', () => { cellEntityType = 'teacher'; renderBody(); });
        body.querySelector('#selHpCellEntity')?.addEventListener('change', (e) => { cellEntityName = e.target.value; renderBody(); });
        body.querySelectorAll('.hp-grid-cell').forEach((td) => {
          td.addEventListener('click', () => {
            const sk = td.dataset.slotKey;
            if (!sk) return;
            if (!draft.hiddenCells) draft.hiddenCells = {};
            const set = new Set(draft.hiddenCells[entKey] || []);
            if (set.has(sk)) set.delete(sk); else set.add(sk);
            if (set.size > 0) draft.hiddenCells[entKey] = Array.from(set);
            else delete draft.hiddenCells[entKey];
            renderBody();
          });
        });
        const hideWholeSessionForEnt = (targetSessIdx) => {
          if (!ent || !ent.timetable || !ent.timetable.cells || !ent.timetable.cells[targetSessIdx]) return;
          if (!draft.hiddenCells) draft.hiddenCells = {};
          const set = new Set(draft.hiddenCells[entKey] || []);
          ent.timetable.cells[targetSessIdx].forEach((rCols, rIdx) => {
            (rCols || []).forEach((entries, cIdx) => {
              if (Array.isArray(entries) && entries.length > 0) set.add(`${targetSessIdx}:${rIdx}:${cIdx}`);
            });
          });
          if (set.size > 0) draft.hiddenCells[entKey] = Array.from(set);
          renderBody();
        };
        body.querySelector('#btnHpHideEntMorning')?.addEventListener('click', () => hideWholeSessionForEnt(0));
        body.querySelector('#btnHpHideEntAfternoon')?.addEventListener('click', () => hideWholeSessionForEnt(1));
        body.querySelector('#btnHpClearEntCells')?.addEventListener('click', () => {
          if (draft.hiddenCells) delete draft.hiddenCells[entKey];
          renderBody();
        });
      }
    };

    bd.querySelector('#chkHpEnabled').addEventListener('change', (e) => {
      draft.enabled = e.target.checked;
      refreshSummaryPill();
    });
    bd.querySelectorAll('input[name="hpScope"]').forEach((rad) => {
      rad.addEventListener('change', () => {
        if (rad.checked) { draft.scope = rad.value; refreshSummaryPill(); }
      });
    });
    bd.querySelector('#btnHpTabBulk').addEventListener('click', () => { activeTab = 'bulk'; renderBody(); });
    bd.querySelector('#btnHpTabCells').addEventListener('click', () => { activeTab = 'cells'; renderBody(); });
    bd.querySelector('#btnHpClearAll').addEventListener('click', () => {
      Object.assign(draft, createEmptyHidePeriodsConfig());
      const chk = bd.querySelector('#chkHpEnabled');
      if (chk) chk.checked = true;
      bd.querySelectorAll('input[name="hpScope"]').forEach((r) => { r.checked = r.value === 'both'; });
      renderBody();
    });
    bd.querySelector('#btnSaveHidePeriods').addEventListener('click', () => {
      saveHidePeriodsConfig(draft);
      updateHidePeriodsBadges();
      renderCurrentPreview();
      if (typeof renderSideSettingsPreview === 'function') renderSideSettingsPreview(false);
      if (window.SenderAssistant && typeof window.SenderAssistant.refreshActiveView === 'function') {
        window.SenderAssistant.refreshActiveView();
      }
      const sum = computeHidePeriodsSummary(draft);
      closeHp();
      showToast(sum.enabled && sum.hiddenSlots > 0
        ? `🙈 Đã áp dụng ẩn ${sum.hiddenSlots} tiết khi Xem / Xuất / Gửi (dữ liệu gốc vẫn giữ nguyên)!`
        : '👁️ Đã tắt ẩn tiết — hiển thị đầy đủ 100% TKB!');
    });

    renderBody();
  }

  window.TkbHidePeriodsFilter = {
    getConfig: getHidePeriodsConfig,
    applyToTimetable: getOutputTimetable,
    getSummary: computeHidePeriodsSummary,
    openModal: openHidePeriodsModal,
    updateBadges: updateHidePeriodsBadges
  };

  document.addEventListener('DOMContentLoaded', async () => {
    const chkSubOv = document.getElementById('chkQuickApplySubOverlay');
    if (chkSubOv) {
      chkSubOv.checked = isTab2ApplySubOverlayOn();
      chkSubOv.addEventListener('change', () => {
        setTab2ApplySubOverlayOn(chkSubOv.checked);
        syncQuickApplySubToggleUI();
        renderEntitySidebar();
        renderCurrentPreview();
        showToast(chkSubOv.checked
          ? '🔄 Đã bật ghép Dạy thay / Học bù (Tab 5) lên TKB khi Xem / Xuất / Gửi!'
          : '📋 Đã tắt ghép Tab 5 — đang hiển thị TKB gốc sạch.');
      });
    }
    const _readyTimer = setTimeout(() => document.body.classList.add('app-ready'), 350);
    cacheDom();
    syncSettingsToInputs();
    bindEvents();
    updateWorkspaceVisibilityUI();
    updateMergedEditorButtonBadge();
    populateFreeTeacherFilters();
    if (els.freeTeachersSection && els.freeTeachersSection.style.display !== 'none') {
      renderFreeTeachers();
      if (typeof populateGroupFreeFilters === 'function') populateGroupFreeFilters();
      if (typeof renderGroupFreeResult === 'function') renderGroupFreeResult();
    }
    populateDutyFilters();
    if (typeof populateLiveTeachFilters === 'function') populateLiveTeachFilters();
    if (els.auditDutySection && els.auditDutySection.style.display !== 'none') {
      renderDutyTable();
      if (typeof renderLiveTeachingNow === 'function') renderLiveTeachingNow();
      renderAuditReport();
      if (typeof renderTeachingLoadTable === 'function') renderTeachingLoadTable();
      if (typeof populateLbgTeacherSelect === 'function') populateLbgTeacherSelect();
      if (typeof populateRoomFilters === 'function') populateRoomFilters();
      if (typeof renderRoomLookup === 'function') renderRoomLookup();
      if (typeof renderWeeklyDutyTable === 'function') renderWeeklyDutyTable();
      if (typeof renderDailyLoadDistTable === 'function') renderDailyLoadDistTable();
      if (typeof renderSubBalanceTable === 'function') renderSubBalanceTable();
    }
    if (els.substituteSection && els.substituteSection.style.display !== 'none' && window.TKBBridge && state.fetData) {
      window.TKBBridge.syncFetToSubstitute({ silent: true, activate: true, goToBoard: false });
    }
    if (els.proctoringSection && els.proctoringSection.style.display !== 'none' && window.ProctoringManager) {
      window.ProctoringManager.refresh();
    }
    const scInline = document.getElementById('sendCenterModal');
    if (scInline && scInline.classList.contains('visible') && window.SenderAssistant && typeof window.SenderAssistant.openModal === 'function') {
      const curMainTab = document.querySelector('.main-nav-tab.active')?.dataset.mainTab;
      if (curMainTab === 'zalo' || curMainTab === 'email' || curMainTab === 'directory') {
        const targetScTab = curMainTab === 'zalo' ? 'send' : curMainTab;
        window.SenderAssistant.openModal(targetScTab, false, true);
      }
    }
    if (window.SenderAssistant) {
      window.SenderAssistant.init(() => ({
        hasData: Boolean(state.fetData),
        classesList: state.classesList,
        teachersList: state.teachersList,
        gridSpec: state.gridSpec,
        settings: state.settings,
        buildPngFilename,
        buildMasterTkbExcelBlob,
        buildDeptTkbExcelBlob,
        getTeacherSubjectsSet,
        showToast
      }));
    }
    window.showAppToast = showToast;
    window.showAppDialog = function (opts) {
      const o = typeof opts === 'string' ? { message: opts } : (opts || {});
      const modal = document.getElementById('appDialogModal');
      const cardEl = document.getElementById('appDialogCard');
      const head = document.getElementById('appDialogHead');
      const iconEl = document.getElementById('appDialogIcon');
      const titleEl = document.getElementById('appDialogTitle');
      const bodyEl = document.getElementById('appDialogBody');
      const okBtn = document.getElementById('appDialogOkBtn');
      const cancelBtn = document.getElementById('appDialogCancelBtn');
      if (!modal || !bodyEl || !okBtn || !cancelBtn) {
        return Promise.resolve(o.isConfirm ? window.confirm(o.message || '') : true);
      }
      const tone = o.tone || (o.isConfirm ? 'warn' : 'info');
      if (cardEl) {
        cardEl.classList.remove('is-warn', 'is-danger');
        if (tone === 'warn') cardEl.classList.add('is-warn');
        else if (tone === 'danger') cardEl.classList.add('is-danger');
      }
      if (head) {
        head.classList.remove('is-warn', 'is-danger');
        if (tone === 'warn') head.classList.add('is-warn');
        else if (tone === 'danger') head.classList.add('is-danger');
      }
      if (iconEl) iconEl.textContent = o.icon || (tone === 'warn' ? '⚠️' : tone === 'danger' ? (o.isConfirm ? '🗑️' : '❌') : 'ℹ️');
      if (titleEl) titleEl.textContent = o.title || (o.isConfirm ? 'Xác nhận thao tác' : (tone === 'danger' ? 'Thông báo lỗi' : tone === 'warn' ? 'Lưu ý' : 'Thông báo'));
      bodyEl.textContent = String(o.message || '');
      okBtn.textContent = o.okText || (o.isConfirm ? '✓ Đồng ý' : 'Đã hiểu');
      okBtn.style.background = tone === 'danger' ? '#dc2626' : (tone === 'warn' ? '#d97706' : '#2563eb');
      okBtn.style.borderColor = okBtn.style.background;
      cancelBtn.textContent = o.cancelText || 'Hủy';
      cancelBtn.style.display = o.isConfirm ? 'inline-flex' : 'none';
      modal.style.display = 'flex';
      return new Promise((resolve) => {
        const cleanup = (val) => {
          modal.style.display = 'none';
          okBtn.removeEventListener('click', onOk);
          cancelBtn.removeEventListener('click', onCancel);
          document.removeEventListener('keydown', onKey);
          resolve(val);
        };
        const onOk = () => cleanup(true);
        const onCancel = () => cleanup(false);
        const onKey = (e) => {
          if (e.key === 'Escape') cleanup(false);
          else if (e.key === 'Enter') { e.preventDefault(); cleanup(true); }
        };
        okBtn.addEventListener('click', onOk);
        cancelBtn.addEventListener('click', onCancel);
        document.addEventListener('keydown', onKey);
        setTimeout(() => okBtn.focus(), 20);
      });
    };
    window.showAppConfirm = (opts) => window.showAppDialog(Object.assign(typeof opts === 'string' ? { message: opts } : (opts || {}), { isConfirm: true }));
    window.showAppPrompt = (opts) => {
      const o = typeof opts === 'string' ? { message: opts } : (opts || {});
      return new Promise((resolve) => {
        const old = document.getElementById('appPromptModalOverlay');
        if (old) old.remove();
        const overlay = document.createElement('div');
        overlay.id = 'appPromptModalOverlay';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:10090;background:rgba(15,23,42,0.52);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;';
        const initVal = o.defaultValue != null ? String(o.defaultValue) : '';
        overlay.innerHTML = `
          <div style="background:#fff;border-radius:14px;width:min(460px,94vw);overflow:hidden;box-shadow:0 22px 55px rgba(15,23,42,0.34);border:1px solid #cbd5e1;">
            <div style="padding:12px 16px;background:linear-gradient(90deg,#1e3a8a,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <strong style="font-size:14.5px;display:inline-flex;align-items:center;gap:7px;"><span>${escapeHtmlText(o.icon || '✏️')}</span><span>${escapeHtmlText(o.title || 'Nhập thông tin')}</span></strong>
              <button type="button" id="appPromptCloseBtn" style="background:rgba(255,255,255,0.2);border:none;color:#fff;border-radius:6px;padding:2px 9px;cursor:pointer;font-weight:700;">✕</button>
            </div>
            <div style="padding:14px 16px;display:flex;flex-direction:column;gap:8px;">
              ${o.message ? `<div style="font-size:13px;color:#334155;line-height:1.45;">${escapeHtmlText(o.message)}</div>` : ''}
              <input type="${escapeHtmlText(o.inputType || 'text')}" id="appPromptInput" value="${escapeHtmlText(initVal)}" placeholder="${escapeHtmlText(o.placeholder || '')}" style="width:100%;box-sizing:border-box;padding:9px 11px;font-size:13.5px;border:1.5px solid #93c5fd;border-radius:9px;outline:none;color:#0f172a;background:#f8fafc;" />
              <div id="appPromptErr" style="display:none;font-size:11.5px;color:#b91c1c;font-weight:700;"></div>
            </div>
            <div style="padding:10px 16px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;">
              <button type="button" id="appPromptCancelBtn" class="btn btn-sm btn-soft" style="font-weight:700;padding:6px 14px;">${escapeHtmlText(o.cancelText || 'Hủy')}</button>
              <button type="button" id="appPromptOkBtn" class="btn btn-sm btn-primary" style="font-weight:700;padding:6px 16px;background:#2563eb;border-color:#2563eb;">${escapeHtmlText(o.okText || '✓ Lưu')}</button>
            </div>
          </div>
        `;
        document.body.appendChild(overlay);
        const inp = overlay.querySelector('#appPromptInput');
        const errEl = overlay.querySelector('#appPromptErr');
        const finish = (val) => {
          document.removeEventListener('keydown', onKey);
          overlay.remove();
          resolve(val);
        };
        const submit = () => {
          const val = inp ? inp.value : '';
          if (o.required && !val.trim()) {
            if (errEl) {
              errEl.textContent = o.requiredMsg || 'Vui lòng nhập nội dung!';
              errEl.style.display = 'block';
            }
            if (inp) inp.focus();
            return;
          }
          finish(val);
        };
        const onKey = (e) => {
          if (e.key === 'Escape') { e.preventDefault(); finish(null); }
          else if (e.key === 'Enter') { e.preventDefault(); submit(); }
        };
        overlay.querySelector('#appPromptOkBtn')?.addEventListener('click', submit);
        overlay.querySelector('#appPromptCancelBtn')?.addEventListener('click', () => finish(null));
        overlay.querySelector('#appPromptCloseBtn')?.addEventListener('click', () => finish(null));
        document.addEventListener('keydown', onKey);
        if (inp) {
          inp.addEventListener('input', () => { if (errEl) errEl.style.display = 'none'; });
          setTimeout(() => { inp.focus(); inp.select(); }, 20);
        }
      });
    };
    window.showAppAlert = (msg, title, tone) => {
      const text = String(msg == null ? '' : msg);
      let resolvedTone = tone;
      if (!resolvedTone) {
        if (/lỗi|không thể|thất bại|không hợp lệ|vượt quá|thiếu /i.test(text)) resolvedTone = 'danger';
        else if (/chưa|vui lòng|cảnh báo|không có|chỉ hoạt động/i.test(text)) resolvedTone = 'warn';
        else resolvedTone = 'info';
      }
      const defaultTitle = resolvedTone === 'danger' ? 'Thông báo lỗi' : (resolvedTone === 'warn' ? 'Lưu ý' : 'Thông báo');
      return window.showAppDialog({ message: text, title: title || defaultTitle, tone: resolvedTone, isConfirm: false });
    };
    window.alert = (msg) => { window.showAppAlert(msg); };
    window.__TKB_APP_BRIDGE__ = {
      getState: () => state,
      activateSavedSession: (id) => activateSavedSession(id, false),
      openTkbFilePicker: () => { if (els.fileInput) els.fileInput.click(); },
      openQuickLoadTkbModal,
      openQuickSearch: openGlobalQuickSearchModal,
      refreshQuickNotesBadge: updateQuickNotesBadge,
      openEntityInTkb: (entityType, rawName) => {
        const type = entityType === 'teacher' ? 'teacher' : 'class';
        const pool = type === 'teacher' ? (state.teachersList || []) : (state.classesList || []);
        if (!pool.length) return false;
        const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
        const q = norm(rawName);
        let hit = pool.find((x) => x.name === rawName || x.displayName === rawName);
        if (!hit && q) hit = pool.find((x) => norm(x.name) === q || norm(x.displayName) === q);
        if (!hit && q && q.length >= 2) hit = pool.find((x) => norm(x.displayName).includes(q) || norm(x.name).includes(q));
        if (!hit) return false;
        state.activeTab = type;
        state.selectedType = type;
        state.selectedName = hit.name;
        renderEntitySidebar();
        renderCurrentPreview();
        const exportBtn = document.querySelector('.main-nav-tab[data-main-tab="export"]');
        if (exportBtn) exportBtn.click();
        if (window.MobilePWA && typeof window.MobilePWA.syncBottomNavActive === 'function') {
          window.MobilePWA.syncBottomNavActive('export');
        }
        window.scrollTo(0, 0);
        return true;
      },
      openDutySlot: (dayIdx, sessIdx, periodIdx) => {
        const auditBtn = document.querySelector('.main-nav-tab[data-main-tab="audit"]');
        if (auditBtn) auditBtn.click();
        const dutySubBtn = document.querySelector('.free-subtab-btn[data-audit-subtab="duty"]');
        if (dutySubBtn) dutySubBtn.click();
        if (window.MobilePWA && typeof window.MobilePWA.syncBottomNavActive === 'function') {
          window.MobilePWA.syncBottomNavActive('audit');
        }
        if (dayIdx == null || sessIdx == null || periodIdx == null) {
          if (els.chkDutyRealtime) els.chkDutyRealtime.checked = true;
          selectDutyByCurrentClock({ silent: true, forceRender: true });
        } else {
          if (els.chkDutyRealtime) els.chkDutyRealtime.checked = false;
          if (els.selDutyDay) els.selDutyDay.value = String(dayIdx);
          if (els.selDutySession) els.selDutySession.value = String(sessIdx);
          updateDutyPeriodOptions(String(periodIdx));
          renderDutyTable();
        }
        window.scrollTo(0, 0);
        return true;
      },
      afterDirectEdit: async () => {
        rebuildAllSchedules(true, { preserveMainTab: true });
        if (window.TKBBridge && state.fetData) {
          const sf = document.getElementById('substituteFrame');
          if (sf && sf.getAttribute('src')) {
            window.TKBBridge.syncFetToSubstitute({ silent: true, activate: true, goToBoard: false });
          }
        }
        if (window.SessionStore && state.fetData) {
          try {
            const payload = state.rawFetXml
              ? { xmlString: state.rawFetXml }
              : { serializedFetData: window.SessionStore.serializeFetData(state.fetData) };
            const now = Date.now();
            if (state.activeSessionId) {
              const existing = await window.SessionStore.getSession(state.activeSessionId);
              if (existing) {
                if (state.rawFetXml && existing.payload && existing.payload.auxXmlString) {
                  payload.auxXmlString = existing.payload.auxXmlString;
                }
                existing.sourceKind = state.rawFetXml ? 'fet' : (existing.sourceKind || 'excel');
                existing.classCount = state.classesList.length;
                existing.teacherCount = state.teachersList.length;
                existing.updatedAt = now;
                existing.payload = payload;
                await window.SessionStore.saveSession(existing);
              } else {
                await saveNewSessionRecord(state.rawFetXml ? 'fet' : 'excel', state.loadedFileName || 'TKB.fet', payload);
              }
            } else {
              await saveNewSessionRecord(state.rawFetXml ? 'fet' : 'excel', state.loadedFileName || 'TKB.fet', payload);
            }
            if (window.ProctoringManager && typeof window.ProctoringManager.invalidateSessionCache === 'function') {
              window.ProctoringManager.invalidateSessionCache(state.activeSessionId || '');
            }
            await refreshSessionsUI();
          } catch (_) {}
        } else if (window.ProctoringManager && typeof window.ProctoringManager.invalidateSessionCache === 'function') {
          window.ProctoringManager.invalidateSessionCache('');
        }
        updateGlobalTkbBanner();
      },
      getResolver: () => (state.fetData && window.FETParser)
        ? window.FETParser.createNameResolver(state.fetData, {
            useLongNames: state.settings.useLongNames,
            useFetLongNames: state.settings.useFetLongNames,
            customTeachers: state.nameMaps.teachers,
            customSubjects: state.nameMaps.subjects,
            customClasses: state.nameMaps.classes
          })
        : { teacher: (x) => x, subject: (x) => x, student: (x) => x }
    };
    if (els.btnSyncFetToSub) {
      els.btnSyncFetToSub.addEventListener('click', () => {
        if (!window.TKBBridge) return;
        const r = window.TKBBridge.syncFetToSubstitute({ activate: true, goToBoard: true });
        if (r && r.ok) showToast(`✓ Đã đồng bộ ${r.classes} lớp sang Phân công Dạy thay!`);
        else showToast((r && r.reason) || 'Chưa có TKB để đồng bộ.');
      });
    }
    if (els.btnSyncContactsTwoWay) {
      els.btnSyncContactsTwoWay.addEventListener('click', () => {
        if (window.TKBBridge) window.TKBBridge.syncContactsTwoWay({ silent: false });
      });
    }
    const subFrame = document.getElementById('substituteFrame');
    if (subFrame) {
      subFrame.addEventListener('load', () => {
        if (window.TKBBridge && state.fetData) {
          window.TKBBridge.syncFetToSubstitute({ silent: true, activate: true, goToBoard: true });
          if (window.__tkbTabPerf) {
            window.__tkbTabPerf.lastSubSyncFet = state.fetData;
            window.__tkbTabPerf.lastSubSyncRev = window.__tkbTabPerf.rev;
          }
        }
      });
      // Nạp ngầm sẵn Tab Dạy thay khi máy rảnh (~1.2s sau khi mở app) để khi bấm sang Dạy thay bật ra tức thì 0ms, không còn khung trắng delay (v479)
      const prewarmSubFrame = () => {
        if (!subFrame.getAttribute('src') && subFrame.dataset && subFrame.dataset.src) {
          subFrame.setAttribute('src', subFrame.dataset.src);
        }
      };
      setTimeout(() => {
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(prewarmSubFrame, { timeout: 1500 });
        } else {
          prewarmSubFrame();
        }
      }, 1100);
    }
    const openDirectEdHandler = () => {
      if (window.TkbDirectEditor && typeof window.TkbDirectEditor.open === 'function') {
        window.TkbDirectEditor.open();
      }
    };
    const btnDirectEd = document.getElementById('btnOpenTkbDirectEditor');
    if (btnDirectEd) btnDirectEd.addEventListener('click', openDirectEdHandler);
    const btnGlobalDirectEd = document.getElementById('btnGlobalOpenDirectEditor');
    if (btnGlobalDirectEd) btnGlobalDirectEd.addEventListener('click', openDirectEdHandler);
    const btnHidePer = document.getElementById('btnOpenHidePeriodsModal');
    if (btnHidePer) btnHidePer.addEventListener('click', () => openHidePeriodsModal());
    const btnSenderHidePer = document.getElementById('btnSenderHidePeriods');
    if (btnSenderHidePer) btnSenderHidePer.addEventListener('click', () => openHidePeriodsModal());
    const btnGlobalResume = document.getElementById('btnGlobalResumeLastTkb');
    if (btnGlobalResume) {
      btnGlobalResume.addEventListener('click', async () => {
        const targetId = btnGlobalResume.dataset.sessionId
          || (window.SessionStore && window.SessionStore.getActiveSessionId ? window.SessionStore.getActiveSessionId() : '');
        if (!targetId) {
          openQuickLoadTkbModal();
          return;
        }
        btnGlobalResume.disabled = true;
        const origText = btnGlobalResume.textContent;
        btnGlobalResume.textContent = '⏳ Đang nạp...';
        try {
          await activateSavedSession(targetId, false, { preserveMainTab: true });
        } finally {
          btnGlobalResume.disabled = false;
          btnGlobalResume.textContent = origText;
        }
      });
    }
    const inpHeroSessSearch = document.getElementById('inpHeroSessionSearch');
    if (inpHeroSessSearch) {
      const unlockHeroSearch = () => {
        if (inpHeroSessSearch.hasAttribute('readonly')) inpHeroSessSearch.removeAttribute('readonly');
      };
      inpHeroSessSearch.addEventListener('pointerdown', unlockHeroSearch);
      inpHeroSessSearch.addEventListener('focus', unlockHeroSearch);
      inpHeroSessSearch.addEventListener('keydown', () => {
        inpHeroSessSearch.dataset.userTyped = '1';
      });
      inpHeroSessSearch.addEventListener('blur', () => {
        if (!String(inpHeroSessSearch.value || '').trim()) {
          inpHeroSessSearch.dataset.userTyped = '0';
          inpHeroSessSearch.setAttribute('readonly', 'readonly');
        }
      });
      const scrubBrowserAutofill = () => {
        const v = String(inpHeroSessSearch.value || '').trim();
        if (v && inpHeroSessSearch.dataset.userTyped !== '1' && /^https?:\/\//i.test(v)) {
          inpHeroSessSearch.value = '';
          if (els.heroSessionsList && Array.isArray(state.savedSessions)) {
            renderSessionRowsInto(els.heroSessionsList, getFilteredHeroSessions(state.savedSessions));
          }
        }
      };
      inpHeroSessSearch.addEventListener('input', () => {
        const v = String(inpHeroSessSearch.value || '').trim();
        if (v && inpHeroSessSearch.dataset.userTyped !== '1' && /^https?:\/\//i.test(v)) {
          inpHeroSessSearch.value = '';
        }
        if (els.heroSessionsList) {
          renderSessionRowsInto(els.heroSessionsList, getFilteredHeroSessions(state.savedSessions || []));
        }
      });
      [0, 350, 1000].forEach((ms) => setTimeout(scrubBrowserAutofill, ms));
    }
    const btnGlobalSwitchTkb = document.getElementById('btnGlobalSwitchTkb');
    if (btnGlobalSwitchTkb) {
      btnGlobalSwitchTkb.addEventListener('click', () => openQuickLoadTkbModal());
    }
    const btnGlobalLoadNewTkb = document.getElementById('btnGlobalLoadNewTkb');
    if (btnGlobalLoadNewTkb) {
      btnGlobalLoadNewTkb.addEventListener('click', () => {
        if (els.fileInput) els.fileInput.click();
      });
    }
    updateGlobalTkbBanner();
    // Khởi động mặc định vào tab Hôm nay trên PC (> 900px) trước lần vẽ đầu tiên (không chớp Nạp TKB)
    if (window.innerWidth > 900) {
      const pcTodayInit = document.getElementById('pcTodaySection');
      if (pcTodayInit) {
        els.heroLanding.style.display = 'none';
        els.workspace.classList.remove('active');
        pcTodayInit.style.display = 'block';
        setActiveMainNavTab('today');
      }
    }
    clearTimeout(_readyTimer);
    document.body.classList.add('app-ready');
    if (window.SessionStore) {
      refreshSessionsUI().then(async () => {
        const sessions = Array.isArray(state.savedSessions) ? state.savedSessions : [];
        if (!sessions.length) {
          if (window.innerWidth > 900 && document.querySelector('.main-nav-tab.active')?.dataset.mainTab === 'today') {
            const dataBtn = document.querySelector('.main-nav-tab[data-main-tab="data"]');
            if (dataBtn) dataBtn.click();
          }
          return;
        }
        if (window.innerWidth > 900 && !state.fetData) {
          const pickId = (window.TodaySummary && typeof window.TodaySummary.pickInitialSessionId === 'function'
            ? window.TodaySummary.pickInitialSessionId(sessions)
            : '')
            || (window.SessionStore.getActiveSessionId ? window.SessionStore.getActiveSessionId() : '')
            || (sessions[0] && sessions[0].id);
          if (pickId) {
            await activateSavedSession(pickId, false, { preserveMainTab: true, silent: true });
            if (window.TodaySummary && typeof window.TodaySummary.refreshHomeCard === 'function') {
              window.TodaySummary.refreshHomeCard();
            }
          }
        }
      }).catch(() => {});
    }
  });

  // Đóng popup trên cùng khi nhấn phím ESC (không cho tự tắt khi click vùng tối bên ngoài)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const isVis = (el) => {
      if (!el || !document.body.contains(el)) return false;
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const isOverlayCandidate = (el) => {
      if (el.id === 'sendCenterModal' && el.classList.contains('inline-tab-mode')) return false;
      if (el.classList.contains('modal-backdrop') && (el.classList.contains('visible') || el.classList.contains('open'))) return true;
      if (el.classList.contains('mp-backdrop') && el.classList.contains('open')) return true;
      if (el.classList.contains('pmv-backdrop') && el.classList.contains('open')) return true;
      if (el.classList.contains('cloud-sync-backdrop') && el.classList.contains('open')) return true;
      if (el.getAttribute('role') === 'dialog' && isVis(el)) {
        const cs = window.getComputedStyle(el);
        return cs.position === 'fixed';
      }
      const cs = window.getComputedStyle(el);
      if (cs.position === 'fixed' && (parseInt(cs.zIndex, 10) || 0) >= 1000 && el.parentElement === document.body) {
        const r = el.getBoundingClientRect();
        if (r.width >= window.innerWidth * 0.85 && r.height >= window.innerHeight * 0.85) return true;
      }
      return false;
    };
    const cands = [];
    Array.from(document.body.children).forEach((el) => {
      if (isVis(el) && isOverlayCandidate(el)) {
        const z = parseInt(window.getComputedStyle(el).zIndex, 10) || 0;
        cands.push({ el, z });
      }
    });
    if (!cands.length) return;
    cands.sort((a, b) => a.z - b.z);
    const topEl = cands[cands.length - 1].el;
    const closeSel = '.modal-close, [data-close-modal], [id*="Close"], [id*="close"], [aria-label*="Đóng" i], [aria-label*="Close" i]';
    const closeBtn = Array.from(topEl.querySelectorAll(closeSel)).find((b) => {
      if (!isVis(b) || b.tagName !== 'BUTTON') return false;
      const t = (b.textContent || '').trim();
      const id = (b.id || '').toLowerCase();
      return t === '×' || t === '✕' || t === 'X' || b.matches('.modal-close, [data-close-modal]') || id.includes('close');
    });
    if (closeBtn) {
      e.preventDefault();
      closeBtn.click();
    } else if (topEl.classList.contains('modal-backdrop') || topEl.classList.contains('open') || topEl.classList.contains('visible')) {
      e.preventDefault();
      topEl.classList.remove('visible', 'open');
    }
  });

  // Menu xổ xuống phẳng kiểu Microsoft 365 cho #selActiveSession trên PC
  function initOfficeSessionDropdown() {
    if (document.body.classList.contains('is-mobile-ui')) return;
    const wrap = document.getElementById('sessTopbarWrap');
    const sel = document.getElementById('selActiveSession');
    if (!wrap || !sel || wrap.classList.contains('has-office-dd')) return;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.id = 'btnOfficeSessionTrigger';
    trigger.className = 'sess-office-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<span class="sess-office-trigger-txt"></span><svg class="sess-office-trigger-ico" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>';

    const pop = document.createElement('div');
    pop.id = 'officeSessionPopover';
    pop.className = 'sess-office-popover';
    pop.setAttribute('role', 'listbox');

    wrap.classList.add('has-office-dd');
    wrap.appendChild(trigger);
    document.body.appendChild(pop);

    const txtEl = trigger.querySelector('.sess-office-trigger-txt');

    const syncLabel = () => {
      const opt = sel.options[sel.selectedIndex];
      const lbl = opt ? (opt.textContent || '').trim() : 'Chọn phiên TKB';
      txtEl.textContent = lbl;
      trigger.title = lbl;
    };

    const renderList = () => {
      pop.innerHTML = '';
      Array.from(sel.options).forEach((opt) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'sess-office-item' + (opt.value === sel.value ? ' is-selected' : '');
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', opt.value === sel.value ? 'true' : 'false');
        const span = document.createElement('span');
        span.textContent = opt.textContent || '';
        span.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;';
        const chk = document.createElement('span');
        chk.className = 'sess-office-item-check';
        chk.textContent = '✓';
        item.appendChild(span);
        item.appendChild(chk);
        item.addEventListener('click', (ev) => {
          ev.stopPropagation();
          closePop();
          if (sel.value !== opt.value) {
            sel.value = opt.value;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
          }
          syncLabel();
        });
        pop.appendChild(item);
      });
    };

    const positionPop = () => {
      const r = trigger.getBoundingClientRect();
      const w = Math.max(240, Math.min(440, r.width));
      let left = r.left + (r.width - w) / 2;
      if (left < 8) left = 8;
      if (left + w > window.innerWidth - 8) left = window.innerWidth - w - 8;
      pop.style.width = `${Math.round(w)}px`;
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(r.bottom + 4)}px`;
    };

    const closePop = () => {
      pop.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
    };

    const openPop = () => {
      renderList();
      positionPop();
      pop.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');
    };

    trigger.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (pop.classList.contains('open')) closePop();
      else openPop();
    });

    sel.addEventListener('change', syncLabel);
    new MutationObserver(syncLabel).observe(sel, { childList: true, subtree: true, characterData: true });
    document.addEventListener('click', (ev) => {
      if (pop.classList.contains('open') && !pop.contains(ev.target) && !trigger.contains(ev.target)) {
        closePop();
      }
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && pop.classList.contains('open')) {
        ev.preventDefault();
        closePop();
      }
    });
    window.addEventListener('resize', () => {
      if (pop.classList.contains('open')) positionPop();
    });
    syncLabel();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initOfficeSessionDropdown);
  } else {
    initOfficeSessionDropdown();
  }

  // Nút tắt "🛡️ Kiểm tra TKB" ở trang Nạp TKB
  document.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('#btnHeroQuickAudit') : null;
    if (!btn) return;
    const auditMain = document.querySelector('.main-nav-tab[data-main-tab="audit"]');
    if (auditMain) auditMain.click();
    setTimeout(() => {
      document.querySelector('.free-subtab-btn[data-audit-subtab="audit"]')?.click();
    }, 40);
  });

  // Hiển thị inline panel "🔀 Đổi tiết 1–1" bên phải tab Dạy thay (tái sử dụng #auditCardSwap11)
  (function initSwap11Inline() {
    let overlay = null;
    let homePlaceholder = null;
    const getCard = () => document.getElementById('auditCardSwap11');

    const syncInlineRect = () => {
      if (!overlay || overlay.style.display === 'none') return;
      const sf = document.getElementById('substituteFrame');
      if (!sf) return;
      const sfRect = sf.getBoundingClientRect();
      let leftEdge = sfRect.left + 216;
      try {
        const hdr = sf.contentDocument && sf.contentDocument.querySelector('header');
        if (hdr) leftEdge = sfRect.left + hdr.getBoundingClientRect().right;
      } catch (_) {}
      overlay.style.left = `${Math.round(leftEdge)}px`;
      overlay.style.top = `${Math.round(sfRect.top)}px`;
      overlay.style.width = `${Math.max(200, Math.round(sfRect.right - leftEdge))}px`;
      overlay.style.height = `${Math.max(200, Math.round(sfRect.height))}px`;
    };

    const ensureOverlay = () => {
      if (overlay) return overlay;
      overlay = document.createElement('div');
      overlay.id = 'swap11InlineOverlay';
      overlay.style.cssText = 'position:fixed;display:none;overflow-y:auto;padding:12px 14px;background:#f8fafc;z-index:35;box-sizing:border-box;border-left:1px solid #d8e3f0;';
      document.body.appendChild(overlay);
      window.addEventListener('resize', syncInlineRect);
      return overlay;
    };

    const closeIfInline = () => {
      const card = getCard();
      if (card && homePlaceholder && homePlaceholder.parentNode && overlay && overlay.contains(card)) {
        homePlaceholder.parentNode.insertBefore(card, homePlaceholder.nextSibling);
      }
      if (overlay) overlay.style.display = 'none';
    };

    const openInline = () => {
      const card = getCard();
      if (!card) return;
      if (!homePlaceholder) {
        homePlaceholder = document.createComment('auditCardSwap11-home');
        if (card.parentNode) card.parentNode.insertBefore(homePlaceholder, card);
      }
      const ov = ensureOverlay();
      if (!ov.contains(card)) ov.appendChild(card);
      ov.style.display = 'block';
      syncInlineRect();
      try {
        if (typeof populateSwap11Filters === 'function') populateSwap11Filters();
      } catch (_) {}
    };

    window.Swap11Inline = { openInline, closeIfInline, syncInlineRect };
  })();
})();
