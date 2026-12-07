-- Migration: 008_update_alamat_cs_lembaga.sql
-- Tujuan: Memperbarui alamat lembaga dan nomor WhatsApp admin/CS Rumah Belajar Anak Hebat
--         dari nilai default lama ke Cipanas - Cianjur dan 087821562185.

USE `bimbel_anak_hebat`;

INSERT INTO `pengaturan_sistem` (`kunci`, `nilai`, `deskripsi`) VALUES
  ('alamat_lembaga', 'Jln. Raya Tugaran No. 54 Cipanas - Cianjur, Jawa Barat', 'Alamat lengkap lembaga'),
  ('no_hp_lembaga', '6287821562185', 'Nomor WhatsApp resmi admin lembaga')
ON DUPLICATE KEY UPDATE
  `nilai` = CASE
    WHEN `kunci` = 'alamat_lembaga' AND (`nilai` IS NULL OR `nilai` = '' OR `nilai` = 'Jl. Pendidikan No. 10, Magetan' OR `nilai` = 'Magetan, Jawa Timur')
      THEN 'Jln. Raya Tugaran No. 54 Cipanas - Cianjur, Jawa Barat'
    WHEN `kunci` = 'no_hp_lembaga' AND (`nilai` IS NULL OR `nilai` = '' OR `nilai` = '6287868365496')
      THEN '6287821562185'
    ELSE `nilai`
  END;
