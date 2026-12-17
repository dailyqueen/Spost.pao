/**
 * =====================================================================
 * Excel / CSV Bulk Importer & Exporter (SheetJS + Native CSV Fallback)
 * รองรับการนำเข้าข้อมูลนักเรียนทั้งโรงเรียน และบุคลากรในสถานศึกษาทีเดียว
 * รองรับไฟล์ .xlsx, .xls, .csv พร้อมจับคู่หัวคอลัมน์ภาษาไทย/อังกฤษอัตโนมัติ
 * =====================================================================
 */

const ExcelHelper = (() => {
  const SPORTS_KNOWN = ['ฟุตบอล', 'ฟุตซอล', 'วอลเลย์บอล', 'ปันจักสีลัต', 'กรีฑา', 'ตะกร้อ'];
  const TALENTS_KNOWN = ['เกษตร', 'ดนตรี'];
  const DEFAULT_SCHOOL = 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';

  /** แปลง 2D array (aoa) เป็น Array of Objects โดยค้นหาแถวหัวตารางจริงอัตโนมัติ (ข้ามแถวชื่อหัวเรื่องด้านบนของไฟล์โรงเรียน) */
  function aoaToObjectsSmart(aoa) {
    if (!Array.isArray(aoa) || aoa.length < 2) return [];
    const headerHints = ['ชื่อ-สกุล', 'ชื่อ-นามสกุล', 'ชื่อสกุล', 'ชื่อจริง', 'ชื่อ', 'นามสกุล', 'รหัส', 'ตำแหน่ง', 'ระดับชั้น', 'name', 'firstname'];
    let headerIdx = 0;
    const scanLimit = Math.min(aoa.length, 10);
    for (let i = 0; i < scanLimit; i++) {
      const cells = (aoa[i] || []).map(c => String(c || '').trim().toLowerCase()).filter(Boolean);
      if (cells.length >= 2 && cells.some(c => headerHints.some(h => c.includes(h)))) {
        headerIdx = i;
        break;
      }
    }
    const headers = (aoa[headerIdx] || []).map((h, idx) => String(h || '').trim() || `Col${idx + 1}`);
    return aoa.slice(headerIdx + 1)
      .filter(r => Array.isArray(r) && r.some(c => String(c || '').trim() !== ''))
      .map(r => {
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h] = r[idx] !== undefined && r[idx] !== null ? String(r[idx]).trim() : '';
        });
        return obj;
      });
  }

  /** แปลง CSV text เป็น Array of Objects (รองรับแถวหัวเรื่องด้านบนและ UTF-8 / Windows-874 ภาษาไทย) */
  function parseCsvFallback(text) {
    const clean = text.replace(/^\uFEFF/, '');
    const rows = [];
    let cur = [], field = '', inQuotes = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"' && clean[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          cur.push(field.trim());
          field = '';
        } else if (ch === '\n' || ch === '\r') {
          if (ch === '\r' && clean[i + 1] === '\n') i++;
          cur.push(field.trim());
          if (cur.some(x => x !== '')) rows.push(cur);
          cur = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    if (field.length > 0 || cur.length > 0) {
      cur.push(field.trim());
      if (cur.some(x => x !== '')) rows.push(cur);
    }
    return aoaToObjectsSmart(rows);
  }

  /** ถอดรหัสไฟล์ CSV ภาษาไทยอัตโนมัติ (UTF-8 หรือ TIS-620/Windows-874 จาก MS Excel) */
  function decodeThaiCsvBuffer(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      try {
        return new TextDecoder('windows-874').decode(bytes);
      } catch {
        return new TextDecoder('utf-8').decode(bytes);
      }
    }
  }

  /** อ่านไฟล์ Excel (.xlsx / .xls) หรือ CSV เป็น JSON rows */
  function readSpreadsheetFile(file) {
    return new Promise((resolve, reject) => {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ได้'));

      // ไฟล์ .csv ให้อ่านเป็นข้อความ UTF-8 / Windows-874 โดยตรงเพื่อไม่ให้ภาษาไทยเพี้ยนใน SheetJS
      if (ext === 'csv') {
        reader.onload = ev => {
          try {
            const text = decodeThaiCsvBuffer(ev.target.result);
            const rows = parseCsvFallback(text);
            resolve({ sheetName: file.name, rows });
          } catch (err) {
            reject(new Error('ไม่สามารถอ่านไฟล์ CSV: ' + err.message));
          }
        };
        reader.readAsArrayBuffer(file);
        return;
      }

      if (typeof XLSX !== 'undefined') {
        reader.onload = ev => {
          try {
            const data = new Uint8Array(ev.target.result);
            const wb = XLSX.read(data, { type: 'array' });
            const firstSheetName = wb.SheetNames[0];
            const ws = wb.Sheets[firstSheetName];
            const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
            const rows = aoaToObjectsSmart(aoa);
            resolve({ sheetName: firstSheetName, rows });
          } catch (err) {
            reject(new Error('รูปแบบไฟล์ Excel ไม่ถูกต้อง: ' + err.message));
          }
        };
        reader.readAsArrayBuffer(file);
      } else {
        reject(new Error('ไม่พบไลบรารีอ่านไฟล์ .xlsx (กรุณาเชื่อมต่ออินเทอร์เน็ต หรือบันทึกไฟล์ Excel เป็น .CSV UTF-8 แล้วนำเข้าอีกครั้ง)'));
      }
    });
  }

  /** ค้นหาค่าจากหัวคอลัมน์ที่เป็นไปได้หลายรูปแบบ (ภาษาไทย/อังกฤษ) */
  function pickCol(row, candidates) {
    const keys = Object.keys(row);
    for (const cand of candidates) {
      const exact = keys.find(k => k.trim().toLowerCase() === cand.toLowerCase());
      if (exact !== undefined && String(row[exact]).trim() !== '') return String(row[exact]).trim();
    }
    for (const cand of candidates) {
      const partial = keys.find(k => k.trim().toLowerCase().includes(cand.toLowerCase()));
      if (partial !== undefined && String(row[partial]).trim() !== '') return String(row[partial]).trim();
    }
    return '';
  }

  /** ปรับรูปแบบระดับชั้น เช่น "4/1", "ม.4/2", "มัธยมศึกษาปีที่ 4" -> { grade: 'ม.4', room: '2' } */
  function normalizeGradeAndRoom(rawGrade, rawRoom) {
    let g = String(rawGrade || '').trim();
    let r = String(rawRoom || '').trim();

    // กรณีรวมห้องอยู่ในชั้น เช่น "ม.4/1" หรือ "4/2"
    const slashMatch = g.match(/([1-6])\s*\/\s*(\d+)/);
    if (slashMatch) {
      g = 'ม.' + slashMatch[1];
      if (!r) r = slashMatch[2];
    } else {
      const numMatch = g.match(/([1-6])/);
      if (numMatch) g = 'ม.' + numMatch[1];
      else if (!g) g = 'ม.1';
    }
    r = r.replace(/^ห้อง\s*/i, '').trim();
    return { grade: g, room: r || '-' };
  }

  /** ปรับชื่อโรงเรียนให้เป็นมาตรฐาน ๒ โรงเรียน */
  function normalizeSchool(rawSchool, fallbackSchool = DEFAULT_SCHOOL) {
    const s = String(rawSchool || '').trim();
    if (!s) return fallbackSchool || DEFAULT_SCHOOL;
    if (s.includes('เกาะแต้ว') || /^kt$/i.test(s)) return 'โรงเรียนเกาะแต้วพิทยาสรรค์';
    if (s.includes('สงขลา') || s.includes('อบจ') || s.includes('พิทยานุสรณ์') || /^skp$/i.test(s)) {
      return 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
    }
    return s;
  }

  /** แปลงข้อมูลแถวจาก Excel เป็นรายการนักเรียน / นักกีฬา */
  function mapStudentRows(rawRows, defaultGroupType = 'นักเรียนทั่วไป', todayStr = '', defaultSchool = DEFAULT_SCHOOL) {
    const mapped = [];
    rawRows.forEach((row, idx) => {
      const studentCode = pickCol(row, ['รหัสนักเรียน', 'เลขประจำตัว', 'รหัสประจำตัว', 'StudentCode', 'ID', 'รหัส']);
      let fullName = pickCol(row, ['ชื่อ-สกุล', 'ชื่อ-นามสกุล', 'ชื่อ - สกุล', 'ชื่อสกุล', 'ชื่อ นามสกุล', 'Name', 'FullName']);
      if (!fullName) {
        const prefix = pickCol(row, ['คำนำหน้า', 'คำนำหน้าชื่อ', 'Prefix', 'Title']);
        const first = pickCol(row, ['ชื่อ', 'ชื่อจริง', 'FirstName']);
        const last = pickCol(row, ['นามสกุล', 'สกุล', 'LastName']);
        fullName = `${prefix}${first}${last ? ' ' + last : ''}`.trim();
      }
      if (!fullName) return; // ข้ามแถวว่าง

      const rawGrade = pickCol(row, ['ระดับชั้น', 'ชั้น', 'Grade', 'Class']);
      const rawRoom = pickCol(row, ['ห้อง', 'ห้องเรียน', 'Room']);
      const { grade, room } = normalizeGradeAndRoom(rawGrade, rawRoom);

      const rawSchool = pickCol(row, ['โรงเรียน', 'สถานศึกษา', 'สังกัดโรงเรียน', 'School']);
      const school = normalizeSchool(rawSchool, defaultSchool);

      const rawSport = pickCol(row, ['ชนิดกีฬา', 'ความสามารถ', 'ความสามารถพิเศษ', 'กีฬา', 'Sport', 'Talent']);
      const rawType = pickCol(row, ['ประเภท', 'กลุ่ม', 'สถานะ', 'GroupType', 'Type']);
      const position = pickCol(row, ['ตำแหน่ง', 'รุ่น', 'สาขา', 'หมายเหตุ', 'Position']) || '-';

      let groupType = defaultGroupType;
      if (rawType.includes('ความสามารถ') || rawType.includes('เกษตร') || rawType.includes('ดนตรี') || (rawSport && TALENTS_KNOWN.some(t => rawSport.includes(t)))) {
        groupType = 'นักเรียนความสามารถพิเศษ';
      } else if (rawType.includes('นักกีฬา') || rawType.toLowerCase().includes('athlete')) {
        groupType = 'นักกีฬา';
      } else if (rawType.includes('ทั่วไป') || rawType.includes('นักเรียน')) {
        groupType = 'นักเรียนทั่วไป';
      } else if (rawSport && rawSport !== '-' && SPORTS_KNOWN.some(s => rawSport.includes(s))) {
        groupType = 'นักกีฬา';
      }

      mapped.push({
        ID: studentCode ? `STD-${studentCode}` : `STD-${Date.now()}-${idx}`,
        StudentCode: studentCode || `S${String(idx + 1).padStart(4, '0')}`,
        School: school,
        Name: fullName,
        Grade: grade,
        Room: room,
        GroupType: groupType,
        Sport: rawSport || (groupType === 'นักกีฬา' ? 'ฟุตบอล' : groupType === 'นักเรียนความสามารถพิเศษ' ? 'เกษตร' : '-'),
        Position: position,
        UpdatedAt: todayStr
      });
    });
    return mapped;
  }

  /** แปลงข้อมูลแถวจาก Excel เป็นรายการบุคลากรในสถานศึกษา (รองรับทั้ง ๒ โรงเรียน) */
  function mapStaffRows(rawRows, todayStr = '', defaultSchool = DEFAULT_SCHOOL) {
    const mapped = [];
    rawRows.forEach((row, idx) => {
      const staffCode = pickCol(row, ['รหัสบุคลากร', 'เลขประจำตัว', 'รหัสประจำตัว', 'รหัส', 'StaffCode', 'ID']);
      let fullName = pickCol(row, ['ชื่อ-สกุล', 'ชื่อ-นามสกุล', 'ชื่อ - สกุล', 'ชื่อ - นามสกุล', 'ชื่อสกุล', 'ชื่อ นามสกุล', 'Name', 'FullName']);
      if (!fullName) {
        const prefix = pickCol(row, ['คำนำหน้า', 'คำนำหน้าชื่อ', 'ยศ/คำนำหน้า', 'Prefix', 'Title']);
        const first = pickCol(row, ['ชื่อ', 'ชื่อจริง', 'FirstName']);
        const last = pickCol(row, ['นามสกุล', 'สกุล', 'LastName']);
        fullName = `${prefix}${first}${last ? ' ' + last : ''}`.trim();
      }
      if (!fullName) return;

      const rawSchool = pickCol(row, ['โรงเรียน', 'สถานศึกษา', 'สังกัดโรงเรียน', 'School']);
      const school = normalizeSchool(rawSchool, defaultSchool);
      const department = pickCol(row, ['กลุ่มสาระ', 'กลุ่มสาระ/ฝ่าย', 'ฝ่าย', 'สังกัด', 'แผนก', 'Department', 'กลุ่มงาน']) || 'ฝ่ายวิชาการ/ทั่วไป';
      const position = pickCol(row, ['ตำแหน่ง', 'วิทยฐานะ', 'Position', 'หน้าที่']) || 'ครู / บุคลากรทางการศึกษา';
      const sport = pickCol(row, ['ชนิดกีฬา', 'กีฬาที่ดูแล', 'ชนิดกีฬา/กิจกรรม', 'ความสามารถ', 'กีฬา', 'กิจกรรม', 'Sport']) || 'ออกกำลังกายทั่วไป';
      const phone = pickCol(row, ['เบอร์โทร', 'เบอร์ติดต่อ', 'โทรศัพท์', 'โทร', 'Phone', 'Tel']) || '-';

      const schoolTag = school.includes('เกาะแต้ว') ? 'KT' : 'SKP';
      mapped.push({
        ID: staffCode ? `STF-${schoolTag}-${staffCode}` : `STF-${Date.now()}-${idx}`,
        StaffCode: staffCode || `T${String(idx + 1).padStart(3, '0')}`,
        School: school,
        Name: fullName,
        Department: department,
        Position: position,
        Sport: sport,
        Phone: phone,
        GroupType: 'บุคลากร',
        UpdatedAt: todayStr
      });
    });
    return mapped;
  }

  /** ดาวน์โหลดไฟล์ต้นแบบ Excel (.xlsx หรือ .csv fallback) */
  function downloadTemplate(kind = 'students') {
    const isStaff = kind === 'staff';
    const headers = isStaff
      ? ['รหัสบุคลากร', 'โรงเรียน', 'คำนำหน้า', 'ชื่อ', 'นามสกุล', 'กลุ่มสาระ/ฝ่าย', 'ตำแหน่ง', 'ชนิดกีฬา/กิจกรรม', 'เบอร์โทร']
      : ['รหัสนักเรียน', 'โรงเรียน', 'คำนำหน้า', 'ชื่อ', 'นามสกุล', 'ระดับชั้น', 'ห้อง', 'ประเภท', 'ชนิดกีฬา/ความสามารถ', 'ตำแหน่ง/สาขา'];
    const samples = isStaff
      ? [
          ['T001', 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', 'นาย', 'ทรงยศ', 'ราญฎร', 'ผู้บริหารสถานศึกษา', 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์', 'วิ่งเพื่อสุขภาพ', '081-000-0001'],
          ['T002', 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', 'นางสาว', 'นัฏฐากานต์', 'ทิพย์สุราษฎร์', 'งานพัฒนาการกีฬา', 'ผู้ช่วยนักพัฒนาการกีฬา', 'ออกกำลังกายทั่วไป', '081-000-0002'],
          ['T003', 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', 'นาย', 'วิชัย', 'พลศึกษา', 'กลุ่มสาระสุขศึกษาและพลศึกษา', 'ครูผู้ฝึกสอนฟุตบอล', 'ฟุตบอล', '081-000-0003'],
          ['KT-T01', 'โรงเรียนเกาะแต้วพิทยาสรรค์', 'นาย', 'ทรงยศ', 'ราญฎร', 'ผู้บริหารสถานศึกษา', 'รักษาการผู้อำนวยการโรงเรียนเกาะแต้วพิทยาสรรค์', 'ออกกำลังกายทั่วไป', '081-000-0001'],
          ['KT-T02', 'โรงเรียนเกาะแต้วพิทยาสรรค์', 'นางสาว', 'สุภาภรณ์', 'รักษ์เกษตร', 'กลุ่มสาระการงานอาชีพ', 'ครูผู้ดูแลความสามารถพิเศษด้านเกษตร', 'เกษตร', '081-000-0004'],
          ['KT-T03', 'โรงเรียนเกาะแต้วพิทยาสรรค์', 'นาย', 'กิตติศักดิ์', 'คีตดนตรี', 'กลุ่มสาระศิลปะ', 'ครูผู้ดูแลความสามารถพิเศษด้านดนตรี', 'ดนตรี', '081-000-0005']
        ]
      : [
          ['69001', 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', 'นาย', 'ธนกฤต', 'สุขสวัสดิ์', 'ม.4', '1', 'นักกีฬา', 'ฟุตบอล', 'กองกลาง'],
          ['69002', 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', 'นางสาว', 'กัญญาวีร์', 'รัตนพันธ์', 'ม.3', '2', 'นักกีฬา', 'วอลเลย์บอล', 'หัวเสา'],
          ['69201', 'โรงเรียนเกาะแต้วพิทยาสรรค์', 'นาย', 'ภูวนาท', 'เกษตรรุ่งเรือง', 'ม.4', '1', 'นักเรียนความสามารถพิเศษ', 'เกษตร', 'เกษตรอินทรีย์'],
          ['69202', 'โรงเรียนเกาะแต้วพิทยาสรรค์', 'นางสาว', 'พิมพ์ชนก', 'เสียงไพเราะ', 'ม.5', '2', 'นักเรียนความสามารถพิเศษ', 'ดนตรี', 'ดนตรีไทย/สากล']
        ];

    const fileName = isStaff ? 'SKP_KT_Template_Staff_บุคลากร_2โรงเรียน' : 'SKP_Template_Students_นักเรียนทั้งโรงเรียน';

    if (typeof XLSX !== 'undefined') {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([headers, ...samples]);
      ws['!cols'] = headers.map(() => ({ wch: 18 }));
      XLSX.utils.book_append_sheet(wb, ws, isStaff ? 'Staff' : 'Students');
      XLSX.writeFile(wb, `${fileName}.xlsx`);
    } else {
      const csv = '\ufeff' + [headers, ...samples].map(r => r.map(v => `"${v}"`).join(',')).join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileName}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  /** ส่งออกรายงานสรุปผลเป็นไฟล์ Excel หลายชีต (.xlsx) */
  function exportMultiSheetExcel(sheetsData, fileBaseName) {
    if (typeof XLSX === 'undefined') {
      return false;
    }
    const wb = XLSX.utils.book_new();
    sheetsData.forEach(sh => {
      const ws = XLSX.utils.json_to_sheet(sh.rows.length ? sh.rows : [{ หมายเหตุ: 'ไม่มีข้อมูลในช่วงวันและเวลาที่เลือก' }]);
      XLSX.utils.book_append_sheet(wb, ws, sh.name.slice(0, 31));
    });
    XLSX.writeFile(wb, `${fileBaseName}.xlsx`);
    return true;
  }

  return {
    readSpreadsheetFile,
    mapStudentRows,
    mapStaffRows,
    downloadTemplate,
    exportMultiSheetExcel
  };
})();
