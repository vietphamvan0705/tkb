/**
 * DocxHelper - Dong goi tai lieu HTML/Word sang chuan .docx (OOXML altChunk)
 * 100% offline, giu nguyen bo cuc, bang bieu, mau sac va kho giay A4 Ngang/Doc.
 */
(function (global) {
  'use strict';

  function buildMiniZipBlob(files) {
    const encoder = new TextEncoder();
    const crcTable = (function () {
      const t = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        t[i] = c >>> 0;
      }
      return t;
    })();
    const crc32 = (bytes) => {
      let crc = 0xffffffff;
      for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
      return (crc ^ 0xffffffff) >>> 0;
    };
    const chunks = [];
    const central = [];
    let offset = 0;
    files.forEach((f) => {
      const nameBytes = encoder.encode(f.path.replace(/\\/g, '/'));
      const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data);
      const crc = crc32(data);
      const size = data.length;
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);
      chunks.push(lh, data);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      central.push(ch);
      offset += lh.length + size;
    });
    const cdSize = central.reduce((s, a) => s + a.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, eocd], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  }

  function detectLandscape(html, opts) {
    if (opts && opts.orientation) return opts.orientation === 'landscape';
    const src = String(html || '');
    if (/mso-page-orientation\s*:\s*landscape/i.test(src)) return true;
    if (/@page[^{]*\{[^}]*size\s*:[^;}]*landscape/i.test(src)) return true;
    return false;
  }

  function htmlToDocxBlob(html, opts) {
    const encoder = new TextEncoder();
    const isLandscape = detectLandscape(html, opts);
    const pgSz = isLandscape
      ? '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>'
      : '<w:pgSz w:w="11906" w:h="16838"/>';
    const pgMar = '<w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="900" w:header="360" w:footer="360" w:gutter="0"/>';

    const contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="html" ContentType="text/html"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '</Types>';

    const rootRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';

    const docRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/aFChunk" Target="afchunk.html"/>' +
      '</Relationships>';

    const docXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<w:body>' +
      '<w:altChunk r:id="rId1"/>' +
      `<w:sectPr>${pgSz}${pgMar}</w:sectPr>` +
      '</w:body>' +
      '</w:document>';

    const htmlStr = String(html || '');
    const htmlWithBom = htmlStr.charCodeAt(0) === 0xfeff ? htmlStr : '\ufeff' + htmlStr;

    const files = [
      { path: '[Content_Types].xml', data: encoder.encode(contentTypes) },
      { path: '_rels/.rels', data: encoder.encode(rootRels) },
      { path: 'word/_rels/document.xml.rels', data: encoder.encode(docRels) },
      { path: 'word/afchunk.html', data: encoder.encode(htmlWithBom) },
      { path: 'word/document.xml', data: encoder.encode(docXml) }
    ];

    if (global.ZipExporter && typeof global.ZipExporter.createZipBlob === 'function') {
      const zipBlob = global.ZipExporter.createZipBlob(files);
      return new Blob([zipBlob], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
    }
    return buildMiniZipBlob(files);
  }

  global.DocxHelper = {
    htmlToDocxBlob
  };
})(window);
