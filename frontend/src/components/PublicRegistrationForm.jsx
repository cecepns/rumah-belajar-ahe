import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, MessageCircle, Printer, Send, UserCheck } from 'lucide-react';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestPost } from '@/utils/request';
import { buildWhatsAppUrl, formatRupiah } from '@/utils/format';
import { printFormulirPendaftaran } from '@/utils/printReport';
import { AppDatePicker } from '@/components/AppDatePicker';
import { AppSelect } from '@/components/AppSelect';
import { FormField, inputClass } from '@/components/FormField';
import { SignaturePad } from '@/components/SignaturePad';

const PROGRAM_PILIHAN_OPTIONS = [
  'Les Baca AHE',
  'Bimbel TK',
  'Bimbel SD',
  'Bimbel SMP',
  'Bimbel SMA',
  'Les Matematika',
  'Les Bahasa Inggris',
];

const FREKUENSI_OPTIONS = ['1x Seminggu', '2x Seminggu', '3x Seminggu'];

const PAKET_DURASI_OPTIONS = ['1 Bulan', '3 Bulan', '6 Bulan', '12 Bulan'];

const SUMBER_INFO_OPTIONS = [
  'Teman/saudara',
  'Tetangga',
  'Instagram',
  'Facebook',
  'TikTok',
  'Google',
];

const JADWAL_PRESETS = [
  'Senin, Rabu, Jumat (Sore)',
  'Selasa, Kamis, Sabtu (Sore)',
  'Senin & Kamis (Pagi)',
  'Selasa & Jumat (Sore)',
];

const createInitialForm = () => ({
  nama_siswa: '',
  nama_panggilan: '',
  tempat_lahir: '',
  tanggal_lahir: '',
  jenis_kelamin: 'L',
  alamat: '',
  sekolah_asal: '',
  kelas_sekolah: '',
  anak_ke: '',
  nama_ayah: '',
  nama_ibu: '',
  no_hp_ortu: '',
  pekerjaan_ortu: '',
  program_diikuti: [],
  frekuensi_pertemuan: '3x Seminggu',
  hari_jadwal: '',
  tanggal_mulai: new Date().toISOString().slice(0, 10),
  paket_pembayaran: '1 Bulan',
  paket_spp_id: '',
  pernah_les: 'Tidak',
  keterangan_les: '',
  sumber_info: 'Teman/saudara',
  setuju_tata_tertib: false,
  nama_penandatangan: '',
  tanda_tangan: '',
  tanggal_ttd: new Date().toISOString().slice(0, 10),
});

export function PublicRegistrationForm({ pakets = [], lembaga = {}, preselectedProgram = null, preselectedPaket = null }) {
  const [form, setForm] = useState(createInitialForm);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);

  useEffect(() => {
    if (!preselectedProgram) return;
    const label = typeof preselectedProgram === 'string' ? preselectedProgram : preselectedProgram.label;
    const frekuensi = typeof preselectedProgram === 'object' ? preselectedProgram.frekuensi : '';
    const durasi = typeof preselectedProgram === 'object' ? preselectedProgram.durasi : '';
    if (!label) return;
    setSubmittedResult(null);
    setForm((f) => ({
      ...f,
      program_diikuti: f.program_diikuti.includes(label) ? f.program_diikuti : [...f.program_diikuti, label],
      frekuensi_pertemuan: frekuensi || f.frekuensi_pertemuan,
      paket_pembayaran: durasi && PAKET_DURASI_OPTIONS.includes(durasi) ? durasi : f.paket_pembayaran,
    }));
  }, [preselectedProgram]);

  useEffect(() => {
    if (!preselectedPaket) return;
    setSubmittedResult(null);
    const durasiLabel = `${preselectedPaket.durasi_bulan} Bulan`;
    setForm((f) => ({
      ...f,
      paket_pembayaran: PAKET_DURASI_OPTIONS.includes(durasiLabel) ? durasiLabel : preselectedPaket.nama_paket,
      paket_spp_id: preselectedPaket.id,
    }));
  }, [preselectedPaket]);

  const selectedPaketDetail = useMemo(
    () => pakets.find((p) => String(p.id) === String(form.paket_spp_id)) || null,
    [pakets, form.paket_spp_id]
  );

  const toggleProgramChoice = (label) => {
    setForm((f) => {
      const exists = f.program_diikuti.includes(label);
      return {
        ...f,
        program_diikuti: exists ? f.program_diikuti.filter((x) => x !== label) : [...f.program_diikuti, label],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.nama_siswa.trim()) {
      toast.error('Nama lengkap siswa wajib diisi');
      return;
    }
    if (!form.nama_ayah.trim() && !form.nama_ibu.trim()) {
      toast.error('Mohon isi nama ayah atau nama ibu');
      return;
    }
    if (!form.no_hp_ortu.trim()) {
      toast.error('Nomor telepon / WhatsApp orang tua wajib diisi');
      return;
    }
    if (form.program_diikuti.length === 0) {
      toast.error('Pilih minimal satu program yang akan diikuti');
      return;
    }
    if (!form.setuju_tata_tertib) {
      toast.error('Mohon centang pernyataan persetujuan tata tertib belajar');
      return;
    }
    if (!form.nama_penandatangan.trim()) {
      toast.error('Nama orang tua/wali penandatangan wajib diisi');
      return;
    }
    if (!form.tanda_tangan) {
      toast.error('Mohon bubuhkan tanda tangan orang tua/wali pada kotak yang tersedia');
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestPost(API_ENDPOINTS.PUBLIC.PENDAFTARAN, form);
      const saved = {
        ...form,
        ...res.data,
        program_diikuti: res.data?.program_diikuti || form.program_diikuti.join(', '),
      };
      setSubmittedResult(saved);
      toast.success(res.message || 'Formulir pendaftaran berhasil dikirim!');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal mengirim formulir pendaftaran'));
    } finally {
      setSubmitting(false);
    }
  };

  const waAdminPhone = lembaga?.no_hp_lembaga || '6287821562185';

  if (submittedResult) {
    const programText = Array.isArray(submittedResult.program_diikuti)
      ? submittedResult.program_diikuti.join(', ')
      : submittedResult.program_diikuti;

    return (
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-emerald-200 shadow-lg p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <UserCheck className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-extrabold text-slate-900">Pendaftaran Berhasil Dikirim!</h3>
          <p className="text-sm text-slate-600">
            Terima kasih Ayah/Bunda <strong>{submittedResult.nama_penandatangan}</strong>. Data pendaftaran{' '}
            <strong>{submittedResult.nama_siswa}</strong> sudah masuk ke sistem admin kami.
          </p>
          <div className="inline-block px-4 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-sm font-mono font-bold text-[#7C1248]">
            No. Pendaftaran: {submittedResult.no_pendaftaran}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-2xl p-4 border border-slate-200 text-xs sm:text-sm">
          <div>
            <span className="text-slate-500">Nama Siswa:</span>
            <p className="font-bold text-slate-900">{submittedResult.nama_siswa}</p>
          </div>
          <div>
            <span className="text-slate-500">Paket Pembayaran:</span>
            <p className="font-bold text-slate-900">{submittedResult.paket_pembayaran}</p>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-500">Program Dipilih:</span>
            <p className="font-bold text-[#7C1248]">
              {programText}
              {submittedResult.frekuensi_pertemuan ? ` (${submittedResult.frekuensi_pertemuan})` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href={buildWhatsAppUrl(
              waAdminPhone,
              `Assalamu’alaikum Admin Rumah Belajar Anak Hebat 🙏\nSaya sudah mengisi Formulir Pendaftaran Siswa secara online:\n\n📄 No. Pendaftaran: *${submittedResult.no_pendaftaran}*\n👧 Nama Siswa: *${submittedResult.nama_siswa}*\n📚 Program: ${programText}${submittedResult.frekuensi_pertemuan ? ` (${submittedResult.frekuensi_pertemuan})` : ''}\n💳 Paket: ${submittedResult.paket_pembayaran}\n\nMohon info konfirmasi jadwal belajarnya. Terima kasih 🙏`
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            <MessageCircle className="w-4 h-4" />
            Konfirmasi via WhatsApp Admin
          </a>
          <button
            type="button"
            onClick={() => printFormulirPendaftaran(submittedResult, lembaga)}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold"
          >
            <Printer className="w-4 h-4" />
            Cetak / Simpan PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setSubmittedResult(null);
              setForm(createInitialForm());
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold"
          >
            Daftar Siswa Lain
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-4xl mx-auto bg-white rounded-3xl border border-slate-200/90 shadow-lg p-5 sm:p-8 space-y-8"
    >
      {/* A. Identitas Siswa */}
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
          <span className="w-7 h-7 rounded-lg bg-[#7C1248] text-white text-xs font-extrabold flex items-center justify-center">
            A
          </span>
          <h3 className="text-base font-extrabold text-slate-900">Identitas Siswa</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Nama Lengkap Siswa" required>
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: Alif Pratama Putra"
              value={form.nama_siswa}
              onChange={(e) => setForm((f) => ({ ...f, nama_siswa: e.target.value }))}
              required
            />
          </FormField>
          <FormField label="Nama Panggilan">
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: Alif"
              value={form.nama_panggilan}
              onChange={(e) => setForm((f) => ({ ...f, nama_panggilan: e.target.value }))}
            />
          </FormField>
          <FormField label="Tempat Lahir">
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: Cianjur"
              value={form.tempat_lahir}
              onChange={(e) => setForm((f) => ({ ...f, tempat_lahir: e.target.value }))}
            />
          </FormField>
          <FormField label="Tanggal Lahir">
            <AppDatePicker
              value={form.tanggal_lahir}
              onChange={(val) => setForm((f) => ({ ...f, tanggal_lahir: val }))}
              placeholder="Pilih tanggal lahir"
            />
          </FormField>
          <FormField label="Jenis Kelamin" required>
            <AppSelect
              value={form.jenis_kelamin}
              onChange={(val) => setForm((f) => ({ ...f, jenis_kelamin: val }))}
              options={[
                { value: 'L', label: 'Laki-laki' },
                { value: 'P', label: 'Perempuan' },
              ]}
            />
          </FormField>
          <FormField label="Anak ke-">
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: 1 dari 2 bersaudara"
              value={form.anak_ke}
              onChange={(e) => setForm((f) => ({ ...f, anak_ke: e.target.value }))}
            />
          </FormField>
          <FormField label="Sekolah Asal">
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: TK Pertiwi / SDN 1"
              value={form.sekolah_asal}
              onChange={(e) => setForm((f) => ({ ...f, sekolah_asal: e.target.value }))}
            />
          </FormField>
          <FormField label="Kelas">
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: TK B / 3 SD / 7 SMP"
              value={form.kelas_sekolah}
              onChange={(e) => setForm((f) => ({ ...f, kelas_sekolah: e.target.value }))}
            />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Alamat Lengkap">
              <textarea
                rows={2}
                className={inputClass}
                placeholder="Tuliskan alamat rumah lengkap"
                value={form.alamat}
                onChange={(e) => setForm((f) => ({ ...f, alamat: e.target.value }))}
              />
            </FormField>
          </div>
        </div>
      </div>

      {/* B. Identitas Orang Tua / Wali */}
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
          <span className="w-7 h-7 rounded-lg bg-[#7C1248] text-white text-xs font-extrabold flex items-center justify-center">
            B
          </span>
          <h3 className="text-base font-extrabold text-slate-900">Identitas Orang Tua / Wali</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Nama Ayah">
            <input
              type="text"
              className={inputClass}
              placeholder="Nama lengkap ayah"
              value={form.nama_ayah}
              onChange={(e) => setForm((f) => ({ ...f, nama_ayah: e.target.value }))}
            />
          </FormField>
          <FormField label="Nama Ibu">
            <input
              type="text"
              className={inputClass}
              placeholder="Nama lengkap ibu"
              value={form.nama_ibu}
              onChange={(e) => {
                const val = e.target.value;
                setForm((f) => ({
                  ...f,
                  nama_ibu: val,
                  nama_penandatangan: f.nama_penandatangan || val,
                }));
              }}
            />
          </FormField>
          <FormField label="No. Telepon / WhatsApp Aktif" required>
            <input
              type="tel"
              className={inputClass}
              placeholder="08xxxxxxxxxx"
              value={form.no_hp_ortu}
              onChange={(e) => setForm((f) => ({ ...f, no_hp_ortu: e.target.value }))}
              required
            />
          </FormField>
          <FormField label="Pekerjaan Orang Tua">
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: Wiraswasta / Karyawan / ASN"
              value={form.pekerjaan_ortu}
              onChange={(e) => setForm((f) => ({ ...f, pekerjaan_ortu: e.target.value }))}
            />
          </FormField>
        </div>
      </div>

      {/* C. Program yang akan diikuti */}
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
          <span className="w-7 h-7 rounded-lg bg-[#7C1248] text-white text-xs font-extrabold flex items-center justify-center">
            C
          </span>
          <h3 className="text-base font-extrabold text-slate-900">Program yang Akan Diikuti</h3>
        </div>

        <FormField label="Pilih Program (boleh lebih dari 1)" required>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {PROGRAM_PILIHAN_OPTIONS.map((label) => {
              const checked = form.program_diikuti.includes(label);
              return (
                <label
                  key={label}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border cursor-pointer text-sm font-semibold transition-all ${
                    checked
                      ? 'bg-pink-50 border-[#7C1248] text-[#7C1248]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleProgramChoice(label)}
                    className="w-4 h-4 accent-[#7C1248] rounded"
                  />
                  <span>{label}</span>
                </label>
              );
            })}
          </div>
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField label="Jumlah Pertemuan / Minggu" required>
            <div className="grid grid-cols-3 gap-2">
              {FREKUENSI_OPTIONS.map((freq) => {
                const active = form.frekuensi_pertemuan === freq;
                return (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, frekuensi_pertemuan: freq }))}
                    className={`py-2 px-2 rounded-xl border text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#7C1248] text-white border-[#7C1248]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-pink-50'
                    }`}
                  >
                    {freq.replace(' Seminggu', '/mgg')}
                  </button>
                );
              })}
            </div>
          </FormField>
          <FormField label="Hari dan Jadwal Belajar">
            <input
              type="text"
              className={inputClass}
              placeholder="Contoh: Senin, Rabu, Jumat (15.00 WIB)"
              value={form.hari_jadwal}
              onChange={(e) => setForm((f) => ({ ...f, hari_jadwal: e.target.value }))}
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {JADWAL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, hari_jadwal: preset }))}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-pink-50 text-[11px] font-medium text-slate-600 hover:text-[#7C1248]"
                >
                  {preset}
                </button>
              ))}
            </div>
          </FormField>
          <FormField label="Tanggal Mulai Belajar">
            <AppDatePicker
              value={form.tanggal_mulai}
              onChange={(val) => setForm((f) => ({ ...f, tanggal_mulai: val }))}
            />
          </FormField>
        </div>
      </div>

      {/* D. Paket Pembayaran */}
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
          <span className="w-7 h-7 rounded-lg bg-[#7C1248] text-white text-xs font-extrabold flex items-center justify-center">
            D
          </span>
          <h3 className="text-base font-extrabold text-slate-900">Paket Pembayaran</h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {PAKET_DURASI_OPTIONS.map((durasi) => {
            const active = form.paket_pembayaran === durasi;
            return (
              <label
                key={durasi}
                className={`flex items-center justify-center gap-2 p-3.5 rounded-2xl border-2 cursor-pointer text-sm font-extrabold transition-all ${
                  active
                    ? 'bg-pink-50 border-[#7C1248] text-[#7C1248] shadow-xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="paket_pembayaran"
                  value={durasi}
                  checked={active}
                  onChange={() => setForm((f) => ({ ...f, paket_pembayaran: durasi, paket_spp_id: '' }))}
                  className="accent-[#7C1248]"
                />
                <span>{durasi}</span>
              </label>
            );
          })}
        </div>

        {pakets.length > 0 && (
          <FormField label="Rincian Paket SPP yang Dipilih (Opsional)">
            <AppSelect
              value={form.paket_spp_id}
              onChange={(val) => {
                const found = pakets.find((x) => String(x.id) === String(val));
                setForm((f) => ({
                  ...f,
                  paket_spp_id: val,
                  paket_pembayaran: found ? `${found.durasi_bulan} Bulan` : f.paket_pembayaran,
                }));
              }}
              options={[
                { value: '', label: '-- Pilih detail paket biaya jika sudah sesuai --' },
                ...pakets.map((pk) => ({
                  value: pk.id,
                  label: `${pk.nama_paket} (${pk.jenjang}) - ${formatRupiah(pk.total_paket_baru)}`,
                })),
              ]}
            />
            {selectedPaketDetail && (
              <div className="mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap justify-between gap-2">
                <span>
                  <CheckCircle2 className="w-3.5 h-3.5 inline mr-1 text-emerald-600" />
                  <strong>{selectedPaketDetail.nama_paket}</strong> ({selectedPaketDetail.jenjang}) • SPP{' '}
                  {formatRupiah(selectedPaketDetail.harga_spp_paket)} + Daftar{' '}
                  {formatRupiah(selectedPaketDetail.biaya_pendaftaran_default)}
                </span>
                <strong className="tabular-nums">Total: {formatRupiah(selectedPaketDetail.total_paket_baru)}</strong>
              </div>
            )}
          </FormField>
        )}
      </div>

      {/* E. Informasi Tambahan */}
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
          <span className="w-7 h-7 rounded-lg bg-[#7C1248] text-white text-xs font-extrabold flex items-center justify-center">
            E
          </span>
          <h3 className="text-base font-extrabold text-slate-900">Informasi Tambahan</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Apakah anak pernah mengikuti les sebelumnya?">
            <div className="flex gap-3">
              {['Tidak', 'Ya'].map((opt) => (
                <label
                  key={opt}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border cursor-pointer text-sm font-semibold ${
                    form.pernah_les === opt
                      ? 'bg-pink-50 border-[#7C1248] text-[#7C1248]'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="pernah_les"
                    value={opt}
                    checked={form.pernah_les === opt}
                    onChange={() => setForm((f) => ({ ...f, pernah_les: opt }))}
                    className="accent-[#7C1248]"
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>
          </FormField>
          {form.pernah_les === 'Ya' && (
            <FormField label="Keterangan Les Sebelumnya (Opsional)">
              <input
                type="text"
                className={inputClass}
                placeholder="Contoh: Pernah les baca / calistung 3 bulan"
                value={form.keterangan_les}
                onChange={(e) => setForm((f) => ({ ...f, keterangan_les: e.target.value }))}
              />
            </FormField>
          )}
        </div>

        <FormField label="Dari mana mengetahui Rumah Belajar Anak Hebat?">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {SUMBER_INFO_OPTIONS.map((src) => (
              <label
                key={src}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer text-xs sm:text-sm font-semibold ${
                  form.sumber_info === src
                    ? 'bg-pink-50 border-[#7C1248] text-[#7C1248]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="sumber_info"
                  value={src}
                  checked={form.sumber_info === src}
                  onChange={() => setForm((f) => ({ ...f, sumber_info: src }))}
                  className="accent-[#7C1248]"
                />
                <span>{src}</span>
              </label>
            ))}
          </div>
        </FormField>
      </div>

      {/* Pernyataan & Tanda Tangan */}
      <div className="space-y-4 pt-2 border-t border-slate-200">
        <label className="flex items-start gap-3 p-4 rounded-2xl bg-pink-50/70 border border-pink-200 cursor-pointer">
          <input
            type="checkbox"
            checked={form.setuju_tata_tertib}
            onChange={(e) => setForm((f) => ({ ...f, setuju_tata_tertib: e.target.checked }))}
            className="w-4 h-4 mt-0.5 accent-[#7C1248] shrink-0"
            required
          />
          <span className="text-xs sm:text-sm font-medium text-slate-800 leading-relaxed">
            Saya menyatakan bahwa data yang diberikan benar dan bersedia mengikuti ketentuan serta tata tertib belajar di{' '}
            <strong>Rumah Belajar Anak Hebat</strong>.
          </span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Nama Orang Tua / Wali" required>
            <input
              type="text"
              className={inputClass}
              placeholder="Nama terang orang tua/wali"
              value={form.nama_penandatangan}
              onChange={(e) => setForm((f) => ({ ...f, nama_penandatangan: e.target.value }))}
              required
            />
          </FormField>
          <FormField label="Tanggal" required>
            <AppDatePicker
              value={form.tanggal_ttd}
              onChange={(val) => setForm((f) => ({ ...f, tanggal_ttd: val }))}
            />
          </FormField>
        </div>

        <FormField label="Tanda Tangan Orang Tua / Wali" required>
          <SignaturePad
            value={form.tanda_tangan}
            onChange={(dataUrl) => setForm((f) => ({ ...f, tanda_tangan: dataUrl }))}
          />
        </FormField>

        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm sm:text-base font-extrabold shadow-md disabled:opacity-60 transition-colors"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Mengirim Formulir...' : 'Kirim Formulir Pendaftaran'}
          </button>
        </div>
      </div>
    </form>
  );
}
