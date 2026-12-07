import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect } from '@/components/AppSelect';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost, requestPut } from '@/utils/request';

const JENIS_OPTIONS = [
  { value: 'semua', label: 'Program & Kelas' },
  { value: 'program', label: 'Khusus Program' },
  { value: 'kelas', label: 'Khusus Kelas' },
];

const INITIAL_FORM = {
  nama: '',
  kode: '',
  jenis: 'semua',
  kapasitas_default: 5,
  keterangan: '',
  status: 'aktif',
};

export function KategoriManagerModal({ open, onClose, defaultJenis = 'semua', onUpdated }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ ...INITIAL_FORM, jenis: defaultJenis });
  const [saving, setSaving] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestGet(API_ENDPOINTS.KATEGORI.LIST, { limit: 100 });
      setRows(res.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      loadList();
      setEditing(null);
      setForm({ ...INITIAL_FORM, jenis: defaultJenis || 'semua' });
    }
  }, [open, defaultJenis, loadList]);

  const startEdit = (row) => {
    setEditing(row);
    setForm({
      nama: row.nama || '',
      kode: row.kode || '',
      jenis: row.jenis || 'semua',
      kapasitas_default: row.kapasitas_default || 5,
      keterangan: row.keterangan || '',
      status: row.status || 'aktif',
    });
  };

  const resetForm = () => {
    setEditing(null);
    setForm({ ...INITIAL_FORM, jenis: defaultJenis || 'semua' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.nama.trim()) {
      toast.error('Nama kategori wajib diisi');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await requestPut(API_ENDPOINTS.KATEGORI.DETAIL(editing.id), form);
        toast.success('Kategori diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.KATEGORI.LIST, form);
        toast.success('Kategori ditambahkan');
      }
      resetForm();
      await loadList();
      onUpdated?.();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Kategori',
      message: `Hapus kategori "${row.nama}"?`,
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.KATEGORI.DETAIL(row.id));
          toast.success('Kategori dihapus');
          if (editing?.id === row.id) resetForm();
          await loadList();
          onUpdated?.();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  return (
    <Modal open={open} onClose={onClose} title="Kelola Kategori Program & Kelas" size="lg">
      <div className="space-y-5">
        <form onSubmit={handleSubmit} className="rounded-2xl border border-pink-200 bg-pink-50/40 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold text-[#7C1248] uppercase tracking-wider">
              {editing ? `Edit Kategori: ${editing.nama}` : 'Tambah Kategori Baru'}
            </h4>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                <X className="w-3.5 h-3.5" />
                Batal Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Nama Kategori" required>
              <input
                type="text"
                className={inputClass}
                placeholder="Contoh: Kelas Privat"
                value={form.nama}
                onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="Digunakan Untuk">
              <AppSelect
                options={JENIS_OPTIONS}
                value={form.jenis}
                onChange={(val) => setForm((f) => ({ ...f, jenis: val }))}
              />
            </FormField>
            <FormField label="Kapasitas Default (Siswa)" required>
              <input
                type="number"
                min={1}
                className={inputClass}
                value={form.kapasitas_default}
                onChange={(e) => setForm((f) => ({ ...f, kapasitas_default: Number(e.target.value) || 1 }))}
                required
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className={editing ? 'sm:col-span-2' : 'sm:col-span-3'}>
              <FormField label="Keterangan (Opsional)">
                <input
                  type="text"
                  className={inputClass}
                  placeholder="Contoh: Kelas pendampingan intensif maks 4 siswa"
                  value={form.keterangan}
                  onChange={(e) => setForm((f) => ({ ...f, keterangan: e.target.value }))}
                />
              </FormField>
            </div>
            {editing && (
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
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-xs font-bold disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Tambah Kategori'}
            </button>
          </div>
        </form>

        <div className="border border-slate-200 rounded-2xl overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="text-left py-2.5 px-3 font-bold">Nama &amp; Kode</th>
                <th className="text-left py-2.5 px-3 font-bold">Berlaku Di</th>
                <th className="text-left py-2.5 px-3 font-bold">Kapasitas</th>
                <th className="text-left py-2.5 px-3 font-bold">Status</th>
                <th className="text-right py-2.5 px-3 font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    Memuat kategori...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    Belum ada kategori.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <p className="font-bold text-slate-900">{r.nama}</p>
                      <p className="text-[11px] font-mono text-slate-400">{r.kode}</p>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {JENIS_OPTIONS.find((o) => o.value === r.jenis)?.label || 'Program & Kelas'}
                    </td>
                    <td className="py-2.5 px-3 font-semibold tabular-nums">{r.kapasitas_default} siswa</td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEdit(r)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#7C1248] hover:bg-pink-50"
                        title="Edit Kategori"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(r)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                        title="Hapus Kategori"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
