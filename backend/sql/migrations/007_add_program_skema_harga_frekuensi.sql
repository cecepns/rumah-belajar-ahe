-- Migration: 007_add_program_skema_harga_frekuensi.sql
-- Tujuan: Menambahkan skema harga bertingkat per frekuensi pertemuan (1x, 2x, 3x seminggu)
--         dan durasi (1, 3, 6, 12 bulan) pada tabel program serta frekuensi_pertemuan pada pendaftaran_siswa.

USE `bimbel_anak_hebat`;

DELIMITER $$

DROP PROCEDURE IF EXISTS `sp_migrate_program_skema_harga`$$
CREATE PROCEDURE `sp_migrate_program_skema_harga`()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'program' AND COLUMN_NAME = 'skema_harga'
  ) THEN
    ALTER TABLE `program`
      ADD COLUMN `skema_harga` LONGTEXT NULL AFTER `biaya_spp`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pendaftaran_siswa' AND COLUMN_NAME = 'frekuensi_pertemuan'
  ) THEN
    ALTER TABLE `pendaftaran_siswa`
      ADD COLUMN `frekuensi_pertemuan` VARCHAR(40) NULL AFTER `program_diikuti`;
  END IF;
END$$

DELIMITER ;

CALL `sp_migrate_program_skema_harga`();
DROP PROCEDURE IF EXISTS `sp_migrate_program_skema_harga`;
