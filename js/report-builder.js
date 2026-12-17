/**
 * =====================================================================
 * Custom Academic Report Builder & Charts Engine
 * (ศูนย์ออกรายงานสรุปผลเชิงวิชาการ แยก ๒ โรงเรียนคนละรายงาน — ฟอนต์ TH Sarabun)
 * - สร้างแผนภูมิกราฟเชิงวิชาการความละเอียดสูง (PNG Data URI แสดงชัดทั้งเว็บ / PDF / Word)
 * - แยก ๒ โรงเรียนคนละรายงาน: ร.ร.อบจ.สงขลาพิทยานุสรณ์ vs ร.ร.เกาะแต้วพิทยาสรรค์ (เกษตร/ดนตรี)
 * - มีบทสรุปผู้บริหาร, แผนภูมิสถิติ, ตารางเชิงวิเคราะห์ และข้อเสนอแนะเชิงวิชาการ
 * - ส่วนลงนามจัดเว้นวรรคถูกต้องตามมาตรฐานราชการไทย (ผู้รายงาน / ชื่อ-สกุล / ตำแหน่ง)
 * - ผู้อำนวยการค่าตั้งต้น: นายทรงยศ ราญฎร / รักษาการผู้อำนวยการโรงเรียนเกาะแต้วพิทยาสรรค์
 * =====================================================================
 */

let currentReportMode = 'MONTHLY';

/* ================= ACADEMIC SIGNATURE & FORMATTING HELPERS ================= */
function formatThaiFullName(rawName) {
  const clean = String(rawName || '').replace(/[()]/g, '').trim();
  if (!clean) return '.......................................................';
  // เว้นวรรค ๒ เคาะระหว่างชื่อและนามสกุลตามหลักงานสารบรรณไทย
  return clean.replace(/\s+/g, '  ');
}

function getCertifierForSchool(schoolName) {
  const dir = typeof getDirectorSettings === 'function'
    ? getDirectorSettings()
    : { name: 'นายทรงยศ ราญฎร', title: 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์' };
  const isKT = String(schoolName || '').includes('เกาะแต้ว');
  const name = dir.name || 'นายทรงยศ ราญฎร';
  const title = isKT
    ? (dir.title && dir.title.includes('เกาะแต้ว') ? dir.title : 'รักษาการผู้อำนวยการโรงเรียนเกาะแต้วพิทยาสรรค์')
    : (dir.title && !dir.title.includes('เกาะแต้ว') ? dir.title : 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์');
  return { name, title };
}

function formatThaiOfficialRole(rawRole) {
  const clean = String(rawRole || '').trim();
  if (!clean) return '';
  // แบ่งบรรทัดหน้าคำว่า "โรงเรียน" อย่างสวยงามตามหลักหนังสือราชการไทย เพื่อไม่ให้ตัดคำกลางชื่อโรงเรียน
  if (clean.length > 26 && clean.includes('โรงเรียน') && !clean.startsWith('โรงเรียน')) {
    const idx = clean.indexOf('โรงเรียน');
    return `${escapeHtml(clean.slice(0, idx).trim())}<br/>${escapeHtml(clean.slice(idx).trim())}`;
  }
  return escapeHtml(clean);
}

function buildAcademicSignatureBlock({
  reporterLabel = 'ผู้รายงาน',
  reporterName = 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์',
  reporterRole = 'ผู้ช่วยนักพัฒนาการกีฬา',
  certifierLabel = 'ผู้รับรองรายงาน',
  certifierName = 'นายทรงยศ ราญฎร',
  certifierTitle = 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์',
  dateThai = ''
}) {
  // ป้องกันวงเล็บซ้อนกรณีมีชื่อและตำแหน่งรวมกันมา
  let cleanName = String(reporterName || '').trim();
  let cleanRole = String(reporterRole || '').trim();
  const parenMatch = cleanName.match(/^(.+?)\s*\((.+?)\)\s*$/);
  if (parenMatch) {
    cleanName = parenMatch[1].trim();
    if (!cleanRole) cleanRole = parenMatch[2].trim();
  }
  const dText = dateThai || SarabanEngine.formatThaiDate(getTodayStr(), false);
  return `
    <div class="report-sign-row">
      <div class="sign-col">
        <div class="sign-space"></div>
        <table class="sig-align-table">
          <tr>
            <td class="sig-wing-l">ลงชื่อ</td>
            <td class="sig-center-col">..............................................</td>
            <td class="sig-wing-r">${escapeHtml(reporterLabel)}</td>
          </tr>
          <tr>
            <td></td>
            <td class="sig-center-col">(${escapeHtml(formatThaiFullName(cleanName))})</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td class="sig-role-col">${formatThaiOfficialRole(cleanRole || 'ผู้ช่วยนักพัฒนาการกีฬา')}</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td class="sig-date-col">วันที่ ${dText}</td>
            <td></td>
          </tr>
        </table>
      </div>
      <div class="sign-col">
        <div class="sign-space"></div>
        <table class="sig-align-table">
          <tr>
            <td class="sig-wing-l">ลงชื่อ</td>
            <td class="sig-center-col">..............................................</td>
            <td class="sig-wing-r">${escapeHtml(certifierLabel)}</td>
          </tr>
          <tr>
            <td></td>
            <td class="sig-center-col">(${escapeHtml(formatThaiFullName(certifierName))})</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td class="sig-role-col">${formatThaiOfficialRole(certifierTitle)}</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td class="sig-date-col">วันที่ ......... / .................. / ...............</td>
            <td></td>
          </tr>
        </table>
      </div>
    </div>
  `;
}

/* ================= ACADEMIC HIGH-DPI CHART GENERATOR (PNG DATA URI) ================= */
const ReportCharts = (() => {
  const FONT_FAMILY = "'Sarabun', 'TH Sarabun New', sans-serif";

  function makeBarChart({ title, labels = [], values = [], colors = [], unit = '', showPct = false, maxOverride = 0 }) {
    const W = 680, H = 370;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    // พื้นหลังสีขาวบริสุทธิ์สำหรับพิมพ์และส่งออก Word
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // หัวเรื่องแผนภูมิ
    ctx.fillStyle = '#0f2557';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(title || '', W / 2, 34);

    const padL = 62, padR = 26, padT = 62, padB = 76;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const sum = values.reduce((a, b) => a + Number(b || 0), 0);
    const rawMax = Math.max(...values.map(v => Number(v || 0)), 1);
    const maxVal = maxOverride > 0 ? maxOverride : Math.ceil(rawMax * 1.2);

    // เส้นกริดแนวนอน & แกน Y
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.2;
    ctx.fillStyle = '#475569';
    ctx.font = `400 16px ${FONT_FAMILY}`;
    ctx.textAlign = 'right';
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const y = padT + (plotH * i) / steps;
      const tickVal = Math.round(maxVal - (maxVal * i) / steps);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.fillText(SarabanEngine.toThaiDigits(tickVal), padL - 10, y + 5);
    }

    // เส้นแกน X / Y
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(W - padR, padT + plotH);
    ctx.stroke();

    const n = Math.max(labels.length, 1);
    const slotW = plotW / n;
    const barW = Math.min(68, Math.max(24, slotW * 0.54));
    const palette = colors.length ? colors : ['#1e3a8a', '#059669', '#0284c7', '#d97706', '#7c3aed', '#dc2626'];

    labels.forEach((lbl, i) => {
      const val = Number(values[i] || 0);
      const cx = padL + i * slotW + slotW / 2;
      const x = cx - barW / 2;
      const barH = maxVal > 0 ? Math.max((val / maxVal) * plotH, val > 0 ? 4 : 0) : 0;
      const y = padT + plotH - barH;

      ctx.fillStyle = palette[i % palette.length];
      if (barH > 0) {
        if (ctx.roundRect) {
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, [6, 6, 0, 0]);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, barW, barH);
        }
      }

      // ป้ายตัวเลข + ร้อยละบนยอดแท่ง
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 17px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      const pct = sum > 0 ? Math.round((val / sum) * 100) : 0;
      const valText = showPct
        ? `${SarabanEngine.toThaiDigits(val)} (${SarabanEngine.toThaiDigits(pct)}%)`
        : `${SarabanEngine.toThaiDigits(val)}${unit ? ' ' + unit : ''}`;
      ctx.fillText(valText, cx, Math.max(padT - 4, y - 8));

      // ชื่อแกน X (ตัดบรรทัดอัตโนมัติถ้ายาว)
      ctx.fillStyle = '#1e293b';
      ctx.font = `700 16px ${FONT_FAMILY}`;
      const shortLbl = String(lbl || '');
      if (shortLbl.length > 12 && shortLbl.includes(' ')) {
        const parts = shortLbl.split(' ');
        ctx.fillText(parts[0], cx, padT + plotH + 24);
        ctx.fillText(parts.slice(1).join(' '), cx, padT + plotH + 45);
      } else {
        ctx.fillText(shortLbl, cx, padT + plotH + 28);
      }
    });

    return c.toDataURL('image/png');
  }

  function makeDonutChart({ title, items = [], centerUnit = 'รายการ' }) {
    const W = 680, H = 370;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#0f2557';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(title || '', W / 2, 34);

    const total = items.reduce((s, x) => s + Number(x.value || 0), 0);
    const cx = 195, cy = 208, rOuter = 114, rInner = 64;

    if (total <= 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
    } else {
      let startAngle = -Math.PI / 2;
      items.forEach(it => {
        const slice = (Number(it.value || 0) / total) * Math.PI * 2;
        if (slice > 0) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, rOuter, startAngle, startAngle + slice);
          ctx.closePath();
          ctx.fillStyle = it.color || '#1e3a8a';
          ctx.fill();
          startAngle += slice;
        }
      });
    }

    ctx.beginPath();
    ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.fillStyle = '#0f2557';
    ctx.font = `700 32px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(SarabanEngine.toThaiDigits(total), cx, cy + 6);
    ctx.fillStyle = '#475569';
    ctx.font = `700 17px ${FONT_FAMILY}`;
    ctx.fillText(centerUnit, cx, cy + 30);

    // Legend ด้านขวา
    const lx = 345;
    const startY = Math.max(92, cy - (items.length * 46) / 2);
    items.forEach((it, idx) => {
      const ly = startY + idx * 48;
      const pct = total > 0 ? ((Number(it.value || 0) / total) * 100).toFixed(1) : '0.0';
      ctx.fillStyle = it.color || '#1e3a8a';
      ctx.fillRect(lx, ly, 20, 20);
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 18px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.fillText(it.label, lx + 30, ly + 15);
      ctx.fillStyle = '#475569';
      ctx.font = `400 16px ${FONT_FAMILY}`;
      ctx.fillText(`จำนวน ${SarabanEngine.toThaiDigits(it.value || 0)} (ร้อยละ ${SarabanEngine.toThaiDigits(pct)})`, lx + 30, ly + 36);
    });

    return c.toDataURL('image/png');
  }

  function makeLineChart({ title, labels = [], values = [], maxVal = 10, unit = '/๑๐', lineColor = '#1e3a8a' }) {
    const W = 740, H = 330;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#0f2557';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(title || '', W / 2, 34);

    const padL = 64, padR = 44, padT = 62, padB = 64;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    // เส้นกริด
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.2;
    ctx.fillStyle = '#475569';
    ctx.font = `400 16px ${FONT_FAMILY}`;
    ctx.textAlign = 'right';
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH * i) / 5;
      const tv = Math.round(maxVal - (maxVal * i) / 5);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.fillText(SarabanEngine.toThaiDigits(tv), padL - 10, y + 5);
    }

    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(W - padR, padT + plotH);
    ctx.stroke();

    const n = Math.max(labels.length, 1);
    const pts = labels.map((lbl, i) => {
      const val = Number(values[i] || 0);
      const x = n === 1 ? padL + plotW / 2 : padL + (plotW * (i + 0.5)) / n;
      const y = padT + plotH - (Math.min(val, maxVal) / maxVal) * plotH;
      return { x, y, val, lbl };
    });

    // แถบพื้นที่ใต้เส้น
    if (pts.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, padT + plotH);
      pts.forEach(p => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, padT + plotH);
      ctx.closePath();
      ctx.fillStyle = 'rgba(30, 58, 138, 0.10)';
      ctx.fill();

      ctx.beginPath();
      pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    const ptColors = ['#0284c7', '#d97706', '#dc2626', '#059669'];
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = ptColors[i % ptColors.length];
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 18px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${SarabanEngine.toThaiDigits(p.val.toFixed(1))}${unit}`, p.x, p.y - 16);

      ctx.fillStyle = '#1e293b';
      ctx.font = `700 17px ${FONT_FAMILY}`;
      ctx.fillText(p.lbl, p.x, padT + plotH + 30);
    });

    return c.toDataURL('image/png');
  }

  return { makeBarChart, makeDonutChart, makeLineChart };
})();

/* ================= DATE / FILTER HELPERS ================= */
function getMonthDateRange(ymStr) {
  if (!ymStr || !/^\d{4}-\d{2}$/.test(ymStr)) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    ymStr = `${y}-${m}`;
  }
  const [yStr, mStr] = ymStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    ym: ymStr,
    dateFrom: `${yStr}-${mStr}-01`,
    dateTo: `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
    thaiMonthYear: SarabanEngine.formatThaiMonthYear(`${yStr}-${mStr}-01`)
  };
}

function isWithinDateTimeRange(dateStr, timeStr, dFrom, tFrom, dTo, tTo) {
  if (!dateStr) return true;
  const normTime = (timeStr && /^\d{1,2}:\d{2}/.test(String(timeStr)))
    ? String(timeStr).slice(0, 5).padStart(5, '0')
    : '12:00';
  const itemStamp = `${dateStr}T${normTime}`;
  if (dFrom) {
    const startStamp = `${dFrom}T${tFrom || '00:00'}`;
    if (itemStamp < startStamp) return false;
  }
  if (dTo) {
    const endStamp = `${dTo}T${tTo || '23:59'}`;
    if (itemStamp > endStamp) return false;
  }
  return true;
}

function getRecordGroupType(item) {
  if (item.GroupType) return item.GroupType;
  if (item.Grade === 'บุคลากร') return 'บุคลากร';
  return 'นักกีฬา';
}

function getRecordSchool(item) {
  return item.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
}

function filterForCustomReport(list, opts, groupFilterMode, moduleHint = '') {
  return (list || []).filter(item => {
    if (opts.school && opts.school !== 'ALL' && groupFilterMode !== 'NO_SCHOOL') {
      if (getRecordSchool(item) !== opts.school) return false;
    }
    const rawTime = item.Time || (item.TimeRange ? String(item.TimeRange).split('-')[0].trim() : '');
    if (item.Date && !isWithinDateTimeRange(item.Date, rawTime, opts.dateFrom, opts.timeFrom, opts.dateTo, opts.timeTo)) {
      return false;
    }
    if (opts.sport !== 'ALL' && moduleHint !== 'NUTRITION') {
      const spStr = String(item.Sport || '').trim();
      if (!spStr || !spStr.includes(opts.sport)) return false;
    }
    if (opts.competition && moduleHint === 'PSYCHOLOGY') {
      if (String(item.Competition || '').trim() !== opts.competition) return false;
    }
    if (groupFilterMode === 'STUDENTS_ALL') {
      if (getRecordGroupType(item) === 'บุคลากร') return false;
    } else if (groupFilterMode === 'ATHLETES_ONLY') {
      if (getRecordGroupType(item) !== 'นักกีฬา') return false;
    } else if (groupFilterMode === 'TALENT_ONLY') {
      const gt = getRecordGroupType(item);
      if (gt !== 'นักเรียนความสามารถพิเศษ' && item.Sport !== 'เกษตร' && item.Sport !== 'ดนตรี') return false;
    } else if (groupFilterMode === 'STAFF_ONLY') {
      if (getRecordGroupType(item) !== 'บุคลากร') return false;
    }
    return true;
  });
}

function getReportOptions() {
  return {
    mode: currentReportMode,
    monthYm: document.getElementById('repMonthlyPicker')?.value || getTodayStr().slice(0, 7),
    singleCategory: document.getElementById('repSingleCategory')?.value || 'ALL',
    competition: (document.getElementById('repCompetitionSelect')?.value || '').trim(),
    mainTitle: (document.getElementById('repMainTitle')?.value || 'รายงานสรุปผลการดำเนินงานประจำเดือน งานพัฒนาการกีฬา').trim(),
    eventTitle: (document.getElementById('repEventTitle')?.value || '').trim(),
    author: (document.getElementById('repAuthor')?.value || 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์').trim(),
    authorRole: (document.getElementById('repAuthorRole')?.value || 'ผู้ช่วยนักพัฒนาการกีฬา').trim(),
    school: document.getElementById('repSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
    groupMode: document.getElementById('repGroupMode')?.value || 'SEPARATE_ALL',
    dateFrom: document.getElementById('repDateFrom')?.value || '',
    timeFrom: document.getElementById('repTimeFrom')?.value || '00:00',
    dateTo: document.getElementById('repDateTo')?.value || '',
    timeTo: document.getElementById('repTimeTo')?.value || '23:59',
    sport: document.getElementById('repSport')?.value || 'ALL',
    splitBySport: document.getElementById('repSplitBySport')?.checked ?? true,
    incStudents: document.getElementById('repIncStudents')?.checked ?? false,
    incFitness: document.getElementById('repIncFitness')?.checked ?? true,
    incFitdays: document.getElementById('repIncFitdays')?.checked ?? true,
    incPsy: document.getElementById('repIncPsy')?.checked ?? true,
    incInj: document.getElementById('repIncInj')?.checked ?? true,
    incGym: document.getElementById('repIncGym')?.checked ?? true,
    incNut: document.getElementById('repIncNut')?.checked ?? true
  };
}

function renderReportSportQuickBar(schoolName, activeSport = 'ALL') {
  const bar = document.getElementById('reportSportQuickBar');
  if (!bar) return;
  const isKT = String(schoolName || '').includes('เกาะแต้ว');
  const items = isKT
    ? [
      { v: 'ALL', label: '🌟 รวมเกษตร & ดนตรี (แยกกลุ่ม)' },
      { v: 'เกษตร', label: '🌱 ๑. เกษตร' },
      { v: 'ดนตรี', label: '🎵 ๒. ดนตรี' }
    ]
    : [
      { v: 'ALL', label: '🏅 ทุกชนิดกีฬา (แยก ๖ กีฬา)' },
      { v: 'ฟุตบอล', label: '⚽ ฟุตบอล' },
      { v: 'ฟุตซอล', label: '🥅 ฟุตซอล' },
      { v: 'วอลเลย์บอล', label: '🏐 วอลเลย์บอล' },
      { v: 'ปันจักสีลัต', label: '🥋 ปันจักสีลัต' },
      { v: 'กรีฑา', label: '🏃 กรีฑา' },
      { v: 'ตะกร้อ', label: '🟢 ตะกร้อ' }
    ];
  bar.innerHTML = `<span style="font-size:12px;font-weight:700;color:var(--primary);margin-right:2px">🎯 แยกนักเรียนรายกีฬา/ความสามารถ:</span>` + items.map(it => `
    <button type="button" class="pill-tab ${activeSport === it.v ? 'active' : ''}" data-repsport="${escapeHtml(it.v)}" onclick="selectReportSport('${escapeHtml(it.v)}')" style="padding:5px 11px;font-size:12.2px">${it.label}</button>
  `).join('');
}

function selectReportSport(sportVal) {
  const spEl = document.getElementById('repSport');
  if (spEl) spEl.value = sportVal || 'ALL';
  const curSchool = document.getElementById('repSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  renderReportSportQuickBar(curSchool, sportVal || 'ALL');
  renderCustomReport();
}

function onReportCompetitionChange() {
  const compName = (document.getElementById('repCompetitionSelect')?.value || '').trim();
  if (!compName) {
    renderCustomReport();
    return;
  }
  const found = (db.COMPETITIONS || []).find(c => String(c.Name || '').trim() === compName);
  const eventEl = document.getElementById('repEventTitle');
  if (eventEl) {
    const venuePart = found && found.Venue ? ` ณ ${found.Venue}` : '';
    eventEl.value = `${compName}${venuePart}`;
  }
  if (found) {
    if (found.School && found.School !== 'ALL') {
      const scEl = document.getElementById('repSchool');
      if (scEl && scEl.value !== found.School) selectReportSchool(found.School);
    }
    if (found.Sport && found.Sport !== 'ALL') {
      const spEl = document.getElementById('repSport');
      if (spEl && Array.from(spEl.options).some(o => o.value === found.Sport)) {
        spEl.value = found.Sport;
        renderReportSportQuickBar(document.getElementById('repSchool')?.value, found.Sport);
      }
    }
    if (found.DateFrom && document.getElementById('repDateFrom')) document.getElementById('repDateFrom').value = found.DateFrom;
    if (found.DateTo && document.getElementById('repDateTo')) document.getElementById('repDateTo').value = found.DateTo;
  }
  renderCustomReport();
}

/** สลับรายงานแยกระหว่าง ๒ โรงเรียนคนละฉบับอย่างชัดเจน */
function selectReportSchool(schoolName) {
  const sc = schoolName === 'โรงเรียนเกาะแต้วพิทยาสรรค์'
    ? 'โรงเรียนเกาะแต้วพิทยาสรรค์'
    : 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  const isKT = sc === 'โรงเรียนเกาะแต้วพิทยาสรรค์';

  const sel = document.getElementById('repSchool');
  if (sel) sel.value = sc;

  document.querySelectorAll('#reportSchoolSwitchBar [data-repschool]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-repschool') === sc);
  });

  const spEl = document.getElementById('repSport');
  if (spEl) {
    if (isKT) {
      spEl.innerHTML = `
        <option value="ALL">ทุกความสามารถ (เกษตร &amp; ดนตรี)</option>
        <option value="เกษตร">๑. เกษตร</option>
        <option value="ดนตรี">๒. ดนตรี</option>
      `;
    } else {
      spEl.innerHTML = `
        <option value="ALL">ทุกชนิดกีฬา (๖ ชนิดกีฬา)</option>
        <option value="ฟุตบอล">ฟุตบอล</option>
        <option value="ฟุตซอล">ฟุตซอล</option>
        <option value="วอลเลย์บอล">วอลเลย์บอล</option>
        <option value="ปันจักสีลัต">ปันจักสีลัต</option>
        <option value="กรีฑา">กรีฑา</option>
        <option value="ตะกร้อ">ตะกร้อ</option>
        <option value="ออกกำลังกายทั่วไป">ออกกำลังกายทั่วไป</option>
      `;
    }
    spEl.value = 'ALL';
  }

  const yr = SarabanEngine.getCurrentThaiYear();
  const ymInfo = getMonthDateRange(document.getElementById('repMonthlyPicker')?.value || getTodayStr().slice(0, 7));
  const titleEl = document.getElementById('repMainTitle');
  const eventEl = document.getElementById('repEventTitle');
  const groupEl = document.getElementById('repGroupMode');
  const incStuEl = document.getElementById('repIncStudents');

  if (isKT) {
    if (titleEl) {
      titleEl.value = currentReportMode === 'MONTHLY'
        ? `รายงานผลการดำเนินงานเชิงวิชาการ ประจำเดือน${ymInfo.thaiMonthYear} — โรงเรียนเกาะแต้วพิทยาสรรค์`
        : 'รายงานสรุปผลการพัฒนาศักยภาพนักเรียน (ด้านเกษตร และด้านดนตรี) — โรงเรียนเกาะแต้วพิทยาสรรค์';
    }
    if (eventEl) eventEl.value = `โรงเรียนเกาะแต้วพิทยาสรรค์ (ความสามารถพิเศษด้านเกษตร และด้านดนตรี) ประจำปีการศึกษา ${yr}`;
    if (groupEl) groupEl.value = 'นักเรียนทั้งหมด';
    if (incStuEl) incStuEl.checked = true;
  } else {
    if (titleEl) {
      titleEl.value = currentReportMode === 'MONTHLY'
        ? `รายงานผลการดำเนินงานเชิงวิชาการ ประจำเดือน${ymInfo.thaiMonthYear} — โรงเรียนอบจ.สงขลาพิทยานุสรณ์`
        : 'รายงานสรุปผลการดำเนินงานด้านวิทยาศาสตร์การกีฬา — โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
    }
    if (eventEl) eventEl.value = `งานพัฒนาการกีฬา (ฝ่ายกีฬา) กลุ่มบริหารงานวิชาการ โรงเรียนอบจ.สงขลาพิทยานุสรณ์ ประจำปีการศึกษา ${yr}`;
    if (groupEl) groupEl.value = 'SEPARATE_ALL';
  }

  updateMonthlySubmissionBadge();
  renderReportSportQuickBar(sc, 'ALL');
  renderCustomReport();
}

function setReportMode(mode, btnEl) {
  currentReportMode = mode;
  document.querySelectorAll('#sec-reports .pill-tab[data-repmode]').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  const mBox = document.getElementById('repMonthlyBox');
  const cBox = document.getElementById('repCategoryBox');
  if (mBox) mBox.style.display = mode === 'MONTHLY' ? 'block' : 'none';
  if (cBox) cBox.style.display = mode === 'CATEGORY' ? 'block' : 'none';

  if (mode === 'MONTHLY') {
    applyMonthlyReportPeriod();
  } else if (mode === 'CATEGORY') {
    applySingleCategorySelection();
  } else {
    renderCustomReport();
  }
}

function applyMonthlyReportPeriod() {
  const picker = document.getElementById('repMonthlyPicker');
  if (picker && !picker.value) picker.value = getTodayStr().slice(0, 7);
  const info = getMonthDateRange(picker?.value);
  if (document.getElementById('repDateFrom')) document.getElementById('repDateFrom').value = info.dateFrom;
  if (document.getElementById('repDateTo')) document.getElementById('repDateTo').value = info.dateTo;
  if (document.getElementById('repTimeFrom')) document.getElementById('repTimeFrom').value = '00:00';
  if (document.getElementById('repTimeTo')) document.getElementById('repTimeTo').value = '23:59';

  const titleEl = document.getElementById('repMainTitle');
  const curSchool = document.getElementById('repSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  if (titleEl && currentReportMode === 'MONTHLY') {
    titleEl.value = `รายงานผลการดำเนินงานเชิงวิชาการ ประจำเดือน${info.thaiMonthYear} — ${curSchool}`;
  }
  updateMonthlySubmissionBadge();
  renderReportSportQuickBar(curSchool, document.getElementById('repSport')?.value || 'ALL');
  renderCustomReport();
}

function applySingleCategorySelection() {
  const cat = document.getElementById('repSingleCategory')?.value || 'ALL';
  const curSchool = document.getElementById('repSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  const mapChecks = {
    repIncStudents: cat === 'ALL' || cat === 'STUDENTS',
    repIncFitness: cat === 'ALL' || cat === 'FITNESS',
    repIncFitdays: cat === 'ALL' || cat === 'FITDAYS',
    repIncPsy: cat === 'ALL' || cat === 'PSYCHOLOGY',
    repIncInj: cat === 'ALL' || cat === 'INJURIES',
    repIncGym: cat === 'ALL' || cat === 'GYM',
    repIncNut: cat === 'ALL' || cat === 'NUTRITION'
  };
  Object.entries(mapChecks).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.checked = val;
  });

  const titles = {
    ALL: `รายงานผลการดำเนินงานเชิงวิชาการทุกหมวดหมู่ — ${curSchool}`,
    STUDENTS: `รายงานทะเบียนนักเรียนและศักยภาพผู้เรียน — ${curSchool}`,
    FITNESS: `รายงานผลการทดสอบสมรรถภาพทางกายตามเกณฑ์กรมพลศึกษา (DPE) — ${curSchool}`,
    FITDAYS: `รายงานผลการตรวจวิเคราะห์องค์ประกอบร่างกาย (Fitdays) — ${curSchool}`,
    PSYCHOLOGY: `รายงานผลการประเมินจิตวิทยาการกีฬาและรายการแข่งขัน — ${curSchool}`,
    INJURIES: `รายงานเฝ้าระวังการบาดเจ็บและการฟื้นฟูคืนสู่สนาม (RTP) — ${curSchool}`,
    GYM: `รายงานผลการใช้ห้องฟิตเนส การดูแลความสะอาด และการตรวจเช็กเครื่อง (PM) — ${curSchool}`,
    NUTRITION: `รายงานผลการวิเคราะห์โภชนาการนักกีฬาตามหลักกรมอนามัย — ${curSchool}`
  };
  const titleEl = document.getElementById('repMainTitle');
  if (titleEl) titleEl.value = titles[cat] || titles.ALL;
  renderCustomReport();
}

function updateMonthlySubmissionBadge() {
  const badgeEl = document.getElementById('monthlySubmissionBadge');
  if (!badgeEl) return;
  const ym = document.getElementById('repMonthlyPicker')?.value || getTodayStr().slice(0, 7);
  const school = document.getElementById('repSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  const shortSc = school.includes('เกาะแต้ว') ? 'ร.ร.เกาะแต้วฯ' : 'ร.ร.อบจ.สงขลาฯ';
  const info = getMonthDateRange(ym);
  const existing = (db.MONTHLY_REPORTS || []).find(r => r.MonthKey === ym && r.School === school);
  if (existing) {
    badgeEl.innerHTML = `<span class="badge badge-green">✅ ส่งรายงาน ${shortSc} เดือน${escapeHtml(info.thaiMonthYear)} แล้ว</span> <small>(${escapeHtml(existing.SubmittedAt)})</small>`;
  } else {
    badgeEl.innerHTML = `<span class="badge badge-yellow">⏳ รอส่งรายงาน ${shortSc} เดือน${escapeHtml(info.thaiMonthYear)}</span> <small>(แยกส่งโรงเรียนละ ๑ ฉบับ/เดือน)</small>`;
  }
}

function recordMonthlySubmission() {
  const opts = getReportOptions();
  const info = getMonthDateRange(opts.monthYm);
  const existing = (db.MONTHLY_REPORTS || []).find(r => r.MonthKey === info.ym && r.School === opts.school);
  const authorDisplay = opts.authorRole ? `${opts.author} (${opts.authorRole})` : opts.author;
  if (existing) {
    if (!confirm(`เดือน${info.thaiMonthYear} (${opts.school}) มีบันทึกส่งรายงานประจำเดือนไว้แล้ว — ต้องการอัปเดตบันทึกการส่งใหม่หรือไม่?`)) {
      return;
    }
    updateItem('MONTHLY_REPORTS', {
      ID: existing.ID,
      MonthLabel: info.thaiMonthYear,
      School: opts.school,
      Title: opts.mainTitle,
      Period: `${info.dateFrom} ถึง ${info.dateTo}`,
      Author: authorDisplay,
      SubmittedAt: getTodayStr()
    });
  } else {
    persistRecord('MONTHLY_REPORTS', {
      MonthKey: info.ym,
      MonthLabel: info.thaiMonthYear,
      School: opts.school,
      Title: opts.mainTitle,
      Period: `${info.dateFrom} ถึง ${info.dateTo}`,
      Author: authorDisplay,
      SubmittedAt: getTodayStr()
    });
  }
  updateMonthlySubmissionBadge();
  renderMonthlyReportsTable();
}

function renderMonthlyReportsTable() {
  const tbody = document.getElementById('monthlyReportsTableBody');
  if (!tbody) return;
  const list = db.MONTHLY_REPORTS || [];
  tbody.innerHTML = list.length ? list.map(r => `
    <tr>
      <td><strong>${escapeHtml(r.MonthLabel || r.MonthKey)}</strong></td>
      <td>${schoolBadgeHtml(r.School)}</td>
      <td style="white-space:normal;min-width:200px">${escapeHtml(r.Title)}</td>
      <td>${escapeHtml(r.Period || '-')}</td>
      <td>${escapeHtml(r.Author || '-')}</td>
      <td><span class="badge badge-green">ส่งแล้ว (${escapeHtml(r.SubmittedAt)})</span></td>
      <td class="admin-only"><div class="action-btns">
        <button class="btn btn-outline btn-sm" onclick="loadMonthlyReportFromLog('${escapeHtml(r.MonthKey)}','${escapeHtml(r.School || '')}')">เปิดดู</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('MONTHLY_REPORTS','${escapeHtml(r.ID)}')">ลบ</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="7" class="empty-state">ยังไม่มีประวัติการบันทึกส่งรายงานประจำเดือน — กดปุ่ม "✅ บันทึกยืนยันการส่งรายงานประจำเดือนนี้" ด้านบน</td></tr>`;
}

function loadMonthlyReportFromLog(ym, school) {
  const picker = document.getElementById('repMonthlyPicker');
  if (picker && ym) picker.value = ym;
  if (school) selectReportSchool(school);
  setReportMode('MONTHLY', document.querySelector('#sec-reports .pill-tab[data-repmode="MONTHLY"]'));
  document.getElementById('customReportPaper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function formatReportPeriodThai(opts) {
  const fDate = opts.dateFrom ? SarabanEngine.formatThaiDate(opts.dateFrom, false) : 'ทั้งหมด';
  const tDate = opts.dateTo ? SarabanEngine.formatThaiDate(opts.dateTo, false) : 'ปัจจุบัน';
  if (!opts.dateFrom && !opts.dateTo) {
    return `ข้อมูลทั้งหมดในระบบ (ช่วงเวลา ${SarabanEngine.toThaiDigits(opts.timeFrom)} – ${SarabanEngine.toThaiDigits(opts.timeTo)} น.)`;
  }
  if (opts.dateFrom === opts.dateTo) {
    return `วันที่ ${fDate} เวลา ${SarabanEngine.toThaiDigits(opts.timeFrom)} – ${SarabanEngine.toThaiDigits(opts.timeTo)} น.`;
  }
  return `ตั้งแต่วันที่ ${fDate} ถึงวันที่ ${tDate} (เวลา ${SarabanEngine.toThaiDigits(opts.timeFrom)} – ${SarabanEngine.toThaiDigits(opts.timeTo)} น.)`;
}

/* ================= ACADEMIC CHARTS & ANALYSIS BUILDERS ================= */
function buildAcademicChartsSection(opts, schoolStudents, allFit, allPsy, allGym) {
  const isKT = opts.school === 'โรงเรียนเกาะแต้วพิทยาสรรค์';
  const hasSingleSport = opts.sport && opts.sport !== 'ALL';
  let chart1Img = '', chart1Cap = '', chart2Img = '', chart2Cap = '';

  if (hasSingleSport) {
    // เมื่อเลือกเจาะจงเฉพาะชนิดกีฬา / เกษตร / ดนตรี — สร้างกราฟเฉพาะด้านนั้น
    const dpeCats = ['ดีมาก', 'ดี', 'ปานกลาง', 'ต้องพัฒนา'];
    const dpeVals = dpeCats.map(cat => allFit.filter(x => x.DPERating === cat).length);
    chart1Img = ReportCharts.makeDonutChart({
      title: `สัดส่วนสมรรถภาพ DPE — ${opts.sport}`,
      items: [
        { label: 'ระดับดีมาก', value: dpeVals[0], color: '#059669' },
        { label: 'ระดับดี', value: dpeVals[1], color: '#2563eb' },
        { label: 'ระดับปานกลาง', value: dpeVals[2], color: '#f59e0b' },
        { label: 'ระดับต้องพัฒนา', value: dpeVals[3], color: '#dc2626' }
      ],
      centerUnit: 'รายการ'
    });
    chart1Cap = `แผนภูมิที่ ๑ สัดส่วนระดับสมรรถภาพทางกายตามเกณฑ์กรมพลศึกษา เฉพาะนักเรียนด้าน${opts.sport}`;

    const gradeCounts = GRADES_LIST.map(g => schoolStudents.filter(a => a.Grade === g).length);
    chart2Img = ReportCharts.makeBarChart({
      title: `จำนวนนักเรียนด้าน${opts.sport} แยกตามระดับชั้น`,
      labels: GRADES_LIST.map(g => SarabanEngine.toThaiDigits(g)),
      values: gradeCounts,
      colors: ['#1e3a8a', '#2563eb', '#0284c7', '#059669', '#7c3aed', '#d97706'],
      showPct: true
    });
    chart2Cap = `แผนภูมิที่ ๒ การกระจายจำนวนและร้อยละนักเรียนด้าน${opts.sport} จำแนกตามระดับชั้นมัธยมศึกษาปีที่ ๑–๖`;
  } else if (isKT) {
    const agriCnt = schoolStudents.filter(a => a.Sport === 'เกษตร').length;
    const musicCnt = schoolStudents.filter(a => a.Sport === 'ดนตรี').length;
    const otherCnt = Math.max(0, schoolStudents.length - agriCnt - musicCnt);
    chart1Img = ReportCharts.makeDonutChart({
      title: 'สัดส่วนนักเรียนความสามารถพิเศษ ร.ร.เกาะแต้วพิทยาสรรค์',
      items: [
        { label: '๑. ด้านเกษตร', value: agriCnt, color: '#059669' },
        { label: '๒. ด้านดนตรี', value: musicCnt, color: '#7c3aed' },
        ...(otherCnt > 0 ? [{ label: 'นักเรียนทั่วไป', value: otherCnt, color: '#64748b' }] : [])
      ],
      centerUnit: 'คน'
    });
    chart1Cap = 'แผนภูมิที่ ๑ สัดส่วนจำนวนและร้อยละนักเรียนความสามารถพิเศษด้านเกษตร และด้านดนตรี โรงเรียนเกาะแต้วพิทยาสรรค์';

    const gradeCounts = GRADES_LIST.map(g => schoolStudents.filter(a => a.Grade === g).length);
    chart2Img = ReportCharts.makeBarChart({
      title: 'การกระจายนักเรียน ร.ร.เกาะแต้วฯ แยกตามระดับชั้น',
      labels: GRADES_LIST.map(g => SarabanEngine.toThaiDigits(g)),
      values: gradeCounts,
      colors: ['#059669', '#10b981', '#0284c7', '#1e3a8a', '#7c3aed', '#d97706'],
      showPct: true
    });
    chart2Cap = 'แผนภูมิที่ ๒ จำนวนและร้อยละนักเรียนโรงเรียนเกาะแต้วพิทยาสรรค์ แยกตามระดับชั้นมัธยมศึกษาปีที่ ๑–๖';
  } else {
    const dpeCats = ['ดีมาก', 'ดี', 'ปานกลาง', 'ต้องพัฒนา'];
    const dpeVals = dpeCats.map(cat => allFit.filter(x => x.DPERating === cat).length);
    chart1Img = ReportCharts.makeDonutChart({
      title: 'สัดส่วนระดับสมรรถภาพทางกายตามเกณฑ์กรมพลศึกษา (DPE)',
      items: [
        { label: 'ระดับดีมาก', value: dpeVals[0], color: '#059669' },
        { label: 'ระดับดี', value: dpeVals[1], color: '#2563eb' },
        { label: 'ระดับปานกลาง', value: dpeVals[2], color: '#f59e0b' },
        { label: 'ระดับต้องพัฒนา', value: dpeVals[3], color: '#dc2626' }
      ],
      centerUnit: 'รายการ'
    });
    chart1Cap = 'แผนภูมิที่ ๑ สัดส่วนผลการประเมินสมรรถภาพทางกายตามเกณฑ์มาตรฐานกรมพลศึกษา (DPE)';

    const sportCounts = SPORTS_LIST.map(sp =>
      allFit.filter(x => x.Sport === sp).length +
      allPsy.filter(x => x.Sport === sp).length
    );
    const hasActivity = sportCounts.some(v => v > 0);
    const barVals = hasActivity
      ? sportCounts
      : SPORTS_LIST.map(sp => schoolStudents.filter(a => a.Sport === sp).length);
    chart2Img = ReportCharts.makeBarChart({
      title: hasActivity ? 'ปริมาณการประเมินแยกตาม ๖ ชนิดกีฬา' : 'จำนวนนักกีฬาแยกตาม ๖ ชนิดกีฬา',
      labels: SPORTS_LIST,
      values: barVals,
      colors: ['#1e3a8a', '#2563eb', '#059669', '#d97706', '#7c3aed', '#0284c7'],
      showPct: true
    });
    chart2Cap = hasActivity
      ? 'แผนภูมิที่ ๒ การเปรียบเทียบปริมาณการทดสอบสมรรถภาพและประเมินจิตวิทยาแยกตาม ๖ ชนิดกีฬา'
      : 'แผนภูมิที่ ๒ จำนวนและร้อยละนักกีฬาโรงเรียนอบจ.สงขลาพิทยานุสรณ์ แยกตาม ๖ ชนิดกีฬา';
  }

  return `
    <div class="report-section-title">ส่วนที่ ๒ : แผนภูมิแสดงผลการวิเคราะห์ข้อมูลเชิงวิชาการ</div>
    <div class="report-charts-grid">
      <figure class="report-chart-fig">
        <img src="${chart1Img}" alt="${escapeHtml(chart1Cap)}" />
        <figcaption>${escapeHtml(chart1Cap)}</figcaption>
      </figure>
      <figure class="report-chart-fig">
        <img src="${chart2Img}" alt="${escapeHtml(chart2Cap)}" />
        <figcaption>${escapeHtml(chart2Cap)}</figcaption>
      </figure>
    </div>
  `;
}

function buildAcademicExecutiveAndDiscussion(opts, metrics) {
  const isKT = opts.school === 'โรงเรียนเกาะแต้วพิทยาสรรค์';
  const periodText = formatReportPeriodThai(opts);

  const execHtml = `
    <div class="report-section-title">ส่วนที่ ๑ : บทสรุปผู้บริหารและขอบเขตการรายงานเชิงวิชาการ</div>
    <div class="academic-box">
      <p>รายงานฉบับนี้จัดทำขึ้นเพื่อประมวลผล วิเคราะห์ และสังเคราะห์ผลการดำเนินงานด้านการพัฒนาศักยภาพผู้เรียนของ<strong>${escapeHtml(opts.school)}</strong> ${isKT ? '(มุ่งเน้นความสามารถพิเศษด้านเกษตร และด้านดนตรี)' : '(มุ่งเน้นวิทยาศาสตร์การกีฬา ๖ ชนิดกีฬา สมรรถภาพทางกาย และสุขภาวะบุคลากร)'} ในรอบระยะเวลาข้อมูล<strong>${escapeHtml(periodText)}</strong> โดยใช้กรอบการประเมินมาตรฐานกรมพลศึกษา (DPE) เกณฑ์โภชนาการกรมอนามัย (๒:๑:๑ และ ๖:๖:๑) มาตราส่วนความเหนื่อยล้า Borg CR-10 RPE และการบำรุงรักษาห้องออกกำลังกายเชิงป้องกัน (PM)</p>
      <p>จากการวิเคราะห์ฐานข้อมูลพบว่า มีผู้เรียนในขอบเขตการรายงานจำนวน <strong>${SarabanEngine.toThaiDigits(metrics.studentCount)} คน</strong>${isKT ? ` (จำแนกเป็นด้านเกษตร ${SarabanEngine.toThaiDigits(metrics.agriCount)} คน ร้อยละ ${SarabanEngine.toThaiDigits(metrics.agriPct)} และด้านดนตรี ${SarabanEngine.toThaiDigits(metrics.musicCount)} คน ร้อยละ ${SarabanEngine.toThaiDigits(metrics.musicPct)})` : ` ผ่านการทดสอบสมรรถภาพทางกาย DPE จำนวน ${SarabanEngine.toThaiDigits(metrics.fitCount)} รายการ อยู่ในเกณฑ์ดีถึงดีมากคิดเป็นร้อยละ ${SarabanEngine.toThaiDigits(metrics.goodPct)}`} มีค่าเฉลี่ยระดับความเหนื่อยล้า (RPE) อยู่ที่ <strong>${SarabanEngine.toThaiDigits(metrics.avgRpe)} จาก ๑๐ คะแนน</strong> อยู่ระหว่างติดตามฟื้นฟูการบาดเจ็บ (RTP) จำนวน <strong>${SarabanEngine.toThaiDigits(metrics.activeInj)} ราย</strong> และมีสถิติการเข้าใช้ห้องฟิตเนสรวม <strong>${SarabanEngine.toThaiDigits(metrics.gymUsers)} คน</strong> (ดูแลความสะอาดเรียบร้อย ${SarabanEngine.toThaiDigits(metrics.cleanPct)}% และเครื่องพร้อมใช้งาน ${SarabanEngine.toThaiDigits(metrics.pmPct)}%)</p>
    </div>
  `;

  const recommendations = [];
  if (isKT) {
    recommendations.push(`ส่งเสริมการจัดกิจกรรมพัฒนาทักษะเฉพาะทางด้านเกษตร (${SarabanEngine.toThaiDigits(metrics.agriCount)} คน) และด้านดนตรี (${SarabanEngine.toThaiDigits(metrics.musicCount)} คน) ควบคู่การทดสอบสมรรถภาพพื้นฐานภาคเรียนละ ๒ ครั้ง เพื่อความแข็งแรงสมบูรณ์รอบด้าน`);
    recommendations.push(`เปิดโอกาสให้นักเรียนโรงเรียนเกาะแต้วพิทยาสรรค์เข้าใช้ห้องออกกำลังกายและระบบติดตามสุขภาพ Fitdays ตามตารางนัดหมายเพื่อส่งเสริมสุขภาวะที่ดี`);
  } else {
    if (metrics.fitCount > 0 && metrics.goodPct >= 80) {
      recommendations.push(`ผลการทดสอบสมรรถภาพทางกายส่วนใหญ่อยู่ในเกณฑ์ดีถึงดีมาก (ร้อยละ ${SarabanEngine.toThaiDigits(metrics.goodPct)}) ควรคงโปรแกรมฝึกซ้อมหลักและยกระดับความแข็งแรงเฉพาะชนิดกีฬาเพื่อรองรับการแข่งขันระดับภูมิภาค`);
    } else {
      recommendations.push(`ควรจัดโปรแกรมเสริมสร้างสมรรถภาพทางกายรายบุคคลสำหรับกลุ่มที่อยู่ในระดับปานกลางและต้องพัฒนา โดยติดตามเปรียบเทียบผลย้อนหลัง ๓ ปีการศึกษาอย่างต่อเนื่อง`);
    }
  }
  if (Number(metrics.avgRpe) >= 7.5) {
    recommendations.push(`ค่าเฉลี่ยความเหนื่อยล้า (RPE = ${SarabanEngine.toThaiDigits(metrics.avgRpe)}/๑๐) อยู่ในระดับสูง ควรจัดวันฟื้นฟูร่างกาย (Active Recovery) ควบคุมชั่วโมงการนอนหลับ ๘–๑๐ ชั่วโมง/คืน และเสริมโภชนาการหลังซ้อม`);
  } else {
    recommendations.push(`ระดับความเหนื่อยล้าเฉลี่ย (RPE = ${SarabanEngine.toThaiDigits(metrics.avgRpe)}/๑๐) อยู่ในช่วงเหมาะสมต่อการพัฒนาสมรรถภาพ ควรบันทึกประเมินก่อน–ระหว่าง–หลังการแข่งขันครบทุกรายการ`);
  }
  if (metrics.activeInj > 0) {
    recommendations.push(`ติดตามอาการผู้บาดเจ็บที่อยู่ระหว่างฟื้นฟู (${SarabanEngine.toThaiDigits(metrics.activeInj)} ราย) อย่างใกล้ชิดตามขั้นตอน Return to Play ๔ ระยะ โดยไม่เร่งรัดคืนสู่สนามก่อนผ่านเกณฑ์ความพร้อม`);
  }
  recommendations.push(`รักษามาตรฐานการลงชื่อเข้าใช้ห้องฟิตเนสรายวัน การทำความสะอาดฆ่าเชื้ออุปกรณ์หลังใช้งาน และการตรวจเช็กเครื่องเชิงป้องกัน (PM) ทุกสัปดาห์เพื่อความปลอดภัยสูงสุด`);

  const discussionHtml = `
    <div class="report-section-title">ส่วนที่ ๔ : การอภิปรายผลและข้อเสนอแนะเชิงวิชาการ</div>
    <div class="academic-box">
      <strong>ข้อเสนอแนะเชิงนโยบายและแนวทางพัฒนาต่อยอด:</strong>
      <ul>
        ${recommendations.map(r => `<li>${r}</li>`).join('')}
      </ul>
    </div>
  `;

  return { execHtml, discussionHtml };
}

function buildStudentsReportBlock(opts) {
  const isKT = opts.school === 'โรงเรียนเกาะแต้วพิทยาสรรค์';
  const students = (db.ATHLETES || []).filter(a => {
    if (opts.school !== 'ALL' && getRecordSchool(a) !== opts.school) return false;
    if (opts.sport !== 'ALL') {
      const sp = String(a.Sport || '').trim();
      if (!sp || !sp.includes(opts.sport)) return false;
    }
    if (opts.groupMode === 'นักกีฬา' && getRecordGroupType(a) !== 'นักกีฬา') return false;
    if (opts.groupMode === 'นักเรียนความสามารถพิเศษ' && getRecordGroupType(a) !== 'นักเรียนความสามารถพิเศษ') return false;
    return true;
  });
  const athCnt = students.filter(a => getRecordGroupType(a) === 'นักกีฬา').length;
  const genCnt = students.filter(a => getRecordGroupType(a) === 'นักเรียนทั่วไป').length;
  const agriCnt = students.filter(a => a.Sport === 'เกษตร').length;
  const musicCnt = students.filter(a => a.Sport === 'ดนตรี').length;
  const sportSuffix = opts.sport !== 'ALL'
    ? `(เฉพาะด้าน${opts.sport})`
    : (isKT ? '(แยกตามด้านเกษตร และด้านดนตรี)' : '(แยกตามชนิดกีฬา ๖ ชนิดกีฬา)');

  let html = `
    <div class="report-section-title">ทะเบียนนักเรียน — ${escapeHtml(opts.school)} ${escapeHtml(sportSuffix)}</div>
    <div class="report-kpi-row">
      <div class="report-kpi-box"><div class="rk-label">นักเรียนทั้งหมดในฉบับนี้</div><div class="rk-val">${SarabanEngine.toThaiDigits(students.length)} คน</div></div>
      ${isKT ? `
        <div class="report-kpi-box"><div class="rk-label">๑. ความสามารถด้านเกษตร</div><div class="rk-val" style="color:#059669">${SarabanEngine.toThaiDigits(agriCnt)} คน</div></div>
        <div class="report-kpi-box"><div class="rk-label">๒. ความสามารถด้านดนตรี</div><div class="rk-val" style="color:#7c3aed">${SarabanEngine.toThaiDigits(musicCnt)} คน</div></div>
        <div class="report-kpi-box"><div class="rk-label">นักเรียนทั่วไป</div><div class="rk-val">${SarabanEngine.toThaiDigits(genCnt)} คน</div></div>
      ` : `
        <div class="report-kpi-box"><div class="rk-label">นักกีฬาโรงเรียน (๖ กีฬา)</div><div class="rk-val" style="color:#1e40af">${SarabanEngine.toThaiDigits(athCnt)} คน</div></div>
        <div class="report-kpi-box"><div class="rk-label">นักเรียนทั่วไป</div><div class="rk-val" style="color:#0369a1">${SarabanEngine.toThaiDigits(genCnt)} คน</div></div>
        <div class="report-kpi-box"><div class="rk-label">บุคลากรสถานศึกษา</div><div class="rk-val" style="color:#b45309">${SarabanEngine.toThaiDigits((db.STAFF || []).filter(s => getRecordSchool(s) === opts.school).length)} คน</div></div>
      `}
    </div>
  `;

  const renderStudentTable = (list, limit = 60) => {
    const shown = list.slice(0, limit);
    return `
      <table class="report-table">
        <thead><tr><th style="width:7%">ที่</th><th style="width:13%">รหัส</th><th style="width:28%">ชื่อ–สกุล</th><th style="width:12%">ชั้น/ห้อง</th><th style="width:16%">ประเภท</th><th style="width:12%">${isKT ? 'ความสามารถ' : 'ชนิดกีฬา'}</th><th style="width:12%">ตำแหน่ง/สาขา</th></tr></thead>
        <tbody>
          ${shown.map((a, idx) => `<tr>
            <td style="text-align:center">${SarabanEngine.toThaiDigits(idx + 1)}</td>
            <td>${SarabanEngine.toThaiDigits(escapeHtml(a.StudentCode || a.ID))}</td>
            <td>${escapeHtml(a.Name)}</td>
            <td style="text-align:center">${SarabanEngine.toThaiDigits(escapeHtml(a.Grade))}${a.Room && a.Room !== '-' ? '/' + SarabanEngine.toThaiDigits(escapeHtml(a.Room)) : ''}</td>
            <td>${escapeHtml(a.GroupType || 'นักกีฬา')}</td>
            <td><strong>${escapeHtml(a.Sport || '-')}</strong></td>
            <td>${escapeHtml(a.Position || '-')}</td>
          </tr>`).join('')}
        </tbody>
      </table>
      ${list.length > limit ? `<div style="font-size:12.5pt;color:#475569;margin-bottom:8px">* แสดงรายชื่อ ${SarabanEngine.toThaiDigits(limit)} ลำดับแรกจากทั้งหมด ${SarabanEngine.toThaiDigits(list.length)} คน (ส่งออกไฟล์ Excel เพื่อดูรายชื่อครบทุกคน)</div>` : ''}
    `;
  };

  if (!students.length) {
    html += `<div style="font-size:14pt;color:#64748b;margin-bottom:8px">ไม่มีข้อมูลทะเบียนนักเรียนของ ${escapeHtml(opts.school)} ตามเงื่อนไขที่เลือก</div>`;
    return html;
  }

  // แยกตารางนักเรียนทีละชนิดกีฬา (๖ ชนิดกีฬา) หรือ เกษตร / ดนตรี
  if (opts.splitBySport && opts.sport === 'ALL') {
    const buckets = isKT
      ? [
        { key: 'เกษตร', label: '๑. กลุ่มนักเรียนความสามารถพิเศษด้านเกษตร', cls: 'kt-agri', list: students.filter(a => a.Sport === 'เกษตร') },
        { key: 'ดนตรี', label: '๒. กลุ่มนักเรียนความสามารถพิเศษด้านดนตรี', cls: 'kt-music', list: students.filter(a => a.Sport === 'ดนตรี') },
        { key: 'ทั่วไป', label: '๓. กลุ่มนักเรียนทั่วไป', cls: '', list: students.filter(a => a.Sport !== 'เกษตร' && a.Sport !== 'ดนตรี') }
      ]
      : [
        ...SPORTS_LIST.map((sp, i) => ({
          key: sp,
          label: `${SarabanEngine.toThaiDigits(i + 1)}. ชนิดกีฬา${sp}`,
          cls: '',
          list: students.filter(a => String(a.Sport || '').includes(sp))
        })),
        {
          key: 'ทั่วไป',
          label: `${SarabanEngine.toThaiDigits(SPORTS_LIST.length + 1)}. นักเรียนทั่วไป (ยังไม่ระบุชนิดกีฬา)`,
          cls: '',
          list: students.filter(a => !SPORTS_LIST.some(sp => String(a.Sport || '').includes(sp)))
        }
      ];

    buckets.forEach(b => {
      if (!b.list.length) return;
      html += `
        <div class="report-sport-subhead ${b.cls}">
          <span>${escapeHtml(b.label)}</span>
          <span>จำนวน ${SarabanEngine.toThaiDigits(b.list.length)} คน</span>
        </div>
        ${renderStudentTable(b.list, b.key === 'ทั่วไป' ? 25 : 60)}
      `;
    });
  } else {
    html += renderStudentTable(students, 60);
  }
  return html;
}

function buildPerSportSummaryMatrix(opts, fit, fd, psy, inj) {
  const isKT = opts.school === 'โรงเรียนเกาะแต้วพิทยาสรรค์';
  const categories = isKT ? ['เกษตร', 'ดนตรี'] : SPORTS_LIST;
  const schoolStu = (db.ATHLETES || []).filter(a => getRecordSchool(a) === opts.school);
  const rows = categories.map(cat => {
    const stuCnt = schoolStu.filter(a => String(a.Sport || '').includes(cat)).length;
    const fList = fit.filter(x => String(x.Sport || '').includes(cat));
    const fGood = fList.filter(x => x.DPERating === 'ดีมาก' || x.DPERating === 'ดี').length;
    const fPct = fList.length ? Math.round((fGood / fList.length) * 100) : 0;
    const fdCnt = fd.filter(x => String(x.Sport || '').includes(cat)).length;
    const pList = psy.filter(x => String(x.Sport || '').includes(cat));
    const pAvg = pList.length ? (pList.reduce((s, x) => s + Number(x.RPE || 0), 0) / pList.length).toFixed(1) : '-';
    const iCnt = inj.filter(x => String(x.Sport || '').includes(cat)).length;
    return { cat, stuCnt, fCnt: fList.length, fPct, fdCnt, pCnt: pList.length, pAvg, iCnt };
  });

  return `
    <div style="font-weight:700;margin:6px 0 4px;color:#0f2557">• ตารางสรุปเปรียบเทียบแยกตาม${isKT ? 'ความสามารถพิเศษ (เกษตร / ดนตรี)' : 'แต่ละชนิดกีฬา (๖ ชนิดกีฬา)'}</div>
    <table class="report-table">
      <thead>
        <tr>
          <th>${isKT ? 'ด้านความสามารถ' : 'ชนิดกีฬา'}</th>
          <th style="text-align:center">นักเรียน (คน)</th>
          <th style="text-align:center">ทดสอบ DPE (ครั้ง)</th>
          <th style="text-align:center">ผ่านเกณฑ์ดี–ดีมาก</th>
          <th style="text-align:center">ตรวจ Fitdays</th>
          <th style="text-align:center">จิตวิทยา / RPE เฉลี่ย</th>
          <th style="text-align:center">บาดเจ็บ RTP</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(r => `
          <tr>
            <td><strong>${escapeHtml(r.cat)}</strong></td>
            <td style="text-align:center">${SarabanEngine.toThaiDigits(r.stuCnt)}</td>
            <td style="text-align:center">${SarabanEngine.toThaiDigits(r.fCnt)}</td>
            <td style="text-align:center">${r.fCnt ? SarabanEngine.toThaiDigits(r.fPct) + '%' : '-'}</td>
            <td style="text-align:center">${SarabanEngine.toThaiDigits(r.fdCnt)}</td>
            <td style="text-align:center">${SarabanEngine.toThaiDigits(r.pCnt)} รายการ (${SarabanEngine.toThaiDigits(r.pAvg)})</td>
            <td style="text-align:center">${SarabanEngine.toThaiDigits(r.iCnt)} ราย</td>
          </tr>`).join('')}
      </tbody>
    </table>
  `;
}

function buildGroupReportBlock(blockTitle, groupModeKey, opts) {
  const fit = filterForCustomReport(db.FITNESS, opts, groupModeKey, 'FITNESS');
  const fd = filterForCustomReport(db.FITDAYS, opts, groupModeKey, 'FITDAYS');
  const psy = filterForCustomReport(db.PSYCHOLOGY, opts, groupModeKey, 'PSYCHOLOGY');
  const inj = filterForCustomReport(db.INJURIES, opts, groupModeKey, 'INJURIES');

  const goodCnt = fit.filter(x => x.DPERating === 'ดีมาก' || x.DPERating === 'ดี').length;
  const goodPct = fit.length ? Math.round((goodCnt / fit.length) * 100) : 0;
  const avgRpe = psy.length ? (psy.reduce((s, x) => s + Number(x.RPE || 0), 0) / psy.length).toFixed(1) : '0.0';
  const avgBmi = fd.length ? (fd.reduce((s, x) => s + Number(x.BMI || 0), 0) / fd.length).toFixed(1) : '-';

  let html = `
    <div class="report-section-title">${escapeHtml(blockTitle)}</div>
    <div class="report-kpi-row">
      <div class="report-kpi-box">
        <div class="rk-label">ทดสอบสมรรถภาพ DPE</div>
        <div class="rk-val">${SarabanEngine.toThaiDigits(fit.length)} รายการ</div>
        <div style="font-size:12pt;color:#059669">ดี–ดีมาก ${SarabanEngine.toThaiDigits(goodPct)}%</div>
      </div>
      <div class="report-kpi-box">
        <div class="rk-label">ตรวจ Fitdays (BMI เฉลี่ย)</div>
        <div class="rk-val">${SarabanEngine.toThaiDigits(fd.length)} รายการ</div>
        <div style="font-size:12pt;color:#0369a1">BMI เฉลี่ย ${SarabanEngine.toThaiDigits(avgBmi)}</div>
      </div>
      <div class="report-kpi-box">
        <div class="rk-label">จิตวิทยา / RPE เฉลี่ย</div>
        <div class="rk-val">${SarabanEngine.toThaiDigits(avgRpe)} / ๑๐</div>
        <div style="font-size:12pt;color:#475569">จำนวน ${SarabanEngine.toThaiDigits(psy.length)} รายการ</div>
      </div>
      <div class="report-kpi-box">
        <div class="rk-label">เฝ้าระวังบาดเจ็บ (RTP)</div>
        <div class="rk-val" style="color:#dc2626">${SarabanEngine.toThaiDigits(inj.length)} ราย</div>
        <div style="font-size:12pt;color:#64748b">ติดตามอาการต่อเนื่อง</div>
      </div>
    </div>
    ${(opts.splitBySport && opts.sport === 'ALL' && groupModeKey !== 'STAFF_ONLY') ? buildPerSportSummaryMatrix(opts, fit, fd, psy, inj) : ''}
  `;

  if (opts.incFitness) {
    html += `<div style="font-weight:700;margin:6px 0 4px">• ผลการทดสอบสมรรถภาพทางกาย (เกณฑ์กรมพลศึกษา DPE)</div>`;
    if (fit.length) {
      html += `
        <table class="report-table">
          <thead><tr><th>ปี/ภาค/ครั้ง</th><th>ชื่อ–สกุล</th><th>ชั้น</th><th>ด้าน/กีฬา</th><th>งอตัว</th><th>ดันพื้น</th><th>ลุก-นั่ง</th><th>เก็บของ</th><th>วิ่ง</th><th>ผล DPE</th></tr></thead>
          <tbody>
            ${fit.map(x => `<tr>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.AcademicYear || '2569'))}/${SarabanEngine.toThaiDigits(String(x.Semester || '1').replace(/[^0-9]/g, '') || '1')} (${SarabanEngine.toThaiDigits(String(x.Round || '1').replace(/[^0-9]/g, '') || '1')})</td>
              <td>${escapeHtml(x.Name)}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.Grade))}</td>
              <td>${escapeHtml(x.Sport)}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.SitAndReach))}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.PushUp30s))}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.SitUp60s))}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.ShuttleRun))}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.Run800_1000))}</td>
              <td><strong>${escapeHtml(x.DPERating)}</strong></td>
            </tr>`).join('')}
          </tbody>
        </table>
      `;
    } else {
      html += `<div style="font-size:13.5pt;color:#64748b;margin-bottom:8px">ไม่มีรายการทดสอบสมรรถภาพในช่วงเวลาที่เลือก</div>`;
    }
  }

  if (opts.incFitdays) {
    html += `<div style="font-weight:700;margin:6px 0 4px">• ผลวิเคราะห์องค์ประกอบร่างกาย (Fitdays)</div>`;
    if (fd.length) {
      html += `
        <table class="report-table">
          <thead><tr><th>วันที่</th><th>ชื่อ–สกุล</th><th>ชั้น/กลุ่ม</th><th>น้ำหนัก (กก.)</th><th>BMI</th><th>ไขมัน (%)</th><th>กล้ามเนื้อ (กก.)</th><th>ไขมันช่องท้อง</th><th>BMR</th></tr></thead>
          <tbody>
            ${fd.map(x => `<tr>
              <td>${SarabanEngine.formatThaiDate(x.Date, false)}</td>
              <td>${escapeHtml(x.Name)}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.Grade))}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.Weight))}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.BMI))}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.BodyFatPct))}%</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.MuscleMass))}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.VisceralFat))}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.BMR))}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      `;
    } else {
      html += `<div style="font-size:13.5pt;color:#64748b;margin-bottom:8px">ไม่มีรายการตรวจ Fitdays ในช่วงเวลาที่เลือก</div>`;
    }
  }

  if (opts.incPsy) {
    html += `<div style="font-weight:700;margin:6px 0 4px">• จิตวิทยาการกีฬา รายการแข่งขัน และระดับความเหนื่อยล้า (RPE ๑–๑๐)</div>`;
    if (psy.length) {
      html += `
        <table class="report-table">
          <thead><tr><th>วันที่</th><th>รายการแข่งขัน / กิจกรรม</th><th>ชื่อ–สกุล</th><th>ช่วงเวลา</th><th>RPE</th><th>สภาพจิตใจ</th><th>นอน (ชม.)</th></tr></thead>
          <tbody>
            ${psy.map(x => `<tr>
              <td>${SarabanEngine.formatThaiDate(x.Date, false)}</td>
              <td>${escapeHtml(x.Competition || 'การฝึกซ้อมประจำวัน')}</td>
              <td>${escapeHtml(x.Name)}</td>
              <td>${escapeHtml(x.Phase)}</td>
              <td><strong>${SarabanEngine.toThaiDigits(escapeHtml(x.RPE))}/๑๐</strong></td>
              <td>${escapeHtml(x.Mood)}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.SleepHours))}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      `;
    } else {
      html += `<div style="font-size:13.5pt;color:#64748b;margin-bottom:8px">ไม่มีรายการบันทึกจิตวิทยา/RPE ในช่วงเวลาที่เลือก</div>`;
    }
  }

  if (opts.incInj) {
    html += `<div style="font-weight:700;margin:6px 0 4px">• ทะเบียนการบาดเจ็บและการฟื้นฟูคืนสู่สนาม (RTP)</div>`;
    if (inj.length) {
      html += `
        <table class="report-table">
          <thead><tr><th>วันที่</th><th>ชื่อ–สกุล</th><th>บริเวณที่บาดเจ็บ</th><th>ความรุนแรง</th><th>สถานะ RTP</th><th>แนวทางฟื้นฟู</th></tr></thead>
          <tbody>
            ${inj.map(x => `<tr>
              <td>${SarabanEngine.formatThaiDate(x.Date, false)}</td>
              <td>${escapeHtml(x.Name)}</td>
              <td>${escapeHtml(x.InjuryArea)}</td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.Severity))}</td>
              <td><strong>${escapeHtml(x.RTPStatus)}</strong></td>
              <td>${SarabanEngine.toThaiDigits(escapeHtml(x.Treatment))}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      `;
    } else {
      html += `<div style="font-size:13.5pt;color:#64748b;margin-bottom:8px">ไม่พบรายงานการบาดเจ็บในช่วงเวลาที่เลือก</div>`;
    }
  }

  return { html, stats: { fitCount: fit.length, goodPct, fdCount: fd.length, psyCount: psy.length, avgRpe, injCount: inj.length } };
}

function renderCustomReport() {
  const paper = document.getElementById('customReportPaper');
  if (!paper) return;
  const opts = getReportOptions();
  const isKT = opts.school === 'โรงเรียนเกาะแต้วพิทยาสรรค์';
  const periodText = formatReportPeriodThai(opts);
  const schoolText = opts.school;
  const sportText = opts.sport === 'ALL'
    ? (isKT ? 'ความสามารถพิเศษด้านเกษตร และด้านดนตรี' : 'ด้านกีฬา (๖ ชนิดกีฬา)')
    : opts.sport;
  const certifier = getCertifierForSchool(opts.school);

  // เก็บข้อมูลสรุปสำหรับบทวิเคราะห์และแผนภูมิเชิงวิชาการ (กรองตามโรงเรียน + กีฬา/เกษตร/ดนตรี + รายการแข่งขัน)
  const schoolStudents = (db.ATHLETES || []).filter(a => {
    if (getRecordSchool(a) !== opts.school) return false;
    if (opts.sport !== 'ALL') {
      const sp = String(a.Sport || '').trim();
      if (!sp || !sp.includes(opts.sport)) return false;
    }
    return true;
  });
  const allFit = filterForCustomReport(db.FITNESS, opts, 'ALL', 'FITNESS');
  const allPsy = filterForCustomReport(db.PSYCHOLOGY, opts, 'ALL', 'PSYCHOLOGY');
  const allInj = filterForCustomReport(db.INJURIES, opts, 'ALL', 'INJURIES');
  const allGym = filterForCustomReport(db.GYM_PM, opts, 'NO_SCHOOL', 'GYM').filter(x => !x.School || x.School === opts.school || x.School.includes('ทั้ง 2'));

  const goodCnt = allFit.filter(x => x.DPERating === 'ดีมาก' || x.DPERating === 'ดี').length;
  const goodPct = allFit.length ? Math.round((goodCnt / allFit.length) * 100) : 0;
  const avgRpe = allPsy.length ? (allPsy.reduce((s, x) => s + Number(x.RPE || 0), 0) / allPsy.length).toFixed(1) : '0.0';
  const activeInj = allInj.filter(x => !String(x.RTPStatus || '').includes('หายปกติ')).length;
  const gymUsers = allGym.reduce((s, x) => s + Number(x.AthleteCount || 0), 0);
  const cleanDone = allGym.filter(x => String(x.CleaningStatus || 'เรียบร้อย').includes('เรียบร้อย')).length;
  const pmOk = allGym.filter(x => String(x.PMStatus || 'ปกติ').includes('ปกติ')).length;
  const agriCount = schoolStudents.filter(a => a.Sport === 'เกษตร').length;
  const musicCount = schoolStudents.filter(a => a.Sport === 'ดนตรี').length;

  const { execHtml, discussionHtml } = buildAcademicExecutiveAndDiscussion(opts, {
    studentCount: schoolStudents.length,
    agriCount,
    musicCount,
    agriPct: schoolStudents.length ? Math.round((agriCount / schoolStudents.length) * 100) : 0,
    musicPct: schoolStudents.length ? Math.round((musicCount / schoolStudents.length) * 100) : 0,
    fitCount: allFit.length,
    goodPct,
    avgRpe,
    activeInj,
    gymUsers,
    cleanPct: allGym.length ? Math.round((cleanDone / allGym.length) * 100) : 100,
    pmPct: allGym.length ? Math.round((pmOk / allGym.length) * 100) : 100
  });

  const chartsHtml = buildAcademicChartsSection(opts, schoolStudents, allFit, allPsy, allGym);

  let bodySectionsHtml = `<div class="report-section-title">ส่วนที่ ๓ : ตารางข้อมูลและสถิติเชิงวิเคราะห์จำแนกรายหมวด</div>`;
  if (opts.incStudents) {
    bodySectionsHtml += buildStudentsReportBlock(opts);
  }

  const hasIndividualModules = opts.incFitness || opts.incFitdays || opts.incPsy || opts.incInj;
  if (hasIndividualModules) {
    if (opts.groupMode === 'SEPARATE_ALL') {
      const stuBlock = buildGroupReportBlock('๓.๑ สรุปผลการดำเนินงานกลุ่มนักเรียน นักกีฬา และความสามารถพิเศษ', 'STUDENTS_ALL', opts);
      const stfBlock = buildGroupReportBlock('๓.๒ สรุปผลการดำเนินงานกลุ่มบุคลากรในสถานศึกษา (แยกสรุปต่างหาก)', 'STAFF_ONLY', opts);
      bodySectionsHtml += stuBlock.html + stfBlock.html;
    } else if (opts.groupMode === 'นักกีฬา') {
      bodySectionsHtml += buildGroupReportBlock('สรุปผลการดำเนินงานเฉพาะนักกีฬาโรงเรียน', 'ATHLETES_ONLY', opts).html;
    } else if (opts.groupMode === 'นักเรียนความสามารถพิเศษ') {
      bodySectionsHtml += buildGroupReportBlock('สรุปผลการดำเนินงานเฉพาะนักเรียนความสามารถพิเศษ (เกษตร / ดนตรี)', 'TALENT_ONLY', opts).html;
    } else if (opts.groupMode === 'นักเรียนทั้งหมด') {
      bodySectionsHtml += buildGroupReportBlock(`สรุปผลการดำเนินงานนักเรียน ${opts.school}`, 'STUDENTS_ALL', opts).html;
    } else {
      bodySectionsHtml += buildGroupReportBlock('สรุปผลการดำเนินงานเฉพาะบุคลากรในสถานศึกษา', 'STAFF_ONLY', opts).html;
    }
  }

  if (opts.incGym) {
    bodySectionsHtml += `
      <div class="report-section-title">หมวดห้องออกกำลังกาย (ฟิตเนส) : รายชื่อเข้าใช้รายวัน • การดูแลความสะอาด • การตรวจเช็กเครื่อง (PM)</div>
      <div class="report-kpi-row">
        <div class="report-kpi-box"><div class="rk-label">รอบเข้าใช้ห้องฟิตเนส</div><div class="rk-val">${SarabanEngine.toThaiDigits(allGym.length)} ครั้ง</div></div>
        <div class="report-kpi-box"><div class="rk-label">จำนวนผู้เข้าใช้รวม</div><div class="rk-val">${SarabanEngine.toThaiDigits(gymUsers)} คน</div></div>
        <div class="report-kpi-box"><div class="rk-label">ดูแลความสะอาดเรียบร้อย</div><div class="rk-val" style="color:#059669">${SarabanEngine.toThaiDigits(cleanDone)}/${SarabanEngine.toThaiDigits(allGym.length)} ครั้ง</div></div>
        <div class="report-kpi-box"><div class="rk-label">ตรวจเช็กเครื่องปกติ</div><div class="rk-val" style="color:#0369a1">${SarabanEngine.toThaiDigits(pmOk)}/${SarabanEngine.toThaiDigits(allGym.length)} ครั้ง</div></div>
      </div>
    `;
    bodySectionsHtml += allGym.length ? `
      <table class="report-table">
        <thead>
          <tr>
            <th style="width:13%">วันที่ / เวลา</th>
            <th style="width:29%">รายชื่อผู้เข้าใช้รายวัน (จำนวนคน)</th>
            <th style="width:28%">การดูแลความสะอาด</th>
            <th style="width:30%">การตรวจเช็กเครื่อง (PM) &amp; สถานะ</th>
          </tr>
        </thead>
        <tbody>${allGym.map(x => `
          <tr>
            <td><strong>${SarabanEngine.formatThaiDate(x.Date, false)}</strong><br/>${SarabanEngine.toThaiDigits(escapeHtml(x.TimeRange || '-'))}</td>
            <td><strong>${escapeHtml(x.School || 'ร.ร.อบจ.สงขลาฯ')}</strong> (${SarabanEngine.toThaiDigits(escapeHtml(x.AthleteCount || 0))} คน)<br/>${escapeHtml(x.UserNames || '-')}</td>
            <td><strong>${escapeHtml(x.CleaningStatus || 'ทำความสะอาดเรียบร้อย')}</strong><br/>${SarabanEngine.toThaiDigits(escapeHtml(x.CleaningDetail || '-'))}</td>
            <td><strong>${escapeHtml(x.PMStatus || 'ปกติพร้อมใช้งาน')}</strong><br/>${SarabanEngine.toThaiDigits(escapeHtml(x.EquipmentChecked || '-'))}${x.IssueNote ? ' — ' + SarabanEngine.toThaiDigits(escapeHtml(x.IssueNote)) : ''}</td>
          </tr>`).join('')}</tbody>
      </table>` : `<div style="font-size:13.5pt;color:#64748b">ไม่มีรายการห้องออกกำลังกาย/ความสะอาด/PM ในช่วงเวลาที่เลือก</div>`;
  }

  if (opts.incNut) {
    const nut = filterForCustomReport(db.NUTRITION, opts, 'NO_SCHOOL', 'NUTRITION');
    bodySectionsHtml += `<div class="report-section-title">หมวดโภชนาการนักกีฬาและผลประเมินตามหลักกรมอนามัย</div>`;
    bodySectionsHtml += nut.length ? `
      <table class="report-table">
        <thead><tr><th>วันที่</th><th>มื้อ</th><th>เมนูอาหาร</th><th>พลังงาน</th><th>P/C/F (ก.)</th><th>เกณฑ์กรมอนามัย</th></tr></thead>
        <tbody>${nut.map(x => `<tr><td>${SarabanEngine.formatThaiDate(x.Date, false)}</td><td>${escapeHtml(x.Meal)}</td><td>${SarabanEngine.toThaiDigits(escapeHtml(x.Menu))}</td><td>${SarabanEngine.toThaiDigits(escapeHtml(x.Calories))} kcal</td><td>${SarabanEngine.toThaiDigits(escapeHtml(x.ProteinG))}/${SarabanEngine.toThaiDigits(escapeHtml(x.CarbsG))}/${SarabanEngine.toThaiDigits(escapeHtml(x.FatG))}</td><td>${SarabanEngine.toThaiDigits(escapeHtml(x.DohRating || '-'))}</td></tr>`).join('')}</tbody>
      </table>` : `<div style="font-size:13.5pt;color:#64748b">ไม่มีรายการโภชนาการในช่วงเวลาที่เลือก</div>`;
  }

  const savedLogo = localStorage.getItem('skp_custom_logo');
  const logoHtml = savedLogo
    ? `<img src="${savedLogo}" style="width:64px;height:64px;object-fit:contain;border-radius:50%" />`
    : `<svg width="64" height="64"><use href="#skp-logo"/></svg>`;

  const signatureHtml = buildAcademicSignatureBlock({
    reporterLabel: 'ผู้รายงาน',
    reporterName: opts.author,
    reporterRole: opts.authorRole,
    certifierLabel: 'ผู้รับรองรายงาน',
    certifierName: certifier.name,
    certifierTitle: certifier.title
  });

  paper.innerHTML = `
    <div class="report-header-box">
      <div style="flex-shrink:0">${logoHtml}</div>
      <div class="report-header-text">
        <h2 contenteditable="true">${SarabanEngine.toThaiDigits(escapeHtml(opts.mainTitle))}</h2>
        ${opts.eventTitle ? `<div class="report-event-title" contenteditable="true">${SarabanEngine.toThaiDigits(escapeHtml(opts.eventTitle))}</div>` : ''}
        <div class="report-meta-line">สถานศึกษา: <strong>${escapeHtml(schoolText)}</strong> • ด้าน/กีฬา: <strong>${escapeHtml(sportText)}</strong></div>
        <div class="report-meta-line">รอบระยะเวลาข้อมูล: <strong>${escapeHtml(periodText)}</strong></div>
      </div>
    </div>
    ${execHtml}
    ${chartsHtml}
    ${bodySectionsHtml}
    ${discussionHtml}
    ${signatureHtml}
  `;
  updateMonthlySubmissionBadge();
  renderMonthlyReportsTable();
}

function applyReportPreset(presetName) {
  const yr = SarabanEngine.getCurrentThaiYear();
  const titleEl = document.getElementById('repMainTitle');
  const eventEl = document.getElementById('repEventTitle');
  const groupEl = document.getElementById('repGroupMode');

  if (presetName === 'รายงานประจำเดือน') {
    setReportMode('MONTHLY', document.querySelector('#sec-reports .pill-tab[data-repmode="MONTHLY"]'));
    applyMonthlyReportPeriod();
  } else if (presetName === 'กีฬานักเรียน อปท.') {
    selectReportSchool('โรงเรียนอบจ.สงขลาพิทยานุสรณ์');
    titleEl.value = 'รายงานผลการทดสอบสมรรถภาพและเตรียมความพร้อมนักกีฬา';
    eventEl.value = `การแข่งขันกีฬานักเรียนองค์กรปกครองส่วนท้องถิ่นแห่งประเทศไทย ประจำปีการศึกษา ${yr}`;
    if (groupEl) groupEl.value = 'นักกีฬา';
  } else if (presetName === 'โรงเรียนเกาะแต้วพิทยาสรรค์') {
    selectReportSchool('โรงเรียนเกาะแต้วพิทยาสรรค์');
  } else if (presetName === 'ทดสอบสมรรถภาพประจำภาคเรียน') {
    selectReportSchool('โรงเรียนอบจ.สงขลาพิทยานุสรณ์');
    titleEl.value = 'รายงานผลการทดสอบสมรรถภาพทางกายนักเรียน (เกณฑ์กรมพลศึกษา DPE)';
    eventEl.value = `การทดสอบสมรรถภาพทางกายและองค์ประกอบร่างกาย ประจำภาคเรียน ปีการศึกษา ${yr}`;
    if (groupEl) groupEl.value = 'SEPARATE_ALL';
  } else if (presetName === 'สุขภาพบุคลากรสถานศึกษา') {
    selectReportSchool('โรงเรียนอบจ.สงขลาพิทยานุสรณ์');
    titleEl.value = 'รายงานสรุปผลการตรวจสมรรถภาพและส่งเสริมสุขภาพบุคลากรในสถานศึกษา';
    eventEl.value = `โครงการส่งเสริมสุขภาพและออกกำลังกายเพื่อบุคลากรสถานศึกษา ปีงบประมาณ ${yr}`;
    if (groupEl) groupEl.value = 'บุคลากร';
  }
  renderCustomReport();
  showToast(`เปลี่ยนหัวรายงานเป็น "${presetName}" แล้ว`, 'success');
}

function resetReportDateRange() {
  if (document.getElementById('repDateFrom')) document.getElementById('repDateFrom').value = '';
  if (document.getElementById('repDateTo')) document.getElementById('repDateTo').value = '';
  if (document.getElementById('repTimeFrom')) document.getElementById('repTimeFrom').value = '00:00';
  if (document.getElementById('repTimeTo')) document.getElementById('repTimeTo').value = '23:59';
  if (document.getElementById('repSport')) document.getElementById('repSport').value = 'ALL';
  if (document.getElementById('repCompetitionSelect')) document.getElementById('repCompetitionSelect').value = '';
  renderReportSportQuickBar(document.getElementById('repSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', 'ALL');
  renderCustomReport();
}

function openStaffSummaryReport() {
  switchTab('reports');
  selectReportSchool('โรงเรียนอบจ.สงขลาพิทยานุสรณ์');
  applyReportPreset('สุขภาพบุคลากรสถานศึกษา');
}

function exportCustomReportWord() {
  const paper = document.getElementById('customReportPaper');
  const opts = getReportOptions();
  const schoolTag = opts.school.includes('เกาะแต้ว') ? 'รร.เกาะแต้วพิทยาสรรค์' : 'รร.อบจ.สงขลาพิทยานุสรณ์';
  const safeName = `รายงานเชิงวิชาการ_${schoolTag}_${getTodayStr()}`;
  SarabanEngine.exportToWord(paper, 'memo', safeName, [], '');
  showToast(`ส่งออกรายงานเชิงวิชาการพร้อมกราฟของ ${opts.school} (Word TH Sarabun) แล้ว`, 'success');
}

/** ส่งออกรายงานสรุปผลแยก ๒ โรงเรียนครบ ๒ ไฟล์อัตโนมัติ */
function exportBothSchoolsWord() {
  const prevSchool = document.getElementById('repSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  selectReportSchool('โรงเรียนอบจ.สงขลาพิทยานุสรณ์');
  exportCustomReportWord();
  setTimeout(() => {
    selectReportSchool('โรงเรียนเกาะแต้วพิทยาสรรค์');
    exportCustomReportWord();
    setTimeout(() => {
      selectReportSchool(prevSchool);
      showToast('ส่งออกรายงานเชิงวิชาการ Word (TH Sarabun) แยกครบ ๒ โรงเรียน (๒ ไฟล์) แล้ว!', 'success');
    }, 350);
  }, 550);
}

function exportCustomReportExcel() {
  const opts = getReportOptions();
  const groupKey = opts.groupMode === 'บุคลากร' ? 'STAFF_ONLY' : opts.groupMode === 'นักกีฬา' ? 'ATHLETES_ONLY' : opts.groupMode === 'นักเรียนความสามารถพิเศษ' ? 'TALENT_ONLY' : opts.groupMode === 'นักเรียนทั้งหมด' ? 'STUDENTS_ALL' : 'ALL';
  const schoolTag = opts.school.includes('เกาะแต้ว') ? 'รร.เกาะแต้วฯ' : 'รร.อบจ.สงขลาฯ';
  const sheets = [
    { name: 'Students', rows: (db.ATHLETES || []).filter(a => getRecordSchool(a) === opts.school) },
    { name: 'Fitness_DPE', rows: filterForCustomReport(db.FITNESS, opts, 'STUDENTS_ALL') },
    { name: 'Fitdays', rows: filterForCustomReport(db.FITDAYS, opts, groupKey) },
    { name: 'Psychology_Competition', rows: filterForCustomReport(db.PSYCHOLOGY, opts, groupKey) },
    { name: 'Injuries_RTP', rows: filterForCustomReport(db.INJURIES, opts, groupKey) },
    { name: 'Gym_Cleaning_PM', rows: filterForCustomReport(db.GYM_PM, opts, 'NO_SCHOOL') }
  ];
  const ok = ExcelHelper.exportMultiSheetExcel(sheets, `รายงาน_${schoolTag}_${getTodayStr()}`);
  if (ok) showToast('ส่งออกรายงานสรุปผลเป็นไฟล์ Excel (.xlsx) แยกชีตแล้ว', 'success');
  else showToast('ไม่พบไลบรารี Excel — กรุณาส่งออกเป็น CSV แทน', 'warn');
}

/** ส่งหัวรายงาน ช่วงวัน-เวลา และสรุปแยกกลุ่มเข้าสู่บันทึกข้อความราชการ (Saraban Studio) */
function sendCustomReportToSaraban() {
  const opts = getReportOptions();
  const periodText = formatReportPeriodThai(opts);
  const certifier = getCertifierForSchool(opts.school);
  const stuFit = filterForCustomReport(db.FITNESS, opts, 'STUDENTS_ALL');
  const stuGood = stuFit.filter(x => x.DPERating === 'ดีมาก' || x.DPERating === 'ดี').length;
  const stuPct = stuFit.length ? Math.round((stuGood / stuFit.length) * 100) : 0;
  const stuFd = filterForCustomReport(db.FITDAYS, opts, 'STUDENTS_ALL');
  const stuPsy = filterForCustomReport(db.PSYCHOLOGY, opts, 'STUDENTS_ALL');
  const stuRpe = stuPsy.length ? (stuPsy.reduce((s, x) => s + Number(x.RPE || 0), 0) / stuPsy.length).toFixed(1) : '0.0';

  const stfFit = filterForCustomReport(db.FITNESS, opts, 'STAFF_ONLY');
  const stfFd = filterForCustomReport(db.FITDAYS, opts, 'STAFF_ONLY');
  const stfPsy = filterForCustomReport(db.PSYCHOLOGY, opts, 'STAFF_ONLY');

  switchTab('memo');
  if (document.getElementById('qfDirectorName')) document.getElementById('qfDirectorName').value = certifier.name;
  if (document.getElementById('qfDirectorTitle')) document.getElementById('qfDirectorTitle').value = certifier.title;
  if (typeof saveDirectorSettings === 'function') saveDirectorSettings(certifier.name, certifier.title);

  if (opts.dateFrom || opts.dateTo) {
    if (document.getElementById('sarabanPeriodMode')) document.getElementById('sarabanPeriodMode').value = 'RANGE';
    if (document.getElementById('sarabanDateFrom')) document.getElementById('sarabanDateFrom').value = opts.dateFrom;
    if (document.getElementById('sarabanDateTo')) document.getElementById('sarabanDateTo').value = opts.dateTo;
    if (typeof onSarabanPeriodModeChange === 'function') onSarabanPeriodModeChange(true);
  }
  loadSarabanTemplate('memo_monthly');

  const subjEl = document.querySelector('#officialPaper #docSubject');
  const bodyEl = document.querySelector('#officialPaper #docBody');
  const fullSubject = SarabanEngine.toThaiDigits(opts.eventTitle ? `${opts.mainTitle} (${opts.eventTitle})` : opts.mainTitle);
  if (subjEl) subjEl.textContent = fullSubject;

  if (bodyEl) {
    const selectedPhotos = getSelectedAppendixPhotos();
    const appendixNote = selectedPhotos.length
      ? ` ทั้งนี้ ภาพประกอบการดำเนินงานจำนวน ${SarabanEngine.toThaiDigits(selectedPhotos.length)} ภาพ ปรากฏตามภาคผนวกที่แนบมาพร้อมนี้`
      : '';
    bodyEl.innerHTML = `
      <p>ตามที่ งานพัฒนาการกีฬา กลุ่มบริหารงานวิชาการ ได้ดำเนินการติดตามและประเมินผลการพัฒนาศักยภาพนักเรียนของ${escapeHtml(opts.school)} ภายใต้${SarabanEngine.toThaiDigits(opts.eventTitle || 'แผนพัฒนาสถานศึกษา')} ช่วง${periodText} นั้น</p>
      <p>ในการนี้ งานพัฒนาการกีฬา ขอรายงานสรุปผลการดำเนินงาน ดังนี้</p>
      <div class="item-indent">๑. กลุ่มนักเรียน นักกีฬา และความสามารถพิเศษ ดำเนินการทดสอบสมรรถภาพทางกายตามเกณฑ์กรมพลศึกษาจำนวน ${SarabanEngine.toThaiDigits(stuFit.length)} รายการ (ผ่านเกณฑ์ดีถึงดีมากร้อยละ ${SarabanEngine.toThaiDigits(stuPct)}) ตรวจองค์ประกอบร่างกายจำนวน ${SarabanEngine.toThaiDigits(stuFd.length)} รายการ และบันทึกประเมินจิตวิทยา/RPE จำนวน ${SarabanEngine.toThaiDigits(stuPsy.length)} รายการ ค่าเฉลี่ย ${SarabanEngine.toThaiDigits(stuRpe)} จาก ๑๐ คะแนน</div>
      <div class="item-indent">๒. กลุ่มบุคลากรในสถานศึกษา ดำเนินการทดสอบสมรรถภาพทางกายจำนวน ${SarabanEngine.toThaiDigits(stfFit.length)} รายการ ตรวจองค์ประกอบร่างกายจำนวน ${SarabanEngine.toThaiDigits(stfFd.length)} รายการ และประเมินความพร้อมหลังออกกำลังกายจำนวน ${SarabanEngine.toThaiDigits(stfPsy.length)} รายการ</div>
      <p>ทั้งนี้ งานพัฒนาการกีฬาได้จัดเก็บสถิติ แผนภูมิวิเคราะห์ และข้อเสนอแนะเชิงวิชาการไว้ในระบบฐานข้อมูลกลาง เพื่อใช้ประกอบการวางแผนพัฒนาต่อไป${appendixNote}</p>
      <p>จึงเรียนมาเพื่อโปรดทราบและพิจารณา</p>
    `;
  }
  renderSarabanAppendix();
  if (typeof syncQuickFormFromPaper === 'function') syncQuickFormFromPaper();
  runSarabanValidation();
  showToast('ส่งหัวรายงาน ช่วงวัน-เวลา และชื่อ–ตำแหน่งผู้อำนวยการเข้าบันทึกข้อความแล้ว!', 'success');
}
