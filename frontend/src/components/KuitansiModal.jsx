import { useState } from 'react';
import toast from 'react-hot-toast';
import { Printer, MessageCircle, Download, Copy, Check } from 'lucide-react';
import { Modal } from './Modal';
import { useAuth } from '@/hooks/useAuth';
import { NAMA_BULAN, buildWhatsAppUrl, formatRupiah, formatTanggal, renderTemplate } from '@/utils/format';
import { copyKuitansiImage, downloadKuitansiImage } from '@/utils/kuitansiImage';
import { printKuitansiHtml } from '@/utils/printReport';

function formatDateSlash(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export function KuitansiModal({ open, onClose, pembayaran, settings = {} }) {
  const { user } = useAuth();
  const [downloading, setDownloading] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!pembayaran) return null;

  const namaPenerima =
    user?.role === 'owner' || user?.role === 'admin'
      ? user.nama
      : settings.bank_atas_nama || 'Ayu Desma Nawangsari';

  const namaBulan = pembayaran.bulan ? NAMA_BULAN[Number(pembayaran.bulan) - 1] : '';
  const jenisLabel = String(pembayaran.jenis_pembayaran || 'SPP').toUpperCase();
  const programLabel = pembayaran.nama_program ? ` - ${pembayaran.nama_program}` : '';
  const periodeLabel = namaBulan ? ` (${namaBulan} ${pembayaran.tahun || ''})` : '';
  const rincianText = `${jenisLabel}${programLabel}${periodeLabel}: ${formatRupiah(pembayaran.nominal)}`;
  const catatanText = pembayaran.keterangan
    ? `${pembayaran.keterangan} (${String(pembayaran.metode || 'transfer').toUpperCase()})`
    : `Pembayaran ${String(pembayaran.metode || 'transfer').toUpperCase()}`;

  const templateDefault =
    'Assalamu’alaikum Ayah/Bunda 🙏\n\nTerima kasih, pembayaran {jenis} Ananda {nama_siswa} telah kami terima.\n\n📄 No. Kuitansi: {no_kuitansi}\n📅 Periode: {bulan} {tahun}\n💰 Nominal: {nominal}\n💳 Metode: {metode}\n✅ Status: LUNAS ({tanggal_bayar})\n\nTerima kasih atas kepercayaannya kepada Rumah Belajar Anak Hebat.';

  const pesanWa = renderTemplate(settings.template_kuitansi_wa || templateDefault, {
    nama_siswa: pembayaran.nama_siswa,
    no_kuitansi: pembayaran.no_kuitansi,
    bulan: namaBulan || '-',
    tahun: pembayaran.tahun || '',
    nominal: formatRupiah(pembayaran.nominal),
    metode: String(pembayaran.metode || 'transfer').toUpperCase(),
    tanggal_bayar: formatTanggal(pembayaran.tanggal_bayar),
    jenis: jenisLabel,
  });

  const waUrl = buildWhatsAppUrl(pembayaran.no_hp_ortu, pesanWa);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadKuitansiImage(pembayaran, settings, namaPenerima);
      toast.success('Gambar kuitansi berhasil diunduh');
    } catch (err) {
      toast.error(err?.message || 'Gagal mengunduh gambar kuitansi');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyImage = async () => {
    setCopying(true);
    try {
      await copyKuitansiImage(pembayaran, settings, namaPenerima);
      setCopied(true);
      toast.success('Gambar kuitansi disalin! Langsung paste (Ctrl+V / Cmd+V) di chat WhatsApp.');
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      toast.error(err?.message || 'Gagal menyalin gambar ke clipboard');
    } finally {
      setCopying(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Kuitansi Digital"
      size="lg"
      footer={
        <>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-sm font-semibold transition-colors disabled:opacity-60 no-print"
          >
            <Download className="w-4 h-4" />
            {downloading ? 'Mengunduh...' : 'Download Gambar'}
          </button>
          <button
            type="button"
            disabled={copying}
            onClick={handleCopyImage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors disabled:opacity-60 no-print"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copying ? 'Menyalin...' : copied ? 'Tersalin' : 'Copy Gambar'}
          </button>
          <button
            type="button"
            onClick={() => printKuitansiHtml(pembayaran, settings, namaPenerima)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-sm font-semibold transition-colors no-print"
          >
            <Printer className="w-4 h-4" />
            Cetak
          </button>
          {pembayaran.no_hp_ortu && (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors no-print"
            >
              <MessageCircle className="w-4 h-4" />
              Kirim WA
            </a>
          )}
        </>
      }
    >
      <div className="border-2 border-slate-700 bg-white p-6 font-mono text-slate-900 space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-center gap-4 pb-3 border-b-2 border-slate-800">
          <img src="/logo.jpeg" alt="Logo" className="w-16 h-16 object-cover shrink-0" />
          <div className="flex-1 text-center">
            <h4 className="text-base sm:text-lg font-bold text-red-700 uppercase tracking-wide">
              {settings.nama_lembaga || 'RUMAH BELAJAR ANAK HEBAT'}
            </h4>
            <p className="text-xs text-slate-600 mt-1">
              {settings.alamat_lembaga || 'Jln. Raya Tugaran No. 54 Cipanas - Cianjur, Jawa Barat'}
            </p>
            <p className="text-xs text-slate-600">
              WA: {settings.no_hp_lembaga || '0878-6836-5496'}
            </p>
          </div>
        </div>

        {/* Meta */}
        <div className="flex items-center justify-between text-xs sm:text-sm pb-2 border-b border-slate-500">
          <span>No: {pembayaran.no_kuitansi}</span>
          <span>{formatDateSlash(pembayaran.tanggal_bayar)}</span>
        </div>

        {/* Penerima */}
        <div className="space-y-2 text-xs sm:text-sm">
          <div className="flex items-baseline gap-2">
            <span className="w-40 shrink-0 text-slate-700">Telah terima dari :</span>
            <span className="flex-1 font-bold uppercase border-b border-dashed border-slate-300 pb-0.5">
              {pembayaran.nama_siswa}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="w-40 shrink-0 text-slate-700">Orang Tua / Wali  :</span>
            <span className="flex-1 border-b border-dashed border-slate-300 pb-0.5">
              {pembayaran.nama_ortu || '-'}
            </span>
          </div>
        </div>

        {/* Rincian */}
        <div className="pt-2 space-y-2 text-xs sm:text-sm">
          <p className="font-bold">Rincian Pembayaran:</p>
          <p>{rincianText}</p>
          <p className="text-slate-700 pt-1">Catatan: {catatanText}</p>
        </div>

        {/* Total & Tanda Tangan */}
        <div className="pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="border border-slate-700 bg-slate-100 px-5 py-3.5 text-lg sm:text-xl font-bold tabular-nums">
            TOTAL: {formatRupiah(pembayaran.nominal)}
          </div>
          <div className="text-center text-xs sm:text-sm sm:pr-4">
            <p className="text-slate-600">Penerima,</p>
            <div className="h-10" />
            <p className="font-bold">( {namaPenerima} )</p>
          </div>
        </div>

        {/* Tagline */}
        <p className="text-center text-xs italic text-slate-500 pt-2">
          &ldquo;Belajar Asyik, Hebat, dan Menyenangkan&rdquo;
        </p>
      </div>
    </Modal>
  );
}
