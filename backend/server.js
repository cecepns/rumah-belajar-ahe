require('dotenv').config();

const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'ahe_bimbel_secret_key';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const UPLOAD_DIR = path.join(__dirname, process.env.UPLOAD_DIR || 'uploads-bimbel-ahe');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// =====================================================================
// MIDDLEWARE & DATABASE POOL
// =====================================================================
app.use(
  cors({
    origin: process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== '*' ? process.env.CORS_ORIGIN.split(',') : '*',
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use((req, _res, next) => {
  if (req.url.startsWith('/bimbel-ahe/api/')) {
    req.url = req.url.replace('/bimbel-ahe', '');
  } else if (req.url.startsWith('/bimbel-ahe/uploads/')) {
    req.url = req.url.replace('/bimbel-ahe', '');
  } else if (req.url.startsWith('/bimbel-ahe/')) {
    req.url = req.url.replace('/bimbel-ahe', '/api');
  } else if (!req.url.startsWith('/api/') && !req.url.startsWith('/uploads/')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  next();
});
app.use('/uploads', express.static(UPLOAD_DIR));

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'bimbel_anak_hebat',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
});

async function ensureColumnsExist(tableName, columnSpecs) {
  const [cols] = await pool.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tableName]
  );
  const existing = new Set(cols.map((c) => String(c.COLUMN_NAME).toLowerCase()));
  for (const spec of columnSpecs) {
    if (!existing.has(spec.name.toLowerCase())) {
      await pool.query(`ALTER TABLE \`${tableName}\` ADD COLUMN ${spec.definition}`);
    }
  }
}

let schemaReadyPromise = null;
function ensureSchemaUpToDate() {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    try {
      await ensureColumnsExist('program', [
        { name: 'jenjang', definition: "`jenjang` VARCHAR(50) NOT NULL DEFAULT 'TK-SD' AFTER `kategori`" },
        { name: 'skema_harga', definition: '`skema_harga` LONGTEXT NULL AFTER `biaya_spp`' },
      ]);

      await ensureColumnsExist('paket_spp', [
        { name: 'jenjang', definition: "`jenjang` VARCHAR(50) NOT NULL DEFAULT 'TK-SD' AFTER `badge`" },
      ]);

      await ensureColumnsExist('absensi_siswa', [
        { name: 'jam_datang', definition: '`jam_datang` TIME NULL AFTER `status`' },
        { name: 'jam_pulang', definition: '`jam_pulang` TIME NULL AFTER `jam_datang`' },
        { name: 'durasi_target_menit', definition: '`durasi_target_menit` SMALLINT NOT NULL DEFAULT 60 AFTER `jam_pulang`' },
        { name: 'durasi_aktual_menit', definition: '`durasi_aktual_menit` SMALLINT NULL AFTER `durasi_target_menit`' },
        { name: 'status_durasi', definition: "`status_durasi` ENUM('ontime', 'kekurangan', 'kelebihan') NULL AFTER `durasi_aktual_menit`" },
        { name: 'selisih_menit', definition: '`selisih_menit` SMALLINT NULL AFTER `status_durasi`' },
      ]);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`sop_dokumen\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`judul\` VARCHAR(160) NOT NULL,
          \`kategori\` ENUM('guru', 'ortu', 'umum') NOT NULL DEFAULT 'guru',
          \`ringkasan\` VARCHAR(300) NULL,
          \`isi_sop\` LONGTEXT NOT NULL,
          \`lampiran\` VARCHAR(255) NULL,
          \`urutan\` INT NOT NULL DEFAULT 1,
          \`status\` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
          \`created_by\` INT NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`prestasi_siswa\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`siswa_id\` INT NULL,
          \`nama_siswa\` VARCHAR(120) NOT NULL,
          \`program_jenjang\` VARCHAR(80) NOT NULL,
          \`judul_prestasi\` VARCHAR(200) NOT NULL,
          \`tingkat\` VARCHAR(80) NOT NULL DEFAULT 'Sekolah',
          \`tanggal\` DATE NOT NULL,
          \`keterangan\` TEXT NULL,
          \`foto\` VARCHAR(255) NULL,
          \`created_by\` INT NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (\`siswa_id\`) REFERENCES \`siswa\`(\`id\`) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`testimoni_ortu\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`nama_ortu\` VARCHAR(120) NOT NULL,
          \`nama_siswa\` VARCHAR(120) NOT NULL,
          \`program_jenjang\` VARCHAR(80) NULL,
          \`sumber\` ENUM('Reguler', 'Trial Class') NOT NULL DEFAULT 'Reguler',
          \`rating\` TINYINT NOT NULL DEFAULT 5,
          \`isi_testimoni\` TEXT NOT NULL,
          \`tanggal\` DATE NOT NULL,
          \`status_tampil\` ENUM('aktif', 'arsip') NOT NULL DEFAULT 'aktif',
          \`created_by\` INT NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`catatan_rapat\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`judul_rapat\` VARCHAR(160) NOT NULL,
          \`tanggal_rapat\` DATE NOT NULL,
          \`bulan\` TINYINT NOT NULL,
          \`tahun\` SMALLINT NOT NULL,
          \`pimpinan_rapat\` VARCHAR(120) NOT NULL,
          \`peserta\` TEXT NULL,
          \`agenda\` TEXT NOT NULL,
          \`hasil_keputusan\` LONGTEXT NOT NULL,
          \`tindak_lanjut\` TEXT NULL,
          \`status\` ENUM('draft', 'final') NOT NULL DEFAULT 'final',
          \`created_by\` INT NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`materi_bank_soal\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`judul\` VARCHAR(160) NOT NULL,
          \`jenis\` ENUM('Materi Ajar', 'Bank Soal', 'Modul Latihan') NOT NULL DEFAULT 'Materi Ajar',
          \`jenjang\` VARCHAR(50) NOT NULL DEFAULT 'SD',
          \`mata_pelajaran\` VARCHAR(100) NOT NULL,
          \`tingkat_kesulitan\` ENUM('Dasar', 'Menengah', 'Lanjut') NOT NULL DEFAULT 'Dasar',
          \`deskripsi\` TEXT NULL,
          \`konten_ringkas\` LONGTEXT NULL,
          \`file_url\` VARCHAR(255) NULL,
          \`guru_id\` INT NULL,
          \`pembuat_nama\` VARCHAR(120) NOT NULL,
          \`status_review\` ENUM('menunggu_review', 'disetujui', 'revisi') NOT NULL DEFAULT 'menunggu_review',
          \`catatan_admin\` TEXT NULL,
          \`direview_oleh\` VARCHAR(120) NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`trial_class\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`nama_siswa\` VARCHAR(120) NOT NULL,
          \`kelas_saat_ini\` VARCHAR(50) NOT NULL,
          \`sekolah\` VARCHAR(120) NOT NULL,
          \`nama_ortu\` VARCHAR(120) NULL,
          \`no_hp_ortu\` VARCHAR(25) NOT NULL,
          \`program_minat\` VARCHAR(100) NOT NULL DEFAULT 'Baca Tulis AHE',
          \`semester\` TINYINT NOT NULL DEFAULT 1,
          \`tahun\` SMALLINT NOT NULL,
          \`tanggal_pelaksanaan\` DATE NOT NULL,
          \`jam_pelaksanaan\` VARCHAR(50) NOT NULL DEFAULT '09:00 - 10:30',
          \`status_kehadiran\` ENUM('terdaftar', 'hadir', 'tidak_hadir', 'lanjut_daftar') NOT NULL DEFAULT 'terdaftar',
          \`catatan_testimoni_ortu\` TEXT NULL,
          \`rating_ortu\` TINYINT NULL,
          \`created_by\` INT NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`jadwal_pengganti\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`siswa_id\` INT NOT NULL,
          \`kelas_id\` INT NULL,
          \`guru_id\` INT NULL,
          \`tanggal_asal\` DATE NOT NULL,
          \`hari_asal\` VARCHAR(30) NULL,
          \`alasan_tidak_masuk\` VARCHAR(255) NULL,
          \`tanggal_pengganti\` DATE NOT NULL,
          \`hari_pengganti\` VARCHAR(30) NULL,
          \`jam_mulai\` TIME NOT NULL,
          \`jam_selesai\` TIME NOT NULL,
          \`ruangan\` VARCHAR(50) NULL,
          \`status_kehadiran\` ENUM('terjadwal', 'hadir', 'tidak_hadir', 'batal') NOT NULL DEFAULT 'terjadwal',
          \`catatan\` TEXT NULL,
          \`created_by\` INT NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (\`siswa_id\`) REFERENCES \`siswa\`(\`id\`) ON DELETE CASCADE,
          FOREIGN KEY (\`kelas_id\`) REFERENCES \`kelas\`(\`id\`) ON DELETE SET NULL,
          FOREIGN KEY (\`guru_id\`) REFERENCES \`karyawan_guru\`(\`id\`) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await ensureColumnsExist('siswa', [
        { name: 'tempat_lahir', definition: '`tempat_lahir` VARCHAR(100) NULL AFTER `nama_panggilan`' },
        { name: 'sekolah_asal', definition: '`sekolah_asal` VARCHAR(120) NULL AFTER `alamat`' },
        { name: 'kelas_sekolah', definition: '`kelas_sekolah` VARCHAR(40) NULL AFTER `sekolah_asal`' },
        { name: 'anak_ke', definition: '`anak_ke` VARCHAR(20) NULL AFTER `kelas_sekolah`' },
        { name: 'nama_ayah', definition: '`nama_ayah` VARCHAR(120) NULL AFTER `nama_ortu`' },
        { name: 'nama_ibu', definition: '`nama_ibu` VARCHAR(120) NULL AFTER `nama_ayah`' },
        { name: 'pekerjaan_ortu', definition: '`pekerjaan_ortu` VARCHAR(120) NULL AFTER `no_hp_ortu`' },
        { name: 'pernah_les', definition: "`pernah_les` ENUM('Ya', 'Tidak') NULL AFTER `pekerjaan_ortu`" },
        { name: 'sumber_info', definition: '`sumber_info` VARCHAR(100) NULL AFTER `pernah_les`' },
      ]);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`foto_kegiatan\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`judul\` VARCHAR(160) NOT NULL,
          \`kategori\` VARCHAR(80) NOT NULL DEFAULT 'Kegiatan Belajar',
          \`deskripsi\` TEXT NULL,
          \`foto\` VARCHAR(255) NOT NULL,
          \`tanggal\` DATE NULL,
          \`urutan\` INT NOT NULL DEFAULT 1,
          \`status_tampil\` ENUM('aktif', 'arsip') NOT NULL DEFAULT 'aktif',
          \`created_by\` INT NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`pendaftaran_siswa\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`no_pendaftaran\` VARCHAR(50) NOT NULL UNIQUE,
          \`nama_siswa\` VARCHAR(120) NOT NULL,
          \`nama_panggilan\` VARCHAR(60) NULL,
          \`tempat_lahir\` VARCHAR(100) NULL,
          \`tanggal_lahir\` DATE NULL,
          \`jenis_kelamin\` ENUM('L', 'P') NOT NULL DEFAULT 'L',
          \`alamat\` TEXT NULL,
          \`sekolah_asal\` VARCHAR(120) NULL,
          \`kelas_sekolah\` VARCHAR(40) NULL,
          \`anak_ke\` VARCHAR(20) NULL,
          \`nama_ayah\` VARCHAR(120) NULL,
          \`nama_ibu\` VARCHAR(120) NULL,
          \`no_hp_ortu\` VARCHAR(25) NOT NULL,
          \`pekerjaan_ortu\` VARCHAR(120) NULL,
          \`program_diikuti\` TEXT NOT NULL,
          \`frekuensi_pertemuan\` VARCHAR(40) NULL,
          \`hari_jadwal\` VARCHAR(200) NULL,
          \`tanggal_mulai\` DATE NULL,
          \`paket_pembayaran\` VARCHAR(60) NOT NULL DEFAULT '1 Bulan',
          \`paket_spp_id\` INT NULL,
          \`pernah_les\` ENUM('Ya', 'Tidak') NOT NULL DEFAULT 'Tidak',
          \`keterangan_les\` VARCHAR(255) NULL,
          \`sumber_info\` VARCHAR(100) NULL,
          \`setuju_tata_tertib\` TINYINT(1) NOT NULL DEFAULT 1,
          \`nama_penandatangan\` VARCHAR(120) NOT NULL,
          \`tanda_tangan\` VARCHAR(255) NULL,
          \`tanggal_ttd\` DATE NOT NULL,
          \`status\` ENUM('baru', 'dihubungi', 'diterima', 'ditolak') NOT NULL DEFAULT 'baru',
          \`catatan_admin\` TEXT NULL,
          \`siswa_id\` INT NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (\`paket_spp_id\`) REFERENCES \`paket_spp\`(\`id\`) ON DELETE SET NULL,
          FOREIGN KEY (\`siswa_id\`) REFERENCES \`siswa\`(\`id\`) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(
        `INSERT IGNORE INTO pengaturan_sistem (kunci, nilai, deskripsi) VALUES
         ('tagline_lembaga', 'Belajar Nyaman, Ceria, dan Terarah dari TK hingga SMA', 'Tagline utama pada halaman promosi'),
         ('tentang_lembaga', 'Rumah Belajar Anak Hebat (AHE) menghadirkan pendampingan belajar dengan jumlah siswa terbatas per kelas agar setiap anak mendapat perhatian optimal. Mulai dari program Les Baca AHE, Calistung, Bimbel SD/SMP/SMA, hingga kelas khusus Bahasa Inggris dan Matematika, lengkap dengan laporan perkembangan berkala untuk orang tua.', 'Deskripsi sepintas tentang Rumah Belajar pada halaman promosi'),
         ('jam_operasional', 'Senin - Sabtu, 08.00 - 17.30 WIB', 'Jam operasional bimbingan belajar'),
         ('keunggulan_lembaga', 'Kelas kecil maks 5 siswa (Baca) & 8 siswa (Bimbel)|Metode AHE menyenangkan & mudah dipahami anak|Monitor belajar harian & rapor perkembangan bulanan|Pilihan paket hemat 1, 3, 6, hingga 12 bulan', 'Daftar poin keunggulan dipisahkan tanda |')`
      );

      await ensureColumnsExist('pendaftaran_siswa', [
        { name: 'frekuensi_pertemuan', definition: '`frekuensi_pertemuan` VARCHAR(40) NULL AFTER `program_diikuti`' },
      ]);

      await pool.query(
        `UPDATE pengaturan_sistem
         SET nilai = 'Jln. Raya Tugaran No. 54 Cipanas - Cianjur, Jawa Barat'
         WHERE kunci = 'alamat_lembaga'
           AND (nilai IS NULL OR nilai = '' OR nilai IN ('Jl. Pendidikan No. 10, Magetan', 'Magetan, Jawa Timur'))`
      );
      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`kategori_belajar\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`kode\` VARCHAR(60) NOT NULL UNIQUE,
          \`nama\` VARCHAR(100) NOT NULL,
          \`jenis\` ENUM('semua', 'program', 'kelas') NOT NULL DEFAULT 'semua',
          \`kapasitas_default\` INT NOT NULL DEFAULT 5,
          \`keterangan\` VARCHAR(255) NULL,
          \`status\` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      const [enumCols] = await pool.query(
        `SELECT TABLE_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME IN ('program', 'kelas')
           AND COLUMN_NAME = 'kategori'`
      );
      for (const col of enumCols) {
        if (String(col.DATA_TYPE).toLowerCase() === 'enum') {
          await pool.query(`ALTER TABLE \`${col.TABLE_NAME}\` MODIFY COLUMN \`kategori\` VARCHAR(80) NOT NULL DEFAULT 'baca'`);
        }
      }

      await pool.query(
        `INSERT IGNORE INTO \`kategori_belajar\` (\`kode\`, \`nama\`, \`jenis\`, \`kapasitas_default\`, \`keterangan\`, \`status\`) VALUES
         ('baca', 'Kelas Baca', 'semua', 5, 'Kelas membaca metode AHE (default maks 5 siswa)', 'aktif'),
         ('bimbel', 'Kelas Bimbel', 'semua', 8, 'Kelas bimbingan belajar reguler (default maks 8 siswa)', 'aktif')`
      );

      await pool.query(
        `UPDATE pengaturan_sistem
         SET nilai = '6287821562185'
         WHERE kunci = 'no_hp_lembaga'
           AND (nilai IS NULL OR nilai = '' OR nilai = '6287868365496')`
      );

      await ensureColumnsExist('siswa', [
        { name: 'paket_durasi_bulan', definition: '`paket_durasi_bulan` TINYINT NOT NULL DEFAULT 1 AFTER `spp_nominal`' },
        { name: 'tanggal_jatuh_tempo_berikutnya', definition: '`tanggal_jatuh_tempo_berikutnya` DATE NULL AFTER `paket_durasi_bulan`' },
      ]);

      await ensureColumnsExist('karyawan_guru', [
        { name: 'pendapatan_tambahan', definition: '`pendapatan_tambahan` DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER `tarif_gaji`' },
        { name: 'keterangan_tambahan', definition: '`keterangan_tambahan` VARCHAR(255) NULL AFTER `pendapatan_tambahan`' },
      ]);

      await ensureColumnsExist('absensi_guru', [
        { name: 'status_pulang', definition: "`status_pulang` ENUM('pulang_awal', 'tepat_waktu', 'melebihi_jadwal') NULL DEFAULT NULL AFTER `menit_terlambat`" },
        { name: 'menit_selisih_pulang', definition: '`menit_selisih_pulang` INT NOT NULL DEFAULT 0 AFTER `status_pulang`' },
      ]);

      const [kompCols] = await pool.query(
        `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'komponen_gaji' AND COLUMN_NAME = 'jenis'`
      );
      if (kompCols[0] && !String(kompCols[0].COLUMN_TYPE || '').includes('pendapatan_tambahan')) {
        await pool.query(
          "ALTER TABLE `komponen_gaji` MODIFY COLUMN `jenis` ENUM('bonus', 'pendapatan_tambahan', 'kasbon', 'potongan') NOT NULL"
        );
      }
    } catch (err) {
      console.error('[Auto-Migration Warning]', err.message);
    }
  })();
  return schemaReadyPromise;
}

app.use('/api', async (_req, _res, next) => {
  await ensureSchemaUpToDate();
  next();
});

// =====================================================================
// UPLOAD CONFIGURATION (MULTER)
// =====================================================================
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowed.includes(ext)) {
      return cb(new Error('Format file harus JPG, PNG, WEBP, atau PDF'));
    }
    cb(null, true);
  },
});

// =====================================================================
// HELPERS
// =====================================================================
function sanitizeStr(val, maxLen = 500) {
  if (val === undefined || val === null) return '';
  return String(val).trim().slice(0, maxLen);
}

function getWibNow() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const timeStr = `${hour}:${map.minute}:${map.second}`;
  return {
    dateStr,
    timeStr,
    dateTimeSql: `${dateStr} ${timeStr}`,
    totalMinutes: Number(hour) * 60 + Number(map.minute),
    month: Number(map.month),
    year: Number(map.year),
  };
}

function buildSqlDateTime(tanggal, timeVal) {
  if (!timeVal) return null;
  const raw = String(timeVal).trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw)) {
    return `${raw.slice(0, 10)} ${raw.slice(11, 16)}:00`;
  }
  const hm = raw.slice(0, 5);
  if (!/^\d{2}:\d{2}$/.test(hm)) return null;
  return `${tanggal} ${hm}:00`;
}

function extractTimeHm(val) {
  if (!val) return '';
  const raw = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw)) return raw.slice(11, 16);
  if (/^\d{2}:\d{2}/.test(raw)) return raw.slice(0, 5);
  return '';
}

function computeCheckoutStatus(jamPulangVal, jamPulangBaku = '16:00') {
  const hm = extractTimeHm(jamPulangVal);
  if (!hm) return { status_pulang: null, menit_selisih_pulang: 0 };
  const [ph, pm] = hm.split(':').map(Number);
  const [bh, bm] = extractTimeHm(jamPulangBaku || '16:00').split(':').map(Number);
  if (Number.isNaN(ph) || Number.isNaN(pm) || Number.isNaN(bh) || Number.isNaN(bm)) {
    return { status_pulang: null, menit_selisih_pulang: 0 };
  }
  const actual = ph * 60 + pm;
  const target = bh * 60 + bm;
  const diff = actual - target;
  if (diff < 0) return { status_pulang: 'pulang_awal', menit_selisih_pulang: Math.abs(diff) };
  if (diff === 0) return { status_pulang: 'tepat_waktu', menit_selisih_pulang: 0 };
  return { status_pulang: 'melebihi_jadwal', menit_selisih_pulang: diff };
}

function parsePagination(query, allowedSort = ['id'], defaultSort = 'id') {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const rawLimit = parseInt(query.limit, 10) || 10;
  const limit = Math.min(100, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  const search = sanitizeStr(query.search || '', 120);
  const sortBy = allowedSort.includes(query.sortBy) ? query.sortBy : defaultSort;
  const sortOrder = String(query.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  return { page, limit, offset, search, sortBy, sortOrder };
}

function sendPaginated(res, data, total, page, limit, extra = {}) {
  return res.json({
    success: true,
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    ...extra,
  });
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function getSettingsMap() {
  const [rows] = await pool.query('SELECT kunci, nilai FROM pengaturan_sistem');
  const map = {};
  for (const row of rows) {
    map[row.kunci] = row.nilai;
  }
  return map;
}

async function writeLog(user, aksi, detail) {
  try {
    await pool.query(
      'INSERT INTO log_aktivitas (user_id, nama_user, role, aksi, detail) VALUES (?, ?, ?, ?, ?)',
      [user?.id || null, user?.nama || 'System', user?.role || 'system', aksi, detail]
    );
  } catch (err) {
    console.error('Log error:', err.message);
  }
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ success: false, message: 'Sesi tidak valid, silakan login kembali' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Token kedaluwarsa atau tidak valid' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda tidak memiliki izin untuk fitur ini',
      });
    }
    next();
  };
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

// =====================================================================
// HEALTH CHECK
// =====================================================================
app.get(
  '/api/health',
  asyncHandler(async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ success: true, message: 'Server & Database terhubung', timestamp: new Date().toISOString() });
  })
);

// =====================================================================
// AUTH ROUTES
// =====================================================================
app.post(
  '/api/auth/login',
  asyncHandler(async (req, res) => {
    const username = sanitizeStr(req.body.username, 60);
    const password = String(req.body.password || '');

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username dan password wajib diisi' });
    }

    const [users] = await pool.query('SELECT * FROM users WHERE username = ? LIMIT 1', [username]);
    if (users.length === 0) {
      return res.status(401).json({ success: false, message: 'Username atau password salah' });
    }

    const user = users[0];
    if (user.status !== 'aktif') {
      return res.status(403).json({ success: false, message: 'Akun Anda sedang dinonaktifkan' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Username atau password salah' });
    }

    let guruId = null;
    if (user.role === 'guru') {
      const [gRows] = await pool.query('SELECT id FROM karyawan_guru WHERE user_id = ? LIMIT 1', [user.id]);
      guruId = gRows[0]?.id || null;
    }

    const payload = {
      id: user.id,
      nama: user.nama,
      username: user.username,
      role: user.role,
      guru_id: guruId,
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
    await writeLog(payload, 'LOGIN', `${user.nama} (${user.role}) berhasil login`);

    res.json({
      success: true,
      message: 'Login berhasil',
      data: {
        token,
        user: {
          id: user.id,
          nama: user.nama,
          username: user.username,
          email: user.email,
          role: user.role,
          no_hp: user.no_hp,
          foto: user.foto,
          guru_id: guruId,
        },
      },
    });
  })
);

app.post(
  '/api/auth/register',
  asyncHandler(async (req, res) => {
    const nama = sanitizeStr(req.body.nama, 120);
    const username = sanitizeStr(req.body.username, 60);
    const email = sanitizeStr(req.body.email, 120);
    const no_hp = sanitizeStr(req.body.no_hp, 25);
    const password = String(req.body.password || '');

    if (!nama || !username || password.length < 4) {
      return res.status(400).json({ success: false, message: 'Nama, username, dan password (min 4 karakter) wajib diisi' });
    }

    const [exists] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
    if (exists.length > 0) {
      return res.status(409).json({ success: false, message: 'Username sudah digunakan' });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (nama, username, email, password_hash, role, no_hp, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [nama, username, email || null, hash, 'ortu', no_hp || null, 'aktif']
    );

    res.status(201).json({
      success: true,
      message: 'Registrasi akun orang tua berhasil',
      data: { id: result.insertId, nama, username, role: 'ortu' },
    });
  })
);

app.get(
  '/api/auth/profile',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      'SELECT id, nama, username, email, role, no_hp, foto, status, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan' });
    }
    const settings = await getSettingsMap();
    res.json({
      success: true,
      data: {
        ...rows[0],
        guru_id: req.user.guru_id,
        menu_sidebar_guru: settings.menu_sidebar_guru ? JSON.parse(settings.menu_sidebar_guru) : {},
      },
    });
  })
);

app.put(
  '/api/auth/profile',
  authMiddleware,
  upload.single('foto'),
  asyncHandler(async (req, res) => {
    const nama = sanitizeStr(req.body.nama, 120);
    const email = sanitizeStr(req.body.email, 120);
    const no_hp = sanitizeStr(req.body.no_hp, 25);
    const password = String(req.body.password || '');

    if (!nama) {
      return res.status(400).json({ success: false, message: 'Nama wajib diisi' });
    }

    const updates = ['nama = ?', 'email = ?', 'no_hp = ?'];
    const params = [nama, email || null, no_hp || null];

    if (req.file) {
      updates.push('foto = ?');
      params.push(`/uploads/${req.file.filename}`);
    }
    if (password.length >= 4) {
      const hash = await bcrypt.hash(password, 10);
      updates.push('password_hash = ?');
      params.push(hash);
    }

    params.push(req.user.id);
    await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    const [rows] = await pool.query(
      'SELECT id, nama, username, email, role, no_hp, foto, status FROM users WHERE id = ?',
      [req.user.id]
    );
    res.json({ success: true, message: 'Profil berhasil diperbarui', data: rows[0] });
  })
);

// =====================================================================
// DASHBOARD (ADMIN & OWNER)
// =====================================================================
app.get(
  '/api/dashboard',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const wib = getWibNow();
    const bulan = parseInt(req.query.bulan, 10) || wib.month;
    const tahun = parseInt(req.query.tahun, 10) || wib.year;
    const today = wib.dateStr;

    const [[siswaStats]] = await pool.query(
      `SELECT 
        COUNT(*) AS total_siswa,
        SUM(CASE WHEN status = 'aktif' THEN 1 ELSE 0 END) AS siswa_aktif
       FROM siswa`
    );

    const [[kelasStats]] = await pool.query(
      "SELECT COUNT(*) AS total_kelas FROM kelas WHERE status = 'aktif'"
    );

    const [[guruStats]] = await pool.query(
      "SELECT COUNT(*) AS total_guru FROM karyawan_guru WHERE status = 'aktif'"
    );

    const [[hadirToday]] = await pool.query(
      "SELECT COUNT(*) AS guru_hadir FROM absensi_guru WHERE tanggal = ? AND status_kehadiran = 'hadir'",
      [today]
    );

    const [[pendapatanRow]] = await pool.query(
      `SELECT COALESCE(SUM(nominal), 0) AS total_pendapatan
       FROM pembayaran
       WHERE status = 'lunas' AND MONTH(tanggal_bayar) = ? AND YEAR(tanggal_bayar) = ?`,
      [bulan, tahun]
    );

    const [[modulJualRow]] = await pool.query(
      `SELECT COALESCE(SUM(total_harga), 0) AS total_modul
       FROM transaksi_modul
       WHERE jenis = 'keluar' AND status_bayar = 'lunas' AND MONTH(tanggal) = ? AND YEAR(tanggal) = ?`,
      [bulan, tahun]
    );

    const [programStats] = await pool.query(
      `SELECT p.id, p.nama_program, p.kategori,
        COUNT(s.id) AS total_anak,
        SUM(CASE WHEN EXISTS (
          SELECT 1 FROM pembayaran pb
          WHERE pb.siswa_id = s.id AND pb.jenis_pembayaran = 'spp'
          AND pb.bulan = ? AND pb.tahun = ? AND pb.status = 'lunas'
        ) THEN 1 ELSE 0 END) AS lunas
       FROM program p
       LEFT JOIN siswa s ON s.program_id = p.id AND s.status = 'aktif'
       WHERE p.status = 'aktif'
       GROUP BY p.id
       ORDER BY total_anak DESC`,
      [bulan, tahun]
    );

    const [targetRows] = await pool.query(
      'SELECT * FROM target_bulanan WHERE bulan = ? AND tahun = ? LIMIT 1',
      [bulan, tahun]
    );

    const [stokMenipis] = await pool.query(
      'SELECT id, kode_modul, nama_modul, stok, stok_minimum FROM modul WHERE stok <= stok_minimum ORDER BY stok ASC LIMIT 5'
    );

    const totalPendapatan = Number(pendapatanRow.total_pendapatan) + Number(modulJualRow.total_modul);

    let ownerFinancial = null;
    if (req.user.role === 'owner') {
      const [[pengeluaranRow]] = await pool.query(
        'SELECT COALESCE(SUM(nominal), 0) AS total_pengeluaran FROM pengeluaran_unit WHERE MONTH(tanggal) = ? AND YEAR(tanggal) = ?',
        [bulan, tahun]
      );
      const [[gajiRow]] = await pool.query(
        "SELECT COALESCE(SUM(gaji_bersih), 0) AS total_gaji FROM register_gaji WHERE status = 'dibayar' AND bulan = ? AND tahun = ?",
        [bulan, tahun]
      );
      const totalPengeluaran = Number(pengeluaranRow.total_pengeluaran);
      const totalGaji = Number(gajiRow.total_gaji);
      const labaBersih = totalPendapatan - totalPengeluaran - totalGaji;
      ownerFinancial = {
        pendapatan_spp_daftar: Number(pendapatanRow.total_pendapatan),
        pendapatan_modul: Number(modulJualRow.total_modul),
        total_pendapatan: totalPendapatan,
        pengeluaran_unit: totalPengeluaran,
        gaji_guru: totalGaji,
        laba_bersih: labaBersih,
      };
    }

    res.json({
      success: true,
      data: {
        periode: { bulan, tahun },
        kpi: {
          siswa_aktif: Number(siswaStats.siswa_aktif || 0),
          total_siswa: Number(siswaStats.total_siswa || 0),
          total_kelas: Number(kelasStats.total_kelas || 0),
          guru_hadir_hari_ini: Number(hadirToday.guru_hadir || 0),
          total_guru: Number(guruStats.total_guru || 0),
          pendapatan_bulan: totalPendapatan,
          laba_bersih: ownerFinancial ? ownerFinancial.laba_bersih : null,
        },
        program_stats: programStats.map((r) => ({
          ...r,
          total_anak: Number(r.total_anak),
          lunas: Number(r.lunas || 0),
          belum: Math.max(0, Number(r.total_anak) - Number(r.lunas || 0)),
        })),
        target: targetRows[0] || { target_pendapatan: 10000000, target_siswa_aktif: 35 },
        stok_menipis: stokMenipis,
        laba_rugi_summary: ownerFinancial,
      },
    });
  })
);

// =====================================================================
// MASTER DATA: SISWA
// =====================================================================
const VALID_PAKET_DURASI = [1, 3, 6, 12];

function normalizeDueDay(val, fallback = 10) {
  const parsed = parseInt(val, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return Math.min(31, Math.max(1, parseInt(fallback, 10) || 10));
  return Math.min(31, parsed);
}

function normalizePaketDurasi(val, fallback = 1) {
  const parsed = parseInt(val, 10);
  return VALID_PAKET_DURASI.includes(parsed) ? parsed : fallback;
}

function parsePaketDurasiFromLabel(label) {
  if (!label) return 1;
  const match = String(label).match(/(12|6|3|1)/);
  return match ? normalizePaketDurasi(match[1], 1) : 1;
}

function computeNextDueDateSql(tanggalMulaiStr, durasiBulan, dueDay) {
  if (!tanggalMulaiStr || Number(durasiBulan) <= 1) return null;
  const parts = String(tanggalMulaiStr).slice(0, 10).split('-').map((n) => parseInt(n, 10));
  const [y, m, d] = parts;
  if (!y || !m) return null;
  const totalMonths = y * 12 + (m - 1) + Number(durasiBulan);
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const lastDayOfTargetMonth = new Date(targetYear, targetMonth, 0).getDate();
  const clampedDay = Math.min(normalizeDueDay(dueDay, d || 10), lastDayOfTargetMonth);
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

app.get(
  '/api/siswa',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search, sortBy, sortOrder } = parsePagination(
      req.query,
      ['id', 'nis', 'nama_siswa', 'tanggal_mulai', 'tanggal_jatuh_tempo', 'status'],
      'id'
    );
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(s.nama_siswa LIKE ? OR s.nis LIKE ? OR s.nama_ortu LIKE ? OR s.no_hp_ortu LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (req.query.status) {
      where.push('s.status = ?');
      params.push(req.query.status);
    }
    if (req.query.program_id) {
      where.push('s.program_id = ?');
      params.push(Number(req.query.program_id));
    }
    if (req.query.kelas_id) {
      where.push('s.kelas_id = ?');
      params.push(Number(req.query.kelas_id));
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM siswa s WHERE ${whereSql}`, params);

    const [rows] = await pool.query(
      `SELECT s.*, p.nama_program, p.kategori AS kategori_program, k.nama_kelas
       FROM siswa s
       LEFT JOIN program p ON p.id = s.program_id
       LEFT JOIN kelas k ON k.id = s.kelas_id
       WHERE ${whereSql}
       ORDER BY s.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/siswa',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const nama_siswa = sanitizeStr(req.body.nama_siswa, 120);
    const nama_panggilan = sanitizeStr(req.body.nama_panggilan, 60);
    const tempat_lahir = sanitizeStr(req.body.tempat_lahir, 100);
    const tanggal_lahir = req.body.tanggal_lahir || null;
    const jenis_kelamin = req.body.jenis_kelamin === 'P' ? 'P' : 'L';
    const program_id = Number(req.body.program_id);
    const kelas_id = req.body.kelas_id ? Number(req.body.kelas_id) : null;
    const ortu_user_id = req.body.ortu_user_id ? Number(req.body.ortu_user_id) : null;
    const nama_ayah = sanitizeStr(req.body.nama_ayah, 120);
    const nama_ibu = sanitizeStr(req.body.nama_ibu, 120);
    const nama_ortu = sanitizeStr(req.body.nama_ortu, 120) || nama_ibu || nama_ayah;
    const no_hp_ortu = sanitizeStr(req.body.no_hp_ortu, 25);
    const pekerjaan_ortu = sanitizeStr(req.body.pekerjaan_ortu, 120);
    const pernah_les = ['Ya', 'Tidak'].includes(req.body.pernah_les) ? req.body.pernah_les : null;
    const sumber_info = sanitizeStr(req.body.sumber_info, 100);
    const alamat = sanitizeStr(req.body.alamat, 300);
    const sekolah_asal = sanitizeStr(req.body.sekolah_asal, 120);
    const kelas_sekolah = sanitizeStr(req.body.kelas_sekolah, 40);
    const anak_ke = sanitizeStr(req.body.anak_ke, 20);
    const tanggal_mulai = req.body.tanggal_mulai || new Date().toISOString().slice(0, 10);
    const dayFromStart = normalizeDueDay(String(tanggal_mulai).split('-')[2], 10);
    const tanggal_jatuh_tempo = normalizeDueDay(req.body.tanggal_jatuh_tempo, dayFromStart);
    const paket_durasi_bulan = normalizePaketDurasi(req.body.paket_durasi_bulan, 1);
    const rawNextDue = req.body.tanggal_jatuh_tempo_berikutnya ? String(req.body.tanggal_jatuh_tempo_berikutnya).slice(0, 10) : '';
    const tanggal_jatuh_tempo_berikutnya =
      paket_durasi_bulan > 1 ? rawNextDue || computeNextDueDateSql(tanggal_mulai, paket_durasi_bulan, tanggal_jatuh_tempo) : null;
    const status = ['aktif', 'nonaktif', 'cuti', 'lulus'].includes(req.body.status) ? req.body.status : 'aktif';

    if (!nama_siswa || !program_id || !nama_ortu || !no_hp_ortu) {
      return res.status(400).json({ success: false, message: 'Nama siswa, program, nama ortu, dan No HP wajib diisi' });
    }

    const [progRows] = await pool.query('SELECT biaya_spp FROM program WHERE id = ?', [program_id]);
    if (progRows.length === 0) {
      return res.status(400).json({ success: false, message: 'Program tidak ditemukan' });
    }
    const spp_nominal = Number(req.body.spp_nominal) || Number(progRows[0].biaya_spp);

    let kelasInfo = null;
    if (kelas_id) {
      const [[kRow]] = await pool.query(
        `SELECT k.*, COUNT(js.id) AS terisi
         FROM kelas k
         LEFT JOIN jadwal_siswa js ON js.kelas_id = k.id AND js.status = 'aktif'
         WHERE k.id = ?
         GROUP BY k.id`,
        [kelas_id]
      );
      if (!kRow) {
        return res.status(400).json({ success: false, message: 'Kelas tidak ditemukan' });
      }
      if (Number(kRow.terisi) >= Number(kRow.kapasitas_maksimal)) {
        return res.status(400).json({
          success: false,
          message: `Kelas ${kRow.nama_kelas} sudah penuh (${kRow.terisi}/${kRow.kapasitas_maksimal} siswa)`,
        });
      }
      kelasInfo = kRow;
    }

    const [[seq]] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM siswa');
    const nis = sanitizeStr(req.body.nis, 40) || `AHE-${new Date().getFullYear()}-${String(seq.nextId).padStart(3, '0')}`;

    const [result] = await pool.query(
      `INSERT INTO siswa
       (nis, nama_siswa, nama_panggilan, tempat_lahir, tanggal_lahir, jenis_kelamin, program_id, kelas_id, ortu_user_id, nama_ortu, nama_ayah, nama_ibu, no_hp_ortu, pekerjaan_ortu, pernah_les, sumber_info, alamat, sekolah_asal, kelas_sekolah, anak_ke, tanggal_mulai, tanggal_jatuh_tempo, spp_nominal, paket_durasi_bulan, tanggal_jatuh_tempo_berikutnya, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        nis,
        nama_siswa,
        nama_panggilan || null,
        tempat_lahir || null,
        tanggal_lahir,
        jenis_kelamin,
        program_id,
        kelas_id,
        ortu_user_id,
        nama_ortu,
        nama_ayah || null,
        nama_ibu || null,
        no_hp_ortu,
        pekerjaan_ortu || null,
        pernah_les,
        sumber_info || null,
        alamat || null,
        sekolah_asal || null,
        kelas_sekolah || null,
        anak_ke || null,
        tanggal_mulai,
        tanggal_jatuh_tempo,
        spp_nominal,
        paket_durasi_bulan,
        tanggal_jatuh_tempo_berikutnya,
        status,
      ]
    );

    if (kelasInfo) {
      await pool.query(
        'INSERT IGNORE INTO jadwal_siswa (siswa_id, kelas_id, hari, jam_mulai, jam_selesai, status) VALUES (?, ?, ?, ?, ?, ?)',
        [result.insertId, kelasInfo.id, kelasInfo.hari, kelasInfo.jam_mulai, kelasInfo.jam_selesai, 'aktif']
      );
    }

    await writeLog(req.user, 'TAMBAH_SISWA', `Menambahkan siswa ${nama_siswa} (${nis})`);
    res.status(201).json({ success: true, message: 'Data siswa berhasil ditambahkan', data: { id: result.insertId, nis } });
  })
);

app.put(
  '/api/siswa/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM siswa WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan' });
    }

    const nama_siswa = sanitizeStr(req.body.nama_siswa, 120);
    const nama_panggilan = sanitizeStr(req.body.nama_panggilan, 60);
    const tempat_lahir = sanitizeStr(req.body.tempat_lahir, 100);
    const tanggal_lahir = req.body.tanggal_lahir || null;
    const jenis_kelamin = req.body.jenis_kelamin === 'P' ? 'P' : 'L';
    const program_id = Number(req.body.program_id) || existing[0].program_id;
    const kelas_id = req.body.kelas_id ? Number(req.body.kelas_id) : null;
    const ortu_user_id = req.body.ortu_user_id ? Number(req.body.ortu_user_id) : null;
    const nama_ayah = sanitizeStr(req.body.nama_ayah, 120);
    const nama_ibu = sanitizeStr(req.body.nama_ibu, 120);
    const nama_ortu = sanitizeStr(req.body.nama_ortu, 120) || nama_ibu || nama_ayah;
    const no_hp_ortu = sanitizeStr(req.body.no_hp_ortu, 25);
    const pekerjaan_ortu = sanitizeStr(req.body.pekerjaan_ortu, 120);
    const pernah_les = ['Ya', 'Tidak'].includes(req.body.pernah_les) ? req.body.pernah_les : null;
    const sumber_info = sanitizeStr(req.body.sumber_info, 100);
    const alamat = sanitizeStr(req.body.alamat, 300);
    const sekolah_asal = sanitizeStr(req.body.sekolah_asal, 120);
    const kelas_sekolah = sanitizeStr(req.body.kelas_sekolah, 40);
    const anak_ke = sanitizeStr(req.body.anak_ke, 20);
    const tanggal_mulai = req.body.tanggal_mulai || existing[0].tanggal_mulai;
    const tanggal_jatuh_tempo = normalizeDueDay(req.body.tanggal_jatuh_tempo, existing[0].tanggal_jatuh_tempo || 10);
    const spp_nominal = Number(req.body.spp_nominal) || Number(existing[0].spp_nominal);
    const paket_durasi_bulan =
      req.body.paket_durasi_bulan !== undefined
        ? normalizePaketDurasi(req.body.paket_durasi_bulan, 1)
        : normalizePaketDurasi(existing[0].paket_durasi_bulan, 1);
    const rawNextDue =
      req.body.tanggal_jatuh_tempo_berikutnya !== undefined
        ? String(req.body.tanggal_jatuh_tempo_berikutnya || '').slice(0, 10)
        : existing[0].tanggal_jatuh_tempo_berikutnya
        ? String(existing[0].tanggal_jatuh_tempo_berikutnya).slice(0, 10)
        : '';
    const tanggal_jatuh_tempo_berikutnya =
      paket_durasi_bulan > 1 ? rawNextDue || computeNextDueDateSql(tanggal_mulai, paket_durasi_bulan, tanggal_jatuh_tempo) : null;
    const status = ['aktif', 'nonaktif', 'cuti', 'lulus'].includes(req.body.status) ? req.body.status : existing[0].status;

    if (!nama_siswa || !nama_ortu || !no_hp_ortu) {
      return res.status(400).json({ success: false, message: 'Nama siswa, nama ortu, dan No HP wajib diisi' });
    }

    if (kelas_id && kelas_id !== existing[0].kelas_id) {
      const [[kRow]] = await pool.query(
        `SELECT k.*, COUNT(js.id) AS terisi
         FROM kelas k
         LEFT JOIN jadwal_siswa js ON js.kelas_id = k.id AND js.status = 'aktif'
         WHERE k.id = ?
         GROUP BY k.id`,
        [kelas_id]
      );
      if (kRow && Number(kRow.terisi) >= Number(kRow.kapasitas_maksimal)) {
        return res.status(400).json({
          success: false,
          message: `Kelas ${kRow.nama_kelas} sudah penuh (${kRow.terisi}/${kRow.kapasitas_maksimal})`,
        });
      }
    }

    await pool.query(
      `UPDATE siswa SET
        nama_siswa = ?, nama_panggilan = ?, tempat_lahir = ?, tanggal_lahir = ?, jenis_kelamin = ?,
        program_id = ?, kelas_id = ?, ortu_user_id = ?, nama_ortu = ?, nama_ayah = ?, nama_ibu = ?, no_hp_ortu = ?,
        pekerjaan_ortu = ?, pernah_les = ?, sumber_info = ?, alamat = ?, sekolah_asal = ?, kelas_sekolah = ?, anak_ke = ?,
        tanggal_mulai = ?, tanggal_jatuh_tempo = ?, spp_nominal = ?, paket_durasi_bulan = ?, tanggal_jatuh_tempo_berikutnya = ?, status = ?
       WHERE id = ?`,
      [
        nama_siswa,
        nama_panggilan || null,
        tempat_lahir || null,
        tanggal_lahir,
        jenis_kelamin,
        program_id,
        kelas_id,
        ortu_user_id,
        nama_ortu,
        nama_ayah || null,
        nama_ibu || null,
        no_hp_ortu,
        pekerjaan_ortu || null,
        pernah_les,
        sumber_info || null,
        alamat || null,
        sekolah_asal || null,
        kelas_sekolah || null,
        anak_ke || null,
        tanggal_mulai,
        tanggal_jatuh_tempo,
        spp_nominal,
        paket_durasi_bulan,
        tanggal_jatuh_tempo_berikutnya,
        status,
        id,
      ]
    );

    if (kelas_id && kelas_id !== existing[0].kelas_id) {
      const [kRows] = await pool.query('SELECT * FROM kelas WHERE id = ?', [kelas_id]);
      if (kRows[0]) {
        await pool.query("UPDATE jadwal_siswa SET status = 'nonaktif' WHERE siswa_id = ?", [id]);
        await pool.query(
          `INSERT INTO jadwal_siswa (siswa_id, kelas_id, hari, jam_mulai, jam_selesai, status)
           VALUES (?, ?, ?, ?, ?, 'aktif')
           ON DUPLICATE KEY UPDATE status = 'aktif', hari = VALUES(hari), jam_mulai = VALUES(jam_mulai), jam_selesai = VALUES(jam_selesai)`,
          [id, kelas_id, kRows[0].hari, kRows[0].jam_mulai, kRows[0].jam_selesai]
        );
      }
    }

    res.json({ success: true, message: 'Data siswa berhasil diperbarui' });
  })
);

app.delete(
  '/api/siswa/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await pool.query('DELETE FROM siswa WHERE id = ?', [id]);
    res.json({ success: true, message: 'Data siswa berhasil dihapus' });
  })
);

// =====================================================================
// MASTER DATA: KARYAWAN / GURU
// =====================================================================
app.get(
  '/api/guru',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search, sortBy, sortOrder } = parsePagination(
      req.query,
      ['id', 'nip', 'nama', 'skema_gaji', 'tarif_gaji', 'status'],
      'id'
    );
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(g.nama LIKE ? OR g.nip LIKE ? OR g.jabatan LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (req.query.skema_gaji) {
      where.push('g.skema_gaji = ?');
      params.push(req.query.skema_gaji);
    }
    if (req.query.status) {
      where.push('g.status = ?');
      params.push(req.query.status);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM karyawan_guru g WHERE ${whereSql}`, params);

    const [rows] = await pool.query(
      `SELECT g.*, u.username
       FROM karyawan_guru g
       LEFT JOIN users u ON u.id = g.user_id
       WHERE ${whereSql}
       ORDER BY g.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/guru',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const nama = sanitizeStr(req.body.nama, 120);
    const jabatan = sanitizeStr(req.body.jabatan, 80) || 'Guru Pengajar';
    const no_hp = sanitizeStr(req.body.no_hp, 25);
    const alamat = sanitizeStr(req.body.alamat, 300);
    const skema_gaji = req.body.skema_gaji === 'harian' ? 'harian' : 'per_pertemuan';
    const tarif_gaji = Number(req.body.tarif_gaji) || 0;
    const pendapatan_tambahan = Math.max(0, Number(req.body.pendapatan_tambahan) || 0);
    const keterangan_tambahan = sanitizeStr(req.body.keterangan_tambahan, 255);
    const tanggal_gabung = req.body.tanggal_gabung || new Date().toISOString().slice(0, 10);
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';
    const username = sanitizeStr(req.body.username, 60);
    const password = String(req.body.password || 'guru123');

    if (!nama || tarif_gaji <= 0) {
      return res.status(400).json({ success: false, message: 'Nama guru dan tarif gaji wajib diisi' });
    }

    let userId = req.body.user_id ? Number(req.body.user_id) : null;
    if (!userId && username) {
      const [uExists] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
      if (uExists.length > 0) {
        return res.status(409).json({ success: false, message: 'Username akun guru sudah digunakan' });
      }
      const hash = await bcrypt.hash(password, 10);
      const [uRes] = await pool.query(
        'INSERT INTO users (nama, username, password_hash, role, no_hp, status) VALUES (?, ?, ?, ?, ?, ?)',
        [nama, username, hash, 'guru', no_hp || null, status]
      );
      userId = uRes.insertId;
    }

    const [[seq]] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM karyawan_guru');
    const nip = sanitizeStr(req.body.nip, 40) || `GRU-${String(seq.nextId).padStart(3, '0')}`;

    const [result] = await pool.query(
      `INSERT INTO karyawan_guru (user_id, nip, nama, jabatan, no_hp, alamat, skema_gaji, tarif_gaji, pendapatan_tambahan, keterangan_tambahan, tanggal_gabung, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, nip, nama, jabatan, no_hp || null, alamat || null, skema_gaji, tarif_gaji, pendapatan_tambahan, keterangan_tambahan || null, tanggal_gabung, status]
    );

    res.status(201).json({ success: true, message: 'Data guru berhasil ditambahkan', data: { id: result.insertId, nip } });
  })
);

app.put(
  '/api/guru/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nama = sanitizeStr(req.body.nama, 120);
    const jabatan = sanitizeStr(req.body.jabatan, 80);
    const no_hp = sanitizeStr(req.body.no_hp, 25);
    const alamat = sanitizeStr(req.body.alamat, 300);
    const skema_gaji = req.body.skema_gaji === 'harian' ? 'harian' : 'per_pertemuan';
    const tarif_gaji = Number(req.body.tarif_gaji) || 0;
    const pendapatan_tambahan = req.body.pendapatan_tambahan !== undefined ? Math.max(0, Number(req.body.pendapatan_tambahan) || 0) : undefined;
    const keterangan_tambahan = req.body.keterangan_tambahan !== undefined ? sanitizeStr(req.body.keterangan_tambahan, 255) : undefined;
    const tanggal_gabung = req.body.tanggal_gabung || null;
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';

    if (!nama || tarif_gaji <= 0) {
      return res.status(400).json({ success: false, message: 'Nama dan tarif gaji wajib diisi' });
    }

    const [existingGuru] = await pool.query('SELECT pendapatan_tambahan, keterangan_tambahan FROM karyawan_guru WHERE id = ?', [id]);
    if (existingGuru.length === 0) {
      return res.status(404).json({ success: false, message: 'Data guru tidak ditemukan' });
    }
    const finalTambahan = pendapatan_tambahan !== undefined ? pendapatan_tambahan : Number(existingGuru[0].pendapatan_tambahan || 0);
    const finalKetTambahan = keterangan_tambahan !== undefined ? keterangan_tambahan : existingGuru[0].keterangan_tambahan;

    await pool.query(
      `UPDATE karyawan_guru SET nama = ?, jabatan = ?, no_hp = ?, alamat = ?, skema_gaji = ?, tarif_gaji = ?, pendapatan_tambahan = ?, keterangan_tambahan = ?, tanggal_gabung = ?, status = ?
       WHERE id = ?`,
      [nama, jabatan, no_hp || null, alamat || null, skema_gaji, tarif_gaji, finalTambahan, finalKetTambahan || null, tanggal_gabung, status, id]
    );

    res.json({ success: true, message: 'Data guru berhasil diperbarui' });
  })
);

app.delete(
  '/api/guru/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM karyawan_guru WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Data guru berhasil dihapus' });
  })
);

// =====================================================================
// MASTER DATA: PROGRAM / MATA PELAJARAN & BIAYA
// =====================================================================
app.get(
  '/api/program',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search, sortBy, sortOrder } = parsePagination(
      req.query,
      ['id', 'kode', 'nama_program', 'kategori', 'jenjang', 'biaya_spp'],
      'id'
    );
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(nama_program LIKE ? OR kode LIKE ? OR jenjang LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (req.query.kategori) {
      where.push('kategori = ?');
      params.push(req.query.kategori);
    }
    if (req.query.jenjang) {
      where.push('jenjang = ?');
      params.push(req.query.jenjang);
    }
    if (req.query.status) {
      where.push('status = ?');
      params.push(req.query.status);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM program WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM program WHERE ${whereSql} ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

function normalizeSkemaHarga(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return null;
    }
  }
  const cleaned = list
    .map((it) => ({
      pertemuan: Math.min(7, Math.max(1, Number(it?.pertemuan) || 1)),
      aktif: Boolean(it?.aktif),
      bulan_1: Math.max(0, Number(it?.bulan_1) || 0),
      bulan_3: Math.max(0, Number(it?.bulan_3) || 0),
      bulan_6: Math.max(0, Number(it?.bulan_6) || 0),
      bulan_12: Math.max(0, Number(it?.bulan_12) || 0),
    }))
    .filter((it) => it.aktif || it.bulan_1 > 0 || it.bulan_3 > 0 || it.bulan_6 > 0 || it.bulan_12 > 0);
  return cleaned.length > 0 ? JSON.stringify(cleaned) : null;
}

// =====================================================================
// MASTER DATA: KATEGORI PROGRAM & KELAS
// =====================================================================
function slugifyKategoriKode(nama) {
  return String(nama || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

async function resolveDefaultKapasitasByKategori(kategoriKode, fallback = 5) {
  const [rows] = await pool.query('SELECT kapasitas_default FROM kategori_belajar WHERE kode = ? LIMIT 1', [kategoriKode]);
  if (rows[0]?.kapasitas_default) return Number(rows[0].kapasitas_default);
  return kategoriKode === 'bimbel' ? 8 : fallback;
}

app.get(
  '/api/kategori',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'nama', 'kapasitas_default'], 'id');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(nama LIKE ? OR kode LIKE ? OR keterangan LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (req.query.jenis === 'program') {
      where.push("jenis IN ('semua', 'program')");
    } else if (req.query.jenis === 'kelas') {
      where.push("jenis IN ('semua', 'kelas')");
    }
    if (req.query.status) {
      where.push('status = ?');
      params.push(req.query.status);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM kategori_belajar WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM kategori_belajar WHERE ${whereSql} ORDER BY id ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/kategori',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const nama = sanitizeStr(req.body.nama, 100);
    const rawKode = sanitizeStr(req.body.kode, 60) || nama;
    const kode = slugifyKategoriKode(rawKode);
    const jenis = ['semua', 'program', 'kelas'].includes(req.body.jenis) ? req.body.jenis : 'semua';
    const kapasitas_default = Math.max(1, Number(req.body.kapasitas_default) || 5);
    const keterangan = sanitizeStr(req.body.keterangan, 255);
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';

    if (!nama || !kode) {
      return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi' });
    }

    const [dup] = await pool.query('SELECT id FROM kategori_belajar WHERE kode = ?', [kode]);
    if (dup.length > 0) {
      return res.status(409).json({ success: false, message: `Kategori dengan kode "${kode}" sudah ada` });
    }

    const [result] = await pool.query(
      `INSERT INTO kategori_belajar (kode, nama, jenis, kapasitas_default, keterangan, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [kode, nama, jenis, kapasitas_default, keterangan || null, status]
    );
    await writeLog(req.user, 'TAMBAH_KATEGORI', `Menambahkan kategori "${nama}" (${kode})`);
    res.status(201).json({
      success: true,
      message: 'Kategori berhasil ditambahkan',
      data: { id: result.insertId, kode, nama },
    });
  })
);

app.put(
  '/api/kategori/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM kategori_belajar WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    }
    const cur = existing[0];
    const nama = sanitizeStr(req.body.nama, 100) || cur.nama;
    const jenis = ['semua', 'program', 'kelas'].includes(req.body.jenis) ? req.body.jenis : cur.jenis;
    const kapasitas_default = Math.max(1, Number(req.body.kapasitas_default) || cur.kapasitas_default);
    const keterangan = req.body.keterangan !== undefined ? sanitizeStr(req.body.keterangan, 255) : cur.keterangan;
    const status = ['aktif', 'nonaktif'].includes(req.body.status) ? req.body.status : cur.status;

    await pool.query(
      `UPDATE kategori_belajar
       SET nama = ?, jenis = ?, kapasitas_default = ?, keterangan = ?, status = ?
       WHERE id = ?`,
      [nama, jenis, kapasitas_default, keterangan || null, status, id]
    );
    res.json({ success: true, message: 'Kategori berhasil diperbarui' });
  })
);

app.delete(
  '/api/kategori/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM kategori_belajar WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    }
    const kode = existing[0].kode;
    const [[progCount]] = await pool.query('SELECT COUNT(*) AS cnt FROM program WHERE kategori = ?', [kode]);
    const [[kelasCount]] = await pool.query('SELECT COUNT(*) AS cnt FROM kelas WHERE kategori = ?', [kode]);
    if (Number(progCount.cnt) > 0 || Number(kelasCount.cnt) > 0) {
      return res.status(400).json({
        success: false,
        message: `Kategori masih digunakan oleh ${progCount.cnt} program dan ${kelasCount.cnt} kelas. Ubah dulu program/kelas tersebut atau nonaktifkan kategori.`,
      });
    }

    await pool.query('DELETE FROM kategori_belajar WHERE id = ?', [id]);
    res.json({ success: true, message: 'Kategori berhasil dihapus' });
  })
);

app.post(
  '/api/program',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const kode = sanitizeStr(req.body.kode, 30).toUpperCase();
    const nama_program = sanitizeStr(req.body.nama_program, 120);
    const kategori = sanitizeStr(req.body.kategori, 80) || 'baca';
    const jenjang = sanitizeStr(req.body.jenjang, 50) || 'TK-SD';
    const defaultCap = await resolveDefaultKapasitasByKategori(kategori, 5);
    const kapasitas_default = Number(req.body.kapasitas_default) || defaultCap;
    const biaya_daftar = Number(req.body.biaya_daftar) || 0;
    const biaya_spp = Number(req.body.biaya_spp) || 0;
    const skema_harga = normalizeSkemaHarga(req.body.skema_harga);
    const deskripsi = sanitizeStr(req.body.deskripsi, 1000);
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';

    if (!kode || !nama_program) {
      return res.status(400).json({ success: false, message: 'Kode dan nama program wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO program (kode, nama_program, kategori, jenjang, kapasitas_default, biaya_daftar, biaya_spp, skema_harga, deskripsi, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [kode, nama_program, kategori, jenjang, kapasitas_default, biaya_daftar, biaya_spp, skema_harga, deskripsi || null, status]
    );
    res.status(201).json({ success: true, message: 'Program berhasil ditambahkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/program/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const kode = sanitizeStr(req.body.kode, 30).toUpperCase();
    const nama_program = sanitizeStr(req.body.nama_program, 120);
    const kategori = sanitizeStr(req.body.kategori, 80) || 'baca';
    const jenjang = sanitizeStr(req.body.jenjang, 50) || 'TK-SD';
    const defaultCap = await resolveDefaultKapasitasByKategori(kategori, 5);
    const kapasitas_default = Number(req.body.kapasitas_default) || defaultCap;
    const biaya_daftar = Number(req.body.biaya_daftar) || 0;
    const biaya_spp = Number(req.body.biaya_spp) || 0;
    const skema_harga = normalizeSkemaHarga(req.body.skema_harga);
    const deskripsi = sanitizeStr(req.body.deskripsi, 1000);
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';

    await pool.query(
      `UPDATE program SET kode = ?, nama_program = ?, kategori = ?, jenjang = ?, kapasitas_default = ?, biaya_daftar = ?, biaya_spp = ?, skema_harga = ?, deskripsi = ?, status = ?
       WHERE id = ?`,
      [kode, nama_program, kategori, jenjang, kapasitas_default, biaya_daftar, biaya_spp, skema_harga, deskripsi || null, status, id]
    );
    res.json({ success: true, message: 'Program berhasil diperbarui' });
  })
);

app.delete(
  '/api/program/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM program WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Program berhasil dihapus' });
  })
);

// =====================================================================
// KELAS & JADWAL SISWA (KAPASITAS: BACA MAX 5, BIMBEL MAX 8)
// =====================================================================
app.get(
  '/api/kelas',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search, sortBy, sortOrder } = parsePagination(
      req.query,
      ['id', 'nama_kelas', 'kategori', 'kapasitas_maksimal'],
      'id'
    );
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(k.nama_kelas LIKE ? OR k.hari LIKE ? OR g.nama LIKE ? OR p.nama_program LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (req.query.kategori) {
      where.push('k.kategori = ?');
      params.push(req.query.kategori);
    }
    if (req.query.guru_id) {
      where.push('k.guru_id = ?');
      params.push(Number(req.query.guru_id));
    }
    if (req.query.status) {
      where.push('k.status = ?');
      params.push(req.query.status);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM kelas k
       LEFT JOIN karyawan_guru g ON g.id = k.guru_id
       LEFT JOIN program p ON p.id = k.program_id
       WHERE ${whereSql}`,
      params
    );

    const havingClause = req.query.tersedia_saja === 'true' ? 'HAVING terisi < k.kapasitas_maksimal' : '';

    const [rows] = await pool.query(
      `SELECT k.*, p.nama_program, g.nama AS nama_guru,
        COUNT(js.id) AS terisi,
        GREATEST(0, k.kapasitas_maksimal - COUNT(js.id)) AS sisa_kursi
       FROM kelas k
       LEFT JOIN program p ON p.id = k.program_id
       LEFT JOIN karyawan_guru g ON g.id = k.guru_id
       LEFT JOIN jadwal_siswa js ON js.kelas_id = k.id AND js.status = 'aktif'
       WHERE ${whereSql}
       GROUP BY k.id
       ${havingClause}
       ORDER BY k.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/kelas',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const nama_kelas = sanitizeStr(req.body.nama_kelas, 100);
    const program_id = Number(req.body.program_id);
    const guru_id = req.body.guru_id ? Number(req.body.guru_id) : null;
    const kategori = sanitizeStr(req.body.kategori, 80) || 'baca';
    const defaultCap = await resolveDefaultKapasitasByKategori(kategori, 5);
    const kapasitas_maksimal = Number(req.body.kapasitas_maksimal) || defaultCap;
    const hari = sanitizeStr(req.body.hari, 80);
    const jam_mulai = req.body.jam_mulai;
    const jam_selesai = req.body.jam_selesai;
    const ruangan = sanitizeStr(req.body.ruangan, 50) || 'Ruang A';

    if (!nama_kelas || !program_id || !hari || !jam_mulai || !jam_selesai) {
      return res.status(400).json({ success: false, message: 'Nama kelas, program, hari, dan jam wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO kelas (nama_kelas, program_id, guru_id, kategori, kapasitas_maksimal, hari, jam_mulai, jam_selesai, ruangan, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'aktif')`,
      [nama_kelas, program_id, guru_id, kategori, kapasitas_maksimal, hari, jam_mulai, jam_selesai, ruangan]
    );
    res.status(201).json({ success: true, message: 'Kelas berhasil ditambahkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/kelas/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nama_kelas = sanitizeStr(req.body.nama_kelas, 100);
    const program_id = Number(req.body.program_id);
    const guru_id = req.body.guru_id ? Number(req.body.guru_id) : null;
    const kategori = sanitizeStr(req.body.kategori, 80) || 'baca';
    const defaultCap = await resolveDefaultKapasitasByKategori(kategori, 5);
    const kapasitas_maksimal = Number(req.body.kapasitas_maksimal) || defaultCap;
    const hari = sanitizeStr(req.body.hari, 80);
    const jam_mulai = req.body.jam_mulai;
    const jam_selesai = req.body.jam_selesai;
    const ruangan = sanitizeStr(req.body.ruangan, 50) || 'Ruang A';
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';

    await pool.query(
      `UPDATE kelas SET nama_kelas = ?, program_id = ?, guru_id = ?, kategori = ?, kapasitas_maksimal = ?, hari = ?, jam_mulai = ?, jam_selesai = ?, ruangan = ?, status = ?
       WHERE id = ?`,
      [nama_kelas, program_id, guru_id, kategori, kapasitas_maksimal, hari, jam_mulai, jam_selesai, ruangan, status, id]
    );
    res.json({ success: true, message: 'Data kelas berhasil diperbarui' });
  })
);

app.delete(
  '/api/kelas/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM kelas WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Kelas berhasil dihapus' });
  })
);

app.get(
  '/api/jadwal',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search, sortBy, sortOrder } = parsePagination(
      req.query,
      ['id', 'hari', 'jam_mulai'],
      'id'
    );
    const where = ["js.status = 'aktif'"];
    const params = [];

    if (search) {
      where.push('(s.nama_siswa LIKE ? OR k.nama_kelas LIKE ? OR js.hari LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (req.query.kelas_id) {
      where.push('js.kelas_id = ?');
      params.push(Number(req.query.kelas_id));
    }
    if (req.query.kategori) {
      where.push('k.kategori = ?');
      params.push(req.query.kategori);
    }
    if (req.query.hari) {
      where.push('js.hari LIKE ?');
      params.push(`%${req.query.hari}%`);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM jadwal_siswa js
       JOIN siswa s ON s.id = js.siswa_id
       JOIN kelas k ON k.id = js.kelas_id
       WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT js.*, s.nis, s.nama_siswa, s.nama_panggilan, k.nama_kelas, k.kategori, k.kapasitas_maksimal, k.ruangan, g.nama AS nama_guru
       FROM jadwal_siswa js
       JOIN siswa s ON s.id = js.siswa_id
       JOIN kelas k ON k.id = js.kelas_id
       LEFT JOIN karyawan_guru g ON g.id = k.guru_id
       WHERE ${whereSql}
       ORDER BY js.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/jadwal',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const siswa_id = Number(req.body.siswa_id);
    const kelas_id = Number(req.body.kelas_id);

    if (!siswa_id || !kelas_id) {
      return res.status(400).json({ success: false, message: 'Siswa dan kelas wajib dipilih' });
    }

    const [[kRow]] = await pool.query(
      `SELECT k.*, COUNT(js.id) AS terisi
       FROM kelas k
       LEFT JOIN jadwal_siswa js ON js.kelas_id = k.id AND js.status = 'aktif'
       WHERE k.id = ?
       GROUP BY k.id`,
      [kelas_id]
    );
    if (!kRow) {
      return res.status(404).json({ success: false, message: 'Kelas tidak ditemukan' });
    }
    if (Number(kRow.terisi) >= Number(kRow.kapasitas_maksimal)) {
      return res.status(400).json({
        success: false,
        message: `Kelas ${kRow.nama_kelas} penuh (${kRow.terisi}/${kRow.kapasitas_maksimal} kursi). Pilih kelas yang masih memiliki slot kosong.`,
      });
    }

    await pool.query(
      `INSERT INTO jadwal_siswa (siswa_id, kelas_id, hari, jam_mulai, jam_selesai, status)
       VALUES (?, ?, ?, ?, ?, 'aktif')
       ON DUPLICATE KEY UPDATE status = 'aktif', hari = VALUES(hari), jam_mulai = VALUES(jam_mulai), jam_selesai = VALUES(jam_selesai)`,
      [siswa_id, kelas_id, kRow.hari, kRow.jam_mulai, kRow.jam_selesai]
    );
    await pool.query('UPDATE siswa SET kelas_id = ? WHERE id = ?', [kelas_id, siswa_id]);

    res.status(201).json({ success: true, message: 'Siswa berhasil ditempatkan ke jadwal kelas' });
  })
);

app.delete(
  '/api/jadwal/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM jadwal_siswa WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Jadwal siswa berhasil dihapus' });
  })
);

// =====================================================================
// JADWAL PENGGANTI SISWA (GURU TENTUKAN -> TERLIHAT DI DASHBOARD ORTU)
// =====================================================================
const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function getHariIndonesia(dateStr) {
  if (!dateStr) return null;
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return HARI_ID[d.getDay()];
}

app.get(
  '/api/jadwal-pengganti',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(
      req.query,
      ['id', 'tanggal_pengganti', 'tanggal_asal', 'status_kehadiran'],
      'tanggal_pengganti'
    );
    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'ortu') {
      const children = await getOrtuChildren(req.user.id);
      if (children.length === 0) return sendPaginated(res, [], 0, page, limit);
      where.push('jp.siswa_id IN (?)');
      params.push(children.map((c) => c.id));
    } else if (req.user.role === 'guru' && req.user.guru_id) {
      where.push('(jp.guru_id = ? OR k.guru_id = ?)');
      params.push(req.user.guru_id, req.user.guru_id);
    }

    if (req.query.siswa_id) {
      where.push('jp.siswa_id = ?');
      params.push(Number(req.query.siswa_id));
    }
    if (req.query.status_kehadiran) {
      where.push('jp.status_kehadiran = ?');
      params.push(req.query.status_kehadiran);
    }
    if (req.query.bulan) {
      where.push('MONTH(jp.tanggal_pengganti) = ?');
      params.push(Number(req.query.bulan));
    }
    if (req.query.tahun) {
      where.push('YEAR(jp.tanggal_pengganti) = ?');
      params.push(Number(req.query.tahun));
    }
    if (search) {
      where.push('(s.nama_siswa LIKE ? OR s.nis LIKE ? OR jp.alasan_tidak_masuk LIKE ? OR k.nama_kelas LIKE ? OR g.nama LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM jadwal_pengganti jp
       JOIN siswa s ON s.id = jp.siswa_id
       LEFT JOIN kelas k ON k.id = jp.kelas_id
       LEFT JOIN karyawan_guru g ON g.id = jp.guru_id
       WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT jp.*, s.nis, s.nama_siswa, s.nama_ortu, s.no_hp_ortu,
              k.nama_kelas, k.hari AS jadwal_rutin, g.nama AS nama_guru
       FROM jadwal_pengganti jp
       JOIN siswa s ON s.id = jp.siswa_id
       LEFT JOIN kelas k ON k.id = jp.kelas_id
       LEFT JOIN karyawan_guru g ON g.id = jp.guru_id
       WHERE ${whereSql}
       ORDER BY FIELD(jp.status_kehadiran, 'terjadwal', 'hadir', 'tidak_hadir', 'batal'), jp.tanggal_pengganti DESC, jp.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/jadwal-pengganti',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const siswa_id = Number(req.body.siswa_id);
    const tanggal_asal = req.body.tanggal_asal;
    const tanggal_pengganti = req.body.tanggal_pengganti;
    const jam_mulai = normalizeSqlTime(req.body.jam_mulai);
    const jam_selesai = normalizeSqlTime(req.body.jam_selesai);
    const alasan_tidak_masuk = sanitizeStr(req.body.alasan_tidak_masuk, 255);
    const ruangan = sanitizeStr(req.body.ruangan, 50);
    const catatan = sanitizeStr(req.body.catatan, 500);
    const status_kehadiran = ['terjadwal', 'hadir', 'tidak_hadir', 'batal'].includes(req.body.status_kehadiran)
      ? req.body.status_kehadiran
      : 'terjadwal';

    if (!siswa_id || !tanggal_asal || !tanggal_pengganti || !jam_mulai || !jam_selesai) {
      return res.status(400).json({
        success: false,
        message: 'Siswa, tanggal berhalangan, tanggal pengganti, dan jam pengganti wajib diisi',
      });
    }

    const [sRows] = await pool.query('SELECT kelas_id FROM siswa WHERE id = ?', [siswa_id]);
    const kelas_id = Number(req.body.kelas_id) || sRows[0]?.kelas_id || null;
    let defaultGuruId = req.user.role === 'guru' && req.user.guru_id ? req.user.guru_id : null;
    let defaultRuangan = ruangan;

    if (kelas_id) {
      const [kRows] = await pool.query('SELECT guru_id, ruangan FROM kelas WHERE id = ?', [kelas_id]);
      if (!defaultGuruId && kRows[0]?.guru_id) defaultGuruId = kRows[0].guru_id;
      if (!defaultRuangan && kRows[0]?.ruangan) defaultRuangan = kRows[0].ruangan;
    }

    const guru_id = Number(req.body.guru_id) || defaultGuruId || null;
    const hari_asal = sanitizeStr(req.body.hari_asal, 30) || getHariIndonesia(tanggal_asal);
    const hari_pengganti = sanitizeStr(req.body.hari_pengganti, 30) || getHariIndonesia(tanggal_pengganti);

    const [result] = await pool.query(
      `INSERT INTO jadwal_pengganti
       (siswa_id, kelas_id, guru_id, tanggal_asal, hari_asal, alasan_tidak_masuk, tanggal_pengganti, hari_pengganti, jam_mulai, jam_selesai, ruangan, status_kehadiran, catatan, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        siswa_id,
        kelas_id,
        guru_id,
        tanggal_asal,
        hari_asal,
        alasan_tidak_masuk || null,
        tanggal_pengganti,
        hari_pengganti,
        jam_mulai,
        jam_selesai,
        defaultRuangan || null,
        status_kehadiran,
        catatan || null,
        req.user.id,
      ]
    );
    await writeLog(req.user.id, req.user.nama, 'JADWAL_PENGGANTI', `Menetapkan jadwal pengganti siswa #${siswa_id} ke ${tanggal_pengganti}`);
    res.status(201).json({ success: true, message: 'Jadwal pengganti berhasil ditetapkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/jadwal-pengganti/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM jadwal_pengganti WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Jadwal pengganti tidak ditemukan' });
    }
    const cur = existing[0];

    const tanggal_asal = req.body.tanggal_asal || String(cur.tanggal_asal).slice(0, 10);
    const tanggal_pengganti = req.body.tanggal_pengganti || String(cur.tanggal_pengganti).slice(0, 10);
    const hari_asal = sanitizeStr(req.body.hari_asal, 30) || getHariIndonesia(tanggal_asal);
    const hari_pengganti = sanitizeStr(req.body.hari_pengganti, 30) || getHariIndonesia(tanggal_pengganti);
    const alasan_tidak_masuk =
      req.body.alasan_tidak_masuk !== undefined ? sanitizeStr(req.body.alasan_tidak_masuk, 255) : cur.alasan_tidak_masuk;
    const jam_mulai = req.body.jam_mulai ? normalizeSqlTime(req.body.jam_mulai) : cur.jam_mulai;
    const jam_selesai = req.body.jam_selesai ? normalizeSqlTime(req.body.jam_selesai) : cur.jam_selesai;
    const ruangan = req.body.ruangan !== undefined ? sanitizeStr(req.body.ruangan, 50) : cur.ruangan;
    const status_kehadiran = ['terjadwal', 'hadir', 'tidak_hadir', 'batal'].includes(req.body.status_kehadiran)
      ? req.body.status_kehadiran
      : cur.status_kehadiran;
    const catatan = req.body.catatan !== undefined ? sanitizeStr(req.body.catatan, 500) : cur.catatan;

    await pool.query(
      `UPDATE jadwal_pengganti SET
        tanggal_asal = ?, hari_asal = ?, alasan_tidak_masuk = ?,
        tanggal_pengganti = ?, hari_pengganti = ?, jam_mulai = ?, jam_selesai = ?,
        ruangan = ?, status_kehadiran = ?, catatan = ?
       WHERE id = ?`,
      [
        tanggal_asal,
        hari_asal,
        alasan_tidak_masuk || null,
        tanggal_pengganti,
        hari_pengganti,
        jam_mulai,
        jam_selesai,
        ruangan || null,
        status_kehadiran,
        catatan || null,
        id,
      ]
    );
    res.json({ success: true, message: 'Jadwal pengganti diperbarui' });
  })
);

app.delete(
  '/api/jadwal-pengganti/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM jadwal_pengganti WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Jadwal pengganti dihapus' });
  })
);

// =====================================================================
// ABSENSI & KEDISIPLINAN GURU (GPS RADIUS REAL-TIME)
// =====================================================================
app.get(
  '/api/absensi-guru',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search, sortBy, sortOrder } = parsePagination(
      req.query,
      ['id', 'tanggal', 'jam_datang', 'status_kedisiplinan'],
      'tanggal'
    );
    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'guru' && req.user.guru_id) {
      where.push('a.guru_id = ?');
      params.push(req.user.guru_id);
    } else if (req.query.guru_id) {
      where.push('a.guru_id = ?');
      params.push(Number(req.query.guru_id));
    }

    if (search) {
      where.push('(g.nama LIKE ? OR g.nip LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (req.query.tanggal) {
      where.push('a.tanggal = ?');
      params.push(req.query.tanggal);
    }
    if (req.query.bulan && req.query.tahun) {
      where.push('MONTH(a.tanggal) = ? AND YEAR(a.tanggal) = ?');
      params.push(Number(req.query.bulan), Number(req.query.tahun));
    }
    if (req.query.status_kedisiplinan) {
      where.push('a.status_kedisiplinan = ?');
      params.push(req.query.status_kedisiplinan);
    }
    if (req.query.status_pulang) {
      where.push('a.status_pulang = ?');
      params.push(req.query.status_pulang);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM absensi_guru a JOIN karyawan_guru g ON g.id = a.guru_id WHERE ${whereSql}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT a.*, g.nama AS nama_guru, g.nip, g.jabatan
       FROM absensi_guru a
       JOIN karyawan_guru g ON g.id = a.guru_id
       WHERE ${whereSql}
       ORDER BY a.${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const settings = await getSettingsMap();
    const jamPulangBaku = settings.jam_pulang_baku || '16:00';
    const enriched = rows.map((r) => {
      if (r.jam_pulang && !r.status_pulang) {
        const calc = computeCheckoutStatus(r.jam_pulang, jamPulangBaku);
        return { ...r, ...calc };
      }
      return r;
    });
    sendPaginated(res, enriched, countRow.total, page, limit, { jam_pulang_baku: jamPulangBaku });
  })
);

app.get(
  '/api/absensi-guru/hari-ini',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const guruId = req.user.guru_id || Number(req.query.guru_id);
    const today = getWibNow().dateStr;
    const settings = await getSettingsMap();

    let record = null;
    if (guruId) {
      const [rows] = await pool.query('SELECT * FROM absensi_guru WHERE guru_id = ? AND tanggal = ? LIMIT 1', [
        guruId,
        today,
      ]);
      record = rows[0] || null;
    }

    res.json({
      success: true,
      data: {
        tanggal: today,
        absensi: record,
        config: {
          lokasi_lat: Number(settings.lokasi_lat || -7.651234),
          lokasi_lng: Number(settings.lokasi_lng || 111.331234),
          radius_meter: Number(settings.radius_meter || 150),
          jam_masuk_baku: settings.jam_masuk_baku || '08:00',
          jam_pulang_baku: settings.jam_pulang_baku || '16:00',
          toleransi_terlambat_menit: Number(settings.toleransi_terlambat_menit || 10),
        },
      },
    });
  })
);

app.post(
  '/api/absensi-guru/check-in',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const guruId = req.user.guru_id || Number(req.body.guru_id);
    const lat = Number(req.body.latitude);
    const lng = Number(req.body.longitude);

    if (!guruId) {
      return res.status(400).json({ success: false, message: 'Akun guru tidak terhubung dengan data guru' });
    }
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return res.status(400).json({ success: false, message: 'Koordinat GPS wajib aktif untuk absensi' });
    }

    const settings = await getSettingsMap();
    const targetLat = Number(settings.lokasi_lat || -7.651234);
    const targetLng = Number(settings.lokasi_lng || 111.331234);
    const maxRadius = Number(settings.radius_meter || 150);
    const jarak = haversineMeters(lat, lng, targetLat, targetLng);

    if (jarak > maxRadius) {
      return res.status(400).json({
        success: false,
        message: `Anda berada di luar radius absensi (${jarak} m dari lokasi, maksimal ${maxRadius} m)`,
      });
    }

    const wib = getWibNow();
    const today = wib.dateStr;
    const [existing] = await pool.query('SELECT id FROM absensi_guru WHERE guru_id = ? AND tanggal = ?', [
      guruId,
      today,
    ]);
    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: 'Anda sudah melakukan absensi datang hari ini' });
    }

    const [jamStr, menitStr] = (settings.jam_masuk_baku || '08:00').split(':');
    const toleransi = Number(settings.toleransi_terlambat_menit || 10);
    const batasMinutes = Number(jamStr) * 60 + Number(menitStr) + toleransi;

    let menitTerlambat = 0;
    let statusKedisiplinan = 'tepat_waktu';
    if (wib.totalMinutes > batasMinutes) {
      menitTerlambat = wib.totalMinutes - batasMinutes;
      statusKedisiplinan = 'terlambat';
    }

    const jamDatangSql = wib.dateTimeSql;
    await pool.query(
      `INSERT INTO absensi_guru (guru_id, tanggal, jam_datang, lat_datang, lng_datang, jarak_datang_meter, status_kehadiran, status_kedisiplinan, menit_terlambat, catatan)
       VALUES (?, ?, ?, ?, ?, ?, 'hadir', ?, ?, ?)`,
      [guruId, today, jamDatangSql, lat, lng, jarak, statusKedisiplinan, menitTerlambat, sanitizeStr(req.body.catatan, 200)]
    );

    res.status(201).json({
      success: true,
      message: `Absen datang berhasil (${jarak}m • ${statusKedisiplinan === 'tepat_waktu' ? 'Tepat Waktu' : `Terlambat ${menitTerlambat} menit`})`,
    });
  })
);

app.post(
  '/api/absensi-guru/check-out',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const guruId = req.user.guru_id || Number(req.body.guru_id);
    const lat = Number(req.body.latitude);
    const lng = Number(req.body.longitude);

    if (!guruId || Number.isNaN(lat) || Number.isNaN(lng)) {
      return res.status(400).json({ success: false, message: 'Data guru dan koordinat GPS wajib valid' });
    }

    const settings = await getSettingsMap();
    const targetLat = Number(settings.lokasi_lat || -7.651234);
    const targetLng = Number(settings.lokasi_lng || 111.331234);
    const maxRadius = Number(settings.radius_meter || 150);
    const jarak = haversineMeters(lat, lng, targetLat, targetLng);

    if (jarak > maxRadius) {
      return res.status(400).json({
        success: false,
        message: `Anda berada di luar radius absensi (${jarak} m dari lokasi, maksimal ${maxRadius} m)`,
      });
    }

    const wib = getWibNow();
    const today = wib.dateStr;
    const [rows] = await pool.query('SELECT * FROM absensi_guru WHERE guru_id = ? AND tanggal = ?', [guruId, today]);
    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Anda belum melakukan absensi datang hari ini' });
    }
    if (rows[0].jam_pulang) {
      return res.status(400).json({ success: false, message: 'Anda sudah melakukan absensi pulang hari ini' });
    }

    const jamPulangSql = wib.dateTimeSql;
    const checkoutCalc = computeCheckoutStatus(wib.timeStr, settings.jam_pulang_baku || '16:00');
    await pool.query(
      'UPDATE absensi_guru SET jam_pulang = ?, lat_pulang = ?, lng_pulang = ?, jarak_pulang_meter = ?, status_pulang = ?, menit_selisih_pulang = ? WHERE id = ?',
      [jamPulangSql, lat, lng, jarak, checkoutCalc.status_pulang, checkoutCalc.menit_selisih_pulang, rows[0].id]
    );

    const statusPulangText =
      checkoutCalc.status_pulang === 'pulang_awal'
        ? `Pulang lebih awal ${checkoutCalc.menit_selisih_pulang} menit`
        : checkoutCalc.status_pulang === 'melebihi_jadwal'
        ? `Melebihi jadwal ${checkoutCalc.menit_selisih_pulang} menit`
        : 'Tepat Waktu';
    res.json({ success: true, message: `Absen pulang berhasil dicatat (${jarak}m • ${statusPulangText})` });
  })
);

app.post(
  '/api/absensi-guru',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const guru_id = Number(req.body.guru_id);
    const tanggal = req.body.tanggal || getWibNow().dateStr;
    const jam_datang = buildSqlDateTime(tanggal, req.body.jam_datang);
    const jam_pulang = buildSqlDateTime(tanggal, req.body.jam_pulang);
    const status_kehadiran = ['hadir', 'izin', 'sakit', 'alfa'].includes(req.body.status_kehadiran)
      ? req.body.status_kehadiran
      : 'hadir';
    const status_kedisiplinan = req.body.status_kedisiplinan === 'terlambat' ? 'terlambat' : 'tepat_waktu';
    const menit_terlambat = status_kedisiplinan === 'terlambat' ? Math.max(0, Number(req.body.menit_terlambat) || 0) : 0;
    const settings = await getSettingsMap();
    const autoPulang = jam_pulang ? computeCheckoutStatus(jam_pulang, settings.jam_pulang_baku || '16:00') : { status_pulang: null, menit_selisih_pulang: 0 };
    const status_pulang =
      jam_pulang && ['pulang_awal', 'tepat_waktu', 'melebihi_jadwal'].includes(req.body.status_pulang)
        ? req.body.status_pulang
        : autoPulang.status_pulang;
    const menit_selisih_pulang =
      !jam_pulang || status_pulang === 'tepat_waktu'
        ? 0
        : req.body.menit_selisih_pulang !== undefined
        ? Math.max(0, Number(req.body.menit_selisih_pulang) || 0)
        : autoPulang.menit_selisih_pulang;
    const catatan = sanitizeStr(req.body.catatan, 300);

    if (!guru_id || !tanggal) {
      return res.status(400).json({ success: false, message: 'Guru dan tanggal wajib diisi' });
    }

    const [dup] = await pool.query('SELECT id FROM absensi_guru WHERE guru_id = ? AND tanggal = ?', [guru_id, tanggal]);
    if (dup.length > 0) {
      return res.status(400).json({ success: false, message: 'Data absensi guru pada tanggal tersebut sudah ada' });
    }

    const [result] = await pool.query(
      `INSERT INTO absensi_guru (guru_id, tanggal, jam_datang, jam_pulang, status_kehadiran, status_kedisiplinan, menit_terlambat, status_pulang, menit_selisih_pulang, catatan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [guru_id, tanggal, jam_datang, jam_pulang, status_kehadiran, status_kedisiplinan, menit_terlambat, status_pulang, menit_selisih_pulang, catatan || null]
    );

    await writeLog(req.user, 'TAMBAH_ABSENSI_GURU', `Menambahkan absensi manual guru #${guru_id} tanggal ${tanggal}`);
    res.status(201).json({ success: true, message: 'Data absensi guru berhasil ditambahkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/absensi-guru/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM absensi_guru WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Data absensi guru tidak ditemukan' });
    }
    const cur = existing[0];
    const tanggal = req.body.tanggal || String(cur.tanggal).slice(0, 10);
    const jam_datang = req.body.jam_datang !== undefined ? buildSqlDateTime(tanggal, req.body.jam_datang) : cur.jam_datang;
    const jam_pulang = req.body.jam_pulang !== undefined ? buildSqlDateTime(tanggal, req.body.jam_pulang) : cur.jam_pulang;
    const status_kehadiran = ['hadir', 'izin', 'sakit', 'alfa'].includes(req.body.status_kehadiran)
      ? req.body.status_kehadiran
      : cur.status_kehadiran;
    const status_kedisiplinan = ['tepat_waktu', 'terlambat'].includes(req.body.status_kedisiplinan)
      ? req.body.status_kedisiplinan
      : cur.status_kedisiplinan;
    const menit_terlambat =
      status_kedisiplinan === 'terlambat'
        ? Math.max(0, Number(req.body.menit_terlambat !== undefined ? req.body.menit_terlambat : cur.menit_terlambat) || 0)
        : 0;
    const settings = await getSettingsMap();
    const autoPulang = jam_pulang ? computeCheckoutStatus(jam_pulang, settings.jam_pulang_baku || '16:00') : { status_pulang: null, menit_selisih_pulang: 0 };
    const status_pulang = !jam_pulang
      ? null
      : ['pulang_awal', 'tepat_waktu', 'melebihi_jadwal'].includes(req.body.status_pulang)
      ? req.body.status_pulang
      : autoPulang.status_pulang;
    const menit_selisih_pulang =
      !jam_pulang || status_pulang === 'tepat_waktu'
        ? 0
        : req.body.menit_selisih_pulang !== undefined
        ? Math.max(0, Number(req.body.menit_selisih_pulang) || 0)
        : autoPulang.menit_selisih_pulang;
    const catatan = req.body.catatan !== undefined ? sanitizeStr(req.body.catatan, 300) : cur.catatan;

    await pool.query(
      `UPDATE absensi_guru
       SET tanggal = ?, jam_datang = ?, jam_pulang = ?, status_kehadiran = ?, status_kedisiplinan = ?, menit_terlambat = ?, status_pulang = ?, menit_selisih_pulang = ?, catatan = ?
       WHERE id = ?`,
      [tanggal, jam_datang, jam_pulang, status_kehadiran, status_kedisiplinan, menit_terlambat, status_pulang, menit_selisih_pulang, catatan || null, id]
    );

    await writeLog(req.user, 'EDIT_ABSENSI_GURU', `Mengubah absensi guru #${cur.guru_id} tanggal ${tanggal}`);
    res.json({ success: true, message: 'Data absensi guru berhasil diperbarui' });
  })
);

app.delete(
  '/api/absensi-guru/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM absensi_guru WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Data absensi guru berhasil dihapus' });
  })
);

app.get(
  '/api/absensi-guru/leaderboard',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const now = new Date();
    const bulan = parseInt(req.query.bulan, 10) || now.getMonth() + 1;
    const tahun = parseInt(req.query.tahun, 10) || now.getFullYear();

    const [rows] = await pool.query(
      `SELECT g.id, g.nip, g.nama, g.jabatan,
        COUNT(DISTINCT a.id) AS total_hadir,
        SUM(CASE WHEN a.status_kedisiplinan = 'tepat_waktu' THEN 1 ELSE 0 END) AS tepat_waktu,
        SUM(CASE WHEN a.status_kedisiplinan = 'terlambat' THEN 1 ELSE 0 END) AS terlambat,
        COALESCE(SUM(a.menit_terlambat), 0) AS total_menit_terlambat,
        (SELECT COUNT(*) FROM monitor_harian m WHERE m.guru_id = g.id AND MONTH(m.tanggal) = ? AND YEAR(m.tanggal) = ?) AS total_sesi_mengajar
       FROM karyawan_guru g
       LEFT JOIN absensi_guru a ON a.guru_id = g.id AND MONTH(a.tanggal) = ? AND YEAR(a.tanggal) = ? AND a.status_kehadiran = 'hadir'
       WHERE g.status = 'aktif'
       GROUP BY g.id
       ORDER BY tepat_waktu DESC, total_sesi_mengajar DESC, total_menit_terlambat ASC`,
      [bulan, tahun, bulan, tahun]
    );

    res.json({ success: true, data: rows });
  })
);

// =====================================================================
// PENGAJUAN IZIN GURU & HARI LIBUR
// =====================================================================
app.get(
  '/api/izin',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal_mulai', 'status'], 'id');
    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'guru' && req.user.guru_id) {
      where.push('i.guru_id = ?');
      params.push(req.user.guru_id);
    }
    if (search) {
      where.push('(g.nama LIKE ? OR i.alasan LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (req.query.status) {
      where.push('i.status = ?');
      params.push(req.query.status);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM pengajuan_izin i JOIN karyawan_guru g ON g.id = i.guru_id WHERE ${whereSql}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT i.*, g.nama AS nama_guru, g.nip
       FROM pengajuan_izin i
       JOIN karyawan_guru g ON g.id = i.guru_id
       WHERE ${whereSql}
       ORDER BY i.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/izin',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const guru_id = req.user.role === 'guru' ? req.user.guru_id : Number(req.body.guru_id);
    const tanggal_mulai = req.body.tanggal_mulai;
    const tanggal_selesai = req.body.tanggal_selesai || tanggal_mulai;
    const jenis = ['izin', 'sakit', 'cuti'].includes(req.body.jenis) ? req.body.jenis : 'izin';
    const alasan = sanitizeStr(req.body.alasan, 400);

    if (!guru_id || !tanggal_mulai || !alasan) {
      return res.status(400).json({ success: false, message: 'Guru, tanggal, dan alasan wajib diisi' });
    }

    const [result] = await pool.query(
      'INSERT INTO pengajuan_izin (guru_id, tanggal_mulai, tanggal_selesai, jenis, alasan, status) VALUES (?, ?, ?, ?, ?, ?)',
      [guru_id, tanggal_mulai, tanggal_selesai, jenis, alasan, 'pending']
    );
    res.status(201).json({ success: true, message: 'Pengajuan izin berhasil dikirim', data: { id: result.insertId } });
  })
);

app.put(
  '/api/izin/:id/status',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const status = req.body.status === 'disetujui' ? 'disetujui' : 'ditolak';
    await pool.query('UPDATE pengajuan_izin SET status = ?, disetujui_oleh = ? WHERE id = ?', [
      status,
      req.user.id,
      Number(req.params.id),
    ]);
    res.json({ success: true, message: `Pengajuan izin ${status}` });
  })
);

app.get(
  '/api/hari-libur',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal'], 'tanggal');
    const where = ['1=1'];
    const params = [];
    if (search) {
      where.push('keterangan LIKE ?');
      params.push(`%${search}%`);
    }
    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM hari_libur WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM hari_libur WHERE ${whereSql} ORDER BY tanggal DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/hari-libur',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const tanggal = req.body.tanggal;
    const keterangan = sanitizeStr(req.body.keterangan, 200);
    if (!tanggal || !keterangan) {
      return res.status(400).json({ success: false, message: 'Tanggal dan keterangan wajib diisi' });
    }
    await pool.query('INSERT INTO hari_libur (tanggal, keterangan) VALUES (?, ?)', [tanggal, keterangan]);
    res.status(201).json({ success: true, message: 'Hari libur ditambahkan' });
  })
);

app.delete(
  '/api/hari-libur/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM hari_libur WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Hari libur dihapus' });
  })
);

// =====================================================================
// MONITOR HARIAN (MATERI & KEHADIRAN SISWA -> TERHUBUNG KE ORTU)
// =====================================================================
app.get(
  '/api/monitor-harian',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal'], 'tanggal');
    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'guru' && req.user.guru_id) {
      where.push('m.guru_id = ?');
      params.push(req.user.guru_id);
    } else if (req.query.guru_id) {
      where.push('m.guru_id = ?');
      params.push(Number(req.query.guru_id));
    }
    if (req.query.kelas_id) {
      where.push('m.kelas_id = ?');
      params.push(Number(req.query.kelas_id));
    }
    if (req.query.tanggal) {
      where.push('m.tanggal = ?');
      params.push(req.query.tanggal);
    }
    if (search) {
      where.push('(m.materi_hari_ini LIKE ? OR k.nama_kelas LIKE ? OR g.nama LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM monitor_harian m
       JOIN kelas k ON k.id = m.kelas_id
       JOIN karyawan_guru g ON g.id = m.guru_id
       WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT m.*, k.nama_kelas, k.kategori, g.nama AS nama_guru,
        (SELECT COUNT(*) FROM absensi_siswa a WHERE a.monitor_id = m.id AND a.status = 'hadir') AS jumlah_hadir,
        (SELECT COUNT(*) FROM absensi_siswa a WHERE a.monitor_id = m.id) AS total_dicatat
       FROM monitor_harian m
       JOIN kelas k ON k.id = m.kelas_id
       JOIN karyawan_guru g ON g.id = m.guru_id
       WHERE ${whereSql}
       ORDER BY m.tanggal DESC, m.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.get(
  '/api/monitor-harian/:id',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [sessions] = await pool.query(
      `SELECT m.*, k.nama_kelas, g.nama AS nama_guru
       FROM monitor_harian m
       JOIN kelas k ON k.id = m.kelas_id
       JOIN karyawan_guru g ON g.id = m.guru_id
       WHERE m.id = ?`,
      [id]
    );
    if (sessions.length === 0) {
      return res.status(404).json({ success: false, message: 'Sesi monitor tidak ditemukan' });
    }
    const [detail] = await pool.query(
      `SELECT a.*, s.nama_siswa, s.nis
       FROM absensi_siswa a
       JOIN siswa s ON s.id = a.siswa_id
       WHERE a.monitor_id = ?
       ORDER BY s.nama_siswa ASC`,
      [id]
    );
    res.json({ success: true, data: { ...sessions[0], siswa_list: detail } });
  })
);

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return null;
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

function normalizeSqlTime(timeStr) {
  if (!timeStr) return null;
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const hh = String(Number(match[1])).padStart(2, '0');
  const mm = String(Number(match[2])).padStart(2, '0');
  const ss = String(Number(match[3] || 0)).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function calcDurasiTargetFromKelas(jamMulai, jamSelesai) {
  const m1 = parseTimeToMinutes(jamMulai);
  const m2 = parseTimeToMinutes(jamSelesai);
  if (m1 !== null && m2 !== null && m2 > m1) return m2 - m1;
  return 60;
}

function computeAbsensiDurasi(jamDatangRaw, jamPulangRaw, targetMenitRaw = 60) {
  const jam_datang = normalizeSqlTime(jamDatangRaw);
  const jam_pulang = normalizeSqlTime(jamPulangRaw);
  const durasi_target_menit = Math.max(15, Number(targetMenitRaw) || 60);

  const mDatang = parseTimeToMinutes(jam_datang);
  const mPulang = parseTimeToMinutes(jam_pulang);

  if (mDatang !== null && mPulang !== null && mPulang >= mDatang) {
    const durasi_aktual_menit = mPulang - mDatang;
    const selisih_menit = durasi_aktual_menit - durasi_target_menit;
    const status_durasi = selisih_menit === 0 ? 'ontime' : selisih_menit < 0 ? 'kekurangan' : 'kelebihan';
    return {
      jam_datang,
      jam_pulang,
      durasi_target_menit,
      durasi_aktual_menit,
      status_durasi,
      selisih_menit,
    };
  }

  return {
    jam_datang,
    jam_pulang,
    durasi_target_menit,
    durasi_aktual_menit: null,
    status_durasi: null,
    selisih_menit: null,
  };
}

app.post(
  '/api/monitor-harian',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const kelas_id = Number(req.body.kelas_id);
    const guru_id = req.user.role === 'guru' && req.user.guru_id ? req.user.guru_id : Number(req.body.guru_id);
    const materi_hari_ini = sanitizeStr(req.body.materi_hari_ini, 255);
    const catatan_kelas = sanitizeStr(req.body.catatan_kelas, 500);
    const siswa_absensi = Array.isArray(req.body.siswa_absensi) ? req.body.siswa_absensi : [];

    if (!kelas_id || !guru_id || !materi_hari_ini) {
      return res.status(400).json({ success: false, message: 'Kelas, guru, dan materi hari ini wajib diisi' });
    }

    const [kelasRows] = await pool.query('SELECT jam_mulai, jam_selesai FROM kelas WHERE id = ?', [kelas_id]);
    const defaultTargetMenit = kelasRows[0]
      ? calcDurasiTargetFromKelas(kelasRows[0].jam_mulai, kelasRows[0].jam_selesai)
      : 60;

    const [result] = await pool.query(
      'INSERT INTO monitor_harian (tanggal, kelas_id, guru_id, materi_hari_ini, catatan_kelas) VALUES (?, ?, ?, ?, ?)',
      [tanggal, kelas_id, guru_id, materi_hari_ini, catatan_kelas || null]
    );
    const monitorId = result.insertId;

    for (const item of siswa_absensi) {
      const siswaId = Number(item.siswa_id);
      if (!siswaId) continue;
      const st = ['hadir', 'izin', 'sakit', 'alfa'].includes(item.status) ? item.status : 'hadir';
      const durasiData =
        st === 'hadir'
          ? computeAbsensiDurasi(item.jam_datang, item.jam_pulang, item.durasi_target_menit || defaultTargetMenit)
          : {
              jam_datang: null,
              jam_pulang: null,
              durasi_target_menit: Number(item.durasi_target_menit) || defaultTargetMenit,
              durasi_aktual_menit: null,
              status_durasi: null,
              selisih_menit: null,
            };

      await pool.query(
        `INSERT INTO absensi_siswa
         (monitor_id, siswa_id, tanggal, status, jam_datang, jam_pulang, durasi_target_menit, durasi_aktual_menit, status_durasi, selisih_menit, materi_individu, catatan_guru)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          monitorId,
          siswaId,
          tanggal,
          st,
          durasiData.jam_datang,
          durasiData.jam_pulang,
          durasiData.durasi_target_menit,
          durasiData.durasi_aktual_menit,
          durasiData.status_durasi,
          durasiData.selisih_menit,
          sanitizeStr(item.materi_individu, 255) || materi_hari_ini,
          sanitizeStr(item.catatan_guru, 300) || null,
        ]
      );
    }

    res.status(201).json({ success: true, message: 'Monitor harian & absensi siswa berhasil disimpan', data: { id: monitorId } });
  })
);

app.delete(
  '/api/monitor-harian/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM monitor_harian WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Sesi monitor harian dihapus' });
  })
);

// =====================================================================
// ABSENSI SISWA: JAM DATANG, JAM PULANG & KETERANGAN DURASI (ONTIME/KURANG/LEBIH)
// =====================================================================
app.get(
  '/api/absensi-siswa',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal', 'nama_siswa'], 'tanggal');
    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'guru' && req.user.guru_id) {
      where.push('(m.guru_id = ? OR k.guru_id = ?)');
      params.push(req.user.guru_id, req.user.guru_id);
    }
    if (req.query.kelas_id) {
      where.push('m.kelas_id = ?');
      params.push(Number(req.query.kelas_id));
    }
    if (req.query.siswa_id) {
      where.push('a.siswa_id = ?');
      params.push(Number(req.query.siswa_id));
    }
    if (req.query.tanggal) {
      where.push('a.tanggal = ?');
      params.push(req.query.tanggal);
    }
    if (req.query.status) {
      where.push('a.status = ?');
      params.push(req.query.status);
    }
    if (req.query.status_durasi) {
      where.push('a.status_durasi = ?');
      params.push(req.query.status_durasi);
    }
    if (search) {
      where.push('(s.nama_siswa LIKE ? OR s.nis LIKE ? OR k.nama_kelas LIKE ? OR g.nama LIKE ? OR a.materi_individu LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM absensi_siswa a
       JOIN monitor_harian m ON m.id = a.monitor_id
       JOIN siswa s ON s.id = a.siswa_id
       JOIN kelas k ON k.id = m.kelas_id
       JOIN karyawan_guru g ON g.id = m.guru_id
       WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT a.*, s.nis, s.nama_siswa, s.nama_ortu, s.no_hp_ortu,
              m.kelas_id, m.guru_id, m.materi_hari_ini,
              k.nama_kelas, k.jam_mulai AS jadwal_mulai, k.jam_selesai AS jadwal_selesai,
              g.nama AS nama_guru
       FROM absensi_siswa a
       JOIN monitor_harian m ON m.id = a.monitor_id
       JOIN siswa s ON s.id = a.siswa_id
       JOIN kelas k ON k.id = m.kelas_id
       JOIN karyawan_guru g ON g.id = m.guru_id
       WHERE ${whereSql}
       ORDER BY a.tanggal DESC, a.jam_datang DESC, a.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/absensi-siswa',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const siswa_id = Number(req.body.siswa_id);
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const st = ['hadir', 'izin', 'sakit', 'alfa'].includes(req.body.status) ? req.body.status : 'hadir';
    const materi_individu = sanitizeStr(req.body.materi_individu, 255) || 'Pembelajaran Reguler';
    const catatan_guru = sanitizeStr(req.body.catatan_guru, 300);

    if (!siswa_id) {
      return res.status(400).json({ success: false, message: 'Siswa wajib dipilih' });
    }

    const [siswaRows] = await pool.query('SELECT id, kelas_id FROM siswa WHERE id = ?', [siswa_id]);
    if (siswaRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan' });
    }

    const kelas_id = Number(req.body.kelas_id) || siswaRows[0].kelas_id;
    if (!kelas_id) {
      return res.status(400).json({ success: false, message: 'Siswa belum memiliki kelas, pilih kelas terlebih dahulu' });
    }

    const [kelasRows] = await pool.query('SELECT guru_id, jam_mulai, jam_selesai FROM kelas WHERE id = ?', [kelas_id]);
    const defaultTargetMenit = kelasRows[0]
      ? calcDurasiTargetFromKelas(kelasRows[0].jam_mulai, kelasRows[0].jam_selesai)
      : 60;
    const guru_id =
      (req.user.role === 'guru' && req.user.guru_id) ||
      Number(req.body.guru_id) ||
      kelasRows[0]?.guru_id ||
      1;

    const [existingMonitor] = await pool.query(
      'SELECT id FROM monitor_harian WHERE tanggal = ? AND kelas_id = ? ORDER BY id DESC LIMIT 1',
      [tanggal, kelas_id]
    );

    let monitorId;
    if (existingMonitor.length > 0) {
      monitorId = existingMonitor[0].id;
    } else {
      const [mRes] = await pool.query(
        'INSERT INTO monitor_harian (tanggal, kelas_id, guru_id, materi_hari_ini) VALUES (?, ?, ?, ?)',
        [tanggal, kelas_id, guru_id, materi_individu]
      );
      monitorId = mRes.insertId;
    }

    const durasiData =
      st === 'hadir'
        ? computeAbsensiDurasi(req.body.jam_datang, req.body.jam_pulang, req.body.durasi_target_menit || defaultTargetMenit)
        : {
            jam_datang: null,
            jam_pulang: null,
            durasi_target_menit: Number(req.body.durasi_target_menit) || defaultTargetMenit,
            durasi_aktual_menit: null,
            status_durasi: null,
            selisih_menit: null,
          };

    await pool.query(
      `INSERT INTO absensi_siswa
       (monitor_id, siswa_id, tanggal, status, jam_datang, jam_pulang, durasi_target_menit, durasi_aktual_menit, status_durasi, selisih_menit, materi_individu, catatan_guru)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         status = VALUES(status),
         jam_datang = VALUES(jam_datang),
         jam_pulang = VALUES(jam_pulang),
         durasi_target_menit = VALUES(durasi_target_menit),
         durasi_aktual_menit = VALUES(durasi_aktual_menit),
         status_durasi = VALUES(status_durasi),
         selisih_menit = VALUES(selisih_menit),
         materi_individu = VALUES(materi_individu),
         catatan_guru = VALUES(catatan_guru)`,
      [
        monitorId,
        siswa_id,
        tanggal,
        st,
        durasiData.jam_datang,
        durasiData.jam_pulang,
        durasiData.durasi_target_menit,
        durasiData.durasi_aktual_menit,
        durasiData.status_durasi,
        durasiData.selisih_menit,
        materi_individu,
        catatan_guru || null,
      ]
    );

    res.status(201).json({ success: true, message: 'Absensi jam belajar siswa berhasil disimpan' });
  })
);

app.put(
  '/api/absensi-siswa/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query(
      `SELECT a.*, k.jam_mulai, k.jam_selesai
       FROM absensi_siswa a
       JOIN monitor_harian m ON m.id = a.monitor_id
       JOIN kelas k ON k.id = m.kelas_id
       WHERE a.id = ?`,
      [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Data absensi siswa tidak ditemukan' });
    }

    const row = existing[0];
    const st = ['hadir', 'izin', 'sakit', 'alfa'].includes(req.body.status) ? req.body.status : row.status;
    const defaultTarget = row.durasi_target_menit || calcDurasiTargetFromKelas(row.jam_mulai, row.jam_selesai);
    const durasiData =
      st === 'hadir'
        ? computeAbsensiDurasi(
            req.body.jam_datang !== undefined ? req.body.jam_datang : row.jam_datang,
            req.body.jam_pulang !== undefined ? req.body.jam_pulang : row.jam_pulang,
            req.body.durasi_target_menit || defaultTarget
          )
        : {
            jam_datang: null,
            jam_pulang: null,
            durasi_target_menit: Number(req.body.durasi_target_menit) || defaultTarget,
            durasi_aktual_menit: null,
            status_durasi: null,
            selisih_menit: null,
          };

    const materi_individu =
      req.body.materi_individu !== undefined ? sanitizeStr(req.body.materi_individu, 255) : row.materi_individu;
    const catatan_guru =
      req.body.catatan_guru !== undefined ? sanitizeStr(req.body.catatan_guru, 300) : row.catatan_guru;

    await pool.query(
      `UPDATE absensi_siswa SET
        status = ?, jam_datang = ?, jam_pulang = ?, durasi_target_menit = ?,
        durasi_aktual_menit = ?, status_durasi = ?, selisih_menit = ?,
        materi_individu = ?, catatan_guru = ?
       WHERE id = ?`,
      [
        st,
        durasiData.jam_datang,
        durasiData.jam_pulang,
        durasiData.durasi_target_menit,
        durasiData.durasi_aktual_menit,
        durasiData.status_durasi,
        durasiData.selisih_menit,
        materi_individu || null,
        catatan_guru || null,
        id,
      ]
    );
    res.json({ success: true, message: 'Absensi jam belajar siswa diperbarui' });
  })
);

app.delete(
  '/api/absensi-siswa/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM absensi_siswa WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Data absensi siswa dihapus' });
  })
);

// =====================================================================
// KRITERIA PERKEMBANGAN & LAPORAN PERKEMBANGAN BELAJAR SISWA
// =====================================================================
function normalizeDetailNilai(row) {
  if (row.detail_nilai) {
    try {
      const parsed = typeof row.detail_nilai === 'string' ? JSON.parse(row.detail_nilai) : row.detail_nilai;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { ...row, detail_nilai: parsed };
      }
    } catch {
      // Fallback to legacy columns below
    }
  }
  return {
    ...row,
    detail_nilai: [
      { kriteria: 'Kelancaran Membaca / Berhitung', nilai: Number(row.nilai_membaca || 4) },
      { kriteria: 'Pemahaman Materi', nilai: Number(row.nilai_pemahaman || 4) },
      { kriteria: 'Konsentrasi Belajar', nilai: Number(row.nilai_konsentrasi || 4) },
      { kriteria: 'Kemandirian', nilai: Number(row.nilai_kemandirian || 4) },
      { kriteria: 'Sikap & Antusiasme', nilai: Number(row.nilai_sikap || 5) },
    ],
  };
}

app.get(
  '/api/kriteria-perkembangan',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['urutan', 'id'], 'urutan');
    const where = ['1=1'];
    const params = [];

    if (req.query.program_id) {
      where.push('kp.program_id = ?');
      params.push(Number(req.query.program_id));
    }
    if (req.query.status) {
      where.push('kp.status = ?');
      params.push(req.query.status);
    }
    if (search) {
      where.push('(kp.nama_kriteria LIKE ? OR p.nama_program LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM kriteria_perkembangan kp JOIN program p ON p.id = kp.program_id WHERE ${whereSql}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT kp.*, p.nama_program, p.kategori
       FROM kriteria_perkembangan kp
       JOIN program p ON p.id = kp.program_id
       WHERE ${whereSql}
       ORDER BY kp.program_id ASC, kp.urutan ASC, kp.id ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/kriteria-perkembangan',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const program_id = Number(req.body.program_id);
    const nama_kriteria = sanitizeStr(req.body.nama_kriteria, 120);
    const urutan = Math.max(1, Number(req.body.urutan) || 1);

    if (!program_id || !nama_kriteria) {
      return res.status(400).json({ success: false, message: 'Program dan nama kriteria wajib diisi' });
    }

    const [result] = await pool.query(
      "INSERT INTO kriteria_perkembangan (program_id, nama_kriteria, urutan, status) VALUES (?, ?, ?, 'aktif')",
      [program_id, nama_kriteria, urutan]
    );
    res.status(201).json({ success: true, message: 'Kriteria ditambahkan', data: { id: result.insertId } });
  })
);

app.post(
  '/api/kriteria-perkembangan/batch',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const program_id = Number(req.body.program_id);
    const items = Array.isArray(req.body.items) ? req.body.items : [];

    if (!program_id) {
      return res.status(400).json({ success: false, message: 'Program wajib dipilih' });
    }

    await pool.query('DELETE FROM kriteria_perkembangan WHERE program_id = ?', [program_id]);
    let idx = 1;
    for (const item of items) {
      const nama = sanitizeStr(typeof item === 'string' ? item : item?.nama_kriteria, 120);
      if (!nama) continue;
      await pool.query(
        "INSERT INTO kriteria_perkembangan (program_id, nama_kriteria, urutan, status) VALUES (?, ?, ?, 'aktif')",
        [program_id, nama, idx]
      );
      idx += 1;
    }

    res.json({ success: true, message: 'Kriteria program berhasil diperbarui' });
  })
);

app.put(
  '/api/kriteria-perkembangan/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nama_kriteria = sanitizeStr(req.body.nama_kriteria, 120);
    const urutan = Math.max(1, Number(req.body.urutan) || 1);
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';
    await pool.query('UPDATE kriteria_perkembangan SET nama_kriteria = ?, urutan = ?, status = ? WHERE id = ?', [
      nama_kriteria,
      urutan,
      status,
      id,
    ]);
    res.json({ success: true, message: 'Kriteria diperbarui' });
  })
);

app.delete(
  '/api/kriteria-perkembangan/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM kriteria_perkembangan WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Kriteria dihapus' });
  })
);

app.get(
  '/api/perkembangan',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tahun', 'bulan'], 'id');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(s.nama_siswa LIKE ? OR r.capaian_level LIKE ? OR g.nama LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (req.query.bulan) {
      where.push('r.bulan = ?');
      params.push(Number(req.query.bulan));
    }
    if (req.query.tahun) {
      where.push('r.tahun = ?');
      params.push(Number(req.query.tahun));
    }
    if (req.query.siswa_id) {
      where.push('r.siswa_id = ?');
      params.push(Number(req.query.siswa_id));
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM laporan_perkembangan r
       JOIN siswa s ON s.id = r.siswa_id
       JOIN karyawan_guru g ON g.id = r.guru_id
       WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT r.*, s.nis, s.nama_siswa, s.nama_panggilan, s.no_hp_ortu, s.nama_ortu, s.program_id,
        p.nama_program, k.nama_kelas, g.nama AS nama_guru,
        (SELECT COUNT(*) FROM absensi_siswa a WHERE a.siswa_id = r.siswa_id AND a.status = 'hadir' AND MONTH(a.tanggal) = r.bulan AND YEAR(a.tanggal) = r.tahun) AS hadir_bulan_ini
       FROM laporan_perkembangan r
       JOIN siswa s ON s.id = r.siswa_id
       LEFT JOIN program p ON p.id = s.program_id
       LEFT JOIN kelas k ON k.id = s.kelas_id
       JOIN karyawan_guru g ON g.id = r.guru_id
       WHERE ${whereSql}
       ORDER BY r.tahun DESC, r.bulan DESC, r.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows.map(normalizeDetailNilai), countRow.total, page, limit);
  })
);

app.post(
  '/api/perkembangan',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const siswa_id = Number(req.body.siswa_id);
    const guru_id = req.user.role === 'guru' && req.user.guru_id ? req.user.guru_id : Number(req.body.guru_id);
    const bulan = Number(req.body.bulan);
    const tahun = Number(req.body.tahun);
    const capaian_level = sanitizeStr(req.body.capaian_level, 150);
    const rawDetail = Array.isArray(req.body.detail_nilai) ? req.body.detail_nilai : [];
    const detail_nilai = rawDetail
      .map((it) => ({
        kriteria: sanitizeStr(it.kriteria, 120),
        nilai: Math.min(5, Math.max(1, Number(it.nilai) || 4)),
      }))
      .filter((it) => it.kriteria);

    const nilai_membaca = detail_nilai[0]?.nilai || Math.min(5, Math.max(1, Number(req.body.nilai_membaca) || 4));
    const nilai_pemahaman = detail_nilai[1]?.nilai || Math.min(5, Math.max(1, Number(req.body.nilai_pemahaman) || 4));
    const nilai_konsentrasi = detail_nilai[2]?.nilai || Math.min(5, Math.max(1, Number(req.body.nilai_konsentrasi) || 4));
    const nilai_kemandirian = detail_nilai[3]?.nilai || Math.min(5, Math.max(1, Number(req.body.nilai_kemandirian) || 4));
    const nilai_sikap = detail_nilai[4]?.nilai || Math.min(5, Math.max(1, Number(req.body.nilai_sikap) || 5));
    const detailJson = detail_nilai.length > 0 ? JSON.stringify(detail_nilai) : null;
    const catatan_perkembangan = sanitizeStr(req.body.catatan_perkembangan, 1000);
    const rekomendasi_ortu = sanitizeStr(req.body.rekomendasi_ortu, 500);

    if (!siswa_id || !guru_id || !bulan || !tahun || !capaian_level || !catatan_perkembangan) {
      return res.status(400).json({ success: false, message: 'Semua data laporan perkembangan wajib diisi' });
    }

    await pool.query(
      `INSERT INTO laporan_perkembangan
       (siswa_id, guru_id, bulan, tahun, capaian_level, nilai_membaca, nilai_pemahaman, nilai_konsentrasi, nilai_kemandirian, nilai_sikap, detail_nilai, catatan_perkembangan, rekomendasi_ortu)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
       guru_id = VALUES(guru_id), capaian_level = VALUES(capaian_level),
       nilai_membaca = VALUES(nilai_membaca), nilai_pemahaman = VALUES(nilai_pemahaman),
       nilai_konsentrasi = VALUES(nilai_konsentrasi), nilai_kemandirian = VALUES(nilai_kemandirian),
       nilai_sikap = VALUES(nilai_sikap), detail_nilai = VALUES(detail_nilai),
       catatan_perkembangan = VALUES(catatan_perkembangan),
       rekomendasi_ortu = VALUES(rekomendasi_ortu)`,
      [
        siswa_id,
        guru_id,
        bulan,
        tahun,
        capaian_level,
        nilai_membaca,
        nilai_pemahaman,
        nilai_konsentrasi,
        nilai_kemandirian,
        nilai_sikap,
        detailJson,
        catatan_perkembangan,
        rekomendasi_ortu || null,
      ]
    );

    res.status(201).json({ success: true, message: 'Laporan perkembangan bulanan berhasil disimpan' });
  })
);

app.delete(
  '/api/perkembangan/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM laporan_perkembangan WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Laporan perkembangan dihapus' });
  })
);

// =====================================================================
// KEUANGAN: PEMBAYARAN & KUITANSI DIGITAL + JATUH TEMPO SPP
// =====================================================================
app.get(
  '/api/pembayaran',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal_bayar', 'nominal'], 'tanggal_bayar');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(pb.no_kuitansi LIKE ? OR s.nama_siswa LIKE ? OR s.nis LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (req.query.bulan) {
      where.push('pb.bulan = ?');
      params.push(Number(req.query.bulan));
    }
    if (req.query.tahun) {
      where.push('pb.tahun = ?');
      params.push(Number(req.query.tahun));
    }
    if (req.query.jenis_pembayaran) {
      where.push('pb.jenis_pembayaran = ?');
      params.push(req.query.jenis_pembayaran);
    }
    if (req.query.metode) {
      where.push('pb.metode = ?');
      params.push(req.query.metode);
    }
    if (req.query.jenjang) {
      where.push('p.jenjang = ?');
      params.push(req.query.jenjang);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM pembayaran pb
       JOIN siswa s ON s.id = pb.siswa_id
       LEFT JOIN program p ON p.id = s.program_id
       WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT pb.*, s.nis, s.nama_siswa, s.nama_panggilan, s.nama_ortu, s.no_hp_ortu, p.nama_program, p.jenjang
       FROM pembayaran pb
       JOIN siswa s ON s.id = pb.siswa_id
       LEFT JOIN program p ON p.id = s.program_id
       WHERE ${whereSql}
       ORDER BY pb.tanggal_bayar DESC, pb.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/pembayaran',
  authMiddleware,
  requireRole('owner', 'admin'),
  upload.single('bukti_bayar'),
  asyncHandler(async (req, res) => {
    const siswa_id = Number(req.body.siswa_id);
    const jenis_pembayaran = ['spp', 'paket_spp', 'pendaftaran', 'modul', 'lainnya'].includes(req.body.jenis_pembayaran)
      ? req.body.jenis_pembayaran
      : 'spp';
    const bulan = req.body.bulan ? Number(req.body.bulan) : new Date().getMonth() + 1;
    const tahun = req.body.tahun ? Number(req.body.tahun) : new Date().getFullYear();
    const nominal = Number(req.body.nominal) || 0;
    const metode = ['tunai', 'transfer', 'qris'].includes(req.body.metode) ? req.body.metode : 'transfer';
    const tanggal_bayar = req.body.tanggal_bayar || new Date().toISOString().slice(0, 10);
    const keterangan = sanitizeStr(req.body.keterangan, 300);
    const bukti_bayar = req.file ? `/uploads/${req.file.filename}` : null;

    if (!siswa_id || nominal <= 0) {
      return res.status(400).json({ success: false, message: 'Siswa dan nominal pembayaran wajib valid' });
    }

    const [[seq]] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM pembayaran');
    const ym = `${tahun}${String(bulan).padStart(2, '0')}`;
    const no_kuitansi = `KWT-${ym}-${String(seq.nextId).padStart(4, '0')}`;

    const [result] = await pool.query(
      `INSERT INTO pembayaran
       (no_kuitansi, siswa_id, jenis_pembayaran, bulan, tahun, nominal, metode, tanggal_bayar, bukti_bayar, keterangan, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'lunas', ?)`,
      [no_kuitansi, siswa_id, jenis_pembayaran, bulan, tahun, nominal, metode, tanggal_bayar, bukti_bayar, keterangan || null, req.user.id]
    );

    await writeLog(req.user, 'PEMBAYARAN', `Mencatat pembayaran ${no_kuitansi} sebesar Rp ${nominal}`);
    res.status(201).json({
      success: true,
      message: 'Pembayaran tercatat & kuitansi digital siap dikirim',
      data: { id: result.insertId, no_kuitansi },
    });
  })
);

app.delete(
  '/api/pembayaran/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM pembayaran WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Data pembayaran dihapus' });
  })
);

app.get(
  '/api/jatuh-tempo',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const bulan = parseInt(req.query.bulan, 10) || now.getMonth() + 1;
    const tahun = parseInt(req.query.tahun, 10) || now.getFullYear();
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal_jatuh_tempo', 'nama_siswa'], 'tanggal_jatuh_tempo');
    const filterStatus = req.query.status || 'belum_lunas';
    const periodeDate = `${tahun}-${String(bulan).padStart(2, '0')}-15`;
    const periodeYm = tahun * 100 + bulan;
    const isPaketCoveredSql =
      '(lp.id IS NOT NULL OR (s.paket_durasi_bulan > 1 AND s.tanggal_jatuh_tempo_berikutnya IS NOT NULL AND ? >= (YEAR(s.tanggal_mulai) * 100 + MONTH(s.tanggal_mulai)) AND ? < (YEAR(s.tanggal_jatuh_tempo_berikutnya) * 100 + MONTH(s.tanggal_jatuh_tempo_berikutnya))))';

    const where = ["s.status = 'aktif'"];
    const params = [bulan, tahun, periodeDate];

    if (search) {
      where.push('(s.nama_siswa LIKE ? OR s.nama_ortu LIKE ? OR s.nis LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    if (filterStatus === 'belum_lunas') {
      where.push(`pb.id IS NULL AND NOT ${isPaketCoveredSql} AND (YEAR(s.tanggal_mulai) * 100 + MONTH(s.tanggal_mulai)) <= ?`);
      params.push(periodeYm, periodeYm, periodeYm);
    } else if (filterStatus === 'lunas') {
      where.push(`(pb.id IS NOT NULL OR ${isPaketCoveredSql})`);
      params.push(periodeYm, periodeYm);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM siswa s
       LEFT JOIN pembayaran pb ON pb.siswa_id = s.id AND pb.jenis_pembayaran = 'spp' AND pb.bulan = ? AND pb.tahun = ? AND pb.status = 'lunas'
       LEFT JOIN langganan_paket_siswa lp ON lp.siswa_id = s.id AND lp.status IN ('lunas', 'aktif_cicilan') AND ? BETWEEN DATE_FORMAT(lp.tanggal_mulai, '%Y-%m-01') AND LAST_DAY(lp.tanggal_selesai)
       WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT s.id, s.nis, s.nama_siswa, s.nama_panggilan, s.nama_ortu, s.no_hp_ortu,
        s.tanggal_mulai, s.tanggal_jatuh_tempo, s.spp_nominal, s.paket_durasi_bulan, s.tanggal_jatuh_tempo_berikutnya,
        p.nama_program, k.nama_kelas,
        pb.id AS pembayaran_id, pb.no_kuitansi, pb.tanggal_bayar, pb.nominal AS nominal_terbayar,
        lp.id AS langganan_paket_id, lp.nama_paket, lp.status AS status_paket, lp.sisa_tagihan AS sisa_cicilan_paket
       FROM siswa s
       LEFT JOIN program p ON p.id = s.program_id
       LEFT JOIN kelas k ON k.id = s.kelas_id
       LEFT JOIN pembayaran pb ON pb.siswa_id = s.id AND pb.jenis_pembayaran = 'spp' AND pb.bulan = ? AND pb.tahun = ? AND pb.status = 'lunas'
       LEFT JOIN langganan_paket_siswa lp ON lp.siswa_id = s.id AND lp.status IN ('lunas', 'aktif_cicilan') AND ? BETWEEN DATE_FORMAT(lp.tanggal_mulai, '%Y-%m-01') AND LAST_DAY(lp.tanggal_selesai)
       WHERE ${whereSql}
       ORDER BY s.tanggal_jatuh_tempo ASC, s.nama_siswa ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const todayDay = now.getDate();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    const daysInQueriedMonth = new Date(tahun, bulan, 0).getDate();
    const getYm = (dateStr) => {
      if (!dateStr) return 0;
      const parts = String(dateStr).slice(0, 10).split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      return y && m ? y * 100 + m : 0;
    };

    const enriched = rows.map((r) => {
      const effectiveDueDay = Math.min(normalizeDueDay(r.tanggal_jatuh_tempo, 10), daysInQueriedMonth);
      const isPaketSiswaCovered =
        Number(r.paket_durasi_bulan) > 1 &&
        Boolean(r.tanggal_jatuh_tempo_berikutnya) &&
        periodeYm >= getYm(r.tanggal_mulai) &&
        periodeYm < getYm(r.tanggal_jatuh_tempo_berikutnya);
      const isPaid = Boolean(r.pembayaran_id) || r.status_paket === 'lunas' || isPaketSiswaCovered;
      const isInstallment = !isPaid && r.status_paket === 'aktif_cicilan';
      const isOverdue =
        !isPaid &&
        !isInstallment &&
        (tahun < currentYear ||
          (tahun === currentYear && bulan < currentMonth) ||
          (tahun === currentYear && bulan === currentMonth && todayDay > effectiveDueDay));
      const fallbackLabel =
        r.status_paket === 'lunas'
          ? `${r.nama_paket} (Lunas)`
          : r.status_paket === 'aktif_cicilan'
          ? `${r.nama_paket} (Cicilan)`
          : isPaketSiswaCovered
          ? `Paket ${r.paket_durasi_bulan} Bln (Tempo ${String(r.tanggal_jatuh_tempo_berikutnya).slice(0, 10)})`
          : null;
      return {
        ...r,
        effective_due_day: effectiveDueDay,
        is_paket_aktif: isPaketSiswaCovered || Boolean(r.langganan_paket_id),
        no_kuitansi: r.no_kuitansi || fallbackLabel,
        status_spp: isPaid ? 'lunas' : isInstallment ? 'cicilan' : isOverdue ? 'terlambat' : 'belum_bayar',
      };
    });

    sendPaginated(res, enriched, countRow.total, page, limit);
  })
);

// =====================================================================
// KEUANGAN: PAKET SPP & CICILAN SISWA
// =====================================================================
app.get(
  '/api/paket-spp',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'durasi_bulan', 'total_paket_baru'], 'durasi_bulan');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(nama_paket LIKE ? OR badge LIKE ? OR jenjang LIKE ? OR keterangan LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (req.query.jenjang) {
      where.push('jenjang = ?');
      params.push(req.query.jenjang);
    }
    if (req.query.status) {
      where.push('status = ?');
      params.push(req.query.status);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM paket_spp WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM paket_spp WHERE ${whereSql} ORDER BY durasi_bulan ASC, id ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/paket-spp',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const nama_paket = sanitizeStr(req.body.nama_paket, 100);
    const badge = sanitizeStr(req.body.badge, 60);
    const jenjang = sanitizeStr(req.body.jenjang, 50) || 'TK-SD';
    const durasi_bulan = Math.max(1, Number(req.body.durasi_bulan) || 1);
    const spp_normal_per_bulan = Number(req.body.spp_normal_per_bulan) || 150000;
    const diskon_spp_persen = Math.max(0, Number(req.body.diskon_spp_persen) || 0);
    const harga_spp_paket = Number(req.body.harga_spp_paket) || 0;
    const biaya_pendaftaran_default = Number(req.body.biaya_pendaftaran_default) || 0;
    const total_paket_baru = Number(req.body.total_paket_baru) || harga_spp_paket + biaya_pendaftaran_default;
    const maks_cicilan = Math.max(1, Number(req.body.maks_cicilan) || 1);
    const rencana_cicilan_default = sanitizeStr(req.body.rencana_cicilan_default, 255);
    const keterangan = sanitizeStr(req.body.keterangan, 400);

    if (!nama_paket || harga_spp_paket <= 0) {
      return res.status(400).json({ success: false, message: 'Nama paket dan harga SPP paket wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO paket_spp
       (nama_paket, badge, jenjang, durasi_bulan, spp_normal_per_bulan, diskon_spp_persen, harga_spp_paket, biaya_pendaftaran_default, total_paket_baru, maks_cicilan, rencana_cicilan_default, keterangan, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aktif')`,
      [
        nama_paket,
        badge || null,
        jenjang,
        durasi_bulan,
        spp_normal_per_bulan,
        diskon_spp_persen,
        harga_spp_paket,
        biaya_pendaftaran_default,
        total_paket_baru,
        maks_cicilan,
        rencana_cicilan_default || null,
        keterangan || null,
      ]
    );
    res.status(201).json({ success: true, message: 'Paket SPP berhasil ditambahkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/paket-spp/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nama_paket = sanitizeStr(req.body.nama_paket, 100);
    const badge = sanitizeStr(req.body.badge, 60);
    const jenjang = sanitizeStr(req.body.jenjang, 50) || 'TK-SD';
    const durasi_bulan = Math.max(1, Number(req.body.durasi_bulan) || 1);
    const spp_normal_per_bulan = Number(req.body.spp_normal_per_bulan) || 150000;
    const diskon_spp_persen = Math.max(0, Number(req.body.diskon_spp_persen) || 0);
    const harga_spp_paket = Number(req.body.harga_spp_paket) || 0;
    const biaya_pendaftaran_default = Number(req.body.biaya_pendaftaran_default) || 0;
    const total_paket_baru = Number(req.body.total_paket_baru) || harga_spp_paket + biaya_pendaftaran_default;
    const maks_cicilan = Math.max(1, Number(req.body.maks_cicilan) || 1);
    const rencana_cicilan_default = sanitizeStr(req.body.rencana_cicilan_default, 255);
    const keterangan = sanitizeStr(req.body.keterangan, 400);
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';

    await pool.query(
      `UPDATE paket_spp SET
        nama_paket = ?, badge = ?, jenjang = ?, durasi_bulan = ?, spp_normal_per_bulan = ?, diskon_spp_persen = ?,
        harga_spp_paket = ?, biaya_pendaftaran_default = ?, total_paket_baru = ?, maks_cicilan = ?,
        rencana_cicilan_default = ?, keterangan = ?, status = ?
       WHERE id = ?`,
      [
        nama_paket,
        badge || null,
        jenjang,
        durasi_bulan,
        spp_normal_per_bulan,
        diskon_spp_persen,
        harga_spp_paket,
        biaya_pendaftaran_default,
        total_paket_baru,
        maks_cicilan,
        rencana_cicilan_default || null,
        keterangan || null,
        status,
        id,
      ]
    );
    res.json({ success: true, message: 'Paket SPP diperbarui' });
  })
);

app.delete(
  '/api/paket-spp/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM paket_spp WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Paket SPP dihapus' });
  })
);

app.get(
  '/api/langganan-paket',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal_mulai', 'status'], 'id');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(s.nama_siswa LIKE ? OR s.nis LIKE ? OR lp.nama_paket LIKE ? OR s.nama_ortu LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (req.query.status) {
      where.push('lp.status = ?');
      params.push(req.query.status);
    }
    if (req.query.siswa_id) {
      where.push('lp.siswa_id = ?');
      params.push(Number(req.query.siswa_id));
    }
    if (req.query.jenjang) {
      where.push('(pk.jenjang = ? OR p.jenjang = ?)');
      params.push(req.query.jenjang, req.query.jenjang);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM langganan_paket_siswa lp
       JOIN siswa s ON s.id = lp.siswa_id
       LEFT JOIN program p ON p.id = s.program_id
       LEFT JOIN paket_spp pk ON pk.id = lp.paket_id
       WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT lp.*, s.nis, s.nama_siswa, s.nama_ortu, s.no_hp_ortu, p.nama_program, COALESCE(pk.jenjang, p.jenjang) AS jenjang
       FROM langganan_paket_siswa lp
       JOIN siswa s ON s.id = lp.siswa_id
       LEFT JOIN program p ON p.id = s.program_id
       LEFT JOIN paket_spp pk ON pk.id = lp.paket_id
       WHERE ${whereSql}
       ORDER BY lp.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/langganan-paket',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const siswa_id = Number(req.body.siswa_id);
    const paket_id = Number(req.body.paket_id);
    const tanggal_mulai = req.body.tanggal_mulai || new Date().toISOString().slice(0, 10);
    const termasuk_pendaftaran = req.body.termasuk_pendaftaran === true || req.body.termasuk_pendaftaran === 1 || req.body.termasuk_pendaftaran === 'true';
    const bayar_awal = Math.max(0, Number(req.body.bayar_awal) || 0);
    const metode = ['tunai', 'transfer', 'qris'].includes(req.body.metode) ? req.body.metode : 'transfer';
    const catatan = sanitizeStr(req.body.catatan, 300);

    if (!siswa_id || !paket_id) {
      return res.status(400).json({ success: false, message: 'Siswa dan paket SPP wajib dipilih' });
    }

    const [pRows] = await pool.query('SELECT * FROM paket_spp WHERE id = ?', [paket_id]);
    if (pRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Paket SPP tidak ditemukan' });
    }
    const paket = pRows[0];

    const startD = new Date(tanggal_mulai);
    const endD = new Date(startD);
    endD.setMonth(endD.getMonth() + Number(paket.durasi_bulan));
    endD.setDate(endD.getDate() - 1);
    const tanggal_selesai = endD.toISOString().slice(0, 10);

    const biaya_pendaftaran = termasuk_pendaftaran ? Number(paket.biaya_pendaftaran_default) : 0;
    const harga_spp_paket = Number(paket.harga_spp_paket);
    const total_tagihan = harga_spp_paket + biaya_pendaftaran;
    const total_terbayar = Math.min(total_tagihan, bayar_awal);
    const sisa_tagihan = Math.max(0, total_tagihan - total_terbayar);
    const status = sisa_tagihan <= 0 ? 'lunas' : 'aktif_cicilan';
    const cicilan_ke_terakhir = total_terbayar > 0 ? 1 : 0;

    const [resInsert] = await pool.query(
      `INSERT INTO langganan_paket_siswa
       (siswa_id, paket_id, nama_paket, durasi_bulan, tanggal_mulai, tanggal_selesai, termasuk_pendaftaran, biaya_pendaftaran, harga_spp_paket, total_tagihan, total_terbayar, sisa_tagihan, maks_cicilan, cicilan_ke_terakhir, rencana_cicilan, status, catatan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        siswa_id,
        paket_id,
        paket.nama_paket,
        paket.durasi_bulan,
        tanggal_mulai,
        tanggal_selesai,
        termasuk_pendaftaran ? 1 : 0,
        biaya_pendaftaran,
        harga_spp_paket,
        total_tagihan,
        total_terbayar,
        sisa_tagihan,
        paket.maks_cicilan,
        cicilan_ke_terakhir,
        paket.rencana_cicilan_default || null,
        status,
        catatan || null,
      ]
    );

    const langgananId = resInsert.insertId;
    let kuitansiData = null;

    if (total_terbayar > 0) {
      const m = startD.getMonth() + 1;
      const y = startD.getFullYear();
      const [[seq]] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM pembayaran');
      const no_kuitansi = `KWT-${y}${String(m).padStart(2, '0')}-${String(seq.nextId).padStart(4, '0')}`;
      const ket =
        sisa_tagihan <= 0
          ? `Pelunasan ${paket.nama_paket}`
          : `Cicilan ke-1 ${paket.nama_paket} (Sisa Rp ${sisa_tagihan.toLocaleString('id-ID')})`;

      await pool.query(
        `INSERT INTO pembayaran
         (no_kuitansi, siswa_id, langganan_paket_id, cicilan_ke, jenis_pembayaran, bulan, tahun, nominal, metode, tanggal_bayar, keterangan, status, created_by)
         VALUES (?, ?, ?, 1, 'paket_spp', ?, ?, ?, ?, ?, ?, 'lunas', ?)`,
        [no_kuitansi, siswa_id, langgananId, m, y, total_terbayar, metode, tanggal_mulai, ket, req.user.id]
      );
      kuitansiData = { no_kuitansi };
    }

    res.status(201).json({
      success: true,
      message: 'Paket SPP siswa berhasil dibuat',
      data: { id: langgananId, ...kuitansiData },
    });
  })
);

app.post(
  '/api/langganan-paket/:id/bayar',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nominal = Number(req.body.nominal) || 0;
    const metode = ['tunai', 'transfer', 'qris'].includes(req.body.metode) ? req.body.metode : 'transfer';
    const tanggal_bayar = req.body.tanggal_bayar || new Date().toISOString().slice(0, 10);

    if (nominal <= 0) {
      return res.status(400).json({ success: false, message: 'Nominal cicilan wajib lebih dari 0' });
    }

    const [rows] = await pool.query(
      `SELECT lp.*, s.nama_siswa, s.nama_ortu, s.no_hp_ortu, p.nama_program
       FROM langganan_paket_siswa lp
       JOIN siswa s ON s.id = lp.siswa_id
       LEFT JOIN program p ON p.id = s.program_id
       WHERE lp.id = ?`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Langganan paket tidak ditemukan' });
    }
    const lp = rows[0];
    if (lp.status === 'lunas' || Number(lp.sisa_tagihan) <= 0) {
      return res.status(400).json({ success: false, message: 'Tagihan paket ini sudah lunas' });
    }

    const bayarActual = Math.min(Number(lp.sisa_tagihan), nominal);
    const newTerbayar = Number(lp.total_terbayar) + bayarActual;
    const newSisa = Math.max(0, Number(lp.total_tagihan) - newTerbayar);
    const cicilanKe = Number(lp.cicilan_ke_terakhir) + 1;
    const newStatus = newSisa <= 0 ? 'lunas' : 'aktif_cicilan';

    await pool.query(
      'UPDATE langganan_paket_siswa SET total_terbayar = ?, sisa_tagihan = ?, cicilan_ke_terakhir = ?, status = ? WHERE id = ?',
      [newTerbayar, newSisa, cicilanKe, newStatus, id]
    );

    const d = new Date(tanggal_bayar);
    const bulan = d.getMonth() + 1;
    const tahun = d.getFullYear();
    const [[seq]] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM pembayaran');
    const no_kuitansi = `KWT-${tahun}${String(bulan).padStart(2, '0')}-${String(seq.nextId).padStart(4, '0')}`;
    const ket =
      sanitizeStr(req.body.keterangan, 250) ||
      (newSisa <= 0
        ? `Cicilan ke-${cicilanKe} Pelunasan ${lp.nama_paket}`
        : `Cicilan ke-${cicilanKe} ${lp.nama_paket} (Sisa Rp ${newSisa.toLocaleString('id-ID')})`);

    const [pRes] = await pool.query(
      `INSERT INTO pembayaran
       (no_kuitansi, siswa_id, langganan_paket_id, cicilan_ke, jenis_pembayaran, bulan, tahun, nominal, metode, tanggal_bayar, keterangan, status, created_by)
       VALUES (?, ?, ?, ?, 'paket_spp', ?, ?, ?, ?, ?, ?, 'lunas', ?)`,
      [no_kuitansi, lp.siswa_id, id, cicilanKe, bulan, tahun, bayarActual, metode, tanggal_bayar, ket, req.user.id]
    );

    res.status(201).json({
      success: true,
      message: newSisa <= 0 ? 'Cicilan lunas! Kuitansi siap dicetak/disalin' : `Cicilan ke-${cicilanKe} tercatat`,
      data: {
        id: pRes.insertId,
        no_kuitansi,
        siswa_id: lp.siswa_id,
        nama_siswa: lp.nama_siswa,
        nama_ortu: lp.nama_ortu,
        no_hp_ortu: lp.no_hp_ortu,
        nama_program: lp.nama_program,
        jenis_pembayaran: 'paket_spp',
        bulan,
        tahun,
        nominal: bayarActual,
        metode,
        tanggal_bayar,
        keterangan: ket,
        status: 'lunas',
      },
    });
  })
);

app.delete(
  '/api/langganan-paket/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM langganan_paket_siswa WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Data langganan paket dihapus' });
  })
);

// =====================================================================
// KEUANGAN: PENGELUARAN UNIT
// =====================================================================
app.get(
  '/api/pengeluaran',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal', 'nominal'], 'tanggal');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(deskripsi LIKE ? OR kategori LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (req.query.bulan && req.query.tahun) {
      where.push('MONTH(tanggal) = ? AND YEAR(tanggal) = ?');
      params.push(Number(req.query.bulan), Number(req.query.tahun));
    }
    if (req.query.kategori) {
      where.push('kategori = ?');
      params.push(req.query.kategori);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total, COALESCE(SUM(nominal), 0) AS total_nominal FROM pengeluaran_unit WHERE ${whereSql}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT * FROM pengeluaran_unit WHERE ${whereSql} ORDER BY tanggal DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit, { total_nominal: Number(countRow.total_nominal || 0) });
  })
);

app.post(
  '/api/pengeluaran',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const kategori = sanitizeStr(req.body.kategori, 100) || 'Operasional';
    const deskripsi = sanitizeStr(req.body.deskripsi, 255);
    const nominal = Number(req.body.nominal) || 0;

    if (!deskripsi || nominal <= 0) {
      return res.status(400).json({ success: false, message: 'Deskripsi dan nominal wajib diisi' });
    }

    const [result] = await pool.query(
      'INSERT INTO pengeluaran_unit (tanggal, kategori, deskripsi, nominal, created_by) VALUES (?, ?, ?, ?, ?)',
      [tanggal, kategori, deskripsi, nominal, req.user.id]
    );
    res.status(201).json({ success: true, message: 'Pengeluaran berhasil dicatat', data: { id: result.insertId } });
  })
);

app.put(
  '/api/pengeluaran/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM pengeluaran_unit WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Data pengeluaran tidak ditemukan' });
    }
    const cur = existing[0];
    const tanggal = req.body.tanggal || String(cur.tanggal).slice(0, 10);
    const kategori = sanitizeStr(req.body.kategori, 100) || cur.kategori;
    const deskripsi = sanitizeStr(req.body.deskripsi, 255);
    const nominal = Number(req.body.nominal) || 0;

    if (!deskripsi || nominal <= 0) {
      return res.status(400).json({ success: false, message: 'Deskripsi dan nominal wajib diisi' });
    }

    await pool.query(
      'UPDATE pengeluaran_unit SET tanggal = ?, kategori = ?, deskripsi = ?, nominal = ? WHERE id = ?',
      [tanggal, kategori, deskripsi, nominal, id]
    );
    res.json({ success: true, message: 'Data pengeluaran berhasil diperbarui' });
  })
);

app.delete(
  '/api/pengeluaran/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM pengeluaran_unit WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Pengeluaran dihapus' });
  })
);

// =====================================================================
// KEUANGAN: GAJI GURU (HARIAN VS PER PERTEMUAN + BONUS + KASBON)
// =====================================================================
app.get(
  '/api/gaji/komponen',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal', 'nominal'], 'tanggal');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(g.nama LIKE ? OR k.keterangan LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (req.query.bulan && req.query.tahun) {
      where.push('k.bulan = ? AND k.tahun = ?');
      params.push(Number(req.query.bulan), Number(req.query.tahun));
    }
    if (req.query.guru_id) {
      where.push('k.guru_id = ?');
      params.push(Number(req.query.guru_id));
    }
    if (req.query.jenis) {
      const jenisList = String(req.query.jenis)
        .split(',')
        .map((s) => s.trim())
        .filter((s) => ['bonus', 'pendapatan_tambahan', 'kasbon', 'potongan'].includes(s));
      if (jenisList.length === 1) {
        where.push('k.jenis = ?');
        params.push(jenisList[0]);
      } else if (jenisList.length > 1) {
        where.push('k.jenis IN (?)');
        params.push(jenisList);
      }
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM komponen_gaji k JOIN karyawan_guru g ON g.id = k.guru_id WHERE ${whereSql}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT k.*, g.nama AS nama_guru, g.nip
       FROM komponen_gaji k
       JOIN karyawan_guru g ON g.id = k.guru_id
       WHERE ${whereSql}
       ORDER BY k.tanggal DESC, k.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/gaji/komponen',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const guru_id = Number(req.body.guru_id);
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const tParts = String(tanggal).slice(0, 10).split('-').map(Number);
    const bulan = Number(req.body.bulan) || tParts[1] || new Date().getMonth() + 1;
    const tahun = Number(req.body.tahun) || tParts[0] || new Date().getFullYear();
    const jenis = ['bonus', 'pendapatan_tambahan', 'kasbon', 'potongan'].includes(req.body.jenis)
      ? req.body.jenis
      : 'pendapatan_tambahan';
    const nominal = Number(req.body.nominal) || 0;
    const keterangan = sanitizeStr(req.body.keterangan, 255);

    if (!guru_id || !bulan || !tahun || nominal <= 0) {
      return res.status(400).json({ success: false, message: 'Guru, periode, dan nominal wajib diisi' });
    }

    const [result] = await pool.query(
      'INSERT INTO komponen_gaji (guru_id, bulan, tahun, jenis, nominal, keterangan, tanggal) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [guru_id, bulan, tahun, jenis, nominal, keterangan || null, tanggal]
    );
    const labelMap = {
      pendapatan_tambahan: 'Pendapatan tambahan guru',
      bonus: 'Bonus guru',
      kasbon: 'Kasbon guru',
      potongan: 'Potongan guru',
    };
    res.status(201).json({ success: true, message: `${labelMap[jenis] || 'Komponen gaji'} berhasil dicatat`, data: { id: result.insertId } });
  })
);

app.put(
  '/api/gaji/komponen/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM komponen_gaji WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Data komponen gaji tidak ditemukan' });
    }
    const cur = existing[0];
    const guru_id = req.body.guru_id ? Number(req.body.guru_id) : cur.guru_id;
    const tanggal = req.body.tanggal || String(cur.tanggal).slice(0, 10);
    const tParts = String(tanggal).slice(0, 10).split('-').map(Number);
    const bulan = req.body.bulan ? Number(req.body.bulan) : tParts[1] || cur.bulan;
    const tahun = req.body.tahun ? Number(req.body.tahun) : tParts[0] || cur.tahun;
    const jenis = ['bonus', 'pendapatan_tambahan', 'kasbon', 'potongan'].includes(req.body.jenis)
      ? req.body.jenis
      : cur.jenis;
    const nominal = Number(req.body.nominal) || 0;
    const keterangan = req.body.keterangan !== undefined ? sanitizeStr(req.body.keterangan, 255) : cur.keterangan;

    if (!guru_id || nominal <= 0) {
      return res.status(400).json({ success: false, message: 'Guru dan nominal wajib diisi' });
    }

    await pool.query(
      'UPDATE komponen_gaji SET guru_id = ?, bulan = ?, tahun = ?, jenis = ?, nominal = ?, keterangan = ?, tanggal = ? WHERE id = ?',
      [guru_id, bulan, tahun, jenis, nominal, keterangan || null, tanggal, id]
    );
    res.json({ success: true, message: 'Data komponen / pendapatan tambahan guru diperbarui' });
  })
);

app.delete(
  '/api/gaji/komponen/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM komponen_gaji WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Komponen gaji dihapus' });
  })
);

app.get(
  '/api/gaji/rekap',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const bulan = parseInt(req.query.bulan, 10) || now.getMonth() + 1;
    const tahun = parseInt(req.query.tahun, 10) || now.getFullYear();

    const [gurus] = await pool.query("SELECT * FROM karyawan_guru WHERE status = 'aktif' ORDER BY nama ASC");
    const result = [];

    for (const g of gurus) {
      const [[hadirRow]] = await pool.query(
        "SELECT COUNT(DISTINCT tanggal) AS hari_hadir FROM absensi_guru WHERE guru_id = ? AND status_kehadiran = 'hadir' AND MONTH(tanggal) = ? AND YEAR(tanggal) = ?",
        [g.id, bulan, tahun]
      );
      const [[sesiRow]] = await pool.query(
        'SELECT COUNT(*) AS jumlah_pertemuan FROM monitor_harian WHERE guru_id = ? AND MONTH(tanggal) = ? AND YEAR(tanggal) = ?',
        [g.id, bulan, tahun]
      );
      const [[kompRow]] = await pool.query(
        `SELECT
          COALESCE(SUM(CASE WHEN jenis IN ('bonus', 'pendapatan_tambahan') THEN nominal ELSE 0 END), 0) AS total_bonus,
          COALESCE(SUM(CASE WHEN jenis IN ('kasbon','potongan') THEN nominal ELSE 0 END), 0) AS total_kasbon
         FROM komponen_gaji WHERE guru_id = ? AND bulan = ? AND tahun = ?`,
        [g.id, bulan, tahun]
      );
      const [regRows] = await pool.query(
        'SELECT * FROM register_gaji WHERE guru_id = ? AND bulan = ? AND tahun = ? LIMIT 1',
        [g.id, bulan, tahun]
      );

      const jumlahUnit = g.skema_gaji === 'harian' ? Number(hadirRow.hari_hadir) : Number(sesiRow.jumlah_pertemuan);
      const tarifUnit = Number(g.tarif_gaji);
      const gajiPokok = jumlahUnit * tarifUnit;
      const pendapatanTambahanTetap = Number(g.pendapatan_tambahan || 0);
      const bonusKomponen = Number(kompRow.total_bonus);
      const totalBonus = pendapatanTambahanTetap + bonusKomponen;
      const totalKasbon = Number(kompRow.total_kasbon);
      const gajiBersih = Math.max(0, gajiPokok + totalBonus - totalKasbon);

      result.push({
        guru_id: g.id,
        nip: g.nip,
        nama_guru: g.nama,
        jabatan: g.jabatan,
        skema_gaji: g.skema_gaji,
        hari_hadir: Number(hadirRow.hari_hadir),
        jumlah_pertemuan: Number(sesiRow.jumlah_pertemuan),
        pendapatan_tambahan_tetap: pendapatanTambahanTetap,
        keterangan_tambahan: g.keterangan_tambahan || '',
        bonus_komponen: bonusKomponen,
        jumlah_unit: regRows[0] ? Number(regRows[0].jumlah_unit) : jumlahUnit,
        tarif_unit: regRows[0] ? Number(regRows[0].tarif_unit) : tarifUnit,
        gaji_pokok: regRows[0] ? Number(regRows[0].gaji_pokok) : gajiPokok,
        total_bonus: regRows[0] ? Number(regRows[0].total_bonus) : totalBonus,
        total_kasbon: regRows[0] ? Number(regRows[0].total_kasbon) : totalKasbon,
        gaji_bersih: regRows[0] ? Number(regRows[0].gaji_bersih) : gajiBersih,
        status: regRows[0]?.status || 'belum_diproses',
        no_slip: regRows[0]?.no_slip || null,
        tanggal_bayar: regRows[0]?.tanggal_bayar || null,
      });
    }

    res.json({ success: true, data: result, periode: { bulan, tahun } });
  })
);

app.post(
  '/api/gaji/proses',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const guru_id = Number(req.body.guru_id);
    const bulan = Number(req.body.bulan);
    const tahun = Number(req.body.tahun);
    const skema_gaji = req.body.skema_gaji === 'harian' ? 'harian' : 'per_pertemuan';
    const jumlah_unit = Math.max(0, Number(req.body.jumlah_unit) || 0);
    const tarif_unit = Math.max(0, Number(req.body.tarif_unit) || 0);
    const total_bonus = Math.max(0, Number(req.body.total_bonus) || 0);
    const total_kasbon = Math.max(0, Number(req.body.total_kasbon) || 0);
    const catatan = sanitizeStr(req.body.catatan, 300);

    if (!guru_id || !bulan || !tahun) {
      return res.status(400).json({ success: false, message: 'Guru dan periode wajib diisi' });
    }

    const gaji_pokok = jumlah_unit * tarif_unit;
    const gaji_bersih = Math.max(0, gaji_pokok + total_bonus - total_kasbon);
    const [[seq]] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM register_gaji');
    const no_slip = `SLP-${tahun}${String(bulan).padStart(2, '0')}-${String(seq.nextId).padStart(3, '0')}`;
    const tanggal_bayar = req.body.tanggal_bayar || new Date().toISOString().slice(0, 10);

    await pool.query(
      `INSERT INTO register_gaji
       (no_slip, guru_id, bulan, tahun, skema_gaji, jumlah_unit, tarif_unit, gaji_pokok, total_bonus, total_kasbon, gaji_bersih, status, tanggal_bayar, catatan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'dibayar', ?, ?)
       ON DUPLICATE KEY UPDATE
       skema_gaji = VALUES(skema_gaji), jumlah_unit = VALUES(jumlah_unit), tarif_unit = VALUES(tarif_unit),
       gaji_pokok = VALUES(gaji_pokok), total_bonus = VALUES(total_bonus), total_kasbon = VALUES(total_kasbon),
       gaji_bersih = VALUES(gaji_bersih), status = 'dibayar', tanggal_bayar = VALUES(tanggal_bayar), catatan = VALUES(catatan)`,
      [no_slip, guru_id, bulan, tahun, skema_gaji, jumlah_unit, tarif_unit, gaji_pokok, total_bonus, total_kasbon, gaji_bersih, tanggal_bayar, catatan || null]
    );

    res.json({ success: true, message: 'Gaji guru berhasil diproses & dibayarkan', data: { no_slip, gaji_bersih } });
  })
);

app.get(
  '/api/gaji/register',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal_bayar', 'gaji_bersih'], 'id');
    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'guru' && req.user.guru_id) {
      where.push('r.guru_id = ?');
      params.push(req.user.guru_id);
    }
    if (search) {
      where.push('(g.nama LIKE ? OR r.no_slip LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (req.query.bulan && req.query.tahun) {
      where.push('r.bulan = ? AND r.tahun = ?');
      params.push(Number(req.query.bulan), Number(req.query.tahun));
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM register_gaji r JOIN karyawan_guru g ON g.id = r.guru_id WHERE ${whereSql}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT r.*, g.nama AS nama_guru, g.nip, g.jabatan
       FROM register_gaji r
       JOIN karyawan_guru g ON g.id = r.guru_id
       WHERE ${whereSql}
       ORDER BY r.tahun DESC, r.bulan DESC, r.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

// =====================================================================
// TARGET BULANAN & ASET MODAL OWNER
// =====================================================================
app.get(
  '/api/target',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (_req, res) => {
    const [rows] = await pool.query('SELECT * FROM target_bulanan ORDER BY tahun DESC, bulan DESC');
    res.json({ success: true, data: rows });
  })
);

app.post(
  '/api/target',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const bulan = Number(req.body.bulan);
    const tahun = Number(req.body.tahun);
    const target_pendapatan = Number(req.body.target_pendapatan) || 0;
    const target_siswa_aktif = Number(req.body.target_siswa_aktif) || 0;
    const catatan = sanitizeStr(req.body.catatan, 300);

    await pool.query(
      `INSERT INTO target_bulanan (bulan, tahun, target_pendapatan, target_siswa_aktif, catatan)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE target_pendapatan = VALUES(target_pendapatan), target_siswa_aktif = VALUES(target_siswa_aktif), catatan = VALUES(catatan)`,
      [bulan, tahun, target_pendapatan, target_siswa_aktif, catatan || null]
    );
    res.json({ success: true, message: 'Target bulanan berhasil disimpan' });
  })
);

app.get(
  '/api/aset-modal',
  authMiddleware,
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal', 'nominal'], 'tanggal');
    const where = ['1=1'];
    const params = [];
    if (search) {
      where.push('(nama_item LIKE ? OR keterangan LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (req.query.jenis) {
      where.push('jenis = ?');
      params.push(req.query.jenis);
    }
    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM aset_modal WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM aset_modal WHERE ${whereSql} ORDER BY tanggal DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/aset-modal',
  authMiddleware,
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const jenis = ['modal', 'aset', 'prive'].includes(req.body.jenis) ? req.body.jenis : 'aset';
    const nama_item = sanitizeStr(req.body.nama_item, 200);
    const nominal = Number(req.body.nominal) || 0;
    const keterangan = sanitizeStr(req.body.keterangan, 400);

    if (!nama_item || nominal <= 0) {
      return res.status(400).json({ success: false, message: 'Nama item dan nominal wajib diisi' });
    }

    const [result] = await pool.query(
      'INSERT INTO aset_modal (tanggal, jenis, nama_item, nominal, keterangan) VALUES (?, ?, ?, ?, ?)',
      [tanggal, jenis, nama_item, nominal, keterangan || null]
    );
    res.status(201).json({ success: true, message: 'Data aset/modal tersimpan', data: { id: result.insertId } });
  })
);

app.delete(
  '/api/aset-modal/:id',
  authMiddleware,
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM aset_modal WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Data aset/modal dihapus' });
  })
);

// =====================================================================
// INVENTARIS MODUL / BAHAN AJAR & PIUTANG
// =====================================================================
app.get(
  '/api/modul',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'kode_modul', 'nama_modul', 'stok'], 'id');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(nama_modul LIKE ? OR kode_modul LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (req.query.kategori) {
      where.push('kategori = ?');
      params.push(req.query.kategori);
    }
    if (req.query.stok_rendah === 'true') {
      where.push('stok <= stok_minimum');
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM modul WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM modul WHERE ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/modul',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const kode_modul = sanitizeStr(req.body.kode_modul, 50).toUpperCase();
    const nama_modul = sanitizeStr(req.body.nama_modul, 150);
    const kategori = ['baca', 'bimbel', 'atk'].includes(req.body.kategori) ? req.body.kategori : 'baca';
    const stok = Math.max(0, Number(req.body.stok) || 0);
    const stok_minimum = Math.max(1, Number(req.body.stok_minimum) || 5);
    const harga_beli = Number(req.body.harga_beli) || 0;
    const harga_jual = Number(req.body.harga_jual) || 0;
    const satuan = sanitizeStr(req.body.satuan, 30) || 'eks';

    if (!kode_modul || !nama_modul) {
      return res.status(400).json({ success: false, message: 'Kode dan nama modul wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO modul (kode_modul, nama_modul, kategori, stok, stok_minimum, harga_beli, harga_jual, satuan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [kode_modul, nama_modul, kategori, stok, stok_minimum, harga_beli, harga_jual, satuan]
    );
    res.status(201).json({ success: true, message: 'Modul berhasil ditambahkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/modul/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nama_modul = sanitizeStr(req.body.nama_modul, 150);
    const kategori = ['baca', 'bimbel', 'atk'].includes(req.body.kategori) ? req.body.kategori : 'baca';
    const stok = Math.max(0, Number(req.body.stok) || 0);
    const stok_minimum = Math.max(1, Number(req.body.stok_minimum) || 5);
    const harga_beli = Number(req.body.harga_beli) || 0;
    const harga_jual = Number(req.body.harga_jual) || 0;
    const satuan = sanitizeStr(req.body.satuan, 30) || 'eks';

    await pool.query(
      `UPDATE modul SET nama_modul = ?, kategori = ?, stok = ?, stok_minimum = ?, harga_beli = ?, harga_jual = ?, satuan = ?
       WHERE id = ?`,
      [nama_modul, kategori, stok, stok_minimum, harga_beli, harga_jual, satuan, id]
    );
    res.json({ success: true, message: 'Data modul diperbarui' });
  })
);

app.delete(
  '/api/modul/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM modul WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Modul dihapus' });
  })
);

app.get(
  '/api/transaksi-modul',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal'], 'tanggal');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(m.nama_modul LIKE ? OR s.nama_siswa LIKE ? OR t.keterangan LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (req.query.jenis) {
      where.push('t.jenis = ?');
      params.push(req.query.jenis);
    }
    if (req.query.status_bayar) {
      where.push('t.status_bayar = ?');
      params.push(req.query.status_bayar);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM transaksi_modul t
       JOIN modul m ON m.id = t.modul_id
       LEFT JOIN siswa s ON s.id = t.siswa_id
       WHERE ${whereSql}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT t.*, m.nama_modul, m.kode_modul, s.nama_siswa
       FROM transaksi_modul t
       JOIN modul m ON m.id = t.modul_id
       LEFT JOIN siswa s ON s.id = t.siswa_id
       WHERE ${whereSql}
       ORDER BY t.tanggal DESC, t.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/transaksi-modul',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const modul_id = Number(req.body.modul_id);
    const siswa_id = req.body.siswa_id ? Number(req.body.siswa_id) : null;
    const jenis = req.body.jenis === 'masuk' ? 'masuk' : 'keluar';
    const jumlah = Math.max(1, Number(req.body.jumlah) || 1);
    const status_bayar = req.body.status_bayar === 'piutang' ? 'piutang' : 'lunas';
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const keterangan = sanitizeStr(req.body.keterangan, 255);

    const [mRows] = await pool.query('SELECT * FROM modul WHERE id = ?', [modul_id]);
    if (mRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Modul tidak ditemukan' });
    }
    const mod = mRows[0];

    if (jenis === 'keluar' && Number(mod.stok) < jumlah) {
      return res.status(400).json({ success: false, message: `Stok ${mod.nama_modul} tidak mencukupi (tersisa ${mod.stok})` });
    }

    const total_harga =
      Number(req.body.total_harga) ||
      jumlah * (jenis === 'masuk' ? Number(mod.harga_beli) : Number(mod.harga_jual));

    const newStok = jenis === 'masuk' ? Number(mod.stok) + jumlah : Number(mod.stok) - jumlah;
    await pool.query('UPDATE modul SET stok = ? WHERE id = ?', [newStok, modul_id]);

    const [result] = await pool.query(
      `INSERT INTO transaksi_modul (modul_id, siswa_id, jenis, jumlah, total_harga, status_bayar, tanggal, keterangan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [modul_id, siswa_id, jenis, jumlah, total_harga, status_bayar, tanggal, keterangan || null]
    );

    res.status(201).json({ success: true, message: 'Transaksi stok modul berhasil dicatat', data: { id: result.insertId } });
  })
);

app.put(
  '/api/transaksi-modul/:id/lunasi',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query("UPDATE transaksi_modul SET status_bayar = 'lunas' WHERE id = ?", [Number(req.params.id)]);
    res.json({ success: true, message: 'Piutang modul ditandai lunas' });
  })
);

// =====================================================================
// LAPORAN LABA RUGI (STRICTLY OWNER ONLY!)
// =====================================================================
app.get(
  '/api/laporan/laba-rugi',
  authMiddleware,
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const bulan = parseInt(req.query.bulan, 10) || now.getMonth() + 1;
    const tahun = parseInt(req.query.tahun, 10) || now.getFullYear();

    const [[sppRow]] = await pool.query(
      "SELECT COALESCE(SUM(nominal), 0) AS total FROM pembayaran WHERE status='lunas' AND jenis_pembayaran IN ('spp','paket_spp') AND MONTH(tanggal_bayar)=? AND YEAR(tanggal_bayar)=?",
      [bulan, tahun]
    );
    const [[daftarRow]] = await pool.query(
      "SELECT COALESCE(SUM(nominal), 0) AS total FROM pembayaran WHERE status='lunas' AND jenis_pembayaran IN ('pendaftaran','lainnya') AND MONTH(tanggal_bayar)=? AND YEAR(tanggal_bayar)=?",
      [bulan, tahun]
    );
    const [[modulJualRow]] = await pool.query(
      "SELECT COALESCE(SUM(total_harga), 0) AS total FROM transaksi_modul WHERE jenis='keluar' AND status_bayar='lunas' AND MONTH(tanggal)=? AND YEAR(tanggal)=?",
      [bulan, tahun]
    );
    const [[modulBeliRow]] = await pool.query(
      "SELECT COALESCE(SUM(total_harga), 0) AS total FROM transaksi_modul WHERE jenis='masuk' AND MONTH(tanggal)=? AND YEAR(tanggal)=?",
      [bulan, tahun]
    );
    const [[gajiRow]] = await pool.query(
      "SELECT COALESCE(SUM(gaji_bersih), 0) AS total FROM register_gaji WHERE status='dibayar' AND bulan=? AND tahun=?",
      [bulan, tahun]
    );
    const [pengeluaranKategori] = await pool.query(
      'SELECT kategori, COALESCE(SUM(nominal), 0) AS total FROM pengeluaran_unit WHERE MONTH(tanggal)=? AND YEAR(tanggal)=? GROUP BY kategori',
      [bulan, tahun]
    );

    const totalPengeluaranUnit = pengeluaranKategori.reduce((acc, r) => acc + Number(r.total), 0);
    const totalPendapatan = Number(sppRow.total) + Number(daftarRow.total) + Number(modulJualRow.total);
    const totalBeban = Number(gajiRow.total) + Number(modulBeliRow.total) + totalPengeluaranUnit;
    const labaBersih = totalPendapatan - totalBeban;
    const marginPersen = totalPendapatan > 0 ? Number(((labaBersih / totalPendapatan) * 100).toFixed(1)) : 0;

    // 6-month trend
    const trend = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(tahun, bulan - 1 - i, 1);
      const m = d.getMonth() + 1;
      const y = d.getFullYear();
      const [[p1]] = await pool.query(
        "SELECT COALESCE(SUM(nominal), 0) AS total FROM pembayaran WHERE status='lunas' AND MONTH(tanggal_bayar)=? AND YEAR(tanggal_bayar)=?",
        [m, y]
      );
      const [[b1]] = await pool.query(
        'SELECT COALESCE(SUM(nominal), 0) AS total FROM pengeluaran_unit WHERE MONTH(tanggal)=? AND YEAR(tanggal)=?',
        [m, y]
      );
      const [[g1]] = await pool.query(
        "SELECT COALESCE(SUM(gaji_bersih), 0) AS total FROM register_gaji WHERE status='dibayar' AND bulan=? AND tahun=?",
        [m, y]
      );
      const rev = Number(p1.total);
      const exp = Number(b1.total) + Number(g1.total);
      trend.push({ bulan: m, tahun: y, pendapatan: rev, pengeluaran: exp, laba_bersih: rev - exp });
    }

    res.json({
      success: true,
      data: {
        periode: { bulan, tahun },
        pendapatan: {
          spp: Number(sppRow.total),
          pendaftaran_lainnya: Number(daftarRow.total),
          penjualan_modul: Number(modulJualRow.total),
          total: totalPendapatan,
        },
        beban: {
          gaji_guru: Number(gajiRow.total),
          pembelian_modul: Number(modulBeliRow.total),
          operasional_unit: totalPengeluaranUnit,
          rincian_operasional: pengeluaranKategori,
          total: totalBeban,
        },
        laba_bersih: labaBersih,
        margin_persen: marginPersen,
        trend,
      },
    });
  })
);

// =====================================================================
// CASHFLOW HARIAN & REKAP BULANAN
// =====================================================================
app.get(
  '/api/laporan/cashflow-harian',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const bulan = parseInt(req.query.bulan, 10) || now.getMonth() + 1;
    const tahun = parseInt(req.query.tahun, 10) || now.getFullYear();
    const { page, limit, offset, search } = parsePagination(req.query, ['tanggal'], 'tanggal');
    const filterJenis = ['masuk', 'keluar'].includes(req.query.jenis) ? req.query.jenis : '';

    const [pbRows] = await pool.query(
      `SELECT pb.id, pb.tanggal_bayar AS tanggal, pb.jenis_pembayaran, pb.nominal, pb.metode, pb.no_kuitansi, pb.keterangan, s.nama_siswa
       FROM pembayaran pb
       JOIN siswa s ON s.id = pb.siswa_id
       WHERE pb.status = 'lunas' AND MONTH(pb.tanggal_bayar) = ? AND YEAR(pb.tanggal_bayar) = ?`,
      [bulan, tahun]
    );

    const [modMasukRows] = await pool.query(
      `SELECT tm.id, tm.tanggal, tm.total_harga AS nominal, tm.jumlah, m.nama_modul, s.nama_siswa
       FROM transaksi_modul tm
       JOIN modul m ON m.id = tm.modul_id
       LEFT JOIN siswa s ON s.id = tm.siswa_id
       WHERE tm.jenis = 'keluar' AND tm.status_bayar = 'lunas' AND MONTH(tm.tanggal) = ? AND YEAR(tm.tanggal) = ?`,
      [bulan, tahun]
    );

    const [expRows] = await pool.query(
      'SELECT id, tanggal, kategori, deskripsi, nominal FROM pengeluaran_unit WHERE MONTH(tanggal) = ? AND YEAR(tanggal) = ?',
      [bulan, tahun]
    );

    const [gajiRows] = await pool.query(
      `SELECT rg.id, rg.tanggal_bayar AS tanggal, rg.no_slip, rg.gaji_bersih AS nominal, g.nama AS nama_guru
       FROM register_gaji rg
       JOIN karyawan_guru g ON g.id = rg.guru_id
       WHERE rg.status = 'dibayar' AND MONTH(rg.tanggal_bayar) = ? AND YEAR(rg.tanggal_bayar) = ?`,
      [bulan, tahun]
    );

    const [modBeliRows] = await pool.query(
      `SELECT tm.id, tm.tanggal, tm.total_harga AS nominal, tm.jumlah, m.nama_modul
       FROM transaksi_modul tm
       JOIN modul m ON m.id = tm.modul_id
       WHERE tm.jenis = 'masuk' AND MONTH(tm.tanggal) = ? AND YEAR(tm.tanggal) = ?`,
      [bulan, tahun]
    );

    const allEvents = [
      ...pbRows.map((r) => ({
        uid: `pb-${r.id}`,
        tanggal: String(r.tanggal).slice(0, 10),
        jenis: 'masuk',
        kategori: String(r.jenis_pembayaran || 'spp').replace('_', ' ').toUpperCase(),
        keterangan: `${r.nama_siswa} • ${r.no_kuitansi} (${String(r.metode).toUpperCase()})${r.keterangan ? ` - ${r.keterangan}` : ''}`,
        nominal: Number(r.nominal),
      })),
      ...modMasukRows.map((r) => ({
        uid: `mod-in-${r.id}`,
        tanggal: String(r.tanggal).slice(0, 10),
        jenis: 'masuk',
        kategori: 'PENJUALAN MODUL',
        keterangan: `${r.nama_modul} (${r.jumlah}x)${r.nama_siswa ? ` • ${r.nama_siswa}` : ''}`,
        nominal: Number(r.nominal),
      })),
      ...expRows.map((r) => ({
        uid: `exp-${r.id}`,
        tanggal: String(r.tanggal).slice(0, 10),
        jenis: 'keluar',
        kategori: String(r.kategori || 'OPERASIONAL').toUpperCase(),
        keterangan: r.deskripsi,
        nominal: Number(r.nominal),
      })),
      ...gajiRows.map((r) => ({
        uid: `gaji-${r.id}`,
        tanggal: String(r.tanggal).slice(0, 10),
        jenis: 'keluar',
        kategori: 'GAJI GURU',
        keterangan: `${r.nama_guru} • ${r.no_slip}`,
        nominal: Number(r.nominal),
      })),
      ...modBeliRows.map((r) => ({
        uid: `mod-out-${r.id}`,
        tanggal: String(r.tanggal).slice(0, 10),
        jenis: 'keluar',
        kategori: 'BELI STOK MODUL',
        keterangan: `${r.nama_modul} (${r.jumlah}x)`,
        nominal: Number(r.nominal),
      })),
    ];

    allEvents.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.uid.localeCompare(b.uid));

    let runningSaldo = 0;
    let totalMasuk = 0;
    let totalKeluar = 0;
    const dailyMap = new Map();

    const withBalance = allEvents.map((ev) => {
      if (ev.jenis === 'masuk') {
        totalMasuk += ev.nominal;
        runningSaldo += ev.nominal;
      } else {
        totalKeluar += ev.nominal;
        runningSaldo -= ev.nominal;
      }

      if (!dailyMap.has(ev.tanggal)) {
        dailyMap.set(ev.tanggal, {
          tanggal: ev.tanggal,
          jumlah_transaksi: 0,
          kas_masuk: 0,
          kas_keluar: 0,
          arus_bersih: 0,
          saldo_akumulasi: 0,
        });
      }
      const dayBucket = dailyMap.get(ev.tanggal);
      dayBucket.jumlah_transaksi += 1;
      if (ev.jenis === 'masuk') dayBucket.kas_masuk += ev.nominal;
      else dayBucket.kas_keluar += ev.nominal;
      dayBucket.arus_bersih = dayBucket.kas_masuk - dayBucket.kas_keluar;
      dayBucket.saldo_akumulasi = runningSaldo;

      return { ...ev, saldo_berjalan: runningSaldo };
    });

    const filtered = withBalance.filter((ev) => {
      if (filterJenis && ev.jenis !== filterJenis) return false;
      if (search) {
        const q = search.toLowerCase();
        return ev.keterangan.toLowerCase().includes(q) || ev.kategori.toLowerCase().includes(q);
      }
      return true;
    });

    const total = filtered.length;
    const pagedMutasi = filtered.slice(offset, offset + limit);

    res.json({
      success: true,
      data: pagedMutasi,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      summary: {
        periode: { bulan, tahun },
        total_masuk: totalMasuk,
        total_keluar: totalKeluar,
        saldo_akhir: totalMasuk - totalKeluar,
        total_transaksi: allEvents.length,
      },
      rekap_harian: Array.from(dailyMap.values()),
    });
  })
);

// =====================================================================
// PORTAL ORANG TUA (/api/ortu/*)
// =====================================================================
async function getOrtuChildren(userId) {
  const [uRows] = await pool.query('SELECT no_hp FROM users WHERE id = ?', [userId]);
  const hp = uRows[0]?.no_hp || '';
  const [children] = await pool.query(
    `SELECT s.*, p.nama_program, k.nama_kelas, k.hari, k.jam_mulai, k.jam_selesai, g.nama AS nama_guru_wali
     FROM siswa s
     LEFT JOIN program p ON p.id = s.program_id
     LEFT JOIN kelas k ON k.id = s.kelas_id
     LEFT JOIN karyawan_guru g ON g.id = k.guru_id
     WHERE s.ortu_user_id = ? OR (? <> '' AND s.no_hp_ortu = ?)`,
    [userId, hp, hp]
  );
  return children;
}

app.get(
  '/api/ortu/dashboard',
  authMiddleware,
  requireRole('ortu'),
  asyncHandler(async (req, res) => {
    const children = await getOrtuChildren(req.user.id);
    if (children.length === 0) {
      return res.json({
        success: true,
        data: { anak: [], kehadiran_terbaru: [], pembayaran_terbaru: [], laporan_terbaru: [], jadwal_pengganti: [] },
      });
    }
    const ids = children.map((c) => c.id);
    const now = new Date();
    const bulan = now.getMonth() + 1;
    const tahun = now.getFullYear();

    const [sppStatus] = await pool.query(
      "SELECT siswa_id, no_kuitansi, tanggal_bayar, nominal FROM pembayaran WHERE siswa_id IN (?) AND jenis_pembayaran IN ('spp','paket_spp') AND bulan=? AND tahun=? AND status='lunas'",
      [ids, bulan, tahun]
    );

    const [paketAktif] = await pool.query(
      "SELECT * FROM langganan_paket_siswa WHERE siswa_id IN (?) AND status IN ('aktif_cicilan', 'lunas') ORDER BY id DESC",
      [ids]
    );

    const [kehadiran] = await pool.query(
      `SELECT a.*, s.nama_siswa, m.materi_hari_ini, m.catatan_kelas, k.nama_kelas,
              k.jam_mulai AS jadwal_mulai, k.jam_selesai AS jadwal_selesai, g.nama AS nama_guru
       FROM absensi_siswa a
       JOIN monitor_harian m ON m.id = a.monitor_id
       JOIN siswa s ON s.id = a.siswa_id
       JOIN kelas k ON k.id = m.kelas_id
       JOIN karyawan_guru g ON g.id = m.guru_id
       WHERE a.siswa_id IN (?)
       ORDER BY a.tanggal DESC, a.id DESC
       LIMIT 10`,
      [ids]
    );

    const [pembayaran] = await pool.query(
      `SELECT pb.*, s.nama_siswa
       FROM pembayaran pb
       JOIN siswa s ON s.id = pb.siswa_id
       WHERE pb.siswa_id IN (?)
       ORDER BY pb.tanggal_bayar DESC, pb.id DESC
       LIMIT 10`,
      [ids]
    );

    const [laporan] = await pool.query(
      `SELECT r.*, s.nama_siswa, p.nama_program, g.nama AS nama_guru
       FROM laporan_perkembangan r
       JOIN siswa s ON s.id = r.siswa_id
       LEFT JOIN program p ON p.id = s.program_id
       JOIN karyawan_guru g ON g.id = r.guru_id
       WHERE r.siswa_id IN (?)
       ORDER BY r.tahun DESC, r.bulan DESC
       LIMIT 6`,
      [ids]
    );

    const [jadwalPengganti] = await pool.query(
      `SELECT jp.*, s.nama_siswa, k.nama_kelas, g.nama AS nama_guru
       FROM jadwal_pengganti jp
       JOIN siswa s ON s.id = jp.siswa_id
       LEFT JOIN kelas k ON k.id = jp.kelas_id
       LEFT JOIN karyawan_guru g ON g.id = jp.guru_id
       WHERE jp.siswa_id IN (?)
       ORDER BY FIELD(jp.status_kehadiran, 'terjadwal', 'hadir', 'tidak_hadir', 'batal'), jp.tanggal_pengganti DESC, jp.id DESC
       LIMIT 10`,
      [ids]
    );

    res.json({
      success: true,
      data: {
        anak: children.map((c) => ({
          ...c,
          spp_bulan_ini: sppStatus.find((sp) => sp.siswa_id === c.id) || null,
          paket_aktif: paketAktif.find((pk) => pk.siswa_id === c.id) || null,
        })),
        kehadiran_terbaru: kehadiran,
        pembayaran_terbaru: pembayaran,
        laporan_terbaru: laporan.map(normalizeDetailNilai),
        jadwal_pengganti: jadwalPengganti,
      },
    });
  })
);

app.get(
  '/api/ortu/kehadiran',
  authMiddleware,
  requireRole('ortu'),
  asyncHandler(async (req, res) => {
    const children = await getOrtuChildren(req.user.id);
    const { page, limit, offset, search } = parsePagination(req.query, ['tanggal', 'id'], 'tanggal');
    if (children.length === 0) return sendPaginated(res, [], 0, page, limit);

    const ids = children.map((c) => c.id);
    const where = ['a.siswa_id IN (?)'];
    const params = [ids];
    if (req.query.siswa_id) {
      where.push('a.siswa_id = ?');
      params.push(Number(req.query.siswa_id));
    }
    if (req.query.status_durasi) {
      where.push('a.status_durasi = ?');
      params.push(req.query.status_durasi);
    }
    if (search) {
      where.push('(m.materi_hari_ini LIKE ? OR a.materi_individu LIKE ? OR g.nama LIKE ? OR s.nama_siswa LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM absensi_siswa a
       JOIN monitor_harian m ON m.id = a.monitor_id
       JOIN siswa s ON s.id = a.siswa_id
       JOIN karyawan_guru g ON g.id = m.guru_id
       WHERE ${whereSql}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT a.*, s.nama_siswa, m.materi_hari_ini, m.catatan_kelas, k.nama_kelas,
              k.jam_mulai AS jadwal_mulai, k.jam_selesai AS jadwal_selesai, g.nama AS nama_guru
       FROM absensi_siswa a
       JOIN monitor_harian m ON m.id = a.monitor_id
       JOIN siswa s ON s.id = a.siswa_id
       JOIN kelas k ON k.id = m.kelas_id
       JOIN karyawan_guru g ON g.id = m.guru_id
       WHERE ${whereSql}
       ORDER BY a.tanggal DESC, a.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.get(
  '/api/ortu/pembayaran',
  authMiddleware,
  requireRole('ortu'),
  asyncHandler(async (req, res) => {
    const children = await getOrtuChildren(req.user.id);
    const { page, limit, offset, search } = parsePagination(req.query, ['tanggal_bayar', 'id'], 'tanggal_bayar');
    if (children.length === 0) return sendPaginated(res, [], 0, page, limit);

    const ids = children.map((c) => c.id);
    const where = ['pb.siswa_id IN (?)'];
    const params = [ids];
    if (search) {
      where.push('(pb.no_kuitansi LIKE ? OR pb.keterangan LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM pembayaran pb WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT pb.*, s.nama_siswa, s.nis, s.nama_ortu, s.no_hp_ortu, p.nama_program
       FROM pembayaran pb
       JOIN siswa s ON s.id = pb.siswa_id
       LEFT JOIN program p ON p.id = s.program_id
       WHERE ${whereSql}
       ORDER BY pb.tanggal_bayar DESC, pb.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.get(
  '/api/ortu/perkembangan',
  authMiddleware,
  requireRole('ortu'),
  asyncHandler(async (req, res) => {
    const children = await getOrtuChildren(req.user.id);
    const { page, limit, offset } = parsePagination(req.query, ['tahun', 'bulan'], 'tahun');
    if (children.length === 0) return sendPaginated(res, [], 0, page, limit);

    const ids = children.map((c) => c.id);
    const [[countRow]] = await pool.query('SELECT COUNT(*) AS total FROM laporan_perkembangan WHERE siswa_id IN (?)', [ids]);
    const [rows] = await pool.query(
      `SELECT r.*, s.nama_siswa, s.nis, p.nama_program, k.nama_kelas, g.nama AS nama_guru
       FROM laporan_perkembangan r
       JOIN siswa s ON s.id = r.siswa_id
       LEFT JOIN program p ON p.id = s.program_id
       LEFT JOIN kelas k ON k.id = s.kelas_id
       JOIN karyawan_guru g ON g.id = r.guru_id
       WHERE r.siswa_id IN (?)
       ORDER BY r.tahun DESC, r.bulan DESC
       LIMIT ? OFFSET ?`,
      [ids, limit, offset]
    );
    sendPaginated(res, rows.map(normalizeDetailNilai), countRow.total, page, limit);
  })
);

// =====================================================================
// PENGATURAN, USER MANAGEMENT, LOGS & SYSTEM HEALTH
// =====================================================================
app.get(
  '/api/pengaturan',
  authMiddleware,
  asyncHandler(async (_req, res) => {
    const map = await getSettingsMap();
    res.json({ success: true, data: map });
  })
);

app.put(
  '/api/pengaturan',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const entries = Object.entries(req.body || {});
    for (const [kunci, nilai] of entries) {
      const cleanVal = typeof nilai === 'object' ? JSON.stringify(nilai) : String(nilai ?? '');
      await pool.query(
        `INSERT INTO pengaturan_sistem (kunci, nilai) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)`,
        [sanitizeStr(kunci, 100), cleanVal]
      );
    }
    await writeLog(req.user, 'UPDATE_PENGATURAN', 'Memperbarui konfigurasi sistem');
    res.json({ success: true, message: 'Pengaturan berhasil disimpan' });
  })
);

app.get(
  '/api/users',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'nama', 'username', 'role'], 'id');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(nama LIKE ? OR username LIKE ? OR email LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (req.query.role) {
      where.push('role = ?');
      params.push(req.query.role);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM users WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT id, nama, username, email, role, no_hp, foto, status, created_at
       FROM users WHERE ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/users',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const nama = sanitizeStr(req.body.nama, 120);
    const username = sanitizeStr(req.body.username, 60);
    const email = sanitizeStr(req.body.email, 120);
    const no_hp = sanitizeStr(req.body.no_hp, 25);
    const role = ['owner', 'admin', 'guru', 'ortu'].includes(req.body.role) ? req.body.role : 'ortu';
    const password = String(req.body.password || '123456');

    if (!nama || !username) {
      return res.status(400).json({ success: false, message: 'Nama dan username wajib diisi' });
    }
    if (role === 'owner' && req.user.role !== 'owner') {
      return res.status(403).json({ success: false, message: 'Hanya Owner yang dapat membuat akun Owner' });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (nama, username, email, password_hash, role, no_hp, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [nama, username, email || null, hash, role, no_hp || null, 'aktif']
    );
    res.status(201).json({ success: true, message: 'User berhasil dibuat', data: { id: result.insertId } });
  })
);

app.put(
  '/api/users/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nama = sanitizeStr(req.body.nama, 120);
    const email = sanitizeStr(req.body.email, 120);
    const no_hp = sanitizeStr(req.body.no_hp, 25);
    const role = ['owner', 'admin', 'guru', 'ortu'].includes(req.body.role) ? req.body.role : 'ortu';
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';
    const password = String(req.body.password || '');

    const updates = ['nama = ?', 'email = ?', 'no_hp = ?', 'role = ?', 'status = ?'];
    const params = [nama, email || null, no_hp || null, role, status];
    if (password.length >= 4) {
      updates.push('password_hash = ?');
      params.push(await bcrypt.hash(password, 10));
    }
    params.push(id);

    await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
    res.json({ success: true, message: 'Data user diperbarui' });
  })
);

app.delete(
  '/api/users/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      return res.status(400).json({ success: false, message: 'Tidak dapat menghapus akun sendiri' });
    }
    await pool.query('DELETE FROM users WHERE id = ?', [id]);
    res.json({ success: true, message: 'User berhasil dihapus' });
  })
);

app.get(
  '/api/logs',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'created_at'], 'id');
    const where = ['1=1'];
    const params = [];
    if (search) {
      where.push('(nama_user LIKE ? OR aksi LIKE ? OR detail LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM log_aktivitas WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM log_aktivitas WHERE ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

// =====================================================================
// SOP DOKUMEN (GURU, ORANG TUA, KUMPULAN SOP ADMIN/OWNER)
// =====================================================================
app.get(
  '/api/sop',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'urutan', 'judul'], 'urutan');
    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'guru') {
      where.push("kategori = 'guru' AND status = 'aktif'");
    } else if (req.user.role === 'ortu') {
      where.push("kategori = 'ortu' AND status = 'aktif'");
    } else {
      if (req.query.kategori) {
        where.push('kategori = ?');
        params.push(req.query.kategori);
      }
      if (req.query.status) {
        where.push('status = ?');
        params.push(req.query.status);
      }
    }

    if (search) {
      where.push('(judul LIKE ? OR ringkasan LIKE ? OR isi_sop LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM sop_dokumen WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM sop_dokumen WHERE ${whereSql} ORDER BY kategori ASC, urutan ASC, id ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/sop',
  authMiddleware,
  requireRole('owner', 'admin'),
  upload.single('lampiran'),
  asyncHandler(async (req, res) => {
    const judul = sanitizeStr(req.body.judul, 160);
    const kategori = ['guru', 'ortu', 'umum'].includes(req.body.kategori) ? req.body.kategori : 'guru';
    const ringkasan = sanitizeStr(req.body.ringkasan, 300);
    const isi_sop = String(req.body.isi_sop || '').trim();
    const urutan = Math.max(1, Number(req.body.urutan) || 1);
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';
    const lampiran = req.file ? `/uploads/${req.file.filename}` : null;

    if (!judul || !isi_sop) {
      return res.status(400).json({ success: false, message: 'Judul dan isi SOP wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO sop_dokumen (judul, kategori, ringkasan, isi_sop, lampiran, urutan, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [judul, kategori, ringkasan || null, isi_sop, lampiran, urutan, status, req.user.id]
    );
    await writeLog(req.user.id, req.user.nama, 'TAMBAH_SOP', `Menambah SOP (${kategori}): ${judul}`);
    res.status(201).json({ success: true, message: 'SOP berhasil ditambahkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/sop/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  upload.single('lampiran'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM sop_dokumen WHERE id = ?', [id]);
    if (existing.length === 0) return res.status(404).json({ success: false, message: 'SOP tidak ditemukan' });

    const judul = sanitizeStr(req.body.judul, 160);
    const kategori = ['guru', 'ortu', 'umum'].includes(req.body.kategori) ? req.body.kategori : existing[0].kategori;
    const ringkasan = sanitizeStr(req.body.ringkasan, 300);
    const isi_sop = String(req.body.isi_sop || '').trim();
    const urutan = Math.max(1, Number(req.body.urutan) || 1);
    const status = req.body.status === 'nonaktif' ? 'nonaktif' : 'aktif';
    const lampiran = req.file ? `/uploads/${req.file.filename}` : existing[0].lampiran;

    if (!judul || !isi_sop) {
      return res.status(400).json({ success: false, message: 'Judul dan isi SOP wajib diisi' });
    }

    await pool.query(
      `UPDATE sop_dokumen SET judul = ?, kategori = ?, ringkasan = ?, isi_sop = ?, lampiran = ?, urutan = ?, status = ? WHERE id = ?`,
      [judul, kategori, ringkasan || null, isi_sop, lampiran, urutan, status, id]
    );
    res.json({ success: true, message: 'SOP berhasil diperbarui' });
  })
);

app.delete(
  '/api/sop/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM sop_dokumen WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'SOP berhasil dihapus' });
  })
);

// =====================================================================
// PRESTASI SISWA (SEMUA ROLE AKSES, OWNER/ADMIN/GURU KELOLA)
// =====================================================================
app.get(
  '/api/prestasi',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal', 'nama_siswa'], 'tanggal');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(nama_siswa LIKE ? OR judul_prestasi LIKE ? OR program_jenjang LIKE ? OR tingkat LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (req.query.tingkat) {
      where.push('tingkat = ?');
      params.push(req.query.tingkat);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM prestasi_siswa WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM prestasi_siswa WHERE ${whereSql} ORDER BY tanggal DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/prestasi',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  upload.single('foto'),
  asyncHandler(async (req, res) => {
    const siswa_id = req.body.siswa_id ? Number(req.body.siswa_id) : null;
    let nama_siswa = sanitizeStr(req.body.nama_siswa, 120);
    if (siswa_id && !nama_siswa) {
      const [sRows] = await pool.query('SELECT nama_siswa FROM siswa WHERE id = ?', [siswa_id]);
      if (sRows[0]) nama_siswa = sRows[0].nama_siswa;
    }
    const program_jenjang = sanitizeStr(req.body.program_jenjang, 80) || 'Rumah Belajar AHE';
    const judul_prestasi = sanitizeStr(req.body.judul_prestasi, 200);
    const tingkat = sanitizeStr(req.body.tingkat, 80) || 'Sekolah';
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const keterangan = sanitizeStr(req.body.keterangan, 500);
    const foto = req.file ? `/uploads/${req.file.filename}` : null;

    if (!nama_siswa || !judul_prestasi) {
      return res.status(400).json({ success: false, message: 'Nama siswa dan judul prestasi wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO prestasi_siswa (siswa_id, nama_siswa, program_jenjang, judul_prestasi, tingkat, tanggal, keterangan, foto, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [siswa_id, nama_siswa, program_jenjang, judul_prestasi, tingkat, tanggal, keterangan || null, foto, req.user.id]
    );
    res.status(201).json({ success: true, message: 'Prestasi siswa berhasil ditambahkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/prestasi/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  upload.single('foto'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM prestasi_siswa WHERE id = ?', [id]);
    if (existing.length === 0) return res.status(404).json({ success: false, message: 'Data prestasi tidak ditemukan' });

    const siswa_id = req.body.siswa_id ? Number(req.body.siswa_id) : null;
    const nama_siswa = sanitizeStr(req.body.nama_siswa, 120) || existing[0].nama_siswa;
    const program_jenjang = sanitizeStr(req.body.program_jenjang, 80) || existing[0].program_jenjang;
    const judul_prestasi = sanitizeStr(req.body.judul_prestasi, 200) || existing[0].judul_prestasi;
    const tingkat = sanitizeStr(req.body.tingkat, 80) || existing[0].tingkat;
    const tanggal = req.body.tanggal || existing[0].tanggal;
    const keterangan = sanitizeStr(req.body.keterangan, 500);
    const foto = req.file ? `/uploads/${req.file.filename}` : existing[0].foto;

    await pool.query(
      `UPDATE prestasi_siswa SET siswa_id = ?, nama_siswa = ?, program_jenjang = ?, judul_prestasi = ?, tingkat = ?, tanggal = ?, keterangan = ?, foto = ? WHERE id = ?`,
      [siswa_id, nama_siswa, program_jenjang, judul_prestasi, tingkat, tanggal, keterangan || null, foto, id]
    );
    res.json({ success: true, message: 'Prestasi siswa berhasil diperbarui' });
  })
);

app.delete(
  '/api/prestasi/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM prestasi_siswa WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Prestasi siswa berhasil dihapus' });
  })
);

// =====================================================================
// TESTIMONI ORANG TUA (SEMUA ROLE AKSES)
// =====================================================================
app.get(
  '/api/testimoni',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal', 'rating'], 'tanggal');
    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'ortu' || req.user.role === 'guru') {
      where.push("(status_tampil = 'aktif' OR created_by = ?)");
      params.push(req.user.id);
    } else if (req.query.status_tampil) {
      where.push('status_tampil = ?');
      params.push(req.query.status_tampil);
    }

    if (search) {
      where.push('(nama_ortu LIKE ? OR nama_siswa LIKE ? OR isi_testimoni LIKE ? OR program_jenjang LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (req.query.sumber) {
      where.push('sumber = ?');
      params.push(req.query.sumber);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM testimoni_ortu WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM testimoni_ortu WHERE ${whereSql} ORDER BY tanggal DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/testimoni',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const nama_ortu = sanitizeStr(req.body.nama_ortu, 120) || req.user.nama;
    const nama_siswa = sanitizeStr(req.body.nama_siswa, 120);
    const program_jenjang = sanitizeStr(req.body.program_jenjang, 80);
    const sumber = req.body.sumber === 'Trial Class' ? 'Trial Class' : 'Reguler';
    const rating = Math.min(5, Math.max(1, Number(req.body.rating) || 5));
    const isi_testimoni = sanitizeStr(req.body.isi_testimoni, 800);
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const status_tampil = req.body.status_tampil === 'arsip' && ['owner', 'admin'].includes(req.user.role) ? 'arsip' : 'aktif';

    if (!nama_siswa || !isi_testimoni) {
      return res.status(400).json({ success: false, message: 'Nama siswa dan isi testimoni wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO testimoni_ortu (nama_ortu, nama_siswa, program_jenjang, sumber, rating, isi_testimoni, tanggal, status_tampil, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nama_ortu, nama_siswa, program_jenjang || null, sumber, rating, isi_testimoni, tanggal, status_tampil, req.user.id]
    );
    res.status(201).json({ success: true, message: 'Testimoni berhasil disimpan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/testimoni/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nama_ortu = sanitizeStr(req.body.nama_ortu, 120);
    const nama_siswa = sanitizeStr(req.body.nama_siswa, 120);
    const program_jenjang = sanitizeStr(req.body.program_jenjang, 80);
    const sumber = req.body.sumber === 'Trial Class' ? 'Trial Class' : 'Reguler';
    const rating = Math.min(5, Math.max(1, Number(req.body.rating) || 5));
    const isi_testimoni = sanitizeStr(req.body.isi_testimoni, 800);
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const status_tampil = req.body.status_tampil === 'arsip' ? 'arsip' : 'aktif';

    await pool.query(
      `UPDATE testimoni_ortu SET nama_ortu = ?, nama_siswa = ?, program_jenjang = ?, sumber = ?, rating = ?, isi_testimoni = ?, tanggal = ?, status_tampil = ? WHERE id = ?`,
      [nama_ortu, nama_siswa, program_jenjang || null, sumber, rating, isi_testimoni, tanggal, status_tampil, id]
    );
    res.json({ success: true, message: 'Testimoni berhasil diperbarui' });
  })
);

app.delete(
  '/api/testimoni/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM testimoni_ortu WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Testimoni berhasil dihapus' });
  })
);

// =====================================================================
// CATATAN RAPAT BULANAN (OWNER, ADMIN, GURU)
// =====================================================================
app.get(
  '/api/rapat',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal_rapat', 'tahun', 'bulan'], 'tanggal_rapat');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(judul_rapat LIKE ? OR agenda LIKE ? OR hasil_keputusan LIKE ? OR pimpinan_rapat LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (req.query.bulan) {
      where.push('bulan = ?');
      params.push(Number(req.query.bulan));
    }
    if (req.query.tahun) {
      where.push('tahun = ?');
      params.push(Number(req.query.tahun));
    }
    if (req.query.status) {
      where.push('status = ?');
      params.push(req.query.status);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM catatan_rapat WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM catatan_rapat WHERE ${whereSql} ORDER BY tahun DESC, bulan DESC, tanggal_rapat DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/rapat',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const judul_rapat = sanitizeStr(req.body.judul_rapat, 160);
    const tanggal_rapat = req.body.tanggal_rapat || new Date().toISOString().slice(0, 10);
    const dt = new Date(`${tanggal_rapat}T00:00:00`);
    const bulan = Number(req.body.bulan) || dt.getMonth() + 1;
    const tahun = Number(req.body.tahun) || dt.getFullYear();
    const pimpinan_rapat = sanitizeStr(req.body.pimpinan_rapat, 120) || req.user.nama;
    const peserta = sanitizeStr(req.body.peserta, 400);
    const agenda = String(req.body.agenda || '').trim();
    const hasil_keputusan = String(req.body.hasil_keputusan || '').trim();
    const tindak_lanjut = String(req.body.tindak_lanjut || '').trim();
    const status = req.body.status === 'draft' ? 'draft' : 'final';

    if (!judul_rapat || !agenda || !hasil_keputusan) {
      return res.status(400).json({ success: false, message: 'Judul rapat, agenda, dan hasil keputusan wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO catatan_rapat (judul_rapat, tanggal_rapat, bulan, tahun, pimpinan_rapat, peserta, agenda, hasil_keputusan, tindak_lanjut, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [judul_rapat, tanggal_rapat, bulan, tahun, pimpinan_rapat, peserta || null, agenda, hasil_keputusan, tindak_lanjut || null, status, req.user.id]
    );
    res.status(201).json({ success: true, message: 'Catatan rapat bulanan berhasil disimpan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/rapat/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const judul_rapat = sanitizeStr(req.body.judul_rapat, 160);
    const tanggal_rapat = req.body.tanggal_rapat || new Date().toISOString().slice(0, 10);
    const dt = new Date(`${tanggal_rapat}T00:00:00`);
    const bulan = Number(req.body.bulan) || dt.getMonth() + 1;
    const tahun = Number(req.body.tahun) || dt.getFullYear();
    const pimpinan_rapat = sanitizeStr(req.body.pimpinan_rapat, 120);
    const peserta = sanitizeStr(req.body.peserta, 400);
    const agenda = String(req.body.agenda || '').trim();
    const hasil_keputusan = String(req.body.hasil_keputusan || '').trim();
    const tindak_lanjut = String(req.body.tindak_lanjut || '').trim();
    const status = req.body.status === 'draft' ? 'draft' : 'final';

    await pool.query(
      `UPDATE catatan_rapat SET judul_rapat = ?, tanggal_rapat = ?, bulan = ?, tahun = ?, pimpinan_rapat = ?, peserta = ?, agenda = ?, hasil_keputusan = ?, tindak_lanjut = ?, status = ? WHERE id = ?`,
      [judul_rapat, tanggal_rapat, bulan, tahun, pimpinan_rapat, peserta || null, agenda, hasil_keputusan, tindak_lanjut || null, status, id]
    );
    res.json({ success: true, message: 'Catatan rapat diperbarui' });
  })
);

app.delete(
  '/api/rapat/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM catatan_rapat WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Catatan rapat dihapus' });
  })
);

// =====================================================================
// MATERI AJAR & BANK SOAL (GURU BUAT -> ADMIN/OWNER REVIEW & CEK)
// =====================================================================
app.get(
  '/api/materi-soal',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'created_at', 'judul', 'jenjang'], 'id');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(judul LIKE ? OR mata_pelajaran LIKE ? OR pembuat_nama LIKE ? OR deskripsi LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (req.query.jenis) {
      where.push('jenis = ?');
      params.push(req.query.jenis);
    }
    if (req.query.jenjang) {
      where.push('jenjang = ?');
      params.push(req.query.jenjang);
    }
    if (req.query.status_review) {
      where.push('status_review = ?');
      params.push(req.query.status_review);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM materi_bank_soal WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM materi_bank_soal WHERE ${whereSql} ORDER BY FIELD(status_review, 'menunggu_review', 'revisi', 'disetujui'), created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/materi-soal',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const judul = sanitizeStr(req.body.judul, 160);
    const jenis = ['Materi Ajar', 'Bank Soal', 'Modul Latihan'].includes(req.body.jenis) ? req.body.jenis : 'Materi Ajar';
    const jenjang = sanitizeStr(req.body.jenjang, 50) || 'SD';
    const mata_pelajaran = sanitizeStr(req.body.mata_pelajaran, 100);
    const tingkat_kesulitan = ['Dasar', 'Menengah', 'Lanjut'].includes(req.body.tingkat_kesulitan) ? req.body.tingkat_kesulitan : 'Dasar';
    const deskripsi = sanitizeStr(req.body.deskripsi, 500);
    const konten_ringkas = String(req.body.konten_ringkas || '').trim();
    const file_url = req.file ? `/uploads/${req.file.filename}` : null;
    const guru_id = req.user.guru_id || null;
    const pembuat_nama = sanitizeStr(req.body.pembuat_nama, 120) || req.user.nama;
    const isStaffReviewer = ['owner', 'admin'].includes(req.user.role);
    const status_review = isStaffReviewer && req.body.status_review === 'disetujui' ? 'disetujui' : 'menunggu_review';
    const direview_oleh = status_review === 'disetujui' ? req.user.nama : null;

    if (!judul || !mata_pelajaran) {
      return res.status(400).json({ success: false, message: 'Judul dan mata pelajaran wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO materi_bank_soal
       (judul, jenis, jenjang, mata_pelajaran, tingkat_kesulitan, deskripsi, konten_ringkas, file_url, guru_id, pembuat_nama, status_review, direview_oleh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [judul, jenis, jenjang, mata_pelajaran, tingkat_kesulitan, deskripsi || null, konten_ringkas || null, file_url, guru_id, pembuat_nama, status_review, direview_oleh]
    );
    await writeLog(req.user.id, req.user.nama, 'TAMBAH_MATERI_SOAL', `Menambah ${jenis} (${jenjang}): ${judul}`);
    res.status(201).json({ success: true, message: 'Materi / Bank Soal berhasil disimpan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/materi-soal/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM materi_bank_soal WHERE id = ?', [id]);
    if (existing.length === 0) return res.status(404).json({ success: false, message: 'Materi tidak ditemukan' });

    const item = existing[0];
    if (req.user.role === 'guru' && item.guru_id && req.user.guru_id && item.guru_id !== req.user.guru_id) {
      return res.status(403).json({ success: false, message: 'Anda hanya dapat mengubah materi yang Anda buat' });
    }

    const judul = sanitizeStr(req.body.judul, 160) || item.judul;
    const jenis = ['Materi Ajar', 'Bank Soal', 'Modul Latihan'].includes(req.body.jenis) ? req.body.jenis : item.jenis;
    const jenjang = sanitizeStr(req.body.jenjang, 50) || item.jenjang;
    const mata_pelajaran = sanitizeStr(req.body.mata_pelajaran, 100) || item.mata_pelajaran;
    const tingkat_kesulitan = ['Dasar', 'Menengah', 'Lanjut'].includes(req.body.tingkat_kesulitan) ? req.body.tingkat_kesulitan : item.tingkat_kesulitan;
    const deskripsi = sanitizeStr(req.body.deskripsi, 500);
    const konten_ringkas = String(req.body.konten_ringkas || '').trim();
    const file_url = req.file ? `/uploads/${req.file.filename}` : item.file_url;
    const nextStatus = req.user.role === 'guru' ? 'menunggu_review' : item.status_review;

    await pool.query(
      `UPDATE materi_bank_soal
       SET judul = ?, jenis = ?, jenjang = ?, mata_pelajaran = ?, tingkat_kesulitan = ?, deskripsi = ?, konten_ringkas = ?, file_url = ?, status_review = ?
       WHERE id = ?`,
      [judul, jenis, jenjang, mata_pelajaran, tingkat_kesulitan, deskripsi || null, konten_ringkas || null, file_url, nextStatus, id]
    );
    res.json({ success: true, message: 'Materi / Bank Soal berhasil diperbarui' });
  })
);

app.put(
  '/api/materi-soal/:id/review',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const status_review = ['disetujui', 'revisi', 'menunggu_review'].includes(req.body.status_review)
      ? req.body.status_review
      : 'disetujui';
    const catatan_admin = sanitizeStr(req.body.catatan_admin, 500);

    await pool.query(
      `UPDATE materi_bank_soal SET status_review = ?, catatan_admin = ?, direview_oleh = ? WHERE id = ?`,
      [status_review, catatan_admin || null, req.user.nama, id]
    );
    res.json({ success: true, message: 'Hasil pengecekan admin berhasil disimpan' });
  })
);

app.delete(
  '/api/materi-soal/:id',
  authMiddleware,
  requireRole('owner', 'admin', 'guru'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (req.user.role === 'guru') {
      const [existing] = await pool.query('SELECT guru_id FROM materi_bank_soal WHERE id = ?', [id]);
      if (existing[0] && existing[0].guru_id && req.user.guru_id && existing[0].guru_id !== req.user.guru_id) {
        return res.status(403).json({ success: false, message: 'Hanya pembuat atau admin yang dapat menghapus materi ini' });
      }
    }
    await pool.query('DELETE FROM materi_bank_soal WHERE id = ?', [id]);
    res.json({ success: true, message: 'Materi / Bank Soal berhasil dihapus' });
  })
);

// =====================================================================
// PROGRAM TRIAL CLASS (SEMESTER 1 & 2 LIBUR SEKOLAH + GRAFIK TAHUNAN)
// =====================================================================
app.get(
  '/api/trial-class/stats',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (_req, res) => {
    const [yearlyRows] = await pool.query(
      `SELECT
         tahun,
         COUNT(*) AS total_peserta,
         SUM(CASE WHEN semester = 1 THEN 1 ELSE 0 END) AS semester_1,
         SUM(CASE WHEN semester = 2 THEN 1 ELSE 0 END) AS semester_2,
         SUM(CASE WHEN status_kehadiran = 'lanjut_daftar' THEN 1 ELSE 0 END) AS lanjut_daftar,
         SUM(CASE WHEN status_kehadiran IN ('hadir', 'lanjut_daftar') THEN 1 ELSE 0 END) AS total_hadir
       FROM trial_class
       GROUP BY tahun
       ORDER BY tahun ASC`
    );

    const [[summary]] = await pool.query(
      `SELECT
         COUNT(*) AS total_all,
         SUM(CASE WHEN semester = 1 THEN 1 ELSE 0 END) AS total_sem1,
         SUM(CASE WHEN semester = 2 THEN 1 ELSE 0 END) AS total_sem2,
         SUM(CASE WHEN status_kehadiran = 'lanjut_daftar' THEN 1 ELSE 0 END) AS total_konversi
       FROM trial_class`
    );

    res.json({
      success: true,
      data: {
        yearly: yearlyRows.map((r) => ({
          tahun: Number(r.tahun),
          total_peserta: Number(r.total_peserta),
          semester_1: Number(r.semester_1),
          semester_2: Number(r.semester_2),
          lanjut_daftar: Number(r.lanjut_daftar),
          total_hadir: Number(r.total_hadir),
        })),
        summary: {
          total_all: Number(summary?.total_all || 0),
          total_sem1: Number(summary?.total_sem1 || 0),
          total_sem2: Number(summary?.total_sem2 || 0),
          total_konversi: Number(summary?.total_konversi || 0),
        },
      },
    });
  })
);

app.get(
  '/api/trial-class',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'tanggal_pelaksanaan', 'tahun', 'nama_siswa'], 'tanggal_pelaksanaan');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(nama_siswa LIKE ? OR sekolah LIKE ? OR nama_ortu LIKE ? OR no_hp_ortu LIKE ? OR program_minat LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }
    if (req.query.semester) {
      where.push('semester = ?');
      params.push(Number(req.query.semester));
    }
    if (req.query.tahun) {
      where.push('tahun = ?');
      params.push(Number(req.query.tahun));
    }
    if (req.query.status_kehadiran) {
      where.push('status_kehadiran = ?');
      params.push(req.query.status_kehadiran);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM trial_class WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM trial_class WHERE ${whereSql} ORDER BY tanggal_pelaksanaan DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/trial-class',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const nama_siswa = sanitizeStr(req.body.nama_siswa, 120);
    const kelas_saat_ini = sanitizeStr(req.body.kelas_saat_ini, 50);
    const sekolah = sanitizeStr(req.body.sekolah, 120);
    const nama_ortu = sanitizeStr(req.body.nama_ortu, 120);
    const no_hp_ortu = sanitizeStr(req.body.no_hp_ortu, 25);
    const program_minat = sanitizeStr(req.body.program_minat, 100) || 'Baca Tulis AHE';
    const semester = Number(req.body.semester) === 2 ? 2 : 1;
    const tanggal_pelaksanaan = req.body.tanggal_pelaksanaan || new Date().toISOString().slice(0, 10);
    const tahun = Number(req.body.tahun) || new Date(`${tanggal_pelaksanaan}T00:00:00`).getFullYear();
    const jam_pelaksanaan = sanitizeStr(req.body.jam_pelaksanaan, 50) || '09:00 - 10:30';
    const status_kehadiran = ['terdaftar', 'hadir', 'tidak_hadir', 'lanjut_daftar'].includes(req.body.status_kehadiran)
      ? req.body.status_kehadiran
      : 'terdaftar';
    const catatan_testimoni_ortu = sanitizeStr(req.body.catatan_testimoni_ortu, 800);
    const rating_ortu = req.body.rating_ortu ? Math.min(5, Math.max(1, Number(req.body.rating_ortu))) : null;

    if (!nama_siswa || !kelas_saat_ini || !sekolah || !no_hp_ortu) {
      return res.status(400).json({ success: false, message: 'Nama siswa, kelas, sekolah, dan No HP wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO trial_class
       (nama_siswa, kelas_saat_ini, sekolah, nama_ortu, no_hp_ortu, program_minat, semester, tahun, tanggal_pelaksanaan, jam_pelaksanaan, status_kehadiran, catatan_testimoni_ortu, rating_ortu, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        nama_siswa,
        kelas_saat_ini,
        sekolah,
        nama_ortu || null,
        no_hp_ortu,
        program_minat,
        semester,
        tahun,
        tanggal_pelaksanaan,
        jam_pelaksanaan,
        status_kehadiran,
        catatan_testimoni_ortu || null,
        rating_ortu,
        req.user.id,
      ]
    );
    res.status(201).json({ success: true, message: 'Peserta Trial Class berhasil ditambahkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/trial-class/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nama_siswa = sanitizeStr(req.body.nama_siswa, 120);
    const kelas_saat_ini = sanitizeStr(req.body.kelas_saat_ini, 50);
    const sekolah = sanitizeStr(req.body.sekolah, 120);
    const nama_ortu = sanitizeStr(req.body.nama_ortu, 120);
    const no_hp_ortu = sanitizeStr(req.body.no_hp_ortu, 25);
    const program_minat = sanitizeStr(req.body.program_minat, 100) || 'Baca Tulis AHE';
    const semester = Number(req.body.semester) === 2 ? 2 : 1;
    const tanggal_pelaksanaan = req.body.tanggal_pelaksanaan || new Date().toISOString().slice(0, 10);
    const tahun = Number(req.body.tahun) || new Date(`${tanggal_pelaksanaan}T00:00:00`).getFullYear();
    const jam_pelaksanaan = sanitizeStr(req.body.jam_pelaksanaan, 50) || '09:00 - 10:30';
    const status_kehadiran = ['terdaftar', 'hadir', 'tidak_hadir', 'lanjut_daftar'].includes(req.body.status_kehadiran)
      ? req.body.status_kehadiran
      : 'terdaftar';
    const catatan_testimoni_ortu = sanitizeStr(req.body.catatan_testimoni_ortu, 800);
    const rating_ortu = req.body.rating_ortu ? Math.min(5, Math.max(1, Number(req.body.rating_ortu))) : null;

    await pool.query(
      `UPDATE trial_class SET
        nama_siswa = ?, kelas_saat_ini = ?, sekolah = ?, nama_ortu = ?, no_hp_ortu = ?, program_minat = ?,
        semester = ?, tahun = ?, tanggal_pelaksanaan = ?, jam_pelaksanaan = ?, status_kehadiran = ?,
        catatan_testimoni_ortu = ?, rating_ortu = ?
       WHERE id = ?`,
      [
        nama_siswa,
        kelas_saat_ini,
        sekolah,
        nama_ortu || null,
        no_hp_ortu,
        program_minat,
        semester,
        tahun,
        tanggal_pelaksanaan,
        jam_pelaksanaan,
        status_kehadiran,
        catatan_testimoni_ortu || null,
        rating_ortu,
        id,
      ]
    );
    res.json({ success: true, message: 'Data Trial Class diperbarui' });
  })
);

app.delete(
  '/api/trial-class/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM trial_class WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Data Trial Class dihapus' });
  })
);

// =====================================================================
// HALAMAN PROMOSI PUBLIK, FOTO KEGIATAN & FORMULIR PENDAFTARAN SISWA
// =====================================================================
function saveSignatureBase64ToFile(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const buf = Buffer.from(match[1], 'base64');
  if (buf.length < 8 || buf.length > 2 * 1024 * 1024) return null;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  const filename = `ttd-${Date.now()}-${Math.round(Math.random() * 1e6)}.png`;
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), buf);
  return `/uploads/${filename}`;
}

function parseProgramList(raw) {
  if (Array.isArray(raw)) return raw.map((x) => sanitizeStr(x, 80)).filter(Boolean);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((x) => sanitizeStr(x, 80)).filter(Boolean);
    } catch {
      return raw
        .split(',')
        .map((x) => sanitizeStr(x, 80))
        .filter(Boolean);
    }
  }
  return [];
}

// Public promo & pricing data (No Auth)
app.get(
  '/api/public/promo',
  asyncHandler(async (_req, res) => {
    const settings = await getSettingsMap();
    const [programs] = await pool.query(
      `SELECT id, kode, nama_program, kategori, jenjang, kapasitas_default, biaya_daftar, biaya_spp, skema_harga, deskripsi
       FROM program
       WHERE status = 'aktif'
       ORDER BY id ASC`
    );
    const [pakets] = await pool.query(
      `SELECT id, nama_paket, badge, jenjang, durasi_bulan, spp_normal_per_bulan, diskon_spp_persen,
              harga_spp_paket, biaya_pendaftaran_default, total_paket_baru, maks_cicilan,
              rencana_cicilan_default, keterangan
       FROM paket_spp
       WHERE status = 'aktif'
       ORDER BY durasi_bulan ASC, id ASC`
    );
    const [kegiatan] = await pool.query(
      `SELECT id, judul, kategori, deskripsi, foto, tanggal, urutan
       FROM foto_kegiatan
       WHERE status_tampil = 'aktif'
       ORDER BY urutan ASC, tanggal DESC, id DESC`
    );
    const [testimoni] = await pool.query(
      `SELECT id, nama_ortu, nama_siswa, program_jenjang, sumber, rating, isi_testimoni, tanggal
       FROM testimoni_ortu
       WHERE status_tampil = 'aktif'
       ORDER BY tanggal DESC, id DESC
       LIMIT 6`
    );

    res.json({
      success: true,
      data: {
        lembaga: {
          nama_lembaga: settings.nama_lembaga || 'Rumah Belajar Anak Hebat',
          alamat_lembaga: settings.alamat_lembaga || 'Jln. Raya Tugaran No. 54 Cipanas - Cianjur, Jawa Barat',
          no_hp_lembaga: settings.no_hp_lembaga || '6287821562185',
          tagline_lembaga: settings.tagline_lembaga || 'Belajar Nyaman, Ceria, dan Terarah dari TK hingga SMA',
          tentang_lembaga:
            settings.tentang_lembaga ||
            'Rumah Belajar Anak Hebat (AHE) menghadirkan pendampingan belajar dengan kelas kecil agar setiap anak mendapat perhatian optimal, laporan harian, serta rapor perkembangan bulanan.',
          jam_operasional: settings.jam_operasional || 'Senin - Sabtu, 08.00 - 17.30 WIB',
          keunggulan_lembaga:
            settings.keunggulan_lembaga ||
            'Kelas kecil maks 5 siswa (Baca) & 8 siswa (Bimbel)|Metode AHE menyenangkan & mudah dipahami anak|Monitor belajar harian & rapor perkembangan bulanan|Pilihan paket hemat 1, 3, 6, hingga 12 bulan',
        },
        program: programs,
        paket_spp: pakets,
        foto_kegiatan: kegiatan,
        testimoni,
      },
    });
  })
);

// Public submit Formulir Pendaftaran Siswa (No Auth)
app.post(
  '/api/public/pendaftaran',
  asyncHandler(async (req, res) => {
    const nama_siswa = sanitizeStr(req.body.nama_siswa, 120);
    const nama_panggilan = sanitizeStr(req.body.nama_panggilan, 60);
    const tempat_lahir = sanitizeStr(req.body.tempat_lahir, 100);
    const tanggal_lahir = req.body.tanggal_lahir || null;
    const jenis_kelamin = req.body.jenis_kelamin === 'P' ? 'P' : 'L';
    const alamat = sanitizeStr(req.body.alamat, 500);
    const sekolah_asal = sanitizeStr(req.body.sekolah_asal, 120);
    const kelas_sekolah = sanitizeStr(req.body.kelas_sekolah, 40);
    const anak_ke = sanitizeStr(req.body.anak_ke, 20);

    const nama_ayah = sanitizeStr(req.body.nama_ayah, 120);
    const nama_ibu = sanitizeStr(req.body.nama_ibu, 120);
    const no_hp_ortu = sanitizeStr(req.body.no_hp_ortu, 25);
    const pekerjaan_ortu = sanitizeStr(req.body.pekerjaan_ortu, 120);

    const programList = parseProgramList(req.body.program_diikuti);
    const frekuensi_pertemuan = sanitizeStr(req.body.frekuensi_pertemuan, 40);
    const hari_jadwal = sanitizeStr(req.body.hari_jadwal, 200);
    const tanggal_mulai = req.body.tanggal_mulai || null;
    const paket_pembayaran = sanitizeStr(req.body.paket_pembayaran, 60) || '1 Bulan';
    const paket_spp_id = req.body.paket_spp_id ? Number(req.body.paket_spp_id) : null;

    const pernah_les = req.body.pernah_les === 'Ya' ? 'Ya' : 'Tidak';
    const keterangan_les = sanitizeStr(req.body.keterangan_les, 255);
    const sumber_info = sanitizeStr(req.body.sumber_info, 100);

    const setuju_tata_tertib = req.body.setuju_tata_tertib === true || req.body.setuju_tata_tertib === 1 || req.body.setuju_tata_tertib === 'true';
    const nama_penandatangan = sanitizeStr(req.body.nama_penandatangan, 120);
    const tanggal_ttd = req.body.tanggal_ttd || new Date().toISOString().slice(0, 10);

    if (!nama_siswa) {
      return res.status(400).json({ success: false, message: 'Nama lengkap siswa wajib diisi' });
    }
    if (!no_hp_ortu) {
      return res.status(400).json({ success: false, message: 'No. telepon/WhatsApp orang tua wajib diisi' });
    }
    if (!nama_ayah && !nama_ibu) {
      return res.status(400).json({ success: false, message: 'Minimal isi nama ayah atau nama ibu' });
    }
    if (programList.length === 0) {
      return res.status(400).json({ success: false, message: 'Pilih minimal 1 program yang akan diikuti' });
    }
    if (!setuju_tata_tertib || !nama_penandatangan) {
      return res.status(400).json({ success: false, message: 'Pernyataan persetujuan dan nama orang tua/wali wajib dilengkapi' });
    }

    let tanda_tangan = null;
    if (req.body.tanda_tangan) {
      tanda_tangan = saveSignatureBase64ToFile(req.body.tanda_tangan);
      if (!tanda_tangan) {
        return res.status(400).json({ success: false, message: 'Format tanda tangan tidak valid' });
      }
    } else {
      return res.status(400).json({ success: false, message: 'Tanda tangan orang tua/wali wajib diisi' });
    }

    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [[seq]] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM pendaftaran_siswa');
    const no_pendaftaran = `REG-${ym}-${String(seq.nextId).padStart(3, '0')}`;

    const [result] = await pool.query(
      `INSERT INTO pendaftaran_siswa
       (no_pendaftaran, nama_siswa, nama_panggilan, tempat_lahir, tanggal_lahir, jenis_kelamin, alamat, sekolah_asal, kelas_sekolah, anak_ke,
        nama_ayah, nama_ibu, no_hp_ortu, pekerjaan_ortu, program_diikuti, frekuensi_pertemuan, hari_jadwal, tanggal_mulai, paket_pembayaran, paket_spp_id,
        pernah_les, keterangan_les, sumber_info, setuju_tata_tertib, nama_penandatangan, tanda_tangan, tanggal_ttd, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'baru')`,
      [
        no_pendaftaran,
        nama_siswa,
        nama_panggilan || null,
        tempat_lahir || null,
        tanggal_lahir,
        jenis_kelamin,
        alamat || null,
        sekolah_asal || null,
        kelas_sekolah || null,
        anak_ke || null,
        nama_ayah || null,
        nama_ibu || null,
        no_hp_ortu,
        pekerjaan_ortu || null,
        JSON.stringify(programList),
        frekuensi_pertemuan || null,
        hari_jadwal || null,
        tanggal_mulai,
        paket_pembayaran,
        paket_spp_id,
        pernah_les,
        keterangan_les || null,
        sumber_info || null,
        1,
        nama_penandatangan,
        tanda_tangan,
        tanggal_ttd,
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Formulir pendaftaran berhasil dikirim! Admin kami akan segera menghubungi Ayah/Bunda.',
      data: {
        id: result.insertId,
        no_pendaftaran,
        nama_siswa,
        program_diikuti: programList,
        frekuensi_pertemuan,
        paket_pembayaran,
        tanggal_mulai,
        nama_penandatangan,
        tanda_tangan,
        tanggal_ttd,
      },
    });
  })
);

// Admin: Foto Kegiatan CRUD
app.get(
  '/api/foto-kegiatan',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'urutan', 'tanggal', 'judul'], 'urutan');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(judul LIKE ? OR kategori LIKE ? OR deskripsi LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (req.query.kategori) {
      where.push('kategori = ?');
      params.push(req.query.kategori);
    }
    if (req.query.status_tampil) {
      where.push('status_tampil = ?');
      params.push(req.query.status_tampil);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM foto_kegiatan WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM foto_kegiatan WHERE ${whereSql} ORDER BY urutan ASC, tanggal DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, countRow.total, page, limit);
  })
);

app.post(
  '/api/foto-kegiatan',
  authMiddleware,
  requireRole('owner', 'admin'),
  upload.single('foto'),
  asyncHandler(async (req, res) => {
    const judul = sanitizeStr(req.body.judul, 160);
    const kategori = sanitizeStr(req.body.kategori, 80) || 'Kegiatan Belajar';
    const deskripsi = sanitizeStr(req.body.deskripsi, 800);
    const tanggal = req.body.tanggal || new Date().toISOString().slice(0, 10);
    const urutan = Math.max(1, Number(req.body.urutan) || 1);
    const status_tampil = req.body.status_tampil === 'arsip' ? 'arsip' : 'aktif';
    const foto = req.file ? `/uploads/${req.file.filename}` : null;

    if (!judul || !foto) {
      return res.status(400).json({ success: false, message: 'Judul dan foto kegiatan wajib diisi' });
    }

    const [result] = await pool.query(
      `INSERT INTO foto_kegiatan (judul, kategori, deskripsi, foto, tanggal, urutan, status_tampil, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [judul, kategori, deskripsi || null, foto, tanggal, urutan, status_tampil, req.user.id]
    );
    await writeLog(req.user, 'TAMBAH_FOTO_KEGIATAN', `Menambahkan foto kegiatan: ${judul}`);
    res.status(201).json({ success: true, message: 'Foto kegiatan berhasil ditambahkan', data: { id: result.insertId } });
  })
);

app.put(
  '/api/foto-kegiatan/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  upload.single('foto'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM foto_kegiatan WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Foto kegiatan tidak ditemukan' });
    }

    const judul = sanitizeStr(req.body.judul, 160) || existing[0].judul;
    const kategori = sanitizeStr(req.body.kategori, 80) || existing[0].kategori;
    const deskripsi = sanitizeStr(req.body.deskripsi, 800);
    const tanggal = req.body.tanggal || existing[0].tanggal;
    const urutan = Math.max(1, Number(req.body.urutan) || existing[0].urutan);
    const status_tampil = req.body.status_tampil === 'arsip' ? 'arsip' : 'aktif';
    const foto = req.file ? `/uploads/${req.file.filename}` : existing[0].foto;

    await pool.query(
      `UPDATE foto_kegiatan
       SET judul = ?, kategori = ?, deskripsi = ?, foto = ?, tanggal = ?, urutan = ?, status_tampil = ?
       WHERE id = ?`,
      [judul, kategori, deskripsi || null, foto, tanggal, urutan, status_tampil, id]
    );
    res.json({ success: true, message: 'Foto kegiatan berhasil diperbarui' });
  })
);

app.delete(
  '/api/foto-kegiatan/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM foto_kegiatan WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Foto kegiatan berhasil dihapus' });
  })
);

// Admin: Pendaftaran Siswa Baru (PSB) Management
app.get(
  '/api/pendaftaran',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const { page, limit, offset, search } = parsePagination(req.query, ['id', 'created_at', 'nama_siswa', 'status'], 'id');
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push(
        '(ps.no_pendaftaran LIKE ? OR ps.nama_siswa LIKE ? OR ps.nama_ayah LIKE ? OR ps.nama_ibu LIKE ? OR ps.no_hp_ortu LIKE ? OR ps.sekolah_asal LIKE ?)'
      );
      const like = `%${search}%`;
      params.push(like, like, like, like, like, like);
    }
    if (req.query.status) {
      where.push('ps.status = ?');
      params.push(req.query.status);
    }
    if (req.query.paket_pembayaran) {
      where.push('ps.paket_pembayaran = ?');
      params.push(req.query.paket_pembayaran);
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM pendaftaran_siswa ps WHERE ${whereSql}`, params);
    const [rows] = await pool.query(
      `SELECT ps.*, pk.nama_paket AS master_paket_nama, s.nis AS siswa_nis
       FROM pendaftaran_siswa ps
       LEFT JOIN paket_spp pk ON pk.id = ps.paket_spp_id
       LEFT JOIN siswa s ON s.id = ps.siswa_id
       WHERE ${whereSql}
       ORDER BY ps.created_at DESC, ps.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const [[summary]] = await pool.query(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'baru' THEN 1 ELSE 0 END) AS baru,
         SUM(CASE WHEN status = 'dihubungi' THEN 1 ELSE 0 END) AS dihubungi,
         SUM(CASE WHEN status = 'diterima' THEN 1 ELSE 0 END) AS diterima,
         SUM(CASE WHEN status = 'ditolak' THEN 1 ELSE 0 END) AS ditolak
       FROM pendaftaran_siswa`
    );

    const parsed = rows.map((r) => ({
      ...r,
      program_diikuti_list: parseProgramList(r.program_diikuti),
    }));

    sendPaginated(res, parsed, countRow.total, page, limit, { summary });
  })
);

app.put(
  '/api/pendaftaran/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM pendaftaran_siswa WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Data pendaftaran tidak ditemukan' });
    }

    const status = ['baru', 'dihubungi', 'diterima', 'ditolak'].includes(req.body.status) ? req.body.status : existing[0].status;
    const catatan_admin = req.body.catatan_admin !== undefined ? sanitizeStr(req.body.catatan_admin, 500) : existing[0].catatan_admin;

    await pool.query('UPDATE pendaftaran_siswa SET status = ?, catatan_admin = ? WHERE id = ?', [
      status,
      catatan_admin || null,
      id,
    ]);
    await writeLog(req.user, 'UPDATE_PENDAFTARAN', `Memperbarui status pendaftaran ${existing[0].no_pendaftaran} menjadi ${status}`);
    res.json({ success: true, message: 'Status pendaftaran berhasil diperbarui' });
  })
);

app.post(
  '/api/pendaftaran/:id/terima',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [rows] = await pool.query('SELECT * FROM pendaftaran_siswa WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data pendaftaran tidak ditemukan' });
    }
    const p = rows[0];
    if (p.siswa_id) {
      return res.status(400).json({ success: false, message: 'Pendaftar ini sudah dikonversi menjadi siswa aktif' });
    }

    const program_id = Number(req.body.program_id);
    const kelas_id = req.body.kelas_id ? Number(req.body.kelas_id) : null;
    const paket_id = req.body.paket_id ? Number(req.body.paket_id) : null;
    const tanggal_mulai = req.body.tanggal_mulai || p.tanggal_mulai || new Date().toISOString().slice(0, 10);

    if (!program_id) {
      return res.status(400).json({ success: false, message: 'Program utama siswa wajib dipilih' });
    }

    const [progRows] = await pool.query('SELECT biaya_spp FROM program WHERE id = ?', [program_id]);
    if (progRows.length === 0) {
      return res.status(400).json({ success: false, message: 'Program tidak ditemukan' });
    }
    const spp_nominal = Number(req.body.spp_nominal) || Number(progRows[0].biaya_spp);

    let kelasInfo = null;
    if (kelas_id) {
      const [[kRow]] = await pool.query(
        `SELECT k.*, COUNT(js.id) AS terisi
         FROM kelas k
         LEFT JOIN jadwal_siswa js ON js.kelas_id = k.id AND js.status = 'aktif'
         WHERE k.id = ?
         GROUP BY k.id`,
        [kelas_id]
      );
      if (!kRow) {
        return res.status(400).json({ success: false, message: 'Kelas tidak ditemukan' });
      }
      if (Number(kRow.terisi) >= Number(kRow.kapasitas_maksimal)) {
        return res.status(400).json({
          success: false,
          message: `Kelas ${kRow.nama_kelas} sudah penuh (${kRow.terisi}/${kRow.kapasitas_maksimal})`,
        });
      }
      kelasInfo = kRow;
    }

    const [[seq]] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM siswa');
    const nis = `AHE-${new Date().getFullYear()}-${String(seq.nextId).padStart(3, '0')}`;
    const nama_ortu = p.nama_ibu || p.nama_ayah || p.nama_penandatangan;
    const dayFromStart = normalizeDueDay(String(tanggal_mulai).split('-')[2], 10);
    const paket_durasi_bulan = req.body.paket_durasi_bulan
      ? normalizePaketDurasi(req.body.paket_durasi_bulan, 1)
      : parsePaketDurasiFromLabel(p.paket_pembayaran);
    const tanggal_jatuh_tempo_berikutnya =
      paket_durasi_bulan > 1 ? computeNextDueDateSql(tanggal_mulai, paket_durasi_bulan, dayFromStart) : null;

    const [insertSiswa] = await pool.query(
      `INSERT INTO siswa
       (nis, nama_siswa, nama_panggilan, tempat_lahir, tanggal_lahir, jenis_kelamin, program_id, kelas_id,
        nama_ortu, nama_ayah, nama_ibu, no_hp_ortu, pekerjaan_ortu, pernah_les, sumber_info, alamat, sekolah_asal, kelas_sekolah, anak_ke,
        tanggal_mulai, tanggal_jatuh_tempo, spp_nominal, paket_durasi_bulan, tanggal_jatuh_tempo_berikutnya, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aktif')`,
      [
        nis,
        p.nama_siswa,
        p.nama_panggilan,
        p.tempat_lahir,
        p.tanggal_lahir,
        p.jenis_kelamin,
        program_id,
        kelas_id,
        nama_ortu,
        p.nama_ayah,
        p.nama_ibu,
        p.no_hp_ortu,
        p.pekerjaan_ortu,
        p.pernah_les,
        p.sumber_info,
        p.alamat,
        p.sekolah_asal,
        p.kelas_sekolah,
        p.anak_ke,
        tanggal_mulai,
        dayFromStart,
        spp_nominal,
        paket_durasi_bulan,
        tanggal_jatuh_tempo_berikutnya,
      ]
    );
    const siswaId = insertSiswa.insertId;

    if (kelasInfo) {
      await pool.query(
        'INSERT IGNORE INTO jadwal_siswa (siswa_id, kelas_id, hari, jam_mulai, jam_selesai, status) VALUES (?, ?, ?, ?, ?, ?)',
        [siswaId, kelasInfo.id, kelasInfo.hari, kelasInfo.jam_mulai, kelasInfo.jam_selesai, 'aktif']
      );
    }

    if (paket_id) {
      const [pkRows] = await pool.query('SELECT * FROM paket_spp WHERE id = ?', [paket_id]);
      if (pkRows[0]) {
        const pkt = pkRows[0];
        const startD = new Date(tanggal_mulai);
        const endD = new Date(startD);
        endD.setMonth(endD.getMonth() + Number(pkt.durasi_bulan));
        endD.setDate(endD.getDate() - 1);
        const tanggal_selesai = endD.toISOString().slice(0, 10);
        const biaya_pendaftaran = Number(pkt.biaya_pendaftaran_default);
        const harga_spp_paket = Number(pkt.harga_spp_paket);
        const total_tagihan = harga_spp_paket + biaya_pendaftaran;

        await pool.query(
          `INSERT INTO langganan_paket_siswa
           (siswa_id, paket_id, nama_paket, durasi_bulan, tanggal_mulai, tanggal_selesai, termasuk_pendaftaran, biaya_pendaftaran, harga_spp_paket, total_tagihan, total_terbayar, sisa_tagihan, maks_cicilan, cicilan_ke_terakhir, rencana_cicilan, status, catatan)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 0, ?, ?, 0, ?, 'aktif_cicilan', ?)`,
          [
            siswaId,
            paket_id,
            pkt.nama_paket,
            pkt.durasi_bulan,
            tanggal_mulai,
            tanggal_selesai,
            biaya_pendaftaran,
            harga_spp_paket,
            total_tagihan,
            total_tagihan,
            pkt.maks_cicilan,
            pkt.rencana_cicilan_default || null,
            `Pendaftaran online ${p.no_pendaftaran}`,
          ]
        );
      }
    }

    await pool.query(
      "UPDATE pendaftaran_siswa SET status = 'diterima', siswa_id = ?, catatan_admin = COALESCE(?, catatan_admin) WHERE id = ?",
      [siswaId, sanitizeStr(req.body.catatan_admin, 500) || null, id]
    );
    await writeLog(req.user, 'TERIMA_PENDAFTARAN', `Menerima pendaftaran ${p.no_pendaftaran} (${p.nama_siswa}) menjadi siswa ${nis}`);

    res.json({
      success: true,
      message: `${p.nama_siswa} berhasil diterima sebagai siswa aktif (${nis})`,
      data: { siswa_id: siswaId, nis },
    });
  })
);

app.delete(
  '/api/pendaftaran/:id',
  authMiddleware,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    await pool.query('DELETE FROM pendaftaran_siswa WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Data pendaftaran berhasil dihapus' });
  })
);

// =====================================================================
// GLOBAL ERROR HANDLER
// =====================================================================
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, message: 'Data duplikat terdeteksi (kode/username sudah ada)' });
  }
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Terjadi kesalahan pada server',
  });
});

app.listen(PORT, () => {
  ensureSchemaUpToDate();
  console.log(`Rumah Belajar Anak Hebat API berjalan di http://localhost:${PORT}`);
});
