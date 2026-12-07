import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, Tags, Trash2 } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { KategoriManagerModal } from '@/components/KategoriManagerModal';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect, AsyncApiSelect } from '@/components/AppSelect';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost, requestPut } from '@/utils/request';
import { formatJam } from '@/utils/format';

const INITIAL_FORM = {
  nama_kelas: '',
  program_id: '',
  guru_id: '',
  kategori: 'baca',
  kapasitas_maksimal: 5,
  hari: 'Senin, Rabu, Jumat',
  jam_mulai: '09:00',
  jam_selesai: '10:00',
  ruangan: 'Ruang Ceria 1',
  status: 'aktif',
};

export function KelasPage() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);

  const [programs, setPrograms] = useState([]);
  const [gurus, setGurus] = useState([]);
  const [kategoris, setKategoris] = useState([]);
  const [kategoriFilter, setKategoriFilter] = useState('');
  const [kategoriModalOpen, setKategoriModalOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const fetchRefs = useCallback(async () => {
    try {
      const [pRes, gRes, kRes] = await Promise.all([
        requestGet(API_ENDPOINTS.PROGRAM.LIST, { limit: 100 }),
        requestGet(API_ENDPOINTS.GURU.LIST, { limit: 100, status: 'aktif' }),
        requestGet(API_ENDPOINTS.KATEGORI.LIST, { limit: 100, jenis: 'kelas' }),
      ]);
      setPrograms(pRes.data || []);
      setGurus(gRes.data || []);
      setKategoris(kRes.data || []);
    } catch {
      // Ignore
    }
  }, []);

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
      try {
        const res = await requestGet(API_ENDPOINTS.KELAS.LIST, {
          page,
          limit,
          search: debouncedSearch,
          kategori: kategoriFilter,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, kategoriFilter, pagination.limit]
  );

  useEffect(() => {
    fetchRefs();
  }, [fetchRefs]);

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [debouncedSearch, kategoriFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...INITIAL_FORM, program_id: programs[0]?.id || '' });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditing(r);
    setForm({
      nama_kelas: r.nama_kelas,
      program_id: r.program_id,
      guru_id: r.guru_id || '',
      kategori: r.kategori,
      kapasitas_maksimal: r.kapasitas_maksimal,
      hari: r.hari,
      jam_mulai: formatJam(r.jam_mulai),
      jam_selesai: formatJam(r.jam_selesai),
      ruangan: r.ruangan || '',
      status: r.status,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await requestPut(API_ENDPOINTS.KELAS.DETAIL(editing.id), form);
        toast.success('Kelas diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.KELAS.LIST, form);
        toast.success('Kelas ditambahkan');
      }
      setModalOpen(false);
      fetchList(pagination.page, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'nama_kelas',
      label: 'Kelas',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.nama_kelas}</p>
          <p className="text-xs text-slate-500">{r.nama_program}</p>
        </div>
      ),
    },
    {
      key: 'kategori',
      label: 'Kategori',
      render: (r) => <StatusBadge status={r.kategori} label={kategoriMap[r.kategori]?.nama} />,
    },
    {
      key: 'kapasitas',
      label: 'Terisi / Maks',
      render: (r) => (
        <span className="font-bold tabular-nums">
          {r.terisi} / {r.kapasitas_maksimal} siswa
        </span>
      ),
    },
    {
      key: 'jadwal',
      label: 'Jadwal & Ruang',
      render: (r) => (
        <div>
          <p className="text-slate-800">{r.hari}</p>
          <p className="text-xs text-slate-500 tabular-nums">
            {formatJam(r.jam_mulai)} - {formatJam(r.jam_selesai)} • {r.ruangan}
          </p>
        </div>
      ),
    },
    { key: 'nama_guru', label: 'Guru Wali' },
    {
      key: 'aksi',
      label: 'Aksi',
      className: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button type="button" onClick={() => openEdit(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-[#7C1248] hover:bg-pink-50">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              confirmToast({
                title: 'Hapus Kelas',
                message: `Hapus kelas ${r.nama_kelas}?`,
                onConfirm: async () => {
                  await requestDelete(API_ENDPOINTS.KELAS.DETAIL(r.id));
                  toast.success('Kelas dihapus');
                  fetchList(pagination.page, pagination.limit);
                },
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <Layout title="Data Kelas">
      <PageHeader
        title="Data Kelas"
        actions={
          <div className="flex flex-wrap items-center gap-2">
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
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Tambah Kelas
            </button>
          </div>
        }
      />

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari kelas, hari, guru..."
        filters={
          <div className="w-48">
            <AppSelect
              options={[
                { value: '', label: 'Semua Kategori' },
                ...kategoris.map((k) => ({ value: k.kode, label: k.nama })),
              ]}
              value={kategoriFilter}
              onChange={(val) => setKategoriFilter(val)}
            />
          </div>
        }
        pagination={pagination}
        onPageChange={(p) => fetchList(p, pagination.limit)}
        onLimitChange={(l) => fetchList(1, l)}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Kelas' : 'Tambah Kelas'} size="md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Kelas" required>
              <input
                type="text"
                className={inputClass}
                value={form.nama_kelas}
                onChange={(e) => setForm((f) => ({ ...f, nama_kelas: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="Program" required>
              <AsyncApiSelect
                endpoint={API_ENDPOINTS.PROGRAM.LIST}
                params={{ status: 'aktif' }}
                value={form.program_id}
                selectedLabel={editing?.nama_program}
                isClearable={false}
                placeholder="Cari program..."
                mapOption={(p) => ({ value: p.id, label: p.nama_program, data: p })}
                onChange={(val, prog) =>
                  setForm((f) => ({
                    ...f,
                    program_id: val,
                    kategori: prog?.kategori || f.kategori,
                    kapasitas_maksimal: prog?.kapasitas_default || (prog?.kategori === 'bimbel' ? 8 : 5),
                  }))
                }
              />
            </FormField>
            <FormField label="Kategori Kelas" required>
              <AppSelect
                value={form.kategori}
                onChange={(val) =>
                  setForm((f) => ({
                    ...f,
                    kategori: val,
                    kapasitas_maksimal: kategoriMap[val]?.kapasitas_default || (val === 'bimbel' ? 8 : 5),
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
            <FormField label="Kapasitas Maksimal" required>
              <input
                type="number"
                min={1}
                className={inputClass}
                value={form.kapasitas_maksimal}
                onChange={(e) => setForm((f) => ({ ...f, kapasitas_maksimal: e.target.value }))}
                required
              />
            </FormField>
            <FormField label="Guru Wali">
              <AsyncApiSelect
                endpoint={API_ENDPOINTS.GURU.LIST}
                params={{ status: 'aktif' }}
                value={form.guru_id}
                selectedLabel={editing?.nama_guru}
                placeholder="Cari nama guru..."
                mapOption={(g) => ({ value: g.id, label: g.nama, data: g })}
                onChange={(val) => setForm((f) => ({ ...f, guru_id: val }))}
              />
            </FormField>
            <FormField label="Ruangan">
              <input
                type="text"
                className={inputClass}
                value={form.ruangan}
                onChange={(e) => setForm((f) => ({ ...f, ruangan: e.target.value }))}
              />
            </FormField>
            <FormField label="Hari" required>
              <input
                type="text"
                className={inputClass}
                value={form.hari}
                onChange={(e) => setForm((f) => ({ ...f, hari: e.target.value }))}
                required
              />
            </FormField>
            <div className="grid grid-cols-2 gap-2">
              <FormField label="Jam Mulai" required>
                <input
                  type="time"
                  className={inputClass}
                  value={form.jam_mulai}
                  onChange={(e) => setForm((f) => ({ ...f, jam_mulai: e.target.value }))}
                  required
                />
              </FormField>
              <FormField label="Jam Selesai" required>
                <input
                  type="time"
                  className={inputClass}
                  value={form.jam_selesai}
                  onChange={(e) => setForm((f) => ({ ...f, jam_selesai: e.target.value }))}
                  required
                />
              </FormField>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#7C1248] text-white text-sm font-semibold">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      <KategoriManagerModal
        open={kategoriModalOpen}
        onClose={() => setKategoriModalOpen(false)}
        defaultJenis="kelas"
        onUpdated={fetchRefs}
      />
    </Layout>
  );
}
