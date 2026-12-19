import { NAMA_BULAN } from './format';

export const BULAN_OPTIONS = NAMA_BULAN.map((nama, idx) => ({
  value: idx + 1,
  label: nama,
}));

export const BULAN_ALL_OPTIONS = [
  { value: '', label: 'Semua Bulan' },
  ...BULAN_OPTIONS,
];

export const LIMIT_OPTIONS = [10, 25, 50, 100].map((v) => ({
  value: v,
  label: String(v),
}));

export const JENJANG_OPTIONS = [
  { value: 'TK', label: 'Bimbel TK' },
  { value: 'SD', label: 'Bimbel SD' },
  { value: 'SMP', label: 'Bimbel SMP' },
  { value: 'SMA', label: 'Bimbel SMA' },
  { value: 'Matematika', label: 'Matematika' },
  { value: 'Bahasa Inggris', label: 'Bahasa Inggris' },
  { value: 'TK-SD', label: 'Baca AHE (TK - SD)' },
  { value: 'TK-SMA', label: 'Semua Jenjang (TK - SMA)' },
];

export const DEFAULT_SKEMA_HARGA = [
  { pertemuan: 1, aktif: false, bulan_1: 0, bulan_3: 0, bulan_6: 0, bulan_12: 0 },
  { pertemuan: 2, aktif: false, bulan_1: 0, bulan_3: 0, bulan_6: 0, bulan_12: 0 },
  { pertemuan: 3, aktif: true, bulan_1: 0, bulan_3: 0, bulan_6: 0, bulan_12: 0 },
];

export function parseSkemaHarga(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return [];
    }
  }
  return list
    .map((it) => ({
      pertemuan: Number(it?.pertemuan) || 1,
      aktif: Boolean(it?.aktif),
      bulan_1: Number(it?.bulan_1) || 0,
      bulan_3: Number(it?.bulan_3) || 0,
      bulan_6: Number(it?.bulan_6) || 0,
      bulan_12: Number(it?.bulan_12) || 0,
    }))
    .filter((it) => it.aktif && (it.bulan_1 > 0 || it.bulan_3 > 0 || it.bulan_6 > 0 || it.bulan_12 > 0))
    .sort((a, b) => a.pertemuan - b.pertemuan);
}

export const JENJANG_FILTER_OPTIONS = [
  { value: '', label: 'Semua Jenjang & Mapel' },
  ...JENJANG_OPTIONS,
];

export const KATEGORI_PENGELUARAN_OPTIONS = [
  { value: 'Operasional', label: 'Operasional' },
  { value: 'Kasbon Guru', label: 'Kasbon Guru' },
  { value: 'Internet', label: 'Internet' },
  { value: 'Ronda', label: 'Ronda' },
  { value: 'Listrik', label: 'Listrik' },
  { value: 'Kontrakan', label: 'Kontrakan' },
  { value: 'Sedekah', label: 'Sedekah' },
  { value: 'Biaya Promosi', label: 'Biaya Promosi' },
  { value: 'Utilitas', label: 'Utilitas (Listrik, Internet, Air)' },
  { value: 'Sewa & Kebersihan', label: 'Sewa & Kebersihan' },
  { value: 'Perlengkapan Belajar', label: 'Perlengkapan Belajar' },
  { value: 'Lainnya', label: 'Lainnya' },
];

export const KATEGORI_PENGELUARAN_FILTER_OPTIONS = [
  { value: '', label: 'Semua Kategori' },
  ...KATEGORI_PENGELUARAN_OPTIONS,
];
