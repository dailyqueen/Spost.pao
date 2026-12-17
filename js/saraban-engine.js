/**
 * =====================================================================
 * Thai Government Official Correspondence Engine (Saraban Skills)
 * ระบบงานสารบรรณและตรวจสอบหนังสือราชการไทยอัจฉริยะ
 * อ้างอิง: ระเบียบสำนักนายกรัฐมนตรี ว่าด้วยงานสารบรรณ พ.ศ. ๒๕๒๖
 *         และที่แก้ไขเพิ่มเติม (ฉบับที่ ๒ พ.ศ. ๒๕๔๘, ฉบับที่ ๓ พ.ศ. ๒๕๖๐, ฉบับที่ ๔ พ.ศ. ๒๕๖๔)
 * หน่วยงาน: งานพัฒนาการกีฬา โรงเรียนอบจ.สงขลาพิทยานุสรณ์
 * =====================================================================
 */

const SarabanEngine = (() => {
  const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
  const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];

  const INFORMAL_WORDS = [
    { bad: 'เช็ค', good: 'ตรวจสอบ' },
    { bad: 'เช็ก', good: 'ตรวจสอบ' },
    { bad: 'เซฟ', good: 'บันทึก' },
    { bad: 'อัพเดท', good: 'ปรับปรุงข้อมูลให้เป็นปัจจุบัน' },
    { bad: 'อัปเดต', good: 'ปรับปรุงข้อมูลให้เป็นปัจจุบัน' },
    { bad: 'โอเค', good: 'เรียบร้อย / เห็นชอบ' },
    { bad: 'น.ส.', good: 'นางสาว (ใช้คำนำหน้าชื่อเต็ม)' },
    { bad: 'ฟิตเนส', good: 'ห้องออกกำลังกาย (หรือระบุคำไทยกำกับ)' }
  ];

  /** แปลงตัวเลขอารบิกเป็นเลขไทย (ยกเว้นอีเมลและลิงก์เว็บ) */
  function toThaiDigits(input) {
    if (input === null || input === undefined) return '';
    const str = String(input);
    // Preserve emails and URLs while converting everything else
    const tokenRegex = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|https?:\/\/[^\s]+)/g;
    const parts = str.split(tokenRegex);
    return parts.map((part, idx) => {
      if (idx % 2 === 1) return part; // matched email or URL
      return part.replace(/[0-9]/g, d => THAI_DIGITS[Number(d)]);
    }).join('');
  }

  /** แปลงวันที่ YYYY-MM-DD เป็นรูปแบบราชการไทย */
  function formatThaiDate(dateStr, includeBEWord = false) {
    const d = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
    if (isNaN(d.getTime())) return '';
    const day = toThaiDigits(d.getDate());
    const month = THAI_MONTHS[d.getMonth()];
    const year = toThaiDigits(d.getFullYear() + 543);
    return includeBEWord ? `${day} ${month} พ.ศ. ${year}` : `${day} ${month} ${year}`;
  }

  /** คืนค่าชื่อเดือนและปี พ.ศ. เป็นเลขไทย */
  function formatThaiMonthYear(dateStr) {
    const d = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
    if (isNaN(d.getTime())) return '';
    return `${THAI_MONTHS[d.getMonth()]} ${toThaiDigits(d.getFullYear() + 543)}`;
  }

  function getCurrentThaiYear() {
    return toThaiDigits(new Date().getFullYear() + 543);
  }

  /** กรองข้อมูลตามช่วงระยะเวลาและโรงเรียนที่เลือกสำหรับงานสารบรรณ */
  function filterRecordsByPeriod(list, periodOpts = {}) {
    const { dateFrom, dateTo, school } = periodOpts || {};
    return (list || []).filter(item => {
      if (school && school !== 'ALL') {
        const itemSchool = item.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
        if (itemSchool !== school) return false;
      }
      if (dateFrom && item.Date && String(item.Date) < String(dateFrom)) return false;
      if (dateTo && item.Date && String(item.Date) > String(dateTo)) return false;
      return true;
    });
  }

  /** แปลงช่วงวันที่เป็นข้อความราชการไทย (เลขไทย) */
  function formatPeriodText(periodOpts = {}) {
    const { dateFrom, dateTo, periodLabel } = periodOpts || {};
    if (periodLabel) return toThaiDigits(periodLabel);
    if (dateFrom && dateTo) {
      if (dateFrom === dateTo) return `ประจำวันที่ ${formatThaiDate(dateFrom, false)}`;
      return `ระหว่างวันที่ ${formatThaiDate(dateFrom, false)} ถึงวันที่ ${formatThaiDate(dateTo, false)}`;
    }
    if (dateFrom) return `ตั้งแต่วันที่ ${formatThaiDate(dateFrom, false)} เป็นต้นไป`;
    if (dateTo) return `จนถึงวันที่ ${formatThaiDate(dateTo, false)}`;
    return `ประจำเดือน${formatThaiMonthYear(new Date().toISOString().split('T')[0])}`;
  }

  /** สร้างชุดสรุปสถิติจากฐานข้อมูลกีฬา (รองรับการกรองช่วงเวลารายงานผล & โรงเรียน) */
  function buildStatsSummary(db, selectedPhotoCount = 0, periodOpts = {}) {
    const school = periodOpts?.school || 'ALL';
    const athletes = (db.ATHLETES || []).filter(a => school === 'ALL' || (a.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์') === school);
    const fit = filterRecordsByPeriod(db.FITNESS, periodOpts);
    const fd = filterRecordsByPeriod(db.FITDAYS, periodOpts);
    const psy = filterRecordsByPeriod(db.PSYCHOLOGY, periodOpts);
    const inj = filterRecordsByPeriod(db.INJURIES, periodOpts);
    const gym = filterRecordsByPeriod(db.GYM_PM, { dateFrom: periodOpts?.dateFrom, dateTo: periodOpts?.dateTo });
    const nut = filterRecordsByPeriod(db.NUTRITION, { dateFrom: periodOpts?.dateFrom, dateTo: periodOpts?.dateTo });
    const photos = filterRecordsByPeriod(db.ACTIVITY_PHOTOS, { dateFrom: periodOpts?.dateFrom, dateTo: periodOpts?.dateTo });

    const goodCnt = fit.filter(x => x.DPERating === 'ดีมาก' || x.DPERating === 'ดี').length;
    const fitPct = fit.length ? Math.round((goodCnt / fit.length) * 100) : 0;
    const avgRpe = psy.length
      ? (psy.reduce((s, x) => s + Number(x.RPE || 0), 0) / psy.length).toFixed(1)
      : '0.0';
    const activeInj = inj.filter(x => !String(x.RTPStatus || '').includes('หายปกติ')).length;
    const pmIssues = gym.filter(x => !String(x.PMStatus || '').includes('ปกติ'));
    const gymTotalUsers = gym.reduce((s, x) => s + Number(x.AthleteCount || 0), 0);
    const gymCleanDone = gym.filter(x => String(x.CleaningStatus || 'ทำความสะอาดเรียบร้อย').includes('เรียบร้อย')).length;
    const dohPass = nut.filter(x => String(x.DohRating || '').includes('ดีเยี่ยม') || String(x.DohRating || '').includes('เหมาะสม')).length;
    const dohPct = nut.length ? Math.round((dohPass / nut.length) * 100) : 0;
    const talentCount = athletes.filter(a => a.Sport === 'เกษตร' || a.Sport === 'ดนตรี').length;

    return {
      athleteCount: toThaiDigits(athletes.length),
      talentCount: toThaiDigits(talentCount),
      fitCount: toThaiDigits(fit.length),
      fdCount: toThaiDigits(fd.length),
      fitPct: toThaiDigits(fitPct),
      psyCount: toThaiDigits(psy.length),
      avgRpe: toThaiDigits(avgRpe),
      injTotal: toThaiDigits(inj.length),
      activeInj: toThaiDigits(activeInj),
      pmCount: toThaiDigits(gym.length),
      gymTotalUsers: toThaiDigits(gymTotalUsers),
      gymCleanDone: toThaiDigits(gymCleanDone),
      pmIssueCount: toThaiDigits(pmIssues.length),
      pmIssuesList: pmIssues,
      nutCount: toThaiDigits(nut.length),
      dohPct: toThaiDigits(dohPct),
      photoCount: toThaiDigits(selectedPhotoCount || photos.length)
    };
  }

  /** แม่แบบหนังสือราชการงานพัฒนาการกีฬา ๖ รูปแบบมาตรฐาน (รองรับชื่อ-ตำแหน่ง ผอ. และช่วงเวลารายงานผล) */
  function getTemplateData(templateKey, db, docNumber = '', selectedPhotoCount = 0, options = {}) {
    const dirName = (options.directorName || 'นายทรงยศ ราญฎร').trim();
    const dirTitle = (options.directorTitle || 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์').trim();
    const periodOpts = options.periodOpts || {};
    const periodPhrase = formatPeriodText(periodOpts);
    const schoolScopeText = periodOpts.school && periodOpts.school !== 'ALL'
      ? periodOpts.school
      : 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์ และโรงเรียนเกาะแต้วพิทยาสรรค์';

    const stats = buildStatsSummary(db, selectedPhotoCount, periodOpts);
    const todayIso = new Date().toISOString().split('T')[0];
    const thaiDate = formatThaiDate(todayIso, false);
    const thaiDateBE = formatThaiDate(todayIso, true);
    const monthYear = formatThaiMonthYear(todayIso);
    const thaiYear = getCurrentThaiYear();
    const defaultNo = docNumber || `สข ๕๑๐๑๒/`;

    const appendixSentence = selectedPhotoCount > 0
      ? ` ทั้งนี้ รายละเอียดและภาพประกอบผลการดำเนินงานจำนวน ${stats.photoCount} ภาพ ปรากฏตามภาคผนวกที่แนบมาพร้อมนี้`
      : '';

    const talentNote = Number(String(stats.talentCount).replace(/[๐-๙]/g, d => THAI_DIGITS.indexOf(d))) > 0
      ? ` รวมถึงนักเรียนด้านความสามารถพิเศษเกษตรและดนตรีจำนวน ${stats.talentCount} คน`
      : '';

    const templates = {
      memo_monthly: {
        docType: 'memo',
        agency: 'งานพัฒนาการกีฬา กลุ่มบริหารงานวิชาการ โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
        phone: '๐ ๗๔๓๓ ๐๒๕๑',
        docNo: defaultNo,
        date: thaiDate,
        subject: `รายงานผลการดำเนินงานด้านวิทยาศาสตร์การกีฬาและพัฒนาศักยภาพนักเรียน ${periodPhrase}`,
        recipient: dirTitle,
        directorName: dirName,
        directorTitle: dirTitle,
        bodyHtml: `
          <p>ตามที่ งานพัฒนาการกีฬา กลุ่มบริหารงานวิชาการ ได้ดำเนินการส่งเสริมและพัฒนาศักยภาพนักเรียนและนักกีฬาของ ${schoolScopeText} ในระดับชั้นมัธยมศึกษาปีที่ ๑ ถึงมัธยมศึกษาปีที่ ๖ ครอบคลุม ๖ ชนิดกีฬา ตลอดจนความสามารถพิเศษด้านเกษตรและดนตรี โดยนำหลักวิทยาศาสตร์การกีฬามาประยุกต์ใช้ในการติดตามและประเมินผลอย่างต่อเนื่อง นั้น</p>
          <p>ในการนี้ งานพัฒนาการกีฬา ขอรายงานสรุปผลการดำเนินงาน ${periodPhrase} ดังนี้</p>
          <div class="item-indent">๑. ด้านทะเบียนนักเรียนและทดสอบสมรรถภาพทางกาย (เกณฑ์กรมพลศึกษาและองค์ประกอบร่างกาย) มีนักเรียนในระบบฐานข้อมูลจำนวน ${stats.athleteCount} คน${talentNote} ดำเนินการทดสอบสมรรถภาพทางกายจำนวน ${stats.fitCount} รายการ และวิเคราะห์องค์ประกอบร่างกายจำนวน ${stats.fdCount} รายการ โดยมีผลการประเมินอยู่ในเกณฑ์ดีถึงดีมากคิดเป็นร้อยละ ${stats.fitPct}</div>
          <div class="item-indent">๒. ด้านจิตวิทยาการกีฬาและติดตามระดับความเหนื่อยล้า (RPE) ทั้งในช่วงฝึกซ้อมและรายการแข่งขัน มีการบันทึกประเมินจำนวน ${stats.psyCount} รายการ ค่าเฉลี่ยระดับความเหนื่อยล้าอยู่ที่ ${stats.avgRpe} จาก ๑๐ คะแนน</div>
          <div class="item-indent">๓. ด้านการเฝ้าระวังการบาดเจ็บและการฟื้นฟูสมรรถภาพคืนสู่สนาม มีบันทึกติดตามอาการรวม ${stats.injTotal} ราย โดยอยู่ระหว่างการดูแลฟื้นฟูจำนวน ${stats.activeInj} ราย ซึ่งได้รับการปฐมพยาบาลและปรับโปรแกรมฝึกซ้อมให้เหมาะสมแล้ว</div>
          <div class="item-indent">๔. ด้านการบริหารจัดการห้องออกกำลังกายและโภชนาการนักกีฬา มีผู้เข้าใช้ห้องออกกำลังกายรายวันรวม ${stats.gymTotalUsers} คน (${stats.pmCount} รอบ) ดำเนินการดูแลความสะอาดเรียบร้อยจำนวน ${stats.gymCleanDone} ครั้ง ตรวจเช็กและบำรุงรักษาเครื่องออกกำลังกายเชิงป้องกันครบทุกรอบ (พบรายการต้องซ่อมบำรุง ${stats.pmIssueCount} รายการ) และบันทึกวิเคราะห์ภาพรายการอาหารตามหลักโภชนาการกรมอนามัยจำนวน ${stats.nutCount} รายการ (ผ่านเกณฑ์เหมาะสมถึงดีเยี่ยมร้อยละ ${stats.dohPct})</div>
          <p>ทั้งนี้ งานพัฒนาการกีฬาได้รวบรวมข้อมูลสถิติทั้งหมดไว้ในระบบฐานข้อมูลกลาง เพื่อใช้ประกอบการวางแผนพัฒนาการฝึกซ้อมร่วมกับผู้ฝึกสอนต่อไป${appendixSentence}</p>
          <p>จึงเรียนมาเพื่อโปรดทราบและพิจารณา</p>
        `,
        signerName: 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์',
        signerTitle: 'ผู้ช่วยนักพัฒนาการกีฬา',
        showApprovalChain: true
      },

      memo_competition: {
        docType: 'memo',
        agency: 'งานพัฒนาการกีฬา กลุ่มบริหารงานวิชาการ โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
        phone: '๐ ๗๔๓๓ ๐๒๕๑',
        docNo: defaultNo,
        date: thaiDate,
        subject: 'ขออนุญาตนำนักกีฬาและผู้ฝึกสอนเข้าร่วมการแข่งขันกีฬา',
        recipient: dirTitle,
        directorName: dirName,
        directorTitle: dirTitle,
        bodyHtml: `
          <p>ด้วย องค์การบริหารส่วนจังหวัดสงขลา ได้กำหนดจัดการแข่งขันกีฬานักเรียนประจำปีการศึกษา ${thaiYear} เพื่อส่งเสริมความเป็นเลิศด้านกีฬาและพัฒนาทักษะประสบการณ์การแข่งขันให้แก่นักเรียน ระหว่างวันที่ ๑๕ – ๒๐ ${monthYear} ณ สนามกีฬาติณสูลานนท์ อำเภอเมืองสงขลา จังหวัดสงขลา นั้น</p>
          <p>ในการนี้ งานพัฒนาการกีฬา โรงเรียนอบจ.สงขลาพิทยานุสรณ์ พิจารณาแล้วเห็นว่านักกีฬาของโรงเรียนมีความพร้อมทั้งด้านสมรรถภาพทางกายและสภาพจิตใจตามผลการประเมินในระบบฐานข้อมูลวิทยาศาสตร์การกีฬา จึงใคร่ขออนุญาตนำคณะผู้ฝึกสอนจำนวน ๖ คน และนักกีฬาตัวแทนโรงเรียนจำนวน ${stats.athleteCount} คน เข้าร่วมการแข่งขันดังกล่าว พร้อมทั้งขออนุมัติใช้รถบัสของโรงเรียนในการเดินทางไป-กลับ และขออนุญาตให้นักเรียนพ้นจากเวลาเรียนตามวันและเวลาที่กำหนด โดยไม่ถือเป็นวันขาดเรียน</p>
          <p>จึงเรียนมาเพื่อโปรดพิจารณาอนุญาต</p>
        `,
        signerName: 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์',
        signerTitle: 'ผู้ช่วยนักพัฒนาการกีฬา',
        showApprovalChain: true
      },

      memo_pm_repair: {
        docType: 'memo',
        agency: 'งานพัฒนาการกีฬา กลุ่มบริหารงานวิชาการ โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
        phone: '๐ ๗๔๓๓ ๐๒๕๑',
        docNo: defaultNo,
        date: thaiDate,
        subject: 'ขออนุมัติซ่อมแซมและบำรุงรักษาอุปกรณ์ห้องออกกำลังกายเชิงป้องกัน',
        recipient: dirTitle,
        directorName: dirName,
        directorTitle: dirTitle,
        bodyHtml: `
          <p>ตามที่ งานพัฒนาการกีฬา โรงเรียนอบจ.สงขลาพิทยานุสรณ์ ได้ดำเนินการตรวจสอบสภาพและความปลอดภัยของเครื่องมือและอุปกรณ์ภายในห้องออกกำลังกายอย่างสม่ำเสมอ เพื่อป้องกันอุบัติเหตุและยืดอายุการใช้งานของครุภัณฑ์กีฬา นั้น</p>
          <p>ในการนี้ จากผลการตรวจสอบบำรุงรักษาอุปกรณ์เชิงป้องกัน ${periodPhrase} จำนวน ${stats.pmCount} ครั้ง พบรายการที่ต้องดำเนินการซ่อมบำรุงจำนวน ${stats.pmIssueCount} รายการ ${stats.pmIssuesList.length ? 'ได้แก่ ' + toThaiDigits(stats.pmIssuesList.map(x => `${x.EquipmentChecked} (${x.IssueNote || x.PMStatus})`).join(', ')) : 'ได้แก่ การปรับตั้งความตึงสายพานลู่วิ่งไฟฟ้า ตรวจขันน็อตยึดโครงสร้างชุดบริหารกล้ามเนื้อ และเปลี่ยนสายสลิงที่เริ่มชำรุด'} งานพัฒนาการกีฬาจึงขออนุมัติจัดจ้างช่างผู้ชำนาญการเข้าดำเนินการซ่อมบำรุงและจัดซื้อวัสดุอะไหล่ที่จำเป็น เพื่อให้ห้องออกกำลังกายมีความปลอดภัยและพร้อมรองรับการฝึกซ้อมของนักกีฬาทุกระดับชั้นต่อไป</p>
          <p>จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ</p>
        `,
        signerName: 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์',
        signerTitle: 'ผู้ช่วยนักพัฒนาการกีฬา',
        showApprovalChain: true
      },

      external_support: {
        docType: 'external',
        docNo: `ที่ สข ๕๑๐๑๒/`,
        agencyAddress: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์\nอำเภอเมืองสงขลา จังหวัดสงขลา ๙๐๐๐๐',
        date: thaiDate,
        subject: 'ขอความอนุเคราะห์ใช้สนามกีฬาเพื่อฝึกซ้อมและทดสอบสมรรถภาพนักกีฬา',
        recipient: 'ผู้อำนวยการสำนักงานการกีฬาแห่งประเทศไทย จังหวัดสงขลา',
        reference: '',
        attachment: 'กำหนดการฝึกซ้อมและรายชื่อนักกีฬา จำนวน ๑ ฉบับ',
        bodyHtml: `
          <p>ด้วย โรงเรียนอบจ.สงขลาพิทยานุสรณ์ สังกัดองค์การบริหารส่วนจังหวัดสงขลา ได้ดำเนินโครงการพัฒนาความเป็นเลิศด้านวิทยาศาสตร์การกีฬาและยกระดับศักยภาพนักกีฬานักเรียนใน ๖ ชนิดกีฬา เพื่อเตรียมความพร้อมเข้าร่วมการแข่งขันกีฬาในระดับจังหวัดและระดับภูมิภาค ประจำปีการศึกษา ${thaiYear} นั้น</p>
          <p>ในการนี้ โรงเรียนอบจ.สงขลาพิทยานุสรณ์ พิจารณาแล้วเห็นว่าหน่วยงานของท่านมีสนามกีฬาและเครื่องมือที่ได้มาตรฐาน เหมาะสมต่อการฝึกซ้อมและการทดสอบสมรรถภาพทางกาย จึงขอความอนุเคราะห์ใช้สถานที่ดังกล่าว ระหว่างวันที่ ๑๘ – ๒๒ ${monthYear} เวลา ๑๕.๓๐ – ๑๘.๐๐ นาฬิกา โดยมีผู้ควบคุมดูแลและเจ้าหน้าที่วิทยาศาสตร์การกีฬาประจำสนามตลอดระยะเวลาการฝึกซ้อม รายละเอียดปรากฏตามสิ่งที่ส่งมาด้วย</p>
          <p>จึงเรียนมาเพื่อโปรดพิจารณาอนุเคราะห์ และขอขอบคุณมา ณ โอกาสนี้</p>
        `,
        closing: 'ขอแสดงความนับถือ',
        signerName: dirName,
        signerTitle: dirTitle,
        directorName: dirName,
        directorTitle: dirTitle,
        ownerUnit: 'งานพัฒนาการกีฬา\nโทร. ๐ ๗๔๓๓ ๐๒๕๑\nไปรษณีย์อิเล็กทรอนิกส์ sports@skp-pao.ac.th'
      },

      order_team: {
        docType: 'order',
        orderHeader: 'คำสั่งโรงเรียนอบจ.สงขลาพิทยานุสรณ์',
        orderNumber: `ที่     /${thaiYear}`,
        subject: 'เรื่อง แต่งตั้งคณะกรรมการดำเนินงาน ผู้ฝึกสอน และนักกีฬาตัวแทนโรงเรียน',
        dateBE: thaiDateBE,
        bodyHtml: `
          <p>ด้วย โรงเรียนอบจ.สงขลาพิทยานุสรณ์ สังกัดองค์การบริหารส่วนจังหวัดสงขลา ได้ส่งนักกีฬาเข้าร่วมการแข่งขันกีฬานักเรียนประจำปีการศึกษา ${thaiYear} เพื่อให้การเตรียมความพร้อม การฝึกซ้อม การดูแลด้านวิทยาศาสตร์การกีฬา และการเข้าร่วมการแข่งขันดำเนินไปด้วยความเรียบร้อยและเกิดประสิทธิภาพสูงสุด</p>
          <p>อาศัยอำนาจตามระเบียบและภารกิจการบริหารสถานศึกษา โรงเรียนอบจ.สงขลาพิทยานุสรณ์ จึงแต่งตั้งผู้ที่มีรายชื่อดังต่อไปนี้ ปฏิบัติหน้าที่คณะกรรมการดำเนินงานและดูแลนักกีฬา</p>
          <div class="item-indent">๑. รองผู้อำนวยการฝ่ายกิจการนักเรียน เป็นประธานกรรมการ</div>
          <div class="item-indent">๒. หัวหน้ากลุ่มสาระการเรียนรู้สุขศึกษาและพลศึกษา เป็นรองประธานกรรมการ</div>
          <div class="item-indent">๓. ผู้ฝึกสอนประจำชนิดกีฬาทั้ง ๖ ชนิดกีฬา เป็นกรรมการ</div>
          <div class="item-indent">๔. นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์ ผู้ช่วยนักพัฒนาการกีฬา เป็นกรรมการและเลขานุการ</div>
          <p>ให้ผู้ที่ได้รับการแต่งตั้งปฏิบัติหน้าที่ด้วยความรับผิดชอบ เสียสละ และคำนึงถึงความปลอดภัยของนักเรียนเป็นสำคัญ</p>
          <p>ทั้งนี้ ตั้งแต่บัดนี้เป็นต้นไป</p>
        `,
        signerName: dirName,
        signerTitle: dirTitle,
        directorName: dirName,
        directorTitle: dirTitle
      },

      announce_fitness: {
        docType: 'announcement',
        announceHeader: 'ประกาศโรงเรียนอบจ.สงขลาพิทยานุสรณ์',
        subject: `เรื่อง กำหนดการทดสอบสมรรถภาพทางกายและแนวปฏิบัติการใช้ห้องออกกำลังกาย ประจำภาคเรียนที่ ๒ ปีการศึกษา ${thaiYear}`,
        dateBE: thaiDateBE,
        bodyHtml: `
          <p>ด้วย งานพัฒนาการกีฬา โรงเรียนอบจ.สงขลาพิทยานุสรณ์ ได้กำหนดให้มีการทดสอบสมรรถภาพทางกายตามเกณฑ์มาตรฐานกรมพลศึกษา และการตรวจวัดองค์ประกอบร่างกายให้แก่นักกีฬาในระดับชั้นมัธยมศึกษาปีที่ ๑ ถึงมัธยมศึกษาปีที่ ๖ เพื่อจัดทำฐานข้อมูลพัฒนาศักยภาพรายบุคคลและป้องกันการบาดเจ็บจากการฝึกซ้อม</p>
          <p>โรงเรียนอบจ.สงขลาพิทยานุสรณ์ จึงประกาศกำหนดการและแนวปฏิบัติให้คณะผู้ฝึกสอนและนักกีฬาถือปฏิบัติ ดังนี้</p>
          <div class="item-indent">๑. ให้นักกีฬาทุกชนิดกีฬาเข้ารับการทดสอบสมรรถภาพทางกายและวัดองค์ประกอบร่างกายตามตารางนัดหมายของงานพัฒนาการกีฬา ณ สนามกีฬาและห้องออกกำลังกายของโรงเรียน</div>
          <div class="item-indent">๒. ให้นักกีฬาบันทึกระดับความเหนื่อยล้าหลังการฝึกซ้อมผ่านระบบฐานข้อมูลงานพัฒนาการกีฬาทุกครั้งหลังเสร็จสิ้นการฝึกซ้อม</div>
          <div class="item-indent">๓. ผู้เข้าใช้ห้องออกกำลังกายต้องสวมชุดกีฬาและรองเท้ากีฬาที่สะอาด ปฏิบัติตามคำแนะนำด้านความปลอดภัย และจัดเก็บอุปกรณ์เข้าที่ให้เรียบร้อยทุกครั้งหลังใช้งาน</div>
          <p>จึงประกาศมาให้ทราบโดยทั่วกัน</p>
        `,
        signerName: dirName,
        signerTitle: dirTitle,
        directorName: dirName,
        directorTitle: dirTitle
      }
    };

    return templates[templateKey] || templates.memo_monthly;
  }

  /** คืนค่า HTML ตราครุฑราชการอย่างเป็นทางการ (เท้าเหยียดตรง ตามระเบียบงานสารบรรณ) */
  function getGarudaImgHtml(sizeType = 'memo') {
    const src = (typeof OFFICIAL_GARUDA_DATA_URI !== 'undefined' && OFFICIAL_GARUDA_DATA_URI)
      ? OFFICIAL_GARUDA_DATA_URI
      : 'assets/garuda.jpg';
    if (sizeType === 'memo') {
      return `<img src="${src}" class="garuda-img-memo" style="height:1.5cm;width:auto;" alt="ตราครุฑ ๑.๕ ซม." />`;
    }
    return `<img src="${src}" class="garuda-img-large" style="height:3.0cm;width:auto;" alt="ตราครุฑ ๓.๐ ซม." />`;
  }

  /** สร้าง HTML กระดาษ A4 ตามประเภทหนังสือราชการ (๔ ประเภท) */
  function renderDocumentHtml(tpl) {
    const docType = tpl.docType || 'memo';
    const fmtName = n => String(n || '').replace(/[()]/g, '').trim().replace(/\s+/g, '  ');
    const signerNameFmt = fmtName(tpl.signerName);
    const directorNameFmt = fmtName(tpl.directorName || 'นายทรงยศ ราญฎร');

    if (docType === 'memo') {
      const approvalHtml = tpl.showApprovalChain ? `
        <div class="approval-chain" id="docApprovalChain">
          <div class="approval-box">
            <div>
              <strong>ความเห็นหัวหน้ากลุ่มงาน / งานพัฒนาการกีฬา</strong>
              <div contenteditable="true" style="margin-top:6pt;min-height:24pt">.............................................................................</div>
            </div>
            <div style="margin-top:10pt">
              <table class="sig-align-table">
                <tr><td class="sig-wing-l">ลงชื่อ</td><td class="sig-center-col">..................................................</td><td class="sig-wing-r"></td></tr>
                <tr><td></td><td class="sig-center-col">(.................................................)</td><td></td></tr>
                <tr><td></td><td class="sig-date-col">วันที่ ......... / .................. / ...............</td><td></td></tr>
              </table>
            </div>
          </div>
          <div class="approval-box">
            <div>
              <strong>ความเห็นรองผู้อำนวยการโรงเรียน</strong>
              <div contenteditable="true" style="margin-top:6pt;min-height:24pt">.............................................................................</div>
            </div>
            <div style="margin-top:10pt">
              <table class="sig-align-table">
                <tr><td class="sig-wing-l">ลงชื่อ</td><td class="sig-center-col">..................................................</td><td class="sig-wing-r"></td></tr>
                <tr><td></td><td class="sig-center-col">(.................................................)</td><td></td></tr>
                <tr><td></td><td class="sig-date-col">วันที่ ......... / .................. / ...............</td><td></td></tr>
              </table>
            </div>
          </div>
          <div class="approval-box full-span">
            <div>
              <strong>คำสั่ง / ความเห็น <span id="docDirectorBoxHeader" contenteditable="true" class="doc-editable">${tpl.directorTitle || 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์'}</span></strong>
              <div style="margin-top:6pt">
                ☐ ทราบ &nbsp;&nbsp;&nbsp; ☐ อนุมัติ &nbsp;&nbsp;&nbsp; ☐ อนุญาต &nbsp;&nbsp;&nbsp; ☐ อื่น ๆ <span contenteditable="true" class="doc-editable" style="min-width:160px">&nbsp;</span>
              </div>
            </div>
            <div style="margin-left:34%;margin-top:12pt">
              <table class="sig-align-table">
                <tr>
                  <td class="sig-wing-l">ลงชื่อ</td>
                  <td class="sig-center-col">..................................................</td>
                  <td class="sig-wing-r"></td>
                </tr>
                <tr>
                  <td></td>
                  <td class="sig-center-col">(<span id="docDirectorSignName" contenteditable="true" class="doc-editable">${directorNameFmt}</span>)</td>
                  <td></td>
                </tr>
                <tr>
                  <td></td>
                  <td class="sig-role-col"><span id="docDirectorSignTitle" contenteditable="true" class="doc-editable">${tpl.directorTitle || 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์'}</span></td>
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
        </div>
      ` : '';

      return `
        <div class="memo-header-top">
          <div class="garuda-small">${getGarudaImgHtml('memo')}</div>
          <div class="memo-main-title">บันทึกข้อความ</div>
        </div>
        <div class="memo-line">
          <strong>ส่วนราชการ</strong>&nbsp;&nbsp;<span id="docAgency" contenteditable="true" class="doc-editable">${tpl.agency || ''}</span>&nbsp;&nbsp;โทร. <span id="docPhone" contenteditable="true" class="doc-editable">${tpl.phone || ''}</span>
        </div>
        <div class="memo-row-split">
          <div class="left-col">
            <strong>ที่</strong>&nbsp;&nbsp;<span id="docNo" contenteditable="true" class="doc-editable">${tpl.docNo || ''}</span>
          </div>
          <div class="right-col">
            <strong>วันที่</strong>&nbsp;&nbsp;<span id="docDate" contenteditable="true" class="doc-editable">${tpl.date || ''}</span>
          </div>
        </div>
        <div class="memo-line">
          <strong>เรื่อง</strong>&nbsp;&nbsp;<span id="docSubject" contenteditable="true" class="doc-editable">${tpl.subject || ''}</span>
        </div>
        <hr class="memo-divider" />
        <div class="memo-line" style="margin-bottom:10pt">
          <strong>เรียน</strong>&nbsp;&nbsp;<span id="docRecipient" contenteditable="true" class="doc-editable">${tpl.recipient || ''}</span>
        </div>
        <div class="doc-body" id="docBody" contenteditable="true">${tpl.bodyHtml || ''}</div>
        <div class="doc-sign-block">
          <div class="doc-sign-space"></div>
          <div>(<span id="docSignerName" contenteditable="true" class="doc-editable">${signerNameFmt}</span>)</div>
          <div id="docSignerTitle" contenteditable="true" class="doc-editable">${tpl.signerTitle || ''}</div>
        </div>
        ${approvalHtml}
      `;
    }

    if (docType === 'external') {
      const addressLines = String(tpl.agencyAddress || '').replace(/\n/g, '<br/>');
      const ownerLines = String(tpl.ownerUnit || '').replace(/\n/g, '<br/>');
      return `
        <div class="garuda-large-center">${getGarudaImgHtml('large')}</div>
        <div class="ext-top-row">
          <div class="ext-left-no">
            <span id="docNo" contenteditable="true" class="doc-editable" style="min-width:120px">${tpl.docNo || 'ที่ สข ๕๑๐๑๒/'}</span>
          </div>
          <div class="ext-right-agency" id="docAgency" contenteditable="true">${addressLines}</div>
        </div>
        <div class="ext-date-center">
          <span id="docDate" contenteditable="true" class="doc-editable" style="min-width:130px">${tpl.date || ''}</span>
        </div>
        <div class="memo-line"><strong>เรื่อง</strong>&nbsp;&nbsp;<span id="docSubject" contenteditable="true" class="doc-editable">${tpl.subject || ''}</span></div>
        <div class="memo-line"><strong>เรียน</strong>&nbsp;&nbsp;<span id="docRecipient" contenteditable="true" class="doc-editable">${tpl.recipient || ''}</span></div>
        <div class="memo-line" id="docRefRow" style="${tpl.reference ? '' : 'display:none'}"><strong>อ้างถึง</strong>&nbsp;&nbsp;<span id="docReference" contenteditable="true" class="doc-editable">${tpl.reference || ''}</span></div>
        <div class="memo-line" id="docAttachRow" style="${tpl.attachment ? '' : 'display:none'}"><strong>สิ่งที่ส่งมาด้วย</strong>&nbsp;&nbsp;<span id="docAttachment" contenteditable="true" class="doc-editable">${tpl.attachment || ''}</span></div>
        <div class="doc-body" id="docBody" contenteditable="true" style="margin-top:10pt">${tpl.bodyHtml || ''}</div>
        <div class="doc-sign-block">
          <div id="docClosing" contenteditable="true">${tpl.closing || 'ขอแสดงความนับถือ'}</div>
          <div class="doc-sign-space"></div>
          <div>(<span id="docSignerName" contenteditable="true" class="doc-editable">${signerNameFmt}</span>)</div>
          <div id="docSignerTitle" contenteditable="true" class="doc-editable">${tpl.signerTitle || ''}</div>
        </div>
        <div class="ext-footer-agency" contenteditable="true">${ownerLines}</div>
      `;
    }

    if (docType === 'order') {
      return `
        <div class="garuda-large-center">${getGarudaImgHtml('large')}</div>
        <div class="order-title-block">
          <div id="docAgency" contenteditable="true">${tpl.orderHeader || 'คำสั่งโรงเรียนอบจ.สงขลาพิทยานุสรณ์'}</div>
          <div id="docNo" contenteditable="true">${tpl.orderNumber || ''}</div>
          <div id="docSubject" contenteditable="true">${tpl.subject || ''}</div>
          <div>--------------------------------------------</div>
        </div>
        <div class="doc-body" id="docBody" contenteditable="true">${tpl.bodyHtml || ''}</div>
        <div style="text-indent:25mm;margin-top:12pt">
          สั่ง ณ วันที่ <span id="docDate" contenteditable="true" class="doc-editable">${tpl.dateBE || ''}</span>
        </div>
        <div class="doc-sign-block">
          <div class="doc-sign-space"></div>
          <div>(<span id="docSignerName" contenteditable="true" class="doc-editable">${signerNameFmt}</span>)</div>
          <div id="docSignerTitle" contenteditable="true" class="doc-editable">${tpl.signerTitle || ''}</div>
        </div>
      `;
    }

    // announcement
    return `
      <div class="garuda-large-center">${getGarudaImgHtml('large')}</div>
      <div class="order-title-block">
        <div id="docAgency" contenteditable="true">${tpl.announceHeader || 'ประกาศโรงเรียนอบจ.สงขลาพิทยานุสรณ์'}</div>
        <div id="docSubject" contenteditable="true">${tpl.subject || ''}</div>
        <div>--------------------------------------------</div>
      </div>
      <div class="doc-body" id="docBody" contenteditable="true">${tpl.bodyHtml || ''}</div>
      <div style="text-indent:25mm;margin-top:12pt">
        ประกาศ ณ วันที่ <span id="docDate" contenteditable="true" class="doc-editable">${tpl.dateBE || ''}</span>
      </div>
      <div class="doc-sign-block">
        <div class="doc-sign-space"></div>
        <div>(<span id="docSignerName" contenteditable="true" class="doc-editable">${tpl.signerName || ''}</span>)</div>
        <div id="docSignerTitle" contenteditable="true" class="doc-editable">${tpl.signerTitle || ''}</div>
      </div>
    `;
  }

  /** แปลงตัวเลขทั้งหมดในเอกสารให้เป็นเลขไทย (เดิน DOM Text Node เพื่อไม่ทำลาย HTML) */
  function convertElementToThaiNumerals(rootEl) {
    if (!rootEl) return 0;
    let changed = 0;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const original = node.nodeValue;
      if (/[0-9]/.test(original)) {
        const converted = toThaiDigits(original);
        if (converted !== original) {
          node.nodeValue = converted;
          changed++;
        }
      }
    }
    return changed;
  }

  /** ตรวจสอบความถูกต้องของหนังสือราชการตามระเบียบงานสารบรรณแบบเรียลไทม์ */
  function validateDocument(paperEl, docType) {
    if (!paperEl) return { score: 0, checks: [] };

    const fullText = (paperEl.innerText || '').trim();
    const bodyEl = paperEl.querySelector('#docBody');
    const bodyText = bodyEl ? bodyEl.innerText.trim() : fullText;
    const dateEl = paperEl.querySelector('#docDate');
    const dateText = dateEl ? dateEl.innerText.trim() : '';
    const subjectEl = paperEl.querySelector('#docSubject');
    const subjectText = subjectEl ? subjectEl.innerText.trim() : '';
    const titleEl = paperEl.querySelector('#docSignerTitle');
    const titleText = titleEl ? titleEl.innerText.trim() : '';
    const nameEl = paperEl.querySelector('#docSignerName');
    const nameText = nameEl ? nameEl.innerText.trim() : '';

    const checks = [];

    // 1. ตรวจการใช้ตัวเลขไทย (ยกเว้นอีเมลและ URL)
    const strippedText = fullText
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '')
      .replace(/https?:\/\/[^\s]+/g, '');
    const arabicMatches = strippedText.match(/[0-9]+/g);
    if (!arabicMatches) {
      checks.push({ status: 'pass', msg: 'ใช้ตัวเลขไทย (๐–๙) ถูกต้องตลอดทั้งฉบับ' });
    } else {
      checks.push({
        status: 'fail',
        msg: `พบเลขอารบิก (${arabicMatches.slice(0, 4).join(', ')}) — กดปุ่ม "แปลงเป็นเลขไทย" เพื่อแก้ไขทันที`
      });
    }

    // 2. ตรวจรูปแบบวันที่ตามประเภทหนังสือ
    if (docType === 'memo' || docType === 'external') {
      const hasBEWord = /พ\.ศ\./.test(dateText);
      const hasDatePrefixInExternal = docType === 'external' && /^วันที่/.test(dateText);
      if (hasBEWord) {
        checks.push({ status: 'fail', msg: 'บันทึกข้อความ/หนังสือภายนอก ห้ามใส่คำว่า "พ.ศ." ในวันที่ (ให้ระบุเฉพาะเลขปี เช่น ๒๕๖๙)' });
      } else if (hasDatePrefixInExternal) {
        checks.push({ status: 'fail', msg: 'หนังสือภายนอก ห้ามใส่คำว่า "วันที่" นำหน้าวันเดือนปี' });
      } else if (!dateText) {
        checks.push({ status: 'warn', msg: 'ยังไม่ได้ระบุวันที่ในหนังสือ (สามารถเว้นว่างไว้เติมเองภายหลังได้)' });
      } else {
        checks.push({ status: 'pass', msg: 'รูปแบบวัน เดือน ปี ถูกต้องตามระเบียบงานสารบรรณ' });
      }
    } else {
      if (/พ\.ศ\./.test(dateText)) {
        checks.push({ status: 'pass', msg: 'รูปแบบวันที่ของคำสั่ง/ประกาศ ระบุ "พ.ศ." ถูกต้อง' });
      } else {
        checks.push({ status: 'fail', msg: 'คำสั่ง/ประกาศ ต้องมีคำว่า "พ.ศ." หน้าเลขปี เช่น ๘ ธันวาคม พ.ศ. ๒๕๖๙' });
      }
    }

    // 3. ตรวจโครงสร้าง ๓ ภาค
    if (docType === 'memo' || docType === 'external') {
      const hasCause = /(ตามที่|ด้วย)/.test(bodyText);
      const hasIntent = /(ในการนี้|จึงขอ|ขอรายงาน|ขออนุญาต|ขออนุมัติ|ขอความอนุเคราะห์)/.test(bodyText);
      const hasSummary = /(จึงเรียนมาเพื่อโปรด|จึงเรียนมาเพื่อทราบ)/.test(bodyText);
      if (hasCause && hasIntent && hasSummary) {
        checks.push({ status: 'pass', msg: 'โครงสร้างครบ ๓ ภาค (ภาคเหตุ → ภาคความประสงค์ → ภาคสรุป)' });
      } else {
        const missing = [];
        if (!hasCause) missing.push('ภาคเหตุ (ตามที่/ด้วย)');
        if (!hasIntent) missing.push('ภาคความประสงค์');
        if (!hasSummary) missing.push('ภาคสรุป (จึงเรียนมาเพื่อโปรด...)');
        checks.push({ status: 'warn', msg: `ตรวจสอบโครงสร้าง ๓ ภาค: ควรมี ${missing.join(', ')}` });
      }
    } else {
      const hasEnding = /(ตั้งแต่บัดนี้เป็นต้นไป|จึงประกาศมาให้ทราบโดยทั่วกัน)/.test(bodyText);
      checks.push(hasEnding
        ? { status: 'pass', msg: 'มีประโยคปิดท้ายคำสั่ง/ประกาศครบถ้วนตามแบบมาตรฐาน' }
        : { status: 'warn', msg: 'ควรระบุประโยคปิดท้าย เช่น "ทั้งนี้ ตั้งแต่บัดนี้เป็นต้นไป" หรือ "จึงประกาศมาให้ทราบโดยทั่วกัน"' }
      );
    }

    // 4. ตรวจกฎคำว่า "นั้น"
    const hasNanAttached = /[^\s]นั้น(\s|$)/.test(bodyText);
    const hasNan = /\sนั้น(\s|$)/.test(bodyText);
    const startsWithCause = /^(ตามที่|ด้วย)/.test(bodyText);
    if (hasNanAttached) {
      checks.push({ status: 'fail', msg: 'พบคำว่า "นั้น" ติดกับคำข้างหน้า — ต้องเว้นวรรค ๑ เคาะก่อนคำว่า "นั้น"' });
    } else if (hasNan && !startsWithCause && (docType === 'memo' || docType === 'external')) {
      checks.push({ status: 'warn', msg: 'ใช้คำว่า "นั้น" ท้ายภาคเหตุได้เฉพาะเมื่อขึ้นต้นย่อหน้าด้วย "ตามที่" หรือ "ด้วย"' });
    } else {
      checks.push({ status: 'pass', msg: 'การใช้คำเชื่อมและการเว้นวรรคคำว่า "นั้น" ถูกต้อง' });
    }

    // 5. ตรวจคำลงท้ายตามประเภทหนังสือ
    if (docType === 'memo') {
      if (/ขอแสดงความนับถือ/.test(fullText)) {
        checks.push({ status: 'fail', msg: 'บันทึกข้อความ (หนังสือภายใน) ห้ามมีคำลงท้าย "ขอแสดงความนับถือ"' });
      } else {
        checks.push({ status: 'pass', msg: 'บันทึกข้อความไม่มีคำลงท้ายซ้ำซ้อน ถูกต้องตามระเบียบฯ' });
      }
    } else if (docType === 'external') {
      if (/(ขอแสดงความนับถือ|ขอนมัสการด้วยความเคารพ)/.test(fullText)) {
        checks.push({ status: 'pass', msg: 'มีคำลงท้ายหนังสือภายนอกถูกต้องตามชั้นบุคคล' });
      } else {
        checks.push({ status: 'fail', msg: 'หนังสือภายนอกต้องมีคำลงท้าย เช่น "ขอแสดงความนับถือ"' });
      }
    }

    // 6. ตรวจชื่อและตำแหน่งผู้ลงนาม
    const hasAbbrevPrefix = /น\.ส\./.test(nameText);
    const hasPositionWord = /^ตำแหน่ง/.test(titleText);
    if (hasAbbrevPrefix) {
      checks.push({ status: 'fail', msg: 'ชื่อผู้ลงนามควรใช้คำนำหน้าชื่อเต็ม "นางสาว" แทนคำย่อ "น.ส."' });
    } else if (hasPositionWord) {
      checks.push({ status: 'warn', msg: 'ไม่ต้องใส่คำว่า "ตำแหน่ง" นำหน้าชื่อตำแหน่งผู้ลงนามตามระเบียบฯ ปัจจุบัน' });
    } else {
      checks.push({ status: 'pass', msg: 'รูปแบบชื่อและตำแหน่งผู้ลงนามถูกต้องตามระเบียบฯ' });
    }

    // 7. ตรวจภาษาพูด/คำไม่เป็นทางการ
    const foundInformal = INFORMAL_WORDS.filter(w => bodyText.includes(w.bad));
    if (foundInformal.length === 0) {
      checks.push({ status: 'pass', msg: 'ใช้ภาษาราชการสุภาพ เหมาะสม ไม่พบภาษาพูด' });
    } else {
      const hints = foundInformal.map(w => `"${w.bad}" → ${w.good}`).join(', ');
      checks.push({ status: 'warn', msg: `พบคำไม่เป็นทางการ: ${hints}` });
    }

    // 8. ตรวจชื่อเรื่อง
    if (subjectText.length >= 6) {
      checks.push({ status: 'pass', msg: 'ระบุชื่อเรื่องชัดเจนครบถ้วน' });
    } else {
      checks.push({ status: 'fail', msg: 'กรุณาระบุ "เรื่อง" ให้ชัดเจน' });
    }

    const total = checks.length;
    const scorePoints = checks.reduce((acc, c) => acc + (c.status === 'pass' ? 1 : c.status === 'warn' ? 0.5 : 0), 0);
    const score = Math.round((scorePoints / total) * 100);

    return { score, checks };
  }

  /** สร้าง HTML หน้าภาคผนวก (Appendix A4) พร้อมภาพประกอบกิจกรรมและคำบรรยายเลขไทย */
  function renderAppendixHtml(photos, subtitleText = '') {
    if (!photos || photos.length === 0) return '';
    const monthYear = formatThaiMonthYear(new Date().toISOString().split('T')[0]);
    const sub = subtitleText || `ภาพประกอบผลการดำเนินงานด้านวิทยาศาสตร์การกีฬาและพัฒนาศักยภาพนักกีฬา ประจำเดือน${monthYear}`;

    // แบ่งหน้าละไม่เกิน 6 ภาพ (2 คอลัมน์ x 3 แถว) เพื่อให้พอดีกระดาษ A4
    const pages = [];
    for (let i = 0; i < photos.length; i += 6) {
      pages.push(photos.slice(i, i + 6));
    }

    return pages.map((pagePhotos, pageIdx) => {
      const cardsHtml = pagePhotos.map((p, idx) => {
        const figNo = toThaiDigits(pageIdx * 6 + idx + 1);
        const dateTh = p.Date ? formatThaiDate(p.Date, false) : '';
        const title = toThaiDigits(p.Title || 'กิจกรรมพัฒนาการกีฬา');
        const cap = toThaiDigits(p.Caption || '');
        const cat = p.Category ? ` (${toThaiDigits(p.Category)})` : '';
        return `
          <div class="appendix-photo-card">
            <div class="appendix-photo-frame">
              <img src="${p.ImageData}" alt="${title}" />
            </div>
            <div class="appendix-photo-caption" contenteditable="true">
              <strong>ภาพที่ ${figNo}</strong> ${title}${cat}${cap ? ' — ' + cap : ''}
            </div>
            ${dateTh ? `<div class="appendix-photo-date">วันที่ ${dateTh}</div>` : ''}
          </div>
        `;
      }).join('');

      return `
        <div class="appendix-page">
          <div class="appendix-header">
            <div class="appendix-title">ภาคผนวก${pages.length > 1 ? ' (หน้า ' + toThaiDigits(pageIdx + 1) + '/' + toThaiDigits(pages.length) + ')' : ''}</div>
            <div class="appendix-subtitle" contenteditable="true">${sub}</div>
          </div>
          <div class="appendix-grid">
            ${cardsHtml}
          </div>
        </div>
      `;
    }).join('');
  }

  /** ส่งออกเป็นไฟล์ Microsoft Word (.doc) พร้อมระยะขอบ A4 ตามระเบียบงานสารบรรณ และภาคผนวกภาพกิจกรรม */
  function exportToWord(paperEl, docType, fileBaseName, appendixPhotos = [], appendixSubtitle = '') {
    if (!paperEl) return;
    const topMargin = '1.5cm';
    const clone = paperEl.cloneNode(true);
    clone.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
    clone.querySelectorAll('.doc-editable').forEach(el => {
      el.style.borderBottom = 'none';
    });

    // สร้างตารางภาคผนวกที่เข้ากันได้กับ MS Word 100%
    let appendixWordHtml = '';
    if (appendixPhotos && appendixPhotos.length > 0) {
      const monthYear = formatThaiMonthYear(new Date().toISOString().split('T')[0]);
      const sub = appendixSubtitle || `ภาพประกอบผลการดำเนินงานด้านวิทยาศาสตร์การกีฬาและพัฒนาศักยภาพนักกีฬา ประจำเดือน${monthYear}`;
      let rowsHtml = '';
      for (let i = 0; i < appendixPhotos.length; i += 2) {
        const left = appendixPhotos[i];
        const right = appendixPhotos[i + 1];
        const renderCell = (p, figNum) => {
          if (!p) return '<td style="width:50%;border:none;"></td>';
          const dateTh = p.Date ? formatThaiDate(p.Date, false) : '';
          return `
            <td style="width:50%;border:1px solid #000;padding:8pt;vertical-align:top;text-align:center;">
              <img src="${p.ImageData}" width="240" style="max-width:100%;height:auto;border:1px solid #ccc;" />
              <div style="font-size:14pt;margin-top:6pt;"><strong>ภาพที่ ${toThaiDigits(figNum)}</strong> ${toThaiDigits(p.Title || '')}${p.Caption ? ' — ' + toThaiDigits(p.Caption) : ''}</div>
              ${dateTh ? `<div style="font-size:13pt;color:#333;">วันที่ ${dateTh}</div>` : ''}
            </td>`;
        };
        rowsHtml += `<tr>${renderCell(left, i + 1)}${renderCell(right, i + 2)}</tr>`;
      }

      appendixWordHtml = `
        <br clear="all" style="page-break-before:always" />
        <div style="text-align:center;margin-bottom:12pt;">
          <div style="font-size:20pt;font-weight:bold;">ภาคผนวก</div>
          <div style="font-size:16pt;font-weight:bold;">${sub}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;">
          ${rowsHtml}
        </table>
      `;
    }

    const wordHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8" />
        <title>${fileBaseName}</title>
        <style>
          @page WordSection1 {
            size: 21.0cm 29.7cm;
            margin: ${topMargin} 2.0cm 2.0cm 3.0cm;
            mso-header-margin: 1.0cm;
            mso-footer-margin: 1.0cm;
          }
          div.WordSection1 { page: WordSection1; }
          body {
            font-family: "TH Sarabun New", "TH SarabunPSK", "Sarabun", sans-serif;
            font-size: 16pt;
            line-height: 1.35;
            color: #000000;
          }
          .memo-main-title { font-size: 29pt; font-weight: bold; text-align: center; }
          .memo-divider { border: none; border-top: 1pt solid #000; margin: 6pt 0 10pt; }
          .doc-body p { text-indent: 2.5cm; text-align: justify; margin: 0 0 8pt 0; }
          .item-indent { margin: 0 0 5pt 2.5cm; text-align: justify; }
          .doc-sign-block { margin-top: 24pt; margin-left: 7.5cm; text-align: center; }
          .order-title-block { text-align: center; font-weight: bold; margin-bottom: 10pt; }
          .ext-date-center { text-align: center; margin: 8pt 0 12pt; }
          .approval-box { border: 0.75pt solid #000; padding: 8pt; margin-top: 8pt; }
          .academic-box { background: #f8fafc; border: 0.75pt solid #cbd5e1; border-left: 3pt solid #1e3a8a; padding: 8pt 12pt; margin: 8pt 0; }
          .report-section-title { font-size: 16.5pt; font-weight: bold; background: #f1f5f9; border-left: 4pt solid #1e3a8a; padding: 4pt 8pt; margin: 12pt 0 6pt; }
          .report-sport-subhead { font-size: 15.5pt; font-weight: bold; background: #eff6ff; border-left: 3.5pt solid #2563eb; padding: 3pt 8pt; margin: 8pt 0 4pt; }
          table.report-table { width: 100%; border-collapse: collapse; font-size: 13.5pt; margin-bottom: 10pt; }
          table.report-table th, table.report-table td { border: 0.75pt solid #334155; padding: 4pt 6pt; }
          table.report-table th { background: #e2e8f0; font-weight: bold; }
          table.sig-align-table { width: auto; margin: 0 auto; border-collapse: collapse; border: none; font-size: 15pt; }
          table.sig-align-table td { border: none; padding: 1pt 3pt; line-height: 1.5; }
          table.sig-align-table td.sig-wing-l { text-align: right; white-space: nowrap; }
          table.sig-align-table td.sig-wing-r { text-align: left; white-space: nowrap; }
          table.sig-align-table td.sig-center-col, table.sig-align-table td.sig-role-col, table.sig-align-table td.sig-date-col { text-align: center; }
        </style>
      </head>
      <body>
        <div class="WordSection1">${clone.innerHTML}${appendixWordHtml}</div>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileBaseName}.doc`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    toThaiDigits,
    formatThaiDate,
    formatThaiMonthYear,
    formatPeriodText,
    filterRecordsByPeriod,
    getCurrentThaiYear,
    buildStatsSummary,
    getTemplateData,
    renderDocumentHtml,
    renderAppendixHtml,
    convertElementToThaiNumerals,
    validateDocument,
    exportToWord
  };
})();
