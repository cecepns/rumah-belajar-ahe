-- Migration: 006_add_promo_kegiatan_pendaftaran.sql
-- Tujuan: Menambahkan tabel foto_kegiatan, pendaftaran_siswa, kolom identitas siswa tambahan,
--         serta pengaturan profil promosi Rumah Belajar Anak Hebat.

USE `bimbel_anak_hebat`;

-- 1. Tambah kolom identitas siswa tambahan secara kondisional
DELIMITER $$

DROP PROCEDURE IF EXISTS `sp_migrate_siswa_identitas_tambahan`$$
CREATE PROCEDURE `sp_migrate_siswa_identitas_tambahan`()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'siswa' AND COLUMN_NAME = 'tempat_lahir') THEN
    ALTER TABLE `siswa` ADD COLUMN `tempat_lahir` VARCHAR(100) NULL AFTER `nama_panggilan`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'siswa' AND COLUMN_NAME = 'sekolah_asal') THEN
    ALTER TABLE `siswa` ADD COLUMN `sekolah_asal` VARCHAR(120) NULL AFTER `alamat`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'siswa' AND COLUMN_NAME = 'kelas_sekolah') THEN
    ALTER TABLE `siswa` ADD COLUMN `kelas_sekolah` VARCHAR(40) NULL AFTER `sekolah_asal`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'siswa' AND COLUMN_NAME = 'anak_ke') THEN
    ALTER TABLE `siswa` ADD COLUMN `anak_ke` VARCHAR(20) NULL AFTER `kelas_sekolah`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'siswa' AND COLUMN_NAME = 'nama_ayah') THEN
    ALTER TABLE `siswa` ADD COLUMN `nama_ayah` VARCHAR(120) NULL AFTER `nama_ortu`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'siswa' AND COLUMN_NAME = 'nama_ibu') THEN
    ALTER TABLE `siswa` ADD COLUMN `nama_ibu` VARCHAR(120) NULL AFTER `nama_ayah`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'siswa' AND COLUMN_NAME = 'pekerjaan_ortu') THEN
    ALTER TABLE `siswa` ADD COLUMN `pekerjaan_ortu` VARCHAR(120) NULL AFTER `no_hp_ortu`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'siswa' AND COLUMN_NAME = 'pernah_les') THEN
    ALTER TABLE `siswa` ADD COLUMN `pernah_les` ENUM('Ya', 'Tidak') NULL AFTER `pekerjaan_ortu`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'siswa' AND COLUMN_NAME = 'sumber_info') THEN
    ALTER TABLE `siswa` ADD COLUMN `sumber_info` VARCHAR(100) NULL AFTER `pernah_les`;
  END IF;
END$$

DELIMITER ;

CALL `sp_migrate_siswa_identitas_tambahan`();
DROP PROCEDURE IF EXISTS `sp_migrate_siswa_identitas_tambahan`;

-- 2. Tabel Foto Kegiatan
CREATE TABLE IF NOT EXISTS `foto_kegiatan` (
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

-- 3. Tabel Formulir Pendaftaran Siswa Baru (Public PSB)
CREATE TABLE IF NOT EXISTS `pendaftaran_siswa` (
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

-- 4. Pengaturan default untuk halaman promosi / tentang lembaga
INSERT IGNORE INTO `pengaturan_sistem` (`kunci`, `nilai`, `deskripsi`) VALUES
('tagline_lembaga', 'Belajar Nyaman, Ceria, dan Terarah dari TK hingga SMA', 'Tagline utama pada halaman promosi'),
('tentang_lembaga', 'Rumah Belajar Anak Hebat (AHE) menghadirkan pendampingan belajar dengan jumlah siswa terbatas per kelas agar setiap anak mendapat perhatian optimal. Mulai dari program Les Baca AHE, Calistung, Bimbel SD/SMP/SMA, hingga kelas khusus Bahasa Inggris dan Matematika, lengkap dengan laporan perkembangan berkala untuk orang tua.', 'Deskripsi sepintas tentang Rumah Belajar pada halaman promosi'),
('jam_operasional', 'Senin - Sabtu, 08.00 - 17.30 WIB', 'Jam operasional bimbingan belajar'),
('keunggulan_lembaga', 'Kelas kecil maks 5 siswa (Baca) & 8 siswa (Bimbel)|Metode AHE menyenangkan & mudah dipahami anak|Monitor belajar harian & rapor perkembangan bulanan|Pilihan paket hemat 1, 3, 6, hingga 12 bulan', 'Daftar poin keunggulan dipisahkan tanda |');
