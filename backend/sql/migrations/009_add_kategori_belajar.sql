-- Migration: 009_add_kategori_belajar.sql
-- Tujuan: Mengubah kolom kategori pada program & kelas dari ENUM menjadi VARCHAR(80)
--         dan menambahkan tabel master kategori_belajar agar kategori program & kelas
--         dapat ditambah, diedit, dan dihapus dari admin.

USE `bimbel_anak_hebat`;

CREATE TABLE IF NOT EXISTS `kategori_belajar` (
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

ALTER TABLE `program` MODIFY COLUMN `kategori` VARCHAR(80) NOT NULL DEFAULT 'baca';
ALTER TABLE `kelas` MODIFY COLUMN `kategori` VARCHAR(80) NOT NULL DEFAULT 'baca';

INSERT IGNORE INTO `kategori_belajar` (`kode`, `nama`, `jenis`, `kapasitas_default`, `keterangan`, `status`) VALUES
('baca', 'Kelas Baca', 'semua', 5, 'Kelas membaca metode AHE (default maks 5 siswa)', 'aktif'),
('bimbel', 'Kelas Bimbel', 'semua', 8, 'Kelas bimbingan belajar reguler (default maks 8 siswa)', 'aktif');
