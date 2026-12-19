-- Database: bimbel_anak_hebat
-- Rumah Belajar Anak Hebat (AHE) - Sistem Manajemen Bimbel

CREATE DATABASE IF NOT EXISTS `bimbel_anak_hebat`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `bimbel_anak_hebat`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `pendaftaran_siswa`;
DROP TABLE IF EXISTS `foto_kegiatan`;
DROP TABLE IF EXISTS `jadwal_pengganti`;
DROP TABLE IF EXISTS `trial_class`;
DROP TABLE IF EXISTS `materi_bank_soal`;
DROP TABLE IF EXISTS `catatan_rapat`;
DROP TABLE IF EXISTS `testimoni_ortu`;
DROP TABLE IF EXISTS `prestasi_siswa`;
DROP TABLE IF EXISTS `sop_dokumen`;
DROP TABLE IF EXISTS `log_aktivitas`;
DROP TABLE IF EXISTS `pengaturan_sistem`;
DROP TABLE IF EXISTS `transaksi_modul`;
DROP TABLE IF EXISTS `modul`;
DROP TABLE IF EXISTS `aset_modal`;
DROP TABLE IF EXISTS `target_bulanan`;
DROP TABLE IF EXISTS `register_gaji`;
DROP TABLE IF EXISTS `komponen_gaji`;
DROP TABLE IF EXISTS `pengeluaran_unit`;
DROP TABLE IF EXISTS `pembayaran`;
DROP TABLE IF EXISTS `langganan_paket_siswa`;
DROP TABLE IF EXISTS `paket_spp`;
DROP TABLE IF EXISTS `laporan_perkembangan`;
DROP TABLE IF EXISTS `kriteria_perkembangan`;
DROP TABLE IF EXISTS `absensi_siswa`;
DROP TABLE IF EXISTS `monitor_harian`;
DROP TABLE IF EXISTS `hari_libur`;
DROP TABLE IF EXISTS `pengajuan_izin`;
DROP TABLE IF EXISTS `absensi_guru`;
DROP TABLE IF EXISTS `jadwal_siswa`;
DROP TABLE IF EXISTS `siswa`;
DROP TABLE IF EXISTS `kelas`;
DROP TABLE IF EXISTS `program`;
DROP TABLE IF EXISTS `kategori_belajar`;
DROP TABLE IF EXISTS `karyawan_guru`;
DROP TABLE IF EXISTS `users`;

SET FOREIGN_KEY_CHECKS = 1;

-- 1. Tabel Users (Owner, Admin, Guru, Ortu)
CREATE TABLE `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama` VARCHAR(120) NOT NULL,
  `username` VARCHAR(60) NOT NULL UNIQUE,
  `email` VARCHAR(120) NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('owner', 'admin', 'guru', 'ortu') NOT NULL DEFAULT 'ortu',
  `no_hp` VARCHAR(25) NULL,
  `foto` VARCHAR(255) NULL,
  `status` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel Karyawan / Guru
CREATE TABLE `karyawan_guru` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NULL,
  `nip` VARCHAR(40) NOT NULL UNIQUE,
  `nama` VARCHAR(120) NOT NULL,
  `jabatan` VARCHAR(80) NOT NULL DEFAULT 'Guru Pengajar',
  `no_hp` VARCHAR(25) NULL,
  `alamat` TEXT NULL,
  `skema_gaji` ENUM('harian', 'per_pertemuan') NOT NULL DEFAULT 'per_pertemuan',
  `tarif_gaji` DECIMAL(12,2) NOT NULL DEFAULT 35000.00,
  `pendapatan_tambahan` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `keterangan_tambahan` VARCHAR(255) NULL,
  `tanggal_gabung` DATE NULL,
  `status` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2b. Tabel Master Kategori Program & Kelas
CREATE TABLE `kategori_belajar` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode` VARCHAR(60) NOT NULL UNIQUE,
  `nama` VARCHAR(100) NOT NULL,
  `jenis` ENUM('semua', 'program', 'kelas') NOT NULL DEFAULT 'semua',
  `kapasitas_default` INT NOT NULL DEFAULT 5,
  `keterangan` VARCHAR(255) NULL,
  `status` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel Program / Mata Pelajaran & Master Biaya
CREATE TABLE `program` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode` VARCHAR(30) NOT NULL UNIQUE,
  `nama_program` VARCHAR(120) NOT NULL,
  `kategori` VARCHAR(80) NOT NULL DEFAULT 'baca',
  `jenjang` VARCHAR(50) NOT NULL DEFAULT 'TK-SD',
  `kapasitas_default` INT NOT NULL DEFAULT 5,
  `biaya_daftar` DECIMAL(12,2) NOT NULL DEFAULT 150000.00,
  `biaya_spp` DECIMAL(12,2) NOT NULL DEFAULT 250000.00,
  `skema_harga` LONGTEXT NULL,
  `deskripsi` TEXT NULL,
  `status` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel Kelas
CREATE TABLE `kelas` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama_kelas` VARCHAR(100) NOT NULL,
  `program_id` INT NOT NULL,
  `guru_id` INT NULL,
  `kategori` VARCHAR(80) NOT NULL DEFAULT 'baca',
  `kapasitas_maksimal` INT NOT NULL DEFAULT 5,
  `hari` VARCHAR(80) NOT NULL,
  `jam_mulai` TIME NOT NULL,
  `jam_selesai` TIME NOT NULL,
  `ruangan` VARCHAR(50) NULL DEFAULT 'Ruang A',
  `status` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`program_id`) REFERENCES `program`(`id`) ON DELETE RESTRICT,
  FOREIGN KEY (`guru_id`) REFERENCES `karyawan_guru`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabel Siswa
CREATE TABLE `siswa` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nis` VARCHAR(40) NOT NULL UNIQUE,
  `nama_siswa` VARCHAR(120) NOT NULL,
  `nama_panggilan` VARCHAR(60) NULL,
  `tempat_lahir` VARCHAR(100) NULL,
  `tanggal_lahir` DATE NULL,
  `jenis_kelamin` ENUM('L', 'P') NOT NULL DEFAULT 'L',
  `program_id` INT NOT NULL,
  `kelas_id` INT NULL,
  `ortu_user_id` INT NULL,
  `nama_ortu` VARCHAR(120) NOT NULL,
  `nama_ayah` VARCHAR(120) NULL,
  `nama_ibu` VARCHAR(120) NULL,
  `no_hp_ortu` VARCHAR(25) NOT NULL,
  `pekerjaan_ortu` VARCHAR(120) NULL,
  `pernah_les` ENUM('Ya', 'Tidak') NULL,
  `sumber_info` VARCHAR(100) NULL,
  `alamat` TEXT NULL,
  `sekolah_asal` VARCHAR(120) NULL,
  `kelas_sekolah` VARCHAR(40) NULL,
  `anak_ke` VARCHAR(20) NULL,
  `tanggal_mulai` DATE NOT NULL,
  `tanggal_jatuh_tempo` TINYINT NOT NULL DEFAULT 10,
  `spp_nominal` DECIMAL(12,2) NOT NULL DEFAULT 250000.00,
  `paket_durasi_bulan` TINYINT NOT NULL DEFAULT 1,
  `tanggal_jatuh_tempo_berikutnya` DATE NULL,
  `foto` VARCHAR(255) NULL,
  `status` ENUM('aktif', 'nonaktif', 'cuti', 'lulus') NOT NULL DEFAULT 'aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`program_id`) REFERENCES `program`(`id`) ON DELETE RESTRICT,
  FOREIGN KEY (`kelas_id`) REFERENCES `kelas`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`ortu_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabel Jadwal Siswa
CREATE TABLE `jadwal_siswa` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `siswa_id` INT NOT NULL,
  `kelas_id` INT NOT NULL,
  `hari` VARCHAR(50) NOT NULL,
  `jam_mulai` TIME NOT NULL,
  `jam_selesai` TIME NOT NULL,
  `status` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_siswa_kelas` (`siswa_id`, `kelas_id`),
  FOREIGN KEY (`siswa_id`) REFERENCES `siswa`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`kelas_id`) REFERENCES `kelas`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tabel Absensi & Kedisiplinan Guru (GPS Radius Real-Time)
CREATE TABLE `absensi_guru` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `guru_id` INT NOT NULL,
  `tanggal` DATE NOT NULL,
  `jam_datang` DATETIME NULL,
  `lat_datang` DECIMAL(10,7) NULL,
  `lng_datang` DECIMAL(10,7) NULL,
  `jarak_datang_meter` INT NULL,
  `jam_pulang` DATETIME NULL,
  `lat_pulang` DECIMAL(10,7) NULL,
  `lng_pulang` DECIMAL(10,7) NULL,
  `jarak_pulang_meter` INT NULL,
  `status_kehadiran` ENUM('hadir', 'izin', 'sakit', 'alfa') NOT NULL DEFAULT 'hadir',
  `status_kedisiplinan` ENUM('tepat_waktu', 'terlambat') NOT NULL DEFAULT 'tepat_waktu',
  `menit_terlambat` INT NOT NULL DEFAULT 0,
  `status_pulang` ENUM('pulang_awal', 'tepat_waktu', 'melebihi_jadwal') NULL DEFAULT NULL,
  `menit_selisih_pulang` INT NOT NULL DEFAULT 0,
  `catatan` TEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_guru_tanggal` (`guru_id`, `tanggal`),
  FOREIGN KEY (`guru_id`) REFERENCES `karyawan_guru`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Tabel Pengajuan Izin Guru
CREATE TABLE `pengajuan_izin` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `guru_id` INT NOT NULL,
  `tanggal_mulai` DATE NOT NULL,
  `tanggal_selesai` DATE NOT NULL,
  `jenis` ENUM('izin', 'sakit', 'cuti') NOT NULL DEFAULT 'izin',
  `alasan` TEXT NOT NULL,
  `status` ENUM('pending', 'disetujui', 'ditolak') NOT NULL DEFAULT 'pending',
  `disetujui_oleh` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`guru_id`) REFERENCES `karyawan_guru`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Tabel Hari Libur
CREATE TABLE `hari_libur` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `tanggal` DATE NOT NULL UNIQUE,
  `keterangan` VARCHAR(200) NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Tabel Monitor Harian (Sesi Mengajar & Materi Hari Ini)
CREATE TABLE `monitor_harian` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `tanggal` DATE NOT NULL,
  `kelas_id` INT NOT NULL,
  `guru_id` INT NOT NULL,
  `materi_hari_ini` VARCHAR(255) NOT NULL,
  `catatan_kelas` TEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`kelas_id`) REFERENCES `kelas`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`guru_id`) REFERENCES `karyawan_guru`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Tabel Absensi Siswa per Sesi Monitor Harian
CREATE TABLE `absensi_siswa` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `monitor_id` INT NOT NULL,
  `siswa_id` INT NOT NULL,
  `tanggal` DATE NOT NULL,
  `status` ENUM('hadir', 'izin', 'sakit', 'alfa') NOT NULL DEFAULT 'hadir',
  `jam_datang` TIME NULL,
  `jam_pulang` TIME NULL,
  `durasi_target_menit` SMALLINT NOT NULL DEFAULT 60,
  `durasi_aktual_menit` SMALLINT NULL,
  `status_durasi` ENUM('ontime', 'kekurangan', 'kelebihan') NULL,
  `selisih_menit` SMALLINT NULL,
  `materi_individu` VARCHAR(255) NULL,
  `catatan_guru` TEXT NULL,
  UNIQUE KEY `uniq_monitor_siswa` (`monitor_id`, `siswa_id`),
  FOREIGN KEY (`monitor_id`) REFERENCES `monitor_harian`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`siswa_id`) REFERENCES `siswa`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12a. Tabel Kriteria Penilaian Perkembangan per Program
CREATE TABLE `kriteria_perkembangan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `program_id` INT NOT NULL,
  `nama_kriteria` VARCHAR(120) NOT NULL,
  `urutan` INT NOT NULL DEFAULT 1,
  `status` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`program_id`) REFERENCES `program`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Tabel Laporan Perkembangan Siswa (Monthly Report)
CREATE TABLE `laporan_perkembangan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `siswa_id` INT NOT NULL,
  `guru_id` INT NOT NULL,
  `bulan` TINYINT NOT NULL,
  `tahun` SMALLINT NOT NULL,
  `capaian_level` VARCHAR(150) NOT NULL,
  `nilai_membaca` TINYINT NOT NULL DEFAULT 4,
  `nilai_pemahaman` TINYINT NOT NULL DEFAULT 4,
  `nilai_konsentrasi` TINYINT NOT NULL DEFAULT 4,
  `nilai_kemandirian` TINYINT NOT NULL DEFAULT 4,
  `nilai_sikap` TINYINT NOT NULL DEFAULT 5,
  `detail_nilai` LONGTEXT NULL,
  `catatan_perkembangan` TEXT NOT NULL,
  `rekomendasi_ortu` TEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_report_bulan` (`siswa_id`, `bulan`, `tahun`),
  FOREIGN KEY (`siswa_id`) REFERENCES `siswa`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`guru_id`) REFERENCES `karyawan_guru`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13a. Tabel Master Paket SPP & Cicilan
CREATE TABLE `paket_spp` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama_paket` VARCHAR(100) NOT NULL,
  `badge` VARCHAR(60) NULL,
  `jenjang` VARCHAR(50) NOT NULL DEFAULT 'TK-SD',
  `durasi_bulan` INT NOT NULL DEFAULT 1,
  `spp_normal_per_bulan` DECIMAL(12,2) NOT NULL DEFAULT 150000.00,
  `diskon_spp_persen` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `harga_spp_paket` DECIMAL(12,2) NOT NULL DEFAULT 150000.00,
  `biaya_pendaftaran_default` DECIMAL(12,2) NOT NULL DEFAULT 150000.00,
  `total_paket_baru` DECIMAL(12,2) NOT NULL DEFAULT 300000.00,
  `maks_cicilan` INT NOT NULL DEFAULT 1,
  `rencana_cicilan_default` VARCHAR(255) NULL,
  `keterangan` TEXT NULL,
  `status` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13b. Tabel Langganan Paket SPP & Cicilan Siswa
CREATE TABLE `langganan_paket_siswa` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `siswa_id` INT NOT NULL,
  `paket_id` INT NOT NULL,
  `nama_paket` VARCHAR(100) NOT NULL,
  `durasi_bulan` INT NOT NULL DEFAULT 1,
  `tanggal_mulai` DATE NOT NULL,
  `tanggal_selesai` DATE NOT NULL,
  `termasuk_pendaftaran` TINYINT(1) NOT NULL DEFAULT 1,
  `biaya_pendaftaran` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `harga_spp_paket` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total_tagihan` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total_terbayar` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `sisa_tagihan` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `maks_cicilan` INT NOT NULL DEFAULT 1,
  `cicilan_ke_terakhir` INT NOT NULL DEFAULT 0,
  `rencana_cicilan` VARCHAR(255) NULL,
  `status` ENUM('aktif_cicilan', 'lunas', 'dibatalkan') NOT NULL DEFAULT 'aktif_cicilan',
  `catatan` TEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`siswa_id`) REFERENCES `siswa`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`paket_id`) REFERENCES `paket_spp`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Tabel Pembayaran (SPP, Pendaftaran, Modul, Cicilan Paket, Kuitansi Digital)
CREATE TABLE `pembayaran` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `no_kuitansi` VARCHAR(50) NOT NULL UNIQUE,
  `siswa_id` INT NOT NULL,
  `langganan_paket_id` INT NULL,
  `cicilan_ke` INT NULL,
  `jenis_pembayaran` ENUM('spp', 'paket_spp', 'pendaftaran', 'modul', 'lainnya') NOT NULL DEFAULT 'spp',
  `bulan` TINYINT NULL,
  `tahun` SMALLINT NULL,
  `nominal` DECIMAL(12,2) NOT NULL,
  `metode` ENUM('tunai', 'transfer', 'qris') NOT NULL DEFAULT 'transfer',
  `tanggal_bayar` DATE NOT NULL,
  `bukti_bayar` VARCHAR(255) NULL,
  `keterangan` TEXT NULL,
  `status` ENUM('lunas', 'pending') NOT NULL DEFAULT 'lunas',
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`siswa_id`) REFERENCES `siswa`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`langganan_paket_id`) REFERENCES `langganan_paket_siswa`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Tabel Pengeluaran Unit
CREATE TABLE `pengeluaran_unit` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `tanggal` DATE NOT NULL,
  `kategori` VARCHAR(100) NOT NULL,
  `deskripsi` VARCHAR(255) NOT NULL,
  `nominal` DECIMAL(12,2) NOT NULL,
  `bukti` VARCHAR(255) NULL,
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Tabel Komponen Gaji (Bonus & Kasbon Guru)
CREATE TABLE `komponen_gaji` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `guru_id` INT NOT NULL,
  `bulan` TINYINT NOT NULL,
  `tahun` SMALLINT NOT NULL,
  `jenis` ENUM('bonus', 'pendapatan_tambahan', 'kasbon', 'potongan') NOT NULL,
  `nominal` DECIMAL(12,2) NOT NULL,
  `keterangan` VARCHAR(255) NULL,
  `tanggal` DATE NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`guru_id`) REFERENCES `karyawan_guru`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Tabel Register Gaji (History & Slip Gaji Guru)
CREATE TABLE `register_gaji` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `no_slip` VARCHAR(50) NOT NULL UNIQUE,
  `guru_id` INT NOT NULL,
  `bulan` TINYINT NOT NULL,
  `tahun` SMALLINT NOT NULL,
  `skema_gaji` ENUM('harian', 'per_pertemuan') NOT NULL,
  `jumlah_unit` INT NOT NULL DEFAULT 0,
  `tarif_unit` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `gaji_pokok` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `total_bonus` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `total_kasbon` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `gaji_bersih` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `status` ENUM('draft', 'dibayar') NOT NULL DEFAULT 'draft',
  `tanggal_bayar` DATE NULL,
  `catatan` TEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_gaji_bulan` (`guru_id`, `bulan`, `tahun`),
  FOREIGN KEY (`guru_id`) REFERENCES `karyawan_guru`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. Tabel SOP Dokumen (Guru, Orang Tua, Umum/Admin)
CREATE TABLE `sop_dokumen` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `judul` VARCHAR(160) NOT NULL,
  `kategori` ENUM('guru', 'ortu', 'umum') NOT NULL DEFAULT 'guru',
  `ringkasan` VARCHAR(300) NULL,
  `isi_sop` LONGTEXT NOT NULL,
  `lampiran` VARCHAR(255) NULL,
  `urutan` INT NOT NULL DEFAULT 1,
  `status` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Tabel Prestasi Siswa
CREATE TABLE `prestasi_siswa` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `siswa_id` INT NULL,
  `nama_siswa` VARCHAR(120) NOT NULL,
  `program_jenjang` VARCHAR(80) NOT NULL,
  `judul_prestasi` VARCHAR(200) NOT NULL,
  `tingkat` VARCHAR(80) NOT NULL DEFAULT 'Sekolah',
  `tanggal` DATE NOT NULL,
  `keterangan` TEXT NULL,
  `foto` VARCHAR(255) NULL,
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`siswa_id`) REFERENCES `siswa`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 19. Tabel Testimoni Orang Tua
CREATE TABLE `testimoni_ortu` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama_ortu` VARCHAR(120) NOT NULL,
  `nama_siswa` VARCHAR(120) NOT NULL,
  `program_jenjang` VARCHAR(80) NULL,
  `sumber` ENUM('Reguler', 'Trial Class') NOT NULL DEFAULT 'Reguler',
  `rating` TINYINT NOT NULL DEFAULT 5,
  `isi_testimoni` TEXT NOT NULL,
  `tanggal` DATE NOT NULL,
  `status_tampil` ENUM('aktif', 'arsip') NOT NULL DEFAULT 'aktif',
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 20. Tabel Catatan Rapat Bulanan (Awal Bulan)
CREATE TABLE `catatan_rapat` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `judul_rapat` VARCHAR(160) NOT NULL,
  `tanggal_rapat` DATE NOT NULL,
  `bulan` TINYINT NOT NULL,
  `tahun` SMALLINT NOT NULL,
  `pimpinan_rapat` VARCHAR(120) NOT NULL,
  `peserta` TEXT NULL,
  `agenda` TEXT NOT NULL,
  `hasil_keputusan` LONGTEXT NOT NULL,
  `tindak_lanjut` TEXT NULL,
  `status` ENUM('draft', 'final') NOT NULL DEFAULT 'final',
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 21. Tabel Materi Ajar & Bank Soal
CREATE TABLE `materi_bank_soal` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `judul` VARCHAR(160) NOT NULL,
  `jenis` ENUM('Materi Ajar', 'Bank Soal', 'Modul Latihan') NOT NULL DEFAULT 'Materi Ajar',
  `jenjang` VARCHAR(50) NOT NULL DEFAULT 'SD',
  `mata_pelajaran` VARCHAR(100) NOT NULL,
  `tingkat_kesulitan` ENUM('Dasar', 'Menengah', 'Lanjut') NOT NULL DEFAULT 'Dasar',
  `deskripsi` TEXT NULL,
  `konten_ringkas` LONGTEXT NULL,
  `file_url` VARCHAR(255) NULL,
  `guru_id` INT NULL,
  `pembuat_nama` VARCHAR(120) NOT NULL,
  `status_review` ENUM('menunggu_review', 'disetujui', 'revisi') NOT NULL DEFAULT 'menunggu_review',
  `catatan_admin` TEXT NULL,
  `direview_oleh` VARCHAR(120) NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 22. Tabel Program Trial Class
CREATE TABLE `trial_class` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama_siswa` VARCHAR(120) NOT NULL,
  `kelas_saat_ini` VARCHAR(50) NOT NULL,
  `sekolah` VARCHAR(120) NOT NULL,
  `nama_ortu` VARCHAR(120) NULL,
  `no_hp_ortu` VARCHAR(25) NOT NULL,
  `program_minat` VARCHAR(100) NOT NULL DEFAULT 'Baca Tulis AHE',
  `semester` TINYINT NOT NULL DEFAULT 1,
  `tahun` SMALLINT NOT NULL,
  `tanggal_pelaksanaan` DATE NOT NULL,
  `jam_pelaksanaan` VARCHAR(50) NOT NULL DEFAULT '09:00 - 10:30',
  `status_kehadiran` ENUM('terdaftar', 'hadir', 'tidak_hadir', 'lanjut_daftar') NOT NULL DEFAULT 'terdaftar',
  `catatan_testimoni_ortu` TEXT NULL,
  `rating_ortu` TINYINT NULL,
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 23. Tabel Jadwal Pengganti Siswa
CREATE TABLE `jadwal_pengganti` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `siswa_id` INT NOT NULL,
  `kelas_id` INT NULL,
  `guru_id` INT NULL,
  `tanggal_asal` DATE NOT NULL,
  `hari_asal` VARCHAR(30) NULL,
  `alasan_tidak_masuk` VARCHAR(255) NULL,
  `tanggal_pengganti` DATE NOT NULL,
  `hari_pengganti` VARCHAR(30) NULL,
  `jam_mulai` TIME NOT NULL,
  `jam_selesai` TIME NOT NULL,
  `ruangan` VARCHAR(50) NULL,
  `status_kehadiran` ENUM('terjadwal', 'hadir', 'tidak_hadir', 'batal') NOT NULL DEFAULT 'terjadwal',
  `catatan` TEXT NULL,
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`siswa_id`) REFERENCES `siswa`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`kelas_id`) REFERENCES `kelas`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`guru_id`) REFERENCES `karyawan_guru`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 24. Tabel Foto Kegiatan (Galeri Halaman Promosi)
CREATE TABLE `foto_kegiatan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `judul` VARCHAR(160) NOT NULL,
  `kategori` VARCHAR(80) NOT NULL DEFAULT 'Kegiatan Belajar',
  `deskripsi` TEXT NULL,
  `foto` VARCHAR(255) NOT NULL,
  `tanggal` DATE NULL,
  `urutan` INT NOT NULL DEFAULT 1,
  `status_tampil` ENUM('aktif', 'arsip') NOT NULL DEFAULT 'aktif',
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 25. Tabel Formulir Pendaftaran Siswa Baru (Public PSB)
CREATE TABLE `pendaftaran_siswa` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `no_pendaftaran` VARCHAR(50) NOT NULL UNIQUE,
  `nama_siswa` VARCHAR(120) NOT NULL,
  `nama_panggilan` VARCHAR(60) NULL,
  `tempat_lahir` VARCHAR(100) NULL,
  `tanggal_lahir` DATE NULL,
  `jenis_kelamin` ENUM('L', 'P') NOT NULL DEFAULT 'L',
  `alamat` TEXT NULL,
  `sekolah_asal` VARCHAR(120) NULL,
  `kelas_sekolah` VARCHAR(40) NULL,
  `anak_ke` VARCHAR(20) NULL,
  `nama_ayah` VARCHAR(120) NULL,
  `nama_ibu` VARCHAR(120) NULL,
  `no_hp_ortu` VARCHAR(25) NOT NULL,
  `pekerjaan_ortu` VARCHAR(120) NULL,
  `program_diikuti` TEXT NOT NULL,
  `frekuensi_pertemuan` VARCHAR(40) NULL,
  `hari_jadwal` VARCHAR(200) NULL,
  `tanggal_mulai` DATE NULL,
  `paket_pembayaran` VARCHAR(60) NOT NULL DEFAULT '1 Bulan',
  `paket_spp_id` INT NULL,
  `pernah_les` ENUM('Ya', 'Tidak') NOT NULL DEFAULT 'Tidak',
  `keterangan_les` VARCHAR(255) NULL,
  `sumber_info` VARCHAR(100) NULL,
  `setuju_tata_tertib` TINYINT(1) NOT NULL DEFAULT 1,
  `nama_penandatangan` VARCHAR(120) NOT NULL,
  `tanda_tangan` VARCHAR(255) NULL,
  `tanggal_ttd` DATE NOT NULL,
  `status` ENUM('baru', 'dihubungi', 'diterima', 'ditolak') NOT NULL DEFAULT 'baru',
  `catatan_admin` TEXT NULL,
  `siswa_id` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`paket_spp_id`) REFERENCES `paket_spp`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`siswa_id`) REFERENCES `siswa`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. Tabel Target Bulanan
CREATE TABLE `target_bulanan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `bulan` TINYINT NOT NULL,
  `tahun` SMALLINT NOT NULL,
  `target_pendapatan` DECIMAL(12,2) NOT NULL DEFAULT 15000000.00,
  `target_siswa_aktif` INT NOT NULL DEFAULT 50,
  `catatan` TEXT NULL,
  UNIQUE KEY `uniq_target_bulan` (`bulan`, `tahun`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Tabel Aset & Modal Owner
CREATE TABLE `aset_modal` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `tanggal` DATE NOT NULL,
  `jenis` ENUM('modal', 'aset', 'prive') NOT NULL DEFAULT 'aset',
  `nama_item` VARCHAR(200) NOT NULL,
  `nominal` DECIMAL(12,2) NOT NULL,
  `keterangan` TEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 19. Tabel Stok Modul / Bahan Ajar
CREATE TABLE `modul` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode_modul` VARCHAR(50) NOT NULL UNIQUE,
  `nama_modul` VARCHAR(150) NOT NULL,
  `kategori` ENUM('baca', 'bimbel', 'atk') NOT NULL DEFAULT 'baca',
  `stok` INT NOT NULL DEFAULT 0,
  `stok_minimum` INT NOT NULL DEFAULT 5,
  `harga_beli` DECIMAL(12,2) NOT NULL DEFAULT 15000.00,
  `harga_jual` DECIMAL(12,2) NOT NULL DEFAULT 25000.00,
  `satuan` VARCHAR(30) NOT NULL DEFAULT 'eks',
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 20. Tabel Transaksi Modul & Piutang
CREATE TABLE `transaksi_modul` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `modul_id` INT NOT NULL,
  `siswa_id` INT NULL,
  `jenis` ENUM('masuk', 'keluar') NOT NULL,
  `jumlah` INT NOT NULL,
  `total_harga` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `status_bayar` ENUM('lunas', 'piutang') NOT NULL DEFAULT 'lunas',
  `tanggal` DATE NOT NULL,
  `keterangan` VARCHAR(255) NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`modul_id`) REFERENCES `modul`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`siswa_id`) REFERENCES `siswa`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 21. Tabel Pengaturan Sistem
CREATE TABLE `pengaturan_sistem` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kunci` VARCHAR(100) NOT NULL UNIQUE,
  `nilai` TEXT NULL,
  `deskripsi` VARCHAR(255) NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 22. Tabel Log Aktivitas
CREATE TABLE `log_aktivitas` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NULL,
  `nama_user` VARCHAR(120) NULL,
  `role` VARCHAR(30) NULL,
  `aksi` VARCHAR(100) NOT NULL,
  `detail` TEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- SAMPLE DATA (RUMAH BELAJAR ANAK HEBAT)
-- Password default untuk semua akun demo:
--   owner -> owner123
--   admin -> admin
--   guru1, guru2 -> guru123
--   ortu1, ortu2 -> ortu123
-- =====================================================================

INSERT INTO `users` (`id`, `nama`, `username`, `email`, `password_hash`, `role`, `no_hp`, `status`) VALUES
(1, 'Irma Indriani', 'owner', 'owner@anakhebat.id', '$2a$10$fVNZpQvXtMzOAWRSv0qVzueeqcUp1aQbuG37GCUz9wrBlyew9m9gW', 'owner', '6287868365496', 'aktif'),
(2, 'Ayu Desma Nawangsari', 'admin', 'admin@anakhebat.id', '$2a$10$JyjKKBbZxQD5f12v2oYL/e2Foo0kCBOpAHlzJM.hxAYqU4nSlBTHa', 'admin', '6281234567801', 'aktif'),
(3, 'Kak Sinta Permata', 'guru1', 'sinta@anakhebat.id', '$2a$10$nNJpcnsoCZMbjAki6x7Z0uTZiebQPK3n.5R7v6QwAsgg36jWL/5h6', 'guru', '6281234567802', 'aktif'),
(4, 'Kak Bagas Pratama', 'guru2', 'bagas@anakhebat.id', '$2a$10$nNJpcnsoCZMbjAki6x7Z0uTZiebQPK3n.5R7v6QwAsgg36jWL/5h6', 'guru', '6281234567803', 'aktif'),
(5, 'Bunda Alif (Rina)', 'ortu1', 'rina.alif@gmail.com', '$2a$10$VlEbIaKAg8WqT8QssES8FuGIS57c08l9uf17bySckvVHeHvtcTRba', 'ortu', '6285611223344', 'aktif'),
(6, 'Ayah Naira (Hendra)', 'ortu2', 'hendra.naira@gmail.com', '$2a$10$VlEbIaKAg8WqT8QssES8FuGIS57c08l9uf17bySckvVHeHvtcTRba', 'ortu', '6285799887766', 'aktif');

INSERT INTO `karyawan_guru` (`id`, `user_id`, `nip`, `nama`, `jabatan`, `no_hp`, `alamat`, `skema_gaji`, `tarif_gaji`, `tanggal_gabung`, `status`) VALUES
(1, 3, 'GRU-001', 'Kak Sinta Permata', 'Guru Kelas Baca AHE', '6281234567802', 'Jl. Melati No. 12', 'per_pertemuan', 35000.00, '2025-03-01', 'aktif'),
(2, 4, 'GRU-002', 'Kak Bagas Pratama', 'Guru Bimbel SD', '6281234567803', 'Jl. Kenanga No. 8', 'harian', 85000.00, '2025-06-15', 'aktif'),
(3, NULL, 'GRU-003', 'Kak Nadya Putri', 'Guru Kelas Baca & Calistung', '6281234567804', 'Jl. Anggrek No. 5', 'per_pertemuan', 35000.00, '2026-01-10', 'aktif');

INSERT INTO `program` (`id`, `kode`, `nama_program`, `kategori`, `jenjang`, `kapasitas_default`, `biaya_daftar`, `biaya_spp`, `deskripsi`, `status`) VALUES
(1, 'AHE-BT3', 'Baca Tulis AHE 3x Seminggu', 'baca', 'TK-SD', 5, 150000.00, 225000.00, 'Program membaca metode AHE 3 kali pertemuan per minggu (maks 5 siswa/kelas)', 'aktif'),
(2, 'AHE-BT2', 'Baca Tulis AHE 2x Seminggu', 'baca', 'TK-SD', 5, 150000.00, 175000.00, 'Program membaca metode AHE 2 kali pertemuan per minggu (maks 5 siswa/kelas)', 'aktif'),
(3, 'BIM-SD', 'Bimbel SD (Matematika & IPA)', 'bimbel', 'SD', 8, 175000.00, 275000.00, 'Bimbingan belajar siswa SD semua mapel utama (maks 8 siswa/kelas)', 'aktif'),
(4, 'BIM-CAL', 'Calistung Persiapan SD', 'baca', 'TK', 5, 150000.00, 200000.00, 'Persiapan membaca, menulis, berhitung usia TK B (maks 5 siswa/kelas)', 'aktif'),
(5, 'BIM-SMP', 'Bimbel SMP (Reguler Semua Mapel)', 'bimbel', 'SMP', 8, 175000.00, 325000.00, 'Pendampingan belajar siswa SMP kelas 7-9 (maks 8 siswa/kelas)', 'aktif'),
(6, 'BIM-SMA', 'Bimbel SMA (Matematika, IPA/IPS & UTBK)', 'bimbel', 'SMA', 8, 200000.00, 400000.00, 'Pendampingan belajar siswa SMA kelas 10-12 & persiapan SNBT', 'aktif'),
(7, 'BIM-ENG', 'English Kids & Teens (Bahasa Inggris)', 'bimbel', 'Bahasa Inggris', 8, 150000.00, 275000.00, 'Speaking, Grammar, dan Vocabulary praktis TK-SMA', 'aktif'),
(8, 'BIM-MTK', 'Matematika Intensif (TK - SMA)', 'bimbel', 'Matematika', 8, 150000.00, 275000.00, 'Pendalaman logika berhitung, aljabar, dan soal cerita', 'aktif');

INSERT INTO `kelas` (`id`, `nama_kelas`, `program_id`, `guru_id`, `kategori`, `kapasitas_maksimal`, `hari`, `jam_mulai`, `jam_selesai`, `ruangan`, `status`) VALUES
(1, 'AHE Pagi A', 1, 1, 'baca', 5, 'Senin, Rabu, Jumat', '09:00:00', '10:00:00', 'Ruang Ceria 1', 'aktif'),
(2, 'AHE Sore B', 2, 3, 'baca', 5, 'Selasa, Kamis', '15:30:00', '16:30:00', 'Ruang Ceria 2', 'aktif'),
(3, 'Bimbel SD Kelas 4-6', 3, 2, 'bimbel', 8, 'Senin, Rabu, Jumat', '15:00:00', '16:30:00', 'Ruang Pintar', 'aktif'),
(4, 'Calistung Sore', 4, 1, 'baca', 5, 'Selasa, Kamis, Sabtu', '14:00:00', '15:00:00', 'Ruang Ceria 1', 'aktif');

INSERT INTO `siswa` (`id`, `nis`, `nama_siswa`, `nama_panggilan`, `tanggal_lahir`, `jenis_kelamin`, `program_id`, `kelas_id`, `ortu_user_id`, `nama_ortu`, `no_hp_ortu`, `alamat`, `tanggal_mulai`, `tanggal_jatuh_tempo`, `spp_nominal`, `status`) VALUES
(1, 'AHE-2026-001', 'Alif Pratama Putra', 'Alif', '2020-04-12', 'L', 1, 1, 5, 'Rina Susanti', '6285611223344', 'Perum Griya Asri Blok B3', '2026-08-26', 26, 225000.00, 'aktif'),
(2, 'AHE-2026-002', 'Naira Azzahra', 'Naira', '2017-09-05', 'P', 3, 3, 6, 'Hendra Wijaya', '6285799887766', 'Jl. Sudirman Gg. 2 No. 14', '2026-09-10', 10, 275000.00, 'aktif'),
(3, 'AHE-2026-003', 'Kenzo Alvaro', 'Kenzo', '2020-11-20', 'L', 1, 1, NULL, 'Dina Kartika', '6281344556677', 'Jl. Ahmad Yani No. 21', '2026-10-05', 5, 225000.00, 'aktif'),
(4, 'AHE-2026-004', 'Zoya Khansa', 'Zoya', '2021-01-18', 'P', 2, 2, NULL, 'Fajar Ramadhan', '6281988776655', 'Perum Taman Sari C12', '2026-10-15', 15, 175000.00, 'aktif'),
(5, 'AHE-2026-005', 'Rafka Maulana', 'Rafka', '2016-06-30', 'L', 3, 3, NULL, 'Siti Aminah', '6285233445566', 'Jl. Diponegoro No. 7', '2026-07-20', 20, 275000.00, 'aktif'),
(6, 'AHE-2026-006', 'Aqila Putri', 'Aqila', '2020-08-03', 'P', 4, 4, NULL, 'Dewi Lestari', '6287711223399', 'Jl. Pahlawan No. 40', '2026-11-02', 2, 200000.00, 'aktif');

INSERT INTO `jadwal_siswa` (`siswa_id`, `kelas_id`, `hari`, `jam_mulai`, `jam_selesai`, `status`) VALUES
(1, 1, 'Senin, Rabu, Jumat', '09:00:00', '10:00:00', 'aktif'),
(2, 3, 'Senin, Rabu, Jumat', '15:00:00', '16:30:00', 'aktif'),
(3, 1, 'Senin, Rabu, Jumat', '09:00:00', '10:00:00', 'aktif'),
(4, 2, 'Selasa, Kamis', '15:30:00', '16:30:00', 'aktif'),
(5, 3, 'Senin, Rabu, Jumat', '15:00:00', '16:30:00', 'aktif'),
(6, 4, 'Selasa, Kamis, Sabtu', '14:00:00', '15:00:00', 'aktif');

INSERT INTO `absensi_guru` (`guru_id`, `tanggal`, `jam_datang`, `lat_datang`, `lng_datang`, `jarak_datang_meter`, `jam_pulang`, `lat_pulang`, `lng_pulang`, `jarak_pulang_meter`, `status_kehadiran`, `status_kedisiplinan`, `menit_terlambat`) VALUES
(1, '2026-12-01', '2026-12-01 07:52:00', -7.6512340, 111.3312340, 18, '2026-12-01 16:05:00', -7.6512300, 111.3312380, 21, 'hadir', 'tepat_waktu', 0),
(2, '2026-12-01', '2026-12-01 08:16:00', -7.6512400, 111.3312500, 24, '2026-12-01 16:10:00', -7.6512350, 111.3312410, 19, 'hadir', 'terlambat', 6),
(1, '2026-12-02', '2026-12-02 07:55:00', -7.6512320, 111.3312330, 15, '2026-12-02 16:02:00', -7.6512320, 111.3312350, 16, 'hadir', 'tepat_waktu', 0),
(2, '2026-12-02', '2026-12-02 07:58:00', -7.6512310, 111.3312300, 12, '2026-12-02 16:08:00', -7.6512310, 111.3312300, 12, 'hadir', 'tepat_waktu', 0);

INSERT INTO `monitor_harian` (`id`, `tanggal`, `kelas_id`, `guru_id`, `materi_hari_ini`, `catatan_kelas`) VALUES
(1, '2026-12-01', 1, 1, 'Modul AHE Level 2 Halaman 14-16: Suku kata tertutup (ng, ny)', 'Anak-anak antusias mengikuti permainan kartu kata.'),
(2, '2026-12-01', 3, 2, 'Matematika: Operasi Hitung Pecahan Campuran & Soal Cerita', 'Latihan 10 soal mandiri selesai dengan baik.'),
(3, '2026-12-02', 2, 3, 'Modul AHE Level 1 Halaman 8-10: Pengenalan vokal a-i-u-e-o', 'Perlu pengulangan pelafalan huruf e dan i di rumah.');

INSERT INTO `absensi_siswa` (`monitor_id`, `siswa_id`, `tanggal`, `status`, `jam_datang`, `jam_pulang`, `durasi_target_menit`, `durasi_aktual_menit`, `status_durasi`, `selisih_menit`, `materi_individu`, `catatan_guru`) VALUES
(1, 1, '2026-12-01', 'hadir', '09:00:00', '10:00:00', 60, 60, 'ontime', 0, 'AHE Level 2 Hal 15 (Membaca lancar tanpa mengeja)', 'Alif sudah sangat percaya diri membaca kalimat pendek.'),
(1, 3, '2026-12-01', 'hadir', '09:05:00', '10:00:00', 60, 55, 'kekurangan', -5, 'AHE Level 2 Hal 14 (Suku kata ng)', 'Kenzo perlu latihan fokus 5 menit di awal sesi.'),
(2, 2, '2026-12-01', 'hadir', '15:00:00', '16:30:00', 90, 90, 'ontime', 0, 'Pecahan campuran & penyederhanaan', 'Naira sangat teliti mengerjakan soal cerita.'),
(2, 5, '2026-12-01', 'hadir', '15:00:00', '16:40:00', 90, 100, 'kelebihan', 10, 'Pecahan senilai & penjumlahan pecahan', 'Rafka mulai paham menyamakan penyebut.'),
(3, 4, '2026-12-02', 'hadir', '15:30:00', '16:30:00', 60, 60, 'ontime', 0, 'AHE Level 1 Hal 9', 'Zoya aktif menjawab saat tebak huruf.');

INSERT INTO `laporan_perkembangan` (`siswa_id`, `guru_id`, `bulan`, `tahun`, `capaian_level`, `nilai_membaca`, `nilai_pemahaman`, `nilai_konsentrasi`, `nilai_kemandirian`, `nilai_sikap`, `catatan_perkembangan`, `rekomendasi_ortu`) VALUES
(1, 1, 11, 2026, 'AHE Level 2 - Modul B (Lancar Suku Kata Terbuka)', 5, 4, 4, 4, 5, 'Alif menunjukkan kemajuan pesat bulan November. Sudah mampu membaca kalimat 4-5 kata tanpa mengeja terputus.', 'Dampingi membaca buku cerita bergambar 10 menit sebelum tidur.'),
(2, 2, 11, 2026, 'Bimbel SD - Matematika Pecahan & Desimal', 5, 5, 4, 5, 5, 'Naira konsisten menyelesaikan latihan soal tepat waktu dengan tingkat ketelitian sangat baik.', 'Berikan variasi soal cerita sehari-hari agar makin terlatih.');

INSERT INTO `pembayaran` (`no_kuitansi`, `siswa_id`, `jenis_pembayaran`, `bulan`, `tahun`, `nominal`, `metode`, `tanggal_bayar`, `keterangan`, `status`, `created_by`) VALUES
('KWT-202611-001', 2, 'spp', 11, 2026, 275000.00, 'transfer', '2026-11-10', 'SPP Bulan November 2026', 'lunas', 2),
('KWT-202611-002', 3, 'spp', 11, 2026, 225000.00, 'tunai', '2026-11-05', 'SPP Bulan November 2026', 'lunas', 2),
('KWT-202611-003', 4, 'spp', 11, 2026, 175000.00, 'transfer', '2026-11-15', 'SPP Bulan November 2026', 'lunas', 2),
('KWT-202612-001', 3, 'spp', 12, 2026, 225000.00, 'transfer', '2026-12-02', 'SPP Bulan Desember 2026', 'lunas', 2);

INSERT INTO `pengeluaran_unit` (`tanggal`, `kategori`, `deskripsi`, `nominal`, `created_by`) VALUES
('2026-11-05', 'Utilitas', 'Tagihan Listrik & Internet WiFi Bulan November', 485000.00, 2),
('2026-11-12', 'Operasional', 'Pembelian Kertas HVS, Spidol & Tinta Printer', 240000.00, 2),
('2026-12-01', 'Sewa & Kebersihan', 'Iuran Kebersihan & Keamanan Lingkungan', 150000.00, 2);

INSERT INTO `komponen_gaji` (`guru_id`, `bulan`, `tahun`, `jenis`, `nominal`, `keterangan`, `tanggal`) VALUES
(1, 11, 2026, 'bonus', 100000.00, 'Bonus kedisiplinan tanpa terlambat', '2026-11-28'),
(2, 11, 2026, 'kasbon', 150000.00, 'Kasbon tengah bulan', '2026-11-15');

INSERT INTO `register_gaji` (`no_slip`, `guru_id`, `bulan`, `tahun`, `skema_gaji`, `jumlah_unit`, `tarif_unit`, `gaji_pokok`, `total_bonus`, `total_kasbon`, `gaji_bersih`, `status`, `tanggal_bayar`, `catatan`) VALUES
('SLP-202611-001', 1, 11, 2026, 'per_pertemuan', 24, 35000.00, 840000.00, 100000.00, 0.00, 940000.00, 'dibayar', '2026-11-30', 'Gaji November 2026 (24 pertemuan)'),
('SLP-202611-002', 2, 11, 2026, 'harian', 18, 85000.00, 1530000.00, 0.00, 150000.00, 1380000.00, 'dibayar', '2026-11-30', 'Gaji November 2026 (18 hari hadir - kasbon 150rb)');

INSERT INTO `target_bulanan` (`bulan`, `tahun`, `target_pendapatan`, `target_siswa_aktif`, `catatan`) VALUES
(11, 2026, 8000000.00, 30, 'Target November 2026'),
(12, 2026, 10000000.00, 35, 'Target Akhir Semester Desember 2026');

INSERT INTO `aset_modal` (`tanggal`, `jenis`, `nama_item`, `nominal`, `keterangan`) VALUES
('2026-01-05', 'modal', 'Modal Awal Operasional Rumah Belajar', 25000000.00, 'Setoran modal awal owner'),
('2026-02-10', 'aset', 'Meja Belajar Lipat & Papan Tulis (10 set)', 4500000.00, 'Inventaris ruang kelas');

INSERT INTO `modul` (`kode_modul`, `nama_modul`, `kategori`, `stok`, `stok_minimum`, `harga_beli`, `harga_jual`, `satuan`) VALUES
('MOD-AHE-1', 'Buku Modul AHE Level 1', 'baca', 18, 5, 15000.00, 25000.00, 'eks'),
('MOD-AHE-2', 'Buku Modul AHE Level 2', 'baca', 12, 5, 15000.00, 25000.00, 'eks'),
('MOD-AHE-3', 'Buku Modul AHE Level 3', 'baca', 4, 5, 15000.00, 25000.00, 'eks'),
('MOD-BIM-MTK', 'Modul Latihan Matematika SD', 'bimbel', 22, 6, 20000.00, 35000.00, 'eks'),
('ATK-STIKER', 'Buku Prestasi & Stiker Reward', 'atk', 30, 10, 5000.00, 10000.00, 'pcs');

INSERT INTO `transaksi_modul` (`modul_id`, `siswa_id`, `jenis`, `jumlah`, `total_harga`, `status_bayar`, `tanggal`, `keterangan`) VALUES
(1, 4, 'keluar', 1, 25000.00, 'lunas', '2026-11-15', 'Pengambilan modul Level 1 oleh Zoya'),
(2, 1, 'keluar', 1, 25000.00, 'piutang', '2026-11-26', 'Pengambilan modul Level 2 oleh Alif (belum dibayar)');

INSERT INTO `pengaturan_sistem` (`kunci`, `nilai`, `deskripsi`) VALUES
('nama_lembaga', 'Rumah Belajar Anak Hebat', 'Nama lembaga bimbel'),
('alamat_lembaga', 'Jln. Raya Tugaran No. 54 Cipanas - Cianjur, Jawa Barat', 'Alamat lengkap lembaga'),
('no_hp_lembaga', '6287821562185', 'Nomor WhatsApp resmi admin lembaga'),
('lokasi_lat', '-7.651234', 'Latitude titik pusat absensi GPS guru'),
('lokasi_lng', '111.331234', 'Longitude titik pusat absensi GPS guru'),
('radius_meter', '150', 'Radius maksimal absensi guru dalam meter'),
('jam_masuk_baku', '08:00', 'Jam masuk standar guru (HH:mm)'),
('jam_pulang_baku', '16:00', 'Jam pulang standar guru (HH:mm)'),
('toleransi_terlambat_menit', '10', 'Toleransi keterlambatan dalam menit'),
('bank_nama', 'BCA', 'Nama bank pembayaran transfer'),
('bank_atas_nama', 'Irma Indriani', 'Nama pemilik rekening'),
('bank_no_rek', '1970542236', 'Nomor rekening bank'),
('template_tagihan_wa', 'Assalamu’alaikum Ayah/Bunda 🙏\n\nKami ingin mengingatkan pembayaran SPP bulan {bulan} atas nama Ananda {nama_siswa}. Pembayaran SPP dilakukan setiap tanggal {tanggal_jatuh_tempo} sesuai tanggal mulai Ananda belajar di Rumah Belajar Anak Hebat.\nMohon kesediaan Bapak/Ibu untuk melakukan pembayaran sesuai jadwal, ya. 🙏\n\nNominal Tagihan: {nominal}\n\nPembayaran dapat dilakukan melalui :\n👉Transfer {bank_nama} a/n\n{bank_atas_nama}\nNo. Rek : {bank_no_rek}\n👉Pembayaran tunai di Rumah Belajar.\n\nTerima kasih atas perhatian dan kerja sama Bapak/Ibu.', 'Template pesan WhatsApp tagihan SPP jatuh tempo'),
('template_kuitansi_wa', 'Assalamu’alaikum Ayah/Bunda 🙏\n\nTerima kasih, pembayaran SPP Ananda {nama_siswa} telah kami terima.\n\n📄 No. Kuitansi: {no_kuitansi}\n📅 Bulan/Tahun: {bulan} {tahun}\n💰 Nominal: {nominal}\n💳 Metode: {metode}\n✅ Status: LUNAS ({tanggal_bayar})\n\nSemoga Ananda semakin semangat belajar di Rumah Belajar Anak Hebat 🌟', 'Template pesan WhatsApp kuitansi pembayaran lunas'),
('menu_sidebar_guru', '{"absensi":true,"jadwal":true,"monitor_harian":true,"perkembangan":true,"izin":true,"slip_gaji":true}', 'Konfigurasi menu sidebar role guru'),
('menu_sidebar_koordinator', '{"dashboard":true,"siswa":true,"jadwal":true,"monitor_harian":true,"absensi_guru":true}', 'Konfigurasi menu sidebar koordinator'),
('tagline_lembaga', 'Belajar Nyaman, Ceria, dan Terarah dari TK hingga SMA', 'Tagline utama pada halaman promosi'),
('tentang_lembaga', 'Rumah Belajar Anak Hebat (AHE) menghadirkan pendampingan belajar dengan jumlah siswa terbatas per kelas agar setiap anak mendapat perhatian optimal. Mulai dari program Les Baca AHE, Calistung, Bimbel SD/SMP/SMA, hingga kelas khusus Bahasa Inggris dan Matematika, lengkap dengan laporan perkembangan berkala untuk orang tua.', 'Deskripsi sepintas tentang Rumah Belajar pada halaman promosi'),
('jam_operasional', 'Senin - Sabtu, 08.00 - 17.30 WIB', 'Jam operasional bimbingan belajar'),
('keunggulan_lembaga', 'Kelas kecil maks 5 siswa (Baca) & 8 siswa (Bimbel)|Metode AHE menyenangkan & mudah dipahami anak|Monitor belajar harian & rapor perkembangan bulanan|Pilihan paket hemat 1, 3, 6, hingga 12 bulan', 'Daftar poin keunggulan dipisahkan tanda |');

INSERT INTO `hari_libur` (`tanggal`, `keterangan`) VALUES
('2026-12-25', 'Hari Raya Natal'),
('2027-01-01', 'Tahun Baru Masehi');

INSERT INTO `paket_spp` (`id`, `nama_paket`, `badge`, `jenjang`, `durasi_bulan`, `spp_normal_per_bulan`, `diskon_spp_persen`, `harga_spp_paket`, `biaya_pendaftaran_default`, `total_paket_baru`, `maks_cicilan`, `rencana_cicilan_default`, `keterangan`, `status`) VALUES
(1, 'Paket 1 Bulan', 'Reguler', 'TK-SD', 1, 150000.00, 0.00, 150000.00, 150000.00, 300000.00, 1, '[300000]', 'Pembayaran 1 kali • Termasuk modul belajar & worksheet harian', 'aktif'),
(2, 'Paket 3 Bulan', 'Hemat 5% SPP', 'TK-SD', 3, 150000.00, 5.00, 427500.00, 150000.00, 577500.00, 2, '[377500,200000]', 'Bisa dicicil 2x (lunas dalam 1 bulan) • Diskon 5% komponen SPP', 'aktif'),
(3, 'Paket 6 Bulan', 'Paling Favorit • Hemat 10%', 'TK-SD', 6, 150000.00, 10.00, 810000.00, 150000.00, 960000.00, 2, '[500000,460000]', 'Bisa dicicil 2 bulan (Rp 500.000 + Rp 460.000) • Diskon 10% komponen SPP', 'aktif'),
(4, 'Paket 12 Bulan', 'Paling Hemat • Hemat 17%', 'TK-SD', 12, 150000.00, 17.00, 1500000.00, 150000.00, 1650000.00, 3, '[900000,500000,250000]', 'Bisa dicicil 3 bulan (Rp 900.000 + Rp 500.000 + Rp 250.000) • Diskon 17% komponen SPP', 'aktif');

INSERT INTO `langganan_paket_siswa` (`id`, `siswa_id`, `paket_id`, `nama_paket`, `durasi_bulan`, `tanggal_mulai`, `tanggal_selesai`, `termasuk_pendaftaran`, `biaya_pendaftaran`, `harga_spp_paket`, `total_tagihan`, `total_terbayar`, `sisa_tagihan`, `maks_cicilan`, `cicilan_ke_terakhir`, `rencana_cicilan`, `status`, `catatan`) VALUES
(1, 1, 3, 'Paket 6 Bulan', 6, '2026-11-26', '2027-05-25', 0, 0.00, 810000.00, 810000.00, 500000.00, 310000.00, 2, 1, '[500000,310000]', 'aktif_cicilan', 'Cicilan ke-1 sudah masuk, sisa Bulan 2 Rp 310.000'),
(2, 6, 2, 'Paket 3 Bulan', 3, '2026-11-02', '2027-02-01', 1, 150000.00, 427500.00, 577500.00, 577500.00, 0.00, 2, 2, '[377500,200000]', 'lunas', 'Lunas Paket 3 Bulan + Pendaftaran');

INSERT INTO `pembayaran` (`no_kuitansi`, `siswa_id`, `langganan_paket_id`, `cicilan_ke`, `jenis_pembayaran`, `bulan`, `tahun`, `nominal`, `metode`, `tanggal_bayar`, `keterangan`, `status`, `created_by`) VALUES
('KWT-202611-004', 1, 1, 1, 'paket_spp', 11, 2026, 500000.00, 'transfer', '2026-11-26', 'Cicilan ke-1 Paket 6 Bulan (Sisa Rp 310.000)', 'lunas', 2),
('KWT-202611-005', 6, 2, 1, 'paket_spp', 11, 2026, 377500.00, 'transfer', '2026-11-02', 'Cicilan ke-1 Paket 3 Bulan + Pendaftaran', 'lunas', 2),
('KWT-202612-002', 6, 2, 2, 'paket_spp', 12, 2026, 200000.00, 'tunai', '2026-12-01', 'Cicilan ke-2 Pelunasan Paket 3 Bulan', 'lunas', 2);

INSERT INTO `kriteria_perkembangan` (`program_id`, `nama_kriteria`, `urutan`, `status`) VALUES
(1, 'Pengenalan Huruf & Suku Kata', 1, 'aktif'),
(1, 'Kelancaran Membaca Tanpa Mengeja', 2, 'aktif'),
(1, 'Kerapian Menulis & Menyalin', 3, 'aktif'),
(1, 'Konsentrasi Belajar', 4, 'aktif'),
(1, 'Sikap & Keberanian', 5, 'aktif'),
(2, 'Pengenalan Huruf & Suku Kata', 1, 'aktif'),
(2, 'Kelancaran Membaca Tanpa Mengeja', 2, 'aktif'),
(2, 'Konsentrasi Belajar', 3, 'aktif'),
(2, 'Kemandirian', 4, 'aktif'),
(2, 'Sikap & Antusiasme', 5, 'aktif'),
(3, 'Pemahaman Konsep Materi', 1, 'aktif'),
(3, 'Ketelitian Hitung & Soal Cerita', 2, 'aktif'),
(3, 'Penyelesaian Tugas Mandiri', 3, 'aktif'),
(3, 'Konsentrasi Belajar', 4, 'aktif'),
(3, 'Keaktifan di Kelas', 5, 'aktif'),
(4, 'Mengenal Huruf & Membaca Dasar', 1, 'aktif'),
(4, 'Mengenal Angka & Berhitung', 2, 'aktif'),
(4, 'Motorik Halus & Menulis', 3, 'aktif'),
(4, 'Konsentrasi Belajar', 4, 'aktif'),
(4, 'Kemandirian', 5, 'aktif');

INSERT INTO `paket_spp` (`id`, `nama_paket`, `badge`, `jenjang`, `durasi_bulan`, `spp_normal_per_bulan`, `diskon_spp_persen`, `harga_spp_paket`, `biaya_pendaftaran_default`, `total_paket_baru`, `maks_cicilan`, `rencana_cicilan_default`, `keterangan`, `status`) VALUES
(5, 'Paket SMP 3 Bulan', 'Hemat 5% SPP', 'SMP', 3, 325000.00, 5.00, 926250.00, 175000.00, 1101250.00, 2, '[601250,500000]', 'Paket Bimbel SMP 3 bulan (diskon 5% SPP) • Bisa dicicil 2x', 'aktif'),
(6, 'Paket SMA 3 Bulan', 'Hemat 5% SPP', 'SMA', 3, 400000.00, 5.00, 1140000.00, 200000.00, 1340000.00, 2, '[740000,600000]', 'Paket Bimbel SMA 3 bulan (diskon 5% SPP) • Bisa dicicil 2x', 'aktif'),
(7, 'Paket Bahasa Inggris 6 Bulan', 'Hemat 10% SPP', 'Bahasa Inggris', 6, 275000.00, 10.00, 1485000.00, 150000.00, 1635000.00, 2, '[835000,800000]', 'Paket Kursus Bahasa Inggris 6 bulan (diskon 10% SPP) • Bisa dicicil 2x', 'aktif'),
(8, 'Paket Matematika 6 Bulan', 'Hemat 10% SPP', 'Matematika', 6, 275000.00, 10.00, 1485000.00, 150000.00, 1635000.00, 2, '[835000,800000]', 'Paket Matematika Intensif 6 bulan (diskon 10% SPP) • Bisa dicicil 2x', 'aktif');

INSERT INTO `sop_dokumen` (`id`, `judul`, `kategori`, `ringkasan`, `isi_sop`, `urutan`, `status`) VALUES
(1, 'SOP Kedisiplinan & Absensi GPS Guru', 'guru', 'Aturan jam datang, absensi radius GPS, dan seragam mengajar.', '1. Guru wajib hadir minimal 10 menit sebelum sesi kelas dimulai.\n2. Lakukan check-in dan check-out melalui menu Absensi GPS di dalam radius bimbel.\n3. Apabila berhalangan hadir, wajib mengajukan izin H-1 melalui menu Pengajuan Izin.\n4. Mengisi Monitor Harian & materi belajar siswa segera setelah sesi selesai.', 1, 'aktif'),
(2, 'SOP Penilaian & Pembuatan Monthly Report', 'guru', 'Panduan pengisian rapor perkembangan bulanan siswa setiap akhir bulan.', '1. Guru mengisi rapor bulanan maksimal tanggal 28 setiap bulan.\n2. Gunakan kriteria sesuai jenjang dan program anak.\n3. Berikan catatan apresiatif dan saran latihan singkat untuk orang tua di rumah.', 2, 'aktif'),
(3, 'SOP Pembayaran SPP, Paket & Izin Ketidakhadiran Siswa', 'ortu', 'Informasi jadwal SPP, paket cicilan, dan konfirmasi izin anak.', '1. Pembayaran SPP dilakukan sesuai tanggal jatuh tempo masing-masing siswa.\n2. Orang tua dapat memilih pembayaran bulanan atau Paket 3/6/12 Bulan dengan skema cicilan.\n3. Jika Ananda berhalangan hadir, mohon informasikan ke admin minimal 2 jam sebelum kelas dimulai.', 1, 'aktif'),
(4, 'SOP Penjemputan & Tata Tertib Belajar Anak', 'ortu', 'Ketertiban mengantar, menjemput, dan membawa perlengkapan belajar.', '1. Mohon mengantar siswa 5-10 menit sebelum jadwal kelas.\n2. Siswa membawa modul belajar dan alat tulis pribadi.\n3. Penjemputan dilakukan tepat waktu sesuai jadwal berakhirnya sesi.', 2, 'aktif'),
(5, 'SOP Penerimaan Siswa Baru & Trial Class Libur Semester', 'umum', 'Alur pendaftaran siswa baru, pengecekan slot kelas kosong (Baca maks 5, Bimbel maks 8), dan Trial Class.', '1. Cek ketersediaan kursi kosong di menu Jadwal & Kelas Kosong.\n2. Catat peserta Trial Class libur semester 1 & 2 dan kirim jadwal via WhatsApp.\n3. Follow up testimoni orang tua setelah sesi Trial Class berakhir.', 1, 'aktif');

INSERT INTO `prestasi_siswa` (`id`, `siswa_id`, `nama_siswa`, `program_jenjang`, `judul_prestasi`, `tingkat`, `tanggal`, `keterangan`) VALUES
(1, 1, 'Alif Pratama Putra', 'Baca Tulis AHE (TK-SD)', 'Juara 1 Lomba Membaca Lancar Tanpa Mengeja', 'Internal Bimbel', '2026-11-18', 'Lulus Level 2 lebih cepat dengan kelancaran sangat baik.'),
(2, 2, 'Naira Azzahra', 'Bimbel SD (Matematika & IPA)', 'Peringkat 1 Olimpiade Matematika Sekolah', 'Sekolah', '2026-10-24', 'Meraih nilai tertinggi pada seleksi KSN tingkat sekolah dasar.');

INSERT INTO `testimoni_ortu` (`id`, `nama_ortu`, `nama_siswa`, `program_jenjang`, `sumber`, `rating`, `isi_testimoni`, `tanggal`, `status_tampil`) VALUES
(1, 'Bunda Rina Susanti', 'Alif Pratama Putra', 'Baca Tulis AHE', 'Reguler', 5, 'Alhamdulillah Alif sekarang jauh lebih percaya diri membaca buku cerita sendiri tanpa mengeja. Guru-gurunya sangat sabar dan komunikatif.', '2026-11-28', 'aktif'),
(2, 'Ayah Hendra Wijaya', 'Naira Azzahra', 'Bimbel SD', 'Reguler', 5, 'Suka sekali dengan laporan harian dan monthly report-nya. Orang tua jadi selalu tahu materi apa yang dipelajari anak hari itu.', '2026-11-29', 'aktif'),
(3, 'Ibu Maya Sari', 'Keyla Putri', 'Matematika & Bahasa Inggris', 'Trial Class', 5, 'Setelah ikut Trial Class liburan semester, Keyla langsung cocok dengan metode belajarnya yang fun dan langsung minta daftar paket 6 bulan.', '2026-07-10', 'aktif');

INSERT INTO `catatan_rapat` (`id`, `judul_rapat`, `tanggal_rapat`, `bulan`, `tahun`, `pimpinan_rapat`, `peserta`, `agenda`, `hasil_keputusan`, `tindak_lanjut`, `status`) VALUES
(1, 'Rapat Evaluasi Awal Bulan Desember 2026', '2026-12-01', 12, 2026, 'Irma Indriani (Owner)', 'Admin Ayu, Kak Sinta, Kak Bagas, Kak Nadya', '1. Evaluasi kedisiplinan & perkembangan siswa November\n2. Persiapan Trial Class Libur Semester 1\n3. Penambahan program SMP-SMA & Paket SPP', '1. Seluruh guru konsisten mengisi Monitor Harian dan Monthly Report tepat waktu.\n2. Membuka pendaftaran Trial Class Libur Semester 1 mulai pertengahan Desember.\n3. Mengaktifkan sistem Paket SPP & Cicilan untuk semua jenjang TK-SMA.', 'Admin menyebarkan flyer Paket SPP & info Trial Class ke wali murid via WhatsApp.', 'final');

INSERT INTO `materi_bank_soal` (`id`, `judul`, `jenis`, `jenjang`, `mata_pelajaran`, `tingkat_kesulitan`, `deskripsi`, `konten_ringkas`, `guru_id`, `pembuat_nama`, `status_review`, `catatan_admin`, `direview_oleh`) VALUES
(1, 'Bank Soal Pecahan & Soal Cerita Kelas 4-5 SD', 'Bank Soal', 'SD', 'Matematika', 'Menengah', 'Kumpulan 25 soal latihan operasi pecahan campuran dan soal cerita sehari-hari.', 'Bagian A: Penjumlahan & Pengurangan Pecahan (10 soal)\nBagian B: Perkalian & Pembagian Pecahan (8 soal)\nBagian C: Soal Cerita Aplikasi (7 soal)', 2, 'Kak Bagas Pratama', 'disetujui', 'Materi lengkap dan sesuai kurikulum SD, siap digunakan di kelas.', 'Ayu Desma Nawangsari'),
(2, 'Kartu Suku Kata Tertutup (ng, ny, kh)', 'Materi Ajar', 'TK-SD', 'Baca Tulis AHE', 'Dasar', 'Panduan media kartu kata untuk siswa Level 2.', 'Latihan pelafalan dan penggabungan suku kata tertutup dengan permainan tebak kartu.', 1, 'Kak Sinta Permata', 'menunggu_review', NULL, NULL);

INSERT INTO `trial_class` (`id`, `nama_siswa`, `kelas_saat_ini`, `sekolah`, `nama_ortu`, `no_hp_ortu`, `program_minat`, `semester`, `tahun`, `tanggal_pelaksanaan`, `jam_pelaksanaan`, `status_kehadiran`, `catatan_testimoni_ortu`, `rating_ortu`) VALUES
(1, 'Arka Pratama', 'TK B', 'TK Pertiwi', 'Ibu Lina', '628123450011', 'Baca Tulis AHE', 1, 2024, '2024-06-20', '09:00 - 10:30', 'lanjut_daftar', 'Anak senang dan betah di kelas.', 5),
(2, 'Dinda Kirana', '4 SD', 'SDN 1 Magetan', 'Ibu Santi', '628123450012', 'Matematika', 2, 2024, '2024-12-22', '10:00 - 11:30', 'lanjut_daftar', 'Penjelasan guru mudah dipahami anak.', 5),
(3, 'Farel Alvino', '7 SMP', 'SMPN 2 Magetan', 'Bapak Budi', '628123450013', 'Bahasa Inggris', 1, 2025, '2025-06-24', '14:00 - 15:30', 'hadir', 'Suasana kelas kondusif karena jumlah siswa dibatasi.', 5),
(4, 'Keyla Putri', '5 SD', 'SD Muhammadiyah', 'Ibu Maya Sari', '628123450014', 'Matematika & Bahasa Inggris', 2, 2025, '2025-12-23', '09:00 - 10:30', 'lanjut_daftar', 'Langsung cocok dan daftar paket 6 bulan.', 5),
(5, 'Gibran Mahendra', '10 SMA', 'SMAN 1 Magetan', 'Ibu Ratna', '628123450015', 'Bimbel SMA', 1, 2026, '2026-06-22', '15:00 - 16:30', 'lanjut_daftar', 'Materi persiapan ulangan sangat terstruktur.', 5),
(6, 'Kiana Azzahra', 'TK A', 'TK Aisyiyah', 'Bunda Tari', '628123450016', 'Baca Tulis AHE', 2, 2026, '2026-12-21', '09:00 - 10:30', 'terdaftar', NULL, NULL);

INSERT INTO `jadwal_pengganti`
  (`id`, `siswa_id`, `kelas_id`, `guru_id`, `tanggal_asal`, `hari_asal`, `alasan_tidak_masuk`, `tanggal_pengganti`, `hari_pengganti`, `jam_mulai`, `jam_selesai`, `ruangan`, `status_kehadiran`, `catatan`)
VALUES
  (1, 1, 1, 1, '2026-12-01', 'Selasa', 'Sakit demam ringan (izin orang tua)', '2026-12-05', 'Sabtu', '10:30:00', '11:30:00', 'Ruang Ceria 1', 'hadir', 'Alhamdulillah Alif hadir mengganti sesi Selasa dengan materi suku kata tertutup.'),
  (2, 2, 3, 2, '2026-12-03', 'Kamis', 'Acara keluarga di luar kota', '2026-12-06', 'Minggu', '09:30:00', '11:00:00', 'Ruang Pintar', 'terjadwal', 'Jadwal pengganti persiapan ulangan Matematika.');

SET FOREIGN_KEY_CHECKS = 1;
