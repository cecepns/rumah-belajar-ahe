import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect } from '@/components/AppSelect';
import { AppDatePicker } from '@/components/AppDatePicker';
import {
  BULAN_ALL_OPTIONS,
  KATEGORI_PENGELUARAN_FILTER_OPTIONS,
  KATEGORI_PENGELUARAN_OPTIONS,
} from '@/utils/options';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost, requestPut } from '@/utils/request';
import { NAMA_BULAN, formatRupiah, formatTanggal } from '@/utils/format';

export function PengeluaranPage() {
  const now = new Date();
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [totalNominal, setTotalNominal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [bulan, setBulan] = useState(now.getMonth() + 1);
  const [tahun, setTahun] = useState(now.getFullYear());
  const [kategoriFilter, setKategoriFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    tanggal: now.toISOString().slice(0, 10),
    kategori: 'Operasional',
    deskripsi: '',
    nominal: '',
  });
  const [saving, setSaving] = useState(false);

  const fetchList = useCallback(
    async (page = 1, limit = pagination.limit, overrideBulan = bulan, overrideTahun = tahun) => {
      setLoading(true);
      try {
        const res = await requestGet(API_ENDPOINTS.PENGELUARAN.LIST, {
          page,
          limit,
          search: debouncedSearch,
          bulan: overrideBulan || '',
          tahun: overrideBulan ? overrideTahun : '',
          kategori: kategoriFilter,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
        setTotalNominal(Number(res.total_nominal || 0));
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, bulan, tahun, kategoriFilter, pagination.limit]
  );

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [debouncedSearch, bulan, tahun, kategoriFilter]);

  const openCreate = () => {
    setEditing(null);
    const defaultDate =
      bulan && tahun
        ? `${tahun}-${String(bulan).padStart(2, '0')}-${String(
            Math.min(now.getDate(), new Date(tahun, bulan, 0).getDate())
          ).padStart(2, '0')}`
        : new Date().toISOString().slice(0, 10);
    setForm({
      tanggal: defaultDate,
      kategori: kategoriFilter || 'Operasional',
      deskripsi: '',
      nominal: '',
    });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      tanggal: row.tanggal ? String(row.tanggal).slice(0, 10) : '',
      kategori: row.kategori || 'Operasional',
      deskripsi: row.deskripsi || '',
      nominal: row.nominal || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await requestPut(API_ENDPOINTS.PENGELUARAN.DETAIL(editing.id), form);
        toast.success('Pengeluaran diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.PENGELUARAN.LIST, form);
        toast.success('Pengeluaran dicatat');
      }
      setModalOpen(false);
      setEditing(null);

      // Jika input pengeluaran bulan sebelumnya, otomatis arahkan filter ke bulan/tahun yang diinput agar langsung terlihat
      const tParts = String(form.tanggal || '').slice(0, 10).split('-').map(Number);
      const savedYear = tParts[0];
      const savedMonth = tParts[1];
      if (bulan && savedMonth && savedYear && (savedMonth !== Number(bulan) || savedYear !== Number(tahun))) {
        setBulan(savedMonth);
        setTahun(savedYear);
        toast(`Menampilkan periode ${NAMA_BULAN[savedMonth - 1]} ${savedYear}`, { icon: '📅' });
      } else {
        fetchList(editing ? pagination.page : 1, pagination.limit);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'tanggal', label: 'Tanggal', render: (r) => formatTanggal(r.tanggal) },
    {
      key: 'kategori',
      label: 'Kategori',
      render: (r) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
          {r.kategori}
        </span>
      ),
    },
    { key: 'deskripsi', label: 'Keterangan' },
    {
      key: 'nominal',
      label: 'Nominal',
      render: (r) => <span className="font-bold text-rose-600 tabular-nums">{formatRupiah(r.nominal)}</span>,
    },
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
            title="Edit Pengeluaran"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              confirmToast({
                title: 'Hapus Pengeluaran',
                message: `Hapus catatan ${r.deskripsi}?`,
                onConfirm: async () => {
                  await requestDelete(API_ENDPOINTS.PENGELUARAN.DETAIL(r.id));
                  toast.success('Dihapus');
                  fetchList(pagination.page, pagination.limit);
                },
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Hapus"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const kategoriModalOptions = KATEGORI_PENGELUARAN_OPTIONS.some((o) => o.value === form.kategori)
    ? KATEGORI_PENGELUARAN_OPTIONS
    : [{ value: form.kategori, label: form.kategori }, ...KATEGORI_PENGELUARAN_OPTIONS];

  return (
    <Layout title="Pengeluaran Unit">
      <PageHeader
        title="Pengeluaran Unit Operasional"
        subtitle="Catat pengeluaran operasional harian maupun bulan-bulan sebelumnya agar terhitung di laporan Laba Rugi"
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Catat Pengeluaran
          </button>
        }
      />

      <div className="mb-4 bg-white rounded-2xl border border-slate-200/80 px-5 py-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500">
          Total pengeluaran pada filter{' '}
          <strong className="text-slate-800">
            {bulan ? `${NAMA_BULAN[bulan - 1]} ${tahun}` : 'Semua Periode'}
            {kategoriFilter ? ` • ${kategoriFilter}` : ''}
          </strong>
        </div>
        <div className="text-base font-extrabold text-rose-600 tabular-nums">{formatRupiah(totalNominal)}</div>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari deskripsi atau kategori..."
        filters={
          <>
            <div className="w-44">
              <AppSelect
                options={KATEGORI_PENGELUARAN_FILTER_OPTIONS}
                value={kategoriFilter}
                onChange={(val) => setKategoriFilter(val)}
              />
            </div>
            <div className="w-40">
              <AppSelect
                options={BULAN_ALL_OPTIONS}
                value={bulan}
                onChange={(val) => setBulan(val ? Number(val) : '')}
              />
            </div>
            {bulan && (
              <input
                type="number"
                value={tahun}
                onChange={(e) => setTahun(Number(e.target.value))}
                className="w-24 px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              />
            )}
          </>
        }
        pagination={pagination}
        onPageChange={(p) => fetchList(p, pagination.limit)}
        onLimitChange={(l) => fetchList(1, l)}
      />

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={editing ? 'Edit Pengeluaran Unit' : 'Catat Pengeluaran Unit'}
        size="sm"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField
            label="Tanggal"
            required
            hint="Bisa pilih tanggal di bulan-bulan sebelumnya untuk melengkapi rekap & laporan laba rugi."
          >
            <AppDatePicker value={form.tanggal} onChange={(val) => setForm((f) => ({ ...f, tanggal: val }))} required />
          </FormField>
          <FormField label="Kategori" required>
            <AppSelect
              value={form.kategori}
              onChange={(val) => setForm((f) => ({ ...f, kategori: val }))}
              options={kategoriModalOptions}
            />
          </FormField>
          <FormField label="Deskripsi" required>
            <input
              type="text"
              placeholder="Contoh: Bayar listrik bulan Agustus / Kasbon guru"
              className={inputClass}
              value={form.deskripsi}
              onChange={(e) => setForm((f) => ({ ...f, deskripsi: e.target.value }))}
              required
            />
          </FormField>
          <FormField label="Nominal (Rp)" required>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={form.nominal}
              onChange={(e) => setForm((f) => ({ ...f, nominal: e.target.value }))}
              required
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditing(null);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
