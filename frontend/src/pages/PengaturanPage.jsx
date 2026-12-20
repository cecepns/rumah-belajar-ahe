import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Save, MapPin, MessageCircle, Sliders, Building2, Copy, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { FormField, inputClass } from '@/components/FormField';
import { LocationRadiusMap } from '@/components/LocationRadiusMap';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage, requestGet, requestPut } from '@/utils/request';

const RADIUS_PRESETS = [50, 100, 150, 200, 300, 500];

const PLACEHOLDERS_TAGIHAN = [
  '{nama_siswa}',
  '{bulan}',
  '{tahun}',
  '{tanggal_jatuh_tempo}',
  '{nominal}',
  '{bank_nama}',
  '{bank_atas_nama}',
  '{bank_no_rek}',
];

export function PengaturanPage() {
  const [tab, setTab] = useState('pembayaran'); // 'umum' | 'absensi' | 'pembayaran' | 'sidebar'
  const [form, setForm] = useState({});
  const [menuGuru, setMenuGuru] = useState({
    absensi: true,
    jadwal: true,
    monitor_harian: true,
    perkembangan: true,
    izin: true,
    slip_gaji: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsPoint, setGpsPoint] = useState(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestGet(API_ENDPOINTS.PENGATURAN);
      const data = res.data || {};
      setForm(data);
      if (data.menu_sidebar_guru) {
        try {
          setMenuGuru(JSON.parse(data.menu_sidebar_guru));
        } catch {
          // Ignore parse error
        }
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const requestDeviceGps = ({ applyToForm }) => {
    if (!navigator.geolocation) {
      toast.error('Browser tidak mendukung GPS');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        setGpsPoint({
          lat: nextLat,
          lng: nextLng,
          accuracy: pos.coords.accuracy,
        });
        if (applyToForm) {
          setForm((f) => ({
            ...f,
            lokasi_lat: String(nextLat.toFixed(6)),
            lokasi_lng: String(nextLng.toFixed(6)),
          }));
          toast.success(`Koordinat GPS diambil (akurasi ±${Math.round(pos.coords.accuracy)} m). Geser marker bila perlu.`);
        } else {
          toast.success('Posisi GPS Anda ditampilkan di peta untuk mengecek radius');
        }
        setLocatingGps(false);
      },
      (err) => {
        const msg =
          err?.code === 1
            ? 'Izin akses lokasi ditolak browser. Aktifkan izin GPS terlebih dahulu.'
            : 'Gagal mengambil lokasi GPS. Pastikan GPS/lokasi perangkat aktif.';
        toast.error(msg);
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleUseCurrentLocation = () => requestDeviceGps({ applyToForm: true });
  const handleCheckMyPosition = () => requestDeviceGps({ applyToForm: false });

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await requestPut(API_ENDPOINTS.PENGATURAN, {
        ...form,
        menu_sidebar_guru: JSON.stringify(menuGuru),
      });
      toast.success('Pengaturan sistem berhasil disimpan');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const insertPlaceholder = (token) => {
    setForm((f) => ({
      ...f,
      template_tagihan_wa: `${f.template_tagihan_wa || ''} ${token}`.trim(),
    }));
  };

  return (
    <Layout title="Pengaturan Sistem">
      <PageHeader title="Pengaturan Sistem" />

      <div className="flex flex-wrap gap-2 mb-5">
        {[
          { id: 'pembayaran', label: 'Pembayaran & Template WA', icon: MessageCircle },
          { id: 'absensi', label: 'Radius GPS & Jam Kerja', icon: MapPin },
          { id: 'umum', label: 'Profil Lembaga', icon: Building2 },
          { id: 'sidebar', label: 'Menu Sidebar Guru', icon: Sliders },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                tab === t.id
                  ? 'bg-[#7C1248] text-white border-[#7C1248]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-slate-200/70 animate-pulse" />
      ) : (
        <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-6">
          {tab === 'pembayaran' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField label="Nama Bank">
                  <input type="text" className={inputClass} value={form.bank_nama || ''} onChange={(e) => setForm((f) => ({ ...f, bank_nama: e.target.value }))} />
                </FormField>
                <FormField label="Atas Nama Rekening">
                  <input type="text" className={inputClass} value={form.bank_atas_nama || ''} onChange={(e) => setForm((f) => ({ ...f, bank_atas_nama: e.target.value }))} />
                </FormField>
                <FormField label="Nomor Rekening">
                  <input type="text" className={inputClass} value={form.bank_no_rek || ''} onChange={(e) => setForm((f) => ({ ...f, bank_no_rek: e.target.value }))} />
                </FormField>
              </div>

              <div>
                <FormField label="Template Pesan WhatsApp Tagihan Jatuh Tempo SPP">
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {PLACEHOLDERS_TAGIHAN.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => insertPlaceholder(p)}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-pink-50 text-xs font-mono text-slate-700 hover:text-[#7C1248]"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={9}
                    className={inputClass}
                    value={form.template_tagihan_wa || ''}
                    onChange={(e) => setForm((f) => ({ ...f, template_tagihan_wa: e.target.value }))}
                  />
                </FormField>
              </div>

              <FormField label="Template Pesan WhatsApp Kuitansi Lunas">
                <textarea
                  rows={5}
                  className={inputClass}
                  value={form.template_kuitansi_wa || ''}
                  onChange={(e) => setForm((f) => ({ ...f, template_kuitansi_wa: e.target.value }))}
                />
              </FormField>
            </div>
          )}

          {tab === 'absensi' && (
            <div className="space-y-5">
              <LocationRadiusMap
                lat={form.lokasi_lat}
                lng={form.lokasi_lng}
                radius={form.radius_meter || 150}
                gpsPoint={gpsPoint}
                locating={locatingGps}
                onUseGps={handleUseCurrentLocation}
                onCheckMyPosition={handleCheckMyPosition}
                onChangeLocation={(nextLat, nextLng) =>
                  setForm((f) => ({ ...f, lokasi_lat: nextLat, lokasi_lng: nextLng }))
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                <FormField label="Latitude">
                  <input type="text" className={inputClass} value={form.lokasi_lat || ''} onChange={(e) => setForm((f) => ({ ...f, lokasi_lat: e.target.value }))} />
                </FormField>
                <FormField label="Longitude">
                  <input type="text" className={inputClass} value={form.lokasi_lng || ''} onChange={(e) => setForm((f) => ({ ...f, lokasi_lng: e.target.value }))} />
                </FormField>
                <FormField label="Radius Maksimal (Meter)">
                  <div className="space-y-2">
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      className={inputClass}
                      value={form.radius_meter || 150}
                      onChange={(e) => setForm((f) => ({ ...f, radius_meter: e.target.value }))}
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {RADIUS_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, radius_meter: String(preset) }))}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors ${
                            Number(form.radius_meter || 150) === preset
                              ? 'bg-[#7C1248] text-white border-[#7C1248]'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {preset}m
                        </button>
                      ))}
                    </div>
                  </div>
                </FormField>
                <FormField label="Jam Masuk Baku">
                  <input type="time" className={inputClass} value={form.jam_masuk_baku || '08:00'} onChange={(e) => setForm((f) => ({ ...f, jam_masuk_baku: e.target.value }))} />
                </FormField>
                <FormField label="Jam Pulang Baku">
                  <input type="time" className={inputClass} value={form.jam_pulang_baku || '16:00'} onChange={(e) => setForm((f) => ({ ...f, jam_pulang_baku: e.target.value }))} />
                </FormField>
                <FormField label="Toleransi Terlambat (Menit)">
                  <input type="number" className={inputClass} value={form.toleransi_terlambat_menit || 10} onChange={(e) => setForm((f) => ({ ...f, toleransi_terlambat_menit: e.target.value }))} />
                </FormField>
              </div>
            </div>
          )}

          {tab === 'umum' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-pink-50/70 border border-pink-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold text-[#7C1248] uppercase tracking-wider">Link Halaman Promosi &amp; Pendaftaran Publik</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Bagikan link ini kepada calon wali murid untuk melihat profil, program, paket biaya, foto kegiatan, dan mengisi formulir pendaftaran.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(`${window.location.origin}/promo`);
                      toast.success('Link halaman promosi disalin!');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-pink-200 text-[#7C1248] text-xs font-bold hover:bg-pink-100/60"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Salin Link
                  </button>
                  <Link
                    to="/promo"
                    target="_blank"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7C1248] text-white text-xs font-bold hover:bg-[#640D39]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Buka Halaman
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Nama Lembaga">
                  <input type="text" className={inputClass} value={form.nama_lembaga || ''} onChange={(e) => setForm((f) => ({ ...f, nama_lembaga: e.target.value }))} />
                </FormField>
                <FormField label="No. WhatsApp Lembaga">
                  <input type="text" className={inputClass} value={form.no_hp_lembaga || ''} onChange={(e) => setForm((f) => ({ ...f, no_hp_lembaga: e.target.value }))} />
                </FormField>
                <FormField label="Alamat Lengkap">
                  <input type="text" className={inputClass} value={form.alamat_lembaga || ''} onChange={(e) => setForm((f) => ({ ...f, alamat_lembaga: e.target.value }))} />
                </FormField>
                <FormField label="Jam Operasional">
                  <input type="text" className={inputClass} placeholder="Senin - Sabtu, 08.00 - 17.30 WIB" value={form.jam_operasional || ''} onChange={(e) => setForm((f) => ({ ...f, jam_operasional: e.target.value }))} />
                </FormField>
                <div className="sm:col-span-2">
                  <FormField label="Tagline Halaman Promosi">
                    <input type="text" className={inputClass} value={form.tagline_lembaga || ''} onChange={(e) => setForm((f) => ({ ...f, tagline_lembaga: e.target.value }))} />
                  </FormField>
                </div>
                <div className="sm:col-span-2">
                  <FormField label="Sepintas Tentang Rumah Belajar (Tampil di Halaman Promosi)">
                    <textarea rows={3} className={inputClass} value={form.tentang_lembaga || ''} onChange={(e) => setForm((f) => ({ ...f, tentang_lembaga: e.target.value }))} />
                  </FormField>
                </div>
                <div className="sm:col-span-2">
                  <FormField label="Poin Keunggulan (Pisahkan dengan tanda |)">
                    <textarea rows={2} className={inputClass} value={form.keunggulan_lembaga || ''} onChange={(e) => setForm((f) => ({ ...f, keunggulan_lembaga: e.target.value }))} />
                  </FormField>
                </div>
              </div>
            </div>
          )}

          {tab === 'sidebar' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {[
                { key: 'absensi', label: 'Absensi GPS Radius' },
                { key: 'jadwal', label: 'Jadwal & Kelas' },
                { key: 'monitor_harian', label: 'Monitor Harian' },
                { key: 'perkembangan', label: 'Monthly Report Siswa' },
                { key: 'izin', label: 'Pengajuan Izin' },
                { key: 'slip_gaji', label: 'Slip Gaji Saya' },
              ].map((m) => (
                <label key={m.key} className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                  <span className="text-sm font-semibold text-slate-700">{m.label}</span>
                  <input
                    type="checkbox"
                    checked={menuGuru[m.key] !== false}
                    onChange={(e) => setMenuGuru((prev) => ({ ...prev, [m.key]: e.target.checked }))}
                    className="w-4 h-4 accent-[#7C1248]"
                  />
                </label>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-sm font-semibold disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </form>
      )}
    </Layout>
  );
}
