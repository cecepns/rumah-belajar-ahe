-- Migration 010: Paket durasi pembayaran siswa & tanggal jatuh tempo berikutnya (support tgl 1-31)

ALTER TABLE `siswa`
  ADD COLUMN `paket_durasi_bulan` TINYINT NOT NULL DEFAULT 1 AFTER `spp_nominal`,
  ADD COLUMN `tanggal_jatuh_tempo_berikutnya` DATE NULL AFTER `paket_durasi_bulan`;
