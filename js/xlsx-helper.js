/**
 * Zero-dependency Pure-JS Excel (.xlsx) & CSV Reader/Writer
 * Uses ZipExporter for creating valid .xlsx files and native DecompressionStream('deflate-raw')
 * for reading compressed .xlsx files created by Microsoft Excel / WPS / Google Sheets.
 */
(function (global) {
  'use strict';

  function escXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colIndexToLetter(idx) {
    let n = idx + 1;
    let s = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function colLetterToIndex(letters) {
    let idx = 0;
    const up = String(letters || '').toUpperCase();
    for (let i = 0; i < up.length; i++) {
      idx = idx * 26 + (up.charCodeAt(i) - 64);
    }
    return Math.max(0, idx - 1);
  }

  /**
   * Generate a valid .xlsx Blob from a 2D array of strings.
   * Row 0 is styled as a bold blue header; all data cells use Text format (@) so Excel preserves leading 0s on phone numbers.
   */
  function buildXlsxBlob(rows, sheetName, colWidths) {
    const encoder = new TextEncoder();
    const safeSheet = escXml((sheetName || 'Danh_Ba').slice(0, 31));

    const contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-package.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>';

    const rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    const workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="' + safeSheet + '" sheetId="1" r:id="rId1"/></sheets>' +
      '</workbook>';

    const workbookRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    // Style 0: default, Style 1: bold blue header, Style 2: text format (@) for leading zeros
    const stylesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2">' +
      '<font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font>' +
      '</fonts>' +
      '<fills count="3">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF1E40AF"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="2">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border>' +
      '<left style="thin"><color rgb="FFCBD5E1"/></left>' +
      '<right style="thin"><color rgb="FFCBD5E1"/></right>' +
      '<top style="thin"><color rgb="FFCBD5E1"/></top>' +
      '<bottom style="thin"><color rgb="FFCBD5E1"/></bottom>' +
      '<diagonal/></border>' +
      '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="49" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/>' +
      '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyNumberFormat="1"/>' +
      '</cellXfs>' +
      '</styleSheet>';

    let colsXml = '';
    if (colWidths && colWidths.length > 0) {
      colsXml = '<cols>';
      colWidths.forEach((w, i) => {
        colsXml += `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`;
      });
      colsXml += '</cols>';
    }

    let sheetDataXml = '<sheetData>';
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      const rowNum = r + 1;
      const styleId = r === 0 ? 1 : 2;
      sheetDataXml += `<row r="${rowNum}"${r === 0 ? ' ht="24" customHeight="1"' : ''}>`;
      for (let c = 0; c < row.length; c++) {
        const ref = colIndexToLetter(c) + rowNum;
        const val = String(row[c] == null ? '' : row[c]);
        sheetDataXml +=
          `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t xml:space="preserve">${escXml(val)}</t></is></c>`;
      }
      sheetDataXml += '</row>';
    }
    sheetDataXml += '</sheetData>';

    const worksheetXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      colsXml +
      sheetDataXml +
      '</worksheet>';

    const files = [
      { path: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
      { path: '_rels/.rels', data: encoder.encode(rootRelsXml) },
      { path: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
      { path: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
      { path: 'xl/styles.xml', data: encoder.encode(stylesXml) },
      { path: 'xl/worksheets/sheet1.xml', data: encoder.encode(worksheetXml) }
    ];

    const rawZipBlob = global.ZipExporter.createZipBlob(files);
    return new Blob([rawZipBlob], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  // ==================== ZIP / XLSX READER ====================

  function findEocdOffset(bytes) {
    const minOff = Math.max(0, bytes.length - 65558);
    for (let i = bytes.length - 22; i >= minOff; i--) {
      if (
        bytes[i] === 0x50 &&
        bytes[i + 1] === 0x4b &&
        bytes[i + 2] === 0x05 &&
        bytes[i + 3] === 0x06
      ) {
        return i;
      }
    }
    return -1;
  }

  async function extractZipEntriesMap(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const eocdOff = findEocdOffset(bytes);
    if (eocdOff < 0) {
      throw new Error('File không đúng cấu trúc .xlsx (ZIP).');
    }

    const totalEntries = view.getUint16(eocdOff + 10, true);
    let cdOffset = view.getUint32(eocdOff + 16, true);
    const entries = new Map();
    const decoder = new TextDecoder('utf-8');

    for (let i = 0; i < totalEntries; i++) {
      if (cdOffset + 46 > bytes.length || view.getUint32(cdOffset, true) !== 0x02014b50) {
        break;
      }
      const method = view.getUint16(cdOffset + 10, true);
      const compSize = view.getUint32(cdOffset + 20, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localHeaderOff = view.getUint32(cdOffset + 42, true);

      const entryName = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commentLen;

      if (localHeaderOff + 30 <= bytes.length && view.getUint32(localHeaderOff, true) === 0x04034b50) {
        const lhNameLen = view.getUint16(localHeaderOff + 26, true);
        const lhExtraLen = view.getUint16(localHeaderOff + 28, true);
        const dataStart = localHeaderOff + 30 + lhNameLen + lhExtraLen;
        const slice = bytes.subarray(dataStart, dataStart + compSize);
        entries.set(entryName.replace(/^\/+/, ''), { method, slice });
      }
    }

    return entries;
  }

  async function readEntryText(entry) {
    if (!entry) return '';
    if (entry.method === 0) {
      return new TextDecoder('utf-8').decode(entry.slice);
    }
    if (entry.method === 8) {
      if (typeof DecompressionStream !== 'function') {
        throw new Error('Trình duyệt quá cũ, không hỗ trợ giải nén file .xlsx. Hãy lưu file dạng .CSV UTF-8 hoặc cập nhật Chrome/Edge.');
      }
      const ds = new DecompressionStream('deflate-raw');
      const stream = new Blob([entry.slice]).stream().pipeThrough(ds);
      return await new Response(stream).text();
    }
    throw new Error('Phương thức nén ZIP không được hỗ trợ (' + entry.method + ').');
  }

  function parseSharedStrings(xmlText) {
    if (!xmlText) return [];
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    const siNodes = doc.getElementsByTagName('si');
    const strings = [];
    for (let i = 0; i < siNodes.length; i++) {
      const tNodes = siNodes[i].getElementsByTagName('t');
      let acc = '';
      for (let j = 0; j < tNodes.length; j++) {
        acc += tNodes[j].textContent || '';
      }
      strings.push(acc);
    }
    return strings;
  }

  function parseWorksheetRows(xmlText, sharedStrings) {
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    const rowNodes = doc.getElementsByTagName('row');
    const rows = [];

    for (let r = 0; r < rowNodes.length; r++) {
      const rowEl = rowNodes[r];
      const cellNodes = rowEl.getElementsByTagName('c');
      const rowArr = [];
      let fallbackCol = 0;

      for (let c = 0; c < cellNodes.length; c++) {
        const cEl = cellNodes[c];
        const ref = cEl.getAttribute('r') || '';
        const match = ref.match(/^([A-Za-z]+)(\d+)$/);
        const colIdx = match ? colLetterToIndex(match[1]) : fallbackCol;
        fallbackCol = colIdx + 1;

        const type = cEl.getAttribute('t') || '';
        let val = '';

        if (type === 'inlineStr') {
          const isNodes = cEl.getElementsByTagName('t');
          for (let k = 0; k < isNodes.length; k++) {
            val += isNodes[k].textContent || '';
          }
        } else {
          const vNode = cEl.getElementsByTagName('v')[0];
          const rawV = vNode ? (vNode.textContent || '') : '';
          if (type === 's') {
            const idx = parseInt(rawV, 10);
            val = !isNaN(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
          } else {
            val = rawV;
          }
        }

        while (rowArr.length <= colIdx) rowArr.push('');
        rowArr[colIdx] = val;
      }

      if (rowArr.some((cell) => String(cell).trim() !== '')) {
        rows.push(rowArr);
      }
    }

    return rows;
  }

  function findFirstSheetPath(entries, wbXml, wbRelsXml) {
    if (wbXml && wbRelsXml) {
      try {
        const wbDoc = new DOMParser().parseFromString(wbXml, 'text/xml');
        const firstSheet = wbDoc.getElementsByTagName('sheet')[0];
        const rId = firstSheet ? firstSheet.getAttribute('r:id') || firstSheet.getAttribute('id') : '';
        if (rId) {
          const relDoc = new DOMParser().parseFromString(wbRelsXml, 'text/xml');
          const rels = relDoc.getElementsByTagName('Relationship');
          for (let i = 0; i < rels.length; i++) {
            if (rels[i].getAttribute('Id') === rId) {
              let target = (rels[i].getAttribute('Target') || '').replace(/^\/+/, '');
              if (!target.startsWith('xl/')) target = 'xl/' + target;
              if (entries.has(target)) return target;
            }
          }
        }
      } catch (_) {}
    }

    if (entries.has('xl/worksheets/sheet1.xml')) return 'xl/worksheets/sheet1.xml';
    for (const key of entries.keys()) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(key)) return key;
    }
    return '';
  }

  function parseCsvText(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '');
    if (lines.length === 0) return [];

    // Detect delimiter from first line
    const first = lines[0];
    let delim = ',';
    if (first.includes('\t')) delim = '\t';
    else if ((first.match(/;/g) || []).length > (first.match(/,/g) || []).length) delim = ';';

    return lines.map((line) => {
      const cells = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === delim && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    });
  }

  async function parseExcelOrCsvFile(file) {
    const name = (file && file.name) || '';
    if (/\.xls$/i.test(name)) {
      throw new Error('Định dạng .xls cũ (Excel 97-2003) chưa hỗ trợ trực tiếp. Trong Excel hãy chọn "Save As -> Excel Workbook (.xlsx)".');
    }

    if (/\.(csv|tsv|txt)$/i.test(name)) {
      const text = await file.text();
      return parseCsvText(text);
    }

    const buf = await file.arrayBuffer();
    const entries = await extractZipEntriesMap(buf);
    const ssEntry = entries.get('xl/sharedStrings.xml');
    const wbEntry = entries.get('xl/workbook.xml');
    const relsEntry = entries.get('xl/_rels/workbook.xml.rels');

    const [ssXml, wbXml, relsXml] = await Promise.all([
      readEntryText(ssEntry),
      readEntryText(wbEntry),
      readEntryText(relsEntry)
    ]);

    const sheetPath = findFirstSheetPath(entries, wbXml, relsXml);
    if (!sheetPath || !entries.has(sheetPath)) {
      throw new Error('Không tìm thấy trang tính (Sheet) trong file Excel.');
    }

    const sheetXml = await readEntryText(entries.get(sheetPath));
    const sharedStrings = parseSharedStrings(ssXml);
    return parseWorksheetRows(sheetXml, sharedStrings);
  }

  async function parseAllSheetsFromFile(file) {
    const name = (file && file.name) || '';
    if (/\.xls$/i.test(name)) {
      throw new Error('Định dạng .xls cũ (Excel 97-2003) chưa hỗ trợ trực tiếp. Trong Excel hãy chọn "Save As -> Excel Workbook (.xlsx)".');
    }
    if (/\.(csv|tsv|txt)$/i.test(name)) {
      const text = await file.text();
      return [{ name: 'Sheet1', rows: parseCsvText(text) }];
    }

    const buf = await file.arrayBuffer();
    const entries = await extractZipEntriesMap(buf);
    const ssEntry = entries.get('xl/sharedStrings.xml');
    const wbEntry = entries.get('xl/workbook.xml');
    const relsEntry = entries.get('xl/_rels/workbook.xml.rels');

    const [ssXml, wbXml, relsXml] = await Promise.all([
      readEntryText(ssEntry),
      readEntryText(wbEntry),
      readEntryText(relsEntry)
    ]);
    const sharedStrings = parseSharedStrings(ssXml);

    const out = [];
    if (wbXml && relsXml) {
      try {
        const wbDoc = new DOMParser().parseFromString(wbXml, 'text/xml');
        const relDoc = new DOMParser().parseFromString(relsXml, 'text/xml');
        const rels = Array.from(relDoc.getElementsByTagName('Relationship'));
        const sheetEls = Array.from(wbDoc.getElementsByTagName('sheet'));
        for (let i = 0; i < sheetEls.length; i++) {
          const sName = sheetEls[i].getAttribute('name') || `Sheet${i + 1}`;
          const rId = sheetEls[i].getAttribute('r:id') || sheetEls[i].getAttribute('id');
          const rel = rels.find((r) => r.getAttribute('Id') === rId);
          if (!rel) continue;
          let target = (rel.getAttribute('Target') || '').replace(/^\/+/, '');
          if (!target.startsWith('xl/')) target = 'xl/' + target;
          if (!entries.has(target)) continue;
          const sXml = await readEntryText(entries.get(target));
          out.push({ name: sName, rows: parseWorksheetRows(sXml, sharedStrings) });
        }
      } catch (_) {}
    }

    if (out.length === 0) {
      const firstPath = findFirstSheetPath(entries, wbXml, relsXml);
      if (firstPath && entries.has(firstPath)) {
        const sXml = await readEntryText(entries.get(firstPath));
        out.push({ name: 'Sheet1', rows: parseWorksheetRows(sXml, sharedStrings) });
      }
    }
    return out;
  }

  global.XlsxHelper = {
    buildXlsxBlob,
    parseExcelOrCsvFile,
    parseAllSheetsFromFile
  };
})(window);
