import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Wallet, MessageCircle, Pencil, Trash2, CheckCircle2, Download, Copy, Check, Image as ImageIcon, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { KuitansiModal } from '@/components/KuitansiModal';
import { confirmToast } from '@/components/ConfirmToast';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect, AsyncApiSelect } from '@/components/AppSelect';
import { AppDatePicker } from '@/components/AppDatePicker';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestDelete, requestGet, requestPost, requestPut } from '@/utils/request';
import { buildWhatsAppUrl, formatRupiah, formatTanggal } from '@/utils/format';
import { JENJANG_FILTER_OPTIONS, JENJANG_OPTIONS } from '@/utils/options';
import {
  copyAllPaketFlyer,
  copySinglePaketFlyer,
  downloadAllPaketFlyer,
  downloadSinglePaketFlyer,
  getPaketTheme,
} from '@/utils/paketFlyerImage';

function parsePlan(str) {
  try {
    const arr = JSON.parse(str || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function PaketSppPage() {
  const [tab, setTab] = useState('langganan'); // 'langganan' | 'master'
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [statusFilter, setStatusFilter] = useState('');
  const [jenjangFilter, setJenjangFilter] = useState('');

  const [pakets, setPakets] = useState([]);
  const [settings, setSettings] = useState({});

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollForm, setEnrollForm] = useState({
    siswa_id: '',
    paket_id: '',
    tanggal_mulai: new Date().toISOString().slice(0, 10),
    termasuk_pendaftaran: true,
    bayar_awal: 0,
    metode: 'transfer',
    catatan: '',
  });

  const [bayarModal, setBayarModal] = useState(null);
  const [bayarForm, setBayarForm] = useState({
    nominal: 0,
    metode: 'transfer',
    tanggal_bayar: new Date().toISOString().slice(0, 10),
    keterangan: '',
  });
  const [kuitansiRow, setKuitansiRow] = useState(null);

  const [paketModal, setPaketModal] = useState(false);
  const [editingPaket, setEditingPaket] = useState(null);
  const [paketForm, setPaketForm] = useState({
    nama_paket: '',
    badge: '',
    jenjang: 'TK-SD',
    durasi_bulan: 3,
    spp_normal_per_bulan: 150000,
    diskon_spp_persen: 5,
    harga_spp_paket: 427500,
    biaya_pendaftaran_default: 150000,
    total_paket_baru: 577500,
    maks_cicilan: 2,
    rencana_cicilan_default: '[377500,200000]',
    keterangan: '',
    status: 'aktif',
  });
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const loadRefs = useCallback(async () => {
    try {
      const [pRes, sRes] = await Promise.all([
        requestGet(API_ENDPOINTS.PAKET_SPP.LIST, { limit: 100 }),
        requestGet(API_ENDPOINTS.PENGATURAN),
      ]);
      setPakets(pRes.data || []);
      setSettings(sRes.data || {});
    } catch {
      // Ignore
    }
  }, []);

  const fetchLangganan = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      try {
        const res = await requestGet(API_ENDPOINTS.LANGGANAN_PAKET.LIST, {
          page,
          limit,
          search: debouncedSearch,
          status: statusFilter,
          jenjang: jenjangFilter,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, statusFilter, jenjangFilter, pagination.limit]
  );

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  useEffect(() => {
    fetchLangganan(1, pagination.limit);
  }, [debouncedSearch, statusFilter, jenjangFilter]);

  const selectedPaket = pakets.find((p) => String(p.id) === String(enrollForm.paket_id));
  const calculatedTotal = selectedPaket
    ? Number(selectedPaket.harga_spp_paket) +
      (enrollForm.termasuk_pendaftaran ? Number(selectedPaket.biaya_pendaftaran_default) : 0)
    : 0;

  const handleSelectPaket = (paketId) => {
    const pkt = pakets.find((p) => String(p.id) === String(paketId));
    const plan = parsePlan(pkt?.rencana_cicilan_default);
    const firstAmount = pkt
      ? enrollForm.termasuk_pendaftaran && plan[0]
        ? plan[0]
        : Number(pkt.harga_spp_paket)
      : 0;
    setEnrollForm((f) => ({
      ...f,
      paket_id: paketId,
      bayar_awal: firstAmount,
    }));
  };

  const handleEnroll = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await requestPost(API_ENDPOINTS.LANGGANAN_PAKET.LIST, enrollForm);
      toast.success('Paket SPP siswa berhasil didaftarkan');
      setEnrollOpen(false);
      fetchLangganan(1, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openBayarCicilan = (row) => {
    const plan = parsePlan(row.rencana_cicilan);
    const nextIdx = Number(row.cicilan_ke_terakhir || 0);
    const suggested = plan[nextIdx] ? Math.min(Number(row.sisa_tagihan), Number(plan[nextIdx])) : Number(row.sisa_tagihan);
    setBayarModal(row);
    setBayarForm({
      nominal: suggested,
      metode: 'transfer',
      tanggal_bayar: new Date().toISOString().slice(0, 10),
      keterangan: '',
    });
  };

  const handleBayarCicilan = async (e) => {
    e.preventDefault();
    if (!bayarModal) return;
    setSaving(true);
    try {
      const res = await requestPost(API_ENDPOINTS.LANGGANAN_PAKET.BAYAR(bayarModal.id), bayarForm);
      toast.success(res.message);
      setBayarModal(null);
      if (res.data) setKuitansiRow(res.data);
      fetchLangganan(pagination.page, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePaket = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingPaket) {
        await requestPut(API_ENDPOINTS.PAKET_SPP.DETAIL(editingPaket.id), paketForm);
        toast.success('Master paket diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.PAKET_SPP.LIST, paketForm);
        toast.success('Master paket ditambahkan');
      }
      setPaketModal(false);
      loadRefs();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'nama_siswa',
      label: 'Siswa',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.nama_siswa}</p>
          <p className="text-xs text-slate-500">{r.nama_ortu} • {r.no_hp_ortu}</p>
        </div>
      ),
    },
    {
      key: 'nama_paket',
      label: 'Paket & Periode',
      render: (r) => (
        <div>
          <p className="font-bold text-[#7C1248]">{r.nama_paket}</p>
          <p className="text-xs text-slate-500">
            {formatTanggal(r.tanggal_mulai)} s/d {formatTanggal(r.tanggal_selesai)}
          </p>
        </div>
      ),
    },
    {
      key: 'progres',
      label: 'Progres Cicilan',
      render: (r) => {
        const pct = Number(r.total_tagihan) > 0 ? Math.min(100, Math.round((Number(r.total_terbayar) / Number(r.total_tagihan)) * 100)) : 100;
        return (
          <div className="min-w-[160px]">
            <div className="flex justify-between text-xs font-semibold mb-1 tabular-nums">
              <span>{formatRupiah(r.total_terbayar)}</span>
              <span className="text-slate-400">/ {formatRupiah(r.total_tagihan)}</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-full rounded-full ${r.status === 'lunas' ? 'bg-emerald-500' : 'bg-[#7C1248]'}`} style={{ width: `${pct}%` }} />
            </div>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              Cicilan {r.cicilan_ke_terakhir}/{r.maks_cicilan} • Sisa: <strong className="text-rose-600">{formatRupiah(r.sisa_tagihan)}</strong>
            </p>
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
        <div className="inline-flex items-center gap-1.5">
          {r.status !== 'lunas' && (
            <>
              <button
                type="button"
                onClick={() => openBayarCicilan(r)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#7C1248] hover:bg-[#640D39] text-white text-xs font-semibold"
              >
                <Wallet className="w-3.5 h-3.5" />
                Bayar Cicilan
              </button>
              <a
                href={buildWhatsAppUrl(
                  r.no_hp_ortu,
                  `Assalamu’alaikum Ayah/Bunda 🙏\n\nMengingatkan sisa cicilan *${r.nama_paket}* Ananda *${r.nama_siswa}*:\n💰 Total Paket: ${formatRupiah(r.total_tagihan)}\n✅ Sudah Dibayar: ${formatRupiah(r.total_terbayar)}\n📌 Sisa Tagihan: *${formatRupiah(r.sisa_tagihan)}*\n\nPembayaran dapat ditransfer ke ${settings.bank_nama || 'BCA'} a/n ${settings.bank_atas_nama || 'Irma Indriani'} (${settings.bank_no_rek || '1970542236'}) atau tunai di Rumah Belajar. Terima kasih 🙏`
                )}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                title="Kirim Reminder Cicilan WA"
              >
                <MessageCircle className="w-4 h-4" />
              </a>
            </>
          )}
          <button
            type="button"
            onClick={() =>
              confirmToast({
                title: 'Hapus Langganan Paket',
                message: `Hapus paket ${r.nama_paket} milik ${r.nama_siswa}?`,
                onConfirm: async () => {
                  await requestDelete(API_ENDPOINTS.LANGGANAN_PAKET.DETAIL(r.id));
                  toast.success('Dihapus');
                  fetchLangganan(pagination.page, pagination.limit);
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
    <Layout title="Paket SPP & Cicilan">
      <PageHeader
        title="Sistem Paket SPP & Cicilan Siswa"
        subtitle="Paket 1, 3, 6, dan 12 bulan dengan diskon komponen SPP serta pembayaran cicilan bertahap"
        actions={
          tab === 'langganan' ? (
            <button
              type="button"
              onClick={() => {
                const defaultPkt = pakets[1] || pakets[0];
                const plan = parsePlan(defaultPkt?.rencana_cicilan_default);
                setEnrollForm({
                  siswa_id: '',
                  paket_id: defaultPkt?.id || '',
                  tanggal_mulai: new Date().toISOString().slice(0, 10),
                  termasuk_pendaftaran: true,
                  bayar_awal: plan[0] || defaultPkt?.total_paket_baru || 0,
                  metode: 'transfer',
                  catatan: '',
                });
                setEnrollOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Daftarkan Paket Siswa
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pakets.length === 0 || busyId === 'all'}
                onClick={async () => {
                  setBusyId('all');
                  try {
                    await copyAllPaketFlyer(pakets, settings);
                    setCopiedId('all');
                    toast.success('Brosur semua paket disalin! Langsung paste di WhatsApp.');
                    setTimeout(() => setCopiedId(null), 2500);
                  } catch (err) {
                    toast.error(err?.message || 'Gagal menyalin brosur');
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
              >
                {copiedId === 'all' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copiedId === 'all' ? 'Brosur Tersalin' : 'Copy Brosur Semua Paket'}
              </button>
              <button
                type="button"
                disabled={pakets.length === 0 || busyId === 'all-dl'}
                onClick={async () => {
                  setBusyId('all-dl');
                  try {
                    await downloadAllPaketFlyer(pakets, settings);
                    toast.success('Brosur semua paket diunduh');
                  } catch (err) {
                    toast.error(err?.message || 'Gagal mengunduh brosur');
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
              >
                <ImageIcon className="w-4 h-4" />
                Download Brosur
              </button>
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
                onClick={() => {
                  setEditingPaket(null);
                  setPaketForm({
                    nama_paket: '',
                    badge: '',
                    jenjang: 'TK-SD',
                    durasi_bulan: 3,
                    spp_normal_per_bulan: 150000,
                    diskon_spp_persen: 5,
                    harga_spp_paket: 427500,
                    biaya_pendaftaran_default: 150000,
                    total_paket_baru: 577500,
                    maks_cicilan: 2,
                    rencana_cicilan_default: '[377500,200000]',
                    keterangan: '',
                    status: 'aktif',
                  });
                  setPaketModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] text-white text-sm font-semibold"
              >
                <Plus className="w-4 h-4" />
                Tambah Master Paket
              </button>
            </div>
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200">
          <button
            type="button"
            onClick={() => setTab('langganan')}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold ${tab === 'langganan' ? 'bg-[#7C1248] text-white' : 'text-slate-600'}`}
          >
            Langganan &amp; Cicilan Siswa
          </button>
          <button
            type="button"
            onClick={() => setTab('master')}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold ${tab === 'master' ? 'bg-[#7C1248] text-white' : 'text-slate-600'}`}
          >
            Daftar Paket SPP ({pakets.length})
          </button>
        </div>

        <div className="w-56">
          <AppSelect options={JENJANG_FILTER_OPTIONS} value={jenjangFilter} onChange={(val) => setJenjangFilter(val)} />
        </div>
      </div>

      {tab === 'langganan' ? (
        <DataTable
          columns={columns}
          data={rows}
          loading={loading}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari nama siswa, ortu, paket..."
          filters={
            <div className="w-44">
              <AppSelect
                value={statusFilter}
                onChange={(val) => setStatusFilter(val)}
                options={[
                  { value: '', label: 'Semua Status' },
                  { value: 'aktif_cicilan', label: 'Cicilan Berjalan' },
                  { value: 'lunas', label: 'Lunas' },
                ]}
              />
            </div>
          }
          pagination={pagination}
          onPageChange={(p) => fetchLangganan(p, pagination.limit)}
          onLimitChange={(l) => fetchLangganan(1, l)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {pakets
            .filter((p) => !jenjangFilter || p.jenjang === jenjangFilter)
            .map((p) => {
            const plan = parsePlan(p.rencana_cicilan_default);
            const normalTotal = Number(p.spp_normal_per_bulan) * Number(p.durasi_bulan) + Number(p.biaya_pendaftaran_default);
            const savings = Math.max(0, normalTotal - Number(p.total_paket_baru));
            const theme = getPaketTheme(p.durasi_bulan);

            return (
              <div
                key={p.id}
                className={`bg-white rounded-2xl border-2 ${theme.borderTailwind} shadow-sm overflow-hidden flex flex-col justify-between transition-transform hover:-translate-y-0.5`}
              >
                <div>
                  {/* Colorful Header Ribbon */}
                  <div className={`bg-gradient-to-r ${theme.headerTailwind} px-5 py-4 text-white relative`}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPaket(p);
                        setPaketForm(p);
                        setPaketModal(true);
                      }}
                      title="Edit Paket"
                      className="absolute top-3 right-3 p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-white/85 pr-7">
                      {p.jenjang || 'TK-SD'} • {p.badge || `Program ${p.durasi_bulan} Bulan`}
                    </p>
                    <h3 className="text-xl font-extrabold mt-0.5 tracking-tight">{p.nama_paket}</h3>
                  </div>

                  {/* Body */}
                  <div className="p-5">
                    <div className="text-center pb-4 border-b border-dashed border-slate-200">
                      {savings > 0 && (
                        <p className="text-xs text-slate-400 line-through tabular-nums">
                          {formatRupiah(normalTotal)}
                        </p>
                      )}
                      <p className={`text-3xl font-extrabold tabular-nums mt-0.5 ${theme.priceTailwind}`}>
                        {formatRupiah(p.total_paket_baru)}
                      </p>
                      {savings > 0 && (
                        <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-bold border border-rose-200 tabular-nums">
                          Hemat {formatRupiah(savings)} ({p.diskon_spp_persen}% SPP)
                        </span>
                      )}
                    </div>

                    <ul className="mt-4 space-y-2 text-xs text-slate-700">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>
                          SPP {p.durasi_bulan} bln setelah diskon:{' '}
                          <strong className="tabular-nums">{formatRupiah(p.harga_spp_paket)}</strong>
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>
                          Pendaftaran + Media Belajar:{' '}
                          <strong className="tabular-nums">{formatRupiah(p.biaya_pendaftaran_default)}</strong>
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Modul Belajar &amp; Worksheet Harian</span>
                      </li>
                    </ul>

                    <div className={`mt-4 rounded-xl border p-3 ${theme.softTailwind}`}>
                      <p className="text-[11px] font-extrabold text-slate-800 uppercase text-center mb-2">
                        {Number(p.maks_cicilan) > 1
                          ? `Bisa Dicicil ${p.maks_cicilan}x`
                          : 'Pembayaran 1 Kali (Lunas)'}
                      </p>
                      {plan.length > 1 ? (
                        <div className={`grid gap-1.5 ${plan.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                          {plan.map((amt, idx) => (
                            <div
                              key={idx}
                              className="bg-white rounded-lg border border-slate-200/80 px-2.5 py-1.5 text-center"
                            >
                              <p className="text-[10px] text-slate-500 font-semibold">Cicilan {idx + 1}</p>
                              <p className="text-xs font-extrabold text-slate-900 tabular-nums">
                                {formatRupiah(amt)}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-center text-xs font-semibold text-slate-600">
                          Sekali bayar lunas • Praktis
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Flyer Action Buttons */}
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyId === `copy-${p.id}`}
                    onClick={async () => {
                      setBusyId(`copy-${p.id}`);
                      try {
                        await copySinglePaketFlyer(p, settings);
                        setCopiedId(p.id);
                        toast.success(`Flyer ${p.nama_paket} disalin! Paste langsung di WhatsApp.`);
                        setTimeout(() => setCopiedId(null), 2500);
                      } catch (err) {
                        toast.error(err?.message || 'Gagal menyalin gambar flyer');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors disabled:opacity-60"
                  >
                    {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === p.id ? 'Tersalin' : 'Copy Flyer'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === `dl-${p.id}`}
                    onClick={async () => {
                      setBusyId(`dl-${p.id}`);
                      try {
                        await downloadSinglePaketFlyer(p, settings);
                        toast.success(`Flyer ${p.nama_paket} berhasil diunduh`);
                      } catch (err) {
                        toast.error(err?.message || 'Gagal mengunduh flyer');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Daftarkan Paket Siswa */}
      <Modal open={enrollOpen} onClose={() => setEnrollOpen(false)} title="Daftarkan Paket SPP Siswa" size="md">
        <form onSubmit={handleEnroll} className="space-y-4">
          <FormField label="Siswa" required>
            <AsyncApiSelect
              endpoint={API_ENDPOINTS.SISWA.LIST}
              params={{ status: 'aktif' }}
              value={enrollForm.siswa_id}
              isClearable={false}
              placeholder="Cari nama atau NIS siswa..."
              mapOption={(s) => ({ value: s.id, label: `${s.nama_siswa} (${s.nis})`, data: s })}
              onChange={(val) => setEnrollForm((f) => ({ ...f, siswa_id: val }))}
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Pilih Paket SPP" required>
              <AppSelect
                value={enrollForm.paket_id}
                onChange={handleSelectPaket}
                options={pakets.map((p) => ({
                  value: p.id,
                  label: `${p.nama_paket} (SPP ${formatRupiah(p.harga_spp_paket)})`,
                }))}
              />
            </FormField>
            <FormField label="Tanggal Mulai Paket" required>
              <AppDatePicker
                value={enrollForm.tanggal_mulai}
                onChange={(val) => setEnrollForm((f) => ({ ...f, tanggal_mulai: val }))}
                required
              />
            </FormField>
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={enrollForm.termasuk_pendaftaran}
              onChange={(e) => {
                const checked = e.target.checked;
                const newTotal = selectedPaket
                  ? Number(selectedPaket.harga_spp_paket) + (checked ? Number(selectedPaket.biaya_pendaftaran_default) : 0)
                  : 0;
                setEnrollForm((f) => ({
                  ...f,
                  termasuk_pendaftaran: checked,
                  bayar_awal: Math.min(newTotal, Number(f.bayar_awal || newTotal)),
                }));
              }}
              className="w-4 h-4 accent-[#7C1248]"
            />
            <span className="font-medium text-slate-700">
              Sertakan Biaya Pendaftaran + Media Belajar ({formatRupiah(selectedPaket?.biaya_pendaftaran_default || 150000)})
            </span>
          </label>

          {selectedPaket && (
            <div className="p-4 rounded-xl bg-pink-50/70 border border-pink-100 text-xs space-y-1">
              <div className="flex justify-between">
                <span>Komponen SPP ({selectedPaket.durasi_bulan} bln, diskon {selectedPaket.diskon_spp_persen}%):</span>
                <strong className="tabular-nums">{formatRupiah(selectedPaket.harga_spp_paket)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Pendaftaran + Media Belajar (tanpa diskon):</span>
                <strong className="tabular-nums">
                  {formatRupiah(enrollForm.termasuk_pendaftaran ? selectedPaket.biaya_pendaftaran_default : 0)}
                </strong>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-[#7C1248] pt-1.5 border-t border-pink-200">
                <span>Total Tagihan Paket:</span>
                <span className="tabular-nums">{formatRupiah(calculatedTotal)}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Pembayaran Awal / Cicilan Ke-1 (Rp)">
              <input
                type="number"
                className={inputClass}
                value={enrollForm.bayar_awal}
                onChange={(e) => setEnrollForm((f) => ({ ...f, bayar_awal: e.target.value }))}
              />
            </FormField>
            <FormField label="Metode Pembayaran">
              <AppSelect
                value={enrollForm.metode}
                onChange={(val) => setEnrollForm((f) => ({ ...f, metode: val }))}
                options={[
                  { value: 'transfer', label: 'Transfer Bank' },
                  { value: 'tunai', label: 'Tunai' },
                  { value: 'qris', label: 'QRIS' },
                ]}
              />
            </FormField>
          </div>

          <FormField label="Catatan">
            <input type="text" className={inputClass} value={enrollForm.catatan} onChange={(e) => setEnrollForm((f) => ({ ...f, catatan: e.target.value }))} />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEnrollOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600">Batal</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#7C1248] text-white text-sm font-semibold">{saving ? 'Menyimpan...' : 'Simpan Paket'}</button>
          </div>
        </form>
      </Modal>

      {/* Modal Bayar Cicilan */}
      <Modal open={Boolean(bayarModal)} onClose={() => setBayarModal(null)} title={`Bayar Cicilan - ${bayarModal?.nama_siswa || ''}`} size="sm">
        {bayarModal && (
          <form onSubmit={handleBayarCicilan} className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span>Paket:</span>
                <strong>{bayarModal.nama_paket}</strong>
              </div>
              <div className="flex justify-between">
                <span>Total Tagihan:</span>
                <strong className="tabular-nums">{formatRupiah(bayarModal.total_tagihan)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Sudah Dibayar:</span>
                <strong className="text-emerald-700 tabular-nums">{formatRupiah(bayarModal.total_terbayar)}</strong>
              </div>
              <div className="flex justify-between text-sm font-bold text-rose-600 pt-1.5 border-t border-slate-200">
                <span>Sisa Tagihan:</span>
                <span className="tabular-nums">{formatRupiah(bayarModal.sisa_tagihan)}</span>
              </div>
            </div>

            <FormField label={`Nominal Cicilan Ke-${Number(bayarModal.cicilan_ke_terakhir) + 1} (Rp)`} required>
              <input
                type="number"
                max={bayarModal.sisa_tagihan}
                className={inputClass}
                value={bayarForm.nominal}
                onChange={(e) => setBayarForm((f) => ({ ...f, nominal: e.target.value }))}
                required
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Metode">
                <AppSelect
                  value={bayarForm.metode}
                  onChange={(val) => setBayarForm((f) => ({ ...f, metode: val }))}
                  options={[
                    { value: 'transfer', label: 'Transfer' },
                    { value: 'tunai', label: 'Tunai' },
                    { value: 'qris', label: 'QRIS' },
                  ]}
                />
              </FormField>
              <FormField label="Tanggal Bayar">
                <AppDatePicker value={bayarForm.tanggal_bayar} onChange={(val) => setBayarForm((f) => ({ ...f, tanggal_bayar: val }))} required />
              </FormField>
            </div>
            <FormField label="Keterangan (Opsional)">
              <input type="text" className={inputClass} value={bayarForm.keterangan} onChange={(e) => setBayarForm((f) => ({ ...f, keterangan: e.target.value }))} />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBayarModal(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600">Batal</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#7C1248] text-white text-sm font-semibold">{saving ? 'Memproses...' : 'Catat Cicilan'}</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Edit / Tambah Master Paket */}
      <Modal open={paketModal} onClose={() => setPaketModal(false)} title={editingPaket ? 'Edit Paket SPP' : 'Tambah Paket SPP'} size="md">
        <form onSubmit={handleSavePaket} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Nama Paket" required>
              <input type="text" className={inputClass} value={paketForm.nama_paket} onChange={(e) => setPaketForm((f) => ({ ...f, nama_paket: e.target.value }))} required />
            </FormField>
            <FormField label="Label Badge">
              <input type="text" className={inputClass} value={paketForm.badge || ''} onChange={(e) => setPaketForm((f) => ({ ...f, badge: e.target.value }))} />
            </FormField>
            <FormField label="Jenjang / Mapel" required>
              <AppSelect
                options={JENJANG_OPTIONS}
                value={paketForm.jenjang || 'TK-SD'}
                onChange={(val) => setPaketForm((f) => ({ ...f, jenjang: val }))}
              />
            </FormField>
            <FormField label="Durasi (Bulan)" required>
              <input type="number" min={1} className={inputClass} value={paketForm.durasi_bulan} onChange={(e) => setPaketForm((f) => ({ ...f, durasi_bulan: e.target.value }))} required />
            </FormField>
            <FormField label="Diskon SPP (%)">
              <input type="number" min={0} max={90} className={inputClass} value={paketForm.diskon_spp_persen} onChange={(e) => setPaketForm((f) => ({ ...f, diskon_spp_persen: e.target.value }))} />
            </FormField>
            <FormField label="Harga SPP Paket (Setelah Diskon)" required>
              <input type="number" className={inputClass} value={paketForm.harga_spp_paket} onChange={(e) => setPaketForm((f) => ({ ...f, harga_spp_paket: e.target.value }))} required />
            </FormField>
            <FormField label="Biaya Pendaftaran + Media Default">
              <input type="number" className={inputClass} value={paketForm.biaya_pendaftaran_default} onChange={(e) => setPaketForm((f) => ({ ...f, biaya_pendaftaran_default: e.target.value }))} />
            </FormField>
            <FormField label="Total Paket Baru (SPP + Daftar)" required>
              <input type="number" className={inputClass} value={paketForm.total_paket_baru} onChange={(e) => setPaketForm((f) => ({ ...f, total_paket_baru: e.target.value }))} required />
            </FormField>
            <FormField label="Maksimal Cicilan (x)">
              <input type="number" min={1} className={inputClass} value={paketForm.maks_cicilan} onChange={(e) => setPaketForm((f) => ({ ...f, maks_cicilan: e.target.value }))} />
            </FormField>
          </div>
          <FormField label="Rencana Cicilan Default (JSON Array)">
            <input type="text" placeholder="[500000,460000]" className={inputClass} value={paketForm.rencana_cicilan_default || ''} onChange={(e) => setPaketForm((f) => ({ ...f, rencana_cicilan_default: e.target.value }))} />
          </FormField>
          <FormField label="Keterangan">
            <textarea rows={2} className={inputClass} value={paketForm.keterangan || ''} onChange={(e) => setPaketForm((f) => ({ ...f, keterangan: e.target.value }))} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPaketModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600">Batal</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#7C1248] text-white text-sm font-semibold">{saving ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <KuitansiModal open={Boolean(kuitansiRow)} onClose={() => setKuitansiRow(null)} pembayaran={kuitansiRow} settings={settings} />
    </Layout>
  );
}
