-- Migration 011: Pendapatan tambahan guru & status jam pulang absensi guru

ALTER TABLE `karyawan_guru`
  ADD COLUMN `pendapatan_tambahan` DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER `tarif_gaji`,
  ADD COLUMN `keterangan_tambahan` VARCHAR(255) NULL AFTER `pendapatan_tambahan`;

ALTER TABLE `komponen_gaji`
  MODIFY COLUMN `jenis` ENUM('bonus', 'pendapatan_tambahan', 'kasbon', 'potongan') NOT NULL;

ALTER TABLE `absensi_guru`
  ADD COLUMN `status_pulang` ENUM('pulang_awal', 'tepat_waktu', 'melebihi_jadwal') NULL DEFAULT NULL AFTER `menit_terlambat`,
  ADD COLUMN `menit_selisih_pulang` INT NOT NULL DEFAULT 0 AFTER `status_pulang`;
