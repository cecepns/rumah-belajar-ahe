import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect, AsyncApiSelect } from '@/components/AppSelect';
import { AppDatePicker } from '@/components/AppDatePicker';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost, requestPut } from '@/utils/request';
import { formatRupiah, formatTanggal } from '@/utils/format';

const PAKET_DURASI_OPTIONS = [
  { value: '1', label: '1 Bulan (Bulanan)' },
  { value: '3', label: 'Paket 3 Bulan' },
  { value: '6', label: 'Paket 6 Bulan' },
  { value: '12', label: 'Paket 12 Bulan' },
];

function computeNextDueDate(tanggalMulai, durasiBulan, dueDay) {
  const durasi = Number(durasiBulan) || 1;
  if (!tanggalMulai || durasi <= 1) return '';
  const parts = String(tanggalMulai).slice(0, 10).split('-').map((n) => parseInt(n, 10));
  const [y, m, d] = parts;
  if (!y || !m) return '';
  const totalMonths = y * 12 + (m - 1) + durasi;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const lastDay = new Date(targetYear, targetMonth, 0).getDate();
  const parsedDue = parseInt(dueDay, 10);
  const day = Math.min(Number.isFinite(parsedDue) && parsedDue >= 1 ? Math.min(31, parsedDue) : d || 10, lastDay);
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const INITIAL_FORM = {
  nama_siswa: '',
  nama_panggilan: '',
  tempat_lahir: '',
  tanggal_lahir: '',
  jenis_kelamin: 'L',
  sekolah_asal: '',
  kelas_sekolah: '',
  anak_ke: '',
  program_id: '',
  kelas_id: '',
  ortu_user_id: '',
  nama_ortu: '',
  nama_ayah: '',
  nama_ibu: '',
  no_hp_ortu: '',
  pekerjaan_ortu: '',
  pernah_les: '',
  sumber_info: '',
  alamat: '',
  tanggal_mulai: new Date().toISOString().slice(0, 10),
  tanggal_jatuh_tempo: new Date().getDate(),
  paket_durasi_bulan: '1',
  tanggal_jatuh_tempo_berikutnya: '',
  spp_nominal: '',
  status: 'aktif',
};

export function SiswaPage() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [statusFilter, setStatusFilter] = useState('');
  const [programFilter, setProgramFilter] = useState('');

  const [programs, setPrograms] = useState([]);
  const [classes, setClasses] = useState([]);
  const [ortuUsers, setOrtuUsers] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const loadRefs = useCallback(async () => {
    try {
      const [pRes, kRes, uRes] = await Promise.all([
        requestGet(API_ENDPOINTS.PROGRAM.LIST, { limit: 100 }),
        requestGet(API_ENDPOINTS.KELAS.LIST, { limit: 100 }),
        requestGet(API_ENDPOINTS.USERS.LIST, { limit: 100, role: 'ortu' }),
      ]);
      setPrograms(pRes.data || []);
      setClasses(kRes.data || []);
      setOrtuUsers(uRes.data || []);
    } catch {
      // Optional reference load
    }
  }, []);

  const fetchList = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      setError('');
      try {
        const res = await requestGet(API_ENDPOINTS.SISWA.LIST, {
          page,
          limit,
          search: debouncedSearch,
          status: statusFilter,
          program_id: programFilter,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
      } catch (err) {
        setError(getErrorMessage(err, 'Gagal memuat data siswa'));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, statusFilter, programFilter, pagination.limit]
  );

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [debouncedSearch, statusFilter, programFilter]);

  const openCreate = () => {
    setEditing(null);
    const defaultProg = programs[0];
    setForm({
      ...INITIAL_FORM,
      program_id: defaultProg?.id || '',
      spp_nominal: defaultProg?.biaya_spp || '',
    });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      nama_siswa: row.nama_siswa || '',
      nama_panggilan: row.nama_panggilan || '',
      tempat_lahir: row.tempat_lahir || '',
      tanggal_lahir: row.tanggal_lahir || '',
      jenis_kelamin: row.jenis_kelamin || 'L',
      sekolah_asal: row.sekolah_asal || '',
      kelas_sekolah: row.kelas_sekolah || '',
      anak_ke: row.anak_ke || '',
      program_id: row.program_id || '',
      kelas_id: row.kelas_id || '',
      ortu_user_id: row.ortu_user_id || '',
      nama_ortu: row.nama_ortu || '',
      nama_ayah: row.nama_ayah || '',
      nama_ibu: row.nama_ibu || '',
      no_hp_ortu: row.no_hp_ortu || '',
      pekerjaan_ortu: row.pekerjaan_ortu || '',
      pernah_les: row.pernah_les || '',
      sumber_info: row.sumber_info || '',
      alamat: row.alamat || '',
      tanggal_mulai: row.tanggal_mulai ? String(row.tanggal_mulai).slice(0, 10) : '',
      tanggal_jatuh_tempo: row.tanggal_jatuh_tempo || 10,
      paket_durasi_bulan: String(row.paket_durasi_bulan || 1),
      tanggal_jatuh_tempo_berikutnya: row.tanggal_jatuh_tempo_berikutnya
        ? String(row.tanggal_jatuh_tempo_berikutnya).slice(0, 10)
        : '',
      spp_nominal: row.spp_nominal || '',
      status: row.status || 'aktif',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.nama_siswa || !form.program_id || !form.nama_ortu || !form.no_hp_ortu) {
      toast.error('Lengkapi semua kolom wajib');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await requestPut(API_ENDPOINTS.SISWA.DETAIL(editing.id), form);
        toast.success('Data siswa diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.SISWA.LIST, form);
        toast.success('Siswa baru ditambahkan');
      }
      setModalOpen(false);
      fetchList(pagination.page, pagination.limit);
      loadRefs();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Data Siswa',
      message: `Hapus siswa ${row.nama_siswa}?`,
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.SISWA.DETAIL(row.id));
          toast.success('Siswa berhasil dihapus');
          fetchList(pagination.page, pagination.limit);
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'nama_siswa',
      label: 'Siswa',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.nama_siswa}</p>
          <p className="text-xs text-slate-400 font-mono">{r.nis}</p>
        </div>
      ),
    },
    {
      key: 'program',
      label: 'Program & Kelas',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.nama_program || '-'}</p>
          <p className="text-xs text-slate-500">{r.nama_kelas || 'Belum pilih kelas'}</p>
        </div>
      ),
    },
    {
      key: 'ortu',
      label: 'Orang Tua / WA',
      render: (r) => (
        <div>
          <p className="text-slate-800 font-medium">{r.nama_ortu}</p>
          <p className="text-xs text-slate-500">{r.no_hp_ortu}</p>
        </div>
      ),
    },
    {
      key: 'jatuh_tempo',
      label: 'SPP & Jatuh Tempo',
      render: (r) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="font-semibold text-slate-900 tabular-nums">{formatRupiah(r.spp_nominal)}</p>
            {Number(r.paket_durasi_bulan) > 1 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                Paket {r.paket_durasi_bulan} Bln
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">Setiap tgl {r.tanggal_jatuh_tempo} • Mulai {formatTanggal(r.tanggal_mulai)}</p>
          {Number(r.paket_durasi_bulan) > 1 && r.tanggal_jatuh_tempo_berikutnya && (
            <p className="text-[11px] font-medium text-emerald-700 mt-0.5">
              Tagihan berikutnya: {formatTanggal(r.tanggal_jatuh_tempo_berikutnya)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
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
            title="Edit"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDelete(r)}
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
    <Layout title="Data Siswa">
      <PageHeader
        title="Data Siswa"
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            Tambah Siswa
          </button>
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
        searchPlaceholder="Cari nama siswa, NIS, atau ortu..."
        filters={
          <>
            <div className="w-48">
              <AsyncApiSelect
                endpoint={API_ENDPOINTS.PROGRAM.LIST}
                params={{ status: 'aktif' }}
                value={programFilter}
                onChange={(val) => setProgramFilter(val)}
                placeholder="Semua Program"
                mapOption={(p) => ({ value: p.id, label: p.nama_program, data: p })}
              />
            </div>
            <div className="w-36">
              <AppSelect
                value={statusFilter}
                onChange={(val) => setStatusFilter(val)}
                options={[
                  { value: '', label: 'Semua Status' },
                  { value: 'aktif', label: 'Aktif' },
                  { value: 'cuti', label: 'Cuti' },
                  { value: 'lulus', label: 'Lulus' },
                  { value: 'nonaktif', label: 'Nonaktif' },
                ]}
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
        title={editing ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Lengkap Siswa" required>
              <input
                type="text"
                className={inputClass}
                value={form.nama_siswa}
                onChange={(e) => setForm((f) => ({ ...f, nama_siswa: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="Nama Panggilan">
              <input
                type="text"
                className={inputClass}
                value={form.nama_panggilan}
                onChange={(e) => setForm((f) => ({ ...f, nama_panggilan: e.target.value }))}
              />
            </FormField>
            <FormField label="Jenis Kelamin">
              <AppSelect
                value={form.jenis_kelamin}
                onChange={(val) => setForm((f) => ({ ...f, jenis_kelamin: val }))}
                options={[
                  { value: 'L', label: 'Laki-laki' },
                  { value: 'P', label: 'Perempuan' },
                ]}
              />
            </FormField>
            <FormField label="Tempat Lahir">
              <input
                type="text"
                className={inputClass}
                value={form.tempat_lahir}
                onChange={(e) => setForm((f) => ({ ...f, tempat_lahir: e.target.value }))}
              />
            </FormField>
            <FormField label="Tanggal Lahir">
              <AppDatePicker
                value={form.tanggal_lahir}
                onChange={(val) => setForm((f) => ({ ...f, tanggal_lahir: val }))}
              />
            </FormField>
            <FormField label="Sekolah Asal">
              <input
                type="text"
                className={inputClass}
                value={form.sekolah_asal}
                onChange={(e) => setForm((f) => ({ ...f, sekolah_asal: e.target.value }))}
              />
            </FormField>
            <FormField label="Kelas (Sekolah)">
              <input
                type="text"
                placeholder="Contoh: TK B / 3 SD"
                className={inputClass}
                value={form.kelas_sekolah}
                onChange={(e) => setForm((f) => ({ ...f, kelas_sekolah: e.target.value }))}
              />
            </FormField>
            <FormField label="Anak ke-">
              <input
                type="text"
                placeholder="Contoh: 1"
                className={inputClass}
                value={form.anak_ke}
                onChange={(e) => setForm((f) => ({ ...f, anak_ke: e.target.value }))}
              />
            </FormField>
            <FormField label="Program Belajar" required>
              <AsyncApiSelect
                endpoint={API_ENDPOINTS.PROGRAM.LIST}
                params={{ status: 'aktif' }}
                value={form.program_id}
                selectedLabel={editing?.nama_program}
                isClearable={false}
                placeholder="Cari program..."
                mapOption={(p) => ({
                  value: p.id,
                  label: `${p.nama_program} (${formatRupiah(p.biaya_spp)})`,
                  data: p,
                })}
                onChange={(val, prog) =>
                  setForm((f) => ({
                    ...f,
                    program_id: val,
                    spp_nominal: prog ? prog.biaya_spp : f.spp_nominal,
                  }))
                }
              />
            </FormField>
            <FormField label="Kelas (Cek Kapasitas)">
              <AsyncApiSelect
                endpoint={API_ENDPOINTS.KELAS.LIST}
                params={{ status: 'aktif' }}
                value={form.kelas_id}
                selectedLabel={editing?.nama_kelas}
                placeholder="Cari kelas..."
                mapOption={(k) => ({
                  value: k.id,
                  label: `${k.nama_kelas} (${k.terisi}/${k.kapasitas_maksimal} terisi)`,
                  data: k,
                })}
                onChange={(val) => setForm((f) => ({ ...f, kelas_id: val }))}
              />
            </FormField>
            <FormField label="Nama Orang Tua / Wali (Utama)" required>
              <input
                type="text"
                className={inputClass}
                value={form.nama_ortu}
                onChange={(e) => setForm((f) => ({ ...f, nama_ortu: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="Nama Ayah">
              <input
                type="text"
                className={inputClass}
                value={form.nama_ayah}
                onChange={(e) => setForm((f) => ({ ...f, nama_ayah: e.target.value }))}
              />
            </FormField>
            <FormField label="Nama Ibu">
              <input
                type="text"
                className={inputClass}
                value={form.nama_ibu}
                onChange={(e) => setForm((f) => ({ ...f, nama_ibu: e.target.value }))}
              />
            </FormField>
            <FormField label="Pekerjaan Orang Tua">
              <input
                type="text"
                className={inputClass}
                value={form.pekerjaan_ortu}
                onChange={(e) => setForm((f) => ({ ...f, pekerjaan_ortu: e.target.value }))}
              />
            </FormField>
            <FormField label="No. HP / WhatsApp Ortu" required>
              <input
                type="text"
                placeholder="0812..."
                className={inputClass}
                value={form.no_hp_ortu}
                onChange={(e) => setForm((f) => ({ ...f, no_hp_ortu: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="Tautkan Akun Portal Ortu">
              <AsyncApiSelect
                endpoint={API_ENDPOINTS.USERS.LIST}
                params={{ role: 'ortu' }}
                value={form.ortu_user_id}
                placeholder="Cari akun ortu..."
                mapOption={(u) => ({ value: u.id, label: `${u.nama} (@${u.username})`, data: u })}
                onChange={(val) => setForm((f) => ({ ...f, ortu_user_id: val }))}
              />
            </FormField>
            <FormField label="Tanggal Mulai Belajar" required>
              <AppDatePicker
                value={form.tanggal_mulai}
                required
                onChange={(val) => {
                  const day = val ? Math.min(31, Math.max(1, parseInt(val.split('-')[2], 10) || 10)) : 10;
                  setForm((f) => ({
                    ...f,
                    tanggal_mulai: val,
                    tanggal_jatuh_tempo: day,
                    tanggal_jatuh_tempo_berikutnya:
                      Number(f.paket_durasi_bulan) > 1 ? computeNextDueDate(val, f.paket_durasi_bulan, day) : '',
                  }));
                }}
              />
            </FormField>
            <FormField label="Tanggal Jatuh Tempo SPP (Tgl 1–31)">
              <input
                type="number"
                min={1}
                max={31}
                className={inputClass}
                value={form.tanggal_jatuh_tempo}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({
                    ...f,
                    tanggal_jatuh_tempo: val,
                    tanggal_jatuh_tempo_berikutnya:
                      Number(f.paket_durasi_bulan) > 1
                        ? computeNextDueDate(f.tanggal_mulai, f.paket_durasi_bulan, val)
                        : '',
                  }));
                }}
              />
            </FormField>
            <FormField label="Paket Pembayaran SPP" required>
              <AppSelect
                value={String(form.paket_durasi_bulan || '1')}
                options={PAKET_DURASI_OPTIONS}
                onChange={(val) => {
                  const durasi = Number(val) || 1;
                  setForm((f) => ({
                    ...f,
                    paket_durasi_bulan: val,
                    tanggal_jatuh_tempo_berikutnya:
                      durasi > 1 ? computeNextDueDate(f.tanggal_mulai, durasi, f.tanggal_jatuh_tempo) : '',
                  }));
                }}
              />
            </FormField>
            {Number(form.paket_durasi_bulan) > 1 && (
              <FormField
                label="Jatuh Tempo Berikutnya (Setelah Paket Habis)"
                hint={`Otomatis ${form.paket_durasi_bulan} bulan dari tanggal mulai; siswa tidak masuk tagihan bulanan sebelum bulan ini.`}
              >
                <AppDatePicker
                  value={form.tanggal_jatuh_tempo_berikutnya}
                  onChange={(val) => setForm((f) => ({ ...f, tanggal_jatuh_tempo_berikutnya: val }))}
                />
              </FormField>
            )}
            <FormField label="Nominal SPP Bulanan (Rp)" required>
              <input
                type="number"
                className={inputClass}
                value={form.spp_nominal}
                onChange={(e) => setForm((f) => ({ ...f, spp_nominal: e.target.value }))}
                required
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Status Siswa">
              <AppSelect
                value={form.status}
                onChange={(val) => setForm((f) => ({ ...f, status: val }))}
                options={[
                  { value: 'aktif', label: 'Aktif' },
                  { value: 'cuti', label: 'Cuti' },
                  { value: 'lulus', label: 'Lulus' },
                  { value: 'nonaktif', label: 'Nonaktif' },
                ]}
              />
            </FormField>
            <FormField label="Alamat">
              <input
                type="text"
                className={inputClass}
                value={form.alamat}
                onChange={(e) => setForm((f) => ({ ...f, alamat: e.target.value }))}
              />
            </FormField>
          </div>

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
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Siswa'}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
