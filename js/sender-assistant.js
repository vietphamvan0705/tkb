/**
 * Contact Directory, Quick Zalo Assistant & Batch Email Sender (via Google Apps Script)
 * Works seamlessly with FET Timetable Studio.
 */
(function (global) {
  'use strict';

  const CONTACTS_STORAGE_KEY = 'fet_img_exporter_contacts_v1';
  const SENDER_CFG_STORAGE_KEY = 'fet_img_exporter_sender_cfg_v1';

  const DEFAULT_SENDER_CFG = {
    gasUrl: '',
    senderName: 'Ban Giám hiệu Nhà trường',
    emailSubjectTpl: 'Thời khóa biểu {loai} {ten} - {ngayapdung}',
    emailBodyTpl:
      'Kính gửi {kinhgui},\n\nNhà trường gửi Thời khóa biểu{ngayapdung}.\nTổng số tiết trong tuần: {tongtiet} tiết.\n\nTrân trọng!',
    emailAttachImage: true,
    emailAttachExcel: false,
    emailAttachPdf: false,
    emailCc: '',
    emailBcc: '',
    emailDelayMs: '200',
    emailSendMode: 'smtp',
    smtpPreset: 'gmail',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    smtpSsl: true,
    smtpEmail: '',
    smtpPassword: '',
    saveSmtpPassword: true,
    emailInlineImage: true
  };

  const GAS_SOURCE_CODE = `function doGet(e) {
  return jsonResponse({
    ok: true,
    service: 'FET Timetable Studio Email Relay',
    remainingDailyQuota: MailApp.getRemainingDailyQuota()
  });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Không nhận được dữ liệu POST.' });
    }
    var payload = JSON.parse(e.postData.contents);
    var action = payload.action || 'sendEmail';

    if (action === 'ping') {
      return jsonResponse({
        ok: true,
        message: 'Kết nối thành công!',
        remainingDailyQuota: MailApp.getRemainingDailyQuota()
      });
    }

    if (action === 'sendEmail') {
      var to = String(payload.to || '').trim();
      var subject = String(payload.subject || 'Thời khóa biểu').trim();
      var body = String(payload.body || '').trim();
      var senderName = String(payload.senderName || '').trim();
      var filename = String(payload.filename || 'Thoi_Khoa_Bieu.png').trim();
      var imageBase64 = String(payload.imageBase64 || '').trim();
      var extraAtts = Array.isArray(payload.attachments) ? payload.attachments : [];

      if (!to) return jsonResponse({ ok: false, error: 'Thiếu email người nhận.' });
      if (!imageBase64 && extraAtts.length === 0) return jsonResponse({ ok: false, error: 'Thiếu tệp đính kèm.' });

      var blobs = [];
      var fileNamesList = [];
      if (imageBase64) {
        var cleanBase64 = imageBase64.replace(/^data:image\\/[a-zA-Z0-9+.-]+;base64,/, '');
        var bytes = Utilities.base64Decode(cleanBase64);
        blobs.push(Utilities.newBlob(bytes, 'image/png', filename));
        fileNamesList.push(filename);
      }
      for (var i = 0; i < extraAtts.length; i++) {
        var att = extraAtts[i];
        if (!att || !att.base64) continue;
        var aBytes = Utilities.base64Decode(String(att.base64));
        var aMime = String(att.mimeType || 'application/octet-stream');
        var aName = String(att.filename || ('TKB_' + (i + 1)));
        blobs.push(Utilities.newBlob(aBytes, aMime, aName));
        fileNamesList.push(aName);
      }

      var htmlBody =
        '<div style="font-family: Arial, Helvetica, sans-serif; font-size: 14px; color: #1e293b; line-height: 1.6;">' +
        escapeHtml(body).replace(/\\r?\\n/g, '<br>') +
        '<hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0;">' +
        '<div style="font-size:12px;color:#64748b;">Tệp Thời khóa biểu đính kèm: <strong>' +
        escapeHtml(fileNamesList.join(', ')) + '</strong>.</div></div>';

      var mailOptions = { to: to, subject: subject, body: body, htmlBody: htmlBody, attachments: blobs };
      if (payload.cc) mailOptions.cc = String(payload.cc).trim();
      if (payload.bcc) mailOptions.bcc = String(payload.bcc).trim();
      if (senderName) mailOptions.name = senderName;
      MailApp.sendEmail(mailOptions);

      return jsonResponse({ ok: true, sentTo: to, remainingDailyQuota: MailApp.getRemainingDailyQuota() });
    }
    return jsonResponse({ ok: false, error: 'Action không hợp lệ.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}`;

  const modState = {
    contacts: loadContacts(),
    cfg: loadSenderCfg(),
    activeModalTab: 'zalo', // 'zalo' | 'zalo-config' | 'email' | 'directory'
    lastSendChannel: 'zalo', // 'zalo' | 'email'
    entityFilter: 'all',    // 'all' | 'class' | 'teacher'
    deptFilter: '',         // '' | 'role:leader' | 'dept:<name>'
    statusFilter: 'all',    // 'all' | 'pending' | 'sent'
    searchQuery: '',
    zaloSentKeys: new Set(),
    zaloStatusMap: new Map(),
    currentSessionId: '__default__',
    zaloSelectedKey: '',
    zaloPreviewUrl: '',
    zaloBatchRunning: false,
    zaloBatchStopRequested: false,
    emailRowStates: new Map(), // key -> { state: 'idle'|'sending'|'sent'|'error', msg: '' }
    isBatchSending: false,
    cancelBatchRequested: false,
    commonEmailAttachment: null,
    ctxProvider: null
  };

  function loadContacts() {
    try {
      const raw = localStorage.getItem(CONTACTS_STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          class: Object.assign({}, p.class || {}),
          teacher: Object.assign({}, p.teacher || {})
        };
      }
    } catch (_) {}
    return { class: {}, teacher: {} };
  }

  function persistContacts() {
    try {
      localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(modState.contacts));
    } catch (_) {}
  }

  function loadSenderCfg() {
    try {
      const raw = localStorage.getItem(SENDER_CFG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed) {
          if (
            parsed.emailSubjectTpl === 'Thời khóa biểu {loai} {ten} - {hocky}' ||
            /\{ngay[^}]*$/i.test(String(parsed.emailSubjectTpl || ''))
          ) {
            parsed.emailSubjectTpl = DEFAULT_SENDER_CFG.emailSubjectTpl;
          }
          if (
            typeof parsed.emailBodyTpl === 'string' &&
            (parsed.emailBodyTpl.includes('Quý Thầy/Cô') || parsed.emailBodyTpl.startsWith('Kính gửi {loai} {ten},'))
          ) {
            parsed.emailBodyTpl = DEFAULT_SENDER_CFG.emailBodyTpl;
          }
          if (parsed.emailDelayMs === 1500 || parsed.emailDelayMs === '1500' || parsed.emailDelayMs === 'fast3' || !parsed.emailDelayMs) {
            parsed.emailDelayMs = '200';
          }
        }
        return Object.assign({}, DEFAULT_SENDER_CFG, parsed);
      }
    } catch (_) {}
    return Object.assign({}, DEFAULT_SENDER_CFG);
  }

  function persistSenderCfg() {
    try {
      const toStore = Object.assign({}, modState.cfg);
      if (toStore.saveSmtpPassword === false) {
        toStore.smtpPassword = '';
      }
      localStorage.setItem(SENDER_CFG_STORAGE_KEY, JSON.stringify(toStore));
      if (typeof fetch === 'function') {
        fetch('/__smtp-cfg', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json;charset=UTF-8' },
          body: JSON.stringify({
            emailSendMode: toStore.emailSendMode,
            smtpPreset: toStore.smtpPreset,
            smtpHost: toStore.smtpHost,
            smtpPort: toStore.smtpPort,
            smtpSsl: toStore.smtpSsl,
            smtpEmail: toStore.smtpEmail,
            smtpPassword: toStore.saveSmtpPassword === false ? '' : toStore.smtpPassword,
            saveSmtpPassword: toStore.saveSmtpPassword !== false,
            senderName: toStore.senderName,
            emailCc: toStore.emailCc,
            emailBcc: toStore.emailBcc,
            emailInlineImage: toStore.emailInlineImage
          })
        }).catch(() => {});
      }
    } catch (_) {}
  }

  async function restoreSmtpCfgFromDiskIfNeeded() {
    try {
      if (modState.cfg.smtpEmail && modState.cfg.smtpPassword) return;
      const resp = await fetch('/__smtp-cfg');
      if (!resp.ok) return;
      const disk = await resp.json();
      if (!disk || typeof disk !== 'object') return;
      let changed = false;
      ['emailSendMode', 'smtpPreset', 'smtpHost', 'smtpPort', 'smtpSsl', 'smtpEmail', 'smtpPassword', 'saveSmtpPassword', 'senderName', 'emailCc', 'emailBcc', 'emailInlineImage'].forEach((k) => {
        if (disk[k] !== undefined && disk[k] !== '' && (!modState.cfg[k] || modState.cfg[k] === DEFAULT_SENDER_CFG[k])) {
          modState.cfg[k] = disk[k];
          changed = true;
        }
      });
      if (changed) {
        try { localStorage.setItem(SENDER_CFG_STORAGE_KEY, JSON.stringify(modState.cfg)); } catch (_) {}
      }
    } catch (_) {}
  }

  function entityKey(type, name) {
    return `${type}:::${name}`;
  }

  function getContact(type, name) {
    const bucket = modState.contacts[type] || {};
    return bucket[name] || { email: '', zalo: '', gender: '' };
  }

  function setContactField(type, name, field, value) {
    if (!modState.contacts[type]) modState.contacts[type] = {};
    const cur = Object.assign({ email: '', zalo: '', gender: '' }, modState.contacts[type][name] || {});
    cur[field] = field === 'gender' ? normalizeGender(value) : String(value || '').trim();
    if (!cur.email && !cur.zalo && !cur.gender) {
      delete modState.contacts[type][name];
    } else {
      modState.contacts[type][name] = cur;
    }
    persistContacts();
  }

  function normalizeGender(raw) {
    const k = normalizeTextKey(raw);
    if (!k) return '';
    if (k === 'nam' || k === 'thay' || k === 'm' || k === 'male' || k === 'ong') return 'Nam';
    if (k === 'nu' || k === 'co' || k === 'f' || k === 'female' || k === 'ba') return 'Nữ';
    return '';
  }

  function getTeacherPronoun(gender) {
    const g = normalizeGender(gender);
    if (g === 'Nam') return { lower: 'thầy', cap: 'Thầy' };
    if (g === 'Nữ') return { lower: 'cô', cap: 'Cô' };
    return { lower: 'thầy/cô', cap: 'Thầy/Cô' };
  }

  function normalizeZaloPhone(raw) {
    let digits = String(raw || '').replace(/[^\d+]/g, '');
    if (!digits) return '';
    if (digits.startsWith('+84')) digits = '0' + digits.slice(3);
    else if (digits.startsWith('84') && digits.length >= 11) digits = '0' + digits.slice(2);
    // Restore leading 0 if Excel stored Vietnamese mobile number (09x/08x/07x/05x/03x) as a 9-digit integer
    else if (/^[35789]\d{8}$/.test(digits)) digits = '0' + digits;
    return digits;
  }

  function isValidEmailList(str) {
    const parts = String(str || '')
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return false;
    return parts.every((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
  }

  function normalizeTextKey(s) {
    return String(s || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || '');
        const commaIdx = res.indexOf(',');
        resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Không đọc được dữ liệu ảnh PNG.'));
      reader.readAsDataURL(blob);
    });
  }

  function renderEntityToBlob(item, gridSpec, settings) {
    const offscreen = document.createElement('canvas');
    global.CanvasRenderer.renderTimetableToCanvas(offscreen, gridSpec, item.timetable, settings);
    return global.CanvasRenderer.canvasToBlob(offscreen);
  }

  function formatTemplate(tpl, item, type, settings) {
    const contact = getContact(type, item.name);
    const pron = type === 'teacher' ? getTeacherPronoun(contact.gender) : { lower: 'tập thể', cap: 'Tập thể' };
    const loai = type === 'class' ? 'Lớp' : 'Giáo viên';
    const ten = item.displayName || item.name;
    const truong = (settings.schoolName || '').trim() || 'Nhà trường';
    const hocky = (settings.semesterText || '').trim() || 'Học kỳ hiện tại';
    const ngay = (settings.effectiveDate || '').trim();
    const ngayapdung = ngay ? ` (áp dụng từ ${ngay})` : '';
    const tongtiet = String(item.totalPeriods || 0);
    const teacherTitle = contact.gender ? pron.cap : 'Giáo viên';
    const kinhgui = type === 'class' ? `GVCN và lớp ${ten}` : `${teacherTitle} ${ten}`;

    let out = String(tpl || '')
      .replace(/\{kinhgui\}/gi, kinhgui)
      .replace(/\{xungho\}/g, pron.lower)
      .replace(/\{XungHo\}/g, pron.cap)
      .replace(/\{loai\}/gi, loai)
      .replace(/\{ten\}/gi, ten)
      .replace(/\{truong\}/gi, truong)
      .replace(/\{hocky\}/gi, hocky)
      .replace(/\s*-\s*\{ngayapdung\}/gi, ngay ? ` - Áp dụng từ ${ngay}` : '')
      .replace(/\{ngayapdung\}/gi, ngayapdung)
      .replace(/\s*-\s*\{ngay\}?/gi, ngay ? ` - Áp dụng từ ${ngay}` : '')
      .replace(/\{ngay\}/gi, ngay)
      .replace(/\{tongtiet\}/gi, tongtiet);
    if (type === 'teacher' && contact.gender) {
      out = out.replace(/Thầy\/Cô/g, pron.cap).replace(/thầy\/cô/g, pron.lower);
    }
    return out;
  }

  // DOM cache inside module
  const dom = {};
  function cacheElements() {
    const ids = [
      'sendCenterModal', 'scControlsBar', 'btnOpenSendCenter', 'btnToggleSendCenterFull', 'btnCloseSendCenterX', 'btnCloseSendCenter',
      'scTabZalo', 'scTabZaloConfig', 'scTabEmail', 'scTabDirectory',
      'scPaneZalo', 'scPaneZaloConfig', 'scPaneEmail', 'scPaneDirectory',
      'btnGoZaloConfig', 'btnBackToZaloSendTop', 'btnSaveZaloConfig', 'gzConfigSummaryPill',
      'scFilterType', 'scFilterDept', 'scFilterStatus', 'scSearchInput',
      'scZaloStats', 'btnResetZaloStatus', 'scZaloList',
      'cmbZaloOpenMethod', 'numZaloDelayMs', 'btnZaloQuickContacts',
      'chkZaloAttachImage', 'chkZaloAttachExcel', 'chkZaloAttachPdf', 'selZaloAttachGroupTkb', 'btnZaloDownloadDeptTkb', 'btnZaloDownloadGroupTkb',
      'inpZaloMsgTeacher', 'inpZaloMsgClass', 'gzAutoSendBox', 'chkZaloAutoSend', 'lblZaloAutoSendText',
      'gzAutoSendQuickWrap', 'chkZaloAutoSendQuick', 'lblZaloAutoSendQuickText',
      'gzPreviewTitle', 'gzPreviewSub', 'btnGzZoomPreview', 'gzPreviewBody',
      'btnZaloSendSelected', 'btnZaloSendChecked', 'btnZaloSendAll', 'btnZaloStopAll', 'btnZaloCopySelected',
      'chkZaloSelectAll', 'scZaloBatchStatus', 'gzProgressFill',
      'selEmailSendMode', 'emailSmtpProviderWrap', 'selSmtpPreset', 'emailSmtpConfigWrap',
      'inpSmtpEmail', 'inpSmtpPassword', 'btnToggleSmtpPass', 'smtpCustomHostRow',
      'inpSmtpHost', 'inpSmtpPort', 'chkSmtpSsl', 'chkEmailInlineImage', 'chkSaveSmtpPass', 'btnSaveSmtpCfg', 'btnTestSmtp', 'smtpTestResult',
      'emailGasConfigWrap',
      'inpGasUrl', 'btnTestGasUrl', 'gasTestResult', 'btnJumpToGasGuide',
      'inpSenderName', 'inpEmailSubject', 'inpEmailCc', 'inpEmailBcc', 'inpEmailBody',
      'chkEmailAttachImage', 'chkEmailAttachExcel', 'chkEmailAttachPdf', 'selEmailAttachGroupTkb',
      'btnPickCommonEmailFile', 'commonEmailFileBadge', 'btnClearCommonEmailFile', 'commonEmailFileInput',
      'btnSendEmailAll', 'btnSendEmailChecked', 'btnRetryFailedEmails', 'retryFailedEmailCount',
      'btnPreviewEmail', 'btnResetEmailTemplate', 'btnResetEmailStatus', 'selEmailDelayMs', 'btnStopEmailBatch',
      'emailBatchProgressWrap', 'emailBatchProgressFill', 'emailBatchProgressText',
      'scEmailList',
      'btnToggleContactBulk', 'scContactBulkBox', 'scContactBulkText',
      'btnCloseContactBulk', 'btnApplyContactBulk',
      'btnDownloadExcelTemplate', 'btnImportContactsExcel', 'contactsExcelInput',
      'btnExportContactsJson', 'btnImportContactsJson', 'contactsJsonInput',
      'scDirectoryList', 'gasSourcePreview', 'btnCopyGasCode'
    ];
    ids.forEach((id) => {
      dom[id] = document.getElementById(id);
    });
  }

  function matchesDeptFilter(type, item, ctx) {
    if (!modState.deptFilter) return true;
    if (type !== 'teacher') return false;
    const tcm = window.ToChuyenMon;
    const subjs = ctx && typeof ctx.getTeacherSubjectsSet === 'function' ? ctx.getTeacherSubjectsSet(item) : null;
    const rec = tcm && tcm.findStaffForTeacher ? tcm.findStaffForTeacher(item.name, item.displayName || item.name, subjs) : null;
    if (modState.deptFilter === 'role:leader') {
      const role = rec && rec.role ? String(rec.role) : '';
      return /hiệu trưởng|phó hiệu trưởng|tổ trưởng|tổ phó|\bbgh\b|\bht\b|\bpht\b|\bttcm\b|\btpcm\b/i.test(role);
    }
    if (modState.deptFilter.startsWith('dept:')) {
      const targetDept = modState.deptFilter.slice(5);
      return !!(rec && rec.dept === targetDept);
    }
    return true;
  }

  function populateSendCenterDeptFilter() {
    if (!dom.scFilterDept) return;
    const prev = dom.scFilterDept.value || modState.deptFilter || '';
    const depts = window.ToChuyenMon && window.ToChuyenMon.getDepartments ? window.ToChuyenMon.getDepartments() : [];
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    dom.scFilterDept.innerHTML =
      '<option value="">Tất cả Tổ CM / Nhóm</option>' +
      '<option value="role:leader">⭐ BGH &amp; Tổ trưởng / Tổ phó CM</option>' +
      depts.map((d) => `<option value="dept:${esc(d.name)}">🏢 Tổ: ${esc(d.name)}</option>`).join('');
    if (prev && Array.from(dom.scFilterDept.options).some((o) => o.value === prev)) {
      dom.scFilterDept.value = prev;
    } else {
      dom.scFilterDept.value = '';
      modState.deptFilter = '';
    }
  }

  function getCombinedEntities(ctx) {
    const items = [];
    if (modState.entityFilter === 'all' || modState.entityFilter === 'class') {
      ctx.classesList.forEach((c) => items.push({ type: 'class', item: c }));
    }
    if (modState.entityFilter === 'all' || modState.entityFilter === 'teacher') {
      ctx.teachersList.forEach((t) => items.push({ type: 'teacher', item: t }));
    }

    const q = modState.searchQuery.trim();
    const qNorm = normalizeTextKey(q);
    return items.filter(({ type, item }) => {
      if (!matchesDeptFilter(type, item, ctx)) return false;
      if (qNorm) {
        const hit =
          normalizeTextKey(item.name).includes(qNorm) ||
          normalizeTextKey(item.displayName).includes(qNorm);
        if (!hit) return false;
      }
      if (modState.activeModalTab === 'zalo' && modState.statusFilter !== 'all') {
        const sent = modState.zaloSentKeys.has(entityKey(type, item.name));
        if (modState.statusFilter === 'sent' && !sent) return false;
        if (modState.statusFilter === 'pending' && sent) return false;
      }
      return true;
    });
  }

  function renderActiveTabContent() {
    if (!modState.ctxProvider) return;
    populateSendCenterDeptFilter();
    const ctx = modState.ctxProvider();

    if (modState.activeModalTab === 'zalo' || modState.activeModalTab === 'email') {
      modState.lastSendChannel = modState.activeModalTab;
    }

    dom.scTabZalo.classList.toggle('active', modState.activeModalTab === 'zalo');
    if (dom.scTabZaloConfig) dom.scTabZaloConfig.classList.toggle('active', modState.activeModalTab === 'zalo-config');
    dom.scTabEmail.classList.toggle('active', modState.activeModalTab === 'email');
    dom.scTabDirectory.classList.toggle('active', modState.activeModalTab === 'directory');

    const channelPillsWrap = document.getElementById('scChannelPills');
    if (channelPillsWrap) {
      const isEmailActive = modState.activeModalTab === 'email';
      channelPillsWrap.querySelectorAll('.sc-channel-pill').forEach((btn) => {
        const isActive = (btn.dataset.channel === 'email') ? isEmailActive : !isEmailActive;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
    }

    dom.scPaneZalo.style.display = modState.activeModalTab === 'zalo' ? 'flex' : 'none';
    if (dom.scPaneZaloConfig) dom.scPaneZaloConfig.style.display = modState.activeModalTab === 'zalo-config' ? 'flex' : 'none';
    dom.scPaneEmail.style.display = modState.activeModalTab === 'email' ? 'flex' : 'none';
    dom.scPaneDirectory.style.display = modState.activeModalTab === 'directory' ? 'flex' : 'none';

    if (dom.scControlsBar) {
      const showBar = (modState.activeModalTab === 'zalo' || modState.activeModalTab === 'email' || modState.activeModalTab === 'zalo-config');
      dom.scControlsBar.style.display = showBar ? 'block' : 'none';
      dom.scControlsBar.classList.toggle('is-config-only', modState.activeModalTab === 'zalo-config');
    }
    const showStatusFilter = modState.activeModalTab === 'zalo';
    dom.scFilterStatus.style.display = showStatusFilter ? 'inline-block' : 'none';
    syncSenderFilterHighlights();

    updateZaloConfigSummary();
    if (modState.activeModalTab === 'zalo') renderZaloPane(ctx);
    else if (modState.activeModalTab === 'email') renderEmailPane(ctx);
    else if (modState.activeModalTab === 'directory') renderDirectoryPane(ctx);
  }

  function syncZaloAutoSendUI(on) {
    const flag = !!on;
    if (dom.chkZaloAutoSend) dom.chkZaloAutoSend.checked = flag;
    if (dom.chkZaloAutoSendQuick) dom.chkZaloAutoSendQuick.checked = flag;
    if (dom.gzAutoSendBox) dom.gzAutoSendBox.classList.toggle('is-on', flag);
    if (dom.gzAutoSendQuickWrap) dom.gzAutoSendQuickWrap.classList.toggle('is-on', flag);
    const txt = flag
      ? 'Tự nhấn Enter gửi luôn (Đang BẬT = Sẽ tự động gửi ngay sau khi dán ảnh!)'
      : 'Tự nhấn Enter gửi luôn (Đang TẮT = An toàn: chỉ mở khung chat & dán sẵn ảnh để bạn kiểm tra)';
    if (dom.lblZaloAutoSendText) dom.lblZaloAutoSendText.textContent = txt;
    if (dom.lblZaloAutoSendQuickText) {
      dom.lblZaloAutoSendQuickText.textContent = flag
        ? 'Tự nhấn Enter gửi (Đang BẬT)'
        : 'Tự nhấn Enter gửi (Đang TẮT · An toàn)';
    }
    if (dom.gzAutoSendQuickWrap) dom.gzAutoSendQuickWrap.title = txt;
  }

  function updateZaloConfigSummary() {
    const methodLabel = (dom.cmbZaloOpenMethod && dom.cmbZaloOpenMethod.value === 'zalome')
      ? 'zalo.me'
      : (dom.cmbZaloOpenMethod && dom.cmbZaloOpenMethod.value === 'direct')
        ? 'Ctrl+F'
        : 'zalo://';
    const delay = dom.numZaloDelayMs ? (parseInt(dom.numZaloDelayMs.value, 10) || 2000) : 2000;
    const auto = !!(dom.chkZaloAutoSend && dom.chkZaloAutoSend.checked);
    const summaryText = `${methodLabel} • ${delay}ms • ${auto ? 'Tự Enter' : 'An toàn'}`;
    if (dom.gzConfigSummaryPill) dom.gzConfigSummaryPill.textContent = summaryText;
    if (dom.btnGoZaloConfig) dom.btnGoZaloConfig.title = `Cấu hình gửi Zalo PC (${summaryText})`;
  }

  function getZaloRowStatus(k) {
    if (modState.zaloStatusMap.has(k)) return modState.zaloStatusMap.get(k);
    return modState.zaloSentKeys.has(k) ? 'Đã gửi' : 'Chờ gửi';
  }

  function statusBadgeClass(st) {
    if (st === 'Đã gửi') return 'gz-st-sent';
    if (st === 'Đã dán' || st.indexOf('Đang') === 0) return 'gz-st-pasted';
    if (st.indexOf('Lỗi') === 0) return 'gz-st-err';
    return 'gz-st-wait';
  }

  async function updateZaloPreview(type, item, ctx) {
    if (!dom.gzPreviewBody || !dom.gzPreviewTitle || !dom.gzPreviewSub) return;
    if (!item) {
      dom.gzPreviewTitle.textContent = 'Xem trước Thời khóa biểu';
      dom.gzPreviewSub.textContent = 'Chọn một Lớp hoặc Giáo viên bên trái để xem ảnh';
      dom.gzPreviewBody.innerHTML = '<span style="font-size: 12.5px; color: #94a3b8;">Chưa chọn dòng nào</span>';
      if (dom.btnGzZoomPreview) dom.btnGzZoomPreview.disabled = true;
      return;
    }

    const label = item.displayName || item.name;
    const contact = getContact(type, item.name);
    dom.gzPreviewTitle.textContent = `${type === 'class' ? 'Lớp' : 'GV'}: ${label}`;
    dom.gzPreviewSub.textContent = contact.zalo ? `SĐT Zalo: ${contact.zalo} • ${item.totalPeriods} tiết` : `Chưa có SĐT Zalo • ${item.totalPeriods} tiết`;
    dom.gzPreviewBody.innerHTML = '<span style="font-size: 12px; color: #64748b;">Đang tạo ảnh xem trước...</span>';
    if (dom.btnGzZoomPreview) dom.btnGzZoomPreview.disabled = true;

    try {
      const previewSettings = Object.assign({}, ctx.settings, {
        dpiScale: Math.max(Number(ctx.settings && ctx.settings.dpiScale) || 2, 3)
      });
      const blob = await renderEntityToBlob(item, ctx.gridSpec, previewSettings);
      if (modState.zaloPreviewUrl) {
        URL.revokeObjectURL(modState.zaloPreviewUrl);
      }
      const url = URL.createObjectURL(blob);
      modState.zaloPreviewUrl = url;
      const img = document.createElement('img');
      img.src = url;
      img.alt = label;
      dom.gzPreviewBody.innerHTML = '';
      dom.gzPreviewBody.appendChild(img);
      if (dom.btnGzZoomPreview) dom.btnGzZoomPreview.disabled = false;
    } catch (err) {
      dom.gzPreviewBody.innerHTML = `<span style="font-size: 12px; color: #dc2626;">Không thể tạo ảnh: ${err.message || err}</span>`;
    }
  }

  function renderZaloPane(ctx) {
    const allTotal = ctx.classesList.length + ctx.teachersList.length;
    const sentCount = modState.zaloSentKeys.size;
    dom.scZaloStats.textContent = `Đã gửi / dán: ${sentCount}/${allTotal}`;

    const rows = getCombinedEntities(ctx);
    const zaloScrollWrap = dom.scZaloList.closest('.gz-table-wrap, .sc-list') || dom.scZaloList.parentElement;
    const prevZaloScrollTop = zaloScrollWrap ? zaloScrollWrap.scrollTop : 0;
    dom.scZaloList.innerHTML = '';

    if (rows.length === 0) {
      dom.scZaloList.innerHTML =
        '<tr><td colspan="5" style="text-align:center; padding: 28px; color: #64748b;">Không có Lớp hoặc Giáo viên nào khớp bộ lọc.</td></tr>';
      if (dom.chkZaloSelectAll) dom.chkZaloSelectAll.checked = false;
      updateZaloPreview(null, null, ctx);
      return;
    }

    let selectedEntry = rows.find(({ type, item }) => entityKey(type, item.name) === modState.zaloSelectedKey);
    if (!selectedEntry) {
      selectedEntry = rows[0];
      modState.zaloSelectedKey = entityKey(selectedEntry.type, selectedEntry.item.name);
    }

    let withPhoneCount = 0;
    let checkedCount = 0;
    const frag = document.createDocumentFragment();
    rows.forEach(({ type, item }) => {
      const k = entityKey(type, item.name);
      const contact = getContact(type, item.name);
      if (normalizeZaloPhone(contact.zalo)) withPhoneCount++;
      if (item.checked) checkedCount++;
      const stText = getZaloRowStatus(k);

      const tr = document.createElement('tr');
      tr.dataset.entityKey = k;
      if (k === modState.zaloSelectedKey) tr.classList.add('selected');

      const tdChk = document.createElement('td');
      tdChk.style.textAlign = 'center';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !!item.checked;
      chk.addEventListener('click', (e) => e.stopPropagation());
      chk.addEventListener('change', () => {
        item.checked = chk.checked;
        if (dom.chkZaloSelectAll) {
          dom.chkZaloSelectAll.checked = rows.every((r) => !!r.item.checked);
        }
      });
      tdChk.appendChild(chk);

      const tdRole = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'sc-role-tag ' + (type === 'class' ? 'tag-class' : 'tag-teacher');
      badge.textContent = type === 'class' ? 'Lớp' : 'GV';
      tdRole.appendChild(badge);

      const tdName = document.createElement('td');
      tdName.style.fontWeight = '600';
      tdName.style.color = '#0f172a';
      tdName.textContent = item.displayName || item.name;

      const tdPhone = document.createElement('td');
      const phoneInp = document.createElement('input');
      phoneInp.type = 'text';
      phoneInp.className = 'gz-phone-inp';
      phoneInp.placeholder = 'Nhập SĐT...';
      phoneInp.value = contact.zalo || '';
      phoneInp.addEventListener('click', (e) => e.stopPropagation());
      phoneInp.addEventListener('focus', () => {
        if (modState.zaloSelectedKey !== k) {
          modState.zaloSelectedKey = k;
          dom.scZaloList.querySelectorAll('tr.selected').forEach((r) => r.classList.remove('selected'));
          tr.classList.add('selected');
          updateZaloPreview(type, item, ctx);
        }
      });
      phoneInp.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
        e.preventDefault();
        setContactField(type, item.name, 'zalo', phoneInp.value);
        const dir = e.key === 'ArrowUp' ? -1 : 1;
        stepZaloRow(dir, true);
      });
      phoneInp.addEventListener('change', () => {
        setContactField(type, item.name, 'zalo', phoneInp.value);
        if (k === modState.zaloSelectedKey) updateZaloPreview(type, item, ctx);
      });
      tdPhone.appendChild(phoneInp);

      const tdStatus = document.createElement('td');
      const stBadge = document.createElement('span');
      stBadge.className = 'gz-status-badge ' + statusBadgeClass(stText);
      stBadge.textContent = stText;
      if (modState.zaloSentKeys.has(k) || modState.zaloStatusMap.has(k)) {
        stBadge.style.cursor = 'pointer';
        stBadge.title = 'Bấm để đặt lại dòng này về Chờ gửi';
        stBadge.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const dispName = item.displayName || item.name;
          const ok = global.showAppConfirm
            ? await global.showAppConfirm({
                title: 'Đặt lại trạng thái 1 dòng',
                message: `Đặt lại trạng thái gửi Zalo của "${dispName}" về Chờ gửi?`,
                okText: '✓ Đặt lại',
                cancelText: 'Hủy',
                tone: 'warn'
              })
            : true;
          if (!ok) return;
          modState.zaloSentKeys.delete(k);
          modState.zaloStatusMap.delete(k);
          persistZaloSentForSession();
          renderActiveTabContent();
          modState.ctxProvider().showToast(`✓ Đã đặt lại trạng thái Zalo cho ${dispName}.`);
        });
      }
      tdStatus.appendChild(stBadge);

      tr.addEventListener('click', () => {
        modState.zaloSelectedKey = k;
        dom.scZaloList.querySelectorAll('tr.selected').forEach((r) => r.classList.remove('selected'));
        tr.classList.add('selected');
        updateZaloPreview(type, item, ctx);
      });

      tr.addEventListener('dblclick', () => {
        modState.zaloSelectedKey = k;
        setContactField(type, item.name, 'zalo', phoneInp.value);
        if (global.__FET_DESKTOP_BRIDGE__ && normalizeZaloPhone(phoneInp.value)) {
          handleDesktopZaloSend(type, item, phoneInp.value);
        } else {
          handleZaloCopy(type, item, true, phoneInp.value);
        }
      });

      tr.appendChild(tdChk);
      tr.appendChild(tdRole);
      tr.appendChild(tdName);
      tr.appendChild(tdPhone);
      tr.appendChild(tdStatus);
      frag.appendChild(tr);
    });

    dom.scZaloList.appendChild(frag);
    if (modState.zaloBatchRunning) {
      const activeTr = dom.scZaloList.querySelector('tr.selected');
      if (activeTr && typeof activeTr.scrollIntoView === 'function') {
        activeTr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } else if (zaloScrollWrap) {
      zaloScrollWrap.scrollTop = prevZaloScrollTop;
    }
    if (dom.chkZaloSelectAll) {
      dom.chkZaloSelectAll.checked = rows.length > 0 && checkedCount === rows.length;
    }
    if (!modState.zaloBatchRunning && dom.scZaloBatchStatus) {
      dom.scZaloBatchStatus.textContent = `Sẵn sàng — ${withPhoneCount}/${rows.length} dòng có SĐT • Đang chọn: ${checkedCount}`;
    }
    updateZaloPreview(selectedEntry.type, selectedEntry.item, ctx);
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Không thể chuyển ảnh sang Base64'));
      reader.readAsDataURL(blob);
    });
  }

  const ZALO_SENT_BY_SESSION_KEY = 'fet_zalo_sent_by_session_v1';

  function loadZaloSentForSession(sessionId) {
    modState.currentSessionId = sessionId || '__default__';
    modState.zaloSentKeys.clear();
    modState.zaloStatusMap.clear();
    try {
      const raw = localStorage.getItem(ZALO_SENT_BY_SESSION_KEY);
      if (raw) {
        const all = JSON.parse(raw);
        const bucket = all && all[modState.currentSessionId];
        if (bucket && Array.isArray(bucket.sent)) {
          bucket.sent.forEach((k) => modState.zaloSentKeys.add(k));
        }
        if (bucket && bucket.status && typeof bucket.status === 'object') {
          Object.keys(bucket.status).forEach((k) => modState.zaloStatusMap.set(k, bucket.status[k]));
        }
      }
    } catch (_) {}
  }

  function persistZaloSentForSession() {
    try {
      const raw = localStorage.getItem(ZALO_SENT_BY_SESSION_KEY);
      const all = raw ? JSON.parse(raw) : {};
      const statusObj = {};
      modState.zaloStatusMap.forEach((v, k) => {
        statusObj[k] = v;
      });
      all[modState.currentSessionId || '__default__'] = {
        sent: Array.from(modState.zaloSentKeys),
        status: statusObj
      };
      localStorage.setItem(ZALO_SENT_BY_SESSION_KEY, JSON.stringify(all));
    } catch (_) {}
  }

  function getSentStatsForSession(sessionId) {
    const key = sessionId || '__default__';
    let sent = [];
    try {
      const raw = localStorage.getItem(ZALO_SENT_BY_SESSION_KEY);
      if (raw) {
        const all = JSON.parse(raw);
        const bucket = all && all[key];
        if (bucket && Array.isArray(bucket.sent)) sent = bucket.sent;
      }
    } catch (_) {}
    let classCount = 0;
    let teacherCount = 0;
    sent.forEach((k) => {
      if (String(k).startsWith('class:')) classCount++;
      else if (String(k).startsWith('teacher:')) teacherCount++;
    });
    return { total: sent.length, classCount, teacherCount };
  }

  function clearSentForSession(sessionId) {
    const key = sessionId || '__default__';
    try {
      const raw = localStorage.getItem(ZALO_SENT_BY_SESSION_KEY);
      const all = raw ? JSON.parse(raw) : {};
      if (all && Object.prototype.hasOwnProperty.call(all, key)) {
        delete all[key];
        localStorage.setItem(ZALO_SENT_BY_SESSION_KEY, JSON.stringify(all));
      }
    } catch (_) {}
    if ((modState.currentSessionId || '__default__') === key) {
      modState.zaloSentKeys.clear();
      modState.zaloStatusMap.clear();
      if (dom.gzProgressFill) dom.gzProgressFill.style.width = '0%';
      if (dom.sendCenterModal && dom.sendCenterModal.classList.contains('visible')) {
        renderActiveTabContent();
      }
    }
  }

  function setSessionId(sessionId) {
    loadZaloSentForSession(sessionId);
    if (dom.gzProgressFill) dom.gzProgressFill.style.width = '0%';
    if (dom.sendCenterModal && dom.sendCenterModal.classList.contains('visible')) {
      renderActiveTabContent();
    }
  }

  function formatZaloMessage(type, item, ctx) {
    const inp = type === 'class' ? dom.inpZaloMsgClass : dom.inpZaloMsgTeacher;
    const tmpl = inp ? inp.value.trim() : '';
    if (!tmpl) return '';
    const displayName = item.displayName || item.name;
    const contact = getContact(type, item.name);
    const pron = type === 'teacher' ? getTeacherPronoun(contact.gender) : { lower: 'lớp', cap: 'Lớp' };
    const roleLabel = type === 'class' ? 'Lớp' : (contact.gender ? pron.cap : 'GV');
    const effDate = (ctx.settings && ctx.settings.effectiveDate) ? ctx.settings.effectiveDate.trim() : '';
    const dateNote = effDate ? ` (áp dụng từ ${effDate})` : '';
    let out = tmpl
      .replace(/\{xungho\}/g, pron.lower)
      .replace(/\{XungHo\}/g, pron.cap)
      .replace(/\{name\}/g, displayName)
      .replace(/\{role\}/g, roleLabel)
      .replace(/\{date\}/g, effDate)
      .replace(/\{date_note\}/g, dateNote);
    if (type === 'teacher' && contact.gender) {
      out = out.replace(/Thầy\/Cô/g, pron.cap).replace(/thầy\/cô/g, pron.lower);
    }
    return out;
  }

  async function resolveGroupTkbAttachments(groupAttachMode, type, item, ctx) {
    const out = [];
    if (!groupAttachMode || groupAttachMode === 'none') return out;
    const tcm = window.ToChuyenMon;
    const subjs = typeof ctx.getTeacherSubjectsSet === 'function' ? ctx.getTeacherSubjectsSet(item) : null;
    const rec = (type === 'teacher' && tcm && tcm.findStaffForTeacher)
      ? tcm.findStaffForTeacher(item.name, item.displayName || item.name, subjs)
      : null;
    const role = rec && rec.role ? String(rec.role) : '';
    const isBGH = /hiệu trưởng|phó hiệu trưởng|\bbgh\b|\bht\b|\bpht\b/i.test(role);
    const isTTCM = /tổ trưởng|\bttcm\b/i.test(role);
    const isTPCM = /tổ phó|\btpcm\b/i.test(role);
    const targetDeptName = modState.deptFilter.startsWith('dept:')
      ? modState.deptFilter.slice(5)
      : (rec && rec.dept ? rec.dept : '');

    const wantSchool =
      groupAttachMode === 'school' ||
      groupAttachMode === 'both' ||
      (groupAttachMode === 'auto' && type === 'teacher' && (isBGH || isTTCM)) ||
      (groupAttachMode === 'auto_dept' && type === 'teacher' && isBGH);
    const wantDept =
      groupAttachMode === 'dept' ||
      groupAttachMode === 'both' ||
      (groupAttachMode === 'auto' && type === 'teacher' && (isTPCM || modState.deptFilter.startsWith('dept:'))) ||
      (groupAttachMode === 'auto_dept' && type === 'teacher' && (isTTCM || isTPCM || modState.deptFilter.startsWith('dept:')));

    if (wantSchool && typeof ctx.buildMasterTkbExcelBlob === 'function') {
      const masterPack = ctx.buildMasterTkbExcelBlob();
      if (masterPack && masterPack.blob) {
        out.push({
          filename: masterPack.filename,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          base64: await blobToBase64(masterPack.blob)
        });
      }
    }
    if (wantDept && targetDeptName && typeof ctx.buildDeptTkbExcelBlob === 'function') {
      const deptPack = ctx.buildDeptTkbExcelBlob(targetDeptName);
      if (deptPack && deptPack.blob) {
        out.push({
          filename: deptPack.filename,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          base64: await blobToBase64(deptPack.blob)
        });
      }
    }
    return out;
  }

  async function sendViaDesktopZaloPC(type, item, rawPhone, ctx, waitForManualSend, extraOpts) {
    const phone = normalizeZaloPhone(rawPhone);
    if (!phone) throw new Error('Số điện thoại Zalo không hợp lệ.');

    const attachImage = dom.chkZaloAttachImage ? !!dom.chkZaloAttachImage.checked : true;
    const attachExcel = !!(dom.chkZaloAttachExcel && dom.chkZaloAttachExcel.checked);
    const attachPdf = !!(dom.chkZaloAttachPdf && dom.chkZaloAttachPdf.checked);
    const message = formatZaloMessage(type, item, ctx);

    if (!attachImage && !attachExcel && !attachPdf && !message) {
      throw new Error('Hãy tích chọn ít nhất 1 định dạng gửi (Ảnh / Excel / PDF) hoặc nhập lời nhắn.');
    }

    let imageBase64 = '';
    if (attachImage || attachPdf) {
      const blob = await renderEntityToBlob(item, ctx.gridSpec, ctx.settings);
      imageBase64 = await blobToDataUrl(blob);
    }

    const baseName = (
      ctx.buildPngFilename
        ? ctx.buildPngFilename(type, item, new Set())
        : `${item.displayName || item.name}.png`
    ).replace(/\.png$/i, '');

    let excelBase64 = '';
    let excelFilename = '';
    if (attachExcel && global.ExcelTkbImporter && typeof global.ExcelTkbImporter.buildEntityExcelBlob === 'function') {
      const xlBlob = global.ExcelTkbImporter.buildEntityExcelBlob(type, item, ctx.gridSpec, ctx.settings);
      excelBase64 = await blobToDataUrl(xlBlob);
      excelFilename = `${baseName}.xlsx`;
    }

    const openMethod = dom.cmbZaloOpenMethod ? dom.cmbZaloOpenMethod.value : 'zalouri';
    const autoSend = !!(dom.chkZaloAutoSend && dom.chkZaloAutoSend.checked);
    const delayMs = dom.numZaloDelayMs ? parseInt(dom.numZaloDelayMs.value, 10) || 2000 : 2000;

    const key = entityKey(type, item.name);
    modState.zaloStatusMap.set(key, 'Đang mở & dán...');

    const params = new URLSearchParams();
    params.set('phone', phone);
    params.set('message', message);
    params.set('imageBase64', imageBase64);
    params.set('attachImage', attachImage ? '1' : '0');
    params.set('attachPdf', attachPdf ? '1' : '0');
    if (attachPdf) params.set('pdfFilename', `${baseName}.pdf`);
    if (excelBase64) {
      params.set('excelBase64', excelBase64);
      params.set('excelFilename', excelFilename);
    }
    const zaloGroupMode = dom.selZaloAttachGroupTkb ? dom.selZaloAttachGroupTkb.value : 'auto';
    const extraGroupFiles = await resolveGroupTkbAttachments(zaloGroupMode, type, item, ctx);
    if (extraGroupFiles.length) {
      params.set('extraFilesCount', String(extraGroupFiles.length));
      extraGroupFiles.forEach((ef, idx) => {
        params.set(`extraFile${idx}Name`, ef.filename);
        params.set(`extraFile${idx}Base64`, ef.base64);
      });
    }
    params.set('openMethod', openMethod);
    params.set('autoSend', autoSend ? '1' : '0');
    params.set('delayMs', String(delayMs));
    if (extraOpts && extraOpts.expectChatChange) {
      params.set('expectChatChange', '1');
    }

    const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const reqTimer = abortCtrl ? setTimeout(() => abortCtrl.abort(), 60000) : null;
    let res;
    try {
      res = await fetch('/__zalo-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: params.toString(),
        signal: abortCtrl ? abortCtrl.signal : undefined
      });
    } finally {
      if (reqTimer) clearTimeout(reqTimer);
    }
    const data = await res.json();
    if (!data.ok) {
      modState.zaloStatusMap.set(key, 'Lỗi: ' + (data.error || 'Zalo PC'));
      throw new Error(data.error || 'Không thể gửi qua Zalo PC');
    }

    if (data.sent) {
      modState.zaloSentKeys.add(key);
      modState.zaloStatusMap.set(key, 'Đã gửi');
      persistZaloSentForSession();
      return { sent: true };
    }

    modState.zaloStatusMap.set(key, 'Đã dán');
    persistZaloSentForSession();
    if (data.watchId) {
      const startAt = Date.now();
      const maxWaitMs = waitForManualSend ? 120000 : 45000;
      while (Date.now() - startAt < maxWaitMs) {
        if (waitForManualSend && modState.zaloBatchStopRequested) {
          return { sent: false, stopped: true };
        }
        await new Promise((r) => setTimeout(r, 450));
        try {
          const stRes = await fetch('/__zalo-status?id=' + encodeURIComponent(data.watchId));
          const stData = await stRes.json();
          if (stData && stData.sent) {
            modState.zaloSentKeys.add(key);
            modState.zaloStatusMap.set(key, 'Đã gửi');
            persistZaloSentForSession();
            return { sent: true };
          }
        } catch (_) {}
      }
    }
    return { sent: false };
  }

  async function handleDesktopZaloSend(type, item, rawPhone) {
    const ctx = modState.ctxProvider();
    const label = item.displayName || item.name;
    if (dom.scZaloBatchStatus) {
      dom.scZaloBatchStatus.textContent = `Đang mở Zalo PC cho "${label}"...`;
    }
    try {
      const res = await sendViaDesktopZaloPC(type, item, rawPhone, ctx, false);
      if (res.sent) {
        ctx.showToast(`Đã gửi TKB "${label}" qua Zalo PC!`);
      } else {
        ctx.showToast(`Đã dán TKB "${label}" vào Zalo PC — hãy bấm Enter để gửi.`);
      }
      if (dom.scZaloBatchStatus) {
        dom.scZaloBatchStatus.textContent = 'Sẵn sàng gửi qua Zalo PC';
      }
      renderZaloPane(ctx);
    } catch (err) {
      if (dom.scZaloBatchStatus) {
        dom.scZaloBatchStatus.textContent = 'Lỗi: ' + (err.message || err);
      }
      if (global.showAppAlert) global.showAppAlert('Lỗi gửi Zalo PC:\n' + (err.message || err), 'Lỗi gửi Zalo', 'danger');
      else alert('Lỗi gửi Zalo PC:\n' + (err.message || err));
    }
  }

  async function runZaloBatchSend(onlyChecked) {
    if (!global.__FET_DESKTOP_BRIDGE__) {
      if (global.showAppAlert) global.showAppAlert('Tính năng tự động gửi hàng loạt qua Zalo PC chỉ hoạt động khi mở bằng ứng dụng TKB-AllInOne.exe.', 'Yêu cầu ứng dụng Desktop', 'warn');
      else alert('Tính năng tự động gửi hàng loạt qua Zalo PC chỉ hoạt động khi mở bằng ứng dụng TKB-AllInOne.exe.');
      return;
    }
    if (modState.zaloBatchRunning) return;

    const ctx = modState.ctxProvider();
    const queue = getCombinedEntities(ctx).filter(({ type, item }) => {
      if (onlyChecked && !item.checked) return false;
      const k = entityKey(type, item.name);
      if (modState.zaloSentKeys.has(k)) return false;
      const phone = normalizeZaloPhone(getContact(type, item.name).zalo);
      return !!phone;
    });

    if (queue.length === 0) {
      ctx.showToast(
        onlyChecked
          ? 'Không có mục nào đang tích chọn (chưa gửi) có SĐT Zalo hợp lệ.'
          : 'Không có mục nào chưa gửi có SĐT Zalo hợp lệ.'
      );
      return;
    }

    // LỚP 3 — Rà soát trước khi gửi: phát hiện SĐT trùng giữa 2 GV khác nhau hoặc SĐT ngắn bất thường
    const phoneGroups = new Map();
    const shortPhones = [];
    queue.forEach(({ type, item }) => {
      const p = normalizeZaloPhone(getContact(type, item.name).zalo);
      const lbl = (type === 'class' ? 'Lớp ' : 'GV ') + (item.displayName || item.name);
      if (p.length < 9) shortPhones.push(`${lbl} (${p})`);
      if (!phoneGroups.has(p)) phoneGroups.set(p, []);
      phoneGroups.get(p).push({ type, lbl });
    });
    const dupTeacherPhones = [];
    phoneGroups.forEach((arr, p) => {
      const teaItems = arr.filter((x) => x.type === 'teacher');
      if (teaItems.length > 1) {
        dupTeacherPhones.push(`• ${p}: ${teaItems.map((x) => x.lbl).join(', ')}`);
      }
    });
    if ((dupTeacherPhones.length > 0 || shortPhones.length > 0) && typeof global.showAppConfirm === 'function') {
      const warnParts = [];
      if (dupTeacherPhones.length > 0) {
        warnParts.push(`⚠️ Có ${dupTeacherPhones.length} SĐT đang bị dùng chung bởi nhiều Giáo viên:\n${dupTeacherPhones.slice(0, 6).join('\n')}${dupTeacherPhones.length > 6 ? '\n...' : ''}`);
      }
      if (shortPhones.length > 0) {
        warnParts.push(`⚠️ Có ${shortPhones.length} SĐT dưới 9 chữ số (rất dễ không tìm thấy trên Zalo):\n• ${shortPhones.slice(0, 6).join(', ')}`);
      }
      const okGo = await global.showAppConfirm({
        title: 'Kiểm tra danh sách trước khi gửi Zalo PC',
        message: `${warnParts.join('\n\n')}\n\nHệ thống vẫn có lớp tự chặn chống gửi nhầm khi Zalo không đổi khung chat. Bạn có muốn tiếp tục gửi ${queue.length} mục không?`,
        okText: 'Tiếp tục gửi',
        cancelText: 'Dừng để sửa SĐT',
        tone: 'warn'
      });
      if (!okGo) return;
    }

    modState.zaloBatchRunning = true;
    modState.zaloBatchStopRequested = false;
    const progWrap = document.getElementById('gzProgressWrap');
    if (progWrap) progWrap.style.display = 'flex';
    if (dom.btnZaloSendAll) dom.btnZaloSendAll.disabled = true;
    if (dom.btnZaloSendChecked) dom.btnZaloSendChecked.disabled = true;
    if (dom.btnZaloStopAll) dom.btnZaloStopAll.style.display = 'inline-flex';

    if (dom.gzProgressFill) dom.gzProgressFill.style.width = '0%';
    let okCount = 0;
    let prevSentPhone = '';
    let consecutiveErrors = 0;
    const failedItems = [];
    try {
      for (let i = 0; i < queue.length; i++) {
        if (modState.zaloBatchStopRequested) break;
        const { type, item } = queue[i];
        const label = item.displayName || item.name;
        const phone = getContact(type, item.name).zalo;
        const normPhone = normalizeZaloPhone(phone);
        const key = entityKey(type, item.name);
        modState.zaloSelectedKey = key;
        if (dom.scZaloBatchStatus) {
          dom.scZaloBatchStatus.textContent = `Đang gửi ${i + 1}/${queue.length}: ${label} (${phone})...`;
        }
        renderZaloPane(ctx);
        try {
          const expectChange = Boolean(prevSentPhone && normPhone && normPhone !== prevSentPhone);
          const res = await sendViaDesktopZaloPC(type, item, phone, ctx, true, { expectChatChange: expectChange });
          if (res.stopped) break;
          if (res.sent) {
            okCount++;
            prevSentPhone = normPhone;
            consecutiveErrors = 0;
          }
          if (dom.gzProgressFill) {
            dom.gzProgressFill.style.width = `${Math.round(((i + 1) / queue.length) * 100)}%`;
          }
          renderZaloPane(ctx);
          await new Promise((r) => setTimeout(r, 900));
        } catch (err) {
          const msg = (err && err.message) || String(err);
          const isBlocked = msg.includes('chưa chuyển sang khung chat mới') || msg.includes('chặn');
          const isFocusLost = msg.includes('mất tiêu điểm');
          modState.zaloStatusMap.set(key, isBlocked ? '⚠️ Chặn gửi nhầm' : ('Lỗi: ' + msg.slice(0, 32)));
          failedItems.push({ label, phone, msg });
          consecutiveErrors++;
          renderZaloPane(ctx);
          if (dom.scZaloBatchStatus) {
            dom.scZaloBatchStatus.textContent = isBlocked
              ? `🛡️ Đã chặn gửi nhầm "${label}" (${phone}) — chuyển sang người tiếp theo...`
              : `Lỗi ở "${label}": ${msg}`;
          }
          if (isFocusLost || consecutiveErrors >= 3) {
            break;
          }
          await new Promise((r) => setTimeout(r, 700));
        }
      }
    } finally {
      modState.zaloBatchRunning = false;
      if (dom.btnZaloSendAll) dom.btnZaloSendAll.disabled = false;
      if (dom.btnZaloSendChecked) dom.btnZaloSendChecked.disabled = false;
      if (dom.btnZaloStopAll) dom.btnZaloStopAll.style.display = 'none';
      if (dom.scZaloBatchStatus) {
        dom.scZaloBatchStatus.textContent = modState.zaloBatchStopRequested
          ? `Đã dừng (đã gửi ${okCount}/${queue.length}${failedItems.length ? ` • Chặn/Lỗi: ${failedItems.length}` : ''})`
          : `Hoàn tất: gửi ${okCount}/${queue.length} mục${failedItems.length ? ` • ⚠️ ${failedItems.length} mục đã chặn/lỗi` : ' qua Zalo PC!'}`;
      }
      renderZaloPane(ctx);
      if (failedItems.length > 0 && typeof global.showAppAlert === 'function') {
        const lines = failedItems.slice(0, 12).map((f) => `• ${f.label} (${f.phone}): ${f.msg}`);
        if (failedItems.length > 12) lines.push(`... và ${failedItems.length - 12} mục khác.`);
        global.showAppAlert(
          `Đã gửi thành công ${okCount}/${queue.length} mục.\n\nCó ${failedItems.length} mục được hệ thống tự chặn chống gửi nhầm hoặc gặp lỗi (chưa đánh dấu Đã gửi để bạn kiểm tra lại SĐT):\n\n${lines.join('\n')}`,
          '🛡️ Báo cáo chống gửi nhầm Zalo PC',
          'warn'
        );
      }
    }
  }

  async function handleZaloCopy(type, item, openZaloWindow, overridePhone) {
    const ctx = modState.ctxProvider();
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      ctx.showToast('Trình duyệt không hỗ trợ copy ảnh vào Clipboard.');
      return;
    }

    try {
      const previewSettings = Object.assign({}, ctx.settings, {
        dpiScale: Math.max(Number(ctx.settings && ctx.settings.dpiScale) || 2, 3)
      });
      const blob = await renderEntityToBlob(item, ctx.gridSpec, previewSettings);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      modState.zaloSentKeys.add(entityKey(type, item.name));
      modState.zaloStatusMap.set(entityKey(type, item.name), 'Đã dán');
      persistZaloSentForSession();

      const label = item.displayName || item.name;
      if (openZaloWindow) {
        const phone = normalizeZaloPhone(
          overridePhone !== undefined ? overridePhone : getContact(type, item.name).zalo
        );
        const url = phone ? `https://zalo.me/${encodeURIComponent(phone)}` : 'https://chat.zalo.me/';
        window.open(url, '_blank', 'noopener');
        ctx.showToast(`Đã copy ảnh TKB "${label}"! Sang cửa sổ Zalo bấm Ctrl + V để gửi.`);
      } else {
        ctx.showToast(`Đã copy ảnh TKB "${label}"! Sang Zalo bấm Ctrl + V để dán.`);
      }
      renderZaloPane(ctx);
    } catch (err) {
      ctx.showToast('Không thể copy ảnh: ' + (err.message || err));
    }
  }

  function renderEmailPane(ctx) {
    const rows = getCombinedEntities(ctx);
    const prevEmailScrollTop = dom.scEmailList ? dom.scEmailList.scrollTop : 0;
    dom.scEmailList.innerHTML = '';

    if (rows.length === 0) {
      dom.scEmailList.innerHTML =
        '<div class="sc-empty">Không có Lớp hoặc Giáo viên nào khớp bộ lọc.</div>';
      return;
    }

    const frag = document.createDocumentFragment();

    const selectBar = document.createElement('div');
    selectBar.style.cssText = 'position:sticky;top:0;z-index:5;background:#ffffff;display:flex;align-items:center;justify-content:space-between;padding:10px 6px 8px;border-bottom:1px solid #e2e8f0;margin-bottom:6px;font-size:12.5px;font-weight:600;color:#334155;box-shadow:0 -4px 0 #ffffff;';
    const selLabel = document.createElement('label');
    selLabel.style.cssText = 'display:inline-flex;align-items:center;gap:7px;cursor:pointer;';
    const chkAllEmail = document.createElement('input');
    chkAllEmail.type = 'checkbox';
    chkAllEmail.checked = rows.length > 0 && rows.every((r) => !!r.item.checked);
    chkAllEmail.addEventListener('change', () => {
      rows.forEach((r) => { r.item.checked = chkAllEmail.checked; });
      renderEmailPane(ctx);
    });
    const checkedEmailCount = rows.filter((r) => !!r.item.checked).length;
    selLabel.appendChild(chkAllEmail);
    selLabel.appendChild(document.createTextNode(`Chọn tất cả (${checkedEmailCount}/${rows.length})`));
    selectBar.appendChild(selLabel);
    const hintSpan = document.createElement('span');
    hintSpan.style.cssText = 'font-size:11.5px;color:#64748b;font-weight:500;';
    hintSpan.textContent = '👁️ Bấm vào tên Lớp/GV để xem trước thư';
    selectBar.appendChild(hintSpan);
    frag.appendChild(selectBar);

    rows.forEach(({ type, item }) => {
      const k = entityKey(type, item.name);
      const contact = getContact(type, item.name);
      const rowStatus = modState.emailRowStates.get(k) || { state: 'idle', msg: '' };

      const row = document.createElement('div');
      row.className = 'sc-row' + (rowStatus.state === 'sent' ? ' sent' : '');

      const info = document.createElement('div');
      info.className = 'sc-row-info';

      const chkEmail = document.createElement('input');
      chkEmail.type = 'checkbox';
      chkEmail.checked = !!item.checked;
      chkEmail.style.cursor = 'pointer';
      chkEmail.addEventListener('change', () => {
        item.checked = chkEmail.checked;
        chkAllEmail.checked = rows.every((r) => !!r.item.checked);
        const cnt = rows.filter((r) => !!r.item.checked).length;
        selLabel.lastChild.textContent = `Chọn tất cả (${cnt}/${rows.length})`;
      });
      info.appendChild(chkEmail);

      const badge = document.createElement('span');
      badge.className = 'sc-role-tag ' + (type === 'class' ? 'tag-class' : 'tag-teacher');
      badge.textContent = type === 'class' ? 'Lớp' : 'GV';

      const title = document.createElement('span');
      title.className = 'sc-entity-title';
      title.textContent = item.displayName || item.name;
      title.title = 'Bấm để xem trước Email của ' + (item.displayName || item.name);
      title.style.cssText = 'cursor:pointer;color:#1d4ed8;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:2px;';
      title.addEventListener('click', () => openEmailPreviewPopup(type, item.name));

      info.appendChild(badge);
      info.appendChild(title);

      if (rowStatus.state !== 'idle') {
        if (rowStatus.state === 'sending') row.classList.add('selected');
        const stPill = document.createElement('span');
        stPill.className =
          'sc-status-pill ' +
          (rowStatus.state === 'sent'
            ? 'status-ok'
            : rowStatus.state === 'error'
            ? 'status-err'
            : 'status-wait');
        stPill.textContent = rowStatus.msg;
        if (rowStatus.state === 'sent' || rowStatus.state === 'error') {
          stPill.style.cursor = 'pointer';
          stPill.title = 'Bấm để đặt lại trạng thái gửi Email của dòng này';
          stPill.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            const dispName = item.displayName || item.name;
            const ok = global.showAppConfirm
              ? await global.showAppConfirm({
                  title: 'Đặt lại trạng thái Email',
                  message: `Xóa dấu đã gửi Email cho "${dispName}" để cho phép gửi lại?`,
                  okText: '✓ Đặt lại',
                  cancelText: 'Hủy',
                  tone: 'warn'
                })
              : true;
            if (!ok) return;
            modState.emailRowStates.delete(k);
            const sigMap = loadSentEmailSigs();
            if (sigMap && sigMap[k]) {
              delete sigMap[k];
              saveSentEmailSigs(sigMap);
            }
            renderActiveTabContent();
            modState.ctxProvider().showToast(`✓ Đã đặt lại trạng thái Email cho ${dispName}.`);
          });
        }
        info.appendChild(stPill);
      }

      const emailWrap = document.createElement('div');
      emailWrap.className = 'sc-inline-input-wrap';
      const emailInp = document.createElement('input');
      emailInp.type = 'text';
      emailInp.className = 'sc-inline-input';
      emailInp.placeholder = 'Email người nhận (VD: ten@truong.edu.vn)';
      emailInp.value = contact.email || '';
      emailInp.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
        e.preventDefault();
        setContactField(type, item.name, 'email', emailInp.value);
        const dir = e.key === 'ArrowUp' ? -1 : 1;
        stepEmailRow(dir, true);
      });
      emailInp.addEventListener('change', () => {
        setContactField(type, item.name, 'email', emailInp.value);
      });
      emailWrap.appendChild(emailInp);

      const actions = document.createElement('div');
      actions.className = 'sc-row-actions';

      const btnSendOne = document.createElement('button');
      btnSendOne.type = 'button';
      btnSendOne.className = 'btn btn-sm btn-soft';
      btnSendOne.textContent = 'Gửi thử 1 người';
      btnSendOne.disabled = modState.isBatchSending;
      btnSendOne.addEventListener('click', async () => {
        setContactField(type, item.name, 'email', emailInp.value);
        await sendSingleEmailTask(type, item);
      });

      actions.appendChild(btnSendOne);

      row.appendChild(info);
      row.appendChild(emailWrap);
      row.appendChild(actions);
      frag.appendChild(row);
    });

    dom.scEmailList.appendChild(frag);
    if (modState.isBatchSending) {
      const sendingRow = dom.scEmailList.querySelector('.sc-row.selected');
      if (sendingRow && typeof sendingRow.scrollIntoView === 'function') {
        sendingRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } else if (dom.scEmailList) {
      dom.scEmailList.scrollTop = prevEmailScrollTop;
    }
    syncRetryFailedButton();
  }

  function syncRetryFailedButton() {
    if (!dom.btnRetryFailedEmails) return;
    let errCount = 0;
    modState.emailRowStates.forEach((v) => {
      if (v && v.state === 'error') errCount++;
    });
    if (dom.retryFailedEmailCount) dom.retryFailedEmailCount.textContent = String(errCount);
    dom.btnRetryFailedEmails.style.display = errCount > 0 ? 'inline-flex' : 'none';
  }

  function syncCommonEmailFileUI() {
    const f = modState.commonEmailAttachment;
    if (f && f.filename) {
      const kb = Math.max(1, Math.round((f.size || 0) / 1024));
      if (dom.commonEmailFileBadge) {
        dom.commonEmailFileBadge.textContent = `📎 ${f.filename} (${kb} KB)`;
        dom.commonEmailFileBadge.style.display = 'inline-block';
      }
      if (dom.btnClearCommonEmailFile) dom.btnClearCommonEmailFile.style.display = 'inline-flex';
    } else {
      if (dom.commonEmailFileBadge) {
        dom.commonEmailFileBadge.textContent = '';
        dom.commonEmailFileBadge.style.display = 'none';
      }
      if (dom.btnClearCommonEmailFile) dom.btnClearCommonEmailFile.style.display = 'none';
    }
  }

  function syncEmailModeUI() {
    const mode = modState.cfg.emailSendMode === 'gas' ? 'gas' : 'smtp';
    const preset = modState.cfg.smtpPreset || 'gmail';
    if (dom.emailSmtpConfigWrap) dom.emailSmtpConfigWrap.style.display = mode === 'smtp' ? 'block' : 'none';
    if (dom.emailSmtpProviderWrap) dom.emailSmtpProviderWrap.style.display = mode === 'smtp' ? 'block' : 'none';
    if (dom.emailGasConfigWrap) dom.emailGasConfigWrap.style.display = mode === 'gas' ? 'block' : 'none';
    if (dom.smtpCustomHostRow) dom.smtpCustomHostRow.style.display = preset === 'custom' ? 'flex' : 'none';
  }

  function applySmtpPreset(preset) {
    const map = {
      gmail: { host: 'smtp.gmail.com', port: 587, ssl: true },
      outlook: { host: 'smtp.office365.com', port: 587, ssl: true },
      yahoo: { host: 'smtp.mail.yahoo.com', port: 587, ssl: true }
    };
    if (map[preset]) {
      modState.cfg.smtpHost = map[preset].host;
      modState.cfg.smtpPort = map[preset].port;
      modState.cfg.smtpSsl = map[preset].ssl;
      if (dom.inpSmtpHost) dom.inpSmtpHost.value = map[preset].host;
      if (dom.inpSmtpPort) dom.inpSmtpPort.value = String(map[preset].port);
      if (dom.chkSmtpSsl) dom.chkSmtpSsl.checked = map[preset].ssl;
    }
  }

  function syncSenderCfgInputsToState() {
    modState.cfg.gasUrl = (dom.inpGasUrl.value || '').trim();
    modState.cfg.senderName = dom.inpSenderName.value || '';
    modState.cfg.emailSubjectTpl = dom.inpEmailSubject.value || DEFAULT_SENDER_CFG.emailSubjectTpl;
    modState.cfg.emailBodyTpl = dom.inpEmailBody.value || DEFAULT_SENDER_CFG.emailBodyTpl;
    if (dom.inpEmailCc) modState.cfg.emailCc = (dom.inpEmailCc.value || '').trim();
    if (dom.inpEmailBcc) modState.cfg.emailBcc = (dom.inpEmailBcc.value || '').trim();
    if (dom.selEmailDelayMs) modState.cfg.emailDelayMs = dom.selEmailDelayMs.value || 'fast3';
    if (dom.chkEmailAttachImage) modState.cfg.emailAttachImage = !!dom.chkEmailAttachImage.checked;
    if (dom.chkEmailAttachExcel) modState.cfg.emailAttachExcel = !!dom.chkEmailAttachExcel.checked;
    if (dom.chkEmailAttachPdf) modState.cfg.emailAttachPdf = !!dom.chkEmailAttachPdf.checked;
    if (dom.selEmailSendMode) modState.cfg.emailSendMode = dom.selEmailSendMode.value === 'gas' ? 'gas' : 'smtp';
    if (dom.selSmtpPreset) modState.cfg.smtpPreset = dom.selSmtpPreset.value || 'gmail';
    if (dom.inpSmtpEmail) modState.cfg.smtpEmail = (dom.inpSmtpEmail.value || '').trim();
    if (dom.inpSmtpPassword) modState.cfg.smtpPassword = dom.inpSmtpPassword.value || '';
    if (dom.inpSmtpHost) modState.cfg.smtpHost = (dom.inpSmtpHost.value || 'smtp.gmail.com').trim();
    if (dom.inpSmtpPort) modState.cfg.smtpPort = Math.max(1, parseInt(dom.inpSmtpPort.value, 10) || 587);
    if (dom.chkSmtpSsl) modState.cfg.smtpSsl = !!dom.chkSmtpSsl.checked;
    if (dom.chkEmailInlineImage) modState.cfg.emailInlineImage = !!dom.chkEmailInlineImage.checked;
    if (dom.chkSaveSmtpPass) modState.cfg.saveSmtpPassword = !!dom.chkSaveSmtpPass.checked;
    persistSenderCfg();
  }

  async function testSmtpConnection() {
    syncSenderCfgInputsToState();
    const c = modState.cfg;
    if (!c.smtpEmail || !c.smtpPassword) {
      if (dom.smtpTestResult) {
        dom.smtpTestResult.className = 'sc-test-note err';
        dom.smtpTestResult.textContent = '✕ Vui lòng nhập đầy đủ Email gửi đi và Mật khẩu ứng dụng.';
      }
      return;
    }
    if (dom.smtpTestResult) {
      dom.smtpTestResult.className = 'sc-test-note';
      dom.smtpTestResult.textContent = 'Đang kết nối và gửi thử 1 thư tới ' + c.smtpEmail + '...';
    }
    try {
      const form = new URLSearchParams();
      form.set('host', c.smtpHost || 'smtp.gmail.com');
      form.set('port', String(c.smtpPort || 587));
      form.set('enableSsl', c.smtpSsl !== false ? '1' : '0');
      form.set('username', c.smtpEmail);
      form.set('password', c.smtpPassword);
      form.set('senderName', c.senderName || 'Ban Giám hiệu');
      form.set('to', c.smtpEmail);
      form.set('subject', '[Kiểm tra] Kết nối gửi TKB qua SMTP thành công');
      form.set('body', 'Xin chúc mừng!\nPhần mềm TKB-AllInOne đã kết nối thành công tới máy chủ SMTP (' + (c.smtpHost || 'smtp.gmail.com') + ').\nBạn có thể gửi Thời khóa biểu hàng loạt kèm ảnh/Excel/PDF ngay bây giờ.');
      form.set('attCount', '0');

      const resp = await fetch('/__smtp-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: form.toString()
      });
      const data = await resp.json();
      if (data && data.ok) {
        if (dom.smtpTestResult) {
          dom.smtpTestResult.className = 'sc-test-note ok';
          dom.smtpTestResult.textContent = '✓ Gửi thử thành công! Hãy kiểm tra hộp thư đến của ' + c.smtpEmail + '.';
        }
      } else {
        throw new Error((data && data.error) || 'Không thể gửi qua SMTP');
      }
    } catch (err) {
      if (dom.smtpTestResult) {
        dom.smtpTestResult.className = 'sc-test-note err';
        dom.smtpTestResult.textContent = '✕ Lỗi SMTP: ' + (err.message || err);
      }
    }
  }

  async function testGasConnection() {
    syncSenderCfgInputsToState();
    const url = modState.cfg.gasUrl;
    if (!url || !/^https:\/\/script\.google\.com\/macros\/s\//i.test(url)) {
      dom.gasTestResult.className = 'sc-test-note err';
      dom.gasTestResult.textContent =
        'Link chưa đúng dạng https://script.google.com/macros/s/.../exec';
      return;
    }

    dom.gasTestResult.className = 'sc-test-note wait';
    dom.gasTestResult.textContent = 'Đang kiểm tra kết nối tới Google Apps Script...';

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'ping' })
      });
      const data = await resp.json();
      if (data && data.ok) {
        dom.gasTestResult.className = 'sc-test-note ok';
        dom.gasTestResult.textContent = `✓ Kết nối thành công! Hạn mức Gmail còn lại hôm nay: ${data.remainingDailyQuota} email.`;
      } else {
        dom.gasTestResult.className = 'sc-test-note err';
        dom.gasTestResult.textContent = 'Lỗi phản hồi: ' + (data && data.error ? data.error : 'Không rõ');
      }
    } catch (err) {
      dom.gasTestResult.className = 'sc-test-note err';
      dom.gasTestResult.textContent =
        'Không kết nối được. Hãy kiểm tra quyền Web app ("Ai có quyền truy cập: Bất kỳ ai / Anyone"): ' +
        (err.message || err);
    }
  }

  async function buildEmailPayload(type, item, ctx) {
    const contact = getContact(type, item.name);
    if (!isValidEmailList(contact.email)) {
      throw new Error('Email không hợp lệ hoặc trống');
    }

    const attachImg = dom.chkEmailAttachImage ? !!dom.chkEmailAttachImage.checked : true;
    const attachXl = !!(dom.chkEmailAttachExcel && dom.chkEmailAttachExcel.checked);
    const attachPdf = !!(dom.chkEmailAttachPdf && dom.chkEmailAttachPdf.checked);
    const wantInline = !!(dom.chkEmailInlineImage && dom.chkEmailInlineImage.checked);
    if (!attachImg && !attachXl && !attachPdf && !wantInline) {
      throw new Error('Hãy chọn ít nhất 1 định dạng đính kèm (Ảnh / Excel / PDF)');
    }

    const pngFilename = ctx.buildPngFilename(type, item, new Set());
    const baseName = pngFilename.replace(/\.png$/i, '');

    let pngBase64 = '';
    let inlineBase64 = '';
    let inlineMime = 'image/png';
    const extraAttachments = [];

    if (attachImg || attachPdf || wantInline) {
      const offCanvas = document.createElement('canvas');
      global.CanvasRenderer.renderTimetableToCanvas(offCanvas, ctx.gridSpec, item.timetable, ctx.settings);
      if (attachImg) {
        const pngBlob = await global.CanvasRenderer.canvasToBlob(offCanvas);
        pngBase64 = await blobToBase64(pngBlob);
      }
      if (wantInline) {
        const maxInlineW = 1400;
        const scale = Math.min(1, maxInlineW / Math.max(1, offCanvas.width));
        const ic = document.createElement('canvas');
        ic.width = Math.max(1, Math.round(offCanvas.width * scale));
        ic.height = Math.max(1, Math.round(offCanvas.height * scale));
        const ictx = ic.getContext('2d');
        ictx.fillStyle = '#ffffff';
        ictx.fillRect(0, 0, ic.width, ic.height);
        ictx.drawImage(offCanvas, 0, 0, ic.width, ic.height);
        const jpgBlob = await new Promise((resolve) => ic.toBlob(resolve, 'image/jpeg', 0.88));
        if (jpgBlob) {
          inlineBase64 = await blobToBase64(jpgBlob);
          inlineMime = 'image/jpeg';
        } else if (pngBase64) {
          inlineBase64 = pngBase64;
        }
      }
      if (attachPdf && global.ZipExporter && global.ZipExporter.buildA4PdfBlob) {
        const jpegBytes = await global.ZipExporter.canvasToJpegBytes(offCanvas, 0.94);
        const pdfBlob = global.ZipExporter.buildA4PdfBlob([
          { jpegBytes, width: offCanvas.width, height: offCanvas.height }
        ]);
        const pdfBase64 = await blobToBase64(pdfBlob);
        extraAttachments.push({
          filename: `${baseName}.pdf`,
          mimeType: 'application/pdf',
          base64: pdfBase64
        });
      }
    }

    if (attachXl && global.ExcelTkbImporter && typeof global.ExcelTkbImporter.buildEntityExcelBlob === 'function') {
      const xlBlob = global.ExcelTkbImporter.buildEntityExcelBlob(type, item, ctx.gridSpec, ctx.settings);
      const xlBase64 = await blobToBase64(xlBlob);
      extraAttachments.push({
        filename: `${baseName}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        base64: xlBase64
      });
    }

    const groupAttachMode = dom.selEmailAttachGroupTkb ? dom.selEmailAttachGroupTkb.value : 'auto';
    const groupAtts = await resolveGroupTkbAttachments(groupAttachMode, type, item, ctx);
    groupAtts.forEach((ga) => extraAttachments.push(ga));

    if (modState.commonEmailAttachment && modState.commonEmailAttachment.base64) {
      extraAttachments.push({
        filename: modState.commonEmailAttachment.filename,
        mimeType: modState.commonEmailAttachment.mimeType || 'application/octet-stream',
        base64: modState.commonEmailAttachment.base64
      });
    }

    const subject = formatTemplate(modState.cfg.emailSubjectTpl, item, type, ctx.settings);
    const body = formatTemplate(modState.cfg.emailBodyTpl, item, type, ctx.settings);
    return { contact, attachImg, wantInline, pngFilename, pngBase64, inlineBase64, inlineMime, extraAttachments, subject, body };
  }

  async function postEmailViaSmtp(type, item, ctx) {
    const p = await buildEmailPayload(type, item, ctx);
    const c = modState.cfg;
    const allAtts = [];
    if (p.attachImg && p.pngBase64) {
      allAtts.push({ filename: p.pngFilename, mimeType: 'image/png', base64: p.pngBase64 });
    }
    p.extraAttachments.forEach((a) => allAtts.push(a));

    const recipients = p.contact.email.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
    for (const rcpt of recipients) {
      const form = new URLSearchParams();
      form.set('host', c.smtpHost || 'smtp.gmail.com');
      form.set('port', String(c.smtpPort || 587));
      form.set('enableSsl', c.smtpSsl !== false ? '1' : '0');
      form.set('username', c.smtpEmail || '');
      form.set('password', c.smtpPassword || '');
      form.set('senderName', c.senderName || '');
      form.set('to', rcpt);
      if (c.emailCc) form.set('cc', c.emailCc);
      if (c.emailBcc) form.set('bcc', c.emailBcc);
      form.set('subject', p.subject);
      form.set('body', p.body);
      if (p.wantInline && p.inlineBase64) {
        form.set('inlineImageBase64', p.inlineBase64);
        form.set('inlineMime', p.inlineMime || 'image/jpeg');
      }
      form.set('attCount', String(allAtts.length));
      allAtts.forEach((a, idx) => {
        form.set(`att${idx}Name`, a.filename);
        form.set(`att${idx}Mime`, a.mimeType);
        form.set(`att${idx}Base64`, a.base64);
      });

      const resp = await fetch('/__smtp-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: form.toString()
      });
      const data = await resp.json();
      if (!data || !data.ok) {
        throw new Error((data && data.error) || 'Lỗi gửi SMTP');
      }
    }
    return { ok: true };
  }

  async function postEmailViaGas(type, item, ctx) {
    const p = await buildEmailPayload(type, item, ctx);
    const resp = await fetch(modState.cfg.gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'sendEmail',
        to: p.contact.email,
        cc: modState.cfg.emailCc || '',
        bcc: modState.cfg.emailBcc || '',
        senderName: modState.cfg.senderName,
        subject: p.subject,
        body: p.body,
        filename: p.pngFilename,
        imageBase64: p.attachImg ? p.pngBase64 : '',
        attachments: p.extraAttachments
      })
    });

    const data = await resp.json();
    if (!data || !data.ok) {
      throw new Error((data && data.error) || 'Máy chủ Apps Script báo lỗi');
    }
    return data;
  }

  function validateEmailTransportReady(ctx) {
    if (modState.cfg.emailSendMode === 'gas') {
      if (!modState.cfg.gasUrl) {
        ctx.showToast('Vui lòng dán URL Google Apps Script trước khi gửi Email!');
        if (dom.inpGasUrl) dom.inpGasUrl.focus();
        return false;
      }
      return true;
    }
    if (!modState.cfg.smtpEmail || !modState.cfg.smtpPassword) {
      ctx.showToast('Vui lòng nhập Email gửi đi và Mật khẩu ứng dụng (App Password)!');
      if (!modState.cfg.smtpEmail && dom.inpSmtpEmail) dom.inpSmtpEmail.focus();
      else if (dom.inpSmtpPassword) dom.inpSmtpPassword.focus();
      return false;
    }
    return true;
  }

  const EMAIL_SENT_SIGS_KEY = 'fet_email_sent_sigs_v1';

  function quickHashStr(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function loadSentEmailSigs() {
    try {
      const raw = localStorage.getItem(EMAIL_SENT_SIGS_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (_) {}
    return {};
  }

  function saveSentEmailSigs(map) {
    try {
      localStorage.setItem(EMAIL_SENT_SIGS_KEY, JSON.stringify(map || {}));
    } catch (_) {}
  }

  function computeEmailSignature(type, item, ctx) {
    const contact = getContact(type, item.name);
    const emailNorm = String(contact.email || '').trim().toLowerCase();
    const subject = formatTemplate(modState.cfg.emailSubjectTpl, item, type, ctx.settings);
    const body = formatTemplate(modState.cfg.emailBodyTpl, item, type, ctx.settings);
    const attFlags = [
      dom.chkEmailAttachImage && dom.chkEmailAttachImage.checked ? '1' : '0',
      dom.chkEmailAttachExcel && dom.chkEmailAttachExcel.checked ? '1' : '0',
      dom.chkEmailAttachPdf && dom.chkEmailAttachPdf.checked ? '1' : '0',
      dom.selEmailAttachGroupTkb ? dom.selEmailAttachGroupTkb.value : 'auto',
      modState.commonEmailAttachment ? modState.commonEmailAttachment.filename : ''
    ].join('|');
    const effTt = (item.timetable && global.TkbHidePeriodsFilter && typeof global.TkbHidePeriodsFilter.applyToTimetable === 'function')
      ? global.TkbHidePeriodsFilter.applyToTimetable(item.timetable)
      : item.timetable;
    const cellsHash = quickHashStr(JSON.stringify((effTt && effTt.cells) || []));
    return quickHashStr(`${modState.sessionId || ''}|${emailNorm}|${subject}|${body}|${attFlags}|${cellsHash}`);
  }

  function getSentEmailRecord(type, item, ctx) {
    const map = loadSentEmailSigs();
    const rec = map[entityKey(type, item.name)];
    if (!rec) return null;
    const sig = computeEmailSignature(type, item, ctx);
    return rec.sig === sig ? rec : null;
  }

  function recordSentEmailSig(type, item, ctx) {
    const map = loadSentEmailSigs();
    const contact = getContact(type, item.name);
    map[entityKey(type, item.name)] = {
      sig: computeEmailSignature(type, item, ctx),
      email: String(contact.email || '').trim(),
      sentAt: new Date().toLocaleString('vi-VN')
    };
    saveSentEmailSigs(map);
  }

  async function sendSingleEmailTask(type, item) {
    const ctx = modState.ctxProvider();
    syncSenderCfgInputsToState();
    if (!validateEmailTransportReady(ctx)) return;

    const dupRec = getSentEmailRecord(type, item, ctx);
    if (dupRec) {
      const ok = global.showAppConfirm
        ? await global.showAppConfirm({
            title: 'Cảnh báo có thể trùng Email',
            message: `Email cùng nội dung & TKB đã được gửi tới "${dupRec.email}" (${dupRec.sentAt}).\n\nBạn có chắc chắn muốn gửi lại không?`,
            okText: '📤 Vẫn gửi lại',
            cancelText: 'Hủy',
            tone: 'warn'
          })
        : global.confirm(`Email cùng nội dung & TKB đã được gửi tới "${dupRec.email}" (${dupRec.sentAt}).\nBạn có chắc chắn muốn gửi lại không?`);
      if (!ok) return;
    }

    const k = entityKey(type, item.name);
    modState.emailRowStates.set(k, { state: 'sending', msg: 'Đang gửi...' });
    renderEmailPane(ctx);

    try {
      if (modState.cfg.emailSendMode === 'gas') {
        await postEmailViaGas(type, item, ctx);
      } else {
        await postEmailViaSmtp(type, item, ctx);
      }
      recordSentEmailSig(type, item, ctx);
      modState.emailRowStates.set(k, { state: 'sent', msg: '✓ Đã gửi' });
      ctx.showToast(`Đã gửi Email cho ${item.displayName || item.name}!`);
    } catch (err) {
      modState.emailRowStates.set(k, { state: 'error', msg: '✕ ' + (err.message || 'Lỗi') });
    }
    renderEmailPane(ctx);
  }

  async function sendEmailWithRetry(type, item, ctx) {
    const sendOnce = async () => {
      if (modState.cfg.emailSendMode === 'gas') {
        return await postEmailViaGas(type, item, ctx);
      }
      return await postEmailViaSmtp(type, item, ctx);
    };
    try {
      return await sendOnce();
    } catch (err) {
      const msg = String((err && err.message) || '');
      if (/không hợp lệ|App Password|Sai Email|Thiếu|chọn ít nhất|timed out|hết thời gian/i.test(msg)) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 1200));
      return await sendOnce();
    }
  }

  function openEmailPreviewPopup(preferredType, preferredName) {
    const ctx = modState.ctxProvider();
    syncSenderCfgInputsToState();
    const rows = getCombinedEntities(ctx);
    if (!rows.length) {
      ctx.showToast('Chưa có dữ liệu Lớp / Giáo viên để xem trước!');
      return;
    }
    let defaultIdx = -1;
    if (preferredType && preferredName) {
      defaultIdx = rows.findIndex((r) => r.type === preferredType && r.item.name === preferredName);
    }
    if (defaultIdx < 0) {
      defaultIdx = Math.max(0, rows.findIndex((r) => isValidEmailList(getContact(r.type, r.item.name).email)));
    }

    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:14px;';
    const card = document.createElement('div');
    card.style.cssText = 'background:#ffffff;border-radius:14px;max-width:860px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,0.3);font-family:inherit;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;';
    const safe = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const optsHtml = rows.map((r, idx) => {
      const tag = r.type === 'class' ? 'Lớp' : 'GV';
      const lbl = r.item.displayName || r.item.name;
      return `<option value="${idx}" ${idx === defaultIdx ? 'selected' : ''}>${tag}: ${safe(lbl)}</option>`;
    }).join('');

    card.innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <strong style="font-size:14.5px;color:#0f172a;">👁️ Xem trước Email thực tế</strong>
          <select id="selEmailPrevTarget" style="padding:4px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:12.5px;font-weight:700;background:#fff;">${optsHtml}</select>
        </div>
        <button type="button" id="btnCloseEmailPrev" style="border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:4px 11px;cursor:pointer;font-weight:700;font-size:12.5px;">✕ Đóng</button>
      </div>
      <div id="emailPrevMailBody" style="padding:16px 20px;overflow-y:auto;background:#f1f5f9;"></div>`;

    const renderTarget = (idx) => {
      const { type, item } = rows[idx] || rows[0];
      const contact = getContact(type, item.name);
      const subject = formatTemplate(modState.cfg.emailSubjectTpl, item, type, ctx.settings);
      const body = formatTemplate(modState.cfg.emailBodyTpl, item, type, ctx.settings);
      const baseName = ctx.buildPngFilename(type, item, new Set()).replace(/\.png$/i, '');

      const attChips = [];
      if (dom.chkEmailAttachImage && dom.chkEmailAttachImage.checked) attChips.push(`🖼️ ${baseName}.png`);
      if (dom.chkEmailAttachExcel && dom.chkEmailAttachExcel.checked) attChips.push(`📊 ${baseName}.xlsx`);
      if (dom.chkEmailAttachPdf && dom.chkEmailAttachPdf.checked) attChips.push(`📄 ${baseName}.pdf`);
      if (modState.commonEmailAttachment) attChips.push(`📎 ${modState.commonEmailAttachment.filename}`);

      let inlineImgUrl = '';
      const wantInline = (modState.cfg.emailSendMode !== 'gas') && (!dom.chkEmailInlineImage || dom.chkEmailInlineImage.checked);
      if (wantInline && global.CanvasRenderer && item.timetable) {
        try {
          const offCanvas = document.createElement('canvas');
          global.CanvasRenderer.renderTimetableToCanvas(offCanvas, ctx.gridSpec, item.timetable, ctx.settings);
          inlineImgUrl = offCanvas.toDataURL('image/jpeg', 0.88);
        } catch (_) {}
      }

      const senderLabel = modState.cfg.senderName || 'Ban Giám hiệu Nhà trường';
      const senderAddr = modState.cfg.smtpEmail || 'nha-truong@gmail.com';
      const avatarChar = (senderLabel.trim()[0] || 'T').toUpperCase();

      const bodyWrap = card.querySelector('#emailPrevMailBody');
      bodyWrap.innerHTML = `
        <div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:18px 20px;box-shadow:0 2px 10px rgba(15,23,42,0.05);">
          <div style="font-size:17px;font-weight:700;color:#0f172a;margin-bottom:12px;line-height:1.35;">${safe(subject)}</div>
          <div style="display:flex;align-items:flex-start;gap:10px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;margin-bottom:14px;">
            <div style="width:36px;height:36px;border-radius:50%;background:#2563eb;color:#fff;font-weight:700;font-size:15px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${safe(avatarChar)}</div>
            <div style="font-size:12.5px;line-height:1.5;color:#334155;min-width:0;">
              <div><strong style="color:#0f172a;">${safe(senderLabel)}</strong> <span style="color:#64748b;">&lt;${safe(senderAddr)}&gt;</span></div>
              <div>tới: <strong>${safe(contact.email || '(Chưa có email)')}</strong></div>
              ${modState.cfg.emailCc ? `<div>CC: ${safe(modState.cfg.emailCc)}</div>` : ''}
              ${modState.cfg.emailBcc ? `<div>BCC: ${safe(modState.cfg.emailBcc)}</div>` : ''}
            </div>
          </div>
          <div style="font-size:13.5px;line-height:1.6;color:#1e293b;white-space:pre-wrap;">${safe(body)}</div>
          ${inlineImgUrl ? `<div style="margin-top:14px;"><img src="${inlineImgUrl}" alt="Thời khóa biểu" style="max-width:100%;height:auto;border:1px solid #cbd5e1;border-radius:8px;display:block;" /></div>` : ''}
          ${attChips.length ? `
            <div style="margin-top:16px;padding-top:12px;border-top:1px dashed #cbd5e1;">
              <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:6px;">Tệp đính kèm (${attChips.length}):</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${attChips.map((c) => `<span style="display:inline-flex;align-items:center;padding:5px 10px;border-radius:8px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px;font-weight:600;color:#1e293b;">${safe(c)}</span>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
    };

    renderTarget(defaultIdx);
    card.querySelector('#selEmailPrevTarget').addEventListener('change', (e) => {
      renderTarget(Number(e.target.value) || 0);
    });
    ov.appendChild(card);
    // Không tự đóng popup khi click vào vùng tối nền
    card.querySelector('#btnCloseEmailPrev').addEventListener('click', () => ov.remove());
    document.body.appendChild(ov);
  }

  async function runBatchEmailSend(mode) {
    if (modState.isBatchSending) return;
    const onlyChecked = mode === 'checked';
    const onlyFailed = mode === 'retryFailed';
    const ctx = modState.ctxProvider();
    syncSenderCfgInputsToState();
    if (!validateEmailTransportReady(ctx)) return;

    const queue = [];
    const dupItems = [];
    const batchSeenSigs = new Set();
    const pushIfEligible = (type, item) => {
      if (!matchesDeptFilter(type, item, ctx)) return;
      if (!isValidEmailList(getContact(type, item.name).email)) return;
      if (onlyChecked && !item.checked) return;
      if (onlyFailed) {
        const st = modState.emailRowStates.get(entityKey(type, item.name));
        if (!st || st.state !== 'error') return;
        queue.push({ type, item });
        return;
      }
      const sig = computeEmailSignature(type, item, ctx);
      if (batchSeenSigs.has(sig) || getSentEmailRecord(type, item, ctx)) {
        dupItems.push({ type, item });
        return;
      }
      batchSeenSigs.add(sig);
      queue.push({ type, item });
    };
    if (modState.entityFilter === 'all' || modState.entityFilter === 'class') {
      ctx.classesList.forEach((c) => pushIfEligible('class', c));
    }
    if (modState.entityFilter === 'all' || modState.entityFilter === 'teacher') {
      ctx.teachersList.forEach((t) => pushIfEligible('teacher', t));
    }

    if (onlyChecked && dupItems.length > 0) {
      const msg = `Có ${dupItems.length} mục đã được gửi trước đó với nội dung tương tự (có thể bị trùng).\n\nBạn vẫn muốn gửi lại ${dupItems.length} mục này không?`;
      const okResend = global.showAppConfirm
        ? await global.showAppConfirm({
            title: 'Cảnh báo có thể trùng Email',
            message: msg,
            okText: '📤 Vẫn gửi lại',
            cancelText: 'Hủy',
            tone: 'warn'
          })
        : window.confirm(msg);
      if (!okResend) return;
      dupItems.forEach((d) => queue.push(d));
    } else if (!onlyChecked && !onlyFailed && dupItems.length > 0) {
      if (queue.length === 0) {
        const msgAll = `Tất cả ${dupItems.length} mục đều đã được gửi trước đó với nội dung tương tự (có thể bị trùng).\n\nBạn có muốn gửi lại toàn bộ ${dupItems.length} mục này không?`;
        const okResendAll = global.showAppConfirm
          ? await global.showAppConfirm({
              title: 'Cảnh báo gửi lại toàn bộ Email',
              message: msgAll,
              okText: '📤 Vẫn gửi lại tất cả',
              cancelText: 'Hủy',
              tone: 'warn'
            })
          : window.confirm(msgAll);
        if (!okResendAll) {
          dupItems.forEach((d) => modState.emailRowStates.set(entityKey(d.type, d.item.name), { state: 'sent', msg: '✓ Đã gửi (đã bỏ qua)' }));
          renderEmailPane(ctx);
          return;
        }
        dupItems.forEach((d) => queue.push(d));
      } else {
        dupItems.forEach((d) => modState.emailRowStates.set(entityKey(d.type, d.item.name), { state: 'sent', msg: '✓ Đã gửi (tránh trùng)' }));
        ctx.showToast(`Đã tự động bỏ qua ${dupItems.length} mục trùng nội dung đã gửi, đang gửi ${queue.length} mục mới...`);
      }
    }

    if (queue.length === 0) {
      ctx.showToast(onlyFailed ? 'Không có dòng lỗi nào cần gửi lại!' : 'Không có Lớp / GV nào có địa chỉ Email hợp lệ để gửi!');
      return;
    }

    modState.isBatchSending = true;
    modState.cancelBatchRequested = false;
    dom.btnSendEmailAll.disabled = true;
    dom.btnSendEmailChecked.disabled = true;
    if (dom.btnRetryFailedEmails) dom.btnRetryFailedEmails.disabled = true;
    dom.btnStopEmailBatch.style.display = 'inline-flex';
    dom.emailBatchProgressWrap.style.display = 'block';

    let okCount = 0;
    let errCount = 0;
    let doneCount = 0;
    let lastErrorMsg = '';
    const speedVal = String(modState.cfg.emailDelayMs || '200');
    const isSmtp = modState.cfg.emailSendMode !== 'gas';
    const workerCount = (isSmtp && speedVal === 'fast2') ? 2 : 1;
    const seqDelayMs = workerCount === 1 ? (parseInt(speedVal, 10) || 200) : 150;

    let nextIndex = 0;
    let renderScheduled = false;
    const scheduleRender = () => {
      if (renderScheduled) return;
      renderScheduled = true;
      setTimeout(() => {
        renderScheduled = false;
        renderEmailPane(ctx);
      }, 80);
    };

    const runWorker = async () => {
      while (!modState.cancelBatchRequested) {
        const idx = nextIndex++;
        if (idx >= queue.length) break;

        const { type, item } = queue[idx];
        const k = entityKey(type, item.name);
        modState.emailRowStates.set(k, { state: 'sending', msg: 'Đang gửi...' });
        scheduleRender();

        try {
          await sendEmailWithRetry(type, item, ctx);
          recordSentEmailSig(type, item, ctx);
          okCount++;
          modState.emailRowStates.set(k, { state: 'sent', msg: '✓ Đã gửi' });
        } catch (err) {
          errCount++;
          lastErrorMsg = (err && err.message) || 'Lỗi';
          modState.emailRowStates.set(k, { state: 'error', msg: '✕ ' + lastErrorMsg });
        }

        doneCount++;
        const pct = Math.round((doneCount / queue.length) * 100);
        dom.emailBatchProgressFill.style.width = `${pct}%`;
        dom.emailBatchProgressText.textContent = `Đã xử lý ${doneCount}/${queue.length} (✓ ${okCount} thành công${errCount ? `, ✕ ${errCount} lỗi` : ''})...`;
        scheduleRender();

        if (!modState.cancelBatchRequested && nextIndex < queue.length && seqDelayMs > 0) {
          await new Promise((r) => setTimeout(r, seqDelayMs));
        }
      }
    };

    const workers = [];
    for (let w = 0; w < workerCount; w++) {
      workers.push(runWorker());
    }
    await Promise.all(workers);

    if (modState.cancelBatchRequested) {
      ctx.showToast(`Đã dừng gửi Email (${okCount} thành công).`);
    }

    dom.emailBatchProgressFill.style.width = '100%';
    dom.emailBatchProgressText.textContent = `Hoàn tất: ${okCount} gửi thành công, ${errCount} lỗi.${lastErrorMsg ? ` (Chi tiết lỗi: ${lastErrorMsg})` : ''}`;

    modState.isBatchSending = false;
    dom.btnSendEmailAll.disabled = false;
    dom.btnSendEmailChecked.disabled = false;
    if (dom.btnRetryFailedEmails) dom.btnRetryFailedEmails.disabled = false;
    dom.btnStopEmailBatch.style.display = 'none';
    renderEmailPane(ctx);
    ctx.showToast(`Đã gửi xong ${okCount}/${queue.length} email!`);
  }

  function renderDirectoryPane(ctx) {
    const rows = getCombinedEntities(ctx);
    dom.scDirectoryList.innerHTML = '';

    if (rows.length === 0) {
      dom.scDirectoryList.innerHTML =
        '<div class="sc-empty">Không có Lớp hoặc Giáo viên nào khớp bộ lọc.</div>';
      return;
    }

    const depts = global.ToChuyenMon && global.ToChuyenMon.getDepartments
      ? global.ToChuyenMon.getDepartments().map((d) => d.name)
      : [];

    const frag = document.createDocumentFragment();
    rows.forEach(({ type, item }) => {
      const contact = getContact(type, item.name);
      const row = document.createElement('div');
      row.className = 'sc-dir-row';

      const nameCol = document.createElement('div');
      nameCol.className = 'sc-row-info';

      const badge = document.createElement('span');
      badge.className = 'sc-role-tag ' + (type === 'class' ? 'tag-class' : 'tag-teacher');
      badge.textContent = type === 'class' ? 'Lớp' : 'GV';

      const title = document.createElement('span');
      title.className = 'sc-entity-title';
      title.textContent = item.displayName || item.name;
      title.title = 'Bấm để xem trước Email của ' + (item.displayName || item.name);
      title.style.cssText = 'cursor:pointer;color:#1d4ed8;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:2px;';
      title.addEventListener('click', () => openEmailPreviewPopup(type, item.name));
      title.title = item.name;

      nameCol.appendChild(badge);
      nameCol.appendChild(title);

      let subjsSet = null;
      let staffRec = null;
      if (type === 'teacher' && global.ToChuyenMon && global.ToChuyenMon.findStaffForTeacher) {
        subjsSet = new Set();
        const cells = item.timetable && item.timetable.cells;
        if (Array.isArray(cells)) {
          cells.forEach((sess) => (sess || []).forEach((r) => (r || []).forEach((c) => (c || []).forEach((it) => {
            if (it && it.subject) subjsSet.add(it.subject);
          }))));
        }
        staffRec = global.ToChuyenMon.findStaffForTeacher(item.name, item.displayName || item.name, subjsSet);
        if (staffRec && staffRec.role && staffRec.role !== 'Giáo viên') {
          const roleTag = document.createElement('span');
          roleTag.style.cssText = 'font-size:10px;color:#2563eb;font-weight:700;background:#eff6ff;padding:1px 5px;border-radius:6px;white-space:nowrap;';
          roleTag.textContent = staffRec.role
            .replace('Tổ trưởng chuyên môn', 'TTCM')
            .replace('Tổ phó chuyên môn', 'TPCM')
            .replace('Phó hiệu trưởng', 'PHT')
            .replace('Hiệu trưởng', 'HT');
          roleTag.title = staffRec.role;
          nameCol.appendChild(roleTag);
        }
      }

      const genderSel = document.createElement('select');
      genderSel.className = 'sc-inline-input sc-gender-select';
      if (type === 'teacher') {
        genderSel.innerHTML = '<option value="">-- Giới tính --</option><option value="Nam">Thầy (Nam)</option><option value="Nữ">Cô (Nữ)</option>';
        genderSel.value = normalizeGender(contact.gender);
        genderSel.addEventListener('change', () => {
          setContactField(type, item.name, 'gender', genderSel.value);
        });
      } else {
        genderSel.innerHTML = '<option value="">Lớp học</option>';
        genderSel.disabled = true;
        genderSel.style.opacity = '0.55';
      }

      const deptSel = document.createElement('select');
      deptSel.className = 'sc-inline-input';
      if (type === 'teacher') {
        deptSel.innerHTML =
          '<option value="">-- Tổ chuyên môn --</option>' +
          depts.map((d) => `<option value="${d.replace(/"/g, '&quot;')}">${d}</option>`).join('');
        deptSel.value = staffRec ? staffRec.dept : '';
        deptSel.addEventListener('change', () => {
          if (global.ToChuyenMon && global.ToChuyenMon.setTeacherDept) {
            global.ToChuyenMon.setTeacherDept(item.name, item.displayName || item.name, subjsSet, deptSel.value);
            if (ctx.showToast) ctx.showToast(`✓ Đã cập nhật tổ cho ${item.displayName || item.name}`);
          }
        });
      } else {
        deptSel.innerHTML = '<option value="">—</option>';
        deptSel.disabled = true;
        deptSel.style.opacity = '0.55';
      }

      const emailInp = document.createElement('input');
      emailInp.type = 'text';
      emailInp.className = 'sc-inline-input';
      emailInp.placeholder = 'Email...';
      emailInp.value = contact.email || '';
      emailInp.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
        e.preventDefault();
        setContactField(type, item.name, 'email', emailInp.value);
        stepTableColumnInput(emailInp, e.key === 'ArrowUp' ? -1 : 1, 0);
      });
      emailInp.addEventListener('change', () => {
        setContactField(type, item.name, 'email', emailInp.value);
      });

      const zaloInp = document.createElement('input');
      zaloInp.type = 'text';
      zaloInp.className = 'sc-inline-input';
      zaloInp.placeholder = 'SĐT Zalo...';
      zaloInp.value = contact.zalo || '';
      zaloInp.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
        e.preventDefault();
        setContactField(type, item.name, 'zalo', zaloInp.value);
        stepTableColumnInput(zaloInp, e.key === 'ArrowUp' ? -1 : 1, 1);
      });
      zaloInp.addEventListener('change', () => {
        setContactField(type, item.name, 'zalo', zaloInp.value);
      });

      row.appendChild(nameCol);
      row.appendChild(genderSel);
      row.appendChild(deptSel);
      row.appendChild(emailInp);
      row.appendChild(zaloInp);
      frag.appendChild(row);
    });

    dom.scDirectoryList.appendChild(frag);
  }

  function buildEntityLookup(ctx) {
    const lookup = new Map();
    ctx.classesList.forEach((c) => {
      lookup.set(normalizeTextKey(c.name), { type: 'class', name: c.name });
      if (c.displayName) lookup.set(normalizeTextKey(c.displayName), { type: 'class', name: c.name });
    });
    ctx.teachersList.forEach((t) => {
      lookup.set(normalizeTextKey(t.name), { type: 'teacher', name: t.name });
      if (t.displayName) lookup.set(normalizeTextKey(t.displayName), { type: 'teacher', name: t.name });
    });
    return lookup;
  }

  function importContactMatrix(rows, ctx, outMeta) {
    const lookup = buildEntityLookup(ctx);
    let matched = 0;

    // Detect optional Tổ chuyên môn / Chức vụ / Môn dạy header columns
    let colDept = -1, colRole = -1, colSubj = -1, colNamePref = -1, headerRowIdx = -1;
    for (let r = 0; r < Math.min(6, rows.length); r++) {
      const lower = (rows[r] || []).map((c) => String(c == null ? '' : c).trim().toLowerCase());
      const dIdx = lower.findIndex((c) => c.includes('tổ bộ môn') || c.includes('tổ chuyên môn') || c === 'tổ');
      if (dIdx >= 0) {
        headerRowIdx = r;
        colDept = dIdx;
        colRole = lower.findIndex((c) => c.includes('chức vụ'));
        colSubj = lower.findIndex((c) => c.includes('môn dạy') || c === 'môn');
        colNamePref = lower.findIndex((c) => c.includes('tên hiển thị') || c.includes('họ và tên') || c.includes('họ tên'));
        break;
      }
    }
    const parsedDeptStaff = [];

    rows.forEach((colsRaw, rIdx) => {
      const cols = (colsRaw || []).map((s) => String(s == null ? '' : s).trim());
      if (cols.length < 2) return;

      // Skip obvious header rows
      const joinedHeader = cols.join(' ').toLowerCase();
      if (
        rIdx === headerRowIdx ||
        (rIdx === 0 &&
          (joinedHeader.includes('email') || joinedHeader.includes('zalo') || joinedHeader.includes('mã fet') || joinedHeader.includes('tổ bộ môn') || joinedHeader.includes('tổ chuyên môn')))
      ) {
        return;
      }

      if (colDept >= 0) {
        const deptVal = String(cols[colDept] || '').trim();
        const staffName = colNamePref >= 0 ? String(cols[colNamePref] || '').trim() : String(cols[1] || cols[0] || '').trim();
        const roleVal = colRole >= 0 ? String(cols[colRole] || '').trim() : 'Giáo viên';
        const subjVal = colSubj >= 0 ? String(cols[colSubj] || '').trim() : '';
        if (staffName && deptVal && !/^văn phòng$/i.test(deptVal)) {
          parsedDeptStaff.push({
            name: staffName,
            dept: deptVal,
            role: roleVal || 'Giáo viên',
            subject: subjVal
          });
        }
      }

      // Find which column matches a known Class or Teacher (supports both 3-col custom and 9-col unified template)
      let target = null;
      let targetColIdx = -1;
      for (let i = 0; i < Math.min(cols.length, 4); i++) {
        const cell = cols[i];
        if (!cell || cell.includes('@')) continue;
        const found = lookup.get(normalizeTextKey(cell));
        if (found) {
          target = found;
          targetColIdx = i;
          break;
        }
      }
      if (!target) return;

      let emailVal = '';
      let zaloVal = '';
      let genderVal = '';
      for (let i = 0; i < cols.length; i++) {
        if (i === targetColIdx || i === colDept || i === colRole || i === colSubj) continue;
        const cell = cols[i];
        if (!cell) continue;
        if (cell.includes('@')) {
          emailVal = emailVal ? `${emailVal}, ${cell}` : cell;
        } else {
          const g = normalizeGender(cell);
          if (g && target.type === 'teacher') {
            genderVal = g;
            continue;
          }
          const cleanDigits = cell.replace(/[\s.-]/g, '');
          if (/^\+?\d{7,15}$/.test(cleanDigits)) {
            zaloVal = normalizeZaloPhone(cell);
          }
        }
      }

      if (emailVal) setContactField(target.type, target.name, 'email', emailVal);
      if (zaloVal) setContactField(target.type, target.name, 'zalo', zaloVal);
      if (genderVal) setContactField(target.type, target.name, 'gender', genderVal);
      if (emailVal || zaloVal || genderVal) matched++;
    });

    if (parsedDeptStaff.length > 0 && global.ToChuyenMon && typeof global.ToChuyenMon.saveStaffList === 'function') {
      global.ToChuyenMon.saveStaffList(parsedDeptStaff);
      if (outMeta) outMeta.deptCount = parsedDeptStaff.length;
    }

    return matched;
  }

  function applyBulkContactPaste() {
    const ctx = modState.ctxProvider();
    const raw = dom.scContactBulkText.value || '';
    const lines = raw.split(/\r?\n/).filter((l) => l.trim() !== '');
    const rows = lines.map((line) =>
      line.includes('\t')
        ? line.split('\t').map((s) => s.trim())
        : line.split(/[;|,]/).map((s) => s.trim())
    );

    const matched = importContactMatrix(rows, ctx);

    if (matched > 0) {
      dom.scContactBulkBox.classList.remove('open');
      dom.scContactBulkText.value = '';
      renderDirectoryPane(ctx);
      ctx.showToast(`Đã cập nhật danh bạ cho ${matched} Lớp / Giáo viên!`);
    } else {
      const msg = 'Chưa khớp được dòng nào! Hãy kiểm tra tên Lớp hoặc Giáo viên trùng với danh sách đang có.';
      if (global.showAppAlert) global.showAppAlert(msg, 'Chưa khớp dữ liệu', 'warn');
      else alert(msg);
    }
  }

  function downloadExcelTemplate() {
    const ctx = modState.ctxProvider();
    if (!global.XlsxHelper) {
      ctx.showToast('Thiếu module XlsxHelper.');
      return;
    }

    const rows = [
      ['Loại', 'Mã FET (Không sửa)', 'Tên hiển thị', 'Giới tính (Nam/Nữ)', 'Tổ chuyên môn', 'Chức vụ', 'Môn dạy', 'Email', 'Số điện thoại Zalo']
    ];

    (ctx.classesList || []).forEach((c) => {
      const ct = getContact('class', c.name);
      rows.push(['Lớp', c.name, c.displayName || c.name, '', '', '', '', ct.email || '', ct.zalo || '']);
    });

    const teachers = ctx.teachersList || [];
    if (teachers.length > 0) {
      teachers.forEach((t) => {
        const ct = getContact('teacher', t.name);
        const subjsSet = new Set();
        const cells = t.timetable && t.timetable.cells;
        if (Array.isArray(cells)) {
          cells.forEach((sess) => (sess || []).forEach((r) => (r || []).forEach((c) => (c || []).forEach((it) => {
            if (it && it.subject) subjsSet.add(it.subject);
          }))));
        }
        const staffRec = global.ToChuyenMon && global.ToChuyenMon.findStaffForTeacher
          ? global.ToChuyenMon.findStaffForTeacher(t.name, t.displayName || t.name, subjsSet)
          : null;
        rows.push([
          'Giáo viên',
          t.name,
          t.displayName || t.name,
          ct.gender || '',
          staffRec ? staffRec.dept : '',
          staffRec ? staffRec.role : 'Giáo viên',
          (staffRec && staffRec.subject) ? staffRec.subject : Array.from(subjsSet).join(', '),
          ct.email || '',
          ct.zalo || ''
        ]);
      });
    } else if (global.ToChuyenMon && global.ToChuyenMon.loadStaffList) {
      global.ToChuyenMon.loadStaffList().forEach((st) => {
        const ct = getContact('teacher', st.name);
        rows.push([
          'Giáo viên',
          st.name,
          st.name,
          ct.gender || '',
          st.dept || '',
          st.role || 'Giáo viên',
          st.subject || '',
          ct.email || '',
          ct.zalo || ''
        ]);
      });
    }

    const blob = global.XlsxHelper.buildXlsxBlob(rows, 'Danh Ba To CM', [12, 22, 26, 16, 26, 20, 20, 28, 20]);
    global.ZipExporter.triggerBlobDownload(blob, 'Mau danh ba To chuyen mon.xlsx');
    ctx.showToast(`Đã tải file Excel mẫu gộp (gồm ${rows.length - 1} Lớp & Giáo viên + Tổ CM)!`);
  }

  function openModal(initialTab, startFullscreen, inlineMode) {
    if (!modState.ctxProvider) return;
    const ctx = modState.ctxProvider();

    if (initialTab === 'send') {
      modState.activeModalTab = modState.lastSendChannel || 'zalo';
    } else if (initialTab) {
      modState.activeModalTab = initialTab;
      if (initialTab === 'zalo' || initialTab === 'email') {
        modState.lastSendChannel = initialTab;
      }
    }

    if (dom.sendCenterModal) {
      dom.sendCenterModal.classList.toggle('inline-tab-mode', !!inlineMode);
    }

    const card = dom.sendCenterModal && dom.sendCenterModal.querySelector('.modal-card-xl');
    if (card) {
      const wantFull = !inlineMode && startFullscreen !== false;
      card.classList.toggle('is-fullscreen', wantFull);
      if (dom.btnToggleSendCenterFull) {
        dom.btnToggleSendCenterFull.textContent = wantFull ? '🗗 Thu nhỏ' : '⛶ Phóng to';
      }
    }

    dom.inpGasUrl.value = modState.cfg.gasUrl || '';
    if (dom.selEmailSendMode) dom.selEmailSendMode.value = modState.cfg.emailSendMode === 'gas' ? 'gas' : 'smtp';
    if (dom.selSmtpPreset) dom.selSmtpPreset.value = modState.cfg.smtpPreset || 'gmail';
    if (dom.inpSmtpEmail) dom.inpSmtpEmail.value = modState.cfg.smtpEmail || '';
    if (dom.inpSmtpPassword) dom.inpSmtpPassword.value = modState.cfg.smtpPassword || '';
    if (dom.inpSmtpHost) dom.inpSmtpHost.value = modState.cfg.smtpHost || 'smtp.gmail.com';
    if (dom.inpSmtpPort) dom.inpSmtpPort.value = String(modState.cfg.smtpPort || 587);
    if (dom.chkSmtpSsl) dom.chkSmtpSsl.checked = modState.cfg.smtpSsl !== false;
    if (dom.chkEmailInlineImage) dom.chkEmailInlineImage.checked = modState.cfg.emailInlineImage !== false;
    if (dom.chkSaveSmtpPass) dom.chkSaveSmtpPass.checked = modState.cfg.saveSmtpPassword !== false;
    syncEmailModeUI();
    const syncAccountFoldState = () => {
      const mode = modState.cfg.emailSendMode === 'gas' ? 'gas' : 'smtp';
      const hasSmtp = !!(modState.cfg.smtpEmail && modState.cfg.smtpPassword);
      const hasGas = !!(modState.cfg.gasUrl && modState.cfg.gasUrl.trim());
      const isReady = mode === 'gas' ? hasGas : hasSmtp;
      const acctFold = document.getElementById('emailAccountFold');
      const acctSum = document.getElementById('emailAccountFoldSummary');
      if (acctFold && acctFold.tagName === 'DETAILS') {
        acctFold.open = !isReady;
      }
      if (acctSum) {
        if (mode === 'gas') {
          acctSum.textContent = hasGas
            ? '1️⃣ Tài khoản gửi: Google Apps Script (đã kết nối • bấm chỉnh sửa)'
            : '1️⃣ Tài khoản & Phương thức gửi (chưa nhập link Apps Script)';
        } else {
          acctSum.textContent = hasSmtp
            ? `1️⃣ Tài khoản gửi: ${modState.cfg.smtpEmail} • SMTP (bấm chỉnh sửa)`
            : '1️⃣ Tài khoản & Phương thức gửi (chưa cấu hình SMTP)';
        }
      }
      const smtpWrapEl = document.getElementById('emailSmtpConfigWrap');
      if (smtpWrapEl && smtpWrapEl.tagName === 'DETAILS') {
        smtpWrapEl.open = true;
        const sumEl = smtpWrapEl.querySelector('summary');
        if (sumEl) {
          sumEl.textContent = hasSmtp
            ? `⚙️ Tài khoản gửi: ${modState.cfg.smtpEmail}`
            : '⚙️ Tài khoản Gmail / SMTP gửi đi';
        }
      }
    };
    syncAccountFoldState();
    restoreSmtpCfgFromDiskIfNeeded().then(() => {
      if (dom.inpSmtpEmail && !dom.inpSmtpEmail.value && modState.cfg.smtpEmail) dom.inpSmtpEmail.value = modState.cfg.smtpEmail;
      if (dom.inpSmtpPassword && !dom.inpSmtpPassword.value && modState.cfg.smtpPassword) dom.inpSmtpPassword.value = modState.cfg.smtpPassword;
      if (dom.inpEmailCc && !dom.inpEmailCc.value && modState.cfg.emailCc) dom.inpEmailCc.value = modState.cfg.emailCc;
      if (dom.inpEmailBcc && !dom.inpEmailBcc.value && modState.cfg.emailBcc) dom.inpEmailBcc.value = modState.cfg.emailBcc;
      syncAccountFoldState();
    });

    dom.inpSenderName.value = modState.cfg.senderName || '';
    dom.inpEmailSubject.value = modState.cfg.emailSubjectTpl || DEFAULT_SENDER_CFG.emailSubjectTpl;
    dom.inpEmailBody.value = modState.cfg.emailBodyTpl || DEFAULT_SENDER_CFG.emailBodyTpl;
    if (dom.inpEmailCc) dom.inpEmailCc.value = modState.cfg.emailCc || '';
    if (dom.inpEmailBcc) dom.inpEmailBcc.value = modState.cfg.emailBcc || '';
    if (dom.selEmailDelayMs) dom.selEmailDelayMs.value = String(modState.cfg.emailDelayMs || '200');
    syncCommonEmailFileUI();
    if (dom.chkEmailAttachImage) dom.chkEmailAttachImage.checked = modState.cfg.emailAttachImage !== false;
    if (dom.chkEmailAttachExcel) dom.chkEmailAttachExcel.checked = !!modState.cfg.emailAttachExcel;
    if (dom.chkEmailAttachPdf) dom.chkEmailAttachPdf.checked = !!modState.cfg.emailAttachPdf;

    if (dom.gasSourcePreview && !dom.gasSourcePreview.value) {
      dom.gasSourcePreview.value = GAS_SOURCE_CODE;
    }

    renderActiveTabContent();
    dom.sendCenterModal.classList.add('visible');
  }

  function closeModal() {
    if (modState.isBatchSending) {
      modState.cancelBatchRequested = true;
    }
    dom.sendCenterModal.classList.remove('visible');
  }

  const ZALO_CFG_STORAGE_KEY = 'fet_zalo_pc_cfg_v1';

  function loadZaloPcCfg() {
    try {
      const raw = localStorage.getItem(ZALO_CFG_STORAGE_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        if (dom.cmbZaloOpenMethod && obj.openMethod) {
          dom.cmbZaloOpenMethod.value = obj.openMethod === 'direct' ? 'zalouri' : obj.openMethod;
        }
        if (dom.numZaloDelayMs && obj.delayMs) dom.numZaloDelayMs.value = obj.delayMs;
        if (dom.inpZaloMsgTeacher && typeof obj.msgTeacher === 'string') dom.inpZaloMsgTeacher.value = obj.msgTeacher;
        if (dom.inpZaloMsgClass && typeof obj.msgClass === 'string') dom.inpZaloMsgClass.value = obj.msgClass;
        if (dom.chkZaloAttachImage && typeof obj.attachImage === 'boolean') dom.chkZaloAttachImage.checked = obj.attachImage;
        if (dom.chkZaloAttachExcel && typeof obj.attachExcel === 'boolean') dom.chkZaloAttachExcel.checked = obj.attachExcel;
        if (dom.chkZaloAttachPdf && typeof obj.attachPdf === 'boolean') dom.chkZaloAttachPdf.checked = obj.attachPdf;
        if (dom.chkZaloAutoSend || dom.chkZaloAutoSendQuick) {
          syncZaloAutoSendUI(!!obj.autoSend);
        }
      }
    } catch (_) {}
    updateZaloConfigSummary();
  }

  function saveZaloPcCfg(showNotice) {
    try {
      const obj = {
        openMethod: dom.cmbZaloOpenMethod ? dom.cmbZaloOpenMethod.value : 'zalouri',
        delayMs: dom.numZaloDelayMs ? parseInt(dom.numZaloDelayMs.value, 10) || 2000 : 2000,
        msgTeacher: dom.inpZaloMsgTeacher ? dom.inpZaloMsgTeacher.value : '',
        msgClass: dom.inpZaloMsgClass ? dom.inpZaloMsgClass.value : '',
        autoSend: !!(dom.chkZaloAutoSend && dom.chkZaloAutoSend.checked),
        attachImage: dom.chkZaloAttachImage ? !!dom.chkZaloAttachImage.checked : true,
        attachExcel: !!(dom.chkZaloAttachExcel && dom.chkZaloAttachExcel.checked),
        attachPdf: !!(dom.chkZaloAttachPdf && dom.chkZaloAttachPdf.checked)
      };
      localStorage.setItem(ZALO_CFG_STORAGE_KEY, JSON.stringify(obj));
      localStorage.setItem('tkb_zalo_auto_enter', obj.autoSend ? '1' : '0');
      localStorage.setItem('tkb_zalo_delay_ms', String(obj.delayMs));
      updateZaloConfigSummary();
      if (showNotice && modState.ctxProvider) {
        modState.ctxProvider().showToast('✓ Đã lưu & bảo lưu cấu hình Zalo PC!');
      }
    } catch (_) {}
  }

  function init(ctxProvider) {
    modState.ctxProvider = ctxProvider;
    cacheElements();
    loadZaloPcCfg();

    if (!dom.btnOpenSendCenter) return;

    if (dom.btnOpenSendCenter) {
      dom.btnOpenSendCenter.addEventListener('click', () => {
        const navBtn = document.querySelector('.main-nav-tab[data-main-tab="zalo"]');
        if (navBtn) navBtn.click();
        else openModal('zalo', false, true);
      });
    }
    dom.btnCloseSendCenterX.addEventListener('click', closeModal);
    dom.btnCloseSendCenter.addEventListener('click', closeModal);

    if (dom.btnToggleSendCenterFull) {
      dom.btnToggleSendCenterFull.addEventListener('click', () => {
        const card = dom.sendCenterModal && dom.sendCenterModal.querySelector('.modal-card-xl');
        if (!card) return;
        const isFull = card.classList.toggle('is-fullscreen');
        dom.btnToggleSendCenterFull.textContent = isFull ? '🗗 Thu nhỏ' : '⛶ Phóng to';
      });
    }

    dom.scTabZalo.addEventListener('click', () => {
      modState.activeModalTab = 'zalo';
      modState.lastSendChannel = 'zalo';
      renderActiveTabContent();
    });
    const channelPillsWrapInit = document.getElementById('scChannelPills');
    if (channelPillsWrapInit) {
      channelPillsWrapInit.querySelectorAll('.sc-channel-pill[data-channel]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ch = btn.dataset.channel === 'email' ? 'email' : 'zalo';
          modState.activeModalTab = ch;
          modState.lastSendChannel = ch;
          renderActiveTabContent();
        });
      });
    }
    if (dom.scTabZaloConfig) {
      dom.scTabZaloConfig.addEventListener('click', () => {
        modState.activeModalTab = 'zalo-config';
        renderActiveTabContent();
      });
    }
    if (dom.btnGoZaloConfig) {
      dom.btnGoZaloConfig.addEventListener('click', () => {
        modState.activeModalTab = 'zalo-config';
        renderActiveTabContent();
      });
    }
    if (dom.btnBackToZaloSendTop) {
      dom.btnBackToZaloSendTop.addEventListener('click', () => {
        modState.activeModalTab = 'zalo';
        renderActiveTabContent();
      });
    }
    if (dom.cmbZaloOpenMethod) dom.cmbZaloOpenMethod.addEventListener('change', () => saveZaloPcCfg(false));
    if (dom.numZaloDelayMs) dom.numZaloDelayMs.addEventListener('change', () => saveZaloPcCfg(false));
    if (dom.inpZaloMsgTeacher) dom.inpZaloMsgTeacher.addEventListener('input', () => saveZaloPcCfg(false));
    if (dom.inpZaloMsgClass) dom.inpZaloMsgClass.addEventListener('input', () => saveZaloPcCfg(false));
    if (dom.chkZaloAutoSend) dom.chkZaloAutoSend.addEventListener('change', () => saveZaloPcCfg(false));
    if (dom.chkZaloAttachImage) dom.chkZaloAttachImage.addEventListener('change', () => saveZaloPcCfg(false));
    if (dom.chkZaloAttachExcel) dom.chkZaloAttachExcel.addEventListener('change', () => saveZaloPcCfg(false));
    if (dom.chkZaloAttachPdf) dom.chkZaloAttachPdf.addEventListener('change', () => saveZaloPcCfg(false));
    if (dom.btnSaveZaloConfig) dom.btnSaveZaloConfig.addEventListener('click', () => saveZaloPcCfg(true));

    dom.scTabEmail.addEventListener('click', () => {
      modState.activeModalTab = 'email';
      renderActiveTabContent();
    });
    dom.scTabDirectory.addEventListener('click', () => {
      modState.activeModalTab = 'directory';
      renderActiveTabContent();
    });

    dom.scFilterType.addEventListener('change', (e) => {
      modState.entityFilter = e.target.value;
      renderActiveTabContent();
    });
    const typePillsWrap = document.getElementById('scTypePills');
    if (typePillsWrap) {
      typePillsWrap.querySelectorAll('.sc-type-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.type || 'all';
          modState.entityFilter = val;
          if (dom.scFilterType) dom.scFilterType.value = val;
          renderActiveTabContent();
        });
      });
    }
    if (dom.scFilterDept) {
      dom.scFilterDept.addEventListener('change', (e) => {
        modState.deptFilter = e.target.value;
        renderActiveTabContent();
      });
    }
    dom.scFilterStatus.addEventListener('change', (e) => {
      modState.statusFilter = e.target.value;
      renderActiveTabContent();
    });
    dom.scSearchInput.addEventListener('input', (e) => {
      modState.searchQuery = e.target.value;
      renderActiveTabContent();
    });

    if (dom.btnZaloDownloadDeptTkb) {
      dom.btnZaloDownloadDeptTkb.addEventListener('click', async () => {
        if (!modState.ctxProvider) return;
        const ctx = modState.ctxProvider();
        const deptName = (modState.deptFilter && modState.deptFilter.startsWith('dept:'))
          ? modState.deptFilter.slice(5)
          : '';
        if (!deptName) {
          ctx.showToast('Hãy chọn 1 Tổ CM ở ô lọc phía trên rồi bấm lại để tải TKB của Tổ đó!');
          if (dom.scFilterDept) dom.scFilterDept.focus();
          return;
        }
        const pack = typeof ctx.buildDeptTkbExcelBlob === 'function' ? ctx.buildDeptTkbExcelBlob(deptName) : null;
        if (!pack || !pack.blob) {
          ctx.showToast(`Chưa có dữ liệu giáo viên thuộc Tổ ${deptName}.`);
          return;
        }
        if (window.ZipExporter && window.ZipExporter.triggerBlobDownload) {
          await window.ZipExporter.triggerBlobDownload(pack.blob, pack.filename);
          ctx.showToast(`✓ Đã tải ${pack.filename} — bạn có thể kéo thả gửi vào nhóm Tổ trên Zalo PC!`);
        }
      });
    }
    if (dom.btnZaloDownloadGroupTkb) {
      dom.btnZaloDownloadGroupTkb.addEventListener('click', async () => {
        if (!modState.ctxProvider) return;
        const ctx = modState.ctxProvider();
        const pack = typeof ctx.buildMasterTkbExcelBlob === 'function' ? ctx.buildMasterTkbExcelBlob() : null;
        if (!pack || !pack.blob) {
          ctx.showToast('Chưa có dữ liệu TKB để xuất Master TKB Toàn trường.');
          return;
        }
        if (window.ZipExporter && window.ZipExporter.triggerBlobDownload) {
          await window.ZipExporter.triggerBlobDownload(pack.blob, pack.filename);
          ctx.showToast(`✓ Đã tải ${pack.filename} — bạn có thể kéo thả gửi qua Zalo PC!`);
        }
      });
    }
    dom.btnResetZaloStatus.addEventListener('click', async () => {
      const checkedKeys = Array.from(modState.zaloCheckedKeys || []);
      const partialOnly = checkedKeys.length > 0;
      const ok = global.showAppConfirm
        ? await global.showAppConfirm({
            title: 'Đặt lại trạng thái gửi Zalo',
            message: partialOnly
              ? `Bạn đang tích chọn ${checkedKeys.length} dòng. Xóa dấu "Đã gửi Zalo" cho ${checkedKeys.length} dòng này để gửi lại?`
              : 'Thao tác này sẽ xóa toàn bộ dấu "Đã gửi Zalo" của phiên TKB hiện tại để gửi lại từ đầu.\nBạn có chắc muốn đặt lại không?',
            okText: '✓ Đặt lại',
            cancelText: 'Hủy',
            tone: 'warn'
          })
        : true;
      if (!ok) return;
      if (partialOnly) {
        checkedKeys.forEach((k) => {
          modState.zaloSentKeys.delete(k);
          modState.zaloStatusMap.delete(k);
        });
      } else {
        modState.zaloSentKeys.clear();
        modState.zaloStatusMap.clear();
        if (dom.gzProgressFill) dom.gzProgressFill.style.width = '0%';
        const progWrap = document.getElementById('gzProgressWrap');
        if (progWrap) progWrap.style.display = 'none';
      }
      persistZaloSentForSession();
      renderActiveTabContent();
      modState.ctxProvider().showToast(partialOnly
        ? `✓ Đã đặt lại trạng thái Zalo cho ${checkedKeys.length} dòng đang tích.`
        : '✓ Đã đặt lại toàn bộ trạng thái chưa gửi Zalo cho phiên này.');
    });

    if (dom.chkZaloAutoSend) {
      dom.chkZaloAutoSend.addEventListener('change', () => {
        syncZaloAutoSendUI(dom.chkZaloAutoSend.checked);
        saveZaloPcCfg(false);
      });
    }
    if (dom.chkZaloAutoSendQuick) {
      dom.chkZaloAutoSendQuick.addEventListener('change', () => {
        syncZaloAutoSendUI(dom.chkZaloAutoSendQuick.checked);
        saveZaloPcCfg(false);
      });
    }

    if (dom.btnZaloQuickContacts) {
      dom.btnZaloQuickContacts.addEventListener('click', () => {
        modState.activeModalTab = 'directory';
        renderActiveTabContent();
        if (typeof global.setDirectorySubtab === 'function') {
          global.setDirectorySubtab('contacts');
        }
      });
    }

    if (dom.btnZaloSendSelected) {
      dom.btnZaloSendSelected.addEventListener('click', () => {
        const ctx = modState.ctxProvider();
        const rows = getCombinedEntities(ctx);
        const sel = rows.find(({ type, item }) => entityKey(type, item.name) === modState.zaloSelectedKey);
        if (!sel) {
          ctx.showToast('Vui lòng chọn một Lớp hoặc Giáo viên trong bảng.');
          return;
        }
        const phone = getContact(sel.type, sel.item.name).zalo;
        if (global.__FET_DESKTOP_BRIDGE__ && normalizeZaloPhone(phone)) {
          handleDesktopZaloSend(sel.type, sel.item, phone);
        } else {
          handleZaloCopy(sel.type, sel.item, true, phone);
        }
      });
    }

    if (dom.btnZaloCopySelected) {
      dom.btnZaloCopySelected.addEventListener('click', () => {
        const ctx = modState.ctxProvider();
        const rows = getCombinedEntities(ctx);
        const sel = rows.find(({ type, item }) => entityKey(type, item.name) === modState.zaloSelectedKey);
        if (!sel) {
          ctx.showToast('Vui lòng chọn một Lớp hoặc Giáo viên trong bảng.');
          return;
        }
        handleZaloCopy(sel.type, sel.item, false);
      });
    }

    if (dom.btnGzZoomPreview) {
      dom.btnGzZoomPreview.addEventListener('click', () => {
        if (!modState.zaloPreviewUrl) return;
        const ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.82);display:flex;align-items:center;justify-content:center;padding:24px;cursor:zoom-out;';
        const img = document.createElement('img');
        img.src = modState.zaloPreviewUrl;
        img.style.cssText = 'max-width:95vw;max-height:92vh;object-fit:contain;border-radius:10px;background:#fff;box-shadow:0 20px 50px rgba(0,0,0,0.45);';
        ov.appendChild(img);
        ov.addEventListener('click', () => ov.remove());
        document.body.appendChild(ov);
      });
    }

    // Email Config & Batch controls
    if (dom.selEmailSendMode) {
      dom.selEmailSendMode.addEventListener('change', () => {
        syncSenderCfgInputsToState();
        syncEmailModeUI();
      });
    }
    if (dom.selSmtpPreset) {
      dom.selSmtpPreset.addEventListener('change', () => {
        applySmtpPreset(dom.selSmtpPreset.value);
        syncSenderCfgInputsToState();
        syncEmailModeUI();
      });
    }
    if (dom.btnToggleSmtpPass && dom.inpSmtpPassword) {
      dom.btnToggleSmtpPass.addEventListener('click', () => {
        const isMasked = dom.inpSmtpPassword.dataset.masked !== '0';
        dom.inpSmtpPassword.dataset.masked = isMasked ? '0' : '1';
        dom.inpSmtpPassword.style.webkitTextSecurity = isMasked ? 'none' : 'disc';
        dom.btnToggleSmtpPass.textContent = isMasked ? '🙈' : '👁️';
      });
    }
    ['inpSmtpEmail', 'inpSmtpPassword', 'inpSmtpHost', 'inpSmtpPort'].forEach((id) => {
      if (dom[id]) dom[id].addEventListener('input', syncSenderCfgInputsToState);
    });
    ['chkSmtpSsl', 'chkEmailInlineImage', 'chkSaveSmtpPass'].forEach((id) => {
      if (dom[id]) dom[id].addEventListener('change', syncSenderCfgInputsToState);
    });
    if (dom.btnSaveSmtpCfg) {
      dom.btnSaveSmtpCfg.addEventListener('click', () => {
        syncSenderCfgInputsToState();
        const hasSmtp = !!(modState.cfg.smtpEmail && modState.cfg.smtpPassword);
        const acctFold = document.getElementById('emailAccountFold');
        const acctSum = document.getElementById('emailAccountFoldSummary');
        if (acctFold && acctFold.tagName === 'DETAILS') acctFold.open = !hasSmtp;
        if (acctSum) {
          acctSum.textContent = hasSmtp
            ? `1️⃣ Tài khoản gửi: ${modState.cfg.smtpEmail} • SMTP (bấm chỉnh sửa)`
            : '1️⃣ Tài khoản & Phương thức gửi (chưa cấu hình SMTP)';
        }
        const smtpWrapEl = document.getElementById('emailSmtpConfigWrap');
        if (smtpWrapEl && smtpWrapEl.tagName === 'DETAILS') {
          const sumEl = smtpWrapEl.querySelector('summary');
          if (sumEl) {
            sumEl.textContent = hasSmtp
              ? `⚙️ Tài khoản gửi: ${modState.cfg.smtpEmail}`
              : '⚙️ Tài khoản Gmail / SMTP gửi đi';
          }
        }
        if (dom.smtpTestResult) {
          dom.smtpTestResult.className = 'sc-test-note ok';
          dom.smtpTestResult.textContent = modState.cfg.saveSmtpPassword !== false
            ? '✓ Đã lưu cấu hình Email & Mật khẩu ứng dụng trên máy tính này!'
            : '✓ Đã lưu cấu hình Email (không lưu mật khẩu).';
        }
      });
    }
    if (dom.btnTestSmtp) dom.btnTestSmtp.addEventListener('click', testSmtpConnection);

    ['inpGasUrl', 'inpSenderName', 'inpEmailSubject', 'inpEmailCc', 'inpEmailBcc', 'inpEmailBody'].forEach((id) => {
      if (dom[id]) dom[id].addEventListener('input', syncSenderCfgInputsToState);
    });
    if (dom.selEmailDelayMs) dom.selEmailDelayMs.addEventListener('change', syncSenderCfgInputsToState);
    if (dom.btnPickCommonEmailFile && dom.commonEmailFileInput) {
      dom.btnPickCommonEmailFile.addEventListener('click', () => dom.commonEmailFileInput.click());
      dom.commonEmailFileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {
          alert('File thông báo chung vượt quá 10 MB, vui lòng chọn file nhỏ hơn để gửi Email ổn định.');
          return;
        }
        const reader = new FileReader();
        reader.onload = async () => {
          const b64 = await blobToBase64(file);
          modState.commonEmailAttachment = {
            filename: file.name,
            mimeType: file.type || 'application/octet-stream',
            base64: b64,
            size: file.size
          };
          syncCommonEmailFileUI();
        };
        reader.readAsDataURL(file);
      });
    }
    if (dom.btnClearCommonEmailFile) {
      dom.btnClearCommonEmailFile.addEventListener('click', () => {
        modState.commonEmailAttachment = null;
        syncCommonEmailFileUI();
      });
    }
    ['chkEmailAttachImage', 'chkEmailAttachExcel', 'chkEmailAttachPdf'].forEach((id) => {
      if (dom[id]) dom[id].addEventListener('change', syncSenderCfgInputsToState);
    });
    dom.btnTestGasUrl.addEventListener('click', testGasConnection);
    dom.btnJumpToGasGuide.addEventListener('click', () => {
      modState.activeModalTab = 'directory';
      renderActiveTabContent();
    });
    dom.btnSendEmailAll.addEventListener('click', () => runBatchEmailSend('all'));
    dom.btnSendEmailChecked.addEventListener('click', () => runBatchEmailSend('checked'));
    if (dom.btnRetryFailedEmails) dom.btnRetryFailedEmails.addEventListener('click', () => runBatchEmailSend('retryFailed'));
    if (dom.btnPreviewEmail) dom.btnPreviewEmail.addEventListener('click', () => openEmailPreviewPopup());
    if (dom.btnResetEmailTemplate) {
      dom.btnResetEmailTemplate.addEventListener('click', async () => {
        const ok = global.showAppConfirm
          ? await global.showAppConfirm({
              title: 'Khôi phục mẫu Email mặc định',
              message: 'Tiêu đề và nội dung mẫu Email hiện tại sẽ bị thay thế bằng mẫu mặc định ban đầu.\nBạn có chắc muốn khôi phục?',
              okText: '✓ Khôi phục mẫu',
              cancelText: 'Hủy',
              tone: 'warn'
            })
          : true;
        if (!ok) return;
        modState.cfg.emailSubjectTpl = DEFAULT_SENDER_CFG.emailSubjectTpl;
        modState.cfg.emailBodyTpl = DEFAULT_SENDER_CFG.emailBodyTpl;
        if (dom.inpEmailSubject) dom.inpEmailSubject.value = modState.cfg.emailSubjectTpl;
        if (dom.inpEmailBody) dom.inpEmailBody.value = modState.cfg.emailBodyTpl;
        persistSenderCfg();
        const ctx = modState.ctxProvider && modState.ctxProvider();
        if (ctx && ctx.showToast) ctx.showToast('✓ Đã khôi phục mẫu Tiêu đề & Nội dung Email mặc định!');
      });
    }
    if (dom.btnResetEmailStatus) {
      dom.btnResetEmailStatus.addEventListener('click', async () => {
        const ctx = modState.ctxProvider && modState.ctxProvider();
        const rows = ctx ? getCombinedEntities(ctx) : [];
        const checkedRows = rows.filter((r) => r && r.item && r.item.checked);
        const partialOnly = checkedRows.length > 0 && checkedRows.length < rows.length;
        const ok = global.showAppConfirm
          ? await global.showAppConfirm({
              title: 'Đặt lại trạng thái gửi Email',
              message: partialOnly
                ? `Bạn đang tích chọn ${checkedRows.length} dòng. Xóa dấu "Đã gửi Email" cho ${checkedRows.length} dòng này để gửi lại?`
                : 'Thao tác này sẽ xóa toàn bộ dấu "Đã gửi Email" và bộ nhớ chống gửi trùng để cho phép gửi lại từ đầu.\nBạn có chắc muốn đặt lại không?',
              okText: '✓ Đặt lại',
              cancelText: 'Hủy',
              tone: 'warn'
            })
          : true;
        if (!ok) return;
        const sigMap = loadSentEmailSigs();
        if (partialOnly) {
          checkedRows.forEach((r) => {
            const k = entityKey(r.type, r.item.name);
            modState.emailRowStates.delete(k);
            if (sigMap && sigMap[k]) delete sigMap[k];
          });
          saveSentEmailSigs(sigMap);
        } else {
          modState.emailRowStates.clear();
          saveSentEmailSigs({});
          if (dom.emailBatchProgressFill) dom.emailBatchProgressFill.style.width = '0%';
          if (dom.emailBatchProgressWrap) dom.emailBatchProgressWrap.style.display = 'none';
        }
        renderActiveTabContent();
        if (ctx && ctx.showToast) {
          ctx.showToast(partialOnly
            ? `✓ Đã đặt lại trạng thái Email cho ${checkedRows.length} dòng đang tích.`
            : '✓ Đã đặt lại toàn bộ trạng thái chưa gửi Email.');
        }
      });
    }
    dom.btnStopEmailBatch.addEventListener('click', () => {
      modState.cancelBatchRequested = true;
    });

    // Directory Bulk Paste & JSON Import/Export
    dom.btnToggleContactBulk.addEventListener('click', () => {
      dom.scContactBulkBox.classList.toggle('open');
      if (dom.scContactBulkBox.classList.contains('open')) dom.scContactBulkText.focus();
    });
    dom.btnCloseContactBulk.addEventListener('click', () => {
      dom.scContactBulkBox.classList.remove('open');
    });
    dom.btnApplyContactBulk.addEventListener('click', applyBulkContactPaste);

    dom.btnDownloadExcelTemplate.addEventListener('click', downloadExcelTemplate);
    dom.btnImportContactsExcel.addEventListener('click', () => dom.contactsExcelInput.click());
    dom.contactsExcelInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const ctx = modState.ctxProvider();
      try {
        const rows = await global.XlsxHelper.parseExcelOrCsvFile(file);
        const meta = { deptCount: 0 };
        const matched = importContactMatrix(rows, ctx, meta);
        renderActiveTabContent();
        if (meta.deptCount > 0 && typeof global.dispatchEvent === 'function') {
          global.dispatchEvent(new CustomEvent('tkb-dept-updated'));
        }
        if (matched > 0 || meta.deptCount > 0) {
          const parts = [];
          if (matched > 0) parts.push(`${matched} Danh bạ Lớp/GV`);
          if (meta.deptCount > 0) parts.push(`${meta.deptCount} cán bộ Tổ CM`);
          ctx.showToast(`✓ Đã nạp thành công: ${parts.join(' & ')}!`);
        } else {
          const msg = 'Đã đọc file nhưng chưa khớp được Lớp / Giáo viên nào!\nHãy đảm bảo tên Lớp/GV trong Excel khớp với danh sách đang mở (khuyên dùng nút "Tải file Excel mẫu (.xlsx)").';
          if (global.showAppAlert) global.showAppAlert(msg, 'Chưa khớp dữ liệu', 'warn');
          else alert(msg);
        }
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert('Lỗi đọc file Excel:\n' + (err.message || String(err)), 'Lỗi đọc file', 'danger');
        else alert('Lỗi đọc file Excel:\n' + (err.message || String(err)));
      }
    });

    dom.btnExportContactsJson.addEventListener('click', async () => {
      const payload = JSON.stringify(modState.contacts, null, 2);
      const fname = 'Danh ba TKB.json';
      const res = typeof global.saveJsonToAppDir === 'function'
        ? await global.saveJsonToAppDir(fname, payload)
        : await global.ZipExporter.triggerBlobDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), fname);
      modState.ctxProvider().showToast(res && res.path ? `Đã tự lưu danh bạ tại: ${res.path}` : `Đã tải file ${fname}`);
    });

    const importContactsFromParsed = (parsed) => {
      modState.contacts.class = Object.assign(modState.contacts.class || {}, parsed.class || {});
      modState.contacts.teacher = Object.assign(modState.contacts.teacher || {}, parsed.teacher || {});
      persistContacts();
      renderActiveTabContent();
      modState.ctxProvider().showToast('Đã nạp danh bạ từ file JSON!');
    };

    dom.btnImportContactsJson.addEventListener('click', () => {
      if (typeof global.openLocalJsonQuickRestoreModal === 'function') {
        global.openLocalJsonQuickRestoreModal({
          kind: 'contacts',
          title: 'Nạp Danh bạ TKB (.json)',
          onLoaded: (parsed) => importContactsFromParsed(parsed),
          onPickOther: () => dom.contactsJsonInput.click()
        });
      } else {
        dom.contactsJsonInput.click();
      }
    });
    dom.contactsJsonInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        importContactsFromParsed(parsed);
      } catch (err) {
        if (global.showAppAlert) global.showAppAlert('File JSON danh bạ không hợp lệ: ' + err.message, 'Lỗi đọc file JSON', 'danger');
        else alert('File JSON danh bạ không hợp lệ: ' + err.message);
      }
    });

    dom.btnCopyGasCode.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(GAS_SOURCE_CODE);
        modState.ctxProvider().showToast('Đã copy mã Google Apps Script! Hãy dán vào script.google.com.');
      } catch (_) {
        dom.gasSourcePreview.select();
        document.execCommand('copy');
        modState.ctxProvider().showToast('Đã copy mã Google Apps Script!');
      }
    });

    if (dom.chkZaloSelectAll) {
      dom.chkZaloSelectAll.addEventListener('change', () => {
        const ctx = modState.ctxProvider();
        const rows = getCombinedEntities(ctx);
        const checked = dom.chkZaloSelectAll.checked;
        rows.forEach((r) => { r.item.checked = checked; });
        renderZaloPane(ctx);
      });
    }
    if (dom.btnZaloSendChecked) {
      dom.btnZaloSendChecked.addEventListener('click', () => runZaloBatchSend(true));
    }
    if (dom.btnZaloSendAll) {
      dom.btnZaloSendAll.addEventListener('click', () => runZaloBatchSend(false));
    }
    if (dom.btnZaloStopAll) {
      dom.btnZaloStopAll.addEventListener('click', () => {
        modState.zaloBatchStopRequested = true;
      });
    }

    window.addEventListener('keydown', (e) => {
      if (!dom.sendCenterModal || !dom.sendCenterModal.classList.contains('visible')) return;
      if (e.key === 'Escape') {
        closeModal();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const appDlg = document.getElementById('appDialogModal');
      if ((appDlg && appDlg.style.display !== 'none') || document.querySelector('#tkbImportModeBackdrop, #tkbMergeVisualDiffBackdrop, #tkbOverwriteConfirmBackdrop, #procExcludeBackdrop')) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      if (modState.activeModalTab === 'zalo') {
        e.preventDefault();
        stepZaloRow(dir, false);
      } else if (modState.activeModalTab === 'email') {
        e.preventDefault();
        stepEmailRow(dir, false);
      }
    });
  }

  function syncSenderFilterHighlights() {
    const pillsWrap = document.getElementById('scTypePills');
    if (pillsWrap) {
      const curType = modState.entityFilter || 'all';
      pillsWrap.querySelectorAll('.sc-type-pill').forEach((btn) => {
        btn.classList.toggle('active', (btn.dataset.type || 'all') === curType);
      });
    }
    if (dom.scFilterDept) {
      dom.scFilterDept.classList.toggle('is-filtered-blue', Boolean(dom.scFilterDept.value));
    }
    if (dom.scFilterStatus) {
      const st = dom.scFilterStatus.value || 'all';
      dom.scFilterStatus.classList.remove('is-filtered-warn', 'is-filtered-ok');
      if (st === 'pending') dom.scFilterStatus.classList.add('is-filtered-warn');
      else if (st === 'sent') dom.scFilterStatus.classList.add('is-filtered-ok');
    }
    if (dom.scSearchInput) {
      dom.scSearchInput.classList.toggle('is-filtered-blue', Boolean((dom.scSearchInput.value || '').trim()));
    }
  }

  function stepZaloRow(dir, focusInput) {
    if (!dom.scZaloList) return;
    const trs = Array.from(dom.scZaloList.querySelectorAll('tr[data-entity-key]'));
    if (!trs.length) return;
    let curIdx = trs.findIndex((r) => r.classList.contains('selected') || r.dataset.entityKey === modState.zaloSelectedKey);
    if (curIdx < 0) curIdx = dir > 0 ? -1 : trs.length;
    const nextIdx = Math.max(0, Math.min(trs.length - 1, curIdx + dir));
    const targetTr = trs[nextIdx];
    if (!targetTr) return;
    targetTr.click();
    targetTr.scrollIntoView({ block: 'nearest' });
    if (focusInput) {
      const inp = targetTr.querySelector('.gz-phone-inp');
      if (inp) { inp.focus(); inp.select(); }
    }
  }

  function stepEmailRow(dir, focusInput) {
    if (!dom.scEmailList) return;
    const rows = Array.from(dom.scEmailList.querySelectorAll('.sc-row'));
    if (!rows.length) return;
    const activeEl = document.activeElement;
    let curIdx = rows.findIndex((r) => r.classList.contains('selected') || (activeEl && r.contains(activeEl)));
    if (curIdx < 0) curIdx = dir > 0 ? -1 : rows.length;
    const nextIdx = Math.max(0, Math.min(rows.length - 1, curIdx + dir));
    const targetRow = rows[nextIdx];
    if (!targetRow) return;
    rows.forEach((r) => r.classList.remove('selected'));
    targetRow.classList.add('selected');
    targetRow.scrollIntoView({ block: 'nearest' });
    if (focusInput) {
      const inp = targetRow.querySelector('.sc-inline-input');
      if (inp) { inp.focus(); inp.select(); }
    }
  }

  function stepTableColumnInput(curInput, dir, inputIdxInRow) {
    const row = curInput && curInput.closest('tr, .sc-row');
    if (!row || !row.parentElement) return;
    const siblings = Array.from(row.parentElement.children).filter((el) => el.querySelectorAll('.sc-inline-input').length > inputIdxInRow);
    const curIdx = siblings.indexOf(row);
    if (curIdx < 0) return;
    const target = siblings[Math.max(0, Math.min(siblings.length - 1, curIdx + dir))];
    if (!target) return;
    const inp = target.querySelectorAll('.sc-inline-input')[inputIdxInRow];
    if (inp) {
      target.scrollIntoView({ block: 'nearest' });
      inp.focus();
      inp.select();
    }
  }

  async function sendDirectEmail({ to, subject, body, filename, imageBase64, mimeType }) {
    syncSenderCfgInputsToState();
    const ctx = modState.ctxProvider ? modState.ctxProvider() : { showToast: () => {} };
    if (!validateEmailTransportReady(ctx)) {
      throw new Error('Chưa cấu hình tài khoản Email gửi đi (trong tab Gửi Email).');
    }
    const cleanTo = String(to || '').trim();
    if (!isValidEmailList(cleanTo)) {
      throw new Error('Địa chỉ Email người nhận không hợp lệ.');
    }
    const c = modState.cfg;
    if (c.emailSendMode === 'gas') {
      const attachments = imageBase64 && filename ? [{ filename, mimeType: mimeType || 'image/png', base64: imageBase64 }] : [];
      const resp = await fetch(c.gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'sendEmail',
          to: cleanTo,
          cc: c.emailCc || '',
          bcc: c.emailBcc || '',
          senderName: c.senderName || '',
          subject: subject || 'Thông báo phân công dạy thay',
          body: body || '',
          filename: filename || '',
          imageBase64: imageBase64 || '',
          attachments
        })
      });
      const data = await resp.json();
      if (!data || !data.ok) throw new Error((data && data.error) || 'Máy chủ Apps Script báo lỗi');
      return data;
    }

    const recipients = cleanTo.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
    for (const rcpt of recipients) {
      const form = new URLSearchParams();
      form.set('host', c.smtpHost || 'smtp.gmail.com');
      form.set('port', String(c.smtpPort || 587));
      form.set('enableSsl', c.smtpSsl !== false ? '1' : '0');
      form.set('username', c.smtpEmail || '');
      form.set('password', c.smtpPassword || '');
      form.set('senderName', c.senderName || '');
      form.set('to', rcpt);
      if (c.emailCc) form.set('cc', c.emailCc);
      if (c.emailBcc) form.set('bcc', c.emailBcc);
      form.set('subject', subject || 'Thông báo phân công dạy thay');
      form.set('body', body || '');
      if (imageBase64 && filename) {
        form.set('attCount', '1');
        form.set('att0Name', filename);
        form.set('att0Mime', mimeType || 'image/png');
        form.set('att0Base64', imageBase64);
      } else {
        form.set('attCount', '0');
      }
      const resp = await fetch('/__smtp-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: form.toString()
      });
      const data = await resp.json();
      if (!data || !data.ok) throw new Error((data && data.error) || 'Lỗi gửi SMTP');
    }
    return { ok: true };
  }

  async function sendDirectZalo({ phone, message, excelBase64, excelFilename, imageBase64, autoSend: optAutoSend, delayMs: optDelayMs }) {
    const normPhone = normalizeZaloPhone(phone || '');
    if (!normPhone) throw new Error('Thiếu số Zalo');
    const openMethod = dom.cmbZaloOpenMethod ? dom.cmbZaloOpenMethod.value : 'zalouri';
    const autoSend = (typeof optAutoSend === 'boolean') ? optAutoSend : !!(dom.chkZaloAutoSend && dom.chkZaloAutoSend.checked);
    const delayMs = (typeof optDelayMs === 'number' && optDelayMs >= 500) ? optDelayMs : (dom.numZaloDelayMs ? parseInt(dom.numZaloDelayMs.value, 10) || 2000 : 2000);
    const params = new URLSearchParams();
    params.set('phone', normPhone);
    params.set('message', String(message || ''));
    params.set('imageBase64', imageBase64 || '');
    params.set('attachImage', imageBase64 ? '1' : '0');
    params.set('attachPdf', '0');
    if (excelBase64 && excelFilename) {
      params.set('excelBase64', excelBase64);
      params.set('excelFilename', excelFilename);
    }
    params.set('openMethod', openMethod);
    params.set('autoSend', autoSend ? '1' : '0');
    params.set('delayMs', String(delayMs));
    const res = await fetch('/__zalo-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: params.toString()
    });
    const data = await res.json();
    if (!data || !data.ok) throw new Error((data && data.error) || 'Không thể gửi qua Zalo PC');
    return data;
  }

  global.SenderAssistant = {
    init,
    openModal,
    setSessionId,
    getSentStatsForSession,
    clearSentForSession,
    getContact,
    sendDirectEmail,
    sendDirectZalo,
    getZaloAutoSend: () => !!(dom.chkZaloAutoSend && dom.chkZaloAutoSend.checked),
    getZaloDelayMs: () => (dom.numZaloDelayMs ? (parseInt(dom.numZaloDelayMs.value, 10) || 2000) : 2000),
    getLastSendChannel: () => modState.lastSendChannel || 'zalo',
    refreshDirectory: () => modState.ctx && renderDirectoryPane(modState.ctx),
    refresh: () => {
      if (dom.sendCenterModal && dom.sendCenterModal.classList.contains('visible')) {
        renderActiveTabContent();
      }
    },
    refreshActiveView: () => {
      if (dom.sendCenterModal && dom.sendCenterModal.classList.contains('visible')) {
        renderActiveTabContent();
      }
    }
  };
})(window);
