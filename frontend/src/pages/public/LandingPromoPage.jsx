import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  GraduationCap,
  LogIn,
  MapPin,
  Menu,
  MessageCircle,
  Quote,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestGet } from '@/utils/request';
import { buildWhatsAppUrl, formatRupiah, formatTanggal, getAssetUrl } from '@/utils/format';
import { getPaketTheme } from '@/utils/paketFlyerImage';
import { PublicRegistrationForm } from '@/components/PublicRegistrationForm';

function parsePlan(str) {
  try {
    const arr = JSON.parse(str || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function mapProgramToFormOption(program) {
  const name = `${program?.nama_program || ''} ${program?.jenjang || ''}`.toLowerCase();
  if (name.includes('inggris')) return 'Les Bahasa Inggris';
  if (name.includes('matematika') && !name.includes('bimbel sd')) return 'Les Matematika';
  if (name.includes('sma')) return 'Bimbel SMA';
  if (name.includes('smp')) return 'Bimbel SMP';
  if (name.includes('bimbel sd') || name.includes('sd (matematika')) return 'Bimbel SD';
  return 'Les Baca AHE';
}

export function LandingPromoPage() {
  const { user } = useAuth();
  const location = useLocation();

  const [data, setData] = useState({
    lembaga: {},
    programs: [],
    pakets: [],
    foto_kegiatan: [],
    testimoni: [],
  });
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedJenjang, setSelectedJenjang] = useState('');
  const [selectedKategoriFoto, setSelectedKategoriFoto] = useState('');
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  const [preselectedProgram, setPreselectedProgram] = useState('');
  const [preselectedPaket, setPreselectedPaket] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await requestGet(API_ENDPOINTS.PUBLIC.PROMO);
        if (active && res?.data) {
          setData({
            lembaga: res.data.lembaga || {},
            programs: res.data.program || res.data.programs || [],
            pakets: res.data.paket_spp || res.data.pakets || [],
            foto_kegiatan: res.data.foto_kegiatan || [],
            testimoni: res.data.testimoni || [],
          });
        }
      } catch {
        // Keep defaults
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loading && (location.pathname === '/daftar' || location.pathname === '/pendaftaran' || location.hash === '#formulir-pendaftaran')) {
      setTimeout(() => {
        document.getElementById('formulir-pendaftaran')?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    }
  }, [loading, location.pathname, location.hash]);

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleChooseProgram = (prog) => {
    setPreselectedProgram(mapProgramToFormOption(prog));
    scrollToSection('formulir-pendaftaran');
  };

  const handleChoosePaket = (pkt) => {
    setPreselectedPaket({ ...pkt, _ts: Date.now() });
    scrollToSection('formulir-pendaftaran');
  };

  const lembaga = data.lembaga || {};
  const keunggulanList = useMemo(() => {
    return String(lembaga.keunggulan_lembaga || '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [lembaga.keunggulan_lembaga]);

  const jenjangOptions = useMemo(() => {
    const set = new Set();
    (data.programs || []).forEach((p) => p.jenjang && set.add(p.jenjang));
    (data.pakets || []).forEach((p) => p.jenjang && set.add(p.jenjang));
    return Array.from(set);
  }, [data.programs, data.pakets]);

  const filteredPrograms = useMemo(() => {
    if (!selectedJenjang) return data.programs || [];
    return (data.programs || []).filter((p) => p.jenjang === selectedJenjang);
  }, [data.programs, selectedJenjang]);

  const filteredPakets = useMemo(() => {
    if (!selectedJenjang) return data.pakets || [];
    return (data.pakets || []).filter((p) => p.jenjang === selectedJenjang);
  }, [data.pakets, selectedJenjang]);

  const fotoCategories = useMemo(() => {
    const set = new Set();
    (data.foto_kegiatan || []).forEach((f) => f.kategori && set.add(f.kategori));
    return Array.from(set);
  }, [data.foto_kegiatan]);

  const filteredFotos = useMemo(() => {
    if (!selectedKategoriFoto) return data.foto_kegiatan || [];
    return (data.foto_kegiatan || []).filter((f) => f.kategori === selectedKategoriFoto);
  }, [data.foto_kegiatan, selectedKategoriFoto]);

  const dashboardPath = user?.role === 'guru' ? '/guru/absensi' : user?.role === 'ortu' ? '/ortu' : '/dashboard';
  const waAdminUrl = buildWhatsAppUrl(
    lembaga.no_hp_lembaga || '6287868365496',
    `Assalamu'alaikum Admin ${lembaga.nama_lembaga || 'Rumah Belajar Anak Hebat'}, saya ingin bertanya seputar program belajar dan pendaftaran siswa baru.`
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/promo" className="flex items-center gap-3 min-w-0">
            <img src="/logo.jpeg" alt="Logo AHE" className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold text-slate-900 truncate tracking-tight">
                {lembaga.nama_lembaga || 'Rumah Belajar Anak Hebat'}
              </p>
              <p className="text-[11px] font-semibold text-[#7C1248] truncate">Info Program, Biaya &amp; Pendaftaran</p>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
            <button type="button" onClick={() => scrollToSection('tentang')} className="hover:text-[#7C1248] transition-colors">
              Tentang Kami
            </button>
            <button type="button" onClick={() => scrollToSection('program-biaya')} className="hover:text-[#7C1248] transition-colors">
              Program &amp; Biaya
            </button>
            <button type="button" onClick={() => scrollToSection('foto-kegiatan')} className="hover:text-[#7C1248] transition-colors">
              Foto Kegiatan
            </button>
            <button type="button" onClick={() => scrollToSection('formulir-pendaftaran')} className="hover:text-[#7C1248] transition-colors">
              Formulir Daftar
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <Link
              to={user ? dashboardPath : '/login'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              {user ? 'Masuk Dashboard' : 'Login Portal'}
            </Link>
            <button
              type="button"
              onClick={() => scrollToSection('formulir-pendaftaran')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-xs font-bold shadow-xs transition-colors"
            >
              Daftar Sekarang
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-xl border border-slate-200 text-slate-700"
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-100 bg-white px-4 py-4 space-y-2 shadow-lg">
            {[
              { id: 'tentang', label: 'Tentang Kami' },
              { id: 'program-biaya', label: 'Program & Paket Biaya' },
              { id: 'foto-kegiatan', label: 'Foto Kegiatan' },
              { id: 'formulir-pendaftaran', label: 'Formulir Pendaftaran' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 hover:bg-pink-50 hover:text-[#7C1248]"
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2 border-t border-slate-100 flex gap-2">
              <Link
                to={user ? dashboardPath : '/login'}
                className="flex-1 text-center py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
              >
                {user ? 'Dashboard' : 'Login Portal'}
              </Link>
              <button
                type="button"
                onClick={() => scrollToSection('formulir-pendaftaran')}
                className="flex-1 py-2.5 rounded-xl bg-[#7C1248] text-white text-xs font-bold"
              >
                Daftar Online
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero & Sepintas Tentang Rumah Belajar */}
      <section
        id="tentang"
        className="relative overflow-hidden bg-gradient-to-br from-[#261022] via-[#531135] to-[#7C1248] text-white"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-pink-100 text-xs font-bold tracking-wide">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                Penerimaan Siswa Baru • TK, SD, SMP, SMA
              </span>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
                {lembaga.nama_lembaga || 'Rumah Belajar Anak Hebat'}
              </h1>

              <p className="text-base sm:text-lg font-semibold text-pink-100">
                {lembaga.tagline_lembaga || 'Belajar Nyaman, Ceria, dan Terarah dari TK hingga SMA'}
              </p>

              <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
                {lembaga.tentang_lembaga}
              </p>

              {keunggulanList.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {keunggulanList.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 bg-white/10 rounded-xl px-3.5 py-2.5 border border-white/10">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                      <span className="text-xs sm:text-sm font-medium text-white/95">{item}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => scrollToSection('formulir-pendaftaran')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white text-[#7C1248] hover:bg-pink-50 text-sm font-extrabold shadow-lg transition-colors"
                >
                  Isi Formulir Pendaftaran
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('program-biaya')}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-sm font-bold transition-colors"
                >
                  Lihat Program &amp; Biaya
                </button>
                <a
                  href={waAdminUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold shadow-md transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Tanya Admin WA
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="bg-white/10 backdrop-blur-md rounded-3xl border border-white/20 p-6 space-y-4 shadow-2xl">
                <div className="flex items-center gap-4">
                  <img
                    src="/logo.jpeg"
                    alt="Rumah Belajar Anak Hebat"
                    className="w-16 h-16 rounded-2xl object-cover bg-white shrink-0 border-2 border-white/30"
                  />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-pink-200">Sekilas Info Lembaga</p>
                    <h2 className="text-lg font-extrabold text-white">Kenapa Belajar di AHE?</h2>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white/10 rounded-2xl p-3.5 border border-white/10">
                    <p className="text-2xl font-extrabold text-amber-300 tabular-nums">{data.programs?.length || 6}+</p>
                    <p className="text-xs text-pink-100 mt-0.5 font-medium">Program Belajar</p>
                  </div>
                  <div className="bg-white/10 rounded-2xl p-3.5 border border-white/10">
                    <p className="text-2xl font-extrabold text-emerald-300 tabular-nums">5 - 8</p>
                    <p className="text-xs text-pink-100 mt-0.5 font-medium">Maks Siswa / Kelas</p>
                  </div>
                </div>

                <div className="space-y-2.5 text-xs sm:text-sm text-pink-50 pt-1">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-pink-200 shrink-0 mt-0.5" />
                    <span>{lembaga.alamat_lembaga || 'Lokasi Rumah Belajar Anak Hebat'}</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-pink-200 shrink-0 mt-0.5" />
                    <span>{lembaga.jam_operasional || 'Senin - Sabtu, 08.00 - 17.30 WIB'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Program Belajar & Paket Biaya */}
      <section id="program-biaya" className="py-12 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full space-y-12">
        {/* Filter Jenjang */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#7C1248]">
              <BookOpen className="w-4 h-4" />
              Program Belajar &amp; Rincian Biaya
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              Pilihan Program &amp; Paket SPP
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Pilih program dan paket belajar sesuai jenjang Ananda. Klik tombol daftar untuk mengisi formulir otomatis.
            </p>
          </div>

          {jenjangOptions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedJenjang('')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                  selectedJenjang === ''
                    ? 'bg-[#7C1248] text-white border-[#7C1248]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Semua Jenjang
              </button>
              {jenjangOptions.map((j) => (
                <button
                  key={j}
                  type="button"
                  onClick={() => setSelectedJenjang(j)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                    selectedJenjang === j
                      ? 'bg-[#7C1248] text-white border-[#7C1248]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {j}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Program Cards */}
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 mb-4 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-[#7C1248]" />
            Daftar Program Belajar Reguler
          </h3>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-52 rounded-2xl bg-slate-200/70 animate-pulse" />
              ))}
            </div>
          ) : filteredPrograms.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Belum ada program untuk filter jenjang ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredPrograms.map((prog) => (
                <div
                  key={prog.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-pink-50 text-[#7C1248] border border-pink-200">
                        {prog.jenjang || 'TK-SD'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                        <Users className="w-3.5 h-3.5" />
                        Maks {prog.kapasitas_default} siswa
                      </span>
                    </div>
                    <h4 className="text-base font-extrabold text-slate-900 leading-snug">{prog.nama_program}</h4>
                    {prog.deskripsi && (
                      <p className="text-xs text-slate-500 mt-1.5 leading-relaxed line-clamp-3">{prog.deskripsi}</p>
                    )}
                  </div>

                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Biaya Pendaftaran</span>
                      <span className="font-bold text-slate-800 tabular-nums">{formatRupiah(prog.biaya_daftar)}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-500 text-xs">SPP / Bulan</span>
                      <span className="font-extrabold text-[#7C1248] tabular-nums">{formatRupiah(prog.biaya_spp)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleChooseProgram(prog)}
                      className="w-full mt-2 py-2 px-3 rounded-xl bg-slate-900 hover:bg-[#7C1248] text-white text-xs font-bold transition-colors"
                    >
                      Pilih Program Ini
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Paket SPP Cards */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#7C1248]" />
              Paket SPP Hemat (1, 3, 6 &amp; 12 Bulan)
            </h3>
            <span className="text-xs font-semibold text-slate-500">
              Sudah termasuk komponen diskon SPP &amp; opsi cicilan bertahap
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-80 rounded-2xl bg-slate-200/70 animate-pulse" />
              ))}
            </div>
          ) : filteredPakets.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Belum ada paket SPP aktif untuk filter ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
              {filteredPakets.map((p) => {
                const plan = parsePlan(p.rencana_cicilan_default);
                const normalTotal =
                  Number(p.spp_normal_per_bulan) * Number(p.durasi_bulan) + Number(p.biaya_pendaftaran_default);
                const savings = Math.max(0, normalTotal - Number(p.total_paket_baru));
                const theme = getPaketTheme(p.durasi_bulan);

                return (
                  <div
                    key={p.id}
                    className={`bg-white rounded-2xl border-2 ${theme.borderTailwind} shadow-sm overflow-hidden flex flex-col justify-between transition-transform hover:-translate-y-0.5`}
                  >
                    <div>
                      <div className={`bg-gradient-to-r ${theme.headerTailwind} px-5 py-4 text-white`}>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                          {p.jenjang || 'TK-SD'} • {p.badge || `Program ${p.durasi_bulan} Bulan`}
                        </p>
                        <h4 className="text-xl font-extrabold mt-0.5 tracking-tight">{p.nama_paket}</h4>
                      </div>

                      <div className="p-5">
                        <div className="text-center pb-4 border-b border-dashed border-slate-200">
                          {savings > 0 && (
                            <p className="text-xs text-slate-400 line-through tabular-nums">{formatRupiah(normalTotal)}</p>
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
                              SPP {p.durasi_bulan} bln:{' '}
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
                          {p.keterangan && (
                            <li className="flex items-start gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{p.keterangan}</span>
                            </li>
                          )}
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
                                <div key={idx} className="bg-white rounded-lg border border-slate-200/80 px-2 py-1.5 text-center">
                                  <p className="text-[10px] text-slate-500 font-semibold">Cicilan {idx + 1}</p>
                                  <p className="text-xs font-extrabold text-slate-900 tabular-nums">{formatRupiah(amt)}</p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-center text-xs font-semibold text-slate-600">Sekali bayar lunas • Praktis</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="px-5 pb-5">
                      <button
                        type="button"
                        onClick={() => handleChoosePaket(p)}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#7C1248] hover:bg-[#640D39] text-white text-xs font-extrabold transition-colors"
                      >
                        Daftar Paket Ini
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Galeri Foto Kegiatan */}
      <section id="foto-kegiatan" className="py-12 sm:py-16 bg-white border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#7C1248]">
                <Camera className="w-4 h-4" />
                Dokumentasi Pembelajaran
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                Foto Kegiatan Belajar Anak Hebat
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Suasana belajar yang seru, akrab, dan kondusif bersama kakak pengajar.
              </p>
            </div>

            {fotoCategories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedKategoriFoto('')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                    selectedKategoriFoto === ''
                      ? 'bg-[#7C1248] text-white border-[#7C1248]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Semua Foto
                </button>
                {fotoCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedKategoriFoto(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                      selectedKategoriFoto === cat
                        ? 'bg-[#7C1248] text-white border-[#7C1248]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredFotos.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <Camera className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-bold text-slate-700">Galeri Foto Kegiatan</p>
              <p className="text-xs text-slate-500 mt-1">
                Foto kegiatan belajar siswa akan tampil di sini setelah ditambahkan oleh admin.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredFotos.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLightboxPhoto(item)}
                  className="group text-left bg-slate-50 rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs hover:shadow-md transition-all"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-slate-200 relative">
                    <img
                      src={getAssetUrl(item.foto)}
                      alt={item.judul}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-slate-900/75 text-white text-[11px] font-bold backdrop-blur-xs">
                      {item.kategori}
                    </span>
                  </div>
                  <div className="p-4">
                    <h4 className="font-bold text-slate-900 text-sm sm:text-base line-clamp-1">{item.judul}</h4>
                    {item.deskripsi && (
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.deskripsi}</p>
                    )}
                    {item.tanggal && (
                      <p className="text-[11px] text-slate-400 mt-2 font-medium">{formatTanggal(item.tanggal)}</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Testimoni Orang Tua (jika ada) */}
      {data.testimoni?.length > 0 && (
        <section className="py-12 sm:py-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#7C1248]">Kata Ayah &amp; Bunda</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">Testimoni Orang Tua Siswa</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {data.testimoni.slice(0, 3).map((t) => (
              <div key={t.id} className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex gap-0.5 text-amber-400">
                      {Array.from({ length: Number(t.rating || 5) }).map((_, i) => (
                        <Star key={i} className="w-4 h-4 fill-amber-400" />
                      ))}
                    </div>
                    <Quote className="w-5 h-5 text-pink-200" />
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">&ldquo;{t.isi_testimoni}&rdquo;</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <p className="text-xs font-extrabold text-slate-900">{t.nama_ortu}</p>
                  <p className="text-[11px] text-slate-500">
                    Orang tua {t.nama_siswa} {t.program_jenjang ? `• ${t.program_jenjang}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Formulir Pendaftaran Siswa Baru */}
      <section id="formulir-pendaftaran" className="py-12 sm:py-16 bg-gradient-to-b from-pink-50/40 to-slate-100/80 border-t border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-pink-100 text-[#7C1248] text-xs font-extrabold">
              Pendaftaran Online
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2">
              Daftarkan Ananda Sekarang
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              Lengkapi formulir di bawah ini dengan data yang benar, lalu bubuhkan tanda tangan orang tua/wali.
            </p>
          </div>

          <PublicRegistrationForm
            pakets={data.pakets || []}
            programs={data.programs || []}
            lembaga={lembaga}
            preselectedProgram={preselectedProgram}
            preselectedPaket={preselectedPaket}
          />
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#261022] text-slate-300 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <img src="/logo.jpeg" alt="Logo AHE" className="w-9 h-9 rounded-xl object-cover bg-white" />
            <div>
              <p className="font-extrabold text-white text-sm">{lembaga.nama_lembaga || 'Rumah Belajar Anak Hebat'}</p>
              <p className="text-pink-200/80">{lembaga.alamat_lembaga}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href={waAdminUrl} target="_blank" rel="noreferrer" className="text-emerald-300 hover:text-emerald-200 font-bold">
              WhatsApp Admin
            </a>
            <Link to={user ? dashboardPath : '/login'} className="text-pink-200 hover:text-white font-bold">
              {user ? 'Ke Dashboard Admin' : 'Portal Admin / Guru / Ortu'}
            </Link>
          </div>
        </div>
      </footer>

      {/* Lightbox Preview Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-slate-900">
              <img
                src={getAssetUrl(lightboxPhoto.foto)}
                alt={lightboxPhoto.judul}
                className="w-full max-h-[65vh] object-contain mx-auto"
              />
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/70 text-white hover:bg-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-pink-50 text-[#7C1248] border border-pink-200">
                  {lightboxPhoto.kategori}
                </span>
                {lightboxPhoto.tanggal && (
                  <span className="text-xs text-slate-400">{formatTanggal(lightboxPhoto.tanggal)}</span>
                )}
              </div>
              <h4 className="text-lg font-extrabold text-slate-900 mt-2">{lightboxPhoto.judul}</h4>
              {lightboxPhoto.deskripsi && <p className="text-sm text-slate-600 mt-1">{lightboxPhoto.deskripsi}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
