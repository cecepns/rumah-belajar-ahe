import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Calculator, ExternalLink, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { KategoriManagerModal } from '@/components/KategoriManagerModal';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect } from '@/components/AppSelect';
import {
  DEFAULT_SKEMA_HARGA,
  JENJANG_FILTER_OPTIONS,
  JENJANG_OPTIONS,
  parseSkemaHarga,
} from '@/utils/options';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost, requestPut } from '@/utils/request';
import { formatRupiah } from '@/utils/format';

function buildEditableSkema(raw, fallbackMonthly = 0) {
  const existing = parseSkemaHarga(raw);
  return [1, 2, 3].map((p) => {
    const found = existing.find((x) => x.pertemuan === p);
    if (found) return { ...found, aktif: true };
    if (existing.length === 0 && p === 3 && Number(fallbackMonthly) > 0) {
      return {
        pertemuan: p,
        aktif: true,
        bulan_1: Number(fallbackMonthly),
        bulan_3: 0,
        bulan_6: 0,
        bulan_12: 0,
      };
    }
    return {
      ...(DEFAULT_SKEMA_HARGA.find((d) => d.pertemuan === p) || {
        pertemuan: p,
        aktif: false,
        bulan_1: 0,
        bulan_3: 0,
        bulan_6: 0,
        bulan_12: 0,
      }),
      aktif: false,
    };
  });
}

const INITIAL_FORM = {
  kode: '',
  nama_program: '',
  kategori: 'baca',
  jenjang: 'TK-SD',
  kapasitas_default: 5,
  biaya_daftar: 150000,
  biaya_spp: 225000,
  skema_harga: buildEditableSkema(null, 0),
  deskripsi: '',
  status: 'aktif',
};

export function ProgramPage() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [jenjangFilter, setJenjangFilter] = useState('');
  const [kategoriFilter, setKategoriFilter] = useState('');
  const [kategoris, setKategoris] = useState([]);
  const [kategoriModalOpen, setKategoriModalOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const fetchKategoris = useCallback(async () => {
    try {
      const res = await requestGet(API_ENDPOINTS.KATEGORI.LIST, { limit: 100, jenis: 'program' });
      setKategoris(res.data || []);
    } catch {
      // Fallback handled below
    }
  }, []);

  useEffect(() => {
    fetchKategoris();
  }, [fetchKategoris]);

  const kategoriMap = useMemo(() => {
    const map = {};
    kategoris.forEach((k) => {
      map[k.kode] = k;
    });
    return map;
  }, [kategoris]);

  const activeKategoriOptions = useMemo(() => {
    const actives = kategoris.filter((k) => k.status === 'aktif');
    if (actives.length === 0) {
      return [
        { value: 'baca', label: 'Kelas Baca (Maks 5)' },
        { value: 'bimbel', label: 'Kelas Bimbel (Maks 8)' },
      ];
    }
    return actives.map((k) => ({
      value: k.kode,
      label: `${k.nama} (Maks ${k.kapasitas_default})`,
    }));
  }, [kategoris]);

  const fetchList = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      setError('');
      try {
        const res = await requestGet(API_ENDPOINTS.PROGRAM.LIST, {
          page,
          limit,
          search: debouncedSearch,
          jenjang: jenjangFilter,
          kategori: kategoriFilter,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, jenjangFilter, kategoriFilter, pagination.limit]
  );

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [debouncedSearch, jenjangFilter, kategoriFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...INITIAL_FORM,
      skema_harga: buildEditableSkema(null, 225000),
    });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      kode: row.kode,
      nama_program: row.nama_program,
      kategori: row.kategori,
      jenjang: row.jenjang || 'TK-SD',
      kapasitas_default: row.kapasitas_default,
      biaya_daftar: row.biaya_daftar,
      biaya_spp: row.biaya_spp,
      skema_harga: buildEditableSkema(row.skema_harga, row.biaya_spp),
      deskripsi: row.deskripsi || '',
      status: row.status || 'aktif',
    });
    setModalOpen(true);
  };

  const updateSkemaRow = (pertemuan, patch) => {
    setForm((f) => {
      const next = (f.skema_harga || []).map((item) =>
        item.pertemuan === pertemuan ? { ...item, ...patch } : item
      );
      const activeMonthlyPrices = next
        .filter((x) => x.aktif && Number(x.bulan_1) > 0)
        .map((x) => Number(x.bulan_1));
      return {
        ...f,
        skema_harga: next,
        biaya_spp: activeMonthlyPrices.length > 0 ? Math.min(...activeMonthlyPrices) : f.biaya_spp,
      };
    });
  };

  const handleAutoFillRow = (pertemuan) => {
    const row = (form.skema_harga || []).find((x) => x.pertemuan === pertemuan);
    const base = Number(row?.bulan_1) || 0;
    if (base <= 0) {
      toast.error(`Isi harga 1 Bulan untuk ${pertemuan}x/minggu terlebih dahulu`);
      return;
    }
    updateSkemaRow(pertemuan, {
      aktif: true,
      bulan_3: base * 3,
      bulan_6: base * 6,
      bulan_12: base * 12,
    });
    toast.success(`Harga 3, 6, 12 bulan untuk ${pertemuan}x/minggu terisi otomatis`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        skema_harga: (form.skema_harga || []).filter(
          (x) => x.aktif && (Number(x.bulan_1) > 0 || Number(x.bulan_3) > 0 || Number(x.bulan_6) > 0 || Number(x.bulan_12) > 0)
        ),
      };
      if (editing) {
        await requestPut(API_ENDPOINTS.PROGRAM.DETAIL(editing.id), payload);
        toast.success('Program diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.PROGRAM.LIST, payload);
        toast.success('Program ditambahkan');
      }
      setModalOpen(false);
      fetchList(pagination.page, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Program',
      message: `Hapus program ${row.nama_program}?`,
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.PROGRAM.DETAIL(row.id));
          toast.success('Program dihapus');
          fetchList(pagination.page, pagination.limit);
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'nama_program',
      label: 'Program Belajar',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.nama_program}</p>
          <p className="text-xs text-slate-400 font-mono">{r.kode}</p>
        </div>
      ),
    },
    {
      key: 'kategori',
      label: 'Kategori',
      render: (r) => <StatusBadge status={r.kategori} label={kategoriMap[r.kategori]?.nama} />,
    },
    {
      key: 'jenjang',
      label: 'Materi / Jenjang',
      render: (r) => (
        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
          {r.jenjang || 'TK-SD'}
        </span>
      ),
    },
    {
      key: 'kapasitas_default',
      label: 'Maks Siswa',
      render: (r) => <span className="font-semibold tabular-nums">{r.kapasitas_default} siswa</span>,
    },
    {
      key: 'biaya_daftar',
      label: 'Biaya Daftar',
      render: (r) => <span className="tabular-nums">{formatRupiah(r.biaya_daftar)}</span>,
    },
    {
      key: 'biaya_spp',
      label: 'SPP & Variasi Pertemuan',
      render: (r) => {
        const skema = parseSkemaHarga(r.skema_harga);
        return (
          <div>
            <span className="font-bold text-[#7C1248] tabular-nums">{formatRupiah(r.biaya_spp)}</span>
            {skema.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {skema.map((s) => (
                  <span
                    key={s.pertemuan}
                    className="inline-flex px-1.5 py-0.5 rounded bg-pink-50 text-[#7C1248] text-[10px] font-semibold border border-pink-200 tabular-nums"
                  >
                    {s.pertemuan}x: {formatRupiah(s.bulan_1)}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      },
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'aksi',
      label: 'Aksi',
      className: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => openEdit(r)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#7C1248] hover:bg-pink-50"
            title="Edit Program"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDelete(r)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Hapus Program"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <Layout title="Program & Master Biaya">
      <PageHeader
        title="Program & Master Biaya"
        subtitle="Atur materi belajar, biaya pendaftaran, serta variasi harga berdasarkan jumlah pertemuan (1x, 2x, 3x/minggu) dan durasi 1, 3, 6, 12 bulan"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/promo"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-pink-200 bg-pink-50 hover:bg-pink-100 text-[#7C1248] text-sm font-semibold"
            >
              <ExternalLink className="w-4 h-4" />
              Halaman Promosi
            </Link>
            <button
              type="button"
              onClick={() => setKategoriModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
            >
              <Tags className="w-4 h-4" />
              Kelola Kategori
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Tambah Program
            </button>
          </div>
        }
      />

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        error={error}
        onRetry={() => fetchList(pagination.page, pagination.limit)}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari kode atau nama program..."
        filters={
          <>
            <div className="w-44">
              <AppSelect
                options={[
                  { value: '', label: 'Semua Kategori' },
                  ...kategoris.map((k) => ({ value: k.kode, label: k.nama })),
                ]}
                value={kategoriFilter}
                onChange={(val) => setKategoriFilter(val)}
              />
            </div>
            <div className="w-52">
              <AppSelect
                options={JENJANG_FILTER_OPTIONS}
                value={jenjangFilter}
                onChange={(val) => setJenjangFilter(val)}
              />
            </div>
          </>
        }
        pagination={pagination}
        onPageChange={(p) => fetchList(p, pagination.limit)}
        onLimitChange={(l) => fetchList(1, l)}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Program' : 'Tambah Program'}
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Kode Program" required>
              <input
                type="text"
                className={inputClass}
                value={form.kode}
                onChange={(e) => setForm((f) => ({ ...f, kode: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="Kategori" required>
              <AppSelect
                value={form.kategori}
                onChange={(val) =>
                  setForm((f) => ({
                    ...f,
                    kategori: val,
                    kapasitas_default: kategoriMap[val]?.kapasitas_default || (val === 'bimbel' ? 8 : 5),
                  }))
                }
                options={activeKategoriOptions}
              />
              <button
                type="button"
                onClick={() => setKategoriModalOpen(true)}
                className="mt-1 text-[11px] font-semibold text-[#7C1248] hover:underline"
              >
                + Tambah / Edit Kategori
              </button>
            </FormField>
            <FormField label="Status Tampil">
              <AppSelect
                value={form.status}
                onChange={(val) => setForm((f) => ({ ...f, status: val }))}
                options={[
                  { value: 'aktif', label: 'Aktif (Tampil di Promo)' },
                  { value: 'nonaktif', label: 'Nonaktif (Sembunyikan)' },
                ]}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Program" required>
              <input
                type="text"
                className={inputClass}
                value={form.nama_program}
                onChange={(e) => setForm((f) => ({ ...f, nama_program: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="Materi / Jenjang" required>
              <AppSelect
                options={JENJANG_OPTIONS}
                value={form.jenjang}
                onChange={(val) => setForm((f) => ({ ...f, jenjang: val }))}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Kapasitas Default (Siswa)">
              <input
                type="number"
                className={inputClass}
                value={form.kapasitas_default}
                onChange={(e) => setForm((f) => ({ ...f, kapasitas_default: e.target.value }))}
              />
            </FormField>
            <FormField label="Biaya Daftar (Rp)">
              <input
                type="number"
                className={inputClass}
                value={form.biaya_daftar}
                onChange={(e) => setForm((f) => ({ ...f, biaya_daftar: e.target.value }))}
              />
            </FormField>
            <FormField label="Biaya SPP Mulai / Default (Rp)" required>
              <input
                type="number"
                className={inputClass}
                value={form.biaya_spp}
                onChange={(e) => setForm((f) => ({ ...f, biaya_spp: e.target.value }))}
                required
              />
            </FormField>
          </div>

          {/* Skema Harga Pertemuan x Paket Bulan */}
          <div className="rounded-2xl border border-pink-200 bg-pink-50/40 p-4 space-y-3">
            <div>
              <h4 className="text-xs font-extrabold text-[#7C1248] uppercase tracking-wider">
                Skema Harga per Pertemuan &amp; Paket Bulan (1, 3, 6, 12 Bulan)
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Centang jumlah pertemuan per minggu yang tersedia, lalu isi nominal SPP paket 1, 3, 6, dan 12 bulan (bisa klik tombol Hitung untuk isi otomatis ×3, ×6, ×12 lalu sesuaikan jika ada diskon).
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="text-left text-slate-600 border-b border-pink-200/80">
                    <th className="py-2 pr-2 font-bold">Pertemuan</th>
                    <th className="py-2 px-1.5 font-bold">1 Bulan (Rp)</th>
                    <th className="py-2 px-1.5 font-bold">3 Bulan (Rp)</th>
                    <th className="py-2 px-1.5 font-bold">6 Bulan (Rp)</th>
                    <th className="py-2 px-1.5 font-bold">12 Bulan (Rp)</th>
                    <th className="py-2 pl-1.5 text-right font-bold">Bantu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pink-100">
                  {(form.skema_harga || []).map((row) => (
                    <tr key={row.pertemuan} className={row.aktif ? '' : 'opacity-55'}>
                      <td className="py-2 pr-2 whitespace-nowrap">
                        <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.aktif}
                            onChange={(e) => updateSkemaRow(row.pertemuan, { aktif: e.target.checked })}
                            className="w-4 h-4 accent-[#7C1248]"
                          />
                          {row.pertemuan}x / minggu
                        </label>
                      </td>
                      {['bulan_1', 'bulan_3', 'bulan_6', 'bulan_12'].map((field) => (
                        <td key={field} className="py-1.5 px-1.5">
                          <input
                            type="number"
                            min={0}
                            disabled={!row.aktif}
                            value={row[field] || ''}
                            placeholder="0"
                            onChange={(e) =>
                              updateSkemaRow(row.pertemuan, { [field]: Number(e.target.value) || 0 })
                            }
                            className="w-24 sm:w-28 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 tabular-nums"
                          />
                        </td>
                      ))}
                      <td className="py-1.5 pl-1.5 text-right">
                        <button
                          type="button"
                          disabled={!row.aktif}
                          onClick={() => handleAutoFillRow(row.pertemuan)}
                          title="Isi otomatis 3/6/12 bulan dari harga 1 bulan"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-pink-200 text-[#7C1248] hover:bg-pink-100 text-[11px] font-semibold disabled:opacity-40"
                        >
                          <Calculator className="w-3 h-3" />
                          ×3/6/12
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <FormField label="Deskripsi / Catatan Program (Enter untuk baris baru)">
            <textarea
              rows={4}
              className={inputClass}
              placeholder={'Contoh:\n- Pembayaran awal Rp 320.000\n- Les seminggu 3x\n- Pergantian jadwal hanya di bulan berjalan'}
              value={form.deskripsi}
              onChange={(e) => setForm((f) => ({ ...f, deskripsi: e.target.value }))}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      <KategoriManagerModal
        open={kategoriModalOpen}
        onClose={() => setKategoriModalOpen(false)}
        defaultJenis="program"
        onUpdated={fetchKategoris}
      />
    </Layout>
  );
}
