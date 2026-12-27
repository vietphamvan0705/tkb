/**
 * Universal Excel (.xlsx) & CSV/TSV TKB Importer (13 formats) + 13-Sheet Template Generator
 * Ported from Tool-DayThay-TKB and adapted to output FETParser-compatible fetData.
 */
(function (global) {
  'use strict';

  const ALL_DAYS_6 = ['HAI', 'BA', 'TƯ', 'NĂM', 'SÁU', 'BẢY'];
  const DAY_LABELS = {
    HAI: 'Thứ 2',
    BA: 'Thứ 3',
    TƯ: 'Thứ 4',
    NĂM: 'Thứ 5',
    SÁU: 'Thứ 6',
    BẢY: 'Thứ 7'
  };
  const DAY_TO_NUM = { HAI: 2, BA: 3, TƯ: 4, NĂM: 5, SÁU: 6, BẢY: 7 };
  const SESSIONS = ['Sáng', 'Chiều'];

  // ==================== 1. PURE JS .XLSX READER ====================
  const XlsxReader = {
    async readFile(arrayBuffer) {
      const entries = await this.unzip(arrayBuffer);
      const decoder = new TextDecoder('utf-8');
      const getXml = (p) =>
        entries[p] ? new DOMParser().parseFromString(decoder.decode(entries[p]), 'application/xml') : null;

      const ss = [];
      const ssDoc = getXml('xl/sharedStrings.xml');
      if (ssDoc) {
        const sis = ssDoc.getElementsByTagName('si');
        for (let i = 0; i < sis.length; i++) {
          const ts = sis[i].getElementsByTagName('t');
          let s = '';
          for (let j = 0; j < ts.length; j++) s += ts[j].textContent || '';
          ss.push(s);
        }
      }

      const wbDoc = getXml('xl/workbook.xml');
      const relsDoc = getXml('xl/_rels/workbook.xml.rels');
      if (!wbDoc || !relsDoc) throw new Error('File .xlsx không hợp lệ.');

      const relMap = {};
      const rels = relsDoc.getElementsByTagName('Relationship');
      for (let i = 0; i < rels.length; i++) {
        let t = rels[i].getAttribute('Target') || '';
        if (t.startsWith('/')) t = t.slice(1);
        if (!t.startsWith('xl/')) t = 'xl/' + t;
        relMap[rels[i].getAttribute('Id')] = t;
      }

      const sheets = {};
      const els = wbDoc.getElementsByTagName('sheet');
      for (let i = 0; i < els.length; i++) {
        const p = relMap[els[i].getAttribute('r:id')];
        if (p && entries[p]) {
          sheets[els[i].getAttribute('name')] = this.parseSheet(getXml(p), ss);
        }
      }
      return sheets;
    },

    colToIdx(s) {
      let n = 0;
      for (let i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
      return n - 1;
    },

    parseRef(ref) {
      const m = ref.match(/^([A-Z]+)(\d+)$/);
      return m ? { c: this.colToIdx(m[1]), r: parseInt(m[2], 10) - 1 } : null;
    },

    parseSheet(doc, ss) {
      const grid = [];
      const ensure = (r) => {
        while (grid.length <= r) grid.push([]);
      };
      const cells = doc.getElementsByTagName('c');
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const ref = this.parseRef(c.getAttribute('r') || '');
        if (!ref) continue;
        const t = c.getAttribute('t');
        let val = '';
        if (t === 'inlineStr') {
          const ts = c.getElementsByTagName('t');
          for (let j = 0; j < ts.length; j++) val += ts[j].textContent || '';
        } else {
          const v = c.getElementsByTagName('v')[0];
          if (v) {
            val = v.textContent || '';
            if (t === 's') val = ss[parseInt(val, 10)] || '';
          }
        }
        ensure(ref.r);
        grid[ref.r][ref.c] = val.trim();
      }

      const merges = doc.getElementsByTagName('mergeCell');
      for (let i = 0; i < merges.length; i++) {
        const rg = (merges[i].getAttribute('ref') || '').split(':');
        if (rg.length !== 2) continue;
        const p1 = this.parseRef(rg[0]);
        const p2 = this.parseRef(rg[1]);
        if (!p1 || !p2) continue;
        const top = (grid[p1.r] && grid[p1.r][p1.c]) || '';
        if (!top) continue;
        for (let r = p1.r; r <= p2.r; r++) {
          ensure(r);
          for (let c = p1.c; c <= p2.c; c++) {
            if (!grid[r][c]) grid[r][c] = top;
          }
        }
      }
      return grid;
    },

    async unzip(buf) {
      const view = new DataView(buf);
      const u8 = new Uint8Array(buf);
      let eocd = -1;
      for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
          eocd = i;
          break;
        }
      }
      if (eocd === -1) throw new Error('Không phải file ZIP/XLSX hợp lệ.');
      const cdSize = view.getUint32(eocd + 12, true);
      const cdOff = view.getUint32(eocd + 16, true);
      const dec = new TextDecoder('utf-8');
      const res = {};
      let ptr = cdOff;
      while (ptr < cdOff + cdSize) {
        if (view.getUint32(ptr, true) !== 0x02014b50) break;
        const method = view.getUint16(ptr + 10, true);
        const cSize = view.getUint32(ptr + 20, true);
        const nLen = view.getUint16(ptr + 28, true);
        const eLen = view.getUint16(ptr + 30, true);
        const cmLen = view.getUint16(ptr + 32, true);
        const lOff = view.getUint32(ptr + 42, true);
        const name = dec.decode(u8.subarray(ptr + 46, ptr + 46 + nLen));
        ptr += 46 + nLen + eLen + cmLen;
        if (name.endsWith('/')) continue;
        const ln = view.getUint16(lOff + 26, true);
        const le = view.getUint16(lOff + 28, true);
        const comp = u8.subarray(lOff + 30 + ln + le, lOff + 30 + ln + le + cSize);
        if (method === 0) {
          res[name] = comp;
        } else if (method === 8) {
          res[name] = new Uint8Array(
            await new Response(new Blob([comp]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
          );
        }
      }
      return res;
    }
  };

  // ==================== 2. PURE JS .XLSX WRITER (13 TEMPLATES) ====================
  const XlsxWriter = {
    crcTable: (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
      }
      return t;
    })(),

    crc32(u8) {
      let c = 0xffffffff;
      for (let i = 0; i < u8.length; i++) c = this.crcTable[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    },

    escXml(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    },

    idxToCol(i) {
      let s = '';
      let n = i + 1;
      while (n > 0) {
        const r = (n - 1) % 26;
        s = String.fromCharCode(65 + r) + s;
        n = Math.floor((n - 1) / 26);
      }
      return s;
    },

    sheetXml(rows, opts) {
      const o = opts || {};
      const colWidths = o.colWidths || [];
      const styled = !!o.styled;
      const headerRowIdx = o.headerRowIdx != null ? o.headerRowIdx : -1;
      const maxCols = Math.max(colWidths.length, ...rows.map((r) => (r || []).length), 1);
      const totalWidth = colWidths.length ? colWidths.reduce((a, b) => a + b, 0) : maxCols * 14;
      const orientation = o.orientation || (maxCols >= 7 || totalWidth > 95 ? 'landscape' : 'portrait');

      let xml =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
      if (styled) xml += '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>';
      if (o.freezeRows || o.freezeCols) {
        const fr = o.freezeRows || 0;
        const fc = o.freezeCols || 0;
        const topLeft = this.idxToCol(fc) + (fr + 1);
        const activePane = fr && fc ? 'bottomRight' : fr ? 'bottomLeft' : 'topRight';
        xml += `<sheetViews><sheetView workbookViewId="0"><pane${fc ? ` xSplit="${fc}"` : ''}${fr ? ` ySplit="${fr}"` : ''} topLeftCell="${topLeft}" activePane="${activePane}" state="frozen"/></sheetView></sheetViews>`;
      }
      if (colWidths.length) {
        xml +=
          '<cols>' +
          colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') +
          '</cols>';
      }
      const headerRow = (styled && !o.rawGrid && headerRowIdx >= 0 && Array.isArray(rows[headerRowIdx])) ? rows[headerRowIdx] : [];
      const hasSignCol = headerRow.some((h) => /ký\s*(tên|nhận|nộp)/i.test(String(h || '')));
      const leftColSet = new Set(Array.isArray(o.leftCols) ? o.leftCols : []);
      const rightColSet = new Set(Array.isArray(o.rightCols) ? o.rightCols : []);
      const nameColSet = new Set();
      if (headerRow.length) {
        headerRow.forEach((h, idx) => {
          const t = String(h || '').toLowerCase();
          if (/họ\s*(và\s*)?tên/.test(t) || (/giáo\s*viên/.test(t) && !/tổng|số/.test(t))) {
            nameColSet.add(idx);
          }
          if (!o.leftCols && /họ\s*(và\s*)?tên|giáo\s*viên|tổ\s*cm|môn|chức\s*(vụ|danh)|nhiệm\s*vụ|chi\s*tiết|ghi\s*chú|lý\s*do|quy\s*tắc|đợt|giám\s*thị|cbct|hành\s*lang|vai\s*trò|lớp|phòng\s*\/\s*vị\s*trí/.test(t)) {
            leftColSet.add(idx);
          }
          if (!o.rightCols && /đơn\s*giá|thành\s*tiền|bồi\s*dưỡng/.test(t)) {
            rightColSet.add(idx);
          }
        });
      }
      xml += '<sheetData>';
      rows.forEach((r, rIdx) => {
        const isTitle = styled && !o.rawGrid && rIdx === 0;
        const isSub = styled && !o.rawGrid && ((rIdx === 1 && headerRowIdx >= 2) || (Array.isArray(o.sectionTitleRows) && o.sectionTitleRows.includes(rIdx)));
        const isHeader = styled && !o.rawGrid && (rIdx === headerRowIdx || (Array.isArray(o.extraHeaderRows) && o.extraHeaderRows.includes(rIdx)));
        const isData = styled && !o.rawGrid && !isSub && !isHeader && headerRowIdx >= 0 && rIdx > headerRowIdx;
        const isZebra = isData && ((rIdx - headerRowIdx) % 2 === 0);
        const firstTwoTxt = `${r && r[0] != null ? r[0] : ''} ${r && r[1] != null ? r[1] : ''}`;
        const isSummaryRow = isData && /tổng\s*(cộng|gv|lượt)/i.test(firstTwoTxt);
        let rowHt = '';
        if (o.rawGrid) {
          const arr = r || [];
          if (!arr.length) rowHt = ' ht="14" customHeight="1"';
          else if (arr.some((x) => x && typeof x === 'object' && x.s === 2)) rowHt = ` ht="${o.headerRowHt || 28}" customHeight="1"`;
          else if (arr.some((x) => x && typeof x === 'object' && x.s === 8)) rowHt = ` ht="${o.titleRowHt || 28}" customHeight="1"`;
          else {
            let maxLines = 1;
            arr.forEach((rawVal, cIdx) => {
              const v = rawVal && typeof rawVal === 'object' && 'v' in rawVal ? rawVal.v : rawVal;
              if (v == null || v === '') return;
              const str = String(v);
              const colW = Math.max(8, (colWidths[cIdx] || 18) - 2);
              let lines = 0;
              str.split('\n').forEach((part) => {
                lines += Math.max(1, Math.ceil(part.length / colW));
              });
              if (lines > maxLines) maxLines = lines;
            });
            const minH = o.minDataRowHt || 24;
            const computedH = Math.max(minH, maxLines * 16 + 10);
            rowHt = ` ht="${computedH}" customHeight="1"`;
          }
        } else if (styled) {
          if (isTitle) {
            rowHt = ` ht="${o.titleRowHt || 34}" customHeight="1"`;
          } else if (isSub) {
            rowHt = ` ht="${o.subRowHt || 24}" customHeight="1"`;
          } else if (isHeader) {
            rowHt = ` ht="${o.headerRowHt || 30}" customHeight="1"`;
          } else if (isData) {
            let maxLines = 1;
            (r || []).forEach((rawVal, cIdx) => {
              const v = rawVal && typeof rawVal === 'object' && 'v' in rawVal ? rawVal.v : rawVal;
              if (v == null || v === '') return;
              const str = String(v);
              const colW = Math.max(8, (colWidths[cIdx] || 18) - 2);
              let lines = 0;
              str.split('\n').forEach((part) => {
                lines += Math.max(1, Math.ceil(part.length / colW));
              });
              if (lines > maxLines) maxLines = lines;
            });
            const minH = o.minDataRowHt || (hasSignCol ? 28 : 23);
            const computedH = Math.max(minH, maxLines * 17 + 8);
            rowHt = ` ht="${computedH}" customHeight="1"`;
          }
        }
        xml += `<row r="${rIdx + 1}"${rowHt}>`;
        (r || []).forEach((rawVal, cIdx) => {
          const isObj = rawVal && typeof rawVal === 'object' && 'v' in rawVal;
          const val = isObj ? rawVal.v : rawVal;
          const customStyle = isObj && rawVal.s != null ? rawVal.s : null;
          const ref = this.idxToCol(cIdx) + (rIdx + 1);
          if (val === '' || val == null) {
            if (customStyle != null) xml += `<c r="${ref}" s="${customStyle}"/>`;
            else if (isSummaryRow) xml += `<c r="${ref}" s="17"/>`;
            else if (isHeader) xml += `<c r="${ref}" s="2"/>`;
            else if (isData) xml += `<c r="${ref}" s="${isZebra ? 18 : 3}"/>`;
            return;
          }
          let sAttr = '';
          if (customStyle != null) sAttr = ` s="${customStyle}"`;
          else if (isTitle) sAttr = ' s="1"';
          else if (isSub) sAttr = ' s="5"';
          else if (isHeader) sAttr = ' s="2"';
          else if (isSummaryRow) {
            sAttr = (rightColSet.has(cIdx) && typeof val === 'number') ? ' s="25"' : ' s="17"';
          } else if (isData) {
            const strTrim = typeof val === 'string' ? val.trim() : '';
            if (strTrim && /^(x|✓|coi thi|coi buổi này|đủ|đủ đm|tham gia|đạt)$/i.test(strTrim)) sAttr = ' s="21"';
            else if (strTrim && /^(hl\s*\(cố định\)|hành lang\s*\(cố định\)|🔒\s*hành lang)$/i.test(strTrim)) sAttr = ' s="22"';
            else if (strTrim && /^(miễn cả kỳ|miễn \(bgh\)|miễn \(hội đồng\)|nghỉ$|nghỉ\s*\/\s*bận$|nghỉ trọn đợt|vượt\s*\+)/i.test(strTrim)) sAttr = ' s="23"';
            else if (strTrim && /^(thiếu\s+\d+|nghỉ theo buổi|nghỉ\s+\d+\/\d+b|có\s+\d+t\s+tkb|có tiết buổi thi này)/i.test(strTrim)) sAttr = ' s="24"';
            else if (rightColSet.has(cIdx) && typeof val === 'number') sAttr = isZebra ? ' s="26"' : ' s="16"';
            else if (nameColSet.has(cIdx)) sAttr = isZebra ? ' s="20"' : ' s="15"';
            else if (leftColSet.has(cIdx)) sAttr = isZebra ? ' s="19"' : ' s="14"';
            else sAttr = isZebra ? ' s="18"' : ' s="3"';
          }
          if (typeof val === 'number') xml += `<c r="${ref}"${sAttr}><v>${val}</v></c>`;
          else xml += `<c r="${ref}" t="inlineStr"${sAttr}><is><t>${this.escXml(val)}</t></is></c>`;
        });
        xml += '</row>';
      });
      xml += '</sheetData>';
      if (o.merges && o.merges.length) {
        xml += `<mergeCells count="${o.merges.length}">` + o.merges.map((m) => `<mergeCell ref="${m}"/>`).join('') + '</mergeCells>';
      } else if (styled && !o.rawGrid && maxCols > 1 && headerRowIdx >= 2) {
        const lastCol = this.idxToCol(maxCols - 1);
        xml += `<mergeCells count="2"><mergeCell ref="A1:${lastCol}1"/><mergeCell ref="A2:${lastCol}2"/></mergeCells>`;
      }
      if (o.dataValidations && o.dataValidations.length) {
        xml += `<dataValidations count="${o.dataValidations.length}">` +
          o.dataValidations.map((dv) =>
            `<dataValidation type="${dv.type || 'list'}" allowBlank="${dv.allowBlank === false ? '0' : '1'}" showInputMessage="1" showErrorMessage="0" sqref="${this.escXml(dv.sqref)}"><formula1>${this.escXml(dv.formula1)}</formula1></dataValidation>`
          ).join('') +
          '</dataValidations>';
      }
      if (styled) {
        const fitH = o.fitToHeight != null ? o.fitToHeight : 0;
        xml += `<printOptions horizontalCentered="1"${fitH === 1 ? ' verticalCentered="1"' : ''}/>`;
        xml += '<pageMargins left="0.4" right="0.4" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>';
        xml += `<pageSetup paperSize="9" orientation="${orientation}" fitToWidth="1" fitToHeight="${fitH}"/>`;
      }
      if (o.rowBreaks && o.rowBreaks.length) {
        xml += `<rowBreaks count="${o.rowBreaks.length}" manualBreakCount="${o.rowBreaks.length}">` +
          o.rowBreaks.map((id) => `<brk id="${id}" max="16383" man="1"/>`).join('') +
          '</rowBreaks>';
      }
      return xml + '</worksheet>';
    },

    stylesXml() {
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <fonts count="15">
          <font><sz val="12"/><name val="Times New Roman"/></font>
          <font><b/><sz val="15"/><color rgb="FF1E3A8A"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Times New Roman"/></font>
          <font><sz val="12"/><color rgb="FF0F172A"/><name val="Times New Roman"/></font>
          <font><i/><sz val="11"/><color rgb="FF475569"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FFDC2626"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FF1D4ED8"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FF0F172A"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FF1E3A8A"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FF9A3412"/><name val="Times New Roman"/></font>
          <font><sz val="12"/><color rgb="FF7C2D12"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FF047857"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FF6D28D9"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FFB91C1C"/><name val="Times New Roman"/></font>
          <font><b/><sz val="12"/><color rgb="FFB45309"/><name val="Times New Roman"/></font>
        </fonts>
        <fills count="14">
          <fill><patternFill patternType="none"/></fill>
          <fill><patternFill patternType="gray125"/></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFF8FBFF"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFF5F3FF"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFFEF2F2"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/><bgColor indexed="64"/></patternFill></fill>
        </fills>
        <borders count="2">
          <border><left/><right/><top/><bottom/><diagonal/></border>
          <border><left style="thin"><color rgb="FF475569"/></left><right style="thin"><color rgb="FF475569"/></right><top style="thin"><color rgb="FF475569"/></top><bottom style="thin"><color rgb="FF475569"/></bottom><diagonal/></border>
        </borders>
        <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
        <cellXfs count="27">
          <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
          <xf numFmtId="0" fontId="1" fillId="8" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="7" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="6" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
          <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
          <xf numFmtId="0" fontId="8" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="9" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="10" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="3" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="8" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="3" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="3" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="7" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="11" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="12" fillId="11" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="13" fillId="12" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="0" fontId="14" fillId="13" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="3" fontId="8" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
          <xf numFmtId="3" fontId="3" fillId="9" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
        </cellXfs>
      </styleSheet>`;
    },

    buildZip(files) {
      const enc = new TextEncoder();
      const parts = [];
      const central = [];
      let offset = 0;
      files.forEach((f) => {
        const nameBytes = enc.encode(f.name);
        const dataBytes = enc.encode(f.content);
        const crc = this.crc32(dataBytes);
        const lh = new ArrayBuffer(30 + nameBytes.length);
        const lv = new DataView(lh);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(8, 0, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, dataBytes.length, true);
        lv.setUint32(22, dataBytes.length, true);
        lv.setUint16(26, nameBytes.length, true);
        new Uint8Array(lh).set(nameBytes, 30);
        parts.push(new Uint8Array(lh), dataBytes);

        const ch = new ArrayBuffer(46 + nameBytes.length);
        const cv = new DataView(ch);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(10, 0, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, dataBytes.length, true);
        cv.setUint32(24, dataBytes.length, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint32(42, offset, true);
        new Uint8Array(ch).set(nameBytes, 46);
        central.push(new Uint8Array(ch));
        offset += lh.byteLength + dataBytes.length;
      });
      const cdSize = central.reduce((a, b) => a + b.byteLength, 0);
      const eocd = new ArrayBuffer(22);
      const ev = new DataView(eocd);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(8, files.length, true);
      ev.setUint16(10, files.length, true);
      ev.setUint32(12, cdSize, true);
      ev.setUint32(16, offset, true);
      return new Blob([...parts, ...central, new Uint8Array(eocd)], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
    },

    createWorkbook(sheetsArr) {
      const printTitleDefs = [];
      sheetsArr.forEach((s, i) => {
        const o = s.opts || {};
        if (o.styled && !o.rawGrid && o.headerRowIdx != null && o.headerRowIdx >= 0) {
          const safeSh = String(s.name || '').replace(/'/g, "''");
          printTitleDefs.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${this.escXml(safeSh)}'!$1:$${o.headerRowIdx + 1}</definedName>`);
        }
      });
      const definedNamesXml = printTitleDefs.length ? `<definedNames>${printTitleDefs.join('')}</definedNames>` : '';
      const files = [
        {
          name: '[Content_Types].xml',
          content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheetsArr.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`
        },
        {
          name: '_rels/.rels',
          content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
        },
        {
          name: 'xl/workbook.xml',
          content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetsArr.map((s, i) => `<sheet name="${this.escXml(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets>${definedNamesXml}</workbook>`
        },
        {
          name: 'xl/_rels/workbook.xml.rels',
          content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${sheetsArr.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`
        },
        { name: 'xl/styles.xml', content: this.stylesXml() }
      ];
      sheetsArr.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, content: this.sheetXml(s.rows, s.opts || {}) }));
      return this.buildZip(files);
    }
  };

  // ==================== 3. CELL & FORMAT PARSERS (13 FORMATS) ====================
  function parseCell(c) {
    if (!c) return null;
    const raw = String(c).trim();
    if (!raw || raw === '-' || raw === '---') return null;

    if (raw.includes('\n')) {
      const lines = raw.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      if (lines.length >= 2) {
        const subj = lines[0];
        const tea = lines[1].replace(/^\(|\)$/g, '').replace(/^GV[:.\s]*/i, '').trim();
        if (subj && tea) return { subject: subj, teacher: tea };
      }
    }

    const mParen = raw.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
    if (mParen) {
      const subj = mParen[1].trim();
      const tea = mParen[2].replace(/^GV[:.\s]*/i, '').trim();
      if (subj && tea) return { subject: subj, teacher: tea };
    }

    const normDash = raw.replace(/\s*[–—]\s*/g, '-');
    const i = normDash.lastIndexOf('-');
    if (i > 0 && i < normDash.length - 1) {
      const subj = normDash.slice(0, i).trim();
      const tea = normDash.slice(i + 1).trim();
      if (subj && tea) return { subject: subj, teacher: tea };
    }

    const mSlash = raw.match(/^(.+?)\s*\/\s*(.+)$/);
    if (mSlash && mSlash[1].trim() && mSlash[2].trim()) {
      return { subject: mSlash[1].trim(), teacher: mSlash[2].trim() };
    }
    return null;
  }

  function normalizeDayStr(s) {
    const u = String(s || '').trim().toUpperCase();
    if (u.includes('HAI') || u === '2' || u === 'T2' || u === 'THỨ 2' || u === 'THU 2' || u.startsWith('MON')) return 'HAI';
    if (u.includes('BA') || u === '3' || u === 'T3' || u === 'THỨ 3' || u === 'THU 3' || u.startsWith('TUE')) return 'BA';
    if (u.includes('TƯ') || (u.includes('TU') && !u.includes('TUE')) || u === '4' || u === 'T4' || u === 'THỨ 4' || u === 'THU 4' || u.startsWith('WED')) return 'TƯ';
    if (u.includes('NĂM') || u.includes('NAM') || u === '5' || u === 'T5' || u === 'THỨ 5' || u === 'THU 5' || u.startsWith('THU')) return 'NĂM';
    if (u.includes('SÁU') || u.includes('SAU') || u === '6' || u === 'T6' || u === 'THỨ 6' || u === 'THU 6' || u.startsWith('FRI')) return 'SÁU';
    if (u.includes('BẢY') || u.includes('BAY') || u === '7' || u === 'T7' || u === 'THỨ 7' || u === 'THU 7' || u.startsWith('SAT')) return 'BẢY';
    return '';
  }

  function parsePeriodAndSession(raw, fallbackSession) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    const low = s.toLowerCase();
    let sess = fallbackSession || 'Sáng';
    if (low.includes('chiều') || low.includes('chieu') || /^c\s*\d+$/i.test(s) || low.includes('afternoon')) sess = 'Chiều';
    else if (low.includes('sáng') || low.includes('sang') || /^s\s*\d+$/i.test(s) || low.includes('morning')) sess = 'Sáng';
    const m = s.match(/(\d+)/);
    if (!m) return null;
    let period = parseInt(m[1], 10);
    if (!period || isNaN(period)) return null;
    if (period >= 6 && period <= 10 && !low.includes('chiều') && !low.includes('chieu')) {
      sess = 'Chiều';
      period = period - 5;
    }
    return { session: sess, period };
  }

  function parseCsvText(txt) {
    const firstLine = txt.split(/\r?\n/)[0] || '';
    const sep = firstLine.includes('\t') ? '\t' : firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
    const rows = [];
    let row = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      const nx = txt[i + 1];
      if (inQ) {
        if (ch === '"' && nx === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQ = false;
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') inQ = true;
        else if (ch === sep) {
          row.push(cur.trim());
          cur = '';
        } else if (ch === '\r' && nx === '\n') {
          row.push(cur.trim());
          rows.push(row);
          row = [];
          cur = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(cur.trim());
          rows.push(row);
          row = [];
          cur = '';
        } else {
          cur += ch;
        }
      }
    }
    if (cur.length || row.length) {
      row.push(cur.trim());
      rows.push(row);
    }
    return rows;
  }

  function recordsToRowsFormat(records) {
    const classes = Array.from(new Set(records.map((r) => r.className))).sort((a, b) =>
      a.localeCompare(b, 'vi', { numeric: true })
    );
    const slotMap = new Map();
    records.forEach((r) => {
      const k = `${r.day}|${r.session}|${r.period}`;
      if (!slotMap.has(k)) {
        slotMap.set(k, [r.day, r.session, r.period, ...new Array(classes.length).fill('')]);
      }
      const cIdx = classes.indexOf(r.className);
      if (cIdx !== -1) slotMap.get(k)[3 + cIdx] = `${r.subject}-${r.teacher}`;
    });
    return { classes, rows: Array.from(slotMap.values()) };
  }

  function parseGridTable(grid, forcedSession) {
    let headerIdx = -1;
    for (let r = 0; r < Math.min(10, grid.length); r++) {
      const row = grid[r] || [];
      if (
        row.some((c) => (c || '').toLowerCase().trim() === 'thứ') &&
        row.some((c) => (c || '').toLowerCase().trim() === 'tiết')
      ) {
        headerIdx = r;
        break;
      }
    }
    if (headerIdx === -1) return null;
    const header = grid[headerIdx];
    const hasBuoi = header.some((c) => (c || '').toLowerCase().trim() === 'buổi');
    const startCol = hasBuoi ? 3 : 2;
    const classes = header.slice(startCol).map((c) => (c || '').trim()).filter(Boolean);
    if (!classes.length) return null;
    let curDay = '';
    let curSess = forcedSession || 'Sáng';
    const rows = [];
    for (let r = headerIdx + 1; r < grid.length; r++) {
      const line = grid[r] || [];
      if (line[0]) curDay = normalizeDayStr(line[0]);
      if (hasBuoi && line[1]) curSess = line[1].trim();
      const period = parseInt(hasBuoi ? line[2] : line[1], 10);
      if (!curDay || !period || isNaN(period)) continue;
      const out = [curDay, curSess, period];
      let hasAny = false;
      for (let c = 0; c < classes.length; c++) {
        const v = (line[startCol + c] || '').trim();
        if (v) hasAny = true;
        out.push(v);
      }
      if (hasAny) rows.push(out);
    }
    return { classes, rows };
  }

  function parseFlatListTable(grid) {
    let hIdx = -1;
    for (let r = 0; r < Math.min(12, grid.length); r++) {
      const row = (grid[r] || []).map((c) => (c || '').toLowerCase().trim());
      const hasCls = row.some((x) => x === 'lớp' || x.includes('mã lớp') || x.includes('tên lớp') || x.includes('students') || x === 'class');
      const hasSub = row.some((x) => x === 'môn' || x.includes('môn học') || x === 'subject');
      const hasTea = row.some((x) => x.includes('giáo viên') || x === 'gv' || x.includes('teacher'));
      if (hasCls && hasSub && hasTea) {
        hIdx = r;
        break;
      }
    }
    if (hIdx === -1) return null;
    const h = grid[hIdx].map((c) => (c || '').toLowerCase().trim());
    const iDay = h.findIndex((x) => x.includes('thứ') || x === 'day' || x.includes('ngày'));
    const iSess = h.findIndex((x) => x.includes('buổi') || x === 'session');
    const iPer = h.findIndex((x) => x.includes('tiết') || x === 'hour' || x === 'period');
    const iCls = h.findIndex((x) => x === 'lớp' || x.includes('mã lớp') || x.includes('tên lớp') || x.includes('students') || x === 'class');
    const iSub = h.findIndex((x) => x === 'môn' || x.includes('môn học') || x === 'subject');
    const iTea = h.findIndex((x) => x.includes('giáo viên') || x === 'gv' || x.includes('teacher'));
    if (iDay === -1 || iPer === -1 || iCls === -1 || iSub === -1 || iTea === -1) return null;
    const isFet = h.some((x) => x.includes('students') || x.includes('activity'));
    const recs = [];
    for (let r = hIdx + 1; r < grid.length; r++) {
      const l = grid[r] || [];
      const day = normalizeDayStr(l[iDay]);
      const fallbackSess = iSess !== -1 && l[iSess] ? (String(l[iSess]).toLowerCase().includes('chiều') ? 'Chiều' : 'Sáng') : 'Sáng';
      const ps = parsePeriodAndSession(l[iPer], fallbackSess);
      const rawCls = (l[iCls] || '').trim();
      const subj = (l[iSub] || '').trim();
      const rawTea = (l[iTea] || '').trim();
      if (!day || !ps || !rawCls || !subj || !rawTea) continue;
      const clsList = rawCls.split(/[+,;]/).map((x) => x.trim()).filter(Boolean);
      const tea = rawTea.split(/[+;]/).map((x) => x.trim()).filter(Boolean).join(', ');
      clsList.forEach((cls) => recs.push({ day, session: ps.session, period: ps.period, className: cls, subject: subj, teacher: tea }));
    }
    if (!recs.length) return null;
    const out = recordsToRowsFormat(recs);
    out.detectedFormat = isFet ? 'FET / ToFET (Danh sách chuẩn)' : 'vnEdu / SMAS / Danh sách phẳng';
    return out;
  }

  function parseHorizontalClassMatrix(grid) {
    let dayRowIdx = -1;
    let perRowIdx = -1;
    for (let r = 0; r < Math.min(12, grid.length - 1); r++) {
      const row = grid[r] || [];
      const dayHits = row.filter((c) => !!normalizeDayStr(c)).length;
      if (dayHits >= 4) {
        const nextRow = grid[r + 1] || [];
        const perHits = nextRow.filter((c) => !!parsePeriodAndSession(c, 'Sáng')).length;
        if (perHits >= 4) {
          dayRowIdx = r;
          perRowIdx = r + 1;
          break;
        }
      }
    }
    if (dayRowIdx === -1) return null;
    const dayRow = grid[dayRowIdx] || [];
    const perRow = grid[perRowIdx] || [];
    const colSlots = [];
    let curDay = '';
    let lastPeriod = 0;
    let curSess = 'Sáng';
    const maxCol = Math.max(dayRow.length, perRow.length);
    for (let c = 1; c < maxCol; c++) {
      const nd = normalizeDayStr(dayRow[c]);
      if (nd && nd !== curDay) {
        curDay = nd;
        lastPeriod = 0;
        curSess = 'Sáng';
      }
      const ps = parsePeriodAndSession(perRow[c], curSess);
      if (curDay && ps) {
        if (ps.session === 'Sáng' && ps.period <= lastPeriod && !String(perRow[c]).toLowerCase().includes('s')) {
          curSess = 'Chiều';
          ps.session = 'Chiều';
        } else {
          curSess = ps.session;
        }
        lastPeriod = ps.period;
        colSlots.push({ col: c, day: curDay, session: ps.session, period: ps.period });
      }
    }
    if (colSlots.length < 4) return null;
    const recs = [];
    for (let r = perRowIdx + 1; r < grid.length; r++) {
      const line = grid[r] || [];
      const cls = (line[0] || '').trim();
      if (!cls || cls.toLowerCase() === 'lớp') continue;
      colSlots.forEach((cs) => {
        const p = parseCell(line[cs.col]);
        if (p && p.teacher) recs.push({ day: cs.day, session: cs.session, period: cs.period, className: cls, subject: p.subject, teacher: p.teacher });
      });
    }
    if (!recs.length) return null;
    const out = recordsToRowsFormat(recs);
    out.detectedFormat = 'Ma trận ngang (aSc TimeTables / Smart Scheduler / STKB)';
    return out;
  }

  function parseSingleClassSheet(grid, sheetName) {
    let hIdx = -1;
    let dayCols = [];
    for (let r = 0; r < Math.min(10, grid.length); r++) {
      const row = grid[r] || [];
      const found = [];
      row.forEach((c, idx) => {
        const nd = normalizeDayStr(c);
        if (nd) found.push({ col: idx, day: nd });
      });
      if (found.length >= 4) {
        hIdx = r;
        dayCols = found;
        break;
      }
    }
    if (hIdx === -1) return null;
    const perCol = dayCols[0].col > 0 ? dayCols[0].col - 1 : 0;
    const sessCol = perCol > 0 ? perCol - 1 : -1;
    let curSess = 'Sáng';
    let lastP = 0;
    const recs = [];
    for (let r = hIdx + 1; r < grid.length; r++) {
      const row = grid[r] || [];
      const joined = row.join(' ').toLowerCase();
      if (joined.includes('buổi chiều') || joined.includes('chiều')) curSess = 'Chiều';
      else if (joined.includes('buổi sáng')) curSess = 'Sáng';
      if (sessCol >= 0 && row[sessCol]) {
        const sl = String(row[sessCol]).toLowerCase();
        if (sl.includes('chiều')) curSess = 'Chiều';
        else if (sl.includes('sáng')) curSess = 'Sáng';
      }
      const ps = parsePeriodAndSession(row[perCol], curSess);
      if (!ps) continue;
      if (ps.session === 'Sáng' && ps.period <= lastP) {
        curSess = 'Chiều';
        ps.session = 'Chiều';
      }
      lastP = ps.period;
      dayCols.forEach((dc) => {
        const p = parseCell(row[dc.col]);
        if (p && p.teacher) recs.push({ day: dc.day, session: ps.session, period: ps.period, className: sheetName.trim(), subject: p.subject, teacher: p.teacher });
      });
    }
    return recs;
  }

  function parsePerClassBlocks(grid) {
    const recs = [];
    let curClass = '';
    let curDays = [];
    let curSess = 'Sáng';
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r] || [];
      const joined = row.join(' ');
      const mCls = joined.match(/lớp\s*:\s*([A-Za-z0-9]+)/i);
      if (mCls) {
        curClass = mCls[1].trim();
        curDays = [];
        continue;
      }
      if (curClass && row.some((c) => (c || '').toLowerCase().trim() === 'tiết') && row.some((c) => normalizeDayStr(c) === 'HAI')) {
        curDays = row.slice(2).map((d) => normalizeDayStr(d));
        continue;
      }
      if (curClass && curDays.length) {
        if (row[0] && (row[0].toLowerCase().includes('sáng') || row[0].toLowerCase().includes('chiều'))) curSess = row[0].trim();
        const p = parseInt(row[1], 10);
        if (!p || isNaN(p)) continue;
        curDays.forEach((d, i) => {
          if (!d) return;
          const parsed = parseCell(row[2 + i]);
          if (parsed && parsed.teacher) recs.push({ day: d, session: curSess, period: p, className: curClass, subject: parsed.subject, teacher: parsed.teacher });
        });
      }
    }
    if (!recs.length) return null;
    const out = recordsToRowsFormat(recs);
    out.detectedFormat = 'Khối từng lớp xếp dọc';
    return out;
  }

  function parseTeacherColumnsTable(grid, forcedSession) {
    const base = parseGridTable(grid, forcedSession);
    if (!base || !base.rows.length) return null;
    let classPrefixHits = 0;
    let totalCells = 0;
    base.rows.forEach((r) => {
      for (let i = 0; i < base.classes.length; i++) {
        const v = r[3 + i];
        if (!v) continue;
        totalCells++;
        if (/^\d+[A-Za-z]\d*\s*-/.test(v)) classPrefixHits++;
      }
    });
    if (totalCells > 0 && classPrefixHits / totalCells > 0.5) {
      const recs = [];
      base.rows.forEach((r) => {
        for (let i = 0; i < base.classes.length; i++) {
          const v = r[3 + i];
          if (!v) continue;
          const idx = v.indexOf('-');
          if (idx === -1) continue;
          recs.push({ day: r[0], session: r[1], period: r[2], className: v.slice(0, idx).trim(), subject: v.slice(idx + 1).trim(), teacher: base.classes[i] });
        }
      });
      if (!recs.length) return null;
      const out = recordsToRowsFormat(recs);
      out.detectedFormat = 'TKB theo cột Giáo viên (Lớp-Môn)';
      return out;
    }
    base.detectedFormat = 'Bảng chuẩn Sáng-Chiều theo Lớp';
    return base;
  }

  function parseSplitSubjectTeacherCols(grid) {
    let subRowIdx = -1;
    for (let r = 1; r < Math.min(12, grid.length); r++) {
      const row = (grid[r] || []).map((c) => (c || '').toLowerCase().trim());
      let pairCount = 0;
      for (let c = 0; c < row.length - 1; c++) {
        if (row[c] === 'môn' && (row[c + 1] === 'gv' || row[c + 1].includes('giáo viên'))) pairCount++;
      }
      if (pairCount >= 2) {
        subRowIdx = r;
        break;
      }
    }
    if (subRowIdx === -1) return null;

    const topRow = grid[subRowIdx - 1] || [];
    const subRow = (grid[subRowIdx] || []).map((c) => (c || '').toLowerCase().trim());
    const hasBuoi = topRow.some((c) => (c || '').toLowerCase().trim() === 'buổi');
    const pairs = [];
    for (let c = 0; c < subRow.length - 1; c++) {
      if (subRow[c] === 'môn' && (subRow[c + 1] === 'gv' || subRow[c + 1].includes('giáo viên'))) {
        const clsName = (topRow[c] || topRow[c + 1] || '').trim();
        if (clsName) pairs.push({ className: clsName, subCol: c, teaCol: c + 1 });
      }
    }
    if (!pairs.length) return null;

    let curDay = '';
    let curSess = 'Sáng';
    const recs = [];
    for (let r = subRowIdx + 1; r < grid.length; r++) {
      const line = grid[r] || [];
      const joined = line.join(' ').toLowerCase();
      if (joined.includes('buổi sáng')) {
        curSess = 'Sáng';
        continue;
      }
      if (joined.includes('buổi chiều')) {
        curSess = 'Chiều';
        continue;
      }
      if (line[0]) curDay = normalizeDayStr(line[0]);
      if (hasBuoi && line[1]) curSess = line[1].trim();
      const period = parseInt(hasBuoi ? line[2] : line[1], 10);
      if (!curDay || !period || isNaN(period)) continue;
      pairs.forEach((p) => {
        const subj = (line[p.subCol] || '').trim();
        const tea = (line[p.teaCol] || '').trim();
        if (subj && tea) recs.push({ day: curDay, session: curSess, period, className: p.className, subject: subj, teacher: tea });
      });
    }
    if (!recs.length) return null;
    const out = recordsToRowsFormat(recs);
    out.detectedFormat = 'Tách riêng cột Môn & GV cạnh nhau';
    return out;
  }

  function parseTopBottomSessions(grid) {
    let sangMarkers = 0;
    let chieuMarkers = 0;
    for (let r = 0; r < grid.length; r++) {
      const txt = (grid[r] || []).join(' ').toLowerCase();
      if (txt.includes('buổi sáng')) sangMarkers++;
      if (txt.includes('buổi chiều')) chieuMarkers++;
    }
    if (!sangMarkers || !chieuMarkers) return null;

    let curSess = 'Sáng';
    let classes = [];
    let startCol = 2;
    let curDay = '';
    const recs = [];
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r] || [];
      const txt = row.join(' ').toLowerCase();
      if (txt.includes('buổi sáng') && !row.some((c) => (c || '').toLowerCase().trim() === 'tiết')) {
        curSess = 'Sáng';
        curDay = '';
        continue;
      }
      if (txt.includes('buổi chiều') && !row.some((c) => (c || '').toLowerCase().trim() === 'tiết')) {
        curSess = 'Chiều';
        curDay = '';
        continue;
      }
      if (
        row.some((c) => (c || '').toLowerCase().trim() === 'thứ') &&
        row.some((c) => (c || '').toLowerCase().trim() === 'tiết')
      ) {
        const hasBuoi = row.some((c) => (c || '').toLowerCase().trim() === 'buổi');
        startCol = hasBuoi ? 3 : 2;
        classes = row.slice(startCol).map((c) => (c || '').trim()).filter(Boolean);
        curDay = '';
        continue;
      }
      if (!classes.length) continue;
      if (row[0]) curDay = normalizeDayStr(row[0]);
      const period = parseInt(startCol === 3 ? row[2] : row[1], 10);
      if (!curDay || !period || isNaN(period)) continue;
      classes.forEach((cls, i) => {
        const parsed = parseCell(row[startCol + i]);
        if (parsed && parsed.teacher) recs.push({ day: curDay, session: curSess, period, className: cls, subject: parsed.subject, teacher: parsed.teacher });
      });
    }
    if (!recs.length) return null;
    const out = recordsToRowsFormat(recs);
    out.detectedFormat = 'Buổi Sáng ở trên — Buổi Chiều ở dưới';
    return out;
  }

  function parseCompactSessionDayTable(grid) {
    let hIdx = -1;
    let buoiCol = -1;
    let perCol = -1;
    for (let r = 0; r < Math.min(12, grid.length); r++) {
      const row = (grid[r] || []).map((c) => (c || '').toLowerCase().trim());
      const bIdx = row.findIndex((x) => x === 'buổi' || x === 'buoi' || x === 'buổi/thứ');
      const pIdx = row.findIndex((x) => x === 'tiết' || x === 'tiet');
      const hasThu = row.some((x) => x === 'thứ' || x === 'thu');
      if (bIdx !== -1 && pIdx !== -1 && !hasThu) {
        hIdx = r;
        buoiCol = bIdx;
        perCol = pIdx;
        break;
      }
    }
    if (hIdx === -1) return null;
    const startCol = Math.max(buoiCol, perCol) + 1;
    const header = grid[hIdx] || [];
    const classCols = [];
    for (let c = startCol; c < header.length; c++) {
      const name = (header[c] || '').trim();
      if (name) classCols.push({ col: c, name });
    }
    if (!classCols.length) return null;

    const numToDay = { 2: 'HAI', 3: 'BA', 4: 'TƯ', 5: 'NĂM', 6: 'SÁU', 7: 'BẢY' };
    const parseCompactCode = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return null;
      let m = s.match(/^([sScC])\s*[-_.]?\s*([2-7])$/);
      if (m) return { session: m[1].toUpperCase() === 'C' ? 'Chiều' : 'Sáng', day: numToDay[m[2]] };
      m = s.match(/^(sáng|sang|chiều|chieu)\s*[-_.]?\s*(?:thứ\s*|thu\s*)?([2-7])$/i);
      if (m) return { session: m[1].toLowerCase().startsWith('c') ? 'Chiều' : 'Sáng', day: numToDay[m[2]] };
      m = s.match(/^(?:thứ\s*|thu\s*|t)?([2-7])\s*[-_.]?\s*([sScC]|sáng|sang|chiều|chieu)$/i);
      if (m) return { session: m[2].toLowerCase().startsWith('c') ? 'Chiều' : 'Sáng', day: numToDay[m[1]] };
      return null;
    };

    let curDay = '';
    let curSess = '';
    const rows = [];
    let codeHits = 0;
    for (let r = hIdx + 1; r < grid.length; r++) {
      const line = grid[r] || [];
      const code = parseCompactCode(line[buoiCol]);
      if (code) {
        curDay = code.day;
        curSess = code.session;
        codeHits++;
      }
      const mP = String(line[perCol] || '').match(/(\d+)/);
      const period = mP ? parseInt(mP[1], 10) : NaN;
      if (!curDay || !curSess || !period || isNaN(period)) continue;
      const out = [curDay, curSess, period];
      let hasAny = false;
      classCols.forEach((cc) => {
        const v = (line[cc.col] || '').trim();
        if (v) hasAny = true;
        out.push(v);
      });
      if (hasAny) rows.push(out);
    }
    if (!codeHits || !rows.length) return null;
    return { classes: classCols.map((c) => c.name), rows, detectedFormat: 'Bảng gộp Buổi-Thứ (S2..S7 / C2..C7)' };
  }

  function parseAnySheetGrid(grid, forcedSession) {
    return (
      parseSplitSubjectTeacherCols(grid) ||
      parseCompactSessionDayTable(grid) ||
      parseFlatListTable(grid) ||
      parseHorizontalClassMatrix(grid) ||
      parsePerClassBlocks(grid) ||
      parseTopBottomSessions(grid) ||
      parseTeacherColumnsTable(grid, forcedSession)
    );
  }

  // ==================== 4. CONVERT TO FETPARSER MODEL ====================
  function buildFetDataFromParsed(parsed, fileName) {
    const classes = parsed.classes || [];
    const rows = parsed.rows || [];

    const dayOrder = ['HAI', 'BA', 'TƯ', 'NĂM', 'SÁU', 'BẢY'];
    const presentDays = new Set();
    let maxPeriod = 5;

    const activities = [];
    const activitiesMap = new Map();
    const placements = new Map();
    const roomPlacements = new Map();
    const subjectSet = new Set();
    const teacherSet = new Set();

    let nextActId = 1;
    rows.forEach((row) => {
      const dayKey = normalizeDayStr(row[0]) || String(row[0] || '').trim().toUpperCase();
      const sessRaw = String(row[1] || 'Sáng').trim();
      const session = sessRaw.toLowerCase().includes('chiều') ? 'Chiều' : 'Sáng';
      const period = parseInt(row[2], 10);
      if (!dayKey || !period || isNaN(period)) return;
      if (period > maxPeriod) maxPeriod = period;
      presentDays.add(dayKey);

      const dayLabel = DAY_LABELS[dayKey] || dayKey;
      const halfDayName = `${dayLabel} ${session}`;
      const hourName = String(period);

      for (let cIdx = 0; cIdx < classes.length; cIdx++) {
        const clsName = classes[cIdx];
        const cellVal = row[3 + cIdx];
        const cell = parseCell(cellVal);
        if (!cell) continue;

        const subj = cell.subject;
        const teaList = String(cell.teacher || '')
          .split(/\s*,\s*/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (!teaList.length) continue;
        subjectSet.add(subj);
        teaList.forEach((t) => teacherSet.add(t));

        const id = String(nextActId++);
        const act = {
          id,
          subject: subj,
          teachers: teaList,
          students: [clsName],
          tags: [],
          duration: 1,
          totalDuration: 1,
          active: true,
          comments: ''
        };
        activities.push(act);
        activitiesMap.set(id, act);
        placements.set(id, {
          dayName: halfDayName,
          hourName,
          weight: 100,
          permanentlyLocked: true
        });
      }
    });

    if (activities.length === 0) {
      throw new Error('File Excel/CSV không có tiết học hợp lệ nào (cần định dạng Môn-GV, Môn (GV), hoặc Môn↵GV).');
    }

    const activeDayKeys = dayOrder.filter((d) => presentDays.has(d));
    const finalDays = activeDayKeys.length ? activeDayKeys : ['HAI', 'BA', 'TƯ', 'NĂM', 'SÁU', 'BẢY'];
    const days = [];
    let dIdx = 0;
    finalDays.forEach((dk) => {
      const lbl = DAY_LABELS[dk] || dk;
      days.push({ index: dIdx++, name: `${lbl} Sáng`, longName: `${lbl} Sáng` });
      days.push({ index: dIdx++, name: `${lbl} Chiều`, longName: `${lbl} Chiều` });
    });

    const hours = [];
    for (let p = 1; p <= maxPeriod; p++) {
      hours.push({ index: p - 1, name: String(p), longName: `Tiết ${p}` });
    }

    const subjects = Array.from(subjectSet)
      .sort((a, b) => a.localeCompare(b, 'vi'))
      .map((name) => ({ name, longName: '', comments: '' }));

    const teachers = Array.from(teacherSet)
      .sort((a, b) => a.localeCompare(b, 'vi'))
      .map((name) => ({ name, longName: '', comments: '' }));

    const ancestorsMap = new Map();
    const descendantsMap = new Map();
    const classItems = classes.map((name) => {
      ancestorsMap.set(name, new Set());
      descendantsMap.set(name, new Set());
      return { name, yearName: name, level: 'group' };
    });

    return {
      version: 'Excel-13-Mau',
      mode: 'Mornings-Afternoons',
      institutionName: '',
      comments: parsed.detectedFormat ? `Nạp từ Excel (${parsed.detectedFormat})` : 'Nạp từ Excel/CSV',
      detectedFormat: parsed.detectedFormat || '',
      sourceFileName: fileName || '',
      days,
      hours,
      subjects,
      teachers,
      fetLongNames: {
        teachers: new Map(),
        subjects: new Map(),
        classes: new Map(),
        rooms: new Map()
      },
      studentSets: {
        auto: classItems,
        groups: classItems,
        years: classItems.map((c) => ({ name: c.name, yearName: c.name, level: 'year' })),
        subgroups: []
      },
      ancestorsMap,
      descendantsMap,
      activities,
      activitiesMap,
      placements,
      roomPlacements,
      breakSlots: new Set(),
      stats: {
        totalActivities: activities.length,
        scheduledActivities: activities.length
      }
    };
  }

  async function parseExcelOrCsvFile(file) {
    let parsed = null;
    if (/\.xlsx$/i.test(file.name)) {
      const sheets = await XlsxReader.readFile(await file.arrayBuffer());
      const names = Object.keys(sheets);
      const comb = names.find((n) => n.toLowerCase().includes('sáng chiều') || n.toLowerCase().includes('sangchieu'));
      if (comb) parsed = parseAnySheetGrid(sheets[comb]);

      if (!parsed) {
        const s1 = names.find(
          (n) =>
            n.toLowerCase().includes('buổi sáng') ||
            n.toLowerCase().includes('buoisang') ||
            n.toLowerCase() === 'sáng' ||
            n.toLowerCase().includes('tkb sáng')
        );
        const s2 = names.find(
          (n) =>
            n.toLowerCase().includes('buổi chiều') ||
            n.toLowerCase().includes('buoichieu') ||
            n.toLowerCase() === 'chiều' ||
            n.toLowerCase().includes('tkb chiều')
        );
        if (s1 || s2) {
          const p1 = s1 ? parseGridTable(sheets[s1], 'Sáng') : null;
          const p2 = s2 ? parseGridTable(sheets[s2], 'Chiều') : null;
          if ((p1 && p1.rows.length) || (p2 && p2.rows.length)) {
            parsed = {
              classes: (p1 && p1.classes) || (p2 && p2.classes),
              rows: [...(p1 ? p1.rows : []), ...(p2 ? p2.rows : [])],
              detectedFormat: 'Ghép 2 sheet Buổi Sáng + Buổi Chiều'
            };
          }
        }
      }

      if (!parsed) {
        for (const n of names) {
          const p = parseAnySheetGrid(sheets[n]);
          if (p && p.rows.length) {
            parsed = p;
            break;
          }
        }
      }

      if (!parsed && names.length >= 2) {
        const multiRecs = [];
        names.forEach((n) => {
          const recs = parseSingleClassSheet(sheets[n], n);
          if (recs && recs.length) multiRecs.push(...recs);
        });
        if (multiRecs.length) {
          parsed = recordsToRowsFormat(multiRecs);
          parsed.detectedFormat = `Nhiều sheet — mỗi lớp 1 sheet (${names.length} sheet)`;
        }
      }
    } else {
      const txt = await file.text();
      parsed = parseAnySheetGrid(parseCsvText(txt));
    }

    if (!parsed || !parsed.rows || !parsed.rows.length) {
      throw new Error(
        'Không tìm thấy bảng TKB hợp lệ trong file Excel/CSV. Hãy tải file 13 mẫu TKB (.xlsx) để đối chiếu cấu trúc.'
      );
    }

    return buildFetDataFromParsed(parsed, file.name);
  }

  // ==================== 5. DOWNLOAD 13-SHEET EXCEL TEMPLATE ====================
  function downloadTemplate13Sheets() {
    const sampleClasses = ['10A1', '10A2', '12A1', '12A2'];
    const sampleTeachers = ['GV.An', 'GV.Bình', 'GV.Cường', 'GV.Dung', 'GV.Hà', 'GV.Khoa', 'GV.Lan', 'GV.Minh', 'GV.Nga', 'GV.Phong'];
    const sampleRecords = [
      ['HAI', 'Sáng', 1, 'HĐTNHN-GV.An', 'HĐTNHN-GV.Bình', 'HĐTNHN-GV.Cường', 'HĐTNHN-GV.Dung'],
      ['HAI', 'Sáng', 2, 'Toán-GV.An', 'Văn-GV.Hà', 'Lí-GV.Khoa', 'Hóa-GV.Lan'],
      ['HAI', 'Sáng', 3, 'Văn-GV.Hà', 'Toán-GV.Minh', 'Toán-GV.Cường', 'Sinh-GV.Dung'],
      ['HAI', 'Chiều', 1, 'Tin-GV.Bình', 'Lí-GV.Khoa', 'Hóa-GV.Lan', 'Toán-GV.Minh'],
      ['HAI', 'Chiều', 2, 'Hóa-GV.Lan', 'Tin-GV.Bình', 'NgNgữ-GV.Nga', 'Toán-GV.Minh'],
      ['BA', 'Sáng', 1, 'Sử-GV.Phong', 'Toán-GV.Minh', 'Văn-GV.Hà', 'Lí-GV.Khoa'],
      ['BA', 'Sáng', 2, 'Sinh-GV.Dung', 'NgNgữ-GV.Nga', 'Toán-GV.Cường', 'Văn-GV.Hà'],
      ['BA', 'Chiều', 1, 'Toán-GV.An', 'Hóa-GV.Lan', 'Văn-GV.Hà', 'Hóa-GV.Lan'],
      ['BA', 'Chiều', 2, 'Toán-GV.An', 'Văn-GV.Hà', 'Hóa-GV.Lan', 'Toán-GV.Cường']
    ];
    const getSample = (d, s, p, cIdx) => {
      const rec = sampleRecords.find((r) => r[0] === d && r[1] === s && r[2] === p);
      return rec ? rec[3 + cIdx] || '' : '';
    };

    const buildFullSangChieu = (title, sub, transformCell) => {
      const rows = [[title], [sub], ['Thứ', 'Buổi', 'Tiết', ...sampleClasses]];
      const lastCol = XlsxWriter.idxToCol(3 + sampleClasses.length - 1);
      const merges = [`A1:${lastCol}1`, `A2:${lastCol}2`];
      let rNum = 4;
      ALL_DAYS_6.forEach((d) => {
        merges.push(`A${rNum}:A${rNum + 9}`);
        SESSIONS.forEach((s, sIdx) => {
          merges.push(`B${rNum}:B${rNum + 4}`);
          for (let p = 1; p <= 5; p++) {
            const row = [{ v: sIdx === 0 && p === 1 ? d : '', s: 4 }, { v: p === 1 ? s : '', s: 4 }, { v: p, s: 4 }];
            sampleClasses.forEach((_, cIdx) => {
              const raw = getSample(d, s, p, cIdx);
              row.push({ v: transformCell ? transformCell(raw) : raw, s: 3 });
            });
            rows.push(row);
            rNum++;
          }
        });
      });
      return { rows, merges };
    };

    const buildFullSingleSession = (sessName, title, sub) => {
      const rows = [[title], [sub], ['Thứ', 'Tiết', ...sampleClasses]];
      const lastCol = XlsxWriter.idxToCol(2 + sampleClasses.length - 1);
      const merges = [`A1:${lastCol}1`, `A2:${lastCol}2`];
      let rNum = 4;
      ALL_DAYS_6.forEach((d) => {
        merges.push(`A${rNum}:A${rNum + 4}`);
        for (let p = 1; p <= 5; p++) {
          const row = [{ v: p === 1 ? d : '', s: 4 }, { v: p, s: 4 }];
          sampleClasses.forEach((_, cIdx) => row.push({ v: getSample(d, sessName, p, cIdx), s: 3 }));
          rows.push(row);
          rNum++;
        }
      });
      return { rows, merges };
    };

    const m1 = buildFullSangChieu(
      'MẪU 1: TKB SÁNG CHIỀU GỘP (Môn-GiáoViên)',
      'Đã kẻ sẵn 6 ngày (HAI → BẢY), mỗi buổi 5 tiết — chỉ cần dán/nhập dữ liệu vào các ô bên dưới',
      null
    );
    const m2 = buildFullSingleSession('Sáng', 'MẪU 2: CHỈ BUỔI SÁNG (Ghép cùng Mẫu 3)', 'Đủ 6 buổi sáng (HAI → BẢY, Tiết 1..5) — nhập dạng Môn-GV');
    const m3 = buildFullSingleSession('Chiều', 'MẪU 3: CHỈ BUỔI CHIỀU (Ghép cùng Mẫu 2)', 'Đủ 6 buổi chiều (HAI → BẢY, Tiết 1..5) — nhập dạng Môn-GV');

    const m4Rows = [
      ['MẪU 4: TKB THEO GIÁO VIÊN (Ô dạng Lớp-Môn)'],
      ['Đủ 6 buổi sáng & 6 buổi chiều — cột là tên GV, ô là Lớp-Môn (VD: 10A1-Toán)'],
      ['Thứ', 'Buổi', 'Tiết', ...sampleTeachers]
    ];
    const m4Last = XlsxWriter.idxToCol(3 + sampleTeachers.length - 1);
    const m4Merges = [`A1:${m4Last}1`, `A2:${m4Last}2`];
    let r4 = 4;
    ALL_DAYS_6.forEach((d) => {
      m4Merges.push(`A${r4}:A${r4 + 9}`);
      SESSIONS.forEach((s, sIdx) => {
        m4Merges.push(`B${r4}:B${r4 + 4}`);
        for (let p = 1; p <= 5; p++) {
          const row = [{ v: sIdx === 0 && p === 1 ? d : '', s: 4 }, { v: p === 1 ? s : '', s: 4 }, { v: p, s: 4 }];
          sampleTeachers.forEach((tv) => {
            let found = '';
            for (let i = 0; i < sampleClasses.length; i++) {
              const parsed = parseCell(getSample(d, s, p, i));
              if (parsed && parsed.teacher === tv) {
                found = `${sampleClasses[i]}-${parsed.subject}`;
                break;
              }
            }
            row.push({ v: found, s: 3 });
          });
          m4Rows.push(row);
          r4++;
        }
      });
    });

    const m5Rows = [];
    const m5Merges = [];
    sampleClasses.forEach((cls, cIdx) => {
      m5Rows.push([]);
      m5Rows.push(['', { v: `Thời khóa biểu của lớp: ${cls}`, s: 8 }, '', '', '', { v: 'Đủ 6 buổi sáng & 6 buổi chiều', s: 9 }]);
      m5Rows.push(['Buổi', 'Tiết', ...ALL_DAYS_6].map((h) => ({ v: h, s: 2 })));
      SESSIONS.forEach((s) => {
        const stR = m5Rows.length + 1;
        m5Merges.push(`A${stR}:A${stR + 4}`);
        for (let p = 1; p <= 5; p++) {
          const row = [{ v: p === 1 ? s : '', s: 4 }, { v: p, s: 4 }];
          ALL_DAYS_6.forEach((d) => row.push({ v: getSample(d, s, p, cIdx), s: 3 }));
          m5Rows.push(row);
        }
      });
    });

    const m6Rows = [
      ['MẪU 6: DANH SÁCH PHẲNG (MỖI TIẾT 1 DÒNG)'],
      ['Phù hợp xuất từ phần mềm hoặc lọc dữ liệu — copy/dán thêm dòng vào bên dưới'],
      ['Thứ', 'Buổi', 'Tiết', 'Lớp', 'Môn', 'Giáo viên']
    ];
    sampleRecords.forEach((r) => {
      sampleClasses.forEach((cls, i) => {
        const p = parseCell(r[3 + i]);
        if (p) m6Rows.push([r[0], r[1], r[2], cls, p.subject, p.teacher]);
      });
    });
    for (let k = 0; k < 12; k++) m6Rows.push(['', '', '', '', '', '']);

    const m7Rows = [
      [{ v: 'MẪU 7: BUỔI SÁNG Ở TRÊN, BUỔI CHIỀU Ở DƯỚI', s: 1 }],
      [{ v: 'BUỔI SÁNG (HAI → BẢY, TIẾT 1..5)', s: 8 }],
      ['Thứ', 'Tiết', ...sampleClasses].map((h) => ({ v: h, s: 2 }))
    ];
    const m7Last = XlsxWriter.idxToCol(2 + sampleClasses.length - 1);
    const m7Merges = [`A1:${m7Last}1`, `A2:${m7Last}2`];
    ALL_DAYS_6.forEach((d) => {
      const stR = m7Rows.length + 1;
      m7Merges.push(`A${stR}:A${stR + 4}`);
      for (let p = 1; p <= 5; p++) {
        const row = [{ v: p === 1 ? d : '', s: 4 }, { v: p, s: 4 }];
        sampleClasses.forEach((_, cIdx) => row.push({ v: getSample(d, 'Sáng', p, cIdx), s: 3 }));
        m7Rows.push(row);
      }
    });
    m7Rows.push([]);
    const chTitleR = m7Rows.length + 1;
    m7Merges.push(`A${chTitleR}:${m7Last}${chTitleR}`);
    m7Rows.push([{ v: 'BUỔI CHIỀU (HAI → BẢY, TIẾT 1..5)', s: 8 }]);
    m7Rows.push(['Thứ', 'Tiết', ...sampleClasses].map((h) => ({ v: h, s: 2 })));
    ALL_DAYS_6.forEach((d) => {
      const stR = m7Rows.length + 1;
      m7Merges.push(`A${stR}:A${stR + 4}`);
      for (let p = 1; p <= 5; p++) {
        const row = [{ v: p === 1 ? d : '', s: 4 }, { v: p, s: 4 }];
        sampleClasses.forEach((_, cIdx) => row.push({ v: getSample(d, 'Chiều', p, cIdx), s: 3 }));
        m7Rows.push(row);
      }
    });

    const m8H1 = ['Thứ', 'Buổi', 'Tiết'].map((h) => ({ v: h, s: 2 }));
    const m8H2 = ['', '', ''].map((h) => ({ v: h, s: 2 }));
    const m8Last = XlsxWriter.idxToCol(3 + sampleClasses.length * 2 - 1);
    const m8Merges = [`A1:${m8Last}1`, `A2:${m8Last}2`, 'A3:A4', 'B3:B4', 'C3:C4'];
    sampleClasses.forEach((cls, i) => {
      const c1 = XlsxWriter.idxToCol(3 + i * 2);
      const c2 = XlsxWriter.idxToCol(3 + i * 2 + 1);
      m8Merges.push(`${c1}3:${c2}3`);
      m8H1.push({ v: cls, s: 2 }, { v: '', s: 2 });
      m8H2.push({ v: 'Môn', s: 2 }, { v: 'GV', s: 2 });
    });
    const m8Rows = [
      [{ v: 'MẪU 8: TÁCH RIÊNG CỘT MÔN & CỘT GV BÊN CẠNH CHO MỖI LỚP', s: 1 }],
      [{ v: 'Đủ 6 buổi sáng & 6 buổi chiều — cột Môn và cột GV riêng biệt', s: 5 }],
      m8H1,
      m8H2
    ];
    ALL_DAYS_6.forEach((d) => {
      const dStart = m8Rows.length + 1;
      m8Merges.push(`A${dStart}:A${dStart + 9}`);
      SESSIONS.forEach((s, sIdx) => {
        const sStart = m8Rows.length + 1;
        m8Merges.push(`B${sStart}:B${sStart + 4}`);
        for (let p = 1; p <= 5; p++) {
          const row = [{ v: sIdx === 0 && p === 1 ? d : '', s: 4 }, { v: p === 1 ? s : '', s: 4 }, { v: p, s: 4 }];
          sampleClasses.forEach((_, cIdx) => {
            const parsed = parseCell(getSample(d, s, p, cIdx));
            row.push({ v: parsed ? parsed.subject : '', s: 3 }, { v: parsed ? parsed.teacher : '', s: 3 });
          });
          m8Rows.push(row);
        }
      });
    });

    const m9Rows = [
      ['MẪU 9: CHUẨN XUẤT TỪ PHẦN MỀM FET / TOFET'],
      ['Có thể nạp thẳng file CSV/Excel xuất từ FET mà không cần chỉnh sửa'],
      ['Activity Id', 'Day', 'Hour', 'Students Sets', 'Subject', 'Teachers', 'Activity Tags', 'Room']
    ];
    let actId = 1;
    sampleRecords.forEach((r) => {
      sampleClasses.forEach((cls, i) => {
        const p = parseCell(r[3 + i]);
        if (p) m9Rows.push([actId++, DAY_LABELS[r[0]] || r[0], `${r[1]} ${r[2]}`, cls, p.subject, p.teacher, '', '']);
      });
    });
    for (let k = 0; k < 10; k++) m9Rows.push(['', '', '', '', '', '', '', '']);

    const m10Rows = [
      ['MẪU 10: CHUẨN VNEDU TKB / SMAS'],
      ['Có thể nạp thẳng bảng chi tiết xuất từ VnEdu / SMAS'],
      ['STT', 'Mã lớp', 'Thứ', 'Buổi', 'Tiết', 'Tên môn học', 'Giáo viên giảng dạy']
    ];
    let sttVn = 1;
    sampleRecords.forEach((r) => {
      sampleClasses.forEach((cls, i) => {
        const p = parseCell(r[3 + i]);
        if (p) m10Rows.push([sttVn++, cls, DAY_LABELS[r[0]] || r[0], r[1], r[2], p.subject, p.teacher]);
      });
    });
    for (let k = 0; k < 10; k++) m10Rows.push(['', '', '', '', '', '', '']);

    const m11H1 = [{ v: 'Lớp', s: 2 }];
    const m11H2 = [{ v: '', s: 2 }];
    const m11Last = XlsxWriter.idxToCol(1 + ALL_DAYS_6.length * 10 - 1);
    const m11Merges = [`A1:${m11Last}1`, `A2:${m11Last}2`, 'A3:A4'];
    ALL_DAYS_6.forEach((d, dIdx) => {
      const cStart = 1 + dIdx * 10;
      m11Merges.push(`${XlsxWriter.idxToCol(cStart)}3:${XlsxWriter.idxToCol(cStart + 9)}3`);
      for (let pi = 1; pi <= 5; pi++) {
        m11H1.push({ v: pi === 1 ? DAY_LABELS[d] || d : '', s: 2 });
        m11H2.push({ v: `S${pi}`, s: 2 });
      }
      for (let pi = 1; pi <= 5; pi++) {
        m11H1.push({ v: '', s: 2 });
        m11H2.push({ v: `C${pi}`, s: 2 });
      }
    });
    const m11Rows = [
      [{ v: 'MẪU 11: MA TRẬN NGANG (aSc TimeTables / Smart Scheduler / STKB)', s: 1 }],
      [{ v: 'Mỗi lớp 1 hàng ngang — đủ 6 ngày (Thứ Hai → Thứ Bảy), S1..S5 và C1..C5', s: 5 }],
      m11H1,
      m11H2
    ];
    sampleClasses.forEach((cls, cIdx) => {
      const row = [{ v: cls, s: 4 }];
      ALL_DAYS_6.forEach((d) => {
        for (let p = 1; p <= 5; p++) row.push({ v: getSample(d, 'Sáng', p, cIdx), s: 3 });
        for (let p = 1; p <= 5; p++) row.push({ v: getSample(d, 'Chiều', p, cIdx), s: 3 });
      });
      m11Rows.push(row);
    });

    const m12 = buildFullSangChieu(
      'MẪU 12: Ô XUỐNG DÒNG (Môn ↵ GV) — SCHOOL@NET / OLM / SMART SCHEDULER',
      'Đủ 6 ngày (HAI → BẢY), mỗi buổi 5 tiết — tên Môn ở dòng trên, tên GV ở dòng dưới',
      (raw) => {
        const p = parseCell(raw);
        return p ? `${p.subject}\n${p.teacher}` : '';
      }
    );

    const m13Rows = [
      ['MẪU 13: GỘP BUỔI-THỨ (S2..S7, C2..C7) VÀ CỘT TIẾT 1..5'],
      ['Đủ 6 buổi sáng (S2 → S7) và 6 buổi chiều (C2 → C7), mỗi buổi 5 tiết — sẵn sàng dán dữ liệu'],
      ['Buổi', 'Tiết', ...sampleClasses]
    ];
    const m13Last = XlsxWriter.idxToCol(2 + sampleClasses.length - 1);
    const m13Merges = [`A1:${m13Last}1`, `A2:${m13Last}2`];
    SESSIONS.forEach((s) => {
      const prefix = s === 'Sáng' ? 'S' : 'C';
      ALL_DAYS_6.forEach((d) => {
        for (let p = 1; p <= 5; p++) {
          const row = [{ v: `${prefix}${DAY_TO_NUM[d]}`, s: 4 }, { v: `Tiết ${p}`, s: 4 }];
          sampleClasses.forEach((_, cIdx) => row.push({ v: getSample(d, s, p, cIdx), s: 3 }));
          m13Rows.push(row);
        }
      });
    });

    const blob = XlsxWriter.createWorkbook([
      { name: 'Mau1_SangChieu_Gop', rows: m1.rows, opts: { styled: true, headerRowIdx: 2, merges: m1.merges, freezeRows: 3, freezeCols: 3, colWidths: [10, 10, 8, ...sampleClasses.map(() => 20)], orientation: 'landscape' } },
      { name: 'Mau2_BuoiSang', rows: m2.rows, opts: { styled: true, headerRowIdx: 2, merges: m2.merges, freezeRows: 3, freezeCols: 2, colWidths: [10, 8, ...sampleClasses.map(() => 20)], orientation: 'landscape' } },
      { name: 'Mau3_BuoiChieu', rows: m3.rows, opts: { styled: true, headerRowIdx: 2, merges: m3.merges, freezeRows: 3, freezeCols: 2, colWidths: [10, 8, ...sampleClasses.map(() => 20)], orientation: 'landscape' } },
      { name: 'Mau4_TheoGiaoVien', rows: m4Rows, opts: { styled: true, headerRowIdx: 2, merges: m4Merges, freezeRows: 3, freezeCols: 3, colWidths: [10, 10, 8, ...sampleTeachers.map(() => 18)], orientation: 'landscape' } },
      { name: 'Mau5_TungLop', rows: m5Rows, opts: { styled: true, rawGrid: true, merges: m5Merges, colWidths: [10, 8, 20, 20, 20, 20, 20, 18], orientation: 'portrait' } },
      { name: 'Mau6_DanhSachPhang', rows: m6Rows, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [12, 12, 10, 14, 18, 20], orientation: 'portrait' } },
      { name: 'Mau7_SangTren_ChieuDuoi', rows: m7Rows, opts: { styled: true, rawGrid: true, merges: m7Merges, colWidths: [10, 8, ...sampleClasses.map(() => 20)], orientation: 'landscape' } },
      { name: 'Mau8_TachCot_Mon_GV', rows: m8Rows, opts: { styled: true, rawGrid: true, merges: m8Merges, freezeRows: 4, freezeCols: 3, colWidths: [10, 10, 8, ...sampleClasses.flatMap(() => [14, 15])], orientation: 'landscape' } },
      { name: 'Mau9_FET_ToFET', rows: m9Rows, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [13, 14, 13, 16, 16, 18, 16, 12], orientation: 'landscape' } },
      { name: 'Mau10_VnEdu_SMAS', rows: m10Rows, opts: { styled: true, headerRowIdx: 2, freezeRows: 3, colWidths: [8, 13, 14, 12, 10, 18, 22], orientation: 'landscape' } },
      { name: 'Mau11_MaTranNgang_aSc', rows: m11Rows, opts: { styled: true, rawGrid: true, merges: m11Merges, freezeRows: 4, freezeCols: 1, colWidths: [11, ...new Array(ALL_DAYS_6.length * 10).fill(16)], orientation: 'landscape' } },
      { name: 'Mau12_SchoolNet_OLM', rows: m12.rows, opts: { styled: true, headerRowIdx: 2, merges: m12.merges, freezeRows: 3, freezeCols: 3, colWidths: [10, 10, 8, ...sampleClasses.map(() => 20)], orientation: 'landscape' } },
      { name: 'Mau13_GopBuoiThu_S2C2', rows: m13Rows, opts: { styled: true, headerRowIdx: 2, merges: m13Merges, freezeRows: 3, freezeCols: 2, colWidths: [10, 11, ...sampleClasses.map(() => 20)], orientation: 'landscape' } }
    ]);

    if (global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
      return global.ZipExporter.triggerBlobDownload(blob, 'Mau-TKB-Nap-Vao-13-Sheets.xlsx');
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Mau-TKB-Nap-Vao-13-Sheets.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return Promise.resolve({ ok: true, filename: 'Mau-TKB-Nap-Vao-13-Sheets.xlsx' });
  }

  function formatEntriesForCell(entries, targetType, multiline) {
    if (!entries || !entries.length) return '';
    return entries
      .map((e) => {
        if (targetType === 'class') {
          const teaArr = [];
          (e.teachers || []).forEach((t) => {
            String(t || '')
              .split(/\s*,\s*/)
              .map((x) => x.trim())
              .filter(Boolean)
              .forEach((x) => teaArr.push(x));
          });
          const tea = multiline && teaArr.length >= 2 ? teaArr.join('\n') : teaArr.join(', ');
          if (e.subject && tea) return multiline ? `${e.subject}\n${tea}` : `${e.subject}-${tea}`;
          return e.subject || tea || '';
        }
        const cls = (e.students || []).join(', ');
        if (cls && e.subject) return multiline ? `${cls}\n${e.subject}` : `${cls}-${e.subject}`;
        return cls || e.subject || '';
      })
      .filter(Boolean)
      .join(' / ');
  }

  function getEffectiveTimetable(tt) {
    if (tt && global.TkbHidePeriodsFilter && typeof global.TkbHidePeriodsFilter.applyToTimetable === 'function') {
      return global.TkbHidePeriodsFilter.applyToTimetable(tt);
    }
    return tt;
  }

  function buildEntityExcelBlob(type, entity, gridSpec, settings) {
    const effTt = getEffectiveTimetable(entity && entity.timetable);
    const label = entity.displayName || entity.name;
    const roleTitle = type === 'class' ? `LỚP ${label}` : `GIÁO VIÊN ${label}`;
    const subParts = [];
    if (settings && settings.schoolName) subParts.push(settings.schoolName);
    if (settings && settings.semesterText) subParts.push(settings.semesterText);
    if (settings && settings.effectiveDate) subParts.push(`Áp dụng từ: ${settings.effectiveDate}`);

    const colLabels = gridSpec.columns.map((c) => c.label);
    const rows = [
      [`THỜI KHÓA BIỂU ${roleTitle.toUpperCase()}`],
      [subParts.join(' • ') || 'Thời khóa biểu'],
      ['Buổi', 'Tiết', ...colLabels]
    ];

    const lastCol = XlsxWriter.idxToCol(2 + colLabels.length - 1);
    const merges = [`A1:${lastCol}1`, `A2:${lastCol}2`];
    let rNum = 4;

    gridSpec.sessions.forEach((sess, sIdx) => {
      const isAfternoon = sess.key === 'afternoon';
      const sessLabel = isAfternoon ? 'Chiều' : 'Sáng';
      const labelStyle = isAfternoon ? 12 : 10;
      const cellStyle = isAfternoon ? 13 : 11;
      if (sess.rows.length > 1) {
        merges.push(`A${rNum}:A${rNum + sess.rows.length - 1}`);
      }
      sess.rows.forEach((rowDef, rIdx) => {
        const row = [
          { v: rIdx === 0 ? sessLabel : '', s: labelStyle },
          { v: rowDef.label, s: labelStyle }
        ];
        gridSpec.columns.forEach((_, cIdx) => {
          const entries =
            effTt &&
            effTt.cells &&
            effTt.cells[sIdx] &&
            effTt.cells[sIdx][rIdx]
              ? effTt.cells[sIdx][rIdx][cIdx]
              : [];
          row.push({ v: formatEntriesForCell(entries, type, true), s: cellStyle });
        });
        rows.push(row);
        rNum++;
      });
    });

    const dayColWidths = colLabels.map((lbl, cIdx) => {
      let maxLen = String(lbl || '').length;
      for (let i = 3; i < rows.length; i++) {
        const cell = rows[i][2 + cIdx];
        const v = cell && typeof cell === 'object' ? cell.v : cell;
        if (!v) continue;
        String(v).split('\n').forEach((line) => {
          if (line.length > maxLen) maxLen = line.length;
        });
      }
      return Math.max(20, Math.min(34, Math.ceil(maxLen * 1.2) + 5));
    });
    const maxDayW = Math.max(...dayColWidths, 22);
    const uniformDayWidths = colLabels.map(() => maxDayW);

    return XlsxWriter.createWorkbook([
      {
        name: (type === 'class' ? `TKB_Lop_${label}` : `TKB_GV_${label}`).replace(/[\\/:*?\[\]]/g, '_').slice(0, 31),
        rows,
        opts: {
          styled: true,
          headerRowIdx: 2,
          merges,
          freezeRows: 3,
          freezeCols: 2,
          colWidths: [10, 8, ...uniformDayWidths],
          titleRowHt: 34,
          subRowHt: 24,
          headerRowHt: 30,
          minDataRowHt: 38,
          fitToHeight: 1,
          orientation: 'landscape'
        }
      }
    ]);
  }

  function exportEntityExcel(type, entity, gridSpec, settings, filename) {
    const blob = buildEntityExcelBlob(type, entity, gridSpec, settings);
    if (global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
      return global.ZipExporter.triggerBlobDownload(blob, filename);
    }
    return Promise.resolve({ ok: false });
  }

  function buildMasterSheet(list, targetType, gridSpec, title, sub) {
    const names = list.map((x) => x.displayName || x.name);
    const rows = [[title], [sub], ['Thứ', 'Buổi', 'Tiết', ...names]];
    const lastCol = XlsxWriter.idxToCol(3 + names.length - 1);
    const merges = [`A1:${lastCol}1`, `A2:${lastCol}2`];
    let rNum = 4;

    gridSpec.columns.forEach((col, cIdx) => {
      const totalDayRows = gridSpec.sessions.reduce((acc, s) => acc + s.rows.length, 0);
      if (totalDayRows > 1) {
        merges.push(`A${rNum}:A${rNum + totalDayRows - 1}`);
      }
      gridSpec.sessions.forEach((sess, sIdx) => {
        const isAfternoon = sess.key === 'afternoon';
        const sessLabel = isAfternoon ? 'Chiều' : 'Sáng';
        const labelStyle = isAfternoon ? 12 : 10;
        const cellStyle = isAfternoon ? 13 : 11;
        if (sess.rows.length > 1) {
          merges.push(`B${rNum}:B${rNum + sess.rows.length - 1}`);
        }
        sess.rows.forEach((rowDef, rIdx) => {
          const row = [
            { v: sIdx === 0 && rIdx === 0 ? col.label : '', s: 4 },
            { v: rIdx === 0 ? sessLabel : '', s: labelStyle },
            { v: rowDef.label, s: labelStyle }
          ];
          list.forEach((item) => {
            const effTt = getEffectiveTimetable(item && item.timetable);
            const entries =
              effTt &&
              effTt.cells &&
              effTt.cells[sIdx] &&
              effTt.cells[sIdx][rIdx]
                ? effTt.cells[sIdx][rIdx][cIdx]
                : [];
            row.push({ v: formatEntriesForCell(entries, targetType, false), s: cellStyle });
          });
          rows.push(row);
          rNum++;
        });
      });
    });

    const entityColWidths = names.map((nm, eIdx) => {
      let maxLen = String(nm || '').length;
      for (let i = 3; i < rows.length; i++) {
        const cell = rows[i][3 + eIdx];
        const v = cell && typeof cell === 'object' ? cell.v : cell;
        if (!v) continue;
        String(v).split('\n').forEach((line) => {
          if (line.length > maxLen) maxLen = line.length;
        });
      }
      return Math.max(16, Math.min(28, Math.ceil(maxLen * 1.15) + 4));
    });

    return {
      rows,
      opts: {
        styled: true,
        headerRowIdx: 2,
        merges,
        freezeRows: 3,
        freezeCols: 3,
        colWidths: [11, 9, 7, ...entityColWidths],
        titleRowHt: 34,
        subRowHt: 24,
        headerRowHt: 30,
        minDataRowHt: 24,
        orientation: 'landscape'
      }
    };
  }

  function exportAllExcel(classesList, teachersList, gridSpec, settings, filename) {
    const subParts = [];
    if (settings && settings.schoolName) subParts.push(settings.schoolName);
    if (settings && settings.semesterText) subParts.push(settings.semesterText);
    if (settings && settings.effectiveDate) subParts.push(`Áp dụng từ: ${settings.effectiveDate}`);
    const sub = subParts.join(' • ') || 'Thời khóa biểu tổng hợp';

    const sheets = [];
    if (classesList && classesList.length) {
      const sCls = buildMasterSheet(classesList, 'class', gridSpec, 'THỜI KHÓA BIỂU TOÀN TRƯỜNG (THEO LỚP)', sub);
      sheets.push({ name: 'TKB_SangChieu_Lop', rows: sCls.rows, opts: sCls.opts });
    }
    if (teachersList && teachersList.length) {
      const sTea = buildMasterSheet(teachersList, 'teacher', gridSpec, 'THỜI KHÓA BIỂU TOÀN TRƯỜNG (THEO GIÁO VIÊN)', sub);
      sheets.push({ name: 'TKB_Theo_GiaoVien', rows: sTea.rows, opts: sTea.opts });
    }

    const blob = XlsxWriter.createWorkbook(sheets);
    if (global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
      return global.ZipExporter.triggerBlobDownload(blob, filename);
    }
    return Promise.resolve({ ok: false });
  }

  function shortDayUpper(label) {
    const s = String(label || '').trim();
    const m = s.match(/thứ\s*(hai|ba|tư|năm|sáu|bảy|2|3|4|5|6|7)/i);
    if (m) {
      const k = m[1].toLowerCase();
      const map = { '2': 'HAI', hai: 'HAI', '3': 'BA', ba: 'BA', '4': 'TƯ', tư: 'TƯ', '5': 'NĂM', năm: 'NĂM', '6': 'SÁU', sáu: 'SÁU', '7': 'BẢY', bảy: 'BẢY' };
      return map[k] || s.toUpperCase();
    }
    if (/chủ\s*nhật|cn/i.test(s)) return 'CN';
    return s.toUpperCase();
  }

  function buildSingleSessionMasterSheet(list, targetType, gridSpec, sessionIdx, title, schoolName, dateLine) {
    const sess = gridSpec.sessions[sessionIdx];
    const isAfternoon = sess.key === 'afternoon';
    const labelStyle = isAfternoon ? 12 : 10;
    const cellStyle = isAfternoon ? 13 : 11;
    const names = list.map((x) => x.displayName || x.name);
    const totalCols = 2 + names.length;
    const lastCol = XlsxWriter.idxToCol(totalCols - 1);
    const leftEndCol = XlsxWriter.idxToCol(Math.min(2, totalCols - 1));
    const rightStartIdx = Math.min(3, totalCols - 1);
    const rightStartCol = XlsxWriter.idxToCol(rightStartIdx);

    const row1 = new Array(totalCols).fill('');
    const row2 = new Array(totalCols).fill('');
    if (totalCols >= 5) {
      row1[0] = { v: schoolName || 'NHÀ TRƯỜNG', s: 8 };
      row1[rightStartIdx] = { v: title, s: 1 };
      row2[0] = { v: '-----------------', s: 9 };
      row2[rightStartIdx] = { v: dateLine, s: 5 };
    } else {
      row1[0] = { v: title, s: 1 };
      row2[0] = { v: dateLine, s: 5 };
    }

    const rows = [row1, row2, ['Thứ', 'Tiết', ...names]];
    const merges = totalCols >= 5
      ? [`A1:${leftEndCol}1`, `${rightStartCol}1:${lastCol}1`, `A2:${leftEndCol}2`, `${rightStartCol}2:${lastCol}2`]
      : [`A1:${lastCol}1`, `A2:${lastCol}2`];

    let rNum = 4;
    gridSpec.columns.forEach((col, cIdx) => {
      if (sess.rows.length > 1) {
        merges.push(`A${rNum}:A${rNum + sess.rows.length - 1}`);
      }
      const dayLbl = shortDayUpper(col.label);
      sess.rows.forEach((rowDef, rIdx) => {
        const row = [
          { v: rIdx === 0 ? dayLbl : '', s: labelStyle },
          { v: rowDef.label, s: labelStyle }
        ];
        list.forEach((item) => {
          const effTt = getEffectiveTimetable(item && item.timetable);
          const entries =
            effTt &&
            effTt.cells &&
            effTt.cells[sessionIdx] &&
            effTt.cells[sessionIdx][rIdx]
              ? effTt.cells[sessionIdx][rIdx][cIdx]
              : [];
          row.push({ v: formatEntriesForCell(entries, targetType, false), s: cellStyle });
        });
        rows.push(row);
        rNum++;
      });
    });

    const entityColWidths = names.map((nm, eIdx) => {
      let maxLen = String(nm || '').length;
      for (let i = 3; i < rows.length; i++) {
        const cell = rows[i][2 + eIdx];
        const v = cell && typeof cell === 'object' ? cell.v : cell;
        if (!v) continue;
        String(v).split('\n').forEach((line) => {
          if (line.length > maxLen) maxLen = line.length;
        });
      }
      return Math.max(15, Math.min(26, Math.ceil(maxLen * 1.15) + 3));
    });

    return {
      rows,
      opts: {
        styled: true,
        headerRowIdx: 2,
        merges,
        freezeRows: 3,
        freezeCols: 2,
        colWidths: [10, 7, ...entityColWidths],
        titleRowHt: 32,
        subRowHt: 22,
        headerRowHt: 28,
        minDataRowHt: 26,
        fitToHeight: 1,
        orientation: 'landscape'
      }
    };
  }

  function buildStackedEntitiesSheet(list, targetType, gridSpec, dateLine) {
    const dayLabels = gridSpec.columns.map((c) => shortDayUpper(c.label));
    const totalCols = 2 + dayLabels.length;
    const lastCol = XlsxWriter.idxToCol(totalCols - 1);
    const midColIdx = Math.max(2, Math.floor(totalCols * 0.6));
    const leftEndCol = XlsxWriter.idxToCol(midColIdx - 1);
    const rightStartCol = XlsxWriter.idxToCol(midColIdx);

    const rows = [];
    const merges = [];
    const rowBreaks = [];
    let rNum = 1;

    list.forEach((item, idx) => {
      const label = item.displayName || item.name;
      const prefixTitle = targetType === 'class' ? `Thời khóa biểu của lớp: ${label}` : `Thời khóa biểu của giáo viên: ${label}`;
      const titleRow = new Array(totalCols).fill('');
      titleRow[0] = { v: prefixTitle, s: 8 };
      titleRow[midColIdx] = { v: dateLine, s: 9 };
      rows.push(titleRow);
      merges.push(`A${rNum}:${leftEndCol}${rNum}`);
      merges.push(`${rightStartCol}${rNum}:${lastCol}${rNum}`);
      rNum++;

      rows.push(['Buổi', 'Tiết', ...dayLabels].map((h) => ({ v: h, s: 2 })));
      rNum++;

      gridSpec.sessions.forEach((sess, sIdx) => {
        const isAfternoon = sess.key === 'afternoon';
        const sessLabel = isAfternoon ? 'Chiều' : 'Sáng';
        const labelStyle = isAfternoon ? 12 : 10;
        const cellStyle = isAfternoon ? 13 : 11;
        if (sess.rows.length > 1) {
          merges.push(`A${rNum}:A${rNum + sess.rows.length - 1}`);
        }
        sess.rows.forEach((rowDef, rIdx) => {
          const row = [
            { v: rIdx === 0 ? sessLabel : '', s: labelStyle },
            { v: rowDef.label, s: labelStyle }
          ];
          gridSpec.columns.forEach((_, cIdx) => {
            const effTt = getEffectiveTimetable(item && item.timetable);
            const entries =
              effTt &&
              effTt.cells &&
              effTt.cells[sIdx] &&
              effTt.cells[sIdx][rIdx]
                ? effTt.cells[sIdx][rIdx][cIdx]
                : [];
            row.push({ v: formatEntriesForCell(entries, targetType, true), s: cellStyle });
          });
          rows.push(row);
          rNum++;
        });
      });

      // Ngắt trang A4 ngang sau mỗi Lớp / Giáo viên (trừ mục cuối)
      if (idx < list.length - 1) {
        rowBreaks.push(rNum - 1);
      }
    });

    const dayColWidths = dayLabels.map((lbl, cIdx) => {
      let maxLen = String(lbl || '').length;
      for (let i = 0; i < rows.length; i++) {
        const cell = rows[i] && rows[i][2 + cIdx];
        const v = cell && typeof cell === 'object' ? cell.v : cell;
        if (!v) continue;
        String(v).split('\n').forEach((line) => {
          if (line.length > maxLen) maxLen = line.length;
        });
      }
      return Math.max(19, Math.min(28, Math.ceil(maxLen * 1.15) + 4));
    });
    const uniformDayW = Math.max(...dayColWidths, 20);

    return {
      rows,
      opts: {
        styled: true,
        rawGrid: true,
        merges,
        rowBreaks,
        colWidths: [10, 7, ...dayLabels.map(() => uniformDayW)],
        titleRowHt: 30,
        headerRowHt: 28,
        minDataRowHt: 38,
        fitToHeight: 0,
        orientation: 'landscape'
      }
    };
  }

  function buildFull6SheetsExcelBlob(classesList, teachersList, gridSpec, settings, shortClassesList, shortTeachersList, only6Sheets) {
    const schoolName = ((settings && settings.schoolName) || 'NHÀ TRƯỜNG').trim().toUpperCase();
    const effDate = ((settings && settings.effectiveDate) || '').trim();
    const dateLine = effDate
      ? `Thực hiện từ ngày ${effDate}`
      : ((settings && settings.semesterText) || 'Thời khóa biểu chính thức');
    const subParts = [];
    if (settings && settings.schoolName) subParts.push(settings.schoolName);
    if (settings && settings.semesterText) subParts.push(settings.semesterText);
    if (effDate) subParts.push(`Thực hiện từ ngày ${effDate}`);
    const subFull = subParts.join(' • ') || dateLine;

    const sortClassesNatural = (arr) => {
      if (!Array.isArray(arr)) return [];
      return arr.slice().sort((a, b) => {
        const na = String((a && (a.displayName || a.name)) || '');
        const nb = String((b && (b.displayName || b.name)) || '');
        return na.localeCompare(nb, 'vi', { numeric: true, sensitivity: 'base' });
      });
    };
    const sheets = [];
    const hasMorning = gridSpec.sessions && gridSpec.sessions.length >= 1;
    const hasAfternoon = gridSpec.sessions && gridSpec.sessions.length >= 2;
    const sortedCls = sortClassesNatural(classesList);
    const sClsShort = sortClassesNatural((shortClassesList && shortClassesList.length) ? shortClassesList : sortedCls);
    const sTeaShort = (shortTeachersList && shortTeachersList.length) ? shortTeachersList : teachersList;
    const clsForFirst5 = only6Sheets ? sClsShort : sortedCls;
    const teaForSheet5 = only6Sheets ? sTeaShort : teachersList;

    // 1. Buổi sáng
    if (clsForFirst5 && clsForFirst5.length && hasMorning) {
      const s1 = buildSingleSessionMasterSheet(
        clsForFirst5, 'class', gridSpec, 0,
        'THỜI KHÓA BIỂU BUỔI SÁNG', schoolName, dateLine
      );
      sheets.push({ name: 'Buổi sáng', rows: s1.rows, opts: s1.opts });
    }

    // 2. Buổi chiều
    if (clsForFirst5 && clsForFirst5.length && hasAfternoon) {
      const s2 = buildSingleSessionMasterSheet(
        clsForFirst5, 'class', gridSpec, 1,
        'THỜI KHÓA BIỂU BUỔI CHIỀU', schoolName, dateLine
      );
      sheets.push({ name: 'Buổi chiều', rows: s2.rows, opts: s2.opts });
    }

    // 3. tkb sáng chiều
    if (clsForFirst5 && clsForFirst5.length) {
      const s3 = buildMasterSheet(
        clsForFirst5, 'class', gridSpec,
        only6Sheets ? 'THỜI KHÓA BIỂU' : 'THỜI KHÓA BIỂU SÁNG - CHIỀU (TOÀN TRƯỜNG)', subFull
      );
      sheets.push({ name: 'tkb sáng chiều', rows: s3.rows, opts: s3.opts });
    }

    // 4. tkb từng lớp (mỗi lớp 1 trang A4 ngang)
    if (clsForFirst5 && clsForFirst5.length) {
      const s4 = buildStackedEntitiesSheet(clsForFirst5, 'class', gridSpec, dateLine);
      sheets.push({ name: 'tkb từng lớp', rows: s4.rows, opts: s4.opts });
    }

    // 5. tkb giáo viên
    if (teaForSheet5 && teaForSheet5.length) {
      const s5 = buildMasterSheet(
        teaForSheet5, 'teacher', gridSpec,
        only6Sheets ? 'THỜI KHÓA BIỂU GIÁO VIÊN' : 'THỜI KHÓA BIỂU GIÁO VIÊN (TOÀN TRƯỜNG)', subFull
      );
      sheets.push({ name: 'tkb giáo viên', rows: s5.rows, opts: s5.opts });
    }

    // 6. Từng giáo viên (mỗi GV 1 trang A4 ngang)
    if (teachersList && teachersList.length) {
      const s6 = buildStackedEntitiesSheet(teachersList, 'teacher', gridSpec, dateLine);
      sheets.push({ name: 'Từng giáo viên', rows: s6.rows, opts: s6.opts });
    }

    if (only6Sheets) {
      return XlsxWriter.createWorkbook(sheets);
    }

    if (sClsShort && sClsShort.length && hasMorning) {
      const s7 = buildSingleSessionMasterSheet(
        sClsShort, 'class', gridSpec, 0,
        'THỜI KHÓA BIỂU BUỔI SÁNG (TÊN NGẮN)', schoolName, dateLine
      );
      sheets.push({ name: 'Buổi sáng (ngắn)', rows: s7.rows, opts: s7.opts });
    }

    if (sClsShort && sClsShort.length && hasAfternoon) {
      const s8 = buildSingleSessionMasterSheet(
        sClsShort, 'class', gridSpec, 1,
        'THỜI KHÓA BIỂU BUỔI CHIỀU (TÊN NGẮN)', schoolName, dateLine
      );
      sheets.push({ name: 'Buổi chiều (ngắn)', rows: s8.rows, opts: s8.opts });
    }

    if (sClsShort && sClsShort.length) {
      const s9 = buildMasterSheet(
        sClsShort, 'class', gridSpec,
        'THỜI KHÓA BIỂU SÁNG - CHIỀU (TÊN NGẮN)', subFull
      );
      sheets.push({ name: 'Sáng chiều (ngắn)', rows: s9.rows, opts: s9.opts });
    }

    if (sTeaShort && sTeaShort.length) {
      const s10 = buildMasterSheet(
        sTeaShort, 'teacher', gridSpec,
        'THỜI KHÓA BIỂU GIÁO VIÊN (TÊN NGẮN)', subFull
      );
      sheets.push({ name: 'Giáo viên (ngắn)', rows: s10.rows, opts: s10.opts });
    }

    return XlsxWriter.createWorkbook(sheets);
  }

  function exportFull6SheetsExcel(classesList, teachersList, gridSpec, settings, filename, shortClassesList, shortTeachersList, only6Sheets) {
    const blob = buildFull6SheetsExcelBlob(classesList, teachersList, gridSpec, settings, shortClassesList, shortTeachersList, only6Sheets);
    if (global.ZipExporter && typeof global.ZipExporter.triggerBlobDownload === 'function') {
      return global.ZipExporter.triggerBlobDownload(blob, filename);
    }
    return Promise.resolve({ ok: false });
  }

  global.XlsxWriter = XlsxWriter;
  global.ExcelTkbImporter = {
    parseExcelOrCsvFile,
    downloadTemplate13Sheets,
    buildEntityExcelBlob,
    exportEntityExcel,
    exportAllExcel,
    buildFull6SheetsExcelBlob,
    exportFull6SheetsExcel,
    idxToCol: (idx) => XlsxWriter.idxToCol(idx),
    createWorkbook: (sheets) => XlsxWriter.createWorkbook(sheets)
  };
})(window);
