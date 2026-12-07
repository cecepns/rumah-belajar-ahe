import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  MessageCircle,
  Printer,
  Trash2,
  UserPlus,
} from 'lucide-react';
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
import { buildWhatsAppUrl, formatRupiah, formatTanggal, getAssetUrl } from '@/utils/format';
import { printFormulirPendaftaran } from '@/utils/printReport';

const STATUS_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'baru', label: 'Pendaftar Baru' },
  { value: 'dihubungi', label: 'Sudah Dihubungi' },
  { value: 'diterima', label: 'Diterima (Siswa)' },
  { value: 'ditolak', label: 'Ditolak / Batal' },
];

const PAKET_FILTER_OPTIONS = [
  { value: '', label: 'Semua Paket' },
  { value: '1 Bulan', label: '1 Bulan' },
  { value: '3 Bulan', label: '3 Bulan' },
  { value: '6 Bulan', label: '6 Bulan' },
  { value: '12 Bulan', label: '12 Bulan' },
];

function guessProgramId(programDiikuti, programs) {
  const txt = String(programDiikuti || '').toLowerCase();
  return (
    programs.find((p) => {
      const n = String(p.nama_program || '').toLowerCase();
      const j = String(p.jenjang || '').toLowerCase();
      if (txt.includes('baca') && n.includes('ahe')) return true;
      if (txt.includes('sd') && j === 'sd') return true;
      if (txt.includes('smp') && j === 'smp') return true;
      if (txt.includes('sma') && j === 'sma') return true;
      if (txt.includes('inggris') && (j.includes('inggris') || n.includes('english'))) return true;
      if (txt.includes('matematika') && j.includes('matematika')) return true;
      return false;
    })?.id ||
    programs[0]?.id ||
    ''
  );
}

export function PendaftaranSiswaPage() {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ total: 0, baru: 0, dihubungi: 0, diterima: 0, ditolak: 0 });
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [statusFilter, setStatusFilter] = useState('');
  const [paketFilter, setPaketFilter] = useState('');

  const [settings, setSettings] = useState({});
  const [programs, setPrograms] = useState([]);
  const [pakets, setPakets] = useState([]);

  const [detailRow, setDetailRow] = useState(null);
  const [detailStatus, setDetailStatus] = useState('baru');
  const [detailCatatan, setDetailCatatan] = useState('');
  const [savingDetail, setSavingDetail] = useState(false);

  const [terimaRow, setTerimaRow] = useState(null);
  const [terimaForm, setTerimaForm] = useState({
    program_id: '',
    kelas_id: '',
    paket_id: '',
    tanggal_mulai: new Date().toISOString().slice(0, 10),
    spp_nominal: '',
    catatan_admin: '',
  });
  const [accepting, setAccepting] = useState(false);

  const loadRefs = useCallback(async () => {
    try {
      const [sRes, prRes, pkRes] = await Promise.all([
        requestGet(API_ENDPOINTS.PENGATURAN),
        requestGet(API_ENDPOINTS.PROGRAM.LIST, { limit: 100, status: 'aktif' }),
        requestGet(API_ENDPOINTS.PAKET_SPP.LIST, { limit: 100, status: 'aktif' }),
      ]);
      setSettings(sRes.data || {});
      setPrograms(prRes.data || []);
      setPakets(pkRes.data || []);
    } catch {
      // Optional
    }
  }, []);

  const fetchList = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      setError('');
      try {
        const res = await requestGet(API_ENDPOINTS.PENDAFTARAN.LIST, {
          page,
          limit,
          search: debouncedSearch,
          status: statusFilter,
          paket_pembayaran: paketFilter,
        });
        setRows(res.data || []);
        setPagination(res.pagination);
        if (res.summary) setSummary(res.summary);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, statusFilter, paketFilter, pagination.limit]
  );

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  useEffect(() => {
    fetchList(1, pagination.limit);
  }, [debouncedSearch, statusFilter, paketFilter]);

  const openDetail = (row) => {
    setDetailRow(row);
    setDetailStatus(row.status || 'baru');
    setDetailCatatan(row.catatan_admin || '');
  };

  const handleSaveStatus = async (e) => {
    e.preventDefault();
    if (!detailRow) return;
    setSavingDetail(true);
    try {
      await requestPut(API_ENDPOINTS.PENDAFTARAN.DETAIL(detailRow.id), {
        status: detailStatus,
        catatan_admin: detailCatatan,
      });
      toast.success('Status pendaftaran diperbarui');
      setDetailRow(null);
      fetchList(pagination.page, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingDetail(false);
    }
  };

  const openTerimaModal = (row) => {
    const guessedProgId = guessProgramId(row.program_diikuti, programs);
    const progObj = programs.find((p) => String(p.id) === String(guessedProgId));
    const matchedPaketId =
      row.paket_spp_id ||
      pakets.find((pk) => `${pk.durasi_bulan} Bulan` === row.paket_pembayaran)?.id ||
      '';

    setTerimaRow(row);
    setTerimaForm({
      program_id: guessedProgId,
      kelas_id: '',
      paket_id: matchedPaketId,
      tanggal_mulai: row.tanggal_mulai ? String(row.tanggal_mulai).slice(0, 10) : new Date().toISOString().slice(0, 10),
      spp_nominal: progObj?.biaya_spp || '',
      catatan_admin: row.catatan_admin || '',
    });
  };

  const handleTerimaSiswa = async (e) => {
    e.preventDefault();
    if (!terimaRow || !terimaForm.program_id) {
      toast.error('Pilih program utama siswa terlebih dahulu');
      return;
    }
    setAccepting(true);
    try {
      const res = await requestPost(API_ENDPOINTS.PENDAFTARAN.TERIMA(terimaRow.id), terimaForm);
      toast.success(res.message || 'Siswa berhasil diaktifkan!');
      setTerimaRow(null);
      setDetailRow(null);
      fetchList(pagination.page, pagination.limit);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAccepting(false);
    }
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Formulir Pendaftaran',
      message: `Hapus pendaftaran ${row.no_pendaftaran} (${row.nama_siswa})?`,
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.PENDAFTARAN.DETAIL(row.id));
          toast.success('Data pendaftaran dihapus');
          fetchList(pagination.page, pagination.limit);
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const copyFormLink = async () => {
    const url = `${window.location.origin}/daftar`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link formulir pendaftaran disalin!');
    } catch {
      toast.error('Gagal menyalin link');
    }
  };

  const columns = [
    {
      key: 'no_pendaftaran',
      label: 'Pendaftar & Siswa',
      render: (r) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-[#7C1248]">{r.no_pendaftaran}</span>
            {r.siswa_nis && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                {r.siswa_nis}
              </span>
            )}
          </div>
          <p className="font-semibold text-slate-900 mt-0.5">{r.nama_siswa}</p>
          <p className="text-xs text-slate-500">
            {r.sekolah_asal || '-'} {r.kelas_sekolah ? `• Kelas ${r.kelas_sekolah}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'ortu',
      label: 'Orang Tua / WA',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.nama_ibu || r.nama_ayah || r.nama_penandatangan}</p>
          <p className="text-xs text-slate-500">{r.no_hp_ortu}</p>
          {r.sumber_info && <p className="text-[11px] text-slate-400">Info dari: {r.sumber_info}</p>}
        </div>
      ),
    },
    {
      key: 'program',
      label: 'Program & Paket',
      render: (r) => {
        const list = Array.isArray(r.program_diikuti_list) ? r.program_diikuti_list : [r.program_diikuti];
        return (
          <div>
            <p className="font-semibold text-slate-800 text-xs">{list.filter(Boolean).join(', ')}</p>
            <p className="text-xs text-[#7C1248] font-bold mt-0.5">
              Paket {r.paket_pembayaran}
              {r.frekuensi_pertemuan ? ` • ${r.frekuensi_pertemuan}` : ''}
            </p>
            {r.hari_jadwal && <p className="text-[11px] text-slate-500">{r.hari_jadwal}</p>}
          </div>
        );
      },
    },
    {
      key: 'tanggal',
      label: 'Tanggal Daftar',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-700">{formatTanggal(r.created_at || r.tanggal_ttd)}</p>
          {r.tanggal_mulai && <p className="text-slate-400">Mulai: {formatTanggal(r.tanggal_mulai)}</p>}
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
            onClick={() => openDetail(r)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#7C1248] hover:bg-pink-50"
            title="Detail Formulir"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => printFormulirPendaftaran(r, settings)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
            title="Cetak Formulir"
          >
            <Printer className="w-4 h-4" />
          </button>
          <a
            href={buildWhatsAppUrl(
              r.no_hp_ortu,
              `Assalamu’alaikum Ayah/Bunda *${r.nama_penandatangan || r.nama_ibu || r.nama_ayah}* 🙏\n\nTerima kasih telah mendaftarkan Ananda *${r.nama_siswa}* di Rumah Belajar Anak Hebat (${r.no_pendaftaran}).\nKami ingin mengkonfirmasi jadwal belajar dan administrasi untuk paket *${r.paket_pembayaran}*.`
            )}
            target="_blank"
            rel="noreferrer"
            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            title="Hubungi Orang Tua via WA"
          >
            <MessageCircle className="w-4 h-4" />
          </a>
          {!r.siswa_id && r.status !== 'ditolak' && (
            <button
              type="button"
              onClick={() => openTerimaModal(r)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#7C1248] hover:bg-[#640D39] text-white text-xs font-semibold"
              title="Terima & Jadikan Siswa Aktif"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Terima
            </button>
          )}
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
    <Layout title="Pendaftaran Siswa Baru">
      <PageHeader
        title="Pendaftaran Siswa Baru (PSB Online)"
        subtitle="Formulir pendaftaran siswa yang masuk dari halaman promosi dapat ditinjau, dicetak, dan langsung diaktifkan jadi siswa"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyFormLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
            >
              <Copy className="w-4 h-4" />
              Copy Link Formulir
            </button>
            <Link
              to="/daftar"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold"
            >
              <ExternalLink className="w-4 h-4" />
              Buka Formulir Publik
            </Link>
          </div>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Pendaftar</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{summary.total || 0}</p>
        </div>
        <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 shadow-xs">
          <p className="text-xs font-semibold text-amber-800">Pendaftar Baru</p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">{summary.baru || 0}</p>
        </div>
        <div className="bg-sky-50/70 rounded-2xl border border-sky-200 p-4 shadow-xs">
          <p className="text-xs font-semibold text-sky-800">Sudah Dihubungi</p>
          <p className="text-2xl font-extrabold text-sky-700 mt-1 tabular-nums">{summary.dihubungi || 0}</p>
        </div>
        <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4 shadow-xs">
          <p className="text-xs font-semibold text-emerald-800">Diterima (Siswa Aktif)</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{summary.diterima || 0}</p>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        error={error}
        onRetry={() => fetchList(pagination.page, pagination.limit)}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari no pendaftaran, nama siswa, ortu, sekolah..."
        filters={
          <>
            <div className="w-44">
              <AppSelect
                options={STATUS_OPTIONS}
                value={statusFilter}
                onChange={(val) => setStatusFilter(val)}
              />
            </div>
            <div className="w-36">
              <AppSelect
                options={PAKET_FILTER_OPTIONS}
                value={paketFilter}
                onChange={(val) => setPaketFilter(val)}
              />
            </div>
          </>
        }
        pagination={pagination}
        onPageChange={(p) => fetchList(p, pagination.limit)}
        onLimitChange={(l) => fetchList(1, l)}
        emptyTitle="Belum ada pendaftaran masuk"
        emptyDescription="Bagikan link halaman promosi (/promo) atau link formulir (/daftar) ke calon wali murid."
      />

      {/* Detail Formulir Modal */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title={`Formulir ${detailRow?.no_pendaftaran || ''}`}
        size="lg"
      >
        {detailRow && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <StatusBadge status={detailRow.status} />
                {detailRow.siswa_nis && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    NIS: {detailRow.siswa_nis}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => printFormulirPendaftaran(detailRow, settings)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Formulir
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-1.5">
                <p className="font-extrabold text-[#7C1248] uppercase tracking-wider mb-2">A. Identitas Siswa</p>
                <p><span className="text-slate-500">Nama Lengkap:</span> <strong>{detailRow.nama_siswa}</strong></p>
                <p><span className="text-slate-500">Nama Panggilan:</span> {detailRow.nama_panggilan || '-'}</p>
                <p>
                  <span className="text-slate-500">Tempat, Tgl Lahir:</span>{' '}
                  {[detailRow.tempat_lahir, detailRow.tanggal_lahir ? formatTanggal(detailRow.tanggal_lahir) : '']
                    .filter(Boolean)
                    .join(', ') || '-'}
                </p>
                <p><span className="text-slate-500">Jenis Kelamin:</span> {detailRow.jenis_kelamin === 'P' ? 'Perempuan' : 'Laki-laki'}</p>
                <p><span className="text-slate-500">Sekolah / Kelas:</span> {detailRow.sekolah_asal || '-'} ({detailRow.kelas_sekolah || '-'})</p>
                <p><span className="text-slate-500">Anak ke-:</span> {detailRow.anak_ke || '-'}</p>
                <p><span className="text-slate-500">Alamat:</span> {detailRow.alamat || '-'}</p>
              </div>

              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-1.5">
                <p className="font-extrabold text-[#7C1248] uppercase tracking-wider mb-2">B. Orang Tua &amp; Info Lainnya</p>
                <p><span className="text-slate-500">Nama Ayah:</span> {detailRow.nama_ayah || '-'}</p>
                <p><span className="text-slate-500">Nama Ibu:</span> {detailRow.nama_ibu || '-'}</p>
                <p><span className="text-slate-500">No. Telepon:</span> <strong>{detailRow.no_hp_ortu}</strong></p>
                <p><span className="text-slate-500">Pekerjaan Ortu:</span> {detailRow.pekerjaan_ortu || '-'}</p>
                <hr className="border-slate-200 my-2" />
                <p>
                  <span className="text-slate-500">Pernah Les Sebelumnya:</span> {detailRow.pernah_les || 'Tidak'}
                  {detailRow.keterangan_les ? ` (${detailRow.keterangan_les})` : ''}
                </p>
                <p><span className="text-slate-500">Sumber Info:</span> {detailRow.sumber_info || '-'}</p>
              </div>
            </div>

            <div className="bg-pink-50/50 rounded-2xl p-4 border border-pink-200 text-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <p className="text-slate-500">Program Diikuti</p>
                <p className="font-bold text-slate-900 mt-0.5">
                  {Array.isArray(detailRow.program_diikuti_list)
                    ? detailRow.program_diikuti_list.join(', ')
                    : detailRow.program_diikuti}
                </p>
                {detailRow.frekuensi_pertemuan && (
                  <p className="text-[11px] font-semibold text-[#7C1248] mt-0.5">{detailRow.frekuensi_pertemuan}</p>
                )}
              </div>
              <div>
                <p className="text-slate-500">Hari &amp; Jadwal / Mulai</p>
                <p className="font-bold text-slate-900 mt-0.5">
                  {detailRow.hari_jadwal || '-'} • {detailRow.tanggal_mulai ? formatTanggal(detailRow.tanggal_mulai) : '-'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Paket Pembayaran</p>
                <p className="font-bold text-[#7C1248] mt-0.5">{detailRow.paket_pembayaran}</p>
              </div>
            </div>

            {detailRow.tanda_tangan && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200 bg-white">
                <div className="text-xs text-slate-600">
                  <p className="font-bold text-slate-800">Pernyataan &amp; Tanda Tangan Orang Tua/Wali</p>
                  <p className="mt-0.5">Penandatangan: <strong>{detailRow.nama_penandatangan}</strong></p>
                  <p>Tanggal: {formatTanggal(detailRow.tanggal_ttd)}</p>
                </div>
                <img
                  src={getAssetUrl(detailRow.tanda_tangan)}
                  alt="Tanda Tangan"
                  className="h-20 object-contain border border-slate-200 rounded-xl bg-slate-50 px-3"
                />
              </div>
            )}

            <form onSubmit={handleSaveStatus} className="space-y-3 pt-2 border-t border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Update Status Pendaftaran">
                  <AppSelect
                    value={detailStatus}
                    onChange={(val) => setDetailStatus(val)}
                    options={STATUS_OPTIONS.filter((o) => o.value !== '')}
                  />
                </FormField>
                <FormField label="Catatan Admin">
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="Contoh: Sudah dihubungi via WA, mulai Senin"
                    value={detailCatatan}
                    onChange={(e) => setDetailCatatan(e.target.value)}
                  />
                </FormField>
              </div>
              <div className="flex flex-wrap justify-between gap-2 pt-2">
                {!detailRow.siswa_id && detailRow.status !== 'ditolak' ? (
                  <button
                    type="button"
                    onClick={() => openTerimaModal(detailRow)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Terima &amp; Jadikan Siswa Aktif
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailRow(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={savingDetail}
                    className="px-4 py-2 rounded-xl bg-[#7C1248] text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {savingDetail ? 'Menyimpan...' : 'Simpan Status'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </Modal>

      {/* Modal Terima & Konversi jadi Siswa Aktif */}
      <Modal
        open={Boolean(terimaRow)}
        onClose={() => setTerimaRow(null)}
        title={`Terima Siswa: ${terimaRow?.nama_siswa || ''}`}
        size="md"
      >
        {terimaRow && (
          <form onSubmit={handleTerimaSiswa} className="space-y-4">
            <div className="p-3 rounded-xl bg-pink-50 border border-pink-200 text-xs text-slate-700">
              <p>
                Minat Program Pendaftar: <strong className="text-[#7C1248]">{terimaRow.program_diikuti}</strong>
              </p>
              <p className="mt-0.5">
                Pilihan Paket: <strong>{terimaRow.paket_pembayaran}</strong> • Jadwal: {terimaRow.hari_jadwal || '-'}
              </p>
            </div>

            <FormField label="Program Utama Siswa (Master Program)" required>
              <AppSelect
                value={terimaForm.program_id}
                onChange={(val) => {
                  const prog = programs.find((p) => String(p.id) === String(val));
                  setTerimaForm((f) => ({
                    ...f,
                    program_id: val,
                    spp_nominal: prog ? prog.biaya_spp : f.spp_nominal,
                  }));
                }}
                options={programs.map((p) => ({
                  value: p.id,
                  label: `${p.nama_program} (${formatRupiah(p.biaya_spp)}/bln)`,
                }))}
              />
            </FormField>

            <FormField label="Masukkan ke Kelas (Opsional - Cek Kapasitas)">
              <AsyncApiSelect
                endpoint={API_ENDPOINTS.KELAS.LIST}
                params={{ status: 'aktif' }}
                value={terimaForm.kelas_id}
                placeholder="Pilih kelas belajar..."
                mapOption={(k) => ({
                  value: k.id,
                  label: `${k.nama_kelas} (${k.terisi}/${k.kapasitas_maksimal} terisi)`,
                  data: k,
                })}
                onChange={(val) => setTerimaForm((f) => ({ ...f, kelas_id: val }))}
              />
            </FormField>

            <FormField label="Daftarkan Paket SPP & Cicilan (Opsional)">
              <AppSelect
                value={terimaForm.paket_id}
                onChange={(val) => setTerimaForm((f) => ({ ...f, paket_id: val }))}
                options={[
                  { value: '', label: '-- Tidak daftarkan paket dulu (SPP reguler) --' },
                  ...pakets.map((pk) => ({
                    value: pk.id,
                    label: `${pk.nama_paket} (${pk.jenjang}) - ${formatRupiah(pk.total_paket_baru)}`,
                  })),
                ]}
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Tanggal Mulai Belajar" required>
                <AppDatePicker
                  value={terimaForm.tanggal_mulai}
                  onChange={(val) => setTerimaForm((f) => ({ ...f, tanggal_mulai: val }))}
                />
              </FormField>
              <FormField label="Nominal SPP Bulanan (Rp)" required>
                <input
                  type="number"
                  className={inputClass}
                  value={terimaForm.spp_nominal}
                  onChange={(e) => setTerimaForm((f) => ({ ...f, spp_nominal: e.target.value }))}
                  required
                />
              </FormField>
            </div>

            <FormField label="Catatan Admin">
              <input
                type="text"
                className={inputClass}
                placeholder="Catatan penempatan kelas atau jadwal..."
                value={terimaForm.catatan_admin}
                onChange={(e) => setTerimaForm((f) => ({ ...f, catatan_admin: e.target.value }))}
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTerimaRow(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={accepting}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {accepting ? 'Memproses...' : 'Aktifkan Jadi Siswa'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </Layout>
  );
}
