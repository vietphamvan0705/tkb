/**
 * ToChuyenMon — Quản lý Tổ / Nhóm chuyên môn & Chức vụ giáo viên.
 * Tích hợp sẵn danh sách cán bộ/giáo viên của trường và hỗ trợ nhập/xuất file Excel (.xlsx/.csv).
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'fet_to_chuyen_mon_v1';

  const DEFAULT_STAFF_LIST = [
    { name: 'Nguyễn Thị Cần', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Địa lý' },
    { name: 'Nguyễn Hải Cường', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Giáo viên', subject: 'Vật lý' },
    { name: 'Nguyễn Minh Đại', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Tổ trưởng chuyên môn', subject: 'Vật lý' },
    { name: 'Tạ Anh Đức', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Tổ phó chuyên môn', subject: 'Công nghệ (Nông nghiệp)' },
    { name: 'Trần Thị Thu Giang', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Giáo viên', subject: 'Kỹ thuật công nghiệp' },
    { name: 'Nguyễn Duy Hà', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Tổ trưởng chuyên môn', subject: 'Sinh học' },
    { name: 'Trần Thị Hà', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Ngữ văn' },
    { name: 'Cao Thị Hằng', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Địa lý' },
    { name: 'Lê Thu Hằng', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Ngữ văn' },
    { name: 'Lương Thị Thúy Hiền', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Giáo viên', subject: 'Hóa học' },
    { name: 'Phan Thị Hiền', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Giáo viên', subject: 'Thể dục' },
    { name: 'Vũ Văn Hiển', dept: 'Toán - Tin', role: 'Tổ phó chuyên môn', subject: 'Tin học' },
    { name: 'Hà Thị Thanh Hiếu', dept: 'Toán - Tin', role: 'Giáo viên', subject: 'Toán' },
    { name: 'Hoàng Trung Hiếu', dept: 'Toán - Tin', role: 'Tổ trưởng chuyên môn', subject: 'Toán' },
    { name: 'Nguyễn Hoài', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Tổ phó chuyên môn', subject: 'Thể dục' },
    { name: 'Lê Minh Hoàn', dept: 'Toán - Tin', role: 'Giáo viên', subject: 'Toán' },
    { name: 'Dương Bích Hồng', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Ngữ văn' },
    { name: 'Hoàng Thị Hồng', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Tiếng Anh' },
    { name: 'Phạm Văn Hùng', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Tổ phó chuyên môn', subject: 'Hóa học' },
    { name: 'Hà Thị Thu Huyền', dept: 'Văn - Địa - Ngoại ngữ', role: 'Phó hiệu trưởng', subject: 'Ngữ văn' },
    { name: 'Nguyễn Thị Thu Hường', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Tiếng Anh' },
    { name: 'Lương Ngọc Khánh', dept: 'Toán - Tin', role: 'Giáo viên', subject: 'Toán' },
    { name: 'Nguyễn Trung Kiên', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Giáo viên', subject: 'Hóa học' },
    { name: 'Nghiêm Thị Hương Liên', dept: 'Văn - Địa - Ngoại ngữ', role: 'Tổ phó chuyên môn', subject: 'Tiếng Anh' },
    { name: 'Nguyễn Thị Loan', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Giáo viên', subject: 'Giáo dục kinh tế và pháp luật' },
    { name: 'Trần Thị Thanh Loan', dept: 'Toán - Tin', role: 'Giáo viên', subject: 'Tin học' },
    { name: 'Lê Gia Long', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Giáo viên', subject: 'Sinh học' },
    { name: 'Tạ Văn Mạnh', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Giáo viên', subject: 'Thể dục' },
    { name: 'Hà Đình Minh', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Giáo viên', subject: 'Giáo dục quốc phòng' },
    { name: 'Khổng Ngọc Minh', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Tiếng Anh' },
    { name: 'Nguyễn Thị Ngọc', dept: 'Toán - Tin', role: 'Giáo viên', subject: 'Toán' },
    { name: 'Bùi Thị Thanh Nhàn', dept: 'Văn - Địa - Ngoại ngữ', role: 'Tổ phó chuyên môn', subject: 'Ngữ văn' },
    { name: 'Cù Thị Thanh Phương', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Tiếng Anh' },
    { name: 'Đỗ Thị Phương', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Giáo viên', subject: 'Công nghệ' },
    { name: 'Nguyễn Thị Lan Phương', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Tổ phó chuyên môn', subject: 'Giáo dục kinh tế và pháp luật' },
    { name: 'Văn Thị Tâm', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Giáo viên', subject: 'Lịch sử' },
    { name: 'Trương Thị Thái', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Giáo viên', subject: 'Vật lý' },
    { name: 'Nguyễn Hồng Thanh', dept: 'Văn - Địa - Ngoại ngữ', role: 'Tổ trưởng chuyên môn', subject: 'Ngữ văn' },
    { name: 'Nguyễn Thị Kim Thanh', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Giáo viên', subject: 'Giáo dục kinh tế và pháp luật' },
    { name: 'Nguyễn Thị Thanh', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Địa lý' },
    { name: 'Lưu Thị Thúy Thành', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Giáo viên', subject: 'Sinh học' },
    { name: 'Vũ Thị Thảo', dept: 'Toán - Tin', role: 'Giáo viên', subject: 'Toán' },
    { name: 'Trịnh Thị Hồng Thắm', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Ngữ văn' },
    { name: 'Chu Thị Thêm', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Giáo viên', subject: 'Thể dục' },
    { name: 'Nguyễn Văn Thọ', dept: 'Toán - Tin', role: 'Hiệu trưởng', subject: 'Toán' },
    { name: 'Nguyễn Thị Thơm', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Giáo viên', subject: 'Lịch sử' },
    { name: 'Nguyễn Thị Thủy', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Ngữ văn' },
    { name: 'Tạ Thị Thủy', dept: 'Toán - Tin', role: 'Giáo viên', subject: 'Toán' },
    { name: 'Phan Thị Thuyên', dept: 'Văn - Địa - Ngoại ngữ', role: 'Giáo viên', subject: 'Ngữ văn' },
    { name: 'Dương Tiến Tiệp', dept: 'Toán - Tin', role: 'Phó hiệu trưởng', subject: 'Toán' },
    { name: 'Phạm Duy Tuân', dept: 'Lý - Công nghệ - GDTC - GDQPAN', role: 'Giáo viên', subject: 'Công nghệ (Nông nghiệp)' },
    { name: 'Lê Thị Tuyết', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Giáo viên', subject: 'Lịch sử' },
    { name: 'Phạm Văn Việt', dept: 'Toán - Tin', role: 'Tổ phó chuyên môn', subject: 'Toán' },
    { name: 'Lê Thị Yên', dept: 'Hóa - Sinh - Sử - GDCD - TV', role: 'Nhân viên thư viện', subject: '' }
  ];

  function normKey(s) {
    return String(s || '')
      .normalize('NFC')
      .toLowerCase()
      .replace(/oà/g, 'òa').replace(/oá/g, 'óa').replace(/oả/g, 'ỏa').replace(/oã/g, 'õa').replace(/oạ/g, 'ọa')
      .replace(/uỳ/g, 'ùy').replace(/uý/g, 'úy').replace(/uỷ/g, 'ủy').replace(/uỹ/g, 'ũy').replace(/uỵ/g, 'ụy')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripAccents(s) {
    return normKey(s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function loadStaffList() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length > 0) return arr;
      }
    } catch (_) {}
    // Auto-seed default list on first run
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_STAFF_LIST));
    } catch (_) {}
    return DEFAULT_STAFF_LIST.slice();
  }

  function saveStaffList(arr) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(arr || []));
    } catch (_) {}
  }

  function getDepartments() {
    const list = loadStaffList();
    const map = new Map();
    list.forEach((st) => {
      const d = String(st.dept || '').trim();
      if (!d || /^văn phòng$/i.test(d)) return;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(st);
    });
    return Array.from(map.entries()).map(([name, members]) => ({ name, members }));
  }

  function findStaffForTeacher(rawName, displayName, subjectsSet) {
    const list = loadStaffList();
    const nRaw = normKey(rawName);
    const nDisp = normKey(displayName);

    // 1. Exact full name match
    let exact = list.filter((s) => {
      const sn = normKey(s.name);
      return sn === nDisp || sn === nRaw;
    });
    if (exact.length === 1) return exact[0];

    // 2. Accent-insensitive full name match
    const aRaw = stripAccents(rawName);
    const aDisp = stripAccents(displayName);
    if (exact.length === 0) {
      exact = list.filter((s) => {
        const sa = stripAccents(s.name);
        return sa === aDisp || sa === aRaw;
      });
      if (exact.length === 1) return exact[0];
    }

    // 3. Tail / short-name match (e.g., "H.Cường" -> "Nguyễn Hải Cường", "Đức" -> "Tạ Anh Đức")
    const token = (nDisp || nRaw).includes('.') ? (nDisp || nRaw).split('.').pop().trim() : (nDisp || nRaw);
    const aToken = stripAccents(token);
    if (aToken.length >= 2) {
      const tailMatches = list.filter((s) => {
        const sa = stripAccents(s.name);
        return sa.endsWith(' ' + aToken) || sa === aToken;
      });
      if (tailMatches.length === 1) return tailMatches[0];
      if (tailMatches.length > 1 && subjectsSet && subjectsSet.size > 0) {
        const subjKeywords = Array.from(subjectsSet).map((x) => {
          const k = stripAccents(x);
          if (k === 'gdqpan' || k === 'qp' || k === 'qpan') return 'quoc phong';
          if (k === 'gdtc' || k === 'td') return 'the duc';
          if (k === 'gdcd' || k === 'gdktpl' || k === 'ktpl') return 'kinh te';
          if (k === 'ngngu' || k === 'anh' || k === 'nn') return 'tieng anh';
          if (k === 'li' || k === 'ly') return 'vat ly';
          if (k === 'van') return 'ngu van';
          if (k === 'su') return 'lich su';
          if (k === 'dia') return 'dia ly';
          if (k === 'tin') return 'tin hoc';
          if (k === 'cn' || k === 'cong nghe') return 'cong nghe';
          return k;
        });
        const narrowed = tailMatches.filter((s) => {
          const ss = stripAccents(s.subject);
          return ss && subjKeywords.some((sj) => ss.includes(sj) || sj.includes(ss));
        });
        if (narrowed.length === 1) return narrowed[0];
        if (narrowed.length > 1) {
          // Further narrow by dot prefix if any (e.g. "Ng.Loan")
          const dotM = aDisp.match(/^([a-z]+)\.\s*([a-z]+)$/) || aRaw.match(/^([a-z]+)\.\s*([a-z]+)$/);
          if (dotM) {
            const pref = dotM[1];
            const prefMatch = narrowed.filter((s) => stripAccents(s.name).split(' ').slice(0, -1).some((w) => w.startsWith(pref)));
            if (prefMatch.length >= 1) return prefMatch[0];
          }
          return narrowed[0];
        }
      }
      // Match initial + last name like "H.Cường" or "Ng.Loan"
      const dotMatch = aDisp.match(/^([a-z]+)\.\s*([a-z]+)$/) || aRaw.match(/^([a-z]+)\.\s*([a-z]+)$/);
      if (dotMatch) {
        const prefix = dotMatch[1];
        const last = dotMatch[2];
        const byPrefix = list.filter((s) => {
          const parts = stripAccents(s.name).split(' ').filter(Boolean);
          if (parts.length < 2) return false;
          const lastWord = parts[parts.length - 1];
          const midOrFirst = parts.slice(0, -1);
          return lastWord === last && midOrFirst.some((w) => w.startsWith(prefix));
        });
        if (byPrefix.length >= 1) return byPrefix[0];
      }
    }
    return null;
  }

  async function importFromFile(file) {
    if (!file || !global.ExcelTkbImporter || !global.ExcelTkbImporter.readSpreadsheetRows) {
      throw new Error('Không tìm thấy bộ đọc Excel/CSV.');
    }
    const rows = await global.ExcelTkbImporter.readSpreadsheetRows(file);
    if (!rows || rows.length < 2) throw new Error('File không có dữ liệu.');

    // Find header row
    let headerIdx = 0;
    let colName = -1, colDept = -1, colRole = -1, colSubj = -1;
    for (let r = 0; r < Math.min(8, rows.length); r++) {
      const row = rows[r].map((c) => normKey(c));
      const idxN = row.findIndex((c) => c.includes('họ và tên') || c.includes('họ tên') || c === 'tên' || c.includes('giáo viên'));
      const idxD = row.findIndex((c) => c.includes('tổ bộ môn') || c.includes('tổ chuyên môn') || c === 'tổ');
      if (idxN >= 0 && idxD >= 0) {
        headerIdx = r;
        colName = idxN;
        colDept = idxD;
        colRole = row.findIndex((c) => c.includes('chức vụ'));
        colSubj = row.findIndex((c) => c.includes('môn dạy') || c === 'môn');
        break;
      }
    }
    if (colName < 0 || colDept < 0) {
      colName = 1; colDept = 2; colRole = 3; colSubj = 4;
    }

    const parsed = [];
    for (let r = headerIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      const name = String((row && row[colName]) || '').trim();
      const dept = String((row && row[colDept]) || '').trim();
      const role = colRole >= 0 ? String((row && row[colRole]) || '').trim() : 'Giáo viên';
      const subject = colSubj >= 0 ? String((row && row[colSubj]) || '').trim() : '';
      if (!name || !dept || /^văn phòng$/i.test(dept)) continue;
      parsed.push({ name, dept, role: role || 'Giáo viên', subject });
    }
    if (!parsed.length) throw new Error('Không tìm thấy dòng Tổ chuyên môn hợp lệ trong file.');
    saveStaffList(parsed);
    return parsed;
  }

  async function downloadTemplate() {
    if (!global.ExcelTkbImporter || !global.ExcelTkbImporter.createWorkbook || !global.ZipExporter) return;
    const list = loadStaffList();
    const rows = [
      ['STT', 'Họ và tên', 'Tổ bộ môn', 'Nhóm chức vụ', 'Môn dạy']
    ];
    list.forEach((s, idx) => {
      rows.push([idx + 1, s.name, s.dept, s.role || 'Giáo viên', s.subject || '']);
    });
    const wb = global.ExcelTkbImporter.createWorkbook([
      { name: 'CanBo', rows, opts: { styled: true, headerRowIdx: 0, colWidths: [6, 26, 30, 22, 26] } }
    ]);
    await global.ZipExporter.triggerBlobDownload(wb, 'Mau To chuyen mon.xlsx');
  }

  function setTeacherDept(rawName, displayName, subjectsSet, deptName) {
    const list = loadStaffList();
    const matched = findStaffForTeacher(rawName, displayName, subjectsSet);
    const cleanDept = String(deptName || '').trim();
    if (matched) {
      const idx = list.findIndex((s) => s.name === matched.name && s.dept === matched.dept);
      if (idx >= 0) {
        if (!cleanDept) {
          list.splice(idx, 1);
        } else {
          list[idx] = { ...list[idx], dept: cleanDept };
        }
      }
    } else if (cleanDept) {
      list.push({
        name: String(displayName || rawName || '').trim(),
        dept: cleanDept,
        role: 'Giáo viên',
        subject: subjectsSet && subjectsSet.size ? Array.from(subjectsSet)[0] : ''
      });
    }
    saveStaffList(list);
    return list;
  }

  global.ToChuyenMon = {
    loadStaffList,
    saveStaffList,
    getDepartments,
    findStaffForTeacher,
    setTeacherDept,
    importFromFile,
    downloadTemplate
  };
})(window);
