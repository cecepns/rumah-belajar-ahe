import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, Wallet, Users } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect, AsyncApiSelect } from '@/components/AppSelect';
import { AppDatePicker } from '@/components/AppDatePicker';
import { KomponenGajiModal } from '@/components/KomponenGajiModal';
import { BULAN_ALL_OPTIONS } from '@/utils/options';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost, requestPut } from '@/utils/request';
import { NAMA_BULAN, formatRupiah, formatTanggal } from '@/utils/format';

const INITIAL_FORM = {
  nama: '',
  jabatan: 'Guru Pengajar',
  no_hp: '',
  alamat: '',
  skema_gaji: 'per_pertemuan',
  tarif_gaji: 35000,
  pendapatan_tambahan: 0,
  keterangan_tambahan: '',
  tanggal_gabung: new Date().toISOString().slice(0, 10),
  status: 'aktif',
  username: '',
  password: '',
};

const TAMBAHAN_JENIS_OPTIONS = [
  { value: 'pendapatan_tambahan', label: 'Pendapatan Tambahan (+)' },
  { value: 'bonus', label: 'Bonus (+)' },
];

export function GuruPage() {
  const now = new Date();
  const [activeTab, setActiveTab] = useState('guru'); // 'guru' | 'tambahan'

  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [skemaFilter, setSkemaFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  // State untuk Tab Pendapatan Tambahan Guru
  const [tambahanRows, setTambahanRows] = useState([]);
  const [tambahanPagination, setTambahanPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [tambahanLoading, setTambahanLoading] = useState(false);
  const [tambahanSearch, setTambahanSearch] = useState('');
  const debouncedTambahanSearch = useDebounce(tambahanSearch, 350);
  const [tambahanBulan, setTambahanBulan] = useState('');
  const [tambahanTahun, setTambahanTahun] = useState(now.getFullYear());
  const [tambahanGuruId, setTambahanGuruId] = useState('');
  const [tambahanModalOpen, setTambahanModalOpen] = useState(false);
  const [editingTambahan, setEditingTambahan] = useState(null);

  const fetchList = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      setError('');
      try {
        const res = await requestGet(API_ENDPOINTS.GURU.LIST, {
          page,
          limit,
          search: debouncedSearch,
          skema_gaji: skemaFilter,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, skemaFilter, pagination.limit]
  );

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [debouncedSearch, skemaFilter]);

  const fetchTambahan = useCallback(
    async (page = 1, limit = tambahanPagination.limit) => {
      setTambahanLoading(true);
      try {
        const res = await requestGet(API_ENDPOINTS.GAJI.KOMPONEN, {
          page,
          limit,
          search: debouncedTambahanSearch,
          bulan: tambahanBulan,
          tahun: tambahanBulan ? tambahanTahun : '',
          guru_id: tambahanGuruId,
          jenis: 'pendapatan_tambahan,bonus',
        });
        setTambahanRows(res.data || []);
        setTambahanPagination(res.pagination);
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setTambahanLoading(false);
      }
    },
    [debouncedTambahanSearch, tambahanBulan, tambahanTahun, tambahanGuruId, tambahanPagination.limit]
  );

  useEffect(() => {
    if (activeTab === 'tambahan') {
      fetchTambahan(1, tambahanPagination.limit);
    }
  }, [activeTab, debouncedTambahanSearch, tambahanBulan, tambahanTahun, tambahanGuruId]);

  const openCreate = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      nama: row.nama,
      jabatan: row.jabatan,
      no_hp: row.no_hp || '',
      alamat: row.alamat || '',
      skema_gaji: row.skema_gaji,
      tarif_gaji: row.tarif_gaji,
      pendapatan_tambahan: Number(row.pendapatan_tambahan || 0),
      keterangan_tambahan: row.keterangan_tambahan || '',
      tanggal_gabung: row.tanggal_gabung ? String(row.tanggal_gabung).slice(0, 10) : '',
      status: row.status,
      username: row.username || '',
      password: '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await requestPut(API_ENDPOINTS.GURU.DETAIL(editing.id), form);
        toast.success('Data guru diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.GURU.LIST, form);
        toast.success('Guru baru ditambahkan');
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
      title: 'Hapus Guru',
      message: `Hapus data ${row.nama}?`,
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.GURU.DETAIL(row.id));
          toast.success('Data guru dihapus');
          fetchList(pagination.page, pagination.limit);
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'nama',
      label: 'Guru / Karyawan',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.nama}</p>
          <p className="text-xs text-slate-400 font-mono">
            {r.nip} {r.username ? `• @${r.username}` : ''}
          </p>
        </div>
      ),
    },
    { key: 'jabatan', label: 'Jabatan' },
    { key: 'no_hp', label: 'No. HP / WA' },
    {
      key: 'skema_gaji',
      label: 'Skema & Tarif Gaji',
      render: (r) => (
        <div className="space-y-1">
          <StatusBadge status={r.skema_gaji} />
          <p className="text-xs font-bold text-slate-800 tabular-nums">
            {formatRupiah(r.tarif_gaji)} / {r.skema_gaji === 'harian' ? 'hari' : 'pertemuan'}
          </p>
        </div>
      ),
    },
    {
      key: 'pendapatan_tambahan',
      label: 'Pendapatan Tambahan Tetap',
      render: (r) =>
        Number(r.pendapatan_tambahan) > 0 ? (
          <div>
            <p className="text-xs font-bold text-emerald-700 tabular-nums">+{formatRupiah(r.pendapatan_tambahan)} / bln</p>
            {r.keterangan_tambahan && <p className="text-[11px] text-slate-500">{r.keterangan_tambahan}</p>}
          </div>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        ),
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
            onClick={() => {
              setTambahanGuruId(r.id);
              setActiveTab('tambahan');
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold"
            title="Kelola Pendapatan Tambahan Guru"
          >
            <Wallet className="w-3.5 h-3.5" />
            Tambahan
          </button>
          <button
            type="button"
            onClick={() => openEdit(r)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#7C1248] hover:bg-pink-50"
            title="Edit Data & Tunjangan Tetap Guru"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDelete(r)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Hapus Guru"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const tambahanColumns = [
    { key: 'tanggal', label: 'Tanggal', render: (r) => formatTanggal(r.tanggal) },
    {
      key: 'periode',
      label: 'Periode Gaji',
      render: (r) => (
        <span className="text-xs font-semibold text-slate-700">
          {NAMA_BULAN[(Number(r.bulan) || 1) - 1]} {r.tahun}
        </span>
      ),
    },
    {
      key: 'nama_guru',
      label: 'Guru / Karyawan',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.nama_guru}</p>
          <p className="text-xs text-slate-400 font-mono">{r.nip}</p>
        </div>
      ),
    },
    { key: 'jenis', label: 'Jenis', render: (r) => <StatusBadge status={r.jenis} /> },
    {
      key: 'nominal',
      label: 'Nominal',
      render: (r) => <span className="font-bold text-emerald-700 tabular-nums">+{formatRupiah(r.nominal)}</span>,
    },
    { key: 'keterangan', label: 'Keterangan', render: (r) => r.keterangan || <span className="text-slate-400">-</span> },
    {
      key: 'aksi',
      label: 'Aksi',
      className: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setEditingTambahan(r);
              setTambahanModalOpen(true);
            }}
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#7C1248] hover:bg-pink-50"
            title="Edit Pendapatan Tambahan"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              confirmToast({
                title: 'Hapus Pendapatan Tambahan',
                message: `Hapus pendapatan tambahan ${r.nama_guru} (${formatRupiah(r.nominal)})?`,
                onConfirm: async () => {
                  try {
                    await requestDelete(API_ENDPOINTS.GAJI.KOMPONEN_DETAIL(r.id));
                    toast.success('Pendapatan tambahan dihapus');
                    fetchTambahan(tambahanPagination.page, tambahanPagination.limit);
                  } catch (err) {
                    toast.error(getErrorMessage(err));
                  }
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

  return (
    <Layout title="Karyawan & Guru">
      <PageHeader
        title="Data Karyawan & Guru"
        subtitle="Kelola profil guru, tarif gaji pokok, serta pendapatan tambahan tetap maupun bulanan"
        actions={
          activeTab === 'guru' ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Tambah Guru
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditingTambahan(null);
                setTambahanModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Tambah Pendapatan Tambahan
            </button>
          )
        }
      />

      <div className="flex flex-wrap gap-2 mb-5">
        <button
          type="button"
          onClick={() => setActiveTab('guru')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
            activeTab === 'guru'
              ? 'bg-[#7C1248] text-white border-[#7C1248]'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Users className="w-4 h-4" />
          Daftar Karyawan &amp; Guru
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tambahan')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
            activeTab === 'tambahan'
              ? 'bg-[#7C1248] text-white border-[#7C1248]'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Wallet className="w-4 h-4" />
          Pendapatan Tambahan Guru
        </button>
      </div>

      {activeTab === 'guru' ? (
        <DataTable
          columns={columns}
          data={rows}
          loading={loading}
          error={error}
          onRetry={() => fetchList(pagination.page, pagination.limit)}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari nama, NIP, jabatan..."
          filters={
            <div className="w-44">
              <AppSelect
                value={skemaFilter}
                onChange={(val) => setSkemaFilter(val)}
                options={[
                  { value: '', label: 'Semua Skema Gaji' },
                  { value: 'harian', label: 'Harian' },
                  { value: 'per_pertemuan', label: 'Per Pertemuan' },
                ]}
              />
            </div>
          }
          pagination={pagination}
          onPageChange={(p) => fetchList(p, pagination.limit)}
          onLimitChange={(l) => fetchList(1, l)}
        />
      ) : (
        <DataTable
          columns={tambahanColumns}
          data={tambahanRows}
          loading={tambahanLoading}
          searchValue={tambahanSearch}
          onSearchChange={setTambahanSearch}
          searchPlaceholder="Cari nama guru atau keterangan..."
          filters={
            <>
              <div className="w-52">
                <AsyncApiSelect
                  endpoint={API_ENDPOINTS.GURU.LIST}
                  value={tambahanGuruId}
                  placeholder="Semua Guru"
                  mapOption={(g) => ({ value: g.id, label: `${g.nama} (${g.nip})`, data: g })}
                  onChange={(val) => setTambahanGuruId(val || '')}
                />
              </div>
              <div className="w-36">
                <AppSelect options={BULAN_ALL_OPTIONS} value={tambahanBulan} onChange={(val) => setTambahanBulan(val ? Number(val) : '')} />
              </div>
              {tambahanBulan && (
                <input
                  type="number"
                  value={tambahanTahun}
                  onChange={(e) => setTambahanTahun(Number(e.target.value))}
                  className="w-24 px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                />
              )}
            </>
          }
          pagination={tambahanPagination}
          onPageChange={(p) => fetchTambahan(p, tambahanPagination.limit)}
          onLimitChange={(l) => fetchTambahan(1, l)}
        />
      )}

      <KomponenGajiModal
        open={tambahanModalOpen}
        onClose={() => {
          setTambahanModalOpen(false);
          setEditingTambahan(null);
        }}
        editing={editingTambahan}
        defaultGuruId={tambahanGuruId}
        defaultJenis="pendapatan_tambahan"
        defaultBulan={tambahanBulan || now.getMonth() + 1}
        defaultTahun={tambahanTahun}
        jenisOptions={TAMBAHAN_JENIS_OPTIONS}
        titleCreate="Tambah Pendapatan Tambahan Guru"
        titleEdit="Edit Pendapatan Tambahan Guru"
        onSaved={() => fetchTambahan(1, tambahanPagination.limit)}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Data Guru' : 'Tambah Guru Baru'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Nama Lengkap" required>
            <input
              type="text"
              className={inputClass}
              value={form.nama}
              onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
              required
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Jabatan" required>
              <input
                type="text"
                className={inputClass}
                value={form.jabatan}
                onChange={(e) => setForm((f) => ({ ...f, jabatan: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="No. HP / WA">
              <input
                type="text"
                className={inputClass}
                value={form.no_hp}
                onChange={(e) => setForm((f) => ({ ...f, no_hp: e.target.value }))}
              />
            </FormField>
            <FormField label="Skema Perhitungan Gaji" required>
              <AppSelect
                value={form.skema_gaji}
                onChange={(val) => setForm((f) => ({ ...f, skema_gaji: val }))}
                options={[
                  { value: 'per_pertemuan', label: 'Per Pertemuan' },
                  { value: 'harian', label: 'Harian' },
                ]}
              />
            </FormField>
            <FormField label={form.skema_gaji === 'harian' ? 'Tarif per Hari (Rp)' : 'Tarif per Pertemuan (Rp)'} required>
              <input
                type="number"
                className={inputClass}
                value={form.tarif_gaji}
                onChange={(e) => setForm((f) => ({ ...f, tarif_gaji: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="Pendapatan Tambahan Tetap / Bulan (Rp)" hint="Otomatis ditambahkan ke rekap gaji tiap bulan (opsional).">
              <input
                type="number"
                min={0}
                className={inputClass}
                value={form.pendapatan_tambahan}
                onChange={(e) => setForm((f) => ({ ...f, pendapatan_tambahan: e.target.value }))}
              />
            </FormField>
            <FormField label="Keterangan Pendapatan Tambahan">
              <input
                type="text"
                placeholder="cth: Tunjangan transport / koordinator"
                className={inputClass}
                value={form.keterangan_tambahan}
                onChange={(e) => setForm((f) => ({ ...f, keterangan_tambahan: e.target.value }))}
              />
            </FormField>
            <FormField label="Tanggal Gabung">
              <AppDatePicker
                value={form.tanggal_gabung}
                onChange={(val) => setForm((f) => ({ ...f, tanggal_gabung: val }))}
              />
            </FormField>
            <FormField label="Status">
              <AppSelect
                value={form.status}
                onChange={(val) => setForm((f) => ({ ...f, status: val }))}
                options={[
                  { value: 'aktif', label: 'Aktif' },
                  { value: 'nonaktif', label: 'Nonaktif' },
                ]}
              />
            </FormField>
          </div>

          {!editing && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <FormField label="Buat Username Login (Opsional)">
                <input
                  type="text"
                  placeholder="cth: guru_nadya"
                  className={inputClass}
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                />
              </FormField>
              <FormField label="Password Awal">
                <input
                  type="password"
                  placeholder="Default: guru123"
                  className={inputClass}
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                />
              </FormField>
            </div>
          )}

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
              className="px-4 py-2 rounded-xl bg-[#7C1248] text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
