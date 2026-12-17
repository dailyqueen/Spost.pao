/**
 * =====================================================================
 * ระบบฐานข้อมูลงานพัฒนาการกีฬา และระบบงานสารบรรณราชการ
 * โรงเรียนอบจ.สงขลาพิทยานุสรณ์
 * ผู้รับผิดชอบ: นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์ (ผู้ช่วยนักพัฒนาการกีฬา)
 * Google Apps Script Backend (Code.gs) - Version 2.0
 * =====================================================================
 */

const DEFAULT_RECORDER = 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์ (ผู้ช่วยนักพัฒนาการกีฬา)';

const SHEET_CONFIG = {
  ATHLETES: {
    name: 'Athletes_Students',
    headers: ['ID', 'StudentCode', 'School', 'Name', 'GroupType', 'Grade', 'Room', 'Sport', 'Position', 'UpdatedAt']
  },
  STAFF: {
    name: 'School_Staff',
    headers: ['ID', 'StaffCode', 'School', 'Name', 'Department', 'Position', 'Sport', 'Phone', 'GroupType', 'UpdatedAt']
  },
  FITNESS: {
    name: 'Fitness_DPE',
    headers: ['ID', 'AthleteID', 'School', 'GroupType', 'Name', 'Grade', 'Sport', 'AcademicYear', 'Semester', 'Round', 'Date', 'Time', 'SitAndReach', 'PushUp30s', 'SitUp60s', 'ShuttleRun', 'Run800_1000', 'DPERating', 'RecordedBy']
  },
  FITDAYS: {
    name: 'Fitdays_BodyComp',
    headers: ['ID', 'AthleteID', 'School', 'GroupType', 'Name', 'Grade', 'Sport', 'Date', 'Time', 'Weight', 'BMI', 'BodyFatPct', 'MuscleMass', 'VisceralFat', 'WaterPct', 'BMR', 'BodyAge', 'RecordedBy']
  },
  PSYCHOLOGY: {
    name: 'Psychology_RPE',
    headers: ['ID', 'AthleteID', 'School', 'Competition', 'GroupType', 'Name', 'Grade', 'Sport', 'Phase', 'Date', 'Time', 'RPE', 'Mood', 'SleepHours', 'Note', 'RecordedBy']
  },
  INJURIES: {
    name: 'Injuries_RTP',
    headers: ['ID', 'AthleteID', 'School', 'GroupType', 'Name', 'Grade', 'Sport', 'Date', 'Time', 'InjuryArea', 'Severity', 'RTPStatus', 'Treatment', 'RecordedBy']
  },
  GYM_PM: {
    name: 'Gym_Usage_PM',
    headers: ['ID', 'Date', 'TimeRange', 'School', 'Sport', 'Grade', 'AthleteCount', 'UserNames', 'CleaningStatus', 'CleaningDetail', 'EquipmentChecked', 'PMStatus', 'IssueNote', 'RecordedBy']
  },
  NUTRITION: {
    name: 'Nutrition_Daily',
    headers: ['ID', 'Date', 'Time', 'Meal', 'Menu', 'Calories', 'ProteinG', 'CarbsG', 'FatG', 'DohRating', 'DohRatio', 'TargetGroup', 'Note', 'PhotoData', 'RecordedBy']
  },
  ACTIVITY_PHOTOS: {
    name: 'Activity_Photos_Appendix',
    headers: ['ID', 'Date', 'Category', 'Title', 'Caption', 'IncludeInAppendix', 'ImageData', 'RecordedBy']
  },
  OFFICIAL_DOCS: {
    name: 'Official_Saraban_Docs',
    headers: ['ID', 'DocNo', 'DocType', 'DocDate', 'Subject', 'Recipient', 'Score', 'BodySnapshot', 'SavedAt', 'RecordedBy']
  },
  MONTHLY_REPORTS: {
    name: 'Monthly_Reports_Log',
    headers: ['ID', 'MonthKey', 'MonthLabel', 'School', 'Title', 'Period', 'Author', 'SubmittedAt', 'RecordedBy']
  },
  COMPETITIONS: {
    name: 'Competitions_List',
    headers: ['ID', 'Name', 'School', 'Sport', 'DateFrom', 'DateTo', 'Venue', 'CreatedAt', 'RecordedBy']
  }
};

/**
 * เปิดหน้าเว็บแอปพลิเคชัน หรือตอบกลับข้อมูล JSON API สำหรับเว็บ GitHub Pages / มือถือ / แท็บเล็ต
 * - GET ?action=getAll  -> ส่งข้อมูลทั้งหมด 12 ชีตเป็น JSON (รองรับการซิงค์ทุกอุปกรณ์)
 * - GET ปกติ            -> เปิดหน้าเว็บ Index.html
 */
function doGet(e) {
  setupSheetsIfNeeded();
  if (e && e.parameter && e.parameter.action) {
    const action = String(e.parameter.action);
    try {
      if (action === 'getAll') {
        return ContentService
          .createTextOutput(JSON.stringify({ status: 'ok', data: getAllDashboardData(), updatedAt: new Date().toISOString() }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      if (action === 'ping') {
        return ContentService
          .createTextOutput(JSON.stringify({ status: 'ok', message: 'SKP Sports Cloud API Ready', sheets: Object.keys(SHEET_CONFIG).length }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    } catch (err) {
      return ContentService
        .createTextOutput(JSON.stringify({ status: 'error', message: err.message }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('งานพัฒนาการกีฬา & งานสารบรรณ โรงเรียนอบจ.สงขลาพิทยานุสรณ์')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * รับคำสั่งบันทึก/แก้ไข/ลบ/นำเข้าแบบกลุ่มจากทุกอุปกรณ์ (GitHub Pages / โน้ตบุ๊ค / โทรศัพท์ / แท็บเล็ต)
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action || '';
    let result = { status: 'ok' };

    if (action === 'saveRecord') {
      result = saveRecord(body.moduleKey, body.record || {});
    } else if (action === 'updateRecord') {
      result = updateRecord(body.moduleKey, body.record || {});
    } else if (action === 'deleteRecord') {
      result = deleteRecord(body.moduleKey, body.id);
    } else if (action === 'bulkSaveRecords') {
      result = bulkSaveRecords(body.moduleKey, body.records || []);
    } else if (action === 'restoreFullDatabase') {
      result = restoreFullDatabase(body.db || {});
    } else {
      result = { status: 'error', message: 'Unknown action: ' + action };
    }

    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * สร้างชีตและหัวตารางอัตโนมัติหากยังไม่มีในไฟล์ Google Sheets
 */
function setupSheetsIfNeeded() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEET_CONFIG).forEach(key => {
    const cfg = SHEET_CONFIG[key];
    let sheet = ss.getSheetByName(cfg.name);
    if (!sheet) {
      sheet = ss.insertSheet(cfg.name);
      sheet.getRange(1, 1, 1, cfg.headers.length).setValues([cfg.headers]);
      sheet.getRange(1, 1, 1, cfg.headers.length)
        .setBackground('#1e3a8a')
        .setFontColor('#ffffff')
        .setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
  return { status: 'ok', message: 'เตรียมโครงสร้างฐานข้อมูล 11 ชีตเรียบร้อยแล้ว' };
}

/**
 * แปลงค่า Date / Time จาก Google Sheets อย่างแม่นยำ (ป้องกันบั๊ก 1899-12-30 ในคอลัมน์เวลา)
 */
function formatCellValue_(headerName, val, tz) {
  if (val instanceof Date) {
    if (headerName === 'Time') {
      return Utilities.formatDate(val, tz, 'HH:mm');
    }
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return val;
}

/**
 * ดึงข้อมูลทั้งหมดจากทุกชีตส่งไปยังหน้าแดชบอร์ด
 */
function getAllDashboardData() {
  setupSheetsIfNeeded();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = Session.getScriptTimeZone();
  const result = {};

  Object.keys(SHEET_CONFIG).forEach(key => {
    const cfg = SHEET_CONFIG[key];
    const sheet = ss.getSheetByName(cfg.name);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      result[key] = [];
      return;
    }
    const values = sheet.getRange(2, 1, lastRow - 1, cfg.headers.length).getValues();
    result[key] = values.map(row => {
      const obj = {};
      cfg.headers.forEach((h, idx) => {
        obj[h] = formatCellValue_(h, row[idx], tz);
      });
      return obj;
    }).reverse(); // รายการล่าสุดอยู่ด้านบน
  });

  return result;
}

/**
 * บันทึกข้อมูลใหม่ลงในชีตที่ระบุ (ใช้ LockService ป้องกันข้อมูลชนกันเมื่อนักเรียนกรอกพร้อมกัน)
 */
function saveRecord(moduleKey, recordObj) {
  const cfg = SHEET_CONFIG[moduleKey];
  if (!cfg) throw new Error('ไม่พบโมดูลที่ระบุ: ' + moduleKey);

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(cfg.name);
    if (!sheet) {
      setupSheetsIfNeeded();
      sheet = ss.getSheetByName(cfg.name);
    }

    if (!recordObj.ID) {
      recordObj.ID = moduleKey.substring(0, 3) + '-' + new Date().getTime();
    }
    if (cfg.headers.indexOf('RecordedBy') !== -1 && !recordObj.RecordedBy) {
      recordObj.RecordedBy = DEFAULT_RECORDER;
    }
    if (cfg.headers.indexOf('UpdatedAt') !== -1 && !recordObj.UpdatedAt) {
      recordObj.UpdatedAt = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    }

    const rowValues = cfg.headers.map(h => {
      let val = recordObj[h] !== undefined && recordObj[h] !== null ? recordObj[h] : '';
      // ป้องกันข้อจำกัด Google Sheets (50,000 ตัวอักษร/เซลล์) กรณีภาพขนาดใหญ่
      if (typeof val === 'string' && val.length > 48000) {
        val = '';
      }
      return val;
    });
    sheet.appendRow(rowValues);
    return { status: 'success', id: recordObj.ID, data: recordObj };
  } finally {
    lock.releaseLock();
  }
}

/**
 * บันทึกข้อมูลแบบกลุ่ม (สำหรับนำเข้าไฟล์ Excel นักเรียนทั้งโรงเรียน หรือบุคลากรทีเดียว)
 */
function bulkSaveRecords(moduleKey, recordsArray) {
  const cfg = SHEET_CONFIG[moduleKey];
  if (!cfg) throw new Error('ไม่พบโมดูลที่ระบุ: ' + moduleKey);
  if (!Array.isArray(recordsArray) || recordsArray.length === 0) {
    return { status: 'empty', count: 0 };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(cfg.name);
    if (!sheet) {
      setupSheetsIfNeeded();
      sheet = ss.getSheetByName(cfg.name);
    }

    const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    const rowsToInsert = recordsArray.map((rec, idx) => {
      if (!rec.ID) rec.ID = moduleKey.substring(0, 3) + '-' + new Date().getTime() + '-' + idx;
      if (cfg.headers.indexOf('UpdatedAt') !== -1 && !rec.UpdatedAt) rec.UpdatedAt = today;
      if (cfg.headers.indexOf('RecordedBy') !== -1 && !rec.RecordedBy) rec.RecordedBy = DEFAULT_RECORDER;
      return cfg.headers.map(h => {
        let val = rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
        if (typeof val === 'string' && val.length > 48000) val = '';
        return val;
      });
    });

    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rowsToInsert.length, cfg.headers.length).setValues(rowsToInsert);
    return { status: 'success', count: rowsToInsert.length };
  } finally {
    lock.releaseLock();
  }
}

/**
 * แก้ไขข้อมูลเดิมตาม ID (เฉพาะโหมด Admin)
 */
function updateRecord(moduleKey, recordObj) {
  const cfg = SHEET_CONFIG[moduleKey];
  if (!cfg) throw new Error('ไม่พบโมดูลที่ระบุ: ' + moduleKey);
  if (!recordObj || !recordObj.ID) throw new Error('ต้องระบุ ID ของรายการที่จะแก้ไข');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(cfg.name);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return { status: 'not_found' };

    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(r => String(r[0]));
    const rowIndex = ids.indexOf(String(recordObj.ID));
    if (rowIndex === -1) return { status: 'not_found' };

    const existingRow = sheet.getRange(rowIndex + 2, 1, 1, cfg.headers.length).getValues()[0];
    const mergedRow = cfg.headers.map((h, idx) =>
      recordObj[h] !== undefined ? recordObj[h] : existingRow[idx]
    );
    sheet.getRange(rowIndex + 2, 1, 1, cfg.headers.length).setValues([mergedRow]);
    return { status: 'updated', id: recordObj.ID };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ลบข้อมูลตาม ID (เฉพาะโหมด Admin)
 */
function deleteRecord(moduleKey, id) {
  const cfg = SHEET_CONFIG[moduleKey];
  if (!cfg) throw new Error('ไม่พบโมดูลที่ระบุ: ' + moduleKey);

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(cfg.name);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return { status: 'not_found' };

    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(r => String(r[0]));
    const rowIndex = ids.indexOf(String(id));
    if (rowIndex === -1) return { status: 'not_found' };

    sheet.deleteRow(rowIndex + 2);
    return { status: 'deleted', id: id };
  } finally {
    lock.releaseLock();
  }
}

/**
 * กู้คืนฐานข้อมูลทั้งหมดจากไฟล์สำรอง JSON ขึ้น Google Sheets ครบทุกชีตในครั้งเดียว
 */
function restoreFullDatabase(fullDbObj) {
  if (!fullDbObj || typeof fullDbObj !== 'object') {
    throw new Error('รูปแบบข้อมูลสำรองไม่ถูกต้อง');
  }
  setupSheetsIfNeeded();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    let totalRows = 0;

    Object.keys(SHEET_CONFIG).forEach(key => {
      const cfg = SHEET_CONFIG[key];
      const sheet = ss.getSheetByName(cfg.name);
      if (!sheet) return;
      const list = Array.isArray(fullDbObj[key]) ? fullDbObj[key] : [];
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        sheet.getRange(2, 1, lastRow - 1, cfg.headers.length).clearContent();
      }
      if (list.length === 0) return;

      const rows = list.map((rec, idx) => {
        if (!rec.ID) rec.ID = key.substring(0, 3) + '-' + new Date().getTime() + '-' + idx;
        if (cfg.headers.indexOf('UpdatedAt') !== -1 && !rec.UpdatedAt) rec.UpdatedAt = today;
        if (cfg.headers.indexOf('RecordedBy') !== -1 && !rec.RecordedBy) rec.RecordedBy = DEFAULT_RECORDER;
        return cfg.headers.map(h => {
          let val = rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
          if (typeof val === 'string' && val.length > 48000) val = '';
          return val;
        });
      });
      sheet.getRange(2, 1, rows.length, cfg.headers.length).setValues(rows);
      totalRows += rows.length;
    });

    return { status: 'restored', totalRows: totalRows };
  } finally {
    lock.releaseLock();
  }
}

/**
 * เพิ่มข้อมูลตัวอย่างเริ่มต้น (Seed Sample Data) ครบทุกโมดูล (รองรับ 2 โรงเรียน, 3 ปีการศึกษา, จิตวิทยาแข่งขัน, ฟิตเนสรายวัน)
 */
function seedInitialData() {
  setupSheetsIfNeeded();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const athletesSheet = ss.getSheetByName(SHEET_CONFIG.ATHLETES.name);
  if (athletesSheet.getLastRow() > 1) {
    return { status: 'skipped', message: 'มีข้อมูลในระบบอยู่แล้ว' };
  }

  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const SKP = 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  const KT = 'โรงเรียนเกาะแต้วพิทยาสรรค์';
  const samples = {
    ATHLETES: [
      ['ATH-01', '69001', SKP, 'นายธนกฤต สุขสวัสดิ์', 'นักกีฬา', 'ม.4', '1', 'ฟุตบอล', 'กองกลาง', today],
      ['ATH-02', '69002', SKP, 'นายพีรพัฒน์ จันทร์แก้ว', 'นักกีฬา', 'ม.5', '2', 'ฟุตซอล', 'ตัวเป้า (Pivot)', today],
      ['ATH-03', '69003', SKP, 'นางสาวกัญญาวีร์ รัตนพันธ์', 'นักกีฬา', 'ม.3', '1', 'วอลเลย์บอล', 'หัวเสา (OH)', today],
      ['KT-01', '69201', KT, 'นายภูวนาท เกษตรรุ่งเรือง', 'นักเรียนความสามารถพิเศษ', 'ม.4', '1', 'เกษตร', 'เกษตรอินทรีย์', today],
      ['KT-02', '69202', KT, 'นางสาวพิมพ์ชนก เสียงไพเราะ', 'นักเรียนความสามารถพิเศษ', 'ม.5', '2', 'ดนตรี', 'ดนตรีไทย/สากล', today]
    ],
    STAFF: [
      ['STF-01', 'T001', 'นายวิชัย พลศึกษา', 'กลุ่มสาระสุขศึกษาและพลศึกษา', 'ครูผู้ฝึกสอนฟุตบอล', 'ฟุตบอล', '081-234-5678', 'บุคลากร', today],
      ['STF-02', 'T002', 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์', 'งานพัฒนาการกีฬา', 'ผู้ช่วยนักพัฒนาการกีฬา', 'ออกกำลังกายทั่วไป', '089-876-5432', 'บุคลากร', today]
    ],
    FITNESS: [
      ['FIT-001', 'ATH-01', SKP, 'นักกีฬา', 'นายธนกฤต สุขสวัสดิ์', 'ม.4', 'ฟุตบอล', '2569', 'ภาคเรียนที่ 1', 'ครั้งที่ 1', today, '16:15', 18, 34, 46, 9.8, '03:15', 'ดีมาก', DEFAULT_RECORDER],
      ['FIT-002', 'KT-01', KT, 'นักเรียนความสามารถพิเศษ', 'นายภูวนาท เกษตรรุ่งเรือง', 'ม.4', 'เกษตร', '2569', 'ภาคเรียนที่ 1', 'ครั้งที่ 1', today, '15:20', 16, 28, 39, 10.4, '03:38', 'ดี', DEFAULT_RECORDER]
    ],
    FITDAYS: [
      ['FD-001', 'ATH-01', SKP, 'นักกีฬา', 'นายธนกฤต สุขสวัสดิ์', 'ม.4', 'ฟุตบอล', today, '15:45', 62.5, 20.8, 11.4, 52.1, 3, 62.5, 1680, 16, DEFAULT_RECORDER]
    ],
    PSYCHOLOGY: [
      ['PSY-001', 'ATH-01', SKP, 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', 'นักกีฬา', 'นายธนกฤต สุขสวัสดิ์', 'ม.4', 'ฟุตบอล', 'ก่อนแข่ง (Pre-Competition)', today, '08:30', 3, 'มุ่งมั่นสูง', 8.5, 'พร้อมแข่งขัน', DEFAULT_RECORDER],
      ['PSY-002', 'ATH-01', SKP, 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', 'นักกีฬา', 'นายธนกฤต สุขสวัสดิ์', 'ม.4', 'ฟุตบอล', 'ระหว่างแข่ง (During Competition)', today, '10:15', 7, 'มุ่งมั่นสูง', 8.5, 'คุมอารมณ์ได้ดี', DEFAULT_RECORDER],
      ['PSY-003', 'ATH-01', SKP, 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', 'นักกีฬา', 'นายธนกฤต สุขสวัสดิ์', 'ม.4', 'ฟุตบอล', 'หลังแข่ง (Post-Competition)', today, '11:45', 8, 'เหนื่อยล้าปานกลาง', 8.5, 'คูลดาวน์เรียบร้อย', DEFAULT_RECORDER]
    ],
    INJURIES: [
      ['INJ-001', 'ATH-02', SKP, 'นักกีฬา', 'นายพีรพัฒน์ จันทร์แก้ว', 'ม.5', 'ฟุตซอล', today, '17:30', 'ข้อเท้าขวาแพลงเล็กน้อย', 'เล็กน้อย (ระดับ 1)', 'ฝึกฟื้นฟู (Rehab)', 'ประคบเย็น พันผ้ายืด งดปะทะ 3 วัน', DEFAULT_RECORDER]
    ],
    GYM_PM: [
      ['PM-001', today, '16:00 - 18:00', SKP, 'ฟุตบอล / ฟุตซอล', 'ม.4 - ม.5', 3, 'นายธนกฤต สุขสวัสดิ์, นายพีรพัฒน์ จันทร์แก้ว, นางสาวกัญญาวีร์ รัตนพันธ์', 'ทำความสะอาดเรียบร้อย', 'เช็ดเบาะและด้ามจับด้วยน้ำยาฆ่าเชื้อ กวาดถูพื้นยางเรียบร้อย', 'ลู่วิ่งไฟฟ้า 4 เครื่อง, ชุดดัมเบล, บาร์เบล', 'ปกติพร้อมใช้งาน', 'ตรวจสอบความตึงสายพานและน็อตยึดเรียบร้อย', DEFAULT_RECORDER]
    ],
    NUTRITION: [
      ['NUT-001', today, '12:00', 'มื้อกลางวัน', 'ข้าวกล้อง + อกไก่ย่างไม่ติดหนัง + ผัดผักรวม + กล้วยน้ำว้า', 550, 36, 65, 10, 'ดีเยี่ยม (ผ่านเกณฑ์ 2:1:1 กรมอนามัย)', 'ผัก 2 : ข้าว-แป้ง 1 : เนื้อสัตว์ 1', 'นักกีฬาทุกชนิดกีฬา (ม.1-ม.6)', 'ผ่านเกณฑ์จานอาหารสุขภาพ 2:1:1 และลดหวาน-มัน-เค็ม 6:6:1', '', DEFAULT_RECORDER]
    ],
    ACTIVITY_PHOTOS: [
      ['ACT-001', today, 'ทดสอบสมรรถภาพ (DPE)', 'การทดสอบสมรรถภาพทางกายตามเกณฑ์กรมพลศึกษา', 'ดำเนินการทดสอบ ณ สนามกีฬาโรงเรียนอบจ.สงขลาพิทยานุสรณ์', true, '', DEFAULT_RECORDER]
    ],
    OFFICIAL_DOCS: [
      ['DOC-001', 'สข ๕๑๐๑๓/๐๐๑', 'memo', '๘ ธันวาคม ๒๕๖๙', 'รายงานผลการดำเนินงานด้านวิทยาศาสตร์การกีฬาและพัฒนาศักยภาพนักกีฬา ประจำเดือน', 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์', 100, '', today, DEFAULT_RECORDER]
    ]
  };

  Object.keys(samples).forEach(key => {
    const sheet = ss.getSheetByName(SHEET_CONFIG[key].name);
    const rows = samples[key];
    if (rows && rows.length > 0) {
      sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
    }
  });

  return { status: 'seeded', message: 'เพิ่มข้อมูลตัวอย่างครบทุกโมดูลเรียบร้อยแล้ว' };
}
