import * as XLSX from 'xlsx';
import { FOOD_CATEGORIES, INDONESIAN_FOODS, MEAL_TIMES } from '../data/foods';
import { buildNutritionTips } from '../data/tips';
import { ADMIN_EMAIL } from '../firebase';
import type {
  CloudMealRecord,
  CloudUserProfile,
  CloudWeightRecord,
  DailyHydrationMap,
} from '../types';
import { getMacroTargets } from './storage';

/**
 * Generates and downloads a real multi-sheet Excel (.xlsx) workbook using SheetJS (xlsx).
 * Sheets included:
 * 1. Log_Kalori
 * 2. Log_Hidrasi
 * 3. Profil_Target
 * 4. Berat_Badan
 * 5. Ringkasan_Admin
 * 6. Referensi_Menu (157 Indonesian foods)
 */
export function downloadTakarXlsx(params: {
  users: CloudUserProfile[];
  meals: CloudMealRecord[];
  weights: CloudWeightRecord[];
  hydrationMap: DailyHydrationMap;
  activeUserName: string;
  activeUserEmail: string;
  includeLiveData: boolean;
}): string {
  const {
    users,
    meals,
    weights,
    hydrationMap,
    activeUserName,
    activeUserEmail,
    includeLiveData,
  } = params;

  const wb = XLSX.utils.book_new();

  // 1. Sheet Log_Kalori
  const logKaloriHeader = [
    'Entry_ID',
    'Timestamp',
    'Nama_User',
    'Email_User',
    'Tanggal',
    'Sesi_Makan',
    'Nama_Menu',
    'Kategori',
    'Porsi',
    'Kalori',
    'Protein',
    'Karbohidrat',
    'Lemak',
  ];
  const logKaloriRows = includeLiveData
    ? meals.map((m) => [
        m.id,
        m.loggedAt,
        m.userName,
        m.userEmail,
        m.dateKey,
        MEAL_TIMES.find((t) => t.id === m.mealTime)?.label ?? m.mealTime,
        m.name,
        FOOD_CATEGORIES.find((c) => c.id === m.category)?.label ?? m.category,
        `${m.multiplier}x (${m.portion})`,
        Math.round(m.calories),
        Number(m.protein.toFixed(1)),
        Number(m.carbs.toFixed(1)),
        Number(m.fat.toFixed(1)),
      ])
    : [];
  const wsKalori = XLSX.utils.aoa_to_sheet([logKaloriHeader, ...logKaloriRows]);
  wsKalori['!cols'] = [
    { wch: 20 },
    { wch: 24 },
    { wch: 18 },
    { wch: 26 },
    { wch: 12 },
    { wch: 14 },
    { wch: 26 },
    { wch: 18 },
    { wch: 20 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, wsKalori, 'Log_Kalori');

  // 2. Sheet Log_Hidrasi
  const logHidrasiHeader = [
    'Tanggal',
    'Nama_User',
    'Email_User',
    'Jumlah_Gelas',
    'Total_ml',
    'Diperbarui',
  ];
  const logHidrasiRows = includeLiveData
    ? Object.entries(hydrationMap)
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([dateKey, glasses]) => [
          dateKey,
          activeUserName,
          activeUserEmail,
          glasses,
          glasses * 250,
          new Date().toISOString(),
        ])
    : [];
  const wsHidrasi = XLSX.utils.aoa_to_sheet([logHidrasiHeader, ...logHidrasiRows]);
  wsHidrasi['!cols'] = [
    { wch: 14 },
    { wch: 20 },
    { wch: 26 },
    { wch: 14 },
    { wch: 12 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsHidrasi, 'Log_Hidrasi');

  // 3. Sheet Profil_Target
  const mealCountByUid = new Map<string, number>();
  for (const m of meals) {
    mealCountByUid.set(m.userId, (mealCountByUid.get(m.userId) ?? 0) + 1);
  }
  const profilHeader = [
    'UID',
    'Nama_Lengkap',
    'Email',
    'Role',
    'Target_Kalori',
    'Target_Karbo_g',
    'Target_Protein_g',
    'Target_Lemak_g',
    'Pengingat_Makan',
    'Total_Catatan',
    'Terakhir_Aktif',
  ];
  const profilRows = includeLiveData
    ? users.map((u) => {
        const macros = getMacroTargets(u.targetCalories);
        return [
          u.uid,
          u.displayName,
          u.email,
          u.role,
          u.targetCalories,
          macros.carbs,
          macros.protein,
          macros.fat,
          u.mealReminderEnabled ? 'Aktif' : 'Nonaktif',
          mealCountByUid.get(u.uid) ?? 0,
          u.updatedAt ?? '',
        ];
      })
    : [];
  const wsProfil = XLSX.utils.aoa_to_sheet([profilHeader, ...profilRows]);
  wsProfil['!cols'] = [
    { wch: 26 },
    { wch: 20 },
    { wch: 26 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 15 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProfil, 'Profil_Target');

  // 4. Sheet Berat_Badan
  const beratHeader = ['Tanggal', 'Nama_User', 'UID', 'Berat_Kg', 'Diperbarui'];
  const beratRows = includeLiveData
    ? weights.map((w) => [
        w.dateKey,
        w.userName,
        w.userId,
        Number(w.weightKg.toFixed(1)),
        w.updatedAt ?? '',
      ])
    : [];
  const wsBerat = XLSX.utils.aoa_to_sheet([beratHeader, ...beratRows]);
  wsBerat['!cols'] = [
    { wch: 14 },
    { wch: 20 },
    { wch: 26 },
    { wch: 12 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsBerat, 'Berat_Badan');

  // 5. Sheet Ringkasan_Admin (Formula-driven)
  const wsRingkasan = XLSX.utils.aoa_to_sheet([
    ['Metrik Ringkasan', 'Nilai', 'Keterangan'],
    [
      'Total Pengguna Terdaftar',
      { f: 'COUNTA(Profil_Target!A2:A10000)' },
      'Jumlah akun unik pada sheet Profil_Target',
    ],
    [
      'Total Catatan Kalori',
      { f: 'COUNTA(Log_Kalori!G2:G10000)' },
      'Jumlah seluruh item menu tercatat pada Log_Kalori',
    ],
    [
      'Total Kalori Masuk (kkal)',
      { f: 'SUM(Log_Kalori!J2:J10000)' },
      'Akumulasi kalori seluruh pengguna',
    ],
    [
      'Total Protein (g)',
      { f: 'SUM(Log_Kalori!K2:K10000)' },
      'Akumulasi gram protein',
    ],
    [
      'Total Karbohidrat (g)',
      { f: 'SUM(Log_Kalori!L2:L10000)' },
      'Akumulasi gram karbohidrat',
    ],
    [
      'Total Lemak (g)',
      { f: 'SUM(Log_Kalori!M2:M10000)' },
      'Akumulasi gram lemak',
    ],
  ]);
  wsRingkasan['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(wb, wsRingkasan, 'Ringkasan_Admin');

  // 6. Sheet Referensi_Menu (157 Indonesian Foods)
  const refHeader = [
    'ID_Menu',
    'Kategori',
    'Nama_Menu',
    'Porsi',
    'Kalori',
    'Protein',
    'Karbohidrat',
    'Lemak',
  ];
  const refRows = INDONESIAN_FOODS.map((f) => [
    f.id,
    FOOD_CATEGORIES.find((c) => c.id === f.category)?.label ?? f.category,
    f.name,
    f.portion,
    f.calories,
    f.protein,
    f.carbs,
    f.fat,
  ]);
  const wsRef = XLSX.utils.aoa_to_sheet([refHeader, ...refRows]);
  wsRef['!cols'] = [
    { wch: 22 },
    { wch: 20 },
    { wch: 28 },
    { wch: 22 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRef, 'Referensi_Menu');

  const filename = includeLiveData
    ? `Database_Takar_Kalori_${new Date().toISOString().slice(0, 10)}.xlsx`
    : 'Template_Database_Takar_Kalori.xlsx';

  XLSX.writeFile(wb, filename);
  return filename;
}

/**
 * Generates the complete Google Apps Script backend (Code.gs) with:
 * - Auto-detection of Google user session (`getCurrentGoogleUser`)
 * - Bidirectional user data hydration from Google Sheets (`getUserInitialData`)
 * - Strict SUPER ADMIN RBAC (`jimmyjuan0305@gmail.com`)
 * - Real-time sync webhook (`doPost` + `handleSyncEvent`) to `Log_Kalori`, `Log_Hidrasi`, `Profil_Target`, and `Berat_Badan`
 */
export function generateTakarCodeGs(): string {
  return `/**
 * =========================================================================
 * TAKAR — PELACAK KALORI HARIAN (Google Apps Script Backend - Code.gs)
 * REAL-TIME MULTI-DEVICE SYNC UNTUK SEMUA PENGGUNA & PERANGKAT
 * =========================================================================
 * CARA PASANG (WAJIB IKUTI AGAR SEMUA DEVICE & USER BISA SINKRON REAL-TIME):
 * 1. Buka Google Sheets database Anda (atau upload file .xlsx dari Tab 1 lalu
 *    File > Simpan sebagai Google Spreadsheet).
 * 2. Klik menu: Ekstensi > Apps Script.
 * 3. Hapus kode bawaan, tempel seluruh kode ini ke file "Code.gs".
 * 4. Buat file HTML baru bernama "Index" (Index.html), tempel seluruh kode dari Tab 3.
 * 5. Klik Terapkan (Deploy) > Deployment baru > pilih jenis "Aplikasi web":
 *    - Jalankan sebagai: Saya (${ADMIN_EMAIL})
 *    - Yang memiliki akses: Siapa saja  <-- WAJIB "Siapa saja" agar semua HP/Laptop & akun bisa sinkron real-time!
 * 6. Klik Terapkan, izinkan akses Spreadsheet, lalu bagikan tautan Web App (/exec) ke semua perangkat.
 *    (Opsional: tempel juga URL /exec ke modal Admin & Database untuk sinkron dari aplikasi web.)
 */

var SUPER_ADMIN_EMAIL = '${ADMIN_EMAIL}';
var SHEET_KALORI = 'Log_Kalori';
var SHEET_HIDRASI = 'Log_Hidrasi';
var SHEET_PROFIL = 'Profil_Target';
var SHEET_BERAT = 'Berat_Badan';

function doGet() {
  var template = HtmlService.createTemplateFromFile('Index');
  var detectedUser = null;
  try {
    detectedUser = getCurrentGoogleUser();
  } catch (e) {
    detectedUser = null;
  }
  template.initialUserJson = JSON.stringify(detectedUser);
  return template
    .evaluate()
    .setTitle('Takar — Pelacak Kalori Harian')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Mengambil Spreadsheet pusat (mendukung script terikat Sheet maupun standalone).
 * Karena Web App berjalan "Sebagai Saya", semua pengguna dari semua perangkat
 * otomatis membaca & menulis ke satu Spreadsheet terpadu ini.
 */
function getDatabaseSpreadsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) return ss;
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty('TAKAR_SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (e) {}
  }
  ss = SpreadsheetApp.create('Database Takar Kalori Harian');
  props.setProperty('TAKAR_SPREADSHEET_ID', ss.getId());
  return ss;
}

function normalizeEmail_(raw) {
  return String(raw || '').trim().toLowerCase();
}

function getRevKey_(email) {
  return 'takar_rev_' + normalizeEmail_(email);
}

function getUserRev_(email) {
  var norm = normalizeEmail_(email);
  if (!norm) return '';
  var key = getRevKey_(norm);
  try {
    var cached = CacheService.getScriptCache().get(key);
    if (cached) return cached;
  } catch (e) {}
  try {
    var propVal = PropertiesService.getScriptProperties().getProperty(key);
    if (propVal) {
      try { CacheService.getScriptCache().put(key, propVal, 21600); } catch (ce) {}
      return propVal;
    }
  } catch (pe) {}
  return 'v0';
}

function bumpUserRev_(email) {
  var norm = normalizeEmail_(email);
  if (!norm) return '';
  var key = getRevKey_(norm);
  var rev = String(Date.now()) + '-' + Math.floor(Math.random() * 10000);
  try { CacheService.getScriptCache().put(key, rev, 21600); } catch (e) {}
  try { PropertiesService.getScriptProperties().setProperty(key, rev); } catch (e) {}
  return rev;
}

/**
 * Deteksi otomatis sesi Google saat aplikasi dijalankan sebagai Web App GAS.
 * Juga mencocokkan nama lengkap dari sheet Profil_Target jika sudah pernah tersimpan.
 */
function getCurrentGoogleUser() {
  var email = normalizeEmail_(Session.getActiveUser().getEmail());
  if (!email) return null;
  var localName = email.split('@')[0].replace(/[._-]+/g, ' ');
  var formatted = localName.replace(/\\b\\w/g, function(c) { return c.toUpperCase(); });
  try {
    var ss = getDatabaseSpreadsheet_();
    var profSheet = ss.getSheetByName(SHEET_PROFIL);
    if (profSheet && profSheet.getLastRow() > 1) {
      var rows = profSheet.getDataRange().getValues();
      for (var i = 1; i < rows.length; i++) {
        if (normalizeEmail_(rows[i][2]) === email) {
          var savedName = String(rows[i][1] || '').trim();
          if (savedName) formatted = savedName;
          break;
        }
      }
    }
  } catch (e) {}
  return {
    email: email,
    name: formatted,
    firstName: formatted.split(' ')[0],
    photoURL: '',
    isAdmin: email === SUPER_ADMIN_EMAIL.toLowerCase()
  };
}

/**
 * Endpoint sinkronisasi real-time super cepat untuk SEMUA pengguna & SEMUA perangkat.
 * Menggunakan CacheService revision token agar polling tiap 5 detik ringan (<100ms)
 * dan langsung menarik data terbaru begitu perangkat lain menyimpan perubahan.
 */
function getUserSyncState(userEmail, lastKnownRev) {
  var email = normalizeEmail_(userEmail || Session.getActiveUser().getEmail());
  if (!email) {
    return {
      changed: false,
      rev: '',
      logs: {},
      hydration: {},
      weights: [],
      targetCalories: 2000,
      favorites: null,
      profileExists: false
    };
  }

  var currentRev = getUserRev_(email);
  if (lastKnownRev && String(lastKnownRev) === String(currentRev)) {
    return { changed: false, rev: currentRev };
  }

  var logs = {};
  var hydration = {};
  var weights = [];
  var targetCalories = 2000;
  var profileExists = false;

  // 1. Baca Log_Kalori
  var kaloriSheet = getOrCreateSheet_(SHEET_KALORI, [
    'Entry_ID', 'Timestamp', 'Nama_User', 'Email_User', 'Tanggal',
    'Sesi_Makan', 'Nama_Menu', 'Kategori', 'Porsi',
    'Kalori', 'Protein', 'Karbohidrat', 'Lemak'
  ]);
  var kData = kaloriSheet.getDataRange().getValues();
  for (var i = 1; i < kData.length; i++) {
    var row = kData[i];
    if (normalizeEmail_(row[3]) !== email) continue;
    var dk = formatDateCell_(row[4]);
    if (!dk) continue;
    var porsiStr = String(row[8] || '1x (1 porsi)');
    var multMatch = porsiStr.match(/^([0-9.]+)x\\s*\\((.*)\\)$/);
    var mult = multMatch ? Number(multMatch[1]) || 1 : 1;
    var portionText = multMatch ? multMatch[2] : porsiStr;
    if (!logs[dk]) logs[dk] = [];
    logs[dk].push({
      id: String(row[0] || ('gs-' + i)),
      loggedAt: String(row[1] || new Date().toISOString()),
      mealTime: mapMealLabelToId_(String(row[5] || '')),
      name: String(row[6] || ''),
      category: mapCatLabelToId_(String(row[7] || '')),
      portion: portionText,
      multiplier: mult,
      calories: Number(row[9] || 0),
      protein: Number(row[10] || 0),
      carbs: Number(row[11] || 0),
      fat: Number(row[12] || 0)
    });
  }

  // 2. Baca Log_Hidrasi
  var hidSheet = getOrCreateSheet_(SHEET_HIDRASI, [
    'Tanggal', 'Nama_User', 'Email_User', 'Jumlah_Gelas', 'Total_ml', 'Diperbarui'
  ]);
  var hData = hidSheet.getDataRange().getValues();
  for (var h = 1; h < hData.length; h++) {
    if (normalizeEmail_(hData[h][2]) !== email) continue;
    var hDate = formatDateCell_(hData[h][0]);
    if (hDate) hydration[hDate] = Number(hData[h][3] || 0);
  }

  // 3. Baca Profil_Target
  var profSheet = getOrCreateSheet_(SHEET_PROFIL, [
    'UID', 'Nama_Lengkap', 'Email', 'Role', 'Target_Kalori',
    'Target_Karbo_g', 'Target_Protein_g', 'Target_Lemak_g',
    'Pengingat_Makan', 'Total_Catatan', 'Terakhir_Aktif'
  ]);
  var pData = profSheet.getDataRange().getValues();
  for (var p = 1; p < pData.length; p++) {
    if (normalizeEmail_(pData[p][2]) === email) {
      profileExists = true;
      var val = Number(pData[p][4]);
      if (val >= 1200 && val <= 3500) targetCalories = val;
      break;
    }
  }

  // 4. Baca Berat_Badan
  var beratSheet = getOrCreateSheet_(SHEET_BERAT, [
    'Tanggal', 'Nama_User', 'UID', 'Berat_Kg', 'Diperbarui'
  ]);
  var bData = beratSheet.getDataRange().getValues();
  for (var b = 1; b < bData.length; b++) {
    if (normalizeEmail_(bData[b][2]) !== email) continue;
    var bDate = formatDateCell_(bData[b][0]);
    if (bDate) {
      weights.push({ dateKey: bDate, weightKg: Number(bData[b][3] || 0) });
    }
  }
  weights.sort(function(a, c) { return a.dateKey.localeCompare(c.dateKey); });

  // 5. Baca Favorit tersimpan per pengguna
  var favorites = null;
  try {
    var favRaw = PropertiesService.getScriptProperties().getProperty('takar_favs_' + email);
    if (favRaw) {
      var parsedFavs = JSON.parse(favRaw);
      if (Array.isArray(parsedFavs)) favorites = parsedFavs;
    }
  } catch (fe) {}

  return {
    changed: true,
    rev: currentRev,
    logs: logs,
    hydration: hydration,
    weights: weights,
    targetCalories: targetCalories,
    favorites: favorites,
    profileExists: profileExists
  };
}

/**
 * Alias kompatibilitas untuk pembacaan penuh awal.
 */
function getUserInitialData(userEmail) {
  return getUserSyncState(userEmail, '');
}

function formatDateCell_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]') {
    return Utilities.formatDate(val, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  return String(val).slice(0, 10);
}

function mapMealLabelToId_(label) {
  var s = label.toLowerCase();
  if (s.indexOf('sarapan') !== -1) return 'sarapan';
  if (s.indexOf('malam') !== -1) return 'malam';
  if (s.indexOf('camilan') !== -1) return 'camilan';
  return 'siang';
}

function mapCatLabelToId_(label) {
  var s = label.toLowerCase();
  if (s.indexOf('karbo') !== -1 || s.indexOf('nasi') !== -1) return 'karbo';
  if (s.indexOf('sayur') !== -1 || s.indexOf('kuah') !== -1) return 'sayur';
  if (s.indexOf('minum') !== -1 || s.indexOf('camilan') !== -1) return 'minuman';
  return 'lauk';
}

/**
 * Webhook HTTP POST untuk auto-sync real-time dari aplikasi web Takar.
 */
function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var result = handleSyncEvent(payload);
    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Router sinkronisasi terpadu dengan LockService agar penulisan bersamaan
 * dari banyak perangkat (HP/Laptop) tetap aman dan langsung terbaca real-time.
 */
function handleSyncEvent(payload) {
  if (!payload || !payload.action) return { ok: false, error: 'Payload tidak valid' };

  var lock = LockService.getScriptLock();
  lock.waitLock(12000);
  try {
    var userEmail = normalizeEmail_(payload.userEmail || Session.getActiveUser().getEmail());
    var rev = '';

    if (payload.action === 'upsert_meals') {
      var rows = payload.rows || [];
      var saved = appendMealRows_(rows);
      var touched = {};
      if (userEmail) touched[userEmail] = true;
      for (var i = 0; i < rows.length; i++) {
        var re = normalizeEmail_(rows[i].Email_User);
        if (re) touched[re] = true;
      }
      var keys = Object.keys(touched);
      for (var k = 0; k < keys.length; k++) rev = bumpUserRev_(keys[k]);
      return { ok: true, saved: saved, rev: rev };
    }
    if (payload.action === 'update_meal') {
      var upd = updateMealRow_(payload);
      var targetEmail = upd.email || userEmail;
      if (targetEmail) rev = bumpUserRev_(targetEmail);
      return { ok: true, updated: upd.updated, rev: rev };
    }
    if (payload.action === 'delete_meal') {
      var del = deleteMealRows_(payload.entryIds || []);
      var delEmails = del.emails || {};
      if (userEmail) delEmails[userEmail] = true;
      var dKeys = Object.keys(delEmails);
      for (var d = 0; d < dKeys.length; d++) rev = bumpUserRev_(dKeys[d]);
      return { ok: true, deleted: del.deleted, rev: rev };
    }
    if (payload.action === 'upsert_hydration') {
      var hOk = upsertHydrationRow_(payload);
      if (userEmail) rev = bumpUserRev_(userEmail);
      return { ok: true, saved: hOk, rev: rev };
    }
    if (payload.action === 'upsert_profile') {
      var pOk = upsertProfileRow_(payload);
      if (userEmail) rev = bumpUserRev_(userEmail);
      return { ok: true, saved: pOk, rev: rev };
    }
    if (payload.action === 'upsert_weight') {
      var wOk = upsertWeightRow_(payload);
      if (userEmail) rev = bumpUserRev_(userEmail);
      return { ok: true, saved: wOk, rev: rev };
    }
    if (payload.action === 'upsert_favorites') {
      if (userEmail && Array.isArray(payload.favorites)) {
        PropertiesService.getScriptProperties().setProperty(
          'takar_favs_' + userEmail,
          JSON.stringify(payload.favorites.slice(0, 60))
        );
        rev = bumpUserRev_(userEmail);
      }
      return { ok: true, saved: true, rev: rev };
    }
    return { ok: false, error: 'Action tidak dikenali: ' + payload.action };
  } finally {
    lock.releaseLock();
  }
}

function getOrCreateSheet_(name, headers) {
  var ss = getDatabaseSpreadsheet_();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length > 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    }
  }
  return sheet;
}

function appendMealRows_(rows) {
  if (!rows || rows.length === 0) return 0;
  var sheet = getOrCreateSheet_(SHEET_KALORI, [
    'Entry_ID', 'Timestamp', 'Nama_User', 'Email_User', 'Tanggal',
    'Sesi_Makan', 'Nama_Menu', 'Kategori', 'Porsi',
    'Kalori', 'Protein', 'Karbohidrat', 'Lemak'
  ]);
  // Deduplikasi Entry_ID agar retry jaringan tidak membuat baris ganda
  var existingIds = {};
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var idCol = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var idx = 0; idx < idCol.length; idx++) {
      if (idCol[idx][0]) existingIds[String(idCol[idx][0])] = true;
    }
  }
  var values = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var eid = String(r.Entry_ID || Utilities.getUuid());
    if (existingIds[eid]) continue;
    existingIds[eid] = true;
    values.push([
      eid,
      String(r.Timestamp || new Date().toISOString()),
      String(r.Nama_User || 'Pengguna'),
      normalizeEmail_(r.Email_User),
      String(r.Tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd')),
      String(r.Sesi_Makan || 'Makan Siang'),
      String(r.Nama_Menu || ''),
      String(r.Kategori || ''),
      String(r.Porsi || '1x'),
      Number(r.Kalori || 0),
      Number(r.Protein || 0),
      Number(r.Karbohidrat || 0),
      Number(r.Lemak || 0)
    ]);
  }
  if (values.length === 0) return 0;
  sheet.getRange(sheet.getLastRow() + 1, 1, values.length, 13).setValues(values);
  return values.length;
}

function updateMealRow_(payload) {
  var sheet = getOrCreateSheet_(SHEET_KALORI, []);
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(payload.entryId)) {
      if (payload.mealTimeLabel) sheet.getRange(i + 1, 6).setValue(payload.mealTimeLabel);
      if (payload.portionText) sheet.getRange(i + 1, 9).setValue(payload.portionText);
      if (typeof payload.calories === 'number') sheet.getRange(i + 1, 10).setValue(payload.calories);
      if (typeof payload.protein === 'number') sheet.getRange(i + 1, 11).setValue(payload.protein);
      if (typeof payload.carbs === 'number') sheet.getRange(i + 1, 12).setValue(payload.carbs);
      if (typeof payload.fat === 'number') sheet.getRange(i + 1, 13).setValue(payload.fat);
      return { updated: true, email: normalizeEmail_(data[i][3]) };
    }
  }
  return { updated: false, email: '' };
}

function deleteMealRows_(entryIds) {
  if (!entryIds || entryIds.length === 0) return { deleted: 0, emails: {} };
  var sheet = getOrCreateSheet_(SHEET_KALORI, []);
  var data = sheet.getDataRange().getValues();
  var idSet = {};
  for (var k = 0; k < entryIds.length; k++) idSet[String(entryIds[k])] = true;
  var deleted = 0;
  var emails = {};
  for (var i = data.length - 1; i >= 1; i--) {
    if (idSet[String(data[i][0])]) {
      var em = normalizeEmail_(data[i][3]);
      if (em) emails[em] = true;
      sheet.deleteRow(i + 1);
      deleted++;
    }
  }
  return { deleted: deleted, emails: emails };
}

function upsertHydrationRow_(p) {
  var sheet = getOrCreateSheet_(SHEET_HIDRASI, [
    'Tanggal', 'Nama_User', 'Email_User', 'Jumlah_Gelas', 'Total_ml', 'Diperbarui'
  ]);
  var email = normalizeEmail_(p.userEmail);
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (formatDateCell_(data[i][0]) === String(p.dateKey) && normalizeEmail_(data[i][2]) === email) {
      sheet.getRange(i + 1, 4).setValue(Number(p.glasses || 0));
      sheet.getRange(i + 1, 5).setValue(Number(p.ml || 0));
      sheet.getRange(i + 1, 6).setValue(String(p.timestamp || new Date().toISOString()));
      return true;
    }
  }
  sheet.appendRow([
    String(p.dateKey),
    String(p.userName || 'Pengguna'),
    email,
    Number(p.glasses || 0),
    Number(p.ml || 0),
    String(p.timestamp || new Date().toISOString())
  ]);
  return true;
}

function upsertWeightRow_(p) {
  var sheet = getOrCreateSheet_(SHEET_BERAT, [
    'Tanggal', 'Nama_User', 'UID', 'Berat_Kg', 'Diperbarui'
  ]);
  var email = normalizeEmail_(p.userEmail);
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (formatDateCell_(data[i][0]) === String(p.dateKey) && normalizeEmail_(data[i][2]) === email) {
      sheet.getRange(i + 1, 4).setValue(Number(p.weightKg || 0));
      sheet.getRange(i + 1, 5).setValue(String(p.timestamp || new Date().toISOString()));
      return true;
    }
  }
  sheet.appendRow([
    String(p.dateKey),
    String(p.userName || 'Pengguna'),
    email,
    Number(p.weightKg || 0),
    String(p.timestamp || new Date().toISOString())
  ]);
  return true;
}

function upsertProfileRow_(p) {
  var sheet = getOrCreateSheet_(SHEET_PROFIL, [
    'UID', 'Nama_Lengkap', 'Email', 'Role', 'Target_Kalori',
    'Target_Karbo_g', 'Target_Protein_g', 'Target_Lemak_g',
    'Pengingat_Makan', 'Total_Catatan', 'Terakhir_Aktif'
  ]);
  var email = normalizeEmail_(p.userEmail);
  var role = email === SUPER_ADMIN_EMAIL.toLowerCase() ? 'admin' : 'user';
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (email && normalizeEmail_(data[i][2]) === email) {
      sheet.getRange(i + 1, 2).setValue(String(p.userName || data[i][1]));
      sheet.getRange(i + 1, 5).setValue(Number(p.targetCalories || 2000));
      sheet.getRange(i + 1, 6).setValue(Number(p.targetCarbs || 250));
      sheet.getRange(i + 1, 7).setValue(Number(p.targetProtein || 125));
      sheet.getRange(i + 1, 8).setValue(Number(p.targetFat || 56));
      sheet.getRange(i + 1, 9).setValue(p.mealReminderEnabled ? 'Aktif' : 'Nonaktif');
      sheet.getRange(i + 1, 11).setValue(String(p.timestamp || new Date().toISOString()));
      return true;
    }
  }
  sheet.appendRow([
    email || String(p.userName || 'user'),
    String(p.userName || 'Pengguna'),
    email,
    role,
    Number(p.targetCalories || 2000),
    Number(p.targetCarbs || 250),
    Number(p.targetProtein || 125),
    Number(p.targetFat || 56),
    p.mealReminderEnabled ? 'Aktif' : 'Nonaktif',
    0,
    String(p.timestamp || new Date().toISOString())
  ]);
  return true;
}

/**
 * Validasi akses SUPER ADMIN ketat sebelum mengembalikan seluruh data terpadu.
 */
function getAdminUnifiedSnapshot(requestEmail) {
  var caller = normalizeEmail_(requestEmail || Session.getActiveUser().getEmail());
  if (caller !== SUPER_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Akses ditolak: hanya Super Admin (' + SUPER_ADMIN_EMAIL + ') yang diizinkan.');
  }
  var ss = getDatabaseSpreadsheet_();
  var kSheet = getOrCreateSheet_(SHEET_KALORI, []);
  var hSheet = getOrCreateSheet_(SHEET_HIDRASI, []);
  var pSheet = getOrCreateSheet_(SHEET_PROFIL, []);

  var kValues = kSheet.getDataRange().getValues();
  var recentMeals = [];
  for (var i = Math.max(1, kValues.length - 50); i < kValues.length; i++) {
    var r = kValues[i];
    if (!r[6]) continue;
    recentMeals.push({
      dateKey: formatDateCell_(r[4]),
      userName: String(r[2] || ''),
      userEmail: String(r[3] || ''),
      mealTime: String(r[5] || ''),
      name: String(r[6] || ''),
      portion: String(r[8] || ''),
      calories: Number(r[9] || 0),
      protein: Number(r[10] || 0),
      carbs: Number(r[11] || 0),
      fat: Number(r[12] || 0)
    });
  }
  recentMeals.reverse();

  return {
    spreadsheetUrl: ss.getUrl(),
    logKaloriCount: Math.max(0, kSheet.getLastRow() - 1),
    logHidrasiCount: Math.max(0, hSheet.getLastRow() - 1),
    profilCount: Math.max(0, pSheet.getLastRow() - 1),
    recentMeals: recentMeals
  };
}
`;
}

/**
 * Generates a full-parity standalone Index.html for Google Apps Script deployment
 * matching the exact Light iOS Glassmorphism layout, floating bottom pill navigation
 * (Hari Ini, Riwayat, +, Menu, Target), 7-day date strip, SVG calorie ring, animated
 * iOS hydration glass, Quick-Log Favorites, 7-day interactive macro donut chart,
 * 157 Indonesian foods catalog, TDEE calculator, Rakit Piringmu sheet, and Admin modal.
 */
export function generateTakarIndexHtml(): string {
  const compactFoods = JSON.stringify(
    INDONESIAN_FOODS.map((f) => ({
      id: f.id,
      n: f.name,
      c: f.category,
      p: f.portion,
      k: f.calories,
      pr: f.protein,
      kb: f.carbs,
      lm: f.fat,
    }))
  );

  const tipsJson = JSON.stringify(buildNutritionTips());
  const rawOrigin =
    typeof window !== 'undefined' && window.location && window.location.origin
      ? window.location.origin
      : 'https://ais-pre-nbufxwj526e7ldghdavahj-467146117197.asia-southeast1.run.app';
  // Always point to the public Shared App URL (ais-pre-*) so non-admin devices can also authenticate
  const authBridgeOrigin = rawOrigin.replace('://ais-dev-', '://ais-pre-');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>Takar — Pelacak Kalori Harian</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --ios-ease: cubic-bezier(0.32, 0.72, 0, 1);
      --font-sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif;
      --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
    }
    html, body {
      font-family: var(--font-sans);
      overflow-x: hidden;
      -webkit-tap-highlight-color: transparent;
      background-color: #f4f8fc;
      color: #1e293b;
      min-height: 100vh;
    }
    .font-mono-num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
    .mesh-canvas {
      position: fixed; inset: 0; z-index: 0; overflow: hidden;
      background: linear-gradient(135deg, #eef6ff 0%, #f4fbf8 48%, #fdf6f0 100%);
      pointer-events: none;
    }
    .mesh-orb { position: absolute; border-radius: 9999px; filter: blur(78px); opacity: 0.85; will-change: transform; }
    .mesh-orb-1 {
      width: 72vw; height: 72vw; max-width: 580px; max-height: 580px; top: -16%; left: -14%;
      background: radial-gradient(circle, rgba(125, 211, 252, 0.72) 0%, rgba(186, 230, 253, 0) 70%);
      animation: driftOne 18s ease-in-out infinite alternate;
    }
    .mesh-orb-2 {
      width: 70vw; height: 70vw; max-width: 600px; max-height: 600px; top: 12%; right: -20%;
      background: radial-gradient(circle, rgba(167, 243, 208, 0.78) 0%, rgba(167, 243, 208, 0) 72%);
      animation: driftTwo 22s ease-in-out infinite alternate;
    }
    .mesh-orb-3 {
      width: 74vw; height: 74vw; max-width: 620px; max-height: 620px; bottom: -18%; left: -10%;
      background: radial-gradient(circle, rgba(254, 215, 170, 0.78) 0%, rgba(254, 215, 170, 0) 72%);
      animation: driftThree 24s ease-in-out infinite alternate;
    }
    .mesh-orb-4 {
      width: 66vw; height: 66vw; max-width: 540px; max-height: 540px; bottom: 4%; right: -12%;
      background: radial-gradient(circle, rgba(221, 214, 254, 0.8) 0%, rgba(221, 214, 254, 0) 72%);
      animation: driftFour 20s ease-in-out infinite alternate;
    }
    @keyframes driftOne { 0% { transform: translate3d(0,0,0) scale(1); } 100% { transform: translate3d(9%,10%,0) scale(1.08); } }
    @keyframes driftTwo { 0% { transform: translate3d(0,0,0) scale(1); } 100% { transform: translate3d(-10%,9%,0) scale(1.1); } }
    @keyframes driftThree { 0% { transform: translate3d(0,0,0) scale(1); } 100% { transform: translate3d(10%,-8%,0) scale(1.07); } }
    @keyframes driftFour { 0% { transform: translate3d(0,0,0) scale(1); } 100% { transform: translate3d(-8%,-10%,0) scale(1.09); } }
    .ios-glass {
      background: rgba(255, 255, 255, 0.58);
      backdrop-filter: blur(28px) saturate(200%);
      -webkit-backdrop-filter: blur(28px) saturate(200%);
      border: 1px solid rgba(255, 255, 255, 0.82);
      box-shadow: 0 8px 32px rgba(31, 38, 135, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.92);
    }
    .ios-glass-strong {
      background: rgba(255, 255, 255, 0.75);
      backdrop-filter: blur(28px) saturate(200%);
      -webkit-backdrop-filter: blur(28px) saturate(200%);
      border: 1px solid rgba(255, 255, 255, 0.9);
      box-shadow: 0 12px 36px rgba(31, 38, 135, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.96);
    }
    .ios-glass-nav {
      background: rgba(255, 255, 255, 0.72);
      backdrop-filter: blur(28px) saturate(200%);
      -webkit-backdrop-filter: blur(28px) saturate(200%);
      border: 1px solid rgba(255, 255, 255, 0.88);
      box-shadow: 0 14px 36px rgba(31, 38, 135, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.96);
    }
    .ios-glass-input {
      background: rgba(255, 255, 255, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.9);
      box-shadow: 0 2px 10px rgba(31, 38, 135, 0.04), inset 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .no-scrollbar::-webkit-scrollbar { display: none; }
    .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
    input[type='range'].ios-slider {
      -webkit-appearance: none; appearance: none; width: 100%; height: 8px;
      border-radius: 9999px; background: rgba(15, 23, 42, 0.1); outline: none;
    }
    input[type='range'].ios-slider::-webkit-slider-thumb {
      -webkit-appearance: none; appearance: none; width: 26px; height: 26px; border-radius: 9999px;
      background: #ffffff; border: 2px solid #0ea5e9; box-shadow: 0 4px 14px rgba(14, 165, 233, 0.28); cursor: pointer;
    }
    @keyframes waterWaveSlow { 0% { transform: translate3d(0,0,0); } 100% { transform: translate3d(-50%,0,0); } }
    .water-wave-front { animation: waterWaveSlow 4.2s linear infinite; }
    .water-wave-back { animation: waterWaveSlow 6.4s linear infinite reverse; }
  </style>
</head>
<body>
  <div class="mesh-canvas" aria-hidden="true">
    <div class="mesh-orb mesh-orb-1"></div>
    <div class="mesh-orb mesh-orb-2"></div>
    <div class="mesh-orb mesh-orb-3"></div>
    <div class="mesh-orb mesh-orb-4"></div>
  </div>
  <div id="app" class="relative z-10 min-h-screen"></div>
  <script id="gas-init-user" type="application/json"><?!= initialUserJson ?><` + `/script>

  <script>
    var SUPER_ADMIN = '${ADMIN_EMAIL}';
    var AUTH_BRIDGE_ORIGIN = '${authBridgeOrigin}';
    var BASE_FOODS = ${compactFoods};
    var TIPS = ${tipsJson};
    var SERVER_GOOGLE_USER = (function() {
      try {
        var el = document.getElementById('gas-init-user');
        var raw = el ? (el.textContent || '').trim() : '';
        if (!raw || raw.indexOf('<?') !== -1) return null;
        var parsed = JSON.parse(raw);
        return parsed && parsed.email ? parsed : null;
      } catch (e) {
        return null;
      }
    })();
    var CATEGORIES = [
      { id: 'karbo', label: 'Karbohidrat / Nasi', short: 'Karbo' },
      { id: 'lauk', label: 'Lauk Pauk', short: 'Lauk' },
      { id: 'sayur', label: 'Sayur & Kuah', short: 'Sayur' },
      { id: 'minuman', label: 'Minuman & Camilan', short: 'Minuman' }
    ];
    var MEALS = [
      { id: 'sarapan', label: 'Sarapan', short: 'Sarapan', time: '06:00 - 10:00' },
      { id: 'siang', label: 'Makan Siang', short: 'Siang', time: '11:00 - 15:00' },
      { id: 'malam', label: 'Makan Malam', short: 'Malam', time: '17:00 - 21:00' },
      { id: 'camilan', label: 'Camilan', short: 'Camilan', time: 'Sepanjang hari' }
    ];
    var DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    var MON_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    var PORTIONS = [0.5, 1, 1.5, 2];

    function dateKeyOf(d) {
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function todayKey() { return dateKeyOf(new Date()); }
    function lastNDays(n) {
      var res = [];
      var now = new Date();
      for (var i = n - 1; i >= 0; i--) {
        var d = new Date(now);
        d.setDate(now.getDate() - i);
        res.push(dateKeyOf(d));
      }
      return res;
    }
    function defaultMealByHour() {
      var h = new Date().getHours();
      if (h < 10) return 'sarapan';
      if (h < 15) return 'siang';
      if (h < 21) return 'malam';
      return 'camilan';
    }
    function fmtDateLabel(dk) {
      var parts = dk.split('-').map(Number);
      var d = new Date(parts[0], parts[1] - 1, parts[2]);
      if (dk === todayKey()) return 'Hari Ini, ' + parts[2] + ' ' + MON_SHORT[parts[1] - 1];
      return DAY_SHORT[d.getDay()] + ', ' + parts[2] + ' ' + MON_SHORT[parts[1] - 1];
    }
    function fmtId(n) { return Math.round(n).toLocaleString('id-ID'); }
    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function loadJson(k, fallback) {
      try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
    }
    function saveJson(k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    }

    var DEFAULT_FAVS = ['nasi-putih-1', 'ayam-bakar', 'telur-rebus', 'tempe-goreng', 'sayur-sop', 'air-putih'];
    var DEFAULT_TDEE = { gender: 'male', age: 26, weightKg: 65, heightCm: 170, activity: 1.55, goal: 'maintain' };

    function uKey(email, suffix) {
      var id = String(email || 'anon').trim().toLowerCase();
      return 'takar_gs_v3_' + id + '_' + suffix;
    }

    var initialSavedSession = loadJson('takar_gs_session_v2', null) || loadJson('takar_gs_session', null);
    var signedOutThisTab = false;
    try { signedOutThisTab = sessionStorage.getItem('takar_gs_signed_out') === '1'; } catch (e) {}
    var autoInitialUser = (!signedOutThisTab && SERVER_GOOGLE_USER && SERVER_GOOGLE_USER.email)
      ? SERVER_GOOGLE_USER
      : initialSavedSession;
    var initEmail = autoInitialUser && autoInitialUser.email ? autoInitialUser.email : '';

    var state = {
      user: autoInitialUser,
      detectedGasUser: SERVER_GOOGLE_USER,
      savedGoogleAccounts: loadJson('takar_gs_saved_google_v2', []),
      detectingGas: Boolean(!autoInitialUser && typeof google !== 'undefined' && google.script && google.script.run),
      authBusy: false,
      authError: '',
      tab: 'dashboard',
      selectedDate: todayKey(),
      target: initEmail ? Number(localStorage.getItem(uKey(initEmail, 'target')) || 2000) : 2000,
      logs: initEmail ? loadJson(uKey(initEmail, 'logs'), {}) : {},
      hydration: initEmail ? loadJson(uKey(initEmail, 'water'), {}) : {},
      weights: initEmail ? loadJson(uKey(initEmail, 'weights'), []) : [],
      customFoods: initEmail ? loadJson(uKey(initEmail, 'custom_foods'), []) : [],
      favorites: initEmail ? loadJson(uKey(initEmail, 'favs'), DEFAULT_FAVS.slice()) : DEFAULT_FAVS.slice(),
      tdee: initEmail ? loadJson(uKey(initEmail, 'tdee'), Object.assign({}, DEFAULT_TDEE)) : Object.assign({}, DEFAULT_TDEE),
      lastSyncRev: '',
      syncingNow: false,
      tipIndex: Math.floor(Math.random() * Math.max(1, TIPS.length)),
      favMeal: defaultMealByHour(),
      catMeal: defaultMealByHour(),
      catFilter: 'karbo',
      catSearch: '',
      pickerOpen: false,
      pickerMeal: defaultMealByHour(),
      pickerCat: 'karbo',
      pickerSearch: '',
      pickerCustomOpen: false,
      staged: {},
      detailId: null,
      historyMacroHover: 'carbs',
      adminOpen: false,
      adminLoading: false,
      adminSnapshot: null,
      toast: null,
      toastTimer: null,
      weightInput: ''
    };

    var syncQueue = [];
    var isFlushingQueue = false;
    var isPullingSync = false;
    var syncPollTimer = null;

    function loadUserLocalState(email) {
      state.target = Number(localStorage.getItem(uKey(email, 'target')) || 2000);
      state.logs = loadJson(uKey(email, 'logs'), {});
      state.hydration = loadJson(uKey(email, 'water'), {});
      state.weights = loadJson(uKey(email, 'weights'), []);
      state.customFoods = loadJson(uKey(email, 'custom_foods'), []);
      state.favorites = loadJson(uKey(email, 'favs'), DEFAULT_FAVS.slice());
      state.tdee = loadJson(uKey(email, 'tdee'), Object.assign({}, DEFAULT_TDEE));
      state.lastSyncRev = '';
    }

    function allFoods() { return state.customFoods.concat(BASE_FOODS); }
    function isSuperAdmin() {
      return Boolean(state.user && state.user.email && state.user.email.toLowerCase() === SUPER_ADMIN.toLowerCase());
    }
    function totalsOf(entries) {
      return (entries || []).reduce(function(a, b) {
        return { cal: a.cal + (b.calories || 0), pr: a.pr + (b.protein || 0), kb: a.kb + (b.carbs || 0), lm: a.lm + (b.fat || 0) };
      }, { cal: 0, pr: 0, kb: 0, lm: 0 });
    }
    function macroTargets(t) {
      return { carbs: Math.round((t * 0.5) / 4), protein: Math.round((t * 0.25) / 4), fat: Math.round((t * 0.25) / 9) };
    }
    function notify(msg, undo) {
      if (state.toastTimer) clearTimeout(state.toastTimer);
      state.toast = { message: msg, undo: undo || null };
      render();
      state.toastTimer = setTimeout(function() { state.toast = null; render(); }, 3400);
    }
    function persistAll() {
      if (!state.user || !state.user.email) return;
      var em = state.user.email;
      saveJson(uKey(em, 'logs'), state.logs);
      saveJson(uKey(em, 'water'), state.hydration);
      saveJson(uKey(em, 'weights'), state.weights);
      saveJson(uKey(em, 'custom_foods'), state.customFoods);
      saveJson(uKey(em, 'favs'), state.favorites);
      saveJson(uKey(em, 'tdee'), state.tdee);
      try { localStorage.setItem(uKey(em, 'target'), String(state.target)); } catch (e) {}
    }

    function safeRenderKeepFocus() {
      var active = document.activeElement;
      if (active && active.id && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
        renderPreserveFocus(active.id);
      } else {
        render();
      }
    }

    function flushSyncQueue() {
      if (isFlushingQueue || syncQueue.length === 0) return;
      if (typeof google === 'undefined' || !google.script || !google.script.run) return;
      isFlushingQueue = true;
      var item = syncQueue[0];
      google.script.run
        .withSuccessHandler(function(res) {
          syncQueue.shift();
          isFlushingQueue = false;
          if (res && res.rev && state.user && item.userEmail && item.userEmail.toLowerCase() === state.user.email.toLowerCase()) {
            state.lastSyncRev = res.rev;
          }
          if (syncQueue.length > 0) flushSyncQueue();
        })
        .withFailureHandler(function() {
          isFlushingQueue = false;
          item._retries = (item._retries || 0) + 1;
          if (item._retries >= 5) {
            syncQueue.shift();
          }
          setTimeout(flushSyncQueue, 3500);
        })
        .handleSyncEvent(item);
    }

    function sendGas(payload) {
      if (!payload) return;
      if (typeof google !== 'undefined' && google.script && google.script.run) {
        syncQueue.push(payload);
        flushSyncQueue();
      }
    }

    function pullRealtimeSync(forceFull, showToast) {
      if (!state.user || !state.user.email) return;
      if (typeof google === 'undefined' || !google.script || !google.script.run) return;
      if (isPullingSync || isFlushingQueue || syncQueue.length > 0) return;

      var reqEmail = state.user.email;
      isPullingSync = true;
      if (showToast) { state.syncingNow = true; render(); }

      google.script.run
        .withSuccessHandler(function(data) {
          isPullingSync = false;
          state.syncingNow = false;
          if (!state.user || state.user.email.toLowerCase() !== reqEmail.toLowerCase()) return;
          if (isFlushingQueue || syncQueue.length > 0) return;
          if (!data) { if (showToast) render(); return; }

          if (data.rev) state.lastSyncRev = data.rev;
          if (data.changed) {
            state.logs = data.logs || {};
            state.hydration = data.hydration || {};
            state.weights = data.weights || [];
            if (data.targetCalories) state.target = data.targetCalories;
            if (Array.isArray(data.favorites)) state.favorites = data.favorites;
            if (data.profileExists === false) syncProfile();
            persistAll();
            safeRenderKeepFocus();
          } else if (showToast) {
            render();
          }
          if (showToast) notify('Data tersinkron dengan semua perangkat');
        })
        .withFailureHandler(function() {
          isPullingSync = false;
          state.syncingNow = false;
          if (showToast) render();
        })
        .getUserSyncState(reqEmail, forceFull ? '' : state.lastSyncRev);
    }

    function startRealtimePolling() {
      if (syncPollTimer) clearInterval(syncPollTimer);
      syncPollTimer = setInterval(function() {
        if (document.visibilityState === 'visible' && state.user && state.user.email) {
          pullRealtimeSync(false, false);
        }
      }, 5000);
    }

    document.addEventListener('visibilitychange', function() {
      if (document.visibilityState === 'visible' && state.user && state.user.email) {
        flushSyncQueue();
        pullRealtimeSync(false, false);
      }
    });
    window.addEventListener('focus', function() {
      if (state.user && state.user.email) {
        flushSyncQueue();
        pullRealtimeSync(false, false);
      }
    });
    window.addEventListener('online', function() {
      if (state.user && state.user.email) {
        flushSyncQueue();
        pullRealtimeSync(false, false);
      }
    });

    function rememberGoogleAccount(info) {
      if (!info || !info.email || info.email.indexOf('@takar.local') !== -1) return;
      var list = (state.savedGoogleAccounts || []).filter(function(a) {
        return a.email && a.email.indexOf('@takar.local') === -1 && a.email.toLowerCase() !== info.email.toLowerCase();
      });
      list.unshift({
        email: info.email,
        name: info.name || info.email.split('@')[0],
        firstName: info.firstName || (info.name || info.email.split('@')[0]).split(/\\s+/)[0],
        photoURL: info.photoURL || '',
        isAdmin: info.email.toLowerCase() === SUPER_ADMIN.toLowerCase()
      });
      state.savedGoogleAccounts = list.slice(0, 5);
      saveJson('takar_gs_saved_google_v2', state.savedGoogleAccounts);
    }

    function completeGoogleSignIn(info) {
      if (!info || !info.email) return;
      var normalized = {
        email: String(info.email).trim().toLowerCase(),
        name: info.name || info.email.split('@')[0],
        firstName: info.firstName || (info.name || info.email.split('@')[0]).split(/\\s+/)[0],
        photoURL: info.photoURL || '',
        isAdmin: String(info.email).trim().toLowerCase() === SUPER_ADMIN.toLowerCase()
      };
      state.user = normalized;
      state.authBusy = false;
      state.authError = '';
      state.detectingGas = false;
      loadUserLocalState(normalized.email);
      try { sessionStorage.removeItem('takar_gs_signed_out'); } catch (e) {}
      saveJson('takar_gs_session_v2', normalized);
      rememberGoogleAccount(normalized);
      render();
      pullRealtimeSync(true, false);
      startRealtimePolling();
    }

    // Receive real 1-click Google Account selection from popup bridge
    window.addEventListener('message', function(ev) {
      if (!ev || !ev.data || ev.data.type !== 'TAKAR_GAS_AUTH' || !ev.data.user) return;
      completeGoogleSignIn(ev.data.user);
    });

    // Auto-detect active Google user session in Google Apps Script
    if (state.user && state.user.email) {
      rememberGoogleAccount(state.user);
      saveJson('takar_gs_session_v2', state.user);
      pullRealtimeSync(true, false);
      startRealtimePolling();
    } else if (typeof google !== 'undefined' && google.script && google.script.run) {
      var detectTimeout = setTimeout(function() {
        if (state.detectingGas) { state.detectingGas = false; render(); }
      }, 2500);
      google.script.run
        .withSuccessHandler(function(info) {
          clearTimeout(detectTimeout);
          state.detectingGas = false;
          if (info && info.email) {
            state.detectedGasUser = info;
            if (!signedOutThisTab) {
              completeGoogleSignIn(info);
              return;
            }
          }
          render();
        })
        .withFailureHandler(function() {
          clearTimeout(detectTimeout);
          state.detectingGas = false;
          render();
        })
        .getCurrentGoogleUser();
    }

    function startGoogleOneClickLogin(forcePicker) {
      state.authError = '';
      if (!forcePicker && state.detectedGasUser && state.detectedGasUser.email) {
        completeGoogleSignIn(state.detectedGasUser);
        return;
      }
      state.authBusy = true;
      render();
      var popupUrl = AUTH_BRIDGE_ORIGIN + '/?gas_auth=1';
      var w = 460, h = 620;
      var left = Math.max(0, Math.round((window.screen.width - w) / 2));
      var top = Math.max(0, Math.round((window.screen.height - h) / 2));
      var popup = window.open(popupUrl, 'takar_google_auth', 'width=' + w + ',height=' + h + ',left=' + left + ',top=' + top + ',resizable=yes,scrollbars=yes');
      if (!popup) {
        state.authBusy = false;
        state.authError = 'Popup diblokir browser. Izinkan popup untuk situs ini lalu klik tombol Masuk dengan Google lagi.';
        render();
        return;
      }
      var pollTimer = setInterval(function() {
        if (popup.closed) {
          clearInterval(pollTimer);
          if (!state.user && state.authBusy) {
            state.authBusy = false;
            render();
          }
        }
      }, 500);
    }

    var ALLOWED_LOCAL_USERS = [
      { id: 'jimmy', name: 'Jimmy', firstName: 'Jimmy', email: 'jimmy@takar.local' },
      { id: 'shinta', name: 'Shinta', firstName: 'Shinta', email: 'shinta@takar.local' },
      { id: 'kiya', name: 'Kiya', firstName: 'Kiya', email: 'kiya@takar.local' }
    ];
    var REQUIRED_LOCAL_PIN = '000888';

    function manualPinLoginSubmit(e) {
      e.preventDefault();
      var nameVal = (document.getElementById('inp-manual-name').value || '').trim();
      var pinVal = (document.getElementById('inp-manual-pin').value || '').trim();
      var matched = ALLOWED_LOCAL_USERS.find(function(u) { return u.name.toLowerCase() === nameVal.toLowerCase(); });
      if (!matched || pinVal !== REQUIRED_LOCAL_PIN) {
        state.authError = 'Nama pengguna atau PIN salah.';
        render();
        return;
      }
      completeGoogleSignIn({ email: matched.email, name: matched.name, firstName: matched.firstName, photoURL: '', isAdmin: false });
    }

    function quickTapSavedGoogle(email) {
      var acc = (state.savedGoogleAccounts || []).find(function(a) { return a.email === email; });
      if (acc) completeGoogleSignIn(acc);
    }

    function logoutUser() {
      if (syncPollTimer) { clearInterval(syncPollTimer); syncPollTimer = null; }
      state.user = null;
      state.logs = {};
      state.hydration = {};
      state.weights = [];
      state.lastSyncRev = '';
      state.adminOpen = false;
      state.authBusy = false;
      state.authError = '';
      try { sessionStorage.setItem('takar_gs_signed_out', '1'); } catch (e) {}
      localStorage.removeItem('takar_gs_session_v2');
      localStorage.removeItem('takar_gs_session');
      render();
    }
    function syncProfile() {
      if (!state.user) return;
      var m = macroTargets(state.target);
      sendGas({
        action: 'upsert_profile', sheet: 'Profil_Target', timestamp: new Date().toISOString(),
        userEmail: state.user.email || '', userName: state.user.name,
        targetCalories: state.target, targetCarbs: m.carbs, targetProtein: m.protein, targetFat: m.fat,
        mealReminderEnabled: true
      });
    }
    function makeEntry(food, mult, meal) {
      return {
        id: 'log-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        foodId: food.id, name: food.n, category: food.c, portion: food.p, multiplier: mult,
        calories: Number((food.k * mult).toFixed(1)),
        protein: Number((food.pr * mult).toFixed(1)),
        carbs: Number((food.kb * mult).toFixed(1)),
        fat: Number((food.lm * mult).toFixed(1)),
        mealTime: meal, loggedAt: new Date().toISOString()
      };
    }
    function addEntries(entries, dateKey) {
      if (!state.user || !entries.length) return;
      if (!state.logs[dateKey]) state.logs[dateKey] = [];
      state.logs[dateKey] = state.logs[dateKey].concat(entries);
      persistAll();
      var rows = entries.map(function(en) {
        var mObj = MEALS.find(function(x) { return x.id === en.mealTime; });
        var cObj = CATEGORIES.find(function(x) { return x.id === en.category; });
        return {
          Entry_ID: en.id, Timestamp: en.loggedAt, Nama_User: state.user.name, Email_User: state.user.email || '',
          Tanggal: dateKey, Sesi_Makan: mObj ? mObj.label : en.mealTime, Nama_Menu: en.name,
          Kategori: cObj ? cObj.label : en.category, Porsi: en.multiplier + 'x (' + en.portion + ')',
          Kalori: Math.round(en.calories), Protein: en.protein, Karbohidrat: en.carbs, Lemak: en.fat
        };
      });
      sendGas({ action: 'upsert_meals', sheet: 'Log_Kalori', userEmail: state.user.email || '', userName: state.user.name, rows: rows });
    }
    function quickAddFood(foodId, meal) {
      var f = allFoods().find(function(x) { return x.id === foodId; });
      if (!f) return;
      var entry = makeEntry(f, 1, meal);
      addEntries([entry], state.selectedDate);
      if (f.id === 'air-putih') changeHydration(1, true);
      notify(f.n + ' tersimpan (+' + f.k + ' kkal)');
    }
    function deleteEntry(id) {
      var arr = state.logs[state.selectedDate] || [];
      var found = arr.find(function(x) { return x.id === id; });
      if (!found) return;
      state.logs[state.selectedDate] = arr.filter(function(x) { return x.id !== id; });
      if (state.detailId === id) state.detailId = null;
      persistAll();
      sendGas({ action: 'delete_meal', sheet: 'Log_Kalori', entryIds: [id], userEmail: state.user.email || '' });
      notify(found.name + ' dihapus', { dateKey: state.selectedDate, entry: found });
    }
    function undoDelete() {
      if (!state.toast || !state.toast.undo) return;
      var u = state.toast.undo;
      addEntries([u.entry], u.dateKey);
      state.toast = null;
      render();
    }
    function updateEntryMult(id, mult) {
      var arr = state.logs[state.selectedDate] || [];
      var updated = null;
      state.logs[state.selectedDate] = arr.map(function(en) {
        if (en.id !== id) return en;
        var base = allFoods().find(function(f) { return f.id === en.foodId; });
        var bK = base ? base.k : en.calories / (en.multiplier || 1);
        var bP = base ? base.pr : en.protein / (en.multiplier || 1);
        var bC = base ? base.kb : en.carbs / (en.multiplier || 1);
        var bF = base ? base.lm : en.fat / (en.multiplier || 1);
        updated = Object.assign({}, en, {
          multiplier: mult,
          calories: Number((bK * mult).toFixed(1)),
          protein: Number((bP * mult).toFixed(1)),
          carbs: Number((bC * mult).toFixed(1)),
          fat: Number((bF * mult).toFixed(1))
        });
        return updated;
      });
      persistAll();
      if (updated) {
        var mObj = MEALS.find(function(x) { return x.id === updated.mealTime; });
        sendGas({
          action: 'update_meal', sheet: 'Log_Kalori', entryId: id,
          userEmail: state.user ? state.user.email : '',
          mealTimeLabel: mObj ? mObj.label : updated.mealTime,
          portionText: updated.multiplier + 'x (' + updated.portion + ')',
          calories: Math.round(updated.calories), protein: updated.protein, carbs: updated.carbs, fat: updated.fat
        });
      }
      render();
    }
    function updateEntryMeal(id, meal) {
      var arr = state.logs[state.selectedDate] || [];
      var updated = null;
      state.logs[state.selectedDate] = arr.map(function(en) {
        if (en.id !== id) return en;
        updated = Object.assign({}, en, { mealTime: meal });
        return updated;
      });
      persistAll();
      if (updated) {
        var mObj = MEALS.find(function(x) { return x.id === meal; });
        sendGas({ action: 'update_meal', sheet: 'Log_Kalori', entryId: id, userEmail: state.user ? state.user.email : '', mealTimeLabel: mObj ? mObj.label : meal });
      }
      render();
    }
    function changeHydration(delta, silent) {
      var curr = state.hydration[state.selectedDate] || 0;
      var next = Math.max(0, Math.min(16, curr + delta));
      state.hydration[state.selectedDate] = next;
      persistAll();
      if (state.user) {
        sendGas({
          action: 'upsert_hydration', sheet: 'Log_Hidrasi', timestamp: new Date().toISOString(),
          userEmail: state.user.email || '', userName: state.user.name,
          dateKey: state.selectedDate, glasses: next, ml: next * 250
        });
      }
      if (!silent) render();
    }
    function setHydrationDirect(val) {
      var curr = state.hydration[state.selectedDate] || 0;
      changeHydration(val - curr, false);
    }
    function toggleFav(foodId) {
      var idx = state.favorites.indexOf(foodId);
      if (idx !== -1) state.favorites.splice(idx, 1);
      else state.favorites.unshift(foodId);
      persistAll();
      if (state.user && state.user.email) {
        sendGas({ action: 'upsert_favorites', userEmail: state.user.email, favorites: state.favorites });
      }
      render();
    }
    function openPicker(meal) {
      state.pickerMeal = meal || defaultMealByHour();
      state.pickerOpen = true;
      state.pickerCustomOpen = false;
      state.pickerSearch = '';
      render();
    }
    function toggleStaged(foodId) {
      var f = allFoods().find(function(x) { return x.id === foodId; });
      if (!f) return;
      if (state.staged[foodId]) delete state.staged[foodId];
      else state.staged[foodId] = { food: f, mult: 1 };
      render();
    }
    function setStagedMult(foodId, m) {
      if (state.staged[foodId]) { state.staged[foodId].mult = m; render(); }
    }
    function saveStagedPlate() {
      var items = Object.values(state.staged);
      if (!items.length) return;
      var entries = items.map(function(it) { return makeEntry(it.food, it.mult, state.pickerMeal); });
      var kcal = entries.reduce(function(s, e) { return s + e.calories; }, 0);
      addEntries(entries, state.selectedDate);
      state.staged = {};
      state.pickerOpen = false;
      notify(entries.length + ' item tersimpan (+' + fmtId(kcal) + ' kkal)');
    }
    function createCustomFood(e) {
      e.preventDefault();
      var name = (document.getElementById('cf-name').value || '').trim();
      var cat = document.getElementById('cf-cat').value || 'lauk';
      var por = (document.getElementById('cf-por').value || '').trim() || '1 porsi';
      var cal = Number(document.getElementById('cf-cal').value || 0);
      var pr = Number(document.getElementById('cf-pr').value || 0);
      var kb = Number(document.getElementById('cf-kb').value || 0);
      var lm = Number(document.getElementById('cf-lm').value || 0);
      if (name.length < 2) return;
      var nf = { id: 'custom-' + Date.now(), n: name, c: cat, p: por, k: Math.round(cal), pr: pr, kb: kb, lm: lm, isCustom: true };
      state.customFoods.unshift(nf);
      state.staged[nf.id] = { food: nf, mult: 1 };
      state.pickerCustomOpen = false;
      persistAll();
      render();
    }
    function setTargetVal(v) {
      state.target = Math.max(1200, Math.min(3500, Math.round(Number(v) / 50) * 50));
      persistAll();
      syncProfile();
      render();
    }
    function updateTdee(field, val) {
      state.tdee[field] = val;
      persistAll();
      render();
    }
    function calcTdee() {
      var p = state.tdee;
      var w = Math.max(30, Math.min(220, Number(p.weightKg) || 65));
      var h = Math.max(120, Math.min(230, Number(p.heightCm) || 170));
      var a = Math.max(12, Math.min(95, Number(p.age) || 26));
      var bmr = Math.round(p.gender === 'male' ? (10 * w + 6.25 * h - 5 * a + 5) : (10 * w + 6.25 * h - 5 * a - 161));
      var tdee = Math.round(bmr * Number(p.activity || 1.55));
      var delta = p.goal === 'cut' ? -400 : p.goal === 'bulk' ? 300 : 0;
      var rec = Math.max(1200, Math.min(3500, Math.round((tdee + delta) / 50) * 50));
      return { bmr: bmr, tdee: tdee, rec: rec, macros: macroTargets(rec) };
    }
    function saveWeightEntry(e) {
      e.preventDefault();
      var inp = document.getElementById('inp-weight');
      var w = Number(inp ? inp.value : 0);
      if (!w || w < 25 || w > 250) return;
      var dk = todayKey();
      state.weights = state.weights.filter(function(x) { return x.dateKey !== dk; });
      state.weights.push({ dateKey: dk, weightKg: Number(w.toFixed(1)) });
      state.weights.sort(function(a, b) { return a.dateKey.localeCompare(b.dateKey); });
      persistAll();
      if (state.user) {
        sendGas({ action: 'upsert_weight', sheet: 'Berat_Badan', timestamp: new Date().toISOString(), userEmail: state.user.email || '', userName: state.user.name, dateKey: dk, weightKg: Number(w.toFixed(1)) });
      }
      notify('Berat badan ' + w.toFixed(1) + ' kg tersimpan');
    }
    function clearSelectedDay() {
      var ids = (state.logs[state.selectedDate] || []).map(function(x) { return x.id; });
      if (!ids.length) return;
      delete state.logs[state.selectedDate];
      persistAll();
      sendGas({ action: 'delete_meal', sheet: 'Log_Kalori', entryIds: ids, userEmail: state.user.email || '' });
      notify('Catatan ' + fmtDateLabel(state.selectedDate) + ' dikosongkan');
    }
    function openAdminModal() {
      if (!isSuperAdmin()) return;
      state.adminOpen = true;
      state.adminLoading = true;
      render();
      if (typeof google !== 'undefined' && google.script && google.script.run) {
        google.script.run.withSuccessHandler(function(snap) {
          state.adminSnapshot = snap;
          state.adminLoading = false;
          render();
        }).withFailureHandler(function() {
          state.adminLoading = false;
          render();
        }).getAdminUnifiedSnapshot(state.user.email);
      } else {
        state.adminLoading = false;
        render();
      }
    }
    function downloadLocalXlsx() {
      if (typeof XLSX === 'undefined') { notify('Library SheetJS belum termuat.'); return; }
      var wb = XLSX.utils.book_new();
      var rows = [['Tanggal', 'Pengguna', 'Email', 'Sesi', 'Menu', 'Porsi', 'Kalori', 'Protein', 'Karbo', 'Lemak']];
      var src = (state.adminSnapshot && state.adminSnapshot.recentMeals && state.adminSnapshot.recentMeals.length)
        ? state.adminSnapshot.recentMeals
        : Object.keys(state.logs).reduce(function(acc, dk) {
            return acc.concat((state.logs[dk] || []).map(function(it) {
              return { dateKey: dk, userName: state.user.name, userEmail: state.user.email || '', mealTime: it.mealTime, name: it.name, portion: it.multiplier + 'x (' + it.portion + ')', calories: Math.round(it.calories), protein: it.protein, carbs: it.carbs, fat: it.fat };
            }));
          }, []);
      src.forEach(function(r) { rows.push([r.dateKey, r.userName, r.userEmail, r.mealTime, r.name, r.portion, r.calories, r.protein, r.carbs, r.fat]); });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Log_Kalori');
      XLSX.writeFile(wb, 'Database_Takar_' + todayKey() + '.xlsx');
      notify('File Excel (.xlsx) mulai diunduh');
    }

    function renderRingCard(totals) {
      var target = state.target;
      var pct = Math.min(100, Math.round((totals.cal / Math.max(1, target)) * 100));
      var rem = Math.round(target - totals.cal);
      var over = rem < 0;
      var r = 84;
      var circ = 2 * Math.PI * r;
      var offset = circ - (pct / 100) * circ;
      var strokeColor = over ? '#f43f5e' : pct >= 85 ? '#0ea5e9' : '#10b981';
      var mt = macroTargets(target);
      var cPct = Math.min(100, Math.round((totals.kb / Math.max(1, mt.carbs)) * 100));
      var pPct = Math.min(100, Math.round((totals.pr / Math.max(1, mt.protein)) * 100));
      var fPct = Math.min(100, Math.round((totals.lm / Math.max(1, mt.fat)) * 100));
      var subLabel = totals.cal === 0 ? 'Belum ada catatan' : over ? 'Melebihi target' : 'Sisa hari ini';
      var subColor = over ? 'text-rose-600' : 'text-emerald-700';

      return '<section class="ios-glass rounded-[30px] p-6 text-slate-800">' +
        '<div class="flex items-start justify-between">' +
        '  <div><p class="text-xs font-medium text-slate-500">' + esc(fmtDateLabel(state.selectedDate)) + '</p><h2 class="text-lg font-bold tracking-tight text-slate-900 mt-0.5">Ringkasan Kalori</h2></div>' +
        '  <span class="font-mono-num text-xs font-semibold text-slate-600">' + pct + '% <span class="font-sans font-normal text-slate-400">terisi</span></span>' +
        '</div>' +
        '<div class="flex flex-col items-center justify-center my-5">' +
        '  <div class="relative w-[204px] h-[204px] flex items-center justify-center">' +
        '    <svg class="w-full h-full -rotate-90" viewBox="0 0 200 200">' +
        '      <circle cx="100" cy="100" r="' + r + '" fill="none" stroke="rgba(15,23,42,0.08)" stroke-width="14"></circle>' +
        '      <circle cx="100" cy="100" r="' + r + '" fill="none" stroke="' + strokeColor + '" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '" style="transition:stroke-dashoffset 0.55s var(--ios-ease)"></circle>' +
        '    </svg>' +
        '    <div class="absolute inset-0 flex flex-col items-center justify-center text-center">' +
        '      <span class="text-xs font-semibold ' + subColor + '">' + subLabel + '</span>' +
        '      <span class="font-mono-num text-4xl font-bold tracking-tight text-slate-900 mt-0.5">' + fmtId(Math.abs(rem)) + '</span>' +
        '      <span class="text-xs text-slate-500 mt-0.5">kkal</span>' +
        '    </div>' +
        '  </div>' +
        '  <div class="flex items-center gap-3 text-xs text-slate-600 mt-2">' +
        '    <span>Masuk <strong class="font-mono-num text-slate-900">' + fmtId(totals.cal) + '</strong> kkal</span>' +
        '    <span class="text-slate-300">&middot;</span>' +
        '    <span>Target <strong class="font-mono-num text-slate-900">' + fmtId(target) + '</strong> kkal</span>' +
        '  </div>' +
        '</div>' +
        '<div class="grid grid-cols-3 gap-3 pt-4 border-t border-slate-900/8">' +
        '  <div><div class="text-xs font-semibold text-slate-700 mb-1.5">Karbohidrat</div><div class="h-1.5 rounded-full bg-slate-900/8 overflow-hidden"><div style="width:' + cPct + '%" class="h-full bg-sky-500 rounded-full"></div></div><div class="font-mono-num text-xs text-slate-600 mt-1.5"><strong class="text-slate-900">' + Math.round(totals.kb) + 'g</strong> /' + mt.carbs + 'g</div></div>' +
        '  <div><div class="text-xs font-semibold text-slate-700 mb-1.5">Protein</div><div class="h-1.5 rounded-full bg-slate-900/8 overflow-hidden"><div style="width:' + pPct + '%" class="h-full bg-emerald-500 rounded-full"></div></div><div class="font-mono-num text-xs text-slate-600 mt-1.5"><strong class="text-slate-900">' + Math.round(totals.pr) + 'g</strong> /' + mt.protein + 'g</div></div>' +
        '  <div><div class="text-xs font-semibold text-slate-700 mb-1.5">Lemak</div><div class="h-1.5 rounded-full bg-slate-900/8 overflow-hidden"><div style="width:' + fPct + '%" class="h-full bg-amber-500 rounded-full"></div></div><div class="font-mono-num text-xs text-slate-600 mt-1.5"><strong class="text-slate-900">' + Math.round(totals.lm) + 'g</strong> /' + mt.fat + 'g</div></div>' +
        '</div>' +
      '</section>';
    }

    function renderHydrationCard() {
      var glasses = state.hydration[state.selectedDate] || 0;
      var fillPct = Math.min(100, Math.round((glasses / 8) * 100));
      var topOffset = 100 - fillPct;
      var dots = '';
      for (var i = 1; i <= 8; i++) {
        dots += '<button type="button" onclick="setHydrationDirect(' + (glasses === i ? i - 1 : i) + ')" class="w-4 h-4 rounded-full transition-all active:scale-90 ' + (i <= glasses ? 'bg-sky-500 shadow-xs' : 'bg-slate-900/10 hover:bg-sky-200') + '" title="' + i + ' gelas"></button>';
      }
      return '<section class="ios-glass rounded-[28px] p-5 text-slate-800">' +
        '<div class="flex items-center gap-4">' +
        '  <div class="relative w-16 h-20 rounded-b-2xl rounded-t-md border-2 border-white/95 bg-white/60 overflow-hidden shadow-inner shrink-0">' +
        '    <div style="top:' + topOffset + '%;transition:top 0.5s var(--ios-ease)" class="absolute left-0 right-0 bottom-0 bg-gradient-to-b from-sky-400 to-sky-500">' +
        '      <svg class="water-wave-front absolute -top-2 left-0 w-[200%] h-3 text-sky-300/85" viewBox="0 0 120 12" preserveAspectRatio="none"><path fill="currentColor" d="M0,6 Q15,0 30,6 T60,6 T90,6 T120,6 L120,12 L0,12 Z"></path></svg>' +
        '    </div>' +
        '  </div>' +
        '  <div class="flex-1 min-w-0">' +
        '    <div class="flex items-center justify-between gap-2">' +
        '      <span class="text-xs font-semibold text-sky-700">&#x1F4A7; Hidrasi Harian</span>' +
        '      <span class="font-mono-num text-[11px] font-semibold text-slate-500">' + (glasses * 250) + ' ml</span>' +
        '    </div>' +
        '    <div class="flex items-baseline gap-1.5 mt-1">' +
        '      <span class="font-mono-num text-3xl font-bold text-slate-900">' + glasses + '</span>' +
        '      <span class="text-xs text-slate-500">/ 8 gelas</span>' +
        '    </div>' +
        '    <div class="flex items-center gap-1.5 mt-2.5">' + dots + '</div>' +
        '  </div>' +
        '  <div class="flex flex-col gap-1.5 shrink-0">' +
        '    <button type="button" onclick="changeHydration(1)" class="w-10 h-10 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-lg shadow-sm active:scale-95 transition">+</button>' +
        '    <button type="button" onclick="changeHydration(-1)" class="w-10 h-10 rounded-xl bg-white/80 hover:bg-white border border-white text-slate-700 font-bold text-lg active:scale-95 transition">-</button>' +
        '  </div>' +
        '</div>' +
      '</section>';
    }

    function renderDashboard(entries, totals) {
      var tip = TIPS[state.tipIndex] || TIPS[0];
      var foods = allFoods();
      var favItems = state.favorites.map(function(id) { return foods.find(function(f) { return f.id === id; }); }).filter(Boolean).slice(0, 6);

      var mealSections = MEALS.map(function(m) {
        var list = entries.filter(function(e) { return e.mealTime === m.id; });
        var subKcal = list.reduce(function(s, e) { return s + e.calories; }, 0);
        return '<div class="ios-glass rounded-[26px] p-4 sm:p-5 space-y-3">' +
          '<div class="flex items-center justify-between gap-2">' +
          '  <div>' +
          '    <div class="flex items-baseline gap-2"><h3 class="text-[15px] font-bold text-slate-900">' + m.label + '</h3><span class="font-mono-num text-[11px] text-slate-500">' + m.time + '</span></div>' +
          '    <p class="text-xs text-slate-500 mt-0.5">' + (list.length ? list.length + ' menu &middot; <strong class="font-mono-num text-slate-800">' + fmtId(subKcal) + ' kkal</strong>' : 'Belum ada makanan') + '</p>' +
          '  </div>' +
          '  <button type="button" onclick="openPicker(\\'' + m.id + '\\')" class="min-h-[40px] px-3.5 rounded-xl bg-white/85 hover:bg-white border border-white text-xs font-semibold text-slate-800 shadow-xs active:scale-95 transition">+ Tambah</button>' +
          '</div>' +
          (list.length === 0
            ? '<button type="button" onclick="openPicker(\\'' + m.id + '\\')" class="w-full py-3.5 rounded-2xl border border-dashed border-slate-300/90 text-xs font-medium text-slate-500 hover:bg-white/40 transition">Ketuk untuk rakit piring ' + m.label.toLowerCase() + '</button>'
            : '<div class="divide-y divide-slate-900/6">' + list.map(function(it) {
                return '<div class="py-2.5 flex items-center justify-between gap-2">' +
                  '<button type="button" onclick="state.detailId=\\'' + it.id + '\\';render()" class="flex-1 min-w-0 text-left">' +
                  '  <div class="text-sm font-semibold text-slate-800 truncate">' + esc(it.name) + '</div>' +
                  '  <div class="text-[11px] text-slate-500 font-mono-num">' + it.multiplier + 'x (' + esc(it.portion) + ') &middot; P ' + it.protein + 'g &middot; K ' + it.carbs + 'g &middot; L ' + it.fat + 'g</div>' +
                  '</button>' +
                  '<div class="flex items-center gap-2 shrink-0">' +
                  '  <span class="font-mono-num text-sm font-bold text-slate-900">' + fmtId(it.calories) + ' <span class="text-[11px] font-normal text-slate-500">kkal</span></span>' +
                  '  <button type="button" onclick="deleteEntry(\\'' + it.id + '\\')" title="Hapus" class="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold active:scale-95">&times;</button>' +
                  '</div>' +
                '</div>';
              }).join('') + '</div>') +
        '</div>';
      }).join('');

      return '<div class="space-y-4">' +
        (tip ? '<section class="ios-glass rounded-[26px] p-4 sm:p-5 flex items-start justify-between gap-3">' +
          '<div class="flex items-start gap-3 min-w-0">' +
          '  <div class="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-200/85 to-emerald-200/85 border border-white flex items-center justify-center text-lg shrink-0">&#x1F4A1;</div>' +
          '  <div class="min-w-0">' +
          '    <div class="flex items-center flex-wrap gap-x-2 text-xs font-medium text-slate-500"><span>Tips Nutrisi Hari Ini</span><span>&middot;</span><span class="font-mono-num font-semibold text-emerald-700">' + esc(tip.highlight) + '</span></div>' +
          '    <h3 class="text-[15px] font-semibold text-slate-800 mt-0.5">' + esc(tip.title) + '</h3>' +
          '    <p class="text-xs text-slate-600 leading-relaxed mt-1">' + esc(tip.body) + '</p>' +
          '  </div>' +
          '</div>' +
          '<button type="button" onclick="state.tipIndex=(state.tipIndex+1)%TIPS.length;render()" aria-label="Ganti tips" class="min-w-[42px] min-h-[42px] rounded-2xl bg-white/70 hover:bg-white border border-white flex items-center justify-center text-slate-600 active:scale-95 transition shrink-0">&#x21BB;</button>' +
        '</section>' : '') +
        '<div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">' +
        '  <div class="lg:col-span-5 lg:sticky lg:top-6 space-y-4">' +
             renderRingCard(totals) +
             renderHydrationCard() +
        '  </div>' +
        '  <div class="lg:col-span-7 space-y-4">' +
        '    <section class="ios-glass rounded-[28px] p-5 space-y-3.5">' +
        '      <div class="flex items-center justify-between gap-2">' +
        '        <div class="flex items-center gap-2.5 min-w-0">' +
        '          <div class="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-200 to-orange-200 border border-white flex items-center justify-center text-amber-600 shrink-0">&#x2605;</div>' +
        '          <div class="min-w-0"><h2 class="text-[15px] font-semibold text-slate-900 truncate">Quick-Log Favorit (1x Tap)</h2><p class="text-[11px] text-slate-500 truncate">Ketuk menu favorit untuk langsung masuk jurnal hari ini</p></div>' +
        '        </div>' +
        '        <button type="button" onclick="state.tab=\\'catalog\\';state.catFilter=\\'favorit\\';render()" class="min-h-[36px] px-3 rounded-xl bg-white/80 hover:bg-white border border-white text-xs font-semibold text-slate-700 shrink-0">Atur Favorit</button>' +
        '      </div>' +
        '      <div class="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-900/6 border border-white/80">' +
                 MEALS.map(function(m) {
                   return '<button type="button" onclick="state.favMeal=\\'' + m.id + '\\';render()" class="min-h-[34px] rounded-xl text-[11px] font-semibold transition ' + (state.favMeal === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600') + '">' + m.short + '</button>';
                 }).join('') +
        '      </div>' +
        '      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">' +
                 favItems.map(function(f) {
                   return '<button type="button" onclick="quickAddFood(\\'' + f.id + '\\', state.favMeal)" class="min-h-[68px] p-3 rounded-2xl bg-white/75 hover:bg-white border border-white text-left flex flex-col justify-between gap-1.5 shadow-xs active:scale-95 transition">' +
                     '<div class="flex items-start justify-between gap-1"><span class="text-xs font-semibold text-slate-800 line-clamp-2">' + esc(f.n) + '</span><span class="w-5 h-5 rounded-md bg-slate-900/6 text-slate-700 flex items-center justify-center text-xs shrink-0">+</span></div>' +
                     '<div class="flex items-baseline justify-between gap-1"><span class="font-mono-num text-xs font-bold text-emerald-700">+' + f.k + ' kkal</span><span class="text-[10px] text-slate-500 truncate max-w-[76px]">' + esc(f.p) + '</span></div>' +
                   '</button>';
                 }).join('') +
        '      </div>' +
        '    </section>' +
        '    <div class="space-y-3">' +
        '      <div class="flex items-center justify-between px-1"><h2 class="text-base font-bold text-slate-900">Jurnal Hari Ini</h2><span class="text-[11px] text-slate-500">Ketuk item untuk ubah porsi</span></div>' +
               mealSections +
        '    </div>' +
        '  </div>' +
        '</div>' +
      '</div>';
    }

    function renderHistory() {
      var days = lastNDays(7);
      var daySummaries = days.map(function(dk) {
        var t = totalsOf(state.logs[dk] || []);
        return { dk: dk, cal: t.cal, pr: t.pr, kb: t.kb, lm: t.lm, count: (state.logs[dk] || []).length, water: state.hydration[dk] || 0 };
      });
      var sum7 = daySummaries.reduce(function(a, b) {
        return { cal: a.cal + b.cal, pr: a.pr + b.pr, kb: a.kb + b.kb, lm: a.lm + b.lm };
      }, { cal: 0, pr: 0, kb: 0, lm: 0 });
      var cKcal = sum7.kb * 4, pKcal = sum7.pr * 4, fKcal = sum7.lm * 9;
      var totalMacroKcal = cKcal + pKcal + fKcal;
      var cPct = totalMacroKcal ? Math.round((cKcal / totalMacroKcal) * 100) : 0;
      var pPct = totalMacroKcal ? Math.round((pKcal / totalMacroKcal) * 100) : 0;
      var fPct = totalMacroKcal ? Math.max(0, 100 - cPct - pPct) : 0;

      var R = 68, C = 2 * Math.PI * R;
      var cLen = (cPct / 100) * C, pLen = (pPct / 100) * C, fLen = (fPct / 100) * C;
      var maxBar = Math.max(state.target * 1.15, Math.max.apply(null, daySummaries.map(function(d) { return d.cal; })) || 1);
      var focus = state.historyMacroHover === 'protein'
        ? { label: 'Protein', pct: pPct, gram: sum7.pr, kcal: pKcal, color: 'text-emerald-700' }
        : state.historyMacroHover === 'fat'
          ? { label: 'Lemak', pct: fPct, gram: sum7.lm, kcal: fKcal, color: 'text-amber-700' }
          : { label: 'Karbohidrat', pct: cPct, gram: sum7.kb, kcal: cKcal, color: 'text-sky-700' };

      return '<div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">' +
        '<section class="lg:col-span-5 ios-glass rounded-[28px] p-5 sm:p-6 space-y-4">' +
        '  <div><p class="text-xs font-medium text-slate-500">Ringkasan 7 Hari Terakhir</p><h2 class="text-lg font-bold text-slate-900 mt-0.5">Persentase Makro Nutrisi</h2></div>' +
        '  <div class="flex flex-col items-center py-2">' +
        '    <div class="relative w-[184px] h-[184px] flex items-center justify-center">' +
        '      <svg class="w-full h-full -rotate-90" viewBox="0 0 180 180">' +
        '        <circle cx="90" cy="90" r="' + R + '" fill="none" stroke="rgba(15,23,42,0.08)" stroke-width="20"></circle>' +
        (totalMacroKcal > 0
          ? '<circle onclick="state.historyMacroHover=\\'carbs\\';render()" class="cursor-pointer" cx="90" cy="90" r="' + R + '" fill="none" stroke="#0ea5e9" stroke-width="20" stroke-dasharray="' + cLen.toFixed(1) + ' ' + C.toFixed(1) + '" stroke-dashoffset="0"></circle>' +
            '<circle onclick="state.historyMacroHover=\\'protein\\';render()" class="cursor-pointer" cx="90" cy="90" r="' + R + '" fill="none" stroke="#10b981" stroke-width="20" stroke-dasharray="' + pLen.toFixed(1) + ' ' + C.toFixed(1) + '" stroke-dashoffset="' + (-cLen).toFixed(1) + '"></circle>' +
            '<circle onclick="state.historyMacroHover=\\'fat\\';render()" class="cursor-pointer" cx="90" cy="90" r="' + R + '" fill="none" stroke="#f59e0b" stroke-width="20" stroke-dasharray="' + fLen.toFixed(1) + ' ' + C.toFixed(1) + '" stroke-dashoffset="' + (-(cLen + pLen)).toFixed(1) + '"></circle>'
          : '') +
        '      </svg>' +
        '      <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">' +
        '        <span class="text-[11px] font-semibold text-slate-500">' + focus.label + '</span>' +
        '        <span class="font-mono-num text-3xl font-bold ' + focus.color + '">' + focus.pct + '%</span>' +
        '        <span class="font-mono-num text-[11px] text-slate-500">' + Math.round(focus.gram) + 'g (' + fmtId(focus.kcal) + ' kkal)</span>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="grid grid-cols-3 gap-2 text-center">' +
        '    <button type="button" onclick="state.historyMacroHover=\\'carbs\\';render()" class="rounded-2xl p-2.5 border transition ' + (state.historyMacroHover === 'carbs' ? 'bg-sky-50 border-sky-300' : 'bg-white/70 border-white') + '"><div class="font-mono-num text-sm font-bold text-sky-700">' + cPct + '%</div><div class="text-[11px] text-slate-600">Karbo</div><div class="font-mono-num text-[10px] text-slate-500">' + Math.round(sum7.kb) + 'g</div></button>' +
        '    <button type="button" onclick="state.historyMacroHover=\\'protein\\';render()" class="rounded-2xl p-2.5 border transition ' + (state.historyMacroHover === 'protein' ? 'bg-emerald-50 border-emerald-300' : 'bg-white/70 border-white') + '"><div class="font-mono-num text-sm font-bold text-emerald-700">' + pPct + '%</div><div class="text-[11px] text-slate-600">Protein</div><div class="font-mono-num text-[10px] text-slate-500">' + Math.round(sum7.pr) + 'g</div></button>' +
        '    <button type="button" onclick="state.historyMacroHover=\\'fat\\';render()" class="rounded-2xl p-2.5 border transition ' + (state.historyMacroHover === 'fat' ? 'bg-amber-50 border-amber-300' : 'bg-white/70 border-white') + '"><div class="font-mono-num text-sm font-bold text-amber-700">' + fPct + '%</div><div class="text-[11px] text-slate-600">Lemak</div><div class="font-mono-num text-[10px] text-slate-500">' + Math.round(sum7.lm) + 'g</div></button>' +
        '  </div>' +
        '</section>' +
        '<section class="lg:col-span-7 ios-glass rounded-[28px] p-5 sm:p-6 space-y-5">' +
        '  <div class="flex items-center justify-between"><div><p class="text-xs font-medium text-slate-500">Tren Harian</p><h2 class="text-lg font-bold text-slate-900 mt-0.5">Kalori 7 Hari Terakhir</h2></div><div class="text-right"><div class="font-mono-num text-sm font-bold text-slate-900">' + fmtId(sum7.cal / 7) + ' kkal</div><div class="text-[11px] text-slate-500">Rata-rata/hari</div></div></div>' +
        '  <div class="grid grid-cols-7 gap-2 items-end h-44 pt-4 px-1">' +
             daySummaries.map(function(d) {
               var hPct = Math.max(6, Math.round((d.cal / maxBar) * 100));
               var parts = d.dk.split('-').map(Number);
               var dt = new Date(parts[0], parts[1] - 1, parts[2]);
               var over = d.cal > state.target;
               return '<button type="button" onclick="state.selectedDate=\\'' + d.dk + '\\';state.tab=\\'dashboard\\';render()" class="flex flex-col items-center justify-end h-full gap-1.5 group">' +
                 '<span class="font-mono-num text-[10px] text-slate-600">' + (d.cal > 0 ? Math.round(d.cal) : '0') + '</span>' +
                 '<div class="w-full max-w-[34px] h-28 rounded-xl bg-slate-900/6 flex items-end overflow-hidden"><div style="height:' + hPct + '%" class="w-full rounded-xl ' + (over ? 'bg-rose-500' : 'bg-gradient-to-t from-emerald-500 to-sky-400') + '"></div></div>' +
                 '<span class="text-[11px] font-semibold ' + (d.dk === todayKey() ? 'text-slate-900' : 'text-slate-500') + '">' + DAY_SHORT[dt.getDay()] + '</span>' +
               '</button>';
             }).join('') +
        '  </div>' +
        '  <div class="divide-y divide-slate-900/6 pt-2 border-t border-slate-900/8">' +
             daySummaries.slice().reverse().map(function(d) {
               return '<div class="py-2.5 flex items-center justify-between gap-2">' +
                 '<div><div class="text-sm font-semibold text-slate-800">' + esc(fmtDateLabel(d.dk)) + '</div><div class="text-[11px] text-slate-500 font-mono-num">' + d.count + ' menu &middot; K ' + Math.round(d.kb) + 'g &middot; P ' + Math.round(d.pr) + 'g &middot; L ' + Math.round(d.lm) + 'g &middot; &#x1F4A7; ' + d.water + ' gelas</div></div>' +
                 '<div class="flex items-center gap-2"><span class="font-mono-num text-sm font-bold text-slate-900">' + fmtId(d.cal) + ' kkal</span><button type="button" onclick="state.selectedDate=\\'' + d.dk + '\\';state.tab=\\'dashboard\\';render()" class="px-2.5 py-1.5 rounded-xl bg-white/80 border border-white text-xs font-semibold text-slate-700">Buka</button></div>' +
               '</div>';
             }).join('') +
        '  </div>' +
        '</section>' +
      '</div>';
    }

    function renderCatalog() {
      var foods = allFoods();
      var q = state.catSearch.trim().toLowerCase();
      var filtered = foods.filter(function(f) {
        if (q) return f.n.toLowerCase().indexOf(q) !== -1 || f.p.toLowerCase().indexOf(q) !== -1;
        if (state.catFilter === 'semua') return true;
        if (state.catFilter === 'favorit') return state.favorites.indexOf(f.id) !== -1;
        return f.c === state.catFilter;
      });
      return '<section class="ios-glass rounded-[28px] p-5 sm:p-6 space-y-4">' +
        '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
        '  <div><p class="text-xs font-medium text-slate-500">Database Nutrisi &middot; ' + foods.length + ' Menu Indonesia</p><h2 class="text-lg font-bold text-slate-900 mt-0.5">Katalog Menu &amp; Favorit 1-Tap</h2></div>' +
        '  <div class="flex items-center gap-1 p-1 rounded-2xl bg-slate-900/6 border border-white/80 self-start">' +
             MEALS.map(function(m) {
               return '<button type="button" onclick="state.catMeal=\\'' + m.id + '\\';render()" class="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold ' + (state.catMeal === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600') + '">' + m.short + '</button>';
             }).join('') +
        '  </div>' +
        '</div>' +
        '<input id="catalog-search" type="search" value="' + esc(state.catSearch) + '" oninput="state.catSearch=this.value;renderPreserveFocus(\\'catalog-search\\')" placeholder="Cari menu Indonesia (mis. rendang, rawon, pempek, matcha)..." class="w-full h-11 px-4 rounded-2xl ios-glass-input text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400" />' +
        '<div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">' +
        '  <button type="button" onclick="state.catSearch=\\'\\';state.catFilter=\\'favorit\\';render()" class="min-h-[42px] px-3.5 rounded-2xl text-xs font-semibold shrink-0 border ' + (state.catFilter === 'favorit' && !q ? 'bg-amber-500 border-amber-500 text-white' : 'bg-white/70 border-white text-slate-700') + '">&#x2605; Favorit (' + state.favorites.length + ')</button>' +
        '  <button type="button" onclick="state.catSearch=\\'\\';state.catFilter=\\'semua\\';render()" class="min-h-[42px] px-3.5 rounded-2xl text-xs font-semibold shrink-0 border ' + (state.catFilter === 'semua' && !q ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white/70 border-white text-slate-700') + '">Semua (' + foods.length + ')</button>' +
           CATEGORIES.map(function(c) {
             return '<button type="button" onclick="state.catSearch=\\'\\';state.catFilter=\\'' + c.id + '\\';render()" class="min-h-[42px] px-3.5 rounded-2xl text-xs font-semibold shrink-0 border ' + (state.catFilter === c.id && !q ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white/70 border-white text-slate-700') + '">' + c.short + '</button>';
           }).join('') +
        '</div>' +
        '<div class="divide-y divide-slate-900/8 lg:divide-y-0 lg:grid lg:grid-cols-2 lg:gap-x-6">' +
           filtered.map(function(f) {
             var isFav = state.favorites.indexOf(f.id) !== -1;
             return '<div class="py-3 lg:border-b lg:border-slate-900/8 flex items-center justify-between gap-2">' +
               '<div class="min-w-0"><div class="text-[15px] font-semibold text-slate-800 truncate">' + esc(f.n) + '</div><div class="text-xs text-slate-500 font-mono-num">' + esc(f.p) + ' &middot; P ' + f.pr + 'g &middot; K ' + f.kb + 'g &middot; L ' + f.lm + 'g</div></div>' +
               '<div class="flex items-center gap-1.5 shrink-0">' +
               '  <div class="text-right mr-1"><span class="font-mono-num text-sm font-semibold text-slate-900">' + f.k + '</span> <span class="text-[11px] text-slate-500">kkal</span></div>' +
               '  <button type="button" onclick="toggleFav(\\'' + f.id + '\\')" class="w-10 h-10 rounded-xl border flex items-center justify-center ' + (isFav ? 'bg-amber-50 border-amber-300 text-amber-500' : 'bg-white/70 border-white text-slate-400') + '">&#x2605;</button>' +
               '  <button type="button" onclick="quickAddFood(\\'' + f.id + '\\', state.catMeal)" class="w-10 h-10 rounded-xl bg-white/85 hover:bg-emerald-500 hover:text-white border border-white text-slate-800 font-bold shadow-xs active:scale-95 transition">+</button>' +
               '</div>' +
             '</div>';
           }).join('') +
        '</div>' +
      '</section>';
    }

    function renderTarget() {
      var mt = macroTargets(state.target);
      var td = calcTdee();
      var p = state.tdee;
      var dayCount = (state.logs[state.selectedDate] || []).length;
      return '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">' +
        '<div class="lg:col-span-6 space-y-4">' +
        '  <section class="ios-glass rounded-[28px] p-5 sm:p-6 space-y-5">' +
        '    <div><p class="text-xs font-medium text-slate-500">Target Harian &middot; ' + esc(state.user.name) + '</p><h2 class="text-lg font-bold text-slate-900 mt-0.5">Atur Kebutuhan Kalori</h2></div>' +
        '    <div class="text-center"><div class="font-mono-num text-5xl font-bold text-slate-900">' + fmtId(state.target) + '</div><p class="text-xs text-slate-500 mt-1">kkal per hari</p></div>' +
        '    <div><input type="range" min="1200" max="3500" step="50" value="' + state.target + '" oninput="setTargetVal(this.value)" class="ios-slider" /><div class="flex justify-between font-mono-num text-[11px] text-slate-500 mt-2"><span>1.200 kkal</span><span>2.000 kkal</span><span>3.500 kkal</span></div></div>' +
        '    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">' +
               [{ l: 'Defisit', v: 1600 }, { l: 'Seimbang', v: 2000 }, { l: 'Aktif', v: 2400 }, { l: 'Surplus', v: 2800 }].map(function(pr) {
                 var act = state.target === pr.v;
                 return '<button type="button" onclick="setTargetVal(' + pr.v + ')" class="p-2.5 rounded-2xl text-left border ' + (act ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white/70 border-white text-slate-800') + '"><div class="font-mono-num text-sm font-bold">' + fmtId(pr.v) + '</div><div class="text-[11px] opacity-75">' + pr.l + '</div></button>';
               }).join('') +
        '    </div>' +
        '    <div class="grid grid-cols-3 gap-2.5 text-center pt-3 border-t border-slate-900/8">' +
        '      <div class="py-2.5 rounded-2xl bg-white/70 border border-white"><div class="font-mono-num text-base font-bold text-sky-600">' + mt.carbs + 'g</div><div class="text-[11px] text-slate-500">Karbohidrat</div></div>' +
        '      <div class="py-2.5 rounded-2xl bg-white/70 border border-white"><div class="font-mono-num text-base font-bold text-emerald-600">' + mt.protein + 'g</div><div class="text-[11px] text-slate-500">Protein</div></div>' +
        '      <div class="py-2.5 rounded-2xl bg-white/70 border border-white"><div class="font-mono-num text-base font-bold text-amber-600">' + mt.fat + 'g</div><div class="text-[11px] text-slate-500">Lemak</div></div>' +
        '    </div>' +
        '  </section>' +
        '  <section class="ios-glass rounded-[28px] p-5 sm:p-6 space-y-4">' +
        '    <div><p class="text-xs font-medium text-slate-500">Rumus Mifflin-St Jeor</p><h3 class="text-base font-bold text-slate-900 mt-0.5">Kalkulator TDEE &amp; Makro Otomatis</h3></div>' +
        '    <div class="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-900/6">' +
        '      <button type="button" onclick="updateTdee(\\'gender\\',\\'male\\')" class="min-h-[38px] rounded-xl text-xs font-semibold ' + (p.gender === 'male' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600') + '">Pria</button>' +
        '      <button type="button" onclick="updateTdee(\\'gender\\',\\'female\\')" class="min-h-[38px] rounded-xl text-xs font-semibold ' + (p.gender === 'female' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600') + '">Wanita</button>' +
        '    </div>' +
        '    <div class="grid grid-cols-3 gap-2">' +
        '      <div><label class="block text-[11px] font-semibold text-slate-600 mb-1">Usia</label><input type="number" value="' + p.age + '" onchange="updateTdee(\\'age\\', Number(this.value))" class="w-full h-10 px-3 rounded-xl ios-glass-input font-mono-num text-sm font-semibold" /></div>' +
        '      <div><label class="block text-[11px] font-semibold text-slate-600 mb-1">Berat (kg)</label><input type="number" step="0.5" value="' + p.weightKg + '" onchange="updateTdee(\\'weightKg\\', Number(this.value))" class="w-full h-10 px-3 rounded-xl ios-glass-input font-mono-num text-sm font-semibold" /></div>' +
        '      <div><label class="block text-[11px] font-semibold text-slate-600 mb-1">Tinggi (cm)</label><input type="number" value="' + p.heightCm + '" onchange="updateTdee(\\'heightCm\\', Number(this.value))" class="w-full h-10 px-3 rounded-xl ios-glass-input font-mono-num text-sm font-semibold" /></div>' +
        '    </div>' +
        '    <select onchange="updateTdee(\\'activity\\', Number(this.value))" class="w-full h-10 px-3 rounded-xl ios-glass-input text-xs font-medium">' +
        '      <option value="1.2" ' + (p.activity == 1.2 ? 'selected' : '') + '>Sedenter (1.2x) — Kerja duduk</option>' +
        '      <option value="1.375" ' + (p.activity == 1.375 ? 'selected' : '') + '>Ringan (1.375x) — Olahraga 1-3x/mgg</option>' +
        '      <option value="1.55" ' + (p.activity == 1.55 ? 'selected' : '') + '>Sedang (1.55x) — Olahraga 3-5x/mgg</option>' +
        '      <option value="1.725" ' + (p.activity == 1.725 ? 'selected' : '') + '>Aktif (1.725x) — Latihan intens 6-7x/mgg</option>' +
        '      <option value="1.9" ' + (p.activity == 1.9 ? 'selected' : '') + '>Sangat Aktif (1.9x) — Fisik berat</option>' +
        '    </select>' +
        '    <div class="grid grid-cols-3 gap-2">' +
               [{ id: 'cut', l: 'Turun Berat', d: '-400' }, { id: 'maintain', l: 'Pertahankan', d: 'Seimbang' }, { id: 'bulk', l: 'Naik Otot', d: '+300' }].map(function(g) {
                 var act = p.goal === g.id;
                 return '<button type="button" onclick="updateTdee(\\'goal\\',\\'' + g.id + '\\')" class="p-2 rounded-xl border text-center ' + (act ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white/70 border-white text-slate-800') + '"><div class="text-xs font-semibold">' + g.l + '</div><div class="font-mono-num text-[10px] opacity-75">' + g.d + '</div></button>';
               }).join('') +
        '    </div>' +
        '    <div class="rounded-2xl bg-white/80 border border-white p-3.5 space-y-2.5">' +
        '      <div class="flex items-center justify-between"><div><div class="text-[11px] text-slate-500">Rekomendasi Target</div><div class="font-mono-num text-2xl font-bold text-slate-900">' + fmtId(td.rec) + ' <span class="text-xs font-normal text-slate-500">kkal</span></div></div><div class="text-right font-mono-num text-[11px] text-slate-600"><div>BMR: <strong>' + td.bmr + '</strong></div><div>TDEE: <strong>' + td.tdee + '</strong></div></div></div>' +
        '      <button type="button" onclick="setTargetVal(' + td.rec + ');notify(\\'Target harian diterapkan: ' + fmtId(td.rec) + ' kkal\\')" class="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-white text-xs font-semibold shadow-sm active:scale-[0.98] transition">Terapkan ke Target Harian (' + fmtId(td.rec) + ' kkal)</button>' +
        '    </div>' +
        '  </section>' +
        '</div>' +
        '<div class="lg:col-span-6 space-y-4">' +
        '  <section class="ios-glass rounded-[28px] p-5 sm:p-6 space-y-4">' +
        '    <div><p class="text-xs font-medium text-slate-500">Pantau Progres</p><h3 class="text-lg font-bold text-slate-900 mt-0.5">Catatan Berat Badan</h3></div>' +
        '    <form onsubmit="saveWeightEntry(event)" class="flex gap-2">' +
        '      <input id="inp-weight" type="number" step="0.1" min="25" max="250" placeholder="Berat hari ini (kg), mis. 64.5" class="flex-1 h-11 px-3.5 rounded-xl ios-glass-input font-mono-num text-sm" />' +
        '      <button type="submit" class="h-11 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold shrink-0 active:scale-95">Simpan</button>' +
        '    </form>' +
        (state.weights.length === 0
          ? '<p class="text-xs text-slate-500 text-center py-3">Belum ada catatan berat badan.</p>'
          : '<div class="divide-y divide-slate-900/6">' + state.weights.slice().reverse().slice(0, 7).map(function(w) {
              return '<div class="py-2 flex justify-between text-xs"><span class="text-slate-600">' + esc(fmtDateLabel(w.dateKey)) + '</span><span class="font-mono-num font-bold text-slate-900">' + w.weightKg.toFixed(1) + ' kg</span></div>';
            }).join('') + '</div>') +
        '  </section>' +
        '  <section class="ios-glass rounded-[28px] p-5 sm:p-6 space-y-3">' +
        '    <div><p class="text-xs font-medium text-slate-500">Jurnal Harian</p><h3 class="text-base font-bold text-slate-900 mt-0.5">Atur Ulang Catatan</h3></div>' +
        '    <button type="button" ' + (dayCount === 0 ? 'disabled' : '') + ' onclick="clearSelectedDay()" class="w-full min-h-[46px] px-4 rounded-2xl bg-white/80 hover:bg-white disabled:opacity-45 border border-white text-sm font-semibold text-slate-800 flex items-center justify-between"><span>Kosongkan catatan ' + esc(fmtDateLabel(state.selectedDate)) + '</span><span>&#x21BA;</span></button>' +
        '  </section>' +
        '</div>' +
      '</div>';
    }

    function renderPickerModal() {
      if (!state.pickerOpen) return '';
      var foods = allFoods();
      var q = state.pickerSearch.trim().toLowerCase();
      var list = foods.filter(function(f) {
        if (q) return f.n.toLowerCase().indexOf(q) !== -1 || f.p.toLowerCase().indexOf(q) !== -1;
        if (state.pickerCat === 'semua') return true;
        if (state.pickerCat === 'favorit') return state.favorites.indexOf(f.id) !== -1;
        return f.c === state.pickerCat;
      });
      var stagedArr = Object.values(state.staged);
      var sumKcal = stagedArr.reduce(function(s, x) { return s + x.food.k * x.mult; }, 0);

      return '<div class="fixed inset-0 z-50 flex items-end justify-center">' +
        '<div onclick="state.pickerOpen=false;render()" class="absolute inset-0 bg-slate-900/35 backdrop-blur-sm"></div>' +
        '<div class="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-t-[32px] bg-white/95 backdrop-blur-2xl border-t border-white shadow-2xl overflow-hidden">' +
        '  <div class="px-5 pt-4 pb-3 flex items-center justify-between gap-2 border-b border-slate-100">' +
        '    <div><h3 class="text-base font-bold text-slate-900">Rakit Piringmu</h3><p class="text-xs text-slate-500">Pilih beberapa menu, atur porsi, lalu simpan</p></div>' +
        '    <div class="flex items-center gap-2">' +
        '      <button type="button" onclick="state.pickerCustomOpen=!state.pickerCustomOpen;render()" class="min-h-[38px] px-3 rounded-xl text-xs font-semibold ' + (state.pickerCustomOpen ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-800') + '">+ Menu Kustom</button>' +
        '      <button type="button" onclick="state.pickerOpen=false;render()" class="w-9 h-9 rounded-full bg-slate-100 text-slate-700 font-bold">&times;</button>' +
        '    </div>' +
        '  </div>' +
        '  <div class="px-5 py-2.5 grid grid-cols-4 gap-1 bg-slate-50">' +
             MEALS.map(function(m) {
               return '<button type="button" onclick="state.pickerMeal=\\'' + m.id + '\\';render()" class="min-h-[36px] rounded-xl text-xs font-semibold ' + (state.pickerMeal === m.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600') + '">' + m.short + '</button>';
             }).join('') +
        '  </div>' +
        (state.pickerCustomOpen
          ? '<form onsubmit="createCustomFood(event)" class="p-5 space-y-3 overflow-y-auto flex-1">' +
            '  <input id="cf-name" required placeholder="Nama Makanan (mis. Sate Taichan 5 Tusuk)" class="w-full h-11 px-3.5 rounded-xl bg-slate-100 text-sm" />' +
            '  <div class="grid grid-cols-2 gap-2"><select id="cf-cat" class="h-11 px-3 rounded-xl bg-slate-100 text-sm">' + CATEGORIES.map(function(c) { return '<option value="' + c.id + '">' + c.short + '</option>'; }).join('') + '</select><input id="cf-por" value="1 porsi" placeholder="Porsi" class="h-11 px-3 rounded-xl bg-slate-100 text-sm" /></div>' +
            '  <div class="grid grid-cols-4 gap-2"><input id="cf-cal" type="number" required placeholder="Kalori*" class="h-11 px-2.5 rounded-xl bg-slate-100 font-mono-num text-sm" /><input id="cf-pr" type="number" step="0.1" placeholder="Prot(g)" class="h-11 px-2.5 rounded-xl bg-slate-100 font-mono-num text-sm" /><input id="cf-kb" type="number" step="0.1" placeholder="Karbo(g)" class="h-11 px-2.5 rounded-xl bg-slate-100 font-mono-num text-sm" /><input id="cf-lm" type="number" step="0.1" placeholder="Lemak(g)" class="h-11 px-2.5 rounded-xl bg-slate-100 font-mono-num text-sm" /></div>' +
            '  <button type="submit" class="w-full h-11 rounded-xl bg-slate-900 text-white text-xs font-semibold">Tambahkan ke Piring</button>' +
            '</form>'
          : '<div class="px-5 pt-3 space-y-2.5 shrink-0">' +
            '  <input id="picker-search" type="search" value="' + esc(state.pickerSearch) + '" oninput="state.pickerSearch=this.value;renderPreserveFocus(\\'picker-search\\')" placeholder="Cari nasi, ayam, soto, kopi, buah..." class="w-full h-10 px-3.5 rounded-xl bg-slate-100 text-sm focus:outline-none" />' +
            '  <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">' +
            '    <button type="button" onclick="state.pickerSearch=\\'\\';state.pickerCat=\\'favorit\\';render()" class="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 ' + (state.pickerCat === 'favorit' && !q ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-700') + '">&#x2605; Favorit</button>' +
            '    <button type="button" onclick="state.pickerSearch=\\'\\';state.pickerCat=\\'semua\\';render()" class="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 ' + (state.pickerCat === 'semua' && !q ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700') + '">Semua (' + foods.length + ')</button>' +
                 CATEGORIES.map(function(c) { return '<button type="button" onclick="state.pickerSearch=\\'\\';state.pickerCat=\\'' + c.id + '\\';render()" class="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 ' + (state.pickerCat === c.id && !q ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700') + '">' + c.short + '</button>'; }).join('') +
            '  </div>' +
            '</div>' +
            '<div class="flex-1 overflow-y-auto px-5 pb-4 divide-y divide-slate-100">' +
               list.map(function(f) {
                 var st = state.staged[f.id];
                 return '<div class="py-2.5 ' + (st ? 'bg-emerald-50/90 -mx-2 px-2 rounded-xl my-1' : '') + '">' +
                   '<div class="flex items-center justify-between gap-2">' +
                   '  <button type="button" onclick="toggleStaged(\\'' + f.id + '\\')" class="flex-1 text-left min-w-0"><div class="text-sm font-semibold text-slate-800 truncate">' + esc(f.n) + '</div><div class="text-[11px] text-slate-500 font-mono-num">' + esc(f.p) + ' &middot; P ' + f.pr + 'g &middot; K ' + f.kb + 'g &middot; L ' + f.lm + 'g</div></button>' +
                   '  <div class="flex items-center gap-2 shrink-0"><span class="font-mono-num text-xs font-bold text-slate-900">' + Math.round(f.k * (st ? st.mult : 1)) + ' kkal</span><button type="button" onclick="toggleStaged(\\'' + f.id + '\\')" class="w-9 h-9 rounded-xl font-bold ' + (st ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-700') + '">' + (st ? '&#x2713;' : '+') + '</button></div>' +
                   '</div>' +
                   (st ? '<div class="mt-2 pt-2 border-t border-emerald-200 flex items-center justify-between"><span class="text-[11px] font-semibold text-emerald-800">Porsi:</span><div class="flex gap-1">' + PORTIONS.map(function(pm) { return '<button type="button" onclick="setStagedMult(\\'' + f.id + '\\',' + pm + ')" class="px-2.5 py-1 rounded-lg font-mono-num text-xs font-semibold ' + (st.mult === pm ? 'bg-slate-900 text-white' : 'bg-white text-slate-700') + '">' + pm + 'x</button>'; }).join('') + '</div></div>' : '') +
                 '</div>';
               }).join('') +
            '</div>') +
        '  <div class="p-4 border-t border-slate-100 bg-white">' +
             (stagedArr.length > 0
               ? '<button type="button" onclick="saveStagedPlate()" class="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-500 text-white text-sm font-semibold shadow-md">Simpan ' + stagedArr.length + ' item &middot; +' + fmtId(sumKcal) + ' kkal</button>'
               : '<div class="h-11 rounded-2xl bg-slate-100 flex items-center justify-center text-xs text-slate-500">Ketuk + pada makanan untuk merakit piringmu</div>') +
        '  </div>' +
        '</div>' +
      '</div>';
    }

    function renderDetailModal(entries) {
      if (!state.detailId) return '';
      var en = entries.find(function(x) { return x.id === state.detailId; });
      if (!en) return '';
      return '<div class="fixed inset-0 z-50 flex items-end justify-center">' +
        '<div onclick="state.detailId=null;render()" class="absolute inset-0 bg-slate-900/35 backdrop-blur-sm"></div>' +
        '<div class="relative w-full max-w-lg rounded-t-[30px] bg-white/95 backdrop-blur-2xl p-6 space-y-4 shadow-2xl">' +
        '  <div class="flex items-start justify-between"><div><h3 class="text-base font-bold text-slate-900">' + esc(en.name) + '</h3><p class="text-xs text-slate-500">' + esc(en.portion) + ' &middot; ' + fmtId(en.calories) + ' kkal</p></div><button type="button" onclick="state.detailId=null;render()" class="w-9 h-9 rounded-full bg-slate-100 font-bold">&times;</button></div>' +
        '  <div><div class="text-xs font-semibold text-slate-600 mb-2">Ubah Porsi</div><div class="grid grid-cols-4 gap-2">' + PORTIONS.map(function(pm) { return '<button type="button" onclick="updateEntryMult(\\'' + en.id + '\\',' + pm + ')" class="h-10 rounded-xl font-mono-num text-xs font-semibold ' + (en.multiplier === pm ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700') + '">' + pm + 'x</button>'; }).join('') + '</div></div>' +
        '  <div><div class="text-xs font-semibold text-slate-600 mb-2">Pindah Sesi Makan</div><div class="grid grid-cols-4 gap-2">' + MEALS.map(function(m) { return '<button type="button" onclick="updateEntryMeal(\\'' + en.id + '\\',\\'' + m.id + '\\')" class="h-10 rounded-xl text-xs font-semibold ' + (en.mealTime === m.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700') + '">' + m.short + '</button>'; }).join('') + '</div></div>' +
        '  <button type="button" onclick="deleteEntry(\\'' + en.id + '\\')" class="w-full h-11 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold">Hapus dari Jurnal</button>' +
        '</div>' +
      '</div>';
    }

    function renderAdminModal() {
      if (!state.adminOpen || !isSuperAdmin()) return '';
      var snap = state.adminSnapshot;
      return '<div class="fixed inset-0 z-50 flex items-center justify-center p-4">' +
        '<div onclick="state.adminOpen=false;render()" class="absolute inset-0 bg-slate-900/35 backdrop-blur-md"></div>' +
        '<div class="relative w-full max-w-2xl max-h-[86vh] flex flex-col rounded-[28px] bg-white/92 backdrop-blur-2xl border border-white shadow-2xl overflow-hidden">' +
        '  <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between"><div><h3 class="text-base font-bold text-slate-900">Admin &amp; Database Google Sheets</h3><p class="text-xs text-slate-500">Khusus Super Admin (' + esc(SUPER_ADMIN) + ')</p></div><button type="button" onclick="state.adminOpen=false;render()" class="w-9 h-9 rounded-full bg-slate-100 font-bold">&times;</button></div>' +
        '  <div class="p-5 overflow-y-auto space-y-4">' +
        (state.adminLoading
          ? '<p class="text-xs text-slate-500 text-center py-6">Memuat ringkasan Google Sheets...</p>'
          : '<div class="grid grid-cols-3 gap-2.5 text-center">' +
            '  <div class="rounded-xl bg-slate-50 border border-slate-200 p-3"><div class="font-mono-num text-xl font-bold text-slate-900">' + (snap ? snap.profilCount : 1) + '</div><div class="text-[11px] text-slate-500">Pengguna</div></div>' +
            '  <div class="rounded-xl bg-slate-50 border border-slate-200 p-3"><div class="font-mono-num text-xl font-bold text-slate-900">' + (snap ? snap.logKaloriCount : 0) + '</div><div class="text-[11px] text-slate-500">Log Kalori</div></div>' +
            '  <div class="rounded-xl bg-slate-50 border border-slate-200 p-3"><div class="font-mono-num text-xl font-bold text-slate-900">' + (snap ? snap.logHidrasiCount : 0) + '</div><div class="text-[11px] text-slate-500">Log Hidrasi</div></div>' +
            '</div>' +
            '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">' +
            '  <button type="button" onclick="downloadLocalXlsx()" class="h-11 rounded-xl bg-sky-600 text-white text-xs font-semibold">Unduh Excel (.xlsx)</button>' +
            (snap && snap.spreadsheetUrl ? '<a href="' + esc(snap.spreadsheetUrl) + '" target="_blank" rel="noopener noreferrer" class="h-11 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center">Buka Google Sheets</a>' : '') +
            '</div>' +
            (snap && snap.recentMeals && snap.recentMeals.length > 0
              ? '<div class="rounded-2xl border border-slate-200 overflow-hidden"><div class="max-h-60 overflow-y-auto"><table class="w-full text-left text-xs"><thead class="bg-slate-50 text-slate-500 sticky top-0"><tr><th class="p-2.5">Tanggal</th><th class="p-2.5">Pengguna</th><th class="p-2.5">Menu</th><th class="p-2.5 text-right">Kalori</th></tr></thead><tbody class="divide-y divide-slate-100">' +
                snap.recentMeals.map(function(m) {
                  return '<tr><td class="p-2.5 font-mono-num whitespace-nowrap">' + esc(m.dateKey) + '</td><td class="p-2.5 truncate max-w-[120px]">' + esc(m.userName) + '</td><td class="p-2.5">' + esc(m.name) + '</td><td class="p-2.5 text-right font-mono-num font-bold">' + m.calories + '</td></tr>';
                }).join('') +
                '</tbody></table></div></div>'
              : '')) +
        '  </div>' +
        '</div>' +
      '</div>';
    }

    function renderPreserveFocus(inputId) {
      var el = document.getElementById(inputId);
      var pos = el ? el.selectionStart : null;
      render();
      var next = document.getElementById(inputId);
      if (next) {
        next.focus();
        if (pos !== null) next.setSelectionRange(pos, pos);
      }
    }

    var GOOGLE_G_SVG = '<svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/><path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/></svg>';

    function render() {
      var root = document.getElementById('app');
      if (!state.user) {
        if (state.detectingGas) {
          root.innerHTML =
            '<div class="min-h-screen flex items-center justify-center px-4 py-10">' +
            '  <div class="ios-glass-strong rounded-[30px] p-7 w-full max-w-sm text-center space-y-3">' +
            '    <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-sky-500 animate-spin mx-auto"></div>' +
            '    <h1 class="text-xl font-bold text-slate-900">Takar</h1>' +
            '    <p class="text-xs text-slate-600">Mendeteksi akun Google Anda secara otomatis...</p>' +
            '  </div>' +
            '</div>';
          return;
        }
        var det = state.detectedGasUser;
        var savedList = (state.savedGoogleAccounts || []).filter(function(a) {
          return !det || a.email.toLowerCase() !== det.email.toLowerCase();
        });
        root.innerHTML =
          '<div class="min-h-screen flex items-center justify-center px-4 py-10">' +
          '  <div class="ios-glass-strong rounded-[30px] p-6 sm:p-7 w-full max-w-md space-y-5">' +
          '    <div class="text-center space-y-1">' +
          '      <h1 class="text-3xl font-bold tracking-tight text-slate-900">Takar</h1>' +
          '      <p class="text-xs text-slate-600">Pelacak Kalori Harian &middot; ' + BASE_FOODS.length + ' Menu Indonesia</p>' +
          '    </div>' +
          '    <div class="space-y-2.5">' +
                 (det && det.email
                   ? '<button type="button" onclick="startGoogleOneClickLogin(false)" class="w-full min-h-[54px] px-4 py-3 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-md flex items-center gap-3 text-left active:scale-[0.98] transition">' +
                       GOOGLE_G_SVG +
                     '  <div class="min-w-0 flex-1"><div class="text-sm font-semibold text-slate-900 truncate">Lanjutkan sebagai ' + esc(det.firstName || det.name) + '</div><div class="text-xs text-slate-500 truncate">' + esc(det.email) + '</div></div>' +
                     '</button>' +
                     '<button type="button" ' + (state.authBusy ? 'disabled' : '') + ' onclick="startGoogleOneClickLogin(true)" class="w-full min-h-[48px] px-4 rounded-2xl ios-glass hover:bg-white/90 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 active:scale-[0.98] transition">' +
                       (state.authBusy ? 'Membuka pilihan akun Google...' : 'Pilih Akun Google Lain') +
                     '</button>'
                   : '<button type="button" ' + (state.authBusy ? 'disabled' : '') + ' onclick="startGoogleOneClickLogin(true)" class="w-full min-h-[54px] px-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-md text-sm font-semibold text-slate-800 flex items-center justify-center gap-3 active:scale-[0.98] transition">' +
                       GOOGLE_G_SVG +
                     '  <span>' + (state.authBusy ? 'Membuka pilihan akun Google...' : 'Masuk dengan Google (1x Klik)') + '</span>' +
                     '</button>') +
          '    </div>' +
          '    <div class="relative flex items-center justify-center"><div class="w-full border-t border-slate-300/70"></div><span class="px-3 text-[11px] font-medium text-slate-500 shrink-0">atau masuk manual (Nama &amp; PIN)</span><div class="w-full border-t border-slate-300/70"></div></div>' +
          '    <form onsubmit="manualPinLoginSubmit(event)" class="space-y-3">' +
          '      <div><label class="block text-xs font-semibold text-slate-700 mb-1">Nama Pengguna</label><input id="inp-manual-name" required placeholder="Masukkan nama pengguna" class="w-full h-11 px-4 rounded-2xl ios-glass-input text-sm text-slate-800" /></div>' +
          '      <div><label class="block text-xs font-semibold text-slate-700 mb-1">PIN / Password (6 digit)</label><input id="inp-manual-pin" type="password" inputmode="numeric" maxlength="6" required placeholder="&bull;&bull;&bull;&bull;&bull;&bull;" class="w-full h-11 px-4 rounded-2xl ios-glass-input font-mono-num text-sm tracking-[0.3em] text-slate-800" /></div>' +
          '      <button type="submit" class="w-full h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-md active:scale-[0.98] transition">Masuk dengan Nama &amp; PIN &rarr;</button>' +
          '    </form>' +
               (state.authError ? '<p class="text-xs font-medium text-rose-600 bg-rose-50/90 border border-rose-200 rounded-xl px-3 py-2">' + esc(state.authError) + '</p>' : '') +
               (savedList.length > 0
                 ? '<div class="pt-4 border-t border-slate-200/70 space-y-2">' +
                   '  <p class="text-xs font-semibold text-slate-600">Akun Google Terakhir (1x Ketuk)</p>' +
                      savedList.map(function(acc) {
                        var av = acc.photoURL
                          ? '<img src="' + esc(acc.photoURL) + '" referrerpolicy="no-referrer" class="w-9 h-9 rounded-full object-cover border border-white shadow-xs shrink-0" />'
                          : '<div class="w-9 h-9 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white text-xs font-bold flex items-center justify-center shrink-0">' + esc((acc.name || acc.email)[0].toUpperCase()) + '</div>';
                        return '<button type="button" onclick="quickTapSavedGoogle(\\'' + esc(acc.email) + '\\')" class="w-full p-2.5 rounded-2xl bg-white/75 hover:bg-white border border-white flex items-center gap-3 text-left shadow-xs active:scale-[0.98] transition">' +
                          av + '<div class="min-w-0 flex-1"><div class="text-sm font-semibold text-slate-800 truncate">' + esc(acc.name) + '</div><div class="text-[11px] text-slate-500 truncate">' + esc(acc.email) + '</div></div>' +
                        '</button>';
                      }).join('') +
                   '</div>'
                 : '') +
          '  </div>' +
          '</div>';
        return;
      }

      var entries = state.logs[state.selectedDate] || [];
      var totals = totalsOf(entries);
      var initials = (state.user.name || 'U').split(/\\s+/).map(function(w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
      var headerAvatar = state.user.photoURL
        ? '<img src="' + esc(state.user.photoURL) + '" alt="' + esc(state.user.name) + '" referrerpolicy="no-referrer" class="w-10 h-10 rounded-full object-cover border-2 border-white shadow-sm shrink-0" />'
        : '<div class="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white text-xs font-bold flex items-center justify-center border-2 border-white shadow-sm shrink-0">' + esc(initials) + '</div>';
      var days7 = lastNDays(7);

      var dateStrip = (state.tab === 'dashboard' || state.tab === 'catalog')
        ? '<div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-4 pb-0.5">' +
            days7.map(function(dk) {
              var parts = dk.split('-').map(Number);
              var dt = new Date(parts[0], parts[1] - 1, parts[2]);
              var isSel = dk === state.selectedDate;
              var dCal = totalsOf(state.logs[dk] || []).cal;
              return '<button type="button" onclick="state.selectedDate=\\'' + dk + '\\';render()" class="min-w-[54px] min-h-[58px] flex-1 sm:flex-initial sm:min-w-[68px] px-2 py-2 rounded-2xl flex flex-col items-center justify-center border transition active:scale-95 ' + (isSel ? 'bg-slate-900 text-white border-slate-900 shadow-md' : 'ios-glass text-slate-700 hover:bg-white/80') + '">' +
                '<span class="text-[10px] font-medium opacity-75">' + (dk === todayKey() ? 'Hari Ini' : DAY_SHORT[dt.getDay()]) + '</span>' +
                '<span class="font-mono-num text-sm font-bold leading-tight mt-0.5">' + parts[2] + '</span>' +
                '<span class="font-mono-num text-[9px] mt-0.5 ' + (isSel ? 'text-emerald-300' : 'text-emerald-700') + '">' + (dCal > 0 ? Math.round(dCal) : '&middot;') + '</span>' +
              '</button>';
            }).join('') +
          '</div>'
        : '';

      var bodyHtml = state.tab === 'dashboard' ? renderDashboard(entries, totals)
        : state.tab === 'history' ? renderHistory()
        : state.tab === 'catalog' ? renderCatalog()
        : renderTarget();

      var navBtn = function(id, label, svg) {
        var act = state.tab === id;
        return '<button type="button" onclick="state.tab=\\'' + id + '\\';render()" class="min-w-[66px] min-h-[48px] px-3 rounded-[22px] flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ' + (act ? 'bg-slate-900 text-white shadow-md' : 'text-slate-600 hover:text-slate-900') + '">' +
          svg + '<span class="text-[10px] font-semibold">' + label + '</span></button>';
      };

      root.innerHTML =
        '<div class="mx-auto w-full max-w-5xl px-4 sm:px-6 pt-4 pb-28">' +
        '  <header class="flex items-center justify-between gap-3 mb-5">' +
        '    <div class="flex items-center gap-3 min-w-0">' +
               headerAvatar +
        '      <div class="min-w-0"><h1 class="text-lg sm:text-xl font-bold tracking-tight text-slate-900 leading-tight">Takar</h1><p class="text-xs font-medium text-slate-600 truncate">Halo, <strong class="text-slate-900">' + esc(state.user.firstName || state.user.name) + '</strong>' + (state.user.email ? ' <span class="hidden sm:inline text-slate-500">&middot; ' + esc(state.user.email) + '</span>' : '') + '</p></div>' +
        '    </div>' +
        '    <div class="flex items-center gap-2 shrink-0">' +
        '      <button type="button" onclick="pullRealtimeSync(true, true)" title="Sinkronkan Sekarang" aria-label="Sinkronkan Sekarang" class="min-w-[42px] min-h-[42px] rounded-2xl ios-glass text-sm font-bold text-slate-700 hover:text-slate-950 active:scale-95 transition flex items-center justify-center">' + (state.syncingNow ? '<span class="inline-block animate-spin">&#x21BB;</span>' : '&#x21BB;') + '</button>' +
               (isSuperAdmin() ? '<button type="button" onclick="openAdminModal()" class="min-h-[42px] px-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-md active:scale-95 transition">Admin &amp; Database</button>' : '') +
        '      <button type="button" onclick="logoutUser()" class="min-h-[42px] px-3.5 rounded-2xl ios-glass text-xs font-semibold text-slate-700 hover:text-slate-950 active:scale-95 transition">Keluar</button>' +
        '    </div>' +
        '  </header>' +
           dateStrip +
        '  <main>' + bodyHtml + '</main>' +
        '</div>' +
        (state.toast ? '<div class="fixed left-4 right-4 bottom-24 z-40 flex justify-center pointer-events-none"><div class="pointer-events-auto max-w-md w-full ios-glass-nav rounded-2xl px-4 py-3 flex items-center justify-between gap-3"><span class="text-xs sm:text-sm font-semibold text-slate-800">' + esc(state.toast.message) + '</span>' + (state.toast.undo ? '<button type="button" onclick="undoDelete()" class="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shrink-0">Urungkan</button>' : '') + '</div></div>' : '') +
        '<nav aria-label="Navigasi Utama" class="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 ios-glass-nav rounded-[30px] p-1.5 flex items-center gap-1.5">' +
           navBtn('dashboard', 'Hari Ini', '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>') +
           navBtn('history', 'Riwayat', '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>') +
        '  <button type="button" onclick="openPicker()" aria-label="Tambah Makanan" class="w-13 h-13 min-w-[52px] min-h-[52px] -my-2 mx-1 rounded-full bg-gradient-to-br from-emerald-500 to-sky-500 text-white text-2xl font-semibold flex items-center justify-center shadow-lg shadow-sky-500/30 active:scale-95 transition">+</button>' +
           navBtn('catalog', 'Menu', '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>') +
           navBtn('target', 'Target', '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>') +
        '</nav>' +
        renderPickerModal() +
        renderDetailModal(entries) +
        renderAdminModal();
    }
    render();
  <` + `/script>
</body>
</html>
`;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
