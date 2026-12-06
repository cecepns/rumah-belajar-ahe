import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Camera, Copy, ExternalLink, Eye, EyeOff, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect } from '@/components/AppSelect';
import { AppDatePicker } from '@/components/AppDatePicker';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost, requestPut } from '@/utils/request';
import { formatTanggal, getAssetUrl } from '@/utils/format';

const KATEGORI_OPTIONS = [
  { value: 'Kegiatan Belajar', label: 'Kegiatan Belajar' },
  { value: 'Kelas Baca AHE', label: 'Kelas Baca AHE' },
  { value: 'Bimbel SD/SMP/SMA', label: 'Bimbel SD/SMP/SMA' },
  { value: 'Trial Class', label: 'Trial Class' },
  { value: 'Lomba & Prestasi', label: 'Lomba & Prestasi' },
  { value: 'Fasilitas', label: 'Fasilitas & Ruang Kelas' },
];

const KATEGORI_FILTER_OPTIONS = [{ value: '', label: 'Semua Kategori' }, ...KATEGORI_OPTIONS];

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'aktif', label: 'Tampil di Web' },
  { value: 'arsip', label: 'Diarsipkan' },
];

const INITIAL_FORM = {
  judul: '',
  kategori: 'Kegiatan Belajar',
  deskripsi: '',
  tanggal: new Date().toISOString().slice(0, 10),
  urutan: 1,
  status_tampil: 'aktif',
};

export function FotoKegiatanPage() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [kategoriFilter, setKategoriFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [fotoFile, setFotoFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewRow, setPreviewRow] = useState(null);

  const fetchList = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      setError('');
      try {
        const res = await requestGet(API_ENDPOINTS.FOTO_KEGIATAN.LIST, {
          page,
          limit,
          search: debouncedSearch,
          kategori: kategoriFilter,
          status_tampil: statusFilter,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, kategoriFilter, statusFilter, pagination.limit]
  );

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [debouncedSearch, kategoriFilter, statusFilter]);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...INITIAL_FORM, urutan: (pagination.total || 0) + 1 });
    setFotoFile(null);
    setPreviewUrl('');
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      judul: row.judul || '',
      kategori: row.kategori || 'Kegiatan Belajar',
      deskripsi: row.deskripsi || '',
      tanggal: String(row.tanggal || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
      urutan: row.urutan || 1,
      status_tampil: row.status_tampil || 'aktif',
    });
    setFotoFile(null);
    setPreviewUrl(row.foto ? getAssetUrl(row.foto) : '');
    setModalOpen(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setFotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.judul.trim()) {
      toast.error('Judul foto wajib diisi');
      return;
    }
    if (!editing && !fotoFile) {
      toast.error('Pilih file foto terlebih dahulu');
      return;
    }

    setSaving(true);
    try {
      const payload = new FormData();
      Object.entries(form).forEach(([k, v]) => payload.append(k, v ?? ''));
      if (fotoFile) payload.append('foto', fotoFile);

      if (editing) {
        await requestPut(API_ENDPOINTS.FOTO_KEGIATAN.DETAIL(editing.id), payload);
        toast.success('Foto kegiatan diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.FOTO_KEGIATAN.LIST, payload);
        toast.success('Foto kegiatan ditambahkan');
      }
      setModalOpen(false);
      fetchList(pagination.page, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (row) => {
    const nextStatus = row.status_tampil === 'aktif' ? 'arsip' : 'aktif';
    try {
      await requestPut(API_ENDPOINTS.FOTO_KEGIATAN.DETAIL(row.id), {
        ...row,
        status_tampil: nextStatus,
      });
      toast.success(nextStatus === 'aktif' ? 'Foto ditampilkan di halaman promosi' : 'Foto diarsipkan');
      fetchList(pagination.page, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Foto Kegiatan',
      message: `Hapus foto "${row.judul}"?`,
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.FOTO_KEGIATAN.DETAIL(row.id));
          toast.success('Foto kegiatan dihapus');
          fetchList(pagination.page, pagination.limit);
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const copyPromoLink = async () => {
    const url = `${window.location.origin}/promo`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link halaman promosi disalin!');
    } catch {
      toast.error('Gagal menyalin link');
    }
  };

  const columns = [
    {
      key: 'foto',
      label: 'Foto',
      render: (r) => (
        <button
          type="button"
          onClick={() => setPreviewRow(r)}
          className="w-20 h-14 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 block hover:opacity-90"
        >
          {r.foto ? (
            <img src={getAssetUrl(r.foto)} alt={r.judul} className="w-full h-full object-cover" />
          ) : (
            <Camera className="w-5 h-5 text-slate-400 mx-auto" />
          )}
        </button>
      ),
    },
    {
      key: 'judul',
      label: 'Judul & Deskripsi',
      render: (r) => (
        <div className="max-w-xs">
          <p className="font-semibold text-slate-900">{r.judul}</p>
          {r.deskripsi && <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{r.deskripsi}</p>}
        </div>
      ),
    },
    {
      key: 'kategori',
      label: 'Kategori',
      render: (r) => (
        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-pink-50 text-[#7C1248] border border-pink-200">
          {r.kategori}
        </span>
      ),
    },
    {
      key: 'tanggal',
      label: 'Tanggal & Urutan',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-700">{r.tanggal ? formatTanggal(r.tanggal) : '-'}</p>
          <p className="text-slate-400">Urutan #{r.urutan}</p>
        </div>
      ),
    },
    {
      key: 'status_tampil',
      label: 'Status',
      render: (r) => (
        <StatusBadge status={r.status_tampil} label={r.status_tampil === 'aktif' ? 'Tampil di Web' : 'Arsip'} />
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
            onClick={() => handleToggleStatus(r)}
            title={r.status_tampil === 'aktif' ? 'Sembunyikan dari halaman promosi' : 'Tampilkan di halaman promosi'}
            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50"
          >
            {r.status_tampil === 'aktif' ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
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
    <Layout title="Galeri Foto Kegiatan">
      <PageHeader
        title="Galeri Foto Kegiatan"
        subtitle="Kelola foto dokumentasi kegiatan belajar yang tampil di halaman promosi & pendaftaran online"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyPromoLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
            >
              <Copy className="w-4 h-4" />
              Copy Link Promosi
            </button>
            <Link
              to="/promo"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-pink-200 bg-pink-50 hover:bg-pink-100 text-[#7C1248] text-sm font-semibold"
            >
              <ExternalLink className="w-4 h-4" />
              Lihat Halaman Promosi
            </Link>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Tambah Foto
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
        searchPlaceholder="Cari judul atau deskripsi kegiatan..."
        filters={
          <>
            <div className="w-44">
              <AppSelect
                options={KATEGORI_FILTER_OPTIONS}
                value={kategoriFilter}
                onChange={(val) => setKategoriFilter(val)}
              />
            </div>
            <div className="w-40">
              <AppSelect
                options={STATUS_FILTER_OPTIONS}
                value={statusFilter}
                onChange={(val) => setStatusFilter(val)}
              />
            </div>
          </>
        }
        pagination={pagination}
        onPageChange={(p) => fetchList(p, pagination.limit)}
        onLimitChange={(l) => fetchList(1, l)}
        emptyTitle="Belum ada foto kegiatan"
        emptyDescription="Tambahkan foto kegiatan belajar agar tampil di halaman promosi untuk calon wali murid."
      />

      {/* Modal Tambah / Edit Foto */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Foto Kegiatan' : 'Tambah Foto Kegiatan'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Judul Kegiatan" required>
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: Suasana Belajar Kelas Baca AHE"
              value={form.judul}
              onChange={(e) => setForm((f) => ({ ...f, judul: e.target.value }))}
              required
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Kategori">
              <AppSelect
                options={KATEGORI_OPTIONS}
                value={form.kategori}
                onChange={(val) => setForm((f) => ({ ...f, kategori: val }))}
              />
            </FormField>
            <FormField label="Tanggal Kegiatan">
              <AppDatePicker
                value={form.tanggal}
                onChange={(val) => setForm((f) => ({ ...f, tanggal: val }))}
              />
            </FormField>
            <FormField label="Urutan Tampil">
              <input
                type="number"
                min={1}
                className={inputClass}
                value={form.urutan}
                onChange={(e) => setForm((f) => ({ ...f, urutan: e.target.value }))}
              />
            </FormField>
            <FormField label="Status Tampil">
              <AppSelect
                options={[
                  { value: 'aktif', label: 'Tampil di Halaman Promosi' },
                  { value: 'arsip', label: 'Arsipkan (Sembunyikan)' },
                ]}
                value={form.status_tampil}
                onChange={(val) => setForm((f) => ({ ...f, status_tampil: val }))}
              />
            </FormField>
          </div>

          <FormField label="Deskripsi Singkat">
            <textarea
              rows={2}
              className={inputClass}
              placeholder="Ceritakan singkat aktivitas pada foto ini..."
              value={form.deskripsi}
              onChange={(e) => setForm((f) => ({ ...f, deskripsi: e.target.value }))}
            />
          </FormField>

          <FormField label={editing ? 'Ganti Foto (Opsional)' : 'Upload Foto Kegiatan'} required={!editing}>
            <label className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100/70 cursor-pointer transition-colors">
              {previewUrl ? (
                <img src={previewUrl} alt="Preview" className="max-h-44 rounded-xl object-contain mb-2" />
              ) : (
                <Upload className="w-6 h-6 text-slate-400 mb-1.5" />
              )}
              <span className="text-xs font-semibold text-slate-600">
                {fotoFile ? fotoFile.name : 'Klik untuk pilih foto (JPG, PNG, WEBP maks 5MB)'}
              </span>
              <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>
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
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Foto'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Preview Foto */}
      <Modal
        open={Boolean(previewRow)}
        onClose={() => setPreviewRow(null)}
        title={previewRow?.judul || 'Preview Foto'}
        size="lg"
      >
        {previewRow && (
          <div className="space-y-3">
            <img
              src={getAssetUrl(previewRow.foto)}
              alt={previewRow.judul}
              className="w-full max-h-[65vh] object-contain rounded-2xl bg-slate-100"
            />
            {previewRow.deskripsi && <p className="text-sm text-slate-600">{previewRow.deskripsi}</p>}
          </div>
        )}
      </Modal>
    </Layout>
  );
}
