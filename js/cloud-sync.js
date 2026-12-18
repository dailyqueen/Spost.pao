/**
 * =====================================================================
 * Multi-Device Real-Time Cloud Sync Engine (js/cloud-sync.js)
 * ซิงค์ฐานข้อมูลข้ามทุกอุปกรณ์ (โน้ตบุ๊ค / โทรศัพท์ / แท็บเล็ต) แบบเรียลไทม์
 * รองรับ:
 *   1) Google Sheets Apps Script Web App API (ฟรี ไม่จำกัด — gas/Code.gs)
 *   2) Firebase Realtime Database REST URL (*.firebaseio.com / *.firebasedatabase.app)
 *   3) ลิงก์แชร์เชื่อมต่ออัตโนมัติ (?sync=...) + QR Code + คิวออฟไลน์เมื่อเน็ตหลุด
 * =====================================================================
 */

const CloudSync = (() => {
  const URL_STORAGE_KEY = 'skp_cloud_sync_url_v1';
  const QUEUE_STORAGE_KEY = 'skp_cloud_sync_queue_v1';
  const LAST_SYNC_KEY = 'skp_cloud_last_sync_v1';
  const DEFAULT_CLOUD_URL = 'https://skp-sports-pao-default-rtdb.asia-southeast1.firebasedatabase.app'; // ฐานข้อมูลสาธารณะกลาง Firebase (Singapore) ซิงค์ทุกเครื่องอัตโนมัติ

  let pollTimer = null;
  let isSyncing = false;

  function detectProvider(url) {
    const u = String(url || '').trim();
    if (!u) return 'none';
    if (u.includes('script.google.com') || u.includes('script.googleusercontent.com')) return 'gas';
    if (u.includes('firebaseio.com') || u.includes('firebasedatabase.app')) return 'firebase';
    return 'custom';
  }

  function getUrl() {
    const saved = (localStorage.getItem(URL_STORAGE_KEY) || '').trim();
    return saved || DEFAULT_CLOUD_URL;
  }

  function setUrl(url) {
    const clean = String(url || '').trim();
    if (!clean) {
      localStorage.removeItem(URL_STORAGE_KEY);
    } else {
      localStorage.setItem(URL_STORAGE_KEY, clean);
    }
    updateCloudUI();
  }

  function isConfigured() {
    return Boolean(getUrl());
  }

  function getQueue() {
    try {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveQueue(q) {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(q || []));
    } catch (e) {
      console.warn('CloudSync queue save error:', e);
    }
  }

  function enqueueOp(op) {
    const q = getQueue();
    q.push({ ...op, queuedAt: Date.now() });
    saveQueue(q);
  }

  /** ตรวจสอบพารามิเตอร์ ?sync=... ใน URL เพื่อเชื่อมต่อฐานข้อมูลกลางอัตโนมัติเมื่อเปิดจากลิงก์แชร์/QR */
  function checkUrlParamAutoConnect() {
    try {
      const params = new URLSearchParams(window.location.search);
      const syncParam = params.get('sync');
      if (syncParam && /^https?:\/\//i.test(syncParam.trim())) {
        setUrl(syncParam.trim());
        // ลบ ?sync= ออกจากแถบที่อยู่เพื่อความสะอาด
        const cleanUrl = window.location.origin + window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
        if (typeof showToast === 'function') {
          showToast('☁️ เชื่อมต่อฐานข้อมูลกลางทุกอุปกรณ์อัตโนมัติแล้ว กำลังดึงข้อมูลล่าสุด...', 'success');
        }
        return true;
      }
    } catch (e) {}
    return false;
  }

  function getShareableLink() {
    const u = getUrl();
    const base = window.location.origin + window.location.pathname;
    if (!u) return base;
    return `${base}?sync=${encodeURIComponent(u)}`;
  }

  /** สร้าง Firebase endpoint ที่ถูกต้อง (.json) */
  function firebaseEndpoint(baseUrl) {
    const trimmed = baseUrl.replace(/\/+$/, '');
    if (trimmed.endsWith('.json')) return trimmed;
    return `${trimmed}/skp_sports_db_v4.json`;
  }

  /** ส่งคำสั่งเขียนขึ้น Cloud */
  async function sendPayload(payload) {
    const url = getUrl();
    if (!url) return false;
    const provider = detectProvider(url);

    if (provider === 'firebase') {
      const res = await fetch(firebaseEndpoint(url), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...db, _updatedAt: Date.now() })
      });
      if (!res.ok) throw new Error(`Firebase HTTP ${res.status}`);
      return true;
    }

    // Google Apps Script Web App API (ใช้ text/plain เพื่อหลีกเลี่ยง CORS preflight บนมือถือ/เบราว์เซอร์ทุกชนิด)
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`Cloud API HTTP ${res.status}`);
    const text = await res.text();
    try {
      const json = JSON.parse(text);
      if (json && json.status === 'error') throw new Error(json.message || 'Cloud error');
    } catch (parseErr) {
      if (parseErr.message && parseErr.message !== 'Unexpected token') {
        // กรณีตอบกลับไม่ใช่ JSON เช่น redirect page ให้เช็กว่า status 200
      }
    }
    return true;
  }

  /** ดึงข้อมูลทั้งหมดจาก Cloud มาอัปเดตหน้าจอ */
  async function pullAll(silent = false) {
    const url = getUrl();
    if (!url || isSyncing) return false;
    if (!navigator.onLine) {
      if (typeof setSyncStatus === 'function') setSyncStatus('📴 ออฟไลน์ (บันทึกในเครื่องรอซิงค์)', true);
      return false;
    }

    isSyncing = true;
    if (!silent && typeof setSyncStatus === 'function') {
      setSyncStatus('⏳ กำลังซิงค์ข้อมูลจาก Cloud...', true);
    }

    try {
      // ส่งคิวออฟไลน์ที่ค้างไว้ก่อนดึงข้อมูลล่าสุด
      await flushQueue();

      const provider = detectProvider(url);
      let remoteData = null;

      if (provider === 'firebase') {
        const res = await fetch(firebaseEndpoint(url), { cache: 'no-store' });
        if (!res.ok) throw new Error(`Firebase HTTP ${res.status}`);
        remoteData = await res.json();
      } else {
        const sep = url.includes('?') ? '&' : '?';
        const res = await fetch(`${url}${sep}action=getAll&_t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Cloud API HTTP ${res.status}`);
        const json = await res.json();
        remoteData = json && json.data ? json.data : json;
      }

      if (remoteData && typeof remoteData === 'object') {
        const keys = ['ATHLETES', 'STAFF', 'FITNESS', 'FITDAYS', 'PSYCHOLOGY', 'INJURIES', 'GYM_PM', 'NUTRITION', 'ACTIVITY_PHOTOS', 'OFFICIAL_DOCS', 'MONTHLY_REPORTS', 'COMPETITIONS'];
        // Firebase ไม่เก็บอาร์เรย์ว่างหรือบางครั้งแปลงเป็น Object จึงแปลงให้เป็น Array เสมอ
        keys.forEach(k => {
          if (remoteData[k] && !Array.isArray(remoteData[k]) && typeof remoteData[k] === 'object') {
            remoteData[k] = Object.values(remoteData[k]).filter(Boolean);
          }
        });
        const remoteTotal = keys.reduce((s, k) => s + (Array.isArray(remoteData[k]) ? remoteData[k].length : 0), 0);
        const localTotal = keys.reduce((s, k) => s + (Array.isArray(db[k]) ? db[k].length : 0), 0);

        // หาก Cloud ยังว่างเปล่า แต่ในเครื่องมีข้อมูลจริง (เช่น 403 นักเรียน) ให้ถาม/อัปโหลดขึ้น Cloud แทนที่จะทับให้ว่าง
        if (remoteTotal === 0 && localTotal > 0) {
          if (typeof setSyncStatus === 'function') setSyncStatus('☁️ Cloud ยังว่าง — กด "อัปโหลดข้อมูลทั้งหมดขึ้น Cloud"', true);
          isSyncing = false;
          updateCloudUI();
          return false;
        }

        keys.forEach(k => {
          db[k] = Array.isArray(remoteData[k]) ? remoteData[k] : [];
        });
        if (typeof migrateLegacyRecords === 'function') migrateLegacyRecords();
        if (typeof saveLocal === 'function') saveLocal();
        if (typeof renderAll === 'function') renderAll();
        localStorage.setItem(LAST_SYNC_KEY, new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        if (typeof setSyncStatus === 'function') {
          setSyncStatus(`☁️ ซิงค์ทุกอุปกรณ์แล้ว (${localStorage.getItem(LAST_SYNC_KEY)})`);
        }
        if (!silent && typeof showToast === 'function') {
          showToast('☁️ ซิงค์ข้อมูลล่าสุดจากฐานข้อมูลกลางทุกอุปกรณ์เรียบร้อยแล้ว', 'success');
        }
        updateCloudUI();
        return true;
      }
      return false;
    } catch (err) {
      if (!silent && typeof showToast === 'function') {
        showToast('ซิงค์ Cloud ไม่สำเร็จ: ' + err.message, 'warn');
      }
      if (typeof setSyncStatus === 'function') {
        setSyncStatus('⚠️ ซิงค์ Cloud ขัดข้อง (เก็บในเครื่องแล้ว)', true);
      }
      return false;
    } finally {
      isSyncing = false;
    }
  }

  /** ส่งรายการแก้ไขไปยัง Cloud (พร้อมคิวออฟไลน์อัตโนมัติ) */
  async function pushOp(op) {
    if (!isConfigured()) return false;
    if (!navigator.onLine) {
      enqueueOp(op);
      if (typeof setSyncStatus === 'function') setSyncStatus(`📴 บันทึกในเครื่อง (รอซิงค์ ${getQueue().length} รายการ)`, true);
      return false;
    }
    try {
      if (typeof setSyncStatus === 'function') setSyncStatus('⏳ กำลังซิงค์ขึ้น Cloud...', true);
      await sendPayload(op);
      localStorage.setItem(LAST_SYNC_KEY, new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      if (typeof setSyncStatus === 'function') {
        setSyncStatus(`☁️ ซิงค์ทุกอุปกรณ์แล้ว (${localStorage.getItem(LAST_SYNC_KEY)})`);
      }
      updateCloudUI();
      return true;
    } catch (err) {
      enqueueOp(op);
      if (typeof setSyncStatus === 'function') {
        setSyncStatus(`⚠️ รอซิงค์ใหม่ (${getQueue().length} รายการ)`, true);
      }
      return false;
    }
  }

  async function flushQueue() {
    const q = getQueue();
    if (!q.length || !isConfigured() || !navigator.onLine) return;
    const remaining = [];
    for (const op of q) {
      try {
        await sendPayload(op);
      } catch {
        remaining.push(op);
      }
    }
    saveQueue(remaining);
  }

  async function pushFullDatabaseNow() {
    if (!isConfigured()) {
      if (typeof showToast === 'function') showToast('กรุณาวางลิงก์ Cloud Sync URL ก่อนอัปโหลด', 'warn');
      return false;
    }
    try {
      if (typeof setSyncStatus === 'function') setSyncStatus('⏳ กำลังอัปโหลดข้อมูลทั้งหมดขึ้น Cloud...', true);
      await sendPayload({ action: 'restoreFullDatabase', db });
      localStorage.setItem(LAST_SYNC_KEY, new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      if (typeof setSyncStatus === 'function') {
        setSyncStatus(`☁️ อัปโหลดขึ้น Cloud แล้ว (${localStorage.getItem(LAST_SYNC_KEY)})`);
      }
      if (typeof showToast === 'function') {
        showToast('☁️ อัปโหลดข้อมูลทั้งหมด (รวมนักเรียน 403+ คน) ขึ้น Cloud สำเร็จ! ทุกอุปกรณ์เห็นข้อมูลตรงกันทันที', 'success');
      }
      updateCloudUI();
      return true;
    } catch (err) {
      if (typeof showToast === 'function') showToast('อัปโหลดขึ้น Cloud ไม่สำเร็จ: ' + err.message, 'error');
      return false;
    }
  }

  function isUserEditingNow() {
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable)) {
      return true;
    }
    if (document.querySelector('.modal.show')) return true;
    return false;
  }

  function startAutoPoll() {
    if (pollTimer) clearInterval(pollTimer);
    if (!isConfigured()) return;
    pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine && !isUserEditingNow()) {
        pullAll(true);
      }
    }, 10000);
  }

  function updateCloudUI() {
    const url = getUrl();
    const provider = detectProvider(url);
    const inp = document.getElementById('cloudSyncUrlInput');
    if (inp && document.activeElement !== inp) inp.value = url;

    const badge = document.getElementById('cloudSyncStatusBadge');
    if (badge) {
      if (url) {
        const provLabel = provider === 'firebase' ? 'Firebase Realtime DB' : 'Google Sheets Cloud API';
        const last = localStorage.getItem(LAST_SYNC_KEY) || 'พร้อมใช้งาน';
        badge.innerHTML = `<span class="badge badge-green">☁️ เชื่อมต่อ ${provLabel} แล้ว</span> <small style="color:var(--muted)">อัปเดตล่าสุด: ${last}</small>`;
      } else {
        badge.innerHTML = `<span class="badge badge-yellow">📱 โหมดเก็บข้อมูลในเครื่องนี้</span> <small style="color:var(--muted)">วางลิงก์ Cloud API ด้านล่างเพื่อซิงค์โน้ตบุ๊ค/มือถือ/แท็บเล็ตพร้อมกันทุกเครื่อง</small>`;
      }
    }

    const shareBox = document.getElementById('cloudShareBox');
    const shareInp = document.getElementById('cloudShareLinkInput');
    const qrImg = document.getElementById('cloudQrImg');
    const link = getShareableLink();
    if (shareBox) shareBox.style.display = 'block';
    if (shareInp) shareInp.value = link;
    if (qrImg) {
      const encoded = encodeURIComponent(link);
      qrImg.onerror = () => {
        if (!qrImg.dataset.fb1) {
          qrImg.dataset.fb1 = '1';
          qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encoded}`;
        } else {
          qrImg.style.display = 'none';
        }
      };
      qrImg.style.display = 'block';
      qrImg.src = `https://quickchart.io/qr?size=160&margin=1&text=${encoded}`;
    }
  }

  function init() {
    const autoConnected = checkUrlParamAutoConnect();
    updateCloudUI();

    window.addEventListener('online', () => {
      if (isConfigured()) pullAll(true);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isConfigured() && !isUserEditingNow()) {
        pullAll(true);
      }
    });

    if (isConfigured()) {
      startAutoPoll();
      pullAll(!autoConnected);
    }
  }

  return {
    getUrl,
    setUrl,
    isConfigured,
    getShareableLink,
    pullAll,
    pushOp,
    pushFullDatabaseNow,
    startAutoPoll,
    updateCloudUI,
    init
  };
})();
