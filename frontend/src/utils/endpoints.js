export const API_ENDPOINTS = {
  HEALTH: '/health',
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    PROFILE: '/auth/profile',
  },
  DASHBOARD: '/dashboard',
  SISWA: {
    LIST: '/siswa',
    DETAIL: (id) => `/siswa/${id}`,
  },
  GURU: {
    LIST: '/guru',
    DETAIL: (id) => `/guru/${id}`,
  },
  PROGRAM: {
    LIST: '/program',
    DETAIL: (id) => `/program/${id}`,
  },
  KATEGORI: {
    LIST: '/kategori',
    DETAIL: (id) => `/kategori/${id}`,
  },
  KELAS: {
    LIST: '/kelas',
    DETAIL: (id) => `/kelas/${id}`,
  },
  JADWAL: {
    LIST: '/jadwal',
    DETAIL: (id) => `/jadwal/${id}`,
  },
  JADWAL_PENGGANTI: {
    LIST: '/jadwal-pengganti',
    DETAIL: (id) => `/jadwal-pengganti/${id}`,
  },
  ABSENSI_GURU: {
    LIST: '/absensi-guru',
    DETAIL: (id) => `/absensi-guru/${id}`,
    HARI_INI: '/absensi-guru/hari-ini',
    CHECK_IN: '/absensi-guru/check-in',
    CHECK_OUT: '/absensi-guru/check-out',
    LEADERBOARD: '/absensi-guru/leaderboard',
  },
  IZIN: {
    LIST: '/izin',
    STATUS: (id) => `/izin/${id}/status`,
  },
  HARI_LIBUR: {
    LIST: '/hari-libur',
    DETAIL: (id) => `/hari-libur/${id}`,
  },
  MONITOR_HARIAN: {
    LIST: '/monitor-harian',
    DETAIL: (id) => `/monitor-harian/${id}`,
  },
  ABSENSI_SISWA: {
    LIST: '/absensi-siswa',
    DETAIL: (id) => `/absensi-siswa/${id}`,
  },
  PERKEMBANGAN: {
    LIST: '/perkembangan',
    DETAIL: (id) => `/perkembangan/${id}`,
    KRITERIA: '/kriteria-perkembangan',
    KRITERIA_DETAIL: (id) => `/kriteria-perkembangan/${id}`,
    KRITERIA_BATCH: '/kriteria-perkembangan/batch',
  },
  PEMBAYARAN: {
    LIST: '/pembayaran',
    DETAIL: (id) => `/pembayaran/${id}`,
  },
  PAKET_SPP: {
    LIST: '/paket-spp',
    DETAIL: (id) => `/paket-spp/${id}`,
  },
  LANGGANAN_PAKET: {
    LIST: '/langganan-paket',
    DETAIL: (id) => `/langganan-paket/${id}`,
    BAYAR: (id) => `/langganan-paket/${id}/bayar`,
  },
  JATUH_TEMPO: '/jatuh-tempo',
  PENGELUARAN: {
    LIST: '/pengeluaran',
    DETAIL: (id) => `/pengeluaran/${id}`,
  },
  GAJI: {
    KOMPONEN: '/gaji/komponen',
    KOMPONEN_DETAIL: (id) => `/gaji/komponen/${id}`,
    REKAP: '/gaji/rekap',
    PROSES: '/gaji/proses',
    REGISTER: '/gaji/register',
  },
  TARGET: '/target',
  ASET_MODAL: {
    LIST: '/aset-modal',
    DETAIL: (id) => `/aset-modal/${id}`,
  },
  MODUL: {
    LIST: '/modul',
    DETAIL: (id) => `/modul/${id}`,
    TRANSAKSI: '/transaksi-modul',
    LUNASI: (id) => `/transaksi-modul/${id}/lunasi`,
  },
  LAPORAN: {
    LABA_RUGI: '/laporan/laba-rugi',
    CASHFLOW_HARIAN: '/laporan/cashflow-harian',
  },
  ORTU: {
    DASHBOARD: '/ortu/dashboard',
    KEHADIRAN: '/ortu/kehadiran',
    PEMBAYARAN: '/ortu/pembayaran',
    PERKEMBANGAN: '/ortu/perkembangan',
  },
  PENGATURAN: '/pengaturan',
  SOP: {
    LIST: '/sop',
    DETAIL: (id) => `/sop/${id}`,
  },
  PRESTASI: {
    LIST: '/prestasi',
    DETAIL: (id) => `/prestasi/${id}`,
  },
  TESTIMONI: {
    LIST: '/testimoni',
    DETAIL: (id) => `/testimoni/${id}`,
  },
  RAPAT: {
    LIST: '/rapat',
    DETAIL: (id) => `/rapat/${id}`,
  },
  MATERI_SOAL: {
    LIST: '/materi-soal',
    DETAIL: (id) => `/materi-soal/${id}`,
    REVIEW: (id) => `/materi-soal/${id}/review`,
  },
  TRIAL_CLASS: {
    LIST: '/trial-class',
    DETAIL: (id) => `/trial-class/${id}`,
    STATS: '/trial-class/stats',
  },
  PUBLIC: {
    PROMO: '/public/promo',
    PENDAFTARAN: '/public/pendaftaran',
  },
  FOTO_KEGIATAN: {
    LIST: '/foto-kegiatan',
    DETAIL: (id) => `/foto-kegiatan/${id}`,
  },
  PENDAFTARAN: {
    LIST: '/pendaftaran',
    DETAIL: (id) => `/pendaftaran/${id}`,
    TERIMA: (id) => `/pendaftaran/${id}/terima`,
  },
  USERS: {
    LIST: '/users',
    DETAIL: (id) => `/users/${id}`,
  },
  LOGS: '/logs',
};
