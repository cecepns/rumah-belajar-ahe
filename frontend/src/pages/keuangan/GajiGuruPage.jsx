import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, CheckCircle2, Trash2, Printer, Pencil } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect } from '@/components/AppSelect';
import { KomponenGajiModal } from '@/components/KomponenGajiModal';
import { BULAN_OPTIONS } from '@/utils/options';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost } from '@/utils/request';
import { NAMA_BULAN, formatRupiah, formatTanggal } from '@/utils/format';
import { printSlipGaji } from '@/utils/printReport';

export function GajiGuruPage() {
  const now = new Date();
  const [bulan, setBulan] = useState(now.getMonth() + 1);
  const [tahun, setTahun] = useState(now.getFullYear());
  const [rekap, setRekap] = useState([]);
  const [loadingRekap, setLoadingRekap] = useState(true);

  const [komponenRows, setKomponenRows] = useState([]);
  const [kompPagination, setKompPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [kompModalOpen, setKompModalOpen] = useState(false);
  const [editingKomp, setEditingKomp] = useState(null);

  const [prosesModal, setProsesModal] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoadingRekap(true);
    try {
      const [rRes, kRes] = await Promise.all([
        requestGet(API_ENDPOINTS.GAJI.REKAP, { bulan, tahun }),
        requestGet(API_ENDPOINTS.GAJI.KOMPONEN, { bulan, tahun, page: 1, limit: 25 }),
      ]);
      setRekap(rRes.data || []);
      setKomponenRows(kRes.data || []);
      setKompPagination(kRes.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoadingRekap(false);
    }
  }, [bulan, tahun]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleProsesGaji = async (e) => {
    e.preventDefault();
    if (!prosesModal) return;
    setSaving(true);
    try {
      await requestPost(API_ENDPOINTS.GAJI.PROSES, prosesModal);
      toast.success(`Gaji ${prosesModal.nama_guru} berhasil diproses & masuk Register Gaji`);
      setProsesModal(null);
      loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const kompColumns = [
    { key: 'tanggal', label: 'Tanggal', render: (r) => formatTanggal(r.tanggal) },
    { key: 'nama_guru', label: 'Guru', render: (r) => <span className="font-semibold">{r.nama_guru}</span> },
    { key: 'jenis', label: 'Jenis', render: (r) => <StatusBadge status={r.jenis} /> },
    { key: 'nominal', label: 'Nominal', render: (r) => <span className="font-bold tabular-nums">{formatRupiah(r.nominal)}</span> },
    { key: 'keterangan', label: 'Keterangan' },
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
              setEditingKomp(r);
              setKompModalOpen(true);
            }}
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#7C1248] hover:bg-pink-50"
            title="Edit Komponen"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              confirmToast({
                title: 'Hapus Komponen Gaji',
                message: `Hapus ${r.jenis} ${r.nama_guru}?`,
                onConfirm: async () => {
                  await requestDelete(API_ENDPOINTS.GAJI.KOMPONEN_DETAIL(r.id));
                  toast.success('Dihapus');
                  loadAll();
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
    <Layout title="Rekap Gaji Guru">
      <PageHeader
        title="Perhitungan Gaji Guru (Harian & Per Pertemuan)"
        subtitle="Otomatis menghitung kehadiran harian atau jumlah sesi mengajar + bonus & potongan kasbon"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-36">
              <AppSelect options={BULAN_OPTIONS} value={bulan} onChange={(val) => setBulan(Number(val))} />
            </div>
            <input type="number" value={tahun} onChange={(e) => setTahun(Number(e.target.value))} className="w-24 px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white" />
            <button
              type="button"
              onClick={() => {
                setEditingKomp(null);
                setKompModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7C1248] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Input Tambahan / Bonus / Kasbon
            </button>
          </div>
        }
      />

      {/* Rekap Tabel Kalkulasi */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden mb-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Guru</th>
                <th className="px-4 py-3">Skema Gaji</th>
                <th className="px-4 py-3">Unit (Hari / Sesi)</th>
                <th className="px-4 py-3">Gaji Pokok</th>
                <th className="px-4 py-3">Tambahan / Bonus (+)</th>
                <th className="px-4 py-3">Kasbon (-)</th>
                <th className="px-4 py-3">Gaji Bersih</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loadingRekap ? (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-slate-400">Menghitung rekap gaji...</td>
                </tr>
              ) : (
                rekap.map((r) => (
                  <tr key={r.guru_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.nama_guru}</p>
                      <p className="text-xs text-slate-400 font-mono">{r.nip}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.skema_gaji} />
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">{formatRupiah(r.tarif_unit)}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums font-semibold">
                      {r.jumlah_unit} {r.skema_gaji === 'harian' ? 'hari' : 'sesi'}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{formatRupiah(r.gaji_pokok)}</td>
                    <td className="px-4 py-3 tabular-nums text-emerald-600 font-semibold">
                      +{formatRupiah(r.total_bonus)}
                      {Number(r.pendapatan_tambahan_tetap) > 0 && (
                        <p className="text-[11px] font-normal text-slate-500">
                          Tetap: {formatRupiah(r.pendapatan_tambahan_tetap)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-rose-600 font-semibold">-{formatRupiah(r.total_kasbon)}</td>
                    <td className="px-4 py-3 tabular-nums font-extrabold text-[#7C1248]">{formatRupiah(r.gaji_bersih)}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setProsesModal({
                            ...r,
                            bulan,
                            tahun,
                            catatan: r.catatan || `Gaji ${NAMA_BULAN[bulan - 1]} ${tahun}`,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-[#7C1248] text-white text-xs font-semibold transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {r.status === 'dibayar' ? 'Update Slip' : 'Proses & Bayar'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daftar Pendapatan Tambahan, Bonus & Kasbon */}
      <h3 className="text-sm font-bold text-slate-800 mb-3">Catatan Pendapatan Tambahan, Bonus &amp; Kasbon ({NAMA_BULAN[bulan - 1]} {tahun})</h3>
      <DataTable columns={kompColumns} data={komponenRows} loading={loadingRekap} pagination={kompPagination} />

      <KomponenGajiModal
        open={kompModalOpen}
        onClose={() => {
          setKompModalOpen(false);
          setEditingKomp(null);
        }}
        editing={editingKomp}
        defaultJenis="pendapatan_tambahan"
        defaultBulan={bulan}
        defaultTahun={tahun}
        titleCreate="Input Pendapatan Tambahan / Bonus / Kasbon"
        titleEdit="Edit Pendapatan Tambahan / Komponen Gaji"
        onSaved={loadAll}
      />

      {/* Modal Proses & Sesuaikan Slip Gaji */}
      <Modal open={Boolean(prosesModal)} onClose={() => setProsesModal(null)} title="Finalisasi & Bayar Gaji Guru" size="md">
        {prosesModal && (
          <form onSubmit={handleProsesGaji} className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-3 text-sm">
              <strong>{prosesModal.nama_guru}</strong> • Skema: <span className="uppercase">{prosesModal.skema_gaji}</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <FormField label={prosesModal.skema_gaji === 'harian' ? 'Jumlah Hari Hadir' : 'Jumlah Pertemuan'}>
                <input
                  type="number"
                  className={inputClass}
                  value={prosesModal.jumlah_unit}
                  onChange={(e) => setProsesModal((m) => ({ ...m, jumlah_unit: Number(e.target.value) }))}
                />
              </FormField>
              <FormField label="Tarif per Unit (Rp)">
                <input
                  type="number"
                  className={inputClass}
                  value={prosesModal.tarif_unit}
                  onChange={(e) => setProsesModal((m) => ({ ...m, tarif_unit: Number(e.target.value) }))}
                />
              </FormField>
              <FormField label="Total Bonus (Rp)">
                <input
                  type="number"
                  className={inputClass}
                  value={prosesModal.total_bonus}
                  onChange={(e) => setProsesModal((m) => ({ ...m, total_bonus: Number(e.target.value) }))}
                />
              </FormField>
              <FormField label="Total Kasbon / Potongan (Rp)">
                <input
                  type="number"
                  className={inputClass}
                  value={prosesModal.total_kasbon}
                  onChange={(e) => setProsesModal((m) => ({ ...m, total_kasbon: Number(e.target.value) }))}
                />
              </FormField>
            </div>
            <FormField label="Catatan Slip">
              <input type="text" className={inputClass} value={prosesModal.catatan} onChange={(e) => setProsesModal((m) => ({ ...m, catatan: e.target.value }))} />
            </FormField>
            <div className="p-4 rounded-xl bg-pink-50 border border-pink-100 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-700">Total Gaji Bersih Dibayarkan</span>
              <span className="text-lg font-extrabold text-[#7C1248] tabular-nums">
                {formatRupiah(
                  Math.max(
                    0,
                    Number(prosesModal.jumlah_unit) * Number(prosesModal.tarif_unit) +
                      Number(prosesModal.total_bonus) -
                      Number(prosesModal.total_kasbon)
                  )
                )}
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setProsesModal(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600">Batal</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#7C1248] text-white text-sm font-semibold">
                {saving ? 'Memproses...' : 'Simpan & Bayar Gaji'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </Layout>
  );
}

export function RegisterGajiPage() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [slipModal, setSlipModal] = useState(null);

  const fetchList = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      try {
        const res = await requestGet(API_ENDPOINTS.GAJI.REGISTER, { page, limit, search: debouncedSearch });
        setRows(res.data || []);
        setPagination(res.pagination);
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, pagination.limit]
  );

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [debouncedSearch]);

  const columns = [
    { key: 'no_slip', label: 'No. Slip', render: (r) => <span className="font-mono font-bold text-xs">{r.no_slip}</span> },
    { key: 'nama_guru', label: 'Guru', render: (r) => <span className="font-semibold">{r.nama_guru}</span> },
    { key: 'periode', label: 'Periode', render: (r) => `${NAMA_BULAN[r.bulan - 1]} ${r.tahun}` },
    { key: 'skema_gaji', label: 'Skema', render: (r) => <StatusBadge status={r.skema_gaji} /> },
    { key: 'gaji_bersih', label: 'Gaji Bersih', render: (r) => <span className="font-bold text-[#7C1248] tabular-nums">{formatRupiah(r.gaji_bersih)}</span> },
    { key: 'tanggal_bayar', label: 'Tgl Bayar', render: (r) => formatTanggal(r.tanggal_bayar) },
    {
      key: 'aksi',
      label: 'Slip',
      className: 'text-right',
      cellClassName: 'text-right',
      render: (r) => (
        <button
          type="button"
          onClick={() => setSlipModal(r)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
        >
          <Printer className="w-3.5 h-3.5" />
          Slip Gaji
        </button>
      ),
    },
  ];

  return (
    <Layout title="Register Gaji (History)">
      <PageHeader title="Register Gaji (Riwayat Pembayaran Gaji)" />
      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari no slip atau nama guru..."
        pagination={pagination}
        onPageChange={(p) => fetchList(p, pagination.limit)}
        onLimitChange={(l) => fetchList(1, l)}
      />

      <Modal
        open={Boolean(slipModal)}
        onClose={() => setSlipModal(null)}
        title="Slip Gaji Digital"
        size="md"
        footer={
          <button type="button" onClick={() => printSlipGaji(slipModal)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7C1248] text-white text-sm font-semibold no-print">
            <Printer className="w-4 h-4" />
            Cetak / Simpan PDF
          </button>
        }
      >
        {slipModal && (
          <div className="border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-dashed border-slate-200 pb-4">
              <div>
                <h4 className="font-bold text-slate-900">Rumah Belajar Anak Hebat</h4>
                <p className="text-xs text-slate-500">Slip Gaji • {NAMA_BULAN[slipModal.bulan - 1]} {slipModal.tahun}</p>
              </div>
              <span className="font-mono text-xs font-bold text-slate-600">{slipModal.no_slip}</span>
            </div>
            <div className="grid grid-cols-2 gap-y-2 text-sm">
              <span className="text-slate-500">Nama Guru</span>
              <span className="font-semibold text-right">{slipModal.nama_guru}</span>
              <span className="text-slate-500">Skema</span>
              <span className="font-medium text-right uppercase">{slipModal.skema_gaji} ({slipModal.jumlah_unit} x {formatRupiah(slipModal.tarif_unit)})</span>
              <span className="text-slate-500">Gaji Pokok</span>
              <span className="font-medium text-right tabular-nums">{formatRupiah(slipModal.gaji_pokok)}</span>
              <span className="text-slate-500">Bonus</span>
              <span className="font-medium text-emerald-600 text-right tabular-nums">+{formatRupiah(slipModal.total_bonus)}</span>
              <span className="text-slate-500">Kasbon / Potongan</span>
              <span className="font-medium text-rose-600 text-right tabular-nums">-{formatRupiah(slipModal.total_kasbon)}</span>
            </div>
            <div className="pt-3 border-t border-dashed border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-900">Gaji Bersih Diterima</span>
              <span className="text-lg font-extrabold text-[#7C1248] tabular-nums">{formatRupiah(slipModal.gaji_bersih)}</span>
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  );
}
