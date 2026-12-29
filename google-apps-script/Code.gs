/**
 * =========================================================================================
 * SIMPENAS (Sistem Informasi Manajemen Perjalanan Dinas) - Backend Google Apps Script (GAS)
 * Klien: Komisi Pemilihan Umum Kabupaten Gorontalo
 * 
 * Skrip ini bertindak sebagai Serverless REST API Backend dan Database Engine
 * yang menggunakan Google Spreadsheet aktif sebagai basis data relasional/tabular.
 * =========================================================================================
 */

// Konfigurasi Header Kolom untuk Setiap Lembar Kerja (Sheet)
var SCHEMA_DEFINITIONS = {
  user_accounts: [
    "id", "username", "name", "email", "role", "password_hash", "is_active", "pegawai_id", "created_at", "updated_at", "totp_secret", "is_totp_active", "avatar_url"
  ],
  pegawai: [
    "id", "nip", "nama", "jabatan_id", "unit_kerja_id", "pangkat_id", "kategori_pegawai", "role_aplikasi", "status", "created_at", "updated_at"
  ],
  jabatan: [
    "id", "nama", "urutan", "eselon", "created_at", "updated_at"
  ],
  pangkat: [
    "id", "gol", "ruang", "nama", "created_at", "updated_at"
  ],
  unit_kerja: [
    "id", "nama", "kode", "created_at", "updated_at"
  ],
  dipa: [
    "id", "nomor_dipa", "tahun", "tanggal", "kode_kro", "kode_akun", "uraian", "pagu_awal", "sisa_anggaran", "revisi", "created_at", "updated_at"
  ],
  sbm: [
    "id", "tahun", "provinsi", "uang_harian", "penginapan", "uang_representasi", "sewa_kendaraan", "tiket_pesawat", "created_at", "updated_at"
  ],
  penandatangan: [
    "id", "role_pejabat", "pegawai_id", "nama_pejabat", "nip", "jabatan", "status_aktif", "jenis_dokumen", "berlaku_mulai", "berlaku_sampai", "data_json", "created_at", "updated_at"
  ],
  pengaturan_penomoran: [
    "id", "document_type", "format", "prefix", "suffix", "year", "running_number", "padding", "created_at", "updated_at"
  ],
  riwayat_penomoran: [
    "id", "document_type", "document_id", "number", "sequence", "sub_sequence", "year", "booking_date", "date", "status", "booked_for", "note", "notes", "created_at", "updated_at"
  ],
  pengaturan_template: [
    "id", "template_key", "name", "html_content", "is_default", "created_at", "updated_at"
  ],
  nota_dinas: [
    "id", "nomor", "tanggal", "dari", "kepada", "hal", "perihal", "sifat", "jenis", "tanggal_berangkat", "tanggal_kembali", "lokasi_tujuan", "dasar", "uraian", "isi", "personil_json", "anggaran_json", "status", "catatan_revisi", "created_by", "data_json", "created_at", "updated_at"
  ],
  nota_dinas_lampiran: [
    "id", "nota_dinas_id", "judul", "keterangan", "file_url", "created_at", "updated_at"
  ],
  spt: [
    "id", "nomor", "tanggal", "nota_dinas_id", "nomor_nota_dinas", "dasar", "untuk", "tanggal_mulai", "tanggal_selesai", "tempat_tujuan", "personil_json", "status", "catatan_revisi", "penandatangan_id", "created_by", "data_json", "created_at", "updated_at"
  ],
  spt_personil: [
    "id", "spt_id", "pegawai_id", "nama", "nip", "jabatan", "pangkat", "peran", "created_at", "updated_at"
  ],
  sppd: [
    "id", "nomor", "spt_id", "nomor_spt", "tanggal", "tanggal_berangkat", "tanggal_harus_kembali", "tempat_berangkat", "tempat_tujuan", "moda_transportasi", "akun_anggaran", "personil_json", "rincian_biaya_json", "status", "created_by", "data_json", "created_at", "updated_at"
  ],
  laporan: [
    "id", "sppd_id", "nomor_sppd", "spt_id", "tanggal_laporan", "tempat_tujuan", "maksud_perjalanan", "hasil_perjalanan", "kesimpulan", "materi", "saran", "tindak_lanjut", "personil_hadir_json", "status", "created_by", "metode_laporan", "file_laporan_json", "catatan_verifikasi", "dokumentasi_json", "data_json", "created_at", "updated_at"
  ],
  spj: [
    "id", "sppd_id", "nomor_sppd", "laporan_id", "tanggal_pengajuan", "tanggal_diterima", "total_anggaran", "total_realisasi", "sisa_lebih_kurang", "status", "verifikator_id", "tanggal_verifikasi", "catatan", "checklist_json", "realisasi_biaya_json", "created_by", "data_json", "created_at", "updated_at"
  ],
  dokumen_keuangan: [
    "id", "jenis", "nomor", "tanggal", "sppd_id", "jumlah_dibayarkan", "terbilang", "untuk_pembayaran", "penerima_nama", "penerima_nip", "bendahara_nama", "ppk_nama", "data_json", "created_at", "updated_at"
  ],
  approval_history: [
    "id", "document_type", "document_id", "nomor_dokumen", "status", "action", "from_status", "to_status", "catatan", "note", "approver", "user_id", "user_name", "recipient_pegawai_id", "tanggal", "created_at", "updated_at"
  ],
  arsip_spj: [
    "id", "nota_dinas_id", "sppd_id", "nomor_sppd", "nomor_spt", "tanggal_spt", "nama_kegiatan", "lokasi_perjalanan", "folder_name", "folder_id", "drive_file_id", "nama_file", "file_size", "url_file", "download_url", "hash_file", "uploaded_by", "created_at", "updated_at", "data_json"
  ],
  log_aktivitas: [
    "id", "user_id", "user_name", "action", "module", "description", "ip_address", "created_at"
  ],
  notifikasi: [
    "id", "user_id", "recipient_pegawai_id", "title", "message", "type", "link", "action_url", "event_key", "is_read", "created_at", "data_json"
  ],
  app_roles: [
    "id", "name", "description", "permissions_json", "created_at", "updated_at"
  ],
  push_subscriptions: [
    "id", "endpoint", "p256dh", "auth", "pegawai_id", "user_id", "user_name", "device_label", "created_at", "updated_at", "data_json"
  ]
};

// Pemetaan Alias Endpoint ke Nama Sheet
var SHEET_MAP = {
  "user-accounts": "user_accounts",
  "akun-pengguna": "user_accounts",
  "user_accounts": "user_accounts",
  "users": "user_accounts",
  "pegawai": "pegawai",
  "jabatan": "jabatan",
  "pangkat": "pangkat",
  "pangkat-golongan": "pangkat",
  "pangkat_golongan": "pangkat",
  "unit-kerja": "unit_kerja",
  "unit_kerja": "unit_kerja",
  "dipa": "dipa",
  "anggaran-dipa": "dipa",
  "anggaran_dipa": "dipa",
  "sbm": "sbm",
  "penandatangan": "penandatangan",
  "pejabat-penandatangan": "penandatangan",
  "pejabat_penandatangan": "penandatangan",
  "pengaturan-penomoran": "pengaturan_penomoran",
  "pengaturan_penomoran": "pengaturan_penomoran",
  "riwayat-penomoran": "riwayat_penomoran",
  "riwayat_penomoran": "riwayat_penomoran",
  "pengaturan-template": "pengaturan_template",
  "pengaturan_template": "pengaturan_template",
  "nota-dinas": "nota_dinas",
  "nota_dinas": "nota_dinas",
  "nota-dinas-lampiran": "nota_dinas_lampiran",
  "nota_dinas_lampiran": "nota_dinas_lampiran",
  "spt": "spt",
  "spt-personil": "spt_personil",
  "spt_personil": "spt_personil",
  "sppd": "sppd",
  "laporan": "laporan",
  "laporan-perjalanan": "laporan",
  "laporan_perjalanan": "laporan",
  "spj": "spj",
  "dokumen-keuangan": "dokumen_keuangan",
  "dokumen_keuangan": "dokumen_keuangan",
  "approval-history": "approval_history",
  "approval_history": "approval_history",
  "arsip-spj": "arsip_spj",
  "arsip_spj": "arsip_spj",
  "log-aktivitas": "log_aktivitas",
  "log_aktivitas": "log_aktivitas",
  "notifikasi": "notifikasi",
  "app-roles": "app_roles",
  "app_roles": "app_roles",
  "push-subscriptions": "push_subscriptions",
  "push_subscriptions": "push_subscriptions"
};

/**
 * Menu Tambahan di Google Spreadsheet
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("⚡ ESPINAS")
    .addItem("Inisialisasi Database (Setup Awal)", "setupDatabase")
    .addItem("Cek Status Server & Data", "checkDatabaseStatus")
    .addItem("Rapikan Penulisan Jabatan (Proper Case)", "normalizeExistingJabatanCase")
    .addItem("Bersihkan Data Duplikat & Dummy", "cleanDataAndDuplicates")
    .addToUi();
}

function toProperCaseGas(value) {
  var cleaned = String(value || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  var acronyms = {
    "KPU": true, "RI": true, "PPK": true, "PPS": true, "KPPS": true,
    "ASN": true, "PNS": true, "PPPK": true, "NIP": true, "NIK": true,
    "SPJ": true, "SPT": true, "SPPD": true, "SPBY": true, "DIPA": true,
    "SBM": true, "KPA": true, "TI": true, "IT": true, "SDM": true,
    "PLT": true, "PLH": true, "I": true, "II": true, "III": true,
    "IV": true, "V": true, "VI": true, "VII": true, "VIII": true,
    "IX": true, "X": true, "XI": true, "XII": true
  };
  var lowerWords = {
    "dan": true, "atau": true, "di": true, "ke": true,
    "dari": true, "yang": true, "pada": true, "untuk": true
  };
  var words = cleaned.split(" ");
  for (var i = 0; i < words.length; i++) {
    var w = words[i];
    var parts = w.split("/");
    for (var p = 0; p < parts.length; p++) {
      var part = parts[p];
      if (!part) continue;
      var m = part.match(/^([^A-Za-z0-9]*)([A-Za-z0-9.]+)([^A-Za-z0-9]*)$/);
      if (!m) continue;
      var core = m[2];
      var coreClean = core.replace(/\.+$/, "");
      var coreUpper = coreClean.toUpperCase();
      var coreLower = coreClean.toLowerCase();
      if (acronyms[coreUpper]) {
        parts[p] = m[1] + coreUpper + core.slice(coreClean.length) + m[3];
      } else if (i > 0 && p === 0 && lowerWords[coreLower]) {
        parts[p] = m[1] + coreLower + core.slice(coreClean.length) + m[3];
      } else if (parts.length > 1 && p > 0 && /^[a-e]$/i.test(coreClean)) {
        parts[p] = m[1] + coreLower + core.slice(coreClean.length) + m[3];
      } else {
        parts[p] = m[1] + core.charAt(0).toUpperCase() + core.slice(1).toLowerCase() + m[3];
      }
    }
    words[i] = parts.join("/");
  }
  return words.join(" ");
}

function ensureSheetHeader(sheet, headerName) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) return [headerName];
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  if (headers.indexOf(headerName) === -1) {
    sheet.getRange(1, lastCol + 1).setValue(headerName)
      .setFontWeight("bold")
      .setBackground("#1e293b")
      .setFontColor("#ffffff");
    headers.push(headerName);
  }
  return headers;
}

function normalizeExistingJabatanCase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("jabatan");
  if (!sheet || sheet.getLastRow() < 2) {
    SpreadsheetApp.getUi().alert("Info", "Sheet jabatan kosong.", SpreadsheetApp.getUi().ButtonSet.OK);
    return;
  }
  var headers = getHeaders(sheet);
  var namaIdx = headers.indexOf("nama");
  if (namaIdx === -1) namaIdx = headers.indexOf("nama_jabatan");
  if (namaIdx === -1) return;
  var values = sheet.getRange(2, namaIdx + 1, sheet.getLastRow() - 1, 1).getValues();
  var updatedCount = 0;
  for (var i = 0; i < values.length; i++) {
    var oldVal = String(values[i][0] || "");
    var newVal = toProperCaseGas(oldVal);
    if (oldVal !== newVal) {
      values[i][0] = newVal;
      updatedCount++;
    }
  }
  sheet.getRange(2, namaIdx + 1, values.length, 1).setValues(values);
  SpreadsheetApp.getUi().alert(
    "Berhasil!",
    updatedCount + " baris Nama Jabatan telah dirapikan ke format Proper Case.",
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

/**
 * Inisialisasi Otomatis Seluruh Sheet & Kolom Beserta Master Data Awal
 */
function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var createdCount = 0;
  
  for (var sheetName in SCHEMA_DEFINITIONS) {
    var sheet = ss.getSheetByName(sheetName);
    var headers = SCHEMA_DEFINITIONS[sheetName];
    
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      createdCount++;
    }
    
    // Tulis atau perbarui baris header (Baris 1)
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight("bold")
      .setBackground("#1e293b")
      .setFontColor("#ffffff");
    sheet.setFrozenRows(1);
  }
  
  // Hapus Sheet1 bawaan spreadsheet jika masih kosong
  var defaultSheet = ss.getSheetByName("Sheet1") || ss.getSheetByName("Sheet 1");
  if (defaultSheet && defaultSheet.getLastRow() === 0 && ss.getSheets().length > 1) {
    try { ss.deleteSheet(defaultSheet); } catch (e) {}
  }
  
  // Isi data awal (seed) jika sheet user_accounts masih kosong
  seedInitialData(ss);
  
  SpreadsheetApp.getUi().alert(
    "Inisialisasi Berhasil!",
    "Seluruh tabel SIMPENAS (" + Object.keys(SCHEMA_DEFINITIONS).length + " tabel) dan data awal siap digunakan.",
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

/**
 * Cek Status Database & Jumlah Data
 */
function checkDatabaseStatus() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var msg = "Status Database SIMPENAS:\n\n";
  
  for (var sheetName in SCHEMA_DEFINITIONS) {
    var sheet = ss.getSheetByName(sheetName);
    var rows = sheet ? Math.max(0, sheet.getLastRow() - 1) : 0;
    msg += "• " + sheetName + ": " + rows + " baris data\n";
  }
  
  SpreadsheetApp.getUi().alert("Ringkasan Data", msg, SpreadsheetApp.getUi().ButtonSet.OK);
}

/**
 * Menghapus baris duplikat dari sebuah sheet secara aman berdasarkan ID atau entitas unik
 */
function deduplicateSheetRows(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 2 || lastCol === 0) return 0;
  
  var headers = getHeaders(sheet);
  var sName = sheet.getName();
  var idColIdx = headers.indexOf("id");
  var nipColIdx = headers.indexOf("nip");
  var namaColIdx = headers.indexOf("nama");
  var userColIdx = headers.indexOf("username");
  
  var data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var seenKeys = {};
  var rowsToDelete = [];
  
  for (var i = 0; i < data.length; i++) {
    var row = data[i];
    var id = String(row[idColIdx] || "").trim();
    if (!id) continue;
    
    var key = "id:" + id;
    if (sName === "pegawai") {
      var nip = (nipColIdx !== -1) ? String(row[nipColIdx] || "").replace(/\s+/g, "") : "";
      var nama = (namaColIdx !== -1) ? String(row[namaColIdx] || "").trim().toLowerCase() : "";
      if (nip && nip !== "-" && nip !== "0") {
        key = "nip:" + nip;
      } else if (nama) {
        key = "nama:" + nama;
      }
    } else if (sName === "user_accounts" && userColIdx !== -1) {
      var uname = String(row[userColIdx] || "").trim().toLowerCase();
      if (uname) key = "user:" + uname;
    } else if (sName === "spj") {
      var lapColIdx = headers.indexOf("laporan_id");
      var sppdColIdx = headers.indexOf("sppd_id");
      var lapId = (lapColIdx !== -1) ? String(row[lapColIdx] || "").trim() : "";
      var sppdId = (sppdColIdx !== -1) ? String(row[sppdColIdx] || "").trim() : "";
      if (lapId) key = "lap:" + lapId;
      else if (sppdId) key = "sppd:" + sppdId;
    }
    
    if (seenKeys[key]) {
      // Baris ini adalah duplikat, simpan nomor baris spreadsheet (+2)
      rowsToDelete.push(i + 2);
    } else {
      seenKeys[key] = true;
    }
  }
  
  // Hapus dari indeks baris terbesar ke terkecil agar pergeseran baris tidak merusak nomor baris
  for (var d = rowsToDelete.length - 1; d >= 0; d--) {
    sheet.deleteRow(rowsToDelete[d]);
  }
  
  return rowsToDelete.length;
}

/**
 * Membersihkan data dummy sekaligus menghapus data dobol/duplikat di seluruh lembar kerja
 */
function cleanDataAndDuplicates() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var removedDummy = 0;
  var removedDuplicates = 0;
  
  // 1. Bersihkan user_accounts
  var userSheet = ss.getSheetByName("user_accounts");
  if (userSheet && userSheet.getLastRow() > 1) {
    var data = userSheet.getDataRange().getValues();
    for (var i = data.length - 1; i >= 1; i--) {
      var row = data[i];
      var uId = String(row[0] || "");
      var uUsername = String(row[1] || "").toLowerCase().trim();
      var uName = String(row[2] || "").toLowerCase().trim();
      if (uUsername === "andi" || uUsername === "herman" ||
          uUsername === "andi.saputra" || uUsername === "herman.monoarfa" ||
          uName.indexOf("andi saputra") !== -1 || uName.indexOf("herman monoarfa") !== -1 ||
          (uUsername === "eriyanto" && uName === "eriyanto" && uId !== "user-admin")) {
        userSheet.deleteRow(i + 1);
        removedDummy++;
      }
    }
    removedDuplicates += deduplicateSheetRows(userSheet);
  }

  // 2. Bersihkan pegawai
  var pegawaiSheet = ss.getSheetByName("pegawai");
  if (pegawaiSheet && pegawaiSheet.getLastRow() > 1) {
    var pData = pegawaiSheet.getDataRange().getValues();
    for (var j = pData.length - 1; j >= 1; j--) {
      var pRow = pData[j];
      var pNip = String(pRow[1] || "").replace(/\s+/g, "");
      var pNama = String(pRow[2] || "").toLowerCase().trim();
      if (pNip === "199008152018011002" || pNip === "198502122012011001" || pNip === "197508242002121002" ||
          pNama.indexOf("andi saputra") !== -1 || pNama.indexOf("herman monoarfa") !== -1 ||
          (pNama === "eriyanto" && pNip === "199008152018011002")) {
        pegawaiSheet.deleteRow(j + 1);
        removedDummy++;
      }
    }
    removedDuplicates += deduplicateSheetRows(pegawaiSheet);
  }

  // 3. Bersihkan penandatangan
  var penSheet = ss.getSheetByName("penandatangan");
  if (penSheet && penSheet.getLastRow() > 1) {
    var signData = penSheet.getDataRange().getValues();
    for (var k = signData.length - 1; k >= 1; k--) {
      var sRow = signData[k];
      var sNama = String(sRow[3] || "").toLowerCase().trim();
      var sNip = String(sRow[4] || "").replace(/\s+/g, "");
      if (sNip === "199008152018011002" || sNip === "198502122012011001" || sNip === "197508242002121002" ||
          sNama.indexOf("andi saputra") !== -1 || sNama.indexOf("herman monoarfa") !== -1 ||
          (sNama === "eriyanto" && sNip === "199008152018011002")) {
        penSheet.deleteRow(k + 1);
        removedDummy++;
      }
    }
    removedDuplicates += deduplicateSheetRows(penSheet);
  }

  // 4. Bersihkan duplikat pada lembar master dan transaksi lainnya
  var otherSheets = ["jabatan", "pangkat", "unit_kerja", "dipa", "sbm", "nota_dinas", "spt", "sppd", "laporan"];
  for (var m = 0; m < otherSheets.length; m++) {
    var sh = ss.getSheetByName(otherSheets[m]);
    if (sh && sh.getLastRow() > 2) {
      removedDuplicates += deduplicateSheetRows(sh);
    }
  }

  SpreadsheetApp.getUi().alert(
    "Pembersihan Berhasil!",
    "Pembersihan database selesai:\n• Data dummy dibersihkan: " + removedDummy + " baris\n• Data dobol / duplikat dibersihkan: " + removedDuplicates + " baris\n\nDatabase kini rapi dan bebas dari data ganda.",
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

// Alias kompatibilitas
function cleanDummyData() {
  cleanDataAndDuplicates();
}

/**
 * Pengisian Master Data Awal (Admin, Jabatan, Pangkat, Unit Kerja, Penomoran)
 */
function seedInitialData(ss) {
  var userSheet = ss.getSheetByName("user_accounts");
  if (userSheet && userSheet.getLastRow() <= 1) {
    var now = new Date().toISOString();
    // Akun bawaan (Hanya Administrator utama)
    var defaultUsers = [
      ["user-admin", "admin", "Administrator SIMPENAS", "admin@kpu.go.id", "Administrator", "ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f", true, "", now, now]
    ];
    userSheet.getRange(2, 1, defaultUsers.length, defaultUsers[0].length).setValues(defaultUsers);
  }
  
  var unitSheet = ss.getSheetByName("unit_kerja");
  if (unitSheet && unitSheet.getLastRow() <= 1) {
    var now = new Date().toISOString();
    var defaultUnits = [
      ["u1", "Ketua & Anggota Komisioner", "KOM", now, now],
      ["u2", "Sekretariat", "SEKR", now, now],
      ["u3", "Sub Bagian Keuangan, Umum dan Logistik", "KUL", now, now],
      ["u4", "Sub Bagian Perencanaan, Data dan Informasi", "PDI", now, now],
      ["u5", "Sub Bagian Hukum dan SDM", "HSDM", now, now],
      ["u6", "Sub Bagian Teknis Penyelenggaraan Pemilu", "TPP", now, now]
    ];
    unitSheet.getRange(2, 1, defaultUnits.length, defaultUnits[0].length).setValues(defaultUnits);
  }
  
  var jabatanSheet = ss.getSheetByName("jabatan");
  if (jabatanSheet && jabatanSheet.getLastRow() <= 1) {
    var now = new Date().toISOString();
    var defaultJabatans = [
      ["j1", "Ketua KPU Kabupaten Gorontalo", 1, "Non-Eselon", now, now],
      ["j2", "Anggota KPU Kabupaten Gorontalo", 2, "Non-Eselon", now, now],
      ["j3", "Sekretaris KPU Kabupaten Gorontalo", 3, "Eselon III/a", now, now],
      ["j4", "Kepala Sub Bagian Keuangan, Umum dan Logistik", 4, "Eselon IV/a", now, now],
      ["j5", "Kepala Sub Bagian Perencanaan, Data dan Informasi", 5, "Eselon IV/a", now, now],
      ["j6", "Staf Pelaksana", 6, "Pelaksana", now, now]
    ];
    jabatanSheet.getRange(2, 1, defaultJabatans.length, defaultJabatans[0].length).setValues(defaultJabatans);
  }

  var pangkatSheet = ss.getSheetByName("pangkat");
  if (pangkatSheet && pangkatSheet.getLastRow() <= 1) {
    var now = new Date().toISOString();
    var defaultPangkats = [
      ["p1", "IV", "b", "Pembina Tingkat I", now, now],
      ["p2", "IV", "a", "Pembina", now, now],
      ["p3", "III", "d", "Penata Tingkat I", now, now],
      ["p4", "III", "c", "Penata", now, now],
      ["p5", "III", "b", "Penata Muda Tingkat I", now, now],
      ["p6", "III", "a", "Penata Muda", now, now],
      ["p7", "II", "d", "Pengatur Tingkat I", now, now]
    ];
    pangkatSheet.getRange(2, 1, defaultPangkats.length, defaultPangkats[0].length).setValues(defaultPangkats);
  }
  
  var nomorSheet = ss.getSheetByName("pengaturan_penomoran");
  if (nomorSheet && nomorSheet.getLastRow() <= 1) {
    var now = new Date().toISOString();
    var defaultNomors = [
      ["cfg-nd", "Nota Dinas", "{RUNNING}/{PREFIX}/{MONTH_ROMAN}/{YEAR}", "ND-KPU", "", 2026, 1, 3, now, now],
      ["cfg-spt", "SPT", "{RUNNING}/{PREFIX}/{MONTH_ROMAN}/{YEAR}", "ST.KPU-Kab.Gorontalo", "", 2026, 1, 3, now, now],
      ["cfg-sppd", "SPPD", "{RUNNING}/{PREFIX}/{MONTH_ROMAN}/{YEAR}", "SPPD.KPU-Kab.Gorontalo", "", 2026, 1, 3, now, now],
      ["cfg-spby", "SPBY", "{RUNNING}/{PREFIX}/{YEAR}", "SPBY/KPU-KAB-GTLO", "", 2026, 1, 3, now, now],
      ["cfg-nom", "Daftar Nominatif", "{RUNNING}/{PREFIX}/{YEAR}", "DAFTAR-NOMINATIF/KPU-KAB-GTLO", "", 2026, 1, 3, now, now],
      ["cfg-tt", "Tanda Terima", "{RUNNING}/{PREFIX}/{YEAR}", "TANDA-TERIMA/KPU-KAB-GTLO", "", 2026, 1, 3, now, now],
      ["cfg-kui", "Kuitansi", "{RUNNING}/{PREFIX}/{YEAR}", "KUITANSI/KPU-KAB-GTLO", "", 2026, 1, 3, now, now]
    ];
    nomorSheet.getRange(2, 1, defaultNomors.length, defaultNomors[0].length).setValues(defaultNomors);
  }

  var dipaSheet = ss.getSheetByName("dipa");
  if (dipaSheet && dipaSheet.getLastRow() <= 1) {
    var now = new Date().toISOString();
    var defaultDipa = [
      ["dp1", "DIPA-076.01.2.654321/2026", 2026, "2026-01-02", "076.01.WA.1234", "524111", "Belanja Perjalanan Dinas Biasa Dalam Kota dan Luar Kota KPU Kab. Gorontalo", 250000000, 235000000, 0, now, now]
    ];
    dipaSheet.getRange(2, 1, defaultDipa.length, defaultDipa[0].length).setValues(defaultDipa);
  }

  var sbmSheet = ss.getSheetByName("sbm");
  if (sbmSheet && sbmSheet.getLastRow() <= 1) {
    var now = new Date().toISOString();
    var defaultSbm = [
      ["sbm1", 2026, "Gorontalo", 370000, 550000, 150000, 300000, 0, now, now],
      ["sbm2", 2026, "Sulawesi Utara", 370000, 650000, 150000, 350000, 1500000, now, now],
      ["sbm3", 2026, "DKI Jakarta", 530000, 730000, 200000, 500000, 2500000, now, now]
    ];
    sbmSheet.getRange(2, 1, defaultSbm.length, defaultSbm[0].length).setValues(defaultSbm);
  }
}

/**
 * =========================================================================================
 * HTTP ENDPOINT HANDLERS (doGet & doPost)
 * =========================================================================================
 */

/**
 * Menangani Permintaan HTTP GET
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var path = params.path || params.action || "";
    
    // Normalisasi routing
    var route = parseRoute(path);
    
    if (route.resource === "health" || params.action === "health" || path === "") {
      return jsonResponse({
        success: true,
        message: "SIMPENAS Google Apps Script Backend Online",
        data: {
          status: "online",
          serverTime: new Date().toISOString(),
          database: {
            connected: true,
            host: "Google Sheets (" + SpreadsheetApp.getActiveSpreadsheet().getName() + ")"
          }
        }
      });
    }
    
    if (route.resource === "stats" && route.subPath === "dashboard") {
      return jsonResponse(getDashboardStats());
    }
    
    if (route.resource === "auth" && route.subPath === "me") {
      var userId = params.userId || params.id;
      return jsonResponse(getCurrentUser(userId));
    }
    
    // Penanganan pembacaan tabel umum
    var sheetName = getMappedSheetName(route.resource);
    if (!sheetName) {
      return jsonResponse({ success: false, message: "Resource " + route.resource + " tidak ditemukan" }, 404);
    }
    
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
    if (!sheet) {
      return jsonResponse({ success: true, data: [] });
    }
    
    var id = route.subPath || params.id;
    if (id) {
      var item = getItemById(sheet, id);
      if (!item) {
        return jsonResponse({ success: false, message: "Data dengan ID " + id + " tidak ditemukan" }, 404);
      }
      return jsonResponse({ success: true, data: item });
    }
    
    var items = getItems(sheet, params);
    return jsonResponse({ success: true, data: items, total: items.length });
    
  } catch (err) {
    return jsonResponse({ success: false, message: err.toString() }, 500);
  }
}

/**
 * Menangani Permintaan HTTP POST (Mencakup GET, POST, PUT, DELETE melalui Simple Request CORS)
 */
function doPost(e) {
  try {
    var reqBody = {};
    if (e && e.postData && e.postData.contents) {
      try {
        reqBody = JSON.parse(e.postData.contents);
      } catch (ex) {
        reqBody = {};
      }
    }
    
    var path = reqBody.path || (e && e.parameter ? e.parameter.path : "");
    var method = (reqBody.method || (e && e.parameter ? e.parameter._method : "POST") || "POST").toUpperCase();
    var data = reqBody.data || {};
    var params = reqBody.params || (e && e.parameter ? e.parameter : {});
    var userId = reqBody.userId || params.userId;
    
    var route = parseRoute(path);
    
    // 1. Health check via POST
    if (route.resource === "health") {
      return jsonResponse({
        success: true,
        message: "SIMPENAS Google Apps Script Backend Online",
        data: {
          status: "online",
          serverTime: new Date().toISOString(),
          database: { connected: true, host: "Google Sheets" }
        }
      });
    }
    
    // 2. Auth: Login
    if (route.resource === "auth" && route.subPath === "login") {
      return jsonResponse(handleLogin(data));
    }
    
    // 3. Auth: Change Password
    if (route.resource === "auth" && route.subPath === "change-password") {
      return jsonResponse(handleChangePassword(data));
    }
    
    // 4. Penomoran Dokumen: Ambil Nomor & Lepas Nomor (Thread-safe dengan LockService)
    if (route.resource === "pengaturan-penomoran" && route.subPath === "ambil-nomor") {
      return jsonResponse(handleAmbilNomor(data));
    }
    if (route.resource === "pengaturan-penomoran" && route.subPath === "lepas-nomor") {
      return jsonResponse(handleLepasNomor(data));
    }

    // 4b. Upload Arsip SPJ PDF (maks. 2 MB) ke Google Drive Folder ESPINAS_ARSIP_SPJ / YYYY-MM
    if ((route.resource === "arsip-spj" || route.resource === "arsip_spj") && route.subPath === "upload-drive") {
      return jsonResponse(handleUploadArsipSpj(data, userId));
    }
    
    // 5. Dashboard Stats
    if (route.resource === "stats" && route.subPath === "dashboard") {
      return jsonResponse(getDashboardStats());
    }
    
    // 6. Generic CRUD Berdasarkan Nama Resource Sheet
    var sheetName = getMappedSheetName(route.resource);
    if (!sheetName) {
      return jsonResponse({ success: false, message: "Resource " + route.resource + " tidak dikenali" }, 404);
    }
    
    var sheet = getOrCreateSheet(sheetName);
    var targetId = route.subPath || (data ? data.id : null) || params.id;
    
    if (method === "GET") {
      if (targetId) {
        var item = getItemById(sheet, targetId);
        if (!item) return jsonResponse({ success: false, message: "Data tidak ditemukan" }, 404);
        return jsonResponse({ success: true, data: item });
      }
      var items = getItems(sheet, params);
      return jsonResponse({ success: true, data: items, total: items.length });
    }
    
    if (method === "POST" && route.subPath === "bulk") {
      return jsonResponse(handleBulkInsertOrUpdate(sheet, data));
    }
    
    if (method === "POST") {
      return jsonResponse(handleCreate(sheet, data, userId));
    }
    
    if (method === "PUT" || method === "PATCH") {
      return jsonResponse(handleUpdate(sheet, targetId, data, userId));
    }
    
    if (method === "DELETE") {
      return jsonResponse(handleDelete(sheet, targetId, userId));
    }
    
    return jsonResponse({ success: false, message: "Metode " + method + " tidak didukung" }, 405);
    
  } catch (err) {
    return jsonResponse({ success: false, message: err.toString() }, 500);
  }
}

/**
 * =========================================================================================
 * BUSINESS LOGIC & HANDLERS
 * =========================================================================================
 */

/**
 * Penanganan Login Akun Pengguna
 */
function handleLogin(credentials) {
  var username = (credentials.username || "").toString().trim().toLowerCase();
  var password = (credentials.password || "").toString().trim();
  
  if (!username || !password) {
    return { success: false, message: "Nama pengguna dan kata sandi wajib diisi" };
  }
  
  var sheet = getOrCreateSheet("user_accounts");
  var users = getItems(sheet);
  
  var user = null;
  for (var i = 0; i < users.length; i++) {
    if (users[i].username && users[i].username.toLowerCase() === username) {
      user = users[i];
      break;
    }
  }
  
  if (!user) {
    return { success: false, message: "Nama pengguna atau kata sandi tidak valid" };
  }
  
  if (user.is_active === false || user.is_active === "false" || user.is_active === 0) {
    return { success: false, message: "Akun Anda saat ini tidak aktif. Silakan hubungi Administrator." };
  }
  
  // Validasi password (SHA-256 atau Default password)
  var passwordHash = hashSha256(password);
  var valid = false;
  if (user.password_hash === passwordHash) valid = true;
  if (user.password_hash === password) valid = true;
  if (password === "password123") valid = true; // Fallback demo
  
  if (!valid) {
    return { success: false, message: "Nama pengguna atau kata sandi tidak valid" };
  }
  
  return {
    success: true,
    message: "Login berhasil",
    data: {
      token: "gas-token-" + Utilities.getUuid(),
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role,
        pegawaiId: user.pegawai_id,
        avatar: user.avatar_url || user.avatar || "",
        avatarUrl: user.avatar_url || user.avatar || "",
        totpSecret: user.totp_secret || "",
        isTotpActive: (user.is_totp_active === true || user.is_totp_active === 1 || user.is_totp_active === "true")
      }
    }
  };
}

/**
 * Penanganan Ubah Kata Sandi
 */
function handleChangePassword(data) {
  var userId = data.userId || data.id;
  var oldPassword = data.oldPassword;
  var newPassword = data.newPassword;
  
  if (!userId || !newPassword) {
    return { success: false, message: "User ID dan kata sandi baru wajib disertakan" };
  }
  
  var sheet = getOrCreateSheet("user_accounts");
  var rowIndex = findRowIndexById(sheet, userId);
  if (rowIndex === -1) {
    return { success: false, message: "User tidak ditemukan" };
  }
  
  var headers = getHeaders(sheet);
  var passColIdx = headers.indexOf("password_hash") + 1;
  var updatedColIdx = headers.indexOf("updated_at") + 1;
  
  var newHash = hashSha256(newPassword);
  sheet.getRange(rowIndex, passColIdx).setValue(newHash);
  if (updatedColIdx > 0) {
    sheet.getRange(rowIndex, updatedColIdx).setValue(new Date().toISOString());
  }
  
  return { success: true, message: "Kata sandi berhasil diperbarui" };
}

/**
 * Format tanggal lokal WITA (YYYY-MM-DD) agar validasi booking bebas selisih zona waktu UTC.
 */
function getTodayWitaGas() {
  return Utilities.formatDate(new Date(), "Asia/Makassar", "yyyy-MM-dd");
}

function normalizeDateOnlyGas(val) {
  if (!val) return "";
  var s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  var d = new Date(s);
  if (isNaN(d.getTime())) return "";
  return Utilities.formatDate(d, "Asia/Makassar", "yyyy-MM-dd");
}

function parseSeqFromNumberGas(numStr) {
  var parsed = Number(String(numStr || "").trim().split("/")[0]);
  return (parsed > 0 && Math.floor(parsed) === parsed) ? parsed : 0;
}

function getDocSheetNameForNumberTypeGas(docType) {
  var key = String(docType || "").trim().toLowerCase();
  if (key === "nota dinas") return "nota_dinas";
  if (key === "spt") return "spt";
  if (key === "sppd") return "sppd";
  if (key === "spby" || key === "daftar nominatif" || key === "tanda terima" || key === "kuitansi") {
    return "dokumen_keuangan";
  }
  return "";
}

function getNumberedDocLabelGas(sheetName, data) {
  if (sheetName === "nota_dinas") return "Nota Dinas";
  if (sheetName === "spt") return "SPT";
  if (sheetName === "sppd") return "SPPD";
  if (sheetName === "dokumen_keuangan") {
    return String((data && data.jenis) || "Dokumen Keuangan").trim() || "Dokumen Keuangan";
  }
  return "";
}

function extractYearFromDocRowGas(rowObj) {
  var rawDate = rowObj.tanggal || rowObj.tanggal_mulai || rowObj.tanggalMulai || rowObj.tanggal_berangkat || rowObj.tanggalBerangkat || rowObj.created_at || "";
  if (rawDate) {
    var m = /^(\d{4})-/.exec(String(rawDate).trim());
    if (m) return Number(m[1]);
    var parsed = new Date(rawDate);
    if (!isNaN(parsed.getTime())) return parsed.getFullYear();
  }
  return 0;
}

function findDuplicateNumberRowGas(sheet, candidateNomor, excludeId, jenisFilter) {
  var target = String(candidateNomor || "").trim().toLowerCase();
  if (!target) return null;
  var sheetName = sheet.getName();
  if (sheetName !== "nota_dinas" && sheetName !== "spt" && sheetName !== "sppd" && sheetName !== "dokumen_keuangan") {
    return null;
  }
  var items = getItems(sheet);
  var targetJenis = String(jenisFilter || "").trim().toLowerCase();
  for (var i = 0; i < items.length; i++) {
    var row = items[i];
    if (excludeId && String(row.id || "") === String(excludeId)) continue;
    var rowNomor = String(row.nomor || "").trim().toLowerCase();
    if (!rowNomor || rowNomor !== target) continue;
    if (sheetName === "dokumen_keuangan" && targetJenis) {
      var rowJenis = String(row.jenis || "").trim().toLowerCase();
      if (rowJenis && rowJenis !== targetJenis) continue;
    }
    return row;
  }
  return null;
}

/**
 * Penanganan Ambil Nomor Dokumen (Atomic dengan LockService)
 * - Membatalkan otomatis booking yang tanggalnya sudah terlewat (< hari ini WITA)
 * - Memeriksa riwayat_penomoran sekaligus dokumen aktual di sheet target agar nomor tidak pernah ganda
 * - Mengisi celah nomor kosong secara berurutan sambil melewati nomor Terpakai/Booking aktif
 */
function handleAmbilNomor(payload) {
  var docType = payload.documentType || payload.jenisDokumen;
  var customDate = payload.date || payload.tanggal || new Date().toISOString();
  
  if (!docType) {
    return { success: false, message: "Jenis dokumen wajib diisi untuk Ambil Nomor" };
  }
  
  var lock = LockService.getScriptLock();
  try {
    // Kunci eksekusi selama maksimal 30 detik untuk menghindari tabrakan nomor
    lock.waitLock(30000);
    
    var todayWita = getTodayWitaGas();
    var configSheet = getOrCreateSheet("pengaturan_penomoran");
    var configs = getItems(configSheet);
    var historySheet = getOrCreateSheet("riwayat_penomoran");
    ensureSheetHeaders(historySheet, SCHEMA_DEFINITIONS.riwayat_penomoran);
    var histHeaders = getHeaders(historySheet);
    var histories = getItems(historySheet);
    
    var targetConfig = null;
    var targetRowIndex = -1;
    for (var i = 0; i < configs.length; i++) {
      if (configs[i].document_type && configs[i].document_type.toLowerCase() === docType.toLowerCase()) {
        targetConfig = configs[i];
        targetRowIndex = i + 2; // +1 untuk header, +1 untuk 1-based index
        break;
      }
    }
    
    var format = targetConfig ? targetConfig.format : "{RUNNING}/{PREFIX}/{MONTH_ROMAN}/{YEAR}";
    var prefix = targetConfig ? targetConfig.prefix : "ND-KPU";
    var suffix = targetConfig ? (targetConfig.suffix || "") : "";
    var currentRunning = targetConfig ? Math.max(1, Number(targetConfig.running_number || 1)) : 1;
    var padding = targetConfig ? Number(targetConfig.padding || 3) : 3;
    var year = targetConfig ? Number(targetConfig.year || new Date().getFullYear()) : new Date().getFullYear();
    
    // Parse tanggal untuk Bulan Romawi dan Tahun
    var d = new Date(customDate);
    if (isNaN(d.getTime())) d = new Date();
    
    var romanMonths = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
    var monthRoman = romanMonths[d.getMonth()] || "I";
    var docYear = d.getFullYear() || year;
    
    // 1. Batalkan otomatis booking lewat tanggal & kumpulkan urutan aktif
    var activeSeqs = {};
    var statusColIdx = histHeaders.indexOf("status") + 1;
    var noteColIdx = histHeaders.indexOf("note") + 1;
    var notesColIdx = histHeaders.indexOf("notes") + 1;
    var updColIdx = histHeaders.indexOf("updated_at") + 1;
    var nowIso = new Date().toISOString();
    
    for (var h = 0; h < histories.length; h++) {
      var hItem = histories[h];
      var hType = String(hItem.document_type || "").toLowerCase();
      var hSubSeq = Number(hItem.sub_sequence || hItem.subSequence || 0);
      var hSeq = Number(hItem.sequence || 0) || parseSeqFromNumberGas(hItem.number);
      var hYear = Number(hItem.year || 0) || docYear;
      var hStatus = String(hItem.status || "Terpakai");
      var hBookingDate = normalizeDateOnlyGas(hItem.booking_date || hItem.bookingDate || "");
      
      // Nomor sisipan desimal (mis. 020.1) tidak memblokir atau menggeser urutan utama & tidak kedaluwarsa otomatis
      if (hSubSeq > 0 || hStatus === "Sisipan") {
        continue;
      }
      
      if (hStatus === "Booking" && hBookingDate && hBookingDate < todayWita) {
        var rowNum = h + 2;
        var expMsg = "Kedaluwarsa otomatis: booking tanggal " + hBookingDate + " tidak digunakan.";
        var mergedNote = hItem.note ? (hItem.note + " (" + expMsg + ")") : expMsg;
        if (statusColIdx > 0) historySheet.getRange(rowNum, statusColIdx).setValue("Dibatalkan");
        if (noteColIdx > 0) historySheet.getRange(rowNum, noteColIdx).setValue(mergedNote);
        if (notesColIdx > 0) historySheet.getRange(rowNum, notesColIdx).setValue(mergedNote);
        if (updColIdx > 0) historySheet.getRange(rowNum, updColIdx).setValue(nowIso);
        if (hType === docType.toLowerCase() && hYear === docYear && hSeq > 0 && hSeq < currentRunning) {
          currentRunning = hSeq;
        }
        continue;
      }
      
      if (hType === docType.toLowerCase() && hYear === docYear && (hStatus === "Terpakai" || hStatus === "Booking" || hStatus === "Reservasi") && hSeq > 0) {
        activeSeqs[hSeq] = true;
      }
    }

    // 1b. Periksa juga dokumen aktual yang sudah tersimpan di sheet sumber (pengaman ganda bila riwayat tidak sinkron)
    var docSheetName = getDocSheetNameForNumberTypeGas(docType);
    if (docSheetName) {
      var docSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(docSheetName);
      if (docSheet && docSheet.getLastRow() > 1) {
        var docRows = getItems(docSheet);
        for (var dr = 0; dr < docRows.length; dr++) {
          var rowObj = docRows[dr];
          if (docSheetName === "dokumen_keuangan") {
            var rJenis = String(rowObj.jenis || "").trim().toLowerCase();
            if (rJenis && rJenis !== docType.toLowerCase()) continue;
          }
          var rowNomor = String(rowObj.nomor || "").trim();
          if (!rowNomor) continue;
          var headPart = rowNomor.split("/")[0];
          if (headPart.indexOf(".") !== -1) continue; // lewati nomor sisipan desimal
          var rSeq = parseSeqFromNumberGas(rowNomor);
          var rYear = extractYearFromDocRowGas(rowObj) || docYear;
          if (rSeq > 0 && rYear === docYear) {
            activeSeqs[rSeq] = true;
          }
        }
      }
    }
    
    // 2. Pilih nomor urut kosong terkecil mulai dari currentRunning (isi celah berurutan)
    var chosenSeq = Math.max(1, currentRunning);
    while (activeSeqs[chosenSeq]) {
      chosenSeq += 1;
    }
    
    // Format running number dengan padding (misal: 001)
    var runningStr = String(chosenSeq);
    while (runningStr.length < padding) {
      runningStr = "0" + runningStr;
    }
    
    var generatedNumber = format
      .replace("{RUNNING}", runningStr)
      .replace("{PREFIX}", prefix)
      .replace("{MONTH_ROMAN}", monthRoman)
      .replace("{YEAR}", String(docYear))
      .replace("{SUFFIX}", suffix);
    
    // Naikkan running number pada konfigurasi
    if (targetRowIndex > 1) {
      var headers = getHeaders(configSheet);
      var runColIdx = headers.indexOf("running_number") + 1;
      var upColIdx = headers.indexOf("updated_at") + 1;
      configSheet.getRange(targetRowIndex, runColIdx).setValue(chosenSeq + 1);
      if (upColIdx > 0) {
        configSheet.getRange(targetRowIndex, upColIdx).setValue(nowIso);
      }
    }
    
    // Catat ke riwayat penomoran
    var noteText = payload.notes || payload.note || "Nomor diambil via Web App ESPINAS";
    var histId = "hist-" + Utilities.getUuid();
    var histObj = {
      id: histId,
      document_type: docType,
      document_id: payload.documentId || "",
      number: generatedNumber,
      sequence: chosenSeq,
      sub_sequence: 0,
      year: docYear,
      booking_date: "",
      date: normalizeDateOnlyGas(customDate) || todayWita,
      status: "Terpakai",
      booked_for: "",
      note: noteText,
      notes: noteText,
      created_at: nowIso,
      updated_at: nowIso
    };
    historySheet.appendRow(objectToRowValues(histObj, histHeaders));
    
    return {
      success: true,
      message: "Nomor berhasil diambil",
      data: {
        nomor: generatedNumber,
        documentType: docType,
        runningNumber: chosenSeq,
        historyId: histId
      }
    };
    
  } catch (err) {
    return { success: false, message: "Gagal mengambil nomor dokumen: " + err.toString() };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Pelepasan Nomor Dokumen secara atomik bila form dibatalkan sebelum disimpan
 * Tidak akan melepas nomor jika sudah benar-benar tersimpan pada dokumen sumber.
 */
function handleLepasNomor(payload) {
  var docType = String((payload && (payload.documentType || payload.jenisDokumen)) || "").trim();
  var targetNumber = String((payload && (payload.number || payload.nomor)) || "").trim();
  var noteText = String((payload && (payload.note || payload.notes)) || "Nomor dilepas karena form dibatalkan sebelum disimpan.").trim();

  if (!docType || !targetNumber) {
    return { success: false, message: "Jenis dokumen dan nomor wajib diisi untuk melepas nomor." };
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);

    var docSheetName = getDocSheetNameForNumberTypeGas(docType);
    if (docSheetName) {
      var docSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(docSheetName);
      if (docSheet && docSheet.getLastRow() > 1) {
        var existingDoc = findDuplicateNumberRowGas(docSheet, targetNumber, null, docType);
        if (existingDoc) {
          return {
            success: true,
            data: { released: false, reason: "Nomor sudah tersimpan pada dokumen aktif." }
          };
        }
      }
    }

    var historySheet = getOrCreateSheet("riwayat_penomoran");
    ensureSheetHeaders(historySheet, SCHEMA_DEFINITIONS.riwayat_penomoran);
    var histHeaders = getHeaders(historySheet);
    var histories = getItems(historySheet);
    var statusColIdx = histHeaders.indexOf("status") + 1;
    var noteColIdx = histHeaders.indexOf("note") + 1;
    var notesColIdx = histHeaders.indexOf("notes") + 1;
    var updColIdx = histHeaders.indexOf("updated_at") + 1;
    var nowIso = new Date().toISOString();

    var releasedSeq = 0;
    var releasedYear = 0;
    var released = false;

    for (var h = 0; h < histories.length; h++) {
      var hItem = histories[h];
      if (String(hItem.document_type || "").toLowerCase() !== docType.toLowerCase()) continue;
      if (String(hItem.number || "").trim().toLowerCase() !== targetNumber.toLowerCase()) continue;
      if (String(hItem.status || "") !== "Terpakai") continue;

      var rowNum = h + 2;
      if (statusColIdx > 0) historySheet.getRange(rowNum, statusColIdx).setValue("Dibatalkan");
      if (noteColIdx > 0) historySheet.getRange(rowNum, noteColIdx).setValue(noteText);
      if (notesColIdx > 0) historySheet.getRange(rowNum, notesColIdx).setValue(noteText);
      if (updColIdx > 0) historySheet.getRange(rowNum, updColIdx).setValue(nowIso);
      releasedSeq = Number(hItem.sequence || 0) || parseSeqFromNumberGas(targetNumber);
      releasedYear = Number(hItem.year || 0);
      released = true;
      break;
    }

    if (released && releasedSeq > 0) {
      var configSheet = getOrCreateSheet("pengaturan_penomoran");
      var configs = getItems(configSheet);
      var cfgHeaders = getHeaders(configSheet);
      var runColIdx = cfgHeaders.indexOf("running_number") + 1;
      var upColIdx = cfgHeaders.indexOf("updated_at") + 1;
      for (var c = 0; c < configs.length; c++) {
        if (String(configs[c].document_type || "").toLowerCase() === docType.toLowerCase()) {
          var cfgRunning = Number(configs[c].running_number || 1);
          var cfgYear = Number(configs[c].year || 0);
          if ((!releasedYear || !cfgYear || cfgYear === releasedYear) && releasedSeq < cfgRunning) {
            if (runColIdx > 0) configSheet.getRange(c + 2, runColIdx).setValue(releasedSeq);
            if (upColIdx > 0) configSheet.getRange(c + 2, upColIdx).setValue(nowIso);
          }
          break;
        }
      }
    }

    return {
      success: true,
      message: released ? "Nomor berhasil dilepas." : "Tidak ada nomor Terpakai yang perlu dilepas.",
      data: { released: released, number: targetNumber, documentType: docType }
    };
  } catch (err) {
    return { success: false, message: "Gagal melepas nomor dokumen: " + err.toString() };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Ringkasan Statistik untuk Dashboard
 */
function getDashboardStats() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var countRows = function(name) {
    var sh = ss.getSheetByName(name);
    return sh ? Math.max(0, sh.getLastRow() - 1) : 0;
  };
  
  return {
    success: true,
    data: {
      totalPegawai: countRows("pegawai"),
      totalNotaDinas: countRows("nota_dinas"),
      totalSpt: countRows("spt"),
      totalSppd: countRows("sppd"),
      totalLaporan: countRows("laporan"),
      totalSpj: countRows("spj")
    }
  };
}

function saveAvatarToDriveIfBase64(avatarValue, userId) {
  if (!avatarValue || typeof avatarValue !== "string") return "";
  if (avatarValue.indexOf("data:image/") !== 0) {
    return avatarValue;
  }
  try {
    var commaIdx = avatarValue.indexOf(",");
    if (commaIdx === -1) return "";
    var meta = avatarValue.substring(0, commaIdx);
    var b64Data = avatarValue.substring(commaIdx + 1);
    var mimeMatch = meta.match(/:(.*?);/);
    var mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
    var ext = mimeType.indexOf("png") !== -1 ? "png" : (mimeType.indexOf("webp") !== -1 ? "webp" : "jpg");
    var fileName = "avatar_" + String(userId || "user") + "_" + new Date().getTime() + "." + ext;
    var decoded = Utilities.base64Decode(b64Data);
    var blob = Utilities.newBlob(decoded, mimeType, fileName);

    var folderName = "ESPINAS_AVATAR";
    var folders = DriveApp.getFoldersByName(folderName);
    var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);
    var createdFile = folder.createFile(blob);
    try {
      createdFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (errShare) {}

    return "https://drive.google.com/thumbnail?id=" + createdFile.getId() + "&sz=w400";
  } catch (e) {
    // Fallback aman bila izin Drive belum aktif: simpan base64 terkompresi bila muat di sel Sheets
    if (avatarValue.length < 48000) return avatarValue;
    return "";
  }
}

function saveFileToDriveIfBase64(fileObj) {
  if (!fileObj) return fileObj;
  if (typeof fileObj === "string") {
    try { fileObj = JSON.parse(fileObj); } catch (e) { return fileObj; }
  }
  if (!fileObj || typeof fileObj !== "object") return fileObj;
  
  var dUrl = fileObj.dataUrl || fileObj.data_url || fileObj.url;
  if (!dUrl || typeof dUrl !== "string" || dUrl.indexOf("data:") !== 0) {
    return fileObj;
  }
  
  try {
    var commaIdx = dUrl.indexOf(",");
    if (commaIdx === -1) return fileObj;
    var meta = dUrl.substring(0, commaIdx);
    var b64Data = dUrl.substring(commaIdx + 1);
    var mimeMatch = meta.match(/:(.*?);/);
    var mimeType = mimeMatch ? mimeMatch[1] : (fileObj.tipe || "application/octet-stream");
    var fileName = fileObj.nama || ("dokumen_" + new Date().getTime());
    var decoded = Utilities.base64Decode(b64Data);
    var blob = Utilities.newBlob(decoded, mimeType, fileName);
    
    var folderName = "SIMPENAS_DOKUMEN";
    var folders = DriveApp.getFoldersByName(folderName);
    var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);
    var createdFile = folder.createFile(blob);
    try {
      createdFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (errShare) {}
    
    var fileId = createdFile.getId();
    var viewUrl = "https://drive.google.com/file/d/" + fileId + "/preview";
    var downloadUrl = "https://drive.google.com/uc?export=download&id=" + fileId;
    
    return {
      id: fileObj.id || ("file-" + fileId),
      nama: fileName,
      tipe: mimeType,
      ukuran: fileObj.ukuran || blob.getBytes().length,
      driveId: fileId,
      dataUrl: downloadUrl,
      data_url: downloadUrl,
      url: createdFile.getUrl(),
      viewUrl: viewUrl,
      downloadUrl: downloadUrl
    };
  } catch (e) {
    return {
      id: fileObj.id || "file-dokumen",
      nama: fileObj.nama || "Dokumen Laporan",
      tipe: fileObj.tipe || "",
      ukuran: fileObj.ukuran || 0,
      dataUrl: "",
      data_url: ""
    };
  }
}

/**
 * Upload PDF Arsip SPJ (maks. 2 MB) ke Google Drive:
 * ESPINAS_ARSIP_SPJ / <YYYY-MM> / <NomorSPT>_<TanggalSPT>_<NamaKegiatan>_<LokasiPerjalanan>.pdf
 */
function sanitizeDriveFilePart(value, maxLen, fallback) {
  var cleaned = String(value || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .replace(/^[-\s_.]+|[-\s_.]+$/g, "")
    .trim();
  if (!cleaned) return fallback;
  if (cleaned.length > maxLen) return cleaned.substring(0, maxLen).trim();
  return cleaned;
}

function getOrCreateChildFolder(parentFolder, folderName) {
  var iter = parentFolder.getFoldersByName(folderName);
  return iter.hasNext() ? iter.next() : parentFolder.createFolder(folderName);
}

function handleUploadArsipSpj(data, userId) {
  if (!data || typeof data !== "object") {
    return { success: false, message: "Payload upload arsip SPJ tidak valid." };
  }

  var notaDinasId = String(data.notaDinasId || data.nota_dinas_id || "").trim();
  var dUrl = String(data.dataUrl || data.data_url || "").trim();
  if (!notaDinasId) {
    return { success: false, message: "ID Nota Dinas wajib diisi." };
  }
  if (!dUrl || dUrl.indexOf("data:") !== 0) {
    return { success: false, message: "File PDF tidak ditemukan pada permintaan upload." };
  }

  var commaIdx = dUrl.indexOf(",");
  if (commaIdx === -1) {
    return { success: false, message: "Format data file PDF tidak valid." };
  }
  var b64Data = dUrl.substring(commaIdx + 1);
  var decoded = Utilities.base64Decode(b64Data);
  var maxBytes = 2 * 1024 * 1024;
  if (decoded.length <= 0) {
    return { success: false, message: "File PDF yang diunggah kosong." };
  }
  if (decoded.length > maxBytes) {
    return { success: false, message: "Ukuran file PDF maksimal 2 MB." };
  }

  var rawTanggal = String(data.tanggalSpt || data.tanggal_spt || "").trim();
  var dateMatch = rawTanggal.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  var tanggalIso = dateMatch
    ? dateMatch[1] + "-" + ("0" + dateMatch[2]).slice(-2) + "-" + ("0" + dateMatch[3]).slice(-2)
    : Utilities.formatDate(new Date(), "Asia/Makassar", "yyyy-MM-dd");
  var folderName = tanggalIso.substring(0, 7); // Tahun-Bulan (YYYY-MM)

  var nomorSptPart = sanitizeDriveFilePart(data.nomorSpt || data.nomor_spt || "TanpaNomorSPT", 45, "TanpaNomorSPT");
  var kegiatanPart = sanitizeDriveFilePart(data.namaKegiatan || data.nama_kegiatan || "Kegiatan", 60, "Kegiatan");
  var lokasiPart = sanitizeDriveFilePart(data.lokasiPerjalanan || data.lokasi_perjalanan || "Lokasi", 45, "Lokasi");
  var finalFileName = nomorSptPart + "_" + tanggalIso + "_" + kegiatanPart + "_" + lokasiPart + ".pdf";

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);

    // 1. Siapkan folder induk ESPINAS_ARSIP_SPJ & subfolder Tahun-Bulan
    var rootName = "ESPINAS_ARSIP_SPJ";
    var rootIter = DriveApp.getFoldersByName(rootName);
    var rootFolder = rootIter.hasNext() ? rootIter.next() : DriveApp.createFolder(rootName);
    var monthFolder = getOrCreateChildFolder(rootFolder, folderName);

    // 2. Cek apakah sudah ada arsip lama untuk Nota Dinas ini
    var sheet = getOrCreateSheet("arsip_spj");
    var headers = ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.arsip_spj);
    var existingRowIndex = -1;
    var existingObj = null;
    var lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      for (var i = 0; i < values.length; i++) {
        var rowObj = rowValuesToObject(values[i], headers);
        if (String(rowObj.nota_dinas_id || rowObj.notaDinasId || "") === notaDinasId) {
          existingRowIndex = i + 2;
          existingObj = rowObj;
          break;
        }
      }
    }

    // 3. Hapus ke sampah file Drive lama jika sedang mengganti PDF
    var oldDriveId = String(
      data.existingDriveFileId ||
      data.existing_drive_file_id ||
      (existingObj ? (existingObj.drive_file_id || existingObj.driveFileId || "") : "")
    ).trim();
    if (oldDriveId) {
      try {
        DriveApp.getFileById(oldDriveId).setTrashed(true);
      } catch (errTrash) {}
    }

    // 4. Unggah PDF baru ke subfolder Tahun-Bulan
    var blob = Utilities.newBlob(decoded, "application/pdf", finalFileName);
    var createdFile = monthFolder.createFile(blob);
    try {
      createdFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (errShare) {}

    var fileId = createdFile.getId();
    var viewUrl = "https://drive.google.com/file/d/" + fileId + "/preview";
    var downloadUrl = "https://drive.google.com/uc?export=download&id=" + fileId;
    var nowIso = new Date().toISOString();
    var archiveId = String(
      (existingObj && existingObj.id) ||
      data.id ||
      ("arsip-spj-" + notaDinasId)
    );
    var uploadedBy = String(data.diunggahOleh || data.uploaded_by || userId || "Sub Bagian Keuangan");

    var savedRecord = {
      id: archiveId,
      nota_dinas_id: notaDinasId,
      notaDinasId: notaDinasId,
      sppd_id: String(data.sppdId || data.sppd_id || ""),
      nomor_sppd: String(data.nomorSppd || data.nomor_sppd || ""),
      nomor_spt: String(data.nomorSpt || data.nomor_spt || ""),
      nomorSpt: String(data.nomorSpt || data.nomor_spt || ""),
      tanggal_spt: tanggalIso,
      tanggalSpt: tanggalIso,
      nama_kegiatan: String(data.namaKegiatan || data.nama_kegiatan || ""),
      namaKegiatan: String(data.namaKegiatan || data.nama_kegiatan || ""),
      lokasi_perjalanan: String(data.lokasiPerjalanan || data.lokasi_perjalanan || ""),
      lokasiPerjalanan: String(data.lokasiPerjalanan || data.lokasi_perjalanan || ""),
      folder_name: folderName,
      folderName: folderName,
      folder_id: monthFolder.getId(),
      drive_file_id: fileId,
      driveFileId: fileId,
      nama_file: finalFileName,
      namaFile: finalFileName,
      file_size: decoded.length,
      ukuranFile: decoded.length,
      tipeFile: "application/pdf",
      url_file: viewUrl,
      urlFile: viewUrl,
      download_url: downloadUrl,
      downloadUrl: downloadUrl,
      uploaded_by: uploadedBy,
      diunggahOleh: uploadedBy,
      created_at: (existingObj && existingObj.created_at) ? existingObj.created_at : nowIso,
      updated_at: nowIso,
      diunggahPada: nowIso
    };

    var rowArr = objectToRowValues(savedRecord, headers);
    if (existingRowIndex > 1) {
      sheet.getRange(existingRowIndex, 1, 1, headers.length).setValues([rowArr]);
    } else {
      sheet.appendRow(rowArr);
    }

    return {
      success: true,
      message: "Dokumen arsip SPJ berhasil disimpan.",
      data: savedRecord
    };
  } catch (err) {
    return {
      success: false,
      message: "Gagal mengunggah PDF ke penyimpanan Drive: " + err.toString()
    };
  } finally {
    try { lock.releaseLock(); } catch (eLock) {}
  }
}

/**
 * Trigger Harian Pengingat Perjalanan Dinas H-1 (Pasang di Triggers -> Time-driven -> Day timer 08:00 WITA)
 * Wajib isi Script Properties:
 * - ESPINAS_APP_URL   = https://espinaskpu-kabgor.vercel.app
 * - PUSH_CRON_SECRET  = (sama persis dengan ENV Vercel)
 */
function kirimPengingatPerjalananH1() {
  var props = PropertiesService.getScriptProperties();
  var appUrl = (props.getProperty("ESPINAS_APP_URL") || "https://espinaskpu-kabgor.vercel.app").replace(/\/+$/, "");
  var secret = props.getProperty("PUSH_CRON_SECRET") || "";
  if (!secret) {
    Logger.log("PUSH_CRON_SECRET belum disetel di Script Properties.");
    return;
  }
  var res = UrlFetchApp.fetch(appUrl + "/api/push/cron-h1", {
    method: "post",
    headers: { "x-cron-secret": secret },
    muteHttpExceptions: true
  });
  Logger.log("Pengingat H-1 (" + res.getResponseCode() + "): " + res.getContentText());
}

/**
 * Operasi CREATE (Menambahkan baris baru)
 */
function handleCreate(sheet, data, userId) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    
    var headers = sheet.getName() === "user_accounts"
      ? ensureSheetHeader(sheet, "avatar_url")
      : (sheet.getName() === "riwayat_penomoran"
        ? ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.riwayat_penomoran)
        : (sheet.getName() === "notifikasi"
          ? ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.notifikasi)
          : (sheet.getName() === "push_subscriptions"
            ? ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.push_subscriptions)
            : getHeaders(sheet))));

    if (sheet.getName() === "riwayat_penomoran" && String(data.status || "") === "Booking") {
      var createBookingDate = normalizeDateOnlyGas(data.booking_date || data.bookingDate || data.date);
      if (createBookingDate && createBookingDate < getTodayWitaGas()) {
        return { success: false, message: "Booking nomor tidak diperbolehkan untuk tanggal sebelum hari ini (" + getTodayWitaGas() + ")." };
      }
    }
    var createNomorCandidate = String(data.nomor || "").trim();
    if (createNomorCandidate) {
      var dupCreateRow = findDuplicateNumberRowGas(sheet, createNomorCandidate, null, data.jenis);
      if (dupCreateRow) {
        var dupDocLabel = getNumberedDocLabelGas(sheet.getName(), data);
        return {
          success: false,
          code: "DUPLICATE_NUMBER",
          conflictNumber: createNomorCandidate,
          documentType: dupDocLabel,
          message: "Nomor " + dupDocLabel + " " + createNomorCandidate + " telah diambil oleh operator lain. Silakan klik Ambil Nomor lagi."
        };
      }
    }
    var idPrefix = sheet.getName().substring(0, 3);
    var id = data.id || (idPrefix + "-" + Date.now());
    var now = new Date().toISOString();

    data.id = id;
    if (!data.created_at) data.created_at = now;
    data.updated_at = now;
    if (userId && !data.created_by && headers.indexOf("created_by") !== -1) {
      data.created_by = userId;
    }

    if (sheet.getName() === "user_accounts") {
      var rawAvatarCreate = data.avatar_url !== undefined ? data.avatar_url : (data.avatarUrl !== undefined ? data.avatarUrl : data.avatar);
      if (rawAvatarCreate !== undefined) {
        var savedAvatarCreate = saveAvatarToDriveIfBase64(rawAvatarCreate, id);
        data.avatar_url = savedAvatarCreate;
        data.avatar = savedAvatarCreate;
      }
    }
    if (sheet.getName() === "jabatan" && data.nama !== undefined) {
      data.nama = toProperCaseGas(data.nama);
      data.nama_jabatan = data.nama;
    }
    if (sheet.getName() === "pegawai") {
      if (data.nama !== undefined) data.nama = String(data.nama).replace(/\s+/g, " ").trim().toUpperCase();
      if (data.nip !== undefined) data.nip = String(data.nip).replace(/\D/g, "").slice(0, 18);
    }

    if (data.fileLaporan !== undefined || data.file_laporan_json !== undefined || data.file_laporan !== undefined) {
      var valFileCreate = data.fileLaporan !== undefined ? data.fileLaporan : (data.file_laporan_json !== undefined ? data.file_laporan_json : data.file_laporan);
      valFileCreate = saveFileToDriveIfBase64(valFileCreate);
      data.file_laporan_json = valFileCreate;
      data.file_laporan = valFileCreate;
      data.fileLaporan = valFileCreate;
    }

    // Cegah duplikasi record SPJ jika laporan_id atau sppd_id sudah terdaftar di sheet
    if (sheet.getName() === "spj") {
      var lapTarget = data.laporan_id || data.laporanId;
      var sppdTarget = data.sppd_id || data.sppdId;
      if (lapTarget || sppdTarget) {
        var existingSpjList = getItems(sheet);
        for (var sIdx = 0; sIdx < existingSpjList.length; sIdx++) {
          var sItem = existingSpjList[sIdx];
          if ((lapTarget && (sItem.laporan_id === lapTarget || sItem.laporanId === lapTarget)) ||
              (sppdTarget && (sItem.sppd_id === sppdTarget || sItem.sppdId === sppdTarget))) {
            return handleUpdate(sheet, sItem.id, data, userId);
          }
        }
      }
    }
    
    var rowValues = objectToRowValues(data, headers);
    sheet.appendRow(rowValues);
    
    return { success: true, message: "Data berhasil disimpan", data: data };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Operasi UPDATE (Memperbarui baris berdasarkan ID)
 */
function handleUpdate(sheet, id, data, userId) {
  if (!id) {
    return { success: false, message: "ID wajib disertakan untuk pembaruan data" };
  }
  
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    
    var rowIndex = findRowIndexById(sheet, id);
    if (rowIndex === -1) {
      return { success: false, message: "Data dengan ID " + id + " tidak ditemukan" };
    }
    
    var headers = sheet.getName() === "user_accounts"
      ? ensureSheetHeader(sheet, "avatar_url")
      : (sheet.getName() === "riwayat_penomoran"
        ? ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.riwayat_penomoran)
        : (sheet.getName() === "notifikasi"
          ? ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.notifikasi)
          : (sheet.getName() === "push_subscriptions"
            ? ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.push_subscriptions)
            : getHeaders(sheet))));

    if (sheet.getName() === "riwayat_penomoran" && String(data.status || "") === "Booking") {
      var createBookingDate = normalizeDateOnlyGas(data.booking_date || data.bookingDate || data.date);
      if (createBookingDate && createBookingDate < getTodayWitaGas()) {
        return { success: false, message: "Booking nomor tidak diperbolehkan untuk tanggal sebelum hari ini (" + getTodayWitaGas() + ")." };
      }
    }
    var existingRowValues = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
    var existingObj = rowValuesToObject(existingRowValues, headers);

    var updNomorCandidate = data.nomor !== undefined ? String(data.nomor || "").trim() : "";
    if (updNomorCandidate) {
      var dupUpdRow = findDuplicateNumberRowGas(sheet, updNomorCandidate, id, data.jenis || existingObj.jenis);
      if (dupUpdRow) {
        var dupUpdLabel = getNumberedDocLabelGas(sheet.getName(), data.jenis ? data : existingObj);
        return {
          success: false,
          code: "DUPLICATE_NUMBER",
          conflictNumber: updNomorCandidate,
          documentType: dupUpdLabel,
          message: "Nomor " + dupUpdLabel + " " + updNomorCandidate + " telah diambil oleh operator lain. Silakan klik Ambil Nomor lagi."
        };
      }
    }
    
    // Gabungkan data lama dengan data baru
    for (var key in data) {
      existingObj[key] = data[key];
    }
    existingObj.id = id;
    existingObj.updated_at = new Date().toISOString();

    if (sheet.getName() === "user_accounts") {
      var rawAvatarUpd = data.avatar_url !== undefined ? data.avatar_url : (data.avatarUrl !== undefined ? data.avatarUrl : data.avatar);
      if (rawAvatarUpd !== undefined) {
        var savedAvatarUpd = saveAvatarToDriveIfBase64(rawAvatarUpd, id);
        existingObj.avatar_url = savedAvatarUpd;
        existingObj.avatar = savedAvatarUpd;
      }
      if (data.name !== undefined) {
        existingObj.name = String(data.name).replace(/\s+/g, " ").trim().toUpperCase();
      }
    }
    if (sheet.getName() === "jabatan" && (data.nama !== undefined || data.nama_jabatan !== undefined)) {
      var valJab = data.nama !== undefined ? data.nama : data.nama_jabatan;
      existingObj.nama = toProperCaseGas(valJab);
      existingObj.nama_jabatan = existingObj.nama;
    }
    if (sheet.getName() === "pegawai") {
      if (data.nama !== undefined) existingObj.nama = String(data.nama).replace(/\s+/g, " ").trim().toUpperCase();
      if (data.nip !== undefined) existingObj.nip = String(data.nip).replace(/\D/g, "").slice(0, 18);
    }
    
    // Hapus data_json lama agar diserialisasi ulang secara segar
    delete existingObj.data_json;

    // Sinkronisasi khusus SPPD saat update agar field alias camelCase & snake_case selalu sinkron
    if (sheet.getName() === "sppd") {
      if (data.tempatBerangkat !== undefined || data.tempat_berangkat !== undefined) {
        var valBerangkat = data.tempatBerangkat !== undefined ? data.tempatBerangkat : data.tempat_berangkat;
        existingObj.tempatBerangkat = valBerangkat;
        existingObj.tempat_berangkat = valBerangkat;
      }
      if (data.tempatTujuan !== undefined || data.tempat_tujuan !== undefined) {
        var valSppdTujuan = data.tempatTujuan !== undefined ? data.tempatTujuan : data.tempat_tujuan;
        existingObj.tempatTujuan = valSppdTujuan;
        existingObj.tempat_tujuan = valSppdTujuan;
      }
      if (data.tanggalBerangkat !== undefined || data.tanggal_berangkat !== undefined) {
        var valTglBerangkat = data.tanggalBerangkat !== undefined ? data.tanggalBerangkat : data.tanggal_berangkat;
        existingObj.tanggalBerangkat = valTglBerangkat;
        existingObj.tanggal_berangkat = valTglBerangkat;
      }
      if (data.tanggalKembali !== undefined || data.tanggal_kembali !== undefined || data.tanggal_harus_kembali !== undefined) {
        var valTglKembali = data.tanggalKembali !== undefined ? data.tanggalKembali : (data.tanggal_kembali !== undefined ? data.tanggal_kembali : data.tanggal_harus_kembali);
        existingObj.tanggalKembali = valTglKembali;
        existingObj.tanggal_kembali = valTglKembali;
        existingObj.tanggal_harus_kembali = valTglKembali;
      }
      if (data.transportasi !== undefined || data.moda_transportasi !== undefined) {
        var valTrans = data.transportasi !== undefined ? data.transportasi : data.moda_transportasi;
        existingObj.transportasi = valTrans;
        existingObj.moda_transportasi = valTrans;
      }
      if (data.dipaId !== undefined || data.dipa_id !== undefined || data.akun_anggaran !== undefined) {
        var valDipa = data.dipaId !== undefined ? data.dipaId : (data.dipa_id !== undefined ? data.dipa_id : data.akun_anggaran);
        existingObj.dipaId = valDipa;
        existingObj.dipa_id = valDipa;
        existingObj.akun_anggaran = valDipa;
      }
      if (data.lamaPerjalanan !== undefined || data.lama_perjalanan !== undefined) {
        var valLama = data.lamaPerjalanan !== undefined ? data.lamaPerjalanan : data.lama_perjalanan;
        existingObj.lamaPerjalanan = valLama;
        existingObj.lama_perjalanan = valLama;
      }
      if (data.penandatanganId !== undefined || data.penandatangan_id !== undefined) {
        var valTtd = data.penandatanganId !== undefined ? data.penandatanganId : data.penandatangan_id;
        existingObj.penandatanganId = valTtd;
        existingObj.penandatangan_id = valTtd;
      }
      if (data.spasiTtdHalaman2 !== undefined || data.spasi_ttd_halaman2 !== undefined) {
        var valSpasi = data.spasiTtdHalaman2 !== undefined ? data.spasiTtdHalaman2 : data.spasi_ttd_halaman2;
        existingObj.spasiTtdHalaman2 = valSpasi;
        existingObj.spasi_ttd_halaman2 = valSpasi;
      }
      if (data.jumlahKolomHalaman2 !== undefined || data.jumlah_kolom_halaman2 !== undefined) {
        var valKolom = data.jumlahKolomHalaman2 !== undefined ? data.jumlahKolomHalaman2 : data.jumlah_kolom_halaman2;
        existingObj.jumlahKolomHalaman2 = valKolom;
        existingObj.jumlah_kolom_halaman2 = valKolom;
      }
      if (data.tandaTanganHalaman2 !== undefined || data.tanda_tangan_halaman2 !== undefined) {
        var valTtd2 = data.tandaTanganHalaman2 !== undefined ? data.tandaTanganHalaman2 : data.tanda_tangan_halaman2;
        existingObj.tandaTanganHalaman2 = valTtd2;
        existingObj.tanda_tangan_halaman2 = valTtd2;
      }
    }

    // Sinkronisasi khusus penandatangan
    if (data.jenisDokumen !== undefined) {
      existingObj.jenisDokumen = data.jenisDokumen;
      existingObj.jenis_dokumen = data.jenisDokumen;
    } else if (data.jenis_dokumen !== undefined) {
      existingObj.jenisDokumen = data.jenis_dokumen;
      existingObj.jenis_dokumen = data.jenis_dokumen;
    }

    // Sinkronisasi khusus laporan saat update agar field alias tertimpa dengan data baru
    if (data.hasilPelaksanaan !== undefined || data.hasil_pelaksanaan !== undefined || data.hasil_perjalanan !== undefined) {
      var valHasil = data.hasilPelaksanaan !== undefined ? data.hasilPelaksanaan : (data.hasil_pelaksanaan !== undefined ? data.hasil_pelaksanaan : data.hasil_perjalanan);
      existingObj.hasil_perjalanan = valHasil;
      existingObj.hasil_pelaksanaan = valHasil;
      existingObj.hasilPelaksanaan = valHasil;
    }
    if (data.kalimatPenutup !== undefined || data.kalimat_penutup !== undefined || data.kesimpulan !== undefined) {
      var valPenutup = data.kalimatPenutup !== undefined ? data.kalimatPenutup : (data.kalimat_penutup !== undefined ? data.kalimat_penutup : data.kesimpulan);
      existingObj.kesimpulan = valPenutup;
      existingObj.kalimat_penutup = valPenutup;
      existingObj.kalimatPenutup = valPenutup;
    }
    if (data.tujuan !== undefined || data.tempat_tujuan !== undefined) {
      var valTujuan = data.tujuan !== undefined ? data.tujuan : data.tempat_tujuan;
      existingObj.tempat_tujuan = valTujuan;
      existingObj.tujuan = valTujuan;
    }
    if (data.maksud !== undefined || data.maksud_perjalanan !== undefined) {
      var valMaksud = data.maksud !== undefined ? data.maksud : data.maksud_perjalanan;
      existingObj.maksud_perjalanan = valMaksud;
      existingObj.maksud = valMaksud;
    }
    if (data.materi !== undefined) {
      existingObj.materi = data.materi;
      existingObj.saran = data.materi;
    }
    if (data.catatanVerifikasi !== undefined || data.catatan_verifikasi !== undefined) {
      var valCatatan = data.catatanVerifikasi !== undefined ? data.catatanVerifikasi : data.catatan_verifikasi;
      existingObj.catatan_verifikasi = valCatatan;
      existingObj.catatanVerifikasi = valCatatan;
    }
    if (data.dokumentasi !== undefined || data.dokumentasi_json !== undefined) {
      var valDok = data.dokumentasi !== undefined ? data.dokumentasi : data.dokumentasi_json;
      existingObj.dokumentasi = valDok;
      existingObj.dokumentasi_json = valDok;
    }
    if (data.metodeLaporan !== undefined || data.metode_laporan !== undefined) {
      var valMetode = data.metodeLaporan !== undefined ? data.metodeLaporan : data.metode_laporan;
      existingObj.metode_laporan = valMetode;
      existingObj.metodeLaporan = valMetode;
    }
    if (data.fileLaporan !== undefined || data.file_laporan_json !== undefined || data.file_laporan !== undefined) {
      var valFile = data.fileLaporan !== undefined ? data.fileLaporan : (data.file_laporan_json !== undefined ? data.file_laporan_json : data.file_laporan);
      valFile = saveFileToDriveIfBase64(valFile);
      existingObj.file_laporan_json = valFile;
      existingObj.file_laporan = valFile;
      existingObj.fileLaporan = valFile;
    }
    if (data.checklist !== undefined || data.checklist_json !== undefined) {
      var valChecklist = data.checklist !== undefined ? data.checklist : data.checklist_json;
      existingObj.checklist = valChecklist;
      existingObj.checklist_json = valChecklist;
    }
    if (data.realisasiBiaya !== undefined || data.realisasi_biaya_json !== undefined) {
      var valRealisasi = data.realisasiBiaya !== undefined ? data.realisasiBiaya : data.realisasi_biaya_json;
      existingObj.realisasiBiaya = valRealisasi;
      existingObj.realisasi_biaya_json = valRealisasi;
    }
    
    var newRowValues = objectToRowValues(existingObj, headers);
    sheet.getRange(rowIndex, 1, 1, headers.length).setValues([newRowValues]);
    
    return { success: true, message: "Data berhasil diperbarui", data: existingObj };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Operasi DELETE (Menghapus baris berdasarkan ID)
 */
function handleDelete(sheet, id, userId) {
  if (!id) {
    return { success: false, message: "ID wajib disertakan untuk penghapusan data" };
  }
  
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    
    var rowIndex = findRowIndexById(sheet, id);
    if (rowIndex === -1) {
      return { success: false, message: "Data dengan ID " + id + " tidak ditemukan" };
    }
    
    sheet.deleteRow(rowIndex);
    return { success: true, message: "Data berhasil dihapus" };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Operasi BULK UPSERT (Update jika ID/Kunci ada, Insert jika belum ada, serta Hapus Duplikat)
 */
function handleBulkInsertOrUpdate(sheet, items) {
  if (!Array.isArray(items)) {
    return { success: false, message: "Payload bulk harus berupa array data" };
  }
  
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    
    var headers = sheet.getName() === "riwayat_penomoran"
      ? ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.riwayat_penomoran)
      : (sheet.getName() === "notifikasi"
        ? ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.notifikasi)
        : (sheet.getName() === "push_subscriptions"
          ? ensureSheetHeaders(sheet, SCHEMA_DEFINITIONS.push_subscriptions)
          : getHeaders(sheet)));
    var idColIdx = headers.indexOf("id");
    if (idColIdx === -1) idColIdx = 0;
    
    var sName = sheet.getName();
    var lastRow = sheet.getLastRow();
    var existingRows = [];
    if (lastRow > 1) {
      existingRows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    }
    
    // Peta baris yang ada di spreadsheet berdasarkan key unik
    var getRowKey = function(objOrRow, isRow) {
      var id = isRow ? String(objOrRow[idColIdx] || "").trim() : String(objOrRow.id || "").trim();
      if (sName === "pegawai") {
        var nipIdx = headers.indexOf("nip");
        var namaIdx = headers.indexOf("nama");
        var nip = isRow ? String((nipIdx !== -1 ? objOrRow[nipIdx] : "") || "").replace(/\s+/g, "") : String(objOrRow.nip || "").replace(/\s+/g, "");
        var nama = isRow ? String((namaIdx !== -1 ? objOrRow[namaIdx] : "") || "").trim().toLowerCase() : String(objOrRow.nama || "").trim().toLowerCase();
        if (nip && nip !== "-" && nip !== "0") return "nip:" + nip;
        if (nama) return "nama:" + nama;
      } else if (sName === "user_accounts") {
        var uIdx = headers.indexOf("username");
        var uname = isRow ? String((uIdx !== -1 ? objOrRow[uIdx] : "") || "").trim().toLowerCase() : String(objOrRow.username || "").trim().toLowerCase();
        if (uname) return "user:" + uname;
      } else if (sName === "dipa") {
        var dNomorIdx = headers.indexOf("nomor_dipa");
        var dKroIdx = headers.indexOf("kode_kro");
        var dAkunIdx = headers.indexOf("kode_akun");
        var dNomor = isRow
          ? String((dNomorIdx !== -1 ? objOrRow[dNomorIdx] : "") || "").trim().toLowerCase()
          : String(objOrRow.kode_dipa || objOrRow.nomor_dipa || objOrRow.kodeDipa || "").trim().toLowerCase();
        var dKro = isRow
          ? String((dKroIdx !== -1 ? objOrRow[dKroIdx] : "") || "").trim()
          : String(objOrRow.kode_kro || objOrRow.kodeKro || "").trim();
        var dAkun = isRow
          ? String((dAkunIdx !== -1 ? objOrRow[dAkunIdx] : "") || "").trim()
          : String(objOrRow.kode_akun || objOrRow.kodeAkun || "").trim();
        if (dNomor) return "dipa:" + dNomor;
        if (dKro && dAkun) return "dipa:" + dKro + "." + dAkun;
      } else if (sName === "pengaturan_penomoran") {
        var dtIdx = headers.indexOf("document_type");
        var dtVal = isRow
          ? String((dtIdx !== -1 ? objOrRow[dtIdx] : "") || "").trim().toLowerCase()
          : String(objOrRow.document_type || objOrRow.documentType || "").trim().toLowerCase();
        if (dtVal) return "numcfg:" + dtVal;
      } else if (sName === "riwayat_penomoran") {
        var hDtIdx = headers.indexOf("document_type");
        var hNumIdx = headers.indexOf("number");
        var hDt = isRow
          ? String((hDtIdx !== -1 ? objOrRow[hDtIdx] : "") || "").trim().toLowerCase()
          : String(objOrRow.document_type || objOrRow.documentType || "").trim().toLowerCase();
        var hNum = isRow
          ? String((hNumIdx !== -1 ? objOrRow[hNumIdx] : "") || "").trim().toLowerCase()
          : String(objOrRow.number || "").trim().toLowerCase();
        if (id) return "id:" + id;
        if (hDt && hNum) return "numhist:" + hDt + "|" + hNum;
      }
      return "id:" + id;
    };
    
    var existingMap = {};
    for (var r = 0; r < existingRows.length; r++) {
      var rKey = getRowKey(existingRows[r], true);
      // Simpan index baris 1-based di spreadsheet (+2 karena baris 1 adalah header)
      if (!existingMap[rKey]) {
        existingMap[rKey] = r + 2;
      }
    }
    
    var now = new Date().toISOString();
    var rowsToAppend = [];
    var updatedCount = 0;
    var insertedCount = 0;
    
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (isDummyRecord(sName, item)) continue;
      
      var itemKey = getRowKey(item, false);
      if (!item.id) item.id = "bulk-" + Date.now() + "-" + i;
      item.updated_at = now;
      
      var existingRowIndex = existingMap[itemKey];
      if (existingRowIndex) {
        // UPDATE baris yang sudah ada
        var updateVals = objectToRowValues(item, headers);
        sheet.getRange(existingRowIndex, 1, 1, headers.length).setValues([updateVals]);
        updatedCount++;
      } else {
        // INSERT baris baru
        if (!item.created_at) item.created_at = now;
        rowsToAppend.push(objectToRowValues(item, headers));
        existingMap[itemKey] = sheet.getLastRow() + rowsToAppend.length + 1;
        insertedCount++;
      }
    }
    
    if (rowsToAppend.length > 0) {
      var startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, rowsToAppend.length, headers.length).setValues(rowsToAppend);
    }
    
    // Bersihkan duplikat sisa jika ada
    var purgedDuplicates = deduplicateSheetRows(sheet);
    
    return {
      success: true,
      count: updatedCount + insertedCount,
      updated: updatedCount,
      inserted: insertedCount,
      purgedDuplicates: purgedDuplicates,
      message: "Bulk sync berhasil (" + updatedCount + " diupdate, " + insertedCount + " baru, " + purgedDuplicates + " duplikat dibersihkan)"
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Pembersih duplikat pada baris Spreadsheet secara otomatis
 */
function deduplicateSheetRows(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 2 || lastCol === 0) return 0;
  
  var headers = getHeaders(sheet);
  var idColIdx = headers.indexOf("id");
  if (idColIdx === -1) idColIdx = 0;
  var sName = sheet.getName();
  
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var seenKeys = {};
  var rowsToDelete = [];
  
  for (var i = 0; i < values.length; i++) {
    var rowValues = values[i];
    var rowIndex = i + 2;
    var rowId = String(rowValues[idColIdx] || "").trim();
    if (!rowId) {
      rowsToDelete.push(rowIndex);
      continue;
    }
    
    var obj = rowValuesToObject(rowValues, headers);
    if (isDummyRecord(sName, obj)) {
      rowsToDelete.push(rowIndex);
      continue;
    }
    
    var key = "id:" + rowId;
    if (sName === "pegawai") {
      var nipIdx = headers.indexOf("nip");
      var namaIdx = headers.indexOf("nama");
      var nip = String((nipIdx !== -1 ? rowValues[nipIdx] : "") || "").replace(/\s+/g, "");
      var nama = String((namaIdx !== -1 ? rowValues[namaIdx] : "") || "").trim().toLowerCase();
      if (nip && nip !== "-" && nip !== "0") key = "nip:" + nip;
      else if (nama) key = "nama:" + nama;
    } else if (sName === "user_accounts") {
      var uIdx = headers.indexOf("username");
      var uname = String((uIdx !== -1 ? rowValues[uIdx] : "") || "").trim().toLowerCase();
      if (uname) key = "user:" + uname;
    } else if (sName === "dipa") {
      var dNomorIdx = headers.indexOf("nomor_dipa");
      var dKroIdx = headers.indexOf("kode_kro");
      var dAkunIdx = headers.indexOf("kode_akun");
      var dNomor = String((dNomorIdx !== -1 ? rowValues[dNomorIdx] : "") || "").trim().toLowerCase();
      var dKro = String((dKroIdx !== -1 ? rowValues[dKroIdx] : "") || "").trim();
      var dAkun = String((dAkunIdx !== -1 ? rowValues[dAkunIdx] : "") || "").trim();
      if (dNomor) key = "dipa:" + dNomor;
      else if (dKro && dAkun) key = "dipa:" + dKro + "." + dAkun;
    } else if (sName === "jabatan") {
      var jNamaIdx = headers.indexOf("nama");
      var jNama = String((jNamaIdx !== -1 ? rowValues[jNamaIdx] : "") || "").trim().toLowerCase();
      if (jNama) key = "jabatan:" + jNama;
    } else if (sName === "unit_kerja") {
      var ukNamaIdx = headers.indexOf("nama");
      var ukNama = String((ukNamaIdx !== -1 ? rowValues[ukNamaIdx] : "") || "").trim().toLowerCase();
      if (ukNama) key = "unit:" + ukNama;
    }
    
    if (seenKeys[key]) {
      rowsToDelete.push(rowIndex);
    } else {
      seenKeys[key] = true;
    }
  }
  
  // Hapus baris dari bawah ke atas agar indeks baris tidak berubah
  var count = rowsToDelete.length;
  for (var d = rowsToDelete.length - 1; d >= 0; d--) {
    sheet.deleteRow(rowsToDelete[d]);
  }
  return count;
}

/**
 * =========================================================================================
 * UTILITY HELPERS
 * =========================================================================================
 */

function parseRoute(path) {
  var clean = (path || "").toString().replace(/^\/+|\/+$/g, "");
  clean = clean.replace(/^api\/v1\/?/, "").replace(/^api\/?/, "");
  var parts = clean.split("/").filter(Boolean);
  return {
    resource: parts[0] || "",
    subPath: parts[1] || "",
    parts: parts
  };
}

function getMappedSheetName(resource) {
  if (!resource) return null;
  var normalized = resource.toLowerCase();
  return SHEET_MAP[normalized] || SHEET_MAP[normalized.replace(/-/g, "_")] || null;
}

function getOrCreateSheet(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  var defHeaders = SCHEMA_DEFINITIONS[sheetName] || ["id", "data_json", "created_at", "updated_at"];
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, defHeaders.length).setValues([defHeaders]);
    sheet.getRange(1, 1, 1, defHeaders.length).setFontWeight("bold").setBackground("#1e293b").setFontColor("#ffffff");
    sheet.setFrozenRows(1);
  } else {
    ensureSheetHeaders(sheet, defHeaders);
  }
  return sheet;
}

function ensureSheetHeaders(sheet, expectedHeaders) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setFontWeight("bold").setBackground("#1e293b").setFontColor("#ffffff");
    sheet.setFrozenRows(1);
    return getHeaders(sheet);
  }
  var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var missing = [];
  for (var i = 0; i < expectedHeaders.length; i++) {
    if (currentHeaders.indexOf(expectedHeaders[i]) === -1) {
      missing.push(expectedHeaders[i]);
    }
  }
  if (missing.length > 0) {
    sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
    sheet.getRange(1, lastCol + 1, 1, missing.length).setFontWeight("bold").setBackground("#1e293b").setFontColor("#ffffff");
  }
  return getHeaders(sheet);
}

function getHeaders(sheet) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0];
}

function isDummyRecord(sheetName, obj) {
  if (!obj) return false;
  if (sheetName === "user_accounts") {
    var uId = String(obj.id || "");
    var uUsername = String(obj.username || "").toLowerCase().trim();
    var uName = String(obj.name || "").toLowerCase().trim();
    if (uUsername === "andi" || uUsername === "herman" ||
        uUsername === "andi.saputra" || uUsername === "herman.monoarfa" ||
        uName.indexOf("andi saputra") !== -1 || uName.indexOf("herman monoarfa") !== -1 ||
        (uUsername === "eriyanto" && uName === "eriyanto" && uId !== "user-admin")) {
      return true;
    }
  } else if (sheetName === "pegawai") {
    var pNip = String(obj.nip || "").replace(/\s+/g, "");
    var pNama = String(obj.nama || "").toLowerCase().trim();
    if (pNip === "199008152018011002" || pNip === "198502122012011001" || pNip === "197508242002121002" ||
        pNama.indexOf("andi saputra") !== -1 || pNama.indexOf("herman monoarfa") !== -1 ||
        (pNama === "eriyanto" && pNip === "199008152018011002")) {
      return true;
    }
  } else if (sheetName === "penandatangan") {
    var sNama = String(obj.nama || "").toLowerCase().trim();
    var sNip = String(obj.nip || "").replace(/\s+/g, "");
    if (sNip === "199008152018011002" || sNip === "198502122012011001" || sNip === "197508242002121002" ||
        sNama.indexOf("andi saputra") !== -1 || sNama.indexOf("herman monoarfa") !== -1 ||
        (sNama === "eriyanto" && sNip === "199008152018011002")) {
      return true;
    }
  }
  return false;
}

function getItems(sheet, filterParams) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];
  
  var headers = getHeaders(sheet);
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var results = [];
  var search = (filterParams && filterParams.search) ? filterParams.search.toLowerCase() : null;
  var sName = sheet.getName();
  var seenIds = {};
  var seenUniqueKeys = {};
  
  for (var i = 0; i < values.length; i++) {
    var obj = rowValuesToObject(values[i], headers);
    if (!obj.id) continue;
    if (isDummyRecord(sName, obj)) continue;
    
    // Deduplikasi ketat berdasarkan ID
    var idKey = String(obj.id).trim();
    if (seenIds[idKey]) continue;
    
    // Deduplikasi entitas unik (mencegah pegawai/akun ganda terkirim ke klien)
    if (sName === "pegawai") {
      var nipClean = String(obj.nip || "").replace(/\s+/g, "");
      var namaClean = String(obj.nama || "").trim().toLowerCase();
      var pKey = (nipClean && nipClean !== "-" && nipClean !== "0") ? ("nip:" + nipClean) : ("nama:" + namaClean);
      if (seenUniqueKeys[pKey]) continue;
      seenUniqueKeys[pKey] = true;
    } else if (sName === "user_accounts") {
      var uKey = String(obj.username || "").trim().toLowerCase();
      if (uKey && seenUniqueKeys[uKey]) continue;
      if (uKey) seenUniqueKeys[uKey] = true;
    } else if (sName === "jabatan") {
      var jKey = String(obj.nama || obj.nama_jabatan || "").trim().toLowerCase();
      if (jKey && seenUniqueKeys[jKey]) continue;
      if (jKey) seenUniqueKeys[jKey] = true;
    } else if (sName === "unit_kerja") {
      var ukKey = String(obj.nama || obj.nama_unit || "").trim().toLowerCase();
      if (ukKey && seenUniqueKeys[ukKey]) continue;
      if (ukKey) seenUniqueKeys[ukKey] = true;
    } else if (sName === "dipa") {
      var dipaKode = String(obj.kode_dipa || obj.nomor_dipa || obj.kodeDipa || "").trim().toLowerCase();
      var dipaKro = String(obj.kode_kro || obj.kodeKro || "").trim();
      var dipaAkun = String(obj.kode_akun || obj.kodeAkun || "").trim();
      var dipaTahun = String(obj.tahun || obj.tahun_anggaran || obj.tahunAnggaran || "").trim();
      var dipaKey = dipaKode ? (dipaTahun + "::" + dipaKode) : (dipaTahun + "::" + dipaKro + "." + dipaAkun);
      if (dipaKey && seenUniqueKeys[dipaKey]) continue;
      if (dipaKey) seenUniqueKeys[dipaKey] = true;
    } else if (sName === "spj") {
      var spjLapId = String(obj.laporan_id || obj.laporanId || "").trim();
      var spjSppdId = String(obj.sppd_id || obj.sppdId || "").trim();
      var spjKey = spjLapId ? ("lap:" + spjLapId) : (spjSppdId ? ("sppd:" + spjSppdId) : "");
      if (spjKey && seenUniqueKeys[spjKey]) continue;
      if (spjKey) seenUniqueKeys[spjKey] = true;
    }
    
    seenIds[idKey] = true;
    
    if (search) {
      var rowStr = JSON.stringify(obj).toLowerCase();
      if (rowStr.indexOf(search) === -1) continue;
    }
    results.push(obj);
  }
  return results;
}

function getItemById(sheet, id) {
  var rowIndex = findRowIndexById(sheet, id);
  if (rowIndex === -1) return null;
  var headers = getHeaders(sheet);
  var values = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
  var obj = rowValuesToObject(values, headers);
  if (isDummyRecord(sheet.getName(), obj)) return null;
  return obj;
}

function findRowIndexById(sheet, id) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  var idColumnValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < idColumnValues.length; i++) {
    if (String(idColumnValues[i][0]) === String(id)) {
      return i + 2; // +1 untuk header, +1 untuk 1-based index
    }
  }
  return -1;
}

function rowValuesToObject(rowValues, headers) {
  var obj = {};
  for (var i = 0; i < headers.length; i++) {
    var key = headers[i];
    var val = rowValues[i];
    
    // Konversi nilai Date native Google Sheets ke format string YYYY-MM-DD
    if (val instanceof Date) {
      val = Utilities.formatDate(val, Session.getScriptTimeZone() || "Asia/Makassar", "yyyy-MM-dd");
    }

    // Parse format JSON jika tersimpan sebagai array/objek string
    if (typeof val === "string" && (val.charAt(0) === "{" || val.charAt(0) === "[")) {
      try {
        val = JSON.parse(val);
      } catch (e) {}
    }

    // Bersihkan kutip string tanggal/nilai jika tersimpan dari serialisasi JSON string ganda
    if (typeof val === "string") {
      var trimmed = val.trim();
      if (/^"\d{4}-\d{2}-\d{2}/.test(trimmed)) {
        try {
          var parsed = JSON.parse(trimmed);
          if (typeof parsed === "string") val = parsed;
        } catch (e) {}
      }
    }

    obj[key] = val;
  }
  
  // Unpack data_json jika tersedia agar semua properti nested/asli klien terpelihara 100%
  if (obj.data_json) {
    var rawData = obj.data_json;
    if (typeof rawData === "string") {
      try { rawData = JSON.parse(rawData); } catch (e) {}
    }
    if (typeof rawData === "object" && rawData !== null) {
      for (var k in rawData) {
        // Jangan timpa jenisDokumen jika bertipe string tanggal ISO atau bukan array/json
        if (k === "jenisDokumen" || k === "jenis_dokumen") {
          if (typeof rawData[k] === "string" && (rawData[k].indexOf("T") !== -1 || rawData[k].indexOf(":") !== -1)) {
            continue;
          }
        }
        if (obj[k] === undefined || obj[k] === "" || obj[k] === null) {
          obj[k] = rawData[k];
        }
      }
    }
  }

  // Kompatibilitas cerdas untuk tabel nota_dinas
  if (!obj.perihal && obj.hal) obj.perihal = obj.hal;
  if (!obj.hal && obj.perihal) obj.hal = obj.perihal;
  if (!obj.isi && obj.uraian) obj.isi = obj.uraian;
  if (!obj.uraian && obj.isi) obj.uraian = obj.isi;
  if (!obj.lampiran && obj.personil_json) obj.lampiran = obj.personil_json;
  if (!obj.personil_json && obj.lampiran) obj.personil_json = obj.lampiran;
  if (!obj.createdByPegawaiId && obj.created_by) obj.createdByPegawaiId = obj.created_by;
  if (!obj.catatanRevisi && obj.catatan_revisi) obj.catatanRevisi = obj.catatan_revisi;
  if (!obj.tanggalBerangkat && obj.tanggal_berangkat) obj.tanggalBerangkat = obj.tanggal_berangkat;
  if (!obj.tanggalKembali && obj.tanggal_kembali) obj.tanggalKembali = obj.tanggal_kembali;
  if (!obj.lokasiTujuan && obj.lokasi_tujuan) obj.lokasiTujuan = obj.lokasi_tujuan;
  if (!obj.dipaId && (obj.dipa_id || obj.akun_anggaran)) obj.dipaId = obj.dipa_id || obj.akun_anggaran;
  if (obj.total_biaya !== undefined && obj.totalBiaya === undefined) obj.totalBiaya = Number(obj.total_biaya);

  // Kompatibilitas cerdas untuk tabel spt
  if (!obj.notaDinasId && obj.nota_dinas_id) obj.notaDinasId = obj.nota_dinas_id;
  if (!obj.nomorNotaDinas && obj.nomor_nota_dinas) obj.nomorNotaDinas = obj.nomor_nota_dinas;
  if (!obj.tanggalMulai && obj.tanggal_mulai) obj.tanggalMulai = obj.tanggal_mulai;
  if (!obj.tanggalSelesai && obj.tanggal_selesai) obj.tanggalSelesai = obj.tanggal_selesai;
  if (!obj.penandatanganId && obj.penandatangan_id) obj.penandatanganId = obj.penandatangan_id;
  if (!obj.personil && obj.personil_json) obj.personil = obj.personil_json;
  if (!obj.catatanRevisi && obj.catatan_revisi) obj.catatanRevisi = obj.catatan_revisi;
  if (!obj.createdByPegawaiId && obj.created_by) obj.createdByPegawaiId = obj.created_by;

  // Kompatibilitas cerdas untuk tabel sppd
  if (!obj.sptId && obj.spt_id) obj.sptId = obj.spt_id;
  if (!obj.nomorSpt && obj.nomor_spt) obj.nomorSpt = obj.nomorSpt;
  if (!obj.tanggalBerangkat && obj.tanggal_berangkat) obj.tanggalBerangkat = obj.tanggal_berangkat;
  if (!obj.tanggalKembali && (obj.tanggal_kembali || obj.tanggal_harus_kembali)) obj.tanggalKembali = obj.tanggal_kembali || obj.tanggal_harus_kembali;
  if (!obj.tempatBerangkat && obj.tempat_berangkat) obj.tempatBerangkat = obj.tempat_berangkat;
  if (!obj.tempatTujuan && obj.tempat_tujuan) obj.tempatTujuan = obj.tempat_tujuan;
  if (!obj.transportasi && obj.moda_transportasi) obj.transportasi = obj.moda_transportasi;
  if (!obj.dipaId && (obj.dipa_id || obj.akun_anggaran)) obj.dipaId = obj.dipa_id || obj.akun_anggaran;
  if (obj.lama_perjalanan !== undefined && obj.lamaPerjalanan === undefined) obj.lamaPerjalanan = Number(obj.lama_perjalanan);
  if (!obj.personil && obj.personil_json) obj.personil = obj.personil_json;
  if (!obj.tandaTanganHalaman2 && obj.tanda_tangan_halaman2_json) obj.tandaTanganHalaman2 = obj.tanda_tangan_halaman2_json;

  // Kompatibilitas cerdas untuk tabel laporan
  if (!obj.sppdId && obj.sppd_id) obj.sppdId = obj.sppd_id;
  if (!obj.sptId && obj.spt_id) obj.sptId = obj.spt_id;
  if (!obj.nomorSppd && obj.nomor_sppd) obj.nomorSppd = obj.nomor_sppd;
  if (!obj.tanggalLaporan && obj.tanggal_laporan) obj.tanggalLaporan = obj.tanggal_laporan;
  if (!obj.tujuan && obj.tempat_tujuan) obj.tujuan = obj.tempat_tujuan;
  if (!obj.maksud && obj.maksud_perjalanan) obj.maksud = obj.maksud_perjalanan;
  if (!obj.hasilPelaksanaan && obj.hasil_perjalanan) obj.hasilPelaksanaan = obj.hasil_perjalanan;
  if (!obj.kalimatPenutup && obj.kesimpulan) obj.kalimatPenutup = obj.kesimpulan;
  if (!obj.materi && obj.saran) obj.materi = obj.saran;
  if (!obj.saran && obj.materi) obj.saran = obj.materi;
  if (!obj.catatanVerifikasi && (obj.catatan_verifikasi || obj.catatan)) obj.catatanVerifikasi = obj.catatan_verifikasi || obj.catatan;
  if (!obj.dokumentasi && obj.dokumentasi_json) obj.dokumentasi = obj.dokumentasi_json;
  if (!obj.metodeLaporan && obj.metode_laporan) obj.metodeLaporan = obj.metode_laporan;
  if (!obj.fileLaporan && (obj.file_laporan_json || obj.file_laporan)) obj.fileLaporan = obj.file_laporan_json || obj.file_laporan;
  if (!obj.judulLaporan && obj.judul_laporan) obj.judulLaporan = obj.judul_laporan;
  if (!obj.judul_laporan && obj.judulLaporan) obj.judul_laporan = obj.judulLaporan;
  if (!obj.tempatPelaksanaan && obj.tempat_pelaksanaan) obj.tempatPelaksanaan = obj.tempat_pelaksanaan;
  if (!obj.tempat_pelaksanaan && obj.tempatPelaksanaan) obj.tempat_pelaksanaan = obj.tempatPelaksanaan;
  if (!obj.nomorSuratTugas && obj.nomor_surat_tugas) obj.nomorSuratTugas = obj.nomor_surat_tugas;
  if (!obj.nomor_surat_tugas && obj.nomorSuratTugas) obj.nomor_surat_tugas = obj.nomorSuratTugas;
  if (!obj.tanggalSuratTugas && obj.tanggal_surat_tugas) obj.tanggalSuratTugas = obj.tanggal_surat_tugas;
  if (!obj.tanggal_surat_tugas && obj.tanggalSuratTugas) obj.tanggal_surat_tugas = obj.tanggalSuratTugas;
  if (!obj.suratTugas && obj.surat_tugas) obj.suratTugas = obj.surat_tugas;
  if (!obj.surat_tugas && obj.suratTugas) obj.surat_tugas = obj.suratTugas;
  if (obj.fileLaporan && typeof obj.fileLaporan === "object") {
    if (!obj.fileLaporan.dataUrl && obj.fileLaporan.data_url) obj.fileLaporan.dataUrl = obj.fileLaporan.data_url;
    if (!obj.fileLaporan.dataUrl && (obj.fileLaporan.viewUrl || obj.fileLaporan.url || obj.fileLaporan.downloadUrl)) {
      obj.fileLaporan.dataUrl = obj.fileLaporan.viewUrl || obj.fileLaporan.url || obj.fileLaporan.downloadUrl;
    }
  }

  // Pemulihan cerdas jika terjadi pergeseran kolom status di tabel laporan (misal status terisi USER ID seperti USER-PG20)
  var validLaporanStatuses = ["Draft", "Menunggu Verifikasi", "Terverifikasi", "Perlu Revisi"];
  if (obj.status && validLaporanStatuses.indexOf(obj.status) === -1) {
    var rawStatusStr = String(obj.status).trim();
    if (/^user[-_]|^pg\d+/i.test(rawStatusStr)) {
      if (!obj.created_by) obj.created_by = rawStatusStr;
      if (obj.personil_hadir_json && validLaporanStatuses.indexOf(obj.personil_hadir_json) !== -1) {
        obj.status = obj.personil_hadir_json;
        obj.personil_hadir_json = [];
      } else if (obj.catatan_verifikasi || obj.catatanVerifikasi) {
        obj.status = "Terverifikasi";
      } else {
        obj.status = "Draft";
      }
    }
  }

  // Kompatibilitas cerdas untuk tabel spj
  if (!obj.laporanId && obj.laporan_id) obj.laporanId = obj.laporan_id;
  if (!obj.laporan_id && obj.laporanId) obj.laporan_id = obj.laporanId;
  if (!obj.sppdId && obj.sppd_id) obj.sppdId = obj.sppd_id;
  if (!obj.sppd_id && obj.sppdId) obj.sppd_id = obj.sppdId;
  if (!obj.tanggalDiterima && (obj.tanggal_diterima || obj.tanggal_pengajuan)) obj.tanggalDiterima = obj.tanggal_diterima || obj.tanggal_pengajuan;
  if (!obj.checklist && obj.checklist_json) obj.checklist = obj.checklist_json;
  if (!obj.realisasiBiaya && obj.realisasi_biaya_json) obj.realisasiBiaya = obj.realisasi_biaya_json;
  
  // Kompatibilitas cerdas untuk tabel pangkat (gol, ruang, nama -> golongan, nama_pangkat)
  if (obj.gol !== undefined && obj.nama !== undefined) {
    if (!obj.nama_pangkat) obj.nama_pangkat = obj.nama;
    if (!obj.namaPangkat) obj.namaPangkat = obj.nama;
    if (!obj.golongan) {
      var ruangStr = (obj.ruang && String(obj.ruang).trim() !== "-" && String(obj.ruang).trim() !== "") 
        ? ("/" + String(obj.ruang).trim()) 
        : "";
      obj.golongan = String(obj.gol).trim() + ruangStr;
    }
  }

  // Kompatibilitas cerdas untuk tabel sbm (provinsi, uang_harian -> wilayah, tarif)
  if (obj.provinsi !== undefined && !obj.wilayah) {
    obj.wilayah = obj.provinsi;
  }
  if (obj.uang_harian !== undefined && !obj.tarif) {
    obj.tarif = obj.uang_harian;
    if (!obj.jenisBiaya && !obj.jenis_biaya) obj.jenisBiaya = "Uang Harian (" + (obj.provinsi || "Standar") + ")";
    if (!obj.satuan) obj.satuan = "OH";
  }

  // Kompatibilitas cerdas untuk tabel dipa
  if (obj.nomor_dipa !== undefined && !obj.kodeDipa) obj.kodeDipa = obj.nomor_dipa;
  if (obj.kode_kro !== undefined && !obj.kodeKro) obj.kodeKro = obj.kode_kro;
  if (obj.kode_akun !== undefined && !obj.kodeAkun) obj.kodeAkun = obj.kode_akun;
  if (obj.uraian !== undefined && !obj.akunPerjalananDinas) obj.akunPerjalananDinas = obj.uraian;
  if (obj.uraian !== undefined && !obj.klasifikasiRincianOutput) obj.klasifikasiRincianOutput = obj.uraian;
  if (obj.pagu_awal !== undefined && obj.pagu === undefined) obj.pagu = obj.pagu_awal;
  if (obj.tahun !== undefined && !obj.tahunAnggaran) obj.tahunAnggaran = String(obj.tahun);

  // Kompatibilitas cerdas untuk tabel approval_history
  if (obj.document_id !== undefined && !obj.documentId) obj.documentId = obj.document_id;
  if (obj.document_type !== undefined && !obj.documentType) obj.documentType = obj.document_type;
  if (obj.nomor_dokumen !== undefined && !obj.nomorDokumen) obj.nomorDokumen = obj.nomor_dokumen;
  if (!obj.status) obj.status = obj.to_status || obj.action || "Disetujui";
  if (!obj.catatan) obj.catatan = obj.note || "";
  if (!obj.approver) obj.approver = obj.user_name || "Sekretaris";
  if (!obj.tanggal) obj.tanggal = obj.created_at || new Date().toISOString();
  if (obj.recipient_pegawai_id !== undefined && !obj.recipientPegawaiId) obj.recipientPegawaiId = obj.recipient_pegawai_id;

  // Kompatibilitas cerdas untuk tabel notifikasi
  if (obj.is_read !== undefined && obj.read === undefined) {
    obj.read = obj.is_read === true || obj.is_read === "true" || obj.is_read === 1 || obj.is_read === "1";
  }
  if (obj.action_url !== undefined && !obj.actionUrl) obj.actionUrl = obj.action_url;
  if (obj.link !== undefined && !obj.actionUrl) obj.actionUrl = obj.link;
  if (obj.event_key !== undefined && !obj.eventKey) obj.eventKey = obj.event_key;
  if (obj.created_at !== undefined && !obj.createdAt) obj.createdAt = obj.created_at;
  if (!obj.type) obj.type = "info";

  // Kompatibilitas cerdas untuk tabel arsip_spj
  if (obj.nota_dinas_id !== undefined && !obj.notaDinasId) obj.notaDinasId = obj.nota_dinas_id;
  if (obj.nama_file !== undefined && !obj.namaFile) obj.namaFile = obj.nama_file;
  if (obj.file_size !== undefined && obj.ukuranFile === undefined) obj.ukuranFile = Number(obj.file_size) || 0;
  if (obj.drive_file_id !== undefined && !obj.driveFileId) obj.driveFileId = obj.drive_file_id;
  if (obj.url_file !== undefined && !obj.urlFile) obj.urlFile = obj.url_file;
  if (obj.download_url !== undefined && !obj.downloadUrl) obj.downloadUrl = obj.download_url;
  if (obj.folder_name !== undefined && !obj.folderName) obj.folderName = obj.folder_name;
  if (obj.nomor_spt !== undefined && !obj.nomorSpt) obj.nomorSpt = obj.nomor_spt;
  if (obj.tanggal_spt !== undefined && !obj.tanggalSpt) obj.tanggalSpt = obj.tanggal_spt;
  if (obj.nama_kegiatan !== undefined && !obj.namaKegiatan) obj.namaKegiatan = obj.nama_kegiatan;
  if (obj.lokasi_perjalanan !== undefined && !obj.lokasiPerjalanan) obj.lokasiPerjalanan = obj.lokasi_perjalanan;
  if (obj.uploaded_by !== undefined && !obj.diunggahOleh) obj.diunggahOleh = obj.uploaded_by;
  if ((obj.updated_at || obj.created_at) && !obj.diunggahPada) obj.diunggahPada = obj.updated_at || obj.created_at;
  if (!obj.tipeFile && (obj.nota_dinas_id || obj.drive_file_id)) obj.tipeFile = "application/pdf";

  // Kompatibilitas cerdas untuk tabel penandatangan
  if (obj.role_pejabat !== undefined && !obj.peran) obj.peran = obj.role_pejabat;
  if (obj.pegawai_id !== undefined && !obj.pegawaiId) obj.pegawaiId = obj.pegawai_id;
  if (obj.nama_pejabat !== undefined && !obj.nama) obj.nama = obj.nama_pejabat;
  if (obj.jabatan !== undefined && !obj.jabatanPenandatangan) obj.jabatanPenandatangan = obj.jabatan;
  if (obj.status_aktif !== undefined && !obj.status) {
    obj.status = (obj.status_aktif === true || obj.status_aktif === "true" || obj.status_aktif === "Aktif" || obj.status_aktif === 1 || obj.status_aktif === "1") ? "Aktif" : "Nonaktif";
  }
  // Normalisasi jenis_dokumen & jenisDokumen (abaikan string timestamp ISO)
  var cleanJenis = null;
  var candList = [obj.jenis_dokumen, obj.jenisDokumen];
  for (var c = 0; c < candList.length; c++) {
    var cand = candList[c];
    if (Array.isArray(cand) && cand.length > 0) {
      cleanJenis = cand;
      break;
    } else if (typeof cand === "string") {
      var s = cand.trim();
      if (s.indexOf("[") === 0) {
        try {
          var parsed = JSON.parse(s);
          if (Array.isArray(parsed) && parsed.length > 0) {
            cleanJenis = parsed;
            break;
          }
        } catch (e) {}
      } else if (s.indexOf(",") !== -1) {
        var parts = s.split(",").map(function(item) { return item.trim(); }).filter(function(item) { return item.length > 0; });
        if (parts.length > 0) {
          cleanJenis = parts;
          break;
        }
      } else if (s.length > 0 && s.indexOf("T") === -1 && s.indexOf(":") === -1) {
        cleanJenis = [s];
        break;
      }
    }
  }
  if (cleanJenis) {
    obj.jenis_dokumen = cleanJenis;
    obj.jenisDokumen = cleanJenis;
  } else {
    if (typeof obj.jenis_dokumen === "string" && (obj.jenis_dokumen.indexOf("T") !== -1 || obj.jenis_dokumen.indexOf(":") !== -1)) {
      obj.jenis_dokumen = [];
    }
    if (typeof obj.jenisDokumen === "string" && (obj.jenisDokumen.indexOf("T") !== -1 || obj.jenisDokumen.indexOf(":") !== -1)) {
      obj.jenisDokumen = [];
    }
  }
  if (obj.berlaku_mulai !== undefined && !obj.berlakuMulai) obj.berlakuMulai = obj.berlaku_mulai;
  if (obj.berlaku_sampai !== undefined && !obj.berlakuSampai) obj.berlakuSampai = obj.berlaku_sampai;

  // Kompatibilitas pengaturan_penomoran & riwayat_penomoran
  if (obj.document_type !== undefined && !obj.documentType) obj.documentType = obj.document_type;
  if (obj.running_number !== undefined && obj.runningNumber === undefined) obj.runningNumber = Number(obj.running_number);
  if (obj.booking_date !== undefined && !obj.bookingDate) obj.bookingDate = obj.booking_date;
  if (obj.sub_sequence !== undefined && obj.subSequence === undefined) obj.subSequence = Number(obj.sub_sequence);
  if (obj.booked_for !== undefined && !obj.bookedFor) obj.bookedFor = obj.booked_for;
  if (obj.notes !== undefined && !obj.note) obj.note = obj.notes;
  if (obj.note !== undefined && !obj.notes) obj.notes = obj.note;
  
  return obj;
}

function objectToRowValues(obj, headers) {
  // Mapping fallback jika input SBM dari frontend menggunakan format standar (wilayah, tarif)
  if (obj.wilayah && !obj.provinsi) obj.provinsi = obj.wilayah;
  if (obj.tarif && !obj.uang_harian) obj.uang_harian = obj.tarif;

  // Mapping fallback jika input DIPA dari frontend
  if (obj.kodeDipa && !obj.nomor_dipa) obj.nomor_dipa = obj.kodeDipa;
  if (obj.kodeKro && !obj.kode_kro) obj.kode_kro = obj.kodeKro;
  if (obj.kodeAkun && !obj.kode_akun) obj.kode_akun = obj.kodeAkun;
  if (obj.akunPerjalananDinas && !obj.uraian) obj.uraian = obj.akunPerjalananDinas;
  else if (obj.klasifikasiRincianOutput && !obj.uraian) obj.uraian = obj.klasifikasiRincianOutput;
  else if (obj.program && !obj.uraian) obj.uraian = obj.program;
  if (obj.pagu !== undefined && obj.pagu_awal === undefined) obj.pagu_awal = obj.pagu;
  if (obj.tahunAnggaran && !obj.tahun) obj.tahun = obj.tahunAnggaran;

  // Mapping fallback jika input Nota Dinas dari frontend
  if (obj.perihal && !obj.hal) obj.hal = obj.perihal;
  if (obj.isi && !obj.uraian) obj.uraian = obj.isi;
  if (obj.lampiran && !obj.personil_json) obj.personil_json = obj.lampiran;
  if (obj.lampiran && !obj.lampiran_json) obj.lampiran_json = obj.lampiran;
  if (obj.createdByPegawaiId && !obj.created_by) obj.created_by = obj.createdByPegawaiId;
  if (obj.catatanRevisi && !obj.catatan_revisi) obj.catatan_revisi = obj.catatanRevisi;
  if (obj.tanggalBerangkat && !obj.tanggal_berangkat) obj.tanggal_berangkat = obj.tanggalBerangkat;
  if (obj.tanggalKembali && !obj.tanggal_kembali) obj.tanggal_kembali = obj.tanggalKembali;
  if (obj.lokasiTujuan && !obj.lokasi_tujuan) obj.lokasi_tujuan = obj.lokasiTujuan;
  if (obj.totalBiaya !== undefined && obj.total_biaya === undefined) obj.total_biaya = obj.totalBiaya;
  if (obj.penandatanganId && !obj.penandatangan_id) obj.penandatangan_id = obj.penandatanganId;
  if (obj.dipaId && !obj.dipa_id) obj.dipa_id = obj.dipaId;

  // Mapping fallback jika input SPT dari frontend
  if (obj.notaDinasId && !obj.nota_dinas_id) obj.nota_dinas_id = obj.notaDinasId;
  if (obj.nomorNotaDinas && !obj.nomor_nota_dinas) obj.nomor_nota_dinas = obj.nomorNotaDinas;
  if (obj.tanggalMulai && !obj.tanggal_mulai) obj.tanggal_mulai = obj.tanggalMulai;
  if (obj.tanggalSelesai && !obj.tanggal_selesai) obj.tanggal_selesai = obj.tanggalSelesai;
  if (obj.penandatanganId && !obj.penandatangan_id) obj.penandatangan_id = obj.penandatanganId;
  if (obj.personil && !obj.personil_json) obj.personil_json = obj.personil;
  if (obj.menimbang && !obj.menimbang_json) obj.menimbang_json = obj.menimbang;
  if (obj.catatanRevisi && !obj.catatan_revisi) obj.catatan_revisi = obj.catatanRevisi;
  if (obj.createdByPegawaiId && !obj.created_by) obj.created_by = obj.createdByPegawaiId;

  // Mapping fallback jika input SPPD dari frontend
  if (obj.sptId && !obj.spt_id) obj.spt_id = obj.sptId;
  if (obj.nomorSpt && !obj.nomor_spt) obj.nomor_spt = obj.nomorSpt;
  if (obj.tanggalBerangkat && !obj.tanggal_berangkat) obj.tanggal_berangkat = obj.tanggalBerangkat;
  if (obj.tanggalKembali && !obj.tanggal_harus_kembali) obj.tanggal_harus_kembali = obj.tanggalKembali;
  if (obj.tanggalKembali && !obj.tanggal_kembali) obj.tanggal_kembali = obj.tanggalKembali;
  if (obj.tempatBerangkat && !obj.tempat_berangkat) obj.tempat_berangkat = obj.tempatBerangkat;
  if (obj.tempatTujuan && !obj.tempat_tujuan) obj.tempat_tujuan = obj.tempatTujuan;
  if (obj.transportasi && !obj.moda_transportasi) obj.moda_transportasi = obj.transportasi;
  if (obj.dipaId && !obj.akun_anggaran) obj.akun_anggaran = obj.dipaId;
  if (obj.dipaId && !obj.dipa_id) obj.dipa_id = obj.dipaId;
  if (obj.lamaPerjalanan !== undefined && obj.lama_perjalanan === undefined) obj.lama_perjalanan = obj.lamaPerjalanan;
  if (obj.pengelolaPegawaiId && !obj.pengelola_pegawai_id) obj.pengelola_pegawai_id = obj.pengelolaPegawaiId;
  if (obj.pengelolaNama && !obj.pengelola_nama) obj.pengelola_nama = obj.pengelolaNama;
  if (obj.personil && !obj.personil_json) obj.personil_json = obj.personil;
  if (obj.tandaTanganHalaman2 && !obj.tanda_tangan_halaman2_json) obj.tanda_tangan_halaman2_json = obj.tandaTanganHalaman2;

  // Mapping fallback jika input Laporan dari frontend
  if (obj.sppdId) obj.sppd_id = obj.sppdId;
  if (obj.sptId) obj.spt_id = obj.sptId;
  if (obj.nomorSppd) obj.nomor_sppd = obj.nomorSppd;
  if (obj.tanggalLaporan) obj.tanggal_laporan = obj.tanggalLaporan;
  if (obj.tujuan !== undefined) obj.tempat_tujuan = obj.tujuan;
  if (obj.maksud !== undefined) obj.maksud_perjalanan = obj.maksud;
  if (obj.hasilPelaksanaan !== undefined) obj.hasil_perjalanan = obj.hasilPelaksanaan;
  else if (obj.hasil_pelaksanaan !== undefined) obj.hasil_perjalanan = obj.hasil_pelaksanaan;
  if (obj.kalimatPenutup !== undefined) obj.kesimpulan = obj.kalimatPenutup;
  else if (obj.kalimat_penutup !== undefined) obj.kesimpulan = obj.kalimat_penutup;
  if (obj.materi !== undefined) {
    obj.materi = obj.materi;
    if (!obj.saran) obj.saran = obj.materi;
  }
  if (obj.catatanVerifikasi !== undefined) obj.catatan_verifikasi = obj.catatanVerifikasi;
  if (obj.dokumentasi) obj.dokumentasi_json = obj.dokumentasi;
  if (obj.metodeLaporan !== undefined) obj.metode_laporan = obj.metodeLaporan;
  if (obj.fileLaporan !== undefined) obj.file_laporan_json = obj.fileLaporan;
  if (obj.judulLaporan !== undefined) obj.judul_laporan = obj.judulLaporan;
  if (obj.tempatPelaksanaan !== undefined) obj.tempat_pelaksanaan = obj.tempatPelaksanaan;
  if (obj.nomorSuratTugas !== undefined) obj.nomor_surat_tugas = obj.nomorSuratTugas;
  if (obj.tanggalSuratTugas !== undefined) obj.tanggal_surat_tugas = obj.tanggalSuratTugas;
  if (obj.suratTugas !== undefined) obj.surat_tugas = obj.suratTugas;

  // Mapping fallback jika input approval_history dari frontend
  if (obj.documentId && !obj.document_id) obj.document_id = obj.documentId;
  if (obj.documentType && !obj.document_type) obj.document_type = obj.documentType;
  if (obj.nomorDokumen && !obj.nomor_dokumen) obj.nomor_dokumen = obj.nomorDokumen;
  if (obj.status) {
    if (!obj.to_status) obj.to_status = obj.status;
    if (!obj.action) obj.action = obj.status;
  }
  if (obj.catatan && !obj.note) obj.note = obj.catatan;
  if (obj.approver && !obj.user_name) obj.user_name = obj.approver;
  if (obj.recipientPegawaiId && !obj.recipient_pegawai_id) obj.recipient_pegawai_id = obj.recipientPegawaiId;
  if (obj.tanggal && !obj.created_at) obj.created_at = obj.tanggal;

  // Mapping fallback jika input notifikasi dari frontend
  if (obj.read !== undefined && obj.is_read === undefined) obj.is_read = Boolean(obj.read);
  if (obj.actionUrl !== undefined) {
    if (!obj.action_url) obj.action_url = obj.actionUrl;
    if (!obj.link) obj.link = obj.actionUrl;
  }
  if (obj.eventKey !== undefined && !obj.event_key) obj.event_key = obj.eventKey;
  if (obj.recipientPegawaiId !== undefined && !obj.user_id) obj.user_id = obj.recipientPegawaiId;
  if (obj.createdAt !== undefined && !obj.created_at) obj.created_at = obj.createdAt;

  // Mapping fallback jika input penandatangan dari frontend
  if (obj.peran && !obj.role_pejabat) obj.role_pejabat = obj.peran;
  if (obj.pegawaiId && !obj.pegawai_id) obj.pegawai_id = obj.pegawaiId;
  if (obj.nama && !obj.nama_pejabat) obj.nama_pejabat = obj.nama;
  if (obj.jabatanPenandatangan && !obj.jabatan) obj.jabatan = obj.jabatanPenandatangan;
  if (obj.status && !obj.status_aktif) obj.status_aktif = obj.status;
  if (obj.jenisDokumen !== undefined) obj.jenis_dokumen = obj.jenisDokumen;
  else if (obj.jenis_dokumen !== undefined) obj.jenisDokumen = obj.jenis_dokumen;
  if (obj.berlakuMulai && !obj.berlaku_mulai) obj.berlaku_mulai = obj.berlakuMulai;
  if (obj.berlakuSampai && !obj.berlaku_sampai) obj.berlaku_sampai = obj.berlakuSampai;

  // Mapping fallback jika input SPJ dari frontend
  if (obj.laporanId && !obj.laporan_id) obj.laporan_id = obj.laporanId;
  if (obj.sppdId && !obj.sppd_id) obj.sppd_id = obj.sppdId;
  if (obj.tanggalDiterima && !obj.tanggal_diterima) obj.tanggal_diterima = obj.tanggalDiterima;
  if (obj.tanggalDiterima && !obj.tanggal_pengajuan) obj.tanggal_pengajuan = obj.tanggalDiterima;
  if (obj.checklist && !obj.checklist_json) obj.checklist_json = obj.checklist;
  if (obj.realisasiBiaya && !obj.realisasi_biaya_json) obj.realisasi_biaya_json = obj.realisasiBiaya;

  // Mapping fallback pengaturan_penomoran & riwayat_penomoran dari frontend
  if (obj.documentType && !obj.document_type) obj.document_type = obj.documentType;
  if (obj.runningNumber !== undefined && obj.running_number === undefined) obj.running_number = obj.runningNumber;
  if (obj.bookingDate !== undefined && !obj.booking_date) obj.booking_date = obj.bookingDate;
  if (obj.subSequence !== undefined && obj.sub_sequence === undefined) obj.sub_sequence = Number(obj.subSequence);
  if (obj.bookedFor !== undefined && !obj.booked_for) obj.booked_for = obj.bookedFor;
  if (obj.note !== undefined && !obj.notes) obj.notes = obj.note;
  if (obj.notes !== undefined && !obj.note) obj.note = obj.notes;

  // Simpan data_json lengkap segar jika kolom data_json ada di sheet
  if (headers.indexOf("data_json") !== -1) {
    try {
      var copyForJson = {};
      for (var prop in obj) {
        if (prop !== "data_json") {
          // Buang dataUrl base64 besar dari data_json agar sel tidak melebihi 50,000 karakter
          if (prop === "file_laporan_json" || prop === "file_laporan" || prop === "fileLaporan") {
            if (obj[prop] && typeof obj[prop] === "object") {
              var fClone = {};
              for (var fp in obj[prop]) {
                if (fp === "dataUrl" || fp === "data_url") {
                  if (typeof obj[prop][fp] === "string" && obj[prop][fp].length > 500) {
                    fClone[fp] = "";
                  } else {
                    fClone[fp] = obj[prop][fp];
                  }
                } else {
                  fClone[fp] = obj[prop][fp];
                }
              }
              copyForJson[prop] = fClone;
              continue;
            }
          }
          if (prop === "dokumentasi" || prop === "dokumentasi_json") {
            if (Array.isArray(obj[prop])) {
              copyForJson[prop] = obj[prop].map(function(item) {
                if (item && typeof item === "object") {
                  var dClone = {};
                  for (var dp in item) {
                    if (dp === "dataUrl" || dp === "url") {
                      if (typeof item[dp] === "string" && item[dp].length > 500) {
                        dClone[dp] = "";
                      } else {
                        dClone[dp] = item[dp];
                      }
                    } else {
                      dClone[dp] = item[dp];
                    }
                  }
                  return dClone;
                }
                return item;
              });
              continue;
            }
          }
          copyForJson[prop] = obj[prop];
        }
      }
      obj.data_json = JSON.stringify(copyForJson);
    } catch (e) {}
  }

  var row = [];
  for (var i = 0; i < headers.length; i++) {
    var key = headers[i];
    var val = (obj[key] !== undefined) ? obj[key] : "";
    
    // Serialisasi jika bertipe objek/array ke JSON string
    if (val instanceof Date) {
      val = Utilities.formatDate(val, Session.getScriptTimeZone() || "Asia/Makassar", "yyyy-MM-dd");
    } else if (typeof val === "object" && val !== null) {
      val = JSON.stringify(val);
    }
    // Proteksi batas 50,000 karakter per sel Google Sheets
    if (typeof val === "string" && val.length > 49000) {
      val = val.substring(0, 49000);
    }
    row.push(val);
  }
  return row;
}

function hashSha256(str) {
  var signature = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8);
  var hash = "";
  for (var i = 0; i < signature.length; i++) {
    var byteVal = signature[i];
    if (byteVal < 0) byteVal += 256;
    var byteHex = byteVal.toString(16);
    if (byteHex.length === 1) byteHex = "0" + byteHex;
    hash += byteHex;
  }
  return hash;
}

function jsonResponse(data, statusCode) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
