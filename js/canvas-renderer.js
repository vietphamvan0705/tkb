/**
 * High-DPI HTML5 Canvas Timetable Renderer (v2 Studio Edition)
 * Two-pass layout engine (Measure -> Render) with refined Vietnamese typography & card accents.
 */
(function (global) {
  'use strict';

  const THEMES = {
    'royal-blue': {
      name: 'Xanh Dương Chuẩn',
      pageBg: '#ffffff',
      topAccent: '#2563eb',
      govText: '#475569',
      schoolText: '#1e3a8a',
      schoolLine: '#2563eb',
      titleText: '#1e3a8a',
      titleHighlight: '#dc2626',
      titleBadgeBg: '#fef2f2',
      titleBadgeBorder: '#fca5a5',
      subtitleBg: '#eff6ff',
      subtitleBorder: '#bfdbfe',
      subtitleText: '#1d4ed8',
      headerBg: '#1e3a8a',
      headerBgGrad: '#2563eb',
      headerText: '#ffffff',
      morningSessionBg: '#eff6ff',
      morningSessionText: '#1d4ed8',
      afternoonSessionBg: '#fff7ed',
      afternoonSessionText: '#c2410c',
      periodColBg: '#f8fafc',
      periodColText: '#1e293b',
      rowEvenBg: '#ffffff',
      rowOddBg: '#f8fafc',
      cardBg: '#f0f7ff',
      cardBorder: '#bfdbfe',
      cardAccent: '#2563eb',
      lunchStripBg: '#f1f5f9',
      lunchStripText: '#475569',
      gridBorder: '#cbd5e1',
      strongBorder: '#475569',
      primaryText: '#0f172a',
      secondaryText: '#475569',
      roomBg: '#dbeafe',
      roomText: '#1e40af',
      statsBg: '#f8fafc',
      statsBorder: '#cbd5e1',
      statsAccent: '#1d4ed8',
      footerText: '#334155',
      useSubjectPastels: false,
      useSoftCard: true
    },
    'pastel-subjects': {
      name: 'Sắc Màu Môn Học',
      pageBg: '#ffffff',
      topAccent: '#4f46e5',
      govText: '#475569',
      schoolText: '#1e293b',
      schoolLine: '#4f46e5',
      titleText: '#1e1b4b',
      titleHighlight: '#4338ca',
      titleBadgeBg: '#eef2ff',
      titleBadgeBorder: '#a5b4fc',
      subtitleBg: '#eef2ff',
      subtitleBorder: '#c7d2fe',
      subtitleText: '#4338ca',
      headerBg: '#1e293b',
      headerBgGrad: '#334155',
      headerText: '#ffffff',
      morningSessionBg: '#f0f9ff',
      morningSessionText: '#0369a1',
      afternoonSessionBg: '#fffbeb',
      afternoonSessionText: '#b45309',
      periodColBg: '#f8fafc',
      periodColText: '#334155',
      rowEvenBg: '#ffffff',
      rowOddBg: '#fcfcfd',
      cardBg: '#f8fafc',
      cardBorder: '#e2e8f0',
      cardAccent: '#4f46e5',
      lunchStripBg: '#f1f5f9',
      lunchStripText: '#475569',
      gridBorder: '#cbd5e1',
      strongBorder: '#475569',
      primaryText: '#0f172a',
      secondaryText: '#334155',
      roomBg: 'rgba(255,255,255,0.82)',
      roomText: '#1e293b',
      statsBg: '#f8fafc',
      statsBorder: '#cbd5e1',
      statsAccent: '#4338ca',
      footerText: '#334155',
      useSubjectPastels: true,
      useSoftCard: false
    },
    emerald: {
      name: 'Xanh Ngọc Hiện Đại',
      pageBg: '#ffffff',
      topAccent: '#059669',
      govText: '#475569',
      schoolText: '#065f46',
      schoolLine: '#059669',
      titleText: '#064e3b',
      titleHighlight: '#047857',
      titleBadgeBg: '#ecfdf5',
      titleBadgeBorder: '#6ee7b7',
      subtitleBg: '#ecfdf5',
      subtitleBorder: '#a7f3d0',
      subtitleText: '#047857',
      headerBg: '#065f46',
      headerBgGrad: '#059669',
      headerText: '#ffffff',
      morningSessionBg: '#ecfdf5',
      morningSessionText: '#047857',
      afternoonSessionBg: '#f0fdfa',
      afternoonSessionText: '#0f766e',
      periodColBg: '#f8fafc',
      periodColText: '#1e293b',
      rowEvenBg: '#ffffff',
      rowOddBg: '#f8fafc',
      cardBg: '#f0fdf4',
      cardBorder: '#bbf7d0',
      cardAccent: '#059669',
      lunchStripBg: '#ecfdf5',
      lunchStripText: '#065f46',
      gridBorder: '#cbd5e1',
      strongBorder: '#475569',
      primaryText: '#0f172a',
      secondaryText: '#475569',
      roomBg: '#d1fae5',
      roomText: '#065f46',
      statsBg: '#f0fdf4',
      statsBorder: '#bbf7d0',
      statsAccent: '#047857',
      footerText: '#334155',
      useSubjectPastels: false,
      useSoftCard: true
    },
    crimson: {
      name: 'Đỏ Đô Truyền Thống',
      pageBg: '#ffffff',
      topAccent: '#b91c1c',
      govText: '#57534e',
      schoolText: '#991b1b',
      schoolLine: '#b91c1c',
      titleText: '#7f1d1d',
      titleHighlight: '#b91c1c',
      titleBadgeBg: '#fef2f2',
      titleBadgeBorder: '#fca5a5',
      subtitleBg: '#fef2f2',
      subtitleBorder: '#fecaca',
      subtitleText: '#991b1b',
      headerBg: '#881337',
      headerBgGrad: '#b91c1c',
      headerText: '#ffffff',
      morningSessionBg: '#fef2f2',
      morningSessionText: '#991b1b',
      afternoonSessionBg: '#fffbeb',
      afternoonSessionText: '#b45309',
      periodColBg: '#fafaf9',
      periodColText: '#292524',
      rowEvenBg: '#ffffff',
      rowOddBg: '#fafaf9',
      cardBg: '#fff5f5',
      cardBorder: '#fecdd3',
      cardAccent: '#be123c',
      lunchStripBg: '#f5f5f4',
      lunchStripText: '#57534e',
      gridBorder: '#d6d3d1',
      strongBorder: '#57534e',
      primaryText: '#1c1917',
      secondaryText: '#57534e',
      roomBg: '#fee2e2',
      roomText: '#991b1b',
      statsBg: '#fafaf9',
      statsBorder: '#d6d3d1',
      statsAccent: '#991b1b',
      footerText: '#292524',
      useSubjectPastels: false,
      useSoftCard: true
    },
    'bw-print': {
      name: 'Trắng Đen In Ấn',
      pageBg: '#ffffff',
      topAccent: '',
      govText: '#000000',
      schoolText: '#000000',
      schoolLine: '#000000',
      titleText: '#000000',
      titleHighlight: '#000000',
      titleBadgeBg: '',
      titleBadgeBorder: '',
      subtitleBg: '#ffffff',
      subtitleBorder: '#000000',
      subtitleText: '#000000',
      headerBg: '#e5e7eb',
      headerBgGrad: '#e5e7eb',
      headerText: '#000000',
      morningSessionBg: '#f3f4f6',
      morningSessionText: '#000000',
      afternoonSessionBg: '#f3f4f6',
      afternoonSessionText: '#000000',
      periodColBg: '#f9fafb',
      periodColText: '#000000',
      rowEvenBg: '#ffffff',
      rowOddBg: '#ffffff',
      cardBg: '#ffffff',
      cardBorder: '#000000',
      cardAccent: '#000000',
      lunchStripBg: '#e5e7eb',
      lunchStripText: '#000000',
      gridBorder: '#4b5563',
      strongBorder: '#000000',
      primaryText: '#000000',
      secondaryText: '#1f2937',
      roomBg: '#f3f4f6',
      roomText: '#000000',
      statsBg: '#ffffff',
      statsBorder: '#000000',
      statsAccent: '#000000',
      footerText: '#000000',
      useSubjectPastels: false,
      useSoftCard: false
    },
    'indigo-violet': {
      name: 'Tím Hoàng Gia',
      pageBg: '#ffffff',
      topAccent: '#6d28d9',
      govText: '#475569',
      schoolText: '#4c1d95',
      schoolLine: '#7c3aed',
      titleText: '#4c1d95',
      titleHighlight: '#7c3aed',
      titleBadgeBg: '#f5f3ff',
      titleBadgeBorder: '#c4b5fd',
      subtitleBg: '#f5f3ff',
      subtitleBorder: '#ddd6fe',
      subtitleText: '#5b21b6',
      headerBg: '#4c1d95',
      headerBgGrad: '#7c3aed',
      headerText: '#ffffff',
      morningSessionBg: '#f5f3ff',
      morningSessionText: '#5b21b6',
      afternoonSessionBg: '#fdf4ff',
      afternoonSessionText: '#a21caf',
      periodColBg: '#faf5ff',
      periodColText: '#3b0764',
      rowEvenBg: '#ffffff',
      rowOddBg: '#faf8ff',
      cardBg: '#f5f3ff',
      cardBorder: '#ddd6fe',
      cardAccent: '#7c3aed',
      lunchStripBg: '#f3e8ff',
      lunchStripText: '#5b21b6',
      gridBorder: '#cbd5e1',
      strongBorder: '#4c1d95',
      primaryText: '#1e1b4b',
      secondaryText: '#475569',
      roomBg: '#ede9fe',
      roomText: '#5b21b6',
      statsBg: '#f5f3ff',
      statsBorder: '#ddd6fe',
      statsAccent: '#6d28d9',
      footerText: '#334155',
      useSubjectPastels: false,
      useSoftCard: true
    },
    'sunset-amber': {
      name: 'Cam Hổ Phách',
      pageBg: '#ffffff',
      topAccent: '#d97706',
      govText: '#57534e',
      schoolText: '#78350f',
      schoolLine: '#ea580c',
      titleText: '#9a3412',
      titleHighlight: '#dc2626',
      titleBadgeBg: '#fffbeb',
      titleBadgeBorder: '#fcd34d',
      subtitleBg: '#fffbeb',
      subtitleBorder: '#fde68a',
      subtitleText: '#b45309',
      headerBg: '#9a3412',
      headerBgGrad: '#ea580c',
      headerText: '#ffffff',
      morningSessionBg: '#fffbeb',
      morningSessionText: '#b45309',
      afternoonSessionBg: '#fff7ed',
      afternoonSessionText: '#c2410c',
      periodColBg: '#fffbf5',
      periodColText: '#431407',
      rowEvenBg: '#ffffff',
      rowOddBg: '#fffdf9',
      cardBg: '#fff7ed',
      cardBorder: '#fed7aa',
      cardAccent: '#ea580c',
      lunchStripBg: '#fef3c7',
      lunchStripText: '#92400e',
      gridBorder: '#d6d3d1',
      strongBorder: '#78350f',
      primaryText: '#1c1917',
      secondaryText: '#57534e',
      roomBg: '#ffedd5',
      roomText: '#9a3412',
      statsBg: '#fffbeb',
      statsBorder: '#fde68a',
      statsAccent: '#c2410c',
      footerText: '#44403c',
      useSubjectPastels: false,
      useSoftCard: true
    },
    'ocean-teal': {
      name: 'Xanh Biển Sâu',
      pageBg: '#ffffff',
      topAccent: '#0891b2',
      govText: '#475569',
      schoolText: '#164e63',
      schoolLine: '#0891b2',
      titleText: '#155e75',
      titleHighlight: '#0284c7',
      titleBadgeBg: '#ecfeff',
      titleBadgeBorder: '#67e8f9',
      subtitleBg: '#ecfeff',
      subtitleBorder: '#a5f3fc',
      subtitleText: '#0e7490',
      headerBg: '#164e63',
      headerBgGrad: '#0891b2',
      headerText: '#ffffff',
      morningSessionBg: '#ecfeff',
      morningSessionText: '#0e7490',
      afternoonSessionBg: '#f0f9ff',
      afternoonSessionText: '#0369a1',
      periodColBg: '#f8fafc',
      periodColText: '#0f172a',
      rowEvenBg: '#ffffff',
      rowOddBg: '#f8feff',
      cardBg: '#ecfeff',
      cardBorder: '#a5f3fc',
      cardAccent: '#0891b2',
      lunchStripBg: '#cffafe',
      lunchStripText: '#155e75',
      gridBorder: '#cbd5e1',
      strongBorder: '#164e63',
      primaryText: '#0f172a',
      secondaryText: '#475569',
      roomBg: '#cffafe',
      roomText: '#155e75',
      statsBg: '#ecfeff',
      statsBorder: '#a5f3fc',
      statsAccent: '#0e7490',
      footerText: '#334155',
      useSubjectPastels: false,
      useSoftCard: true
    },
    'rose-sakura': {
      name: 'Hồng Phấn Nhẹ',
      pageBg: '#ffffff',
      topAccent: '#db2777',
      govText: '#475569',
      schoolText: '#831843',
      schoolLine: '#ec4899',
      titleText: '#9d174d',
      titleHighlight: '#e11d48',
      titleBadgeBg: '#fdf2f8',
      titleBadgeBorder: '#f9a8d4',
      subtitleBg: '#fdf2f8',
      subtitleBorder: '#fbcfe8',
      subtitleText: '#be185d',
      headerBg: '#9d174d',
      headerBgGrad: '#db2777',
      headerText: '#ffffff',
      morningSessionBg: '#fdf2f8',
      morningSessionText: '#be185d',
      afternoonSessionBg: '#fff1f2',
      afternoonSessionText: '#be123c',
      periodColBg: '#fff8fb',
      periodColText: '#500724',
      rowEvenBg: '#ffffff',
      rowOddBg: '#fffafc',
      cardBg: '#fdf2f8',
      cardBorder: '#fbcfe8',
      cardAccent: '#db2777',
      lunchStripBg: '#fce7f3',
      lunchStripText: '#9d174d',
      gridBorder: '#e2e8f0',
      strongBorder: '#9d174d',
      primaryText: '#1e293b',
      secondaryText: '#475569',
      roomBg: '#fce7f3',
      roomText: '#9d174d',
      statsBg: '#fdf2f8',
      statsBorder: '#fbcfe8',
      statsAccent: '#be185d',
      footerText: '#334155',
      useSubjectPastels: false,
      useSoftCard: true
    },
    'warm-ivory': {
      name: 'Giấy Kem Cổ Điển',
      pageBg: '#fdfbf7',
      topAccent: '#854d0e',
      govText: '#57534e',
      schoolText: '#422006',
      schoolLine: '#a16207',
      titleText: '#422006',
      titleHighlight: '#991b1b',
      titleBadgeBg: '#fef9c3',
      titleBadgeBorder: '#fde047',
      subtitleBg: '#fefce8',
      subtitleBorder: '#eab308',
      subtitleText: '#713f12',
      headerBg: '#422006',
      headerBgGrad: '#713f12',
      headerText: '#fefce8',
      morningSessionBg: '#fef9c3',
      morningSessionText: '#713f12',
      afternoonSessionBg: '#ffedd5',
      afternoonSessionText: '#9a3412',
      periodColBg: '#faf5eb',
      periodColText: '#422006',
      rowEvenBg: '#fdfbf7',
      rowOddBg: '#f9f5eb',
      cardBg: '#fefce8',
      cardBorder: '#e7d9b9',
      cardAccent: '#a16207',
      lunchStripBg: '#f5ebd6',
      lunchStripText: '#713f12',
      gridBorder: '#d6cbb5',
      strongBorder: '#713f12',
      primaryText: '#292524',
      secondaryText: '#57534e',
      roomBg: '#fef08a',
      roomText: '#713f12',
      statsBg: '#faf5eb',
      statsBorder: '#d6cbb5',
      statsAccent: '#854d0e',
      footerText: '#44403c',
      useSubjectPastels: false,
      useSoftCard: true
    },
    'nordic-slate': {
      name: 'Xám Bắc Âu Tối Giản',
      pageBg: '#ffffff',
      topAccent: '#334155',
      govText: '#64748b',
      schoolText: '#0f172a',
      schoolLine: '#475569',
      titleText: '#0f172a',
      titleHighlight: '#0284c7',
      titleBadgeBg: '#f1f5f9',
      titleBadgeBorder: '#cbd5e1',
      subtitleBg: '#f8fafc',
      subtitleBorder: '#cbd5e1',
      subtitleText: '#334155',
      headerBg: '#1e293b',
      headerBgGrad: '#334155',
      headerText: '#f8fafc',
      morningSessionBg: '#f1f5f9',
      morningSessionText: '#334155',
      afternoonSessionBg: '#f8fafc',
      afternoonSessionText: '#475569',
      periodColBg: '#f8fafc',
      periodColText: '#0f172a',
      rowEvenBg: '#ffffff',
      rowOddBg: '#f8fafc',
      cardBg: '#f1f5f9',
      cardBorder: '#cbd5e1',
      cardAccent: '#475569',
      lunchStripBg: '#e2e8f0',
      lunchStripText: '#334155',
      gridBorder: '#cbd5e1',
      strongBorder: '#334155',
      primaryText: '#0f172a',
      secondaryText: '#475569',
      roomBg: '#e2e8f0',
      roomText: '#1e293b',
      statsBg: '#f8fafc',
      statsBorder: '#cbd5e1',
      statsAccent: '#334155',
      footerText: '#475569',
      useSubjectPastels: false,
      useSoftCard: true
    },
    'dark-neon': {
      name: 'Nền Tối Hiện Đại',
      pageBg: '#0f172a',
      topAccent: '#38bdf8',
      govText: '#94a3b8',
      schoolText: '#f8fafc',
      schoolLine: '#38bdf8',
      titleText: '#38bdf8',
      titleHighlight: '#f472b6',
      titleBadgeBg: '#1e293b',
      titleBadgeBorder: '#38bdf8',
      subtitleBg: '#1e293b',
      subtitleBorder: '#334155',
      subtitleText: '#7dd3fc',
      headerBg: '#0284c7',
      headerBgGrad: '#2563eb',
      headerText: '#ffffff',
      morningSessionBg: '#1e293b',
      morningSessionText: '#38bdf8',
      afternoonSessionBg: '#1e293b',
      afternoonSessionText: '#fbbf24',
      periodColBg: '#1e293b',
      periodColText: '#e2e8f0',
      rowEvenBg: '#0f172a',
      rowOddBg: '#162033',
      cardBg: '#1e293b',
      cardBorder: '#334155',
      cardAccent: '#38bdf8',
      lunchStripBg: '#1e293b',
      lunchStripText: '#94a3b8',
      gridBorder: '#334155',
      strongBorder: '#475569',
      primaryText: '#f8fafc',
      secondaryText: '#94a3b8',
      roomBg: '#0c4a6e',
      roomText: '#7dd3fc',
      statsBg: '#1e293b',
      statsBorder: '#334155',
      statsAccent: '#38bdf8',
      footerText: '#cbd5e1',
      useSubjectPastels: false,
      useSoftCard: true
    }
  };

  const PASTEL_PALETTE = [
    { bg: '#dbeafe', border: '#93c5fd', accent: '#2563eb', title: '#1e3a8a', sub: '#1e40af' }, // 1. Blue
    { bg: '#d1fae5', border: '#6ee7b7', accent: '#059669', title: '#064e3b', sub: '#065f46' }, // 2. Emerald
    { bg: '#ffe4e6', border: '#fda4af', accent: '#e11d48', title: '#881337', sub: '#9f1239' }, // 3. Rose
    { bg: '#fef3c7', border: '#fcd34d', accent: '#d97706', title: '#78350f', sub: '#92400e' }, // 4. Amber
    { bg: '#ede9fe', border: '#c4b5fd', accent: '#7c3aed', title: '#4c1d95', sub: '#5b21b6' }, // 5. Violet
    { bg: '#cffafe', border: '#67e8f9', accent: '#0891b2', title: '#164e63', sub: '#155e75' }, // 6. Cyan
    { bg: '#ffedd5', border: '#fdba74', accent: '#ea580c', title: '#7c2d12', sub: '#9a3412' }, // 7. Orange
    { bg: '#ecfccb', border: '#bef264', accent: '#65a30d', title: '#365314', sub: '#3f6212' }, // 8. Lime
    { bg: '#fce7f3', border: '#f9a8d4', accent: '#db2777', title: '#831843', sub: '#9d174d' }, // 9. Pink
    { bg: '#e0e7ff', border: '#a5b4fc', accent: '#4f46e5', title: '#312e81', sub: '#3730a3' }, // 10. Indigo
    { bg: '#ccfbf1', border: '#5eead4', accent: '#0d9488', title: '#134e4a', sub: '#115e59' }, // 11. Teal
    { bg: '#fee2e2', border: '#fca5a5', accent: '#dc2626', title: '#7f1d1d', sub: '#991b1b' }, // 12. Red
    { bg: '#e0f2fe', border: '#7dd3fc', accent: '#0284c7', title: '#0c4a6e', sub: '#0369a1' }, // 13. Sky
    { bg: '#fae8ff', border: '#f0abfc', accent: '#c026d3', title: '#701a75', sub: '#86198f' }, // 14. Fuchsia
    { bg: '#dcfce7', border: '#86efac', accent: '#16a34a', title: '#14532d', sub: '#15803d' }, // 15. Green
    { bg: '#fed7aa', border: '#fb923c', accent: '#c2410c', title: '#7c2d12', sub: '#9a3412' }, // 16. Peach
    { bg: '#f3e8ff', border: '#d8b4fe', accent: '#9333ea', title: '#581c87', sub: '#6b21a8' }, // 17. Purple
    { bg: '#f5f0e6', border: '#d6c7b2', accent: '#854d0e', title: '#422006', sub: '#713f12' }  // 18. Warm Sand
  ];

  const SPECIAL_FLAG_SUB_PATTERN = /chào\s*cờ|sinh\s*hoạt/i;

  function parseHexRgb(hex) {
    const clean = String(hex || '#ffffff').replace('#', '');
    return {
      r: parseInt(clean.slice(0, 2), 16) || 0,
      g: parseInt(clean.slice(2, 4), 16) || 0,
      b: parseInt(clean.slice(4, 6), 16) || 0
    };
  }

  function mixHexColors(hexA, hexB, weightB) {
    const a = parseHexRgb(hexA);
    const b = parseHexRgb(hexB);
    const t = Math.max(0, Math.min(1, weightB));
    const toHex = (n) => Math.round(n).toString(16).padStart(2, '0');
    return (
      '#' +
      toHex(a.r * (1 - t) + b.r * t) +
      toHex(a.g * (1 - t) + b.g * t) +
      toHex(a.b * (1 - t) + b.b * t)
    );
  }

  function perceptualColorDistance(hex1, hex2) {
    const c1 = parseHexRgb(hex1);
    const c2 = parseHexRgb(hex2);
    const rMean = (c1.r + c2.r) / 2;
    const dr = c1.r - c2.r;
    const dg = c1.g - c2.g;
    const db = c1.b - c2.b;
    return Math.sqrt(
      (2 + rMean / 256) * dr * dr +
        4 * dg * dg +
        (2 + (255 - rMean) / 256) * db * db
    );
  }

  function paletteContrastDistance(palA, palB) {
    return (
      perceptualColorDistance(palA.bg, palB.bg) * 2.5 +
      perceptualColorDistance(palA.accent, palB.accent)
    );
  }

  function makeDiffSubjectPalette(basePal) {
    return {
      bg: mixHexColors(basePal.bg, basePal.border, 0.36),
      border: mixHexColors(basePal.border, basePal.accent, 0.3),
      accent: basePal.accent,
      title: basePal.title,
      sub: basePal.sub,
      isDiff: true
    };
  }

  function getEntryColorKey(disp, colorBasis) {
    if (colorBasis === 'class-smart') {
      return `${disp.classKey}\x00${disp.subjectKey}`;
    }
    return colorBasis === 'class' ? disp.classKey : disp.subjectKey;
  }

  function getPastelForKey(key, distinctMap, subjectCheckKey) {
    const checkStr = String(subjectCheckKey || key || '').trim();
    if (SPECIAL_FLAG_SUB_PATTERN.test(checkStr)) {
      return { bg: '#fef9c3', border: '#fde047', accent: '#ca8a04', title: '#713f12', sub: '#854d0e' };
    }
    const s = String(key || '').trim();
    if (distinctMap && distinctMap.has(s)) {
      return distinctMap.get(s);
    }
    let hash = 0;
    for (let i = 0; i < s.length; i++) {
      hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
    }
    return PASTEL_PALETTE[hash % PASTEL_PALETTE.length];
  }

  function buildClassSmartPaletteMap(entityTimetable) {
    const subjectTotals = new Map();
    const classSubjectCounts = new Map();

    for (let s = 0; s < entityTimetable.cells.length; s++) {
      const sess = entityTimetable.cells[s];
      for (let r = 0; r < sess.length; r++) {
        for (let c = 0; c < sess[r].length; c++) {
          const entries = sess[r][c];
          if (!entries) continue;
          for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            const subj = e.rawSubject || e.subject || '(Khác)';
            if (SPECIAL_FLAG_SUB_PATTERN.test(subj)) continue;
            const cls = e.students && e.students.length > 0 ? e.students.join(', ') : '(Chung)';

            subjectTotals.set(subj, (subjectTotals.get(subj) || 0) + 1);
            if (!classSubjectCounts.has(cls)) {
              classSubjectCounts.set(cls, new Map());
            }
            const subMap = classSubjectCounts.get(cls);
            subMap.set(subj, (subMap.get(subj) || 0) + 1);
          }
        }
      }
    }

    const classesSorted = Array.from(classSubjectCounts.keys()).sort((a, b) =>
      a.localeCompare(b, 'vi', { numeric: true })
    );

    const primaryItems = [];
    const diffItems = [];

    classesSorted.forEach((cls) => {
      const subMap = classSubjectCounts.get(cls);
      const subjectsSorted = Array.from(subMap.entries()).sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1]; // More periods in this class first
        const totA = subjectTotals.get(a[0]) || 0;
        const totB = subjectTotals.get(b[0]) || 0;
        if (totB !== totA) return totB - totA; // More periods overall (teacher's main subject)
        return a[0].localeCompare(b[0], 'vi', { numeric: true });
      });

      subjectsSorted.forEach((entry, idx) => {
        const subj = entry[0];
        const pairKey = `${cls}\x00${subj}`;
        if (idx === 0) {
          primaryItems.push({ cls, subj, pairKey });
        } else {
          diffItems.push({ cls, subj, pairKey });
        }
      });
    });

    const map = new Map();
    const usedPaletteIndices = new Set();
    const usedDiffIndices = new Set();
    const classAssignedPalettes = new Map();
    const allMajorityPalettes = [];

    // 1. Assign base distinct color per class to its majority subject
    primaryItems.forEach((item, idx) => {
      const palIdx = idx % PASTEL_PALETTE.length;
      const pal = PASTEL_PALETTE[palIdx];
      usedPaletteIndices.add(palIdx);
      allMajorityPalettes.push(pal);
      classAssignedPalettes.set(item.cls, [pal]);
      map.set(item.pairKey, pal);
    });

    // 2. Assign maximally contrasting, richer-tinted background to differing subjects in the same class
    diffItems.forEach((item) => {
      const sameClassPals = classAssignedPalettes.get(item.cls) || [];
      let bestIdx = 0;
      let bestScore = -Infinity;

      for (let j = 0; j < PASTEL_PALETTE.length; j++) {
        const cand = PASTEL_PALETTE[j];
        let minSameClassDist = Infinity;
        for (let k = 0; k < sameClassPals.length; k++) {
          const d = paletteContrastDistance(cand, sameClassPals[k]);
          if (d < minSameClassDist) minSameClassDist = d;
        }
        if (minSameClassDist === Infinity) minSameClassDist = 300;

        let minMajDist = Infinity;
        for (let k = 0; k < allMajorityPalettes.length; k++) {
          const d = paletteContrastDistance(cand, allMajorityPalettes[k]);
          if (d < minMajDist) minMajDist = d;
        }
        if (minMajDist === Infinity) minMajDist = 300;

        const unusedPrimaryBonus = usedPaletteIndices.has(j) ? 0 : 10000;
        const unusedDiffBonus = usedDiffIndices.has(j) ? 0 : 1200;
        const score =
          unusedPrimaryBonus + unusedDiffBonus + minSameClassDist * 4.0 + minMajDist * 1.5;

        if (score > bestScore) {
          bestScore = score;
          bestIdx = j;
        }
      }

      usedPaletteIndices.add(bestIdx);
      usedDiffIndices.add(bestIdx);
      const diffPal = makeDiffSubjectPalette(PASTEL_PALETTE[bestIdx]);
      sameClassPals.push(diffPal);
      classAssignedPalettes.set(item.cls, sameClassPals);
      map.set(item.pairKey, diffPal);
    });

    return map;
  }

  function buildDistinctPaletteMap(entityTimetable, colorBasis) {
    if (colorBasis === 'class-smart') {
      return buildClassSmartPaletteMap(entityTimetable);
    }

    const uniqueKeys = [];
    const seen = new Set();

    for (let s = 0; s < entityTimetable.cells.length; s++) {
      const sess = entityTimetable.cells[s];
      for (let r = 0; r < sess.length; r++) {
        for (let c = 0; c < sess[r].length; c++) {
          const entries = sess[r][c];
          if (!entries) continue;
          for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            const subj = e.rawSubject || e.subject || '(Khác)';
            if (SPECIAL_FLAG_SUB_PATTERN.test(subj)) continue;
            const k =
              colorBasis === 'class'
                ? (e.students && e.students.length > 0 ? e.students.join(', ') : '(Chung)')
                : subj;
            if (k && !seen.has(k)) {
              seen.add(k);
              uniqueKeys.push(k);
            }
          }
        }
      }
    }

    uniqueKeys.sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    const map = new Map();
    uniqueKeys.forEach((k, idx) => {
      map.set(k, PASTEL_PALETTE[idx % PASTEL_PALETTE.length]);
    });
    return map;
  }

  function getFontStack(fontFamilyKey) {
    if (fontFamilyKey === 'serif') {
      return '"Times New Roman", Times, Georgia, serif';
    }
    return '"Segoe UI", Arial, Roboto, -apple-system, sans-serif';
  }

  function wrapText(ctx, text, maxWidth) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const words = raw.split(/\s+/);
    const lines = [];
    let current = '';

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const test = current ? current + ' ' + w : w;
      if (ctx.measureText(test).width <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function canMergeWithNextRow(sessionCells, r, c) {
    if (r + 1 >= sessionCells.length) return false;
    const curr = sessionCells[r][c];
    const next = sessionCells[r + 1][c];
    if (!curr || !next || curr.length === 0 || curr.length !== next.length) return false;
    for (let i = 0; i < curr.length; i++) {
      if (
        curr[i].activityId !== next[i].activityId ||
        next[i].step !== curr[i].step + 1
      ) {
        return false;
      }
    }
    return true;
  }

  function getEntryDisplayData(entry, targetType, renderOpts) {
    let primary = '';
    let secondary = '';
    let badge = '';

    if (targetType === 'class') {
      primary = entry.subject || '(Chưa đặt môn)';
      if (entry.subNote) {
        primary += ` (${entry.subNote})`;
      }
      if (renderOpts.showSecondaryInfo !== false && entry.teachers && entry.teachers.length > 0) {
        const teaList = [];
        entry.teachers.forEach((t) => {
          String(t || '')
            .split(/\s*,\s*/)
            .map((x) => x.trim())
            .filter(Boolean)
            .forEach((x) => teaList.push(x));
        });
        secondary = teaList.length >= 2 ? teaList.join('\n') : teaList.join(', ');
      }
    } else {
      primary = entry.students && entry.students.length > 0 ? entry.students.join(', ') : '(Chung)';
      if (renderOpts.showSecondaryInfo !== false && entry.subject) {
        secondary = entry.subject;
      }
    }

    if (renderOpts.showRoom && entry.room) {
      badge = entry.room;
    }

    const classKey = entry.students && entry.students.length > 0 ? entry.students.join(', ') : '(Chung)';
    const subjectKey = entry.rawSubject || entry.subject || primary;

    return {
      primary,
      secondary,
      badge,
      changeBadge: String(entry.changeBadge || '').trim(),
      classKey,
      subjectKey,
      colorKey: targetType === 'teacher' ? classKey : subjectKey
    };
  }

  function renderTimetableToCanvas(canvas, gridSpec, entityTimetable, userOpts) {
    if (
      entityTimetable
      && !(userOpts && userOpts.ignoreHidePeriodsFilter)
      && global.TkbHidePeriodsFilter
      && typeof global.TkbHidePeriodsFilter.applyToTimetable === 'function'
    ) {
      entityTimetable = global.TkbHidePeriodsFilter.applyToTimetable(entityTimetable, userOpts);
    }
    const opts = Object.assign(
      {
        theme: 'royal-blue',
        templateStyle: 'modern-card', // 'modern-card' | 'classic-grid' | 'minimal-clean' | 'pill-badge'
        cellColorMode: 'smart', // 'smart' | 'multi-all' | 'by-class' | 'by-subject' | 'single-tone'
        fontFamily: 'sans',
        fontScale: 1.0,
        dpiScale: 2,
        canvasWidth: 1600,
        mergeConsecutive: true,
        showRoom: false,
        showSecondaryInfo: true,
        showLunchStrip: true,
        showStats: true,
        showDetailedBreakdown: true,
        showFooter: true,
        governingBody: '',
        schoolName: '',
        semesterText: 'Học kỳ I — Năm học 2026 - 2027',
        effectiveDate: '',
        titleStyle: 'solid-bold', // 'solid-bold' | 'banner' | 'tinted-box'
        titleColorMode: 'crimson', // 'auto' | 'crimson' | 'royal' | 'indigo' | 'emerald' | 'dark'
        govColorMode: 'auto',
        schoolColorMode: 'auto',
        cellPrimaryColor: 'auto',
        cellSecondaryColor: 'auto',
        titleFontSize: 44,
        footerNotes: '',
        signatureDateLine: '',
        signatureTitle: 'HIỆU TRƯỞNG',
        signatureName: '',
        schoolLogoDataUrl: '',
        schoolLogoSize: 54,
        _logoImage: null
      },
      (entityTimetable && entityTimetable.targetType === 'teacher' && userOpts && userOpts.teacherStyle)
        ? Object.assign({}, userOpts, userOpts.teacherStyle)
        : (userOpts || {})
    );

    const theme = THEMES[opts.theme] || THEMES['royal-blue'];
    const fontStack = getFontStack(opts.fontFamily);
    const fs = Number(opts.fontScale) || 1.0;
    const scale = Number(opts.dpiScale) || 2;

    // Resolve whether cells use multi-color pastel cards and whether keyed by class or subject
    const isBw = opts.theme === 'bw-print';
    const cMode = opts.cellColorMode || 'smart';
    let useMultiColor = false;
    let colorBasis = entityTimetable.targetType === 'teacher' ? 'class' : 'subject';

    if (!isBw) {
      if (cMode === 'multi-all') {
        useMultiColor = true;
        colorBasis = entityTimetable.targetType === 'teacher' ? 'class-smart' : 'subject';
      } else if (cMode === 'by-class') {
        useMultiColor = true;
        colorBasis = 'class';
      } else if (cMode === 'by-subject') {
        useMultiColor = true;
        colorBasis = 'subject';
      } else if (cMode === 'single-tone') {
        useMultiColor = false;
      } else {
        // 'smart': Teacher gets distinct color per Class + high-contrast bg for differing subjects; Class follows theme
        if (entityTimetable.targetType === 'teacher') {
          useMultiColor = true;
          colorBasis = 'class-smart';
        } else {
          useMultiColor = Boolean(theme.useSubjectPastels);
          colorBasis = 'subject';
        }
      }
    }
    const distinctPaletteMap = useMultiColor
      ? buildDistinctPaletteMap(entityTimetable, colorBasis)
      : null;

    const W = Number(opts.canvasWidth) || 1600;
    const padX = 48;
    const padTop = 38;
    const padBottom = 42;
    const contentW = W - padX * 2;

    const ctx = canvas.getContext('2d');

    // Proportional font sizes
    const fGov = Math.round(14.5 * fs);
    const fSchool = Math.round(18 * fs);
    const baseTitlePx = Math.max(28, parseInt(opts.titleFontSize, 10) || 44);
    const fTitleBase = Math.round(baseTitlePx * fs);
    const fSubtitle = Math.round(15 * fs);
    const fColHeader = Math.round(15 * fs);
    const fSession = Math.round(15 * fs);
    const fPeriod = Math.round(16 * fs);
    const fPeriodSub = Math.round(11 * fs);
    const subjectPx = Math.min(40, Math.max(12, parseFloat(opts.cellSubjectSize) || 15.5));
    const secondaryPx = Math.min(32, Math.max(10, parseFloat(opts.cellSecondarySize) || 13));
    const fCellPrimary = Math.round(subjectPx * fs);
    const fCellSecondary = Math.round(secondaryPx * fs);
    const fCellBadge = Math.round(11.5 * fs);
    const fStatsMain = Math.round(14.5 * fs);
    const fStatsSub = Math.round(13 * fs);
    const fFooter = Math.round(13.5 * fs);

    const hasMultipleSessions = gridSpec.sessions.length > 1;
    const sessionColW = hasMultipleSessions ? 58 : 0;
    const periodColW = 74;
    const dayCount = Math.max(1, gridSpec.columns.length);
    const dayColW = (contentW - sessionColW - periodColW) / dayCount;

    // ==================== PASS 1: MEASURE HEIGHTS ====================
    let curY = padTop;

    const hasLogo = Boolean(opts._logoImage && opts._logoImage.complete && opts._logoImage.naturalWidth > 0);
    const logoSize = hasLogo ? Math.min(140, Math.max(24, parseInt(opts.schoolLogoSize, 10) || 54)) : 0;
    const hasSchoolBlock = Boolean(opts.governingBody.trim() || opts.schoolName.trim() || hasLogo);
    let schoolBlockH = 0;
    if (hasSchoolBlock) {
      if (opts.governingBody.trim()) schoolBlockH += fGov + 6;
      if (opts.schoolName.trim()) schoolBlockH += fSchool + 10;
      if (hasLogo) schoolBlockH = Math.max(schoolBlockH, logoSize + 4);
      schoolBlockH += 4;
    }
    curY += schoolBlockH;

    const shownTargetName = entityTimetable.displayName || entityTimetable.targetName;
    const fullTitleText =
      (entityTimetable.targetType === 'class'
        ? 'THỜI KHÓA BIỂU LỚP '
        : 'THỜI KHÓA BIỂU GIÁO VIÊN: ') + shownTargetName.toUpperCase();

    const isBoxedTitle =
      opts.theme !== 'bw-print' &&
      (opts.titleStyle === 'banner' || opts.titleStyle === 'tinted-box');
    const titleHorizPad = isBoxedTitle ? 34 : 0;
    const maxTitleW = contentW - 40;

    let fTitle = fTitleBase;
    ctx.font = `800 ${fTitle}px ${fontStack}`;
    while (
      fTitle > 26 &&
      ctx.measureText(fullTitleText).width + titleHorizPad * 2 > maxTitleW
    ) {
      fTitle -= 1;
      ctx.font = `800 ${fTitle}px ${fontStack}`;
    }

    const titleBoxH = isBoxedTitle ? Math.round(fTitle * 1.56) : Math.round(fTitle * 1.32);
    const titleOrnamentH = 10;
    curY += titleBoxH + titleOrnamentH;

    const subParts = [];
    if (opts.semesterText && opts.semesterText.trim()) subParts.push(opts.semesterText.trim());
    if (opts.effectiveDate && opts.effectiveDate.trim()) {
      subParts.push(`Áp dụng từ: ${opts.effectiveDate.trim()}`);
    }
    const subtitleStr = subParts.join('   •   ');
    const subtitlePillH = subtitleStr ? Math.round(fSubtitle * 1.9) : 0;
    if (subtitleStr) {
      curY += subtitlePillH;
    }
    curY += 18;

    const tableTopY = curY;
    const tableHeaderH = Math.max(48, Math.round(fColHeader * 2.8));
    curY += tableHeaderH;

    const minRowH = Math.max(62, Math.round(60 * fs));
    const lunchStripH = hasMultipleSessions && opts.showLunchStrip ? 26 : (hasMultipleSessions ? 6 : 0);

    const sessionLayouts = gridSpec.sessions.map((sess, sIdx) => {
      const sCells = entityTimetable.cells[sIdx];
      const rCount = sess.rows.length;
      const spanOf = Array.from({ length: rCount }, () => Array(dayCount).fill(1));

      if (opts.mergeConsecutive) {
        for (let c = 0; c < dayCount; c++) {
          let r = 0;
          while (r < rCount) {
            let span = 1;
            while (r + span - 1 < rCount - 1 && canMergeWithNextRow(sCells, r + span - 1, c)) {
              span++;
            }
            spanOf[r][c] = span;
            for (let k = 1; k < span; k++) {
              spanOf[r + k][c] = 0;
            }
            r += span;
          }
        }
      }

      const measuredCells = Array.from({ length: rCount }, () => Array(dayCount).fill(null));
      const rowHeights = Array(rCount).fill(minRowH);

      for (let r = 0; r < rCount; r++) {
        for (let c = 0; c < dayCount; c++) {
          const span = spanOf[r][c];
          if (span === 0) continue;
          const entries = sCells[r][c];
          if (!entries || entries.length === 0) continue;

          const innerMaxW = dayColW - 22;
          const entryBlocks = entries.map((entry) => {
            const disp = getEntryDisplayData(entry, entityTimetable.targetType, opts);
            ctx.font = `700 ${fCellPrimary}px ${fontStack}`;
            const pLines = wrapText(ctx, disp.primary, innerMaxW);

            let sLineObjs = [];
            if (disp.secondary) {
              const rawSecLines = String(disp.secondary)
                .split('\n')
                .map((x) => x.trim())
                .filter(Boolean);

              if (entityTimetable.targetType === 'class') {
                let baseSecFont = fCellSecondary;
                if (rawSecLines.length === 2) {
                  baseSecFont = Math.min(fCellSecondary, Math.max(10, Math.round(fCellSecondary * 0.92)));
                } else if (rawSecLines.length >= 3) {
                  baseSecFont = Math.min(fCellSecondary, Math.max(9.5, Math.round(fCellSecondary * 0.84)));
                }

                rawSecLines.forEach((ln) => {
                  let lineFont = baseSecFont;
                  ctx.font = `500 ${lineFont}px ${fontStack}`;
                  while (lineFont > 7 && ctx.measureText(ln).width > innerMaxW) {
                    lineFont = Math.max(7, lineFont - 0.5);
                    ctx.font = `500 ${lineFont}px ${fontStack}`;
                  }
                  if (ctx.measureText(ln).width <= innerMaxW || lineFont <= 7) {
                    sLineObjs.push({
                      text: ln,
                      fontSize: lineFont,
                      lineH: Math.round(lineFont * 1.24)
                    });
                  } else {
                    wrapText(ctx, ln, innerMaxW).forEach((wl) => {
                      sLineObjs.push({
                        text: wl,
                        fontSize: lineFont,
                        lineH: Math.round(lineFont * 1.24)
                      });
                    });
                  }
                });
              } else {
                ctx.font = `500 ${fCellSecondary}px ${fontStack}`;
                wrapText(ctx, disp.secondary, innerMaxW).forEach((wl) => {
                  sLineObjs.push({
                    text: wl,
                    fontSize: fCellSecondary,
                    lineH: Math.round(fCellSecondary * 1.24)
                  });
                });
              }
            }

            let badgeLines = [];
            if (disp.badge) {
              ctx.font = `600 ${fCellBadge}px ${fontStack}`;
              badgeLines = wrapText(ctx, disp.badge, innerMaxW - 12);
            }

            const pH = pLines.length * Math.round(fCellPrimary * 1.25);
            const sH = sLineObjs.length > 0 ? 3 + sLineObjs.reduce((acc, o) => acc + o.lineH, 0) : 0;
            const bH = badgeLines.length > 0 ? 5 + badgeLines.length * Math.round(fCellBadge * 1.3) + 4 : 0;

            return {
              disp,
              pLines,
              sLineObjs,
              badgeLines,
              blockH: pH + sH + bH
            };
          });

          const dividerSpace = (entryBlocks.length - 1) * 10;
          const neededTotalH =
            entryBlocks.reduce((acc, b) => acc + b.blockH, 0) + dividerSpace + 18;

          measuredCells[r][c] = { span, entryBlocks, neededTotalH };

          const perRowNeeded = Math.ceil(neededTotalH / span);
          for (let k = 0; k < span; k++) {
            if (perRowNeeded > rowHeights[r + k]) {
              rowHeights[r + k] = perRowNeeded;
            }
          }
        }
      }

      const sessionTotalH = rowHeights.reduce((a, b) => a + b, 0);
      return {
        sess,
        sIdx,
        spanOf,
        measuredCells,
        rowHeights,
        sessionTotalH
      };
    });

    sessionLayouts.forEach((sl, idx) => {
      sl.topY = curY;
      curY += sl.sessionTotalH;
      if (idx < sessionLayouts.length - 1) {
        sl.lunchStripTopY = curY;
        curY += lunchStripH;
      }
    });

    const tableBottomY = curY;

    let statsBoxTopY = curY;
    let statsBoxH = 0;
    let breakdownLines = [];

    if (opts.showStats) {
      curY += 16;
      statsBoxTopY = curY;
      const statsInnerW = contentW - 36;
      let innerH = Math.round(fStatsMain * 1.4);

      if (opts.showDetailedBreakdown && entityTimetable.stats.breakdownItems.length > 0) {
        const prefix =
          entityTimetable.targetType === 'class' ? 'Phân phối tiết: ' : 'Phân công dạy: ';
        const detailText =
          prefix +
          entityTimetable.stats.breakdownItems.map((it) => `${it.label} (${it.count})`).join('  •  ');
        ctx.font = `400 ${fStatsSub}px ${fontStack}`;
        breakdownLines = wrapText(ctx, detailText, statsInnerW);
        innerH += 6 + breakdownLines.length * Math.round(fStatsSub * 1.38);
      }

      statsBoxH = innerH + 22;
      curY += statsBoxH;
    }

    let footerTopY = curY;
    let footerH = 0;
    let noteParagraphLines = [];
    const hasNotes = Boolean(opts.footerNotes && opts.footerNotes.trim());
    const hasSignature = Boolean(
      (opts.signatureDateLine && opts.signatureDateLine.trim()) ||
        (opts.signatureTitle && opts.signatureTitle.trim()) ||
        (opts.signatureName && opts.signatureName.trim())
    );

    if (opts.showFooter && (hasNotes || hasSignature)) {
      curY += 22;
      footerTopY = curY;

      const leftMaxW = Math.floor(contentW * 0.58);
      if (hasNotes) {
        ctx.font = `400 ${fFooter}px ${fontStack}`;
        const rawLines = opts.footerNotes.trim().split(/\r?\n/);
        rawLines.forEach((rl) => {
          const wrapped = wrapText(ctx, rl, leftMaxW);
          if (wrapped.length === 0) noteParagraphLines.push('');
          else noteParagraphLines.push(...wrapped);
        });
      }
      const notesH = hasNotes ? (fFooter + 6) + noteParagraphLines.length * Math.round(fFooter * 1.44) : 0;

      let sigH = 0;
      if (hasSignature) {
        if (opts.signatureDateLine.trim()) sigH += Math.round(fFooter * 1.42);
        if (opts.signatureTitle.trim()) sigH += Math.round(fFooter * 1.45);
        sigH += 68;
        if (opts.signatureName.trim()) sigH += Math.round(fFooter * 1.42);
      }

      footerH = Math.max(notesH, sigH);
      curY += footerH;
    }

    const totalH = curY + padBottom;

    // ==================== PASS 2: HIGH-DPI RENDER ====================
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(totalH * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.textBaseline = 'middle';

    // Page background
    ctx.fillStyle = theme.pageBg;
    ctx.fillRect(0, 0, W, totalH);

    // Subtle top decorative bar on color themes
    if (theme.topAccent) {
      ctx.fillStyle = theme.topAccent;
      ctx.fillRect(0, 0, W, 6);
    }

    // 2a. Top-Left Administrative School Header (+ optional School Logo)
    if (hasSchoolBlock) {
      const govStr = opts.governingBody.trim().toUpperCase();
      const schStr = opts.schoolName.trim().toUpperCase();

      ctx.font = `700 ${fSchool}px ${fontStack}`;
      const wSch = schStr ? ctx.measureText(schStr).width : 0;
      ctx.font = `500 ${fGov}px ${fontStack}`;
      const wGov = govStr ? ctx.measureText(govStr).width : 0;
      const textStartOffsetX = hasLogo ? (logoSize + 14) : 0;
      const blockW = Math.max(wSch, wGov, (govStr || schStr) ? 240 : 0);
      const centerLeftBlockX = padX + textStartOffsetX + blockW / 2;

      if (hasLogo) {
        const img = opts._logoImage;
        const aspect = img.naturalWidth / img.naturalHeight;
        let dw = logoSize;
        let dh = logoSize;
        if (aspect > 1) dh = logoSize / aspect;
        else if (aspect < 1) dw = logoSize * aspect;
        const lx = padX + (logoSize - dw) / 2;
        const ly = padTop + (Math.max(schoolBlockH - 4, logoSize) - dh) / 2;
        ctx.save();
        drawRoundedRect(ctx, padX, padTop, logoSize, logoSize, 10);
        ctx.clip();
        ctx.drawImage(img, lx, ly, dw, dh);
        ctx.restore();
      }

      const HEADER_TEXT_COLORS = {
        crimson: '#be123c',
        royal: '#1d4ed8',
        indigo: '#4338ca',
        emerald: '#047857',
        amber: '#b45309',
        dark: '#0f172a',
        slate: '#475569',
        white: '#ffffff'
      };
      const resolvedGovColor = (opts.theme !== 'bw-print' && opts.govColorMode && opts.govColorMode !== 'auto' && HEADER_TEXT_COLORS[opts.govColorMode])
        ? HEADER_TEXT_COLORS[opts.govColorMode]
        : theme.govText;
      const resolvedSchoolColor = (opts.theme !== 'bw-print' && opts.schoolColorMode && opts.schoolColorMode !== 'auto' && HEADER_TEXT_COLORS[opts.schoolColorMode])
        ? HEADER_TEXT_COLORS[opts.schoolColorMode]
        : theme.schoolText;
      const resolvedSchoolLine = (opts.theme !== 'bw-print' && opts.schoolColorMode && opts.schoolColorMode !== 'auto' && HEADER_TEXT_COLORS[opts.schoolColorMode])
        ? HEADER_TEXT_COLORS[opts.schoolColorMode]
        : theme.schoolLine;

      let hy = padTop;
      ctx.textAlign = 'center';
      if (govStr) {
        ctx.font = `500 ${fGov}px ${fontStack}`;
        ctx.fillStyle = resolvedGovColor;
        ctx.fillText(govStr, centerLeftBlockX, hy + fGov / 2);
        hy += fGov + 6;
      }
      if (schStr) {
        ctx.font = `800 ${fSchool}px ${fontStack}`;
        ctx.fillStyle = resolvedSchoolColor;
        ctx.fillText(schStr, centerLeftBlockX, hy + fSchool / 2);
        hy += fSchool + 7;

        const lineW = Math.min(blockW * 0.55, 160);
        ctx.strokeStyle = resolvedSchoolLine;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(centerLeftBlockX - lineW / 2, hy);
        ctx.lineTo(centerLeftBlockX + lineW / 2, hy);
        ctx.stroke();
      }
    }

    // 2b. Unified Prominent Main Title (Entire title styled uniformly)
    const TITLE_PALETTES = {
      crimson: { text: '#be123c', grad1: '#991b1b', grad2: '#dc2626', tintBg: '#fff1f2', tintBorder: '#fda4af' },
      royal:   { text: '#1d4ed8', grad1: '#1e3a8a', grad2: '#2563eb', tintBg: '#eff6ff', tintBorder: '#93c5fd' },
      indigo:  { text: '#4338ca', grad1: '#312e81', grad2: '#4f46e5', tintBg: '#eef2ff', tintBorder: '#a5b4fc' },
      emerald: { text: '#047857', grad1: '#065f46', grad2: '#059669', tintBg: '#ecfdf5', tintBorder: '#6ee7b7' },
      dark:    { text: '#0f172a', grad1: '#0f172a', grad2: '#334155', tintBg: '#f8fafc', tintBorder: '#94a3b8' }
    };

    let tPal;
    if (opts.theme === 'bw-print') {
      tPal = { text: '#000000', grad1: '#000000', grad2: '#000000', tintBg: '#ffffff', tintBorder: '#000000' };
    } else if (opts.titleColorMode && opts.titleColorMode !== 'auto' && TITLE_PALETTES[opts.titleColorMode]) {
      tPal = TITLE_PALETTES[opts.titleColorMode];
    } else {
      tPal = {
        text: theme.headerBgGrad || theme.titleText,
        grad1: theme.headerBg,
        grad2: theme.headerBgGrad,
        tintBg: theme.subtitleBg,
        tintBorder: theme.subtitleBorder
      };
    }

    let ty = padTop + schoolBlockH;
    ctx.font = `800 ${fTitle}px ${fontStack}`;
    const fullTitleW = ctx.measureText(fullTitleText).width;
    const titleCenterY = ty + titleBoxH / 2;

    if (opts.theme !== 'bw-print' && opts.titleStyle === 'banner') {
      const boxW = fullTitleW + titleHorizPad * 2;
      const boxX = W / 2 - boxW / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      drawRoundedRect(ctx, boxX, ty, boxW, titleBoxH, 12);
      const tGrad = ctx.createLinearGradient(boxX, ty, boxX + boxW, ty);
      tGrad.addColorStop(0, tPal.grad1);
      tGrad.addColorStop(1, tPal.grad2);
      ctx.fillStyle = tGrad;
      ctx.fill();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.font = `800 ${fTitle}px ${fontStack}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(fullTitleText, W / 2, titleCenterY);
      ty += titleBoxH + titleOrnamentH;
    } else if (opts.theme !== 'bw-print' && opts.titleStyle === 'tinted-box') {
      const boxW = fullTitleW + titleHorizPad * 2;
      const boxX = W / 2 - boxW / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.06)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      drawRoundedRect(ctx, boxX, ty, boxW, titleBoxH, 12);
      ctx.fillStyle = tPal.tintBg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = tPal.tintBorder;
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.font = `800 ${fTitle}px ${fontStack}`;
      ctx.fillStyle = tPal.text;
      ctx.fillText(fullTitleText, W / 2, titleCenterY);
      ty += titleBoxH + titleOrnamentH;
    } else {
      // 'solid-bold': Entire title text large, bold, uniform standout color (no underline)
      ctx.save();
      if (opts.theme !== 'bw-print') {
        ctx.shadowColor = 'rgba(15, 23, 42, 0.1)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
      }
      ctx.textAlign = 'center';
      ctx.font = `800 ${fTitle}px ${fontStack}`;
      ctx.fillStyle = tPal.text;
      ctx.fillText(fullTitleText, W / 2, titleCenterY);
      ctx.restore();

      ty += titleBoxH + titleOrnamentH;
    }

    if (subtitleStr) {
      ctx.font = `600 ${fSubtitle}px ${fontStack}`;
      const subTextW = ctx.measureText(subtitleStr).width;
      const pillW = subTextW + 32;

      ctx.save();
      drawRoundedRect(ctx, W / 2 - pillW / 2, ty, pillW, subtitlePillH, subtitlePillH / 2);
      ctx.fillStyle = theme.subtitleBg;
      ctx.fill();
      ctx.strokeStyle = theme.subtitleBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = theme.subtitleText;
      ctx.fillText(subtitleStr, W / 2, ty + subtitlePillH / 2);
    }

    // 2c. Table Column Header Row
    const grad = ctx.createLinearGradient(padX, tableTopY, padX + contentW, tableTopY);
    grad.addColorStop(0, theme.headerBg);
    grad.addColorStop(1, theme.headerBgGrad);
    ctx.fillStyle = grad;
    ctx.fillRect(padX, tableTopY, contentW, tableHeaderH);

    ctx.fillStyle = theme.headerText;
    ctx.font = `700 ${fColHeader}px ${fontStack}`;
    ctx.textAlign = 'center';

    if (hasMultipleSessions) {
      ctx.fillText('Buổi', padX + sessionColW / 2, tableTopY + tableHeaderH / 2);
    }
    ctx.fillText('Tiết', padX + sessionColW + periodColW / 2, tableTopY + tableHeaderH / 2);

    gridSpec.columns.forEach((col, cIdx) => {
      const cx = padX + sessionColW + periodColW + cIdx * dayColW + dayColW / 2;
      ctx.fillText(col.label, cx, tableTopY + tableHeaderH / 2);
    });

    // Header vertical dividers
    ctx.strokeStyle = opts.theme === 'bw-print' ? theme.strongBorder : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    if (hasMultipleSessions) {
      const x1 = Math.round(padX + sessionColW) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x1, tableTopY);
      ctx.lineTo(x1, tableTopY + tableHeaderH);
      ctx.stroke();
    }
    const xPeriodRight = Math.round(padX + sessionColW + periodColW) + 0.5;
    ctx.beginPath();
    ctx.moveTo(xPeriodRight, tableTopY);
    ctx.lineTo(xPeriodRight, tableTopY + tableHeaderH);
    ctx.stroke();

    for (let c = 1; c < dayCount; c++) {
      const xd = Math.round(padX + sessionColW + periodColW + c * dayColW) + 0.5;
      ctx.beginPath();
      ctx.moveTo(xd, tableTopY);
      ctx.lineTo(xd, tableTopY + tableHeaderH);
      ctx.stroke();
    }

    // 2d. Sessions & Data Cells
    sessionLayouts.forEach((sl, sOrderIdx) => {
      const { sess, spanOf, measuredCells, rowHeights, sessionTotalH, topY } = sl;
      const isAfternoon = sess.key === 'afternoon';

      if (hasMultipleSessions) {
        ctx.fillStyle = isAfternoon ? theme.afternoonSessionBg : theme.morningSessionBg;
        ctx.fillRect(padX, topY, sessionColW, sessionTotalH);

        ctx.fillStyle = isAfternoon ? theme.afternoonSessionText : theme.morningSessionText;
        ctx.font = `800 ${fSession}px ${fontStack}`;
        ctx.textAlign = 'center';

        const chars = Array.from(sess.label);
        const charLineH = Math.round(fSession * 1.48);
        const totalCharsH = chars.length * charLineH;
        let cy = topY + (sessionTotalH - totalCharsH) / 2 + charLineH / 2;
        chars.forEach((ch) => {
          ctx.fillText(ch, padX + sessionColW / 2, cy);
          cy += charLineH;
        });
      }

      const rowTops = [];
      let accY = topY;
      for (let r = 0; r < rowHeights.length; r++) {
        rowTops.push(accY);
        accY += rowHeights[r];
      }

      // Row backgrounds + Period labels
      for (let r = 0; r < sess.rows.length; r++) {
        const ry = rowTops[r];
        const rh = rowHeights[r];
        const rowSpec = sess.rows[r];

        ctx.fillStyle = theme.periodColBg;
        ctx.fillRect(padX + sessionColW, ry, periodColW, rh);

        ctx.fillStyle = r % 2 === 0 ? theme.rowEvenBg : theme.rowOddBg;
        ctx.fillRect(padX + sessionColW + periodColW, ry, contentW - sessionColW - periodColW, rh);

        const px = padX + sessionColW + periodColW / 2;
        ctx.textAlign = 'center';
        if (rowSpec.subLabel) {
          ctx.font = `700 ${fPeriod}px ${fontStack}`;
          ctx.fillStyle = theme.periodColText;
          ctx.fillText(rowSpec.label, px, ry + rh / 2 - 8);
          ctx.font = `400 ${fPeriodSub}px ${fontStack}`;
          ctx.fillStyle = theme.secondaryText;
          ctx.fillText(rowSpec.subLabel, px, ry + rh / 2 + 10);
        } else {
          ctx.font = `700 ${fPeriod}px ${fontStack}`;
          ctx.fillStyle = theme.periodColText;
          ctx.fillText(rowSpec.label, px, ry + rh / 2);
        }
      }

      // Master Data Cells
      for (let r = 0; r < sess.rows.length; r++) {
        for (let c = 0; c < dayCount; c++) {
          const span = spanOf[r][c];
          if (span === 0) continue;

          const cellX = padX + sessionColW + periodColW + c * dayColW;
          const cellY = rowTops[r];
          let cellH = 0;
          for (let k = 0; k < span; k++) cellH += rowHeights[r + k];

          if (span > 1) {
            ctx.fillStyle = r % 2 === 0 ? theme.rowEvenBg : theme.rowOddBg;
            ctx.fillRect(cellX, cellY, dayColW, cellH);
          }

          const mc = measuredCells[r][c];
          if (mc && mc.entryBlocks.length > 0) {
            const firstDisp = mc.entryBlocks[0].disp;
            const firstKey = getEntryColorKey(firstDisp, colorBasis);
            const firstPalette = useMultiColor
              ? getPastelForKey(firstKey, distinctPaletteMap, firstDisp.subjectKey)
              : null;

            const tStyle = opts.templateStyle || 'modern-card';

            // Card container inside occupied cells for instant visual clarity
            if (firstPalette) {
              ctx.save();
              if (tStyle === 'classic-grid') {
                ctx.fillStyle = firstPalette.bg;
                ctx.fillRect(cellX + 1, cellY + 1, dayColW - 2, cellH - 2);
              } else if (tStyle === 'minimal-clean') {
                drawRoundedRect(ctx, cellX + 5, cellY + 4, dayColW - 10, cellH - 8, 10);
                ctx.fillStyle = firstPalette.bg;
                ctx.fill();
              } else if (tStyle === 'pill-badge') {
                drawRoundedRect(ctx, cellX + 4, cellY + 4, dayColW - 8, cellH - 8, 12);
                ctx.fillStyle = firstPalette.bg;
                ctx.fill();
                ctx.strokeStyle = firstPalette.border;
                ctx.lineWidth = 1.5;
                ctx.stroke();
                drawRoundedRect(ctx, cellX + 14, cellY + 4, Math.max(10, dayColW - 28), 3.5, 2);
                ctx.fillStyle = firstPalette.accent;
                ctx.fill();
              } else {
                drawRoundedRect(ctx, cellX + 4, cellY + 4, dayColW - 8, cellH - 8, 7);
                ctx.fillStyle = firstPalette.bg;
                ctx.fill();
                ctx.strokeStyle = firstPalette.border;
                ctx.lineWidth = firstPalette.isDiff ? 1.6 : 1;
                ctx.stroke();

                // Crisp left accent bar (slightly bolder for differing subject in same class)
                drawRoundedRect(
                  ctx,
                  cellX + 4,
                  cellY + 4,
                  firstPalette.isDiff ? 5.5 : 4,
                  cellH - 8,
                  2
                );
                ctx.fillStyle = firstPalette.accent;
                ctx.fill();
              }
              ctx.restore();
            } else if (theme.useSoftCard || tStyle === 'classic-grid' || tStyle === 'minimal-clean' || tStyle === 'pill-badge') {
              ctx.save();
              if (tStyle === 'classic-grid') {
                ctx.fillStyle = theme.cardBg;
                ctx.fillRect(cellX + 1, cellY + 1, dayColW - 2, cellH - 2);
              } else if (tStyle === 'minimal-clean') {
                drawRoundedRect(ctx, cellX + 5, cellY + 4, dayColW - 10, cellH - 8, 10);
                ctx.fillStyle = theme.cardBg;
                ctx.fill();
              } else if (tStyle === 'pill-badge') {
                drawRoundedRect(ctx, cellX + 4, cellY + 4, dayColW - 8, cellH - 8, 12);
                ctx.fillStyle = theme.cardBg;
                ctx.fill();
                ctx.strokeStyle = theme.cardBorder;
                ctx.lineWidth = 1.5;
                ctx.stroke();
                drawRoundedRect(ctx, cellX + 14, cellY + 4, Math.max(10, dayColW - 28), 3.5, 2);
                ctx.fillStyle = theme.cardAccent;
                ctx.fill();
              } else {
                drawRoundedRect(ctx, cellX + 4, cellY + 4, dayColW - 8, cellH - 8, 7);
                ctx.fillStyle = theme.cardBg;
                ctx.fill();
                ctx.strokeStyle = theme.cardBorder;
                ctx.lineWidth = 1;
                ctx.stroke();

                drawRoundedRect(ctx, cellX + 4, cellY + 4, 3.5, cellH - 8, 2);
                ctx.fillStyle = theme.cardAccent;
                ctx.fill();
              }
              ctx.restore();
            }

            if (mc.entries && mc.entries.some((e) => e && e.isVirtual)) {
              ctx.save();
              drawRoundedRect(ctx, cellX + 4, cellY + 4, dayColW - 8, cellH - 8, 7);
              ctx.fillStyle = 'rgba(254, 243, 199, 0.52)';
              ctx.fill();
              ctx.setLineDash([6, 4]);
              ctx.strokeStyle = '#ea580c';
              ctx.lineWidth = 2.2;
              ctx.stroke();
              ctx.setLineDash([]);

              const vTagW = 28;
              const vTagH = 16;
              const vTagX = cellX + dayColW - vTagW - 7;
              const vTagY = cellY + 7;
              drawRoundedRect(ctx, vTagX, vTagY, vTagW, vTagH, 4);
              ctx.fillStyle = '#ea580c';
              ctx.fill();
              ctx.font = `700 10px ${fontStack}`;
              ctx.fillStyle = '#ffffff';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('ẢO', vTagX + vTagW / 2, vTagY + vTagH / 2 + 0.5);
              ctx.restore();
            }

            const totalContentH =
              mc.entryBlocks.reduce((acc, b) => acc + b.blockH, 0) +
              (mc.entryBlocks.length - 1) * 10;
            const hasSingleChangeBadge = mc.entryBlocks.length === 1 && Boolean(mc.entryBlocks[0] && mc.entryBlocks[0].disp && mc.entryBlocks[0].disp.changeBadge);
            const changeBadgeFs = Math.max(11, Math.min(13.5, Math.round(fCellPrimary * 0.52)));
            const changeBadgePillH = Math.round(changeBadgeFs * 1.42);
            const contentTopY = hasSingleChangeBadge ? (cellY + changeBadgePillH + 4) : cellY;
            const contentAvailH = Math.max(totalContentH, (cellY + cellH) - contentTopY);
            let drawY = contentTopY + Math.max(0, (contentAvailH - totalContentH) / 2);
            const centerX = cellX + dayColW / 2 + 1;

            const drawChangeBadgePill = (label, pillTopY, rightOffsetExtra) => {
              const txt = String(label || '').trim();
              if (!txt) return;
              const low = txt.toLowerCase();
              let bg = '#fef3c7';
              let bd = '#f59e0b';
              let fg = '#92400e';
              if (opts.theme === 'bw-print') {
                bg = '#f1f5f9'; bd = '#475569'; fg = '#0f172a';
              } else if (low.includes('thay')) {
                bg = '#fee2e2'; bd = '#ef4444'; fg = '#b91c1c';
              } else if (low.includes('đổi buổi') || low.includes('doi buoi')) {
                bg = '#ede9fe'; bd = '#8b5cf6'; fg = '#5b21b6';
              } else if (low.includes('bù') || low.includes('bu')) {
                bg = '#d1fae5'; bd = '#10b981'; fg = '#065f46';
              }
              const badgeFs = changeBadgeFs;
              ctx.save();
              ctx.font = `700 ${badgeFs}px ${fontStack}`;
              const tw = ctx.measureText(txt).width;
              const pillW = Math.min(dayColW - 8, Math.ceil(tw) + 12);
              const pillH = changeBadgePillH;
              const pillX = cellX + dayColW - pillW - 4 - (rightOffsetExtra || 0);
              const pillY = Math.max(cellY + 3, pillTopY);
              drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 5);
              ctx.fillStyle = bg;
              ctx.fill();
              ctx.strokeStyle = bd;
              ctx.lineWidth = 1.2;
              ctx.stroke();
              ctx.fillStyle = fg;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(txt, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
              ctx.restore();
            };

            mc.entryBlocks.forEach((blk, bIdx) => {
              const blkTopY = drawY;
              const blkKey = getEntryColorKey(blk.disp, colorBasis);
              const pal =
                useMultiColor && mc.entryBlocks.length > 1
                  ? getPastelForKey(blkKey, distinctPaletteMap, blk.disp.subjectKey)
                  : firstPalette;

              const CELL_TEXT_COLORS = {
                dark: '#0f172a',
                slate: '#334155',
                royal: '#1e40af',
                crimson: '#b91c1c',
                indigo: '#4338ca',
                emerald: '#065f46',
                amber: '#92400e',
                white: '#ffffff',
                light: '#cbd5e1'
              };
              const pLineH = Math.round(fCellPrimary * 1.25);
              ctx.font = `700 ${fCellPrimary}px ${fontStack}`;
              ctx.fillStyle = (opts.theme !== 'bw-print' && opts.cellPrimaryColor && opts.cellPrimaryColor !== 'auto' && CELL_TEXT_COLORS[opts.cellPrimaryColor])
                ? CELL_TEXT_COLORS[opts.cellPrimaryColor]
                : (pal ? pal.title : theme.primaryText);
              ctx.textAlign = 'center';
              blk.pLines.forEach((ln) => {
                ctx.fillText(ln, centerX, drawY + pLineH / 2);
                drawY += pLineH;
              });

              if (blk.disp && blk.disp.changeBadge) {
                const pillTop = mc.entryBlocks.length === 1 ? (cellY + 4) : Math.max(cellY + 4, blkTopY - 2);
                const hasVirtTag = Boolean(mc.entries && mc.entries.some((e) => e && e.isVirtual));
                const extraRight = (hasVirtTag && bIdx === 0) ? 34 : 0;
                drawChangeBadgePill(blk.disp.changeBadge, pillTop, extraRight);
              }

              if (blk.sLineObjs && blk.sLineObjs.length > 0) {
                drawY += 3;
                ctx.fillStyle = (opts.theme !== 'bw-print' && opts.cellSecondaryColor && opts.cellSecondaryColor !== 'auto' && CELL_TEXT_COLORS[opts.cellSecondaryColor])
                  ? CELL_TEXT_COLORS[opts.cellSecondaryColor]
                  : (pal ? pal.sub : theme.secondaryText);
                blk.sLineObjs.forEach((obj) => {
                  ctx.font = `500 ${obj.fontSize}px ${fontStack}`;
                  ctx.fillText(obj.text, centerX, drawY + obj.lineH / 2);
                  drawY += obj.lineH;
                });
              }

              if (blk.badgeLines.length > 0) {
                drawY += 5;
                const bLineH = Math.round(fCellBadge * 1.3);
                ctx.font = `600 ${fCellBadge}px ${fontStack}`;
                const maxBw = Math.max(...blk.badgeLines.map((l) => ctx.measureText(l).width));
                const pillW = Math.min(dayColW - 18, maxBw + 14);
                const pillH = blk.badgeLines.length * bLineH + 4;

                ctx.save();
                drawRoundedRect(ctx, centerX - pillW / 2, drawY, pillW, pillH, 4);
                ctx.fillStyle = theme.roomBg;
                ctx.fill();
                ctx.restore();

                ctx.fillStyle = theme.roomText;
                let by = drawY + 2;
                blk.badgeLines.forEach((ln) => {
                  ctx.fillText(ln, centerX, by + bLineH / 2);
                  by += bLineH;
                });
                drawY += pillH;
              }

              if (bIdx < mc.entryBlocks.length - 1) {
                drawY += 5;
                ctx.strokeStyle = theme.gridBorder;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(cellX + 14, Math.round(drawY) + 0.5);
                ctx.lineTo(cellX + dayColW - 14, Math.round(drawY) + 0.5);
                ctx.stroke();
                drawY += 5;
              }
            });
          }
        }
      }

      // Grid Borders
      ctx.strokeStyle = theme.gridBorder;
      ctx.lineWidth = 1;

      for (let r = 1; r < sess.rows.length; r++) {
        const yLine = Math.round(rowTops[r]) + 0.5;
        ctx.beginPath();
        ctx.moveTo(padX + sessionColW, yLine);
        ctx.lineTo(padX + sessionColW + periodColW, yLine);
        ctx.stroke();
      }

      for (let r = 1; r < sess.rows.length; r++) {
        const yLine = Math.round(rowTops[r]) + 0.5;
        for (let c = 0; c < dayCount; c++) {
          if (spanOf[r][c] > 0) {
            const cx1 = padX + sessionColW + periodColW + c * dayColW;
            ctx.beginPath();
            ctx.moveTo(cx1, yLine);
            ctx.lineTo(cx1 + dayColW, yLine);
            ctx.stroke();
          }
        }
      }

      if (hasMultipleSessions) {
        const xs = Math.round(padX + sessionColW) + 0.5;
        ctx.beginPath();
        ctx.moveTo(xs, topY);
        ctx.lineTo(xs, topY + sessionTotalH);
        ctx.stroke();
      }
      const xp = Math.round(padX + sessionColW + periodColW) + 0.5;
      ctx.beginPath();
      ctx.moveTo(xp, topY);
      ctx.lineTo(xp, topY + sessionTotalH);
      ctx.stroke();

      if (opts.templateStyle !== 'minimal-clean') {
        for (let c = 1; c < dayCount; c++) {
          const xd = Math.round(padX + sessionColW + periodColW + c * dayColW) + 0.5;
          ctx.beginPath();
          ctx.moveTo(xd, topY);
          ctx.lineTo(xd, topY + sessionTotalH);
          ctx.stroke();
        }
      }

      if (sOrderIdx < sessionLayouts.length - 1 && lunchStripH > 0) {
        const ly = sl.lunchStripTopY;
        ctx.fillStyle = theme.lunchStripBg;
        ctx.fillRect(padX, ly, contentW, lunchStripH);

        ctx.strokeStyle = theme.strongBorder;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(padX, Math.round(ly) + 0.5);
        ctx.lineTo(padX + contentW, Math.round(ly) + 0.5);
        ctx.moveTo(padX, Math.round(ly + lunchStripH) + 0.5);
        ctx.lineTo(padX + contentW, Math.round(ly + lunchStripH) + 0.5);
        ctx.stroke();

        if (opts.showLunchStrip && lunchStripH >= 20) {
          ctx.font = `700 ${Math.round(11.5 * fs)}px ${fontStack}`;
          ctx.fillStyle = theme.lunchStripText;
          ctx.textAlign = 'center';
          ctx.fillText('—  NGHỈ TRƯA  —', W / 2, ly + lunchStripH / 2);
        }
      }
    });

    // Strong outer table borders
    ctx.strokeStyle = theme.strongBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, Math.round(tableTopY + tableHeaderH) + 0.5);
    ctx.lineTo(padX + contentW, Math.round(tableTopY + tableHeaderH) + 0.5);
    ctx.stroke();

    ctx.lineWidth = 1.8;
    ctx.strokeRect(padX, tableTopY, contentW, tableBottomY - tableTopY);

    // 2e. Statistics Summary Box
    if (opts.showStats) {
      ctx.save();
      drawRoundedRect(ctx, padX, statsBoxTopY, contentW, statsBoxH, 10);
      ctx.fillStyle = theme.statsBg;
      ctx.fill();
      ctx.strokeStyle = theme.statsBorder;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, padX, statsBoxTopY, 6, statsBoxH, 3);
      ctx.fillStyle = theme.statsAccent;
      ctx.fill();
      ctx.restore();

      const sx = padX + 20;
      let sy = statsBoxTopY + 11;
      const mainH = Math.round(fStatsMain * 1.4);

      const st = entityTimetable.stats;
      const roleLabel =
        entityTimetable.targetType === 'class' ? 'Tổng số tiết học trong tuần' : 'Tổng số tiết giảng dạy trong tuần';
      let summaryStr = `${roleLabel}: ${st.totalPeriods} tiết`;
      if (hasMultipleSessions) {
        summaryStr += `   (Buổi sáng: ${st.morningPeriods} tiết  •  Buổi chiều: ${st.afternoonPeriods} tiết)`;
      }

      ctx.textAlign = 'left';
      ctx.font = `700 ${fStatsMain}px ${fontStack}`;
      ctx.fillStyle = theme.statsAccent;
      ctx.fillText(summaryStr, sx, sy + mainH / 2);
      sy += mainH;

      if (breakdownLines.length > 0) {
        sy += 6;
        const subLineH = Math.round(fStatsSub * 1.38);
        ctx.font = `400 ${fStatsSub}px ${fontStack}`;
        ctx.fillStyle = theme.secondaryText;
        breakdownLines.forEach((ln) => {
          ctx.fillText(ln, sx, sy + subLineH / 2);
          sy += subLineH;
        });
      }
    }

    // 2f. Footer (Notes & Signature)
    if (opts.showFooter && (hasNotes || hasSignature)) {
      ctx.fillStyle = theme.footerText;

      if (hasNotes) {
        ctx.textAlign = 'left';
        let ny = footerTopY;
        ctx.font = `700 ${fFooter}px ${fontStack}`;
        ctx.fillText('Ghi chú:', padX, ny + fFooter / 2);
        ny += fFooter + 6;

        const nLineH = Math.round(fFooter * 1.44);
        ctx.font = `400 ${fFooter}px ${fontStack}`;
        noteParagraphLines.forEach((ln) => {
          if (ln) ctx.fillText(ln, padX, ny + nLineH / 2);
          ny += nLineH;
        });
      }

      if (hasSignature) {
        const sigBlockW = Math.floor(contentW * 0.36);
        const sigCenterX = padX + contentW - sigBlockW / 2;
        let gy = footerTopY;
        ctx.textAlign = 'center';

        if (opts.signatureDateLine.trim()) {
          const lh = Math.round(fFooter * 1.42);
          ctx.font = `italic 400 ${fFooter}px ${fontStack}`;
          ctx.fillText(opts.signatureDateLine.trim(), sigCenterX, gy + lh / 2);
          gy += lh;
        }
        if (opts.signatureTitle.trim()) {
          const lh = Math.round(fFooter * 1.45);
          ctx.font = `700 ${fFooter}px ${fontStack}`;
          ctx.fillText(opts.signatureTitle.trim().toUpperCase(), sigCenterX, gy + lh / 2);
          gy += lh;
        }
        gy += 68;
        if (opts.signatureName.trim()) {
          const lh = Math.round(fFooter * 1.42);
          ctx.font = `700 ${fFooter}px ${fontStack}`;
          ctx.fillText(opts.signatureName.trim(), sigCenterX, gy + lh / 2);
        }
      }
    }

    // Lưu tọa độ chuẩn hóa các cột thứ & ô tiết (không vẽ lên canvas gốc để giữ ảnh xuất in luôn sạch)
    try {
      const dayColRects = [];
      for (let c = 0; c < dayCount; c++) {
        dayColRects.push({
          left: padX + sessionColW + periodColW + c * dayColW,
          top: tableTopY,
          width: dayColW,
          height: tableBottomY - tableTopY
        });
      }
      const cellRects = {};
      sessionLayouts.forEach((sl) => {
        const sIdx = gridSpec.sessions.indexOf(sl.sess);
        let accY = sl.topY;
        for (let r = 0; r < sl.rowHeights.length; r++) {
          const rh = sl.rowHeights[r];
          for (let c = 0; c < dayCount; c++) {
            cellRects[`${sIdx}|${r}|${c}`] = {
              left: padX + sessionColW + periodColW + c * dayColW,
              top: accY,
              width: dayColW,
              height: rh
            };
          }
          accY += rh;
        }
      });
      canvas.__tkbLayoutMeta = { width: W, height: totalH, dayColRects, cellRects };
    } catch (_) {}

    return { width: canvas.width, height: canvas.height };
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Không thể xuất dữ liệu ảnh PNG từ Canvas.'));
      }, 'image/png');
    });
  }

  global.CanvasRenderer = {
    THEMES,
    renderTimetableToCanvas,
    canvasToBlob
  };
})(window);
