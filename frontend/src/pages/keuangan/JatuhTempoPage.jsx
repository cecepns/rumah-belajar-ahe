import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MessageCircle, Wallet, Copy, Settings } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/StatusBadge';
import { FormField, inputClass } from '@/components/FormField';
import { AppSelect } from '@/components/AppSelect';
import { BULAN_OPTIONS } from '@/utils/options';
import { useDebounce } from '@/hooks/useDebounce';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestGet, requestPost } from '@/utils/request';
import { NAMA_BULAN, buildWhatsAppUrl, formatRupiah, formatTanggal, renderTemplate } from '@/utils/format';

export function JatuhTempoPage() {
  const now = new Date();
  const [bulan, setBulan] = useState(now.getMonth() + 1);
  const [tahun, setTahun] = useState(now.getFullYear());
  const [status, setStatus] = useState('belum_lunas');
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);

  const [settings, setSettings] = useState({});
  const [waPreviewModal, setWaPreviewModal] = useState(null);
  const [waMessage, setWaMessage] = useState('');

  const [payModal, setPayModal] = useState(null);
  const [payMetode, setPayMetode] = useState('transfer');
  const [paying, setPaying] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const res = await requestGet(API_ENDPOINTS.PENGATURAN);
      setSettings(res.data || {});
    } catch {
      // Ignore
    }
  }, []);

  const fetchList = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      try {
        const res = await requestGet(API_ENDPOINTS.JATUH_TEMPO, {
          page,
          limit,
          bulan,
          tahun,
          status,
          search: debouncedSearch,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [bulan, tahun, status, debouncedSearch, pagination.limit]
  );

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [bulan, tahun, status, debouncedSearch]);

  const openWaModal = (row) => {
    const defaultTpl =
      'Assalamu’alaikum Ayah/Bunda 🙏\n\nKami ingin mengingatkan pembayaran SPP bulan {bulan} atas nama Ananda {nama_siswa}. Pembayaran SPP dilakukan setiap tanggal {tanggal_jatuh_tempo} sesuai tanggal mulai Ananda belajar di Rumah Belajar Anak Hebat.\nMohon kesediaan Bapak/Ibu untuk melakukan pembayaran sesuai jadwal, ya. 🙏\n\nNominal Tagihan: {nominal}\n\nPembayaran dapat dilakukan melalui :\n👉Transfer {bank_nama} a/n\n{bank_atas_nama}\nNo. Rek : {bank_no_rek}\n👉Pembayaran tunai di Rumah Belajar.\n\nTerima kasih atas perhatian dan kerja sama Bapak/Ibu.';

    const rendered = renderTemplate(settings.template_tagihan_wa || defaultTpl, {
      nama_siswa: row.nama_panggilan || row.nama_siswa,
      nama_lengkap: row.nama_siswa,
      bulan: NAMA_BULAN[bulan - 1],
      tahun,
      tanggal_jatuh_tempo: row.tanggal_jatuh_tempo,
      nominal: formatRupiah(row.spp_nominal),
      bank_nama: settings.bank_nama || 'BCA',
      bank_atas_nama: settings.bank_atas_nama || 'Irma Indriani',
      bank_no_rek: settings.bank_no_rek || '1970542236',
    });

    setWaMessage(rendered);
    setWaPreviewModal(row);
  };

  const handleQuickPay = async (e) => {
    e.preventDefault();
    if (!payModal) return;
    setPaying(true);
    try {
      await requestPost(API_ENDPOINTS.PEMBAYARAN.LIST, {
        siswa_id: payModal.id,
        jenis_pembayaran: 'spp',
        bulan,
        tahun,
        nominal: payModal.spp_nominal,
        metode: payMetode,
        tanggal_bayar: new Date().toISOString().slice(0, 10),
        keterangan: `SPP ${NAMA_BULAN[bulan - 1]} ${tahun}`,
      });
      toast.success(`SPP ${payModal.nama_siswa} berhasil dilunasi`);
      setPayModal(null);
      fetchList(pagination.page, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  const columns = [
    {
      key: 'nama_siswa',
      label: 'Siswa',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.nama_siswa}</p>
          <p className="text-xs text-slate-500">{r.nama_program}</p>
        </div>
      ),
    },
    {
      key: 'ortu',
      label: 'Orang Tua',
      render: (r) => (
        <div>
          <p className="text-slate-800">{r.nama_ortu}</p>
          <p className="text-xs text-slate-500">{r.no_hp_ortu}</p>
        </div>
      ),
    },
    {
      key: 'jatuh_tempo',
      label: 'Jatuh Tempo',
      render: (r) => (
        <div>
          <span className="font-semibold text-slate-800">
            Tgl {r.effective_due_day || r.tanggal_jatuh_tempo} {NAMA_BULAN[bulan - 1]}
          </span>
          {Number(r.paket_durasi_bulan) > 1 && (
            <p className="text-[11px] font-medium text-amber-700 mt-0.5">
              Paket {r.paket_durasi_bulan} Bln
              {r.tanggal_jatuh_tempo_berikutnya ? ` • Tempo ${formatTanggal(r.tanggal_jatuh_tempo_berikutnya)}` : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'spp_nominal',
      label: 'Nominal SPP',
      render: (r) => <span className="font-bold text-slate-900 tabular-nums">{formatRupiah(r.spp_nominal)}</span>,
    },
    {
      key: 'status_spp',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status_spp} />,
    },
    {
      key: 'aksi',
      label: 'Aksi',
      className: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (r) =>
        r.status_spp === 'lunas' || r.status_spp === 'cicilan' ? (
          <span className={`text-xs font-mono ${r.status_spp === 'cicilan' ? 'text-amber-700' : 'text-emerald-700'}`}>
            {r.no_kuitansi}
          </span>
        ) : (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openWaModal(r)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Kirim Tagihan WA
            </button>
            <button
              type="button"
              onClick={() => setPayModal(r)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#7C1248] text-white hover:bg-[#640D39] text-xs font-semibold"
            >
              <Wallet className="w-3.5 h-3.5" />
              Bayar
            </button>
          </div>
        ),
    },
  ];

  return (
    <Layout title="Rekap Jatuh Tempo SPP">
      <PageHeader
        title="Rekap Jatuh Tempo SPP & Tagihan Digital"
        actions={
          <Link
            to="/pengaturan"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
          >
            <Settings className="w-4 h-4" />
            Atur Template Tagihan WA
          </Link>
        }
      />

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari siswa atau ortu..."
        filters={
          <>
            <div className="w-36">
              <AppSelect options={BULAN_OPTIONS} value={bulan} onChange={(val) => setBulan(Number(val))} />
            </div>
            <input type="number" value={tahun} onChange={(e) => setTahun(Number(e.target.value))} className="w-24 px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white" />
            <div className="w-40">
              <AppSelect
                value={status}
                onChange={(val) => setStatus(val)}
                options={[
                  { value: 'belum_lunas', label: 'Belum Lunas' },
                  { value: 'lunas', label: 'Sudah Lunas' },
                  { value: 'semua', label: 'Semua Siswa' },
                ]}
              />
            </div>
          </>
        }
        pagination={pagination}
        onPageChange={(p) => fetchList(p, pagination.limit)}
        onLimitChange={(l) => fetchList(1, l)}
      />

      {/* Modal Preview & Kirim Tagihan WA */}
      <Modal
        open={Boolean(waPreviewModal)}
        onClose={() => setWaPreviewModal(null)}
        title={`Kirim Tagihan WA - ${waPreviewModal?.nama_siswa || ''}`}
        size="md"
        footer={
          waPreviewModal && (
            <>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(waMessage);
                  toast.success('Teks tagihan disalin');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold"
              >
                <Copy className="w-4 h-4" />
                Salin Teks
              </button>
              <a
                href={buildWhatsAppUrl(waPreviewModal.no_hp_ortu, waMessage)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                <MessageCircle className="w-4 h-4" />
                Buka WhatsApp & Kirim
              </a>
            </>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-500">
            Tujuan: <strong>{waPreviewModal?.nama_ortu}</strong> ({waPreviewModal?.no_hp_ortu})
          </p>
          <textarea
            rows={11}
            className={`${inputClass} font-sans leading-relaxed`}
            value={waMessage}
            onChange={(e) => setWaMessage(e.target.value)}
          />
        </div>
      </Modal>

      {/* Modal Bayar Cepat */}
      <Modal open={Boolean(payModal)} onClose={() => setPayModal(null)} title="Konfirmasi Pembayaran SPP" size="sm">
        {payModal && (
          <form onSubmit={handleQuickPay} className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 text-sm space-y-1">
              <p><strong>Siswa:</strong> {payModal.nama_siswa}</p>
              <p><strong>Periode:</strong> {NAMA_BULAN[bulan - 1]} {tahun}</p>
              <p><strong>Nominal:</strong> <span className="font-bold text-[#7C1248]">{formatRupiah(payModal.spp_nominal)}</span></p>
            </div>
            <FormField label="Metode Pembayaran" required>
              <AppSelect
                value={payMetode}
                onChange={(val) => setPayMetode(val)}
                options={[
                  { value: 'transfer', label: 'Transfer Bank' },
                  { value: 'tunai', label: 'Tunai' },
                  { value: 'qris', label: 'QRIS' },
                ]}
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayModal(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600">
                Batal
              </button>
              <button type="submit" disabled={paying} className="px-4 py-2 rounded-xl bg-[#7C1248] text-white text-sm font-semibold">
                {paying ? 'Memproses...' : 'Tandai Lunas'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </Layout>
  );
}
