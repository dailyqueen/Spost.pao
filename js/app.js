/**
 * =====================================================================
 * ระบบฐานข้อมูลและติดตามศักยภาพนักกีฬา + ระบบงานสารบรรณราชการ
 * งานพัฒนาการกีฬา โรงเรียนอบจ.สงขลาพิทยานุสรณ์
 * =====================================================================
 */

const SCHOOLS_LIST = ['โรงเรียนอบจ.สงขลาพิทยานุสรณ์', 'โรงเรียนเกาะแต้วพิทยาสรรค์'];
const SPORTS_LIST = ['ฟุตบอล', 'ฟุตซอล', 'วอลเลย์บอล', 'ปันจักสีลัต', 'กรีฑา', 'ตะกร้อ'];
const TALENTS_LIST = ['เกษตร', 'ดนตรี'];
const ALL_SKILLS_LIST = [...SPORTS_LIST, ...TALENTS_LIST];
const GRADES_LIST = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
const ACADEMIC_YEARS = ['2569', '2568', '2567'];
const SEMESTERS_LIST = ['ภาคเรียนที่ 1', 'ภาคเรียนที่ 2'];
const STORAGE_KEY = 'skp_sports_db_v4';
const PIN_STORAGE_KEY = 'skp_admin_pin_v2';
const DEFAULT_EDITOR_PIN = '1234';
const USER_PROFILE_STORAGE_KEY = 'skp_editor_profile_v1';
const GEMINI_KEY_STORAGE = 'skp_gemini_key_v1';
const DIRECTOR_STORAGE_KEY = 'skp_director_settings_v1';

let currentTab = 'overview';
let currentDocType = 'memo';
let currentTemplateKey = 'memo_monthly';
let studentSubFilter = 'ALL';
let staffSubFilter = 'ALL';
let editingContext = null; // { moduleKey, id }
let pendingExcelImport = null; // { moduleKey, rows }
let lintTimer = null;

// Temporary upload buffers
let pendingActivityPhotoData = '';
let pendingNutritionPhotoData = '';
let selectedDohFoods = [
  { id: 'brown_rice', qty: 2 },
  { id: 'grilled_chicken', qty: 4 },
  { id: 'stir_veg', qty: 2 },
  { id: 'banana', qty: 1 }
];

const isGoogleAppsScript = (typeof google !== 'undefined' && google.script && google.script.run);

let db = {
  ATHLETES: [],
  STAFF: [],
  FITNESS: [],
  FITDAYS: [],
  PSYCHOLOGY: [],
  INJURIES: [],
  GYM_PM: [],
  NUTRITION: [],
  ACTIVITY_PHOTOS: [],
  OFFICIAL_DOCS: [],
  MONTHLY_REPORTS: [],
  COMPETITIONS: []
};

/* ================= UTILITIES ================= */
function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getNowTimeStr() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function showToast(msg, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3000);
}

function setSyncStatus(text, isWarn = false) {
  const el = document.getElementById('syncStatus');
  if (!el) return;
  el.textContent = text;
  el.style.background = isWarn ? '#fef3c7' : '#ecfdf5';
  el.style.color = isWarn ? '#92400e' : '#059669';
}

function setDefaultDateTimes() {
  const d = getTodayStr();
  const t = getNowTimeStr();
  ['fitDate', 'fdDate', 'psyDate', 'injDate', 'pmDate', 'nutDate', 'qDate', 'actDate'].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.value) el.value = d;
  });
  ['fitTime', 'fdTime', 'psyTime', 'injTime', 'qTime'].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.value) el.value = t;
  });
}

function calcDPERating(pushUp, sitUp, shuttle, sitReach = 15) {
  let score = 0;
  if (pushUp >= 30) score += 3; else if (pushUp >= 22) score += 2; else if (pushUp >= 15) score += 1;
  if (sitUp >= 40) score += 3; else if (sitUp >= 32) score += 2; else if (sitUp >= 24) score += 1;
  if (shuttle <= 10.2) score += 3; else if (shuttle <= 11.0) score += 2; else if (shuttle <= 11.8) score += 1;
  if (sitReach >= 18) score += 2; else if (sitReach >= 12) score += 1;

  if (score >= 9) return 'ดีมาก';
  if (score >= 6) return 'ดี';
  if (score >= 4) return 'ปานกลาง';
  return 'ต้องพัฒนา';
}

/* ================= NAVIGATION & ROLE ================= */
function toggleSidebar(force) {
  const sb = document.getElementById('sidebar');
  const ov = document.getElementById('sidebarOverlay');
  const next = (typeof force === 'boolean') ? force : !sb.classList.contains('open');
  sb.classList.toggle('open', next);
  ov.classList.toggle('show', next);
}

function switchTab(tab, btnEl) {
  currentTab = tab;
  document.querySelectorAll('.module-section').forEach(s => s.classList.remove('active'));
  const target = document.getElementById('sec-' + tab);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (btnEl) {
    btnEl.classList.add('active');
  } else {
    const matched = document.querySelector(`.nav-item[data-tab="${tab}"]`);
    if (matched) matched.classList.add('active');
  }
  document.querySelectorAll('#mobileBottomNav .mbn-btn[data-mbtab]').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-mbtab') === tab);
  });

  if (tab === 'memo') {
    renderSarabanPhotoPicker();
    renderSarabanAppendix();
    runSarabanValidation();
    renderOfficialDocsTable();
  }
  if (tab === 'reports') {
    if (typeof renderCustomReport === 'function') renderCustomReport();
  }
  if (tab === 'activities') {
    renderActivityGallery();
  }
  if (tab === 'overview') {
    setTimeout(() => drawAllCharts(), 40);
  }
  toggleSidebar(false);
}

function getActiveEditorPin() {
  const saved = (localStorage.getItem(PIN_STORAGE_KEY) || '').trim();
  return saved || DEFAULT_EDITOR_PIN;
}

function getEditorProfile() {
  try {
    const raw = localStorage.getItem(USER_PROFILE_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        name: String(p.name || '').trim() || 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์',
        role: String(p.role || '').trim() || 'ผู้ช่วยนักพัฒนาการกีฬา'
      };
    }
  } catch (e) {}
  return { name: 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์', role: 'ผู้ช่วยนักพัฒนาการกีฬา' };
}

function saveEditorProfile(name, role) {
  const cleanName = String(name || '').trim();
  const cleanRole = String(role || '').trim() || 'ผู้ใช้งานระบบ';
  if (!cleanName) return;
  localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify({ name: cleanName, role: cleanRole }));
  updateEditorAuthUI();
}

function getEditorDisplayLabel() {
  const p = getEditorProfile();
  return p.role ? `${p.name} (${p.role})` : p.name;
}

function isEditorUnlocked() {
  return sessionStorage.getItem('skp_pin_unlocked') === '1' ||
    localStorage.getItem('skp_pin_unlocked_persist') === '1';
}

function onMobileAuthNavClick() {
  if (!isEditorUnlocked()) {
    openEditorLoginModal();
  } else {
    toggleSidebar();
  }
}

function updateEditorAuthUI() {
  const unlocked = isEditorUnlocked();
  const profile = getEditorProfile();
  const sel = document.getElementById('roleSelect');
  if (sel) sel.value = unlocked ? 'admin' : 'viewer';

  const btnLogin = document.getElementById('btnOpenEditorLogin');
  const btnProf = document.getElementById('btnEditorProfile');
  const btnLogout = document.getElementById('btnEditorLogout');
  const sbName = document.getElementById('sidebarUserName');
  const sbRole = document.getElementById('sidebarUserRole');
  const sbLoginBtn = document.getElementById('sidebarLoginBtn');
  const topBanner = document.getElementById('editorLoginBanner');
  const lockNotice = document.getElementById('adminLockedNotice');
  const mbBtn = document.getElementById('mobileNavAuthBtn');
  const mbIcon = document.getElementById('mobileNavAuthIcon');
  const mbLbl = document.getElementById('mobileNavAuthLabel');

  if (btnLogin) btnLogin.style.display = unlocked ? 'none' : 'inline-flex';
  if (btnProf) {
    btnProf.style.display = unlocked ? 'inline-flex' : 'none';
    btnProf.textContent = `👤 ${profile.name} (แก้ไขได้)`;
  }
  if (btnLogout) btnLogout.style.display = unlocked ? 'inline-flex' : 'none';
  if (sbName) sbName.textContent = unlocked ? profile.name : 'ผู้เยี่ยมชม (โหมดดูอย่างเดียว)';
  if (sbRole) sbRole.textContent = unlocked ? `${profile.role} • สิทธิ์แก้ไขข้อมูล` : 'รหัสตั้งต้นแก้ไขข้อมูล: 1234';
  if (sbLoginBtn) sbLoginBtn.style.display = unlocked ? 'none' : 'block';
  if (topBanner) topBanner.style.display = unlocked ? 'none' : 'flex';
  if (lockNotice) lockNotice.style.display = unlocked ? 'none' : 'block';
  if (mbBtn) mbBtn.classList.toggle('unlocked', unlocked);
  if (mbIcon) mbIcon.textContent = unlocked ? '☰' : '🔐';
  if (mbLbl) mbLbl.textContent = unlocked ? 'เมนูทั้งหมด' : 'เข้าสู่ระบบ';

  if (document.getElementById('settingsUserName')) document.getElementById('settingsUserName').value = profile.name;
  if (document.getElementById('settingsUserRole')) document.getElementById('settingsUserRole').value = profile.role;

  applyRoleVisibility(unlocked);
}

let editorModalProfileOnly = false;

function openEditorLoginModal(profileOnly = false) {
  editorModalProfileOnly = profileOnly && isEditorUnlocked();
  const profile = getEditorProfile();
  if (document.getElementById('loginUserName')) document.getElementById('loginUserName').value = profile.name;
  if (document.getElementById('loginUserRole')) document.getElementById('loginUserRole').value = profile.role;
  if (document.getElementById('loginUserPin')) document.getElementById('loginUserPin').value = '';

  const pinGrp = document.getElementById('loginPinGroup');
  const remWrap = document.getElementById('loginRememberWrap');
  const titleEl = document.getElementById('editorLoginTitle');
  const submitBtn = document.getElementById('editorLoginSubmitBtn');
  if (pinGrp) pinGrp.style.display = editorModalProfileOnly ? 'none' : 'flex';
  if (remWrap) remWrap.style.display = editorModalProfileOnly ? 'none' : 'flex';
  if (titleEl) titleEl.textContent = editorModalProfileOnly ? '👤 เปลี่ยนชื่อผู้เข้าใช้ / ผู้แก้ไขข้อมูล' : '🔐 เข้าสู่ระบบผู้เข้าใช้เพื่อแก้ไขข้อมูล';
  if (submitBtn) submitBtn.textContent = editorModalProfileOnly ? '💾 บันทึกชื่อผู้เข้าใช้' : '✅ ยืนยันเข้าสู่ระบบแก้ไขข้อมูล';

  document.getElementById('editorLoginModal')?.classList.add('show');
  setTimeout(() => {
    const focusEl = editorModalProfileOnly ? document.getElementById('loginUserName') : document.getElementById('loginUserPin');
    if (focusEl) focusEl.focus();
  }, 60);
}

function closeEditorLoginModal() {
  document.getElementById('editorLoginModal')?.classList.remove('show');
}

function submitEditorLogin(e) {
  e.preventDefault();
  const name = (document.getElementById('loginUserName')?.value || '').trim();
  const role = (document.getElementById('loginUserRole')?.value || '').trim() || 'ผู้ใช้งานระบบ';
  if (!name) {
    showToast('กรุณาตั้งชื่อผู้เข้าใช้ก่อนดำเนินการ', 'warn');
    return;
  }

  if (!editorModalProfileOnly) {
    const enteredPin = (document.getElementById('loginUserPin')?.value || '').trim();
    const expectedPin = getActiveEditorPin();
    if (enteredPin !== expectedPin) {
      showToast('รหัสผ่านไม่ถูกต้อง (รหัสตั้งต้นคือ 1234)', 'error');
      return;
    }
    sessionStorage.setItem('skp_pin_unlocked', '1');
    const remember = document.getElementById('loginRememberDevice')?.checked ?? true;
    if (remember) localStorage.setItem('skp_pin_unlocked_persist', '1');
    else localStorage.removeItem('skp_pin_unlocked_persist');
  }

  saveEditorProfile(name, role);
  if (document.getElementById('repAuthor')) document.getElementById('repAuthor').value = name;
  if (document.getElementById('repAuthorRole')) document.getElementById('repAuthorRole').value = role;
  closeEditorLoginModal();
  showToast(editorModalProfileOnly ? `เปลี่ยนชื่อผู้เข้าใช้เป็น "${name}" แล้ว` : `เข้าสู่ระบบสำเร็จ! ยินดีต้อนรับคุณ ${name} (แก้ไขได้ทุกหน้าบนอุปกรณ์นี้แล้ว)`, 'success');
}

function logoutEditorMode() {
  sessionStorage.removeItem('skp_pin_unlocked');
  localStorage.removeItem('skp_pin_unlocked_persist');
  updateEditorAuthUI();
  showToast('ล็อกระบบเป็นโหมดดูอย่างเดียวแล้ว', 'warn');
}

function saveEditorProfileFromSettings() {
  if (!isEditorUnlocked()) {
    openEditorLoginModal();
    return;
  }
  const name = (document.getElementById('settingsUserName')?.value || '').trim();
  const role = (document.getElementById('settingsUserRole')?.value || '').trim() || 'ผู้ใช้งานระบบ';
  if (!name) {
    showToast('กรุณากรอกชื่อผู้เข้าใช้', 'warn');
    return;
  }
  saveEditorProfile(name, role);
  if (document.getElementById('repAuthor')) document.getElementById('repAuthor').value = name;
  if (document.getElementById('repAuthorRole')) document.getElementById('repAuthorRole').value = role;
  showToast(`บันทึกชื่อผู้เข้าใช้ "${name}" เรียบร้อยแล้ว`, 'success');
}

function changeRole() {
  const select = document.getElementById('roleSelect');
  const role = select?.value || 'viewer';
  if (role === 'admin' && !isEditorUnlocked()) {
    select.value = 'viewer';
    openEditorLoginModal();
    return;
  }
  if (role === 'viewer') {
    logoutEditorMode();
    return;
  }
  updateEditorAuthUI();
}

function applyRoleVisibility(isAdmin) {
  document.querySelectorAll('.admin-only').forEach(el => {
    el.style.display = isAdmin ? '' : 'none';
  });
}

/* ================= STORAGE & SEED DATA ================= */
function saveLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (e) {
    console.warn('LocalStorage quota warning:', e);
  }
}

function makeSamplePhotoSvg(bg1, bg2, icon, heading, sub) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
    <rect width="640" height="420" fill="url(#g)"/>
    <circle cx="320" cy="150" r="68" fill="rgba(255,255,255,0.16)"/>
    <text x="320" y="172" text-anchor="middle" font-size="64">${icon}</text>
    <text x="320" y="275" text-anchor="middle" fill="#ffffff" font-family="Prompt, Sarabun, sans-serif" font-size="26" font-weight="700">${heading}</text>
    <text x="320" y="315" text-anchor="middle" fill="#dbeafe" font-family="Prompt, Sarabun, sans-serif" font-size="18">${sub}</text>
    <text x="320" y="382" text-anchor="middle" fill="rgba(255,255,255,0.75)" font-family="Prompt, Sarabun, sans-serif" font-size="14">ภาพตัวอย่าง — อัปโหลดภาพกิจกรรมจริงได้จากเมนู คลังรูปกิจกรรม</text>
  </svg>`;
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

function loadLocalOrSeed() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      db = {
        ATHLETES: parsed.ATHLETES || [],
        STAFF: parsed.STAFF || [],
        FITNESS: parsed.FITNESS || [],
        FITDAYS: parsed.FITDAYS || [],
        PSYCHOLOGY: parsed.PSYCHOLOGY || [],
        INJURIES: parsed.INJURIES || [],
        GYM_PM: parsed.GYM_PM || [],
        NUTRITION: parsed.NUTRITION || [],
        ACTIVITY_PHOTOS: parsed.ACTIVITY_PHOTOS || [],
        OFFICIAL_DOCS: parsed.OFFICIAL_DOCS || [],
        MONTHLY_REPORTS: parsed.MONTHLY_REPORTS || [],
        COMPETITIONS: parsed.COMPETITIONS || []
      };
      migrateLegacyRecords();
    } catch {
      seedSampleDataLocal();
    }
  } else {
    seedSampleDataLocal();
  }

  const savedLogo = localStorage.getItem('skp_custom_logo');
  if (savedLogo) applyCustomLogo(savedLogo);
}

/** อัปเกรดข้อมูลเก่าให้อัตโนมัติ (เติมโรงเรียน, ปีการศึกษา 3 ปี, รายการแข่งขัน และตัวอย่าง ร.ร.เกาะแต้วฯ) */
function migrateLegacyRecords() {
  const today = getTodayStr();
  let changed = false;

  (db.ATHLETES || []).forEach(a => {
    if (!a.School) { a.School = 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์'; changed = true; }
  });
  (db.STAFF || []).forEach(s => {
    if (!s.School) { s.School = 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์'; changed = true; }
  });
  (db.FITNESS || []).forEach(f => {
    if (!f.School) { f.School = 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์'; changed = true; }
    if (!f.AcademicYear) { f.AcademicYear = '2569'; changed = true; }
    if (!f.Semester) { f.Semester = 'ภาคเรียนที่ 1'; changed = true; }
  });
  (db.FITDAYS || []).forEach(x => { if (!x.School) { x.School = 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์'; changed = true; } });
  (db.PSYCHOLOGY || []).forEach(x => {
    if (!x.School) { x.School = 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์'; changed = true; }
    if (!x.Competition) { x.Competition = 'การฝึกซ้อมประจำวัน'; changed = true; }
  });
  (db.INJURIES || []).forEach(x => { if (!x.School) { x.School = 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์'; changed = true; } });

  // เติมนักเรียนตัวอย่าง ร.ร.เกาะแต้วพิทยาสรรค์ (ด้านเกษตร และดนตรี) หากยังไม่มี
  if (!db.ATHLETES.some(a => a.School === 'โรงเรียนเกาะแต้วพิทยาสรรค์')) {
    db.ATHLETES.push(
      { ID: 'KT-01', StudentCode: '69201', School: 'โรงเรียนเกาะแต้วพิทยาสรรค์', Name: 'นายภูวนาท เกษตรรุ่งเรือง', Grade: 'ม.4', Room: '1', GroupType: 'นักเรียนความสามารถพิเศษ', Sport: 'เกษตร', Position: 'เกษตรอินทรีย์/พืชผักปลอดสาร', UpdatedAt: today },
      { ID: 'KT-02', StudentCode: '69202', School: 'โรงเรียนเกาะแต้วพิทยาสรรค์', Name: 'นางสาวพิมพ์ชนก เสียงไพเราะ', Grade: 'ม.5', Room: '2', GroupType: 'นักเรียนความสามารถพิเศษ', Sport: 'ดนตรี', Position: 'ดนตรีไทยและสากล', UpdatedAt: today },
      { ID: 'KT-03', StudentCode: '69203', School: 'โรงเรียนเกาะแต้วพิทยาสรรค์', Name: 'เด็กชายกันตพงศ์ ดินดี', Grade: 'ม.2', Room: '1', GroupType: 'นักเรียนความสามารถพิเศษ', Sport: 'เกษตร', Position: 'เพาะเห็ดและประมงน้ำจืด', UpdatedAt: today },
      { ID: 'KT-04', StudentCode: '69204', School: 'โรงเรียนเกาะแต้วพิทยาสรรค์', Name: 'นางสาวณัฐธิดา คีตศิลป์', Grade: 'ม.3', Room: '1', GroupType: 'นักเรียนความสามารถพิเศษ', Sport: 'ดนตรี', Position: 'ขับร้องและกีตาร์', UpdatedAt: today }
    );
    changed = true;
  }

  // เติมข้อมูลสมรรถภาพย้อนหลัง 3 ปีการศึกษา (2567–2569) หากยังไม่มีข้อมูลปี 2567–2568
  if (!db.FITNESS.some(f => f.AcademicYear === '2567' || f.AcademicYear === '2568')) {
    db.FITNESS.push(
      { ID: 'FIT-H1', AthleteID: 'ATH-01', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.2', Sport: 'ฟุตบอล', AcademicYear: '2567', Semester: 'ภาคเรียนที่ 1', Round: 'ครั้งที่ 1', Date: '2024-06-15', Time: '16:00', SitAndReach: 13, PushUp30s: 23, SitUp60s: 34, ShuttleRun: 10.9, Run800_1000: '03:55', DPERating: 'ดี' },
      { ID: 'FIT-H2', AthleteID: 'ATH-01', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.2', Sport: 'ฟุตบอล', AcademicYear: '2567', Semester: 'ภาคเรียนที่ 1', Round: 'ครั้งที่ 2', Date: '2024-09-18', Time: '16:10', SitAndReach: 14, PushUp30s: 26, SitUp60s: 36, ShuttleRun: 10.6, Run800_1000: '03:48', DPERating: 'ดี' },
      { ID: 'FIT-H3', AthleteID: 'ATH-01', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.2', Sport: 'ฟุตบอล', AcademicYear: '2567', Semester: 'ภาคเรียนที่ 2', Round: 'ครั้งที่ 1', Date: '2024-11-20', Time: '16:15', SitAndReach: 15, PushUp30s: 28, SitUp60s: 38, ShuttleRun: 10.4, Run800_1000: '03:40', DPERating: 'ดี' },
      { ID: 'FIT-H4', AthleteID: 'ATH-01', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.2', Sport: 'ฟุตบอล', AcademicYear: '2567', Semester: 'ภาคเรียนที่ 2', Round: 'ครั้งที่ 2', Date: '2025-02-20', Time: '16:15', SitAndReach: 16, PushUp30s: 30, SitUp60s: 40, ShuttleRun: 10.2, Run800_1000: '03:32', DPERating: 'ดีมาก' },
      { ID: 'FIT-H5', AthleteID: 'ATH-01', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.3', Sport: 'ฟุตบอล', AcademicYear: '2568', Semester: 'ภาคเรียนที่ 1', Round: 'ครั้งที่ 1', Date: '2025-06-14', Time: '16:05', SitAndReach: 16.5, PushUp30s: 31, SitUp60s: 42, ShuttleRun: 10.1, Run800_1000: '03:28', DPERating: 'ดีมาก' },
      { ID: 'FIT-H6', AthleteID: 'ATH-01', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.3', Sport: 'ฟุตบอล', AcademicYear: '2568', Semester: 'ภาคเรียนที่ 2', Round: 'ครั้งที่ 2', Date: '2026-02-18', Time: '16:20', SitAndReach: 17.5, PushUp30s: 33, SitUp60s: 44, ShuttleRun: 9.9, Run800_1000: '03:20', DPERating: 'ดีมาก' },
      { ID: 'FIT-KT1', AthleteID: 'KT-01', School: 'โรงเรียนเกาะแต้วพิทยาสรรค์', GroupType: 'นักเรียนความสามารถพิเศษ', Name: 'นายภูวนาท เกษตรรุ่งเรือง', Grade: 'ม.4', Sport: 'เกษตร', AcademicYear: '2569', Semester: 'ภาคเรียนที่ 1', Round: 'ครั้งที่ 1', Date: today, Time: '15:20', SitAndReach: 16, PushUp30s: 28, SitUp60s: 39, ShuttleRun: 10.4, Run800_1000: '03:38', DPERating: 'ดี' }
    );
    changed = true;
  }

  // เติมข้อมูลจิตวิทยารายการแข่งขันครบ 3 ระยะ (ก่อนแข่ง / ระหว่างแข่ง / หลังแข่ง) หากยังไม่มี
  if (!db.PSYCHOLOGY.some(p => String(p.Phase || '').includes('ระหว่างแข่ง'))) {
    db.PSYCHOLOGY.unshift(
      { ID: 'PSY-C1', AthleteID: 'ATH-01', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.4', Sport: 'ฟุตบอล', Competition: 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', Phase: 'ก่อนแข่ง (Pre-Competition)', Date: today, Time: '08:30', RPE: 3, Mood: 'มุ่งมั่นสูง', SleepHours: 8.5, Note: 'สมาธิดี มีความมั่นใจก่อนลงสนาม' },
      { ID: 'PSY-C2', AthleteID: 'ATH-01', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.4', Sport: 'ฟุตบอล', Competition: 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', Phase: 'ระหว่างแข่ง (During Competition)', Date: today, Time: '10:15', RPE: 7, Mood: 'มุ่งมั่นสูง', SleepHours: 8.5, Note: 'พักครึ่งแรก คุมอารมณ์ได้ดี ไม่ตื่นตระหนก' },
      { ID: 'PSY-C3', AthleteID: 'ATH-01', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.4', Sport: 'ฟุตบอล', Competition: 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', Phase: 'หลังแข่ง (Post-Competition)', Date: today, Time: '11:45', RPE: 8, Mood: 'เหนื่อยล้าปานกลาง', SleepHours: 8.5, Note: 'จบแมตช์เต็ม 90 นาที เติมเกลือแร่และคูลดาวน์แล้ว' },
      { ID: 'PSY-C4', AthleteID: 'ATH-03', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นางสาวกัญญาวีร์ รัตนพันธ์', Grade: 'ม.3', Sport: 'วอลเลย์บอล', Competition: 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', Phase: 'ก่อนแข่ง (Pre-Competition)', Date: today, Time: '09:00', RPE: 4, Mood: 'ตื่นเต้น/กดดันเล็กน้อย', SleepHours: 7.5, Note: 'ฝึกหายใจแบบกล่อง 4-4-4-4 ก่อนแข่ง' },
      { ID: 'PSY-C5', AthleteID: 'ATH-03', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นางสาวกัญญาวีร์ รัตนพันธ์', Grade: 'ม.3', Sport: 'วอลเลย์บอล', Competition: 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', Phase: 'ระหว่างแข่ง (During Competition)', Date: today, Time: '10:30', RPE: 6, Mood: 'มุ่งมั่นสูง', SleepHours: 7.5, Note: 'สื่อสารกับเพื่อนร่วมทีมได้ดีมากในเซตที่ 2' },
      { ID: 'PSY-C6', AthleteID: 'ATH-03', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', GroupType: 'นักกีฬา', Name: 'นางสาวกัญญาวีร์ รัตนพันธ์', Grade: 'ม.3', Sport: 'วอลเลย์บอล', Competition: 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', Phase: 'หลังแข่ง (Post-Competition)', Date: today, Time: '12:00', RPE: 7, Mood: 'สดชื่น/พร้อมแข่งขัน', SleepHours: 7.5, Note: 'ขวัญกำลังใจดีเยี่ยม พร้อมแข่งรอบถัดไป' }
    );
    changed = true;
  }

  // อัปเกรดข้อมูลห้องฟิตเนสเดิมให้มีรายชื่อผู้เข้าใช้และการดูแลความสะอาด
  (db.GYM_PM || []).forEach(g => {
    if (!g.School) { g.School = 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์'; changed = true; }
    if (!g.UserNames) { g.UserNames = 'นายธนกฤต สุขสวัสดิ์, นายพีรพัฒน์ จันทร์แก้ว, นายณัฐวุฒิ ศรีสงขลา'; changed = true; }
    if (!g.CleaningStatus) { g.CleaningStatus = 'ทำความสะอาดเรียบร้อย'; changed = true; }
    if (!g.CleaningDetail) { g.CleaningDetail = 'เช็ดเบาะและด้ามจับด้วยน้ำยาฆ่าเชื้อ กวาดถูพื้นยาง จัดเรียงดัมเบลเข้าชั้นเรียบร้อย'; changed = true; }
  });

  // เติมรายการแข่งขันตั้งต้นหากยังไม่มี
  if (!Array.isArray(db.COMPETITIONS)) { db.COMPETITIONS = []; changed = true; }
  if (!db.COMPETITIONS.length) {
    db.COMPETITIONS.push(
      { ID: 'COMP-01', Name: 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', Sport: 'ALL', DateFrom: '', DateTo: '', Venue: 'ระดับภาคใต้ / ระดับประเทศ', CreatedAt: today },
      { ID: 'COMP-02', Name: 'กีฬานักเรียนนักศึกษาจังหวัดสงขลา ประจำปี ๒๕๖๙', School: 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', Sport: 'ALL', DateFrom: '', DateTo: '', Venue: 'สนามกีฬาติณสูลานนท์ จังหวัดสงขลา', CreatedAt: today },
      { ID: 'COMP-03', Name: 'การประกวด/แข่งขันทักษะวิชาการ (เกษตรและดนตรี) ร.ร.เกาะแต้วพิทยาสรรค์', School: 'โรงเรียนเกาะแต้วพิทยาสรรค์', Sport: 'ALL', DateFrom: '', DateTo: '', Venue: 'โรงเรียนเกาะแต้วพิทยาสรรค์', CreatedAt: today }
    );
    changed = true;
  }

  if (changed) saveLocal();
}

function seedSampleDataLocal() {
  const today = getTodayStr();
  db = {
    ATHLETES: [
      { ID: 'ATH-01', StudentCode: '69001', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.4', Room: '1', GroupType: 'นักกีฬา', Sport: 'ฟุตบอล', Position: 'กองกลาง', UpdatedAt: today },
      { ID: 'ATH-02', StudentCode: '69002', Name: 'นายพีรพัฒน์ จันทร์แก้ว', Grade: 'ม.5', Room: '2', GroupType: 'นักกีฬา', Sport: 'ฟุตซอล', Position: 'ตัวเป้า (Pivot)', UpdatedAt: today },
      { ID: 'ATH-03', StudentCode: '69003', Name: 'นางสาวกัญญาวีร์ รัตนพันธ์', Grade: 'ม.3', Room: '1', GroupType: 'นักกีฬา', Sport: 'วอลเลย์บอล', Position: 'หัวเสา (OH)', UpdatedAt: today },
      { ID: 'ATH-04', StudentCode: '69004', Name: 'นายอารีฟ หะยีมะสาและ', Grade: 'ม.6', Room: '1', GroupType: 'นักกีฬา', Sport: 'ปันจักสีลัต', Position: 'ต่อสู้ รุ่น C', UpdatedAt: today },
      { ID: 'ATH-05', StudentCode: '69005', Name: 'นางสาวปาณิสรา ทองคำ', Grade: 'ม.2', Room: '3', GroupType: 'นักกีฬา', Sport: 'กรีฑา', Position: 'วิ่ง 400 ม. / 800 ม.', UpdatedAt: today },
      { ID: 'ATH-06', StudentCode: '69006', Name: 'นายณัฐวุฒิ ศรีสงขลา', Grade: 'ม.4', Room: '2', GroupType: 'นักกีฬา', Sport: 'ตะกร้อ', Position: 'ตัวฟาด', UpdatedAt: today },
      { ID: 'STD-07', StudentCode: '69101', Name: 'เด็กชายกิตติภพ ใจดี', Grade: 'ม.1', Room: '4', GroupType: 'นักเรียนทั่วไป', Sport: '-', Position: '-', UpdatedAt: today }
    ],
    STAFF: [
      { ID: 'STF-01', StaffCode: 'T001', Name: 'นายวิชัย พลศึกษา', Department: 'กลุ่มสาระสุขศึกษาและพลศึกษา', Position: 'ครูผู้ฝึกสอนฟุตบอล', Sport: 'ฟุตบอล', Phone: '081-234-5678', GroupType: 'บุคลากร', UpdatedAt: today },
      { ID: 'STF-02', StaffCode: 'T002', Name: 'นางสาวนัฏฐากานต์ ทิพย์สุราษฎร์', Department: 'งานพัฒนาการกีฬา', Position: 'ผู้ช่วยนักพัฒนาการกีฬา', Sport: 'ออกกำลังกายทั่วไป', Phone: '089-876-5432', GroupType: 'บุคลากร', UpdatedAt: today },
      { ID: 'STF-03', StaffCode: 'T003', Name: 'นางสุภาพร วงศ์สงขลา', Department: 'ฝ่ายบริหารงานวิชาการ', Position: 'ครูชำนาญการ', Sport: 'ออกกำลังกายทั่วไป', Phone: '086-555-1234', GroupType: 'บุคลากร', UpdatedAt: today }
    ],
    FITNESS: [
      { ID: 'FIT-001', AthleteID: 'ATH-01', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.4', Sport: 'ฟุตบอล', Round: 'ครั้งที่ 1', Date: today, Time: '16:15', SitAndReach: 18, PushUp30s: 34, SitUp60s: 46, ShuttleRun: 9.8, Run800_1000: '03:15', DPERating: 'ดีมาก' },
      { ID: 'FIT-002', AthleteID: 'ATH-02', GroupType: 'นักกีฬา', Name: 'นายพีรพัฒน์ จันทร์แก้ว', Grade: 'ม.5', Sport: 'ฟุตซอล', Round: 'ครั้งที่ 1', Date: today, Time: '16:30', SitAndReach: 15, PushUp30s: 30, SitUp60s: 42, ShuttleRun: 10.1, Run800_1000: '03:28', DPERating: 'ดีมาก' },
      { ID: 'FIT-003', AthleteID: 'ATH-03', GroupType: 'นักกีฬา', Name: 'นางสาวกัญญาวีร์ รัตนพันธ์', Grade: 'ม.3', Sport: 'วอลเลย์บอล', Round: 'ครั้งที่ 1', Date: today, Time: '16:45', SitAndReach: 21, PushUp30s: 24, SitUp60s: 36, ShuttleRun: 10.6, Run800_1000: '03:45', DPERating: 'ดี' },
      { ID: 'FIT-004', AthleteID: 'ATH-04', GroupType: 'นักกีฬา', Name: 'นายอารีฟ หะยีมะสาและ', Grade: 'ม.6', Sport: 'ปันจักสีลัต', Round: 'ครั้งที่ 1', Date: today, Time: '17:00', SitAndReach: 22, PushUp30s: 36, SitUp60s: 48, ShuttleRun: 9.6, Run800_1000: '03:10', DPERating: 'ดีมาก' },
      { ID: 'FIT-005', AthleteID: 'ATH-05', GroupType: 'นักกีฬา', Name: 'นางสาวปาณิสรา ทองคำ', Grade: 'ม.2', Sport: 'กรีฑา', Round: 'ครั้งที่ 1', Date: today, Time: '17:10', SitAndReach: 19, PushUp30s: 25, SitUp60s: 38, ShuttleRun: 10.2, Run800_1000: '03:22', DPERating: 'ดีมาก' },
      { ID: 'FIT-006', AthleteID: 'ATH-06', GroupType: 'นักกีฬา', Name: 'นายณัฐวุฒิ ศรีสงขลา', Grade: 'ม.4', Sport: 'ตะกร้อ', Round: 'ครั้งที่ 1', Date: today, Time: '17:20', SitAndReach: 20, PushUp30s: 31, SitUp60s: 44, ShuttleRun: 10.0, Run800_1000: '03:30', DPERating: 'ดีมาก' },
      { ID: 'FIT-007', AthleteID: 'STF-01', GroupType: 'บุคลากร', Name: 'นายวิชัย พลศึกษา', Grade: 'บุคลากร', Sport: 'ฟุตบอล', Round: 'ครั้งที่ 1', Date: today, Time: '15:30', SitAndReach: 16, PushUp30s: 26, SitUp60s: 34, ShuttleRun: 10.8, Run800_1000: '04:05', DPERating: 'ดี' }
    ],
    FITDAYS: [
      { ID: 'FD-001', AthleteID: 'ATH-01', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.4', Sport: 'ฟุตบอล', Date: today, Time: '15:45', Weight: 62.5, BMI: 20.8, BodyFatPct: 11.4, MuscleMass: 52.1, VisceralFat: 3, WaterPct: 62.5, BMR: 1680, BodyAge: 16 },
      { ID: 'FD-002', AthleteID: 'ATH-03', GroupType: 'นักกีฬา', Name: 'นางสาวกัญญาวีร์ รัตนพันธ์', Grade: 'ม.3', Sport: 'วอลเลย์บอล', Date: today, Time: '15:55', Weight: 54.0, BMI: 19.6, BodyFatPct: 17.8, MuscleMass: 41.5, VisceralFat: 2, WaterPct: 58.4, BMR: 1390, BodyAge: 15 },
      { ID: 'FD-003', AthleteID: 'STF-03', GroupType: 'บุคลากร', Name: 'นางสุภาพร วงศ์สงขลา', Grade: 'บุคลากร', Sport: 'ออกกำลังกายทั่วไป', Date: today, Time: '16:10', Weight: 58.2, BMI: 22.1, BodyFatPct: 24.5, MuscleMass: 39.8, VisceralFat: 5, WaterPct: 55.2, BMR: 1320, BodyAge: 36 }
    ],
    PSYCHOLOGY: [
      { ID: 'PSY-001', AthleteID: 'ATH-01', GroupType: 'นักกีฬา', Name: 'นายธนกฤต สุขสวัสดิ์', Grade: 'ม.4', Sport: 'ฟุตบอล', Phase: 'หลังซ้อม (Post-Training)', Date: today, Time: '18:00', RPE: 7, Mood: 'สดชื่น/พร้อมซ้อม', SleepHours: 8, Note: 'ซ้อมแทคติกทีมเต็มรูปแบบ' },
      { ID: 'PSY-002', AthleteID: 'ATH-02', GroupType: 'นักกีฬา', Name: 'นายพีรพัฒน์ จันทร์แก้ว', Grade: 'ม.5', Sport: 'ฟุตซอล', Phase: 'หลังซ้อม (Post-Training)', Date: today, Time: '18:05', RPE: 8, Mood: 'เหนื่อยล้าปานกลาง', SleepHours: 7, Note: 'ฝึกสปีดต้นและจบสกอร์' },
      { ID: 'PSY-003', AthleteID: 'ATH-04', GroupType: 'นักกีฬา', Name: 'นายอารีฟ หะยีมะสาและ', Grade: 'ม.6', Sport: 'ปันจักสีลัต', Phase: 'หลังซ้อม (Post-Training)', Date: today, Time: '18:10', RPE: 6, Mood: 'มุ่งมั่นสูง', SleepHours: 8, Note: 'ซ้อมลงนวม 3 ยก' },
      { ID: 'PSY-004', AthleteID: 'STF-01', GroupType: 'บุคลากร', Name: 'นายวิชัย พลศึกษา', Grade: 'บุคลากร', Sport: 'ฟุตบอล', Phase: 'หลังซ้อม (Post-Training)', Date: today, Time: '17:45', RPE: 5, Mood: 'สดชื่น/พร้อมซ้อม', SleepHours: 7, Note: 'วิ่งออกกำลังกายหลังคุมซ้อม' }
    ],
    INJURIES: [
      { ID: 'INJ-001', AthleteID: 'ATH-02', GroupType: 'นักกีฬา', Name: 'นายพีรพัฒน์ จันทร์แก้ว', Grade: 'ม.5', Sport: 'ฟุตซอล', Date: today, Time: '17:30', InjuryArea: 'ข้อเท้าขวาแพลงเล็กน้อย', Severity: 'เล็กน้อย (ระดับ 1)', RTPStatus: 'ฝึกฟื้นฟู (Rehab)', Treatment: 'ประคบเย็น พันผ้ายืด งดปะทะ 3 วัน' }
    ],
    GYM_PM: [
      { ID: 'PM-001', Date: today, TimeRange: '16:00 - 18:00', Sport: 'ฟุตบอล / ฟุตซอล', Grade: 'ม.4 - ม.5', AthleteCount: 28, EquipmentChecked: 'ลู่วิ่งไฟฟ้า 4 เครื่อง, ชุดดัมเบล, บาร์เบล', PMStatus: 'ปกติพร้อมใช้งาน', IssueNote: 'ตรวจสอบความตึงสายพานและน็อตยึดเรียบร้อย' }
    ],
    NUTRITION: [
      {
        ID: 'NUT-001',
        Date: today,
        Time: '12:00',
        Meal: 'มื้อกลางวัน',
        Menu: 'ข้าวกล้อง (2 ทัพพี) + อกไก่ย่างไม่ติดหนัง (4 ช้อนกินข้าว) + ผัดผักรวมน้ำมันน้อย (2 ทัพพี) + กล้วยน้ำว้า (1 ผล)',
        Calories: 550,
        ProteinG: 36,
        CarbsG: 65,
        FatG: 10,
        DohRating: 'ดีเยี่ยม (ผ่านเกณฑ์ 2:1:1 กรมอนามัย)',
        DohRatio: 'ผัก 2 : ข้าว-แป้ง 1 : เนื้อสัตว์ 1 (เกณฑ์กรมอนามัย 2:1:1)',
        TargetGroup: 'นักกีฬาทุกชนิดกีฬา (ม.1-ม.6)',
        Note: 'พลังงานเหมาะสมตามเกณฑ์ Thai DRI | ปริมาณผักผ่านเกณฑ์ 2:1:1 | โปรตีนเพียงพอต่อการฟื้นฟูกล้ามเนื้อ | ผ่านเกณฑ์ลดหวาน-มัน-เค็ม 6:6:1',
        PhotoData: makeSamplePhotoSvg('#059669', '#047857', '🥗', 'ตัวอย่างมื้ออาหารนักกีฬา 2:1:1', 'ข้าวกล้อง + อกไก่ย่าง + ผัดผักรวม + กล้วยน้ำว้า')
      }
    ],
    ACTIVITY_PHOTOS: [
      {
        ID: 'ACT-001',
        Date: today,
        Category: 'ทดสอบสมรรถภาพ (DPE)',
        Title: 'การทดสอบสมรรถภาพทางกายตามเกณฑ์กรมพลศึกษา',
        Caption: 'ดำเนินการทดสอบความอ่อนตัว ดันพื้น ลุก-นั่ง และวิ่งเก็บของ ณ สนามกีฬาโรงเรียนอบจ.สงขลาพิทยานุสรณ์',
        IncludeInAppendix: true,
        ImageData: makeSamplePhotoSvg('#1e3a8a', '#2563eb', '🏃', 'ทดสอบสมรรถภาพทางกาย (DPE)', 'นักกีฬา 6 ชนิดกีฬา ระดับชั้น ม.1–ม.6')
      },
      {
        ID: 'ACT-002',
        Date: today,
        Category: 'ห้องออกกำลังกาย & PM',
        Title: 'การฝึกซ้อมเวทเทรนนิ่งและตรวจบำรุงรักษาอุปกรณ์ (PM)',
        Caption: 'กำกับดูแลนักกีฬาฝึกเสริมสร้างกล้ามเนื้อและตรวจสอบความปลอดภัยลู่วิ่งไฟฟ้าและชุดดัมเบล',
        IncludeInAppendix: true,
        ImageData: makeSamplePhotoSvg('#0f766e', '#0284c7', '🏋️', 'ห้องออกกำลังกาย & ตรวจเช็ก PM', 'ตรวจสอบความปลอดภัยอุปกรณ์ประจำเดือน')
      }
    ],
    OFFICIAL_DOCS: [
      {
        ID: 'DOC-001',
        DocNo: 'สข ๕๑๐๑๓/๐๐๑',
        DocType: 'memo',
        DocDate: SarabanEngine.formatThaiDate(today, false),
        Subject: `รายงานผลการดำเนินงานด้านวิทยาศาสตร์การกีฬา ประจำเดือน${SarabanEngine.formatThaiMonthYear(today)}`,
        Recipient: 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์',
        Score: 100,
        BodySnapshot: '',
        SavedAt: today
      }
    ],
    MONTHLY_REPORTS: [],
    COMPETITIONS: []
  };
  migrateLegacyRecords();
  saveLocal();
}

/* ================= CRUD OPERATIONS ================= */
function findPersonByName(name) {
  const target = String(name || '').trim();
  const st = (db.ATHLETES || []).find(a => String(a.Name || '').trim() === target);
  if (st) return { ...st, GroupType: st.GroupType || 'นักกีฬา' };
  const sf = (db.STAFF || []).find(s => String(s.Name || '').trim() === target);
  if (sf) return { ...sf, School: sf.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', Grade: 'บุคลากร', GroupType: 'บุคลากร' };
  return null;
}

function findAthleteByName(name) {
  return findPersonByName(name);
}

function groupBadgeHtml(groupType) {
  const gt = groupType || 'นักกีฬา';
  const cls = gt === 'บุคลากร' ? 'badge-staff'
    : gt === 'นักเรียนความสามารถพิเศษ' ? 'badge-talent'
    : gt === 'นักเรียนทั่วไป' ? 'badge-student'
    : 'badge-athlete';
  return `<span class="badge ${cls}">${escapeHtml(gt)}</span>`;
}

function schoolBadgeHtml(school) {
  const sc = school || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  if (sc.includes('เกาะแต้ว')) {
    return `<span class="badge badge-school-kt">ร.ร.เกาะแต้วฯ</span>`;
  }
  return `<span class="badge badge-school-skp">ร.ร.อบจ.สงขลาฯ</span>`;
}

function syncSkillOptionsBySchool(schoolSelId, skillSelId, groupSelId = null, includeGeneralExercise = false) {
  const scEl = document.getElementById(schoolSelId);
  const spEl = document.getElementById(skillSelId);
  const gtEl = groupSelId ? document.getElementById(groupSelId) : null;
  if (!scEl || !spEl) return;

  const isKT = String(scEl.value || '').includes('เกาะแต้ว');
  const prevVal = spEl.value;

  if (isKT) {
    // โรงเรียนเกาะแต้วพิทยาสรรค์: เฉพาะความสามารถพิเศษ 1. เกษตร และ 2. ดนตรี (+ นักเรียนทั่วไป)
    const opts = [
      { v: 'เกษตร', t: '1. เกษตร (ร.ร.เกาะแต้วพิทยาสรรค์)' },
      { v: 'ดนตรี', t: '2. ดนตรี (ร.ร.เกาะแต้วพิทยาสรรค์)' },
      { v: '-', t: '- (นักเรียนทั่วไป)' }
    ];
    if (includeGeneralExercise) opts.push({ v: 'ออกกำลังกายทั่วไป', t: 'ออกกำลังกายทั่วไป' });
    spEl.innerHTML = opts.map(o => `<option value="${escapeHtml(o.v)}">${escapeHtml(o.t)}</option>`).join('');
    if (opts.some(o => o.v === prevVal)) spEl.value = prevVal;
    else spEl.value = 'เกษตร';
    if (gtEl && gtEl.value !== 'บุคลากร') gtEl.value = 'นักเรียนความสามารถพิเศษ';
  } else {
    // โรงเรียนอบจ.สงขลาพิทยานุสรณ์: 6 ชนิดกีฬา (+ นักเรียนทั่วไป)
    const opts = SPORTS_LIST.map(s => ({ v: s, t: s }));
    if (includeGeneralExercise) opts.push({ v: 'ออกกำลังกายทั่วไป', t: 'ออกกำลังกายทั่วไป' });
    opts.push({ v: '-', t: '- (นักเรียนทั่วไป)' });
    spEl.innerHTML = opts.map(o => `<option value="${escapeHtml(o.v)}">${escapeHtml(o.t)}</option>`).join('');
    if (opts.some(o => o.v === prevVal)) spEl.value = prevVal;
    else spEl.value = 'ฟุตบอล';
    if (gtEl && gtEl.value === 'นักเรียนความสามารถพิเศษ') gtEl.value = 'นักกีฬา';
  }

  if (skillSelId === 'athSport') {
    const lbl = document.getElementById('athSportLabel');
    if (lbl) lbl.textContent = isKT ? 'ความสามารถพิเศษ (ร.ร.เกาะแต้วฯ : เกษตร / ดนตรี)' : 'ชนิดกีฬา (ร.ร.อบจ.สงขลาฯ : 6 ชนิดกีฬา)';
  }
}

function onAthleteSchoolChange() {
  syncSkillOptionsBySchool('athSchool', 'athSport', 'athGroupType', false);
}

function persistRecord(moduleKey, rec, allowPublic = false) {
  if (!allowPublic && !isEditorUnlocked()) {
    showToast('กรุณาเข้าสู่ระบบผู้เข้าใช้ (รหัสตั้งต้น 1234) เพื่อบันทึกหรือแก้ไขข้อมูล', 'warn');
    openEditorLoginModal();
    return;
  }
  rec.ID = rec.ID || (moduleKey.slice(0, 3) + '-' + Date.now());
  if (!rec.RecordedBy) rec.RecordedBy = isEditorUnlocked() ? getEditorDisplayLabel() : 'โหมดเด็กกรอกด่วน';
  if (rec.Name && !rec.AthleteID && moduleKey !== 'ATHLETES') {
    const matched = findAthleteByName(rec.Name);
    if (matched) rec.AthleteID = matched.ID;
  }
  db[moduleKey].unshift(rec);
  saveLocal();
  renderAll();
  showToast('บันทึกข้อมูลเรียบร้อยแล้ว', 'success');

  if (isGoogleAppsScript) {
    setSyncStatus('⏳ กำลังบันทึกลง Google Sheets...', true);
    google.script.run
      .withSuccessHandler(() => setSyncStatus('● ซิงค์ Google Sheets แล้ว'))
      .withFailureHandler(err => setSyncStatus('⚠️ บันทึกในเครื่องแล้ว (Sheets: ' + err.message + ')', true))
      .saveRecord(moduleKey, rec);
  } else if (typeof CloudSync !== 'undefined' && CloudSync.isConfigured()) {
    CloudSync.pushOp({ action: 'saveRecord', moduleKey, record: rec });
  }
}

function updateItem(moduleKey, updatedObj) {
  if (!isEditorUnlocked()) {
    showToast('กรุณาเข้าสู่ระบบผู้เข้าใช้ (รหัสตั้งต้น 1234) เพื่อแก้ไขข้อมูล', 'warn');
    openEditorLoginModal();
    return;
  }
  const idx = db[moduleKey].findIndex(x => x.ID === updatedObj.ID);
  if (idx === -1) return;
  db[moduleKey][idx] = { ...db[moduleKey][idx], ...updatedObj, LastEditedBy: getEditorDisplayLabel() };
  saveLocal();
  renderAll();
  showToast('แก้ไขข้อมูลเรียบร้อยแล้ว', 'success');

  if (isGoogleAppsScript) {
    setSyncStatus('⏳ กำลังอัปเดต Google Sheets...', true);
    google.script.run
      .withSuccessHandler(() => setSyncStatus('● อัปเดต Google Sheets แล้ว'))
      .withFailureHandler(err => setSyncStatus('⚠️ แก้ไขในเครื่องแล้ว (Sheets: ' + err.message + ')', true))
      .updateRecord(moduleKey, db[moduleKey][idx]);
  } else if (typeof CloudSync !== 'undefined' && CloudSync.isConfigured()) {
    CloudSync.pushOp({ action: 'updateRecord', moduleKey, record: db[moduleKey][idx] });
  }
}

function deleteItem(moduleKey, id) {
  if (!isEditorUnlocked()) {
    showToast('กรุณาเข้าสู่ระบบผู้เข้าใช้ (รหัสตั้งต้น 1234) เพื่อลบข้อมูล', 'warn');
    openEditorLoginModal();
    return;
  }
  if (!confirm('ยืนยันการลบรายการนี้ใช่หรือไม่?')) return;
  db[moduleKey] = db[moduleKey].filter(x => x.ID !== id);
  saveLocal();
  renderAll();
  showToast('ลบรายการเรียบร้อยแล้ว', 'warn');

  if (isGoogleAppsScript) {
    google.script.run.deleteRecord(moduleKey, id);
  } else if (typeof CloudSync !== 'undefined' && CloudSync.isConfigured()) {
    CloudSync.pushOp({ action: 'deleteRecord', moduleKey, id });
  }
}

/* ================= ATHLETE & STAFF AUTOCOMPLETE ================= */
function populateAthleteDatalist() {
  const dl = document.getElementById('athleteNameList');
  if (!dl) return;
  const studentOpts = (db.ATHLETES || []).map(a =>
    `<option value="${escapeHtml(a.Name)}">[${escapeHtml(a.School?.includes('เกาะแต้ว') ? 'เกาะแต้วฯ' : 'อบจ.สงขลาฯ')} • ${escapeHtml(a.GroupType || 'นักกีฬา')}] ${escapeHtml(a.Grade)}${a.Room && a.Room !== '-' ? '/' + escapeHtml(a.Room) : ''} • ${escapeHtml(a.Sport || '-')}</option>`
  );
  const staffOpts = (db.STAFF || []).map(s =>
    `<option value="${escapeHtml(s.Name)}">[บุคลากร • ${escapeHtml(s.School?.includes('เกาะแต้ว') ? 'เกาะแต้วฯ' : 'อบจ.สงขลาฯ')}] ${escapeHtml(s.Department || '')} • ${escapeHtml(s.Position || '')}</option>`
  );
  dl.innerHTML = [...studentOpts, ...staffOpts].join('');
}

function autoFillAthleteMeta(nameInputId, gradeSelectId, sportSelectId, groupTypeSelectId, schoolSelectId) {
  const nameEl = document.getElementById(nameInputId);
  if (!nameEl) return;
  const person = findPersonByName(nameEl.value);
  if (!person) return;
  const gEl = document.getElementById(gradeSelectId);
  const sEl = document.getElementById(sportSelectId);
  const gtEl = groupTypeSelectId ? document.getElementById(groupTypeSelectId) : null;
  const scEl = schoolSelectId ? document.getElementById(schoolSelectId) : null;
  if (scEl && person.School) {
    scEl.value = person.School;
    if (sportSelectId) syncSkillOptionsBySchool(schoolSelectId, sportSelectId, groupTypeSelectId, true);
  }
  if (gtEl && person.GroupType) gtEl.value = person.GroupType;
  if (gEl) {
    if (person.GroupType === 'บุคลากร') gEl.value = 'บุคลากร';
    else if (GRADES_LIST.includes(person.Grade)) gEl.value = person.Grade;
  }
  if (sEl && person.Sport && Array.from(sEl.options).some(o => o.value === person.Sport)) {
    sEl.value = person.Sport;
  }
}

function autoCalcBmi() {
  const w = parseFloat(document.getElementById('fdWeight')?.value);
  const h = parseFloat(document.getElementById('fdHeight')?.value);
  if (w > 0 && h > 50) {
    const bmi = (w / Math.pow(h / 100, 2)).toFixed(1);
    document.getElementById('fdBmi').value = bmi;
  }
}

/* ================= EXCEL / CSV BULK IMPORT ================= */
async function handleExcelImportFile(e, targetModule) {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!isEditorUnlocked()) {
    showToast('กรุณาเข้าสู่ระบบผู้เข้าใช้ (รหัสตั้งต้น 1234) เพื่อนำเข้าไฟล์ Excel / CSV', 'warn');
    openEditorLoginModal();
    e.target.value = '';
    return;
  }
  try {
    const { sheetName, rows } = await ExcelHelper.readSpreadsheetFile(file);
    if (!rows.length) {
      showToast('ไม่พบข้อมูลในไฟล์ที่แนบมา', 'warn');
      e.target.value = '';
      return;
    }
    const today = getTodayStr();
    const defaultSchool = targetModule === 'STAFF'
      ? (document.getElementById('staffImportDefaultSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์')
      : (document.getElementById('studentImportDefaultSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์');
    const mapped = targetModule === 'STAFF'
      ? ExcelHelper.mapStaffRows(rows, today, defaultSchool)
      : ExcelHelper.mapStudentRows(rows, 'นักเรียนทั่วไป', today, defaultSchool);

    if (!mapped.length) {
      showToast('ไม่พบคอลัมน์ "ชื่อ-สกุล" หรือ "ชื่อ" ในไฟล์ กรุณาตรวจสอบหัวตารางหรือดาวน์โหลดไฟล์ต้นแบบ', 'error');
      e.target.value = '';
      return;
    }

    pendingExcelImport = { moduleKey: targetModule, rows: mapped };
    const titleEl = document.getElementById('excelModalTitle');
    const sumEl = document.getElementById('excelImportSummary');
    const tblEl = document.getElementById('excelPreviewTable');

    const skpCnt = mapped.filter(x => (x.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์') === 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์').length;
    const ktCnt = mapped.filter(x => x.School === 'โรงเรียนเกาะแต้วพิทยาสรรค์').length;

    if (titleEl) {
      titleEl.textContent = targetModule === 'STAFF'
        ? '📊 ตรวจสอบข้อมูลบุคลากรทั้งโรงเรียนก่อนนำเข้า (รองรับทั้ง ๒ โรงเรียน)'
        : '📊 ตรวจสอบข้อมูลนักเรียนทั้งโรงเรียนก่อนนำเข้า (รองรับทั้ง ๒ โรงเรียน)';
    }
    if (sumEl) {
      const athCount = mapped.filter(x => x.GroupType === 'นักกีฬา').length;
      const genCount = mapped.filter(x => x.GroupType === 'นักเรียนทั่วไป').length;
      sumEl.innerHTML = targetModule === 'STAFF'
        ? `อ่านจากชีต <strong>${escapeHtml(sheetName)}</strong> พบรายชื่อบุคลากรทั้งหมด <strong>${mapped.length}</strong> คน (🏫 ร.ร.อบจ.สงขลาฯ <strong>${skpCnt}</strong> คน • 🌱 ร.ร.เกาะแต้วฯ <strong>${ktCnt}</strong> คน — แสดงตัวอย่าง 10 แถวแรก)`
        : `อ่านจากชีต <strong>${escapeHtml(sheetName)}</strong> พบนักเรียนทั้งหมด <strong>${mapped.length}</strong> คน (🏫 อบจ.สงขลาฯ ${skpCnt} • 🌱 เกาะแต้วฯ ${ktCnt} | นักกีฬา ${athCount} • ทั่วไป ${genCount} — แสดงตัวอย่าง 10 แถวแรก)`;
    }

    if (tblEl) {
      const preview = mapped.slice(0, 10);
      if (targetModule === 'STAFF') {
        tblEl.innerHTML = `
          <thead><tr><th>รหัส</th><th>โรงเรียน</th><th>ชื่อ-สกุล</th><th>กลุ่มสาระ/ฝ่าย</th><th>ตำแหน่ง</th><th>กีฬา/กิจกรรม</th></tr></thead>
          <tbody>${preview.map(r => `<tr><td>${escapeHtml(r.StaffCode)}</td><td>${schoolBadgeHtml(r.School)}</td><td><strong>${escapeHtml(r.Name)}</strong></td><td>${escapeHtml(r.Department)}</td><td>${escapeHtml(r.Position)}</td><td>${escapeHtml(r.Sport)}</td></tr>`).join('')}</tbody>
        `;
      } else {
        tblEl.innerHTML = `
          <thead><tr><th>รหัสนักเรียน</th><th>โรงเรียน</th><th>ชื่อ-สกุล</th><th>ประเภท</th><th>ชั้น/ห้อง</th><th>ชนิดกีฬา/ด้าน</th></tr></thead>
          <tbody>${preview.map(r => `<tr><td>${escapeHtml(r.StudentCode)}</td><td>${schoolBadgeHtml(r.School)}</td><td><strong>${escapeHtml(r.Name)}</strong></td><td>${groupBadgeHtml(r.GroupType)}</td><td>${escapeHtml(r.Grade)}/${escapeHtml(r.Room)}</td><td>${escapeHtml(r.Sport)}</td></tr>`).join('')}</tbody>
        `;
      }
    }

    document.getElementById('excelImportModal').classList.add('show');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    e.target.value = '';
  }
}

function closeExcelImportModal() {
  document.getElementById('excelImportModal').classList.remove('show');
  pendingExcelImport = null;
}

function confirmExcelImport() {
  if (!pendingExcelImport) return;
  const { moduleKey, rows } = pendingExcelImport;
  const mode = document.querySelector('input[name="excelImportMode"]:checked')?.value || 'upsert';
  const list = db[moduleKey] || [];
  let added = 0, updated = 0;

  rows.forEach(item => {
    if (mode === 'upsert') {
      const codeKey = moduleKey === 'STAFF' ? 'StaffCode' : 'StudentCode';
      const itemSch = item.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
      const existingIdx = list.findIndex(x => {
        const xSch = x.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
        if (xSch !== itemSch) return false;
        return (item[codeKey] && x[codeKey] && String(x[codeKey]) === String(item[codeKey])) ||
          String(x.Name || '').trim() === String(item.Name || '').trim();
      });
      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...item, ID: list[existingIdx].ID };
        updated++;
        return;
      }
    }
    list.push(item);
    added++;
  });

  db[moduleKey] = list;
  saveLocal();
  renderAll();
  closeExcelImportModal();
  showToast(`นำเข้าข้อมูลสำเร็จ! เพิ่มใหม่ ${added} รายการ${updated ? ` • อัปเดต ${updated} รายการ` : ''}`, 'success');

  if (isGoogleAppsScript) {
    setSyncStatus('⏳ กำลังซิงค์ข้อมูลชุดใหญ่ขึ้น Google Sheets...', true);
    google.script.run
      .withSuccessHandler(() => setSyncStatus('● ซิงค์ข้อมูล Excel ขึ้น Google Sheets สำเร็จ'))
      .withFailureHandler(err => setSyncStatus('⚠️ บันทึกในเครื่องแล้ว (Sheets: ' + err.message + ')', true))
      .bulkSaveRecords(moduleKey, rows);
  } else if (typeof CloudSync !== 'undefined' && CloudSync.isConfigured()) {
    CloudSync.pushOp({ action: 'bulkSaveRecords', moduleKey, records: rows });
  }
}

function setStudentSubFilter(val, btnEl) {
  studentSubFilter = val;
  document.querySelectorAll('#sec-athletes .pill-tab').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderAll();
}

function setStaffSubFilter(val, btnEl) {
  staffSubFilter = val;
  document.querySelectorAll('#sec-staff .pill-tab').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderAll();
}

/* ================= FORM SUBMISSIONS ================= */
function submitAthlete(e) {
  e.preventDefault();
  const school = document.getElementById('athSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  const groupType = document.getElementById('athGroupType')?.value || 'นักกีฬา';
  const code = document.getElementById('athCode')?.value.trim() || `S${String(db.ATHLETES.length + 1).padStart(4, '0')}`;
  persistRecord('ATHLETES', {
    StudentCode: code,
    School: school,
    Name: document.getElementById('athName').value.trim(),
    GroupType: groupType,
    Grade: document.getElementById('athGrade').value,
    Room: document.getElementById('athRoom')?.value.trim() || '-',
    Sport: document.getElementById('athSport').value,
    Position: document.getElementById('athPosition').value.trim() || '-',
    UpdatedAt: getTodayStr()
  });
  e.target.reset();
}

function submitStaff(e) {
  e.preventDefault();
  const school = document.getElementById('stfSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  const code = document.getElementById('stfCode')?.value.trim() || `T${String(db.STAFF.length + 1).padStart(3, '0')}`;
  persistRecord('STAFF', {
    StaffCode: code,
    School: school,
    Name: document.getElementById('stfName').value.trim(),
    Department: document.getElementById('stfDept').value.trim(),
    Position: document.getElementById('stfPos').value.trim(),
    Sport: document.getElementById('stfSport').value,
    Phone: document.getElementById('stfPhone').value.trim() || '-',
    GroupType: 'บุคลากร',
    UpdatedAt: getTodayStr()
  });
  e.target.reset();
}

function submitFitness(e) {
  e.preventDefault();
  const sitReach = Number(document.getElementById('fitSitReach').value);
  const pushUp = Number(document.getElementById('fitPushUp').value);
  const sitUp = Number(document.getElementById('fitSitUp').value);
  const shuttle = Number(document.getElementById('fitShuttle').value);
  persistRecord('FITNESS', {
    School: document.getElementById('fitSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
    Name: document.getElementById('fitName').value.trim(),
    GroupType: document.getElementById('fitGroupType')?.value || 'นักกีฬา',
    Grade: document.getElementById('fitGrade').value,
    Sport: document.getElementById('fitSport').value,
    AcademicYear: document.getElementById('fitAcademicYear')?.value || '2569',
    Semester: document.getElementById('fitSemester')?.value || 'ภาคเรียนที่ 1',
    Round: document.getElementById('fitRound').value,
    Date: document.getElementById('fitDate').value,
    Time: document.getElementById('fitTime').value,
    SitAndReach: sitReach,
    PushUp30s: pushUp,
    SitUp60s: sitUp,
    ShuttleRun: shuttle,
    Run800_1000: document.getElementById('fitRun').value.trim(),
    DPERating: calcDPERating(pushUp, sitUp, shuttle, sitReach)
  });
  e.target.reset();
  setDefaultDateTimes();
}

function submitFitdays(e) {
  e.preventDefault();
  persistRecord('FITDAYS', {
    School: document.getElementById('fdSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
    Name: document.getElementById('fdName').value.trim(),
    GroupType: document.getElementById('fdGroupType')?.value || 'นักกีฬา',
    Grade: document.getElementById('fdGrade').value,
    Sport: document.getElementById('fdSport').value,
    Date: document.getElementById('fdDate').value,
    Time: document.getElementById('fdTime').value,
    Weight: Number(document.getElementById('fdWeight').value),
    BMI: Number(document.getElementById('fdBmi').value),
    BodyFatPct: Number(document.getElementById('fdFat').value),
    MuscleMass: Number(document.getElementById('fdMuscle').value),
    VisceralFat: Number(document.getElementById('fdVisceral').value),
    WaterPct: Number(document.getElementById('fdWater').value),
    BMR: Number(document.getElementById('fdBmr').value),
    BodyAge: Number(document.getElementById('fdBodyAge')?.value || 16)
  });
  e.target.reset();
  setDefaultDateTimes();
}

function submitPsychology(e) {
  e.preventDefault();
  persistRecord('PSYCHOLOGY', {
    School: document.getElementById('psySchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
    Competition: (document.getElementById('psyCompetition')?.value || 'การฝึกซ้อมประจำวัน').trim(),
    Name: document.getElementById('psyName').value.trim(),
    GroupType: document.getElementById('psyGroupType')?.value || 'นักกีฬา',
    Grade: document.getElementById('psyGrade').value,
    Sport: document.getElementById('psySport').value,
    Phase: document.getElementById('psyPhase').value,
    Date: document.getElementById('psyDate').value,
    Time: document.getElementById('psyTime').value,
    RPE: Number(document.getElementById('psyRpe').value),
    Mood: document.getElementById('psyMood').value,
    SleepHours: document.getElementById('psySleep').value,
    Note: document.getElementById('psyNote').value.trim()
  });
  const keepComp = document.getElementById('psyCompetition')?.value || '';
  e.target.reset();
  if (document.getElementById('psyCompetition') && keepComp) document.getElementById('psyCompetition').value = keepComp;
  setDefaultDateTimes();
}

function submitQuickCheckin(e) {
  e.preventDefault();
  persistRecord('PSYCHOLOGY', {
    School: document.getElementById('qSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
    Competition: (document.getElementById('qCompetition')?.value || 'การฝึกซ้อมประจำวัน').trim(),
    Name: document.getElementById('qName').value.trim(),
    GroupType: document.getElementById('qGroupType')?.value || 'นักกีฬา',
    Grade: document.getElementById('qGrade').value,
    Sport: document.getElementById('qSport').value,
    Phase: document.getElementById('qPhase')?.value || 'หลังซ้อม (Post-Training)',
    Date: document.getElementById('qDate').value,
    Time: document.getElementById('qTime').value,
    RPE: Number(document.getElementById('qRpeVal').value),
    Mood: document.getElementById('qMood').value,
    SleepHours: '-',
    Note: 'บันทึกผ่านโหมดกรอกด่วน'
  }, true);
  document.getElementById('qName').value = '';
  closeQuickModal();
}

function submitInjury(e) {
  e.preventDefault();
  persistRecord('INJURIES', {
    School: document.getElementById('injSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
    Name: document.getElementById('injName').value.trim(),
    GroupType: document.getElementById('injGroupType')?.value || 'นักกีฬา',
    Grade: document.getElementById('injGrade').value,
    Sport: document.getElementById('injSport').value,
    Date: document.getElementById('injDate').value,
    Time: document.getElementById('injTime').value,
    InjuryArea: document.getElementById('injArea').value.trim(),
    Severity: document.getElementById('injSeverity').value,
    RTPStatus: document.getElementById('injStatus').value,
    Treatment: document.getElementById('injTreatment').value.trim()
  });
  e.target.reset();
  setDefaultDateTimes();
}

function quickCycleRTP(id) {
  const stages = [
    'พักฟื้น (Rest)',
    'ฝึกฟื้นฟู (Rehab)',
    'ซ้อมเบาได้ (Light Training)',
    'หายปกติ (Full Return)'
  ];
  const item = db.INJURIES.find(x => x.ID === id);
  if (!item) return;
  const nextIdx = (stages.indexOf(item.RTPStatus) + 1) % stages.length;
  updateItem('INJURIES', { ID: id, RTPStatus: stages[nextIdx] });
}

/* ================= GYM DAILY STUDENT PICKER & REPORT ================= */
let gymSelectedUsers = [];

function getGymCandidateStudents() {
  const scFilter = document.getElementById('pmUserSchoolFilter')?.value || 'ALL';
  const students = (db.ATHLETES || []).filter(a => scFilter === 'ALL' || (a.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์') === scFilter);
  const staff = scFilter === 'ALL' ? (db.STAFF || []) : [];
  return [
    ...students.map(s => ({ Name: s.Name, School: s.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์', Grade: s.Grade, Sport: s.Sport })),
    ...staff.map(s => ({ Name: s.Name, School: 'บุคลากรสถานศึกษา', Grade: 'บุคลากร', Sport: s.Sport || 'ออกกำลังกายทั่วไป' }))
  ];
}

function renderGymStudentPicker() {
  const catalogEl = document.getElementById('pmStudentCatalog');
  const selEl = document.getElementById('pmSelectedUsersWrap');
  if (!catalogEl || !selEl) return;

  const list = getGymCandidateStudents();
  catalogEl.innerHTML = list.length ? list.map(p => {
    const isSel = gymSelectedUsers.includes(p.Name);
    const shortSc = p.School.includes('เกาะแต้ว') ? 'เกาะแต้วฯ' : p.School.includes('บุคลากร') ? 'บุคลากร' : 'อบจ.สงขลาฯ';
    return `<button type="button" class="gym-student-chip ${isSel ? 'selected' : ''}" onclick="toggleGymUser('${escapeHtml(p.Name).replace(/'/g, "\\'")}')">${isSel ? '✓ ' : '+ '}${escapeHtml(p.Name)} (${escapeHtml(p.Grade)} • ${escapeHtml(p.Sport || '-')} • ${shortSc})</button>`;
  }).join('') : `<span style="font-size:12px;color:var(--muted)">ไม่มีรายชื่อนักเรียนในโรงเรียนที่เลือก</span>`;

  if (!gymSelectedUsers.length) {
    selEl.innerHTML = `<span style="color:var(--muted)">ยังไม่ได้เลือกรายชื่อผู้เข้าใช้รายวัน (คลิกเลือกชื่อนักเรียนด้านบน หรือพิมพ์ชื่อเพิ่มด่วน)</span>`;
  } else {
    selEl.innerHTML = `<strong>ผู้เข้าใช้ที่เลือก (${gymSelectedUsers.length} คน):</strong> ` + gymSelectedUsers.map(n => `
      <span class="gym-selected-tag">${escapeHtml(n)} <button type="button" onclick="toggleGymUser('${escapeHtml(n).replace(/'/g, "\\'")}')" title="นำออก">×</button></span>
    `).join('');
  }
}

function syncGymMetaFromSelectedUsers() {
  if (!gymSelectedUsers.length) return;
  const matched = gymSelectedUsers.map(n => findPersonByName(n)).filter(Boolean);
  if (document.getElementById('pmCount')) document.getElementById('pmCount').value = gymSelectedUsers.length;
  if (matched.length) {
    const schools = Array.from(new Set(matched.map(m => m.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์')));
    const grades = Array.from(new Set(matched.map(m => m.Grade).filter(Boolean)));
    const sports = Array.from(new Set(matched.map(m => m.Sport).filter(s => s && s !== '-')));
    if (document.getElementById('pmSchool')) {
      document.getElementById('pmSchool').value = schools.length > 1 ? 'ทั้ง 2 โรงเรียน (ร่วมกัน)' : schools[0];
    }
    if (document.getElementById('pmGrade') && grades.length) document.getElementById('pmGrade').value = grades.join(', ');
    if (document.getElementById('pmSport') && sports.length) document.getElementById('pmSport').value = sports.join(' / ');
  }
}

function toggleGymUser(name) {
  const clean = String(name || '').trim();
  if (!clean) return;
  const idx = gymSelectedUsers.indexOf(clean);
  if (idx >= 0) gymSelectedUsers.splice(idx, 1);
  else gymSelectedUsers.push(clean);
  renderGymStudentPicker();
  syncGymMetaFromSelectedUsers();
}

function addGymUserFromInput() {
  const inp = document.getElementById('pmStudentQuickInput');
  const val = (inp?.value || '').trim();
  if (!val) return;
  if (!gymSelectedUsers.includes(val)) gymSelectedUsers.push(val);
  inp.value = '';
  renderGymStudentPicker();
  syncGymMetaFromSelectedUsers();
}

function selectAllGymSchoolUsers() {
  const list = getGymCandidateStudents();
  list.forEach(p => { if (!gymSelectedUsers.includes(p.Name)) gymSelectedUsers.push(p.Name); });
  renderGymStudentPicker();
  syncGymMetaFromSelectedUsers();
}

function clearGymSelectedUsers() {
  gymSelectedUsers = [];
  renderGymStudentPicker();
}

function submitGymPm(e) {
  e.preventDefault();
  const userNamesStr = gymSelectedUsers.length ? gymSelectedUsers.join(', ') : '-';
  const countVal = Number(document.getElementById('pmCount').value) || gymSelectedUsers.length || 0;
  persistRecord('GYM_PM', {
    Date: document.getElementById('pmDate').value,
    TimeRange: document.getElementById('pmTimeRange').value.trim(),
    School: document.getElementById('pmSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์',
    Sport: document.getElementById('pmSport').value.trim(),
    Grade: document.getElementById('pmGrade').value.trim(),
    AthleteCount: countVal,
    UserNames: userNamesStr,
    CleaningStatus: document.getElementById('pmCleaningStatus')?.value || 'ทำความสะอาดเรียบร้อย',
    CleaningDetail: document.getElementById('pmCleaningDetail')?.value.trim() || '-',
    EquipmentChecked: document.getElementById('pmEquip').value.trim(),
    PMStatus: document.getElementById('pmStatus').value,
    IssueNote: document.getElementById('pmNote').value.trim()
  });
  gymSelectedUsers = [];
  e.target.reset();
  setDefaultDateTimes();
  renderGymStudentPicker();
}

function resetGymReportFilter() {
  if (document.getElementById('gymRepFrom')) document.getElementById('gymRepFrom').value = '';
  if (document.getElementById('gymRepTo')) document.getElementById('gymRepTo').value = '';
  if (document.getElementById('gymRepSport')) document.getElementById('gymRepSport').value = 'ALL';
  renderGymReportCard();
}

function renderGymReportCard() {
  const container = document.getElementById('gymReportPaper');
  if (!container) return;
  const dFrom = document.getElementById('gymRepFrom')?.value || '';
  const dTo = document.getElementById('gymRepTo')?.value || '';
  const scFilter = document.getElementById('gymRepSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  const spFilter = document.getElementById('gymRepSport')?.value || 'ALL';
  const rows = (db.GYM_PM || []).filter(g => {
    if (scFilter !== 'ALL' && g.School && g.School !== scFilter && !g.School.includes('ทั้ง 2')) return false;
    if (spFilter !== 'ALL') {
      const sportHit = String(g.Sport || '').includes(spFilter);
      const userHit = String(g.UserNames || '').split(',').some(nm => {
        const person = findPersonByName(nm.trim());
        return person && String(person.Sport || '').includes(spFilter);
      });
      if (!sportHit && !userHit) return false;
    }
    if (dFrom && g.Date && g.Date < dFrom) return false;
    if (dTo && g.Date && g.Date > dTo) return false;
    return true;
  });

  const totalVisits = rows.reduce((s, x) => s + Number(x.AthleteCount || 0), 0);
  const avgVisits = rows.length ? (totalVisits / rows.length).toFixed(1) : '0.0';
  const cleanDone = rows.filter(x => String(x.CleaningStatus || '').includes('เรียบร้อย')).length;
  const cleanPct = rows.length ? ((cleanDone / rows.length) * 100).toFixed(1) : '0.0';
  const pmNormal = rows.filter(x => String(x.PMStatus || '').includes('ปกติ')).length;
  const pmPct = rows.length ? ((pmNormal / rows.length) * 100).toFixed(1) : '0.0';
  const pmNeedFix = rows.length - pmNormal;
  const periodLabel = dFrom || dTo
    ? `ช่วงวันที่ ${dFrom ? SarabanEngine.formatThaiDate(dFrom, false) : 'เริ่มต้น'} ถึง ${dTo ? SarabanEngine.formatThaiDate(dTo, false) : 'ปัจจุบัน'}`
    : 'ข้อมูลทั้งหมดในระบบ';
  const schoolHeading = scFilter === 'ALL' ? 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์ และโรงเรียนเกาะแต้วพิทยาสรรค์' : scFilter;
  const sportHeading = spFilter === 'ALL' ? 'ทุกกีฬา / ความสามารถ' : `เฉพาะด้าน${spFilter}`;
  const profile = getEditorProfile();
  const certifier = typeof getCertifierForSchool === 'function'
    ? getCertifierForSchool(scFilter === 'ALL' ? 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์' : scFilter)
    : getDirectorSettings();

  // สร้างแผนภูมิเชิงวิชาการ ๒ แผนภูมิ (PNG Data URI แสดงผลครบทั้งเว็บ / PDF / Word)
  let chartsHtml = '';
  if (typeof ReportCharts !== 'undefined') {
    const recentRows = rows.slice(0, 6).reverse();
    const visitLabels = recentRows.length
      ? recentRows.map((r, idx) => r.Date ? SarabanEngine.toThaiDigits(r.Date.slice(5)) : `รอบ ${SarabanEngine.toThaiDigits(idx + 1)}`)
      : ['ไม่มีข้อมูล'];
    const visitValues = recentRows.length
      ? recentRows.map(r => Number(r.AthleteCount || 0))
      : [0];
    const barImg = ReportCharts.makeBarChart({
      title: 'แผนภูมิที่ ๑ สถิติผู้เข้าใช้ห้องฟิตเนสรายวัน (คน)',
      labels: visitLabels,
      values: visitValues,
      colors: ['#1e3a8a', '#2563eb', '#0284c7', '#059669', '#0d9488', '#4f46e5'],
      unit: 'คน'
    });
    const donutImg = ReportCharts.makeDonutChart({
      title: 'แผนภูมิที่ ๒ สถานะความสะอาดและตรวจเช็กเครื่อง (PM)',
      items: [
        { label: 'ความสะอาดเรียบร้อย', value: cleanDone, color: '#059669' },
        { label: 'รอทำความสะอาด/บางส่วน', value: Math.max(0, rows.length - cleanDone), color: '#f59e0b' },
        { label: 'เครื่องปกติพร้อมใช้งาน', value: pmNormal, color: '#1e3a8a' },
        { label: 'เครื่องต้องซ่อมบำรุง/งดใช้', value: pmNeedFix, color: '#dc2626' }
      ],
      centerUnit: 'รายการ'
    });
    chartsHtml = `
      <div class="report-charts-grid">
        <div class="report-chart-fig">
          <img src="${barImg}" alt="แผนภูมิสถิติผู้เข้าใช้ห้องฟิตเนสรายวัน" />
          <div class="fig-caption">แผนภูมิที่ ๑ แสดงจำนวนนักเรียนและผู้เข้าใช้บริการห้องออกกำลังกายจำแนกตามวันที่บันทึก</div>
        </div>
        <div class="report-chart-fig">
          <img src="${donutImg}" alt="แผนภูมิสถานะความสะอาดและตรวจเช็กเครื่อง PM" />
          <div class="fig-caption">แผนภูมิที่ ๒ แสดงร้อยละความสม่ำเสมอของการดูแลความสะอาดและการตรวจเช็กสภาพเครื่องออกกำลังกาย</div>
        </div>
      </div>
    `;
  }

  const sigHtml = typeof buildAcademicSignatureBlock === 'function'
    ? buildAcademicSignatureBlock({
      reporterLabel: 'ผู้ดูแลและตรวจเช็กห้องฟิตเนส',
      reporterName: profile.name,
      reporterRole: profile.role,
      certifierLabel: 'ผู้รับรองรายงาน',
      certifierName: certifier.name,
      certifierTitle: certifier.title
    })
    : '';

  container.innerHTML = `
    <div style="text-align:center;border-bottom:1.5pt solid #1e3a8a;padding-bottom:8px;margin-bottom:10px">
      <div style="font-size:19pt;font-weight:700;color:#0f2557">รายงานผลการใช้ห้องออกกำลังกาย (ฟิตเนส) การดูแลความสะอาด และการตรวจเช็กเครื่อง (PM)</div>
      <div style="font-size:15pt;color:#1e3a8a;font-weight:700">${escapeHtml(schoolHeading)} • ${escapeHtml(sportHeading)} • ${periodLabel}</div>
    </div>
    <div class="academic-box">
      <div class="academic-box-title">ส่วนที่ ๑ บทสรุปผู้บริหารและตัวชี้วัดมาตรฐานความปลอดภัยห้องฟิตเนส</div>
      <p style="text-indent:1.25cm;margin:0;text-align:justify">จากการกำกับดูแลห้องออกกำลังกาย (ฟิตเนส) ในช่วง ${periodLabel} พบว่ามีรอบการเข้าใช้บริการจำนวนทั้งสิ้น <strong>${SarabanEngine.toThaiDigits(rows.length)} ครั้ง</strong> มียอดผู้เข้าใช้สะสม <strong>${SarabanEngine.toThaiDigits(totalVisits)} คน</strong> (เฉลี่ย <strong>${SarabanEngine.toThaiDigits(avgVisits)} คนต่อรอบ</strong>) โดยมีการทำความสะอาดและฆ่าเชื้ออุปกรณ์ตามมาตรฐานสุขอนามัยครบถ้วนจำนวน <strong>${SarabanEngine.toThaiDigits(cleanDone)} ครั้ง</strong> (ร้อยละ <strong>${SarabanEngine.toThaiDigits(cleanPct)}</strong>) และผลการตรวจเช็กบำรุงรักษาเชิงป้องกัน (Preventive Maintenance: PM) อยู่ในสภาพปกติพร้อมใช้งานจำนวน <strong>${SarabanEngine.toThaiDigits(pmNormal)} ครั้ง</strong> (ร้อยละ <strong>${SarabanEngine.toThaiDigits(pmPct)}</strong>)</p>
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px;text-align:center">
      <div style="border:0.75pt solid #cbd5e1;border-radius:6px;padding:6px;background:#f8fafc"><div style="font-size:13pt;color:#475569">รอบบันทึกการใช้ห้อง</div><div style="font-size:18pt;font-weight:700;color:#1e3a8a">${SarabanEngine.toThaiDigits(rows.length)} ครั้ง</div></div>
      <div style="border:0.75pt solid #cbd5e1;border-radius:6px;padding:6px;background:#eff6ff"><div style="font-size:13pt;color:#1e40af">จำนวนผู้เข้าใช้สะสม</div><div style="font-size:18pt;font-weight:700;color:#1e40af">${SarabanEngine.toThaiDigits(totalVisits)} คน</div></div>
      <div style="border:0.75pt solid #cbd5e1;border-radius:6px;padding:6px;background:#ecfdf5"><div style="font-size:13pt;color:#065f46">ดูแลความสะอาดเรียบร้อย</div><div style="font-size:18pt;font-weight:700;color:#059669">${SarabanEngine.toThaiDigits(cleanDone)} / ${SarabanEngine.toThaiDigits(rows.length)} ครั้ง</div></div>
      <div style="border:0.75pt solid #cbd5e1;border-radius:6px;padding:6px;background:#fefce8"><div style="font-size:13pt;color:#92400e">เครื่องปกติพร้อมใช้งาน</div><div style="font-size:18pt;font-weight:700;color:#b45309">${SarabanEngine.toThaiDigits(pmNormal)} / ${SarabanEngine.toThaiDigits(rows.length)} ครั้ง</div></div>
    </div>
    ${chartsHtml}
    ${rows.length ? `
      <table>
        <thead>
          <tr>
            <th style="width:12%">วันที่ / เวลา</th>
            <th style="width:28%">๑. การเข้าใช้รายวัน &amp; รายชื่อนักเรียน</th>
            <th style="width:28%">๒. การดูแลความสะอาดห้องฟิตเนส</th>
            <th style="width:32%">๓. การตรวจเช็กเครื่องและสถานะ (PM)</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(x => `
            <tr>
              <td><strong>${SarabanEngine.formatThaiDate(x.Date, false)}</strong><br/>${SarabanEngine.toThaiDigits(escapeHtml(x.TimeRange || '-'))}</td>
              <td>
                <strong>${escapeHtml(x.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์')}</strong> (${SarabanEngine.toThaiDigits(x.AthleteCount || 0)} คน)<br/>
                <span style="font-size:13pt;color:#334155">กลุ่ม: ${SarabanEngine.toThaiDigits(escapeHtml(x.Grade || '-'))} • ${escapeHtml(x.Sport || '-')}</span><br/>
                <span style="font-size:13pt"><strong>รายชื่อ:</strong> ${escapeHtml(x.UserNames || '-')}</span>
              </td>
              <td>
                <strong>${escapeHtml(x.CleaningStatus || 'ทำความสะอาดเรียบร้อย')}</strong><br/>
                <span style="font-size:13pt;color:#334155">${SarabanEngine.toThaiDigits(escapeHtml(x.CleaningDetail || '-'))}</span>
              </td>
              <td>
                <strong>${escapeHtml(x.PMStatus || 'ปกติพร้อมใช้งาน')}</strong><br/>
                <span style="font-size:13pt"><strong>เครื่องที่ตรวจ:</strong> ${SarabanEngine.toThaiDigits(escapeHtml(x.EquipmentChecked || '-'))}</span><br/>
                <span style="font-size:13pt;color:#334155"><strong>หมายเหตุ:</strong> ${SarabanEngine.toThaiDigits(escapeHtml(x.IssueNote || '-'))}</span>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    ` : `<div style="text-align:center;padding:18px;color:#64748b">ยังไม่มีรายการบันทึกการใช้ห้องฟิตเนสในช่วงวันที่ที่เลือก</div>`}
    <div class="academic-box" style="margin-top:12px">
      <div class="academic-box-title">ข้อเสนอแนะเชิงวิชาการด้านความปลอดภัยและมาตรฐานการบำรุงรักษา (PM)</div>
      <ul style="margin:4px 0 0 22px;padding:0;line-height:1.55">
        <li>รักษามาตรฐานการทำความสะอาดพื้นยาง เบาะฝึก และด้ามจับอุปกรณ์ด้วยน้ำยาฆ่าเชื้อหลังจบการใช้งานทุกรอบ เพื่อลดความเสี่ยงการแพร่กระจายเชื้อโรคในหมู่นักเรียน</li>
        <li>${pmNeedFix > 0 ? `ตรวจพบรายการที่ต้องบำรุงรักษา/งดใช้งานชั่วคราว จำนวน <strong>${SarabanEngine.toThaiDigits(pmNeedFix)} รายการ</strong> ควรติดป้ายแจ้งเตือนงดใช้งานและประสานช่างซ่อมบำรุงทันที` : 'เครื่องออกกำลังกายทุกรายการอยู่ในเกณฑ์พร้อมใช้งาน ควรคงรอบการตรวจขันน็อต สายสลิง และสายพานลู่วิ่งทุกสัปดาห์ตามหลักวิศวกรรมความปลอดภัย'}</li>
      </ul>
    </div>
    ${sigHtml}
  `;
}

function exportGymReportWord() {
  const el = document.getElementById('gymReportPaper');
  SarabanEngine.exportToWord(el, 'memo', `SKP_Gym_Usage_Cleaning_PM_${getTodayStr()}`, [], '');
  showToast('ส่งออกรายงานห้องฟิตเนส (เข้าใช้ • ความสะอาด • เช็กเครื่อง) เป็น Word TH Sarabun แล้ว', 'success');
}

function printGymReport() {
  const el = document.getElementById('gymReportPaper');
  if (!el) return;
  const w = window.open('', '_blank', 'width=900,height=700');
  w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/><title>รายงานผลการใช้ห้องฟิตเนส ความสะอาด และตรวจเช็กเครื่อง</title>
    <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700&display=swap" rel="stylesheet"/>
    <style>
      @page { size: A4 portrait; margin: 1.5cm 2cm 2cm 3cm; }
      body { font-family: 'TH Sarabun New', 'TH SarabunPSK', 'Sarabun', sans-serif; font-size: 16pt; color: #000; margin: 0; line-height: 1.45; }
      table { width: 100%; border-collapse: collapse; font-size: 13.5pt; margin-top: 8px; }
      th, td { border: 0.75pt solid #334155; padding: 4px 6px; vertical-align: top; }
      th { background: #e2e8f0; text-align: center; font-weight: 700; }
      .academic-box { background: #f8fafc; border: 0.75pt solid #cbd5e1; border-left: 3pt solid #1e3a8a; border-radius: 4px; padding: 8px 12px; margin: 10px 0; font-size: 15pt; page-break-inside: avoid; }
      .academic-box-title { font-weight: 700; color: #0f2557; font-size: 15.5pt; margin-bottom: 4px; }
      .report-charts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 10px 0; page-break-inside: avoid; }
      .report-chart-fig { border: 0.75pt solid #cbd5e1; border-radius: 4px; padding: 6px; text-align: center; background: #fff; }
      .report-chart-fig img { width: 100%; height: auto; display: block; margin: 0 auto; }
      .fig-caption { font-size: 13pt; color: #334155; margin-top: 4px; font-weight: 700; }
      .report-sign-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 22px; font-size: 15pt; line-height: 1.52; text-align: center; page-break-inside: avoid; }
      .report-sign-row .sign-col { display: flex; flex-direction: column; align-items: center; }
      .report-sign-row .sign-space { height: 22px; }
      table.sig-align-table { width: auto !important; margin: 0 auto !important; border-collapse: collapse !important; border: none !important; font-size: 15pt !important; }
      table.sig-align-table td { border: none !important; background: transparent !important; padding: 1pt 3pt !important; line-height: 1.52 !important; }
      table.sig-align-table td.sig-wing-l { text-align: right !important; white-space: nowrap !important; }
      table.sig-align-table td.sig-wing-r { text-align: left !important; white-space: nowrap !important; }
      table.sig-align-table td.sig-center-col, table.sig-align-table td.sig-role-col, table.sig-align-table td.sig-date-col { text-align: center !important; }
    </style></head><body>${el.innerHTML}<script>window.onload=()=>{window.print();};<\/script></body></html>`);
  w.document.close();
}

function submitNutrition(e) {
  e.preventDefault();
  persistRecord('NUTRITION', {
    Date: document.getElementById('nutDate').value,
    Time: document.getElementById('nutTime').value,
    Meal: document.getElementById('nutMeal').value,
    Menu: document.getElementById('nutMenu').value.trim(),
    Calories: Number(document.getElementById('nutCal').value),
    ProteinG: Number(document.getElementById('nutProt').value),
    CarbsG: Number(document.getElementById('nutCarb').value),
    FatG: Number(document.getElementById('nutFat').value),
    DohRating: document.getElementById('nutDohRating')?.value.trim() || 'เหมาะสม (ปานกลาง)',
    DohRatio: document.getElementById('nutDohRatio')?.value.trim() || '2:1:1',
    TargetGroup: document.getElementById('nutGroup').value.trim(),
    Note: document.getElementById('nutNote').value.trim(),
    PhotoData: pendingNutritionPhotoData || ''
  });
  pendingNutritionPhotoData = '';
  const prev = document.getElementById('nutPhotoPreview');
  if (prev) {
    prev.innerHTML = `<div style="font-size:28px;margin-bottom:4px">📷</div><div><strong>คลิกเพื่อถ่ายภาพ / เลือกรูปอาหาร</strong></div><div style="font-size:11px;margin-top:2px">ระบบจะวิเคราะห์โซนสีผัก-แป้ง-โปรตีนและประเมินตามหลักกรมอนามัยทันที</div>`;
  }
  const colorInfo = document.getElementById('nutColorAnalysisInfo');
  if (colorInfo) colorInfo.style.display = 'none';
  e.target.reset();
  setDefaultDateTimes();
  recomputeDohEvaluation();
}

/* ================= NUTRITION DOH PHOTO ANALYZER ================= */
function initDohFoodChips() {
  const container = document.getElementById('dohFoodChips');
  if (!container || typeof NutritionDOH === 'undefined') return;
  container.innerHTML = NutritionDOH.DOH_FOOD_DB.map(f => {
    const isSel = selectedDohFoods.some(s => s.id === f.id);
    return `<button type="button" class="doh-food-chip ${isSel ? 'selected' : ''}" onclick="toggleDohFood('${f.id}')">${escapeHtml(f.name)}</button>`;
  }).join('');
  renderSelectedDohList();
  recomputeDohEvaluation();
}

function toggleDohFood(foodId) {
  const idx = selectedDohFoods.findIndex(x => x.id === foodId);
  if (idx >= 0) {
    selectedDohFoods.splice(idx, 1);
  } else {
    const food = NutritionDOH.DOH_FOOD_DB.find(f => f.id === foodId);
    if (food) selectedDohFoods.push({ id: foodId, qty: food.defaultQty });
  }
  initDohFoodChips();
}

function updateDohFoodQty(foodId, delta) {
  const entry = selectedDohFoods.find(x => x.id === foodId);
  if (!entry) return;
  entry.qty = Math.max(0.5, Number((entry.qty + delta).toFixed(1)));
  renderSelectedDohList();
  recomputeDohEvaluation();
}

function renderSelectedDohList() {
  const listEl = document.getElementById('dohSelectedList');
  if (!listEl || typeof NutritionDOH === 'undefined') return;
  if (!selectedDohFoods.length) {
    listEl.innerHTML = `<div style="font-size:12px;color:var(--muted)">ยังไม่ได้เลือกรายการอาหาร — กดเลือกรายการด้านบนหรือถ่ายภาพอาหาร</div>`;
    return;
  }
  listEl.innerHTML = selectedDohFoods.map(entry => {
    const f = NutritionDOH.DOH_FOOD_DB.find(x => x.id === entry.id);
    if (!f) return '';
    return `
      <div class="doh-selected-row">
        <span><strong>${escapeHtml(f.name)}</strong> (${entry.qty} ${escapeHtml(f.unit)} ≈ ${Math.round(f.cal * entry.qty)} kcal)</span>
        <div style="display:flex;align-items:center;gap:4px">
          <button type="button" class="btn btn-outline btn-sm" onclick="updateDohFoodQty('${f.id}', -0.5)">−</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="updateDohFoodQty('${f.id}', 0.5)">+</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="toggleDohFood('${f.id}')">✕</button>
        </div>
      </div>
    `;
  }).join('');
}

function recomputeDohEvaluation() {
  if (typeof NutritionDOH === 'undefined') return;
  const mealType = document.getElementById('nutMeal')?.value || 'มื้อกลางวัน';
  const res = NutritionDOH.evaluateMealDOH(selectedDohFoods, mealType);

  const badge = document.getElementById('dohEvalBadge');
  if (badge) {
    badge.className = `badge ${res.badgeClass}`;
    badge.textContent = `${res.rating} (${res.score}%)`;
  }
  if (document.getElementById('dohBarP')) document.getElementById('dohBarP').style.width = `${res.macroPct.p}%`;
  if (document.getElementById('dohBarC')) document.getElementById('dohBarC').style.width = `${res.macroPct.c}%`;
  if (document.getElementById('dohBarF')) document.getElementById('dohBarF').style.width = `${res.macroPct.f}%`;

  const ratioEl = document.getElementById('dohEvalRatio');
  if (ratioEl) {
    ratioEl.textContent = `สัดส่วนจานสุขภาพ: ${res.plateRatioText} | พลังงาน ${res.calories} kcal (P ${res.macroPct.p}% : C ${res.macroPct.c}% : F ${res.macroPct.f}%) | ใยอาหาร ${res.fiberG} ก. | โซเดียม ${res.sodiumMg} มก.`;
  }
  const adviceEl = document.getElementById('dohEvalAdvice');
  if (adviceEl) adviceEl.textContent = res.adviceText;

  // เติมลงฟอร์มอัตโนมัติ
  if (selectedDohFoods.length > 0) {
    if (document.getElementById('nutMenu')) document.getElementById('nutMenu').value = res.menuText;
    if (document.getElementById('nutCal')) document.getElementById('nutCal').value = res.calories;
    if (document.getElementById('nutProt')) document.getElementById('nutProt').value = res.proteinG;
    if (document.getElementById('nutCarb')) document.getElementById('nutCarb').value = res.carbsG;
    if (document.getElementById('nutFat')) document.getElementById('nutFat').value = res.fatG;
    if (document.getElementById('nutDohRating')) document.getElementById('nutDohRating').value = res.rating;
    if (document.getElementById('nutDohRatio')) document.getElementById('nutDohRatio').value = res.plateRatioText;
    if (document.getElementById('nutNote')) document.getElementById('nutNote').value = res.adviceText;
  }
}

async function handleNutritionPhotoUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const compressed = await NutritionDOH.compressImageFile(file, 720, 0.76);
    pendingNutritionPhotoData = compressed.dataUrl;

    const prev = document.getElementById('nutPhotoPreview');
    if (prev) prev.innerHTML = `<img src="${compressed.dataUrl}" alt="ภาพอาหารที่ถ่าย" />`;

    const visual = await NutritionDOH.analyzePlateImageColors(compressed.dataUrl);
    const infoEl = document.getElementById('nutColorAnalysisInfo');
    if (infoEl) {
      infoEl.style.display = 'block';
      infoEl.innerHTML = `🔍 วิเคราะห์โซนสีภาพอาหารเบื้องต้น: <strong>ผัก ${visual.vegPct}%</strong> • <strong>ข้าว-แป้ง ${visual.carbPct}%</strong> • <strong>เนื้อสัตว์/โปรตีน ${visual.proteinPct}%</strong> ${visual.oilIndex >= 14 ? '• <span style="color:#dc2626">พบโทนผัด/ทอดค่อนข้างสูง</span>' : '• <span style="color:#059669">โทนไขมันต่ำเหมาะสม</span>'}`;
    }

    // อัปเดตรายการอาหารแนะนำจากผลการวิเคราะห์ภาพ
    selectedDohFoods = visual.suggestedIds.map(id => {
      const f = NutritionDOH.DOH_FOOD_DB.find(x => x.id === id);
      return { id, qty: f ? f.defaultQty : 1 };
    });
    initDohFoodChips();
    showToast('วิเคราะห์ภาพอาหารตามหลักกรมอนามัยแล้ว — ปรับปริมาณด้านขวาได้ทันที', 'success');
  } catch (err) {
    showToast('ไม่สามารถอ่านไฟล์ภาพอาหาร: ' + err.message, 'error');
  }
}

async function runGeminiNutritionAI() {
  if (!pendingNutritionPhotoData) {
    showToast('กรุณาถ่ายภาพหรืออัปโหลดรูปอาหารก่อนกดวิเคราะห์ด้วย AI', 'warn');
    return;
  }
  const apiKey = localStorage.getItem(GEMINI_KEY_STORAGE);
  if (!apiKey) {
    showToast('ยังไม่ได้ใส่ Gemini API Key ในเมนู "ตั้งค่าหลังบ้าน" — ระบบกำลังใช้โหมดวิเคราะห์กรมอนามัยในเครื่องให้แล้ว', 'warn');
    return;
  }
  try {
    showToast('กำลังวิเคราะห์ภาพอาหารด้วย AI Vision ตามหลักกรมอนามัย...', 'success');
    const aiRes = await NutritionDOH.analyzeWithGeminiVision(pendingNutritionPhotoData, apiKey);
    if (document.getElementById('nutMenu')) document.getElementById('nutMenu').value = aiRes.menu || '';
    if (document.getElementById('nutCal')) document.getElementById('nutCal').value = Number(aiRes.calories || 0);
    if (document.getElementById('nutProt')) document.getElementById('nutProt').value = Number(aiRes.proteinG || 0);
    if (document.getElementById('nutCarb')) document.getElementById('nutCarb').value = Number(aiRes.carbsG || 0);
    if (document.getElementById('nutFat')) document.getElementById('nutFat').value = Number(aiRes.fatG || 0);
    if (document.getElementById('nutDohRating')) document.getElementById('nutDohRating').value = aiRes.dohRating || '';
    if (document.getElementById('nutDohRatio')) document.getElementById('nutDohRatio').value = aiRes.plateRatio || '';
    if (document.getElementById('nutNote')) document.getElementById('nutNote').value = aiRes.dohAdvice || '';

    const badge = document.getElementById('dohEvalBadge');
    if (badge) {
      badge.className = 'badge badge-green';
      badge.textContent = aiRes.dohRating || 'วิเคราะห์ด้วย AI สำเร็จ';
    }
    if (document.getElementById('dohEvalRatio')) document.getElementById('dohEvalRatio').textContent = `สัดส่วน 2:1:1 (AI): ${aiRes.plateRatio || '-'} | ${aiRes.calories} kcal`;
    if (document.getElementById('dohEvalAdvice')) document.getElementById('dohEvalAdvice').textContent = aiRes.dohAdvice || '';
    showToast('AI Vision วิเคราะห์สารอาหารจากภาพตามหลักกรมอนามัยสำเร็จ!', 'success');
  } catch (err) {
    showToast('เชื่อมต่อ AI Vision ไม่สำเร็จ: ' + err.message, 'error');
  }
}

/* ================= ACTIVITY PHOTOS (คลังรูปกิจกรรม & ภาคผนวก) ================= */
async function previewActivityUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const compressed = await NutritionDOH.compressImageFile(file, 860, 0.78);
    pendingActivityPhotoData = compressed.dataUrl;
    const img = document.getElementById('actUploadPreviewImg');
    const wrap = document.getElementById('actUploadPreviewWrap');
    if (img) img.src = compressed.dataUrl;
    if (wrap) wrap.style.display = 'flex';
  } catch (err) {
    showToast('ไม่สามารถอ่านไฟล์รูปภาพกิจกรรมได้: ' + err.message, 'error');
  }
}

function submitActivityPhoto(e) {
  e.preventDefault();
  if (!pendingActivityPhotoData) {
    showToast('กรุณาเลือกรูปภาพกิจกรรมก่อนบันทึก', 'warn');
    return;
  }
  persistRecord('ACTIVITY_PHOTOS', {
    Date: document.getElementById('actDate').value,
    Category: document.getElementById('actCategory').value,
    Title: document.getElementById('actTitle').value.trim(),
    Caption: document.getElementById('actCaption').value.trim(),
    IncludeInAppendix: true,
    ImageData: pendingActivityPhotoData
  });
  pendingActivityPhotoData = '';
  const wrap = document.getElementById('actUploadPreviewWrap');
  if (wrap) wrap.style.display = 'none';
  e.target.reset();
  setDefaultDateTimes();
  renderActivityGallery();
  renderSarabanPhotoPicker();
  renderSarabanAppendix();
}

function togglePhotoAppendix(id) {
  const item = db.ACTIVITY_PHOTOS.find(p => p.ID === id);
  if (!item) return;
  item.IncludeInAppendix = !item.IncludeInAppendix;
  saveLocal();
  renderActivityGallery();
  renderSarabanPhotoPicker();
  renderSarabanAppendix();
}

function renderActivityGallery() {
  const grid = document.getElementById('activityGalleryGrid');
  if (!grid) return;
  const photos = db.ACTIVITY_PHOTOS || [];
  if (!photos.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">ยังไม่มีรูปภาพกิจกรรมในคลัง — อัปโหลดรูปกิจกรรมด้านบนเพื่อนำไปสร้างหน้า "ภาคผนวก" แนบท้ายบันทึกข้อความ</div>`;
    return;
  }
  grid.innerHTML = photos.map((p, idx) => `
    <div class="photo-card">
      <div class="photo-card-img-wrap" onclick="openImageLightbox('${p.ImageData}', '${escapeHtml(p.Title)}', '${escapeHtml(p.Caption)}')">
        <img src="${p.ImageData}" alt="${escapeHtml(p.Title)}" />
      </div>
      <div class="photo-card-body">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
          <span class="badge badge-blue">${escapeHtml(p.Category || 'กิจกรรม')}</span>
          <span class="photo-card-meta">${escapeHtml(p.Date || '-')}</span>
        </div>
        <div class="photo-card-title">ภาพที่ ${SarabanEngine.toThaiDigits(idx + 1)}: ${escapeHtml(p.Title)}</div>
        <div class="photo-card-caption">${escapeHtml(p.Caption || '')}</div>
      </div>
      <div class="photo-card-footer">
        <label style="display:flex;align-items:center;gap:5px;font-size:11.8px;cursor:pointer">
          <input type="checkbox" ${p.IncludeInAppendix !== false ? 'checked' : ''} onchange="togglePhotoAppendix('${escapeHtml(p.ID)}')" />
          <span>แนบในภาคผนวก</span>
        </label>
        <div class="action-btns admin-only">
          <button type="button" class="btn btn-outline btn-sm" onclick="openEditModal('ACTIVITY_PHOTOS','${escapeHtml(p.ID)}')">แก้ไข</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteItem('ACTIVITY_PHOTOS','${escapeHtml(p.ID)}')">ลบ</button>
        </div>
      </div>
    </div>
  `).join('');
}

function openImageLightbox(src, title, caption) {
  if (!src) return;
  document.getElementById('lightboxImg').src = src;
  document.getElementById('lightboxTitle').textContent = title || 'ภาพประกอบ';
  document.getElementById('lightboxCaption').textContent = caption || '';
  document.getElementById('imageLightboxModal').classList.add('show');
}

function closeImageLightbox() {
  document.getElementById('imageLightboxModal').classList.remove('show');
}

/* ================= EDIT MODAL (UNIVERSAL CRUD) ================= */
const EDIT_SCHEMAS = {
  ATHLETES: [
    { key: 'School', label: 'โรงเรียน', options: SCHOOLS_LIST },
    { key: 'StudentCode', label: 'รหัสนักเรียน' },
    { key: 'Name', label: 'ชื่อ-สกุลนักเรียน/นักกีฬา' },
    { key: 'GroupType', label: 'ประเภทบุคคล', options: ['นักกีฬา', 'นักเรียนความสามารถพิเศษ', 'นักเรียนทั่วไป'] },
    { key: 'Grade', label: 'ระดับชั้น', options: GRADES_LIST },
    { key: 'Room', label: 'ห้อง' },
    { key: 'Sport', label: 'ชนิดกีฬา / ความสามารถ', options: [...ALL_SKILLS_LIST, '-'] },
    { key: 'Position', label: 'ตำแหน่ง / สาขาความสามารถ' }
  ],
  STAFF: [
    { key: 'School', label: 'โรงเรียน', options: SCHOOLS_LIST },
    { key: 'StaffCode', label: 'รหัสบุคลากร' },
    { key: 'Name', label: 'ชื่อ-สกุลบุคลากร' },
    { key: 'Department', label: 'กลุ่มสาระ / ฝ่ายงาน' },
    { key: 'Position', label: 'ตำแหน่ง' },
    { key: 'Sport', label: 'กีฬา / ความสามารถที่ดูแล' },
    { key: 'Phone', label: 'เบอร์ติดต่อ' }
  ],
  FITNESS: [
    { key: 'School', label: 'โรงเรียน', options: SCHOOLS_LIST },
    { key: 'Name', label: 'ชื่อ-สกุล' },
    { key: 'GroupType', label: 'กลุ่มบุคคล', options: ['นักกีฬา', 'นักเรียนความสามารถพิเศษ', 'นักเรียนทั่วไป', 'บุคลากร'] },
    { key: 'Grade', label: 'ระดับชั้น / ฝ่าย', options: [...GRADES_LIST, 'บุคลากร'] },
    { key: 'Sport', label: 'ชนิดกีฬา / ความสามารถ', options: [...ALL_SKILLS_LIST, 'ออกกำลังกายทั่วไป'] },
    { key: 'AcademicYear', label: 'ปีการศึกษา', options: ACADEMIC_YEARS },
    { key: 'Semester', label: 'ภาคเรียน', options: SEMESTERS_LIST },
    { key: 'Round', label: 'ครั้งที่', options: ['ครั้งที่ 1', 'ครั้งที่ 2'] },
    { key: 'Date', label: 'วันที่', type: 'date' },
    { key: 'Time', label: 'เวลา', type: 'time' },
    { key: 'SitAndReach', label: 'นั่งงอตัว (ซม.)', type: 'number', step: '0.1' },
    { key: 'PushUp30s', label: 'ดันพื้น 30 วิ', type: 'number' },
    { key: 'SitUp60s', label: 'ลุก-นั่ง 60 วิ', type: 'number' },
    { key: 'ShuttleRun', label: 'วิ่งเก็บของ (วิ)', type: 'number', step: '0.1' },
    { key: 'Run800_1000', label: 'วิ่ง 800/1000 ม.' }
  ],
  FITDAYS: [
    { key: 'School', label: 'โรงเรียน', options: SCHOOLS_LIST },
    { key: 'Name', label: 'ชื่อ-สกุล' },
    { key: 'GroupType', label: 'กลุ่มบุคคล', options: ['นักกีฬา', 'นักเรียนความสามารถพิเศษ', 'นักเรียนทั่วไป', 'บุคลากร'] },
    { key: 'Date', label: 'วันที่', type: 'date' },
    { key: 'Weight', label: 'น้ำหนัก (กก.)', type: 'number', step: '0.1' },
    { key: 'BMI', label: 'BMI', type: 'number', step: '0.1' },
    { key: 'BodyFatPct', label: 'ไขมัน (%)', type: 'number', step: '0.1' },
    { key: 'MuscleMass', label: 'กล้ามเนื้อ (กก.)', type: 'number', step: '0.1' },
    { key: 'VisceralFat', label: 'ไขมันช่องท้อง', type: 'number' },
    { key: 'WaterPct', label: 'น้ำในร่างกาย (%)', type: 'number', step: '0.1' },
    { key: 'BMR', label: 'BMR (kcal)', type: 'number' }
  ],
  PSYCHOLOGY: [
    { key: 'School', label: 'โรงเรียน', options: SCHOOLS_LIST },
    { key: 'Competition', label: 'รายการแข่งขัน / กิจกรรม' },
    { key: 'Name', label: 'ชื่อ-สกุล' },
    { key: 'GroupType', label: 'กลุ่มบุคคล', options: ['นักกีฬา', 'นักเรียนความสามารถพิเศษ', 'นักเรียนทั่วไป', 'บุคลากร'] },
    { key: 'Phase', label: 'ช่วงเวลา', options: ['ก่อนแข่ง (Pre-Competition)', 'ระหว่างแข่ง (During Competition)', 'หลังแข่ง (Post-Competition)', 'ก่อนซ้อม (Pre-Training)', 'หลังซ้อม (Post-Training)'] },
    { key: 'RPE', label: 'RPE (1-10)', type: 'number' },
    { key: 'Mood', label: 'สภาพจิตใจ' },
    { key: 'SleepHours', label: 'ชั่วโมงการนอน' },
    { key: 'Note', label: 'หมายเหตุ' }
  ],
  INJURIES: [
    { key: 'School', label: 'โรงเรียน', options: SCHOOLS_LIST },
    { key: 'Name', label: 'ชื่อ-สกุล' },
    { key: 'GroupType', label: 'กลุ่มบุคคล', options: ['นักกีฬา', 'นักเรียนความสามารถพิเศษ', 'นักเรียนทั่วไป', 'บุคลากร'] },
    { key: 'InjuryArea', label: 'บริเวณที่บาดเจ็บ' },
    { key: 'Severity', label: 'ความรุนแรง', options: ['เล็กน้อย (ระดับ 1)', 'ปานกลาง (ระดับ 2)', 'รุนแรง (ระดับ 3)'] },
    { key: 'RTPStatus', label: 'สถานะ RTP', options: ['พักฟื้น (Rest)', 'ฝึกฟื้นฟู (Rehab)', 'ซ้อมเบาได้ (Light Training)', 'หายปกติ (Full Return)'] },
    { key: 'Treatment', label: 'แนวทางฟื้นฟู/ปฐมพยาบาล' }
  ],
  GYM_PM: [
    { key: 'Date', label: 'วันที่', type: 'date' },
    { key: 'TimeRange', label: 'ช่วงเวลา' },
    { key: 'School', label: 'โรงเรียนผู้เข้าใช้', options: [...SCHOOLS_LIST, 'ทั้ง 2 โรงเรียน (ร่วมกัน)'] },
    { key: 'AthleteCount', label: 'จำนวนผู้เข้าใช้ (คน)', type: 'number' },
    { key: 'UserNames', label: 'รายชื่อนักเรียน/ผู้เข้าใช้รายวัน' },
    { key: 'CleaningStatus', label: 'สถานะการดูแลความสะอาด', options: ['ทำความสะอาดเรียบร้อย', 'ทำความสะอาดบางส่วน', 'รอทำความสะอาด'] },
    { key: 'CleaningDetail', label: 'รายละเอียดการดูแลความสะอาด' },
    { key: 'EquipmentChecked', label: 'อุปกรณ์ที่ตรวจเช็ก (PM)' },
    { key: 'PMStatus', label: 'สถานะการตรวจเช็กเครื่อง', options: ['ปกติพร้อมใช้งาน', 'ต้องบำรุงรักษา/ซ่อมแซม', 'งดใช้งานชั่วคราว'] },
    { key: 'IssueNote', label: 'หมายเหตุ/ผลตรวจเช็กเครื่อง' }
  ],
  NUTRITION: [
    { key: 'Date', label: 'วันที่', type: 'date' },
    { key: 'Meal', label: 'มื้ออาหาร', options: ['มื้อเช้า', 'มื้อกลางวัน', 'มื้อว่างหลังซ้อม', 'มื้อเย็น'] },
    { key: 'Menu', label: 'รายการเมนูอาหาร' },
    { key: 'Calories', label: 'พลังงาน (kcal)', type: 'number' },
    { key: 'ProteinG', label: 'โปรตีน (ก.)', type: 'number' },
    { key: 'CarbsG', label: 'คาร์บ (ก.)', type: 'number' },
    { key: 'FatG', label: 'ไขมัน (ก.)', type: 'number' },
    { key: 'DohRating', label: 'เกณฑ์กรมอนามัย' },
    { key: 'Note', label: 'ข้อแนะนำโภชนาการ' }
  ],
  ACTIVITY_PHOTOS: [
    { key: 'Date', label: 'วันที่กิจกรรม', type: 'date' },
    { key: 'Category', label: 'หมวดกิจกรรม' },
    { key: 'Title', label: 'ชื่อกิจกรรม' },
    { key: 'Caption', label: 'คำบรรยายใต้ภาพ' }
  ]
};

function openEditModal(moduleKey, id) {
  if (!isEditorUnlocked()) {
    showToast('กรุณาเข้าสู่ระบบผู้เข้าใช้ (รหัสตั้งต้น 1234) เพื่อแก้ไขข้อมูล', 'warn');
    openEditorLoginModal();
    return;
  }
  const record = (db[moduleKey] || []).find(x => x.ID === id);
  const schema = EDIT_SCHEMAS[moduleKey];
  if (!record || !schema) return;
  editingContext = { moduleKey, id };

  const fieldsEl = document.getElementById('editModalFields');
  fieldsEl.innerHTML = schema.map(f => {
    const val = record[f.key] ?? '';
    if (f.options) {
      const opts = f.options.map(o => `<option value="${escapeHtml(o)}" ${String(val) === o ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('');
      return `<div class="form-group"><label>${escapeHtml(f.label)}</label><select data-field="${f.key}">${opts}</select></div>`;
    }
    return `<div class="form-group"><label>${escapeHtml(f.label)}</label><input type="${f.type || 'text'}" ${f.step ? `step="${f.step}"` : ''} data-field="${f.key}" value="${escapeHtml(val)}" /></div>`;
  }).join('');

  document.getElementById('editModal').classList.add('show');
}

function closeEditModal() {
  document.getElementById('editModal').classList.remove('show');
  editingContext = null;
}

function saveEditModal(e) {
  e.preventDefault();
  if (!editingContext) return;
  const { moduleKey, id } = editingContext;
  const updated = { ID: id };
  document.querySelectorAll('#editModalFields [data-field]').forEach(inp => {
    const key = inp.getAttribute('data-field');
    updated[key] = inp.type === 'number' ? Number(inp.value) : inp.value.trim();
  });

  if (moduleKey === 'FITNESS') {
    updated.DPERating = calcDPERating(updated.PushUp30s, updated.SitUp60s, updated.ShuttleRun, updated.SitAndReach);
  }
  if (moduleKey === 'ATHLETES' || moduleKey === 'STAFF') {
    updated.UpdatedAt = getTodayStr();
  }

  updateItem(moduleKey, updated);
  closeEditModal();
}

/* ================= FILTERING & RENDERING ================= */
function filterList(list, ignoreGroupFilter = false) {
  const sch = document.getElementById('filterSchool')?.value || 'ALL';
  const grp = document.getElementById('filterGroup')?.value || 'ALL';
  const sp = document.getElementById('filterSport').value;
  const gr = document.getElementById('filterGrade').value;
  const dt = document.getElementById('filterDate').value;
  const q = (document.getElementById('filterSearch')?.value || '').trim().toLowerCase();

  return (list || []).filter(item => {
    if (!ignoreGroupFilter && sch !== 'ALL') {
      const itemSch = item.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
      if (itemSch !== sch) return false;
    }
    if (!ignoreGroupFilter && grp !== 'ALL') {
      const itemGrp = item.GroupType || (item.Grade === 'บุคลากร' ? 'บุคลากร' : 'นักกีฬา');
      if (itemGrp !== grp) return false;
    }
    if (sp !== 'ALL' && item.Sport && !String(item.Sport).includes(sp)) return false;
    if (gr !== 'ALL' && item.Grade && !String(item.Grade).includes(gr)) return false;
    if (dt && item.Date && item.Date !== dt) return false;
    if (q) {
      const hay = Object.values(item).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function resetFilters() {
  if (document.getElementById('filterSchool')) document.getElementById('filterSchool').value = 'ALL';
  if (document.getElementById('filterGroup')) document.getElementById('filterGroup').value = 'ALL';
  document.getElementById('filterSport').value = 'ALL';
  document.getElementById('filterGrade').value = 'ALL';
  document.getElementById('filterDate').value = '';
  if (document.getElementById('filterSearch')) document.getElementById('filterSearch').value = '';
  renderAll();
}

/* ================= COMPETITION MANAGER (เพิ่ม/จัดการรายการแข่งขัน) ================= */
let competitionModalSource = 'reports';

function openCompetitionModal(source = 'reports') {
  competitionModalSource = source;
  const curSc = source === 'reports'
    ? (document.getElementById('repSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์')
    : (document.getElementById('psySchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์');
  if (document.getElementById('compNewSchool')) document.getElementById('compNewSchool').value = curSc;
  if (document.getElementById('compNewName')) document.getElementById('compNewName').value = '';
  if (document.getElementById('compNewVenue')) document.getElementById('compNewVenue').value = '';
  renderCompetitionsManageList();
  document.getElementById('addCompetitionModal')?.classList.add('show');
  setTimeout(() => document.getElementById('compNewName')?.focus(), 60);
}

function closeCompetitionModal() {
  document.getElementById('addCompetitionModal')?.classList.remove('show');
}

function renderCompetitionsManageList() {
  const wrap = document.getElementById('competitionsManageList');
  if (!wrap) return;
  const list = db.COMPETITIONS || [];
  if (!list.length) {
    wrap.innerHTML = `<div style="font-size:12px;color:var(--muted);padding:6px">ยังไม่มีรายการแข่งขัน — กรอกชื่อด้านบนแล้วกดบันทึกเพื่อเพิ่ม</div>`;
    return;
  }
  wrap.innerHTML = list.map(c => `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 9px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12.2px">
      <div>
        <strong style="color:var(--primary)">🏆 ${escapeHtml(c.Name)}</strong>
        <div style="font-size:11.2px;color:var(--muted)">
          ${c.School === 'ALL' ? 'ทั้ง ๒ โรงเรียน' : escapeHtml(c.School || 'ร.ร.อบจ.สงขลาฯ')}
          • ${c.Sport === 'ALL' ? 'ทุกกีฬา/ความสามารถ' : escapeHtml(c.Sport || 'ทุกด้าน')}
          ${c.DateFrom ? ` • ${escapeHtml(c.DateFrom)}${c.DateTo ? ' ถึง ' + escapeHtml(c.DateTo) : ''}` : ''}
          ${c.Venue ? ` • ${escapeHtml(c.Venue)}` : ''}
        </div>
      </div>
      <div style="display:flex;gap:5px;flex-shrink:0">
        <button type="button" class="btn btn-outline btn-sm" onclick="useCompetitionInCurrentView('${escapeHtml(c.Name).replace(/'/g, "\\'")}')">เลือกใช้</button>
        <button type="button" class="btn btn-danger btn-sm" onclick="deleteCompetitionItem('${escapeHtml(c.ID)}')">ลบ</button>
      </div>
    </div>
  `).join('');
}

function submitNewCompetition(e) {
  e.preventDefault();
  const name = (document.getElementById('compNewName')?.value || '').trim();
  if (!name) {
    showToast('กรุณากรอกชื่อรายการแข่งขัน', 'warn');
    return;
  }
  const school = document.getElementById('compNewSchool')?.value || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  const sport = document.getElementById('compNewSport')?.value || 'ALL';
  const dateFrom = document.getElementById('compNewDateFrom')?.value || '';
  const dateTo = document.getElementById('compNewDateTo')?.value || '';
  const venue = (document.getElementById('compNewVenue')?.value || '').trim();

  if ((db.COMPETITIONS || []).some(c => String(c.Name || '').trim() === name)) {
    showToast('มีรายการแข่งขันชื่อนี้อยู่ในระบบแล้ว', 'warn');
    return;
  }

  persistRecord('COMPETITIONS', {
    Name: name,
    School: school,
    Sport: sport,
    DateFrom: dateFrom,
    DateTo: dateTo,
    Venue: venue,
    CreatedAt: getTodayStr()
  }, true);

  renderCompetitionsManageList();
  useCompetitionInCurrentView(name);
  showToast(`เพิ่มรายการแข่งขัน "${name}" เรียบร้อยแล้ว!`, 'success');
}

function useCompetitionInCurrentView(compName) {
  populateCompetitionLists();
  if (competitionModalSource === 'psychology') {
    if (document.getElementById('psyCompetition')) document.getElementById('psyCompetition').value = compName;
    if (document.getElementById('psyCompReportSelect')) document.getElementById('psyCompReportSelect').value = compName;
    renderPsychologyCompetitionReport();
  } else {
    if (document.getElementById('repCompetitionSelect')) document.getElementById('repCompetitionSelect').value = compName;
    if (typeof onReportCompetitionChange === 'function') onReportCompetitionChange();
  }
  closeCompetitionModal();
}

function deleteCompetitionItem(id) {
  if (!confirm('ยืนยันการลบรายการแข่งขันนี้ใช่หรือไม่?')) return;
  db.COMPETITIONS = (db.COMPETITIONS || []).filter(c => c.ID !== id);
  saveLocal();
  populateCompetitionLists();
  renderCompetitionsManageList();
  if (typeof renderCustomReport === 'function' && currentTab === 'reports') renderCustomReport();
  if (isGoogleAppsScript) {
    google.script.run.deleteRecord('COMPETITIONS', id);
  } else if (typeof CloudSync !== 'undefined' && CloudSync.isConfigured()) {
    CloudSync.pushOp({ action: 'deleteRecord', moduleKey: 'COMPETITIONS', id });
  }
  showToast('ลบรายการแข่งขันเรียบร้อยแล้ว', 'warn');
}

function populateCompetitionLists() {
  const savedNames = (db.COMPETITIONS || []).map(c => String(c.Name || '').trim()).filter(Boolean);
  const psyNames = (db.PSYCHOLOGY || []).map(x => String(x.Competition || '').trim()).filter(Boolean);
  const comps = Array.from(new Set([...savedNames, ...psyNames]));
  if (!comps.includes('กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙')) comps.unshift('กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙');
  if (!comps.includes('การฝึกซ้อมประจำวัน')) comps.push('การฝึกซ้อมประจำวัน');

  const dl = document.getElementById('competitionList');
  if (dl) dl.innerHTML = comps.map(c => `<option value="${escapeHtml(c)}"></option>`).join('');

  const filtSel = document.getElementById('psyFilterCompetition');
  if (filtSel) {
    const prev = filtSel.value || 'ALL';
    filtSel.innerHTML = `<option value="ALL">ทุกรายการแข่งขัน / การฝึกซ้อม</option>` + comps.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (Array.from(filtSel.options).some(o => o.value === prev)) filtSel.value = prev;
  }

  const repSel = document.getElementById('psyCompReportSelect');
  if (repSel) {
    const prev = repSel.value;
    repSel.innerHTML = comps.map(c => `<option value="${escapeHtml(c)}">🏆 ${escapeHtml(c)}</option>`).join('');
    if (prev && Array.from(repSel.options).some(o => o.value === prev)) repSel.value = prev;
  }

  const customRepSel = document.getElementById('repCompetitionSelect');
  if (customRepSel) {
    const prev = customRepSel.value || '';
    customRepSel.innerHTML = `<option value="">-- ไม่ระบุรายการแข่งขัน (รายงานทั่วไป/ประจำเดือน) --</option>` +
      comps.filter(c => c !== 'การฝึกซ้อมประจำวัน').map(c => `<option value="${escapeHtml(c)}">🏆 ${escapeHtml(c)}</option>`).join('');
    if (prev && Array.from(customRepSel.options).some(o => o.value === prev)) customRepSel.value = prev;
  }
}

function toggleFitness3YearMatrix() {
  const el = document.getElementById('fitnessHistoryMatrixWrap');
  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

function renderFitness3YearMatrix(baseFitList) {
  const tbl = document.getElementById('fitness3YearMatrixTable');
  if (!tbl) return;
  const years = ['2567', '2568', '2569'];
  const slots = [];
  years.forEach(yr => {
    ['ภาคเรียนที่ 1', 'ภาคเรียนที่ 2'].forEach((sem, sIdx) => {
      ['ครั้งที่ 1', 'ครั้งที่ 2'].forEach((rd, rIdx) => {
        slots.push({ yr, sem, rd, label: `ท.${sIdx + 1}/${rIdx + 1}` });
      });
    });
  });

  const byPerson = {};
  (baseFitList || []).forEach(x => {
    const key = x.Name;
    if (!byPerson[key]) {
      byPerson[key] = { Name: x.Name, School: x.School, Sport: x.Sport, records: {} };
    }
    const slotKey = `${x.AcademicYear || '2569'}|${x.Semester || 'ภาคเรียนที่ 1'}|${x.Round || 'ครั้งที่ 1'}`;
    byPerson[key].records[slotKey] = x;
  });

  const people = Object.values(byPerson);
  const badgeFor = (rec) => {
    if (!rec) return '<span style="color:#cbd5e1">—</span>';
    const cls = rec.DPERating === 'ดีมาก' ? 'badge-green' : rec.DPERating === 'ดี' ? 'badge-blue' : rec.DPERating === 'ปานกลาง' ? 'badge-yellow' : 'badge-red';
    return `<span class="badge ${cls}" title="งอตัว ${rec.SitAndReach} | ดันพื้น ${rec.PushUp30s} | ลุก-นั่ง ${rec.SitUp60s} | เก็บของ ${rec.ShuttleRun} วิ | วิ่ง ${rec.Run800_1000}">${escapeHtml(rec.DPERating)}</span>`;
  };

  tbl.innerHTML = `
    <thead>
      <tr>
        <th rowspan="2" style="min-width:165px">ชื่อ–สกุล / โรงเรียน</th>
        <th rowspan="2">ด้าน/กีฬา</th>
        <th colspan="4">ปีการศึกษา ๒๕๖๗ (ภาคเรียนละ ๒ ครั้ง)</th>
        <th colspan="4">ปีการศึกษา ๒๕๖๘ (ภาคเรียนละ ๒ ครั้ง)</th>
        <th colspan="4">ปีการศึกษา ๒๕๖๙ (ภาคเรียนละ ๒ ครั้ง)</th>
      </tr>
      <tr class="sub-head">
        ${slots.map(s => `<th>${s.label}</th>`).join('')}
      </tr>
    </thead>
    <tbody>
      ${people.length ? people.map(p => `
        <tr>
          <td class="name-cell">${escapeHtml(p.Name)}<br/>${schoolBadgeHtml(p.School)}</td>
          <td><span class="badge badge-slate">${escapeHtml(p.Sport || '-')}</span></td>
          ${slots.map(s => `<td>${badgeFor(p.records[`${s.yr}|${s.sem}|${s.rd}`])}</td>`).join('')}
        </tr>`).join('') : `<tr><td colspan="14" class="empty-state">ยังไม่มีข้อมูลสมรรถภาพสำหรับเปรียบเทียบย้อนหลัง 3 ปี</td></tr>`}
    </tbody>
  `;
}

function renderPsychologyCompetitionReport() {
  const container = document.getElementById('psyCompReportPaper');
  const sel = document.getElementById('psyCompReportSelect');
  if (!container || !sel) return;
  const compName = sel.value || 'กีฬานักเรียน อปท. แห่งประเทศไทย ๒๕๖๙';
  const spFilter = document.getElementById('psyCompReportSport')?.value || 'ALL';
  const rows = (db.PSYCHOLOGY || []).filter(x => {
    if (String(x.Competition || 'การฝึกซ้อมประจำวัน').trim() !== compName) return false;
    if (spFilter !== 'ALL' && !String(x.Sport || '').includes(spFilter)) return false;
    return true;
  });

  const isPhase = (p, kw) => String(p || '').includes(kw);
  const preList = rows.filter(x => isPhase(x.Phase, 'ก่อนแข่ง'));
  const durList = rows.filter(x => isPhase(x.Phase, 'ระหว่างแข่ง'));
  const postList = rows.filter(x => isPhase(x.Phase, 'หลังแข่ง'));
  const avgNum = arr => arr.length ? (arr.reduce((s, x) => s + Number(x.RPE || 0), 0) / arr.length) : 0;
  const avgOf = arr => arr.length ? avgNum(arr).toFixed(1) : '-';

  // จัดกลุ่มตามชื่อนักกีฬา เพื่อเทียบ ก่อนแข่ง -> ระหว่างแข่ง -> หลังแข่ง
  const byAth = {};
  rows.forEach(r => {
    if (!byAth[r.Name]) byAth[r.Name] = { Name: r.Name, School: r.School, Grade: r.Grade, Sport: r.Sport, pre: null, dur: null, post: null, other: [] };
    if (isPhase(r.Phase, 'ก่อนแข่ง')) byAth[r.Name].pre = r;
    else if (isPhase(r.Phase, 'ระหว่างแข่ง')) byAth[r.Name].dur = r;
    else if (isPhase(r.Phase, 'หลังแข่ง')) byAth[r.Name].post = r;
    else byAth[r.Name].other.push(r);
  });
  const athletes = Object.values(byAth);
  const cellSummary = r => r
    ? `<strong>RPE ${SarabanEngine.toThaiDigits(r.RPE)}/๑๐</strong><br/>${escapeHtml(r.Mood || '-')}<br/><span style="font-size:12.5pt;color:#475569">นอน ${SarabanEngine.toThaiDigits(r.SleepHours || '-')} ชม.${r.Note ? ' • ' + escapeHtml(r.Note) : ''}</span>`
    : '<span style="color:#94a3b8">ยังไม่บันทึก</span>';

  const detectedSchool = (spFilter === 'เกษตร' || spFilter === 'ดนตรี')
    ? 'โรงเรียนเกาะแต้วพิทยาสรรค์'
    : (athletes.length && athletes.every(a => String(a.School || '').includes('เกาะแต้ว')))
      ? 'โรงเรียนเกาะแต้วพิทยาสรรค์'
      : 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  const sportLabel = spFilter === 'ALL' ? 'ทุกกีฬา / ความสามารถ' : `เฉพาะด้าน${spFilter}`;
  const profile = getEditorProfile();
  const certifier = typeof getCertifierForSchool === 'function'
    ? getCertifierForSchool(detectedSchool)
    : getDirectorSettings();

  // สร้างกราฟเส้นเปรียบเทียบแนวโน้มความเหนื่อยล้า (RPE) ๓ ระยะ (ก่อน -> ระหว่าง -> หลังแข่ง)
  let lineChartHtml = '';
  if (typeof ReportCharts !== 'undefined') {
    const lineImg = ReportCharts.makeLineChart({
      title: 'แผนภูมิแนวโน้มระดับความเหนื่อยล้า (Borg CR-10 RPE) ๓ ระยะการแข่งขัน',
      labels: ['ก่อนแข่ง (Pre)', 'ระหว่างแข่ง (During)', 'หลังแข่ง (Post)'],
      values: [avgNum(preList), avgNum(durList), avgNum(postList)],
      maxVal: 10,
      unit: '/๑๐',
      lineColor: '#1e3a8a'
    });
    lineChartHtml = `
      <div class="report-chart-fig" style="max-width:580px;margin:10px auto">
        <img src="${lineImg}" alt="แผนภูมิแนวโน้ม RPE ๓ ระยะการแข่งขัน" />
        <div class="fig-caption">แผนภูมิที่ ๑ แสดงการเปลี่ยนแปลงค่าเฉลี่ยระดับความเหนื่อยล้า (RPE) ก่อนแข่ง ระหว่างแข่ง และหลังแข่ง</div>
      </div>
    `;
  }

  const highLoadCount = postList.filter(x => Number(x.RPE || 0) >= 8).length;
  const sigHtml = typeof buildAcademicSignatureBlock === 'function'
    ? buildAcademicSignatureBlock({
      reporterLabel: 'ผู้ทดสอบและรายงาน',
      reporterName: profile.name,
      reporterRole: profile.role,
      certifierLabel: 'ผู้รับรองรายงาน',
      certifierName: certifier.name,
      certifierTitle: certifier.title
    })
    : '';

  container.innerHTML = `
    <div style="text-align:center;border-bottom:1.5pt solid #1e3a8a;padding-bottom:8px;margin-bottom:10px">
      <div style="font-size:19pt;font-weight:700;color:#0f2557">รายงานผลการทดสอบจิตวิทยาการกีฬาและระดับความเหนื่อยล้า (RPE) แยกรายการแข่งขัน</div>
      <div style="font-size:16.5pt;font-weight:700;color:#1e3a8a">รายการแข่งขัน: ${SarabanEngine.toThaiDigits(escapeHtml(compName))} (${escapeHtml(sportLabel)})</div>
      <div style="font-size:14pt;color:#475569">งานพัฒนาการกีฬา (ฝ่ายกีฬา) กลุ่มบริหารงานวิชาการ • ข้อมูล ณ วันที่ ${SarabanEngine.formatThaiDate(getTodayStr(), false)}</div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px;text-align:center">
      <div style="border:0.75pt solid #cbd5e1;border-radius:6px;padding:6px;background:#f8fafc"><div style="font-size:13pt;color:#475569">นักกีฬาที่ประเมิน</div><div style="font-size:18pt;font-weight:700;color:#1e3a8a">${SarabanEngine.toThaiDigits(athletes.length)} คน</div></div>
      <div style="border:0.75pt solid #cbd5e1;border-radius:6px;padding:6px;background:#eff6ff"><div style="font-size:13pt;color:#1e40af">ค่าเฉลี่ย RPE ก่อนแข่ง</div><div style="font-size:18pt;font-weight:700;color:#1e40af">${SarabanEngine.toThaiDigits(avgOf(preList))} / ๑๐</div></div>
      <div style="border:0.75pt solid #cbd5e1;border-radius:6px;padding:6px;background:#fefce8"><div style="font-size:13pt;color:#92400e">ค่าเฉลี่ย RPE ระหว่างแข่ง</div><div style="font-size:18pt;font-weight:700;color:#b45309">${SarabanEngine.toThaiDigits(avgOf(durList))} / ๑๐</div></div>
      <div style="border:0.75pt solid #cbd5e1;border-radius:6px;padding:6px;background:#fef2f2"><div style="font-size:13pt;color:#991b1b">ค่าเฉลี่ย RPE หลังแข่ง</div><div style="font-size:18pt;font-weight:700;color:#b91c1c">${SarabanEngine.toThaiDigits(avgOf(postList))} / ๑๐</div></div>
    </div>
    ${lineChartHtml}
    ${athletes.length ? `
      <table>
        <thead>
          <tr>
            <th style="width:5%">ที่</th>
            <th style="width:20%">ชื่อ–สกุล / กีฬา</th>
            <th style="width:25%">๑. ก่อนแข่ง (Pre-Competition)</th>
            <th style="width:25%">๒. ระหว่างแข่ง (During)</th>
            <th style="width:25%">๓. หลังแข่ง (Post-Competition)</th>
          </tr>
        </thead>
        <tbody>
          ${athletes.map((a, i) => `
            <tr>
              <td style="text-align:center">${SarabanEngine.toThaiDigits(i + 1)}</td>
              <td><strong>${escapeHtml(a.Name)}</strong><br/><span style="font-size:13pt;color:#334155">${SarabanEngine.toThaiDigits(escapeHtml(a.Grade))} • ${escapeHtml(a.Sport)}</span></td>
              <td>${cellSummary(a.pre)}</td>
              <td>${cellSummary(a.dur)}</td>
              <td>${cellSummary(a.post)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    ` : `<div style="text-align:center;padding:18px;color:#64748b">ยังไม่มีข้อมูลการประเมินในรายการแข่งขันนี้</div>`}
    <div class="academic-box" style="margin-top:12px">
      <div class="academic-box-title">การวิเคราะห์เชิงวิชาการจิตวิทยาการกีฬาและแนวทางฟื้นฟูหลังแข่งขัน</div>
      <p style="text-indent:1.25cm;margin:0;text-align:justify">จากการเปรียบเทียบค่าเฉลี่ยความเหนื่อยล้า (Borg CR-10 RPE) ในรายการ <strong>${SarabanEngine.toThaiDigits(escapeHtml(compName))}</strong> พบว่ามีระดับความเหนื่อยล้าเฉลี่ยก่อนแข่ง <strong>${SarabanEngine.toThaiDigits(avgOf(preList))}</strong> ระหว่างแข่ง <strong>${SarabanEngine.toThaiDigits(avgOf(durList))}</strong> และหลังแข่ง <strong>${SarabanEngine.toThaiDigits(avgOf(postList))}</strong> โดยมีนักกีฬาที่มีภาระความล้าสูงหลังแข่ง (RPE ตั้งแต่ ๘ ขึ้นไป) จำนวน <strong>${SarabanEngine.toThaiDigits(highLoadCount)} คน</strong> ควรจัดโปรแกรมคูลดาวน์ เติมน้ำและเกลือแร่ ฝึกผ่อนคลายลมหายใจ (Box Breathing) และดูแลชั่วโมงการนอนหลับไม่น้อยกว่า ๘ ชั่วโมงต่อคืน ก่อนการแข่งขันในรอบถัดไป</p>
    </div>
    ${sigHtml}
  `;
}

function exportCompetitionPsyWord() {
  const el = document.getElementById('psyCompReportPaper');
  const compName = (document.getElementById('psyCompReportSelect')?.value || 'Competition').slice(0, 30).replace(/[\\/:*?"<>|]/g, '');
  SarabanEngine.exportToWord(el, 'memo', `SKP_Psychology_${compName}_${getTodayStr()}`, [], '');
  showToast('ส่งออกรายงานจิตวิทยาแยกรายการแข่งขัน (Word TH Sarabun) แล้ว', 'success');
}

function printCompetitionPsyReport() {
  const el = document.getElementById('psyCompReportPaper');
  if (!el) return;
  const w = window.open('', '_blank', 'width=900,height=700');
  w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/><title>รายงานจิตวิทยาแยกรายการแข่งขัน</title>
    <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700&display=swap" rel="stylesheet"/>
    <style>
      @page { size: A4 portrait; margin: 1.5cm 2cm 2cm 3cm; }
      body { font-family: 'TH Sarabun New', 'TH SarabunPSK', 'Sarabun', sans-serif; font-size: 16pt; color: #000; margin: 0; line-height: 1.45; }
      table { width: 100%; border-collapse: collapse; font-size: 14pt; margin-top: 8px; }
      th, td { border: 0.75pt solid #334155; padding: 4px 6px; vertical-align: top; }
      th { background: #e2e8f0; text-align: center; font-weight: 700; }
      .academic-box { background: #f8fafc; border: 0.75pt solid #cbd5e1; border-left: 3pt solid #1e3a8a; border-radius: 4px; padding: 8px 12px; margin: 10px 0; font-size: 15pt; page-break-inside: avoid; }
      .academic-box-title { font-weight: 700; color: #0f2557; font-size: 15.5pt; margin-bottom: 4px; }
      .report-chart-fig { border: 0.75pt solid #cbd5e1; border-radius: 4px; padding: 6px; text-align: center; background: #fff; page-break-inside: avoid; }
      .report-chart-fig img { width: 100%; height: auto; display: block; margin: 0 auto; }
      .fig-caption { font-size: 13pt; color: #334155; margin-top: 4px; font-weight: 700; }
      .report-sign-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 22px; font-size: 15pt; line-height: 1.52; text-align: center; page-break-inside: avoid; }
      .report-sign-row .sign-col { display: flex; flex-direction: column; align-items: center; }
      .report-sign-row .sign-space { height: 22px; }
      table.sig-align-table { width: auto !important; margin: 0 auto !important; border-collapse: collapse !important; border: none !important; font-size: 15pt !important; }
      table.sig-align-table td { border: none !important; background: transparent !important; padding: 1pt 3pt !important; line-height: 1.52 !important; }
      table.sig-align-table td.sig-wing-l { text-align: right !important; white-space: nowrap !important; }
      table.sig-align-table td.sig-wing-r { text-align: left !important; white-space: nowrap !important; }
      table.sig-align-table td.sig-center-col, table.sig-align-table td.sig-role-col, table.sig-align-table td.sig-date-col { text-align: center !important; }
    </style></head><body>${el.innerHTML}<script>window.onload=()=>{window.print();};<\/script></body></html>`);
  w.document.close();
}

function renderAll() {
  populateAthleteDatalist();
  populateCompetitionLists();

  const allStudentsFiltered = filterList(db.ATHLETES);
  const ath = studentSubFilter === 'ALL'
    ? allStudentsFiltered
    : studentSubFilter === 'SCHOOL_SKP'
      ? allStudentsFiltered.filter(x => (x.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์') === 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์')
      : studentSubFilter === 'SCHOOL_KT'
        ? allStudentsFiltered.filter(x => x.School === 'โรงเรียนเกาะแต้วพิทยาสรรค์')
        : allStudentsFiltered.filter(x => (x.GroupType || 'นักกีฬา') === studentSubFilter);
  const allStaffFiltered = filterList(db.STAFF, true).filter(x => {
    const topSch = document.getElementById('filterSchool')?.value || 'ALL';
    if (topSch !== 'ALL' && (x.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์') !== topSch) return false;
    return true;
  });
  const stf = staffSubFilter === 'ALL'
    ? allStaffFiltered
    : staffSubFilter === 'SCHOOL_SKP'
      ? allStaffFiltered.filter(x => (x.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์') === 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์')
      : allStaffFiltered.filter(x => x.School === 'โรงเรียนเกาะแต้วพิทยาสรรค์');

  // Fitness 3-year filters
  const fitBase = filterList(db.FITNESS);
  const fYr = document.getElementById('fitFilterYear')?.value || 'ALL';
  const fSem = document.getElementById('fitFilterSemester')?.value || 'ALL';
  const fRd = document.getElementById('fitFilterRound')?.value || 'ALL';
  const fit = fitBase.filter(x => {
    if (fYr !== 'ALL' && String(x.AcademicYear || '2569') !== fYr) return false;
    if (fSem !== 'ALL' && String(x.Semester || 'ภาคเรียนที่ 1') !== fSem) return false;
    if (fRd !== 'ALL' && String(x.Round || 'ครั้งที่ 1') !== fRd) return false;
    return true;
  });

  const fd = filterList(db.FITDAYS);

  // Psychology competition & phase filters
  const psyBase = filterList(db.PSYCHOLOGY);
  const pComp = document.getElementById('psyFilterCompetition')?.value || 'ALL';
  const pPhase = document.getElementById('psyFilterPhase')?.value || 'ALL';
  const psy = psyBase.filter(x => {
    if (pComp !== 'ALL' && String(x.Competition || 'การฝึกซ้อมประจำวัน').trim() !== pComp) return false;
    if (pPhase !== 'ALL' && !String(x.Phase || '').includes(pPhase)) return false;
    return true;
  });

  const inj = filterList(db.INJURIES);
  const gym = filterList(db.GYM_PM, true);
  const nut = filterList(db.NUTRITION, true);

  // KPIs
  const totalAth = (db.ATHLETES || []).filter(x => (x.GroupType || 'นักกีฬา') === 'นักกีฬา').length;
  const totalTalent = (db.ATHLETES || []).filter(x => x.GroupType === 'นักเรียนความสามารถพิเศษ' || x.Sport === 'เกษตร' || x.Sport === 'ดนตรี').length;
  const totalGen = (db.ATHLETES || []).filter(x => x.GroupType === 'นักเรียนทั่วไป').length;
  document.getElementById('kpiAthleteCount').textContent = (db.ATHLETES || []).length;
  if (document.getElementById('kpiStudentBreakdown')) {
    document.getElementById('kpiStudentBreakdown').textContent = `นักกีฬา ${totalAth} | เกษตร/ดนตรี ${totalTalent} | ทั่วไป ${totalGen}`;
  }
  if (document.getElementById('kpiStaffCount')) {
    document.getElementById('kpiStaffCount').textContent = (db.STAFF || []).length;
  }
  if (document.getElementById('cntStuAll')) document.getElementById('cntStuAll').textContent = allStudentsFiltered.length;
  if (document.getElementById('cntStuSkp')) document.getElementById('cntStuSkp').textContent = allStudentsFiltered.filter(x => (x.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์') === 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์').length;
  if (document.getElementById('cntStuKt')) document.getElementById('cntStuKt').textContent = allStudentsFiltered.filter(x => x.School === 'โรงเรียนเกาะแต้วพิทยาสรรค์').length;
  if (document.getElementById('cntStuAth')) document.getElementById('cntStuAth').textContent = allStudentsFiltered.filter(x => (x.GroupType || 'นักกีฬา') === 'นักกีฬา').length;
  if (document.getElementById('cntStuTalent')) document.getElementById('cntStuTalent').textContent = allStudentsFiltered.filter(x => x.GroupType === 'นักเรียนความสามารถพิเศษ' || x.Sport === 'เกษตร' || x.Sport === 'ดนตรี').length;
  if (document.getElementById('cntStuGen')) document.getElementById('cntStuGen').textContent = allStudentsFiltered.filter(x => x.GroupType === 'นักเรียนทั่วไป').length;
  if (document.getElementById('cntStfAll')) document.getElementById('cntStfAll').textContent = allStaffFiltered.length;
  if (document.getElementById('cntStfSkp')) document.getElementById('cntStfSkp').textContent = allStaffFiltered.filter(x => (x.School || 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์') === 'โรงเรียนอบจ.สงขลาพิทยานุสรณ์').length;
  if (document.getElementById('cntStfKt')) document.getElementById('cntStfKt').textContent = allStaffFiltered.filter(x => x.School === 'โรงเรียนเกาะแต้วพิทยาสรรค์').length;

  document.getElementById('kpiFitnessCount').textContent = fit.length;
  const goodCnt = fit.filter(x => x.DPERating === 'ดีมาก' || x.DPERating === 'ดี').length;
  document.getElementById('kpiFitnessGoodPct').textContent = fit.length ? Math.round((goodCnt / fit.length) * 100) + '%' : '0%';

  const avgRpe = psy.length ? (psy.reduce((s, x) => s + Number(x.RPE || 0), 0) / psy.length).toFixed(1) : '0.0';
  document.getElementById('kpiAvgRpe').textContent = avgRpe;
  const activeInjList = inj.filter(x => !String(x.RTPStatus || '').includes('หายปกติ'));
  document.getElementById('kpiInjuryCount').textContent = activeInjList.length;
  document.getElementById('kpiPmCount').textContent = gym.length;

  // Sidebar live badges
  const navInjBadge = document.getElementById('navInjBadge');
  if (navInjBadge) {
    navInjBadge.textContent = activeInjList.length;
    navInjBadge.style.display = activeInjList.length > 0 ? 'inline-block' : 'none';
  }
  const navAthBadge = document.getElementById('navAthBadge');
  if (navAthBadge) navAthBadge.textContent = (db.ATHLETES || []).length;
  const navStaffBadge = document.getElementById('navStaffBadge');
  if (navStaffBadge) navStaffBadge.textContent = (db.STAFF || []).length;
  const navPhotoBadge = document.getElementById('navPhotoBadge');
  if (navPhotoBadge) navPhotoBadge.textContent = (db.ACTIVITY_PHOTOS || []).length;

  // Alert Banner (High RPE >= 8 or Active Injuries)
  const highRpe = psy.filter(x => Number(x.RPE) >= 8);
  const alertEl = document.getElementById('overviewAlertBanner');
  if (alertEl) {
    if (highRpe.length > 0 || activeInjList.length > 0) {
      const msgs = [];
      if (highRpe.length) msgs.push(`พบผู้มีความเหนื่อยล้าสูง (RPE ≥ 8) จำนวน ${highRpe.length} รายการ (${highRpe.slice(0, 2).map(x => x.Name).join(', ')})`);
      if (activeInjList.length) msgs.push(`อยู่ระหว่างฟื้นฟู (RTP) ${activeInjList.length} ราย`);
      document.getElementById('overviewAlertText').textContent = msgs.join(' • ');
      alertEl.style.display = 'flex';
    } else {
      alertEl.style.display = 'none';
    }
  }

  // Students & Athletes Table (รองรับ 2 โรงเรียน + เกษตร/ดนตรี)
  document.getElementById('athletesTableBody').innerHTML = ath.length ? ath.map(x => `
    <tr>
      <td><span class="badge badge-slate">${escapeHtml(x.StudentCode || x.ID)}</span></td>
      <td>${schoolBadgeHtml(x.School)}</td>
      <td><strong>${escapeHtml(x.Name)}</strong></td>
      <td>${groupBadgeHtml(x.GroupType || 'นักกีฬา')}</td>
      <td>${escapeHtml(x.Grade)}${x.Room && x.Room !== '-' ? '/' + escapeHtml(x.Room) : ''}</td>
      <td><span class="badge ${x.Sport === 'เกษตร' ? 'badge-green' : x.Sport === 'ดนตรี' ? 'badge-purple' : 'badge-blue'}">${escapeHtml(x.Sport || '-')}</span></td>
      <td>${escapeHtml(x.Position || '-')}</td>
      <td>${escapeHtml(x.UpdatedAt || '-')}</td>
      <td class="admin-only"><div class="action-btns">
        <button class="btn btn-outline btn-sm" onclick="openEditModal('ATHLETES','${escapeHtml(x.ID)}')">แก้ไข</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('ATHLETES','${escapeHtml(x.ID)}')">ลบ</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="9" class="empty-state">ไม่พบข้อมูลนักเรียน/นักกีฬา — สามารถแนบไฟล์ Excel หรือเพิ่มรายคนด้านบน</td></tr>`;

  // Staff Table (รองรับทั้ง ๒ โรงเรียน)
  const staffTbody = document.getElementById('staffTableBody');
  if (staffTbody) {
    staffTbody.innerHTML = stf.length ? stf.map(x => `
      <tr>
        <td><span class="badge badge-staff">${escapeHtml(x.StaffCode || x.ID)}</span></td>
        <td>${schoolBadgeHtml(x.School)}</td>
        <td><strong>${escapeHtml(x.Name)}</strong></td>
        <td>${escapeHtml(x.Department || '-')}</td>
        <td>${escapeHtml(x.Position || '-')}</td>
        <td><span class="badge ${x.Sport === 'เกษตร' ? 'badge-green' : x.Sport === 'ดนตรี' ? 'badge-purple' : 'badge-blue'}">${escapeHtml(x.Sport || '-')}</span></td>
        <td>${escapeHtml(x.Phone || '-')}</td>
        <td>${escapeHtml(x.UpdatedAt || '-')}</td>
        <td class="admin-only"><div class="action-btns">
          <button class="btn btn-outline btn-sm" onclick="openEditModal('STAFF','${escapeHtml(x.ID)}')">แก้ไข</button>
          <button class="btn btn-danger btn-sm" onclick="deleteItem('STAFF','${escapeHtml(x.ID)}')">ลบ</button>
        </div></td>
      </tr>`).join('') : `<tr><td colspan="9" class="empty-state">ไม่พบข้อมูลบุคลากรในสถานศึกษา — สามารถแนบไฟล์ Excel/CSV บุคลากรทั้งโรงเรียนด้านบนได้ทันที</td></tr>`;
  }

  // Fitness Table (แสดงปีการศึกษา / ภาคเรียน / ครั้งที่ และตารางย้อนหลัง 3 ปี)
  document.getElementById('fitnessTableBody').innerHTML = fit.length ? fit.map(x => `
    <tr>
      <td><span class="badge badge-purple">ปี ${escapeHtml(x.AcademicYear || '2569')}</span> <span class="badge badge-slate">${escapeHtml(x.Semester || 'ภาคเรียนที่ 1')} • ${escapeHtml(x.Round || 'ครั้งที่ 1')}</span></td>
      <td>${escapeHtml(x.Date)}<br/><small style="color:var(--muted)">${escapeHtml(x.Time || '-')}</small></td>
      <td><strong>${escapeHtml(x.Name)}</strong> ${groupBadgeHtml(x.GroupType)} ${schoolBadgeHtml(x.School)}</td>
      <td>${escapeHtml(x.Grade)}</td><td>${escapeHtml(x.Sport)}</td>
      <td>${escapeHtml(x.SitAndReach)}</td><td>${escapeHtml(x.PushUp30s)}</td><td>${escapeHtml(x.SitUp60s)}</td>
      <td>${escapeHtml(x.ShuttleRun)}</td><td>${escapeHtml(x.Run800_1000)}</td>
      <td><span class="badge ${x.DPERating === 'ดีมาก' ? 'badge-green' : x.DPERating === 'ดี' ? 'badge-blue' : x.DPERating === 'ปานกลาง' ? 'badge-yellow' : 'badge-red'}">${escapeHtml(x.DPERating)}</span></td>
      <td class="admin-only"><div class="action-btns">
        <button class="btn btn-outline btn-sm" onclick="openEditModal('FITNESS','${escapeHtml(x.ID)}')">แก้ไข</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('FITNESS','${escapeHtml(x.ID)}')">ลบ</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="12" class="empty-state">ไม่พบข้อมูลการทดสอบสมรรถภาพตามปีการศึกษาและภาคเรียนที่เลือก</td></tr>`;
  renderFitness3YearMatrix(fitBase);

  // Fitdays Table
  document.getElementById('fitdaysTableBody').innerHTML = fd.length ? fd.map(x => `
    <tr>
      <td>${escapeHtml(x.Date)}</td><td>${escapeHtml(x.Time || '-')}</td>
      <td><strong>${escapeHtml(x.Name)}</strong> ${groupBadgeHtml(x.GroupType)}</td><td>${escapeHtml(x.Grade)}</td><td>${escapeHtml(x.Sport)}</td>
      <td>${escapeHtml(x.Weight)}</td>
      <td><span class="badge ${Number(x.BMI) >= 18.5 && Number(x.BMI) <= 23.5 ? 'badge-green' : 'badge-yellow'}">${escapeHtml(x.BMI)}</span></td>
      <td>${escapeHtml(x.BodyFatPct)}%</td><td>${escapeHtml(x.MuscleMass)}</td><td>${escapeHtml(x.VisceralFat)}</td>
      <td>${escapeHtml(x.WaterPct)}%</td><td>${escapeHtml(x.BMR)}</td>
      <td class="admin-only"><div class="action-btns">
        <button class="btn btn-outline btn-sm" onclick="openEditModal('FITDAYS','${escapeHtml(x.ID)}')">แก้ไข</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('FITDAYS','${escapeHtml(x.ID)}')">ลบ</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="13" class="empty-state">ไม่พบข้อมูลองค์ประกอบร่างกาย</td></tr>`;

  // Psychology Table (แสดงรายการแข่งขัน + ก่อน/ระหว่าง/หลังแข่ง + รายงานแยกรายการ)
  document.getElementById('psychologyTableBody').innerHTML = psy.length ? psy.map(x => `
    <tr>
      <td>${escapeHtml(x.Date)}<br/><small style="color:var(--muted)">${escapeHtml(x.Time || '-')}</small></td>
      <td style="white-space:normal;min-width:165px"><span class="badge badge-purple">${escapeHtml(x.Competition || 'การฝึกซ้อมประจำวัน')}</span></td>
      <td><strong>${escapeHtml(x.Name)}</strong> ${groupBadgeHtml(x.GroupType)}</td><td>${escapeHtml(x.Grade)}</td><td>${escapeHtml(x.Sport)}</td>
      <td><span class="badge ${String(x.Phase).includes('ระหว่างแข่ง') ? 'badge-yellow' : String(x.Phase).includes('ก่อนแข่ง') ? 'badge-blue' : String(x.Phase).includes('หลังแข่ง') ? 'badge-purple' : 'badge-slate'}">${escapeHtml(x.Phase)}</span></td>
      <td><span class="badge ${Number(x.RPE) >= 8 ? 'badge-red' : Number(x.RPE) >= 6 ? 'badge-yellow' : 'badge-green'}">${escapeHtml(x.RPE)} / 10</span></td>
      <td>${escapeHtml(x.Mood)}</td><td>${escapeHtml(x.SleepHours)}</td><td style="white-space:normal;min-width:140px">${escapeHtml(x.Note || '-')}</td>
      <td class="admin-only"><div class="action-btns">
        <button class="btn btn-outline btn-sm" onclick="openEditModal('PSYCHOLOGY','${escapeHtml(x.ID)}')">แก้ไข</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('PSYCHOLOGY','${escapeHtml(x.ID)}')">ลบ</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="11" class="empty-state">ไม่พบข้อมูลจิตวิทยาการกีฬาและ RPE ตามเงื่อนไขที่เลือก</td></tr>`;
  renderPsychologyCompetitionReport();

  // Injuries Table
  document.getElementById('injuryTableBody').innerHTML = inj.length ? inj.map(x => `
    <tr>
      <td>${escapeHtml(x.Date)}</td><td>${escapeHtml(x.Time || '-')}</td>
      <td><strong>${escapeHtml(x.Name)}</strong> ${groupBadgeHtml(x.GroupType)}</td><td>${escapeHtml(x.Grade)}</td><td>${escapeHtml(x.Sport)}</td>
      <td>${escapeHtml(x.InjuryArea)}</td><td>${escapeHtml(x.Severity)}</td>
      <td><span class="badge ${String(x.RTPStatus).includes('หาย') ? 'badge-green' : String(x.RTPStatus).includes('เบา') ? 'badge-blue' : 'badge-red'}">${escapeHtml(x.RTPStatus)}</span></td>
      <td>${escapeHtml(x.Treatment)}</td>
      <td class="admin-only"><div class="action-btns">
        <button class="btn btn-info btn-sm" onclick="quickCycleRTP('${escapeHtml(x.ID)}')" title="เลื่อนขั้น RTP">ขั้นถัดไป</button>
        <button class="btn btn-outline btn-sm" onclick="openEditModal('INJURIES','${escapeHtml(x.ID)}')">แก้ไข</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('INJURIES','${escapeHtml(x.ID)}')">ลบ</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="10" class="empty-state">ไม่มีรายการบาดเจ็บตามเงื่อนไขที่เลือก</td></tr>`;

  // Gym PM Table (แสดงรายชื่อผู้เข้าใช้รายวัน + การดูแลความสะอาด + การตรวจเช็กเครื่อง PM)
  document.getElementById('gymTableBody').innerHTML = gym.length ? gym.map(x => `
    <tr>
      <td><strong>${escapeHtml(x.Date)}</strong><br/><small style="color:var(--muted)">${escapeHtml(x.TimeRange || '-')}</small></td>
      <td>${schoolBadgeHtml(x.School)}<br/><small style="color:var(--muted)">${escapeHtml(x.Grade || '-')} • ${escapeHtml(x.Sport || '-')}</small></td>
      <td style="white-space:normal;min-width:190px">
        <span class="badge badge-blue">${escapeHtml(x.AthleteCount || 0)} คน</span>
        <div style="font-size:12px;color:var(--text-secondary);margin-top:3px">${escapeHtml(x.UserNames || '-')}</div>
      </td>
      <td style="white-space:normal;min-width:170px">
        <span class="badge ${String(x.CleaningStatus || '').includes('เรียบร้อย') ? 'badge-green' : 'badge-yellow'}">${escapeHtml(x.CleaningStatus || 'ทำความสะอาดเรียบร้อย')}</span>
        <div style="font-size:11.8px;color:var(--muted);margin-top:3px">${escapeHtml(x.CleaningDetail || '-')}</div>
      </td>
      <td style="white-space:normal;min-width:170px">
        <strong>${escapeHtml(x.EquipmentChecked || '-')}</strong>
        <div style="font-size:11.8px;color:var(--muted);margin-top:2px">${escapeHtml(x.IssueNote || '-')}</div>
      </td>
      <td><span class="badge ${String(x.PMStatus).includes('ปกติ') ? 'badge-green' : String(x.PMStatus).includes('งด') ? 'badge-red' : 'badge-yellow'}">${escapeHtml(x.PMStatus)}</span></td>
      <td class="admin-only"><div class="action-btns">
        <button class="btn btn-outline btn-sm" onclick="openEditModal('GYM_PM','${escapeHtml(x.ID)}')">แก้ไข</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('GYM_PM','${escapeHtml(x.ID)}')">ลบ</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="7" class="empty-state">ไม่พบข้อมูลห้องออกกำลังกาย การดูแลความสะอาด และ PM</td></tr>`;
  renderGymStudentPicker();
  renderGymReportCard();

  // Nutrition Table (พร้อมภาพอาหารและผลประเมินตามหลักกรมอนามัย)
  document.getElementById('nutritionTableBody').innerHTML = nut.length ? nut.map(x => {
    const p = Number(x.ProteinG || 0);
    const c = Number(x.CarbsG || 0);
    const f = Number(x.FatG || 0);
    const sum = (p + c + f) || 1;
    const pW = Math.round((p / sum) * 100);
    const cW = Math.round((c / sum) * 100);
    const fW = Math.max(0, 100 - pW - cW);
    const dohRating = x.DohRating || 'เหมาะสม (ปานกลาง)';
    const dohBadgeCls = dohRating.includes('ดีเยี่ยม') ? 'badge-green' : dohRating.includes('เหมาะสม') ? 'badge-blue' : dohRating.includes('พอใช้') ? 'badge-yellow' : 'badge-red';
    const photoCell = x.PhotoData
      ? `<img src="${x.PhotoData}" class="nut-thumb" alt="ภาพอาหาร" onclick="openImageLightbox('${x.PhotoData}', '${escapeHtml(x.Meal)}: ${escapeHtml(x.Menu)}', '${escapeHtml(x.Note || '')}')" />`
      : `<span class="badge badge-slate">ไม่มีภาพ</span>`;
    return `
    <tr>
      <td>${photoCell}</td>
      <td>${escapeHtml(x.Date)}<br/><small style="color:var(--muted)">${escapeHtml(x.Time || '-')}</small></td>
      <td><span class="badge badge-blue">${escapeHtml(x.Meal)}</span></td>
      <td style="white-space:normal;min-width:190px"><strong>${escapeHtml(x.Menu)}</strong></td>
      <td><strong>${escapeHtml(x.Calories)}</strong></td>
      <td>${p}g / ${c}g / ${f}g
        <div class="macro-bar" title="โปรตีน ${pW}% | คาร์บ ${cW}% | ไขมัน ${fW}%">
          <div class="macro-p" style="width:${pW}%"></div>
          <div class="macro-c" style="width:${cW}%"></div>
          <div class="macro-f" style="width:${fW}%"></div>
        </div>
      </td>
      <td><span class="badge ${dohBadgeCls}">${escapeHtml(dohRating)}</span></td>
      <td style="white-space:normal;min-width:200px;font-size:12px;color:var(--text-secondary)">${escapeHtml(x.Note || '-')}</td>
      <td class="admin-only"><div class="action-btns">
        <button class="btn btn-outline btn-sm" onclick="openEditModal('NUTRITION','${escapeHtml(x.ID)}')">แก้ไข</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('NUTRITION','${escapeHtml(x.ID)}')">ลบ</button>
      </div></td>
    </tr>`;
  }).join('') : `<tr><td colspan="9" class="empty-state">ไม่พบข้อมูลเมนูอาหารประจำวัน</td></tr>`;

  // Overview Recent Feed
  const recent = [
    ...fit.map(x => ({ Date: x.Date, Time: x.Time, Cat: 'สมรรถภาพ DPE', Title: x.Name, Sport: x.Sport, Grade: x.Grade, Res: x.DPERating })),
    ...fd.map(x => ({ Date: x.Date, Time: x.Time, Cat: 'Fitdays', Title: x.Name, Sport: x.Sport, Grade: x.Grade, Res: `BMI ${x.BMI} | ไขมัน ${x.BodyFatPct}%` })),
    ...psy.map(x => ({ Date: x.Date, Time: x.Time, Cat: 'จิตวิทยา/RPE', Title: x.Name, Sport: x.Sport, Grade: x.Grade, Res: `RPE ${x.RPE}/10` })),
    ...inj.map(x => ({ Date: x.Date, Time: x.Time, Cat: 'การบาดเจ็บ RTP', Title: `${x.Name} (${x.InjuryArea})`, Sport: x.Sport, Grade: x.Grade, Res: x.RTPStatus })),
    ...nut.map(x => ({ Date: x.Date, Time: x.Time, Cat: 'โภชนาการ', Title: x.Menu, Sport: 'ทุกชนิดกีฬา', Grade: 'ม.1-ม.6', Res: `${x.Calories} kcal` }))
  ].sort((a, b) => String(b.Date || '').localeCompare(String(a.Date || ''))).slice(0, 12);

  document.getElementById('overviewRecentBody').innerHTML = recent.length ? recent.map(r => `
    <tr>
      <td>${escapeHtml(r.Date)}</td><td>${escapeHtml(r.Time || '-')}</td>
      <td><span class="badge badge-blue">${escapeHtml(r.Cat)}</span></td>
      <td>${escapeHtml(r.Title)}</td><td>${escapeHtml(r.Sport)}</td><td>${escapeHtml(r.Grade)}</td>
      <td><strong>${escapeHtml(r.Res)}</strong></td>
    </tr>`).join('') : `<tr><td colspan="7" class="empty-state">ยังไม่มีความเคลื่อนไหวตามตัวกรองที่เลือก</td></tr>`;

  renderActivityGallery();
  renderSarabanPhotoPicker();
  renderOfficialDocsTable();
  if (currentTab === 'reports' && typeof renderCustomReport === 'function') renderCustomReport();
  drawAllCharts();
  applyRoleVisibility(isEditorUnlocked());
}

/* ================= HIGH-DPI CHARTS ================= */
function prepCanvas(canvasId) {
  const c = document.getElementById(canvasId);
  if (!c) return null;
  const rect = c.getBoundingClientRect();
  const w = Math.max(rect.width || 460, 320);
  const h = 230;
  const dpr = window.devicePixelRatio || 1;
  c.width = w * dpr;
  c.height = h * dpr;
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawAllCharts() {
  const fitList = filterList(db.FITNESS);
  drawSportChart();
  drawDpeChart(fitList);
}

function drawSportChart() {
  const info = prepCanvas('sportChart');
  if (!info) return;
  const { ctx, w, h } = info;
  const counts = SPORTS_LIST.map(sp =>
    db.FITNESS.filter(x => x.Sport === sp).length +
    db.PSYCHOLOGY.filter(x => x.Sport === sp).length +
    db.FITDAYS.filter(x => x.Sport === sp).length
  );
  const maxVal = Math.max(...counts, 5);
  const colors = ['#1e3a8a', '#2563eb', '#059669', '#d97706', '#7c3aed', '#0284c7'];
  const padX = 24;
  const slotW = (w - padX * 2) / SPORTS_LIST.length;
  const barW = Math.min(44, slotW * 0.56);

  // Grid lines
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const gy = 25 + (i * 155) / 4;
    ctx.beginPath();
    ctx.moveTo(padX, gy);
    ctx.lineTo(w - padX, gy);
    ctx.stroke();
  }

  SPORTS_LIST.forEach((sp, i) => {
    const cx = padX + i * slotW + slotW / 2;
    const x = cx - barW / 2;
    const barH = Math.max((counts[i] / maxVal) * 145, 4);
    const y = 180 - barH;

    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, barW, barH, [6, 6, 0, 0]);
    } else {
      ctx.rect(x, y, barW, barH);
    }
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 12px Prompt, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(counts[i], cx, y - 6);

    ctx.font = '11px Prompt, sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText(sp, cx, 202);
  });
}

function drawDpeChart(fitList) {
  const info = prepCanvas('dpeChart');
  if (!info) return;
  const { ctx, w, h } = info;
  const cats = [
    { label: 'ดีมาก', count: fitList.filter(x => x.DPERating === 'ดีมาก').length, color: '#059669' },
    { label: 'ดี', count: fitList.filter(x => x.DPERating === 'ดี').length, color: '#2563eb' },
    { label: 'ปานกลาง', count: fitList.filter(x => x.DPERating === 'ปานกลาง').length, color: '#f59e0b' },
    { label: 'ต้องพัฒนา', count: fitList.filter(x => x.DPERating === 'ต้องพัฒนา').length, color: '#dc2626' }
  ];
  const total = cats.reduce((s, c) => s + c.count, 0);
  const cx = Math.min(130, w * 0.3);
  const cy = h / 2;
  const r = 74;

  if (total === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
  } else {
    let startAngle = -Math.PI / 2;
    cats.forEach(c => {
      const slice = (c.count / total) * Math.PI * 2;
      if (slice > 0) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, startAngle, startAngle + slice);
        ctx.closePath();
        ctx.fillStyle = c.color;
        ctx.fill();
        startAngle += slice;
      }
    });
  }

  // Donut hole
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 18px Prompt, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(total, cx, cy + 4);
  ctx.fillStyle = '#64748b';
  ctx.font = '10.5px Prompt, sans-serif';
  ctx.fillText('รายการ', cx, cy + 19);

  // Legend
  const lx = cx + 98;
  cats.forEach((c, idx) => {
    const ly = 52 + idx * 34;
    const pct = total ? Math.round((c.count / total) * 100) : 0;
    ctx.fillStyle = c.color;
    ctx.fillRect(lx, ly, 14, 14);
    ctx.fillStyle = '#1e293b';
    ctx.font = '12.5px Prompt, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${c.label}: ${c.count} (${pct}%)`, lx + 22, ly + 11.5);
  });
}

/* =====================================================================
   SARABAN STUDIO (ระบบงานสารบรรณและหนังสือราชการไทย)
===================================================================== */
function getDirectorSettings() {
  const DEFAULT_DIR_NAME = 'นายทรงยศ ราญฎร';
  const DEFAULT_DIR_TITLE = 'ผู้อำนวยการโรงเรียนอบจ.สงขลาพิทยานุสรณ์';
  try {
    const raw = localStorage.getItem(DIRECTOR_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      let name = String(p.name || '').trim();
      let title = String(p.title || '').trim();
      // อัปเกรดชื่อตัวอย่างเก่าเป็นค่าตั้งต้นใหม่ "นายทรงยศ ราญฎร" อัตโนมัติ
      if (!name || name === 'นายสมชาย รักสงขลา' || name === 'นายประเสริฐ สงขลาวัฒน์') {
        name = DEFAULT_DIR_NAME;
      }
      if (!title) {
        title = DEFAULT_DIR_TITLE;
      } else if (title === 'ผู้อำนวยการโรงเรียนเกาะแต้วพิทยาสรรค์') {
        title = 'รักษาการผู้อำนวยการโรงเรียนเกาะแต้วพิทยาสรรค์';
      }
      if (name !== p.name || title !== p.title) {
        saveDirectorSettings(name, title);
      }
      return { name, title };
    }
  } catch (e) {}
  return {
    name: DEFAULT_DIR_NAME,
    title: DEFAULT_DIR_TITLE
  };
}

function saveDirectorSettings(name, title) {
  try {
    localStorage.setItem(DIRECTOR_STORAGE_KEY, JSON.stringify({
      name: String(name || '').trim(),
      title: String(title || '').trim()
    }));
  } catch (e) {}
}

function applyDirectorSettingsToPaper() {
  const dirName = (document.getElementById('qfDirectorName')?.value || '').trim();
  const dirTitle = (document.getElementById('qfDirectorTitle')?.value || '').trim();
  saveDirectorSettings(dirName, dirTitle);

  const formattedDirName = typeof formatThaiFullName === 'function' ? formatThaiFullName(dirName) : dirName;
  const paper = document.getElementById('officialPaper');
  if (paper) {
    if (currentDocType === 'memo') {
      const recEl = paper.querySelector('#docRecipient');
      if (recEl && dirTitle) recEl.textContent = dirTitle;
      const qfRec = document.getElementById('qfRecipient');
      if (qfRec && dirTitle) qfRec.value = dirTitle;

      const boxHdr = paper.querySelector('#docDirectorBoxHeader');
      if (boxHdr && dirTitle) boxHdr.textContent = dirTitle;
      const signName = paper.querySelector('#docDirectorSignName');
      if (signName) signName.textContent = formattedDirName || '.......................................................';
      const signTitle = paper.querySelector('#docDirectorSignTitle');
      if (signTitle && dirTitle) signTitle.textContent = dirTitle;
    } else {
      // หนังสือภายนอก / คำสั่ง / ประกาศ — ผู้อำนวยการเป็นผู้ลงนามโดยตรง
      const sName = paper.querySelector('#docSignerName');
      const sTitle = paper.querySelector('#docSignerTitle');
      if (sName && dirName) sName.textContent = formattedDirName;
      if (sTitle && dirTitle) sTitle.textContent = dirTitle;
      if (document.getElementById('qfSignerName') && dirName) document.getElementById('qfSignerName').value = dirName;
      if (document.getElementById('qfSignerTitle') && dirTitle) document.getElementById('qfSignerTitle').value = dirTitle;
    }
    onPaperEdited();
  }
  if (typeof renderCustomReport === 'function' && currentTab === 'reports') renderCustomReport();
  if (typeof renderPsychologyCompetitionReport === 'function') renderPsychologyCompetitionReport();
  if (typeof renderGymReportCard === 'function') renderGymReportCard();
}

function setDirectorPreset(titleText) {
  const titleEl = document.getElementById('qfDirectorTitle');
  if (titleEl) titleEl.value = titleText;
  applyDirectorSettingsToPaper();
  showToast(`ปรับตำแหน่งผู้อำนวยการเป็น "${titleText}" แล้ว`, 'success');
}

function onSarabanPeriodModeChange(skipReload = false) {
  const mode = document.getElementById('sarabanPeriodMode')?.value || 'MONTH';
  const mWrap = document.getElementById('sarabanMonthWrap');
  const rWrap = document.getElementById('sarabanRangeWrap');
  if (mWrap) mWrap.style.display = mode === 'MONTH' ? 'flex' : 'none';
  if (rWrap) rWrap.style.display = mode === 'RANGE' ? 'grid' : 'none';
  if (!skipReload) syncLatestStatsToMemo();
}

function getSarabanPeriodOpts() {
  const mode = document.getElementById('sarabanPeriodMode')?.value || 'MONTH';
  const school = document.getElementById('sarabanSchoolFilter')?.value || 'ALL';
  if (mode === 'MONTH') {
    const ym = document.getElementById('sarabanReportMonth')?.value || getTodayStr().slice(0, 7);
    const info = typeof getMonthDateRange === 'function' ? getMonthDateRange(ym) : { dateFrom: '', dateTo: '', thaiMonthYear: '' };
    return {
      mode,
      school,
      dateFrom: info.dateFrom,
      dateTo: info.dateTo,
      periodLabel: `ประจำเดือน${info.thaiMonthYear} (ระหว่างวันที่ ${SarabanEngine.formatThaiDate(info.dateFrom, false)} ถึงวันที่ ${SarabanEngine.formatThaiDate(info.dateTo, false)})`
    };
  }
  if (mode === 'RANGE') {
    const dateFrom = document.getElementById('sarabanDateFrom')?.value || '';
    const dateTo = document.getElementById('sarabanDateTo')?.value || '';
    return { mode, school, dateFrom, dateTo };
  }
  return { mode: 'ALL', school, dateFrom: '', dateTo: '', periodLabel: 'ตลอดปีการศึกษา ' + SarabanEngine.getCurrentThaiYear() };
}

function getNextOfficialDocNumber() {
  const nextSeq = (db.OFFICIAL_DOCS.length || 0) + 1;
  const padded = String(nextSeq).padStart(3, '0');
  return `สข ๕๑๐๑๒/${SarabanEngine.toThaiDigits(padded)}`;
}

function syncQuickFormFromPaper() {
  const paper = document.getElementById('officialPaper');
  if (!paper) return;
  const setVal = (inputId, sel) => {
    const inp = document.getElementById(inputId);
    const el = paper.querySelector(sel);
    if (inp) inp.value = el ? (el.innerText || '').replace(/\n/g, ' ').trim() : '';
  };
  const dir = getDirectorSettings();
  if (document.getElementById('qfDirectorName')) document.getElementById('qfDirectorName').value = dir.name;
  if (document.getElementById('qfDirectorTitle')) document.getElementById('qfDirectorTitle').value = dir.title;

  setVal('qfAgency', '#docAgency');
  setVal('qfDocNo', '#docNo');
  setVal('qfDocDate', '#docDate');
  setVal('qfSubject', '#docSubject');
  setVal('qfRecipient', '#docRecipient');
  setVal('qfSignerName', '#docSignerName');
  setVal('qfSignerTitle', '#docSignerTitle');

  const recWrap = document.getElementById('qfRecipientWrap');
  if (recWrap) recWrap.style.display = (currentDocType === 'memo' || currentDocType === 'external') ? 'flex' : 'none';
}

function applyQuickFormToPaper() {
  const paper = document.getElementById('officialPaper');
  if (!paper) return;
  const applyVal = (inputId, sel) => {
    const inp = document.getElementById(inputId);
    const el = paper.querySelector(sel);
    if (inp && el) el.textContent = inp.value;
  };
  applyVal('qfAgency', '#docAgency');
  applyVal('qfDocNo', '#docNo');
  applyVal('qfDocDate', '#docDate');
  applyVal('qfSubject', '#docSubject');
  applyVal('qfRecipient', '#docRecipient');
  applyVal('qfSignerName', '#docSignerName');
  applyVal('qfSignerTitle', '#docSignerTitle');
  renderSarabanAppendix();
  onPaperEdited();
}

function selectSarabanDocType(docType) {
  const defaultTemplateByType = {
    memo: 'memo_monthly',
    external: 'external_support',
    order: 'order_team',
    announcement: 'announce_fitness'
  };
  loadSarabanTemplate(defaultTemplateByType[docType] || 'memo_monthly');
}

function getSelectedAppendixPhotos() {
  const showEl = document.getElementById('toggleAppendix');
  if (showEl && !showEl.checked) return [];
  return (db.ACTIVITY_PHOTOS || []).filter(p => p.IncludeInAppendix !== false);
}

function renderSarabanPhotoPicker() {
  const picker = document.getElementById('sarabanPhotoPicker');
  if (!picker) return;
  const photos = db.ACTIVITY_PHOTOS || [];
  if (!photos.length) {
    picker.innerHTML = `<div style="font-size:11.5px;color:var(--muted);padding:4px">ยังไม่มีรูปกิจกรรม — กดปุ่ม "+ เพิ่มรูป" ด้านบน</div>`;
    return;
  }
  picker.innerHTML = photos.map(p => `
    <label class="saraban-photo-pick-item">
      <input type="checkbox" ${p.IncludeInAppendix !== false ? 'checked' : ''} onchange="togglePhotoAppendix('${escapeHtml(p.ID)}')" />
      <img src="${p.ImageData}" alt="" />
      <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(p.Title)}</span>
    </label>
  `).join('');
}

function renderSarabanAppendix() {
  const container = document.getElementById('appendixContainer');
  if (!container) return;
  const selectedPhotos = getSelectedAppendixPhotos();
  if (!selectedPhotos.length) {
    container.innerHTML = '';
    return;
  }
  const subj = (document.querySelector('#officialPaper #docSubject')?.innerText || '').trim();
  const subtitle = subj
    ? `ภาพประกอบ${subj.startsWith('รายงาน') ? '' : 'การดำเนินงาน — '}${subj}`
    : '';
  container.innerHTML = SarabanEngine.renderAppendixHtml(selectedPhotos, subtitle);
}

function loadSarabanTemplate(templateKey) {
  currentTemplateKey = templateKey;
  const tplSelect = document.getElementById('sarabanTemplateSelect');
  if (tplSelect) tplSelect.value = templateKey;

  const docNo = templateKey.startsWith('external')
    ? `ที่ ${getNextOfficialDocNumber()}`
    : getNextOfficialDocNumber();

  const selectedPhotos = getSelectedAppendixPhotos();
  const dir = getDirectorSettings();
  const periodOpts = getSarabanPeriodOpts();
  const tpl = SarabanEngine.getTemplateData(templateKey, db, docNo, selectedPhotos.length, {
    directorName: dir.name,
    directorTitle: dir.title,
    periodOpts
  });
  const showChainEl = document.getElementById('toggleApprovalChain');
  if (showChainEl && tpl.docType === 'memo') {
    tpl.showApprovalChain = showChainEl.checked;
  }

  currentDocType = tpl.docType;

  // Highlight active docType tab
  document.querySelectorAll('.doc-type-btn').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-doctype') === currentDocType);
  });

  // Show/hide approval chain toggle for memo only
  const chainWrap = document.getElementById('approvalChainToggleWrap');
  if (chainWrap) chainWrap.style.display = currentDocType === 'memo' ? 'flex' : 'none';

  const paper = document.getElementById('officialPaper');
  if (!paper) return;
  paper.className = `official-paper type-${currentDocType}`;
  paper.innerHTML = SarabanEngine.renderDocumentHtml(tpl);

  // Update margins info badge
  const marginInfo = document.getElementById('sarabanMarginInfo');
  if (marginInfo) {
    marginInfo.textContent = currentDocType === 'memo'
      ? 'หน้ากระดาษ A4 ก่อนพิมพ์: ซ้าย 3 ซม. | ขวา 2 ซม. | บน 1.5 ซม. | ล่าง 2 ซม. (ครุฑสูง 1.5 ซม. | ย่อหน้า 2.5 ซม.)'
      : 'หน้ากระดาษ A4 ก่อนพิมพ์: ซ้าย 3 ซม. | ขวา 2 ซม. | บน 1.5 ซม. | ล่าง 2 ซม. (ครุฑสูง 3.0 ซม.)';
  }

  renderSarabanPhotoPicker();
  renderSarabanAppendix();
  syncQuickFormFromPaper();
  runSarabanValidation();
}

function toggleApprovalChainVisibility() {
  if (currentDocType !== 'memo') return;
  const show = document.getElementById('toggleApprovalChain').checked;
  const existing = document.getElementById('docApprovalChain');
  if (show && !existing) {
    loadSarabanTemplate(currentTemplateKey);
  } else if (!show && existing) {
    existing.remove();
  }
}

function convertPaperToThaiDigitsUI() {
  const paper = document.getElementById('officialPaper');
  const count = SarabanEngine.convertElementToThaiNumerals(paper);
  syncQuickFormFromPaper();
  runSarabanValidation();
  showToast(count > 0 ? `แปลงตัวเลขเป็นเลขไทย (๐–๙) เรียบร้อยแล้ว` : 'ตัวเลขทั้งหมดเป็นเลขไทยอยู่แล้ว', 'success');
}

function insertOfficialTodayDate() {
  const dateEl = document.getElementById('docDate');
  if (!dateEl) return;
  const needBE = (currentDocType === 'order' || currentDocType === 'announcement');
  dateEl.textContent = SarabanEngine.formatThaiDate(getTodayStr(), needBE);
  syncQuickFormFromPaper();
  runSarabanValidation();
  showToast('แทรกวันที่ราชการไทยปัจจุบันแล้ว', 'success');
}

function syncLatestStatsToMemo() {
  loadSarabanTemplate(currentTemplateKey);
  showToast('ดึงสถิติล่าสุดจากฐานข้อมูลลงหนังสือราชการ (เลขไทย) แล้ว', 'success');
}

function runSarabanValidation() {
  const paper = document.getElementById('officialPaper');
  if (!paper) return;
  const { score, checks } = SarabanEngine.validateDocument(paper, currentDocType);

  const scoreVal = document.getElementById('sarabanScoreVal');
  const scoreFill = document.getElementById('sarabanScoreFill');
  const lintList = document.getElementById('sarabanLintList');

  if (scoreVal) scoreVal.textContent = `${score}%`;
  if (scoreFill) {
    scoreFill.style.width = `${score}%`;
    scoreFill.style.background = score >= 90 ? '#059669' : score >= 70 ? '#d97706' : '#dc2626';
  }
  if (lintList) {
    lintList.innerHTML = checks.map(c => {
      const icon = c.status === 'pass' ? '✅' : c.status === 'warn' ? '⚠️' : '❌';
      return `<li class="lint-item lint-${c.status}"><span>${icon}</span><span>${escapeHtml(c.msg)}</span></li>`;
    }).join('');
  }
}

function onPaperEdited() {
  clearTimeout(lintTimer);
  lintTimer = setTimeout(runSarabanValidation, 250);
}

function saveOfficialDocToArchive() {
  const paper = document.getElementById('officialPaper');
  if (!paper) return;
  const { score } = SarabanEngine.validateDocument(paper, currentDocType);
  const docNo = (paper.querySelector('#docNo')?.innerText || getNextOfficialDocNumber()).trim();
  const docDate = (paper.querySelector('#docDate')?.innerText || '').trim();
  const subject = (paper.querySelector('#docSubject')?.innerText || 'ไม่ระบุชื่อเรื่อง').trim();
  const recipient = (paper.querySelector('#docRecipient')?.innerText || '-').trim();

  persistRecord('OFFICIAL_DOCS', {
    DocNo: docNo,
    DocType: currentDocType,
    DocDate: docDate,
    Subject: subject,
    Recipient: recipient,
    Score: score,
    BodySnapshot: paper.innerHTML,
    SavedAt: getTodayStr()
  });
}

function openArchivedDoc(id) {
  const doc = db.OFFICIAL_DOCS.find(d => d.ID === id);
  if (!doc) return;
  if (!doc.BodySnapshot) {
    loadSarabanTemplate('memo_monthly');
    showToast('เปิดแม่แบบบันทึกข้อความสำหรับเอกสารนี้แล้ว', 'success');
    return;
  }
  currentDocType = doc.DocType || 'memo';
  const paper = document.getElementById('officialPaper');
  paper.className = `official-paper type-${currentDocType}`;
  paper.innerHTML = doc.BodySnapshot;
  document.querySelectorAll('.doc-type-btn').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-doctype') === currentDocType);
  });
  syncQuickFormFromPaper();
  runSarabanValidation();
  paper.scrollIntoView({ behavior: 'smooth', block: 'start' });
  showToast(`เปิดเอกสาร "${doc.Subject}" แล้ว`, 'success');
}

function renderOfficialDocsTable() {
  const tbody = document.getElementById('officialDocsTableBody');
  if (!tbody) return;
  const typeLabel = {
    memo: 'บันทึกข้อความ',
    external: 'หนังสือภายนอก',
    order: 'คำสั่งโรงเรียน',
    announcement: 'ประกาศโรงเรียน'
  };
  const docs = db.OFFICIAL_DOCS || [];
  tbody.innerHTML = docs.length ? docs.map(d => `
    <tr>
      <td><strong>${escapeHtml(d.DocNo)}</strong></td>
      <td><span class="badge badge-purple">${escapeHtml(typeLabel[d.DocType] || d.DocType)}</span></td>
      <td>${escapeHtml(d.DocDate || d.SavedAt)}</td>
      <td style="white-space:normal;min-width:220px">${escapeHtml(d.Subject)}</td>
      <td><span class="badge ${Number(d.Score) >= 90 ? 'badge-green' : 'badge-yellow'}">${escapeHtml(d.Score)}%</span></td>
      <td><div class="action-btns">
        <button class="btn btn-outline btn-sm" onclick="openArchivedDoc('${escapeHtml(d.ID)}')">เปิด/พิมพ์</button>
        <button class="btn btn-danger btn-sm admin-only" onclick="deleteItem('OFFICIAL_DOCS','${escapeHtml(d.ID)}')">ลบ</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="6" class="empty-state">ยังไม่มีหนังสือราชการที่บันทึกไว้</td></tr>`;
}

function exportSarabanWord() {
  const paper = document.getElementById('officialPaper');
  const subj = (paper?.querySelector('#docSubject')?.innerText || 'หนังสือราชการ').trim().slice(0, 40).replace(/[\\/:*?"<>|]/g, '');
  const appendixPhotos = getSelectedAppendixPhotos();
  const appendixSubtitle = subj ? `ภาพประกอบ${subj}` : '';
  SarabanEngine.exportToWord(paper, currentDocType, `SKP_${currentDocType}_${subj}_${getTodayStr()}`, appendixPhotos, appendixSubtitle);
  showToast(`ส่งออกไฟล์ Word (.doc) ${appendixPhotos.length ? 'พร้อมภาคผนวก ' + appendixPhotos.length + ' ภาพ ' : ''}เรียบร้อยแล้ว`, 'success');
}

function openSarabanGuideModal() {
  document.getElementById('sarabanGuideModal').classList.add('show');
}
function closeSarabanGuideModal() {
  document.getElementById('sarabanGuideModal').classList.remove('show');
}

/* ================= QUICK CHECK-IN MODAL ================= */
function initRpeButtons() {
  const container = document.getElementById('rpeButtons');
  if (!container) return;
  container.innerHTML = '';
  for (let i = 1; i <= 10; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rpe-btn' + (i === 7 ? ' selected' : '');
    btn.textContent = i;
    btn.onclick = () => {
      document.getElementById('qRpeVal').value = i;
      document.querySelectorAll('.rpe-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
    };
    container.appendChild(btn);
  }
}

function openQuickModal() {
  setDefaultDateTimes();
  document.getElementById('quickModal').classList.add('show');
}
function closeQuickModal() {
  document.getElementById('quickModal').classList.remove('show');
}

/* ================= EXPORT / IMPORT / ADMIN ================= */
function exportCurrentCSV() {
  const map = {
    overview: 'FITNESS',
    athletes: 'ATHLETES',
    staff: 'STAFF',
    fitness: 'FITNESS',
    fitdays: 'FITDAYS',
    psychology: 'PSYCHOLOGY',
    injuries: 'INJURIES',
    gym: 'GYM_PM',
    nutrition: 'NUTRITION',
    activities: 'ACTIVITY_PHOTOS',
    memo: 'OFFICIAL_DOCS',
    admin: 'ATHLETES'
  };
  const key = map[currentTab] || 'FITNESS';
  const rows = db[key];
  if (!rows || !rows.length) {
    showToast('ไม่มีข้อมูลสำหรับส่งออกในหมวดนี้', 'warn');
    return;
  }
  const headers = Object.keys(rows[0]).filter(h => h !== 'BodySnapshot' && h !== 'ImageData' && h !== 'PhotoData');
  const lines = [
    headers.join(','),
    ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
  ];
  const csv = '\ufeff' + lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SKP_Sports_${key}_${getTodayStr()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`ส่งออกไฟล์ CSV (${key}) เรียบร้อยแล้ว`, 'success');
}

function exportBackupJSON() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SKP_Sports_Backup_${getTodayStr()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('สำรองข้อมูลฐานข้อมูลทั้งหมด (JSON) แล้ว', 'success');
}

function importBackupJSON(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (!parsed || typeof parsed !== 'object') throw new Error('รูปแบบไฟล์ไม่ถูกต้อง');
      db = {
        ATHLETES: parsed.ATHLETES || [],
        STAFF: parsed.STAFF || [],
        FITNESS: parsed.FITNESS || [],
        FITDAYS: parsed.FITDAYS || [],
        PSYCHOLOGY: parsed.PSYCHOLOGY || [],
        INJURIES: parsed.INJURIES || [],
        GYM_PM: parsed.GYM_PM || [],
        NUTRITION: parsed.NUTRITION || [],
        ACTIVITY_PHOTOS: parsed.ACTIVITY_PHOTOS || [],
        OFFICIAL_DOCS: parsed.OFFICIAL_DOCS || [],
        MONTHLY_REPORTS: parsed.MONTHLY_REPORTS || [],
        COMPETITIONS: parsed.COMPETITIONS || []
      };
      migrateLegacyRecords();
      saveLocal();
      renderAll();
      showToast('กู้คืนข้อมูลจากไฟล์ JSON สำเร็จแล้ว', 'success');
      if (isGoogleAppsScript) {
        setSyncStatus('⏳ กำลังอัปโหลดข้อมูลทั้งหมดขึ้น Google Sheets...', true);
        google.script.run
          .withSuccessHandler(r => {
            setSyncStatus('● อัปโหลดขึ้น Google Sheets แล้ว (' + (r?.totalRows || 0) + ' แถว)');
            showToast('ซิงค์ไฟล์สำรองทั้งหมดขึ้น Google Sheets เรียบร้อยแล้ว!', 'success');
          })
          .withFailureHandler(err => setSyncStatus('⚠️ กู้คืนในเครื่องแล้ว (Sheets: ' + err.message + ')', true))
          .restoreFullDatabase(db);
      } else if (typeof CloudSync !== 'undefined' && CloudSync.isConfigured()) {
        CloudSync.pushFullDatabaseNow();
      }
    } catch (err) {
      showToast('ไม่สามารถนำเข้าไฟล์ได้: ' + err.message, 'error');
    }
  };
  reader.readAsText(file);
}

function saveAdminPin() {
  if (!isEditorUnlocked()) {
    openEditorLoginModal();
    return;
  }
  const pin = (document.getElementById('adminPinInput')?.value || '').trim();
  if (!pin || pin.length < 4) {
    showToast('กรุณากรอกรหัสผ่านอย่างน้อย 4 ตัวอักษร (รหัสตั้งต้นคือ 1234)', 'warn');
    return;
  }
  localStorage.setItem(PIN_STORAGE_KEY, pin);
  sessionStorage.setItem('skp_pin_unlocked', '1');
  showToast('เปลี่ยนรหัสผ่านสิทธิ์แก้ไขข้อมูลเรียบร้อยแล้ว', 'success');
}

function resetAdminPinDefault() {
  if (!isEditorUnlocked()) {
    openEditorLoginModal();
    return;
  }
  localStorage.setItem(PIN_STORAGE_KEY, DEFAULT_EDITOR_PIN);
  if (document.getElementById('adminPinInput')) document.getElementById('adminPinInput').value = DEFAULT_EDITOR_PIN;
  showToast('รีเซ็ตรหัสผ่านสิทธิ์แก้ไขกลับเป็นค่าตั้งต้น 1234 แล้ว', 'success');
}

function saveGeminiKey() {
  const key = (document.getElementById('geminiKeyInput')?.value || '').trim();
  if (!key) {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
    showToast('ลบ Gemini API Key แล้ว (ใช้โหมดวิเคราะห์กรมอนามัยในเครื่อง)', 'warn');
    return;
  }
  localStorage.setItem(GEMINI_KEY_STORAGE, key);
  showToast('บันทึก Gemini Vision API Key เรียบร้อยแล้ว', 'success');
}

function uploadCustomLogo(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    localStorage.setItem('skp_custom_logo', ev.target.result);
    applyCustomLogo(ev.target.result);
    showToast('อัปเดตโลโก้โรงเรียนเรียบร้อยแล้ว', 'success');
  };
  reader.readAsDataURL(file);
}

function applyCustomLogo(src) {
  ['sidebarLogoContainer', 'topbarLogoContainer', 'adminLogoPreview'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = `<img src="${src}" alt="โลโก้โรงเรียนอบจ.สงขลาพิทยานุสรณ์" />`;
  });
}

function connectCloudSyncFromUI() {
  const inp = document.getElementById('cloudSyncUrlInput');
  const url = (inp?.value || '').trim();
  if (!url || !/^https?:\/\//i.test(url)) {
    showToast('กรุณาวางลิงก์ Cloud Sync URL ที่ขึ้นต้นด้วย https://', 'warn');
    return;
  }
  CloudSync.setUrl(url);
  CloudSync.startAutoPoll();
  CloudSync.pullAll(false);
}

function disconnectCloudSyncFromUI() {
  if (!confirm('ยกเลิกการเชื่อมต่อ Cloud Sync บนอุปกรณ์นี้ใช่หรือไม่? (ข้อมูลในเครื่องยังคงอยู่)')) return;
  CloudSync.setUrl('');
  setSyncStatus('● โหมดเว็บพร้อมใช้งาน (Local)');
  showToast('ยกเลิกการเชื่อมต่อ Cloud Sync แล้ว', 'warn');
}

function copyCloudShareLink() {
  const inp = document.getElementById('cloudShareLinkInput');
  const text = inp ? inp.value : (typeof CloudSync !== 'undefined' ? CloudSync.getShareableLink() : window.location.href);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast('คัดลอกลิงก์สำหรับมือถือ/แท็บเล็ต/โน้ตบุ๊คแล้ว — ส่งทาง LINE ได้เลย!', 'success');
    }).catch(() => {
      if (inp) { inp.select(); document.execCommand('copy'); }
      showToast('คัดลอกลิงก์แล้ว!', 'success');
    });
  } else if (inp) {
    inp.select();
    document.execCommand('copy');
    showToast('คัดลอกลิงก์แล้ว!', 'success');
  }
}

function syncFromGoogleSheets() {
  if (!isGoogleAppsScript) {
    if (typeof CloudSync !== 'undefined' && CloudSync.isConfigured()) {
      CloudSync.pullAll(false);
    } else {
      showToast('ยังไม่ได้เชื่อมต่อลิงก์ Cloud Sync — วางลิงก์ Google Sheets Web App หรือ Firebase ในกล่องด้านบนเพื่อซิงค์ทุกอุปกรณ์ครับ', 'warn');
    }
    return;
  }
  setSyncStatus('⏳ กำลังดึงข้อมูลจาก Google Sheets...', true);
  google.script.run
    .withSuccessHandler(res => {
      db = {
        ATHLETES: res.ATHLETES || [],
        STAFF: res.STAFF || [],
        FITNESS: res.FITNESS || [],
        FITDAYS: res.FITDAYS || [],
        PSYCHOLOGY: res.PSYCHOLOGY || [],
        INJURIES: res.INJURIES || [],
        GYM_PM: res.GYM_PM || [],
        NUTRITION: res.NUTRITION || [],
        ACTIVITY_PHOTOS: res.ACTIVITY_PHOTOS || [],
        OFFICIAL_DOCS: res.OFFICIAL_DOCS || [],
        MONTHLY_REPORTS: res.MONTHLY_REPORTS || [],
        COMPETITIONS: res.COMPETITIONS || []
      };
      migrateLegacyRecords();
      saveLocal();
      renderAll();
      setSyncStatus('● ซิงค์ Google Sheets สำเร็จ');
      showToast('ซิงค์ข้อมูลจาก Google Sheets เรียบร้อยแล้ว', 'success');
    })
    .withFailureHandler(err => {
      setSyncStatus('⚠️ ซิงค์ล้มเหลว: ' + err.message, true);
    })
    .getAllDashboardData();
}

function seedSampleFromUI() {
  if (!confirm('เติมข้อมูลตัวอย่างใหม่ทั้งหมด (ข้อมูลปัจจุบันจะถูกแทนที่ด้วยข้อมูลตัวอย่าง)?')) return;
  seedSampleDataLocal();
  renderAll();
  loadSarabanTemplate('memo_monthly');
  if (isGoogleAppsScript) {
    google.script.run.seedInitialData();
  }
  showToast('เพิ่มข้อมูลตัวอย่างทดสอบเรียบร้อยแล้ว', 'success');
}

/* ================= INIT ================= */
window.addEventListener('DOMContentLoaded', () => {
  initRpeButtons();
  initDohFoodChips();
  setDefaultDateTimes();

  const curMonth = getTodayStr().slice(0, 7);
  if (document.getElementById('sarabanReportMonth')) document.getElementById('sarabanReportMonth').value = curMonth;
  if (document.getElementById('repMonthlyPicker')) document.getElementById('repMonthlyPicker').value = curMonth;

  loadLocalOrSeed();
  onAthleteSchoolChange();
  syncSkillOptionsBySchool('fitSchool', 'fitSport', 'fitGroupType', true);
  syncSkillOptionsBySchool('fdSchool', 'fdSport', 'fdGroupType', true);
  syncSkillOptionsBySchool('psySchool', 'psySport', 'psyGroupType', true);
  syncSkillOptionsBySchool('injSchool', 'injSport', 'injGroupType', true);
  syncSkillOptionsBySchool('qSchool', 'qSport', 'qGroupType', true);
  renderAll();
  const initProf = getEditorProfile();
  if (document.getElementById('repAuthor')) document.getElementById('repAuthor').value = initProf.name;
  if (document.getElementById('repAuthorRole')) document.getElementById('repAuthorRole').value = initProf.role;
  if (typeof applyMonthlyReportPeriod === 'function') applyMonthlyReportPeriod();
  if (typeof selectReportSchool === 'function') selectReportSchool('โรงเรียนอบจ.สงขลาพิทยานุสรณ์');
  loadSarabanTemplate('memo_monthly');
  updateEditorAuthUI();

  if (document.getElementById('adminPinInput')) {
    document.getElementById('adminPinInput').value = getActiveEditorPin();
  }
  const savedGemini = localStorage.getItem(GEMINI_KEY_STORAGE);
  if (savedGemini && document.getElementById('geminiKeyInput')) {
    document.getElementById('geminiKeyInput').value = savedGemini;
  }

  if (isGoogleAppsScript) {
    syncFromGoogleSheets();
  } else if (typeof CloudSync !== 'undefined') {
    const syncEl = document.getElementById('syncStatus');
    if (syncEl) {
      syncEl.style.cursor = 'pointer';
      syncEl.title = 'คลิกเพื่อซิงค์ข้อมูลข้ามทุกอุปกรณ์ หรือตั้งค่า Cloud Sync';
      syncEl.onclick = () => {
        if (CloudSync.isConfigured()) CloudSync.pullAll(false);
        else switchTab('admin');
      };
    }
    CloudSync.init();
    if (!CloudSync.isConfigured()) {
      setSyncStatus('● พร้อมใช้งานทุกอุปกรณ์ (ตั้งค่าซิงค์ Cloud ↗)');
    }
  } else {
    setSyncStatus('● โหมดเว็บพร้อมใช้งาน (Local)');
  }
});

window.addEventListener('resize', () => {
  if (currentTab === 'overview') drawAllCharts();
});
