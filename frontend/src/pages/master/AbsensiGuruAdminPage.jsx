import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect, AsyncApiSelect } from '@/components/AppSelect';
import { AppDatePicker } from '@/components/AppDatePicker';
import { BULAN_OPTIONS } from '@/utils/options';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost, requestPut } from '@/utils/request';
import { formatTanggal } from '@/utils/format';

function calcLateFromClock(jamDatang, jamMasukBaku = '08:00', toleransiMenit = 10) {
  if (!jamDatang || !/^\d{2}:\d{2}/.test(jamDatang)) {
    return { status_kedisiplinan: 'tepat_waktu', menit_terlambat: 0 };
  }
  const [h, m] = jamDatang.slice(0, 5).split(':').map(Number);
  const [bh, bm] = String(jamMasukBaku || '08:00').slice(0, 5).split(':').map(Number);
  const batas = (bh || 8) * 60 + (bm || 0) + (Number(toleransiMenit) || 0);
  const actual = h * 60 + m;
  if (actual > batas) {
    return { status_kedisiplinan: 'terlambat', menit_terlambat: actual - batas };
  }
  return { status_kedisiplinan: 'tepat_waktu', menit_terlambat: 0 };
}

function calcPulangFromClock(jamPulang, jamPulangBaku = '16:00') {
  if (!jamPulang || !/^\d{2}:\d{2}/.test(jamPulang)) {
    return { status_pulang: '', menit_selisih_pulang: 0 };
  }
  const [ph, pm] = jamPulang.slice(0, 5).split(':').map(Number);
  const [bh, bm] = String(jamPulangBaku || '16:00').slice(0, 5).split(':').map(Number);
  const target = (bh || 16) * 60 + (bm || 0);
  const actual = ph * 60 + pm;
  const diff = actual - target;
  if (diff < 0) return { status_pulang: 'pulang_awal', menit_selisih_pulang: Math.abs(diff) };
  if (diff === 0) return { status_pulang: 'tepat_waktu', menit_selisih_pulang: 0 };
  return { status_pulang: 'melebihi_jadwal', menit_selisih_pulang: diff };
}

function renderPulangKeterangan(r) {
  if (!r.jam_pulang || !r.status_pulang) return null;
  const menit = Number(r.menit_selisih_pulang || 0);
  if (r.status_pulang === 'pulang_awal') {
    return <p className="text-xs text-amber-700 font-medium">Pulang lebih awal {menit} menit</p>;
  }
  if (r.status_pulang === 'melebihi_jadwal') {
    return <p className="text-xs text-sky-700 font-medium">Melebihi jadwal {menit} menit</p>;
  }
  return <p className="text-xs text-emerald-700 font-medium">Tepat Waktu</p>;
}

export function AbsensiGuruAdminPage() {
  const now = new Date();
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [bulan, setBulan] = useState(now.getMonth() + 1);
  const [tahun, setTahun] = useState(now.getFullYear());
  const [statusKedisiplinan, setStatusKedisiplinan] = useState('');
  const [statusPulangFilter, setStatusPulangFilter] = useState('');
  const [settings, setSettings] = useState({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    guru_id: '',
    tanggal: now.toISOString().slice(0, 10),
    jam_datang: '08:00',
    jam_pulang: '',
    status_kehadiran: 'hadir',
    status_kedisiplinan: 'tepat_waktu',
    menit_terlambat: 0,
    status_pulang: '',
    menit_selisih_pulang: 0,
    catatan: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    requestGet(API_ENDPOINTS.PENGATURAN)
      .then((res) => setSettings(res.data || {}))
      .catch(() => {});
  }, []);

  const fetchList = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      setError('');
      try {
        const res = await requestGet(API_ENDPOINTS.ABSENSI_GURU.LIST, {
          page,
          limit,
          search: debouncedSearch,
          bulan,
          tahun,
          status_kedisiplinan: statusKedisiplinan,
          status_pulang: statusPulangFilter,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, bulan, tahun, statusKedisiplinan, statusPulangFilter, pagination.limit]
  );

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [debouncedSearch, bulan, tahun, statusKedisiplinan, statusPulangFilter]);

  const openCreate = () => {
    setEditing(null);
    const defaultJam = settings.jam_masuk_baku || '08:00';
    setForm({
      guru_id: '',
      tanggal: new Date().toISOString().slice(0, 10),
      jam_datang: defaultJam,
      jam_pulang: '',
      status_kehadiran: 'hadir',
      status_kedisiplinan: 'tepat_waktu',
      menit_terlambat: 0,
      status_pulang: '',
      menit_selisih_pulang: 0,
      catatan: '',
    });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      guru_id: row.guru_id,
      tanggal: String(row.tanggal || '').slice(0, 10),
      jam_datang: row.jam_datang ? String(row.jam_datang).slice(11, 16) : '',
      jam_pulang: row.jam_pulang ? String(row.jam_pulang).slice(11, 16) : '',
      status_kehadiran: row.status_kehadiran || 'hadir',
      status_kedisiplinan: row.status_kedisiplinan || 'tepat_waktu',
      menit_terlambat: row.menit_terlambat || 0,
      status_pulang: row.status_pulang || '',
      menit_selisih_pulang: row.menit_selisih_pulang || 0,
      catatan: row.catatan || '',
    });
    setModalOpen(true);
  };

  const handleJamDatangChange = (val) => {
    const calc = calcLateFromClock(val, settings.jam_masuk_baku || '08:00', settings.toleransi_terlambat_menit || 10);
    setForm((f) => ({
      ...f,
      jam_datang: val,
      status_kedisiplinan: calc.status_kedisiplinan,
      menit_terlambat: calc.menit_terlambat,
    }));
  };

  const handleJamPulangChange = (val) => {
    const calc = calcPulangFromClock(val, settings.jam_pulang_baku || '16:00');
    setForm((f) => ({
      ...f,
      jam_pulang: val,
      status_pulang: calc.status_pulang,
      menit_selisih_pulang: calc.menit_selisih_pulang,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!editing && !form.guru_id) {
      toast.error('Pilih guru terlebih dahulu');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await requestPut(API_ENDPOINTS.ABSENSI_GURU.DETAIL(editing.id), form);
        toast.success('Data absensi guru diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.ABSENSI_GURU.LIST, form);
        toast.success('Absensi manual guru dicatat');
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
      title: 'Hapus Absensi Guru',
      message: `Hapus data absensi ${row.nama_guru} tanggal ${formatTanggal(row.tanggal)}?`,
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.ABSENSI_GURU.DETAIL(row.id));
          toast.success('Data absensi dihapus');
          fetchList(pagination.page, pagination.limit);
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'tanggal',
      label: 'Tanggal',
      render: (r) => <span className="font-medium text-slate-800">{formatTanggal(r.tanggal)}</span>,
    },
    {
      key: 'nama_guru',
      label: 'Guru',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.nama_guru}</p>
          <p className="text-xs text-slate-400 font-mono">{r.nip}</p>
        </div>
      ),
    },
    {
      key: 'jam_datang',
      label: 'Jam Datang (Radius)',
      render: (r) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="font-semibold text-slate-900 tabular-nums">
              {r.jam_datang ? String(r.jam_datang).slice(11, 16) : '-'}
            </p>
            {r.jam_datang && <StatusBadge status={r.status_kedisiplinan} />}
          </div>
          {r.status_kedisiplinan === 'terlambat' && Number(r.menit_terlambat) > 0 && (
            <p className="text-xs text-rose-600 font-medium">Terlambat {r.menit_terlambat} menit</p>
          )}
          <p className="text-xs text-slate-500">
            {r.jarak_datang_meter != null ? `${r.jarak_datang_meter} m dari lokasi` : 'Input manual admin'}
          </p>
        </div>
      ),
    },
    {
      key: 'jam_pulang',
      label: 'Jam Pulang (Radius)',
      render: (r) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="font-semibold text-slate-900 tabular-nums">
              {r.jam_pulang ? String(r.jam_pulang).slice(11, 16) : '-'}
            </p>
            {r.jam_pulang && r.status_pulang && <StatusBadge status={r.status_pulang} />}
          </div>
          {renderPulangKeterangan(r)}
          <p className="text-xs text-slate-500">
            {r.jarak_pulang_meter != null ? `${r.jarak_pulang_meter} m dari lokasi` : r.jam_pulang ? 'Input manual admin' : 'Belum pulang'}
          </p>
        </div>
      ),
    },
    {
      key: 'status_kedisiplinan',
      label: 'Ringkasan Kedisiplinan',
      render: (r) => (
        <div className="space-y-1">
          <div className="flex flex-wrap gap-1">
            {r.status_kehadiran && r.status_kehadiran !== 'hadir' && <StatusBadge status={r.status_kehadiran} />}
            <StatusBadge status={r.status_kedisiplinan} />
            {r.jam_pulang && r.status_pulang && <StatusBadge status={r.status_pulang} />}
          </div>
          {r.catatan && <p className="text-[11px] text-slate-500">{r.catatan}</p>}
        </div>
      ),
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
            title="Edit Jam / Status Absensi"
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
    <Layout title="Rekap Absensi Guru">
      <PageHeader
        title="Rekap Absensi & Kedisiplinan Guru"
        subtitle={`Pantau kehadiran GPS guru (WIB) • Jam Masuk Baku: ${settings.jam_masuk_baku || '08:00'} • Jam Pulang Baku: ${settings.jam_pulang_baku || '16:00'}`}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Catat Absensi Manual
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
        searchPlaceholder="Cari nama atau NIP guru..."
        filters={
          <>
            <div className="w-36">
              <AppSelect options={BULAN_OPTIONS} value={bulan} onChange={(val) => setBulan(Number(val))} />
            </div>
            <input
              type="number"
              value={tahun}
              onChange={(e) => setTahun(Number(e.target.value))}
              className="w-24 px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            />
            <div className="w-40">
              <AppSelect
                value={statusKedisiplinan}
                onChange={(val) => setStatusKedisiplinan(val)}
                options={[
                  { value: '', label: 'Semua Datang' },
                  { value: 'tepat_waktu', label: 'Datang Tepat Waktu' },
                  { value: 'terlambat', label: 'Datang Terlambat' },
                ]}
              />
            </div>
            <div className="w-44">
              <AppSelect
                value={statusPulangFilter}
                onChange={(val) => setStatusPulangFilter(val)}
                options={[
                  { value: '', label: 'Semua Pulang' },
                  { value: 'pulang_awal', label: 'Pulang Lebih Awal' },
                  { value: 'tepat_waktu', label: 'Pulang Tepat Waktu' },
                  { value: 'melebihi_jadwal', label: 'Melebihi Jadwal' },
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
        title={editing ? `Edit Absensi: ${editing.nama_guru}` : 'Catat Absensi Manual Guru'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editing && (
            <FormField label="Guru" required>
              <AsyncApiSelect
                endpoint={API_ENDPOINTS.GURU.LIST}
                params={{ status: 'aktif' }}
                value={form.guru_id}
                isClearable={false}
                placeholder="Pilih guru..."
                mapOption={(g) => ({ value: g.id, label: `${g.nama} (${g.nip})`, data: g })}
                onChange={(val) => setForm((f) => ({ ...f, guru_id: val }))}
              />
            </FormField>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Tanggal" required>
              <AppDatePicker
                value={form.tanggal}
                onChange={(val) => setForm((f) => ({ ...f, tanggal: val }))}
                required
              />
            </FormField>
            <FormField label="Status Kehadiran">
              <AppSelect
                value={form.status_kehadiran}
                onChange={(val) => setForm((f) => ({ ...f, status_kehadiran: val }))}
                options={[
                  { value: 'hadir', label: 'Hadir' },
                  { value: 'izin', label: 'Izin' },
                  { value: 'sakit', label: 'Sakit' },
                  { value: 'alfa', label: 'Alfa' },
                ]}
              />
            </FormField>
            <FormField label="Jam Datang (WIB)">
              <input
                type="time"
                className={inputClass}
                value={form.jam_datang}
                onChange={(e) => handleJamDatangChange(e.target.value)}
              />
            </FormField>
            <FormField label="Jam Pulang (WIB)">
              <input
                type="time"
                className={inputClass}
                value={form.jam_pulang}
                onChange={(e) => handleJamPulangChange(e.target.value)}
              />
            </FormField>
            <FormField label="Status Jam Datang">
              <AppSelect
                value={form.status_kedisiplinan}
                onChange={(val) =>
                  setForm((f) => ({
                    ...f,
                    status_kedisiplinan: val,
                    menit_terlambat: val === 'tepat_waktu' ? 0 : f.menit_terlambat,
                  }))
                }
                options={[
                  { value: 'tepat_waktu', label: 'Tepat Waktu' },
                  { value: 'terlambat', label: 'Terlambat' },
                ]}
              />
            </FormField>
            <FormField label="Menit Terlambat">
              <input
                type="number"
                min={0}
                disabled={form.status_kedisiplinan === 'tepat_waktu'}
                className={inputClass}
                value={form.menit_terlambat}
                onChange={(e) => setForm((f) => ({ ...f, menit_terlambat: Number(e.target.value) || 0 }))}
              />
            </FormField>
            <FormField label="Status Jam Pulang">
              <AppSelect
                value={form.status_pulang}
                onChange={(val) =>
                  setForm((f) => ({
                    ...f,
                    status_pulang: val,
                    menit_selisih_pulang: !val || val === 'tepat_waktu' ? 0 : f.menit_selisih_pulang,
                  }))
                }
                options={[
                  { value: '', label: 'Otomatis / Belum Pulang' },
                  { value: 'pulang_awal', label: 'Pulang Lebih Awal' },
                  { value: 'tepat_waktu', label: 'Tepat Waktu' },
                  { value: 'melebihi_jadwal', label: 'Melebihi Jadwal' },
                ]}
              />
            </FormField>
            <FormField label="Selisih Jam Pulang (Menit)">
              <input
                type="number"
                min={0}
                disabled={!form.status_pulang || form.status_pulang === 'tepat_waktu'}
                className={inputClass}
                value={form.menit_selisih_pulang}
                onChange={(e) => setForm((f) => ({ ...f, menit_selisih_pulang: Number(e.target.value) || 0 }))}
              />
            </FormField>
          </div>

          <FormField label="Catatan Koreksi / Keterangan">
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: Koreksi jam absen masuk (sebelumnya selisih zona waktu)"
              value={form.catatan}
              onChange={(e) => setForm((f) => ({ ...f, catatan: e.target.value }))}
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
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Absensi'}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
