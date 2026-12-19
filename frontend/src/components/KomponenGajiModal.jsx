import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from '@/components/Modal';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect, AsyncApiSelect } from '@/components/AppSelect';
import { AppDatePicker } from '@/components/AppDatePicker';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestPost, requestPut } from '@/utils/request';

const JENIS_OPTIONS = [
  { value: 'pendapatan_tambahan', label: 'Pendapatan Tambahan (+)' },
  { value: 'bonus', label: 'Bonus (+)' },
  { value: 'kasbon', label: 'Kasbon (-)' },
  { value: 'potongan', label: 'Potongan (-)' },
];

export function KomponenGajiModal({
  open,
  onClose,
  editing,
  defaultGuruId = '',
  defaultJenis = 'pendapatan_tambahan',
  defaultBulan,
  defaultTahun,
  jenisOptions = JENIS_OPTIONS,
  titleCreate = 'Tambah Pendapatan Tambahan Guru',
  titleEdit = 'Edit Pendapatan Tambahan / Komponen Gaji',
  onSaved,
}) {
  const [form, setForm] = useState({
    guru_id: '',
    jenis: defaultJenis,
    nominal: '',
    keterangan: '',
    tanggal: new Date().toISOString().slice(0, 10),
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        guru_id: editing.guru_id || '',
        jenis: editing.jenis || defaultJenis,
        nominal: editing.nominal || '',
        keterangan: editing.keterangan || '',
        tanggal: editing.tanggal ? String(editing.tanggal).slice(0, 10) : new Date().toISOString().slice(0, 10),
      });
    } else {
      const today = new Date();
      const tgl =
        defaultBulan && defaultTahun
          ? `${defaultTahun}-${String(defaultBulan).padStart(2, '0')}-${String(
              Math.min(today.getDate(), new Date(defaultTahun, defaultBulan, 0).getDate())
            ).padStart(2, '0')}`
          : today.toISOString().slice(0, 10);
      setForm({
        guru_id: defaultGuruId || '',
        jenis: defaultJenis,
        nominal: '',
        keterangan: '',
        tanggal: tgl,
      });
    }
  }, [open, editing, defaultGuruId, defaultJenis, defaultBulan, defaultTahun]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.guru_id || !form.nominal || Number(form.nominal) <= 0) {
      toast.error('Guru dan nominal wajib diisi');
      return;
    }
    const parts = String(form.tanggal || '').slice(0, 10).split('-').map(Number);
    const payload = {
      ...form,
      bulan: parts[1] || defaultBulan || new Date().getMonth() + 1,
      tahun: parts[0] || defaultTahun || new Date().getFullYear(),
    };

    setSaving(true);
    try {
      if (editing) {
        await requestPut(API_ENDPOINTS.GAJI.KOMPONEN_DETAIL(editing.id), payload);
        toast.success('Data berhasil diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.GAJI.KOMPONEN, payload);
        toast.success('Data berhasil dicatat');
      }
      onClose?.();
      onSaved?.(payload);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? titleEdit : titleCreate} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField label="Guru / Karyawan" required>
          <AsyncApiSelect
            endpoint={API_ENDPOINTS.GURU.LIST}
            params={{ status: 'aktif' }}
            value={form.guru_id}
            isClearable={false}
            placeholder="Cari nama atau NIP guru..."
            mapOption={(g) => ({ value: g.id, label: `${g.nama} (${g.nip})`, data: g })}
            onChange={(val) => setForm((f) => ({ ...f, guru_id: val }))}
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Jenis" required>
            <AppSelect
              value={form.jenis}
              onChange={(val) => setForm((f) => ({ ...f, jenis: val }))}
              options={jenisOptions}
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
        </div>

        <FormField label="Tanggal" required hint="Periode bulan gaji mengikuti bulan pada tanggal ini.">
          <AppDatePicker
            value={form.tanggal}
            onChange={(val) => setForm((f) => ({ ...f, tanggal: val }))}
            required
          />
        </FormField>

        <FormField label="Keterangan">
          <input
            type="text"
            placeholder="Contoh: Tunjangan piket, kelas tambahan, transport, dll."
            className={inputClass}
            value={form.keterangan}
            onChange={(e) => setForm((f) => ({ ...f, keterangan: e.target.value }))}
          />
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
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
  );
}
